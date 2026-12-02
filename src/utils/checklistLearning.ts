import { SEED_RULES } from '../data/seedData';
import type { ClaimRecord, InsurerRule, PolicyType } from '../types/claims';
import { doesRuleCoverageMatchSelection } from './coverageNormalization';
import { normalizePolicyTypeKey } from './storage';

export const DEFAULT_FALLBACK_CHECKLIST: string[] = [
  'Documento de identificação do segurado (RG/CNH)',
  'Relato descritivo da ocorrência',
  'Fotos ou evidências dos danos',
];

export const LEGACY_FLOW_GENERIC_CHECKLIST: string[] = [
  'Apólice / confirmação de dados do segurado',
  'Fotos ou evidências da ocorrência',
  'Documentos pessoais / BO (quando aplicável)',
];

export type ChecklistSourceKind =
  | 'learned-rule'
  | 'rule'
  | 'previous-claim'
  | 'default';

export type ChecklistMatchScope =
  | 'specific-event'
  | 'official-coverage'
  | 'general'
  | 'default';

export interface ResolvedChecklistResult {
  items: string[];
  baselineItems: string[];
  matchedRule?: InsurerRule;
  exactRule?: InsurerRule;
  specificExactRule?: InsurerRule;
  officialExactRule?: InsurerRule;
  generalRule?: InsurerRule;
  source: ChecklistSourceKind;
  matchedScope: ChecklistMatchScope;
  matchedCoverageLabel?: string;
  learnedCount: number;
  lastClaimProtocol?: string;
}

export function normalizeMatchText(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function sanitizeChecklistLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of labels) {
    const clean = raw.trim();
    if (!clean) continue;
    const norm = normalizeMatchText(clean);
    if (seen.has(norm)) continue;
    seen.add(norm);
    result.push(clean);
  }
  return result;
}

export function areChecklistLabelsEqual(a: string[], b: string[]): boolean {
  const cleanA = sanitizeChecklistLabels(a);
  const cleanB = sanitizeChecklistLabels(b);
  if (cleanA.length !== cleanB.length) return false;
  return cleanA.every((item, idx) => normalizeMatchText(item) === normalizeMatchText(cleanB[idx]));
}

export function buildChecklistContextKey(
  insurer: string,
  policyType: PolicyType,
  coverage: string,
  specificCoverage?: string
): string {
  const normOfficial = normalizeMatchText(coverage);
  const normSpecific = normalizeMatchText(specificCoverage);
  const specificSuffix =
    normSpecific && normSpecific !== normOfficial ? `|${normSpecific}` : '';
  return `${normalizeMatchText(insurer)}|${normalizePolicyTypeKey(
    policyType
  )}|${normOfficial}${specificSuffix}`;
}

export function findExactCoverageRule(
  rules: InsurerRule[],
  insurer: string,
  policyType: PolicyType,
  coverage: string
): InsurerRule | undefined {
  const normInsurer = normalizeMatchText(insurer);
  const normType = normalizePolicyTypeKey(policyType);
  const normCov = normalizeMatchText(coverage);
  if (!normInsurer || !normType || !normCov) return undefined;

  const exact = rules.find(
    (r) =>
      normalizeMatchText(r.insurer) === normInsurer &&
      normalizePolicyTypeKey(r.policyType) === normType &&
      !r.applyToAllCoverages &&
      normalizeMatchText(r.coverage) === normCov
  );
  if (exact) return exact;

  return rules.find(
    (r) =>
      normalizeMatchText(r.insurer) === normInsurer &&
      normalizePolicyTypeKey(r.policyType) === normType &&
      !r.applyToAllCoverages &&
      doesRuleCoverageMatchSelection(r.coverage, coverage)
  );
}

export function findGeneralInsurerRule(
  rules: InsurerRule[],
  insurer: string,
  policyType: PolicyType
): InsurerRule | undefined {
  const normInsurer = normalizeMatchText(insurer);
  const normType = normalizePolicyTypeKey(policyType);
  if (!normInsurer || !normType) return undefined;

  return rules.find(
    (r) =>
      normalizeMatchText(r.insurer) === normInsurer &&
      normalizePolicyTypeKey(r.policyType) === normType &&
      Boolean(r.applyToAllCoverages)
  );
}

