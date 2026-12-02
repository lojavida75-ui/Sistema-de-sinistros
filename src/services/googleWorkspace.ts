import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AutoDeclarationProfile,
  ClaimRecord,
  ClientRecord,
  DriveFileRef,
  EmailAttachmentRef,
  InsurerRule,
  PdfFormTemplate,
  PolicyTypeDefinition,
  RepairShop,
  UnifiedEmailMessage,
} from '../types/claims';
import { sanitizeFolderSegment } from '../utils/storage';
import { getClaimDisplayCoverage, hasNarrowedCoverageDisplay } from '../utils/coverageDisplay';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

export const GMAIL_API_ENABLE_URL = `https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=${encodeURIComponent(
  firebaseConfig.projectId
)}`;

const GOOGLE_WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
] as const;

function createWorkspaceProvider(options?: {
  forceConsent?: boolean;
  selectAccount?: boolean;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of GOOGLE_WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  const promptParts: string[] = [];
  if (options?.selectAccount) promptParts.push('select_account');
  if (options?.forceConsent !== false) promptParts.push('consent');
  provider.setCustomParameters({
    include_granted_scopes: 'true',
    ...(promptParts.length > 0 ? { prompt: promptParts.join(' ') } : {}),
  });
  return provider;
}

let isSigningIn = false;
// Access token is cached strictly in memory (never in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;

export function initGoogleWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      if (!user) cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function signInGoogleWorkspace(options?: {
  forceConsent?: boolean;
  selectAccount?: boolean;
}): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isSigningIn = true;
    const provider = createWorkspaceProvider(options);
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Não foi possível obter o token de acesso do Google Workspace.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleWorkspace(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

async function driveFetch(url: string, token: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('Sessão do Google expirada. Reconecte sua conta Google.');
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Erro Google Drive (${res.status}): ${text.slice(0, 180)}`);
  }
  return res.json();
}

export async function findOrCreateDriveFolder(
  token: string,
  folderName: string,
  parentId?: string
): Promise<string> {
  const escaped = folderName.replace(/'/g, "\\'");
  const parentClause = parentId ? ` and '${parentId}' in parents` : ` and 'root' in parents`;
  const q = encodeURIComponent(
    `name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false${parentClause}`
  );
  const search = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    token
  );
  if (search.files && search.files.length > 0) {
    return search.files[0].id as string;
  }

  const created = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name&supportsAllDrives=true',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );
  return created.id as string;
}

export async function uploadFileToDrive(
  token: string,
  parentId: string,
  fileName: string,
  mimeType: string,
  content: Uint8Array | string,
  existingFileId?: string
): Promise<DriveFileRef> {
  const metadata = existingFileId
    ? { name: fileName }
    : { name: fileName, parents: [parentId] };

  const boundary = `sinistroflow_${Date.now()}`;
  const contentBytes =
    typeof content === 'string' ? new TextEncoder().encode(content) : content;

  const metaPart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
    metadata
  )}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`;
  const endPart = `\r\n--${boundary}--`;

  const metaBytes = new TextEncoder().encode(metaPart);
  const endBytes = new TextEncoder().encode(endPart);

  const combined = new Uint8Array(metaBytes.length + contentBytes.length + endBytes.length);
  combined.set(metaBytes, 0);
  combined.set(contentBytes, metaBytes.length);
  combined.set(endBytes, metaBytes.length + contentBytes.length);

  const endpoint = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink&supportsAllDrives=true';

  const res = await fetch(endpoint, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: combined,
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('Sessão do Google expirada. Reconecte sua conta Google.');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Falha ao salvar no Google Drive: ${errText.slice(0, 180)}`);
  }

  return (await res.json()) as DriveFileRef;
}

export async function createClaimDossierInDrive(
  token: string,
  claim: ClaimRecord,
  attachments: Array<{ name: string; mimeType: string; bytes: Uint8Array }>
): Promise<{ folderId: string; uploadedFiles: DriveFileRef[] }> {
  const rootId = await findOrCreateDriveFolder(token, 'Sinistros');
  const year = claim.occurrenceDate ? claim.occurrenceDate.slice(0, 4) : String(new Date().getFullYear());
  const yearId = await findOrCreateDriveFolder(token, year, rootId);
  const clientId = await findOrCreateDriveFolder(
    token,
    sanitizeFolderSegment(claim.clientName),
    yearId
  );
  const effectiveCov = getClaimDisplayCoverage(claim);
  const shortCov = effectiveCov.split('(')[0].trim();
  const claimFolderName = `${claim.occurrenceDate} - ${claim.policyType} - ${sanitizeFolderSegment(shortCov)}`;
  const claimFolderId = await findOrCreateDriveFolder(token, claimFolderName, clientId);

  const uploadedFiles: DriveFileRef[] = [];

  const checklistTxt = [
    `SINISTRO: ${claim.protocol}`,
    `SEGURADO: ${claim.clientName} (${claim.clientDocumentId || 'CPF/CNPJ não informado'})`,
    `SEGURADORA: ${claim.insurer} | APÓLICE: ${claim.policyNumber}`,
    `COBERTURA: ${effectiveCov}`,
    ...(hasNarrowedCoverageDisplay(claim) ? [`COBERTURA APÓLICE: ${claim.coverage}`] : []),
    `DATA OCORRÊNCIA: ${claim.occurrenceDate}`,
    '',
    'CHECKLIST DE DOCUMENTOS:',
    ...claim.checklist.map((item, idx) => `[${item.received ? 'X' : ' '}] ${idx + 1}. ${item.label}`),
  ].join('\n');

  uploadedFiles.push(
    await uploadFileToDrive(token, claimFolderId, 'checklist.txt', 'text/plain', checklistTxt)
  );

  for (const att of attachments) {
    uploadedFiles.push(
      await uploadFileToDrive(token, claimFolderId, att.name, att.mimeType, att.bytes)
    );
  }

  return { folderId: claimFolderId, uploadedFiles };
}

export interface DriveSyncBundle {
  claims: ClaimRecord[];
  rules: InsurerRule[];
  clients: ClientRecord[];
  shops: RepairShop[];
  templates: PdfFormTemplate[];
  policyTypes?: PolicyTypeDefinition[];
  autoDeclarationProfiles?: AutoDeclarationProfile[];
  updatedAt: string;
}

const DB_FILE_NAME = 'sinistroflow_estado.json';

export async function saveWorkspaceStateToDrive(
  token: string,
  bundle: DriveSyncBundle
): Promise<string> {
  const rootId = await findOrCreateDriveFolder(token, 'Sinistros');
  const sysId = await findOrCreateDriveFolder(token, '_Sistema_SinistroFlow', rootId);

  const q = encodeURIComponent(
    `name = '${DB_FILE_NAME}' and '${sysId}' in parents and trashed = false`
  );
  const search = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true`,
    token
  );
  const existingId = search.files?.[0]?.id as string | undefined;

  const saved = await uploadFileToDrive(
    token,
    sysId,
    DB_FILE_NAME,
    'application/json',
    JSON.stringify(bundle, null, 2),
    existingId
  );
  return saved.id;
}

export async function loadWorkspaceStateFromDrive(
  token: string
): Promise<DriveSyncBundle | null> {
  const rootId = await findOrCreateDriveFolder(token, 'Sinistros');
  const sysId = await findOrCreateDriveFolder(token, '_Sistema_SinistroFlow', rootId);

  const q = encodeURIComponent(
    `name = '${DB_FILE_NAME}' and '${sysId}' in parents and trashed = false`
  );
  const search = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id)&supportsAllDrives=true`,
    token
  );
  const fileId = search.files?.[0]?.id as string | undefined;
  if (!fileId) return null;

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) return null;
  return (await res.json()) as DriveSyncBundle;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64UrlEncode(str: string): string {
  const utf8Bytes = new TextEncoder().encode(str);
  return uint8ToBase64(utf8Bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecodeToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64UrlDecodeToUtf8(input: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(base64UrlDecodeToBytes(input));
  } catch {
    return '';
  }
}

function stripHtmlToPlainText(html: string): string {
  return html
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
}

function parseFromHeader(raw: string): { name: string; email: string } {
  const cleaned = (raw || '').trim();
  const angleMatch = cleaned.match(/^(.*?)\s*<([^>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].replace(/^["']|["']$/g, '').trim();
    const email = angleMatch[2].trim();
    return { name: rawName || email, email };
  }
  return { name: cleaned || 'Remetente desconhecido', email: cleaned };
}

interface GmailPart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: Array<{ name: string; value: string }>;
  body?: { attachmentId?: string; size?: number; data?: string };
  parts?: GmailPart[];
}

function extractGmailBodyAndAttachments(payload?: GmailPart): {
  plainText: string;
  htmlText: string;
  attachments: EmailAttachmentRef[];
} {
  let plainText = '';
  let htmlText = '';
  const attachments: EmailAttachmentRef[] = [];

  const walk = (part?: GmailPart) => {
    if (!part) return;
    if (part.filename && part.body?.attachmentId) {
      attachments.push({
        id: part.body.attachmentId,
        name: part.filename,
        mimeType: part.mimeType || 'application/octet-stream',
        size: part.body.size,
      });
    } else if (part.mimeType === 'text/plain' && part.body?.data && !plainText) {
      plainText = base64UrlDecodeToUtf8(part.body.data);
    } else if (part.mimeType === 'text/html' && part.body?.data && !htmlText) {
      htmlText = base64UrlDecodeToUtf8(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);
  return { plainText, htmlText, attachments };
}

export interface GmailReplyOptions {
  threadId?: string;
  inReplyTo?: string;
  references?: string;
}

export async function sendEmailViaGmail(
  token: string,
  to: string,
  subject: string,
  bodyText: string,
  attachments: Array<{ name: string; mimeType: string; bytes: Uint8Array }> = [],
  replyOptions?: GmailReplyOptions
): Promise<{ id: string; threadId?: string }> {
  const safeTo = to.replace(/[\r\n]+/g, ' ').trim();
  const safeSubject = subject.replace(/[\r\n]+/g, ' ').trim();
  const encodedSubject = `=?utf-8?B?${uint8ToBase64(new TextEncoder().encode(safeSubject))}?=`;
  const replyHeaders: string[] = [];
  if (replyOptions?.inReplyTo) {
    const cleanReplyId = replyOptions.inReplyTo.replace(/[\r\n]+/g, '').trim();
    if (cleanReplyId) {
      replyHeaders.push(`In-Reply-To: ${cleanReplyId}`);
      replyHeaders.push(`References: ${(replyOptions.references || cleanReplyId).replace(/[\r\n]+/g, ' ').trim()}`);
    }
  }

  let rawMime: string;

  if (attachments.length === 0) {
    rawMime = [
      `To: ${safeTo}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      `Subject: ${encodedSubject}`,
      ...replyHeaders,
      '',
      bodyText,
    ].join('\r\n');
  } else {
    const boundary = `sf_mail_${Date.now()}`;
    const parts: string[] = [
      `To: ${safeTo}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      `Subject: ${encodedSubject}`,
      ...replyHeaders,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      '',
      bodyText,
    ];

    for (const att of attachments) {
      const b64 = uint8ToBase64(att.bytes);
      const safeFileName = att.name.replace(/[\r\n"]/g, '_');
      parts.push(
        `--${boundary}`,
        `Content-Type: ${att.mimeType}; name="${safeFileName}"`,
        'Content-Transfer-Encoding: base64',
        `Content-Disposition: attachment; filename="${safeFileName}"`,
        '',
        b64
      );
    }
    parts.push(`--${boundary}--`);
    rawMime = parts.join('\r\n');
  }

  const payloadBody: Record<string, string> = {
    raw: base64UrlEncode(rawMime),
  };
  if (replyOptions?.threadId) {
    payloadBody.threadId = replyOptions.threadId;
  }

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payloadBody),
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('Sessão do Google expirada. Reconecte sua conta Google.');
  }
  if (res.status === 403) {
    const errText = await res.text().catch(() => '');
    const lower = errText.toLowerCase();
    if (
      lower.includes('service_disabled') ||
      lower.includes('accessnotconfigured') ||
      lower.includes('has not been used in project')
    ) {
      throw new Error(
        `A Gmail API não está ativada no projeto Google Cloud (${firebaseConfig.projectId}). Clique em "Ativar Gmail API no Google Cloud", pressione ATIVAR e aguarde 1 minuto.`
      );
    }
    if (lower.includes('mail service not enabled') || lower.includes('failedprecondition')) {
      throw new Error('Esta conta Google não possui caixa de e-mail Gmail ativa.');
    }
    throw new Error(
      'Permissão de envio do Gmail não autorizada nesta sessão. Clique em "Reautorizar Gmail" e marque todas as permissões na tela do Google.'
    );
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao enviar via Gmail (${res.status}): ${errText.slice(0, 180)}`);
  }

  return (await res.json()) as { id: string; threadId?: string };
}

