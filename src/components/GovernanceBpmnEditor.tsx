import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  GitBranch,
  Hand,
  Link2,
  Maximize2,
  MousePointerClick,
  Plus,
  PlusSquare,
  Square,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type {
  BpmnEdge,
  BpmnLane,
  BpmnNode,
  BpmnNodeType,
  GovernanceFlowType,
  GovernanceProcessDiagram,
} from '../types/itsm';

interface GovernanceBpmnEditorProps {
  initialDiagramId?: string | null;
}

const LANE_HEIGHT = 138;
const LANE_HEADER_WIDTH = 188;
const CANVAS_WIDTH = 1360;

function getNodeBounds(type: BpmnNodeType): { w: number; h: number } {
  switch (type) {
    case 'start':
    case 'end':
      return { w: 46, h: 46 };
    case 'gateway':
      return { w: 54, h: 54 };
    case 'activity':
    case 'subprocess':
      return { w: 146, h: 64 };
  }
}

function buildOrthogonalPath(
  fromNode: BpmnNode,
  toNode: BpmnNode,
  fromLaneIdx: number,
  toLaneIdx: number
): { path: string; midX: number; midY: number } {
  const fromAbsY = fromLaneIdx * LANE_HEIGHT + fromNode.y;
  const toAbsY = toLaneIdx * LANE_HEIGHT + toNode.y;
  const fromB = getNodeBounds(fromNode.type);
  const toB = getNodeBounds(toNode.type);

  // Portas inteligentes baseadas na posição relativa
  let sx = fromNode.x + fromB.w / 2;
  let sy = fromAbsY;
  let tx = toNode.x - toB.w / 2;
  let ty = toAbsY;

  const dx = toNode.x - fromNode.x;
  const dy = toAbsY - fromAbsY;

  if (Math.abs(dx) < 35 && Math.abs(dy) > 30) {
    // Mesma coluna vertical (ex: gateway para cima/baixo)
    sx = fromNode.x;
    tx = toNode.x;
    if (dy < 0) {
      sy = fromAbsY - fromB.h / 2;
      ty = toAbsY + toB.h / 2;
    } else {
      sy = fromAbsY + fromB.h / 2;
      ty = toAbsY - toB.h / 2;
    }
    const midY = (sy + ty) / 2;
    return {
      path: `M ${sx} ${sy} L ${tx} ${ty}`,
      midX: (sx + tx) / 2,
      midY,
    };
  }

  if (dx < -40) {
    // Retorno para trás (loop, ex: CAPA "Não")
    sx = fromNode.x;
    sy = fromAbsY + fromB.h / 2;
    tx = toNode.x;
    ty = toAbsY + toB.h / 2;
    const dropY = Math.max(sy, ty) + 26;
    return {
      path: `M ${sx} ${sy} L ${sx} ${dropY} L ${tx} ${dropY} L ${tx} ${ty}`,
      midX: (sx + tx) / 2,
      midY: dropY,
    };
  }

  if (fromLaneIdx !== toLaneIdx && Math.abs(dy) > 48) {
    // Sai por baixo/cima se deslocar entre raias, ou segue ortogonal L/Z
    if (fromNode.type === 'gateway') {
      sx = fromNode.x;
      sy = dy > 0 ? fromAbsY + fromB.h / 2 : fromAbsY - fromB.h / 2;
      tx = toNode.x - toB.w / 2;
      ty = toAbsY;
      return {
        path: `M ${sx} ${sy} L ${sx} ${ty} L ${tx} ${ty}`,
        midX: sx,
        midY: (sy + ty) / 2,
      };
    }
  }

  const midX = Math.round((sx + tx) / 2);
  if (Math.abs(sy - ty) <= 4) {
    return {
      path: `M ${sx} ${sy} L ${tx} ${ty}`,
      midX,
      midY: sy,
    };
  }

  return {
    path: `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${tx} ${ty}`,
    midX,
    midY: (sy + ty) / 2,
  };
}