export function findBestRuleForContext(
  rules: InsurerRule[],
  insurer: string,
  policyType: PolicyType,
  coverage: string,
  specificCoverage?: string
): InsurerRule | undefined {
  if (
    specificCoverage &&
    normalizeMatchText(specificCoverage) !== normalizeMatchText(coverage)
  ) {
    const exactSpecific = findExactCoverageRule(rules, insurer, policyType, specificCoverage);
    if (exactSpecific) return exactSpecific;
  }

  const exact = findExactCoverageRule(rules, insurer, policyType, coverage);
  if (exact) return exact;

  const general = findGeneralInsurerRule(rules, insurer, policyType);
  if (general) return general;

  const normInsurer = normalizeMatchText(insurer);
  const normType = normalizePolicyTypeKey(policyType);
  return rules.find(
    (r) =>
      normalizeMatchText(r.insurer) === normInsurer &&
      normalizePolicyTypeKey(r.policyType) === normType
  );
}

export function findLatestClaimChecklistMatch(
  claims: ClaimRecord[],
  insurer: string,
  policyType: PolicyType,
  coverage: string,
  options?: { matchDisplay?: boolean }
): ClaimRecord | undefined {
  const normInsurer = normalizeMatchText(insurer);
  const normType = normalizePolicyTypeKey(policyType);
  const normCov = normalizeMatchText(coverage);
  if (!normInsurer || !normType || !normCov || claims.length === 0) return undefined;

  const matching = claims
    .filter((c) => {
      if (
        normalizeMatchText(c.insurer) !== normInsurer ||
        normalizePolicyTypeKey(c.policyType) !== normType ||
        !Array.isArray(c.checklist) ||
        c.checklist.length === 0
      ) {
        return false;
      }
      if (options?.matchDisplay) {
        const displayCov = normalizeMatchText(c.coverageDisplay || c.coverage);
        return (
          displayCov === normCov ||
          normalizeMatchText(c.coverage) === normCov ||
          doesRuleCoverageMatchSelection(c.coverage, coverage)
        );
      }
      return (
        normalizeMatchText(c.coverage) === normCov ||
        doesRuleCoverageMatchSelection(c.coverage, coverage)
      );
    })
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

  return matching[0];
}

