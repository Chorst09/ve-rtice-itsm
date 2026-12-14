import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  FileCheck2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { CatalogItem } from '../types/itsm';
import { TICKET_TYPE_LABELS } from '../utils/itil';

interface CatalogModuleProps {
  onTicketCreated: (ticketId: string) => void;
  globalSearch: string;
}

export function CatalogModule({
  onTicketCreated,
  globalSearch,
}: CatalogModuleProps) {
  const { state, activeUser, createTicket } = useItsm();
  const [selectedClientId, setSelectedClientId] = useState<string>(
    state.activeClientFilter !== 'all'
      ? state.activeClientFilter
      : state.clients[0]?.id ?? ''
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [activeItem, setActiveItem] = useState<CatalogItem | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [requesterId, setRequesterId] = useState<string>('');
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);

  useEffect(() => {
    if (state.activeClientFilter !== 'all') {
      setSelectedClientId(state.activeClientFilter);
    }
  }, [state.activeClientFilter]);

  const selectedClient = state.clients.find((c) => c.id === selectedClientId);

  const clientScopedCatalog = useMemo(() => {
    return state.catalog.filter(
      (item) => !item.clientId || item.clientId === selectedClientId
    );
  }, [state.catalog, selectedClientId]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(clientScopedCatalog.map((c) => c.category)));
    return ['Todas', ...unique];
  }, [clientScopedCatalog]);

  useEffect(() => {
    if (!categories.includes(selectedCategory)) {
      setSelectedCategory('Todas');
    }
  }, [categories, selectedCategory]);

  const filteredCatalog = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return clientScopedCatalog.filter((item) => {
      if (selectedCategory !== 'Todas' && item.category !== selectedCategory) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.description} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clientScopedCatalog, selectedCategory, globalSearch]);

  const clientRequesters = useMemo(() => {
    const specific = state.users.filter((u) => u.clientId === selectedClientId);
    const internal = state.users.filter((u) => !u.clientId);
    return [...specific, ...internal];
  }, [state.users, selectedClientId]);

  const openItemModal = (item: CatalogItem) => {
    const targetClientId = item.clientId || selectedClientId;
    if (item.clientId) setSelectedClientId(item.clientId);
    const initial: Record<string, string> = {};
    item.fields.forEach((f) => {
      initial[f.id] = f.options?.[0] ?? '';
    });
    const defaultReq =
      state.users.find((u) => u.clientId === targetClientId)?.id ??
      activeUser.id;
    setRequesterId(defaultReq);
    setFormValues(initial);
    setActiveItem(item);
  };

  const handleSubmitCatalog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeItem) return;

    const targetClientId = activeItem.clientId || selectedClientId;
    const formattedDetails = activeItem.fields
      .map((f) => `${f.label}: ${formValues[f.id] || 'Não informado'}`)
      .join('\n');

    const created = createTicket({
      type: activeItem.defaultType,
      title: `${activeItem.title}${formValues[activeItem.fields[0]?.id] ? ` — ${formValues[activeItem.fields[0].id]}` : ''}`,
      description: `Solicitação estruturada via Catálogo de Serviços:\n\n${formattedDetails}`,
      impact: activeItem.defaultPriority === 'P2' ? 'high' : 'low',
      urgency: activeItem.defaultPriority === 'P2' ? 'high' : 'medium',
      priorityOverride: activeItem.defaultPriority,
      category: activeItem.category,
      subcategory: activeItem.title,
      requesterId: requesterId || activeUser.id,
      clientId: targetClientId,
      groupId: activeItem.defaultGroupId,
      channel: 'Portal',
    });

    setActiveItem(null);
    setSubmittedCode(created.code);
    onTicketCreated(created.id);
  };

  return (
    <div className="space-y-6">
      {submittedCode && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Solicitação <strong className="font-mono">{submittedCode}</strong>{' '}
              registrada para{' '}
              <strong>{selectedClient?.name ?? 'Cliente'}</strong> e encaminhada
              para a fila solucionadora.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSubmittedCode(null)}
            className="text-emerald-700 hover:underline dark:text-emerald-300"
          >
            Dispensar
          </button>
        </div>
      )}

      {/* Seletor de Empresa Cliente + Filtros de Categoria */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5">
            <Building2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Catálogo do Cliente:
            </span>
            <select
              aria-label="Selecionar cliente do catálogo"
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
            >
              {state.clients.map((c) => (
                <option
                  key={c.id}
                  value={c.id}
                  className="bg-white dark:bg-slate-900"
                >
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {filteredCatalog.length} serviço(s) disponíveis
        </span>
      </div>

      {/* Grade do Catálogo */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCatalog.map((item) => {
          const targetGroup = state.groups.find(
            (g) => g.id === item.defaultGroupId
          );
          const ownerClient = item.clientId
            ? state.clients.find((c) => c.id === item.clientId)
            : null;

          return (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">
                    {ownerClient ? (
                      <span className="font-semibold text-sky-700 dark:text-sky-400">
                        Exclusivo {ownerClient.code} ·{' '}
                      </span>
                    ) : (
                      <span>Padrão Global · </span>
                    )}
                    {item.category} · {TICKET_TYPE_LABELS[item.defaultType]}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    Prioridade {item.defaultPriority}
                  </span>
                </div>

                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>

                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.description}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {item.estimatedDelivery}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    {item.requiresApproval ? (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                        Requer aprovação
                      </>
                    ) : (
                      <>
                        <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
                        Fluxo direto ({targetGroup?.level})
                      </>
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openItemModal(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Solicitar
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal de Formulário Dinâmico do Catálogo */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {selectedClient?.name} · {activeItem.category} · SLA{' '}
                  {activeItem.slaHours}h
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {activeItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveItem(null)}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCatalog} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Solicitante ({selectedClient?.code})
                </label>
                <select
                  value={requesterId}
                  onChange={(e) => setRequesterId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {clientRequesters.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} {u.vip ? '(VIP)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {activeItem.fields.map((field) => (
                <div key={field.id}>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {field.label}
                    {field.required && (
                      <span className="text-red-500 ml-1">*</span>
                    )}
                  </label>

                  {field.type === 'select' && field.options ? (
                    <select
                      value={formValues[field.id] ?? ''}
                      onChange={(e) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.id]: e.target.value,
                        }))
                      }
                      required={field.required}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      required={field.required}
                      placeholder={field.placeholder}
                      value={formValues[field.id] ?? ''}
                      onChange={(e) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.id]: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  ) : (
                    <input
                      type={field.type === 'date' ? 'date' : 'text'}
                      required={field.required}
                      placeholder={field.placeholder}
                      value={formValues[field.id] ?? ''}
                      onChange={(e) =>
                        setFormValues((prev) => ({
                          ...prev,
                          [field.id]: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  )}
                </div>
              ))}

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Enviar Solicitação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
