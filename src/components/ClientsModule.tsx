import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  FileText,
  Filter,
  Layers,
  Plus,
  Search,
  Server,
  ShoppingBag,
  SlidersHorizontal,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type {
  AppModule,
  BillingModel,
  ClientStatus,
  ContractStatus,
  PriorityLevel,
  ServiceTierLevel,
  TicketType,
} from '../types/itsm';
import {
  ASSET_STATUS_LABELS,
  BILLING_MODEL_LABELS,
  CLIENT_STATUS_LABELS,
  CONTRACT_STATUS_LABELS,
  SERVICE_TIER_OPTIONS,
  TICKET_TYPE_LABELS,
  computeMspClientBilling,
  formatCurrencyBrl,
  formatDurationMs,
} from '../utils/itil';
import { PriorityText, StatusText } from './StatusIndicator';
import { UserAvatar } from './UserAvatar';
import { ClientOnboardingModal } from './ClientOnboardingModal';

interface ClientsModuleProps {
  onSelectTicket: (ticketId: string) => void;
  onNavigateModule: (mod: AppModule) => void;
  globalSearch: string;
}

type ClientDetailTab =
  | 'contracts'
  | 'billing'
  | 'users'
  | 'slas'
  | 'catalog'
  | 'operations';

export function ClientsModule({
  onSelectTicket,
  onNavigateModule,
  globalSearch,
}: ClientsModuleProps) {
  const {
    state,
    setActiveClientFilter,
    updateClientCompany,
    createClientUser,
    createClientContract,
    updateClientContract,
    updateContractSlaPolicy,
    applyTierSlaPresetToContract,
    createCatalogItem,
  } = useItsm();

  const [selectedClientId, setSelectedClientId] = useState<string>(
    state.activeClientFilter !== 'all'
      ? state.activeClientFilter
      : state.clients[0]?.id ?? ''
  );
  const [activeTab, setActiveTab] = useState<ClientDetailTab>('contracts');
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<ServiceTierLevel | 'all'>('all');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  // Modal: Nova Empresa Cliente (assistente completo 5 etapas)
  const [newClientModalOpen, setNewClientModalOpen] = useState(false);

  // Form: Novo Usuário do Cliente
  const [showUserForm, setShowUserForm] = useState(false);
  const [usrName, setUsrName] = useState('');
  const [usrEmail, setUsrEmail] = useState('');
  const [usrDept, setUsrDept] = useState('');
  const [usrJob, setUsrJob] = useState('');
  const [usrVip, setUsrVip] = useState(false);

  // Modal: Novo Contrato
  const [newContractModalOpen, setNewContractModalOpen] = useState(false);
  const [newCtrTitle, setNewCtrTitle] = useState('');
  const [newCtrTier, setNewCtrTier] = useState<ServiceTierLevel>('Ouro · 24x7');
  const [newCtrBilling, setNewCtrBilling] =
    useState<BillingModel>('fixed_monthly');
  const [newCtrFee, setNewCtrFee] = useState(12000);
  const [newCtrHours, setNewCtrHours] = useState(80);
  const [newCtrExtraRate, setNewCtrExtraRate] = useState(210);
  const [newCtrStart, setNewCtrStart] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [newCtrEnd, setNewCtrEnd] = useState(
    new Date(Date.now() + 365 * 24 * 3600_000).toISOString().slice(0, 10)
  );
  const [newCtrAutoRenew, setNewCtrAutoRenew] = useState(true);

  // Form: Novo Serviço no Catálogo Exclusivo do Cliente
  const [showCatalogForm, setShowCatalogForm] = useState(false);
  const [catTitle, setCatTitle] = useState('');
  const [catCategory, setCatCategory] = useState('Operações Dedicadas');
  const [catDescription, setCatDescription] = useState('');
  const [catType, setCatType] = useState<TicketType>('request');
  const [catPriority, setCatPriority] = useState<PriorityLevel>('P3');
  const [catGroupId, setCatGroupId] = useState(state.groups[0]?.id ?? 'grp-n1');
  const [catSlaHours, setCatSlaHours] = useState(8);
  const [catRequiresApproval, setCatRequiresApproval] = useState(false);
  const [catFieldLabel, setCatFieldLabel] = useState(
    'Unidade / Sistema Solicitado'
  );

  // SLA Contrato selecionado
  const [selectedSlaContractId, setSelectedSlaContractId] =
    useState<string>('');

  const combinedQuery = (searchQuery || globalSearch).trim().toLowerCase();

  const filteredClients = useMemo(() => {
    return state.clients.filter((c) => {
      if (tierFilter !== 'all' && c.serviceTier !== tierFilter) return false;
      if (combinedQuery) {
        const hay =
          `${c.code} ${c.name} ${c.legalName} ${c.cnpj} ${c.segment}`.toLowerCase();
        if (!hay.includes(combinedQuery)) return false;
      }
      return true;
    });
  }, [state.clients, tierFilter, combinedQuery]);

  const selectedClient =
    state.clients.find((c) => c.id === selectedClientId) ??
    filteredClients[0] ??
    state.clients[0];

  const clientContracts = useMemo(() => {
    if (!selectedClient) return [];
    return state.contracts.filter((ctr) => ctr.clientId === selectedClient.id);
  }, [state.contracts, selectedClient]);

  const activeSlaContract = useMemo(() => {
    if (clientContracts.length === 0) return null;
    return (
      clientContracts.find((c) => c.id === selectedSlaContractId) ??
      clientContracts.find((c) => c.status === 'active') ??
      clientContracts[0]
    );
  }, [clientContracts, selectedSlaContractId]);

  const clientUsers = useMemo(() => {
    if (!selectedClient) return [];
    return state.users.filter((u) => u.clientId === selectedClient.id);
  }, [state.users, selectedClient]);

  const clientTickets = useMemo(() => {
    if (!selectedClient) return [];
    return state.tickets.filter((t) => t.clientId === selectedClient.id);
  }, [state.tickets, selectedClient]);

  const clientAssets = useMemo(() => {
    if (!selectedClient) return [];
    return state.assets.filter((a) => a.clientId === selectedClient.id);
  }, [state.assets, selectedClient]);

  const clientCatalogItems = useMemo(() => {
    if (!selectedClient) return [];
    return state.catalog.filter(
      (item) => item.clientId === selectedClient.id || !item.clientId
    );
  }, [state.catalog, selectedClient]);

  // Métricas Globais da Carteira MSP
  const portfolioMetrics = useMemo(() => {
    const activeContracts = state.contracts.filter(
      (c) => c.status === 'active' || c.status === 'renewing'
    );
    const totalMrr = activeContracts.reduce(
      (acc, c) => acc + c.monthlyFeeBrl,
      0
    );
    const totalIncludedHours = activeContracts.reduce(
      (acc, c) => acc + c.includedHoursPerMonth,
      0
    );
    const totalTrackedHoursFromTickets = state.tickets.reduce(
      (acc, t) => acc + t.timeSpentSeconds / 3600,
      0
    );
    const totalConsumedHours = Math.round(
      activeContracts.reduce((acc, c) => acc + c.consumedHoursBaseline, 0) +
        totalTrackedHoursFromTickets
    );
    const totalClientUsers = state.users.filter((u) => Boolean(u.clientId)).length;
    const customCatalogCount = state.catalog.filter((i) =>
      Boolean(i.clientId)
    ).length;

    return {
      totalClients: state.clients.length,
      activeContractsCount: activeContracts.length,
      totalMrr,
      totalIncludedHours,
      totalConsumedHours,
      totalClientUsers,
      customCatalogCount,
    };
  }, [state.clients, state.contracts, state.tickets, state.users, state.catalog]);

  const getContractConsumedHours = (contractId: string, baseline: number) => {
    const ticketHours = state.tickets
      .filter((t) => t.contractId === contractId)
      .reduce((acc, t) => acc + t.timeSpentSeconds / 3600, 0);
    return Number((baseline + ticketHours).toFixed(1));
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !usrName.trim() || !usrEmail.trim()) return;
    const created = createClientUser({
      clientId: selectedClient.id,
      name: usrName,
      email: usrEmail,
      department: usrDept,
      jobTitle: usrJob,
      vip: usrVip,
    });
    setUsrName('');
    setUsrEmail('');
    setUsrDept('');
    setUsrJob('');
    setUsrVip(false);
    setShowUserForm(false);
    setFeedbackMsg(
      `Usuário ${created.name} vinculado à empresa ${selectedClient.name}.`
    );
  };

  const handleCreateContract = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !newCtrTitle.trim()) return;
    const created = createClientContract({
      clientId: selectedClient.id,
      title: newCtrTitle,
      serviceTier: newCtrTier,
      billingModel: newCtrBilling,
      monthlyFeeBrl: newCtrFee,
      includedHoursPerMonth: newCtrHours,
      extraHourRateBrl: newCtrExtraRate,
      startDate: newCtrStart,
      endDate: newCtrEnd,
      autoRenew: newCtrAutoRenew,
      serviceLevelsSummary: `${newCtrTier} · Meta conforme matriz SLA`,
    });
    setSelectedSlaContractId(created.id);
    setNewContractModalOpen(false);
    setNewCtrTitle('');
    setFeedbackMsg(
      `Contrato ${created.code} adicionado à carteira de ${selectedClient.name}.`
    );
  };

  const handleCreateCatalogItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !catTitle.trim()) return;
    const created = createCatalogItem({
      clientId: selectedClient.id,
      title: catTitle.trim(),
      category: catCategory.trim() || 'Serviços Dedicados',
      description:
        catDescription.trim() ||
        `Item de catálogo exclusivo contratado por ${selectedClient.name}.`,
      defaultType: catType,
      defaultPriority: catPriority,
      defaultGroupId: catGroupId,
      slaHours: Number(catSlaHours) || 8,
      requiresApproval: catRequiresApproval,
      estimatedDelivery: `Até ${Number(catSlaHours) || 8} horas úteis`,
      fields: [
        {
          id: 'alvo',
          label: catFieldLabel.trim() || 'Detalhamento da Solicitação',
          type: 'text',
          required: true,
          placeholder: 'Informe o identificador ou contexto...',
        },
        {
          id: 'observacoes',
          label: 'Justificativa / Detalhes Adicionais',
          type: 'textarea',
          required: true,
          placeholder: 'Descreva a necessidade operacional...',
        },
      ],
    });
    setCatTitle('');
    setCatDescription('');
    setShowCatalogForm(false);
    setFeedbackMsg(
      `Serviço "${created.title}" publicado no catálogo exclusivo de ${selectedClient.name}.`
    );
  };

  return (
    <div className="space-y-6">
      {feedbackMsg && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg('')}
            className="text-emerald-700 dark:text-emerald-300 underline shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* KPI Strip da Prestadora de Serviços (MSP) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Empresas na Carteira</span>
            <Building2 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {portfolioMetrics.totalClients}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {portfolioMetrics.activeContractsCount} contrato(s) vigente(s)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Receita Recorrente (MRR)</span>
            <FileText className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {formatCurrencyBrl(portfolioMetrics.totalMrr)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Faturamento mensal contratado
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Consumo de Franquia (Mês)</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {portfolioMetrics.totalConsumedHours}h{' '}
            <span className="text-sm font-normal text-slate-400">
              / {portfolioMetrics.totalIncludedHours}h
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Inclui horas apontadas nos chamados
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Usuários & Catálogos</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {portfolioMetrics.totalClientUsers}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            solicitantes · {portfolioMetrics.customCatalogCount} itens exclusivos
          </div>
        </div>
      </section>

      {/* Barra de Busca e Cadastro de Empresa */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar empresa, código ou CNPJ..."
              className="w-60 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filtrar por nível de serviço"
            value={tierFilter}
            onChange={(e) =>
              setTierFilter(e.target.value as ServiceTierLevel | 'all')
            }
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-sky-600 focus:outline-none"
          >
            <option value="all">Todos Níveis de Serviço</option>
            {SERVICE_TIER_OPTIONS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setNewClientModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Nova Empresa Cliente
        </button>
      </div>

      {/* Master-Detail: Carteira de Clientes + Console do Cliente Selecionado */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda: Lista de Empresas */}
        <div className="lg:col-span-4 space-y-3">
          {filteredClients.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
              Nenhuma empresa cliente corresponde ao filtro.
            </div>
          ) : (
            filteredClients.map((client) => {
              const isSelected = selectedClient?.id === client.id;
              const cUsers = state.users.filter((u) => u.clientId === client.id);
              const cOpenTickets = state.tickets.filter(
                (t) =>
                  t.clientId === client.id &&
                  t.status !== 'resolved' &&
                  t.status !== 'closed'
              );
              const cContract = state.contracts.find(
                (ctr) => ctr.clientId === client.id && ctr.status === 'active'
              ) ?? state.contracts.find((ctr) => ctr.clientId === client.id);

              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => {
                    setSelectedClientId(client.id);
                    setSelectedSlaContractId('');
                  }}
                  className={`w-full text-left rounded-xl border p-4 transition-colors space-y-2 ${
                    isSelected
                      ? 'border-sky-500 bg-sky-50/40 dark:border-sky-600 dark:bg-sky-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold">
                      {client.code} · {client.segment}
                    </span>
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
                  </div>

                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {client.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {client.serviceTier} · CNPJ {client.cnpj}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>
                      {cUsers.length} usuário(s) · {cOpenTickets.length} aberto(s)
                    </span>
                    {cContract && (
                      <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {formatCurrencyBrl(cContract.monthlyFeeBrl)}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Coluna Direita: Workspace Completo do Cliente */}
        {selectedClient && (
          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {/* Cabeçalho da Empresa */}
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {selectedClient.code}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedClient.segment}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedClient.serviceTier}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">CNPJ {selectedClient.cnpj}</span>
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                    {selectedClient.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedClient.legalName} · Gerente da Conta:{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {selectedClient.accountManagerName}
                    </span>{' '}
                    · Janela: {selectedClient.supportHours}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="Status do cliente"
                    value={selectedClient.status}
                    onChange={(e) =>
                      updateClientCompany(selectedClient.id, {
                        status: e.target.value as ClientStatus,
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    {(Object.keys(CLIENT_STATUS_LABELS) as ClientStatus[]).map(
                      (st) => (
                        <option key={st} value={st}>
                          {CLIENT_STATUS_LABELS[st]}
                        </option>
                      )
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveClientFilter(selectedClient.id);
                      onNavigateModule('tickets');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Filter className="w-3.5 h-3.5 text-sky-600" />
                    Abrir Fila do Cliente
                  </button>
                </div>
              </div>

              {selectedClient.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {selectedClient.notes}
                </p>
              )}
            </div>

            {/* Navegação de Abas */}
            <div className="flex flex-wrap items-center gap-5 px-6 border-b border-slate-200 dark:border-slate-800 text-xs font-medium">
              {(
                [
                  {
                    id: 'contracts',
                    label: `Contratos (${clientContracts.length})`,
                    icon: FileText,
                  },
                  {
                    id: 'billing',
                    label: 'Fechamento MSP',
                    icon: Coins,
                  },
                  {
                    id: 'users',
                    label: `Usuários & Equipes (${clientUsers.length})`,
                    icon: Users,
                  },
                  {
                    id: 'slas',
                    label: 'Níveis de Serviço & SLAs',
                    icon: SlidersHorizontal,
                  },
                  {
                    id: 'catalog',
                    label: `Catálogo (${clientCatalogItems.length})`,
                    icon: ShoppingBag,
                  },
                  {
                    id: 'operations',
                    label: `Chamados & CMDB (${clientTickets.length})`,
                    icon: Layers,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-3 border-b-2 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                      active
                        ? 'border-sky-600 text-sky-600 dark:text-sky-400 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Conteúdo das Abas */}
            <div className="p-6">
              {activeTab === 'contracts' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Contratos & Franquia de Atendimento
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Controle de vigência, modelo de cobrança, horas consumidas e renovação
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNewContractModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Novo Contrato
                    </button>
                  </div>

                  {clientContracts.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                      Nenhum contrato cadastrado para este cliente ainda.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {clientContracts.map((ctr) => {
                        const consumed = getContractConsumedHours(
                          ctr.id,
                          ctr.consumedHoursBaseline
                        );
                        const pct = Math.min(
                          100,
                          Math.round(
                            (consumed / Math.max(ctr.includedHoursPerMonth, 1)) *
                              100
                          )
                        );
                        const overageHours = Math.max(
                          0,
                          consumed - ctr.includedHoursPerMonth
                        );

                        return (
                          <div
                            key={ctr.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                    {ctr.code}
                                  </span>
                                  <span>·</span>
                                  <span>{ctr.serviceTier}</span>
                                  <span>·</span>
                                  <span>{BILLING_MODEL_LABELS[ctr.billingModel]}</span>
                                </div>
                                <h4 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {ctr.title}
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                  {ctr.serviceLevelsSummary}
                                </p>
                              </div>

                              <select
                                aria-label={`Status do contrato ${ctr.code}`}
                                value={ctr.status}
                                onChange={(e) =>
                                  updateClientContract(ctr.id, {
                                    status: e.target.value as ContractStatus,
                                  })
                                }
                                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                              >
                                {(
                                  Object.keys(
                                    CONTRACT_STATUS_LABELS
                                  ) as ContractStatus[]
                                ).map((st) => (
                                  <option key={st} value={st}>
                                    {CONTRACT_STATUS_LABELS[st]}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-slate-100 dark:border-slate-800 text-xs">
                              <div>
                                <dt className="text-slate-400">Mensalidade</dt>
                                <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatCurrencyBrl(ctr.monthlyFeeBrl)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-400">Franquia / Mês</dt>
                                <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                                  {ctr.includedHoursPerMonth}h inclusas
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-400">Hora Excedente</dt>
                                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatCurrencyBrl(ctr.extraHourRateBrl)}/h
                                </dd>
                              </div>
                              <div>
                                <dt className="text-slate-400">Vigência</dt>
                                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                                  {ctr.startDate} → {ctr.endDate}
                                </dd>
                              </div>
                            </dl>

                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-600 dark:text-slate-300">
                                  Consumo do mês atual:{' '}
                                  <strong className="font-mono tabular-nums">
                                    {consumed}h
                                  </strong>{' '}
                                  de {ctr.includedHoursPerMonth}h ({pct}%)
                                  {overageHours > 0 && (
                                    <span className="ml-2 text-red-600 dark:text-red-400 font-semibold">
                                      +{overageHours.toFixed(1)}h excedentes
                                    </span>
                                  )}
                                </span>

                                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={ctr.autoRenew}
                                    onChange={(e) =>
                                      updateClientContract(ctr.id, {
                                        autoRenew: e.target.checked,
                                      })
                                    }
                                    className="rounded border-slate-300 text-sky-600"
                                  />
                                  Renovação automática
                                </label>
                              </div>

                              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full transition-all ${
                                    pct >= 95
                                      ? 'bg-red-600'
                                      : pct >= 75
                                        ? 'bg-amber-500'
                                        : 'bg-sky-600'
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'billing' && (
                <div className="space-y-5">
                  {(() => {
                    const summary = computeMspClientBilling(
                      selectedClient,
                      state.contracts,
                      state.tickets,
                      state.assets
                    );
                    const allPortfolioBilling = state.clients.map((cli) =>
                      computeMspClientBilling(
                        cli,
                        state.contracts,
                        state.tickets,
                        state.assets
                      )
                    );
                    const handleDownloadBillingCsv = () => {
                      const header = [
                        'Cliente',
                        'Contrato',
                        'Modelo',
                        'Mensalidade_BRL',
                        'Franquia_h',
                        'Apontado_Timer_h',
                        'Consumido_Total_h',
                        'Excedente_h',
                        'Excedente_BRL',
                        'Infra_CMDB_BRL',
                        'Total_Fatura_BRL',
                      ].join(';');
                      const lines = allPortfolioBilling.map((row) =>
                        [
                          `"${row.clientName}"`,
                          row.activeContractCode,
                          BILLING_MODEL_LABELS[row.billingModel],
                          row.monthlyFeeBrl.toFixed(2),
                          row.includedHours,
                          row.timerHours,
                          row.consumedTotalHours,
                          row.overageHours,
                          row.overageBrl.toFixed(2),
                          row.cmdbAssetMonthlyBrl.toFixed(2),
                          row.totalProjectedInvoiceBrl.toFixed(2),
                        ].join(';')
                      );
                      const blob = new Blob([[header, ...lines].join('\n')], {
                        type: 'text/csv;charset=utf-8;',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `fechamento-msp-${new Date().toISOString().slice(0, 7)}.csv`;
                      a.click();
                      URL.revokeObjectURL(url);
                      setFeedbackMsg('Relatório financeiro MSP exportado em CSV.');
                    };

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              Fechamento Financeiro MSP — {selectedClient.name}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Consolida mensalidade contratada, horas apontadas nos cronômetros, excedentes e TCO CMDB alocado
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleDownloadBillingCsv}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-700 whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Exportar Faturamento CSV
                          </button>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5">
                            <div className="text-slate-500">Mensalidade Base</div>
                            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                              {formatCurrencyBrl(summary.monthlyFeeBrl)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                              {summary.activeContractCode}
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5">
                            <div className="text-slate-500">Horas Apontadas / Total</div>
                            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                              {summary.consumedTotalHours}h / {summary.includedHours}h
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                              +{summary.timerHours}h via cronômetro em {summary.ticketsCount} chamados
                            </div>
                          </div>
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5">
                            <div className="text-slate-500">Excedente Calculado</div>
                            <div
                              className={`text-base font-bold font-mono tabular-nums mt-1 ${
                                summary.overageBrl > 0
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {formatCurrencyBrl(summary.overageBrl)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                              {summary.overageHours}h × {formatCurrencyBrl(summary.extraHourRateBrl)}
                            </div>
                          </div>
                          <div className="rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/30 p-3.5">
                            <div className="text-sky-700 dark:text-cyan-400 font-medium">
                              Fatura Projetada do Mês
                            </div>
                            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                              {formatCurrencyBrl(summary.totalProjectedInvoiceBrl)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              Infra CMDB: {formatCurrencyBrl(summary.cmdbAssetMonthlyBrl)}/mês
                            </div>
                          </div>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500">
                                <th className="py-2.5 px-3">Empresa Cliente</th>
                                <th className="py-2.5 px-3">Contrato</th>
                                <th className="py-2.5 px-3">Consumido / Franquia</th>
                                <th className="py-2.5 px-3">Excedente</th>
                                <th className="py-2.5 px-3 text-right">Fatura Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {allPortfolioBilling.map((row) => (
                                <tr
                                  key={row.clientId}
                                  className={
                                    row.clientId === selectedClient.id
                                      ? 'bg-sky-50/50 dark:bg-sky-950/20'
                                      : ''
                                  }
                                >
                                  <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                                    {row.clientName}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-slate-500">
                                    {row.activeContractCode}
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums">
                                    {row.consumedTotalHours}h / {row.includedHours}h
                                  </td>
                                  <td className="py-2.5 px-3 font-mono tabular-nums text-amber-600 dark:text-amber-400">
                                    {formatCurrencyBrl(row.overageBrl)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                                    {formatCurrencyBrl(row.totalProjectedInvoiceBrl)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {activeTab === 'users' && (
                <div className="space-y-6">
                  {/* Equipes Solucionadoras Dedicadas */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Equipes Solucionadoras Dedicadas ({(selectedClient.dedicatedGroupIds ?? []).length})
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Filas da prestadora habilitadas para atender os chamados de {selectedClient.name}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {state.groups.map((grp) => {
                        const assigned = (selectedClient.dedicatedGroupIds ?? []).includes(grp.id);
                        return (
                          <button
                            key={grp.id}
                            type="button"
                            onClick={() => {
                              const current = selectedClient.dedicatedGroupIds ?? [];
                              const next = assigned
                                ? current.filter((id) => id !== grp.id)
                                : [...current, grp.id];
                              updateClientCompany(selectedClient.id, {
                                dedicatedGroupIds: next,
                              });
                              setFeedbackMsg(
                                `${grp.name} ${assigned ? 'desvinculada' : 'vinculada'} à carteira de ${selectedClient.name}.`
                              );
                            }}
                            className={`text-left rounded-lg border px-3 py-2 text-xs transition-colors ${
                              assigned
                                ? 'border-sky-500 bg-sky-50/70 dark:border-sky-600 dark:bg-sky-950/30 text-slate-900 dark:text-slate-100'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold truncate">{grp.name}</span>
                              <span
                                className={`font-mono text-[10px] shrink-0 ${
                                  assigned
                                    ? 'text-sky-700 dark:text-sky-400 font-semibold'
                                    : 'text-slate-400'
                                }`}
                              >
                                {assigned ? 'Dedicada' : grp.level}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Usuários & Solicitantes Autorizados
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Colaboradores da empresa cliente habilitados para abrir e aprovar chamados
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowUserForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {showUserForm ? 'Cancelar' : 'Cadastrar Usuário'}
                    </button>
                  </div>

                  {showUserForm && (
                    <form
                      onSubmit={handleCreateUser}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3"
                    >
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Novo Usuário para {selectedClient.name}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={usrName}
                          onChange={(e) => setUsrName(e.target.value)}
                          placeholder="Nome completo"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="email"
                          required
                          value={usrEmail}
                          onChange={(e) => setUsrEmail(e.target.value)}
                          placeholder="E-mail corporativo"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={usrDept}
                          onChange={(e) => setUsrDept(e.target.value)}
                          placeholder="Departamento (ex: Financeiro)"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={usrJob}
                          onChange={(e) => setUsrJob(e.target.value)}
                          placeholder="Cargo / Função"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={usrVip}
                            onChange={(e) => setUsrVip(e.target.checked)}
                            className="rounded border-slate-300 text-sky-600"
                          />
                          Solicitante VIP (Atendimento Prioritário)
                        </label>
                        <button
                          type="submit"
                          className="rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          Salvar Usuário
                        </button>
                      </div>
                    </form>
                  )}

                  {clientUsers.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                      Nenhum usuário cadastrado para esta empresa ainda.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-xl border-slate-200 dark:border-slate-800">
                      {clientUsers.map((usr) => {
                        const usrTickets = state.tickets.filter(
                          (t) => t.requesterId === usr.id
                        ).length;
                        return (
                          <div
                            key={usr.id}
                            className="px-4 py-3 flex items-center justify-between gap-4"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <UserAvatar user={usr} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  <span className="truncate">{usr.name}</span>
                                  {usr.vip && (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      · VIP
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {usr.jobTitle} · {usr.department} · {usr.email}
                                </div>
                              </div>
                            </div>

                            <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                              {usrTickets} chamado(s)
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'slas' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Níveis de Serviço & Matriz SLA do Contrato
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Novos chamados abertos para {selectedClient.name} aplicam automaticamente os tempos abaixo
                      </p>
                    </div>

                    {clientContracts.length > 1 && (
                      <select
                        value={activeSlaContract?.id ?? ''}
                        onChange={(e) => setSelectedSlaContractId(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium"
                      >
                        {clientContracts.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.code} · {c.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {activeSlaContract ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-4 py-3">
                        <div className="text-xs">
                          <span className="text-slate-500 dark:text-slate-400">
                            Nível do Contrato{' '}
                            <strong className="font-mono text-slate-800 dark:text-slate-200">
                              {activeSlaContract.code}
                            </strong>
                            :{' '}
                          </span>
                          <strong className="text-slate-900 dark:text-slate-100">
                            {activeSlaContract.serviceTier}
                          </strong>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {SERVICE_TIER_OPTIONS.map((tier) => (
                            <button
                              key={tier}
                              type="button"
                              onClick={() => {
                                applyTierSlaPresetToContract(
                                  activeSlaContract.id,
                                  tier
                                );
                                updateClientCompany(selectedClient.id, {
                                  serviceTier: tier,
                                });
                                setFeedbackMsg(
                                  `Preset ${tier} aplicado à matriz de SLA de ${activeSlaContract.code}.`
                                );
                              }}
                              className={`rounded-md px-2.5 py-1 text-[11px] font-medium border transition-colors whitespace-nowrap ${
                                activeSlaContract.serviceTier === tier
                                  ? 'border-sky-600 bg-sky-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {tier.split(' · ')[0]}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              <th className="py-2.5 px-4">Prioridade ITIL</th>
                              <th className="py-2.5 px-4">1ª Resposta (min)</th>
                              <th className="py-2.5 px-4">Resolução (min)</th>
                              <th className="py-2.5 px-4">Equivalente</th>
                              <th className="py-2.5 px-4">Cobertura</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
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
                                <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                  {formatDurationMs(pol.responseMinutes * 60_000)}{' '}
                                  / {formatDurationMs(pol.resolutionMinutes * 60_000)}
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
                    </>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                      Cadastre um contrato para configurar metas específicas de SLA.
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'catalog' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Catálogo de Serviços de {selectedClient.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Combina serviços exclusivos do contrato com o portfólio padrão da prestadora
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCatalogForm((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {showCatalogForm ? 'Cancelar' : 'Novo Serviço Exclusivo'}
                    </button>
                  </div>

                  {showCatalogForm && (
                    <form
                      onSubmit={handleCreateCatalogItem}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3"
                    >
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Adicionar Serviço Exclusivo ao Catálogo do Cliente
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          required
                          value={catTitle}
                          onChange={(e) => setCatTitle(e.target.value)}
                          placeholder="Título do serviço (ex: Reset de Coletor WMS)"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={catCategory}
                          onChange={(e) => setCatCategory(e.target.value)}
                          placeholder="Categoria"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={catDescription}
                        onChange={(e) => setCatDescription(e.target.value)}
                        placeholder="Descrição e escopo de entrega deste serviço..."
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                      />
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <select
                          value={catType}
                          onChange={(e) =>
                            setCatType(e.target.value as TicketType)
                          }
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                        >
                          <option value="request">Requisição</option>
                          <option value="incident">Incidente</option>
                        </select>
                        <select
                          value={catPriority}
                          onChange={(e) =>
                            setCatPriority(e.target.value as PriorityLevel)
                          }
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                        >
                          <option value="P1">P1 Crítica</option>
                          <option value="P2">P2 Alta</option>
                          <option value="P3">P3 Média</option>
                          <option value="P4">P4 Baixa</option>
                        </select>
                        <select
                          value={catGroupId}
                          onChange={(e) => setCatGroupId(e.target.value)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                        >
                          {state.groups.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.level}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={catSlaHours}
                          onChange={(e) => setCatSlaHours(Number(e.target.value))}
                          placeholder="SLA (h)"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <input
                          type="text"
                          value={catFieldLabel}
                          onChange={(e) => setCatFieldLabel(e.target.value)}
                          placeholder="Pergunta principal do formulário"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                        />
                        <div className="flex items-center justify-between gap-3">
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={catRequiresApproval}
                              onChange={(e) =>
                                setCatRequiresApproval(e.target.checked)
                              }
                              className="rounded border-slate-300 text-sky-600"
                            />
                            Exige aprovação
                          </label>
                          <button
                            type="submit"
                            className="rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                          >
                            Publicar Serviço
                          </button>
                        </div>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {clientCatalogItems.map((item) => {
                      const isExclusive = item.clientId === selectedClient.id;
                      const grp = state.groups.find(
                        (g) => g.id === item.defaultGroupId
                      );
                      return (
                        <div
                          key={item.id}
                          className="p-4 flex flex-wrap items-start justify-between gap-4"
                        >
                          <div className="min-w-0 max-w-xl">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span
                                className={
                                  isExclusive
                                    ? 'font-semibold text-sky-700 dark:text-sky-400'
                                    : ''
                                }
                              >
                                {isExclusive
                                  ? 'Exclusivo do Cliente'
                                  : 'Padrão Global'}
                              </span>
                              <span>·</span>
                              <span>{item.category}</span>
                              <span>·</span>
                              <span>{TICKET_TYPE_LABELS[item.defaultType]}</span>
                            </div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-1">
                              {item.title}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.description}
                            </p>
                          </div>

                          <div className="text-right text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {item.defaultPriority} · SLA {item.slaHours}h
                            </div>
                            <div>
                              {grp?.level} ·{' '}
                              {item.requiresApproval
                                ? 'Com aprovação'
                                : 'Fluxo direto'}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'operations' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                      Chamados da Empresa ({clientTickets.length})
                    </h3>
                    {clientTickets.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                        Nenhum chamado registrado para {selectedClient.name}.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                        {clientTickets.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => onSelectTicket(t.id)}
                            className="w-full text-left px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                <span className="font-mono text-slate-500 mr-2">
                                  {t.code}
                                </span>
                                {t.title}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {TICKET_TYPE_LABELS[t.type]} · {t.category}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <PriorityText priority={t.priority} />
                              <StatusText status={t.status} />
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                      Ativos & Infraestrutura CMDB ({clientAssets.length})
                    </h3>
                    {clientAssets.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                        Nenhum item de configuração vinculado diretamente a este cliente.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {clientAssets.map((a) => (
                          <div
                            key={a.id}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-mono font-semibold text-slate-500 flex items-center gap-1">
                                <Server className="w-3 h-3" />
                                {a.tag}
                              </span>
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {ASSET_STATUS_LABELS[a.status]}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {a.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              {a.ipOrEndpoint}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <ClientOnboardingModal
        open={newClientModalOpen}
        onClose={() => setNewClientModalOpen(false)}
        onCreated={(created) => {
          setSelectedClientId(created.id);
          setFeedbackMsg(
            `Empresa ${created.code} (${created.name}) cadastrada com contrato, SLAs, catálogo, usuários e equipes.`
          );
        }}
      />

      {/* Modal: Novo Contrato para Cliente Existente */}
      {newContractModalOpen && selectedClient && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Novo Contrato · {selectedClient.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Adicione um aditivo, escopo de projeto ou novo pacote de SLA
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNewContractModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateContract} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Título / Escopo do Contrato
                </label>
                <input
                  type="text"
                  required
                  value={newCtrTitle}
                  onChange={(e) => setNewCtrTitle(e.target.value)}
                  placeholder="Ex: Sustentação Cloud & Banco de Dados"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nível de Serviço
                  </label>
                  <select
                    value={newCtrTier}
                    onChange={(e) =>
                      setNewCtrTier(e.target.value as ServiceTierLevel)
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    {SERVICE_TIER_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Modelo de Cobrança
                  </label>
                  <select
                    value={newCtrBilling}
                    onChange={(e) =>
                      setNewCtrBilling(e.target.value as BillingModel)
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    {(
                      Object.keys(BILLING_MODEL_LABELS) as BillingModel[]
                    ).map((b) => (
                      <option key={b} value={b}>
                        {BILLING_MODEL_LABELS[b]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Mensalidade (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newCtrFee}
                    onChange={(e) => setNewCtrFee(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Franquia (h/mês)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newCtrHours}
                    onChange={(e) => setNewCtrHours(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Hora Excedente
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newCtrExtraRate}
                    onChange={(e) => setNewCtrExtraRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Início da Vigência
                  </label>
                  <input
                    type="date"
                    required
                    value={newCtrStart}
                    onChange={(e) => setNewCtrStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Fim da Vigência
                  </label>
                  <input
                    type="date"
                    required
                    value={newCtrEnd}
                    onChange={(e) => setNewCtrEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCtrAutoRenew}
                  onChange={(e) => setNewCtrAutoRenew(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600"
                />
                Renovação automática ao término do período
              </label>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setNewContractModalOpen(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Salvar Contrato
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
