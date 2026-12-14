import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  isGeminiConfigured,
  runTicketAutoTriage,
  runTicketCopilot,
} from './server/aiCopilot.ts';
import {
  assertRole,
  createAppSession,
  destroyAppSession,
  getAuthenticatedUser,
  setAppSessionCookie,
} from './server/authRbac.ts';
import {
  applyServerGovernanceTransition,
  applyServerGovernanceVote,
  ingestInboundEmailIntoState,
  ingestMonitoringAlertInState,
  processChatOpsCommandInState,
} from './server/domainActions.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionEntry,
  escapeHtml,
  getRedirectUri,
  getSessionEntry,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionEntry,
} from './server/oauthHelpers.ts';
import {
  getAttachmentFromDisk,
  getWorkspaceRevision,
  loadWorkspaceState,
  readAuditTrailVerification,
  saveAttachmentToDisk,
  saveWorkspaceState,
} from './server/persistence.ts';
import { RealtimeHub } from './server/realtime.ts';
import { createInitialSeedState } from './src/data/seedData.ts';
import type { GovernanceStatus, ItsmWorkspaceState, MonitoringEvent } from './src/types/itsm.ts';

const MS_SCOPES = 'openid profile email User.Read Mail.Send';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getTenantId(): string {
  const raw = (process.env['MICROSOFT_TENANT_ID'] || 'common').trim();
  return /^[a-zA-Z0-9._-]+$/.test(raw) ? raw : 'common';
}

function isAuthorizedBrowserOrWebhook(req: express.Request): boolean {
  if (isAllowedRequestOrigin(req.headers.origin)) return true;
  const configuredSecret = process.env['VERTICE_WEBHOOK_SECRET']?.trim();
  const incomingKey = req.headers['x-vertice-webhook-key'];
  if (
    configuredSecret &&
    typeof incomingKey === 'string' &&
    incomingKey === configuredSecret
  ) {
    return true;
  }
  return !req.headers.origin;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

let realtimeHub: RealtimeHub | null = null;

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

// ============================================================================
// MICROSOFT ENTRA ID / OUTLOOK OAUTH 2.0 PKCE
// ============================================================================
app.get('/api/microsoft/auth/url', (_req, res) => {
  const clientId = process.env['MICROSOFT_CLIENT_ID'];
  if (!clientId) {
    res.status(500).json({
      error: 'MICROSOFT_CLIENT_ID não está configurado em Settings > Secrets.',
    });
    return;
  }

  const tenant = getTenantId();
  const { state, nonce, codeChallenge } = createOAuthState();

  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    response_mode: 'query',
    scope: MS_SCOPES,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });

  const authorizeUrl = `https://login.microsoftonline.com/${encodeURIComponent(
    tenant
  )}/oauth2/v2.0/authorize?${params.toString()}`;

  res.json({ url: authorizeUrl });
});

app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error =
    typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code =
    typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state =
    typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  const stateResult = consumeOAuthState(state, stateNonce);
  if (error || !code || !stateResult.valid) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Estado OAuth inválido'));
    return;
  }

  const clientId = process.env['MICROSOFT_CLIENT_ID'] || '';
  const clientSecret = process.env['MICROSOFT_CLIENT_SECRET'] || '';
  if (!clientId || !clientSecret) {
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml(
          false,
          'Credenciais Microsoft não configuradas no servidor.'
        )
      );
    return;
  }

  try {
    const tenant = getTenantId();
    const tokenEndpoint = `https://login.microsoftonline.com/${encodeURIComponent(
      tenant
    )}/oauth2/v2.0/token`;

    const tokenResp = await fetch(tokenEndpoint, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
        code_verifier: stateResult.codeVerifier,
        scope: MS_SCOPES,
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(
        tokenData.error_description || tokenData.error || 'Token exchange failed'
      );
    }

    let userEmail = '';
    let userName = 'Conta Microsoft 365';
    try {
      const meResp = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      if (meResp.ok) {
        const me = (await meResp.json()) as {
          displayName?: string;
          mail?: string;
          userPrincipalName?: string;
        };
        userName = me.displayName || userName;
        userEmail = me.mail || me.userPrincipalName || '';
      }
    } catch {
      // Segue mesmo se leitura de perfil falhar
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionEntry(sessionId, {
      accessToken: tokenData.access_token,
      userEmail,
      userName,
    });

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    // Sincronizar usuário SSO na sessão da plataforma caso o e-mail exista no diretório
    if (userEmail) {
      const ws = loadWorkspaceState();
      const matched = ws.users.find(
        (u) => u.email.toLowerCase() === userEmail.toLowerCase()
      );
      if (matched) {
        const { cookieValue } = createAppSession(matched.id, 'sso_microsoft');
        setAppSessionCookie(res, cookieValue);
      }
    }

    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Microsoft OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(
        renderOAuthCallbackHtml(false, 'Erro na troca de token com a Microsoft')
      );
  }
});

