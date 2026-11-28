import { useCallback, useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  FolderOpen,
  Download,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  FolderSearch,
  Copy,
  Check,
  FileText,
  Image as ImageIcon,
  Film,
  Mic,
  HardDrive,
  RotateCcw,
  ShieldCheck,
  Package,
  Clock,
  Terminal,
} from 'lucide-react';
import {
  DEFAULT_ARCHIVER_CONFIG,
  formatBytesCompact,
  formatIsoDateTimeBR,
  formatPhoneFriendly,
  sendArchiverBridgeRequest,
  type ArchiverCategory,
  type ArchiverClientSummary,
  type ArchiverConfig,
  type ArchiverFileRecord,
  type ArchiverLocalPendingItem,
  type ArchiverStateResponse,
  type ArchiverStats,
  type ArchiverTypesConfig,
} from '../utils/archiverBridge';
import {
  getWindowsArchiverFiles,
  WINDOWS_ARCHIVER_HOST_NAME,
  WINDOWS_ARCHIVER_VERSION,
  type WindowsArchiverBundleFiles,
} from '../data/windowsArchiverBlueprint';
import { getChromeExtensionFiles } from '../data/moduleBlueprints';
import { EXTENSION_VERSION } from '../data/extension/sharedBlueprints';

type ArchiverSubTab = 'clients' | 'history' | 'errors' | 'setup';

interface ArchiverViewProps {
  onForceSync: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const LOCAL_CONFIG_STORAGE_KEY = 'sinistroflow_archiver_config_v1';

function loadFallbackConfig(): ArchiverConfig {
  try {
    const raw = localStorage.getItem(LOCAL_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_ARCHIVER_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ArchiverConfig>;
    return {
      enabled: parsed.enabled !== false,
      destinationDir:
        typeof parsed.destinationDir === 'string' && parsed.destinationDir.trim()
          ? parsed.destinationDir.trim()
          : DEFAULT_ARCHIVER_CONFIG.destinationDir,
      types: {
        documents: parsed.types?.documents !== false,
        images: parsed.types?.images !== false,
        videos: parsed.types?.videos !== false,
        audios: parsed.types?.audios !== false,
      },
    };
  } catch {
    return DEFAULT_ARCHIVER_CONFIG;
  }
}

async function generateExtensionIconPng(size: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexto 2D indisponível.');

  const radius = Math.max(2, Math.round(size * 0.2));
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fill();

  const stripeHeight = Math.max(2, Math.round(size * 0.14));
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(
    Math.round(size * 0.18),
    size - stripeHeight - Math.round(size * 0.12),
    Math.round(size * 0.64),
    stripeHeight
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(size * 0.44)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SF', size / 2, size * 0.46);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Falha ao gerar PNG.'));
    }, 'image/png');
  });
}

const FILE_TYPE_OPTIONS: Array<{
  key: keyof ArchiverTypesConfig;
  label: string;
  folder: ArchiverCategory;
  icon: typeof FileText;
}> = [
  { key: 'documents', label: 'Documentos / PDFs', folder: 'Documentos', icon: FileText },
  { key: 'images', label: 'Imagens / Fotos', folder: 'Imagens', icon: ImageIcon },
  { key: 'videos', label: 'Vídeos', folder: 'Vídeos', icon: Film },
  { key: 'audios', label: 'Áudios', folder: 'Áudios', icon: Mic },
];

const WINDOWS_FILE_KEYS: Array<keyof WindowsArchiverBundleFiles> = [
  'Instalar_Arquivador_SinistroFlow.bat',
  'LEIA-ME_INSTALACAO.txt',
  'SinistroFlowArchiver.cs',
];

