import type {
  ClaimEmailRef,
  ClaimRecord,
  EmlBodyFormat,
  EmlPatternConfig,
  InsurerRule,
  UnifiedEmailMessage,
} from '../types/claims';
import { loadEmlPatternConfig } from '../utils/storage';
import { buildClaimTabEmailFromConfig } from '../utils/emlTemplates';

export function toClaimEmailRef(msg: UnifiedEmailMessage): ClaimEmailRef {
  return {
    id: msg.id,
    provider: msg.provider,
    threadId: msg.threadId,
    internetMessageId: msg.internetMessageId,
    fromName: msg.fromName,
    fromEmail: msg.fromEmail,
    to: msg.to,
    subject: msg.subject,
    snippet: msg.snippet,
    bodyText: msg.bodyText.slice(0, 4000),
    receivedAt: msg.receivedAt,
    direction: msg.direction,
    attachments: msg.attachments,
    linkedAt: new Date().toISOString(),
  };
}

export function findLinkedClaimForEmail(
  msg: Pick<UnifiedEmailMessage, 'id' | 'provider'>,
  claims: ClaimRecord[]
): ClaimRecord | null {
  return (
    claims.find((c) =>
      (c.linkedEmails ?? []).some((e) => e.id === msg.id && e.provider === msg.provider)
    ) ?? null
  );
}

export interface SuggestedClaimMatch {
  claim: ClaimRecord;
  reason: string;
  score: number;
}

export function suggestClaimMatchesForEmail(
  msg: UnifiedEmailMessage,
  claims: ClaimRecord[]
): SuggestedClaimMatch[] {
  const haystack = `${msg.subject}\n${msg.snippet}\n${msg.bodyText}\n${msg.fromName}\n${msg.fromEmail}\n${msg.to}`.toLowerCase();
  const fromLower = msg.fromEmail.toLowerCase();
  const matches: SuggestedClaimMatch[] = [];

  for (const claim of claims) {
    let score = 0;
    const reasons: string[] = [];

    if (claim.protocol && haystack.includes(claim.protocol.toLowerCase())) {
      score += 100;
      reasons.push(`Protocolo ${claim.protocol}`);
    }

    const cleanPolicy = (claim.policyNumber || '').trim();
    if (cleanPolicy.length >= 5 && cleanPolicy.toLowerCase() !== 'a confirmar' && haystack.includes(cleanPolicy.toLowerCase())) {
      score += 80;
      reasons.push(`Apólice ${cleanPolicy}`);
    }

    if (claim.clientEmail && fromLower.includes(claim.clientEmail.toLowerCase())) {
      score += 75;
      reasons.push('E-mail do segurado');
    }

    if (claim.emailRecipient && fromLower.includes(claim.emailRecipient.toLowerCase())) {
      score += 45;
      reasons.push('Remetente da seguradora');
    }

    const nameTokens = claim.clientName
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 4);
    if (nameTokens.length >= 2 && nameTokens.every((t) => haystack.includes(t))) {
      score += 65;
      reasons.push('Nome do segurado');
    } else if (
      claim.whatsappAlias &&
      claim.whatsappAlias.trim().length >= 4 &&
      haystack.includes(claim.whatsappAlias.trim().toLowerCase())
    ) {
      score += 50;
      reasons.push(`Apelido ${claim.whatsappAlias}`);
    }

    if (claim.vehiclePlate && claim.vehiclePlate.trim().length >= 6 && haystack.includes(claim.vehiclePlate.trim().toLowerCase())) {
      score += 70;
      reasons.push(`Placa ${claim.vehiclePlate}`);
    }

    if (score > 0) {
      matches.push({ claim, reason: reasons.slice(0, 2).join(' · '), score });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, 3);
}

