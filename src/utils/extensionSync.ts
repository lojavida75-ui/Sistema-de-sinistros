import { CLAIM_STAGES, type ClaimRecord, type ClaimStage, type PolicyType } from '../types/claims';
import { computeSlaStatus } from './storage';
import { getClaimDisplayCoverage } from './coverageDisplay';

export interface SyncedClaimNote {
  timestamp: string;
  text: string;
  actor: string;
}

export interface SyncedActiveClaim {
  id: string;
  protocol: string;
  clientName: string;
  clientPhone: string;
  normalizedPhone: string;
  whatsappAlias?: string;
  whatsappPhone?: string;
  normalizedWhatsappPhone?: string;
  extraNormalizedPhones?: string[];
  whatsappContactRelation?: string;
  preliminaryStatus?: string;
  insurer: string;
  shortInsurer: string;
  policyType: PolicyType;
  badgeLabel: string;
  coverage: string;
  stage: ClaimStage;
  slaDays: number;
  emailSentAt: string | null;
  dueDateBR: string | null;
  slaLabel: string;
  slaSeverity: 'ok' | 'warning' | 'overdue' | 'pending';
  checklistDone: number;
  checklistTotal: number;
  pendingDocs: string[];
  recentNotes: SyncedClaimNote[];
  updatedAt: string;
}

export interface ExtensionClaimEvent {
  id: string;
  protocol: string;
  type: 'stage_change' | 'add_note';
  stage?: ClaimStage;
  note?: string;
  actor?: string;
  createdAt: string;
}

const SHORT_INSURER_MAP: Array<[RegExp, string]> = [
  [/unimed/i, 'Unimed'],
  [/porto\s*seguro/i, 'Porto'],
  [/tokio\s*marine/i, 'Tokio'],
  [/bradesco/i, 'Bradesco'],
  [/allianz/i, 'Allianz'],
  [/azul\s*seguros/i, 'Azul'],
  [/ita[uú]/i, 'Itaú'],
  [/sul\s*am[eé]rica/i, 'SulAmérica'],
  [/hdi/i, 'HDI'],
  [/mapfre/i, 'Mapfre'],
  [/liberty/i, 'Liberty'],
  [/yelum/i, 'Yelum'],
  [/sompo/i, 'Sompo'],
  [/zurich/i, 'Zurich'],
  [/mitsui/i, 'Mitsui'],
  [/suhai/i, 'Suhai'],
  [/alfa\s*seguradora/i, 'Alfa'],
  [/essor/i, 'Essor'],
  [/chubb/i, 'Chubb'],
  [/axa/i, 'AXA'],
];

export function shortenInsurerName(insurer: string): string {
  const clean = (insurer || '').trim();
  if (!clean) return 'Seguradora';

  for (const [pattern, shortName] of SHORT_INSURER_MAP) {
    if (pattern.test(clean)) return shortName;
  }

  const stripped = clean
    .replace(/\b(seguros?|seguradora|cia|companhia|s\.?a\.?|ltda)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped) return clean.split(/\s+/)[0];
  const words = stripped.split(' ');
  return words.slice(0, 2).join(' ');
}

export function normalizePhoneDigits(phone?: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length > 11 && digits.startsWith('55')) {
    return digits.slice(2);
  }
  return digits;
}

export function isClaimActive(claim: ClaimRecord): boolean {
  return claim.stage !== 'Pagamento efetivado ou encerrado';
}

export function buildActiveClaimSummaries(claims: ClaimRecord[]): SyncedActiveClaim[] {
  return claims.filter(isClaimActive).map((claim) => {
    const sla = computeSlaStatus(claim);
    const shortInsurer = shortenInsurerName(claim.insurer);
    const trackerItems = Array.isArray(claim.pendenciesTracker?.items)
      ? claim.pendenciesTracker!.items
      : [];
    const openTrackerDocs = trackerItems
      .filter((item) => !item.done)
      .map((item) => item.label);
    const checklistTotal = claim.checklist.length + trackerItems.length;
    const checklistDone =
      claim.checklist.filter((item) => item.received).length +
      trackerItems.filter((item) => item.done).length;
    const pendingDocs = Array.from(
      new Set([
        ...claim.checklist.filter((item) => !item.received).map((item) => item.label),
        ...openTrackerDocs,
      ])
    );

    const recentNotes: SyncedClaimNote[] = [...claim.history]
      .reverse()
      .filter((entry) => Boolean(entry.detail && entry.detail.trim()))
      .slice(0, 6)
      .map((entry) => ({
        timestamp: entry.timestamp,
        text: entry.detail!.trim(),
        actor: entry.actor,
      }));

    const lastHistoryIso =
      claim.history.length > 0
        ? claim.history[claim.history.length - 1].timestamp
        : claim.createdAt;

    const extraPhoneSet = new Set<string>();
    if (Array.isArray(claim.linkedWhatsappContacts)) {
      for (const lc of claim.linkedWhatsappContacts) {
        const d = normalizePhoneDigits(lc.phone);
        if (d.length >= 8) extraPhoneSet.add(d);
      }
    }
    if (claim.thirdPartyInfo?.phone) {
      const tp = normalizePhoneDigits(claim.thirdPartyInfo.phone);
      if (tp.length >= 8) extraPhoneSet.add(tp);
    }
    if (Array.isArray(claim.thirdParties)) {
      for (const tpItem of claim.thirdParties) {
        if (tpItem?.phone) {
          const d = normalizePhoneDigits(tpItem.phone);
          if (d.length >= 8) extraPhoneSet.add(d);
        }
      }
    }

    return {
      id: claim.id,
      protocol: claim.protocol,
      clientName: claim.clientName,
      clientPhone: claim.clientPhone,
      normalizedPhone: normalizePhoneDigits(claim.clientPhone),
      whatsappAlias: claim.whatsappAlias?.trim() || undefined,
      whatsappPhone: claim.whatsappPhone?.trim() || undefined,
      normalizedWhatsappPhone: claim.whatsappPhone
        ? normalizePhoneDigits(claim.whatsappPhone)
        : undefined,
      extraNormalizedPhones: extraPhoneSet.size > 0 ? Array.from(extraPhoneSet) : undefined,
      whatsappContactRelation: claim.whatsappContactRelation?.trim() || undefined,
      preliminaryStatus: claim.preliminaryStatus,
      insurer: claim.insurer,
      shortInsurer,
      policyType: claim.policyType,
      badgeLabel: `${shortInsurer} - ${claim.policyType}`,
      coverage: getClaimDisplayCoverage(claim),
      stage: claim.stage,
      slaDays: claim.slaDays,
      emailSentAt: claim.emailSentAt,
      dueDateBR: sla.dueDateBR,
      slaLabel: sla.label,
      slaSeverity:
        sla.state === 'overdue'
          ? 'overdue'
          : sla.state === 'warning'
            ? 'warning'
            : sla.state === 'not_started'
              ? 'pending'
              : 'ok',
      checklistDone,
      checklistTotal,
      pendingDocs,
      recentNotes,
      updatedAt: lastHistoryIso,
    };
  });
}

