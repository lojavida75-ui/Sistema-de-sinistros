import type { Express, Request, Response } from 'express';
import type { Server as HttpServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

export interface ServerCrisisPreset {
  occurrenceType: string;
  policyType: string;
  occurrenceDate: string;
  occurrenceTime: string;
  noticeDate: string;
}

export interface ServerCrisisRow {
  id: string;
  clientId?: string;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  clientDocumentId?: string;
  insurer: string;
  policyType: string;
  policyNumber?: string;
  occurrenceType: string;
  occurrenceDate: string;
  occurrenceTime: string;
  boletoStatus: 'Pago' | 'Pendente' | 'Não localizado';
  insurerClaimNumber: string;
  notes: string;
  createdClaimId?: string;
  createdProtocol?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface ServerOnlineUser {
  clientId: string;
  name: string;
  color: string;
  joinedAt: string;
  activeCell?: { rowId: string; field: string } | null;
}

interface PersistedCrisisStore {
  preset: ServerCrisisPreset;
  rows: ServerCrisisRow[];
  version: number;
  updatedAt: string;
}

interface CrisisHubCallbacks {
  upsertServerClaim: (claim: Record<string, unknown>) => Promise<Record<string, unknown>>;
  getServerClaimById: (claimId: string) => Record<string, unknown> | undefined;
  upsertServerClient?: (client: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

const CRISIS_STORE_PATH = path.join(os.tmpdir(), 'sinistroflow_crisis_realtime_v1.json');

const USER_COLORS = [
  '#2563EB', // blue
  '#059669', // emerald
  '#D97706', // amber
  '#7C3AED', // violet
  '#DB2777', // pink
  '#0891B2', // cyan
  '#EA580C', // orange
  '#4F46E5', // indigo
];

const INITIAL_ROW_COUNT = 15;
const MIN_TRAILING_BLANK_ROWS = 3;

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultDay10Ymd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-10`;
}

function buildDefaultPreset(): ServerCrisisPreset {
  return {
    occurrenceType: 'Granizo',
    policyType: 'Residencial',
    occurrenceDate: getDefaultDay10Ymd(),
    occurrenceTime: '15:30',
    noticeDate: getTodayYmd(),
  };
}

function createBlankRow(preset: ServerCrisisPreset): ServerCrisisRow {
  return {
    id: `crow-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    clientName: '',
    insurer: '',
    policyType: preset.policyType || 'Residencial',
    occurrenceType: preset.occurrenceType || 'Granizo',
    occurrenceDate: preset.occurrenceDate || getDefaultDay10Ymd(),
    occurrenceTime: preset.occurrenceTime || '15:30',
    boletoStatus: 'Pendente', // Sempre inicia em aberto
    insurerClaimNumber: '',
    notes: '',
  };
}

function isRowBlank(row: ServerCrisisRow): boolean {
  return (
    !row.createdClaimId &&
    !row.clientName.trim() &&
    !row.insurer.trim() &&
    !row.insurerClaimNumber.trim() &&
    !row.notes.trim() &&
    row.boletoStatus !== 'Pago'
  );
}

function sanitizeString(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.slice(0, maxLen);
}

function sanitizeBoletoStatus(value: unknown): 'Pago' | 'Pendente' | 'Não localizado' {
  if (value === 'Pago') return 'Pago';
  if (value === 'Não localizado') return 'Não localizado';
  return 'Pendente';
}

function sanitizeRow(raw: unknown, preset: ServerCrisisPreset): ServerCrisisRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = sanitizeString(r.id, 100).trim();
  if (!id) return null;
  return {
    id,
    clientId: sanitizeString(r.clientId, 120) || undefined,
    clientName: sanitizeString(r.clientName, 200),
    clientPhone: sanitizeString(r.clientPhone, 60) || undefined,
    clientEmail: sanitizeString(r.clientEmail, 160) || undefined,
    clientDocumentId: sanitizeString(r.clientDocumentId, 40) || undefined,
    insurer: sanitizeString(r.insurer, 160),
    policyType: sanitizeString(r.policyType, 80) || preset.policyType || 'Residencial',
    policyNumber: sanitizeString(r.policyNumber, 100) || undefined,
    occurrenceType: sanitizeString(r.occurrenceType, 120) || preset.occurrenceType || 'Granizo',
    occurrenceDate: sanitizeString(r.occurrenceDate, 20) || preset.occurrenceDate || getDefaultDay10Ymd(),
    occurrenceTime: sanitizeString(r.occurrenceTime, 10),
    boletoStatus: sanitizeBoletoStatus(r.boletoStatus),
    insurerClaimNumber: sanitizeString(r.insurerClaimNumber, 120),
    notes: sanitizeString(r.notes, 1000),
    createdClaimId: sanitizeString(r.createdClaimId, 120) || undefined,
    createdProtocol: sanitizeString(r.createdProtocol, 80) || undefined,
    createdAt: sanitizeString(r.createdAt, 60) || undefined,
    updatedBy: sanitizeString(r.updatedBy, 100) || undefined,
    updatedAt: sanitizeString(r.updatedAt, 60) || undefined,
  };
}

export function attachCrisisRealtimeHub(
  app: Express,
  httpServer: HttpServer,
  callbacks: CrisisHubCallbacks
) {
  let store: PersistedCrisisStore = (() => {
    const fallbackPreset = buildDefaultPreset();
    try {
      if (fs.existsSync(CRISIS_STORE_PATH)) {
        const raw = fs.readFileSync(CRISIS_STORE_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<PersistedCrisisStore>;
        const preset: ServerCrisisPreset = {
          occurrenceType: sanitizeString(parsed.preset?.occurrenceType, 120) || fallbackPreset.occurrenceType,
          policyType: sanitizeString(parsed.preset?.policyType, 80) || fallbackPreset.policyType,
          occurrenceDate: sanitizeString(parsed.preset?.occurrenceDate, 20) || fallbackPreset.occurrenceDate,
          occurrenceTime: sanitizeString(parsed.preset?.occurrenceTime, 10) || fallbackPreset.occurrenceTime,
          noticeDate: sanitizeString(parsed.preset?.noticeDate, 20) || fallbackPreset.noticeDate,
        };
        const rows = Array.isArray(parsed.rows)
          ? parsed.rows
              .map((r) => sanitizeRow(r, preset))
              .filter((r): r is ServerCrisisRow => Boolean(r))
          : [];
        if (rows.length > 0) {
          return {
            preset,
            rows,
            version: typeof parsed.version === 'number' ? parsed.version : 1,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fallback to fresh spreadsheet
    }
    return {
      preset: fallbackPreset,
      rows: Array.from({ length: INITIAL_ROW_COUNT }, () => createBlankRow(fallbackPreset)),
      version: 1,
      updatedAt: new Date().toISOString(),
    };
  })();

  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  const schedulePersist = () => {
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      void fs.promises
        .writeFile(CRISIS_STORE_PATH, JSON.stringify(store), 'utf-8')
        .catch(() => {});
    }, 250);
  };

  const ensureTrailingBlankRows = (): ServerCrisisRow[] => {
    let trailingBlank = 0;
    for (let i = store.rows.length - 1; i >= 0; i -= 1) {
      if (isRowBlank(store.rows[i])) {
        trailingBlank += 1;
      } else {
        break;
      }
    }

    const neededForMinTotal = Math.max(0, INITIAL_ROW_COUNT - store.rows.length);
    const neededForTrailing = Math.max(0, MIN_TRAILING_BLANK_ROWS - trailingBlank);
    const toAdd = Math.max(neededForMinTotal, neededForTrailing);

    if (toAdd <= 0) return [];
    const appended = Array.from({ length: toAdd }, () => createBlankRow(store.preset));
    store.rows.push(...appended);
    return appended;
  };

  // Ensure initial sheet always has comfortable blank rows
  if (ensureTrailingBlankRows().length > 0) {
    schedulePersist();
  }

  // Connected clients (WebSocket + SSE fallback)
  let colorCursor = 0;
  const pickNextColor = (): string => {
    const color = USER_COLORS[colorCursor % USER_COLORS.length];
    colorCursor += 1;
    return color;
  };

  interface ConnectedPeer {
    clientId: string;
    user: ServerOnlineUser;
    ws?: WebSocket;
    sseRes?: Response;
  }

  const peers = new Map<string, ConnectedPeer>();

  const getOnlineUsersList = (): ServerOnlineUser[] =>
    Array.from(peers.values()).map((p) => p.user);

  const sendToPeer = (peer: ConnectedPeer, payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    if (peer.ws && peer.ws.readyState === WebSocket.OPEN) {
      peer.ws.send(serialized);
    } else if (peer.sseRes && !peer.sseRes.writableEnded) {
      peer.sseRes.write(`data: ${serialized}\n\n`);
    }
  };

  const broadcast = (payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    for (const peer of peers.values()) {
      if (peer.ws && peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(serialized);
      } else if (peer.sseRes && !peer.sseRes.writableEnded) {
        peer.sseRes.write(`data: ${serialized}\n\n`);
      }
    }
  };

  const broadcastPresence = () => {
    broadcast({
      type: 'presence:list',
      users: getOnlineUsersList(),
    });
  };

  const getActorMeta = (clientId?: string, fallbackName?: string) => {
    const peer = clientId ? peers.get(clientId) : undefined;
    return {
      actorName: peer?.user.name || sanitizeString(fallbackName, 60).trim() || 'Operador',
      actorColor: peer?.user.color || '#2563EB',
    };
  };

  const processAction = async (
    rawAction: Record<string, unknown>,
    senderClientId?: string
  ): Promise<{ ok: boolean; error?: string; extra?: Record<string, unknown> }> => {
    const type = typeof rawAction.type === 'string' ? rawAction.type : '';
    const clientId =
      senderClientId ||
      (typeof rawAction.clientId === 'string' ? rawAction.clientId.slice(0, 80) : '');
    const { actorName, actorColor } = getActorMeta(
      clientId,
      typeof rawAction.actorName === 'string' ? rawAction.actorName : undefined
    );
    const nowIso = new Date().toISOString();

    if (type === 'presence:update') {
      const peer = clientId ? peers.get(clientId) : undefined;
      const nextName = sanitizeString(rawAction.name, 60).trim();
      if (peer && nextName) {
        peer.user = { ...peer.user, name: nextName };
        broadcastPresence();
      }
      return { ok: true };
    }

    if (type === 'cell:focus') {
      const peer = clientId ? peers.get(clientId) : undefined;
      if (peer) {
        const rowId = typeof rawAction.rowId === 'string' ? rawAction.rowId.slice(0, 100) : '';
        const field = typeof rawAction.field === 'string' ? rawAction.field.slice(0, 60) : '';
        peer.user = {
          ...peer.user,
          activeCell: rowId && field ? { rowId, field } : null,
        };
        broadcastPresence();
      }
      return { ok: true };
    }

    if (type === 'preset:update') {
      const patch = (rawAction.patch ?? {}) as Record<string, unknown>;
      store.preset = {
        occurrenceType:
          typeof patch.occurrenceType === 'string'
            ? patch.occurrenceType.slice(0, 120)
            : store.preset.occurrenceType,
        policyType:
          typeof patch.policyType === 'string' && patch.policyType.trim()
            ? patch.policyType.slice(0, 80)
            : store.preset.policyType,
        occurrenceDate:
          typeof patch.occurrenceDate === 'string'
            ? patch.occurrenceDate.slice(0, 20)
            : store.preset.occurrenceDate,
        occurrenceTime:
          typeof patch.occurrenceTime === 'string'
            ? patch.occurrenceTime.slice(0, 10)
            : store.preset.occurrenceTime,
        noticeDate:
          typeof patch.noticeDate === 'string'
            ? patch.noticeDate.slice(0, 20)
            : store.preset.noticeDate,
      };
      store.version += 1;
      store.updatedAt = nowIso;
      schedulePersist();

      broadcast({
        type: 'preset:updated',
        preset: store.preset,
        actorName,
        actorColor,
        originClientId: clientId,
        version: store.version,
      });
      return { ok: true };
    }

    if (type === 'preset:apply_open') {
      store.rows = store.rows.map((row) => {
        if (row.createdClaimId) return row;
        return {
          ...row,
          occurrenceType: store.preset.occurrenceType,
          policyType: store.preset.policyType,
          occurrenceDate: store.preset.occurrenceDate,
          occurrenceTime: store.preset.occurrenceTime,
        };
      });
      store.version += 1;
      store.updatedAt = nowIso;
      schedulePersist();

      broadcast({
        type: 'rows:replaced',
        rows: store.rows,
        actorName,
        actorColor,
        originClientId: clientId,
        version: store.version,
      });
      return { ok: true };
    }

    if (type === 'row:patch') {
      const rowId = sanitizeString(rawAction.rowId, 100);
      const patch = (rawAction.patch ?? {}) as Record<string, unknown>;
      const idx = store.rows.findIndex((r) => r.id === rowId);
      if (idx === -1) {
        return { ok: false, error: 'Linha não encontrada.' };
      }

      const current = store.rows[idx];
      const changedFields: string[] = [];
      const next: ServerCrisisRow = { ...current };

      const applyStr = (key: keyof ServerCrisisRow, maxLen = 200) => {
        if (key in patch) {
          const val = sanitizeString(patch[key], maxLen);
          if ((next[key] ?? '') !== val) {
            (next as unknown as Record<string, unknown>)[key] = val;
            changedFields.push(String(key));
          }
        }
      };

      const applyOptStr = (key: keyof ServerCrisisRow, maxLen = 160) => {
        if (key in patch) {
          const rawVal = patch[key];
          const val = typeof rawVal === 'string' && rawVal.trim() ? rawVal.slice(0, maxLen) : undefined;
          if (next[key] !== val) {
            (next as unknown as Record<string, unknown>)[key] = val;
            changedFields.push(String(key));
          }
        }
      };

      applyOptStr('clientId', 120);
      applyStr('clientName', 200);
      applyOptStr('clientPhone', 60);
      applyOptStr('clientEmail', 160);
      applyOptStr('clientDocumentId', 40);
      applyStr('insurer', 160);
      applyStr('policyType', 80);
      applyOptStr('policyNumber', 100);
      applyStr('occurrenceType', 120);
      applyStr('occurrenceDate', 20);
      applyStr('occurrenceTime', 10);
      applyStr('insurerClaimNumber', 120);
      applyStr('notes', 1000);

      if ('boletoStatus' in patch) {
        const nextBoleto = sanitizeBoletoStatus(patch.boletoStatus);
        if (next.boletoStatus !== nextBoleto) {
          next.boletoStatus = nextBoleto;
          changedFields.push('boletoStatus');
        }
      }

      next.updatedBy = actorName;
      next.updatedAt = nowIso;
      store.rows[idx] = next;

      // Auto-expand unlimited rows whenever user edits near the bottom
      const appendedRows = ensureTrailingBlankRows();
      store.version += 1;
      store.updatedAt = nowIso;
      schedulePersist();

      broadcast({
        type: 'row:updated',
        row: next,
        changedFields,
        appendedRows,
        actorName,
        actorColor,
        originClientId: clientId,
        version: store.version,
      });

      return { ok: true, extra: { row: next, appendedRows } };
    }

    if (type === 'rows:append') {
      const requested = Number(rawAction.count) || 1;
      const count = Math.min(200, Math.max(1, Math.round(requested)));
      const appended = Array.from({ length: count }, () => createBlankRow(store.preset));
      store.rows.push(...appended);
      store.version += 1;
      store.updatedAt = nowIso;
      schedulePersist();

      broadcast({
        type: 'rows:appended',
        rows: appended,
        actorName,
        actorColor,
        originClientId: clientId,
        version: store.version,
      });
      return { ok: true, extra: { rows: appended } };
    }

    if (type === 'row:delete') {
      const rowId = sanitizeString(rawAction.rowId, 100);
      const exists = store.rows.some((r) => r.id === rowId);
      if (!exists) return { ok: true }; // Idempotent delete

      store.rows = store.rows.filter((r) => r.id !== rowId);
      const appendedRows = ensureTrailingBlankRows();
      store.version += 1;
      store.updatedAt = nowIso;
      schedulePersist();

      broadcast({
        type: 'row:deleted',
        rowId,
        appendedRows,
        actorName,
        actorColor,
        originClientId: clientId,
        version: store.version,
      });
      return { ok: true };
    }

    if (type === 'rows:clear_completed') {
      store.rows = store.rows.filter((r) => !r.createdClaimId);
      ensureTrailingBlankRows();
      store.version += 1;
      store.updatedAt = nowIso;
      schedulePersist();

      broadcast({
        type: 'rows:replaced',
        rows: store.rows,
        actorName,
        actorColor,
        originClientId: clientId,
        version: store.version,
      });
      return { ok: true };
    }

    if (type === 'row:commit_claim') {
      const rowId = sanitizeString(rawAction.rowId, 100);
      const incomingClaim = rawAction.claim as Record<string, unknown> | undefined;
      const rowPatch = (rawAction.rowPatch ?? {}) as Record<string, unknown>;

      const idx = store.rows.findIndex((r) => r.id === rowId);
      if (idx === -1 || !incomingClaim || typeof incomingClaim !== 'object') {
        return { ok: false, error: 'Dados de criação do card inválidos.' };
      }

      const currentRow = store.rows[idx];

      // Idempotency guard: if another operator already committed a card for this row,
      // update that existing claim ID instead of creating a duplicate card!
      const alreadyHasClaim = Boolean(currentRow.createdClaimId);
      const canonicalClaimId = alreadyHasClaim
        ? currentRow.createdClaimId!
        : sanitizeString(incomingClaim.id, 120) || `clm-${Date.now()}`;
      const canonicalProtocol = alreadyHasClaim
        ? currentRow.createdProtocol || sanitizeString(incomingClaim.protocol, 80)
        : sanitizeString(incomingClaim.protocol, 80);

      const existingServerClaim = callbacks.getServerClaimById(canonicalClaimId);
      const mergedClaimPayload: Record<string, unknown> = existingServerClaim
        ? {
            ...existingServerClaim,
            ...incomingClaim,
            id: canonicalClaimId,
            protocol: existingServerClaim.protocol || canonicalProtocol,
            createdAt: existingServerClaim.createdAt || incomingClaim.createdAt || nowIso,
          }
        : {
            ...incomingClaim,
            id: canonicalClaimId,
            protocol: canonicalProtocol,
          };

      const savedClaim = await callbacks.upsertServerClaim(mergedClaimPayload);

      const updatedRow: ServerCrisisRow = {
        ...currentRow,
        clientId: sanitizeString(rowPatch.clientId, 120) || currentRow.clientId,
        clientName: sanitizeString(rowPatch.clientName, 200) || currentRow.clientName,
        clientPhone:
          typeof rowPatch.clientPhone === 'string'
            ? rowPatch.clientPhone.slice(0, 60) || undefined
            : currentRow.clientPhone,
        clientEmail:
          typeof rowPatch.clientEmail === 'string'
            ? rowPatch.clientEmail.slice(0, 160) || undefined
            : currentRow.clientEmail,
        clientDocumentId:
          typeof rowPatch.clientDocumentId === 'string'
            ? rowPatch.clientDocumentId.slice(0, 40) || undefined
            : currentRow.clientDocumentId,
        insurer: sanitizeString(rowPatch.insurer, 160) || currentRow.insurer,
        policyType: sanitizeString(rowPatch.policyType, 80) || currentRow.policyType,
        policyNumber:
          typeof rowPatch.policyNumber === 'string'
            ? rowPatch.policyNumber.slice(0, 100) || undefined
            : currentRow.policyNumber,
        occurrenceType: sanitizeString(rowPatch.occurrenceType, 120) || currentRow.occurrenceType,
        occurrenceDate: sanitizeString(rowPatch.occurrenceDate, 20) || currentRow.occurrenceDate,
        occurrenceTime:
          typeof rowPatch.occurrenceTime === 'string'
            ? rowPatch.occurrenceTime.slice(0, 10)
            : currentRow.occurrenceTime,
        boletoStatus:
          'boletoStatus' in rowPatch
            ? sanitizeBoletoStatus(rowPatch.boletoStatus)
            : currentRow.boletoStatus,
        insurerClaimNumber:
          typeof rowPatch.insurerClaimNumber === 'string'
            ? rowPatch.insurerClaimNumber.slice(0, 120)
            : currentRow.insurerClaimNumber,
        notes:
          typeof rowPatch.notes === 'string' ? rowPatch.notes.slice(0, 1000) : currentRow.notes,
        createdClaimId: canonicalClaimId,
        createdProtocol: String(savedClaim.protocol || canonicalProtocol),
        createdAt: currentRow.createdAt || nowIso,
        updatedBy: actorName,
        updatedAt: nowIso,
      };

      store.rows[idx] = updatedRow;
      const appendedRows = ensureTrailingBlankRows();
      store.version += 1;
      store.updatedAt = nowIso;
      schedulePersist();

      broadcast({
        type: 'row:claim_committed',
        row: updatedRow,
        claim: savedClaim,
        appendedRows,
        isNew: !alreadyHasClaim,
        actorName,
        actorColor,
        originClientId: clientId,
        version: store.version,
      });

      return { ok: true, extra: { row: updatedRow, claim: savedClaim, appendedRows, isNew: !alreadyHasClaim } };
    }

    if (type === 'client:upsert') {
      const incomingClient = rawAction.client as Record<string, unknown> | undefined;
      if (!incomingClient || typeof incomingClient !== 'object') {
        return { ok: false, error: 'Dados do cliente inválidos.' };
      }
      const savedClient = callbacks.upsertServerClient
        ? await callbacks.upsertServerClient(incomingClient)
        : incomingClient;
      broadcast({
        type: 'client:upserted',
        client: savedClient,
        actorName,
        actorColor,
        originClientId: clientId,
      });
      return { ok: true, extra: { client: savedClient } };
    }

    return { ok: false, error: `Ação desconhecida: ${type}` };
  };

  const getLinkedClaimsForRows = (): Record<string, unknown>[] => {
    const out: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const r of store.rows) {
      if (!r.createdClaimId || seen.has(r.createdClaimId)) continue;
      const found = callbacks.getServerClaimById(r.createdClaimId);
      if (found) {
        seen.add(r.createdClaimId);
        out.push(found);
      }
    }
    return out;
  };

  // WebSocket Server (Primary Real-Time Transport on same HTTP port 3000)
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/crisis' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws/crisis', 'http://localhost');
    const requestedClientId = (url.searchParams.get('clientId') || '').trim().slice(0, 80);
    const requestedName = (url.searchParams.get('name') || '').trim().slice(0, 60);
    const clientId = requestedClientId || `op-${crypto.randomBytes(6).toString('hex')}`;

    const existing = peers.get(clientId);
    const user: ServerOnlineUser = {
      clientId,
      name: requestedName || existing?.user.name || `Operador ${peers.size + 1}`,
      color: existing?.user.color || pickNextColor(),
      joinedAt: new Date().toISOString(),
      activeCell: null,
    };

    const peer: ConnectedPeer = { clientId, user, ws };
    peers.set(clientId, peer);

    // Send full authoritative initial snapshot
    sendToPeer(peer, {
      type: 'init',
      clientId,
      selfUser: user,
      preset: store.preset,
      rows: store.rows,
      linkedClaims: getLinkedClaimsForRows(),
      users: getOnlineUsersList(),
      version: store.version,
      serverTime: new Date().toISOString(),
    });

    broadcastPresence();

    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString()) as Record<string, unknown>;
        if (parsed.type === 'ping') {
          sendToPeer(peer, { type: 'pong', ts: Date.now() });
          return;
        }
        void processAction(parsed, clientId);
      } catch {
        // Ignore malformed messages
      }
    });

    ws.on('close', () => {
      const current = peers.get(clientId);
      if (current && current.ws === ws) {
        peers.delete(clientId);
        broadcastPresence();
      }
    });

    ws.on('error', () => {
      const current = peers.get(clientId);
      if (current && current.ws === ws) {
        peers.delete(clientId);
        broadcastPresence();
      }
    });
  });

  // SSE Real-Time Fallback (if a corporate proxy blocks WebSocket upgrade)
  app.get('/api/crisis/stream', (req: Request, res: Response) => {
    const requestedClientId = String(req.query.clientId || '').trim().slice(0, 80);
    const requestedName = String(req.query.name || '').trim().slice(0, 60);
    const clientId = requestedClientId || `op-${crypto.randomBytes(6).toString('hex')}`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const existing = peers.get(clientId);
    const user: ServerOnlineUser = {
      clientId,
      name: requestedName || existing?.user.name || `Operador ${peers.size + 1}`,
      color: existing?.user.color || pickNextColor(),
      joinedAt: new Date().toISOString(),
      activeCell: null,
    };

    const peer: ConnectedPeer = { clientId, user, sseRes: res };
    peers.set(clientId, peer);

    sendToPeer(peer, {
      type: 'init',
      clientId,
      selfUser: user,
      preset: store.preset,
      rows: store.rows,
      linkedClaims: getLinkedClaimsForRows(),
      users: getOnlineUsersList(),
      version: store.version,
      serverTime: new Date().toISOString(),
    });
    broadcastPresence();

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': heartbeat\n\n');
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      const current = peers.get(clientId);
      if (current && current.sseRes === res) {
        peers.delete(clientId);
        broadcastPresence();
      }
    });
  });

  // REST Snapshot + Mutation Endpoint (for SSE clients or offline queue flush)
  app.get('/api/crisis/state', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      preset: store.preset,
      rows: store.rows,
      users: getOnlineUsersList(),
      version: store.version,
      updatedAt: store.updatedAt,
    });
  });

  app.post('/api/crisis/action', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await processAction(body);
      if (!result.ok) {
        res.status(400).json({ ok: false, error: result.error });
        return;
      }
      res.json({ ok: true, version: store.version, ...(result.extra ?? {}) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao processar atualização da planilha.';
      res.status(500).json({ ok: false, error: msg });
    }
  });

  return {
    unlinkDeletedClaims: (deletedIds: string[]) => {
      if (!deletedIds.length) return;
      const deletedSet = new Set(deletedIds);
      let changed = false;
      store.rows = store.rows.map((row) => {
        if (row.createdClaimId && deletedSet.has(row.createdClaimId)) {
          changed = true;
          return {
            ...row,
            createdClaimId: undefined,
            createdProtocol: undefined,
            createdAt: undefined,
          };
        }
        return row;
      });
      if (changed) {
        store.version += 1;
        store.updatedAt = new Date().toISOString();
        schedulePersist();
        broadcast({
          type: 'rows:replaced',
          rows: store.rows,
          actorName: 'Sistema',
          actorColor: '#64748B',
          originClientId: '',
          version: store.version,
        });
      }
    },
    broadcastClaimUpsert: (claim: Record<string, unknown>, originClientId = '') => {
      broadcast({
        type: 'claim:upserted',
        claim,
        originClientId,
      });
    },
  };
}
