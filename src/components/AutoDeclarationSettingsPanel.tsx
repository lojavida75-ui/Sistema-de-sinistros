import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileDown,
  FileText,
  Plus,
  RotateCcw,
  Star,
  Trash2,
} from 'lucide-react';
import type {
  AutoDeclarationInvolvementScope,
  AutoDeclarationProfile,
} from '../types/claims';
import { ALL_INSURER_NAMES } from '../data/insurers';
import {
  AUTO_DECLARATION_VARIABLES,
  BUILT_IN_AUTO_DECLARATION_PROFILES,
  STANDARD_AUTO_DECLARATION_TEMPLATE,
  generateAutoDeclarationPdfBytes,
  renderAutoDeclarationText,
} from '../utils/autoDeclaration';
import { downloadPdfBytes } from '../utils/pdfFiller';

interface AutoDeclarationSettingsPanelProps {
  profiles: AutoDeclarationProfile[];
  onSaveProfiles: (profiles: AutoDeclarationProfile[]) => void;
}

const SCOPE_LABELS: Record<AutoDeclarationInvolvementScope, string> = {
  all: 'Qualquer envolvimento',
  segurado: 'Somente segurado',
  com_terceiro: 'Com envolvimento de terceiro',
  terceiro: 'Somente terceiro (RCF-V)',
};

const SAMPLE_DECLARATION_INPUT = {
  clientName: 'Carlos Eduardo Ferreira',
  clientDocumentId: '123.456.789-00',
  occurrenceDate: '2026-11-18',
  occurrenceTime: '14:30',
  occurrenceLocation: 'Av. Júlio Assis Cavalheiro, próximo ao nº 1200',
  occurrenceCity: 'Francisco Beltrão/PR',
  vehicleModel: 'VW T-Cross Highline 2023',
  vehiclePlate: 'ABC1D23',
  occurrenceDescription:
    'Trafegava no sentido Centro–Bairro quando o veículo à frente freou bruscamente no cruzamento, ocorrendo colisão frontal-traseira.',
  identifiedDamages:
    'Para-choque dianteiro quebrado, grade frontal e farol direito trincado.',
  autoInvolvement: 'segurado_e_terceiro' as const,
  thirdPartyInfo: {
    vehicleModel: 'Fiat Argo 1.0 2022',
    vehiclePlate: 'XYZ9A88',
    name: 'Marcos Henrique Lima',
  },
  driverInfo: {
    isInsured: false,
    name: 'Ana Paula Ferreira',
    documentId: '987.654.321-00',
    cnh: '04589123400',
    relation: 'Cônjuge / Esposa(o)',
  },
  policyNumber: '0531-2026-88412',
  insurer: 'Porto Seguro',
};

