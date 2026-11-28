export function getBackgroundExtensionFiles(): Record<string, string> {
  const storageStoreJs = `(function (globalScope) {
  'use strict';

  const C = globalScope.SF_SHARED_CONSTANTS;
  const U = globalScope.SF_SHARED_UTILS;
  const diag = U.createDiagLogger('bg:storage', 40);

  // Serialized async mutex preventing concurrent read-modify-write races
  let storageLockTail = Promise.resolve();
  function withStorageLock(taskFn) {
    const run = storageLockTail.then(taskFn, taskFn);
    storageLockTail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  function getStorage(keys) {
    return new Promise((resolve) => {
      chrome.storage.local.get(keys, (res) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          diag.warn('getStorage', chrome.runtime.lastError.message);
        }
        resolve(res || {});
      });
    });
  }

  function setStorage(data) {
    return new Promise((resolve, reject) => {
      chrome.storage.local.set(data, () => {
        if (chrome.runtime && chrome.runtime.lastError) {
          const msg = chrome.runtime.lastError.message || 'storage.local.set error';
          diag.warn('setStorage', msg);
          reject(new Error(msg));
          return;
        }
        resolve();
      });
    });
  }

  // MV3 Service Worker volatile state survives sleep/wake via chrome.storage.session
  const sessionFallback = Object.create(null);
  function getSessionState(key, fallbackVal) {
    return new Promise((resolve) => {
      if (chrome.storage && chrome.storage.session && typeof chrome.storage.session.get === 'function') {
        chrome.storage.session.get([key], (res) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve(key in sessionFallback ? sessionFallback[key] : fallbackVal);
            return;
          }
          resolve(res && res[key] !== undefined ? res[key] : fallbackVal);
        });
        return;
      }
      resolve(key in sessionFallback ? sessionFallback[key] : fallbackVal);
    });
  }

  function setSessionState(patch) {
    Object.assign(sessionFallback, patch || {});
    return new Promise((resolve) => {
      if (chrome.storage && chrome.storage.session && typeof chrome.storage.session.set === 'function') {
        chrome.storage.session.set(patch, () => {
          void (chrome.runtime && chrome.runtime.lastError);
          resolve();
        });
        return;
      }
      resolve();
    });
  }

  function pruneContactDirectoryMap(dirObj) {
    if (!dirObj || typeof dirObj !== 'object' || Array.isArray(dirObj)) return {};
    const entries = Object.entries(dirObj).filter(([, v]) => v && typeof v === 'object');
    const maxEntries = C.STORAGE_LIMITS.MAX_CONTACT_DIRECTORY || 1500;
    if (entries.length <= maxEntries) return dirObj;
    entries.sort((a, b) => {
      const ta = Date.parse(a[1].updatedAt || a[1].savedAt || '') || 0;
      const tb = Date.parse(b[1].updatedAt || b[1].savedAt || '') || 0;
      return tb - ta;
    });
    const pruned = {};
    for (let i = 0; i < maxEntries; i++) {
      pruned[entries[i][0]] = entries[i][1];
    }
    return pruned;
  }

  async function enforceStorageQuota() {
    if (!chrome.storage.local || typeof chrome.storage.local.getBytesInUse !== 'function') {
      return;
    }
    const bytesInUse = await new Promise((resolve) => {
      chrome.storage.local.getBytesInUse(null, (bytes) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve(0);
          return;
        }
        resolve(Number(bytes) || 0);
      });
    });

    if (bytesInUse <= C.STORAGE_LIMITS.SOFT_QUOTA_BYTES) return;

    const st = await getStorage(['contactDirectory', 'autoBackups']);
    const patch = {};
    if (st.contactDirectory && typeof st.contactDirectory === 'object') {
      const origLen = Object.keys(st.contactDirectory).length;
      const prunedDir = pruneContactDirectoryMap(st.contactDirectory);
      if (Object.keys(prunedDir).length < origLen) {
        patch.contactDirectory = prunedDir;
      }
    }
    if (Array.isArray(st.autoBackups) && st.autoBackups.length > 2) {
      patch.autoBackups = st.autoBackups.slice(0, 2);
    }
    if (Object.keys(patch).length > 0) {
      await setStorage(patch).catch((e) => diag.warn('enforceStorageQuota', e));
    }
  }

  async function ensureDefaults() {
    return withStorageLock(async () => {
      const state = await getStorage([
        'sinistroflowUrl',
        'authorizedOrigins',
        'activeClaims',
        'manualAttendance',
        'unreadMap',
        'customLabels',
        'contactLabels',
        'localNotes',
        'reminders',
        'pendingEvents',
        'notificationsEnabled',
        'attendanceNotifSound',
        'attendanceNotifVolume',
        'contactDirectory',
        'waitingClientMap',
        'ignoredContactsMap',
        'markedRepliedMap',
        'dismissedQueueMap',
        'signatureConfig',
        'autoFeedUnread',
        'responseTimeThresholds',
        'autoBackupConfig',
        'autoBackups',
        'archiverConfig',
        'archiverLocalPending',
      ]);
      const patch = {};
      const resolvedOrigin = U.cleanOrigin(state.sinistroflowUrl || C.DEFAULT_ORIGIN);
      if (!state.sinistroflowUrl) patch.sinistroflowUrl = resolvedOrigin;
      if (!Array.isArray(state.authorizedOrigins) || state.authorizedOrigins.length === 0) {
        const initialOrigins = new Set([resolvedOrigin, U.cleanOrigin(C.DEFAULT_ORIGIN)]);
        patch.authorizedOrigins = Array.from(initialOrigins);
      } else if (!state.authorizedOrigins.includes(resolvedOrigin)) {
        patch.authorizedOrigins = Array.from(new Set([...state.authorizedOrigins, resolvedOrigin]));
      }
      if (!Array.isArray(state.activeClaims)) patch.activeClaims = [];
      if (!state.manualAttendance || typeof state.manualAttendance !== 'object') patch.manualAttendance = {};
      if (!state.unreadMap || typeof state.unreadMap !== 'object') patch.unreadMap = {};
      if (!Array.isArray(state.customLabels) || state.customLabels.length === 0) {
        patch.customLabels = C.DEFAULT_LABELS;
      }
      if (!state.contactLabels || typeof state.contactLabels !== 'object') patch.contactLabels = {};
      if (!state.localNotes || typeof state.localNotes !== 'object') patch.localNotes = {};
      if (!Array.isArray(state.reminders)) patch.reminders = [];
      if (!Array.isArray(state.pendingEvents)) patch.pendingEvents = [];
      if (typeof state.notificationsEnabled !== 'boolean') patch.notificationsEnabled = true;
      if (!C.VALID_ATTENDANCE_SOUNDS.includes(state.attendanceNotifSound)) {
        patch.attendanceNotifSound = 'sinistro_duplo';
      }
      if (typeof state.attendanceNotifVolume !== 'number' || !Number.isFinite(state.attendanceNotifVolume)) {
        patch.attendanceNotifVolume = 80;
      }
      if (!state.contactDirectory || typeof state.contactDirectory !== 'object') {
        patch.contactDirectory = {};
      } else if (Object.keys(state.contactDirectory).length > C.STORAGE_LIMITS.MAX_CONTACT_DIRECTORY) {
        patch.contactDirectory = pruneContactDirectoryMap(state.contactDirectory);
      }
      if (!state.waitingClientMap || typeof state.waitingClientMap !== 'object') patch.waitingClientMap = {};
      if (!state.ignoredContactsMap || typeof state.ignoredContactsMap !== 'object') patch.ignoredContactsMap = {};
      if (!state.markedRepliedMap || typeof state.markedRepliedMap !== 'object') patch.markedRepliedMap = {};
      if (!state.dismissedQueueMap || typeof state.dismissedQueueMap !== 'object') patch.dismissedQueueMap = {};
      if (!state.signatureConfig || typeof state.signatureConfig !== 'object') {
        patch.signatureConfig = { enabled: false, text: '', bold: true };
      }
      if (typeof state.autoFeedUnread !== 'boolean') patch.autoFeedUnread = false;
      if (!state.responseTimeThresholds || typeof state.responseTimeThresholds !== 'object') {
        patch.responseTimeThresholds = { ...C.DEFAULT_RESPONSE_TIME_THRESHOLDS };
      }
      if (!state.autoBackupConfig || typeof state.autoBackupConfig !== 'object') {
        patch.autoBackupConfig = { enabled: true, intervalHours: 24, maxKeep: 5, lastBackupAt: null };
      }
      if (!Array.isArray(state.autoBackups)) patch.autoBackups = [];
      if (!state.archiverConfig || typeof state.archiverConfig !== 'object') {
        patch.archiverConfig = U.normalizeArchiverConfig(null);
      }
      if (!Array.isArray(state.archiverLocalPending)) patch.archiverLocalPending = [];

      if (Object.keys(patch).length > 0) {
        await setStorage(patch);
      }
      await enforceStorageQuota();
    });
  }

  // Strict origin validation for messages originating from web pages (sinistroflow-bridge.js)
  async function isAuthorizedCrmSender(sender) {
    if (!sender) return false;
    const senderUrl = String(sender.url || (sender.tab && sender.tab.url) || '').trim();
    // Internal extension contexts (popup.html, options, background)
    if (senderUrl.startsWith('chrome-extension://' + chrome.runtime.id + '/')) {
      return true;
    }
    // WhatsApp Web content script is always trusted
    if (senderUrl.startsWith('https://web.whatsapp.com/')) {
      return true;
    }
    if (!U.isSafeHttpUrl(senderUrl)) return false;

    let senderOrigin = '';
    try {
      senderOrigin = new URL(senderUrl).origin;
    } catch {
      return false;
    }

    const st = await getStorage(['sinistroflowUrl', 'authorizedOrigins']);
    const allowed = new Set();
    allowed.add(U.cleanOrigin(C.DEFAULT_ORIGIN));
    if (st.sinistroflowUrl) allowed.add(U.cleanOrigin(st.sinistroflowUrl));
    if (Array.isArray(st.authorizedOrigins)) {
      st.authorizedOrigins.forEach((o) => {
        if (o && U.isSafeHttpUrl(o)) allowed.add(U.cleanOrigin(o));
      });
    }
    return allowed.has(senderOrigin);
  }

  async function authorizeCrmOrigin(rawOrigin) {
    if (!U.isSafeHttpUrl(rawOrigin)) {
      return { ok: false, error: 'URL de origem inválida.' };
    }
    const clean = U.cleanOrigin(rawOrigin);
    return withStorageLock(async () => {
      const st = await getStorage(['authorizedOrigins']);
      const list = Array.isArray(st.authorizedOrigins) ? st.authorizedOrigins : [];
      const next = Array.from(new Set([...list, clean])).slice(-10);
      await setStorage({ authorizedOrigins: next, sinistroflowUrl: clean });
      return { ok: true, origin: clean, authorizedOrigins: next };
    });
  }

  // Atomic map merge/replace for content scripts so writes never collide with background updates
  const ALLOWED_PATCH_KEYS = new Set([
    'manualAttendance',
    'unreadMap',
    'customLabels',
    'contactLabels',
    'localNotes',
    'reminders',
    'contactDirectory',
    'waitingClientMap',
    'ignoredContactsMap',
    'markedRepliedMap',
    'dismissedQueueMap',
    'signatureConfig',
    'autoFeedUnread',
    'responseTimeThresholds',
    'notificationsEnabled',
    'attendanceNotifSound',
    'attendanceNotifVolume',
    'archiverConfig',
  ]);

  async function applyAtomicStoragePatch(ops) {
    if (!ops || typeof ops !== 'object') return { ok: false, error: 'Operação vazia.' };
    return withStorageLock(async () => {
      const replaceObj = ops.replace && typeof ops.replace === 'object' ? ops.replace : {};
      const mergeMaps = ops.mergeMaps && typeof ops.mergeMaps === 'object' ? ops.mergeMaps : {};
      const deleteKeys = ops.deleteKeys && typeof ops.deleteKeys === 'object' ? ops.deleteKeys : {};

      const touchedKeys = Array.from(
        new Set([
          ...Object.keys(replaceObj),
          ...Object.keys(mergeMaps),
          ...Object.keys(deleteKeys),
        ])
      ).filter((k) => ALLOWED_PATCH_KEYS.has(k));

      if (touchedKeys.length === 0) return { ok: true, updated: 0 };

      const current = await getStorage(touchedKeys);
      const patch = {};

      for (const key of touchedKeys) {
        if (Object.prototype.hasOwnProperty.call(replaceObj, key)) {
          patch[key] =
            key === 'contactDirectory'
              ? pruneContactDirectoryMap(replaceObj[key])
              : replaceObj[key];
          continue;
        }
        const base =
          current[key] && typeof current[key] === 'object' && !Array.isArray(current[key])
            ? { ...current[key] }
            : {};
        if (mergeMaps[key] && typeof mergeMaps[key] === 'object') {
          Object.assign(base, mergeMaps[key]);
        }
        if (Array.isArray(deleteKeys[key])) {
          for (const subKey of deleteKeys[key]) {
            if (subKey) delete base[subKey];
          }
        }
        patch[key] = key === 'contactDirectory' ? pruneContactDirectoryMap(base) : base;
      }

      await setStorage(patch);
      return { ok: true, updated: Object.keys(patch).length };
    });
  }

  function sanitizeBackupValue(val, depth) {
    if (depth > 8) return null;
    if (val === null || val === undefined) return val;
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return val;
    if (Array.isArray(val)) return val.map((item) => sanitizeBackupValue(item, depth + 1));
    if (typeof val === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        out[k] = sanitizeBackupValue(v, depth + 1);
      }
      return out;
    }
    return null;
  }

  async function buildExtensionBackupPayload(source) {
    const state = await getStorage(C.EXTENSION_BACKUP_KEYS);
    const data = {};
    for (const key of C.EXTENSION_BACKUP_KEYS) {
      if (state[key] !== undefined) {
        data[key] =
          key === 'contactDirectory'
            ? pruneContactDirectoryMap(state[key])
            : state[key];
      }
    }
    const manualCount =
      data.manualAttendance && typeof data.manualAttendance === 'object'
        ? Object.keys(data.manualAttendance).length
        : 0;
    const labelsCount = Array.isArray(data.customLabels) ? data.customLabels.length : 0;
    const notesCount =
      data.localNotes && typeof data.localNotes === 'object'
        ? Object.keys(data.localNotes).length
        : 0;
    const remindersCount = Array.isArray(data.reminders) ? data.reminders.length : 0;
    const ignoredCount =
      data.ignoredContactsMap && typeof data.ignoredContactsMap === 'object'
        ? Object.keys(data.ignoredContactsMap).length
        : 0;
    const waitingCount =
      data.waitingClientMap && typeof data.waitingClientMap === 'object'
        ? Object.keys(data.waitingClientMap).length
        : 0;

    return {
      app: 'SinistroFlow Mini CRM Extension',
      schemaVersion: 2,
      extensionVersion: C.EXTENSION_VERSION,
      exportedAt: new Date().toISOString(),
      source: source || 'manual',
      summary: {
        manualAttendance: manualCount,
        customLabels: labelsCount,
        localNotes: notesCount,
        reminders: remindersCount,
        ignoredContacts: ignoredCount,
        waitingClient: waitingCount,
      },
      data,
    };
  }

  async function runAutoBackupIfDue(force) {
    return withStorageLock(async () => {
      const state = await getStorage(['autoBackupConfig', 'autoBackups']);
      const cfg =
        state.autoBackupConfig && typeof state.autoBackupConfig === 'object'
          ? state.autoBackupConfig
          : { enabled: true, intervalHours: 24, maxKeep: 5, lastBackupAt: null };
      if (!force && !cfg.enabled) return { skipped: true };

      const intervalMs = Math.max(1, Number(cfg.intervalHours) || 24) * 3600 * 1000;
      const lastMs = cfg.lastBackupAt ? Date.parse(cfg.lastBackupAt) : 0;
      if (!force && lastMs && !Number.isNaN(lastMs) && Date.now() - lastMs < intervalMs) {
        return { skipped: true };
      }

      const payload = await buildExtensionBackupPayload(force ? 'manual-snapshot' : 'auto-scheduled');
      const existing = Array.isArray(state.autoBackups) ? state.autoBackups : [];
      const maxKeep = Math.min(
        C.STORAGE_LIMITS.MAX_AUTO_BACKUPS || 5,
        Math.max(2, Number(cfg.maxKeep) || 5)
      );
      const entry = {
        id: 'extbkp_' + Date.now(),
        createdAt: payload.exportedAt,
        source: payload.source,
        summary: payload.summary,
        payload,
      };
      const nextList = [entry, ...existing].slice(0, maxKeep);
      const nextCfg = { ...cfg, lastBackupAt: payload.exportedAt };
      await setStorage({ autoBackups: nextList, autoBackupConfig: nextCfg });
      await enforceStorageQuota();
      return { ok: true, entry };
    });
  }

  async function applyExtensionBackupImport(rawPayload) {
    return withStorageLock(async () => {
      const sanitized = sanitizeBackupValue(rawPayload, 0);
      if (
        !sanitized ||
        typeof sanitized !== 'object' ||
        !sanitized.data ||
        typeof sanitized.data !== 'object'
      ) {
        throw new Error('Arquivo de backup inválido. Use um JSON exportado pela extensão SinistroFlow.');
      }

      const src = sanitized.data;
      const patch = {};

      if (typeof src.sinistroflowUrl === 'string' && U.isSafeHttpUrl(src.sinistroflowUrl)) {
        patch.sinistroflowUrl = U.cleanOrigin(src.sinistroflowUrl);
      }
      if (Array.isArray(src.authorizedOrigins)) {
        const cleanOrigins = src.authorizedOrigins
          .filter((o) => typeof o === 'string' && U.isSafeHttpUrl(o))
          .map((o) => U.cleanOrigin(o));
        if (cleanOrigins.length > 0) {
          patch.authorizedOrigins = Array.from(new Set(cleanOrigins)).slice(-10);
        }
      }
      if (src.manualAttendance && typeof src.manualAttendance === 'object' && !Array.isArray(src.manualAttendance)) {
        patch.manualAttendance = src.manualAttendance;
      }
      if (Array.isArray(src.customLabels) && src.customLabels.length > 0) {
        patch.customLabels = src.customLabels
          .filter((l) => l && typeof l.id === 'string' && typeof l.name === 'string')
          .slice(0, 50);
      }
      if (src.contactLabels && typeof src.contactLabels === 'object' && !Array.isArray(src.contactLabels)) {
        patch.contactLabels = src.contactLabels;
      }
      if (src.localNotes && typeof src.localNotes === 'object' && !Array.isArray(src.localNotes)) {
        patch.localNotes = src.localNotes;
      }
      if (Array.isArray(src.reminders)) {
        patch.reminders = src.reminders.filter((r) => r && typeof r.id === 'string').slice(0, 200);
      }
      if (src.contactDirectory && typeof src.contactDirectory === 'object' && !Array.isArray(src.contactDirectory)) {
        patch.contactDirectory = pruneContactDirectoryMap(src.contactDirectory);
      }
      if (src.waitingClientMap && typeof src.waitingClientMap === 'object' && !Array.isArray(src.waitingClientMap)) {
        patch.waitingClientMap = src.waitingClientMap;
      }
      if (src.ignoredContactsMap && typeof src.ignoredContactsMap === 'object' && !Array.isArray(src.ignoredContactsMap)) {
        patch.ignoredContactsMap = src.ignoredContactsMap;
      }
      if (src.markedRepliedMap && typeof src.markedRepliedMap === 'object' && !Array.isArray(src.markedRepliedMap)) {
        patch.markedRepliedMap = src.markedRepliedMap;
      }
      if (src.dismissedQueueMap && typeof src.dismissedQueueMap === 'object' && !Array.isArray(src.dismissedQueueMap)) {
        patch.dismissedQueueMap = src.dismissedQueueMap;
      }
      if (src.signatureConfig && typeof src.signatureConfig === 'object' && !Array.isArray(src.signatureConfig)) {
        patch.signatureConfig = {
          enabled: Boolean(src.signatureConfig.enabled),
          text: String(src.signatureConfig.text || '').slice(0, 200),
          bold: src.signatureConfig.bold !== false,
        };
      }
      if (typeof src.autoFeedUnread === 'boolean') patch.autoFeedUnread = src.autoFeedUnread;
      if (typeof src.notificationsEnabled === 'boolean') patch.notificationsEnabled = src.notificationsEnabled;
      if (typeof src.attendanceNotifSound === 'string') {
        patch.attendanceNotifSound = U.normalizeAttendanceSoundId(src.attendanceNotifSound);
      }
      if (src.attendanceNotifVolume !== undefined) {
        patch.attendanceNotifVolume = U.normalizeAttendanceSoundVol(src.attendanceNotifVolume);
      }
      if (src.responseTimeThresholds && typeof src.responseTimeThresholds === 'object') {
        patch.responseTimeThresholds = U.normalizeResponseTimeThresholds(src.responseTimeThresholds);
      }
      if (src.archiverConfig && typeof src.archiverConfig === 'object') {
        patch.archiverConfig = U.normalizeArchiverConfig(src.archiverConfig);
      }

      if (Object.keys(patch).length === 0) {
        throw new Error('O arquivo selecionado não contém dados compatíveis do Mini CRM.');
      }

      await setStorage(patch);
      await enforceStorageQuota();
      return { ok: true, restoredKeys: Object.keys(patch).length, patch };
    });
  }

  globalScope.SF_BG_STORAGE = {
    diag,
    withStorageLock,
    getStorage,
    setStorage,
    getSessionState,
    setSessionState,
    pruneContactDirectoryMap,
    enforceStorageQuota,
    ensureDefaults,
    isAuthorizedCrmSender,
    authorizeCrmOrigin,
    applyAtomicStoragePatch,
    sanitizeBackupValue,
    buildExtensionBackupPayload,
    runAutoBackupIfDue,
    applyExtensionBackupImport,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const notificationsJs = `(function (globalScope) {
  'use strict';

  const U = globalScope.SF_SHARED_UTILS;
  const M = globalScope.SF_SHARED_MATCHING;
  const S = globalScope.SF_BG_STORAGE;

  function getNotificationIconUrl() {
    try {
      if (chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('icons/icon-128.png');
      }
    } catch {
      // Fallback below
    }
    return 'icons/icon-128.png';
  }

  function dispatchChromeNotification(notifId, title, message, callback, options) {
    const silentFlag = Boolean(options && options.silent);
    const payload = {
      type: 'basic',
      iconUrl: getNotificationIconUrl(),
      title: String(title || 'SinistroFlow'),
      message: String(message || ''),
      priority: 2,
      silent: silentFlag,
    };
    chrome.notifications.create(notifId, payload, () => {
      const err = chrome.runtime.lastError;
      if (err) {
        if (callback) callback({ ok: false, error: err.message });
      } else if (callback) {
        callback({ ok: true });
      }
    });
  }

  function playAttendanceSoundOnWhatsAppTab(soundId, volume, preferredTabId, isTest) {
    const normalizedSound = U.normalizeAttendanceSoundId(soundId);
    if (normalizedSound === 'silencioso') return;
    const normalizedVolume = U.normalizeAttendanceSoundVol(volume);
    const payload = {
      type: 'SF_PLAY_ATTENDANCE_SOUND',
      soundId: normalizedSound,
      volume: normalizedVolume,
      isTest: Boolean(isTest),
    };
    if (typeof preferredTabId === 'number') {
      chrome.tabs.sendMessage(preferredTabId, payload, () => {
        void chrome.runtime.lastError;
      });
      return;
    }
    chrome.tabs.query({ url: 'https://web.whatsapp.com/*' }, (tabs) => {
      const target =
        (tabs && tabs.find((t) => t && t.active && typeof t.id === 'number')) ||
        (tabs && tabs.find((t) => t && typeof t.id === 'number'));
      if (target && typeof target.id === 'number') {
        chrome.tabs.sendMessage(target.id, payload, () => {
          void chrome.runtime.lastError;
        });
      }
    });
  }

  async function updateExtensionBadge(activeClaims, manualAttendance, unreadMap, reminders) {
    const extraState = await S.getStorage([
      'ignoredContactsMap',
      'dismissedQueueMap',
      'markedRepliedMap',
    ]);
    const ignoredMap = extraState.ignoredContactsMap || {};
    const dismissedMap = extraState.dismissedQueueMap || {};
    const repliedMap = extraState.markedRepliedMap || {};

    const safeClaims = (Array.isArray(activeClaims) ? activeClaims : []).filter(
      (c) => c && !M.isClaimInMap(c, ignoredMap) && !M.isClaimInMap(c, dismissedMap)
    );
    const manualEntries = Object.entries(manualAttendance || {}).filter(
      ([, att]) =>
        att &&
        !M.isContactInMap(ignoredMap, att.name, att.phone) &&
        !M.isContactInMap(dismissedMap, att.name, att.phone) &&
        !M.isManualCoveredByClaims(att, safeClaims)
    );
    const validManualKeys = new Set(manualEntries.map(([k]) => k));
    const validClaimProtocols = new Set(safeClaims.map((c) => c.protocol));

    const unreadCount = Object.entries(unreadMap || {}).filter(([key, entry]) => {
      if (!entry || !(entry.unreadCount > 0)) return false;
      if (!validClaimProtocols.has(key) && !validManualKeys.has(key)) return false;
      const matchedClaim = safeClaims.find((c) => c.protocol === key);
      if (matchedClaim && M.isClaimInMap(matchedClaim, repliedMap)) return false;
      const matchedAtt = manualAttendance && manualAttendance[key];
      if (matchedAtt && M.isContactInMap(repliedMap, matchedAtt.name, matchedAtt.phone)) {
        return false;
      }
      return true;
    }).length;

    const now = Date.now();
    const dueReminders = (Array.isArray(reminders) ? reminders : []).filter(
      (r) => r && !r.completed && new Date(r.dueAtIso).getTime() <= now
    ).length;

    const totalAttendance = safeClaims.length + manualEntries.length;
    const alertTotal = unreadCount + dueReminders;

    if (alertTotal > 0) {
      await chrome.action.setBadgeText({ text: String(alertTotal) });
      await chrome.action.setBadgeBackgroundColor({ color: '#dc2626' });
    } else if (totalAttendance > 0) {
      await chrome.action.setBadgeText({ text: String(totalAttendance) });
      await chrome.action.setBadgeBackgroundColor({ color: '#1d4ed8' });
    } else {
      await chrome.action.setBadgeText({ text: '' });
    }
  }

  async function checkDueReminders() {
    return S.withStorageLock(async () => {
      const state = await S.getStorage([
        'reminders',
        'activeClaims',
        'manualAttendance',
        'unreadMap',
        'notificationsEnabled',
      ]);
      const reminders = Array.isArray(state.reminders) ? state.reminders : [];
      const notificationsEnabled = state.notificationsEnabled !== false;
      const now = Date.now();
      let changed = false;

      const updated = reminders.map((rem) => {
        if (!rem || rem.completed || rem.notified) return rem;
        const dueMs = new Date(rem.dueAtIso).getTime();
        if (!Number.isNaN(dueMs) && dueMs <= now) {
          changed = true;
          if (notificationsEnabled) {
            const notifId =
              'sf_rem::' +
              encodeURIComponent(rem.protocol || rem.clientName || rem.id) +
              '::' +
              rem.id;
            dispatchChromeNotification(
              notifId,
              'Lembrete de Retorno — ' + (rem.clientName || 'Cliente'),
              (rem.badgeLabel ? rem.badgeLabel + ': ' : '') +
                (rem.note || 'Horário agendado para retorno no WhatsApp.')
            );
          }
          return { ...rem, notified: true };
        }
        return rem;
      });

      if (changed) {
        await S.setStorage({ reminders: updated });
        await updateExtensionBadge(
          state.activeClaims || [],
          state.manualAttendance || {},
          state.unreadMap || {},
          updated
        );
      }
    });
  }

  globalScope.SF_BG_NOTIFICATIONS = {
    getNotificationIconUrl,
    dispatchChromeNotification,
    playAttendanceSoundOnWhatsAppTab,
    updateExtensionBadge,
    checkDueReminders,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const nativeArchiverJs = `(function (globalScope) {
  'use strict';

  const C = globalScope.SF_SHARED_CONSTANTS;
  const U = globalScope.SF_SHARED_UTILS;
  const S = globalScope.SF_BG_STORAGE;

  const DEFAULT_QUEUE_STATUS = {
    active: false,
    pausedByAudio: false,
    queuedCount: 0,
    currentFilename: '',
  };

  let archiverNativePort = null;
  let archiverReqSeq = 0;
  const archiverPendingReqs = new Map();
  let lastArchiverHostError = '';
  let lastArchiverQueueStatus = { ...DEFAULT_QUEUE_STATUS };

  async function setArchiverQueueStatus(nextStatus) {
    lastArchiverQueueStatus = {
      active: Boolean(nextStatus && nextStatus.active),
      pausedByAudio: Boolean(nextStatus && nextStatus.pausedByAudio),
      queuedCount: Number((nextStatus && nextStatus.queuedCount) || 0),
      currentFilename: String((nextStatus && nextStatus.currentFilename) || ''),
    };
    await S.setSessionState({ archiverQueueStatus: lastArchiverQueueStatus });
  }

  async function getArchiverQueueStatus() {
    const stored = await S.getSessionState('archiverQueueStatus', null);
    if (stored && typeof stored === 'object') {
      lastArchiverQueueStatus = { ...DEFAULT_QUEUE_STATUS, ...stored };
    }
    return lastArchiverQueueStatus;
  }

  function disconnectArchiverNativePort(errMsg) {
    const msg =
      errMsg ||
      'Programa auxiliar Windows não encontrado. Execute instalar_arquivador.bat.';
    lastArchiverHostError = msg;
    void S.setSessionState({ archiverHostError: msg });
    if (archiverNativePort) {
      try {
        archiverNativePort.disconnect();
      } catch {
        // ignore
      }
      archiverNativePort = null;
    }
    archiverPendingReqs.forEach((entry) => {
      clearTimeout(entry.timer);
      entry.resolve({ ok: false, hostDisconnected: true, error: msg });
    });
    archiverPendingReqs.clear();
  }

  function ensureArchiverNativePort() {
    if (archiverNativePort) return archiverNativePort;
    if (!chrome.runtime || typeof chrome.runtime.connectNative !== 'function') {
      lastArchiverHostError = 'Permissão nativeMessaging indisponível no Chrome.';
      return null;
    }
    try {
      const port = chrome.runtime.connectNative(C.ARCHIVER_HOST_NAME);
      port.onMessage.addListener((msg) => {
        if (!msg || typeof msg !== 'object') return;
        const reqId = msg.reqId;
        if (reqId && archiverPendingReqs.has(reqId)) {
          const pending = archiverPendingReqs.get(reqId);
          archiverPendingReqs.delete(reqId);
          clearTimeout(pending.timer);
          if (msg.ok) {
            lastArchiverHostError = '';
            void S.setSessionState({ archiverHostError: '' });
          }
          pending.resolve(msg);
        }
      });
      port.onDisconnect.addListener(() => {
        const err =
          chrome.runtime && chrome.runtime.lastError
            ? chrome.runtime.lastError.message
            : 'Conexão encerrada com o programa auxiliar Windows.';
        archiverNativePort = null;
        disconnectArchiverNativePort(err);
      });
      archiverNativePort = port;
      lastArchiverHostError = '';
      return port;
    } catch (e) {
      lastArchiverHostError = e && e.message ? e.message : String(e);
      return null;
    }
  }

  function sendToArchiverHost(action, payload, timeoutMs) {
    return new Promise((resolve) => {
      const port = ensureArchiverNativePort();
      if (!port) {
        resolve({
          ok: false,
          hostDisconnected: true,
          error: lastArchiverHostError || 'Auxiliar Windows não instalado ou desconectado.',
        });
        return;
      }
      const reqId = 'arch_' + Date.now() + '_' + ++archiverReqSeq;
      const timer = setTimeout(() => {
        archiverPendingReqs.delete(reqId);
        resolve({ ok: false, error: 'Tempo esgotado aguardando o programa auxiliar Windows.' });
      }, timeoutMs || 15000);

      archiverPendingReqs.set(reqId, { resolve, timer });
      try {
        port.postMessage(Object.assign({}, payload || {}, { action, reqId }));
      } catch (e) {
        clearTimeout(timer);
        archiverPendingReqs.delete(reqId);
        disconnectArchiverNativePort(e && e.message ? e.message : String(e));
        resolve({ ok: false, hostDisconnected: true, error: lastArchiverHostError });
      }
    });
  }

  async function sendMessageToActiveWhatsAppTab(msgPayload) {
    try {
      const tabs = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' });
      const target = (tabs && tabs.find((t) => t && t.active)) || (tabs && tabs[0]);
      if (!target || typeof target.id !== 'number') {
        return { ok: false, error: 'Nenhuma aba do WhatsApp Web aberta no navegador.' };
      }
      return await new Promise((resolve) => {
        chrome.tabs.sendMessage(target.id, msgPayload, (resp) => {
          const err = chrome.runtime && chrome.runtime.lastError ? chrome.runtime.lastError.message : '';
          if (err) resolve({ ok: false, error: err });
          else resolve(resp || { ok: true });
        });
      });
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  }

  async function handleArchiverAction(actionRaw, payloadRaw) {
    const action = String(actionRaw || '').toUpperCase();
    const payload = payloadRaw && typeof payloadRaw === 'object' ? payloadRaw : {};
    const manifestVersion =
      (chrome.runtime && chrome.runtime.getManifest && chrome.runtime.getManifest().version) ||
      C.EXTENSION_VERSION;
    const extensionId = (chrome.runtime && chrome.runtime.id) || '';

    if (action === 'GET_STATE') {
      const [st, queueStatus, savedErr] = await Promise.all([
        S.getStorage(['archiverConfig', 'archiverLocalPending']),
        getArchiverQueueStatus(),
        S.getSessionState('archiverHostError', ''),
      ]);
      const cfg = U.normalizeArchiverConfig(st.archiverConfig);
      const ping = await sendToArchiverHost('PING', {}, 4000);
      if (ping && ping.ok && ping.destinationDir && ping.destinationDir !== cfg.destinationDir) {
        cfg.destinationDir = ping.destinationDir;
        await S.withStorageLock(() => S.setStorage({ archiverConfig: cfg }));
      }
      return {
        ok: true,
        extensionConnected: true,
        extensionVersion: manifestVersion,
        extensionId,
        hostConnected: Boolean(ping && ping.ok),
        hostError:
          ping && ping.ok
            ? ''
            : (ping && ping.error) || lastArchiverHostError || savedErr || '',
        runtimeLabel: (ping && (ping.runtimeLabel || ping.pythonVersion)) || '',
        pythonVersion: (ping && ping.pythonVersion) || '',
        destinationWritable: Boolean(ping && ping.destinationWritable),
        config: cfg,
        stats: (ping && ping.stats) || null,
        localPending: Array.isArray(st.archiverLocalPending) ? st.archiverLocalPending : [],
        queueStatus,
      };
    }

    if (action === 'UPDATE_CONFIG') {
      const nextCfg = U.normalizeArchiverConfig(payload.config);
      let hostErr = '';
      if (nextCfg.destinationDir) {
        const setRes = await sendToArchiverHost(
          'SET_DESTINATION_DIR',
          { destinationDir: nextCfg.destinationDir },
          6000
        );
        if (setRes && setRes.ok && setRes.destinationDir) {
          nextCfg.destinationDir = setRes.destinationDir;
        } else if (setRes && !setRes.hostDisconnected && setRes.error) {
          return { ok: false, error: setRes.error };
        } else if (setRes && setRes.error) {
          hostErr = setRes.error;
        }
      }
      await S.withStorageLock(() => S.setStorage({ archiverConfig: nextCfg }));
      return { ok: true, config: nextCfg, hostError: hostErr };
    }

    if (action === 'PICK_FOLDER') {
      const pickRes = await sendToArchiverHost('PICK_FOLDER', {}, 60000);
      if (pickRes && pickRes.ok && pickRes.destinationDir) {
        await S.withStorageLock(async () => {
          const st = await S.getStorage(['archiverConfig']);
          const cfg = U.normalizeArchiverConfig(st.archiverConfig);
          cfg.destinationDir = pickRes.destinationDir;
          await S.setStorage({ archiverConfig: cfg });
        });
      }
      return pickRes;
    }

    if (action === 'CHECK_EXISTS') {
      return await sendToArchiverHost('CHECK_EXISTS', { msgIds: payload.msgIds || [] }, 8000);
    }

    if (action === 'START_FILE') {
      return await sendToArchiverHost('START_FILE', payload, 12000);
    }

    if (action === 'FILE_CHUNK') {
      return await sendToArchiverHost('FILE_CHUNK', payload, 20000);
    }

    if (action === 'FINISH_FILE') {
      const fin = await sendToArchiverHost('FINISH_FILE', payload, 25000);
      if (fin && fin.ok && payload.msgId) {
        await S.withStorageLock(async () => {
          const st = await S.getStorage(['archiverLocalPending']);
          const list = Array.isArray(st.archiverLocalPending) ? st.archiverLocalPending : [];
          const next = list.filter((x) => x && x.msgId !== payload.msgId);
          if (next.length !== list.length) {
            await S.setStorage({ archiverLocalPending: next });
          }
        });
      }
      return fin;
    }

    if (action === 'ABORT_FILE') {
      return await sendToArchiverHost('ABORT_FILE', payload, 6000);
    }

    if (action === 'LOG_ERROR') {
      const res = await sendToArchiverHost('LOG_ERROR', payload, 8000);
      if (!res || !res.ok) {
        await S.withStorageLock(async () => {
          const st = await S.getStorage(['archiverLocalPending']);
          const list = Array.isArray(st.archiverLocalPending) ? st.archiverLocalPending : [];
          if (payload.msgId && !list.some((x) => x && x.msgId === payload.msgId)) {
            const next = [
              {
                msgId: String(payload.msgId),
                phone: String(payload.phone || ''),
                clientName: String(payload.clientName || 'Contato'),
                category: String(payload.category || 'Documentos'),
                filename: String(payload.filename || ''),
                timestampSec: Number(payload.timestampSec || 0),
                errorMessage: String(
                  payload.errorMessage || (res && res.error) || 'Auxiliar Windows offline'
                ),
                queuedAt: new Date().toISOString(),
              },
              ...list,
            ].slice(0, 200);
            await S.setStorage({ archiverLocalPending: next });
          }
        });
      }
      return res;
    }

    if (
      action === 'PING' ||
      action === 'QUERY_STATS' ||
      action === 'QUERY_CLIENTS' ||
      action === 'QUERY_HISTORY' ||
      action === 'EXPORT_CSV' ||
      action === 'OPEN_FOLDER'
    ) {
      return await sendToArchiverHost(action, payload, 12000);
    }

    if (action === 'RUN_CATCHUP') {
      return await sendMessageToActiveWhatsAppTab({ type: 'SF_ARCHIVER_RUN_CATCHUP' });
    }

    if (action === 'RETRY_ERRORS') {
      return await sendMessageToActiveWhatsAppTab({
        type: 'SF_ARCHIVER_RETRY_ERRORS',
        msgIds: Array.isArray(payload.msgIds) ? payload.msgIds : [],
      });
    }

    return { ok: false, error: 'Ação de arquivador desconhecida: ' + action };
  }

  globalScope.SF_BG_ARCHIVER = {
    setArchiverQueueStatus,
    getArchiverQueueStatus,
    sendToArchiverHost,
    sendMessageToActiveWhatsAppTab,
    handleArchiverAction,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const claimsSyncJs = `(function (globalScope) {
  'use strict';

  const C = globalScope.SF_SHARED_CONSTANTS;
  const U = globalScope.SF_SHARED_UTILS;
  const M = globalScope.SF_SHARED_MATCHING;
  const S = globalScope.SF_BG_STORAGE;
  const N = globalScope.SF_BG_NOTIFICATIONS;

  function applySingleEventToClaims(claims, eventRecord) {
    const nextClaims = [];
    for (const c of claims) {
      if (
        String(c.protocol || '').toLowerCase() ===
        String(eventRecord.protocol || '').toLowerCase()
      ) {
        if (eventRecord.type === 'stage_change' && eventRecord.stage) {
          if (eventRecord.stage === 'Pagamento efetivado ou encerrado') {
            continue;
          }
          nextClaims.push({ ...c, stage: eventRecord.stage, updatedAt: eventRecord.createdAt });
        } else if (eventRecord.type === 'add_note' && eventRecord.note) {
          const prevNotes = Array.isArray(c.recentNotes) ? c.recentNotes : [];
          const alreadyPresent = prevNotes.some(
            (n) => n && n.text === eventRecord.note && n.timestamp === eventRecord.createdAt
          );
          nextClaims.push({
            ...c,
            recentNotes: alreadyPresent
              ? prevNotes
              : [
                  {
                    timestamp: eventRecord.createdAt,
                    text: eventRecord.note,
                    actor: 'WhatsApp Mini CRM',
                  },
                  ...prevNotes,
                ].slice(0, 6),
            updatedAt: eventRecord.createdAt,
          });
        } else {
          nextClaims.push(c);
        }
      } else {
        nextClaims.push(c);
      }
    }
    return nextClaims;
  }

  async function pruneAndApplyClaims(claims, originOverride) {
    return S.withStorageLock(async () => {
      let safeClaims = Array.isArray(claims) ? claims : [];
      const state = await S.getStorage([
        'activeClaims',
        'unreadMap',
        'sinistroflowUrl',
        'reminders',
        'manualAttendance',
        'pendingEvents',
      ]);
      const pendingEvents = Array.isArray(state.pendingEvents) ? state.pendingEvents : [];
      for (const ev of pendingEvents) {
        if (ev && ev.protocol) {
          safeClaims = applySingleEventToClaims(safeClaims, ev);
        }
      }

      const currentUnread = state.unreadMap || {};
      const manualMap = { ...(state.manualAttendance || {}) };

      let manualChanged = false;
      for (const [mKey, att] of Object.entries(manualMap)) {
        if (att && M.isManualCoveredByClaims(att, safeClaims)) {
          delete manualMap[mKey];
          manualChanged = true;
        }
      }

      const validKeys = new Set([
        ...safeClaims.map((c) => c.protocol),
        ...Object.keys(manualMap),
      ]);
      const prunedUnread = {};
      for (const [key, entry] of Object.entries(currentUnread)) {
        if (validKeys.has(key)) {
          prunedUnread[key] = entry;
        }
      }

      const resolvedOrigin =
        originOverride && U.isSafeHttpUrl(originOverride)
          ? U.cleanOrigin(originOverride)
          : state.sinistroflowUrl || C.DEFAULT_ORIGIN;
      const originChanged = resolvedOrigin !== state.sinistroflowUrl;
      const claimsChanged =
        JSON.stringify(Array.isArray(state.activeClaims) ? state.activeClaims : []) !==
        JSON.stringify(safeClaims);
      const unreadChanged = JSON.stringify(currentUnread) !== JSON.stringify(prunedUnread);

      if (!claimsChanged && !unreadChanged && !manualChanged && !originChanged) {
        return {
          activeClaims: safeClaims,
          unreadMap: prunedUnread,
          unchanged: true,
        };
      }

      const nextState = {
        activeClaims: safeClaims,
        unreadMap: prunedUnread,
        lastSyncAt: new Date().toISOString(),
      };
      if (manualChanged) nextState.manualAttendance = manualMap;
      if (originChanged) nextState.sinistroflowUrl = resolvedOrigin;

      await S.setStorage(nextState);
      await N.updateExtensionBadge(safeClaims, manualMap, prunedUnread, state.reminders || []);
      return nextState;
    });
  }

  async function broadcastEventToSinistroFlowTabs(baseUrl, eventRecord) {
    try {
      const tabs = await chrome.tabs.query({});
      for (const tab of tabs) {
        if (tab.id && tab.url && tab.url.startsWith(baseUrl)) {
          chrome.tabs.sendMessage(
            tab.id,
            { type: 'SF_BRIDGE_CLAIM_EVENT', event: eventRecord },
            () => {
              void chrome.runtime.lastError;
            }
          );
        }
      }
    } catch {
      // Ignore tab query errors
    }
  }

  async function flushPendingEvents() {
    const state = await S.getStorage(['pendingEvents', 'sinistroflowUrl']);
    const queue = Array.isArray(state.pendingEvents) ? state.pendingEvents : [];
    if (queue.length === 0) return { flushed: 0, remaining: 0 };

    const baseUrl = U.cleanOrigin(state.sinistroflowUrl);
    const remaining = [];
    let flushed = 0;

    for (const ev of queue) {
      try {
        const resp = await fetch(baseUrl + '/api/extension/claim-events', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(ev),
        });
        if (resp.ok || resp.status === 400) {
          flushed++;
          if (resp.ok) {
            await broadcastEventToSinistroFlowTabs(baseUrl, ev);
          }
        } else {
          remaining.push(ev);
        }
      } catch {
        remaining.push(ev);
      }
    }

    if (flushed > 0 || remaining.length !== queue.length) {
      await S.withStorageLock(async () => {
        const latest = await S.getStorage(['pendingEvents']);
        const latestQueue = Array.isArray(latest.pendingEvents) ? latest.pendingEvents : [];
        const sentIds = new Set(
          queue
            .filter((ev) => !remaining.includes(ev))
            .map((ev) => ev && ev.id)
            .filter(Boolean)
        );
        const mergedRemaining = latestQueue.filter((ev) => !ev || !sentIds.has(ev.id));
        await S.setStorage({ pendingEvents: mergedRemaining });
      });
    }
    return { flushed, remaining: remaining.length };
  }

  async function syncFromServer() {
    await flushPendingEvents();
    const state = await S.getStorage(['sinistroflowUrl']);
    const baseUrl = U.cleanOrigin(state.sinistroflowUrl);
    try {
      const resp = await fetch(baseUrl + '/api/extension/active-claims', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) {
        return { ok: false, error: 'HTTP ' + resp.status };
      }
      const payload = await resp.json();
      if (Array.isArray(payload.claims)) {
        await pruneAndApplyClaims(payload.claims);
        return { ok: true, count: payload.claims.length };
      }
      return { ok: true, count: 0 };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Falha de rede' };
    }
  }

  async function submitClaimEvent(payload) {
    const resolvedType = payload.eventType || (payload.stage ? 'stage_change' : 'add_note');
    const eventRecord = {
      id: 'ext-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      protocol: String(payload.protocol || '').trim(),
      type: resolvedType === 'stage_change' ? 'stage_change' : 'add_note',
      stage: payload.stage ? String(payload.stage) : undefined,
      note: payload.note ? String(payload.note).trim().slice(0, 1000) : undefined,
      actor: 'WhatsApp Mini CRM',
      createdAt: new Date().toISOString(),
    };

    if (!eventRecord.protocol) {
      return { ok: false, error: 'Protocolo ausente.' };
    }

    let baseUrl = C.DEFAULT_ORIGIN;
    await S.withStorageLock(async () => {
      const state = await S.getStorage([
        'activeClaims',
        'manualAttendance',
        'unreadMap',
        'reminders',
        'sinistroflowUrl',
      ]);
      baseUrl = U.cleanOrigin(state.sinistroflowUrl);
      const activeClaims = Array.isArray(state.activeClaims) ? state.activeClaims : [];
      const nextClaims = applySingleEventToClaims(activeClaims, eventRecord);
      await S.setStorage({ activeClaims: nextClaims });
      await N.updateExtensionBadge(
        nextClaims,
        state.manualAttendance || {},
        state.unreadMap || {},
        state.reminders || []
      );
    });

    let serverOk = false;
    try {
      const resp = await fetch(baseUrl + '/api/extension/claim-events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(eventRecord),
      });
      serverOk = resp.ok;
    } catch {
      serverOk = false;
    }

    if (!serverOk) {
      await S.withStorageLock(async () => {
        const latest = await S.getStorage(['pendingEvents']);
        const prevQueue = Array.isArray(latest.pendingEvents) ? latest.pendingEvents : [];
        const nextQueue = [...prevQueue, eventRecord].slice(-100);
        await S.setStorage({ pendingEvents: nextQueue });
      });
    }

    await broadcastEventToSinistroFlowTabs(baseUrl, eventRecord);
    return { ok: true, serverOk, queuedOffline: !serverOk, event: eventRecord };
  }

  async function handleUnreadChatsUpdate(unreadByKey, seenReadKeys, senderTabId) {
    return S.withStorageLock(async () => {
      const state = await S.getStorage([
        'activeClaims',
        'manualAttendance',
        'unreadMap',
        'reminders',
        'notificationsEnabled',
        'attendanceNotifSound',
        'attendanceNotifVolume',
        'ignoredContactsMap',
        'markedRepliedMap',
        'dismissedQueueMap',
      ]);
      const ignoredMap = state.ignoredContactsMap || {};
      const repliedMap = state.markedRepliedMap || {};
      const dismissedMap = state.dismissedQueueMap || {};
      const activeClaims = (Array.isArray(state.activeClaims) ? state.activeClaims : []).filter(
        (c) => c && !M.isClaimInMap(c, ignoredMap) && !M.isClaimInMap(c, dismissedMap)
      );
      const manualMap = state.manualAttendance || {};
      const prevUnread = state.unreadMap || {};
      const notificationsEnabled = state.notificationsEnabled !== false;
      const notifSound = U.normalizeAttendanceSoundId(state.attendanceNotifSound);
      const notifVolume = U.normalizeAttendanceSoundVol(state.attendanceNotifVolume);
      const useCustomSound = notifSound !== 'silencioso';
      const readSet = new Set(Array.isArray(seenReadKeys) ? seenReadKeys : []);

      const validKeys = new Set([
        ...activeClaims.map((c) => c.protocol),
        ...Object.entries(manualMap)
          .filter(
            ([, att]) =>
              att &&
              !M.isContactInMap(ignoredMap, att.name, att.phone) &&
              !M.isContactInMap(dismissedMap, att.name, att.phone) &&
              !M.isManualCoveredByClaims(att, activeClaims)
          )
          .map(([k]) => k),
      ]);

      const nextUnread = {};
      for (const [k, entry] of Object.entries(prevUnread)) {
        if (validKeys.has(k) && !readSet.has(k)) {
          nextUnread[k] = entry;
        }
      }

      let shouldPlayAttendanceSound = false;
      const notifyIfChanged = (key, titleName, subtitleLabel, incoming) => {
        const prev = prevUnread[key];
        const alreadyNotifiedSameState =
          prev &&
          prev.notified &&
          prev.unreadCount === incoming.unreadCount &&
          (prev.preview || '') === (incoming.preview || '');

        nextUnread[key] = {
          unreadCount: incoming.unreadCount,
          preview: incoming.preview || '',
          clientName: titleName,
          updatedAt:
            alreadyNotifiedSameState && prev && prev.updatedAt
              ? prev.updatedAt
              : new Date().toISOString(),
          notified: true,
        };

        if (notificationsEnabled && !alreadyNotifiedSameState) {
          shouldPlayAttendanceSound = true;
          const notifId = 'sf_msg::' + encodeURIComponent(key) + '::' + Date.now();
          const detail = incoming.preview ? ' — ' + incoming.preview : '';
          N.dispatchChromeNotification(
            notifId,
            'Nova mensagem: ' + titleName,
            subtitleLabel + detail,
            null,
            { silent: useCustomSound }
          );
        }
      };

      for (const claim of activeClaims) {
        if (M.isClaimInMap(claim, repliedMap)) continue;
        const incoming = unreadByKey ? unreadByKey[claim.protocol] : null;
        if (incoming && incoming.unreadCount > 0) {
          notifyIfChanged(
            claim.protocol,
            claim.clientName,
            claim.badgeLabel + ' (' + claim.protocol + ')',
            incoming
          );
        }
      }

      for (const [mKey, att] of Object.entries(manualMap)) {
        if (
          !att ||
          M.isContactInMap(ignoredMap, att.name, att.phone) ||
          M.isContactInMap(dismissedMap, att.name, att.phone) ||
          M.isContactInMap(repliedMap, att.name, att.phone) ||
          M.isManualCoveredByClaims(att, activeClaims)
        ) {
          continue;
        }
        const incoming = unreadByKey ? unreadByKey[mKey] : null;
        if (incoming && incoming.unreadCount > 0) {
          notifyIfChanged(
            mKey,
            att.name || incoming.clientName || 'Cliente',
            'Em Atendimento (WhatsApp)',
            incoming
          );
        }
      }

      if (shouldPlayAttendanceSound && useCustomSound) {
        N.playAttendanceSoundOnWhatsAppTab(notifSound, notifVolume, senderTabId, false);
      }

      if (JSON.stringify(prevUnread) !== JSON.stringify(nextUnread)) {
        await S.setStorage({ unreadMap: nextUnread });
        await N.updateExtensionBadge(activeClaims, manualMap, nextUnread, state.reminders || []);
      }
    });
  }

  async function focusWhatsAppTab(messagePayload) {
    const tabs = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' });
    if (tabs && tabs.length > 0) {
      const targetTab = tabs[0];
      await chrome.tabs.update(targetTab.id, { active: true });
      if (targetTab.windowId) {
        await chrome.windows.update(targetTab.windowId, { focused: true });
      }
      if (messagePayload) {
        chrome.tabs.sendMessage(targetTab.id, messagePayload, () => {
          void chrome.runtime.lastError;
        });
      }
    } else {
      chrome.tabs.create({ url: 'https://web.whatsapp.com/' });
    }
  }

  globalScope.SF_BG_CLAIMS = {
    applySingleEventToClaims,
    pruneAndApplyClaims,
    broadcastEventToSinistroFlowTabs,
    flushPendingEvents,
    syncFromServer,
    submitClaimEvent,
    handleUnreadChatsUpdate,
    focusWhatsAppTab,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const indexJs = `// SinistroFlow Mini CRM — Modular Manifest V3 Service Worker (v4.0.0)
importScripts(
  '/shared/constants.js',
  '/shared/utils.js',
  '/shared/matching.js',
  '/background/storage-store.js',
  '/background/notifications.js',
  '/background/native-archiver.js',
  '/background/claims-sync.js'
);

(function (globalScope) {
  'use strict';

  const C = globalScope.SF_SHARED_CONSTANTS;
  const U = globalScope.SF_SHARED_UTILS;
  const S = globalScope.SF_BG_STORAGE;
  const N = globalScope.SF_BG_NOTIFICATIONS;
  const A = globalScope.SF_BG_ARCHIVER;
  const CS = globalScope.SF_BG_CLAIMS;

  chrome.runtime.onInstalled.addListener(() => {
    S.ensureDefaults();
    chrome.alarms.create(C.ALARM_NAME, { periodInMinutes: 1 });
    CS.syncFromServer();
  });

  chrome.runtime.onStartup.addListener(() => {
    S.ensureDefaults();
    chrome.alarms.create(C.ALARM_NAME, { periodInMinutes: 1 });
    CS.syncFromServer();
    N.checkDueReminders();
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === C.ALARM_NAME) {
      CS.syncFromServer();
      N.checkDueReminders();
      S.runAutoBackupIfDue(false).catch(() => {});
    }
  });

  chrome.notifications.onClicked.addListener((notifId) => {
    const parts = String(notifId || '').split('::');
    const kind = parts[0];
    const ref = parts[1] ? decodeURIComponent(parts[1]) : '';
    if (kind === 'sf_test') {
      CS.focusWhatsAppTab(null);
    } else if (kind === 'sf_rem') {
      CS.focusWhatsAppTab({ type: 'SF_FOCUS_CLIENT_CHAT', ref });
    } else {
      CS.focusWhatsAppTab({ type: 'SF_FOCUS_CLIENT_CHAT', protocol: ref, ref });
    }
    chrome.notifications.clear(notifId);
  });

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === 'SF_AUTHORIZE_ORIGIN') {
      const senderUrl = String((sender && sender.url) || '');
      if (!senderUrl.startsWith('chrome-extension://' + chrome.runtime.id + '/')) {
        sendResponse({ ok: false, error: 'Apenas o popup da extensão pode autorizar novas origens.' });
        return false;
      }
      S.authorizeCrmOrigin(message.origin)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_STORAGE_PATCH') {
      S.applyAtomicStoragePatch(message.ops)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_GET_DIAGNOSTICS') {
      sendResponse({ ok: true, version: C.EXTENSION_VERSION, storageDiag: S.diag.list() });
      return false;
    }

    if (message.type === 'SF_PUSH_CLAIMS') {
      S.isAuthorizedCrmSender(sender)
        .then((allowed) => {
          if (!allowed) {
            sendResponse({
              ok: false,
              unauthorizedOrigin: true,
              error:
                'Origem não autorizada para sincronizar sinistros. Abra o popup da extensão SinistroFlow e autorize esta URL.',
            });
            return;
          }
          return CS.pruneAndApplyClaims(message.claims, message.origin).then((res) =>
            sendResponse({ ok: true, count: res.activeClaims.length })
          );
        })
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_SYNC_NOW') {
      Promise.all([S.ensureDefaults(), CS.syncFromServer(), N.checkDueReminders()])
        .then(([, res]) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_SUBMIT_CLAIM_EVENT') {
      CS.submitClaimEvent(message)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_UPDATE_UNREAD_CHATS') {
      const senderTabId =
        sender && sender.tab && typeof sender.tab.id === 'number' ? sender.tab.id : null;
      CS.handleUnreadChatsUpdate(message.unreadByKey || {}, message.seenReadKeys || [], senderTabId)
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_MARK_KEY_READ') {
      S.withStorageLock(async () => {
        const state = await S.getStorage([
          'activeClaims',
          'manualAttendance',
          'unreadMap',
          'reminders',
        ]);
        const nextUnread = { ...(state.unreadMap || {}) };
        const keys = Array.isArray(message.keys)
          ? message.keys
          : message.key
            ? [message.key]
            : [];
        let changed = false;
        keys.forEach((k) => {
          if (k && nextUnread[k]) {
            delete nextUnread[k];
            changed = true;
          }
        });
        if (changed) {
          await S.setStorage({ unreadMap: nextUnread });
          await N.updateExtensionBadge(
            state.activeClaims || [],
            state.manualAttendance || {},
            nextUnread,
            state.reminders || []
          );
        }
        return { ok: true };
      })
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_REFRESH_BADGE') {
      S.getStorage(['activeClaims', 'manualAttendance', 'unreadMap', 'reminders'])
        .then(async (state) => {
          await N.updateExtensionBadge(
            state.activeClaims || [],
            state.manualAttendance || {},
            state.unreadMap || {},
            state.reminders || []
          );
          sendResponse({ ok: true });
        })
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_FINALIZE_ATTENDANCE') {
      S.withStorageLock(async () => {
        const state = await S.getStorage([
          'activeClaims',
          'manualAttendance',
          'unreadMap',
          'reminders',
        ]);
        const nextManual = { ...(state.manualAttendance || {}) };
        const nextUnread = { ...(state.unreadMap || {}) };
        const keysToRemove = Array.isArray(message.keys) ? message.keys : [];
        keysToRemove.forEach((k) => {
          if (k) {
            delete nextManual[k];
            delete nextUnread[k];
          }
        });
        await S.setStorage({ manualAttendance: nextManual, unreadMap: nextUnread });
        await N.updateExtensionBadge(
          state.activeClaims || [],
          nextManual,
          nextUnread,
          state.reminders || []
        );
        return { ok: true };
      })
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_ADD_REMINDER') {
      S.withStorageLock(async () => {
        const state = await S.getStorage([
          'reminders',
          'activeClaims',
          'manualAttendance',
          'unreadMap',
        ]);
        const list = Array.isArray(state.reminders) ? state.reminders : [];
        const rem = {
          id: 'rem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          contactKey: String(message.contactKey || ''),
          clientName: String(message.clientName || 'Cliente').slice(0, 120),
          protocol: message.protocol ? String(message.protocol) : '',
          badgeLabel: message.badgeLabel ? String(message.badgeLabel) : '',
          note: String(message.note || '').trim().slice(0, 300),
          dueAtIso: String(message.dueAtIso || new Date(Date.now() + 3600000).toISOString()),
          notified: false,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        const next = [rem, ...list].slice(0, 100);
        await S.setStorage({ reminders: next });
        await N.updateExtensionBadge(
          state.activeClaims || [],
          state.manualAttendance || {},
          state.unreadMap || {},
          next
        );
        return { ok: true, reminder: rem };
      })
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_DELETE_REMINDER') {
      S.withStorageLock(async () => {
        const state = await S.getStorage([
          'reminders',
          'activeClaims',
          'manualAttendance',
          'unreadMap',
        ]);
        const list = Array.isArray(state.reminders) ? state.reminders : [];
        const next = list.filter((r) => r && r.id !== message.id);
        await S.setStorage({ reminders: next });
        await N.updateExtensionBadge(
          state.activeClaims || [],
          state.manualAttendance || {},
          state.unreadMap || {},
          next
        );
        return { ok: true };
      })
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_OPEN_WHATSAPP_CHAT') {
      CS.focusWhatsAppTab({
        type: 'SF_FOCUS_CLIENT_CHAT',
        protocol: message.protocol || '',
        ref: message.ref || '',
        phone: message.phone || '',
      })
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_OPEN_KANBAN_IN_WHATSAPP') {
      CS.focusWhatsAppTab({ type: 'SF_OPEN_KANBAN' })
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_OPEN_SINISTROFLOW_URL') {
      const targetUrl = String(message.url || '').trim();
      if (!U.isSafeHttpUrl(targetUrl)) {
        sendResponse({ ok: false, error: 'URL inválida.' });
        return false;
      }
      chrome.tabs
        .create({ url: targetUrl, active: true })
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_TEST_NOTIFICATION') {
      S.getStorage(['notificationsEnabled', 'attendanceNotifSound', 'attendanceNotifVolume']).then(
        (state) => {
          const enabled = state.notificationsEnabled !== false;
          const soundId = U.normalizeAttendanceSoundId(state.attendanceNotifSound);
          const volume = U.normalizeAttendanceSoundVol(state.attendanceNotifVolume);
          const sendTest = (permissionLevel) => {
            if (!enabled) {
              sendResponse({
                ok: false,
                permissionLevel,
                notificationsEnabled: false,
                error: 'As notificações estão desativadas nas Configurações da extensão.',
              });
              return;
            }
            if (permissionLevel === 'denied') {
              sendResponse({
                ok: false,
                permissionLevel,
                notificationsEnabled: true,
                error:
                  'Permissão bloqueada pelo Chrome. Libere notificações em Configurações do Chrome.',
              });
              return;
            }
            const notifId = 'sf_test::ok::' + Date.now();
            N.dispatchChromeNotification(
              notifId,
              'Teste de Notificação — SinistroFlow',
              'Notificação da aba Em Atendimento ativa com som personalizado!',
              (res) => {
                sendResponse({
                  ok: res.ok,
                  permissionLevel,
                  notificationsEnabled: true,
                  soundId,
                  volume,
                  error: res.error,
                });
              },
              { silent: soundId !== 'silencioso' }
            );
          };

          if (chrome.notifications && typeof chrome.notifications.getPermissionLevel === 'function') {
            chrome.notifications.getPermissionLevel((level) => sendTest(level || 'granted'));
          } else {
            sendTest('granted');
          }
        }
      );
      return true;
    }

    if (message.type === 'SF_EXPORT_BACKUP') {
      S.buildExtensionBackupPayload('manual-export')
        .then((payload) => sendResponse({ ok: true, payload }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_IMPORT_BACKUP') {
      S.applyExtensionBackupImport(message.payload)
        .then(async (res) => {
          const refreshed = await S.getStorage([
            'activeClaims',
            'manualAttendance',
            'unreadMap',
            'reminders',
          ]);
          await N.updateExtensionBadge(
            refreshed.activeClaims || [],
            refreshed.manualAttendance || {},
            refreshed.unreadMap || {},
            refreshed.reminders || []
          );
          sendResponse({ ok: true, restoredKeys: res.restoredKeys });
        })
        .catch((err) =>
          sendResponse({ ok: false, error: err && err.message ? err.message : String(err) })
        );
      return true;
    }

    if (message.type === 'SF_RUN_AUTO_BACKUP') {
      S.runAutoBackupIfDue(true)
        .then((res) => sendResponse({ ok: true, entry: res.entry }))
        .catch((err) => sendResponse({ ok: false, error: String(err) }));
      return true;
    }

    if (message.type === 'SF_RESTORE_LATEST_SNAPSHOT') {
      S.getStorage(['autoBackups']).then((state) => {
        const list = Array.isArray(state.autoBackups) ? state.autoBackups : [];
        if (!list.length || !list[0] || !list[0].payload) {
          sendResponse({ ok: false, error: 'Nenhum backup automático salvo ainda.' });
          return;
        }
        S.applyExtensionBackupImport(list[0].payload)
          .then(async (res) => {
            const refreshed = await S.getStorage([
              'activeClaims',
              'manualAttendance',
              'unreadMap',
              'reminders',
            ]);
            await N.updateExtensionBadge(
              refreshed.activeClaims || [],
              refreshed.manualAttendance || {},
              refreshed.unreadMap || {},
              refreshed.reminders || []
            );
            sendResponse({ ok: true, restoredKeys: res.restoredKeys });
          })
          .catch((err) =>
            sendResponse({ ok: false, error: err && err.message ? err.message : String(err) })
          );
      });
      return true;
    }

    if (message.type === 'SF_ARCHIVER_QUEUE_STATUS') {
      A.setArchiverQueueStatus(message)
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: true }));
      return true;
    }

    if (message.type === 'SF_ARCHIVER_ACTION') {
      S.isAuthorizedCrmSender(sender)
        .then((allowed) => {
          if (!allowed) {
            return {
              ok: false,
              unauthorizedOrigin: true,
              error:
                'Esta URL do CRM ainda não está autorizada na extensão. Clique no ícone da extensão SinistroFlow e use "Autorizar esta aba" nas Configurações.',
            };
          }
          return A.handleArchiverAction(message.action, message.payload);
        })
        .then((res) => sendResponse(res))
        .catch((err) =>
          sendResponse({ ok: false, error: err && err.message ? err.message : String(err) })
        );
      return true;
    }

    return false;
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  return {
    'background/storage-store.js': storageStoreJs,
    'background/notifications.js': notificationsJs,
    'background/native-archiver.js': nativeArchiverJs,
    'background/claims-sync.js': claimsSyncJs,
    'background/index.js': indexJs,
  };
}
