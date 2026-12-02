import type {
  ChargeChannel,
  ChargeTarget,
  ClaimRecord,
  ClaimWorkflowState,
  PolicyType,
  PolicyTypeDefinition,
  WorkflowAutomationConfig,
  WorkflowStatus,
  WorkflowStep,
  WorkflowStepActionEntry,
  WorkflowStepTemplateDef,
  WorkflowTemplateKey,
} from '../types/claims';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';

// ============================================================================
// Pure Local YYYY-MM-DD Date Helpers (zero timezone drift)
// ============================================================================

export function getTodayYmd(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidYmd(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10)));
}

export function parseYmdToUtcMs(ymd: string): number {
  const clean = ymd.slice(0, 10);
  const [y, m, d] = clean.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function addDaysYmd(ymd: string, offsetDays: number): string {
  const baseMs = parseYmdToUtcMs(ymd);
  const target = new Date(baseMs + Math.round(offsetDays) * 86400000);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Signed day difference: (targetYmd - baseYmd).
 * Negative => target is in the past relative to base.
 * 0 => same day.
 * Positive => target is in the future.
 */
export function diffDaysYmd(baseYmd: string, targetYmd: string): number {
  const a = parseYmdToUtcMs(baseYmd);
  const b = parseYmdToUtcMs(targetYmd);
  return Math.round((b - a) / 86400000);
}

export function formatYmdBR(ymd: string | null | undefined): string {
  if (!ymd) return '—';
  const clean = ymd.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// ============================================================================
// Default Configurable Workflow Templates (Residencial, Auto, Genérico)
// ============================================================================

export const DEFAULT_WORKFLOW_CONFIG: WorkflowAutomationConfig = {
  warningDaysBeforeDue: 1,
  stalledDaysThreshold: 5,
  noReturnDaysThreshold: 3,
  autoPartsChaseIntervalDays: 3,
  defaultIndefiniteIntervalDays: 10,
  defaultResponsible: 'Operador Corretora',
  whatsappChargeTemplate:
    'Olá! Referente ao sinistro de {segurado} ({seguradora} · Nº {numero_sinistro} · Protocolo {protocolo}), estamos acompanhando a etapa "{etapa}" prevista para {vencimento}. Poderia nos passar uma posição atualizada?',
  emailChargeSubjectTemplate:
    'Acompanhamento de Sinistro · {segurado} · Nº {numero_sinistro} ({etapa})',
  emailChargeBodyTemplate:
    'Prezados,\n\nSolicitamos posicionamento atualizado referente ao sinistro abaixo:\n\n- Segurado: {segurado}\n- Seguradora: {seguradora}\n- Número do Sinistro: {numero_sinistro}\n- Protocolo Interno: {protocolo}\n- Placa / Referência: {placa}\n- Etapa em acompanhamento: {etapa}\n- Previsão / Vencimento: {vencimento}\n\nAguardamos retorno para atualização do segurado.\n\nAtenciosamente,\nDilamar Corretora de Seguros',
  templates: {
    residencial: {
      key: 'residencial',
      label: 'Residencial',
      description:
        'D+2 número do sinistro (fecha automaticamente ao preencher), D+10, D+20, D+30 prioritário e recorrência a cada 10 dias enquanto ativo.',
      recurringAfterLastStep: true,
      recurringIntervalDays: 10,
      steps: [
        {
          stepKey: 'res_check_number',
          title: 'Verificar inclusão do número do sinistro',
          description:
            'Confirmar número oficial do sinistro gerado pela seguradora. Encerra automaticamente ao informar o número.',
          triggerType: 'on_notice',
          offsetDays: 2,
          baseActiveStatus: 'Aguardando seguradora',
          nextStepLabel: '1º acompanhamento (D+10)',
          isClaimNumberCheck: true,
          enabled: true,
        },
        {
          stepKey: 'res_d10',
          title: '1º acompanhamento na seguradora',
          description: 'Validar andamento inicial da análise, vistoria ou pendências de documentos.',
          triggerType: 'on_notice',
          offsetDays: 10,
          baseActiveStatus: 'Aguardando seguradora',
          nextStepLabel: '2º acompanhamento (D+20)',
          enabled: true,
        },
        {
          stepKey: 'res_d20',
          title: '2º acompanhamento na seguradora',
          description: 'Cobrar parecer técnico, liquidação ou complementação de análise.',
          triggerType: 'on_notice',
          offsetDays: 20,
          baseActiveStatus: 'Aguardando seguradora',
          nextStepLabel: 'Acompanhamento prioritário (D+30)',
          enabled: true,
        },
        {
          stepKey: 'res_d30',
          title: 'Acompanhamento prioritário (D+30)',
          description:
            'Prazo regulatório de 30 dias — cobrança prioritária de definição/indenização. Se permanecer ativo, repete a cada 10 dias.',
          triggerType: 'on_notice',
          offsetDays: 30,
          baseActiveStatus: 'Acompanhamento especial',
          nextStepLabel: 'Acompanhamento recorrente a cada 10 dias',
          enabled: true,
        },
      ],
    },
    auto: {
      key: 'auto',
      label: 'Automóvel',
      description:
        'Fluxo guiado por eventos: número do sinistro, solicitação e agendamento de vistoria, +2d autorização após vistoria realizada, pedido de peças, +15d peças com cobrança automática e entrega do veículo.',
      recurringAfterLastStep: false,
      recurringIntervalDays: 10,
      steps: [
        {
          stepKey: 'auto_claim_number',
          title: 'Solicitar / incluir número do sinistro',
          description:
            'Tarefa imediata após o aviso. Encerra automaticamente assim que o número do sinistro for preenchido.',
          triggerType: 'on_notice',
          offsetDays: 0,
          baseActiveStatus: 'Aguardando seguradora',
          nextStepLabel: 'Solicitar vistoria',
          isClaimNumberCheck: true,
          enabled: true,
        },
        {
          stepKey: 'auto_request_inspection',
          title: 'Solicitar vistoria do veículo',
          description: 'Acionar oficina ou seguradora para abertura da vistoria inicial.',
          triggerType: 'on_notice',
          offsetDays: 0,
          baseActiveStatus: 'Aguardando vistoria',
          nextStepLabel: 'Verificar agendamento da vistoria (D+3)',
          enabled: true,
        },
        {
          stepKey: 'auto_check_inspection_schedule',
          title: 'Verificar agendamento da vistoria',
          description:
            'Confirmar data marcada para a vistoria. Ao concluir informando a data marcada, o sinistro muda para VISTORIA AGENDADA.',
          triggerType: 'on_notice',
          offsetDays: 3,
          baseActiveStatus: 'Aguardando vistoria',
          nextStepLabel: 'Vistoria agendada',
          eventDateLabel: 'Data agendada para a vistoria',
          enabled: true,
        },
        {
          stepKey: 'auto_inspection_scheduled',
          title: 'Vistoria agendada (confirmar realização)',
          description:
            'Acompanhar a realização da vistoria na data marcada. Ao marcar como REALIZADA, inicia automaticamente o prazo de 2 dias para autorização.',
          triggerType: 'after_step',
          dependsOnStepKey: 'auto_check_inspection_schedule',
          offsetDays: 0,
          baseActiveStatus: 'Aguardando vistoria',
          nextStepLabel: 'Acompanhamento da autorização/liberação (+2d)',
          useEventDateAsDueDate: true,
          eventDateLabel: 'Data em que a vistoria foi REALIZADA',
          enabled: true,
        },
        {
          stepKey: 'auto_authorization_release',
          title: 'Acompanhar autorização / liberação do reparo',
          description:
            'Prazo de 2 dias iniciado exclusivamente após a vistoria ser marcada como realizada.',
          triggerType: 'after_step',
          dependsOnStepKey: 'auto_inspection_scheduled',
          offsetDays: 2,
          baseActiveStatus: 'Aguardando autorização',
          nextStepLabel: 'Solicitar / registrar pedido de peças',
          eventDateLabel: 'Data da autorização do reparo',
          enabled: true,
        },
        {
          stepKey: 'auto_order_parts',
          title: 'Solicitar / registrar pedido de peças',
          description:
            'Confirmar emissão do pedido de peças junto à oficina/seguradora. Ao registrar o pedido, inicia o prazo de 15 dias.',
          triggerType: 'after_step',
          dependsOnStepKey: 'auto_authorization_release',
          offsetDays: 0,
          baseActiveStatus: 'Aguardando peças',
          nextStepLabel: 'Acompanhamento de entrega das peças (+15d)',
          eventDateLabel: 'Data do pedido de peças',
          enabled: true,
        },
        {
          stepKey: 'auto_track_parts',
          title: 'Acompanhar entrega das peças',
          description:
            'Prazo de 15 dias a partir do pedido de peças. Se vencer sem entrega, gera cobrança automática recorrente até retorno.',
          triggerType: 'after_step',
          dependsOnStepKey: 'auto_order_parts',
          offsetDays: 15,
          baseActiveStatus: 'Aguardando peças',
          nextStepLabel: 'Acompanhar reparo, conclusão e entrega do veículo',
          isPartsTracking: true,
          eventDateLabel: 'Data de entrega das peças / início do reparo',
          enabled: true,
        },
        {
          stepKey: 'auto_repair_delivery',
          title: 'Acompanhar reparo, conclusão e entrega do veículo',
          description:
            'Monitorar execução dos reparos na oficina, vistoria final de qualidade e entrega ao segurado/terceiro.',
          triggerType: 'after_step',
          dependsOnStepKey: 'auto_track_parts',
          offsetDays: 10,
          baseActiveStatus: 'Em reparo',
          nextStepLabel: 'Sinistro finalizado',
          eventDateLabel: 'Data de conclusão e entrega do veículo',
          enabled: true,
        },
      ],
    },
    generico: {
      key: 'generico',
      label: 'Genérico (Empresarial, Vida e Outros)',
      description:
        'Fluxo configurável padrão para ramos Empresarial, Vida e demais coberturas, com cobrança de número e acompanhamentos periódicos.',
      recurringAfterLastStep: true,
      recurringIntervalDays: 10,
      steps: [
        {
          stepKey: 'gen_check_number',
          title: 'Verificar inclusão do número do sinistro',
          description: 'Confirmar número do sinistro na companhia. Fecha automaticamente ao preencher.',
          triggerType: 'on_notice',
          offsetDays: 2,
          baseActiveStatus: 'Aguardando seguradora',
          nextStepLabel: '1º acompanhamento (D+7)',
          isClaimNumberCheck: true,
          enabled: true,
        },
        {
          stepKey: 'gen_d7',
          title: '1º acompanhamento na seguradora',
          description: 'Verificar recebimento de documentos e abertura da análise.',
          triggerType: 'on_notice',
          offsetDays: 7,
          baseActiveStatus: 'Aguardando seguradora',
          nextStepLabel: '2º acompanhamento (D+15)',
          enabled: true,
        },
        {
          stepKey: 'gen_d15',
          title: '2º acompanhamento / posição da análise',
          description: 'Cobrar parecer ou eventuais solicitações complementares.',
          triggerType: 'on_notice',
          offsetDays: 15,
          baseActiveStatus: 'Aguardando seguradora',
          nextStepLabel: 'Acompanhamento prioritário (D+30)',
          enabled: true,
        },
        {
          stepKey: 'gen_d30',
          title: 'Acompanhamento prioritário (D+30)',
          description: 'Cobrança prioritária de conclusão/pagamento. Repete a cada 10 dias enquanto ativo.',
          triggerType: 'on_notice',
          offsetDays: 30,
          baseActiveStatus: 'Acompanhamento especial',
          nextStepLabel: 'Acompanhamento recorrente a cada 10 dias',
          enabled: true,
        },
      ],
    },
  },
};

export function resolveTemplateKeyForPolicyType(
  policyType: PolicyType,
  policyTypes?: PolicyTypeDefinition[]
): WorkflowTemplateKey {
  const normalized = (policyType ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (policyTypes && policyTypes.length > 0) {
    const matched = policyTypes.find(
      (pt) =>
        pt.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .trim() === normalized
    );
    if (matched) return matched.workflowTemplateKey;
  }

  if (normalized === 'auto') return 'auto';
  if (normalized === 'residencial') return 'residencial';
  return 'generico';
}

export function isClaimFinalized(claim: ClaimRecord): boolean {
  return (
    claim.stage === 'Pagamento efetivado ou encerrado' ||
    Boolean(claim.workflow?.finalizedAt)
  );
}

// ============================================================================
// Effective Status Computation (13 Official Statuses)
// ============================================================================

export function resolveEffectiveStepStatus(
  step: WorkflowStep,
  config: WorkflowAutomationConfig,
  todayYmd: string = getTodayYmd()
): WorkflowStatus {
  if (step.completedAt || step.canceledAt || step.status === 'Finalizado') {
    return 'Finalizado';
  }
  if (!step.startDate || !step.dueDate || step.status === 'Aguardando início') {
    return 'Aguardando início';
  }
  if (step.manualStatus) {
    // Even if manual status is set, overdue still flags visually in Agenda if past due
    const diff = diffDaysYmd(todayYmd, step.dueDate);
    if (diff < 0 && step.manualStatus !== 'Acompanhamento especial') {
      return 'Vencido';
    }
    return step.manualStatus;
  }

  const diff = diffDaysYmd(todayYmd, step.dueDate);
  if (diff < 0) return 'Vencido';
  if (diff <= Math.max(0, config.warningDaysBeforeDue)) return 'A vencer';

  return step.baseActiveStatus || 'Em andamento';
}

export function resolveClaimWorkflowSummaryStatus(
  claim: ClaimRecord,
  config: WorkflowAutomationConfig,
  todayYmd: string = getTodayYmd()
): WorkflowStatus {
  if (isClaimFinalized(claim)) return 'Finalizado';
  const wf = claim.workflow;
  if (!wf || !wf.activated) return 'Aguardando início';

  if (wf.indefiniteDeadline.enabled) {
    const nextDate = wf.indefiniteDeadline.nextChargeDate;
    if (nextDate) {
      const diff = diffDaysYmd(todayYmd, nextDate);
      if (diff < 0) return 'Vencido';
      if (diff <= Math.max(0, config.warningDaysBeforeDue)) return 'A vencer';
    }
    return 'Acompanhamento especial';
  }

  const openSteps = wf.steps.filter((s) => !s.completedAt && !s.canceledAt && s.startDate && s.dueDate);
  if (openSteps.length === 0) {
    const waitingSteps = wf.steps.filter((s) => !s.completedAt && !s.canceledAt);
    return waitingSteps.length > 0 ? 'Aguardando início' : 'Finalizado';
  }

  const statuses = openSteps.map((s) => resolveEffectiveStepStatus(s, config, todayYmd));
  if (statuses.includes('Vencido')) return 'Vencido';
  if (statuses.includes('A vencer')) return 'A vencer';

  // Pick the earliest due active step's contextual status
  const sorted = [...openSteps].sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''));
  return resolveEffectiveStepStatus(sorted[0], config, todayYmd);
}

// ============================================================================
// Step Creation & Trigger Engine (Idempotent — Zero Duplication)
// ============================================================================

function makeStepFromTemplate(
  def: WorkflowStepTemplateDef,
  noticeDate: string,
  responsible: string,
  nowIso: string,
  hasClaimNumber: boolean
): WorkflowStep {
  const isImmediate = def.triggerType === 'on_notice';
  const startDate = isImmediate ? noticeDate : null;
  const dueDate = isImmediate ? addDaysYmd(noticeDate, def.offsetDays) : null;

  const autoCloseNumber = Boolean(def.isClaimNumberCheck && hasClaimNumber);
  const initialStatus: WorkflowStatus = autoCloseNumber
    ? 'Finalizado'
    : isImmediate
    ? def.baseActiveStatus || 'Em andamento'
    : 'Aguardando início';

  const history: WorkflowStepActionEntry[] = [
    {
      id: `sa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: nowIso,
      kind: autoCloseNumber ? 'auto_closed' : isImmediate ? 'created' : 'created',
      summary: autoCloseNumber
        ? 'Etapa encerrada automaticamente (número do sinistro já informado no aviso)'
        : isImmediate
        ? `Etapa criada pelo evento "AVISADO À SEGURADORA" (vencimento ${formatYmdBR(dueDate)})`
        : 'Etapa vinculada a gatilho — aguardando conclusão da etapa anterior',
      actor: 'Automação Flow',
    },
  ];

  return {
    id: `wf-${def.stepKey}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    stepKey: def.stepKey,
    title: def.title,
    description: def.description,
    triggerType: def.triggerType,
    dependsOnStepKey: def.dependsOnStepKey,
    offsetDays: def.offsetDays,
    startDate,
    dueDate,
    status: initialStatus,
    baseActiveStatus: def.baseActiveStatus,
    responsible,
    notes: '',
    completedAt: autoCloseNumber ? nowIso : null,
    completedEventDate: autoCloseNumber ? noticeDate : null,
    canceledAt: null,
    nextStepLabel: def.nextStepLabel,
    isClaimNumberCheck: def.isClaimNumberCheck,
    isPartsTracking: def.isPartsTracking,
    useEventDateAsDueDate: def.useEventDateAsDueDate,
    eventDateLabel: def.eventDateLabel,
    manuallyRescheduled: false,
    actionHistory: history,
  };
}

export function registerInsurerNotice(
  claim: ClaimRecord,
  params: {
    noticeDate: string; // YYYY-MM-DD
    insurerClaimNumber?: string;
    templateKey?: WorkflowTemplateKey;
    responsible?: string;
    indefiniteEnabled?: boolean;
    indefiniteNextChargeDate?: string;
    indefiniteIntervalDays?: number;
    indefiniteNotes?: string;
    externalEmailSent?: boolean;
    externalEmailChannel?: string;
    policyTypes?: PolicyTypeDefinition[];
  },
  config: WorkflowAutomationConfig
): ClaimRecord {
  const nowIso = new Date().toISOString();
  const noticeDate = isValidYmd(params.noticeDate) ? params.noticeDate.slice(0, 10) : getTodayYmd();
  const cleanNumber = (params.insurerClaimNumber ?? claim.insurerClaimNumber ?? '').trim();
  const templateKey =
    params.templateKey ?? resolveTemplateKeyForPolicyType(claim.policyType, params.policyTypes);
  const responsible = (params.responsible || config.defaultResponsible || 'Operador Corretora').trim();
  const template = config.templates[templateKey] ?? config.templates.generico;

  const existingSteps = claim.workflow?.steps ?? [];
  const existingByKey = new Map(existingSteps.map((s) => [s.stepKey, s]));
  const nextSteps: WorkflowStep[] = [...existingSteps];

  for (const def of template.steps) {
    if (!def.enabled) continue;
    if (existingByKey.has(def.stepKey)) continue; // Strict idempotency — never duplicate
    const created = makeStepFromTemplate(def, noticeDate, responsible, nowIso, Boolean(cleanNumber));
    nextSteps.push(created);
    existingByKey.set(def.stepKey, created);
  }

  // Also ensure any existing claim-number check step closes if claim number is now present
  const finalSteps = nextSteps.map((step) => {
    if (step.isClaimNumberCheck && cleanNumber && !step.completedAt && !step.canceledAt) {
      return {
        ...step,
        status: 'Finalizado' as WorkflowStatus,
        completedAt: nowIso,
        completedEventDate: noticeDate,
        actionHistory: [
          ...step.actionHistory,
          {
            id: `sa-${Date.now()}-num`,
            timestamp: nowIso,
            kind: 'auto_closed' as const,
            summary: `Encerrada automaticamente com inclusão do nº ${cleanNumber}`,
            actor: 'Automação Flow',
          },
        ],
      };
    }
    return step;
  });

  const indefiniteEnabled = Boolean(params.indefiniteEnabled);
  const indefiniteInterval = Math.max(
    1,
    Number(params.indefiniteIntervalDays) || config.defaultIndefiniteIntervalDays
  );
  const indefiniteNextDate = indefiniteEnabled
    ? isValidYmd(params.indefiniteNextChargeDate)
      ? params.indefiniteNextChargeDate.slice(0, 10)
      : addDaysYmd(noticeDate, indefiniteInterval)
    : null;

  if (indefiniteEnabled && !existingByKey.has('indefinite_charge_1')) {
    finalSteps.push({
      id: `wf-indef-1-${Date.now()}`,
      stepKey: 'indefinite_charge_1',
      title: 'Acompanhamento recorrente (Prazo Indeterminado)',
      description:
        params.indefiniteNotes?.trim() ||
        'Sinistro complexo/grande dano sem prazo final definido. Não encerra por vencimento.',
      triggerType: 'indefinite_charge',
      offsetDays: indefiniteInterval,
      startDate: noticeDate,
      dueDate: indefiniteNextDate,
      status: 'Acompanhamento especial',
      baseActiveStatus: 'Acompanhamento especial',
      responsible,
      notes: params.indefiniteNotes?.trim() || '',
      completedAt: null,
      canceledAt: null,
      nextStepLabel: `Nova cobrança a cada ${indefiniteInterval} dias`,
      cycleIndex: 1,
      actionHistory: [
        {
          id: `sa-${Date.now()}-indef`,
          timestamp: nowIso,
          kind: 'created',
          summary: `Prazo indeterminado ativado · 1ª cobrança agendada para ${formatYmdBR(indefiniteNextDate)}`,
          actor: 'Automação Flow',
        },
      ],
    });
  }

  const nextWorkflow: ClaimWorkflowState = {
    activated: true,
    insurerNotifiedAt: noticeDate,
    templateKey,
    defaultResponsible: responsible,
    indefiniteDeadline: {
      enabled: indefiniteEnabled,
      nextChargeDate: indefiniteNextDate,
      intervalDays: indefiniteInterval,
      notes: params.indefiniteNotes?.trim() || '',
      activatedAt: indefiniteEnabled ? nowIso : undefined,
    },
    steps: finalSteps,
    lastChargeAt: claim.workflow?.lastChargeAt ?? null,
    lastActivityAt: nowIso,
    awaitingReturnSince: claim.workflow?.awaitingReturnSince ?? null,
    awaitingReturnFrom: claim.workflow?.awaitingReturnFrom ?? null,
    finalizedAt: null,
  };

  const resolvedEmailSentAt = params.externalEmailSent
    ? claim.emailSentAt ??
      (noticeDate === getTodayYmd() ? nowIso : `${noticeDate}T12:00:00.000Z`)
    : claim.emailSentAt;

  return {
    ...claim,
    emailSentAt: resolvedEmailSentAt,
    insurerClaimNumber: cleanNumber || claim.insurerClaimNumber,
    preliminaryStatus: 'Sinistro aberto na seguradora',
    isPreliminary: false,
    stage: claim.stage === 'Cliente fez pedido' ? 'Comunicado a cia' : claim.stage,
    workflow: nextWorkflow,
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: params.externalEmailSent
          ? 'E-mail confirmado fora do sistema e "AVISADO À SEGURADORA" ativado'
          : 'Evento "AVISADO À SEGURADORA" registrado',
        detail: [
          `Data do aviso: ${formatYmdBR(noticeDate)}`,
          params.externalEmailSent
            ? `Canal: ${params.externalEmailChannel?.trim() || 'E-mail enviado fora do sistema'}`
            : '',
          cleanNumber ? `Nº Sinistro: ${cleanNumber}` : 'Sem nº de sinistro (cobrança automática criada)',
          `Fluxo: ${template.label}`,
          indefiniteEnabled ? `Prazo Indeterminado (próx. ${formatYmdBR(indefiniteNextDate)})` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        actor: responsible,
      },
    ],
  };
}

/**
 * Allows editing the notice start date later and recalculates uncompleted on_notice steps
 * without creating duplicates or erasing completed history.
 */
export function updateInsurerNoticeDate(
  claim: ClaimRecord,
  newNoticeDate: string,
  config: WorkflowAutomationConfig,
  keepManuallyRescheduled = true
): ClaimRecord {
  if (!claim.workflow?.activated || !isValidYmd(newNoticeDate)) return claim;
  const cleanDate = newNoticeDate.slice(0, 10);
  if (cleanDate === claim.workflow.insurerNotifiedAt) return claim;

  const nowIso = new Date().toISOString();
  const prevDate = claim.workflow.insurerNotifiedAt;

  const updatedSteps = claim.workflow.steps.map((step) => {
    if (step.completedAt || step.canceledAt) return step;
    if (step.triggerType !== 'on_notice') return step;
    if (keepManuallyRescheduled && step.manuallyRescheduled) return step;

    const recalculatedDue = addDaysYmd(cleanDate, step.offsetDays);
    return {
      ...step,
      startDate: cleanDate,
      dueDate: recalculatedDue,
      actionHistory: [
        ...step.actionHistory,
        {
          id: `sa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowIso,
          kind: 'rescheduled' as const,
          summary: `Recalculada pela nova data de aviso (${formatYmdBR(cleanDate)}) → vencimento ${formatYmdBR(recalculatedDue)}`,
          actor: 'Operador Corretora',
        },
      ],
    };
  });

  // Also ensure parts overdue status or anything else stays valid
  void config;

  return {
    ...claim,
    workflow: {
      ...claim.workflow,
      insurerNotifiedAt: cleanDate,
      lastActivityAt: nowIso,
      steps: updatedSteps,
    },
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: 'Data de aviso à seguradora alterada',
        detail: `${formatYmdBR(prevDate)} → ${formatYmdBR(cleanDate)} (etapas pendentes recalculadas)`,
        actor: 'Operador Corretora',
      },
    ],
  };
}

/**
 * Syncs insurer claim number. If filled, automatically closes the claim-number check step
 * while preserving all other follow-up steps intact.
 */
export function syncInsurerClaimNumber(claim: ClaimRecord, claimNumber: string): ClaimRecord {
  const clean = claimNumber.trim();
  const nowIso = new Date().toISOString();
  const todayYmd = getTodayYmd();

  let autoClosedCount = 0;
  const nextWorkflow = claim.workflow
    ? {
        ...claim.workflow,
        lastActivityAt: nowIso,
        steps: claim.workflow.steps.map((step) => {
          if (clean && step.isClaimNumberCheck && !step.completedAt && !step.canceledAt) {
            autoClosedCount += 1;
            return {
              ...step,
              status: 'Finalizado' as WorkflowStatus,
              completedAt: nowIso,
              completedEventDate: todayYmd,
              actionHistory: [
                ...step.actionHistory,
                {
                  id: `sa-${Date.now()}-num`,
                  timestamp: nowIso,
                  kind: 'auto_closed' as const,
                  summary: `Tarefa encerrada automaticamente ao incluir nº do sinistro: ${clean}`,
                  actor: 'Automação Flow',
                },
              ],
            };
          }
          return step;
        }),
      }
    : undefined;

  return {
    ...claim,
    insurerClaimNumber: clean || undefined,
    workflow: nextWorkflow,
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: clean
          ? `Número do sinistro na seguradora registrado: ${clean}`
          : 'Número do sinistro na seguradora removido',
        detail:
          autoClosedCount > 0
            ? 'Tarefa de cobrança do número do sinistro encerrada automaticamente; demais acompanhamentos mantidos.'
            : undefined,
        actor: 'Operador Corretora',
      },
    ],
  };
}

/**
 * Completes a workflow step and fires dependent triggers:
 * - Activates any `after_step` step whose `dependsOnStepKey === step.stepKey`
 *   using `eventDate` as the trigger date (NOT opening date!).
 * - If completing Auto parts tracking (`isPartsTracking`), auto-cancels pending `recurring_parts_chase` tasks.
 * - If completing the final fixed step (e.g. D+30 Residencial / Genérico) or a recurring step while claim is still open,
 *   creates the next recurring follow-up automatically without duplicating.
 */
export function completeWorkflowStep(
  claim: ClaimRecord,
  stepId: string,
  options: {
    eventDate?: string; // YYYY-MM-DD
    note?: string;
    actor?: string;
  },
  config: WorkflowAutomationConfig
): ClaimRecord {
  const wf = claim.workflow;
  if (!wf) return claim;

  const targetStep = wf.steps.find((s) => s.id === stepId);
  if (!targetStep || targetStep.completedAt || targetStep.canceledAt) return claim;

  const nowIso = new Date().toISOString();
  const eventDate = isValidYmd(options.eventDate) ? options.eventDate.slice(0, 10) : getTodayYmd();
  const actor = options.actor || targetStep.responsible || wf.defaultResponsible || 'Operador Corretora';
  const noteText = (options.note ?? '').trim();

  const activatedLabels: string[] = [];

  // 1. Mark target step completed & activate any dependent steps
  let nextSteps: WorkflowStep[] = wf.steps.map((step) => {
    if (step.id === stepId) {
      return {
        ...step,
        status: 'Finalizado',
        completedAt: nowIso,
        completedEventDate: eventDate,
        notes: noteText ? [step.notes, noteText].filter(Boolean).join('\n') : step.notes,
        actionHistory: [
          ...step.actionHistory,
          {
            id: `sa-${Date.now()}-done`,
            timestamp: nowIso,
            kind: 'completed',
            summary: `Etapa concluída (data do evento: ${formatYmdBR(eventDate)})`,
            detail: noteText || undefined,
            actor,
          },
        ],
      };
    }

    // Activate dependent `after_step` stages strictly from eventDate
    if (
      step.triggerType === 'after_step' &&
      step.dependsOnStepKey === targetStep.stepKey &&
      !step.completedAt &&
      !step.canceledAt &&
      !step.startDate
    ) {
      const startDate = eventDate;
      const dueDate = step.useEventDateAsDueDate
        ? eventDate
        : addDaysYmd(eventDate, step.offsetDays);
      activatedLabels.push(`${step.title} (${formatYmdBR(dueDate)})`);
      return {
        ...step,
        startDate,
        dueDate,
        status: step.baseActiveStatus || 'Em andamento',
        actionHistory: [
          ...step.actionHistory,
          {
            id: `sa-${Date.now()}-act-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: nowIso,
            kind: 'activated',
            summary: `Ativada automaticamente pelo marco "${targetStep.title}" em ${formatYmdBR(eventDate)} → vencimento ${formatYmdBR(dueDate)}`,
            actor: 'Automação Flow',
          },
        ],
      };
    }

    // If parts tracking is completed (parts delivered), cancel pending parts chase steps
    if (
      targetStep.isPartsTracking &&
      step.triggerType === 'recurring_parts_chase' &&
      !step.completedAt &&
      !step.canceledAt
    ) {
      return {
        ...step,
        status: 'Finalizado',
        canceledAt: nowIso,
        actionHistory: [
          ...step.actionHistory,
          {
            id: `sa-${Date.now()}-cancel-chase`,
            timestamp: nowIso,
            kind: 'auto_canceled',
            summary: 'Cobrança de peças encerrada automaticamente após registro de entrega/retorno.',
            actor: 'Automação Flow',
          },
        ],
      };
    }

    return step;
  });

  // 2. Recurring follow-up logic (Residencial / Genérico post-D+30, Auto parts chase, Indefinite)
  const template = config.templates[wf.templateKey];
  const existingKeys = new Set(nextSteps.map((s) => s.stepKey));
  let nextIndefinite = wf.indefiniteDeadline;

  if (!isClaimFinalized(claim)) {
    if (targetStep.triggerType === 'indefinite_charge' && wf.indefiniteDeadline.enabled) {
      const nextCycle = (targetStep.cycleIndex ?? 1) + 1;
      const nextKey = `indefinite_charge_${nextCycle}`;
      const nextDue = addDaysYmd(eventDate, wf.indefiniteDeadline.intervalDays);
      if (!existingKeys.has(nextKey)) {
        nextSteps = [
          ...nextSteps,
          {
            id: `wf-${nextKey}-${Date.now()}`,
            stepKey: nextKey,
            title: `Acompanhamento recorrente #${nextCycle} (Prazo Indeterminado)`,
            description: wf.indefiniteDeadline.notes || targetStep.description,
            triggerType: 'indefinite_charge',
            offsetDays: wf.indefiniteDeadline.intervalDays,
            startDate: eventDate,
            dueDate: nextDue,
            status: 'Acompanhamento especial',
            baseActiveStatus: 'Acompanhamento especial',
            responsible: targetStep.responsible,
            notes: '',
            completedAt: null,
            canceledAt: null,
            nextStepLabel: `Nova cobrança a cada ${wf.indefiniteDeadline.intervalDays} dias`,
            cycleIndex: nextCycle,
            actionHistory: [
              {
                id: `sa-${Date.now()}-indef-next`,
                timestamp: nowIso,
                kind: 'created',
                summary: `Próximo lembrete recorrente criado para ${formatYmdBR(nextDue)}`,
                actor: 'Automação Flow',
              },
            ],
          },
        ];
        nextIndefinite = { ...wf.indefiniteDeadline, nextChargeDate: nextDue };
        activatedLabels.push(`Lembrete recorrente #${nextCycle} (${formatYmdBR(nextDue)})`);
      }
    } else if (
      targetStep.triggerType === 'recurring_parts_chase' &&
      nextSteps.some((s) => s.isPartsTracking && !s.completedAt && !s.canceledAt)
    ) {
      const nextCycle = (targetStep.cycleIndex ?? 1) + 1;
      const nextKey = `auto_parts_chase_${nextCycle}`;
      const interval = Math.max(1, config.autoPartsChaseIntervalDays);
      const nextDue = addDaysYmd(eventDate, interval);
      if (!existingKeys.has(nextKey)) {
        nextSteps = [
          ...nextSteps,
          {
            id: `wf-${nextKey}-${Date.now()}`,
            stepKey: nextKey,
            title: `Cobrança automática de peças em atraso #${nextCycle}`,
            description: `Repetição automática a cada ${interval} dia(s) até confirmação de entrega das peças.`,
            triggerType: 'recurring_parts_chase',
            offsetDays: interval,
            startDate: eventDate,
            dueDate: nextDue,
            status: 'Aguardando peças',
            baseActiveStatus: 'Aguardando peças',
            responsible: targetStep.responsible,
            notes: '',
            completedAt: null,
            canceledAt: null,
            nextStepLabel: `Repetir cobrança a cada ${interval} dias até retorno`,
            cycleIndex: nextCycle,
            actionHistory: [
              {
                id: `sa-${Date.now()}-pchase-next`,
                timestamp: nowIso,
                kind: 'created',
                summary: `Próxima cobrança automática de peças agendada para ${formatYmdBR(nextDue)}`,
                actor: 'Automação Flow',
              },
            ],
          },
        ];
        activatedLabels.push(`Cobrança de peças #${nextCycle} (${formatYmdBR(nextDue)})`);
      }
    } else if (template?.recurringAfterLastStep && !wf.indefiniteDeadline.enabled) {
      const enabledTemplateSteps = template.steps.filter((s) => s.enabled);
      const lastTemplateStepKey = enabledTemplateSteps[enabledTemplateSteps.length - 1]?.stepKey;
      const isTriggeringRecurrence =
        targetStep.stepKey === lastTemplateStepKey ||
        targetStep.triggerType === 'recurring_post_d30';

      if (isTriggeringRecurrence) {
        const nextCycle =
          targetStep.triggerType === 'recurring_post_d30'
            ? (targetStep.cycleIndex ?? 1) + 1
            : 1;
        const interval = Math.max(1, template.recurringIntervalDays || 10);
        const nextKey = `${wf.templateKey}_recurring_${nextCycle}`;
        const nextDue = addDaysYmd(eventDate, interval);
        if (!existingKeys.has(nextKey)) {
          nextSteps = [
            ...nextSteps,
            {
              id: `wf-${nextKey}-${Date.now()}`,
              stepKey: nextKey,
              title: `Acompanhamento recorrente pós-D+30 (#${nextCycle})`,
              description: `Repetição automática a cada ${interval} dias enquanto o sinistro não for finalizado.`,
              triggerType: 'recurring_post_d30',
              offsetDays: interval,
              startDate: eventDate,
              dueDate: nextDue,
              status: 'Acompanhamento especial',
              baseActiveStatus: 'Acompanhamento especial',
              responsible: targetStep.responsible,
              notes: '',
              completedAt: null,
              canceledAt: null,
              nextStepLabel: `Repetir a cada ${interval} dias enquanto não finalizado`,
              cycleIndex: nextCycle,
              actionHistory: [
                {
                  id: `sa-${Date.now()}-rec`,
                  timestamp: nowIso,
                  kind: 'created',
                  summary: `Acompanhamento recorrente #${nextCycle} criado para ${formatYmdBR(nextDue)}`,
                  actor: 'Automação Flow',
                },
              ],
            },
          ];
          activatedLabels.push(`Acompanhamento recorrente #${nextCycle} (${formatYmdBR(nextDue)})`);
        }
      }
    }
  }

  return {
    ...claim,
    workflow: {
      ...wf,
      indefiniteDeadline: nextIndefinite,
      lastActivityAt: nowIso,
      steps: nextSteps,
    },
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: `Etapa concluída: ${targetStep.title}`,
        detail: [
          `Evento em ${formatYmdBR(eventDate)}`,
          activatedLabels.length > 0 ? `Próxima ativada: ${activatedLabels.join(', ')}` : '',
          noteText,
        ]
          .filter(Boolean)
          .join(' · '),
        actor,
      },
    ],
  };
}

