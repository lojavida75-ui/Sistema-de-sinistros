import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Mail,
  RefreshCw,
  Search,
  Send,
  Paperclip,
  Download,
  HardDrive,
  Link2,
  Unlink,
  Plus,
  ExternalLink,
  LogOut,
  Check,
  Copy,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Inbox,
  Reply,
  X,
  Settings,
} from 'lucide-react';
import type {
  ClaimEmailRef,
  ClaimRecord,
  EmailAttachmentRef,
  EmailProvider,
  InsurerRule,
  UnifiedEmailMessage,
} from '../types/claims';
import {
  GMAIL_API_ENABLE_URL,
  downloadGmailAttachment,
  listGmailMessages,
  sendEmailViaGmail,
  uploadAttachmentToClaimDriveFolder,
} from '../services/googleWorkspace';
import {
  downloadOutlookAttachment,
  getOutlookConfig,
  listOutlookMessages,
  sendEmailViaOutlook,
  type OutlookConfigInfo,
  type OutlookUserSession,
} from '../services/outlookMail';
import {
  downloadCorpMailAttachment,
  listCorpMailMessages,
  sendEmailViaCorpMail,
  type CorpMailConfig,
} from '../services/corporateMail';
import {
  downloadBytesAsFile,
  findLinkedClaimForEmail,
  formatEmailSize,
  getEmailProviderLabel,
  suggestClaimMatchesForEmail,
  suggestInsurerFromEmail,
  toClaimEmailRef,
} from '../services/emailHelpers';
import { formatDateTimeBR } from '../utils/storage';

interface EmailCenterViewProps {
  claims: ClaimRecord[];
  rules: InsurerRule[];
  workspaceUserEmail: string | null;
  workspaceToken: string | null;
  outlookSession: OutlookUserSession | null;
  corpMailConfig: CorpMailConfig | null;
  onSignInWorkspace: () => Promise<string | null>;
  onSignOutWorkspace: () => void;
  onSignInOutlook: () => Promise<OutlookUserSession | null>;
  onSignOutOutlook: () => void;
  onOpenEmailSettings: () => void;
  onLinkEmailToClaim: (claimId: string, emailRef: ClaimEmailRef) => void;
  onUnlinkEmailFromClaim: (claimId: string, emailId: string, provider: EmailProvider) => void;
  onSelectClaim: (claim: ClaimRecord) => void;
  onUpdateClaim: (updated: ClaimRecord) => void;
  onOpenClaimFromEmail: (payload: {
    senderName: string;
    senderEmail: string;
    suggestedInsurer?: string;
    subject: string;
    description: string;
    sourceEmail: ClaimEmailRef;
  }) => void;
  onNotify: (msg: string) => void;
}

type ProviderFilter = 'all' | 'gmail' | 'outlook' | 'imap';
type StatusFilter = 'all' | 'unread' | 'linked' | 'unlinked';

interface PendingSendAction {
  mode: 'reply' | 'compose';
  provider: EmailProvider;
  to: string;
  subject: string;
  bodyText: string;
  replyTarget?: UnifiedEmailMessage;
  linkedClaimId?: string;
}

