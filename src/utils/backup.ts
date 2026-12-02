import type {
  AutoBackupConfig,
  AutoDeclarationProfile,
  BackupDataBundle,
  BackupImportMode,
  BackupRecordCounts,
  BackupSnapshotMeta,
  BackupTriggerKind,
  ClaimRecord,
  ClientRecord,
  InsurerRule,
  PdfFormTemplate,
  PolicyTypeDefinition,
  RepairShop,
  SinistroFlowBackupFile,
} from '../types/claims';
import { BUILT_IN_PDF_TEMPLATES } from '../data/pdfTemplates';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';

export const BACKUP_FORMAT_ID = 'sinistroflow-backup' as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;
export const BACKUP_APP_VERSION = '3.6.0';
export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

const CONFIG_STORAGE_KEY = 'sinistroflow_auto_backup_config_v1';
const LOCAL_SNAPSHOTS_STORAGE_KEY = 'sinistroflow_local_backup_snapshots_v1';
const MAX_LOCAL_SNAPSHOTS = 12;

export const DEFAULT_AUTO_BACKUP_CONFIG: AutoBackupConfig = {
  enabled: true,
  intervalMinutes: 30,
  backupOnChange: true,
  maxSnapshots: 15,
  autoDownloadFile: false,
  syncDriveWhenConnected: false,
  lastBackupAt: null,
  lastChangeHash: null,
};

interface StoredLocalSnapshot {
  meta: BackupSnapshotMeta;
  payload: SinistroFlowBackupFile;
}

export interface BackupValidationResult {
  ok: boolean;
  error?: string;
  warnings: string[];
  backup?: SinistroFlowBackupFile;
  detectedFormat?: 'sinistroflow-backup-v1' | 'legacy-drive-state';
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizePlainValue(value: unknown, depth = 0): unknown {
  if (depth > 14) return null;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePlainValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      clean[key] = sanitizePlainValue(val, depth + 1);
    }
    return clean;
  }
  return null;
}

export function computeBundleCounts(bundle: BackupDataBundle): BackupRecordCounts {
  return {
    claims: Array.isArray(bundle.claims) ? bundle.claims.length : 0,
    rules: Array.isArray(bundle.rules) ? bundle.rules.length : 0,
    clients: Array.isArray(bundle.clients) ? bundle.clients.length : 0,
    shops: Array.isArray(bundle.shops) ? bundle.shops.length : 0,
    customTemplates: Array.isArray(bundle.templates)
      ? bundle.templates.filter((t) => t && !t.isBuiltIn).length
      : 0,
  };
}

export function computeDataFingerprint(bundle: BackupDataBundle): string {
  const customTemplates = bundle.templates.filter((t) => !t.isBuiltIn);
  const raw = JSON.stringify({
    c: bundle.claims.map((x) => [
      x.id,
      x.protocol,
      x.stage,
      x.insurerClaimNumber ?? '',
      x.workflow?.steps?.length ?? 0,
      x.workflow?.lastActivityAt ?? '',
      x.history?.length ?? 0,
      x.notes ?? '',
    ]),
    r: bundle.rules.map((x) => [x.id, x.insurer, x.coverage, x.slaDays, x.checklist?.length ?? 0]),
    cl: bundle.clients.map((x) => [x.id, x.name, x.phone, x.policies?.length ?? 0]),
    s: bundle.shops.map((x) => [x.id, x.name, x.phone]),
    t: customTemplates.map((x) => [x.id, x.name, x.fields?.length ?? 0]),
    pt: (bundle.policyTypes ?? []).map((x) => [x.id, x.name, x.workflowTemplateKey, x.defaultCoverages?.length ?? 0]),
    wf: bundle.workflowConfig ? [bundle.workflowConfig.warningDaysBeforeDue, bundle.workflowConfig.autoPartsChaseIntervalDays] : null,
    eml: bundle.emlConfig ? [bundle.emlConfig.bodyFormat, bundle.emlConfig.fileNamePattern, bundle.emlConfig.openingSubjectTemplate] : null,
    adp: (bundle.autoDeclarationProfiles ?? []).map((x) => [x.id, x.name, x.insurer ?? '', x.isDefault ? 1 : 0, x.templateText?.length ?? 0]),
  });
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0') + '-' + raw.length;
}

