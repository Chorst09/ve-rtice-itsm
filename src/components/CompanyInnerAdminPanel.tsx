import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  Edit3,
  FileText,
  Plus,
  Save,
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
  ClientContract,
  ClientStatus,
  ContractStatus,
  PriorityLevel,
  ServiceTierLevel,
  TicketType,
  UserProfile,
} from '../types/itsm';
import {
  BILLING_MODEL_LABELS,
  CLIENT_STATUS_LABELS,
  CONTRACT_STATUS_LABELS,
  SERVICE_TIER_OPTIONS,
  TICKET_TYPE_LABELS,
  formatCurrencyBrl,
} from '../utils/itil';
import { UserAvatar } from './UserAvatar';

interface CompanyInnerAdminPanelProps {
  client: ClientCompany;
  onBack: () => void;
  onFeedback: (msg: string) => void;
}

type InnerTab = 'contracts' | 'slas' | 'catalog' | 'users_teams' | 'profile';

export function CompanyInnerAdminPanel({
  client,
  onBack,
  onFeedback,
}: CompanyInnerAdminPanelProps) {
  const {
    state,
    updateClientCompany,
    createClientContract,
    updateClientContract,
    deleteClientContract,
    updateContractSlaPolicy,
    applyTierSlaPresetToContract,
    createCatalogItem,
    updateCatalogItem,
    deleteCatalogItem,
    createUserProfile,
    updateUserProfile,
    deleteUserProfile,
  } = useItsm();

  const [tab, setTab] = useState<InnerTab>('contracts');
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  // Dados cadastrais da empresa
  const [profileDraft, setProfileDraft] = useState<ClientCompany>(client);

  // Contratos da empresa
  const companyContracts = useMemo(
    () => state.contracts.filter((c) => c.clientId === client.id),
    [state.contracts, client.id]
  );
  const [showNewCtr, setShowNewCtr] = useState(false);
  const [editingCtr, setEditingCtr] = useState<ClientContract | null>(null);
  const [ctrTitle, setCtrTitle] = useState('');
  const [ctrTier, setCtrTier] = useState<ServiceTierLevel>(client.serviceTier);
  const [ctrBilling, setCtrBilling] = useState<BillingModel>('hybrid');
  const [ctrFee, setCtrFee] = useState(14000);
  const [ctrHours, setCtrHours] = useState(80);
  const [ctrExtra, setCtrExtra] = useState(195);
  const [ctrStart, setCtrStart] = useState(new Date().toISOString().slice(0, 10));
  const [ctrEnd, setCtrEnd] = useState(
    new Date(Date.now() + 365 * 24 * 3600_000).toISOString().slice(0, 10)
  );
  const [ctrAutoRenew, setCtrAutoRenew] = useState(true);

  // SLAs da empresa
  const [selectedSlaContractId, setSelectedSlaContractId] = useState('');
  const activeSlaContract =
    companyContracts.find((c) => c.id === selectedSlaContractId) ??
    companyContracts.find((c) => c.status === 'active') ??
    companyContracts[0] ??
    null;

  // Catálogo exclusivo da empresa
  const companyCatalog = useMemo(
    () => state.catalog.filter((item) => item.clientId === client.id),
    [state.catalog, client.id]
  );
  const globalCatalog = useMemo(
    () => state.catalog.filter((item) => !item.clientId),
    [state.catalog]
  );
  const [showNewCat, setShowNewCat] = useState(false);
  const [editingCat, setEditingCat] = useState<CatalogItem | null>(null);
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

  // Usuários & Equipes da empresa
  const companyUsers = useMemo(
    () => state.users.filter((u) => u.clientId === client.id),
    [state.users, client.id]
  );
  const [showNewUsr, setShowNewUsr] = useState(false);
  const [editingUsr, setEditingUsr] = useState<UserProfile | null>(null);
  const [usrName, setUsrName] = useState('');
  const [usrEmail, setUsrEmail] = useState('');
  const [usrDept, setUsrDept] = useState('');
  const [usrJob, setUsrJob] = useState('');
  const [usrVip, setUsrVip] = useState(false);

  const dedicatedGroupIds = client.dedicatedGroupIds ?? [];

  const handleToggleDedicatedGroup = (groupId: string) => {
    const exists = dedicatedGroupIds.includes(groupId);
    const next = exists
      ? dedicatedGroupIds.filter((id) => id !== groupId)
      : [...dedicatedGroupIds, groupId];
    updateClientCompany(client.id, { dedicatedGroupIds: next });
    onFeedback(`Equipes dedicadas de ${client.name} atualizadas.`);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateClientCompany(client.id, profileDraft);
    onFeedback(`Cadastro de ${profileDraft.name} atualizado.`);
  };

  const handleCreateContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ctrTitle.trim()) return;
    const created = createClientContract({
      clientId: client.id,
      title: ctrTitle.trim(),
      serviceTier: ctrTier,
      billingModel: ctrBilling,
      monthlyFeeBrl: ctrFee,
      includedHoursPerMonth: ctrHours,
      extraHourRateBrl: ctrExtra,
      startDate: ctrStart,
      endDate: ctrEnd,
      autoRenew: ctrAutoRenew,
      serviceLevelsSummary: `${ctrTier} · Contrato ${client.name}`,
    });
    setCtrTitle('');
    setShowNewCtr(false);
    setSelectedSlaContractId(created.id);
    onFeedback(`Contrato ${created.code} adicionado a ${client.name}.`);
  };

  const handleSaveContractEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCtr) return;
    updateClientContract(editingCtr.id, editingCtr);
    setEditingCtr(null);
    onFeedback(`Contrato ${editingCtr.code} atualizado.`);
  };

  const handleCreateCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catTitle.trim()) return;
    const created = createCatalogItem({
      clientId: client.id,
      title: catTitle.trim(),
      category: catCategory.trim() || 'Serviços Dedicados',
      description:
        catDesc.trim() || `Serviço exclusivo para ${client.name}.`,
      defaultType: catType,
      defaultPriority: catPriority,
      defaultGroupId: catGroupId,
      slaHours: Number(catSlaHours) || 8,
      requiresApproval: catRequiresApproval,
      estimatedDelivery: `Até ${Number(catSlaHours) || 8} horas úteis`,
      fields: [
        {
          id: 'detalhe',
          label: catFieldLabel.trim() || 'Detalhamento',
          type: 'text',
          required: true,
          placeholder: 'Informe os dados necessários...',
        },
        {
          id: 'justificativa',
          label: 'Justificativa / Contexto',
          type: 'textarea',
          required: true,
          placeholder: 'Descreva a necessidade...',
        },
      ],
    });
    setCatTitle('');
    setCatDesc('');
    setShowNewCat(false);
    onFeedback(
      `Serviço "${created.title}" adicionado ao catálogo de ${client.name}.`
    );
  };

  const handleSaveCatalogEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    updateCatalogItem(editingCat.id, editingCat);
    setEditingCat(null);
    onFeedback(`Serviço "${editingCat.title}" atualizado.`);
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!usrName.trim() || !usrEmail.trim()) return;
    const created = createUserProfile({
      name: usrName.trim(),
      email: usrEmail.trim().toLowerCase(),
      department: usrDept.trim() || 'Operações',
      jobTitle: usrJob.trim() || 'Solicitante',
      role: 'requester',
      clientId: client.id,
      vip: usrVip,
    });
    setUsrName('');
    setUsrEmail('');
    setUsrDept('');
    setUsrJob('');
    setUsrVip(false);
    setShowNewUsr(false);
    onFeedback(`Usuário ${created.name} cadastrado em ${client.name}.`);
  };

  const handleSaveUserEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUsr) return;
    updateUserProfile(editingUsr.id, editingUsr);
    setEditingUsr(null);
    onFeedback(`Usuário ${editingUsr.name} atualizado.`);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      {/* Cabeçalho da Empresa Selecionada */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/35 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 hover:text-sky-700 dark:text-sky-400 dark:hover:text-sky-300"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar para Empresas Clientes
          </button>

          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {client.code} · CNPJ {client.cnpj} · {CLIENT_STATUS_LABELS[client.status]}
          </span>
        </div>

        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {client.name}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {client.legalName} · {client.serviceTier} · Gerente: {client.accountManagerName} · {client.supportHours}
          </p>
        </div>
      </div>

      {/* Abas Internas da Empresa */}
      <div className="flex flex-wrap items-center gap-4 px-5 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium">
        {(
          [
            {
              id: 'contracts',
              label: `Contratos & Faturamento (${companyContracts.length})`,
              icon: FileText,
            },
            {
              id: 'slas',
              label: 'Níveis de Serviço & SLAs',
              icon: SlidersHorizontal,
            },
            {
              id: 'catalog',
              label: `Catálogo de Serviços (${companyCatalog.length})`,
              icon: ShoppingBag,
            },
            {
              id: 'users_teams',
              label: `Usuários & Equipes (${companyUsers.length} · ${dedicatedGroupIds.length})`,
              icon: Users,
            },
            {
              id: 'profile',
              label: 'Dados Cadastrais',
              icon: Building2,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setConfirmKey(null);
              }}
              className={`py-3 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                active
                  ? 'border-sky-600 text-sky-600 dark:text-sky-400 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="p-5 sm:p-6">
        {/* 1. CONTRATOS & FATURAMENTO DA EMPRESA */}
        {tab === 'contracts' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Contratos & Faturamento de {client.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gerencie mensalidade, franquia de horas, valor excedente e vigência contratual
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCtr((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="w-3.5 h-3.5" />
                {showNewCtr ? 'Cancelar' : 'Novo Contrato'}
              </button>
            </div>

            {showNewCtr && (
              <form
                onSubmit={handleCreateContract}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={ctrTitle}
                    onChange={(e) => setCtrTitle(e.target.value)}
                    placeholder="Título do contrato *"
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <select
                    value={ctrTier}
                    onChange={(e) =>
                      setCtrTier(e.target.value as ServiceTierLevel)
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {SERVICE_TIER_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={ctrBilling}
                    onChange={(e) =>
                      setCtrBilling(e.target.value as BillingModel)
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(Object.keys(BILLING_MODEL_LABELS) as BillingModel[]).map(
                      (b) => (
                        <option key={b} value={b}>
                          {BILLING_MODEL_LABELS[b]}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={ctrFee}
                    onChange={(e) => setCtrFee(Number(e.target.value))}
                    placeholder="Mensalidade (R$)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    value={ctrHours}
                    onChange={(e) => setCtrHours(Number(e.target.value))}
                    placeholder="Franquia (h/mês)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    value={ctrExtra}
                    onChange={(e) => setCtrExtra(Number(e.target.value))}
                    placeholder="Hora excedente (R$)"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                  <input
                    type="date"
                    value={ctrStart}
                    onChange={(e) => setCtrStart(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                  <input
                    type="date"
                    value={ctrEnd}
                    onChange={(e) => setCtrEnd(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ctrAutoRenew}
                      onChange={(e) => setCtrAutoRenew(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Renovação automática
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white"
                  >
                    Salvar Contrato
                  </button>
                </div>
              </form>
            )}

            {editingCtr && (
              <form
                onSubmit={handleSaveContractEdit}
                className="rounded-xl border border-sky-300 dark:border-sky-800 p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Editando {editingCtr.code}</span>
                  <button type="button" onClick={() => setEditingCtr(null)}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={editingCtr.title}
                    onChange={(e) =>
                      setEditingCtr({ ...editingCtr, title: e.target.value })
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <select
                    value={editingCtr.status}
                    onChange={(e) =>
                      setEditingCtr({
                        ...editingCtr,
                        status: e.target.value as ContractStatus,
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(
                      Object.keys(CONTRACT_STATUS_LABELS) as ContractStatus[]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {CONTRACT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={editingCtr.monthlyFeeBrl}
                    onChange={(e) =>
                      setEditingCtr({
                        ...editingCtr,
                        monthlyFeeBrl: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    value={editingCtr.includedHoursPerMonth}
                    onChange={(e) =>
                      setEditingCtr({
                        ...editingCtr,
                        includedHoursPerMonth: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                  <input
                    type="number"
                    min={0}
                    value={editingCtr.extraHourRateBrl}
                    onChange={(e) =>
                      setEditingCtr({
                        ...editingCtr,
                        extraHourRateBrl: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCtr(null)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white"
                  >
                    Atualizar Contrato
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl border-slate-200 dark:border-slate-800">
              {companyContracts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Nenhum contrato cadastrado para esta empresa.
                </div>
              ) : (
                companyContracts.map((ctr) => {
                  const delKey = `in-ctr-${ctr.id}`;
                  return (
                    <div
                      key={ctr.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {ctr.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          <span className="font-mono">{ctr.code}</span> ·{' '}
                          {ctr.serviceTier} ·{' '}
                          {BILLING_MODEL_LABELS[ctr.billingModel]} ·{' '}
                          {CONTRACT_STATUS_LABELS[ctr.status]}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                          {formatCurrencyBrl(ctr.monthlyFeeBrl)}/mês ·{' '}
                          {ctr.includedHoursPerMonth}h inclusas · Vigência{' '}
                          {ctr.startDate} → {ctr.endDate}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingCtr(ctr)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                        >
                          <Edit3 className="w-3 h-3" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSlaContractId(ctr.id);
                            setTab('slas');
                          }}
                          className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-sky-600 dark:text-sky-400"
                        >
                          Configurar SLA
                        </button>
                        {confirmKey === delKey ? (
                          <button
                            type="button"
                            onClick={() => {
                              deleteClientContract(ctr.id);
                              setConfirmKey(null);
                              onFeedback(`Contrato ${ctr.code} excluído.`);
                            }}
                            className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmKey(delKey)}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                            title="Excluir contrato"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 2. NÍVEIS DE SERVIÇO & SLAS DA EMPRESA */}
        {tab === 'slas' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Níveis de Serviço & Matriz SLA · {client.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aplique o nível contratado ou personalize minutos por prioridade P1–P4
                </p>
              </div>
              {companyContracts.length > 0 && (
                <select
                  value={activeSlaContract?.id ?? ''}
                  onChange={(e) => setSelectedSlaContractId(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium"
                >
                  {companyContracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {activeSlaContract ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-3 text-xs">
                  <span>
                    Nível do contrato{' '}
                    <strong className="font-mono">{activeSlaContract.code}</strong>:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SERVICE_TIER_OPTIONS.map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => {
                          applyTierSlaPresetToContract(
                            activeSlaContract.id,
                            tier
                          );
                          updateClientCompany(client.id, { serviceTier: tier });
                          onFeedback(
                            `Nível "${tier}" aplicado a ${client.name}.`
                          );
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium border ${
                          activeSlaContract.serviceTier === tier
                            ? 'border-sky-600 bg-sky-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Prioridade</th>
                        <th className="py-2.5 px-4">1ª Resposta (min)</th>
                        <th className="py-2.5 px-4">Resolução (min)</th>
                        <th className="py-2.5 px-4">Cobertura</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                      {activeSlaContract.slaPolicies.map((pol) => (
                        <tr key={pol.priority}>
                          <td className="py-3 px-4 font-medium">{pol.label}</td>
                          <td className="py-3 px-4">
                            <input
                              type="number"
                              min={5}
                              value={pol.responseMinutes}
                              onChange={(e) =>
                                updateContractSlaPolicy(
                                  activeSlaContract.id,
                                  pol.priority,
                                  {
                                    responseMinutes: Math.max(
                                      5,
                                      Number(e.target.value)
                                    ),
                                  }
                                )
                              }
                              className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="number"
                              min={15}
                              value={pol.resolutionMinutes}
                              onChange={(e) =>
                                updateContractSlaPolicy(
                                  activeSlaContract.id,
                                  pol.priority,
                                  {
                                    resolutionMinutes: Math.max(
                                      15,
                                      Number(e.target.value)
                                    ),
                                  }
                                )
                              }
                              className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={pol.coverage}
                              onChange={(e) =>
                                updateContractSlaPolicy(
                                  activeSlaContract.id,
                                  pol.priority,
                                  {
                                    coverage: e.target.value as typeof pol.coverage,
                                  }
                                )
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
              </>
            ) : (
              <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                Cadastre um contrato para definir os tempos de SLA desta empresa.
              </div>
            )}
          </div>
        )}

        {/* 3. CATÁLOGO DE SERVIÇOS DA EMPRESA */}
        {tab === 'catalog' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Catálogo Exclusivo de {client.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {companyCatalog.length} serviço(s) exclusivo(s) ·{' '}
                  {globalCatalog.length} serviço(s) globais herdados automaticamente
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewCat((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="w-3.5 h-3.5" />
                {showNewCat ? 'Cancelar' : 'Novo Serviço para Empresa'}
              </button>
            </div>

            {showNewCat && (
              <form
                onSubmit={handleCreateCatalog}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={catTitle}
                    onChange={(e) => setCatTitle(e.target.value)}
                    placeholder="Nome do serviço exclusivo *"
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
                  placeholder="Descrição operacional do serviço..."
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
                    Exige aprovação prévia
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white"
                  >
                    Publicar Serviço
                  </button>
                </div>
              </form>
            )}

            {editingCat && (
              <form
                onSubmit={handleSaveCatalogEdit}
                className="rounded-xl border border-sky-300 dark:border-sky-800 p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Editando Serviço · {editingCat.title}</span>
                  <button type="button" onClick={() => setEditingCat(null)}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={editingCat.title}
                    onChange={(e) =>
                      setEditingCat({ ...editingCat, title: e.target.value })
                    }
                    className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="number"
                    min={1}
                    value={editingCat.slaHours}
                    onChange={(e) =>
                      setEditingCat({
                        ...editingCat,
                        slaHours: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={editingCat.description}
                  onChange={(e) =>
                    setEditingCat({
                      ...editingCat,
                      description: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCat(null)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white"
                  >
                    Salvar
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl border-slate-200 dark:border-slate-800">
              {companyCatalog.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Nenhum serviço exclusivo cadastrado para {client.name}. Os {globalCatalog.length} itens globais já estão disponíveis para abertura.
                </div>
              ) : (
                companyCatalog.map((item) => {
                  const delKey = `in-cat-${item.id}`;
                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.category} · {TICKET_TYPE_LABELS[item.defaultType]} ·{' '}
                          {item.defaultPriority} · SLA {item.slaHours}h ·{' '}
                          {item.requiresApproval ? 'Com aprovação' : 'Direto'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingCat(item)}
                          className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                        >
                          Editar
                        </button>
                        {confirmKey === delKey ? (
                          <button
                            type="button"
                            onClick={() => {
                              deleteCatalogItem(item.id);
                              setConfirmKey(null);
                              onFeedback(`Item "${item.title}" excluído.`);
                            }}
                            className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmKey(delKey)}
                            className="p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* 4. USUÁRIOS & EQUIPES DA EMPRESA */}
        {tab === 'users_teams' && (
          <div className="space-y-6">
            {/* Equipes Dedicadas */}
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Equipes Solucionadoras Dedicadas a {client.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Selecione os grupos técnicos que atendem chamados e mudanças desta empresa
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {state.groups.map((grp) => {
                  const selected = dedicatedGroupIds.includes(grp.id);
                  const membersCount = state.users.filter(
                    (u) => u.groupId === grp.id
                  ).length;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => handleToggleDedicatedGroup(grp.id)}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors text-xs ${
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
                          {membersCount} analista(s) · {grp.description}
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
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Usuários Solicitantes de {client.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Colaboradores autorizados a abrir solicitações e acompanhar chamados
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewUsr((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showNewUsr ? 'Cancelar' : 'Novo Usuário'}
                </button>
              </div>

              {showNewUsr && (
                <form
                  onSubmit={handleCreateUser}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={usrName}
                      onChange={(e) => setUsrName(e.target.value)}
                      placeholder="Nome completo *"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="email"
                      required
                      value={usrEmail}
                      onChange={(e) => setUsrEmail(e.target.value)}
                      placeholder="E-mail corporativo *"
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
                      placeholder="Cargo / Função"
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
                      type="submit"
                      className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white"
                    >
                      Salvar Usuário
                    </button>
                  </div>
                </form>
              )}

              {editingUsr && (
                <form
                  onSubmit={handleSaveUserEdit}
                  className="rounded-xl border border-sky-300 dark:border-sky-800 p-4 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>Editando {editingUsr.name}</span>
                    <button type="button" onClick={() => setEditingUsr(null)}>
                      <X className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={editingUsr.name}
                      onChange={(e) =>
                        setEditingUsr({ ...editingUsr, name: e.target.value })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="email"
                      required
                      value={editingUsr.email}
                      onChange={(e) =>
                        setEditingUsr({ ...editingUsr, email: e.target.value })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={editingUsr.department}
                      onChange={(e) =>
                        setEditingUsr({
                          ...editingUsr,
                          department: e.target.value,
                        })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={editingUsr.jobTitle}
                      onChange={(e) =>
                        setEditingUsr({
                          ...editingUsr,
                          jobTitle: e.target.value,
                        })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingUsr.vip)}
                        onChange={(e) =>
                          setEditingUsr({ ...editingUsr, vip: e.target.checked })
                        }
                        className="rounded border-slate-300 text-sky-600"
                      />
                      Solicitante VIP
                    </label>
                    <button
                      type="submit"
                      className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white"
                    >
                      Salvar
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl border-slate-200 dark:border-slate-800">
                {companyUsers.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Nenhum usuário solicitante cadastrado ainda.
                  </div>
                ) : (
                  companyUsers.map((u) => (
                    <div
                      key={u.id}
                      className="p-3.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <UserAvatar user={u} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {u.name}
                            {u.vip && (
                              <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                                · VIP
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {u.jobTitle} · {u.department} · {u.email}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingUsr(u)}
                          className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteUserProfile(u.id);
                            onFeedback(`Usuário ${u.name} removido.`);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600"
                          title="Excluir usuário"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5. DADOS CADASTRAIS DA EMPRESA */}
        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-slate-500">Nome Fantasia</span>
                <input
                  type="text"
                  required
                  value={profileDraft.name}
                  onChange={(e) =>
                    setProfileDraft({ ...profileDraft, name: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Razão Social</span>
                <input
                  type="text"
                  value={profileDraft.legalName}
                  onChange={(e) =>
                    setProfileDraft({
                      ...profileDraft,
                      legalName: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">CNPJ</span>
                <input
                  type="text"
                  value={profileDraft.cnpj}
                  onChange={(e) =>
                    setProfileDraft({ ...profileDraft, cnpj: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Segmento</span>
                <input
                  type="text"
                  value={profileDraft.segment}
                  onChange={(e) =>
                    setProfileDraft({
                      ...profileDraft,
                      segment: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Status</span>
                <select
                  value={profileDraft.status}
                  onChange={(e) =>
                    setProfileDraft({
                      ...profileDraft,
                      status: e.target.value as ClientStatus,
                    })
                  }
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
              <label className="space-y-1">
                <span className="text-slate-500">E-mail Principal</span>
                <input
                  type="email"
                  value={profileDraft.primaryContactEmail}
                  onChange={(e) =>
                    setProfileDraft({
                      ...profileDraft,
                      primaryContactEmail: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">Gerente da Conta</span>
                <input
                  type="text"
                  value={profileDraft.accountManagerName}
                  onChange={(e) =>
                    setProfileDraft({
                      ...profileDraft,
                      accountManagerName: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-500">Janela de Atendimento</span>
                <input
                  type="text"
                  value={profileDraft.supportHours}
                  onChange={(e) =>
                    setProfileDraft({
                      ...profileDraft,
                      supportHours: e.target.value,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-slate-500">Observações Operacionais</span>
              <textarea
                rows={3}
                value={profileDraft.notes}
                onChange={(e) =>
                  setProfileDraft({ ...profileDraft, notes: e.target.value })
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
              />
            </label>
            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700"
              >
                <Save className="w-3.5 h-3.5" />
                Salvar Dados Cadastrais
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
