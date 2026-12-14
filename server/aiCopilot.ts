import { GoogleGenAI, Type } from '@google/genai';
import type {
  Asset,
  ImpactLevel,
  ItsmWorkspaceState,
  KbArticle,
  PriorityLevel,
  SupportGroup,
  Ticket,
  UrgencyLevel,
} from '../src/types/itsm.ts';
import { calculateItilPriority } from '../src/utils/itil.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(getGeminiClient());
}

export interface AiTriageSuggestion {
  provider: 'gemini' | 'deterministic_itil';
  modelUsed: string;
  category: string;
  subcategory: string;
  impact: ImpactLevel;
  urgency: UrgencyLevel;
  recommendedPriority: PriorityLevel;
  recommendedGroupId: string;
  recommendedGroupName: string;
  recommendedAssetId: string | null;
  recommendedAssetTag: string | null;
  rationale: string;
}

export async function runTicketAutoTriage(params: {
  title: string;
  description: string;
  clientId?: string;
  state: ItsmWorkspaceState;
  preferDeterministic?: boolean;
}): Promise<AiTriageSuggestion> {
  const { title, description, clientId, state, preferDeterministic } = params;
  const scopedAssets = state.assets.filter(
    (a) => !clientId || !a.clientId || a.clientId === clientId
  );

  const ai = preferDeterministic ? null : getGeminiClient();

  if (ai) {
    const groupsSummary = state.groups
      .map((g) => `${g.id} (${g.name} - ${g.level})`)
      .join('; ');
    const assetsSummary = scopedAssets
      .slice(0, 25)
      .map((a) => `${a.id} [${a.tag}] ${a.name} (${a.type})`)
      .join('; ');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analise o chamado de Service Desk ITIL abaixo e recomende triagem estruturada em Português (Brasil).
Título: ${title}
Descrição: ${description}
Grupos disponíveis: ${groupsSummary}
Ativos CMDB disponíveis: ${assetsSummary}`,
      config: {
        systemInstruction:
          'Você é um arquiteto sênior de Service Desk ITIL v4. Classifique com precisão categoria, impacto, urgência, grupo responsável e ativo CMDB provável.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING },
            subcategory: { type: Type.STRING },
            impact: { type: Type.STRING },
            urgency: { type: Type.STRING },
            recommendedGroupId: { type: Type.STRING },
            recommendedAssetId: { type: Type.STRING },
            rationale: { type: Type.STRING },
          },
          required: [
            'category',
            'subcategory',
            'impact',
            'urgency',
            'recommendedGroupId',
            'rationale',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      category?: string;
      subcategory?: string;
      impact?: string;
      urgency?: string;
      recommendedGroupId?: string;
      recommendedAssetId?: string;
      rationale?: string;
    };

    const validImpacts: ImpactLevel[] = ['low', 'medium', 'high', 'enterprise'];
    const validUrgencies: UrgencyLevel[] = ['low', 'medium', 'high', 'critical'];
    const impact: ImpactLevel = validImpacts.includes(parsed.impact as ImpactLevel)
      ? (parsed.impact as ImpactLevel)
      : 'medium';
    const urgency: UrgencyLevel = validUrgencies.includes(
      parsed.urgency as UrgencyLevel
    )
      ? (parsed.urgency as UrgencyLevel)
      : 'medium';

    const grp =
      state.groups.find((g) => g.id === parsed.recommendedGroupId) ??
      state.groups[0];
    const asset =
      scopedAssets.find((a) => a.id === parsed.recommendedAssetId) ?? null;

    return {
      provider: 'gemini',
      modelUsed: 'gemini-4-hydrogen',
      category: parsed.category || 'Infraestrutura & Sistemas',
      subcategory: parsed.subcategory || 'Triagem Geral',
      impact,
      urgency,
      recommendedPriority: calculateItilPriority(impact, urgency),
      recommendedGroupId: grp.id,
      recommendedGroupName: grp.name,
      recommendedAssetId: asset?.id ?? null,
      recommendedAssetTag: asset?.tag ?? null,
      rationale:
        parsed.rationale || 'Classificação sugerida via modelo Gemini ITIL.',
    };
  }

  // Fallback determinístico honesto baseado em taxonomia ITIL + CMDB
  return deterministicTriage(title, description, scopedAssets, state.groups);
}

function deterministicTriage(
  title: string,
  description: string,
  assets: Asset[],
  groups: SupportGroup[]
): AiTriageSuggestion {
  const hay = `${title} ${description}`.toLowerCase();

  let category = 'Sistemas Corporativos';
  let subcategory = 'Aplicações & Serviços';
  let impact: ImpactLevel = 'medium';
  let urgency: UrgencyLevel = 'medium';
  let targetGroupId = groups[0]?.id ?? 'grp-n1';

  if (/mfa|vpn|acesso|senha|firewall|lgpd|tls|ssl|certificado|pam/.test(hay)) {
    category = 'Segurança & IAM';
    subcategory = /vpn|mfa/.test(hay) ? 'VPN / MFA' : 'Firewall & Certificados';
    targetGroupId = groups.find((g) => g.level === 'SecOps')?.id ?? targetGroupId;
    impact = /todos|corporativ|pix|hospital/.test(hay) ? 'enterprise' : 'high';
    urgency = /fora|bloque|crit|parada/.test(hay) ? 'high' : 'medium';
  } else if (/banco|postgres|sql|lock|erp|nf-e|nfe|faturamento|api|k8s|cluster/.test(hay)) {
    category = 'Sistemas Corporativos';
    subcategory = /postgres|banco|sql/.test(hay) ? 'Banco de Dados' : 'ERP / Middleware';
    targetGroupId = groups.find((g) => g.level === 'N3')?.id ?? targetGroupId;
    impact = /parada|lote|faturamento|pep|pacs|pix/.test(hay) ? 'enterprise' : 'high';
    urgency = /parada|indispon|timeout|crit|lento/.test(hay) ? 'critical' : 'high';
  } else if (/switch|storage|san|rack|vmware|servidor|dell|hpe|disco|latência/.test(hay)) {
    category = 'Infraestrutura & Cloud';
    subcategory = 'Servidores, Rede & Storage';
    targetGroupId = groups.find((g) => g.level === 'N2')?.id ?? targetGroupId;
    impact = 'high';
    urgency = /offline|down|falha|crit/.test(hay) ? 'high' : 'medium';
  }

  const matchedAsset =
    assets.find(
      (a) =>
        hay.includes(a.tag.toLowerCase()) ||
        a.name
          .toLowerCase()
          .split(/\s+/)
          .some((w) => w.length > 4 && hay.includes(w))
    ) ?? null;

  const grp = groups.find((g) => g.id === targetGroupId) ?? groups[0];

  return {
    provider: 'deterministic_itil',
    modelUsed: 'Motor Semântico ITIL Local',
    category,
    subcategory,
    impact,
    urgency,
    recommendedPriority: calculateItilPriority(impact, urgency),
    recommendedGroupId: grp.id,
    recommendedGroupName: grp.name,
    recommendedAssetId: matchedAsset?.id ?? null,
    recommendedAssetTag: matchedAsset?.tag ?? null,
    rationale:
      'Classificação baseada em palavras-chave técnicas, matriz Impacto × Urgência e correlação de tags CMDB.',
  };
}

export interface TicketCopilotAnalysis {
  provider: 'gemini' | 'deterministic_itil';
  modelUsed: string;
  executiveSummary: string;
  suggestedNextSteps: string[];
  recommendedArticles: Array<{ id: string; code: string; title: string; reason: string }>;
  possibleDuplicateTickets: Array<{ id: string; code: string; title: string; status: string }>;
  capaDraft: {
    rootCauseSummary: string;
    correctiveActionTitle: string;
    preventiveActionTitle: string;
  };
}

export async function runTicketCopilot(params: {
  ticket: Ticket;
  state: ItsmWorkspaceState;
  preferDeterministic?: boolean;
}): Promise<TicketCopilotAnalysis> {
  const { ticket, state, preferDeterministic } = params;

  const keywords = `${ticket.title} ${ticket.description}`
    .toLowerCase()
    .split(/[^a-zà-ú0-9]+/i)
    .filter((w) => w.length > 3);

  const scoredKb: Array<{ article: KbArticle; score: number }> = state.articles
    .map((art) => {
      const hay = `${art.title} ${art.summary} ${art.content} ${art.category}`.toLowerCase();
      const score = keywords.reduce((acc, kw) => (hay.includes(kw) ? acc + 1 : acc), 0);
      return { article: art, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const duplicates = state.tickets
    .filter((other) => {
      if (other.id === ticket.id) return false;
      const otherHay = `${other.title} ${other.description}`.toLowerCase();
      const overlap = keywords.filter((kw) => otherHay.includes(kw)).length;
      return overlap >= 2 || (ticket.assetId && other.assetId === ticket.assetId);
    })
    .slice(0, 3)
    .map((t) => ({
      id: t.id,
      code: t.code,
      title: t.title,
      status: t.status,
    }));

  const ai = preferDeterministic ? null : getGeminiClient();
  if (ai) {
    const timelineText = ticket.comments
      .slice(-8)
      .map((c) => `[${c.authorName} - ${c.isInternal ? 'Interno' : 'Público'}]: ${c.content}`)
      .join('\n');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Analise este chamado ITSM e gere um copiloto técnico objetivo em Português (Brasil).
Código: ${ticket.code} (${ticket.priority})
Título: ${ticket.title}
Descrição: ${ticket.description}
Comentários recentes:\n${timelineText || 'Sem comentários ainda.'}`,
      config: {
        systemInstruction:
          'Você é um engenheiro SRE / Service Desk N3 especialista em ITIL v4, RCA e CAPA. Responda estritamente no JSON especificado.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            suggestedNextSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            capaRootCauseSummary: { type: Type.STRING },
            capaCorrectiveActionTitle: { type: Type.STRING },
            capaPreventiveActionTitle: { type: Type.STRING },
          },
          required: [
            'executiveSummary',
            'suggestedNextSteps',
            'capaRootCauseSummary',
            'capaCorrectiveActionTitle',
            'capaPreventiveActionTitle',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      executiveSummary?: string;
      suggestedNextSteps?: string[];
      capaRootCauseSummary?: string;
      capaCorrectiveActionTitle?: string;
      capaPreventiveActionTitle?: string;
    };

    return {
      provider: 'gemini',
      modelUsed: 'gemini-4-hydrogen',
      executiveSummary:
        parsed.executiveSummary ||
        `Resumo executivo do chamado ${ticket.code} (${ticket.priority}).`,
      suggestedNextSteps:
        Array.isArray(parsed.suggestedNextSteps) && parsed.suggestedNextSteps.length > 0
          ? parsed.suggestedNextSteps.slice(0, 4)
          : ['Validar logs do ativo vinculado no CMDB e aplicar contorno KEDB.'],
      recommendedArticles: scoredKb.map((s) => ({
        id: s.article.id,
        code: s.article.code,
        title: s.article.title,
        reason: `${s.score} termos técnicos em comum`,
      })),
      possibleDuplicateTickets: duplicates,
      capaDraft: {
        rootCauseSummary:
          parsed.capaRootCauseSummary ||
          `Análise preliminar de causa raiz para ${ticket.title}.`,
        correctiveActionTitle:
          parsed.capaCorrectiveActionTitle ||
          `Mitigar erro imediato em ${ticket.category}`,
        preventiveActionTitle:
          parsed.capaPreventiveActionTitle ||
          `Implementar alerta preventivo e runbook para ${ticket.subcategory}`,
      },
    };
  }

  const asset = state.assets.find((a) => a.id === ticket.assetId);
  const lastComment = ticket.comments[ticket.comments.length - 1];
  return {
    provider: 'deterministic_itil',
    modelUsed: 'Motor Determinístico ITIL / KEDB',
    executiveSummary: `${ticket.code} (${ticket.priority} · ${ticket.category}) aberto com ${ticket.comments.length} interações registradas.${asset ? ` Ativo impactado: ${asset.tag} (${asset.name}).` : ''}${lastComment ? ` Última atualização por ${lastComment.authorName}: "${lastComment.content.slice(0, 120)}".` : ''}`,
    suggestedNextSteps: [
      asset
        ? `Inspecionar telemetria e runbooks do ativo ${asset.tag} (${asset.ipOrEndpoint}).`
        : 'Vincular o IC / ativo CMDB afetado para cálculo de raio de impacto.',
      scoredKb.length > 0
        ? `Aplicar procedimento do artigo ${scoredKb[0].article.code}: ${scoredKb[0].article.title}.`
        : 'Consultar erros conhecidos (KEDB) relacionados antes de escalonar para N3.',
      ticket.priority === 'P1' || ticket.priority === 'P2'
        ? 'Preparar rascunho de CAPA / Postmortem após estabilização.'
        : 'Confirmar validação funcional junto ao solicitante antes de resolver.',
    ],
    recommendedArticles: scoredKb.map((s) => ({
      id: s.article.id,
      code: s.article.code,
      title: s.article.title,
      reason: `${s.score} correspondências com os sintomas relatados`,
    })),
    possibleDuplicateTickets: duplicates,
    capaDraft: {
      rootCauseSummary: `Falha identificada em ${ticket.category} (${ticket.subcategory})${asset ? ` impactando o ativo ${asset.tag}` : ''}: ${ticket.description.slice(0, 180)}`,
      correctiveActionTitle: `Aplicar correção definitiva e validar estabilidade em ${asset?.tag ?? ticket.subcategory}`,
      preventiveActionTitle: `Atualizar monitoração proativa e playbook automático para evitar recorrência de ${ticket.code}`,
    },
  };
}
