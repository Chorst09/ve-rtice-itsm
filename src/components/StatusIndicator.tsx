import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Minus,
  PauseCircle,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { PriorityLevel, TicketStatus } from '../types/itsm';
import type { SlaStatusInfo } from '../utils/itil';
import { TICKET_STATUS_LABELS } from '../utils/itil';

export function PriorityText({ priority }: { priority: PriorityLevel }) {
  if (priority === 'P1') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 tabular-nums whitespace-nowrap">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
        P1 Crítica
      </span>
    );
  }
  if (priority === 'P2') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums whitespace-nowrap">
        <ArrowUp className="w-3.5 h-3.5 shrink-0" />
        P2 Alta
      </span>
    );
  }
  if (priority === 'P3') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap">
        <Minus className="w-3.5 h-3.5 shrink-0" />
        P3 Média
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
      <ArrowDown className="w-3.5 h-3.5 shrink-0" />
      P4 Baixa
    </span>
  );
}

export function StatusText({ status }: { status: TicketStatus }) {
  const label = TICKET_STATUS_LABELS[status];
  if (status === 'resolved' || status === 'closed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {label}
      </span>
    );
  }
  if (status === 'waiting_user') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <PauseCircle className="w-3.5 h-3.5 shrink-0" />
        {label}
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
        <Wrench className="w-3.5 h-3.5 shrink-0" />
        {label}
      </span>
    );
  }
  if (status === 'triage') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
      <AlertCircle className="w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
      {label}
    </span>
  );
}

export function SlaInlineIndicator({ sla }: { sla: SlaStatusInfo }) {
  if (sla.state === 'paused') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300 font-mono tabular-nums whitespace-nowrap">
        <PauseCircle className="w-3.5 h-3.5 shrink-0" />
        {sla.remainingText}
      </span>
    );
  }
  if (sla.state === 'breached') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400 font-mono tabular-nums whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        {sla.remainingText} · Violado
      </span>
    );
  }
  if (sla.state === 'at_risk') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400 font-mono tabular-nums whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        {sla.remainingText} · Risco
      </span>
    );
  }
  if (sla.state === 'met') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {sla.remainingText}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
      {sla.remainingText}
    </span>
  );
}