/**
 * Creates an automatic parts overdue chase step if Auto parts tracking has passed its due date
 * and no open chase step currently exists. Idempotent — never creates duplicates.
 */
export function ensurePartsOverdueChaseStep(
  claim: ClaimRecord,
  config: WorkflowAutomationConfig,
  todayYmd: string = getTodayYmd()
): ClaimRecord {
  const wf = claim.workflow;
  if (!wf || !wf.activated || isClaimFinalized(claim)) return claim;

  const partsStep = wf.steps.find(
    (s) => s.isPartsTracking && !s.completedAt && !s.canceledAt && Boolean(s.dueDate)
  );
  if (!partsStep || !partsStep.dueDate) return claim;
  if (diffDaysYmd(todayYmd, partsStep.dueDate) >= 0) return claim; // Not overdue yet

  const hasOpenChase = wf.steps.some(
    (s) => s.triggerType === 'recurring_parts_chase' && !s.completedAt && !s.canceledAt
  );
  if (hasOpenChase) return claim;

  const existingCycles = wf.steps
    .filter((s) => s.triggerType === 'recurring_parts_chase')
    .map((s) => s.cycleIndex ?? 1);
  const nextCycle = existingCycles.length > 0 ? Math.max(...existingCycles) + 1 : 1;
  const stepKey = `auto_parts_chase_${nextCycle}`;
  if (wf.steps.some((s) => s.stepKey === stepKey)) return claim;

  const nowIso = new Date().toISOString();
  const interval = Math.max(1, config.autoPartsChaseIntervalDays);
  const newChaseStep: WorkflowStep = {
    id: `wf-${stepKey}-${Date.now()}`,
    stepKey,
    title: `Cobrança automática de peças em atraso #${nextCycle}`,
    description: `Peças ultrapassaram o prazo (${formatYmdBR(partsStep.dueDate)}). Repetir cobrança a cada ${interval} dia(s) até registrar retorno/entrega.`,
    triggerType: 'recurring_parts_chase',
    offsetDays: interval,
    startDate: todayYmd,
    dueDate: todayYmd,
    status: 'Aguardando peças',
    baseActiveStatus: 'Aguardando peças',
    responsible: partsStep.responsible || wf.defaultResponsible,
    notes: '',
    completedAt: null,
    canceledAt: null,
    nextStepLabel: `Repetir cobrança a cada ${interval} dias até entrega das peças`,
    cycleIndex: nextCycle,
    actionHistory: [
      {
        id: `sa-${Date.now()}-autochase`,
        timestamp: nowIso,
        kind: 'created',
        summary: `Cobrança automática criada pelo atraso na entrega das peças (prazo era ${formatYmdBR(partsStep.dueDate)})`,
        actor: 'Automação Flow',
      },
    ],
  };

  return {
    ...claim,
    workflow: {
      ...wf,
      lastActivityAt: nowIso,
      steps: [...wf.steps, newChaseStep],
    },
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: `Cobrança automática de peças criada (#${nextCycle})`,
        detail: `Prazo de peças venceu em ${formatYmdBR(partsStep.dueDate)} sem confirmação de entrega.`,
        actor: 'Automação Flow',
      },
    ],
  };
}

