import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Inbox,
  LogOut,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import { useMicrosoftOAuth } from '../hooks/useMicrosoftOAuth';
import { formatDateTimeBr } from '../utils/itil';
import { MicrosoftAlertModal } from './MicrosoftAlertModal';

export function EmailAlertsSection() {
  const {
    state,
    updateEmailAlertRule,
    triggerInboundEmailWebhook,
    triggerChatOpsCommand,
    toggleChatOpsConnector,
  } = useItsm();
  const {
    status,
    loading,
    connecting,
    error,
    refreshStatus,
    connectWithPopup,
    disconnect,
  } = useMicrosoftOAuth();

  const [copiedUri, setCopiedUri] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState<string>(
    state.tickets[0]?.id ?? ''
  );
  const [customRecipient, setCustomRecipient] = useState<string>('');
  const [modalOpen, setModalOpen] = useState(false);

  // Gateway Omnichannel Inbound Email + ChatOps
  const [inboundFrom, setInboundFrom] = useState('juliana.costa@vidaplus.com.br');
  const [inboundSubject, setInboundSubject] = useState('Erro ao emitir guia TISS no PEP');
  const [inboundBody, setInboundBody] = useState(
    'Pacientes da recepção central estão recebendo timeout HTTP 504 ao validar guias.'
  );
  const [inboundResult, setInboundResult] = useState<string | null>(null);

  const [chatProvider, setChatProvider] = useState<
    'Microsoft Teams' | 'Slack' | 'WhatsApp Business'
  >('Microsoft Teams');
  const [chatCommand, setChatCommand] = useState(
    '/incidente Latência elevada no gateway PIX da Matriz'
  );
  const [chatResult, setChatResult] = useState<string | null>(null);

  const callbackUri =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : '/auth/callback';

  useEffect(() => {
    if (!customRecipient && status.userEmail) {
      setCustomRecipient(status.userEmail);
    }
  }, [status.userEmail, customRecipient]);

  const selectedTicket =
    state.tickets.find((t) => t.id === selectedTicketId) ??
    state.tickets[0] ??
    null;

  const handleCopyUri = async () => {
    try {
      await navigator.clipboard.writeText(callbackUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="space-y-6">
      {/* Grid Superior: Microsoft 365 + Google Gmail Desativado / Disparo Manual */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Card Microsoft 365 */}
        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="h-1 bg-sky-600" />
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-sky-50 dark:bg-sky-950/40 flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Microsoft 365 / Outlook (Microsoft Graph)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Autenticação OAuth 2.0 com PKCE para envio real de alertas de chamados e SLA
                  </p>
                </div>
              </div>

              <div className="text-xs font-medium whitespace-nowrap">
                {loading ? (
                  <span className="text-slate-400">Verificando...</span>
                ) : status.connected ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Conectada
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    Desconectada
                  </span>
                )}
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {status.connected ? (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {status.userName || 'Conta Microsoft 365'}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {status.userEmail || 'Sessão ativa com permissão Mail.Send'}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void refreshStatus()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Atualizar
                  </button>
                  <button
                    type="button"
                    onClick={() => void disconnect()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Desconectar
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {status.configured
                        ? 'Pronto para conectar sua conta corporativa'
                        : 'Configure as credenciais do aplicativo no Microsoft Entra ID'}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {status.configured
                        ? 'Clique em Conectar Microsoft 365 para autenticar com as permissões delegadas User.Read e Mail.Send.'
                        : 'Adicione MICROSOFT_CLIENT_ID e MICROSOFT_CLIENT_SECRET em Settings > Secrets para habilitar o login Microsoft.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!status.configured || connecting}
                    onClick={() => void connectWithPopup()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {connecting
                      ? 'Autenticando...'
                      : 'Conectar Microsoft 365'}
                  </button>
                </div>
              </div>
            )}

            {/* Dados técnicos de callback para registro no Microsoft Entra ID */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  URI de Redirecionamento (Callback OAuth 2.0)
                </span>
                <span className="text-[11px] text-slate-400">
                  Escopos: User.Read · Mail.Send
                </span>
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-[11px] font-mono text-slate-700 dark:text-slate-300">
                  {callbackUri}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyUri()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedUri ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar URL
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Coluna Direita: Provedor Google Gmail + Disparo Manual */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Google Workspace / Gmail
              </h2>
              <span className="text-xs font-medium text-slate-400">
                Desativado
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              A integração com o Google Gmail não foi habilitada conforme sua escolha no fluxo de configuração. Os disparos de alertas deste ambiente utilizam exclusivamente a conexão Microsoft 365 / Outlook.
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4 text-sky-600" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Disparo Manual de Alerta
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Selecione um chamado para revisar e confirmar o envio
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Chamado de Referência
                </label>
                <select
                  value={selectedTicket?.id ?? ''}
                  onChange={(e) => setSelectedTicketId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                >
                  {state.tickets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} ({t.priority}) — {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Destinatário do Alerta
                </label>
                <input
                  type="email"
                  value={customRecipient}
                  onChange={(e) => setCustomRecipient(e.target.value)}
                  placeholder="ex: plantao@suaempresa.com.br"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Exige confirmação antes de enviar
                </span>
                <button
                  type="button"
                  disabled={!selectedTicket}
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-sky-700 disabled:opacity-40 whitespace-nowrap"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Revisar e Enviar
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Regras de Gatilho de Alerta */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-sky-600" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gatilhos de Alerta por Evento ITIL
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Defina os destinatários padrão e ative ou pause notificações para cada evento operacional
              </p>
            </div>
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {state.emailAlertRules.map((rule) => (
            <div
              key={rule.id}
              className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="min-w-0 max-w-xl">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {rule.label}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {rule.description}
                </p>
              </div>

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
                <input
                  type="email"
                  aria-label={`Destinatário para ${rule.label}`}
                  value={rule.recipientEmail}
                  onChange={(e) =>
                    updateEmailAlertRule(rule.id, {
                      recipientEmail: e.target.value,
                    })
                  }
                  className="w-full sm:w-64 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-sky-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateEmailAlertRule(rule.id, { enabled: !rule.enabled })
                  }
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    rule.enabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {rule.enabled ? 'Ativo' : 'Pausado'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Histórico Real de Disparos */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Registro de Alertas Enviados
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auditoria dos e-mails disparados via Microsoft 365 nesta estação
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {state.emailAlertLogs.length} registros
          </span>
        </div>

        {state.emailAlertLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhum alerta por e-mail foi disparado ainda. Conecte uma conta Microsoft 365 e utilize o botão Revisar e Enviar acima ou dentro de qualquer chamado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Data / Hora</th>
                  <th className="py-2.5 px-4">Chamado</th>
                  <th className="py-2.5 px-4">Evento</th>
                  <th className="py-2.5 px-4">Destinatário</th>
                  <th className="py-2.5 px-4">Provedor</th>
                  <th className="py-2.5 px-4">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {state.emailAlertLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatDateTimeBr(log.sentAt)}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {log.ticketCode}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {log.eventLabel}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {log.recipient}
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {log.provider}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {log.status === 'sent' ? (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          Enviado
                        </span>
                      ) : (
                        <span
                          title={log.detail}
                          className="font-medium text-red-600 dark:text-red-400"
                        >
                          Falha no envio
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Gateway Omnichannel: E-mail Inbound & ChatOps */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gateway Omnichannel, E-mail Inbound & ChatOps
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Conectores ativos para abertura de chamados por e-mail (/api/inbound/email) e comandos slash (/api/chatops/webhook)
              </p>
            </div>
          </div>
        </div>

        {/* Conectores */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {state.chatOpsConnectors.map((conn) => (
            <div
              key={conn.id}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {conn.provider}
                </span>
                <button
                  type="button"
                  onClick={() => toggleChatOpsConnector(conn.id)}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium border ${
                    conn.enabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                  }`}
                >
                  {conn.enabled ? 'Ativo' : 'Pausado'}
                </button>
              </div>
              <div className="text-[11px] font-mono text-slate-500 truncate">
                {conn.channelName}
              </div>
              <div className="text-[10px] font-mono text-slate-400 truncate">
                {conn.webhookEndpoint}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
          {/* Simulador Inbound Email */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Inbox className="w-4 h-4 text-sky-600" />
              Testar Recebimento de E-mail → Chamado Automático
            </div>
            <input
              type="email"
              value={inboundFrom}
              onChange={(e) => setInboundFrom(e.target.value)}
              placeholder="Remetente"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
            />
            <input
              type="text"
              value={inboundSubject}
              onChange={(e) => setInboundSubject(e.target.value)}
              placeholder="Assunto (use [CHM-2026-XXXX] para responder em chamado existente)"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
            />
            <textarea
              rows={2}
              value={inboundBody}
              onChange={(e) => setInboundBody(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Identifica o cliente pelo domínio do e-mail
              </span>
              <button
                type="button"
                onClick={async () => {
                  const res = await triggerInboundEmailWebhook({
                    fromEmail: inboundFrom,
                    subject: inboundSubject,
                    body: inboundBody,
                  });
                  setInboundResult(res.message);
                }}
                className="rounded-lg bg-sky-600 px-3 py-1.5 font-semibold text-white hover:bg-sky-700"
              >
                Simular E-mail Inbound
              </button>
            </div>
            {inboundResult && (
              <div className="rounded border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-2 text-[11px] text-emerald-800 dark:text-emerald-300">
                {inboundResult}
              </div>
            )}
          </div>

          {/* Terminal ChatOps */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Terminal className="w-4 h-4 text-cyan-600" />
              Testar Comando ChatOps (Teams / Slack / WhatsApp)
            </div>
            <div className="flex gap-2">
              <select
                value={chatProvider}
                onChange={(e) =>
                  setChatProvider(e.target.value as typeof chatProvider)
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              >
                <option value="Microsoft Teams">Microsoft Teams</option>
                <option value="Slack">Slack</option>
                <option value="WhatsApp Business">WhatsApp Business</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  setChatCommand('/aprovar CHG-2026-0019 Validado no comitê via ChatOps')
                }
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px]"
              >
                Exemplo /aprovar
              </button>
            </div>
            <input
              type="text"
              value={chatCommand}
              onChange={(e) => setChatCommand(e.target.value)}
              placeholder="/incidente <descrição> ou /status CHM-2026-0142"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                Suporta /incidente, /status e /aprovar (com RBAC)
              </span>
              <button
                type="button"
                onClick={async () => {
                  const res = await triggerChatOpsCommand({
                    provider: chatProvider,
                    command: chatCommand,
                  });
                  setChatResult(res.message);
                }}
                className="rounded-lg bg-cyan-600 px-3 py-1.5 font-semibold text-white hover:bg-cyan-700"
              >
                Executar Comando
              </button>
            </div>
            {chatResult && (
              <div className="rounded border border-cyan-200 dark:border-cyan-900 bg-cyan-50/70 dark:bg-cyan-950/30 p-2 text-[11px] text-cyan-800 dark:text-cyan-300 font-mono">
                {chatResult}
              </div>
            )}
          </div>
        </div>
      </section>

      <MicrosoftAlertModal
        open={modalOpen}
        ticket={selectedTicket}
        defaultRecipient={customRecipient}
        onClose={() => setModalOpen(false)}
      />
    </div>
  );
}