app.get('/api/microsoft/auth/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSessionEntry(sid);
  const configured = Boolean(
    process.env['MICROSOFT_CLIENT_ID'] && process.env['MICROSOFT_CLIENT_SECRET']
  );
  res.json({
    connected: Boolean(session),
    configured,
    userEmail: session?.userEmail || null,
    userName: session?.userName || null,
  });
});

app.post('/api/microsoft/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionEntry(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.post('/api/microsoft/send-alert', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }

  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getSessionEntry(sid);
  if (!session) {
    res.status(401).json({
      error:
        'Sessão Microsoft não conectada ou expirada. Conecte sua conta Microsoft 365.',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const to = typeof body['to'] === 'string' ? body['to'].trim() : '';
  const ticketCode =
    typeof body['ticketCode'] === 'string'
      ? body['ticketCode'].trim().slice(0, 40)
      : 'CHAMADO';
  const ticketTitle =
    typeof body['ticketTitle'] === 'string'
      ? body['ticketTitle'].trim().slice(0, 200)
      : 'Alerta de Serviço de TI';
  const priority =
    typeof body['priority'] === 'string'
      ? body['priority'].trim().slice(0, 20)
      : 'P2';
  const eventLabel =
    typeof body['eventLabel'] === 'string'
      ? body['eventLabel'].trim().slice(0, 80)
      : 'Notificação de Chamado';
  const message =
    typeof body['message'] === 'string'
      ? body['message'].trim().slice(0, 4000)
      : '';

  if (!to || to.length > 254 || !EMAIL_REGEX.test(to)) {
    res.status(400).json({ error: 'Informe um e-mail de destinatário válido.' });
    return;
  }
  if (!message) {
    res.status(400).json({ error: 'O conteúdo do alerta não pode ficar vazio.' });
    return;
  }

  const subject = `[Vértice ITSM · ${priority}] ${ticketCode} — ${ticketTitle}`;
  const htmlContent = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; max-width: 600px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
      <div style="background: #10243e; color: #ffffff; padding: 16px 20px;">
        <div style="font-size: 12px; color: #7dd3fc; font-weight: 600;">Vértice ITSM · ${escapeHtml(eventLabel)}</div>
        <div style="font-size: 16px; font-weight: 700; margin-top: 4px;">${escapeHtml(ticketCode)} — ${escapeHtml(ticketTitle)}</div>
      </div>
      <div style="padding: 20px; font-size: 14px; line-height: 1.6;">
        <p style="margin: 0 0 12px 0;"><strong>Prioridade:</strong> ${escapeHtml(priority)}</p>
        <p style="margin: 0 0 16px 0; white-space: pre-line;">${escapeHtml(message)}</p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
        <p style="margin: 0; font-size: 12px; color: #64748b;">
          Alerta disparado via Microsoft 365 por ${escapeHtml(session.userName)}${session.userEmail ? ` (${escapeHtml(session.userEmail)})` : ''}.
        </p>
      </div>
    </div>
  `;

  try {
    const graphResp = await fetch(
      'https://graph.microsoft.com/v1.0/me/sendMail',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            subject,
            body: { contentType: 'HTML', content: htmlContent },
            toRecipients: [{ emailAddress: { address: to } }],
          },
          saveToSentItems: true,
        }),
      }
    );

    if (graphResp.status === 401) {
      deleteSessionEntry(sid);
      res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
      res.status(401).json({
        error: 'Token Microsoft expirado. Reconecte sua conta para enviar.',
      });
      return;
    }

    if (!graphResp.ok) {
      const errText = await graphResp.text();
      throw new Error(`Microsoft Graph ${graphResp.status}: ${errText}`);
    }

    res.json({
      ok: true,
      sentAt: new Date().toISOString(),
      recipient: to,
      provider: 'Microsoft 365 / Outlook',
    });
  } catch (err) {
    console.error('Erro ao enviar alerta via Microsoft Graph:', err);
    res.status(500).json({
      error:
        'Não foi possível enviar o e-mail pelo Microsoft Graph. Verifique as permissões Mail.Send.',
    });
  }
});

// ============================================================================
// PILAR 1: SESSÃO CORPORATIVA, RBAC E PERSISTÊNCIA REAL DE WORKSPACE
// ============================================================================
app.get('/api/auth/session', (req, res) => {
  const ws = loadWorkspaceState();
  const { user, session } = getAuthenticatedUser(req, ws);
  if (!session) {
    const { cookieValue } = createAppSession(user.id, 'session');
    setAppSessionCookie(res, cookieValue);
  }
  res.json({
    authenticated: true,
    authMethod: session?.authMethod ?? 'session',
    user,
    geminiConfigured: isGeminiConfigured(),
    connectedSockets: realtimeHub?.getConnectedClientsCount() ?? 1,
  });
});

app.post('/api/auth/switch-user', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const ws = loadWorkspaceState();
  const userId = String((req.body as { userId?: string })?.userId || '').trim();
  const target = ws.users.find((u) => u.id === userId);
  if (!target) {
    res.status(404).json({ error: 'Perfil de usuário não encontrado.' });
    return;
  }
  const { cookieValue, session } = createAppSession(target.id, 'portal_switch');
  setAppSessionCookie(res, cookieValue);

  const nextState: ItsmWorkspaceState = { ...ws, activeUserId: target.id };
  const revision = saveWorkspaceState(nextState);
  realtimeHub?.broadcastPresence();

  res.json({
    ok: true,
    user: target,
    authMethod: session.authMethod,
    revision,
  });
});

app.post('/api/auth/login', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const ws = loadWorkspaceState();
  const email = String((req.body as { email?: string })?.email || '')
    .trim()
    .toLowerCase();
  const target = ws.users.find((u) => u.email.toLowerCase() === email);
  if (!target) {
    res
      .status(401)
      .json({ error: 'E-mail corporativo não localizado no diretório ativo.' });
    return;
  }
  const { cookieValue } = createAppSession(target.id, 'session');
  setAppSessionCookie(res, cookieValue);
  const nextState: ItsmWorkspaceState = { ...ws, activeUserId: target.id };
  saveWorkspaceState(nextState);
  res.json({ ok: true, user: target });
});

app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  destroyAppSession(req);
  res.clearCookie('vertice_app_session', BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

app.get('/api/workspace', (_req, res) => {
  const state = loadWorkspaceState();
  res.json({
    state,
    revision: getWorkspaceRevision(),
    presenceByTicket: realtimeHub?.getPresenceSnapshot() ?? {},
    geminiConfigured: isGeminiConfigured(),
  });
});

app.put('/api/workspace', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }

  const currentState = loadWorkspaceState();
  const { user } = getAuthenticatedUser(req, currentState);
  const body = req.body as { state?: ItsmWorkspaceState; summary?: string; clientTabId?: string };

  if (!body?.state || !Array.isArray(body.state.tickets) || !Array.isArray(body.state.users)) {
    res.status(400).json({ error: 'Payload de workspace inválido.' });
    return;
  }

  // RBAC no servidor: Solicitantes só podem alterar seus próprios chamados/CSAT/posts, nunca configs administrativas ou CMDB
  if (user.role === 'requester') {
    const incoming = body.state;
    const sanitizedState: ItsmWorkspaceState = {
      ...currentState,
      activeUserId: incoming.activeUserId,
      activeClientFilter: incoming.activeClientFilter,
      tickets: incoming.tickets,
      notifications: incoming.notifications,
      feedPosts: incoming.feedPosts,
    };
    const revision = saveWorkspaceState(sanitizedState);
    realtimeHub?.broadcast({
      type: 'workspace:updated',
      revision,
      updatedByUserId: user.id,
      clientTabId: body.clientTabId || null,
      summary: body.summary || 'Atualização do Portal do Solicitante',
    });
    res.json({ ok: true, revision, rbacScoped: true });
    return;
  }

  const revision = saveWorkspaceState(body.state);
  realtimeHub?.broadcast({
    type: 'workspace:updated',
    revision,
    updatedByUserId: user.id,
    clientTabId: body.clientTabId || null,
    summary: body.summary || 'Workspace atualizado',
  });
  res.json({ ok: true, revision });
});

app.post('/api/workspace/reset', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const currentState = loadWorkspaceState();
  const { user } = getAuthenticatedUser(req, currentState);
  const roleCheck = assertRole(user, ['admin']);
  if (!roleCheck.ok) {
    res.status(403).json({ error: roleCheck.error });
    return;
  }

  const fresh = createInitialSeedState();
  const revision = saveWorkspaceState(fresh);
  realtimeHub?.broadcast({
    type: 'workspace:updated',
    revision,
    updatedByUserId: user.id,
    summary: 'Base restaurada para dados iniciais',
  });
  res.json({ ok: true, state: fresh, revision });
});

// Upload & download real de evidências em disco com SHA-256
app.post('/api/attachments', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  try {
    const body = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Content?: string;
    };
    if (!body.base64Content) {
      res.status(400).json({ error: 'Conteúdo do arquivo ausente.' });
      return;
    }
    const meta = saveAttachmentToDisk({
      fileName: body.fileName || 'evidencia.bin',
      mimeType: body.mimeType || 'application/octet-stream',
      base64Content: body.base64Content,
    });
    res.status(201).json({
      ok: true,
      attachment: meta,
      downloadUrl: `/api/attachments/${encodeURIComponent(meta.id)}`,
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Falha ao salvar anexo no servidor.',
    });
  }
});

app.get('/api/attachments/:id', (req, res) => {
  const found = getAttachmentFromDisk(req.params.id);
  if (!found) {
    res.status(404).json({ error: 'Anexo não encontrado no armazenamento.' });
    return;
  }
  res.setHeader('Content-Type', found.meta.mimeType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${found.meta.fileName}"`
  );
  res.sendFile(found.filePath);
});

app.get('/api/audit/verify', (_req, res) => {
  const report = readAuditTrailVerification();
  res.json(report);
});

// Endpoints dedicados de Governança com RBAC e SoD no servidor
app.post('/api/governance/:id/vote', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const state = loadWorkspaceState();
  const { user } = getAuthenticatedUser(req, state);
  const body = req.body as {
    approvalId?: string;
    decision?: 'approved' | 'rejected';
    justification?: string;
  };
  if (!body.approvalId || !body.decision) {
    res.status(400).json({ error: 'Informe approvalId e decision.' });
    return;
  }
  const result = applyServerGovernanceVote(
    state,
    user,
    req.params.id,
    body.approvalId,
    body.decision,
    body.justification || ''
  );
  if (!result.ok || !result.nextState) {
    res.status(403).json({ error: result.error });
    return;
  }
  const revision = saveWorkspaceState(result.nextState);
  realtimeHub?.broadcast({
    type: 'workspace:updated',
    revision,
    updatedByUserId: user.id,
    summary: `Alçada votada em processo de governança`,
  });
  res.json({ ok: true, state: result.nextState, revision });
});

