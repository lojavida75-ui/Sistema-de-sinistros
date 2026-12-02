import { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  FileUp,
  Plus,
  Trash2,
  MousePointerClick,
  Check,
  FileText,
  ChevronLeft,
  ChevronRight,
  Eye,
  Download,
} from 'lucide-react';
import {
  type ClaimRecord,
  type PdfFieldKey,
  type PdfFieldMapping,
  type PdfFormTemplate,
  type PolicyType,
  type PolicyTypeDefinition,
} from '../types/claims';
import { PDF_FIELD_KEY_LABELS } from '../data/pdfTemplates';
import { ALL_INSURER_NAMES } from '../data/insurers';
import {
  downloadPdfBytes,
  generateFilledPdf,
  loadTemplatePdfBytes,
} from '../utils/pdfFiller';
import { getAllPolicyTypeNames } from '../utils/storage';

const SAMPLE_PREVIEW_CLAIM: ClaimRecord = {
  id: 'preview-sample',
  protocol: 'SIN-2026-0001',
  clientId: 'preview-cli',
  clientName: 'ADELMO PIZZATTO',
  clientDocumentId: '012.345.678-90',
  clientPhone: '(46) 99123-4567',
  clientEmail: 'adelmo.pizzatto@cliente.com.br',
  insurer: 'Seguros Unimed',
  insurerClaimNumber: '2026.0048192-01',
  policyId: 'preview-pol',
  policyNumber: '03.0014.00055770',
  policyType: 'Residencial',
  policyVigenciaStart: '2026-01-10',
  policyVigenciaEnd: '2027-01-10',
  coverage: 'Danos Elétricos',
  occurrenceCause: 'Danos Elétricos',
  occurrenceDate: '2026-08-15',
  occurrenceDescription:
    'Durante forte tempestade com descargas atmosféricas na região de Pato Branco, houve oscilação severa na rede elétrica causando a queima imediata da geladeira Brastemp Frost Free 443L, televisão Samsung 55 polegadas e placa eletrônica do portão automatizado. Técnico local emitiu laudo confirmando dano por surto elétrico na rede.',
  estimatedLoss: 'R$ 6.850,00',
  clientAddress: {
    logradouro: 'RUA TOCANTINS',
    numero: '1540',
    complemento: 'APTO 302',
    bairro: 'CENTRO',
    cidade: 'PATO BRANCO',
    estado: 'PR',
    cep: '85501-010',
  },
  riskAddress: {
    logradouro: 'RUA TOCANTINS',
    numero: '1540',
    complemento: 'APTO 302',
    bairro: 'CENTRO',
    cidade: 'PATO BRANCO',
    estado: 'PR',
    cep: '85501-010',
  },
  repairAssistCompany: 'ELETRO SUL ASSISTENCIA TECNICA LTDA',
  repairAssistContact: 'CARLOS EDUARDO SILVA',
  repairAssistPhone: '(46) 3225-4410',
  bankAccount: {
    accountType: 'corrente',
    bankName: 'SICREDI',
    bankCode: '748',
    agency: '0736',
    agencyDigit: '0',
    accountNumber: '45892',
    accountDigit: '1',
    holderCpf: '012.345.678-90',
  },
  boletoStatus: 'Pago',
  stage: 'Cliente fez pedido',
  slaDays: 5,
  emailSentAt: null,
  formName: 'Prévia de Formulário',
  driveFolderPath: '',
  createdAt: '2026-08-18T12:00:00.000Z',
  checklist: [],
  history: [],
};

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

interface TemplateMapperViewProps {
  templates: PdfFormTemplate[];
  policyTypes?: PolicyTypeDefinition[];
  onSaveTemplates: (templates: PdfFormTemplate[]) => void;
}