export function rescheduleWorkflowStep(
  claim: ClaimRecord,
  stepId: string,
  newDueDate: string,
  reason: string,
  actor = 'Operador Corretora'
): ClaimRecord {
  const wf = claim.workflow;
  if (!wf || !isValidYmd(newDueDate)) return claim;
  const cleanDue = newDueDate.slice(0, 10);
  const target = wf.steps.find((s) => s.id === stepId);
  if (!target || target.completedAt || target.canceledAt) return claim;

  const nowIso = new Date().toISOString();
  const prevDue = target.dueDate;

  const updatedSteps = wf.steps.map((s) => {
    if (s.id !== stepId) return s;
    return {
      ...s,
      startDate: s.startDate || getTodayYmd(),
      dueDate: cleanDue,
      manuallyRescheduled: true,
      actionHistory: [
        ...s.actionHistory,
        {
          id: `sa-${Date.now()}-resch`,
          timestamp: nowIso,
          kind: 'rescheduled' as const,
          summary: `Prazo reagendado: ${formatYmdBR(prevDue)} → ${formatYmdBR(cleanDue)}`,
          detail: reason.trim() || undefined,
          actor,
        },
      ],
    };
  });

  const nextIndefinite =
    target.triggerType === 'indefinite_charge' && wf.indefiniteDeadline.enabled
      ? { ...wf.indefiniteDeadline, nextChargeDate: cleanDue }
      : wf.indefiniteDeadline;

  return {
    ...claim,
    workflow: {
      ...wf,
      indefiniteDeadline: nextIndefinite,
      lastActivityAt: nowIso,
      steps: updatedSteps,
    },
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: `Etapa reagendada: ${target.title}`,
        detail: [
          `${formatYmdBR(prevDue)} → ${formatYmdBR(cleanDue)}`,
          reason.trim(),
        ]
          .filter(Boolean)
          .join(' · '),
        actor,
      },
    ],
  };
}

