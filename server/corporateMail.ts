import type { Express, Request, Response } from 'express';
import dns from 'dns';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { ImapFlow } from 'imapflow';
import nodemailer from 'nodemailer';
import { simpleParser } from 'mailparser';

export interface CorpMailPublicConfig {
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

interface StoredCorpMeta {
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
  updatedAt: string;
}

const META_PATH = path.join(os.tmpdir(), 'sinistroflow_corp_mail_meta.json');
const ALLOWED_IMAP_PORTS = new Set([143, 993]);
const ALLOWED_SMTP_PORTS = new Set([25, 465, 587, 2525]);

// Password stays strictly in server memory (never written to disk, never returned to browser)
let inMemoryPassword: string = (process.env.CORP_MAIL_PASS || '').trim();
let lastTestResult: CorpMailTestResult | null = null;

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  if (normalized === '::1' || normalized === '::' || normalized === '0.0.0.0') return true;
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  if (net.isIPv6(normalized)) {
    if (
      normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  const parts = normalized.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

async function assertPublicMailHost(rawHost: string, label: string): Promise<string> {
  const host = rawHost.trim().toLowerCase();
  if (!host || host.length > 253) {
    throw new Error(`Informe um servidor ${label} válido.`);
  }
  if (
    !/^[a-z0-9.-]+$/.test(host) ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error(`Servidor ${label} inválido ou não permitido.`);
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error(`Endereço IP interno não permitido para servidor ${label}.`);
    }
    return host;
  }

  let addresses: dns.LookupAddress[];
  try {
    addresses = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new Error(`Não foi possível resolver o domínio do servidor ${label} (${host}).`);
  }
  if (!addresses || addresses.length === 0) {
    throw new Error(`Servidor ${label} (${host}) sem endereço DNS válido.`);
  }
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new Error(`O servidor ${label} (${host}) resolve para um endereço interno bloqueado.`);
    }
  }
  return host;
}

function readEnvDefaultMeta(): StoredCorpMeta {
  return {
    displayName: (process.env.CORP_MAIL_DISPLAY_NAME || 'Sinistros Corretora').trim(),
    email: (process.env.CORP_MAIL_EMAIL || '').trim(),
    username: (process.env.CORP_MAIL_USER || process.env.CORP_MAIL_EMAIL || '').trim(),
    imapHost: (process.env.CORP_IMAP_HOST || '').trim(),
    imapPort: Number(process.env.CORP_IMAP_PORT) || 993,
    imapSecure: (process.env.CORP_IMAP_SECURE || 'true').toLowerCase() !== 'false',
    smtpHost: (process.env.CORP_SMTP_HOST || '').trim(),
    smtpPort: Number(process.env.CORP_SMTP_PORT) || 465,
    smtpSecure: (process.env.CORP_SMTP_SECURE || 'true').toLowerCase() !== 'false',
    outlook2019DraftsEnabled: true,
    updatedAt: '',
  };
}