export function buildBackupPayload(
  bundle: BackupDataBundle,
  source: SinistroFlowBackupFile['source'] = 'manual-export',
  notes?: string
): SinistroFlowBackupFile {
  const customTemplates = bundle.templates.filter((t) => !t.isBuiltIn);
  const cleanBundle: BackupDataBundle = {
    claims: bundle.claims,
    rules: bundle.rules,
    clients: bundle.clients,
    shops: bundle.shops,
    templates: customTemplates,
    policyTypes: bundle.policyTypes,
    flowQuestionsConfig: bundle.flowQuestionsConfig,
    workflowConfig: bundle.workflowConfig,
    emlConfig: bundle.emlConfig,
    autoDeclarationProfiles: bundle.autoDeclarationProfiles,
  };
  return {
    format: BACKUP_FORMAT_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: BACKUP_APP_VERSION,
    exportedAt: new Date().toISOString(),
    source,
    notes,
    summary: computeBundleCounts(cleanBundle),
    data: cleanBundle,
  };
}

export function buildBackupTemplateModel(): SinistroFlowBackupFile {
  const exampleDate = new Date().toISOString().slice(0, 10);
  const sampleBundle: BackupDataBundle = {
    claims: [
      {
        id: 'claim-modelo-001',
        protocol: 'SIN-2026-0001',
        clientId: 'cli-modelo-001',
        clientName: 'Nome do Segurado Exemplo',
        clientDocumentId: '000.000.000-00',
        clientPhone: '(46) 99999-0000',
        clientEmail: 'segurado@exemplo.com.br',
        boletoStatus: 'Pago',
        policyId: 'pol-modelo-001',
        policyNumber: 'AP-0000001',
        insurer: 'Porto Seguro',
        policyType: 'Auto',
        policyVigenciaStart: '2026-01-01',
        policyVigenciaEnd: '2027-01-01',
        vehiclePlate: 'ABC-1D23',
        coverage: 'Colisão / Compreensiva (Segurado)',
        occurrenceDate: exampleDate,
        occurrenceCause: 'Colisão traseira em cruzamento',
        occurrenceDescription: 'Descrição detalhada do sinistro para preenchimento de modelo.',
        stage: 'Cliente fez pedido',
        slaDays: 5,
        emailSentAt: null,
        formName: 'Aviso de Sinistro Porto Auto',
        driveFolderPath: `Sinistros / 2026 / Nome do Segurado Exemplo / ${exampleDate} - Auto - Colisão`,
        checklist: [
          { id: 'chk-1', label: 'CNH do condutor', received: true },
          { id: 'chk-2', label: 'CRLV do veículo', received: false },
          { id: 'chk-3', label: 'Boletim de Ocorrência', received: false },
        ],
        history: [
          {
            id: 'h-modelo-1',
            timestamp: new Date().toISOString(),
            action: 'Sinistro registrado via modelo JSON',
            actor: 'Operador Corretora',
          },
        ],
        createdAt: new Date().toISOString(),
        notes: 'Registro de exemplo do modelo oficial JSON do SinistroFlow.',
      },
    ],
    rules: [
      {
        id: 'rule-modelo-001',
        insurer: 'Porto Seguro',
        policyType: 'Auto',
        coverage: 'Colisão / Compreensiva (Segurado)',
        slaDays: 5,
        formName: 'Aviso de Sinistro Porto Auto',
        insurerEmail: DEFAULT_CLAIM_OPENING_EMAIL,
        checklist: ['CNH do condutor', 'CRLV do veículo', 'Boletim de Ocorrência', 'Fotos dos danos'],
      },
    ],
    clients: [
      {
        id: 'cli-modelo-001',
        name: 'Nome do Segurado Exemplo',
        phone: '(46) 99999-0000',
        email: 'segurado@exemplo.com.br',
        documentId: '000.000.000-00',
        boletoStatus: 'Pago',
        policies: [
          {
            id: 'pol-modelo-001',
            insurer: 'Porto Seguro',
            policyNumber: 'AP-0000001',
            type: 'Auto',
            vigenciaStart: '2026-01-01',
            vigenciaEnd: '2027-01-01',
            plate: 'ABC-1D23',
          },
        ],
      },
    ],
    shops: [
      {
        id: 'shop-modelo-001',
        name: 'Oficina Modelo Credenciada',
        city: 'Francisco Beltrão / PR',
        phone: '(46) 3524-0000',
        email: 'contato@oficinamodelo.com.br',
        insurers: ['Porto Seguro', 'Tokio Marine'],
      },
    ],
    templates: [],
  };

  return buildBackupPayload(
    sampleBundle,
    'template',
    'Modelo oficial de arquivo JSON para importação e integração no SinistroFlow. Preencha os blocos dentro de "data" mantendo a estrutura de campos.'
  );
}

