import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileCheck2,
  FileText,
  GitBranch,
  GitPullRequest,
  History,
  KeyRound,
  Lock,
  Paperclip,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { GovernanceBpmnEditor } from './GovernanceBpmnEditor';
import { useItsm } from '../context/ItsmContext';
import type {
  AccessReviewItem,
  AppModule,
  CapaActionItem,
  GovernanceFlowType,
  GovernanceProcess,
  GovernanceRiskLevel,
  GovernanceStatus,
} from '../types/itsm';
import {
  formatDateTimeBr,
  formatDurationMs,
  GOVERNANCE_FLOW_LABELS,
  GOVERNANCE_FLOW_SHORT_LABELS,
  GOVERNANCE_RISK_LABELS,
  GOVERNANCE_STATUS_LABELS,
  GOVERNANCE_STATUS_TEXT_CLASS,
} from '../utils/itil';
import {
  canActorApproveRole,
  computeSha256HexAsync,
  getAvailableTransitions,
} from '../services/governanceWorkflow';

interface GovernanceProcessesModuleProps {
  onSelectTicket: (ticketId: string) => void;
  onNavigateModule: (module: AppModule) => void;
  globalSearch: string;
}

type DrawerTab = 'details' | 'approvals' | 'evidences' | 'audit';

