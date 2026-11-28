import { EXTENSION_VERSION } from './sharedBlueprints';

export function getManifestAndPopupExtensionFiles(
  normalizedOrigin: string
): Record<string, string> {
  const cleanOriginPattern = `${normalizedOrigin.replace(/\/$/, '')}/*`;
  const alreadyCovered =
    /^https:\/\/[^/]+\.run\.app\/\*$/i.test(cleanOriginPattern) ||
    /^http:\/\/localhost(?::\d+)?\/\*$/i.test(cleanOriginPattern);

  const hostPermissions = [
    'https://web.whatsapp.com/*',
    ...(alreadyCovered ? [] : [cleanOriginPattern]),
    'https://*.run.app/*',
    'http://localhost/*',
  ];
  const crmMatches = [
    ...(alreadyCovered ? [] : [cleanOriginPattern]),
    'https://*.run.app/*',
    'http://localhost/*',
  ];

  const manifestJson = JSON.stringify(
    {
      manifest_version: 3,
      name: 'SinistroFlow — Mini CRM WhatsApp Web',
      version: EXTENSION_VERSION,
      description:
        'Mini CRM modular ultra leve no WhatsApp Web Business com Arquivador Automático de Arquivos local para Windows (SQLite + Native Messaging), proteção anti-colisão por telefone, cache LRU, Baixar Mídias HD e Modo Silêncio de Áudio 0ms.',
      permissions: ['activeTab', 'storage', 'alarms', 'notifications', 'nativeMessaging'],
      host_permissions: hostPermissions,
      background: {
        service_worker: 'background/index.js',
      },
      icons: {
        '16': 'icons/icon-16.png',
        '48': 'icons/icon-48.png',
        '128': 'icons/icon-128.png',
      },
      action: {
        default_popup: 'popup.html',
        default_title: 'SinistroFlow Mini CRM',
        default_icon: {
          '16': 'icons/icon-16.png',
          '48': 'icons/icon-48.png',
          '128': 'icons/icon-128.png',
        },
      },
      content_scripts: [
        {
          matches: ['https://web.whatsapp.com/*'],
          js: [
            'shared/constants.js',
            'shared/utils.js',
            'shared/matching.js',
            'content/wa-dom-adapter.js',
            'content/audio-shield.js',
            'content/media-zip.js',
            'content/archiver-worker.js',
            'content/main.js',
          ],
          css: ['styles.css'],
          run_at: 'document_idle',
        },
        {
          matches: ['https://web.whatsapp.com/*'],
          js: ['wa-page-bridge.js'],
          run_at: 'document_start',
          world: 'MAIN',
        },
        {
          matches: crmMatches,
          js: ['sinistroflow-bridge.js'],
          run_at: 'document_idle',
        },
      ],
    },
    null,
    2
  );

  const sinistroflowBridgeJs = `(function () {
  'use strict';

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;
    if (!event.data || typeof event.data !== 'object') return;

    if (event.data.type === 'SINISTROFLOW_CRM_CLAIMS_SYNC') {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(
          {
            type: 'SF_PUSH_CLAIMS',
            origin: window.location.origin,
            claims: Array.isArray(event.data.claims) ? event.data.claims : [],
            updatedAt: event.data.updatedAt || new Date().toISOString(),
          },
          () => {
            void (chrome.runtime && chrome.runtime.lastError);
          }
        );
      }
      return;
    }

    if (event.data.type === 'SINISTROFLOW_ARCHIVER_REQ' && event.data.reqId) {
      const reqId = String(event.data.reqId);
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        window.postMessage(
          {
            type: 'SINISTROFLOW_ARCHIVER_RES',
            reqId,
            response: { ok: false, error: 'Runtime da extensão indisponível.' },
          },
          window.location.origin
        );
        return;
      }
      try {
        chrome.runtime.sendMessage(
          {
            type: 'SF_ARCHIVER_ACTION',
            action: event.data.action || '',
            payload: event.data.payload || {},
          },
          (response) => {
            const err =
              chrome.runtime && chrome.runtime.lastError
                ? chrome.runtime.lastError.message
                : '';
            window.postMessage(
              {
                type: 'SINISTROFLOW_ARCHIVER_RES',
                reqId,
                response: err
                  ? { ok: false, error: err }
                  : response || { ok: false, error: 'Sem resposta.' },
              },
              window.location.origin
            );
          }
        );
      } catch (e) {
        window.postMessage(
          {
            type: 'SINISTROFLOW_ARCHIVER_RES',
            reqId,
            response: { ok: false, error: e && e.message ? e.message : String(e) },
          },
          window.location.origin
        );
      }
    }
  });

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message && message.type === 'SF_BRIDGE_CLAIM_EVENT' && message.event) {
        window.postMessage(
          {
            type: 'SINISTROFLOW_EXTENSION_CLAIM_EVENT',
            event: message.event,
          },
          window.location.origin
        );
        sendResponse({ ok: true });
        return true;
      }
      return false;
    });
  }
})();`;

  const popupHtml = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <title>SinistroFlow Mini CRM</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; width: 390px; margin: 0; color: #0f172a; background: #f8fafc; }
      .header { padding: 12px 14px; background: #ffffff; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .header h1 { font-size: 14px; font-weight: 700; margin: 0; }
      .header-meta { font-size: 11px; color: #64748b; margin-top: 2px; font-variant-numeric: tabular-nums; }
      .header-actions { display: flex; gap: 6px; }
      .tabs { display: flex; gap: 4px; padding: 6px 14px; background: #ffffff; border-bottom: 1px solid #e2e8f0; }
      .tab-btn { flex: 1; padding: 6px 8px; font-size: 11px; font-weight: 600; border: none; border-radius: 6px; background: transparent; color: #475569; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 5px; white-space: nowrap; }
      .tab-btn.is-active { background: #eff6ff; color: #1d4ed8; }
      .badge-num { padding: 1px 6px; border-radius: 999px; font-size: 10px; font-weight: 700; font-variant-numeric: tabular-nums; background: #e2e8f0; color: #0f172a; }
      .badge-num.is-alert { background: #dc2626; color: #ffffff; }
      .panel { padding: 12px 14px; display: none; }
      .panel.is-active { display: block; }
      .toolbar { display: flex; gap: 6px; margin-bottom: 10px; }
      .search { flex: 1; padding: 7px 9px; font-size: 12px; border: 1px solid #cbd5e1; border-radius: 6px; background: #ffffff; }
      .btn-sm { padding: 6px 9px; font-size: 11px; font-weight: 600; border-radius: 6px; border: 1px solid #cbd5e1; background: #ffffff; color: #0f172a; cursor: pointer; white-space: nowrap; }
      .btn-sm:hover { background: #f1f5f9; }
      .btn-sm-dark { background: #0f172a; border-color: #0f172a; color: #ffffff; }
      .btn-sm-dark:hover { background: #1e293b; }
      .list { max-height: 340px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; }
      .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 11px; }
      .card.is-unread { border-color: #f59e0b; background: #fffbeb; }
      .card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .card-name { font-size: 13px; font-weight: 700; color: #0f172a; }
      .unread-tag { padding: 2px 6px; border-radius: 4px; background: #dc2626; color: #ffffff; font-size: 10px; font-weight: 700; white-space: nowrap; }
      .card-meta { font-size: 11px; color: #475569; margin-top: 3px; line-height: 1.4; }
      .card-meta strong { color: #1e3a8a; }
      .card-actions { display: flex; gap: 6px; margin-top: 8px; }
      .btn-card { flex: 1; padding: 6px 8px; font-size: 11px; font-weight: 600; border-radius: 5px; cursor: pointer; text-align: center; text-decoration: none; border: 1px solid #cbd5e1; background: #f8fafc; color: #0f172a; }
      .btn-card-primary { background: #1d4ed8; border-color: #1d4ed8; color: #ffffff; }
      .btn-card-danger { background: #fef2f2; border-color: #fecaca; color: #b91c1c; }
      .empty { padding: 24px 12px; text-align: center; font-size: 12px; color: #64748b; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; }
      label.field-label { display: block; font-size: 11px; font-weight: 600; color: #334155; margin-bottom: 4px; }
      input.url-input { width: 100%; box-sizing: border-box; padding: 7px 9px; font-size: 11px; font-family: monospace; border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 8px; background: #ffffff; }
      .toggle-row { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #0f172a; margin-bottom: 12px; background: #ffffff; padding: 9px 10px; border: 1px solid #e2e8f0; border-radius: 6px; }
      .btn-block { display: block; width: 100%; box-sizing: border-box; text-align: center; padding: 8px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: none; border: none; margin-bottom: 8px; }
      .btn-primary { background: #1d4ed8; color: #ffffff; }
      .btn-dark { background: #0f172a; color: #ffffff; }
      .btn-light { background: #ffffff; color: #0f172a; border: 1px solid #cbd5e1; }
      .status { margin-top: 6px; font-size: 11px; color: #047857; min-height: 14px; }
      .status.error { color: #b91c1c; }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <h1>SinistroFlow — Mini CRM</h1>
        <div class="header-meta" id="sf-header-meta">Sincronizando...</div>
      </div>
      <div class="header-actions">
        <button id="sf-open-kanban-btn" type="button" class="btn-sm btn-sm-dark">Kanban</button>
        <button id="sf-sync-btn" type="button" class="btn-sm">Atualizar</button>
      </div>
    </div>

    <div class="tabs">
      <button id="sf-nav-attendance" type="button" class="tab-btn is-active">
        <span>Em Atendimento</span>
        <span id="sf-nav-badge" class="badge-num">0</span>
      </button>
      <button id="sf-nav-reminders" type="button" class="tab-btn">
        <span>Lembretes</span>
        <span id="sf-rem-badge" class="badge-num">0</span>
      </button>
      <button id="sf-nav-settings" type="button" class="tab-btn">
        <span>Configurações</span>
      </button>
    </div>

    <div id="sf-panel-attendance" class="panel is-active">
      <div class="toolbar">
        <input id="sf-popup-search" type="text" class="search" placeholder="Filtrar cliente, protocolo ou seguradora..." />
        <button id="sf-popup-filter-unread" type="button" class="btn-sm">Não lidas</button>
      </div>
      <div id="sf-popup-list" class="list"></div>
    </div>

    <div id="sf-panel-reminders" class="panel">
      <div id="sf-reminders-list" class="list"></div>
    </div>

    <div id="sf-panel-settings" class="panel">
      <button id="sf-capture-tab" type="button" class="btn-block btn-primary">Capturar conversa aberta no WhatsApp</button>
      <a id="sf-open-panel" href="${normalizedOrigin}" target="_blank" rel="noopener" class="btn-block btn-dark">Abrir Painel SinistroFlow</a>

      <label class="toggle-row">
        <input id="sf-notif-toggle" type="checkbox" checked />
        <span>Notificar no Chrome novas mensagens e lembretes de retorno</span>
      </label>
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:9px 10px;margin-bottom:10px;">
        <label class="field-label" for="sf-notif-sound" style="margin-bottom:5px;">Som da notificação (Em Atendimento)</label>
        <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">
          <select id="sf-notif-sound" style="flex:1;padding:6px 8px;font-size:11px;border:1px solid #cbd5e1;border-radius:6px;background:#ffffff;color:#0f172a;">
            <option value="sinistro_duplo">Sino Duplo — Atendimento (Padrão)</option>
            <option value="cristal">Cristal Triplo (Agudo suave)</option>
            <option value="alerta_urgente">Alerta Corporativo (Duplo pulso)</option>
            <option value="gongo_suave">Gongo Suave (Ressonante)</option>
            <option value="sonar">Radar / Sonar (Destaque limpo)</option>
            <option value="marimba">Marimba Alegre (3 notas)</option>
            <option value="silencioso">Padrão do sistema (sem som extra)</option>
          </select>
          <button id="sf-play-sound-btn" type="button" class="btn-sm">▶ Ouvir</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#475569;">
          <span>Volume</span>
          <input id="sf-notif-volume" type="range" min="20" max="100" step="5" value="80" style="flex:1;accent-color:#1d4ed8;" />
          <span id="sf-notif-volume-val" style="min-width:30px;text-align:right;font-weight:700;color:#0f172a;">80%</span>
        </div>
      </div>
      <label class="toggle-row">
        <input id="sf-autofeed-toggle" type="checkbox" />
        <span>Alimentar automaticamente Em Atendimento ao receber nova mensagem (inclui pós-reabertura)</span>
      </label>
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:9px 10px;margin-bottom:10px;">
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#0f172a;font-weight:600;margin-bottom:4px;">
          <input id="sf-archiver-toggle" type="checkbox" checked />
          <span>Arquivador Automático WhatsApp (Windows local)</span>
        </label>
        <div id="sf-archiver-meta" style="font-size:11px;color:#64748b;margin-bottom:6px;">Verificando auxiliar Windows...</div>
        <button id="sf-open-archiver-btn" type="button" class="btn-sm" style="width:100%;">Abrir seção Arquivador no CRM</button>
      </div>
      <button id="sf-test-notif-btn" type="button" class="btn-block btn-light">Testar Notificação e Som</button>

      <label class="field-label" for="sf-url-input">URL Autorizada do Sistema SinistroFlow</label>
      <input id="sf-url-input" class="url-input" type="url" value="${normalizedOrigin}" />
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <button id="sf-save-url" type="button" class="btn-sm" style="flex:1;">Salvar URL</button>
        <button id="sf-authorize-tab-btn" type="button" class="btn-sm btn-sm-dark" style="flex:1;">Autorizar aba atual</button>
      </div>

      <div style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e2e8f0;">
        <label class="field-label">Backup JSON da Extensão (Manual e Automático)</label>
        <div id="sf-backup-meta" style="font-size: 11px; color: #64748b; margin-bottom: 8px;">Carregando status do backup...</div>
        <label class="toggle-row" style="margin-bottom: 8px;">
          <input id="sf-autobkp-toggle" type="checkbox" checked />
          <span>Backup automático diário (salva até 5 cópias)</span>
        </label>
        <div style="display: flex; gap: 6px; margin-bottom: 6px;">
          <button id="sf-export-json-btn" type="button" class="btn-sm btn-sm-dark" style="flex: 1;">Exportar JSON</button>
          <button id="sf-import-json-btn" type="button" class="btn-sm" style="flex: 1;">Importar JSON</button>
        </div>
        <div style="display: flex; gap: 6px;">
          <button id="sf-run-autobkp-btn" type="button" class="btn-sm" style="flex: 1;">Salvar Cópia Agora</button>
          <button id="sf-restore-autobkp-btn" type="button" class="btn-sm" style="flex: 1;">Restaurar Último</button>
        </div>
        <input id="sf-import-json-input" type="file" accept=".json,application/json" style="display:none;" />
      </div>

      <div id="sf-status" class="status"></div>
    </div>

    <script src="shared/constants.js"></script>
    <script src="shared/utils.js"></script>
    <script src="shared/matching.js"></script>
    <script src="popup.js"></script>
  </body>
</html>`;

  const popupJs = `document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const C = globalThis.SF_SHARED_CONSTANTS;
  const U = globalThis.SF_SHARED_UTILS;
  const M = globalThis.SF_SHARED_MATCHING;
  const DEFAULT_URL = C.DEFAULT_ORIGIN || '${normalizedOrigin}';

  const navAttendance = document.getElementById('sf-nav-attendance');
  const navReminders = document.getElementById('sf-nav-reminders');
  const navSettings = document.getElementById('sf-nav-settings');
  const panelAttendance = document.getElementById('sf-panel-attendance');
  const panelReminders = document.getElementById('sf-panel-reminders');
  const panelSettings = document.getElementById('sf-panel-settings');
  const navBadge = document.getElementById('sf-nav-badge');
  const remBadge = document.getElementById('sf-rem-badge');
  const headerMeta = document.getElementById('sf-header-meta');
  const syncBtn = document.getElementById('sf-sync-btn');
  const openKanbanBtn = document.getElementById('sf-open-kanban-btn');
  const searchInput = document.getElementById('sf-popup-search');
  const filterUnreadBtn = document.getElementById('sf-popup-filter-unread');
  const listEl = document.getElementById('sf-popup-list');
  const remindersListEl = document.getElementById('sf-reminders-list');

  const urlInput = document.getElementById('sf-url-input');
  const saveBtn = document.getElementById('sf-save-url');
  const authorizeTabBtn = document.getElementById('sf-authorize-tab-btn');
  const captureBtn = document.getElementById('sf-capture-tab');
  const openPanelLink = document.getElementById('sf-open-panel');
  const notifToggle = document.getElementById('sf-notif-toggle');
  const notifSoundSelect = document.getElementById('sf-notif-sound');
  const playSoundBtn = document.getElementById('sf-play-sound-btn');
  const notifVolumeRange = document.getElementById('sf-notif-volume');
  const notifVolumeVal = document.getElementById('sf-notif-volume-val');
  const autoFeedToggle = document.getElementById('sf-autofeed-toggle');
  const archiverToggle = document.getElementById('sf-archiver-toggle');
  const archiverMetaEl = document.getElementById('sf-archiver-meta');
  const openArchiverBtn = document.getElementById('sf-open-archiver-btn');
  const testNotifBtn = document.getElementById('sf-test-notif-btn');
  const backupMetaEl = document.getElementById('sf-backup-meta');
  const autoBkpToggle = document.getElementById('sf-autobkp-toggle');
  const exportJsonBtn = document.getElementById('sf-export-json-btn');
  const importJsonBtn = document.getElementById('sf-import-json-btn');
  const importJsonInput = document.getElementById('sf-import-json-input');
  const runAutoBkpBtn = document.getElementById('sf-run-autobkp-btn');
  const restoreAutoBkpBtn = document.getElementById('sf-restore-autobkp-btn');
  const statusEl = document.getElementById('sf-status');

  let activeClaims = [];
  let manualAttendance = {};
  let unreadMap = {};
  let reminders = [];
  let autoBackupConfig = { enabled: true, intervalHours: 24, maxKeep: 5, lastBackupAt: null };
  let autoBackups = [];
  let currentOrigin = DEFAULT_URL;
  let onlyUnread = false;

  function setStatus(text, isError) {
    statusEl.textContent = text || '';
    statusEl.className = isError ? 'status error' : 'status';
  }

  function switchTab(tabName) {
    navAttendance.classList.toggle('is-active', tabName === 'attendance');
    navReminders.classList.toggle('is-active', tabName === 'reminders');
    navSettings.classList.toggle('is-active', tabName === 'settings');
    panelAttendance.classList.toggle('is-active', tabName === 'attendance');
    panelReminders.classList.toggle('is-active', tabName === 'reminders');
    panelSettings.classList.toggle('is-active', tabName === 'settings');
  }

  function render() {
    const manualList = Object.values(manualAttendance || {}).filter(
      (m) =>
        m &&
        !activeClaims.some((c) =>
          M.contactMatchesTarget(c.clientName, c.normalizedPhone || c.clientPhone, m.name, m.phone)
        )
    );

    const unifiedRows = [
      ...activeClaims.map((c) => ({
        kind: 'claim',
        key: c.protocol,
        name: c.clientName,
        phone: c.clientPhone || '',
        subtitle: c.badgeLabel + ' · ' + c.protocol,
        detail:
          c.stage +
          ' · ' +
          c.slaLabel +
          ' · ' +
          Number(c.checklistDone || 0) +
          '/' +
          Number(c.checklistTotal || 0) +
          ' docs',
        unreadCount: unreadMap[c.protocol]?.unreadCount || 0,
        updatedAt: c.updatedAt || '',
        claim: c,
        manual: null,
      })),
      ...manualList.map((m) => ({
        kind: 'manual',
        key: m.key,
        name: m.name || m.phone || 'Contato',
        phone: m.phone || '',
        subtitle: 'Em Atendimento (WhatsApp)',
        detail: m.phone || 'Conversa individual iniciada no WhatsApp',
        unreadCount: unreadMap[m.key]?.unreadCount || 0,
        updatedAt: m.lastActivityAt || m.startedAt || '',
        claim: null,
        manual: m,
      })),
    ];

    const unreadCount = unifiedRows.filter((r) => r.unreadCount > 0).length;
    const pendingRems = reminders.filter((r) => r && !r.completed);
    const dueRems = pendingRems.filter((r) => new Date(r.dueAtIso).getTime() <= Date.now()).length;

    headerMeta.textContent =
      unifiedRows.length +
      ' em atendimento' +
      (unreadCount > 0 ? ' · ' + unreadCount + ' nova(s) msg' : '');

    navBadge.textContent = unreadCount > 0 ? String(unreadCount) : String(unifiedRows.length);
    navBadge.className = 'badge-num' + (unreadCount > 0 ? ' is-alert' : '');
    remBadge.textContent = String(pendingRems.length);
    remBadge.className = 'badge-num' + (dueRems > 0 ? ' is-alert' : '');
    filterUnreadBtn.textContent = onlyUnread ? 'Todos' : 'Não lidas';

    const q = (searchInput.value || '').toLowerCase().trim();
    const rows = unifiedRows
      .filter((r) => {
        if (onlyUnread && r.unreadCount <= 0) return false;
        if (!q) return true;
        return (
          String(r.name || '').toLowerCase().includes(q) ||
          String(r.subtitle || '').toLowerCase().includes(q) ||
          String(r.phone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.unreadCount !== b.unreadCount) return b.unreadCount - a.unreadCount;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      });

    if (rows.length === 0) {
      listEl.innerHTML =
        '<div class="empty">' +
        (unifiedRows.length === 0
          ? 'Nenhum contato em atendimento. Ao digitar ou enviar mensagem para um contato individual no WhatsApp, ou abrir um sinistro, ele aparece aqui.'
          : 'Nenhum cliente corresponde ao filtro.') +
        '</div>';
    } else {
      listEl.innerHTML = '';
      const safeOrigin = U.escapeHtml(U.cleanOrigin(currentOrigin));
      rows.forEach((row) => {
        const isUnread = row.unreadCount > 0;
        const card = document.createElement('div');
        card.className = 'card' + (isUnread ? ' is-unread' : '');
        const actionRight =
          row.kind === 'claim'
            ? '<a class="btn-card btn-card-primary" href="' +
              safeOrigin +
              '/?protocolo=' +
              encodeURIComponent(row.claim.protocol) +
              '" target="_blank" rel="noopener">SinistroFlow</a>'
            : '<button type="button" class="btn-card btn-card-danger" data-action="finish">Finalizar</button>';
        card.innerHTML =
          '<div class="card-top">' +
          '<div class="card-name">' + U.escapeHtml(row.name) + '</div>' +
          (isUnread ? '<span class="unread-tag">' + Number(row.unreadCount) + ' nova(s)</span>' : '') +
          '</div>' +
          '<div class="card-meta"><strong>' + U.escapeHtml(row.subtitle) + '</strong></div>' +
          '<div class="card-meta">' + U.escapeHtml(row.detail) + '</div>' +
          '<div class="card-actions">' +
          '<button type="button" class="btn-card" data-action="focus-wpp">WhatsApp</button>' +
          actionRight +
          '</div>';
        card.querySelector('[data-action="focus-wpp"]').addEventListener('click', () => {
          chrome.runtime.sendMessage({
            type: 'SF_OPEN_WHATSAPP_CHAT',
            protocol: row.claim ? row.claim.protocol : '',
            ref: row.name || row.phone,
            phone: row.phone || '',
          });
          window.close();
        });
        const finishBtn = card.querySelector('[data-action="finish"]');
        if (finishBtn && row.manual) {
          finishBtn.addEventListener('click', () => {
            chrome.runtime.sendMessage(
              { type: 'SF_FINALIZE_ATTENDANCE', keys: [row.manual.key] },
              () => loadStorage()
            );
          });
        }
        listEl.appendChild(card);
      });
    }

    if (pendingRems.length === 0) {
      remindersListEl.innerHTML =
        '<div class="empty">Nenhum lembrete de retorno agendado. Use o botão <strong>Nota/Retorno</strong> em qualquer conversa no WhatsApp Web.</div>';
    } else {
      remindersListEl.innerHTML = '';
      pendingRems
        .sort((a, b) => new Date(a.dueAtIso).getTime() - new Date(b.dueAtIso).getTime())
        .forEach((rem) => {
          const isDue = new Date(rem.dueAtIso).getTime() <= Date.now();
          const card = document.createElement('div');
          card.className = 'card' + (isDue ? ' is-unread' : '');
          const formattedDue = U.escapeHtml(
            new Date(rem.dueAtIso).toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              hour: '2-digit',
              minute: '2-digit',
            })
          );
          card.innerHTML =
            '<div class="card-top">' +
            '<div class="card-name">' + U.escapeHtml(rem.clientName) + '</div>' +
            '<span class="unread-tag" style="background:' + (isDue ? '#dc2626' : '#0f172a') + ';">' + formattedDue + '</span>' +
            '</div>' +
            '<div class="card-meta">' + U.escapeHtml(rem.note || 'Retorno agendado') + '</div>' +
            '<div class="card-actions">' +
            '<button type="button" class="btn-card" data-action="chat">Ir p/ Chat</button>' +
            '<button type="button" class="btn-card btn-card-primary" data-action="done">Concluir</button>' +
            '</div>';
          card.querySelector('[data-action="chat"]').addEventListener('click', () => {
            chrome.runtime.sendMessage({
              type: 'SF_OPEN_WHATSAPP_CHAT',
              protocol: rem.protocol || '',
              ref: rem.clientName || '',
            });
            window.close();
          });
          card.querySelector('[data-action="done"]').addEventListener('click', () => {
            chrome.runtime.sendMessage({ type: 'SF_DELETE_REMINDER', id: rem.id }, () => loadStorage());
          });
          remindersListEl.appendChild(card);
        });
    }
  }

  function loadStorage() {
    chrome.storage.local.get(
      [
        'activeClaims',
        'manualAttendance',
        'unreadMap',
        'reminders',
        'sinistroflowUrl',
        'notificationsEnabled',
        'attendanceNotifSound',
        'attendanceNotifVolume',
        'autoFeedUnread',
        'autoBackupConfig',
        'autoBackups',
        'archiverConfig',
      ],
      (res) => {
        activeClaims = Array.isArray(res.activeClaims) ? res.activeClaims : [];
        manualAttendance = res.manualAttendance || {};
        unreadMap = res.unreadMap || {};
        reminders = Array.isArray(res.reminders) ? res.reminders : [];
        autoBackupConfig =
          res.autoBackupConfig && typeof res.autoBackupConfig === 'object'
            ? res.autoBackupConfig
            : { enabled: true, intervalHours: 24, maxKeep: 5, lastBackupAt: null };
        autoBackups = Array.isArray(res.autoBackups) ? res.autoBackups : [];
        currentOrigin = U.cleanOrigin(res.sinistroflowUrl);
        urlInput.value = currentOrigin;
        openPanelLink.href = currentOrigin;
        notifToggle.checked = res.notificationsEnabled !== false;
        if (notifSoundSelect) {
          notifSoundSelect.value = U.normalizeAttendanceSoundId(res.attendanceNotifSound);
        }
        const vol = U.normalizeAttendanceSoundVol(res.attendanceNotifVolume);
        if (notifVolumeRange) notifVolumeRange.value = String(vol);
        if (notifVolumeVal) notifVolumeVal.textContent = vol + '%';
        if (autoFeedToggle) autoFeedToggle.checked = res.autoFeedUnread === true;
        const arcCfg = U.normalizeArchiverConfig(res.archiverConfig);
        if (archiverToggle) archiverToggle.checked = arcCfg.enabled !== false;
        if (archiverMetaEl) {
          chrome.runtime.sendMessage({ type: 'SF_ARCHIVER_ACTION', action: 'GET_STATE', payload: {} }, (st) => {
            if (!st || !st.ok) {
              archiverMetaEl.textContent = 'Pasta: ' + arcCfg.destinationDir;
              return;
            }
            if (st.hostConnected && st.stats) {
              archiverMetaEl.textContent =
                'Conectado · ' +
                st.stats.totalSaved +
                ' arquivo(s) · ' +
                (st.stats.destinationDir || arcCfg.destinationDir);
            } else {
              archiverMetaEl.textContent = 'Auxiliar Windows não conectado (instale pelo CRM)';
            }
          });
        }
        if (autoBkpToggle) autoBkpToggle.checked = autoBackupConfig.enabled !== false;
        if (backupMetaEl) {
          const lastText = autoBackupConfig.lastBackupAt
            ? new Date(autoBackupConfig.lastBackupAt).toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'nenhum ainda';
          backupMetaEl.textContent =
            autoBackups.length + ' cópia(s) automática(s) · último: ' + lastText;
        }
        render();
      }
    );
  }

  navAttendance.addEventListener('click', () => switchTab('attendance'));
  navReminders.addEventListener('click', () => switchTab('reminders'));
  navSettings.addEventListener('click', () => switchTab('settings'));
  searchInput.addEventListener('input', () => render());
  filterUnreadBtn.addEventListener('click', () => {
    onlyUnread = !onlyUnread;
    render();
  });

  openKanbanBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'SF_OPEN_KANBAN_IN_WHATSAPP' }, () => window.close());
  });

  syncBtn.addEventListener('click', () => {
    syncBtn.textContent = '...';
    chrome.runtime.sendMessage({ type: 'SF_SYNC_NOW' }, () => {
      syncBtn.textContent = 'Atualizar';
      loadStorage();
    });
  });

  notifToggle.addEventListener('change', () => {
    chrome.runtime.sendMessage({
      type: 'SF_STORAGE_PATCH',
      ops: { replace: { notificationsEnabled: notifToggle.checked } },
    });
  });

  if (notifSoundSelect) {
    notifSoundSelect.addEventListener('change', () => {
      const nextSound = U.normalizeAttendanceSoundId(notifSoundSelect.value);
      const vol = U.normalizeAttendanceSoundVol(notifVolumeRange ? notifVolumeRange.value : 80);
      chrome.runtime.sendMessage(
        { type: 'SF_STORAGE_PATCH', ops: { replace: { attendanceNotifSound: nextSound } } },
        () => {
          if (nextSound === 'silencioso') {
            setStatus('Som personalizado desativado (usará o som padrão do sistema).', false);
          } else {
            U.playSynthAttendanceTone(nextSound, vol);
            setStatus('Som de notificação salvo!', false);
          }
        }
      );
    });
  }

  if (playSoundBtn) {
    playSoundBtn.addEventListener('click', () => {
      const chosen = U.normalizeAttendanceSoundId(notifSoundSelect ? notifSoundSelect.value : 'sinistro_duplo');
      const vol = U.normalizeAttendanceSoundVol(notifVolumeRange ? notifVolumeRange.value : 80);
      if (chosen === 'silencioso') {
        setStatus('Modo "Padrão do sistema" usa apenas o som nativo do Windows/Chrome.', false);
        return;
      }
      U.playSynthAttendanceTone(chosen, vol);
    });
  }

  if (notifVolumeRange) {
    notifVolumeRange.addEventListener('input', () => {
      if (notifVolumeVal) notifVolumeVal.textContent = notifVolumeRange.value + '%';
    });
    notifVolumeRange.addEventListener('change', () => {
      const vol = U.normalizeAttendanceSoundVol(notifVolumeRange.value);
      chrome.runtime.sendMessage(
        { type: 'SF_STORAGE_PATCH', ops: { replace: { attendanceNotifVolume: vol } } },
        () => {
          const chosen = U.normalizeAttendanceSoundId(notifSoundSelect ? notifSoundSelect.value : 'sinistro_duplo');
          if (chosen !== 'silencioso') U.playSynthAttendanceTone(chosen, vol);
          setStatus('Volume salvo (' + vol + '%).', false);
        }
      );
    });
  }

  if (autoFeedToggle) {
    autoFeedToggle.addEventListener('change', () => {
      chrome.runtime.sendMessage(
        { type: 'SF_STORAGE_PATCH', ops: { replace: { autoFeedUnread: autoFeedToggle.checked } } },
        () => {
          setStatus(
            autoFeedToggle.checked
              ? 'Alimentação automática de novas mensagens ativada (grupos e ignorados continuam fora).'
              : 'Alimentação automática desativada (use + Atendimento ou Alimentar fila).',
            false
          );
        }
      );
    });
  }

  if (archiverToggle) {
    archiverToggle.addEventListener('change', () => {
      chrome.storage.local.get(['archiverConfig'], (st) => {
        const next = { ...U.normalizeArchiverConfig(st && st.archiverConfig), enabled: archiverToggle.checked };
        chrome.runtime.sendMessage(
          { type: 'SF_STORAGE_PATCH', ops: { replace: { archiverConfig: next } } },
          () => {
            setStatus(
              next.enabled ? 'Arquivador Automático WhatsApp ativado.' : 'Arquivador Automático pausado.',
              false
            );
          }
        );
      });
    });
  }

  if (openArchiverBtn) {
    openArchiverBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({
        type: 'SF_OPEN_SINISTROFLOW_URL',
        url: currentOrigin.replace(/\\/$/, '') + '/?tab=archiver',
      });
      window.close();
    });
  }

  if (testNotifBtn) {
    testNotifBtn.addEventListener('click', () => {
      const chosen = U.normalizeAttendanceSoundId(notifSoundSelect ? notifSoundSelect.value : 'sinistro_duplo');
      const vol = U.normalizeAttendanceSoundVol(notifVolumeRange ? notifVolumeRange.value : 80);
      setStatus('Disparando notificação e som de teste...', false);
      if (notifToggle.checked && chosen !== 'silencioso') {
        U.playSynthAttendanceTone(chosen, vol);
      }
      chrome.runtime.sendMessage({ type: 'SF_TEST_NOTIFICATION' }, (resp) => {
        if (resp && resp.ok) {
          setStatus(
            'Notificação e som disparados! Se o banner não aparecer, verifique se o Chrome está liberado nas notificações do sistema.',
            false
          );
        } else {
          setStatus(
            (resp && resp.error) || 'Não foi possível disparar a notificação de teste.',
            true
          );
        }
      });
    });
  }

  saveBtn.addEventListener('click', () => {
    const nextUrl = U.cleanOrigin(urlInput.value);
    currentOrigin = nextUrl;
    urlInput.value = nextUrl;
    openPanelLink.href = nextUrl;
    chrome.runtime.sendMessage({ type: 'SF_AUTHORIZE_ORIGIN', origin: nextUrl }, () => {
      setStatus('URL autorizada e salva. Sincronizando...', false);
      chrome.runtime.sendMessage({ type: 'SF_SYNC_NOW' }, () => {
        loadStorage();
        setStatus('URL autorizada, salva e lista sincronizada.', false);
      });
    });
  });

  if (authorizeTabBtn) {
    authorizeTabBtn.addEventListener('click', () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.url || !U.isSafeHttpUrl(tab.url) || tab.url.includes('web.whatsapp.com')) {
          setStatus('Abra a aba do CRM SinistroFlow para autorizá-la.', true);
          return;
        }
        const tabOrigin = U.cleanOrigin(tab.url);
        chrome.runtime.sendMessage({ type: 'SF_AUTHORIZE_ORIGIN', origin: tabOrigin }, (resp) => {
          if (resp && resp.ok) {
            currentOrigin = tabOrigin;
            urlInput.value = tabOrigin;
            openPanelLink.href = tabOrigin;
            setStatus('Origem autorizada: ' + tabOrigin, false);
            chrome.runtime.sendMessage({ type: 'SF_SYNC_NOW' }, () => loadStorage());
          } else {
            setStatus((resp && resp.error) || 'Falha ao autorizar origem.', true);
          }
        });
      });
    });
  }

  captureBtn.addEventListener('click', () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.id || !tab.url || !tab.url.includes('web.whatsapp.com')) {
        setStatus('Abra a aba do web.whatsapp.com primeiro.', true);
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: 'SF_CAPTURE_ACTIVE_CHAT' }, () => {
        if (chrome.runtime.lastError) {
          setStatus('Recarregue a página do WhatsApp Web (F5) e tente novamente.', true);
          return;
        }
        window.close();
      });
    });
  });

  if (autoBkpToggle) {
    autoBkpToggle.addEventListener('change', () => {
      const nextCfg = { ...autoBackupConfig, enabled: autoBkpToggle.checked };
      autoBackupConfig = nextCfg;
      chrome.storage.local.set({ autoBackupConfig: nextCfg }, () => {
        setStatus(
          nextCfg.enabled ? 'Backup automático diário ativado.' : 'Backup automático pausado.',
          false
        );
      });
    });
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      setStatus('Gerando arquivo JSON...', false);
      chrome.runtime.sendMessage({ type: 'SF_EXPORT_BACKUP' }, (resp) => {
        if (!resp || !resp.ok || !resp.payload) {
          setStatus((resp && resp.error) || 'Erro ao exportar backup JSON.', true);
          return;
        }
        const blob = new Blob([JSON.stringify(resp.payload, null, 2)], {
          type: 'application/json;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const dateStamp = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = 'sinistroflow-extensao-backup-' + dateStamp + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
        setStatus('Backup JSON da extensão exportado com sucesso!', false);
      });
    });
  }

  if (importJsonBtn && importJsonInput) {
    importJsonBtn.addEventListener('click', () => importJsonInput.click());
    importJsonInput.addEventListener('change', () => {
      const file = importJsonInput.files && importJsonInput.files[0];
      importJsonInput.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || ''));
          chrome.runtime.sendMessage({ type: 'SF_IMPORT_BACKUP', payload: parsed }, (resp) => {
            if (resp && resp.ok) {
              setStatus('Backup JSON importado e restaurado com sucesso!', false);
              loadStorage();
            } else {
              setStatus((resp && resp.error) || 'Arquivo JSON incompatível.', true);
            }
          });
        } catch {
          setStatus('JSON inválido. Verifique o arquivo selecionado.', true);
        }
      };
      reader.readAsText(file);
    });
  }

  if (runAutoBkpBtn) {
    runAutoBkpBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'SF_RUN_AUTO_BACKUP' }, (resp) => {
        if (resp && resp.ok) {
          setStatus('Cópia automática salva agora.', false);
          loadStorage();
        } else {
          setStatus((resp && resp.error) || 'Falha ao salvar cópia.', true);
        }
      });
    });
  }

  if (restoreAutoBkpBtn) {
    restoreAutoBkpBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'SF_RESTORE_LATEST_SNAPSHOT' }, (resp) => {
        if (resp && resp.ok) {
          setStatus('Último backup automático restaurado!', false);
          loadStorage();
        } else {
          setStatus((resp && resp.error) || 'Nenhum backup automático disponível.', true);
        }
      });
    });
  }

  chrome.storage.onChanged.addListener((_changes, areaName) => {
    if (areaName === 'local') loadStorage();
  });

  loadStorage();
  chrome.runtime.sendMessage({ type: 'SF_SYNC_NOW' }, () => loadStorage());
});`;

  const readmeTxt = `SINISTROFLOW — MINI CRM WHATSAPP WEB (v${EXTENSION_VERSION})