export function TemplateMapperView({
  templates,
  policyTypes,
  onSaveTemplates,
}: TemplateMapperViewProps) {
  const policyTypeOptions = getAllPolicyTypeNames(policyTypes);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    templates[0]?.id ?? ''
  );
  const [pageIndex, setPageIndex] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [pdfPageSize, setPdfPageSize] = useState<{ width: number; height: number }>({
    width: 595,
    height: 842,
  });
  const [selectedFieldKey, setSelectedFieldKey] = useState<PdfFieldKey>('nome_segurado');
  const [multilineNext, setMultilineNext] = useState(false);
  const [previewFilledMode, setPreviewFilledMode] = useState(false);
  const [downloadingSample, setDownloadingSample] = useState(false);

  // Create new template state
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newInsurer, setNewInsurer] = useState('Porto Seguro');
  const [newType, setNewType] = useState<PolicyType>('Auto');
  const [newBase64, setNewBase64] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeTemplate = templates.find((t) => t.id === selectedTemplateId) ?? templates[0];

  useEffect(() => {
    setPageIndex(0);
  }, [selectedTemplateId]);

  useEffect(() => {
    let cancelled = false;
    async function renderPreview() {
      if (!activeTemplate || !canvasRef.current) return;
      try {
        const bytes = previewFilledMode
          ? await generateFilledPdf(activeTemplate, SAMPLE_PREVIEW_CLAIM)
          : await loadTemplatePdfBytes(activeTemplate);
        const doc = await pdfjsLib.getDocument({ data: bytes }).promise;
        if (cancelled) return;
        setTotalPages(doc.numPages);
        const safePage = Math.min(pageIndex + 1, doc.numPages);
        const page = await doc.getPage(safePage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setPdfPageSize({ width: baseViewport.width, height: baseViewport.height });

        const scale = 1.15;
        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      } catch (err) {
        console.error('Erro ao renderizar prévia PDF:', err);
      }
    }
    void renderPreview();
    return () => {
      cancelled = true;
    };
  }, [activeTemplate, pageIndex, previewFilledMode]);

  const handleDownloadSampleFilled = async () => {
    if (!activeTemplate) return;
    setDownloadingSample(true);
    try {
      const filledBytes = await generateFilledPdf(activeTemplate, SAMPLE_PREVIEW_CLAIM);
      const slug = activeTemplate.id.replace(/[^a-z0-9_-]/gi, '_');
      downloadPdfBytes(filledBytes, `teste_linhas_${slug}.pdf`);
    } catch (err) {
      console.error('Erro ao gerar PDF de teste:', err);
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (previewFilledMode || !activeTemplate || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    const pdfX = Math.round(relX * pdfPageSize.width);
    // PDF origin is bottom-left
    const pdfY = Math.round((1 - relY) * pdfPageSize.height);

    const newField: PdfFieldMapping = {
      id: `fld-${Date.now()}`,
      key: selectedFieldKey,
      label: PDF_FIELD_KEY_LABELS[selectedFieldKey],
      page: pageIndex,
      x: pdfX,
      y: pdfY,
      maxWidth: multilineNext ? 480 : 260,
      fontSize: 9.5,
      multiline: multilineNext,
    };

    const updated = templates.map((t) =>
      t.id === activeTemplate.id
        ? { ...t, fields: [...t.fields, newField] }
        : t
    );
    onSaveTemplates(updated);
  };

  const handleRemoveField = (fieldId: string) => {
    if (!activeTemplate) return;
    onSaveTemplates(
      templates.map((t) =>
        t.id === activeTemplate.id
          ? { ...t, fields: t.fields.filter((f) => f.id !== fieldId) }
          : t
      )
    );
  };

  const handleUploadNewPdf = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!newName.trim()) {
      setNewName(file.name.replace(/\.pdf$/i, ''));
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setNewBase64(dataUrl.split(',')[1] ?? '');
    };
    reader.readAsDataURL(file);
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newBase64) return;
    const created: PdfFormTemplate = {
      id: `tpl-${Date.now()}`,
      name: newName.trim(),
      insurer: newInsurer,
      policyTypes: [newType],
      customPdfBase64: newBase64,
      isBuiltIn: false,
      fields: [],
    };
    onSaveTemplates([...templates, created]);
    setSelectedTemplateId(created.id);
    setShowNewForm(false);
    setNewName('');
    setNewBase64('');
  };

  const pageFields = activeTemplate?.fields.filter((f) => f.page === pageIndex) ?? [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Template List & Field Controls */}
      <div className="lg:col-span-5 space-y-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Modelos de PDFs Oficiais
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Formulários reais preenchidos automaticamente ao abrir o sinistro.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewForm(!showNewForm)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo PDF</span>
            </button>
          </div>

          {showNewForm && (
            <form
              onSubmit={handleCreateTemplate}
              className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3"
            >
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do Formulário Oficial
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex: Aviso de Sinistro Porto Auto"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Seguradora
                  </label>
                  <select
                    value={newInsurer}
                    onChange={(e) => setNewInsurer(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  >
                    {ALL_INSURER_NAMES.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Ramo</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as PolicyType)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                  >
                    {policyTypeOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="block border border-dashed border-slate-300 bg-white rounded p-3 text-center cursor-pointer text-xs text-slate-700 hover:border-blue-600">
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleUploadNewPdf}
                  className="hidden"
                />
                <FileUp className="w-4 h-4 mx-auto mb-1 text-slate-500" />
                <span>{newBase64 ? 'PDF carregado (pronto)' : 'Selecionar PDF oficial em branco'}</span>
              </label>
              <button
                type="submit"
                disabled={!newBase64 || !newName.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-blue-700 text-white rounded hover:bg-blue-800 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Adicionar Modelo e Mapear Campos</span>
              </button>
            </form>
          )}

          {/* Templates Selector */}
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
            {templates.map((tpl) => {
              const active = tpl.id === activeTemplate?.id;
              return (
                <div
                  key={tpl.id}
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className={`p-3 cursor-pointer flex items-start justify-between gap-2 transition-colors ${
                    active ? 'bg-blue-50/70' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {tpl.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {tpl.insurer} · {tpl.policyTypes.join(', ')} · {tpl.fields.length} campos
                    </p>
                  </div>
                  {!tpl.isBuiltIn && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = templates.filter((x) => x.id !== tpl.id);
                        onSaveTemplates(next);
                        if (selectedTemplateId === tpl.id) {
                          setSelectedTemplateId(next[0]?.id ?? '');
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-red-700"
                      title="Remover modelo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Click-to-map field tool */}
        {activeTemplate && (
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <MousePointerClick className="w-4 h-4 text-blue-700" />
              <span>Mapear Novo Campo (Clique na Página ao Lado)</span>
            </div>
            <select
              value={selectedFieldKey}
              onChange={(e) => setSelectedFieldKey(e.target.value as PdfFieldKey)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900"
            >
              {(Object.keys(PDF_FIELD_KEY_LABELS) as PdfFieldKey[]).map((key) => (
                <option key={key} value={key}>
                  {PDF_FIELD_KEY_LABELS[key]}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={multilineNext}
                onChange={(e) => setMultilineNext(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Campo de texto longo (várias linhas, ex.: Descrição)</span>
            </label>

            <div className="pt-2 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Campos nesta página ({pageFields.length})
              </p>
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {pageFields.map((fld) => (
                  <div
                    key={fld.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded text-[11px]"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-900 block truncate">
                        {PDF_FIELD_KEY_LABELS[fld.key] ?? fld.label}
                      </span>
                      <span className="font-mono text-slate-500">
                        x:{fld.x} y:{fld.y}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveField(fld.id)}
                      className="text-slate-400 hover:text-red-700 p-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right: Interactive PDF Page Preview with Coordinate Pins or Filled Line Test */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {previewFilledMode
                ? 'Prévia Preenchida (Teste de Linhas e Máscaras)'
                : 'Prévia Interativa do Formulário'}
            </h3>
            <p className="text-xs text-slate-500">
              {previewFilledMode
                ? 'Visualização real do PDF gerado com dados fictícios para conferir alinhamento e limpeza.'
                : `Clique sobre qualquer campo do formulário para posicionar "${PDF_FIELD_KEY_LABELS[selectedFieldKey]}".`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewFilledMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                previewFilledMode
                  ? 'bg-blue-700 text-white border-blue-700 hover:bg-blue-800'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>{previewFilledMode ? 'Voltar ao Mapeamento' : 'Prévia Preenchida'}</span>
            </button>
            <button
              type="button"
              disabled={downloadingSample || !activeTemplate}
              onClick={() => void handleDownloadSampleFilled()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-800 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
              title="Baixar PDF preenchido com dados de teste"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{downloadingSample ? 'Gerando...' : 'Baixar Teste'}</span>
            </button>
            {totalPages > 1 && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={pageIndex === 0}
                  onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                  className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono text-slate-700 px-1 tabular-nums">
                  Pág. {pageIndex + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={pageIndex >= totalPages - 1}
                  onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                  className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="relative overflow-auto border border-slate-200 rounded bg-slate-100 flex justify-center p-3">
          <div className="relative inline-block shadow-sm bg-white">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              className={`block max-w-full h-auto ${
                previewFilledMode ? 'cursor-default' : 'cursor-crosshair'
              }`}
            />
            {/* Render coordinate markers only in mapping mode */}
            {!previewFilledMode &&
              pageFields.map((fld) => {
                const leftPct = (fld.x / pdfPageSize.width) * 100;
                const topPct = (1 - fld.y / pdfPageSize.height) * 100;
                return (
                  <div
                    key={fld.id}
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                    className="absolute -translate-y-full pointer-events-none px-1.5 py-0.5 bg-blue-700/90 text-white text-[9px] font-mono rounded-xs whitespace-nowrap"
                  >
                    {fld.key}
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
}
