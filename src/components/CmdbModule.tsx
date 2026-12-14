import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AppWindow,
  Box,
  Building2,
  Cpu,
  Database,
  FileCode2,
  Flame,
  Globe,
  HardDrive,
  KeyRound,
  Laptop,
  Layers,
  Lock,
  Network,
  Plus,
  Radio,
  Router,
  Server,
  Shield,
  SlidersHorizontal,
  Table2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type {
  AssetCriticality,
  AssetStatus,
  AssetType,
  MonitoringEvent,
} from '../types/itsm';
import {
  ASSET_CRITICALITY_LABELS,
  ASSET_STATUS_LABELS,
  ASSET_TYPE_LABELS,
  calculateBlastRadius,
  formatCurrencyBrl,
  formatDateTimeBr,
} from '../utils/itil';
import { AssetEngineeringWorkbench } from './cmdb/AssetEngineeringWorkbench';
import { Datacenter360Scene } from './cmdb/Datacenter360Scene';
import { RackElevationView } from './cmdb/RackElevationView';

interface CmdbModuleProps {
  globalSearch: string;
  onSelectTicket: (ticketId: string) => void;
}

type CmdbViewMode =
  | 'datacenter360'
  | 'racks'
  | 'topology'
  | 'inventory'
  | 'itom_itam';

const RACK_ACCENT_OPTIONS = [
  { hex: '#22d3ee', label: 'Ciano' },
  { hex: '#38bdf8', label: 'Azul Oceano' },
  { hex: '#818cf8', label: 'Índigo' },
  { hex: '#34d399', label: 'Esmeralda' },
  { hex: '#fbbf24', label: 'Âmbar' },
];