function loadMeta(): StoredCorpMeta {
  try {
    if (fs.existsSync(META_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(META_PATH, 'utf-8')) as Partial<StoredCorpMeta>;
      const envDef = readEnvDefaultMeta();
      return {
        displayName: typeof parsed.displayName === 'string' ? parsed.displayName : envDef.displayName,
        email: typeof parsed.email === 'string' ? parsed.email : envDef.email,
        username: typeof parsed.username === 'string' ? parsed.username : envDef.username,
        imapHost: typeof parsed.imapHost === 'string' ? parsed.imapHost : envDef.imapHost,
        imapPort: Number(parsed.imapPort) || envDef.imapPort,
        imapSecure: typeof parsed.imapSecure === 'boolean' ? parsed.imapSecure : envDef.imapSecure,
        smtpHost: typeof parsed.smtpHost === 'string' ? parsed.smtpHost : envDef.smtpHost,
        smtpPort: Number(parsed.smtpPort) || envDef.smtpPort,
        smtpSecure: typeof parsed.smtpSecure === 'boolean' ? parsed.smtpSecure : envDef.smtpSecure,
        outlook2019DraftsEnabled:
          typeof parsed.outlook2019DraftsEnabled === 'boolean'
            ? parsed.outlook2019DraftsEnabled
            : true,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    }
  } catch {
    // ignore corrupted file
  }
  return readEnvDefaultMeta();
}

function saveMeta(meta: StoredCorpMeta): void {
  fs.writeFileSync(META_PATH, JSON.stringify(meta, null, 2), 'utf-8');
}

function buildPublicConfig(): CorpMailPublicConfig {
  const meta = loadMeta();
  const hasPassword = Boolean(inMemoryPassword);
  const configured = Boolean(
    meta.email && meta.imapHost && meta.smtpHost && hasPassword
  );
  const envConfigured = Boolean(
    process.env.CORP_MAIL_EMAIL &&
      process.env.CORP_MAIL_PASS &&
      process.env.CORP_IMAP_HOST &&
      process.env.CORP_SMTP_HOST
  );
  return {
    ...meta,
    hasPassword,
    configured,
    envConfigured,
    lastTestResult,
  };
}

function stripHtmlPlain(html: string): string {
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

interface ResolvedCredentials {
  displayName: string;
  email: string;
  username: string;
  password: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
}

async function resolveCredentialsFromBodyOrSaved(
  body?: Record<string, unknown>
): Promise<ResolvedCredentials> {
  const saved = loadMeta();
  const displayName =
    typeof body?.displayName === 'string' && body.displayName.trim()
      ? body.displayName.trim()
      : saved.displayName || 'Sinistros Corretora';
  const email =
    typeof body?.email === 'string' && body.email.trim() ? body.email.trim() : saved.email;
  const username =
    typeof body?.username === 'string' && body.username.trim()
      ? body.username.trim()
      : saved.username || email;
  const password =
    typeof body?.password === 'string' && body.password.trim()
      ? body.password.trim()
      : inMemoryPassword;

  const rawImapHost =
    typeof body?.imapHost === 'string' && body.imapHost.trim()
      ? body.imapHost.trim()
      : saved.imapHost;
  const rawSmtpHost =
    typeof body?.smtpHost === 'string' && body.smtpHost.trim()
      ? body.smtpHost.trim()
      : saved.smtpHost;

  const imapPort = Number(body?.imapPort) || saved.imapPort || 993;
  const smtpPort = Number(body?.smtpPort) || saved.smtpPort || 465;
  const imapSecure =
    typeof body?.imapSecure === 'boolean' ? body.imapSecure : saved.imapSecure;
  const smtpSecure =
    typeof body?.smtpSecure === 'boolean' ? body.smtpSecure : saved.smtpSecure;

  if (!email || !email.includes('@')) {
    throw new Error('Informe um endereço de e-mail válido.');
  }
  if (!password) {
    throw new Error('Informe a senha da conta de e-mail.');
  }
  if (!ALLOWED_IMAP_PORTS.has(imapPort)) {
    throw new Error('Porta IMAP inválida. Use 993 (SSL/TLS) ou 143 (STARTTLS).');
  }
  if (!ALLOWED_SMTP_PORTS.has(smtpPort)) {
    throw new Error('Porta SMTP inválida. Use 465 (SSL/TLS), 587 (STARTTLS), 25 ou 2525.');
  }

  const imapHost = await assertPublicMailHost(rawImapHost, 'IMAP');
  const smtpHost = await assertPublicMailHost(rawSmtpHost, 'SMTP');

  return {
    displayName,
    email,
    username: username || email,
    password,
    imapHost,
    imapPort,
    imapSecure,
    smtpHost,
    smtpPort,
    smtpSecure,
  };
}

function createImapClient(creds: ResolvedCredentials): ImapFlow {
  return new ImapFlow({
    host: creds.imapHost,
    port: creds.imapPort,
    secure: creds.imapSecure,
    auth: {
      user: creds.username,
      pass: creds.password,
    },
    logger: false,
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
}

function createSmtpTransporter(creds: ResolvedCredentials) {
  return nodemailer.createTransport({
    host: creds.smtpHost,
    port: creds.smtpPort,
    secure: creds.smtpSecure,
    auth: {
      user: creds.username,
      pass: creds.password,
    },
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
}

export function registerCorporateMailRoutes(app: Express): void {
  app.get('/api/corp-mail/config', (_req: Request, res: Response) => {
    res.json(buildPublicConfig());
  });

  app.post('/api/corp-mail/config', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const prev = loadMeta();

      const email = typeof body.email === 'string' ? body.email.trim() : prev.email;
      const displayName =
        typeof body.displayName === 'string' && body.displayName.trim()
          ? body.displayName.trim()
          : prev.displayName || 'Sinistros Corretora';
      const username =
        typeof body.username === 'string' && body.username.trim()
          ? body.username.trim()
          : email;
      const imapHost =
        typeof body.imapHost === 'string' ? body.imapHost.trim().toLowerCase() : prev.imapHost;
      const smtpHost =
        typeof body.smtpHost === 'string' ? body.smtpHost.trim().toLowerCase() : prev.smtpHost;
      const imapPort = Number(body.imapPort) || prev.imapPort || 993;
      const smtpPort = Number(body.smtpPort) || prev.smtpPort || 465;
      const imapSecure =
        typeof body.imapSecure === 'boolean' ? body.imapSecure : prev.imapSecure;
      const smtpSecure =
        typeof body.smtpSecure === 'boolean' ? body.smtpSecure : prev.smtpSecure;
      const outlook2019DraftsEnabled =
        typeof body.outlook2019DraftsEnabled === 'boolean'
          ? body.outlook2019DraftsEnabled
          : prev.outlook2019DraftsEnabled;

      if (imapHost) {
        if (!ALLOWED_IMAP_PORTS.has(imapPort)) {
          res.status(400).json({ error: 'Porta IMAP inválida. Use 993 ou 143.' });
          return;
        }
        await assertPublicMailHost(imapHost, 'IMAP');
      }
      if (smtpHost) {
        if (!ALLOWED_SMTP_PORTS.has(smtpPort)) {
          res.status(400).json({ error: 'Porta SMTP inválida. Use 465, 587, 25 ou 2525.' });
          return;
        }
        await assertPublicMailHost(smtpHost, 'SMTP');
      }

      if (typeof body.password === 'string' && body.password.trim()) {
        inMemoryPassword = body.password.trim();
      }

      const nextMeta: StoredCorpMeta = {
        displayName,
        email,
        username,
        imapHost,
        imapPort,
        imapSecure,
        smtpHost,
        smtpPort,
        smtpSecure,
        outlook2019DraftsEnabled,
        updatedAt: new Date().toISOString(),
      };
      saveMeta(nextMeta);
      res.json(buildPublicConfig());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar configuração IMAP/SMTP.';
      res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/corp-mail/config', (_req: Request, res: Response) => {
    inMemoryPassword = '';
    lastTestResult = null;
    try {
      if (fs.existsSync(META_PATH)) fs.unlinkSync(META_PATH);
    } catch {
      // ignore
    }
    res.json(buildPublicConfig());
  });

  app.post('/api/corp-mail/test', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const creds = await resolveCredentialsFromBodyOrSaved(body);

      const imapStart = Date.now();
      let imapResult: CorpMailTestResult['imap'];
      const client = createImapClient(creds);
      try {
        await client.connect();
        const lock = await client.getMailboxLock('INBOX');
        let messageCount = 0;
        try {
          messageCount = Number(client.mailbox ? client.mailbox.exists : 0);
        } finally {
          lock.release();
        }
        await client.logout().catch(() => {});
        imapResult = {
          ok: true,
          latencyMs: Date.now() - imapStart,
          messageCount,
        };
      } catch (err) {
        try {
          client.close();
        } catch {
          // ignore
        }
        imapResult = {
          ok: false,
          latencyMs: Date.now() - imapStart,
          error:
            err instanceof Error
              ? err.message
              : 'Falha ao conectar no servidor IMAP. Verifique host, porta, SSL e senha.',
        };
      }

      const smtpStart = Date.now();
      let smtpResult: CorpMailTestResult['smtp'];
      const transporter = createSmtpTransporter(creds);
      try {
        await transporter.verify();
        smtpResult = {
          ok: true,
          latencyMs: Date.now() - smtpStart,
        };
      } catch (err) {
        smtpResult = {
          ok: false,
          latencyMs: Date.now() - smtpStart,
          error:
            err instanceof Error
              ? err.message
              : 'Falha ao autenticar no servidor SMTP. Verifique host, porta, SSL e senha.',
        };
      } finally {
        transporter.close();
      }

      const result: CorpMailTestResult = {
        ok: imapResult.ok && smtpResult.ok,
        testedAt: new Date().toISOString(),
        imap: imapResult,
        smtp: smtpResult,
      };
      lastTestResult = result;
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao testar conexão IMAP/SMTP.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/corp-mail/test-send', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const creds = await resolveCredentialsFromBodyOrSaved(body);
      const testRecipient =
        typeof body.testTo === 'string' && body.testTo.trim().includes('@')
          ? body.testTo.trim()
          : creds.email;

      const transporter = createSmtpTransporter(creds);
      try {
        const info = await transporter.sendMail({
          from: `"${creds.displayName.replace(/["\r\n]/g, '')}" <${creds.email}>`,
          to: testRecipient,
          subject: 'Teste de conexão — SinistroFlow Corretora (Outlook 2019 / IMAP & SMTP)',
          text: [
            'Olá!',
            '',
            'Este é um e-mail de teste enviado diretamente pelo SinistroFlow para confirmar que sua conta corporativa (Outlook 2019 / IMAP & SMTP) está funcionando corretamente.',
            '',
            `Conta remetente: ${creds.email}`,
            `Servidor SMTP: ${creds.smtpHost}:${creds.smtpPort}`,
            `Servidor IMAP: ${creds.imapHost}:${creds.imapPort}`,
            `Data/Hora: ${new Date().toLocaleString('pt-BR')}`,
            '',
            'Você já pode ler e responder mensagens na Central de E-mails e dentro de cada sinistro.',
          ].join('\n'),
        });
        res.json({
          ok: true,
          messageId: info.messageId || `smtp-test-${Date.now()}`,
          to: testRecipient,
        });
      } finally {
        transporter.close();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao enviar e-mail de teste.';
      res.status(400).json({ error: msg });
    }
  });

  app.get('/api/corp-mail/messages', async (req: Request, res: Response) => {
    let client: ImapFlow | null = null;
    try {
      const creds = await resolveCredentialsFromBodyOrSaved();
      const top = Math.min(30, Math.max(5, Number(req.query.top) || 20));
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

      client = createImapClient(creds);
      await client.connect();
      const lock = await client.getMailboxLock('INBOX');

      try {
        const total = Number(client.mailbox ? client.mailbox.exists : 0);
        if (total === 0) {
          res.json({ messages: [] });
          return;
        }

        let targetUids: number[] = [];
        if (q) {
          const found = await client.search({ or: [{ subject: q }, { from: q }, { body: q }] }, { uid: true });
          const uidList = Array.isArray(found) ? found : [];
          targetUids = uidList.slice(-top);
        } else {
          const startSeq = Math.max(1, total - top + 1);
          const range = `${startSeq}:${total}`;
          for await (const msg of client.fetch(range, { uid: true })) {
            targetUids.push(msg.uid);
          }
        }

        if (targetUids.length === 0) {
          res.json({ messages: [] });
          return;
        }

        const results: Array<{
          id: string;
          provider: 'imap';
          threadId?: string;
          internetMessageId?: string;
          fromName: string;
          fromEmail: string;
          to: string;
          cc?: string;
          subject: string;
          snippet: string;
          bodyText: string;
          receivedAt: string;
          isRead: boolean;
          direction: 'inbound' | 'outbound';
          hasAttachments: boolean;
          attachments: Array<{ id: string; name: string; mimeType: string; size?: number }>;
        }> = [];

        const uidRange = targetUids.join(',');
        const myEmailLower = creds.email.toLowerCase();

        for await (const msg of client.fetch(
          uidRange,
          { uid: true, flags: true, envelope: true, source: true },
          { uid: true }
        )) {
          try {
            const parsed = msg.source ? await simpleParser(msg.source) : null;
            const fromAddr = parsed?.from?.value?.[0];
            const fromEmail = fromAddr?.address || msg.envelope?.from?.[0]?.address || '';
            const fromName =
              fromAddr?.name || msg.envelope?.from?.[0]?.name || fromEmail || 'Remetente desconhecido';

            const toList = parsed?.to
              ? (Array.isArray(parsed.to) ? parsed.to : [parsed.to])
                  .flatMap((t) => t.value.map((v) => v.address || v.name || ''))
                  .filter(Boolean)
                  .join(', ')
              : (msg.envelope?.to ?? [])
                  .map((r) => r.address || r.name || '')
                  .filter(Boolean)
                  .join(', ');

            const subject = parsed?.subject || msg.envelope?.subject || '(Sem assunto)';
            const rawText = (parsed?.text || '').trim();
            const rawHtml = typeof parsed?.html === 'string' ? parsed.html : '';
            const bodyText = rawText || (rawHtml ? stripHtmlPlain(rawHtml) : '');
            const receivedDate = parsed?.date || msg.envelope?.date || new Date();
            const isRead = Boolean(msg.flags && msg.flags.has('\\Seen'));
            const attachments = (parsed?.attachments ?? []).map((att, idx) => ({
              id: String(idx),
              name: att.filename || `anexo_${idx + 1}`,
              mimeType: att.contentType || 'application/octet-stream',
              size: att.size,
            }));

            results.push({
              id: String(msg.uid),
              provider: 'imap',
              threadId: parsed?.inReplyTo || parsed?.messageId || String(msg.uid),
              internetMessageId: parsed?.messageId || msg.envelope?.messageId || undefined,
              fromName,
              fromEmail,
              to: toList,
              subject,
              snippet: bodyText.replace(/\s+/g, ' ').trim().slice(0, 220),
              bodyText: bodyText.slice(0, 12000),
              receivedAt: new Date(receivedDate).toISOString(),
              isRead,
              direction: fromEmail.toLowerCase() === myEmailLower ? 'outbound' : 'inbound',
              hasAttachments: attachments.length > 0,
              attachments,
            });
          } catch {
            // skip malformed message
          }
        }

        results.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
        res.json({ messages: results });
      } finally {
        lock.release();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao listar mensagens IMAP.';
      res.status(400).json({ error: msg });
    } finally {
      if (client) {
        await client.logout().catch(() => {
          try {
            client?.close();
          } catch {
            // ignore
          }
        });
      }
    }
  });

  app.get('/api/corp-mail/messages/:uid/attachments/:attIndex', async (req: Request, res: Response) => {
    let client: ImapFlow | null = null;
    try {
      const creds = await resolveCredentialsFromBodyOrSaved();
      const uid = Number(req.params.uid);
      const attIndex = Number(req.params.attIndex);
      if (!Number.isInteger(uid) || uid <= 0 || !Number.isInteger(attIndex) || attIndex < 0) {
        res.status(400).json({ error: 'Identificador de anexo IMAP inválido.' });
        return;
      }

      client = createImapClient(creds);
      await client.connect();
      const lock = await client.getMailboxLock('INBOX');
      try {
        const fetched = await client.fetchOne(String(uid), { source: true }, { uid: true });
        if (!fetched || !fetched.source) {
          res.status(404).json({ error: 'Mensagem não encontrada no servidor IMAP.' });
          return;
        }
        const parsed = await simpleParser(fetched.source);
        const att = parsed.attachments?.[attIndex];
        if (!att) {
          res.status(404).json({ error: 'Anexo não encontrado nesta mensagem.' });
          return;
        }
        res.json({
          name: att.filename || `anexo_${attIndex + 1}`,
          mimeType: att.contentType || 'application/octet-stream',
          contentBytes: att.content.toString('base64'),
        });
      } finally {
        lock.release();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao baixar anexo IMAP.';
      res.status(400).json({ error: msg });
    } finally {
      if (client) {
        await client.logout().catch(() => {
          try {
            client?.close();
          } catch {
            // ignore
          }
        });
      }
    }
  });

  app.post('/api/corp-mail/send', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        to?: unknown;
        subject?: unknown;
        bodyText?: unknown;
        inReplyTo?: unknown;
        references?: unknown;
        attachments?: Array<{ name?: string; mimeType?: string; base64?: string }>;
      };

      const creds = await resolveCredentialsFromBodyOrSaved();
      const toStr = typeof body.to === 'string' ? body.to.trim() : '';
      const subjectStr = typeof body.subject === 'string' ? body.subject.trim() : '';
      const textStr = typeof body.bodyText === 'string' ? body.bodyText : '';

      if (!toStr || !toStr.includes('@') || !subjectStr) {
        res.status(400).json({ error: 'Informe destinatário válido e assunto para enviar.' });
        return;
      }

      const attachments = Array.isArray(body.attachments)
        ? body.attachments
            .filter((a) => a && typeof a.name === 'string' && typeof a.base64 === 'string')
            .slice(0, 10)
            .map((a) => ({
              filename: String(a.name).replace(/[\r\n"]/g, '_'),
              contentType: typeof a.mimeType === 'string' ? a.mimeType : 'application/octet-stream',
              content: Buffer.from(String(a.base64), 'base64'),
            }))
        : [];

      const transporter = createSmtpTransporter(creds);
      try {
        const info = await transporter.sendMail({
          from: `"${creds.displayName.replace(/["\r\n]/g, '')}" <${creds.email}>`,
          to: toStr,
          subject: subjectStr,
          text: textStr,
          ...(typeof body.inReplyTo === 'string' && body.inReplyTo.trim()
            ? {
                inReplyTo: body.inReplyTo.trim(),
                references:
                  typeof body.references === 'string' && body.references.trim()
                    ? body.references.trim()
                    : body.inReplyTo.trim(),
              }
            : {}),
          ...(attachments.length > 0 ? { attachments } : {}),
        });

        res.json({
          ok: true,
          id: info.messageId || `smtp-${Date.now()}`,
        });
      } finally {
        transporter.close();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar e-mail via SMTP.';
      res.status(400).json({ error: msg });
    }
  });
}
