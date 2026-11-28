import type {
  AddressInfo,
  ClaimRecord,
  ClientRecord,
  FlowQuestionsConfig,
  InsurerRule,
  PdfFormTemplate,
  PolicyType,
  RepairShop,
  WorkflowAutomationConfig,
} from '../types/claims';
import {
  SEED_CLAIMS,
  SEED_CLIENTS,
  SEED_REPAIR_SHOPS,
  SEED_RULES,
} from '../data/seedData';
import { BUILT_IN_PDF_TEMPLATES } from '../data/pdfTemplates';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';
import { DEFAULT_FLOW_QUESTIONS_CONFIG } from './flowIntakeEngine';
import { DEFAULT_WORKFLOW_CONFIG } from './workflowEngine';

export const STORAGE_KEYS = {
  CLAIMS: 'sinistroflow_claims_v1',
  DELETED_CLAIM_IDS: 'sinistroflow_deleted_claim_ids_v1',
  CLAIMS_UPDATED_AT: 'sinistroflow_claims_updated_at_v1',
  RULES: 'sinistroflow_rules_v3',
  RULES_MATRIZ_EMAIL_MIGRATED_V1: 'sinistroflow_rules_matriz_email_v1',
  CLIENTS: 'sinistroflow_clients_v1',
  SHOPS: 'sinistroflow_shops_v1',
  TEMPLATES: 'sinistroflow_pdf_templates_v1',
  FLOW_QUESTIONS: 'sinistroflow_flow_questions_v1',
  WORKFLOW_CONFIG: 'sinistroflow_workflow_config_v1',
};

export const SEED_CLAIM_IDS = new Set<string>(SEED_CLAIMS.map((c) => c.id));

export function isSeedTestClaim(claim: Pick<ClaimRecord, 'id'>): boolean {
  return SEED_CLAIM_IDS.has(claim.id);
}

function normalizeText(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Detects Dilamar Corretora's mailing/correspondence address
 * (Rua Palmas, 2332 - Centro - Francisco Beltrão/PR - CEP 85601-650)
 * so it is never injected into claim forms as the insured's risk address.
 */
export function isBrokerCorrespondenceAddress(addr?: AddressInfo | null): boolean {
  if (!addr) return false;
  const street = normalizeText(addr.logradouro);
  const num = normalizeText(addr.numero);
  const city = normalizeText(addr.cidade);
  const cepDigits = (addr.cep ?? '').replace(/\D/g, '');

  const isPalmas2332 =
    street.includes('palmas') && (num.includes('2332') || street.includes('2332'));
  const isBrokerCep = cepDigits === '85601650';
  const isBeltraoPalmas = city.includes('francisco beltrao') && street.includes('palmas');

  return isPalmas2332 || isBrokerCep || isBeltraoPalmas;
}

function safeParse<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadDeletedClaimIds(): string[] {
  const parsed = safeParse<string[]>(STORAGE_KEYS.DELETED_CLAIM_IDS, []);
  return Array.isArray(parsed)
    ? Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)))
    : [];
}

export function saveDeletedClaimIds(ids: string[]): void {
  const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0)));
  localStorage.setItem(STORAGE_KEYS.DELETED_CLAIM_IDS, JSON.stringify(unique));
}

export function loadClaimsUpdatedAt(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.CLAIMS_UPDATED_AT) || '';
  } catch {
    return '';
  }
}

export function saveClaimsUpdatedAt(iso: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CLAIMS_UPDATED_AT, iso);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadClaims(): ClaimRecord[] {
  const saved = safeParse<ClaimRecord[]>(STORAGE_KEYS.CLAIMS, []);
  if (!Array.isArray(saved)) return [];
  const deletedSet = new Set(loadDeletedClaimIds());
  return deletedSet.size > 0 ? saved.filter((c) => c && !deletedSet.has(c.id)) : saved;
}

export function saveClaims(claims: ClaimRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.CLAIMS, JSON.stringify(claims));
}

