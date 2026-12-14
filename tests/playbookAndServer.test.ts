import { describe, expect, it } from 'vitest';
import { createInitialSeedState } from '../src/data/seedData';
import { evaluatePlaybookSweep } from '../src/services/playbookEngine';
import {
  ingestInboundEmailIntoState,
  ingestMonitoringAlertInState,
  processChatOpsCommandInState,
} from '../server/domainActions';

describe('Playbooks, Omnichannel Inbound, ChatOps & Telemetria ITOM', () => {
  it('executa varredura de playbook para chamados com SLA em risco sem duplicar execução', () => {
    const seed = createInitialSeedState();
    const now = Date.now();
    // Forçar um ticket aberto para entrar em at_risk
    const testState = {
      ...seed,
      tickets: seed.tickets.map((t, idx) =>
        idx === 0
          ? {
              ...t,
              status: 'in_progress' as const,
              resolvedAt: null,
              createdAt: new Date(now - 90 * 60_000).toISOString(),
              slaResolutionDueAt: new Date(now + 15 * 60_000).toISOString(),
            }
          : t
      ),
    };

    const firstSweep = evaluatePlaybookSweep(testState, now);
    expect(firstSweep.actionsTriggered).toBeGreaterThan(0);
    expect(firstSweep.notificationsAdded.length).toBeGreaterThan(0);

    // Segunda varredura imediata não deve reexecutar o mesmo playbook no mesmo chamado
    const secondSweep = evaluatePlaybookSweep(
      {
        ...testState,
        tickets: firstSweep.tickets,
        automations: firstSweep.automations,
        notifications: [...firstSweep.notificationsAdded, ...testState.notifications],
      },
      now
    );
    expect(secondSweep.actionsTriggered).toBe(0);
  });

  it('converte e-mail inbound em chamado vinculado ao cliente do remetente', () => {
    const seed = createInitialSeedState();
    const requester = seed.users.find((u) => u.role === 'requester')!;
    const res = ingestInboundEmailIntoState(seed, {
      fromEmail: requester.email,
      subject: 'Erro urgente no portal de faturamento',
      body: 'Usuários recebendo erro 500 ao emitir notas fiscais.',
    });

    expect(res.ticket.channel).toBe('E-mail');
    expect(res.ticket.clientId).toBe(requester.clientId);
    expect(res.nextState.tickets.length).toBe(seed.tickets.length + 1);
  });

  it('bloqueia /aprovar via ChatOps para perfil solicitante e permite /incidente', () => {
    const seed = createInitialSeedState();
    const requester = seed.users.find((u) => u.role === 'requester')!;
    const changeCode = seed.changes[0].code;

    const denied = processChatOpsCommandInState(seed, requester, {
      provider: 'Microsoft Teams',
      command: `/aprovar ${changeCode} Aprovado`,
    });
    expect(denied.ok).toBe(false);

    const created = processChatOpsCommandInState(seed, requester, {
      provider: 'Slack',
      command: '/incidente Sem acesso à VPN corporativa',
    });
    expect(created.ok).toBe(true);
    expect(created.nextState?.tickets.length).toBe(seed.tickets.length + 1);
  });

  it('ingere telemetria crítica ITOM, atualiza ativo CMDB e abre incidente P1/P2', () => {
    const seed = createInitialSeedState();
    const targetAsset = seed.assets[0];
    const res = ingestMonitoringAlertInState(seed, {
      source: 'Prometheus',
      assetIdOrTag: targetAsset.tag,
      metricName: 'CPU Saturation',
      metricValue: '99%',
      severity: 'critical',
      message: 'Saturação sustentada acima de 95%',
      cpuPct: 99,
      tempC: 72,
      autoCreateIncident: true,
    });

    expect(res.ok).toBe(true);
    const updatedAsset = res.nextState!.assets.find(
      (a) => a.id === targetAsset.id
    )!;
    expect(updatedAsset.status).toBe('incident');
    expect(updatedAsset.cpuPct).toBe(99);
    expect(res.createdTicket).toBeDefined();
  });
});
