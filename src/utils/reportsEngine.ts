import {
  CLAIM_STAGES,
  type BoletoStatus,
  type ClaimRecord,
  type ClaimStage,
  type RepairShop,
  type WorkflowAutomationConfig,
  type WorkflowStatus,
} from '../types/claims';
import { getClaimDisplayCoverage } from './coverageDisplay';
import { computeSlaStatus, type SlaStatusInfo } from './storage';
import {
  DEFAULT_WORKFLOW_CONFIG,
  diffDaysYmd,
  getTodayYmd,
  isClaimFinalized,
  isValidYmd,
  resolveClaimWorkflowSummaryStatus,
} from './workflowEngine';

export type ReportStatusScope = 'em_andamento' | 'encerrados' | 'todos';
export type ReportDateField = 'aviso' | 'entrada' | 'sinistro';
export type ReportTabKey =
  | 'geral'
  | 'companhias'
  | 'funil'
  | 'pendencias'
  | 'mensal'
  | 'cobrancas';

export interface ReportFilters {
  statusScope: ReportStatusScope;
  insurer: string; // 'Todas' or exact insurer
  policyType: string; // 'Todos' or exact policyType
  occurrenceType: string; // 'Todos' or exact occurrence/coverage type
  stage: 'Todas' | ClaimStage;
  dateField: ReportDateField;
  dateFrom: string; // YYYY-MM-DD or ''
  dateTo: string; // YYYY-MM-DD or ''
  searchQuery: string;
}

export interface ClaimChargeStats {
  total: number;
  whatsapp: number;
  email: number;
  interno: number;
  seguradora: number;
  cliente: number;
  oficina: number;
}

export interface EnrichedClaimReportRow {
  claim: ClaimRecord;
  isClosed: boolean;
  insurer: string;
  policyType: string;
  effectiveTypeLabel: string;
  occurrenceDateYmd: string | null;
  entryDateYmd: string;
  notifiedDateYmd: string | null;
  closedDateYmd: string | null;
  endOrRefDateYmd: string;
  /** Primary metric confirmed by user: days from insurer notification date until reference date (or closure date). Null if insurer was not notified yet. */
  daysSinceNotice: number | null;
  /** Auxiliary metric: days from entry date until reference date (or closure date). */
  daysSinceEntry: number;
  /** Auxiliary metric: days from occurrence date until reference date (or closure date). */
  daysSinceOccurrence: number | null;
  /** Internal turnaround: days from entry date until insurer notification date. */
  daysToNotify: number | null;
  stalledDays: number;
  isStalled: boolean;
  awaitingReturnDays: number | null;
  awaitingReturnFrom: 'seguradora' | 'cliente' | 'oficina' | null;
  sla: SlaStatusInfo;
  workflowSummaryStatus: WorkflowStatus | null;
  overdueStepsCount: number;
  docsReceived: number;
  docsTotal: number;
  docsPendingCount: number;
  missingDocsLabels: string[];
  boletoStatus: BoletoStatus;
  estimatedLossAmount: number | null;
  responsible: string;
  chargeStats: ClaimChargeStats;
  workshopName: string | null;
}

export interface ReportKPIs {
  total: number;
  activeCount: number;
  closedCount: number;
  notifiedCount: number;
  awaitingNoticeCount: number;
  avgDaysSinceNotice: number | null;
  medianDaysSinceNotice: number | null;
  maxDaysSinceNotice: number | null;
  avgDaysSinceEntry: number | null;
  slaOverdueCount: number;
  workflowOverdueCount: number;
  stalledCount: number;
  pendingDocsClaimsCount: number;
  pendingBoletoCount: number;
  totalEstimatedLoss: number;
  estimatedLossCount: number;
}

export interface InsurerRankingRow {
  insurer: string;
  total: number;
  active: number;
  closed: number;
  awaitingNotice: number;
  avgDaysSinceNotice: number | null;
  maxDaysSinceNotice: number | null;
  avgDaysToNotify: number | null;
  slaOverdue: number;
  slaCompliancePct: number | null;
  pendingDocsClaims: number;
  stalled: number;
  totalEstimatedLoss: number;
}

export interface StageFunnelRow {
  stage: ClaimStage;
  count: number;
  sharePct: number;
  avgDaysSinceNotice: number | null;
  avgDaysSinceEntry: number | null;
  slaOverdueCount: number;
}

