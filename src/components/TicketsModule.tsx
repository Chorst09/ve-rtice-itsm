import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckSquare,
  Columns3,
  ListFilter,
  MessageSquare,
  Plus,
  Search,
  Table2,
  Timer,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { PriorityLevel, Ticket, TicketStatus, TicketType } from '../types/itsm';
import {
  evaluateTicketSla,
  formatSecondsClock,
  formatShortDateBr,
  KANBAN_STAGES,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
} from '../utils/itil';
import { PriorityText, SlaInlineIndicator, StatusText } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';

interface TicketsModuleProps {
  selectedTicketId: string | null;
  onSelectTicket: (id: string) => void;
  onOpenNewTicket: () => void;
  globalSearch: string;
}

const KANBAN_TOP_BAR_COLORS: Record<TicketStatus, string> = {
  new: 'bg-sky-500',
  triage: 'bg-indigo-500',
  in_progress: 'bg-blue-600',
  waiting_user: 'bg-amber-500',
  resolved: 'bg-emerald-600',
  closed: 'bg-slate-500',
};

type DeadlineBucket = 'breached' | 'today' | 'upcoming' | 'done';

const DEADLINE_BUCKETS: {
  id: DeadlineBucket;
  label: string;
  barClass: string;
}[] = [
  { id: 'breached', label: 'Atrasados / Violados', barClass: 'bg-red-600' },
  { id: 'today', label: 'Vence em Breve (< 4h)', barClass: 'bg-amber-500' },
  { id: 'upcoming', label: 'No Prazo (> 4h)', barClass: 'bg-sky-500' },
  { id: 'done', label: 'Resolvidos', barClass: 'bg-emerald-600' },
];

