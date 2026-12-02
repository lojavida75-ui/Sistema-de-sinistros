import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Mail, RotateCcw, Save } from 'lucide-react';
import type { EmlBodyFormat, EmlPatternConfig } from '../types/claims';
import {
  DEFAULT_EML_PATTERN_CONFIG,
  EML_TEMPLATE_VARIABLES,
  buildOpeningEmailFromConfig,
  formatEmlFileName,
  interpolateEmlTemplate,
} from '../utils/emlTemplates';
import { downloadOutlook2019EmlDraft } from '../services/emailHelpers';

interface EmlSettingsPanelProps {
  config: EmlPatternConfig;
  onSave: (next: EmlPatternConfig) => void;
  onNotify: (msg: string) => void;
}

type EmlTemplateTab =
  | 'opening'
  | 'sla_followup'
  | 'complementary_docs'
  | 'client_pending_docs'
  | 'custom';

type ActiveFieldRef =
  | 'openingSubjectTemplate'
  | 'openingBodyTemplate'
  | 'slaFollowupSubjectTemplate'
  | 'slaFollowupBodyTemplate'
  | 'complementaryDocsSubjectTemplate'
  | 'complementaryDocsBodyTemplate'
  | 'clientPendingDocsSubjectTemplate'
  | 'clientPendingDocsBodyTemplate'
  | 'customSubjectTemplate'
  | 'customBodyTemplate'
  | 'fileNamePattern'
  | 'signature';

const SAMPLE_VARS_OPENING = {
  protocol: 'SIN-2026-0042',
  insurerClaimNumber: '5531-2026-009841',
  insurer: 'Porto Seguro',
  clientName: 'Mariana Azevedo Costa',
  clientDocumentId: '123.456.789-00',
  clientPhone: '(46) 99912-3456',
  whatsappAlias: 'Mariana Azevedo Costa',
  whatsappPhone: '(46) 99912-3456',
  whatsappRelation: 'Próprio segurado',
  clientEmail: 'mariana@exemplo.com.br',
  policyNumber: '0531-2026-88412',
  vigenciaStart: '2026-01-15',
  vigenciaEnd: '2027-01-15',
  policyType: 'Residencial' as const,
  coverage: 'Vendaval',
  officialCoverage: 'Vendaval, Furacão, Ciclone, Tornado e Granizo',
  vehiclePlate: 'ABC-1D23',
  riskAddressText: 'Rua Palmas, 100 - Centro - Francisco Beltrão/PR',
  occurrenceDate: '2026-11-15',
  estimatedLoss: 'R$ 8.500,00',
  occurrenceDescription: 'Destelhamento parcial na cobertura residencial após ventos fortes.',
  formName: 'Aviso de Sinistro Residencial — Porto Seguro',
  driveFolderPreview: 'Sinistros/Mariana_Azevedo_Costa/2026-11-15_Residencial_Vendaval',
  checklist: [
    { id: 'c1', label: 'Documento de identificação (RG/CNH)', required: true, received: true },
    { id: 'c2', label: 'Fotos dos danos', required: true, received: true },
    { id: 'c3', label: 'Orçamentos de reparo', required: true, received: false },
  ],
  slaDays: 5,
  stage: 'Comunicado a cia',
};

