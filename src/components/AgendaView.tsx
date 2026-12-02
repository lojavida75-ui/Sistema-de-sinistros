import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquarePlus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  type ClaimRecord,
  type PolicyType,
  type PolicyTypeDefinition,
  type WorkflowAutomationConfig,
  type WorkflowStep,
} from '../types/claims';
import {
  completeWorkflowStep,
  computeAgendaSnapshot,
  ensurePartsOverdueChaseStep,
  formatYmdBR,
  getTodayYmd,
  markWorkflowReturnReceived,
  recordWorkflowCharge,
  rescheduleWorkflowStep,
  type AgendaClaimAlertItem,
  type AgendaTaskItem,
} from '../utils/workflowEngine';
import { formatDateTimeBR, getAllPolicyTypeNames } from '../utils/storage';
import { getWorkflowStatusTone } from './ClaimWorkflowTab';
import { WorkflowChargeModal } from './WorkflowChargeModal';

type AgendaQueueKey =
  | 'today'
  | 'overdue'
  | 'next3'
  | 'next7'
  | 'stalled'
  | 'noReturn'
  | 'indefinite';

interface AgendaViewProps {
  claims: ClaimRecord[];
  config: WorkflowAutomationConfig;
  policyTypes?: PolicyTypeDefinition[];
  onUpdateClaim: (updated: ClaimRecord) => void;
  onSelectClaim: (claim: ClaimRecord, initialTab?: 'overview' | 'workflow') => void;
  onOpenWorkflowSettings: () => void;
  onNotify: (msg: string) => void;
}

