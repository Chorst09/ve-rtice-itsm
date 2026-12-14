import type {
  Asset,
  AssetCriticality,
  AssetStatus,
  AssetType,
  BillingModel,
  ChangeStage,
  ChangeType,
  ClientCompany,
  ClientContract,
  ClientStatus,
  ContractStatus,
  GovernanceFlowType,
  GovernanceRiskLevel,
  GovernanceStatus,
  ImpactLevel,
  PriorityLevel,
  ServiceComponentHealth,
  ServiceTierLevel,
  SlaPolicy,
  Ticket,
  TicketStatus,
  TicketType,
  UrgencyLevel,
} from '../types/itsm';

/**
 * Feriados nacionais fixos do Brasil (MM-DD) para cálculo de SLA Comercial (08h-18h).
 */
const BR_FIXED_HOLIDAYS = new Set([
  '01-01', // Confraternização Universal
  '04-21', // Tiradentes
  '05-01', // Dia do Trabalhador
  '09-07', // Independência do Brasil
  '10-12', // Nossa Senhora Aparecida
  '11-02', // Finados
  '11-15', // Proclamação da República
  '11-20', // Consciência Negra
  '12-25', // Natal
]);

export function isBusinessDayBr(date: Date): boolean {
  const day = date.getDay();
  if (day === 0 || day === 6) return false;
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return !BR_FIXED_HOLIDAYS.has(`${mm}-${dd}`);
}

/**
 * Soma minutos úteis em janela comercial (Segunda a Sexta, 08:00 às 18:00, exceto feriados nacionais).
 */
export function addBusinessMinutes(
  startIso: string,
  minutesToAdd: number
): string {
  let remaining = Math.max(0, Math.round(minutesToAdd));
  const cursor = new Date(startIso);
  cursor.setSeconds(0, 0);

  if (remaining === 0) return cursor.toISOString();

  const WORK_START_MIN = 8 * 60;
  const WORK_END_MIN = 18 * 60;

  let guard = 0;
  while (remaining > 0 && guard < 3650) {
    guard += 1;
    if (!isBusinessDayBr(cursor)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(8, 0, 0, 0);
      continue;
    }

    const currentMin = cursor.getHours() * 60 + cursor.getMinutes();
    if (currentMin < WORK_START_MIN) {
      cursor.setHours(8, 0, 0, 0);
      continue;
    }
    if (currentMin >= WORK_END_MIN) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(8, 0, 0, 0);
      continue;
    }

    const availToday = WORK_END_MIN - currentMin;
    if (remaining <= availToday) {
      cursor.setMinutes(cursor.getMinutes() + remaining);
      remaining = 0;
    } else {
      remaining -= availToday;
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(8, 0, 0, 0);
    }
  }

  return cursor.toISOString();
}

/**
 * Matriz ITIL v4: Impacto x Urgência -> Prioridade (P1..P4)
 */
export function calculateItilPriority(
  impact: ImpactLevel,
  urgency: UrgencyLevel
): PriorityLevel {
  const matrix: Record<ImpactLevel, Record<UrgencyLevel, PriorityLevel>> = {
    enterprise: {
      critical: 'P1',
      high: 'P1',
      medium: 'P2',
      low: 'P3',
    },
    high: {
      critical: 'P1',
      high: 'P2',
      medium: 'P2',
      low: 'P3',
    },
    medium: {
      critical: 'P2',
      high: 'P2',
      medium: 'P3',
      low: 'P4',
    },
    low: {
      critical: 'P3',
      high: 'P3',
      medium: 'P4',
      low: 'P4',
    },
  };
  return matrix[impact][urgency];
}