export function loadRules(): InsurerRule[] {
  const loaded = safeParse<InsurerRule[]>(STORAGE_KEYS.RULES, SEED_RULES);
  try {
    if (!localStorage.getItem(STORAGE_KEYS.RULES_MATRIZ_EMAIL_MIGRATED_V1)) {
      const migrated = loaded.map((rule) => ({
        ...rule,
        insurerEmail: DEFAULT_CLAIM_OPENING_EMAIL,
      }));
      localStorage.setItem(STORAGE_KEYS.RULES, JSON.stringify(migrated));
      localStorage.setItem(STORAGE_KEYS.RULES_MATRIZ_EMAIL_MIGRATED_V1, '1');
      return migrated;
    }
  } catch {
    // Ignore storage quota errors
  }
  return loaded;
}

export function saveRules(rules: InsurerRule[]): void {
  localStorage.setItem(STORAGE_KEYS.RULES, JSON.stringify(rules));
}

export function loadClients(): ClientRecord[] {
  return safeParse<ClientRecord[]>(STORAGE_KEYS.CLIENTS, SEED_CLIENTS);
}

export function saveClients(clients: ClientRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(clients));
}

export function loadRepairShops(): RepairShop[] {
  return safeParse<RepairShop[]>(STORAGE_KEYS.SHOPS, SEED_REPAIR_SHOPS);
}

export function saveRepairShops(shops: RepairShop[]): void {
  localStorage.setItem(STORAGE_KEYS.SHOPS, JSON.stringify(shops));
}

export function loadPdfTemplates(): PdfFormTemplate[] {
  const saved = safeParse<PdfFormTemplate[]>(STORAGE_KEYS.TEMPLATES, []);
  const customOnly = saved.filter((t) => !t.isBuiltIn);
  return [...BUILT_IN_PDF_TEMPLATES, ...customOnly];
}

export function savePdfTemplates(templates: PdfFormTemplate[]): void {
  const customOnly = templates.filter((t) => !t.isBuiltIn);
  localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(customOnly));
}

export function loadFlowQuestionsConfig(): FlowQuestionsConfig {
  const saved = safeParse<Partial<FlowQuestionsConfig> | null>(STORAGE_KEYS.FLOW_QUESTIONS, null);
  if (!saved || !Array.isArray(saved.questions)) {
    return DEFAULT_FLOW_QUESTIONS_CONFIG;
  }
  const byKey = new Map(saved.questions.map((q) => [q.key, q]));
  const mergedQuestions = DEFAULT_FLOW_QUESTIONS_CONFIG.questions.map((def) => {
    const custom = byKey.get(def.key);
    if (!custom) return def;
    return {
      ...def,
      label: typeof custom.label === 'string' && custom.label.trim() ? custom.label : def.label,
      promptText:
        typeof custom.promptText === 'string' && custom.promptText.trim()
          ? custom.promptText
          : def.promptText,
      enabled: typeof custom.enabled === 'boolean' ? custom.enabled : def.enabled,
    };
  });
  return {
    greeting:
      typeof saved.greeting === 'string'
        ? saved.greeting
        : DEFAULT_FLOW_QUESTIONS_CONFIG.greeting,
    closing:
      typeof saved.closing === 'string' ? saved.closing : DEFAULT_FLOW_QUESTIONS_CONFIG.closing,
    questions: mergedQuestions,
    customExtraQuestions: Array.isArray(saved.customExtraQuestions)
      ? saved.customExtraQuestions.filter((q): q is string => typeof q === 'string')
      : [],
  };
}

export function saveFlowQuestionsConfig(config: FlowQuestionsConfig): void {
  localStorage.setItem(STORAGE_KEYS.FLOW_QUESTIONS, JSON.stringify(config));
}