app.post('/api/governance/:id/transition', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const state = loadWorkspaceState();
  const { user } = getAuthenticatedUser(req, state);
  const body = req.body as {
    nextStatus?: GovernanceStatus;
    justification?: string;
    evidenceIds?: string[];
  };
  if (!body.nextStatus) {
    res.status(400).json({ error: 'Informe nextStatus.' });
    return;
  }
  const result = applyServerGovernanceTransition(
    state,
    user,
    req.params.id,
    body.nextStatus,
    body.justification || '',
    body.evidenceIds || []
  );
  if (!result.ok || !result.nextState) {
    res.status(403).json({ error: result.error });
    return;
  }
  const revision = saveWorkspaceState(result.nextState);
  realtimeHub?.broadcast({
    type: 'workspace:updated',
    revision,
    updatedByUserId: user.id,
    summary: `Transição de governança aplicada`,
  });
  res.json({ ok: true, state: result.nextState, revision });
});

// ============================================================================
// PILAR 2 & 4: OMNICHANNEL (INBOUND E-MAIL / CHATOPS) & MONITORAÇÃO ITOM
// ============================================================================
app.post('/api/inbound/email', (req, res) => {
  if (!isAuthorizedBrowserOrWebhook(req)) {
    res.status(403).json({ error: 'Origem ou chave webhook não autorizada.' });
    return;
  }
  const body = req.body as {
    fromEmail?: string;
    subject?: string;
    body?: string;
    messageId?: string;
  };
  if (!body.fromEmail || !body.subject) {
    res.status(400).json({ error: 'Informe fromEmail e subject.' });
    return;
  }
  const state = loadWorkspaceState();
  const { nextState, ticket, notification } = ingestInboundEmailIntoState(state, {
    fromEmail: body.fromEmail,
    subject: body.subject,
    body: body.body || body.subject,
    messageId: body.messageId,
  });
  const revision = saveWorkspaceState(nextState);
  realtimeHub?.broadcast({
    type: 'workspace:updated',
    revision,
    notification,
    summary: `E-mail convertido em ${ticket.code}`,
  });
  res.status(201).json({ ok: true, ticket, notification, state: nextState, revision });
});