export async function listGmailMessages(
  token: string,
  options?: { query?: string; maxResults?: number }
): Promise<UnifiedEmailMessage[]> {
  const maxResults = Math.min(40, Math.max(5, options?.maxResults ?? 25));
  const params = new URLSearchParams({
    maxResults: String(maxResults),
  });
  if (options?.query?.trim()) {
    params.set('q', options.query.trim());
  }

  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  if (listRes.status === 401) {
    cachedAccessToken = null;
    throw new Error('Sessão do Google expirada. Reconecte sua conta Google.');
  }
  if (listRes.status === 403) {
    const rawErr = await listRes.text().catch(() => '');
    const lower = rawErr.toLowerCase();
    if (
      lower.includes('service_disabled') ||
      lower.includes('accessnotconfigured') ||
      lower.includes('has not been used in project')
    ) {
      throw new Error(
        `A Gmail API não está ativada no projeto Google Cloud (${firebaseConfig.projectId}). Clique em "Ativar Gmail API no Google Cloud", pressione ATIVAR e aguarde 1 minuto para testar novamente.`
      );
    }
    if (lower.includes('mail service not enabled') || lower.includes('failedprecondition')) {
      throw new Error(
        'Esta conta Google não possui caixa de e-mail Gmail ativa. Entre com uma conta Google que possua Gmail.'
      );
    }
    throw new Error(
      'Permissão de leitura do Gmail não autorizada nesta sessão. Clique em "Reautorizar Gmail" e marque a opção de leitura de e-mails na tela do Google.'
    );
  }
  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Erro ao listar e-mails do Gmail (${listRes.status}): ${errText.slice(0, 160)}`);
  }

  const listData = (await listRes.json()) as {
    messages?: Array<{ id: string; threadId?: string }>;
  };
  const stubs = listData.messages ?? [];
  if (stubs.length === 0) return [];

  const detailed = await Promise.all(
    stubs.map(async (stub): Promise<UnifiedEmailMessage | null> => {
      try {
        const msgRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(stub.id)}?format=full`,
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!msgRes.ok) return null;
        const msg = (await msgRes.json()) as {
          id: string;
          threadId?: string;
          snippet?: string;
          internalDate?: string;
          labelIds?: string[];
          payload?: GmailPart;
        };

        const headers = msg.payload?.headers ?? [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

        const fromParsed = parseFromHeader(getHeader('From'));
        const toHeader = getHeader('To');
        const ccHeader = getHeader('Cc');
        const subject = getHeader('Subject') || '(Sem assunto)';
        const messageIdHeader = getHeader('Message-ID') || getHeader('Message-Id');
        const labelIds = msg.labelIds ?? [];
        const isSent = labelIds.includes('SENT') && !labelIds.includes('INBOX');
        const isUnread = labelIds.includes('UNREAD');

        const { plainText, htmlText, attachments } = extractGmailBodyAndAttachments(msg.payload);
        const bodyText =
          plainText.trim() ||
          (htmlText ? stripHtmlToPlainText(htmlText) : '') ||
          (msg.snippet ?? '');

        const receivedAt = msg.internalDate
          ? new Date(Number(msg.internalDate)).toISOString()
          : new Date().toISOString();

        return {
          id: msg.id,
          provider: 'gmail',
          threadId: msg.threadId,
          internetMessageId: messageIdHeader || undefined,
          fromName: fromParsed.name,
          fromEmail: fromParsed.email,
          to: toHeader,
          cc: ccHeader || undefined,
          subject,
          snippet: (msg.snippet || bodyText).slice(0, 220),
          bodyText,
          receivedAt,
          isRead: !isUnread,
          direction: isSent ? 'outbound' : 'inbound',
          hasAttachments: attachments.length > 0,
          attachments,
        };
      } catch {
        return null;
      }
    })
  );

  return detailed
    .filter((m): m is UnifiedEmailMessage => Boolean(m))
    .sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
}

