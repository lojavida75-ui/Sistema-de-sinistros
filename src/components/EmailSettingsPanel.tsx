import { useEffect, useState } from 'react';
import {
  Mail,
  Server,
  CheckCircle2,
  AlertCircle,
  Send,
  Save,
  Trash2,
  FlaskConical,
  Download,
  Copy,
  Check,
  LogOut,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import {
  CORP_MAIL_PRESETS,
  clearCorpMailConfig,
  saveCorpMailConfig,
  sendCorpMailTestEmail,
  testCorpMailConnection,
  type CorpMailConfig,
  type CorpMailPreset,
  type CorpMailTestResult,
} from '../services/corporateMail';
import { GMAIL_API_ENABLE_URL, listGmailMessages } from '../services/googleWorkspace';
import {
  getOutlookConfig,
  listOutlookMessages,
  type OutlookConfigInfo,
  type OutlookUserSession,
} from '../services/outlookMail';
import { downloadOutlook2019EmlDraft } from '../services/emailHelpers';
import { formatDateTimeBR } from '../utils/storage';

interface EmailSettingsPanelProps {
  corpConfig: CorpMailConfig | null;
  onCorpConfigChange: (next: CorpMailConfig) => void;
  workspaceUserEmail: string | null;
  workspaceToken: string | null;
  outlookSession: OutlookUserSession | null;
  onSignInWorkspace: () => Promise<string | null>;
  onSignOutWorkspace: () => void;
  onSignInOutlook: () => Promise<OutlookUserSession | null>;
  onSignOutOutlook: () => void;
  onNotify: (msg: string) => void;
  onOpenEmlSettings?: () => void;
}

export function EmailSettingsPanel({
  corpConfig,
  onCorpConfigChange,
  workspaceUserEmail,
  workspaceToken,
  outlookSession,
  onSignInWorkspace,
  onSignOutWorkspace,
  onSignInOutlook,
  onSignOutOutlook,
  onNotify,
  onOpenEmlSettings,
}: EmailSettingsPanelProps) {
  const [displayName, setDisplayName] = useState('Dilamar Corretora — Sinistros');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState(993);
  const [imapSecure, setImapSecure] = useState(true);
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState(465);
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [outlook2019DraftsEnabled, setOutlook2019DraftsEnabled] = useState(true);
  const [activePresetHint, setActivePresetHint] = useState<string | null>(null);

  // Action states
  const [saving, setSaving] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [testResult, setTestResult] = useState<CorpMailTestResult | null>(null);
  const [testError, setTestError] = useState<string | null>(null);

  // Test email modal
  const [testSendOpen, setTestSendOpen] = useState(false);
  const [testSendTo, setTestSendTo] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Gmail & Outlook 365 tests
  const [gmailTestStatus, setGmailTestStatus] = useState<{
    busy: boolean;
    ok?: boolean;
    message?: string;
  }>({ busy: false });
  const [outlookTestStatus, setOutlookTestStatus] = useState<{
    busy: boolean;
    ok?: boolean;
    message?: string;
  }>({ busy: false });
  const [outlookConfig, setOutlookConfig] = useState<OutlookConfigInfo | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);

  useEffect(() => {
    void getOutlookConfig()
      .then((cfg) => setOutlookConfig(cfg))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!corpConfig) return;
    setDisplayName(corpConfig.displayName || 'Dilamar Corretora — Sinistros');
    setEmail(corpConfig.email || '');
    setUsername(corpConfig.username || '');
    setImapHost(corpConfig.imapHost || '');
    setImapPort(corpConfig.imapPort || 993);
    setImapSecure(corpConfig.imapSecure);
    setSmtpHost(corpConfig.smtpHost || '');
    setSmtpPort(corpConfig.smtpPort || 465);
    setSmtpSecure(corpConfig.smtpSecure);
    setOutlook2019DraftsEnabled(corpConfig.outlook2019DraftsEnabled);
    if (corpConfig.lastTestResult) setTestResult(corpConfig.lastTestResult);
  }, [corpConfig]);

  const applyPreset = (preset: CorpMailPreset) => {
    const emailDomain = email.includes('@') ? email.split('@')[1].trim() : '';
    const resolvedImap =
      preset.id === 'cpanel' && emailDomain ? `mail.${emailDomain}` : preset.imapHost;
    const resolvedSmtp =
      preset.id === 'cpanel' && emailDomain ? `mail.${emailDomain}` : preset.smtpHost;

    setImapHost(resolvedImap);
    setImapPort(preset.imapPort);
    setImapSecure(preset.imapSecure);
    setSmtpHost(resolvedSmtp);
    setSmtpPort(preset.smtpPort);
    setSmtpSecure(preset.smtpSecure);
    setActivePresetHint(preset.hint);
  };

  const currentFormPayload = () => ({
    displayName: displayName.trim() || 'Sinistros Corretora',
    email: email.trim(),
    username: username.trim() || email.trim(),
    password: password.trim() || undefined,
    imapHost: imapHost.trim(),
    imapPort: Number(imapPort) || 993,
    imapSecure,
    smtpHost: smtpHost.trim(),
    smtpPort: Number(smtpPort) || 465,
    smtpSecure,
    outlook2019DraftsEnabled,
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setTestError(null);
    try {
      const saved = await saveCorpMailConfig(currentFormPayload());
      onCorpConfigChange(saved);
      setPassword('');
      onNotify('Configurações de E-mail (Outlook 2019 / IMAP & SMTP) salvas com sucesso.');
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Erro ao salvar configuração.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setTestError(null);
    setTestResult(null);
    try {
      const res = await testCorpMailConnection(currentFormPayload());
      setTestResult(res);
      if (res.ok) {
        onNotify('Teste IMAP e SMTP aprovado! Conexão funcionando.');
      } else {
        onNotify('O teste encontrou uma falha em IMAP ou SMTP — veja os detalhes abaixo.');
      }
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Erro ao executar teste de conexão.');
    } finally {
      setTestingConn(false);
    }
  };

  const handleConfirmTestSend = async () => {
    setSendingTestEmail(true);
    setTestError(null);
    try {
      const recipient = testSendTo.trim() || email.trim();
      const res = await sendCorpMailTestEmail({
        ...currentFormPayload(),
        testTo: recipient,
      });
      setTestSendOpen(false);
      onNotify(`E-mail de teste enviado para ${res.to}! Verifique seu Outlook 2019.`);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Falha ao enviar e-mail de teste.');
      setTestSendOpen(false);
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleClearConfig = async () => {
    try {
      const cleared = await clearCorpMailConfig();
      onCorpConfigChange(cleared);
      setEmail('');
      setUsername('');
      setPassword('');
      setImapHost('');
      setSmtpHost('');
      setTestResult(null);
      setTestError(null);
      onNotify('Configuração IMAP / SMTP removida.');
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Erro ao limpar configuração.');
    }
  };

  const handleTestOutlook2019Draft = () => {
    downloadOutlook2019EmlDraft({
      to: email.trim() || 'sinistros@seguradora.com.br',
      subject: 'Teste de Rascunho — SinistroFlow no Microsoft Outlook 2019',
      bodyText: [
        'Olá!',
        '',
        'Se este e-mail abriu em modo de edição pronto para envio no seu Microsoft Office Outlook 2019 Professional Plus, o recurso de rascunhos locais (.eml) está funcionando perfeitamente no seu computador.',
        '',
        'Ao abrir sinistros ou enviar cobranças, os formulários PDF preenchidos já virão anexados automaticamente.',
      ].join('\n'),
      fileName: 'teste_outlook_2019_sinistroflow.eml',
    });
    onNotify('Arquivo de teste .eml baixado — dê um duplo clique para abrir no Outlook 2019.');
  };

  const handleTestGmail = async (forceReauth = false) => {
    setGmailTestStatus({ busy: true });
    const start = Date.now();
    try {
      const token = forceReauth
        ? await onSignInWorkspace()
        : workspaceToken || (await onSignInWorkspace());
      if (!token) {
        setGmailTestStatus({ busy: false, ok: false, message: 'Login Google cancelado.' });
        return;
      }
      const msgs = await listGmailMessages(token, { maxResults: 5 });
      setGmailTestStatus({
        busy: false,
        ok: true,
        message: `Gmail conectado e leitura OK (${msgs.length} mensagens recentes lidas em ${
          Date.now() - start
        } ms).`,
      });
    } catch (err) {
      setGmailTestStatus({
        busy: false,
        ok: false,
        message: err instanceof Error ? err.message : 'Falha ao testar Gmail.',
      });
    }
  };

  const handleTestOutlook365 = async () => {
    setOutlookTestStatus({ busy: true });
    const start = Date.now();
    try {
      const session = outlookSession || (await onSignInOutlook());
      if (!session) {
        setOutlookTestStatus({ busy: false, ok: false, message: 'Login Outlook cancelado.' });
        return;
      }
      const msgs = await listOutlookMessages(session.sessionToken, { top: 5 });
      setOutlookTestStatus({
        busy: false,
        ok: true,
        message: `Outlook 365 conectado e leitura OK (${msgs.length} mensagens recentes lidas em ${
          Date.now() - start
        } ms).`,
      });
    } catch (err) {
      setOutlookTestStatus({
        busy: false,
        ok: false,
        message: err instanceof Error ? err.message : 'Falha ao testar Outlook 365.',
      });
    }
  };

  const handleCopyOutlookUri = async () => {
    const uri = outlookConfig?.redirectUri || `${window.location.origin}/auth/outlook/callback`;
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      onNotify(`URL de retorno: ${uri}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Outlook 2019 Professional Plus / Corporate IMAP & SMTP */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-blue-700 shrink-0" />
              <h3 className="font-display font-bold text-sm text-slate-900">
                Microsoft Outlook 2019 Professional Plus / E-mail Corporativo (IMAP &amp; SMTP)
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
              Configure aqui a mesma conta de e-mail usada no seu <strong>Outlook 2019</strong> (domínio próprio em Locaweb, HostGator, cPanel, KingHost, Titan, UOL Host, Zoho, Umbler etc.) para sincronizar leitura e envio na Central de E-mails, ou ative a geração de rascunhos <code className="font-mono">.eml</code> para abrir direto no Outlook 2019 instalado no Windows.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <span className="text-slate-500">Status:</span>
            <span
              className={`font-semibold ${
                corpConfig?.configured ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {corpConfig?.configured
                ? `Ativo (${corpConfig.email})`
                : corpConfig?.email && !corpConfig.hasPassword
                  ? 'Aguardando senha na sessão'
                  : 'Não configurado'}
            </span>
          </div>
        </div>

        {/* Provider Quick Presets */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-700">
            Preenchimento rápido por provedor de hospedagem:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {CORP_MAIL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
          {activePresetHint && (
            <p className="text-[11px] text-blue-800">{activePresetHint}</p>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Account Credentials */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nome de exibição (Remetente)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Dilamar Corretora — Sinistros"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Endereço de E-mail
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sinistros@suacorretora.com.br"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Usuário de login (opcional)
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Igual ao e-mail se vazio"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Senha / Senha de aplicativo
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  corpConfig?.hasPassword
                    ? '•••••••• (já salva na sessão — digite só p/ trocar)'
                    : 'Digite a senha do e-mail'
                }
                autoComplete="new-password"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              />
            </div>
          </div>

          {/* IMAP & SMTP Servers Side by Side */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* IMAP Box */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
              <p className="text-xs font-semibold text-slate-900">
                Servidor de Entrada — IMAP (Leitura sincronizada com Outlook 2019)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Host IMAP
                  </label>
                  <input
                    type="text"
                    value={imapHost}
                    onChange={(e) => setImapHost(e.target.value)}
                    placeholder="Ex: mail.suacorretora.com.br"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Porta IMAP
                  </label>
                  <select
                    value={imapPort}
                    onChange={(e) => {
                      const p = Number(e.target.value);
                      setImapPort(p);
                      setImapSecure(p === 993);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900"
                  >
                    <option value={993}>993 (SSL/TLS)</option>
                    <option value={143}>143 (STARTTLS)</option>
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={imapSecure}
                  onChange={(e) => setImapSecure(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Usar SSL/TLS direto na conexão IMAP (recomendado na porta 993)</span>
              </label>
            </div>

            {/* SMTP Box */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
              <p className="text-xs font-semibold text-slate-900">
                Servidor de Saída — SMTP (Envio de aberturas, respostas e cobranças)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Host SMTP
                  </label>
                  <input
                    type="text"
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="Ex: mail.suacorretora.com.br"
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Porta SMTP
                  </label>
                  <select
                    value={smtpPort}
                    onChange={(e) => {
                      const p = Number(e.target.value);
                      setSmtpPort(p);
                      setSmtpSecure(p === 465);
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900"
                  >
                    <option value={465}>465 (SSL/TLS)</option>
                    <option value={587}>587 (STARTTLS)</option>
                    <option value={2525}>2525 (Alt)</option>
                    <option value={25}>25 (Padrão)</option>
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={smtpSecure}
                  onChange={(e) => setSmtpSecure(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Usar SSL/TLS direto na conexão SMTP (marcado para 465, desmarcado para 587)</span>
              </label>
            </div>
          </div>

          {/* Outlook 2019 Desktop (.eml draft) Toggle + Test */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer max-w-2xl">
              <input
                type="checkbox"
                checked={outlook2019DraftsEnabled}
                onChange={(e) => setOutlook2019DraftsEnabled(e.target.checked)}
                className="rounded border-slate-300 mt-0.5"
              />
              <span>
                <strong>Ativar botão &ldquo;Abrir rascunho no Outlook 2019 (.eml)&rdquo;</strong> na
                abertura de sinistros e nas cobranças — baixa o e-mail pronto (com formulários PDF já
                anexados) para abrir direto em modo edição no Microsoft Office 2019 Professional Plus.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenEmlSettings && (
                <button
                  type="button"
                  onClick={onOpenEmlSettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md whitespace-nowrap"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Editar padrão dos e-mails .eml</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleTestOutlook2019Draft}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-blue-700" />
                <span>Testar rascunho no Outlook 2019</span>
              </button>
            </div>
          </div>

          {/* Security Note */}
          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>
              A senha fica protegida apenas na memória do servidor (nunca gravada em texto no navegador). Para manter a senha ativa mesmo após reinícios do servidor, você também pode defini-la nas variáveis de ambiente (<code className="font-mono">CORP_MAIL_PASS</code>).
            </span>
          </p>

          {/* Action Buttons Row (Test Connection, Send Test Email, Save, Clear) */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testingConn}
                onClick={() => void handleTestConnection()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md disabled:opacity-50 whitespace-nowrap"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>{testingConn ? 'Testando IMAP e SMTP...' : 'Testar Conexão (IMAP & SMTP)'}</span>
              </button>

              <button
                type="button"
                disabled={sendingTestEmail || !email.trim() || !smtpHost.trim()}
                onClick={() => {
                  setTestSendTo(email.trim());
                  setTestSendOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-md disabled:opacity-40 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar E-mail de Teste</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {corpConfig?.email && (
                <button
                  type="button"
                  onClick={() => void handleClearConfig()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-md whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover conta</span>
                </button>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-50 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Salvando...' : 'Salvar Configuração'}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Detailed Test Result Diagnostics */}
        {testError && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{testError}</span>
          </div>
        )}

        {testResult && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div
              className={`p-3.5 rounded-md border text-xs space-y-1 ${
                testResult.imap.ok
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  {testResult.imap.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-700" />
                  )}
                  <span>IMAP (Recebimento): {testResult.imap.ok ? 'Aprovado' : 'Falhou'}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {testResult.imap.latencyMs} ms
                </span>
              </div>
              {testResult.imap.ok ? (
                <p className="text-[11px] tabular-nums">
                  Caixa INBOX acessível com {testResult.imap.messageCount ?? 0} mensagem(ns). Testado em{' '}
                  {formatDateTimeBR(testResult.testedAt)}.
                </p>
              ) : (
                <p className="text-[11px] break-words">{testResult.imap.error}</p>
              )}
            </div>

            <div
              className={`p-3.5 rounded-md border text-xs space-y-1 ${
                testResult.smtp.ok
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  {testResult.smtp.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-700" />
                  )}
                  <span>SMTP (Envio): {testResult.smtp.ok ? 'Aprovado' : 'Falhou'}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {testResult.smtp.latencyMs} ms
                </span>
              </div>
              {testResult.smtp.ok ? (
                <p className="text-[11px]">
                  Autenticação SMTP validada e pronta para enviar aberturas e cobranças.
                </p>
              ) : (
                <p className="text-[11px] break-words">{testResult.smtp.error}</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Gmail & Outlook 365 Quick Connection + Test Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Gmail Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">
                Gmail (Google Workspace)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {workspaceToken && workspaceUserEmail
                  ? `Conectado como ${workspaceUserEmail}`
                  : 'Integração nativa 1-clique para leitura, envio e Google Drive.'}
              </p>
            </div>
            <span
              className={`text-xs font-semibold ${
                workspaceToken ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {workspaceToken ? 'Conectado' : 'Desconectado'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!workspaceToken ? (
              <button
                type="button"
                onClick={() => void onSignInWorkspace()}
                className="px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
              >
                Entrar com o Google
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={gmailTestStatus.busy}
                  onClick={() => void handleTestGmail(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Reautorizar Gmail</span>
                </button>
                <button
                  type="button"
                  onClick={onSignOutWorkspace}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 rounded-md"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Desconectar</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={gmailTestStatus.busy}
              onClick={() => void handleTestGmail(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md disabled:opacity-50"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>{gmailTestStatus.busy ? 'Testando Gmail...' : 'Testar Gmail'}</span>
            </button>
          </div>

          {gmailTestStatus.message && (
            <div className="space-y-2">
              <p
                className={`text-xs ${
                  gmailTestStatus.ok ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {gmailTestStatus.message}
              </p>
              {!gmailTestStatus.ok &&
                gmailTestStatus.message.toLowerCase().includes('google cloud') && (
                  <a
                    href={GMAIL_API_ENABLE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ativar Gmail API no Google Cloud</span>
                  </a>
                )}
            </div>
          )}
        </div>

        {/* Outlook 365 Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">
                Outlook.com / Microsoft 365 (Nuvem)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {outlookSession
                  ? `Conectado como ${outlookSession.email}`
                  : outlookConfig?.configured === false
                    ? 'Aguardando MICROSOFT_CLIENT_ID e MICROSOFT_CLIENT_SECRET nas variáveis de ambiente.'
                    : 'Login oficial Microsoft Graph para Outlook.com, Hotmail e Microsoft 365.'}
              </p>
            </div>
            <span
              className={`text-xs font-semibold ${
                outlookSession
                  ? 'text-emerald-700'
                  : outlookConfig?.configured === false
                    ? 'text-amber-700'
                    : 'text-slate-500'
              }`}
            >
              {outlookSession
                ? 'Conectado'
                : outlookConfig?.configured === false
                  ? 'Pendente Azure'
                  : 'Desconectado'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!outlookSession ? (
              <button
                type="button"
                disabled={outlookConfig?.configured === false}
                onClick={() => void onSignInOutlook()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-40"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Conectar Outlook 365</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignOutOutlook}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 bg-white border border-slate-200 rounded-md"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Desconectar</span>
              </button>
            )}

            <button
              type="button"
              disabled={outlookTestStatus.busy || outlookConfig?.configured === false}
              onClick={() => void handleTestOutlook365()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md disabled:opacity-40"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>{outlookTestStatus.busy ? 'Testando Outlook...' : 'Testar Outlook 365'}</span>
            </button>
          </div>

          {outlookConfig?.configured === false && (
            <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
              <code className="flex-1 px-2 py-1 bg-slate-50 border border-slate-200 rounded font-mono text-[11px] text-slate-700 truncate">
                {outlookConfig.redirectUri}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyOutlookUri()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-200 hover:bg-slate-50 rounded text-slate-700 whitespace-nowrap"
              >
                {copiedUri ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                <span>{copiedUri ? 'Copiado' : 'Copiar Callback'}</span>
              </button>
            </div>
          )}

          {outlookTestStatus.message && (
            <p
              className={`text-xs ${
                outlookTestStatus.ok ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {outlookTestStatus.message}
            </p>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal for Sending Real Test Email */}
      {testSendOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => !sendingTestEmail && setTestSendOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-md shadow-2xl max-w-md w-full p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h4 className="font-display font-bold text-base text-slate-900">
                Confirmar envio de e-mail de teste
              </h4>
              <p className="text-xs text-slate-600 mt-1">
                Enviaremos uma mensagem de teste real via SMTP ({smtpHost}:{smtpPort}) para validar a entrega na sua caixa do Outlook 2019.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Destinatário do teste
              </label>
              <input
                type="email"
                value={testSendTo}
                onChange={(e) => setTestSendTo(e.target.value)}
                placeholder="seuemail@corretora.com.br"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={sendingTestEmail}
                onClick={() => setTestSendOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={sendingTestEmail || !testSendTo.trim().includes('@')}
                onClick={() => void handleConfirmTestSend()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingTestEmail ? 'Enviando teste...' : 'Confirmar e enviar teste'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
