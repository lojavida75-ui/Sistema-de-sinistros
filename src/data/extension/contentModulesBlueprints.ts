export function getContentModuleExtensionFiles(): Record<string, string> {
  const waDomAdapterJs = `(function (globalScope) {
  'use strict';

  const U = globalScope.SF_SHARED_UTILS || {};
  const diag = U.createDiagLogger ? U.createDiagLogger('wa:dom', 30) : { warn() {}, list() { return []; } };

  // Centralized WhatsApp Web selector registry (Store-First -> Structural ARIA/Role -> Legacy Fallback)
  const SELECTORS = {
    paneSide: ['#pane-side', 'div[aria-label*="Lista de conversas" i]', 'div[aria-label*="Chat list" i]'],
    main: ['#main'],
    mainHeader: ['#main header'],
    mainFooter: ['#main footer'],
    composer: [
      '#main footer [contenteditable="true"][data-tab]',
      '#main footer div[contenteditable="true"][role="textbox"]',
      '#main footer [contenteditable="true"]',
    ],
    searchInput: [
      '#side [contenteditable="true"][data-tab]',
      '#side div[contenteditable="true"][role="textbox"]',
      '#side [contenteditable="true"]',
    ],
    voiceRecordingMarkers:
      'canvas, [data-testid*="ptt-"], [data-icon="delete"], [data-icon="trash"], [data-icon="ptt-out"], [data-icon="ptt-pause"], [data-icon="ptt-resume"], button[aria-label*="Descartar" i], button[aria-label*="Excluir" i], button[aria-label*="Cancelar grava" i], button[aria-label*="Pausar" i], button[aria-label*="Discard" i], button[aria-label*="Delete" i], button[aria-label*="Pause" i]',
  };

  function queryFirst(list, root) {
    const scope = root || document;
    for (let i = 0; i < list.length; i++) {
      try {
        const el = scope.querySelector(list[i]);
        if (el) return el;
      } catch (err) {
        diag.warn('queryFirst:' + list[i], err);
      }
    }
    return null;
  }

  function getPaneSide() {
    return document.getElementById('pane-side') || queryFirst(SELECTORS.paneSide);
  }

  function getMainEl() {
    return document.getElementById('main') || queryFirst(SELECTORS.main);
  }

  function getMainHeader() {
    return queryFirst(SELECTORS.mainHeader);
  }

  function getMainFooter() {
    return queryFirst(SELECTORS.mainFooter);
  }

  function getComposerEl() {
    return queryFirst(SELECTORS.composer);
  }

  function getSearchInputEl() {
    return queryFirst(SELECTORS.searchInput);
  }

  function isVoiceRecordingDomActive() {
    const footer = getMainFooter();
    if (!footer) return false;
    try {
      return Boolean(footer.querySelector(SELECTORS.voiceRecordingMarkers));
    } catch {
      return false;
    }
  }

  function getSelectorHealth() {
    return {
      paneSide: Boolean(getPaneSide()),
      main: Boolean(getMainEl()),
      header: Boolean(getMainHeader()),
      footer: Boolean(getMainFooter()),
      composer: Boolean(getComposerEl()),
      searchInput: Boolean(getSearchInputEl()),
      diagnostics: diag.list(),
    };
  }

  // Focused MutationObserver: observes ONLY #pane-side and #main (never document.body subtree)
  // Auto-reattaches seamlessly whenever WhatsApp Web recreates #pane-side or #main on reconnect
  function createScopedObserverManager(opts) {
    const onRelevantMutation = opts.onRelevantMutation;
    const isAudioBusy = opts.isAudioBusy;
    const onAudioBailout = opts.onAudioBailout;
    const isIgnoredTarget = opts.isIgnoredTarget;

    let active = false;
    let paneNode = null;
    let mainNode = null;
    let fallbackBodyBound = false;
    let reattachTimer = null;

    const handleMutations = (mutations) => {
      if (isAudioBusy()) {
        if (typeof onAudioBailout === 'function') onAudioBailout('observer-bailout');
        return;
      }
      for (let i = 0; i < mutations.length; i++) {
        if (!isIgnoredTarget(mutations[i].target)) {
          onRelevantMutation();
          return;
        }
      }
    };

    const paneObserver = new MutationObserver(handleMutations);
    const mainObserver = new MutationObserver(handleMutations);
    const appBootObserver = new MutationObserver(() => {
      if (!active || isAudioBusy()) return;
      ensureTargetsAttached();
    });

    function ensureTargetsAttached() {
      if (!active) return;
      const nextPane = getPaneSide();
      const nextMain = getMainEl();

      if (nextPane !== paneNode) {
        paneObserver.disconnect();
        paneNode = nextPane;
        if (paneNode) {
          paneObserver.observe(paneNode, { childList: true, subtree: true });
        }
      }

      if (nextMain !== mainNode) {
        mainObserver.disconnect();
        mainNode = nextMain;
        if (mainNode) {
          mainObserver.observe(mainNode, { childList: true, subtree: true });
        }
      }

      // While WhatsApp Web is still booting (#pane-side not mounted yet), watch #app/body shallowly
      if (!paneNode && !fallbackBodyBound && document.body) {
        const appRoot = document.getElementById('app') || document.body;
        appBootObserver.observe(appRoot, { childList: true, subtree: true });
        fallbackBodyBound = true;
      } else if (paneNode && fallbackBodyBound) {
        appBootObserver.disconnect();
        fallbackBodyBound = false;
      }
    }

    function attach() {
      if (active) return;
      active = true;
      ensureTargetsAttached();
      if (!reattachTimer) {
        // Lightweight structural check every 3s only to detect WhatsApp Web re-mounting #pane-side/#main
        reattachTimer = setInterval(() => {
          if (!active || document.hidden || isAudioBusy()) return;
          const curPane = getPaneSide();
          const curMain = getMainEl();
          if (curPane !== paneNode || curMain !== mainNode) {
            ensureTargetsAttached();
            onRelevantMutation();
          }
        }, 3000);
      }
    }

    function detach() {
      active = false;
      paneObserver.disconnect();
      mainObserver.disconnect();
      appBootObserver.disconnect();
      paneNode = null;
      mainNode = null;
      fallbackBodyBound = false;
      if (reattachTimer) {
        clearInterval(reattachTimer);
        reattachTimer = null;
      }
    }

    return {
      attach,
      detach,
      refreshTargets: ensureTargetsAttached,
      isAttached() {
        return active;
      },
      getBoundTargets() {
        return { pane: Boolean(paneNode), main: Boolean(mainNode), bootFallback: fallbackBodyBound };
      },
    };
  }

  globalScope.SF_WA_DOM = {
    SELECTORS,
    getPaneSide,
    getMainEl,
    getMainHeader,
    getMainFooter,
    getComposerEl,
    getSearchInputEl,
    isVoiceRecordingDomActive,
    getSelectorHealth,
    createScopedObserverManager,
    diag,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const audioShieldJs = `(function (globalScope) {
  'use strict';

  const U = globalScope.SF_SHARED_UTILS || {};
  const WA = globalScope.SF_WA_DOM || {};

  let micArmGraceUntil = 0;
  let micPostStopGraceUntil = 0;
  let lastNotifSoundPlayedTs = 0;

  // Passively unlock Web Audio on first user click/key so background alerts play cleanly
  const unlockAudioOnce = () => {
    if (typeof U.getSharedAudioContext === 'function') {
      U.getSharedAudioContext();
    }
    window.removeEventListener('pointerdown', unlockAudioOnce, true);
    window.removeEventListener('keydown', unlockAudioOnce, true);
  };
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pointerdown', unlockAudioOnce, true);
    window.addEventListener('keydown', unlockAudioOnce, true);
  }

  function isWhatsAppAudioPlaying() {
    const audios = document.querySelectorAll('audio');
    for (let i = 0; i < audios.length; i++) {
      const a = audios[i];
      if (a && !a.paused && !a.ended) return true;
    }
    return false;
  }

  function isWhatsAppVoiceRecording() {
    const now = Date.now();
    if (now < micArmGraceUntil || now < micPostStopGraceUntil) return true;
    if (
      document.documentElement &&
      document.documentElement.getAttribute('data-sf-mic-active') === '1'
    ) {
      return true;
    }
    return typeof WA.isVoiceRecordingDomActive === 'function' ? WA.isVoiceRecordingDomActive() : false;
  }

  function isWhatsAppAudioBusy() {
    return isWhatsAppVoiceRecording() || isWhatsAppAudioPlaying();
  }

  function armMicGrace(ms) {
    micArmGraceUntil = Math.max(micArmGraceUntil, Date.now() + Math.max(400, Number(ms) || 2600));
  }

  function clearMicArmGrace() {
    micArmGraceUntil = 0;
  }

  function markMicRecentlyStopped(graceMs, onStillFrozen) {
    const ms = Math.max(400, Number(graceMs) || 950);
    micPostStopGraceUntil = Math.max(micPostStopGraceUntil, Date.now() + ms);
    if (typeof onStillFrozen === 'function') onStillFrozen();
  }

  function playAttendanceNotificationTone(soundId, volumePct, isTest) {
    const id = U.normalizeAttendanceSoundId ? U.normalizeAttendanceSoundId(soundId) : String(soundId || 'sinistro_duplo');
    if (id === 'silencioso') return false;
    if (!isTest && isWhatsAppAudioBusy()) return false;
    const nowMs = Date.now();
    if (!isTest && nowMs - lastNotifSoundPlayedTs < 1200) return false;
    lastNotifSoundPlayedTs = nowMs;
    return typeof U.playSynthAttendanceTone === 'function'
      ? U.playSynthAttendanceTone(id, volumePct)
      : false;
  }

  globalScope.SF_AUDIO_SHIELD = {
    isWhatsAppAudioPlaying,
    isWhatsAppVoiceRecording,
    isWhatsAppAudioBusy,
    armMicGrace,
    clearMicArmGrace,
    markMicRecentlyStopped,
    playAttendanceNotificationTone,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const mediaZipJs = `(function (globalScope) {
  'use strict';

  function sanitizeFilenamePart(str) {
    return String(str || 'cliente')
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'cliente';
  }

  function scoreDomImageSharpness(imgEl, src) {
    const nw = Number((imgEl && imgEl.naturalWidth) || 0);
    const nh = Number((imgEl && imgEl.naturalHeight) || 0);
    const pixels = nw * nh;
    const isBlob = String(src || '').startsWith('blob:');
    return (isBlob ? 100000000 : 0) + pixels;
  }

  function extensionForMime(mime, fallbackName) {
    const fn = String(fallbackName || '').trim();
    const mExt = fn.match(/\\.([a-zA-Z0-9]{2,6})$/);
    if (mExt && mExt[1]) return mExt[1].toLowerCase();
    const m = String(mime || '').toLowerCase();
    if (m.includes('png')) return 'png';
    if (m.includes('webp')) return 'webp';
    if (m.includes('gif')) return 'gif';
    if (m.includes('mp4')) return 'mp4';
    if (m.includes('quicktime')) return 'mov';
    if (m.includes('webm')) return 'webm';
    if (m.includes('pdf')) return 'pdf';
    if (m.includes('zip')) return 'zip';
    if (m.includes('wordprocessingml')) return 'docx';
    if (m.includes('msword')) return 'doc';
    if (m.includes('spreadsheetml')) return 'xlsx';
    if (m.includes('ms-excel')) return 'xls';
    if (m.includes('csv')) return 'csv';
    if (m.includes('plain')) return 'txt';
    return 'jpg';
  }

  function formatFileSizeShort(bytes) {
    const b = Number(bytes || 0);
    if (!b || b <= 0) return '';
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return Math.round(b / 1024) + ' KB';
    return (b / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function sanitizeZipEntryFilename(rawName, fallbackExt) {
    let clean = String(rawName || '')
      .replace(/[\\\\/:*?"<>|\\x00-\\x1f]+/g, '_')
      .replace(/\\s+/g, ' ')
      .trim()
      .slice(0, 120);
    if (!clean) clean = 'arquivo.' + (fallbackExt || 'bin');
    if (fallbackExt && !/\\.[a-zA-Z0-9]{2,6}$/.test(clean)) {
      clean = clean + '.' + fallbackExt;
    }
    return clean;
  }

  // Lazy CRC32 table allocated only on first ZIP build (zero startup cost)
  let crc32Table = null;
  function getCrc32Table() {
    if (crc32Table) return crc32Table;
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      tbl[i] = c >>> 0;
    }
    crc32Table = tbl;
    return tbl;
  }

  function sfComputeCrc32(bytes) {
    const tbl = getCrc32Table();
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = tbl[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function sfEncodeDosTimeDate(dateObj) {
    const d = dateObj instanceof Date && !isNaN(dateObj.getTime()) ? dateObj : new Date();
    const year = Math.max(1980, Math.min(2107, d.getFullYear()));
    const dosTime =
      ((d.getHours() & 0x1f) << 11) |
      ((d.getMinutes() & 0x3f) << 5) |
      (Math.floor(d.getSeconds() / 2) & 0x1f);
    const dosDate =
      (((year - 1980) & 0x7f) << 9) |
      (((d.getMonth() + 1) & 0x0f) << 5) |
      (d.getDate() & 0x1f);
    return { dosTime, dosDate };
  }

  function buildStoreZipBlob(entries) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const nameBytes = encoder.encode(entry.path);
      const dataBytes =
        entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes);
      const crc = sfComputeCrc32(dataBytes);
      const size = dataBytes.length >>> 0;
      const dos = sfEncodeDosTimeDate(entry.date);

      const localHdr = new Uint8Array(30);
      const lv = new DataView(localHdr.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, dos.dosTime, true);
      lv.setUint16(12, dos.dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);

      localParts.push(localHdr, nameBytes, dataBytes);

      const centralHdr = new Uint8Array(46);
      const cv = new DataView(centralHdr.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dos.dosTime, true);
      cv.setUint16(14, dos.dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset >>> 0, true);

      centralParts.push(centralHdr, nameBytes);
      offset += 30 + nameBytes.length + size;
    }

    let centralSize = 0;
    for (let i = 0; i < centralParts.length; i++) {
      centralSize += centralParts[i].length;
    }

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize >>> 0, true);
    ev.setUint32(16, offset >>> 0, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
  }

  async function triggerBlobDownload(blob, filename) {
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 3500);
  }

  globalScope.SF_MEDIA_ZIP = {
    sanitizeFilenamePart,
    scoreDomImageSharpness,
    extensionForMime,
    formatFileSizeShort,
    sanitizeZipEntryFilename,
    sfComputeCrc32,
    sfEncodeDosTimeDate,
    buildStoreZipBlob,
    triggerBlobDownload,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const archiverWorkerJs = `(function (globalScope) {
  'use strict';

  const C = globalScope.SF_SHARED_CONSTANTS || {};
  const U = globalScope.SF_SHARED_UTILS || {};
  const LIMITS = C.STORAGE_LIMITS || { LRU_ARCHIVER_DONE: 2000, LRU_ARCHIVER_META: 800 };

  // Modular Arquivador Automático WhatsApp worker (v4.0.0)
  // - Individual incoming files only (!fromMe, !isGroup, !ignored)
  // - Unlimited file sizes via sequential 512 KB chunked Native Messaging
  // - Bounded LRU memory caches (zero RAM creep over 12h+ sessions)
  // - Instantly pauses during voice recording / playback
  function createArchiverWorker(deps) {
    const requestWaStore = deps.requestWaStore;
    const isWhatsAppAudioBusy = deps.isWhatsAppAudioBusy;
    const isContactIgnored = deps.isContactIgnored;
    const extractActiveContact = deps.extractActiveContact;

    let cachedConfig = U.normalizeArchiverConfig
      ? U.normalizeArchiverConfig(null)
      : {
          enabled: true,
          destinationDir: 'D:\\\\ARQUIVOS_WHATSAPP',
          types: { documents: true, images: true, videos: true, audios: true },
        };

    const queue = [];
    const queuedIds = new Set();
    const doneIds = U.createLruSet ? U.createLruSet(LIMITS.LRU_ARCHIVER_DONE) : new Set();
    const metaById = U.createLruMap ? U.createLruMap(LIMITS.LRU_ARCHIVER_META) : new Map();

    let workerRunning = false;
    let workerTimer = null;
    let catchupTimer = null;
    let activeChatInterval = null;
    let hostOfflineUntil = 0;
    let lastChatScanKey = '';
    let lastChatScanTs = 0;

    function applyConfig(raw) {
      cachedConfig = U.normalizeArchiverConfig ? U.normalizeArchiverConfig(raw) : cachedConfig;
      if (cachedConfig.enabled && queue.length > 0 && !workerRunning) {
        scheduleWorker(800);
      }
    }

    function isCategoryEnabled(category) {
      const t = cachedConfig.types || {};
      if (category === 'Documentos') return t.documents !== false;
      if (category === 'Imagens') return t.images !== false;
      if (category === 'Vídeos') return t.videos !== false;
      if (category === 'Áudios') return t.audios !== false;
      return false;
    }

    function sendBgAction(action, payload) {
      return new Promise((resolve) => {
        if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
          resolve({ ok: false, error: 'Runtime indisponível.' });
          return;
        }
        chrome.runtime.sendMessage(
          { type: 'SF_ARCHIVER_ACTION', action, payload: payload || {} },
          (resp) => {
            if (chrome.runtime && chrome.runtime.lastError) {
              resolve({ ok: false, error: chrome.runtime.lastError.message || 'Erro de mensageria.' });
              return;
            }
            resolve(resp || { ok: false, error: 'Resposta vazia.' });
          }
        );
      });
    }

    function reportQueueStatus(active, pausedByAudio, currentFilename) {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
          chrome.runtime.sendMessage(
            {
              type: 'SF_ARCHIVER_QUEUE_STATUS',
              active: Boolean(active),
              pausedByAudio: Boolean(pausedByAudio),
              queuedCount: queue.length,
              currentFilename: currentFilename || '',
            },
            () => {
              void (chrome.runtime && chrome.runtime.lastError);
            }
          );
        }
      } catch {
        // ignore
      }
    }

    function enqueueItem(item, forceRetry) {
      if (!item || !item.msgId) return false;
      if (item.isFromMe || item.isGroup) return false;
      if (!cachedConfig.enabled && !forceRetry) return false;
      if (!isCategoryEnabled(item.category) && !forceRetry) return false;

      const cleanPhone = String(item.phone || '').replace(/\\D/g, '');
      const clientName = String(item.clientName || item.name || cleanPhone || 'Contato').trim();
      if (isContactIgnored(clientName, cleanPhone)) return false;

      const msgId = String(item.msgId).trim();
      if (!msgId) return false;
      if (!forceRetry && (doneIds.has(msgId) || queuedIds.has(msgId))) return false;
      if (forceRetry && queuedIds.has(msgId)) return false;

      const normalized = {
        msgId,
        phone: cleanPhone,
        clientName,
        jid: String(item.jid || ''),
        category: String(item.category || 'Documentos'),
        type: String(item.type || 'document'),
        mimeType: String(item.mimeType || item.mimetype || ''),
        filename: String(item.filename || ''),
        size: Number(item.size || 0),
        timestampSec: Number(item.timestampSec || Math.floor(Date.now() / 1000)),
      };

      metaById.set(msgId, normalized);
      queuedIds.add(msgId);
      queue.push(normalized);
      scheduleWorker(forceRetry ? 250 : 900);
      return true;
    }

    function scheduleWorker(delayMs) {
      if (workerRunning) return;
      if (workerTimer) clearTimeout(workerTimer);
      workerTimer = setTimeout(() => {
        workerTimer = null;
        void processQueue();
      }, delayMs || 900);
    }

    async function archiveSingleItem(item) {
      if (Date.now() < hostOfflineUntil) {
        return { ok: false, hostOffline: true };
      }

      const existsRes = await sendBgAction('CHECK_EXISTS', { msgIds: [item.msgId] });
      if (!existsRes || existsRes.hostDisconnected) {
        hostOfflineUntil = Date.now() + 45000;
        await sendBgAction('LOG_ERROR', {
          msgId: item.msgId,
          phone: item.phone,
          clientName: item.clientName,
          category: item.category,
          filename: item.filename,
          mimeType: item.mimeType,
          fileSize: item.size,
          timestampSec: item.timestampSec,
          isPending: true,
          errorMessage: (existsRes && existsRes.error) || 'Auxiliar Windows não conectado.',
        });
        return { ok: false, hostOffline: true };
      }

      if (existsRes.ok && existsRes.existing && existsRes.existing[item.msgId]) {
        doneIds.add(item.msgId);
        return { ok: true, skipped: true };
      }

      if (isWhatsAppAudioBusy()) {
        return { ok: false, pausedByAudio: true };
      }

      const prep = await requestWaStore(
        'PREPARE_ARCHIVER_MEDIA',
        { msgId: item.msgId, jid: item.jid },
        45000
      );
      if (!prep || !prep.ok || !prep.transferKey) {
        await sendBgAction('LOG_ERROR', {
          msgId: item.msgId,
          phone: item.phone,
          clientName: item.clientName,
          category: item.category,
          filename: item.filename,
          mimeType: item.mimeType,
          fileSize: item.size,
          timestampSec: item.timestampSec,
          errorMessage:
            (prep && prep.error) ||
            'Não foi possível baixar mídia original do WhatsApp Web (pode estar expirada).',
        });
        return { ok: false };
      }

      const transferKey = prep.transferKey;
      const totalChunks = Number(prep.totalChunks || 0);
      let hostTransferId = '';

      try {
        const startRes = await sendBgAction('START_FILE', {
          msgId: item.msgId,
          phone: item.phone,
          clientName: item.clientName,
          category: item.category,
          filename: prep.filename || item.filename,
          mimeType: prep.mimetype || item.mimeType,
          timestampSec: item.timestampSec,
        });

        if (!startRes || !startRes.ok) {
          if (startRes && startRes.hostDisconnected) {
            hostOfflineUntil = Date.now() + 45000;
          }
          await sendBgAction('LOG_ERROR', {
            msgId: item.msgId,
            phone: item.phone,
            clientName: item.clientName,
            category: item.category,
            filename: prep.filename || item.filename,
            mimeType: prep.mimetype || item.mimeType,
            fileSize: prep.totalSize || item.size,
            timestampSec: item.timestampSec,
            isPending: Boolean(startRes && startRes.hostDisconnected),
            errorMessage: (startRes && startRes.error) || 'Falha ao iniciar gravação no Windows.',
          });
          return { ok: false, hostOffline: Boolean(startRes && startRes.hostDisconnected) };
        }

        if (startRes.alreadyArchived) {
          doneIds.add(item.msgId);
          return { ok: true, skipped: true };
        }

        hostTransferId = startRes.transferId;

        for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx++) {
          while (isWhatsAppAudioBusy()) {
            reportQueueStatus(false, true, prep.filename || item.filename);
            await new Promise((r) => setTimeout(r, 900));
          }

          const chunkRes = await requestWaStore(
            'READ_ARCHIVER_CHUNK',
            { transferKey, chunkIndex: chunkIdx },
            20000
          );
          if (!chunkRes || !chunkRes.ok || typeof chunkRes.dataBase64 !== 'string') {
            throw new Error((chunkRes && chunkRes.error) || 'Falha ao ler bloco ' + chunkIdx);
          }

          const writeRes = await sendBgAction('FILE_CHUNK', {
            transferId: hostTransferId,
            dataBase64: chunkRes.dataBase64,
          });
          if (!writeRes || !writeRes.ok) {
            throw new Error((writeRes && writeRes.error) || 'Falha ao gravar bloco no Windows.');
          }

          if (totalChunks > 2) {
            await new Promise((r) => setTimeout(r, 45));
          }
        }

        const finRes = await sendBgAction('FINISH_FILE', {
          transferId: hostTransferId,
          msgId: item.msgId,
        });
        hostTransferId = '';
        if (!finRes || !finRes.ok) {
          throw new Error((finRes && finRes.error) || 'Falha ao finalizar arquivo no Windows.');
        }

        doneIds.add(item.msgId);
        return { ok: true, savedPath: finRes.savedPath || '' };
      } catch (err) {
        if (hostTransferId) {
          await sendBgAction('ABORT_FILE', { transferId: hostTransferId });
        }
        await sendBgAction('LOG_ERROR', {
          msgId: item.msgId,
          phone: item.phone,
          clientName: item.clientName,
          category: item.category,
          filename: prep.filename || item.filename,
          mimeType: prep.mimetype || item.mimeType,
          fileSize: prep.totalSize || item.size,
          timestampSec: item.timestampSec,
          errorMessage: err && err.message ? err.message : String(err),
        });
        return { ok: false };
      } finally {
        requestWaStore('RELEASE_ARCHIVER_MEDIA', { transferKey }, 4000);
      }
    }

    async function processQueue() {
      if (workerRunning) return;
      if (queue.length === 0) {
        reportQueueStatus(false, false, '');
        return;
      }
      if (isWhatsAppAudioBusy()) {
        reportQueueStatus(false, true, queue[0] ? queue[0].filename : '');
        scheduleWorker(1600);
        return;
      }

      workerRunning = true;
      try {
        while (queue.length > 0) {
          if (isWhatsAppAudioBusy()) {
            reportQueueStatus(false, true, queue[0] ? queue[0].filename : '');
            break;
          }
          if (Date.now() < hostOfflineUntil) {
            reportQueueStatus(false, false, '');
            break;
          }

          const nextItem = queue.shift();
          if (!nextItem) continue;
          queuedIds.delete(nextItem.msgId);

          reportQueueStatus(true, false, nextItem.filename || nextItem.category);
          const res = await archiveSingleItem(nextItem);
          if (res && res.pausedByAudio) {
            queue.unshift(nextItem);
            queuedIds.add(nextItem.msgId);
            reportQueueStatus(false, true, nextItem.filename || '');
            break;
          }
          if (res && res.hostOffline) {
            queue.unshift(nextItem);
            queuedIds.add(nextItem.msgId);
            break;
          }
          await new Promise((r) => setTimeout(r, 650));
        }
      } finally {
        workerRunning = false;
        reportQueueStatus(false, isWhatsAppAudioBusy(), '');
        if (queue.length > 0) {
          const retryDelay = Date.now() < hostOfflineUntil ? 20000 : 1800;
          scheduleWorker(retryDelay);
        }
      }
    }

    async function runCatchupScan(reason) {
      if (!cachedConfig.enabled && reason !== 'manual') {
        return { ok: true, queued: 0, skipped: 'disabled' };
      }
      if (isWhatsAppAudioBusy()) {
        return { ok: false, skipped: 'audio-busy' };
      }
      const res = await requestWaStore(
        'SCAN_RECENT_MEDIA',
        { maxChats: reason === 'manual' ? 60 : 35, maxMsgsPerChat: 25 },
        12000
      );
      if (!res || !res.ok || !Array.isArray(res.items)) {
        return { ok: false, error: (res && res.error) || 'Store indisponível para varredura.' };
      }
      if (res.items.length === 0) return { ok: true, queued: 0 };

      const candidateIds = res.items
        .map((x) => (x && x.msgId ? String(x.msgId) : ''))
        .filter((id) => id && !doneIds.has(id));
      let existingMap = {};
      if (candidateIds.length > 0) {
        const checkRes = await sendBgAction('CHECK_EXISTS', { msgIds: candidateIds });
        if (checkRes && checkRes.ok && checkRes.existing) {
          existingMap = checkRes.existing;
          Object.keys(existingMap).forEach((id) => doneIds.add(id));
        }
      }

      let queued = 0;
      for (let i = 0; i < res.items.length; i++) {
        const it = res.items[i];
        if (!it || !it.msgId || existingMap[it.msgId]) continue;
        if (enqueueItem(it, false)) queued++;
      }
      return { ok: true, queued };
    }

    async function retryFailedMessages(msgIds) {
      hostOfflineUntil = 0;
      const targets = new Set(
        (Array.isArray(msgIds) ? msgIds : []).map((x) => String(x || '').trim()).filter(Boolean)
      );
      let requeued = 0;
      targets.forEach((id) => {
        doneIds.delete(id);
        const meta = metaById.get(id);
        if (meta && enqueueItem(meta, true)) {
          requeued++;
        }
      });
      const scanRes = await runCatchupScan('manual');
      if (scanRes && scanRes.ok && scanRes.queued) {
        requeued += scanRes.queued;
      }
      scheduleWorker(300);
      return { ok: true, requeued };
    }

    function scheduleCatchup(reason, delayMs) {
      if (catchupTimer) clearTimeout(catchupTimer);
      catchupTimer = setTimeout(() => {
        catchupTimer = null;
        void runCatchupScan(reason || 'boot');
      }, delayMs || 12000);
    }

    function startActiveChatWatcher() {
      if (activeChatInterval) return;
      activeChatInterval = setInterval(() => {
        if (!cachedConfig.enabled || isWhatsAppAudioBusy() || document.hidden) return;
        const activeDom = extractActiveContact();
        const key = activeDom ? (activeDom.nome || '') + '|' + (activeDom.telefone || '') : '';
        const now = Date.now();
        if (key && (key !== lastChatScanKey || now - lastChatScanTs > 180000)) {
          lastChatScanKey = key;
          lastChatScanTs = now;
          void runCatchupScan('active-chat');
        }
      }, 14000);
    }

    function dispose() {
      if (workerTimer) clearTimeout(workerTimer);
      if (catchupTimer) clearTimeout(catchupTimer);
      if (activeChatInterval) clearInterval(activeChatInterval);
      workerTimer = null;
      catchupTimer = null;
      activeChatInterval = null;
    }

    return {
      applyConfig,
      enqueueItem,
      runCatchupScan,
      retryFailedMessages,
      scheduleCatchup,
      startActiveChatWatcher,
      dispose,
    };
  }

  globalScope.SF_ARCHIVER_WORKER = {
    createArchiverWorker,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  return {
    'content/wa-dom-adapter.js': waDomAdapterJs,
    'content/audio-shield.js': audioShieldJs,
    'content/media-zip.js': mediaZipJs,
    'content/archiver-worker.js': archiverWorkerJs,
  };
}