app.post('/api/chatops/webhook', (req, res) => {
  if (!isAuthorizedBrowserOrWebhook(req)) {
    res.status(403).json({ error: 'Origem ou chave webhook não autorizada.' });
    return;
  }
  const state = loadWorkspaceState();
  const { user } = getAuthenticatedUser(req, state);
  const body = req.body as {
    provider?: 'Microsoft Teams' | 'Slack' | 'WhatsApp Business';
    channelName?: string;
    command?: string;
    actorId?: string;
  };
  const actor =
    (body.actorId ? state.users.find((u) => u.id === body.actorId) : null) ??
    user;
  if (!body.command) {
    res.status(400).json({ error: 'Comando ChatOps vazio.' });
    return;
  }
  const result = processChatOpsCommandInState(state, actor, {
    provider: body.provider || 'Microsoft Teams',
    channelName: body.channelName,
    command: body.command,
  });
  if (!result.ok || !result.nextState) {
    res.status(400).json({ error: result.message });
    return;
  }
  const revision = saveWorkspaceState(result.nextState);
  realtimeHub?.broadcast({
    type: 'workspace:updated',
    revision,
    notification: result.notification,
    summary: result.message,
  });
  res.json({
    ok: true,
    message: result.message,
    notification: result.notification,
    state: result.nextState,
    revision,
  });
});

