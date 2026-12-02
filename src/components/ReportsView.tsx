import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  MessageSquareText,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  CLAIM_STAGES,
  type ClaimRecord,
  type ClaimStage,
  type PolicyTypeDefinition,
  type RepairShop,
  type WorkflowAutomationConfig,
} from '../types/claims';
import { formatDateBR, getAllPolicyTypeNames } from '../utils/storage';
import { DEFAULT_WORKFLOW_CONFIG, getTodayYmd } from '../utils/workflowEngine';
import {
  computeEnrichedReportRows,
  computeReportAnalytics,
  filterReportRows,
  formatCurrencyBRL,
  type EnrichedClaimReportRow,
  type ReportDateField,
  type ReportFilters,
  type ReportStatusScope,
  type ReportTabKey,
} from '../utils/reportsEngine';
import {
  buildWhatsAppReportSummary,
  copyTextToClipboard,
  exportReportToCsv,
  exportReportToPdf,
} from '../utils/reportsExport';
import { getWorkflowStatusTone } from './ClaimWorkflowTab';
import { SlaStatusText } from './StatusText';
import {
  ChargesAndShopsSubView,
  FunnelAndStalledSubView,
  InsurerRankingSubView,
  MonthlyAndTypesSubView,
  PendenciesSubView,
} from './ReportsSubViews';

type SortField =
  | 'daysSinceNotice'
  | 'notifiedDateYmd'
  | 'entryDateYmd'
  | 'occurrenceDateYmd'
  | 'insurer'
  | 'clientName'
  | 'policyType'
  | 'stage';

interface ReportsViewProps {
  claims: ClaimRecord[];
  policyTypes?: PolicyTypeDefinition[];
  workflowConfig?: WorkflowAutomationConfig;
  repairShops?: RepairShop[];
  onSelectClaim: (claim: ClaimRecord) => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_FILTERS: ReportFilters = {
  statusScope: 'em_andamento',
  insurer: 'Todas',
  policyType: 'Todos',
  occurrenceType: 'Todos',
  stage: 'Todas',
  dateField: 'aviso',
  dateFrom: '',
  dateTo: '',
  searchQuery: '',
};

const REPORT_TABS: Array<{ key: ReportTabKey; label: string }> = [
  { key: 'geral', label: '01. Andamento Geral' },
  { key: 'companhias', label: '02. Por Companhia' },
  { key: 'funil', label: '03. Funil & Parados' },
  { key: 'pendencias', label: '04. Documentos & Boletos' },
  { key: 'mensal', label: '05. Mensal & Tipos' },
  { key: 'cobrancas', label: '06. Cobranças & Oficinas' },
];

export function ReportsView({
  claims,
  policyTypes,
  workflowConfig = DEFAULT_WORKFLOW_CONFIG,
  repairShops = [],
  onSelectClaim,
  onNotify,
}: ReportsViewProps) {
  const [activeTab, setActiveTab] = useState<ReportTabKey>('geral');
  const [filters, setFilters] = useState<ReportFilters>(DEFAULT_FILTERS);
  const [referenceDateYmd, setReferenceDateYmd] = useState<string>(() => getTodayYmd());
  const [sortField, setSortField] = useState<SortField>('daysSinceNotice');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  const policyTypeOptions = useMemo(() => getAllPolicyTypeNames(policyTypes), [policyTypes]);

  const allEnrichedRows = useMemo(
    () => computeEnrichedReportRows(claims, workflowConfig, referenceDateYmd),
    [claims, workflowConfig, referenceDateYmd]
  );

  const uniqueInsurers = useMemo(() => {
    const set = new Set(allEnrichedRows.map((r) => r.insurer));
    return ['Todas', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [allEnrichedRows]);

  const uniqueOccurrenceTypes = useMemo(() => {
    const set = new Set(allEnrichedRows.map((r) => r.effectiveTypeLabel));
    return ['Todos', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [allEnrichedRows]);

  const statusCounts = useMemo(() => {
    let active = 0;
    let closed = 0;
    for (const r of allEnrichedRows) {
      if (r.isClosed) closed += 1;
      else active += 1;
    }
    return { active, closed, all: allEnrichedRows.length };
  }, [allEnrichedRows]);

  const filteredRows = useMemo(
    () => filterReportRows(allEnrichedRows, filters),
    [allEnrichedRows, filters]
  );

  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    const dir = sortDir === 'asc' ? 1 : -1;

    copy.sort((a, b) => {
      switch (sortField) {
        case 'daysSinceNotice': {
          // Keep claims awaiting notice grouped cleanly after notified claims when descending, or before when ascending
          const av = a.daysSinceNotice ?? -1;
          const bv = b.daysSinceNotice ?? -1;
          if (av !== bv) return (av - bv) * dir;
          return (a.daysSinceEntry - b.daysSinceEntry) * dir;
        }
        case 'notifiedDateYmd':
          return (a.notifiedDateYmd ?? '').localeCompare(b.notifiedDateYmd ?? '') * dir;
        case 'entryDateYmd':
          return a.entryDateYmd.localeCompare(b.entryDateYmd) * dir;
        case 'occurrenceDateYmd':
          return (a.occurrenceDateYmd ?? '').localeCompare(b.occurrenceDateYmd ?? '') * dir;
        case 'insurer':
          return a.insurer.localeCompare(b.insurer) * dir;
        case 'clientName':
          return a.claim.clientName.localeCompare(b.claim.clientName) * dir;
        case 'policyType':
          return a.policyType.localeCompare(b.policyType) * dir;
        case 'stage':
          return (
            (CLAIM_STAGES.indexOf(a.claim.stage) - CLAIM_STAGES.indexOf(b.claim.stage)) * dir
          );
        default:
          return 0;
      }
    });

    return copy;
  }, [filteredRows, sortField, sortDir]);

  const analytics = useMemo(
    () => computeReportAnalytics(sortedRows, repairShops, workflowConfig),
    [sortedRows, repairShops, workflowConfig]
  );

  const hasCustomFilters =
    filters.statusScope !== 'em_andamento' ||
    filters.insurer !== 'Todas' ||
    filters.policyType !== 'Todos' ||
    filters.occurrenceType !== 'Todos' ||
    filters.stage !== 'Todas' ||
    Boolean(filters.dateFrom) ||
    Boolean(filters.dateTo) ||
    Boolean(filters.searchQuery.trim()) ||
    referenceDateYmd !== getTodayYmd();

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setReferenceDateYmd(getTodayYmd());
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'daysSinceNotice' ? 'desc' : 'asc');
    }
  };