export interface WorkflowBottleneckRow {
  status: WorkflowStatus;
  count: number;
  sharePct: number;
  avgDaysSinceNotice: number | null;
}

export interface MonthlyEvolutionPoint {
  monthKey: string; // YYYY-MM
  label: string; // MMM/AA
  entries: number;
  notified: number;
  closed: number;
  estimatedLoss: number;
}

export interface TypeBreakdownRow {
  label: string;
  count: number;
  active: number;
  closed: number;
  sharePct: number;
  avgDaysSinceNotice: number | null;
  totalEstimatedLoss: number;
}

export interface ResponsibleWorkloadRow {
  responsible: string;
  total: number;
  active: number;
  closed: number;
  overdueSteps: number;
  stalled: number;
  chargesCount: number;
  avgDaysSinceNotice: number | null;
}

export interface WorkshopReportRow {
  shopName: string;
  city: string;
  totalClaims: number;
  activeClaims: number;
  closedClaims: number;
  avgDaysSinceNotice: number | null;
  overdueClaims: number;
  claims: EnrichedClaimReportRow[];
}

export interface ReportAnalyticsSnapshot {
  kpis: ReportKPIs;
  insurerRankings: InsurerRankingRow[];
  stageFunnel: StageFunnelRow[];
  workflowBottlenecks: WorkflowBottleneckRow[];
  stalledRows: EnrichedClaimReportRow[];
  noReturnRows: EnrichedClaimReportRow[];
  pendingDocsRows: EnrichedClaimReportRow[];
  pendingBoletoRows: EnrichedClaimReportRow[];
  monthlyEvolution: MonthlyEvolutionPoint[];
  policyTypeBreakdown: TypeBreakdownRow[];
  occurrenceTypeBreakdown: TypeBreakdownRow[];
  chargeTotals: ClaimChargeStats;
  responsibles: ResponsibleWorkloadRow[];
  workshops: WorkshopReportRow[];
}

/**
 * Converts an ISO timestamp or YYYY-MM-DD string into a local YYYY-MM-DD date string without timezone drift.
 */
export function extractLocalYmd(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (isValidYmd(trimmed.slice(0, 10))) {
    return trimmed.slice(0, 10);
  }
  return null;
}

/**
 * Parses Brazilian currency or numeric strings like "R$ 4.500,00", "1250,50", "8000" into a finite number.
 */
export function parseEstimatedLossBRL(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return null;

  let normalized = cleaned;
  const hasComma = normalized.includes(',');
  const hasDot = normalized.includes('.');

  if (hasComma && hasDot) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      // Brazilian format: 12.345,67
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 12,345.67
      normalized = normalized.replace(/,/g, '');
    }
  } else if (hasComma) {
    // 4500,50
    normalized = normalized.replace(',', '.');
  } else if (hasDot) {
    // Could be 4.500 (thousands) or 4500.50 (decimal)
    const parts = normalized.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      normalized = normalized.replace(/\./g, '');
    }
  }

  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return num;
}

export function formatCurrencyBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  });
}

function resolveClosedDateYmd(claim: ClaimRecord): string | null {
  if (!isClaimFinalized(claim)) return null;

  if (claim.workflow?.finalizedAt) {
    const wfFinal = extractLocalYmd(claim.workflow.finalizedAt);
    if (wfFinal) return wfFinal;
  }

  // Fallback: inspect claim history from newest to oldest for stage move to settled/closed
  for (let i = claim.history.length - 1; i >= 0; i -= 1) {
    const entry = claim.history[i];
    const actionLower = (entry.action ?? '').toLowerCase();
    if (
      actionLower.includes('pagamento efetivado') ||
      actionLower.includes('encerrado') ||
      actionLower.includes('finalizado')
    ) {
      const ymd = extractLocalYmd(entry.timestamp);
      if (ymd) return ymd;
    }
  }

  // Fallback: latest workflow completion or history timestamp
  const lastHist = claim.history[claim.history.length - 1];
  if (lastHist?.timestamp) {
    return extractLocalYmd(lastHist.timestamp);
  }
  return extractLocalYmd(claim.createdAt);
}

