import type {
  GovernanceApproval,
  GovernanceAuditEntry,
  GovernanceFlowType,
  GovernanceProcess,
  GovernanceRiskLevel,
  GovernanceStatus,
  UserProfile,
} from '../types/itsm';

/**
 * Máquina de estados formal por fluxo de governança.
 */
export const ALLOWED_TRANSITIONS: Record<
  GovernanceFlowType,
  Partial<Record<GovernanceStatus, GovernanceStatus[]>>
> = {
  policy_exception: {
    draft: ['risk_review', 'closed'],
    risk_review: ['pending_approval', 'rejected'],
    pending_approval: ['active', 'rejected'],
    active: ['revoked', 'closed', 'expired'],
    expired: ['risk_review', 'closed'],
    revoked: ['closed'],
    rejected: ['closed'],
    closed: [],
  },
  access_review: {
    scheduled: ['in_review', 'closed'],
    in_review: ['remediation_pending', 'certified'],
    remediation_pending: ['certified'],
    certified: ['closed'],
    closed: [],
  },
  capa: {
    open: ['action_in_progress', 'overdue'],
    action_in_progress: ['awaiting_verification', 'overdue'],
    overdue: ['action_in_progress', 'awaiting_verification'],
    awaiting_verification: ['verified_closed', 'action_in_progress'],
    verified_closed: [],
  },
  critical_change: {
    draft: ['cab_review', 'rejected'],
    cab_review: ['approved', 'rejected'],
    approved: ['scheduled', 'rejected'],
    scheduled: ['implemented', 'rolled_back'],
    implemented: ['closed', 'rolled_back'],
    rolled_back: ['closed'],
    rejected: ['closed'],
    closed: [],
  },
};

export function getAvailableTransitions(
  process: GovernanceProcess
): GovernanceStatus[] {
  return ALLOWED_TRANSITIONS[process.flowType][process.status] ?? [];
}

/**
 * Hash determinístico síncrono FNV-1a encadeado (64-bit hex) para trilha append-only instantânea
 * e hash criptográfico SHA-256 assíncrono via Web Crypto API para anexos reais.
 */
