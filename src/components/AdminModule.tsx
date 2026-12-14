import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  Edit3,
  FileText,
  Layers,
  Mail,
  MessageSquare,
  Play,
  Plus,
  RotateCcw,
  Save,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type {
  AppModule,
  AutomationRule,
  BillingModel,
  CatalogItem,
  ClientCompany,
  ClientContract,
  ClientStatus,
  ContractStatus,
  PriorityLevel,
  ServiceTierLevel,
  SupportGroup,
  TicketStatus,
  TicketType,
  UserProfile,
} from '../types/itsm';
import {
  BILLING_MODEL_LABELS,
  CLIENT_STATUS_LABELS,
  CONTRACT_STATUS_LABELS,
  SERVICE_TIER_OPTIONS,
  TICKET_STATUS_LABELS,
  TICKET_TYPE_LABELS,
  formatCurrencyBrl,
} from '../utils/itil';
import { UserAvatar } from './UserAvatar';
import { ClientOnboardingModal } from './ClientOnboardingModal';
import { CompanyInnerAdminPanel } from './CompanyInnerAdminPanel';

interface AdminModuleProps {
  onNavigateModule?: (mod: AppModule) => void;
}

type AdminSection =
  | 'clients'
  | 'contracts'
  | 'slas'
  | 'catalog'
  | 'users_groups'
  | 'automation_system';