export function ArchiverView({ onForceSync, onNotify }: ArchiverViewProps) {
  const [subTab, setSubTab] = useState<ArchiverSubTab>('clients');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [extensionConnected, setExtensionConnected] = useState(false);
  const [extensionVersion, setExtensionVersion] = useState<string>('');
  const [extensionId, setExtensionId] = useState<string>('');
  const [hostConnected, setHostConnected] = useState(false);
  const [hostError, setHostError] = useState<string>('');
  const [runtimeLabel, setRuntimeLabel] = useState<string>('');
  const [destinationWritable, setDestinationWritable] = useState<boolean>(false);

  const [config, setConfig] = useState<ArchiverConfig>(() => loadFallbackConfig());
  const [destDraft, setDestDraft] = useState<string>(() => loadFallbackConfig().destinationDir);
  const [savingDest, setSavingDest] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);

  const [stats, setStats] = useState<ArchiverStats | null>(null);
  const [localPending, setLocalPending] = useState<ArchiverLocalPendingItem[]>([]);
  const [queueStatus, setQueueStatus] = useState<ArchiverStateResponse['queueStatus']>(undefined);

  const [clients, setClients] = useState<ArchiverClientSummary[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClientPhone, setSelectedClientPhone] = useState<string>('');

  const [history, setHistory] = useState<ArchiverFileRecord[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyCategory, setHistoryCategory] = useState<'all' | ArchiverCategory>('all');
  const [historyStatus, setHistoryStatus] = useState<'all' | 'saved' | 'duplicate' | 'error' | 'pending'>('all');

  const [errorRecords, setErrorRecords] = useState<ArchiverFileRecord[]>([]);
  const [retryingErrors, setRetryingErrors] = useState(false);
  const [runningCatchup, setRunningCatchup] = useState(false);
  const [downloadingWindowsZip, setDownloadingWindowsZip] = useState(false);
  const [downloadingExtZip, setDownloadingExtZip] = useState(false);
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [previewScript, setPreviewScript] = useState<keyof WindowsArchiverBundleFiles>(
    'Instalar_Arquivador_SinistroFlow.bat'
  );

  const windowsFiles = useMemo(() => getWindowsArchiverFiles(), []);

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedText(key);
      setTimeout(() => setCopiedText(null), 1800);
    } catch {
      onNotify('Não foi possível copiar para a área de transferência.');
    }
  };

  const fetchAllData = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const stateRes = await sendArchiverBridgeRequest<ArchiverStateResponse>(
        'GET_STATE',
        {},
        4500
      );

      if (stateRes.unauthorizedOrigin) {
        setExtensionConnected(false);
        setHostConnected(false);
        setHostError(
          stateRes.error ||
            'Esta origem ainda não foi autorizada na extensão SinistroFlow. Abra o ícone da extensão no Chrome e clique em "Autorizar aba atual", depois clique em Atualizar.'
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (stateRes.bridgeTimeout || !stateRes.extensionConnected) {
        setExtensionConnected(false);
        setHostConnected(false);
        setHostError(
          stateRes.error ||
            `Extensão SinistroFlow Mini CRM v${EXTENSION_VERSION} não detectada nesta aba.`
        );
        setLoading(false);
        setRefreshing(false);
        return;
      }

      setExtensionConnected(true);
      setExtensionVersion(stateRes.extensionVersion || EXTENSION_VERSION);
      setExtensionId(stateRes.extensionId || '');
      setHostConnected(Boolean(stateRes.hostConnected));
      setHostError(stateRes.hostError || '');
      const rt = stateRes.runtimeLabel || stateRes.pythonVersion || '';
      setRuntimeLabel(rt && /^\d+\./.test(rt) ? `Python ${rt}` : rt);
      setDestinationWritable(Boolean(stateRes.destinationWritable));
      setQueueStatus(stateRes.queueStatus);
      setLocalPending(Array.isArray(stateRes.localPending) ? stateRes.localPending : []);

      if (stateRes.config) {
        setConfig(stateRes.config);
        setDestDraft(stateRes.config.destinationDir || DEFAULT_ARCHIVER_CONFIG.destinationDir);
        try {
          localStorage.setItem(LOCAL_CONFIG_STORAGE_KEY, JSON.stringify(stateRes.config));
        } catch {
          // ignore
        }
      }
      if (stateRes.stats) {
        setStats(stateRes.stats);
      }

      if (stateRes.hostConnected) {
        const [clientsRes, historyRes, errRes, pendRes] = await Promise.all([
          sendArchiverBridgeRequest<{ clients?: ArchiverClientSummary[] }>(
            'QUERY_CLIENTS',
            { search: '', limit: 250 },
            5000
          ),
          sendArchiverBridgeRequest<{ items?: ArchiverFileRecord[] }>(
            'QUERY_HISTORY',
            { limit: 250 },
            5000
          ),
          sendArchiverBridgeRequest<{ items?: ArchiverFileRecord[] }>(
            'QUERY_HISTORY',
            { status: 'error', limit: 150 },
            5000
          ),
          sendArchiverBridgeRequest<{ items?: ArchiverFileRecord[] }>(
            'QUERY_HISTORY',
            { status: 'pending', limit: 150 },
            5000
          ),
        ]);

        if (clientsRes.ok && Array.isArray(clientsRes.clients)) {
          setClients(clientsRes.clients);
        }
        if (historyRes.ok && Array.isArray(historyRes.items)) {
          setHistory(historyRes.items);
        }
        const combinedIssues: ArchiverFileRecord[] = [
          ...(errRes.ok && Array.isArray(errRes.items) ? errRes.items : []),
          ...(pendRes.ok && Array.isArray(pendRes.items) ? pendRes.items : []),
        ];
        setErrorRecords(combinedIssues);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllData(false);
    const id = window.setInterval(() => {
      if (!document.hidden) void fetchAllData(true);
    }, 15000);
    return () => window.clearInterval(id);
  }, [fetchAllData]);

  const persistConfig = async (nextCfg: ArchiverConfig, feedbackMsg?: string) => {
    setConfig(nextCfg);
    try {
      localStorage.setItem(LOCAL_CONFIG_STORAGE_KEY, JSON.stringify(nextCfg));
    } catch {
      // ignore
    }
    if (!extensionConnected) {
      if (feedbackMsg) onNotify(`${feedbackMsg} (será aplicado assim que a extensão v${EXTENSION_VERSION} conectar)`);
      return;
    }
    const res = await sendArchiverBridgeRequest<{ config?: ArchiverConfig; hostError?: string }>(
      'UPDATE_CONFIG',
      { config: nextCfg },
      5000
    );
    if (res.ok) {
      if (res.config) {
        setConfig(res.config);
        setDestDraft(res.config.destinationDir);
      }
      if (feedbackMsg) onNotify(feedbackMsg);
    } else {
      onNotify(res.error || 'Falha ao salvar configuração do arquivador.');
    }
  };

  const handleToggleEnabled = () => {
    const next = { ...config, enabled: !config.enabled };
    void persistConfig(
      next,
      next.enabled
        ? 'Arquivamento automático ativado no WhatsApp Web.'
        : 'Arquivamento automático pausado.'
    );
  };

  const handleToggleType = (key: keyof ArchiverTypesConfig) => {
    const next: ArchiverConfig = {
      ...config,
      types: {
        ...config.types,
        [key]: !config.types[key],
      },
    };
    void persistConfig(next, 'Tipos de arquivos atualizados.');
  };

  const handleSaveDestinationDir = async () => {
    const clean = destDraft.trim();
    if (!clean) {
      onNotify('Informe o caminho completo da pasta (ex: D:\\ARQUIVOS_WHATSAPP).');
      return;
    }
    setSavingDest(true);
    try {
      const next = { ...config, destinationDir: clean };
      await persistConfig(next, `Pasta de destino definida para ${clean}`);
      await fetchAllData(true);
    } finally {
      setSavingDest(false);
    }
  };

  const handlePickWindowsFolder = async () => {
    if (!extensionConnected || !hostConnected) {
      onNotify('Instale e conecte o auxiliar Windows primeiro para abrir o seletor de pastas.');
      setSubTab('setup');
      return;
    }
    setPickingFolder(true);
    try {
      const res = await sendArchiverBridgeRequest<{
        destinationDir?: string;
        cancelled?: boolean;
      }>('PICK_FOLDER', {}, 60000);
      if (res.ok && res.destinationDir) {
        setDestDraft(res.destinationDir);
        setConfig((prev) => ({ ...prev, destinationDir: res.destinationDir! }));
        onNotify(`Pasta de destino alterada para ${res.destinationDir}`);
        await fetchAllData(true);
      } else if (!res.cancelled) {
        onNotify(res.error || 'Não foi possível abrir o seletor de pastas do Windows.');
      }
    } finally {
      setPickingFolder(false);
    }
  };

  const handleOpenFolderInWindows = async (opts: { path?: string; folderSlug?: string }) => {
    if (!extensionConnected || !hostConnected) {
      onNotify('Auxiliar Windows desconectado.');
      return;
    }
    const res = await sendArchiverBridgeRequest('OPEN_FOLDER', opts, 5000);
    if (!res.ok) {
      onNotify(res.error || 'Não foi possível abrir a pasta no Windows.');
    }
  };

  const handleRunCatchupScan = async () => {
    if (!extensionConnected) {
      onNotify(`Atualize a extensão Chrome para v${EXTENSION_VERSION} primeiro.`);
      return;
    }
    setRunningCatchup(true);
    try {
      const res = await sendArchiverBridgeRequest<{ queued?: number }>('RUN_CATCHUP', {}, 8000);
      if (res.ok) {
        onNotify(
          typeof res.queued === 'number' && res.queued > 0
            ? `Varredura concluída: ${res.queued} arquivo(s) pendente(s) adicionado(s) à fila.`
            : 'Varredura disparada no WhatsApp Web. Novos arquivos pendentes serão arquivados em fila.'
        );
        setTimeout(() => void fetchAllData(true), 1800);
      } else {
        onNotify(res.error || 'Abra a aba do WhatsApp Web para executar a varredura.');
      }
    } finally {
      setRunningCatchup(false);
    }
  };

  const handleRetryErrors = async () => {
    if (!extensionConnected) {
      onNotify('Extensão não conectada.');
      return;
    }
    setRetryingErrors(true);
    try {
      const msgIds = Array.from(
        new Set([
          ...errorRecords.map((r) => r.msgId),
          ...localPending.map((p) => p.msgId),
        ])
      ).filter(Boolean);
      const res = await sendArchiverBridgeRequest<{ requeued?: number }>(
        'RETRY_ERRORS',
        { msgIds },
        8000
      );
      if (res.ok) {
        onNotify(
          `Reprocessamento iniciado no WhatsApp Web (${res.requeued ?? msgIds.length} item(ns)).`
        );
        setTimeout(() => void fetchAllData(true), 2000);
      } else {
        onNotify(res.error || 'Abra o WhatsApp Web para reprocessar pendentes e erros.');
      }
    } finally {
      setRetryingErrors(false);
    }
  };

  const handleExportCsv = async () => {
    if (!extensionConnected || !hostConnected) {
      onNotify('Conecte o auxiliar Windows para exportar o histórico em CSV.');
      return;
    }
    const res = await sendArchiverBridgeRequest<{ csvText?: string; csvPath?: string }>(
      'EXPORT_CSV',
      {},
      8000
    );
    if (!res.ok || !res.csvText) {
      onNotify(res.error || 'Falha ao exportar CSV.');
      return;
    }
    const blob = new Blob(['\ufeff' + res.csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arquivador-whatsapp-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify(
      res.csvPath
        ? `CSV exportado e atualizado em ${res.csvPath}`
        : 'Relatório CSV exportado com sucesso.'
    );
  };

  const handleDownloadWindowsZip = async () => {
    setDownloadingWindowsZip(true);
    try {
      const zip = new JSZip();
      (Object.entries(windowsFiles) as Array<[string, string]>).forEach(([name, content]) => {
        const isBat = name.endsWith('.bat');
        const normalized = isBat ? content.replace(/\r?\n/g, '\r\n') : content;
        zip.file(name, normalized);
      });
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sinistroflow-arquivador-windows.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(
        `Instalador Visual Windows v${WINDOWS_ARCHIVER_VERSION} (Sem Python) baixado! Abra o ZIP e dê duplo clique em Instalar_Arquivador_SinistroFlow.bat.`
      );
    } finally {
      setDownloadingWindowsZip(false);
    }
  };

  const handleDownloadExtensionZip = async () => {
    setDownloadingExtZip(true);
    try {
      await onForceSync();
      const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
      const extFiles = getChromeExtensionFiles(origin);
      const zip = new JSZip();
      (Object.entries(extFiles) as Array<[string, string]>).forEach(([name, content]) => {
        zip.file(name, content);
      });
      const [icon16, icon48, icon128] = await Promise.all([
        generateExtensionIconPng(16),
        generateExtensionIconPng(48),
        generateExtensionIconPng(128),
      ]);
      zip.file('icons/icon-16.png', icon16);
      zip.file('icons/icon-48.png', icon48);
      zip.file('icons/icon-128.png', icon128);

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sinistroflow-extensao-whatsapp.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Extensão SinistroFlow v${EXTENSION_VERSION} baixada! Extraia e recarregue em chrome://extensions.`);
    } finally {
      setDownloadingExtZip(false);
    }
  };

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.phoneKey.toLowerCase().includes(q) ||
        c.folderSlug.toLowerCase().includes(q)
    );
  }, [clients, clientSearch]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((item) => {
      if (selectedClientPhone && item.phoneKey !== selectedClientPhone) return false;
      if (historyCategory !== 'all' && item.category !== historyCategory) return false;
      if (historyStatus !== 'all' && item.status !== historyStatus) return false;
      if (q) {
        const hay = `${item.clientName} ${item.phoneKey} ${item.originalFilename} ${item.savedFilename}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [history, selectedClientPhone, historyCategory, historyStatus, historySearch]);

  const totalPendingCount = (stats?.pendingCount ?? 0) + localPending.length;
  const totalErrorsCount = stats?.errorsCount ?? errorRecords.filter((e) => e.status === 'error').length;
  const currentYear = new Date().getFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);
  const previewPath = `${(config.destinationDir || DEFAULT_ARCHIVER_CONFIG.destinationDir).replace(/[\\/]+$/, '')}\\${currentYear}\\Nome do cliente - 11999998888\\${todayIso}\\Documentos`;

  return (
    <div className="space-y-6">
      {/* Top Operational Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1">
            <h2 className="font-display font-bold text-lg text-slate-900">
              Arquivador Automático WhatsApp
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Salva automaticamente PDFs, documentos, imagens, vídeos e áudios recebidos de conversas
              individuais direto no seu computador Windows — 100% local, sem nuvem e sem misturar clientes.
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-xs text-slate-500">
              <span className={extensionConnected ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                {extensionConnected
                  ? `Extensão conectada (v${extensionVersion || EXTENSION_VERSION})`
                  : `Extensão v${EXTENSION_VERSION} não detectada`}
              </span>
              <span aria-hidden="true">·</span>
              <span className={hostConnected ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                {hostConnected
                  ? `Auxiliar Windows conectado (${runtimeLabel || 'Nativo .NET'})`
                  : 'Auxiliar Windows não conectado'}
              </span>
              {queueStatus && (queueStatus.queuedCount > 0 || queueStatus.active) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700 font-medium tabular-nums">
                    {queueStatus.pausedByAudio
                      ? `Fila pausada durante áudio (${queueStatus.queuedCount} aguardando)`
                      : `Arquivando: ${queueStatus.currentFilename || 'em andamento'} (${queueStatus.queuedCount} na fila)`}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleEnabled}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                config.enabled
                  ? 'bg-emerald-700 border-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span>{config.enabled ? 'Arquivamento Ativo' : 'Arquivamento Pausado'}</span>
            </button>

            <button
              type="button"
              onClick={handleRunCatchupScan}
              disabled={runningCatchup || !extensionConnected}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FolderSearch className="w-3.5 h-3.5" />
              <span>{runningCatchup ? 'Varrendo...' : 'Varredura agora'}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchAllData(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadWindowsZip}
              disabled={downloadingWindowsZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingWindowsZip ? 'Empacotando...' : 'Baixar Instalador Windows'}</span>
            </button>
          </div>
        </div>

        {/* Connection guidance when extension or Windows host is not ready yet */}
        {!loading && (!extensionConnected || !hostConnected) && (
          <div className="bg-slate-50 border border-slate-200 rounded-md p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-900">
                {!extensionConnected
                  ? `Atualize ou autorize a extensão Chrome (v${EXTENSION_VERSION}) para ativar o Arquivador`
                  : 'Instale o programa auxiliar local no Windows para gravar direto em D:\\ARQUIVOS_WHATSAPP'}
              </p>
              <p className="text-xs text-slate-600 leading-relaxed">
                {hostError ||
                  'Baixe o Instalador Visual Windows v2.0.0 (zero Python, detecta o ID do Chrome automaticamente) e dê duplo clique em Instalar_Arquivador_SinistroFlow.bat.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadExtensionZip}
                disabled={downloadingExtZip}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Package className="w-3.5 h-3.5" />
                <span>{downloadingExtZip ? 'Gerando...' : `Baixar Extensão v${EXTENSION_VERSION}`}</span>
              </button>
              <button
                type="button"
                onClick={() => setSubTab('setup')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap shrink-0"
              >
                <Terminal className="w-3.5 h-3.5" />
                <span>Ver passo a passo</span>
              </button>
            </div>
          </div>
        )}

        {/* Destination Folder & File Type Controls */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7 space-y-2">
            <label
              htmlFor="sf-archiver-dest"
              className="block text-xs font-semibold text-slate-800"
            >
              Pasta de destino no Windows (independente das pastas oficiais de sinistros)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="sf-archiver-dest"
                type="text"
                value={destDraft}
                onChange={(e) => setDestDraft(e.target.value)}
                placeholder="D:\ARQUIVOS_WHATSAPP"
                className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={handleSaveDestinationDir}
                disabled={savingDest}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {savingDest ? 'Salvando...' : 'Salvar pasta'}
              </button>
              <button
                type="button"
                onClick={handlePickWindowsFolder}
                disabled={pickingFolder}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>{pickingFolder ? 'Aguardando Windows...' : 'Escolher pasta'}</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 font-mono truncate" title={previewPath}>
              Estrutura gerada: {previewPath}
            </p>
          </div>

          <div className="xl:col-span-5 space-y-2">
            <span className="block text-xs font-semibold text-slate-800">
              Tipos de arquivos recebidos para baixar automaticamente
            </span>
            <div className="grid grid-cols-2 gap-2">
              {FILE_TYPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = config.types[opt.key];
                const count = stats?.byCategory?.[opt.folder] ?? 0;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleToggleType(opt.key)}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md border text-xs font-medium transition-colors text-left ${
                      active
                        ? 'bg-blue-50 border-blue-300 text-blue-900'
                        : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums shrink-0">
                      {active ? count : 'Off'}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500">
              Conversas individuais apenas · Grupos e contatos ignorados não são baixados · Pausa automática durante áudios.
            </p>
          </div>
        </div>
      </div>

      {/* 5-Column Tabular KPI Strip (Flat Single-Elevation) */}
      <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Arquivos baixados</div>
          <div className="mt-1 font-display font-bold text-2xl text-slate-900 tabular-nums">
            {stats ? stats.totalSaved : 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            {formatBytesCompact(stats?.totalBytes ?? 0)} em disco
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Recebidos hoje</div>
          <div className="mt-1 font-display font-bold text-2xl text-slate-900 tabular-nums">
            {stats ? stats.savedToday : 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {stats ? `${stats.duplicatesSkipped} duplicata(s) evitada(s)` : 'Deduplicação ativa'}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Clientes organizados</div>
          <div className="mt-1 font-display font-bold text-2xl text-slate-900 tabular-nums">
            {stats ? stats.clientsCount : 0}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Chave única por telefone
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Pendentes na fila</div>
          <div className="mt-1 font-display font-bold text-2xl text-slate-900 tabular-nums">
            {totalPendingCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Fila sequencial sem limite
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Erros para revisão</div>
          <div
            className={`mt-1 font-display font-bold text-2xl tabular-nums ${
              totalErrorsCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {totalErrorsCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {destinationWritable || !hostConnected
              ? 'Reprocessamento em 1 clique'
              : 'Sem permissão de escrita na pasta'}
          </div>
        </div>
      </div>

      {/* Sub-navigation + Main Workspace */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
            {(
              [
                { id: 'clients', label: `Por Cliente (${clients.length})` },
                { id: 'history', label: `Histórico (${history.length})` },
                {
                  id: 'errors',
                  label: `Erros e Pendentes (${totalErrorsCount + totalPendingCount})`,
                },
                { id: 'setup', label: 'Instalação Windows' },
              ] as Array<{ id: ArchiverSubTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subTab === tab.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {subTab === 'history' && (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!hostConnected}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar CSV</span>
              </button>
            )}
            {subTab === 'errors' && (
              <button
                type="button"
                onClick={handleRetryErrors}
                disabled={retryingErrors || !extensionConnected}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{retryingErrors ? 'Reprocessando...' : 'Reprocessar pendentes e erros'}</span>
              </button>
            )}
            {hostConnected && (
              <button
                type="button"
                onClick={() => void handleOpenFolderInWindows({})}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Abrir pasta raiz</span>
              </button>
            )}
          </div>
        </div>

        {/* SUBTAB 1: CLIENTS */}
        {subTab === 'clients' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Buscar por nome do cliente ou telefone..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="text-xs text-slate-500">
                Identificação principal pelo número de telefone (nunca mistura clientes)
              </div>
            </div>

            {filteredClients.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-md space-y-2">
                <HardDrive className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  {hostConnected
                    ? 'Nenhum cliente com arquivos arquivados ainda'
                    : 'Conecte o auxiliar Windows para consultar seus clientes'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {hostConnected
                    ? 'Assim que um cliente enviar um PDF, foto, vídeo ou áudio no WhatsApp Web, a pasta será criada automaticamente e aparecerá aqui.'
                    : 'Clique em "Baixar Instalador Windows" no topo e dê duplo clique em Instalar_Arquivador_SinistroFlow.bat (sem Python).'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Cliente &amp; Telefone</th>
                      <th className="py-2.5 px-3">Pasta no Windows</th>
                      <th className="py-2.5 px-3">Distribuição</th>
                      <th className="py-2.5 px-3 text-right">Arquivos</th>
                      <th className="py-2.5 px-3 text-right">Tamanho</th>
                      <th className="py-2.5 px-3">Último arquivo</th>
                      <th className="py-2.5 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredClients.map((client) => (
                      <tr key={client.phoneKey} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{client.displayName}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {formatPhoneFriendly(client.phoneKey)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 max-w-[220px] truncate">
                          {client.folderSlug}
                        </td>
                        <td className="py-2.5 px-3 text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {client.docsCount} docs · {client.imagesCount} imgs · {client.videosCount} víd ·{' '}
                          {client.audiosCount} áud
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {client.totalFiles}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatBytesCompact(client.totalBytes)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {formatIsoDateTimeBR(client.lastFileAt)}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClientPhone(client.phoneKey);
                                setSubTab('history');
                              }}
                              className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-white border border-blue-200 rounded hover:bg-blue-50"
                            >
                              Ver arquivos
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleOpenFolderInWindows({ folderSlug: client.folderSlug })
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100"
                            >
                              Abrir pasta
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* SUBTAB 2: HISTORY */}
        {subTab === 'history' && (
          <div className="p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Filtrar por cliente, telefone ou nome do arquivo..."
                    className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <select
                  aria-label="Filtrar por categoria"
                  value={historyCategory}
                  onChange={(e) => setHistoryCategory(e.target.value as 'all' | ArchiverCategory)}
                  className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
                >
                  <option value="all">Todas as categorias</option>
                  <option value="Documentos">Documentos</option>
                  <option value="Imagens">Imagens</option>
                  <option value="Vídeos">Vídeos</option>
                  <option value="Áudios">Áudios</option>
                </select>

                <select
                  aria-label="Filtrar por status"
                  value={historyStatus}
                  onChange={(e) =>
                    setHistoryStatus(
                      e.target.value as 'all' | 'saved' | 'duplicate' | 'error' | 'pending'
                    )
                  }
                  className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
                >
                  <option value="all">Todos os status</option>
                  <option value="saved">Salvos</option>
                  <option value="duplicate">Duplicados evitados</option>
                  <option value="pending">Pendentes</option>
                  <option value="error">Com erro</option>
                </select>
              </div>

              {selectedClientPhone && (
                <div className="flex items-center gap-2 text-xs text-slate-700">
                  <span>
                    Filtrando cliente:{' '}
                    <strong className="font-mono">{formatPhoneFriendly(selectedClientPhone)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedClientPhone('')}
                    className="text-blue-700 hover:underline font-semibold"
                  >
                    Limpar filtro
                  </button>
                </div>
              )}
            </div>

            {filteredHistory.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-md space-y-2">
                <Clock className="w-6 h-6 text-slate-400 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  Nenhum registro encontrado no histórico
                </p>
                <p className="text-xs text-slate-500">
                  Ajuste os filtros ou aguarde o recebimento de novos arquivos no WhatsApp Web.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Recebido em</th>
                      <th className="py-2.5 px-3">Cliente &amp; Telefone</th>
                      <th className="py-2.5 px-3">Arquivo original</th>
                      <th className="py-2.5 px-3">Categoria</th>
                      <th className="py-2.5 px-3 text-right">Tamanho</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredHistory.map((row) => (
                      <tr key={`${row.id}-${row.msgId}`} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {formatIsoDateTimeBR(row.receivedAt)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{row.clientName}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {formatPhoneFriendly(row.phoneKey)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-[260px]">
                          <div className="font-medium text-slate-900 truncate" title={row.savedPath || row.originalFilename}>
                            {row.savedFilename || row.originalFilename}
                          </div>
                          {row.savedPath && (
                            <div className="text-[11px] text-slate-500 font-mono truncate" title={row.savedPath}>
                              {row.savedPath}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {row.category}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {formatBytesCompact(row.fileSize)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.status === 'saved' && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Salvo</span>
                            </span>
                          )}
                          {row.status === 'duplicate' && (
                            <span className="text-slate-600 font-medium">Duplicado evitado</span>
                          )}
                          {row.status === 'pending' && (
                            <span className="text-amber-700 font-semibold">Pendente</span>
                          )}
                          {row.status === 'error' && (
                            <span className="inline-flex items-center gap-1 text-red-700 font-semibold" title={row.errorMessage}>
                              <AlertTriangle className="w-3.5 h-3.5" />
                              <span>Erro</span>
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {row.savedPath ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleOpenFolderInWindows({ path: row.savedPath })}
                                className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100"
                              >
                                Abrir
                              </button>
                              <button
                                type="button"
                                onClick={() => void copyValue(`path-${row.id}`, row.savedPath)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100"
                                title="Copiar caminho completo"
                              >
                                {copiedText === `path-${row.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* SUBTAB 3: ERRORS & PENDING */}
        {subTab === 'errors' && (
          <div className="p-5 space-y-4">
            {errorRecords.length === 0 && localPending.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-200 rounded-md space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  Nenhum erro ou arquivo pendente no momento
                </p>
                <p className="text-xs text-slate-500">
                  Todos os arquivos recebidos identificados foram arquivados com integridade verificada.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Data / Hora</th>
                      <th className="py-2.5 px-3">Cliente &amp; Telefone</th>
                      <th className="py-2.5 px-3">Arquivo</th>
                      <th className="py-2.5 px-3">Tipo</th>
                      <th className="py-2.5 px-3">Situação / Motivo</th>
                      <th className="py-2.5 px-3 text-right">Tentativas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {localPending.map((item) => (
                      <tr key={`local-${item.msgId}`} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {formatIsoDateTimeBR(item.queuedAt)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{item.clientName}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {formatPhoneFriendly(item.phone)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-800">{item.filename || 'Mídia recebida'}</td>
                        <td className="py-2.5 px-3 text-slate-600">{item.category}</td>
                        <td className="py-2.5 px-3 text-amber-800">
                          Pendente na fila local · {item.errorMessage || 'Aguardando auxiliar Windows'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          Fila
                        </td>
                      </tr>
                    ))}
                    {errorRecords.map((row) => (
                      <tr key={`db-${row.id}-${row.msgId}`} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                          {formatIsoDateTimeBR(row.receivedAt)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{row.clientName}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {formatPhoneFriendly(row.phoneKey)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-800">{row.originalFilename}</td>
                        <td className="py-2.5 px-3 text-slate-600">{row.category}</td>
                        <td className="py-2.5 px-3 text-red-700">
                          {row.errorMessage || 'Falha ao baixar mídia do WhatsApp Web'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {row.attempts}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* SUBTAB 4: WINDOWS SETUP & SECURITY */}
        {subTab === 'setup' && (
          <div className="p-5 space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="p-4 border border-slate-200 rounded-md space-y-2">
                <div className="text-xs font-bold text-slate-900">1. Atualize a Extensão Chrome (v{EXTENSION_VERSION})</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Baixe a nova versão modular da extensão SinistroFlow Mini CRM (com permissão Native Messaging
                  integrada), extraia na sua pasta e clique em Recarregar em <span className="font-mono">chrome://extensions</span>.
                </p>
                <button
                  type="button"
                  onClick={handleDownloadExtensionZip}
                  disabled={downloadingExtZip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>{downloadingExtZip ? 'Empacotando...' : `Baixar Extensão v${EXTENSION_VERSION} (.zip)`}</span>
                </button>
              </div>

              <div className="p-4 border border-slate-200 rounded-md space-y-2">
                <div className="text-xs font-bold text-slate-900">2. ID da Extensão (Detectado Automaticamente)</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  O instalador visual v{WINDOWS_ARCHIVER_VERSION} encontra automaticamente o ID da extensão no seu Google Chrome. Caso queira conferir ou copiar manualmente:
                </p>
                {extensionId ? (
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 px-2.5 py-1.5 bg-slate-100 border border-slate-200 rounded text-[11px] font-mono text-slate-900 truncate">
                      {extensionId}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyValue('ext-id', extensionId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 rounded hover:bg-blue-50 whitespace-nowrap"
                    >
                      {copiedText === 'ext-id' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedText === 'ext-id' ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    Basta ter a extensão carregada em <span className="font-mono">chrome://extensions</span> — o instalador localiza automaticamente o código de 32 letras.
                  </p>
                )}
              </div>

              <div className="p-4 border border-slate-200 rounded-md space-y-2">
                <div className="text-xs font-bold text-slate-900">3. Execute o Instalador Visual (Sem Python)</div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Baixe o pacote Windows v{WINDOWS_ARCHIVER_VERSION} e dê duplo clique em{' '}
                  <span className="font-mono">Instalar_Arquivador_SinistroFlow.bat</span> (funciona mesmo direto de dentro do ZIP). Ele abre a janela gráfica, compila o executável nativo <span className="font-mono">SinistroFlowArchiver.exe</span>, registra <span className="font-mono">{WINDOWS_ARCHIVER_HOST_NAME}</span> e executa o autoteste real.
                </p>
                <button
                  type="button"
                  onClick={handleDownloadWindowsZip}
                  disabled={downloadingWindowsZip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{downloadingWindowsZip ? 'Empacotando...' : `Baixar Instalador v${WINDOWS_ARCHIVER_VERSION} (.zip)`}</span>
                </button>
              </div>
            </div>

            {/* Security & Access Controls */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Segurança, Permissões e Integridade Local (Zero Python)</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Zero Python, zero nuvem e zero portas de rede abertas · Executável nativo compilado localmente com o .NET do Windows · Comunicação restrita exclusivamente ao ID da extensão via
                Chrome Native Messaging (<span className="font-mono">HKCU</span> do usuário atual, sem Admin) · Sanitização contra{' '}
                <span className="font-mono">..</span> e nomes reservados do Windows · Escrita atômica em arquivo temporário
                <span className="font-mono"> .part</span> com verificação SHA-256 · Nunca sobrescreve arquivos existentes ·
                Nenhum texto de conversa é gravado no banco local.
              </p>
            </div>

            {/* Script Inspector */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {WINDOWS_FILE_KEYS.map((fname) => (
                    <button
                      key={fname}
                      type="button"
                      onClick={() => setPreviewScript(fname)}
                      className={`px-2.5 py-1.5 text-[11px] font-mono rounded border whitespace-nowrap ${
                        previewScript === fname
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {fname}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void copyValue(`script-${previewScript}`, windowsFiles[previewScript])}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap"
                >
                  {copiedText === `script-${previewScript}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedText === `script-${previewScript}` ? 'Copiado' : 'Copiar código'}</span>
                </button>
              </div>
              <pre className="p-4 bg-slate-950 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto max-h-80 leading-relaxed">
                {windowsFiles[previewScript]}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
