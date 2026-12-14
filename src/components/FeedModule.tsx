import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckSquare,
  Clock,
  Megaphone,
  MessageSquarePlus,
  Pause,
  Pin,
  Play,
  Send,
  ThumbsUp,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { AppModule, FeedPostType } from '../types/itsm';
import {
  formatDateTimeBr,
  formatSecondsClock,
  formatShortDateBr,
} from '../utils/itil';
import { PriorityText } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';

interface FeedModuleProps {
  onSelectTicket: (ticketId: string) => void;
  onNavigateModule: (mod: AppModule) => void;
  globalSearch: string;
}

export function FeedModule({
  onSelectTicket,
  onNavigateModule,
  globalSearch,
}: FeedModuleProps) {
  const {
    state,
    activeUser,
    nowMs,
    createFeedPost,
    toggleFeedLike,
    toggleTicketTask,
    toggleShift,
  } = useItsm();

  const [postType, setPostType] = useState<FeedPostType>('update');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [linkedTicketId, setLinkedTicketId] = useState('');
  const [pinned, setPinned] = useState(false);

  const query = globalSearch.trim().toLowerCase();

  const sortedPosts = useMemo(() => {
    const filtered = state.feedPosts.filter((p) => {
      if (!query) return true;
      return `${p.title} ${p.content}`.toLowerCase().includes(query);
    });
    return [...filtered].sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [state.feedPosts, query]);

  const shiftTotalSeconds = useMemo(() => {
    let total = state.shiftAccumulatedSeconds;
    if (state.shiftStartedAt) {
      total += Math.max(
        0,
        Math.floor(
          (nowMs - new Date(state.shiftStartedAt).getTime()) / 1000
        )
      );
    }
    return total;
  }, [state.shiftAccumulatedSeconds, state.shiftStartedAt, nowMs]);

  const myOpenTickets = useMemo(
    () =>
      state.tickets.filter(
        (t) =>
          t.assigneeId === activeUser.id &&
          t.status !== 'resolved' &&
          t.status !== 'closed'
      ),
    [state.tickets, activeUser.id]
  );

  const pendingChecklists = useMemo(() => {
    const items: {
      ticketId: string;
      ticketCode: string;
      taskId: string;
      taskTitle: string;
    }[] = [];
    state.tickets.forEach((t) => {
      if (t.status === 'resolved' || t.status === 'closed') return;
      t.tasks.forEach((tsk) => {
        if (!tsk.done) {
          items.push({
            ticketId: t.id,
            ticketCode: t.code,
            taskId: tsk.id,
            taskTitle: tsk.title,
          });
        }
      });
    });
    return items;
  }, [state.tickets]);

  const pendingCabChanges = useMemo(
    () => state.changes.filter((c) => c.stage === 'cab_review'),
    [state.changes]
  );

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    createFeedPost({
      type: postType,
      title,
      content,
      pinned,
      linkedTicketId: linkedTicketId || null,
    });
    setTitle('');
    setContent('');
    setLinkedTicketId('');
    setPinned(false);
  };

  const getTypeLabel = (type: FeedPostType) => {
    if (type === 'incident_alert') return 'Alerta de Incidente';
    if (type === 'announcement') return 'Comunicado Oficial';
    return 'Atualização da Equipe';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Coluna Principal: Stream de Comunicação estilo Bitrix24 */}
      <div className="lg:col-span-8 space-y-5">
        {/* Composer Bitrix24 */}
        <form
          onSubmit={handlePublish}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 bg-slate-50/70 dark:bg-slate-950/40">
            {(
              [
                {
                  id: 'update',
                  label: 'Mensagem',
                  icon: MessageSquarePlus,
                },
                {
                  id: 'announcement',
                  label: 'Comunicado de TI',
                  icon: Megaphone,
                },
                {
                  id: 'incident_alert',
                  label: 'Alerta Operacional',
                  icon: AlertTriangle,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPostType(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    postType === tab.id
                      ? 'bg-white text-sky-700 shadow-xs dark:bg-slate-800 dark:text-sky-300 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="p-4 space-y-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Assunto da publicação no Feed da TI..."
              className="w-full border-b border-slate-100 dark:border-slate-800 pb-2 text-sm font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-sky-600 focus:outline-none bg-transparent dark:text-slate-100"
              required
            />
            <textarea
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Compartilhe atualizações de incidentes, janelas de manutenção ou alinhamentos com as equipes..."
              className="w-full resize-none text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none bg-transparent dark:text-slate-200"
              required
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <select
                  aria-label="Vincular chamado"
                  value={linkedTicketId}
                  onChange={(e) => setLinkedTicketId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 focus:border-sky-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="">Sem chamado vinculado</option>
                  {state.tickets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} · {t.title.slice(0, 38)}
                    </option>
                  ))}
                </select>

                <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600"
                  />
                  Fixar no topo
                </label>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 transition-colors whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Publicar no Feed
              </button>
            </div>
          </div>
        </form>

        {/* Lista de Postagens do Feed */}
        <div className="space-y-4">
          {sortedPosts.map((post) => {
            const author = state.users.find((u) => u.id === post.authorId);
            const likedByMe = post.likes.includes(activeUser.id);
            const linkedTicket = state.tickets.find(
              (t) => t.id === post.linkedTicketId
            );
            const linkedChange = state.changes.find(
              (c) => c.id === post.linkedChangeId
            );

            return (
              <article
                key={post.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar user={author} size="md" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {author?.name ?? 'Operação TI'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span
                          className={`font-medium ${
                            post.type === 'incident_alert'
                              ? 'text-red-600 dark:text-red-400'
                              : post.type === 'announcement'
                                ? 'text-sky-700 dark:text-sky-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {getTypeLabel(post.type)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {author?.jobTitle} · {formatDateTimeBr(post.createdAt)}
                      </div>
                    </div>
                  </div>

                  {post.pinned && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                      <Pin className="w-3.5 h-3.5" />
                      Fixado
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {post.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {post.content}
                  </p>
                </div>

                {(linkedTicket || linkedChange) && (
                  <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3.5 py-2.5 text-xs">
                    {linkedTicket && (
                      <button
                        type="button"
                        onClick={() => onSelectTicket(linkedTicket.id)}
                        className="inline-flex items-center gap-1.5 font-medium text-sky-700 hover:underline dark:text-sky-400"
                      >
                        <span className="font-mono font-semibold">
                          {linkedTicket.code}
                        </span>
                        <span>· {linkedTicket.title}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {linkedChange && (
                      <button
                        type="button"
                        onClick={() => onNavigateModule('changes')}
                        className="inline-flex items-center gap-1.5 font-medium text-slate-700 hover:underline dark:text-slate-300"
                      >
                        <span className="font-mono font-semibold">
                          {linkedChange.code}
                        </span>
                        <span>· Ver plano no CAB</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => toggleFeedLike(post.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                      likedByMe
                        ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                        : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Curtir</span>
                    <span className="font-mono tabular-nums">
                      ({post.likes.length})
                    </span>
                  </button>

                  <span className="text-[11px] text-slate-400">
                    Visível para toda a operação
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Coluna Lateral Bitrix24: Meu Turno + Minhas Tarefas & Chamados */}
      <aside className="lg:col-span-4 space-y-5">
        {/* Widget Ponto / Jornada de Trabalho Bitrix24 */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Minha Jornada de Trabalho
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {state.shiftStartedAt
                  ? `Turno iniciado às ${formatShortDateBr(state.shiftStartedAt).split(' ')[1] ?? 'hoje'}`
                  : 'Turno pausado'}
              </p>
            </div>
            <Clock className="w-4 h-4 text-sky-600" />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 px-4 py-3">
            <span className="font-mono text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {formatSecondsClock(shiftTotalSeconds)}
            </span>
            <button
              type="button"
              onClick={toggleShift}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                state.shiftStartedAt
                  ? 'bg-amber-500 text-white hover:bg-amber-600'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {state.shiftStartedAt ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pausar Turno
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Iniciar Turno
                </>
              )}
            </button>
          </div>
        </div>

        {/* Minhas Filas Abertas */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Meus Chamados Ativos ({myOpenTickets.length})
            </h3>
            <button
              type="button"
              onClick={() => onNavigateModule('tickets')}
              className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              Abrir Kanban
            </button>
          </div>

          {myOpenTickets.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
              Você não possui chamados abertos atribuídos no momento.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {myOpenTickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTicket(t.id)}
                  className="w-full text-left py-2.5 first:pt-0 last:pb-0 hover:opacity-80 transition-opacity"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-slate-500 dark:text-slate-400">
                      {t.code}
                    </span>
                    <PriorityText priority={t.priority} />
                  </div>
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                    {t.title}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Checklists Pendentes (Estilo Bitrix24 Minhas Tarefas) */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Checklist Operacional ({pendingChecklists.length})
            </h3>
            <CheckSquare className="w-4 h-4 text-slate-400" />
          </div>

          {pendingChecklists.length === 0 ? (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Todas as etapas de checklist dos chamados abertos foram concluídas.
            </div>
          ) : (
            <div className="space-y-2">
              {pendingChecklists.slice(0, 5).map((item) => (
                <div
                  key={item.taskId}
                  className="flex items-start gap-2.5 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={() =>
                      toggleTicketTask(item.ticketId, item.taskId)
                    }
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-sky-600 focus:ring-sky-600 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-slate-800 dark:text-slate-200 leading-snug">
                      {item.taskTitle}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectTicket(item.ticketId)}
                      className="font-mono text-[11px] text-sky-600 hover:underline dark:text-sky-400"
                    >
                      {item.ticketCode}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Aprovações CAB pendentes */}
        {pendingCabChanges.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Aprovações Pendentes no CAB ({pendingCabChanges.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {pendingCabChanges.map((chg) => (
                <button
                  key={chg.id}
                  type="button"
                  onClick={() => onNavigateModule('changes')}
                  className="w-full text-left py-2.5 first:pt-0 last:pb-0 hover:opacity-80 text-xs transition-opacity"
                >
                  <div className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                    {chg.code}
                  </div>
                  <div className="text-slate-800 dark:text-slate-200 truncate mt-0.5">
                    {chg.title}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