export function loadWorkflowConfig(): WorkflowAutomationConfig {
  const saved = safeParse<Partial<WorkflowAutomationConfig> | null>(
    STORAGE_KEYS.WORKFLOW_CONFIG,
    null
  );
  if (!saved || typeof saved !== 'object') {
    return DEFAULT_WORKFLOW_CONFIG;
  }
  return {
    warningDaysBeforeDue:
      typeof saved.warningDaysBeforeDue === 'number' && saved.warningDaysBeforeDue >= 0
        ? saved.warningDaysBeforeDue
        : DEFAULT_WORKFLOW_CONFIG.warningDaysBeforeDue,
    stalledDaysThreshold:
      typeof saved.stalledDaysThreshold === 'number' && saved.stalledDaysThreshold >= 1
        ? saved.stalledDaysThreshold
        : DEFAULT_WORKFLOW_CONFIG.stalledDaysThreshold,
    noReturnDaysThreshold:
      typeof saved.noReturnDaysThreshold === 'number' && saved.noReturnDaysThreshold >= 0
        ? saved.noReturnDaysThreshold
        : DEFAULT_WORKFLOW_CONFIG.noReturnDaysThreshold,
    autoPartsChaseIntervalDays:
      typeof saved.autoPartsChaseIntervalDays === 'number' && saved.autoPartsChaseIntervalDays >= 1
        ? saved.autoPartsChaseIntervalDays
        : DEFAULT_WORKFLOW_CONFIG.autoPartsChaseIntervalDays,
    defaultIndefiniteIntervalDays:
      typeof saved.defaultIndefiniteIntervalDays === 'number' &&
      saved.defaultIndefiniteIntervalDays >= 1
        ? saved.defaultIndefiniteIntervalDays
        : DEFAULT_WORKFLOW_CONFIG.defaultIndefiniteIntervalDays,
    defaultResponsible:
      typeof saved.defaultResponsible === 'string' && saved.defaultResponsible.trim()
        ? saved.defaultResponsible
        : DEFAULT_WORKFLOW_CONFIG.defaultResponsible,
    whatsappChargeTemplate:
      typeof saved.whatsappChargeTemplate === 'string' && saved.whatsappChargeTemplate.trim()
        ? saved.whatsappChargeTemplate
        : DEFAULT_WORKFLOW_CONFIG.whatsappChargeTemplate,
    emailChargeSubjectTemplate:
      typeof saved.emailChargeSubjectTemplate === 'string' &&
      saved.emailChargeSubjectTemplate.trim()
        ? saved.emailChargeSubjectTemplate
        : DEFAULT_WORKFLOW_CONFIG.emailChargeSubjectTemplate,
    emailChargeBodyTemplate:
      typeof saved.emailChargeBodyTemplate === 'string' && saved.emailChargeBodyTemplate.trim()
        ? saved.emailChargeBodyTemplate
        : DEFAULT_WORKFLOW_CONFIG.emailChargeBodyTemplate,
    templates: {
      residencial:
        saved.templates?.residencial && Array.isArray(saved.templates.residencial.steps)
          ? saved.templates.residencial
          : DEFAULT_WORKFLOW_CONFIG.templates.residencial,
      auto:
        saved.templates?.auto && Array.isArray(saved.templates.auto.steps)
          ? saved.templates.auto
          : DEFAULT_WORKFLOW_CONFIG.templates.auto,
      generico:
        saved.templates?.generico && Array.isArray(saved.templates.generico.steps)
          ? saved.templates.generico
          : DEFAULT_WORKFLOW_CONFIG.templates.generico,
    },
  };
}

export function saveWorkflowConfig(config: WorkflowAutomationConfig): void {
  localStorage.setItem(STORAGE_KEYS.WORKFLOW_CONFIG, JSON.stringify(config));
}

