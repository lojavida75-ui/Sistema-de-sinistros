import type { UnifiedEmailMessage } from '../types/claims';

export interface OutlookConfigInfo {
  configured: boolean;
  redirectUri: string;
  tenantId: string;
}

export interface OutlookUserSession {
  sessionToken: string;
  email: string;
  displayName: string;
}

// Keep Outlook session strictly in memory (never in localStorage/sessionStorage)
let cachedOutlookSession: OutlookUserSession | null = null;

export function getOutlookSession(): OutlookUserSession | null {
  return cachedOutlookSession;
}

export function clearOutlookSessionMemory(): void {
  cachedOutlookSession = null;
}

export async function getOutlookConfig(): Promise<OutlookConfigInfo> {
  const res = await fetch('/api/outlook/config');
  if (!res.ok) {
    throw new Error('Não foi possível consultar a configuração do Outlook.');
  }
  return (await res.json()) as OutlookConfigInfo;
}

export async function connectOutlookPopup(): Promise<OutlookUserSession> {
  const res = await fetch('/api/outlook/auth/url');
  const data = (await res.json()) as { url?: string; error?: string; redirectUri?: string };
  if (!res.ok || !data.url) {
    throw new Error(
      data.error ||
        'Outlook não configurado no servidor. Preencha MICROSOFT_CLIENT_ID e MICROSOFT_CLIENT_SECRET.'
    );
  }

  return await new Promise<OutlookUserSession>((resolve, reject) => {
    const popup = window.open(
      data.url,
      'sinistroflow_outlook_oauth',
      'width=600,height=720,scrollbars=yes,resizable=yes'
    );

    if (!popup) {
      reject(
        new Error(
          'O navegador bloqueou o popup do Outlook. Permita popups para este site e tente novamente.'
        )
      );
      return;
    }

    let settled = false;
    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      window.clearInterval(closedTimer);
    };

    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      const isAllowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');
      if (!isAllowedOrigin) return;

      const msg = event.data as {
        type?: string;
        sessionToken?: string;
        email?: string;
        displayName?: string;
        error?: string;
      };

      if (msg?.type === 'OUTLOOK_OAUTH_SUCCESS' && msg.sessionToken && msg.email) {
        settled = true;
        cleanup();
        const session: OutlookUserSession = {
          sessionToken: msg.sessionToken,
          email: msg.email,
          displayName: msg.displayName || msg.email,
        };
        cachedOutlookSession = session;
        resolve(session);
      } else if (msg?.type === 'OUTLOOK_OAUTH_ERROR') {
        settled = true;
        cleanup();
        reject(new Error(msg.error || 'Falha ao autenticar conta Outlook / Microsoft 365.'));
      }
    };

    window.addEventListener('message', handleMessage);

    const closedTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        settled = true;
        cleanup();
        reject(new Error('Autenticação do Outlook cancelada antes de concluir.'));
      }
    }, 500);
  });
}

export async function disconnectOutlook(): Promise<void> {
  const token = cachedOutlookSession?.sessionToken;
  cachedOutlookSession = null;
  if (!token) return;
  await fetch('/api/outlook/logout', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Requested-With': 'SinistroFlow',
    },
  }).catch(() => {});
}

export async function listOutlookMessages(
  sessionToken: string,
  options?: { query?: string; top?: number }
): Promise<UnifiedEmailMessage[]> {
  const params = new URLSearchParams();
  if (options?.query?.trim()) params.set('q', options.query.trim());
  if (options?.top) params.set('top', String(options.top));

  const res = await fetch(`/api/outlook/messages?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      'X-Requested-With': 'SinistroFlow',
    },
  });

  if (res.status === 401) {
    cachedOutlookSession = null;
    throw new Error('Sessão do Outlook expirada. Reconecte sua conta Microsoft.');
  }
  const data = (await res.json()) as { messages?: UnifiedEmailMessage[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro ao buscar e-mails do Outlook (${res.status}).`);
  }
  return Array.isArray(data.messages) ? data.messages : [];
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function downloadOutlookAttachment(
  sessionToken: string,
  messageId: string,
  attachmentId: string
): Promise<Uint8Array> {
  const res = await fetch(
    `/api/outlook/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(
      attachmentId
    )}`,
    {
      headers: {
        Authorization: `Bearer ${sessionToken}`,
        'X-Requested-With': 'SinistroFlow',
      },
    }
  );
  if (res.status === 401) {
    cachedOutlookSession = null;
    throw new Error('Sessão do Outlook expirada. Reconecte sua conta Microsoft.');
  }
  const data = (await res.json()) as { contentBytes?: string; error?: string };
  if (!res.ok || !data.contentBytes) {
    throw new Error(data.error || 'Falha ao baixar anexo do Outlook.');
  }
  return base64ToUint8(data.contentBytes);
}

export async function sendEmailViaOutlook(
  sessionToken: string,
  payload: {
    to: string;
    subject: string;
    bodyText: string;
    replyToMessageId?: string;
    attachments?: Array<{ name: string; mimeType: string; bytes: Uint8Array }>;
  }
): Promise<{ id: string }> {
  const serializedAttachments = (payload.attachments ?? []).map((att) => ({
    name: att.name,
    mimeType: att.mimeType,
    base64: uint8ToBase64(att.bytes),
  }));

  const res = await fetch('/api/outlook/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      'Content-Type': 'application/json',
      'X-Requested-With': 'SinistroFlow',
    },
    body: JSON.stringify({
      to: payload.to,
      subject: payload.subject,
      bodyText: payload.bodyText,
      replyToMessageId: payload.replyToMessageId,
      attachments: serializedAttachments,
    }),
  });

  if (res.status === 401) {
    cachedOutlookSession = null;
    throw new Error('Sessão do Outlook expirada. Reconecte sua conta Microsoft.');
  }
  const data = (await res.json()) as { id?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro ao enviar e-mail pelo Outlook (${res.status}).`);
  }
  return { id: data.id || `outlook-${Date.now()}` };
}