export function EmlSettingsPanel({ config, onSave, onNotify }: EmlSettingsPanelProps) {
  const [draft, setDraft] = useState<EmlPatternConfig>(config);
  const [activeTab, setActiveTab] = useState<EmlTemplateTab>('opening');
  const [lastFocusedField, setLastFocusedField] = useState<ActiveFieldRef>('openingBodyTemplate');
  const cursorPosRef = useRef<{ start: number; end: number } | null>(null);

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const activeFields = useMemo(() => {
    if (activeTab === 'opening') {
      return {
        label: 'Abertura de Sinistro (Modal Abrir Sinistro e Aviso)',
        subjectKey: 'openingSubjectTemplate' as const,
        bodyKey: 'openingBodyTemplate' as const,
      };
    }
    if (activeTab === 'sla_followup') {
      return {
        label: 'Cobrança de Retorno / Posição (Aba E-mails)',
        subjectKey: 'slaFollowupSubjectTemplate' as const,
        bodyKey: 'slaFollowupBodyTemplate' as const,
      };
    }
    if (activeTab === 'complementary_docs') {
      return {
        label: 'Envio de Documentos Complementares (Aba E-mails)',
        subjectKey: 'complementaryDocsSubjectTemplate' as const,
        bodyKey: 'complementaryDocsBodyTemplate' as const,
      };
    }
    if (activeTab === 'client_pending_docs') {
      return {
        label: 'Pendência de Documentos ao Segurado (Aba E-mails)',
        subjectKey: 'clientPendingDocsSubjectTemplate' as const,
        bodyKey: 'clientPendingDocsBodyTemplate' as const,
      };
    }
    return {
      label: 'E-mail Livre (Aba E-mails)',
      subjectKey: 'customSubjectTemplate' as const,
      bodyKey: 'customBodyTemplate' as const,
    };
  }, [activeTab]);

  const previewData = useMemo(() => {
    const openingPreview = buildOpeningEmailFromConfig(SAMPLE_VARS_OPENING, draft);
    if (activeTab === 'opening') {
      return openingPreview;
    }
    const sampleVars: Record<string, string> = {
      '{protocolo}': SAMPLE_VARS_OPENING.protocol,
      '{numero_sinistro}': SAMPLE_VARS_OPENING.insurerClaimNumber,
      '{segurado}': SAMPLE_VARS_OPENING.clientName,
      '{cpf_cnpj}': SAMPLE_VARS_OPENING.clientDocumentId,
      '{telefone}': SAMPLE_VARS_OPENING.clientPhone,
      '{email_cliente}': SAMPLE_VARS_OPENING.clientEmail,
      '{seguradora}': SAMPLE_VARS_OPENING.insurer,
      '{apolice}': SAMPLE_VARS_OPENING.policyNumber,
      '{vigencia}': '15/01/2026 a 15/01/2027',
      '{ramo}': SAMPLE_VARS_OPENING.policyType,
      '{cobertura}': SAMPLE_VARS_OPENING.coverage,
      '{cobertura_apolice}': SAMPLE_VARS_OPENING.coverage,
      '{placa}': SAMPLE_VARS_OPENING.vehiclePlate,
      '{local_risco}': SAMPLE_VARS_OPENING.riskAddressText,
      '{placa_ou_risco}': `Placa do Veículo: ${SAMPLE_VARS_OPENING.vehiclePlate}`,
      '{data_ocorrencia}': '15/11/2026',
      '{estimativa_prejuizo}': SAMPLE_VARS_OPENING.estimatedLoss,
      '{descricao_fato}': SAMPLE_VARS_OPENING.occurrenceDescription,
      '{formulario}': SAMPLE_VARS_OPENING.formName,
      '{pasta_drive}': SAMPLE_VARS_OPENING.driveFolderPreview,
      '{checklist}': '1. [OK] CRLV do veículo\n2. [OK] CNH do condutor\n3. [Pendente] Boletim de Ocorrência',
      '{documentos_recebidos}': 'CRLV do veículo, CNH do condutor',
      '{documentos_pendentes}': '- Boletim de Ocorrência',
      '{sla_dias}': '5',
      '{etapa}': SAMPLE_VARS_OPENING.stage,
      '{assinatura}': draft.signature || '',
    };
    return {
      subject: interpolateEmlTemplate(draft[activeFields.subjectKey], sampleVars),
      body: interpolateEmlTemplate(draft[activeFields.bodyKey], sampleVars),
      fileName: formatEmlFileName(
        draft.fileNamePattern,
        sampleVars,
        `Sinistro_${SAMPLE_VARS_OPENING.protocol}_Outlook2019.eml`
      ),
    };
  }, [activeFields, activeTab, draft]);

  const handleInsertVariable = (token: string) => {
    const targetField = lastFocusedField;
    const currentValue = String(draft[targetField] ?? '');
    const pos = cursorPosRef.current;
    let nextValue = '';
    if (pos && pos.start >= 0 && pos.end <= currentValue.length) {
      nextValue = currentValue.slice(0, pos.start) + token + currentValue.slice(pos.end);
      cursorPosRef.current = {
        start: pos.start + token.length,
        end: pos.start + token.length,
      };
    } else {
      nextValue = currentValue + (currentValue && !currentValue.endsWith(' ') && !currentValue.endsWith('\n') ? ' ' : '') + token;
    }
    setDraft((prev) => ({ ...prev, [targetField]: nextValue }));
  };

  const handleTrackFocus = (
    field: ActiveFieldRef,
    el: HTMLInputElement | HTMLTextAreaElement
  ) => {
    setLastFocusedField(field);
    cursorPosRef.current = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  };

  const handleSave = () => {
    onSave(draft);
    onNotify('Padrão dos e-mails .eml salvo com sucesso.');
  };

  const handleRestoreDefaults = () => {
    setDraft(DEFAULT_EML_PATTERN_CONFIG);
    onSave(DEFAULT_EML_PATTERN_CONFIG);
    onNotify('Padrão original dos e-mails .eml restaurado.');
  };

  const handleDownloadSampleEml = () => {
    downloadOutlook2019EmlDraft({
      to:
        activeTab === 'client_pending_docs'
          ? SAMPLE_VARS_OPENING.clientEmail
          : 'sinistros@seguradora.com.br',
      subject: previewData.subject,
      bodyText: previewData.body,
      fileName: previewData.fileName,
      emlConfig: draft,
    });
    onNotify(`Arquivo "${previewData.fileName}" gerado com o padrão atual para teste no Outlook 2019.`);
  };

  return (
    <div className="space-y-6">
      {/* Header & Global EML Options */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-blue-700 shrink-0" />
              <h2 className="font-display font-bold text-base text-slate-900">
                Padrão dos E-mails (.eml) para Outlook 2019
              </h2>
            </div>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
              Personalize aqui os cabeçalhos, formato do arquivo <code className="font-mono">.eml</code>,
              assinatura e textos padrão usados na abertura de sinistros, cobranças e aba de e-mails.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              onClick={handleDownloadSampleEml}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Testar .eml Agora</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Salvar Padrão .eml</span>
            </button>
          </div>
        </div>

        {/* Technical & Header Settings */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Formato do corpo no arquivo .eml
            </label>
            <select
              value={draft.bodyFormat}
              onChange={(e) =>
                setDraft((p) => ({ ...p, bodyFormat: e.target.value as EmlBodyFormat }))
              }
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
            >
              <option value="plain">Texto Puro (text/plain UTF-8)</option>
              <option value="html">HTML Formatado + Texto (Calibri 11pt no Outlook)</option>
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              No modo HTML, títulos dos itens aparecem em negrito com espaçamento limpo no Outlook 2019.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Padrão do nome do arquivo .eml
            </label>
            <input
              type="text"
              value={draft.fileNamePattern}
              onFocus={(e) => handleTrackFocus('fileNamePattern', e.currentTarget)}
              onClick={(e) => handleTrackFocus('fileNamePattern', e.currentTarget)}
              onKeyUp={(e) => handleTrackFocus('fileNamePattern', e.currentTarget)}
              onChange={(e) => setDraft((p) => ({ ...p, fileNamePattern: e.target.value }))}
              placeholder="Abertura_{protocolo}_Outlook2019.eml"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Ex.: <code className="font-mono">{'{protocolo}'}_{'{segurado}'}.eml</code>
            </p>
          </div>

          <div className="flex flex-col justify-center">
            <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer p-3 bg-slate-50 border border-slate-200 rounded-md">
              <input
                type="checkbox"
                checked={draft.markAsUnsentDraft}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, markAsUnsentDraft: e.target.checked }))
                }
                className="rounded border-slate-300 mt-0.5"
              />
              <span>
                <strong>Abrir em modo rascunho editável</strong> (<code className="font-mono">X-Unsent: 1</code>) — permite editar e clicar em Enviar no Outlook 2019.
              </span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nome do Remetente (From — opcional)
            </label>
            <input
              type="text"
              value={draft.fromName}
              onChange={(e) => setDraft((p) => ({ ...p, fromName: e.target.value }))}
              placeholder="Dilamar Corretora de Seguros"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              E-mail Remetente (From — opcional)
            </label>
            <input
              type="email"
              value={draft.fromEmail}
              onChange={(e) => setDraft((p) => ({ ...p, fromEmail: e.target.value }))}
              placeholder="Deixe vazio para usar a conta padrão do Outlook"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Cópia automática (Cc — opcional)
            </label>
            <input
              type="text"
              value={draft.defaultCc}
              onChange={(e) => setDraft((p) => ({ ...p, defaultCc: e.target.value }))}
              placeholder="Ex: sinistros@suacorretora.com.br"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Responder para (Reply-To — opcional)
            </label>
            <input
              type="email"
              value={draft.replyTo}
              onChange={(e) => setDraft((p) => ({ ...p, replyTo: e.target.value }))}
              placeholder="Ex: atendimento@suacorretora.com.br"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Assinatura padrão (inserida via variável <code className="font-mono">{'{assinatura}'}</code>)
            </label>
            <textarea
              rows={2}
              value={draft.signature}
              onFocus={(e) => handleTrackFocus('signature', e.currentTarget)}
              onClick={(e) => handleTrackFocus('signature', e.currentTarget)}
              onKeyUp={(e) => handleTrackFocus('signature', e.currentTarget)}
              onChange={(e) => setDraft((p) => ({ ...p, signature: e.target.value }))}
              placeholder={'Atenciosamente,\nDilamar Corretora de Seguros'}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
            />
          </div>
        </div>
      </div>

      {/* Template Editor + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Template Editor */}
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display font-bold text-sm text-slate-900">
              Modelos de Assunto e Corpo dos E-mails .eml
            </h3>
            <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-md">
              {(
                [
                  { id: 'opening', label: 'Abertura de Sinistro' },
                  { id: 'sla_followup', label: 'Cobrança Retorno' },
                  { id: 'complementary_docs', label: 'Docs Complementares' },
                  { id: 'client_pending_docs', label: 'Pendência Segurado' },
                  { id: 'custom', label: 'E-mail Livre' },
                ] as Array<{ id: EmlTemplateTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    const map: Record<EmlTemplateTab, ActiveFieldRef> = {
                      opening: 'openingBodyTemplate',
                      sla_followup: 'slaFollowupBodyTemplate',
                      complementary_docs: 'complementaryDocsBodyTemplate',
                      client_pending_docs: 'clientPendingDocsBodyTemplate',
                      custom: 'customBodyTemplate',
                    };
                    setLastFocusedField(map[tab.id]);
                    cursorPosRef.current = null;
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Editando: <strong className="text-slate-800">{activeFields.label}</strong>. Clique em uma
            variável abaixo para inserir no campo selecionado:
          </p>

          {/* Variable Insertion Palette */}
          <div className="flex flex-wrap gap-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-md">
            {EML_TEMPLATE_VARIABLES.map((v) => (
              <button
                key={v.token}
                type="button"
                onClick={() => handleInsertVariable(v.token)}
                title={`${v.label} (ex: ${v.example})`}
                className="px-2 py-0.5 text-[11px] font-mono text-slate-700 bg-white hover:bg-blue-50 hover:text-blue-800 hover:border-blue-300 border border-slate-200 rounded transition-colors"
              >
                {v.token}
              </button>
            ))}
            {activeTab === 'opening' && (
              <>
                <button
                  type="button"
                  onClick={() => handleInsertVariable('{linha_whatsapp}')}
                  title="Insere linha de contato WhatsApp apenas se diferente do telefone"
                  className="px-2 py-0.5 text-[11px] font-mono text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors"
                >
                  {'{linha_whatsapp}'}
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertVariable('{linha_estimativa}')}
                  title="Insere estimativa de prejuízo apenas quando preenchida"
                  className="px-2 py-0.5 text-[11px] font-mono text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors"
                >
                  {'{linha_estimativa}'}
                </button>
                <button
                  type="button"
                  onClick={() => handleInsertVariable('{linha_descricao}')}
                  title="Insere descrição do fato apenas quando preenchida"
                  className="px-2 py-0.5 text-[11px] font-mono text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded transition-colors"
                >
                  {'{linha_descricao}'}
                </button>
              </>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Assunto do E-mail
              </label>
              <input
                type="text"
                value={draft[activeFields.subjectKey]}
                onFocus={(e) => handleTrackFocus(activeFields.subjectKey, e.currentTarget)}
                onClick={(e) => handleTrackFocus(activeFields.subjectKey, e.currentTarget)}
                onKeyUp={(e) => handleTrackFocus(activeFields.subjectKey, e.currentTarget)}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, [activeFields.subjectKey]: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Corpo do E-mail
              </label>
              <textarea
                rows={15}
                value={draft[activeFields.bodyKey]}
                onFocus={(e) => handleTrackFocus(activeFields.bodyKey, e.currentTarget)}
                onClick={(e) => handleTrackFocus(activeFields.bodyKey, e.currentTarget)}
                onKeyUp={(e) => handleTrackFocus(activeFields.bodyKey, e.currentTarget)}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, [activeFields.bodyKey]: e.target.value }))
                }
                className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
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
              <span>Salvar Padrão .eml</span>
            </button>
          </div>
        </div>

        {/* Right: Live Preview */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-slate-600" />
              <h3 className="font-display font-bold text-sm text-slate-900">
                Pré-visualização do Arquivo .eml
              </h3>
            </div>
            <span className="text-[11px] font-mono text-slate-500 truncate max-w-[200px]">
              {previewData.fileName}
            </span>
          </div>

          <div className="border border-slate-200 rounded-md overflow-hidden bg-slate-50">
            <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 space-y-1 text-xs">
              {draft.fromEmail.trim() && (
                <div className="flex gap-2">
                  <span className="text-slate-500 w-16 shrink-0">De:</span>
                  <span className="font-mono text-slate-800 break-all">
                    {draft.fromName ? `${draft.fromName} <${draft.fromEmail}>` : draft.fromEmail}
                  </span>
                </div>
              )}
              <div className="flex gap-2">
                <span className="text-slate-500 w-16 shrink-0">Para:</span>
                <span className="font-mono text-slate-800">
                  {activeTab === 'client_pending_docs'
                    ? SAMPLE_VARS_OPENING.clientEmail
                    : 'sinistros@seguradora.com.br'}
                </span>
              </div>
              {draft.defaultCc.trim() && (
                <div className="flex gap-2">
                  <span className="text-slate-500 w-16 shrink-0">Cc:</span>
                  <span className="font-mono text-slate-800 break-all">{draft.defaultCc}</span>
                </div>
              )}
              {draft.replyTo.trim() && (
                <div className="flex gap-2">
                  <span className="text-slate-500 w-16 shrink-0">Resp.:</span>
                  <span className="font-mono text-slate-800 break-all">{draft.replyTo}</span>
                </div>
              )}
              <div className="flex gap-2 pt-1 border-t border-slate-100">
                <span className="text-slate-500 w-16 shrink-0">Assunto:</span>
                <span className="font-semibold text-slate-900">{previewData.subject}</span>
              </div>
            </div>

            <div className="p-3.5 bg-white max-h-[420px] overflow-y-auto">
              <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
                {previewData.body}
              </pre>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Formato:{' '}
              <strong className="text-slate-700">
                {draft.bodyFormat === 'html' ? 'HTML + Texto' : 'Texto Puro'}
              </strong>{' '}
              · {draft.markAsUnsentDraft ? 'Rascunho editável (X-Unsent: 1)' : 'Mensagem pronta'}
            </span>
            <button
              type="button"
              onClick={handleDownloadSampleEml}
              className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline"
            >
              <Download className="w-3 h-3" />
              <span>Baixar .eml de teste</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