==============================================================

NOVIDADES DA VERSÃO ${EXTENSION_VERSION} (AUDITORIA, REFATORAÇÃO MODULAR & OTIMIZAÇÃO):
---------------------------------------------------------------------------
1. ARQUITETURA MODULAR MANIFEST V3 (ZERO DUPLICAÇÃO):
   - Camada compartilhada única (shared/constants.js, shared/utils.js, shared/matching.js)
     reutilizada por Service Worker, Content Scripts e Popup — eliminando 100% das funções
     duplicadas e do sintetizador de som repetido.
   - Service Worker modular (background/index.js, storage-store.js, notifications.js,
     native-archiver.js, claims-sync.js) com fila atômica de escrita (withStorageLock)
     impedindo condições de corrida entre abas e mantendo status do Arquivador em
     chrome.storage.session entre suspensões do MV3.
   - Content scripts separados por responsabilidade (wa-dom-adapter.js, audio-shield.js,
     media-zip.js, archiver-worker.js, main.js).

2. CORREÇÃO DEFINITIVA DE COLISÃO DE CONTATOS (TELEFONE SOBERANO):
   - Motor único de identidade (shared/matching.js): se dois contatos possuem telefones
     válidos diferentes, NUNCA mais casam por nome.
   - Proteção contra papéis relacionais (terceira, terceiro, vítima, oficina, advogado, etc.),
     eliminando definitivamente colisões como "André Pandolfo" x "Elaine - terceira André Pandolfo"
     em fotos, badges, fila Em Atendimento e alertas.

