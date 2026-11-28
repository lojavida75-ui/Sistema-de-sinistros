import type { UnifiedEmailMessage } from '../types/claims';

export interface CorpMailTestResult {
  ok: boolean;
  testedAt: string;
  imap: {
    ok: boolean;
    latencyMs: number;
    messageCount?: number;
    error?: string;
  };
  smtp: {
    ok: boolean;
    latencyMs: number;
    error?: string;
  };
}

export interface CorpMailConfig {
  displayName: string;
  email: string;
  username: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  outlook2019DraftsEnabled: boolean;
  hasPassword: boolean;
  configured: boolean;
  envConfigured: boolean;
  updatedAt: string;
  lastTestResult?: CorpMailTestResult | null;
}

export interface CorpMailFormPayload {
  displayName: string;
  email: string;
  username?: string;
  password?: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  outlook2019DraftsEnabled: boolean;
}

export interface CorpMailPreset {
  id: string;
  label: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  hint: string;
}

export const CORP_MAIL_PRESETS: CorpMailPreset[] = [
  {
    id: 'locaweb',
    label: 'Locaweb',
    imapHost: 'email-ssl.com.br',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'email-ssl.com.br',
    smtpPort: 465,
    smtpSecure: true,
    hint: 'E-mail Locaweb padrão (SSL 993 / 465).',
  },
  {
    id: 'cpanel',
    label: 'HostGator / cPanel',
    imapHost: 'mail.seudominio.com.br',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'mail.seudominio.com.br',
    smtpPort: 465,
    smtpSecure: true,
    hint: 'Troque "seudominio.com.br" pelo domínio real da corretora.',
  },
  {
    id: 'kinghost',
    label: 'KingHost',
    imapHost: 'imap.kinghost.net',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtpi.kinghost.net',
    smtpPort: 465,
    smtpSecure: true,
    hint: 'Servidores oficiais KingHost com SSL.',
  },
  {
    id: 'titan',
    label: 'Titan / Hostinger',
    imapHost: 'imap.titan.email',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtp.titan.email',
    smtpPort: 465,
    smtpSecure: true,
    hint: 'Hostinger / Registro.br Titan Mail.',
  },
  {
    id: 'uolhost',
    label: 'UOL Host',
    imapHost: 'imap.uhserver.com',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtps.uhserver.com',
    smtpPort: 465,
    smtpSecure: true,
    hint: 'E-mail profissional UOL Host.',
  },
  {
    id: 'zoho',
    label: 'Zoho Mail',
    imapHost: 'imap.zoho.com',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtp.zoho.com',
    smtpPort: 465,
    smtpSecure: true,
    hint: 'Se tiver 2FA ativo no Zoho, use uma Senha de Aplicativo.',
  },
  {
    id: 'umbler',
    label: 'Umbler',
    imapHost: 'imap.umbler.com',
    imapPort: 993,
    imapSecure: true,
    smtpHost: 'smtp.umbler.com',
    smtpPort: 587,
    smtpSecure: false,
    hint: 'IMAP SSL 993 e SMTP STARTTLS 587.',
  },
];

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

export async function getCorpMailConfig(): Promise<CorpMailConfig> {
  const res = await fetch('/api/corp-mail/config');
  const data = (await res.json()) as CorpMailConfig & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Erro ao carregar configuração IMAP/SMTP.');
  return data;
}

export async function saveCorpMailConfig(payload: CorpMailFormPayload): Promise<CorpMailConfig> {
  const res = await fetch('/api/corp-mail/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as CorpMailConfig & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Erro ao salvar configuração IMAP/SMTP.');
  return data;
}

export async function clearCorpMailConfig(): Promise<CorpMailConfig> {
  const res = await fetch('/api/corp-mail/config', { method: 'DELETE' });
  const data = (await res.json()) as CorpMailConfig & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Erro ao limpar configuração IMAP/SMTP.');
  return data;
}

export async function testCorpMailConnection(
  payload?: Partial<CorpMailFormPayload>
): Promise<CorpMailTestResult> {
  const res = await fetch('/api/corp-mail/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
  const data = (await res.json()) as CorpMailTestResult & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Falha ao testar conexão IMAP/SMTP.');
  return data;
}

export async function sendCorpMailTestEmail(
  payload: Partial<CorpMailFormPayload> & { testTo?: string }
): Promise<{ ok: boolean; messageId: string; to: string }> {
  const res = await fetch('/api/corp-mail/test-send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    messageId?: string;
    to?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || 'Falha ao enviar e-mail de teste via SMTP.');
  }
  return { ok: true, messageId: data.messageId || '', to: data.to || '' };
}

export async function listCorpMailMessages(options?: {
  query?: string;
  top?: number;
}): Promise<UnifiedEmailMessage[]> {
  const params = new URLSearchParams();
  if (options?.query?.trim()) params.set('q', options.query.trim());
  if (options?.top) params.set('top', String(options.top));

  const res = await fetch(`/api/corp-mail/messages?${params.toString()}`);
  const data = (await res.json()) as { messages?: UnifiedEmailMessage[]; error?: string };
  if (!res.ok) throw new Error(data.error || 'Erro ao ler mensagens da conta corporativa (IMAP).');
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function downloadCorpMailAttachment(
  uid: string,
  attIndex: string
): Promise<Uint8Array> {
  const res = await fetch(
    `/api/corp-mail/messages/${encodeURIComponent(uid)}/attachments/${encodeURIComponent(attIndex)}`
  );
  const data = (await res.json()) as { contentBytes?: string; error?: string };
  if (!res.ok || !data.contentBytes) {
    throw new Error(data.error || 'Erro ao baixar anexo da conta IMAP.');
  }
  return base64ToUint8(data.contentBytes);
}

export async function sendEmailViaCorpMail(payload: {
  to: string;
  subject: string;
  bodyText: string;
  inReplyTo?: string;
  references?: string;
  attachments?: Array<{ name: string; mimeType: string; bytes: Uint8Array }>;
}): Promise<{ id: string }> {
  const serializedAttachments = (payload.attachments ?? []).map((att) => ({
    name: att.name,
    mimeType: att.mimeType,
    base64: uint8ToBase64(att.bytes),
  }));

  const res = await fetch('/api/corp-mail/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: payload.to,
      subject: payload.subject,
      bodyText: payload.bodyText,
      inReplyTo: payload.inReplyTo,
      references: payload.references,
      attachments: serializedAttachments,
    }),
  });
  const data = (await res.json()) as { id?: string; error?: string };
  if (!res.ok) throw new Error(data.error || 'Erro ao enviar e-mail via SMTP.');
  return { id: data.id || `smtp-${Date.now()}` };
}
