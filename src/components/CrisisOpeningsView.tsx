import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  COVERAGES_BY_TYPE,
  OCCURRENCE_TYPES,
  type BoletoStatus,
  type ClaimChecklistItem,
  type ClaimRecord,
  type ClientRecord,
  type CrisisOnlineUser,
  type CrisisOpeningPreset,
  type CrisisOpeningRow,
  type InsurerRule,
  type PolicyType,
  type PolicyTypeDefinition,
  type WorkflowAutomationConfig,
} from '../types/claims';
import { DILAMAR_INSURERS } from '../data/insurers';
import {
  buildDriveFolderPath,
  formatDateBR,
  generateProtocol,
  getAllPolicyTypeNames,
  getDefaultCoveragesForPolicyType,
} from '../utils/storage';
import {
  formatYmdBR,
  getTodayYmd,
  registerInsurerNotice,
  resolveClaimWorkflowSummaryStatus,
  syncInsurerClaimNumber,
} from '../utils/workflowEngine';
import { normalizeSearchText } from '../utils/flowIntakeEngine';
import {
  buildClientRecordFromInput,
  findClientByCpfCnpj,
  findClientMatchesByQuery,
  findExactClientByName,
  isValidRegisterableClientName,
  pickBestClientPolicy,
  type MergeClientOptions,
} from '../utils/clientRegistry';
import {
  CrisisRealtimeClient,
  getOrCreateSessionClientId,
  loadSavedOperatorName,
  saveOperatorName,
  type CrisisConnectionStatus,
  type CrisisServerEvent,
} from '../services/crisisRealtimeClient';
import { downloadPdfBytes } from '../utils/pdfFiller';
import {
  buildInternalClaimFormDataFromCrisisRow,
  buildInternalClaimFormFileName,
  generateInternalClaimFormPdfBytes,
} from '../utils/internalClaimFormPdf';

interface InsurerOption {
  name: string;
  shortCode?: string;
  normName: string;
  normCode: string;
}

type SpreadsheetFieldKey =
  | 'clientName'
  | 'insurer'
  | 'policyType'
  | 'occurrenceType'
  | 'occurrenceDate'
  | 'occurrenceTime'
  | 'boletoStatus'
  | 'notes'
  | 'insurerClaimNumber';

interface CrisisOpeningsViewProps {
  claims: ClaimRecord[];
  clients: ClientRecord[];
  rules: InsurerRule[];
  policyTypes: PolicyTypeDefinition[];
  workflowConfig: WorkflowAutomationConfig;
  workspaceUserEmail?: string | null;
  onCreateClaim: (claim: ClaimRecord) => void;
  onUpdateClaim: (claim: ClaimRecord) => void;
  onSyncRemoteClaim: (claim: ClaimRecord) => void;
  onUpsertClient?: (
    client: ClientRecord,
    options?: MergeClientOptions & { forceNew?: boolean }
  ) => ClientRecord;
  onSyncRemoteClient?: (client: ClientRecord) => void;
  onSelectClaim: (claim: ClaimRecord, tab?: 'overview' | 'workflow') => void;
  onOpenDashboard: () => void;
  onOpenAgenda: () => void;
  onNotify: (msg: string) => void;
}