function resolveNotifiedDateYmd(claim: ClaimRecord): string | null {
  if (claim.workflow?.insurerNotifiedAt && isValidYmd(claim.workflow.insurerNotifiedAt)) {
    return claim.workflow.insurerNotifiedAt.slice(0, 10);
  }
  if (claim.emailSentAt) {
    return extractLocalYmd(claim.emailSentAt);
  }
  return null;
}

function resolveEffectiveTypeLabel(claim: ClaimRecord): string {
  const displayCov = getClaimDisplayCoverage(claim).trim();
  const occ = (claim.occurrenceType ?? '').trim();
  if (occ && occ.toLowerCase() !== 'outro') {
    return occ;
  }
  return displayCov || occ || claim.coverage || 'Não informado';
}

function computeClaimChargeStats(claim: ClaimRecord): ClaimChargeStats {
  const stats: ClaimChargeStats = {
    total: 0,
    whatsapp: 0,
    email: 0,
    interno: 0,
    seguradora: 0,
    cliente: 0,
    oficina: 0,
  };
  const steps = claim.workflow?.steps ?? [];
  for (const step of steps) {
    for (const act of step.actionHistory ?? []) {
      if (act.kind !== 'charge') continue;
      stats.total += 1;
      if (act.channel === 'whatsapp') stats.whatsapp += 1;
      else if (act.channel === 'email') stats.email += 1;
      else stats.interno += 1;

      if (act.target === 'seguradora') stats.seguradora += 1;
      else if (act.target === 'cliente') stats.cliente += 1;
      else if (act.target === 'oficina') stats.oficina += 1;
    }
  }
  return stats;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
}

export function computeEnrichedReportRows(
  claims: ClaimRecord[],
  workflowConfig: WorkflowAutomationConfig = DEFAULT_WORKFLOW_CONFIG,
  referenceDateYmd: string = getTodayYmd()
): EnrichedClaimReportRow[] {
  const safeRefYmd = isValidYmd(referenceDateYmd) ? referenceDateYmd.slice(0, 10) : getTodayYmd();
  const stalledThreshold = Math.max(1, workflowConfig.stalledDaysThreshold || 5);

  return claims.map((claim) => {
    const isClosed = isClaimFinalized(claim);
    const entryDateYmd = extractLocalYmd(claim.createdAt) ?? safeRefYmd;
    const occurrenceDateYmd = extractLocalYmd(claim.occurrenceDate);
    const notifiedDateYmd = resolveNotifiedDateYmd(claim);
    const closedDateYmd = isClosed ? resolveClosedDateYmd(claim) ?? safeRefYmd : null;
    const endOrRefDateYmd = closedDateYmd ?? safeRefYmd;

    const daysSinceNotice = notifiedDateYmd
      ? Math.max(0, diffDaysYmd(notifiedDateYmd, endOrRefDateYmd))
      : null;

    const daysSinceEntry = Math.max(0, diffDaysYmd(entryDateYmd, endOrRefDateYmd));

    const daysSinceOccurrence = occurrenceDateYmd
      ? Math.max(0, diffDaysYmd(occurrenceDateYmd, endOrRefDateYmd))
      : null;

    const daysToNotify = notifiedDateYmd
      ? Math.max(0, diffDaysYmd(entryDateYmd, notifiedDateYmd))
      : null;

    // Stalled & awaiting return calculations
    const lastHistIso = claim.history[claim.history.length - 1]?.timestamp ?? claim.createdAt;
    const lastActIso = claim.workflow?.lastActivityAt || lastHistIso;
    const lastActYmd = extractLocalYmd(lastActIso) ?? entryDateYmd;
    const stalledDays = isClosed ? 0 : Math.max(0, diffDaysYmd(lastActYmd, safeRefYmd));
    const isStalled = !isClosed && stalledDays >= stalledThreshold;

    const awaitingReturnYmd = !isClosed ? extractLocalYmd(claim.workflow?.awaitingReturnSince) : null;
    const awaitingReturnDays = awaitingReturnYmd
      ? Math.max(0, diffDaysYmd(awaitingReturnYmd, safeRefYmd))
      : null;

    const sla = computeSlaStatus(claim);
    const workflowSummaryStatus = claim.workflow?.activated
      ? resolveClaimWorkflowSummaryStatus(claim, workflowConfig, safeRefYmd)
      : null;

    let overdueStepsCount = 0;
    if (!isClosed && claim.workflow?.activated) {
      for (const step of claim.workflow.steps) {
        if (step.completedAt || step.canceledAt || !step.dueDate) continue;
        if (diffDaysYmd(safeRefYmd, step.dueDate) < 0) {
          overdueStepsCount += 1;
        }
      }
    }

    const checklist = Array.isArray(claim.checklist) ? claim.checklist : [];
    const docsTotal = checklist.length;
    const docsReceived = checklist.filter((item) => item.received).length;
    const missingDocsLabels = checklist.filter((item) => !item.received).map((item) => item.label);
    const docsPendingCount = missingDocsLabels.length;

    const estimatedLossAmount = parseEstimatedLossBRL(claim.estimatedLoss);
    const responsible =
      (claim.workflow?.defaultResponsible ?? '').trim() ||
      workflowConfig.defaultResponsible ||
      'Operador Corretora';

    const chargeStats = computeClaimChargeStats(claim);
    const workshopName =
      (claim.workshopNotified?.shopName ?? '').trim() ||
      (claim.workshopsNotified?.[0]?.shopName ?? '').trim() ||
      (claim.insuredWorkshop?.shopName ?? '').trim() ||
      (claim.thirdParties?.find((tp) => tp.workshop?.shopName?.trim())?.workshop?.shopName ?? '').trim() ||
      (claim.repairAssistCompany ?? '').trim() ||
      null;

    return {
      claim,
      isClosed,
      insurer: (claim.insurer ?? '').trim() || 'Não informada',
      policyType: (claim.policyType ?? '').trim() || 'Outros',
      effectiveTypeLabel: resolveEffectiveTypeLabel(claim),
      occurrenceDateYmd,
      entryDateYmd,
      notifiedDateYmd,
      closedDateYmd,
      endOrRefDateYmd,
      daysSinceNotice,
      daysSinceEntry,
      daysSinceOccurrence,
      daysToNotify,
      stalledDays,
      isStalled,
      awaitingReturnDays,
      awaitingReturnFrom: claim.workflow?.awaitingReturnFrom ?? null,
      sla,
      workflowSummaryStatus,
      overdueStepsCount,
      docsReceived,
      docsTotal,
      docsPendingCount,
      missingDocsLabels,
      boletoStatus: claim.boletoStatus,
      estimatedLossAmount,
      responsible,
      chargeStats,
      workshopName,
    };
  });
}