app.post('/api/monitoring/ingest', (req, res) => {
  if (!isAuthorizedBrowserOrWebhook(req)) {
    res.status(403).json({ error: 'Origem ou chave webhook não autorizada.' });
    return;
  }
  const state = loadWorkspaceState();
  const body = req.body as {
    source?: MonitoringEvent['source'];
    assetIdOrTag?: string;
    metricName?: string;
    metricValue?: string;
    severity?: MonitoringEvent['severity'];
    message?: string;
    cpuPct?: number;
    tempC?: number;
    autoCreateIncident?: boolean;
  };
  if (!body.assetIdOrTag || !body.metricName) {
    res.status(400).json({ error: 'Informe assetIdOrTag e metricName.' });
    return;
  }
  const result = ingestMonitoringAlertInState(state, {
    source: body.source || 'Prometheus',
    assetIdOrTag: body.assetIdOrTag,
    metricName: body.metricName,
    metricValue: body.metricValue || '95%',
    severity: body.severity || 'critical',
    message:
      body.message ||
      `Limite operacional ultrapassado em ${body.assetIdOrTag}.`,
    cpuPct: body.cpuPct,
    tempC: body.tempC,
    autoCreateIncident: body.autoCreateIncident,
  });
  if (!result.ok || !result.nextState) {
    res.status(404).json({ error: result.error });
    return;
  }
  const revision = saveWorkspaceState(result.nextState);
  realtimeHub?.broadcast({
    type: 'workspace:updated',
    revision,
    notification: result.notification,
    telemetryEvent: result.event,
    summary: `Telemetria ${result.event?.source} em ${result.event?.assetTag}`,
  });
  res.status(201).json({
    ok: true,
    event: result.event,
    createdTicket: result.createdTicket,
    notification: result.notification,
    state: result.nextState,
    revision,
  });
});