export async function syncActiveClaimsToBridge(claims: ClaimRecord[]): Promise<void> {
  const activeSummaries = buildActiveClaimSummaries(claims);
  const updatedAt = new Date().toISOString();

  if (typeof window !== 'undefined') {
    window.postMessage(
      {
        type: 'SINISTROFLOW_SYNC_ACTIVE_CLAIMS',
        origin: window.location.origin,
        claims: activeSummaries,
        updatedAt,
      },
      '*'
    );
  }

  try {
    await fetch('/api/extension/active-claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        claims: activeSummaries,
        updatedAt,
      }),
    });
  } catch {
    // Non-blocking sync: local postMessage bridge still updates open extension
  }
}

export async function fetchPendingExtensionEvents(): Promise<ExtensionClaimEvent[]> {
  try {
    const resp = await fetch('/api/extension/claim-events');
    if (!resp.ok) return [];
    const data = (await resp.json()) as { events?: ExtensionClaimEvent[] };
    return Array.isArray(data.events) ? data.events : [];
  } catch {
    return [];
  }
}

export async function ackExtensionEvents(ids: string[]): Promise<void> {
  if (!ids.length) return;
  try {
    await fetch('/api/extension/claim-events/ack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
  } catch {
    // Retry on next poll
  }
}

export function applyExtensionEventsToClaims(
  claims: ClaimRecord[],
  events: ExtensionClaimEvent[]
): { nextClaims: ClaimRecord[]; appliedCount: number; summaryText: string | null } {
  if (!events.length) {
    return { nextClaims: claims, appliedCount: 0, summaryText: null };
  }

  let appliedCount = 0;
  let lastSummary: string | null = null;
  let updated = [...claims];

  for (const evt of events) {
    const idx = updated.findIndex(
      (c) => c.protocol.toLowerCase() === (evt.protocol || '').trim().toLowerCase()
    );
    if (idx === -1) continue;

    const current = updated[idx];
    const historyEntryId = `ext-${evt.id}`;
    if (current.history.some((h) => h.id === historyEntryId)) {
      continue;
    }

    const timestamp = evt.createdAt || new Date().toISOString();
    const actor = evt.actor || 'WhatsApp Mini CRM';

    if (
      evt.type === 'stage_change' &&
      evt.stage &&
      CLAIM_STAGES.includes(evt.stage) &&
      current.stage !== evt.stage
    ) {
      updated[idx] = {
        ...current,
        stage: evt.stage,
        history: [
          ...current.history,
          {
            id: historyEntryId,
            timestamp,
            action: `Etapa alterada via WhatsApp para "${evt.stage}"`,
            actor,
          },
        ],
      };
      appliedCount++;
      lastSummary = `${current.protocol} movido para "${evt.stage}" pelo WhatsApp.`;
    } else if (evt.type === 'add_note' && evt.note && evt.note.trim()) {
      const cleanNote = evt.note.trim();
      const existingChat = Array.isArray(current.followUpChat) ? current.followUpChat : [];
      updated[idx] = {
        ...current,
        followUpChat: [
          ...existingChat,
          {
            id: `chat-${historyEntryId}`,
            timestamp,
            tag: 'acompanhamento',
            message: cleanNote,
            actor,
          },
        ],
        history: [
          ...current.history,
          {
            id: historyEntryId,
            timestamp,
            action: 'Nota registrada via WhatsApp Mini CRM',
            detail: cleanNote,
            actor,
          },
        ],
      };
      appliedCount++;
      lastSummary = `Nova nota recebida do WhatsApp em ${current.protocol}.`;
    }
  }

  return {
    nextClaims: appliedCount > 0 ? updated : claims,
    appliedCount,
    summaryText:
      appliedCount > 1
        ? `${appliedCount} atualizações sincronizadas do WhatsApp Mini CRM.`
        : lastSummary,
  };
}
