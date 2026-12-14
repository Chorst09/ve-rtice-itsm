import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialSeedState } from '../src/data/seedData.ts';
import { sweepExpiredProcesses } from '../src/services/governanceWorkflow.ts';
import type { GovernanceAuditEntry, ItsmWorkspaceState } from '../src/types/itsm.ts';

const DATA_DIR = path.resolve(process.env['VERTICE_DATA_DIR'] || 'data');
const WORKSPACE_FILE = path.join(DATA_DIR, 'workspace.json');
const AUDIT_FILE = path.join(DATA_DIR, 'audit-trail.ndjson');
const ATTACHMENTS_DIR = path.join(DATA_DIR, 'attachments');

export interface AttachmentMetadata {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string;
  storedFileName: string;
  uploadedAt: string;
}

const attachmentIndex = new Map<string, AttachmentMetadata>();

function ensureDataDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });
}

function hydrateWithDefaults(raw: Partial<ItsmWorkspaceState>): ItsmWorkspaceState {
  const seed = createInitialSeedState();
  const baseProcesses =
    Array.isArray(raw.governanceProcesses) && raw.governanceProcesses.length > 0
      ? raw.governanceProcesses
      : seed.governanceProcesses;
  const baseLogs =
    Array.isArray(raw.governanceAuditLogs) && raw.governanceAuditLogs.length > 0
      ? raw.governanceAuditLogs
      : seed.governanceAuditLogs;
  const swept = sweepExpiredProcesses(baseProcesses, baseLogs);

  return {
    ...seed,
    ...raw,
    clients:
      Array.isArray(raw.clients) && raw.clients.length > 0
        ? raw.clients
        : seed.clients,
    contracts:
      Array.isArray(raw.contracts) && raw.contracts.length > 0
        ? raw.contracts
        : seed.contracts,
    racks: Array.isArray(raw.racks) && raw.racks.length > 0 ? raw.racks : seed.racks,
    assets:
      Array.isArray(raw.assets) && raw.assets.length > 0
        ? raw.assets
        : seed.assets,
    users:
      Array.isArray(raw.users) && raw.users.length > 0 ? raw.users : seed.users,
    groups:
      Array.isArray(raw.groups) && raw.groups.length > 0
        ? raw.groups
        : seed.groups,
    tickets: Array.isArray(raw.tickets) ? raw.tickets : seed.tickets,
    governanceProcesses: swept.processes,
    governanceAuditLogs: [...swept.addedLogs, ...baseLogs],
    governanceDiagrams:
      Array.isArray(raw.governanceDiagrams) && raw.governanceDiagrams.length > 0
        ? raw.governanceDiagrams
        : seed.governanceDiagrams,
    softwareLicenses: Array.isArray(raw.softwareLicenses)
      ? raw.softwareLicenses
      : seed.softwareLicenses,
    sslCertificates: Array.isArray(raw.sslCertificates)
      ? raw.sslCertificates
      : seed.sslCertificates,
    monitoringEvents: Array.isArray(raw.monitoringEvents)
      ? raw.monitoringEvents
      : seed.monitoringEvents,
    onCallShifts: Array.isArray(raw.onCallShifts)
      ? raw.onCallShifts
      : seed.onCallShifts,
    statusComponents: Array.isArray(raw.statusComponents)
      ? raw.statusComponents
      : seed.statusComponents,
    chatOpsConnectors: Array.isArray(raw.chatOpsConnectors)
      ? raw.chatOpsConnectors
      : seed.chatOpsConnectors,
    notifications: Array.isArray(raw.notifications)
      ? raw.notifications
      : seed.notifications,
  };
}

let cachedWorkspace: ItsmWorkspaceState | null = null;
let workspaceRevision = 1;

export function getWorkspaceRevision(): number {
  return workspaceRevision;
}

export function loadWorkspaceState(): ItsmWorkspaceState {
  if (cachedWorkspace) return cachedWorkspace;
  ensureDataDirs();
  try {
    if (fs.existsSync(WORKSPACE_FILE)) {
      const content = fs.readFileSync(WORKSPACE_FILE, 'utf8');
      const parsed = JSON.parse(content) as Partial<ItsmWorkspaceState>;
      cachedWorkspace = hydrateWithDefaults(parsed);
      return cachedWorkspace;
    }
  } catch (err) {
    console.error('Falha ao carregar workspace persistido, recriando seed:', err);
  }
  const initial = createInitialSeedState();
  saveWorkspaceState(initial);
  return initial;
}