export function formatBackupFileName(prefix = 'sinistroflow-backup', isoDate?: string): string {
  const d = isoDate ? new Date(isoDate) : new Date();
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${safeDate.getFullYear()}-${pad(safeDate.getMonth() + 1)}-${pad(
    safeDate.getDate()
  )}_${pad(safeDate.getHours())}h${pad(safeDate.getMinutes())}`;
  return `${prefix}-${stamp}.json`;
}

export function downloadJsonFile(fileName: string, data: unknown): void {
  const jsonStr = JSON.stringify(data, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName.endsWith('.json') ? fileName : `${fileName}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isRecordObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function filterValidClaims(arr: unknown): ClaimRecord[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is ClaimRecord => {
      if (!isRecordObject(item)) return false;
      return (
        typeof item.id === 'string' &&
        item.id.trim().length > 0 &&
        typeof item.protocol === 'string' &&
        typeof item.clientName === 'string'
      );
    })
    .slice(0, 5000);
}

function filterValidRules(arr: unknown): InsurerRule[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is InsurerRule => {
      if (!isRecordObject(item)) return false;
      return (
        typeof item.id === 'string' &&
        typeof item.insurer === 'string' &&
        typeof item.coverage === 'string' &&
        Array.isArray(item.checklist)
      );
    })
    .slice(0, 2000);
}

function filterValidClients(arr: unknown): ClientRecord[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is ClientRecord => {
      if (!isRecordObject(item)) return false;
      return (
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.policies)
      );
    })
    .slice(0, 10000);
}

function filterValidShops(arr: unknown): RepairShop[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is RepairShop => {
      if (!isRecordObject(item)) return false;
      return typeof item.id === 'string' && typeof item.name === 'string';
    })
    .slice(0, 2000);
}

function filterValidTemplates(arr: unknown): PdfFormTemplate[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((item): item is PdfFormTemplate => {
      if (!isRecordObject(item)) return false;
      return (
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        !item.isBuiltIn &&
        Array.isArray(item.fields)
      );
    })
    .slice(0, 200);
}