export function GovernanceBpmnEditor({
  initialDiagramId,
}: GovernanceBpmnEditorProps) {
  const {
    state,
    activeUser,
    createGovernanceDiagram,
    updateGovernanceDiagram,
    deleteGovernanceDiagram,
  } = useItsm();

  const diagrams = state.governanceDiagrams;
  const [selectedDiagramId, setSelectedDiagramId] = useState<string>(
    initialDiagramId && diagrams.some((d) => d.id === initialDiagramId)
      ? initialDiagramId
      : diagrams[0]?.id ?? ''
  );

  const activeDiagramIndex = useMemo(() => {
    const idx = diagrams.findIndex((d) => d.id === selectedDiagramId);
    return idx >= 0 ? idx : 0;
  }, [diagrams, selectedDiagramId]);

  const activeDiagram: GovernanceProcessDiagram | undefined =
    diagrams[activeDiagramIndex] ?? diagrams[0];

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const svgExportRef = useRef<SVGSVGElement | null>(null);

  // Estado interativo do editor
  const [zoom, setZoom] = useState<number>(100);
  const [panMode, setPanMode] = useState<boolean>(false);
  const [connectMode, setConnectMode] = useState<boolean>(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [selectedLaneId, setSelectedLaneId] = useState<string | null>(null);

  // Edição inline (duplo clique)
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editingNodeText, setEditingNodeText] = useState<string>('');
  const [editingLaneId, setEditingLaneId] = useState<string | null>(null);
  const [editingLaneText, setEditingLaneText] = useState<string>('');
  const [editingDiagramTitle, setEditingDiagramTitle] = useState<boolean>(false);
  const [diagramTitleDraft, setDiagramTitleDraft] = useState<string>('');

  // Arrastar nó ou quadro
  const [dragState, setDragState] = useState<{
    kind: 'node' | 'pan';
    nodeId?: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origScrollLeft: number;
    origScrollTop: number;
  } | null>(null);

  // Modal Novo Diagrama
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newFlowType, setNewFlowType] = useState<GovernanceFlowType | 'macro'>('policy_exception');
  const [newOwnerLabel, setNewOwnerLabel] = useState('Gestão de Processos & SecOps');
  const [newDescription, setNewDescription] = useState('');
  const [newLaneCount, setNewLaneCount] = useState<3 | 4>(3);

  const [notice, setNotice] = useState<string | null>(null);

  if (!activeDiagram) {
    return null;
  }

  const totalHeight = Math.max(activeDiagram.lanes.length * LANE_HEIGHT, LANE_HEIGHT);
  const scale = zoom / 100;

  const selectedNode =
    activeDiagram.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge =
    activeDiagram.edges.find((e) => e.id === selectedEdgeId) ?? null;

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const handleScrollHorizontal = (delta: number) => {
    scrollContainerRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleFitScreen = () => {
    const container = scrollContainerRef.current;
    if (!container) {
      setZoom(100);
      return;
    }
    const availableW = container.clientWidth - 16;
    const targetFullW = LANE_HEADER_WIDTH + CANVAS_WIDTH;
    const fitPct = Math.max(
      55,
      Math.min(100, Math.floor((availableW / targetFullW) * 100))
    );
    setZoom(fitPct);
    container.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  };

  const handleAddNode = (type: BpmnNodeType) => {
    const targetLaneId =
      selectedLaneId && activeDiagram.lanes.some((l) => l.id === selectedLaneId)
        ? selectedLaneId
        : activeDiagram.lanes[0]?.id;
    if (!targetLaneId) return;

    const laneNodes = activeDiagram.nodes.filter((n) => n.laneId === targetLaneId);
    const maxX = laneNodes.reduce((m, n) => Math.max(m, n.x), 80);
    const nextX = Math.min(CANVAS_WIDTH - 110, maxX + 190);

    const defaultLabel: Record<BpmnNodeType, string> = {
      start: 'Início',
      activity: `${String(activeDiagram.nodes.length + 1).padStart(2, '0')} Nova Atividade`,
      subprocess: `${String(activeDiagram.nodes.length + 1).padStart(2, '0')} Subprocesso`,
      gateway: 'Decisão?',
      end: 'Encerrado',
    };

    const newNode: BpmnNode = {
      id: `node-${Date.now()}`,
      laneId: targetLaneId,
      type,
      label: defaultLabel[type],
      x: nextX,
      y: Math.round(LANE_HEIGHT / 2),
      subDiagramId:
        type === 'subprocess' ? diagrams[0]?.id : undefined,
    };

    updateGovernanceDiagram(
      activeDiagram.id,
      { nodes: [...activeDiagram.nodes, newNode] },
      `Elemento "${newNode.label}" (${type}) adicionado ao diagrama ${activeDiagram.code}.`
    );
    setSelectedNodeId(newNode.id);
    setSelectedEdgeId(null);
  };

  const handleAddLane = () => {
    const newLane: BpmnLane = {
      id: `lane-${Date.now()}`,
      title: `Nova Raia ${activeDiagram.lanes.length + 1}`,
      roleHint: 'Clique p/ editar responsável',
    };
    updateGovernanceDiagram(
      activeDiagram.id,
      { lanes: [...activeDiagram.lanes, newLane] },
      `Raia "${newLane.title}" adicionada ao diagrama ${activeDiagram.code}.`
    );
    setSelectedLaneId(newLane.id);
  };

  const handleDeleteLane = (laneId: string) => {
    if (activeDiagram.lanes.length <= 1) return;
    const fallbackLaneId = activeDiagram.lanes.find((l) => l.id !== laneId)?.id;
    if (!fallbackLaneId) return;
    const nextNodes = activeDiagram.nodes.map((n) =>
      n.laneId === laneId ? { ...n, laneId: fallbackLaneId } : n
    );
    updateGovernanceDiagram(activeDiagram.id, {
      lanes: activeDiagram.lanes.filter((l) => l.id !== laneId),
      nodes: nextNodes,
    });
    if (selectedLaneId === laneId) setSelectedLaneId(fallbackLaneId);
  };

  const handleNodePointerDown = (
    e: React.PointerEvent,
    node: BpmnNode,
    laneIndex: number
  ) => {
    if (editingNodeId === node.id) return;
    e.stopPropagation();

    if (connectMode) {
      if (!connectSourceId) {
        setConnectSourceId(node.id);
        setSelectedNodeId(node.id);
        return;
      }
      if (connectSourceId === node.id) {
        setConnectSourceId(null);
        return;
      }
      const alreadyExists = activeDiagram.edges.some(
        (ed) => ed.fromId === connectSourceId && ed.toId === node.id
      );
      if (!alreadyExists) {
        const sourceNode = activeDiagram.nodes.find(
          (n) => n.id === connectSourceId
        );
        const newEdge: BpmnEdge = {
          id: `edge-${Date.now()}`,
          fromId: connectSourceId,
          toId: node.id,
          label: sourceNode?.type === 'gateway' ? 'Sim' : undefined,
        };
        updateGovernanceDiagram(
          activeDiagram.id,
          { edges: [...activeDiagram.edges, newEdge] },
          `Conexão BPMN criada entre "${sourceNode?.label ?? connectSourceId}" e "${node.label}".`
        );
        setSelectedEdgeId(newEdge.id);
      }
      setConnectSourceId(null);
      setConnectMode(false);
      return;
    }

    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    setSelectedLaneId(node.laneId);

    setDragState({
      kind: 'node',
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x,
      origY: laneIndex * LANE_HEIGHT + node.y,
      origScrollLeft: 0,
      origScrollTop: 0,
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (panMode && scrollContainerRef.current) {
      setDragState({
        kind: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origX: 0,
        origY: 0,
        origScrollLeft: scrollContainerRef.current.scrollLeft,
        origScrollTop: scrollContainerRef.current.scrollTop,
      });
      return;
    }
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    if (dragState.kind === 'pan' && scrollContainerRef.current) {
      const dx = e.clientX - dragState.startClientX;
      const dy = e.clientY - dragState.startClientY;
      scrollContainerRef.current.scrollLeft = dragState.origScrollLeft - dx;
      scrollContainerRef.current.scrollTop = dragState.origScrollTop - dy;
      return;
    }

    if (dragState.kind === 'node' && dragState.nodeId) {
      const dx = (e.clientX - dragState.startClientX) / scale;
      const dy = (e.clientY - dragState.startClientY) / scale;
      const newX = Math.max(40, Math.min(CANVAS_WIDTH - 75, Math.round(dragState.origX + dx)));
      const newAbsY = Math.max(24, Math.min(totalHeight - 24, dragState.origY + dy));

      const targetLaneIdx = Math.max(
        0,
        Math.min(
          activeDiagram.lanes.length - 1,
          Math.floor(newAbsY / LANE_HEIGHT)
        )
      );
      const targetLane = activeDiagram.lanes[targetLaneIdx];
      const localY = Math.max(
        26,
        Math.min(LANE_HEIGHT - 26, Math.round(newAbsY - targetLaneIdx * LANE_HEIGHT))
      );

      updateGovernanceDiagram(activeDiagram.id, {
        nodes: activeDiagram.nodes.map((n) =>
          n.id === dragState.nodeId
            ? { ...n, x: newX, y: localY, laneId: targetLane.id }
            : n
        ),
      });
    }
  };

  const handleCanvasPointerUp = () => {
    if (dragState) {
      setDragState(null);
    }
  };

  const handleCommitNodeLabel = () => {
    if (!editingNodeId) return;
    const trimmed = editingNodeText.trim();
    if (trimmed) {
      updateGovernanceDiagram(activeDiagram.id, {
        nodes: activeDiagram.nodes.map((n) =>
          n.id === editingNodeId ? { ...n, label: trimmed } : n
        ),
      });
    }
    setEditingNodeId(null);
  };

  const handleCommitLaneLabel = () => {
    if (!editingLaneId) return;
    const trimmed = editingLaneText.trim();
    if (trimmed) {
      updateGovernanceDiagram(activeDiagram.id, {
        lanes: activeDiagram.lanes.map((l) =>
          l.id === editingLaneId ? { ...l, title: trimmed } : l
        ),
      });
    }
    setEditingLaneId(null);
  };

  const handleDeleteSelected = () => {
    if (selectedNodeId) {
      const node = activeDiagram.nodes.find((n) => n.id === selectedNodeId);
      updateGovernanceDiagram(
        activeDiagram.id,
        {
          nodes: activeDiagram.nodes.filter((n) => n.id !== selectedNodeId),
          edges: activeDiagram.edges.filter(
            (e) => e.fromId !== selectedNodeId && e.toId !== selectedNodeId
          ),
        },
        `Elemento "${node?.label ?? selectedNodeId}" removido do diagrama ${activeDiagram.code}.`
      );
      setSelectedNodeId(null);
    } else if (selectedEdgeId) {
      updateGovernanceDiagram(activeDiagram.id, {
        edges: activeDiagram.edges.filter((e) => e.id !== selectedEdgeId),
      });
      setSelectedEdgeId(null);
    }
  };

  const handleExportSvg = () => {
    const svgWidth = LANE_HEADER_WIDTH + CANVAS_WIDTH;
    const svgHeight = totalHeight;
    const escapeXml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const laneMarkup = activeDiagram.lanes
      .map((lane, idx) => {
        const y = idx * LANE_HEIGHT;
        return `
          <rect x="0" y="${y}" width="${LANE_HEADER_WIDTH}" height="${LANE_HEIGHT}" fill="#E8EEF6" stroke="#CBD5E1"/>
          <rect x="${LANE_HEADER_WIDTH}" y="${y}" width="${CANVAS_WIDTH}" height="${LANE_HEIGHT}" fill="#FFFFFF" stroke="#E2E8F0"/>
          <text x="${LANE_HEADER_WIDTH / 2}" y="${y + LANE_HEIGHT / 2}" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="600" fill="#0F172A">${escapeXml(lane.title)}</text>
        `;
      })
      .join('');

    const edgeMarkup = activeDiagram.edges
      .map((edge) => {
        const fn = activeDiagram.nodes.find((n) => n.id === edge.fromId);
        const tn = activeDiagram.nodes.find((n) => n.id === edge.toId);
        if (!fn || !tn) return '';
        const fi = activeDiagram.lanes.findIndex((l) => l.id === fn.laneId);
        const ti = activeDiagram.lanes.findIndex((l) => l.id === tn.laneId);
        if (fi < 0 || ti < 0) return '';
        const shiftedFrom = { ...fn, x: fn.x + LANE_HEADER_WIDTH };
        const shiftedTo = { ...tn, x: tn.x + LANE_HEADER_WIDTH };
        const geom = buildOrthogonalPath(shiftedFrom, shiftedTo, fi, ti);
        return `
          <path d="${geom.path}" fill="none" stroke="#475569" stroke-width="1.6" marker-end="url(#arrow)" />
          ${
            edge.label
              ? `<rect x="${geom.midX - 28}" y="${geom.midY - 10}" width="56" height="18" rx="4" fill="#FFFFFF" stroke="#CBD5E1"/><text x="${geom.midX}" y="${geom.midY + 3}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="#334155">${escapeXml(edge.label)}</text>`
              : ''
          }
        `;
      })
      .join('');

    const nodeMarkup = activeDiagram.nodes
      .map((node) => {
        const li = activeDiagram.lanes.findIndex((l) => l.id === node.laneId);
        if (li < 0) return '';
        const cx = LANE_HEADER_WIDTH + node.x;
        const cy = li * LANE_HEIGHT + node.y;
        if (node.type === 'start' || node.type === 'end') {
          const isNeg =
            node.type === 'end' &&
            /rejeit|expir|revog|falh/i.test(node.label);
          const stroke = isNeg ? '#DC2626' : '#15803D';
          return `
            <circle cx="${cx}" cy="${cy}" r="18" fill="#FFFFFF" stroke="${stroke}" stroke-width="${node.type === 'end' ? 3.5 : 2.5}"/>
            <text x="${cx}" y="${cy + 34}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="#0F172A">${escapeXml(node.label)}</text>
          `;
        }
        if (node.type === 'gateway') {
          return `
            <polygon points="${cx},${cy - 24} ${cx + 24},${cy} ${cx},${cy + 24} ${cx - 24},${cy}" fill="#FEF3C7" stroke="#D97706" stroke-width="2.2"/>
            <text x="${cx}" y="${cy + 38}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="600" fill="#0F172A">${escapeXml(node.label)}</text>
          `;
        }
        return `
          <rect x="${cx - 73}" y="${cy - 32}" width="146" height="64" rx="10" fill="#FFFFFF" stroke="#0369A1" stroke-width="2"/>
          <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="Inter, sans-serif" font-size="11.5" font-weight="600" fill="#0F172A">${escapeXml(node.label)}</text>
        `;
      })
      .join('');

    const svgDoc = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}">
      <defs>
        <marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto">
          <path d="M0,0 L0,6 L9,3 z" fill="#475569"/>
        </marker>
      </defs>
      ${laneMarkup}
      ${edgeMarkup}
      ${nodeMarkup}
    </svg>`;

    const blob = new Blob([svgDoc], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDiagram.code.toLowerCase()}-diagrama-governanca.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showTempNotice(`Diagrama ${activeDiagram.code} exportado em formato SVG.`);
  };

  const handleCreateDiagram = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const lanes: BpmnLane[] =
      newLaneCount === 4
        ? [
            { id: `l-${Date.now()}-1`, title: 'Solicitante / Operação', roleHint: 'N1/N2/N3' },
            { id: `l-${Date.now()}-2`, title: 'SecOps & Conformidade', roleHint: 'Análise de Risco' },
            { id: `l-${Date.now()}-3`, title: 'Comitê CAB / Diretoria', roleHint: 'Alçada Formal' },
            { id: `l-${Date.now()}-4`, title: 'Auditoria Imutável', roleHint: 'Evidências & Log' },
          ]
        : [
            { id: `l-${Date.now()}-1`, title: 'Solicitante / Origem', roleHint: 'Abertura' },
            { id: `l-${Date.now()}-2`, title: 'Aprovação / SecOps', roleHint: 'Validação' },
            { id: `l-${Date.now()}-3`, title: 'Execução & Auditoria', roleHint: 'Conclusão' },
          ];

    const startNode: BpmnNode = {
      id: `n-${Date.now()}-start`,
      laneId: lanes[0].id,
      type: 'start',
      label: 'Início do Processo',
      x: 70,
      y: 68,
    };
    const actNode: BpmnNode = {
      id: `n-${Date.now()}-act1`,
      laneId: lanes[0].id,
      type: 'activity',
      label: '01 Triagem & Registro',
      x: 245,
      y: 68,
    };
    const gwNode: BpmnNode = {
      id: `n-${Date.now()}-gw1`,
      laneId: lanes[1].id,
      type: 'gateway',
      label: 'Aprovado?',
      x: 440,
      y: 68,
    };
    const endNode: BpmnNode = {
      id: `n-${Date.now()}-end`,
      laneId: lanes[lanes.length - 1].id,
      type: 'end',
      label: 'Processo Auditado',
      x: 640,
      y: 68,
    };

    const created = createGovernanceDiagram({
      title: newTitle.trim(),
      flowType: newFlowType,
      ownerLabel: newOwnerLabel.trim() || activeUser.name,
      description:
        newDescription.trim() || 'Diagrama BPMN de governança e conformidade.',
      lanes,
      nodes: [startNode, actNode, gwNode, endNode],
      edges: [
        { id: `e-${Date.now()}-1`, fromId: startNode.id, toId: actNode.id },
        { id: `e-${Date.now()}-2`, fromId: actNode.id, toId: gwNode.id },
        { id: `e-${Date.now()}-3`, fromId: gwNode.id, toId: endNode.id, label: 'Sim' },
      ],
    });

    setSelectedDiagramId(created.id);
    setShowNewModal(false);
    setNewTitle('');
    setNewDescription('');
    showTempNotice(`Diagrama ${created.code} criado e registrado na auditoria.`);
  };

  return (
    <div className="space-y-4">
      {/* Seletor rápido de diagramas + Novo Diagrama */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {diagrams.map((diag) => {
            const active = diag.id === activeDiagram.id;
            return (
              <button
                key={diag.id}
                type="button"
                onClick={() => {
                  setSelectedDiagramId(diag.id);
                  setSelectedNodeId(null);
                  setSelectedEdgeId(null);
                  setConnectSourceId(null);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-semibold'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <span className="font-mono mr-1.5">{diag.code}</span>
                <span className="hidden sm:inline">{diag.title.slice(0, 28)}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar SVG
          </button>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:brightness-110"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo Diagrama BPMN
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-xs font-medium text-cyan-800 dark:text-cyan-200">
          {notice}
        </div>
      )}

      {/* Moldura Principal Inspirada no Print BPMN */}
      <div className="rounded-xl border border-slate-200 dark:border-[#1B3B6F] bg-white dark:bg-[#07142C] overflow-hidden shadow-sm">
        {/* Cabeçalho Azul Marinho Escuro */}
        <div className="bg-[#0B2246] dark:bg-[#05122B] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-sky-900/50">
          <div className="space-y-1 min-w-0">
            <div className="text-[10px] font-semibold tracking-wider uppercase text-cyan-300/90">
              VÉRTICE ITSM / ARQUITETURA DE PROCESSOS
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg sm:text-xl font-bold text-white">
                {activeDiagram.code}
              </span>
              <span className="text-slate-400">|</span>
              {editingDiagramTitle ? (
                <input
                  type="text"
                  autoFocus
                  value={diagramTitleDraft}
                  onChange={(e) => setDiagramTitleDraft(e.target.value)}
                  onBlur={() => {
                    if (diagramTitleDraft.trim()) {
                      updateGovernanceDiagram(activeDiagram.id, {
                        title: diagramTitleDraft.trim(),
                      });
                    }
                    setEditingDiagramTitle(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (diagramTitleDraft.trim()) {
                        updateGovernanceDiagram(activeDiagram.id, {
                          title: diagramTitleDraft.trim(),
                        });
                      }
                      setEditingDiagramTitle(false);
                    }
                  }}
                  className="rounded-md bg-slate-900/90 border border-cyan-400 px-2.5 py-0.5 text-base font-bold text-white focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDiagramTitleDraft(activeDiagram.title);
                    setEditingDiagramTitle(true);
                  }}
                  title="Clique para editar o título do diagrama"
                  className="text-lg sm:text-xl font-bold text-white hover:text-cyan-300 text-left transition-colors"
                >
                  {activeDiagram.title}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="rounded-lg bg-white/10 border border-white/15 px-3 py-1.5 text-slate-200">
              Responsável:{' '}
              <span className="font-semibold text-white">
                {activeDiagram.ownerLabel}
              </span>
            </div>
            <div className="rounded-lg bg-white/10 border border-white/15 px-3 py-1.5 font-mono tabular-nums font-semibold text-cyan-300">
              {String(activeDiagramIndex + 1).padStart(2, '0')} /{' '}
              {String(diagrams.length).padStart(2, '0')}
            </div>
            {diagrams.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  deleteGovernanceDiagram(activeDiagram.id);
                  const next = diagrams.find((d) => d.id !== activeDiagram.id);
                  if (next) setSelectedDiagramId(next.id);
                }}
                title="Excluir este diagrama"
                className="rounded-lg bg-white/10 border border-white/15 p-1.5 text-slate-300 hover:text-rose-300 hover:bg-rose-500/20"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Faixa de Legenda & Instruções */}
        <div className="bg-slate-50 dark:bg-[#0A1B3B] border-b border-slate-200 dark:border-slate-800 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <div className="flex flex-wrap items-center gap-4 text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="6" fill="none" stroke="#15803D" strokeWidth="2.2" />
              </svg>
              Início/fim
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Square className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
              Atividade
            </span>
            <span className="inline-flex items-center gap-1.5">
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <polygon points="8,1 15,8 8,15 1,8" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.8" />
              </svg>
              Decisão exclusiva
            </span>
            <span className="inline-flex items-center gap-1.5">
              <PlusSquare className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Processo detalhado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
              Fluxo de sequência
            </span>
          </div>

          <div className="text-sky-700 dark:text-cyan-300 font-medium">
            Clique para selecionar · Duplo clique no card para editar texto · Arraste para mover
          </div>
        </div>

        {/* Barra de Ferramentas de Navegação & Construção BPMN */}
        <div className="bg-[#0B2246] dark:bg-[#05122B] border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Esquerda: Navegação & Modos */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleScrollHorizontal(-280)}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/20"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Esquerda
            </button>
            <button
              type="button"
              onClick={() => {
                setPanMode((p) => !p);
                setConnectMode(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                panMode
                  ? 'border-cyan-400 bg-cyan-500/25 text-white font-semibold'
                  : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              Arrastar Quadro
            </button>
            <button
              type="button"
              onClick={() => handleScrollHorizontal(280)}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/20"
            >
              Direita
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Centro: Paleta BPMN */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleAddNode('start')}
              className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              + Início
            </button>
            <button
              type="button"
              onClick={() => handleAddNode('activity')}
              className="rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              + Atividade
            </button>
            <button
              type="button"
              onClick={() => handleAddNode('subprocess')}
              className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              + Detalhado
            </button>
            <button
              type="button"
              onClick={() => handleAddNode('gateway')}
              className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              + Decisão
            </button>
            <button
              type="button"
              onClick={() => handleAddNode('end')}
              className="rounded-md border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              + Fim
            </button>
            <button
              type="button"
              onClick={handleAddLane}
              className="rounded-md border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
            >
              + Raia
            </button>
            <button
              type="button"
              onClick={() => {
                setConnectMode((c) => !c);
                setConnectSourceId(null);
                setPanMode(false);
              }}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                connectMode
                  ? 'border-amber-400 bg-amber-500 text-slate-950'
                  : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
              }`}
            >
              <Link2 className="w-3 h-3" />
              {connectMode
                ? connectSourceId
                  ? 'Clique no Destino'
                  : 'Clique na Origem'
                : 'Conectar Fluxo'}
            </button>
          </div>

          {/* Direita: Zoom & Ajustar na Tela */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(55, z - 10))}
              aria-label="Reduzir zoom"
              className="rounded-md border border-white/15 bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums text-xs font-semibold text-white min-w-[42px] text-center">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(140, z + 10))}
              aria-label="Aumentar zoom"
              className="rounded-md border border-white/15 bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleFitScreen}
              className="inline-flex items-center gap-1.5 rounded-md border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Ajustar na Tela
            </button>
          </div>
        </div>

        {/* Quadro BPMN com Raias Horizontais (Swimlanes) */}
        <div
          ref={scrollContainerRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerUp}
          className={`relative overflow-auto bg-slate-100 dark:bg-[#061128] ${
            panMode ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          }`}
          style={{ maxHeight: '620px' }}
        >
          <div
            style={{
              width: `${(LANE_HEADER_WIDTH + CANVAS_WIDTH) * scale}px`,
              height: `${totalHeight * scale}px`,
            }}
          >
            <div
              className="relative origin-top-left select-none bg-white dark:bg-[#0B1C3D]"
              style={{
                width: `${LANE_HEADER_WIDTH + CANVAS_WIDTH}px`,
                height: `${totalHeight}px`,
                transform: `scale(${scale})`,
              }}
            >
              {/* Raias Horizontais */}
              {activeDiagram.lanes.map((lane, laneIdx) => {
                const isSelectedLane = selectedLaneId === lane.id;
                return (
                  <div
                    key={lane.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLaneId(lane.id);
                    }}
                    className="flex border-b border-slate-200 dark:border-slate-700/70"
                    style={{ height: `${LANE_HEIGHT}px` }}
                  >
                    {/* Cabeçalho da Raia */}
                    <div
                      className={`shrink-0 border-r border-slate-300 dark:border-slate-700 flex flex-col items-center justify-between py-3 px-3 text-center transition-colors ${
                        isSelectedLane
                          ? 'bg-sky-100/80 dark:bg-[#122B59]'
                          : 'bg-[#E6EEF7] dark:bg-[#0D2147]'
                      }`}
                      style={{ width: `${LANE_HEADER_WIDTH}px` }}
                    >
                      <div className="w-full flex justify-end">
                        {activeDiagram.lanes.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteLane(lane.id);
                            }}
                            title="Remover raia"
                            className="text-slate-400 hover:text-rose-500 p-0.5"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingLaneId(lane.id);
                          setEditingLaneText(lane.title);
                        }}
                        className="w-full cursor-text space-y-0.5"
                      >
                        {editingLaneId === lane.id ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingLaneText}
                            onChange={(e) => setEditingLaneText(e.target.value)}
                            onBlur={handleCommitLaneLabel}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitLaneLabel();
                            }}
                            className="w-full rounded border border-sky-500 bg-white dark:bg-slate-900 px-1.5 py-1 text-center text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <>
                            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-snug">
                              {lane.title}
                            </div>
                            {lane.roleHint && (
                              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                {lane.roleHint}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingLaneId(lane.id);
                          setEditingLaneText(lane.title);
                        }}
                        className="text-[10px] text-slate-500 hover:text-sky-700 dark:text-slate-400 dark:hover:text-cyan-300"
                      >
                        Clique p/ editar
                      </button>
                    </div>

                    {/* Área de Fluxo da Raia */}
                    <div
                      className="flex-1 relative"
                      style={{
                        backgroundImage:
                          'radial-gradient(rgba(148, 163, 184, 0.22) 1px, transparent 1px)',
                        backgroundSize: '20px 20px',
                      }}
                    />
                  </div>
                );
              })}

              {/* Camada SVG de Conectores Ortogonais (Fluxo de Sequência) */}
              <svg
                ref={svgExportRef}
                width={CANVAS_WIDTH}
                height={totalHeight}
                className="absolute top-0 pointer-events-none"
                style={{ left: `${LANE_HEADER_WIDTH}px` }}
              >
                <defs>
                  <marker
                    id="bpmn-arrowhead"
                    markerWidth="9"
                    markerHeight="9"
                    refX="7.5"
                    refY="3"
                    orient="auto"
                    markerUnits="strokeWidth"
                  >
                    <path d="M0,0 L0,6 L8,3 z" fill="#475569" />
                  </marker>
                  <marker
                    id="bpmn-arrowhead-active"
                    markerWidth="9"
                    markerHeight="9"
                    refX="7.5"
                    refY="3"
                    orient="auto"
                    markerUnits="strokeWidth"
                  >
                    <path d="M0,0 L0,6 L8,3 z" fill="#0284C7" />
                  </marker>
                </defs>

                {activeDiagram.edges.map((edge) => {
                  const fromNode = activeDiagram.nodes.find(
                    (n) => n.id === edge.fromId
                  );
                  const toNode = activeDiagram.nodes.find(
                    (n) => n.id === edge.toId
                  );
                  if (!fromNode || !toNode) return null;
                  const fromIdx = activeDiagram.lanes.findIndex(
                    (l) => l.id === fromNode.laneId
                  );
                  const toIdx = activeDiagram.lanes.findIndex(
                    (l) => l.id === toNode.laneId
                  );
                  if (fromIdx < 0 || toIdx < 0) return null;

                  const geom = buildOrthogonalPath(
                    fromNode,
                    toNode,
                    fromIdx,
                    toIdx
                  );
                  const isSelected = selectedEdgeId === edge.id;

                  return (
                    <g
                      key={edge.id}
                      className="pointer-events-auto cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedNodeId(null);
                      }}
                    >
                      {/* Área clicável invisível mais larga */}
                      <path
                        d={geom.path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                      />
                      <path
                        d={geom.path}
                        fill="none"
                        stroke={isSelected ? '#0284C7' : '#64748B'}
                        strokeWidth={isSelected ? 2.4 : 1.7}
                        markerEnd={
                          isSelected
                            ? 'url(#bpmn-arrowhead-active)'
                            : 'url(#bpmn-arrowhead)'
                        }
                      />
                      {edge.label && (
                        <g transform={`translate(${geom.midX}, ${geom.midY})`}>
                          <rect
                            x={-Math.max(22, edge.label.length * 3.8 + 10)}
                            y={-10}
                            width={Math.max(44, edge.label.length * 7.6 + 20)}
                            height={20}
                            rx={4}
                            fill="#FFFFFF"
                            stroke={isSelected ? '#0284C7' : '#CBD5E1'}
                            strokeWidth={1.2}
                          />
                          <text
                            x={0}
                            y={3.5}
                            textAnchor="middle"
                            fontSize={10.5}
                            fontWeight={600}
                            fill="#334155"
                          >
                            {edge.label}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Camada de Nós BPMN Interativos */}
              {activeDiagram.nodes.map((node) => {
                const laneIdx = activeDiagram.lanes.findIndex(
                  (l) => l.id === node.laneId
                );
                if (laneIdx < 0) return null;

                const absY = laneIdx * LANE_HEIGHT + node.y;
                const absX = LANE_HEADER_WIDTH + node.x;
                const isSelected = selectedNodeId === node.id;
                const isConnectSource = connectSourceId === node.id;
                const isEditing = editingNodeId === node.id;
                const bounds = getNodeBounds(node.type);

                const isNegEnd =
                  node.type === 'end' &&
                  /rejeit|expir|revog|falh/i.test(node.label);

                return (
                  <div
                    key={node.id}
                    onPointerDown={(e) => handleNodePointerDown(e, node, laneIdx)}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setEditingNodeId(node.id);
                      setEditingNodeText(node.label);
                    }}
                    style={{
                      left: `${absX}px`,
                      top: `${absY}px`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute group ${
                      connectMode ? 'cursor-crosshair' : 'cursor-move'
                    }`}
                  >
                    {(node.type === 'start' || node.type === 'end') && (
                      <div className="flex flex-col items-center">
                        <div
                          className={`p-0.5 rounded-lg transition-shadow ${
                            isSelected || isConnectSource
                              ? 'ring-2 ring-cyan-500 ring-offset-2 ring-offset-white dark:ring-offset-[#0B1C3D]'
                              : ''
                          }`}
                        >
                          <svg
                            width={bounds.w}
                            height={bounds.h}
                            viewBox="0 0 46 46"
                            aria-label={node.label}
                          >
                            <circle
                              cx="23"
                              cy="23"
                              r="17"
                              fill="#FFFFFF"
                              stroke={isNegEnd ? '#DC2626' : '#15803D'}
                              strokeWidth={node.type === 'end' ? 3.5 : 2.5}
                            />
                          </svg>
                        </div>
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingNodeText}
                            onChange={(e) => setEditingNodeText(e.target.value)}
                            onBlur={handleCommitNodeLabel}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitNodeLabel();
                            }}
                            className="mt-1 w-28 rounded border border-cyan-500 bg-white px-1.5 py-0.5 text-center text-[11px] font-semibold text-slate-900"
                          />
                        ) : (
                          <div className="mt-0.5 max-w-[120px] text-center text-[11px] font-semibold text-slate-800 dark:text-slate-100 leading-tight bg-white/85 dark:bg-[#0B1C3D]/85 px-1 rounded">
                            {node.label}
                          </div>
                        )}
                      </div>
                    )}

                    {node.type === 'gateway' && (
                      <div className="flex flex-col items-center">
                        <div
                          className={`rounded-lg transition-shadow ${
                            isSelected || isConnectSource
                              ? 'ring-2 ring-cyan-500 ring-offset-2 ring-offset-white dark:ring-offset-[#0B1C3D]'
                              : ''
                          }`}
                        >
                          <svg
                            width={bounds.w}
                            height={bounds.h}
                            viewBox="0 0 54 54"
                            aria-label={node.label}
                          >
                            <polygon
                              points="27,3 51,27 27,51 3,27"
                              fill="#FEF3C7"
                              stroke="#D97706"
                              strokeWidth="2.4"
                            />
                          </svg>
                        </div>
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingNodeText}
                            onChange={(e) => setEditingNodeText(e.target.value)}
                            onBlur={handleCommitNodeLabel}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitNodeLabel();
                            }}
                            className="mt-1 w-28 rounded border border-amber-500 bg-white px-1.5 py-0.5 text-center text-[11px] font-semibold text-slate-900"
                          />
                        ) : (
                          <div className="mt-0.5 max-w-[118px] text-center text-[11px] font-semibold text-slate-800 dark:text-slate-100 leading-tight bg-white/85 dark:bg-[#0B1C3D]/85 px-1 rounded">
                            {node.label}
                          </div>
                        )}
                      </div>
                    )}

                    {(node.type === 'activity' || node.type === 'subprocess') && (
                      <div
                        style={{ width: `${bounds.w}px`, minHeight: `${bounds.h}px` }}
                        className={`rounded-xl border-2 bg-white dark:bg-[#0F244D] px-2.5 py-2 flex flex-col items-center justify-center text-center shadow-xs transition-all ${
                          isSelected || isConnectSource
                            ? 'border-cyan-500 ring-2 ring-cyan-400/50'
                            : 'border-[#1E4B8F] dark:border-sky-500/80 hover:border-cyan-500'
                        }`}
                      >
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editingNodeText}
                            onChange={(e) => setEditingNodeText(e.target.value)}
                            onBlur={handleCommitNodeLabel}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleCommitNodeLabel();
                            }}
                            className="w-full rounded border border-cyan-500 bg-white dark:bg-slate-950 px-1.5 py-0.5 text-center text-[11px] font-semibold text-slate-900 dark:text-white"
                          />
                        ) : (
                          <div className="text-[11.5px] font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                            {node.label}
                          </div>
                        )}

                        {node.type === 'subprocess' && (
                          <button
                            type="button"
                            title={
                              node.subDiagramId
                                ? 'Abrir diagrama detalhado vinculado'
                                : 'Subprocesso detalhado'
                            }
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (
                                node.subDiagramId &&
                                diagrams.some((d) => d.id === node.subDiagramId)
                              ) {
                                setSelectedDiagramId(node.subDiagramId);
                                setSelectedNodeId(null);
                              }
                            }}
                            className="mt-1.5 inline-flex items-center justify-center w-4 h-4 rounded border border-sky-600 text-sky-700 hover:bg-sky-50 dark:border-cyan-400 dark:text-cyan-300 dark:hover:bg-cyan-500/20 text-[11px] font-bold leading-none"
                          >
                            +
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Barra de Propriedades Contextual do Elemento / Conector Selecionado */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#05122B] px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          {selectedNode ? (
            <div className="flex flex-wrap items-center gap-3 w-full justify-between">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Elemento selecionado:
                </span>
                <input
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) =>
                    updateGovernanceDiagram(activeDiagram.id, {
                      nodes: activeDiagram.nodes.map((n) =>
                        n.id === selectedNode.id
                          ? { ...n, label: e.target.value }
                          : n
                      ),
                    })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white min-w-[200px]"
                />

                <select
                  aria-label="Tipo do elemento BPMN"
                  value={selectedNode.type}
                  onChange={(e) =>
                    updateGovernanceDiagram(activeDiagram.id, {
                      nodes: activeDiagram.nodes.map((n) =>
                        n.id === selectedNode.id
                          ? { ...n, type: e.target.value as BpmnNodeType }
                          : n
                      ),
                    })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="start">Evento Início</option>
                  <option value="activity">Atividade</option>
                  <option value="subprocess">Processo Detalhado (+)</option>
                  <option value="gateway">Decisão Exclusiva (Gateway)</option>
                  <option value="end">Evento Fim</option>
                </select>

                <select
                  aria-label="Raia do elemento"
                  value={selectedNode.laneId}
                  onChange={(e) =>
                    updateGovernanceDiagram(activeDiagram.id, {
                      nodes: activeDiagram.nodes.map((n) =>
                        n.id === selectedNode.id
                          ? { ...n, laneId: e.target.value }
                          : n
                      ),
                    })
                  }
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {activeDiagram.lanes.map((l) => (
                    <option key={l.id} value={l.id}>
                      Raia: {l.title}
                    </option>
                  ))}
                </select>

                {selectedNode.type === 'subprocess' && (
                  <select
                    aria-label="Diagrama vinculado"
                    value={selectedNode.subDiagramId ?? ''}
                    onChange={(e) =>
                      updateGovernanceDiagram(activeDiagram.id, {
                        nodes: activeDiagram.nodes.map((n) =>
                          n.id === selectedNode.id
                            ? {
                                ...n,
                                subDiagramId: e.target.value || undefined,
                              }
                            : n
                        ),
                      })
                    }
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Sem subdiagrama vinculado</option>
                    {diagrams.map((d) => (
                      <option key={d.id} value={d.id}>
                        Abrir: {d.code} · {d.title.slice(0, 26)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <button
                type="button"
                onClick={handleDeleteSelected}
                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir Elemento
              </button>
            </div>
          ) : selectedEdge ? (
            <div className="flex flex-wrap items-center gap-3 w-full justify-between">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Fluxo de Sequência selecionado:
                </span>
                <input
                  type="text"
                  value={selectedEdge.label ?? ''}
                  onChange={(e) =>
                    updateGovernanceDiagram(activeDiagram.id, {
                      edges: activeDiagram.edges.map((ed) =>
                        ed.id === selectedEdge.id
                          ? { ...ed, label: e.target.value || undefined }
                          : ed
                      ),
                    })
                  }
                  placeholder="Rótulo da condição (ex: Sim, Não, Aprovado)..."
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white min-w-[230px]"
                />
                {['Sim', 'Não', 'Aprovado', 'Rejeitado'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      updateGovernanceDiagram(activeDiagram.id, {
                        edges: activeDiagram.edges.map((ed) =>
                          ed.id === selectedEdge.id
                            ? { ...ed, label: preset }
                            : ed
                        ),
                      })
                    }
                    className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-slate-900 dark:text-rose-400"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover Conexão
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <MousePointerClick className="w-3.5 h-3.5 text-cyan-500" />
                {activeDiagram.description}
              </span>
              <button
                type="button"
                onClick={() => {
                  updateGovernanceDiagram(
                    activeDiagram.id,
                    {},
                    `Checkpoint de arquitetura salvo para ${activeDiagram.code}.`
                  );
                  showTempNotice(
                    `Versão do diagrama ${activeDiagram.code} registrada na trilha de auditoria.`
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <Check className="w-3.5 h-3.5" />
                Registrar Revisão na Auditoria
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modal Novo Diagrama BPMN */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Criar Novo Diagrama BPMN"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#07142C] shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-cyan-500" />
                Novo Diagrama de Processo BPMN
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDiagram} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nome do Processo BPMN *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex: Tratamento de Incidente LGPD & Comunicação ANPD"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Fluxo Associado
                  </label>
                  <select
                    value={newFlowType}
                    onChange={(e) =>
                      setNewFlowType(e.target.value as typeof newFlowType)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="macro">Macroprocesso Geral</option>
                    <option value="policy_exception">Exceção de Política</option>
                    <option value="access_review">Revisão de Acessos</option>
                    <option value="capa">Plano CAPA</option>
                    <option value="critical_change">Mudança Crítica / CAB</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Estrutura Inicial de Raias
                  </label>
                  <select
                    value={newLaneCount}
                    onChange={(e) =>
                      setNewLaneCount(Number(e.target.value) as 3 | 4)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value={3}>3 Raias (Solicitante · Aprovação · Auditoria)</option>
                    <option value={4}>4 Raias (Operação · SecOps · CAB · Auditoria)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Responsável / Área
                </label>
                <input
                  type="text"
                  value={newOwnerLabel}
                  onChange={(e) => setNewOwnerLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Objetivo & Escopo do Fluxo
                </label>
                <textarea
                  rows={2}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Descreva os papéis, decisões e saídas esperadas..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-cyan-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
                >
                  Criar Diagrama BPMN
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
