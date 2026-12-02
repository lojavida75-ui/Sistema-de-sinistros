import {
  COVERAGES_BY_TYPE,
  POLICY_TYPES,
  type AddressInfo,
  type AutoDeclarationProfile,
  type ClaimRecord,
  type ClientRecord,
  type EmlPatternConfig,
  type FlowQuestionsConfig,
  type InsurerRule,
  type PdfFormTemplate,
  type PolicyType,
  type PolicyTypeDefinition,
  type RepairShop,
  type WorkflowAutomationConfig,
  type WorkflowTemplateKey,
} from '../types/claims';
import {
  ALLSEG_SEED_RULES,
  SEED_CLAIMS,
  SEED_CLIENTS,
  SEED_REPAIR_SHOPS,
  SEED_RULES,
} from '../data/seedData';
import { BUILT_IN_PDF_TEMPLATES } from '../data/pdfTemplates';
import { normalizeAndSplitCoverages } from './coverageNormalization';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';
import { DEFAULT_FLOW_QUESTIONS_CONFIG } from './flowIntakeEngine';
import { DEFAULT_WORKFLOW_CONFIG } from './workflowEngine';
import { DEFAULT_EML_PATTERN_CONFIG, normalizeEmlPatternConfig } from './emlTemplates';
import { BUILT_IN_AUTO_DECLARATION_PROFILES } from './autoDeclaration';
import { clearAllClaimDrafts } from './claimDraftStorage';

export const STORAGE_KEYS = {
  CLAIMS: 'sinistroflow_claims_v1',
  DELETED_CLAIM_IDS: 'sinistroflow_deleted_claim_ids_v1',
  CLAIMS_UPDATED_AT: 'sinistroflow_claims_updated_at_v1',
  RULES: 'sinistroflow_rules_v3',
  RULES_MATRIZ_EMAIL_MIGRATED_V1: 'sinistroflow_rules_matriz_email_v1',
  RULES_ALLSEG_MIGRATED_V1: 'sinistroflow_rules_allseg_v1',
  CLIENTS: 'sinistroflow_clients_v1',
  DELETED_CLIENT_IDS: 'sinistroflow_deleted_client_ids_v1',
  CLIENTS_UPDATED_AT: 'sinistroflow_clients_updated_at_v1',
  SHOPS: 'sinistroflow_shops_v1',
  SHOPS_REAL_SEED_MIGRATED_V1: 'sinistroflow_shops_real_seed_v1',
  TEMPLATES: 'sinistroflow_pdf_templates_v1',
  POLICY_TYPES: 'sinistroflow_policy_types_v1',
  FLOW_QUESTIONS: 'sinistroflow_flow_questions_v1',
  WORKFLOW_CONFIG: 'sinistroflow_workflow_config_v1',
  EML_CONFIG: 'sinistroflow_eml_config_v1',
  AUTO_DECLARATION_PROFILES: 'sinistroflow_auto_declaration_profiles_v1',
};

export const BUILT_IN_POLICY_TYPE_DEFINITIONS: PolicyTypeDefinition[] = [
  {
    id: 'ptype-builtin-auto',
    name: 'Auto',
    workflowTemplateKey: 'auto',
    defaultCoverages: [...COVERAGES_BY_TYPE.Auto],
    isBuiltIn: true,
  },
  {
    id: 'ptype-builtin-residencial',
    name: 'Residencial',
    workflowTemplateKey: 'residencial',
    defaultCoverages: [...COVERAGES_BY_TYPE.Residencial],
    isBuiltIn: true,
  },
  {
    id: 'ptype-builtin-empresarial',
    name: 'Empresarial',
    workflowTemplateKey: 'generico',
    defaultCoverages: [...COVERAGES_BY_TYPE.Empresarial],
    isBuiltIn: true,
  },
  {
    id: 'ptype-builtin-vida',
    name: 'Vida',
    workflowTemplateKey: 'generico',
    defaultCoverages: [...COVERAGES_BY_TYPE.Vida],
    isBuiltIn: true,
  },
];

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
  let current = safeParse<InsurerRule[]>(STORAGE_KEYS.RULES, SEED_RULES);
  try {
    let changed = false;
    if (!localStorage.getItem(STORAGE_KEYS.RULES_MATRIZ_EMAIL_MIGRATED_V1)) {
      current = current.map((rule) => ({
        ...rule,
        insurerEmail: DEFAULT_CLAIM_OPENING_EMAIL,
      }));
      localStorage.setItem(STORAGE_KEYS.RULES_MATRIZ_EMAIL_MIGRATED_V1, '1');
      changed = true;
    }

    if (!localStorage.getItem(STORAGE_KEYS.RULES_ALLSEG_MIGRATED_V1)) {
      const hasAllseg = current.some(
        (rule) => normalizeText(rule.insurer) === 'allseg seguradora'
      );
      if (!hasAllseg) {
        current = [...current, ...ALLSEG_SEED_RULES];
        changed = true;
      }
      localStorage.setItem(STORAGE_KEYS.RULES_ALLSEG_MIGRATED_V1, '1');
    }

    if (changed) {
      localStorage.setItem(STORAGE_KEYS.RULES, JSON.stringify(current));
    }
  } catch {
    // Ignore storage quota errors
  }
  return current;
}