export function validateAndParseBackupJson(rawText: string): BackupValidationResult {
  const warnings: string[] = [];

  if (!rawText || !rawText.trim()) {
    return { ok: false, error: 'O arquivo JSON está vazio.', warnings };
  }

  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'Arquivo JSON inválido. Verifique a sintaxe (chaves, aspas e vírgulas) e tente novamente.',
      warnings,
    };
  }

  const sanitized = sanitizePlainValue(rawParsed);
  if (!isRecordObject(sanitized)) {
    return {
      ok: false,
      error: 'Estrutura inválida: o arquivo de backup deve ser um objeto JSON.',
      warnings,
    };
  }

  // Detect extension-only backup to guide the user clearly
  if (sanitized.format === 'sinistroflow-extension-backup') {
    return {
      ok: false,
      error:
        'Este arquivo é um backup da Extensão do WhatsApp Web. Para importá-lo, abra o popup da extensão no Chrome -> Configurações -> Importar Backup JSON.',
      warnings,
    };
  }

  let detectedFormat: 'sinistroflow-backup-v1' | 'legacy-drive-state';
  let dataContainer: Record<string, unknown>;
  let exportedAt = new Date().toISOString();
  let source: SinistroFlowBackupFile['source'] = 'manual-export';

  if (sanitized.format === BACKUP_FORMAT_ID && isRecordObject(sanitized.data)) {
    detectedFormat = 'sinistroflow-backup-v1';
    dataContainer = sanitized.data;
    if (typeof sanitized.exportedAt === 'string' && !Number.isNaN(Date.parse(sanitized.exportedAt))) {
      exportedAt = sanitized.exportedAt;
    }
    if (
      sanitized.source === 'manual-export' ||
      sanitized.source === 'auto-scheduled' ||
      sanitized.source === 'auto-change' ||
      sanitized.source === 'pre-import-safety' ||
      sanitized.source === 'template'
    ) {
      source = sanitized.source;
    }
  } else if (
    Array.isArray(sanitized.claims) ||
    Array.isArray(sanitized.rules) ||
    Array.isArray(sanitized.clients) ||
    Array.isArray(sanitized.shops)
  ) {
    // Legacy Google Drive format (sinistroflow_estado.json)
    detectedFormat = 'legacy-drive-state';
    dataContainer = sanitized;
    if (typeof sanitized.updatedAt === 'string' && !Number.isNaN(Date.parse(sanitized.updatedAt))) {
      exportedAt = sanitized.updatedAt;
    }
    warnings.push(
      'Arquivo identificado no formato legado (sinistroflow_estado.json do Google Drive) — compatível para importação.'
    );
  } else {
    return {
      ok: false,
      error:
        'Formato não reconhecido. Envie um arquivo exportado pelo SinistroFlow (format: "sinistroflow-backup") ou siga o Modelo JSON oficial.',
      warnings,
    };
  }

  const claims = filterValidClaims(dataContainer.claims);
  const rules = filterValidRules(dataContainer.rules);
  const clients = filterValidClients(dataContainer.clients);
  const shops = filterValidShops(dataContainer.shops);
  const templates = filterValidTemplates(dataContainer.templates);

  if (Array.isArray(dataContainer.claims) && claims.length < dataContainer.claims.length) {
    warnings.push(
      `${dataContainer.claims.length - claims.length} registro(s) de sinistro incompleto(s) foram ignorados.`
    );
  }
  if (Array.isArray(dataContainer.clients) && clients.length < dataContainer.clients.length) {
    warnings.push(
      `${dataContainer.clients.length - clients.length} registro(s) de cliente incompleto(s) foram ignorados.`
    );
  }

  const totalItems = claims.length + rules.length + clients.length + shops.length + templates.length;
  if (totalItems === 0) {
    warnings.push('O arquivo não contém registros preenchidos em nenhuma seção.');
  }

  const flowQuestionsConfig = isRecordObject(dataContainer.flowQuestionsConfig)
    ? (dataContainer.flowQuestionsConfig as unknown as BackupDataBundle['flowQuestionsConfig'])
    : undefined;

  const workflowConfig = isRecordObject(dataContainer.workflowConfig)
    ? (dataContainer.workflowConfig as unknown as BackupDataBundle['workflowConfig'])
    : undefined;

  const emlConfig = isRecordObject(dataContainer.emlConfig)
    ? (dataContainer.emlConfig as unknown as BackupDataBundle['emlConfig'])
    : undefined;

  const policyTypes = Array.isArray(dataContainer.policyTypes)
    ? (dataContainer.policyTypes.filter(
        (item): item is PolicyTypeDefinition =>
          isRecordObject(item) && typeof item.name === 'string' && item.name.trim().length > 0
      ) as PolicyTypeDefinition[])
    : undefined;

  const autoDeclarationProfiles = Array.isArray(dataContainer.autoDeclarationProfiles)
    ? (dataContainer.autoDeclarationProfiles.filter(
        (item): item is AutoDeclarationProfile =>
          isRecordObject(item) &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.templateText === 'string'
      ) as AutoDeclarationProfile[])
    : undefined;

  const cleanData: BackupDataBundle = {
    claims,
    rules,
    clients,
    shops,
    templates,
    policyTypes,
    flowQuestionsConfig,
    workflowConfig,
    emlConfig,
    autoDeclarationProfiles,
  };

  const normalized: SinistroFlowBackupFile = {
    format: BACKUP_FORMAT_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: typeof sanitized.appVersion === 'string' ? sanitized.appVersion : BACKUP_APP_VERSION,
    exportedAt,
    source,
    notes: typeof sanitized.notes === 'string' ? sanitized.notes : undefined,
    summary: computeBundleCounts(cleanData),
    data: cleanData,
  };

  return {
    ok: true,
    warnings,
    backup: normalized,
    detectedFormat,
  };
}

