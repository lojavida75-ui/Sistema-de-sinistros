import type { ClaimRecord } from '../types/claims';
import { normalizeAndSplitCoverages } from './coverageNormalization';

function normalizeKey(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanPart(raw: string): string {
  return raw
    .replace(/^[\s\-–—•.,;:/]+/, '')
    .replace(/[\s\-–—•.,;:/]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts clickable sub-event options from composite policy coverage names.
 */
export function extractCompositeCoverageOptions(coverage: string | undefined | null): string[] {
  const raw = (coverage ?? '').trim();
  if (!raw) return [];
  const { names } = normalizeAndSplitCoverages([raw]);
  return names.length >= 2 ? names : [];
}

/**
 * Formats 1 or more selected sub-events (plus optional custom label) in natural Portuguese:
 * - ["Vendaval"] -> "Vendaval"
 * - ["Vendaval", "Granizo"] -> "Vendaval e Granizo"
 * - ["Vendaval", "Furacão", "Granizo"] -> "Vendaval, Furacão e Granizo"
 * - ["Vendaval"] + "Destelhamento" -> "Vendaval — Destelhamento"
 */
export function formatSubEventsList(
  subEvents: string[] | undefined | null,
  customLabel?: string | null
): string {
  const seen = new Set<string>();
  const cleanEvents: string[] = [];
  for (const raw of subEvents ?? []) {
    const item = cleanPart(raw);
    if (!item) continue;
    const norm = normalizeKey(item);
    if (seen.has(norm)) continue;
    seen.add(norm);
    cleanEvents.push(item);
  }

  const cleanCustom = cleanPart(customLabel ?? '');

  let joinedEvents = '';
  if (cleanEvents.length === 1) {
    joinedEvents = cleanEvents[0];
  } else if (cleanEvents.length === 2) {
    joinedEvents = `${cleanEvents[0]} e ${cleanEvents[1]}`;
  } else if (cleanEvents.length > 2) {
    joinedEvents = `${cleanEvents.slice(0, -1).join(', ')} e ${cleanEvents[cleanEvents.length - 1]}`;
  }

  if (joinedEvents && cleanCustom) {
    if (seen.has(normalizeKey(cleanCustom))) {
      return joinedEvents;
    }
    return `${joinedEvents} — ${cleanCustom}`;
  }

  return joinedEvents || cleanCustom;
}

/**
 * Resolves the effective display coverage label from raw fields.
 */
export function resolveEffectiveCoverageDisplay(params: {
  coverage?: string | null;
  coverageDisplay?: string | null;
  coverageSubEvents?: string[] | null;
  coverageCustomLabel?: string | null;
}): string {
  const fromParts = formatSubEventsList(params.coverageSubEvents, params.coverageCustomLabel);
  if (fromParts) return fromParts;

  const explicit = (params.coverageDisplay ?? '').trim();
  if (explicit) return explicit;

  return (params.coverage ?? '').trim();
}

/**
 * Single source of truth for displaying a claim's coverage across Cards, List, Drawer, Emails, PDF, and Drive.
 */
export function getClaimDisplayCoverage(
  claim: Pick<
    ClaimRecord,
    'coverage' | 'coverageDisplay' | 'coverageSubEvents' | 'coverageCustomLabel'
  >
): string {
  return resolveEffectiveCoverageDisplay(claim) || claim.coverage || '';
}

/**
 * Returns true when the claim has a narrowed/short display coverage label distinct from its official policy coverage.
 */
export function hasNarrowedCoverageDisplay(
  claim: Pick<
    ClaimRecord,
    'coverage' | 'coverageDisplay' | 'coverageSubEvents' | 'coverageCustomLabel'
  >
): boolean {
  const official = (claim.coverage ?? '').trim();
  const display = getClaimDisplayCoverage(claim).trim();
  if (!official || !display) return false;
  return normalizeKey(official) !== normalizeKey(display);
}
