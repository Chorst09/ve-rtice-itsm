import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createInitialSeedState } from '../data/seedData';
import type {
  AccessReviewItem,
  AppNotification,
  Asset,
  AutomationRule,
  BillingModel,
  CapaActionItem,
  CatalogItem,
  ChangeRecord,
  ChangeStage,
  ClientCompany,
  ClientContract,
  ClientStatus,
  CriticalChangePayload,
  DatacenterRack,
  EmailAlertLog,
  EmailAlertRule,
  FeedPost,
  FeedPostType,
  GovernanceAuditEntry,
  GovernanceEvidence,
  GovernanceFlowType,
  GovernanceProcess,
  GovernanceProcessDiagram,
  GovernanceRiskLevel,
  GovernanceStatus,
  ImpactLevel,
  ItsmWorkspaceState,
  KbArticle,
  MacroTemplate,
  MonitoringEvent,
  OnCallShift,
  PolicyExceptionPayload,
  PriorityLevel,
  ProblemRecord,
  ServiceTierLevel,
  SlaPolicy,
  SoftwareLicense,
  SslCertificateRecord,
  StatusServiceComponent,
  SupportGroup,
  Ticket,
  TicketChannel,
  TicketStatus,
  TicketType,
  UrgencyLevel,
  UserProfile,
} from '../types/itsm';
import {
  buildSlaPoliciesForTier,
  calculateItilPriority,
  computeSlaDates,
  GOVERNANCE_STATUS_LABELS,
  TICKET_STATUS_LABELS,
} from '../utils/itil';
import {
  buildApprovalsForFlow,
  createAuditEntry,
  sweepExpiredProcesses,
  validateApprovalVote,
  validateGovernanceTransition,
} from '../services/governanceWorkflow';
import { evaluatePlaybookSweep } from '../services/playbookEngine';

const STORAGE_KEY = 'vertice_itsm_workspace_v1';

export interface PresenceViewer {
  clientId: string;
  userId: string;
  userName: string;
  userRole: string;
  ticketId: string;
  joinedAt: string;
}

interface CreateTicketInput {
  type: TicketType;
  title: string;
  description: string;
  impact: ImpactLevel;
  urgency: UrgencyLevel;
  category: string;
  subcategory: string;
  requesterId: string;
  clientId?: string;
  contractId?: string | null;
  assigneeId?: string | null;
  groupId?: string;
  assetId?: string | null;
  channel?: TicketChannel;
  priorityOverride?: PriorityLevel;
}

interface CreateClientInput {
  name: string;
  legalName: string;
  cnpj: string;
  segment: string;
  serviceTier: ServiceTierLevel;
  status: ClientStatus;
  accountManagerName: string;
  primaryContactEmail: string;
  supportHours: string;
  notes: string;
  dedicatedGroupIds?: string[];
  initialContractTitle: string;
  billingModel: BillingModel;
  monthlyFeeBrl: number;
  includedHoursPerMonth: number;
  extraHourRateBrl: number;
  contractStartDate?: string;
  contractEndDate?: string;
  contractAutoRenew?: boolean;
  customSlaPolicies?: SlaPolicy[];
  initialCatalogItems?: Array<Omit<CatalogItem, 'id' | 'clientId'>>;
  initialUsers?: Array<{
    name: string;
    email: string;
    department: string;
    jobTitle: string;
    vip?: boolean;
  }>;
}

interface CreateClientUserInput {
  clientId: string;
  name: string;
  email: string;
  department: string;
  jobTitle: string;
  vip?: boolean;
}

interface CreateClientContractInput {
  clientId: string;
  title: string;
  serviceTier: ServiceTierLevel;
  billingModel: BillingModel;
  monthlyFeeBrl: number;
  includedHoursPerMonth: number;
  extraHourRateBrl: number;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  serviceLevelsSummary: string;
}

export interface CreateGovernanceProcessInput {
  flowType: GovernanceFlowType;
  title: string;
  description: string;
  riskLevel: GovernanceRiskLevel;
  clientId: string;
  ownerGroupId: string;
  assigneeId: string | null;
  linkedTicketId?: string | null;
  linkedChangeId?: string | null;
  linkedProblemId?: string | null;
  affectedAssetIds: string[];
  justification: string;
  exceptionData?: PolicyExceptionPayload;
  accessReviewCycle?: string;
  accessReviewDueDate?: string;
  accessReviewItems?: Array<
    Omit<AccessReviewItem, 'id' | 'decision' | 'linkedRemediationTicketId'>
  >;
  capaOriginType?: 'incident_p1' | 'change_failure' | 'audit_finding' | 'problem';
  capaOriginReference?: string;
  capaRootCauseSummary?: string;
  capaDueDate?: string;
  capaActionItems?: Array<Omit<CapaActionItem, 'id' | 'status'>>;
  criticalChangeData?: CriticalChangePayload;
}

export interface GovernanceActionResult {
  ok: boolean;
  error?: string;
}

interface ItsmContextValue {
  state: ItsmWorkspaceState;
  activeUser: UserProfile;
  nowMs: number;
  setActiveUserId: (userId: string) => void;
  setActiveClientFilter: (clientId: string | 'all') => void;
  createClientCompany: (input: CreateClientInput) => ClientCompany;
  updateClientCompany: (
    clientId: string,
    patch: Partial<ClientCompany>
  ) => void;
  deleteClientCompany: (clientId: string) => void;
  createClientUser: (input: CreateClientUserInput) => UserProfile;
  createUserProfile: (input: Omit<UserProfile, 'id'>) => UserProfile;
  updateUserProfile: (userId: string, patch: Partial<UserProfile>) => void;
  deleteUserProfile: (userId: string) => void;
  createSupportGroup: (input: Omit<SupportGroup, 'id'>) => SupportGroup;
  updateSupportGroup: (groupId: string, patch: Partial<SupportGroup>) => void;
  createClientContract: (input: CreateClientContractInput) => ClientContract;
  updateClientContract: (
    contractId: string,
    patch: Partial<ClientContract>
  ) => void;
  deleteClientContract: (contractId: string) => void;
  updateContractSlaPolicy: (
    contractId: string,
    priority: PriorityLevel,
    patch: Partial<SlaPolicy>
  ) => void;
  applyTierSlaPresetToContract: (
    contractId: string,
    tier: ServiceTierLevel
  ) => void;
  createCatalogItem: (input: Omit<CatalogItem, 'id'>) => CatalogItem;
  updateCatalogItem: (itemId: string, patch: Partial<CatalogItem>) => void;
  deleteCatalogItem: (itemId: string) => void;
  createTicket: (input: CreateTicketInput) => Ticket;
  updateTicket: (
    ticketId: string,
    patch: Partial<
      Pick<
        Ticket,
        | 'status'
        | 'impact'
        | 'urgency'
        | 'priority'
        | 'assigneeId'
        | 'groupId'
        | 'assetId'
        | 'title'
        | 'description'
        | 'relatedProblemId'
        | 'relatedChangeId'
      >
    >,
    auditDetail?: string
  ) => void;
  addTicketComment: (ticketId: string, content: string, isInternal: boolean) => void;
  addTicketTask: (ticketId: string, title: string) => void;
  toggleTicketTask: (ticketId: string, taskId: string) => void;
  promoteTicketToProblem: (ticketId: string) => ProblemRecord | null;
  createRack: (rack: Omit<DatacenterRack, 'id'>) => DatacenterRack;
  updateRack: (rackId: string, patch: Partial<DatacenterRack>) => void;
  deleteRack: (rackId: string) => void;
  createAsset: (asset: Omit<Asset, 'id'>) => Asset;
  updateAsset: (assetId: string, patch: Partial<Asset>) => void;
  deleteAsset: (assetId: string) => void;
  createChange: (
    input: Omit<ChangeRecord, 'id' | 'code' | 'createdAt' | 'cabApprovals' | 'stage'>
  ) => ChangeRecord;
  voteCabChange: (
    changeId: string,
    decision: 'approved' | 'rejected',
    comment?: string
  ) => void;
  advanceChangeStage: (changeId: string, nextStage: ChangeStage) => void;
  createProblem: (
    input: Omit<ProblemRecord, 'id' | 'code' | 'createdAt'>
  ) => ProblemRecord;
  updateProblem: (problemId: string, patch: Partial<ProblemRecord>) => void;
  createArticle: (
    input: Omit<KbArticle, 'id' | 'code' | 'updatedAt' | 'views' | 'helpfulCount'>
  ) => KbArticle;
  incrementArticleView: (articleId: string) => void;
  markArticleHelpful: (articleId: string) => void;
  updateSlaPolicy: (priority: PriorityLevel, patch: Partial<SlaPolicy>) => void;
  toggleAutomationRule: (ruleId: string) => void;
  createAutomationRule: (
    input: Omit<AutomationRule, 'id' | 'executionsCount'>
  ) => void;
  deleteAutomationRule: (ruleId: string) => void;
  createMacroTemplate: (input: Omit<MacroTemplate, 'id'>) => MacroTemplate;
  updateMacroTemplate: (macroId: string, patch: Partial<MacroTemplate>) => void;
  deleteMacroTemplate: (macroId: string) => void;
  toggleShift: () => void;
  toggleTicketTimer: (ticketId: string) => void;
  createFeedPost: (input: {
    type: FeedPostType;
    title: string;
    content: string;
    pinned?: boolean;
    linkedTicketId?: string | null;
  }) => void;
  toggleFeedLike: (postId: string) => void;
  updateEmailAlertRule: (
    ruleId: string,
    patch: Partial<Pick<EmailAlertRule, 'enabled' | 'recipientEmail'>>
  ) => void;
  recordEmailAlertLog: (
    log: Omit<EmailAlertLog, 'id'>,
    ticketId?: string
  ) => void;
  createGovernanceProcess: (
    input: CreateGovernanceProcessInput
  ) => GovernanceProcess;
  transitionGovernanceProcess: (
    processId: string,
    nextStatus: GovernanceStatus,
    justification: string,
    evidenceIds?: string[]
  ) => GovernanceActionResult;
  voteGovernanceApproval: (
    processId: string,
    approvalId: string,
    decision: 'approved' | 'rejected',
    justification: string
  ) => GovernanceActionResult;
  decideAccessReviewItem: (
    processId: string,
    itemId: string,
    decision: AccessReviewItem['decision'],
    justification: string,
    createRemediationTicket?: boolean
  ) => GovernanceActionResult;
  updateCapaActionStatus: (
    processId: string,
    actionId: string,
    status: CapaActionItem['status'],
    justification?: string
  ) => GovernanceActionResult;
  addGovernanceEvidence: (
    processId: string,
    evidence: Omit<GovernanceEvidence, 'id' | 'uploadedById' | 'uploadedByName' | 'uploadedAt'>,
    justification: string
  ) => GovernanceEvidence | null;
  createGovernanceDiagram: (
    input: Omit<GovernanceProcessDiagram, 'id' | 'code' | 'updatedAt'>
  ) => GovernanceProcessDiagram;
  updateGovernanceDiagram: (
    diagramId: string,
    patch: Partial<GovernanceProcessDiagram>,
    auditNote?: string
  ) => void;
  deleteGovernanceDiagram: (diagramId: string) => void;
  resetDemoData: () => void;
  exportWorkspaceJson: () => string;
  importWorkspaceJson: (rawJson: string) => boolean;
  // Pilares 1-6: Persistência real, Auth, Tempo Real, Omnichannel, Observabilidade, ITAM, CSAT, Status & Plantão
  wsConnected: boolean;
  serverSyncStatus: 'synced' | 'saving' | 'offline';
  geminiConfigured: boolean;
  onlineViewersByTicket: Record<string, PresenceViewer[]>;
  sendTicketPresence: (ticketId: string | null) => void;
  switchAuthenticatedUser: (userId: string) => Promise<void>;
  submitTicketCsat: (
    ticketId: string,
    rating: 1 | 2 | 3 | 4 | 5,
    comment: string
  ) => void;
  runPlaybookSweepNow: () => number;
  triggerInboundEmailWebhook: (payload: {
    fromEmail: string;
    subject: string;
    body: string;
  }) => Promise<{ ok: boolean; message: string }>;
  triggerChatOpsCommand: (payload: {
    provider: 'Microsoft Teams' | 'Slack' | 'WhatsApp Business';
    channelName?: string;
    command: string;
  }) => Promise<{ ok: boolean; message: string }>;
  triggerMonitoringIngest: (payload: {
    source: MonitoringEvent['source'];
    assetIdOrTag: string;
    metricName: string;
    metricValue: string;
    severity: MonitoringEvent['severity'];
    message: string;
    cpuPct?: number;
    tempC?: number;
    autoCreateIncident?: boolean;
  }) => Promise<{ ok: boolean; message: string }>;
  addSoftwareLicense: (
    input: Omit<SoftwareLicense, 'id'>
  ) => SoftwareLicense;
  addSslCertificate: (
    input: Omit<SslCertificateRecord, 'id'>
  ) => SslCertificateRecord;
  importDiscoveredAssets: (assets: Array<Omit<Asset, 'id'>>) => number;
  createOnCallShift: (input: Omit<OnCallShift, 'id'>) => OnCallShift;
  updateStatusComponent: (
    componentId: string,
    status: StatusServiceComponent['status']
  ) => void;
  toggleChatOpsConnector: (connectorId: string) => void;
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  uploadEvidenceFileToServer: (file: File) => Promise<{
    fileName: string;
    mimeType: string;
    sizeLabel: string;
    sha256Hash: string;
    summaryOrUrl: string;
  } | null>;
}

