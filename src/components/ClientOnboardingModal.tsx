import React, { useState } from 'react';
import {
  Building2,
  Check,
  FileText,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type {
  BillingModel,
  CatalogItem,
  ClientCompany,
  ClientStatus,
  PriorityLevel,
  ServiceTierLevel,
  SlaPolicy,
  TicketType,
} from '../types/itsm';
import {
  BILLING_MODEL_LABELS,
  CLIENT_STATUS_LABELS,
  SERVICE_TIER_OPTIONS,
  TICKET_TYPE_LABELS,
  buildSlaPoliciesForTier,
  formatCurrencyBrl,
} from '../utils/itil';

interface ClientOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (client: ClientCompany) => void;
}

type WizardStep = 'company' | 'contract' | 'sla' | 'catalog' | 'users_teams';

const WIZARD_STEPS: {
  id: WizardStep;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'company', label: '01. Empresa', icon: Building2 },
  { id: 'contract', label: '02. Contratos & Faturamento', icon: FileText },
  { id: 'sla', label: '03. Níveis & SLAs', icon: SlidersHorizontal },
  { id: 'catalog', label: '04. Catálogo de Serviços', icon: ShoppingBag },
  { id: 'users_teams', label: '05. Usuários & Equipes', icon: Users },
];

export function ClientOnboardingModal({
  open,
  onClose,
  onCreated,
}: ClientOnboardingModalProps) {
  const { state, activeUser, createClientCompany } = useItsm();
  const [step, setStep] = useState<WizardStep>('company');
  const [errorMsg, setErrorMsg] = useState('');

  // 1. Empresa
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [cnpj, setCnpj] = useState('');
  const [segment, setSegment] = useState('Tecnologia & Serviços');
  const [email, setEmail] = useState('');
  const [manager, setManager] = useState(activeUser.name);
  const [supportHours, setSupportHours] = useState('24x7x365');
  const [status, setStatus] = useState<ClientStatus>('active');
  const [notes, setNotes] = useState('');

  // 2. Contrato & Faturamento
  const [ctrTitle, setCtrTitle] = useState(
    'Sustentação Service Desk Gerenciado N1/N2'
  );
  const [billingModel, setBillingModel] = useState<BillingModel>('hybrid');
  const [monthlyFee, setMonthlyFee] = useState(14500);
  const [includedHours, setIncludedHours] = useState(80);
  const [extraRate, setExtraRate] = useState(195);
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 365 * 24 * 3600_000).toISOString().slice(0, 10)
  );
  const [autoRenew, setAutoRenew] = useState(true);

  // 3. Níveis de Serviço & SLAs
  const [serviceTier, setServiceTier] =
    useState<ServiceTierLevel>('Ouro · 24x7');
  const [slaPolicies, setSlaPolicies] = useState<SlaPolicy[]>(() =>
    buildSlaPoliciesForTier('Ouro · 24x7')
  );

  // 4. Catálogo de Serviços
  const [draftCatalog, setDraftCatalog] = useState<
    Array<Omit<CatalogItem, 'id' | 'clientId'>>
  >([]);
  const [catTitle, setCatTitle] = useState('');
  const [catCategory, setCatCategory] = useState('Operações Dedicadas');
  const [catDesc, setCatDesc] = useState('');
  const [catType, setCatType] = useState<TicketType>('request');
  const [catPriority, setCatPriority] = useState<PriorityLevel>('P3');
  const [catGroupId, setCatGroupId] = useState(state.groups[0]?.id ?? 'grp-n1');
  const [catSlaHours, setCatSlaHours] = useState(8);
  const [catRequiresApproval, setCatRequiresApproval] = useState(false);
  const [catFieldLabel, setCatFieldLabel] = useState(
    'Sistema / Unidade Solicitada'
  );

  // 5. Usuários & Equipes
  const [dedicatedGroupIds, setDedicatedGroupIds] = useState<string[]>([
    state.groups[0]?.id ?? 'grp-n1',
    state.groups[1]?.id ?? 'grp-n2',
  ]);
  const [draftUsers, setDraftUsers] = useState<
    Array<{
      name: string;
      email: string;
      department: string;
      jobTitle: string;
      vip: boolean;
    }>
  >([]);
  const [usrName, setUsrName] = useState('');
  const [usrEmail, setUsrEmail] = useState('');
  const [usrDept, setUsrDept] = useState('');
  const [usrJob, setUsrJob] = useState('');
  const [usrVip, setUsrVip] = useState(false);

  if (!open) return null;

  const handleSelectTier = (tier: ServiceTierLevel) => {
    setServiceTier(tier);
    setSlaPolicies(buildSlaPoliciesForTier(tier));
  };

  const handleUpdateDraftSla = (
    priority: PriorityLevel,
    patch: Partial<SlaPolicy>
  ) => {
    setSlaPolicies((prev) =>
      prev.map((pol) =>
        pol.priority === priority ? { ...pol, ...patch } : pol
      )
    );
  };

  const handleAddDraftCatalog = () => {
    if (!catTitle.trim()) return;
    setDraftCatalog((prev) => [
      ...prev,
      {
        title: catTitle.trim(),
        category: catCategory.trim() || 'Serviços Dedicados',
        description:
          catDesc.trim() || 'Item exclusivo contratado no pacote do cliente.',
        defaultType: catType,
        defaultPriority: catPriority,
        defaultGroupId: catGroupId,
        slaHours: Number(catSlaHours) || 8,
        requiresApproval: catRequiresApproval,
        estimatedDelivery: `Até ${Number(catSlaHours) || 8} horas úteis`,
        fields: [
          {
            id: 'alvo',
            label: catFieldLabel.trim() || 'Detalhamento',
            type: 'text',
            required: true,
            placeholder: 'Informe os dados necessários...',
          },
          {
            id: 'justificativa',
            label: 'Justificativa / Detalhes',
            type: 'textarea',
            required: true,
            placeholder: 'Descreva a necessidade...',
          },
        ],
      },
    ]);
    setCatTitle('');
    setCatDesc('');
  };

  const handleAddDraftUser = () => {
    if (!usrName.trim() || !usrEmail.trim()) return;
    setDraftUsers((prev) => [
      ...prev,
      {
        name: usrName.trim(),
        email: usrEmail.trim().toLowerCase(),
        department: usrDept.trim() || 'Operações',
        jobTitle: usrJob.trim() || 'Solicitante',
        vip: usrVip,
      },
    ]);
    setUsrName('');
    setUsrEmail('');
    setUsrDept('');
    setUsrJob('');
    setUsrVip(false);
  };

  const toggleGroup = (groupId: string) => {
    setDedicatedGroupIds((prev) =>
      prev.includes(groupId)
        ? prev.filter((id) => id !== groupId)
        : [...prev, groupId]
    );
  };

  const handleFinalize = () => {
    if (!name.trim()) {
      setStep('company');
      setErrorMsg('Informe o Nome Fantasia da empresa na etapa 01.');
      return;
    }
    if (!email.trim()) {
      setStep('company');
      setErrorMsg('Informe o e-mail de contato principal na etapa 01.');
      return;
    }

    const created = createClientCompany({
      name,
      legalName: legalName || name,
      cnpj: cnpj || '00.000.000/0001-00',
      segment,
      serviceTier,
      status,
      accountManagerName: manager,
      primaryContactEmail: email,
      supportHours,
      notes,
      dedicatedGroupIds,
      initialContractTitle: ctrTitle,
      billingModel,
      monthlyFeeBrl: monthlyFee,
      includedHoursPerMonth: includedHours,
      extraHourRateBrl: extraRate,
      contractStartDate: startDate,
      contractEndDate: endDate,
      contractAutoRenew: autoRenew,
      customSlaPolicies: slaPolicies,
      initialCatalogItems: draftCatalog,
      initialUsers: draftUsers,
    });

    // Reset state
    setName('');
    setLegalName('');
    setCnpj('');
    setEmail('');
    setNotes('');
    setDraftCatalog([]);
    setDraftUsers([]);
    setErrorMsg('');
    setStep('company');
    onClose();
    if (onCreated) onCreated(created);
  };

  const currentIdx = WIZARD_STEPS.findIndex((s) => s.id === step);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-client-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4 shrink-0">
          <div>
            <h3
              id="onboarding-client-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Cadastrar Nova Empresa Cliente (Implantação Completa)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure dentro da empresa o contrato, níveis de SLA, catálogo exclusivo, usuários e equipes
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de Etapas Clicáveis */}
        <div className="flex flex-wrap items-center gap-1.5 px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 shrink-0">
          {WIZARD_STEPS.map((st) => {
            const Icon = st.icon;
            const active = step === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStep(st.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-sky-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {st.label}
              </button>
            );
          })}
        </div>

        {/* Conteúdo Rolável */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* ETAPA 1: EMPRESA */}
          {step === 'company' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Nome Fantasia *
                  </span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Grupo Horizonte Engenharia"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Razão Social
                  </span>
                  <input
                    type="text"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                    placeholder="Horizonte Engenharia e Obras S.A."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    CNPJ
                  </span>
                  <input
                    type="text"
                    value={cnpj}
                    onChange={(e) => setCnpj(e.target.value)}
                    placeholder="00.000.000/0001-00"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Segmento de Atuação
                  </span>
                  <input
                    type="text"
                    value={segment}
                    onChange={(e) => setSegment(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    E-mail do Contato Principal *
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ti@empresa.com.br"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Gerente de Contas (MSP)
                  </span>
                  <input
                    type="text"
                    value={manager}
                    onChange={(e) => setManager(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Janela de Atendimento
                  </span>
                  <input
                    type="text"
                    value={supportHours}
                    onChange={(e) => setSupportHours(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Situação Cadastral
                  </span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ClientStatus)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(Object.keys(CLIENT_STATUS_LABELS) as ClientStatus[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {CLIENT_STATUS_LABELS[st]}
                        </option>
                      )
                    )}
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Observações Operacionais e Compliance
                </span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Particularidades de infraestrutura, janelas de mudança, exigências LGPD/PCI..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
            </div>
          )}

          {/* ETAPA 2: CONTRATOS & FATURAMENTO */}
          {step === 'contract' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Título / Objeto do Contrato
                  </span>
                  <input
                    type="text"
                    value={ctrTitle}
                    onChange={(e) => setCtrTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Modelo de Cobrança
                  </span>
                  <select
                    value={billingModel}
                    onChange={(e) =>
                      setBillingModel(e.target.value as BillingModel)
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(Object.keys(BILLING_MODEL_LABELS) as BillingModel[]).map(
                      (b) => (
                        <option key={b} value={b}>
                          {BILLING_MODEL_LABELS[b]}
                        </option>
                      )
                    )}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Mensalidade Fixa / MRR (R$)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Franquia de Horas / Mês
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={includedHours}
                    onChange={(e) => setIncludedHours(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Valor da Hora Excedente (R$)
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={extraRate}
                    onChange={(e) => setExtraRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Início da Vigência
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Término da Vigência
                  </span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={(e) => setAutoRenew(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600"
                />
                Renovação automática ao término da vigência
              </label>
            </div>
          )}

          {/* ETAPA 3: NÍVEIS DE SERVIÇO & SLAS */}
          {step === 'sla' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Escolha o Nível de Serviço e Personalize a Matriz SLA
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Selecione um padrão abaixo ou edite os minutos de resposta e resolução para esta empresa
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {SERVICE_TIER_OPTIONS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => handleSelectTier(tier)}
                    className={`rounded-lg px-3 py-2 text-xs font-medium border transition-colors ${
                      serviceTier === tier
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Prioridade</th>
                      <th className="py-2.5 px-4">1ª Resposta (min)</th>
                      <th className="py-2.5 px-4">Resolução (min)</th>
                      <th className="py-2.5 px-4">Calendário</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {slaPolicies.map((pol) => (
                      <tr key={pol.priority}>
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                          {pol.label}
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            min={5}
                            value={pol.responseMinutes}
                            onChange={(e) =>
                              handleUpdateDraftSla(pol.priority, {
                                responseMinutes: Math.max(
                                  5,
                                  Number(e.target.value)
                                ),
                              })
                            }
                            className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 font-mono tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <input
                            type="number"
                            min={15}
                            value={pol.resolutionMinutes}
                            onChange={(e) =>
                              handleUpdateDraftSla(pol.priority, {
                                resolutionMinutes: Math.max(
                                  15,
                                  Number(e.target.value)
                                ),
                              })
                            }
                            className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 font-mono tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 px-4">
                          <select
                            value={pol.coverage}
                            onChange={(e) =>
                              handleUpdateDraftSla(pol.priority, {
                                coverage: e.target.value as typeof pol.coverage,
                              })
                            }
                            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1"
                          >
                            <option value="24x7">24x7</option>
                            <option value="Comercial (08h-18h)">
                              Comercial (08h-18h)
                            </option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ETAPA 4: CATÁLOGO DE SERVIÇOS EXCLUSIVOS */}
          {step === 'catalog' && (
            <div className="space-y-4 text-xs">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Serviços Exclusivos do Catálogo do Cliente
                </div>
                <p className="text-slate-500 dark:text-slate-400">
                  Adicione requisições específicas contratadas por esta empresa (além dos itens globais já herdados)
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={catTitle}
                    onChange={(e) => setCatTitle(e.target.value)}
                    placeholder="Nome do serviço (ex: Liberação de Acesso ERP)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={catCategory}
                    onChange={(e) => setCatCategory(e.target.value)}
                    placeholder="Categoria"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <select
                    value={catType}
                    onChange={(e) => setCatType(e.target.value as TicketType)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(Object.keys(TICKET_TYPE_LABELS) as TicketType[]).map(
                      (tp) => (
                        <option key={tp} value={tp}>
                          {TICKET_TYPE_LABELS[tp]}
                        </option>
                      )
                    )}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={catPriority}
                      onChange={(e) =>
                        setCatPriority(e.target.value as PriorityLevel)
                      }
                      className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2"
                    >
                      <option value="P1">P1</option>
                      <option value="P2">P2</option>
                      <option value="P3">P3</option>
                      <option value="P4">P4</option>
                    </select>
                    <select
                      value={catGroupId}
                      onChange={(e) => setCatGroupId(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2"
                    >
                      {state.groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.level} · {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={catFieldLabel}
                    onChange={(e) => setCatFieldLabel(e.target.value)}
                    placeholder="Campo principal do formulário"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      value={catSlaHours}
                      onChange={(e) => setCatSlaHours(Number(e.target.value))}
                      className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                    />
                    <span className="text-slate-500">horas de SLA</span>
                  </div>
                </div>
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Descrição do serviço..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={catRequiresApproval}
                      onChange={(e) => setCatRequiresApproval(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Exige aprovação antes do atendimento
                  </label>
                  <button
                    type="button"
                    onClick={handleAddDraftCatalog}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 font-semibold text-white"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar ao Catálogo
                  </button>
                </div>
              </div>

              {draftCatalog.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl border-slate-200 dark:border-slate-800">
                  {draftCatalog.map((item, idx) => (
                    <div
                      key={`${item.title}-${idx}`}
                      className="px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.category} · {TICKET_TYPE_LABELS[item.defaultType]} ·{' '}
                          {item.defaultPriority} · {item.slaHours}h
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCatalog((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ETAPA 5: USUÁRIOS & EQUIPES */}
          {step === 'users_teams' && (
            <div className="space-y-5 text-xs">
              {/* Equipes Solucionadoras Dedicadas */}
              <div className="space-y-2.5">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Equipes Solucionadoras Habilitadas para esta Empresa
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Defina quais filas técnicas da prestadora atendem chamados deste cliente
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {state.groups.map((grp) => {
                    const selected = dedicatedGroupIds.includes(grp.id);
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => toggleGroup(grp.id)}
                        className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                          selected
                            ? 'border-sky-500 bg-sky-50/50 dark:border-sky-600 dark:bg-sky-950/25'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {grp.level} · {grp.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {grp.description}
                          </div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            selected
                              ? 'bg-sky-600 border-sky-600 text-white'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Usuários Solicitantes da Empresa */}
              <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    Usuários Solicitantes da Empresa Cliente
                  </div>
                  <p className="text-slate-500 dark:text-slate-400">
                    Cadastre os colaboradores autorizados a abrir e acompanhar chamados
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={usrName}
                      onChange={(e) => setUsrName(e.target.value)}
                      placeholder="Nome completo"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="email"
                      value={usrEmail}
                      onChange={(e) => setUsrEmail(e.target.value)}
                      placeholder="E-mail corporativo"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={usrDept}
                      onChange={(e) => setUsrDept(e.target.value)}
                      placeholder="Departamento"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={usrJob}
                      onChange={(e) => setUsrJob(e.target.value)}
                      placeholder="Cargo"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={usrVip}
                        onChange={(e) => setUsrVip(e.target.checked)}
                        className="rounded border-slate-300 text-sky-600"
                      />
                      Solicitante VIP
                    </label>
                    <button
                      type="button"
                      onClick={handleAddDraftUser}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 font-semibold text-white"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar Usuário
                    </button>
                  </div>
                </div>

                {draftUsers.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl border-slate-200 dark:border-slate-800">
                    {draftUsers.map((usr, idx) => (
                      <div
                        key={`${usr.email}-${idx}`}
                        className="px-4 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {usr.name}
                            {usr.vip && (
                              <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                                · VIP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {usr.jobTitle} · {usr.department} · {usr.email}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftUsers((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-6 py-4 bg-slate-50/70 dark:bg-slate-950/40 shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Resumo: {formatCurrencyBrl(monthlyFee)}/mês · {includedHours}h ·{' '}
            {serviceTier} · {draftCatalog.length} serviço(s) ·{' '}
            {draftUsers.length} usuário(s) · {dedicatedGroupIds.length} equipe(s)
          </div>

          <div className="flex items-center gap-2.5">
            {currentIdx > 0 && (
              <button
                type="button"
                onClick={() => setStep(WIZARD_STEPS[currentIdx - 1].id)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium"
              >
                Voltar
              </button>
            )}
            {currentIdx < WIZARD_STEPS.length - 1 && (
              <button
                type="button"
                onClick={() => setStep(WIZARD_STEPS[currentIdx + 1].id)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-sky-700 dark:text-sky-400"
              >
                Próxima Etapa
              </button>
            )}
            <button
              type="button"
              onClick={handleFinalize}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
            >
              Finalizar Cadastro da Empresa
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