export function resetAllStorage() {
  saveDeletedClaimIds([]);
  saveClaims(SEED_CLAIMS);
  saveClaimsUpdatedAt(new Date().toISOString());
  saveRules(SEED_RULES);
  saveClients(SEED_CLIENTS);
  saveRepairShops(SEED_REPAIR_SHOPS);
  savePdfTemplates(BUILT_IN_PDF_TEMPLATES);
  return {
    claims: SEED_CLAIMS,
    rules: SEED_RULES,
    clients: SEED_CLIENTS,
    shops: SEED_REPAIR_SHOPS,
    templates: BUILT_IN_PDF_TEMPLATES,
  };
}

export function formatDateBR(ymd: string | null | undefined): string {
  if (!ymd) return '—';
  const clean = ymd.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatDateTimeBR(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isPolicyExpired(vigenciaEnd: string, referenceDate?: string): boolean {
  if (!vigenciaEnd) return false;
  const ref = referenceDate ? new Date(`${referenceDate.slice(0, 10)}T00:00:00`) : new Date();
  ref.setHours(0, 0, 0, 0);
  const end = new Date(`${vigenciaEnd.slice(0, 10)}T23:59:59`);
  return end.getTime() < ref.getTime();
}

export function checkPolicyValidity(
  occurrenceDate: string,
  vigenciaStart: string,
  vigenciaEnd: string
): { valid: boolean; reason: 'valid' | 'not_started' | 'expired' } {
  const occ = occurrenceDate ? occurrenceDate.slice(0, 10) : '';
  const start = vigenciaStart ? vigenciaStart.slice(0, 10) : '';
  const end = vigenciaEnd ? vigenciaEnd.slice(0, 10) : '';

  if (occ && start && occ < start) {
    return { valid: false, reason: 'not_started' };
  }
  if (occ && end && occ > end) {
    return { valid: false, reason: 'expired' };
  }
  return { valid: true, reason: 'valid' };
}

export function sanitizeFolderSegment(value: string): string {
  return value.replace(/[<>:"/\\|?*]/g, '-').replace(/\s+/g, ' ').trim();
}

export function buildDriveFolderPath(
  clientName: string,
  occurrenceDate: string,
  policyType: PolicyType | string,
  coverage: string
): string {
  const year = occurrenceDate ? occurrenceDate.slice(0, 4) : String(new Date().getFullYear());
  const shortCoverage = coverage.split('(')[0].trim();
  return `Sinistros / ${year} / ${sanitizeFolderSegment(clientName || 'Cliente')} / ${occurrenceDate} - ${policyType} - ${sanitizeFolderSegment(shortCoverage)}`;
}

export interface SlaStatusInfo {
  state: 'not_started' | 'completed' | 'on_track' | 'warning' | 'overdue';
  daysRemaining: number | null;
  label: string;
  dueDateBR: string | null;
}

export function computeSlaStatus(claim: ClaimRecord): SlaStatusInfo {
  if (claim.stage === 'Pagamento efetivado ou encerrado') {
    return {
      state: 'completed',
      daysRemaining: 0,
      label: 'Concluído',
      dueDateBR: null,
    };
  }

  if (!claim.emailSentAt) {
    return {
      state: 'not_started',
      daysRemaining: claim.slaDays,
      label: `Aguardando envio (${claim.slaDays}d)`,
      dueDateBR: null,
    };
  }

  const sent = new Date(claim.emailSentAt);
  const due = new Date(sent.getTime() + claim.slaDays * 86400000);
  const now = new Date();

  const diffMs = due.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / 86400000);
  const dueDateBR = due.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      state: 'overdue',
      daysRemaining: diffDays,
      label: `${overdueDays}d em atraso`,
      dueDateBR,
    };
  }

  if (diffDays <= 1) {
    return {
      state: 'warning',
      daysRemaining: diffDays,
      label: diffDays === 0 ? 'Vence hoje' : '1d restante',
      dueDateBR,
    };
  }

  return {
    state: 'on_track',
    daysRemaining: diffDays,
    label: `${diffDays}d restantes`,
    dueDateBR,
  };
}

export function generateProtocol(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SIN-${year}-${rand}`;
}
