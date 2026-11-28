import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  FileJson,
  HardDrive,
  History,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AutoBackupConfig,
  AutoBackupIntervalMinutes,
  BackupDataBundle,
  BackupImportMode,
  BackupSnapshotMeta,
  BackupTriggerKind,
  SinistroFlowBackupFile,
} from '../types/claims';
import {
  MAX_BACKUP_FILE_BYTES,
  buildBackupPayload,
  buildBackupTemplateModel,
  computeBundleCounts,
  downloadJsonFile,
  fetchSnapshotPayload,
  formatBackupFileName,
  formatBytes,
  validateAndParseBackupJson,
  type BackupValidationResult,
} from '../utils/backup';
import { formatDateTimeBR } from '../utils/storage';

interface BackupManagerViewProps {
  bundle: BackupDataBundle;
  autoConfig: AutoBackupConfig;
  onUpdateAutoConfig: (next: AutoBackupConfig) => void;
  snapshots: BackupSnapshotMeta[];
  loadingSnapshots: boolean;
  isRunningBackup: boolean;
  nextAutoBackupIso: string | null;
  isGoogleDriveConnected: boolean;
  onRefreshSnapshots: () => Promise<void>;
  onCreateSnapshotNow: (trigger: BackupTriggerKind, alsoDownload?: boolean) => Promise<void>;
  onDeleteSnapshot: (id: string) => Promise<void>;
  onApplyImport: (
    incoming: SinistroFlowBackupFile,
    mode: BackupImportMode,
    originLabel: string
  ) => Promise<void>;
  onShowToast: (msg: string) => void;
}

const INTERVAL_OPTIONS: Array<{ value: AutoBackupIntervalMinutes; label: string }> = [
  { value: 15, label: 'A cada 15 minutos' },
  { value: 30, label: 'A cada 30 minutos' },
  { value: 60, label: 'A cada 1 hora' },
  { value: 360, label: 'A cada 6 horas' },
  { value: 1440, label: 'Diário (24 horas)' },
];

const RETENTION_OPTIONS = [5, 10, 15, 20, 30];

function triggerLabel(trigger: BackupTriggerKind): string {
  switch (trigger) {
    case 'auto-scheduled':
      return 'Automático (agendado)';
    case 'auto-change':
      return 'Automático (alteração)';
    case 'pre-import-safety':
      return 'Segurança pré-importação';
    case 'manual':
    default:
      return 'Manual';
  }
}

function triggerTextClass(trigger: BackupTriggerKind): string {
  switch (trigger) {
    case 'auto-scheduled':
      return 'text-blue-700';
    case 'auto-change':
      return 'text-emerald-700';
    case 'pre-import-safety':
      return 'text-amber-700';
    case 'manual':
    default:
      return 'text-slate-700';
  }
}

