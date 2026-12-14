import {
  createAuditEntry,
  validateApprovalVote,
  validateGovernanceTransition,
} from '../src/services/governanceWorkflow.ts';
import type {
  AppNotification,
  AssetStatus,
  GovernanceStatus,
  ItsmWorkspaceState,
  MonitoringEvent,
  Ticket,
  UserProfile,
} from '../src/types/itsm.ts';
import {
  calculateBlastRadius,
  calculateItilPriority,
  computeSlaDates,
  GOVERNANCE_STATUS_LABELS,
} from '../src/utils/itil.ts';

export function ingestInboundEmailIntoState(
  state: ItsmWorkspaceState,
  payload: {
    fromEmail: string;
    subject: string;
    body: string;
    messageId?: string;
  }
): { nextState: ItsmWorkspaceState; ticket: Ticket; notification: AppNotification } {
  const nowIso = new Date().toISOString();
  const cleanEmail = payload.fromEmail.trim().toLowerCase();
  const matchedUser =
    state.users.find((u) => u.email.toLowerCase() === cleanEmail) ??
    state.users.find((u) => u.role === 'requester') ??
    state.users[0];

  const clientId = matchedUser?.clientId ?? state.clients[0]?.id ?? 'cli-bandeirantes';
  const contract =
    state.contracts.find(
      (c) =>
        c.clientId === clientId &&
        (c.status === 'active' || c.status === 'renewing')
    ) ?? state.contracts[0];

  const isUrgent = /urgente|fora|parada|critico|crítico|p1|erro/i.test(
    `${payload.subject} ${payload.body}`
  );
  const impact = isUrgent ? 'high' : 'medium';
  const urgency = isUrgent ? 'high' : 'medium';
  const priority = calculateItilPriority(impact, urgency);
  const policies = contract?.slaPolicies ?? state.slaPolicies;
  const slaDates = computeSlaDates(nowIso, priority, policies);

  const nextNum = 150 + state.tickets.length + 1;
  const code = `INC-2026-${String(nextNum).padStart(4, '0')}`;

  const ticket: Ticket = {
    id: `tkt-${Date.now()}`,
    code,
    type: isUrgent ? 'incident' : 'request',
    title: payload.subject.trim().slice(0, 160) || 'Chamado recebido por E-mail',
    description: `${payload.body.trim()}\n\n[Remetente original: ${cleanEmail}]`,
    status: 'new',
    impact,
    urgency,
    priority,
    category: 'Sistemas Corporativos',
    subcategory: 'Ingestão E-mail',
    requesterId: matchedUser.id,
    clientId,
    contractId: contract?.id ?? null,
    assigneeId: null,
    groupId: 'grp-n1',
    assetId: null,
    relatedProblemId: null,
    relatedChangeId: null,
    channel: 'E-mail',
    externalRef: payload.messageId || `mail-${Date.now()}`,
    slaResponseDueAt: slaDates.slaResponseDueAt,
    slaResolutionDueAt: slaDates.slaResolutionDueAt,
    firstRespondedAt: null,
    resolvedAt: null,
    timeSpentSeconds: 0,
    activeTimerStartedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    comments: [],
    tasks: [],
    history: [
      {
        id: `h-${Date.now()}`,
        actorName: 'Gateway Inbound E-mail',
        action: `Chamado criado via E-mail (${cleanEmail})`,
        detail: `Prioridade ${priority} · Fila N1`,
        timestamp: nowIso,
      },
    ],
  };

  const notification: AppNotification = {
    id: `notif-mail-${Date.now()}`,
    title: `Novo e-mail convertido: ${ticket.code}`,
    message: `${ticket.title} (${cleanEmail})`,
    severity: priority === 'P1' ? 'critical' : 'info',
    module: 'tickets',
    entityId: ticket.id,
    createdAt: nowIso,
    read: false,
  };

  const nextState: ItsmWorkspaceState = {
    ...state,
    tickets: [ticket, ...state.tickets],
    chatOpsConnectors: state.chatOpsConnectors.map((c) =>
      c.provider === 'E-mail Gateway' ? { ...c, lastEventAt: nowIso } : c
    ),
    notifications: [notification, ...state.notifications].slice(0, 60),
  };

  return { nextState, ticket, notification };
}

