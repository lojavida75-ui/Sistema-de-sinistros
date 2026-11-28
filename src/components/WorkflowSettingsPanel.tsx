import { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  WORKFLOW_STATUSES,
  type WorkflowAutomationConfig,
  type WorkflowStatus,
  type WorkflowStepTemplateDef,
  type WorkflowTemplateKey,
} from '../types/claims';
import { DEFAULT_WORKFLOW_CONFIG } from '../utils/workflowEngine';

interface WorkflowSettingsPanelProps {
  config: WorkflowAutomationConfig;
  onSave: (next: WorkflowAutomationConfig) => void;
  onNotify: (msg: string) => void;
}

export function WorkflowSettingsPanel({
  config,
  onSave,
  onNotify,
}: WorkflowSettingsPanelProps) {
  const [draft, setDraft] = useState<WorkflowAutomationConfig>(config);
  const [activeTemplate, setActiveTemplate] = useState<WorkflowTemplateKey>('residencial');

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const currentTpl = draft.templates[activeTemplate];

  const updateTemplate = (
    key: WorkflowTemplateKey,
    updater: (tpl: WorkflowAutomationConfig['templates'][WorkflowTemplateKey]) => WorkflowAutomationConfig['templates'][WorkflowTemplateKey]
  ) => {
    setDraft((prev) => ({
      ...prev,
      templates: {
        ...prev.templates,
        [key]: updater(prev.templates[key]),
      },
    }));
  };

  const handleUpdateStep = (
    stepIndex: number,
    patch: Partial<WorkflowStepTemplateDef>
  ) => {
    updateTemplate(activeTemplate, (tpl) => ({
      ...tpl,
      steps: tpl.steps.map((s, i) => (i === stepIndex ? { ...s, ...patch } : s)),
    }));
  };

  const handleAddStep = () => {
    const uniqueKey = `${activeTemplate}_custom_${Date.now().toString(36)}`;
    const prevStep = currentTpl.steps[currentTpl.steps.length - 1];
    const newStep: WorkflowStepTemplateDef = {
      stepKey: uniqueKey,
      title: 'Nova etapa personalizada',
      description: '',
      triggerType: prevStep ? 'after_step' : 'on_notice',
      dependsOnStepKey: prevStep?.stepKey,
      offsetDays: 5,
      baseActiveStatus: 'Em andamento',
      nextStepLabel: '',
      enabled: true,
    };
    updateTemplate(activeTemplate, (tpl) => ({
      ...tpl,
      steps: [...tpl.steps, newStep],
    }));
  };

  const handleDeleteStep = (stepIndex: number) => {
    updateTemplate(activeTemplate, (tpl) => ({
      ...tpl,
      steps: tpl.steps.filter((_, i) => i !== stepIndex),
    }));
  };

  const handleSave = () => {
    onSave(draft);
    onNotify('Configurações de Fluxos, Prazos e Mensagens de Cobrança salvas.');
  };

  const handleRestoreDefaults = () => {
    setDraft(DEFAULT_WORKFLOW_CONFIG);
    onSave(DEFAULT_WORKFLOW_CONFIG);
    onNotify('Fluxos padrão (Residencial, Automóvel e Genérico) restaurados.');
  };

  return (
    <div className="space-y-6">
      {/* Global SLA & Alert Thresholds */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base text-slate-900">
              Regras Globais de Prazos, Recorrências e Alertas da Agenda
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Todos os prazos abaixo são configuráveis. Alterações se aplicam imediatamente aos
              cálculos da Agenda e a novos avisos à seguradora.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Padrão</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Salvar Configurações</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Antecedência para status &ldquo;A vencer&rdquo; (dias)
            </label>
            <input
              type="number"
              min={0}
              max={15}
              value={draft.warningDaysBeforeDue}
              onChange={(e) =>
                setDraft((p) => ({ ...p, warningDaysBeforeDue: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Limite para &ldquo;Sinistros parados&rdquo; (dias sem ação)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={draft.stalledDaysThreshold}
              onChange={(e) =>
                setDraft((p) => ({ ...p, stalledDaysThreshold: Math.max(1, Number(e.target.value) || 1) }))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Limite para &ldquo;Sinistros sem retorno&rdquo; (dias após cobrança)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              value={draft.noReturnDaysThreshold}
              onChange={(e) =>
                setDraft((p) => ({ ...p, noReturnDaysThreshold: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Auto: repetir cobrança de peças em atraso (a cada N dias)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={draft.autoPartsChaseIntervalDays}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  autoPartsChaseIntervalDays: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Prazo Indeterminado: recorrência padrão (dias)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={draft.defaultIndefiniteIntervalDays}
              onChange={(e) =>
                setDraft((p) => ({
                  ...p,
                  defaultIndefiniteIntervalDays: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Responsável padrão nas novas etapas
            </label>
            <input
              type="text"
              value={draft.defaultResponsible}
              onChange={(e) => setDraft((p) => ({ ...p, defaultResponsible: e.target.value }))}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
            />
          </div>
        </div>
      </div>

      {/* Flow Templates Editor (Residencial, Automóvel, Genérico) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-bold text-sm text-slate-900">
              Editor de Fluxos por Ramo (Residencial, Automóvel e Genérico)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize nomes das etapas, prazos em dias, gatilhos de dependência e recorrência.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(
              [
                { key: 'residencial', label: 'Residencial' },
                { key: 'auto', label: 'Automóvel' },
                { key: 'generico', label: 'Genérico (Outros Ramos)' },
              ] as Array<{ key: WorkflowTemplateKey; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTemplate(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  activeTemplate === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Template Recurrence Settings */}
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={currentTpl.recurringAfterLastStep}
              onChange={(e) =>
                updateTemplate(activeTemplate, (tpl) => ({
                  ...tpl,
                  recurringAfterLastStep: e.target.checked,
                }))
              }
              className="rounded border-slate-300 text-blue-700"
            />
            <span>
              Após concluir a última etapa fixa, repetir acompanhamento automaticamente enquanto o
              sinistro não for finalizado
            </span>
          </label>
          {currentTpl.recurringAfterLastStep && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600">Repetir a cada</span>
              <input
                type="number"
                min={1}
                max={90}
                value={currentTpl.recurringIntervalDays}
                onChange={(e) =>
                  updateTemplate(activeTemplate, (tpl) => ({
                    ...tpl,
                    recurringIntervalDays: Math.max(1, Number(e.target.value) || 10),
                  }))
                }
                className="w-16 px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
              />
              <span className="text-xs text-slate-600">dias</span>
            </div>
          )}
        </div>

        {/* Steps List */}
        <div className="space-y-3">
          {currentTpl.steps.map((step, idx) => (
            <div
              key={step.stepKey}
              className="border border-slate-200 rounded-md p-3.5 space-y-3 bg-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <input
                    type="checkbox"
                    checked={step.enabled}
                    onChange={(e) => handleUpdateStep(idx, { enabled: e.target.checked })}
                    className="rounded border-slate-300 text-blue-700"
                    title="Ativar ou desativar esta etapa"
                  />
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) => handleUpdateStep(idx, { title: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded text-slate-900 focus:bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteStep(idx)}
                  className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                  title="Remover etapa"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Gatilho de início
                  </label>
                  <select
                    value={step.triggerType}
                    onChange={(e) =>
                      handleUpdateStep(idx, {
                        triggerType: e.target.value as 'on_notice' | 'after_step',
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  >
                    <option value="on_notice">A partir do Aviso à Seguradora</option>
                    <option value="after_step">Após conclusão de etapa anterior</option>
                  </select>
                </div>

                {step.triggerType === 'after_step' ? (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Depende da etapa
                    </label>
                    <select
                      value={step.dependsOnStepKey ?? ''}
                      onChange={(e) =>
                        handleUpdateStep(idx, { dependsOnStepKey: e.target.value || undefined })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="">Selecionar etapa...</option>
                      {currentTpl.steps
                        .filter((other) => other.stepKey !== step.stepKey)
                        .map((other) => (
                          <option key={other.stepKey} value={other.stepKey}>
                            {other.title}
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tipo especial
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 pt-1.5">
                      <input
                        type="checkbox"
                        checked={Boolean(step.isClaimNumberCheck)}
                        onChange={(e) =>
                          handleUpdateStep(idx, { isClaimNumberCheck: e.target.checked })
                        }
                        className="rounded border-slate-300 text-blue-700"
                      />
                      <span>Fecha ao informar nº sinistro</span>
                    </label>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Prazo (+ dias)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={step.offsetDays}
                    onChange={(e) =>
                      handleUpdateStep(idx, {
                        offsetDays: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Status automático padrão
                  </label>
                  <select
                    value={step.baseActiveStatus}
                    onChange={(e) =>
                      handleUpdateStep(idx, {
                        baseActiveStatus: e.target.value as WorkflowStatus,
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  >
                    {WORKFLOW_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={handleAddStep}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar Etapa ao Fluxo {currentTpl.label}</span>
          </button>
        </div>
      </div>

      {/* Charge Message Templates (WhatsApp & E-mail) */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div>
          <h3 className="font-display font-bold text-sm text-slate-900">
            Textos Padrão do Botão &ldquo;Registrar Cobrança&rdquo; (WhatsApp &amp; E-mail)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Variáveis disponíveis:{' '}
            <span className="font-mono text-slate-700">
              {'{segurado}'} · {'{seguradora}'} · {'{numero_sinistro}'} · {'{protocolo}'} ·{' '}
              {'{etapa}'} · {'{vencimento}'} · {'{placa}'}
            </span>
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Modelo de mensagem para WhatsApp
            </label>
            <textarea
              rows={3}
              value={draft.whatsappChargeTemplate}
              onChange={(e) => setDraft((p) => ({ ...p, whatsappChargeTemplate: e.target.value }))}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Assunto padrão para E-mail de cobrança
            </label>
            <input
              type="text"
              value={draft.emailChargeSubjectTemplate}
              onChange={(e) =>
                setDraft((p) => ({ ...p, emailChargeSubjectTemplate: e.target.value }))
              }
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Corpo padrão para E-mail de cobrança
            </label>
            <textarea
              rows={6}
              value={draft.emailChargeBodyTemplate}
              onChange={(e) => setDraft((p) => ({ ...p, emailChargeBodyTemplate: e.target.value }))}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white"
            />
          </div>
        </div>

        <div className="flex items-center justify-end pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar Fluxos &amp; Textos de Cobrança</span>
          </button>
        </div>
      </div>
    </div>
  );
}
