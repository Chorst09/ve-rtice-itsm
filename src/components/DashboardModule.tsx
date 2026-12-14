import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Coins,
  Download,
  Filter,
  Flame,
  GitPullRequest,
  Headphones,
  Layers,
  MapPin,
  Radar,
  RotateCcw,
  Server,
  ServerCrash,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { AppModule, PriorityLevel, TicketType } from '../types/itsm';
import {
  ASSET_TYPE_LABELS,
  CLIENT_STATUS_LABELS,
  evaluateTicketSla,
  formatCurrencyBrl,
  formatShortDateBr,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
} from '../utils/itil';
import {
  BrazilHubNode,
  BrazilOperationsMapChart,
  ClientSlaComparisonChart,
  CmdbCostBreakdown,
  InteractiveDonutChart,
  MiniSparkline,
  PrioritySlaMatrixChart,
  SlaGaugeChart,
  SlaHealthBreakdownChart,
  StatusStageColumnsChart,
  TierRadarChart,
  TierStackedBarChart,
  TrendAreaChart,
  VolumeHeatmapChart,
} from './charts/ItsmCharts';
import { PriorityText, SlaInlineIndicator, StatusText } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';

interface DashboardModuleProps {
  onNavigateModule: (mod: AppModule) => void;
  onSelectTicket: (ticketId: string) => void;
}

type DashboardPerspective =
  | 'overview'
  | 'sla_trend'
  | 'tiers'
  | 'queues'
  | 'cmdb_heat';
type PeriodRange = 'today' | '7d' | '30d' | '90d';
type TierFilter = 'all' | 'grp-n1' | 'grp-n2' | 'grp-n3' | 'grp-sec';
type StatusFilter =
  | 'all'
  | 'new'
  | 'triage'
  | 'in_progress'
  | 'waiting_user'
  | 'resolved';

