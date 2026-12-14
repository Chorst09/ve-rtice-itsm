import React, { useId, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { formatCurrencyBrl } from '../../utils/itil';

function useSafeSvgId(prefix: string): string {
  const raw = useId();
  return `${prefix}-${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/* -------------------------------------------------------------------------- */
/* 1. Sparkline Inline com Gradiente e Brilho Sutil para Cards de KPI         */
/* -------------------------------------------------------------------------- */
export function MiniSparkline({
  data,
  color = '#22d3ee',
  endColor,
  height = 30,
}: {
  data: number[];
  color?: string;
  endColor?: string;
  height?: number;
}) {
  const uid = useSafeSvgId('spark');
  const strokeEnd = endColor ?? color;
  const width = 96;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = Math.max(max - min, 1);

  const pts = data.map((val, i) => {
    const x = (i / Math.max(data.length - 1, 1)) * width;
    const y = height - 4 - ((val - min) / range) * (height - 8);
    return { x, y };
  });

  const points = pts
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const areaPoints = `0,${height} ${points} ${width},${height}`;
  const lastPt = pts[pts.length - 1] ?? { x: width, y: height / 2 };

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.38" />
          <stop offset="100%" stopColor={strokeEnd} stopOpacity="0.0" />
        </linearGradient>
        <linearGradient id={`${uid}-line`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={color} />
          <stop offset="100%" stopColor={strokeEnd} />
        </linearGradient>
        <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <polygon points={areaPoints} fill={`url(#${uid}-area)`} />
      <motion.polyline
        fill="none"
        stroke={`url(#${uid}-line)`}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${uid}-glow)`}
        points={points}
        initial={{ pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
      />
      <circle
        cx={lastPt.x}
        cy={lastPt.y}
        r="3"
        fill="#ffffff"
        stroke={strokeEnd}
        strokeWidth="2"
        filter={`url(#${uid}-glow)`}
      />
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Gráfico Multi-Séries Luminoso com Ponto de Pico Brilhante (Print Style) */
/* -------------------------------------------------------------------------- */
export interface TrendPoint {
  label: string;
  opened: number;
  resolved: number;
  slaTarget: number;
}

export function TrendAreaChart({
  data,
  chartMode = 'area',
  showTarget = true,
}: {
  data: TrendPoint[];
  chartMode?: 'area' | 'bar';
  showTarget?: boolean;
}) {
  const uid = useSafeSvgId('trend');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showOpened, setShowOpened] = useState(true);
  const [showResolved, setShowResolved] = useState(true);

  const width = 680;
  const height = 248;
  const padL = 38;
  const padR = 18;
  const padT = 28;
  const padB = 32;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const totals = useMemo(() => {
    const openedSum = data.reduce((acc, d) => acc + d.opened, 0);
    const resolvedSum = data.reduce((acc, d) => acc + d.resolved, 0);
    const efficiency =
      openedSum > 0 ? Math.min(100, Math.round((resolvedSum / openedSum) * 100)) : 100;
    return { openedSum, resolvedSum, efficiency };
  }, [data]);

  const maxVal = useMemo(() => {
    const highest = Math.max(
      ...data.flatMap((d) => [
        showOpened ? d.opened : 0,
        showResolved ? d.resolved : 0,
        showTarget ? d.slaTarget : 0,
      ]),
      10
    );
    return Math.ceil(highest * 1.18);
  }, [data, showOpened, showResolved, showTarget]);

  const coords = useMemo(() => {
    const count = Math.max(data.length, 1);
    return data.map((d, idx) => {
      const x =
        chartMode === 'bar'
          ? padL + ((idx + 0.5) / count) * chartW
          : padL + (idx / Math.max(data.length - 1, 1)) * chartW;
      const yOpened = padT + chartH - (d.opened / maxVal) * chartH;
      const yResolved = padT + chartH - (d.resolved / maxVal) * chartH;
      const yTarget = padT + chartH - (d.slaTarget / maxVal) * chartH;
      return { ...d, x, yOpened, yResolved, yTarget };
    });
  }, [data, chartMode, chartW, chartH, maxVal]);

  const peakCoord = useMemo(() => {
    if (coords.length === 0) return null;
    return coords.reduce((best, cur) =>
      cur.opened >= best.opened ? cur : best
    );
  }, [coords]);

  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const curr = pts[i];
      const next = pts[i + 1];
      const cx = (curr.x + next.x) / 2;
      d += ` C ${cx.toFixed(1)} ${curr.y.toFixed(1)}, ${cx.toFixed(1)} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
    }
    return d;
  };

  const openedPath = buildSmoothPath(
    coords.map((c) => ({ x: c.x, y: c.yOpened }))
  );
  const resolvedPath = buildSmoothPath(
    coords.map((c) => ({ x: c.x, y: c.yResolved }))
  );
  const targetPath = buildSmoothPath(
    coords.map((c) => ({ x: c.x, y: c.yTarget }))
  );
  const openedArea =
    coords.length > 0
      ? `${openedPath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + chartH).toFixed(1)} Z`
      : '';
  const resolvedArea =
    coords.length > 0
      ? `${resolvedPath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + chartH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + chartH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    val: Math.round(maxVal * t),
    y: padT + chartH - t * chartH,
  }));

  const hovered = hoverIdx !== null ? coords[hoverIdx] : null;
  const barSlotW = chartW / Math.max(coords.length, 1);
  const singleBarW = Math.min(24, Math.max(10, barSlotW * 0.28));

  return (
    <div className="relative select-none">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label="Tendência luminosa de chamados abertos versus resolvidos"
      >
        <defs>
          <linearGradient id={`${uid}-area-open`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#0284c7" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
          </linearGradient>
          <linearGradient id={`${uid}-area-res`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.30" />
            <stop offset="65%" stopColor="#06b6d4" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
          </linearGradient>
          <linearGradient id={`${uid}-stroke-open`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0ea5e9" />
            <stop offset="55%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#818cf8" />
          </linearGradient>
          <linearGradient id={`${uid}-stroke-res`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
          <linearGradient id={`${uid}-bar-open`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#312e81" />
          </linearGradient>
          <linearGradient id={`${uid}-bar-res`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#065f46" />
          </linearGradient>
          <linearGradient id={`${uid}-beam`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.05" />
          </linearGradient>
          <radialGradient id={`${uid}-orb`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="45%" stopColor="#22d3ee" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
          </radialGradient>
          <filter id={`${uid}-glow`} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Grade horizontal */}
        {yTicks.map((tk) => (
          <g key={tk.val}>
            <line
              x1={padL}
              y1={tk.y}
              x2={width - padR}
              y2={tk.y}
              stroke="currentColor"
              className="text-slate-200 dark:text-sky-950/90"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 8}
              y={tk.y + 3}
              textAnchor="end"
              fontSize="10"
              className="fill-slate-400 font-mono tabular-nums"
            >
              {tk.val}
            </text>
          </g>
        ))}

        {/* Feixe luminoso de pico (estilo gráfico de receita do print) */}
        {peakCoord && chartMode === 'area' && showOpened && (
          <g className="pointer-events-none">
            <line
              x1={peakCoord.x}
              y1={peakCoord.yOpened}
              x2={peakCoord.x}
              y2={padT + chartH}
              stroke={`url(#${uid}-beam)`}
              strokeWidth="2.4"
            />
            <circle
              cx={peakCoord.x}
              cy={peakCoord.yOpened}
              r="14"
              fill={`url(#${uid}-orb)`}
            />
            <circle
              cx={peakCoord.x}
              cy={peakCoord.yOpened}
              r="4.2"
              fill="#ffffff"
              stroke="#22d3ee"
              strokeWidth="2"
            />
            <text
              x={peakCoord.x}
              y={Math.max(13, peakCoord.yOpened - 13)}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              className="fill-cyan-600 dark:fill-cyan-300 font-mono tabular-nums"
            >
              Pico {peakCoord.opened}
            </text>
          </g>
        )}

        {/* Faixa de destaque no hover */}
        {hovered && (
          <rect
            x={hovered.x - 18}
            y={padT}
            width={36}
            height={chartH}
            rx={6}
            className="fill-cyan-500/[0.08]"
          />
        )}

        {chartMode === 'area' ? (
          <>
            {showOpened && (
              <motion.path
                d={openedArea}
                fill={`url(#${uid}-area-open)`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.45 }}
              />
            )}
            {showResolved && (
              <motion.path
                d={resolvedArea}
                fill={`url(#${uid}-area-res)`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.55 }}
              />
            )}
            {showOpened && (
              <motion.path
                d={openedPath}
                fill="none"
                stroke={`url(#${uid}-stroke-open)`}
                strokeWidth="3"
                strokeLinecap="round"
                filter={`url(#${uid}-glow)`}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
              />
            )}
            {showResolved && (
              <motion.path
                d={resolvedPath}
                fill="none"
                stroke={`url(#${uid}-stroke-res)`}
                strokeWidth="2.6"
                strokeLinecap="round"
                filter={`url(#${uid}-glow)`}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{
                  duration: 0.75,
                  delay: 0.08,
                  ease: [0.16, 1, 0.3, 1],
                }}
              />
            )}
          </>
        ) : (
          <g>
            {coords.map((pt, idx) => {
              const openH = Math.max(2, padT + chartH - pt.yOpened);
              const resH = Math.max(2, padT + chartH - pt.yResolved);
              const isHover = hoverIdx === idx;
              return (
                <g key={pt.label}>
                  {showOpened && (
                    <motion.rect
                      x={showResolved ? pt.x - singleBarW - 2 : pt.x - singleBarW / 2}
                      y={pt.yOpened}
                      width={singleBarW}
                      height={openH}
                      rx={4}
                      fill={`url(#${uid}-bar-open)`}
                      filter={isHover ? `url(#${uid}-glow)` : undefined}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.45, delay: idx * 0.04 }}
                      style={{ transformOrigin: `${pt.x}px ${padT + chartH}px` }}
                      opacity={hoverIdx !== null && !isHover ? 0.55 : 1}
                    />
                  )}
                  {showResolved && (
                    <motion.rect
                      x={showOpened ? pt.x + 2 : pt.x - singleBarW / 2}
                      y={pt.yResolved}
                      width={singleBarW}
                      height={resH}
                      rx={4}
                      fill={`url(#${uid}-bar-res)`}
                      filter={isHover ? `url(#${uid}-glow)` : undefined}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.45, delay: idx * 0.04 + 0.05 }}
                      style={{ transformOrigin: `${pt.x}px ${padT + chartH}px` }}
                      opacity={hoverIdx !== null && !isHover ? 0.55 : 1}
                    />
                  )}
                </g>
              );
            })}
          </g>
        )}

        {/* Linha Meta SLA opcional */}
        {showTarget && (
          <motion.path
            d={targetPath}
            fill="none"
            stroke="#fbbf24"
            strokeWidth="1.8"
            strokeDasharray="5 4"
            strokeLinecap="round"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.85 }}
            transition={{ duration: 0.5 }}
          />
        )}

        {/* Nós normais */}
        {chartMode === 'area' &&
          showOpened &&
          coords.map((pt, idx) => (
            <circle
              key={`dot-${pt.label}`}
              cx={pt.x}
              cy={pt.yOpened}
              r={hoverIdx === idx ? 5 : 2.6}
              fill="#22d3ee"
              className="stroke-white dark:stroke-[#07142C]"
              strokeWidth="1.5"
            />
          ))}

        {/* Crosshair interativo */}
        {hovered && (
          <g>
            <line
              x1={hovered.x}
              y1={padT}
              x2={hovered.x}
              y2={padT + chartH}
              stroke="#22d3ee"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            {showOpened && (
              <circle
                cx={hovered.x}
                cy={hovered.yOpened}
                r="5.5"
                fill="#ffffff"
                stroke="#22d3ee"
                strokeWidth="2.5"
                filter={`url(#${uid}-glow)`}
              />
            )}
            {showResolved && (
              <circle
                cx={hovered.x}
                cy={hovered.yResolved}
                r="5"
                fill="#10b981"
                filter={`url(#${uid}-glow)`}
                className="stroke-white dark:stroke-[#07142C]"
                strokeWidth="2"
              />
            )}
          </g>
        )}

        {/* Eixo X e zonas de hover */}
        {coords.map((pt, idx) => (
          <g key={pt.label}>
            <text
              x={pt.x}
              y={height - 6}
              textAnchor="middle"
              fontSize="10.5"
              className={`${
                hoverIdx === idx
                  ? 'fill-slate-900 dark:fill-cyan-300 font-semibold'
                  : 'fill-slate-400'
              } font-mono`}
            >
              {pt.label}
            </text>
            <rect
              x={
                chartMode === 'bar'
                  ? pt.x - barSlotW / 2
                  : pt.x - chartW / Math.max(coords.length * 2, 2)
              }
              y={padT}
              width={
                chartMode === 'bar'
                  ? barSlotW
                  : chartW / Math.max(coords.length - 1, 1)
              }
              height={chartH + 22}
              fill="transparent"
              className="cursor-crosshair"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>

      {hovered && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-xl border border-cyan-400/40 bg-white/95 px-3.5 py-2.5 text-xs text-slate-900 shadow-xl backdrop-blur-md dark:bg-[#050F24]/95 dark:text-white"
          style={{
            left: `${Math.min(Math.max((hovered.x / width) * 100, 10), 72)}%`,
          }}
        >
          <div className="font-semibold text-slate-800 dark:text-cyan-300 mb-1.5 border-b border-slate-100 dark:border-slate-800 pb-1">
            {hovered.label}
          </div>
          <div className="space-y-0.5 tabular-nums">
            <div className="flex items-center justify-between gap-5">
              <span className="text-sky-700 dark:text-cyan-300">Abertos:</span>
              <strong className="font-mono">{hovered.opened}</strong>
            </div>
            <div className="flex items-center justify-between gap-5">
              <span className="text-emerald-700 dark:text-emerald-300">
                Resolvidos:
              </span>
              <strong className="font-mono">{hovered.resolved}</strong>
            </div>
            {showTarget && (
              <div className="flex items-center justify-between gap-5">
                <span className="text-amber-600 dark:text-amber-400">
                  Meta SLA:
                </span>
                <strong className="font-mono">{hovered.slaTarget}</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rodapé interativo de séries e vazão */}
      <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-[#142D57] flex flex-wrap items-center justify-between gap-3 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowOpened((prev) => (!prev ? true : showResolved ? false : true))}
            className={`inline-flex items-center gap-1.5 font-medium transition-opacity ${
              showOpened
                ? 'text-slate-700 dark:text-slate-200 opacity-100'
                : 'text-slate-400 opacity-50'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-xs bg-cyan-400" />
            Abertos ({totals.openedSum})
          </button>
          <button
            type="button"
            onClick={() => setShowResolved((prev) => (!prev ? true : showOpened ? false : true))}
            className={`inline-flex items-center gap-1.5 font-medium transition-opacity ${
              showResolved
                ? 'text-slate-700 dark:text-slate-200 opacity-100'
                : 'text-slate-400 opacity-50'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400" />
            Resolvidos ({totals.resolvedSum})
          </button>
          {showTarget && (
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
              <span className="w-3 h-0.5 bg-amber-400" />
              Meta SLA
            </span>
          )}
        </div>
        <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-300 tabular-nums">
          Vazão {totals.efficiency}% · {peakCoord ? `Pico ${peakCoord.label} (${peakCoord.opened})` : 'Nominal'}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Gráfico Donut Interativo com Arcos em Gradiente e Brilho                */
/* -------------------------------------------------------------------------- */
export interface DonutSegment {
  id: string;
  label: string;
  value: number;
  color: string;
  gradientTo?: string;
}

export function InteractiveDonutChart({
  segments,
  centerLabel,
  selectedId,
  onSelectSegment,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  selectedId?: string | null;
  onSelectSegment?: (id: string) => void;
}) {
  const uid = useSafeSvgId('donut');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const totalCount = segments.reduce((acc, s) => acc + s.value, 0);
  const safeTotal = Math.max(totalCount, 1);
  const radius = 64;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const computed = segments.map((seg) => {
    const fraction = seg.value / safeTotal;
    const dashLen = fraction * circumference;
    const offset = -cumulative * circumference;
    cumulative += fraction;
    return {
      ...seg,
      gradientTo: seg.gradientTo ?? seg.color,
      dashLen,
      offset,
      pct: totalCount > 0 ? Math.round(fraction * 100) : 0,
    };
  });

  const focusedId = hoveredId ?? selectedId ?? null;
  const activeSeg = computed.find((s) => s.id === focusedId);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-44 h-44 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90 overflow-visible">
          <defs>
            {computed.map((seg) => (
              <linearGradient
                key={seg.id}
                id={`${uid}-seg-${seg.id}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor={seg.color} />
                <stop offset="100%" stopColor={seg.gradientTo} />
              </linearGradient>
            ))}
            <filter id={`${uid}-glow`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="2.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="18"
            className="text-slate-100 dark:text-[#0F2347]"
          />
          {computed.map((seg, i) => {
            if (seg.value === 0) return null;
            const isHighlighted = focusedId === seg.id;
            return (
              <motion.circle
                key={seg.id}
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={`url(#${uid}-seg-${seg.id})`}
                strokeWidth={isHighlighted ? 23 : 18}
                strokeDasharray={`${seg.dashLen} ${circumference}`}
                strokeDashoffset={seg.offset}
                strokeLinecap="butt"
                filter={isHighlighted ? `url(#${uid}-glow)` : undefined}
                initial={{ opacity: 0 }}
                animate={{
                  opacity: focusedId && !isHighlighted ? 0.35 : 1,
                }}
                transition={{ duration: 0.25, delay: i * 0.05 }}
                onMouseEnter={() => setHoveredId(seg.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectSegment?.(seg.id)}
                className="cursor-pointer transition-all"
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-slate-100">
            {activeSeg ? activeSeg.value : totalCount}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[96px] truncate">
            {activeSeg ? `${activeSeg.label} (${activeSeg.pct}%)` : centerLabel}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {computed.map((seg) => {
          const isHighlighted = focusedId === seg.id;
          return (
            <button
              key={seg.id}
              type="button"
              onMouseEnter={() => setHoveredId(seg.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelectSegment?.(seg.id)}
              className={`w-full flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                isHighlighted
                  ? 'bg-slate-100 dark:bg-[#0D2146] ring-1 ring-inset ring-cyan-400/50'
                  : 'hover:bg-slate-50 dark:hover:bg-[#0B1C3D]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-2.5 rounded-xs shrink-0"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${seg.color}, ${seg.gradientTo})`,
                  }}
                />
                <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                  {seg.label}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {seg.value}
                </span>
                <span className="text-slate-400 w-9 text-right">
                  {seg.pct}%
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Medidor Circular / Semicircular Gradiente com Brilho                    */
/* -------------------------------------------------------------------------- */
export function SlaGaugeChart({
  percentage,
  title,
  subtitle,
}: {
  percentage: number;
  title: string;
  subtitle: string;
}) {
  const uid = useSafeSvgId('gauge');
  const clamped = Math.min(100, Math.max(0, percentage));
  const r = 62;
  const halfCirc = Math.PI * r;
  const filled = (clamped / 100) * halfCirc;

  const angleRad = Math.PI - (clamped / 100) * Math.PI;
  const dotX = 80 + r * Math.cos(angleRad);
  const dotY = 82 - r * Math.sin(angleRad);

  const targetAngle = Math.PI - 0.9 * Math.PI;
  const tInnerX = 80 + (r - 10) * Math.cos(targetAngle);
  const tInnerY = 82 - (r - 10) * Math.sin(targetAngle);
  const tOuterX = 80 + (r + 10) * Math.cos(targetAngle);
  const tOuterY = 82 - (r + 10) * Math.sin(targetAngle);

  const dotColor =
    clamped >= 90 ? '#22d3ee' : clamped >= 75 ? '#fbbf24' : '#f43f5e';

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div className="relative w-48 h-28 flex items-end justify-center">
        <svg viewBox="0 0 160 95" className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id={`${uid}-grad`} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f43f5e" />
              <stop offset="45%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#22d3ee" />
            </linearGradient>
            <filter id={`${uid}-glow`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="2.8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <path
            d="M 18 82 A 62 62 0 0 1 142 82"
            fill="none"
            stroke="currentColor"
            strokeWidth="14"
            strokeLinecap="round"
            className="text-slate-100 dark:text-[#0F2347]"
          />
          <motion.path
            d="M 18 82 A 62 62 0 0 1 142 82"
            fill="none"
            stroke={`url(#${uid}-grad)`}
            strokeWidth="14"
            strokeLinecap="round"
            filter={`url(#${uid}-glow)`}
            strokeDasharray={`${halfCirc} ${halfCirc}`}
            initial={{ strokeDashoffset: halfCirc }}
            animate={{ strokeDashoffset: halfCirc - filled }}
            transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          />
          <line
            x1={tInnerX}
            y1={tInnerY}
            x2={tOuterX}
            y2={tOuterY}
            stroke="currentColor"
            strokeWidth="2"
            className="text-slate-400 dark:text-cyan-300/60"
          />
          <circle
            cx={dotX}
            cy={dotY}
            r="5.5"
            fill="#ffffff"
            stroke={dotColor}
            strokeWidth="2.5"
            filter={`url(#${uid}-glow)`}
          />
        </svg>
        <div className="absolute bottom-1 text-center">
          <div className="text-2xl font-bold font-display tabular-nums text-slate-900 dark:text-white">
            {clamped}%
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {title}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 text-center">
        {subtitle}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Colunas Verticais Luminosas por Status ITIL & Saúde de SLA              */
/* -------------------------------------------------------------------------- */
export interface StatusStageBarItem {
  statusKey?: string;
  label: string;
  shortLabel: string;
  count: number;
  color: string;
  gradientTo?: string;
  avgTimeLabel: string;
}

export function StatusStageColumnsChart({
  items,
  selectedStatus,
  onSelectStatus,
}: {
  items: StatusStageBarItem[];
  selectedStatus?: string | null;
  onSelectStatus?: (statusKey: string) => void;
}) {
  const uid = useSafeSvgId('cols');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxCount = Math.max(...items.map((it) => it.count), 1);
  const totalCount = items.reduce((acc, it) => acc + it.count, 0);

  const svgW = 340;
  const svgH = 212;
  const padTop = 26;
  const padBottom = 42;
  const plotH = svgH - padTop - padBottom;
  const slotW = svgW / Math.max(items.length, 1);
  const barW = Math.min(34, slotW * 0.56);

  const activeIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : selectedStatus
        ? items.findIndex((i) => i.statusKey === selectedStatus)
        : 0;
  const activeItem = items[activeIdx >= 0 ? activeIdx : 0] ?? null;

  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label="Distribuição vertical de chamados por status ITIL"
      >
        <defs>
          {items.map((it, idx) => (
            <linearGradient
              key={it.label}
              id={`${uid}-bar-${idx}`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor={it.color} stopOpacity="1" />
              <stop
                offset="100%"
                stopColor={it.gradientTo ?? it.color}
                stopOpacity="0.28"
              />
            </linearGradient>
          ))}
          <filter id={`${uid}-glow`} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padTop + plotH * (1 - ratio);
          return (
            <line
              key={ratio}
              x1={8}
              y1={y}
              x2={svgW - 8}
              y2={y}
              stroke="currentColor"
              strokeDasharray="3 4"
              className="text-slate-200 dark:text-[#15315E]"
              strokeWidth="1"
            />
          );
        })}

        <line
          x1={8}
          y1={padTop + plotH}
          x2={svgW - 8}
          y2={padTop + plotH}
          stroke="currentColor"
          className="text-slate-300 dark:text-cyan-500/35"
          strokeWidth="1.2"
        />

        {items.map((it, idx) => {
          const x = slotW * idx + (slotW - barW) / 2;
          const barH = Math.max(10, (it.count / maxCount) * plotH);
          const y = padTop + plotH - barH;
          const isSelected = Boolean(selectedStatus && it.statusKey === selectedStatus);
          const isHover = hoveredIdx === idx || isSelected;
          const dimmed =
            (hoveredIdx !== null && hoveredIdx !== idx) ||
            (Boolean(selectedStatus) && hoveredIdx === null && !isSelected);

          return (
            <g
              key={it.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => it.statusKey && onSelectStatus?.(it.statusKey)}
              className="cursor-pointer"
              opacity={dimmed ? 0.5 : 1}
            >
              {/* Fundo da trilha da coluna */}
              <rect
                x={x}
                y={padTop}
                width={barW}
                height={plotH}
                rx={7}
                className="fill-slate-100/80 dark:fill-[#0B1D3D]/80"
              />

              {/* Coluna gradiente luminosa */}
              <motion.rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={7}
                fill={`url(#${uid}-bar-${idx})`}
                filter={isHover ? `url(#${uid}-glow)` : undefined}
                initial={{ scaleY: 0, opacity: 0.4 }}
                animate={{ scaleY: 1, opacity: 1 }}
                transition={{
                  duration: 0.45,
                  delay: idx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{ transformOrigin: `${x + barW / 2}px ${padTop + plotH}px` }}
              />

              {/* Borda luminosa superior da coluna */}
              <rect
                x={x + 2}
                y={y}
                width={Math.max(barW - 4, 4)}
                height={3}
                rx={1.5}
                fill="#ffffff"
                fillOpacity={isHover ? 0.95 : 0.72}
              />

              {/* Valor numérico acima da barra */}
              <text
                x={x + barW / 2}
                y={y - 7}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                className="fill-slate-800 dark:fill-white font-mono tabular-nums"
              >
                {it.count}
              </text>

              {/* Rótulo do status ITIL */}
              <text
                x={x + barW / 2}
                y={padTop + plotH + 17}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                className={
                  isHover
                    ? 'fill-cyan-600 dark:fill-cyan-300'
                    : 'fill-slate-600 dark:fill-slate-300'
                }
              >
                {it.shortLabel}
              </text>

              {/* Tempo médio por estágio */}
              <text
                x={x + barW / 2}
                y={padTop + plotH + 30}
                textAnchor="middle"
                fontSize="8.5"
                className="fill-slate-400 dark:fill-slate-500 font-mono tabular-nums"
              >
                {it.avgTimeLabel}
              </text>
            </g>
          );
        })}
      </svg>

      {activeItem && (
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-[#142D57] pt-2.5 text-[11px]">
          <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
            {activeItem.label}
          </span>
          <span className="font-mono font-semibold text-cyan-600 dark:text-cyan-300 tabular-nums whitespace-nowrap">
            {activeItem.count} de {totalCount} · TMO {activeItem.avgTimeLabel}
          </span>
        </div>
      )}
    </div>
  );
}

export interface SlaHealthSegment {
  id: string;
  label: string;
  detail: string;
  count: number;
  color: string;
  gradientTo?: string;
}

export function SlaHealthBreakdownChart({
  items,
  activeStateId,
  onSelectState,
}: {
  items: SlaHealthSegment[];
  activeStateId?: string | null;
  onSelectState?: (id: string) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = Math.max(
    items.reduce((acc, it) => acc + it.count, 0),
    1
  );

  return (
    <div className="space-y-2.5">
      {items.map((it, idx) => {
        const pct = Math.round((it.count / total) * 100);
        const isHover = hoveredId === it.id || activeStateId === it.id;

        return (
          <button
            key={it.id}
            type="button"
            onMouseEnter={() => setHoveredId(it.id)}
            onMouseLeave={() => setHoveredId(null)}
            onClick={() => onSelectState?.(it.id)}
            className={`w-full text-left space-y-1.5 rounded-lg px-2 py-1.5 transition-colors ${
              isHover
                ? 'bg-slate-50 dark:bg-[#0D2146]/80'
                : 'hover:bg-slate-50/70 dark:hover:bg-[#0B1C3D]/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0 truncate">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {it.label}
                </span>
                <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  · {it.detail}
                </span>
              </div>
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                {it.count}{' '}
                <span className="text-[11px] font-medium text-slate-400">
                  ({pct}%)
                </span>
              </span>
            </div>

            <div className="h-2.5 w-full rounded-md bg-slate-100 dark:bg-[#0B1D3D] overflow-hidden border border-slate-200/70 dark:border-[#15315E]">
              <motion.div
                className="h-full rounded-md"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: 0.45,
                  delay: idx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{
                  width: `${Math.max(pct, it.count > 0 ? 6 : 0)}%`,
                  transformOrigin: 'left center',
                  background: `linear-gradient(90deg, ${it.color}, ${it.gradientTo ?? it.color})`,
                  boxShadow: isHover ? `0 0 12px ${it.color}` : undefined,
                }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5B. Matriz de SLA e MTTR por Prioridade (P1 - P4)                          */
/* -------------------------------------------------------------------------- */
export interface PrioritySlaRow {
  priority: 'P1' | 'P2' | 'P3' | 'P4';
  label: string;
  openCount: number;
  totalCount: number;
  slaRate: number;
  avgMttrLabel: string;
  targetLabel: string;
  color: string;
  gradientTo: string;
}

export function PrioritySlaMatrixChart({
  rows,
  selectedPriority,
  onSelectPriority,
}: {
  rows: PrioritySlaRow[];
  selectedPriority?: string | null;
  onSelectPriority?: (priority: 'P1' | 'P2' | 'P3' | 'P4') => void;
}) {
  return (
    <div className="space-y-2.5">
      {rows.map((row, idx) => {
        const isSelected = selectedPriority === row.priority;
        return (
          <button
            key={row.priority}
            type="button"
            onClick={() => onSelectPriority?.(row.priority)}
            className={`w-full text-left rounded-lg px-2.5 py-2 transition-colors border ${
              isSelected
                ? 'border-cyan-400/70 bg-sky-50/70 dark:bg-[#0D2146]'
                : 'border-transparent hover:bg-slate-50 dark:hover:bg-[#0B1C3D]/70'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded text-white shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${row.color}, ${row.gradientTo})`,
                  }}
                >
                  {row.priority}
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {row.label}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                <span className="text-slate-500 dark:text-slate-400">
                  {row.openCount} abertos
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {row.slaRate}%
                </span>
              </div>
            </div>

            <div className="relative h-2 w-full rounded-md bg-slate-100 dark:bg-[#08152E] overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: 0.45,
                  delay: idx * 0.05,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{
                  width: `${Math.max(row.slaRate, row.totalCount > 0 ? 8 : 0)}%`,
                  transformOrigin: 'left center',
                  background: `linear-gradient(90deg, ${row.color}, ${row.gradientTo})`,
                }}
                className="h-full rounded-md"
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900/35 dark:bg-white/55"
                style={{ left: '90%' }}
                title="Meta SLA 90%"
              />
            </div>

            <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              <span>MTTR {row.avgMttrLabel}</span>
              <span>
                Meta {row.targetLabel} · {row.totalCount} total
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Mapa de Calor Horário em Escala Gradiente                               */
/* -------------------------------------------------------------------------- */
export interface HeatmapCell {
  day: string;
  hour: string;
  count: number;
}

export function VolumeHeatmapChart({ cells }: { cells: HeatmapCell[] }) {
  const [hoveredCell, setHoveredCell] = useState<HeatmapCell | null>(null);
  const days = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];
  const hours = ['08h', '10h', '12h', '14h', '16h', '18h'];
  const maxVal = Math.max(...cells.map((c) => c.count), 1);

  const getCellStyle = (count: number) => {
    const ratio = count / maxVal;
    if (ratio >= 0.8) {
      return 'bg-gradient-to-br from-cyan-400 to-blue-600 text-white shadow-[0_0_12px_-3px_rgba(34,211,238,0.65)]';
    }
    if (ratio >= 0.6) {
      return 'bg-gradient-to-br from-sky-500 to-indigo-600 text-white';
    }
    if (ratio >= 0.4) {
      return 'bg-gradient-to-br from-cyan-400/80 to-sky-500 text-white dark:from-sky-800 dark:to-indigo-800';
    }
    if (ratio >= 0.2) {
      return 'bg-sky-100 text-slate-800 dark:bg-[#0D2146] dark:text-cyan-200';
    }
    return 'bg-slate-100 text-slate-500 dark:bg-[#08152E] dark:text-slate-400';
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[44px_repeat(6,1fr)] gap-1.5 text-xs items-center">
        <div />
        {hours.map((h) => (
          <div
            key={h}
            className="text-center text-[11px] font-mono text-slate-400"
          >
            {h}
          </div>
        ))}

        {days.map((day) => (
          <React.Fragment key={day}>
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {day}
            </div>
            {hours.map((hour) => {
              const cell = cells.find(
                (c) => c.day === day && c.hour === hour
              ) ?? { day, hour, count: 0 };
              return (
                <motion.button
                  key={`${day}-${hour}`}
                  type="button"
                  whileHover={{ scale: 1.07 }}
                  transition={{ duration: 0.12 }}
                  onMouseEnter={() => setHoveredCell(cell)}
                  onMouseLeave={() => setHoveredCell(null)}
                  className={`h-8 rounded-md font-mono text-[11px] font-semibold tabular-nums flex items-center justify-center transition-all ${getCellStyle(
                    cell.count
                  )}`}
                >
                  {cell.count}
                </motion.button>
              );
            })}
          </React.Fragment>
        ))}
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
        <span>
          {hoveredCell
            ? `${hoveredCell.day} às ${hoveredCell.hour}: ${hoveredCell.count} chamados registrados`
            : 'Passe o cursor sobre um bloco para inspecionar o pico'}
        </span>
        <div className="flex items-center gap-1">
          <span>Menor</span>
          <span className="w-3 h-3 rounded-xs bg-slate-100 dark:bg-[#08152E]" />
          <span className="w-3 h-3 rounded-xs bg-sky-200 dark:bg-[#0D2146]" />
          <span className="w-3 h-3 rounded-xs bg-gradient-to-br from-sky-500 to-indigo-600" />
          <span className="w-3 h-3 rounded-xs bg-gradient-to-br from-cyan-400 to-blue-600" />
          <span>Pico</span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. Custos CMDB por Camada em Gradiente                                     */
/* -------------------------------------------------------------------------- */
export function CmdbCostBreakdown({
  items,
}: {
  items: { label: string; cost: number; color: string; gradientTo?: string }[];
}) {
  const total = Math.max(
    items.reduce((acc, i) => acc + i.cost, 0),
    1
  );

  return (
    <div className="space-y-4">
      <div className="h-3.5 w-full rounded-md overflow-hidden flex bg-slate-100 dark:bg-[#0D2146]">
        {items.map((item, i) => {
          const pct = (item.cost / total) * 100;
          if (pct <= 0) return null;
          const endColor = item.gradientTo ?? item.color;
          return (
            <motion.div
              key={item.label}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.5, delay: i * 0.05 }}
              style={{
                width: `${pct}%`,
                backgroundImage: `linear-gradient(90deg, ${item.color}, ${endColor})`,
                transformOrigin: 'left center',
              }}
              title={`${item.label}: ${formatCurrencyBrl(item.cost)}`}
              className="h-full"
            />
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        {items.map((item) => {
          const endColor = item.gradientTo ?? item.color;
          return (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 rounded-lg bg-slate-50/80 dark:bg-[#07142C] border border-slate-200/70 dark:border-slate-800 px-3 py-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-3 h-2.5 rounded-xs shrink-0"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${item.color}, ${endColor})`,
                  }}
                />
                <span className="text-slate-700 dark:text-slate-300 truncate">
                  {item.label}
                </span>
              </div>
              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                {formatCurrencyBrl(item.cost)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. Gráfico Radar Multi-Eixo Operacional (Eficiência x Carga)               */
/* -------------------------------------------------------------------------- */
export interface RadarAxisPoint {
  axis: string;
  slaPct: number;
  loadPct: number;
}

export function TierRadarChart({ axes }: { axes: RadarAxisPoint[] }) {
  const uid = useSafeSvgId('radar');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const cx = 140;
  const cy = 128;
  const radius = 84;
  const count = Math.max(axes.length, 3);

  const pointAt = (idx: number, pct: number) => {
    const angle = -Math.PI / 2 + (idx / count) * Math.PI * 2;
    const r = (Math.min(100, Math.max(10, pct)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      labelX: cx + (radius + 24) * Math.cos(angle),
      labelY: cy + (radius + 18) * Math.sin(angle),
    };
  };

  const slaPoly = axes
    .map((a, i) => {
      const p = pointAt(i, a.slaPct);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const loadPoly = axes
    .map((a, i) => {
      const p = pointAt(i, a.loadPct);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  const rings = [25, 50, 75, 100];
  const activeAxis = hoveredIdx !== null ? axes[hoveredIdx] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <svg
          viewBox="0 0 280 256"
          className="w-full max-w-[270px] h-auto shrink-0 select-none overflow-visible"
          role="img"
          aria-label="Gráfico radar comparando eficiência de SLA e carga operacional"
        >
          <defs>
            <linearGradient id={`${uid}-sla`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id={`${uid}-load`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#818cf8" stopOpacity="0.40" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.18" />
            </linearGradient>
            <filter id={`${uid}-glow`} x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="2.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {rings.map((ring) => {
            const poly = axes
              .map((_, i) => {
                const p = pointAt(i, ring);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              })
              .join(' ');
            return (
              <polygon
                key={ring}
                points={poly}
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                className="text-slate-200 dark:text-[#17366A]"
              />
            );
          })}

          {axes.map((a, idx) => {
            const p = pointAt(idx, 100);
            const isActive = hoveredIdx === idx;
            return (
              <g key={a.axis}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={p.x}
                  y2={p.y}
                  stroke="currentColor"
                  strokeWidth={isActive ? 1.6 : 1}
                  className={
                    isActive
                      ? 'text-cyan-400'
                      : 'text-slate-200 dark:text-[#17366A]'
                  }
                />
                <text
                  x={p.labelX}
                  y={p.labelY}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize="10"
                  className={`${
                    isActive
                      ? 'fill-slate-900 dark:fill-cyan-300 font-semibold'
                      : 'fill-slate-500 dark:fill-slate-300 font-medium'
                  } cursor-pointer`}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {a.axis}
                </text>
              </g>
            );
          })}

          <motion.polygon
            points={slaPoly}
            fill={`url(#${uid}-sla)`}
            stroke="#22d3ee"
            strokeWidth="2.2"
            filter={`url(#${uid}-glow)`}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: `${cx}px ${cy}px` }}
          />

          <motion.polygon
            points={loadPoly}
            fill={`url(#${uid}-load)`}
            stroke="#a855f7"
            strokeWidth="2.2"
            filter={`url(#${uid}-glow)`}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            style={{ transformOrigin: `${cx}px ${cy}px` }}
          />

          {axes.map((a, idx) => {
            const pSla = pointAt(idx, a.slaPct);
            const pLoad = pointAt(idx, a.loadPct);
            return (
              <g
                key={`${a.axis}-pts`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle
                  cx={pSla.x}
                  cy={pSla.y}
                  r={hoveredIdx === idx ? 4.8 : 3.2}
                  fill="#22d3ee"
                  className="stroke-white dark:stroke-[#07142C]"
                  strokeWidth="1.5"
                />
                <circle
                  cx={pLoad.x}
                  cy={pLoad.y}
                  r={hoveredIdx === idx ? 4.8 : 3.2}
                  fill="#a855f7"
                  className="stroke-white dark:stroke-[#07142C]"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}
        </svg>

        <div className="flex-1 w-full space-y-2.5">
          <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span className="w-3 h-2.5 rounded-xs bg-gradient-to-r from-cyan-400 to-emerald-500" />
              Conformidade SLA %
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <span className="w-3 h-2.5 rounded-xs bg-gradient-to-r from-indigo-400 to-purple-500" />
              Demanda Relativa %
            </span>
          </div>

          <div className="space-y-1.5">
            {axes.map((a, idx) => (
              <div
                key={a.axis}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                  hoveredIdx === idx
                    ? 'bg-slate-100 dark:bg-[#0D2146]'
                    : 'hover:bg-slate-50 dark:hover:bg-[#0B1C3D]'
                }`}
              >
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  {a.axis}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  <strong className="text-cyan-600 dark:text-cyan-400">
                    {a.slaPct}%
                  </strong>{' '}
                  SLA ·{' '}
                  <strong className="text-violet-600 dark:text-violet-400">
                    {a.loadPct}%
                  </strong>{' '}
                  carga
                </span>
              </div>
            ))}
          </div>

          {activeAxis && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              Inspecionando <strong className="text-slate-800 dark:text-cyan-300">{activeAxis.axis}</strong>: {activeAxis.slaPct}% no prazo · {activeAxis.loadPct}% índice de carga.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. Barras Empilhadas em Gradiente por Camada (N1, N2, N3, SecOps)          */
/* -------------------------------------------------------------------------- */
export interface TierStackRow {
  groupId: string;
  level: string;
  name: string;
  openCount: number;
  inProgressCount: number;
  resolvedCount: number;
}

export function TierStackedBarChart({
  rows,
  selectedGroupId,
  onSelectGroup,
}: {
  rows: TierStackRow[];
  selectedGroupId?: string | null;
  onSelectGroup?: (groupId: string) => void;
}) {
  const maxTotal = Math.max(
    ...rows.map((r) => r.openCount + r.inProgressCount + r.resolvedCount),
    1
  );

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2.5 rounded-xs bg-gradient-to-r from-amber-500 to-orange-500" />
          Novos / Triagem
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2.5 rounded-xs bg-gradient-to-r from-cyan-400 to-blue-600" />
          Em Atendimento
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-2.5 rounded-xs bg-gradient-to-r from-emerald-400 to-teal-500" />
          Resolvidos
        </span>
      </div>

      <div className="space-y-3">
        {rows.map((row, idx) => {
          const total =
            row.openCount + row.inProgressCount + row.resolvedCount;
          const openW = (row.openCount / maxTotal) * 100;
          const progW = (row.inProgressCount / maxTotal) * 100;
          const resW = (row.resolvedCount / maxTotal) * 100;
          const isSelected = selectedGroupId === row.groupId;

          return (
            <button
              key={row.groupId}
              type="button"
              onClick={() => onSelectGroup?.(row.groupId)}
              className={`w-full text-left rounded-lg p-2.5 transition-colors border ${
                isSelected
                  ? 'border-cyan-400 bg-sky-50/70 dark:bg-[#0D2146]'
                  : 'border-transparent hover:bg-slate-50 dark:hover:bg-[#0B1C3D]'
              }`}
            >
              <div className="flex items-center justify-between text-xs mb-1.5">
                <div className="min-w-0 truncate">
                  <span className="font-mono font-semibold text-sky-700 dark:text-cyan-400 mr-2">
                    {row.level}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {row.name}
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                  {total} chamados
                </span>
              </div>

              <div className="h-5 w-full rounded-md bg-slate-100 dark:bg-[#08152E] overflow-hidden flex gap-0.5 p-0.5">
                {row.openCount > 0 && (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.45, delay: idx * 0.05 }}
                    style={{
                      width: `${Math.max(openW, 7)}%`,
                      transformOrigin: 'left center',
                    }}
                    className="h-full rounded-xs bg-gradient-to-r from-amber-500 to-orange-500 flex items-center justify-center text-[10px] font-mono font-bold text-white"
                    title={`Novos/Triagem: ${row.openCount}`}
                  >
                    {row.openCount}
                  </motion.div>
                )}
                {row.inProgressCount > 0 && (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.45, delay: idx * 0.05 + 0.04 }}
                    style={{
                      width: `${Math.max(progW, 7)}%`,
                      transformOrigin: 'left center',
                    }}
                    className="h-full rounded-xs bg-gradient-to-r from-cyan-400 to-blue-600 flex items-center justify-center text-[10px] font-mono font-bold text-white"
                    title={`Em Atendimento: ${row.inProgressCount}`}
                  >
                    {row.inProgressCount}
                  </motion.div>
                )}
                {row.resolvedCount > 0 && (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.45, delay: idx * 0.05 + 0.08 }}
                    style={{
                      width: `${Math.max(resW, 7)}%`,
                      transformOrigin: 'left center',
                    }}
                    className="h-full rounded-xs bg-gradient-to-r from-emerald-400 to-teal-500 flex items-center justify-center text-[10px] font-mono font-bold text-white"
                    title={`Resolvidos: ${row.resolvedCount}`}
                  >
                    {row.resolvedCount}
                  </motion.div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. Comparativo Horizontal em Gradiente de SLA por Cliente                 */
/* -------------------------------------------------------------------------- */
export interface ClientSlaBarItem {
  clientId: string;
  code: string;
  name: string;
  slaRate: number;
  openCount: number;
  hoursPct: number;
}

export function ClientSlaComparisonChart({
  items,
  activeClientId,
  onSelectClient,
}: {
  items: ClientSlaBarItem[];
  activeClientId: string;
  onSelectClient: (clientId: string) => void;
}) {
  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const isActive = activeClientId === item.clientId;
        const barGradient =
          item.slaRate >= 92
            ? 'from-cyan-400 via-sky-500 to-emerald-400'
            : item.slaRate >= 80
              ? 'from-amber-400 to-orange-500'
              : 'from-rose-500 to-red-600';

        return (
          <button
            key={item.clientId}
            type="button"
            onClick={() => onSelectClient(isActive ? 'all' : item.clientId)}
            className={`w-full text-left rounded-lg p-2.5 transition-colors border ${
              isActive
                ? 'border-cyan-400 bg-sky-50/70 dark:bg-[#0D2146]'
                : 'border-transparent hover:bg-slate-50 dark:hover:bg-[#0B1C3D]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <div className="min-w-0 truncate">
                <span className="font-mono text-[11px] text-slate-500 dark:text-cyan-400/80 mr-1.5">
                  {item.code}
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {item.name}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums shrink-0">
                <span className="text-slate-500 dark:text-slate-400">
                  {item.openCount} abertos
                </span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {item.slaRate}%
                </span>
              </div>
            </div>

            <div className="relative h-3 w-full rounded-md bg-slate-100 dark:bg-[#08152E] overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: 0.55,
                  delay: idx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                style={{
                  width: `${item.slaRate}%`,
                  transformOrigin: 'left center',
                }}
                className={`h-full rounded-md bg-gradient-to-r ${barGradient}`}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900/40 dark:bg-white/60"
                style={{ left: '90%' }}
                title="Meta mínima 90%"
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. NOVO: Mapa Regional do Brasil Luminoso (Estilo Mapa do Print)          */
/* -------------------------------------------------------------------------- */
export interface BrazilHubNode {
  id: string;
  uf: string;
  city: string;
  clientName: string;
  clientId?: string;
  openTickets: number;
  slaRate?: number;
  x: number;
  y: number;
  color: string;
}

export function BrazilOperationsMapChart({
  hubs,
  activeClientId,
  onSelectClient,
}: {
  hubs: BrazilHubNode[];
  activeClientId?: string;
  onSelectClient?: (clientId: string) => void;
}) {
  const uid = useSafeSvgId('brmap');
  const [hoveredHubId, setHoveredHubId] = useState<string | null>(null);
  const activeHub =
    hubs.find((h) => h.id === hoveredHubId) ??
    hubs.find((h) => h.clientId && h.clientId === activeClientId) ??
    hubs[0];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
      <div className="sm:col-span-6 relative flex items-center justify-center">
        <svg
          viewBox="0 0 260 250"
          className="w-full max-w-[235px] h-auto select-none overflow-visible"
          role="img"
          aria-label="Mapa de operações no Brasil por cliente e região"
        >
          <defs>
            <radialGradient id={`${uid}-halo`} cx="52%" cy="48%" r="55%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${uid}-sheen`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0.06" />
            </linearGradient>
            <filter id={`${uid}-glow`} x="-35%" y="-35%" width="170%" height="170%">
              <feGaussianBlur stdDeviation="3.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <circle cx="132" cy="126" r="108" fill={`url(#${uid}-halo)`} />

          {/* Silhueta estilizada do Brasil */}
          <path
            d="M 88 22 L 112 18 L 136 28 L 166 36 L 198 54 L 228 74 L 234 94 L 222 118 L 204 138 L 194 162 L 178 182 L 160 198 L 144 218 L 128 238 L 114 232 L 122 212 L 110 194 L 96 178 L 88 156 L 72 136 L 44 126 L 26 108 L 22 86 L 38 66 L 56 44 L 74 28 Z"
            className="fill-[#bae6fd] dark:fill-[#0b3361] stroke-sky-600 dark:stroke-cyan-400/80"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M 88 22 L 112 18 L 136 28 L 166 36 L 198 54 L 228 74 L 234 94 L 222 118 L 204 138 L 194 162 L 178 182 L 160 198 L 144 218 L 128 238 L 114 232 L 122 212 L 110 194 L 96 178 L 88 156 L 72 136 L 44 126 L 26 108 L 22 86 L 38 66 L 56 44 L 74 28 Z"
            fill={`url(#${uid}-sheen)`}
            className="pointer-events-none"
          />

          {/* Linhas sutis das macrorregiões */}
          <path
            d="M 80 86 L 176 92 M 126 42 L 136 168 M 96 150 L 188 148 M 114 188 L 162 192"
            fill="none"
            className="stroke-sky-500/35 dark:stroke-cyan-300/25"
            strokeWidth="0.9"
            strokeDasharray="3 3"
          />

          {/* Conexões entre polos operacionais */}
          {hubs.length > 1 &&
            hubs.slice(1).map((h) => (
              <line
                key={`link-${h.id}`}
                x1={hubs[0].x}
                y1={hubs[0].y}
                x2={h.x}
                y2={h.y}
                stroke={h.color}
                strokeOpacity="0.45"
                strokeWidth="1.2"
                strokeDasharray="3 3"
              />
            ))}

          {/* Pinos luminosos */}
          {hubs.map((hub) => {
            const isSelected =
              hoveredHubId === hub.id ||
              (hub.clientId && activeClientId === hub.clientId);
            return (
              <g
                key={hub.id}
                onMouseEnter={() => setHoveredHubId(hub.id)}
                onMouseLeave={() => setHoveredHubId(null)}
                onClick={() => hub.clientId && onSelectClient?.(hub.clientId)}
                className="cursor-pointer"
              >
                {isSelected && (
                  <circle
                    cx={hub.x}
                    cy={hub.y}
                    r={16}
                    fill="none"
                    stroke={hub.color}
                    strokeOpacity="0.55"
                    strokeWidth="1.2"
                  />
                )}
                <circle
                  cx={hub.x}
                  cy={hub.y}
                  r={isSelected ? 12 : 8.5}
                  fill={hub.color}
                  fillOpacity={isSelected ? 0.3 : 0.16}
                />
                <circle
                  cx={hub.x}
                  cy={hub.y}
                  r={isSelected ? 5.2 : 4}
                  fill={hub.color}
                  stroke="#ffffff"
                  strokeWidth="1.4"
                  filter={`url(#${uid}-glow)`}
                />
                <text
                  x={hub.x + 8}
                  y={hub.y + 3}
                  fontSize="9"
                  className="fill-slate-800 dark:fill-cyan-200 font-mono font-bold"
                >
                  {hub.uf}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="sm:col-span-6 space-y-2">
        {hubs.map((hub) => {
          const isFocused =
            hoveredHubId === hub.id ||
            (hub.clientId && activeClientId === hub.clientId);
          return (
            <button
              key={hub.id}
              type="button"
              onMouseEnter={() => setHoveredHubId(hub.id)}
              onMouseLeave={() => setHoveredHubId(null)}
              onClick={() => hub.clientId && onSelectClient?.(hub.clientId)}
              className={`w-full text-left flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors border ${
                isFocused
                  ? 'border-cyan-400/60 bg-sky-50 dark:bg-[#0D2146]'
                  : 'border-transparent hover:bg-slate-50 dark:hover:bg-[#0B1C3D]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: hub.color }}
                />
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {hub.uf} · {hub.city}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {hub.clientName}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <div className="font-bold text-slate-900 dark:text-cyan-300">
                  {hub.openTickets} abertos
                </div>
                {typeof hub.slaRate === 'number' && (
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                    {hub.slaRate}% SLA
                  </div>
                )}
              </div>
            </button>
          );
        })}

        {activeHub && (
          <div className="pt-1.5 border-t border-slate-100 dark:border-[#142D57] flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="truncate">Polo: {activeHub.clientName}</span>
            <span className="font-mono text-cyan-600 dark:text-cyan-400 shrink-0">
              Clique para filtrar
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
