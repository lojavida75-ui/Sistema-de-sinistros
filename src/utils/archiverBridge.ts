export type ArchiverCategory = 'Documentos' | 'Imagens' | 'Vídeos' | 'Áudios';

export interface ArchiverTypesConfig {
  documents: boolean;
  images: boolean;
  videos: boolean;
  audios: boolean;
}

export interface ArchiverConfig {
  enabled: boolean;
  destinationDir: string;
  types: ArchiverTypesConfig;
}

export interface ArchiverStats {
  totalSaved: number;
  totalBytes: number;
  savedToday: number;
  clientsCount: number;
  errorsCount: number;
  pendingCount: number;
  duplicatesSkipped: number;
  byCategory: Record<ArchiverCategory, number>;
  destinationDir: string;
  dbPath: string;
  hostVersion: string;
}

export interface ArchiverClientSummary {
  phoneKey: string;
  displayName: string;
  folderSlug: string;
  totalFiles: number;
  totalBytes: number;
  docsCount: number;
  imagesCount: number;
  videosCount: number;
  audiosCount: number;
  errorsCount: number;
  lastFileAt: string;
}

export interface ArchiverFileRecord {
  id: number;
  msgId: string;
  phoneKey: string;
  clientName: string;
  receivedAt: string;
  receivedYear: string;
  receivedDate: string;
  category: ArchiverCategory;
  originalFilename: string;
  savedFilename: string;
  savedPath: string;
  mimeType: string;
  fileSize: number;
  sha256: string;
  status: 'saved' | 'duplicate' | 'error' | 'pending';
  errorMessage: string;
  attempts: number;
  updatedAt: string;
}

export interface ArchiverLocalPendingItem {
  msgId: string;
  phone: string;
  clientName: string;
  category: ArchiverCategory;
  filename: string;
  timestampSec: number;
  errorMessage?: string;
  queuedAt: string;
}

export interface ArchiverStateResponse {
  ok: boolean;
  extensionConnected: boolean;
  extensionVersion?: string;
  extensionId?: string;
  hostConnected: boolean;
  hostError?: string;
  runtimeLabel?: string;
  pythonVersion?: string;
  destinationWritable?: boolean;
  config: ArchiverConfig;
  stats: ArchiverStats | null;
  localPending: ArchiverLocalPendingItem[];
  queueStatus?: {
    active: boolean;
    pausedByAudio: boolean;
    queuedCount: number;
    currentFilename?: string;
  };
  unauthorizedOrigin?: boolean;
  error?: string;
}

export const DEFAULT_ARCHIVER_CONFIG: ArchiverConfig = {
  enabled: true,
  destinationDir: 'D:\\ARQUIVOS_WHATSAPP',
  types: {
    documents: true,
    images: true,
    videos: true,
    audios: true,
  },
};

let bridgeReqSeq = 0;

export function sendArchiverBridgeRequest<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
  timeoutMs = 6000
): Promise<T & { ok: boolean; bridgeTimeout?: boolean; unauthorizedOrigin?: boolean; error?: string }> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve({ ok: false, bridgeTimeout: true, error: 'Ambiente sem navegador.' } as T & {
        ok: boolean;
        bridgeTimeout?: boolean;
        unauthorizedOrigin?: boolean;
        error?: string;
      });
      return;
    }

    const reqId = `sf_arc_${Date.now()}_${++bridgeReqSeq}`;
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data) return;
      const d = event.data as Record<string, unknown>;
      if (d.type !== 'SINISTROFLOW_ARCHIVER_RES' || d.reqId !== reqId) return;
      if (settled) return;
      settled = true;
      cleanup();
      const resp = (d.response as Record<string, unknown>) || { ok: false, error: 'Resposta vazia.' };
      resolve(resp as T & { ok: boolean; bridgeTimeout?: boolean; unauthorizedOrigin?: boolean; error?: string });
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        ok: false,
        bridgeTimeout: true,
        error:
          'Extensão Chrome SinistroFlow v4.0.0 não detectada nesta aba. Atualize a extensão e recarregue a página.',
      } as T & { ok: boolean; bridgeTimeout?: boolean; unauthorizedOrigin?: boolean; error?: string });
    }, timeoutMs);

    window.addEventListener('message', onMessage);
    window.postMessage(
      {
        type: 'SINISTROFLOW_ARCHIVER_REQ',
        reqId,
        action,
        payload,
      },
      window.location.origin
    );
  });
}

export function formatBytesCompact(bytes: number): string {
  const b = Number(bytes || 0);
  if (b <= 0) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatPhoneFriendly(raw: string): string {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return raw || 'Sem telefone';
}

export function formatIsoDateTimeBR(iso: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