export function TicketsModule({
  onSelectTicket,
  onOpenNewTicket,
  globalSearch,
}: TicketsModuleProps) {
  const { state, activeUser, nowMs, updateTicket, createTicket } = useItsm();
  const [viewMode, setViewMode] = useState<'kanban' | 'deadlines' | 'list'>(
    'kanban'
  );
  const [typeFilter, setTypeFilter] = useState<TicketType | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityLevel | 'all'>(
    'all'
  );
  const [scopeFilter, setScopeFilter] = useState<'all' | 'mine' | 'unassigned'>(
    'all'
  );
  const [localSearch, setLocalSearch] = useState('');
  const [draggedTicketId, setDraggedTicketId] = useState<string | null>(null);

  // Adição rápida estilo Bitrix24 dentro da coluna Kanban
  const [quickAddStage, setQuickAddStage] = useState<TicketStatus | null>(null);
  const [quickAddTitle, setQuickAddTitle] = useState('');

  const combinedQuery = (localSearch || globalSearch).trim().toLowerCase();

  const filteredTickets = useMemo(() => {
    return state.tickets.filter((t) => {
      if (
        state.activeClientFilter !== 'all' &&
        t.clientId !== state.activeClientFilter
      ) {
        return false;
      }
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (scopeFilter === 'mine' && t.assigneeId !== activeUser.id) return false;
      if (scopeFilter === 'unassigned' && t.assigneeId !== null) return false;
      if (combinedQuery) {
        const cli = state.clients.find((c) => c.id === t.clientId);
        const haystack =
          `${t.code} ${t.title} ${t.description} ${t.category} ${cli?.name ?? ''} ${cli?.code ?? ''}`.toLowerCase();
        if (!haystack.includes(combinedQuery)) return false;
      }
      return true;
    });
  }, [
    state.tickets,
    state.clients,
    state.activeClientFilter,
    typeFilter,
    priorityFilter,
    scopeFilter,
    activeUser.id,
    combinedQuery,
  ]);

  const handleDropToStage = (targetStage: TicketStatus) => {
    if (!draggedTicketId) return;
    const ticket = state.tickets.find((t) => t.id === draggedTicketId);
    if (ticket && ticket.status !== targetStage) {
      updateTicket(
        ticket.id,
        { status: targetStage },
        `Movido no Kanban Bitrix24 para ${TICKET_STATUS_LABELS[targetStage]}`
      );
    }
    setDraggedTicketId(null);
  };

  const handleQuickAddSubmit = (e: React.FormEvent, stage: TicketStatus) => {
    e.preventDefault();
    if (!quickAddTitle.trim()) return;
    const targetClientId =
      state.activeClientFilter !== 'all'
        ? state.activeClientFilter
        : state.clients[0]?.id;
    const firstClientUser = state.users.find(
      (u) => u.clientId === targetClientId
    );
    const created = createTicket({
      type: typeFilter === 'all' ? 'incident' : typeFilter,
      title: quickAddTitle.trim(),
      description: 'Chamado criado via adição rápida na coluna do Kanban.',
      impact: 'medium',
      urgency: 'medium',
      category: 'Sistemas Corporativos',
      subcategory: 'Triagem Rápida',
      requesterId: firstClientUser?.id ?? activeUser.id,
      clientId: targetClientId,
      channel: 'Portal',
    });
    if (stage !== 'new') {
      updateTicket(created.id, { status: stage });
    }
    setQuickAddTitle('');
    setQuickAddStage(null);
  };

  const getTicketTrackedSeconds = (t: Ticket) => {
    let total = t.timeSpentSeconds;
    if (t.activeTimerStartedAt) {
      total += Math.max(
        0,
        Math.floor(
          (nowMs - new Date(t.activeTimerStartedAt).getTime()) / 1000
        )
      );
    }
    return total;
  };

  const getDeadlineBucket = (t: Ticket): DeadlineBucket => {
    if (t.status === 'resolved' || t.status === 'closed') return 'done';
    const remainingMs = new Date(t.slaResolutionDueAt).getTime() - nowMs;
    if (remainingMs <= 0) return 'breached';
    if (remainingMs <= 4 * 3600_000) return 'today';
    return 'upcoming';
  };

  const renderKanbanCard = (ticket: Ticket, nextStage?: TicketStatus) => {
    const requester = state.users.find((u) => u.id === ticket.requesterId);
    const assignee = state.users.find((u) => u.id === ticket.assigneeId);
    const client = state.clients.find((c) => c.id === ticket.clientId);
    const sla = evaluateTicketSla(
      ticket.createdAt,
      ticket.slaResolutionDueAt,
      ticket.resolvedAt,
      nowMs
    );
    const doneTasks = ticket.tasks.filter((tsk) => tsk.done).length;
    const trackedSecs = getTicketTrackedSeconds(ticket);

    return (
      <div
        key={ticket.id}
        draggable
        onDragStart={() => setDraggedTicketId(ticket.id)}
        onClick={() => onSelectTicket(ticket.id)}
        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/90 p-3.5 cursor-pointer hover:border-sky-400 dark:hover:border-sky-500 transition-colors space-y-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-mono font-semibold text-slate-500 dark:text-slate-400">
            {ticket.code}
          </span>
          <PriorityText priority={ticket.priority} />
        </div>

        <div className="text-[13px] font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
          {ticket.title}
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {client ? `${client.name} · ` : ''}
          {TICKET_TYPE_LABELS[ticket.type]} · {ticket.category}
        </div>

        {/* Contadores estilo Bitrix24 (Checklist, Comentários, Tempo) */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          {ticket.tasks.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="w-3 h-3" />
              {doneTasks}/{ticket.tasks.length}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="w-3 h-3" />
            {ticket.comments.length}
          </span>
          {(trackedSecs > 0 || ticket.activeTimerStartedAt) && (
            <span
              className={`inline-flex items-center gap-1 font-mono ${
                ticket.activeTimerStartedAt
                  ? 'text-sky-600 dark:text-sky-400 font-semibold'
                  : ''
              }`}
            >
              <Timer className="w-3 h-3" />
              {formatSecondsClock(trackedSecs)}
            </span>
          )}
        </div>

        {/* Solicitante -> Responsável (estilo Bitrix24) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <UserAvatar user={requester} nameFallback="Sol" size="xs" />
            <ArrowRight className="w-3 h-3 text-slate-300 dark:text-slate-600 shrink-0" />
            <UserAvatar user={assignee} nameFallback="Fila" size="xs" />
            <span className="text-[11px] text-slate-600 dark:text-slate-300 truncate ml-0.5">
              {assignee ? assignee.name.split(' ')[0] : 'Sem dono'}
            </span>
          </div>

          {nextStage && (
            <button
              type="button"
              title={`Avançar para ${TICKET_STATUS_LABELS[nextStage]}`}
              onClick={(e) => {
                e.stopPropagation();
                updateTicket(
                  ticket.id,
                  { status: nextStage },
                  `Avançado no Kanban para ${TICKET_STATUS_LABELS[nextStage]}`
                );
              }}
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium text-sky-600 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/50 shrink-0"
            >
              Avançar
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="pt-0.5">
          <SlaInlineIndicator sla={sla} />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Barra de Ferramentas e Visualizações Bitrix24 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Alternador Kanban / Prazo / Lista estilo Bitrix24 */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'kanban'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('deadlines')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'deadlines'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Prazo (SLA)
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                viewMode === 'list'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Lista
            </button>
          </div>

          {/* Tipo ITIL */}
          <div
            role="tablist"
            aria-label="Filtrar por tipo ITIL"
            className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'incident', label: 'Incidentes' },
                { id: 'request', label: 'Requisições' },
                { id: 'problem', label: 'Problemas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Escopo */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'all', label: 'Toda Fila' },
                { id: 'mine', label: 'Meus' },
                { id: 'unassigned', label: 'Sem Dono' },
              ] as const
            ).map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setScopeFilter(sc.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  scopeFilter === sc.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            aria-label="Filtrar por prioridade"
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as PriorityLevel | 'all')
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-sky-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">Todas Prioridades</option>
            <option value="P1">P1 Crítica</option>
            <option value="P2">P2 Alta</option>
            <option value="P3">P3 Média</option>
            <option value="P4">P4 Baixa</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filtrar chamados..."
              className="w-44 sm:w-52 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Estado Vazio */}
      {filteredTickets.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
          <ListFilter className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Nenhum chamado encontrado para os filtros aplicados
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Ajuste os critérios de tipo, prioridade ou busca, ou registre um novo atendimento na fila.
          </p>
          <button
            type="button"
            onClick={onOpenNewTicket}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Chamado
          </button>
        </div>
      ) : viewMode === 'kanban' ? (
        /* Visão Kanban Bitrix24 com Barra Superior Colorida e Adição Rápida Inline */
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5 items-start">
          {KANBAN_STAGES.map((stage, stageIdx) => {
            const stageTickets = filteredTickets.filter(
              (t) => t.status === stage
            );
            const nextStage = KANBAN_STAGES[stageIdx + 1];

            return (
              <div
                key={stage}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropToStage(stage)}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/90 overflow-hidden flex flex-col min-h-[460px]"
              >
                {/* Faixa superior colorida estilo Bitrix24 */}
                <div className={`h-1.5 w-full ${KANBAN_TOP_BAR_COLORS[stage]}`} />

                <div className="p-3 space-y-3 flex-1 flex flex-col">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {TICKET_STATUS_LABELS[stage]}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                      {stageTickets.length}
                    </span>
                  </div>

                  {/* Botão + Adição Rápida estilo Bitrix24 */}
                  {quickAddStage === stage ? (
                    <form
                      onSubmit={(e) => handleQuickAddSubmit(e, stage)}
                      className="rounded-lg border border-sky-300 bg-white dark:border-sky-700 dark:bg-slate-900 p-2.5 space-y-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={quickAddTitle}
                        onChange={(e) => setQuickAddTitle(e.target.value)}
                        placeholder="Título do chamado..."
                        className="w-full text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent dark:text-slate-100"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setQuickAddStage(null);
                            setQuickAddTitle('');
                          }}
                          className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-800 dark:text-slate-400"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                        >
                          Adicionar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddStage(stage);
                        setQuickAddTitle('');
                      }}
                      className="w-full flex items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 py-1.5 text-xs font-medium text-slate-500 hover:border-sky-400 hover:text-sky-700 hover:bg-white/70 dark:text-slate-400 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar rápido
                    </button>
                  )}

                  <div className="space-y-2.5 flex-1">
                    {stageTickets.map((ticket) =>
                      renderKanbanCard(ticket, nextStage)
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'deadlines' ? (
        /* Visão "Prazo" (Bitrix24 Deadlines View agrupada por urgência de SLA) */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {DEADLINE_BUCKETS.map((bucket) => {
            const bucketTickets = filteredTickets.filter(
              (t) => getDeadlineBucket(t) === bucket.id
            );

            return (
              <div
                key={bucket.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/90 overflow-hidden min-h-[420px] flex flex-col"
              >
                <div className={`h-1.5 w-full ${bucket.barClass}`} />
                <div className="p-3 space-y-3 flex-1">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {bucket.label}
                    </span>
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400">
                      {bucketTickets.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {bucketTickets.map((ticket) => renderKanbanCard(ticket))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Visão Tabela Densa */
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">ID</th>
                  <th className="py-3 px-4">Chamado e Categoria</th>
                  <th className="py-3 px-4">Solicitante</th>
                  <th className="py-3 px-4">Prioridade</th>
                  <th className="py-3 px-4">Estágio</th>
                  <th className="py-3 px-4">Tempo</th>
                  <th className="py-3 px-4 text-right">SLA Resolução</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredTickets.map((ticket) => {
                  const requester = state.users.find(
                    (u) => u.id === ticket.requesterId
                  );
                  const client = state.clients.find(
                    (c) => c.id === ticket.clientId
                  );
                  const sla = evaluateTicketSla(
                    ticket.createdAt,
                    ticket.slaResolutionDueAt,
                    ticket.resolvedAt,
                    nowMs
                  );
                  const tracked = getTicketTrackedSeconds(ticket);

                  return (
                    <tr
                      key={ticket.id}
                      onClick={() => onSelectTicket(ticket.id)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                        {ticket.code}
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {ticket.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {client ? `${client.name} · ` : ''}
                          {TICKET_TYPE_LABELS[ticket.type]} · {ticket.category} ·{' '}
                          {formatShortDateBr(ticket.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <UserAvatar user={requester} size="xs" />
                          <span className="text-slate-700 dark:text-slate-300">
                            {requester?.name.split(' ').slice(0, 2).join(' ')}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <PriorityText priority={ticket.priority} />
                      </td>
                      <td className="py-3 px-4">
                        <StatusText status={ticket.status} />
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatSecondsClock(tracked)}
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
        </div>
      )}
    </div>
  );
}