export function computeSlaDates(
  createdAtIso: string,
  priority: PriorityLevel,
  policies: SlaPolicy[]
): { slaResponseDueAt: string; slaResolutionDueAt: string } {
  const policy =
    policies.find((p) => p.priority === priority) ??
    policies[policies.length - 1];
  const baseMs = new Date(createdAtIso).getTime();

  if (policy.coverage === 'Comercial (08h-18h)') {
    return {
      slaResponseDueAt: addBusinessMinutes(createdAtIso, policy.responseMinutes),
      slaResolutionDueAt: addBusinessMinutes(
        createdAtIso,
        policy.resolutionMinutes
      ),
    };
  }

  return {
    slaResponseDueAt: new Date(
      baseMs + policy.responseMinutes * 60_000
    ).toISOString(),
    slaResolutionDueAt: new Date(
      baseMs + policy.resolutionMinutes * 60_000
    ).toISOString(),
  };
}

export interface SlaStatusInfo {
  state: 'met' | 'on_track' | 'at_risk' | 'breached' | 'paused';
  label: string;
  remainingText: string;
  percentElapsed: number;
  pausedMinutes: number;
}

export interface SlaEvaluateOptions {
  slaPausedAt?: string | null;
  slaPausedSeconds?: number;
  isPaused?: boolean;
}

export function evaluateTicketSla(
  createdAtIso: string,
  dueAtIso: string,
  completedAtIso: string | null,
  nowMs: number = Date.now(),
  options?: SlaEvaluateOptions
): SlaStatusInfo {
  const startMs = new Date(createdAtIso).getTime();
  const baseDueMs = new Date(dueAtIso).getTime();
  const accumulatedPausedMs = Math.max(0, (options?.slaPausedSeconds ?? 0) * 1000);
  const currentPauseMs =
    options?.slaPausedAt && !completedAtIso
      ? Math.max(0, nowMs - new Date(options.slaPausedAt).getTime())
      : 0;
  const totalPausedMs = accumulatedPausedMs + currentPauseMs;
  const pausedMinutes = Math.round(totalPausedMs / 60_000);
  const effectiveDueMs = baseDueMs + totalPausedMs;
  const totalMs = Math.max(effectiveDueMs - startMs, 60_000);

  if (completedAtIso) {
    const doneMs = new Date(completedAtIso).getTime();
    const diffMs = effectiveDueMs - doneMs;
    if (diffMs >= 0) {
      return {
        state: 'met',
        label: 'SLA Cumprido',
        remainingText: 'Entregue no prazo',
        percentElapsed: Math.min(
          100,
          Math.round(((doneMs - startMs) / totalMs) * 100)
        ),
        pausedMinutes,
      };
    }
    return {
      state: 'breached',
      label: 'Concluído em Atraso',
      remainingText: `+${formatDurationMs(Math.abs(diffMs))} atraso`,
      percentElapsed: 100,
      pausedMinutes,
    };
  }

  const remainingMs = effectiveDueMs - nowMs;
  const elapsedPct = Math.min(
    100,
    Math.max(0, Math.round(((nowMs - startMs) / totalMs) * 100))
  );

  if (options?.isPaused || options?.slaPausedAt) {
    return {
      state: 'paused',
      label: 'SLA Pausado',
      remainingText:
        remainingMs > 0
          ? `${formatDurationMs(remainingMs)} (Pausado)`
          : 'Pausado em atendimento',
      percentElapsed: elapsedPct,
      pausedMinutes,
    };
  }

  if (remainingMs <= 0) {
    return {
      state: 'breached',
      label: 'SLA Violado',
      remainingText: `-${formatDurationMs(Math.abs(remainingMs))}`,
      percentElapsed: 100,
      pausedMinutes,
    };
  }

  if (elapsedPct >= 75 || remainingMs <= 45 * 60_000) {
    return {
      state: 'at_risk',
      label: 'Em Risco',
      remainingText: formatDurationMs(remainingMs),
      percentElapsed: elapsedPct,
      pausedMinutes,
    };
  }

  return {
    state: 'on_track',
    label: 'No Prazo',
    remainingText: formatDurationMs(remainingMs),
    percentElapsed: elapsedPct,
    pausedMinutes,
  };
}