export function AdminModule({ onNavigateModule }: AdminModuleProps) {
  const {
    state,
    activeUser,
    setActiveUserId,
    deleteClientCompany,
    createClientContract,
    updateClientContract,
    deleteClientContract,
    updateContractSlaPolicy,
    applyTierSlaPresetToContract,
    updateSlaPolicy,
    createCatalogItem,
    updateCatalogItem,
    deleteCatalogItem,
    createUserProfile,
    updateUserProfile,
    deleteUserProfile,
    createSupportGroup,
    updateSupportGroup,
    toggleAutomationRule,
    createAutomationRule,
    deleteAutomationRule,
    createMacroTemplate,
    deleteMacroTemplate,
    runPlaybookSweepNow,
    createOnCallShift,
    resetDemoData,
    exportWorkspaceJson,
    importWorkspaceJson,
  } = useItsm();

  const [section, setSection] = useState<AdminSection>('clients');
  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // ============================================================================
  // 1. EMPRESAS CLIENTES (COM GESTÃO INTERNA COMPLETA)
  // ============================================================================
  const [clientSearch, setClientSearch] = useState('');
  const [managedClientId, setManagedClientId] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return state.clients;
    return state.clients.filter((c) =>
      `${c.code} ${c.name} ${c.legalName} ${c.cnpj} ${c.segment}`
        .toLowerCase()
        .includes(q)
    );
  }, [state.clients, clientSearch]);

  const managedClient = useMemo(
    () =>
      managedClientId
        ? state.clients.find((c) => c.id === managedClientId) ?? null
        : null,
    [state.clients, managedClientId]
  );

  // ============================================================================
  // 2. CONTRATOS & FATURAMENTO
  // ============================================================================
  const [contractClientFilter, setContractClientFilter] = useState<string>('all');
  const [editingContract, setEditingContract] = useState<ClientContract | null>(
    null
  );
  const [showNewContractForm, setShowNewContractForm] = useState(false);

  const [ctrClientId, setCtrClientId] = useState(state.clients[0]?.id ?? '');
  const [ctrTitle, setCtrTitle] = useState('');
  const [ctrTier, setCtrTier] = useState<ServiceTierLevel>('Ouro · 24x7');
  const [ctrBilling, setCtrBilling] = useState<BillingModel>('hybrid');
  const [ctrFee, setCtrFee] = useState(12500);
  const [ctrIncludedHours, setCtrIncludedHours] = useState(60);
  const [ctrExtraRate, setCtrExtraRate] = useState(210);
  const [ctrStart, setCtrStart] = useState(new Date().toISOString().slice(0, 10));
  const [ctrEnd, setCtrEnd] = useState(
    new Date(Date.now() + 365 * 24 * 3600_000).toISOString().slice(0, 10)
  );
  const [ctrAutoRenew, setCtrAutoRenew] = useState(true);
  const [ctrSummary, setCtrSummary] = useState('');

  const filteredContracts = useMemo(() => {
    if (contractClientFilter === 'all') return state.contracts;
    return state.contracts.filter((c) => c.clientId === contractClientFilter);
  }, [state.contracts, contractClientFilter]);

  const handleCreateContract = (e: React.FormEvent) => {
    e.preventDefault();
    const targetClientId = ctrClientId || state.clients[0]?.id;
    if (!targetClientId || !ctrTitle.trim()) return;
    const created = createClientContract({
      clientId: targetClientId,
      title: ctrTitle,
      serviceTier: ctrTier,
      billingModel: ctrBilling,
      monthlyFeeBrl: ctrFee,
      includedHoursPerMonth: ctrIncludedHours,
      extraHourRateBrl: ctrExtraRate,
      startDate: ctrStart,
      endDate: ctrEnd,
      autoRenew: ctrAutoRenew,
      serviceLevelsSummary: ctrSummary || `${ctrTier} · Contrato gerenciado`,
    });
    setCtrTitle('');
    setCtrSummary('');
    setShowNewContractForm(false);
    setFeedbackMsg(`Contrato ${created.code} criado e matriz SLA vinculada.`);
  };

  const handleSaveContractEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContract) return;
    updateClientContract(editingContract.id, editingContract);
    setFeedbackMsg(`Contrato ${editingContract.code} atualizado.`);
    setEditingContract(null);
  };

  // ============================================================================
  // 3. SLAS POR CONTRATO & GLOBAL
  // ============================================================================
  const [selectedSlaContractId, setSelectedSlaContractId] = useState<string>(
    state.contracts[0]?.id ?? ''
  );
  const activeSlaContract =
    state.contracts.find((c) => c.id === selectedSlaContractId) ??
    state.contracts[0] ??
    null;

  // ============================================================================
  // 4. CATÁLOGO DE SERVIÇOS (GLOBAL & POR CLIENTE)
  // ============================================================================
  const [catalogScopeFilter, setCatalogScopeFilter] = useState<string>('all');
  const [showNewCatalogForm, setShowNewCatalogForm] = useState(false);
  const [editingCatalog, setEditingCatalog] = useState<CatalogItem | null>(null);

  const [catClientId, setCatClientId] = useState<string>('global');
  const [catTitle, setCatTitle] = useState('');
  const [catCategory, setCatCategory] = useState('Acessos & Identidade');
  const [catDesc, setCatDesc] = useState('');
  const [catType, setCatType] = useState<TicketType>('request');
  const [catPriority, setCatPriority] = useState<PriorityLevel>('P3');
  const [catGroupId, setCatGroupId] = useState(state.groups[0]?.id ?? 'grp-n1');
  const [catSlaHours, setCatSlaHours] = useState(8);
  const [catRequiresApproval, setCatRequiresApproval] = useState(false);
  const [catFieldLabel, setCatFieldLabel] = useState(
    'Sistema / Recurso Solicitado'
  );

  const filteredCatalog = useMemo(() => {
    return state.catalog.filter((item) => {
      if (catalogScopeFilter === 'all') return true;
      if (catalogScopeFilter === 'global') return !item.clientId;
      return item.clientId === catalogScopeFilter;
    });
  }, [state.catalog, catalogScopeFilter]);

  const handleCreateCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catTitle.trim()) return;
    const created = createCatalogItem({
      clientId: catClientId === 'global' ? null : catClientId,
      title: catTitle.trim(),
      category: catCategory.trim() || 'Serviços Gerais',
      description: catDesc.trim() || 'Solicitação padronizada de atendimento.',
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
          label: 'Justificativa de Negócio',
          type: 'textarea',
          required: true,
          placeholder: 'Descreva o contexto da requisição...',
        },
      ],
    });
    setCatTitle('');
    setCatDesc('');
    setShowNewCatalogForm(false);
    setFeedbackMsg(`Item "${created.title}" adicionado ao catálogo.`);
  };

  const handleSaveCatalogEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCatalog) return;
    updateCatalogItem(editingCatalog.id, editingCatalog);
    setFeedbackMsg(`Item "${editingCatalog.title}" atualizado.`);
    setEditingCatalog(null);
  };

  // ============================================================================
  // 5. USUÁRIOS & GRUPOS SOLUCIONADORES
  // ============================================================================
  const [userRoleFilter, setUserRoleFilter] = useState<
    'all' | 'admin' | 'agent' | 'requester'
  >('all');
  const [showNewUserForm, setShowNewUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);

  const [usrName, setUsrName] = useState('');
  const [usrEmail, setUsrEmail] = useState('');
  const [usrRole, setUsrRole] = useState<'admin' | 'agent' | 'requester'>(
    'requester'
  );
  const [usrClientId, setUsrClientId] = useState<string>(
    state.clients[0]?.id ?? ''
  );
  const [usrGroupId, setUsrGroupId] = useState<string>(
    state.groups[0]?.id ?? 'grp-n1'
  );
  const [usrDept, setUsrDept] = useState('');
  const [usrJob, setUsrJob] = useState('');
  const [usrVip, setUsrVip] = useState(false);

  const [showNewGroupForm, setShowNewGroupForm] = useState(false);
  const [grpName, setGrpName] = useState('');
  const [grpLevel, setGrpLevel] = useState<SupportGroup['level']>('N2');
  const [grpDesc, setGrpDesc] = useState('');
  const [grpLeadId, setGrpLeadId] = useState(
    state.users.find((u) => u.role !== 'requester')?.id ?? state.users[0]?.id ?? ''
  );

  const filteredUsers = useMemo(() => {
    if (userRoleFilter === 'all') return state.users;
    return state.users.filter((u) => u.role === userRoleFilter);
  }, [state.users, userRoleFilter]);

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!usrName.trim() || !usrEmail.trim()) return;
    const created = createUserProfile({
      name: usrName.trim(),
      email: usrEmail.trim().toLowerCase(),
      role: usrRole,
      clientId: usrRole === 'requester' ? usrClientId || null : null,
      groupId: usrRole !== 'requester' ? usrGroupId : undefined,
      department: usrDept.trim() || 'Operações',
      jobTitle: usrJob.trim() || (usrRole === 'requester' ? 'Solicitante' : 'Analista'),
      vip: usrVip,
    });
    setUsrName('');
    setUsrEmail('');
    setUsrDept('');
    setUsrJob('');
    setUsrVip(false);
    setShowNewUserForm(false);
    setFeedbackMsg(`Usuário ${created.name} cadastrado com sucesso.`);
  };

  const handleSaveUserEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    updateUserProfile(editingUser.id, editingUser);
    setFeedbackMsg(`Perfil de ${editingUser.name} atualizado.`);
    setEditingUser(null);
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!grpName.trim()) return;
    const created = createSupportGroup({
      name: grpName.trim(),
      level: grpLevel,
      description: grpDesc.trim() || 'Equipe técnica especializada',
      leadId: grpLeadId,
    });
    setGrpName('');
    setGrpDesc('');
    setShowNewGroupForm(false);
    setFeedbackMsg(`Grupo solucionador "${created.name}" criado.`);
  };

  // ============================================================================
  // 6. AUTOMAÇÕES, PLAYBOOKS, PLANTÃO & SISTEMA
  // ============================================================================
  const [ruleName, setRuleName] = useState('');
  const [ruleTriggerEvent, setRuleTriggerEvent] = useState<
    NonNullable<AutomationRule['triggerEvent']>
  >('ticket_created');
  const [condField, setCondField] = useState<'keyword' | 'category' | 'channel'>(
    'keyword'
  );
  const [condValue, setCondValue] = useState('');
  const [targetGroupId, setTargetGroupId] = useState(
    state.groups[0]?.id ?? 'grp-n1'
  );
  const [targetPriority, setTargetPriority] = useState<PriorityLevel | ''>('');
  const [actionNote, setActionNote] = useState('');

  const [onCallGroupId, setOnCallGroupId] = useState(
    state.groups[1]?.id ?? state.groups[0]?.id ?? 'grp-n2'
  );
  const [onCallRotationName, setOnCallRotationName] = useState('');
  const [onCallPrimaryId, setOnCallPrimaryId] = useState(
    state.users.find((u) => u.role !== 'requester')?.id ?? state.users[0]?.id ?? ''
  );
  const [onCallBackupId, setOnCallBackupId] = useState(
    state.users.find((u) => u.role !== 'requester')?.id ?? state.users[0]?.id ?? ''
  );
  const [onCallPhone, setOnCallPhone] = useState('+55 (11) 99800-4400');

  const [macTitle, setMacTitle] = useState('');
  const [macCategory, setMacCategory] = useState('Atendimento N1');
  const [macBody, setMacBody] = useState('');
  const [macStatus, setMacStatus] = useState<TicketStatus | ''>('');
  const [macInternal, setMacInternal] = useState(false);

  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim() || !condValue.trim()) return;
    createAutomationRule({
      name: ruleName.trim(),
      active: true,
      triggerEvent: ruleTriggerEvent,
      conditionField: condField,
      conditionValue: condValue.trim(),
      targetGroupId,
      targetPriority: targetPriority || undefined,
      actionAddInternalNote: actionNote.trim() || undefined,
    });
    setRuleName('');
    setCondValue('');
    setActionNote('');
    setFeedbackMsg('Playbook orientado a eventos ativado no motor operacional.');
  };

  const handleCreateMacro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!macTitle.trim() || !macBody.trim()) return;
    const created = createMacroTemplate({
      title: macTitle.trim(),
      category: macCategory.trim() || 'Geral',
      body: macBody.trim(),
      setStatus: macStatus || undefined,
      isInternal: macInternal,
    });
    setMacTitle('');
    setMacBody('');
    setMacStatus('');
    setMacInternal(false);
    setFeedbackMsg(`Macro "${created.title}" adicionada ao atendimento.`);
  };

  const handleExport = () => {
    const json = exportWorkspaceJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vertice-itsm-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedbackMsg('Snapshot completo exportado em JSON.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = importWorkspaceJson(String(reader.result ?? ''));
      if (ok) {
        setErrorMsg('');
        setFeedbackMsg('Configurações e dados restaurados a partir do JSON.');
      } else {
        setErrorMsg('Arquivo JSON inválido ou incompatível com o Vértice ITSM.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const totalMrr = useMemo(
    () =>
      state.contracts
        .filter((c) => c.status === 'active' || c.status === 'renewing')
        .reduce((acc, c) => acc + c.monthlyFeeBrl, 0),
    [state.contracts]
  );

  return (
    <div className="space-y-6">
      {/* Mensagens de Retorno */}
      {feedbackMsg && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg('')}
            className="underline shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-xs text-red-900 dark:text-red-200">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="underline shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Resumo Rápido da Plataforma */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Empresas Clientes
          </div>
          <div className="mt-1 text-xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {state.clients.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Contratos · MRR
          </div>
          <div className="mt-1 text-xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {state.contracts.length}{' '}
            <span className="text-xs font-mono font-medium text-emerald-600 dark:text-emerald-400">
              · {formatCurrencyBrl(totalMrr)}
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Itens de Catálogo
          </div>
          <div className="mt-1 text-xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {state.catalog.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Usuários & Equipes
          </div>
          <div className="mt-1 text-xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {state.users.length} / {state.groups.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Regras & Macros
          </div>
          <div className="mt-1 text-xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {state.automations.length} / {state.macros.length}
          </div>
        </div>
      </section>

      {/* Navegação por Submódulos Administrativos */}
      <div
        role="tablist"
        aria-label="Seções de Administração"
        className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        {(
          [
            {
              id: 'clients',
              label: 'Empresas Clientes',
              icon: Building2,
            },
            {
              id: 'contracts',
              label: 'Contratos & Faturamento',
              icon: FileText,
            },
            {
              id: 'slas',
              label: 'Níveis de Serviço & SLAs',
              icon: SlidersHorizontal,
            },
            {
              id: 'catalog',
              label: 'Catálogo de Serviços',
              icon: ShoppingBag,
            },
            {
              id: 'users_groups',
              label: 'Usuários & Equipes',
              icon: Users,
            },
            {
              id: 'automation_system',
              label: 'Automações, Macros & Sistema',
              icon: Zap,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSection(tab.id);
                setConfirmDeleteKey(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: EMPRESAS CLIENTES                                              */}
      {/* ===================================================================== */}
      {section === 'clients' && (
        <section className="space-y-4">
          {managedClient ? (
            <CompanyInnerAdminPanel
              client={managedClient}
              onBack={() => setManagedClientId(null)}
              onFeedback={(msg) => setFeedbackMsg(msg)}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Filtrar por nome, código ou CNPJ..."
                  className="w-64 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                />

                <button
                  type="button"
                  onClick={() => setOnboardingOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Cadastrar Empresa Cliente
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4">Empresa</th>
                        <th className="py-2.5 px-4">Nível & Contratos</th>
                        <th className="py-2.5 px-4">Catálogo, Usuários & Equipes</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                      {filteredClients.map((client) => {
                        const delKey = `cli-${client.id}`;
                        const cContracts = state.contracts.filter(
                          (ctr) => ctr.clientId === client.id
                        );
                        const cMrr = cContracts.reduce(
                          (acc, c) => acc + c.monthlyFeeBrl,
                          0
                        );
                        const cUsersCount = state.users.filter(
                          (u) => u.clientId === client.id
                        ).length;
                        const cCatCount = state.catalog.filter(
                          (i) => i.clientId === client.id
                        ).length;
                        const cTeamsCount = (client.dedicatedGroupIds ?? []).length;

                        return (
                          <tr
                            key={client.id}
                            onClick={() => setManagedClientId(client.id)}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {client.name}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {client.code} · {client.cnpj} · {client.segment}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="text-slate-800 dark:text-slate-200">
                                {client.serviceTier}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {cContracts.length} contrato(s) ·{' '}
                                {formatCurrencyBrl(cMrr)}/mês
                              </div>
                            </td>
                            <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums">
                              {cCatCount} item(ns) catálogo · {cUsersCount}{' '}
                              usuário(s) · {cTeamsCount} equipe(s)
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`font-medium ${
                                  client.status === 'active'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : client.status === 'onboarding'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-red-600 dark:text-red-400'
                                }`}
                              >
                                {CLIENT_STATUS_LABELS[client.status]}
                              </span>
                            </td>
                            <td
                              className="py-3 px-4 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setManagedClientId(client.id)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  Configurar Empresa
                                </button>
                                {confirmDeleteKey === delKey ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      deleteClientCompany(client.id);
                                      setConfirmDeleteKey(null);
                                      setFeedbackMsg(
                                        `Empresa ${client.name} removida da base.`
                                      );
                                    }}
                                    className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                                  >
                                    Confirmar Exclusão
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(delKey)}
                                    className="rounded-md p-1.5 text-slate-400 hover:text-red-600"
                                    title="Excluir empresa"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: CONTRATOS & FATURAMENTO                                        */}
      {/* ===================================================================== */}
      {section === 'contracts' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={contractClientFilter}
              onChange={(e) => setContractClientFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <option value="all">
                Todos os Clientes ({state.contracts.length} contratos)
              </option>
              {state.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowNewContractForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {showNewContractForm ? 'Cancelar' : 'Novo Contrato'}
            </button>
          </div>

          {showNewContractForm && (
            <form
              onSubmit={handleCreateContract}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Cadastrar Novo Contrato & SLA Dedicado
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">Empresa Cliente</span>
                  <select
                    value={ctrClientId}
                    onChange={(e) => setCtrClientId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-500">Título do Contrato *</span>
                  <input
                    type="text"
                    required
                    value={ctrTitle}
                    onChange={(e) => setCtrTitle(e.target.value)}
                    placeholder="Ex: Sustentação Cloud AWS & N1/N2"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Nível de Serviço (SLA)</span>
                  <select
                    value={ctrTier}
                    onChange={(e) =>
                      setCtrTier(e.target.value as ServiceTierLevel)
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {SERVICE_TIER_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Modelo de Cobrança</span>
                  <select
                    value={ctrBilling}
                    onChange={(e) =>
                      setCtrBilling(e.target.value as BillingModel)
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(Object.keys(BILLING_MODEL_LABELS) as BillingModel[]).map(
                      (m) => (
                        <option key={m} value={m}>
                          {BILLING_MODEL_LABELS[m]}
                        </option>
                      )
                    )}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Mensalidade (R$)</span>
                  <input
                    type="number"
                    min={0}
                    value={ctrFee}
                    onChange={(e) => setCtrFee(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Franquia (h/mês)</span>
                  <input
                    type="number"
                    min={0}
                    value={ctrIncludedHours}
                    onChange={(e) => setCtrIncludedHours(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Hora Excedente (R$)</span>
                  <input
                    type="number"
                    min={0}
                    value={ctrExtraRate}
                    onChange={(e) => setCtrExtraRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Início / Término</span>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={ctrStart}
                      onChange={(e) => setCtrStart(e.target.value)}
                      className="w-1/2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-mono"
                    />
                    <input
                      type="date"
                      value={ctrEnd}
                      onChange={(e) => setCtrEnd(e.target.value)}
                      className="w-1/2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-mono"
                    />
                  </div>
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ctrAutoRenew}
                    onChange={(e) => setCtrAutoRenew(e.target.checked)}
                    className="rounded border-slate-300 text-sky-600"
                  />
                  Renovação automática ao término da vigência
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Criar Contrato
                </button>
              </div>
            </form>
          )}

          {editingContract && (
            <form
              onSubmit={handleSaveContractEdit}
              className="rounded-xl border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Editando Contrato · {editingContract.code}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingContract(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-500">Título do Contrato</span>
                  <input
                    type="text"
                    required
                    value={editingContract.title}
                    onChange={(e) =>
                      setEditingContract({
                        ...editingContract,
                        title: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Status</span>
                  <select
                    value={editingContract.status}
                    onChange={(e) =>
                      setEditingContract({
                        ...editingContract,
                        status: e.target.value as ContractStatus,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(
                      Object.keys(CONTRACT_STATUS_LABELS) as ContractStatus[]
                    ).map((st) => (
                      <option key={st} value={st}>
                        {CONTRACT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Modelo de Cobrança</span>
                  <select
                    value={editingContract.billingModel}
                    onChange={(e) =>
                      setEditingContract({
                        ...editingContract,
                        billingModel: e.target.value as BillingModel,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(Object.keys(BILLING_MODEL_LABELS) as BillingModel[]).map(
                      (m) => (
                        <option key={m} value={m}>
                          {BILLING_MODEL_LABELS[m]}
                        </option>
                      )
                    )}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Mensalidade (R$)</span>
                  <input
                    type="number"
                    min={0}
                    value={editingContract.monthlyFeeBrl}
                    onChange={(e) =>
                      setEditingContract({
                        ...editingContract,
                        monthlyFeeBrl: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Franquia (h/mês)</span>
                  <input
                    type="number"
                    min={0}
                    value={editingContract.includedHoursPerMonth}
                    onChange={(e) =>
                      setEditingContract({
                        ...editingContract,
                        includedHoursPerMonth: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Baseline Horas Consumidas</span>
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    value={editingContract.consumedHoursBaseline}
                    onChange={(e) =>
                      setEditingContract({
                        ...editingContract,
                        consumedHoursBaseline: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Hora Excedente (R$)</span>
                  <input
                    type="number"
                    min={0}
                    value={editingContract.extraHourRateBrl}
                    onChange={(e) =>
                      setEditingContract({
                        ...editingContract,
                        extraHourRateBrl: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Vigência</span>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={editingContract.startDate}
                      onChange={(e) =>
                        setEditingContract({
                          ...editingContract,
                          startDate: e.target.value,
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-mono"
                    />
                    <input
                      type="date"
                      value={editingContract.endDate}
                      onChange={(e) =>
                        setEditingContract({
                          ...editingContract,
                          endDate: e.target.value,
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 font-mono"
                    />
                  </div>
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingContract(null)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white hover:bg-sky-700"
                >
                  <Save className="w-3.5 h-3.5" />
                  Salvar Contrato
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Contrato & Cliente</th>
                    <th className="py-2.5 px-4">Modelo / Nível</th>
                    <th className="py-2.5 px-4 text-right">Mensalidade</th>
                    <th className="py-2.5 px-4 text-right">Franquia</th>
                    <th className="py-2.5 px-4">Vigência & Status</th>
                    <th className="py-2.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                  {filteredContracts.map((ctr) => {
                    const client = state.clients.find(
                      (c) => c.id === ctr.clientId
                    );
                    const delKey = `ctr-${ctr.id}`;
                    return (
                      <tr
                        key={ctr.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {ctr.title}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            <span className="font-mono">{ctr.code}</span> ·{' '}
                            {client?.name ?? 'Cliente'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800 dark:text-slate-200">
                            {ctr.serviceTier}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {BILLING_MODEL_LABELS[ctr.billingModel]}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrencyBrl(ctr.monthlyFeeBrl)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {ctr.includedHoursPerMonth}h (+
                          {formatCurrencyBrl(ctr.extraHourRateBrl)}/h)
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {ctr.startDate} → {ctr.endDate}
                          </div>
                          <div className="text-[11px] font-medium text-sky-600 dark:text-sky-400">
                            {CONTRACT_STATUS_LABELS[ctr.status]}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingContract(ctr)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="w-3 h-3" />
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSlaContractId(ctr.id);
                                setSection('slas');
                              }}
                              className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30"
                            >
                              SLA
                            </button>
                            {confirmDeleteKey === delKey ? (
                              <button
                                type="button"
                                onClick={() => {
                                  deleteClientContract(ctr.id);
                                  setConfirmDeleteKey(null);
                                  setFeedbackMsg(
                                    `Contrato ${ctr.code} excluído.`
                                  );
                                }}
                                className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(delKey)}
                                className="rounded-md p-1.5 text-slate-400 hover:text-red-600"
                                title="Excluir contrato"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: NÍVEIS DE SERVIÇO & SLAs (CONTRATUAL + GLOBAL)                 */}
      {/* ===================================================================== */}
      {section === 'slas' && (
        <div className="space-y-6">
          {/* SLA Dedicado por Contrato */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Matriz SLA Dedicada por Contrato de Cliente
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Selecione um contrato para aplicar um nível padrão ou ajustar tempos exatos de 1ª resposta e resolução
                </p>
              </div>
              <select
                value={activeSlaContract?.id ?? ''}
                onChange={(e) => setSelectedSlaContractId(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium"
              >
                {state.contracts.map((c) => {
                  const cli = state.clients.find((cl) => cl.id === c.clientId);
                  return (
                    <option key={c.id} value={c.id}>
                      {cli?.name ?? 'Cliente'} · {c.code} ({c.serviceTier})
                    </option>
                  );
                })}
              </select>
            </div>

            {activeSlaContract && (
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-3 text-xs">
                  <span>
                    Aplicar modelo de nível ao contrato{' '}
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
                          setFeedbackMsg(
                            `Nível "${tier}" aplicado ao contrato ${activeSlaContract.code}.`
                          );
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium border transition-colors ${
                          activeSlaContract.serviceTier === tier
                            ? 'border-sky-600 bg-sky-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4">Prioridade</th>
                        <th className="py-2.5 px-4">1ª Resposta (min)</th>
                        <th className="py-2.5 px-4">Resolução (min)</th>
                        <th className="py-2.5 px-4">Calendário de Cobertura</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                      {activeSlaContract.slaPolicies.map((pol) => (
                        <tr key={pol.priority}>
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                            {pol.label}
                          </td>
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
                              className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono tabular-nums"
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
                              className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono tabular-nums"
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
                              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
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
          </section>

          {/* Políticas Globais Padrão */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Política Global Padrão (Fallback sem Contrato)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Aplicada quando um chamado for registrado sem contrato específico associado
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Prioridade</th>
                    <th className="py-2.5 px-4">1ª Resposta (min)</th>
                    <th className="py-2.5 px-4">Resolução (min)</th>
                    <th className="py-2.5 px-4">Calendário</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                  {state.slaPolicies.map((pol) => (
                    <tr key={pol.priority}>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                        {pol.label}
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="number"
                          min={5}
                          value={pol.responseMinutes}
                          onChange={(e) =>
                            updateSlaPolicy(pol.priority, {
                              responseMinutes: Math.max(
                                5,
                                Number(e.target.value)
                              ),
                            })
                          }
                          className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono tabular-nums"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="number"
                          min={15}
                          value={pol.resolutionMinutes}
                          onChange={(e) =>
                            updateSlaPolicy(pol.priority, {
                              resolutionMinutes: Math.max(
                                15,
                                Number(e.target.value)
                              ),
                            })
                          }
                          className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-mono tabular-nums"
                        />
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={pol.coverage}
                          onChange={(e) =>
                            updateSlaPolicy(pol.priority, {
                              coverage: e.target.value as typeof pol.coverage,
                            })
                          }
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs"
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
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: CATÁLOGO DE SERVIÇOS (GLOBAL & POR CLIENTE)                    */}
      {/* ===================================================================== */}
      {section === 'catalog' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={catalogScopeFilter}
              onChange={(e) => setCatalogScopeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium"
            >
              <option value="all">
                Todo o Catálogo ({state.catalog.length} itens)
              </option>
              <option value="global">Apenas Itens Globais (Padrão)</option>
              {state.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  Exclusivos · {c.code} {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowNewCatalogForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {showNewCatalogForm ? 'Cancelar' : 'Novo Item de Catálogo'}
            </button>
          </div>

          {showNewCatalogForm && (
            <form
              onSubmit={handleCreateCatalog}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Publicar Novo Serviço no Catálogo
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">Escopo (Global ou Cliente)</span>
                  <select
                    value={catClientId}
                    onChange={(e) => setCatClientId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="global">Catálogo Global (Todos os clientes)</option>
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        Exclusivo: {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Nome do Serviço *</span>
                  <input
                    type="text"
                    required
                    value={catTitle}
                    onChange={(e) => setCatTitle(e.target.value)}
                    placeholder="Ex: Liberação de VPN IPSec"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Categoria</span>
                  <input
                    type="text"
                    value={catCategory}
                    onChange={(e) => setCatCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Tipo ITIL</span>
                  <select
                    value={catType}
                    onChange={(e) => setCatType(e.target.value as TicketType)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    {(Object.keys(TICKET_TYPE_LABELS) as TicketType[]).map(
                      (tp) => (
                        <option key={tp} value={tp}>
                          {TICKET_TYPE_LABELS[tp]}
                        </option>
                      )
                    )}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Prioridade & Grupo</span>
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
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">SLA Estimado (horas)</span>
                  <input
                    type="number"
                    min={1}
                    value={catSlaHours}
                    onChange={(e) => setCatSlaHours(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={catFieldLabel}
                  onChange={(e) => setCatFieldLabel(e.target.value)}
                  placeholder="Rótulo do campo principal do formulário"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Descrição clara do serviço..."
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={catRequiresApproval}
                    onChange={(e) => setCatRequiresApproval(e.target.checked)}
                    className="rounded border-slate-300 text-sky-600"
                  />
                  Exige aprovação prévia antes do atendimento
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white hover:bg-sky-700"
                >
                  Publicar Item
                </button>
              </div>
            </form>
          )}

          {editingCatalog && (
            <form
              onSubmit={handleSaveCatalogEdit}
              className="rounded-xl border border-sky-300 dark:border-sky-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">
                  Editando Item · {editingCatalog.title}
                </span>
                <button
                  type="button"
                  onClick={() => setEditingCatalog(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-slate-500">Título</span>
                  <input
                    type="text"
                    required
                    value={editingCatalog.title}
                    onChange={(e) =>
                      setEditingCatalog({
                        ...editingCatalog,
                        title: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">Cliente / Escopo</span>
                  <select
                    value={editingCatalog.clientId ?? 'global'}
                    onChange={(e) =>
                      setEditingCatalog({
                        ...editingCatalog,
                        clientId:
                          e.target.value === 'global' ? null : e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="global">Global (Todos)</option>
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">SLA (horas)</span>
                  <input
                    type="number"
                    min={1}
                    value={editingCatalog.slaHours}
                    onChange={(e) =>
                      setEditingCatalog({
                        ...editingCatalog,
                        slaHours: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-slate-500">Descrição</span>
                  <input
                    type="text"
                    value={editingCatalog.description}
                    onChange={(e) =>
                      setEditingCatalog({
                        ...editingCatalog,
                        description: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </label>
                <label className="flex items-center gap-2 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingCatalog.requiresApproval}
                    onChange={(e) =>
                      setEditingCatalog({
                        ...editingCatalog,
                        requiresApproval: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 text-sky-600"
                  />
                  Exige aprovação
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCatalog(null)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white hover:bg-sky-700"
                >
                  <Save className="w-3.5 h-3.5" />
                  Salvar Item
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Serviço</th>
                    <th className="py-2.5 px-4">Escopo</th>
                    <th className="py-2.5 px-4">Tipo / Prioridade</th>
                    <th className="py-2.5 px-4">SLA / Aprovação</th>
                    <th className="py-2.5 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                  {filteredCatalog.map((item) => {
                    const cli = item.clientId
                      ? state.clients.find((c) => c.id === item.clientId)
                      : null;
                    const grp = state.groups.find(
                      (g) => g.id === item.defaultGroupId
                    );
                    const delKey = `cat-${item.id}`;
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-[320px]">
                            {item.category} · {item.description}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {cli ? (
                            <span className="font-medium text-sky-700 dark:text-sky-400">
                              {cli.code} · {cli.name}
                            </span>
                          ) : (
                            <span className="text-slate-500">Global</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-700 dark:text-slate-300">
                          {TICKET_TYPE_LABELS[item.defaultType]} ·{' '}
                          {item.defaultPriority} · {grp?.level ?? 'N1'}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                          {item.slaHours}h ·{' '}
                          {item.requiresApproval ? 'Com aprovação' : 'Direto'}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingCatalog(item)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="w-3 h-3" />
                              Editar
                            </button>
                            {confirmDeleteKey === delKey ? (
                              <button
                                type="button"
                                onClick={() => {
                                  deleteCatalogItem(item.id);
                                  setConfirmDeleteKey(null);
                                  setFeedbackMsg(
                                    `Item "${item.title}" removido do catálogo.`
                                  );
                                }}
                                className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(delKey)}
                                className="rounded-md p-1.5 text-slate-400 hover:text-red-600"
                                title="Excluir item"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: USUÁRIOS & EQUIPES SOLUCIONADORAS                              */}
      {/* ===================================================================== */}
      {section === 'users_groups' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Usuários */}
          <section className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Usuários, Analistas & Solicitantes de Clientes
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cadastre operadores internos ou colaboradores das empresas clientes e alterne o perfil ativo para simular acessos
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewUserForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
              >
                <Plus className="w-3.5 h-3.5" />
                {showNewUserForm ? 'Cancelar' : 'Novo Usuário'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `Todos (${state.users.length})` },
                  { id: 'admin', label: 'Administradores' },
                  { id: 'agent', label: 'Analistas Internos' },
                  { id: 'requester', label: 'Solicitantes de Clientes' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setUserRoleFilter(f.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    userRoleFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-slate-700'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {showNewUserForm && (
              <form
                onSubmit={handleCreateUser}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs"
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
                  <select
                    value={usrRole}
                    onChange={(e) =>
                      setUsrRole(e.target.value as UserProfile['role'])
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  >
                    <option value="requester">Solicitante de Empresa Cliente</option>
                    <option value="agent">Analista Solucionador (Interno)</option>
                    <option value="admin">Administrador / Gestor</option>
                  </select>
                  {usrRole === 'requester' ? (
                    <select
                      value={usrClientId}
                      onChange={(e) => setUsrClientId(e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    >
                      {state.clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          Empresa: {c.code} · {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={usrGroupId}
                      onChange={(e) => setUsrGroupId(e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                    >
                      {state.groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          Grupo: {g.level} · {g.name}
                        </option>
                      ))}
                    </select>
                  )}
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
                    Usuário VIP (Atendimento prioritário)
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-4 py-1.5 font-semibold text-white hover:bg-sky-700"
                  >
                    Salvar Usuário
                  </button>
                </div>
              </form>
            )}

            {editingUser && (
              <form
                onSubmit={handleSaveUserEdit}
                className="rounded-lg border border-sky-300 dark:border-sky-800 p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between font-semibold">
                  <span>Editando Usuário · {editingUser.name}</span>
                  <button type="button" onClick={() => setEditingUser(null)}>
                    <X className="w-4 h-4 text-slate-400" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={editingUser.name}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, name: e.target.value })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="email"
                    required
                    value={editingUser.email}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, email: e.target.value })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={editingUser.jobTitle}
                    onChange={(e) =>
                      setEditingUser({ ...editingUser, jobTitle: e.target.value })
                    }
                    placeholder="Cargo"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                  <input
                    type="text"
                    value={editingUser.department}
                    onChange={(e) =>
                      setEditingUser({
                        ...editingUser,
                        department: e.target.value,
                      })
                    }
                    placeholder="Departamento"
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingUser.vip)}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, vip: e.target.checked })
                      }
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Atendimento VIP
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white"
                  >
                    Salvar Perfil
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl border-slate-200 dark:border-slate-800">
              {filteredUsers.map((u) => {
                const isActive = u.id === activeUser.id;
                const cli = u.clientId
                  ? state.clients.find((c) => c.id === u.clientId)
                  : null;
                const grp = u.groupId
                  ? state.groups.find((g) => g.id === u.groupId)
                  : null;
                return (
                  <div
                    key={u.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar user={u} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {u.name}
                          {u.vip && (
                            <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                              · VIP
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {u.jobTitle} · {u.email} ·{' '}
                          {cli
                            ? `Cliente: ${cli.name}`
                            : grp
                              ? `Equipe: ${grp.level}`
                              : u.department}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingUser(u)}
                        className="rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveUserId(u.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap ${
                          isActive
                            ? 'bg-sky-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isActive ? 'Ativo' : 'Assumir'}
                      </button>
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => {
                            deleteUserProfile(u.id);
                            setFeedbackMsg(`Usuário ${u.name} removido.`);
                          }}
                          className="p-1 text-slate-400 hover:text-red-600"
                          title="Excluir usuário"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Grupos Solucionadores */}
          <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-sky-600" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Grupos Solucionadores
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewGroupForm((v) => !v)}
                className="text-xs font-medium text-sky-600 hover:text-sky-700"
              >
                {showNewGroupForm ? 'Cancelar' : '+ Novo Grupo'}
              </button>
            </div>

            {showNewGroupForm && (
              <form
                onSubmit={handleCreateGroup}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 space-y-2.5 text-xs"
              >
                <input
                  type="text"
                  required
                  value={grpName}
                  onChange={(e) => setGrpName(e.target.value)}
                  placeholder="Nome da equipe..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <div className="flex gap-2">
                  <select
                    value={grpLevel}
                    onChange={(e) =>
                      setGrpLevel(e.target.value as SupportGroup['level'])
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="N1">N1</option>
                    <option value="N2">N2</option>
                    <option value="N3">N3</option>
                    <option value="SecOps">SecOps</option>
                    <option value="CAB">CAB</option>
                  </select>
                  <select
                    value={grpLeadId}
                    onChange={(e) => setGrpLeadId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    {state.users
                      .filter((u) => u.role !== 'requester')
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          Líder: {u.name}
                        </option>
                      ))}
                  </select>
                </div>
                <input
                  type="text"
                  value={grpDesc}
                  onChange={(e) => setGrpDesc(e.target.value)}
                  placeholder="Escopo técnico..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-sky-600 py-1.5 font-semibold text-white hover:bg-sky-700"
                >
                  Criar Grupo
                </button>
              </form>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.groups.map((grp) => {
                const lead = state.users.find((u) => u.id === grp.leadId);
                return (
                  <div key={grp.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {grp.name}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        {grp.level}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {grp.description}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span>Líder: {lead?.name ?? 'Não definido'}</span>
                      <select
                        aria-label={`Líder de ${grp.name}`}
                        value={grp.leadId}
                        onChange={(e) =>
                          updateSupportGroup(grp.id, { leadId: e.target.value })
                        }
                        className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-0.5 text-[11px]"
                      >
                        {state.users
                          .filter((u) => u.role !== 'requester')
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 6: PLAYBOOKS ORIENTADOS A EVENTOS, PLANTÃO, MACROS & SISTEMA     */}
      {/* ===================================================================== */}
      {section === 'automation_system' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Playbooks & Roteamento */}
          <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-sky-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Playbooks & Roteamento Orientado a Eventos
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Regras em tempo de criação e varreduras proativas de SLA, ociosidade e GRC
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const executed = runPlaybookSweepNow();
                  setFeedbackMsg(
                    executed > 0
                      ? `Varredura concluída: ${executed} ação(ões) de playbook executada(s).`
                      : 'Varredura concluída: nenhuma pendência nova para escalonamento no momento.'
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/40 px-3 py-1.5 text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:bg-cyan-100"
              >
                <Play className="w-3.5 h-3.5" />
                Executar Varredura Agora
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
              {state.automations.map((rule) => {
                const targetGrp = state.groups.find(
                  (g) => g.id === rule.targetGroupId
                );
                return (
                  <div
                    key={rule.id}
                    className="p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {rule.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        Gatilho: <span className="font-mono">{rule.triggerEvent ?? 'ticket_created'}</span> ·{' '}
                        {rule.conditionField} contém "{rule.conditionValue}" →{' '}
                        {targetGrp?.level} · {rule.executionsCount} execuções
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleAutomationRule(rule.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium border ${
                          rule.active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                        }`}
                      >
                        {rule.active ? 'Ativa' : 'Pausada'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteAutomationRule(rule.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Remover regra"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleAddRule}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs"
            >
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                Novo Playbook / Regra de Automação
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Nome do playbook..."
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <select
                  value={ruleTriggerEvent}
                  onChange={(e) =>
                    setRuleTriggerEvent(
                      e.target.value as NonNullable<AutomationRule['triggerEvent']>
                    )
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="ticket_created">Na abertura do chamado</option>
                  <option value="sla_risk">Risco de SLA (≥75%)</option>
                  <option value="sla_breached">SLA Violado</option>
                  <option value="idle_4h">Chamado parado &gt;4h</option>
                  <option value="exception_expiring">Exceção GRC expirando</option>
                </select>
              </div>
              <div className="flex gap-2">
                <select
                  value={condField}
                  onChange={(e) =>
                    setCondField(e.target.value as typeof condField)
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5"
                >
                  <option value="keyword">Palavra-chave</option>
                  <option value="category">Categoria</option>
                  <option value="channel">Canal</option>
                </select>
                <input
                  type="text"
                  required
                  value={condValue}
                  onChange={(e) => setCondValue(e.target.value)}
                  placeholder="Condição ou * para todos..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
              </div>
              <input
                type="text"
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Nota interna automática (opcional)..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
              />
              <div className="flex flex-wrap gap-2">
                <select
                  value={targetGroupId}
                  onChange={(e) => setTargetGroupId(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  {state.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      Grupo: {g.name}
                    </option>
                  ))}
                </select>
                <select
                  value={targetPriority}
                  onChange={(e) =>
                    setTargetPriority(e.target.value as PriorityLevel | '')
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  <option value="">Manter prioridade</option>
                  <option value="P1">Forçar P1</option>
                  <option value="P2">Forçar P2</option>
                  <option value="P3">Forçar P3</option>
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 font-semibold text-white"
                >
                  Criar Playbook
                </button>
              </div>
            </form>

            {/* Escalas de Plantão (On-Call) */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-cyan-600" />
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Escalas de Plantão (On-Call 24×7)
                </h3>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
                {state.onCallShifts.map((sh) => {
                  const grp = state.groups.find((g) => g.id === sh.groupId);
                  const pri = state.users.find((u) => u.id === sh.primaryUserId);
                  return (
                    <div key={sh.id} className="p-2.5 text-xs flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {sh.notes || grp?.name || 'Escala de Plantão'} · {grp?.level}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Titular: {pri?.name ?? '-'} · {sh.contactChannel}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!onCallRotationName.trim()) return;
                  createOnCallShift({
                    groupId: onCallGroupId,
                    primaryUserId: onCallPrimaryId,
                    secondaryUserId: onCallBackupId,
                    startDate: new Date().toISOString().slice(0, 10),
                    endDate: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
                    contactChannel: onCallPhone.trim() || '+55 (11) 99800-4400',
                    notes: onCallRotationName.trim(),
                  });
                  setOnCallRotationName('');
                  setFeedbackMsg('Nova escala de plantão publicada no Portal.');
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs"
              >
                <input
                  type="text"
                  required
                  value={onCallRotationName}
                  onChange={(e) => setOnCallRotationName(e.target.value)}
                  placeholder="Nome da escala (ex: Plantão N3 Semana 51)"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <select
                  value={onCallGroupId}
                  onChange={(e) => setOnCallGroupId(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  {state.groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                <select
                  value={onCallPrimaryId}
                  onChange={(e) => setOnCallPrimaryId(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                >
                  {state.users
                    .filter((u) => u.role !== 'requester')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        Titular: {u.name}
                      </option>
                    ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={onCallPhone}
                    onChange={(e) => setOnCallPhone(e.target.value)}
                    placeholder="Telefone plantão"
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-cyan-600 px-3 py-1.5 font-semibold text-white hover:bg-cyan-700"
                  >
                    + Escala
                  </button>
                </div>
              </form>
            </div>
          </section>

          {/* Macros de Atendimento + Integração e Backup */}
          <div className="lg:col-span-6 space-y-6">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-sky-600" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Macros de Resposta Rápida
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Modelos padronizados aplicados com 1 clique pelos analistas
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
                {state.macros.map((mac) => (
                  <div
                    key={mac.id}
                    className="p-3 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {mac.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                        {mac.category}
                        {mac.setStatus
                          ? ` · Altera para ${TICKET_STATUS_LABELS[mac.setStatus]}`
                          : ''}{' '}
                        · {mac.body}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteMacroTemplate(mac.id)}
                      className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                      title="Remover macro"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleCreateMacro}
                className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={macTitle}
                    onChange={(e) => setMacTitle(e.target.value)}
                    placeholder="Título da macro..."
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                  />
                  <select
                    value={macStatus}
                    onChange={(e) =>
                      setMacStatus(e.target.value as TicketStatus | '')
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                  >
                    <option value="">Não alterar status</option>
                    <option value="in_progress">Mover para Em Atendimento</option>
                    <option value="waiting_user">
                      Mover para Aguardando Usuário
                    </option>
                    <option value="resolved">Mover para Resolvido</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={macBody}
                  onChange={(e) => setMacBody(e.target.value)}
                  placeholder="Texto padrão da resposta..."
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5"
                />
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={macInternal}
                      onChange={(e) => setMacInternal(e.target.checked)}
                      className="rounded border-slate-300 text-sky-600"
                    />
                    Inserir como nota interna
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white"
                  >
                    Salvar Macro
                  </button>
                </div>
              </form>
            </section>

            {/* Integrações & Portabilidade JSON */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-slate-400" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Integrações, Backup & Restauração
                  </h2>
                </div>
                {onNavigateModule && (
                  <button
                    type="button"
                    onClick={() => onNavigateModule('alerts')}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 hover:text-sky-700"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Configurar Alertas M365
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Exporte toda a base de empresas, contratos, SLAs, catálogos e chamados em JSON ou importe um arquivo salvo anteriormente.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleExport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium hover:bg-slate-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importar JSON
                </button>

                {confirmReset ? (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetDemoData();
                        setConfirmReset(false);
                        setFeedbackMsg(
                          'Base padrão restaurada com sucesso.'
                        );
                      }}
                      className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
                    >
                      Confirmar Restauração
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="text-xs text-slate-500 underline"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar Dados Padrão
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      <ClientOnboardingModal
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        onCreated={(created) => {
          setManagedClientId(created.id);
          setFeedbackMsg(
            `Empresa ${created.code} (${created.name}) criada com contrato, SLAs, catálogo, usuários e equipes.`
          );
        }}
      />
    </div>
  );
}
