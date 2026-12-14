import React, { useMemo, useState } from 'react';
import {
  AppWindow,
  BookOpen,
  Check,
  Copy,
  Cpu,
  Edit3,
  ExternalLink,
  FileText,
  KeyRound,
  Lock,
  Network,
  Plus,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccessPolicyAction,
  AccessPolicyRule,
  Asset,
  AssetStatus,
  ClientCompany,
  DatacenterRack,
  HostedApplication,
  NetworkInterfaceConfig,
  SupportGroup,
} from '../../types/itsm';
import {
  ASSET_CRITICALITY_LABELS,
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
} from '../../utils/itil';

interface AssetEngineeringWorkbenchProps {
  asset: Asset;
  racks: DatacenterRack[];
  clients: ClientCompany[];
  groups: SupportGroup[];
  allAssets: Asset[];
  onUpdateAsset: (assetId: string, patch: Partial<Asset>) => void;
  onClose: () => void;
}

type WorkbenchTab = 'hardware' | 'apps' | 'network' | 'policies';

const POLICY_ACTION_META: Record<
  AccessPolicyAction,
  { label: string; className: string }
> = {
  allow: {
    label: 'Permitido',
    className:
      'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  mfa_required: {
    label: 'Exige MFA',
    className:
      'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
  },
  pam_approval: {
    label: 'Cofre PAM / Aprovação',
    className:
      'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  deny: {
    label: 'Bloqueado',
    className:
      'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300',
  },
};