const ItsmContext = createContext<ItsmContextValue | null>(null);

function loadPersistedState(): ItsmWorkspaceState {
  const seed = createInitialSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as Partial<ItsmWorkspaceState>;
    if (
      parsed &&
      Array.isArray(parsed.tickets) &&
      Array.isArray(parsed.assets) &&
      Array.isArray(parsed.users)
    ) {
      const mergedClients =
        Array.isArray(parsed.clients) && parsed.clients.length > 0
          ? parsed.clients.map((c) => ({
              ...c,
              dedicatedGroupIds:
                Array.isArray(c.dedicatedGroupIds) &&
                c.dedicatedGroupIds.length > 0
                  ? c.dedicatedGroupIds
                  : ['grp-n1'],
            }))
          : seed.clients;
      const mergedContracts =
        Array.isArray(parsed.contracts) && parsed.contracts.length > 0
          ? parsed.contracts
          : seed.contracts;
      const defaultClientId = mergedClients[0]?.id ?? 'cli-bandeirantes';
      const defaultContractId =
        mergedContracts.find((c) => c.clientId === defaultClientId)?.id ??
        mergedContracts[0]?.id ??
        null;

      const seedAssetsById = new Map(seed.assets.map((a) => [a.id, a]));
      const existingIds = new Set(parsed.assets.map((a) => a.id));
      const hydratedAssets = parsed.assets.map((a) => {
        const seedCounterpart = seedAssetsById.get(a.id);
        if (!seedCounterpart) return a;
        return {
          ...seedCounterpart,
          ...a,
          type:
            a.id === 'ast-fw-core' && a.type === 'network'
              ? 'firewall'
              : a.type,
          rackId: a.rackId ?? seedCounterpart.rackId,
          rackZone: a.rackZone ?? seedCounterpart.rackZone,
          uPosition: a.uPosition ?? seedCounterpart.uPosition,
          uHeight: a.uHeight ?? seedCounterpart.uHeight,
          powerWatts: a.powerWatts ?? seedCounterpart.powerWatts,
          tempC: a.tempC ?? seedCounterpart.tempC,
          cpuPct: a.cpuPct ?? seedCounterpart.cpuPct,
          portsInfo: a.portsInfo ?? seedCounterpart.portsInfo,
          hardwareModel: a.hardwareModel ?? seedCounterpart.hardwareModel,
          hostname: a.hostname ?? seedCounterpart.hostname,
          managementUrl: a.managementUrl ?? seedCounterpart.managementUrl,
          domainOrVrf: a.domainOrVrf ?? seedCounterpart.domainOrVrf,
          networkInterfaces:
            Array.isArray(a.networkInterfaces) && a.networkInterfaces.length > 0
              ? a.networkInterfaces
              : seedCounterpart.networkInterfaces,
          accessPolicies:
            Array.isArray(a.accessPolicies) && a.accessPolicies.length > 0
              ? a.accessPolicies
              : seedCounterpart.accessPolicies,
          hostedApps:
            Array.isArray(a.hostedApps) && a.hostedApps.length > 0
              ? a.hostedApps
              : seedCounterpart.hostedApps,
        };
      });
      const missingSeedAssets = seed.assets.filter((s) => !existingIds.has(s.id));
      const mergedAssets =
        missingSeedAssets.length > 0
          ? [...hydratedAssets, ...missingSeedAssets]
          : hydratedAssets;

      const parsedRacks = Array.isArray(parsed.racks) ? parsed.racks : [];
      const existingRackIds = new Set(parsedRacks.map((r) => r.id));
      const missingSeedRacks = seed.racks.filter(
        (r) => !existingRackIds.has(r.id)
      );
      const mergedRacks =
        parsedRacks.length > 0
          ? [...parsedRacks, ...missingSeedRacks]
          : seed.racks;

      return {
        ...seed,
        ...parsed,
        activeClientFilter: parsed.activeClientFilter ?? 'all',
        clients: mergedClients,
        contracts: mergedContracts,
        racks: mergedRacks,
        assets: mergedAssets,
        feedPosts: Array.isArray(parsed.feedPosts)
          ? parsed.feedPosts
          : seed.feedPosts,
        shiftStartedAt:
          parsed.shiftStartedAt !== undefined
            ? parsed.shiftStartedAt
            : seed.shiftStartedAt,
        shiftAccumulatedSeconds: parsed.shiftAccumulatedSeconds ?? 0,
        emailAlertRules: Array.isArray(parsed.emailAlertRules)
          ? parsed.emailAlertRules
          : seed.emailAlertRules,
        emailAlertLogs: Array.isArray(parsed.emailAlertLogs)
          ? parsed.emailAlertLogs
          : seed.emailAlertLogs,
        ...(() => {
          const baseProcesses =
            Array.isArray(parsed.governanceProcesses) &&
            parsed.governanceProcesses.length > 0
              ? parsed.governanceProcesses
              : seed.governanceProcesses;
          const baseLogs =
            Array.isArray(parsed.governanceAuditLogs) &&
            parsed.governanceAuditLogs.length > 0
              ? parsed.governanceAuditLogs
              : seed.governanceAuditLogs;
          const swept = sweepExpiredProcesses(baseProcesses, baseLogs);
          return {
            governanceProcesses: swept.processes,
            governanceAuditLogs: [...swept.addedLogs, ...baseLogs],
            governanceDiagrams:
              Array.isArray(parsed.governanceDiagrams) &&
              parsed.governanceDiagrams.length > 0
                ? parsed.governanceDiagrams
                : seed.governanceDiagrams,
          };
        })(),
        tickets: parsed.tickets.map((t) => ({
          ...t,
          clientId: t.clientId ?? defaultClientId,
          contractId:
            t.contractId !== undefined ? t.contractId : defaultContractId,
          timeSpentSeconds: t.timeSpentSeconds ?? 0,
          activeTimerStartedAt: t.activeTimerStartedAt ?? null,
          slaPausedAt: t.slaPausedAt ?? null,
          slaPausedSeconds: t.slaPausedSeconds ?? 0,
        })),
        softwareLicenses: Array.isArray(parsed.softwareLicenses)
          ? parsed.softwareLicenses
          : seed.softwareLicenses,
        sslCertificates: Array.isArray(parsed.sslCertificates)
          ? parsed.sslCertificates
          : seed.sslCertificates,
        monitoringEvents: Array.isArray(parsed.monitoringEvents)
          ? parsed.monitoringEvents
          : seed.monitoringEvents,
        onCallShifts: Array.isArray(parsed.onCallShifts)
          ? parsed.onCallShifts
          : seed.onCallShifts,
        statusComponents: Array.isArray(parsed.statusComponents)
          ? parsed.statusComponents
          : seed.statusComponents,
        chatOpsConnectors: Array.isArray(parsed.chatOpsConnectors)
          ? parsed.chatOpsConnectors
          : seed.chatOpsConnectors,
        notifications: Array.isArray(parsed.notifications)
          ? parsed.notifications
          : seed.notifications,
      };
    }
  } catch {
    // Fallback para seed padrão se o storage estiver corrompido
  }
  return seed;
}

