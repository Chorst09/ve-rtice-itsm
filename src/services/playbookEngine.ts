import type {
  AppNotification,
  AutomationRule,
  ItsmWorkspaceState,
  Ticket,
} from '../types/itsm';
import { evaluateTicketSla } from '../utils/itil';

export interface PlaybookSweepResult {
  tickets: Ticket[];
  automations: AutomationRule[];
  notificationsAdded: AppNotification[];
  actionsTriggered: number;
}

function matchesRuleScope(rule: AutomationRule, ticket: Ticket): boolean {
  const needle = rule.conditionValue.trim().toLowerCase();
  if (!needle || needle === '*') return true;
  if (rule.conditionField === 'category') {
    return ticket.category.toLowerCase().includes(needle);
  }
  if (rule.conditionField === 'channel') {
    return ticket.channel.toLowerCase().includes(needle);
  }
  return `${ticket.title} ${ticket.description}`.toLowerCase().includes(needle);
}

/**
 * Avalia Playbooks baseados em eventos (SLA em risco, SLA violado, ociosidade > 4h, exceção expirando).
 */
export function evaluatePlaybookSweep(
  state: ItsmWorkspaceState,
  nowMs: number = Date.now()
): PlaybookSweepResult {
  const nowIso = new Date(nowMs).toISOString();
  const notificationsAdded: AppNotification[] = [];
  let actionsTriggered = 0;

  const updatedRules = state.automations.map((r) => ({ ...r }));
  const updatedTickets = state.tickets.map((ticket) => {
    if (ticket.status === 'resolved' || ticket.status === 'closed') {
      return ticket;
    }

    const sla = evaluateTicketSla(
      ticket.createdAt,
      ticket.slaResolutionDueAt,
      ticket.resolvedAt,
      nowMs,
      {
        slaPausedAt: ticket.slaPausedAt,
        slaPausedSeconds: ticket.slaPausedSeconds,
        isPaused: ticket.status === 'waiting_user',
      }
    );

    const idleHours =
      (nowMs - new Date(ticket.updatedAt).getTime()) / 3600_000;

    let nextTicket = ticket;

    for (let i = 0; i < updatedRules.length; i += 1) {
      const rule = updatedRules[i];
      const trigger = rule.triggerEvent ?? 'ticket_created';
      if (!rule.active || trigger === 'ticket_created') continue;
      if (!matchesRuleScope(rule, nextTicket)) continue;

      const conditionMet =
        (trigger === 'sla_risk' && sla.state === 'at_risk') ||
        (trigger === 'sla_breached' && sla.state === 'breached') ||
        (trigger === 'idle_4h' &&
          idleHours >= 4 &&
          nextTicket.status !== 'waiting_user');

      if (!conditionMet) continue;

      const marker = `[Playbook ${rule.id}]`;
      const alreadyAppliedOnTicket = nextTicket.history.some((h) =>
        h.action.includes(marker)
      );
      if (alreadyAppliedOnTicket) continue;

      actionsTriggered += 1;
      rule.executionsCount += 1;
      rule.lastExecutedAt = nowIso;

      const nextPriority = rule.targetPriority ?? nextTicket.priority;
      const nextGroupId = rule.targetGroupId || nextTicket.groupId;

      const noteBody =
        rule.actionAddInternalNote?.trim() ||
        `Playbook "${rule.name}" acionado automaticamente (${trigger}).`;

      nextTicket = {
        ...nextTicket,
        priority: nextPriority,
        groupId: nextGroupId,
        updatedAt: nowIso,
        comments: [
          ...nextTicket.comments,
          {
            id: `c-pb-${nowMs}-${actionsTriggered}`,
            authorId: 'sys-playbook',
            authorName: 'Motor de Playbooks ITIL',
            authorRole: 'Automação Orientada a Eventos',
            isInternal: true,
            content: noteBody,
            createdAt: nowIso,
          },
        ],
        history: [
          ...nextTicket.history,
          {
            id: `h-pb-${nowMs}-${actionsTriggered}`,
            actorName: 'Motor de Playbooks ITIL',
            action: `${marker} ${rule.name}`,
            detail: `Gatilho: ${trigger} · Grupo: ${nextGroupId} · Prioridade: ${nextPriority}`,
            timestamp: nowIso,
          },
        ],
      };

      notificationsAdded.push({
        id: `notif-pb-${nowMs}-${actionsTriggered}`,
        title: `Playbook acionado: ${nextTicket.code}`,
        message: `${rule.name} aplicado em "${nextTicket.title}" (${trigger}).`,
        severity: trigger === 'sla_breached' ? 'critical' : 'warning',
        module: 'tickets',
        entityId: nextTicket.id,
        createdAt: nowIso,
        read: false,
      });
    }

    return nextTicket;
  });

  // Avaliar gatilho de exceções expirando em <= 72h
  for (let i = 0; i < updatedRules.length; i += 1) {
    const rule = updatedRules[i];
    if (!rule.active || rule.triggerEvent !== 'exception_expiring') continue;
    const expiringSoon = state.governanceProcesses.filter((p) => {
      if (
        p.flowType !== 'policy_exception' ||
        p.status !== 'active' ||
        !p.exceptionData
      ) {
        return false;
      }
      const hoursLeft =
        (new Date(p.exceptionData.expiresAt).getTime() - nowMs) / 3600_000;
      return hoursLeft > 0 && hoursLeft <= 72;
    });

    for (const proc of expiringSoon) {
      const alreadyNotified = state.notifications.some(
        (n) => n.entityId === proc.id && n.title.includes('Exceção expirando')
      );
      if (alreadyNotified) continue;
      actionsTriggered += 1;
      rule.executionsCount += 1;
      rule.lastExecutedAt = nowIso;
      notificationsAdded.push({
        id: `notif-exp-${proc.id}-${nowMs}`,
        title: `Exceção expirando: ${proc.code}`,
        message: `${proc.title} vence em menos de 72h. Renove ou encerre os controles.`,
        severity: 'warning',
        module: 'governance',
        entityId: proc.id,
        createdAt: nowIso,
        read: false,
      });
    }
  }

  return {
    tickets: updatedTickets,
    automations: updatedRules,
    notificationsAdded,
    actionsTriggered,
  };
}