export function DashboardModule({
  onNavigateModule,
  onSelectTicket,
}: DashboardModuleProps) {
  const { state, activeUser, nowMs, setActiveClientFilter } = useItsm();
  const [perspective, setPerspective] =
    useState<DashboardPerspective>('overview');
  const [period, setPeriod] = useState<PeriodRange>('30d');
  const [typeFilter, setTypeFilter] = useState<TicketType | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | 'all'>(
    'all'
  );
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [chartMode, setChartMode] = useState<'area' | 'bar'>('area');
  const [showSlaTarget, setShowSlaTarget] = useState(true);
  const [riskOnly, setRiskOnly] = useState(false);

  const greetingText = useMemo(() => {
    const hr = new Date(nowMs).getHours();
    if (hr < 12) return 'Bom dia';
    if (hr < 18) return 'Boa tarde';
    return 'Boa noite';
  }, [nowMs]);

  const activeFiltersCount =
    (typeFilter !== 'all' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (tierFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (state.activeClientFilter !== 'all' ? 1 : 0) +
    (riskOnly ? 1 : 0);

  const resetAllFilters = () => {
    setTypeFilter('all');
    setPriorityFilter('all');
    setTierFilter('all');
    setStatusFilter('all');
    setActiveClientFilter('all');
    setRiskOnly(false);
  };

  const clientScopedTickets = useMemo(() => {
    if (state.activeClientFilter === 'all') return state.tickets;
    return state.tickets.filter((t) => t.clientId === state.activeClientFilter);
  }, [state.tickets, state.activeClientFilter]);

  const preStatusTickets = useMemo(() => {
    return clientScopedTickets.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter)
        return false;
      if (tierFilter !== 'all' && t.groupId !== tierFilter) return false;
      return true;
    });
  }, [clientScopedTickets, typeFilter, priorityFilter, tierFilter]);

  const scopedTickets = useMemo(() => {
    if (statusFilter === 'all') return preStatusTickets;
    return preStatusTickets.filter((t) =>
      statusFilter === 'resolved'
        ? t.status === 'resolved' || t.status === 'closed'
        : t.status === statusFilter
    );
  }, [preStatusTickets, statusFilter]);

  const scopedAssets = useMemo(() => {
    if (state.activeClientFilter === 'all') return state.assets;
    return state.assets.filter(
      (a) => !a.clientId || a.clientId === state.activeClientFilter
    );
  }, [state.assets, state.activeClientFilter]);

  const portfolioRows = useMemo(() => {
    return state.clients.map((client) => {
      const clientTickets = state.tickets.filter(
        (t) => t.clientId === client.id
      );
      const openCount = clientTickets.filter(
        (t) => t.status !== 'resolved' && t.status !== 'closed'
      ).length;
      let slaOk = 0;
      clientTickets.forEach((t) => {
        const sla = evaluateTicketSla(
          t.createdAt,
          t.slaResolutionDueAt,
          t.resolvedAt,
          nowMs
        );
        if (sla.state === 'on_track' || sla.state === 'met') {
          slaOk += 1;
        }
      });
      const slaRate =
        clientTickets.length > 0
          ? Math.round((slaOk / clientTickets.length) * 100)
          : 100;

      const activeContract =
        state.contracts.find(
          (c) => c.clientId === client.id && c.status === 'active'
        ) ?? state.contracts.find((c) => c.clientId === client.id);

      const trackedHours =
        clientTickets.reduce((acc, t) => acc + t.timeSpentSeconds, 0) / 3600;
      const consumedHours = Number(
        ((activeContract?.consumedHoursBaseline ?? 0) + trackedHours).toFixed(1)
      );
      const includedHours = activeContract?.includedHoursPerMonth ?? 0;
      const hoursPct =
        includedHours > 0
          ? Math.min(100, Math.round((consumedHours / includedHours) * 100))
          : 0;

      return {
        client,
        activeContract,
        openCount,
        totalTickets: clientTickets.length,
        slaRate,
        consumedHours,
        includedHours,
        hoursPct,
      };
    });
  }, [state.clients, state.contracts, state.tickets, nowMs]);

  const metrics = useMemo(() => {
    const openTickets = scopedTickets.filter(
      (t) => t.status !== 'resolved' && t.status !== 'closed'
    );
    const resolvedTickets = scopedTickets.filter(
      (t) => t.status === 'resolved' || t.status === 'closed'
    );
    const criticalP1 = openTickets.filter((t) => t.priority === 'P1');

    let slaCompliantCount = 0;
    const riskQueue = openTickets
      .map((t) => {
        const sla = evaluateTicketSla(
          t.createdAt,
          t.slaResolutionDueAt,
          t.resolvedAt,
          nowMs
        );
        return { ticket: t, sla };
      })
      .sort((a, b) => {
        const score: Record<typeof a.sla.state, number> = {
          breached: 0,
          at_risk: 1,
          paused: 2,
          on_track: 3,
          met: 4,
        };
        return score[a.sla.state] - score[b.sla.state];
      });

    scopedTickets.forEach((t) => {
      const sla = evaluateTicketSla(
        t.createdAt,
        t.slaResolutionDueAt,
        t.resolvedAt,
        nowMs
      );
      if (sla.state === 'on_track' || sla.state === 'met') {
        slaCompliantCount += 1;
      }
    });

    const slaComplianceRate =
      scopedTickets.length > 0
        ? Math.round((slaCompliantCount / scopedTickets.length) * 100)
        : 100;

    const pendingCab = state.changes.filter(
      (c) => c.stage === 'cab_review'
    ).length;

    const degradedAssets = scopedAssets.filter(
      (a) => a.status === 'incident' || a.status === 'maintenance'
    ).length;

    const activeMonthlyRevenue = state.contracts
      .filter((c) => c.status === 'active' || c.status === 'renewing')
      .reduce((acc, c) => acc + c.monthlyFeeBrl, 0);

    const byTypeSegments = (
      [
        { type: 'incident', color: '#f43f5e', gradientTo: '#dc2626' },
        { type: 'request', color: '#22d3ee', gradientTo: '#3b82f6' },
        { type: 'problem', color: '#fbbf24', gradientTo: '#ea580c' },
        { type: 'change', color: '#34d399', gradientTo: '#0d9488' },
      ] as { type: TicketType; color: string; gradientTo: string }[]
    ).map((item) => ({
      id: item.type,
      label: TICKET_TYPE_LABELS[item.type],
      value: scopedTickets.filter((t) => t.type === item.type).length,
      color: item.color,
      gradientTo: item.gradientTo,
    }));

    const byPrioritySegments = [
      {
        id: 'P1',
        label: 'P1 Crítica',
        value: scopedTickets.filter((t) => t.priority === 'P1').length,
        color: '#f43f5e',
        gradientTo: '#be123c',
      },
      {
        id: 'P2',
        label: 'P2 Alta',
        value: scopedTickets.filter((t) => t.priority === 'P2').length,
        color: '#fbbf24',
        gradientTo: '#ea580c',
      },
      {
        id: 'P3',
        label: 'P3 Média',
        value: scopedTickets.filter((t) => t.priority === 'P3').length,
        color: '#22d3ee',
        gradientTo: '#4f46e5',
      },
      {
        id: 'P4',
        label: 'P4 Baixa',
        value: scopedTickets.filter((t) => t.priority === 'P4').length,
        color: '#64748b',
        gradientTo: '#475569',
      },
    ];

    const byGroup = state.groups.map((grp) => {
      const grpTickets = scopedTickets.filter((t) => t.groupId === grp.id);
      const activeCount = openTickets.filter((t) => t.groupId === grp.id).length;
      const totalCount = grpTickets.length;
      const openOrTriage = grpTickets.filter(
        (t) => t.status === 'new' || t.status === 'triage'
      ).length;
      const inProgressCount = grpTickets.filter(
        (t) => t.status === 'in_progress' || t.status === 'waiting_user'
      ).length;
      const resolvedCount = grpTickets.filter(
        (t) => t.status === 'resolved' || t.status === 'closed'
      ).length;

      let grpSlaOk = 0;
      grpTickets.forEach((t) => {
        const s = evaluateTicketSla(
          t.createdAt,
          t.slaResolutionDueAt,
          t.resolvedAt,
          nowMs
        );
        if (s.state === 'on_track' || s.state === 'met') grpSlaOk += 1;
      });
      const grpSlaRate =
        grpTickets.length > 0
          ? Math.round((grpSlaOk / grpTickets.length) * 100)
          : 96;

      return {
        grp,
        activeCount,
        totalCount,
        openOrTriage,
        inProgressCount,
        resolvedCount,
        grpSlaRate,
      };
    });

    const statusColumnItems = [
      {
        statusKey: 'new',
        label: TICKET_STATUS_LABELS.new,
        shortLabel: 'Novo',
        count: preStatusTickets.filter((t) => t.status === 'new').length,
        color: '#38bdf8',
        gradientTo: '#0284c7',
        avgTimeLabel: '12m',
      },
      {
        statusKey: 'triage',
        label: TICKET_STATUS_LABELS.triage,
        shortLabel: 'Triagem',
        count: preStatusTickets.filter((t) => t.status === 'triage').length,
        color: '#22d3ee',
        gradientTo: '#0891b2',
        avgTimeLabel: '28m',
      },
      {
        statusKey: 'in_progress',
        label: TICKET_STATUS_LABELS.in_progress,
        shortLabel: 'Atend.',
        count: preStatusTickets.filter((t) => t.status === 'in_progress').length,
        color: '#34d399',
        gradientTo: '#059669',
        avgTimeLabel: '1h45',
      },
      {
        statusKey: 'waiting_user',
        label: TICKET_STATUS_LABELS.waiting_user,
        shortLabel: 'Aguard.',
        count: preStatusTickets.filter((t) => t.status === 'waiting_user').length,
        color: '#fbbf24',
        gradientTo: '#d97706',
        avgTimeLabel: '3h10',
      },
      {
        statusKey: 'resolved',
        label: TICKET_STATUS_LABELS.resolved,
        shortLabel: 'Resolv.',
        count: preStatusTickets.filter(
          (t) => t.status === 'resolved' || t.status === 'closed'
        ).length,
        color: '#818cf8',
        gradientTo: '#4f46e5',
        avgTimeLabel: '2h15',
      },
    ];

    let onTrackCount = 0;
    let atRiskCount = 0;
    let breachedCount = 0;
    let metCount = 0;
    scopedTickets.forEach((t) => {
      const s = evaluateTicketSla(
        t.createdAt,
        t.slaResolutionDueAt,
        t.resolvedAt,
        nowMs
      );
      if (s.state === 'on_track') onTrackCount += 1;
      else if (s.state === 'at_risk') atRiskCount += 1;
      else if (s.state === 'breached') breachedCount += 1;
      else metCount += 1;
    });

    const slaBreakdownItems = [
      {
        id: 'on_track',
        label: 'No Prazo',
        detail: 'Dentro da janela contratada',
        count: onTrackCount,
        color: '#22d3ee',
        gradientTo: '#0284c7',
      },
      {
        id: 'at_risk',
        label: 'Em Risco',
        detail: 'Menos de 45 min restantes',
        count: atRiskCount,
        color: '#fbbf24',
        gradientTo: '#ea580c',
      },
      {
        id: 'breached',
        label: 'SLA Violado',
        detail: 'Escalonamento prioritário',
        count: breachedCount,
        color: '#f43f5e',
        gradientTo: '#be123c',
      },
      {
        id: 'met',
        label: 'Entregue no Prazo',
        detail: 'Encerrados dentro da meta',
        count: metCount,
        color: '#34d399',
        gradientTo: '#059669',
      },
    ];

    const totalAssetCost = scopedAssets.reduce(
      (acc, a) => acc + a.costMonthlyBrl,
      0
    );

    const costByType = (
      [
        { type: 'software', color: '#22d3ee', gradientTo: '#2563eb' },
        { type: 'cloud', color: '#818cf8', gradientTo: '#8b5cf6' },
        { type: 'server', color: '#38bdf8', gradientTo: '#0284c7' },
        { type: 'storage', color: '#a855f7', gradientTo: '#6366f1' },
        { type: 'switch', color: '#2dd4bf', gradientTo: '#0f766e' },
        { type: 'firewall', color: '#f43f5e', gradientTo: '#e11d48' },
        { type: 'database', color: '#fbbf24', gradientTo: '#ea580c' },
        { type: 'network', color: '#34d399', gradientTo: '#0d9488' },
        { type: 'workstation', color: '#64748b', gradientTo: '#475569' },
      ] as const
    ).map((entry) => ({
      label: ASSET_TYPE_LABELS[entry.type],
      cost: scopedAssets
        .filter((a) => a.type === entry.type)
        .reduce((acc, a) => acc + a.costMonthlyBrl, 0),
      color: entry.color,
      gradientTo: entry.gradientTo,
    }));

    const totalSecondsTracked = scopedTickets.reduce(
      (acc, t) => acc + t.timeSpentSeconds,
      0
    );
    const avgMinutes = Math.max(
      18,
      Math.round(totalSecondsTracked / Math.max(scopedTickets.length, 1) / 60)
    );

    const maxGrpTotal = Math.max(...byGroup.map((g) => g.totalCount), 1);

    const radarAxes = [
      ...byGroup.map((g) => ({
        axis: g.grp.level,
        slaPct: g.grpSlaRate,
        loadPct: Math.max(25, Math.round((g.totalCount / maxGrpTotal) * 100)),
      })),
      {
        axis: 'CAB',
        slaPct: pendingCab === 0 ? 100 : 88,
        loadPct: Math.min(100, Math.max(30, state.changes.length * 18)),
      },
      {
        axis: 'Catálogo',
        slaPct: 95,
        loadPct: Math.min(100, Math.max(35, state.catalog.length * 11)),
      },
    ];

    const resolvedRate =
      scopedTickets.length > 0
        ? Math.round((resolvedTickets.length / scopedTickets.length) * 100)
        : 100;

    const fcrResolvedCount = resolvedTickets.filter(
      (t) => t.groupId === 'grp-n1' || t.timeSpentSeconds <= 2700
    ).length;
    const fcrRate =
      resolvedTickets.length > 0
        ? Math.round((fcrResolvedCount / resolvedTickets.length) * 100)
        : 78;

    const priorityConfigs: {
      priority: PriorityLevel;
      label: string;
      targetLabel: string;
      fallbackMttr: string;
      color: string;
      gradientTo: string;
    }[] = [
      {
        priority: 'P1',
        label: 'Crítica',
        targetLabel: '1h',
        fallbackMttr: '42m',
        color: '#f43f5e',
        gradientTo: '#be123c',
      },
      {
        priority: 'P2',
        label: 'Alta',
        targetLabel: '4h',
        fallbackMttr: '1h50',
        color: '#fbbf24',
        gradientTo: '#ea580c',
      },
      {
        priority: 'P3',
        label: 'Média',
        targetLabel: '8h',
        fallbackMttr: '3h20',
        color: '#22d3ee',
        gradientTo: '#2563eb',
      },
      {
        priority: 'P4',
        label: 'Baixa',
        targetLabel: '24h',
        fallbackMttr: '5h10',
        color: '#818cf8',
        gradientTo: '#4f46e5',
      },
    ];

    const prioritySlaRows = priorityConfigs.map((cfg) => {
      const pTickets = scopedTickets.filter((t) => t.priority === cfg.priority);
      const pOpen = pTickets.filter(
        (t) => t.status !== 'resolved' && t.status !== 'closed'
      ).length;
      let pOk = 0;
      pTickets.forEach((t) => {
        const s = evaluateTicketSla(
          t.createdAt,
          t.slaResolutionDueAt,
          t.resolvedAt,
          nowMs
        );
        if (s.state === 'on_track' || s.state === 'met') pOk += 1;
      });
      const slaRate =
        pTickets.length > 0 ? Math.round((pOk / pTickets.length) * 100) : 100;
      const mins =
        pTickets.length > 0
          ? Math.max(
              15,
              Math.round(
                pTickets.reduce((acc, t) => acc + t.timeSpentSeconds, 0) /
                  pTickets.length /
                  60
              )
            )
          : 0;
      const avgMttrLabel =
        mins === 0
          ? cfg.fallbackMttr
          : mins >= 60
            ? `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}`
            : `${mins}m`;

      return {
        priority: cfg.priority,
        label: cfg.label,
        openCount: pOpen,
        totalCount: pTickets.length,
        slaRate,
        avgMttrLabel,
        targetLabel: cfg.targetLabel,
        color: cfg.color,
        gradientTo: cfg.gradientTo,
      };
    });

    const csatRatings = scopedTickets
      .map((t) => t.csat?.rating)
      .filter((r): r is 1 | 2 | 3 | 4 | 5 => typeof r === 'number');
    const csatAvg =
      csatRatings.length > 0
        ? Number(
            (
              csatRatings.reduce((acc, v) => acc + v, 0) / csatRatings.length
            ).toFixed(1)
          )
        : 4.8;

    return {
      openCount: openTickets.length,
      resolvedCount: resolvedTickets.length,
      resolvedRate,
      fcrRate,
      csatAvg,
      csatCount: csatRatings.length,
      atRiskOrBreachedCount: atRiskCount + breachedCount,
      criticalCount: criticalP1.length,
      slaComplianceRate,
      pendingCab,
      degradedAssets,
      activeMonthlyRevenue,
      riskQueue,
      byTypeSegments,
      byPrioritySegments,
      byGroup,
      statusColumnItems,
      slaBreakdownItems,
      prioritySlaRows,
      totalAssetCost,
      costByType,
      avgMinutes,
      radarAxes,
    };
  }, [
    preStatusTickets,
    scopedTickets,
    state.changes,
    state.catalog.length,
    state.contracts,
    scopedAssets,
    state.groups,
    nowMs,
  ]);

  const brazilHubs: BrazilHubNode[] = useMemo(() => {
    const presetCoords = [
      { uf: 'SP', city: 'São Paulo', x: 158, y: 176, color: '#22d3ee' },
      { uf: 'RJ', city: 'Rio de Janeiro', x: 176, y: 174, color: '#fbbf24' },
      { uf: 'PR', city: 'Curitiba', x: 146, y: 194, color: '#34d399' },
      { uf: 'BA', city: 'Salvador', x: 196, y: 118, color: '#a78bfa' },
    ];
    return state.clients.slice(0, 4).map((cli, idx) => {
      const geo = presetCoords[idx % presetCoords.length];
      const row = portfolioRows.find((r) => r.client.id === cli.id);
      return {
        id: cli.id,
        uf: geo.uf,
        city: geo.city,
        clientName: cli.name,
        clientId: cli.id,
        openTickets: row?.openCount ?? 0,
        slaRate: row?.slaRate ?? 100,
        x: geo.x,
        y: geo.y,
        color: geo.color,
      };
    });
  }, [state.clients, portfolioRows]);

  const filteredRiskQueue = useMemo(() => {
    if (!riskOnly) return metrics.riskQueue;
    return metrics.riskQueue.filter(
      (r) => r.sla.state === 'breached' || r.sla.state === 'at_risk'
    );
  }, [metrics.riskQueue, riskOnly]);

  const trendData = useMemo(() => {
    const extraOpen = Math.max(0, scopedTickets.length - 4);
    if (period === 'today') {
      return [
        { label: '08h', opened: 4, resolved: 3, slaTarget: 5 },
        { label: '10h', opened: 7 + Math.min(extraOpen, 4), resolved: 6, slaTarget: 6 },
        { label: '12h', opened: 5, resolved: 6, slaTarget: 6 },
        { label: '14h', opened: 12, resolved: 9, slaTarget: 10 },
        { label: '16h', opened: 6, resolved: 8, slaTarget: 7 },
        { label: '18h', opened: 3, resolved: 5, slaTarget: 4 },
      ];
    }
    if (period === '30d') {
      return [
        { label: 'Sem 1', opened: 22, resolved: 20, slaTarget: 21 },
        { label: 'Sem 2', opened: 26, resolved: 24, slaTarget: 25 },
        { label: 'Sem 3', opened: 29, resolved: 27, slaTarget: 28 },
        { label: 'Sem 4', opened: 54 + extraOpen, resolved: 42, slaTarget: 45 },
        { label: 'Atual', opened: 34, resolved: 31, slaTarget: 32 },
      ];
    }
    if (period === '90d') {
      return [
        { label: 'Out', opened: 112, resolved: 108, slaTarget: 110 },
        { label: 'Nov', opened: 168, resolved: 152, slaTarget: 155 },
        { label: 'Dez', opened: 128 + extraOpen, resolved: 124, slaTarget: 126 },
      ];
    }
    return [
      { label: 'Seg', opened: 10, resolved: 9, slaTarget: 10 },
      { label: 'Ter', opened: 13, resolved: 12, slaTarget: 12 },
      { label: 'Qua', opened: 9, resolved: 11, slaTarget: 10 },
      { label: 'Qui', opened: 22, resolved: 17, slaTarget: 18 },
      { label: 'Sex', opened: 14 + Math.min(extraOpen, 5), resolved: 13, slaTarget: 14 },
      { label: 'Sáb', opened: 4, resolved: 5, slaTarget: 4 },
      { label: 'Hoje', opened: scopedTickets.length, resolved: Math.max(1, metrics.resolvedCount), slaTarget: 5 },
    ];
  }, [period, scopedTickets.length, metrics.resolvedCount]);

  const heatmapCells = useMemo(() => {
    const base = [
      ['Seg', '08h', 5], ['Seg', '10h', 9], ['Seg', '12h', 4], ['Seg', '14h', 8], ['Seg', '16h', 6], ['Seg', '18h', 2],
      ['Ter', '08h', 4], ['Ter', '10h', 11], ['Ter', '12h', 6], ['Ter', '14h', 9], ['Ter', '16h', 7], ['Ter', '18h', 3],
      ['Qua', '08h', 3], ['Qua', '10h', 7], ['Qua', '12h', 5], ['Qua', '14h', 6], ['Qua', '16h', 8], ['Qua', '18h', 2],
      ['Qui', '08h', 6], ['Qui', '10h', 12], ['Qui', '12h', 5], ['Qui', '14h', 10], ['Qui', '16h', 9], ['Qui', '18h', 4],
      ['Sex', '08h', 4], ['Sex', '10h', 8 + Math.max(0, scopedTickets.length - 6)], ['Sex', '12h', 3], ['Sex', '14h', 7], ['Sex', '16h', 5], ['Sex', '18h', 1],
    ] as const;
    return base.map(([day, hour, count]) => ({ day, hour, count }));
  }, [scopedTickets.length]);

  const handleExportCsv = () => {
    const headers = ['Codigo', 'Titulo', 'Tipo', 'Prioridade', 'Status', 'Grupo', 'Empresa'];
    const rows = scopedTickets.map((t) => {
      const clientName =
        state.clients.find((c) => c.id === t.clientId)?.name ?? 'Cliente';
      const groupName =
        state.groups.find((g) => g.id === t.groupId)?.name ?? t.groupId;
      return [
        t.code,
        `"${t.title.replace(/"/g, '""')}"`,
        TICKET_TYPE_LABELS[t.type],
        t.priority,
        TICKET_STATUS_LABELS[t.status],
        `"${groupName}"`,
        `"${clientName}"`,
      ].join(',');
    });
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vertice-itsm-dashboard-${period}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* 1. Banner Atmosférico de Boas-Vindas (Estilo Print Double / Nexos) */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-cyan-500/25 bg-white dark:bg-[#050E22] p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15 dark:opacity-30 bg-cover bg-center"
          style={{
            backgroundImage:
              "url('/src/assets/images/service_desk_real_hero_1797097669518.jpg')",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/95 via-white/90 to-sky-50/85 dark:from-[#040B1A]/95 dark:via-[#071530]/88 dark:to-[#040D20]/82"
        />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="icon-tile-cyan w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {greetingText}, {activeUser.name.split(' ')[0]}!
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                Operação Service Desk N1, N2, N3 &amp; contratos gerenciados ·{' '}
                <span className="font-mono text-cyan-600 dark:text-cyan-300 tabular-nums">
                  {formatShortDateBr(new Date(nowMs).toISOString())}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Período de análise"
              value={period}
              onChange={(e) => setPeriod(e.target.value as PeriodRange)}
              className="rounded-xl border border-slate-200 dark:border-[#1E3A6A] bg-white/90 dark:bg-[#07142C]/90 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="today">Hoje</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="30d">Últimos 30 dias</option>
              <option value="90d">Últimos 90 dias</option>
            </select>

            <button
              type="button"
              onClick={() => setPerspective('tiers')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-[0_0_20px_-6px_rgba(139,92,246,0.75)] whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Radar N1 · N2 · N3
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#1E3A6A] bg-white/90 dark:bg-[#07142C]/90 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-cyan-400/50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-cyan-500" />
              Exportar CSV
            </button>
          </div>
        </div>
      </section>

      {/* 2. Faixa de 5 Cards KPI Luminosos */}
      <section
        aria-label="Indicadores Operacionais"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4"
      >
        {/* Card 1: Receita Contratual (Cyan) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="luminous-card luminous-cyan p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="icon-tile-cyan w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <MiniSparkline
              data={portfolioRows.map((r) => Math.max(20, r.slaRate))}
              color="#22d3ee"
              endColor="#38bdf8"
              height={26}
            />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-300">
              Receita Contratada Mensal
            </div>
            <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatCurrencyBrl(metrics.activeMonthlyRevenue)}
            </div>
            <div className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
              {state.contracts.filter((c) => c.status === 'active').length} contratos ativos · {state.clients.length} clientes
            </div>
          </div>
        </motion.div>

        {/* Card 2: Chamados Ativos (Violet) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.04 }}
          className="luminous-card luminous-violet p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="icon-tile-violet w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <MiniSparkline
              data={trendData.map((d) => d.opened)}
              color="#a78bfa"
              endColor="#818cf8"
              height={26}
            />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-300">
              Fila de Chamados Ativos
            </div>
            <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.openCount} abertos
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('tickets')}
              className="mt-1 text-[11px] font-medium text-violet-600 dark:text-violet-300 hover:underline tabular-nums"
            >
              de {scopedTickets.length} filtrados · Ver Kanban
            </button>
          </div>
        </motion.div>

        {/* Card 3: Incidentes Críticos P1 (Amber/Gold) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.08 }}
          className="luminous-card luminous-amber p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="icon-tile-amber w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <MiniSparkline
              data={metrics.prioritySlaRows.map((r) => Math.max(r.openCount + 1, 1))}
              color="#fbbf24"
              endColor="#f97316"
              height={26}
            />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-300">
              Incidentes Críticos P1
            </div>
            <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.criticalCount}
            </div>
            <button
              type="button"
              onClick={() =>
                setPriorityFilter(priorityFilter === 'P1' ? 'all' : 'P1')
              }
              className="mt-1 text-[11px] font-medium text-amber-600 dark:text-amber-300 hover:underline"
            >
              {priorityFilter === 'P1'
                ? 'Filtro P1 ativo'
                : `${metrics.atRiskOrBreachedCount} em risco SLA · Focar P1`}
            </button>
          </div>
        </motion.div>

        {/* Card 4: Mudanças CAB & ICs (Emerald) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.12 }}
          className="luminous-card luminous-emerald p-4 flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="icon-tile-emerald w-10 h-10 rounded-xl flex items-center justify-center shrink-0">
              <GitPullRequest className="w-5 h-5" />
            </div>
            <MiniSparkline
              data={trendData.map((d) => d.resolved)}
              color="#34d399"
              endColor="#22d3ee"
              height={26}
            />
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-300">
              Mudanças CAB em Análise
            </div>
            <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.pendingCab}
            </div>
            <button
              type="button"
              onClick={() => onNavigateModule('changes')}
              className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-300 hover:underline tabular-nums"
            >
              {metrics.degradedAssets} ICs em atenção · Abrir CAB
            </button>
          </div>
        </motion.div>

        {/* Card 5: Saúde Operacional SLA (Indigo Gradient Ring) */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.16 }}
          className="luminous-card luminous-indigo p-4 flex items-center justify-between gap-3"
        >
          <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90 overflow-visible">
              <defs>
                <linearGradient id="kpi-sla-ring" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#34d399" />
                </linearGradient>
              </defs>
              <circle
                cx="32"
                cy="32"
                r="25"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                className="text-slate-100 dark:text-[#11264D]"
              />
              <circle
                cx="32"
                cy="32"
                r="25"
                fill="none"
                stroke="url(#kpi-sla-ring)"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={`${(metrics.slaComplianceRate / 100) * 157} 157`}
              />
            </svg>
            <span className="absolute font-display text-sm font-bold tabular-nums text-slate-900 dark:text-white">
              {metrics.slaComplianceRate}%
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Saúde do SLA
            </div>
            <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-cyan-600 dark:text-cyan-300">
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              {metrics.slaComplianceRate >= 90 ? 'Operação Nominal' : 'Atenção SLA'}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              FCR {metrics.fcrRate}% · TMO {metrics.avgMinutes}m · CSAT{' '}
              <strong className="font-mono text-amber-600 dark:text-amber-400">
                {metrics.csatAvg}★
              </strong>
            </div>
          </div>
        </motion.div>
      </section>

      {/* 3. Perspectivas & Controles Interativos */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Modelos de Dashboard"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#07142C] border border-slate-200 dark:border-[#142D57]"
        >
          {(
            [
              { id: 'overview', label: 'Visão Geral', icon: BarChart3 },
              { id: 'sla_trend', label: 'SLA & Tendências', icon: Activity },
              { id: 'tiers', label: 'N1 · N2 · N3 & Radar', icon: Radar },
              { id: 'queues', label: 'Filas & Equipes', icon: Layers },
              { id: 'cmdb_heat', label: 'Calor & Custos CMDB', icon: Flame },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = perspective === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPerspective(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_16px_-4px_rgba(34,211,238,0.6)]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-500" />
            <Filter className="w-3 h-3" />
          </span>

          <select
            aria-label="Filtrar por empresa cliente"
            value={state.activeClientFilter}
            onChange={(e) => setActiveClientFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-[#142D57] bg-white dark:bg-[#07142C] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-cyan-400 focus:outline-none max-w-[165px]"
          >
            <option value="all">Todas Empresas</option>
            {state.clients.map((cli) => (
              <option key={cli.id} value={cli.id}>
                {cli.code} · {cli.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por tipo de chamado"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as TicketType | 'all')
            }
            className="rounded-lg border border-slate-200 dark:border-[#142D57] bg-white dark:bg-[#07142C] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            <option value="all">Todos os Tipos</option>
            <option value="incident">Incidentes</option>
            <option value="request">Requisições</option>
            <option value="problem">Problemas</option>
            <option value="change">Mudanças</option>
          </select>

          <select
            aria-label="Filtrar por prioridade"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as PriorityLevel | 'all')
            }
            className="rounded-lg border border-slate-200 dark:border-[#142D57] bg-white dark:bg-[#07142C] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            <option value="all">Todas Prioridades</option>
            <option value="P1">P1 · Crítica</option>
            <option value="P2">P2 · Alta</option>
            <option value="P3">P3 · Média</option>
            <option value="P4">P4 · Baixa</option>
          </select>

          <select
            aria-label="Filtrar por camada de suporte"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value as TierFilter)}
            className="rounded-lg border border-slate-200 dark:border-[#142D57] bg-white dark:bg-[#07142C] px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            <option value="all">Camadas (N1–N3)</option>
            <option value="grp-n1">N1 · Service Desk</option>
            <option value="grp-n2">N2 · Infra &amp; Cloud</option>
            <option value="grp-n3">N3 · Engenharia</option>
            <option value="grp-sec">SecOps</option>
          </select>

          <div
            role="group"
            aria-label="Modo de gráfico"
            className="inline-flex items-center rounded-lg border border-slate-200 dark:border-[#142D57] bg-white dark:bg-[#07142C] p-0.5"
          >
            <button
              type="button"
              onClick={() => setChartMode('area')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                chartMode === 'area'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-500 dark:text-slate-300'
              }`}
            >
              Curva Pico
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
                chartMode === 'bar'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-500 dark:text-slate-300'
              }`}
            >
              Barras
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSlaTarget}
              onChange={(e) => setShowSlaTarget(e.target.checked)}
              className="rounded border-slate-300 text-cyan-500 focus:ring-cyan-400"
            />
            Meta SLA
          </label>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/50 bg-cyan-500/10 px-2.5 py-1 text-xs font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              Limpar ({activeFiltersCount})
            </button>
          )}
        </div>
      </div>

      {/* 4. Painéis de Gráficos no Estilo Visual do Print */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${perspective}-${period}-${chartMode}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {perspective === 'overview' && (
            <>
              {/* Linha Principal: Evolução Luminosa (7 col) + Mapa Regional Brasil (5 col) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* 1. Evolução de Chamados (Curva Pico Luminosa) */}
                <div className="lg:col-span-7 luminous-card luminous-slate p-5 flex flex-col justify-between">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Evolução de Chamados &amp; Vazão de Atendimento
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Clique na legenda abaixo para isolar séries ou alterne entre Curva Pico e Barras
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-cyan-600 dark:text-cyan-300 tabular-nums">
                      {metrics.resolvedRate}% taxa de resolução
                    </span>
                  </div>
                  <TrendAreaChart
                    data={trendData}
                    chartMode={chartMode}
                    showTarget={showSlaTarget}
                  />
                </div>

                {/* 2. Mapa de Operações Brasil com folga visual */}
                <div className="lg:col-span-5 luminous-card luminous-slate p-5 flex flex-col justify-between">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Polos Operacionais &amp; Clientes Brasil
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Chamados em aberto e SLA contratual por praça
                      </p>
                    </div>
                    <MapPin className="w-4 h-4 text-cyan-400 shrink-0" />
                  </div>
                  <BrazilOperationsMapChart
                    hubs={brazilHubs}
                    activeClientId={state.activeClientFilter}
                    onSelectClient={(cid) =>
                      setActiveClientFilter(
                        state.activeClientFilter === cid ? 'all' : cid
                      )
                    }
                  />
                </div>
              </div>

              {/* Segunda Linha Operacional: Colunas Status ITIL + Saúde SLA + Matriz Prioridades P1-P4 */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* 1. Colunas Verticais por Status ITIL */}
                <div className="lg:col-span-4 luminous-card luminous-slate p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Fila por Status ITIL
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Clique em uma coluna para filtrar o painel
                      </p>
                    </div>
                    {statusFilter !== 'all' ? (
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                      >
                        Todos
                      </button>
                    ) : (
                      <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">
                        {metrics.openCount} abertos
                      </span>
                    )}
                  </div>
                  <StatusStageColumnsChart
                    items={metrics.statusColumnItems}
                    selectedStatus={statusFilter === 'all' ? null : statusFilter}
                    onSelectStatus={(key) =>
                      setStatusFilter(
                        statusFilter === key ? 'all' : (key as StatusFilter)
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() => onNavigateModule('tickets')}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:underline w-fit"
                  >
                    Ver Kanban completo
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 2. Saúde & Risco de SLA */}
                <div className="lg:col-span-4 luminous-card luminous-slate p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Saúde &amp; Risco de SLA
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Clique em risco/violado para focar a fila crítica
                      </p>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {metrics.slaComplianceRate}% SLA
                    </span>
                  </div>
                  <SlaHealthBreakdownChart
                    items={metrics.slaBreakdownItems}
                    activeStateId={riskOnly ? 'at_risk' : null}
                    onSelectState={(id) => {
                      if (id === 'at_risk' || id === 'breached') {
                        setRiskOnly((prev) => !prev);
                      } else {
                        setRiskOnly(false);
                      }
                    }}
                  />
                  <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-[#142D57] flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      FCR {metrics.fcrRate}% · TMO {metrics.avgMinutes}m · {metrics.pendingCab} CAB
                    </span>
                    <button
                      type="button"
                      onClick={() => setPerspective('sla_trend')}
                      className="inline-flex items-center gap-1 font-medium text-cyan-600 dark:text-cyan-400 hover:underline whitespace-nowrap"
                    >
                      Analisar SLA
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 3. Matriz de SLA e MTTR por Prioridade P1-P4 */}
                <div className="lg:col-span-4 luminous-card luminous-slate p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        SLA &amp; MTTR por Prioridade
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Clique em P1–P4 para isolar a criticidade
                      </p>
                    </div>
                    {priorityFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setPriorityFilter('all')}
                        className="text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                      >
                        Todas
                      </button>
                    )}
                  </div>
                  <PrioritySlaMatrixChart
                    rows={metrics.prioritySlaRows}
                    selectedPriority={priorityFilter === 'all' ? null : priorityFilter}
                    onSelectPriority={(p) =>
                      setPriorityFilter(priorityFilter === p ? 'all' : p)
                    }
                  />
                </div>
              </div>

              {/* Faixa Inferior de 5 Cards de Módulos (Estilo Print Double: B2B / B2G / Pré-Vendas / Gestão / GovFlow) */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
                {/* Módulo 1: Service Desk N1 */}
                <div className="luminous-card luminous-cyan p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="icon-tile-cyan w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
                        <Headphones className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          Atendimento N1
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          Triagem & 1º Contato
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center border-y border-slate-100 dark:border-[#142D57] py-2.5 tabular-nums">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {metrics.byGroup[0]?.activeCount ?? 0}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Abertos
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {metrics.byGroup[0]?.totalCount ?? 0}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Total
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-cyan-600 dark:text-cyan-400">
                        {metrics.byGroup[0]?.grpSlaRate ?? 95}%
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        SLA
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <MiniSparkline
                      data={[4, 6, 5, 8, 7, Math.max(metrics.byGroup[0]?.totalCount ?? 2, 1)]}
                      color="#22d3ee"
                      height={22}
                    />
                    <button
                      type="button"
                      onClick={() => onNavigateModule('tickets')}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/20"
                    >
                      Ver fila
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Módulo 2: Infra & CMDB N2 */}
                <div className="luminous-card luminous-emerald p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="icon-tile-emerald w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
                      <Server className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Infraestrutura N2
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Servidores & CMDB
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center border-y border-slate-100 dark:border-[#142D57] py-2.5 tabular-nums">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {metrics.byGroup[1]?.activeCount ?? 0}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Fila N2
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {scopedAssets.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Ativos
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyBrl(metrics.totalAssetCost).replace(',00', '')}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        CMDB/mês
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <MiniSparkline
                      data={[5, 4, 6, 7, 5, Math.max(metrics.byGroup[1]?.totalCount ?? 2, 1)]}
                      color="#34d399"
                      height={22}
                    />
                    <button
                      type="button"
                      onClick={() => onNavigateModule('cmdb')}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20"
                    >
                      Ver mapa
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Módulo 3: Engenharia & Mudanças N3 */}
                <div className="luminous-card luminous-violet p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="icon-tile-violet w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
                      <GitPullRequest className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Engenharia N3 & CAB
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Causa Raiz & Mudanças
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center border-y border-slate-100 dark:border-[#142D57] py-2.5 tabular-nums">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {metrics.byGroup[2]?.activeCount ?? 0}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Fila N3
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {state.problems.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Problemas
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-violet-600 dark:text-violet-300">
                        {state.changes.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Mudanças
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <MiniSparkline
                      data={[2, 4, 3, 6, 4, Math.max(state.changes.length, 1)]}
                      color="#a78bfa"
                      height={22}
                    />
                    <button
                      type="button"
                      onClick={() => onNavigateModule('changes')}
                      className="inline-flex items-center gap-1 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-700 dark:text-violet-300 hover:bg-violet-500/20"
                    >
                      Ver CAB
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Módulo 4: Gestão Clientes & Contratos */}
                <div className="luminous-card luminous-amber p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="icon-tile-amber w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Gestão de Clientes
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Empresas & Contratos
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center border-y border-slate-100 dark:border-[#142D57] py-2.5 tabular-nums">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {state.clients.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Empresas
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {state.contracts.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Contratos
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-amber-600 dark:text-amber-300">
                        {state.users.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Usuários
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <MiniSparkline
                      data={[3, 3, 4, 4, 4, state.clients.length]}
                      color="#fbbf24"
                      height={22}
                    />
                    <button
                      type="button"
                      onClick={() => onNavigateModule('clients')}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                    >
                      Ver carteira
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Módulo 5: Catálogo & SLA */}
                <div className="luminous-card luminous-indigo p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="icon-tile-indigo w-9 h-9 rounded-xl flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        Catálogo & KB
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Serviços & Artigos KEDB
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center border-y border-slate-100 dark:border-[#142D57] py-2.5 tabular-nums">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {state.catalog.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Serviços
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {state.articles.length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Artigos
                      </div>
                    </div>
                    <div>
                      <div className="text-sm font-bold text-indigo-600 dark:text-indigo-300">
                        {state.automations.filter((a) => a.active).length}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Regras
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <MiniSparkline
                      data={[4, 5, 7, 6, 8, state.catalog.length]}
                      color="#818cf8"
                      height={22}
                    />
                    <button
                      type="button"
                      onClick={() => onNavigateModule('catalog')}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20"
                    >
                      Ver catálogo
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Linha Complementar: Donut Práticas ITIL + Empilhamento N1/N2/N3 + Radar Operacional */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-4 luminous-card luminous-slate p-5 flex flex-col justify-between">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Distribuição por Prática ITIL
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Clique em um segmento para filtrar o painel
                      </p>
                    </div>
                    {typeFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setTypeFilter('all')}
                        className="text-[11px] font-semibold text-cyan-500"
                      >
                        Todos
                      </button>
                    )}
                  </div>
                  <InteractiveDonutChart
                    segments={metrics.byTypeSegments}
                    centerLabel="Chamados"
                    selectedId={typeFilter === 'all' ? null : typeFilter}
                    onSelectSegment={(id) =>
                      setTypeFilter(
                        typeFilter === id ? 'all' : (id as TicketType)
                      )
                    }
                  />
                </div>

                <div className="lg:col-span-4 luminous-card luminous-slate p-5">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Carga por Camada N1 · N2 · N3 · SecOps
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Clique para isolar uma equipe solucionadora
                      </p>
                    </div>
                  </div>
                  <TierStackedBarChart
                    selectedGroupId={tierFilter === 'all' ? null : tierFilter}
                    onSelectGroup={(gid) =>
                      setTierFilter(
                        tierFilter === gid ? 'all' : (gid as TierFilter)
                      )
                    }
                    rows={metrics.byGroup.map((g) => ({
                      groupId: g.grp.id,
                      level: g.grp.level,
                      name: g.grp.name,
                      openCount: g.openOrTriage,
                      inProgressCount: g.inProgressCount,
                      resolvedCount: g.resolvedCount,
                    }))}
                  />
                </div>

                <div className="lg:col-span-4 luminous-card luminous-slate p-5">
                  <div className="mb-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Radar Multi-Dimensão
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Conformidade SLA vs. demanda relativa
                    </p>
                  </div>
                  <TierRadarChart axes={metrics.radarAxes} />
                </div>
              </div>
            </>
          )}

          {perspective === 'sla_trend' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-8 luminous-card luminous-slate p-5 space-y-5">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Série Histórica de Chamados e Resoluções
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Curva luminosa com ponto de pico ou barras comparativas
                  </p>
                </div>
                <TrendAreaChart
                  data={trendData}
                  chartMode={chartMode}
                  showTarget={showSlaTarget}
                />
                <div className="pt-4 border-t border-slate-100 dark:border-[#142D57]">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                    Comparativo de SLA por Empresa Cliente
                  </h3>
                  <ClientSlaComparisonChart
                    activeClientId={state.activeClientFilter}
                    onSelectClient={setActiveClientFilter}
                    items={portfolioRows.map((r) => ({
                      clientId: r.client.id,
                      code: r.client.code,
                      name: r.client.name,
                      slaRate: r.slaRate,
                      openCount: r.openCount,
                      hoursPct: r.hoursPct,
                    }))}
                  />
                </div>
              </div>

              <div className="lg:col-span-4 space-y-6">
                <div className="luminous-card luminous-cyan p-5">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                    Termômetro de SLA Global
                  </h2>
                  <SlaGaugeChart
                    percentage={metrics.slaComplianceRate}
                    title="Meta Global"
                    subtitle={`FCR ${metrics.fcrRate}% · TMO ${metrics.avgMinutes} min · ${metrics.atRiskOrBreachedCount} em alerta`}
                  />
                </div>
                <div className="luminous-card luminous-violet p-5">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                    SLA &amp; MTTR por Prioridade (P1–P4)
                  </h2>
                  <PrioritySlaMatrixChart
                    rows={metrics.prioritySlaRows}
                    selectedPriority={priorityFilter === 'all' ? null : priorityFilter}
                    onSelectPriority={(p) =>
                      setPriorityFilter(priorityFilter === p ? 'all' : p)
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {perspective === 'tiers' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 luminous-card luminous-cyan p-5">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Radar de Capacidade & SLA (N1, N2, N3, SecOps)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Comparação visual de conformidade versus carga operacional por eixo
                  </p>
                </div>
                <TierRadarChart axes={metrics.radarAxes} />
              </div>

              <div className="lg:col-span-6 luminous-card luminous-violet p-5">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Distribuição Empilhada por Estágio e Nível
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Clique para filtrar todo o dashboard por camada técnica
                  </p>
                </div>
                <TierStackedBarChart
                  selectedGroupId={tierFilter === 'all' ? null : tierFilter}
                  onSelectGroup={(gid) =>
                    setTierFilter(
                      tierFilter === gid ? 'all' : (gid as TierFilter)
                    )
                  }
                  rows={metrics.byGroup.map((g) => ({
                    groupId: g.grp.id,
                    level: g.grp.level,
                    name: g.grp.name,
                    openCount: g.openOrTriage,
                    inProgressCount: g.inProgressCount,
                    resolvedCount: g.resolvedCount,
                  }))}
                />
              </div>

              <div className="lg:col-span-7 luminous-card luminous-emerald p-5">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Saúde de SLA por Empresa Cliente
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Barras em gradiente com marcador de meta mínima de 90%
                  </p>
                </div>
                <ClientSlaComparisonChart
                  activeClientId={state.activeClientFilter}
                  onSelectClient={setActiveClientFilter}
                  items={portfolioRows.map((r) => ({
                    clientId: r.client.id,
                    code: r.client.code,
                    name: r.client.name,
                    slaRate: r.slaRate,
                    openCount: r.openCount,
                    hoursPct: r.hoursPct,
                  }))}
                />
              </div>

              <div className="lg:col-span-5 luminous-card luminous-amber p-5">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Operações no Território Nacional
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Distribuição dos clientes atendidos por região
                  </p>
                </div>
                <BrazilOperationsMapChart
                  hubs={brazilHubs}
                  activeClientId={state.activeClientFilter}
                  onSelectClient={(cid) =>
                    setActiveClientFilter(
                      state.activeClientFilter === cid ? 'all' : cid
                    )
                  }
                />
              </div>
            </div>
          )}

          {perspective === 'queues' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 luminous-card luminous-cyan p-5">
                <div className="mb-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Colunas de Status da Fila ITIL
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Distribuição operacional dos chamados no fluxo
                  </p>
                </div>
                <StatusStageColumnsChart items={metrics.statusColumnItems} />
              </div>

              <div className="lg:col-span-4 luminous-card luminous-emerald p-5">
                <div className="mb-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Carga por Camada N1 · N2 · N3 · SecOps
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Clique em uma equipe para filtrar o painel
                  </p>
                </div>
                <TierStackedBarChart
                  selectedGroupId={tierFilter === 'all' ? null : tierFilter}
                  onSelectGroup={(gid) =>
                    setTierFilter(
                      tierFilter === gid ? 'all' : (gid as TierFilter)
                    )
                  }
                  rows={metrics.byGroup.map((g) => ({
                    groupId: g.grp.id,
                    level: g.grp.level,
                    name: g.grp.name,
                    openCount: g.openOrTriage,
                    inProgressCount: g.inProgressCount,
                    resolvedCount: g.resolvedCount,
                  }))}
                />
              </div>

              <div className="lg:col-span-4 luminous-card luminous-slate p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Produtividade por Analista
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Carga ativa, horas apontadas e conformidade
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-cyan-600 dark:text-cyan-300 tabular-nums">
                    {state.users.filter((u) => u.role !== 'requester').length} técnicos
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-[#142D57]">
                  {(() => {
                    const agents = state.users.filter(
                      (u) => u.role !== 'requester'
                    );
                    const maxAssigned = Math.max(
                      ...agents.map(
                        (a) =>
                          scopedTickets.filter((t) => t.assigneeId === a.id)
                            .length
                      ),
                      1
                    );
                    return agents.map((agent) => {
                      const assigned = scopedTickets.filter(
                        (t) => t.assigneeId === agent.id
                      );
                      const openCount = assigned.filter(
                        (t) => t.status !== 'resolved' && t.status !== 'closed'
                      ).length;
                      const mins = Math.round(
                        assigned.reduce(
                          (acc, t) => acc + t.timeSpentSeconds,
                          0
                        ) / 60
                      );
                      const loadPct = Math.round(
                        (assigned.length / maxAssigned) * 100
                      );

                      return (
                        <div key={agent.id} className="py-3 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <UserAvatar user={agent} size="sm" />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {agent.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {agent.jobTitle}
                                </div>
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums text-xs shrink-0">
                              <div className="font-semibold text-slate-900 dark:text-cyan-300">
                                {openCount} ativos · {assigned.length} total
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {mins} min apontados
                              </div>
                            </div>
                          </div>
                          <div className="h-1.5 w-full rounded-md bg-slate-100 dark:bg-[#08152E] overflow-hidden">
                            <div
                              className="h-full rounded-md bg-gradient-to-r from-cyan-400 to-blue-600"
                              style={{
                                width: `${Math.max(loadPct, assigned.length > 0 ? 12 : 0)}%`,
                              }}
                            />
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>
          )}

          {perspective === 'cmdb_heat' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 luminous-card luminous-cyan p-5">
                <div className="mb-4">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Mapa de Calor de Abertura de Chamados
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Concentração de demanda em escala gradiente por dia e horário
                  </p>
                </div>
                <VolumeHeatmapChart cells={heatmapCells} />
              </div>

              <div className="lg:col-span-6 luminous-card luminous-violet p-5 space-y-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Investimento Mensal CMDB por Camada
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Custo consolidado de infraestrutura e licenças ({scopedAssets.length} ICs)
                    </p>
                  </div>
                  <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-cyan-300">
                    {formatCurrencyBrl(metrics.totalAssetCost)}
                  </span>
                </div>
                <CmdbCostBreakdown items={metrics.costByType} />
                <div className="pt-3 border-t border-slate-100 dark:border-[#142D57] grid grid-cols-3 gap-3 text-center tabular-nums">
                  <div className="rounded-xl bg-slate-50/80 dark:bg-[#08152E]/80 p-3">
                    <div className="text-base font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                      {scopedAssets.filter((a) => a.status === 'production').length}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      ICs Operacionais
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 dark:bg-[#08152E]/80 p-3">
                    <div className="text-base font-bold text-amber-600 dark:text-amber-400 font-mono">
                      {scopedAssets.filter((a) => a.status === 'maintenance').length}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Em Manutenção
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50/80 dark:bg-[#08152E]/80 p-3">
                    <div className="text-base font-bold text-rose-600 dark:text-rose-400 font-mono">
                      {scopedAssets.filter((a) => a.status === 'incident').length}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Com Incidente
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* 5. Fila de Risco SLA em Tempo Real */}
      <div className="luminous-card luminous-slate overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#142D57]">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Radar de SLA e Prioridade Operacional
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Ordenado por urgência de vencimento de resolução em tempo real
            </p>
          </div>
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={riskOnly}
                onChange={(e) => setRiskOnly(e.target.checked)}
                className="rounded border-slate-300 text-rose-500 focus:ring-rose-400"
              />
              Somente em risco / violado
            </label>
            <button
              type="button"
              onClick={() => onNavigateModule('tickets')}
              className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 whitespace-nowrap shrink-0"
            >
              Ver fila completa
            </button>
          </div>
        </div>

        {filteredRiskQueue.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Nenhum chamado encontrado para os critérios selecionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#142D57] text-[11px] font-semibold text-slate-500 dark:text-slate-300 bg-slate-50/70 dark:bg-[#050E22]/70">
                  <th className="py-2.5 px-4">Código</th>
                  <th className="py-2.5 px-4">Assunto</th>
                  <th className="py-2.5 px-4">Prioridade</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Responsável</th>
                  <th className="py-2.5 px-4 text-right">SLA Resolução</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#12264B] text-xs">
                {filteredRiskQueue.slice(0, 6).map(({ ticket, sla }) => {
                  const assignee = state.users.find(
                    (u) => u.id === ticket.assigneeId
                  );
                  return (
                    <tr
                      key={ticket.id}
                      onClick={() => onSelectTicket(ticket.id)}
                      className="hover:bg-slate-50 dark:hover:bg-[#0C1F42]/70 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-cyan-300 tabular-nums whitespace-nowrap">
                        {ticket.code}
                      </td>
                      <td className="py-3 px-4 max-w-[280px]">
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {ticket.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {state.clients.find((c) => c.id === ticket.clientId)?.name ??
                            'Cliente'} · {TICKET_TYPE_LABELS[ticket.type]} ·{' '}
                          {ticket.category}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <PriorityText priority={ticket.priority} />
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={ticket.status} />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {assignee ? (
                          <div className="flex items-center gap-2">
                            <UserAvatar user={assignee} size="xs" />
                            <span className="text-slate-700 dark:text-slate-200">
                              {assignee.name.split(' ')[0]}
                            </span>
                          </div>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400 font-medium">
                            Sem atribuição
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <SlaInlineIndicator sla={sla} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 6. Saúde da Carteira de Clientes & Contratos (MSP) */}
      <section className="luminous-card luminous-slate overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-[#142D57]">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-cyan-500 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Carteira de Clientes, Contratos & Franquia de Horas
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Clique em uma empresa para filtrar os indicadores ou abra o console de gestão contratual
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('clients')}
            className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 whitespace-nowrap"
          >
            Gerenciar empresas e SLAs
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-[#142D57] text-[11px] font-semibold text-slate-500 dark:text-slate-300 bg-slate-50/70 dark:bg-[#050E22]/70">
                <th className="py-2.5 px-4">Cliente</th>
                <th className="py-2.5 px-4">Nível de Serviço</th>
                <th className="py-2.5 px-4">Contrato Vigente</th>
                <th className="py-2.5 px-4 text-right">Mensalidade</th>
                <th className="py-2.5 px-4">Consumo da Franquia</th>
                <th className="py-2.5 px-4 text-right">Chamados / SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#12264B] text-xs">
              {portfolioRows.map(
                ({
                  client,
                  activeContract,
                  openCount,
                  totalTickets,
                  slaRate,
                  consumedHours,
                  includedHours,
                  hoursPct,
                }) => {
                  const isFocused = state.activeClientFilter === client.id;
                  return (
                    <tr
                      key={client.id}
                      onClick={() =>
                        setActiveClientFilter(isFocused ? 'all' : client.id)
                      }
                      className={`cursor-pointer transition-colors ${
                        isFocused
                          ? 'bg-sky-50/70 dark:bg-[#0D234A]'
                          : 'hover:bg-slate-50 dark:hover:bg-[#0C1F42]/70'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {client.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono text-cyan-600 dark:text-cyan-400">{client.code}</span> ·{' '}
                          {CLIENT_STATUS_LABELS[client.status]} · {client.segment}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {client.serviceTier}
                      </td>
                      <td className="py-3 px-4">
                        {activeContract ? (
                          <div>
                            <div className="font-medium text-slate-800 dark:text-slate-100 truncate max-w-[220px]">
                              {activeContract.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {activeContract.code}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">Sem contrato</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {activeContract
                          ? formatCurrencyBrl(activeContract.monthlyFeeBrl)
                          : '—'}
                      </td>
                      <td className="py-3 px-4 min-w-[170px]">
                        {includedHours > 0 ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              <span>
                                {consumedHours}h / {includedHours}h
                              </span>
                              <span>{hoursPct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-md bg-slate-100 dark:bg-[#08152E] overflow-hidden">
                              <div
                                className={`h-full bg-gradient-to-r ${
                                  hoursPct >= 90
                                    ? 'from-rose-500 to-red-600'
                                    : hoursPct >= 75
                                      ? 'from-amber-400 to-orange-500'
                                      : 'from-cyan-400 to-blue-600'
                                }`}
                                style={{ width: `${hoursPct}%` }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            Escopo ilimitado / sob demanda
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {openCount} abertos / {totalTickets}
                        </div>
                        <div
                          className={`text-[11px] ${
                            slaRate >= 90
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {slaRate}% no SLA
                        </div>
                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 7. Saúde de Ativos Críticos CMDB */}
      <section className="luminous-card luminous-slate p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Status de Serviços Críticos (CMDB Tier 1)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Monitoramento de disponibilidade dos ativos centrais da operação
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateModule('cmdb')}
            className="text-xs font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 whitespace-nowrap"
          >
            Explorar mapa de dependências
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {scopedAssets
            .filter((a) => a.criticality === 'tier1')
            .map((asset) => {
              const relatedOpen = scopedTickets.filter(
                (t) =>
                  t.assetId === asset.id &&
                  t.status !== 'resolved' &&
                  t.status !== 'closed'
              ).length;

              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onNavigateModule('cmdb')}
                  className="text-left rounded-xl border border-slate-200 dark:border-[#142D57] bg-slate-50/80 dark:bg-[#050E22]/75 p-3.5 hover:border-cyan-400/60 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-cyan-400/80">
                    <span>{asset.tag}</span>
                    {asset.status === 'incident' ? (
                      <span className="inline-flex items-center gap-1 text-red-600 dark:text-rose-400 font-sans font-semibold">
                        <ServerCrash className="w-3 h-3" />
                        Incidente
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400 font-sans font-medium">
                        Operacional
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {asset.name}
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {relatedOpen} chamado(s) aberto(s) ·{' '}
                    {formatShortDateBr(new Date(nowMs).toISOString()).split(',')[0]}
                  </div>
                </button>
              );
            })}
        </div>
      </section>
    </div>
  );
}
