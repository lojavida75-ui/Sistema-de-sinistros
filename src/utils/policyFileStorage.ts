import type { StoredPolicyDocumentRef } from '../types/claims';

export interface StoredPolicyFilePayload {
  fileId: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  savedAt: string;
  base64: string;
}

const DB_NAME = 'sinistroflow_policy_vault_v1';
const STORE_NAME = 'policy_files';
const DB_VERSION = 1;

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(',') ? (base64.split(',')[1] ?? '') : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function createPolicyFileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `polfile_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `polfile_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function openPolicyVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'fileId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erro ao abrir IndexedDB da apólice.'));
  });
}

async function putInIndexedDb(record: StoredPolicyFilePayload): Promise<void> {
  try {
    const db = await openPolicyVaultDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Erro ao salvar apólice no IndexedDB.'));
    });
    db.close();
  } catch {
    // Server vault serves as fallback when IndexedDB is unavailable
  }
}

async function getFromIndexedDb(fileId: string): Promise<StoredPolicyFilePayload | null> {
  try {
    const db = await openPolicyVaultDb();
    const record = await new Promise<StoredPolicyFilePayload | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(fileId);
      req.onsuccess = () => resolve((req.result as StoredPolicyFilePayload | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Erro ao ler apólice do IndexedDB.'));
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function saveStoredPolicyFile(params: {
  fileId?: string;
  name: string;
  mimeType?: string;
  base64: string;
}): Promise<StoredPolicyDocumentRef> {
  const cleanBase64 = params.base64.includes(',')
    ? (params.base64.split(',')[1] ?? '')
    : params.base64;
  const safeName = (params.name || 'Apolice.pdf').trim();
  const safeMime = (params.mimeType || 'application/pdf').trim();
  const fileId =
    params.fileId && /^[a-zA-Z0-9_-]{4,100}$/.test(params.fileId)
      ? params.fileId
      : createPolicyFileId();
  const savedAt = new Date().toISOString();

  let sizeBytes = 0;
  try {
    sizeBytes = Math.floor((cleanBase64.length * 3) / 4);
  } catch {
    sizeBytes = 0;
  }

  const payload: StoredPolicyFilePayload = {
    fileId,
    name: safeName,
    mimeType: safeMime,
    sizeBytes,
    savedAt,
    base64: cleanBase64,
  };

  await putInIndexedDb(payload);

  try {
    const res = await fetch('/api/policy-files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileId,
        name: safeName,
        mimeType: safeMime,
        base64: cleanBase64,
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; ref?: StoredPolicyDocumentRef };
      if (json.ok && json.ref) {
        return json.ref;
      }
    }
  } catch {
    // Keep IndexedDB copy even if server disk call fails transiently
  }

  return {
    fileId,
    name: safeName,
    mimeType: safeMime,
    sizeBytes,
    savedAt,
  };
}

export async function loadStoredPolicyFile(
  fileId: string
): Promise<StoredPolicyFilePayload | null> {
  if (!fileId) return null;

  const localRecord = await getFromIndexedDb(fileId);
  if (localRecord && localRecord.base64) {
    return localRecord;
  }

  try {
    const res = await fetch(`/api/policy-files/${encodeURIComponent(fileId)}`);
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<StoredPolicyFilePayload> & { ok?: boolean };
    if (!json.ok || !json.base64) return null;
    const hydrated: StoredPolicyFilePayload = {
      fileId: json.fileId || fileId,
      name: json.name || 'Apolice.pdf',
      mimeType: json.mimeType || 'application/pdf',
      sizeBytes: json.sizeBytes,
      savedAt: json.savedAt || new Date().toISOString(),
      base64: json.base64,
    };
    await putInIndexedDb(hydrated);
    return hydrated;
  } catch {
    return null;
  }
}

export function triggerFileDownloadFromBase64(
  base64: string,
  fileName: string,
  mimeType = 'application/pdf'
): void {
  const bytes = base64ToUint8Array(base64);
  const arrayBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], { type: mimeType || 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'Apolice.pdf';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadStoredPolicyFile(params: {
  policyDocument?: StoredPolicyDocumentRef | null;
  inlineFile?: { name: string; mimeType: string; base64: string } | null;
  fallbackName?: string;
}): Promise<boolean> {
  if (params.inlineFile?.base64) {
    triggerFileDownloadFromBase64(
      params.inlineFile.base64,
      params.inlineFile.name || params.fallbackName || 'Apolice.pdf',
      params.inlineFile.mimeType || 'application/pdf'
    );
    return true;
  }

  const ref = params.policyDocument;
  if (!ref?.fileId) return false;

  const loaded = await loadStoredPolicyFile(ref.fileId);
  if (loaded?.base64) {
    triggerFileDownloadFromBase64(
      loaded.base64,
      loaded.name || ref.name || params.fallbackName || 'Apolice.pdf',
      loaded.mimeType || ref.mimeType || 'application/pdf'
    );
    return true;
  }

  return false;
}

export function formatPolicyAttachmentName(
  rawName?: string,
  policyNumber?: string
): string {
  const trimmed = (rawName || '').trim();
  if (trimmed) {
    const clean = trimmed.replace(/[^a-zA-Z0-9._-]/g, '_');
    return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`;
  }
  const cleanNum = (policyNumber || '').replace(/[^a-zA-Z0-9-_]/g, '');
  return cleanNum ? `Apolice_${cleanNum}.pdf` : 'Apolice.pdf';
}
