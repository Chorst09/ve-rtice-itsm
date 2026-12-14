export type TicketType = 'incident' | 'request' | 'problem' | 'change';

export type TicketStatus =
  | 'new'
  | 'triage'
  | 'in_progress'
  | 'waiting_user'
  | 'resolved'
  | 'closed';

export type ImpactLevel = 'low' | 'medium' | 'high' | 'enterprise';
export type UrgencyLevel = 'low' | 'medium' | 'high' | 'critical';
export type PriorityLevel = 'P1' | 'P2' | 'P3' | 'P4';
export type TicketChannel = 'Portal' | 'E-mail' | 'Chat' | 'Telefone';

export interface TicketComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  isInternal: boolean;
  content: string;
  createdAt: string;
}

export interface TicketTask {
  id: string;
  title: string;
  done: boolean;
  assigneeName?: string;
}

export interface TicketHistoryEvent {
  id: string;
  actorName: string;
  action: string;
  detail?: string;
  timestamp: string;
}

export interface Ticket {
  id: string;
  code: string;
  type: TicketType;
  title: string;
  description: string;
  status: TicketStatus;
  impact: ImpactLevel;
  urgency: UrgencyLevel;
  priority: PriorityLevel;
  category: string;
  subcategory: string;
  requesterId: string;
  clientId: string;
  contractId: string | null;
  assigneeId: string | null;
  groupId: string;
  assetId: string | null;
  relatedProblemId: string | null;
  relatedChangeId: string | null;
  channel: TicketChannel;
  slaResponseDueAt: string;
  slaResolutionDueAt: string;
  slaPausedAt?: string | null;
  slaPausedSeconds?: number;
  parentTicketId?: string | null;
  externalRef?: string | null;
  csat?: {
    rating: 1 | 2 | 3 | 4 | 5;
    comment: string;
    submittedAt: string;
    respondentName: string;
  } | null;
  firstRespondedAt: string | null;
  resolvedAt: string | null;
  timeSpentSeconds: number;
  activeTimerStartedAt: string | null;
  createdAt: string;
  updatedAt: string;
  comments: TicketComment[];
  tasks: TicketTask[];
  history: TicketHistoryEvent[];
}

export type FeedPostType = 'announcement' | 'incident_alert' | 'update';

export interface FeedPost {
  id: string;
  authorId: string;
  type: FeedPostType;
  title: string;
  content: string;
  createdAt: string;
  likes: string[];
  pinned?: boolean;
  linkedTicketId?: string | null;
  linkedChangeId?: string | null;
}

export type AssetType =
  | 'server'
  | 'storage'
  | 'switch'
  | 'firewall'
  | 'database'
  | 'cloud'
  | 'network'
  | 'workstation'
  | 'software';

export type AssetStatus = 'production' | 'maintenance' | 'incident' | 'decommissioned';
export type AssetCriticality = 'tier1' | 'tier2' | 'tier3';

export interface NetworkInterfaceConfig {
  id: string;
  interfaceName: string;
  vlan: string;
  ipAddress: string;
  gateway: string;
  dnsServers?: string;
  macAddress?: string;
  linkSpeed: string;
  bondMode?: string;
}

export type AccessPolicyAction = 'allow' | 'mfa_required' | 'pam_approval' | 'deny';

export interface AccessPolicyRule {
  id: string;
  name: string;
  source: string;
  protocolPort: string;
  authMethod: string;
  allowedRoles: string;
  action: AccessPolicyAction;
  notes?: string;
}

export interface HostedApplication {
  id: string;
  name: string;
  version: string;
  environment: 'Produção' | 'Homologação' | 'DR / Standby' | 'Gerência';
  runtimeStack: string;
  portAndProtocol: string;
  accessUrl: string;
  accessType: string;
  accessAccountOrRole: string;
  vaultReference: string;
  status: 'running' | 'degraded' | 'maintenance';
  ownerTeam: string;
  documentationMarkdown: string;
  lastUpdatedAt: string;
}

export interface DatacenterRack {
  id: string;
  code: string;
  name: string;
  clientId: string | null;
  datacenterLocation: string;
  zone: string;
  totalU: number;
  powerCapacityKw: number;
  accentHex: string;
  notes?: string;
}

export interface Asset {
  id: string;
  tag: string;
  name: string;
  type: AssetType;
  status: AssetStatus;
  criticality: AssetCriticality;
  clientId?: string | null;
  ownerGroupId: string;
  custodianName: string;
  location: string;
  ipOrEndpoint: string;
  osOrVersion: string;
  dependsOnIds: string[];
  costMonthlyBrl: number;
  warrantyUntil: string;
  notes: string;
  rackId?: string;
  rackZone?: string;
  uPosition?: number;
  uHeight?: number;
  powerWatts?: number;
  tempC?: number;
  cpuPct?: number;
  portsInfo?: string;
  hardwareModel?: string;
  hostname?: string;
  managementUrl?: string;
  domainOrVrf?: string;
  networkInterfaces?: NetworkInterfaceConfig[];
  accessPolicies?: AccessPolicyRule[];
  hostedApps?: HostedApplication[];
  lastTelemetryAt?: string;
  telemetrySource?: string;
}