export function ItsmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ItsmWorkspaceState>(loadPersistedState);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [wsConnected, setWsConnected] = useState(false);
  const [serverSyncStatus, setServerSyncStatus] = useState<'synced' | 'saving' | 'offline'>('synced');
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [onlineViewersByTicket, setOnlineViewersByTicket] = useState<
    Record<string, PresenceViewer[]>
  >({});

  const tabIdRef = useRef<string>(
    `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const wsRef = useRef<WebSocket | null>(null);
  const hydratedFromServerRef = useRef(false);
  const skipNextServerSaveRef = useRef(false);
  const currentPresenceTicketRef = useRef<string | null>(null);

  const activeUser = useMemo(() => {
    return (
      state.users.find((u) => u.id === state.activeUserId) ?? state.users[0]
    );
  }, [state.users, state.activeUserId]);

  // Hidratação inicial do servidor + sessão autenticada
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [sessionRes, wsRes] = await Promise.all([
          fetch('/api/auth/session'),
          fetch('/api/workspace'),
        ]);
        if (sessionRes.ok) {
          const sessionJson = (await sessionRes.json()) as {
            geminiConfigured?: boolean;
          };
          if (!cancelled) {
            setGeminiConfigured(Boolean(sessionJson.geminiConfigured));
          }
        }
        if (wsRes.ok) {
          const data = (await wsRes.json()) as {
            state?: ItsmWorkspaceState;
            presenceByTicket?: Record<string, PresenceViewer[]>;
            geminiConfigured?: boolean;
          };
          if (!cancelled && data.state && Array.isArray(data.state.tickets)) {
            skipNextServerSaveRef.current = true;
            setState((prev) => ({
              ...prev,
              ...data.state,
            }));
            if (data.presenceByTicket) {
              setOnlineViewersByTicket(data.presenceByTicket);
            }
            if (data.geminiConfigured !== undefined) {
              setGeminiConfigured(Boolean(data.geminiConfigured));
            }
          }
        }
      } catch {
        if (!cancelled) setServerSyncStatus('offline');
      } finally {
        hydratedFromServerRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persistência local (cache) + sincronização debounced com backend real (/api/workspace)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignora erro de cota de storage
    }

    if (!hydratedFromServerRef.current) return;
    if (skipNextServerSaveRef.current) {
      skipNextServerSaveRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        setServerSyncStatus('saving');
        const resp = await fetch('/api/workspace', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            state,
            clientTabId: tabIdRef.current,
          }),
        });
        setServerSyncStatus(resp.ok ? 'synced' : 'offline');
      } catch {
        setServerSyncStatus('offline');
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [state]);

  // Conexão WebSocket para tempo real, presença em chamados e notificações push
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (closed || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
        socket.send(
          JSON.stringify({
            type: 'identify',
            userId: activeUser.id,
            userName: activeUser.name,
            userRole: activeUser.jobTitle,
          })
        );
        if (currentPresenceTicketRef.current) {
          socket.send(
            JSON.stringify({
              type: 'presence:join',
              userId: activeUser.id,
              userName: activeUser.name,
              userRole: activeUser.jobTitle,
              ticketId: currentPresenceTicketRef.current,
            })
          );
        }
      };

      socket.onmessage = async (event) => {
        try {
          const msg = JSON.parse(event.data) as {
            type?: string;
            clientTabId?: string | null;
            presenceByTicket?: Record<string, PresenceViewer[]>;
          };

          if (
            (msg.type === 'connected' || msg.type === 'presence:update') &&
            msg.presenceByTicket
          ) {
            setOnlineViewersByTicket(msg.presenceByTicket);
          }

          if (
            msg.type === 'workspace:updated' &&
            msg.clientTabId !== tabIdRef.current
          ) {
            const wsRes = await fetch('/api/workspace');
            if (wsRes.ok) {
              const data = (await wsRes.json()) as {
                state?: ItsmWorkspaceState;
              };
              if (data.state && Array.isArray(data.state.tickets)) {
                skipNextServerSaveRef.current = true;
                setState((prev) => ({
                  ...prev,
                  ...data.state,
                }));
              }
            }
          }
        } catch {
          // ignore malformed ws message
        }
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const sendTicketPresence = useCallback(
    (ticketId: string | null) => {
      currentPresenceTicketRef.current = ticketId;
      const socket = wsRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      if (ticketId) {
        socket.send(
          JSON.stringify({
            type: 'presence:join',
            userId: activeUser.id,
            userName: activeUser.name,
            userRole: activeUser.jobTitle,
            ticketId,
          })
        );
      } else {
        socket.send(JSON.stringify({ type: 'presence:leave' }));
      }
    },
    [activeUser.id, activeUser.name, activeUser.jobTitle]
  );

  const hasRunningTimer =
    Boolean(state.shiftStartedAt) ||
    state.tickets.some((t) => Boolean(t.activeTimerStartedAt));

  useEffect(() => {
    const intervalMs = hasRunningTimer ? 1000 : 30_000;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [hasRunningTimer]);

  const setActiveUserId = (userId: string) => {
    setState((prev) => ({ ...prev, activeUserId: userId }));
    void switchAuthenticatedUser(userId);
  };

  const switchAuthenticatedUser = async (userId: string) => {
    setState((prev) => ({ ...prev, activeUserId: userId }));
    const target = state.users.find((u) => u.id === userId);
    if (target && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'identify',
          userId: target.id,
          userName: target.name,
          userRole: target.jobTitle,
        })
      );
    }
    try {
      await fetch('/api/auth/switch-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
    } catch {
      // fallback silencioso
    }
  };

  const setActiveClientFilter = (clientId: string | 'all') => {
    setState((prev) => ({ ...prev, activeClientFilter: clientId }));
  };

  const createClientCompany = (input: CreateClientInput): ClientCompany => {
    const nowIso = new Date().toISOString();
    const baseTs = Date.now();
    const nextIdx = state.clients.length + 1;
    const clientId = `cli-${baseTs}`;
    const code = `CLI-${String(nextIdx).padStart(3, '0')}`;

    const newClient: ClientCompany = {
      id: clientId,
      code,
      name: input.name.trim(),
      legalName: input.legalName.trim() || input.name.trim(),
      cnpj: input.cnpj.trim(),
      segment: input.segment.trim() || 'Tecnologia & Serviços',
      serviceTier: input.serviceTier,
      status: input.status,
      accountManagerName: input.accountManagerName.trim() || activeUser.name,
      primaryContactEmail: input.primaryContactEmail.trim(),
      supportHours: input.supportHours.trim() || '24x7x365',
      dedicatedGroupIds:
        input.dedicatedGroupIds && input.dedicatedGroupIds.length > 0
          ? input.dedicatedGroupIds
          : [state.groups[0]?.id ?? 'grp-n1'],
      notes: input.notes.trim(),
      createdAt: nowIso,
    };

    const today = input.contractStartDate || nowIso.slice(0, 10);
    const nextYear =
      input.contractEndDate ||
      new Date(Date.now() + 365 * 24 * 3600_000).toISOString().slice(0, 10);

    const initialContract: ClientContract = {
      id: `ctr-${baseTs}`,
      clientId,
      code: `CTR-2026-${String(state.contracts.length + 1).padStart(3, '0')}`,
      title:
        input.initialContractTitle.trim() ||
        `Contrato Service Desk · ${newClient.name}`,
      serviceTier: input.serviceTier,
      billingModel: input.billingModel,
      monthlyFeeBrl: Number(input.monthlyFeeBrl) || 0,
      includedHoursPerMonth: Number(input.includedHoursPerMonth) || 40,
      consumedHoursBaseline: 0,
      extraHourRateBrl: Number(input.extraHourRateBrl) || 180,
      startDate: today,
      endDate: nextYear,
      autoRenew:
        input.contractAutoRenew !== undefined ? input.contractAutoRenew : true,
      status: 'active',
      serviceLevelsSummary: `${input.serviceTier} · ${newClient.supportHours}`,
      slaPolicies:
        input.customSlaPolicies && input.customSlaPolicies.length > 0
          ? input.customSlaPolicies
          : buildSlaPoliciesForTier(input.serviceTier),
    };

    const newCatalogItems: CatalogItem[] = (input.initialCatalogItems ?? []).map(
      (item, idx) => ({
        ...item,
        id: `cat-${baseTs}-${idx}`,
        clientId,
      })
    );

    const newUsers: UserProfile[] = (input.initialUsers ?? []).map(
      (usr, idx) => ({
        id: `usr-${baseTs}-${idx}`,
        name: usr.name.trim(),
        email: usr.email.trim().toLowerCase(),
        department: usr.department.trim() || 'Operações',
        jobTitle: usr.jobTitle.trim() || 'Solicitante',
        role: 'requester',
        clientId,
        vip: Boolean(usr.vip),
      })
    );

    setState((prev) => ({
      ...prev,
      clients: [newClient, ...prev.clients],
      contracts: [initialContract, ...prev.contracts],
      catalog: [...newCatalogItems, ...prev.catalog],
      users: [...prev.users, ...newUsers],
    }));

    return newClient;
  };

  const updateClientCompany = (
    clientId: string,
    patch: Partial<ClientCompany>
  ) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((c) =>
        c.id === clientId ? { ...c, ...patch } : c
      ),
    }));
  };

  const deleteClientCompany = (clientId: string) => {
    setState((prev) => ({
      ...prev,
      activeClientFilter:
        prev.activeClientFilter === clientId ? 'all' : prev.activeClientFilter,
      clients: prev.clients.filter((c) => c.id !== clientId),
      contracts: prev.contracts.filter((ctr) => ctr.clientId !== clientId),
      catalog: prev.catalog.filter((item) => item.clientId !== clientId),
      users: prev.users.map((u) =>
        u.clientId === clientId ? { ...u, clientId: null } : u
      ),
    }));
  };

  const createClientUser = (input: CreateClientUserInput): UserProfile => {
    const created: UserProfile = {
      id: `usr-${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      department: input.department.trim() || 'Operações',
      jobTitle: input.jobTitle.trim() || 'Colaborador',
      role: 'requester',
      clientId: input.clientId,
      vip: Boolean(input.vip),
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, created],
    }));
    return created;
  };

  const createUserProfile = (input: Omit<UserProfile, 'id'>): UserProfile => {
    const created: UserProfile = {
      ...input,
      id: `usr-${Date.now()}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      department: input.department.trim() || 'Operações',
      jobTitle: input.jobTitle.trim() || 'Analista',
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, created],
    }));
    return created;
  };

  const updateUserProfile = (
    userId: string,
    patch: Partial<UserProfile>
  ) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId ? { ...u, ...patch } : u
      ),
    }));
  };

  const deleteUserProfile = (userId: string) => {
    setState((prev) => {
      if (prev.activeUserId === userId) return prev;
      return {
        ...prev,
        users: prev.users.filter((u) => u.id !== userId),
      };
    });
  };

  const createSupportGroup = (
    input: Omit<SupportGroup, 'id'>
  ): SupportGroup => {
    const created: SupportGroup = {
      ...input,
      id: `grp-${Date.now()}`,
    };
    setState((prev) => ({
      ...prev,
      groups: [...prev.groups, created],
    }));
    return created;
  };

  const updateSupportGroup = (
    groupId: string,
    patch: Partial<SupportGroup>
  ) => {
    setState((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, ...patch } : g
      ),
    }));
  };

  const createClientContract = (
    input: CreateClientContractInput
  ): ClientContract => {
    const created: ClientContract = {
      id: `ctr-${Date.now()}`,
      clientId: input.clientId,
      code: `CTR-2026-${String(state.contracts.length + 1).padStart(3, '0')}`,
      title: input.title.trim(),
      serviceTier: input.serviceTier,
      billingModel: input.billingModel,
      monthlyFeeBrl: Number(input.monthlyFeeBrl) || 0,
      includedHoursPerMonth: Number(input.includedHoursPerMonth) || 40,
      consumedHoursBaseline: 0,
      extraHourRateBrl: Number(input.extraHourRateBrl) || 180,
      startDate: input.startDate,
      endDate: input.endDate,
      autoRenew: input.autoRenew,
      status: 'active',
      serviceLevelsSummary:
        input.serviceLevelsSummary.trim() || `${input.serviceTier}`,
      slaPolicies: buildSlaPoliciesForTier(input.serviceTier),
    };
    setState((prev) => ({
      ...prev,
      contracts: [created, ...prev.contracts],
    }));
    return created;
  };

  const updateClientContract = (
    contractId: string,
    patch: Partial<ClientContract>
  ) => {
    setState((prev) => ({
      ...prev,
      contracts: prev.contracts.map((ctr) =>
        ctr.id === contractId ? { ...ctr, ...patch } : ctr
      ),
    }));
  };

  const deleteClientContract = (contractId: string) => {
    setState((prev) => ({
      ...prev,
      contracts: prev.contracts.filter((ctr) => ctr.id !== contractId),
    }));
  };

  const updateContractSlaPolicy = (
    contractId: string,
    priority: PriorityLevel,
    patch: Partial<SlaPolicy>
  ) => {
    setState((prev) => ({
      ...prev,
      contracts: prev.contracts.map((ctr) =>
        ctr.id === contractId
          ? {
              ...ctr,
              slaPolicies: ctr.slaPolicies.map((pol) =>
                pol.priority === priority ? { ...pol, ...patch } : pol
              ),
            }
          : ctr
      ),
    }));
  };

  const applyTierSlaPresetToContract = (
    contractId: string,
    tier: ServiceTierLevel
  ) => {
    setState((prev) => ({
      ...prev,
      contracts: prev.contracts.map((ctr) =>
        ctr.id === contractId
          ? {
              ...ctr,
              serviceTier: tier,
              slaPolicies: buildSlaPoliciesForTier(tier),
            }
          : ctr
      ),
    }));
  };

  const createCatalogItem = (input: Omit<CatalogItem, 'id'>): CatalogItem => {
    const created: CatalogItem = {
      ...input,
      id: `cat-${Date.now()}`,
    };
    setState((prev) => ({
      ...prev,
      catalog: [created, ...prev.catalog],
    }));
    return created;
  };

  const updateCatalogItem = (
    itemId: string,
    patch: Partial<CatalogItem>
  ) => {
    setState((prev) => ({
      ...prev,
      catalog: prev.catalog.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item
      ),
    }));
  };

  const deleteCatalogItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      catalog: prev.catalog.filter((item) => item.id !== itemId),
    }));
  };

  const createTicket = (input: CreateTicketInput): Ticket => {
    const nowIso = new Date().toISOString();
    const prefixMap: Record<TicketType, string> = {
      incident: 'INC',
      request: 'REQ',
      problem: 'PRB',
      change: 'CHG',
    };
    const prefix = prefixMap[input.type];
    const nextNum = 150 + state.tickets.length + 1;
    const code = `${prefix}-2026-${String(nextNum).padStart(4, '0')}`;

    let priority: PriorityLevel =
      input.priorityOverride ??
      calculateItilPriority(input.impact, input.urgency);
    let targetGroupId = input.groupId ?? state.groups[0].id;
    const appliedRules: string[] = [];

    // Avaliar regras de automação ativas
    const updatedAutomations = state.automations.map((rule) => {
      if (!rule.active) return rule;
      const needle = rule.conditionValue.toLowerCase();
      const matched =
        (rule.conditionField === 'category' &&
          input.category.toLowerCase().includes(needle)) ||
        (rule.conditionField === 'channel' &&
          (input.channel ?? 'Portal').toLowerCase() === needle) ||
        (rule.conditionField === 'keyword' &&
          `${input.title} ${input.description}`.toLowerCase().includes(needle));

      if (matched) {
        targetGroupId = rule.targetGroupId;
        if (rule.targetPriority) {
          priority = rule.targetPriority;
        }
        appliedRules.push(rule.name);
        return { ...rule, executionsCount: rule.executionsCount + 1 };
      }
      return rule;
    });

    const requester = state.users.find((u) => u.id === input.requesterId);
    const resolvedClientId =
      input.clientId ??
      requester?.clientId ??
      (state.activeClientFilter !== 'all'
        ? state.activeClientFilter
        : state.clients[0]?.id ?? 'cli-bandeirantes');

    const resolvedContract =
      (input.contractId
        ? state.contracts.find((c) => c.id === input.contractId)
        : undefined) ??
      state.contracts.find(
        (c) =>
          c.clientId === resolvedClientId &&
          (c.status === 'active' || c.status === 'renewing')
      ) ??
      state.contracts.find((c) => c.clientId === resolvedClientId);

    const activeSlaPolicies =
      resolvedContract?.slaPolicies && resolvedContract.slaPolicies.length > 0
        ? resolvedContract.slaPolicies
        : state.slaPolicies;

    const slaDates = computeSlaDates(nowIso, priority, activeSlaPolicies);
    const clientObj = state.clients.find((c) => c.id === resolvedClientId);

    const newTicket: Ticket = {
      id: `tkt-${Date.now()}`,
      code,
      type: input.type,
      title: input.title.trim(),
      description: input.description.trim(),
      status: 'new',
      impact: input.impact,
      urgency: input.urgency,
      priority,
      category: input.category,
      subcategory: input.subcategory || 'Geral',
      requesterId: input.requesterId,
      clientId: resolvedClientId,
      contractId: resolvedContract?.id ?? null,
      assigneeId: input.assigneeId ?? null,
      groupId: targetGroupId,
      assetId: input.assetId ?? null,
      relatedProblemId: null,
      relatedChangeId: null,
      channel: input.channel ?? 'Portal',
      slaResponseDueAt: slaDates.slaResponseDueAt,
      slaResolutionDueAt: slaDates.slaResolutionDueAt,
      firstRespondedAt: null,
      resolvedAt: null,
      timeSpentSeconds: 0,
      activeTimerStartedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      comments: [],
      tasks: [],
      history: [
        {
          id: `h-${Date.now()}-1`,
          actorName: requester?.name ?? activeUser.name,
          action: `Chamado registrado via ${input.channel ?? 'Portal'}`,
          detail: `${clientObj ? `${clientObj.name} · ` : ''}${
            resolvedContract ? `Contrato ${resolvedContract.code} · ` : ''
          }Prioridade ${priority}`,
          timestamp: nowIso,
        },
        ...(appliedRules.length > 0
          ? [
              {
                id: `h-${Date.now()}-2`,
                actorName: 'Motor de Automação',
                action: 'Regra de roteamento aplicada',
                detail: appliedRules.join(' · '),
                timestamp: nowIso,
              },
            ]
          : []),
      ],
    };

    setState((prev) => ({
      ...prev,
      tickets: [newTicket, ...prev.tickets],
      automations: updatedAutomations,
    }));

    return newTicket;
  };

  const updateTicket = (
    ticketId: string,
    patch: Partial<
      Pick<
        Ticket,
        | 'status'
        | 'impact'
        | 'urgency'
        | 'priority'
        | 'assigneeId'
        | 'groupId'
        | 'assetId'
        | 'title'
        | 'description'
        | 'relatedProblemId'
        | 'relatedChangeId'
      >
    >,
    auditDetail?: string
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) => {
        if (t.id !== ticketId) return t;
        const nextImpact = patch.impact ?? t.impact;
        const nextUrgency = patch.urgency ?? t.urgency;
        const nextPriority =
          patch.priority ??
          (patch.impact || patch.urgency
            ? calculateItilPriority(nextImpact, nextUrgency)
            : t.priority);

        const nextStatus: TicketStatus = patch.status ?? t.status;

        // Pausa automática de SLA quando aguardando usuário
        let nextSlaPausedAt = t.slaPausedAt ?? null;
        let nextSlaPausedSeconds = t.slaPausedSeconds ?? 0;
        if (nextStatus === 'waiting_user' && t.status !== 'waiting_user') {
          nextSlaPausedAt = nowIso;
        } else if (nextStatus !== 'waiting_user' && t.status === 'waiting_user') {
          if (t.slaPausedAt) {
            const addedPause = Math.max(
              0,
              Math.floor(
                (new Date(nowIso).getTime() - new Date(t.slaPausedAt).getTime()) /
                  1000
              )
            );
            nextSlaPausedSeconds += addedPause;
          }
          nextSlaPausedAt = null;
        }

        const resolvedAt =
          nextStatus === 'resolved' || nextStatus === 'closed'
            ? t.resolvedAt ?? nowIso
            : patch.status
              ? null
              : t.resolvedAt;

        const firstRespondedAt =
          !t.firstRespondedAt &&
          (nextStatus === 'in_progress' ||
            nextStatus === 'resolved' ||
            patch.assigneeId)
            ? nowIso
            : t.firstRespondedAt;

        const ticketContract = prev.contracts.find(
          (c) => c.id === t.contractId
        );
        const slaSource =
          ticketContract?.slaPolicies && ticketContract.slaPolicies.length > 0
            ? ticketContract.slaPolicies
            : prev.slaPolicies;

        const slaDates =
          nextPriority !== t.priority
            ? computeSlaDates(t.createdAt, nextPriority, slaSource)
            : {
                slaResponseDueAt: t.slaResponseDueAt,
                slaResolutionDueAt: t.slaResolutionDueAt,
              };

        const changesDesc: string[] = [];
        if (patch.status && patch.status !== t.status) {
          changesDesc.push(
            `Status: ${TICKET_STATUS_LABELS[t.status]} -> ${TICKET_STATUS_LABELS[patch.status]}`
          );
          if (patch.status === 'waiting_user') {
            changesDesc.push('Relógio de SLA pausado');
          } else if (t.status === 'waiting_user') {
            changesDesc.push('Relógio de SLA retomado');
          }
        }
        if (nextPriority !== t.priority) {
          changesDesc.push(`Prioridade: ${t.priority} -> ${nextPriority}`);
        }
        if (patch.assigneeId !== undefined && patch.assigneeId !== t.assigneeId) {
          const assignee = prev.users.find((u) => u.id === patch.assigneeId);
          changesDesc.push(
            `Responsável: ${assignee ? assignee.name : 'Não atribuído'}`
          );
        }
        if (patch.groupId && patch.groupId !== t.groupId) {
          const grp = prev.groups.find((g) => g.id === patch.groupId);
          changesDesc.push(`Equipe: ${grp?.name ?? patch.groupId}`);
        }

        return {
          ...t,
          ...patch,
          impact: nextImpact,
          urgency: nextUrgency,
          priority: nextPriority,
          slaPausedAt: nextSlaPausedAt,
          slaPausedSeconds: nextSlaPausedSeconds,
          resolvedAt,
          firstRespondedAt,
          slaResponseDueAt: slaDates.slaResponseDueAt,
          slaResolutionDueAt: slaDates.slaResolutionDueAt,
          updatedAt: nowIso,
          history: [
            ...t.history,
            {
              id: `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              actorName: activeUser.name,
              action: auditDetail ?? 'Registro atualizado',
              detail: changesDesc.join(' · ') || undefined,
              timestamp: nowIso,
            },
          ],
        };
      }),
    }));
  };

  const addTicketComment = (
    ticketId: string,
    content: string,
    isInternal: boolean
  ) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) => {
        if (t.id !== ticketId) return t;
        const firstRespondedAt =
          !isInternal && !t.firstRespondedAt && activeUser.role !== 'requester'
            ? nowIso
            : t.firstRespondedAt;

        return {
          ...t,
          firstRespondedAt,
          updatedAt: nowIso,
          comments: [
            ...t.comments,
            {
              id: `c-${Date.now()}`,
              authorId: activeUser.id,
              authorName: activeUser.name,
              authorRole: activeUser.jobTitle,
              isInternal,
              content: trimmed,
              createdAt: nowIso,
            },
          ],
          history: [
            ...t.history,
            {
              id: `h-${Date.now()}`,
              actorName: activeUser.name,
              action: isInternal
                ? 'Adicionou nota técnica interna'
                : 'Enviou resposta pública ao solicitante',
              timestamp: nowIso,
            },
          ],
        };
      }),
    }));
  };

  const addTicketTask = (ticketId: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              updatedAt: nowIso,
              tasks: [
                ...t.tasks,
                {
                  id: `tsk-${Date.now()}`,
                  title: trimmed,
                  done: false,
                  assigneeName: activeUser.name,
                },
              ],
            }
          : t
      ),
    }));
  };

  const toggleTicketTask = (ticketId: string, taskId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              updatedAt: nowIso,
              tasks: t.tasks.map((tsk) =>
                tsk.id === taskId ? { ...tsk, done: !tsk.done } : tsk
              ),
            }
          : t
      ),
    }));
  };

  const promoteTicketToProblem = (ticketId: string): ProblemRecord | null => {
    const ticket = state.tickets.find((t) => t.id === ticketId);
    if (!ticket) return null;
    const nowIso = new Date().toISOString();
    const nextNum = 11 + state.problems.length;
    const newProb: ProblemRecord = {
      id: `prb-${Date.now()}`,
      code: `PRB-2026-${String(nextNum).padStart(4, '0')}`,
      title: `Causa raiz: ${ticket.title}`,
      status: 'investigating',
      rootCause: 'Investigação técnica iniciada a partir de incidente recorrente.',
      workaround: 'A definir após triagem de engenharia N3.',
      linkedTicketIds: [ticket.id],
      affectedAssetId: ticket.assetId,
      ownerId: ticket.assigneeId ?? activeUser.id,
      createdAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      problems: [newProb, ...prev.problems],
      tickets: prev.tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              relatedProblemId: newProb.id,
              updatedAt: nowIso,
              history: [
                ...t.history,
                {
                  id: `h-${Date.now()}`,
                  actorName: activeUser.name,
                  action: `Vinculado ao Problema ${newProb.code}`,
                  timestamp: nowIso,
                },
              ],
            }
          : t
      ),
    }));
    return newProb;
  };

  const createRack = (input: Omit<DatacenterRack, 'id'>): DatacenterRack => {
    const cleanCode = input.code.trim().toUpperCase();
    const created: DatacenterRack = {
      ...input,
      id: cleanCode || `RACK-${Date.now()}`,
      code: cleanCode || `RACK-${state.racks.length + 1}`,
    };
    setState((prev) => ({ ...prev, racks: [...prev.racks, created] }));
    return created;
  };

  const updateRack = (rackId: string, patch: Partial<DatacenterRack>) => {
    setState((prev) => ({
      ...prev,
      racks: prev.racks.map((r) => (r.id === rackId ? { ...r, ...patch } : r)),
    }));
  };

  const deleteRack = (rackId: string) => {
    setState((prev) => ({
      ...prev,
      racks: prev.racks.filter((r) => r.id !== rackId),
      assets: prev.assets.map((a) =>
        a.rackId === rackId ? { ...a, rackId: undefined, uPosition: undefined } : a
      ),
    }));
  };

  const createAsset = (input: Omit<Asset, 'id'>): Asset => {
    const created: Asset = { ...input, id: `ast-${Date.now()}` };
    setState((prev) => ({ ...prev, assets: [created, ...prev.assets] }));
    return created;
  };

  const updateAsset = (assetId: string, patch: Partial<Asset>) => {
    setState((prev) => ({
      ...prev,
      assets: prev.assets.map((a) => (a.id === assetId ? { ...a, ...patch } : a)),
    }));
  };

  const deleteAsset = (assetId: string) => {
    setState((prev) => ({
      ...prev,
      assets: prev.assets.filter((a) => a.id !== assetId),
    }));
  };

  const createChange = (
    input: Omit<ChangeRecord, 'id' | 'code' | 'createdAt' | 'cabApprovals' | 'stage'>
  ): ChangeRecord => {
    const nowIso = new Date().toISOString();
    const code = `CHG-2026-${String(21 + state.changes.length).padStart(4, '0')}`;
    const isStandard = input.type === 'standard';
    const created: ChangeRecord = {
      ...input,
      id: `chg-${Date.now()}`,
      code,
      stage: isStandard ? 'approved' : 'cab_review',
      cabApprovals: isStandard
        ? [
            {
              memberId: 'usr-ana',
              memberName: 'Ana Carolina Silva',
              memberRole: 'Pré-aprovado (Fluxo Padrão)',
              decision: 'approved',
              decidedAt: nowIso,
            },
          ]
        : [
            {
              memberId: 'usr-ana',
              memberName: 'Ana Carolina Silva',
              memberRole: 'Gestora CAB / Service Desk',
              decision: 'pending',
            },
            {
              memberId: 'usr-juliana',
              memberName: 'Juliana Costa Ferreira',
              memberRole: 'SecOps & Governança',
              decision: 'pending',
            },
          ],
      createdAt: nowIso,
    };
    setState((prev) => ({ ...prev, changes: [created, ...prev.changes] }));
    return created;
  };

  const voteCabChange = (
    changeId: string,
    decision: 'approved' | 'rejected',
    comment?: string
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const targetChange = prev.changes.find((c) => c.id === changeId);
      const lastHash = prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const cabAudit = targetChange
        ? createAuditEntry({
            processId: targetChange.id,
            processCode: targetChange.code,
            flowType: 'critical_change',
            actor: activeUser,
            action:
              decision === 'approved'
                ? `Voto CAB favorável em ${targetChange.code}`
                : `Voto CAB de rejeição em ${targetChange.code}`,
            fieldChanged: 'cabApprovals',
            previousValue: targetChange.stage,
            newValue: decision,
            justification: comment?.trim() || 'Parecer registrado no Comitê CAB.',
            previousLogHash: lastHash,
            timestamp: nowIso,
          })
        : null;

      return {
        ...prev,
        governanceAuditLogs: cabAudit
          ? [cabAudit, ...prev.governanceAuditLogs]
          : prev.governanceAuditLogs,
        changes: prev.changes.map((c) => {
          if (c.id !== changeId) return c;
          const hasMember = c.cabApprovals.some(
            (a) => a.memberId === activeUser.id
          );
          const updatedApprovals = hasMember
            ? c.cabApprovals.map((a) =>
                a.memberId === activeUser.id
                  ? { ...a, decision, comment, decidedAt: nowIso }
                  : a
              )
            : [
                ...c.cabApprovals,
                {
                  memberId: activeUser.id,
                  memberName: activeUser.name,
                  memberRole: activeUser.jobTitle,
                  decision,
                  comment,
                  decidedAt: nowIso,
                },
              ];

          const anyRejected = updatedApprovals.some(
            (a) => a.decision === 'rejected'
          );
          const allApproved =
            updatedApprovals.length > 0 &&
            updatedApprovals.every((a) => a.decision === 'approved');

          const nextStage: ChangeStage = anyRejected
            ? 'rejected'
            : allApproved
              ? 'approved'
              : c.stage;

          return {
            ...c,
            stage: nextStage,
            cabApprovals: updatedApprovals,
          };
        }),
      };
    });
  };

  const advanceChangeStage = (changeId: string, nextStage: ChangeStage) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const targetChange = prev.changes.find((c) => c.id === changeId);
      const lastHash = prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const stageAudit = targetChange
        ? createAuditEntry({
            processId: targetChange.id,
            processCode: targetChange.code,
            flowType: 'critical_change',
            actor: activeUser,
            action: `Transição de estágio de Mudança (${targetChange.code})`,
            fieldChanged: 'stage',
            previousValue: targetChange.stage,
            newValue: nextStage,
            justification: `Estágio avançado operacionalmente para ${nextStage}.`,
            previousLogHash: lastHash,
            timestamp: nowIso,
          })
        : null;

      return {
        ...prev,
        governanceAuditLogs: stageAudit
          ? [stageAudit, ...prev.governanceAuditLogs]
          : prev.governanceAuditLogs,
        changes: prev.changes.map((c) =>
          c.id === changeId ? { ...c, stage: nextStage } : c
        ),
      };
    });
  };

  const createProblem = (
    input: Omit<ProblemRecord, 'id' | 'code' | 'createdAt'>
  ): ProblemRecord => {
    const created: ProblemRecord = {
      ...input,
      id: `prb-${Date.now()}`,
      code: `PRB-2026-${String(11 + state.problems.length).padStart(4, '0')}`,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, problems: [created, ...prev.problems] }));
    return created;
  };

  const updateProblem = (problemId: string, patch: Partial<ProblemRecord>) => {
    setState((prev) => ({
      ...prev,
      problems: prev.problems.map((p) =>
        p.id === problemId ? { ...p, ...patch } : p
      ),
    }));
  };

  const createArticle = (
    input: Omit<KbArticle, 'id' | 'code' | 'updatedAt' | 'views' | 'helpfulCount'>
  ): KbArticle => {
    const created: KbArticle = {
      ...input,
      id: `kb-${Date.now()}`,
      code: `KB-${String(105 + state.articles.length).padStart(4, '0')}`,
      updatedAt: new Date().toISOString(),
      views: 1,
      helpfulCount: 0,
    };
    setState((prev) => ({ ...prev, articles: [created, ...prev.articles] }));
    return created;
  };

  const incrementArticleView = (articleId: string) => {
    setState((prev) => ({
      ...prev,
      articles: prev.articles.map((a) =>
        a.id === articleId ? { ...a, views: a.views + 1 } : a
      ),
    }));
  };

  const markArticleHelpful = (articleId: string) => {
    setState((prev) => ({
      ...prev,
      articles: prev.articles.map((a) =>
        a.id === articleId ? { ...a, helpfulCount: a.helpfulCount + 1 } : a
      ),
    }));
  };

  const updateSlaPolicy = (
    priority: PriorityLevel,
    patch: Partial<SlaPolicy>
  ) => {
    setState((prev) => ({
      ...prev,
      slaPolicies: prev.slaPolicies.map((s) =>
        s.priority === priority ? { ...s, ...patch } : s
      ),
    }));
  };

  const toggleAutomationRule = (ruleId: string) => {
    setState((prev) => ({
      ...prev,
      automations: prev.automations.map((r) =>
        r.id === ruleId ? { ...r, active: !r.active } : r
      ),
    }));
  };

  const createAutomationRule = (
    input: Omit<AutomationRule, 'id' | 'executionsCount'>
  ) => {
    setState((prev) => ({
      ...prev,
      automations: [
        ...prev.automations,
        { ...input, id: `aut-${Date.now()}`, executionsCount: 0 },
      ],
    }));
  };

  const deleteAutomationRule = (ruleId: string) => {
    setState((prev) => ({
      ...prev,
      automations: prev.automations.filter((r) => r.id !== ruleId),
    }));
  };

  const createMacroTemplate = (
    input: Omit<MacroTemplate, 'id'>
  ): MacroTemplate => {
    const created: MacroTemplate = {
      ...input,
      id: `mac-${Date.now()}`,
    };
    setState((prev) => ({
      ...prev,
      macros: [created, ...prev.macros],
    }));
    return created;
  };

  const updateMacroTemplate = (
    macroId: string,
    patch: Partial<MacroTemplate>
  ) => {
    setState((prev) => ({
      ...prev,
      macros: prev.macros.map((m) =>
        m.id === macroId ? { ...m, ...patch } : m
      ),
    }));
  };

  const deleteMacroTemplate = (macroId: string) => {
    setState((prev) => ({
      ...prev,
      macros: prev.macros.filter((m) => m.id !== macroId),
    }));
  };

  const toggleShift = () => {
    const now = Date.now();
    setState((prev) => {
      if (prev.shiftStartedAt) {
        const elapsed = Math.max(
          0,
          Math.floor((now - new Date(prev.shiftStartedAt).getTime()) / 1000)
        );
        return {
          ...prev,
          shiftStartedAt: null,
          shiftAccumulatedSeconds: prev.shiftAccumulatedSeconds + elapsed,
        };
      }
      return {
        ...prev,
        shiftStartedAt: new Date(now).toISOString(),
      };
    });
  };

  const toggleTicketTimer = (ticketId: string) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) => {
        if (t.id !== ticketId) return t;
        if (t.activeTimerStartedAt) {
          const elapsed = Math.max(
            0,
            Math.floor((now - new Date(t.activeTimerStartedAt).getTime()) / 1000)
          );
          return {
            ...t,
            timeSpentSeconds: t.timeSpentSeconds + elapsed,
            activeTimerStartedAt: null,
          };
        }
        return {
          ...t,
          activeTimerStartedAt: new Date(now).toISOString(),
        };
      }),
    }));
  };

  const createFeedPost = (input: {
    type: FeedPostType;
    title: string;
    content: string;
    pinned?: boolean;
    linkedTicketId?: string | null;
  }) => {
    const newPost: FeedPost = {
      id: `post-${Date.now()}`,
      authorId: activeUser.id,
      type: input.type,
      title: input.title.trim(),
      content: input.content.trim(),
      createdAt: new Date().toISOString(),
      likes: [],
      pinned: input.pinned,
      linkedTicketId: input.linkedTicketId ?? null,
    };
    setState((prev) => ({
      ...prev,
      feedPosts: [newPost, ...prev.feedPosts],
    }));
  };

  const toggleFeedLike = (postId: string) => {
    setState((prev) => ({
      ...prev,
      feedPosts: prev.feedPosts.map((p) => {
        if (p.id !== postId) return p;
        const liked = p.likes.includes(activeUser.id);
        return {
          ...p,
          likes: liked
            ? p.likes.filter((id) => id !== activeUser.id)
            : [...p.likes, activeUser.id],
        };
      }),
    }));
  };

  const updateEmailAlertRule = (
    ruleId: string,
    patch: Partial<Pick<EmailAlertRule, 'enabled' | 'recipientEmail'>>
  ) => {
    setState((prev) => ({
      ...prev,
      emailAlertRules: prev.emailAlertRules.map((rule) =>
        rule.id === ruleId ? { ...rule, ...patch } : rule
      ),
    }));
  };

  const recordEmailAlertLog = (
    log: Omit<EmailAlertLog, 'id'>,
    ticketId?: string
  ) => {
    const entry: EmailAlertLog = {
      ...log,
      id: `alog-${Date.now()}`,
    };
    setState((prev) => ({
      ...prev,
      emailAlertLogs: [entry, ...prev.emailAlertLogs].slice(0, 50),
      tickets:
        ticketId && log.status === 'sent'
          ? prev.tickets.map((t) =>
              t.id === ticketId
                ? {
                    ...t,
                    updatedAt: log.sentAt,
                    history: [
                      ...t.history,
                      {
                        id: `h-${Date.now()}`,
                        actorName: activeUser.name,
                        action: 'Alerta por e-mail enviado (Microsoft 365)',
                        detail: `${log.eventLabel} -> ${log.recipient}`,
                        timestamp: log.sentAt,
                      },
                    ],
                  }
                : t
            )
          : prev.tickets,
    }));
  };

  const createGovernanceProcess = (
    input: CreateGovernanceProcessInput
  ): GovernanceProcess => {
    const nowIso = new Date().toISOString();
    const baseTs = Date.now();
    const prefixMap: Record<GovernanceFlowType, string> = {
      policy_exception: 'EXC',
      access_review: 'REV',
      capa: 'CAPA',
      critical_change: 'CHG-GOV',
    };
    const sameFlowCount =
      state.governanceProcesses.filter((p) => p.flowType === input.flowType)
        .length + 1;
    const code = `${prefixMap[input.flowType]}-2026-${String(sameFlowCount).padStart(4, '0')}`;

    const initialStatusMap: Record<GovernanceFlowType, GovernanceStatus> = {
      policy_exception: 'risk_review',
      access_review: 'in_review',
      capa: 'open',
      critical_change: 'cab_review',
    };

    const approvals = buildApprovalsForFlow(input.flowType, input.riskLevel);
    const id = `gov-${baseTs}`;

    const newProcess: GovernanceProcess = {
      id,
      code,
      flowType: input.flowType,
      title: input.title.trim(),
      description: input.description.trim(),
      status: initialStatusMap[input.flowType],
      riskLevel: input.riskLevel,
      clientId: input.clientId,
      requesterId: activeUser.id,
      ownerGroupId: input.ownerGroupId,
      assigneeId: input.assigneeId,
      linkedTicketId: input.linkedTicketId ?? null,
      linkedChangeId: input.linkedChangeId ?? null,
      linkedProblemId: input.linkedProblemId ?? null,
      affectedAssetIds: input.affectedAssetIds,
      approvals,
      evidences: [],
      exceptionData:
        input.flowType === 'policy_exception'
          ? input.exceptionData ?? {
              policyReference: 'POL-SEC-001',
              scopeDescription: input.description.trim(),
              compensatingControls: 'Monitoramento SIEM contínuo',
              expiresAt: new Date(baseTs + 30 * 24 * 3600_000).toISOString(),
              renewalCount: 0,
              autoRevokeOnExpiry: true,
            }
          : undefined,
      accessReviewData:
        input.flowType === 'access_review'
          ? {
              reviewCycle:
                input.accessReviewCycle?.trim() || 'Ciclo Extraordinário 2026',
              dueDate:
                input.accessReviewDueDate ||
                new Date(baseTs + 7 * 24 * 3600_000).toISOString(),
              items: (input.accessReviewItems ?? []).map((item, idx) => ({
                ...item,
                id: `ari-${baseTs}-${idx}`,
                decision: 'pending',
                linkedRemediationTicketId: null,
              })),
            }
          : undefined,
      capaData:
        input.flowType === 'capa'
          ? {
              originType: input.capaOriginType ?? 'incident_p1',
              originReference:
                input.capaOriginReference?.trim() || 'Incidente Crítico / Auditoria',
              rootCauseSummary:
                input.capaRootCauseSummary?.trim() || input.description.trim(),
              dueDate:
                input.capaDueDate ||
                new Date(baseTs + 10 * 24 * 3600_000).toISOString(),
              actionItems: (input.capaActionItems ?? []).map((act, idx) => ({
                ...act,
                id: `cai-${baseTs}-${idx}`,
                status: 'open',
              })),
            }
          : undefined,
      criticalChangeData:
        input.flowType === 'critical_change'
          ? input.criticalChangeData
          : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const lastHash = state.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
    const audit = createAuditEntry({
      processId: newProcess.id,
      processCode: newProcess.code,
      flowType: newProcess.flowType,
      actor: activeUser,
      action: 'Processo de Governança aberto e registrado',
      fieldChanged: 'status',
      previousValue: 'none',
      newValue: newProcess.status,
      justification: input.justification.trim() || newProcess.description,
      previousLogHash: lastHash,
      timestamp: nowIso,
    });

    setState((prev) => ({
      ...prev,
      governanceProcesses: [newProcess, ...prev.governanceProcesses],
      governanceAuditLogs: [audit, ...prev.governanceAuditLogs],
    }));

    return newProcess;
  };

  const transitionGovernanceProcess = (
    processId: string,
    nextStatus: GovernanceStatus,
    justification: string,
    evidenceIds: string[] = []
  ): GovernanceActionResult => {
    const proc = state.governanceProcesses.find((p) => p.id === processId);
    if (!proc) {
      return { ok: false, error: 'Processo não encontrado.' };
    }

    const validation = validateGovernanceTransition(
      proc,
      nextStatus,
      activeUser,
      justification,
      evidenceIds
    );
    if (!validation.ok) return validation;

    const nowIso = new Date().toISOString();
    setState((prev) => {
      const lastHash = prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const entry = createAuditEntry({
        processId: proc.id,
        processCode: proc.code,
        flowType: proc.flowType,
        actor: activeUser,
        action: `Transição de estado: ${GOVERNANCE_STATUS_LABELS[proc.status]} -> ${GOVERNANCE_STATUS_LABELS[nextStatus]}`,
        fieldChanged: 'status',
        previousValue: proc.status,
        newValue: nextStatus,
        justification,
        evidenceIds,
        previousLogHash: lastHash,
        timestamp: nowIso,
      });

      return {
        ...prev,
        governanceAuditLogs: [entry, ...prev.governanceAuditLogs],
        governanceProcesses: prev.governanceProcesses.map((p) => {
          if (p.id !== processId) return p;

          let nextException = p.exceptionData;
          if (
            p.flowType === 'policy_exception' &&
            p.exceptionData &&
            p.status === 'expired' &&
            nextStatus === 'risk_review'
          ) {
            nextException = {
              ...p.exceptionData,
              renewalCount: p.exceptionData.renewalCount + 1,
            };
          }

          let nextCapa = p.capaData;
          if (
            p.flowType === 'capa' &&
            p.capaData &&
            nextStatus === 'verified_closed'
          ) {
            nextCapa = {
              ...p.capaData,
              effectivenessVerifiedByName: activeUser.name,
              effectivenessVerifiedAt: nowIso,
            };
          }

          return {
            ...p,
            status: nextStatus,
            exceptionData: nextException,
            capaData: nextCapa,
            updatedAt: nowIso,
          };
        }),
      };
    });

    return { ok: true };
  };

  const voteGovernanceApproval = (
    processId: string,
    approvalId: string,
    decision: 'approved' | 'rejected',
    justification: string
  ): GovernanceActionResult => {
    const proc = state.governanceProcesses.find((p) => p.id === processId);
    if (!proc) return { ok: false, error: 'Processo não encontrado.' };
    const approval = proc.approvals.find((a) => a.id === approvalId);
    if (!approval) return { ok: false, error: 'Alçada não localizada.' };

    const validation = validateApprovalVote(
      proc,
      approval,
      activeUser,
      decision,
      justification
    );
    if (!validation.ok) return validation;

    const nowIso = new Date().toISOString();
    setState((prev) => {
      const lastHash = prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const updatedApprovals = proc.approvals.map((a) =>
        a.id === approvalId
          ? {
              ...a,
              memberId: activeUser.id,
              memberName: activeUser.name,
              memberRole: activeUser.jobTitle,
              decision,
              justification: justification.trim() || 'Parecer formal registrado.',
              decidedAt: nowIso,
            }
          : a
      );

      const anyRejected = updatedApprovals.some((a) => a.decision === 'rejected');
      const allApproved =
        updatedApprovals.length > 0 &&
        updatedApprovals.every((a) => a.decision === 'approved');

      let autoNextStatus: GovernanceStatus = proc.status;
      if (anyRejected) {
        autoNextStatus = 'rejected';
      } else if (
        proc.flowType === 'critical_change' &&
        proc.status === 'cab_review' &&
        allApproved
      ) {
        autoNextStatus = 'approved';
      } else if (
        proc.flowType === 'policy_exception' &&
        proc.status === 'pending_approval' &&
        allApproved
      ) {
        autoNextStatus = 'active';
      }

      const entry = createAuditEntry({
        processId: proc.id,
        processCode: proc.code,
        flowType: proc.flowType,
        actor: activeUser,
        action:
          decision === 'approved'
            ? `Alçada aprovada: ${approval.authorityLabel}`
            : `Alçada rejeitada: ${approval.authorityLabel}`,
        fieldChanged: `approvals[${approval.requiredRole}]`,
        previousValue: approval.decision,
        newValue: decision,
        justification:
          justification.trim() ||
          `Decisão colegiada registrada por ${activeUser.name}.`,
        previousLogHash: lastHash,
        timestamp: nowIso,
      });

      const extraStatusAudit =
        autoNextStatus !== proc.status
          ? [
              createAuditEntry({
                processId: proc.id,
                processCode: proc.code,
                flowType: proc.flowType,
                actor: activeUser,
                action: `Status atualizado automaticamente após quórum (${GOVERNANCE_STATUS_LABELS[autoNextStatus]})`,
                fieldChanged: 'status',
                previousValue: proc.status,
                newValue: autoNextStatus,
                justification:
                  'Transição automática disparada após conclusão das alçadas formais.',
                previousLogHash: entry.integrityHash,
                timestamp: nowIso,
              }),
            ]
          : [];

      return {
        ...prev,
        governanceAuditLogs: [...extraStatusAudit, entry, ...prev.governanceAuditLogs],
        governanceProcesses: prev.governanceProcesses.map((p) =>
          p.id === processId
            ? {
                ...p,
                status: autoNextStatus,
                approvals: updatedApprovals,
                updatedAt: nowIso,
              }
            : p
        ),
      };
    });

    return { ok: true };
  };

  const decideAccessReviewItem = (
    processId: string,
    itemId: string,
    decision: AccessReviewItem['decision'],
    justification: string,
    createRemediationTicket: boolean = true
  ): GovernanceActionResult => {
    const proc = state.governanceProcesses.find((p) => p.id === processId);
    if (!proc || !proc.accessReviewData) {
      return { ok: false, error: 'Revisão de acessos não encontrada.' };
    }
    const item = proc.accessReviewData.items.find((i) => i.id === itemId);
    if (!item) return { ok: false, error: 'Conta não encontrada na revisão.' };

    if (activeUser.role === 'requester') {
      return {
        ok: false,
        error: 'Solicitantes não podem certificar ou revogar revisões de acesso.',
      };
    }

    if (
      (decision === 'revoked' || decision === 'adjusted') &&
      justification.trim().length < 5
    ) {
      return {
        ok: false,
        error:
          'Informe a justificativa ao revogar ou ajustar um acesso privilegiado.',
      };
    }

    let linkedTicketId = item.linkedRemediationTicketId ?? null;
    if (
      (decision === 'revoked' || decision === 'adjusted') &&
      createRemediationTicket &&
      !linkedTicketId
    ) {
      const remTicket = createTicket({
        type: 'request',
        title: `[Governança ${proc.code}] ${
          decision === 'revoked' ? 'Revogar' : 'Ajustar'
        } acesso privilegiado: ${item.principalName}`,
        description: `Ação gerada automaticamente pela Revisão Periódica de Acessos (${proc.code}).\nConta/Principal: ${item.principalName}\nSistema/Ativo: ${item.systemOrAssetName}\nPrivilégio atual: ${item.privilegeLevel}\nJustificativa: ${justification.trim()}`,
        impact: 'high',
        urgency: decision === 'revoked' ? 'high' : 'medium',
        category: 'Segurança & IAM',
        subcategory: 'Revisão de Acessos Privilegiados',
        requesterId: activeUser.id,
        clientId: proc.clientId,
        groupId: 'grp-sec',
        assetId: proc.affectedAssetIds[0] ?? null,
        channel: 'Portal',
        priorityOverride: decision === 'revoked' ? 'P2' : 'P3',
      });
      linkedTicketId = remTicket.id;
    }

    const nowIso = new Date().toISOString();
    setState((prev) => {
      const lastHash = prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const entry = createAuditEntry({
        processId: proc.id,
        processCode: proc.code,
        flowType: proc.flowType,
        actor: activeUser,
        action: `Decisão de acesso (${item.principalName}): ${decision}`,
        fieldChanged: `accessReviewData.items[${item.id}].decision`,
        previousValue: item.decision,
        newValue: decision,
        justification:
          justification.trim() || `Acesso ${decision} na revisão periódica.`,
        previousLogHash: lastHash,
        timestamp: nowIso,
      });

      return {
        ...prev,
        governanceAuditLogs: [entry, ...prev.governanceAuditLogs],
        governanceProcesses: prev.governanceProcesses.map((p) => {
          if (p.id !== processId || !p.accessReviewData) return p;
          const nextItems = p.accessReviewData.items.map((it) =>
            it.id === itemId
              ? {
                  ...it,
                  decision,
                  justification: justification.trim() || it.justification,
                  decidedByName: activeUser.name,
                  decidedAt: nowIso,
                  linkedRemediationTicketId: linkedTicketId,
                }
              : it
          );
          const hasRevoked = nextItems.some(
            (i) => i.decision === 'revoked' || i.decision === 'adjusted'
          );
          const nextStatus: GovernanceStatus =
            p.status === 'scheduled'
              ? 'in_review'
              : hasRevoked && p.status === 'in_review'
                ? 'remediation_pending'
                : p.status;

          return {
            ...p,
            status: nextStatus,
            accessReviewData: {
              ...p.accessReviewData,
              items: nextItems,
            },
            updatedAt: nowIso,
          };
        }),
      };
    });

    return { ok: true };
  };

  const updateCapaActionStatus = (
    processId: string,
    actionId: string,
    status: CapaActionItem['status'],
    justification?: string
  ): GovernanceActionResult => {
    const proc = state.governanceProcesses.find((p) => p.id === processId);
    if (!proc || !proc.capaData) {
      return { ok: false, error: 'CAPA não localizado.' };
    }
    const act = proc.capaData.actionItems.find((a) => a.id === actionId);
    if (!act) return { ok: false, error: 'Ação corretiva não localizada.' };

    const nowIso = new Date().toISOString();
    setState((prev) => {
      const lastHash = prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const entry = createAuditEntry({
        processId: proc.id,
        processCode: proc.code,
        flowType: proc.flowType,
        actor: activeUser,
        action: `Ação CAPA atualizada: "${act.title.slice(0, 48)}"`,
        fieldChanged: `capaData.actionItems[${act.id}].status`,
        previousValue: act.status,
        newValue: status,
        justification:
          justification?.trim() || `Progresso da ação atualizado para ${status}.`,
        previousLogHash: lastHash,
        timestamp: nowIso,
      });

      return {
        ...prev,
        governanceAuditLogs: [entry, ...prev.governanceAuditLogs],
        governanceProcesses: prev.governanceProcesses.map((p) => {
          if (p.id !== processId || !p.capaData) return p;
          const nextItems = p.capaData.actionItems.map((a) =>
            a.id === actionId ? { ...a, status } : a
          );
          const nextStatus: GovernanceStatus =
            p.status === 'open' ? 'action_in_progress' : p.status;
          return {
            ...p,
            status: nextStatus,
            capaData: {
              ...p.capaData,
              actionItems: nextItems,
            },
            updatedAt: nowIso,
          };
        }),
      };
    });

    return { ok: true };
  };

  const addGovernanceEvidence = (
    processId: string,
    evidence: Omit<
      GovernanceEvidence,
      'id' | 'uploadedById' | 'uploadedByName' | 'uploadedAt'
    >,
    justification: string
  ): GovernanceEvidence | null => {
    const proc = state.governanceProcesses.find((p) => p.id === processId);
    if (!proc) return null;

    const nowIso = new Date().toISOString();
    const created: GovernanceEvidence = {
      ...evidence,
      id: `ev-${Date.now()}`,
      uploadedById: activeUser.id,
      uploadedByName: activeUser.name,
      uploadedAt: nowIso,
    };

    setState((prev) => {
      const lastHash = prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
      const entry = createAuditEntry({
        processId: proc.id,
        processCode: proc.code,
        flowType: proc.flowType,
        actor: activeUser,
        action: `Evidência anexada: ${created.fileName}`,
        fieldChanged: 'evidences',
        previousValue: `${proc.evidences.length} anexo(s)`,
        newValue: `${created.fileName} (SHA-256 ${created.sha256Hash.slice(0, 12)})`,
        justification:
          justification.trim() || `Anexo comprobatório ${created.fileName}.`,
        evidenceIds: [created.id],
        previousLogHash: lastHash,
        timestamp: nowIso,
      });

      return {
        ...prev,
        governanceAuditLogs: [entry, ...prev.governanceAuditLogs],
        governanceProcesses: prev.governanceProcesses.map((p) =>
          p.id === processId
            ? {
                ...p,
                evidences: [created, ...p.evidences],
                updatedAt: nowIso,
              }
            : p
        ),
      };
    });

    return created;
  };

  const createGovernanceDiagram = (
    input: Omit<GovernanceProcessDiagram, 'id' | 'code' | 'updatedAt'>
  ): GovernanceProcessDiagram => {
    const nowIso = new Date().toISOString();
    const code = `BPMN-${String(state.governanceDiagrams.length).padStart(2, '0')}`;
    const created: GovernanceProcessDiagram = {
      ...input,
      id: `diag-${Date.now()}`,
      code,
      updatedAt: nowIso,
    };

    const lastHash = state.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS';
    const entry = createAuditEntry({
      processId: created.id,
      processCode: created.code,
      flowType:
        created.flowType === 'macro' ? 'critical_change' : created.flowType,
      actor: activeUser,
      action: `Diagrama BPMN criado: ${created.title}`,
      fieldChanged: 'governanceDiagrams',
      previousValue: 'none',
      newValue: `${created.code} (${created.lanes.length} raias, ${created.nodes.length} elementos)`,
      justification: `Modelagem visual de processo publicada por ${activeUser.name}.`,
      previousLogHash: lastHash,
      timestamp: nowIso,
    });

    setState((prev) => ({
      ...prev,
      governanceDiagrams: [...prev.governanceDiagrams, created],
      governanceAuditLogs: [entry, ...prev.governanceAuditLogs],
    }));

    return created;
  };

  const updateGovernanceDiagram = (
    diagramId: string,
    patch: Partial<GovernanceProcessDiagram>,
    auditNote?: string
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.governanceDiagrams.find((d) => d.id === diagramId);
      if (!target) return prev;
      const updatedDiagram: GovernanceProcessDiagram = {
        ...target,
        ...patch,
        updatedAt: nowIso,
      };
      const nextLogs = auditNote
        ? [
            createAuditEntry({
              processId: target.id,
              processCode: target.code,
              flowType:
                target.flowType === 'macro'
                  ? 'critical_change'
                  : target.flowType,
              actor: activeUser,
              action: `Diagrama BPMN atualizado (${target.code})`,
              fieldChanged: 'diagramModel',
              previousValue: `${target.nodes.length} nós / ${target.edges.length} fluxos`,
              newValue: `${updatedDiagram.nodes.length} nós / ${updatedDiagram.edges.length} fluxos`,
              justification: auditNote,
              previousLogHash:
                prev.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS',
              timestamp: nowIso,
            }),
            ...prev.governanceAuditLogs,
          ]
        : prev.governanceAuditLogs;

      return {
        ...prev,
        governanceDiagrams: prev.governanceDiagrams.map((d) =>
          d.id === diagramId ? updatedDiagram : d
        ),
        governanceAuditLogs: nextLogs,
      };
    });
  };

  const deleteGovernanceDiagram = (diagramId: string) => {
    setState((prev) => {
      if (prev.governanceDiagrams.length <= 1) return prev;
      return {
        ...prev,
        governanceDiagrams: prev.governanceDiagrams.filter(
          (d) => d.id !== diagramId
        ),
      };
    });
  };

  const resetDemoData = () => {
    const fresh = createInitialSeedState();
    setState(fresh);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
  };

  const exportWorkspaceJson = () => {
    return JSON.stringify(state, null, 2);
  };

  const importWorkspaceJson = (rawJson: string): boolean => {
    try {
      const parsed = JSON.parse(rawJson) as Partial<ItsmWorkspaceState>;
      if (
        !parsed ||
        !Array.isArray(parsed.tickets) ||
        !Array.isArray(parsed.users) ||
        !Array.isArray(parsed.clients)
      ) {
        return false;
      }
      const seed = createInitialSeedState();
      const nextState: ItsmWorkspaceState = {
        ...seed,
        ...parsed,
      };
      setState(nextState);
      return true;
    } catch {
      return false;
    }
  };

  const submitTicketCsat = (
    ticketId: string,
    rating: 1 | 2 | 3 | 4 | 5,
    comment: string
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              csat: {
                rating,
                comment: comment.trim(),
                submittedAt: nowIso,
                respondentName: activeUser.name,
              },
              updatedAt: nowIso,
              history: [
                ...t.history,
                {
                  id: `h-csat-${Date.now()}`,
                  actorName: activeUser.name,
                  action: `Pesquisa CSAT respondida (${rating}/5 estrelas)`,
                  detail: comment.trim() || undefined,
                  timestamp: nowIso,
                },
              ],
            }
          : t
      ),
    }));
  };

  const runPlaybookSweepNow = (): number => {
    const result = evaluatePlaybookSweep(state, Date.now());
    if (result.actionsTriggered > 0) {
      setState((prev) => ({
        ...prev,
        tickets: result.tickets,
        automations: result.automations,
        notifications: [
          ...result.notificationsAdded,
          ...prev.notifications,
        ].slice(0, 60),
      }));
    }
    return result.actionsTriggered;
  };

  const triggerInboundEmailWebhook = async (payload: {
    fromEmail: string;
    subject: string;
    body: string;
  }): Promise<{ ok: boolean; message: string }> => {
    try {
      const resp = await fetch('/api/inbound/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        ticket?: Ticket;
        state?: ItsmWorkspaceState;
      };
      if (!resp.ok || !data.state) {
        return { ok: false, message: data.error || 'Falha ao processar e-mail.' };
      }
      skipNextServerSaveRef.current = true;
      setState(data.state);
      return {
        ok: true,
        message: `Chamado ${data.ticket?.code ?? ''} criado a partir de ${payload.fromEmail}.`,
      };
    } catch {
      return { ok: false, message: 'Erro de comunicação com gateway de e-mail.' };
    }
  };

  const triggerChatOpsCommand = async (payload: {
    provider: 'Microsoft Teams' | 'Slack' | 'WhatsApp Business';
    channelName?: string;
    command: string;
  }): Promise<{ ok: boolean; message: string }> => {
    try {
      const resp = await fetch('/api/chatops/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, actorId: activeUser.id }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        message?: string;
        state?: ItsmWorkspaceState;
      };
      if (!resp.ok || !data.state) {
        return {
          ok: false,
          message: data.error || data.message || 'Comando rejeitado.',
        };
      }
      skipNextServerSaveRef.current = true;
      setState(data.state);
      return { ok: true, message: data.message || 'Comando executado.' };
    } catch {
      return { ok: false, message: 'Erro de comunicação com webhook ChatOps.' };
    }
  };

  const triggerMonitoringIngest = async (payload: {
    source: MonitoringEvent['source'];
    assetIdOrTag: string;
    metricName: string;
    metricValue: string;
    severity: MonitoringEvent['severity'];
    message: string;
    cpuPct?: number;
    tempC?: number;
    autoCreateIncident?: boolean;
  }): Promise<{ ok: boolean; message: string }> => {
    try {
      const resp = await fetch('/api/monitoring/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        createdTicket?: Ticket | null;
        event?: MonitoringEvent;
        state?: ItsmWorkspaceState;
      };
      if (!resp.ok || !data.state) {
        return { ok: false, message: data.error || 'Falha ao ingerir telemetria.' };
      }
      skipNextServerSaveRef.current = true;
      setState(data.state);
      return {
        ok: true,
        message: `Telemetria ${payload.source} aplicada em ${data.event?.assetTag ?? payload.assetIdOrTag}${data.createdTicket ? ` · Incidente ${data.createdTicket.code} aberto` : ''}.`,
      };
    } catch {
      return { ok: false, message: 'Erro de rede no coletor de monitoração.' };
    }
  };

  const addSoftwareLicense = (
    input: Omit<SoftwareLicense, 'id'>
  ): SoftwareLicense => {
    const created: SoftwareLicense = { ...input, id: `lic-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      softwareLicenses: [created, ...prev.softwareLicenses],
    }));
    return created;
  };

  const addSslCertificate = (
    input: Omit<SslCertificateRecord, 'id'>
  ): SslCertificateRecord => {
    const created: SslCertificateRecord = { ...input, id: `ssl-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      sslCertificates: [created, ...prev.sslCertificates],
    }));
    return created;
  };

  const importDiscoveredAssets = (assetsToAdd: Array<Omit<Asset, 'id'>>): number => {
    const baseTs = Date.now();
    const created = assetsToAdd.map((item, idx) => ({
      ...item,
      id: `ast-disc-${baseTs}-${idx}`,
    }));
    setState((prev) => ({
      ...prev,
      assets: [...created, ...prev.assets],
      notifications: [
        {
          id: `notif-disc-${baseTs}`,
          title: `Discovery CMDB concluído`,
          message: `${created.length} ativo(s) importado(s) para o inventário.`,
          severity: 'success' as const,
          module: 'cmdb' as const,
          createdAt: new Date(baseTs).toISOString(),
          read: false,
        },
        ...prev.notifications,
      ].slice(0, 60),
    }));
    return created.length;
  };

  const createOnCallShift = (
    input: Omit<OnCallShift, 'id'>
  ): OnCallShift => {
    const created: OnCallShift = { ...input, id: `oc-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      onCallShifts: [created, ...prev.onCallShifts],
    }));
    return created;
  };

  const updateStatusComponent = (
    componentId: string,
    status: StatusServiceComponent['status']
  ) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      statusComponents: prev.statusComponents.map((c) =>
        c.id === componentId ? { ...c, status, updatedAt: nowIso } : c
      ),
    }));
  };

  const toggleChatOpsConnector = (connectorId: string) => {
    setState((prev) => ({
      ...prev,
      chatOpsConnectors: prev.chatOpsConnectors.map((c) =>
        c.id === connectorId ? { ...c, enabled: !c.enabled } : c
      ),
    }));
  };

  const markNotificationRead = (notificationId: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      ),
    }));
  };

  const markAllNotificationsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const uploadEvidenceFileToServer = async (
    file: File
  ): Promise<{
    fileName: string;
    mimeType: string;
    sizeLabel: string;
    sha256Hash: string;
    summaryOrUrl: string;
  } | null> => {
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 1) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Content = btoa(binary);
      const resp = await fetch('/api/attachments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Content,
        }),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        attachment: {
          fileName: string;
          mimeType: string;
          sizeBytes: number;
          sha256Hash: string;
        };
        downloadUrl: string;
      };
      return {
        fileName: data.attachment.fileName,
        mimeType: data.attachment.mimeType,
        sizeLabel: `${Math.max(1, Math.round(data.attachment.sizeBytes / 1024))} KB`,
        sha256Hash: data.attachment.sha256Hash,
        summaryOrUrl: data.downloadUrl,
      };
    } catch {
      return null;
    }
  };

  return (
    <ItsmContext.Provider
      value={{
        state,
        activeUser,
        nowMs,
        setActiveUserId,
        setActiveClientFilter,
        createClientCompany,
        updateClientCompany,
        deleteClientCompany,
        createClientUser,
        createUserProfile,
        updateUserProfile,
        deleteUserProfile,
        createSupportGroup,
        updateSupportGroup,
        createClientContract,
        updateClientContract,
        deleteClientContract,
        updateContractSlaPolicy,
        applyTierSlaPresetToContract,
        createCatalogItem,
        updateCatalogItem,
        deleteCatalogItem,
        createTicket,
        updateTicket,
        addTicketComment,
        addTicketTask,
        toggleTicketTask,
        promoteTicketToProblem,
        createRack,
        updateRack,
        deleteRack,
        createAsset,
        updateAsset,
        deleteAsset,
        createChange,
        voteCabChange,
        advanceChangeStage,
        createProblem,
        updateProblem,
        createArticle,
        incrementArticleView,
        markArticleHelpful,
        updateSlaPolicy,
        toggleAutomationRule,
        createAutomationRule,
        deleteAutomationRule,
        createMacroTemplate,
        updateMacroTemplate,
        deleteMacroTemplate,
        toggleShift,
        toggleTicketTimer,
        createFeedPost,
        toggleFeedLike,
        updateEmailAlertRule,
        recordEmailAlertLog,
        createGovernanceProcess,
        transitionGovernanceProcess,
        voteGovernanceApproval,
        decideAccessReviewItem,
        updateCapaActionStatus,
        addGovernanceEvidence,
        createGovernanceDiagram,
        updateGovernanceDiagram,
        deleteGovernanceDiagram,
        resetDemoData,
        exportWorkspaceJson,
        importWorkspaceJson,
        wsConnected,
        serverSyncStatus,
        geminiConfigured,
        onlineViewersByTicket,
        sendTicketPresence,
        switchAuthenticatedUser,
        submitTicketCsat,
        runPlaybookSweepNow,
        triggerInboundEmailWebhook,
        triggerChatOpsCommand,
        triggerMonitoringIngest,
        addSoftwareLicense,
        addSslCertificate,
        importDiscoveredAssets,
        createOnCallShift,
        updateStatusComponent,
        toggleChatOpsConnector,
        markNotificationRead,
        markAllNotificationsRead,
        uploadEvidenceFileToServer,
      }}
    >
      {children}
    </ItsmContext.Provider>
  );
}

export function useItsm() {
  const ctx = useContext(ItsmContext);
  if (!ctx) {
    throw new Error('useItsm deve ser utilizado dentro de ItsmProvider');
  }
  return ctx;
}