function mergeByKey<T>(current: T[], incoming: T[], keyFn: (item: T) => string): T[] {
  const map = new Map<string, T>();
  for (const item of current) {
    map.set(keyFn(item), item);
  }
  for (const item of incoming) {
    map.set(keyFn(item), item);
  }
  return Array.from(map.values());
}

export function applyBackupBundle(
  current: BackupDataBundle,
  incoming: BackupDataBundle,
  mode: BackupImportMode
): BackupDataBundle {
  if (mode === 'replace') {
    const customTemplates = incoming.templates.filter((t) => !t.isBuiltIn);
    return {
      claims: incoming.claims,
      rules: incoming.rules,
      clients: incoming.clients,
      shops: incoming.shops,
      templates: [...BUILT_IN_PDF_TEMPLATES, ...customTemplates],
      policyTypes: incoming.policyTypes ?? current.policyTypes,
      flowQuestionsConfig: incoming.flowQuestionsConfig ?? current.flowQuestionsConfig,
      workflowConfig: incoming.workflowConfig ?? current.workflowConfig,
      emlConfig: incoming.emlConfig ?? current.emlConfig,
      autoDeclarationProfiles:
        incoming.autoDeclarationProfiles ?? current.autoDeclarationProfiles,
    };
  }

  const mergedClaims = mergeByKey(
    current.claims,
    incoming.claims,
    (c) => (c.protocol ? c.protocol.trim().toLowerCase() : c.id)
  );
  const mergedRules = mergeByKey(current.rules, incoming.rules, (r) => r.id);
  const mergedClients = mergeByKey(current.clients, incoming.clients, (c) => c.id);
  const mergedShops = mergeByKey(current.shops, incoming.shops, (s) => s.id);
  const currentCustomTemplates = current.templates.filter((t) => !t.isBuiltIn);
  const incomingCustomTemplates = incoming.templates.filter((t) => !t.isBuiltIn);
  const mergedCustomTemplates = mergeByKey(
    currentCustomTemplates,
    incomingCustomTemplates,
    (t) => t.id
  );
  const mergedPolicyTypes = incoming.policyTypes
    ? mergeByKey(
        current.policyTypes ?? [],
        incoming.policyTypes,
        (pt) => pt.name.trim().toLowerCase()
      )
    : current.policyTypes;
  const mergedAutoProfiles = incoming.autoDeclarationProfiles
    ? mergeByKey(
        current.autoDeclarationProfiles ?? [],
        incoming.autoDeclarationProfiles,
        (p) => p.id
      )
    : current.autoDeclarationProfiles;

  return {
    claims: mergedClaims,
    rules: mergedRules,
    clients: mergedClients,
    shops: mergedShops,
    templates: [...BUILT_IN_PDF_TEMPLATES, ...mergedCustomTemplates],
    policyTypes: mergedPolicyTypes,
    flowQuestionsConfig: incoming.flowQuestionsConfig ?? current.flowQuestionsConfig,
    workflowConfig: incoming.workflowConfig ?? current.workflowConfig,
    emlConfig: incoming.emlConfig ?? current.emlConfig,
    autoDeclarationProfiles: mergedAutoProfiles,
  };
}

export function loadAutoBackupConfig(): AutoBackupConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUTO_BACKUP_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AutoBackupConfig>;
    return {
      ...DEFAULT_AUTO_BACKUP_CONFIG,
      ...parsed,
      maxSnapshots: Math.min(30, Math.max(3, Number(parsed.maxSnapshots) || 15)),
    };
  } catch {
    return { ...DEFAULT_AUTO_BACKUP_CONFIG };
  }
}