export type ChangeType = 'standard' | 'normal' | 'emergency';
export type ChangeStage =
  | 'draft'
  | 'cab_review'
  | 'approved'
  | 'scheduled'
  | 'implemented'
  | 'rejected';

export interface CabApproval {
  memberId: string;
  memberName: string;
  memberRole: string;
  decision: 'pending' | 'approved' | 'rejected';
  comment?: string;
  decidedAt?: string;
}

export interface ChangeRecord {
  id: string;
  code: string;
  title: string;
  type: ChangeType;
  stage: ChangeStage;
  riskLevel: 'low' | 'medium' | 'high';
  affectedAssetIds: string[];
  requesterId: string;
  assigneeId: string;
  windowStart: string;
  windowEnd: string;
  justification: string;
  implementationPlan: string;
  rollbackPlan: string;
  cabApprovals: CabApproval[];
  createdAt: string;
}

export interface ProblemRecord {
  id: string;
  code: string;
  title: string;
  status: 'investigating' | 'root_cause_identified' | 'known_error' | 'resolved';
  rootCause: string;
  workaround: string;
  linkedTicketIds: string[];
  affectedAssetId: string | null;
  ownerId: string;
  createdAt: string;
}

export interface KbArticle {
  id: string;
  code: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  authorName: string;
  updatedAt: string;
  views: number;
  helpfulCount: number;
  isKnownError?: boolean;
}

export interface CatalogField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'textarea' | 'date';
  required?: boolean;
  options?: string[];
  placeholder?: string;
}

export interface CatalogItem {
  id: string;
  clientId?: string | null;
  title: string;
  category: string;
  description: string;
  defaultType: TicketType;
  defaultPriority: PriorityLevel;
  defaultGroupId: string;
  slaHours: number;
  requiresApproval: boolean;
  estimatedDelivery: string;
  fields: CatalogField[];
}

export interface SlaPolicy {
  priority: PriorityLevel;
  label: string;
  responseMinutes: number;
  resolutionMinutes: number;
  coverage: '24x7' | 'Comercial (08h-18h)';
}

export type PlaybookTriggerEvent =
  | 'ticket_created'
  | 'sla_risk'
  | 'sla_breached'
  | 'idle_4h'
  | 'monitoring_alert'
  | 'exception_expiring';

export interface AutomationRule {
  id: string;
  name: string;
  active: boolean;
  triggerEvent?: PlaybookTriggerEvent;
  conditionField: 'category' | 'channel' | 'keyword';
  conditionValue: string;
  targetGroupId: string;
  targetPriority?: PriorityLevel;
  actionAddInternalNote?: string;
  actionWebhookUrl?: string;
  actionCreateGovernanceFlow?: GovernanceFlowType | null;
  lastExecutedAt?: string | null;
  executionsCount: number;
}

export interface MacroTemplate {
  id: string;
  title: string;
  category: string;
  body: string;
  setStatus?: TicketStatus;
  isInternal?: boolean;
}

export interface SupportGroup {
  id: string;
  name: string;
  level: 'N1' | 'N2' | 'N3' | 'CAB' | 'SecOps';
  description: string;
  leadId: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  department: string;
  jobTitle: string;
  role: 'admin' | 'agent' | 'requester';
  clientId?: string | null;
  groupId?: string;
  avatarUrl?: string;
  vip?: boolean;
}

export type ServiceTierLevel =
  | 'Bronze · Comercial'
  | 'Prata · Estendido'
  | 'Ouro · 24x7'
  | 'Platinum · Missão Crítica';

export type ClientStatus = 'active' | 'onboarding' | 'suspended';
export type ContractStatus = 'active' | 'renewing' | 'suspended' | 'expired';
export type BillingModel =
  | 'fixed_monthly'
  | 'hours_bank'
  | 'per_ticket'
  | 'hybrid';

export interface ClientCompany {
  id: string;
  code: string;
  name: string;
  legalName: string;
  cnpj: string;
  segment: string;
  serviceTier: ServiceTierLevel;
  status: ClientStatus;
  accountManagerName: string;
  primaryContactEmail: string;
  supportHours: string;
  dedicatedGroupIds?: string[];
  notes: string;
  createdAt: string;
}

