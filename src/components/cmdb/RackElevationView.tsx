import React, { useMemo } from 'react';
import {
  AppWindow,
  Building2,
  Flame,
  Plus,
  Server,
  Shield,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import type { Asset, ClientCompany, DatacenterRack } from '../../types/itsm';
import { ASSET_TYPE_LABELS } from '../../utils/itil';

interface RackElevationViewProps {
  racks: DatacenterRack[];
  clients: ClientCompany[];
  assets: Asset[];
  selectedAssetId: string;
  impactedAssetIds: Set<string>;
  simulateOutage: boolean;
  onSelectAsset: (assetId: string) => void;
  onOpenWorkbench: (assetId: string) => void;
  onQuickAddToRack: (rackId: string, uPosition: number) => void;
  onAddRack: () => void;
}

const U_PX = 16;

function renderHardwareFaceplate(asset: Asset) {
  const heightU = asset.uHeight ?? 2;

  if (asset.type === 'switch' || asset.type === 'network') {
    return (
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <div className="hidden sm:grid grid-cols-12 gap-[2px] bg-slate-950/90 px-1.5 py-1 rounded border border-slate-700/80 shrink-0">
          {Array.from({ length: 24 }).map((_, i) => (
            <span
              key={i}
              className={`w-1.5 h-1.5 rounded-[1px] ${
                i % 7 === 0
                  ? 'bg-amber-400'
                  : i % 3 === 0
                    ? 'bg-cyan-400'
                    : 'bg-emerald-400'
              }`}
            />
          ))}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          {[0, 1, 2, 3].map((q) => (
            <span
              key={q}
              className="w-2 h-2.5 rounded-[2px] bg-sky-500/80 border border-cyan-300/60"
            />
          ))}
        </div>
      </div>
    );
  }

  if (asset.type === 'firewall') {
    return (
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <div className="hidden sm:flex items-center gap-1.5 bg-slate-950 px-2 py-0.5 rounded border border-cyan-500/40 shrink-0">
          <Shield className="w-3 h-3 text-cyan-400" />
          <span className="font-mono text-[9px] text-cyan-300 font-semibold">
            HA-SYNC
          </span>
        </div>
        <div className="hidden md:flex items-center gap-1">
          {Array.from({ length: 8 }).map((_, i) => (
            <span
              key={i}
              className={`w-2 h-2.5 rounded-[2px] border border-slate-600 ${
                i < 5 ? 'bg-cyan-500/75' : 'bg-slate-800'
              }`}
            />
          ))}
        </div>
      </div>
    );
  }

  if (asset.type === 'storage') {
    const bays = heightU >= 4 ? 12 : 8;
    return (
      <div className="hidden sm:grid grid-cols-6 gap-1 flex-1 max-w-[165px] bg-slate-950/90 p-1 rounded border border-slate-700/80">
        {Array.from({ length: bays }).map((_, i) => (
          <div
            key={i}
            className="h-2.5 rounded-[2px] bg-slate-800 border border-slate-600/80 flex items-center justify-between px-0.5"
          >
            <span className="w-1 h-1.5 bg-indigo-400 rounded-[1px]" />
            <span className="w-1 h-1 bg-emerald-400 rounded-[1px]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="hidden sm:flex items-center gap-1 flex-1 min-w-0">
      <div className="flex items-center gap-[3px] bg-slate-950/90 px-1.5 py-1 rounded border border-slate-700/80">
        {Array.from({ length: 8 }).map((_, i) => (
          <span
            key={i}
            className="w-2.5 h-3.5 rounded-[2px] bg-slate-800 border border-slate-600/80 flex flex-col justify-between p-[2px]"
          >
            <span className="w-full h-[2px] bg-sky-400/70" />
            <span className="w-1 h-1 bg-emerald-400 rounded-[1px]" />
          </span>
        ))}
      </div>
    </div>
  );
}

export function RackElevationView({
  racks,
  clients,
  assets,
  selectedAssetId,
  impactedAssetIds,
  simulateOutage,
  onSelectAsset,
  onOpenWorkbench,
  onQuickAddToRack,
  onAddRack,
}: RackElevationViewProps) {
  const clientById = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );

  const rackSummaries = useMemo(() => {
    return racks.map((rack) => {
      const totalU = rack.totalU || 42;
      const devices = assets
        .filter(
          (a) =>
            a.rackId === rack.id &&
            typeof a.uPosition === 'number' &&
            (a.uHeight ?? 1) > 0
        )
        .sort((a, b) => (b.uPosition ?? 0) - (a.uPosition ?? 0));

      const occupiedU = devices.reduce((acc, d) => acc + (d.uHeight ?? 1), 0);
      const totalWatts = devices.reduce(
        (acc, d) => acc + (d.powerWatts ?? 350),
        0
      );
      const avgTemp =
        devices.length > 0
          ? Math.round(
              devices.reduce((acc, d) => acc + (d.tempC ?? 38), 0) /
                devices.length
            )
          : 23;
      const incidentCount = devices.filter(
        (d) =>
          d.status === 'incident' ||
          (simulateOutage && impactedAssetIds.has(d.id))
      ).length;

      const slotMap = new Map<number, { asset: Asset; isStartTop: boolean }>();
      devices.forEach((asset) => {
        const startU = asset.uPosition ?? 1;
        const h = asset.uHeight ?? 2;
        const topU = Math.min(totalU, startU + h - 1);
        for (let u = startU; u <= topU; u++) {
          slotMap.set(u, { asset, isStartTop: u === topU });
        }
      });

      const uRows = Array.from({ length: totalU }, (_, i) => totalU - i);
      const ownerClient = rack.clientId ? clientById.get(rack.clientId) : null;

      return {
        rack,
        totalU,
        uRows,
        ownerClient,
        devices,
        occupiedU,
        totalWatts,
        avgTemp,
        incidentCount,
        slotMap,
      };
    });
  }, [racks, assets, clientById, simulateOutage, impactedAssetIds]);

  if (rackSummaries.length === 0) {
    return (
      <div className="luminous-card luminous-slate p-10 text-center space-y-3">
        <Server className="w-10 h-10 text-cyan-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          Nenhum Rack cadastrado para este filtro de cliente
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Crie um gabinete 42U dedicado para este cliente para começar a montar servidores, switches, storages e firewalls.
        </p>
        <button
          type="button"
          onClick={onAddRack}
          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Plus className="w-3.5 h-3.5" />
          Adicionar Rack para Cliente
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
      {rackSummaries.map(
        ({
          rack,
          totalU,
          uRows,
          ownerClient,
          devices,
          occupiedU,
          totalWatts,
          avgTemp,
          incidentCount,
          slotMap,
        }) => {
          const capacityPct = Math.min(100, Math.round((occupiedU / totalU) * 100));
          const kw = (totalWatts / 1000).toFixed(2);

          return (
            <div
              key={rack.id}
              className="luminous-card luminous-slate p-4 flex flex-col gap-3.5"
            >
              {/* Cabeçalho do Gabinete + Cliente Dono */}
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: rack.accentHex }}
                    />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {rack.code} · {rack.name}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-cyan-700 dark:text-cyan-400">
                      <Building2 className="w-3 h-3" />
                      {ownerClient ? ownerClient.name : 'Infraestrutura MSP Compartilhada'}
                    </span>
                    <span>· {rack.zone}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onQuickAddToRack(rack.id, 1)}
                    className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-50 dark:bg-cyan-950/60 px-2 py-1 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:brightness-105"
                  >
                    <Plus className="w-3 h-3" />
                    Hardware
                  </button>
                  <span
                    className={`px-2 py-1 rounded-md text-[11px] font-mono font-semibold border ${
                      incidentCount > 0
                        ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    }`}
                  >
                    {incidentCount > 0 ? `${incidentCount} Alerta` : 'OK'}
                  </span>
                </div>
              </div>

              {/* Telemetria elétrica, térmica e ocupação */}
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Server className="w-3 h-3 text-cyan-500" />
                    <span>Ocupação</span>
                  </div>
                  <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {occupiedU}/{totalU}U ({capacityPct}%)
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Zap className="w-3 h-3 text-amber-500" />
                    <span>Carga / Cap.</span>
                  </div>
                  <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {kw} / {rack.powerCapacityKw} kW
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-2.5 py-2">
                  <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                    <Flame className="w-3 h-3 text-sky-500" />
                    <span>Térmica</span>
                  </div>
                  <p className="font-mono font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {avgTemp}°C Média
                  </p>
                </div>
              </div>

              {/* Elevação Física U */}
              <div className="rounded-xl border-2 border-slate-800 dark:border-slate-700 bg-[#060f21] p-2 shadow-inner">
                <div className="flex items-center justify-between px-2 py-1 mb-1.5 rounded bg-slate-900 border border-slate-700/80 text-[10px] font-mono text-slate-400">
                  <span>{rack.datacenterLocation}</span>
                  <span className="text-cyan-400">{devices.length} Ativos</span>
                </div>

                <div className="relative flex flex-col">
                  {uRows.map((u) => {
                    const entry = slotMap.get(u);
                    if (entry && !entry.isStartTop) {
                      return null;
                    }

                    if (entry && entry.isStartTop) {
                      const { asset } = entry;
                      const hU = asset.uHeight ?? 2;
                      const isSelected = asset.id === selectedAssetId;
                      const isImpacted =
                        asset.status === 'incident' ||
                        (simulateOutage && impactedAssetIds.has(asset.id));
                      const isMaint = asset.status === 'maintenance';
                      const appsCount = asset.hostedApps?.length ?? 0;

                      return (
                        <div
                          key={u}
                          style={{ height: `${hU * U_PX + (hU - 1) * 2}px` }}
                          onClick={() => onSelectAsset(asset.id)}
                          onDoubleClick={() => onOpenWorkbench(asset.id)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectAsset(asset.id);
                            }
                          }}
                          className={`group w-full mb-[2px] flex items-center gap-2 px-2 rounded border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-cyan-400 bg-gradient-to-r from-slate-800 via-[#0c2348] to-slate-800 ring-1 ring-cyan-400/70'
                              : isImpacted
                                ? 'border-red-500/80 bg-gradient-to-r from-red-950/90 via-[#1f0c18] to-slate-900'
                                : isMaint
                                  ? 'border-amber-500/60 bg-gradient-to-r from-amber-950/70 via-slate-900 to-slate-900'
                                  : 'border-slate-700 bg-gradient-to-r from-slate-900 via-[#0d1c36] to-slate-900 hover:border-sky-400/70'
                          }`}
                        >
                          <span className="w-7 shrink-0 font-mono text-[9px] text-slate-400 tabular-nums">
                            U{String(asset.uPosition).padStart(2, '0')}
                            {hU > 1 ? `·${hU}U` : ''}
                          </span>

                          <span
                            className={`w-1.5 self-stretch my-1 rounded-sm shrink-0 ${
                              isImpacted
                                ? 'bg-red-500 shadow-[0_0_8px_#ef4444]'
                                : isMaint
                                  ? 'bg-amber-400'
                                  : 'bg-emerald-400 shadow-[0_0_6px_#10b981]'
                            }`}
                          />

                          <div className="min-w-0 w-[142px] shrink-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold text-white truncate">
                                {asset.tag}
                              </span>
                              <span className="text-[9px] text-cyan-300/90 font-medium truncate">
                                {ASSET_TYPE_LABELS[asset.type].split(' ')[0]}
                              </span>
                            </div>
                            {hU >= 2 && (
                              <p className="text-[9px] text-slate-400 truncate">
                                {asset.hardwareModel || asset.name} · {asset.osOrVersion.split(' ')[0]}
                              </p>
                            )}
                          </div>

                          {renderHardwareFaceplate(asset)}

                          <div className="flex items-center gap-2 shrink-0">
                            {appsCount > 0 && (
                              <span
                                title={`${appsCount} aplicação(ões) documentadas`}
                                className="inline-flex items-center gap-0.5 rounded bg-cyan-950/90 border border-cyan-500/40 px-1.5 py-0.5 text-[9px] font-mono text-cyan-300"
                              >
                                <AppWindow className="w-2.5 h-2.5" />
                                {appsCount}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectAsset(asset.id);
                                onOpenWorkbench(asset.id);
                              }}
                              title="Abrir Engenharia, SO, Aplicações & Rede"
                              className="opacity-85 group-hover:opacity-100 inline-flex items-center gap-1 rounded bg-slate-800 hover:bg-cyan-600 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 hover:text-white border border-slate-600"
                            >
                              <SlidersHorizontal className="w-2.5 h-2.5" />
                              <span className="hidden sm:inline">Engenharia</span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={u}
                        style={{ height: `${U_PX}px` }}
                        className="group w-full mb-[2px] flex items-center justify-between px-2 rounded border border-slate-800/70 bg-[#081326]/90 hover:border-cyan-500/40 hover:bg-[#0b1b36] transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-7 font-mono text-[9px] text-slate-600 tabular-nums">
                            U{String(u).padStart(2, '0')}
                          </span>
                          <span className="text-[9px] text-slate-700 font-mono">
                            ·· livre ··
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onQuickAddToRack(rack.id, u)}
                          className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 text-[9px] font-semibold text-cyan-400 hover:text-cyan-300 transition-opacity"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          Alocar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        }
      )}
    </div>
  );
}
