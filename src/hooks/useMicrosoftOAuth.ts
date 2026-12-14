import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchMicrosoftAuthUrl,
  fetchMicrosoftStatus,
  isTrustedOAuthOrigin,
  logoutMicrosoft,
  type MicrosoftAuthStatus,
} from '../lib/microsoftMail';

const INITIAL_STATUS: MicrosoftAuthStatus = {
  connected: false,
  configured: false,
  userEmail: null,
  userName: null,
};

export function useMicrosoftOAuth() {
  const [status, setStatus] = useState<MicrosoftAuthStatus>(INITIAL_STATUS);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const messageHandlerRef = useRef<((ev: MessageEvent) => void) | null>(null);

  const cleanupPopupListeners = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (messageHandlerRef.current) {
      window.removeEventListener('message', messageHandlerRef.current);
      messageHandlerRef.current = null;
    }
    popupRef.current = null;
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await fetchMicrosoftStatus();
      setStatus(next);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao verificar conexão Microsoft 365.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    return () => cleanupPopupListeners();
  }, [refreshStatus, cleanupPopupListeners]);

  const connectWithPopup = useCallback(async () => {
    setError(null);
    cleanupPopupListeners();

    const popup = window.open(
      'about:blank',
      'vertice_ms_oauth',
      'width=540,height=680,popup=yes'
    );
    if (!popup) {
      setError(
        'O navegador bloqueou a janela de autenticação. Permita popups para este endereço e tente novamente.'
      );
      return;
    }

    popupRef.current = popup;
    setConnecting(true);

    const onMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (popupRef.current && event.source !== popupRef.current) return;

      const data = event.data as
        | { type?: string; error?: string }
        | null
        | undefined;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'OAUTH_AUTH_SUCCESS') {
        cleanupPopupListeners();
        try {
          popup.close();
        } catch {
          // ignore
        }
        setConnecting(false);
        void refreshStatus();
      } else if (data.type === 'OAUTH_AUTH_ERROR') {
        cleanupPopupListeners();
        try {
          popup.close();
        } catch {
          // ignore
        }
        setConnecting(false);
        setError(data.error || 'Falha na autenticação com a Microsoft.');
      }
    };

    messageHandlerRef.current = onMessage;
    window.addEventListener('message', onMessage);

    pollTimerRef.current = window.setInterval(() => {
      if (!popupRef.current || popupRef.current.closed) {
        cleanupPopupListeners();
        setConnecting(false);
        void refreshStatus();
      }
    }, 450);

    try {
      const authUrl = await fetchMicrosoftAuthUrl();
      if (popup.closed) {
        cleanupPopupListeners();
        setConnecting(false);
        return;
      }
      popup.location.href = authUrl;
    } catch (err) {
      cleanupPopupListeners();
      try {
        popup.close();
      } catch {
        // ignore
      }
      setConnecting(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível iniciar o fluxo Microsoft 365.'
      );
    }
  }, [cleanupPopupListeners, refreshStatus]);

  const disconnect = useCallback(async () => {
    setError(null);
    try {
      await logoutMicrosoft();
      await refreshStatus();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Falha ao encerrar sessão Microsoft.'
      );
    }
  }, [refreshStatus]);

  return {
    status,
    loading,
    connecting,
    error,
    setError,
    refreshStatus,
    connectWithPopup,
    disconnect,
  };
}