function getDefaultDay10Ymd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-10`;
}

function buildDefaultPreset(): CrisisOpeningPreset {
  return {
    occurrenceType: 'Granizo',
    policyType: 'Residencial',
    occurrenceDate: getDefaultDay10Ymd(),
    occurrenceTime: '15:30',
    noticeDate: getTodayYmd(),
  };
}

function resolveCoveragePayload(
  policyType: PolicyType,
  occurrenceType: string,
  policyTypes: PolicyTypeDefinition[]
): { coverage: string; coverageSubEvents?: string[]; coverageDisplay?: string } {
  const normOcc = normalizeSearchText(occurrenceType);
  const normType = normalizeSearchText(policyType);

  if (normType === 'residencial') {
    if (normOcc.includes('granizo')) {
      return {
        coverage: 'Vendaval, Furacão, Ciclone, Tornado e Granizo',
        coverageSubEvents: ['Granizo'],
        coverageDisplay: 'Granizo',
      };
    }
    if (normOcc.includes('vendaval') || normOcc.includes('tempestade') || normOcc.includes('alag')) {
      return {
        coverage: 'Vendaval, Furacão, Ciclone, Tornado e Granizo',
        coverageSubEvents: ['Vendaval'],
        coverageDisplay: occurrenceType.trim() || 'Vendaval',
      };
    }
    if (normOcc.includes('eletric')) {
      return { coverage: 'Danos Elétricos', coverageDisplay: 'Danos Elétricos' };
    }
    if (normOcc.includes('incendio')) {
      return {
        coverage: 'Incêndio, Explosão e Queda de Raio',
        coverageDisplay: 'Incêndio, Explosão e Queda de Raio',
      };
    }
    if (normOcc.includes('tubul') || normOcc.includes('vazamento')) {
      return {
        coverage: 'Rompimento de Tubulação',
        coverageDisplay: 'Rompimento de Tubulação',
      };
    }
    if (normOcc.includes('roubo') || normOcc.includes('subtr')) {
      return { coverage: 'Subtração de Bens', coverageDisplay: 'Subtração de Bens' };
    }
    return {
      coverage: COVERAGES_BY_TYPE.Residencial[1],
      coverageDisplay: occurrenceType.trim() || COVERAGES_BY_TYPE.Residencial[1],
    };
  }

  if (normType === 'auto') {
    if (normOcc.includes('terceir')) {
      return { coverage: 'Terceiros (RCF-V)', coverageDisplay: 'Terceiros (RCF-V)' };
    }
    if (normOcc.includes('vidro')) {
      return {
        coverage: 'Vidros / Faróis / Retrovisores',
        coverageDisplay: 'Vidros / Faróis / Retrovisores',
      };
    }
    if (normOcc.includes('roubo') || normOcc.includes('furto')) {
      return { coverage: 'Roubo / Furto', coverageDisplay: 'Roubo / Furto' };
    }
    if (normOcc.includes('guincho') || normOcc.includes('assist')) {
      return {
        coverage: 'Assistência 24h / Guincho',
        coverageDisplay: 'Assistência 24h / Guincho',
      };
    }
    return {
      coverage: COVERAGES_BY_TYPE.Auto[0],
      coverageDisplay: occurrenceType.trim()
        ? `${COVERAGES_BY_TYPE.Auto[0]} — ${occurrenceType.trim()}`
        : COVERAGES_BY_TYPE.Auto[0],
    };
  }

  if (normType === 'empresarial') {
    if (normOcc.includes('eletric')) {
      return { coverage: 'Danos Elétricos', coverageDisplay: 'Danos Elétricos' };
    }
    if (normOcc.includes('incendio')) {
      return { coverage: 'Incêndio / Conteúdo', coverageDisplay: 'Incêndio / Conteúdo' };
    }
    return {
      coverage: COVERAGES_BY_TYPE.Empresarial[0],
      coverageDisplay: occurrenceType.trim() || COVERAGES_BY_TYPE.Empresarial[0],
    };
  }

  if (normType === 'vida') {
    return { coverage: COVERAGES_BY_TYPE.Vida[0] };
  }

  const defaults = getDefaultCoveragesForPolicyType(policyType, policyTypes);
  return {
    coverage: defaults[0] ?? 'Outra cobertura',
    coverageDisplay: occurrenceType.trim() || defaults[0] || 'Outra cobertura',
  };
}

function isRowFilled(row: CrisisOpeningRow): boolean {
  return Boolean(
    row.createdClaimId ||
      row.clientName.trim() ||
      row.insurer.trim() ||
      row.insurerClaimNumber.trim() ||
      row.notes.trim() ||
      row.boletoStatus === 'Pago'
  );
}

export function CrisisOpeningsView({
  claims,
  clients,
  rules,
  policyTypes,
  workflowConfig,
  workspaceUserEmail,
  onCreateClaim,
  onUpdateClaim,
  onSyncRemoteClaim,
  onUpsertClient,
  onSyncRemoteClient,
  onSelectClaim,
  onOpenDashboard,
  onOpenAgenda,
  onNotify,
}: CrisisOpeningsViewProps) {
  const sessionClientId = useMemo(() => getOrCreateSessionClientId(), []);
  const [operatorName, setOperatorName] = useState<string>(() =>
    loadSavedOperatorName(workspaceUserEmail)
  );
  const [connectionStatus, setConnectionStatus] = useState<CrisisConnectionStatus>('connecting');
  const [isHydrated, setIsHydrated] = useState(false);

  const [preset, setPreset] = useState<CrisisOpeningPreset>(() => buildDefaultPreset());
  const [rows, setRows] = useState<CrisisOpeningRow[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<CrisisOnlineUser[]>([]);
  const [lastLiveEvent, setLastLiveEvent] = useState<{
    text: string;
    color: string;
    time: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'created'>('all');
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [busyFormRowId, setBusyFormRowId] = useState<string | null>(null);
  const [batchFormBusy, setBatchFormBusy] = useState(false);

  // Brief cell highlight when a remote operator edits a cell
  const [remoteFlashes, setRemoteFlashes] = useState<Record<string, string>>({});

  // Autocomplete dropdown focus tracking
  const [activeClientDropdownRowId, setActiveClientDropdownRowId] = useState<string | null>(null);
  const [activeClientHighlightIdx, setActiveClientHighlightIdx] = useState<number>(0);
  const clientDropdownNavigatedRef = useRef(false);
  const pickedClientFromDropdownRef = useRef<string | null>(null);
  const [activeInsurerDropdownRowId, setActiveInsurerDropdownRowId] = useState<string | null>(null);

  // Refs for spreadsheet cell navigation & realtime sync
  const cellRefs = useRef<Record<string, HTMLElement | null>>({});
  const focusedCellRef = useRef<{ rowId: string; field: SpreadsheetFieldKey } | null>(null);
  const realtimeClientRef = useRef<CrisisRealtimeClient | null>(null);
  const debounceTimersRef = useRef<Record<string, number>>({});
  const flashTimersRef = useRef<Record<string, number>>({});
  const pendingFocusAfterAppendRef = useRef(false);

  const onSyncRemoteClaimRef = useRef(onSyncRemoteClaim);
  onSyncRemoteClaimRef.current = onSyncRemoteClaim;
  const onSyncRemoteClientRef = useRef(onSyncRemoteClient);
  onSyncRemoteClientRef.current = onSyncRemoteClient;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  const policyTypeOptions = useMemo(() => getAllPolicyTypeNames(policyTypes), [policyTypes]);
  const claimsById = useMemo(() => new Map(claims.map((c) => [c.id, c])), [claims]);

  const triggerCellFlash = useCallback((rowId: string, fields: string[], color: string) => {
    const keys =
      fields.length > 0
        ? fields.map((f) => `${rowId}:${f}`)
        : [`${rowId}:clientName`, `${rowId}:insurer`, `${rowId}:insurerClaimNumber`];

    setRemoteFlashes((prev) => {
      const next = { ...prev };
      for (const k of keys) next[k] = color;
      return next;
    });

    for (const k of keys) {
      if (flashTimersRef.current[k]) {
        window.clearTimeout(flashTimersRef.current[k]);
      }
      flashTimersRef.current[k] = window.setTimeout(() => {
        setRemoteFlashes((prev) => {
          if (!(k in prev)) return prev;
          const next = { ...prev };
          delete next[k];
          return next;
        });
        delete flashTimersRef.current[k];
      }, 1600);
    }
  }, []);

  const recordLiveActivity = useCallback((text: string, color: string) => {
    const time = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLastLiveEvent({ text, color, time });
  }, []);

  // Merge newly appended rows idempotently (never duplicates by ID)
  const appendUniqueRows = useCallback((prev: CrisisOpeningRow[], incoming?: CrisisOpeningRow[]) => {
    if (!incoming || incoming.length === 0) return prev;
    const existingIds = new Set(prev.map((r) => r.id));
    const uniqueNew = incoming.filter((r) => !existingIds.has(r.id));
    return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
  }, []);

  // Connect real-time multi-user WebSocket / SSE hub
  useEffect(() => {
    const handleEvent = (event: CrisisServerEvent) => {
      if (event.type === 'init') {
        setPreset(event.preset);
        setRows(event.rows);
        setOnlineUsers(event.users);
        if (Array.isArray(event.linkedClaims) && event.linkedClaims.length > 0) {
          for (const claim of event.linkedClaims) {
            onSyncRemoteClaimRef.current(claim);
          }
        }
        setIsHydrated(true);
        return;
      }

      if (event.type === 'presence:list') {
        setOnlineUsers(event.users);
        return;
      }

      if (event.type === 'preset:updated') {
        setPreset(event.preset);
        if (event.originClientId !== sessionClientId) {
          recordLiveActivity(`${event.actorName} atualizou o padrão da crise`, event.actorColor);
        }
        return;
      }

      if (event.type === 'row:updated') {
        const isRemote = event.originClientId !== sessionClientId;
        setRows((prev) => {
          const exists = prev.some((r) => r.id === event.row.id);
          let next = exists
            ? prev.map((r) => {
                if (r.id !== event.row.id) return r;
                // Keep currently focused text input untouched on our own echo to avoid cursor jumps
                if (!isRemote && focusedCellRef.current?.rowId === r.id) {
                  const activeField = focusedCellRef.current.field;
                  return {
                    ...event.row,
                    [activeField]: r[activeField],
                  };
                }
                return event.row;
              })
            : [...prev, event.row];
          next = appendUniqueRows(next, event.appendedRows);
          return next;
        });

        if (isRemote) {
          triggerCellFlash(event.row.id, event.changedFields || [], event.actorColor);
          const label = event.row.clientName.trim() || 'uma linha';
          recordLiveActivity(`${event.actorName} editou ${label}`, event.actorColor);
        }
        return;
      }

      if (event.type === 'rows:appended') {
        setRows((prev) => appendUniqueRows(prev, event.rows));
        if (
          event.originClientId === sessionClientId &&
          pendingFocusAfterAppendRef.current &&
          event.rows[0]
        ) {
          pendingFocusAfterAppendRef.current = false;
          const targetId = event.rows[0].id;
          window.setTimeout(() => {
            cellRefs.current[`${targetId}:clientName`]?.focus();
          }, 40);
        }
        if (event.originClientId !== sessionClientId) {
          recordLiveActivity(
            `${event.actorName} adicionou +${event.rows.length} linha(s)`,
            event.actorColor
          );
        }
        return;
      }

      if (event.type === 'row:deleted') {
        setRows((prev) => {
          const filtered = prev.filter((r) => r.id !== event.rowId);
          return appendUniqueRows(filtered, event.appendedRows);
        });
        if (event.originClientId !== sessionClientId) {
          recordLiveActivity(`${event.actorName} removeu uma linha`, event.actorColor);
        }
        return;
      }

      if (event.type === 'rows:replaced') {
        setRows(event.rows);
        if (event.originClientId !== sessionClientId) {
          recordLiveActivity(`${event.actorName} atualizou a planilha`, event.actorColor);
        }
        return;
      }

      if (event.type === 'row:claim_committed') {
        const isRemote = event.originClientId !== sessionClientId;
        setRows((prev) => {
          const exists = prev.some((r) => r.id === event.row.id);
          let next = exists
            ? prev.map((r) => (r.id === event.row.id ? event.row : r))
            : [...prev, event.row];
          next = appendUniqueRows(next, event.appendedRows);
          return next;
        });
        if (event.claim) {
          onSyncRemoteClaimRef.current(event.claim);
        }
        if (isRemote) {
          triggerCellFlash(
            event.row.id,
            ['clientName', 'insurer', 'boletoStatus', 'notes', 'insurerClaimNumber'],
            event.actorColor
          );
          recordLiveActivity(
            event.isNew
              ? `${event.actorName} criou o card ${event.row.createdProtocol || ''} (${event.row.clientName})`
              : `${event.actorName} atualizou o card ${event.row.createdProtocol || ''}`,
            event.actorColor
          );
          if (event.isNew) {
            onNotifyRef.current(
              `${event.actorName} criou o card ${event.row.createdProtocol || ''} (${event.row.clientName}) em tempo real.`
            );
          }
        }
        return;
      }

      if (event.type === 'claim:upserted' && event.originClientId !== sessionClientId) {
        onSyncRemoteClaimRef.current(event.claim);
        return;
      }

      if (event.type === 'client:upserted' && event.originClientId !== sessionClientId && event.client) {
        onSyncRemoteClientRef.current?.(event.client);
      }
    };

    const client = new CrisisRealtimeClient({
      clientId: sessionClientId,
      operatorName: loadSavedOperatorName(workspaceUserEmail),
      onEvent: handleEvent,
      onStatusChange: setConnectionStatus,
    });
    realtimeClientRef.current = client;
    client.connect();

    return () => {
      for (const timer of Object.values(debounceTimersRef.current)) {
        window.clearTimeout(timer);
      }
      for (const timer of Object.values(flashTimersRef.current)) {
        window.clearTimeout(timer);
      }
      client.disconnect();
      realtimeClientRef.current = null;
    };
  }, [sessionClientId, workspaceUserEmail, appendUniqueRows, triggerCellFlash, recordLiveActivity]);

  // Map remote operators currently focused on cells: `${rowId}:${field}` -> user
  const remoteActiveCellMap = useMemo(() => {
    const map = new Map<string, CrisisOnlineUser>();
    for (const u of onlineUsers) {
      if (u.clientId === sessionClientId || !u.activeCell) continue;
      map.set(`${u.activeCell.rowId}:${u.activeCell.field}`, u);
    }
    return map;
  }, [onlineUsers, sessionClientId]);

  // Unified catalog of registered insurers (Dilamar catalog + rules + client policies)
  const insurerOptions = useMemo<InsurerOption[]>(() => {
    const map = new Map<string, InsurerOption>();
    const addOption = (rawName: string, shortCode?: string) => {
      const name = rawName.trim();
      if (!name) return;
      const normName = normalizeSearchText(name);
      if (!normName || map.has(normName)) return;
      map.set(normName, {
        name,
        shortCode: shortCode?.trim(),
        normName,
        normCode: normalizeSearchText(shortCode || ''),
      });
    };

    for (const item of DILAMAR_INSURERS) addOption(item.name, item.shortCode);
    for (const r of rules) addOption(r.insurer);
    for (const c of clients) {
      for (const p of c.policies) addOption(p.insurer);
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [rules, clients]);

  const findInsurerMatches = (query: string): InsurerOption[] => {
    const q = normalizeSearchText(query);
    if (!q) return insurerOptions.slice(0, 8);
    const qCompact = q.replace(/\s+/g, '');

    const exact: InsurerOption[] = [];
    const codeMatch: InsurerOption[] = [];
    const startsWith: InsurerOption[] = [];
    const contains: InsurerOption[] = [];

    for (const opt of insurerOptions) {
      const compactName = opt.normName.replace(/\s+/g, '');
      if (opt.normName === q || compactName === qCompact) exact.push(opt);
      else if (opt.normCode && (opt.normCode === q || opt.normCode.startsWith(qCompact)))
        codeMatch.push(opt);
      else if (opt.normName.startsWith(q) || compactName.startsWith(qCompact))
        startsWith.push(opt);
      else if (opt.normName.includes(q) || compactName.includes(qCompact)) contains.push(opt);
    }

    return [...exact, ...codeMatch, ...startsWith, ...contains].slice(0, 8);
  };

  const resolveAutoCompleteInsurer = (typed: string): InsurerOption | null => {
    const q = normalizeSearchText(typed);
    const qCompact = q.replace(/\s+/g, '');
    if (!qCompact || qCompact.length < 2) return null;
    const matches = findInsurerMatches(typed);
    if (matches.length === 0) return null;
    const first = matches[0];
    const firstCompact = first.normName.replace(/\s+/g, '');
    if (first.normName === q || firstCompact === qCompact) return first;
    if (first.normCode && first.normCode === qCompact) return first;
    if (matches.length === 1) return first;
    if (qCompact.length >= 3 && (first.normName.startsWith(q) || firstCompact.startsWith(qCompact)))
      return first;
    return null;
  };

  const findClientMatches = (query: string): ClientRecord[] =>
    findClientMatchesByQuery(query, clients, 7);

  const summary = useMemo(() => {
    let filledCount = 0;
    let createdCount = 0;
    let openBoletoCount = 0;
    let paidBoletoCount = 0;

    for (const r of rows) {
      const hasData = isRowFilled(r);
      const isCreated = Boolean(r.createdClaimId && claimsById.has(r.createdClaimId));
      if (hasData) filledCount += 1;
      if (isCreated) createdCount += 1;
      if (hasData) {
        if (r.boletoStatus === 'Pago') paidBoletoCount += 1;
        else openBoletoCount += 1;
      }
    }

    return {
      totalRows: rows.length,
      filledCount,
      createdCount,
      openBoletoCount,
      paidBoletoCount,
    };
  }, [rows, claimsById]);

  const filteredRows = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    return rows.filter((row) => {
      const isCreated = Boolean(row.createdClaimId && claimsById.has(row.createdClaimId));
      if (statusFilter === 'created' && !isCreated) return false;
      if (statusFilter === 'pending' && isCreated) return false;
      if (!q) return true;
      return (
        normalizeSearchText(row.clientName).includes(q) ||
        normalizeSearchText(row.insurer).includes(q) ||
        normalizeSearchText(row.occurrenceType).includes(q) ||
        normalizeSearchText(row.notes).includes(q) ||
        normalizeSearchText(row.insurerClaimNumber).includes(q) ||
        normalizeSearchText(row.createdProtocol).includes(q)
      );
    });
  }, [rows, claimsById, searchQuery, statusFilter]);

  const filledFilteredRows = useMemo(
    () => filteredRows.filter((r) => Boolean(r.clientName.trim() || r.createdClaimId)),
    [filteredRows]
  );

  const emitCellFocus = (rowId: string | null, field: SpreadsheetFieldKey | null) => {
    focusedCellRef.current = rowId && field ? { rowId, field } : null;
    realtimeClientRef.current?.sendAction({
      type: 'cell:focus',
      rowId,
      field,
    });
  };

  const sendRowPatch = (
    rowId: string,
    patch: Partial<CrisisOpeningRow>,
    options?: { immediate?: boolean; debounceKey?: string }
  ) => {
    const key = options?.debounceKey ? `${rowId}:${options.debounceKey}` : rowId;
    if (debounceTimersRef.current[key]) {
      window.clearTimeout(debounceTimersRef.current[key]);
      delete debounceTimersRef.current[key];
    }

    if (options?.immediate) {
      realtimeClientRef.current?.sendAction({
        type: 'row:patch',
        rowId,
        patch,
      });
      return;
    }

    debounceTimersRef.current[key] = window.setTimeout(() => {
      delete debounceTimersRef.current[key];
      realtimeClientRef.current?.sendAction({
        type: 'row:patch',
        rowId,
        patch,
      });
    }, 150);
  };

  const updateRowFields = (
    rowId: string,
    patch: Partial<CrisisOpeningRow>,
    options?: { immediate?: boolean; debounceKey?: string }
  ) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, ...patch, updatedBy: operatorName } : r))
    );
    if (rowErrors[rowId]) {
      setRowErrors((prev) => {
        const next = { ...prev };
        delete next[rowId];
        return next;
      });
    }
    sendRowPatch(rowId, patch, options);
  };

  const handleUpdatePreset = (patch: Partial<CrisisOpeningPreset>) => {
    setPreset((prev) => ({ ...prev, ...patch }));
    realtimeClientRef.current?.sendAction({
      type: 'preset:update',
      patch,
    });
  };

  const handleOperatorNameChange = (nextName: string) => {
    setOperatorName(nextName);
    saveOperatorName(nextName);
    const key = '__operator_name__';
    if (debounceTimersRef.current[key]) {
      window.clearTimeout(debounceTimersRef.current[key]);
    }
    debounceTimersRef.current[key] = window.setTimeout(() => {
      realtimeClientRef.current?.updateOperatorName(nextName);
    }, 250);
  };

  const handleSelectClientForRow = (rowId: string, client: ClientRecord) => {
    const currentRow = rows.find((r) => r.id === rowId);
    if (!currentRow) return;

    const matchingPolicy = pickBestClientPolicy(client, {
      policyNumber: currentRow.policyNumber,
      insurer: currentRow.insurer,
      policyType: currentRow.policyType,
    });

    // IMPORTANT: Never overwrite boletoStatus to Pago when picking a client —
    // boleto ALWAYS remains Em aberto until explicitly toggled to Pago!
    const patch: Partial<CrisisOpeningRow> = {
      clientId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      clientEmail: client.email,
      clientDocumentId: client.documentId,
      insurer: currentRow.insurer.trim()
        ? currentRow.insurer
        : matchingPolicy?.insurer ?? currentRow.insurer,
      policyType: matchingPolicy?.type ?? currentRow.policyType,
      policyNumber: matchingPolicy?.policyNumber ?? currentRow.policyNumber,
    };

    updateRowFields(rowId, patch, { immediate: true });
    setActiveClientDropdownRowId(null);
    clientDropdownNavigatedRef.current = false;
  };

  const resolveOrCreateClientForRow = (rowId: string, rawInputName: string) => {
    const trimmed = rawInputName.trim();
    if (!trimmed) return;
    const currentRow = rows.find((r) => r.id === rowId);
    if (!currentRow) return;

    const alreadyLinked =
      currentRow.clientId &&
      clients.find(
        (c) =>
          c.id === currentRow.clientId &&
          normalizeSearchText(c.name) === normalizeSearchText(trimmed)
      );
    if (alreadyLinked) return;

    const existingMatch =
      findExactClientByName(trimmed, clients) ?? findClientByCpfCnpj(trimmed, clients);
    if (existingMatch) {
      handleSelectClientForRow(rowId, existingMatch);
      onNotifyRef.current(`Cliente "${existingMatch.name}" localizado e preenchido.`);
      return;
    }

    if (!isValidRegisterableClientName(trimmed) || !onUpsertClient) return;

    const created = onUpsertClient(
      buildClientRecordFromInput({
        name: trimmed,
        phone: currentRow.clientPhone,
        email: currentRow.clientEmail,
        documentId: currentRow.clientDocumentId,
        boletoStatus: currentRow.boletoStatus,
        policy: currentRow.insurer.trim()
          ? {
              insurer: currentRow.insurer.trim(),
              policyNumber: currentRow.policyNumber,
              type: currentRow.policyType,
            }
          : undefined,
      })
    );

    updateRowFields(
      rowId,
      {
        clientId: created.id,
        clientName: created.name,
      },
      { immediate: true }
    );
    realtimeClientRef.current?.sendAction({
      type: 'client:upsert',
      client: created,
    });
    onNotifyRef.current(`Cliente "${created.name}" cadastrado automaticamente.`);
  };

  const handleSelectInsurerForRow = (rowId: string, insurerName: string) => {
    const currentRow = rows.find((r) => r.id === rowId);
    const matchedClient = currentRow?.clientId
      ? clients.find((c) => c.id === currentRow.clientId)
      : undefined;
    const matchingPolicy = matchedClient?.policies.find(
      (p) => normalizeSearchText(p.insurer) === normalizeSearchText(insurerName)
    );

    updateRowFields(
      rowId,
      {
        insurer: insurerName,
        policyNumber: matchingPolicy?.policyNumber ?? currentRow?.policyNumber,
      },
      { immediate: true }
    );
    setActiveInsurerDropdownRowId(null);
  };

  const handleAddRows = (count: number, focusFirstNew = false) => {
    pendingFocusAfterAppendRef.current = focusFirstNew;
    realtimeClientRef.current?.sendAction({
      type: 'rows:append',
      count,
    });
  };

  const handleApplyPresetToOpenRows = () => {
    realtimeClientRef.current?.sendAction({ type: 'preset:apply_open' });
    onNotify('Padrão do evento aplicado em todas as linhas abertas (boleto mantido em aberto).');
  };

  const handleRemoveRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.id !== rowId));
    realtimeClientRef.current?.sendAction({ type: 'row:delete', rowId });
  };

  const handleClearCompletedRows = () => {
    realtimeClientRef.current?.sendAction({ type: 'rows:clear_completed' });
    onNotify('Linhas já convertidas foram limpas da planilha (os cards permanecem no Painel).');
  };

  const moveVerticalCell = (currentFilteredIndex: number, field: SpreadsheetFieldKey, delta: -1 | 1) => {
    const targetRow = filteredRows[currentFilteredIndex + delta];
    if (!targetRow) return;
    cellRefs.current[`${targetRow.id}:${field}`]?.focus();
  };

  const createOrSyncClaimFromRow = (
    rowSnapshot: CrisisOpeningRow,
    options?: {
      focusNextRow?: boolean;
      allowWithoutClaimNumber?: boolean;
      silentSync?: boolean;
    }
  ) => {
    const trimmedName = rowSnapshot.clientName.trim();
    const autoInsurer = resolveAutoCompleteInsurer(rowSnapshot.insurer);
    const resolvedInsurer = (autoInsurer?.name || rowSnapshot.insurer).trim();
    const cleanClaimNumber = rowSnapshot.insurerClaimNumber.trim();
    const cleanNotes = (rowSnapshot.notes ?? '').trim();

    if (!trimmedName) {
      if (!options?.silentSync) {
        setRowErrors((prev) => ({
          ...prev,
          [rowSnapshot.id]: 'Preencha o Nome do Cliente.',
        }));
        cellRefs.current[`${rowSnapshot.id}:clientName`]?.focus();
        onNotify('Informe o nome do cliente para criar o card.');
      }
      return;
    }

    if (!resolvedInsurer) {
      if (!options?.silentSync) {
        setRowErrors((prev) => ({
          ...prev,
          [rowSnapshot.id]: 'Informe a Seguradora.',
        }));
        cellRefs.current[`${rowSnapshot.id}:insurer`]?.focus();
        onNotify('Informe a seguradora para criar o card.');
      }
      return;
    }

    if (!cleanClaimNumber && !options?.allowWithoutClaimNumber) {
      return;
    }

    // Existing linked claim -> sync changes (including boletoStatus, notes, claimNumber)
    const existingClaim = rowSnapshot.createdClaimId
      ? claimsById.get(rowSnapshot.createdClaimId)
      : undefined;

    if (existingClaim) {
      let updated: ClaimRecord = {
        ...existingClaim,
        clientName: trimmedName,
        insurer: resolvedInsurer,
        policyType: rowSnapshot.policyType,
        occurrenceType: rowSnapshot.occurrenceType.trim() || existingClaim.occurrenceType,
        occurrenceDate: rowSnapshot.occurrenceDate || existingClaim.occurrenceDate,
        occurrenceTime: rowSnapshot.occurrenceTime || existingClaim.occurrenceTime,
        boletoStatus: rowSnapshot.boletoStatus,
        notes: cleanNotes || undefined,
      };
      if ((existingClaim.insurerClaimNumber ?? '') !== cleanClaimNumber) {
        updated = syncInsurerClaimNumber(updated, cleanClaimNumber);
      }

      onUpdateClaim(updated);
      realtimeClientRef.current?.sendAction({
        type: 'row:commit_claim',
        rowId: rowSnapshot.id,
        claim: updated,
        rowPatch: {
          clientName: trimmedName,
          insurer: resolvedInsurer,
          policyType: rowSnapshot.policyType,
          occurrenceType: rowSnapshot.occurrenceType,
          occurrenceDate: rowSnapshot.occurrenceDate,
          occurrenceTime: rowSnapshot.occurrenceTime,
          boletoStatus: rowSnapshot.boletoStatus,
          insurerClaimNumber: cleanClaimNumber,
          notes: rowSnapshot.notes ?? '',
        },
      });
      if (!options?.silentSync) {
        onNotify(`Card ${updated.protocol} atualizado em tempo real.`);
      }
      return;
    }

    // Create brand new ClaimRecord + activate workflow tracking immediately
    let matchedClient =
      (rowSnapshot.clientId && clients.find((c) => c.id === rowSnapshot.clientId)) ||
      findExactClientByName(trimmedName, clients) ||
      findClientByCpfCnpj(rowSnapshot.clientDocumentId, clients);

    if (!matchedClient && isValidRegisterableClientName(trimmedName) && onUpsertClient) {
      matchedClient = onUpsertClient(
        buildClientRecordFromInput({
          name: trimmedName,
          phone: rowSnapshot.clientPhone,
          email: rowSnapshot.clientEmail,
          documentId: rowSnapshot.clientDocumentId,
          boletoStatus: rowSnapshot.boletoStatus,
          policy: resolvedInsurer
            ? {
                insurer: resolvedInsurer,
                policyNumber: rowSnapshot.policyNumber,
                type: rowSnapshot.policyType,
              }
            : undefined,
        })
      );
      realtimeClientRef.current?.sendAction({
        type: 'client:upsert',
        client: matchedClient,
      });
    }

    const matchedPolicy =
      matchedClient?.policies.find(
        (p) =>
          normalizeSearchText(p.insurer) === normalizeSearchText(resolvedInsurer) &&
          normalizeSearchText(p.type) === normalizeSearchText(rowSnapshot.policyType)
      ) ||
      matchedClient?.policies.find(
        (p) => normalizeSearchText(p.insurer) === normalizeSearchText(resolvedInsurer)
      ) ||
      matchedClient?.policies[0];

    const matchedRule =
      rules.find(
        (r) =>
          normalizeSearchText(r.insurer) === normalizeSearchText(resolvedInsurer) &&
          normalizeSearchText(r.policyType) === normalizeSearchText(rowSnapshot.policyType)
      ) ||
      rules.find((r) => normalizeSearchText(r.insurer) === normalizeSearchText(resolvedInsurer));

    const occType = rowSnapshot.occurrenceType.trim() || preset.occurrenceType || 'Granizo';
    const occDate = rowSnapshot.occurrenceDate || preset.occurrenceDate || getTodayYmd();
    const occTime = rowSnapshot.occurrenceTime || preset.occurrenceTime || '';
    const coverageInfo = resolveCoveragePayload(rowSnapshot.policyType, occType, policyTypes);

    const checklistLabels =
      matchedRule?.checklist && matchedRule.checklist.length > 0
        ? matchedRule.checklist
        : [
            'Apólice / confirmação de dados do segurado',
            'Fotos ou vídeo dos danos causados pelo evento',
            'Orçamento / comprovantes de reparo',
          ];

    const checklist: ClaimChecklistItem[] = checklistLabels.map((label, idx) => ({
      id: `chk-${Date.now()}-${idx}`,
      label,
      received: false,
    }));

    const nowIso = new Date().toISOString();
    const protocol = generateProtocol();
    const claimId = `clm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const boletoDisplay = rowSnapshot.boletoStatus === 'Pago' ? 'Pago' : 'Em aberto';

    const descriptionParts = [
      `Abertura rápida em Momento de Crise (${occType})`,
      occDate ? `Data: ${formatDateBR(occDate)}` : '',
      occTime ? `Horário: ${occTime}` : '',
      `Boleto: ${boletoDisplay}`,
      cleanClaimNumber ? `Nº Sinistro: ${cleanClaimNumber}` : '',
      cleanNotes ? `Obs: ${cleanNotes}` : '',
    ].filter(Boolean);

    const baseClaim: ClaimRecord = {
      id: claimId,
      protocol,
      clientId: matchedClient?.id || `cli-crisis-${Date.now()}`,
      clientName: matchedClient?.name || trimmedName,
      clientDocumentId: matchedClient?.documentId || rowSnapshot.clientDocumentId,
      clientPhone: matchedClient?.phone || rowSnapshot.clientPhone || 'Não informado',
      clientEmail: matchedClient?.email || rowSnapshot.clientEmail,
      clientAddress: matchedClient?.address,
      riskAddress: matchedPolicy?.riskAddress ?? matchedClient?.address,
      bankAccount: matchedClient?.bankAccount,
      boletoStatus: rowSnapshot.boletoStatus,
      policyId: matchedPolicy?.id || `pol-crisis-${Date.now()}`,
      policyNumber: matchedPolicy?.policyNumber || rowSnapshot.policyNumber || 'A complementar',
      insurer: resolvedInsurer,
      policyType: rowSnapshot.policyType,
      policyVigenciaStart: matchedPolicy?.vigenciaStart || '',
      policyVigenciaEnd: matchedPolicy?.vigenciaEnd || '',
      vehiclePlate: matchedPolicy?.plate,
      vehicleModel: matchedPolicy?.vehicleModel,
      coverage: coverageInfo.coverage,
      coverageSubEvents: coverageInfo.coverageSubEvents,
      coverageDisplay: coverageInfo.coverageDisplay,
      contractedCoverages: matchedPolicy?.contractedCoverages,
      occurrenceType: occType,
      occurrenceDate: occDate,
      occurrenceTime: occTime || undefined,
      occurrenceCause: occType,
      occurrenceDescription: descriptionParts.join(' · '),
      insurerClaimNumber: cleanClaimNumber || undefined,
      preliminaryStatus: cleanClaimNumber ? 'Sinistro aberto na seguradora' : 'Em preenchimento',
      isPreliminary: !cleanClaimNumber,
      insuredLinkStatus: matchedClient ? 'confirmado' : 'pendente',
      stage: 'Comunicado a cia',
      slaDays: matchedRule?.slaDays ?? 5,
      emailSentAt: nowIso,
      emailRecipient: matchedRule?.insurerEmail,
      formName: matchedRule?.formName ?? `Aviso de Sinistro — ${resolvedInsurer}`,
      driveFolderPath: buildDriveFolderPath(
        matchedClient?.name || trimmedName,
        occDate,
        rowSnapshot.policyType,
        coverageInfo.coverageDisplay || occType
      ),
      checklist,
      history: [
        {
          id: `h-${Date.now()}-crisis`,
          timestamp: nowIso,
          action: 'Card criado pela planilha Aberturas · Momento de Crise',
          detail: descriptionParts.join(' · '),
          actor: operatorName || workflowConfig.defaultResponsible || 'Operador Corretora',
        },
      ],
      createdAt: nowIso,
      notes: cleanNotes || undefined,
    };

    const noticeDate = preset.noticeDate || getTodayYmd();
    const finalClaim = registerInsurerNotice(
      baseClaim,
      {
        noticeDate,
        insurerClaimNumber: cleanClaimNumber,
        responsible: operatorName || workflowConfig.defaultResponsible,
        policyTypes,
        externalEmailSent: true,
        externalEmailChannel: 'Planilha Momento de Crise (Online)',
      },
      workflowConfig
    );

    // Optimistically register claim locally + commit authoritatively on the server for all online users
    onCreateClaim(finalClaim);
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowSnapshot.id
          ? {
              ...r,
              clientId: matchedClient?.id ?? r.clientId,
              clientName: finalClaim.clientName,
              insurer: resolvedInsurer,
              createdClaimId: finalClaim.id,
              createdProtocol: finalClaim.protocol,
              createdAt: nowIso,
              updatedBy: operatorName,
            }
          : r
      )
    );

    realtimeClientRef.current?.sendAction({
      type: 'row:commit_claim',
      rowId: rowSnapshot.id,
      claim: finalClaim,
      rowPatch: {
        clientId: matchedClient?.id ?? rowSnapshot.clientId,
        clientName: finalClaim.clientName,
        clientPhone: matchedClient?.phone || rowSnapshot.clientPhone || '',
        clientEmail: matchedClient?.email || rowSnapshot.clientEmail || '',
        clientDocumentId: matchedClient?.documentId || rowSnapshot.clientDocumentId || '',
        insurer: resolvedInsurer,
        policyType: rowSnapshot.policyType,
        policyNumber: matchedPolicy?.policyNumber || rowSnapshot.policyNumber || '',
        occurrenceType: occType,
        occurrenceDate: occDate,
        occurrenceTime: occTime,
        boletoStatus: rowSnapshot.boletoStatus,
        insurerClaimNumber: cleanClaimNumber,
        notes: rowSnapshot.notes ?? '',
      },
    });

    onNotify(
      `Card ${finalClaim.protocol} criado para ${finalClaim.clientName} e acompanhamento ativado.`
    );

    if (options?.focusNextRow) {
      const currentIdx = rows.findIndex((r) => r.id === rowSnapshot.id);
      const nextOpen = rows.slice(currentIdx + 1).find((r) => !r.createdClaimId);
      if (nextOpen) {
        window.setTimeout(() => {
          cellRefs.current[`${nextOpen.id}:clientName`]?.focus();
        }, 60);
      }
    }
  };

  const handleToggleBoletoPaid = (row: CrisisOpeningRow) => {
    const nextStatus: BoletoStatus = row.boletoStatus === 'Pago' ? 'Pendente' : 'Pago';
    const nextRow: CrisisOpeningRow = { ...row, boletoStatus: nextStatus };
    updateRowFields(row.id, { boletoStatus: nextStatus }, { immediate: true });

    // If card already exists, immediately sync the updated boleto status onto the card too
    if (row.createdClaimId && claimsById.has(row.createdClaimId)) {
      createOrSyncClaimFromRow(nextRow, { allowWithoutClaimNumber: true, silentSync: true });
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Linha',
      'Protocolo',
      'Status Planilha',
      'Nome do Cliente',
      'Seguradora',
      'Ramo',
      'Tipo de Sinistro',
      'Data Ocorrencia',
      'Horario',
      'Boleto',
      'Observacao',
      'Numero do Sinistro',
      'Ultima Edicao Por',
    ];
    const escapeCsv = (v: string) => `"${(v ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
      headers.map(escapeCsv).join(';'),
      ...rows
        .map((r, i) => ({ r, lineNo: i + 1 }))
        .filter(({ r }) => isRowFilled(r))
        .map(({ r, lineNo }) =>
          [
            String(lineNo),
            r.createdProtocol || '—',
            r.createdClaimId ? 'Card + Acompanhamento Ativo' : 'Em preenchimento',
            r.clientName,
            r.insurer,
            r.policyType,
            r.occurrenceType,
            formatDateBR(r.occurrenceDate),
            r.occurrenceTime,
            r.boletoStatus === 'Pago' ? 'Pago' : 'Em aberto',
            r.notes || '',
            r.insurerClaimNumber,
            r.updatedBy || '',
          ]
            .map(escapeCsv)
            .join(';')
        ),
    ];

    const blob = new Blob([`\uFEFF${csvLines.join('\n')}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `planilha-crise-online-${getTodayYmd()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Planilha exportada em CSV.');
  };

  const handleGenerateRowInternalForm = async (row: CrisisOpeningRow) => {
    const linkedClaim = row.createdClaimId ? claimsById.get(row.createdClaimId) : undefined;
    if (!row.clientName.trim() && !linkedClaim?.clientName) {
      setRowErrors((prev) => ({
        ...prev,
        [row.id]: 'Preencha o Nome do Cliente.',
      }));
      cellRefs.current[`${row.id}:clientName`]?.focus();
      onNotify('Preencha o nome do cliente para gerar o formulário interno.');
      return;
    }

    setBusyFormRowId(row.id);
    try {
      const formData = buildInternalClaimFormDataFromCrisisRow({
        row,
        linkedClaim,
        clients,
        preset,
        operatorName,
        defaultResponsible: workflowConfig.defaultResponsible,
      });
      const bytes = await generateInternalClaimFormPdfBytes([formData]);
      const fileName = buildInternalClaimFormFileName({
        clientName: formData.clientName,
        protocol: linkedClaim?.protocol || row.createdProtocol,
      });
      downloadPdfBytes(bytes, fileName);
      onNotify(`Formulário interno gerado para ${formData.clientName}.`);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Erro ao gerar formulário interno de acompanhamento.'
      );
    } finally {
      setBusyFormRowId(null);
    }
  };

  const handleGenerateBatchInternalForms = async () => {
    if (filledFilteredRows.length === 0) {
      onNotify('Nenhuma linha com cliente preenchido para gerar formulários em lote.');
      return;
    }
    setBatchFormBusy(true);
    try {
      const items = filledFilteredRows.map((row) =>
        buildInternalClaimFormDataFromCrisisRow({
          row,
          linkedClaim: row.createdClaimId ? claimsById.get(row.createdClaimId) : undefined,
          clients,
          preset,
          operatorName,
          defaultResponsible: workflowConfig.defaultResponsible,
        })
      );
      const bytes = await generateInternalClaimFormPdfBytes(items);
      const fileName = buildInternalClaimFormFileName({ isBatch: true });
      downloadPdfBytes(bytes, fileName);
      onNotify(
        `${items.length} formulário(s) interno(s) reunido(s) em PDF único para acompanhamento.`
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Erro ao gerar lote de formulários internos.'
      );
    } finally {
      setBatchFormBusy(false);
    }
  };

  const isOnline = connectionStatus === 'online_ws' || connectionStatus === 'online_sse';

  return (
    <div className="space-y-4">
      {/* Online Multi-User Presence & Identity Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg px-4 py-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold shrink-0">
            {isOnline ? (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                <Wifi className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="text-emerald-800 whitespace-nowrap">Online em tempo real</span>
              </>
            ) : (
              <>
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span className="text-amber-800 whitespace-nowrap">Reconectando...</span>
              </>
            )}
          </div>

          <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
            |
          </span>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 min-w-0">
            <Users className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="font-medium text-slate-900 tabular-nums whitespace-nowrap">
              {onlineUsers.length || 1} online:
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {onlineUsers.map((user) => {
                const isSelf = user.clientId === sessionClientId;
                return (
                  <span
                    key={user.clientId}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-700 whitespace-nowrap"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: user.color }}
                      aria-hidden="true"
                    />
                    <span className={isSelf ? 'font-semibold text-slate-900' : ''}>
                      {user.name}
                      {isSelf ? ' (você)' : ''}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>

          {lastLiveEvent && (
            <>
              <span className="text-slate-300 hidden xl:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-500 truncate max-w-xs hidden xl:inline">
                <strong style={{ color: lastLiveEvent.color }}>{lastLiveEvent.time}</strong>{' '}
                {lastLiveEvent.text}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label
            htmlFor="crisis-operator-name"
            className="text-xs font-medium text-slate-600 whitespace-nowrap"
          >
            Seu nome:
          </label>
          <input
            id="crisis-operator-name"
            type="text"
            value={operatorName}
            onChange={(e) => handleOperatorNameChange(e.target.value)}
            placeholder="Ex: Ana, Carlos..."
            className="w-36 px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>
      </div>

      {/* Compact Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Lançamentos preenchidos</p>
          <p className="mt-0.5 text-xl font-display font-bold text-slate-900 tabular-nums">
            {summary.filledCount}{' '}
            <span className="text-xs font-normal text-slate-400">
              / {summary.totalRows} linhas (ilimitado)
            </span>
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Cards criados &amp; acompanhamento</p>
          <p className="mt-0.5 text-xl font-display font-bold text-emerald-700 tabular-nums">
            {summary.createdCount}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Boletos em aberto</p>
          <p
            className={`mt-0.5 text-xl font-display font-bold tabular-nums ${
              summary.openBoletoCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {summary.openBoletoCount}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-xs font-medium text-slate-500">Boletos marcados como pagos</p>
          <p className="mt-0.5 text-xl font-display font-bold text-emerald-700 tabular-nums">
            {summary.paidBoletoCount}
          </p>
        </div>
      </div>

      {/* Pre-established Crisis Event Defaults Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Padrão pré-estabelecido da crise (sincronizado entre todos online)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Novas linhas herdam tipo, ramo, data e horário abaixo; o{' '}
              <strong className="text-slate-700">Boleto</strong> inicia sempre{' '}
              <strong className="text-amber-800">Em aberto</strong> para habilitar como{' '}
              <strong className="text-emerald-800">Pago</strong>. Ao concluir o{' '}
              <strong className="text-slate-700">Nº do sinistro</strong>, o card é criado e o
              acompanhamento ativado automaticamente.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleApplyPresetToOpenRows}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Aplicar às linhas abertas</span>
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <span>Painel</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenAgenda}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Agenda</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label
              htmlFor="crisis-preset-type"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Tipo de sinistro padrão
            </label>
            <input
              id="crisis-preset-type"
              list="crisis-occurrence-types"
              value={preset.occurrenceType}
              onChange={(e) => handleUpdatePreset({ occurrenceType: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              placeholder="Ex: Granizo"
            />
          </div>

          <div>
            <label
              htmlFor="crisis-preset-policy-type"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Ramo padrão
            </label>
            <select
              id="crisis-preset-policy-type"
              value={preset.policyType}
              onChange={(e) => handleUpdatePreset({ policyType: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            >
              {policyTypeOptions.map((pt) => (
                <option key={pt} value={pt}>
                  {pt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="crisis-preset-date"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Data padrão (ex: dia 10)
            </label>
            <input
              id="crisis-preset-date"
              type="date"
              value={preset.occurrenceDate}
              onChange={(e) => handleUpdatePreset({ occurrenceDate: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="crisis-preset-time"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Horário padrão
            </label>
            <input
              id="crisis-preset-time"
              type="time"
              value={preset.occurrenceTime}
              onChange={(e) => handleUpdatePreset({ occurrenceTime: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="crisis-preset-notice-date"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Início acompanhamento
            </label>
            <input
              id="crisis-preset-notice-date"
              type="date"
              value={preset.noticeDate}
              onChange={(e) => handleUpdatePreset({ noticeDate: e.target.value })}
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>
        </div>
      </section>

      {/* Spreadsheet Container (Toolbar + Excel-Style Grid + Unlimited Rows Footer) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {/* Sheet Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 px-3 py-2.5 border-b border-slate-200 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar cliente, seguradora, obs ou nº..."
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-md">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  statusFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todas ({rows.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('pending')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  statusFilter === 'pending'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Em aberto
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('created')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  statusFilter === 'created'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cards criados ({summary.createdCount})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {summary.createdCount > 0 && (
              <button
                type="button"
                onClick={handleClearCompletedRows}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                Limpar criados
              </button>
            )}
            <button
              type="button"
              disabled={batchFormBusy || filledFilteredRows.length === 0}
              onClick={() => void handleGenerateBatchInternalForms()}
              title="Gerar um PDF único com o formulário interno preenchido para todas as linhas com cliente visíveis no filtro"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap disabled:opacity-50 tabular-nums"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {batchFormBusy
                  ? 'Gerando lote...'
                  : `Formulários (${filledFilteredRows.length})`}
              </span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddRows(10, false)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              +10 linhas
            </button>
            <button
              type="button"
              onClick={() => handleAddRows(50, false)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              +50 linhas
            </button>
            <button
              type="button"
              onClick={() => handleAddRows(1, true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova linha</span>
            </button>
          </div>
        </div>

        {/* True Spreadsheet Grid Viewport */}
        <div className="overflow-auto max-h-[calc(100vh-330px)] min-h-[420px] scrollbar-thin">
          {!isHydrated ? (
            <div className="p-6 space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="h-9 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : (
            <table className="w-full text-left border-collapse table-fixed min-w-[1520px]">
              <thead className="sticky top-0 z-20 bg-slate-100 text-[11px] font-semibold text-slate-700 shadow-[0_1px_0_0_#cbd5e1]">
                <tr>
                  <th className="w-10 py-2 px-1.5 text-center border-r border-slate-200 sticky left-0 z-30 bg-slate-100">
                    #
                  </th>
                  <th className="w-[215px] py-2 px-2.5 border-r border-slate-200">
                    Nome do cliente
                  </th>
                  <th className="w-[185px] py-2 px-2.5 border-r border-slate-200">
                    Seguradora
                  </th>
                  <th className="w-[115px] py-2 px-2 border-r border-slate-200">Ramo</th>
                  <th className="w-[130px] py-2 px-2.5 border-r border-slate-200">
                    Tipo de sinistro
                  </th>
                  <th className="w-[122px] py-2 px-2 border-r border-slate-200">Data</th>
                  <th className="w-[82px] py-2 px-2 border-r border-slate-200">Horário</th>
                  <th className="w-[122px] py-2 px-2 border-r border-slate-200">
                    Boleto (Em aberto)
                  </th>
                  <th className="w-[210px] py-2 px-2.5 border-r border-slate-200">Observação</th>
                  <th className="w-[165px] py-2 px-2.5 border-r border-slate-200">
                    Nº do sinistro (final)
                  </th>
                  <th className="w-[255px] py-2 px-2.5 text-right">Card &amp; acompanhamento</th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-12 px-6 text-center text-slate-500">
                      <p className="text-sm font-medium text-slate-700">
                        Nenhuma linha encontrada com o filtro atual.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setStatusFilter('all');
                        }}
                        className="mt-3 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
                      >
                        Mostrar todas as linhas
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, filteredIdx) => {
                    const realRowIndex = rows.findIndex((r) => r.id === row.id);
                    const rowNumber = realRowIndex >= 0 ? realRowIndex + 1 : filteredIdx + 1;
                    const linkedClaim = row.createdClaimId
                      ? claimsById.get(row.createdClaimId)
                      : undefined;
                    const isCreated = Boolean(linkedClaim);
                    const isPaid = row.boletoStatus === 'Pago';
                    const rowError = rowErrors[row.id];

                    const clientMatches =
                      activeClientDropdownRowId === row.id ? findClientMatches(row.clientName) : [];
                    const insurerMatches =
                      activeInsurerDropdownRowId === row.id ? findInsurerMatches(row.insurer) : [];
                    const exactMatchedInsurer = insurerOptions.find(
                      (opt) => opt.normName === normalizeSearchText(row.insurer)
                    );
                    const previewAutoComplete =
                      !exactMatchedInsurer && row.insurer.trim().length >= 2
                        ? findInsurerMatches(row.insurer)[0]
                        : null;

                    const wfStatus = linkedClaim
                      ? resolveClaimWorkflowSummaryStatus(linkedClaim, workflowConfig)
                      : null;
                    const nextOpenStep = linkedClaim?.workflow?.steps.find(
                      (s) => !s.completedAt && !s.canceledAt && s.dueDate
                    );

                    const cellPresence = (field: SpreadsheetFieldKey) => {
                      const remoteUser = remoteActiveCellMap.get(`${row.id}:${field}`);
                      const flashColor = remoteFlashes[`${row.id}:${field}`];
                      return { remoteUser, flashColor };
                    };

                    const renderCellOverlay = (field: SpreadsheetFieldKey) => {
                      const { remoteUser } = cellPresence(field);
                      if (!remoteUser) return null;
                      return (
                        <span
                          className="pointer-events-none absolute -top-2 right-1 z-20 px-1.5 py-0.5 text-[9px] font-semibold text-white rounded-sm leading-none shadow-sm"
                          style={{ backgroundColor: remoteUser.color }}
                        >
                          {remoteUser.name}
                        </span>
                      );
                    };

                    const getCellStyle = (field: SpreadsheetFieldKey) => {
                      const { remoteUser, flashColor } = cellPresence(field);
                      const style: React.CSSProperties = {};
                      if (remoteUser) {
                        style.boxShadow = `inset 0 0 0 2px ${remoteUser.color}`;
                      }
                      if (flashColor) {
                        style.backgroundColor = `${flashColor}1F`;
                      }
                      return style;
                    };

                    return (
                      <tr
                        key={row.id}
                        className={`border-b border-slate-200 transition-colors ${
                          isCreated
                            ? 'bg-emerald-50/40 hover:bg-emerald-50/65'
                            : rowNumber % 2 === 0
                            ? 'bg-slate-50/35 hover:bg-blue-50/20'
                            : 'bg-white hover:bg-blue-50/20'
                        }`}
                      >
                        {/* # Sticky Row Header */}
                        <td
                          className={`sticky left-0 z-10 border-r border-slate-200 text-center font-mono text-[11px] tabular-nums select-none ${
                            isCreated
                              ? 'bg-emerald-50 text-emerald-800 font-semibold'
                              : 'bg-slate-50 text-slate-500'
                          }`}
                          title={row.updatedBy ? `Última edição: ${row.updatedBy}` : undefined}
                        >
                          {rowNumber}
                        </td>

                        {/* Nome do cliente */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('clientName')}
                        >
                          {renderCellOverlay('clientName')}
                          <div className="relative flex items-center">
                            <input
                              ref={(el) => {
                                cellRefs.current[`${row.id}:clientName`] = el;
                              }}
                              type="text"
                              value={row.clientName}
                              onFocus={() => {
                                emitCellFocus(row.id, 'clientName');
                                setActiveClientDropdownRowId(row.id);
                                setActiveClientHighlightIdx(0);
                                clientDropdownNavigatedRef.current = false;
                              }}
                              onBlur={(e) => {
                                emitCellFocus(null, null);
                                const rawVal = e.currentTarget.value;
                                window.setTimeout(() => {
                                  setActiveClientDropdownRowId((curr) =>
                                    curr === row.id ? null : curr
                                  );
                                  if (pickedClientFromDropdownRef.current === row.id) {
                                    pickedClientFromDropdownRef.current = null;
                                    return;
                                  }
                                  resolveOrCreateClientForRow(row.id, rawVal);
                                }, 140);
                              }}
                              onChange={(e) => {
                                updateRowFields(
                                  row.id,
                                  {
                                    clientName: e.target.value,
                                    ...(row.clientId ? { clientId: undefined } : {}),
                                  },
                                  { debounceKey: 'clientName' }
                                );
                                setActiveClientDropdownRowId(row.id);
                                setActiveClientHighlightIdx(0);
                                clientDropdownNavigatedRef.current = false;
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setActiveClientDropdownRowId(null);
                                  clientDropdownNavigatedRef.current = false;
                                } else if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const rawVal = e.currentTarget.value;
                                  const exactMatch =
                                    findExactClientByName(rawVal, clients) ??
                                    findClientByCpfCnpj(rawVal, clients);
                                  if (
                                    activeClientDropdownRowId === row.id &&
                                    clientMatches.length > 0 &&
                                    (clientDropdownNavigatedRef.current || exactMatch)
                                  ) {
                                    const picked =
                                      exactMatch ??
                                      clientMatches[
                                        Math.min(activeClientHighlightIdx, clientMatches.length - 1)
                                      ];
                                    if (picked) {
                                      pickedClientFromDropdownRef.current = row.id;
                                      handleSelectClientForRow(row.id, picked);
                                    }
                                  } else {
                                    pickedClientFromDropdownRef.current = row.id;
                                    resolveOrCreateClientForRow(row.id, rawVal);
                                    setActiveClientDropdownRowId(null);
                                  }
                                  cellRefs.current[`${row.id}:insurer`]?.focus();
                                } else if (e.key === 'ArrowDown') {
                                  if (
                                    activeClientDropdownRowId === row.id &&
                                    clientMatches.length > 0
                                  ) {
                                    e.preventDefault();
                                    clientDropdownNavigatedRef.current = true;
                                    setActiveClientHighlightIdx((i) =>
                                      (i + 1) % clientMatches.length
                                    );
                                  } else {
                                    e.preventDefault();
                                    moveVerticalCell(filteredIdx, 'clientName', 1);
                                  }
                                } else if (e.key === 'ArrowUp') {
                                  if (
                                    activeClientDropdownRowId === row.id &&
                                    clientMatches.length > 0 &&
                                    clientDropdownNavigatedRef.current
                                  ) {
                                    e.preventDefault();
                                    setActiveClientHighlightIdx((i) =>
                                      (i - 1 + clientMatches.length) % clientMatches.length
                                    );
                                  } else if (!activeClientDropdownRowId || clientMatches.length === 0) {
                                    e.preventDefault();
                                    moveVerticalCell(filteredIdx, 'clientName', -1);
                                  }
                                }
                              }}
                              placeholder="Nome do segurado..."
                              className={`w-full h-9 pl-2.5 pr-6 text-xs bg-transparent border-0 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30 ${
                                rowError && !row.clientName.trim() ? 'bg-red-50/70' : ''
                              }`}
                            />
                            {row.clientId && clients.some((c) => c.id === row.clientId) && (
                              <Check
                                className="w-3.5 h-3.5 text-emerald-700 absolute right-1.5 pointer-events-none"
                                aria-label="Cliente vinculado no cadastro"
                              />
                            )}
                          </div>
                          {activeClientDropdownRowId === row.id &&
                            row.clientName.trim().length > 0 &&
                            clientMatches.length > 0 && (
                              <div className="absolute left-0 right-0 top-9 z-40 bg-white border border-slate-300 rounded-b-md shadow-xl max-h-48 overflow-y-auto divide-y divide-slate-100">
                                {clientMatches.map((cli, idx) => (
                                  <button
                                    key={cli.id}
                                    type="button"
                                    onMouseDown={(e) => {
                                      e.preventDefault();
                                      pickedClientFromDropdownRef.current = row.id;
                                      handleSelectClientForRow(row.id, cli);
                                    }}
                                    className={`w-full text-left px-2.5 py-1.5 transition-colors ${
                                      clientDropdownNavigatedRef.current &&
                                      idx === activeClientHighlightIdx
                                        ? 'bg-blue-50'
                                        : 'hover:bg-blue-50'
                                    }`}
                                  >
                                    <div className="font-medium text-slate-900 truncate">
                                      {cli.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">
                                      {cli.documentId ? `${cli.documentId} · ` : ''}
                                      {cli.policies[0]?.insurer || 'Sem apólice'}
                                      {cli.phone ? ` · ${cli.phone}` : ''}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                        </td>

                        {/* Seguradora (Auto-complete) */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('insurer')}
                        >
                          {renderCellOverlay('insurer')}
                          <div className="relative flex items-center">
                            <input
                              ref={(el) => {
                                cellRefs.current[`${row.id}:insurer`] = el;
                              }}
                              type="text"
                              value={row.insurer}
                              onFocus={() => {
                                emitCellFocus(row.id, 'insurer');
                                setActiveInsurerDropdownRowId(row.id);
                              }}
                              onChange={(e) => {
                                updateRowFields(
                                  row.id,
                                  { insurer: e.target.value },
                                  { debounceKey: 'insurer' }
                                );
                                setActiveInsurerDropdownRowId(row.id);
                              }}
                              onKeyDown={(e) => {
                                if (
                                  (e.key === 'Tab' || e.key === 'Enter') &&
                                  previewAutoComplete &&
                                  !exactMatchedInsurer
                                ) {
                                  if (e.key === 'Enter') e.preventDefault();
                                  handleSelectInsurerForRow(row.id, previewAutoComplete.name);
                                  return;
                                }
                                if (e.key === 'Escape') {
                                  setActiveInsurerDropdownRowId(null);
                                } else if (e.key === 'ArrowDown' && !activeInsurerDropdownRowId) {
                                  e.preventDefault();
                                  moveVerticalCell(filteredIdx, 'insurer', 1);
                                } else if (e.key === 'ArrowUp' && !activeInsurerDropdownRowId) {
                                  e.preventDefault();
                                  moveVerticalCell(filteredIdx, 'insurer', -1);
                                }
                              }}
                              onBlur={() => {
                                emitCellFocus(null, null);
                                const resolved = resolveAutoCompleteInsurer(row.insurer);
                                if (resolved && resolved.name !== row.insurer) {
                                  handleSelectInsurerForRow(row.id, resolved.name);
                                }
                                window.setTimeout(() => {
                                  setActiveInsurerDropdownRowId((curr) =>
                                    curr === row.id ? null : curr
                                  );
                                }, 130);
                              }}
                              placeholder="Seguradora..."
                              className={`w-full h-9 pl-2.5 pr-6 text-xs bg-transparent border-0 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30 ${
                                rowError && !row.insurer.trim() ? 'bg-red-50/70' : ''
                              }`}
                            />
                            {exactMatchedInsurer && (
                              <Check
                                className="w-3.5 h-3.5 text-emerald-700 absolute right-1.5 pointer-events-none"
                                aria-label="Seguradora cadastrada"
                              />
                            )}
                          </div>
                          {activeInsurerDropdownRowId === row.id && insurerMatches.length > 0 && (
                            <div className="absolute left-0 right-0 top-9 z-40 bg-white border border-slate-300 rounded-b-md shadow-xl max-h-52 overflow-y-auto divide-y divide-slate-100">
                              {insurerMatches.map((opt) => (
                                <button
                                  key={opt.name}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    handleSelectInsurerForRow(row.id, opt.name);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 hover:bg-blue-50 flex items-center justify-between gap-2 transition-colors"
                                >
                                  <span className="font-medium text-slate-900 truncate">
                                    {opt.name}
                                  </span>
                                  {opt.shortCode && (
                                    <span className="font-mono text-[10px] text-slate-500 shrink-0">
                                      {opt.shortCode}
                                    </span>
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>

                        {/* Ramo */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('policyType')}
                        >
                          {renderCellOverlay('policyType')}
                          <select
                            aria-label={`Ramo linha ${rowNumber}`}
                            value={row.policyType}
                            onFocus={() => emitCellFocus(row.id, 'policyType')}
                            onBlur={() => emitCellFocus(null, null)}
                            onChange={(e) =>
                              updateRowFields(
                                row.id,
                                { policyType: e.target.value },
                                { immediate: true }
                              )
                            }
                            className="w-full h-9 px-2 text-xs bg-transparent border-0 text-slate-800 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30"
                          >
                            {policyTypeOptions.map((pt) => (
                              <option key={pt} value={pt}>
                                {pt}
                              </option>
                            ))}
                          </select>
                        </td>

                        {/* Tipo de sinistro */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('occurrenceType')}
                        >
                          {renderCellOverlay('occurrenceType')}
                          <input
                            ref={(el) => {
                              cellRefs.current[`${row.id}:occurrenceType`] = el;
                            }}
                            list="crisis-occurrence-types"
                            value={row.occurrenceType}
                            onFocus={() => emitCellFocus(row.id, 'occurrenceType')}
                            onBlur={() => emitCellFocus(null, null)}
                            onChange={(e) =>
                              updateRowFields(
                                row.id,
                                { occurrenceType: e.target.value },
                                { debounceKey: 'occurrenceType' }
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                moveVerticalCell(filteredIdx, 'occurrenceType', 1);
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                moveVerticalCell(filteredIdx, 'occurrenceType', -1);
                              }
                            }}
                            placeholder="Granizo"
                            className="w-full h-9 px-2.5 text-xs bg-transparent border-0 text-slate-900 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30"
                          />
                        </td>

                        {/* Data */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('occurrenceDate')}
                        >
                          {renderCellOverlay('occurrenceDate')}
                          <input
                            type="date"
                            aria-label={`Data linha ${rowNumber}`}
                            value={row.occurrenceDate}
                            onFocus={() => emitCellFocus(row.id, 'occurrenceDate')}
                            onBlur={() => emitCellFocus(null, null)}
                            onChange={(e) =>
                              updateRowFields(
                                row.id,
                                { occurrenceDate: e.target.value },
                                { immediate: true }
                              )
                            }
                            className="w-full h-9 px-2 text-xs font-mono tabular-nums bg-transparent border-0 text-slate-900 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30"
                          />
                        </td>

                        {/* Horário */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('occurrenceTime')}
                        >
                          {renderCellOverlay('occurrenceTime')}
                          <input
                            type="time"
                            aria-label={`Horário linha ${rowNumber}`}
                            value={row.occurrenceTime}
                            onFocus={() => emitCellFocus(row.id, 'occurrenceTime')}
                            onBlur={() => emitCellFocus(null, null)}
                            onChange={(e) =>
                              updateRowFields(
                                row.id,
                                { occurrenceTime: e.target.value },
                                { immediate: true }
                              )
                            }
                            className="w-full h-9 px-2 text-xs font-mono tabular-nums bg-transparent border-0 text-slate-900 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30"
                          />
                        </td>

                        {/* Boleto — Sempre Em aberto para habilitar como Pago */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('boletoStatus')}
                        >
                          {renderCellOverlay('boletoStatus')}
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isPaid}
                            aria-label={`Boleto linha ${rowNumber}: ${isPaid ? 'Pago' : 'Em aberto'}`}
                            onFocus={() => emitCellFocus(row.id, 'boletoStatus')}
                            onBlur={() => emitCellFocus(null, null)}
                            onClick={() => handleToggleBoletoPaid(row)}
                            className={`w-full h-9 px-2.5 flex items-center gap-2 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 whitespace-nowrap ${
                              isPaid
                                ? 'bg-emerald-50/90 text-emerald-800 hover:bg-emerald-100/80'
                                : 'text-amber-800 hover:bg-amber-50/70'
                            }`}
                          >
                            <span
                              className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                                isPaid
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-amber-400 text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3" />
                            </span>
                            <span>{isPaid ? 'Pago' : 'Em aberto'}</span>
                          </button>
                        </td>

                        {/* Observação */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('notes')}
                        >
                          {renderCellOverlay('notes')}
                          <input
                            ref={(el) => {
                              cellRefs.current[`${row.id}:notes`] = el;
                            }}
                            type="text"
                            value={row.notes ?? ''}
                            onFocus={() => emitCellFocus(row.id, 'notes')}
                            onBlur={() => {
                              emitCellFocus(null, null);
                              if (isCreated) {
                                createOrSyncClaimFromRow(row, {
                                  allowWithoutClaimNumber: true,
                                  silentSync: true,
                                });
                              }
                            }}
                            onChange={(e) =>
                              updateRowFields(
                                row.id,
                                { notes: e.target.value },
                                { debounceKey: 'notes' }
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                moveVerticalCell(filteredIdx, 'notes', 1);
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                moveVerticalCell(filteredIdx, 'notes', -1);
                              }
                            }}
                            placeholder="Observação..."
                            title={row.notes || undefined}
                            className="w-full h-9 px-2.5 text-xs bg-transparent border-0 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30"
                          />
                        </td>

                        {/* Nº do sinistro (Etapa final -> cria card + ativa acompanhamento) */}
                        <td
                          className="p-0 border-r border-slate-200 relative"
                          style={getCellStyle('insurerClaimNumber')}
                        >
                          {renderCellOverlay('insurerClaimNumber')}
                          <input
                            ref={(el) => {
                              cellRefs.current[`${row.id}:insurerClaimNumber`] = el;
                            }}
                            type="text"
                            value={row.insurerClaimNumber}
                            onFocus={() => emitCellFocus(row.id, 'insurerClaimNumber')}
                            onChange={(e) =>
                              updateRowFields(
                                row.id,
                                { insurerClaimNumber: e.target.value },
                                { debounceKey: 'insurerClaimNumber' }
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
                                const currentVal = (e.currentTarget.value ?? '').trim();
                                if (currentVal) {
                                  if (e.key === 'Enter') e.preventDefault();
                                  createOrSyncClaimFromRow(
                                    { ...row, insurerClaimNumber: currentVal },
                                    { focusNextRow: e.key === 'Enter' }
                                  );
                                }
                              } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                moveVerticalCell(filteredIdx, 'insurerClaimNumber', 1);
                              } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                moveVerticalCell(filteredIdx, 'insurerClaimNumber', -1);
                              }
                            }}
                            onBlur={(e) => {
                              emitCellFocus(null, null);
                              const currentVal = e.currentTarget.value.trim();
                              if (
                                currentVal.length >= 2 &&
                                (!isCreated ||
                                  (linkedClaim?.insurerClaimNumber ?? '') !== currentVal)
                              ) {
                                createOrSyncClaimFromRow(
                                  { ...row, insurerClaimNumber: currentVal },
                                  { focusNextRow: false }
                                );
                              }
                            }}
                            placeholder="Nº sinistro + Enter"
                            className="w-full h-9 px-2.5 text-xs font-mono tabular-nums bg-transparent border-0 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-600 focus:bg-blue-50/30"
                          />
                          {rowError && (
                            <div className="px-2 pb-1 flex items-center gap-1 text-[10px] text-red-700 bg-red-50/80">
                              <AlertCircle className="w-3 h-3 shrink-0" />
                              <span className="truncate">{rowError}</span>
                            </div>
                          )}
                        </td>

                        {/* Card & Acompanhamento */}
                        <td className="px-2 py-1 text-right whitespace-nowrap">
                          {isCreated && linkedClaim ? (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={busyFormRowId === row.id}
                                onClick={() => void handleGenerateRowInternalForm(row)}
                                title="Gerar Formulário Interno de Acompanhamento (PDF)"
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 transition-colors whitespace-nowrap disabled:opacity-50"
                              >
                                <FileText className="w-3 h-3 text-blue-700 shrink-0" />
                                <span>{busyFormRowId === row.id ? '...' : 'Form.'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectClaim(linkedClaim, 'overview')}
                                title={`Abrir card ${linkedClaim.protocol} · ${wfStatus || 'Ativo'}${
                                  nextOpenStep?.dueDate
                                    ? ` · Próx. ${formatYmdBR(nextOpenStep.dueDate)}`
                                    : ''
                                }`}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono font-semibold text-emerald-800 bg-white border border-emerald-200 rounded hover:bg-emerald-50 whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" />
                                <span>{linkedClaim.protocol}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectClaim(linkedClaim, 'workflow')}
                                title="Abrir acompanhamento e prazos"
                                className="px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
                              >
                                Agenda
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                disabled={busyFormRowId === row.id || !row.clientName.trim()}
                                onClick={() => void handleGenerateRowInternalForm(row)}
                                title={
                                  row.clientName.trim()
                                    ? 'Gerar Formulário Interno de Acompanhamento (PDF)'
                                    : 'Preencha o nome do cliente para gerar o formulário'
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 transition-colors whitespace-nowrap disabled:opacity-45"
                              >
                                <FileText className="w-3 h-3 text-blue-700 shrink-0" />
                                <span>{busyFormRowId === row.id ? '...' : 'Form.'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  createOrSyncClaimFromRow(row, {
                                    allowWithoutClaimNumber: true,
                                    focusNextRow: true,
                                  })
                                }
                                className="px-2 py-1 text-[11px] font-semibold text-slate-800 bg-slate-100 hover:bg-slate-900 hover:text-white rounded transition-colors whitespace-nowrap"
                              >
                                Criar card
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveRow(row.id)}
                                className="p-1 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 transition-colors"
                                aria-label={`Remover linha ${rowNumber}`}
                                title="Remover linha"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Spreadsheet Footer: Unlimited Row Expansion Hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500">
          <span>
            Linhas sem limite: ao preencher perto do final, novas linhas são criadas automaticamente
            para toda a equipe. Use <span className="font-mono">Tab</span>,{' '}
            <span className="font-mono">Enter</span> e setas{' '}
            <span className="font-mono">↑ ↓</span> para navegar.
          </span>
          <button
            type="button"
            onClick={() => handleAddRows(10, true)}
            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar mais linhas</span>
          </button>
        </div>
      </section>

      <datalist id="crisis-occurrence-types">
        {OCCURRENCE_TYPES.map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>
    </div>
  );
}
