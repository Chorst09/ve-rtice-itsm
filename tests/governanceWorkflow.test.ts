import { describe, expect, it } from 'vitest';
import { createInitialSeedState } from '../src/data/seedData';
import {
  buildApprovalsForFlow,
  createAuditEntry,
  sweepExpiredProcesses,
  validateApprovalVote,
  validateGovernanceTransition,
} from '../src/services/governanceWorkflow';

describe('Workflow GRC, Segregação de Funções (SoD) e Auditoria', () => {
  it('bloqueia autoaprovação pelo solicitante em risco Alto ou Crítico (SoD)', () => {
    const seed = createInitialSeedState();
    const adminActor = seed.users.find((u) => u.role === 'admin')!;
    const highRiskProc = {
      ...seed.governanceProcesses[0],
      requesterId: adminActor.id,
      riskLevel: 'high' as const,
      approvals: buildApprovalsForFlow('policy_exception', 'high'),
    };
    const adminApproval = highRiskProc.approvals.find(
      (a) => a.requiredRole === 'admin'
    )!;

    const result = validateApprovalVote(
      highRiskProc,
      adminApproval,
      adminActor,
      'approved',
      'Tentativa de autoaprovação'
    );
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Segregação de Funções');
  });

  it('bloqueia perfil Solicitante em alçadas e transições sensíveis', () => {
    const seed = createInitialSeedState();
    const requester = seed.users.find((u) => u.role === 'requester')!;
    const proc = seed.governanceProcesses[0];

    const voteRes = validateApprovalVote(
      proc,
      proc.approvals[0],
      requester,
      'approved',
      'Aprovando'
    );
    expect(voteRes.ok).toBe(false);

    const transRes = validateGovernanceTransition(
      proc,
      'active',
      requester,
      'Tentando ativar'
    );
    expect(transRes.ok).toBe(false);
  });

  it('gera hashes determinísticos encadeados na trilha append-only', () => {
    const seed = createInitialSeedState();
    const actor = seed.users[0];
    const e1 = createAuditEntry({
      processId: 'gov-1',
      processCode: 'EXC-2026-0001',
      flowType: 'policy_exception',
      actor,
      action: 'Criado',
      justification: 'Registro inicial',
      timestamp: '2026-10-01T10:00:00.000Z',
    });
    const e2 = createAuditEntry({
      processId: 'gov-1',
      processCode: 'EXC-2026-0001',
      flowType: 'policy_exception',
      actor,
      action: 'Aprovado',
      justification: 'Validado pelo comitê',
      previousLogHash: e1.integrityHash,
      timestamp: '2026-10-01T10:05:00.000Z',
    });
    expect(e1.integrityHash.startsWith('sha-chain:')).toBe(true);
    expect(e2.integrityHash).not.toBe(e1.integrityHash);
  });

  it('marca automaticamente exceções de política expiradas na varredura', () => {
    const seed = createInitialSeedState();
    const activeException = {
      ...seed.governanceProcesses[0],
      flowType: 'policy_exception' as const,
      status: 'active' as const,
      exceptionData: {
        ...seed.governanceProcesses[0].exceptionData!,
        expiresAt: '2020-01-01T00:00:00.000Z',
      },
    };
    const swept = sweepExpiredProcesses(
      [activeException],
      seed.governanceAuditLogs,
      new Date().toISOString()
    );
    expect(swept.addedLogs.length).toBeGreaterThan(0);
    expect(swept.processes[0].status).toBe('expired');
  });
});