export function processChatOpsCommandInState(
  state: ItsmWorkspaceState,
  actor: UserProfile,
  payload: {
    provider: 'Microsoft Teams' | 'Slack' | 'WhatsApp Business';
    channelName?: string;
    command: string;
  }
): {
  ok: boolean;
  message: string;
  nextState?: ItsmWorkspaceState;
  notification?: AppNotification;
} {
  const nowIso = new Date().toISOString();
  const cmd = payload.command.trim();
  const approveMatch = cmd.match(/^\/(aprovar|rejeitar)\s+([A-Z0-9-]+)(?:\s+(.*))?$/i);

  if (approveMatch) {
    const verb = approveMatch[1].toLowerCase();
    const targetCode = approveMatch[2].toUpperCase();
    const reason = (approveMatch[3] || '').trim() || `Decisão emitida via ${payload.provider}.`;
    const decision: 'approved' | 'rejected' =
      verb === 'aprovar' ? 'approved' : 'rejected';

    // 1. Checar Mudanças CAB
    const change = state.changes.find((c) => c.code.toUpperCase() === targetCode);
    if (change) {
      if (actor.role === 'requester') {
        return {
          ok: false,
          message: 'Solicitantes não possuem alçada para votar aprovações CAB via ChatOps.',
        };
      }
      const nextApprovals = change.cabApprovals.some((a) => a.memberId === actor.id)
        ? change.cabApprovals.map((a) =>
            a.memberId === actor.id
              ? { ...a, decision, comment: reason, decidedAt: nowIso }
              : a
          )
        : [
            ...change.cabApprovals,
            {
              memberId: actor.id,
              memberName: actor.name,
              memberRole: actor.jobTitle,
              decision,
              comment: reason,
              decidedAt: nowIso,
            },
          ];

      const anyRejected = nextApprovals.some((a) => a.decision === 'rejected');
      const allApproved =
        nextApprovals.length > 0 &&
        nextApprovals.every((a) => a.decision === 'approved');
      const nextStage = anyRejected
        ? 'rejected'
        : allApproved
          ? 'approved'
          : change.stage;

      const lastHash = state.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const audit = createAuditEntry({
        processId: change.id,
        processCode: change.code,
        flowType: 'critical_change',
        actor,
        action: `Voto CAB via ${payload.provider}: ${decision}`,
        fieldChanged: 'cabApprovals',
        previousValue: change.stage,
        newValue: decision,
        justification: reason,
        previousLogHash: lastHash,
        timestamp: nowIso,
      });

      const notification: AppNotification = {
        id: `notif-chat-${Date.now()}`,
        title: `ChatOps ${payload.provider}: ${change.code}`,
        message: `${actor.name} registrou "${decision}" em ${change.code}.`,
        severity: decision === 'approved' ? 'success' : 'warning',
        module: 'changes',
        entityId: change.id,
        createdAt: nowIso,
        read: false,
      };

      return {
        ok: true,
        message: `Parecer "${decision}" registrado na mudança ${change.code} (estágio: ${nextStage}).`,
        notification,
        nextState: {
          ...state,
          changes: state.changes.map((c) =>
            c.id === change.id
              ? { ...c, stage: nextStage, cabApprovals: nextApprovals }
              : c
          ),
          governanceAuditLogs: [audit, ...state.governanceAuditLogs],
          chatOpsConnectors: state.chatOpsConnectors.map((conn) =>
            conn.provider === payload.provider
              ? { ...conn, lastEventAt: nowIso }
              : conn
          ),
          notifications: [notification, ...state.notifications].slice(0, 60),
        },
      };
    }

    // 2. Checar Processos de Governança
    const proc = state.governanceProcesses.find(
      (p) => p.code.toUpperCase() === targetCode
    );
    if (proc) {
      const pendingApproval =
        proc.approvals.find((a) => a.decision === 'pending') ?? proc.approvals[0];
      if (!pendingApproval) {
        return { ok: false, message: `Processo ${proc.code} não possui alçada pendente.` };
      }
      const check = validateApprovalVote(
        proc,
        pendingApproval,
        actor,
        decision,
        reason
      );
      if (!check.ok) {
        return { ok: false, message: check.error || 'Sem permissão para aprovar.' };
      }

      const updatedApprovals = proc.approvals.map((a) =>
        a.id === pendingApproval.id
          ? {
              ...a,
              memberId: actor.id,
              memberName: actor.name,
              memberRole: actor.jobTitle,
              decision,
              justification: reason,
              decidedAt: nowIso,
            }
          : a
      );
      const anyRejected = updatedApprovals.some((a) => a.decision === 'rejected');
      const allApproved =
        updatedApprovals.length > 0 &&
        updatedApprovals.every((a) => a.decision === 'approved');
      let nextStatus: GovernanceStatus = proc.status;
      if (anyRejected) nextStatus = 'rejected';
      else if (proc.flowType === 'critical_change' && allApproved) nextStatus = 'approved';
      else if (proc.flowType === 'policy_exception' && allApproved) nextStatus = 'active';

      const lastHash = state.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const audit = createAuditEntry({
        processId: proc.id,
        processCode: proc.code,
        flowType: proc.flowType,
        actor,
        action: `Alçada votada via ${payload.provider}: ${pendingApproval.authorityLabel}`,
        fieldChanged: `approvals[${pendingApproval.requiredRole}]`,
        previousValue: pendingApproval.decision,
        newValue: decision,
        justification: reason,
        previousLogHash: lastHash,
        timestamp: nowIso,
      });

      const notification: AppNotification = {
        id: `notif-chat-${Date.now()}`,
        title: `Governança via ${payload.provider}: ${proc.code}`,
        message: `${actor.name} votou "${decision}" em ${proc.code} (${GOVERNANCE_STATUS_LABELS[nextStatus]}).`,
        severity: decision === 'approved' ? 'success' : 'warning',
        module: 'governance',
        entityId: proc.id,
        createdAt: nowIso,
        read: false,
      };

      return {
        ok: true,
        message: `Alçada "${pendingApproval.authorityLabel}" atualizada em ${proc.code} -> ${GOVERNANCE_STATUS_LABELS[nextStatus]}.`,
        notification,
        nextState: {
          ...state,
          governanceProcesses: state.governanceProcesses.map((p) =>
            p.id === proc.id
              ? { ...p, status: nextStatus, approvals: updatedApprovals, updatedAt: nowIso }
              : p
          ),
          governanceAuditLogs: [audit, ...state.governanceAuditLogs],
          chatOpsConnectors: state.chatOpsConnectors.map((conn) =>
            conn.provider === payload.provider
              ? { ...conn, lastEventAt: nowIso }
              : conn
          ),
          notifications: [notification, ...state.notifications].slice(0, 60),
        },
      };
    }

    return {
      ok: false,
      message: `Código "${targetCode}" não encontrado em Mudanças (CHG) ou Governança.`,
    };
  }

  // Criar chamado via ChatOps (/incidente ou texto livre)
  const cleanTitle = cmd.replace(/^\/(incidente|chamado|ticket)\s*/i, '').trim();
  if (cleanTitle.length < 4) {
    return {
      ok: false,
      message: 'Informe um título válido ou use `/aprovar CHG-2026-0019 Justificativa`.',
    };
  }

  const clientId = actor.clientId ?? state.clients[0]?.id ?? 'cli-bandeirantes';
  const contract =
    state.contracts.find((c) => c.clientId === clientId && c.status === 'active') ??
    state.contracts[0];
  const isCritical = /p1|fora|parada|crit|offline/i.test(cleanTitle);
  const priority = calculateItilPriority(
    isCritical ? 'enterprise' : 'medium',
    isCritical ? 'critical' : 'medium'
  );
  const slaDates = computeSlaDates(
    nowIso,
    priority,
    contract?.slaPolicies ?? state.slaPolicies
  );
  const nextNum = 150 + state.tickets.length + 1;
  const code = `INC-2026-${String(nextNum).padStart(4, '0')}`;

  const ticket: Ticket = {
    id: `tkt-${Date.now()}`,
    code,
    type: 'incident',
    title: cleanTitle.slice(0, 140),
    description: `Incidente aberto via ${payload.provider} (${payload.channelName || '#canal'}) por ${actor.name}.\n\nComando original: ${cmd}`,
    status: 'new',
    impact: isCritical ? 'enterprise' : 'medium',
    urgency: isCritical ? 'critical' : 'medium',
    priority,
    category: 'Infraestrutura & Sistemas',
    subcategory: `ChatOps · ${payload.provider}`,
    requesterId: actor.id,
    clientId,
    contractId: contract?.id ?? null,
    assigneeId: null,
    groupId: isCritical ? 'grp-n2' : 'grp-n1',
    assetId: null,
    relatedProblemId: null,
    relatedChangeId: null,
    channel: 'Chat',
    externalRef: `${payload.provider}:${Date.now()}`,
    slaResponseDueAt: slaDates.slaResponseDueAt,
    slaResolutionDueAt: slaDates.slaResolutionDueAt,
    firstRespondedAt: null,
    resolvedAt: null,
    timeSpentSeconds: 0,
    activeTimerStartedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    comments: [],
    tasks: [],
    history: [
      {
        id: `h-${Date.now()}`,
        actorName: `${payload.provider} Bot`,
        action: `Chamado aberto via ChatOps (${actor.name})`,
        detail: `Prioridade ${priority}`,
        timestamp: nowIso,
      },
    ],
  };

  const notification: AppNotification = {
    id: `notif-chat-${Date.now()}`,
    title: `Ticket via ${payload.provider}: ${ticket.code}`,
    message: `${ticket.title} (${priority})`,
    severity: priority === 'P1' ? 'critical' : 'info',
    module: 'tickets',
    entityId: ticket.id,
    createdAt: nowIso,
    read: false,
  };

  return {
    ok: true,
    message: `Chamado ${ticket.code} (${priority}) criado via ${payload.provider}.`,
    notification,
    nextState: {
      ...state,
      tickets: [ticket, ...state.tickets],
      chatOpsConnectors: state.chatOpsConnectors.map((conn) =>
        conn.provider === payload.provider ? { ...conn, lastEventAt: nowIso } : conn
      ),
      notifications: [notification, ...state.notifications].slice(0, 60),
    },
  };
}