export function suggestInsurerFromEmail(
  msg: UnifiedEmailMessage,
  rules: InsurerRule[]
): string | undefined {
  const text = `${msg.fromEmail} ${msg.fromName} ${msg.subject}`.toLowerCase();
  const domain = msg.fromEmail.includes('@') ? msg.fromEmail.split('@')[1].toLowerCase() : '';

  for (const rule of rules) {
    const ruleDomain = rule.insurerEmail.includes('@')
      ? rule.insurerEmail.split('@')[1].toLowerCase()
      : '';
    const isBrokerageDomain =
      ruleDomain === 'santiniseguros.com.br' || ruleDomain === 'dilamarseguros.com.br';
    if (
      ruleDomain &&
      !isBrokerageDomain &&
      domain &&
      (domain === ruleDomain || domain.endsWith(`.${ruleDomain}`))
    ) {
      return rule.insurer;
    }
    const insurerWords = rule.insurer
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4 && w !== 'seguros' && w !== 'seguro');
    if (insurerWords.some((w) => text.includes(w))) {
      return rule.insurer;
    }
  }
  return undefined;
}

export type ClaimEmailTemplateKind =
  | 'sla_followup'
  | 'complementary_docs'
  | 'client_pending_docs'
  | 'custom';

export function buildClaimEmailTemplate(
  kind: ClaimEmailTemplateKind,
  claim: ClaimRecord,
  fallbackInsurerEmail?: string,
  emlConfig?: EmlPatternConfig
): { to: string; subject: string; body: string; fileName: string } {
  const resolvedConfig = emlConfig ?? loadEmlPatternConfig();
  return buildClaimTabEmailFromConfig(kind, claim, fallbackInsurerEmail, resolvedConfig);
}

