import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import type { ItsmWorkspaceState, UserProfile } from '../src/types/itsm.ts';

export const APP_SESSION_COOKIE = 'vertice_app_session';
const SESSION_SECRET =
  process.env['SESSION_SECRET'] || crypto.randomBytes(32).toString('hex');

export interface AppAuthSession {
  sessionId: string;
  userId: string;
  authMethod: 'session' | 'sso_microsoft' | 'portal_switch';
  issuedAt: string;
  expiresAt: number;
}

const sessionStore = new Map<string, AppAuthSession>();

function signToken(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sessionId)
    .digest('hex');
  return `${sessionId}.${sig}`;
}

function verifySignedToken(raw: string | undefined): string | null {
  if (!raw || !raw.includes('.')) return null;
  const [sid, sig] = raw.split('.');
  if (!sid || !sig) return null;
  const expected = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(sid)
    .digest('hex');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return sid;
}

export function createAppSession(
  userId: string,
  authMethod: AppAuthSession['authMethod'] = 'session'
): { cookieValue: string; session: AppAuthSession } {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const session: AppAuthSession = {
    sessionId,
    userId,
    authMethod,
    issuedAt: new Date().toISOString(),
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  sessionStore.set(sessionId, session);
  return {
    cookieValue: signToken(sessionId),
    session,
  };
}

export function resolveAppSession(req: Request): AppAuthSession | null {
  const cookieRaw = req.cookies?.[APP_SESSION_COOKIE] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerRaw =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;

  const sid = verifySignedToken(bearerRaw || cookieRaw);
  if (!sid) return null;
  const found = sessionStore.get(sid);
  if (!found) return null;
  if (found.expiresAt <= Date.now()) {
    sessionStore.delete(sid);
    return null;
  }
  return found;
}

export function destroyAppSession(req: Request): void {
  const cookieRaw = req.cookies?.[APP_SESSION_COOKIE] as string | undefined;
  const sid = verifySignedToken(cookieRaw);
  if (sid) sessionStore.delete(sid);
}

export function getAuthenticatedUser(
  req: Request,
  state: ItsmWorkspaceState
): { user: UserProfile; session: AppAuthSession | null } {
  const session = resolveAppSession(req);
  if (session) {
    const matched = state.users.find((u) => u.id === session.userId);
    if (matched) return { user: matched, session };
  }
  const fallback =
    state.users.find((u) => u.id === state.activeUserId) ?? state.users[0];
  return { user: fallback, session: null };
}

export function setAppSessionCookie(res: Response, cookieValue: string): void {
  res.cookie(APP_SESSION_COOKIE, cookieValue, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function assertRole(
  user: UserProfile,
  allowedRoles: Array<UserProfile['role']>
): { ok: true } | { ok: false; error: string } {
  if (!allowedRoles.includes(user.role)) {
    return {
      ok: false,
      error: `Acesso negado para o perfil "${user.role}". Requer nível: ${allowedRoles.join(' ou ')}.`,
    };
  }
  return { ok: true };
}