export function formatDurationMs(ms: number): string {
  const totalMinutes = Math.max(1, Math.floor(ms / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins.toString().padStart(2, '0')}m`;
  return `${mins}m`;
}

export function formatSecondsClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDateTimeBr(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatShortDateBr(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function formatCurrencyBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value);
}

export const TICKET_TYPE_LABELS: Record<TicketType, string> = {
  incident: 'Incidente',
  request: 'Requisição',
  problem: 'Problema',
  change: 'Mudança',
};

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  new: 'Novo',
  triage: 'Triagem',
  in_progress: 'Em Atendimento',
  waiting_user: 'Aguardando Usuário',
  resolved: 'Resolvido',
  closed: 'Encerrado',
};

export const KANBAN_STAGES: TicketStatus[] = [
  'new',
  'triage',
  'in_progress',
  'waiting_user',
  'resolved',
];

export const IMPACT_LABELS: Record<ImpactLevel, string> = {
  low: 'Baixo (Individual)',
  medium: 'Médio (Departamento)',
  high: 'Alto (Unidade / Filial)',
  enterprise: 'Corporativo (Toda Empresa)',
};

export const URGENCY_LABELS: Record<UrgencyLevel, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  critical: 'Crítica (Parada Total)',
};

export const PRIORITY_META: Record<
  PriorityLevel,
  { label: string; short: string; textClass: string }
> = {
  P1: {
    label: 'P1 · Crítica',
    short: 'P1',
    textClass: 'text-red-600 dark:text-red-400',
  },
  P2: {
    label: 'P2 · Alta',
    short: 'P2',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  P3: {
    label: 'P3 · Média',
    short: 'P3',
    textClass: 'text-blue-600 dark:text-blue-400',
  },
  P4: {
    label: 'P4 · Baixa',
    short: 'P4',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
};

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  server: 'Servidor',
  storage: 'Storage SAN / NAS',
  switch: 'Switch Core / ToR',
  firewall: 'Firewall / NGFW',
  database: 'Banco de Dados',
  cloud: 'Serviço em Nuvem',
  network: 'Rede / Conectividade',
  workstation: 'Estação / Notebook',
  software: 'Aplicação / Licença',
};

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  production: 'Em Produção',
  maintenance: 'Em Manutenção',
  incident: 'Com Incidente',
  decommissioned: 'Descomissionado',
};

export const ASSET_CRITICALITY_LABELS: Record<AssetCriticality, string> = {
  tier1: 'Tier 1 · Missão Crítica',
  tier2: 'Tier 2 · Essencial',
  tier3: 'Tier 3 · Suporte',
};

export const CHANGE_TYPE_LABELS: Record<ChangeType, string> = {
  standard: 'Padrão (Pré-aprovada)',
  normal: 'Normal (Fluxo CAB)',
  emergency: 'Emergencial',
};

export const CHANGE_STAGE_LABELS: Record<ChangeStage, string> = {
  draft: 'Rascunho',
  cab_review: 'Aprovação CAB',
  approved: 'Aprovada',
  scheduled: 'Agendada',
  implemented: 'Implementada',
  rejected: 'Rejeitada',
};

export const SERVICE_TIER_OPTIONS: ServiceTierLevel[] = [
  'Platinum · Missão Crítica',
  'Ouro · 24x7',
  'Prata · Estendido',
  'Bronze · Comercial',
];

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  active: 'Ativo',
  onboarding: 'Em Implantação',
  suspended: 'Suspenso',
};

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  active: 'Vigente',
  renewing: 'Em Renovação',
  suspended: 'Suspenso',
  expired: 'Encerrado',
};

export const BILLING_MODEL_LABELS: Record<BillingModel, string> = {
  fixed_monthly: 'Mensalidade Fixa (Ilimitado)',
  hours_bank: 'Banco de Horas',
  per_ticket: 'Por Chamado Atendido',
  hybrid: 'Híbrido (Franquia + Excedente)',
};

export function buildSlaPoliciesForTier(tier: ServiceTierLevel): SlaPolicy[] {
  switch (tier) {
    case 'Platinum · Missão Crítica':
      return [
        {
          priority: 'P1',
          label: 'P1 · Crítica (Parada Corporativa)',
          responseMinutes: 10,
          resolutionMinutes: 90,
          coverage: '24x7',
        },
        {
          priority: 'P2',
          label: 'P2 · Alta (Degradação Severa)',
          responseMinutes: 20,
          resolutionMinutes: 180,
          coverage: '24x7',
        },
        {
          priority: 'P3',
          label: 'P3 · Média (Operação Parcial)',
          responseMinutes: 60,
          resolutionMinutes: 360,
          coverage: '24x7',
        },
        {
          priority: 'P4',
          label: 'P4 · Baixa (Dúvida / Rotina)',
          responseMinutes: 180,
          resolutionMinutes: 720,
          coverage: 'Comercial (08h-18h)',
        },
      ];
    case 'Ouro · 24x7':
      return [
        {
          priority: 'P1',
          label: 'P1 · Crítica (Parada Corporativa)',
          responseMinutes: 15,
          resolutionMinutes: 120,
          coverage: '24x7',
        },
        {
          priority: 'P2',
          label: 'P2 · Alta (Degradação Severa)',
          responseMinutes: 30,
          resolutionMinutes: 240,
          coverage: '24x7',
        },
        {
          priority: 'P3',
          label: 'P3 · Média (Operação Parcial)',
          responseMinutes: 120,
          resolutionMinutes: 480,
          coverage: 'Comercial (08h-18h)',
        },
        {
          priority: 'P4',
          label: 'P4 · Baixa (Dúvida / Rotina)',
          responseMinutes: 240,
          resolutionMinutes: 1440,
          coverage: 'Comercial (08h-18h)',
        },
      ];
    case 'Prata · Estendido':
      return [
        {
          priority: 'P1',
          label: 'P1 · Crítica (Parada Corporativa)',
          responseMinutes: 30,
          resolutionMinutes: 240,
          coverage: '24x7',
        },
        {
          priority: 'P2',
          label: 'P2 · Alta (Degradação Severa)',
          responseMinutes: 60,
          resolutionMinutes: 360,
          coverage: 'Comercial (08h-18h)',
        },
        {
          priority: 'P3',
          label: 'P3 · Média (Operação Parcial)',
          responseMinutes: 180,
          resolutionMinutes: 720,
          coverage: 'Comercial (08h-18h)',
        },
        {
          priority: 'P4',
          label: 'P4 · Baixa (Dúvida / Rotina)',
          responseMinutes: 360,
          resolutionMinutes: 1920,
          coverage: 'Comercial (08h-18h)',
        },
      ];
    default:
      return [
        {
          priority: 'P1',
          label: 'P1 · Crítica (Parada Corporativa)',
          responseMinutes: 45,
          resolutionMinutes: 360,
          coverage: 'Comercial (08h-18h)',
        },
        {
          priority: 'P2',
          label: 'P2 · Alta (Degradação Severa)',
          responseMinutes: 120,
          resolutionMinutes: 480,
          coverage: 'Comercial (08h-18h)',
        },
        {
          priority: 'P3',
          label: 'P3 · Média (Operação Parcial)',
          responseMinutes: 240,
          resolutionMinutes: 960,
          coverage: 'Comercial (08h-18h)',
        },
        {
          priority: 'P4',
          label: 'P4 · Baixa (Dúvida / Rotina)',
          responseMinutes: 480,
          resolutionMinutes: 2880,
          coverage: 'Comercial (08h-18h)',
        },
      ];
  }
}

export const GOVERNANCE_FLOW_LABELS: Record<GovernanceFlowType, string> = {
  policy_exception: 'Exceção de Política / Segurança',
  access_review: 'Revisão Periódica de Acessos',
  capa: 'Plano de Ação Corretiva (CAPA)',
  critical_change: 'Alçada de Mudança Crítica',
};

export const GOVERNANCE_FLOW_SHORT_LABELS: Record<GovernanceFlowType, string> = {
  policy_exception: 'Exceção de Política',
  access_review: 'Revisão de Acessos',
  capa: 'CAPA',
  critical_change: 'Mudança Crítica',
};

export const GOVERNANCE_RISK_LABELS: Record<
  GovernanceRiskLevel,
  { label: string; textClass: string }
> = {
  critical: {
    label: 'Crítico',
    textClass: 'text-rose-600 dark:text-rose-400 font-semibold',
  },
  high: {
    label: 'Alto',
    textClass: 'text-amber-600 dark:text-amber-400 font-semibold',
  },
  medium: {
    label: 'Médio',
    textClass: 'text-cyan-700 dark:text-cyan-400 font-medium',
  },
  low: {
    label: 'Baixo',
    textClass: 'text-emerald-700 dark:text-emerald-400 font-medium',
  },
};

export const GOVERNANCE_STATUS_LABELS: Record<GovernanceStatus, string> = {
  draft: 'Rascunho',
  risk_review: 'Análise de Risco',
  pending_approval: 'Aguardando Aprovação',
  active: 'Vigente / Ativa',
  expired: 'Expirada',
  revoked: 'Revogada',
  closed: 'Encerrada',
  scheduled: 'Agendada',
  in_review: 'Em Revisão',
  remediation_pending: 'Remediação Pendente',
  certified: 'Certificada',
  open: 'Aberto',
  action_in_progress: 'Ações em Execução',
  awaiting_verification: 'Aguardando Verificação',
  verified_closed: 'Verificado e Encerrado',
  overdue: 'Em Atraso',
  cab_review: 'Em Alçada CAB',
  approved: 'Aprovada',
  implemented: 'Implementada',
  rolled_back: 'Revertida (Rollback)',
  rejected: 'Rejeitada',
};

export const GOVERNANCE_STATUS_TEXT_CLASS: Record<GovernanceStatus, string> = {
  draft: 'text-slate-500 dark:text-slate-400',
  risk_review: 'text-amber-600 dark:text-amber-400',
  pending_approval: 'text-amber-600 dark:text-amber-400',
  active: 'text-emerald-600 dark:text-emerald-400',
  expired: 'text-rose-600 dark:text-rose-400',
  revoked: 'text-rose-600 dark:text-rose-400',
  closed: 'text-slate-500 dark:text-slate-400',
  scheduled: 'text-cyan-600 dark:text-cyan-400',
  in_review: 'text-indigo-600 dark:text-indigo-400',
  remediation_pending: 'text-amber-600 dark:text-amber-400',
  certified: 'text-emerald-600 dark:text-emerald-400',
  open: 'text-cyan-600 dark:text-cyan-400',
  action_in_progress: 'text-indigo-600 dark:text-indigo-400',
  awaiting_verification: 'text-amber-600 dark:text-amber-400',
  verified_closed: 'text-emerald-600 dark:text-emerald-400',
  overdue: 'text-rose-600 dark:text-rose-400',
  cab_review: 'text-amber-600 dark:text-amber-400',
  approved: 'text-emerald-600 dark:text-emerald-400',
  implemented: 'text-emerald-600 dark:text-emerald-400',
  rolled_back: 'text-rose-600 dark:text-rose-400',
  rejected: 'text-rose-600 dark:text-rose-400',
};

export const STATUS_COMPONENT_META: Record<
  ServiceComponentHealth,
  { label: string; textClass: string }
> = {
  operational: {
    label: 'Operacional',
    textClass: 'text-emerald-600 dark:text-emerald-400',
  },
  degraded: {
    label: 'Performance Degradada',
    textClass: 'text-amber-600 dark:text-amber-400',
  },
  partial_outage: {
    label: 'Indisponibilidade Parcial',
    textClass: 'text-orange-600 dark:text-orange-400',
  },
  major_outage: {
    label: 'Parada Crítica',
    textClass: 'text-rose-600 dark:text-rose-400',
  },
  maintenance: {
    label: 'Em Manutenção Programada',
    textClass: 'text-cyan-600 dark:text-cyan-400',
  },
};

/**
 * Calcula o Raio de Impacto (Blast Radius) no grafo de dependências CMDB:
 * todos os ativos que dependem direta ou transitivamente do ativo afetado.
 */
export function calculateBlastRadius(
  rootAssetId: string,
  assets: Asset[]
): Asset[] {
  const impacted = new Map<string, Asset>();
  const queue = [rootAssetId];
  const visited = new Set<string>([rootAssetId]);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    for (const candidate of assets) {
      if (
        !visited.has(candidate.id) &&
        candidate.dependsOnIds.includes(currentId)
      ) {
        visited.add(candidate.id);
        impacted.set(candidate.id, candidate);
        queue.push(candidate.id);
      }
    }
  }

  return Array.from(impacted.values());
}

export interface MspBillingSummary {
  clientId: string;
  clientName: string;
  activeContractCode: string;
  billingModel: BillingModel;
  monthlyFeeBrl: number;
  includedHours: number;
  timerHours: number;
  consumedTotalHours: number;
  overageHours: number;
  extraHourRateBrl: number;
  overageBrl: number;
  cmdbAssetMonthlyBrl: number;
  totalProjectedInvoiceBrl: number;
  ticketsCount: number;
}

export function computeMspClientBilling(
  client: ClientCompany,
  contracts: ClientContract[],
  tickets: Ticket[],
  assets: Asset[]
): MspBillingSummary {
  const activeCtr =
    contracts.find(
      (c) =>
        c.clientId === client.id &&
        (c.status === 'active' || c.status === 'renewing')
    ) ?? contracts.find((c) => c.clientId === client.id);

  const clientTickets = tickets.filter((t) => t.clientId === client.id);
  const timerSeconds = clientTickets.reduce(
    (acc, t) => acc + (t.timeSpentSeconds ?? 0),
    0
  );
  const timerHours = Number((timerSeconds / 3600).toFixed(2));
  const baselineHours = activeCtr?.consumedHoursBaseline ?? 0;
  const consumedTotalHours = Number((baselineHours + timerHours).toFixed(2));
  const includedHours = activeCtr?.includedHoursPerMonth ?? 0;
  const overageHours =
    activeCtr?.billingModel === 'fixed_monthly'
      ? 0
      : Number(Math.max(0, consumedTotalHours - includedHours).toFixed(2));
  const extraRate = activeCtr?.extraHourRateBrl ?? 0;
  const overageBrl = Number((overageHours * extraRate).toFixed(2));
  const monthlyFeeBrl = activeCtr?.monthlyFeeBrl ?? 0;
  const cmdbAssetMonthlyBrl = assets
    .filter((a) => a.clientId === client.id && a.status !== 'decommissioned')
    .reduce((acc, a) => acc + a.costMonthlyBrl, 0);

  return {
    clientId: client.id,
    clientName: client.name,
    activeContractCode: activeCtr?.code ?? 'Sem Contrato',
    billingModel: activeCtr?.billingModel ?? 'fixed_monthly',
    monthlyFeeBrl,
    includedHours,
    timerHours,
    consumedTotalHours,
    overageHours,
    extraHourRateBrl: extraRate,
    overageBrl,
    cmdbAssetMonthlyBrl,
    totalProjectedInvoiceBrl: Number((monthlyFeeBrl + overageBrl).toFixed(2)),
    ticketsCount: clientTickets.length,
  };
}