export function formatEmailSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function downloadBytesAsFile(bytes: Uint8Array, fileName: string, mimeType: string): void {
  const safeBytes = new Uint8Array(bytes.byteLength);
  safeBytes.set(bytes);
  const blob = new Blob([safeBytes], { type: mimeType || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || 'anexo';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function getEmailProviderLabel(provider: 'gmail' | 'outlook' | 'imap'): string {
  if (provider === 'gmail') return 'Gmail';
  if (provider === 'outlook') return 'Outlook 365';
  return 'Outlook 2019 (IMAP/SMTP)';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function wrapBase64Lines(b64: string): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += 76) {
    lines.push(b64.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

function encodeMimeUtf8Word(text: string): string {
  const clean = text.replace(/[\r\n]+/g, ' ').trim();
  if (!clean) return '';
  return `=?utf-8?B?${bytesToBase64(new TextEncoder().encode(clean))}?=`;
}

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtmlEmailBody(plainText: string): string {
  const normalized = plainText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const htmlLines = lines.map((line) => {
    if (!line.trim()) return '<div style="height: 10px;"></div>';
    if (line.trim().startsWith('• ')) {
      const content = escapeHtmlText(line.trim().slice(2));
      const colonIdx = content.indexOf(':');
      if (colonIdx > 0 && colonIdx < 48) {
        const label = content.slice(0, colonIdx + 1);
        const value = content.slice(colonIdx + 1);
        return `<div style="margin: 2px 0;">&bull; <strong>${label}</strong>${value}</div>`;
      }
      return `<div style="margin: 2px 0;">&bull; ${content}</div>`;
    }
    return `<div style="margin: 2px 0;">${escapeHtmlText(line)}</div>`;
  });

  return [
    '<!DOCTYPE html>',
    '<html lang="pt-BR">',
    '<head><meta charset="UTF-8"></head>',
    '<body style="margin:0;padding:0;font-family:Calibri,Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.5;color:#1e293b;">',
    `<div style="font-family:Calibri,Arial,Helvetica,sans-serif;font-size:11pt;line-height:1.5;color:#1e293b;">${htmlLines.join('')}</div>`,
    '</body>',
    '</html>',
  ].join('');
}

export function buildEmlRawContent(payload: {
  to: string;
  cc?: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  markAsUnsentDraft?: boolean;
  bodyFormat?: EmlBodyFormat;
  subject: string;
  bodyText: string;
  attachments?: Array<{ name: string; mimeType: string; bytes: Uint8Array }>;
  emlConfig?: EmlPatternConfig;
}): string {
  const cfg = payload.emlConfig ?? loadEmlPatternConfig();
  const safeTo = payload.to.replace(/[\r\n]+/g, ' ').trim();
  const safeCc = (payload.cc ?? cfg.defaultCc ?? '').replace(/[\r\n]+/g, ' ').trim();
  const safeReplyTo = (payload.replyTo ?? cfg.replyTo ?? '').replace(/[\r\n]+/g, ' ').trim();
  const safeFromEmail = (payload.fromEmail ?? cfg.fromEmail ?? '').replace(/[\r\n]+/g, ' ').trim();
  const safeFromName = (payload.fromName ?? cfg.fromName ?? '').replace(/[\r\n]+/g, ' ').trim();
  const markAsUnsent = payload.markAsUnsentDraft ?? cfg.markAsUnsentDraft;
  const bodyFormat: EmlBodyFormat = payload.bodyFormat ?? cfg.bodyFormat ?? 'plain';
  const encodedSubject = encodeMimeUtf8Word(payload.subject);
  const attachments = payload.attachments ?? [];

  const normalizedBody = payload.bodyText.replace(/\r?\n/g, '\r\n');
  const plainB64 = wrapBase64Lines(bytesToBase64(new TextEncoder().encode(normalizedBody)));

  const headers: string[] = [];
  if (markAsUnsent) {
    headers.push('X-Unsent: 1');
  }
  headers.push(`Date: ${new Date().toUTCString()}`);
  if (safeFromEmail) {
    headers.push(
      safeFromName
        ? `From: ${encodeMimeUtf8Word(safeFromName)} <${safeFromEmail}>`
        : `From: <${safeFromEmail}>`
    );
  }
  headers.push(`To: ${safeTo}`);
  if (safeCc) {
    headers.push(`Cc: ${safeCc}`);
  }
  if (safeReplyTo) {
    headers.push(`Reply-To: ${safeReplyTo}`);
  }
  headers.push(`Subject: ${encodedSubject}`);
  headers.push('MIME-Version: 1.0');

  const stamp = Date.now();

  if (attachments.length === 0) {
    if (bodyFormat === 'plain') {
      return [
        ...headers,
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: base64',
        '',
        plainB64,
      ].join('\r\n');
    }

    const altBoundary = `sf_alt_${stamp}`;
    const htmlB64 = wrapBase64Lines(
      bytesToBase64(new TextEncoder().encode(buildHtmlEmailBody(normalizedBody)))
    );
    return [
      ...headers,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      '',
      `--${altBoundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      plainB64,
      `--${altBoundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      htmlB64,
      `--${altBoundary}--`,
      '',
    ].join('\r\n');
  }

  const mixedBoundary = `sf_outlook2019_${stamp}`;
  const parts: string[] = [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
    '',
  ];

  if (bodyFormat === 'plain') {
    parts.push(
      `--${mixedBoundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      plainB64
    );
  } else {
    const altBoundary = `sf_alt_${stamp}`;
    const htmlB64 = wrapBase64Lines(
      bytesToBase64(new TextEncoder().encode(buildHtmlEmailBody(normalizedBody)))
    );
    parts.push(
      `--${mixedBoundary}`,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      '',
      `--${altBoundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      plainB64,
      `--${altBoundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      htmlB64,
      `--${altBoundary}--`
    );
  }

  for (const att of attachments) {
    const cleanName = att.name.replace(/[\r\n"]/g, '_');
    parts.push(
      `--${mixedBoundary}`,
      `Content-Type: ${att.mimeType || 'application/octet-stream'}; name="${cleanName}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${cleanName}"`,
      '',
      wrapBase64Lines(bytesToBase64(att.bytes))
    );
  }
  parts.push(`--${mixedBoundary}--`, '');
  return parts.join('\r\n');
}

export function downloadOutlook2019EmlDraft(payload: {
  to: string;
  cc?: string;
  fromName?: string;
  fromEmail?: string;
  replyTo?: string;
  markAsUnsentDraft?: boolean;
  bodyFormat?: EmlBodyFormat;
  subject: string;
  bodyText: string;
  fileName?: string;
  attachments?: Array<{ name: string; mimeType: string; bytes: Uint8Array }>;
  emlConfig?: EmlPatternConfig;
}): void {
  const emlContent = buildEmlRawContent(payload);
  const bytes = new TextEncoder().encode(emlContent);
  const name =
    payload.fileName?.replace(/[^a-zA-Z0-9._-]/g, '_') ||
    `rascunho_outlook2019_${Date.now()}.eml`;
  downloadBytesAsFile(bytes, name.endsWith('.eml') ? name : `${name}.eml`, 'message/rfc822');
}
