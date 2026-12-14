import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type {
  ImpactLevel,
  TicketChannel,
  TicketType,
  UrgencyLevel,
} from '../types/itsm';
import {
  calculateItilPriority,
  formatDurationMs,
  IMPACT_LABELS,
  TICKET_TYPE_LABELS,
  URGENCY_LABELS,
} from '../utils/itil';
import { PriorityText } from './StatusIndicator';

interface NewTicketModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (ticketId: string) => void;
}

export function NewTicketModal({
  open,
  onClose,
  onCreated,
}: NewTicketModalProps) {
  const { state, activeUser, geminiConfigured, createTicket } = useItsm();

  const defaultClientId =
    state.activeClientFilter !== 'all'
      ? state.activeClientFilter
      : state.clients[0]?.id ?? '';

  const [clientId, setClientId] = useState(defaultClientId);
  const [contractId, setContractId] = useState('');
  const [type, setType] = useState<TicketType>('incident');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Sistemas Corporativos');
  const [subcategory, setSubcategory] = useState('ERP / Faturamento');
  const [impact, setImpact] = useState<ImpactLevel>('medium');
  const [urgency, setUrgency] = useState<UrgencyLevel>('medium');
  const [requesterId, setRequesterId] = useState(activeUser.id);
  const [groupId, setGroupId] = useState(state.groups[0].id);
  const [assetId, setAssetId] = useState<string>('');
  const [channel, setChannel] = useState<TicketChannel>('Portal');
  const [errorMsg, setErrorMsg] = useState('');
  const [triageLoading, setTriageLoading] = useState(false);
  const [triageSummary, setTriageSummary] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialClient =
      state.activeClientFilter !== 'all'
        ? state.activeClientFilter
        : state.clients[0]?.id ?? '';
    setClientId(initialClient);
  }, [open, state.activeClientFilter, state.clients]);

  const clientContracts = useMemo(
    () => state.contracts.filter((c) => c.clientId === clientId),
    [state.contracts, clientId]
  );

  useEffect(() => {
    const preferred =
      clientContracts.find((c) => c.status === 'active') ?? clientContracts[0];
    setContractId(preferred?.id ?? '');
  }, [clientContracts]);

  const availableRequesters = useMemo(() => {
    const clientUsers = state.users.filter((u) => u.clientId === clientId);
    const internalUsers = state.users.filter((u) => !u.clientId);
    return [...clientUsers, ...internalUsers];
  }, [state.users, clientId]);

  useEffect(() => {
    const firstClientUser = state.users.find((u) => u.clientId === clientId);
    if (firstClientUser) {
      setRequesterId(firstClientUser.id);
    } else {
      setRequesterId(activeUser.id);
    }

    const selectedCli = state.clients.find((c) => c.id === clientId);
    const firstDedicatedGroupId = selectedCli?.dedicatedGroupIds?.[0];
    if (
      firstDedicatedGroupId &&
      state.groups.some((g) => g.id === firstDedicatedGroupId)
    ) {
      setGroupId(firstDedicatedGroupId);
    } else if (state.groups[0]?.id) {
      setGroupId(state.groups[0].id);
    }
  }, [clientId, state.users, state.clients, state.groups, activeUser.id]);

  const clientAssets = useMemo(
    () => state.assets.filter((a) => !a.clientId || a.clientId === clientId),
    [state.assets, clientId]
  );

  const selectedContract = useMemo(
    () => state.contracts.find((c) => c.id === contractId) ?? clientContracts[0],
    [state.contracts, contractId, clientContracts]
  );

  const computedPriority = useMemo(
    () => calculateItilPriority(impact, urgency),
    [impact, urgency]
  );

  const slaTarget = useMemo(() => {
    const policies =
      selectedContract?.slaPolicies && selectedContract.slaPolicies.length > 0
        ? selectedContract.slaPolicies
        : state.slaPolicies;
    return policies.find((p) => p.priority === computedPriority);
  }, [selectedContract, state.slaPolicies, computedPriority]);

  if (!open) return null;

  const handleAiTriage = async () => {
    if (title.trim().length < 4) {
      setErrorMsg('Preencha um título com pelo menos 4 caracteres antes de sugerir triagem.');
      return;
    }
    setErrorMsg('');
    setTriageLoading(true);
    setTriageSummary(null);
    try {
      const resp = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          clientId,
          mode: 'auto',
        }),
      });
      const json = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        suggestion?: {
          modelUsed: string;
          category: string;
          subcategory: string;
          impact: ImpactLevel;
          urgency: UrgencyLevel;
          recommendedGroupId: string;
          recommendedAssetId: string | null;
          rationale: string;
        };
      };
      if (!resp.ok || !json.suggestion) {
        throw new Error(json.error || 'Não foi possível sugerir triagem.');
      }
      const s = json.suggestion;
      setCategory(s.category);
      setSubcategory(s.subcategory);
      setImpact(s.impact);
      setUrgency(s.urgency);
      if (state.groups.some((g) => g.id === s.recommendedGroupId)) {
        setGroupId(s.recommendedGroupId);
      }
      if (s.recommendedAssetId) {
        setAssetId(s.recommendedAssetId);
      }
      setTriageSummary(`${s.modelUsed}: ${s.rationale}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erro ao executar triagem.'
      );
    } finally {
      setTriageLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 5) {
      setErrorMsg('Informe um título descritivo com pelo menos 5 caracteres.');
      return;
    }
    if (description.trim().length < 10) {
      setErrorMsg('Descreva o contexto ou sintoma técnico para triagem.');
      return;
    }

    const created = createTicket({
      type,
      title,
      description,
      impact,
      urgency,
      category,
      subcategory,
      requesterId,
      clientId,
      contractId: contractId || null,
      groupId,
      assetId: assetId || null,
      channel,
    });

    setTitle('');
    setDescription('');
    setErrorMsg('');
    onClose();
    if (onCreated) onCreated(created.id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-novo-chamado-titulo"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
          <div>
            <h2
              id="modal-novo-chamado-titulo"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Registrar Novo Chamado ITIL
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              A prioridade e o SLA são calculados pela matriz do contrato da empresa cliente selecionada.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Empresa Cliente e Contrato */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Empresa Cliente
              </label>
              <select
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setAssetId('');
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {state.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.name} ({c.serviceTier.split(' · ')[0]})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Contrato & Nível de Serviço
              </label>
              <select
                value={contractId}
                onChange={(e) => setContractId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {clientContracts.length === 0 ? (
                  <option value="">SLA Global Padrão</option>
                ) : (
                  clientContracts.map((ctr) => (
                    <option key={ctr.id} value={ctr.id}>
                      {ctr.code} · {ctr.serviceTier}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Tipo ITIL
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as TicketType)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {(Object.keys(TICKET_TYPE_LABELS) as TicketType[]).map((k) => (
                  <option key={k} value={k}>
                    {TICKET_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Canal de Origem
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as TicketChannel)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="Portal">Portal Corporativo</option>
                <option value="E-mail">E-mail</option>
                <option value="Chat">Chat Interno</option>
                <option value="Telefone">Telefone / Linha VIP</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Solicitante
              </label>
              <select
                value={requesterId}
                onChange={(e) => setRequesterId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {availableRequesters.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} {u.vip ? '(VIP)' : ''}{' '}
                    {u.clientId === clientId ? '' : '· Equipe MSP'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Título Resumido
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Erro de autenticação SSO ao acessar o ERP na filial RJ"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Descrição Técnica e Evidências
              </label>
              <button
                type="button"
                disabled={triageLoading}
                onClick={handleAiTriage}
                className="inline-flex items-center gap-1.5 rounded-md border border-cyan-300 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/40 px-2.5 py-1 text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                {triageLoading
                  ? 'Analisando...'
                  : geminiConfigured
                    ? 'Sugerir Triagem com Gemini'
                    : 'Sugerir Triagem ITIL'}
              </button>
            </div>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhe mensagens de erro, impacto operacional, usuários atingidos e testes já realizados..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              required
            />
            {triageSummary && (
              <div className="mt-2 rounded-lg border border-cyan-200 dark:border-cyan-900/50 bg-cyan-50/50 dark:bg-cyan-950/20 px-3 py-2 text-[11px] text-cyan-800 dark:text-cyan-300">
                {triageSummary}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Impacto no Negócio
              </label>
              <select
                value={impact}
                onChange={(e) => setImpact(e.target.value as ImpactLevel)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {(Object.keys(IMPACT_LABELS) as ImpactLevel[]).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {IMPACT_LABELS[lvl]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Urgência Operacional
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as UrgencyLevel)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {(Object.keys(URGENCY_LABELS) as UrgencyLevel[]).map((urg) => (
                  <option key={urg} value={urg}>
                    {URGENCY_LABELS[urg]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                Prioridade calculada:
              </span>
              <PriorityText priority={computedPriority} />
            </div>
            {slaTarget && (
              <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {selectedContract ? `${selectedContract.code} · ` : ''}
                1ª Resposta:{' '}
                <strong className="font-mono">
                  {formatDurationMs(slaTarget.responseMinutes * 60_000)}
                </strong>{' '}
                · Resolução:{' '}
                <strong className="font-mono">
                  {formatDurationMs(slaTarget.resolutionMinutes * 60_000)}
                </strong>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Categoria
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="Sistemas Corporativos">Sistemas Corporativos</option>
                <option value="Segurança & Acessos">Segurança & Acessos</option>
                <option value="Infraestrutura & Dados">Infraestrutura & Dados</option>
                <option value="Aplicações Comerciais">Aplicações Comerciais</option>
                <option value="Hardware & Estações">Hardware & Estações</option>
                <option value="Gente & Onboarding">Gente & Onboarding</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Grupo Solucionador
              </label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {state.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Ativo CMDB Impactado
              </label>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Nenhum ativo vinculado</option>
                {clientAssets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.tag} · {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              Registrar Chamado
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