export function CmdbModule({ globalSearch, onSelectTicket }: CmdbModuleProps) {
  const {
    state,
    nowMs,
    createRack,
    createAsset,
    updateAsset,
    triggerMonitoringIngest,
    addSoftwareLicense,
    addSslCertificate,
    importDiscoveredAssets,
  } = useItsm();
  const [viewMode, setViewMode] = useState<CmdbViewMode>('datacenter360');
  const [clientScopeFilter, setClientScopeFilter] = useState<string>('global');

  // Estados ITOM / Discovery / ITAM-SAM
  const [monSource, setMonSource] = useState<MonitoringEvent['source']>('Prometheus');
  const [monAssetTag, setMonAssetTag] = useState<string>(state.assets[0]?.tag ?? '');
  const [monMetricName, setMonMetricName] = useState('CPU Load / Latência');
  const [monMetricValue, setMonMetricValue] = useState('94% · 180ms');
  const [monSeverity, setMonSeverity] = useState<MonitoringEvent['severity']>('critical');
  const [monCpuPct, setMonCpuPct] = useState<number>(94);
  const [monTempC, setMonTempC] = useState<number>(61);
  const [monAutoIncident, setMonAutoIncident] = useState<boolean>(true);
  const [monResultMsg, setMonResultMsg] = useState<string | null>(null);

  const [discoveryRaw, setDiscoveryRaw] = useState<string>('');
  const [discoveryMsg, setDiscoveryMsg] = useState<string | null>(null);

  const [licName, setLicName] = useState('');
  const [licVendor, setLicVendor] = useState('');
  const [licSeatsTotal, setLicSeatsTotal] = useState(50);
  const [licSeatsUsed, setLicSeatsUsed] = useState(42);
  const [licCostBrl, setLicCostBrl] = useState(3200);
  const [licRenewalDate, setLicRenewalDate] = useState('2027-06-30');

  const [sslDomain, setSslDomain] = useState('');
  const [sslIssuer, setSslIssuer] = useState("Let's Encrypt / DigiCert");
  const [sslExpiresAt, setSslExpiresAt] = useState(
    new Date(Date.now() + 25 * 86_400_000).toISOString().slice(0, 10)
  );
  const [selectedAssetId, setSelectedAssetId] = useState<string>(
    state.assets[0]?.id ?? ''
  );
  const [workbenchAssetId, setWorkbenchAssetId] = useState<string | null>(null);
  const [simulateOutage, setSimulateOutage] = useState(false);
  const [typeFilter, setTypeFilter] = useState<AssetType | 'all'>('all');
  const [showNewAssetModal, setShowNewAssetModal] = useState(false);
  const [showNewRackModal, setShowNewRackModal] = useState(false);

  // Novo Rack por Cliente
  const [rackCode, setRackCode] = useState('');
  const [rackName, setRackName] = useState('');
  const [rackClientId, setRackClientId] = useState<string>(
    state.clients[0]?.id ?? ''
  );
  const [rackLocation, setRackLocation] = useState('Datacenter SP-01 · Sala Cofre Tier III');
  const [rackZone, setRackZone] = useState('Corredor Frio A · Expansão');
  const [rackTotalU, setRackTotalU] = useState(42);
  const [rackPowerKw, setRackPowerKw] = useState(12);
  const [rackAccent, setRackAccent] = useState('#22d3ee');

  // Novo Ativo / Hardware
  const [tag, setTag] = useState('');
  const [name, setName] = useState('');
  const [assetType, setAssetType] = useState<AssetType>('server');
  const [criticality, setCriticality] = useState<AssetCriticality>('tier1');
  const [ownerGroupId, setOwnerGroupId] = useState(state.groups[1]?.id ?? 'grp-n2');
  const [location, setLocation] = useState('Datacenter SP-01 · Sala Cofre');
  const [ipOrEndpoint, setIpOrEndpoint] = useState('');
  const [hostname, setHostname] = useState('');
  const [osOrVersion, setOsOrVersion] = useState('Ubuntu Server 24.04 LTS');
  const [hardwareModel, setHardwareModel] = useState('Dell PowerEdge R760');
  const [rackId, setRackId] = useState<string>(state.racks[1]?.id ?? state.racks[0]?.id ?? '');
  const [uPosition, setUPosition] = useState<number>(6);
  const [uHeight, setUHeight] = useState<number>(2);
  const [powerWatts, setPowerWatts] = useState<number>(650);
  const [costMonthlyBrl, setCostMonthlyBrl] = useState(5800);
  const [assetClientId, setAssetClientId] = useState<string>(
    state.clients[0]?.id ?? ''
  );
  const [openWorkbenchAfterCreate, setOpenWorkbenchAfterCreate] = useState(true);

  const effectiveClientFilter =
    clientScopeFilter !== 'global'
      ? clientScopeFilter
      : state.activeClientFilter;

  const clientNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    state.clients.forEach((c) => {
      map[c.id] = c.name;
    });
    return map;
  }, [state.clients]);

  const scopedRacks = useMemo(() => {
    if (effectiveClientFilter === 'all') return state.racks;
    return state.racks.filter((r) => r.clientId === effectiveClientFilter);
  }, [state.racks, effectiveClientFilter]);

  const scopedAssets = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return state.assets.filter((a) => {
      if (effectiveClientFilter !== 'all' && a.clientId !== effectiveClientFilter) {
        return false;
      }
      if (q) {
        const hay = `${a.tag} ${a.name} ${a.location} ${a.ipOrEndpoint} ${a.rackId ?? ''} ${a.hardwareModel ?? ''} ${a.osOrVersion}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.assets, effectiveClientFilter, globalSearch]);

  const filteredAssets = useMemo(() => {
    if (typeFilter === 'all') return scopedAssets;
    return scopedAssets.filter((a) => a.type === typeFilter);
  }, [scopedAssets, typeFilter]);

  const selectedAsset =
    scopedAssets.find((a) => a.id === selectedAssetId) ??
    scopedAssets.find((a) => a.type === 'server' && a.rackId) ??
    scopedAssets[0] ??
    null;

  const workbenchAsset = workbenchAssetId
    ? state.assets.find((a) => a.id === workbenchAssetId) ?? null
    : null;

  // Cálculo recursivo de impacto downstream
  const impactedAssetIds = useMemo(() => {
    if (!selectedAsset) return new Set<string>();
    const impacted = new Set<string>();
    const queue = [selectedAsset.id];
    while (queue.length > 0) {
      const current = queue.shift()!;
      state.assets.forEach((candidate) => {
        if (
          candidate.dependsOnIds.includes(current) &&
          !impacted.has(candidate.id)
        ) {
          impacted.add(candidate.id);
          queue.push(candidate.id);
        }
      });
    }
    return impacted;
  }, [selectedAsset, state.assets]);

  const relatedTickets = useMemo(() => {
    if (!selectedAsset) return [];
    return state.tickets.filter(
      (t) =>
        t.assetId === selectedAsset.id ||
        (simulateOutage && t.assetId && impactedAssetIds.has(t.assetId))
    );
  }, [state.tickets, selectedAsset, simulateOutage, impactedAssetIds]);

  const metrics = useMemo(() => {
    const totalCost = scopedAssets.reduce((acc, a) => acc + a.costMonthlyBrl, 0);
    const totalWatts = scopedAssets.reduce(
      (acc, a) => acc + (a.powerWatts ?? 0),
      0
    );
    const totalApps = scopedAssets.reduce(
      (acc, a) => acc + (a.hostedApps?.length ?? 0),
      0
    );
    return {
      totalCost,
      totalKw: (totalWatts / 1000).toFixed(2),
      racksCount: scopedRacks.length,
      totalApps,
    };
  }, [scopedAssets, scopedRacks]);

  const handleOpenNewRackModal = () => {
    const nextIdx = state.racks.length + 1;
    setRackCode(`RACK-C${nextIdx}`);
    setRackName('');
    setRackClientId(
      effectiveClientFilter !== 'all'
        ? effectiveClientFilter
        : state.clients[0]?.id ?? ''
    );
    setShowNewRackModal(true);
  };

  const handleCreateRack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rackCode.trim() || !rackName.trim()) return;
    const created = createRack({
      code: rackCode.trim().toUpperCase(),
      name: rackName.trim(),
      clientId: rackClientId || null,
      datacenterLocation: rackLocation.trim() || 'Datacenter SP-01',
      zone: rackZone.trim() || 'Corredor Frio',
      totalU: Number(rackTotalU) || 42,
      powerCapacityKw: Number(rackPowerKw) || 12,
      accentHex: rackAccent,
    });
    setRackId(created.id);
    if (created.clientId) setAssetClientId(created.clientId);
    setShowNewRackModal(false);
    setViewMode('racks');
  };

  const handleQuickAddToRack = (targetRackId: string, targetU: number) => {
    const rackObj = state.racks.find((r) => r.id === targetRackId);
    setRackId(targetRackId);
    setUPosition(targetU);
    if (rackObj?.clientId) {
      setAssetClientId(rackObj.clientId);
    }
    setAssetType('server');
    setUHeight(2);
    setHardwareModel('Dell PowerEdge R760');
    setOsOrVersion('Ubuntu Server 24.04 LTS');
    setShowNewAssetModal(true);
  };

  const handleCreateAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tag.trim() || !name.trim()) return;
    const rackDef = state.racks.find((r) => r.id === rackId);
    const isRackHardware = Boolean(rackDef);
    const resolvedClient = rackDef?.clientId ?? (assetClientId || null);
    const cleanIp = ipOrEndpoint.trim() || '10.24.10.50';
    const cleanHost = hostname.trim() || `${tag.trim().toLowerCase()}.internal`;

    const created = createAsset({
      tag: tag.trim().toUpperCase(),
      name: name.trim(),
      type: assetType,
      status: 'production',
      criticality,
      clientId: resolvedClient,
      ownerGroupId,
      custodianName: 'Equipe Infraestrutura',
      location: rackDef
        ? `${rackDef.datacenterLocation} · ${rackDef.code}`
        : location.trim() || 'Matriz',
      ipOrEndpoint: cleanIp,
      hostname: cleanHost,
      osOrVersion: osOrVersion.trim() || 'Linux / Firmware Corporativo',
      dependsOnIds: [],
      costMonthlyBrl: Number(costMonthlyBrl) || 0,
      warrantyUntil: '2029-12-31',
      notes: 'Equipamento alocado no CMDB com gerenciamento de SO, aplicações, rede e segurança.',
      rackId: rackDef ? rackDef.id : undefined,
      rackZone: rackDef ? rackDef.zone : undefined,
      uPosition: isRackHardware ? Math.max(1, Math.min(48, Number(uPosition) || 1)) : undefined,
      uHeight: isRackHardware ? Math.max(1, Math.min(6, Number(uHeight) || 2)) : undefined,
      powerWatts: isRackHardware ? Math.max(60, Number(powerWatts) || 400) : undefined,
      tempC: isRackHardware ? 37 : undefined,
      cpuPct: isRackHardware ? 28 : undefined,
      hardwareModel: hardwareModel.trim() || undefined,
      portsInfo: isRackHardware ? '2x 25GbE SFP28 · Gerência OOB' : undefined,
      networkInterfaces: isRackHardware
        ? [
            {
              id: `nic-${Date.now()}`,
              interfaceName: 'eno1 · Produção',
              vlan: 'VLAN 110 · Produção',
              ipAddress: `${cleanIp}/24`,
              gateway: '10.24.10.1',
              dnsServers: '10.24.0.10',
              linkSpeed: '25 Gbps SFP28',
              bondMode: 'LACP 802.3ad',
            },
          ]
        : [],
      accessPolicies: isRackHardware
        ? [
            {
              id: `pol-${Date.now()}`,
              name: 'Acesso Administrativo Zero-Trust',
              source: 'Bastion N2/N3 (172.16.99.50)',
              protocolPort: 'TCP 22 / 443',
              authMethod: 'SSO + MFA + Cofre PAM',
              allowedRoles: 'Infraestrutura N2, Engenharia N3',
              action: 'mfa_required',
            },
          ]
        : [],
      hostedApps: [],
    });

    setSelectedAssetId(created.id);
    setTag('');
    setName('');
    setIpOrEndpoint('');
    setHostname('');
    setShowNewAssetModal(false);
    if (openWorkbenchAfterCreate) {
      setWorkbenchAssetId(created.id);
    }
  };

  const renderAssetIcon = (type: AssetType) => {
    switch (type) {
      case 'firewall':
        return <Shield className="w-4 h-4 text-rose-500 shrink-0" />;
      case 'switch':
      case 'network':
        return <Router className="w-4 h-4 text-teal-500 shrink-0" />;
      case 'storage':
        return <HardDrive className="w-4 h-4 text-indigo-500 shrink-0" />;
      case 'database':
        return <Database className="w-4 h-4 text-amber-500 shrink-0" />;
      case 'cloud':
        return <Globe className="w-4 h-4 text-sky-500 shrink-0" />;
      case 'workstation':
        return <Laptop className="w-4 h-4 text-slate-500 shrink-0" />;
      case 'software':
        return <Cpu className="w-4 h-4 text-cyan-500 shrink-0" />;
      default:
        return <Server className="w-4 h-4 text-blue-500 shrink-0" />;
    }
  };

  // Posicionamento em camadas no grafo de topologia (sem sobreposição para qualquer cliente)
  const topologyNodes = useMemo(() => {
    const preferredOrder = [
      'ast-erp',
      'ast-crm',
      'ast-idp',
      'ast-db-prod',
      'ast-srv-erp',
      'ast-k8s',
      'ast-vp-srv-pep',
      'ast-vp-srv-pacs',
      'ast-vp-srv-hl7',
      'ast-srv-hv01',
      'ast-srv-hv02',
      'ast-vp-sto-nas',
      'ast-sto-tier2',
      'ast-sto-nvme',
      'ast-sw-san',
      'ast-vp-sw-tor',
      'ast-sw-tor-b',
      'ast-sw-core',
      'ast-vp-fw',
      'ast-fw-core',
      'ast-fw-ha',
    ];

    if (effectiveClientFilter !== 'all') {
      const layerRank: Record<AssetType, number> = {
        software: 0,
        cloud: 0,
        workstation: 0,
        database: 1,
        server: 1,
        storage: 2,
        switch: 3,
        network: 3,
        firewall: 3,
      };
      const sorted = [...scopedAssets]
        .sort((a, b) => {
          const la = layerRank[a.type] ?? 1;
          const lb = layerRank[b.type] ?? 1;
          if (la !== lb) return la - lb;
          const ia = preferredOrder.indexOf(a.id);
          const ib = preferredOrder.indexOf(b.id);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        })
        .slice(0, 12);

      const cols = 3;
      return sorted.map((asset, idx) => ({
        asset,
        pos: {
          x: 40 + (idx % cols) * 220,
          y: 28 + Math.floor(idx / cols) * 114,
        },
      }));
    }

    const coords: Record<string, { x: number; y: number }> = {
      'ast-erp': { x: 40, y: 24 },
      'ast-crm': { x: 260, y: 24 },
      'ast-idp': { x: 480, y: 24 },
      'ast-db-prod': { x: 40, y: 126 },
      'ast-srv-erp': { x: 260, y: 126 },
      'ast-k8s': { x: 480, y: 126 },
      'ast-srv-hv01': { x: 40, y: 228 },
      'ast-srv-hv02': { x: 260, y: 228 },
      'ast-sto-nvme': { x: 480, y: 228 },
      'ast-sw-san': { x: 40, y: 330 },
      'ast-sw-tor-b': { x: 260, y: 330 },
      'ast-sw-core': { x: 480, y: 330 },
      'ast-fw-core': { x: 150, y: 432 },
      'ast-fw-ha': { x: 380, y: 432 },
    };

    const sorted = [...scopedAssets]
      .filter((a) => Boolean(coords[a.id]) || a.criticality === 'tier1')
      .sort((a, b) => {
        const ia = preferredOrder.indexOf(a.id);
        const ib = preferredOrder.indexOf(b.id);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      })
      .slice(0, 14);

    let extraIdx = 0;
    return sorted.map((asset) => {
      if (coords[asset.id]) {
        return { asset, pos: coords[asset.id] };
      }
      const fallback = {
        x: 40 + (extraIdx % 3) * 220,
        y: 534 + Math.floor(extraIdx / 3) * 102,
      };
      extraIdx += 1;
      return { asset, pos: fallback };
    });
  }, [scopedAssets, effectiveClientFilter]);

  const renderSelectedInspector = () => {
    if (!selectedAsset) {
      return (
        <div className="luminous-card luminous-slate p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Nenhum ativo selecionado neste filtro de cliente.
        </div>
      );
    }

    const ownerClient = state.clients.find((c) => c.id === selectedAsset.clientId);
    const appsCount = selectedAsset.hostedApps?.length ?? 0;
    const nicsCount = selectedAsset.networkInterfaces?.length ?? 0;
    const policiesCount = selectedAsset.accessPolicies?.length ?? 0;

    return (
      <div className="luminous-card luminous-cyan p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-mono text-cyan-600 dark:text-cyan-400">
              {renderAssetIcon(selectedAsset.type)}
              <span className="truncate">
                {selectedAsset.tag} · {ASSET_TYPE_LABELS[selectedAsset.type]}
              </span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
              {selectedAsset.name}
            </h3>
            {selectedAsset.hardwareModel && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {selectedAsset.hardwareModel}
              </p>
            )}
          </div>

          <select
            aria-label="Alterar status do ativo"
            value={selectedAsset.status}
            onChange={(e) =>
              updateAsset(selectedAsset.id, {
                status: e.target.value as AssetStatus,
              })
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 shrink-0"
          >
            {(Object.keys(ASSET_STATUS_LABELS) as AssetStatus[]).map((st) => (
              <option key={st} value={st}>
                {ASSET_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>

        {/* Botão Principal para Engenharia Completa (SO, Apps, Documentação, Rede, Políticas) */}
        <button
          type="button"
          onClick={() => setWorkbenchAssetId(selectedAsset.id)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:brightness-110 transition-all"
        >
          <SlidersHorizontal className="w-4 h-4" />
          Abrir Engenharia: SO, Apps, Rede & Políticas
        </button>

        {/* Contadores de Documentação & Rede do Equipamento */}
        <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
          <button
            type="button"
            onClick={() => setWorkbenchAssetId(selectedAsset.id)}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2 hover:border-cyan-400/60"
          >
            <div className="flex items-center justify-center gap-1 text-slate-500 dark:text-slate-400">
              <AppWindow className="w-3 h-3 text-cyan-500" />
              <span>Apps</span>
            </div>
            <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
              {appsCount}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setWorkbenchAssetId(selectedAsset.id)}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2 hover:border-cyan-400/60"
          >
            <div className="flex items-center justify-center gap-1 text-slate-500 dark:text-slate-400">
              <Network className="w-3 h-3 text-sky-500" />
              <span>NICs</span>
            </div>
            <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
              {nicsCount}
            </div>
          </button>
          <button
            type="button"
            onClick={() => setWorkbenchAssetId(selectedAsset.id)}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2 hover:border-cyan-400/60"
          >
            <div className="flex items-center justify-center gap-1 text-slate-500 dark:text-slate-400">
              <Lock className="w-3 h-3 text-amber-500" />
              <span>Políticas</span>
            </div>
            <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
              {policiesCount}
            </div>
          </button>
        </div>

        {simulateOutage && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200">
            <strong>Raio de Impacto:</strong> uma falha em{' '}
            <span className="font-mono font-bold">{selectedAsset.tag}</span> afeta{' '}
            <strong>{impactedAssetIds.size}</strong> serviço(s) dependente(s).
          </div>
        )}

        {selectedAsset.rackId && (
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-cyan-500/25 bg-slate-50 dark:bg-slate-950/70 p-3 text-xs">
            <div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Server className="w-3 h-3 text-cyan-500" />
                <span>Rack / Slot</span>
              </div>
              <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                {selectedAsset.rackId} · U{selectedAsset.uPosition}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Zap className="w-3 h-3 text-amber-500" />
                <span>Energia</span>
              </div>
              <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {selectedAsset.powerWatts ?? 400} W
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Flame className="w-3 h-3 text-sky-500" />
                <span>CPU / Temp</span>
              </div>
              <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {selectedAsset.cpuPct ?? 40}% · {selectedAsset.tempC ?? 38}°C
              </div>
            </div>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-3 text-xs border-y border-slate-100 dark:border-slate-800 py-3.5">
          <div>
            <dt className="text-slate-400">Cliente</dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 truncate">
              {ownerClient ? ownerClient.name : 'Infraestrutura MSP'}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Sistema Operacional</dt>
            <dd className="font-medium text-slate-800 dark:text-slate-200 mt-0.5 truncate">
              {selectedAsset.osOrVersion}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">IP / Hostname</dt>
            <dd className="font-mono text-slate-800 dark:text-slate-200 mt-0.5 truncate">
              {selectedAsset.ipOrEndpoint}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Custo Mensal</dt>
            <dd className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
              {formatCurrencyBrl(selectedAsset.costMonthlyBrl)}
            </dd>
          </div>
        </dl>

        {/* Preview rápido das aplicações hospedadas */}
        {appsCount > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Aplicações Instaladas ({appsCount})
            </div>
            {selectedAsset.hostedApps!.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => setWorkbenchAssetId(selectedAsset.id)}
                className="w-full text-left flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 hover:border-cyan-400/60 text-xs"
              >
                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                  {app.name}
                </span>
                <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400 shrink-0">
                  {app.environment}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Chamados Vinculados ({relatedTickets.length})
          </div>
          {relatedTickets.length === 0 ? (
            <div className="text-xs text-slate-400">
              Nenhum chamado associado a este item de configuração.
            </div>
          ) : (
            <div className="space-y-1.5">
              {relatedTickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTicket(t.id)}
                  className="w-full text-left flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-xs"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    <span className="font-mono text-cyan-600 dark:text-cyan-400 mr-2">
                      {t.code}
                    </span>
                    {t.title}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0">
                    {t.priority}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho KPIs Luminosos CMDB & Datacenter */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="luminous-card luminous-cyan p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Racks Dedicados / Ativos
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {metrics.racksCount} racks · {scopedAssets.length} ICs
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl icon-tile-cyan flex items-center justify-center shrink-0">
            <Server className="w-4 h-4" />
          </div>
        </div>

        <div className="luminous-card luminous-indigo p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Carga Elétrica Datacenter
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {metrics.totalKw} kW
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl icon-tile-indigo flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
        </div>

        <div className="luminous-card luminous-amber p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Apps & Runbooks Mapeados
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {metrics.totalApps} aplicações
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl icon-tile-amber flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
        </div>

        <div className="luminous-card luminous-emerald p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              TCO Mensal Infraestrutura
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
              {formatCurrencyBrl(metrics.totalCost)}
            </p>
          </div>
          <div className="w-9 h-9 rounded-xl icon-tile-emerald flex items-center justify-center shrink-0">
            <HardDrive className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Barra de Navegação, Filtro de Cliente & Ações de Rack/Hardware */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#07142c] border border-slate-200 dark:border-slate-800 shadow-xs">
            {(
              [
                { id: 'datacenter360', label: 'Sala 360° Datacenter', icon: Box },
                { id: 'racks', label: 'Racks 42U & Hardware', icon: Server },
                { id: 'topology', label: 'Topologia & Impacto', icon: Layers },
                { id: 'inventory', label: 'Inventário & Custos', icon: Table2 },
                { id: 'itom_itam', label: 'Observabilidade & ITAM', icon: Radio },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setViewMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#07142c] px-2.5 py-1.5">
            <Building2 className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
            <select
              aria-label="Filtrar racks e hardware por cliente"
              value={clientScopeFilter}
              onChange={(e) => setClientScopeFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none"
            >
              <option value="global">
                Cliente: {state.activeClientFilter === 'all' ? 'Todos os Clientes' : clientNamesById[state.activeClientFilter] ?? 'Filtrado'}
              </option>
              <option value="all">Todos os Clientes ({state.racks.length} Racks)</option>
              {state.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulateOutage((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              simulateOutage
                ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#07142c] dark:text-slate-200'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            {simulateOutage ? 'Simulação Ativa' : 'Simular Queda'}
          </button>

          <button
            type="button"
            onClick={handleOpenNewRackModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-50 dark:bg-cyan-950/50 px-3 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-300 hover:brightness-105 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Rack (Cliente)
          </button>

          <button
            type="button"
            onClick={() => {
              if (scopedRacks[0]) {
                setRackId(scopedRacks[0].id);
                if (scopedRacks[0].clientId) setAssetClientId(scopedRacks[0].clientId);
              }
              setShowNewAssetModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 whitespace-nowrap shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Adicionar Hardware
          </button>
        </div>
      </div>

      {/* MODO 1: Sala 360° Interativa (Three.js) */}
      {viewMode === 'datacenter360' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div className="xl:col-span-8">
            <Datacenter360Scene
              racks={scopedRacks}
              assets={scopedAssets}
              clientNamesById={clientNamesById}
              selectedAssetId={selectedAsset?.id ?? ''}
              impactedAssetIds={impactedAssetIds}
              simulateOutage={simulateOutage}
              onSelectAsset={(id) => setSelectedAssetId(id)}
              onToggleSimulateOutage={() => setSimulateOutage((v) => !v)}
            />
          </div>
          <div className="xl:col-span-4">{renderSelectedInspector()}</div>
        </div>
      )}

      {/* MODO 2: Elevação Física de Racks por Cliente */}
      {viewMode === 'racks' && (
        <div className="grid grid-cols-1 2xl:grid-cols-12 gap-5 items-start">
          <div className="2xl:col-span-8">
            <RackElevationView
              racks={scopedRacks}
              clients={state.clients}
              assets={scopedAssets}
              selectedAssetId={selectedAsset?.id ?? ''}
              impactedAssetIds={impactedAssetIds}
              simulateOutage={simulateOutage}
              onSelectAsset={(id) => setSelectedAssetId(id)}
              onOpenWorkbench={(id) => setWorkbenchAssetId(id)}
              onQuickAddToRack={handleQuickAddToRack}
              onAddRack={handleOpenNewRackModal}
            />
          </div>
          <div className="2xl:col-span-4">{renderSelectedInspector()}</div>
        </div>
      )}

      {/* MODO 3: Topologia & Raio de Impacto */}
      {viewMode === 'topology' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 luminous-card luminous-slate p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Mapa de Dependências e Impacto em Cascata
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Selecione qualquer servidor, storage, switch, firewall ou aplicação para rastrear impacto downstream
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 overflow-x-auto">
              <svg
                viewBox="0 0 700 505"
                className="w-full min-w-[540px] h-auto select-none"
                role="img"
                aria-label="Grafo de dependências de ativos CMDB"
              >
                <defs>
                  <marker
                    id="arrow-dep"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
                  </marker>
                  <marker
                    id="arrow-impact"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#ef4444" />
                  </marker>
                </defs>

                {topologyNodes.map(({ asset, pos }) =>
                  asset.dependsOnIds.map((depId) => {
                    const target = topologyNodes.find(
                      (n) => n.asset.id === depId
                    );
                    if (!target) return null;
                    const isImpactedEdge =
                      simulateOutage &&
                      (impactedAssetIds.has(asset.id) ||
                        asset.id === selectedAsset?.id) &&
                      (depId === selectedAsset?.id || impactedAssetIds.has(depId));

                    return (
                      <line
                        key={`${asset.id}-${depId}`}
                        x1={pos.x + 88}
                        y1={pos.y + 46}
                        x2={target.pos.x + 88}
                        y2={target.pos.y}
                        className={
                          isImpactedEdge
                            ? 'stroke-red-600 dark:stroke-red-400'
                            : 'stroke-slate-300 dark:stroke-slate-700'
                        }
                        strokeWidth={isImpactedEdge ? 2.2 : 1.4}
                        strokeDasharray={isImpactedEdge ? '5 3' : undefined}
                        markerEnd={
                          isImpactedEdge
                            ? 'url(#arrow-impact)'
                            : 'url(#arrow-dep)'
                        }
                      />
                    );
                  })
                )}

                {topologyNodes.map(({ asset, pos }) => {
                  const isSelected = selectedAsset?.id === asset.id;
                  const isImpacted =
                    simulateOutage && impactedAssetIds.has(asset.id);
                  const hasIncident = asset.status === 'incident';

                  return (
                    <g
                      key={asset.id}
                      transform={`translate(${pos.x}, ${pos.y})`}
                      onClick={() => setSelectedAssetId(asset.id)}
                      className="cursor-pointer"
                    >
                      <rect
                        width="176"
                        height="52"
                        rx="9"
                        className={
                          isSelected
                            ? 'fill-sky-50 dark:fill-sky-950/80 stroke-cyan-500 dark:stroke-cyan-400'
                            : isImpacted
                              ? 'fill-red-50 dark:fill-red-950/75 stroke-red-500 dark:stroke-red-400'
                              : hasIncident
                                ? 'fill-white dark:fill-slate-900 stroke-red-500 dark:stroke-red-500'
                                : 'fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700'
                        }
                        strokeWidth={isSelected || isImpacted ? 2 : 1}
                      />
                      <text
                        x="12"
                        y="20"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        className={
                          isImpacted || hasIncident
                            ? 'fill-red-600 dark:fill-red-400'
                            : 'fill-cyan-700 dark:fill-cyan-400'
                        }
                        fontWeight="700"
                      >
                        {asset.tag} · {asset.rackId || asset.criticality.toUpperCase()}
                      </text>
                      <text
                        x="12"
                        y="37"
                        fontSize="11.5"
                        fontFamily="Plus Jakarta Sans, sans-serif"
                        className="fill-slate-900 dark:fill-slate-100"
                        fontWeight="600"
                      >
                        {asset.name.length > 22
                          ? `${asset.name.slice(0, 21)}…`
                          : asset.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          <div className="lg:col-span-5">{renderSelectedInspector()}</div>
        </div>
      )}

      {/* MODO 4: Inventário Completo, SO, Apps & Custos */}
      {viewMode === 'inventory' && (
        <div className="luminous-card luminous-slate overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-cyan-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Inventário Completo de Hardware, SO & Documentação
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'server', label: 'Servidores' },
                  { id: 'storage', label: 'Storages' },
                  { id: 'switch', label: 'Switches' },
                  { id: 'firewall', label: 'Firewalls' },
                  { id: 'database', label: 'Bancos' },
                  { id: 'cloud', label: 'Nuvem' },
                  { id: 'software', label: 'Aplicações' },
                  { id: 'workstation', label: 'Estações' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    typeFilter === f.id
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Tag CMDB</th>
                  <th className="py-2.5 px-4">Hardware / Sistema Operacional</th>
                  <th className="py-2.5 px-4">Rack / Slot U</th>
                  <th className="py-2.5 px-4">Cliente</th>
                  <th className="py-2.5 px-4">Apps / Docs</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Engenharia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                {filteredAssets.map((asset) => {
                  const ownerClient = state.clients.find(
                    (c) => c.id === asset.clientId
                  );
                  return (
                    <tr
                      key={asset.id}
                      onClick={() => setSelectedAssetId(asset.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedAsset?.id === asset.id
                          ? 'bg-sky-50/70 dark:bg-cyan-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-slate-700 dark:text-cyan-300 whitespace-nowrap">
                        <div>{asset.tag}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {asset.ipOrEndpoint}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                          {renderAssetIcon(asset.type)}
                          <div>
                            <div>{asset.name}</div>
                            <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                              {asset.hardwareModel ? `${asset.hardwareModel} · ` : ''}
                              {asset.osOrVersion}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {asset.rackId
                          ? `${asset.rackId} · U${asset.uPosition} (${asset.uHeight ?? 2}U)`
                          : 'Cloud / Remoto'}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {ownerClient ? ownerClient.name : 'Infraestrutura MSP'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {asset.hostedApps?.length ?? 0} apps · {asset.networkInterfaces?.length ?? 0} NICs
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            asset.status === 'incident'
                              ? 'text-red-600 dark:text-red-400'
                              : asset.status === 'maintenance'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {ASSET_STATUS_LABELS[asset.status]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAssetId(asset.id);
                            setWorkbenchAssetId(asset.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-50 dark:bg-cyan-950/60 px-2.5 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:brightness-105"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          Abrir Ficha
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODO 5: Observabilidade ITOM, Blast Radius, Discovery & ITAM/SAM */}
      {viewMode === 'itom_itam' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Simulador Webhook ITOM + Raio de Impacto */}
            <section className="xl:col-span-6 luminous-card luminous-cyan p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-500" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Ingestão de Telemetria ITOM (/api/monitoring/ingest)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Dispare alertas de Zabbix, Prometheus, Grafana ou Datadog e veja atualização 3D + incidente automático
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Origem / Collector
                  </label>
                  <select
                    value={monSource}
                    onChange={(e) =>
                      setMonSource(e.target.value as MonitoringEvent['source'])
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
                  >
                    <option value="Prometheus">Prometheus Alertmanager</option>
                    <option value="Zabbix">Zabbix Server</option>
                    <option value="Grafana">Grafana OnCall</option>
                    <option value="Datadog">Datadog Monitor</option>
                    <option value="Azure Monitor">Azure Monitor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Ativo CMDB Alvo
                  </label>
                  <select
                    value={monAssetTag}
                    onChange={(e) => setMonAssetTag(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2"
                  >
                    {state.assets.map((a) => (
                      <option key={a.id} value={a.tag}>
                        {a.tag} · {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Métrica & Valor
                  </label>
                  <input
                    type="text"
                    value={monMetricValue}
                    onChange={(e) => setMonMetricValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      CPU %
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={monCpuPct}
                      onChange={(e) => setMonCpuPct(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Temp °C
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={110}
                      value={monTempC}
                      onChange={(e) => setMonTempC(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <select
                    value={monSeverity}
                    onChange={(e) =>
                      setMonSeverity(e.target.value as MonitoringEvent['severity'])
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                  >
                    <option value="critical">Severidade Crítica</option>
                    <option value="warning">Aviso / Degradação</option>
                    <option value="ok">Normalizado (OK)</option>
                  </select>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={monAutoIncident}
                      onChange={(e) => setMonAutoIncident(e.target.checked)}
                      className="rounded border-slate-300 text-cyan-600"
                    />
                    Abrir incidente se crítico
                  </label>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await triggerMonitoringIngest({
                      source: monSource,
                      assetIdOrTag: monAssetTag,
                      metricName: monMetricName,
                      metricValue: monMetricValue,
                      severity: monSeverity,
                      message: `Alerta ${monSource} em ${monAssetTag}: ${monMetricName} = ${monMetricValue}`,
                      cpuPct: monCpuPct,
                      tempC: monTempC,
                      autoCreateIncident: monAutoIncident,
                    });
                    setMonResultMsg(res.message);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-700"
                >
                  <Zap className="w-3.5 h-3.5" />
                  Disparar Telemetria
                </button>
              </div>

              {monResultMsg && (
                <div className="rounded-lg border border-cyan-200 dark:border-cyan-900 bg-cyan-50/70 dark:bg-cyan-950/30 px-3 py-2 text-xs text-cyan-800 dark:text-cyan-300">
                  {monResultMsg}
                </div>
              )}

              {/* Raio de Impacto do ativo alvo */}
              {(() => {
                const targetObj = state.assets.find((a) => a.tag === monAssetTag);
                if (!targetObj) return null;
                const blast = calculateBlastRadius(targetObj.id, state.assets);
                return (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-1.5 text-xs">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      Raio de Impacto CMDB para {targetObj.tag}:{' '}
                      <span className="font-mono text-amber-600 dark:text-amber-400">
                        {blast.length} ativos dependentes
                      </span>
                    </div>
                    {blast.length > 0 && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                        {blast.map((b) => `${b.tag} (${b.name})`).join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Últimos eventos recebidos */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto">
                {state.monitoringEvents.slice(0, 8).map((ev) => (
                  <div key={ev.id} className="p-3 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {ev.source} · {ev.assetTag}
                      </span>
                      <span
                        className={`font-semibold ${
                          ev.severity === 'critical'
                            ? 'text-rose-600 dark:text-rose-400'
                            : ev.severity === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {ev.metricValue}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {ev.message}
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>{formatDateTimeBr(ev.receivedAt)}</span>
                      {ev.linkedTicketId && (
                        <button
                          type="button"
                          onClick={() => onSelectTicket(ev.linkedTicketId!)}
                          className="text-sky-600 hover:underline dark:text-cyan-400"
                        >
                          Abrir Incidente Gerado
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Discovery Importador JSON / CSV */}
            <section className="xl:col-span-6 luminous-card luminous-slate p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCode2 className="w-4 h-4 text-sky-500" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Importador Discovery CMDB (JSON / CSV)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Cadastre servidores, VMs e switches descobertos em lote no inventário
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDiscoveryRaw(
                      'TAG-SRV-EDGE01,Gateway Borda Filial Sul,server,10.50.1.15,Ubuntu 24.04 LTS,Dell PowerEdge R660\nTAG-SW-EDGE01,Switch Acesso Ala B,switch,10.50.1.2,Cisco IOS-XE 17.12,Catalyst 9300'
                    )
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Carregar Lote Exemplo
                </button>
              </div>

              <textarea
                rows={5}
                value={discoveryRaw}
                onChange={(e) => setDiscoveryRaw(e.target.value)}
                placeholder="Cole JSON array ou linhas CSV no formato: tag,nome,tipo(server|switch|storage|firewall),ip,sistema_operacional,modelo"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-slate-100"
              />

              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cliente alvo:{' '}
                  <strong>
                    {effectiveClientFilter !== 'all'
                      ? clientNamesById[effectiveClientFilter]
                      : 'Global / Primeiro Cliente'}
                  </strong>
                </span>

                <button
                  type="button"
                  disabled={!discoveryRaw.trim()}
                  onClick={() => {
                    try {
                      const trimmed = discoveryRaw.trim();
                      const targetCli =
                        effectiveClientFilter !== 'all'
                          ? effectiveClientFilter
                          : state.clients[0]?.id ?? null;
                      let parsedItems: Array<{
                        tag: string;
                        name: string;
                        type: AssetType;
                        ipOrEndpoint: string;
                        osOrVersion: string;
                        hardwareModel?: string;
                      }> = [];

                      if (trimmed.startsWith('[')) {
                        const arr = JSON.parse(trimmed) as Array<Record<string, string>>;
                        parsedItems = arr.map((row, idx) => ({
                          tag: row.tag || `DISC-${Date.now()}-${idx}`,
                          name: row.name || 'Ativo Descoberto',
                          type: (row.type as AssetType) || 'server',
                          ipOrEndpoint: row.ip || row.ipOrEndpoint || '10.0.0.10',
                          osOrVersion: row.os || row.osOrVersion || 'Linux Server',
                          hardwareModel: row.model || row.hardwareModel,
                        }));
                      } else {
                        parsedItems = trimmed
                          .split('\n')
                          .map((l) => l.trim())
                          .filter(Boolean)
                          .map((line, idx) => {
                            const [t, n, tp, ip, os, mdl] = line
                              .split(',')
                              .map((s) => s.trim());
                            return {
                              tag: t || `DISC-${Date.now()}-${idx}`,
                              name: n || 'Ativo Descoberto',
                              type: (tp as AssetType) || 'server',
                              ipOrEndpoint: ip || '10.0.0.10',
                              osOrVersion: os || 'Linux Server',
                              hardwareModel: mdl,
                            };
                          });
                      }

                      const count = importDiscoveredAssets(
                        parsedItems.map((p) => ({
                          tag: p.tag.toUpperCase(),
                          name: p.name,
                          type: p.type,
                          status: 'production',
                          criticality: 'tier2',
                          clientId: targetCli,
                          ownerGroupId: state.groups[1]?.id ?? state.groups[0].id,
                          custodianName: 'Discovery Automático',
                          location: 'Datacenter Discovery',
                          ipOrEndpoint: p.ipOrEndpoint,
                          osOrVersion: p.osOrVersion,
                          hardwareModel: p.hardwareModel,
                          dependsOnIds: [],
                          costMonthlyBrl: 1850,
                          warrantyUntil: '2028-12-31',
                          notes: 'Importado via lote Discovery JSON/CSV.',
                        }))
                      );
                      setDiscoveryMsg(
                        `${count} ativo(s) importado(s) e sincronizado(s) com o CMDB.`
                      );
                      setDiscoveryRaw('');
                    } catch {
                      setDiscoveryMsg(
                        'Formato inválido. Use JSON válido ou linhas CSV separadas por vírgula.'
                      );
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-700 disabled:opacity-40"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importar Lote no CMDB
                </button>
              </div>

              {discoveryMsg && (
                <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {discoveryMsg}
                </div>
              )}
            </section>
          </div>

          {/* Gestão de Licenças (SAM) & Certificados SSL */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Licenças SAM */}
            <section className="xl:col-span-7 luminous-card luminous-emerald p-5 space-y-4">
              <div className="flex items-center gap-2">
                <AppWindow className="w-4 h-4 text-emerald-500" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Gestão de Ativos de Software & Licenças (SAM)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Conformidade de assentos contratados vs. utilizados e renovação
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto border rounded-lg border-slate-200 dark:border-slate-800">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-[11px] font-semibold text-slate-500">
                      <th className="py-2 px-3">Software / Fornecedor</th>
                      <th className="py-2 px-3">Assentos</th>
                      <th className="py-2 px-3">Custo/Mês</th>
                      <th className="py-2 px-3">Renovação</th>
                      <th className="py-2 px-3">Conformidade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {state.softwareLicenses.map((lic) => {
                      const overAllocated = lic.seatsUsed > lic.seatsTotal;
                      return (
                        <tr key={lic.id}>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {lic.softwareName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {lic.vendor}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums">
                            {lic.seatsUsed}/{lic.seatsTotal}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums">
                            {formatCurrencyBrl(lic.monthlyCostBrl)}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums">
                            {lic.renewalDate}
                          </td>
                          <td className="py-2.5 px-3 font-semibold">
                            <span
                              className={
                                overAllocated
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }
                            >
                              {overAllocated ? 'Excedida' : 'Conforme'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!licName.trim()) return;
                  addSoftwareLicense({
                    clientId:
                      effectiveClientFilter !== 'all'
                        ? effectiveClientFilter
                        : state.clients[0]?.id ?? 'cli-vidaplus',
                    softwareName: licName.trim(),
                    vendor: licVendor.trim() || 'Enterprise Vendor',
                    licenseModel: 'Enterprise SaaS',
                    seatsTotal: Number(licSeatsTotal) || 10,
                    seatsUsed: Number(licSeatsUsed) || 0,
                    monthlyCostBrl: Number(licCostBrl) || 0,
                    renewalDate: licRenewalDate,
                    complianceStatus:
                      licSeatsUsed > licSeatsTotal
                        ? 'overallocated'
                        : 'compliant',
                  });
                  setLicName('');
                  setLicVendor('');
                }}
                className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs"
              >
                <input
                  type="text"
                  required
                  value={licName}
                  onChange={(e) => setLicName(e.target.value)}
                  placeholder="Software (ex: M365 E3)"
                  className="col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="text"
                  value={licVendor}
                  onChange={(e) => setLicVendor(e.target.value)}
                  placeholder="Fabricante"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5"
                />
                <input
                  type="number"
                  min={1}
                  value={licSeatsTotal}
                  onChange={(e) => setLicSeatsTotal(Number(e.target.value))}
                  title="Total de licenças"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  value={licSeatsUsed}
                  onChange={(e) => setLicSeatsUsed(Number(e.target.value))}
                  title="Licenças em uso"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 font-mono"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                >
                  + Licença
                </button>
              </form>
            </section>

            {/* Certificados SSL / TLS */}
            <section className="xl:col-span-5 luminous-card luminous-amber p-5 space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-500" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Cofre de Certificados SSL / TLS
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Vencimento monitorado para evitar paradas silenciosas
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border rounded-lg border-slate-200 dark:border-slate-800">
                {state.sslCertificates.map((cert) => {
                  const daysLeft = Math.ceil(
                    (new Date(cert.expiresAt).getTime() - nowMs) / 86_400_000
                  );
                  return (
                    <div key={cert.id} className="p-3 text-xs flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {cert.commonName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {cert.issuer} · Vence em {cert.expiresAt.slice(0, 10)}
                        </div>
                      </div>
                      <span
                        className={`font-mono font-semibold tabular-nums shrink-0 ${
                          daysLeft <= 15
                            ? 'text-rose-600 dark:text-rose-400'
                            : daysLeft <= 45
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {daysLeft}d
                      </span>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!sslDomain.trim()) return;
                  addSslCertificate({
                    clientId:
                      effectiveClientFilter !== 'all'
                        ? effectiveClientFilter
                        : state.clients[0]?.id ?? 'cli-vidaplus',
                    assetId: state.assets[0]?.id ?? null,
                    commonName: sslDomain.trim(),
                    issuer: sslIssuer.trim() || 'DigiCert CA',
                    environment: 'Produção',
                    expiresAt: new Date(sslExpiresAt).toISOString(),
                    autoRenew: true,
                  });
                  setSslDomain('');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs"
              >
                <input
                  type="text"
                  required
                  value={sslDomain}
                  onChange={(e) => setSslDomain(e.target.value)}
                  placeholder="portal.empresa.com.br"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
                <input
                  type="date"
                  value={sslExpiresAt}
                  onChange={(e) => setSslExpiresAt(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700"
                >
                  + Certificado
                </button>
              </form>
            </section>
          </div>
        </div>
      )}

      {/* Modal: Novo Rack por Cliente */}
      {showNewRackModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#07142c] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Novo Gabinete / Rack de Datacenter por Cliente
              </h3>
              <button
                type="button"
                onClick={() => setShowNewRackModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRack} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Empresa Cliente Proprietária do Rack
                </label>
                <select
                  value={rackClientId}
                  onChange={(e) => setRackClientId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Infraestrutura Compartilhada MSP</option>
                  {state.clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Código do Rack
                  </label>
                  <input
                    type="text"
                    required
                    value={rackCode}
                    onChange={(e) => setRackCode(e.target.value)}
                    placeholder="Ex: RACK-VP02"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Altura Total (U) & Cap. (kW)
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={rackTotalU}
                      onChange={(e) => setRackTotalU(Number(e.target.value))}
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value={42}>42U</option>
                      <option value={48}>48U</option>
                      <option value={24}>24U</option>
                    </select>
                    <input
                      type="number"
                      min={2}
                      max={40}
                      value={rackPowerKw}
                      onChange={(e) => setRackPowerKw(Number(e.target.value))}
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Finalidade / Nome do Rack
                </label>
                <input
                  type="text"
                  required
                  value={rackName}
                  onChange={(e) => setRackName(e.target.value)}
                  placeholder="Ex: Cluster PACS & Radiologia VidaPlus"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sala / Datacenter
                  </label>
                  <input
                    type="text"
                    value={rackLocation}
                    onChange={(e) => setRackLocation(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Corredor / Zona
                  </label>
                  <input
                    type="text"
                    value={rackZone}
                    onChange={(e) => setRackZone(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Cor de Identificação na Sala 360°
                </label>
                <div className="flex flex-wrap gap-2">
                  {RACK_ACCENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.hex}
                      type="button"
                      onClick={() => setRackAccent(opt.hex)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                        rackAccent === opt.hex
                          ? 'border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-sm"
                        style={{ backgroundColor: opt.hex }}
                      />
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewRackModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  Criar Rack na Sala 360°
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Cadastro de Hardware / Equipamento no Rack */}
      {showNewAssetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#07142c] shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Adicionar Hardware / Ativo ao Rack do Cliente
              </h3>
              <button
                type="button"
                onClick={() => setShowNewAssetModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAsset} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tag Patrimonial / CMDB
                  </label>
                  <input
                    type="text"
                    required
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    placeholder="Ex: SRV-R760-03"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Tipo de Equipamento
                  </label>
                  <select
                    value={assetType}
                    onChange={(e) => setAssetType(e.target.value as AssetType)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {(Object.keys(ASSET_TYPE_LABELS) as AssetType[]).map(
                      (k) => (
                        <option key={k} value={k}>
                          {ASSET_TYPE_LABELS[k]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nome do Hardware / Função
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Servidor Dell R760 · Cluster Clínico"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Modelo de Hardware
                  </label>
                  <input
                    type="text"
                    value={hardwareModel}
                    onChange={(e) => setHardwareModel(e.target.value)}
                    placeholder="Ex: Dell PowerEdge R760"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Alocação no Rack do Cliente */}
              <div className="rounded-xl border border-cyan-500/30 bg-slate-50 dark:bg-slate-950/60 p-3.5 space-y-3">
                <div className="text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                  Alocação no Rack do Cliente (Sala 360° & Elevação 42U)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Rack Destino
                    </label>
                    <select
                      value={rackId}
                      onChange={(e) => {
                        const r = state.racks.find((rk) => rk.id === e.target.value);
                        setRackId(e.target.value);
                        if (r?.clientId) setAssetClientId(r.clientId);
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value="">Sem Rack (Cloud)</option>
                      {state.racks.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.code} ({r.clientId ? clientNamesById[r.clientId]?.split(' ')[0] : 'MSP'})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Slot U Inicial
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={48}
                      disabled={!rackId}
                      value={uPosition}
                      onChange={(e) => setUPosition(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Altura (U)
                    </label>
                    <select
                      disabled={!rackId}
                      value={uHeight}
                      onChange={(e) => setUHeight(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      <option value={1}>1U</option>
                      <option value={2}>2U</option>
                      <option value={4}>4U</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Consumo (W)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={3500}
                      disabled={!rackId}
                      value={powerWatts}
                      onChange={(e) => setPowerWatts(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sistema Operacional / Firmware
                  </label>
                  <input
                    type="text"
                    value={osOrVersion}
                    onChange={(e) => setOsOrVersion(e.target.value)}
                    placeholder="Ubuntu 24.04 / ESXi 8.0"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    IP Principal
                  </label>
                  <input
                    type="text"
                    value={ipOrEndpoint}
                    onChange={(e) => setIpOrEndpoint(e.target.value)}
                    placeholder="10.24.10.50"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Hostname FQDN
                  </label>
                  <input
                    type="text"
                    value={hostname}
                    onChange={(e) => setHostname(e.target.value)}
                    placeholder="srv-01.cliente.internal"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Empresa Cliente
                  </label>
                  <select
                    value={assetClientId}
                    onChange={(e) => setAssetClientId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Infraestrutura MSP</option>
                    {state.clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Grupo Responsável
                  </label>
                  <select
                    value={ownerGroupId}
                    onChange={(e) => setOwnerGroupId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {state.groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Custo Mensal (R$) & Criticidade
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      value={costMonthlyBrl}
                      onChange={(e) => setCostMonthlyBrl(Number(e.target.value))}
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <select
                      value={criticality}
                      onChange={(e) =>
                        setCriticality(e.target.value as AssetCriticality)
                      }
                      className="w-1/2 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {(
                        Object.keys(ASSET_CRITICALITY_LABELS) as AssetCriticality[]
                      ).map((c) => (
                        <option key={c} value={c}>
                          {c.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={openWorkbenchAfterCreate}
                  onChange={(e) => setOpenWorkbenchAfterCreate(e.target.checked)}
                  className="rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                />
                Abrir imediatamente a Ficha de Engenharia para cadastrar Aplicações, Documentação, Rede e Políticas de Acesso
              </label>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewAssetModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  Salvar Hardware no Rack
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Workbench Completo: SO, Aplicações, Documentação, Rede & Políticas */}
      {workbenchAsset && (
        <AssetEngineeringWorkbench
          key={workbenchAsset.id}
          asset={workbenchAsset}
          racks={state.racks}
          clients={state.clients}
          groups={state.groups}
          allAssets={state.assets}
          onUpdateAsset={updateAsset}
          onClose={() => setWorkbenchAssetId(null)}
        />
      )}
    </div>
  );
}
