import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Bot,
  CheckSquare,
  Eye,
  GitBranch,
  History,
  Lock,
  Mail,
  MessageSquare,
  Pause,
  Play,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  UserCheck,
  X,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import { MicrosoftAlertModal } from './MicrosoftAlertModal';
import type {
  ImpactLevel,
  TicketStatus,
  UrgencyLevel,
} from '../types/itsm';
import {
  evaluateTicketSla,
  formatDateTimeBr,
  formatSecondsClock,
  IMPACT_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
  URGENCY_LABELS,
} from '../utils/itil';
import { PriorityText, SlaInlineIndicator, StatusText } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';

interface TicketDetailPanelProps {
  ticketId: string;
  onClose: () => void;
  onSelectTicket: (id: string) => void;
}

interface CopilotAnalysisResult {
  provider: 'gemini' | 'deterministic_itil';
  modelUsed: string;
  executiveSummary: string;
  suggestedNextSteps: string[];
  recommendedArticles: Array<{
    id: string;
    code: string;
    title: string;
    reason: string;
  }>;
  possibleDuplicateTickets: Array<{
    id: string;
    code: string;
    title: string;
    status: string;
  }>;
  capaDraft: {
    rootCauseSummary: string;
    correctiveActionTitle: string;
    preventiveActionTitle: string;
  };
}