export function resolveChecklistForContext(params: {
  rules: InsurerRule[];
  previousClaims?: ClaimRecord[];
  insurer: string;
  policyType: PolicyType;
  coverage: string;
  specificCoverage?: string;
}): ResolvedChecklistResult {
  const {
    rules,
    previousClaims = [],
    insurer,
    policyType,
    coverage,
    specificCoverage,
  } = params;

  const cleanSpecific = (specificCoverage ?? '').trim();
  const hasDistinctSpecific =
    Boolean(cleanSpecific) && normalizeMatchText(cleanSpecific) !== normalizeMatchText(coverage);

  const specificExactRule = hasDistinctSpecific
    ? findExactCoverageRule(rules, insurer, policyType, cleanSpecific)
    : undefined;
  const officialExactRule = findExactCoverageRule(rules, insurer, policyType, coverage);
  const exactRule = specificExactRule ?? officialExactRule;
  const generalRule = findGeneralInsurerRule(rules, insurer, policyType);
  const matchedRule =
    exactRule ??
    generalRule ??
    findBestRuleForContext(rules, insurer, policyType, coverage, cleanSpecific);

  const seedSpecific = hasDistinctSpecific
    ? findExactCoverageRule(SEED_RULES, insurer, policyType, cleanSpecific)
    : undefined;
  const seedOfficial = findExactCoverageRule(SEED_RULES, insurer, policyType, coverage);
  const seedGeneral = findGeneralInsurerRule(SEED_RULES, insurer, policyType);
  const seedMatched = seedSpecific ?? seedOfficial ?? seedGeneral;

  const latestSpecificClaim = hasDistinctSpecific
    ? findLatestClaimChecklistMatch(previousClaims, insurer, policyType, cleanSpecific, {
        matchDisplay: true,
      })
    : undefined;
  const latestOfficialClaim = findLatestClaimChecklistMatch(
    previousClaims,
    insurer,
    policyType,
    coverage
  );

  const computedBaseline = sanitizeChecklistLabels(
    exactRule?.baselineChecklist?.length
      ? exactRule.baselineChecklist
      : officialExactRule?.checklist?.length && specificExactRule
        ? officialExactRule.checklist
        : seedMatched?.checklist?.length
          ? seedMatched.checklist
          : generalRule?.checklist?.length && exactRule
            ? generalRule.checklist
            : DEFAULT_FALLBACK_CHECKLIST
  );

  // 1. Exact rule for the specific sub-event (e.g., "Vendaval")
  if (specificExactRule && specificExactRule.checklist.length > 0) {
    const cleanItems = sanitizeChecklistLabels(specificExactRule.checklist);
    const isLearned =
      Boolean(specificExactRule.learnedUpdatedAt) ||
      (specificExactRule.learnedFromClaimsCount ?? 0) > 0;
    return {
      items: cleanItems,
      baselineItems: computedBaseline.length > 0 ? computedBaseline : cleanItems,
      matchedRule: specificExactRule,
      exactRule: specificExactRule,
      specificExactRule,
      officialExactRule,
      generalRule,
      source: isLearned ? 'learned-rule' : 'rule',
      matchedScope: 'specific-event',
      matchedCoverageLabel: specificExactRule.coverage,
      learnedCount: specificExactRule.learnedFromClaimsCount ?? 0,
    };
  }

  // 2. Previous claim for this exact specific sub-event with custom checklist
  if (latestSpecificClaim) {
    const prevItems = sanitizeChecklistLabels(
      latestSpecificClaim.checklist.map((item) => item.label)
    );
    const parentFallback = sanitizeChecklistLabels(
      officialExactRule?.checklist?.length
        ? officialExactRule.checklist
        : matchedRule?.checklist?.length
          ? matchedRule.checklist
          : DEFAULT_FALLBACK_CHECKLIST
    );
    const isLegacyGeneric = areChecklistLabelsEqual(prevItems, LEGACY_FLOW_GENERIC_CHECKLIST);
    if (
      prevItems.length > 0 &&
      !isLegacyGeneric &&
      !areChecklistLabelsEqual(prevItems, parentFallback)
    ) {
      return {
        items: prevItems,
        baselineItems: parentFallback,
        matchedRule: officialExactRule ?? matchedRule,
        exactRule: officialExactRule,
        specificExactRule,
        officialExactRule,
        generalRule,
        source: 'previous-claim',
        matchedScope: 'specific-event',
        matchedCoverageLabel: cleanSpecific,
        learnedCount: 1,
        lastClaimProtocol: latestSpecificClaim.protocol,
      };
    }
  }

  // 3. Exact rule for the official policy coverage (e.g., "Vendaval, Furacão, Ciclone, Tornado e Granizo")
  if (officialExactRule && officialExactRule.checklist.length > 0) {
    const cleanItems = sanitizeChecklistLabels(officialExactRule.checklist);
    const isLearned =
      Boolean(officialExactRule.learnedUpdatedAt) ||
      (officialExactRule.learnedFromClaimsCount ?? 0) > 0;
    return {
      items: cleanItems,
      baselineItems: computedBaseline.length > 0 ? computedBaseline : cleanItems,
      matchedRule: officialExactRule,
      exactRule: officialExactRule,
      specificExactRule,
      officialExactRule,
      generalRule,
      source: isLearned ? 'learned-rule' : 'rule',
      matchedScope: 'official-coverage',
      matchedCoverageLabel: officialExactRule.coverage,
      learnedCount: officialExactRule.learnedFromClaimsCount ?? 0,
    };
  }

  // 4. Previous claim for this official policy coverage with custom checklist
  if (latestOfficialClaim) {
    const prevItems = sanitizeChecklistLabels(
      latestOfficialClaim.checklist.map((item) => item.label)
    );
    const fallbackItems = sanitizeChecklistLabels(
      matchedRule?.checklist?.length ? matchedRule.checklist : DEFAULT_FALLBACK_CHECKLIST
    );
    const isLegacyGeneric = areChecklistLabelsEqual(prevItems, LEGACY_FLOW_GENERIC_CHECKLIST);
    if (
      prevItems.length > 0 &&
      !isLegacyGeneric &&
      !areChecklistLabelsEqual(prevItems, fallbackItems)
    ) {
      return {
        items: prevItems,
        baselineItems: fallbackItems,
        matchedRule,
        exactRule,
        specificExactRule,
        officialExactRule,
        generalRule,
        source: 'previous-claim',
        matchedScope: 'official-coverage',
        matchedCoverageLabel: coverage,
        learnedCount: 1,
        lastClaimProtocol: latestOfficialClaim.protocol,
      };
    }
  }

  // 5. General/insurer fallback rule
  if (matchedRule && matchedRule.checklist.length > 0) {
    const cleanItems = sanitizeChecklistLabels(matchedRule.checklist);
    const isLearned =
      Boolean(matchedRule.learnedUpdatedAt) || (matchedRule.learnedFromClaimsCount ?? 0) > 0;
    return {
      items: cleanItems,
      baselineItems: computedBaseline.length > 0 ? computedBaseline : cleanItems,
      matchedRule,
      exactRule,
      specificExactRule,
      officialExactRule,
      generalRule,
      source: isLearned ? 'learned-rule' : 'rule',
      matchedScope: 'general',
      matchedCoverageLabel: matchedRule.applyToAllCoverages
        ? 'Todas as coberturas'
        : matchedRule.coverage,
      learnedCount: matchedRule.learnedFromClaimsCount ?? 0,
    };
  }

  // 6. Default checklist
  return {
    items: [...DEFAULT_FALLBACK_CHECKLIST],
    baselineItems: [...DEFAULT_FALLBACK_CHECKLIST],
    matchedRule: undefined,
    exactRule: undefined,
    specificExactRule: undefined,
    officialExactRule: undefined,
    generalRule: undefined,
    source: 'default',
    matchedScope: 'default',
    learnedCount: 0,
  };
}

