export const EXTENSION_VERSION = '4.1.0';

export function getSharedExtensionFiles(normalizedOrigin: string): Record<string, string> {
  const constantsJs = `(function (globalScope) {
  'use strict';

  const DEFAULT_ORIGIN = '${normalizedOrigin}';
  const EXTENSION_VERSION = '${EXTENSION_VERSION}';
  const ALARM_NAME = 'sf_sync_and_reminders';
  const ARCHIVER_HOST_NAME = 'com.sinistroflow.wa_archiver';

  const DEFAULT_LABELS = [
    { id: 'lbl_urgente', name: 'Urgente', color: '#dc2626' },
    { id: 'lbl_docs', name: 'Aguardando Docs', color: '#d97706' },
    { id: 'lbl_vistoria', name: 'Vistoria', color: '#2563eb' },
    { id: 'lbl_oficina', name: 'Oficina', color: '#7c3aed' },
    { id: 'lbl_retorno', name: 'Retorno Hoje', color: '#059669' },
  ];

  const DEFAULT_RESPONSE_TIME_THRESHOLDS = { t1: 15, t2: 60, t3: 240 };

  const DEFAULT_ARCHIVER_CONFIG = {
    enabled: true,
    destinationDir: 'D:\\\\ARQUIVOS_WHATSAPP',
    types: {
      documents: true,
      images: true,
      videos: true,
      audios: true,
    },
  };

  const ATTENDANCE_SOUND_OPTIONS = [
    { id: 'sinistro_duplo', label: 'Sino Duplo (Padrão)' },
    { id: 'cristal', label: 'Cristal Ascendente (Suave)' },
    { id: 'alerta_urgente', label: 'Alerta Corporativo (Duplo pulso)' },
    { id: 'gongo_suave', label: 'Gongo Suave (Ressonante)' },
    { id: 'sonar', label: 'Radar / Sonar (Destaque limpo)' },
    { id: 'marimba', label: 'Marimba Alegre (3 notas)' },
    { id: 'silencioso', label: 'Padrão do sistema (sem som extra)' },
  ];

  const VALID_ATTENDANCE_SOUNDS = ATTENDANCE_SOUND_OPTIONS.map((o) => o.id);

  const EXTENSION_BACKUP_KEYS = [
    'sinistroflowUrl',
    'authorizedOrigins',
    'manualAttendance',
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
    'notificationsEnabled',
    'attendanceNotifSound',
    'attendanceNotifVolume',
    'responseTimeThresholds',
    'archiverConfig',
  ];

  const STORAGE_LIMITS = {
    MAX_CONTACT_DIRECTORY: 1500,
    MAX_AUTO_BACKUPS: 5,
    SOFT_QUOTA_BYTES: 6 * 1024 * 1024, // 6 MB safe ceiling under Chrome's 10 MB local quota
    LRU_AVATAR_CACHE: 400,
    LRU_FAILED_AVATARS: 300,
    LRU_AVATAR_COOLDOWN: 400,
    LRU_ARCHIVER_DONE: 2000,
    LRU_ARCHIVER_META: 800,
    LRU_BRIDGE_BLOB_URLS: 60,
  };

  globalScope.SF_SHARED_CONSTANTS = {
    DEFAULT_ORIGIN,
    EXTENSION_VERSION,
    ALARM_NAME,
    ARCHIVER_HOST_NAME,
    DEFAULT_LABELS,
    DEFAULT_RESPONSE_TIME_THRESHOLDS,
    DEFAULT_ARCHIVER_CONFIG,
    ATTENDANCE_SOUND_OPTIONS,
    VALID_ATTENDANCE_SOUNDS,
    EXTENSION_BACKUP_KEYS,
    STORAGE_LIMITS,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const utilsJs = `(function (globalScope) {
  'use strict';

  const C = globalScope.SF_SHARED_CONSTANTS || {};
  const DEFAULT_ORIGIN = C.DEFAULT_ORIGIN || '${normalizedOrigin}';
  const DEFAULT_RT = C.DEFAULT_RESPONSE_TIME_THRESHOLDS || { t1: 15, t2: 60, t3: 240 };
  const DEFAULT_ARCHIVER = C.DEFAULT_ARCHIVER_CONFIG || {
    enabled: true,
    destinationDir: 'D:\\\\ARQUIVOS_WHATSAPP',
    types: { documents: true, images: true, videos: true, audios: true },
  };
  const VALID_SOUNDS = Array.isArray(C.VALID_ATTENDANCE_SOUNDS)
    ? C.VALID_ATTENDANCE_SOUNDS
    : ['sinistro_duplo', 'cristal', 'alerta_urgente', 'gongo_suave', 'sonar', 'marimba', 'silencioso'];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isSafeHttpUrl(raw) {
    try {
      const parsed = new URL(String(raw || '').trim());
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  function cleanOrigin(raw, fallbackOrigin) {
    const trimmed = String(raw || '').trim().replace(/\\/+$/, '');
    if (trimmed && isSafeHttpUrl(trimmed)) {
      try {
        return new URL(trimmed).origin;
      } catch {
        return trimmed;
      }
    }
    return fallbackOrigin || DEFAULT_ORIGIN;
  }

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\\u0300-\\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\\s]/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
  }

  function normalizeResponseTimeThresholds(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const t1 = Math.round(Number(src.t1));
    const t2 = Math.round(Number(src.t2));
    const t3 = Math.round(Number(src.t3));
    if (
      Number.isFinite(t1) &&
      Number.isFinite(t2) &&
      Number.isFinite(t3) &&
      t1 >= 1 &&
      t2 > t1 &&
      t3 > t2 &&
      t3 <= 43200
    ) {
      return { t1, t2, t3 };
    }
    return { t1: DEFAULT_RT.t1, t2: DEFAULT_RT.t2, t3: DEFAULT_RT.t3 };
  }

  function normalizeAttendanceSoundId(raw) {
    const val = String(raw || '').trim();
    return VALID_SOUNDS.includes(val) ? val : 'sinistro_duplo';
  }

  function normalizeAttendanceSoundVol(raw) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return 80;
    return Math.max(20, Math.min(100, n));
  }

  function normalizeArchiverConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const t = src.types && typeof src.types === 'object' ? src.types : {};
    return {
      enabled: src.enabled !== false,
      destinationDir:
        typeof src.destinationDir === 'string' && src.destinationDir.trim()
          ? src.destinationDir.trim()
          : DEFAULT_ARCHIVER.destinationDir,
      types: {
        documents: t.documents !== false,
        images: t.images !== false,
        videos: t.videos !== false,
        audios: t.audios !== false,
      },
    };
  }

  const INVALID_CONTACT_EXACT = new Set([
    'whatsapp',
    'whatsapp business',
    'conversas',
    'chats',
    'arquivadas',
    'archived',
    'pesquisar',
    'search',
    'grupos',
    'groups',
    'não lidas',
    'nao lidas',
    'unread',
    'tudo',
    'all',
    'favoritos',
    'favorites',
    'etiquetas',
    'labels',
    'comunidades',
    'communities',
    'status',
    'canais',
    'channels',
    'ligações',
    'ligacoes',
    'calls',
    'configurações',
    'configuracoes',
    'settings',
    'perfil',
    'profile',
    'nova conversa',
    'new chat',
    'menu',
    'dados do contato',
    'contact info',
    'em atendimento',
    'aguardando cliente',
    'ignorados',
    'respondido',
    'sem resposta',
  ]);

  function isInvalidContactTitle(raw) {
    const clean = String(raw || '').trim();
    if (!clean || clean.length < 2) return true;
    const lower = clean.toLowerCase();
    if (INVALID_CONTACT_EXACT.has(lower)) return true;
    if (clean.length > 90) return true;
    if (/^(ontem|yesterday|hoje|today|online|digitando|gravando|typing|recording)/i.test(clean)) {
      return true;
    }
    if (/^\\d{1,2}:\\d{2}(\\s?(am|pm))?$/i.test(clean)) return true;
    if (/^\\d{1,2}\\/\\d{1,2}(\\/\\d{2,4})?$/.test(clean)) return true;
    if (/^\\+?\\d+$/.test(clean.replace(/\\s+/g, '')) && clean.replace(/\\D/g, '').length < 8) {
      return true;
    }
    return false;
  }

  // O(1) Bounded LRU Map to prevent unbounded memory growth over 12h+ sessions
  function createLruMap(maxSize, onEvict) {
    const limit = Math.max(8, Number(maxSize) || 200);
    const map = new Map();
    return {
      get size() {
        return map.size;
      },
      has(key) {
        return map.has(key);
      },
      get(key) {
        if (!map.has(key)) return undefined;
        const val = map.get(key);
        map.delete(key);
        map.set(key, val);
        return val;
      },
      set(key, val) {
        if (map.has(key)) {
          map.delete(key);
        } else if (map.size >= limit) {
          const oldestKey = map.keys().next().value;
          const oldestVal = map.get(oldestKey);
          map.delete(oldestKey);
          if (typeof onEvict === 'function') {
            try {
              onEvict(oldestVal, oldestKey);
            } catch {
              // ignore eviction callback failure
            }
          }
        }
        map.set(key, val);
        return this;
      },
      delete(key) {
        if (!map.has(key)) return false;
        const val = map.get(key);
        const ok = map.delete(key);
        if (ok && typeof onEvict === 'function') {
          try {
            onEvict(val, key);
          } catch {
            // ignore
          }
        }
        return ok;
      },
      clear() {
        if (typeof onEvict === 'function') {
          for (const [k, v] of map.entries()) {
            try {
              onEvict(v, k);
            } catch {
              // ignore
            }
          }
        }
        map.clear();
      },
      entries() {
        return map.entries();
      },
      keys() {
        return map.keys();
      },
      values() {
        return map.values();
      },
      forEach(cb) {
        map.forEach(cb);
      },
    };
  }

  function createLruSet(maxSize) {
    const limit = Math.max(8, Number(maxSize) || 300);
    const set = new Set();
    return {
      get size() {
        return set.size;
      },
      has(val) {
        return set.has(val);
      },
      add(val) {
        if (set.has(val)) {
          set.delete(val);
        } else if (set.size >= limit) {
          const oldest = set.values().next().value;
          set.delete(oldest);
        }
        set.add(val);
        return this;
      },
      delete(val) {
        return set.delete(val);
      },
      clear() {
        set.clear();
      },
      forEach(cb) {
        set.forEach(cb);
      },
    };
  }

  // Lightweight ring-buffer diagnostics (zero console noise in normal operation)
  function createDiagLogger(namespace, maxEntries) {
    const cap = Math.max(10, Number(maxEntries) || 40);
    const entries = [];
    return {
      warn(scope, err) {
        const msg = err && err.message ? err.message : String(err || 'unknown');
        entries.push({
          ts: new Date().toISOString(),
          ns: namespace,
          scope: String(scope || 'general'),
          msg: msg.slice(0, 260),
        });
        if (entries.length > cap) entries.shift();
      },
      list() {
        return entries.slice();
      },
      clear() {
        entries.length = 0;
      },
    };
  }

  // Unified Web Audio notification synthesizer (reused by both content & popup)
  let sharedAudioCtx = null;
  function getSharedAudioContext() {
    try {
      const Ctx = globalScope.AudioContext || globalScope.webkitAudioContext;
      if (!Ctx) return null;
      if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
        sharedAudioCtx = new Ctx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }
      return sharedAudioCtx;
    } catch {
      return null;
    }
  }

  function playSynthAttendanceTone(soundId, volumePct) {
    const id = normalizeAttendanceSoundId(soundId);
    if (id === 'silencioso') return false;
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    const vol = (normalizeAttendanceSoundVol(volumePct) / 100) * 0.36;
    const now = ctx.currentTime + 0.015;

    const scheduleNote = (freq, startOffset, duration, waveType, gainScale, endFreq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = waveType || 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq && endFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
      }
      const peak = Math.max(0.001, vol * (gainScale || 1));
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.linearRampToValueAtTime(peak, now + startOffset + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    try {
      if (id === 'sinistro_duplo') {
        scheduleNote(880, 0.0, 0.18, 'triangle', 0.9);
        scheduleNote(1760, 0.0, 0.14, 'sine', 0.3);
        scheduleNote(1318.5, 0.14, 0.28, 'triangle', 1.0);
        scheduleNote(2637, 0.14, 0.22, 'sine', 0.25);
      } else if (id === 'cristal') {
        scheduleNote(1046.5, 0.0, 0.16, 'sine', 0.85);
        scheduleNote(1318.5, 0.1, 0.18, 'sine', 0.9);
        scheduleNote(1568.0, 0.2, 0.32, 'sine', 1.0);
      } else if (id === 'alerta_urgente') {
        scheduleNote(740, 0.0, 0.11, 'triangle', 1.0);
        scheduleNote(987.8, 0.11, 0.12, 'triangle', 1.0);
        scheduleNote(740, 0.27, 0.11, 'triangle', 0.95);
        scheduleNote(987.8, 0.38, 0.18, 'triangle', 1.05);
      } else if (id === 'gongo_suave') {
        scheduleNote(523.25, 0.0, 0.55, 'sine', 1.0);
        scheduleNote(1046.5, 0.0, 0.42, 'sine', 0.42);
        scheduleNote(1568.0, 0.02, 0.28, 'sine', 0.18);
      } else if (id === 'sonar') {
        scheduleNote(1174.66, 0.0, 0.22, 'sine', 0.95, 1120);
        scheduleNote(880, 0.2, 0.3, 'sine', 0.7, 840);
      } else if (id === 'marimba') {
        scheduleNote(659.25, 0.0, 0.11, 'triangle', 1.0);
        scheduleNote(783.99, 0.09, 0.11, 'triangle', 1.0);
        scheduleNote(1046.5, 0.18, 0.22, 'triangle', 1.05);
      }
      return true;
    } catch {
      return false;
    }
  }

  globalScope.SF_SHARED_UTILS = {
    escapeHtml,
    isSafeHttpUrl,
    cleanOrigin,
    normalizeText,
    normalizeResponseTimeThresholds,
    normalizeAttendanceSoundId,
    normalizeAttendanceSoundVol,
    normalizeArchiverConfig,
    isInvalidContactTitle,
    INVALID_CONTACT_EXACT,
    createLruMap,
    createLruSet,
    createDiagLogger,
    getSharedAudioContext,
    playSynthAttendanceTone,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  const matchingJs = `(function (globalScope) {
  'use strict';

  const U = globalScope.SF_SHARED_UTILS || {};
  const normalizeText =
    U.normalizeText ||
    function (value) {
      return String(value || '')
        .normalize('NFD')
        .replace(/[\\u0300-\\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\\s]/g, ' ')
        .replace(/\\s+/g, ' ')
        .trim();
    };

  const NAME_STOP_WORDS = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);

  // Relational qualifiers that identify a DIFFERENT person linked to an insured client
  // (prevents "Andre Pandolfo" from ever matching "Elaine - terceira Andre Pandolfo")
  const RELATIONAL_ROLE_WORDS = new Set([
    'terceiro',
    'terceira',
    'terceiros',
    'vitima',
    'vitimas',
    'oficina',
    'funilaria',
    'advogado',
    'advogada',
    'corretor',
    'corretora',
    'filho',
    'filha',
    'esposa',
    'esposo',
    'marido',
    'conjuge',
    'mae',
    'pai',
    'irmao',
    'irma',
    'tio',
    'tia',
    'motorista',
    'condutor',
    'condutora',
    'seguradora',
    'guincho',
    'despachante',
    'testemunha',
    'proprietario',
    'proprietaria',
    'locadora',
    'associacao',
  ]);

  function normalizePhoneDigits(phone) {
    const digits = String(phone || '').replace(/\\D/g, '');
    if (!digits) return '';
    return digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  }

  function hasValidPhone(raw) {
    return normalizePhoneDigits(raw).length >= 8;
  }

  function phonesMatch(a, b) {
    const da = normalizePhoneDigits(a);
    const db = normalizePhoneDigits(b);
    if (!da || !db || da.length < 8 || db.length < 8) return false;
    if (da === db) return true;
    const minLen = Math.min(da.length, db.length);
    if (minLen >= 8) {
      return da.slice(-8) === db.slice(-8);
    }
    return false;
  }

  function buildContactKey(name, phone) {
    const digits = normalizePhoneDigits(phone);
    if (digits.length >= 8) return 'p:' + digits.slice(-11);
    const norm = normalizeText(name);
    if (norm) return 'n:' + norm;
    return '';
  }

  function tokenizeName(value) {
    return normalizeText(value)
      .split(' ')
      .filter((w) => w.length >= 2 && !NAME_STOP_WORDS.has(w));
  }

  function extractRoleSignature(tokens) {
    return tokens.filter((t) => RELATIONAL_ROLE_WORDS.has(t)).sort().join('|');
  }

  function namesMatch(a, b) {
    const na = normalizeText(a);
    const nb = normalizeText(b);
    if (!na || !nb) return false;
    if (na === nb) return true;

    const ta = tokenizeName(na);
    const tb = tokenizeName(nb);
    if (ta.length < 2 || tb.length < 2) return false;

    // Guard 1: Never match an insured directly with a third-party/victim/workshop contact
    // e.g. "Andre Pandolfo" vs "Elaine - terceira Andre Pandolfo"
    const roleA = extractRoleSignature(ta);
    const roleB = extractRoleSignature(tb);
    if (roleA !== roleB) return false;

    // Guard 2: First meaningful token must match so "Elaine ... Andre Pandolfo" never matches "Andre Pandolfo"
    if (ta[0] !== tb[0]) return false;

    const shorter = ta.length <= tb.length ? ta : tb;
    const longer = ta.length <= tb.length ? tb : ta;
    const longerSet = new Set(longer);

    // Every token of the shorter name exists in the longer name AND first token matches
    if (shorter.every((t) => longerSet.has(t))) return true;

    // First + last name match (e.g. "Maria Silva" vs "Maria Aparecida Silva")
    return shorter[0] === longer[0] && shorter[shorter.length - 1] === longer[longer.length - 1];
  }

  function resolvePhoneCandidate(name, phone) {
    if (hasValidPhone(phone)) return phone;
    if (hasValidPhone(name)) return name;
    return '';
  }

  // Phone is the sovereign primary identifier:
  // If BOTH contacts carry valid phone numbers and they DO NOT match, return false immediately.
  function contactMatchesTarget(nameA, phoneA, nameB, phoneB) {
    const pA = resolvePhoneCandidate(nameA, phoneA);
    const pB = resolvePhoneCandidate(nameB, phoneB);

    if (pA && pB) {
      return phonesMatch(pA, pB);
    }

    if (phonesMatch(phoneA, phoneB)) return true;
    if (nameA && phonesMatch(nameA, phoneB)) return true;
    if (nameB && phonesMatch(phoneA, nameB)) return true;

    return namesMatch(nameA, nameB);
  }

  function isContactInMap(mapObj, name, phone) {
    if (!mapObj || typeof mapObj !== 'object') return false;
    return Object.values(mapObj).some(
      (entry) => entry && contactMatchesTarget(entry.name || '', entry.phone || '', name, phone)
    );
  }

  function isClaimInMap(claim, mapObj) {
    if (!claim || !mapObj || typeof mapObj !== 'object') return false;
    if (
      isContactInMap(
        mapObj,
        claim.clientName || '',
        claim.normalizedPhone || claim.clientPhone || ''
      )
    ) {
      return true;
    }
    if (claim.whatsappAlias || claim.whatsappPhone || claim.normalizedWhatsappPhone) {
      if (
        isContactInMap(
          mapObj,
          claim.whatsappAlias || '',
          claim.normalizedWhatsappPhone || claim.whatsappPhone || ''
        )
      ) {
        return true;
      }
    }
    if (Array.isArray(claim.extraNormalizedPhones)) {
      for (const extraPhone of claim.extraNormalizedPhones) {
        if (extraPhone && isContactInMap(mapObj, '', extraPhone)) {
          return true;
        }
      }
    }
    return false;
  }

  function isManualCoveredByClaims(att, claims) {
    if (!att || !Array.isArray(claims)) return false;
    return claims.some((c) => {
      if (!c) return false;
      if (
        contactMatchesTarget(
          c.clientName || '',
          c.normalizedPhone || c.clientPhone || '',
          att.name || '',
          att.phone || ''
        )
      ) {
        return true;
      }
      if (c.whatsappAlias || c.whatsappPhone || c.normalizedWhatsappPhone) {
        if (
          contactMatchesTarget(
            c.whatsappAlias || '',
            c.normalizedWhatsappPhone || c.whatsappPhone || '',
            att.name || '',
            att.phone || ''
          )
        ) {
          return true;
        }
      }
      if (Array.isArray(c.extraNormalizedPhones)) {
        for (const extraPhone of c.extraNormalizedPhones) {
          if (extraPhone && contactMatchesTarget('', extraPhone, att.name || '', att.phone || '')) {
            return true;
          }
        }
      }
      return false;
    });
  }

  globalScope.SF_SHARED_MATCHING = {
    NAME_STOP_WORDS,
    RELATIONAL_ROLE_WORDS,
    normalizePhoneDigits,
    hasValidPhone,
    phonesMatch,
    buildContactKey,
    tokenizeName,
    namesMatch,
    contactMatchesTarget,
    isContactInMap,
    isClaimInMap,
    isManualCoveredByClaims,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
`;

  return {
    'shared/constants.js': constantsJs,
    'shared/utils.js': utilsJs,
    'shared/matching.js': matchingJs,
  };
}