  const handleExportCsv = () => {
    const fileName = exportReportToCsv(
      activeTab,
      sortedRows,
      analytics,
      filters,
      referenceDateYmd
    );
    onNotify(`Planilha ${fileName} baixada com sucesso.`);
  };

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      const fileName = await exportReportToPdf(
        activeTab,
        sortedRows,
        analytics,
        filters,
        referenceDateYmd
      );
      onNotify(`Relatório PDF ${fileName} gerado e baixado.`);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível gerar o PDF do relatório.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyWhatsApp = async () => {
    const summary = buildWhatsAppReportSummary(
      activeTab,
      sortedRows,
      analytics,
      filters,
      referenceDateYmd
    );
    const ok = await copyTextToClipboard(summary);
    if (ok) {
      setCopiedWhatsApp(true);
      onNotify('Resumo executivo copiado no formato WhatsApp.');
      window.setTimeout(() => setCopiedWhatsApp(false), 2400);
    } else {
      onNotify('Não foi possível copiar automaticamente. Tente novamente.');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 inline-block ml-1" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-slate-900 inline-block ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 text-slate-900 inline-block ml-1" />
    );
  };

  const scopeOptions: Array<{ key: ReportStatusScope; label: string; count: number }> = [
    { key: 'em_andamento', label: 'Em andamento', count: statusCounts.active },
    { key: 'encerrados', label: 'Encerrados', count: statusCounts.closed },
    { key: 'todos', label: 'Todos', count: statusCounts.all },
  ];

  const activeTabLabel = REPORT_TABS.find((t) => t.key === activeTab)?.label ?? 'Relatório';

