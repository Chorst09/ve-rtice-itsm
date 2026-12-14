import React, { useMemo, useState } from 'react';
import { BookOpen, Eye, Plus, Search, ThumbsUp, X } from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { KbArticle } from '../types/itsm';
import { formatShortDateBr } from '../utils/itil';

interface KnowledgeModuleProps {
  globalSearch: string;
}

export function KnowledgeModule({ globalSearch }: KnowledgeModuleProps) {
  const {
    state,
    activeUser,
    createArticle,
    incrementArticleView,
    markArticleHelpful,
  } = useItsm();
  const [localSearch, setLocalSearch] = useState('');
  const [onlyKedb, setOnlyKedb] = useState(false);
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    state.articles[0]?.id ?? ''
  );
  const [showNewModal, setShowNewModal] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Procedimentos Operacionais');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [isKnownError, setIsKnownError] = useState(false);

  const query = (localSearch || globalSearch).trim().toLowerCase();

  const filteredArticles = useMemo(() => {
    return state.articles.filter((a) => {
      if (onlyKedb && !a.isKnownError) return false;
      if (query) {
        const hay = `${a.code} ${a.title} ${a.category} ${a.summary} ${a.content}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });
  }, [state.articles, onlyKedb, query]);

  const activeArticle: KbArticle | undefined =
    filteredArticles.find((a) => a.id === selectedArticleId) ??
    filteredArticles[0];

  const handleSelectArticle = (articleId: string) => {
    setSelectedArticleId(articleId);
    incrementArticleView(articleId);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    const created = createArticle({
      title: title.trim(),
      category,
      summary: summary.trim() || title.trim(),
      content: content.trim(),
      authorName: activeUser.name,
      isKnownError,
    });
    setSelectedArticleId(created.id);
    setTitle('');
    setSummary('');
    setContent('');
    setIsKnownError(false);
    setShowNewModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Barra de Ferramentas */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Buscar procedimentos e erros conhecidos..."
              className="w-72 rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setOnlyKedb(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                !onlyKedb
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Todos Artigos
            </button>
            <button
              type="button"
              onClick={() => setOnlyKedb(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                onlyKedb
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Erros Conhecidos (KEDB)
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Publicar Artigo
        </button>
      </div>

      {/* Split Lista + Leitor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {filteredArticles.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Nenhum artigo encontrado para esta pesquisa.
            </div>
          ) : (
            filteredArticles.map((art) => {
              const isSelected = activeArticle?.id === art.id;
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => handleSelectArticle(art.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold">{art.code}</span>
                    <span>{art.category}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {art.title}
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="w-3 h-3" />
                      {art.views}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ThumbsUp className="w-3 h-3" />
                      {art.helpfulCount} úteis
                    </span>
                    {art.isKnownError && (
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        KEDB
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          {activeArticle ? (
            <article className="space-y-5">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {activeArticle.code}
                  </span>
                  <span>·</span>
                  <span>{activeArticle.category}</span>
                  <span>·</span>
                  <span>Atualizado em {formatShortDateBr(activeArticle.updatedAt)}</span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {activeArticle.title}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                  {activeArticle.summary}
                </p>
              </div>

              <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-line">
                {activeArticle.content}
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Autor: <strong className="text-slate-700 dark:text-slate-200">{activeArticle.authorName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => markArticleHelpful(activeArticle.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ThumbsUp className="w-3.5 h-3.5 text-blue-600" />
                  Artigo útil ({activeArticle.helpfulCount})
                </button>
              </div>
            </article>
          ) : (
            <div className="py-16 text-center text-xs text-slate-400 space-y-2">
              <BookOpen className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700" />
              <div>Selecione um artigo ao lado para leitura completa.</div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Novo Artigo */}
      {showNewModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Publicar Artigo na Base de Conhecimento
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Título do Artigo
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Categoria
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="Procedimentos Operacionais">
                      Procedimentos Operacionais
                    </option>
                    <option value="Erros Conhecidos (KEDB)">
                      Erros Conhecidos (KEDB)
                    </option>
                    <option value="Acessos & Segurança">
                      Acessos & Segurança
                    </option>
                    <option value="Padrões Service Desk">
                      Padrões Service Desk
                    </option>
                  </select>
                </div>
                <label className="flex items-center gap-2 pb-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isKnownError}
                    onChange={(e) => setIsKnownError(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Marcar como Erro Conhecido (KEDB)
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Resumo Executivo
                </label>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Passo a Passo / Conteúdo
                </label>
                <textarea
                  rows={5}
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Publicar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
