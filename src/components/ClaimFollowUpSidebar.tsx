import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  ListPlus,
  MessageSquarePlus,
  Plus,
  Send,
  Square,
  X,
} from 'lucide-react';
import type {
  ClaimChatTag,
  ClaimFollowUpChatEntry,
  ClaimPendenciesTracker,
  ClaimPendencyItem,
  ClaimPendencyItemKind,
  ClaimPendencyStatus,
  ClaimRecord,
  ClaimStage,
} from '../types/claims';
import {
  CHAT_TAG_OPTIONS,
  computePendencyProgress,
  formatChatTimestampBR,
  getChatTagMeta,
  getChatTagTextClass,
  getNormalizedPendenciesTracker,
  getPendencyStatusMeta,
} from '../utils/pendenciesTracker';

interface ClaimFollowUpSidebarProps {
  claim: ClaimRecord;
  onUpdateClaim: (updated: ClaimRecord) => void;
}

export function ClaimFollowUpSidebar({ claim, onUpdateClaim }: ClaimFollowUpSidebarProps) {
  const tracker = useMemo(() => getNormalizedPendenciesTracker(claim), [claim]);
  const progress = useMemo(() => computePendencyProgress(tracker), [tracker]);
  const statusMeta = useMemo(() => getPendencyStatusMeta(tracker.status), [tracker.status]);
  const chatEntries = useMemo(
    () => (Array.isArray(claim.followUpChat) ? claim.followUpChat : []),
    [claim.followUpChat]
  );

  const [summaryDraft, setSummaryDraft] = useState(tracker.summaryText);
  const [textSavedFeedback, setTextSavedFeedback] = useState(false);
  const [newItemText, setNewItemText] = useState('');
  const [newItemKind, setNewItemKind] = useState<ClaimPendencyItemKind>('documento');
  const [chatTag, setChatTag] = useState<ClaimChatTag>('acompanhamento');
  const [chatText, setChatText] = useState('');
  const [pinChatAsPending, setPinChatAsPending] = useState(true);
  const [suggestStageMove, setSuggestStageMove] = useState(false);

  const claimRef = useRef(claim);
  claimRef.current = claim;
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const isEditingSummaryRef = useRef(false);

  // Sync draft when switching claims or when external tracker changes while not editing
  useEffect(() => {
    setSummaryDraft(tracker.summaryText);
    setNewItemText('');
    setChatText('');
    setChatTag('acompanhamento');
    setSuggestStageMove(false);
    isEditingSummaryRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claim.id]);

  useEffect(() => {
    if (!isEditingSummaryRef.current) {
      setSummaryDraft(tracker.summaryText);
    }
  }, [tracker.summaryText]);

  // Auto-scroll chat feed when messages change
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chatEntries.length, claim.id]);

  const parsedTextLines = useMemo(() => {
    const existingSet = new Set(tracker.items.map((i) => i.label.trim().toLowerCase()));
    return summaryDraft
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 2 && !existingSet.has(line.toLowerCase()));
  }, [summaryDraft, tracker.items]);

  const commitSummaryText = (nextText: string) => {
    const currentClaim = claimRef.current;
    const currentTracker = getNormalizedPendenciesTracker(currentClaim);
    if (nextText === currentTracker.summaryText) return;

    const nowIso = new Date().toISOString();
    const trimmed = nextText.trim();
    const nextStatus: ClaimPendencyStatus =
      trimmed.length > 0 && currentTracker.status === 'sem_pendencias'
        ? 'aberta'
        : currentTracker.status;

    const updatedTracker: ClaimPendenciesTracker = {
      ...currentTracker,
      status: nextStatus,
      summaryText: nextText,
      updatedAt: nowIso,
    };

    onUpdateClaim({
      ...currentClaim,
      pendenciesTracker: updatedTracker,
    });
    setTextSavedFeedback(true);
    window.setTimeout(() => setTextSavedFeedback(false), 1600);
  };

  // Debounced auto-save for summary textarea while typing
  useEffect(() => {
    if (summaryDraft === tracker.summaryText) return;
    const timer = window.setTimeout(() => {
      commitSummaryText(summaryDraft);
    }, 550);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaryDraft]);

  const handleChangeStatus = (nextStatus: ClaimPendencyStatus, logToChat = false) => {
    const nowIso = new Date().toISOString();
    let nextItems = tracker.items;

    if (nextStatus === 'completo' && nextItems.some((i) => !i.done)) {
      nextItems = nextItems.map((i) => (i.done ? i : { ...i, done: true, doneAt: nowIso }));
    }

    const updatedTracker: ClaimPendenciesTracker = {
      ...tracker,
      summaryText: summaryDraft,
      status: nextStatus,
      items: nextItems,
      updatedAt: nowIso,
    };

    let nextChat = chatEntries;
    let nextHistory = claim.history;

    if (logToChat && (nextStatus === 'parcial' || nextStatus === 'completo')) {
      const doneItems = nextItems.filter((i) => i.done).map((i) => i.label);
      const openItems = nextItems.filter((i) => !i.done).map((i) => i.label);

      const autoMsg =
        nextStatus === 'parcial'
          ? openItems.length > 0
            ? `Complemento parcial realizado (${doneItems.length}/${nextItems.length} OK). Ainda pendente: ${openItems.join(', ')}.`
            : 'Complemento parcial registrado nas pendências.'
          : nextItems.length > 0
            ? `Pendências complementadas — OK Completo (${nextItems.length}/${nextItems.length} itens resolvidos).`
            : 'Pendências marcadas como OK Completo.';

      const chatEntry: ClaimFollowUpChatEntry = {
        id: `chat-${Date.now()}`,
        timestamp: nowIso,
        tag: nextStatus === 'parcial' ? 'parcial' : 'completo',
        message: autoMsg,
        actor: 'Operador Corretora',
      };

      nextChat = [...chatEntries, chatEntry];
      nextHistory = [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action:
            nextStatus === 'parcial'
              ? 'Complemento parcial registrado'
              : 'Pendências marcadas como OK Completo',
          detail: autoMsg,
          actor: 'Operador Corretora',
        },
      ];

      if (
        nextStatus === 'completo' &&
        claim.stage !== 'Documentos complementados' &&
        claim.stage !== 'Encerramento' &&
        claim.stage !== 'Pagamento efetivado ou encerrado'
      ) {
        setSuggestStageMove(true);
      }
    } else if (nextStatus !== tracker.status) {
      const label = getPendencyStatusMeta(nextStatus).label;
      nextHistory = [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: `Status de pendências alterado para "${label}"`,
          actor: 'Operador Corretora',
        },
      ];
    }

    onUpdateClaim({
      ...claim,
      pendenciesTracker: updatedTracker,
      followUpChat: nextChat,
      history: nextHistory,
    });
  };

  const handleAddPendingItem = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = newItemText.trim();
    if (!clean) return;

    const nowIso = new Date().toISOString();
    const newItem: ClaimPendencyItem = {
      id: `pend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: clean,
      kind: newItemKind,
      done: false,
      createdAt: nowIso,
    };

    const nextItems = [...tracker.items, newItem];
    const hasSomeDone = nextItems.some((i) => i.done);
    const nextStatus: ClaimPendencyStatus = hasSomeDone ? 'parcial' : 'aberta';

    const chatEntry: ClaimFollowUpChatEntry = {
      id: `chat-${Date.now()}`,
      timestamp: nowIso,
      tag: newItemKind === 'pedido' ? 'novo_pedido' : 'documento',
      message: `${newItemKind === 'pedido' ? 'Novo pedido' : 'Documento solicitado'}: ${clean}`,
      actor: 'Operador Corretora',
      linkedPendingItemId: newItem.id,
    };

    onUpdateClaim({
      ...claim,
      pendenciesTracker: {
        ...tracker,
        summaryText: summaryDraft,
        status: nextStatus,
        items: nextItems,
        updatedAt: nowIso,
      },
      followUpChat: [...chatEntries, chatEntry],
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action:
            newItemKind === 'pedido'
              ? 'Novo pedido adicionado às pendências'
              : 'Documento pendente adicionado',
          detail: clean,
          actor: 'Operador Corretora',
        },
      ],
    });
    setNewItemText('');
    setSuggestStageMove(false);
  };

  const handleConvertLinesToItems = () => {
    if (parsedTextLines.length === 0) return;
    const nowIso = new Date().toISOString();
    const added: ClaimPendencyItem[] = parsedTextLines.map((line, idx) => ({
      id: `pend-${Date.now()}-${idx}`,
      label: line,
      kind: 'documento',
      done: false,
      createdAt: nowIso,
    }));

    const nextItems = [...tracker.items, ...added];
    const hasDone = nextItems.some((i) => i.done);
    const nextStatus: ClaimPendencyStatus = hasDone ? 'parcial' : 'aberta';

    onUpdateClaim({
      ...claim,
      pendenciesTracker: {
        ...tracker,
        summaryText: summaryDraft,
        status: nextStatus,
        items: nextItems,
        updatedAt: nowIso,
      },
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: `${added.length} pendência(s) extraída(s) para lista marcável`,
          detail: added.map((a) => a.label).join(' · '),
          actor: 'Operador Corretora',
        },
      ],
    });
  };

  const handleToggleItem = (itemId: string) => {
    const target = tracker.items.find((i) => i.id === itemId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    const nextDone = !target.done;
    const nextItems = tracker.items.map((i) =>
      i.id === itemId ? { ...i, done: nextDone, doneAt: nextDone ? nowIso : undefined } : i
    );

    const total = nextItems.length;
    const doneCount = nextItems.filter((i) => i.done).length;
    const nextStatus: ClaimPendencyStatus =
      total === 0
        ? tracker.summaryText.trim()
          ? 'aberta'
          : 'sem_pendencias'
        : doneCount === total
          ? 'completo'
          : doneCount > 0
            ? 'parcial'
            : 'aberta';

    if (
      nextStatus === 'completo' &&
      claim.stage !== 'Documentos complementados' &&
      claim.stage !== 'Encerramento' &&
      claim.stage !== 'Pagamento efetivado ou encerrado'
    ) {
      setSuggestStageMove(true);
    } else if (nextStatus !== 'completo') {
      setSuggestStageMove(false);
    }

    onUpdateClaim({
      ...claim,
      pendenciesTracker: {
        ...tracker,
        summaryText: summaryDraft,
        status: nextStatus,
        items: nextItems,
        updatedAt: nowIso,
      },
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: nextDone
            ? `Pendência OK (${doneCount}/${total}): ${target.label}`
            : `Pendência reaberta: ${target.label}`,
          actor: 'Operador Corretora',
        },
      ],
    });
  };

  const handleRemoveItem = (itemId: string) => {
    const nowIso = new Date().toISOString();
    const nextItems = tracker.items.filter((i) => i.id !== itemId);
    const total = nextItems.length;
    const doneCount = nextItems.filter((i) => i.done).length;
    const nextStatus: ClaimPendencyStatus =
      total === 0
        ? summaryDraft.trim()
          ? 'aberta'
          : 'sem_pendencias'
        : doneCount === total
          ? 'completo'
          : doneCount > 0
            ? 'parcial'
            : 'aberta';

    onUpdateClaim({
      ...claim,
      pendenciesTracker: {
        ...tracker,
        summaryText: summaryDraft,
        status: nextStatus,
        items: nextItems,
        updatedAt: nowIso,
      },
    });
  };

  const handleSendChat = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = chatText.trim();
    if (!clean) return;

    const nowIso = new Date().toISOString();
    const tagMeta = getChatTagMeta(chatTag);

    let nextTracker: ClaimPendenciesTracker = {
      ...tracker,
      summaryText: summaryDraft,
    };
    let linkedItemId: string | undefined;

    if ((chatTag === 'novo_pedido' || chatTag === 'documento') && pinChatAsPending) {
      linkedItemId = `pend-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newPendingItem: ClaimPendencyItem = {
        id: linkedItemId,
        label: clean,
        kind: chatTag === 'novo_pedido' ? 'pedido' : 'documento',
        done: false,
        createdAt: nowIso,
      };
      const nextItems = [...nextTracker.items, newPendingItem];
      const hasDone = nextItems.some((i) => i.done);
      nextTracker = {
        ...nextTracker,
        items: nextItems,
        status: hasDone ? 'parcial' : 'aberta',
        updatedAt: nowIso,
      };
      setSuggestStageMove(false);
    } else if (chatTag === 'parcial') {
      nextTracker = {
        ...nextTracker,
        status: 'parcial',
        updatedAt: nowIso,
      };
    } else if (chatTag === 'completo') {
      nextTracker = {
        ...nextTracker,
        items: nextTracker.items.map((i) =>
          i.done ? i : { ...i, done: true, doneAt: nowIso }
        ),
        status: 'completo',
        updatedAt: nowIso,
      };
      if (
        claim.stage !== 'Documentos complementados' &&
        claim.stage !== 'Encerramento' &&
        claim.stage !== 'Pagamento efetivado ou encerrado'
      ) {
        setSuggestStageMove(true);
      }
    }

    const chatEntry: ClaimFollowUpChatEntry = {
      id: `chat-${Date.now()}`,
      timestamp: nowIso,
      tag: chatTag,
      message: clean,
      actor: 'Operador Corretora',
      linkedPendingItemId: linkedItemId,
    };

    onUpdateClaim({
      ...claim,
      pendenciesTracker: nextTracker,
      followUpChat: [...chatEntries, chatEntry],
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: tagMeta.historyAction,
          detail: clean,
          actor: 'Operador Corretora',
        },
      ],
    });

    setChatText('');
  };

  const handleMoveStageToComplemented = () => {
    const targetStage: ClaimStage = 'Documentos complementados';
    if (claim.stage === targetStage) {
      setSuggestStageMove(false);
      return;
    }
    const nowIso = new Date().toISOString();
    onUpdateClaim({
      ...claim,
      stage: targetStage,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: `Etapa alterada para "${targetStage}"`,
          detail: 'Avançado após OK Completo das pendências',
          actor: 'Operador Corretora',
        },
      ],
    });
    setSuggestStageMove(false);
  };

  const renderStatusIcon = (status: ClaimPendencyStatus) => {
    if (status === 'completo') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />;
    }
    if (status === 'parcial') {
      return <Clock className="w-3.5 h-3.5 text-blue-700 shrink-0" />;
    }
    if (status === 'aberta') {
      return <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />;
    }
    return <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
  };

  return (
    <aside className="flex flex-col h-full bg-slate-50/70 overflow-hidden">
      {/* Top Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-bold text-slate-900 truncate">
            Pendências &amp; Chat
          </h3>
          <p className="text-[11px] text-slate-500 truncate">
            Sempre visível · sincronizado com o histórico
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {renderStatusIcon(tracker.status)}
          <span className={`text-xs font-semibold whitespace-nowrap ${statusMeta.textClass}`}>
            {statusMeta.shortLabel}
          </span>
          {progress.total > 0 && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              · {progress.done}/{progress.total}
            </span>
          )}
        </div>
      </div>

      {/* Section 1: Fixed Pendencies & Complement Control */}
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/80 space-y-2.5 shrink-0">
        {/* Status Segmented Control */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-600">
            Status das pendências
          </span>
          <div className="inline-flex items-center gap-0.5 p-0.5 bg-white border border-slate-200 rounded-md">
            {(
              [
                ['sem_pendencias', 'Livre'],
                ['aberta', 'Aberta'],
                ['parcial', 'Parcial'],
                ['completo', 'OK'],
              ] as Array<[ClaimPendencyStatus, string]>
            ).map(([val, label]) => {
              const active = tracker.status === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleChangeStatus(val, false)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? val === 'completo'
                        ? 'bg-emerald-700 text-white'
                        : val === 'parcial'
                          ? 'bg-blue-700 text-white'
                          : val === 'aberta'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Fixed Editable Pendencies Text */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor={`pendencies-text-${claim.id}`}
              className="text-[11px] font-semibold text-slate-600"
            >
              Pendências solicitadas (texto fixo)
            </label>
            <div className="flex items-center gap-2">
              {textSavedFeedback && (
                <span className="text-[11px] font-medium text-emerald-700">Salvo</span>
              )}
              {summaryDraft !== tracker.summaryText && (
                <button
                  type="button"
                  onClick={() => commitSummaryText(summaryDraft)}
                  className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap"
                >
                  Salvar agora
                </button>
              )}
            </div>
          </div>

          <textarea
            id={`pendencies-text-${claim.id}`}
            rows={3}
            value={summaryDraft}
            onFocus={() => {
              isEditingSummaryRef.current = true;
            }}
            onBlur={() => {
              isEditingSummaryRef.current = false;
              commitSummaryText(summaryDraft);
            }}
            onChange={(e) => setSummaryDraft(e.target.value)}
            placeholder="Deixe anotado o que falta ou o que a seguradora pediu (ex.: CNH atualizada, B.O. completo, fotos dos danos)..."
            className="w-full px-2.5 py-2 text-xs leading-relaxed bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
          />

          {parsedTextLines.length > 0 && (
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleConvertLinesToItems}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
              >
                <ListPlus className="w-3.5 h-3.5" />
                <span>
                  Transformar {parsedTextLines.length} linha(s) em itens marcáveis
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Quick Add Pending Item */}
        <form onSubmit={handleAddPendingItem} className="flex items-center gap-1.5">
          <input
            type="text"
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
            placeholder="Adicionar novo pedido ou doc..."
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <select
            aria-label="Tipo do item pendente"
            value={newItemKind}
            onChange={(e) => setNewItemKind(e.target.value as ClaimPendencyItemKind)}
            className="px-2 py-1.5 text-[11px] font-medium bg-white border border-slate-200 rounded-md text-slate-700 shrink-0"
          >
            <option value="documento">Doc</option>
            <option value="pedido">Pedido</option>
          </select>
          <button
            type="submit"
            disabled={!newItemText.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>

        {/* Checkable Pending Items List */}
        {tracker.items.length > 0 && (
          <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-md bg-white divide-y divide-slate-100 scrollbar-thin">
            {tracker.items.map((item) => (
              <div
                key={item.id}
                className="group px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => handleToggleItem(item.id)}
                  className="flex items-center gap-2 text-left min-w-0 flex-1"
                >
                  {item.done ? (
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span
                    className={`text-xs truncate ${
                      item.done ? 'line-through text-slate-400' : 'text-slate-800'
                    }`}
                    title={item.label}
                  >
                    {item.label}
                  </span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-[10px] font-medium text-slate-400">
                    {item.kind === 'pedido' ? 'Pedido' : 'Doc'}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveItem(item.id)}
                    aria-label={`Remover ${item.label}`}
                    className="p-0.5 text-slate-300 hover:text-red-600 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Partial / Complete Action Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => handleChangeStatus('parcial', true)}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-white border border-blue-200 rounded-md hover:bg-blue-50 transition-colors whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span>Complemento Parcial</span>
          </button>
          <button
            type="button"
            onClick={() => handleChangeStatus('completo', true)}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 rounded-md hover:bg-emerald-50 transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Dar OK Completo</span>
          </button>
        </div>

        {suggestStageMove && (
          <div className="px-2.5 py-1.5 bg-emerald-50 border border-emerald-200 rounded-md flex items-center justify-between gap-2 text-[11px] text-emerald-900">
            <span>Mover etapa para &ldquo;Documentos complementados&rdquo;?</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleMoveStageToComplemented}
                className="font-semibold text-emerald-800 underline hover:text-emerald-950 whitespace-nowrap"
              >
                Mover agora
              </button>
              <button
                type="button"
                onClick={() => setSuggestStageMove(false)}
                aria-label="Dispensar sugestão"
                className="text-emerald-700 hover:text-emerald-950"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Mini Chat de Acompanhamento */}
      <div className="flex-1 min-h-0 flex flex-col">
        <div className="px-4 py-2 border-b border-slate-200/80 bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <MessageSquarePlus className="w-3.5 h-3.5 text-blue-700" />
            <span className="text-xs font-semibold text-slate-900">
              Chat de acompanhamento
            </span>
          </div>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {chatEntries.length} msg
          </span>
        </div>

        {/* Chat Messages Feed */}
        <div className="flex-1 min-h-[140px] overflow-y-auto px-3.5 py-3 space-y-2 scrollbar-thin">
          {chatEntries.length === 0 ? (
            <div className="py-6 px-3 text-center">
              <p className="text-xs font-medium text-slate-600">
                Nenhuma mensagem neste acompanhamento ainda.
              </p>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                Registre abaixo retornos da seguradora, novos pedidos de documentos ou
                complementos parciais e completos.
              </p>
            </div>
          ) : (
            chatEntries.map((entry) => {
              const tagMeta = getChatTagMeta(entry.tag);
              const tagTone = getChatTagTextClass(entry.tag);
              return (
                <div
                  key={entry.id}
                  className="bg-white border border-slate-200 rounded-md px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className={`font-semibold ${tagTone}`}>{tagMeta.label}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500 truncate">{entry.actor}</span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-400 shrink-0">
                      {formatChatTimestampBR(entry.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed break-words">
                    {entry.message}
                  </p>
                </div>
              );
            })
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Chat Composer */}
        <form
          onSubmit={handleSendChat}
          className="p-3 border-t border-slate-200 bg-white space-y-2 shrink-0"
        >
          {/* Quick Tag Selector */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-thin">
            {CHAT_TAG_OPTIONS.map((opt) => {
              const active = chatTag === opt.tag;
              return (
                <button
                  key={opt.tag}
                  type="button"
                  onClick={() => setChatTag(opt.tag)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>

          {(chatTag === 'novo_pedido' || chatTag === 'documento') && (
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={pinChatAsPending}
                onChange={(e) => setPinChatAsPending(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Fixar também na lista de pendências acima</span>
            </label>
          )}

          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendChat();
                }
              }}
              placeholder={
                chatTag === 'novo_pedido'
                  ? 'Descreva o novo pedido solicitado...'
                  : chatTag === 'documento'
                    ? 'Informe o documento recebido ou solicitado...'
                    : chatTag === 'parcial'
                      ? 'Detalhe o que foi complementado parcialmente...'
                      : chatTag === 'completo'
                        ? 'Registre a conclusão (OK completo)...'
                        : 'Escreva um acompanhamento rápido... (Enter envia)'
              }
              className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white resize-none"
            />
            <button
              type="submit"
              disabled={!chatText.trim()}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              aria-label="Enviar mensagem no chat"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar</span>
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}