3. SEGURANÇA REFORÇADA & PROTEÇÃO DE QUOTA:
   - Ponte CRM <-> Extensão valida rigorosamente a origem da aba contra a URL autorizada do
     SinistroFlow (com botão 1-clique "Autorizar aba atual" no popup caso mude de endereço).
   - Permissões redundantes e web_accessible_resources legado removidos do manifest.json.
   - Poda automática LRU de contactDirectory (máx. 1.500 contatos) e controle de quota de
     snapshots para impedir estouro do limite de 10 MB de chrome.storage.local.

4. DESEMPENHO & ESTABILIDADE EM JORNADAS DE 8-12 HORAS:
   - Vazamento de memória corrigido em wa-page-bridge.js: cache LRU de Blob URLs (máx. 60)
     com URL.revokeObjectURL automático e limpeza imediata ao fechar o modal Baixar Mídias.
   - MutationObserver focado apenas em #pane-side e #main (não observa mais todo document.body)
     com auto-reanexação se o WhatsApp Web recriar os painéis.
   - Polling de fundo pausado automaticamente quando a aba do WhatsApp está oculta e retomado
     instantaneamente ao voltar para a aba.
   - Diff seletivo em chrome.storage.onChanged: alterações de arquivador/backup/som não
     reconstroem a interface nem fecham/resetam o Kanban enquanto você digita ou rola.
   - Todos os caches de memória (avatares, cooldowns, histórico do arquivador) agora têm
     limite LRU fixo.