// ============================================================================
// PILAR 3: AIOPS COPILOT (@google/genai NO SERVIDOR)
// ============================================================================
app.post('/api/ai/triage', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const body = req.body as {
    title?: string;
    description?: string;
    clientId?: string;
    mode?: 'auto' | 'gemini' | 'deterministic';
  };
  if (!body.title || body.title.trim().length < 4) {
    res.status(400).json({ error: 'Informe um título com pelo menos 4 caracteres para triagem.' });
    return;
  }
  if (body.mode === 'gemini' && !isGeminiConfigured()) {
    res.status(400).json({
      error:
        'GEMINI_API_KEY não configurada em Settings > Secrets. Use o modo Determinístico ITIL ou configure a chave Gemini.',
    });
    return;
  }
  try {
    const state = loadWorkspaceState();
    const suggestion = await runTicketAutoTriage({
      title: body.title,
      description: body.description || '',
      clientId: body.clientId,
      state,
      preferDeterministic: body.mode === 'deterministic',
    });
    res.json({ ok: true, suggestion });
  } catch (err) {
    console.error('Erro no endpoint /api/ai/triage:', err);
    res.status(502).json({
      error:
        err instanceof Error
          ? `Falha ao consultar Gemini API: ${err.message}`
          : 'Erro ao executar triagem Gemini.',
    });
  }
});

app.post('/api/ai/ticket-copilot', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Origem não autorizada' });
    return;
  }
  const body = req.body as {
    ticketId?: string;
    mode?: 'auto' | 'gemini' | 'deterministic';
  };
  const state = loadWorkspaceState();
  const ticket = state.tickets.find((t) => t.id === body.ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Chamado não encontrado para análise.' });
    return;
  }
  if (body.mode === 'gemini' && !isGeminiConfigured()) {
    res.status(400).json({
      error:
        'GEMINI_API_KEY não configurada em Settings > Secrets. Use o modo Determinístico ITIL ou configure a chave Gemini.',
    });
    return;
  }
  try {
    const analysis = await runTicketCopilot({
      ticket,
      state,
      preferDeterministic: body.mode === 'deterministic',
    });
    res.json({ ok: true, analysis });
  } catch (err) {
    console.error('Erro no endpoint /api/ai/ticket-copilot:', err);
    res.status(502).json({
      error:
        err instanceof Error
          ? `Falha ao consultar Gemini API: ${err.message}`
          : 'Erro ao executar Copiloto Gemini.',
    });
  }
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const httpServer = http.createServer(app);
  realtimeHub = new RealtimeHub(httpServer);

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Vértice ITSM server + WS listening on http://0.0.0.0:${port}`);
  });
}

startServer();