export function AssetEngineeringWorkbench({
  asset,
  racks,
  clients,
  groups,
  allAssets,
  onUpdateAsset,
  onClose,
}: AssetEngineeringWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('apps');
  const [selectedAppId, setSelectedAppId] = useState<string>(
    asset.hostedApps?.[0]?.id ?? ''
  );
  const [editingDoc, setEditingDoc] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Novo app form
  const [showNewAppForm, setShowNewAppForm] = useState(false);
  const [newAppName, setNewAppName] = useState('');
  const [newAppVersion, setNewAppVersion] = useState('v1.0.0');
  const [newAppEnv, setNewAppEnv] =
    useState<HostedApplication['environment']>('Produção');
  const [newAppStack, setNewAppStack] = useState('');
  const [newAppPort, setNewAppPort] = useState('HTTPS :443');
  const [newAppUrl, setNewAppUrl] = useState('');
  const [newAppAccessType, setNewAppAccessType] = useState('SSO SAML + MFA');
  const [newAppAccount, setNewAppAccount] = useState('');
  const [newAppVault, setNewAppVault] = useState('');
  const [newAppTeam, setNewAppTeam] = useState(groups[1]?.name ?? 'N2 · Infraestrutura');
  const [newAppDoc, setNewAppDoc] = useState('');

  // Nova NIC form
  const [showNewNicForm, setShowNewNicForm] = useState(false);
  const [nicName, setNicName] = useState('');
  const [nicVlan, setNicVlan] = useState('');
  const [nicIp, setNicIp] = useState('');
  const [nicGw, setNicGw] = useState('');
  const [nicDns, setNicDns] = useState('10.24.0.10');
  const [nicMac, setNicMac] = useState('');
  const [nicSpeed, setNicSpeed] = useState('25 Gbps SFP28');
  const [nicBond, setNicBond] = useState('LACP 802.3ad');

  // Nova Política de Acesso form
  const [showNewPolForm, setShowNewPolForm] = useState(false);
  const [polName, setPolName] = useState('');
  const [polSource, setPolSource] = useState('');
  const [polPort, setPolPort] = useState('TCP 443 (HTTPS)');
  const [polAuth, setPolAuth] = useState('SSO + MFA Hardware');
  const [polRoles, setPolRoles] = useState('Equipe N2 / N3');
  const [polAction, setPolAction] = useState<AccessPolicyAction>('mfa_required');
  const [polNotes, setPolNotes] = useState('');

  const apps = asset.hostedApps ?? [];
  const nics = asset.networkInterfaces ?? [];
  const policies = asset.accessPolicies ?? [];

  const activeApp = useMemo(
    () => apps.find((a) => a.id === selectedAppId) ?? apps[0] ?? null,
    [apps, selectedAppId]
  );

  const clientName =
    clients.find((c) => c.id === asset.clientId)?.name ??
    'Infraestrutura Compartilhada MSP';

  const handleCopy = (label: string, value: string) => {
    if (!value) return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(label);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleAddApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName.trim()) return;
    const created: HostedApplication = {
      id: `app-${Date.now()}`,
      name: newAppName.trim(),
      version: newAppVersion.trim() || 'v1.0.0',
      environment: newAppEnv,
      runtimeStack: newAppStack.trim() || 'Container / Serviço Linux',
      portAndProtocol: newAppPort.trim() || 'HTTPS :443',
      accessUrl: newAppUrl.trim() || `https://${asset.hostname || asset.ipOrEndpoint}`,
      accessType: newAppAccessType.trim() || 'SSO + MFA',
      accessAccountOrRole: newAppAccount.trim() || 'svc_app · Perfil Operação N2',
      vaultReference: newAppVault.trim() || `Vault: kv/prod/${asset.tag.toLowerCase()}/app`,
      status: 'running',
      ownerTeam: newAppTeam,
      lastUpdatedAt: new Date().toISOString().slice(0, 10),
      documentationMarkdown:
        newAppDoc.trim() ||
        `## Documentação — ${newAppName.trim()}\n- Hospedada em ${asset.tag} (${asset.hardwareModel || asset.name}).\n- Sistema Operacional base: ${asset.osOrVersion}.\n\n## Operação & Recuperação\n1. Validar disponibilidade no endpoint ${newAppUrl.trim() || asset.ipOrEndpoint}.\n2. Em caso de degradação, coletar logs e verificar consumo de CPU/memória no host.`,
    };
    const nextApps = [...apps, created];
    onUpdateAsset(asset.id, { hostedApps: nextApps });
    setSelectedAppId(created.id);
    setNewAppName('');
    setNewAppStack('');
    setNewAppUrl('');
    setNewAppAccount('');
    setNewAppVault('');
    setNewAppDoc('');
    setShowNewAppForm(false);
  };

  const handleUpdateActiveApp = (patch: Partial<HostedApplication>) => {
    if (!activeApp) return;
    const nextApps = apps.map((a) =>
      a.id === activeApp.id
        ? { ...a, ...patch, lastUpdatedAt: new Date().toISOString().slice(0, 10) }
        : a
    );
    onUpdateAsset(asset.id, { hostedApps: nextApps });
  };

  const handleDeleteApp = (appId: string) => {
    const nextApps = apps.filter((a) => a.id !== appId);
    onUpdateAsset(asset.id, { hostedApps: nextApps });
    if (selectedAppId === appId) {
      setSelectedAppId(nextApps[0]?.id ?? '');
    }
  };

  const handleAddNic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nicName.trim() || !nicIp.trim()) return;
    const created: NetworkInterfaceConfig = {
      id: `nic-${Date.now()}`,
      interfaceName: nicName.trim(),
      vlan: nicVlan.trim() || 'VLAN 100 · Produção',
      ipAddress: nicIp.trim(),
      gateway: nicGw.trim() || '10.24.0.1',
      dnsServers: nicDns.trim() || undefined,
      macAddress: nicMac.trim() || undefined,
      linkSpeed: nicSpeed.trim() || '25 Gbps SFP28',
      bondMode: nicBond.trim() || 'LACP 802.3ad',
    };
    onUpdateAsset(asset.id, { networkInterfaces: [...nics, created] });
    setNicName('');
    setNicVlan('');
    setNicIp('');
    setNicGw('');
    setNicMac('');
    setShowNewNicForm(false);
  };

  const handleDeleteNic = (nicId: string) => {
    onUpdateAsset(asset.id, {
      networkInterfaces: nics.filter((n) => n.id !== nicId),
    });
  };

  const handleAddPolicy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!polName.trim() || !polSource.trim()) return;
    const created: AccessPolicyRule = {
      id: `pol-${Date.now()}`,
      name: polName.trim(),
      source: polSource.trim(),
      protocolPort: polPort.trim() || 'TCP 443',
      authMethod: polAuth.trim() || 'SSO + MFA',
      allowedRoles: polRoles.trim() || 'N2 / N3',
      action: polAction,
      notes: polNotes.trim() || undefined,
    };
    onUpdateAsset(asset.id, { accessPolicies: [...policies, created] });
    setPolName('');
    setPolSource('');
    setPolNotes('');
    setShowNewPolForm(false);
  };

  const handleDeletePolicy = (polId: string) => {
    onUpdateAsset(asset.id, {
      accessPolicies: policies.filter((p) => p.id !== polId),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-6xl rounded-2xl border border-cyan-500/35 bg-white dark:bg-[#061229] shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Cabeçalho do Ativo / Hardware */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#040d20]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-cyan-700 dark:text-cyan-400">
              <Server className="w-4 h-4 shrink-0" />
              <span className="font-bold">{asset.tag}</span>
              <span>·</span>
              <span>{ASSET_TYPE_LABELS[asset.type]}</span>
              {asset.rackId && (
                <>
                  <span>·</span>
                  <span>
                    {asset.rackId} (U{asset.uPosition} · {asset.uHeight ?? 2}U)
                  </span>
                </>
              )}
              <span>·</span>
              <span className="text-slate-600 dark:text-slate-300 font-sans font-medium">
                {clientName}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5 truncate">
              {asset.name}
              {asset.hardwareModel ? ` — ${asset.hardwareModel}` : ''}
            </h2>
          </div>

          <div className="flex items-center gap-2.5">
            <select
              aria-label="Status operacional do equipamento"
              value={asset.status}
              onChange={(e) =>
                onUpdateAsset(asset.id, {
                  status: e.target.value as AssetStatus,
                })
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              {(Object.keys(ASSET_STATUS_LABELS) as AssetStatus[]).map((st) => (
                <option key={st} value={st}>
                  {ASSET_STATUS_LABELS[st]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navegação de Engenharia */}
        <div className="flex flex-wrap items-center gap-1.5 px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07142c]">
          {(
            [
              {
                id: 'apps',
                label: `Aplicações & Documentação (${apps.length})`,
                icon: AppWindow,
              },
              {
                id: 'network',
                label: `Configurações de Rede (${nics.length})`,
                icon: Network,
              },
              {
                id: 'policies',
                label: `Políticas de Acesso (${policies.length})`,
                icon: ShieldCheck,
              },
              {
                id: 'hardware',
                label: 'SO, Hardware & Rack',
                icon: Cpu,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Conteúdo da Aba Ativa */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* ABA 1: APLICAÇÕES & DOCUMENTAÇÃO */}
          {activeTab === 'apps' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Serviços, Aplicações Hospedadas & Runbooks Técnicos
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Gerencie cada aplicação executada neste equipamento, método de acesso, referência no cofre e documentação operacional.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewAppForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Aplicação
                </button>
              </div>

              {showNewAppForm && (
                <form
                  onSubmit={handleAddApp}
                  className="rounded-xl border border-cyan-500/40 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-3"
                >
                  <div className="text-xs font-bold text-cyan-700 dark:text-cyan-400">
                    Nova Aplicação dentro de {asset.tag}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Nome da Aplicação / Serviço
                      </label>
                      <input
                        type="text"
                        required
                        value={newAppName}
                        onChange={(e) => setNewAppName(e.target.value)}
                        placeholder="Ex: API Gateway Pagamentos"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Versão
                      </label>
                      <input
                        type="text"
                        value={newAppVersion}
                        onChange={(e) => setNewAppVersion(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Ambiente
                      </label>
                      <select
                        value={newAppEnv}
                        onChange={(e) =>
                          setNewAppEnv(
                            e.target.value as HostedApplication['environment']
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="Produção">Produção</option>
                        <option value="Homologação">Homologação</option>
                        <option value="DR / Standby">DR / Standby</option>
                        <option value="Gerência">Gerência</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Stack / Runtime
                      </label>
                      <input
                        type="text"
                        value={newAppStack}
                        onChange={(e) => setNewAppStack(e.target.value)}
                        placeholder="Ex: Docker + Node 22 + Redis"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Porta / Protocolo
                      </label>
                      <input
                        type="text"
                        value={newAppPort}
                        onChange={(e) => setNewAppPort(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Equipe Responsável
                      </label>
                      <select
                        value={newAppTeam}
                        onChange={(e) => setNewAppTeam(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        {groups.map((g) => (
                          <option key={g.id} value={g.name}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        URL / Endpoint de Acesso
                      </label>
                      <input
                        type="text"
                        value={newAppUrl}
                        onChange={(e) => setNewAppUrl(e.target.value)}
                        placeholder="https://app.cliente.com.br"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Método de Acesso
                      </label>
                      <input
                        type="text"
                        value={newAppAccessType}
                        onChange={(e) => setNewAppAccessType(e.target.value)}
                        placeholder="SSO SAML / Bastion SSH + MFA"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Conta / Perfil de Acesso
                      </label>
                      <input
                        type="text"
                        value={newAppAccount}
                        onChange={(e) => setNewAppAccount(e.target.value)}
                        placeholder="Ex: svc_erp_prod · Role Admin N3"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Referência no Cofre (Vault / PAM)
                      </label>
                      <input
                        type="text"
                        value={newAppVault}
                        onChange={(e) => setNewAppVault(e.target.value)}
                        placeholder="Ex: Vault: kv/prod/cliente/app"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Documentação / Runbook Inicial
                    </label>
                    <textarea
                      rows={3}
                      value={newAppDoc}
                      onChange={(e) => setNewAppDoc(e.target.value)}
                      placeholder="Arquitetura, comandos de restart, caminhos de logs, plano de contingência..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewAppForm(false)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-cyan-600 hover:bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Salvar Aplicação
                    </button>
                  </div>
                </form>
              )}

              {apps.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
                  <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Nenhuma aplicação documentada neste equipamento
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Adicione as aplicações, APIs, bancos ou serviços executados dentro deste hardware junto com seus acessos e runbooks.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  {/* Lista de Aplicações */}
                  <div className="lg:col-span-4 space-y-2">
                    {apps.map((app) => {
                      const isSel = activeApp?.id === app.id;
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => {
                            setSelectedAppId(app.id);
                            setEditingDoc(false);
                          }}
                          className={`w-full text-left rounded-xl border p-3 transition-all ${
                            isSel
                              ? 'border-cyan-500 bg-cyan-50/70 dark:bg-cyan-950/40 dark:border-cyan-400'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {app.name}
                            </span>
                            <span
                              className={`w-2 h-2 rounded-sm shrink-0 ${
                                app.status === 'degraded'
                                  ? 'bg-red-500'
                                  : app.status === 'maintenance'
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-500'
                              }`}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            <span className="font-mono">{app.version}</span>
                            <span>{app.environment}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Detalhe de Acesso + Documentação da Aplicação */}
                  {activeApp && (
                    <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {activeApp.name}
                            </h4>
                            <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300">
                              {activeApp.environment}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {activeApp.runtimeStack} · {activeApp.portAndProtocol} · Equipe: {activeApp.ownerTeam}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Status da aplicação"
                            value={activeApp.status}
                            onChange={(e) =>
                              handleUpdateActiveApp({
                                status: e.target.value as HostedApplication['status'],
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          >
                            <option value="running">Operacional</option>
                            <option value="degraded">Degradada</option>
                            <option value="maintenance">Em Manutenção</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteApp(activeApp.id)}
                            title="Remover aplicação"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Bloco de Acesso e Cofre */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <ExternalLink className="w-3 h-3 text-cyan-500" />
                              Endpoint / URL de Acesso
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopy('url', activeApp.accessUrl)}
                              className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                            >
                              {copiedKey === 'url' ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              {copiedKey === 'url' ? 'Copiado' : 'Copiar'}
                            </button>
                          </div>
                          <p className="font-mono font-semibold text-slate-900 dark:text-cyan-300 break-all">
                            {activeApp.accessUrl}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Método: {activeApp.accessType}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <KeyRound className="w-3 h-3 text-amber-500" />
                              Conta / Cofre PAM
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy('vault', activeApp.vaultReference)
                              }
                              className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1"
                            >
                              {copiedKey === 'vault' ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              {copiedKey === 'vault' ? 'Copiado' : 'Copiar Cofre'}
                            </button>
                          </div>
                          <p className="font-mono font-semibold text-slate-900 dark:text-white break-all">
                            {activeApp.accessAccountOrRole}
                          </p>
                          <p className="font-mono text-[11px] text-amber-600 dark:text-amber-400 break-all">
                            {activeApp.vaultReference}
                          </p>
                        </div>
                      </div>

                      {/* Documentação / Runbook */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                        <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                            <FileText className="w-3.5 h-3.5 text-cyan-500" />
                            Documentação Técnica & Runbook Operacional
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingDoc((v) => !v)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                          >
                            <Edit3 className="w-3 h-3" />
                            {editingDoc ? 'Concluir Edição' : 'Editar Documentação'}
                          </button>
                        </div>

                        <div className="p-3.5">
                          {editingDoc ? (
                            <textarea
                              rows={8}
                              value={activeApp.documentationMarkdown}
                              onChange={(e) =>
                                handleUpdateActiveApp({
                                  documentationMarkdown: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-mono leading-relaxed dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          ) : (
                            <div className="space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans">
                              {activeApp.documentationMarkdown.split('\n').map((line, i) => {
                                if (line.startsWith('## ')) {
                                  return (
                                    <h5
                                      key={i}
                                      className="text-xs font-bold text-slate-900 dark:text-cyan-300 pt-2 first:pt-0"
                                    >
                                      {line.replace(/^##\s*/, '')}
                                    </h5>
                                  );
                                }
                                return (
                                  <p key={i} className="font-mono text-[11.5px]">
                                    {line || '\u00A0'}
                                  </p>
                                );
                              })}
                            </div>
                          )}
                          <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-mono text-slate-400">
                            Última revisão da documentação: {activeApp.lastUpdatedAt}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ABA 2: CONFIGURAÇÕES DE REDE */}
          {activeTab === 'network' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Hostname FQDN
                  </label>
                  <input
                    type="text"
                    value={asset.hostname ?? ''}
                    onChange={(e) =>
                      onUpdateAsset(asset.id, { hostname: e.target.value })
                    }
                    placeholder="srv-app01.cliente.internal"
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    IP Principal / Endpoint
                  </label>
                  <input
                    type="text"
                    value={asset.ipOrEndpoint}
                    onChange={(e) =>
                      onUpdateAsset(asset.id, { ipOrEndpoint: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Domínio / Cluster / VRF
                  </label>
                  <input
                    type="text"
                    value={asset.domainOrVrf ?? ''}
                    onChange={(e) =>
                      onUpdateAsset(asset.id, { domainOrVrf: e.target.value })
                    }
                    placeholder="VRF-PROD · vSphere"
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Console OOB (iDRAC / iLO)
                  </label>
                  <input
                    type="text"
                    value={asset.managementUrl ?? ''}
                    onChange={(e) =>
                      onUpdateAsset(asset.id, { managementUrl: e.target.value })
                    }
                    placeholder="https://172.16.99.21"
                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Interfaces de Rede (NICs, VLANs, Bonding & Endereçamento)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewNicForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Interface
                </button>
              </div>

              {showNewNicForm && (
                <form
                  onSubmit={handleAddNic}
                  className="rounded-xl border border-cyan-500/40 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-3"
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      required
                      value={nicName}
                      onChange={(e) => setNicName(e.target.value)}
                      placeholder="Interface (ex: eno1)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={nicVlan}
                      onChange={(e) => setNicVlan(e.target.value)}
                      placeholder="VLAN (ex: VLAN 110)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      required
                      value={nicIp}
                      onChange={(e) => setNicIp(e.target.value)}
                      placeholder="IP/CIDR (ex: 10.24.10.15/24)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={nicGw}
                      onChange={(e) => setNicGw(e.target.value)}
                      placeholder="Gateway (ex: 10.24.10.1)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={nicDns}
                      onChange={(e) => setNicDns(e.target.value)}
                      placeholder="DNS"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={nicMac}
                      onChange={(e) => setNicMac(e.target.value)}
                      placeholder="MAC Address"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={nicSpeed}
                      onChange={(e) => setNicSpeed(e.target.value)}
                      placeholder="Link (ex: 25 Gbps SFP28)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={nicBond}
                      onChange={(e) => setNicBond(e.target.value)}
                      placeholder="Bond (ex: LACP 802.3ad)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewNicForm(false)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Adicionar NIC
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Interface</th>
                      <th className="py-2.5 px-3">VLAN / Segmento</th>
                      <th className="py-2.5 px-3">IP / Máscara</th>
                      <th className="py-2.5 px-3">Gateway / DNS</th>
                      <th className="py-2.5 px-3">Link & Bond</th>
                      <th className="py-2.5 px-3 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {nics.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-6 text-center text-slate-400"
                        >
                          Nenhuma interface detalhada cadastrada ainda.
                        </td>
                      </tr>
                    ) : (
                      nics.map((n) => (
                        <tr key={n.id}>
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 dark:text-cyan-300">
                            <div>{n.interfaceName}</div>
                            {n.macAddress && (
                              <div className="text-[10px] text-slate-400 font-normal">
                                {n.macAddress}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                            {n.vlan}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-900 dark:text-white">
                            {n.ipAddress}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">
                            <div>GW: {n.gateway}</div>
                            {n.dnsServers && (
                              <div className="text-[10px] text-slate-400">
                                DNS: {n.dnsServers}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                            <div>{n.linkSpeed}</div>
                            {n.bondMode && (
                              <div className="text-[10px] text-cyan-600 dark:text-cyan-400">
                                {n.bondMode}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteNic(n.id)}
                              className="p-1 text-slate-400 hover:text-red-500"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ABA 3: POLÍTICAS DE ACESSO & SEGURANÇA */}
          {activeTab === 'policies' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Políticas de Acesso, Bastion Zero-Trust & Regras de Firewall
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Controle quem pode acessar este servidor, por quais portas, com qual método MFA/PAM e quais origens são autorizadas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewPolForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Política
                </button>
              </div>

              {showNewPolForm && (
                <form
                  onSubmit={handleAddPolicy}
                  className="rounded-xl border border-cyan-500/40 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={polName}
                      onChange={(e) => setPolName(e.target.value)}
                      placeholder="Nome da Política (ex: SSH Bastion N3)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      required
                      value={polSource}
                      onChange={(e) => setPolSource(e.target.value)}
                      placeholder="Origem (ex: JumpHost 10.24.99.50)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={polPort}
                      onChange={(e) => setPolPort(e.target.value)}
                      placeholder="Protocolo/Porta (ex: TCP 22)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={polAuth}
                      onChange={(e) => setPolAuth(e.target.value)}
                      placeholder="Autenticação (ex: MFA + Chave Ed25519)"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={polRoles}
                      onChange={(e) => setPolRoles(e.target.value)}
                      placeholder="Perfis Autorizados"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <select
                      value={polAction}
                      onChange={(e) =>
                        setPolAction(e.target.value as AccessPolicyAction)
                      }
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="mfa_required">Exige MFA</option>
                      <option value="pam_approval">Cofre PAM / Aprovação</option>
                      <option value="allow">Permitido</option>
                      <option value="deny">Bloqueado</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={polNotes}
                    onChange={(e) => setPolNotes(e.target.value)}
                    placeholder="Observações de auditoria / conformidade LGPD..."
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowNewPolForm(false)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Salvar Política
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                {policies.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                    Nenhuma política de acesso cadastrada para este ativo.
                  </div>
                ) : (
                  policies.map((pol) => {
                    const badge = POLICY_ACTION_META[pol.action];
                    return (
                      <div
                        key={pol.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Lock className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {pol.name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                            <span>
                              Origem: <strong className="font-mono">{pol.source}</strong>
                            </span>
                            <span>
                              Porta: <strong className="font-mono">{pol.protocolPort}</strong>
                            </span>
                            <span>Auth: {pol.authMethod}</span>
                            <span>Perfis: {pol.allowedRoles}</span>
                          </div>
                          {pol.notes && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {pol.notes}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeletePolicy(pol.id)}
                          className="p-1.5 text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ABA 4: SO, HARDWARE & POSICIONAMENTO EM RACK */}
          {activeTab === 'hardware' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sistema Operacional / Firmware
                  </label>
                  <input
                    type="text"
                    value={asset.osOrVersion}
                    onChange={(e) =>
                      onUpdateAsset(asset.id, { osOrVersion: e.target.value })
                    }
                    placeholder="Ex: Ubuntu Server 24.04 LTS / ESXi 8.0"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Modelo de Hardware
                  </label>
                  <input
                    type="text"
                    value={asset.hardwareModel ?? ''}
                    onChange={(e) =>
                      onUpdateAsset(asset.id, { hardwareModel: e.target.value })
                    }
                    placeholder="Ex: Dell PowerEdge R760"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Capacidade / Interfaces Resumo
                  </label>
                  <input
                    type="text"
                    value={asset.portsInfo ?? ''}
                    onChange={(e) =>
                      onUpdateAsset(asset.id, { portsInfo: e.target.value })
                    }
                    placeholder="Dual Xeon 64c · 512GB · 4x 25GbE"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Rack Alocado
                  </label>
                  <select
                    value={asset.rackId ?? ''}
                    onChange={(e) => {
                      const nextRack = racks.find((r) => r.id === e.target.value);
                      onUpdateAsset(asset.id, {
                        rackId: nextRack?.id,
                        rackZone: nextRack?.zone,
                        clientId: nextRack?.clientId ?? asset.clientId,
                      });
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="">Sem Rack (Cloud / Remoto)</option>
                    {racks.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} · {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Slot U Inicial & Altura (U)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={48}
                      value={asset.uPosition ?? 1}
                      onChange={(e) =>
                        onUpdateAsset(asset.id, {
                          uPosition: Number(e.target.value),
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <select
                      value={asset.uHeight ?? 2}
                      onChange={(e) =>
                        onUpdateAsset(asset.id, {
                          uHeight: Number(e.target.value),
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value={1}>1U</option>
                      <option value={2}>2U</option>
                      <option value={4}>4U</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Consumo (Watts) & CPU (%)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={50}
                      value={asset.powerWatts ?? 400}
                      onChange={(e) =>
                        onUpdateAsset(asset.id, {
                          powerWatts: Number(e.target.value),
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={asset.cpuPct ?? 40}
                      onChange={(e) =>
                        onUpdateAsset(asset.id, {
                          cpuPct: Number(e.target.value),
                        })
                      }
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notas de Arquitetura & Dependências
                </label>
                <textarea
                  rows={3}
                  value={asset.notes}
                  onChange={(e) =>
                    onUpdateAsset(asset.id, { notes: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <Terminal className="w-3.5 h-3.5 text-cyan-500" />
                  Dependências Upstream ({asset.dependsOnIds.length}) — Criticidade:{' '}
                  {ASSET_CRITICALITY_LABELS[asset.criticality]}
                </div>
                <div className="flex flex-wrap gap-2">
                  {allAssets
                    .filter((other) => other.id !== asset.id)
                    .map((other) => {
                      const linked = asset.dependsOnIds.includes(other.id);
                      return (
                        <button
                          key={other.id}
                          type="button"
                          onClick={() => {
                            const nextDeps = linked
                              ? asset.dependsOnIds.filter((d) => d !== other.id)
                              : [...asset.dependsOnIds, other.id];
                            onUpdateAsset(asset.id, { dependsOnIds: nextDeps });
                          }}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                            linked
                              ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/70 dark:text-cyan-300'
                              : 'border-slate-200 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                          }`}
                        >
                          {linked ? '✓ ' : '+ '}
                          {other.tag}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
