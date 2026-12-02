import { useEffect, useState } from 'react';
import {
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  History,
  Infinity as InfinityIcon,
  MessageSquarePlus,
  Play,
  RefreshCw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  WORKFLOW_STATUSES,
  type ClaimRecord,
  type PolicyTypeDefinition,
  type WorkflowAutomationConfig,
  type WorkflowStatus,
  type WorkflowStep,
  type WorkflowTemplateKey,
} from '../types/claims';
import {
  addDaysYmd,
  cancelFutureAlertsOnFinalize,
  completeWorkflowStep,
  configureIndefiniteDeadline,
  diffDaysYmd,
  ensurePartsOverdueChaseStep,
  formatYmdBR,
  getTodayYmd,
  isClaimFinalized,
  markWorkflowReturnReceived,
  recordWorkflowCharge,
  registerInsurerNotice,
  rescheduleWorkflowStep,
  resolveClaimWorkflowSummaryStatus,
  resolveEffectiveStepStatus,
  resolveTemplateKeyForPolicyType,
  syncInsurerClaimNumber,
  updateInsurerNoticeDate,
  updateWorkflowStepMeta,
} from '../utils/workflowEngine';
import { formatDateTimeBR } from '../utils/storage';
import { WorkflowChargeModal } from './WorkflowChargeModal';

interface ClaimWorkflowTabProps {
  claim: ClaimRecord;
  config: WorkflowAutomationConfig;
  policyTypes?: PolicyTypeDefinition[];
  onUpdateClaim: (updated: ClaimRecord) => void;
  onOpenWorkflowSettings?: () => void;
  onDownloadClaimEml?: () => Promise<void> | void;
}

export function getWorkflowStatusTone(status: WorkflowStatus): string {
  switch (status) {
    case 'Finalizado':
      return 'text-emerald-700';
    case 'Vencido':
      return 'text-red-700';
    case 'A vencer':
    case 'Acompanhamento especial':
      return 'text-amber-700';
    case 'Aguardando início':
      return 'text-slate-400';
    default:
      return 'text-blue-700';
  }
}