  return (
    <div className="space-y-6">
      {/* Print-Only Formal Header */}
      <div className="hidden print:block pb-3 border-b border-slate-300">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Dilamar Corretora · SinistroFlow</p>
            <h1 className="font-display font-bold text-xl text-slate-900">
              Relatório Gerencial — {activeTabLabel}
            </h1>
          </div>
          <p className="text-xs font-mono text-slate-600 tabular-nums">
            Data de referência: {formatDateBR(referenceDateYmd)}
          </p>
        </div>
      </div>

      {/* Global Filter & Export Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3 no-print">
        {/* Top Row: Status Segmented Control + Reference Date + Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Segmented Status Scope */}
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {scopeOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, statusScope: opt.key }))}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    filters.statusScope === opt.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label} ({opt.count})
                </button>
              ))}
            </div>

            {/* Editable Current Reference Date */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="report-ref-date"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Data atual (ref.):
              </label>
              <input
                id="report-ref-date"
                type="date"
                value={referenceDateYmd}
                onChange={(e) => setReferenceDateYmd(e.target.value || getTodayYmd())}
                className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Export Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>Excel (CSV)</span>
            </button>
            <button
              type="button"
              disabled={isExportingPdf}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {isExportingPdf ? (
                <Download className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-red-700 shrink-0" />
              )}
              <span>{isExportingPdf ? 'Gerando PDF...' : 'Baixar PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {copiedWhatsApp ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{copiedWhatsApp ? 'Resumo copiado' : 'Resumo WhatsApp'}</span>
            </button>
          </div>
        </div>

        {/* Second Row: Search, Insurer, Policy Type, Occurrence Type, Stage, Period */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filters.searchQuery}
              onChange={(e) => setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
              placeholder="Buscar segurado, protocolo, nº cia, placa..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <select
            aria-label="Filtrar por companhia"
            value={filters.insurer}
            onChange={(e) => setFilters((prev) => ({ ...prev, insurer: e.target.value }))}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {uniqueInsurers.map((ins) => (
              <option key={ins} value={ins}>
                {ins === 'Todas' ? 'Todas as companhias' : ins}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por ramo"
            value={filters.policyType}
            onChange={(e) => setFilters((prev) => ({ ...prev, policyType: e.target.value }))}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="Todos">Todos os ramos</option>
            {policyTypeOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por tipo de sinistro"
            value={filters.occurrenceType}
            onChange={(e) => setFilters((prev) => ({ ...prev, occurrenceType: e.target.value }))}
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 max-w-[200px]"
          >
            {uniqueOccurrenceTypes.map((occ) => (
              <option key={occ} value={occ}>
                {occ === 'Todos' ? 'Todos os tipos' : occ}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por etapa"
            value={filters.stage}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, stage: e.target.value as 'Todas' | ClaimStage }))
            }
            className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600 max-w-[190px]"
          >
            <option value="Todas">Todas as etapas</option>
            {CLAIM_STAGES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {/* Date Range Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Campo de data do período"
              value={filters.dateField}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, dateField: e.target.value as ReportDateField }))
              }
              className="px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="aviso">Período: Aviso à cia</option>
              <option value="entrada">Período: Entrada</option>
              <option value="sinistro">Período: Data sinistro</option>
            </select>
            <input
              type="date"
              aria-label="Data inicial"
              value={filters.dateFrom}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateFrom: e.target.value }))}
              className="px-2 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <span className="text-xs text-slate-400">a</span>
            <input
              type="date"
              aria-label="Data final"
              value={filters.dateTo}
              onChange={(e) => setFilters((prev) => ({ ...prev, dateTo: e.target.value }))}
              className="px-2 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {hasCustomFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Sinistros no recorte</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {analytics.kpis.total}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            {analytics.kpis.activeCount} em andam. · {analytics.kpis.closedCount} encerrado(s)
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">
            Tempo médio em andamento (desde aviso)
          </p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {analytics.kpis.avgDaysSinceNotice !== null
              ? `${analytics.kpis.avgDaysSinceNotice} dias`
              : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Mediana:{' '}
            {analytics.kpis.medianDaysSinceNotice !== null
              ? `${analytics.kpis.medianDaysSinceNotice}d`
              : '—'}{' '}
            · Máx:{' '}
            {analytics.kpis.maxDaysSinceNotice !== null
              ? `${analytics.kpis.maxDaysSinceNotice}d`
              : '—'}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">SLA em atraso / Sem aviso à cia</p>
          <p
            className={`mt-1 text-2xl font-display font-bold tabular-nums ${
              analytics.kpis.slaOverdueCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {analytics.kpis.slaOverdueCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Aguardando aviso: {analytics.kpis.awaitingNoticeCount} · Etapas venc.:{' '}
            {analytics.kpis.workflowOverdueCount}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Pendências e sinistros parados</p>
          <p
            className={`mt-1 text-2xl font-display font-bold tabular-nums ${
              analytics.kpis.pendingDocsClaimsCount + analytics.kpis.stalledCount > 0
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {analytics.kpis.pendingDocsClaimsCount} docs
          </p>
          <p className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
            Boletos atenção: {analytics.kpis.pendingBoletoCount} · Parados:{' '}
            {analytics.kpis.stalledCount}
            {analytics.kpis.totalEstimatedLoss > 0
              ? ` · Est. ${formatCurrencyBRL(analytics.kpis.totalEstimatedLoss)}`
              : ''}
          </p>
        </div>
      </div>

      {/* 6-Tab Sub-Report Switcher */}
      <div className="overflow-x-auto no-print">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/80">
          {REPORT_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-Report Content */}
      {activeTab === 'geral' && (
        <GeneralProgressTable
          rows={sortedRows}
          referenceDateYmd={referenceDateYmd}
          hasCustomFilters={hasCustomFilters}
          onResetFilters={handleResetFilters}
          onSelectClaim={onSelectClaim}
          onSort={handleSort}
          renderSortIcon={renderSortIcon}
        />
      )}

      {activeTab === 'companhias' && (
        <InsurerRankingSubView
          analytics={analytics}
          onDrillDownInsurer={(insurer) => {
            setFilters((prev) => ({ ...prev, insurer }));
            setActiveTab('geral');
          }}
        />
      )}

      {activeTab === 'funil' && (
        <FunnelAndStalledSubView
          analytics={analytics}
          stalledThresholdDays={Math.max(1, workflowConfig.stalledDaysThreshold || 5)}
          onSelectClaim={onSelectClaim}
          onDrillDownStage={(stage) => {
            setFilters((prev) => ({ ...prev, stage }));
            setActiveTab('geral');
          }}
        />
      )}

      {activeTab === 'pendencias' && (
        <PendenciesSubView analytics={analytics} onSelectClaim={onSelectClaim} />
      )}

      {activeTab === 'mensal' && (
        <MonthlyAndTypesSubView
          analytics={analytics}
          onDrillDownPolicyType={(policyType) => {
            setFilters((prev) => ({ ...prev, policyType }));
            setActiveTab('geral');
          }}
          onDrillDownOccurrenceType={(occurrenceType) => {
            setFilters((prev) => ({ ...prev, occurrenceType }));
            setActiveTab('geral');
          }}
        />
      )}

      {activeTab === 'cobrancas' && (
        <ChargesAndShopsSubView analytics={analytics} onSelectClaim={onSelectClaim} />
      )}
    </div>
  );
}

interface GeneralProgressTableProps {
  rows: EnrichedClaimReportRow[];
  referenceDateYmd: string;
  hasCustomFilters: boolean;
  onResetFilters: () => void;
  onSelectClaim: (claim: ClaimRecord) => void;
  onSort: (field: SortField) => void;
  renderSortIcon: (field: SortField) => React.ReactNode;
}

function GeneralProgressTable({
  rows,
  referenceDateYmd,
  hasCustomFilters,
  onResetFilters,
  onSelectClaim,
  onSort,
  renderSortIcon,
}: GeneralProgressTableProps) {
  if (rows.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h3 className="font-display font-semibold text-base text-slate-900">
          Nenhum sinistro encontrado para os filtros aplicados
        </h3>
        <p className="text-sm text-slate-500 mt-1 mb-5 max-w-md mx-auto">
          Ajuste a situação (Em andamento / Encerrados / Todos), companhia, ramo ou período para
          visualizar os dados do relatório.
        </p>
        {hasCustomFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-md hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar filtros padrão</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-sm text-slate-900">
            Relatório geral de andamento por companhia, tipo e datas
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dias em andamento calculados da <strong>data do aviso à companhia</strong> até a data
            atual de referência ({formatDateBR(referenceDateYmd)}) ou encerramento. Clique em uma
            linha para abrir o sinistro.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {rows.length} registro(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-2.5 px-4 whitespace-nowrap">Protocolo / Nº Cia</th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onSort('clientName')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Segurado
                  {renderSortIcon('clientName')}
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onSort('insurer')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Companhia
                  {renderSortIcon('insurer')}
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onSort('policyType')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Ramo · Tipo
                  {renderSortIcon('policyType')}
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => onSort('occurrenceDateYmd')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Data Sinistro
                  {renderSortIcon('occurrenceDateYmd')}
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => onSort('entryDateYmd')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Data Entrada
                  {renderSortIcon('entryDateYmd')}
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => onSort('notifiedDateYmd')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Aviso à Cia
                  {renderSortIcon('notifiedDateYmd')}
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap text-right">Data Atual / Enc.</th>
              <th className="py-2.5 px-4 whitespace-nowrap text-right">
                <button
                  type="button"
                  onClick={() => onSort('daysSinceNotice')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Dias em Andam.
                  {renderSortIcon('daysSinceNotice')}
                </button>
              </th>
              <th className="py-2.5 px-4 whitespace-nowrap">
                <button
                  type="button"
                  onClick={() => onSort('stage')}
                  className="inline-flex items-center hover:text-slate-900"
                >
                  Etapa &amp; SLA
                  {renderSortIcon('stage')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-sm">
            {rows.map((r) => {
              const daysTone =
                r.daysSinceNotice === null
                  ? 'text-amber-700'
                  : r.isClosed
                  ? 'text-emerald-700'
                  : r.daysSinceNotice >= 30 || r.sla.state === 'overdue'
                  ? 'text-red-700'
                  : r.daysSinceNotice >= 15
                  ? 'text-amber-700'
                  : 'text-slate-900';

              return (
                <tr
                  key={r.claim.id}
                  onClick={() => onSelectClaim(r.claim)}
                  className="hover:bg-slate-50 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                    <div>{r.claim.protocol}</div>
                    {r.claim.insurerClaimNumber && (
                      <div className="text-[11px] text-slate-500">
                        Nº {r.claim.insurerClaimNumber}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-4 min-w-[170px]">
                    <div className="font-medium text-slate-900 leading-snug">
                      {r.claim.clientName}
                    </div>
                    <div className="text-xs text-slate-500 font-mono">
                      {r.claim.vehiclePlate ? `${r.claim.vehiclePlate} · ` : ''}
                      {r.claim.policyNumber || 'Sem apólice'}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                    {r.insurer}
                  </td>
                  <td className="py-2.5 px-4 text-xs min-w-[170px]">
                    <div className="font-medium text-slate-900">{r.policyType}</div>
                    <div
                      className="text-slate-600 truncate max-w-[220px]"
                      title={r.effectiveTypeLabel}
                    >
                      {r.effectiveTypeLabel}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {formatDateBR(r.occurrenceDateYmd)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                    {formatDateBR(r.entryDateYmd)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    {r.notifiedDateYmd ? (
                      <span className="text-slate-800">{formatDateBR(r.notifiedDateYmd)}</span>
                    ) : (
                      <span className="text-amber-700 font-medium">Aguard. aviso</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                    <div className={r.isClosed ? 'text-emerald-700 font-medium' : 'text-slate-700'}>
                      {formatDateBR(r.endOrRefDateYmd)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {r.isClosed ? 'Encerrado' : 'Data atual'}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    {r.daysSinceNotice !== null ? (
                      <>
                        <div className={`text-sm font-bold ${daysTone}`}>
                          {r.daysSinceNotice} {r.daysSinceNotice === 1 ? 'dia' : 'dias'}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Entrada: {r.daysSinceEntry}d
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-xs font-semibold text-amber-700">Aguard. aviso</div>
                        <div className="text-[11px] text-slate-400">
                          Entrada: {r.daysSinceEntry}d
                        </div>
                      </>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-xs min-w-[180px]">
                    <div className="font-medium text-slate-800">{r.claim.stage}</div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <SlaStatusText sla={r.sla} />
                      {r.workflowSummaryStatus && !r.isClosed && (
                        <span
                          className={`text-[11px] font-medium truncate max-w-[140px] ${getWorkflowStatusTone(
                            r.workflowSummaryStatus
                          )}`}
                        >
                          · {r.workflowSummaryStatus}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
