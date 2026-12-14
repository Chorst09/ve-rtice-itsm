import React, { useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock3,
  MessageSquarePlus,
  PhoneCall,
  Send,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { StatusServiceComponent } from '../types/itsm';
import {
  evaluateTicketSla,
  formatDateTimeBr,
  STATUS_COMPONENT_META,
  TICKET_STATUS_LABELS,
} from '../utils/itil';
import { PriorityText, SlaInlineIndicator, StatusText } from './StatusIndicator';

interface RequesterPortalModuleProps {
  onSelectTicket: (ticketId: string) => void;
  onOpenNewTicket: () => void;
}

export function RequesterPortalModule({
  onSelectTicket,
  onOpenNewTicket,
}: RequesterPortalModuleProps) {
  const {
    state,
    activeUser,
    nowMs,
    createTicket,
    submitTicketCsat,
    updateStatusComponent,
  } = useItsm();

  const [activeTab, setActiveTab] = useState<
    'my_tickets' | 'catalog' | 'status_page' | 'on_call'
  >('my_tickets');

  const [csatDrafts, setCsatDrafts] = useState<
    Record<string, { rating: 1 | 2 | 3 | 4 | 5; comment: string }>
  >({});
  const [quickCatalogSuccess, setQuickCatalogSuccess] = useState<string | null>(
    null
  );

  // Isolamento Multi-Tenant: solicitantes enxergam apenas sua própria empresa cliente
  const effectiveClientId = useMemo(() => {
    if (activeUser.role === 'requester' && activeUser.clientId) {
      return activeUser.clientId;
    }
    if (state.activeClientFilter !== 'all') {
      return state.activeClientFilter;
    }
    return null;
  }, [activeUser.role, activeUser.clientId, state.activeClientFilter]);

  const activeClient = useMemo(
    () =>
      effectiveClientId
        ? state.clients.find((c) => c.id === effectiveClientId) ?? null
        : null,
    [state.clients, effectiveClientId]
  );

  const scopedTickets = useMemo(() => {
    return state.tickets.filter((t) => {
      if (effectiveClientId && t.clientId !== effectiveClientId) return false;
      if (activeUser.role === 'requester') {
        return t.requesterId === activeUser.id || t.clientId === effectiveClientId;
      }
      return true;
    });
  }, [state.tickets, effectiveClientId, activeUser]);

  const scopedCatalog = useMemo(() => {
    return state.catalog.filter((item) => {
      if (!effectiveClientId) return true;
      return !item.clientId || item.clientId === effectiveClientId;
    });
  }, [state.catalog, effectiveClientId]);

  const scopedStatusComponents = useMemo(() => {
    return state.statusComponents.filter((comp) => {
      if (!effectiveClientId) return true;
      return !comp.clientId || comp.clientId === effectiveClientId;
    });
  }, [state.statusComponents, effectiveClientId]);

  const overallHealthSummary = useMemo(() => {
    const hasMajor = scopedStatusComponents.some(
      (c) => c.status === 'major_outage'
    );
    const hasPartial = scopedStatusComponents.some(
      (c) => c.status === 'partial_outage' || c.status === 'degraded'
    );
    if (hasMajor) {
      return {
        label: 'Incidente Crítico em Andamento',
        tone: 'text-rose-600 dark:text-rose-400',
        border: 'border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30',
      };
    }
    if (hasPartial) {
      return {
        label: 'Atenção · Degradação Parcial Identificada',
        tone: 'text-amber-600 dark:text-amber-400',
        border: 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30',
      };
    }
    return {
      label: 'Todos os Serviços Corporativos Operacionais',
      tone: 'text-emerald-600 dark:text-emerald-400',
      border: 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30',
    };
  }, [scopedStatusComponents]);

  const handleQuickRequest = (catalogId: string) => {
    const item = state.catalog.find((c) => c.id === catalogId);
    if (!item) return;
    const targetClientId =
      item.clientId || effectiveClientId || state.clients[0]?.id || 'cli-vidaplus';
    const activeContract = state.contracts.find(
      (c) => c.clientId === targetClientId && c.status === 'active'
    );
    const created = createTicket({
      type: item.defaultType,
      title: item.title,
      description: `Solicitação aberta via Portal do Cliente (${item.category}): ${item.description}`,
      impact: 'medium',
      urgency: 'medium',
      category: item.category,
      subcategory: item.title,
      requesterId: activeUser.id,
      clientId: targetClientId,
      contractId: activeContract?.id ?? null,
      groupId: item.defaultGroupId,
      channel: 'Portal',
      priorityOverride: item.defaultPriority,
    });
    setQuickCatalogSuccess(
      `Requisição ${created.code} registrada e encaminhada para fila de atendimento.`
    );
    setActiveTab('my_tickets');
  };

  const canManageStatusPage =
    activeUser.role === 'admin' || activeUser.role === 'agent';

  return (
    <div className="space-y-6">
      {/* Cabeçalho Multi-Tenant do Portal */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Building2 className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {activeClient ? activeClient.name : 'Visão Unificada Multi-Cliente'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Usuário: <strong className="text-slate-800 dark:text-slate-200">{activeUser.name}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              {activeUser.role === 'requester'
                ? 'Sessão Isolada por Tenant'
                : 'Modo Operador / Pré-visualização'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Acompanhe solicitações em tempo real, avalie o atendimento (CSAT) e consulte a disponibilidade oficial dos serviços.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewTicket}
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 transition-colors whitespace-nowrap"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          Abrir Nova Solicitação
        </button>
      </div>

      {/* Navegação por Abas */}
      <div
        role="tablist"
        aria-label="Seções do Portal"
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3"
      >
        {(
          [
            {
              id: 'my_tickets',
              label: `Meus Chamados & CSAT (${scopedTickets.length})`,
              icon: Clock3,
            },
            {
              id: 'catalog',
              label: `Catálogo Rápido (${scopedCatalog.length})`,
              icon: Send,
            },
            {
              id: 'status_page',
              label: 'Status Page Pública',
              icon: Activity,
            },
            {
              id: 'on_call',
              label: `Plantão & Contato (${state.onCallShifts.length})`,
              icon: PhoneCall,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {quickCatalogSuccess && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-900/60 dark:bg-emerald-950/30 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{quickCatalogSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setQuickCatalogSuccess(null)}
            className="text-xs font-semibold hover:underline"
          >
            Fechar
          </button>
        </div>
      )}

      {/* TAB 1: MEUS CHAMADOS & CSAT */}
      {activeTab === 'my_tickets' && (
        <div className="space-y-3">
          {scopedTickets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Nenhum chamado localizado para este tenant/solicitante.
            </div>
          ) : (
            scopedTickets.map((ticket) => {
              const sla = evaluateTicketSla(
                ticket.createdAt,
                ticket.slaResolutionDueAt,
                ticket.resolvedAt,
                nowMs,
                {
                  slaPausedAt: ticket.slaPausedAt,
                  slaPausedSeconds: ticket.slaPausedSeconds,
                  isPaused: ticket.status === 'waiting_user',
                }
              );
              const client = state.clients.find((c) => c.id === ticket.clientId);
              const needsCsat =
                (ticket.status === 'resolved' || ticket.status === 'closed') &&
                !ticket.csat;
              const draft = csatDrafts[ticket.id] ?? { rating: 5, comment: '' };

              return (
                <div
                  key={ticket.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {ticket.code}
                        </span>
                        {client && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-700 dark:text-sky-400 font-medium">
                              {client.name}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <PriorityText priority={ticket.priority} />
                        <span aria-hidden="true">·</span>
                        <StatusText status={ticket.status} />
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {formatDateTimeBr(ticket.createdAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectTicket(ticket.id)}
                        className="text-left text-sm font-semibold text-slate-900 hover:text-sky-600 dark:text-slate-100 dark:hover:text-cyan-400 transition-colors"
                      >
                        {ticket.title}
                      </button>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {ticket.description}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <SlaInlineIndicator sla={sla} />
                      <button
                        type="button"
                        onClick={() => onSelectTicket(ticket.id)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        Acompanhar Linha do Tempo
                      </button>
                    </div>
                  </div>

                  {/* Pesquisa CSAT Inline se resolvido e ainda não avaliado */}
                  {needsCsat && (
                    <div className="rounded-lg border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/25 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Como você avalia o atendimento deste chamado?
                        </span>
                        <div className="flex items-center gap-1">
                          {([1, 2, 3, 4, 5] as const).map((star) => (
                            <button
                              key={star}
                              type="button"
                              aria-label={`${star} estrelas`}
                              onClick={() =>
                                setCsatDrafts((prev) => ({
                                  ...prev,
                                  [ticket.id]: { ...draft, rating: star },
                                }))
                              }
                              className="p-1 rounded hover:bg-white/70 dark:hover:bg-slate-800"
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  star <= draft.rating
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'text-slate-300 dark:text-slate-600'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={draft.comment}
                          onChange={(e) =>
                            setCsatDrafts((prev) => ({
                              ...prev,
                              [ticket.id]: { ...draft, comment: e.target.value },
                            }))
                          }
                          placeholder="Comentário opcional sobre tempo de resposta ou qualidade..."
                          className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            submitTicketCsat(
                              ticket.id,
                              draft.rating,
                              draft.comment
                            )
                          }
                          className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
                        >
                          Enviar Avaliação CSAT
                        </button>
                      </div>
                    </div>
                  )}

                  {ticket.csat && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2 text-xs text-slate-600 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-500 dark:text-slate-400">
                          CSAT registrado:
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                          {ticket.csat.rating}/5 ★
                        </span>
                        {ticket.csat.comment && (
                          <span className="text-slate-500 dark:text-slate-400">
                            · “{ticket.csat.comment}”
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {formatDateTimeBr(ticket.csat.submittedAt)}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: CATÁLOGO RÁPIDO DO PORTAL */}
      {activeTab === 'catalog' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {scopedCatalog.map((item) => {
            const client = state.clients.find((c) => c.id === item.clientId);
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-sky-700 dark:text-sky-400">
                      {item.category}
                    </span>
                    <span className="font-mono tabular-nums">
                      SLA {item.estimatedDelivery}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.description}
                  </p>
                  {client && (
                    <div className="text-[11px] text-slate-400 pt-1">
                      Escopo: {client.name}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleQuickRequest(item.id)}
                  className="w-full rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 px-3 py-2 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition-colors"
                >
                  Solicitar em 1 Clique
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: STATUS PAGE PÚBLICA */}
      {activeTab === 'status_page' && (
        <div className="space-y-4">
          <div
            className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${overallHealthSummary.border}`}
          >
            <div className="flex items-center gap-2.5">
              <ShieldAlert className={`w-5 h-5 ${overallHealthSummary.tone}`} />
              <div>
                <div className={`text-sm font-semibold ${overallHealthSummary.tone}`}>
                  {overallHealthSummary.label}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Telemetria integrada em tempo real com CMDB, alertas ITOM e incidentes ativos.
                </div>
              </div>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Atualizado em {formatDateTimeBr(new Date(nowMs).toISOString())}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            {scopedStatusComponents.map((comp) => {
              const meta = STATUS_COMPONENT_META[comp.status];
              const compClient = state.clients.find((c) => c.id === comp.clientId);
              return (
                <div
                  key={comp.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {comp.name}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {compClient ? compClient.name : 'Infraestrutura Global'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {comp.category}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Uptime 30d</div>
                      <div className="text-xs font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                        {comp.uptime30dPct.toFixed(2)}%
                      </div>
                    </div>

                    {canManageStatusPage ? (
                      <select
                        value={comp.status}
                        aria-label={`Status de ${comp.name}`}
                        onChange={(e) =>
                          updateStatusComponent(
                            comp.id,
                            e.target.value as StatusServiceComponent['status']
                          )
                        }
                        className={`rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold ${meta.textClass}`}
                      >
                        {(
                          Object.keys(
                            STATUS_COMPONENT_META
                          ) as StatusServiceComponent['status'][]
                        ).map((st) => (
                          <option key={st} value={st}>
                            {STATUS_COMPONENT_META[st].label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={`text-xs font-semibold ${meta.textClass}`}>
                        {meta.label}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: ESCALA DE PLANTÃO */}
      {activeTab === 'on_call' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {state.onCallShifts.map((shift) => {
            const group = state.groups.find((g) => g.id === shift.groupId);
            const primary = state.users.find((u) => u.id === shift.primaryUserId);
            const backup = state.users.find((u) => u.id === shift.secondaryUserId);
            return (
              <div
                key={shift.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {group?.name ?? 'Equipe Técnica'}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {shift.notes || group?.level || '24×7'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-2.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Plantonista Titular
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {primary?.name ?? 'Não definido'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {primary?.email}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-2.5">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Backup / Escalonamento
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {backup?.name ?? 'Não definido'}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {backup?.email}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span>Vigência: {shift.startDate} até {shift.endDate}</span>
                  <span>Contato: {shift.contactChannel}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