export function filterReportRows(
  rows: EnrichedClaimReportRow[],
  filters: ReportFilters
): EnrichedClaimReportRow[] {
  const q = filters.searchQuery.trim().toLowerCase();

  return rows.filter((row) => {
    if (filters.statusScope === 'em_andamento' && row.isClosed) return false;
    if (filters.statusScope === 'encerrados' && !row.isClosed) return false;

    if (filters.insurer !== 'Todas' && row.insurer !== filters.insurer) return false;
    if (filters.policyType !== 'Todos' && row.policyType !== filters.policyType) return false;
    if (filters.occurrenceType !== 'Todos' && row.effectiveTypeLabel !== filters.occurrenceType) {
      return false;
    }
    if (filters.stage !== 'Todas' && row.claim.stage !== filters.stage) return false;

    if (filters.dateFrom || filters.dateTo) {
      const targetDate =
        filters.dateField === 'aviso'
          ? row.notifiedDateYmd
          : filters.dateField === 'sinistro'
          ? row.occurrenceDateYmd
          : row.entryDateYmd;

      if (!targetDate) return false;
      if (filters.dateFrom && targetDate < filters.dateFrom) return false;
      if (filters.dateTo && targetDate > filters.dateTo) return false;
    }

    if (q) {
      const c = row.claim;
      const haystack = [
        c.protocol,
        c.insurerClaimNumber ?? '',
        c.clientName,
        c.clientPhone,
        c.policyNumber,
        c.vehiclePlate ?? '',
        row.insurer,
        row.policyType,
        row.effectiveTypeLabel,
        row.workshopName ?? '',
        row.responsible,
      ]
        .join(' ')
        .toLowerCase();

      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

const MONTH_ABBR_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${MONTH_ABBR_PT[(m - 1) % 12]}/${String(y).slice(2)}`;
}

export function computeReportAnalytics(
  rows: EnrichedClaimReportRow[],
  repairShops: RepairShop[],
  workflowConfig: WorkflowAutomationConfig = DEFAULT_WORKFLOW_CONFIG
): ReportAnalyticsSnapshot {
  const noticeDaysList: number[] = [];
  const entryDaysList: number[] = [];
  let activeCount = 0;
  let closedCount = 0;
  let awaitingNoticeCount = 0;
  let slaOverdueCount = 0;
  let workflowOverdueCount = 0;
  let stalledCount = 0;
  let pendingDocsClaimsCount = 0;
  let pendingBoletoCount = 0;
  let totalEstimatedLoss = 0;
  let estimatedLossCount = 0;

  const chargeTotals: ClaimChargeStats = {
    total: 0,
    whatsapp: 0,
    email: 0,
    interno: 0,
    seguradora: 0,
    cliente: 0,
    oficina: 0,
  };

  for (const r of rows) {
    if (r.isClosed) closedCount += 1;
    else activeCount += 1;

    if (r.daysSinceNotice !== null) noticeDaysList.push(r.daysSinceNotice);
    else awaitingNoticeCount += 1;

    entryDaysList.push(r.daysSinceEntry);

    if (r.sla.state === 'overdue') slaOverdueCount += 1;
    if (r.overdueStepsCount > 0) workflowOverdueCount += 1;
    if (r.isStalled) stalledCount += 1;
    if (!r.isClosed && r.docsPendingCount > 0) pendingDocsClaimsCount += 1;
    if (r.boletoStatus !== 'Pago') pendingBoletoCount += 1;

    if (r.estimatedLossAmount !== null) {
      totalEstimatedLoss += r.estimatedLossAmount;
      estimatedLossCount += 1;
    }

    chargeTotals.total += r.chargeStats.total;
    chargeTotals.whatsapp += r.chargeStats.whatsapp;
    chargeTotals.email += r.chargeStats.email;
    chargeTotals.interno += r.chargeStats.interno;
    chargeTotals.seguradora += r.chargeStats.seguradora;
    chargeTotals.cliente += r.chargeStats.cliente;
    chargeTotals.oficina += r.chargeStats.oficina;
  }

  const kpis: ReportKPIs = {
    total: rows.length,
    activeCount,
    closedCount,
    notifiedCount: noticeDaysList.length,
    awaitingNoticeCount,
    avgDaysSinceNotice: average(noticeDaysList),
    medianDaysSinceNotice: median(noticeDaysList),
    maxDaysSinceNotice: noticeDaysList.length > 0 ? Math.max(...noticeDaysList) : null,
    avgDaysSinceEntry: average(entryDaysList),
    slaOverdueCount,
    workflowOverdueCount,
    stalledCount,
    pendingDocsClaimsCount,
    pendingBoletoCount,
    totalEstimatedLoss,
    estimatedLossCount,
  };

  // 2. Insurer Rankings
  const insurerMap = new Map<string, EnrichedClaimReportRow[]>();
  for (const r of rows) {
    const arr = insurerMap.get(r.insurer) ?? [];
    arr.push(r);
    insurerMap.set(r.insurer, arr);
  }

  const insurerRankings: InsurerRankingRow[] = Array.from(insurerMap.entries())
    .map(([insurer, group]) => {
      const noticeVals = group
        .map((r) => r.daysSinceNotice)
        .filter((v): v is number => v !== null);
      const notifyLagVals = group
        .map((r) => r.daysToNotify)
        .filter((v): v is number => v !== null);
      const active = group.filter((r) => !r.isClosed).length;
      const closed = group.length - active;
      const awaitingNotice = group.filter((r) => r.daysSinceNotice === null).length;
      const slaOverdue = group.filter((r) => r.sla.state === 'overdue').length;
      const notifiedTotal = noticeVals.length;
      const slaCompliancePct =
        notifiedTotal > 0 ? Math.round(((notifiedTotal - slaOverdue) / notifiedTotal) * 100) : null;

      return {
        insurer,
        total: group.length,
        active,
        closed,
        awaitingNotice,
        avgDaysSinceNotice: average(noticeVals),
        maxDaysSinceNotice: noticeVals.length > 0 ? Math.max(...noticeVals) : null,
        avgDaysToNotify: average(notifyLagVals),
        slaOverdue,
        slaCompliancePct,
        pendingDocsClaims: group.filter((r) => !r.isClosed && r.docsPendingCount > 0).length,
        stalled: group.filter((r) => r.isStalled).length,
        totalEstimatedLoss: group.reduce((acc, r) => acc + (r.estimatedLossAmount ?? 0), 0),
      };
    })
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return (b.avgDaysSinceNotice ?? -1) - (a.avgDaysSinceNotice ?? -1);
    });

  // 3. Stage Funnel & Workflow Bottlenecks
  const totalBase = Math.max(1, rows.length);
  const stageFunnel: StageFunnelRow[] = CLAIM_STAGES.map((stage) => {
    const group = rows.filter((r) => r.claim.stage === stage);
    const noticeVals = group
      .map((r) => r.daysSinceNotice)
      .filter((v): v is number => v !== null);
    return {
      stage,
      count: group.length,
      sharePct: Math.round((group.length / totalBase) * 100),
      avgDaysSinceNotice: average(noticeVals),
      avgDaysSinceEntry: average(group.map((r) => r.daysSinceEntry)),
      slaOverdueCount: group.filter((r) => r.sla.state === 'overdue').length,
    };
  });

  const wfMap = new Map<WorkflowStatus, EnrichedClaimReportRow[]>();
  const activeWithWf = rows.filter((r) => !r.isClosed && r.workflowSummaryStatus);
  for (const r of activeWithWf) {
    const st = r.workflowSummaryStatus!;
    const arr = wfMap.get(st) ?? [];
    arr.push(r);
    wfMap.set(st, arr);
  }
  const wfBase = Math.max(1, activeWithWf.length);
  const workflowBottlenecks: WorkflowBottleneckRow[] = Array.from(wfMap.entries())
    .map(([status, group]) => ({
      status,
      count: group.length,
      sharePct: Math.round((group.length / wfBase) * 100),
      avgDaysSinceNotice: average(
        group.map((r) => r.daysSinceNotice).filter((v): v is number => v !== null)
      ),
    }))
    .sort((a, b) => b.count - a.count);

  const stalledRows = rows
    .filter((r) => r.isStalled)
    .sort((a, b) => b.stalledDays - a.stalledDays);

  const noReturnThreshold = Math.max(0, workflowConfig.noReturnDaysThreshold ?? 3);
  const noReturnRows = rows
    .filter((r) => r.awaitingReturnDays !== null && r.awaitingReturnDays >= noReturnThreshold)
    .sort((a, b) => (b.awaitingReturnDays ?? 0) - (a.awaitingReturnDays ?? 0));

  // 4. Pending Documents & Boletos
  const pendingDocsRows = rows
    .filter((r) => r.docsPendingCount > 0)
    .sort((a, b) => {
      if (a.isClosed !== b.isClosed) return a.isClosed ? 1 : -1;
      if (b.docsPendingCount !== a.docsPendingCount) return b.docsPendingCount - a.docsPendingCount;
      return (b.daysSinceNotice ?? b.daysSinceEntry) - (a.daysSinceNotice ?? a.daysSinceEntry);
    });

  const pendingBoletoRows = rows
    .filter((r) => r.boletoStatus !== 'Pago')
    .sort((a, b) => {
      if (a.boletoStatus !== b.boletoStatus) {
        return a.boletoStatus === 'Pendente' ? -1 : 1;
      }
      return (b.daysSinceNotice ?? b.daysSinceEntry) - (a.daysSinceNotice ?? a.daysSinceEntry);
    });

  // 5. Monthly Evolution & Types Breakdown
  const monthSet = new Set<string>();
  for (const r of rows) {
    if (r.entryDateYmd) monthSet.add(r.entryDateYmd.slice(0, 7));
    if (r.notifiedDateYmd) monthSet.add(r.notifiedDateYmd.slice(0, 7));
    if (r.closedDateYmd) monthSet.add(r.closedDateYmd.slice(0, 7));
  }
  const sortedMonths = Array.from(monthSet).sort().slice(-12);
  const monthlyEvolution: MonthlyEvolutionPoint[] = sortedMonths.map((monthKey) => {
    const entries = rows.filter((r) => r.entryDateYmd.slice(0, 7) === monthKey).length;
    const notified = rows.filter((r) => r.notifiedDateYmd?.slice(0, 7) === monthKey).length;
    const closed = rows.filter((r) => r.closedDateYmd?.slice(0, 7) === monthKey).length;
    const estimatedLoss = rows
      .filter((r) => r.entryDateYmd.slice(0, 7) === monthKey)
      .reduce((acc, r) => acc + (r.estimatedLossAmount ?? 0), 0);
    return {
      monthKey,
      label: formatMonthLabel(monthKey),
      entries,
      notified,
      closed,
      estimatedLoss,
    };
  });

  const buildTypeBreakdown = (
    keySelector: (r: EnrichedClaimReportRow) => string
  ): TypeBreakdownRow[] => {
    const map = new Map<string, EnrichedClaimReportRow[]>();
    for (const r of rows) {
      const k = keySelector(r);
      const arr = map.get(k) ?? [];
      arr.push(r);
      map.set(k, arr);
    }
    return Array.from(map.entries())
      .map(([label, group]) => {
        const active = group.filter((r) => !r.isClosed).length;
        return {
          label,
          count: group.length,
          active,
          closed: group.length - active,
          sharePct: Math.round((group.length / totalBase) * 100),
          avgDaysSinceNotice: average(
            group.map((r) => r.daysSinceNotice).filter((v): v is number => v !== null)
          ),
          totalEstimatedLoss: group.reduce((acc, r) => acc + (r.estimatedLossAmount ?? 0), 0),
        };
      })
      .sort((a, b) => b.count - a.count);
  };

  const policyTypeBreakdown = buildTypeBreakdown((r) => r.policyType);
  const occurrenceTypeBreakdown = buildTypeBreakdown((r) => r.effectiveTypeLabel);

  // 6. Responsibles & Workshops
  const respMap = new Map<string, EnrichedClaimReportRow[]>();
  for (const r of rows) {
    const arr = respMap.get(r.responsible) ?? [];
    arr.push(r);
    respMap.set(r.responsible, arr);
  }
  const responsibles: ResponsibleWorkloadRow[] = Array.from(respMap.entries())
    .map(([responsible, group]) => {
      const active = group.filter((r) => !r.isClosed).length;
      return {
        responsible,
        total: group.length,
        active,
        closed: group.length - active,
        overdueSteps: group.reduce((acc, r) => acc + r.overdueStepsCount, 0),
        stalled: group.filter((r) => r.isStalled).length,
        chargesCount: group.reduce((acc, r) => acc + r.chargeStats.total, 0),
        avgDaysSinceNotice: average(
          group.map((r) => r.daysSinceNotice).filter((v): v is number => v !== null)
        ),
      };
    })
    .sort((a, b) => b.total - a.total);

  const shopMetaByNorm = new Map<string, RepairShop>();
  for (const s of repairShops) {
    shopMetaByNorm.set(s.name.trim().toLowerCase(), s);
  }

  const shopMap = new Map<string, EnrichedClaimReportRow[]>();
  for (const r of rows) {
    if (!r.workshopName) continue;
    const arr = shopMap.get(r.workshopName) ?? [];
    arr.push(r);
    shopMap.set(r.workshopName, arr);
  }

  const workshops: WorkshopReportRow[] = Array.from(shopMap.entries())
    .map(([shopName, group]) => {
      const meta = shopMetaByNorm.get(shopName.trim().toLowerCase());
      const activeClaims = group.filter((r) => !r.isClosed).length;
      return {
        shopName,
        city: meta?.city || '—',
        totalClaims: group.length,
        activeClaims,
        closedClaims: group.length - activeClaims,
        avgDaysSinceNotice: average(
          group.map((r) => r.daysSinceNotice).filter((v): v is number => v !== null)
        ),
        overdueClaims: group.filter((r) => r.sla.state === 'overdue' || r.overdueStepsCount > 0)
          .length,
        claims: group,
      };
    })
    .sort((a, b) => b.activeClaims - a.activeClaims || b.totalClaims - a.totalClaims);

  return {
    kpis,
    insurerRankings,
    stageFunnel,
    workflowBottlenecks,
    stalledRows,
    noReturnRows,
    pendingDocsRows,
    pendingBoletoRows,
    monthlyEvolution,
    policyTypeBreakdown,
    occurrenceTypeBreakdown,
    chargeTotals,
    responsibles,
    workshops,
  };
}
