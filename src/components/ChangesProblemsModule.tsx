import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  GitPullRequest,
  Plus,
  ShieldCheck,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { ChangeType } from '../types/itsm';
import {
  CHANGE_STAGE_LABELS,
  CHANGE_TYPE_LABELS,
  formatDateTimeBr,
} from '../utils/itil';

interface ChangesProblemsModuleProps {
  onSelectTicket: (ticketId: string) => void;
  onOpenGovernance?: () => void;
}

export function ChangesProblemsModule({
  onSelectTicket,
  onOpenGovernance,
}: ChangesProblemsModuleProps) {
  const {
    state,
    activeUser,
    createChange,
    voteCabChange,
    advanceChangeStage,
    updateProblem,
  } = useItsm();
  const [subTab, setSubTab] = useState<'changes' | 'problems'>('changes');
  const [showNewChangeModal, setShowNewChangeModal] = useState(false);

  // Form nova RFC
  const [title, setTitle] = useState('');
  const [type, setType] = useState<ChangeType>('normal');
  const [riskLevel, setRiskLevel] = useState<'low' | 'medium' | 'high'>('medium');
  const [justification, setJustification] = useState('');
  const [implementationPlan, setImplementationPlan] = useState('');
  const [rollbackPlan, setRollbackPlan] = useState('');
  const [affectedAssetId, setAffectedAssetId] = useState(
    state.assets[0]?.id ?? ''
  );

  const handleCreateChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const start = new Date(Date.now() + 24 * 3600_000).toISOString();
    const end = new Date(Date.now() + 26 * 3600_000).toISOString();
    createChange({
      title: title.trim(),
      type,
      riskLevel,
      affectedAssetIds: affectedAssetId ? [affectedAssetId] : [],
      requesterId: activeUser.id,
      assigneeId: activeUser.id,
      windowStart: start,
      windowEnd: end,
      justification: justification.trim() || 'Evolução planejada de infraestrutura.',
      implementationPlan:
        implementationPlan.trim() || '1. Backup prévio\n2. Aplicação\n3. Validação',
      rollbackPlan:
        rollbackPlan.trim() || 'Restaurar snapshot imediatamente antes da janela.',
    });
    setTitle('');
    setJustification('');
    setImplementationPlan('');
    setRollbackPlan('');
    setShowNewChangeModal(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('changes')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'changes'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Gestão de Mudanças · CAB ({state.changes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('problems')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'problems'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Problemas & Causa Raiz ({state.problems.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenGovernance && (
            <button
              type="button"
              onClick={onOpenGovernance}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Alçada & Trilha de Auditoria
            </button>
          )}

          {subTab === 'changes' && (
            <button
              type="button"
              onClick={() => setShowNewChangeModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova Requisição de Mudança (RFC)
            </button>
          )}
        </div>
      </div>

      {subTab === 'changes' ? (
        <div className="space-y-4">
          {state.changes.map((chg) => {
            const linkedAssets = state.assets.filter((a) =>
              chg.affectedAssetIds.includes(a.id)
            );
            const riskLabel =
              chg.riskLevel === 'high'
                ? 'Risco Alto'
                : chg.riskLevel === 'medium'
                  ? 'Risco Médio'
                  : 'Risco Baixo';

            return (
              <div
                key={chg.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {chg.code}
                      </span>
                      <span>·</span>
                      <span>{CHANGE_TYPE_LABELS[chg.type]}</span>
                      <span>·</span>
                      <span
                        className={
                          chg.riskLevel === 'high'
                            ? 'font-semibold text-red-600 dark:text-red-400'
                            : chg.riskLevel === 'medium'
                              ? 'font-medium text-amber-600 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {riskLabel}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">
                        Janela: {formatDateTimeBr(chg.windowStart)} até{' '}
                        {formatDateTimeBr(chg.windowEnd)}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {chg.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <GitPullRequest className="w-4 h-4 text-blue-600" />
                      {CHANGE_STAGE_LABELS[chg.stage]}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Justificativa de Negócio
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {chg.justification}
                    </p>
                    {linkedAssets.length > 0 && (
                      <div className="mt-3 text-[11px] text-slate-500">
                        Ativos afetados:{' '}
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {linkedAssets.map((a) => a.tag).join(', ')}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Plano de Implementação
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">
                      {chg.implementationPlan}
                    </p>
                  </div>

                  <div>
                    <div className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Plano de Rollback (Contingência)
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 whitespace-pre-line leading-relaxed">
                      {chg.rollbackPlan}
                    </p>
                  </div>
                </div>

                {/* Votação CAB */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <ShieldCheck className="w-4 h-4 text-slate-400" />
                      Aprovações CAB:
                    </span>
                    {chg.cabApprovals.map((app) => (
                      <div
                        key={app.memberId}
                        className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300"
                      >
                        {app.decision === 'approved' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        ) : app.decision === 'rejected' ? (
                          <XCircle className="w-3.5 h-3.5 text-red-600" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                        )}
                        <span>{app.memberName.split(' ')[0]}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {chg.stage === 'cab_review' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            voteCabChange(
                              chg.id,
                              'approved',
                              'Aprovado via painel CAB'
                            )
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Aprovar Mudança
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            voteCabChange(
                              chg.id,
                              'rejected',
                              'Rejeitado para revisão de risco'
                            )
                          }
                          className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-400"
                        >
                          Rejeitar
                        </button>
                      </>
                    )}

                    {chg.stage === 'approved' && (
                      <button
                        type="button"
                        onClick={() => advanceChangeStage(chg.id, 'scheduled')}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Agendar Janela
                      </button>
                    )}

                    {chg.stage === 'scheduled' && (
                      <button
                        type="button"
                        onClick={() => advanceChangeStage(chg.id, 'implemented')}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                      >
                        Confirmar Implementação
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Problemas e Causa Raiz (KEDB) */
        <div className="space-y-4">
          {state.problems.map((prb) => {
            const linkedAsset = state.assets.find(
              (a) => a.id === prb.affectedAssetId
            );
            const linkedTickets = state.tickets.filter((t) =>
              prb.linkedTicketIds.includes(t.id)
            );

            return (
              <div
                key={prb.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {prb.code}
                      </span>
                      {linkedAsset && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{linkedAsset.tag}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>{linkedTickets.length} incidente(s) vinculados</span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                      {prb.title}
                    </h3>
                  </div>

                  <select
                    aria-label="Status do problema"
                    value={prb.status}
                    onChange={(e) =>
                      updateProblem(prb.id, {
                        status: e.target.value as typeof prb.status,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="investigating">Em Investigação</option>
                    <option value="root_cause_identified">
                      Causa Raiz Identificada
                    </option>
                    <option value="known_error">Erro Conhecido (KEDB)</option>
                    <option value="resolved">Problema Resolvido</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                      <Wrench className="w-3.5 h-3.5 text-slate-400" />
                      Análise de Causa Raiz (RCA)
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {prb.rootCause}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Solução de Contorno (Workaround)
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      {prb.workaround}
                    </p>
                  </div>
                </div>

                {linkedTickets.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500">Chamados relacionados:</span>
                    {linkedTickets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTicket(t.id)}
                        className="font-mono font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {t.code}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Nova RFC */}
      {showNewChangeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Submeter Requisição de Mudança (RFC)
              </h3>
              <button
                type="button"
                onClick={() => setShowNewChangeModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateChange} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Título da Mudança
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Ampliação de memória no Cluster Kubernetes de Produção"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tipo de Fluxo
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ChangeType)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="standard">Padrão (Pré-aprovada)</option>
                    <option value="normal">Normal (CAB)</option>
                    <option value="emergency">Emergencial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nível de Risco
                  </label>
                  <select
                    value={riskLevel}
                    onChange={(e) =>
                      setRiskLevel(e.target.value as 'low' | 'medium' | 'high')
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="low">Baixo</option>
                    <option value="medium">Médio</option>
                    <option value="high">Alto</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Ativo Impactado
                  </label>
                  <select
                    value={affectedAssetId}
                    onChange={(e) => setAffectedAssetId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {state.assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.tag}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Justificativa
                </label>
                <textarea
                  rows={2}
                  required
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Plano de Execução
                  </label>
                  <textarea
                    rows={3}
                    value={implementationPlan}
                    onChange={(e) => setImplementationPlan(e.target.value)}
                    placeholder="Passos da janela técnica..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Plano de Rollback
                  </label>
                  <textarea
                    rows={3}
                    value={rollbackPlan}
                    onChange={(e) => setRollbackPlan(e.target.value)}
                    placeholder="Como reverter em caso de falha..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewChangeModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Submeter ao CAB
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