export function ingestMonitoringAlertInState(
  state: ItsmWorkspaceState,
  payload: {
    source: MonitoringEvent['source'];
    assetIdOrTag: string;
    metricName: string;
    metricValue: string;
    severity: MonitoringEvent['severity'];
    message: string;
    cpuPct?: number;
    tempC?: number;
    autoCreateIncident?: boolean;
  }
): {
  ok: boolean;
  error?: string;
  nextState?: ItsmWorkspaceState;
  event?: MonitoringEvent;
  createdTicket?: Ticket | null;
  notification?: AppNotification;
} {
  const nowIso = new Date().toISOString();
  const asset = state.assets.find(
    (a) =>
      a.id === payload.assetIdOrTag ||
      a.tag.toLowerCase() === payload.assetIdOrTag.toLowerCase()
  );
  if (!asset) {
    return { ok: false, error: 'Ativo CMDB não localizado para a tag informada.' };
  }

  const impacted = calculateBlastRadius(asset.id, state.assets);
  const nextAssetStatus: AssetStatus =
    payload.severity === 'critical' ? 'incident' : 'production';

  let createdTicket: Ticket | null = null;
  if (payload.autoCreateIncident !== false && payload.severity === 'critical') {
    const clientId = asset.clientId ?? state.clients[0]?.id ?? 'cli-bandeirantes';
    const contract =
      state.contracts.find((c) => c.clientId === clientId && c.status === 'active') ??
      state.contracts[0];
    const priority = asset.criticality === 'tier1' ? 'P1' : 'P2';
    const slaDates = computeSlaDates(
      nowIso,
      priority,
      contract?.slaPolicies ?? state.slaPolicies
    );
    const nextNum = 150 + state.tickets.length + 1;
    createdTicket = {
      id: `tkt-${Date.now()}`,
      code: `INC-2026-${String(nextNum).padStart(4, '0')}`,
      type: 'incident',
      title: `[${payload.source}] Alerta crítico em ${asset.tag}: ${payload.metricName} (${payload.metricValue})`,
      description: `${payload.message}\n\nOrigem: ${payload.source}\nAtivo afetado: ${asset.tag} — ${asset.name}\nRaio de Impacto CMDB: ${impacted.length} ativo(s) dependente(s): ${impacted.map((i) => i.tag).join(', ') || 'nenhum direto'}.`,
      status: 'new',
      impact: asset.criticality === 'tier1' ? 'enterprise' : 'high',
      urgency: 'critical',
      priority,
      category: 'Infraestrutura & Cloud',
      subcategory: `Observabilidade · ${payload.source}`,
      requesterId: state.users.find((u) => u.role === 'admin')?.id ?? state.users[0].id,
      clientId,
      contractId: contract?.id ?? null,
      assigneeId: null,
      groupId: asset.ownerGroupId || 'grp-n2',
      assetId: asset.id,
      relatedProblemId: null,
      relatedChangeId: null,
      channel: 'Portal',
      externalRef: `mon-${payload.source}-${Date.now()}`,
      slaResponseDueAt: slaDates.slaResponseDueAt,
      slaResolutionDueAt: slaDates.slaResolutionDueAt,
      firstRespondedAt: null,
      resolvedAt: null,
      timeSpentSeconds: 0,
      activeTimerStartedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      comments: [],
      tasks: [
        {
          id: `tsk-mon-${Date.now()}`,
          title: `Verificar telemetria de ${asset.tag} (${payload.metricName})`,
          done: false,
        },
      ],
      history: [
        {
          id: `h-mon-${Date.now()}`,
          actorName: `Observabilidade ${payload.source}`,
          action: `Incidente automático gerado via webhook (${priority})`,
          detail: `Blast Radius: ${impacted.length} ativos dependentes`,
          timestamp: nowIso,
        },
      ],
    };
  }

  const event: MonitoringEvent = {
    id: `mon-${Date.now()}`,
    source: payload.source,
    assetId: asset.id,
    assetTag: asset.tag,
    metricName: payload.metricName,
    metricValue: payload.metricValue,
    severity: payload.severity,
    message: payload.message,
    receivedAt: nowIso,
    linkedTicketId: createdTicket?.id ?? null,
    blastRadiusCount: impacted.length,
  };

  const notification: AppNotification = {
    id: `notif-mon-${Date.now()}`,
    title: `${payload.source} · ${asset.tag} (${payload.severity.toUpperCase()})`,
    message: `${payload.metricName}: ${payload.metricValue}${createdTicket ? ` · Criado ${createdTicket.code}` : ''}`,
    severity:
      payload.severity === 'critical'
        ? 'critical'
        : payload.severity === 'warning'
          ? 'warning'
          : 'info',
    module: createdTicket ? 'tickets' : 'cmdb',
    entityId: createdTicket?.id ?? asset.id,
    createdAt: nowIso,
    read: false,
  };

  const nextState: ItsmWorkspaceState = {
    ...state,
    assets: state.assets.map((a) =>
      a.id === asset.id
        ? {
            ...a,
            status: nextAssetStatus,
            cpuPct:
              payload.cpuPct !== undefined
                ? Math.min(100, Math.max(0, payload.cpuPct))
                : a.cpuPct,
            tempC:
              payload.tempC !== undefined
                ? Math.min(95, Math.max(18, payload.tempC))
                : a.tempC,
            lastTelemetryAt: nowIso,
            telemetrySource: payload.source,
          }
        : a
    ),
    statusComponents: state.statusComponents.map((comp) => {
      if (
        comp.linkedAssetId === asset.id ||
        impacted.some((imp) => imp.id === comp.linkedAssetId)
      ) {
        return {
          ...comp,
          status:
            payload.severity === 'critical'
              ? comp.linkedAssetId === asset.id
                ? 'major_outage'
                : 'degraded'
              : payload.severity === 'warning'
                ? 'degraded'
                : 'operational',
          updatedAt: nowIso,
        };
      }
      return comp;
    }),
    monitoringEvents: [event, ...state.monitoringEvents].slice(0, 60),
    tickets: createdTicket ? [createdTicket, ...state.tickets] : state.tickets,
    notifications: [notification, ...state.notifications].slice(0, 60),
  };

  return { ok: true, nextState, event, createdTicket, notification };
}