export function computeIntegrityHashSync(payload: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (ch + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function computeSha256HexAsync(
  data: ArrayBuffer | string
): Promise<string> {
  try {
    const buffer =
      typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    const fallbackText =
      typeof data === 'string'
        ? data
        : `bytes:${data.byteLength}:${Date.now()}`;
    return `fnv-${computeIntegrityHashSync(fallbackText)}`;
  }
}

export function createAuditEntry(params: {
  processId: string;
  processCode: string;
  flowType: GovernanceFlowType;
  actor: Pick<UserProfile, 'id' | 'name' | 'jobTitle' | 'role'>;
  action: string;
  fieldChanged?: string;
  previousValue?: string;
  newValue?: string;
  justification: string;
  evidenceIds?: string[];
  previousLogHash?: string;
  timestamp?: string;
}): GovernanceAuditEntry {
  const timestamp = params.timestamp ?? new Date().toISOString();
  const evidenceIds = params.evidenceIds ?? [];
  const rawPayload = JSON.stringify({
    prev: params.previousLogHash ?? 'GENESIS',
    processId: params.processId,
    processCode: params.processCode,
    actorId: params.actor.id,
    action: params.action,
    fieldChanged: params.fieldChanged,
    previousValue: params.previousValue,
    newValue: params.newValue,
    justification: params.justification,
    evidenceIds,
    timestamp,
  });

  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    processId: params.processId,
    processCode: params.processCode,
    flowType: params.flowType,
    actorId: params.actor.id,
    actorName: params.actor.name,
    actorRole: `${params.actor.jobTitle} (${params.actor.role.toUpperCase()})`,
    action: params.action,
    fieldChanged: params.fieldChanged,
    previousValue: params.previousValue,
    newValue: params.newValue,
    justification: params.justification.trim(),
    evidenceIds,
    timestamp,
    integrityHash: `sha-chain:${computeIntegrityHashSync(rawPayload)}`,
  };
}

export function buildApprovalsForFlow(
  flowType: GovernanceFlowType,
  riskLevel: GovernanceRiskLevel
): GovernanceApproval[] {
  if (flowType === 'policy_exception') {
    const base: GovernanceApproval[] = [
      {
        id: `apr-${Date.now()}-sec`,
        authorityLabel: 'SecOps & Conformidade LGPD/ISO',
        requiredRole: 'secops',
        decision: 'pending',
      },
    ];
    if (riskLevel === 'high' || riskLevel === 'critical') {
      base.push({
        id: `apr-${Date.now()}-adm`,
        authorityLabel: 'Diretoria / Gestor de Governança',
        requiredRole: 'admin',
        decision: 'pending',
      });
    }
    return base;
  }

  if (flowType === 'access_review') {
    return [
      {
        id: `apr-${Date.now()}-iam`,
        authorityLabel: 'IAM / Segurança da Informação',
        requiredRole: 'secops',
        decision: 'pending',
      },
    ];
  }

  if (flowType === 'capa') {
    return [
      {
        id: `apr-${Date.now()}-qa`,
        authorityLabel: 'Auditor Independente / Qualidade & SecOps',
        requiredRole: 'secops',
        decision: 'pending',
      },
    ];
  }

  // critical_change
  const cabBase: GovernanceApproval[] = [
    {
      id: `apr-${Date.now()}-cab1`,
      authorityLabel: 'Comitê CAB · Liderança de Operações',
      requiredRole: 'cab',
      decision: 'pending',
    },
    {
      id: `apr-${Date.now()}-sec2`,
      authorityLabel: 'Comitê CAB · Segurança & Risco (SecOps)',
      requiredRole: 'secops',
      decision: 'pending',
    },
  ];
  if (riskLevel === 'critical') {
    cabBase.push({
      id: `apr-${Date.now()}-ciso`,
      authorityLabel: 'Alçada Executiva / CISO',
      requiredRole: 'admin',
      decision: 'pending',
    });
  }
  return cabBase;
}

export function canActorApproveRole(
  actor: UserProfile,
  requiredRole: GovernanceApproval['requiredRole']
): boolean {
  if (actor.role === 'requester') return false;
  if (actor.role === 'admin') return true;
  if (requiredRole === 'admin') return false;
  if (requiredRole === 'secops') {
    return (
      actor.department.toLowerCase().includes('seguran') ||
      actor.jobTitle.toLowerCase().includes('secops') ||
      actor.jobTitle.toLowerCase().includes('ciso') ||
      actor.role === 'agent'
    );
  }
  // cab
  return actor.role === 'agent';
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
}

export function validateApprovalVote(
  process: GovernanceProcess,
  approval: GovernanceApproval,
  actor: UserProfile,
  decision: 'approved' | 'rejected',
  justification: string
): ValidationResult {
  if (actor.role === 'requester') {
    return {
      ok: false,
      error:
        'Perfil Solicitante não possui alçada para emitir pareceres de aprovação ou rejeição.',
    };
  }

  if (!canActorApproveRole(actor, approval.requiredRole)) {
    return {
      ok: false,
      error: `Esta alçada exige perfil ${approval.authorityLabel} (nível superior ao operador atual).`,
    };
  }

  if (
    (process.riskLevel === 'high' || process.riskLevel === 'critical') &&
    actor.id === process.requesterId &&
    decision === 'approved'
  ) {
    return {
      ok: false,
      error:
        'Segregação de Funções (SoD): o solicitante não pode aprovar processos de risco Alto ou Crítico.',
    };
  }

  if (decision === 'rejected' && justification.trim().length < 8) {
    return {
      ok: false,
      error:
        'Informe uma justificativa formal (mínimo 8 caracteres) ao rejeitar uma alçada.',
    };
  }

  return { ok: true };
}

export function validateGovernanceTransition(
  process: GovernanceProcess,
  nextStatus: GovernanceStatus,
  actor: UserProfile,
  justification: string,
  _evidenceIds: string[] = []
): ValidationResult {
  const allowed = getAvailableTransitions(process);
  if (!allowed.includes(nextStatus)) {
    return {
      ok: false,
      error: `Transição de estado não permitida para este fluxo (${process.status} -> ${nextStatus}).`,
    };
  }

  if (actor.role === 'requester' && nextStatus !== 'closed') {
    return {
      ok: false,
      error:
        'Operador sem permissão operacional para avançar estágios de governança.',
    };
  }

  if (!justification || justification.trim().length < 5) {
    return {
      ok: false,
      error:
        'Toda mudança de estado exige registro de justificativa na trilha de auditoria.',
    };
  }

  const isHighOrCritical =
    process.riskLevel === 'high' || process.riskLevel === 'critical';
  const sensitiveFinalStates: GovernanceStatus[] = [
    'active',
    'approved',
    'implemented',
    'certified',
    'verified_closed',
  ];

  if (
    isHighOrCritical &&
    sensitiveFinalStates.includes(nextStatus) &&
    actor.id === process.requesterId
  ) {
    return {
      ok: false,
      error:
        'Segregação de Funções (SoD): o mesmo usuário que abriu o processo de risco Alto/Crítico não pode efetivar sua conclusão/ativação.',
    };
  }

  // Regras específicas: 1. Exceção de Política / Segurança
  if (process.flowType === 'policy_exception' && process.exceptionData) {
    const exc = process.exceptionData;
    if (nextStatus === 'active') {
      if (!exc.compensatingControls.trim()) {
        return {
          ok: false,
          error:
            'Controles compensatórios obrigatórios antes de ativar uma exceção de segurança.',
        };
      }
      const expMs = new Date(exc.expiresAt).getTime();
      if (Number.isNaN(expMs) || expMs <= Date.now()) {
        return {
          ok: false,
          error:
            'A data de expiração da exceção deve estar no futuro para ativação.',
        };
      }
      const maxDays = process.riskLevel === 'critical' ? 90 : 180;
      if (expMs - Date.now() > maxDays * 24 * 3600_000) {
        return {
          ok: false,
          error: `Exceções de risco ${process.riskLevel.toUpperCase()} permitem validade máxima de ${maxDays} dias.`,
        };
      }
      const pendingOrRejected = process.approvals.some(
        (a) => a.decision !== 'approved'
      );
      if (pendingOrRejected) {
        return {
          ok: false,
          error:
            'Todas as alçadas de aprovação (SecOps/Diretoria) devem aprovar antes de ativar a exceção.',
        };
      }
    }
  }

  // Regras específicas: 2. Revisão Periódica de Acessos
  if (process.flowType === 'access_review' && process.accessReviewData) {
    const items = process.accessReviewData.items;
    if (
      nextStatus === 'certified' ||
      nextStatus === 'remediation_pending'
    ) {
      const hasPending = items.some((i) => i.decision === 'pending');
      if (hasPending) {
        return {
          ok: false,
          error:
            'Todos os acessos críticos da revisão devem possuir decisão (Confirmar, Ajustar ou Revogar) antes de avançar.',
        };
      }
    }
    if (nextStatus === 'certified') {
      const hasRevoked = items.some(
        (i) => i.decision === 'revoked' || i.decision === 'adjusted'
      );
      if (hasRevoked && process.evidences.length === 0) {
        return {
          ok: false,
          error:
            'Há acessos revogados/ajustados: anexe pelo menos uma evidência comprobatória antes de certificar o ciclo.',
        };
      }
    }
  }

  // Regras específicas: 3. CAPA
  if (process.flowType === 'capa' && process.capaData) {
    if (nextStatus === 'awaiting_verification') {
      const allDone = process.capaData.actionItems.every(
        (a) => a.status === 'verified'
      );
      if (!allDone) {
        return {
          ok: false,
          error:
            'Conclua e marque todas as ações corretivas/preventivas antes de enviar para verificação de eficácia.',
        };
      }
      if (process.evidences.length === 0) {
        return {
          ok: false,
          error:
            'É obrigatório anexar evidências técnicas de execução antes da verificação de eficácia do CAPA.',
        };
      }
    }
    if (nextStatus === 'verified_closed') {
      if (actor.id === process.requesterId) {
        return {
          ok: false,
          error:
            'A verificação independente de eficácia do CAPA deve ser feita por outro avaliador distinto do solicitante.',
        };
      }
      if (process.evidences.length === 0) {
        return {
          ok: false,
          error:
            'Não é possível encerrar o CAPA sem evidências anexadas na trilha de auditoria.',
        };
      }
    }
  }

  // Regras específicas: 4. Alçada e Trilha de Mudanças Críticas
  if (
    process.flowType === 'critical_change' &&
    process.criticalChangeData
  ) {
    const chg = process.criticalChangeData;
    if (
      nextStatus === 'approved' ||
      nextStatus === 'scheduled' ||
      nextStatus === 'implemented'
    ) {
      if (!chg.justification.trim() || !chg.rollbackPlan.trim()) {
        return {
          ok: false,
          error:
            'Justificativa de negócio e Plano de Rollback formal são obrigatórios para mudanças críticas.',
        };
      }
      const rejected = process.approvals.some(
        (a) => a.decision === 'rejected'
      );
      const approvedCount = process.approvals.filter(
        (a) => a.decision === 'approved'
      ).length;
      if (rejected) {
        return {
          ok: false,
          error: 'Mudança possui parecer rejeitado em alçada e não pode avançar.',
        };
      }
      if (approvedCount < chg.minimumApprovalsRequired) {
        return {
          ok: false,
          error: `Quórum mínimo não atingido (${approvedCount}/${chg.minimumApprovalsRequired} aprovações formais registradas).`,
        };
      }
    }
  }

  return { ok: true };
}

/**
 * Varredura automática de expiração de exceções e vencimento de CAPAs.
 * Gera entradas imutáveis de auditoria atribuídas ao Motor de Governança.
 */
export function sweepExpiredProcesses(
  processes: GovernanceProcess[],
  existingLogs: GovernanceAuditEntry[],
  nowIso: string = new Date().toISOString()
): {
  processes: GovernanceProcess[];
  addedLogs: GovernanceAuditEntry[];
} {
  const nowMs = new Date(nowIso).getTime();
  const addedLogs: GovernanceAuditEntry[] = [];
  let lastHash = existingLogs[0]?.integrityHash ?? 'GENESIS';

  const systemActor = {
    id: 'sys-governance',
    name: 'Motor Automático de Governança',
    jobTitle: 'Policy & SLA Watchdog',
    role: 'admin' as const,
  };

  const nextProcesses = processes.map((proc) => {
    if (
      proc.flowType === 'policy_exception' &&
      proc.status === 'active' &&
      proc.exceptionData
    ) {
      const expMs = new Date(proc.exceptionData.expiresAt).getTime();
      if (!Number.isNaN(expMs) && expMs <= nowMs) {
        const entry = createAuditEntry({
          processId: proc.id,
          processCode: proc.code,
          flowType: proc.flowType,
          actor: systemActor,
          action: 'Expiração automática de exceção de política',
          fieldChanged: 'status',
          previousValue: 'active',
          newValue: 'expired',
          justification: `Prazo de validade expirado em ${proc.exceptionData.expiresAt}. Controles temporários encerrados automaticamente.`,
          previousLogHash: lastHash,
          timestamp: nowIso,
        });
        lastHash = entry.integrityHash;
        addedLogs.push(entry);
        return {
          ...proc,
          status: 'expired' as GovernanceStatus,
          updatedAt: nowIso,
        };
      }
    }

    if (
      proc.flowType === 'capa' &&
      (proc.status === 'open' || proc.status === 'action_in_progress') &&
      proc.capaData
    ) {
      const dueMs = new Date(proc.capaData.dueDate).getTime();
      if (!Number.isNaN(dueMs) && dueMs < nowMs) {
        const entry = createAuditEntry({
          processId: proc.id,
          processCode: proc.code,
          flowType: proc.flowType,
          actor: systemActor,
          action: 'Sinalização automática de CAPA em atraso',
          fieldChanged: 'status',
          previousValue: proc.status,
          newValue: 'overdue',
          justification: `Prazo regulatório do plano CAPA (${proc.capaData.dueDate}) ultrapassado sem verificação de eficácia.`,
          previousLogHash: lastHash,
          timestamp: nowIso,
        });
        lastHash = entry.integrityHash;
        addedLogs.push(entry);
        return {
          ...proc,
          status: 'overdue' as GovernanceStatus,
          updatedAt: nowIso,
        };
      }
    }

    return proc;
  });

  return { processes: nextProcesses, addedLogs };
}
