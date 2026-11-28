import type {
  ClaimEmailRef,
  ClaimRecord,
  InsurerRule,
  UnifiedEmailMessage,
} from '../types/claims';
import { formatDateBR } from '../utils/storage';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';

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
  fallbackInsurerEmail?: string
): { to: string; subject: string; body: string } {
  const insurerTo = claim.emailRecipient || fallbackInsurerEmail || DEFAULT_CLAIM_OPENING_EMAIL;
  const pendingDocs = claim.checklist.filter((i) => !i.received).map((i) => i.label);
  const receivedDocs = claim.checklist.filter((i) => i.received).map((i) => i.label);

  if (kind === 'sla_followup') {
    return {
      to: insurerTo,
      subject: `Cobrança de retorno / Posição de sinistro — ${claim.protocol} | ${claim.clientName}`,
      body: [
        `Prezados (${claim.insurer}),`,
        '',
        `Solicitamos atualização e posicionamento referente ao processo de sinistro abaixo:`,
        '',
        `• Protocolo Corretora: ${claim.protocol}`,
        `• Segurado: ${claim.clientName}${claim.clientDocumentId ? ` (CPF/CNPJ: ${claim.clientDocumentId})` : ''}`,
        `• Apólice: ${claim.policyNumber} (${claim.policyType} — ${claim.coverage})`,
        `• Data da Ocorrência: ${formatDateBR(claim.occurrenceDate)}`,
        `• Etapa Atual: ${claim.stage}`,
        '',
        `Aguardamos retorno com a posição atualizada, número de sinistro da companhia ou eventuais pendências.`,
        '',
        'Atenciosamente,',
        'Equipe de Sinistros — Dilamar Corretora de Seguros',
      ].join('\n'),
    };
  }

  if (kind === 'complementary_docs') {
    return {
      to: insurerTo,
      subject: `Envio de documentos complementares — ${claim.protocol} | ${claim.clientName}`,
      body: [
        `Prezados (${claim.insurer}),`,
        '',
        `Encaminhamos os documentos complementares referentes ao sinistro abaixo para análise e prosseguimento:`,
        '',
        `• Protocolo Corretora: ${claim.protocol}`,
        `• Segurado: ${claim.clientName}`,
        `• Apólice: ${claim.policyNumber} (${claim.policyType} — ${claim.coverage})`,
        receivedDocs.length > 0
          ? `• Documentos conferidos até o momento: ${receivedDocs.join(', ')}`
          : '',
        '',
        'Por gentileza, confirmar o recebimento e informar o próximo prazo de retorno.',
        '',
        'Atenciosamente,',
        'Equipe de Sinistros — Dilamar Corretora de Seguros',
      ]
        .filter((line) => line !== undefined)
        .join('\n'),
    };
  }

  if (kind === 'client_pending_docs') {
    const pendingLines =
      pendingDocs.length > 0
        ? pendingDocs.map((d) => `- ${d}`).join('\n')
        : '- Documentação complementar solicitada pela seguradora';
    return {
      to: claim.clientEmail || '',
      subject: `Documentos pendentes para andamento do sinistro ${claim.protocol}`,
      body: [
        `Olá ${claim.clientName},`,
        '',
        `Para darmos continuidade à análise do seu sinistro (${claim.insurer} — ${claim.coverage}, protocolo ${claim.protocol}), precisamos que nos envie os itens abaixo:`,
        '',
        pendingLines,
        '',
        'Você pode responder diretamente a este e-mail com os anexos ou enviar pelo nosso WhatsApp de sinistros.',
        '',
        'Atenciosamente,',
        'Equipe de Sinistros — Dilamar Corretora de Seguros',
      ].join('\n'),
    };
  }

  return {
    to: insurerTo || claim.clientEmail || '',
    subject: `Sinistro ${claim.protocol} — ${claim.clientName} (${claim.insurer})`,
    body: [
      `Prezados,`,
      '',
      `Referente ao sinistro ${claim.protocol} (${claim.clientName} — Apólice ${claim.policyNumber}):`,
      '',
      '',
      'Atenciosamente,',
      'Equipe de Sinistros — Dilamar Corretora de Seguros',
    ].join('\n'),
  };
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

export function downloadOutlook2019EmlDraft(payload: {
  to: string;
  subject: string;
  bodyText: string;
  fileName?: string;
  attachments?: Array<{ name: string; mimeType: string; bytes: Uint8Array }>;
}): void {
  const safeTo = payload.to.replace(/[\r\n]+/g, ' ').trim();
  const safeSubject = payload.subject.replace(/[\r\n]+/g, ' ').trim();
  const encodedSubject = `=?utf-8?B?${bytesToBase64(new TextEncoder().encode(safeSubject))}?=`;
  const attachments = payload.attachments ?? [];

  let emlContent = '';
  if (attachments.length === 0) {
    emlContent = [
      'X-Unsent: 1',
      `To: ${safeTo}`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64Lines(bytesToBase64(new TextEncoder().encode(payload.bodyText))),
    ].join('\r\n');
  } else {
    const boundary = `sf_outlook2019_${Date.now()}`;
    const parts: string[] = [
      'X-Unsent: 1',
      `To: ${safeTo}`,
      `Subject: ${encodedSubject}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      wrapBase64Lines(bytesToBase64(new TextEncoder().encode(payload.bodyText))),
    ];

    for (const att of attachments) {
      const cleanName = att.name.replace(/[\r\n"]/g, '_');
      parts.push(
        `--${boundary}`,
        `Content-Type: ${att.mimeType || 'application/octet-stream'}; name="${cleanName}"`,
        'Content-Transfer-Encoding: base64',
        `Content-Disposition: attachment; filename="${cleanName}"`,
        '',
        wrapBase64Lines(bytesToBase64(att.bytes))
      );
    }
    parts.push(`--${boundary}--`, '');
    emlContent = parts.join('\r\n');
  }

  const bytes = new TextEncoder().encode(emlContent);
  const name =
    payload.fileName?.replace(/[^a-zA-Z0-9._-]/g, '_') ||
    `rascunho_outlook2019_${Date.now()}.eml`;
  downloadBytesAsFile(bytes, name.endsWith('.eml') ? name : `${name}.eml`, 'message/rfc822');
}