export const AutoDeclarationSettingsPanel: React.FC<AutoDeclarationSettingsPanelProps> = ({
  profiles,
  onSaveProfiles,
}) => {
  const [selectedId, setSelectedId] = useState<string>(profiles[0]?.id ?? '');
  const [savedNotice, setSavedNotice] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? profiles[0] ?? null,
    [profiles, selectedId]
  );

  const [draft, setDraft] = useState<AutoDeclarationProfile | null>(() =>
    selectedProfile ? { ...selectedProfile } : null
  );

  const handleSelectProfile = (profile: AutoDeclarationProfile) => {
    setSelectedId(profile.id);
    setDraft({ ...profile });
    setSavedNotice(false);
  };

  const handleCreateProfile = () => {
    const newProfile: AutoDeclarationProfile = {
      id: `auto-decl-custom-${Date.now()}`,
      name: 'Novo Perfil de Declaração Auto',
      description: 'Perfil personalizado para declaração de sinistro automotivo.',
      insurer: '',
      involvementScope: 'all',
      templateText: STANDARD_AUTO_DECLARATION_TEMPLATE,
      noThirdPartyFallbackText: 'Não houve envolvimento de veículo terceiro',
      isDefault: false,
      isBuiltIn: false,
      updatedAt: new Date().toISOString(),
    };
    const next = [...profiles, newProfile];
    onSaveProfiles(next);
    setSelectedId(newProfile.id);
    setDraft({ ...newProfile });
  };

  const handleDuplicateProfile = () => {
    if (!draft) return;
    const copy: AutoDeclarationProfile = {
      ...draft,
      id: `auto-decl-custom-${Date.now()}`,
      name: `${draft.name} (Cópia)`,
      isDefault: false,
      isBuiltIn: false,
      updatedAt: new Date().toISOString(),
    };
    const next = [...profiles, copy];
    onSaveProfiles(next);
    setSelectedId(copy.id);
    setDraft({ ...copy });
  };

  const handleSaveCurrent = () => {
    if (!draft) return;
    const trimmedName = draft.name.trim() || 'Perfil de Declaração Auto';
    const updatedDraft: AutoDeclarationProfile = {
      ...draft,
      name: trimmedName,
      updatedAt: new Date().toISOString(),
    };

    const next = profiles.map((p) => {
      if (p.id === updatedDraft.id) return updatedDraft;
      if (updatedDraft.isDefault) return { ...p, isDefault: false };
      return p;
    });

    onSaveProfiles(next);
    setDraft(updatedDraft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleSetDefault = (id: string) => {
    const next = profiles.map((p) => ({
      ...p,
      isDefault: p.id === id,
    }));
    onSaveProfiles(next);
    if (draft) {
      setDraft({ ...draft, isDefault: draft.id === id });
    }
  };

  const handleDeleteProfile = (id: string) => {
    const target = profiles.find((p) => p.id === id);
    if (!target || target.isBuiltIn) return;
    const remaining = profiles.filter((p) => p.id !== id);
    if (target.isDefault && remaining.length > 0) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    onSaveProfiles(remaining);
    const nextSelected = remaining[0] ?? null;
    setSelectedId(nextSelected?.id ?? '');
    setDraft(nextSelected ? { ...nextSelected } : null);
  };

  const handleRestoreBuiltIn = () => {
    if (!draft?.isBuiltIn) return;
    const original = BUILT_IN_AUTO_DECLARATION_PROFILES.find((b) => b.id === draft.id);
    if (!original) return;
    const restored: AutoDeclarationProfile = {
      ...original,
      isDefault: draft.isDefault,
      updatedAt: new Date().toISOString(),
    };
    const next = profiles.map((p) => (p.id === restored.id ? restored : p));
    onSaveProfiles(next);
    setDraft(restored);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const insertTokenAtCursor = (token: string) => {
    if (!draft) return;
    const el = textareaRef.current;
    if (!el) {
      setDraft({ ...draft, templateText: `${draft.templateText}${token}` });
      return;
    }
    const start = el.selectionStart ?? draft.templateText.length;
    const end = el.selectionEnd ?? start;
    const nextText =
      draft.templateText.slice(0, start) + token + draft.templateText.slice(end);
    setDraft({ ...draft, templateText: nextText });
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const samplePreview = useMemo(() => {
    if (!draft) return '';
    return renderAutoDeclarationText(draft, SAMPLE_DECLARATION_INPUT);
  }, [draft]);

  const handleDownloadSamplePdf = async () => {
    if (!draft) return;
    const bytes = await generateAutoDeclarationPdfBytes(samplePreview, {
      protocol: 'SIN-2026-0001',
      insurer: draft.insurer || 'Porto Seguro',
      policyNumber: SAMPLE_DECLARATION_INPUT.policyNumber,
      clientName: SAMPLE_DECLARATION_INPUT.clientName,
      clientDocumentId: SAMPLE_DECLARATION_INPUT.clientDocumentId,
      vehiclePlate: SAMPLE_DECLARATION_INPUT.vehiclePlate,
    });
    downloadPdfBytes(bytes, `Modelo_${draft.id}.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Perfis de Declaração de Sinistro Automotivo
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure modelos automáticos por seguradora, tipo de envolvimento ou vincule um perfil diretamente na apólice Auto do cliente.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateProfile}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Novo Perfil
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Profiles List */}
        <div className="lg:col-span-4 space-y-2">
          {profiles.map((prof) => {
            const isActive = prof.id === draft?.id;
            return (
              <div
                key={prof.id}
                onClick={() => handleSelectProfile(prof)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') handleSelectProfile(prof);
                }}
                className={`p-3 rounded-xl border transition cursor-pointer ${
                  isActive
                    ? 'bg-blue-50/60 border-blue-300'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {prof.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                      {prof.description || 'Modelo de declaração Auto'}
                    </p>
                  </div>
                  {prof.isDefault && (
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0 mt-0.5" />
                  )}
                </div>

                <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate">
                    {prof.insurer || 'Todas as seguradoras'} · {SCOPE_LABELS[prof.involvementScope]}
                  </span>
                  <span className="shrink-0 ml-2 font-medium text-slate-400">
                    {prof.isBuiltIn ? 'Sistema' : 'Personalizado'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right: Editor & Live Sample Preview */}
        {draft && (
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">Editar Perfil</h4>
                  {draft.isDefault && (
                    <span className="text-[11px] font-medium text-amber-700">· Perfil Padrão</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {!draft.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(draft.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Definir padrão
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDuplicateProfile}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplicar
                  </button>
                  {draft.isBuiltIn ? (
                    <button
                      type="button"
                      onClick={handleRestoreBuiltIn}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restaurar padrão
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDeleteProfile(draft.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-red-200 text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nome do Perfil
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Seguradora Vinculada (opcional)
                  </label>
                  <select
                    value={draft.insurer ?? ''}
                    onChange={(e) => setDraft({ ...draft, insurer: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  >
                    <option value="">Todas as seguradoras</option>
                    {ALL_INSURER_NAMES.map((ins) => (
                      <option key={ins} value={ins}>
                        {ins}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Escopo de Envolvimento
                  </label>
                  <select
                    value={draft.involvementScope}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        involvementScope: e.target.value as AutoDeclarationInvolvementScope,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  >
                    {(Object.keys(SCOPE_LABELS) as AutoDeclarationInvolvementScope[]).map((k) => (
                      <option key={k} value={k}>
                        {SCOPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Texto quando não houver terceiro
                  </label>
                  <input
                    type="text"
                    value={draft.noThirdPartyFallbackText}
                    onChange={(e) =>
                      setDraft({ ...draft, noThirdPartyFallbackText: e.target.value })
                    }
                    placeholder="Não houve envolvimento de veículo terceiro"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Descrição / Quando usar
                  </label>
                  <input
                    type="text"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Clickable variables */}
              <div>
                <p className="text-[11px] font-medium text-slate-600 mb-1.5">
                  Variáveis automáticas (clique para inserir no texto)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {AUTO_DECLARATION_VARIABLES.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => insertTokenAtCursor(v.token)}
                      title={`${v.label} — Ex: ${v.example}`}
                      className="px-2 py-1 text-[11px] font-mono rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800 transition"
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Template Textarea */}
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Modelo de Texto da Declaração
                </label>
                <textarea
                  ref={textareaRef}
                  rows={12}
                  value={draft.templateText}
                  onChange={(e) => setDraft({ ...draft, templateText: e.target.value })}
                  className="w-full p-3 text-xs leading-relaxed font-mono border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 resize-y"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs text-emerald-700 font-medium">
                  {savedNotice ? 'Perfil salvo com sucesso.' : ''}
                </span>
                <button
                  type="button"
                  onClick={handleSaveCurrent}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 transition whitespace-nowrap shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  Salvar Perfil
                </button>
              </div>
            </div>

            {/* Live Sample Preview */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Pré-visualização com Dados de Exemplo
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Confira como o texto será gerado e exportado em PDF para assinatura
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSamplePdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition whitespace-nowrap shrink-0"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Testar PDF
                </button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg p-3.5">
                {samplePreview}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