export function upsertLearnedChecklistRule(params: {
  rules: InsurerRule[];
  insurer: string;
  policyType: PolicyType;
  coverage: string;
  checklistLabels: string[];
  baselineLabels: string[];
  slaDays: number;
  formName: string;
  insurerEmail: string;
  availableCoverages: string[];
  incrementLearningCount?: boolean;
}): { nextRules: InsurerRule[]; savedRule: InsurerRule } {
  const {
    rules,
    insurer,
    policyType,
    coverage,
    checklistLabels,
    baselineLabels,
    slaDays,
    formName,
    insurerEmail,
    availableCoverages,
    incrementLearningCount = true,
  } = params;

  const cleanInsurer = insurer.trim();
  const cleanCoverage = coverage.trim() || 'Cobertura Principal';
  const cleanChecklist = sanitizeChecklistLabels(checklistLabels);
  const cleanBaseline = sanitizeChecklistLabels(baselineLabels);
  const nowIso = new Date().toISOString();

  const existingExact = findExactCoverageRule(rules, cleanInsurer, policyType, cleanCoverage);
  const fallbackRule = findBestRuleForContext(rules, cleanInsurer, policyType, cleanCoverage);

  if (existingExact) {
    const preservedBaseline = existingExact.baselineChecklist?.length
      ? existingExact.baselineChecklist
      : cleanBaseline.length > 0
        ? cleanBaseline
        : existingExact.checklist;

    const updatedRule: InsurerRule = {
      ...existingExact,
      checklist: cleanChecklist,
      baselineChecklist: preservedBaseline,
      learnedFromClaimsCount: incrementLearningCount
        ? (existingExact.learnedFromClaimsCount ?? 0) + 1
        : Math.max(1, existingExact.learnedFromClaimsCount ?? 1),
      learnedUpdatedAt: nowIso,
    };

    return {
      nextRules: rules.map((r) => (r.id === existingExact.id ? updatedRule : r)),
      savedRule: updatedRule,
    };
  }

  const mergedCustomCoverages = Array.from(
    new Set(
      [
        cleanCoverage,
        ...(fallbackRule?.customCoverages ?? []),
        ...availableCoverages,
      ].filter((c) => Boolean(c) && c !== 'Todas as coberturas')
    )
  );

  const newRule: InsurerRule = {
    id: `rule-learned-${Date.now()}`,
    insurer: cleanInsurer,
    policyType,
    coverage: cleanCoverage,
    applyToAllCoverages: false,
    customCoverages: mergedCustomCoverages,
    slaDays: Math.max(1, Number(slaDays) || fallbackRule?.slaDays || 5),
    formName:
      formName.trim() ||
      fallbackRule?.formName ||
      `Aviso de Sinistro ${cleanInsurer} (${policyType})`,
    insurerEmail: insurerEmail.trim() || fallbackRule?.insurerEmail || '',
    checklist: cleanChecklist,
    baselineChecklist:
      cleanBaseline.length > 0
        ? cleanBaseline
        : fallbackRule?.checklist?.length
          ? fallbackRule.checklist
          : [...DEFAULT_FALLBACK_CHECKLIST],
    learnedFromClaimsCount: incrementLearningCount ? 1 : 1,
    learnedUpdatedAt: nowIso,
  };

  return {
    nextRules: [newRule, ...rules],
    savedRule: newRule,
  };
}
