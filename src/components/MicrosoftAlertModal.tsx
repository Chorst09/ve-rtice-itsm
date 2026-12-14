import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Mail,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import { useMicrosoftOAuth } from '../hooks/useMicrosoftOAuth';
import { sendMicrosoftAlert } from '../lib/microsoftMail';
import type { Ticket } from '../types/itsm';
import { TICKET_STATUS_LABELS, formatDateTimeBr } from '../utils/itil';

interface MicrosoftAlertModalProps {
  open: boolean;
  ticket: Ticket | null;
  defaultRecipient?: string;
  defaultEventLabel?: string;
  onClose: () => void;
  onSent?: (recipient: string) => void;
}

const EVENT_PRESETS = [
  'Alerta de Incidente Crítico',
  'Risco / Escalonamento de SLA',
  'Atualização de Atendimento',
  'Solicitação de Aprovação CAB',
  'Notificação de Resolução',
];

export function MicrosoftAlertModal({
  open,
  ticket,
  defaultRecipient,
  defaultEventLabel = 'Alerta de Chamado',
  onClose,
  onSent,
}: MicrosoftAlertModalProps) {
  const { state, recordEmailAlertLog } = useItsm();
  const { status, connecting, error: oauthError, connectWithPopup } =
    useMicrosoftOAuth();

  const requester = ticket
    ? state.users.find((u) => u.id === ticket.requesterId)
    : undefined;

  const [recipient, setRecipient] = useState('');
  const [eventLabel, setEventLabel] = useState(defaultEventLabel);
  const [message, setMessage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{
    recipient: string;
    sentAt: string;
  } | null>(null);

  useEffect(() => {
    if (!open || !ticket) return;
    setRecipient(
      defaultRecipient ||
        requester?.email ||
        status.userEmail ||
        ''
    );
    setEventLabel(defaultEventLabel);
    setMessage(
      `Prezado(a),\n\nInformamos atualização referente ao chamado ${ticket.code} (${ticket.title}).\nEstágio atual: ${TICKET_STATUS_LABELS[ticket.status]} · Prioridade: ${ticket.priority}.\nPrazo de resolução SLA: ${formatDateTimeBr(ticket.slaResolutionDueAt)}.\n\nResumo:\n${ticket.description}`
    );
    setConfirmed(false);
    setSendError(null);
    setSentResult(null);
  }, [
    open,
    ticket,
    defaultRecipient,
    defaultEventLabel,
    requester?.email,
    status.userEmail,
  ]);

  if (!open || !ticket) return null;

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmed || !status.connected) return;
    setSending(true);
    setSendError(null);

    try {
      const resp = await sendMicrosoftAlert({
        to: recipient.trim(),
        ticketCode: ticket.code,
        ticketTitle: ticket.title,
        priority: ticket.priority,
        eventLabel,
        message: message.trim(),
      });

      recordEmailAlertLog(
        {
          ticketCode: ticket.code,
          recipient: resp.recipient,
          provider: 'Microsoft 365',
          eventLabel,
          sentAt: resp.sentAt,
          status: 'sent',
          detail: 'Enviado via Microsoft Graph /me/sendMail',
        },
        ticket.id
      );

      setSentResult({ recipient: resp.recipient, sentAt: resp.sentAt });
      onSent?.(resp.recipient);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro ao disparar e-mail via Microsoft 365.';
      setSendError(msg);
      recordEmailAlertLog({
        ticketCode: ticket.code,
        recipient: recipient.trim() || 'Não informado',
        provider: 'Microsoft 365',
        eventLabel,
        sentAt: new Date().toISOString(),
        status: 'error',
        detail: msg,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Enviar alerta por e-mail sobre ${ticket.code}`}
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Mail className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                Enviar Alerta via Microsoft 365
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {ticket.code} · {ticket.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de alerta"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!status.connected ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1">
                  <div className="font-semibold">
                    Conta Microsoft 365 não conectada
                  </div>
                  <p className="text-slate-600 dark:text-slate-400">
                    {status.configured
                      ? 'Conecte sua conta Microsoft 365 / Outlook para autorizar o envio de alertas reais com sua identidade.'
                      : 'As credenciais Microsoft (MICROSOFT_CLIENT_ID e MICROSOFT_CLIENT_SECRET) ainda não foram configuradas no painel de Segredos do servidor.'}
                  </p>
                </div>
              </div>

              {oauthError && (
                <div className="text-xs text-red-700 dark:text-red-400">
                  {oauthError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  disabled={!status.configured || connecting}
                  onClick={() => void connectWithPopup()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {connecting ? 'Aguardando Microsoft...' : 'Conectar Microsoft 365'}
                </button>
              </div>
            </div>
          ) : sentResult ? (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-5 space-y-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div className="text-xs space-y-1">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                    Alerta enviado via Microsoft 365
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    Destinatário: <span className="font-medium">{sentResult.recipient}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Horário: {formatDateTimeBr(sentResult.sentAt)}
                  </div>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-slate-900 dark:bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Concluir
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleDispatch} className="space-y-4">
              <div className="flex items-center justify-between text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">
                  Remetente conectado
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {status.userName}
                  {status.userEmail ? ` · ${status.userEmail}` : ''}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    E-mail do Destinatário
                  </label>
                  <input
                    type="email"
                    required
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder="nome@empresa.com.br"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Tipo de Alerta
                  </label>
                  <select
                    value={eventLabel}
                    onChange={(e) => setEventLabel(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                  >
                    {EVENT_PRESETS.map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  <span>Conteúdo da Notificação</span>
                  <span className="font-mono">
                    Assunto: [Vértice ITSM · {ticket.priority}] {ticket.code}
                  </span>
                </div>
                <textarea
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/30 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-600"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  Confirmo o envio deste e-mail real pela minha conta Microsoft 365 para{' '}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {recipient.trim() || 'o destinatário informado'}
                  </span>
                  .
                </span>
              </label>

              {sendError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {sendError}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Disparo via Microsoft Graph
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!confirmed || sending || !recipient.trim() || !message.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sending ? 'Enviando...' : 'Confirmar e Enviar'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
