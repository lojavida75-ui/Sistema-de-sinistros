import type { ClaimRecord, ClaimStage } from '../types/claims';
import { formatDateBR } from '../utils/storage';
import {
  formatCurrencyBRL,
  type EnrichedClaimReportRow,
  type ReportAnalyticsSnapshot,
} from '../utils/reportsEngine';
import { getWorkflowStatusTone } from './ClaimWorkflowTab';
import { BoletoStatusBadge, SlaStatusText } from './StatusText';

interface SubViewCommonProps {
  analytics: ReportAnalyticsSnapshot;
  onSelectClaim: (claim: ClaimRecord) => void;
  onDrillDownInsurer: (insurer: string) => void;
  onDrillDownStage: (stage: ClaimStage) => void;
  onDrillDownPolicyType: (policyType: string) => void;
  onDrillDownOccurrenceType: (occurrenceType: string) => void;
}

function EmptySection({ title, description }: { title: string; description: string }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="text-sm font-medium text-slate-800">{title}</p>
      <p className="text-xs text-slate-500 mt-1">{description}</p>
    </div>
  );
}

/**
 * 02. Ranking e Tempo Médio por Companhia
 */
export function InsurerRankingSubView({
  analytics,
  onDrillDownInsurer,
}: Pick<SubViewCommonProps, 'analytics' | 'onDrillDownInsurer'>) {
  const rows = analytics.insurerRankings;
  const maxTotal = Math.max(1, ...rows.map((r) => r.total));

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display font-semibold text-sm text-slate-900">
            Ranking e desempenho por companhia seguradora
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Clique em uma companhia para abrir os sinistros filtrados na tabela de Andamento Geral.
          </p>
        </div>
        <span className="text-xs font-mono text-slate-500 tabular-nums">
          {rows.length} companhia(s) no recorte
        </span>
      </div>

      {rows.length === 0 ? (
        <EmptySection
          title="Nenhuma companhia encontrada neste recorte"
          description="Ajuste os filtros superiores para visualizar o ranking por seguradora."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Companhia</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Total</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Em andam.</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Encerrados</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Sem aviso</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Média (Aviso)</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Máx. aberto</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">SLA atraso</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">No prazo</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Docs pend.</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Parados</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {rows.map((r) => {
                const barWidthPct = Math.max(6, Math.round((r.total / maxTotal) * 100));
                return (
                  <tr
                    key={r.insurer}
                    onClick={() => onDrillDownInsurer(r.insurer)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 min-w-[210px]">
                      <div className="font-medium text-slate-900">{r.insurer}</div>
                      <div className="mt-1.5 h-1.5 w-full max-w-[180px] bg-slate-100 rounded-xs overflow-hidden">
                        <div
                          className="h-full bg-slate-800"
                          style={{ width: `${barWidthPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {r.total}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {r.active}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                      {r.closed}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={r.awaitingNotice > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}>
                        {r.awaitingNotice}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {r.avgDaysSinceNotice !== null ? `${r.avgDaysSinceNotice}d` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {r.maxDaysSinceNotice !== null ? `${r.maxDaysSinceNotice}d` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={r.slaOverdue > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'}>
                        {r.slaOverdue}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      {r.slaCompliancePct !== null ? (
                        <span
                          className={
                            r.slaCompliancePct >= 80
                              ? 'text-emerald-700 font-semibold'
                              : r.slaCompliancePct >= 50
                              ? 'text-amber-700 font-semibold'
                              : 'text-red-700 font-semibold'
                          }
                        >
                          {r.slaCompliancePct}%
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {r.pendingDocsClaims}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={r.stalled > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}>
                        {r.stalled}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/**
 * 03. Funil de Etapas & Sinistros Parados
 */
export function FunnelAndStalledSubView({
  analytics,
  stalledThresholdDays,
  onSelectClaim,
  onDrillDownStage,
}: Pick<SubViewCommonProps, 'analytics' | 'onSelectClaim' | 'onDrillDownStage'> & {
  stalledThresholdDays: number;
}) {
  const maxStageCount = Math.max(1, ...analytics.stageFunnel.map((s) => s.count));

  return (
    <div className="space-y-6">
      {/* Top Split: Stage Funnel + Operational Workflow Bottlenecks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 6-Stage Pipeline Distribution */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Funil por etapa operacional
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Clique em uma etapa para filtrar os sinistros diretamente na tabela geral.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {analytics.stageFunnel.map((stageRow) => {
              const barPct =
                stageRow.count > 0 ? Math.max(4, Math.round((stageRow.count / maxStageCount) * 100)) : 0;
              return (
                <button
                  key={stageRow.stage}
                  type="button"
                  onClick={() => onDrillDownStage(stageRow.stage)}
                  className="w-full px-5 py-3 text-left hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {stageRow.stage}
                    </span>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
                      <span className="text-slate-500">
                        Média aviso:{' '}
                        <strong className="text-slate-800">
                          {stageRow.avgDaysSinceNotice !== null ? `${stageRow.avgDaysSinceNotice}d` : '—'}
                        </strong>
                      </span>
                      {stageRow.slaOverdueCount > 0 && (
                        <span className="text-red-700 font-semibold">
                          {stageRow.slaOverdueCount} atraso(s)
                        </span>
                      )}
                      <span className="font-semibold text-slate-900 w-16 text-right">
                        {stageRow.count} ({stageRow.sharePct}%)
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                    <div
                      className={
                        stageRow.stage === 'Pagamento efetivado ou encerrado'
                          ? 'h-full bg-emerald-600'
                          : stageRow.slaOverdueCount > 0
                          ? 'h-full bg-blue-700'
                          : 'h-full bg-slate-800'
                      }
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Workflow Operational Bottlenecks */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Gargalos no motor de etapas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Status consolidado dos sinistros em andamento com acompanhamento ativo.
            </p>
          </div>
          {analytics.workflowBottlenecks.length === 0 ? (
            <EmptySection
              title="Nenhum workflow ativo neste recorte"
              description="Sinistros em andamento com aviso à seguradora e etapas ativas aparecerão aqui."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {analytics.workflowBottlenecks.map((item) => (
                <div
                  key={item.status}
                  className="px-5 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className={`text-sm font-medium truncate ${getWorkflowStatusTone(item.status)}`}>
                      {item.status}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      Média desde aviso:{' '}
                      {item.avgDaysSinceNotice !== null ? `${item.avgDaysSinceNotice}d` : '—'}
                    </p>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums shrink-0">
                    <span className="font-semibold text-slate-900">{item.count}</span>
                    <span className="text-slate-500"> · {item.sharePct}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Actionable Table: Stalled & No-Return Claims */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Sinistros parados (sem movimentação há {stalledThresholdDays}+ dias) ou sem retorno
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Priorize cobranças clicando na linha para abrir o histórico e o painel de etapas do sinistro.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {analytics.stalledRows.length} parado(s) · {analytics.noReturnRows.length} sem retorno
          </span>
        </div>

        {analytics.stalledRows.length === 0 && analytics.noReturnRows.length === 0 ? (
          <EmptySection
            title="Nenhum sinistro parado ou aguardando retorno"
            description="Todos os processos ativos deste recorte tiveram movimentação recente dentro do prazo configurado."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Protocolo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Segurado</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Companhia · Ramo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Etapa atual</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Sem mov.</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Aguard. retorno</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Dias (Aviso)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {Array.from(
                  new Map<string, EnrichedClaimReportRow>(
                    [...analytics.stalledRows, ...analytics.noReturnRows].map((r) => [
                      r.claim.id,
                      r,
                    ])
                  ).values()
                ).map((r) => (
                  <tr
                    key={r.claim.id}
                    onClick={() => onSelectClaim(r.claim)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      <div>{r.claim.protocol}</div>
                      {r.claim.insurerClaimNumber && (
                        <div className="text-slate-400">Nº {r.claim.insurerClaimNumber}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{r.claim.clientName}</div>
                      <div className="text-xs text-slate-500">{r.responsible}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      {r.insurer} · {r.policyType}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-800">
                      <div>{r.claim.stage}</div>
                      {r.workflowSummaryStatus && (
                        <div className={`text-[11px] font-medium ${getWorkflowStatusTone(r.workflowSummaryStatus)}`}>
                          {r.workflowSummaryStatus}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span
                        className={
                          r.isStalled ? 'text-red-700 font-semibold' : 'text-slate-500'
                        }
                      >
                        {r.stalledDays}d
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      {r.awaitingReturnDays !== null ? (
                        <span className="text-amber-700 font-semibold">
                          {r.awaitingReturnDays}d ({r.awaitingReturnFrom || 'cia'})
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {r.daysSinceNotice !== null ? `${r.daysSinceNotice}d` : 'Aguard. aviso'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 04. Pendências de Documentos e Boletos
 */
export function PendenciesSubView({
  analytics,
  onSelectClaim,
}: Pick<SubViewCommonProps, 'analytics' | 'onSelectClaim'>) {
  return (
    <div className="space-y-6">
      {/* Pending Documents Checklist */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Documentação pendente no checklist
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Sinistros com itens obrigatórios ainda não marcados como recebidos.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {analytics.pendingDocsRows.length} processo(s) com pendência documental
          </span>
        </div>

        {analytics.pendingDocsRows.length === 0 ? (
          <EmptySection
            title="Nenhuma pendência de documentos"
            description="Todos os sinistros neste recorte estão com o checklist completo."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Protocolo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Segurado</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Companhia · Tipo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Recebidos</th>
                  <th className="py-2.5 px-4">Itens faltantes</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Dias (Aviso)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {analytics.pendingDocsRows.map((r) => (
                  <tr
                    key={r.claim.id}
                    onClick={() => onSelectClaim(r.claim)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {r.claim.protocol}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{r.claim.clientName}</div>
                      <div className="text-xs text-slate-500">{r.claim.stage}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <div>{r.insurer}</div>
                      <div className="text-slate-500">
                        {r.policyType} · {r.effectiveTypeLabel}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-amber-700">
                        {r.docsReceived}/{r.docsTotal}
                      </span>
                      <div className="text-[11px] text-slate-500">
                        faltam {r.docsPendingCount}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 max-w-md">
                      {r.missingDocsLabels.slice(0, 3).join(' · ')}
                      {r.missingDocsLabels.length > 3 && (
                        <span className="text-slate-500">
                          {' '}
                          +{r.missingDocsLabels.length - 3} item(ns)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {r.daysSinceNotice !== null ? `${r.daysSinceNotice}d` : 'Aguard. aviso'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pending / Unlocated Boletos */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Boletos pendentes ou não localizados
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verificação financeira crítica para evitar negativa de cobertura por inadimplência.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            {analytics.pendingBoletoRows.length} sinistro(s) em atenção financeira
          </span>
        </div>

        {analytics.pendingBoletoRows.length === 0 ? (
          <EmptySection
            title="Todos os boletos confirmados como Pagos"
            description="Nenhuma pendência de quitação identificada nos sinistros deste recorte."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Protocolo</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Segurado</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Companhia · Apólice</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Data Sinistro</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status Boleto</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {analytics.pendingBoletoRows.map((r) => (
                  <tr
                    key={r.claim.id}
                    onClick={() => onSelectClaim(r.claim)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {r.claim.protocol}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{r.claim.clientName}</div>
                      <div className="text-xs font-mono text-slate-500">{r.claim.clientPhone}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <div>{r.insurer}</div>
                      <div className="font-mono text-slate-500">{r.claim.policyNumber || '—'}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDateBR(r.occurrenceDateYmd)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <BoletoStatusBadge status={r.boletoStatus} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <SlaStatusText sla={r.sla} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 05. Evolução Mensal & Sinistralidade por Tipo
 */
export function MonthlyAndTypesSubView({
  analytics,
  onDrillDownPolicyType,
  onDrillDownOccurrenceType,
}: Pick<
  SubViewCommonProps,
  'analytics' | 'onDrillDownPolicyType' | 'onDrillDownOccurrenceType'
>) {
  const months = analytics.monthlyEvolution;
  const maxMonthVal = Math.max(
    1,
    ...months.map((m) => Math.max(m.entries, m.notified, m.closed))
  );

  return (
    <div className="space-y-6">
      {/* Monthly Evolution Chart (Clean Responsive SVG) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Evolução mensal de entradas, avisos à companhia e encerramentos
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparativo cronológico dos últimos meses presentes no recorte selecionado.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-slate-900 rounded-xs inline-block" />
              Entradas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-blue-600 rounded-xs inline-block" />
              Avisos à cia
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-emerald-600 rounded-xs inline-block" />
              Encerrados
            </span>
          </div>
        </div>

        {months.length === 0 ? (
          <EmptySection
            title="Sem dados mensais neste recorte"
            description="Quando houver sinistros correspondentes aos filtros, a curva mensal aparecerá aqui."
          />
        ) : (
          <div className="p-5 space-y-4">
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(560, months.length * 88)} 210`}
                className="w-full min-w-[520px] h-[210px]"
                role="img"
                aria-label="Gráfico de barras de evolução mensal de sinistros"
              >
                {/* Horizontal gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const yPos = 172 - ratio * 140;
                  const val = Math.round(maxMonthVal * ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1={32}
                        y1={yPos}
                        x2={Math.max(560, months.length * 88) - 12}
                        y2={yPos}
                        stroke="#e2e8f0"
                        strokeWidth={1}
                      />
                      <text
                        x={26}
                        y={yPos + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {months.map((pt, idx) => {
                  const groupX = 48 + idx * 82;
                  const barW = 16;
                  const hEntries = (pt.entries / maxMonthVal) * 140;
                  const hNotified = (pt.notified / maxMonthVal) * 140;
                  const hClosed = (pt.closed / maxMonthVal) * 140;

                  return (
                    <g key={pt.monthKey}>
                      {/* Entries bar */}
                      <rect
                        x={groupX}
                        y={172 - hEntries}
                        width={barW}
                        height={Math.max(pt.entries > 0 ? 3 : 0, hEntries)}
                        rx={2}
                        fill="#0f172a"
                      />
                      {pt.entries > 0 && (
                        <text
                          x={groupX + barW / 2}
                          y={168 - hEntries}
                          textAnchor="middle"
                          className="fill-slate-700 text-[10px] font-mono"
                        >
                          {pt.entries}
                        </text>
                      )}

                      {/* Notified bar */}
                      <rect
                        x={groupX + barW + 4}
                        y={172 - hNotified}
                        width={barW}
                        height={Math.max(pt.notified > 0 ? 3 : 0, hNotified)}
                        rx={2}
                        fill="#2563eb"
                      />
                      {pt.notified > 0 && (
                        <text
                          x={groupX + barW + 4 + barW / 2}
                          y={168 - hNotified}
                          textAnchor="middle"
                          className="fill-blue-700 text-[10px] font-mono"
                        >
                          {pt.notified}
                        </text>
                      )}

                      {/* Closed bar */}
                      <rect
                        x={groupX + (barW + 4) * 2}
                        y={172 - hClosed}
                        width={barW}
                        height={Math.max(pt.closed > 0 ? 3 : 0, hClosed)}
                        rx={2}
                        fill="#059669"
                      />
                      {pt.closed > 0 && (
                        <text
                          x={groupX + (barW + 4) * 2 + barW / 2}
                          y={168 - hClosed}
                          textAnchor="middle"
                          className="fill-emerald-700 text-[10px] font-mono"
                        >
                          {pt.closed}
                        </text>
                      )}

                      {/* Month label */}
                      <text
                        x={groupX + barW * 1.5 + 4}
                        y={192}
                        textAnchor="middle"
                        className="fill-slate-600 text-[11px] font-mono"
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* Breakdown by Policy Type & Occurrence Type */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* By Ramo (PolicyType) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Sinistralidade por ramo
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Clique em um ramo para filtrar na tabela geral.
            </p>
          </div>
          {analytics.policyTypeBreakdown.length === 0 ? (
            <EmptySection
              title="Sem ramos no recorte"
              description="Altere os filtros para visualizar a distribuição por ramo."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Ramo</th>
                    <th className="py-2.5 px-4 text-right">Qtd</th>
                    <th className="py-2.5 px-4 text-right">Part.</th>
                    <th className="py-2.5 px-4 text-right">Média</th>
                    <th className="py-2.5 px-4 text-right">Prejuízo est.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {analytics.policyTypeBreakdown.map((row) => (
                    <tr
                      key={row.label}
                      onClick={() => onDrillDownPolicyType(row.label)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-medium text-slate-900">
                        <div>{row.label}</div>
                        <div className="text-[11px] text-slate-500 font-normal">
                          {row.active} ativo(s) · {row.closed} enc.
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {row.count}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {row.sharePct}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {row.avgDaysSinceNotice !== null ? `${row.avgDaysSinceNotice}d` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {row.totalEstimatedLoss > 0 ? formatCurrencyBRL(row.totalEstimatedLoss) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* By Occurrence / Coverage Type */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Sinistralidade por tipo de ocorrência / cobertura
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Identifica causas mais frequentes e concentração de prejuízo estimado informado.
            </p>
          </div>
          {analytics.occurrenceTypeBreakdown.length === 0 ? (
            <EmptySection
              title="Sem tipos de ocorrência no recorte"
              description="Ajuste os filtros para inspecionar a quebra por causa/cobertura."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Tipo / Cobertura</th>
                    <th className="py-2.5 px-4 text-right">Qtd</th>
                    <th className="py-2.5 px-4 text-right">Part.</th>
                    <th className="py-2.5 px-4 text-right">Média (Aviso)</th>
                    <th className="py-2.5 px-4 text-right">Prejuízo estimado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {analytics.occurrenceTypeBreakdown.map((row) => (
                    <tr
                      key={row.label}
                      onClick={() => onDrillDownOccurrenceType(row.label)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{row.label}</div>
                        <div className="mt-1 h-1 w-full max-w-[180px] bg-slate-100 rounded-xs overflow-hidden">
                          <div
                            className="h-full bg-blue-700"
                            style={{ width: `${Math.max(4, row.sharePct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {row.count}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {row.sharePct}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {row.avgDaysSinceNotice !== null ? `${row.avgDaysSinceNotice}d` : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-800 tabular-nums whitespace-nowrap">
                        {row.totalEstimatedLoss > 0 ? formatCurrencyBRL(row.totalEstimatedLoss) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * 06. Cobranças, Responsáveis e Oficinas
 */
export function ChargesAndShopsSubView({
  analytics,
  onSelectClaim,
}: Pick<SubViewCommonProps, 'analytics' | 'onSelectClaim'>) {
  const { chargeTotals, responsibles, workshops } = analytics;

  return (
    <div className="space-y-6">
      {/* Charge Activity Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Cobranças registradas</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {chargeTotals.total}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
            WhatsApp {chargeTotals.whatsapp} · E-mail {chargeTotals.email} · Interno{' '}
            {chargeTotals.interno}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Direcionadas à seguradora</p>
          <p className="mt-1 text-2xl font-display font-bold text-blue-700 tabular-nums">
            {chargeTotals.seguradora}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Acompanhamento de análise e liberação</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Direcionadas ao cliente</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {chargeTotals.cliente}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Solicitação de documentos ou retorno</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Direcionadas a oficinas</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {chargeTotals.oficina}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Vistoria, pedido de peças e reparo</p>
        </div>
      </div>

      {/* Workload by Responsible Operator */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display font-semibold text-sm text-slate-900">
            Carga e produtividade por responsável
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Distribuição de processos, etapas atrasadas e cobranças registradas por operador.
          </p>
        </div>
        {responsibles.length === 0 ? (
          <EmptySection
            title="Sem responsáveis registrados no recorte"
            description="Ajuste os filtros superiores para listar a carga por operador."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Responsável</th>
                  <th className="py-2.5 px-4 text-right">Total</th>
                  <th className="py-2.5 px-4 text-right">Em andam.</th>
                  <th className="py-2.5 px-4 text-right">Encerrados</th>
                  <th className="py-2.5 px-4 text-right">Etapas atrasadas</th>
                  <th className="py-2.5 px-4 text-right">Parados</th>
                  <th className="py-2.5 px-4 text-right">Cobranças</th>
                  <th className="py-2.5 px-4 text-right">Média (Aviso)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {responsibles.map((resp) => (
                  <tr key={resp.responsible} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{resp.responsible}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {resp.total}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {resp.active}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                      {resp.closed}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={resp.overdueSteps > 0 ? 'text-red-700 font-semibold' : 'text-slate-400'}>
                        {resp.overdueSteps}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={resp.stalled > 0 ? 'text-amber-700 font-semibold' : 'text-slate-400'}>
                        {resp.stalled}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-blue-700 font-semibold tabular-nums">
                      {resp.chargesCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {resp.avgDaysSinceNotice !== null ? `${resp.avgDaysSinceNotice}d` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Repair Shops / Assistances */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-sm text-slate-900">
              Oficinas e assistências vinculadas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Veículos em reparo ou histórico de atendimentos por oficina avisada no sinistro.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {workshops.length} oficina(s) com sinistros no recorte
          </span>
        </div>

        {workshops.length === 0 ? (
          <EmptySection
            title="Nenhuma oficina vinculada neste recorte"
            description="Quando uma oficina for notificada na abertura ou no prontuário de um sinistro Auto, os indicadores aparecerão aqui."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Oficina / Assistência</th>
                  <th className="py-2.5 px-4">Cidade</th>
                  <th className="py-2.5 px-4 text-right">Ativos</th>
                  <th className="py-2.5 px-4 text-right">Encerrados</th>
                  <th className="py-2.5 px-4 text-right">Atraso</th>
                  <th className="py-2.5 px-4 text-right">Média (Aviso)</th>
                  <th className="py-2.5 px-4">Sinistros recentes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {workshops.map((shop) => (
                  <tr key={shop.shopName} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{shop.shopName}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{shop.city}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {shop.activeClaims}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-emerald-700 tabular-nums">
                      {shop.closedClaims}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                      <span className={shop.overdueClaims > 0 ? 'text-red-700 font-semibold' : 'text-slate-400'}>
                        {shop.overdueClaims}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {shop.avgDaysSinceNotice !== null ? `${shop.avgDaysSinceNotice}d` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <div className="flex flex-wrap gap-x-2 gap-y-1">
                        {shop.claims.slice(0, 3).map((r) => (
                          <button
                            key={r.claim.id}
                            type="button"
                            onClick={() => onSelectClaim(r.claim)}
                            className="text-blue-700 hover:underline font-medium text-left"
                          >
                            {r.claim.clientName}
                            {r.claim.vehiclePlate ? ` (${r.claim.vehiclePlate})` : ''}
                          </button>
                        ))}
                        {shop.claims.length > 3 && (
                          <span className="text-slate-500">+{shop.claims.length - 3}</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
