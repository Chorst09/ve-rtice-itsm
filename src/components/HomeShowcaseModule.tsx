import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Headphones,
  Layers,
  LayoutDashboard,
  Plus,
  Server,
  ShieldCheck,
  ShoppingBag,
  Wrench,
} from 'lucide-react';
import { useItsm } from '../context/ItsmContext';
import type { AppModule, Ticket } from '../types/itsm';
import { evaluateTicketSla, PRIORITY_META, TICKET_STATUS_LABELS } from '../utils/itil';

interface HomeShowcaseModuleProps {
  onOpenNewTicket: () => void;
  onNavigateModule: (module: AppModule) => void;
  onSelectTicket: (ticketId: string) => void;
}

type StageId = 'intake' | 'n1' | 'n2' | 'n3' | 'kedb';

interface ArchitectureStage {
  id: StageId;
  code: string;
  shortLabel: string;
  title: string;
  targetSla: string;
  escalationRule: string;
  summary: string;
  responsibilities: string[];
  targetModule: AppModule;
  targetModuleLabel: string;
  accentColor: 'sky' | 'emerald' | 'amber' | 'indigo' | 'teal';
}

const ARCHITECTURE_STAGES: ArchitectureStage[] = [
  {
    id: 'intake',
    code: '01',
    shortLabel: 'Entrada Omnichannel',
    title: 'Canais de Entrada & Classificação Automática',
    targetSla: 'Registro imediato · Triagem automática por contrato',
    escalationRule: 'Roteamento por empresa cliente, catálogo de serviços e matriz Impacto x Urgência',
    summary:
      'Requisições e incidentes entram pelo Portal do Cliente, Catálogo Estruturado, E-mail Microsoft 365 ou Telefone e recebem prioridade P1–P4 com cálculo automático de SLA.',
    responsibilities: [
      'Identificação automática da empresa cliente e contrato vigente',
      'Aplicação de catálogo exclusivo e formulário dinâmico de coleta',
      'Cálculo imediato de prazo de 1ª resposta e resolução conforme tier',
    ],
    targetModule: 'catalog',
    targetModuleLabel: 'Abrir Catálogo de Serviços',
    accentColor: 'sky',
  },
  {
    id: 'n1',
    code: '02',
    shortLabel: 'N1 · Primeiro Contato',
    title: 'Nível 1 · Service Desk Central & Resolução Rápida',
    targetSla: '1ª resposta em até 15 min · Meta FCR > 65%',
    escalationRule: 'Escala para N2 após 20 min em incidentes de infraestrutura ou falha sistêmica',
    summary:
      'Linha de frente responsável por acolhimento, validação de sintomas, execução de runbooks da Base de Conhecimento e resolução rápida de acessos, VPN e estações.',
    responsibilities: [
      'Reset de credenciais, MFA, liberação de acessos e onboarding',
      'Atendimento a estações de trabalho, impressoras, PDV e VPN corporativa',
      'Uso de macros padronizadas e registro estruturado de evidências',
    ],
    targetModule: 'tickets',
    targetModuleLabel: 'Ver Fila de Chamados N1',
    accentColor: 'emerald',
  },
  {
    id: 'n2',
    code: '03',
    shortLabel: 'N2 · Especialistas',
    title: 'Nível 2 · Infraestrutura, Redes & Sistemas',
    targetSla: 'Análise técnica aprofundada · SLA dedicado 24x7',
    escalationRule: 'Escala para N3 quando exige alteração de código, banco crítico ou análise de causa raiz',
    summary:
      'Especialistas que atuam em servidores Linux/Windows, Active Directory, switches, firewalls, ambientes Cloud e diagnóstico avançado sobre ativos do CMDB.',
    responsibilities: [
      'Diagnóstico de degradação de servidores, links MPLS/SD-WAN e DNS',
      'Análise de impacto em itens de configuração (ICs) dependentes no CMDB',
      'Recuperação de serviços críticos e aplicação de contornos operacionais',
    ],
    targetModule: 'cmdb',
    targetModuleLabel: 'Explorar Topologia CMDB',
    accentColor: 'amber',
  },
  {
    id: 'n3',
    code: '04',
    shortLabel: 'N3 · Engenharia & CAB',
    title: 'Nível 3 · Engenharia, Dados, SecOps & Mudanças',
    targetSla: 'Resolução definitiva · Governança formal via CAB',
    escalationRule: 'Gera Registro de Problema ou Mudança Normal (CAB) para eliminar recorrência',
    summary:
      'Time sênior de engenharia, banco de dados, integrações ERP/APIs e SecOps dedicado à causa raiz, correções estruturais e janelas aprovadas pelo Comitê de Mudanças.',
    responsibilities: [
      'Tuning de bancos de dados, APIs de pagamento e integrações fiscais',
      'Resposta a incidentes de segurança cibernética e conformidade LGPD',
      'Planejamento de mudanças em produção com plano de rollback validado',
    ],
    targetModule: 'changes',
    targetModuleLabel: 'Abrir Mudanças & Problemas',
    accentColor: 'indigo',
  },
  {
    id: 'kedb',
    code: '05',
    shortLabel: 'Conhecimento & KEDB',
    title: 'Base de Conhecimento & Melhoria Contínua',
    targetSla: 'Retroalimentação contínua para redução de chamados N1',
    escalationRule: 'Todo Problema encerrado gera artigo KEDB e procedimento preventivo para o N1',
    summary:
      'Conhecimento operacional consolidado em artigos técnicos e Erros Conhecidos (KEDB), acelerando o diagnóstico no primeiro contato e elevando o cumprimento de SLA.',
    responsibilities: [
      'Documentação de erros conhecidos com contorno validado pelo N3',
      'Guias de autoatendimento para usuários das empresas clientes',
      'Redução progressiva de escalonamentos repetitivos entre N1 e N2',
    ],
    targetModule: 'knowledge',
    targetModuleLabel: 'Consultar Base de Conhecimento',
    accentColor: 'teal',
  },
];

