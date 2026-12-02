import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { fileURLToPath } from 'url';
import { registerCorporateMailRoutes } from './server/corporateMail.ts';
import { attachCrisisRealtimeHub } from './server/crisisRealtime.ts';
import {
  checkPdfPasswordRequired,
  getAvailableParserProfiles,
  isValidParserProfileId,
  parsePolicyPdfLocal,
  parsePolicyTextLocal,
  PdfInvalidPasswordError,
  PdfNoTextLayerError,
  PdfPasswordRequiredError,
  warmUpPdfParser,
  type LocalParsedDocumentResult,
} from './server/policyPdfParser.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function decryptPdfWithGhostscript(
  encryptedBuffer: Buffer,
  password: string
): Promise<Buffer> {
  const id = crypto.randomBytes(8).toString('hex');
  const tmpIn = path.join(os.tmpdir(), `sf_in_${id}.pdf`);
  const tmpOut = path.join(os.tmpdir(), `sf_out_${id}.pdf`);

  try {
    await fs.promises.writeFile(tmpIn, encryptedBuffer);
    await execFileAsync(
      'gs',
      [
        '-q',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=pdfwrite',
        `-sPDFPassword=${password}`,
        `-sOutputFile=${tmpOut}`,
        tmpIn,
      ],
      { timeout: 15000 }
    );
    const outBuffer = await fs.promises.readFile(tmpOut);
    if (!outBuffer || outBuffer.length < 100) {
      throw new Error('Falha ao gerar PDF desbloqueado.');
    }
    return outBuffer;
  } finally {
    await fs.promises.unlink(tmpIn).catch(() => {});
    await fs.promises.unlink(tmpOut).catch(() => {});
  }
}