export function saveRules(rules: InsurerRule[]): void {
  localStorage.setItem(STORAGE_KEYS.RULES, JSON.stringify(rules));
}

export function loadDeletedClientIds(): string[] {
  const parsed = safeParse<string[]>(STORAGE_KEYS.DELETED_CLIENT_IDS, []);
  return Array.isArray(parsed)
    ? Array.from(new Set(parsed.filter((id): id is string => typeof id === 'string' && id.length > 0)))
    : [];
}

export function saveDeletedClientIds(ids: string[]): void {
  const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0)));
  localStorage.setItem(STORAGE_KEYS.DELETED_CLIENT_IDS, JSON.stringify(unique));
}

export function loadClientsUpdatedAt(): string {
  try {
    return localStorage.getItem(STORAGE_KEYS.CLIENTS_UPDATED_AT) || '';
  } catch {
    return '';
  }
}

export function saveClientsUpdatedAt(iso: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CLIENTS_UPDATED_AT, iso);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadClients(): ClientRecord[] {
  const raw = safeParse<ClientRecord[]>(STORAGE_KEYS.CLIENTS, SEED_CLIENTS);
  const deletedSet = new Set(loadDeletedClientIds());
  const list = Array.isArray(raw) ? raw : SEED_CLIENTS;
  return list
    .filter((client) => client && !deletedSet.has(client.id))
    .map((client) => ({
      ...client,
      policies: (client.policies ?? []).map((pol) => {
        if (!pol.contractedCoverages || pol.contractedCoverages.length === 0) {
          return pol;
        }
        const norm = normalizeAndSplitCoverages(
          pol.contractedCoverages,
          pol.contractedCoverageDetails
        );
        return {
          ...pol,
          contractedCoverages: norm.names,
          contractedCoverageDetails:
            Object.keys(norm.detailsByName).length > 0 ? norm.detailsByName : undefined,
        };
      }),
    }));
}

export function saveClients(clients: ClientRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.CLIENTS, JSON.stringify(clients));
}

const LEGACY_GENERIC_SHOP_NAMES = new Set([
  'auto center paulista credenciada',
  'oficina prime pinheiros funilaria',
  'rede brasil collision express',
]);

function normalizeCnpjDigits(cnpj?: string): string {
  return (cnpj ?? '').replace(/\D/g, '');
}