export function GovernanceProcessesModule({
  onSelectTicket,
  onNavigateModule,
  globalSearch,
}: GovernanceProcessesModuleProps) {
  const {
    state,
    activeUser,
    nowMs,
    createGovernanceProcess,
    transitionGovernanceProcess,
    voteGovernanceApproval,
    decideAccessReviewItem,
    updateCapaActionStatus,
    addGovernanceEvidence,
    uploadEvidenceFileToServer,
  } = useItsm();

  const [auditVerifyStatus, setAuditVerifyStatus] = useState<string | null>(null);
  const [uploadedEvidenceUrl, setUploadedEvidenceUrl] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'queue' | 'diagrams' | 'audit'>('queue');
  const [diagramIdToOpen, setDiagramIdToOpen] = useState<string | null>(null);
  const [flowFilter, setFlowFilter] = useState<GovernanceFlowType | 'all'>('all');
  const [riskFilter, setRiskFilter] = useState<GovernanceRiskLevel | 'all'>('all');
  const [statusBucket, setStatusBucket] = useState<
    'all' | 'active_open' | 'pending_approval' | 'alerts' | 'closed'
  >('all');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFlowFilter, setAuditFlowFilter] = useState<GovernanceFlowType | 'all'>('all');

  const [selectedProcessId, setSelectedProcessId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('details');
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'success';
    message: string;
  } | null>(null);

  // Inputs no Drawer de Execução
  const [transitionJustification, setTransitionJustification] = useState('');
  const [approvalJustifications, setApprovalJustifications] = useState<Record<string, string>>({});
  const [accessJustifications, setAccessJustifications] = useState<Record<string, string>>({});
  const [autoCreateRevokeTicket, setAutoCreateRevokeTicket] = useState(true);

  // Evidência manual/arquivo
  const [evidenceTitle, setEvidenceTitle] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [evidenceJustification, setEvidenceJustification] = useState('');
  const [evidenceFileHash, setEvidenceFileHash] = useState<string | null>(null);
  const [evidenceSizeLabel, setEvidenceSizeLabel] = useState('Nota Técnica');
  const [evidenceMimeType, setEvidenceMimeType] = useState('text/plain');

  // Modal Novo Processo
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newFlowType, setNewFlowType] = useState<GovernanceFlowType>('policy_exception');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newRiskLevel, setNewRiskLevel] = useState<GovernanceRiskLevel>('high');
  const [newClientId, setNewClientId] = useState(
    state.activeClientFilter !== 'all'
      ? state.activeClientFilter
      : state.clients[0]?.id ?? 'cli-vidaplus'
  );
  const [newOwnerGroupId, setNewOwnerGroupId] = useState('grp-sec');
  const [newAssigneeId, setNewAssigneeId] = useState(
    state.users.find((u) => u.id === 'usr-juliana')?.id ?? state.users[0]?.id ?? ''
  );
  const [newLinkedTicketId, setNewLinkedTicketId] = useState('');
  const [newAssetIds, setNewAssetIds] = useState<string[]>([]);
  const [newJustification, setNewJustification] = useState('');

  // Campos condicionais: Exceção
  const [excPolicyRef, setExcPolicyRef] = useState('POL-SEC-014 · Segurança & Segmentação');
  const [excScope, setExcScope] = useState('');
  const [excControls, setExcControls] = useState('');
  const [excExpiresDays, setExcExpiresDays] = useState(30);

  // Campos condicionais: Revisão de Acessos
  const [revCycle, setRevCycle] = useState('Ciclo Q1-2027 · Acessos Críticos');
  const [revDueDays, setRevDueDays] = useState(10);
  const [revItemsDraft, setRevItemsDraft] = useState<
    Array<Omit<AccessReviewItem, 'id' | 'decision' | 'linkedRemediationTicketId'>>
  >([
    {
      principalName: 'dba_producao_n3 (PAM)',
      accountType: 'pam',
      systemOrAssetName: 'PostgreSQL Produção',
      privilegeLevel: 'Superuser Temporário',
      lastActivity: 'Há 3 dias',
    },
    {
      principalName: 'svc_integracao_legado',
      accountType: 'service',
      systemOrAssetName: 'API Gateway / Barramento',
      privilegeLevel: 'Token Leitura/Escrita',
      lastActivity: 'Há 45 dias',
    },
  ]);
  const [draftPrincipal, setDraftPrincipal] = useState('');
  const [draftAccountType, setDraftAccountType] = useState<'human' | 'service' | 'pam'>('human');
  const [draftSystem, setDraftSystem] = useState('');
  const [draftPrivilege, setDraftPrivilege] = useState('');

  // Campos condicionais: CAPA
  const [capaOriginType, setCapaOriginType] = useState<
    'incident_p1' | 'change_failure' | 'audit_finding' | 'problem'
  >('incident_p1');
  const [capaOriginRef, setCapaOriginRef] = useState('');
  const [capaRootCause, setCapaRootCause] = useState('');
  const [capaDueDays, setCapaDueDays] = useState(14);
  const [capaActionsDraft, setCapaActionsDraft] = useState<
    Array<Omit<CapaActionItem, 'id' | 'status'>>
  >([
    {
      title: 'Aplicar correção técnica definitiva e atualizar runbook operacional',
      actionType: 'corrective',
      ownerId: 'usr-carlos',
      ownerName: 'Carlos Eduardo Mendes',
      dueDate: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
    },
    {
      title: 'Criar monitoramento preventivo e regra automática de alerta',
      actionType: 'preventive',
      ownerId: 'usr-rafael',
      ownerName: 'Rafael Oliveira Costa',
      dueDate: new Date(Date.now() + 12 * 24 * 3600_000).toISOString(),
    },
  ]);
  const [draftCapaActionTitle, setDraftCapaActionTitle] = useState('');
  const [draftCapaActionType, setDraftCapaActionType] = useState<'corrective' | 'preventive'>(
    'corrective'
  );

  // Campos condicionais: Mudança Crítica
  const [chgTier, setChgTier] = useState<'tier_cab' | 'tier_executive_ciso'>('tier_executive_ciso');
  const [chgMinApprovals, setChgMinApprovals] = useState(2);
  const [chgImplPlan, setChgImplPlan] = useState('');
  const [chgRollbackPlan, setChgRollbackPlan] = useState('');
  const [chgChecklistOk, setChgChecklistOk] = useState(true);

  const clientScopedProcesses = useMemo(() => {
    return state.governanceProcesses.filter((p) =>
      state.activeClientFilter === 'all' ? true : p.clientId === state.activeClientFilter
    );
  }, [state.governanceProcesses, state.activeClientFilter]);

  const kpis = useMemo(() => {
    const sevenDaysMs = 7 * 24 * 3600_000;
    const exceptionsActive = clientScopedProcesses.filter(
      (p) => p.flowType === 'policy_exception' && p.status === 'active'
    );
    const exceptionsExpiringOrExpired = clientScopedProcesses.filter((p) => {
      if (p.flowType !== 'policy_exception' || !p.exceptionData) return false;
      if (p.status === 'expired') return true;
      if (p.status !== 'active') return false;
      const diff = new Date(p.exceptionData.expiresAt).getTime() - nowMs;
      return diff <= sevenDaysMs;
    });

    const reviewsPending = clientScopedProcesses.filter(
      (p) =>
        p.flowType === 'access_review' &&
        p.status !== 'certified' &&
        p.status !== 'closed'
    );
    const pendingAccountsCount = reviewsPending.reduce(
      (acc, p) =>
        acc +
        (p.accessReviewData?.items.filter((i) => i.decision === 'pending').length ?? 0),
      0
    );

    const capasOpen = clientScopedProcesses.filter(
      (p) => p.flowType === 'capa' && p.status !== 'verified_closed'
    );
    const capasOverdue = capasOpen.filter((p) => p.status === 'overdue');

    const criticalChangesPending = clientScopedProcesses.filter(
      (p) =>
        p.flowType === 'critical_change' &&
        (p.status === 'cab_review' || p.status === 'approved' || p.status === 'scheduled')
    );

    return {
      exceptionsActiveCount: exceptionsActive.length,
      exceptionsExpiringCount: exceptionsExpiringOrExpired.length,
      reviewsPendingCount: reviewsPending.length,
      pendingAccountsCount,
      capasOpenCount: capasOpen.length,
      capasOverdueCount: capasOverdue.length,
      criticalChangesCount: criticalChangesPending.length,
    };
  }, [clientScopedProcesses, nowMs]);

  const filteredProcesses = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return clientScopedProcesses.filter((p) => {
      if (flowFilter !== 'all' && p.flowType !== flowFilter) return false;
      if (riskFilter !== 'all' && p.riskLevel !== riskFilter) return false;

      if (statusBucket === 'active_open') {
        if (['closed', 'verified_closed', 'rejected', 'revoked', 'expired'].includes(p.status)) {
          return false;
        }
      } else if (statusBucket === 'pending_approval') {
        if (!['risk_review', 'pending_approval', 'cab_review', 'awaiting_verification'].includes(p.status)) {
          return false;
        }
      } else if (statusBucket === 'alerts') {
        const isExpiringSoon =
          p.flowType === 'policy_exception' &&
          p.status === 'active' &&
          p.exceptionData &&
          new Date(p.exceptionData.expiresAt).getTime() - nowMs <= 7 * 24 * 3600_000;
        if (
          p.status !== 'expired' &&
          p.status !== 'overdue' &&
          p.status !== 'remediation_pending' &&
          !isExpiringSoon
        ) {
          return false;
        }
      } else if (statusBucket === 'closed') {
        if (!['closed', 'verified_closed', 'certified', 'implemented', 'rejected', 'revoked'].includes(p.status)) {
          return false;
        }
      }

      if (q) {
        const clientName =
          state.clients.find((c) => c.id === p.clientId)?.name ?? '';
        const haystack = `${p.code} ${p.title} ${p.description} ${clientName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    clientScopedProcesses,
    flowFilter,
    riskFilter,
    statusBucket,
    globalSearch,
    state.clients,
    nowMs,
  ]);

  const selectedProcess: GovernanceProcess | null = useMemo(() => {
    if (!selectedProcessId) return null;
    return state.governanceProcesses.find((p) => p.id === selectedProcessId) ?? null;
  }, [selectedProcessId, state.governanceProcesses]);

  const selectedProcessLogs = useMemo(() => {
    if (!selectedProcess) return [];
    return state.governanceAuditLogs.filter((l) => l.processId === selectedProcess.id);
  }, [selectedProcess, state.governanceAuditLogs]);

  const filteredGlobalAuditLogs = useMemo(() => {
    const q = (auditSearch || globalSearch).trim().toLowerCase();
    return state.governanceAuditLogs.filter((log) => {
      if (auditFlowFilter !== 'all' && log.flowType !== auditFlowFilter) return false;
      if (q) {
        const hay = `${log.processCode} ${log.actorName} ${log.action} ${log.justification} ${log.integrityHash}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.governanceAuditLogs, auditSearch, globalSearch, auditFlowFilter]);

  const handleOpenProcess = (procId: string) => {
    setSelectedProcessId(procId);
    setDrawerTab('details');
    setFeedback(null);
    setTransitionJustification('');
  };

  const handleTransition = (nextStatus: GovernanceStatus) => {
    if (!selectedProcess) return;
    const res = transitionGovernanceProcess(
      selectedProcess.id,
      nextStatus,
      transitionJustification
    );
    if (!res.ok) {
      setFeedback({
        type: 'error',
        message: res.error ?? 'Transição não autorizada pelas regras de governança.',
      });
      return;
    }
    setTransitionJustification('');
    setFeedback({
      type: 'success',
      message: `Processo atualizado para "${GOVERNANCE_STATUS_LABELS[nextStatus]}" com registro na trilha imutável.`,
    });
  };

  const handleVote = (
    approvalId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!selectedProcess) return;
    const just = approvalJustifications[approvalId] ?? '';
    const res = voteGovernanceApproval(
      selectedProcess.id,
      approvalId,
      decision,
      just
    );
    if (!res.ok) {
      setFeedback({
        type: 'error',
        message: res.error ?? 'Não foi possível registrar o parecer.',
      });
      return;
    }
    setApprovalJustifications((prev) => ({ ...prev, [approvalId]: '' }));
    setFeedback({
      type: 'success',
      message:
        decision === 'approved'
          ? 'Parecer favorável gravado na trilha de auditoria.'
          : 'Rejeição registrada com justificativa formal.',
    });
  };

  const handleAccessDecision = (
    itemId: string,
    decision: AccessReviewItem['decision']
  ) => {
    if (!selectedProcess) return;
    const just = accessJustifications[itemId] ?? '';
    const res = decideAccessReviewItem(
      selectedProcess.id,
      itemId,
      decision,
      just,
      autoCreateRevokeTicket
    );
    if (!res.ok) {
      setFeedback({
        type: 'error',
        message: res.error ?? 'Erro ao registrar decisão de acesso.',
      });
      return;
    }
    setAccessJustifications((prev) => ({ ...prev, [itemId]: '' }));
    setFeedback({
      type: 'success',
      message:
        decision === 'revoked' && autoCreateRevokeTicket
          ? 'Acesso revogado na revisão e chamado de remediação aberto para SecOps.'
          : 'Decisão de acesso registrada na trilha de auditoria.',
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEvidenceTitle(file.name);
    setEvidenceMimeType(file.type || 'application/octet-stream');
    const kb = Math.max(1, Math.round(file.size / 1024));
    setEvidenceSizeLabel(kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
    const uploaded = await uploadEvidenceFileToServer(file);
    if (uploaded) {
      setEvidenceFileHash(uploaded.sha256Hash);
      setUploadedEvidenceUrl(uploaded.summaryOrUrl);
    } else {
      const buf = await file.arrayBuffer();
      const hex = await computeSha256HexAsync(buf);
      setEvidenceFileHash(hex);
      setUploadedEvidenceUrl(null);
    }
  };

  const handleAttachEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProcess || !evidenceTitle.trim()) return;
    const hash =
      evidenceFileHash ??
      (await computeSha256HexAsync(`${evidenceTitle}|${evidenceSummary}|${Date.now()}`));
    const summaryText = uploadedEvidenceUrl
      ? `${evidenceSummary.trim() || 'Arquivo armazenado no cofre do servidor.'} (${uploadedEvidenceUrl})`
      : evidenceSummary.trim() || 'Evidência comprobatória de controle/execução.';
    const created = addGovernanceEvidence(
      selectedProcess.id,
      {
        fileName: evidenceTitle.trim(),
        mimeType: evidenceMimeType,
        sizeLabel: evidenceSizeLabel,
        sha256Hash: hash,
        summaryOrUrl: summaryText,
      },
      evidenceJustification.trim() || `Anexo de evidência ${evidenceTitle.trim()}`
    );
    if (created) {
      setEvidenceTitle('');
      setEvidenceSummary('');
      setEvidenceJustification('');
      setEvidenceFileHash(null);
      setUploadedEvidenceUrl(null);
      setEvidenceSizeLabel('Nota Técnica');
      setEvidenceMimeType('text/plain');
      setFeedback({
        type: 'success',
        message: `Evidência "${created.fileName}" anexada com hash SHA-256 verificado.`,
      });
    }
  };

  const handleExportAuditLog = (format: 'json' | 'csv') => {
    const rows = filteredGlobalAuditLogs;
    let content = '';
    let mime = 'application/json';
    let ext = 'json';

    if (format === 'json') {
      content = JSON.stringify(rows, null, 2);
    } else {
      mime = 'text/csv;charset=utf-8;';
      ext = 'csv';
      const header = [
        'timestamp',
        'processCode',
        'flowType',
        'actorName',
        'actorRole',
        'action',
        'fieldChanged',
        'previousValue',
        'newValue',
        'justification',
        'integrityHash',
      ].join(';');
      const lines = rows.map((r) =>
        [
          r.timestamp,
          r.processCode,
          r.flowType,
          r.actorName,
          r.actorRole,
          r.action,
          r.fieldChanged ?? '',
          r.previousValue ?? '',
          r.newValue ?? '',
          r.justification.replace(/[\r\n;]+/g, ' '),
          r.integrityHash,
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(';')
      );
      content = [header, ...lines].join('\n');
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vertice-trilha-auditoria-governanca.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDescription.trim()) return;

    const created = createGovernanceProcess({
      flowType: newFlowType,
      title: newTitle.trim(),
      description: newDescription.trim(),
      riskLevel: newRiskLevel,
      clientId: newClientId,
      ownerGroupId: newOwnerGroupId,
      assigneeId: newAssigneeId || null,
      linkedTicketId: newLinkedTicketId || null,
      affectedAssetIds: newAssetIds,
      justification: newJustification.trim() || newDescription.trim(),
      exceptionData:
        newFlowType === 'policy_exception'
          ? {
              policyReference: excPolicyRef.trim() || 'POL-SEC-001',
              scopeDescription: excScope.trim() || newDescription.trim(),
              compensatingControls:
                excControls.trim() || 'Monitoramento SIEM 24x7 e revisão semanal de logs.',
              expiresAt: new Date(
                Date.now() + Math.max(1, Number(excExpiresDays) || 30) * 24 * 3600_000
              ).toISOString(),
              renewalCount: 0,
              autoRevokeOnExpiry: true,
            }
          : undefined,
      accessReviewCycle: revCycle,
      accessReviewDueDate: new Date(
        Date.now() + Math.max(1, Number(revDueDays) || 7) * 24 * 3600_000
      ).toISOString(),
      accessReviewItems: revItemsDraft,
      capaOriginType,
      capaOriginReference: capaOriginRef.trim() || 'Auditoria / Incidente P1',
      capaRootCauseSummary: capaRootCause.trim() || newDescription.trim(),
      capaDueDate: new Date(
        Date.now() + Math.max(1, Number(capaDueDays) || 14) * 24 * 3600_000
      ).toISOString(),
      capaActionItems: capaActionsDraft,
      criticalChangeData:
        newFlowType === 'critical_change'
          ? {
              authorityTier: chgTier,
              minimumApprovalsRequired: Math.max(2, Number(chgMinApprovals) || 2),
              windowStart: new Date(Date.now() + 24 * 3600_000).toISOString(),
              windowEnd: new Date(Date.now() + 26 * 3600_000).toISOString(),
              justification: newJustification.trim() || newDescription.trim(),
              implementationPlan:
                chgImplPlan.trim() || '1. Snapshot pré-janela\n2. Execução controlada\n3. Validação',
              rollbackPlan:
                chgRollbackPlan.trim() || 'Restaurar snapshot e reverter tráfego para nó secundário.',
              preChangeChecklistOk: chgChecklistOk,
            }
          : undefined,
    });

    setShowCreateModal(false);
    setNewTitle('');
    setNewDescription('');
    setNewJustification('');
    setNewAssetIds([]);
    setSelectedProcessId(created.id);
    setDrawerTab('details');
    setFeedback({
      type: 'success',
      message: `Processo ${created.code} aberto e registrado na trilha de auditoria imutável.`,
    });
  };

  const flowIcon = (flow: GovernanceFlowType) => {
    switch (flow) {
      case 'policy_exception':
        return ShieldAlert;
      case 'access_review':
        return KeyRound;
      case 'capa':
        return ClipboardCheck;
      case 'critical_change':
        return GitPullRequest;
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs de Governança & Conformidade */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="luminous-card luminous-amber rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Exceções de Segurança
            </span>
            <span className="w-8 h-8 rounded-lg icon-tile-amber flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.exceptionsActiveCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {kpis.exceptionsExpiringCount > 0 ? (
                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                  {kpis.exceptionsExpiringCount} expirando em ≤ 7d ou vencida(s)
                </span>
              ) : (
                'Todas dentro do prazo de validade'
              )}
            </div>
          </div>
        </div>

        <div className="luminous-card luminous-indigo rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Revisões de Acesso (PAM/IAM)
            </span>
            <span className="w-8 h-8 rounded-lg icon-tile-indigo flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.reviewsPendingCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {kpis.pendingAccountsCount} conta(s) aguardando certificação
            </div>
          </div>
        </div>

        <div className="luminous-card luminous-cyan rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Planos Corretivos (CAPA)
            </span>
            <span className="w-8 h-8 rounded-lg icon-tile-cyan flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.capasOpenCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {kpis.capasOverdueCount > 0 ? (
                <span className="text-rose-600 dark:text-rose-400 font-semibold">
                  {kpis.capasOverdueCount} CAPA(s) em atraso crítico
                </span>
              ) : (
                'Ações corretivas & preventivas no prazo'
              )}
            </div>
          </div>
        </div>

        <div className="luminous-card luminous-emerald rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Alçada & Trilha Imutável
            </span>
            <span className="w-8 h-8 rounded-lg icon-tile-emerald flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {kpis.criticalChangesCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {state.governanceAuditLogs.length} eventos encadeados em auditoria
            </div>
          </div>
        </div>
      </div>

      {/* Barra Superior de Visões e Ações */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('queue')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'queue'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Fila de Processos ({filteredProcesses.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('diagrams')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'diagrams'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5 text-amber-500" />
            Diagramas BPMN ({state.governanceDiagrams.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('audit')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              viewMode === 'audit'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5 text-cyan-500" />
            Trilha de Auditoria Global ({state.governanceAuditLogs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateModule('changes')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <GitPullRequest className="w-3.5 h-3.5 text-indigo-500" />
            Ver Mudanças (CAB)
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all whitespace-nowrap shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Processo de Governança
          </button>
        </div>
      </div>

      {viewMode === 'queue' ? (
        <>
          {/* Filtros da Fila */}
          <div className="luminous-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrar por fluxo de governança"
                value={flowFilter}
                onChange={(e) =>
                  setFlowFilter(e.target.value as GovernanceFlowType | 'all')
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="all">Todos os Fluxos (4)</option>
                <option value="policy_exception">1. Exceção de Política / Segurança</option>
                <option value="access_review">2. Revisão Periódica de Acessos</option>
                <option value="capa">3. Plano de Ação Corretiva (CAPA)</option>
                <option value="critical_change">4. Alçada de Mudança Crítica</option>
              </select>

              <select
                aria-label="Filtrar por nível de risco"
                value={riskFilter}
                onChange={(e) =>
                  setRiskFilter(e.target.value as GovernanceRiskLevel | 'all')
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="all">Todos os Riscos</option>
                <option value="critical">Risco Crítico</option>
                <option value="high">Risco Alto</option>
                <option value="medium">Risco Médio</option>
                <option value="low">Risco Baixo</option>
              </select>

              <select
                aria-label="Filtrar por estágio"
                value={statusBucket}
                onChange={(e) =>
                  setStatusBucket(e.target.value as typeof statusBucket)
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="all">Todos os Estágios</option>
                <option value="active_open">Em Andamento / Vigentes</option>
                <option value="pending_approval">Pendentes de Aprovação</option>
                <option value="alerts">Alertas (Expiração / Atraso / Remediação)</option>
                <option value="closed">Encerrados / Certificados</option>
              </select>
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Operador atual:{' '}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {activeUser.name}
              </span>{' '}
              · Perfil{' '}
              <span className="font-mono uppercase text-cyan-600 dark:text-cyan-400">
                {activeUser.role}
              </span>
            </div>
          </div>

          {/* Lista de Processos */}
          {filteredProcesses.length === 0 ? (
            <div className="luminous-card rounded-xl p-10 text-center space-y-2">
              <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Nenhum processo de governança encontrado neste filtro
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ajuste os filtros acima ou crie um novo fluxo de exceção, revisão de acesso, CAPA ou mudança crítica.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredProcesses.map((proc) => {
                const Icon = flowIcon(proc.flowType);
                const client = state.clients.find((c) => c.id === proc.clientId);
                const requester = state.users.find((u) => u.id === proc.requesterId);
                const linkedTicket = proc.linkedTicketId
                  ? state.tickets.find((t) => t.id === proc.linkedTicketId)
                  : null;
                const approvedCount = proc.approvals.filter(
                  (a) => a.decision === 'approved'
                ).length;

                let deadlineInfo = '';
                let deadlineAlert = false;
                if (proc.flowType === 'policy_exception' && proc.exceptionData) {
                  const diff = new Date(proc.exceptionData.expiresAt).getTime() - nowMs;
                  if (diff <= 0 || proc.status === 'expired') {
                    deadlineInfo = 'Expirada';
                    deadlineAlert = true;
                  } else {
                    deadlineInfo = `Expira em ${formatDurationMs(diff)}`;
                    deadlineAlert = diff <= 7 * 24 * 3600_000;
                  }
                } else if (proc.flowType === 'capa' && proc.capaData) {
                  const diff = new Date(proc.capaData.dueDate).getTime() - nowMs;
                  const doneCount = proc.capaData.actionItems.filter(
                    (a) => a.status === 'verified'
                  ).length;
                  deadlineInfo = `Ações ${doneCount}/${proc.capaData.actionItems.length} · Prazo ${
                    diff <= 0 ? 'Vencido' : formatDurationMs(diff)
                  }`;
                  deadlineAlert = diff <= 0 || proc.status === 'overdue';
                } else if (proc.flowType === 'access_review' && proc.accessReviewData) {
                  const pending = proc.accessReviewData.items.filter(
                    (i) => i.decision === 'pending'
                  ).length;
                  const revoked = proc.accessReviewData.items.filter(
                    (i) => i.decision === 'revoked'
                  ).length;
                  deadlineInfo = `${pending} pendente(s) · ${revoked} revogado(s)`;
                  deadlineAlert = revoked > 0;
                } else if (proc.flowType === 'critical_change' && proc.criticalChangeData) {
                  deadlineInfo = `Janela ${formatDateTimeBr(proc.criticalChangeData.windowStart)}`;
                }

                return (
                  <div
                    key={proc.id}
                    className="luminous-card rounded-xl p-5 hover:border-cyan-500/50 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-900 dark:text-white">
                            <Icon className="w-3.5 h-3.5 text-cyan-500" />
                            {proc.code}
                          </span>
                          <span>·</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {GOVERNANCE_FLOW_SHORT_LABELS[proc.flowType]}
                          </span>
                          <span>·</span>
                          <span className={GOVERNANCE_RISK_LABELS[proc.riskLevel].textClass}>
                            Risco {GOVERNANCE_RISK_LABELS[proc.riskLevel].label}
                          </span>
                          <span>·</span>
                          <span
                            className={`font-semibold ${GOVERNANCE_STATUS_TEXT_CLASS[proc.status]}`}
                          >
                            {GOVERNANCE_STATUS_LABELS[proc.status]}
                          </span>
                          {client && (
                            <>
                              <span>·</span>
                              <span>{client.name}</span>
                            </>
                          )}
                        </div>

                        <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                          {proc.title}
                        </h3>

                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {proc.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>Solicitante: {requester?.name ?? 'Equipe Técnica'}</span>
                          <span>·</span>
                          <span>
                            Alçadas: {approvedCount}/{proc.approvals.length} aprovada(s)
                          </span>
                          <span>·</span>
                          <span>{proc.evidences.length} evidência(s)</span>
                          {deadlineInfo && (
                            <>
                              <span>·</span>
                              <span
                                className={
                                  deadlineAlert
                                    ? 'font-semibold text-rose-600 dark:text-rose-400'
                                    : 'text-slate-600 dark:text-slate-300'
                                }
                              >
                                {deadlineInfo}
                              </span>
                            </>
                          )}
                          {linkedTicket && (
                            <>
                              <span>·</span>
                              <button
                                type="button"
                                onClick={() => onSelectTicket(linkedTicket.id)}
                                className="font-mono font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                              >
                                {linkedTicket.code}
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const matchDiag = state.governanceDiagrams.find(
                              (d) => d.flowType === proc.flowType
                            );
                            setDiagramIdToOpen(matchDiag?.id ?? null);
                            setViewMode('diagrams');
                          }}
                          title="Abrir diagrama BPMN deste fluxo"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
                        >
                          <GitBranch className="w-3.5 h-3.5 text-amber-500" />
                          <span className="hidden sm:inline">Diagrama</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenProcess(proc.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300 whitespace-nowrap"
                        >
                          Gerenciar & Auditar
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : viewMode === 'diagrams' ? (
        <GovernanceBpmnEditor
          key={diagramIdToOpen ?? 'default-diagram'}
          initialDiagramId={diagramIdToOpen}
        />
      ) : (
        /* Visão Global da Trilha de Auditoria Imutável */
        <div className="luminous-card rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Buscar por código, ator, ação ou hash..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <select
                aria-label="Filtrar trilha por fluxo"
                value={auditFlowFilter}
                onChange={(e) =>
                  setAuditFlowFilter(e.target.value as GovernanceFlowType | 'all')
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="all">Todos os Fluxos</option>
                <option value="policy_exception">Exceção de Política</option>
                <option value="access_review">Revisão de Acessos</option>
                <option value="capa">CAPA</option>
                <option value="critical_change">Mudança Crítica / CAB</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const resp = await fetch('/api/audit/verify');
                    const json = (await resp.json()) as {
                      valid?: boolean;
                      entries?: number;
                      headHash?: string;
                    };
                    setAuditVerifyStatus(
                      json.valid
                        ? `Cadeia íntegra no servidor (${json.entries ?? 0} registros · Topo ${String(json.headHash || '').slice(0, 12)})`
                        : 'Divergência detectada na cadeia NDJSON do servidor.'
                    );
                  } catch {
                    setAuditVerifyStatus(
                      'Não foi possível consultar /api/audit/verify no momento.'
                    );
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Verificar Cadeia no Servidor
              </button>
              <button
                type="button"
                onClick={() => handleExportAuditLog('csv')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportAuditLog('json')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar JSON
              </button>
            </div>
          </div>

          {auditVerifyStatus && (
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/60 dark:bg-emerald-950/25 text-xs font-mono text-emerald-800 dark:text-emerald-300">
              {auditVerifyStatus}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Processo</th>
                  <th className="py-3 px-4">Autor & Papel</th>
                  <th className="py-3 px-4">Ação & Transição</th>
                  <th className="py-3 px-4">Justificativa</th>
                  <th className="py-3 px-4">Selo de Integridade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {filteredGlobalAuditLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 align-top"
                  >
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {formatDateTimeBr(log.timestamp)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          const exists = state.governanceProcesses.some(
                            (p) => p.id === log.processId
                          );
                          if (exists) {
                            setViewMode('queue');
                            handleOpenProcess(log.processId);
                          }
                        }}
                        className="font-mono font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                      >
                        {log.processCode}
                      </button>
                      <div className="text-[10px] text-slate-500">
                        {GOVERNANCE_FLOW_SHORT_LABELS[log.flowType]}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {log.actorName}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {log.actorRole}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {log.action}
                      </div>
                      {log.fieldChanged && (
                        <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                          {log.fieldChanged}: {log.previousValue ?? '-'} →{' '}
                          {log.newValue ?? '-'}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                      {log.justification}
                    </td>
                    <td className="py-3 px-4 font-mono text-[10px] text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {log.integrityHash}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Drawer Lateral de Execução, Aprovação e Auditoria */}
      {selectedProcess && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes do processo ${selectedProcess.code}`}
        >
          <div className="w-full max-w-3xl h-full bg-white dark:bg-[#061128] border-l border-slate-200 dark:border-[#1B3B6F] shadow-2xl flex flex-col overflow-hidden">
            {/* Cabeçalho do Drawer */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {selectedProcess.code}
                  </span>
                  <span>·</span>
                  <span>{GOVERNANCE_FLOW_LABELS[selectedProcess.flowType]}</span>
                  <span>·</span>
                  <span
                    className={
                      GOVERNANCE_RISK_LABELS[selectedProcess.riskLevel].textClass
                    }
                  >
                    Risco {GOVERNANCE_RISK_LABELS[selectedProcess.riskLevel].label}
                  </span>
                  <span>·</span>
                  <span
                    className={`font-semibold ${
                      GOVERNANCE_STATUS_TEXT_CLASS[selectedProcess.status]
                    }`}
                  >
                    {GOVERNANCE_STATUS_LABELS[selectedProcess.status]}
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {selectedProcess.title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const matchDiag = state.governanceDiagrams.find(
                      (d) => d.flowType === selectedProcess.flowType
                    );
                    setDiagramIdToOpen(matchDiag?.id ?? null);
                    setSelectedProcessId(null);
                    setViewMode('diagrams');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <GitBranch className="w-3.5 h-3.5 text-amber-500" />
                  Diagrama BPMN
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedProcessId(null)}
                  aria-label="Fechar painel do processo"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Navegação de Abas do Drawer */}
            <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto shrink-0">
              {(
                [
                  { id: 'details', label: 'Detalhes & Controles', icon: FileText },
                  {
                    id: 'approvals',
                    label: `Alçada & Aprovações (${selectedProcess.approvals.length})`,
                    icon: ShieldCheck,
                  },
                  {
                    id: 'evidences',
                    label: `Evidências (${selectedProcess.evidences.length})`,
                    icon: Paperclip,
                  },
                  {
                    id: 'audit',
                    label: `Trilha Imutável (${selectedProcessLogs.length})`,
                    icon: History,
                  },
                ] as const
              ).map((t) => {
                const TabIcon = t.icon;
                const active = drawerTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDrawerTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                      active
                        ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <TabIcon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Conteúdo do Drawer */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {feedback && (
                <div
                  className={`rounded-lg border px-4 py-3 text-xs flex items-start gap-2.5 ${
                    feedback.type === 'error'
                      ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200'
                  }`}
                >
                  {feedback.type === 'error' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.message}</span>
                </div>
              )}

              {drawerTab === 'details' && (
                <div className="space-y-6">
                  {/* Resumo e vínculos ITSM/CMDB */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-3 text-xs">
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {selectedProcess.description}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px]">
                      <div>
                        <span className="text-slate-500 block">Cliente</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {state.clients.find((c) => c.id === selectedProcess.clientId)
                            ?.name ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Solicitante</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {state.users.find((u) => u.id === selectedProcess.requesterId)
                            ?.name ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Grupo Responsável</span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {state.groups.find((g) => g.id === selectedProcess.ownerGroupId)
                            ?.name ?? '-'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Atualizado em</span>
                        <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatDateTimeBr(selectedProcess.updatedAt)}
                        </span>
                      </div>
                    </div>

                    {selectedProcess.affectedAssetIds.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="text-slate-500">Ativos CMDB impactados:</span>
                        {selectedProcess.affectedAssetIds.map((aid) => {
                          const asset = state.assets.find((a) => a.id === aid);
                          return asset ? (
                            <span
                              key={aid}
                              className="font-mono font-semibold text-slate-800 dark:text-cyan-300"
                            >
                              {asset.tag}
                            </span>
                          ) : null;
                        })}
                      </div>
                    )}
                  </div>

                  {/* Painel específico: 1. Exceção de Política */}
                  {selectedProcess.flowType === 'policy_exception' &&
                    selectedProcess.exceptionData && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center justify-between gap-2">
                          <span>Parâmetros da Exceção & Controles Compensatórios</span>
                          <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">
                            Expira em {formatDateTimeBr(selectedProcess.exceptionData.expiresAt)}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <div className="text-[11px] text-slate-500">Política Referenciada</div>
                            <div className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                              {selectedProcess.exceptionData.policyReference}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500">Renovações / Revogação</div>
                            <div className="font-mono text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                              {selectedProcess.exceptionData.renewalCount} renovação(ões) ·{' '}
                              {selectedProcess.exceptionData.autoRevokeOnExpiry
                                ? 'Expiração automática ativa'
                                : 'Manual'}
                            </div>
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Escopo Técnico</div>
                          <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 mt-0.5">
                            {selectedProcess.exceptionData.scopeDescription}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-slate-500">Controles Compensatórios Obrigatórios</div>
                          <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                            {selectedProcess.exceptionData.compensatingControls}
                          </p>
                        </div>
                      </div>
                    )}

                  {/* Painel específico: 2. Revisão Periódica de Acessos */}
                  {selectedProcess.flowType === 'access_review' &&
                    selectedProcess.accessReviewData && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              Matriz de Certificação de Acessos Críticos
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Ciclo: {selectedProcess.accessReviewData.reviewCycle} · Prazo:{' '}
                              {formatDateTimeBr(selectedProcess.accessReviewData.dueDate)}
                            </div>
                          </div>
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={autoCreateRevokeTicket}
                              onChange={(e) => setAutoCreateRevokeTicket(e.target.checked)}
                              className="rounded border-slate-300"
                            />
                            Abrir chamado SecOps ao revogar/ajustar
                          </label>
                        </div>

                        <div className="space-y-3">
                          {selectedProcess.accessReviewData.items.map((item) => {
                            const decisionColor =
                              item.decision === 'confirmed'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : item.decision === 'revoked'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : item.decision === 'adjusted'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-slate-500';
                            return (
                              <div
                                key={item.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-2"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                        {item.principalName}
                                      </span>
                                      <span className="text-[10px] uppercase font-mono text-slate-500">
                                        {item.accountType}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                      {item.systemOrAssetName} · {item.privilegeLevel}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      Última atividade: {item.lastActivity}
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <span className={`font-semibold uppercase text-[11px] ${decisionColor}`}>
                                      {item.decision === 'pending'
                                        ? 'Pendente'
                                        : item.decision === 'confirmed'
                                          ? 'Confirmado'
                                          : item.decision === 'revoked'
                                            ? 'Revogado'
                                            : 'Ajustado'}
                                    </span>
                                    {item.decidedByName && (
                                      <div className="text-[10px] text-slate-500">
                                        por {item.decidedByName}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {item.linkedRemediationTicketId && (
                                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                    Chamado de remediação vinculado:{' '}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onSelectTicket(item.linkedRemediationTicketId!)
                                      }
                                      className="font-mono font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                                    >
                                      {state.tickets.find(
                                        (t) => t.id === item.linkedRemediationTicketId
                                      )?.code ?? item.linkedRemediationTicketId}
                                    </button>
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  <input
                                    type="text"
                                    value={accessJustifications[item.id] ?? ''}
                                    onChange={(e) =>
                                      setAccessJustifications((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Justificativa obrigatória ao revogar/ajustar..."
                                    className="flex-1 min-w-[180px] rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAccessDecision(item.id, 'confirmed')}
                                    className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAccessDecision(item.id, 'adjusted')}
                                    className="rounded-md bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
                                  >
                                    Ajustar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAccessDecision(item.id, 'revoked')}
                                    className="rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                                  >
                                    Revogar
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                  {/* Painel específico: 3. CAPA */}
                  {selectedProcess.flowType === 'capa' && selectedProcess.capaData && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            Plano de Ação Corretiva e Preventiva (CAPA)
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Origem: {selectedProcess.capaData.originReference} · Prazo:{' '}
                            {formatDateTimeBr(selectedProcess.capaData.dueDate)}
                          </div>
                        </div>
                        {selectedProcess.capaData.effectivenessVerifiedByName && (
                          <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Eficácia verificada por{' '}
                            {selectedProcess.capaData.effectivenessVerifiedByName}
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="text-[11px] text-slate-500">Resumo de Causa Raiz (RCA)</div>
                        <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {selectedProcess.capaData.rootCauseSummary}
                        </p>
                      </div>

                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          Ações Vinculadas
                        </div>
                        {selectedProcess.capaData.actionItems.map((act) => (
                          <div
                            key={act.id}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-3 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] uppercase text-cyan-600 dark:text-cyan-400">
                                  {act.actionType === 'corrective' ? 'Corretiva' : 'Preventiva'}
                                </span>
                                <span className="font-medium text-slate-900 dark:text-white">
                                  {act.title}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Responsável: {act.ownerName} · Prazo: {formatDateTimeBr(act.dueDate)}
                              </div>
                            </div>
                            <select
                              aria-label={`Status da ação ${act.title}`}
                              value={act.status}
                              onChange={(e) => {
                                const res = updateCapaActionStatus(
                                  selectedProcess.id,
                                  act.id,
                                  e.target.value as CapaActionItem['status']
                                );
                                if (!res.ok) {
                                  setFeedback({
                                    type: 'error',
                                    message: res.error ?? 'Erro ao atualizar ação CAPA.',
                                  });
                                }
                              }}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            >
                              <option value="open">Aberta</option>
                              <option value="in_progress">Em Execução</option>
                              <option value="verified">Concluída / Verificada</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Painel específico: 4. Mudança Crítica */}
                  {selectedProcess.flowType === 'critical_change' &&
                    selectedProcess.criticalChangeData && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Pacote Técnico & Alçada de Mudança Crítica
                          </span>
                          <span className="font-mono text-[11px] text-cyan-600 dark:text-cyan-400 tabular-nums">
                            Quórum mínimo: {selectedProcess.criticalChangeData.minimumApprovalsRequired}{' '}
                            aprovação(ões)
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <div className="text-[11px] text-slate-500">Justificativa Executiva</div>
                            <p className="text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                              {selectedProcess.criticalChangeData.justification}
                            </p>
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500">Janela Programada</div>
                            <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums">
                              {formatDateTimeBr(selectedProcess.criticalChangeData.windowStart)} →{' '}
                              {formatDateTimeBr(selectedProcess.criticalChangeData.windowEnd)}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                          <div>
                            <div className="text-[11px] text-slate-500">Plano de Implementação</div>
                            <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line mt-0.5 leading-relaxed">
                              {selectedProcess.criticalChangeData.implementationPlan}
                            </p>
                          </div>
                          <div>
                            <div className="text-[11px] text-slate-500">Plano de Rollback (Contingência)</div>
                            <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line mt-0.5 leading-relaxed">
                              {selectedProcess.criticalChangeData.rollbackPlan}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                  {/* Controle de Transição de Estado */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      Transição de Estágio (Máquina de Estados + Auditoria)
                    </div>
                    {getAvailableTransitions(selectedProcess).length === 0 ? (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Este processo atingiu um estado terminal e está bloqueado para alterações estruturais.
                      </div>
                    ) : (
                      <>
                        <textarea
                          rows={2}
                          value={transitionJustification}
                          onChange={(e) => setTransitionJustification(e.target.value)}
                          placeholder="Justificativa obrigatória para a trilha de auditoria (mínimo 5 caracteres)..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          {getAvailableTransitions(selectedProcess).map((nextSt) => (
                            <button
                              key={nextSt}
                              type="button"
                              onClick={() => handleTransition(nextSt)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300"
                            >
                              Avançar para: {GOVERNANCE_STATUS_LABELS[nextSt]}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {drawerTab === 'approvals' && (
                <div className="space-y-4">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Fluxo com segregação de funções (SoD): processos de risco{' '}
                    <span className="font-semibold">Alto</span> ou{' '}
                    <span className="font-semibold">Crítico</span> impedem autoaprovação pelo solicitante.
                  </div>

                  {selectedProcess.approvals.map((apr) => {
                    const eligible = canActorApproveRole(activeUser, apr.requiredRole);
                    const isSelfHighRisk =
                      (selectedProcess.riskLevel === 'high' ||
                        selectedProcess.riskLevel === 'critical') &&
                      activeUser.id === selectedProcess.requesterId;

                    return (
                      <div
                        key={apr.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {apr.authorityLabel}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Papel exigido: <span className="font-mono uppercase">{apr.requiredRole}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 font-semibold">
                            {apr.decision === 'approved' ? (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-4 h-4" />
                                Aprovado
                              </span>
                            ) : apr.decision === 'rejected' ? (
                              <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                                <XCircle className="w-4 h-4" />
                                Rejeitado
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                <Clock className="w-4 h-4" />
                                Pendente
                              </span>
                            )}
                          </div>
                        </div>

                        {apr.decidedAt && (
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-2.5 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                            <div>
                              Decidido por <span className="font-semibold">{apr.memberName}</span> em{' '}
                              <span className="font-mono tabular-nums">
                                {formatDateTimeBr(apr.decidedAt)}
                              </span>
                            </div>
                            {apr.justification && <div>Parecer: {apr.justification}</div>}
                          </div>
                        )}

                        {apr.decision === 'pending' && (
                          <div className="space-y-2 pt-1">
                            {(!eligible || isSelfHighRisk) && (
                              <div className="text-[11px] text-amber-600 dark:text-amber-400">
                                {isSelfHighRisk
                                  ? 'Bloqueio SoD: você é o solicitante deste processo e não pode aprová-lo.'
                                  : `Operador atual (${activeUser.name}) não possui alçada ${apr.requiredRole.toUpperCase()}.`}
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={approvalJustifications[apr.id] ?? ''}
                                onChange={(e) =>
                                  setApprovalJustifications((prev) => ({
                                    ...prev,
                                    [apr.id]: e.target.value,
                                  }))
                                }
                                placeholder="Parecer / justificativa formal da alçada..."
                                className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => handleVote(apr.id, 'approved')}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                              >
                                Aprovar Alçada
                              </button>
                              <button
                                type="button"
                                onClick={() => handleVote(apr.id, 'rejected')}
                                className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-400"
                              >
                                Rejeitar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {drawerTab === 'evidences' && (
                <div className="space-y-6">
                  <form
                    onSubmit={handleAttachEvidence}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Upload className="w-4 h-4 text-cyan-500" />
                      Anexar Evidência Comprobatória (com cálculo SHA-256)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Arquivo Real (opcional, gera SHA-256)
                        </label>
                        <input
                          type="file"
                          onChange={handleFileChange}
                          className="w-full text-[11px] text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-cyan-500/15 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-cyan-700 dark:file:text-cyan-300"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Nome / Documento da Evidência *
                        </label>
                        <input
                          type="text"
                          required
                          value={evidenceTitle}
                          onChange={(e) => setEvidenceTitle(e.target.value)}
                          placeholder="Ex: print-revogacao-pam.png ou laudo-pentest.pdf"
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    <input
                      type="text"
                      value={evidenceSummary}
                      onChange={(e) => setEvidenceSummary(e.target.value)}
                      placeholder="URL do repositório ou resumo técnico do anexo..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />

                    <input
                      type="text"
                      value={evidenceJustification}
                      onChange={(e) => setEvidenceJustification(e.target.value)}
                      placeholder="Justificativa do anexo para a trilha de auditoria..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />

                    {evidenceFileHash && (
                      <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 break-all">
                        SHA-256 calculado: {evidenceFileHash}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-cyan-700"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        Registrar Evidência
                      </button>
                    </div>
                  </form>

                  <div className="space-y-2.5">
                    {selectedProcess.evidences.length === 0 ? (
                      <div className="text-xs text-slate-500 text-center py-6">
                        Nenhuma evidência anexada a este processo até o momento.
                      </div>
                    ) : (
                      selectedProcess.evidences.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-slate-900 dark:text-white">
                              {ev.fileName}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              {ev.sizeLabel} · {formatDateTimeBr(ev.uploadedAt)}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-300">
                            {ev.summaryOrUrl}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] text-slate-500">
                            <span>Enviado por: {ev.uploadedByName}</span>
                            <span className="font-mono text-emerald-700 dark:text-emerald-400">
                              SHA-256: {ev.sha256Hash.slice(0, 24)}...
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {drawerTab === 'audit' && (
                <div className="space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Registro append-only imutável: nenhuma entrada pode ser editada ou removida após a gravação.
                  </div>
                  {selectedProcessLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {log.action}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {formatDateTimeBr(log.timestamp)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        Autor: <span className="font-medium">{log.actorName}</span> ·{' '}
                        {log.actorRole}
                      </div>
                      {log.fieldChanged && (
                        <div className="font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
                          Campo {log.fieldChanged}: {log.previousValue ?? '-'} →{' '}
                          {log.newValue ?? '-'}
                        </div>
                      )}
                      <div className="text-slate-700 dark:text-slate-300">
                        Justificativa: {log.justification}
                      </div>
                      <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                        Integridade: {log.integrityHash}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Novo Processo de Governança (Campos Condicionais por Fluxo) */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Novo Processo de Governança"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#07142C] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Abrir Processo de Governança & Conformidade
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleCreateSubmit}
              className="flex-1 overflow-y-auto p-6 space-y-4 text-xs"
            >
              {/* Seletor do Tipo de Fluxo */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    'policy_exception',
                    'access_review',
                    'capa',
                    'critical_change',
                  ] as GovernanceFlowType[]
                ).map((ft) => {
                  const Icon = flowIcon(ft);
                  const active = newFlowType === ft;
                  return (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setNewFlowType(ft)}
                      className={`flex flex-col items-start gap-1.5 rounded-lg border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[11px] leading-tight">
                        {GOVERNANCE_FLOW_SHORT_LABELS[ft]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Título do Processo *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Descreva objetivamente a exceção, revisão, CAPA ou mudança..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Cliente
                  </label>
                  <select
                    value={newClientId}
                    onChange={(e) => setNewClientId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nível de Risco
                  </label>
                  <select
                    value={newRiskLevel}
                    onChange={(e) =>
                      setNewRiskLevel(e.target.value as GovernanceRiskLevel)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="low">Baixo</option>
                    <option value="medium">Médio</option>
                    <option value="high">Alto (Exige SoD)</option>
                    <option value="critical">Crítico (Dupla Alçada + SoD)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Grupo Responsável
                  </label>
                  <select
                    value={newOwnerGroupId}
                    onChange={(e) => setNewOwnerGroupId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {state.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Executor Designado
                  </label>
                  <select
                    value={newAssigneeId}
                    onChange={(e) => setNewAssigneeId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {state.users
                      .filter((u) => u.role !== 'requester')
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.jobTitle})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Chamado Relacionado (opcional)
                  </label>
                  <select
                    value={newLinkedTicketId}
                    onChange={(e) => setNewLinkedTicketId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Nenhum chamado vinculado</option>
                    {state.tickets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} · {t.title.slice(0, 40)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Descrição Técnica & Contexto *
                </label>
                <textarea
                  rows={2}
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              {/* Campos Condicionais por Fluxo */}
              {newFlowType === 'policy_exception' && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                  <div className="font-semibold text-amber-700 dark:text-amber-300">
                    Campos Específicos: Exceção de Política / Segurança
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Política / Norma Violada
                      </label>
                      <input
                        type="text"
                        value={excPolicyRef}
                        onChange={(e) => setExcPolicyRef(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Validade (dias · máx {newRiskLevel === 'critical' ? 90 : 180})
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={newRiskLevel === 'critical' ? 90 : 180}
                        value={excExpiresDays}
                        onChange={(e) => setExcExpiresDays(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={excScope}
                    onChange={(e) => setExcScope(e.target.value)}
                    placeholder="Escopo (IPs, VLAN, portas ou aplicações abrangidas)..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <textarea
                    rows={2}
                    value={excControls}
                    onChange={(e) => setExcControls(e.target.value)}
                    placeholder="Controles compensatórios obrigatórios durante a exceção..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              )}

              {newFlowType === 'access_review' && (
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 space-y-3">
                  <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                    Campos Específicos: Revisão Periódica de Acessos
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Ciclo de Revisão
                      </label>
                      <input
                        type="text"
                        value={revCycle}
                        onChange={(e) => setRevCycle(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Prazo (dias)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={revDueDays}
                        onChange={(e) => setRevDueDays(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {revItemsDraft.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-950/80 px-3 py-1.5 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="truncate">
                          <span className="font-mono font-semibold">{item.principalName}</span>{' '}
                          · {item.systemOrAssetName} ({item.privilegeLevel})
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setRevItemsDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={draftPrincipal}
                      onChange={(e) => setDraftPrincipal(e.target.value)}
                      placeholder="Conta / Principal"
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    />
                    <select
                      value={draftAccountType}
                      onChange={(e) =>
                        setDraftAccountType(e.target.value as 'human' | 'service' | 'pam')
                      }
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="human">Humana</option>
                      <option value="pam">Cofre PAM</option>
                      <option value="service">Serviço</option>
                    </select>
                    <input
                      type="text"
                      value={draftSystem}
                      onChange={(e) => setDraftSystem(e.target.value)}
                      placeholder="Sistema / Servidor"
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    />
                    <div className="flex gap-1">
                      <input
                        type="text"
                        value={draftPrivilege}
                        onChange={(e) => setDraftPrivilege(e.target.value)}
                        placeholder="Privilégio"
                        className="flex-1 min-w-0 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!draftPrincipal.trim()) return;
                          setRevItemsDraft((prev) => [
                            ...prev,
                            {
                              principalName: draftPrincipal.trim(),
                              accountType: draftAccountType,
                              systemOrAssetName: draftSystem.trim() || 'Infraestrutura Crítica',
                              privilegeLevel: draftPrivilege.trim() || 'Administrador',
                              lastActivity: 'Recente',
                            },
                          ]);
                          setDraftPrincipal('');
                          setDraftSystem('');
                          setDraftPrivilege('');
                        }}
                        className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {newFlowType === 'capa' && (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-3">
                  <div className="font-semibold text-cyan-700 dark:text-cyan-300">
                    Campos Específicos: Plano de Ação Corretiva (CAPA)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Origem
                      </label>
                      <select
                        value={capaOriginType}
                        onChange={(e) =>
                          setCapaOriginType(e.target.value as typeof capaOriginType)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="incident_p1">Incidente Crítico P1</option>
                        <option value="change_failure">Falha / Rollback de Mudança</option>
                        <option value="audit_finding">Apontamento de Auditoria</option>
                        <option value="problem">Problema / Causa Raiz (PRB)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Referência Origem
                      </label>
                      <input
                        type="text"
                        value={capaOriginRef}
                        onChange={(e) => setCapaOriginRef(e.target.value)}
                        placeholder="Ex: INC-2026-0142"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Prazo Final (dias)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={capaDueDays}
                        onChange={(e) => setCapaDueDays(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={capaRootCause}
                    onChange={(e) => setCapaRootCause(e.target.value)}
                    placeholder="Análise de Causa Raiz (5 Porquês / Ishikawa)..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <div className="space-y-1.5">
                    {capaActionsDraft.map((act, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-950/80 px-3 py-1.5 border border-slate-200 dark:border-slate-800"
                      >
                        <span className="truncate">
                          [{act.actionType === 'corrective' ? 'Corretiva' : 'Preventiva'}]{' '}
                          {act.title}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCapaActionsDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={draftCapaActionType}
                      onChange={(e) =>
                        setDraftCapaActionType(
                          e.target.value as 'corrective' | 'preventive'
                        )
                      }
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="corrective">Corretiva</option>
                      <option value="preventive">Preventiva</option>
                    </select>
                    <input
                      type="text"
                      value={draftCapaActionTitle}
                      onChange={(e) => setDraftCapaActionTitle(e.target.value)}
                      placeholder="Adicionar ação ao plano CAPA..."
                      className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!draftCapaActionTitle.trim()) return;
                        setCapaActionsDraft((prev) => [
                          ...prev,
                          {
                            title: draftCapaActionTitle.trim(),
                            actionType: draftCapaActionType,
                            ownerId: newAssigneeId || activeUser.id,
                            ownerName:
                              state.users.find((u) => u.id === newAssigneeId)?.name ??
                              activeUser.name,
                            dueDate: new Date(
                              Date.now() + capaDueDays * 24 * 3600_000
                            ).toISOString(),
                          },
                        ]);
                        setDraftCapaActionTitle('');
                      }}
                      className="rounded-md bg-cyan-600 px-3 py-1 text-[11px] font-semibold text-white"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>
              )}

              {newFlowType === 'critical_change' && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Campos Específicos: Alçada & Mudança Crítica
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Nível de Alçada
                      </label>
                      <select
                        value={chgTier}
                        onChange={(e) =>
                          setChgTier(e.target.value as typeof chgTier)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="tier_cab">Alçada CAB + SecOps</option>
                        <option value="tier_executive_ciso">
                          Alçada Executiva / CISO
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                        Quórum Mínimo de Aprovações
                      </label>
                      <input
                        type="number"
                        min={2}
                        max={4}
                        value={chgMinApprovals}
                        onChange={(e) => setChgMinApprovals(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono tabular-nums dark:border-slate-700 dark:bg-slate-950"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <textarea
                      rows={3}
                      value={chgImplPlan}
                      onChange={(e) => setChgImplPlan(e.target.value)}
                      placeholder="Plano passo a passo de implementação..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <textarea
                      rows={3}
                      value={chgRollbackPlan}
                      onChange={(e) => setChgRollbackPlan(e.target.value)}
                      placeholder="Plano formal de Rollback em caso de falha..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={chgChecklistOk}
                      onChange={(e) => setChgChecklistOk(e.target.checked)}
                    />
                    Checklist pré-mudança validado em homologação com backup testado
                  </label>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Justificativa Inicial para Trilha de Auditoria
                </label>
                <input
                  type="text"
                  value={newJustification}
                  onChange={(e) => setNewJustification(e.target.value)}
                  placeholder="Motivação formal de negócio, segurança ou compliance..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  Registrar Processo & Iniciar Trilha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