function mergeMissingDocumentFields(
  primary: LocalParsedDocumentResult,
  fallback: LocalParsedDocumentResult
): LocalParsedDocumentResult {
  return {
    ...primary,
    nome_segurado: primary.nome_segurado || fallback.nome_segurado,
    cpf_cnpj: primary.cpf_cnpj || fallback.cpf_cnpj,
    telefone_segurado: primary.telefone_segurado || fallback.telefone_segurado || null,
    email_segurado: primary.email_segurado || fallback.email_segurado || null,
    seguradora: primary.seguradora || fallback.seguradora,
    numero_apolice: primary.numero_apolice || fallback.numero_apolice,
    numero_proposta: primary.numero_proposta || fallback.numero_proposta || null,
    vigencia_inicio: primary.vigencia_inicio || fallback.vigencia_inicio,
    vigencia_fim: primary.vigencia_fim || fallback.vigencia_fim,
    ramo: primary.ramo !== 'Outros' ? primary.ramo : fallback.ramo,
    endereco_segurado: primary.endereco_segurado.logradouro
      ? primary.endereco_segurado
      : fallback.endereco_segurado,
    local_risco: primary.local_risco.logradouro
      ? primary.local_risco
      : fallback.local_risco,
    coberturas_contratadas:
      primary.coberturas_contratadas.length > 0
        ? primary.coberturas_contratadas
        : fallback.coberturas_contratadas,
    coberturas_detalhes:
      primary.coberturas_contratadas.length > 0
        ? primary.coberturas_detalhes
        : fallback.coberturas_detalhes,
    forma_pagamento: primary.forma_pagamento || fallback.forma_pagamento,
    placa_veiculo: primary.placa_veiculo || fallback.placa_veiculo || null,
    status_pagamento:
      primary.status_pagamento !== 'nao_identificado'
        ? primary.status_pagamento
        : fallback.status_pagamento,
    data_vencimento_ou_pagamento:
      primary.data_vencimento_ou_pagamento || fallback.data_vencimento_ou_pagamento || null,
    valor_documento: primary.valor_documento || fallback.valor_documento || null,
  };
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '30mb' }));

  const EXTENSION_CACHE_PATH = path.join(
    os.tmpdir(),
    'sinistroflow_extension_active_claims.json'
  );
  const EXTENSION_EVENTS_PATH = path.join(
    os.tmpdir(),
    'sinistroflow_extension_claim_events.json'
  );
  const CLAIMS_STORE_PATH = path.join(os.tmpdir(), 'sinistroflow_claims_store.json');
  const CLIENTS_STORE_PATH = path.join(os.tmpdir(), 'sinistroflow_clients_store.json');

  const ALLOWED_CLAIM_STAGES = new Set([
    'Cliente fez pedido',
    'Comunicado a cia',
    'Cliente mandou documentos',
    'Documentos complementados',
    'Encerramento',
    'Pagamento efetivado ou encerrado',
  ]);

  interface CachedActiveClaimsPayload {
    claims: Array<Record<string, unknown>>;
    updatedAt: string;
  }

  interface ExtensionClaimEventRecord {
    id: string;
    protocol: string;
    type: 'stage_change' | 'add_note';
    stage?: string;
    note?: string;
    actor: string;
    createdAt: string;
  }

  let extensionClaimsCache: CachedActiveClaimsPayload = {
    claims: [],
    updatedAt: '',
  };

  let extensionClaimEventsQueue: ExtensionClaimEventRecord[] = [];

  try {
    if (fs.existsSync(EXTENSION_CACHE_PATH)) {
      const raw = fs.readFileSync(EXTENSION_CACHE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<CachedActiveClaimsPayload>;
      if (Array.isArray(parsed.claims)) {
        extensionClaimsCache = {
          claims: parsed.claims,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        };
      }
    }
  } catch {
    // Ignore unreadable cache file
  }

  try {
    if (fs.existsSync(EXTENSION_EVENTS_PATH)) {
      const raw = fs.readFileSync(EXTENSION_EVENTS_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as ExtensionClaimEventRecord[];
      if (Array.isArray(parsed)) {
        extensionClaimEventsQueue = parsed.slice(-200);
      }
    }
  } catch {
    // Ignore unreadable events queue
  }

  interface ServerClaimsStorePayload {
    initialized: boolean;
    claims: Array<Record<string, unknown>>;
    deletedIds: string[];
    updatedAt: string;
  }

  let claimsStore: ServerClaimsStorePayload = {
    initialized: false,
    claims: [],
    deletedIds: [],
    updatedAt: '',
  };

  try {
    if (fs.existsSync(CLAIMS_STORE_PATH)) {
      const raw = fs.readFileSync(CLAIMS_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerClaimsStorePayload>;
      if (Array.isArray(parsed.claims)) {
        claimsStore = {
          initialized: parsed.initialized !== false,
          claims: parsed.claims,
          deletedIds: Array.isArray(parsed.deletedIds)
            ? parsed.deletedIds.filter((id): id is string => typeof id === 'string')
            : [],
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        };
      }
    }
  } catch {
    // Ignore unreadable claims store
  }

  const persistClaimsStore = async () => {
    await fs.promises
      .writeFile(CLAIMS_STORE_PATH, JSON.stringify(claimsStore), 'utf-8')
      .catch(() => {});
  };

  interface ServerClientsStorePayload {
    initialized: boolean;
    clients: Array<Record<string, unknown>>;
    deletedIds: string[];
    updatedAt: string;
  }

  let clientsStore: ServerClientsStorePayload = {
    initialized: false,
    clients: [],
    deletedIds: [],
    updatedAt: '',
  };

  try {
    if (fs.existsSync(CLIENTS_STORE_PATH)) {
      const raw = fs.readFileSync(CLIENTS_STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerClientsStorePayload>;
      if (Array.isArray(parsed.clients)) {
        clientsStore = {
          initialized: parsed.initialized !== false,
          clients: parsed.clients,
          deletedIds: Array.isArray(parsed.deletedIds)
            ? parsed.deletedIds.filter((id): id is string => typeof id === 'string')
            : [],
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        };
      }
    }
  } catch {
    // Ignore unreadable clients store
  }

  const persistClientsStore = async () => {
    await fs.promises
      .writeFile(CLIENTS_STORE_PATH, JSON.stringify(clientsStore), 'utf-8')
      .catch(() => {});
  };

  const persistExtensionCache = async () => {
    await fs.promises
      .writeFile(EXTENSION_CACHE_PATH, JSON.stringify(extensionClaimsCache), 'utf-8')
      .catch(() => {});
  };

  const persistExtensionEvents = async () => {
    await fs.promises
      .writeFile(EXTENSION_EVENTS_PATH, JSON.stringify(extensionClaimEventsQueue), 'utf-8')
      .catch(() => {});
  };

  const crisisHub = attachCrisisRealtimeHub(app, httpServer, {
    getServerClaimById: (claimId: string) =>
      claimsStore.claims.find((c) => c && String(c.id) === claimId),
    upsertServerClaim: async (incomingClaim: Record<string, unknown>) => {
      const claimId = String(incomingClaim.id || '');
      const nowIso = new Date().toISOString();
      const idx = claimsStore.claims.findIndex((c) => c && String(c.id) === claimId);
      const nextClaims = [...claimsStore.claims];
      if (idx >= 0) {
        nextClaims[idx] = { ...nextClaims[idx], ...incomingClaim };
      } else {
        nextClaims.unshift(incomingClaim);
      }
      claimsStore = {
        initialized: true,
        claims: nextClaims,
        deletedIds: claimsStore.deletedIds.filter((id) => id !== claimId),
        updatedAt: nowIso,
      };
      await persistClaimsStore();
      return idx >= 0 ? nextClaims[idx] : incomingClaim;
    },
    upsertServerClient: async (incomingClient: Record<string, unknown>) => {
      const clientId = String(incomingClient.id || '').trim();
      if (!clientId) return incomingClient;
      const nowIso = new Date().toISOString();
      const idx = clientsStore.clients.findIndex((c) => c && String(c.id) === clientId);
      const nextClients = [...clientsStore.clients];
      if (idx >= 0) {
        nextClients[idx] = { ...nextClients[idx], ...incomingClient };
      } else {
        nextClients.unshift(incomingClient);
      }
      clientsStore = {
        initialized: true,
        clients: nextClients,
        deletedIds: clientsStore.deletedIds.filter((id) => id !== clientId),
        updatedAt: nowIso,
      };
      await persistClientsStore();
      return idx >= 0 ? nextClients[idx] : incomingClient;
    },
  });

  app.get('/api/state/claims', (_req: Request, res: Response) => {
    res.json(claimsStore);
  });

  app.post('/api/state/claims', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        claims?: unknown;
        deletedIds?: unknown;
        updatedAt?: unknown;
        resetDeleted?: unknown;
      };
      if (!Array.isArray(body.claims) || body.claims.length > 50000) {
        res.status(400).json({ error: 'Lista de sinistros inválida.' });
        return;
      }

      const incomingDeleted = Array.isArray(body.deletedIds)
        ? body.deletedIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [];
      const resetDeleted = body.resetDeleted === true;
      const mergedDeleted = resetDeleted
        ? Array.from(new Set(incomingDeleted))
        : Array.from(new Set([...claimsStore.deletedIds, ...incomingDeleted]));
      const deletedSet = new Set(mergedDeleted);

      const filteredClaims = (body.claims as Array<Record<string, unknown>>).filter(
        (c) => c && typeof c === 'object' && (!c.id || !deletedSet.has(String(c.id)))
      );

      claimsStore = {
        initialized: true,
        claims: filteredClaims,
        deletedIds: mergedDeleted.slice(-500),
        updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : new Date().toISOString(),
      };
      await persistClaimsStore();

      if (incomingDeleted.length > 0) {
        crisisHub.unlinkDeletedClaims(incomingDeleted);
      }

      // Immediately strip deleted claims from the Chrome Extension cache too
      if (deletedSet.size > 0 && extensionClaimsCache.claims.length > 0) {
        const nextExt = extensionClaimsCache.claims.filter(
          (c) => c && (!c.id || !deletedSet.has(String(c.id)))
        );
        if (nextExt.length !== extensionClaimsCache.claims.length) {
          extensionClaimsCache = {
            claims: nextExt,
            updatedAt: claimsStore.updatedAt,
          };
          await persistExtensionCache();
        }
      }

      res.json({
        ok: true,
        count: claimsStore.claims.length,
        deletedCount: claimsStore.deletedIds.length,
        updatedAt: claimsStore.updatedAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar sinistros.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/state/clients', (_req: Request, res: Response) => {
    res.json(clientsStore);
  });

  app.post('/api/state/clients', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        clients?: unknown;
        deletedIds?: unknown;
        updatedAt?: unknown;
        resetDeleted?: unknown;
      };
      if (!Array.isArray(body.clients) || body.clients.length > 50000) {
        res.status(400).json({ error: 'Lista de clientes inválida.' });
        return;
      }

      const incomingDeleted = Array.isArray(body.deletedIds)
        ? body.deletedIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [];
      const resetDeleted = body.resetDeleted === true;
      const mergedDeleted = resetDeleted
        ? Array.from(new Set(incomingDeleted))
        : Array.from(new Set([...clientsStore.deletedIds, ...incomingDeleted]));
      const deletedSet = new Set(mergedDeleted);

      const filteredClients = (body.clients as Array<Record<string, unknown>>).filter(
        (c) => c && typeof c === 'object' && (!c.id || !deletedSet.has(String(c.id)))
      );

      clientsStore = {
        initialized: true,
        clients: filteredClients,
        deletedIds: mergedDeleted.slice(-500),
        updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : new Date().toISOString(),
      };
      await persistClientsStore();

      res.json({
        ok: true,
        count: clientsStore.clients.length,
        deletedCount: clientsStore.deletedIds.length,
        updatedAt: clientsStore.updatedAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar clientes.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // =========================================================================
  // Backup JSON Automático & Manual (Snapshots .json em disco)
  // =========================================================================
  const BACKUP_DIR = path.resolve(os.tmpdir(), 'sinistroflow_backups');
  const BACKUP_INDEX_PATH = path.join(BACKUP_DIR, '_index.json');
  const VALID_SNAPSHOT_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;
  const ALLOWED_BACKUP_TRIGGERS = new Set([
    'manual',
    'auto-scheduled',
    'auto-change',
    'pre-import-safety',
  ]);

  interface ServerBackupMeta {
    id: string;
    fileName: string;
    createdAt: string;
    trigger: 'manual' | 'auto-scheduled' | 'auto-change' | 'pre-import-safety';
    sizeBytes: number;
    counts: {
      claims: number;
      rules: number;
      clients: number;
      shops: number;
      customTemplates: number;
    };
  }

  const ensureBackupDir = async () => {
    await fs.promises.mkdir(BACKUP_DIR, { recursive: true });
  };

  const resolveConfinedSnapshotPath = (id: string): string | null => {
    if (!VALID_SNAPSHOT_ID_RE.test(id)) return null;
    const candidate = path.resolve(BACKUP_DIR, `${id}.json`);
    if (!candidate.startsWith(BACKUP_DIR + path.sep)) return null;
    return candidate;
  };

  const readBackupIndex = async (): Promise<ServerBackupMeta[]> => {
    try {
      await ensureBackupDir();
      if (!fs.existsSync(BACKUP_INDEX_PATH)) return [];
      const raw = await fs.promises.readFile(BACKUP_INDEX_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as ServerBackupMeta[];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => {
        if (!item || typeof item.id !== 'string') return false;
        const p = resolveConfinedSnapshotPath(item.id);
        return Boolean(p && fs.existsSync(p));
      });
    } catch {
      return [];
    }
  };

  const writeBackupIndex = async (items: ServerBackupMeta[]) => {
    await ensureBackupDir();
    await fs.promises.writeFile(BACKUP_INDEX_PATH, JSON.stringify(items, null, 2), 'utf-8');
  };

  app.get('/api/backups/list', async (_req: Request, res: Response) => {
    try {
      const list = await readBackupIndex();
      list.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      res.json({ snapshots: list });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao listar backups.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/backups/snapshot', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        id?: unknown;
        fileName?: unknown;
        trigger?: unknown;
        maxKeep?: unknown;
        payload?: unknown;
      };

      const payload = body.payload as Record<string, unknown> | undefined;
      if (
        !payload ||
        typeof payload !== 'object' ||
        Array.isArray(payload) ||
        payload.format !== 'sinistroflow-backup' ||
        !payload.data ||
        typeof payload.data !== 'object'
      ) {
        res.status(400).json({ error: 'Payload de backup JSON inválido.' });
        return;
      }

      const serialized = JSON.stringify(payload, null, 2);
      const sizeBytes = Buffer.byteLength(serialized, 'utf-8');
      if (sizeBytes > 15 * 1024 * 1024) {
        res.status(413).json({ error: 'Arquivo de backup excede o limite de 15 MB.' });
        return;
      }

      const safeId =
        typeof body.id === 'string' && VALID_SNAPSHOT_ID_RE.test(body.id)
          ? body.id
          : `bkp_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      const targetPath = resolveConfinedSnapshotPath(safeId);
      if (!targetPath) {
        res.status(400).json({ error: 'Identificador de snapshot inválido.' });
        return;
      }

      const trigger =
        typeof body.trigger === 'string' && ALLOWED_BACKUP_TRIGGERS.has(body.trigger)
          ? (body.trigger as ServerBackupMeta['trigger'])
          : 'manual';

      const rawFileName =
        typeof body.fileName === 'string' ? body.fileName.replace(/[^a-zA-Z0-9._-]/g, '') : '';
      const fileName =
        rawFileName && rawFileName.endsWith('.json') ? rawFileName.slice(0, 120) : `${safeId}.json`;

      const dataObj = payload.data as Record<string, unknown>;
      const counts = {
        claims: Array.isArray(dataObj.claims) ? dataObj.claims.length : 0,
        rules: Array.isArray(dataObj.rules) ? dataObj.rules.length : 0,
        clients: Array.isArray(dataObj.clients) ? dataObj.clients.length : 0,
        shops: Array.isArray(dataObj.shops) ? dataObj.shops.length : 0,
        customTemplates: Array.isArray(dataObj.templates) ? dataObj.templates.length : 0,
      };

      const createdAt =
        typeof payload.exportedAt === 'string' && !Number.isNaN(Date.parse(payload.exportedAt))
          ? payload.exportedAt
          : new Date().toISOString();

      await ensureBackupDir();
      await fs.promises.writeFile(targetPath, serialized, 'utf-8');

      const meta: ServerBackupMeta = {
        id: safeId,
        fileName,
        createdAt,
        trigger,
        sizeBytes,
        counts,
      };

      const maxKeep = Math.min(30, Math.max(3, Number(body.maxKeep) || 15));
      const current = (await readBackupIndex()).filter((item) => item.id !== safeId);
      const next = [meta, ...current].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      );

      const pruned = next.slice(maxKeep);
      const kept = next.slice(0, maxKeep);
      for (const old of pruned) {
        const oldPath = resolveConfinedSnapshotPath(old.id);
        if (oldPath) {
          await fs.promises.unlink(oldPath).catch(() => {});
        }
      }

      await writeBackupIndex(kept);
      res.json({ ok: true, snapshot: meta });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar snapshot de backup.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/backups/download/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      const targetPath = resolveConfinedSnapshotPath(id);
      if (!targetPath || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Snapshot de backup não encontrado.' });
        return;
      }
      const list = await readBackupIndex();
      const meta = list.find((s) => s.id === id);
      const downloadName = (meta?.fileName || `${id}.json`).replace(/[^a-zA-Z0-9._-]/g, '');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      const content = await fs.promises.readFile(targetPath, 'utf-8');
      res.send(content);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar backup.';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/backups/:id', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id || '');
      const targetPath = resolveConfinedSnapshotPath(id);
      if (!targetPath) {
        res.status(400).json({ error: 'Identificador inválido.' });
        return;
      }
      await fs.promises.unlink(targetPath).catch(() => {});
      const list = (await readBackupIndex()).filter((item) => item.id !== id);
      await writeBackupIndex(list);
      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao remover snapshot.';
      res.status(500).json({ error: msg });
    }
  });

  app.use('/api/extension', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/extension/active-claims', (_req: Request, res: Response) => {
    res.json(extensionClaimsCache);
  });

  // Short-lived in-memory intake drafts (15 min TTL) for Chrome Extension -> Flow handoff
  interface IntakeDraftEntry {
    draftId: string;
    alias: string;
    phone: string;
    messages: string[];
    capturedAt: string;
    expiresAt: number;
  }
  const intakeDraftsMap = new Map<string, IntakeDraftEntry>();
  const purgeExpiredIntakeDrafts = () => {
    const now = Date.now();
    for (const [key, item] of intakeDraftsMap.entries()) {
      if (item.expiresAt <= now) intakeDraftsMap.delete(key);
    }
    while (intakeDraftsMap.size > 100) {
      const oldestKey = intakeDraftsMap.keys().next().value;
      if (!oldestKey) break;
      intakeDraftsMap.delete(oldestKey);
    }
  };

  app.post('/api/extension/intake-draft', (req: Request, res: Response) => {
    try {
      purgeExpiredIntakeDrafts();
      const body = req.body as {
        alias?: unknown;
        phone?: unknown;
        messages?: unknown;
        capturedAt?: unknown;
      };
      const alias = typeof body.alias === 'string' ? body.alias.trim().slice(0, 140) : '';
      const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : '';
      const rawMessages = Array.isArray(body.messages) ? body.messages : [];
      const messages = rawMessages
        .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
        .map((m) => m.trim().slice(0, 500))
        .slice(-25);

      const draftId = `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const entry: IntakeDraftEntry = {
        draftId,
        alias,
        phone,
        messages,
        capturedAt:
          typeof body.capturedAt === 'string' ? body.capturedAt : new Date().toISOString(),
        expiresAt: Date.now() + 15 * 60 * 1000,
      };
      intakeDraftsMap.set(draftId, entry);
      res.json({ ok: true, draftId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao registrar rascunho de comunicado.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/extension/intake-draft/:draftId', (req: Request, res: Response) => {
    purgeExpiredIntakeDrafts();
    const id = String(req.params.draftId || '').trim();
    const found = intakeDraftsMap.get(id);
    if (!found) {
      res.status(404).json({ ok: false, error: 'Rascunho expirado ou não encontrado.' });
      return;
    }
    res.json({
      ok: true,
      draft: {
        draftId: found.draftId,
        alias: found.alias,
        phone: found.phone,
        messages: found.messages,
        capturedAt: found.capturedAt,
      },
    });
  });

  app.post('/api/extension/active-claims', async (req: Request, res: Response) => {
    try {
      const { claims, updatedAt } = req.body as {
        claims?: Array<Record<string, unknown>>;
        updatedAt?: string;
      };
      if (!Array.isArray(claims) || claims.length > 500) {
        res.status(400).json({ error: 'Lista de sinistros ativos inválida.' });
        return;
      }
      const deletedSet = new Set(claimsStore.deletedIds);
      const safeClaims =
        deletedSet.size > 0
          ? claims.filter((c) => c && (!c.id || !deletedSet.has(String(c.id))))
          : claims;
      extensionClaimsCache = {
        claims: safeClaims,
        updatedAt: typeof updatedAt === 'string' ? updatedAt : new Date().toISOString(),
      };
      await persistExtensionCache();
      res.json({
        ok: true,
        count: extensionClaimsCache.claims.length,
        updatedAt: extensionClaimsCache.updatedAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao sincronizar sinistros ativos.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/extension/claim-events', (_req: Request, res: Response) => {
    res.json({ events: extensionClaimEventsQueue });
  });

  app.post('/api/extension/claim-events', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        id?: unknown;
        protocol?: unknown;
        type?: unknown;
        stage?: unknown;
        note?: unknown;
        createdAt?: unknown;
      };

      const protocol = typeof body.protocol === 'string' ? body.protocol.trim().slice(0, 60) : '';
      const type = body.type === 'stage_change' || body.type === 'add_note' ? body.type : null;

      if (!protocol || !type) {
        res.status(400).json({ error: 'Protocolo e tipo de evento são obrigatórios.' });
        return;
      }

      let validatedStage: string | undefined;
      let validatedNote: string | undefined;

      if (type === 'stage_change') {
        if (typeof body.stage !== 'string' || !ALLOWED_CLAIM_STAGES.has(body.stage)) {
          res.status(400).json({ error: 'Etapa de sinistro inválida.' });
          return;
        }
        validatedStage = body.stage;
      } else {
        const cleanNote = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
        if (!cleanNote) {
          res.status(400).json({ error: 'Texto da anotação não pode estar vazio.' });
          return;
        }
        validatedNote = cleanNote;
      }

      const eventId =
        typeof body.id === 'string' && body.id.trim().length > 0
          ? body.id.trim().slice(0, 80)
          : `ext-evt-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

      const createdAt =
        typeof body.createdAt === 'string' && !Number.isNaN(Date.parse(body.createdAt))
          ? body.createdAt
          : new Date().toISOString();

      const eventRecord: ExtensionClaimEventRecord = {
        id: eventId,
        protocol,
        type,
        stage: validatedStage,
        note: validatedNote,
        actor: 'WhatsApp Mini CRM',
        createdAt,
      };

      if (!extensionClaimEventsQueue.some((e) => e.id === eventRecord.id)) {
        extensionClaimEventsQueue.push(eventRecord);
        if (extensionClaimEventsQueue.length > 200) {
          extensionClaimEventsQueue = extensionClaimEventsQueue.slice(-200);
        }
        await persistExtensionEvents();
      }

      // Optimistically reflect update in cached active claims so extension stays consistent even if panel is closed
      let cacheMutated = false;
      const nextClaims: Array<Record<string, unknown>> = [];
      for (const item of extensionClaimsCache.claims) {
        if (String(item.protocol || '').toLowerCase() === protocol.toLowerCase()) {
          cacheMutated = true;
          if (type === 'stage_change' && validatedStage) {
            if (validatedStage === 'Pagamento efetivado ou encerrado') {
              continue;
            }
            nextClaims.push({
              ...item,
              stage: validatedStage,
              updatedAt: createdAt,
            });
          } else if (type === 'add_note' && validatedNote) {
            const existingNotes = Array.isArray(item.recentNotes) ? item.recentNotes : [];
            nextClaims.push({
              ...item,
              recentNotes: [
                { timestamp: createdAt, text: validatedNote, actor: 'WhatsApp Mini CRM' },
                ...existingNotes,
              ].slice(0, 6),
              updatedAt: createdAt,
            });
          } else {
            nextClaims.push(item);
          }
        } else {
          nextClaims.push(item);
        }
      }

      if (cacheMutated) {
        extensionClaimsCache = {
          claims: nextClaims,
          updatedAt: createdAt,
        };
        await persistExtensionCache();
      }

      res.json({ ok: true, event: eventRecord });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao registrar evento da extensão.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/extension/claim-events/ack', async (req: Request, res: Response) => {
    try {
      const { ids } = req.body as { ids?: unknown };
      if (!Array.isArray(ids)) {
        res.status(400).json({ error: 'Lista de IDs inválida.' });
        return;
      }
      const idSet = new Set(ids.filter((id): id is string => typeof id === 'string'));
      extensionClaimEventsQueue = extensionClaimEventsQueue.filter((e) => !idSet.has(e.id));
      await persistExtensionEvents();
      res.json({ ok: true, remaining: extensionClaimEventsQueue.length });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao confirmar eventos da extensão.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/parser-profiles', (_req: Request, res: Response) => {
    res.json({ profiles: getAvailableParserProfiles() });
  });

  app.post('/api/check-pdf-encryption', async (req: Request, res: Response) => {
    try {
      const { fileBase64 } = req.body as { fileBase64?: unknown };
      if (typeof fileBase64 !== 'string' || !fileBase64.trim()) {
        res.status(400).json({ error: 'Arquivo não enviado.' });
        return;
      }
      const buf = Buffer.from(fileBase64, 'base64');
      if (buf.length > 25 * 1024 * 1024) {
        res.status(413).json({ error: 'Arquivo PDF excede o limite máximo de 25 MB.' });
        return;
      }
      const encrypted = await checkPdfPasswordRequired(buf);
      res.json({ encrypted });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao verificar PDF.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/unlock-pdf', async (req: Request, res: Response) => {
    try {
      const { fileBase64, password } = req.body as { fileBase64?: unknown; password?: unknown };
      if (typeof fileBase64 !== 'string' || !fileBase64.trim() || typeof password !== 'string' || !password) {
        res.status(400).json({ error: 'Arquivo e senha são obrigatórios.' });
        return;
      }
      if (password.length > 128) {
        res.status(400).json({ error: 'Senha inválida.' });
        return;
      }
      const buf = Buffer.from(fileBase64, 'base64');
      try {
        const unlocked = await decryptPdfWithGhostscript(buf, password);
        res.json({ unlockedBase64: unlocked.toString('base64') });
      } catch {
        res.status(400).json({
          error: 'Senha incorreta ou PDF não pôde ser desbloqueado. Confira a senha e tente novamente.',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao desbloquear PDF.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/parse-document', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        fileBase64?: unknown;
        mimeType?: unknown;
        rawText?: unknown;
        fileName?: unknown;
        password?: unknown;
        profileId?: unknown;
      };

      const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim() : '';
      const rawText = typeof body.rawText === 'string' ? body.rawText : '';
      const password = typeof body.password === 'string' ? body.password : undefined;
      const requestedProfile =
        typeof body.profileId === 'string' && body.profileId.trim()
          ? body.profileId.trim()
          : 'auto';

      if (!isValidParserProfileId(requestedProfile)) {
        res.status(400).json({ error: 'Perfil de leitura de apólice inválido.' });
        return;
      }
      if (password && password.length > 128) {
        res.status(400).json({ error: 'Senha de PDF excede o tamanho permitido.' });
        return;
      }

      const hasRawText = Boolean(rawText && rawText.trim());
      if (!fileBase64 && !hasRawText) {
        res.status(400).json({
          error: 'Envie um arquivo PDF em base64 ou cole o texto do documento para leitura.',
        });
        return;
      }

      // 1) Leitura local determinística de PDF (sem IA) com suporte nativo a senha em memória
      if (fileBase64 && mimeType === 'application/pdf') {
        const pdfBuffer = Buffer.from(fileBase64, 'base64');
        if (pdfBuffer.length < 32) {
          res.status(400).json({ error: 'Arquivo PDF inválido ou vazio.' });
          return;
        }
        if (pdfBuffer.length > 25 * 1024 * 1024) {
          res.status(413).json({ error: 'Arquivo PDF excede o limite máximo de 25 MB.' });
          return;
        }

        // Lê diretamente o buffer original com a senha no pdfjs (preserva 100% das fontes e texto)
        const pdfOutcome = await parsePolicyPdfLocal(pdfBuffer, {
          password,
          profileId: requestedProfile,
        });

        const finalData = hasRawText
          ? mergeMissingDocumentFields(
              pdfOutcome.data,
              parsePolicyTextLocal(rawText.trim(), { profileId: requestedProfile }).data
            )
          : pdfOutcome.data;

        res.json({
          success: true,
          data: finalData,
          meta: pdfOutcome.meta,
        });
        return;
      }

      // 2) Se foi enviado texto colado, extrai localmente pelo texto
      if (hasRawText) {
        const textOutcome = parsePolicyTextLocal(rawText.trim(), {
          profileId: requestedProfile,
        });
        res.json({
          success: true,
          data: textOutcome.data,
          meta: textOutcome.meta,
        });
        return;
      }

      // 3) Imagem/foto pura sem texto selecionável (leitura 100% sem IA)
      res.status(422).json({
        code: 'IMAGE_NOT_SUPPORTED_LOCAL',
        error:
          'Fotos e prints não possuem camada de texto selecionável para leitura local sem IA. Envie o PDF digital original da seguradora ou cole o texto da apólice no campo de texto.',
      });
    } catch (error) {
      if (error instanceof PdfPasswordRequiredError) {
        res.status(422).json({
          code: error.code,
          error: error.message,
        });
        return;
      }
      if (error instanceof PdfInvalidPasswordError) {
        res.status(400).json({
          code: error.code,
          error: error.message,
        });
        return;
      }
      if (error instanceof PdfNoTextLayerError) {
        res.status(422).json({
          code: error.code,
          error: error.message,
        });
        return;
      }
      const rawMessage =
        error instanceof Error ? error.message : 'Erro desconhecido ao processar documento.';
      // Nunca registra req.body (para jamais expor senha de PDF em log)
      console.error('Erro em /api/parse-document:', rawMessage);
      res.status(500).json({
        error: `Falha na leitura local do documento: ${rawMessage}`,
      });
    }
  });

  // =========================================================================
  // MICROSOFT GRAPH (OUTLOOK / MICROSOFT 365) OAUTH 2.0 & MAIL API ROUTES
  // =========================================================================
  interface OutlookSessionRecord {
    accessToken: string;
    refreshToken?: string;
    expiresAt: number;
    email: string;
    displayName: string;
    createdAt: number;
  }

  const outlookAuthStates = new Map<string, { createdAt: number; redirectUri: string }>();
  const outlookSessions = new Map<string, OutlookSessionRecord>();

  const getOutlookTenant = (): string => {
    const raw = (process.env.MICROSOFT_TENANT_ID || 'common').trim();
    return /^[a-zA-Z0-9._-]+$/.test(raw) ? raw : 'common';
  };

  const getOutlookRedirectUri = (req: Request): string => {
    const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return `${envUrl}/auth/outlook/callback`;
    }
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
    return `${proto}://${host}/auth/outlook/callback`;
  };

  const stripHtmlServer = (html: string): string =>
    html
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

  const extractBearerSession = (req: Request): string | null => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    return token.length >= 20 ? token : null;
  };

  const getValidOutlookToken = async (sessionId: string): Promise<{ accessToken: string; session: OutlookSessionRecord } | null> => {
    const session = outlookSessions.get(sessionId);
    if (!session) return null;

    if (Date.now() < session.expiresAt - 60_000) {
      return { accessToken: session.accessToken, session };
    }

    const clientId = (process.env.MICROSOFT_CLIENT_ID || '').trim();
    const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || '').trim();
    if (!session.refreshToken || !clientId || !clientSecret) {
      outlookSessions.delete(sessionId);
      return null;
    }

    const tenant = getOutlookTenant();
    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: session.refreshToken,
      scope: 'openid profile email offline_access User.Read Mail.Read Mail.Send',
    });

    const tokenRes = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    if (!tokenRes.ok) {
      outlookSessions.delete(sessionId);
      return null;
    }
    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };
    if (!tokenData.access_token) {
      outlookSessions.delete(sessionId);
      return null;
    }
    session.accessToken = tokenData.access_token;
    if (tokenData.refresh_token) session.refreshToken = tokenData.refresh_token;
    session.expiresAt = Date.now() + (Number(tokenData.expires_in) || 3600) * 1000;
    return { accessToken: session.accessToken, session };
  };

  app.get('/api/outlook/config', (req: Request, res: Response) => {
    const clientId = (process.env.MICROSOFT_CLIENT_ID || '').trim();
    const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || '').trim();
    res.json({
      configured: Boolean(clientId && clientSecret),
      redirectUri: getOutlookRedirectUri(req),
      tenantId: getOutlookTenant(),
    });
  });

  app.get('/api/outlook/auth/url', (req: Request, res: Response) => {
    const clientId = (process.env.MICROSOFT_CLIENT_ID || '').trim();
    const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || '').trim();
    const redirectUri = getOutlookRedirectUri(req);

    if (!clientId || !clientSecret) {
      res.status(400).json({
        error:
          'Credenciais do Outlook (MICROSOFT_CLIENT_ID e MICROSOFT_CLIENT_SECRET) ainda não configuradas no ambiente.',
        redirectUri,
      });
      return;
    }

    // Prune expired OAuth states (>10 minutes)
    const now = Date.now();
    for (const [k, v] of outlookAuthStates.entries()) {
      if (now - v.createdAt > 10 * 60 * 1000) outlookAuthStates.delete(k);
    }

    const state = crypto.randomBytes(24).toString('hex');
    outlookAuthStates.set(state, { createdAt: now, redirectUri });

    const tenant = getOutlookTenant();
    const params = new URLSearchParams({
      client_id: clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      response_mode: 'query',
      scope: 'openid profile email offline_access User.Read Mail.Read Mail.Send',
      prompt: 'select_account',
      state,
    });

    res.json({
      url: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${params.toString()}`,
      redirectUri,
    });
  });

  const handleOutlookCallback = async (req: Request, res: Response) => {
    const renderPopupPage = (payload: Record<string, unknown>, humanText: string) => {
      const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
      const safeHuman = humanText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html>
<html lang="pt-BR">
  <head><meta charset="utf-8" /><title>SinistroFlow — Outlook</title></head>
  <body style="font-family:system-ui,sans-serif;padding:24px;color:#0f172a;background:#f8fafc;">
    <p>${safeHuman}</p>
    <script>
      (function () {
        var data = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(data, '*');
          window.close();
        }
      })();
    </script>
  </body>
</html>`);
    };

    try {
      const errorParam = typeof req.query.error === 'string' ? req.query.error : '';
      const errorDesc = typeof req.query.error_description === 'string' ? req.query.error_description : '';
      if (errorParam) {
        renderPopupPage(
          { type: 'OUTLOOK_OAUTH_ERROR', error: errorDesc || errorParam },
          'A autenticação com o Outlook foi cancelada ou recusada. Você pode fechar esta janela.'
        );
        return;
      }

      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const state = typeof req.query.state === 'string' ? req.query.state : '';
      const stateEntry = state ? outlookAuthStates.get(state) : undefined;
      if (state) outlookAuthStates.delete(state);

      if (!code || !stateEntry || Date.now() - stateEntry.createdAt > 10 * 60 * 1000) {
        renderPopupPage(
          { type: 'OUTLOOK_OAUTH_ERROR', error: 'Sessão de autenticação expirada ou inválida. Tente novamente.' },
          'Sessão expirada. Feche esta janela e tente conectar novamente.'
        );
        return;
      }

      const clientId = (process.env.MICROSOFT_CLIENT_ID || '').trim();
      const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || '').trim();
      if (!clientId || !clientSecret) {
        renderPopupPage(
          { type: 'OUTLOOK_OAUTH_ERROR', error: 'Credenciais Microsoft não configuradas no servidor.' },
          'Credenciais não configuradas.'
        );
        return;
      }

      const tenant = getOutlookTenant();
      const tokenParams = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code,
        redirect_uri: stateEntry.redirectUri,
        scope: 'openid profile email offline_access User.Read Mail.Read Mail.Send',
      });

      const tokenRes = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenParams.toString(),
      });
      const tokenData = (await tokenRes.json()) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error_description?: string;
      };

      if (!tokenRes.ok || !tokenData.access_token) {
        renderPopupPage(
          {
            type: 'OUTLOOK_OAUTH_ERROR',
            error: tokenData.error_description || 'Não foi possível concluir o login na Microsoft.',
          },
          'Falha ao autenticar no Outlook. Feche esta janela e tente novamente.'
        );
        return;
      }

      const meRes = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const meData = (meRes.ok ? await meRes.json() : {}) as {
        displayName?: string;
        mail?: string;
        userPrincipalName?: string;
      };

      const email = (meData.mail || meData.userPrincipalName || 'conta@outlook.com').trim();
      const displayName = (meData.displayName || email).trim();

      const sessionToken = crypto.randomBytes(32).toString('hex');
      outlookSessions.set(sessionToken, {
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token,
        expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
        email,
        displayName,
        createdAt: Date.now(),
      });

      renderPopupPage(
        { type: 'OUTLOOK_OAUTH_SUCCESS', sessionToken, email, displayName },
        'Outlook conectado com sucesso ao SinistroFlow! Esta janela fechará automaticamente.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro interno ao concluir login Outlook.';
      renderPopupPage({ type: 'OUTLOOK_OAUTH_ERROR', error: msg }, 'Erro ao conectar Outlook.');
    }
  };

  app.get(['/auth/outlook/callback', '/auth/outlook/callback/'], handleOutlookCallback);

  app.get('/api/outlook/me', async (req: Request, res: Response) => {
    const sessionId = extractBearerSession(req);
    if (!sessionId) {
      res.status(401).json({ connected: false });
      return;
    }
    const valid = await getValidOutlookToken(sessionId);
    if (!valid) {
      res.status(401).json({ connected: false });
      return;
    }
    res.json({
      connected: true,
      email: valid.session.email,
      displayName: valid.session.displayName,
    });
  });

  app.post('/api/outlook/logout', (req: Request, res: Response) => {
    const sessionId = extractBearerSession(req);
    if (sessionId) outlookSessions.delete(sessionId);
    res.json({ ok: true });
  });

  app.get('/api/outlook/messages', async (req: Request, res: Response) => {
    try {
      const sessionId = extractBearerSession(req);
      if (!sessionId) {
        res.status(401).json({ error: 'Sessão Outlook não autenticada.' });
        return;
      }
      const valid = await getValidOutlookToken(sessionId);
      if (!valid) {
        res.status(401).json({ error: 'Sessão Outlook expirada. Reconecte sua conta Microsoft.' });
        return;
      }

      const top = Math.min(40, Math.max(5, Number(req.query.top) || 25));
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      const params = new URLSearchParams({
        $top: String(top),
        $select:
          'id,conversationId,internetMessageId,subject,bodyPreview,body,from,toRecipients,ccRecipients,receivedDateTime,isRead,hasAttachments',
      });

      const headers: Record<string, string> = {
        Authorization: `Bearer ${valid.accessToken}`,
        Prefer: 'outlook.body-content-type="text"',
      };

      if (q) {
        const safeSearch = q.replace(/"/g, '');
        params.set('$search', `"${safeSearch}"`);
        headers.ConsistencyLevel = 'eventual';
      } else {
        params.set('$orderby', 'receivedDateTime desc');
      }

      const graphRes = await fetch(`https://graph.microsoft.com/v1.0/me/messages?${params.toString()}`, {
        headers,
      });

      if (graphRes.status === 401) {
        outlookSessions.delete(sessionId);
        res.status(401).json({ error: 'Sessão Outlook expirada. Reconecte sua conta Microsoft.' });
        return;
      }
      if (!graphRes.ok) {
        const errTxt = await graphRes.text();
        res.status(graphRes.status).json({ error: `Erro Microsoft Graph: ${errTxt.slice(0, 180)}` });
        return;
      }

      const graphJson = (await graphRes.json()) as {
        value?: Array<{
          id: string;
          conversationId?: string;
          internetMessageId?: string;
          subject?: string;
          bodyPreview?: string;
          body?: { contentType?: string; content?: string };
          from?: { emailAddress?: { name?: string; address?: string } };
          toRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>;
          ccRecipients?: Array<{ emailAddress?: { name?: string; address?: string } }>;
          receivedDateTime?: string;
          isRead?: boolean;
          hasAttachments?: boolean;
        }>;
      };

      const rawItems = Array.isArray(graphJson.value) ? graphJson.value : [];
      const myEmailLower = valid.session.email.toLowerCase();

      const messages = await Promise.all(
        rawItems.map(async (item) => {
          let attachments: Array<{ id: string; name: string; mimeType: string; size?: number }> = [];
          if (item.hasAttachments) {
            try {
              const attRes = await fetch(
                `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(
                  item.id
                )}/attachments?$select=id,name,contentType,size,isInline`,
                { headers: { Authorization: `Bearer ${valid.accessToken}` } }
              );
              if (attRes.ok) {
                const attJson = (await attRes.json()) as {
                  value?: Array<{
                    id: string;
                    name?: string;
                    contentType?: string;
                    size?: number;
                    isInline?: boolean;
                  }>;
                };
                attachments = (attJson.value ?? [])
                  .filter((a) => !a.isInline && a.name)
                  .map((a) => ({
                    id: a.id,
                    name: a.name || 'anexo',
                    mimeType: a.contentType || 'application/octet-stream',
                    size: a.size,
                  }));
              }
            } catch {
              attachments = [];
            }
          }

          const fromEmail = item.from?.emailAddress?.address || '';
          const fromName = item.from?.emailAddress?.name || fromEmail || 'Remetente desconhecido';
          const toList = (item.toRecipients ?? [])
            .map((r) => r.emailAddress?.address || r.emailAddress?.name || '')
            .filter(Boolean)
            .join(', ');
          const ccList = (item.ccRecipients ?? [])
            .map((r) => r.emailAddress?.address || '')
            .filter(Boolean)
            .join(', ');

          const rawBody = item.body?.content || item.bodyPreview || '';
          const bodyText =
            item.body?.contentType?.toLowerCase() === 'html'
              ? stripHtmlServer(rawBody)
              : rawBody.trim();

          return {
            id: item.id,
            provider: 'outlook' as const,
            threadId: item.conversationId,
            internetMessageId: item.internetMessageId,
            fromName,
            fromEmail,
            to: toList,
            cc: ccList || undefined,
            subject: item.subject || '(Sem assunto)',
            snippet: (item.bodyPreview || bodyText).slice(0, 220),
            bodyText: bodyText || item.bodyPreview || '',
            receivedAt: item.receivedDateTime || new Date().toISOString(),
            isRead: Boolean(item.isRead),
            direction: fromEmail.toLowerCase() === myEmailLower ? ('outbound' as const) : ('inbound' as const),
            hasAttachments: attachments.length > 0,
            attachments,
          };
        })
      );

      messages.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
      res.json({ messages });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar mensagens do Outlook.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/outlook/messages/:messageId/attachments/:attachmentId', async (req: Request, res: Response) => {
    try {
      const sessionId = extractBearerSession(req);
      if (!sessionId) {
        res.status(401).json({ error: 'Sessão Outlook não autenticada.' });
        return;
      }
      const valid = await getValidOutlookToken(sessionId);
      if (!valid) {
        res.status(401).json({ error: 'Sessão Outlook expirada.' });
        return;
      }

      const messageId = String(req.params.messageId || '').trim();
      const attachmentId = String(req.params.attachmentId || '').trim();
      if (!messageId || !attachmentId || messageId.includes('/') || attachmentId.includes('/')) {
        res.status(400).json({ error: 'Identificadores de anexo inválidos.' });
        return;
      }

      const graphRes = await fetch(
        `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(
          messageId
        )}/attachments/${encodeURIComponent(attachmentId)}`,
        {
          headers: { Authorization: `Bearer ${valid.accessToken}` },
        }
      );

      if (!graphRes.ok) {
        res.status(graphRes.status).json({ error: 'Não foi possível baixar o anexo no Outlook.' });
        return;
      }
      const data = (await graphRes.json()) as {
        name?: string;
        contentType?: string;
        contentBytes?: string;
      };
      if (!data.contentBytes) {
        res.status(404).json({ error: 'Conteúdo binário do anexo indisponível.' });
        return;
      }

      res.json({
        name: data.name || 'anexo',
        mimeType: data.contentType || 'application/octet-stream',
        contentBytes: data.contentBytes,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar anexo do Outlook.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/outlook/send', async (req: Request, res: Response) => {
    try {
      const sessionId = extractBearerSession(req);
      if (!sessionId) {
        res.status(401).json({ error: 'Sessão Outlook não autenticada.' });
        return;
      }
      const valid = await getValidOutlookToken(sessionId);
      if (!valid) {
        res.status(401).json({ error: 'Sessão Outlook expirada. Reconecte sua conta Microsoft.' });
        return;
      }

      const body = req.body as {
        to?: unknown;
        subject?: unknown;
        bodyText?: unknown;
        replyToMessageId?: unknown;
        attachments?: Array<{ name?: string; mimeType?: string; base64?: string }>;
      };

      const toStr = typeof body.to === 'string' ? body.to.trim() : '';
      const subjectStr = typeof body.subject === 'string' ? body.subject.trim() : '';
      const textStr = typeof body.bodyText === 'string' ? body.bodyText : '';
      const replyToId =
        typeof body.replyToMessageId === 'string' ? body.replyToMessageId.trim() : '';

      if (!toStr || (!replyToId && !subjectStr)) {
        res.status(400).json({ error: 'Informe destinatário e assunto para enviar pelo Outlook.' });
        return;
      }

      const attachmentsList = Array.isArray(body.attachments)
        ? body.attachments
            .filter((a) => a && typeof a.name === 'string' && typeof a.base64 === 'string')
            .slice(0, 10)
            .map((a) => ({
              '@odata.type': '#microsoft.graph.fileAttachment',
              name: String(a.name).replace(/[\r\n"]/g, '_'),
              contentType: typeof a.mimeType === 'string' ? a.mimeType : 'application/octet-stream',
              contentBytes: String(a.base64),
            }))
        : [];

      if (replyToId && !replyToId.includes('/') && attachmentsList.length === 0) {
        const replyRes = await fetch(
          `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(replyToId)}/reply`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${valid.accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              comment: textStr,
            }),
          }
        );
        if (!replyRes.ok) {
          const errTxt = await replyRes.text();
          res.status(replyRes.status).json({ error: `Erro ao responder via Outlook: ${errTxt.slice(0, 180)}` });
          return;
        }
        res.json({ ok: true, id: `outlook-reply-${Date.now()}` });
        return;
      }

      const recipients = toStr
        .split(/[,;]+/)
        .map((addr) => addr.trim())
        .filter((addr) => addr.includes('@'))
        .map((address) => ({ emailAddress: { address } }));

      if (recipients.length === 0) {
        res.status(400).json({ error: 'Endereço de e-mail de destino inválido.' });
        return;
      }

      const sendRes = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${valid.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            subject: subjectStr || '(Sem assunto)',
            body: {
              contentType: 'Text',
              content: textStr,
            },
            toRecipients: recipients,
            ...(attachmentsList.length > 0 ? { attachments: attachmentsList } : {}),
          },
          saveToSentItems: true,
        }),
      });

      if (!sendRes.ok) {
        const errTxt = await sendRes.text();
        res.status(sendRes.status).json({ error: `Erro ao enviar pelo Outlook: ${errTxt.slice(0, 180)}` });
        return;
      }

      res.json({ ok: true, id: `outlook-sent-${Date.now()}` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar e-mail pelo Outlook.';
      res.status(500).json({ error: msg });
    }
  });

  // =========================================================================
  // Cofre de Apólices PDF (armazenamento em disco fora do localStorage)
  // =========================================================================
  const POLICY_FILES_DIR = path.resolve(os.tmpdir(), 'sinistroflow_policy_files');
  const VALID_POLICY_FILE_ID_RE = /^[a-zA-Z0-9_-]{4,100}$/;

  const ensurePolicyFilesDir = async () => {
    await fs.promises.mkdir(POLICY_FILES_DIR, { recursive: true });
  };

  const resolveConfinedPolicyPaths = (
    fileId: string
  ): { binPath: string; metaPath: string } | null => {
    if (!VALID_POLICY_FILE_ID_RE.test(fileId)) return null;
    const binPath = path.resolve(POLICY_FILES_DIR, `${fileId}.bin`);
    const metaPath = path.resolve(POLICY_FILES_DIR, `${fileId}.meta.json`);
    if (
      !binPath.startsWith(POLICY_FILES_DIR + path.sep) ||
      !metaPath.startsWith(POLICY_FILES_DIR + path.sep)
    ) {
      return null;
    }
    return { binPath, metaPath };
  };

  app.post('/api/policy-files', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        fileId?: unknown;
        name?: unknown;
        mimeType?: unknown;
        base64?: unknown;
      };
      const rawBase64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
      const cleanBase64 = rawBase64.includes(',') ? (rawBase64.split(',')[1] ?? '') : rawBase64;
      if (!cleanBase64) {
        res.status(400).json({ error: 'Conteúdo da apólice ausente.' });
        return;
      }

      const fileBuffer = Buffer.from(cleanBase64, 'base64');
      if (!fileBuffer || fileBuffer.length === 0) {
        res.status(400).json({ error: 'Arquivo da apólice inválido.' });
        return;
      }
      if (fileBuffer.length > 25 * 1024 * 1024) {
        res.status(413).json({ error: 'Arquivo da apólice excede o limite de 25 MB.' });
        return;
      }

      const safeId =
        typeof body.fileId === 'string' && VALID_POLICY_FILE_ID_RE.test(body.fileId)
          ? body.fileId
          : `polfile_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const paths = resolveConfinedPolicyPaths(safeId);
      if (!paths) {
        res.status(400).json({ error: 'Identificador de arquivo inválido.' });
        return;
      }

      const rawName = typeof body.name === 'string' ? body.name.trim() : '';
      const cleanName = (rawName || 'Apolice.pdf').replace(/[\r\n/\\]/g, '_').slice(0, 160);
      const mimeType =
        typeof body.mimeType === 'string' && body.mimeType.trim()
          ? body.mimeType.trim().slice(0, 100)
          : 'application/pdf';
      const savedAt = new Date().toISOString();

      await ensurePolicyFilesDir();
      await fs.promises.writeFile(paths.binPath, fileBuffer);
      const meta = {
        fileId: safeId,
        name: cleanName,
        mimeType,
        sizeBytes: fileBuffer.length,
        savedAt,
      };
      await fs.promises.writeFile(paths.metaPath, JSON.stringify(meta), 'utf-8');

      res.json({ ok: true, ref: meta });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar arquivo da apólice.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/policy-files/:fileId', async (req: Request, res: Response) => {
    try {
      const fileId = typeof req.params.fileId === 'string' ? req.params.fileId : '';
      const paths = resolveConfinedPolicyPaths(fileId);
      if (!paths) {
        res.status(400).json({ error: 'Identificador de arquivo inválido.' });
        return;
      }
      if (!fs.existsSync(paths.binPath)) {
        res.status(404).json({ error: 'Apólice não encontrada no servidor.' });
        return;
      }

      let meta: {
        fileId: string;
        name: string;
        mimeType: string;
        sizeBytes?: number;
        savedAt?: string;
      } = {
        fileId,
        name: 'Apolice.pdf',
        mimeType: 'application/pdf',
      };

      if (fs.existsSync(paths.metaPath)) {
        try {
          const rawMeta = await fs.promises.readFile(paths.metaPath, 'utf-8');
          const parsed = JSON.parse(rawMeta) as Partial<typeof meta>;
          meta = {
            fileId,
            name: parsed.name || 'Apolice.pdf',
            mimeType: parsed.mimeType || 'application/pdf',
            sizeBytes: parsed.sizeBytes,
            savedAt: parsed.savedAt,
          };
        } catch {
          // Keep default metadata
        }
      }

      const bin = await fs.promises.readFile(paths.binPath);
      if (req.query.download === '1') {
        const safeDownloadName = meta.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        res.setHeader('Content-Type', meta.mimeType || 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
        res.send(bin);
        return;
      }

      res.json({
        ok: true,
        ...meta,
        sizeBytes: meta.sizeBytes ?? bin.length,
        savedAt: meta.savedAt ?? new Date().toISOString(),
        base64: bin.toString('base64'),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao recuperar arquivo da apólice.';
      res.status(500).json({ error: msg });
    }
  });

  // Register Corporate / Outlook 2019 (IMAP & SMTP) routes
  registerCorporateMailRoutes(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Serve a clean WebSocket-free Vite client shim when HMR is disabled,
    // avoiding unhandled WebSocket errors from Vite 8 trying to open port 24678 behind proxies.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    if (style.parentNode) style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}

const BaseOverlay = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};
export class ErrorOverlay extends BaseOverlay {
  constructor() {
    super();
  }
}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build não encontrado.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SinistroFlow server running on http://0.0.0.0:${PORT}`);
    void warmUpPdfParser();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
