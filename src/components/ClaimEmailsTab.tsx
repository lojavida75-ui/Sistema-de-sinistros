import { useMemo, useState } from 'react';
import {
  Mail,
  Search,
  Send,
  Paperclip,
  Download,
  HardDrive,
  Link2,
  Unlink,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import type {
  ClaimEmailRef,
  ClaimRecord,
  EmailAttachmentRef,
  EmailProvider,
  EmlPatternConfig,
  InsurerRule,
  UnifiedEmailMessage,
} from '../types/claims';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';
import {
  downloadGmailAttachment,
  listGmailMessages,
  sendEmailViaGmail,
  uploadAttachmentToClaimDriveFolder,
} from '../services/googleWorkspace';
import {
  downloadOutlookAttachment,
  listOutlookMessages,
  sendEmailViaOutlook,
  type OutlookUserSession,
} from '../services/outlookMail';
import {
  downloadCorpMailAttachment,
  listCorpMailMessages,
  sendEmailViaCorpMail,
  type CorpMailConfig,
} from '../services/corporateMail';
import {
  buildClaimEmailTemplate,
  downloadBytesAsFile,
  downloadOutlook2019EmlDraft,
  formatEmailSize,
  getEmailProviderLabel,
  toClaimEmailRef,
  type ClaimEmailTemplateKind,
} from '../services/emailHelpers';
import { formatDateTimeBR } from '../utils/storage';

interface ClaimEmailsTabProps {
  claim: ClaimRecord;
  rules: InsurerRule[];
  emlConfig?: EmlPatternConfig;
  workspaceUserEmail: string | null;
  workspaceToken: string | null;
  outlookSession: OutlookUserSession | null;
  corpMailConfig: CorpMailConfig | null;
  onRequireWorkspaceLogin: () => Promise<string | null>;
  onSignInOutlook: () => Promise<OutlookUserSession | null>;
  onUpdateClaim: (updated: ClaimRecord) => void;
  onLinkEmailToClaim: (claimId: string, emailRef: ClaimEmailRef) => void;
  onUnlinkEmailFromClaim: (claimId: string, emailId: string, provider: EmailProvider) => void;
  onOpenEmailCenter: () => void;
}

export function ClaimEmailsTab({
  claim,
  rules,
  emlConfig,
  workspaceUserEmail,
  workspaceToken,
  outlookSession,
  corpMailConfig,
  onRequireWorkspaceLogin,
  onSignInOutlook,
  onUpdateClaim,
  onLinkEmailToClaim,
  onUnlinkEmailFromClaim,
  onOpenEmailCenter,
}: ClaimEmailsTabProps) {
  const isGmailConnected = Boolean(workspaceToken);
  const isOutlookConnected = Boolean(outlookSession?.sessionToken);
  const isCorpConnected = Boolean(corpMailConfig?.configured && corpMailConfig?.hasPassword);
  const outlook2019DraftsEnabled = corpMailConfig?.outlook2019DraftsEnabled !== false;

  const fallbackInsurerEmail = useMemo(() => {
    const match = rules.find(
      (r) => r.insurer.toLowerCase() === claim.insurer.toLowerCase() && r.insurerEmail
    );
    return match?.insurerEmail ?? DEFAULT_CLAIM_OPENING_EMAIL;
  }, [rules, claim.insurer]);

  const [sendProvider, setSendProvider] = useState<EmailProvider>(
    isGmailConnected
      ? 'gmail'
      : isCorpConnected
        ? 'imap'
        : isOutlookConnected
          ? 'outlook'
          : 'gmail'
  );
  const [templateKind, setTemplateKind] = useState<ClaimEmailTemplateKind>('sla_followup');

  const initialDraft = useMemo(
    () => buildClaimEmailTemplate('sla_followup', claim, fallbackInsurerEmail, emlConfig),
    [claim, fallbackInsurerEmail, emlConfig]
  );

  const [toInput, setToInput] = useState(initialDraft.to);
  const [subjectInput, setSubjectInput] = useState(initialDraft.subject);
  const [bodyInput, setBodyInput] = useState(initialDraft.body);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Remote inbox search to link messages
  const [searchingInbox, setSearchingInbox] = useState(false);
  const [inboxQuery, setInboxQuery] = useState(claim.protocol);
  const [inboxResults, setInboxResults] = useState<UnifiedEmailMessage[]>([]);
  const [showInboxSearch, setShowInboxSearch] = useState(false);

  // Expanded linked email & attachment download busy key
  const [expandedEmailKey, setExpandedEmailKey] = useState<string | null>(null);
  const [busyAttachmentKey, setBusyAttachmentKey] = useState<string | null>(null);

  const linkedEmails = useMemo(
    () =>
      [...(claim.linkedEmails ?? [])].sort(
        (a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt)
      ),
    [claim.linkedEmails]
  );

  const handleSelectTemplate = (kind: ClaimEmailTemplateKind) => {
    setTemplateKind(kind);
    const next = buildClaimEmailTemplate(kind, claim, fallbackInsurerEmail, emlConfig);
    setToInput(next.to);
    setSubjectInput(next.subject);
    setBodyInput(next.body);
    setFeedback(null);
  };

  const handleConfirmSendEmail = async () => {
    setSending(true);
    setFeedback(null);
    try {
      let sentId = `sent-${Date.now()}`;
      let fromEmail = '';

      if (sendProvider === 'gmail') {
        const token = workspaceToken || (await onRequireWorkspaceLogin());
        if (!token) throw new Error('Conexão com o Google cancelada.');
        const res = await sendEmailViaGmail(token, toInput.trim(), subjectInput.trim(), bodyInput.trim());
        sentId = res.id;
        fromEmail = workspaceUserEmail || 'corretora@gmail.com';
      } else if (sendProvider === 'imap') {
        if (!isCorpConnected) {
          throw new Error('Configure a conta Outlook 2019 / IMAP em Configurações primeiro.');
        }
        const res = await sendEmailViaCorpMail({
          to: toInput.trim(),
          subject: subjectInput.trim(),
          bodyText: bodyInput.trim(),
        });
        sentId = res.id;
        fromEmail = corpMailConfig?.email || 'corretora@dominio.com.br';
      } else {
        const session = outlookSession || (await onSignInOutlook());
        if (!session) throw new Error('Conexão com o Outlook cancelada.');
        const res = await sendEmailViaOutlook(session.sessionToken, {
          to: toInput.trim(),
          subject: subjectInput.trim(),
          bodyText: bodyInput.trim(),
        });
        sentId = res.id;
        fromEmail = session.email;
      }

      const nowIso = new Date().toISOString();
      onLinkEmailToClaim(claim.id, {
        id: sentId,
        provider: sendProvider,
        fromName: corpMailConfig?.displayName || 'Dilamar Corretora',
        fromEmail,
        to: toInput.trim(),
        subject: subjectInput.trim(),
        snippet: bodyInput.trim().slice(0, 200),
        bodyText: bodyInput.trim(),
        receivedAt: nowIso,
        direction: 'outbound',
        attachments: [],
        linkedAt: nowIso,
      });

      setConfirmOpen(false);
      setFeedback({
        type: 'ok',
        text: `E-mail enviado via ${getEmailProviderLabel(sendProvider)} para ${toInput.trim()} e registrado neste sinistro.`,
      });
    } catch (err) {
      setConfirmOpen(false);
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Não foi possível enviar o e-mail.',
      });
    } finally {
      setSending(false);
    }
  };

  const handleOpenInOutlook2019Draft = () => {
    const tplMeta = buildClaimEmailTemplate(templateKind, claim, fallbackInsurerEmail, emlConfig);
    downloadOutlook2019EmlDraft({
      to: toInput.trim(),
      subject: subjectInput.trim(),
      bodyText: bodyInput.trim(),
      fileName: tplMeta.fileName || `Sinistro_${claim.protocol}_Outlook2019.eml`,
      emlConfig,
    });
    setFeedback({
      type: 'ok',
      text: 'Rascunho .eml baixado. Abra o arquivo para editar e enviar direto pelo Outlook 2019.',
    });
  };

  const handleSearchConnectedInboxes = async () => {
    if (!workspaceToken && !outlookSession?.sessionToken && !isCorpConnected) {
      setFeedback({
        type: 'err',
        text: 'Conecte Gmail, Outlook 365 ou Outlook 2019 / IMAP primeiro para buscar mensagens.',
      });
      return;
    }
    setSearchingInbox(true);
    setFeedback(null);
    const found: UnifiedEmailMessage[] = [];
    const errors: string[] = [];
    const q = inboxQuery.trim() || claim.protocol;

    const tasks: Promise<void>[] = [];
    if (workspaceToken) {
      tasks.push(
        listGmailMessages(workspaceToken, { query: q, maxResults: 12 })
          .then((list) => {
            found.push(...list);
          })
          .catch((e) => {
            errors.push(e instanceof Error ? e.message : 'Erro ao buscar no Gmail.');
          })
      );
    }
    if (outlookSession?.sessionToken) {
      tasks.push(
        listOutlookMessages(outlookSession.sessionToken, { query: q, top: 12 })
          .then((list) => {
            found.push(...list);
          })
          .catch((e) => {
            errors.push(e instanceof Error ? e.message : 'Erro ao buscar no Outlook 365.');
          })
      );
    }
    if (isCorpConnected) {
      tasks.push(
        listCorpMailMessages({ query: q, top: 12 })
          .then((list) => {
            found.push(...list);
          })
          .catch((e) => {
            errors.push(e instanceof Error ? e.message : 'Erro ao buscar no Outlook 2019 / IMAP.');
          })
      );
    }

    await Promise.all(tasks);
    found.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
    setInboxResults(found);
    if (errors.length > 0) {
      setFeedback({ type: 'err', text: errors.join(' | ') });
    } else if (found.length === 0) {
      setFeedback({
        type: 'ok',
        text: `Nenhum e-mail encontrado para "${q}". Tente buscar pelo nome do segurado ou número da apólice.`,
      });
    }
    setSearchingInbox(false);
  };

  const handleDownloadLinkedAttachment = async (
    email: ClaimEmailRef,
    att: EmailAttachmentRef,
    saveToDrive: boolean
  ) => {
    const key = `${saveToDrive ? 'drive' : 'dl'}:${email.id}:${att.id}`;
    setBusyAttachmentKey(key);
    setFeedback(null);
    try {
      let bytes: Uint8Array;
      if (email.provider === 'gmail') {
        const token = workspaceToken || (await onRequireWorkspaceLogin());
        if (!token) throw new Error('Conecte o Google para baixar anexos do Gmail.');
        bytes = await downloadGmailAttachment(token, email.id, att.id);
      } else if (email.provider === 'imap') {
        if (!isCorpConnected) {
          throw new Error('Configure a conta Outlook 2019 / IMAP para baixar este anexo.');
        }
        bytes = await downloadCorpMailAttachment(email.id, att.id);
      } else {
        const session = outlookSession || (await onSignInOutlook());
        if (!session) throw new Error('Conecte o Outlook para baixar anexos do Microsoft 365.');
        bytes = await downloadOutlookAttachment(session.sessionToken, email.id, att.id);
      }

      if (!saveToDrive) {
        downloadBytesAsFile(bytes, att.name, att.mimeType);
        setFeedback({ type: 'ok', text: `Anexo "${att.name}" baixado.` });
      } else {
        const driveToken = workspaceToken || (await onRequireWorkspaceLogin());
        if (!driveToken) throw new Error('Conecte o Google Drive para salvar o anexo na pasta.');
        const saved = await uploadAttachmentToClaimDriveFolder(driveToken, claim, {
          name: att.name,
          mimeType: att.mimeType,
          bytes,
        });
        const existingFiles = claim.driveFiles ?? [];
        onUpdateClaim({
          ...claim,
          driveFolderId: saved.folderId,
          driveFiles: [...existingFiles.filter((f) => f.id !== saved.file.id), saved.file],
          history: [
            ...claim.history,
            {
              id: `h-${Date.now()}`,
              timestamp: new Date().toISOString(),
              action: 'Anexo de e-mail salvo no Google Drive',
              detail: `${att.name} salvo na pasta do sinistro.`,
              actor: 'E-mails do Sinistro',
            },
          ],
        });
        setFeedback({ type: 'ok', text: `Anexo "${att.name}" salvo na pasta do sinistro no Drive.` });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Erro ao processar anexo.',
      });
    } finally {
      setBusyAttachmentKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Accounts Status Strip */}
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="space-y-0.5">
          <p className="font-semibold text-slate-900">Contas de E-mail Disponíveis</p>
          <p className="text-slate-600">
            Gmail:{' '}
            <span className={isGmailConnected ? 'font-medium text-emerald-700' : 'text-slate-500'}>
              {isGmailConnected ? workspaceUserEmail || 'Conectado' : 'Desconectado'}
            </span>
            {' · '}
            Outlook 365:{' '}
            <span className={isOutlookConnected ? 'font-medium text-emerald-700' : 'text-slate-500'}>
              {isOutlookConnected ? outlookSession?.email : 'Desconectado'}
            </span>
            {' · '}
            Outlook 2019 / IMAP:{' '}
            <span className={isCorpConnected ? 'font-medium text-emerald-700' : 'text-slate-500'}>
              {isCorpConnected ? corpMailConfig?.email : 'Não configurado'}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenEmailCenter}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 rounded whitespace-nowrap"
        >
          <Mail className="w-3.5 h-3.5 text-blue-700" />
          <span>Abrir Central de E-mails</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
            feedback.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Linked Emails List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900">
            E-mails Vinculados a este Sinistro ({linkedEmails.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowInboxSearch((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{showInboxSearch ? 'Ocultar busca na caixa' : 'Buscar na caixa e vincular'}</span>
          </button>
        </div>

        {/* Inline Inbox Search to Link */}
        {showInboxSearch && (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={inboxQuery}
                onChange={(e) => setInboxQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearchConnectedInboxes();
                  }
                }}
                placeholder="Buscar por protocolo, apólice ou nome do segurado..."
                className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900"
              />
              <button
                type="button"
                disabled={searchingInbox}
                onClick={() => void handleSearchConnectedInboxes()}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded disabled:opacity-50 whitespace-nowrap"
              >
                {searchingInbox ? 'Buscando...' : 'Buscar'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {[claim.protocol, claim.clientName, claim.policyNumber]
                .filter((t) => t && t !== 'A confirmar')
                .map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setInboxQuery(term)}
                    className="px-2 py-0.5 bg-white border border-slate-200 hover:bg-slate-100 rounded text-slate-700"
                  >
                    {term}
                  </button>
                ))}
            </div>

            {inboxResults.length > 0 && (
              <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded max-h-56 overflow-y-auto">
                {inboxResults.map((msg) => {
                  const alreadyLinked = linkedEmails.some(
                    (e) => e.id === msg.id && e.provider === msg.provider
                  );
                  return (
                    <div
                      key={`${msg.provider}:${msg.id}`}
                      className="p-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">{msg.subject}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {getEmailProviderLabel(msg.provider)} · {msg.fromName} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatDateTimeBR(msg.receivedAt)}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={alreadyLinked}
                        onClick={() => onLinkEmailToClaim(claim.id, toClaimEmailRef(msg))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0"
                      >
                        <Link2 className="w-3 h-3" />
                        <span>{alreadyLinked ? 'Vinculado' : 'Vincular'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {linkedEmails.length === 0 ? (
          <div className="p-4 border border-dashed border-slate-200 rounded-md text-xs text-slate-500 text-center">
            Nenhum e-mail vinculado ainda. Envie uma cobrança abaixo ou clique em &ldquo;Buscar na caixa e vincular&rdquo;.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
            {linkedEmails.map((em) => {
              const key = `${em.provider}:${em.id}`;
              const isExpanded = expandedEmailKey === key;
              return (
                <div key={key} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setExpandedEmailKey(isExpanded ? null : key)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {getEmailProviderLabel(em.provider)}
                        </span>
                        <span>·</span>
                        <span>{em.direction === 'outbound' ? 'Enviado' : 'Recebido'}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {formatDateTimeBR(em.receivedAt)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 mt-0.5">{em.subject}</p>
                      <p className="text-[11px] text-slate-600 truncate">
                        {em.direction === 'outbound' ? `Para: ${em.to}` : `De: ${em.fromName} <${em.fromEmail}>`}
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedEmailKey(isExpanded ? null : key)}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded"
                        aria-label="Expandir e-mail"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onUnlinkEmailFromClaim(claim.id, em.id, em.provider)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                        title="Desvincular e-mail"
                        aria-label="Desvincular e-mail"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                        {em.bodyText || em.snippet}
                      </p>

                      {em.attachments.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                            <Paperclip className="w-3 h-3" />
                            <span>Anexos ({em.attachments.length})</span>
                          </p>
                          {em.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded text-[11px]"
                            >
                              <span className="font-medium text-slate-800 truncate">
                                {att.name}
                                {att.size ? ` (${formatEmailSize(att.size)})` : ''}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyAttachmentKey !== null}
                                  onClick={() =>
                                    void handleDownloadLinkedAttachment(em, att, false)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-200 hover:bg-slate-100 rounded font-semibold text-slate-700"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Baixar</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAttachmentKey !== null}
                                  onClick={() => void handleDownloadLinkedAttachment(em, att, true)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded font-semibold text-blue-800"
                                >
                                  <HardDrive className="w-3 h-3" />
                                  <span>Salvar no Drive</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Send Follow-up / Charge Email Composer */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900">
            Enviar Cobrança ou Mensagem por E-mail
          </h3>
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">Enviar via:</span>
            <select
              value={sendProvider}
              onChange={(e) => setSendProvider(e.target.value as EmailProvider)}
              className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded text-slate-800 font-medium"
            >
              <option value="gmail">
                Gmail {isGmailConnected ? `(${workspaceUserEmail})` : '(conectar ao enviar)'}
              </option>
              <option value="outlook">
                Outlook 365 {isOutlookConnected ? `(${outlookSession?.email})` : '(conectar ao enviar)'}
              </option>
              <option value="imap" disabled={!isCorpConnected}>
                Outlook 2019 / SMTP {isCorpConnected ? `(${corpMailConfig?.email})` : '(configurar em Configurações)'}
              </option>
            </select>
          </div>
        </div>

        {/* Ready-made broker templates */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'sla_followup', label: 'Cobrança de SLA (Cia)' },
              { id: 'complementary_docs', label: 'Docs Complementares (Cia)' },
              { id: 'client_pending_docs', label: 'Pendências (Segurado)' },
              { id: 'custom', label: 'Livre' },
            ] as Array<{ id: ClaimEmailTemplateKind; label: string }>
          ).map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleSelectTemplate(tpl.id)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap ${
                templateKind === tpl.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Para</label>
            <input
              type="email"
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              placeholder="sinistros@seguradora.com.br"
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Assunto</label>
            <input
              type="text"
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mensagem</label>
            <textarea
              rows={6}
              value={bodyInput}
              onChange={(e) => setBodyInput(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {outlook2019DraftsEnabled && (
              <button
                type="button"
                disabled={!toInput.trim() || !subjectInput.trim() || !bodyInput.trim()}
                onClick={handleOpenInOutlook2019Draft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-blue-700" />
                <span>Abrir no Outlook 2019 (.eml)</span>
              </button>
            )}
            <button
              type="button"
              disabled={!toInput.trim() || !subjectInput.trim() || !bodyInput.trim()}
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-40 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Revisar e enviar e-mail</span>
            </button>
          </div>
        </div>
      </div>

      {/* Explicit Send Confirmation Dialog */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/55 flex items-center justify-center p-4"
          onClick={() => !sending && setConfirmOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-md shadow-2xl max-w-md w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h4 className="font-display font-bold text-base text-slate-900">
                Confirmar disparo de e-mail
              </h4>
              <p className="text-xs text-slate-600 mt-1">
                Este e-mail será enviado de verdade e registrado automaticamente no protocolo{' '}
                <span className="font-mono font-semibold">{claim.protocol}</span>.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs space-y-1">
              <p>
                <span className="text-slate-500">Conta:</span>{' '}
                <span className="font-semibold text-slate-900">
                  {getEmailProviderLabel(sendProvider)}
                </span>
              </p>
              <p>
                <span className="text-slate-500">Para:</span>{' '}
                <span className="font-mono text-slate-900">{toInput}</span>
              </p>
              <p>
                <span className="text-slate-500">Assunto:</span>{' '}
                <span className="font-medium text-slate-900">{subjectInput}</span>
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => setConfirmOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleConfirmSendEmail()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Enviando...' : 'Confirmar e enviar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