export function saveWorkspaceState(nextState: ItsmWorkspaceState): number {
  ensureDataDirs();
  const normalized = hydrateWithDefaults(nextState);
  const previousAuditIds = new Set(
    (cachedWorkspace?.governanceAuditLogs ?? []).map((a) => a.id)
  );
  cachedWorkspace = normalized;
  workspaceRevision += 1;

  const tmpFile = `${WORKSPACE_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(normalized, null, 2), 'utf8');
  fs.renameSync(tmpFile, WORKSPACE_FILE);

  const newEntries = normalized.governanceAuditLogs.filter(
    (a) => !previousAuditIds.has(a.id)
  );
  if (newEntries.length > 0) {
    appendAuditEntriesToDisk(newEntries);
  }
  return workspaceRevision;
}

export function appendAuditEntriesToDisk(entries: GovernanceAuditEntry[]): void {
  ensureDataDirs();
  if (entries.length === 0) return;
  const lines = entries
    .slice()
    .reverse()
    .map((entry) => JSON.stringify(entry))
    .join('\n');
  fs.appendFileSync(AUDIT_FILE, `${lines}\n`, 'utf8');
}

export function readAuditTrailVerification(): {
  totalLines: number;
  lastIntegrityHash: string;
  fileExists: boolean;
  verifiedAt: string;
} {
  ensureDataDirs();
  if (!fs.existsSync(AUDIT_FILE)) {
    const ws = loadWorkspaceState();
    return {
      totalLines: ws.governanceAuditLogs.length,
      lastIntegrityHash: ws.governanceAuditLogs[0]?.integrityHash ?? 'GENESIS',
      fileExists: false,
      verifiedAt: new Date().toISOString(),
    };
  }
  const lines = fs
    .readFileSync(AUDIT_FILE, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  let lastHash = 'GENESIS';
  if (lines.length > 0) {
    try {
      const parsed = JSON.parse(lines[lines.length - 1]) as GovernanceAuditEntry;
      lastHash = parsed.integrityHash || lastHash;
    } catch {
      // ignore malformed trailing line
    }
  }
  return {
    totalLines: lines.length,
    lastIntegrityHash: lastHash,
    fileExists: true,
    verifiedAt: new Date().toISOString(),
  };
}

const ALLOWED_MIME_PREFIXES = [
  'application/pdf',
  'text/',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/octet-stream',
];

export function saveAttachmentToDisk(params: {
  fileName: string;
  mimeType: string;
  base64Content: string;
}): AttachmentMetadata {
  ensureDataDirs();
  const safeBaseName = path
    .basename(params.fileName || 'evidencia.bin')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 100);
  const mimeType = ALLOWED_MIME_PREFIXES.some((p) =>
    params.mimeType.toLowerCase().startsWith(p)
  )
    ? params.mimeType
    : 'application/octet-stream';

  const cleanBase64 = params.base64Content.includes(',')
    ? params.base64Content.split(',').pop() || ''
    : params.base64Content;
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    throw new Error('Arquivo vazio ou acima do limite permitido (2 MB).');
  }

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const id = `att-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const storedFileName = `${id}-${safeBaseName}`;
  const targetPath = path.resolve(ATTACHMENTS_DIR, storedFileName);
  if (!targetPath.startsWith(ATTACHMENTS_DIR + path.sep)) {
    throw new Error('Caminho de arquivo inválido.');
  }

  fs.writeFileSync(targetPath, buffer);
  const meta: AttachmentMetadata = {
    id,
    fileName: safeBaseName,
    mimeType,
    sizeBytes: buffer.length,
    sha256Hash,
    storedFileName,
    uploadedAt: new Date().toISOString(),
  };
  attachmentIndex.set(id, meta);
  return meta;
}

export function getAttachmentFromDisk(attachmentId: string): {
  meta: AttachmentMetadata;
  filePath: string;
} | null {
  const cleanId = attachmentId.replace(/[^a-zA-Z0-9_-]/g, '');
  const meta = attachmentIndex.get(cleanId);
  if (!meta) return null;
  const resolved = path.resolve(ATTACHMENTS_DIR, meta.storedFileName);
  if (!resolved.startsWith(ATTACHMENTS_DIR + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return { meta, filePath: resolved };
}