export function applyServerGovernanceVote(
  state: ItsmWorkspaceState,
  actor: UserProfile,
  processId: string,
  approvalId: string,
  decision: 'approved' | 'rejected',
  justification: string
): { ok: boolean; error?: string; nextState?: ItsmWorkspaceState } {
  const proc = state.governanceProcesses.find((p) => p.id === processId);
  if (!proc) return { ok: false, error: 'Processo não encontrado.' };
  const approval = proc.approvals.find((a) => a.id === approvalId);
  if (!approval) return { ok: false, error: 'Alçada não localizada.' };

  const check = validateApprovalVote(proc, approval, actor, decision, justification);
  if (!check.ok) return { ok: false, error: check.error };

  const nowIso = new Date().toISOString();
  const updatedApprovals = proc.approvals.map((a) =>
    a.id === approvalId
      ? {
          ...a,
          memberId: actor.id,
          memberName: actor.name,
          memberRole: actor.jobTitle,
          decision,
          justification: justification.trim() || 'Parecer formal registrado.',
          decidedAt: nowIso,
        }
      : a
  );
  const anyRejected = updatedApprovals.some((a) => a.decision === 'rejected');
  const allApproved =
    updatedApprovals.length > 0 &&
    updatedApprovals.every((a) => a.decision === 'approved');

  let autoNextStatus: GovernanceStatus = proc.status;
  if (anyRejected) autoNextStatus = 'rejected';
  else if (
    proc.flowType === 'critical_change' &&
    proc.status === 'cab_review' &&
    allApproved
  ) {
    autoNextStatus = 'approved';
  } else if (
    proc.flowType === 'policy_exception' &&
    proc.status === 'pending_approval' &&
    allApproved
  ) {
    autoNextStatus = 'active';
  }

  const lastHash = state.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
  const entry = createAuditEntry({
    processId: proc.id,
    processCode: proc.code,
    flowType: proc.flowType,
    actor,
    action:
      decision === 'approved'
        ? `Alçada aprovada: ${approval.authorityLabel}`
        : `Alçada rejeitada: ${approval.authorityLabel}`,
    fieldChanged: `approvals[${approval.requiredRole}]`,
    previousValue: approval.decision,
    newValue: decision,
    justification:
      justification.trim() || `Decisão colegiada registrada por ${actor.name}.`,
    previousLogHash: lastHash,
    timestamp: nowIso,
  });

  return {
    ok: true,
    nextState: {
      ...state,
      governanceAuditLogs: [entry, ...state.governanceAuditLogs],
      governanceProcesses: state.governanceProcesses.map((p) =>
        p.id === processId
          ? {
              ...p,
              status: autoNextStatus,
              approvals: updatedApprovals,
              updatedAt: nowIso,
            }
          : p
      ),
    },
  };
}