export function TicketDetailPanel({
  ticketId,
  onClose,
  onSelectTicket,
}: TicketDetailPanelProps) {
  const {
    state,
    activeUser,
    nowMs,
    geminiConfigured,
    onlineViewersByTicket,
    sendTicketPresence,
    updateTicket,
    addTicketComment,
    addTicketTask,
    toggleTicketTask,
    promoteTicketToProblem,
    toggleTicketTimer,
    createGovernanceProcess,
    submitTicketCsat,
  } = useItsm();

  const [activeTab, setActiveTab] = useState<'timeline' | 'tasks' | 'audit'>(
    'timeline'
  );
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showMacroPicker, setShowMacroPicker] = useState(false);
  const [showKbPicker, setShowKbPicker] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const [copilotMode, setCopilotMode] = useState<'auto' | 'deterministic'>('auto');
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotError, setCopilotError] = useState<string | null>(null);
  const [copilotData, setCopilotData] = useState<CopilotAnalysisResult | null>(null);
  const [capaCreatedMessage, setCapaCreatedMessage] = useState<string | null>(null);

  const [csatRating, setCsatRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [csatComment, setCsatComment] = useState('');

  useEffect(() => {
    sendTicketPresence(ticketId);
    setCopilotData(null);
    setCopilotError(null);
    setCapaCreatedMessage(null);
    return () => {
      sendTicketPresence(null);
    };
  }, [ticketId, sendTicketPresence]);

  const ticket = state.tickets.find((t) => t.id === ticketId);

  const requester = useMemo(
    () => state.users.find((u) => u.id === ticket?.requesterId),
    [state.users, ticket?.requesterId]
  );

  const requesterOtherTickets = useMemo(() => {
    if (!ticket) return [];
    return state.tickets.filter(
      (t) => t.requesterId === ticket.requesterId && t.id !== ticket.id
    );
  }, [state.tickets, ticket]);

  const linkedProblem = useMemo(
    () => state.problems.find((p) => p.id === ticket?.relatedProblemId),
    [state.problems, ticket?.relatedProblemId]
  );

  const linkedChange = useMemo(
    () => state.changes.find((c) => c.id === ticket?.relatedChangeId),
    [state.changes, ticket?.relatedChangeId]
  );

  const ticketClient = useMemo(
    () => state.clients.find((c) => c.id === ticket?.clientId),
    [state.clients, ticket?.clientId]
  );

  const ticketContract = useMemo(
    () => state.contracts.find((c) => c.id === ticket?.contractId),
    [state.contracts, ticket?.contractId]
  );

  if (!ticket) return null;

  const slaResponse = evaluateTicketSla(
    ticket.createdAt,
    ticket.slaResponseDueAt,
    ticket.firstRespondedAt,
    nowMs,
    {
      slaPausedAt: ticket.slaPausedAt,
      slaPausedSeconds: ticket.slaPausedSeconds,
      isPaused: ticket.status === 'waiting_user',
    }
  );
  const slaResolution = evaluateTicketSla(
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

  const activeViewers = onlineViewersByTicket[ticket.id] ?? [];

  const handleRunCopilot = async () => {
    setCopilotLoading(true);
    setCopilotError(null);
    try {
      const resp = await fetch('/api/ai/ticket-copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticketId: ticket.id,
          mode: copilotMode,
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        analysis?: CopilotAnalysisResult;
      };
      if (!resp.ok || !json.analysis) {
        throw new Error(json.error || 'Falha ao executar Copiloto.');
      }
      setCopilotData(json.analysis);
    } catch (err) {
      setCopilotError(
        err instanceof Error ? err.message : 'Erro ao consultar Copiloto.'
      );
    } finally {
      setCopilotLoading(false);
    }
  };

  const handleCreateCapaFromCopilot = () => {
    if (!copilotData) return;
    const dueDate = new Date(Date.now() + 14 * 86_400_000).toISOString();
    const created = createGovernanceProcess({
      flowType: 'capa',
      title: `CAPA · ${ticket.code} · ${ticket.title}`,
      description: copilotData.executiveSummary,
      riskLevel: ticket.priority === 'P1' ? 'critical' : 'high',
      clientId: ticket.clientId,
      ownerGroupId: ticket.groupId,
      assigneeId: ticket.assigneeId ?? activeUser.id,
      linkedTicketId: ticket.id,
      affectedAssetIds: ticket.assetId ? [ticket.assetId] : [],
      justification: `CAPA gerado via Copiloto Técnico a partir do chamado ${ticket.code}.`,
      capaOriginType: ticket.priority === 'P1' ? 'incident_p1' : 'problem',
      capaOriginReference: ticket.code,
      capaRootCauseSummary: copilotData.capaDraft.rootCauseSummary,
      capaDueDate: dueDate,
      capaActionItems: [
        {
          title: copilotData.capaDraft.correctiveActionTitle,
          ownerId: activeUser.id,
          ownerName: activeUser.name,
          dueDate: new Date(Date.now() + 5 * 86_400_000).toISOString(),
          actionType: 'corrective',
        },
        {
          title: copilotData.capaDraft.preventiveActionTitle,
          ownerId: activeUser.id,
          ownerName: activeUser.name,
          dueDate,
          actionType: 'preventive',
        },
      ],
    });
    setCapaCreatedMessage(
      `Plano CAPA ${created.code} aberto em Processos & Governança.`
    );
  };

  const agents = state.users.filter((u) => u.role !== 'requester');

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    addTicketComment(ticket.id, replyText, isInternalNote);
    setReplyText('');
  };

  const handleApplyMacro = (macroId: string) => {
    const macro = state.macros.find((m) => m.id === macroId);
    if (!macro) return;
    setReplyText(macro.body);
    setIsInternalNote(Boolean(macro.isInternal));
    if (macro.setStatus) {
      updateTicket(
        ticket.id,
        { status: macro.setStatus },
        `Macro aplicada: ${macro.title}`
      );
    }
    setShowMacroPicker(false);
  };

  const handleInsertKb = (articleId: string) => {
    const art = state.articles.find((a) => a.id === articleId);
    if (!art) return;
    setReplyText((prev) =>
      prev
        ? `${prev}\n\nReferência da Base de Conhecimento (${art.code} — ${art.title}):\n${art.content}`
        : `Olá! Segue o procedimento recomendado conforme nossa Base de Conhecimento (${art.code} — ${art.title}):\n\n${art.content}`
    );
    setShowKbPicker(false);
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    addTicketTask(ticket.id, newTaskTitle);
    setNewTaskTitle('');
  };

  const completedTasks = ticket.tasks.filter((t) => t.done).length;

  const trackedSeconds =
    ticket.timeSpentSeconds +
    (ticket.activeTimerStartedAt
      ? Math.max(
          0,
          Math.floor(
            (nowMs - new Date(ticket.activeTimerStartedAt).getTime()) / 1000
          )
        )
      : 0);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-40 flex justify-end bg-slate-950/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes do chamado ${ticket.code}`}
    >
      <motion.div
        initial={{ x: 48, opacity: 0.9 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 48, opacity: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="flex h-full w-full max-w-5xl flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        {/* Cabeçalho do Slider Bitrix24 */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {ticket.code}
              </span>
              {ticketClient && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-sky-700 dark:text-sky-400">
                    {ticketClient.name}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{TICKET_TYPE_LABELS[ticket.type]}</span>
              <span aria-hidden="true">·</span>
              <span>Canal {ticket.channel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Aberto em {formatDateTimeBr(ticket.createdAt)}
              </span>
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {ticket.title}
            </h2>
            {activeViewers.length > 0 && (
              <div className="mt-1 flex items-center gap-2 text-[11px] text-cyan-700 dark:text-cyan-400">
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Visualizando agora:{' '}
                  {activeViewers.map((v) => v.userName).join(' · ')}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Cronômetro de Atendimento estilo Bitrix24 */}
            <button
              type="button"
              onClick={() => toggleTicketTimer(ticket.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold font-mono tabular-nums transition-colors whitespace-nowrap ${
                ticket.activeTimerStartedAt
                  ? 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {ticket.activeTimerStartedAt ? (
                <Pause className="w-3.5 h-3.5 text-sky-600" />
              ) : (
                <Play className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>{formatSecondsClock(trackedSeconds)}</span>
            </button>
            {ticket.assigneeId !== activeUser.id && (
              <button
                type="button"
                onClick={() =>
                  updateTicket(
                    ticket.id,
                    {
                      assigneeId: activeUser.id,
                      status:
                        ticket.status === 'new' ? 'in_progress' : ticket.status,
                    },
                    'Chamado assumido pelo analista'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5" />
                Assumir
              </button>
            )}

            <button
              type="button"
              onClick={() => setEmailModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5 text-sky-600" />
              Enviar Alerta
            </button>

            {ticket.type === 'incident' && !ticket.relatedProblemId && (
              <button
                type="button"
                onClick={() => promoteTicketToProblem(ticket.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
              >
                <GitBranch className="w-3.5 h-3.5" />
                Abrir Problema
              </button>
            )}

            {ticket.status !== 'resolved' && ticket.status !== 'closed' && (
              <button
                type="button"
                onClick={() =>
                  updateTicket(
                    ticket.id,
                    { status: 'resolved' },
                    'Chamado marcado como resolvido'
                  )
                }
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
              >
                Resolver Chamado
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Corpo em 2 colunas: Workspace Principal + Painel 360 Lateral */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Coluna Esquerda / Central */}
          <div className="lg:col-span-8 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            {/* Descrição Original */}
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Descrição do Chamado
              </div>
              <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
                {ticket.description}
              </p>

              {(linkedProblem || linkedChange) && (
                <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 text-xs">
                  {linkedProblem && (
                    <div className="text-slate-600 dark:text-slate-300">
                      Problema Vinculado:{' '}
                      <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                        {linkedProblem.code}
                      </span>{' '}
                      · {linkedProblem.title}
                    </div>
                  )}
                  {linkedChange && (
                    <div className="text-slate-600 dark:text-slate-300">
                      Mudança (RFC):{' '}
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {linkedChange.code}
                      </span>{' '}
                      · {linkedChange.title}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Navegação de Abas */}
            <div className="flex items-center gap-6 px-6 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">
              <button
                type="button"
                onClick={() => setActiveTab('timeline')}
                className={`py-3 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'timeline'
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Atendimento ({ticket.comments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tasks')}
                className={`py-3 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'tasks'
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                Checklist ({completedTasks}/{ticket.tasks.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`py-3 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === 'audit'
                    ? 'border-blue-600 text-blue-600 dark:text-blue-400 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Auditoria ({ticket.history.length})
              </button>
            </div>

            {/* Conteúdo da Aba */}
            <div className="flex-1 p-6 space-y-5">
              {activeTab === 'timeline' && (
                <>
                  {/* Composer com Macros e KB */}
                  <form
                    onSubmit={handleSendComment}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 overflow-hidden"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-3.5 py-2 bg-slate-50 dark:bg-slate-900/60">
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                        <button
                          type="button"
                          onClick={() => setIsInternalNote(false)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                            !isInternalNote
                              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Resposta Pública
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsInternalNote(true)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                            isInternalNote
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Lock className="w-3 h-3" />
                          Nota Interna
                        </button>
                      </div>

                      <div className="flex items-center gap-2 relative">
                        <button
                          type="button"
                          onClick={() => {
                            setShowMacroPicker((v) => !v);
                            setShowKbPicker(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                          Macros
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowKbPicker((v) => !v);
                            setShowMacroPicker(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                          Inserir Artigo KB
                        </button>

                        {showMacroPicker && (
                          <div className="absolute right-0 top-9 z-20 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                            <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              Aplicar Macro de Atendimento
                            </div>
                            <div className="mt-1 space-y-1">
                              {state.macros.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => handleApplyMacro(m.id)}
                                  className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                                    {m.title}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {m.category} · {m.isInternal ? 'Nota interna' : 'Pública'}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {showKbPicker && (
                          <div className="absolute right-0 top-9 z-20 w-80 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                            <div className="px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              Anexar Procedimento da Base de Conhecimento
                            </div>
                            <div className="mt-1 space-y-1">
                              {state.articles.map((art) => (
                                <button
                                  key={art.id}
                                  type="button"
                                  onClick={() => handleInsertKb(art.id)}
                                  className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                                >
                                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                                    {art.code} · {art.title}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {art.category}
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={3}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder={
                        isInternalNote
                          ? 'Escreva uma anotação técnica restrita à equipe de TI...'
                          : 'Escreva uma resposta clara para o solicitante...'
                      }
                      className="w-full bg-transparent px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
                    />

                    <div className="flex items-center justify-between border-t border-slate-100 dark:border-slate-800 px-3.5 py-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isInternalNote
                          ? 'Visível apenas para analistas'
                          : 'Enviada ao portal e e-mail do solicitante'}
                      </span>
                      <button
                        type="submit"
                        disabled={!replyText.trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {isInternalNote ? 'Salvar Nota' : 'Enviar Resposta'}
                      </button>
                    </div>
                  </form>

                  {/* Lista de Comentários */}
                  <div className="space-y-4">
                    {ticket.comments.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        Nenhuma interação registrada neste chamado ainda. Use o campo acima ou aplique uma Macro para responder.
                      </div>
                    ) : (
                      [...ticket.comments].reverse().map((comment) => {
                        const author = state.users.find(
                          (u) => u.id === comment.authorId
                        );
                        return (
                          <div
                            key={comment.id}
                            className={`rounded-xl border p-4 ${
                              comment.isInternal
                                ? 'border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20'
                                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar
                                  user={author}
                                  nameFallback={comment.authorName}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 text-xs">
                                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                      {comment.authorName}
                                    </span>
                                    <span className="text-slate-400">·</span>
                                    <span className="text-slate-500 dark:text-slate-400 truncate">
                                      {comment.authorRole}
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                                {comment.isInternal && (
                                  <span className="mr-2 font-semibold text-amber-700 dark:text-amber-400">
                                    Nota Interna ·
                                  </span>
                                )}
                                {formatDateTimeBr(comment.createdAt)}
                              </div>
                            </div>
                            <p className="mt-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
                              {comment.content}
                            </p>
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}

              {activeTab === 'tasks' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddTask} className="flex gap-2">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Adicionar etapa operacional ao checklist..."
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar
                    </button>
                  </form>

                  {ticket.tasks.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                      Nenhuma subtarefa operacional criada para este chamado.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                      {ticket.tasks.map((tsk) => (
                        <label
                          key={tsk.id}
                          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={tsk.done}
                              onChange={() => toggleTicketTask(ticket.id, tsk.id)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                            />
                            <span
                              className={`text-sm ${
                                tsk.done
                                  ? 'line-through text-slate-400 dark:text-slate-500'
                                  : 'text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {tsk.title}
                            </span>
                          </div>
                          {tsk.assigneeName && (
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {tsk.assigneeName.split(' ')[0]}
                            </span>
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'audit' && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                  {[...ticket.history].reverse().map((ev) => (
                    <div key={ev.id} className="px-4 py-3 flex items-start justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {ev.action}
                        </div>
                        {ev.detail && (
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {ev.detail}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-400 mt-1">
                          Por {ev.actorName}
                        </div>
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-400 whitespace-nowrap">
                        {formatDateTimeBr(ev.timestamp)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Coluna Direita: Propriedades ITIL + SLA + Contexto 360° */}
          <aside className="lg:col-span-4 p-6 space-y-6 bg-slate-50/40 dark:bg-slate-950/30">
            {/* Tempo Trabalhado (Bitrix24 Time Tracking) */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Timer className="w-3.5 h-3.5" />
                  Tempo Apontado no Chamado
                </div>
                <div className="mt-0.5 text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatSecondsClock(trackedSeconds)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => toggleTicketTimer(ticket.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  ticket.activeTimerStartedAt
                    ? 'bg-amber-500 text-white hover:bg-amber-600'
                    : 'bg-sky-600 text-white hover:bg-sky-700'
                }`}
              >
                {ticket.activeTimerStartedAt ? 'Pausar' : 'Iniciar'}
              </button>
            </div>

            {/* Empresa Cliente & Contrato (MSP) */}
            {ticketClient && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Empresa Cliente</span>
                  <span className="font-mono">{ticketClient.code}</span>
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {ticketClient.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {ticketContract
                    ? `${ticketContract.code} · ${ticketContract.serviceTier}`
                    : ticketClient.serviceTier}
                </div>
              </div>
            )}

            {/* Controle de SLA */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Acordo de Nível de Serviço (SLA)
              </h3>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <span>1ª Resposta</span>
                    <SlaInlineIndicator sla={slaResponse} />
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${
                        slaResponse.state === 'breached'
                          ? 'bg-red-600'
                          : slaResponse.state === 'at_risk'
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{ width: `${slaResponse.percentElapsed}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    <span>Resolução Final</span>
                    <SlaInlineIndicator sla={slaResolution} />
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full ${
                        slaResolution.state === 'breached'
                          ? 'bg-red-600'
                          : slaResolution.state === 'at_risk'
                            ? 'bg-amber-500'
                            : 'bg-blue-600'
                      }`}
                    style={{ width: `${slaResolution.percentElapsed}%` }}
                    />
                  </div>
                </div>

                {slaResolution.pausedMinutes > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center justify-between">
                    <span>Tempo acumulado em pausa</span>
                    <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                      {slaResolution.pausedMinutes} min
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Copiloto Técnico AIOps / KEDB */}
            <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Bot className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  Copiloto AIOps & KEDB
                </h3>
                <select
                  value={copilotMode}
                  onChange={(e) =>
                    setCopilotMode(e.target.value as 'auto' | 'deterministic')
                  }
                  aria-label="Modo de análise do Copiloto"
                  className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-300"
                >
                  <option value="auto">
                    {geminiConfigured ? 'Gemini 4 + KEDB' : 'Auto (Motor ITIL)'}
                  </option>
                  <option value="deterministic">Motor ITIL Local</option>
                </select>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
                <button
                  type="button"
                  disabled={copilotLoading}
                  onClick={handleRunCopilot}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-cyan-600 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-cyan-700 disabled:opacity-50 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {copilotLoading
                    ? 'Analisando contexto e KEDB...'
                    : 'Gerar Diagnóstico & Sugestão RCA'}
                </button>

                {copilotError && (
                  <div className="rounded border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-2 text-[11px] text-rose-700 dark:text-rose-300">
                    {copilotError}
                  </div>
                )}

                {copilotData && (
                  <div className="space-y-3 text-xs">
                    <div className="text-[10px] font-mono text-slate-400">
                      Motor: {copilotData.modelUsed}
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {copilotData.executiveSummary}
                    </p>

                    <div className="space-y-1">
                      <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Próximos Passos Recomendados
                      </div>
                      <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400 list-disc pl-4">
                        {copilotData.suggestedNextSteps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    </div>

                    {copilotData.recommendedArticles.length > 0 && (
                      <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          Base de Conhecimento Relacionada
                        </div>
                        {copilotData.recommendedArticles.map((art) => (
                          <button
                            key={art.id}
                            type="button"
                            onClick={() => handleInsertKb(art.id)}
                            className="w-full text-left rounded border border-slate-100 dark:border-slate-800 px-2 py-1.5 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <div className="font-medium text-sky-700 dark:text-cyan-400 truncate">
                              {art.code} · {art.title}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Clique para inserir na resposta · {art.reason}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {copilotData.possibleDuplicateTickets.length > 0 && (
                      <div className="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          Possíveis Incidentes Relacionados
                        </div>
                        {copilotData.possibleDuplicateTickets.map((dup) => (
                          <button
                            key={dup.id}
                            type="button"
                            onClick={() => onSelectTicket(dup.id)}
                            className="w-full text-left text-[11px] text-slate-600 dark:text-slate-300 hover:text-sky-600 truncate block"
                          >
                            <span className="font-mono">{dup.code}</span> · {dup.title}
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleCreateCapaFromCopilot}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Criar CAPA em Governança
                    </button>

                    {capaCreatedMessage && (
                      <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        {capaCreatedMessage}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Pesquisa de Satisfação CSAT */}
            {(ticket.status === 'resolved' || ticket.status === 'closed') && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Pesquisa de Satisfação (CSAT)
                </h3>
                {ticket.csat ? (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 text-xs space-y-1">
                    <div className="font-semibold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                      Nota {ticket.csat.rating}/5 ★
                    </div>
                    {ticket.csat.comment && (
                      <p className="text-slate-600 dark:text-slate-300">
                        “{ticket.csat.comment}”
                      </p>
                    )}
                    <div className="text-[10px] text-slate-400">
                      Por {ticket.csat.respondentName}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                    <div className="flex items-center gap-1">
                      {([1, 2, 3, 4, 5] as const).map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setCsatRating(star)}
                          className="p-0.5"
                          aria-label={`Avaliar com ${star} estrelas`}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              star <= csatRating
                                ? 'fill-amber-400 text-amber-500'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={csatComment}
                      onChange={(e) => setCsatComment(e.target.value)}
                      placeholder="Feedback do atendimento..."
                      className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => submitTicketCsat(ticket.id, csatRating, csatComment)}
                      className="w-full rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                    >
                      Registrar CSAT
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Classificação e Atribuição */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Classificação & Fluxo ITIL
                </h3>
                <PriorityText priority={ticket.priority} />
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Estágio Atual
                  </label>
                  <select
                    value={ticket.status}
                    onChange={(e) =>
                      updateTicket(ticket.id, {
                        status: e.target.value as TicketStatus,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {(Object.keys(TICKET_STATUS_LABELS) as TicketStatus[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {TICKET_STATUS_LABELS[st]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Grupo Solucionador
                  </label>
                  <select
                    value={ticket.groupId}
                    onChange={(e) =>
                      updateTicket(ticket.id, { groupId: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {state.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Analista Responsável
                  </label>
                  <select
                    value={ticket.assigneeId ?? ''}
                    onChange={(e) =>
                      updateTicket(ticket.id, {
                        assigneeId: e.target.value || null,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Não atribuído</option>
                    {agents.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Impacto
                    </label>
                    <select
                      value={ticket.impact}
                      onChange={(e) =>
                        updateTicket(ticket.id, {
                          impact: e.target.value as ImpactLevel,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {(Object.keys(IMPACT_LABELS) as ImpactLevel[]).map(
                        (lvl) => (
                          <option key={lvl} value={lvl}>
                            {IMPACT_LABELS[lvl]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                      Urgência
                    </label>
                    <select
                      value={ticket.urgency}
                      onChange={(e) =>
                        updateTicket(ticket.id, {
                          urgency: e.target.value as UrgencyLevel,
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {(Object.keys(URGENCY_LABELS) as UrgencyLevel[]).map(
                        (urg) => (
                          <option key={urg} value={urg}>
                            {URGENCY_LABELS[urg]}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Item de Configuração (CMDB)
                  </label>
                  <select
                    value={ticket.assetId ?? ''}
                    onChange={(e) =>
                      updateTicket(ticket.id, {
                        assetId: e.target.value || null,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Sem ativo associado</option>
                    {state.assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.tag} · {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Visão 360° do Solicitante (Salesforce Service Cloud) */}
            {requester && (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Perfil 360° do Solicitante
                </h3>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3">
                  <div className="flex items-center gap-3">
                    <UserAvatar user={requester} size="md" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {requester.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {requester.jobTitle} · {requester.department}
                      </div>
                      {requester.vip && (
                        <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                          Atendimento Prioritário VIP
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {requester.email}
                  </div>

                  {requesterOtherTickets.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Outros chamados do solicitante ({requesterOtherTickets.length})
                      </div>
                      {requesterOtherTickets.slice(0, 3).map((other) => (
                        <button
                          key={other.id}
                          type="button"
                          onClick={() => onSelectTicket(other.id)}
                          className="w-full text-left flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px]"
                        >
                          <span className="truncate text-slate-700 dark:text-slate-300">
                            <span className="font-mono text-slate-500 mr-1.5">
                              {other.code}
                            </span>
                            {other.title}
                          </span>
                          <StatusText status={other.status} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      </motion.div>

      <MicrosoftAlertModal
        open={emailModalOpen}
        ticket={ticket}
        onClose={() => setEmailModalOpen(false)}
      />
    </motion.div>
  );
}