export function BackupManagerView({
  bundle,
  autoConfig,
  onUpdateAutoConfig,
  snapshots,
  loadingSnapshots,
  isRunningBackup,
  nextAutoBackupIso,
  isGoogleDriveConnected,
  onRefreshSnapshots,
  onCreateSnapshotNow,
  onDeleteSnapshot,
  onApplyImport,
  onShowToast,
}: BackupManagerViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [importMode, setImportMode] = useState<BackupImportMode>('merge');
  const [isImporting, setIsImporting] = useState(false);
  const [showModelPreview, setShowModelPreview] = useState(false);

  const [historyFilter, setHistoryFilter] = useState<'all' | 'auto' | 'manual' | 'safety'>('all');
  const [historyQuery, setHistoryQuery] = useState('');

  // Restore snapshot modal state
  const [restoreTarget, setRestoreTarget] = useState<BackupSnapshotMeta | null>(null);
  const [restoreMode, setRestoreMode] = useState<BackupImportMode>('replace');
  const [isRestoringSnapshot, setIsRestoringSnapshot] = useState(false);
  const [busySnapshotId, setBusySnapshotId] = useState<string | null>(null);

  const currentCounts = useMemo(() => computeBundleCounts(bundle), [bundle]);
  const totalCurrentRecords =
    currentCounts.claims +
    currentCounts.clients +
    currentCounts.rules +
    currentCounts.shops +
    currentCounts.customTemplates;

  const templatePreviewJson = useMemo(
    () => JSON.stringify(buildBackupTemplateModel(), null, 2),
    []
  );

  const filteredSnapshots = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return snapshots.filter((s) => {
      if (historyFilter === 'auto' && s.trigger !== 'auto-scheduled' && s.trigger !== 'auto-change') {
        return false;
      }
      if (historyFilter === 'manual' && s.trigger !== 'manual') return false;
      if (historyFilter === 'safety' && s.trigger !== 'pre-import-safety') return false;
      if (!q) return true;
      return (
        s.fileName.toLowerCase().includes(q) ||
        triggerLabel(s.trigger).toLowerCase().includes(q) ||
        formatDateTimeBR(s.createdAt).toLowerCase().includes(q)
      );
    });
  }, [snapshots, historyFilter, historyQuery]);

  const handleManualExport = () => {
    const payload = buildBackupPayload(
      bundle,
      'manual-export',
      'Backup completo exportado manualmente pelo painel SinistroFlow.'
    );
    const fileName = formatBackupFileName('sinistroflow-backup', payload.exportedAt);
    downloadJsonFile(fileName, payload);
    onShowToast(`Arquivo ${fileName} exportado com sucesso.`);
  };

  const handleDownloadTemplate = () => {
    const templateObj = buildBackupTemplateModel();
    downloadJsonFile('sinistroflow-modelo-backup.json', templateObj);
    onShowToast('Modelo oficial JSON (sinistroflow-modelo-backup.json) baixado.');
  };

  const processSelectedFile = async (file: File) => {
    setSelectedFileName(file.name);
    if (!file.name.toLowerCase().endsWith('.json') && file.type !== 'application/json') {
      setValidation({
        ok: false,
        error: 'Selecione um arquivo com extensão .json.',
        warnings: [],
      });
      return;
    }
    if (file.size > MAX_BACKUP_FILE_BYTES) {
      setValidation({
        ok: false,
        error: 'O arquivo excede o limite máximo permitido de 25 MB.',
        warnings: [],
      });
      return;
    }

    try {
      const text = await file.text();
      const result = validateAndParseBackupJson(text);
      setValidation(result);
    } catch {
      setValidation({
        ok: false,
        error: 'Não foi possível ler o arquivo selecionado.',
        warnings: [],
      });
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleConfirmFileImport = async () => {
    if (!validation?.ok || !validation.backup) return;
    setIsImporting(true);
    try {
      await onApplyImport(
        validation.backup,
        importMode,
        selectedFileName || 'arquivo JSON'
      );
      setValidation(null);
      setSelectedFileName(null);
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadSnapshot = async (snap: BackupSnapshotMeta) => {
    setBusySnapshotId(snap.id);
    try {
      const payload = await fetchSnapshotPayload(snap);
      if (!payload) {
        onShowToast('Não foi possível localizar o conteúdo deste snapshot.');
        return;
      }
      downloadJsonFile(snap.fileName, payload);
      onShowToast(`Snapshot ${snap.fileName} baixado.`);
    } finally {
      setBusySnapshotId(null);
    }
  };

  const handleConfirmRestoreSnapshot = async () => {
    if (!restoreTarget) return;
    setIsRestoringSnapshot(true);
    try {
      const payload = await fetchSnapshotPayload(restoreTarget);
      if (!payload) {
        onShowToast('Não foi possível ler os dados deste snapshot para restauração.');
        return;
      }
      await onApplyImport(payload, restoreMode, restoreTarget.fileName);
      setRestoreTarget(null);
    } finally {
      setIsRestoringSnapshot(false);
    }
  };

  const handleDeleteSnapshotClick = async (snap: BackupSnapshotMeta) => {
    setBusySnapshotId(snap.id);
    try {
      await onDeleteSnapshot(snap.id);
    } finally {
      setBusySnapshotId(null);
    }
  };

  const intervalLabel =
    INTERVAL_OPTIONS.find((opt) => opt.value === autoConfig.intervalMinutes)?.label ??
    `${autoConfig.intervalMinutes} min`;

  return (
    <div className="space-y-6">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Registros na Base Atual</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {totalCurrentRecords}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {currentCounts.claims} sinistros · {currentCounts.clients} clientes · {currentCounts.rules} regras
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Último Backup Registrado</p>
          <p className="mt-1.5 text-base font-display font-bold text-slate-900 font-mono tabular-nums truncate">
            {autoConfig.lastBackupAt ? formatDateTimeBR(autoConfig.lastBackupAt) : 'Ainda não realizado'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Formato JSON padrão v1
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Backup Automático</p>
          <p
            className={`mt-1.5 text-base font-display font-bold ${
              autoConfig.enabled ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {autoConfig.enabled ? 'Ativado' : 'Desativado'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {autoConfig.enabled
              ? nextAutoBackupIso
                ? `${intervalLabel} · próx. ${formatDateTimeBR(nextAutoBackupIso)}`
                : intervalLabel
              : 'Apenas backups manuais'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-medium text-slate-500">Snapshots (.json) Salvos</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {snapshots.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            Retenção máxima: {autoConfig.maxSnapshots} cópias
          </p>
        </div>
      </div>

      {/* Section 1: Manual Export / JSON Template + Manual Import */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Export & JSON Model */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Exportar Backup &amp; Modelo JSON
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Gere um arquivo <span className="font-mono text-slate-700">.json</span> completo com todos os dados operacionais ou baixe o modelo oficial de estrutura para importação.
              </p>
            </div>
            <FileJson className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
          </div>

          <div className="grid grid-cols-5 gap-2 py-3 border-y border-slate-200 text-center">
            <div>
              <p className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                {currentCounts.claims}
              </p>
              <p className="text-[11px] text-slate-500">Sinistros</p>
            </div>
            <div>
              <p className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                {currentCounts.clients}
              </p>
              <p className="text-[11px] text-slate-500">Clientes</p>
            </div>
            <div>
              <p className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                {currentCounts.rules}
              </p>
              <p className="text-[11px] text-slate-500">Regras</p>
            </div>
            <div>
              <p className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                {currentCounts.shops}
              </p>
              <p className="text-[11px] text-slate-500">Oficinas</p>
            </div>
            <div>
              <p className="text-lg font-mono font-semibold text-slate-900 tabular-nums">
                {currentCounts.customTemplates}
              </p>
              <p className="text-[11px] text-slate-500">PDFs</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleManualExport}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Backup (.json)</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
            >
              <FileJson className="w-3.5 h-3.5 text-blue-700" />
              <span>Baixar Modelo JSON</span>
            </button>

            <button
              type="button"
              disabled={isRunningBackup}
              onClick={() => void onCreateSnapshotNow('manual', false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              <span>{isRunningBackup ? 'Salvando...' : 'Salvar no Histórico'}</span>
            </button>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowModelPreview((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>
                {showModelPreview
                  ? 'Ocultar estrutura do modelo JSON'
                  : 'Visualizar estrutura do modelo JSON'}
              </span>
            </button>

            {showModelPreview && (
              <pre className="mt-2.5 p-3 bg-slate-950 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto max-h-64 leading-relaxed">
                {templatePreviewJson}
              </pre>
            )}
          </div>
        </section>

        {/* Manual Import */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Importar Arquivo JSON
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Restaure um backup exportado anteriormente ou importe dados preenchidos no modelo oficial. Um ponto de segurança é salvo antes de qualquer importação.
              </p>
            </div>
            <Upload className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileInputChange}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`border border-dashed rounded-md p-5 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/70 hover:bg-slate-50 hover:border-slate-400'
            }`}
          >
            <Upload className="w-5 h-5 text-slate-500 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-900">
              Arraste o arquivo <span className="font-mono">.json</span> aqui ou clique para selecionar
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Compatível com backups do SinistroFlow (v1) e arquivo <span className="font-mono">sinistroflow_estado.json</span> do Google Drive
            </p>
          </div>

          {/* Validation Error */}
          {validation && !validation.ok && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-md flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-red-900">
                  Arquivo não aceito{selectedFileName ? ` · ${selectedFileName}` : ''}
                </p>
                <p className="text-xs text-red-700 mt-0.5 leading-relaxed">{validation.error}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setValidation(null);
                  setSelectedFileName(null);
                }}
                className="p-1 text-red-500 hover:text-red-800"
                aria-label="Limpar erro"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Validated Preview + Mode Selector */}
          {validation && validation.ok && validation.backup && (
            <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
              <div className="p-3.5 bg-slate-50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {selectedFileName}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      Exportado em {formatDateTimeBR(validation.backup.exportedAt)} · v{validation.backup.appVersion}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setValidation(null);
                    setSelectedFileName(null);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700"
                  aria-label="Remover arquivo selecionado"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3.5 space-y-3">
                <div className="text-xs text-slate-700 tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>
                    <strong className="font-mono text-slate-900">{validation.backup.summary.claims}</strong> sinistros
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    <strong className="font-mono text-slate-900">{validation.backup.summary.clients}</strong> clientes
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    <strong className="font-mono text-slate-900">{validation.backup.summary.rules}</strong> regras
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    <strong className="font-mono text-slate-900">{validation.backup.summary.shops}</strong> oficinas
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    <strong className="font-mono text-slate-900">{validation.backup.summary.customTemplates}</strong> modelos PDF
                  </span>
                </div>

                {validation.warnings.length > 0 && (
                  <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-2 space-y-0.5">
                    {validation.warnings.map((w, idx) => (
                      <p key={idx}>{w}</p>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label
                    className={`p-3 border rounded-md cursor-pointer transition-colors ${
                      importMode === 'merge'
                        ? 'border-blue-600 bg-blue-50/50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="sf-import-mode"
                        checked={importMode === 'merge'}
                        onChange={() => setImportMode('merge')}
                        className="accent-blue-700"
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        Mesclar (recomendado)
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      Adiciona novos registros e atualiza os existentes sem apagar sua base atual.
                    </p>
                  </label>

                  <label
                    className={`p-3 border rounded-md cursor-pointer transition-colors ${
                      importMode === 'replace'
                        ? 'border-amber-600 bg-amber-50/50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="sf-import-mode"
                        checked={importMode === 'replace'}
                        onChange={() => setImportMode('replace')}
                        className="accent-amber-700"
                      />
                      <span className="text-xs font-semibold text-slate-900">
                        Substituir tudo
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      Troca todos os dados pelos do arquivo (salva cópia de segurança antes).
                    </p>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => {
                      setValidation(null);
                      setSelectedFileName(null);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={isImporting}
                    onClick={() => void handleConfirmFileImport()}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>
                      {isImporting
                        ? 'Importando...'
                        : importMode === 'merge'
                          ? 'Confirmar e Mesclar'
                          : 'Confirmar e Substituir'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Section 2: Automatic Backup Configuration */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Backup Automático (JSON)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Salva snapshots <span className="font-mono">.json</span> automaticamente em disco e no navegador sem interromper o atendimento.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start sm:self-auto">
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoConfig.enabled}
                onChange={(e) =>
                  onUpdateAutoConfig({ ...autoConfig, enabled: e.target.checked })
                }
                className="w-4 h-4 accent-slate-900 rounded"
              />
              <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                {autoConfig.enabled ? 'Backup automático ativo' : 'Backup automático pausado'}
              </span>
            </label>

            <button
              type="button"
              disabled={isRunningBackup}
              onClick={() =>
                void onCreateSnapshotNow('auto-scheduled', autoConfig.autoDownloadFile)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50 whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{isRunningBackup ? 'Executando...' : 'Executar Agora'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="sf-auto-interval"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Frequência agendada
            </label>
            <select
              id="sf-auto-interval"
              disabled={!autoConfig.enabled}
              value={autoConfig.intervalMinutes}
              onChange={(e) =>
                onUpdateAutoConfig({
                  ...autoConfig,
                  intervalMinutes: Number(e.target.value) as AutoBackupIntervalMinutes,
                })
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 disabled:bg-slate-50 disabled:text-slate-400"
            >
              {INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="sf-auto-retention"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Retenção de histórico
            </label>
            <select
              id="sf-auto-retention"
              value={autoConfig.maxSnapshots}
              onChange={(e) =>
                onUpdateAutoConfig({
                  ...autoConfig,
                  maxSnapshots: Number(e.target.value),
                })
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
            >
              {RETENTION_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  Manter últimos {n} snapshots
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-md cursor-pointer">
            <input
              type="checkbox"
              disabled={!autoConfig.enabled}
              checked={autoConfig.backupOnChange}
              onChange={(e) =>
                onUpdateAutoConfig({ ...autoConfig, backupOnChange: e.target.checked })
              }
              className="mt-0.5 accent-slate-900"
            />
            <div>
              <span className="block text-xs font-semibold text-slate-900">
                Salvar ao alterar dados
              </span>
              <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                Cria cópia automática após edições de sinistros, clientes ou regras.
              </span>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-md cursor-pointer">
            <input
              type="checkbox"
              disabled={!autoConfig.enabled}
              checked={autoConfig.autoDownloadFile}
              onChange={(e) =>
                onUpdateAutoConfig({ ...autoConfig, autoDownloadFile: e.target.checked })
              }
              className="mt-0.5 accent-slate-900"
            />
            <div>
              <span className="block text-xs font-semibold text-slate-900">
                Baixar .json no computador
              </span>
              <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">
                Faz download automático do arquivo a cada ciclo agendado.
              </span>
            </div>
          </label>
        </div>

        {isGoogleDriveConnected && (
          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                disabled={!autoConfig.enabled}
                checked={autoConfig.syncDriveWhenConnected}
                onChange={(e) =>
                  onUpdateAutoConfig({
                    ...autoConfig,
                    syncDriveWhenConnected: e.target.checked,
                  })
                }
                className="accent-blue-700"
              />
              <HardDrive className="w-4 h-4 text-blue-700 shrink-0" />
              <span className="text-xs font-medium text-slate-800">
                Atualizar também <span className="font-mono">sinistroflow_estado.json</span> no Google Drive a cada backup automático
              </span>
            </label>
          </div>
        )}
      </section>

      {/* Section 3: Snapshots History Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Histórico de Backups (.json)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Clique em <strong>Baixar</strong> para salvar o arquivo no PC ou em <strong>Restaurar</strong> para recuperar qualquer ponto no tempo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'auto', label: 'Automáticos' },
                  { id: 'manual', label: 'Manuais' },
                  { id: 'safety', label: 'Segurança' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    historyFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="Filtrar por data ou arquivo..."
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 w-48 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />

            <button
              type="button"
              disabled={loadingSnapshots}
              onClick={() => void onRefreshSnapshots()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingSnapshots ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {loadingSnapshots && snapshots.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Carregando histórico de snapshots...
          </div>
        ) : filteredSnapshots.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              {snapshots.length === 0
                ? 'Nenhum snapshot salvo no histórico ainda.'
                : 'Nenhum snapshot corresponde ao filtro selecionado.'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Crie seu primeiro ponto de restauração agora ou mantenha o backup automático ativado para gravar arquivos JSON periodicamente.
            </p>
            {snapshots.length === 0 && (
              <button
                type="button"
                disabled={isRunningBackup}
                onClick={() => void onCreateSnapshotNow('manual', false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
              >
                <History className="w-3.5 h-3.5" />
                <span>Criar Primeiro Snapshot Agora</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Data / Arquivo</th>
                  <th className="py-2.5 px-4">Origem</th>
                  <th className="py-2.5 px-4">Conteúdo</th>
                  <th className="py-2.5 px-4 text-right">Tamanho</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredSnapshots.map((snap) => {
                  const isBusy = busySnapshotId === snap.id;
                  return (
                    <tr key={snap.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <p className="font-mono font-semibold text-slate-900 tabular-nums">
                          {formatDateTimeBR(snap.createdAt)}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 truncate max-w-xs">
                          {snap.fileName}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`font-medium ${triggerTextClass(snap.trigger)}`}>
                          {triggerLabel(snap.trigger)}
                        </span>
                        <span className="block text-[11px] text-slate-400">
                          {snap.storage === 'both'
                            ? 'Servidor + Navegador'
                            : snap.storage === 'server'
                              ? 'Disco do servidor'
                              : 'Navegador local'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                        {snap.counts.claims} sinistros · {snap.counts.clients} clientes ·{' '}
                        {snap.counts.rules} regras · {snap.counts.shops} oficinas
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {formatBytes(snap.sizeBytes)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDownloadSnapshot(snap)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50"
                            title="Baixar arquivo JSON"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRestoreMode('replace');
                              setRestoreTarget(snap);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 disabled:opacity-50"
                            title="Restaurar este ponto"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restaurar</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDeleteSnapshotClick(snap)}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded disabled:opacity-50"
                            title="Excluir snapshot"
                            aria-label="Excluir snapshot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Restore Confirmation Modal */}
      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => !isRestoringSnapshot && setRestoreTarget(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm text-slate-900">
                  Restaurar Snapshot de Backup
                </h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {formatDateTimeBR(restoreTarget.createdAt)} · {restoreTarget.fileName}
                </p>
              </div>
              <button
                type="button"
                disabled={isRestoringSnapshot}
                onClick={() => setRestoreTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
              Este snapshot contém <strong>{restoreTarget.counts.claims}</strong> sinistros,{' '}
              <strong>{restoreTarget.counts.clients}</strong> clientes,{' '}
              <strong>{restoreTarget.counts.rules}</strong> regras e{' '}
              <strong>{restoreTarget.counts.shops}</strong> oficinas. Um snapshot automático do estado atual será criado antes da restauração.
            </p>

            <div className="space-y-2">
              <label className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-md cursor-pointer">
                <input
                  type="radio"
                  name="sf-restore-mode"
                  checked={restoreMode === 'replace'}
                  onChange={() => setRestoreMode('replace')}
                  className="mt-0.5 accent-slate-900"
                />
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 block">
                    Substituir base atual exatamente por este ponto
                  </span>
                  <span className="text-slate-500">
                    Retorna o sistema exatamente como estava nesta data.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 border border-slate-200 rounded-md cursor-pointer">
                <input
                  type="radio"
                  name="sf-restore-mode"
                  checked={restoreMode === 'merge'}
                  onChange={() => setRestoreMode('merge')}
                  className="mt-0.5 accent-blue-700"
                />
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 block">
                    Mesclar com a base atual
                  </span>
                  <span className="text-slate-500">
                    Recupera registros faltantes sem apagar dados criados depois.
                  </span>
                </div>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isRestoringSnapshot}
                onClick={() => setRestoreTarget(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isRestoringSnapshot}
                onClick={() => void handleConfirmRestoreSnapshot()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
              >
                {isRestoringSnapshot ? 'Restaurando...' : 'Confirmar Restauração'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