export function ClaimWorkflowTab({
  claim,
  config,
  policyTypes,
  onUpdateClaim,
  onOpenWorkflowSettings,
  onDownloadClaimEml,
}: ClaimWorkflowTabProps) {
  const todayYmd = getTodayYmd();
  const wf = claim.workflow;
  const isActivated = Boolean(wf?.activated);
  const finalized = isClaimFinalized(claim);

  // Initial Activation Form ("AVISADO À SEGURADORA")
  const [noticeDate, setNoticeDate] = useState(todayYmd);
  const [claimNumberInput, setClaimNumberInput] = useState(claim.insurerClaimNumber ?? '');
  const [templateKey, setTemplateKey] = useState<WorkflowTemplateKey>(
    resolveTemplateKeyForPolicyType(claim.policyType, policyTypes)
  );
  const [responsibleInput, setResponsibleInput] = useState(config.defaultResponsible);
  const [startAsIndefinite, setStartAsIndefinite] = useState(false);
  const [indefIntervalInit, setIndefIntervalInit] = useState(config.defaultIndefiniteIntervalDays);
  const [indefNextDateInit, setIndefNextDateInit] = useState(
    addDaysYmd(todayYmd, config.defaultIndefiniteIntervalDays)
  );
  const [indefNotesInit, setIndefNotesInit] = useState('');
  const [markExternalEmailSent, setMarkExternalEmailSent] = useState(!claim.emailSentAt);
  const [externalChannelInit, setExternalChannelInit] = useState('E-mail enviado fora do sistema');
  const [autoDownloadEmlInit, setAutoDownloadEmlInit] = useState(true);

  // Post-activation inline editors
  const [editingNoticeDate, setEditingNoticeDate] = useState(false);
  const [editNoticeDateValue, setEditNoticeDateValue] = useState(wf?.insurerNotifiedAt ?? todayYmd);
  const [keepManualDates, setKeepManualDates] = useState(true);
  const [editClaimNumber, setEditClaimNumber] = useState(claim.insurerClaimNumber ?? '');

  // Indefinite Deadline editor (post-activation)
  const [showIndefinitePanel, setShowIndefinitePanel] = useState(false);
  const [indefEnabled, setIndefEnabled] = useState(Boolean(wf?.indefiniteDeadline.enabled));
  const [indefNextDate, setIndefNextDate] = useState(
    wf?.indefiniteDeadline.nextChargeDate ??
      addDaysYmd(todayYmd, config.defaultIndefiniteIntervalDays)
  );
  const [indefInterval, setIndefInterval] = useState(
    wf?.indefiniteDeadline.intervalDays ?? config.defaultIndefiniteIntervalDays
  );
  const [indefNotes, setIndefNotes] = useState(wf?.indefiniteDeadline.notes ?? '');

  // Per-step inline action panels
  const [completingStepId, setCompletingStepId] = useState<string | null>(null);
  const [completeEventDate, setCompleteEventDate] = useState(todayYmd);
  const [completeNote, setCompleteNote] = useState('');

  const [reschedulingStepId, setReschedulingStepId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(todayYmd);
  const [rescheduleReason, setRescheduleReason] = useState('');

  const [expandedHistoryIds, setExpandedHistoryIds] = useState<Record<string, boolean>>({});
  const [editingMetaStepId, setEditingMetaStepId] = useState<string | null>(null);
  const [metaResponsible, setMetaResponsible] = useState('');
  const [metaNotes, setMetaNotes] = useState('');
  const [metaManualStatus, setMetaManualStatus] = useState<WorkflowStatus | ''>('');

  // Charge modal
  const [chargeStep, setChargeStep] = useState<WorkflowStep | null>(null);
  const [chargeModalOpen, setChargeModalOpen] = useState(false);

  // Return received inline note
  const [returnNote, setReturnNote] = useState('');
  const [showReturnInput, setShowReturnInput] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setClaimNumberInput(claim.insurerClaimNumber ?? '');
    setEditClaimNumber(claim.insurerClaimNumber ?? '');
    setTemplateKey(
      claim.workflow?.templateKey ?? resolveTemplateKeyForPolicyType(claim.policyType, policyTypes)
    );
    setEditNoticeDateValue(claim.workflow?.insurerNotifiedAt ?? todayYmd);
    setIndefEnabled(Boolean(claim.workflow?.indefiniteDeadline.enabled));
    setIndefNextDate(
      claim.workflow?.indefiniteDeadline.nextChargeDate ??
        addDaysYmd(todayYmd, config.defaultIndefiniteIntervalDays)
    );
    setIndefInterval(
      claim.workflow?.indefiniteDeadline.intervalDays ?? config.defaultIndefiniteIntervalDays
    );
    setIndefNotes(claim.workflow?.indefiniteDeadline.notes ?? '');
    setEditingNoticeDate(false);
    setCompletingStepId(null);
    setReschedulingStepId(null);
    setEditingMetaStepId(null);
    setShowIndefinitePanel(false);
    setShowReturnInput(false);
    setMarkExternalEmailSent(!claim.emailSentAt);
    setAutoDownloadEmlInit(true);
  }, [claim.id, claim.emailSentAt, claim.insurerClaimNumber, claim.policyType, claim.workflow?.insurerNotifiedAt, claim.workflow?.templateKey, claim.workflow?.indefiniteDeadline.enabled, claim.workflow?.indefiniteDeadline.nextChargeDate, claim.workflow?.indefiniteDeadline.intervalDays, claim.workflow?.indefiniteDeadline.notes, config.defaultIndefiniteIntervalDays, policyTypes, todayYmd]);

  const flash = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((prev) => (prev === msg ? null : prev)), 3500);
  };

  const handleActivateNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!claim.emailSentAt && markExternalEmailSent && autoDownloadEmlInit && onDownloadClaimEml) {
      void onDownloadClaimEml();
    }
    const updated = registerInsurerNotice(
      claim,
      {
        noticeDate,
        insurerClaimNumber: claimNumberInput,
        templateKey,
        responsible: responsibleInput,
        indefiniteEnabled: startAsIndefinite,
        indefiniteNextChargeDate: startAsIndefinite ? indefNextDateInit : undefined,
        indefiniteIntervalDays: indefIntervalInit,
        indefiniteNotes: indefNotesInit,
        externalEmailSent: !claim.emailSentAt && markExternalEmailSent,
        externalEmailChannel: externalChannelInit,
        policyTypes,
      },
      config
    );
    onUpdateClaim(updated);
    flash(
      claimNumberInput.trim()
        ? 'Evento "AVISADO À SEGURADORA" registrado. Número incluído e etapas lançadas na Agenda.'
        : 'Evento "AVISADO À SEGURADORA" registrado. Etapas e cobrança de número lançadas na Agenda.'
    );
  };

  const handleSaveEditedNoticeDate = () => {
    const updated = updateInsurerNoticeDate(claim, editNoticeDateValue, config, keepManualDates);
    onUpdateClaim(updated);
    setEditingNoticeDate(false);
    flash(`Data do aviso atualizada para ${formatYmdBR(editNoticeDateValue)} e etapas recalculadas.`);
  };

  const handleSaveInsurerClaimNumber = () => {
    const updated = syncInsurerClaimNumber(claim, editClaimNumber);
    onUpdateClaim(updated);
    flash(
      editClaimNumber.trim()
        ? `Número do sinistro ${editClaimNumber.trim()} salvo (cobrança do número encerrada automaticamente).`
        : 'Número do sinistro removido.'
    );
  };

  const handleOpenComplete = (step: WorkflowStep) => {
    setReschedulingStepId(null);
    setEditingMetaStepId(null);
    setCompletingStepId(step.id);
    setCompleteEventDate(todayYmd);
    setCompleteNote('');
  };

  const handleConfirmComplete = (stepId: string) => {
    const updated = completeWorkflowStep(
      claim,
      stepId,
      { eventDate: completeEventDate, note: completeNote },
      config
    );
    onUpdateClaim(updated);
    setCompletingStepId(null);
    setCompleteNote('');
    flash('Etapa concluída e próxima etapa dependente atualizada automaticamente.');
  };

  const handleOpenReschedule = (step: WorkflowStep) => {
    setCompletingStepId(null);
    setEditingMetaStepId(null);
    setReschedulingStepId(step.id);
    setRescheduleDate(step.dueDate || todayYmd);
    setRescheduleReason('');
  };

  const handleConfirmReschedule = (stepId: string) => {
    const updated = rescheduleWorkflowStep(claim, stepId, rescheduleDate, rescheduleReason);
    onUpdateClaim(updated);
    setReschedulingStepId(null);
    setRescheduleReason('');
    flash(`Etapa reagendada para ${formatYmdBR(rescheduleDate)}.`);
  };

  const handleOpenMetaEditor = (step: WorkflowStep) => {
    setCompletingStepId(null);
    setReschedulingStepId(null);
    setEditingMetaStepId(step.id);
    setMetaResponsible(step.responsible);
    setMetaNotes(step.notes);
    setMetaManualStatus(step.manualStatus ?? '');
  };

  const handleSaveStepMeta = (stepId: string) => {
    const updated = updateWorkflowStepMeta(claim, stepId, {
      responsible: metaResponsible.trim() || config.defaultResponsible,
      notes: metaNotes,
      manualStatus: metaManualStatus,
    });
    onUpdateClaim(updated);
    setEditingMetaStepId(null);
    flash('Responsável, status e observação da etapa atualizados.');
  };

  const handleSaveIndefinite = (e: React.FormEvent) => {
    e.preventDefault();
    const updated = configureIndefiniteDeadline(
      claim,
      {
        enabled: indefEnabled,
        nextChargeDate: indefNextDate,
        intervalDays: indefInterval,
        notes: indefNotes,
      },
      config
    );
    onUpdateClaim(updated);
    setShowIndefinitePanel(false);
    flash(
      indefEnabled
        ? `Prazo Indeterminado salvo · próxima cobrança em ${formatYmdBR(indefNextDate)}.`
        : 'Modo de Prazo Indeterminado desativado.'
    );
  };

  const handleFinalizeWorkflow = () => {
    const finalizedClaim = cancelFutureAlertsOnFinalize(
      {
        ...claim,
        stage: 'Pagamento efetivado ou encerrado',
      },
      'Sinistro finalizado pelo operador'
    );
    onUpdateClaim(finalizedClaim);
    flash('Sinistro finalizado e alertas futuros cancelados automaticamente (histórico preservado).');
  };

  const handleCreatePartsAutoChase = () => {
    const updated = ensurePartsOverdueChaseStep(claim, config, todayYmd);
    onUpdateClaim(updated);
    flash('Cobrança automática de peças em atraso gerada e lançada na Agenda.');
  };

  const handleConfirmReturnReceived = () => {
    const updated = markWorkflowReturnReceived(claim, returnNote);
    onUpdateClaim(updated);
    setReturnNote('');
    setShowReturnInput(false);
    flash('Retorno registrado. Sinistro removido da fila "Sem retorno".');
  };

  const summaryStatus = resolveClaimWorkflowSummaryStatus(claim, config, todayYmd);

  // Detect overdue Auto parts tracking needing an automatic chase task
  const overduePartsStep = wf?.steps.find(
    (s) =>
      s.isPartsTracking &&
      !s.completedAt &&
      !s.canceledAt &&
      s.dueDate &&
      diffDaysYmd(todayYmd, s.dueDate) < 0 &&
      !wf.steps.some(
        (c) => c.triggerType === 'recurring_parts_chase' && !c.completedAt && !c.canceledAt
      )
  );

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-md text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* ================================================================= */}
      {/* NOT YET ACTIVATED: GATILHO "AVISADO À SEGURADORA"                 */}
      {/* ================================================================= */}
      {!isActivated ? (
        <form
          onSubmit={handleActivateNotice}
          className="border border-slate-200 rounded-lg bg-white p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">
                Gatilho: AVISADO À SEGURADORA
              </h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                O cronograma automático de etapas e alertas na Agenda inicia{' '}
                <strong className="text-slate-900">exclusivamente</strong> a partir deste registro
                (nunca pela data do aviso do cliente). Você pode editar a data de início depois a
                qualquer momento.
              </p>
            </div>
            {onOpenWorkflowSettings && (
              <button
                type="button"
                onClick={onOpenWorkflowSettings}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Editar Fluxos</span>
              </button>
            )}
          </div>

          {!claim.emailSentAt && (
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md space-y-2">
              <label className="flex items-start gap-2 text-xs text-emerald-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markExternalEmailSent}
                  onChange={(e) => setMarkExternalEmailSent(e.target.checked)}
                  className="mt-0.5 rounded border-emerald-300"
                />
                <span>
                  <strong>Já enviei o e-mail à seguradora fora do sistema</strong> — marcar aviso
                  como enviado (sem disparar pelo sistema) e iniciar o fluxo agora.
                </span>
              </label>
              {markExternalEmailSent && (
                <div className="pl-6 space-y-2">
                  <select
                    value={externalChannelInit}
                    onChange={(e) => setExternalChannelInit(e.target.value)}
                    className="w-full sm:w-auto px-2.5 py-1 text-xs bg-white border border-emerald-200 rounded text-slate-800"
                  >
                    <option value="E-mail enviado fora do sistema">
                      E-mail externo (Gmail / Outlook fora do sistema)
                    </option>
                    <option value="Portal da seguradora">Portal / site da seguradora</option>
                    <option value="WhatsApp / Telefone da seguradora">
                      WhatsApp / Telefone da seguradora
                    </option>
                  </select>
                  {onDownloadClaimEml && (
                    <label className="flex items-center gap-2 text-xs text-emerald-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoDownloadEmlInit}
                        onChange={(e) => setAutoDownloadEmlInit(e.target.checked)}
                        className="rounded border-emerald-300"
                      />
                      <span>
                        <strong>Baixar arquivo .eml automaticamente</strong> (com formulários PDF anexados)
                      </span>
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data do aviso à seguradora *
              </label>
              <input
                type="date"
                required
                value={noticeDate}
                onChange={(e) => setNoticeDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Marco base para cálculo automático dos prazos (editável depois).
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número do sinistro na seguradora
              </label>
              <input
                type="text"
                value={claimNumberInput}
                onChange={(e) => setClaimNumberInput(e.target.value)}
                placeholder="Ex: 5531-2026-009841 (opcional se em emissão)"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {claimNumberInput.trim()
                  ? 'Número informado: a tarefa de cobrança do número já nascerá concluída.'
                  : 'Se vazio, o sistema cria alerta automático para cobrar o número e fecha ao preencher.'}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Modelo de fluxo automático
              </label>
              <select
                value={templateKey}
                onChange={(e) => setTemplateKey(e.target.value as WorkflowTemplateKey)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="residencial">
                  Residencial ({config.templates.residencial.steps.filter((s) => s.enabled).length}{' '}
                  etapas + recorrência {config.templates.residencial.recurringIntervalDays}d)
                </option>
                <option value="auto">
                  Automóvel ({config.templates.auto.steps.filter((s) => s.enabled).length} etapas
                  por evento: vistoria → +2d → peças +15d)
                </option>
                <option value="generico">
                  Genérico — Empresarial / Vida / Outros (
                  {config.templates.generico.steps.filter((s) => s.enabled).length} etapas)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Responsável padrão pelas etapas
              </label>
              <input
                type="text"
                value={responsibleInput}
                onChange={(e) => setResponsibleInput(e.target.value)}
                placeholder="Ex: Operador Corretora"
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* Preview of steps to be generated */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
            <p className="text-xs font-semibold text-slate-800">
              Prévia das etapas que serão criadas ({config.templates[templateKey].label}):
            </p>
            <ul className="space-y-1 text-xs text-slate-600">
              {config.templates[templateKey].steps
                .filter((s) => s.enabled)
                .map((s) => (
                  <li key={s.stepKey} className="flex items-center justify-between gap-2">
                    <span className="truncate">{s.title}</span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                      {s.triggerType === 'on_notice'
                        ? `D+${s.offsetDays} (${formatYmdBR(addDaysYmd(noticeDate, s.offsetDays))})`
                        : s.useEventDateAsDueDate
                        ? 'Na data do evento anterior'
                        : `+${s.offsetDays}d após etapa anterior`}
                    </span>
                  </li>
                ))}
            </ul>
          </div>

          {/* Optional Indefinite Deadline toggle upfront */}
          <div className="pt-2 border-t border-slate-200 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={startAsIndefinite}
                onChange={(e) => setStartAsIndefinite(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Marcar como Sinistro de Prazo Indeterminado (grandes danos / caso complexo)</span>
            </label>

            {startAsIndefinite && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-amber-50/60 border border-amber-200 rounded-md">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Próxima cobrança
                  </label>
                  <input
                    type="date"
                    value={indefNextDateInit}
                    onChange={(e) => setIndefNextDateInit(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Recorrência (dias)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={indefIntervalInit}
                    onChange={(e) => setIndefIntervalInit(Number(e.target.value) || 10)}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Observação do caso
                  </label>
                  <input
                    type="text"
                    value={indefNotesInit}
                    onChange={(e) => setIndefNotesInit(e.target.value)}
                    placeholder="Ex: Obra estrutural / perícia"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Registrar AVISADO À SEGURADORA e Iniciar Fluxo</span>
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* =============================================================== */}
          {/* ACTIVATED SUMMARY HEADER (Editable Notice Date & Claim Number)  */}
          {/* =============================================================== */}
          <div className="border border-slate-200 rounded-lg bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-900">AVISADO À SEGURADORA</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-slate-700">
                    {formatYmdBR(wf?.insurerNotifiedAt)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Fluxo {config.templates[wf!.templateKey]?.label ?? wf!.templateKey}</span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${getWorkflowStatusTone(summaryStatus)}`}>
                    {summaryStatus}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {wf?.indefiniteDeadline.enabled
                    ? `Prazo Indeterminado ativo · próx. cobrança ${formatYmdBR(
                        wf.indefiniteDeadline.nextChargeDate
                      )} (a cada ${wf.indefiniteDeadline.intervalDays}d · nunca encerra por atraso)`
                    : 'Avanço automático por eventos. Nenhum sinistro é encerrado automaticamente por atraso.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingNoticeDate((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Editar data do aviso</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowIndefinitePanel((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md whitespace-nowrap ${
                    wf?.indefiniteDeadline.enabled
                      ? 'bg-amber-100 text-amber-900 hover:bg-amber-200'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <InfinityIcon className="w-3.5 h-3.5" />
                  <span>Prazo Indeterminado</span>
                </button>
                {!finalized && (
                  <button
                    type="button"
                    onClick={handleFinalizeWorkflow}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Finalizar Sinistro</span>
                  </button>
                )}
              </div>
            </div>

            {/* Inline Claim Number Bar */}
            <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="text-xs font-medium text-slate-700 whitespace-nowrap">
                Nº do Sinistro na Seguradora:
              </label>
              <div className="flex items-center gap-2 flex-1">
                <input
                  type="text"
                  value={editClaimNumber}
                  onChange={(e) => setEditClaimNumber(e.target.value)}
                  placeholder="Digite o nº oficial para encerrar a cobrança automaticamente"
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={handleSaveInsurerClaimNumber}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Nº</span>
                </button>
              </div>
            </div>

            {/* Inline Edit Notice Date Panel */}
            {editingNoticeDate && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                <div className="flex flex-wrap items-end gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      Nova data de início (aviso à seguradora)
                    </label>
                    <input
                      type="date"
                      value={editNoticeDateValue}
                      onChange={(e) => setEditNoticeDateValue(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                    />
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 pb-1.5">
                    <input
                      type="checkbox"
                      checked={keepManualDates}
                      onChange={(e) => setKeepManualDates(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    <span>Manter prazos reagendados manualmente</span>
                  </label>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <button
                      type="button"
                      onClick={() => setEditingNoticeDate(false)}
                      className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveEditedNoticeDate}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Recalcular Etapas</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Inline Indefinite Deadline Configuration Panel */}
            {showIndefinitePanel && (
              <form
                onSubmit={handleSaveIndefinite}
                className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-md space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={indefEnabled}
                      onChange={(e) => setIndefEnabled(e.target.checked)}
                      className="rounded border-slate-300 text-amber-700"
                    />
                    <span>Ativar Prazo Indeterminado (sem data final · nunca encerra por atraso)</span>
                  </label>
                </div>
                {indefEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Data da próxima cobrança
                      </label>
                      <input
                        type="date"
                        required
                        value={indefNextDate}
                        onChange={(e) => setIndefNextDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Intervalo recorrente (dias)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={indefInterval}
                        onChange={(e) => setIndefInterval(Number(e.target.value) || 10)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Motivo / observação
                      </label>
                      <input
                        type="text"
                        value={indefNotes}
                        onChange={(e) => setIndefNotes(e.target.value)}
                        placeholder="Ex: Grande dano, perícia complexa..."
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                      />
                    </div>
                  </div>
                )}
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowIndefinitePanel(false)}
                    className="px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded"
                  >
                    Salvar Prazo Indeterminado
                  </button>
                </div>
              </form>
            )}

            {/* Awaiting Return Banner */}
            {wf?.awaitingReturnSince && !finalized && (
              <div className="pt-2 border-t border-slate-200 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-amber-800 font-medium">
                    Aguardando retorno ({wf.awaitingReturnFrom || 'seguradora'}) desde{' '}
                    <span className="font-mono tabular-nums">
                      {formatDateTimeBR(wf.awaitingReturnSince)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowReturnInput((v) => !v)}
                    className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded whitespace-nowrap"
                  >
                    Registrar Retorno Recebido
                  </button>
                </div>
                {showReturnInput && (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={returnNote}
                      onChange={(e) => setReturnNote(e.target.value)}
                      placeholder="Resumo do retorno recebido..."
                      className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmReturnReceived}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded whitespace-nowrap"
                    >
                      Confirmar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Auto Parts Overdue Alert Banner */}
          {overduePartsStep && !finalized && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <ShieldAlert className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-red-900">
                    Prazo de entrega das peças vencido ({formatYmdBR(overduePartsStep.dueDate)})
                  </p>
                  <p className="text-red-800 mt-0.5">
                    Gere a cobrança automática recorrente (a cada{' '}
                    {config.autoPartsChaseIntervalDays} dias) até registrar o retorno/entrega das
                    peças.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCreatePartsAutoChase}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-md whitespace-nowrap"
              >
                Criar Cobrança Automática de Peças
              </button>
            </div>
          )}

          {/* =============================================================== */}
          {/* STEPS TIMELINE LIST                                             */}
          {/* =============================================================== */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold text-slate-900">
                Etapas do Cronograma ({wf!.steps.length})
              </h4>
              <button
                type="button"
                onClick={() => {
                  setChargeStep(null);
                  setChargeModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>Registrar Cobrança Geral</span>
              </button>
            </div>

            {wf!.steps.map((step, idx) => {
              const effectiveStatus = resolveEffectiveStepStatus(step, config, todayYmd);
              const isCompleted = Boolean(step.completedAt);
              const isCanceled = Boolean(step.canceledAt);
              const isWaiting = effectiveStatus === 'Aguardando início';
              const isActive = !isCompleted && !isCanceled && !isWaiting;
              const delta = step.dueDate ? diffDaysYmd(todayYmd, step.dueDate) : null;
              const historyOpen = Boolean(expandedHistoryIds[step.id]);

              return (
                <div
                  key={step.id}
                  className={`border rounded-lg p-4 space-y-3 ${
                    isCanceled
                      ? 'bg-slate-50/70 border-slate-200 opacity-75'
                      : isCompleted
                      ? 'bg-slate-50/50 border-slate-200'
                      : effectiveStatus === 'Vencido'
                      ? 'bg-white border-red-300'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  {/* Top Row: Index, Name, Status */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <h5
                          className={`text-sm font-semibold ${
                            isCanceled
                              ? 'text-slate-500 line-through'
                              : isCompleted
                              ? 'text-slate-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {step.title}
                        </h5>
                      </div>
                      {step.description && (
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                          {step.description}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-xs font-semibold ${
                          isCanceled ? 'text-slate-500' : getWorkflowStatusTone(effectiveStatus)
                        }`}
                      >
                        {isCanceled ? 'Cancelada (Finalizado)' : effectiveStatus}
                      </span>
                      {isActive && delta !== null && (
                        <p
                          className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                            delta < 0
                              ? 'text-red-700 font-semibold'
                              : delta === 0
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-500'
                          }`}
                        >
                          {delta < 0
                            ? `${Math.abs(delta)}d em atraso`
                            : delta === 0
                            ? 'Vence hoje'
                            : `em ${delta}d`}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Metadata Grid (Unboxed clean typography) */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      Início:{' '}
                      <strong className="font-mono tabular-nums text-slate-900">
                        {formatYmdBR(step.startDate)}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span>
                      Vencimento:{' '}
                      <strong className="font-mono tabular-nums text-slate-900">
                        {formatYmdBR(step.dueDate)}
                      </strong>
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span>
                      Responsável: <strong className="text-slate-800">{step.responsible}</strong>
                    </span>
                    {step.completedAt && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-emerald-700">
                          Concluída em{' '}
                          <strong className="font-mono tabular-nums">
                            {formatYmdBR(step.completedEventDate || step.completedAt)}
                          </strong>
                        </span>
                      </>
                    )}
                  </div>

                  {step.nextStepLabel && (
                    <p className="text-[11px] text-slate-500">
                      Próxima etapa: <span className="text-slate-700 font-medium">{step.nextStepLabel}</span>
                    </p>
                  )}

                  {step.notes && (
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 whitespace-pre-line">
                      {step.notes}
                    </p>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isCompleted && !isCanceled && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenComplete(step)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Concluir</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenReschedule(step)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Reagendar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setChargeStep(step);
                              setChargeModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md whitespace-nowrap"
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span>Registrar Cobrança</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenMetaEditor(step)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md whitespace-nowrap"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryIds((prev) => ({ ...prev, [step.id]: !prev[step.id] }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Histórico ({step.actionHistory.length})</span>
                      {historyOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Inline Complete Prompt */}
                  {completingStepId === step.id && (
                    <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-md space-y-2.5">
                      <p className="text-xs font-semibold text-emerald-900">
                        Concluir etapa e disparar próximo marco automático
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            {step.eventDateLabel || 'Data real do evento / conclusão'}
                          </label>
                          <input
                            type="date"
                            value={completeEventDate}
                            onChange={(e) => setCompleteEventDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Observação da conclusão (opcional)
                          </label>
                          <input
                            type="text"
                            value={completeNote}
                            onChange={(e) => setCompleteNote(e.target.value)}
                            placeholder="Ex: Vistoria realizada na oficina X..."
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setCompletingStepId(null)}
                          className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmComplete(step.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                        >
                          Confirmar Conclusão
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Reschedule Prompt */}
                  {reschedulingStepId === step.id && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                      <p className="text-xs font-semibold text-slate-900">
                        Alterar prazo manualmente (reagendar etapa)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Nova data de vencimento
                          </label>
                          <input
                            type="date"
                            value={rescheduleDate}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Motivo do reagendamento
                          </label>
                          <input
                            type="text"
                            value={rescheduleReason}
                            onChange={(e) => setRescheduleReason(e.target.value)}
                            placeholder="Ex: Seguradora pediu 3 dias extras..."
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                          />
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReschedulingStepId(null)}
                          className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmReschedule(step.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded"
                        >
                          Salvar Novo Prazo
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Meta Editor (Responsible / Status / Notes) */}
                  {editingMetaStepId === step.id && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Responsável
                          </label>
                          <input
                            type="text"
                            value={metaResponsible}
                            onChange={(e) => setMetaResponsible(e.target.value)}
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">
                            Status da etapa (13 status oficiais)
                          </label>
                          <select
                            value={metaManualStatus}
                            onChange={(e) =>
                              setMetaManualStatus(e.target.value as WorkflowStatus | '')
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                          >
                            <option value="">Automático (pelo prazo e fase)</option>
                            {WORKFLOW_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Observação da etapa
                        </label>
                        <textarea
                          rows={2}
                          value={metaNotes}
                          onChange={(e) => setMetaNotes(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingMetaStepId(null)}
                          className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveStepMeta(step.id)}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded"
                        >
                          Salvar Etapa
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Collapsible Immutable Action & Charge History */}
                  {historyOpen && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      {step.actionHistory.map((entry) => (
                        <div key={entry.id} className="text-xs flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800">{entry.summary}</p>
                            {entry.detail && (
                              <p className="text-[11px] text-slate-500 mt-0.5">{entry.detail}</p>
                            )}
                            {entry.messageSent && (
                              <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded px-2 py-1 mt-1 whitespace-pre-line">
                                {entry.messageSent}
                              </p>
                            )}
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                            {formatDateTimeBR(entry.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Charge Modal */}
      <WorkflowChargeModal
        isOpen={chargeModalOpen}
        claim={claim}
        step={chargeStep}
        config={config}
        onClose={() => {
          setChargeModalOpen(false);
          setChargeStep(null);
        }}
        onConfirmCharge={(payload) => {
          const updated = recordWorkflowCharge(claim, chargeStep?.id ?? null, payload, config);
          onUpdateClaim(updated);
          flash('Cobrança registrada permanentemente no histórico do sinistro.');
        }}
      />
    </div>
  );
}