export async function downloadGmailAttachment(
  token: string,
  messageId: string,
  attachmentId: string
): Promise<Uint8Array> {
  const res = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
      messageId
    )}/attachments/${encodeURIComponent(attachmentId)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('Sessão do Google expirada. Reconecte sua conta Google.');
  }
  if (!res.ok) {
    throw new Error(`Falha ao baixar anexo do Gmail (${res.status}).`);
  }
  const data = (await res.json()) as { data?: string };
  if (!data.data) {
    throw new Error('Anexo vazio ou indisponível no Gmail.');
  }
  return base64UrlDecodeToBytes(data.data);
}

export async function uploadAttachmentToClaimDriveFolder(
  token: string,
  claim: ClaimRecord,
  attachment: { name: string; mimeType: string; bytes: Uint8Array }
): Promise<{ folderId: string; file: DriveFileRef }> {
  let folderId = claim.driveFolderId;
  if (!folderId) {
    const rootId = await findOrCreateDriveFolder(token, 'Sinistros');
    const year = claim.occurrenceDate
      ? claim.occurrenceDate.slice(0, 4)
      : String(new Date().getFullYear());
    const yearId = await findOrCreateDriveFolder(token, year, rootId);
    const clientId = await findOrCreateDriveFolder(
      token,
      sanitizeFolderSegment(claim.clientName),
      yearId
    );
    const shortCov = getClaimDisplayCoverage(claim).split('(')[0].trim();
    const claimFolderName = `${claim.occurrenceDate} - ${claim.policyType} - ${sanitizeFolderSegment(
      shortCov
    )}`;
    folderId = await findOrCreateDriveFolder(token, claimFolderName, clientId);
  }

  const uploaded = await uploadFileToDrive(
    token,
    folderId,
    attachment.name,
    attachment.mimeType || 'application/octet-stream',
    attachment.bytes
  );
  return { folderId, file: uploaded };
}