export function AgendaView({
  claims,
  config,
  policyTypes,
  onUpdateClaim,
  onSelectClaim,
  onOpenWorkflowSettings,
  onNotify,
}: AgendaViewProps) {
  const policyTypeOptions = useMemo(() => getAllPolicyTypeNames(policyTypes), [policyTypes]);
  const todayYmd = getTodayYmd();
  const snapshot = useMemo(
    () => computeAgendaSnapshot(claims, config, todayYmd),
    [claims, config, todayYmd]
  );

  const [activeQueue, setActiveQueue] = useState<AgendaQueueKey>(() =>
    snapshot.overdue.length > 0 ? 'overdue' : 'today'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [policyFilter, setPolicyFilter] = useState<'Todos' | PolicyType>('Todos');

  // Inline completion/reschedule dialogs inside Agenda rows
  const [completingItem, setCompletingItem] = useState<AgendaTaskItem | null>(null);
  const [completeEventDate, setCompleteEventDate] = useState(todayYmd);
  const [completeNote, setCompleteNote] = useState('');

  const [reschedulingItem, setReschedulingItem] = useState<AgendaTaskItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayYmd);
  const [rescheduleReason, setRescheduleReason] = useState('');

  const [chargeContext, setChargeContext] = useState<{
    claim: ClaimRecord;
    step: WorkflowStep | null;
  } | null>(null);

  const matchesFilters = (claim: ClaimRecord, extraText = ''): boolean => {
    if (policyFilter !== 'Todos' && claim.policyType !== policyFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      claim.clientName.toLowerCase().includes(q) ||
      claim.protocol.toLowerCase().includes(q) ||
      (claim.insurerClaimNumber ?? '').toLowerCase().includes(q) ||
      claim.insurer.toLowerCase().includes(q) ||
      (claim.vehiclePlate ?? '').toLowerCase().includes(q) ||
      extraText.toLowerCase().includes(q)
    );
  };

  const filteredTasks = useMemo<AgendaTaskItem[]>(() => {
    const base =
      activeQueue === 'today'
        ? snapshot.today
        : activeQueue === 'overdue'
        ? snapshot.overdue
        : activeQueue === 'next3'
        ? snapshot.next3Days
        : activeQueue === 'next7'
        ? snapshot.next7Days
        : [];
    return base.filter((item) => matchesFilters(item.claim, item.step.title));
  }, [activeQueue, snapshot, searchQuery, policyFilter]);

  const filteredClaimAlerts = useMemo<AgendaClaimAlertItem[]>(() => {
    const base =
      activeQueue === 'stalled'
        ? snapshot.stalledClaims
        : activeQueue === 'noReturn'
        ? snapshot.noReturnClaims
        : activeQueue === 'indefinite'
        ? snapshot.indefiniteClaims
        : [];
    return base.filter((item) => matchesFilters(item.claim, item.detailText));
  }, [activeQueue, snapshot, searchQuery, policyFilter]);

  const isTaskQueue =
    activeQueue === 'today' ||
    activeQueue === 'overdue' ||
    activeQueue === 'next3' ||
    activeQueue === 'next7';

  const queueTabs: Array<{ key: AgendaQueueKey; label: string; count: number; alert?: boolean }> = [
    { key: 'today', label: 'Tarefas de hoje', count: snapshot.today.length },
    {
      key: 'overdue',
      label: 'Tarefas atrasadas',
      count: snapshot.overdue.length,
      alert: snapshot.overdue.length > 0,
    },
    { key: 'next3', label: 'Próximos 3 dias', count: snapshot.next3Days.length },
    { key: 'next7', label: 'Próximos 7 dias', count: snapshot.next7Days.length },
    { key: 'stalled', label: 'Sinistros parados', count: snapshot.stalledClaims.length },
    { key: 'noReturn', label: 'Sem retorno', count: snapshot.noReturnClaims.length },
    {
      key: 'indefinite',
      label: 'Prazo indeterminado',
      count: snapshot.indefiniteClaims.length,
    },
  ];

  const handleConfirmComplete = () => {
    if (!completingItem) return;
    const updated = completeWorkflowStep(
      completingItem.claim,
      completingItem.step.id,
      { eventDate: completeEventDate, note: completeNote },
      config
    );
    onUpdateClaim(updated);
    setCompletingItem(null);
    setCompleteNote('');
    onNotify(`Etapa "${completingItem.step.title}" concluída e próxima etapa atualizada.`);
  };

  const handleConfirmReschedule = () => {
    if (!reschedulingItem) return;
    const updated = rescheduleWorkflowStep(
      reschedulingItem.claim,
      reschedulingItem.step.id,
      rescheduleDate,
      rescheduleReason
    );
    onUpdateClaim(updated);
    setReschedulingItem(null);
    setRescheduleReason('');
    onNotify(
      `Etapa "${reschedulingItem.step.title}" reagendada para ${formatYmdBR(rescheduleDate)}.`
    );
  };

  return (
    <div className="space-y-6">
      {/* 4-Column Operational KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Tarefas atrasadas</p>
          <p
            className={`mt-1 text-2xl font-display font-bold tabular-nums ${
              snapshot.overdue.length > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {snapshot.overdue.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Tarefas de hoje</p>
          <p
            className={`mt-1 text-2xl font-display font-bold tabular-nums ${
              snapshot.today.length > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {snapshot.today.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Próximos 7 dias</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {snapshot.next7Days.length}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Prazo indeterminado ativos</p>
          <p className="mt-1 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {snapshot.indefiniteClaims.length}
          </p>
        </div>
      </div>

      {/* Filter Bar + 7 Queue Segmented Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            {queueTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveQueue(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap tabular-nums ${
                  activeQueue === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : tab.alert
                    ? 'text-red-700 hover:text-red-900'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] ${
                    tab.alert && activeQueue !== tab.key ? 'text-red-700 font-semibold' : 'text-slate-500'
                  }`}
                >
                  ({tab.count})
                </span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenWorkflowSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Configurar Fluxos &amp; Prazos</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por segurado, protocolo, nº do sinistro, placa, seguradora ou etapa..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            aria-label="Filtrar agenda por ramo"
            value={policyFilter}
            onChange={(e) => setPolicyFilter(e.target.value as 'Todos' | PolicyType)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="Todos">Todos os ramos</option>
            {policyTypeOptions.map((pt) => (
              <option key={pt} value={pt}>
                {pt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Agenda Table */}
      {isTaskQueue ? (
        filteredTasks.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
            <CalendarClock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h3 className="font-display font-semibold text-base text-slate-900">
              Nenhuma etapa nesta fila da Agenda
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto leading-relaxed">
              As etapas aparecem aqui automaticamente assim que o evento{' '}
              <strong className="text-slate-700">AVISADO À SEGURADORA</strong> for registrado na
              aba <strong className="text-slate-700">Etapas &amp; Prazos</strong> de um sinistro.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">Vencimento</th>
                    <th className="py-3 px-4">Sinistro / Segurado</th>
                    <th className="py-3 px-4">Etapa &amp; Próximo Gatilho</th>
                    <th className="py-3 px-4">Status Automático</th>
                    <th className="py-3 px-4">Responsável</th>
                    <th className="py-3 px-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredTasks.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap align-top">
                        <p className="font-mono font-semibold tabular-nums text-slate-900">
                          {formatYmdBR(item.dueDate)}
                        </p>
                        <p
                          className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                            item.deltaDays < 0
                              ? 'text-red-700 font-semibold'
                              : item.deltaDays === 0
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {item.deltaDays < 0
                            ? `${Math.abs(item.deltaDays)}d atraso`
                            : item.deltaDays === 0
                            ? 'Hoje'
                            : `em ${item.deltaDays}d`}
                        </p>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <button
                          type="button"
                          onClick={() => onSelectClaim(item.claim, 'workflow')}
                          className="font-semibold text-slate-900 hover:text-blue-700 text-left"
                        >
                          {item.claim.clientName}
                        </button>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-mono">{item.claim.protocol}</span>
                          {item.claim.insurerClaimNumber ? (
                            <span className="font-mono"> · Nº {item.claim.insurerClaimNumber}</span>
                          ) : null}
                          <span> · {item.claim.insurer}</span>
                          <span> · {item.claim.policyType}</span>
                        </p>
                      </td>

                      <td className="py-3 px-4 align-top max-w-sm">
                        <p className="font-medium text-slate-900">{item.step.title}</p>
                        {item.step.nextStepLabel && (
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                            Próxima: {item.step.nextStepLabel}
                          </p>
                        )}
                        {item.isPartsOverdueNeedingChase && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = ensurePartsOverdueChaseStep(
                                item.claim,
                                config,
                                todayYmd
                              );
                              onUpdateClaim(updated);
                              onNotify(
                                `Cobrança automática de peças em atraso criada para ${item.claim.clientName}.`
                              );
                            }}
                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            <span>Gerar cobrança recorrente de peças</span>
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap align-top">
                        <span
                          className={`font-semibold ${getWorkflowStatusTone(item.effectiveStatus)}`}
                        >
                          {item.effectiveStatus}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap align-top text-slate-700">
                        {item.step.responsible}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setCompletingItem(item);
                              setCompleteEventDate(todayYmd);
                              setCompleteNote('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Concluir</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReschedulingItem(item);
                              setRescheduleDate(item.dueDate);
                              setRescheduleReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded whitespace-nowrap"
                          >
                            <Clock className="w-3 h-3" />
                            <span>Reagendar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setChargeContext({ claim: item.claim, step: item.step })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap"
                          >
                            <MessageSquarePlus className="w-3 h-3" />
                            <span>Cobrar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectClaim(item.claim, 'workflow')}
                            className="p-1 text-slate-500 hover:text-slate-900 rounded"
                            title="Abrir sinistro"
                            aria-label="Abrir sinistro"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : filteredClaimAlerts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <CalendarClock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display font-semibold text-base text-slate-900">
            Nenhum sinistro nesta fila no momento
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto leading-relaxed">
            {activeQueue === 'stalled'
              ? `Sinistros ativos sem movimentação há ${config.stalledDaysThreshold} dia(s) ou mais aparecem aqui automaticamente.`
              : activeQueue === 'noReturn'
              ? `Sinistros com cobrança registrada sem retorno há ${config.noReturnDaysThreshold} dia(s) ou mais aparecem aqui.`
              : 'Sinistros marcados como Prazo Indeterminado (grandes danos ou casos complexos) aparecem nesta fila sem encerrar por vencimento.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">Sinistro / Segurado</th>
                  <th className="py-3 px-4">Situação na Fila</th>
                  <th className="py-3 px-4">Status Automático</th>
                  <th className="py-3 px-4">Última Movimentação</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredClaimAlerts.map((item) => (
                  <tr key={item.claim.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 align-top">
                      <button
                        type="button"
                        onClick={() => onSelectClaim(item.claim, 'workflow')}
                        className="font-semibold text-slate-900 hover:text-blue-700 text-left"
                      >
                        {item.claim.clientName}
                      </button>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        <span className="font-mono">{item.claim.protocol}</span>
                        {item.claim.insurerClaimNumber ? (
                          <span className="font-mono"> · Nº {item.claim.insurerClaimNumber}</span>
                        ) : null}
                        <span> · {item.claim.insurer}</span>
                        <span> · {item.claim.policyType}</span>
                      </p>
                    </td>

                    <td className="py-3 px-4 align-top">
                      <p className="font-medium text-slate-900">{item.detailText}</p>
                      {item.claim.workflow?.indefiniteDeadline.notes && activeQueue === 'indefinite' && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {item.claim.workflow.indefiniteDeadline.notes}
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap align-top">
                      <span
                        className={`font-semibold ${getWorkflowStatusTone(item.effectiveStatus)}`}
                      >
                        {item.effectiveStatus}
                      </span>
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap align-top font-mono tabular-nums text-[11px] text-slate-600">
                      {formatDateTimeBR(item.lastActivityIso)}
                    </td>

                    <td className="py-3 px-4 whitespace-nowrap align-top text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {activeQueue === 'noReturn' && (
                          <button
                            type="button"
                            onClick={() => {
                              const updated = markWorkflowReturnReceived(
                                item.claim,
                                'Retorno confirmado pela Agenda'
                              );
                              onUpdateClaim(updated);
                              onNotify(
                                `Retorno registrado para ${item.claim.clientName}.`
                              );
                            }}
                            className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded whitespace-nowrap"
                          >
                            Marcar Retorno
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setChargeContext({ claim: item.claim, step: null })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap"
                        >
                          <MessageSquarePlus className="w-3 h-3" />
                          <span>Registrar Cobrança</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectClaim(item.claim, 'workflow')}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded whitespace-nowrap"
                        >
                          Abrir Etapas
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Quick Complete Modal from Agenda */}
      {completingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setCompletingItem(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">
                Concluir Etapa e Disparar Próximo Gatilho
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {completingItem.claim.clientName} · {completingItem.step.title}
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {completingItem.step.eventDateLabel || 'Data real do evento / conclusão'}
                </label>
                <input
                  type="date"
                  value={completeEventDate}
                  onChange={(e) => setCompleteEventDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={completeNote}
                  onChange={(e) => setCompleteNote(e.target.value)}
                  placeholder="Detalhes do andamento ou retorno..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setCompletingItem(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmComplete}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800"
              >
                Confirmar Conclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Reschedule Modal from Agenda */}
      {reschedulingItem && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setReschedulingItem(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">
                Reagendar Prazo da Etapa
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {reschedulingItem.claim.clientName} · {reschedulingItem.step.title}
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nova data de vencimento
                </label>
                <input
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Motivo do reagendamento
                </label>
                <input
                  type="text"
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  placeholder="Ex: Aguardando retorno técnico da oficina..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setReschedulingItem(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReschedule}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800"
              >
                Salvar Novo Prazo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Charge Modal from Agenda */}
      <WorkflowChargeModal
        isOpen={Boolean(chargeContext)}
        claim={chargeContext?.claim ?? null}
        step={chargeContext?.step ?? null}
        config={config}
        onClose={() => setChargeContext(null)}
        onConfirmCharge={(payload) => {
          if (!chargeContext) return;
          const updated = recordWorkflowCharge(
            chargeContext.claim,
            chargeContext.step?.id ?? null,
            payload,
            config
          );
          onUpdateClaim(updated);
          onNotify(`Cobrança registrada para ${chargeContext.claim.clientName}.`);
        }}
      />
    </div>
  );
}