export function updateWorkflowStepMeta(
  claim: ClaimRecord,
  stepId: string,
  patch: {
    responsible?: string;
    notes?: string;
    manualStatus?: WorkflowStatus | '';
  }
): ClaimRecord {
  const wf = claim.workflow;
  if (!wf) return claim;
  const nowIso = new Date().toISOString();

  const updatedSteps = wf.steps.map((s) => {
    if (s.id !== stepId) return s;
    const nextManual =
      patch.manualStatus === undefined
        ? s.manualStatus
        : patch.manualStatus === ''
        ? undefined
        : patch.manualStatus;

    const statusChanged =
      patch.manualStatus !== undefined && nextManual !== s.manualStatus;

    return {
      ...s,
      responsible: patch.responsible !== undefined ? patch.responsible : s.responsible,
      notes: patch.notes !== undefined ? patch.notes : s.notes,
      manualStatus: nextManual,
      actionHistory: statusChanged
        ? [
            ...s.actionHistory,
            {
              id: `sa-${Date.now()}-st`,
              timestamp: nowIso,
              kind: 'status_changed' as const,
              summary: nextManual
                ? `Status definido manualmente para "${nextManual}"`
                : 'Status retornado para cálculo automático',
              actor: 'Operador Corretora',
            },
          ]
        : s.actionHistory,
    };
  });

  return {
    ...claim,
    workflow: {
      ...wf,
      lastActivityAt: nowIso,
      steps: updatedSteps,
    },
  };
}