FUNCIONALIDADES PRESERVADAS 100%:
---------------------------------
- Arquivador Automático WhatsApp local para Windows (Python 3 + SQLite + Native Messaging)
- Fila Em Atendimento, Aguardando Cliente, Sem Resposta, Respondido, Ignorados, Etiquetas e Kanban
- Baixar Mídias HD (fotos, vídeos, PDFs em ZIP ou arquivos soltos)
- Modo Silêncio de Áudio 0ms (gravação e reprodução sem engasgos)
- Sons configuráveis e volume para notificações da aba Em Atendimento
- Assinatura automática, Lembretes de retorno e Backup/Restore JSON automático

COMO ATUALIZAR SEM PERDER DADOS:
--------------------------------
1. Extraia o ZIP substituindo os arquivos na pasta onde a extensão já está instalada.
2. Abra chrome://extensions e clique no botão "Recarregar" da extensão SinistroFlow.
3. Recarregue a aba do WhatsApp Web (F5). Todos os seus contatos, etiquetas, notas,
   lembretes e configurações em chrome.storage.local são mantidos automaticamente.
`;

  return {
    'manifest.json': manifestJson,
    'sinistroflow-bridge.js': sinistroflowBridgeJs,
    'popup.html': popupHtml,
    'popup.js': popupJs,
    'README.txt': readmeTxt,
  };
}