export function applyServerGovernanceTransition(
  state: ItsmWorkspaceState,
  actor: UserProfile,
  processId: string,
  nextStatus: GovernanceStatus,
  justification: string,
  evidenceIds: string[] = []
): { ok: boolean; error?: string; nextState?: ItsmWorkspaceState } {
  const proc = state.governanceProcesses.find((p) => p.id === processId);
  if (!proc) return { ok: false, error: 'Processo não encontrado.' };

  const check = validateGovernanceTransition(
    proc,
    nextStatus,
    actor,
    justification,
    evidenceIds
  );
  if (!check.ok) return { ok: false, error: check.error };

  const nowIso = new Date().toISOString();
  const lastHash = state.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
  const entry = createAuditEntry({
    processId: proc.id,
    processCode: proc.code,
    flowType: proc.flowType,
    actor,
    action: `Transição de estado: ${GOVERNANCE_STATUS_LABELS[proc.status]} -> ${GOVERNANCE_STATUS_LABELS[nextStatus]}`,
    fieldChanged: 'status',
    previousValue: proc.status,
    newValue: nextStatus,
    justification,
    evidenceIds,
    previousLogHash: lastHash,
    timestamp: nowIso,
  });

  return {
    ok: true,
    nextState: {
      ...state,
      governanceAuditLogs: [entry, ...state.governanceAuditLogs],
      governanceProcesses: state.governanceProcesses.map((p) =>
        p.id === processId ? { ...p, status: nextStatus, updatedAt: nowIso } : p
      ),
    },
  };
}
