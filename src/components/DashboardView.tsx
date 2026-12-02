import { useMemo, useState } from 'react';
import {
  Search,
  Columns3,
  List,
  ChevronRight,
  FolderOpen,
  Wrench,
  Mail,
  Plus,
  Trash2,
  CalendarClock,
  AlertCircle,
  Clock,
  CheckCircle2,
  MessageSquare,
} from 'lucide-react';
import {
  CLAIM_STAGES,
  type ClaimRecord,
  type ClaimStage,
  type PolicyType,
  type PolicyTypeDefinition,
  type WorkflowAutomationConfig,
} from '../types/claims';
import {
  computeSlaStatus,
  formatDateBR,
  getAllPolicyTypeNames,
  isSeedTestClaim,
} from '../utils/storage';
import {
  getClaimDisplayCoverage,
  hasNarrowedCoverageDisplay,
} from '../utils/coverageDisplay';
import {
  DEFAULT_WORKFLOW_CONFIG,
  resolveClaimWorkflowSummaryStatus,
} from '../utils/workflowEngine';
import { getWorkflowStatusTone } from './ClaimWorkflowTab';
import { BoletoStatusBadge, SlaStatusText } from './StatusText';
import {
  computePendencyProgress,
  getNormalizedPendenciesTracker,
  getPendencyStatusMeta,
} from '../utils/pendenciesTracker';

interface DashboardViewProps {
  claims: ClaimRecord[];
  policyTypes?: PolicyTypeDefinition[];
  workflowConfig?: WorkflowAutomationConfig;
  agendaUrgentCount?: number;
  onSelectClaim: (claim: ClaimRecord) => void;
  onMoveStage: (claimId: string, nextStage: ClaimStage) => void;
  onOpenNewClaim: () => void;
  onOpenFlowIntake?: () => void;
  onOpenAgenda?: () => void;
  onPurgeTestClaims?: () => void;
}