export interface ClientContract {
  id: string;
  clientId: string;
  code: string;
  title: string;
  serviceTier: ServiceTierLevel;
  billingModel: BillingModel;
  monthlyFeeBrl: number;
  includedHoursPerMonth: number;
  consumedHoursBaseline: number;
  extraHourRateBrl: number;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  status: ContractStatus;
  serviceLevelsSummary: string;
  slaPolicies: SlaPolicy[];
}

export type EmailAlertEventType =
  | 'p1_created'
  | 'sla_risk'
  | 'cab_pending'
  | 'ticket_resolved';

export interface EmailAlertRule {
  id: string;
  event: EmailAlertEventType;
  label: string;
  description: string;
  enabled: boolean;
  recipientEmail: string;
}

export interface EmailAlertLog {
  id: string;
  ticketCode: string;
  recipient: string;
  provider: 'Microsoft 365';
  eventLabel: string;
  sentAt: string;
  status: 'sent' | 'error';
  detail?: string;
}

export type GovernanceFlowType =
  | 'policy_exception'
  | 'access_review'
  | 'capa'
  | 'critical_change';

export type GovernanceRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type GovernanceStatus =
  | 'draft'
  | 'risk_review'
  | 'pending_approval'
  | 'active'
  | 'expired'
  | 'revoked'
  | 'closed'
  | 'scheduled'
  | 'in_review'
  | 'remediation_pending'
  | 'certified'
  | 'open'
  | 'action_in_progress'
  | 'awaiting_verification'
  | 'verified_closed'
  | 'overdue'
  | 'cab_review'
  | 'approved'
  | 'implemented'
  | 'rolled_back'
  | 'rejected';

export interface GovernanceApproval {
  id: string;
  authorityLabel: string;
  requiredRole: 'secops' | 'cab' | 'admin';
  memberId?: string;
  memberName?: string;
  memberRole?: string;
  decision: 'pending' | 'approved' | 'rejected';
  justification?: string;
  decidedAt?: string;
}