export function EmailCenterView({
  claims,
  rules,
  workspaceUserEmail,
  workspaceToken,
  outlookSession,
  corpMailConfig,
  onSignInWorkspace,
  onSignOutWorkspace,
  onSignInOutlook,
  onSignOutOutlook,
  onOpenEmailSettings,
  onLinkEmailToClaim,
  onUnlinkEmailFromClaim,
  onSelectClaim,
  onUpdateClaim,
  onOpenClaimFromEmail,
  onNotify,
}: EmailCenterViewProps) {
  const [messages, setMessages] = useState<UnifiedEmailMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  // Outlook setup guide
  const [outlookConfig, setOutlookConfig] = useState<OutlookConfigInfo | null>(null);
  const [showOutlookSetup, setShowOutlookSetup] = useState(false);
  const [copiedRedirect, setCopiedRedirect] = useState(false);

  // Manual claim link dropdown
  const [manualLinkClaimId, setManualLinkClaimId] = useState<string>('');

  // Reply composer
  const [replyBody, setReplyBody] = useState('');
  const [replyProvider, setReplyProvider] = useState<EmailProvider>('gmail');

  // New email modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeProvider, setComposeProvider] = useState<EmailProvider>('gmail');
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeLinkClaimId, setComposeLinkClaimId] = useState('');

  // Mandatory explicit confirmation modal before any send
  const [pendingSend, setPendingSend] = useState<PendingSendAction | null>(null);
  const [sending, setSending] = useState(false);

  // Attachment busy states
  const [busyAttachmentKey, setBusyAttachmentKey] = useState<string | null>(null);

  const isGmailConnected = Boolean(workspaceToken && workspaceUserEmail);
  const isOutlookConnected = Boolean(outlookSession?.sessionToken);
  const isCorpConnected = Boolean(corpMailConfig?.configured && corpMailConfig?.hasPassword);
  const hasAnyAccount = isGmailConnected || isOutlookConnected || isCorpConnected;

  useEffect(() => {
    void getOutlookConfig()
      .then((cfg) => setOutlookConfig(cfg))
      .catch(() => {});
  }, []);

  const fetchAllInboxes = useCallback(
    async (remoteQuery?: string) => {
      if (!workspaceToken && !outlookSession?.sessionToken && !isCorpConnected) {
        setMessages([]);
        return;
      }
      setLoading(true);
      setErrorBanner(null);
      const errors: string[] = [];
      const collected: UnifiedEmailMessage[] = [];

      const tasks: Promise<void>[] = [];

      if (workspaceToken) {
        tasks.push(
          listGmailMessages(workspaceToken, { query: remoteQuery, maxResults: 25 })
            .then((items) => {
              collected.push(...items);
            })
            .catch((err) => {
              errors.push(err instanceof Error ? err.message : 'Erro ao ler Gmail.');
            })
        );
      }

      if (outlookSession?.sessionToken) {
        tasks.push(
          listOutlookMessages(outlookSession.sessionToken, { query: remoteQuery, top: 25 })
            .then((items) => {
              collected.push(...items);
            })
            .catch((err) => {
              errors.push(err instanceof Error ? err.message : 'Erro ao ler Outlook 365.');
            })
        );
      }

      if (isCorpConnected) {
        tasks.push(
          listCorpMailMessages({ query: remoteQuery, top: 25 })
            .then((items) => {
              collected.push(...items);
            })
            .catch((err) => {
              errors.push(err instanceof Error ? err.message : 'Erro ao ler Outlook 2019 / IMAP.');
            })
        );
      }

      await Promise.all(tasks);

      collected.sort((a, b) => Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
      setMessages(collected);
      if (errors.length > 0) {
        setErrorBanner(errors.join(' | '));
      }
      setLoading(false);
    },
    [workspaceToken, outlookSession?.sessionToken, isCorpConnected]
  );

  useEffect(() => {
    void fetchAllInboxes();
  }, [fetchAllInboxes]);

  const filteredMessages = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return messages.filter((msg) => {
      if (providerFilter !== 'all' && msg.provider !== providerFilter) return false;
      const linked = findLinkedClaimForEmail(msg, claims);
      if (statusFilter === 'unread' && msg.isRead) return false;
      if (statusFilter === 'linked' && !linked) return false;
      if (statusFilter === 'unlinked' && linked) return false;

      if (!q) return true;
      const hay = `${msg.fromName} ${msg.fromEmail} ${msg.to} ${msg.subject} ${msg.snippet} ${
        linked?.protocol ?? ''
      } ${linked?.clientName ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [messages, providerFilter, statusFilter, searchInput, claims]);

  const selectedMessage = useMemo(() => {
    if (!selectedKey) return filteredMessages[0] ?? null;
    return (
      filteredMessages.find((m) => `${m.provider}:${m.id}` === selectedKey) ??
      filteredMessages[0] ??
      null
    );
  }, [filteredMessages, selectedKey]);

  useEffect(() => {
    if (!selectedMessage) return;
    setReplyBody('');
    if (selectedMessage.provider === 'gmail' && isGmailConnected) {
      setReplyProvider('gmail');
    } else if (selectedMessage.provider === 'outlook' && isOutlookConnected) {
      setReplyProvider('outlook');
    } else if (selectedMessage.provider === 'imap' && isCorpConnected) {
      setReplyProvider('imap');
    } else if (isGmailConnected) {
      setReplyProvider('gmail');
    } else if (isOutlookConnected) {
      setReplyProvider('outlook');
    } else if (isCorpConnected) {
      setReplyProvider('imap');
    }
    setManualLinkClaimId('');
  }, [selectedMessage?.id, selectedMessage?.provider, isGmailConnected, isOutlookConnected, isCorpConnected]);

  const linkedClaim = useMemo(
    () => (selectedMessage ? findLinkedClaimForEmail(selectedMessage, claims) : null),
    [selectedMessage, claims]
  );

  const suggestedClaims = useMemo(
    () =>
      selectedMessage && !linkedClaim ? suggestClaimMatchesForEmail(selectedMessage, claims) : [],
    [selectedMessage, linkedClaim, claims]
  );

  const handleOpenComposeModal = () => {
    if (isGmailConnected) setComposeProvider('gmail');
    else if (isOutlookConnected) setComposeProvider('outlook');
    else if (isCorpConnected) setComposeProvider('imap');
    setComposeTo('');
    setComposeSubject('');
    setComposeBody('');
    setComposeLinkClaimId('');
    setComposeOpen(true);
  };

  const handleRequestReplyConfirmation = () => {
    if (!selectedMessage) return;
    const text = replyBody.trim();
    if (!text) {
      onNotify('Escreva a mensagem de resposta antes de enviar.');
      return;
    }
    const targetEmail =
      selectedMessage.direction === 'outbound'
        ? selectedMessage.to.split(',')[0]?.trim() || selectedMessage.fromEmail
        : selectedMessage.fromEmail;
    const replySubject = selectedMessage.subject.toLowerCase().startsWith('re:')
      ? selectedMessage.subject
      : `Re: ${selectedMessage.subject}`;

    setPendingSend({
      mode: 'reply',
      provider: replyProvider,
      to: targetEmail,
      subject: replySubject,
      bodyText: text,
      replyTarget: selectedMessage,
      linkedClaimId: linkedClaim?.id,
    });
  };

  const handleRequestComposeConfirmation = () => {
    if (!composeTo.trim() || !composeSubject.trim() || !composeBody.trim()) {
      onNotify('Preencha destinatário, assunto e mensagem antes de enviar.');
      return;
    }
    setPendingSend({
      mode: 'compose',
      provider: composeProvider,
      to: composeTo.trim(),
      subject: composeSubject.trim(),
      bodyText: composeBody.trim(),
      linkedClaimId: composeLinkClaimId || undefined,
    });
  };

  const handleConfirmSend = async () => {
    if (!pendingSend) return;
    setSending(true);
    try {
      let sentId = `sent-${Date.now()}`;
      let sentThreadId = pendingSend.replyTarget?.threadId;

      if (pendingSend.provider === 'gmail') {
        const token = workspaceToken || (await onSignInWorkspace());
        if (!token) {
          throw new Error('Conecte sua conta Google para enviar pelo Gmail.');
        }
        const canKeepGmailThread =
          pendingSend.mode === 'reply' && pendingSend.replyTarget?.provider === 'gmail';
        const result = await sendEmailViaGmail(
          token,
          pendingSend.to,
          pendingSend.subject,
          pendingSend.bodyText,
          [],
          canKeepGmailThread
            ? {
                threadId: pendingSend.replyTarget?.threadId,
                inReplyTo: pendingSend.replyTarget?.internetMessageId,
                references: pendingSend.replyTarget?.internetMessageId,
              }
            : undefined
        );
        sentId = result.id;
        sentThreadId = result.threadId ?? sentThreadId;
      } else if (pendingSend.provider === 'imap') {
        if (!isCorpConnected) {
          throw new Error('Configure a conta Outlook 2019 / IMAP nas Configurações antes de enviar.');
        }
        const canKeepCorpThread =
          pendingSend.mode === 'reply' && pendingSend.replyTarget?.provider === 'imap';
        const result = await sendEmailViaCorpMail({
          to: pendingSend.to,
          subject: pendingSend.subject,
          bodyText: pendingSend.bodyText,
          inReplyTo: canKeepCorpThread ? pendingSend.replyTarget?.internetMessageId : undefined,
          references: canKeepCorpThread ? pendingSend.replyTarget?.internetMessageId : undefined,
        });
        sentId = result.id;
      } else {
        const session = outlookSession || (await onSignInOutlook());
        if (!session) {
          throw new Error('Conecte sua conta Outlook para enviar pela Microsoft.');
        }
        const canKeepOutlookReply =
          pendingSend.mode === 'reply' && pendingSend.replyTarget?.provider === 'outlook';
        const result = await sendEmailViaOutlook(session.sessionToken, {
          to: pendingSend.to,
          subject: pendingSend.subject,
          bodyText: pendingSend.bodyText,
          replyToMessageId: canKeepOutlookReply ? pendingSend.replyTarget?.id : undefined,
        });
        sentId = result.id;
      }

      if (pendingSend.linkedClaimId) {
        const nowIso = new Date().toISOString();
        const senderEmail =
          pendingSend.provider === 'gmail'
            ? workspaceUserEmail || 'corretora@gmail.com'
            : pendingSend.provider === 'imap'
              ? corpMailConfig?.email || 'corretora@dominio.com.br'
              : outlookSession?.email || 'corretora@outlook.com';
        onLinkEmailToClaim(pendingSend.linkedClaimId, {
          id: sentId,
          provider: pendingSend.provider,
          threadId: sentThreadId,
          fromName: corpMailConfig?.displayName || 'Dilamar Corretora',
          fromEmail: senderEmail,
          to: pendingSend.to,
          subject: pendingSend.subject,
          snippet: pendingSend.bodyText.slice(0, 200),
          bodyText: pendingSend.bodyText,
          receivedAt: nowIso,
          direction: 'outbound',
          attachments: [],
          linkedAt: nowIso,
        });
      }

      if (pendingSend.mode === 'reply') {
        setReplyBody('');
      } else {
        setComposeOpen(false);
        setComposeTo('');
        setComposeSubject('');
        setComposeBody('');
      }
      setPendingSend(null);
      onNotify(
        `E-mail enviado via ${getEmailProviderLabel(pendingSend.provider)} para ${pendingSend.to}.`
      );
      void fetchAllInboxes(searchInput.trim() || undefined);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Falha ao enviar e-mail.');
    } finally {
      setSending(false);
    }
  };

  const fetchAttachmentBytes = async (
    msg: UnifiedEmailMessage,
    att: EmailAttachmentRef
  ): Promise<Uint8Array> => {
    if (msg.provider === 'gmail') {
      if (!workspaceToken) throw new Error('Reconecte o Gmail para baixar este anexo.');
      return await downloadGmailAttachment(workspaceToken, msg.id, att.id);
    }
    if (msg.provider === 'imap') {
      if (!isCorpConnected) throw new Error('Configure a conta Outlook 2019 / IMAP para baixar anexos.');
      return await downloadCorpMailAttachment(msg.id, att.id);
    }
    if (!outlookSession?.sessionToken) {
      throw new Error('Reconecte o Outlook para baixar este anexo.');
    }
    return await downloadOutlookAttachment(outlookSession.sessionToken, msg.id, att.id);
  };

  const handleDownloadAttachment = async (msg: UnifiedEmailMessage, att: EmailAttachmentRef) => {
    const key = `dl:${msg.id}:${att.id}`;
    setBusyAttachmentKey(key);
    try {
      const bytes = await fetchAttachmentBytes(msg, att);
      downloadBytesAsFile(bytes, att.name, att.mimeType);
      onNotify(`Anexo "${att.name}" baixado.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao baixar anexo.');
    } finally {
      setBusyAttachmentKey(null);
    }
  };

  const handleSaveAttachmentToDrive = async (
    msg: UnifiedEmailMessage,
    att: EmailAttachmentRef,
    targetClaim: ClaimRecord
  ) => {
    const key = `drive:${msg.id}:${att.id}`;
    setBusyAttachmentKey(key);
    try {
      const token = workspaceToken || (await onSignInWorkspace());
      if (!token) throw new Error('Conecte o Google Drive para salvar o anexo na pasta do sinistro.');
      const bytes = await fetchAttachmentBytes(msg, att);
      const saved = await uploadAttachmentToClaimDriveFolder(token, targetClaim, {
        name: att.name,
        mimeType: att.mimeType,
        bytes,
      });
      const existingFiles = targetClaim.driveFiles ?? [];
      const nextFiles = [
        ...existingFiles.filter((f) => f.id !== saved.file.id),
        saved.file,
      ];
      onUpdateClaim({
        ...targetClaim,
        driveFolderId: saved.folderId,
        driveFiles: nextFiles,
        history: [
          ...targetClaim.history,
          {
            id: `h-${Date.now()}`,
            timestamp: new Date().toISOString(),
            action: 'Anexo de e-mail salvo no Google Drive',
            detail: `${att.name} (${getEmailProviderLabel(msg.provider)}) enviado para a pasta do sinistro.`,
            actor: 'Central de E-mails',
          },
        ],
      });
      onNotify(`Anexo "${att.name}" salvo na pasta do sinistro ${targetClaim.protocol} no Drive.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erro ao salvar anexo no Google Drive.');
    } finally {
      setBusyAttachmentKey(null);
    }
  };

  const handleCopyRedirectUri = async () => {
    const uri = outlookConfig?.redirectUri || `${window.location.origin}/auth/outlook/callback`;
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedRedirect(true);
      window.setTimeout(() => setCopiedRedirect(false), 2000);
    } catch {
      onNotify(`URL de retorno: ${uri}`);
    }
  };

  const handleCreateClaimFromSelected = () => {
    if (!selectedMessage) return;
    const suggestedInsurer = suggestInsurerFromEmail(selectedMessage, rules);
    onOpenClaimFromEmail({
      senderName: selectedMessage.fromName,
      senderEmail: selectedMessage.fromEmail,
      suggestedInsurer,
      subject: selectedMessage.subject,
      description: `Aberto a partir de e-mail (${getEmailProviderLabel(
        selectedMessage.provider
      )})\nAssunto: ${selectedMessage.subject}\nRemetente: ${selectedMessage.fromName} <${
        selectedMessage.fromEmail
      }>\n\n${selectedMessage.bodyText.slice(0, 1200)}`,
      sourceEmail: toClaimEmailRef(selectedMessage),
    });
  };

  const unreadCount = useMemo(() => messages.filter((m) => !m.isRead).length, [messages]);
  const linkedCount = useMemo(
    () => messages.filter((m) => Boolean(findLinkedClaimForEmail(m, claims))).length,
    [messages, claims]
  );

  return (
    <div className="space-y-4">
      {/* Top Accounts & Quick Actions Strip */}
      <div className="bg-white border border-slate-200 rounded-md p-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Contas Conectadas — Gmail, Outlook 365 &amp; Outlook 2019 (IMAP)
            </h2>
            <p className="text-xs text-slate-500">
              Leia retornos de seguradoras, responda na mesma conversa, vincule anexos aos sinistros ou abra novos protocolos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenEmailSettings}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Configurar / Testar</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchAllInboxes(searchInput.trim() || undefined)}
              disabled={loading || !hasAnyAccount}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar caixas</span>
            </button>

            <button
              type="button"
              onClick={handleOpenComposeModal}
              disabled={!hasAnyAccount}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo E-mail</span>
            </button>
          </div>
        </div>

        {/* Account Rows */}
        <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Gmail Account Block */}
          <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-900">Gmail (Google Workspace)</span>
                <span className="text-slate-300">·</span>
                <span className={isGmailConnected ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                  {isGmailConnected ? 'Conectado' : 'Desconectado'}
                </span>
              </div>
              <p className="text-xs text-slate-600 truncate mt-0.5">
                {isGmailConnected
                  ? workspaceUserEmail
                  : 'Leitura da caixa, respostas, anexos e Google Drive'}
              </p>
            </div>
            {!isGmailConnected ? (
              <button
                type="button"
                onClick={() => void onSignInWorkspace()}
                className="h-9 px-3 bg-white hover:bg-slate-100 border border-[#747775] rounded text-xs font-medium text-[#1f1f1f] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.5 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.18 7.21 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.56c0 1.57.38 3.06 1.04 4.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.82 1.04 6.86l3.99 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                  />
                </svg>
                <span>Entrar com o Google</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignOutWorkspace}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 rounded whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Desconectar</span>
              </button>
            )}
          </div>

          {/* Outlook / Microsoft 365 Account Block */}
          <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-900">Outlook / Microsoft 365</span>
                <span className="text-slate-300">·</span>
                <span
                  className={
                    isOutlookConnected
                      ? 'text-emerald-700 font-medium'
                      : outlookConfig?.configured === false
                        ? 'text-amber-700 font-medium'
                        : 'text-slate-500'
                  }
                >
                  {isOutlookConnected
                    ? 'Conectado'
                    : outlookConfig?.configured === false
                      ? 'Aguardando credenciais'
                      : 'Desconectado'}
                </span>
              </div>
              <p className="text-xs text-slate-600 truncate mt-0.5">
                {isOutlookConnected
                  ? outlookSession?.email
                  : 'Microsoft Graph (Outlook.com, Hotmail ou Microsoft 365)'}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!isOutlookConnected ? (
                <>
                  {outlookConfig?.configured === false ? (
                    <button
                      type="button"
                      onClick={() => setShowOutlookSetup((v) => !v)}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded whitespace-nowrap"
                    >
                      <span>Configurar Outlook</span>
                      {showOutlookSetup ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void onSignInOutlook()}
                      className="h-9 px-3 bg-blue-700 hover:bg-blue-800 text-white rounded text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Conectar Outlook</span>
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onSignOutOutlook}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 rounded whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Desconectar</span>
                </button>
              )}
            </div>
          </div>

          {/* Outlook 2019 / Corporate IMAP & SMTP Account Block */}
          <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-md">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-900">Outlook 2019 / IMAP</span>
                <span className="text-slate-300">·</span>
                <span
                  className={
                    isCorpConnected
                      ? 'text-emerald-700 font-medium'
                      : corpMailConfig?.email
                        ? 'text-amber-700 font-medium'
                        : 'text-slate-500'
                  }
                >
                  {isCorpConnected
                    ? 'Conectado'
                    : corpMailConfig?.email
                      ? 'Informar senha'
                      : 'Não configurado'}
                </span>
              </div>
              <p className="text-xs text-slate-600 truncate mt-0.5">
                {corpMailConfig?.email
                  ? corpMailConfig.email
                  : 'Conta corporativa (Office 2019, Locaweb, cPanel)'}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenEmailSettings}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5 text-blue-700" />
              <span>{isCorpConnected ? 'Gerenciar / Testar' : 'Configurar'}</span>
            </button>
          </div>
        </div>

        {/* Expandable Microsoft Entra Setup Helper */}
        {showOutlookSetup && (
          <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3 text-xs text-slate-700">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-slate-900">
                Passo único para ativar Outlook / Microsoft 365 (gratuito no portal Microsoft Entra)
              </p>
              <button
                type="button"
                onClick={() => setShowOutlookSetup(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="Fechar instruções"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
              <li>
                Acesse o portal <strong>Microsoft Entra / Azure</strong> (Registro de Aplicativos) e crie um novo aplicativo com suporte a contas organizacionais e pessoais.
              </li>
              <li>
                Em <strong>Autenticação → Web → URIs de redirecionamento</strong>, cole a URL abaixo:
                <div className="mt-1.5 flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono text-[11px] text-slate-800 truncate">
                    {outlookConfig?.redirectUri || `${window.location.origin}/auth/outlook/callback`}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyRedirectUri()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 rounded font-medium text-slate-700 whitespace-nowrap"
                  >
                    {copiedRedirect ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedRedirect ? 'Copiado' : 'Copiar URL'}</span>
                  </button>
                </div>
              </li>
              <li>
                Em <strong>Certificados e segredos</strong>, crie um segredo de cliente e informe <code className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">MICROSOFT_CLIENT_ID</code> e <code className="font-mono bg-white px-1 py-0.5 border border-slate-200 rounded">MICROSOFT_CLIENT_SECRET</code> nas variáveis de ambiente (Secrets) do aplicativo.
              </li>
            </ol>
          </div>
        )}

        {errorBanner && (
          <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs text-red-800">
            <div className="flex items-start gap-2 flex-1 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="font-medium">{errorBanner}</p>
            </div>
            {errorBanner.toLowerCase().includes('gmail') && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {errorBanner.toLowerCase().includes('google cloud') && (
                  <a
                    href={GMAIL_API_ENABLE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-white hover:bg-blue-50 border border-blue-300 rounded whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ativar Gmail API no Google Cloud</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void onSignInWorkspace()}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded whitespace-nowrap"
                >
                  Reautorizar Gmail
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Split Inbox */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[620px]">
        {/* Left Column: Search, Filters & Message List */}
        <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
          {/* Toolbar */}
          <div className="p-3 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchAllInboxes(searchInput.trim() || undefined);
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Buscar por protocolo, seguradora, cliente ou assunto..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !hasAnyAccount}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Buscar
              </button>
            </form>

            {/* Provider + Status Segmented Filters */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-md">
                {(['all', 'gmail', 'outlook', 'imap'] as ProviderFilter[]).map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => setProviderFilter(prov)}
                    className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                      providerFilter === prov
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {prov === 'all'
                      ? 'Todos'
                      : prov === 'gmail'
                        ? 'Gmail'
                        : prov === 'outlook'
                          ? 'Outlook 365'
                          : 'IMAP 2019'}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 text-[11px]">
                {(
                  [
                    { id: 'all', label: `Tudo (${messages.length})` },
                    { id: 'unread', label: `Não lidos (${unreadCount})` },
                    { id: 'linked', label: `Vinculados (${linkedCount})` },
                    { id: 'unlinked', label: 'Sem vínculo' },
                  ] as Array<{ id: StatusFilter; label: string }>
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`px-2 py-1 rounded font-medium transition-colors whitespace-nowrap tabular-nums ${
                      statusFilter === st.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Messages List */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-200 max-h-[680px]">
            {!hasAnyAccount ? (
              <div className="p-8 text-center space-y-3">
                <Inbox className="w-8 h-8 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Nenhuma caixa de e-mail conectada
                  </p>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                    Conecte o Gmail acima, ative o Outlook 365 ou configure seu e-mail corporativo (Outlook 2019 / IMAP) em Configurações.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onSignInWorkspace()}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Conectar Gmail</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenEmailSettings}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Configurar Outlook 2019 / IMAP</span>
                  </button>
                </div>
              </div>
            ) : loading && messages.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="space-y-2 animate-pulse">
                    <div className="flex justify-between gap-2">
                      <div className="h-3.5 w-36 bg-slate-200 rounded" />
                      <div className="h-3 w-16 bg-slate-100 rounded" />
                    </div>
                    <div className="h-3.5 w-3/4 bg-slate-200 rounded" />
                    <div className="h-3 w-full bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">Nenhum e-mail encontrado</p>
                <p className="text-xs text-slate-500">
                  Ajuste os filtros ou clique em Buscar para consultar mensagens mais antigas na caixa conectada.
                </p>
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const key = `${msg.provider}:${msg.id}`;
                const isSelected = selectedMessage
                  ? `${selectedMessage.provider}:${selectedMessage.id}` === key
                  : false;
                const claimMatch = findLinkedClaimForEmail(msg, claims);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedKey(key)}
                    className={`w-full text-left px-4 py-3 transition-colors block ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs truncate ${
                          !msg.isRead ? 'font-bold text-slate-950' : 'font-medium text-slate-800'
                        }`}
                      >
                        {msg.direction === 'outbound' ? `Para: ${msg.to || msg.fromName}` : msg.fromName}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                        {formatDateTimeBR(msg.receivedAt)}
                      </span>
                    </div>

                    <p
                      className={`text-xs truncate mt-0.5 ${
                        !msg.isRead ? 'font-semibold text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      {msg.subject}
                    </p>

                    <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{msg.snippet}</p>

                    {/* Clean unboxed typographic metadata */}
                    <div className="flex items-center flex-wrap gap-1.5 mt-1.5 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-700">
                        {getEmailProviderLabel(msg.provider)}
                      </span>
                      {!msg.isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-blue-700">Não lido</span>
                        </>
                      )}
                      {msg.hasAttachments && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-slate-600 tabular-nums">
                            <Paperclip className="w-3 h-3" />
                            {msg.attachments.length} anexo{msg.attachments.length > 1 ? 's' : ''}
                          </span>
                        </>
                      )}
                      {claimMatch && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-semibold text-emerald-700">
                            {claimMatch.protocol}
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Message Reader, Claim Linking, Attachments & Quick Reply */}
        <div className="lg:col-span-7 flex flex-col bg-white">
          {!selectedMessage ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-slate-500">
              <Mail className="w-8 h-8 text-slate-300 mb-2" />
              <p className="text-sm font-medium text-slate-700">
                Selecione um e-mail na lista ao lado
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Você poderá ler a conversa completa, baixar anexos, vincular a um sinistro ou responder diretamente.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col divide-y divide-slate-200">
              {/* Message Header */}
              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-700">
                      {getEmailProviderLabel(selectedMessage.provider)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedMessage.direction === 'outbound' ? 'Enviado' : 'Recebido'}</span>
                  </div>
                  <span className="font-mono tabular-nums">
                    {formatDateTimeBR(selectedMessage.receivedAt)}
                  </span>
                </div>

                <h3 className="font-display font-bold text-base text-slate-900 leading-snug">
                  {selectedMessage.subject}
                </h3>

                <div className="text-xs text-slate-600 space-y-0.5">
                  <p>
                    <span className="text-slate-400">De:</span>{' '}
                    <span className="font-medium text-slate-900">{selectedMessage.fromName}</span>{' '}
                    {selectedMessage.fromEmail && (
                      <span className="font-mono text-[11px] text-slate-500">
                        &lt;{selectedMessage.fromEmail}&gt;
                      </span>
                    )}
                  </p>
                  {selectedMessage.to && (
                    <p className="truncate">
                      <span className="text-slate-400">Para:</span>{' '}
                      <span className="text-slate-700">{selectedMessage.to}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* Claim Linkage & Open Claim Action Strip */}
              <div className="px-5 py-3.5 bg-slate-50 space-y-2.5">
                {linkedClaim ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs">
                        <Link2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span className="font-semibold text-emerald-800">Vinculado ao sinistro</span>
                        <span className="font-mono font-bold text-slate-900">
                          {linkedClaim.protocol}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5 truncate">
                        {linkedClaim.clientName} · {linkedClaim.insurer} · {linkedClaim.stage}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectClaim(linkedClaim)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-200 hover:bg-slate-100 rounded-md whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Abrir sinistro</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUnlinkEmailFromClaim(
                            linkedClaim.id,
                            selectedMessage.id,
                            selectedMessage.provider
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 rounded-md whitespace-nowrap"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        <span>Desvincular</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {suggestedClaims.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-600">
                          Sinistro sugerido automaticamente para este e-mail:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {suggestedClaims.map(({ claim, reason }) => (
                            <button
                              key={claim.id}
                              type="button"
                              onClick={() =>
                                onLinkEmailToClaim(claim.id, toClaimEmailRef(selectedMessage))
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-md text-slate-800 transition-colors"
                            >
                              <Link2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span className="font-mono font-semibold">{claim.protocol}</span>
                              <span className="text-slate-400">·</span>
                              <span className="truncate max-w-[160px]">{claim.clientName}</span>
                              <span className="text-[11px] text-slate-500">({reason})</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Selecionar sinistro para vincular"
                        value={manualLinkClaimId}
                        onChange={(e) => setManualLinkClaimId(e.target.value)}
                        className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="">Vincular manualmente a um sinistro do Kanban...</option>
                        {claims.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.protocol} — {c.clientName} ({c.insurer})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={!manualLinkClaimId}
                        onClick={() => {
                          if (!manualLinkClaimId) return;
                          onLinkEmailToClaim(manualLinkClaimId, toClaimEmailRef(selectedMessage));
                          setManualLinkClaimId('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 rounded-md disabled:opacity-40 whitespace-nowrap"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Vincular</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleCreateClaimFromSelected}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Abrir sinistro deste e-mail</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Message Body (Safe Text Rendering — zero raw HTML injection) */}
              <div className="p-5 flex-1 overflow-y-auto max-h-[320px]">
                <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words font-sans">
                  {selectedMessage.bodyText || selectedMessage.snippet || '(Mensagem sem conteúdo de texto)'}
                </div>
              </div>

              {/* Attachments Strip */}
              {selectedMessage.attachments.length > 0 && (
                <div className="px-5 py-3 bg-slate-50/70 space-y-2">
                  <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Anexos ({selectedMessage.attachments.length})
                    </span>
                  </p>
                  <div className="space-y-1.5">
                    {selectedMessage.attachments.map((att) => {
                      const dlKey = `dl:${selectedMessage.id}:${att.id}`;
                      const driveKey = `drive:${selectedMessage.id}:${att.id}`;
                      return (
                        <div
                          key={att.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-md text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 truncate">{att.name}</p>
                            {att.size ? (
                              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                                {formatEmailSize(att.size)}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={busyAttachmentKey !== null}
                              onClick={() => void handleDownloadAttachment(selectedMessage, att)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded whitespace-nowrap disabled:opacity-50"
                            >
                              <Download className="w-3 h-3" />
                              <span>{busyAttachmentKey === dlKey ? 'Baixando...' : 'Baixar'}</span>
                            </button>
                            {linkedClaim && (
                              <button
                                type="button"
                                disabled={busyAttachmentKey !== null}
                                onClick={() =>
                                  void handleSaveAttachmentToDrive(
                                    selectedMessage,
                                    att,
                                    linkedClaim
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded whitespace-nowrap disabled:opacity-50"
                              >
                                <HardDrive className="w-3 h-3" />
                                <span>
                                  {busyAttachmentKey === driveKey
                                    ? 'Salvando...'
                                    : 'Salvar no Drive'}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Reply Box */}
              <div className="p-4 bg-white space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <Reply className="w-3.5 h-3.5 text-slate-500" />
                    <span>Responder mensagem</span>
                  </span>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">Enviar por:</span>
                    <select
                      aria-label="Selecionar conta de envio da resposta"
                      value={replyProvider}
                      onChange={(e) => setReplyProvider(e.target.value as EmailProvider)}
                      className="px-2 py-1 text-xs bg-slate-50 border border-slate-200 rounded text-slate-800 font-medium"
                    >
                      <option value="gmail" disabled={!isGmailConnected}>
                        Gmail {isGmailConnected ? `(${workspaceUserEmail})` : '(desconectado)'}
                      </option>
                      <option value="outlook" disabled={!isOutlookConnected}>
                        Outlook 365 {isOutlookConnected ? `(${outlookSession?.email})` : '(desconectado)'}
                      </option>
                      <option value="imap" disabled={!isCorpConnected}>
                        Outlook 2019 / SMTP {isCorpConnected ? `(${corpMailConfig?.email})` : '(não configurado)'}
                      </option>
                    </select>
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Digite sua resposta para a seguradora, oficina ou cliente..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    {linkedClaim
                      ? `Esta resposta será registrada automaticamente no histórico de ${linkedClaim.protocol}.`
                      : 'Você revisará destinatário e assunto antes do envio.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleRequestReplyConfirmation}
                    disabled={!replyBody.trim() || !hasAnyAccount}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-40 whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Revisar e responder</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* New Email Compose Modal */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setComposeOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-md shadow-xl max-w-xl w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="font-display font-bold text-base text-slate-900">Novo E-mail</h3>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded"
                aria-label="Fechar compositor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Conta remetente
                  </label>
                  <select
                    value={composeProvider}
                    onChange={(e) => setComposeProvider(e.target.value as EmailProvider)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                  >
                    <option value="gmail" disabled={!isGmailConnected}>
                      Gmail {isGmailConnected ? `(${workspaceUserEmail})` : '(desconectado)'}
                    </option>
                    <option value="outlook" disabled={!isOutlookConnected}>
                      Outlook 365 {isOutlookConnected ? `(${outlookSession?.email})` : '(desconectado)'}
                    </option>
                    <option value="imap" disabled={!isCorpConnected}>
                      Outlook 2019 / SMTP {isCorpConnected ? `(${corpMailConfig?.email})` : '(não configurado)'}
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vincular ao sinistro (opcional)
                  </label>
                  <select
                    value={composeLinkClaimId}
                    onChange={(e) => setComposeLinkClaimId(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                  >
                    <option value="">Sem vínculo</option>
                    {claims.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.protocol} — {c.clientName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Para</label>
                <input
                  type="email"
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="sinistros@seguradora.com.br"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Assunto</label>
                <input
                  type="text"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Assunto da mensagem"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mensagem</label>
                <textarea
                  rows={6}
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Escreva a mensagem..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRequestComposeConfirmation}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Revisar e enviar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Send Confirmation Dialog */}
      {pendingSend && (
        <div
          className="fixed inset-0 z-[60] bg-slate-900/55 flex items-center justify-center p-4"
          onClick={() => !sending && setPendingSend(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-md shadow-2xl max-w-md w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-slate-900">
                Confirmar envio de e-mail
              </h3>
              <p className="text-xs text-slate-600">
                Verifique os dados abaixo antes de disparar o e-mail real pela sua conta conectada.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-1.5 text-xs">
              <p>
                <span className="text-slate-500">Provedor:</span>{' '}
                <span className="font-semibold text-slate-900">
                  {pendingSend.provider === 'gmail'
                    ? `Gmail (${workspaceUserEmail || 'Google'})`
                    : pendingSend.provider === 'imap'
                      ? `Outlook 2019 / SMTP (${corpMailConfig?.email || 'Corporativo'})`
                      : `Outlook 365 (${outlookSession?.email || 'Microsoft 365'})`}
                </span>
              </p>
              <p>
                <span className="text-slate-500">Para:</span>{' '}
                <span className="font-mono text-slate-900">{pendingSend.to}</span>
              </p>
              <p>
                <span className="text-slate-500">Assunto:</span>{' '}
                <span className="font-medium text-slate-900">{pendingSend.subject}</span>
              </p>
              <div className="pt-1.5 mt-1.5 border-t border-slate-200 text-[11px] text-slate-600 whitespace-pre-wrap max-h-32 overflow-y-auto">
                {pendingSend.bodyText}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={sending}
                onClick={() => setPendingSend(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleConfirmSend()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Enviando...' : 'Confirmar envio'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