/**
 * Records a charge (cobrança) permanently — NEVER deletes past charge history.
 * Optionally schedules the next recurring follow-up if requested.
 */
export function recordWorkflowCharge(
  claim: ClaimRecord,
  stepId: string | null,
  payload: {
    channel: ChargeChannel;
    target: ChargeTarget;
    messageText: string;
    note?: string;
    actor?: string;
    nextFollowUpDate?: string; // optional manual reschedule / next recurring date
  },
  config: WorkflowAutomationConfig
): ClaimRecord {
  const wf = claim.workflow;
  if (!wf) return claim;
  const nowIso = new Date().toISOString();
  const actor = payload.actor || wf.defaultResponsible || 'Operador Corretora';
  const channelLabel =
    payload.channel === 'whatsapp'
      ? 'WhatsApp'
      : payload.channel === 'email'
      ? 'E-mail'
      : 'Interno';
  const targetLabel =
    payload.target === 'seguradora'
      ? 'Seguradora'
      : payload.target === 'cliente'
      ? 'Cliente'
      : 'Oficina';

  const targetStep = stepId ? wf.steps.find((s) => s.id === stepId) : undefined;

  let nextSteps = wf.steps.map((s) => {
    if (!targetStep || s.id !== targetStep.id) return s;
    const updatedDue =
      isValidYmd(payload.nextFollowUpDate) && !s.completedAt && !s.canceledAt
        ? payload.nextFollowUpDate.slice(0, 10)
        : s.dueDate;
    return {
      ...s,
      dueDate: updatedDue,
      manuallyRescheduled: isValidYmd(payload.nextFollowUpDate) ? true : s.manuallyRescheduled,
      actionHistory: [
        ...s.actionHistory,
        {
          id: `sa-${Date.now()}-chg`,
          timestamp: nowIso,
          kind: 'charge' as const,
          summary: `Cobrança registrada para ${targetLabel} via ${channelLabel}`,
          detail: [
            payload.note?.trim(),
            isValidYmd(payload.nextFollowUpDate)
              ? `Próx. acompanhamento: ${formatYmdBR(payload.nextFollowUpDate)}`
              : '',
          ]
            .filter(Boolean)
            .join(' · ') || undefined,
          channel: payload.channel,
          target: payload.target,
          messageSent: payload.messageText.trim() || undefined,
          actor,
        },
      ],
    };
  });

  // Update indefinite nextChargeDate if nextFollowUpDate provided on indefinite claim
  let nextIndefinite = wf.indefiniteDeadline;
  if (wf.indefiniteDeadline.enabled && isValidYmd(payload.nextFollowUpDate)) {
    nextIndefinite = {
      ...wf.indefiniteDeadline,
      nextChargeDate: payload.nextFollowUpDate.slice(0, 10),
    };
  }

  // If recording a charge on an overdue Auto parts step with no chase task yet, optionally create/update next chase
  if (
    targetStep?.isPartsTracking &&
    targetStep.dueDate &&
    diffDaysYmd(getTodayYmd(), targetStep.dueDate) < 0 &&
    !nextSteps.some((s) => s.triggerType === 'recurring_parts_chase' && !s.completedAt && !s.canceledAt)
  ) {
    const interval = Math.max(1, config.autoPartsChaseIntervalDays);
    const nextDue = isValidYmd(payload.nextFollowUpDate)
      ? payload.nextFollowUpDate.slice(0, 10)
      : addDaysYmd(getTodayYmd(), interval);
    const existingCycles = nextSteps
      .filter((s) => s.triggerType === 'recurring_parts_chase')
      .map((s) => s.cycleIndex ?? 1);
    const nextCycle = existingCycles.length > 0 ? Math.max(...existingCycles) + 1 : 1;
    nextSteps = [
      ...nextSteps,
      {
        id: `wf-auto_parts_chase_${nextCycle}-${Date.now()}`,
        stepKey: `auto_parts_chase_${nextCycle}`,
        title: `Cobrança automática de peças em atraso #${nextCycle}`,
        description: `Repetir cobrança a cada ${interval} dia(s) até confirmação de entrega.`,
        triggerType: 'recurring_parts_chase',
        offsetDays: interval,
        startDate: getTodayYmd(),
        dueDate: nextDue,
        status: 'Aguardando peças',
        baseActiveStatus: 'Aguardando peças',
        responsible: targetStep.responsible || wf.defaultResponsible,
        notes: '',
        completedAt: null,
        canceledAt: null,
        nextStepLabel: `Repetir a cada ${interval} dias até retorno`,
        cycleIndex: nextCycle,
        actionHistory: [
          {
            id: `sa-${Date.now()}-pchase-chg`,
            timestamp: nowIso,
            kind: 'created',
            summary: `Próxima cobrança de peças agendada para ${formatYmdBR(nextDue)}`,
            actor: 'Automação Flow',
          },
        ],
      },
    ];
  }

  return {
    ...claim,
    workflow: {
      ...wf,
      indefiniteDeadline: nextIndefinite,
      lastChargeAt: nowIso,
      lastActivityAt: nowIso,
      awaitingReturnSince: nowIso,
      awaitingReturnFrom: payload.target,
      steps: nextSteps,
    },
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: `Cobrança registrada (${targetLabel} · ${channelLabel})${targetStep ? ` — ${targetStep.title}` : ''}`,
        detail: payload.note?.trim() || payload.messageText.trim().slice(0, 180) || undefined,
        actor,
      },
    ],
  };
}