export interface GovernanceEvidence {
  id: string;
  fileName: string;
  mimeType: string;
  sizeLabel: string;
  sha256Hash: string;
  summaryOrUrl: string;
  uploadedById: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface GovernanceAuditEntry {
  id: string;
  processId: string;
  processCode: string;
  flowType: GovernanceFlowType;
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  fieldChanged?: string;
  previousValue?: string;
  newValue?: string;
  justification: string;
  evidenceIds: string[];
  timestamp: string;
  integrityHash: string;
}

export interface PolicyExceptionPayload {
  policyReference: string;
  scopeDescription: string;
  compensatingControls: string;
  expiresAt: string;
  renewalCount: number;
  autoRevokeOnExpiry: boolean;
}

export interface AccessReviewItem {
  id: string;
  principalName: string;
  accountType: 'human' | 'service' | 'pam';
  systemOrAssetName: string;
  privilegeLevel: string;
  lastActivity: string;
  decision: 'pending' | 'confirmed' | 'revoked' | 'adjusted';
  justification?: string;
  decidedByName?: string;
  decidedAt?: string;
  linkedRemediationTicketId?: string | null;
}

export interface AccessReviewPayload {
  reviewCycle: string;
  dueDate: string;
  items: AccessReviewItem[];
}

export interface CapaActionItem {
  id: string;
  title: string;
  actionType: 'corrective' | 'preventive';
  ownerId: string;
  ownerName: string;
  dueDate: string;
  status: 'open' | 'in_progress' | 'verified';
  evidenceId?: string | null;
}

export interface CapaPayload {
  originType: 'incident_p1' | 'change_failure' | 'audit_finding' | 'problem';
  originReference: string;
  rootCauseSummary: string;
  dueDate: string;
  actionItems: CapaActionItem[];
  effectivenessVerifiedByName?: string;
  effectivenessVerifiedAt?: string;
}

export interface CriticalChangePayload {
  authorityTier: 'tier_cab' | 'tier_executive_ciso';
  minimumApprovalsRequired: number;
  windowStart: string;
  windowEnd: string;
  justification: string;
  implementationPlan: string;
  rollbackPlan: string;
  preChangeChecklistOk: boolean;
  postImplementationNotes?: string;
}

export interface GovernanceProcess {
  id: string;
  code: string;
  flowType: GovernanceFlowType;
  title: string;
  description: string;
  status: GovernanceStatus;
  riskLevel: GovernanceRiskLevel;
  clientId: string;
  requesterId: string;
  ownerGroupId: string;
  assigneeId: string | null;
  linkedTicketId?: string | null;
  linkedChangeId?: string | null;
  linkedProblemId?: string | null;
  affectedAssetIds: string[];
  approvals: GovernanceApproval[];
  evidences: GovernanceEvidence[];
  exceptionData?: PolicyExceptionPayload;
  accessReviewData?: AccessReviewPayload;
  capaData?: CapaPayload;
  criticalChangeData?: CriticalChangePayload;
  createdAt: string;
  updatedAt: string;
}

export type BpmnNodeType =
  | 'start'
  | 'activity'
  | 'subprocess'
  | 'gateway'
  | 'end';

export interface BpmnLane {
  id: string;
  title: string;
  roleHint?: string;
}

export interface BpmnNode {
  id: string;
  laneId: string;
  type: BpmnNodeType;
  label: string;
  x: number;
  y: number;
  linkedStage?: GovernanceStatus;
  subDiagramId?: string;
}

export interface BpmnEdge {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
}

export interface GovernanceProcessDiagram {
  id: string;
  code: string;
  title: string;
  flowType: GovernanceFlowType | 'macro';
  ownerLabel: string;
  description: string;
  lanes: BpmnLane[];
  nodes: BpmnNode[];
  edges: BpmnEdge[];
  updatedAt: string;
}

export interface SoftwareLicense {
  id: string;
  clientId: string;
  softwareName: string;
  vendor: string;
  licenseModel: 'Por Usuário' | 'Por Core' | 'Enterprise SaaS' | 'Perpétua';
  seatsTotal: number;
  seatsUsed: number;
  monthlyCostBrl: number;
  renewalDate: string;
  assetId?: string | null;
  complianceStatus: 'compliant' | 'warning' | 'overallocated';
}

export interface SslCertificateRecord {
  id: string;
  clientId: string;
  commonName: string;
  issuer: string;
  environment: string;
  assetId?: string | null;
  expiresAt: string;
  autoRenew: boolean;
}

export interface MonitoringEvent {
  id: string;
  source: 'Zabbix' | 'Prometheus' | 'Grafana' | 'Datadog' | 'Azure Monitor';
  assetId: string;
  assetTag: string;
  metricName: string;
  metricValue: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  receivedAt: string;
  linkedTicketId?: string | null;
  blastRadiusCount: number;
}

export interface OnCallShift {
  id: string;
  groupId: string;
  primaryUserId: string;
  secondaryUserId: string;
  startDate: string;
  endDate: string;
  contactChannel: string;
  notes?: string;
}

export type ServiceComponentHealth =
  | 'operational'
  | 'degraded'
  | 'partial_outage'
  | 'major_outage'
  | 'maintenance';

export interface StatusServiceComponent {
  id: string;
  clientId: string;
  name: string;
  category: string;
  status: ServiceComponentHealth;
  uptime30dPct: number;
  linkedAssetId?: string | null;
  updatedAt: string;
}

export interface ChatOpsConnector {
  id: string;
  provider: 'Microsoft Teams' | 'Slack' | 'WhatsApp Business' | 'E-mail Gateway';
  channelName: string;
  webhookEndpoint: string;
  enabled: boolean;
  allowTicketCreation: boolean;
  allowCabApprovals: boolean;
  lastEventAt?: string | null;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  module: AppModule;
  entityId?: string;
  createdAt: string;
  read: boolean;
}

export interface ItsmWorkspaceState {
  activeUserId: string;
  activeClientFilter: string | 'all';
  shiftStartedAt: string | null;
  shiftAccumulatedSeconds: number;
  clients: ClientCompany[];
  contracts: ClientContract[];
  racks: DatacenterRack[];
  feedPosts: FeedPost[];
  tickets: Ticket[];
  assets: Asset[];
  changes: ChangeRecord[];
  problems: ProblemRecord[];
  governanceProcesses: GovernanceProcess[];
  governanceAuditLogs: GovernanceAuditEntry[];
  governanceDiagrams: GovernanceProcessDiagram[];
  articles: KbArticle[];
  catalog: CatalogItem[];
  slaPolicies: SlaPolicy[];
  automations: AutomationRule[];
  macros: MacroTemplate[];
  groups: SupportGroup[];
  users: UserProfile[];
  emailAlertRules: EmailAlertRule[];
  emailAlertLogs: EmailAlertLog[];
  softwareLicenses: SoftwareLicense[];
  sslCertificates: SslCertificateRecord[];
  monitoringEvents: MonitoringEvent[];
  onCallShifts: OnCallShift[];
  statusComponents: StatusServiceComponent[];
  chatOpsConnectors: ChatOpsConnector[];
  notifications: AppNotification[];
}

export type AppModule =
  | 'home'
  | 'portal'
  | 'feed'
  | 'dashboard'
  | 'tickets'
  | 'clients'
  | 'catalog'
  | 'cmdb'
  | 'changes'
  | 'governance'
  | 'knowledge'
  | 'alerts'
  | 'admin';
