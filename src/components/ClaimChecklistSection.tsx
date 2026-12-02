import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  CheckSquare,
  Edit3,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ClaimChecklistItem,
  ClaimRecord,
  InsurerRule,
  PolicyTypeDefinition,
} from '../types/claims';
import {
  areChecklistLabelsEqual,
  normalizeMatchText,
  resolveChecklistForContext,
  upsertLearnedChecklistRule,
} from '../utils/checklistLearning';
import {
  getClaimDisplayCoverage,
  hasNarrowedCoverageDisplay,
} from '../utils/coverageDisplay';
import { getDefaultCoveragesForPolicyType } from '../utils/storage';

interface ClaimChecklistSectionProps {
  claim: ClaimRecord;
  rules: InsurerRule[];
  allClaims: ClaimRecord[];
  policyTypes?: PolicyTypeDefinition[];
  onUpdateClaim: (updated: ClaimRecord) => void;
  onSaveRules?: (nextRules: InsurerRule[]) => void;
  onNotify?: (msg: string) => void;
}

export function ClaimChecklistSection({
  claim,
  rules,
  allClaims,
  policyTypes,
  onUpdateClaim,
  onSaveRules,
  onNotify,
}: ClaimChecklistSectionProps) {
  const displayCoverage = useMemo(() => getClaimDisplayCoverage(claim), [claim]);
  const isCoverageNarrowed = useMemo(() => hasNarrowedCoverageDisplay(claim), [claim]);

  const resolvedChecklistInfo = useMemo(
    () =>
      resolveChecklistForContext({
        rules,
        previousClaims: allClaims,
        insurer: claim.insurer,
        policyType: claim.policyType,
        coverage: claim.coverage,
        specificCoverage: displayCoverage,
      }),
    [rules, allClaims, claim.insurer, claim.policyType, claim.coverage, displayCoverage]
  );

  const [learnScope, setLearnScope] = useState<'specific' | 'official'>(() =>
    resolvedChecklistInfo.specificExactRule ? 'specific' : 'official'
  );
  const [newItemText, setNewItemText] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setLearnScope(resolvedChecklistInfo.specificExactRule ? 'specific' : 'official');
    setNewItemText('');
    setEditingItemId(null);
    setEditingItemText('');
    setInlineError(null);
    setFeedback(null);
  }, [claim.id, resolvedChecklistInfo.specificExactRule]);

  const currentLabels = useMemo(
    () => claim.checklist.map((item) => item.label),
    [claim.checklist]
  );

  const differsFromStandard = useMemo(
    () => !areChecklistLabelsEqual(currentLabels, resolvedChecklistInfo.items),
    [currentLabels, resolvedChecklistInfo.items]
  );

  const canRestoreBaseline = useMemo(
    () => !areChecklistLabelsEqual(currentLabels, resolvedChecklistInfo.baselineItems),
    [currentLabels, resolvedChecklistInfo.baselineItems]
  );

  const missingFromStandard = useMemo(() => {
    const existingNorms = new Set(currentLabels.map((lbl) => normalizeMatchText(lbl)));
    return resolvedChecklistInfo.items.filter(
      (stdLabel) => !existingNorms.has(normalizeMatchText(stdLabel))
    );
  }, [currentLabels, resolvedChecklistInfo.items]);

  const learningTargetCoverage =
    isCoverageNarrowed && learnScope === 'specific'
      ? displayCoverage || claim.coverage
      : claim.coverage;

  const availableCoverages = useMemo(
    () =>
      Array.from(
        new Set(
          [
            claim.coverage,
            displayCoverage,
            ...getDefaultCoveragesForPolicyType(claim.policyType, policyTypes),
            ...(claim.contractedCoverages ?? []),
          ].filter(Boolean)
        )
      ),
    [claim.coverage, displayCoverage, claim.policyType, policyTypes, claim.contractedCoverages]
  );

  const handleToggleItem = (itemId: string) => {
    const target = claim.checklist.find((i) => i.id === itemId);
    if (!target) return;
    const nextReceived = !target.received;
    const nowIso = new Date().toISOString();

    onUpdateClaim({
      ...claim,
      checklist: claim.checklist.map((i) =>
        i.id === itemId ? { ...i, received: nextReceived } : i
      ),
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: nextReceived
            ? `Documento recebido: ${target.label}`
            : `Documento desmarcado: ${target.label}`,
          actor: 'Operador Corretora',
        },
      ],
    });
  };

  const handleAddItem = () => {
    const clean = newItemText.trim();
    if (!clean) {
      setInlineError('Digite o nome do documento antes de adicionar.');
      return;
    }
    const normNew = normalizeMatchText(clean);
    if (claim.checklist.some((item) => normalizeMatchText(item.label) === normNew)) {
      setInlineError('Este documento já consta no checklist.');
      return;
    }

    const nowIso = new Date().toISOString();
    const nextChecklist: ClaimChecklistItem[] = [
      ...claim.checklist,
      {
        id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: clean,
        received: false,
      },
    ];

    onUpdateClaim({
      ...claim,
      checklist: nextChecklist,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Documento adicionado ao checklist do sinistro',
          detail: clean,
          actor: 'Operador Corretora',
        },
      ],
    });
    setNewItemText('');
    setInlineError(null);
    setFeedback(null);
  };

  const handleStartEdit = (item: ClaimChecklistItem) => {
    setEditingItemId(item.id);
    setEditingItemText(item.label);
    setInlineError(null);
  };

  const handleCancelEdit = () => {
    setEditingItemId(null);
    setEditingItemText('');
    setInlineError(null);
  };

  const handleSaveEdit = (itemId: string) => {
    const clean = editingItemText.trim();
    if (!clean) {
      setInlineError('O nome do item não pode ficar vazio.');
      return;
    }
    const normEdited = normalizeMatchText(clean);
    if (
      claim.checklist.some(
        (item) => item.id !== itemId && normalizeMatchText(item.label) === normEdited
      )
    ) {
      setInlineError('Já existe outro item igual neste checklist.');
      return;
    }

    const previous = claim.checklist.find((i) => i.id === itemId);
    const nowIso = new Date().toISOString();
    onUpdateClaim({
      ...claim,
      checklist: claim.checklist.map((item) =>
        item.id === itemId ? { ...item, label: clean } : item
      ),
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Item do checklist editado',
          detail: previous ? `"${previous.label}" → "${clean}"` : clean,
          actor: 'Operador Corretora',
        },
      ],
    });
    setEditingItemId(null);
    setEditingItemText('');
    setInlineError(null);
    setFeedback(null);
  };

  const handleDeleteItem = (itemId: string) => {
    const target = claim.checklist.find((i) => i.id === itemId);
    const nowIso = new Date().toISOString();
    onUpdateClaim({
      ...claim,
      checklist: claim.checklist.filter((item) => item.id !== itemId),
      history: target
        ? [
            ...claim.history,
            {
              id: `h-${Date.now()}`,
              timestamp: nowIso,
              action: 'Item removido do checklist',
              detail: target.label,
              actor: 'Operador Corretora',
            },
          ]
        : claim.history,
    });
    if (editingItemId === itemId) {
      setEditingItemId(null);
      setEditingItemText('');
    }
    setInlineError(null);
    setFeedback(null);
  };

  const handleMergeStandardChecklist = () => {
    if (missingFromStandard.length === 0) return;
    const nowIso = new Date().toISOString();
    const added: ClaimChecklistItem[] = missingFromStandard.map((label, idx) => ({
      id: `chk-${Date.now()}-${idx + 1}`,
      label,
      received: false,
    }));

    onUpdateClaim({
      ...claim,
      checklist: [...claim.checklist, ...added],
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: `${added.length} item(ns) da Checklist Obrigatório mesclado(s)`,
          detail: added.map((a) => a.label).join(' · '),
          actor: 'Operador Corretora',
        },
      ],
    });
    setInlineError(null);
    setFeedback(`${added.length} item(ns) do padrão adicionados ao checklist deste card.`);
  };

  const handleReplaceWithStandardChecklist = () => {
    const receivedByLabel = new Map(
      claim.checklist.map((item) => [normalizeMatchText(item.label), item.received])
    );
    const nextChecklist: ClaimChecklistItem[] = resolvedChecklistInfo.items.map((label, idx) => ({
      id: `chk-${Date.now()}-${idx + 1}`,
      label,
      received: receivedByLabel.get(normalizeMatchText(label)) ?? false,
    }));
    const nowIso = new Date().toISOString();

    onUpdateClaim({
      ...claim,
      checklist: nextChecklist,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Checklist substituído pela Checklist Obrigatório padrão',
          detail: `${nextChecklist.length} documento(s) aplicados (${claim.insurer} · ${claim.policyType})`,
          actor: 'Operador Corretora',
        },
      ],
    });
    setEditingItemId(null);
    setEditingItemText('');
    setInlineError(null);
    setFeedback('Checklist Obrigatório aplicado ao card (marcações equivalentes preservadas).');
  };

  const handleRestoreBaseline = () => {
    const receivedByLabel = new Map(
      claim.checklist.map((item) => [normalizeMatchText(item.label), item.received])
    );
    const nextChecklist: ClaimChecklistItem[] = resolvedChecklistInfo.baselineItems.map(
      (label, idx) => ({
        id: `chk-${Date.now()}-${idx + 1}`,
        label,
        received: receivedByLabel.get(normalizeMatchText(label)) ?? false,
      })
    );
    const nowIso = new Date().toISOString();

    onUpdateClaim({
      ...claim,
      checklist: nextChecklist,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Checklist restaurado para o padrão original',
          actor: 'Operador Corretora',
        },
      ],
    });
    setEditingItemId(null);
    setEditingItemText('');
    setInlineError(null);
    setFeedback('Checklist restaurado para o padrão original.');
  };

  const handlePinChecklistAsStandard = () => {
    if (!onSaveRules) return;
    if (currentLabels.length === 0) {
      setInlineError('Adicione pelo menos 1 item antes de fixar o padrão.');
      return;
    }
    const targetCov = learningTargetCoverage || claim.coverage;
    const { nextRules } = upsertLearnedChecklistRule({
      rules,
      insurer: claim.insurer,
      policyType: claim.policyType,
      coverage: targetCov,
      checklistLabels: currentLabels,
      baselineLabels: resolvedChecklistInfo.baselineItems,
      slaDays: resolvedChecklistInfo.matchedRule?.slaDays ?? claim.slaDays ?? 5,
      formName:
        resolvedChecklistInfo.matchedRule?.formName ??
        claim.formName ??
        `Aviso de Sinistro ${claim.insurer}`,
      insurerEmail:
        resolvedChecklistInfo.matchedRule?.insurerEmail ?? claim.emailRecipient ?? '',
      availableCoverages,
      incrementLearningCount: false,
    });
    onSaveRules(nextRules);
    setInlineError(null);
    const contextLabel = `${claim.insurer} · ${claim.policyType}${
      targetCov ? ` · ${targetCov}` : ''
    }`;
    const msg = `Padrão fixado para ${contextLabel}.`;
    setFeedback(msg);
    onNotify?.(`Checklist padrão fixado para ${contextLabel}.`);
  };

  const sourceDescription =
    resolvedChecklistInfo.matchedScope === 'specific-event'
      ? resolvedChecklistInfo.source === 'previous-claim'
        ? `Lembrado do evento "${resolvedChecklistInfo.matchedCoverageLabel}" (${
            resolvedChecklistInfo.lastClaimProtocol ?? ''
          })`
        : `Padrão específico do evento "${resolvedChecklistInfo.matchedCoverageLabel}"${
            resolvedChecklistInfo.learnedCount > 0
              ? ` · ${resolvedChecklistInfo.learnedCount}x`
              : ''
          }`
      : resolvedChecklistInfo.matchedScope === 'official-coverage' && isCoverageNarrowed
        ? `Herdado da cobertura oficial da apólice${
            resolvedChecklistInfo.learnedCount > 0
              ? ` · ${resolvedChecklistInfo.learnedCount}x`
              : ''
          }`
        : resolvedChecklistInfo.source === 'learned-rule'
          ? `Checklist Obrigatório aprendido (${resolvedChecklistInfo.learnedCount || 1}x)`
          : resolvedChecklistInfo.source === 'previous-claim'
            ? `Lembrado do sinistro anterior ${resolvedChecklistInfo.lastClaimProtocol ?? ''}`
            : resolvedChecklistInfo.source === 'rule'
              ? `Regra configurada para ${claim.insurer} (${claim.policyType})`
              : 'Checklist padrão inicial (clique em Fixar padrão para lembrar)';

  return (
    <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Checklist Obrigatório de Documentos
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {claim.checklist.filter((i) => i.received).length}/{claim.checklist.length} concluídos
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">{sourceDescription}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canRestoreBaseline && (
            <button
              type="button"
              onClick={handleRestoreBaseline}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded whitespace-nowrap shrink-0"
              title="Restaurar checklist original"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restaurar padrão</span>
            </button>
          )}
          {onSaveRules && (
            <button
              type="button"
              onClick={handlePinChecklistAsStandard}
              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border whitespace-nowrap shrink-0 transition-colors ${
                differsFromStandard
                  ? 'text-white bg-slate-900 hover:bg-slate-800 border-slate-900'
                  : 'text-blue-700 bg-blue-50/70 hover:bg-blue-100 border-blue-200'
              }`}
              title={`Salvar este checklist imediatamente como padrão para ${claim.insurer} · ${claim.policyType} · ${learningTargetCoverage}`}
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              <span>Fixar padrão</span>
            </button>
          )}
        </div>
      </div>

      {/* Scope Toggle when narrowed coverage */}
      {isCoverageNarrowed && onSaveRules && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded text-[11px]">
          <span className="text-slate-600 font-medium">Escopo ao fixar padrão:</span>
          <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded">
            <button
              type="button"
              onClick={() => setLearnScope('specific')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
                learnScope === 'specific'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Evento ({displayCoverage})
            </button>
            <button
              type="button"
              onClick={() => setLearnScope('official')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
                learnScope === 'official'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cobertura completa
            </button>
          </div>
        </div>
      )}

      {/* Merge / Replace Action Bar when card differs from Checklist Obrigatório */}
      {differsFromStandard && resolvedChecklistInfo.items.length > 0 && (
        <div className="px-3 py-2 bg-blue-50/70 border border-blue-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-blue-950 font-medium">
            A lista deste card difere da Checklist Obrigatório (
            <span className="font-mono tabular-nums">{resolvedChecklistInfo.items.length}</span>{' '}
            itens para {claim.insurer}).
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {missingFromStandard.length > 0 && (
              <button
                type="button"
                onClick={handleMergeStandardChecklist}
                className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-blue-800 bg-white border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap"
              >
                <Layers className="w-3 h-3" />
                <span>Mesclar padrão (+{missingFromStandard.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleReplaceWithStandardChecklist}
              className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-white bg-blue-600 rounded hover:bg-blue-700 whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Substituir pelo padrão</span>
            </button>
          </div>
        </div>
      )}

      {/* Checklist Items */}
      {claim.checklist.length === 0 ? (
        <div className="py-5 px-3 bg-slate-50 border border-dashed border-slate-200 rounded text-center space-y-2">
          <p className="text-xs text-slate-600">Nenhum documento listado neste checklist.</p>
          {resolvedChecklistInfo.items.length > 0 && (
            <button
              type="button"
              onClick={handleReplaceWithStandardChecklist}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Aplicar Checklist Obrigatório ({resolvedChecklistInfo.items.length})</span>
            </button>
          )}
        </div>
      ) : (
        <div className="border border-slate-200 rounded-md divide-y divide-slate-200 bg-white">
          {claim.checklist.map((item) => {
            const isEditing = editingItemId === item.id;
            return (
              <div
                key={item.id}
                className="group px-3 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
              >
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editingItemText}
                      onChange={(e) => {
                        setEditingItemText(e.target.value);
                        setInlineError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveEdit(item.id);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          handleCancelEdit();
                        }
                      }}
                      autoFocus
                      className="flex-1 px-2 py-1 text-xs bg-white border border-blue-400 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(item.id)}
                      className="p-1 text-emerald-700 hover:bg-emerald-50 rounded shrink-0"
                      aria-label="Salvar item"
                      title="Salvar alteração"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelEdit}
                      className="p-1 text-slate-500 hover:bg-slate-200 rounded shrink-0"
                      aria-label="Cancelar edição"
                      title="Cancelar"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleToggleItem(item.id)}
                      className="flex-1 flex items-start gap-2.5 text-left text-xs min-w-0"
                    >
                      {item.received ? (
                        <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span
                        className={`break-words ${
                          item.received ? 'line-through text-slate-400' : 'text-slate-800'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(item)}
                        className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded"
                        aria-label={`Editar ${item.label}`}
                        title="Editar item"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        className="p-1 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded"
                        aria-label={`Excluir ${item.label}`}
                        title="Excluir item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Add Document */}
      <div className="pt-1 space-y-1.5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newItemText}
            onChange={(e) => {
              setNewItemText(e.target.value);
              if (inlineError) setInlineError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddItem();
              }
            }}
            placeholder="Adicionar novo documento ao checklist..."
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddItem}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Adicionar</span>
          </button>
        </div>

        {inlineError && <p className="text-[11px] text-red-700">{inlineError}</p>}
        {feedback && <p className="text-[11px] font-medium text-emerald-700">{feedback}</p>}
        {!inlineError && !feedback && differsFromStandard && onSaveRules && (
          <p className="text-[11px] text-slate-500">
            Deseja usar esta lista como padrão futuro? Clique em <strong>Fixar padrão</strong> acima.
          </p>
        )}
      </div>
    </div>
  );
}