export function markWorkflowReturnReceived(
  claim: ClaimRecord,
  note: string,
  actor = 'Operador Corretora'
): ClaimRecord {
  const wf = claim.workflow;
  if (!wf) return claim;
  const nowIso = new Date().toISOString();
  return {
    ...claim,
    workflow: {
      ...wf,
      awaitingReturnSince: null,
      awaitingReturnFrom: null,
      lastActivityAt: nowIso,
    },
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: 'Retorno de cobrança registrado',
        detail: note.trim() || 'Retorno recebido e acompanhamento atualizado.',
        actor,
      },
    ],
  };
}

export function configureIndefiniteDeadline(
  claim: ClaimRecord,
  payload: {
    enabled: boolean;
    nextChargeDate: string | null;
    intervalDays: number;
    notes: string;
  },
  config: WorkflowAutomationConfig
): ClaimRecord {
  const nowIso = new Date().toISOString();
  const todayYmd = getTodayYmd();
  const interval = Math.max(1, Number(payload.intervalDays) || config.defaultIndefiniteIntervalDays);
  const nextDate = payload.enabled
    ? isValidYmd(payload.nextChargeDate)
      ? payload.nextChargeDate.slice(0, 10)
      : addDaysYmd(todayYmd, interval)
    : null;

  const baseWf: ClaimWorkflowState = claim.workflow ?? {
    activated: true,
    insurerNotifiedAt: todayYmd,
    templateKey: resolveTemplateKeyForPolicyType(claim.policyType),
    defaultResponsible: config.defaultResponsible,
    indefiniteDeadline: {
      enabled: false,
      nextChargeDate: null,
      intervalDays: interval,
      notes: '',
    },
    steps: [],
    lastChargeAt: null,
    lastActivityAt: nowIso,
  };

  let nextSteps = [...baseWf.steps];
  if (payload.enabled) {
    const openIndef = nextSteps.find(
      (s) => s.triggerType === 'indefinite_charge' && !s.completedAt && !s.canceledAt
    );
    if (openIndef) {
      nextSteps = nextSteps.map((s) =>
        s.id === openIndef.id
          ? {
              ...s,
              dueDate: nextDate,
              offsetDays: interval,
              notes: payload.notes.trim() || s.notes,
              nextStepLabel: `Nova cobrança a cada ${interval} dias`,
            }
          : s
      );
    } else {
      const existingCycles = nextSteps
        .filter((s) => s.triggerType === 'indefinite_charge')
        .map((s) => s.cycleIndex ?? 1);
      const nextCycle = existingCycles.length > 0 ? Math.max(...existingCycles) + 1 : 1;
      nextSteps.push({
        id: `wf-indef-${nextCycle}-${Date.now()}`,
        stepKey: `indefinite_charge_${nextCycle}`,
        title: `Acompanhamento recorrente #${nextCycle} (Prazo Indeterminado)`,
        description:
          payload.notes.trim() ||
          'Sinistro de prazo indeterminado (grande dano / caso complexo). Não encerra por vencimento.',
        triggerType: 'indefinite_charge',
        offsetDays: interval,
        startDate: todayYmd,
        dueDate: nextDate,
        status: 'Acompanhamento especial',
        baseActiveStatus: 'Acompanhamento especial',
        responsible: baseWf.defaultResponsible,
        notes: payload.notes.trim(),
        completedAt: null,
        canceledAt: null,
        nextStepLabel: `Nova cobrança a cada ${interval} dias`,
        cycleIndex: nextCycle,
        actionHistory: [
          {
            id: `sa-${Date.now()}-indef`,
            timestamp: nowIso,
            kind: 'created',
            summary: `Prazo indeterminado configurado · próxima cobrança em ${formatYmdBR(nextDate)} (a cada ${interval}d)`,
            actor: 'Operador Corretora',
          },
        ],
      });
    }
  } else {
    // Disabling indefinite mode cancels only uncompleted indefinite_charge steps
    nextSteps = nextSteps.map((s) =>
      s.triggerType === 'indefinite_charge' && !s.completedAt && !s.canceledAt
        ? {
            ...s,
            status: 'Finalizado',
            canceledAt: nowIso,
            actionHistory: [
              ...s.actionHistory,
              {
                id: `sa-${Date.now()}-indef-off`,
                timestamp: nowIso,
                kind: 'auto_canceled',
                summary: 'Modo de prazo indeterminado desativado pelo operador.',
                actor: 'Operador Corretora',
              },
            ],
          }
        : s
    );
  }

  return {
    ...claim,
    workflow: {
      ...baseWf,
      activated: true,
      lastActivityAt: nowIso,
      indefiniteDeadline: {
        enabled: payload.enabled,
        nextChargeDate: nextDate,
        intervalDays: interval,
        notes: payload.notes.trim(),
        activatedAt: payload.enabled ? baseWf.indefiniteDeadline.activatedAt || nowIso : undefined,
      },
      steps: nextSteps,
    },
    history: [
      ...claim.history,
      {
        id: `h-${Date.now()}`,
        timestamp: nowIso,
        action: payload.enabled
          ? 'Sinistro configurado como Prazo Indeterminado'
          : 'Prazo Indeterminado desativado',
        detail: payload.enabled
          ? `Próxima cobrança: ${formatYmdBR(nextDate)} · Recorrência: a cada ${interval} dia(s)`
          : undefined,
        actor: 'Operador Corretora',
      },
    ],
  };
}