export function saveAutoBackupConfig(config: AutoBackupConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalSnapshots(): StoredLocalSnapshot[] {
  try {
    const raw = localStorage.getItem(LOCAL_SNAPSHOTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredLocalSnapshot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalSnapshots(list: StoredLocalSnapshot[], maxKeep: number): void {
  const cap = Math.min(MAX_LOCAL_SNAPSHOTS, Math.max(3, maxKeep));
  const trimmed = list.slice(0, cap);
  // Gracefully shrink if localStorage quota is tight
  for (let count = trimmed.length; count >= 1; count--) {
    try {
      localStorage.setItem(LOCAL_SNAPSHOTS_STORAGE_KEY, JSON.stringify(trimmed.slice(0, count)));
      return;
    } catch {
      // Retry with fewer entries
    }
  }
}

export function getLocalSnapshotPayload(id: string): SinistroFlowBackupFile | null {
  const found = readLocalSnapshots().find((s) => s.meta.id === id);
  return found ? found.payload : null;
}

export function deleteLocalSnapshot(id: string): void {
  const next = readLocalSnapshots().filter((s) => s.meta.id !== id);
  try {
    localStorage.setItem(LOCAL_SNAPSHOTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function createUnifiedSnapshot(
  bundle: BackupDataBundle,
  trigger: BackupTriggerKind,
  maxKeep: number
): Promise<BackupSnapshotMeta> {
  const sourceMap: Record<BackupTriggerKind, SinistroFlowBackupFile['source']> = {
    manual: 'manual-export',
    'auto-scheduled': 'auto-scheduled',
    'auto-change': 'auto-change',
    'pre-import-safety': 'pre-import-safety',
  };

  const payload = buildBackupPayload(bundle, sourceMap[trigger]);
  const serialized = JSON.stringify(payload, null, 2);
  const sizeBytes = new Blob([serialized]).size;
  const createdAt = payload.exportedAt;
  const fallbackId = `bkp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const fallbackFileName = formatBackupFileName(
    trigger === 'manual' ? 'sinistroflow-manual' : 'sinistroflow-auto',
    createdAt
  );

  let serverMeta: BackupSnapshotMeta | null = null;
  try {
    const res = await fetch('/api/backups/snapshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: fallbackId,
        fileName: fallbackFileName,
        trigger,
        maxKeep,
        payload,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { snapshot?: BackupSnapshotMeta };
      if (json.snapshot) {
        serverMeta = json.snapshot;
      }
    }
  } catch {
    // Fallback to browser-only snapshot if server unavailable
  }

  const finalMeta: BackupSnapshotMeta = serverMeta
    ? { ...serverMeta, storage: 'both' }
    : {
        id: fallbackId,
        fileName: fallbackFileName,
        createdAt,
        trigger,
        sizeBytes,
        counts: payload.summary,
        storage: 'local',
      };

  const existingLocal = readLocalSnapshots().filter((s) => s.meta.id !== finalMeta.id);
  writeLocalSnapshots([{ meta: finalMeta, payload }, ...existingLocal], maxKeep);

  return finalMeta;
}

export async function listUnifiedSnapshots(): Promise<BackupSnapshotMeta[]> {
  const localMap = new Map<string, BackupSnapshotMeta>();
  for (const item of readLocalSnapshots()) {
    localMap.set(item.meta.id, { ...item.meta, storage: 'local' });
  }

  try {
    const res = await fetch('/api/backups/list');
    if (res.ok) {
      const json = (await res.json()) as { snapshots?: BackupSnapshotMeta[] };
      if (Array.isArray(json.snapshots)) {
        for (const s of json.snapshots) {
          if (localMap.has(s.id)) {
            localMap.set(s.id, { ...s, storage: 'both' });
          } else {
            localMap.set(s.id, { ...s, storage: 'server' });
          }
        }
      }
    }
  } catch {
    // Return local snapshots if server is offline
  }

  return Array.from(localMap.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export async function fetchSnapshotPayload(
  snapshot: BackupSnapshotMeta
): Promise<SinistroFlowBackupFile | null> {
  if (snapshot.storage === 'server' || snapshot.storage === 'both') {
    try {
      const res = await fetch(`/api/backups/download/${encodeURIComponent(snapshot.id)}`);
      if (res.ok) {
        const text = await res.text();
        const validated = validateAndParseBackupJson(text);
        if (validated.ok && validated.backup) {
          return validated.backup;
        }
      }
    } catch {
      // fall through to local cache
    }
  }
  return getLocalSnapshotPayload(snapshot.id);
}

export async function deleteUnifiedSnapshot(id: string): Promise<void> {
  deleteLocalSnapshot(id);
  try {
    await fetch(`/api/backups/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // ignore if server file already gone
  }
}