export function loadRepairShops(): RepairShop[] {
  const loaded = safeParse<RepairShop[]>(STORAGE_KEYS.SHOPS, SEED_REPAIR_SHOPS);
  try {
    if (!localStorage.getItem(STORAGE_KEYS.SHOPS_REAL_SEED_MIGRATED_V1)) {
      const keptCustom = (Array.isArray(loaded) ? loaded : []).filter(
        (shop) => shop && !LEGACY_GENERIC_SHOP_NAMES.has(normalizeText(shop.name))
      );

      const seenNames = new Set(keptCustom.map((s) => normalizeText(s.name)));
      const seenCnpjs = new Set(
        keptCustom.map((s) => normalizeCnpjDigits(s.cnpj)).filter(Boolean)
      );

      const seededToAdd = SEED_REPAIR_SHOPS.filter((seed) => {
        const seedName = normalizeText(seed.name);
        const seedCnpj = normalizeCnpjDigits(seed.cnpj);
        if (seenNames.has(seedName)) return false;
        if (seedCnpj && seenCnpjs.has(seedCnpj)) return false;
        return true;
      });

      const migrated = [...seededToAdd, ...keptCustom];
      localStorage.setItem(STORAGE_KEYS.SHOPS, JSON.stringify(migrated));
      localStorage.setItem(STORAGE_KEYS.SHOPS_REAL_SEED_MIGRATED_V1, '1');
      return migrated;
    }
  } catch {
    // Ignore storage quota errors
  }
  return Array.isArray(loaded) ? loaded : SEED_REPAIR_SHOPS;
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

export function normalizePolicyTypeKey(value: string | undefined | null): string {
  return normalizeText(value);
}

function isValidWorkflowTemplateKey(v: unknown): v is WorkflowTemplateKey {
  return v === 'auto' || v === 'residencial' || v === 'generico';
}

export function loadPolicyTypes(): PolicyTypeDefinition[] {
  const saved = safeParse<PolicyTypeDefinition[]>(STORAGE_KEYS.POLICY_TYPES, []);
  if (!Array.isArray(saved) || saved.length === 0) {
    return BUILT_IN_POLICY_TYPE_DEFINITIONS.map((d) => ({
      ...d,
      defaultCoverages: [...d.defaultCoverages],
    }));
  }

  const savedById = new Map<string, PolicyTypeDefinition>();
  const savedByNormName = new Map<string, PolicyTypeDefinition>();
  for (const item of saved) {
    if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
    if (item.id) savedById.set(item.id, item);
    savedByNormName.set(normalizePolicyTypeKey(item.name), item);
  }

  const mergedBuiltIns: PolicyTypeDefinition[] = BUILT_IN_POLICY_TYPE_DEFINITIONS.map((def) => {
    const override = savedById.get(def.id) ?? savedByNormName.get(normalizePolicyTypeKey(def.name));
    if (!override) {
      return { ...def, defaultCoverages: [...def.defaultCoverages] };
    }
    const cleanCoverages = Array.isArray(override.defaultCoverages)
      ? Array.from(
          new Set(
            override.defaultCoverages
              .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
              .map((c) => c.trim())
          )
        )
      : [...def.defaultCoverages];
    return {
      ...def,
      workflowTemplateKey: isValidWorkflowTemplateKey(override.workflowTemplateKey)
        ? override.workflowTemplateKey
        : def.workflowTemplateKey,
      defaultCoverages: cleanCoverages.length > 0 ? cleanCoverages : [...def.defaultCoverages],
      isBuiltIn: true,
    };
  });

  const builtInNormNames = new Set(BUILT_IN_POLICY_TYPE_DEFINITIONS.map((b) => normalizePolicyTypeKey(b.name)));
  const customOnly: PolicyTypeDefinition[] = [];
  const seenCustom = new Set<string>();

  for (const item of saved) {
    if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
    const norm = normalizePolicyTypeKey(item.name);
    if (!norm || builtInNormNames.has(norm) || seenCustom.has(norm)) continue;
    seenCustom.add(norm);
    customOnly.push({
      id: typeof item.id === 'string' && item.id.trim() ? item.id : `ptype-${norm}`,
      name: item.name.trim(),
      workflowTemplateKey: isValidWorkflowTemplateKey(item.workflowTemplateKey)
        ? item.workflowTemplateKey
        : 'generico',
      defaultCoverages: Array.isArray(item.defaultCoverages)
        ? Array.from(
            new Set(
              item.defaultCoverages
                .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
                .map((c) => c.trim())
            )
          )
        : [],
      isBuiltIn: false,
    });
  }

  return [...mergedBuiltIns, ...customOnly];
}

export function savePolicyTypes(policyTypes: PolicyTypeDefinition[]): void {
  localStorage.setItem(STORAGE_KEYS.POLICY_TYPES, JSON.stringify(policyTypes));
}

export function getAllPolicyTypeNames(policyTypes?: PolicyTypeDefinition[]): string[] {
  const source = policyTypes && policyTypes.length > 0 ? policyTypes : BUILT_IN_POLICY_TYPE_DEFINITIONS;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of [...POLICY_TYPES, ...source.map((p) => p.name)]) {
    const trimmed = name.trim();
    const norm = normalizePolicyTypeKey(trimmed);
    if (!trimmed || seen.has(norm)) continue;
    seen.add(norm);
    result.push(trimmed);
  }
  return result;
}