/**
 * Cancels only uncompleted future workflow alerts when a claim is finalized.
 * NEVER deletes completed steps or charge history.
 */
export function cancelFutureAlertsOnFinalize(
  claim: ClaimRecord,
  reason = 'Sinistro finalizado'
): ClaimRecord {
  const wf = claim.workflow;
  if (!wf) return claim;

  const nowIso = new Date().toISOString();
  let canceledCount = 0;

  const updatedSteps = wf.steps.map((step) => {
    if (step.completedAt || step.canceledAt) return step;
    canceledCount += 1;
    return {
      ...step,
      status: 'Finalizado' as WorkflowStatus,
      canceledAt: nowIso,
      actionHistory: [
        ...step.actionHistory,
        {
          id: `sa-${Date.now()}-fin-${Math.random().toString(36).slice(2, 5)}`,
          timestamp: nowIso,
          kind: 'auto_canceled' as const,
          summary: `Alerta futuro cancelado automaticamente (${reason})`,
          actor: 'Automação Flow',
        },
      ],
    };
  });

  if (canceledCount === 0 && wf.finalizedAt) return claim;

  return {
    ...claim,
    workflow: {
      ...wf,
      finalizedAt: nowIso,
      awaitingReturnSince: null,
      awaitingReturnFrom: null,
      lastActivityAt: nowIso,
      steps: updatedSteps,
    },
    history:
      canceledCount > 0
        ? [
            ...claim.history,
            {
              id: `h-${Date.now()}-wf-fin`,
              timestamp: nowIso,
              action: `Fluxo finalizado · ${canceledCount} alerta(s) futuro(s) cancelado(s)`,
              detail: 'Todo o histórico de etapas concluídas e cobranças foi preservado.',
              actor: 'Automação Flow',
            },
          ]
        : claim.history,
  };
}

// ============================================================================
// Charge Message Builder (WhatsApp & E-mail)
// ============================================================================

export interface GeneratedChargeMessages {
  whatsappText: string;
  emailSubject: string;
  emailBody: string;
  whatsappUrl: string | null;
  mailtoUrl: string;
}

function interpolateChargeTemplate(
  template: string,
  claim: ClaimRecord,
  step?: WorkflowStep | null
): string {
  const map: Record<string, string> = {
    '{segurado}': claim.clientName || 'Segurado',
    '{seguradora}': claim.insurer || 'Seguradora',
    '{numero_sinistro}': claim.insurerClaimNumber || 'em emissão',
    '{protocolo}': claim.protocol || '',
    '{etapa}': step?.title || 'Acompanhamento do sinistro',
    '{vencimento}': formatYmdBR(step?.dueDate),
    '{placa}': claim.vehiclePlate || claim.policyNumber || '—',
    '{apolice}': claim.policyNumber || '—',
    '{data_aviso}': formatYmdBR(claim.workflow?.insurerNotifiedAt),
  };
  let out = template;
  for (const [token, val] of Object.entries(map)) {
    out = out.split(token).join(val);
  }
  return out;
}