export function DashboardView({
  claims,
  policyTypes,
  workflowConfig = DEFAULT_WORKFLOW_CONFIG,
  agendaUrgentCount = 0,
  onSelectClaim,
  onMoveStage,
  onOpenNewClaim,
  onOpenFlowIntake,
  onOpenAgenda,
  onPurgeTestClaims,
}: DashboardViewProps) {
  const policyTypeOptions = useMemo(() => getAllPolicyTypeNames(policyTypes), [policyTypes]);
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Todos' | PolicyType>('Todos');
  const [insurerFilter, setInsurerFilter] = useState<string>('Todas');
  const [onlyPreliminary, setOnlyPreliminary] = useState(false);
  const [onlyPendencies, setOnlyPendencies] = useState(false);
  const [draggedClaimId, setDraggedClaimId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<ClaimStage | null>(null);

  const uniqueInsurers = useMemo(() => {
    const set = new Set(claims.map((c) => c.insurer));
    return ['Todas', ...Array.from(set).sort()];
  }, [claims]);

  const seedTestClaimsCount = useMemo(
    () => claims.filter((c) => isSeedTestClaim(c)).length,
    [claims]
  );

  const preliminaryCount = useMemo(
    () =>
      claims.filter(
        (c) =>
          c.isPreliminary ||
          (c.preliminaryStatus && c.preliminaryStatus !== 'Sinistro aberto na seguradora')
      ).length,
    [claims]
  );

  const pendenciesCount = useMemo(
    () =>
      claims.filter((c) => {
        const tracker = getNormalizedPendenciesTracker(c);
        return tracker.status === 'aberta' || tracker.status === 'parcial';
      }).length,
    [claims]
  );

  const filteredClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return claims.filter((c) => {
      if (typeFilter !== 'Todos' && c.policyType !== typeFilter) return false;
      if (insurerFilter !== 'Todas' && c.insurer !== insurerFilter) return false;
      if (
        onlyPreliminary &&
        !(
          c.isPreliminary ||
          (c.preliminaryStatus && c.preliminaryStatus !== 'Sinistro aberto na seguradora')
        )
      ) {
        return false;
      }
      if (onlyPendencies) {
        const tracker = getNormalizedPendenciesTracker(c);
        if (tracker.status !== 'aberta' && tracker.status !== 'parcial') {
          return false;
        }
      }
      if (!q) return true;
      const linkedMatch = (c.linkedWhatsappContacts ?? []).some(
        (lc) => lc.alias.toLowerCase().includes(q) || lc.phone.toLowerCase().includes(q)
      );
      const thirdPartyMatch =
        (c.thirdPartyInfo?.name ?? '').toLowerCase().includes(q) ||
        (c.thirdPartyInfo?.phone ?? '').toLowerCase().includes(q) ||
        (c.thirdPartyInfo?.vehiclePlate ?? '').toLowerCase().includes(q);
      const tracker = getNormalizedPendenciesTracker(c);
      const pendencyMatch =
        tracker.summaryText.toLowerCase().includes(q) ||
        tracker.items.some((item) => item.label.toLowerCase().includes(q)) ||
        (c.followUpChat ?? []).some((entry) => entry.message.toLowerCase().includes(q));
      return (
        c.clientName.toLowerCase().includes(q) ||
        c.clientPhone.toLowerCase().includes(q) ||
        (c.whatsappAlias ?? '').toLowerCase().includes(q) ||
        (c.whatsappPhone ?? '').toLowerCase().includes(q) ||
        (c.whatsappContactRelation ?? '').toLowerCase().includes(q) ||
        (c.preliminaryStatus ?? '').toLowerCase().includes(q) ||
        (c.occurrenceType ?? '').toLowerCase().includes(q) ||
        c.coverage.toLowerCase().includes(q) ||
        (c.coverageDisplay ?? '').toLowerCase().includes(q) ||
        (c.coverageSubEvents ?? []).some((ev) => ev.toLowerCase().includes(q)) ||
        c.protocol.toLowerCase().includes(q) ||
        (c.insurerClaimNumber ?? '').toLowerCase().includes(q) ||
        c.policyNumber.toLowerCase().includes(q) ||
        (c.vehiclePlate ?? '').toLowerCase().includes(q) ||
        c.insurer.toLowerCase().includes(q) ||
        linkedMatch ||
        thirdPartyMatch ||
        pendencyMatch
      );
    });
  }, [claims, searchQuery, typeFilter, insurerFilter, onlyPreliminary, onlyPendencies]);

  const summary = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let pendingDispatch = 0;
    let settled = 0;
    for (const c of claims) {
      if (c.stage === 'Pagamento efetivado ou encerrado') {
        settled += 1;
      } else {
        active += 1;
        const sla = computeSlaStatus(c);
        if (sla.state === 'overdue') overdue += 1;
        if (!c.emailSentAt) pendingDispatch += 1;
      }
    }
    return { active, overdue, pendingDispatch, settled };
  }, [claims]);

  const handleDropOnStage = (stage: ClaimStage) => {
    if (draggedClaimId) {
      onMoveStage(draggedClaimId, stage);
    }
    setDraggedClaimId(null);
    setDragOverStage(null);
  };

  return (
    <div className="space-y-6">
      {/* Compact Operational Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Sinistros em andamento</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {summary.active}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Prazo em atraso</p>
          <p
            className={`mt-1 text-2xl font-display font-bold tabular-nums ${
              summary.overdue > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {summary.overdue}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Aguardando disparo de e-mail</p>
          <p
            className={`mt-1 text-2xl font-display font-bold tabular-nums ${
              summary.pendingDispatch > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {summary.pendingDispatch}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Pagamentos efetivados / encerrados</p>
          <p className="mt-1 text-2xl font-display font-bold text-emerald-700 tabular-nums">
            {summary.settled}
          </p>
        </div>
      </div>

      {seedTestClaimsCount > 0 && onPurgeTestClaims && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 text-xs text-amber-950">
          <span>
            Existem <strong>{seedTestClaimsCount} sinistro(s) de exemplo/teste</strong> no painel.
            Remova todos de uma vez para manter apenas seus sinistros reais.
          </span>
          <button
            type="button"
            onClick={onPurgeTestClaims}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remover sinistros de teste</span>
          </button>
        </div>
      )}

      {/* Filter & View Mode Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrar por segurado, apelido WhatsApp, telefone, placa ou protocolo..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <select
            aria-label="Filtrar por tipo de apólice"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'Todos' | PolicyType)}
            className="px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="Todos">Todos os ramos</option>
            {policyTypeOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por seguradora"
            value={insurerFilter}
            onChange={(e) => setInsurerFilter(e.target.value)}
            className="px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {uniqueInsurers.map((ins) => (
              <option key={ins} value={ins}>
                {ins === 'Todas' ? 'Todas as seguradoras' : ins}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyPreliminary((v) => !v)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              onlyPreliminary
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Preliminares ({preliminaryCount})
          </button>

          <button
            type="button"
            onClick={() => setOnlyPendencies((v) => !v)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              onlyPendencies
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Pendências ({pendenciesCount})
          </button>

          {onOpenFlowIntake && (
            <button
              type="button"
              onClick={onOpenFlowIntake}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Comunicado Rápido (Flow)</span>
            </button>
          )}

          {onOpenAgenda && (
            <button
              type="button"
              onClick={onOpenAgenda}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 tabular-nums"
            >
              <CalendarClock className="w-3.5 h-3.5 text-slate-600" />
              <span>Agenda &amp; Prazos</span>
              {agendaUrgentCount > 0 && (
                <span className="font-mono text-red-700 font-bold">({agendaUrgentCount})</span>
              )}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'kanban'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns3 className="w-3.5 h-3.5" />
            <span>Kanban</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              viewMode === 'list'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Lista</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredClaims.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <FolderOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display font-semibold text-base text-slate-900">
            Nenhum sinistro encontrado para este filtro
          </h3>
          <p className="text-sm text-slate-500 mt-1 mb-5 max-w-md mx-auto">
            Ajuste os termos de busca acima ou registre um novo atendimento de sinistro.
          </p>
          <button
            type="button"
            onClick={onOpenNewClaim}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-md hover:bg-slate-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Abrir Sinistro</span>
          </button>
        </div>
      ) : viewMode === 'kanban' ? (
        /* 6-Column Kanban Board */
        <div className="overflow-x-auto pb-4 scrollbar-thin">
          <div className="grid grid-cols-6 gap-3 min-w-[1380px]">
            {CLAIM_STAGES.map((stage, stageIdx) => {
              const stageClaims = filteredClaims.filter((c) => c.stage === stage);
              const isDropTarget = dragOverStage === stage;

              return (
                <div
                  key={stage}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverStage(stage);
                  }}
                  onDragLeave={() => setDragOverStage(null)}
                  onDrop={() => handleDropOnStage(stage)}
                  className={`flex flex-col rounded-lg border transition-colors min-h-[520px] ${
                    isDropTarget
                      ? 'bg-blue-50/70 border-blue-400'
                      : 'bg-slate-100/80 border-slate-200'
                  }`}
                >
                  {/* Column Header */}
                  <div className="px-3 py-2.5 border-b border-slate-200 bg-white rounded-t-lg flex items-center justify-between gap-2">
                    <h3
                      className="text-xs font-semibold text-slate-900 leading-tight truncate"
                      title={stage}
                    >
                      {stage}
                    </h3>
                    <span className="text-xs font-mono font-semibold text-slate-500 tabular-nums shrink-0">
                      {stageClaims.length}
                    </span>
                  </div>

                  {/* Cards Stack */}
                  <div className="p-2.5 space-y-2.5 flex-1">
                    {stageClaims.map((claim) => {
                      const sla = computeSlaStatus(claim);
                      const completedDocs = claim.checklist.filter((d) => d.received).length;
                      const nextStage = CLAIM_STAGES[stageIdx + 1];

                      return (
                        <div
                          key={claim.id}
                          draggable
                          onDragStart={() => setDraggedClaimId(claim.id)}
                          onDragEnd={() => {
                            setDraggedClaimId(null);
                            setDragOverStage(null);
                          }}
                          onClick={() => onSelectClaim(claim)}
                          className="group bg-white border border-slate-200 hover:border-slate-400 rounded-md p-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 mb-1">
                            <span>{claim.protocol}</span>
                            <span>{formatDateBR(claim.occurrenceDate)}</span>
                          </div>

                          <h4 className="text-sm font-semibold text-slate-900 leading-snug group-hover:text-blue-700 transition-colors">
                            {claim.clientName}
                          </h4>

                          {(claim.whatsappAlias ||
                            (claim.whatsappPhone && claim.whatsappPhone !== claim.clientPhone)) && (
                            <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                              WhatsApp:{' '}
                              <span className="font-medium text-slate-800">
                                {claim.whatsappAlias || claim.whatsappPhone}
                              </span>
                              {claim.whatsappContactRelation
                                ? ` · ${claim.whatsappContactRelation}`
                                : ''}
                            </p>
                          )}

                          {/* Clean Unboxed Metadata */}
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                            {claim.insurer} · {claim.policyType}
                            {claim.vehiclePlate ? ` · ${claim.vehiclePlate}` : ''}
                            {claim.autoInvolvement && claim.autoInvolvement !== 'segurado'
                              ? ' · Terceiro'
                              : ''}
                          </p>
                          {(() => {
                            const displayCov = getClaimDisplayCoverage(claim);
                            const narrowed = hasNarrowedCoverageDisplay(claim);
                            const cardCoverageText = narrowed
                              ? displayCov
                              : claim.occurrenceType || displayCov;
                            return (
                              <p
                                className="text-xs text-slate-700 font-medium mt-0.5 truncate"
                                title={
                                  narrowed
                                    ? `${cardCoverageText} · Cobertura da apólice: ${claim.coverage}`
                                    : cardCoverageText
                                }
                              >
                                {cardCoverageText}
                              </p>
                            );
                          })()}
                          {claim.preliminaryStatus &&
                            claim.preliminaryStatus !== 'Sinistro aberto na seguradora' && (
                              <p className="text-[11px] font-medium text-amber-800 mt-0.5 truncate">
                                Flow: {claim.preliminaryStatus}
                                {claim.insuredLinkStatus === 'pendente'
                                  ? ' · Vínculo pendente'
                                  : ''}
                              </p>
                            )}
                          {claim.workflow?.activated && (
                            <p
                              className={`text-[11px] font-semibold mt-0.5 truncate ${getWorkflowStatusTone(
                                resolveClaimWorkflowSummaryStatus(claim, workflowConfig)
                              )}`}
                            >
                              Etapas: {resolveClaimWorkflowSummaryStatus(claim, workflowConfig)}
                              {claim.insurerClaimNumber ? (
                                <span className="font-mono text-slate-500 font-normal">
                                  {' '}
                                  · Nº {claim.insurerClaimNumber}
                                </span>
                              ) : null}
                            </p>
                          )}

                          {(() => {
                            const tracker = getNormalizedPendenciesTracker(claim);
                            const progress = computePendencyProgress(tracker);
                            const statusMeta = getPendencyStatusMeta(tracker.status);
                            const chatCount = claim.followUpChat?.length ?? 0;
                            const lastChatMsg =
                              chatCount > 0 ? claim.followUpChat![chatCount - 1].message : '';
                            const previewText = tracker.summaryText.trim() || lastChatMsg;
                            const showIndicator =
                              tracker.status !== 'sem_pendencias' ||
                              progress.total > 0 ||
                              progress.hasText ||
                              chatCount > 0;
                            if (!showIndicator) return null;

                            return (
                              <div className="mt-2 pt-2 border-t border-slate-100 space-y-0.5">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span
                                    className={`inline-flex items-center gap-1 font-semibold truncate ${statusMeta.textClass}`}
                                  >
                                    {tracker.status === 'completo' ? (
                                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                                    ) : tracker.status === 'parcial' ? (
                                      <Clock className="w-3 h-3 shrink-0" />
                                    ) : tracker.status === 'aberta' ? (
                                      <AlertCircle className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <MessageSquare className="w-3 h-3 shrink-0 text-slate-400" />
                                    )}
                                    <span className="truncate">
                                      {tracker.status === 'sem_pendencias'
                                        ? 'Acompanhamento'
                                        : statusMeta.label}
                                    </span>
                                  </span>
                                  <span className="font-mono tabular-nums text-slate-500 shrink-0">
                                    {progress.total > 0
                                      ? `${progress.done}/${progress.total} OK`
                                      : chatCount > 0
                                        ? `${chatCount} msg`
                                        : ''}
                                  </span>
                                </div>
                                {previewText && (
                                  <p
                                    className="text-[11px] text-slate-500 truncate"
                                    title={previewText}
                                  >
                                    {previewText}
                                  </p>
                                )}
                              </div>
                            );
                          })()}

                          <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <SlaStatusText sla={sla} />
                              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                                Docs {completedDocs}/{claim.checklist.length}
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <BoletoStatusBadge status={claim.boletoStatus} />
                              <div className="flex items-center gap-1.5 text-slate-400">
                                {claim.emailSentAt && (
                                  <span title="E-mail enviado à seguradora">
                                    <Mail className="w-3.5 h-3.5 text-slate-500" />
                                  </span>
                                )}
                                {claim.workshopNotified && (
                                  <span title={`Oficina avisada: ${claim.workshopNotified.shopName}`}>
                                    <Wrench className="w-3.5 h-3.5 text-slate-500" />
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {nextStage && (
                            <div className="mt-2.5 pt-2 border-t border-slate-100 flex justify-end">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onMoveStage(claim.id, nextStage);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                              >
                                <span>Avançar etapa</span>
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* High-Density List View */
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Protocolo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Cliente</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Seguradora · Ramo · Cobertura</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Etapa</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Boleto</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Prazo / SLA</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Docs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredClaims.map((claim) => {
                  const sla = computeSlaStatus(claim);
                  const completedDocs = claim.checklist.filter((d) => d.received).length;
                  return (
                    <tr
                      key={claim.id}
                      onClick={() => onSelectClaim(claim)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                        <div>{claim.protocol}</div>
                        <div className="text-slate-400">{formatDateBR(claim.occurrenceDate)}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{claim.clientName}</div>
                        {(claim.whatsappAlias ||
                          (claim.whatsappPhone && claim.whatsappPhone !== claim.clientPhone)) && (
                          <div className="text-xs text-slate-600">
                            WhatsApp: {claim.whatsappAlias || 'Contato'}
                            {claim.whatsappContactRelation
                              ? ` · ${claim.whatsappContactRelation}`
                              : ''}
                            {claim.whatsappPhone ? (
                              <span className="font-mono text-[11px] text-slate-500">
                                {' '}
                                · {claim.whatsappPhone}
                              </span>
                            ) : null}
                          </div>
                        )}
                        <div className="text-xs font-mono text-slate-500">{claim.clientPhone}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="text-slate-900">
                          {claim.insurer} · {claim.policyType}
                          {claim.vehiclePlate ? (
                            <span className="font-mono text-xs text-slate-600">
                              {' '}
                              · {claim.vehiclePlate}
                            </span>
                          ) : null}
                        </div>
                        {(() => {
                          const displayCov = getClaimDisplayCoverage(claim);
                          const narrowed = hasNarrowedCoverageDisplay(claim);
                          return (
                            <div
                              className="text-xs text-slate-600"
                              title={
                                narrowed
                                  ? `${displayCov} · Cobertura da apólice: ${claim.coverage}`
                                  : displayCov
                              }
                            >
                              {displayCov}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-slate-800 whitespace-nowrap">
                        <div>{claim.stage}</div>
                        {claim.preliminaryStatus &&
                          claim.preliminaryStatus !== 'Sinistro aberto na seguradora' && (
                            <div className="text-[11px] text-amber-800 font-normal">
                              Flow: {claim.preliminaryStatus}
                            </div>
                          )}
                        {(() => {
                          const tracker = getNormalizedPendenciesTracker(claim);
                          const progress = computePendencyProgress(tracker);
                          if (tracker.status === 'sem_pendencias' && progress.total === 0) {
                            return null;
                          }
                          const meta = getPendencyStatusMeta(tracker.status);
                          return (
                            <div className={`text-[11px] font-semibold ${meta.textClass}`}>
                              {meta.label}
                              {progress.total > 0 ? (
                                <span className="font-mono tabular-nums font-normal text-slate-500">
                                  {' '}
                                  · {progress.done}/{progress.total} OK
                                </span>
                              ) : null}
                            </div>
                          );
                        })()}
                        {claim.workflow?.activated && (
                          <div
                            className={`text-[11px] font-semibold ${getWorkflowStatusTone(
                              resolveClaimWorkflowSummaryStatus(claim, workflowConfig)
                            )}`}
                          >
                            {resolveClaimWorkflowSummaryStatus(claim, workflowConfig)}
                            {claim.insurerClaimNumber ? (
                              <span className="font-mono text-slate-500 font-normal">
                                {' '}
                                · Nº {claim.insurerClaimNumber}
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <BoletoStatusBadge status={claim.boletoStatus} />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <SlaStatusText sla={sla} />
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {completedDocs}/{claim.checklist.length}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