interface VisualImageFrameProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  fallbackCode: string;
  aspectClass?: string;
  children?: React.ReactNode;
}

function VisualImageFrame({
  src,
  alt,
  fallbackTitle,
  fallbackCode,
  aspectClass = 'aspect-[4/3]',
  children,
}: VisualImageFrameProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 ${aspectClass}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02] dark:brightness-95"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 via-sky-50 to-slate-200 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900 p-6 text-center">
          <svg
            viewBox="0 0 120 64"
            className="w-24 h-12 text-sky-600/70 dark:text-sky-400/70"
            fill="none"
            aria-hidden="true"
          >
            <rect
              x="6"
              y="10"
              width="28"
              height="44"
              rx="6"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <rect
              x="46"
              y="10"
              width="28"
              height="44"
              rx="6"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <rect
              x="86"
              y="10"
              width="28"
              height="44"
              rx="6"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              d="M34 32H46M74 32H86"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
            {fallbackCode}
          </span>
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {fallbackTitle}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}

export const HomeShowcaseModule: React.FC<HomeShowcaseModuleProps> = ({
  onOpenNewTicket,
  onNavigateModule,
  onSelectTicket,
}) => {
  const { state, nowMs } = useItsm();
  const [selectedStageId, setSelectedStageId] = useState<StageId>('n1');

  const scopedTickets = useMemo(() => {
    if (state.activeClientFilter === 'all') return state.tickets;
    return state.tickets.filter((t) => t.clientId === state.activeClientFilter);
  }, [state.tickets, state.activeClientFilter]);

  const activeTickets = useMemo(
    () =>
      scopedTickets.filter(
        (t) => t.status !== 'resolved' && t.status !== 'closed'
      ),
    [scopedTickets]
  );

  const slaCompliancePct = useMemo(() => {
    if (scopedTickets.length === 0) return 100;
    const compliantCount = scopedTickets.filter((t) => {
      const info = evaluateTicketSla(
        t.createdAt,
        t.slaResolutionDueAt,
        t.resolvedAt,
        nowMs
      );
      return info.state !== 'breached';
    }).length;
    return Math.round((compliantCount / scopedTickets.length) * 100);
  }, [scopedTickets, nowMs]);

  const activeClientsCount = useMemo(
    () => state.clients.filter((c) => c.status !== 'suspended').length,
    [state.clients]
  );

  const n1Tickets = useMemo(
    () => activeTickets.filter((t) => t.groupId === 'grp-n1'),
    [activeTickets]
  );
  const n2Tickets = useMemo(
    () => activeTickets.filter((t) => t.groupId === 'grp-n2'),
    [activeTickets]
  );
  const n3Tickets = useMemo(
    () =>
      activeTickets.filter(
        (t) => t.groupId === 'grp-n3' || t.groupId === 'grp-sec'
      ),
    [activeTickets]
  );

  const activeClientName = useMemo(() => {
    if (state.activeClientFilter === 'all') return 'Carteira Completa';
    return (
      state.clients.find((c) => c.id === state.activeClientFilter)?.name ??
      'Empresa Selecionada'
    );
  }, [state.activeClientFilter, state.clients]);

  const selectedStage = useMemo(
    () =>
      ARCHITECTURE_STAGES.find((s) => s.id === selectedStageId) ??
      ARCHITECTURE_STAGES[1],
    [selectedStageId]
  );

  const stageTicketsPreview = useMemo((): Ticket[] => {
    switch (selectedStageId) {
      case 'intake':
        return scopedTickets.slice(0, 3);
      case 'n1':
        return n1Tickets.slice(0, 3);
      case 'n2':
        return n2Tickets.slice(0, 3);
      case 'n3':
        return n3Tickets.slice(0, 3);
      case 'kedb':
        return scopedTickets
          .filter((t) => t.status === 'resolved' || t.status === 'closed')
          .slice(0, 3);
    }
  }, [selectedStageId, scopedTickets, n1Tickets, n2Tickets, n3Tickets]);

  const tierCards = useMemo(() => {
    const grpN1 = state.groups.find((g) => g.id === 'grp-n1');
    const grpN2 = state.groups.find((g) => g.id === 'grp-n2');
    const grpN3 = state.groups.find((g) => g.id === 'grp-n3');

    return [
      {
        code: '01',
        tierTag: 'Nível N1',
        title: 'N1 · Primeiro Contato & Triagem',
        groupName: grpN1?.name ?? 'Service Desk Central',
        slaTarget: '1ª resposta em até 15 min',
        imageSrc: '/src/assets/images/tier_n1_real_1797097671740.jpg',
        imageAlt: 'Analista de Service Desk N1 em atendimento ao usuário com headset e dois monitores',
        icon: Headphones,
        accentText: 'text-emerald-700 dark:text-emerald-400',
        description:
          'Recepção omnichannel, validação inicial de impacto, resolução de primeiro contato e roteamento preciso conforme catálogo contratual.',
        scopeItems: [
          'Reset de senha, MFA, permissões de acesso e VPN',
          'Atendimento a estações, PDV e ferramentas corporativas',
          'Aplicação de runbooks e macros padronizadas de resposta',
        ],
        tickets: n1Tickets,
        actionLabel: 'Abrir Fila N1',
        targetModule: 'tickets' as AppModule,
      },
      {
        code: '02',
        tierTag: 'Nível N2',
        title: 'N2 · Infraestrutura, Redes & Cloud',
        groupName: grpN2?.name ?? 'Infraestrutura & Cloud',
        slaTarget: 'Resolução alvo até 4 horas (P2)',
        imageSrc: '/src/assets/images/tier_n2_real_1797097669691.jpg',
        imageAlt: 'Especialistas N2 analisando servidores, redes e diagnósticos em sala técnica',
        icon: Wrench,
        accentText: 'text-sky-700 dark:text-sky-400',
        description:
          'Diagnóstico avançado de servidores, conectividade e serviços em nuvem com rastreamento de dependências diretamente no CMDB.',
        scopeItems: [
          'Administração Linux/Windows, Active Directory e clusters',
          'Firewall, links redundantes, SD-WAN e latência de rede',
          'Análise de impacto em itens de configuração no CMDB',
        ],
        tickets: n2Tickets,
        actionLabel: 'Explorar Ativos CMDB',
        targetModule: 'cmdb' as AppModule,
      },
      {
        code: '03',
        tierTag: 'Nível N3',
        title: 'N3 · Engenharia, Dados & CAB',
        groupName: grpN3?.name ?? 'Engenharia & Dados',
        slaTarget: 'Causa raiz & janelas CAB',
        imageSrc: '/src/assets/images/tier_n3_real_1797097672438.jpg',
        imageAlt: 'Engenheiros sêniores N3 analisando arquitetura, latência de dados e mudanças CAB',
        icon: ShieldCheck,
        accentText: 'text-indigo-700 dark:text-indigo-400',
        description:
          'Especialistas de engenharia de dados, integrações críticas e SecOps responsáveis por erradicar incidentes recorrentes e conduzir mudanças.',
        scopeItems: [
          'Tuning de bancos de dados, ERPs fiscais e gateways críticos',
          'Resposta SecOps, segurança cibernética e trilha LGPD',
          'Gestão de Problemas (KEDB) e aprovações formais do CAB',
        ],
        tickets: n3Tickets,
        actionLabel: 'Abrir Mudanças & CAB',
        targetModule: 'changes' as AppModule,
      },
    ];
  }, [state.groups, n1Tickets, n2Tickets, n3Tickets]);

  const svgNodeX: Record<StageId, number> = {
    intake: 28,
    n1: 238,
    n2: 448,
    n3: 658,
    kedb: 868,
  };

  return (
    <div className="space-y-8 pb-6">
      {/* 1. Hero Editorial + Ilustração Central de Service Desk */}
      <section className="luminous-card luminous-cyan p-6 sm:p-8 shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="text-xs font-semibold tracking-wide text-sky-700 dark:text-cyan-400">
                Central de Serviços Corporativos · Arquitetura ITIL v4
              </div>

              <h2 className="font-display text-[clamp(1.75rem,3vw,2.65rem)] font-bold leading-[1.12] tracking-tight text-slate-900 dark:text-white max-w-2xl">
                Atendimento estruturado em camadas N1, N2 e N3
              </h2>

              <p className="text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                Visualize o modelo completo da operação de Service Desk multi-cliente: da triagem
                imediata no primeiro contato até o escalonamento técnico para especialistas de
                infraestrutura, engenharia de dados e governança do comitê de mudanças.
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenNewTicket}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white hover:brightness-110 transition-all shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]"
                >
                  <Plus className="w-4 h-4" />
                  Abrir Novo Chamado
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateModule('tickets')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#1E3A6A] bg-slate-50 dark:bg-[#0A1B3B] px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-cyan-400/50 transition-colors"
                >
                  Explorar Chamados & Kanban
                  <ArrowRight className="w-4 h-4 text-cyan-500" />
                </button>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Escopo atual:{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {activeClientName}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {state.contracts.filter((c) => c.status === 'active').length} contratos vigentes
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {state.articles.length} procedimentos na Base de Conhecimento
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <div className="group flex-1">
              <VisualImageFrame
                src="/src/assets/images/service_desk_real_hero_1797097669518.jpg"
                alt="Equipe de Central de Operações Service Desk colaborando em painéis de monitoramento e atendimento N1, N2 e N3"
                fallbackCode="OPERAÇÃO · SERVICE DESK ITIL"
                fallbackTitle="Operação Unificada N1 · N2 · N3"
                aspectClass="aspect-[16/9] lg:aspect-auto lg:h-full lg:min-h-[300px]"
              >
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-4 sm:p-5 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                      Desenho Operacional Integrado
                    </div>
                    <div className="text-sm font-semibold text-white mt-0.5">
                      Entrada Omnichannel → Triagem N1 → Especialistas N2 → Engenharia N3
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs text-slate-200 tabular-nums">
                    {activeTickets.length} em atendimento · SLA {slaCompliancePct}%
                  </div>
                </div>
              </VisualImageFrame>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Faixa de Indicadores Operacionais (4 colunas clicáveis luminosas) */}
      <section
        aria-label="Indicadores operacionais em tempo real"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <button
          type="button"
          onClick={() => onNavigateModule('tickets')}
          className="text-left luminous-card luminous-cyan p-4 hover:-translate-y-0.5 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300">
            <span>Chamados Ativos</span>
            <span className="icon-tile-cyan w-8 h-8 rounded-lg flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {activeTickets.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            De {scopedTickets.length} registros totais no escopo
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('clients')}
          className="text-left luminous-card luminous-emerald p-4 hover:-translate-y-0.5 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300">
            <span>Empresas Clientes</span>
            <span className="icon-tile-emerald w-8 h-8 rounded-lg flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {activeClientsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {state.contracts.length} contratos e matrizes de SLA
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('tickets')}
          className="text-left luminous-card luminous-amber p-4 hover:-translate-y-0.5 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300">
            <span>Distribuição N1 · N2 · N3</span>
            <span className="icon-tile-amber w-8 h-8 rounded-lg flex items-center justify-center">
              <Headphones className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {n1Tickets.length} / {n2Tickets.length} / {n3Tickets.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Filas ativas por camada técnica
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateModule('dashboard')}
          className="text-left luminous-card luminous-violet p-4 hover:-translate-y-0.5 transition-all"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-300">
            <span>Conformidade de SLA</span>
            <span className="icon-tile-violet w-8 h-8 rounded-lg flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {slaCompliancePct}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Monitoramento contínuo de prazos
          </div>
        </button>
      </section>

      {/* 3. Diagrama Interativo de Arquitetura & Escalonamento Service Desk */}
      <section className="luminous-card luminous-slate p-6 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="space-y-1 max-w-2xl">
            <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
              Fluxo Interativo de Escalonamento
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              Desenho de Arquitetura & Escalonamento Service Desk
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Clique em qualquer camada do diagrama abaixo para inspecionar responsabilidades, critérios de escalonamento e chamados ativos da fila.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Selecionar estágio do fluxo"
            className="flex flex-wrap gap-1.5"
          >
            {ARCHITECTURE_STAGES.map((stage) => {
              const isSelected = stage.id === selectedStageId;
              return (
                <button
                  key={stage.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedStageId(stage.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    isSelected
                      ? 'bg-sky-600 text-white font-semibold shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {stage.code} · {stage.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* SVG Esquemático Responsivo com Suporte Claro/Escuro */}
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
          <svg
            viewBox="0 0 1076 226"
            className="w-full min-w-[760px] h-auto select-none"
            role="img"
            aria-label="Diagrama esquemático de fluxo entre Entrada, N1, N2, N3 e Base de Conhecimento"
          >
            <defs>
              <marker
                id="flow-arrow-muted"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path
                  d="M 1 1 L 9 5 L 1 9 z"
                  className="fill-slate-400 dark:fill-slate-600"
                />
              </marker>
              <marker
                id="flow-arrow-active"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path
                  d="M 1 1 L 9 5 L 1 9 z"
                  className="fill-sky-600 dark:fill-sky-400"
                />
              </marker>
            </defs>

            {/* Linhas horizontais de fluxo principal */}
            {(['intake', 'n1', 'n2', 'n3'] as StageId[]).map((fromId, idx) => {
              const startX = svgNodeX[fromId] + 180;
              const endX = svgNodeX[ARCHITECTURE_STAGES[idx + 1].id] - 4;
              const isHighlighted =
                selectedStageId === fromId ||
                selectedStageId === ARCHITECTURE_STAGES[idx + 1].id;
              return (
                <g key={fromId}>
                  <line
                    x1={startX}
                    y1={96}
                    x2={endX}
                    y2={96}
                    strokeWidth={isHighlighted ? 2.5 : 1.75}
                    markerEnd={
                      isHighlighted
                        ? 'url(#flow-arrow-active)'
                        : 'url(#flow-arrow-muted)'
                    }
                    className={
                      isHighlighted
                        ? 'stroke-sky-600 dark:stroke-sky-400'
                        : 'stroke-slate-300 dark:stroke-slate-700'
                    }
                  />
                  <text
                    x={(startX + endX) / 2}
                    y={85}
                    textAnchor="middle"
                    className="fill-slate-500 dark:fill-slate-400 text-[9px] font-medium"
                  >
                    {idx === 0
                      ? 'Triagem'
                      : idx === 1
                        ? 'Escala N2'
                        : idx === 2
                          ? 'Escala N3'
                          : 'KEDB'}
                  </text>
                </g>
              );
            })}

            {/* Arco de retroalimentação KEDB -> N1 */}
            <path
              d="M 958 152 C 958 202, 328 202, 328 156"
              fill="none"
              strokeWidth="1.75"
              strokeDasharray="5 4"
              markerEnd="url(#flow-arrow-muted)"
              className="stroke-teal-600/60 dark:stroke-teal-400/60"
            />
            <text
              x={643}
              y={212}
              textAnchor="middle"
              className="fill-teal-700 dark:fill-teal-400 text-[10px] font-medium"
            >
              Retroalimentação contínua: procedimentos e erros conhecidos aceleram o atendimento N1
            </text>

            {/* Nós interativos */}
            {ARCHITECTURE_STAGES.map((stage) => {
              const x = svgNodeX[stage.id];
              const isSelected = stage.id === selectedStageId;
              const count =
                stage.id === 'intake'
                  ? scopedTickets.length
                  : stage.id === 'n1'
                    ? n1Tickets.length
                    : stage.id === 'n2'
                      ? n2Tickets.length
                      : stage.id === 'n3'
                        ? n3Tickets.length
                        : state.articles.length;

              const metricUnit =
                stage.id === 'kedb'
                  ? 'artigos'
                  : stage.id === 'intake'
                    ? 'registros'
                    : 'ativos';

              return (
                <g
                  key={stage.id}
                  onClick={() => setSelectedStageId(stage.id)}
                  className="cursor-pointer"
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedStageId(stage.id);
                    }
                  }}
                >
                  <rect
                    x={x}
                    y={38}
                    width={180}
                    height={114}
                    rx={12}
                    strokeWidth={isSelected ? 2 : 1.25}
                    className={
                      isSelected
                        ? 'fill-white dark:fill-slate-900 stroke-sky-600 dark:stroke-sky-400'
                        : 'fill-white dark:fill-slate-900 stroke-slate-200 dark:stroke-slate-700 hover:stroke-sky-400'
                    }
                  />
                  {/* Barra superior discreta */}
                  <rect
                    x={x + 12}
                    y={48}
                    width={32}
                    height={4}
                    rx={2}
                    className={
                      isSelected
                        ? 'fill-sky-600 dark:fill-sky-400'
                        : 'fill-slate-300 dark:fill-slate-700'
                    }
                  />
                  <text
                    x={x + 166}
                    y={55}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono font-semibold"
                  >
                    {stage.code}
                  </text>
                  <text
                    x={x + 14}
                    y={78}
                    className="fill-slate-900 dark:fill-slate-100 text-[12px] font-bold"
                  >
                    {stage.shortLabel}
                  </text>
                  <text
                    x={x + 14}
                    y={98}
                    className="fill-slate-500 dark:fill-slate-400 text-[10px]"
                  >
                    {stage.id === 'intake'
                      ? 'Portal · E-mail · Catálogo'
                      : stage.id === 'n1'
                        ? 'Triagem · Acessos · VPN'
                        : stage.id === 'n2'
                          ? 'Servidores · Rede · CMDB'
                          : stage.id === 'n3'
                            ? 'Dados · SecOps · CAB'
                            : 'KEDB · Runbooks · Guias'}
                  </text>
                  <line
                    x1={x + 14}
                    y1={115}
                    x2={x + 166}
                    y2={115}
                    className="stroke-slate-100 dark:stroke-slate-800"
                  />
                  <text
                    x={x + 14}
                    y={136}
                    className="fill-sky-700 dark:fill-sky-400 text-[11px] font-mono font-semibold"
                  >
                    {count} {metricUnit}
                  </text>
                  <text
                    x={x + 166}
                    y={136}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px]"
                  >
                    {isSelected ? 'Selecionado' : 'Inspecionar'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Painel de Detalhe do Estágio Selecionado */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="space-y-1">
              <div className="text-xs font-mono font-semibold text-sky-700 dark:text-sky-400">
                Etapa {selectedStage.code} · {selectedStage.targetSla}
              </div>
              <h4 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50">
                {selectedStage.title}
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedStage.summary}
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Escopo operacional desta camada
              </div>
              <ul className="space-y-1.5">
                {selectedStage.responsibilities.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Critério de passagem:{' '}
                <strong className="font-medium text-slate-700 dark:text-slate-200">
                  {selectedStage.escalationRule}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigateModule(selectedStage.targetModule)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 transition-colors shrink-0"
              >
                {selectedStage.targetModuleLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-3 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 pt-4 lg:pt-0 lg:pl-6">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {selectedStageId === 'kedb'
                    ? 'Chamados encerrados com lições aprendidas'
                    : 'Fila ao vivo nesta camada'}
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {stageTicketsPreview.length} exibidos
                </span>
              </div>

              {stageTicketsPreview.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-xs text-slate-500 dark:text-slate-400">
                  Nenhum chamado ativo nesta fila para o filtro de empresa atual.
                </div>
              ) : (
                <div className="space-y-2">
                  {stageTicketsPreview.map((ticket) => {
                    const pMeta = PRIORITY_META[ticket.priority];
                    const clientName =
                      state.clients.find((c) => c.id === ticket.clientId)
                        ?.name ?? 'Cliente Corporativo';

                    return (
                      <button
                        key={ticket.id}
                        type="button"
                        onClick={() => onSelectTicket(ticket.id)}
                        className="w-full text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 hover:border-sky-400 dark:hover:border-sky-600 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-semibold text-slate-500 dark:text-slate-400">
                            {ticket.code} ·{' '}
                            <span className={pMeta.textClass}>{ticket.priority}</span>
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {TICKET_STATUS_LABELS[ticket.status]}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                          {ticket.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {clientName}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Vitrine Visual de Atendimento em Camadas: N1, N2 e N3 */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-sky-700 dark:text-sky-400">
              Estrutura Especializada de Suporte
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              Modelo Visual de Atendimento N1, N2 e N3
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cada nível opera com grupo técnico dedicado, metas de SLA e fila sincronizada ao Kanban.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {tierCards.map((tier, idx) => {
            const Icon = tier.icon;
            const rimClass =
              idx === 0
                ? 'luminous-emerald'
                : idx === 1
                  ? 'luminous-cyan'
                  : 'luminous-violet';
            return (
              <article
                key={tier.code}
                className={`group flex flex-col justify-between luminous-card ${rimClass} p-5 space-y-5 transition-all`}
              >
                <div className="space-y-4">
                  <VisualImageFrame
                    src={tier.imageSrc}
                    alt={tier.imageAlt}
                    fallbackCode={`${tier.code} · ${tier.tierTag.toUpperCase()}`}
                    fallbackTitle={tier.groupName}
                    aspectClass="aspect-[4/3]"
                  />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-semibold ${tier.accentText} flex items-center gap-1.5`}>
                        <Icon className="w-3.5 h-3.5" />
                        {tier.code}. {tier.tierTag}
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {tier.tickets.length} ativos
                      </span>
                    </div>

                    <h4 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                      {tier.title}
                    </h4>

                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {tier.groupName} · {tier.slaTarget}
                    </div>

                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {tier.description}
                    </p>
                  </div>

                  <ul className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {tier.scopeItems.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-xs bg-sky-600 dark:bg-sky-400 shrink-0" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {tier.tickets.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Chamados recentes nesta camada
                      </div>
                      {tier.tickets.slice(0, 2).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onSelectTicket(t.id)}
                          className="w-full flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 px-2.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <span className="min-w-0 truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mr-1.5">
                              {t.code}
                            </span>
                            {t.title}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-semibold shrink-0 ${
                              PRIORITY_META[t.priority].textClass
                            }`}
                          >
                            {t.priority}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onNavigateModule(tier.targetModule)}
                    className="w-full inline-flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>{tier.actionLabel}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 5. Bento Assimétrico de Capacidades Multi-Cliente & Governança */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 luminous-card luminous-amber p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              Governança Multi-Empresa & Contratos
            </div>
            <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Carteira de Clientes, Contratos & Matrizes de SLA
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              Cada empresa contratante possui estrutura própria de usuários solicitantes, franquia de horas ou faturamento híbrido, catálogo exclusivo e matrizes P1–P4 auditáveis em tempo real.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 border-y border-slate-100 dark:border-[#142D57] py-4">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Clientes Ativos
              </div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {activeClientsCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Contratos Vigentes
              </div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {state.contracts.filter((c) => c.status === 'active').length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Equipes Técnicas
              </div>
              <div className="mt-1 font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {state.groups.length}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigateModule('clients')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all shadow-[0_0_16px_-4px_rgba(34,211,238,0.5)]"
            >
              Gerenciar Clientes & Contratos
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateModule('admin')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-[#1E3A6A] px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0D2146] transition-colors"
            >
              Administração Geral
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 luminous-card luminous-indigo p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5" />
              Catálogo, CMDB & Analytics
            </div>
            <h4 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              Acesso Direto aos Módulos Operacionais
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Navegue diretamente pelos catálogos por empresa, mapa de infraestrutura CMDB, painel executivo de métricas ou base de conhecimento KEDB.
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onNavigateModule('catalog')}
              className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400 dark:hover:border-sky-600 transition-colors"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                Catálogo de Serviços ({state.catalog.length} itens)
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateModule('cmdb')}
              className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400 dark:hover:border-sky-600 transition-colors"
            >
              <span className="flex items-center gap-2">
                <Server className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Ativos & Dependências CMDB ({state.assets.length} ICs)
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateModule('dashboard')}
              className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400 dark:hover:border-sky-600 transition-colors"
            >
              <span className="flex items-center gap-2">
                <LayoutDashboard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Painel Executivo & Gráficos de SLA
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateModule('knowledge')}
              className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-sky-400 dark:hover:border-sky-600 transition-colors"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Base de Conhecimento & KEDB ({state.articles.length} artigos)
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