export function buildChargeMessages(
  claim: ClaimRecord,
  step: WorkflowStep | null,
  target: ChargeTarget,
  config: WorkflowAutomationConfig
): GeneratedChargeMessages {
  const whatsappText = interpolateChargeTemplate(config.whatsappChargeTemplate, claim, step);
  const emailSubject = interpolateChargeTemplate(config.emailChargeSubjectTemplate, claim, step);
  const emailBody = interpolateChargeTemplate(config.emailChargeBodyTemplate, claim, step);

  const rawPhone =
    target === 'cliente'
      ? claim.whatsappPhone || claim.clientPhone || ''
      : target === 'oficina'
      ? claim.repairAssistPhone || ''
      : '';
  const digits = rawPhone.replace(/\D/g, '');
  const fullDigits =
    digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const whatsappUrl =
    fullDigits.length >= 12
      ? `https://wa.me/${fullDigits}?text=${encodeURIComponent(whatsappText)}`
      : null;

  const recipientEmail =
    target === 'seguradora'
      ? claim.emailRecipient || DEFAULT_CLAIM_OPENING_EMAIL
      : target === 'cliente'
      ? claim.clientEmail || ''
      : '';

  const mailtoUrl = `mailto:${encodeURIComponent(recipientEmail)}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(emailBody)}`;

  return {
    whatsappText,
    emailSubject,
    emailBody,
    whatsappUrl,
    mailtoUrl,
  };
}

// ============================================================================
// Agenda Snapshot Engine (7 Mandatory Views)
// ============================================================================

export interface AgendaTaskItem {
  id: string;
  claim: ClaimRecord;
  step: WorkflowStep;
  effectiveStatus: WorkflowStatus;
  dueDate: string;
  deltaDays: number; // <0 overdue, 0 today, >0 future
  isPartsOverdueNeedingChase: boolean;
}

export interface AgendaClaimAlertItem {
  claim: ClaimRecord;
  effectiveStatus: WorkflowStatus;
  daysMetric: number;
  detailText: string;
  lastActivityIso: string | null;
  nextChargeDate: string | null;
}

export interface AgendaSnapshot {
  today: AgendaTaskItem[];
  overdue: AgendaTaskItem[];
  next3Days: AgendaTaskItem[];
  next7Days: AgendaTaskItem[];
  stalledClaims: AgendaClaimAlertItem[];
  noReturnClaims: AgendaClaimAlertItem[];
  indefiniteClaims: AgendaClaimAlertItem[];
  urgentCount: number; // overdue + today
}

export function computeAgendaSnapshot(
  claims: ClaimRecord[],
  config: WorkflowAutomationConfig,
  todayYmd: string = getTodayYmd()
): AgendaSnapshot {
  const today: AgendaTaskItem[] = [];
  const overdue: AgendaTaskItem[] = [];
  const next3Days: AgendaTaskItem[] = [];
  const next7Days: AgendaTaskItem[] = [];
  const stalledClaims: AgendaClaimAlertItem[] = [];
  const noReturnClaims: AgendaClaimAlertItem[] = [];
  const indefiniteClaims: AgendaClaimAlertItem[] = [];

  for (const claim of claims) {
    if (isClaimFinalized(claim)) continue;
    const wf = claim.workflow;
    if (!wf || !wf.activated) continue;

    // 1. Active steps with due dates
    for (const step of wf.steps) {
      if (step.completedAt || step.canceledAt) continue;
      if (!step.startDate || !step.dueDate) continue;

      const deltaDays = diffDaysYmd(todayYmd, step.dueDate);
      const effectiveStatus = resolveEffectiveStepStatus(step, config, todayYmd);
      const isPartsOverdueNeedingChase = Boolean(
        step.isPartsTracking &&
          deltaDays < 0 &&
          !wf.steps.some(
            (s) => s.triggerType === 'recurring_parts_chase' && !s.completedAt && !s.canceledAt
          )
      );

      const item: AgendaTaskItem = {
        id: `${claim.id}:${step.id}`,
        claim,
        step,
        effectiveStatus,
        dueDate: step.dueDate,
        deltaDays,
        isPartsOverdueNeedingChase,
      };

      if (deltaDays < 0) {
        overdue.push(item);
      } else if (deltaDays === 0) {
        today.push(item);
      } else {
        if (deltaDays <= 3) next3Days.push(item);
        if (deltaDays <= 7) next7Days.push(item);
      }
    }

    const summaryStatus = resolveClaimWorkflowSummaryStatus(claim, config, todayYmd);

    // 2. Sinistros parados (no activity for >= stalledDaysThreshold)
    const lastHistIso = claim.history[claim.history.length - 1]?.timestamp ?? claim.createdAt;
    const lastActIso = wf.lastActivityAt || lastHistIso;
    const lastActYmd = lastActIso ? lastActIso.slice(0, 10) : todayYmd;
    const stalledDays = Math.max(0, diffDaysYmd(lastActYmd, todayYmd));
    if (stalledDays >= Math.max(1, config.stalledDaysThreshold)) {
      stalledClaims.push({
        claim,
        effectiveStatus: summaryStatus,
        daysMetric: stalledDays,
        detailText: `Sem movimentação há ${stalledDays} dia(s)`,
        lastActivityIso: lastActIso,
        nextChargeDate: wf.indefiniteDeadline.nextChargeDate,
      });
    }

    // 3. Sinistros sem retorno (charge recorded, awaiting return >= noReturnDaysThreshold)
    if (wf.awaitingReturnSince) {
      const chargeYmd = wf.awaitingReturnSince.slice(0, 10);
      const waitingDays = Math.max(0, diffDaysYmd(chargeYmd, todayYmd));
      if (waitingDays >= Math.max(0, config.noReturnDaysThreshold)) {
        const fromLabel =
          wf.awaitingReturnFrom === 'cliente'
            ? 'cliente'
            : wf.awaitingReturnFrom === 'oficina'
            ? 'oficina'
            : 'seguradora';
        noReturnClaims.push({
          claim,
          effectiveStatus: summaryStatus,
          daysMetric: waitingDays,
          detailText:
            waitingDays === 0
              ? `Cobrado hoje (${fromLabel}) — aguardando retorno`
              : `Sem retorno da ${fromLabel} há ${waitingDays} dia(s)`,
          lastActivityIso: wf.awaitingReturnSince,
          nextChargeDate: wf.indefiniteDeadline.nextChargeDate,
        });
      }
    }

    // 4. Sinistros com prazo indeterminado
    if (wf.indefiniteDeadline.enabled) {
      const nextDate = wf.indefiniteDeadline.nextChargeDate;
      const delta = nextDate ? diffDaysYmd(todayYmd, nextDate) : 0;
      indefiniteClaims.push({
        claim,
        effectiveStatus: summaryStatus,
        daysMetric: delta,
        detailText: nextDate
          ? `Próx. cobrança ${formatYmdBR(nextDate)} · recorrente a cada ${wf.indefiniteDeadline.intervalDays}d`
          : `Recorrência a cada ${wf.indefiniteDeadline.intervalDays}d · sem prazo final`,
        lastActivityIso: lastActIso,
        nextChargeDate: nextDate,
      });
    }
  }

  overdue.sort((a, b) => a.deltaDays - b.deltaDays);
  today.sort((a, b) => a.claim.clientName.localeCompare(b.claim.clientName));
  next3Days.sort((a, b) => a.deltaDays - b.deltaDays);
  next7Days.sort((a, b) => a.deltaDays - b.deltaDays);
  stalledClaims.sort((a, b) => b.daysMetric - a.daysMetric);
  noReturnClaims.sort((a, b) => b.daysMetric - a.daysMetric);
  indefiniteClaims.sort((a, b) => (a.nextChargeDate ?? '9999').localeCompare(b.nextChargeDate ?? '9999'));

  return {
    today,
    overdue,
    next3Days,
    next7Days,
    stalledClaims,
    noReturnClaims,
    indefiniteClaims,
    urgentCount: overdue.length + today.length,
  };
}
