export interface MicrosoftAuthStatus {
  connected: boolean;
  configured: boolean;
  userEmail: string | null;
  userName: string | null;
}

export interface SendMicrosoftAlertPayload {
  to: string;
  ticketCode: string;
  ticketTitle: string;
  priority: string;
  eventLabel: string;
  message: string;
}

export interface SendMicrosoftAlertResponse {
  ok: boolean;
  sentAt: string;
  recipient: string;
  provider: string;
}

export function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

async function parseErrorMessage(
  resp: Response,
  fallback: string
): Promise<string> {
  try {
    const data = (await resp.json()) as { error?: string };
    if (data?.error) return data.error;
  } catch {
    // ignore non-json responses
  }
  return fallback;
}

export async function fetchMicrosoftStatus(): Promise<MicrosoftAuthStatus> {
  const resp = await fetch('/api/microsoft/auth/status', {
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(
      await parseErrorMessage(
        resp,
        'Não foi possível consultar o status da conexão Microsoft.'
      )
    );
  }
  return (await resp.json()) as MicrosoftAuthStatus;
}

export async function fetchMicrosoftAuthUrl(): Promise<string> {
  const resp = await fetch('/api/microsoft/auth/url', {
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(
      await parseErrorMessage(
        resp,
        'Credenciais Microsoft 365 não configuradas no servidor.'
      )
    );
  }
  const data = (await resp.json()) as { url?: string };
  if (!data.url) {
    throw new Error('URL de autorização Microsoft inválida.');
  }
  return data.url;
}

export async function logoutMicrosoft(): Promise<void> {
  const resp = await fetch('/api/microsoft/auth/logout', {
    method: 'POST',
    credentials: 'include',
  });
  if (!resp.ok) {
    throw new Error(
      await parseErrorMessage(resp, 'Falha ao desconectar conta Microsoft.')
    );
  }
}

export async function sendMicrosoftAlert(
  payload: SendMicrosoftAlertPayload
): Promise<SendMicrosoftAlertResponse> {
  const resp = await fetch('/api/microsoft/send-alert', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(
      await parseErrorMessage(
        resp,
        'Não foi possível enviar o alerta pelo Microsoft 365.'
      )
    );
  }
  return (await resp.json()) as SendMicrosoftAlertResponse;
}