export function getDefaultCoveragesForPolicyType(
  policyType: string,
  policyTypes?: PolicyTypeDefinition[]
): string[] {
  const norm = normalizePolicyTypeKey(policyType);
  const found = (policyTypes ?? []).find((p) => normalizePolicyTypeKey(p.name) === norm);
  if (found && found.defaultCoverages.length > 0) {
    return found.defaultCoverages;
  }
  const builtInKey = Object.keys(COVERAGES_BY_TYPE).find((k) => normalizePolicyTypeKey(k) === norm);
  return builtInKey ? COVERAGES_BY_TYPE[builtInKey] ?? [] : [];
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

export function loadEmlPatternConfig(): EmlPatternConfig {
  const saved = safeParse<Partial<EmlPatternConfig> | null>(STORAGE_KEYS.EML_CONFIG, null);
  if (!saved) return { ...DEFAULT_EML_PATTERN_CONFIG };
  return normalizeEmlPatternConfig(saved);
}

export function saveEmlPatternConfig(config: EmlPatternConfig): void {
  localStorage.setItem(STORAGE_KEYS.EML_CONFIG, JSON.stringify(config));
}

export function loadAutoDeclarationProfiles(): AutoDeclarationProfile[] {
  const saved = safeParse<AutoDeclarationProfile[]>(
    STORAGE_KEYS.AUTO_DECLARATION_PROFILES,
    []
  );
  if (!Array.isArray(saved) || saved.length === 0) {
    return BUILT_IN_AUTO_DECLARATION_PROFILES.map((p) => ({ ...p }));
  }

  const savedById = new Map<string, AutoDeclarationProfile>();
  for (const item of saved) {
    if (!item || typeof item.id !== 'string' || typeof item.templateText !== 'string') continue;
    savedById.set(item.id, item);
  }

  const builtInIds = new Set(BUILT_IN_AUTO_DECLARATION_PROFILES.map((b) => b.id));
  const mergedBuiltIns = BUILT_IN_AUTO_DECLARATION_PROFILES.map((def) => {
    const override = savedById.get(def.id);
    if (!override) return { ...def };
    return {
      ...def,
      name: typeof override.name === 'string' && override.name.trim() ? override.name.trim() : def.name,
      description:
        typeof override.description === 'string' ? override.description : def.description,
      insurer: typeof override.insurer === 'string' ? override.insurer : def.insurer,
      involvementScope: override.involvementScope ?? def.involvementScope,
      templateText:
        typeof override.templateText === 'string' && override.templateText.trim()
          ? override.templateText
          : def.templateText,
      noThirdPartyFallbackText:
        typeof override.noThirdPartyFallbackText === 'string'
          ? override.noThirdPartyFallbackText
          : def.noThirdPartyFallbackText,
      isDefault: typeof override.isDefault === 'boolean' ? override.isDefault : def.isDefault,
      isBuiltIn: true,
      updatedAt: override.updatedAt,
    };
  });

  const customOnly = saved
    .filter((item) => item && typeof item.id === 'string' && !builtInIds.has(item.id) && typeof item.templateText === 'string')
    .map((item) => ({
      ...item,
      isBuiltIn: false,
    }));

  const combined = [...mergedBuiltIns, ...customOnly];
  if (!combined.some((p) => p.isDefault) && combined.length > 0) {
    combined[0] = { ...combined[0], isDefault: true };
  }
  return combined;
}

export function saveAutoDeclarationProfiles(profiles: AutoDeclarationProfile[]): void {
  localStorage.setItem(STORAGE_KEYS.AUTO_DECLARATION_PROFILES, JSON.stringify(profiles));
}

export function resetAllStorage() {
  saveDeletedClaimIds([]);
  saveClaims(SEED_CLAIMS);
  saveClaimsUpdatedAt(new Date().toISOString());
  saveRules(SEED_RULES);
  saveDeletedClientIds([]);
  saveClients(SEED_CLIENTS);
  saveClientsUpdatedAt(new Date().toISOString());
  saveRepairShops(SEED_REPAIR_SHOPS);
  savePdfTemplates(BUILT_IN_PDF_TEMPLATES);
  savePolicyTypes(BUILT_IN_POLICY_TYPE_DEFINITIONS);
  saveAutoDeclarationProfiles(BUILT_IN_AUTO_DECLARATION_PROFILES);
  clearAllClaimDrafts();
  return {
    claims: SEED_CLAIMS,
    rules: SEED_RULES,
    clients: SEED_CLIENTS,
    shops: SEED_REPAIR_SHOPS,
    templates: BUILT_IN_PDF_TEMPLATES,
    policyTypes: BUILT_IN_POLICY_TYPE_DEFINITIONS,
    autoDeclarationProfiles: BUILT_IN_AUTO_DECLARATION_PROFILES,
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
