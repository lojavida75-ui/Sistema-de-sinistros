import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Plus, CheckCircle2, HardDrive, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ActiveTab,
  AutoBackupConfig,
  AutoDeclarationProfile,
  AutoInvolvement,
  BackupImportMode,
  BackupSnapshotMeta,
  BackupTriggerKind,
  BoletoStatus,
  ClaimEmailRef,
  ClaimRecord,
  ClaimStage,
  ClientRecord,
  EmailProvider,
  EmlPatternConfig,
  FlowQuestionsConfig,
  InsurerRule,
  LinkedWhatsAppContact,
  PdfFormTemplate,
  PolicyTypeDefinition,
  RepairShop,
  SinistroFlowBackupFile,
  ThirdPartyInfo,
  WhatsAppIntakeDraft,
  WorkflowAutomationConfig,
} from './types/claims';
import {
  isSeedTestClaim,
  loadAutoDeclarationProfiles,
  loadClaims,
  loadClaimsUpdatedAt,
  loadClients,
  loadClientsUpdatedAt,
  loadDeletedClaimIds,
  loadDeletedClientIds,
  loadEmlPatternConfig,
  loadFlowQuestionsConfig,
  loadPdfTemplates,
  loadPolicyTypes,
  loadRepairShops,
  loadRules,
  loadWorkflowConfig,
  resetAllStorage,
  saveAutoDeclarationProfiles,
  saveClaims,
  saveClaimsUpdatedAt,
  saveClients,
  saveClientsUpdatedAt,
  saveDeletedClaimIds,
  saveDeletedClientIds,
  saveEmlPatternConfig,
  saveFlowQuestionsConfig,
  savePdfTemplates,
  savePolicyTypes,
  saveRepairShops,
  saveRules,
  saveWorkflowConfig,
  STORAGE_KEYS,
} from './utils/storage';
import {
  findClientByCpfCnpj,
  findExactClientByName,
  mergeClientWithIncoming,
  type MergeClientOptions,
} from './utils/clientRegistry';
import {
  initGoogleWorkspaceAuth,
  loadWorkspaceStateFromDrive,
  saveWorkspaceStateToDrive,
  signInGoogleWorkspace,
  signOutGoogleWorkspace,
} from './services/googleWorkspace';
import {
  connectOutlookPopup,
  disconnectOutlook,
  type OutlookUserSession,
} from './services/outlookMail';
import { getCorpMailConfig, type CorpMailConfig } from './services/corporateMail';
import { getEmailProviderLabel } from './services/emailHelpers';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { AgendaView } from './components/AgendaView';
import { ReportsView } from './components/ReportsView';
import { EmailCenterView } from './components/EmailCenterView';
import { OpenClaimModal, type OpenClaimPrefill } from './components/OpenClaimModal';
import { FlowIntakeModal } from './components/FlowIntakeModal';
import { ClaimDetailDrawer } from './components/ClaimDetailDrawer';
import { AdminConfigView, type AdminSection } from './components/AdminConfigView';
import { PdfReaderView } from './components/PdfReaderView';
import { ExtensionBlueprintView } from './components/ExtensionBlueprintView';
import { BackupManagerView } from './components/BackupManagerView';
import { ArchiverView } from './components/ArchiverView';
import { CrisisOpeningsView } from './components/CrisisOpeningsView';
import { mapRelationToRole, phonesMatch } from './utils/flowIntakeEngine';
import {
  cancelFutureAlertsOnFinalize,
  computeAgendaSnapshot,
} from './utils/workflowEngine';
import { BUILT_IN_PDF_TEMPLATES } from './data/pdfTemplates';
import {
  ackExtensionEvents,
  applyExtensionEventsToClaims,
  fetchPendingExtensionEvents,
  isClaimActive,
  syncActiveClaimsToBridge,
  type ExtensionClaimEvent,
} from './utils/extensionSync';
import {
  applyBackupBundle,
  buildBackupPayload,
  computeDataFingerprint,
  createUnifiedSnapshot,
  deleteUnifiedSnapshot,
  downloadJsonFile,
  formatBackupFileName,
  listUnifiedSnapshots,
  loadAutoBackupConfig,
  saveAutoBackupConfig,
} from './utils/backup';

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Painel Operacional',
  'crisis-openings': 'Aberturas · Momento de Crise',
  agenda: 'Agenda & Prazos (Automação de Etapas)',
  reports: 'Relatórios Gerenciais',
  emails: 'Central de E-mails (Gmail, Outlook 365 & 2019)',
  archiver: 'Arquivador Automático WhatsApp (Local Windows)',
  'pdf-reader': 'Leitor de Apólice & Boleto',
  admin: 'Configurações & Regras',
  extensions: 'Extensão & APIs',
  backup: 'Backup & Restauração (JSON)',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [claims, setClaims] = useState<ClaimRecord[]>(() => loadClaims());
  const [deletedClaimIds, setDeletedClaimIds] = useState<string[]>(() => loadDeletedClaimIds());
  const [rules, setRules] = useState<InsurerRule[]>(() => loadRules());
  const [policyTypes, setPolicyTypes] = useState<PolicyTypeDefinition[]>(() => loadPolicyTypes());
  const [clients, setClients] = useState<ClientRecord[]>(() => loadClients());
  const [deletedClientIds, setDeletedClientIds] = useState<string[]>(() => loadDeletedClientIds());
  const [repairShops, setRepairShops] = useState<RepairShop[]>(() => loadRepairShops());
  const [templates, setTemplates] = useState<PdfFormTemplate[]>(() => loadPdfTemplates());
  const [flowQuestionsConfig, setFlowQuestionsConfig] = useState<FlowQuestionsConfig>(() =>
    loadFlowQuestionsConfig()
  );
  const [workflowConfig, setWorkflowConfig] = useState<WorkflowAutomationConfig>(() =>
    loadWorkflowConfig()
  );
  const [emlConfig, setEmlConfig] = useState<EmlPatternConfig>(() => loadEmlPatternConfig());
  const [autoDeclarationProfiles, setAutoDeclarationProfiles] = useState<AutoDeclarationProfile[]>(
    () => loadAutoDeclarationProfiles()
  );

  const [workspaceUser, setWorkspaceUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [outlookSession, setOutlookSession] = useState<OutlookUserSession | null>(null);
  const [corpMailConfig, setCorpMailConfig] = useState<CorpMailConfig | null>(null);
  const [adminSectionRequest, setAdminSectionRequest] = useState<{
    section: AdminSection;
    nonce: number;
  }>({ section: 'rules', nonce: 0 });
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [driveConfirmAction, setDriveConfirmAction] = useState<'save' | 'load' | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalPrefill, setModalPrefill] = useState<OpenClaimPrefill | null>(null);
  const [flowModalOpen, setFlowModalOpen] = useState(false);
  const [flowDraft, setFlowDraft] = useState<WhatsAppIntakeDraft | null>(null);
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
  const [drawerInitialTab, setDrawerInitialTab] = useState<'overview' | 'workflow'>('overview');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // JSON Backup & Automatic Snapshot state
  const [autoBackupConfig, setAutoBackupConfig] = useState<AutoBackupConfig>(() =>
    loadAutoBackupConfig()
  );
  const [backupSnapshots, setBackupSnapshots] = useState<BackupSnapshotMeta[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [isRunningBackup, setIsRunningBackup] = useState(false);

  const currentBundle = useMemo(
    () => ({
      claims,
      rules,
      policyTypes,
      clients,
      shops: repairShops,
      templates,
      flowQuestionsConfig,
      workflowConfig,
      emlConfig,
      autoDeclarationProfiles,
    }),
    [
      claims,
      rules,
      policyTypes,
      clients,
      repairShops,
      templates,
      flowQuestionsConfig,
      workflowConfig,
      emlConfig,
      autoDeclarationProfiles,
    ]
  );

  const agendaSnapshot = useMemo(
    () => computeAgendaSnapshot(claims, workflowConfig),
    [claims, workflowConfig]
  );

  const bundleRef = useRef(currentBundle);
  bundleRef.current = currentBundle;
  const autoConfigRef = useRef(autoBackupConfig);
  autoConfigRef.current = autoBackupConfig;
  const workspaceTokenRef = useRef(workspaceToken);
  workspaceTokenRef.current = workspaceToken;
  const isRunningBackupRef = useRef(false);
  const hasHydratedChangeRef = useRef(false);
  const hasHydratedServerClaimsRef = useRef(false);
  const deletedClaimIdsRef = useRef<string[]>(deletedClaimIds);
  deletedClaimIdsRef.current = deletedClaimIds;
  const skipNextClaimsPersistRef = useRef(false);
  const clientsRef = useRef<ClientRecord[]>(clients);
  clientsRef.current = clients;
  const hasHydratedServerClientsRef = useRef(false);
  const deletedClientIdsRef = useRef<string[]>(deletedClientIds);
  deletedClientIdsRef.current = deletedClientIds;
  const skipNextClientsPersistRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3800);
  }, []);

  const refreshBackupSnapshots = useCallback(async () => {
    setLoadingSnapshots(true);
    try {
      const list = await listUnifiedSnapshots();
      setBackupSnapshots(list);
    } finally {
      setLoadingSnapshots(false);
    }
  }, []);

  const handleUpdateAutoBackupConfig = useCallback((next: AutoBackupConfig) => {
    setAutoBackupConfig(next);
    saveAutoBackupConfig(next);
  }, []);

  const runBackupSnapshot = useCallback(
    async (
      trigger: BackupTriggerKind,
      options?: { alsoDownload?: boolean; silent?: boolean }
    ) => {
      if (isRunningBackupRef.current) return;
      isRunningBackupRef.current = true;
      setIsRunningBackup(true);
      try {
        const snapBundle = bundleRef.current;
        const cfg = autoConfigRef.current;
        const meta = await createUnifiedSnapshot(snapBundle, trigger, cfg.maxSnapshots);
        const fingerprint = computeDataFingerprint(snapBundle);

        const nextCfg: AutoBackupConfig = {
          ...cfg,
          lastBackupAt: meta.createdAt,
          lastChangeHash: fingerprint,
        };
        setAutoBackupConfig(nextCfg);
        saveAutoBackupConfig(nextCfg);

        if (options?.alsoDownload) {
          const payload = buildBackupPayload(
            snapBundle,
            trigger === 'manual' ? 'manual-export' : 'auto-scheduled'
          );
          downloadJsonFile(
            meta.fileName || formatBackupFileName('sinistroflow-auto', meta.createdAt),
            payload
          );
        }

        if (
          cfg.syncDriveWhenConnected &&
          workspaceTokenRef.current &&
          (trigger === 'auto-scheduled' || trigger === 'auto-change')
        ) {
          void saveWorkspaceStateToDrive(workspaceTokenRef.current, {
            claims: snapBundle.claims,
            rules: snapBundle.rules,
            policyTypes: snapBundle.policyTypes,
            clients: snapBundle.clients,
            shops: snapBundle.shops,
            templates: snapBundle.templates.filter((t) => !t.isBuiltIn),
            updatedAt: meta.createdAt,
          }).catch(() => {});
        }

        const list = await listUnifiedSnapshots();
        setBackupSnapshots(list);

        if (!options?.silent) {
          showToast(
            trigger === 'manual'
              ? `Snapshot manual ${meta.fileName} salvo no histórico.`
              : `Backup automático ${meta.fileName} concluído.`
          );
        }
      } finally {
        isRunningBackupRef.current = false;
        setIsRunningBackup(false);
      }
    },
    [showToast]
  );

  // Load snapshots on startup
  useEffect(() => {
    void refreshBackupSnapshots();
  }, [refreshBackupSnapshots]);

  // Scheduled periodic automatic JSON backup timer
  useEffect(() => {
    if (!autoBackupConfig.enabled) return;
    const checkDue = () => {
      const cfg = autoConfigRef.current;
      if (!cfg.enabled || isRunningBackupRef.current) return;
      const intervalMs = Math.max(15, cfg.intervalMinutes) * 60 * 1000;
      const lastMs = cfg.lastBackupAt ? Date.parse(cfg.lastBackupAt) : 0;
      if (!lastMs || Number.isNaN(lastMs) || Date.now() - lastMs >= intervalMs) {
        void runBackupSnapshot('auto-scheduled', {
          alsoDownload: cfg.autoDownloadFile,
          silent: true,
        });
      }
    };

    const initialTimer = window.setTimeout(checkDue, 8000);
    const intervalId = window.setInterval(checkDue, 30000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
    };
  }, [autoBackupConfig.enabled, autoBackupConfig.intervalMinutes, runBackupSnapshot]);

  // Debounced on-change automatic JSON backup
  const dataFingerprint = useMemo(() => computeDataFingerprint(currentBundle), [currentBundle]);
  useEffect(() => {
    if (!hasHydratedChangeRef.current) {
      hasHydratedChangeRef.current = true;
      return;
    }
    if (!autoBackupConfig.enabled || !autoBackupConfig.backupOnChange) return;
    if (autoBackupConfig.lastChangeHash === dataFingerprint) return;

    const timer = window.setTimeout(() => {
      if (
        autoConfigRef.current.enabled &&
        autoConfigRef.current.backupOnChange &&
        autoConfigRef.current.lastChangeHash !== computeDataFingerprint(bundleRef.current)
      ) {
        void runBackupSnapshot('auto-change', { silent: true });
      }
    }, 15000);

    return () => window.clearTimeout(timer);
  }, [
    dataFingerprint,
    autoBackupConfig.enabled,
    autoBackupConfig.backupOnChange,
    autoBackupConfig.lastChangeHash,
    runBackupSnapshot,
  ]);

  const nextAutoBackupIso = useMemo(() => {
    if (!autoBackupConfig.enabled) return null;
    const baseMs = autoBackupConfig.lastBackupAt
      ? Date.parse(autoBackupConfig.lastBackupAt)
      : Date.now();
    if (Number.isNaN(baseMs)) return null;
    return new Date(baseMs + autoBackupConfig.intervalMinutes * 60 * 1000).toISOString();
  }, [autoBackupConfig.enabled, autoBackupConfig.lastBackupAt, autoBackupConfig.intervalMinutes]);

  const handleDeleteBackupSnapshot = useCallback(
    async (id: string) => {
      await deleteUnifiedSnapshot(id);
      await refreshBackupSnapshots();
      showToast('Snapshot removido do histórico.');
    },
    [refreshBackupSnapshots, showToast]
  );

  const handleApplyBackupImport = useCallback(
    async (incoming: SinistroFlowBackupFile, mode: BackupImportMode, originLabel: string) => {
      // Always capture a safety snapshot before mutating state
      await createUnifiedSnapshot(
        bundleRef.current,
        'pre-import-safety',
        autoConfigRef.current.maxSnapshots
      );

      const nextData = applyBackupBundle(bundleRef.current, incoming.data, mode);
      const restoredIds = new Set(nextData.claims.map((c) => c.id));
      const nextDeleted =
        mode === 'replace'
          ? []
          : deletedClaimIdsRef.current.filter((id) => !restoredIds.has(id));
      deletedClaimIdsRef.current = nextDeleted;
      setDeletedClaimIds(nextDeleted);
      saveDeletedClaimIds(nextDeleted);
      const nowIso = new Date().toISOString();
      saveClaimsUpdatedAt(nowIso);
      void fetch('/api/state/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          claims: nextData.claims,
          deletedIds: nextDeleted,
          updatedAt: nowIso,
          resetDeleted: mode === 'replace',
        }),
      }).catch(() => {});

      const restoredClientIds = new Set(nextData.clients.map((c) => c.id));
      const nextDeletedClients =
        mode === 'replace'
          ? []
          : deletedClientIdsRef.current.filter((id) => !restoredClientIds.has(id));
      deletedClientIdsRef.current = nextDeletedClients;
      setDeletedClientIds(nextDeletedClients);
      saveDeletedClientIds(nextDeletedClients);
      saveClientsUpdatedAt(nowIso);
      void fetch('/api/state/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clients: nextData.clients,
          deletedIds: nextDeletedClients,
          updatedAt: nowIso,
          resetDeleted: mode === 'replace',
        }),
      }).catch(() => {});

      setClaims(nextData.claims);
      setRules(nextData.rules);
      if (nextData.policyTypes) {
        setPolicyTypes(nextData.policyTypes);
        savePolicyTypes(nextData.policyTypes);
      }
      clientsRef.current = nextData.clients;
      setClients(nextData.clients);
      setRepairShops(nextData.shops);
      setTemplates(nextData.templates);
      if (nextData.flowQuestionsConfig) {
        setFlowQuestionsConfig(nextData.flowQuestionsConfig);
        saveFlowQuestionsConfig(nextData.flowQuestionsConfig);
      }
      if (nextData.workflowConfig) {
        setWorkflowConfig(nextData.workflowConfig);
        saveWorkflowConfig(nextData.workflowConfig);
      }
      if (nextData.emlConfig) {
        setEmlConfig(nextData.emlConfig);
        saveEmlPatternConfig(nextData.emlConfig);
      }
      if (nextData.autoDeclarationProfiles) {
        setAutoDeclarationProfiles(nextData.autoDeclarationProfiles);
        saveAutoDeclarationProfiles(nextData.autoDeclarationProfiles);
      }

      const nextHash = computeDataFingerprint(nextData);
      const nextCfg: AutoBackupConfig = {
        ...autoConfigRef.current,
        lastBackupAt: new Date().toISOString(),
        lastChangeHash: nextHash,
      };
      setAutoBackupConfig(nextCfg);
      saveAutoBackupConfig(nextCfg);

      await refreshBackupSnapshots();
      showToast(
        mode === 'merge'
          ? `Backup "${originLabel}" mesclado com sucesso (${nextData.claims.length} sinistros no total).`
          : `Backup "${originLabel}" restaurado com sucesso (${nextData.claims.length} sinistros).`
      );
    },
    [refreshBackupSnapshots, showToast]
  );

  // Initialize Firebase Google Auth listener
  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (user, token) => {
        setWorkspaceUser(user);
        setWorkspaceToken(token);
      },
      () => {
        setWorkspaceUser(null);
        setWorkspaceToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Load saved Corporate Mail / Outlook 2019 metadata from backend
  useEffect(() => {
    void getCorpMailConfig()
      .then((cfg) => setCorpMailConfig(cfg))
      .catch(() => {});
  }, []);

  // Hydrate claims from server store on startup so deletions & real claims stay consistent across tabs/origins
  useEffect(() => {
    let cancelled = false;
    const hydrateFromServer = async () => {
      try {
        const resp = await fetch('/api/state/claims');
        if (!resp.ok || cancelled) {
          hasHydratedServerClaimsRef.current = true;
          return;
        }
        const server = (await resp.json()) as {
          initialized?: boolean;
          claims?: ClaimRecord[];
          deletedIds?: string[];
          updatedAt?: string;
        };
        if (cancelled) return;

        const localDeleted = loadDeletedClaimIds();
        const serverDeleted = Array.isArray(server.deletedIds) ? server.deletedIds : [];
        const mergedDeleted = Array.from(new Set([...localDeleted, ...serverDeleted]));
        const deletedSet = new Set(mergedDeleted);

        const localClaims = loadClaims().filter((c) => c && !deletedSet.has(c.id));
        const serverClaims = Array.isArray(server.claims)
          ? server.claims.filter((c) => c && !deletedSet.has(c.id))
          : [];
        const localUpdatedAt = loadClaimsUpdatedAt();
        const serverUpdatedAt = typeof server.updatedAt === 'string' ? server.updatedAt : '';

        let canonicalClaims = localClaims;
        if (server.initialized) {
          const localMs = localUpdatedAt ? Date.parse(localUpdatedAt) : 0;
          const serverMs = serverUpdatedAt ? Date.parse(serverUpdatedAt) : 0;
          if (!localMs || serverMs >= localMs) {
            canonicalClaims = serverClaims;
          }
        }

        const effectiveUpdatedAt =
          serverUpdatedAt && (!localUpdatedAt || serverUpdatedAt >= localUpdatedAt)
            ? serverUpdatedAt
            : localUpdatedAt || new Date().toISOString();

        deletedClaimIdsRef.current = mergedDeleted;
        saveDeletedClaimIds(mergedDeleted);
        saveClaims(canonicalClaims);
        saveClaimsUpdatedAt(effectiveUpdatedAt);

        skipNextClaimsPersistRef.current = true;
        setDeletedClaimIds(mergedDeleted);
        setClaims(canonicalClaims);
        hasHydratedServerClaimsRef.current = true;

        void syncActiveClaimsToBridge(canonicalClaims);
        if (!server.initialized || canonicalClaims !== serverClaims || mergedDeleted.length !== serverDeleted.length) {
          void fetch('/api/state/claims', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              claims: canonicalClaims,
              deletedIds: mergedDeleted,
              updatedAt: effectiveUpdatedAt,
            }),
          }).catch(() => {});
        }
      } catch {
        hasHydratedServerClaimsRef.current = true;
      }
    };

    void hydrateFromServer();
    return () => {
      cancelled = true;
    };
  }, []);

  // Real-time cross-tab synchronization so stale tabs NEVER resurrect deleted claims
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (
        event.key === STORAGE_KEYS.CLAIMS ||
        event.key === STORAGE_KEYS.DELETED_CLAIM_IDS
      ) {
        const freshDeleted = loadDeletedClaimIds();
        const freshClaims = loadClaims();
        deletedClaimIdsRef.current = freshDeleted;
        skipNextClaimsPersistRef.current = true;
        setDeletedClaimIds(freshDeleted);
        setClaims(freshClaims);
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Persist changes to localStorage, server state, and Chrome Extension bridge
  useEffect(() => {
    if (!hasHydratedServerClaimsRef.current) return;
    if (skipNextClaimsPersistRef.current) {
      skipNextClaimsPersistRef.current = false;
      return;
    }
    const deletedSet = new Set(deletedClaimIdsRef.current);
    const cleanClaims = deletedSet.size > 0 ? claims.filter((c) => !deletedSet.has(c.id)) : claims;
    const nowIso = new Date().toISOString();

    saveClaims(cleanClaims);
    saveClaimsUpdatedAt(nowIso);
    void syncActiveClaimsToBridge(cleanClaims);
    void fetch('/api/state/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        claims: cleanClaims,
        deletedIds: deletedClaimIdsRef.current,
        updatedAt: nowIso,
      }),
    }).catch(() => {});
  }, [claims, deletedClaimIds]);

  // Hydrate clients from server store on startup so auto-registered clients stay consistent across operators/tabs
  useEffect(() => {
    let cancelled = false;
    const hydrateClientsFromServer = async () => {
      try {
        const resp = await fetch('/api/state/clients');
        if (!resp.ok || cancelled) {
          hasHydratedServerClientsRef.current = true;
          return;
        }
        const server = (await resp.json()) as {
          initialized?: boolean;
          clients?: ClientRecord[];
          deletedIds?: string[];
          updatedAt?: string;
        };
        if (cancelled) return;

        const localDeleted = loadDeletedClientIds();
        const serverDeleted = Array.isArray(server.deletedIds) ? server.deletedIds : [];
        const mergedDeleted = Array.from(new Set([...localDeleted, ...serverDeleted]));
        const deletedSet = new Set(mergedDeleted);

        const localClients = loadClients().filter((c) => c && !deletedSet.has(c.id));
        const serverClients = Array.isArray(server.clients)
          ? server.clients.filter((c) => c && !deletedSet.has(c.id))
          : [];
        const localUpdatedAt = loadClientsUpdatedAt();
        const serverUpdatedAt = typeof server.updatedAt === 'string' ? server.updatedAt : '';

        let canonicalClients = localClients;
        if (server.initialized) {
          const localMs = localUpdatedAt ? Date.parse(localUpdatedAt) : 0;
          const serverMs = serverUpdatedAt ? Date.parse(serverUpdatedAt) : 0;
          if (!localMs || serverMs >= localMs) {
            canonicalClients = serverClients;
          }
        }

        const effectiveUpdatedAt =
          serverUpdatedAt && (!localUpdatedAt || serverUpdatedAt >= localUpdatedAt)
            ? serverUpdatedAt
            : localUpdatedAt || new Date().toISOString();

        deletedClientIdsRef.current = mergedDeleted;
        clientsRef.current = canonicalClients;
        saveDeletedClientIds(mergedDeleted);
        saveClients(canonicalClients);
        saveClientsUpdatedAt(effectiveUpdatedAt);

        skipNextClientsPersistRef.current = true;
        setDeletedClientIds(mergedDeleted);
        setClients(canonicalClients);
        hasHydratedServerClientsRef.current = true;

        if (
          !server.initialized ||
          canonicalClients !== serverClients ||
          mergedDeleted.length !== serverDeleted.length
        ) {
          void fetch('/api/state/clients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clients: canonicalClients,
              deletedIds: mergedDeleted,
              updatedAt: effectiveUpdatedAt,
            }),
          }).catch(() => {});
        }
      } catch {
        hasHydratedServerClientsRef.current = true;
      }
    };

    void hydrateClientsFromServer();
    return () => {
      cancelled = true;
    };
  }, []);

  // Cross-tab sync for clients
  useEffect(() => {
    const handleClientsStorageChange = (event: StorageEvent) => {
      if (
        event.key === STORAGE_KEYS.CLIENTS ||
        event.key === STORAGE_KEYS.DELETED_CLIENT_IDS
      ) {
        const freshDeleted = loadDeletedClientIds();
        const freshClients = loadClients();
        deletedClientIdsRef.current = freshDeleted;
        clientsRef.current = freshClients;
        skipNextClientsPersistRef.current = true;
        setDeletedClientIds(freshDeleted);
        setClients(freshClients);
      }
    };
    window.addEventListener('storage', handleClientsStorageChange);
    return () => window.removeEventListener('storage', handleClientsStorageChange);
  }, []);

  // Persist clients to localStorage and server state
  useEffect(() => {
    if (!hasHydratedServerClientsRef.current) return;
    if (skipNextClientsPersistRef.current) {
      skipNextClientsPersistRef.current = false;
      return;
    }
    const deletedSet = new Set(deletedClientIdsRef.current);
    const cleanClients =
      deletedSet.size > 0 ? clients.filter((c) => !deletedSet.has(c.id)) : clients;
    const nowIso = new Date().toISOString();

    saveClients(cleanClients);
    saveClientsUpdatedAt(nowIso);
    void fetch('/api/state/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clients: cleanClients,
        deletedIds: deletedClientIdsRef.current,
        updatedAt: nowIso,
      }),
    }).catch(() => {});
  }, [clients, deletedClientIds]);

  useEffect(() => saveRules(rules), [rules]);
  useEffect(() => savePolicyTypes(policyTypes), [policyTypes]);
  useEffect(() => saveRepairShops(repairShops), [repairShops]);
  useEffect(() => savePdfTemplates(templates), [templates]);

  // Receive bidirectional claim updates (stage changes / notes) from WhatsApp Mini CRM Extension
  useEffect(() => {
    let active = true;

    const processIncomingEvents = (events: ExtensionClaimEvent[]) => {
      if (!active || !events.length) return;
      const idsToAck = events.map((e) => e.id).filter(Boolean);
      let toastText: string | null = null;

      setClaims((prev) => {
        const result = applyExtensionEventsToClaims(prev, events);
        toastText = result.summaryText;
        return result.nextClaims;
      });

      if (idsToAck.length > 0) {
        void ackExtensionEvents(idsToAck);
      }
      if (toastText) {
        showToast(toastText);
      }
    };

    const pollServerEvents = async () => {
      const pending = await fetchPendingExtensionEvents();
      if (pending.length > 0) {
        processIncomingEvents(pending);
      }
    };

    const handleBridgeMessage = (event: MessageEvent) => {
      if (event.source !== window || !event.data) return;
      if (event.data.type === 'SINISTROFLOW_EXTENSION_CLAIM_EVENT' && event.data.event) {
        processIncomingEvents([event.data.event as ExtensionClaimEvent]);
      }
    };

    const handleFocus = () => {
      void pollServerEvents();
    };

    window.addEventListener('message', handleBridgeMessage);
    window.addEventListener('focus', handleFocus);
    void pollServerEvents();
    const intervalId = window.setInterval(() => {
      void pollServerEvents();
    }, 8000);

    return () => {
      active = false;
      window.removeEventListener('message', handleBridgeMessage);
      window.removeEventListener('focus', handleFocus);
      window.clearInterval(intervalId);
    };
  }, []);

  // Support URL deep-linking from Chrome Extension (?draftId=...&apelido=...&telefone=...&origem=whatsapp or ?protocolo=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedTab = params.get('tab');
    const protocolo = params.get('protocolo');
    const draftId = params.get('draftId');
    const apelido = params.get('apelido');
    const nome = params.get('nome');
    const telefone = params.get('telefone');
    const origem = params.get('origem');
    const resumo = params.get('resumo');
    const seguradora = params.get('seguradora');
    const tipo = params.get('tipo');
    const dataOcorr = params.get('data');
    const modo = params.get('modo');

    if (requestedTab === 'archiver') {
      setActiveTab('archiver');
      window.history.replaceState({}, '', '/');
      return;
    }

    if (protocolo) {
      const target = claims.find(
        (c) => c.protocol.toLowerCase() === protocolo.trim().toLowerCase()
      );
      if (target) {
        setActiveTab('dashboard');
        setSelectedClaimId(target.id);
      } else {
        showToast(`Protocolo ${protocolo} não encontrado neste navegador.`);
      }
      window.history.replaceState({}, '', '/');
      return;
    }

    if (
      draftId ||
      apelido ||
      nome ||
      telefone ||
      window.location.pathname.includes('abrir-sinistro')
    ) {
      const cameFromWhatsApp =
        origem === 'whatsapp' ||
        Boolean(draftId) ||
        Boolean(apelido) ||
        window.location.pathname.includes('abrir-sinistro');
      const incomingAlias = (apelido || nome || '').trim();
      const incomingPhone = (telefone || '').trim();

      if (window.location.search || window.location.pathname !== '/') {
        window.history.replaceState({}, '', '/');
      }

      if (modo === 'completo') {
        setModalPrefill({
          name: cameFromWhatsApp ? '' : (nome ?? '').trim(),
          phone: cameFromWhatsApp ? '' : incomingPhone,
          whatsappAlias: cameFromWhatsApp ? incomingAlias : undefined,
          whatsappPhone: cameFromWhatsApp ? incomingPhone : undefined,
          fromWhatsApp: cameFromWhatsApp,
        });
        setModalOpen(true);
        return;
      }

      const openFlowWithDraft = (resolved: WhatsAppIntakeDraft) => {
        setFlowDraft(resolved);
        setFlowModalOpen(true);
      };

      const baseDraft: WhatsAppIntakeDraft = {
        draftId: draftId || undefined,
        alias: incomingAlias,
        phone: incomingPhone,
        messages: resumo ? [resumo] : [],
        insurerHint: seguradora || undefined,
        occurrenceTypeHint: tipo || undefined,
        occurrenceDateHint: dataOcorr || undefined,
        summaryHint: resumo || undefined,
        fromWhatsApp: cameFromWhatsApp,
      };

      if (draftId) {
        void fetch(`/api/extension/intake-draft/${encodeURIComponent(draftId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data && data.ok && data.draft) {
              openFlowWithDraft({
                ...baseDraft,
                alias: data.draft.alias || baseDraft.alias,
                phone: data.draft.phone || baseDraft.phone,
                messages: Array.isArray(data.draft.messages) ? data.draft.messages : baseDraft.messages,
                capturedAt: data.draft.capturedAt,
              });
            } else {
              openFlowWithDraft(baseDraft);
            }
          })
          .catch(() => openFlowWithDraft(baseDraft));
      } else {
        openFlowWithDraft(baseDraft);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedClaim = claims.find((c) => c.id === selectedClaimId) ?? null;

  const handleSignInWorkspace = async (): Promise<string | null> => {
    try {
      const { user, accessToken } = await signInGoogleWorkspace();
      setWorkspaceUser(user);
      setWorkspaceToken(accessToken);
      showToast(`Conectado ao Google Workspace como ${user.email ?? 'operador'}.`);
      return accessToken;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Não foi possível conectar ao Google Workspace.'
      );
      return null;
    }
  };

  const handleSignOutWorkspace = async () => {
    await signOutGoogleWorkspace();
    setWorkspaceUser(null);
    setWorkspaceToken(null);
    showToast('Conta Google desconectada.');
  };

  const handleRequireWorkspaceLogin = async (): Promise<string | null> => {
    if (workspaceToken) return workspaceToken;
    return await handleSignInWorkspace();
  };

  const handleSignInOutlook = async (): Promise<OutlookUserSession | null> => {
    try {
      const session = await connectOutlookPopup();
      setOutlookSession(session);
      showToast(`Outlook conectado como ${session.email}.`);
      return session;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Não foi possível conectar ao Outlook / Microsoft 365.'
      );
      return null;
    }
  };

  const handleSignOutOutlook = async () => {
    await disconnectOutlook();
    setOutlookSession(null);
    showToast('Conta Outlook desconectada.');
  };

  const handleLinkEmailToClaim = (claimId: string, emailRef: ClaimEmailRef) => {
    setClaims((prev) =>
      prev.map((c) => {
        if (c.id !== claimId) return c;
        const existing = c.linkedEmails ?? [];
        const already = existing.some(
          (e) => e.id === emailRef.id && e.provider === emailRef.provider
        );
        if (already) return c;
        return {
          ...c,
          linkedEmails: [emailRef, ...existing],
          history: [
            ...c.history,
            {
              id: `h-${Date.now()}`,
              timestamp: new Date().toISOString(),
              action:
                emailRef.direction === 'outbound'
                  ? `E-mail enviado (${getEmailProviderLabel(emailRef.provider)})`
                  : `E-mail vinculado (${getEmailProviderLabel(emailRef.provider)})`,
              detail: `${emailRef.subject} · ${
                emailRef.direction === 'outbound' ? `Para: ${emailRef.to}` : `De: ${emailRef.fromName}`
              }`,
              actor: 'Central de E-mails',
            },
          ],
        };
      })
    );
    showToast('E-mail vinculado ao sinistro com sucesso.');
  };

  const handleUnlinkEmailFromClaim = (
    claimId: string,
    emailId: string,
    provider: EmailProvider
  ) => {
    setClaims((prev) =>
      prev.map((c) => {
        if (c.id !== claimId) return c;
        return {
          ...c,
          linkedEmails: (c.linkedEmails ?? []).filter(
            (e) => !(e.id === emailId && e.provider === provider)
          ),
        };
      })
    );
    showToast('Vínculo de e-mail removido do sinistro.');
  };

  const handleOpenClaimFromEmail = (payload: {
    senderName: string;
    senderEmail: string;
    suggestedInsurer?: string;
    subject: string;
    description: string;
    sourceEmail: ClaimEmailRef;
  }) => {
    const matchedClient = clients.find(
      (c) =>
        (c.email && c.email.toLowerCase() === payload.senderEmail.toLowerCase()) ||
        (payload.senderName && c.name.toLowerCase() === payload.senderName.toLowerCase())
    );
    handleOpenNewClaim({
      clientId: matchedClient?.id,
      name: matchedClient?.name ?? payload.senderName,
      email: matchedClient?.email ?? payload.senderEmail,
      phone: matchedClient?.phone,
      boletoStatus: matchedClient?.boletoStatus ?? 'Não localizado',
      insurer: payload.suggestedInsurer,
      occurrenceDescription: payload.description,
      sourceEmail: payload.sourceEmail,
    });
  };

  const handleExecuteDriveSync = async () => {
    if (!driveConfirmAction) return;
    setIsSyncingDrive(true);
    try {
      const token = workspaceToken || (await handleSignInWorkspace());
      if (!token) {
        setIsSyncingDrive(false);
        return;
      }

      if (driveConfirmAction === 'save') {
        await saveWorkspaceStateToDrive(token, {
          claims,
          rules,
          policyTypes,
          clients,
          shops: repairShops,
          templates: templates.filter((t) => !t.isBuiltIn),
          autoDeclarationProfiles,
          updatedAt: new Date().toISOString(),
        });
        showToast('Backup completo salvo em Sinistros / _Sistema_SinistroFlow no Google Drive.');
      } else {
        const bundle = await loadWorkspaceStateFromDrive(token);
        if (!bundle) {
          showToast('Nenhum arquivo sinistroflow_estado.json encontrado no Google Drive.');
        } else {
          if (Array.isArray(bundle.claims)) {
            const restoredIds = new Set(bundle.claims.map((c) => c.id));
            const nextDeleted = deletedClaimIdsRef.current.filter((id) => !restoredIds.has(id));
            deletedClaimIdsRef.current = nextDeleted;
            saveDeletedClaimIds(nextDeleted);
            setDeletedClaimIds(nextDeleted);
            const nowIso = new Date().toISOString();
            void fetch('/api/state/claims', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                claims: bundle.claims,
                deletedIds: nextDeleted,
                updatedAt: nowIso,
                resetDeleted: true,
              }),
            }).catch(() => {});
            setClaims(bundle.claims);
          }
          if (Array.isArray(bundle.rules)) setRules(bundle.rules);
          if (Array.isArray(bundle.policyTypes)) {
            setPolicyTypes(bundle.policyTypes);
            savePolicyTypes(bundle.policyTypes);
          }
          if (Array.isArray(bundle.clients)) setClients(bundle.clients);
          if (Array.isArray(bundle.shops)) setRepairShops(bundle.shops);
          if (Array.isArray(bundle.templates)) {
            const customOnly = bundle.templates.filter((t) => !t.isBuiltIn);
            setTemplates([...BUILT_IN_PDF_TEMPLATES, ...customOnly]);
          }
          if (Array.isArray(bundle.autoDeclarationProfiles)) {
            setAutoDeclarationProfiles(bundle.autoDeclarationProfiles);
            saveAutoDeclarationProfiles(bundle.autoDeclarationProfiles);
          }
          showToast('Dados da corretora carregados com sucesso do Google Drive.');
        }
      }
      setDriveConfirmAction(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao sincronizar com Google Drive.');
    } finally {
      setIsSyncingDrive(false);
    }
  };

  const handleSaveFlowQuestionsConfig = (next: FlowQuestionsConfig) => {
    setFlowQuestionsConfig(next);
    saveFlowQuestionsConfig(next);
  };

  const handleSaveWorkflowConfig = (next: WorkflowAutomationConfig) => {
    setWorkflowConfig(next);
    saveWorkflowConfig(next);
  };

  const handleSaveEmlConfig = (next: EmlPatternConfig) => {
    setEmlConfig(next);
    saveEmlPatternConfig(next);
  };

  const handleSaveAutoDeclarationProfiles = (next: AutoDeclarationProfile[]) => {
    setAutoDeclarationProfiles(next);
    saveAutoDeclarationProfiles(next);
  };

  const handleOpenClaimDrawer = (claimId: string, tab: 'overview' | 'workflow' = 'overview') => {
    setDrawerInitialTab(tab);
    setSelectedClaimId(claimId);
  };

  const handleOpenFlowIntake = (draft: WhatsAppIntakeDraft | null = null) => {
    setFlowDraft(
      draft ?? {
        alias: '',
        phone: '',
        messages: [],
        fromWhatsApp: false,
      }
    );
    setFlowModalOpen(true);
  };

  const handleOpenNewClaim = (prefill: OpenClaimPrefill | null = null) => {
    setModalPrefill(prefill);
    setModalOpen(true);
  };

  const handleSimulateWhatsAppOpen = (payload: {
    clientId?: string;
    name: string;
    phone: string;
    boletoStatus: BoletoStatus;
  }) => {
    handleOpenFlowIntake({
      alias: payload.name,
      phone: payload.phone,
      messages: [],
      fromWhatsApp: true,
    });
  };

  const syncPolicyDocumentToClients = (claim: ClaimRecord) => {
    const doc = claim.policyDocument;
    if (!doc?.fileId) return;
    const normPolicyNum = (claim.policyNumber || '').trim().toLowerCase();
    const hasSpecificNumber =
      Boolean(normPolicyNum) &&
      normPolicyNum !== 'a confirmar' &&
      normPolicyNum !== 'a complementar';
    const normInsurer = (claim.insurer || '').trim().toLowerCase();

    setClients((prev) => {
      let changed = false;
      const next = prev.map((client) => {
        let clientChanged = false;
        const nextPolicies = client.policies.map((pol) => {
          const matchesId = Boolean(claim.policyId) && pol.id === claim.policyId;
          const matchesNumber =
            hasSpecificNumber &&
            pol.policyNumber.trim().toLowerCase() === normPolicyNum &&
            (!normInsurer || pol.insurer.trim().toLowerCase() === normInsurer);
          if (!matchesId && !matchesNumber) return pol;
          if (pol.policyDocument?.fileId === doc.fileId && pol.policyDocument?.savedAt === doc.savedAt) {
            return pol;
          }
          clientChanged = true;
          return { ...pol, policyDocument: doc };
        });
        if (!clientChanged) return client;
        changed = true;
        return { ...client, policies: nextPolicies };
      });
      return changed ? next : prev;
    });
  };

  const handleUpsertClient = useCallback(
    (
      incoming: ClientRecord,
      options?: MergeClientOptions & { forceNew?: boolean }
    ): ClientRecord => {
      const current = clientsRef.current;
      const existing =
        current.find((c) => c.id === incoming.id) ??
        (!options?.forceNew
          ? findClientByCpfCnpj(incoming.documentId, current) ??
            findExactClientByName(incoming.name, current)
          : undefined);

      const canonical = existing
        ? mergeClientWithIncoming(existing, incoming, options)
        : incoming;

      const nextList = existing
        ? current.map((c) => (c.id === existing.id ? canonical : c))
        : [canonical, ...current];

      if (deletedClientIdsRef.current.includes(canonical.id)) {
        const nextDeleted = deletedClientIdsRef.current.filter((id) => id !== canonical.id);
        deletedClientIdsRef.current = nextDeleted;
        saveDeletedClientIds(nextDeleted);
        setDeletedClientIds(nextDeleted);
      }

      clientsRef.current = nextList;
      saveClients(nextList);
      setClients(nextList);
      return canonical;
    },
    []
  );

  const handleDeleteClient = useCallback((clientId: string) => {
    const nextDeleted = Array.from(new Set([...deletedClientIdsRef.current, clientId]));
    deletedClientIdsRef.current = nextDeleted;
    saveDeletedClientIds(nextDeleted);
    setDeletedClientIds(nextDeleted);
    const nextClients = clientsRef.current.filter((c) => c.id !== clientId);
    clientsRef.current = nextClients;
    setClients(nextClients);
    showToast('Cliente removido do cadastro.');
  }, [showToast]);

  const handleSyncRemoteClient = useCallback((incoming: ClientRecord) => {
    if (!incoming?.id || deletedClientIdsRef.current.includes(incoming.id)) return;
    skipNextClientsPersistRef.current = true;
    setClients((prev) => {
      const existing = prev.find((c) => c.id === incoming.id);
      const next = existing
        ? prev.map((c) =>
            c.id === incoming.id ? mergeClientWithIncoming(c, incoming) : c
          )
        : [incoming, ...prev];
      clientsRef.current = next;
      saveClients(next);
      return next;
    });
  }, []);

  const handleSavePreliminaryClaim = (
    claim: ClaimRecord,
    newClient?: ClientRecord,
    options?: { autoSave?: boolean; keepModalOpen?: boolean }
  ) => {
    if (newClient) {
      handleUpsertClient(newClient);
    }
    syncPolicyDocumentToClients(claim);
    setClaims((prev) =>
      prev.some((c) => c.id === claim.id)
        ? prev.map((c) => (c.id === claim.id ? claim : c))
        : [claim, ...prev]
    );
    if (options?.keepModalOpen) {
      if (options.autoSave) {
        showToast(
          `Card ${claim.protocol} salvo automaticamente no painel para não perder este aviso.`
        );
      }
      return;
    }
    setActiveTab('dashboard');
    setSelectedClaimId(claim.id);
    showToast(
      `Comunicado preliminar ${claim.protocol} salvo (${claim.preliminaryStatus ?? 'Abertura inicial'}).`
    );
  };

  const handleLinkConversationToClaim = (
    claimId: string,
    payload: {
      whatsappPhone: string;
      whatsappAlias: string;
      relation: string;
      summaryToAppend: string;
      thirdPartyPatch?: ThirdPartyInfo;
      autoInvolvement?: AutoInvolvement;
    }
  ) => {
    const nowIso = new Date().toISOString();
    let linkedProtocol = '';
    setClaims((prev) =>
      prev.map((c) => {
        if (c.id !== claimId) return c;
        linkedProtocol = c.protocol;

        const existingContacts = Array.isArray(c.linkedWhatsappContacts)
          ? [...c.linkedWhatsappContacts]
          : [];
        const alreadyHasPhone =
          payload.whatsappPhone &&
          (phonesMatch(c.whatsappPhone, payload.whatsappPhone) ||
            phonesMatch(c.clientPhone, payload.whatsappPhone) ||
            existingContacts.some((lc) => phonesMatch(lc.phone, payload.whatsappPhone)));

        if ((payload.whatsappPhone || payload.whatsappAlias) && !alreadyHasPhone) {
          const newContact: LinkedWhatsAppContact = {
            id: `wa-${Date.now()}`,
            phone: payload.whatsappPhone,
            alias: payload.whatsappAlias || payload.whatsappPhone || 'Contato WhatsApp',
            relation: payload.relation || 'Outro',
            role: mapRelationToRole(payload.relation || 'Outro'),
            linkedAt: nowIso,
          };
          existingContacts.push(newContact);
        }

        const mergedThirdParty: ThirdPartyInfo | undefined = payload.thirdPartyPatch
          ? {
              ...(c.thirdPartyInfo ?? {}),
              ...Object.fromEntries(
                Object.entries(payload.thirdPartyPatch).filter(([, v]) => Boolean(v))
              ),
            }
          : c.thirdPartyInfo;

        const mergedThirdParties: ThirdPartyInfo[] | undefined = payload.thirdPartyPatch
          ? (() => {
              const existingList =
                Array.isArray(c.thirdParties) && c.thirdParties.length > 0
                  ? [...c.thirdParties]
                  : c.thirdPartyInfo
                  ? [{ ...c.thirdPartyInfo, id: c.thirdPartyInfo.id || 'tp-1' }]
                  : [];
              const patchPlate = payload.thirdPartyPatch.vehiclePlate?.trim().toUpperCase();
              const existingFirstPlate = existingList[0]?.vehiclePlate?.trim().toUpperCase();
              if (
                existingList.length > 0 &&
                patchPlate &&
                existingFirstPlate &&
                patchPlate !== existingFirstPlate &&
                !existingList.some((tp) => tp.vehiclePlate?.trim().toUpperCase() === patchPlate)
              ) {
                return [
                  ...existingList,
                  { ...payload.thirdPartyPatch, id: `tp-${Date.now()}` },
                ];
              }
              if (existingList.length > 0) {
                existingList[0] = {
                  ...existingList[0],
                  ...Object.fromEntries(
                    Object.entries(payload.thirdPartyPatch).filter(([, v]) => Boolean(v))
                  ),
                };
                return existingList;
              }
              return mergedThirdParty ? [{ ...mergedThirdParty, id: 'tp-1' }] : undefined;
            })()
          : c.thirdParties;

        const mergedDescription =
          payload.summaryToAppend &&
          !(c.occurrenceDescription ?? '').includes(payload.summaryToAppend)
            ? [c.occurrenceDescription, `[WhatsApp ${payload.whatsappAlias || payload.whatsappPhone}]: ${payload.summaryToAppend}`]
                .filter(Boolean)
                .join('\n')
            : c.occurrenceDescription;

        return {
          ...c,
          linkedWhatsappContacts: existingContacts,
          autoInvolvement: payload.autoInvolvement ?? c.autoInvolvement,
          thirdPartyInfo: mergedThirdParties?.[0] ?? mergedThirdParty,
          thirdParties: mergedThirdParties,
          occurrenceDescription: mergedDescription,
          history: [
            ...c.history,
            {
              id: `h-${Date.now()}`,
              timestamp: nowIso,
              action: 'Conversa do WhatsApp relacionada a este sinistro (anti-duplicidade)',
              detail: [
                payload.whatsappAlias ? `Contato: ${payload.whatsappAlias}` : '',
                payload.whatsappPhone ? `Tel: ${payload.whatsappPhone}` : '',
                payload.relation ? `Vínculo: ${payload.relation}` : '',
                payload.summaryToAppend ? `Resumo: ${payload.summaryToAppend}` : '',
              ]
                .filter(Boolean)
                .join(' · '),
              actor: 'Flow · WhatsApp Web',
            },
          ],
        };
      })
    );

    setActiveTab('dashboard');
    setSelectedClaimId(claimId);
    showToast(
      linkedProtocol
        ? `Conversa vinculada ao sinistro existente ${linkedProtocol} sem duplicar.`
        : 'Conversa vinculada ao sinistro existente.'
    );
  };

  const handleSaveClaim = (claim: ClaimRecord, isUpdate?: boolean) => {
    syncPolicyDocumentToClients(claim);
    if (isUpdate) {
      setClaims((prev) => prev.map((c) => (c.id === claim.id ? claim : c)));
      showToast(
        claim.emailSentAt
          ? `Sinistro ${claim.protocol} atualizado e e-mail disparado.`
          : `Sinistro ${claim.protocol} atualizado com sucesso.`
      );
    } else {
      setClaims((prev) => [claim, ...prev]);
      showToast(
        claim.emailSentAt
          ? `Sinistro ${claim.protocol} aberto, e-mail enviado e prazo iniciado.`
          : `Sinistro ${claim.protocol} registrado em "${claim.stage}".`
      );
    }
    setActiveTab('dashboard');
  };

  const handleUpdateClaim = (updated: ClaimRecord) => {
    syncPolicyDocumentToClients(updated);
    setClaims((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const handleMoveStage = (claimId: string, nextStage: ClaimStage) => {
    setClaims((prev) =>
      prev.map((c) => {
        if (c.id !== claimId || c.stage === nextStage) return c;
        let updated: ClaimRecord = {
          ...c,
          stage: nextStage,
          history: [
            ...c.history,
            {
              id: `h-${Date.now()}`,
              timestamp: new Date().toISOString(),
              action: `Movido para "${nextStage}"`,
              actor: 'Operador Corretora',
            },
          ],
        };
        if (nextStage === 'Pagamento efetivado ou encerrado') {
          updated = cancelFutureAlertsOnFinalize(
            updated,
            'Sinistro movido para Pagamento efetivado ou encerrado'
          );
        }
        return updated;
      })
    );
    showToast(`Etapa atualizada para "${nextStage}".`);
  };

  const handleDeleteClaim = (claimId: string) => {
    const nextDeleted = Array.from(new Set([...deletedClaimIdsRef.current, claimId]));
    deletedClaimIdsRef.current = nextDeleted;
    saveDeletedClaimIds(nextDeleted);
    setDeletedClaimIds(nextDeleted);
    setClaims((prev) => prev.filter((c) => c.id !== claimId));
    showToast('Sinistro excluído permanentemente.');
  };

  const handlePurgeTestClaims = () => {
    const testIds = claims.filter((c) => isSeedTestClaim(c)).map((c) => c.id);
    if (testIds.length === 0) return;
    const nextDeleted = Array.from(new Set([...deletedClaimIdsRef.current, ...testIds]));
    deletedClaimIdsRef.current = nextDeleted;
    saveDeletedClaimIds(nextDeleted);
    setDeletedClaimIds(nextDeleted);
    setClaims((prev) => prev.filter((c) => !isSeedTestClaim(c)));
    showToast(`${testIds.length} sinistro(s) de teste removido(s) permanentemente.`);
  };

  const handleResetDefaults = () => {
    const fresh = resetAllStorage();
    deletedClaimIdsRef.current = [];
    setDeletedClaimIds([]);
    deletedClientIdsRef.current = [];
    setDeletedClientIds([]);
    const nowIso = new Date().toISOString();
    void fetch('/api/state/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        claims: fresh.claims,
        deletedIds: [],
        updatedAt: nowIso,
        resetDeleted: true,
      }),
    }).catch(() => {});
    void fetch('/api/state/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clients: fresh.clients,
        deletedIds: [],
        updatedAt: nowIso,
        resetDeleted: true,
      }),
    }).catch(() => {});
    setClaims(fresh.claims);
    setRules(fresh.rules);
    setPolicyTypes(fresh.policyTypes);
    clientsRef.current = fresh.clients;
    setClients(fresh.clients);
    setRepairShops(fresh.shops);
    setTemplates(fresh.templates);
    setAutoDeclarationProfiles(fresh.autoDeclarationProfiles);
    showToast('Dados iniciais de exemplo restaurados.');
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        agendaUrgentCount={agendaSnapshot.urgentCount}
        clients={clients}
        onSimulateWhatsAppOpen={handleSimulateWhatsAppOpen}
        workspaceUserEmail={workspaceUser?.email ?? null}
        workspaceToken={workspaceToken}
        isSyncingDrive={isSyncingDrive}
        onSignInWorkspace={handleSignInWorkspace}
        onSignOutWorkspace={handleSignOutWorkspace}
        onRequestDriveSave={() => setDriveConfirmAction('save')}
        onRequestDriveLoad={() => setDriveConfirmAction('load')}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary CTA on right */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Abrir menu lateral"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 hidden sm:inline">Dilamar Corretora</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-slate-500 hidden sm:inline">Sinistros</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleOpenNewClaim(null)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Abrir Sinistro</span>
          </button>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1600px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              claims={claims}
              policyTypes={policyTypes}
              workflowConfig={workflowConfig}
              agendaUrgentCount={agendaSnapshot.urgentCount}
              onSelectClaim={(claim) => handleOpenClaimDrawer(claim.id, 'overview')}
              onMoveStage={handleMoveStage}
              onOpenNewClaim={() => handleOpenNewClaim(null)}
              onOpenFlowIntake={() => handleOpenFlowIntake(null)}
              onOpenAgenda={() => setActiveTab('agenda')}
              onPurgeTestClaims={handlePurgeTestClaims}
            />
          )}

          {activeTab === 'crisis-openings' && (
            <CrisisOpeningsView
              claims={claims}
              clients={clients}
              rules={rules}
              policyTypes={policyTypes}
              workflowConfig={workflowConfig}
              workspaceUserEmail={workspaceUser?.email ?? null}
              onCreateClaim={(claim) => {
                syncPolicyDocumentToClients(claim);
                setClaims((prev) =>
                  prev.some((c) => c.id === claim.id)
                    ? prev.map((c) => (c.id === claim.id ? claim : c))
                    : [claim, ...prev]
                );
              }}
              onUpdateClaim={handleUpdateClaim}
              onSyncRemoteClaim={(claim) => {
                skipNextClaimsPersistRef.current = true;
                setClaims((prev) => {
                  const next = prev.some((c) => c.id === claim.id)
                    ? prev.map((c) => (c.id === claim.id ? claim : c))
                    : [claim, ...prev];
                  saveClaims(next);
                  return next;
                });
              }}
              onUpsertClient={handleUpsertClient}
              onSyncRemoteClient={handleSyncRemoteClient}
              onSelectClaim={(claim, tab = 'overview') => handleOpenClaimDrawer(claim.id, tab)}
              onOpenDashboard={() => setActiveTab('dashboard')}
              onOpenAgenda={() => setActiveTab('agenda')}
              onNotify={showToast}
            />
          )}

          {activeTab === 'agenda' && (
            <AgendaView
              claims={claims}
              config={workflowConfig}
              policyTypes={policyTypes}
              onUpdateClaim={handleUpdateClaim}
              onSelectClaim={(claim, tab = 'workflow') => handleOpenClaimDrawer(claim.id, tab)}
              onOpenWorkflowSettings={() => {
                setAdminSectionRequest((prev) => ({
                  section: 'workflow-automation',
                  nonce: prev.nonce + 1,
                }));
                setActiveTab('admin');
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              claims={claims}
              policyTypes={policyTypes}
              workflowConfig={workflowConfig}
              repairShops={repairShops}
              onSelectClaim={(claim) => handleOpenClaimDrawer(claim.id, 'overview')}
              onNotify={showToast}
            />
          )}

          {activeTab === 'emails' && (
            <EmailCenterView
              claims={claims}
              rules={rules}
              workspaceUserEmail={workspaceUser?.email ?? null}
              workspaceToken={workspaceToken}
              outlookSession={outlookSession}
              corpMailConfig={corpMailConfig}
              onSignInWorkspace={handleSignInWorkspace}
              onSignOutWorkspace={handleSignOutWorkspace}
              onSignInOutlook={handleSignInOutlook}
              onSignOutOutlook={handleSignOutOutlook}
              onOpenEmailSettings={() => {
                setAdminSectionRequest((prev) => ({ section: 'emails', nonce: prev.nonce + 1 }));
                setActiveTab('admin');
              }}
              onLinkEmailToClaim={handleLinkEmailToClaim}
              onUnlinkEmailFromClaim={handleUnlinkEmailFromClaim}
              onSelectClaim={(claim) => setSelectedClaimId(claim.id)}
              onUpdateClaim={handleUpdateClaim}
              onOpenClaimFromEmail={handleOpenClaimFromEmail}
              onNotify={showToast}
            />
          )}

          {activeTab === 'pdf-reader' && (
            <PdfReaderView
              onUseExtractedData={(prefill) => {
                handleOpenNewClaim(prefill);
              }}
            />
          )}

          {activeTab === 'admin' && (
            <AdminConfigView
              initialSection={adminSectionRequest.section}
              initialSectionNonce={adminSectionRequest.nonce}
              rules={rules}
              onSaveRules={setRules}
              policyTypes={policyTypes}
              onSavePolicyTypes={setPolicyTypes}
              shops={repairShops}
              onSaveShops={setRepairShops}
              clients={clients}
              onSaveClients={setClients}
              onDeleteClient={handleDeleteClient}
              templates={templates}
              onSaveTemplates={setTemplates}
              flowQuestionsConfig={flowQuestionsConfig}
              onSaveFlowQuestionsConfig={handleSaveFlowQuestionsConfig}
              workflowConfig={workflowConfig}
              onSaveWorkflowConfig={handleSaveWorkflowConfig}
              emlConfig={emlConfig}
              onSaveEmlConfig={handleSaveEmlConfig}
              autoDeclarationProfiles={autoDeclarationProfiles}
              onSaveAutoDeclarationProfiles={handleSaveAutoDeclarationProfiles}
              onResetDefaults={handleResetDefaults}
              corpMailConfig={corpMailConfig}
              onCorpMailConfigChange={setCorpMailConfig}
              workspaceUserEmail={workspaceUser?.email ?? null}
              workspaceToken={workspaceToken}
              outlookSession={outlookSession}
              onSignInWorkspace={handleSignInWorkspace}
              onSignOutWorkspace={handleSignOutWorkspace}
              onSignInOutlook={handleSignInOutlook}
              onSignOutOutlook={handleSignOutOutlook}
              onNotify={showToast}
            />
          )}

          {activeTab === 'extensions' && (
            <ExtensionBlueprintView
              activeClaimsCount={claims.filter(isClaimActive).length}
              onForceSync={() => syncActiveClaimsToBridge(claims)}
            />
          )}

          {activeTab === 'archiver' && (
            <ArchiverView
              onForceSync={() => syncActiveClaimsToBridge(claims)}
              onNotify={showToast}
            />
          )}

          {activeTab === 'backup' && (
            <BackupManagerView
              bundle={currentBundle}
              autoConfig={autoBackupConfig}
              onUpdateAutoConfig={handleUpdateAutoBackupConfig}
              snapshots={backupSnapshots}
              loadingSnapshots={loadingSnapshots}
              isRunningBackup={isRunningBackup}
              nextAutoBackupIso={nextAutoBackupIso}
              isGoogleDriveConnected={Boolean(workspaceToken && workspaceUser)}
              onRefreshSnapshots={refreshBackupSnapshots}
              onCreateSnapshotNow={(trigger, alsoDownload) =>
                runBackupSnapshot(trigger, { alsoDownload })
              }
              onDeleteSnapshot={handleDeleteBackupSnapshot}
              onApplyImport={handleApplyBackupImport}
              onShowToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Quick Flow Intake Modal (Comunicado Rápido) */}
      <FlowIntakeModal
        isOpen={flowModalOpen}
        draft={flowDraft}
        clients={clients}
        claims={claims}
        rules={rules}
        policyTypes={policyTypes}
        flowQuestionsConfig={flowQuestionsConfig}
        onClose={() => setFlowModalOpen(false)}
        onSavePreliminaryClaim={handleSavePreliminaryClaim}
        onUpsertClient={handleUpsertClient}
        onDiscardAutoSavedClaim={handleDeleteClaim}
        onLinkToExistingClaim={handleLinkConversationToClaim}
        onOpenFullClaimScreen={(prefill) => {
          setFlowModalOpen(false);
          handleOpenNewClaim(prefill);
        }}
        onOpenFlowQuestionsSettings={() => {
          setAdminSectionRequest((prev) => ({ section: 'flow-questions', nonce: prev.nonce + 1 }));
          setActiveTab('admin');
        }}
        onNotify={showToast}
      />

      {/* Claim Opening & Email Dispatch Modal */}
      <OpenClaimModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        prefill={modalPrefill}
        claims={claims}
        clients={clients}
        onUpsertClient={handleUpsertClient}
        rules={rules}
        onSaveRules={setRules}
        policyTypes={policyTypes}
        onSavePolicyTypes={setPolicyTypes}
        repairShops={repairShops}
        onQuickCreateShop={(newShop) => {
          setRepairShops((prev) => {
            if (prev.some((s) => s.id === newShop.id)) return prev;
            return [...prev, newShop];
          });
          showToast(`Oficina "${newShop.name}" cadastrada e selecionada.`);
        }}
        templates={templates}
        autoDeclarationProfiles={autoDeclarationProfiles}
        workflowConfig={workflowConfig}
        emlConfig={emlConfig}
        workspaceToken={workspaceToken}
        outlookSession={outlookSession}
        corpMailConfig={corpMailConfig}
        onRequireWorkspaceLogin={handleRequireWorkspaceLogin}
        onSignInOutlook={handleSignInOutlook}
        onSaveClaim={handleSaveClaim}
        onOpenEmlSettings={() => {
          setAdminSectionRequest((prev) => ({ section: 'eml-pattern', nonce: prev.nonce + 1 }));
          setActiveTab('admin');
        }}
        onOpenAutoDeclarationSettings={() => {
          setModalOpen(false);
          setAdminSectionRequest((prev) => ({
            section: 'auto-declarations',
            nonce: prev.nonce + 1,
          }));
          setActiveTab('admin');
        }}
        onNotify={showToast}
      />

      {/* Claim Details Slide-Over */}
      <ClaimDetailDrawer
        claim={selectedClaim}
        initialTab={drawerInitialTab}
        rules={rules}
        allClaims={claims}
        onSaveRules={setRules}
        onNotify={showToast}
        policyTypes={policyTypes}
        repairShops={repairShops}
        onQuickCreateShop={(newShop) => {
          setRepairShops((prev) => {
            if (prev.some((s) => s.id === newShop.id)) return prev;
            return [...prev, newShop];
          });
          showToast(`Oficina "${newShop.name}" cadastrada e selecionada.`);
        }}
        templates={templates}
        autoDeclarationProfiles={autoDeclarationProfiles}
        workflowConfig={workflowConfig}
        emlConfig={emlConfig}
        workspaceUserEmail={workspaceUser?.email ?? null}
        workspaceToken={workspaceToken}
        outlookSession={outlookSession}
        corpMailConfig={corpMailConfig}
        onRequireWorkspaceLogin={handleRequireWorkspaceLogin}
        onSignInOutlook={handleSignInOutlook}
        onClose={() => setSelectedClaimId(null)}
        onUpdateClaim={handleUpdateClaim}
        onDeleteClaim={handleDeleteClaim}
        onDispatchEmailForClaim={(claim) => {
          setSelectedClaimId(null);
          handleOpenNewClaim({ existingClaimToDispatch: claim });
        }}
        onEditInFullModal={(claim) => {
          setSelectedClaimId(null);
          handleOpenNewClaim({ existingClaimToEdit: claim });
        }}
        onLinkEmailToClaim={handleLinkEmailToClaim}
        onUnlinkEmailFromClaim={handleUnlinkEmailFromClaim}
        onOpenEmailCenter={() => setActiveTab('emails')}
        onOpenWorkflowSettings={() => {
          setSelectedClaimId(null);
          setAdminSectionRequest((prev) => ({
            section: 'workflow-automation',
            nonce: prev.nonce + 1,
          }));
          setActiveTab('admin');
        }}
      />

      {/* Explicit Confirmation Modal for Google Drive Sync */}
      {driveConfirmAction && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => !isSyncingDrive && setDriveConfirmAction(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-blue-700 shrink-0" />
                <h3 className="font-display font-bold text-sm text-slate-900">
                  {driveConfirmAction === 'save'
                    ? 'Confirmar salvamento no Google Drive'
                    : 'Confirmar carregamento do Google Drive'}
                </h3>
              </div>
              <button
                type="button"
                disabled={isSyncingDrive}
                onClick={() => setDriveConfirmAction(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {driveConfirmAction === 'save' ? (
                <>
                  Esta ação enviará e atualizará o arquivo{' '}
                  <strong className="font-mono text-slate-900">
                    Sinistros / _Sistema_SinistroFlow / sinistroflow_estado.json
                  </strong>{' '}
                  no seu Google Drive com todos os sinistros, clientes, regras e modelos PDF
                  cadastrados.
                </>
              ) : (
                <>
                  Esta ação buscará o arquivo{' '}
                  <strong className="font-mono text-slate-900">
                    Sinistros / _Sistema_SinistroFlow / sinistroflow_estado.json
                  </strong>{' '}
                  no seu Google Drive e substituirá os dados atuais desta sessão pelos dados salvos
                  na nuvem.
                </>
              )}
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isSyncingDrive}
                onClick={() => setDriveConfirmAction(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSyncingDrive}
                onClick={handleExecuteDriveSync}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
              >
                {isSyncingDrive
                  ? 'Sincronizando...'
                  : driveConfirmAction === 'save'
                  ? 'Confirmar e Salvar'
                  : 'Confirmar e Carregar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Toast Confirmation */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-md shadow-lg border border-slate-700"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
