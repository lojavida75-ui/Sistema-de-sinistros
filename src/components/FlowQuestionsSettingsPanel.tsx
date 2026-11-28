import { useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import type { FlowQuestionsConfig } from '../types/claims';
import {
  DEFAULT_FLOW_QUESTIONS_CONFIG,
  evaluateFlowMissingQuestions,
} from '../utils/flowIntakeEngine';

interface FlowQuestionsSettingsPanelProps {
  config: FlowQuestionsConfig;
  onSaveConfig: (next: FlowQuestionsConfig) => void;
  onNotify: (msg: string) => void;
}

export function FlowQuestionsSettingsPanel({
  config,
  onSaveConfig,
  onNotify,
}: FlowQuestionsSettingsPanelProps) {
  const [draft, setDraft] = useState<FlowQuestionsConfig>(() => ({
    greeting: config.greeting,
    closing: config.closing,
    questions: config.questions.map((q) => ({ ...q })),
    customExtraQuestions: [...config.customExtraQuestions],
  }));
  const [newExtraQuestion, setNewExtraQuestion] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const previewResult = useMemo(
    () =>
      evaluateFlowMissingQuestions(
        {
          insurer: '',
          insuredName: 'Segurado Exemplo',
          insuredLinkStatus: 'confirmado',
          contactRelation: 'Próprio segurado',
          occurrenceDate: '',
          occurrenceType: 'Colisão / Batida',
          summary: '',
          policyType: 'Auto',
          autoInvolvement: 'segurado',
        },
        draft
      ),
    [draft]
  );

  const updateQuestion = (
    key: FlowQuestionsConfig['questions'][number]['key'],
    patch: Partial<FlowQuestionsConfig['questions'][number]>
  ) => {
    setDraft((prev) => ({
      ...prev,
      questions: prev.questions.map((q) => (q.key === key ? { ...q, ...patch } : q)),
    }));
  };

  const handleAddExtra = () => {
    const clean = newExtraQuestion.trim();
    if (!clean) return;
    setDraft((prev) => ({
      ...prev,
      customExtraQuestions: [...prev.customExtraQuestions, clean],
    }));
    setNewExtraQuestion('');
  };

  const handleRemoveExtra = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      customExtraQuestions: prev.customExtraQuestions.filter((_, i) => i !== index),
    }));
  };

  const handleSave = () => {
    onSaveConfig({
      greeting: draft.greeting.trim(),
      closing: draft.closing.trim(),
      questions: draft.questions.map((q) => ({
        ...q,
        promptText: q.promptText.trim() || q.label,
      })),
      customExtraQuestions: draft.customExtraQuestions.map((s) => s.trim()).filter(Boolean),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2400);
    onNotify('Perguntas padrão do Comunicado (Flow) salvas com sucesso.');
  };

  const handleRestoreDefaults = () => {
    const fresh: FlowQuestionsConfig = {
      greeting: DEFAULT_FLOW_QUESTIONS_CONFIG.greeting,
      closing: DEFAULT_FLOW_QUESTIONS_CONFIG.closing,
      questions: DEFAULT_FLOW_QUESTIONS_CONFIG.questions.map((q) => ({ ...q })),
      customExtraQuestions: [],
    };
    setDraft(fresh);
    onSaveConfig(fresh);
    onNotify('Perguntas do Flow restauradas para o padrão original.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Editor column */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900">
              Perguntas Automáticas do Comunicado (Flow)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize a mensagem gerada quando faltarem dados básicos no WhatsApp. O sistema
              inclui automaticamente apenas os itens ainda não informados pelo cliente.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar padrão</span>
          </button>
        </div>

        {/* Saudação & Encerramento */}
        <div className="p-5 space-y-4">
          <div>
            <label
              htmlFor="flow-q-greeting"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Saudação inicial da mensagem
            </label>
            <textarea
              id="flow-q-greeting"
              rows={2}
              value={draft.greeting}
              onChange={(e) => setDraft((prev) => ({ ...prev, greeting: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="flow-q-closing"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Texto de encerramento
            </label>
            <textarea
              id="flow-q-closing"
              rows={2}
              value={draft.closing}
              onChange={(e) => setDraft((prev) => ({ ...prev, closing: e.target.value }))}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
          </div>
        </div>

        {/* Standard Questions */}
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Perguntas dos dados básicos
            </h3>
            <span className="text-xs text-slate-500">
              Marque quais perguntas entram no texto automático
            </span>
          </div>

          <div className="space-y-3">
            {draft.questions.map((q) => (
              <div
                key={q.key}
                className="p-3.5 rounded-md border border-slate-200 bg-slate-50/70 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={q.enabled}
                      onChange={(e) => updateQuestion(q.key, { enabled: e.target.checked })}
                      className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>{q.label}</span>
                  </label>
                  <span className="text-xs text-slate-500">
                    {q.requiredForPreliminary ? 'Essencial' : 'Opcional'}
                  </span>
                </div>

                <input
                  type="text"
                  value={q.promptText}
                  disabled={!q.enabled}
                  onChange={(e) => updateQuestion(q.key, { promptText: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-900 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Extra Custom Questions */}
        <div className="p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Perguntas extras personalizadas (opcional)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sempre incluídas no final quando houver alguma pendência na triagem.
            </p>
          </div>

          {draft.customExtraQuestions.length > 0 && (
            <ul className="space-y-2">
              {draft.customExtraQuestions.map((text, idx) => (
                <li
                  key={`${idx}-${text.slice(0, 12)}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm text-slate-800"
                >
                  <span className="flex-1">{text}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveExtra(idx)}
                    className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                    aria-label="Remover pergunta extra"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newExtraQuestion}
              onChange={(e) => setNewExtraQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddExtra();
                }
              }}
              placeholder="Ex.: O local/veículo já está seguro ou precisa de guincho?"
              className="flex-1 px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
            />
            <button
              type="button"
              onClick={handleAddExtra}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adicionar</span>
            </button>
          </div>
        </div>

        {/* Save Bar */}
        <div className="px-5 py-4 bg-slate-50 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">
            Salvo localmente e incluído automaticamente no Backup JSON.
          </span>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{savedNotice ? 'Salvo' : 'Salvar Perguntas Padrão'}</span>
          </button>
        </div>
      </div>

      {/* Live Preview Column */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="px-5 py-4">
          <h3 className="text-sm font-display font-semibold text-slate-900">
            Prévia da Mensagem Automática
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Exemplo simulando um cliente que já informou o tipo ("Colisão"), mas ainda faltam
            Seguradora, Data e Resumo.
          </p>
        </div>

        <div className="p-5">
          <pre className="whitespace-pre-wrap font-sans text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-md p-4 leading-relaxed">
            {previewResult.whatsappMessage}
          </pre>
          <p className="text-xs text-slate-500 mt-3">
            No atendimento real, o Flow remove automaticamente cada pergunta cuja informação já foi
            identificada na conversa do WhatsApp.
          </p>
        </div>
      </div>
    </div>
  );
}
