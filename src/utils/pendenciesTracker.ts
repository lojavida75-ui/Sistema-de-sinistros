import type {
  ClaimChatTag,
  ClaimPendenciesTracker,
  ClaimPendencyStatus,
  ClaimRecord,
} from '../types/claims';

export const EMPTY_PENDENCIES_TRACKER: ClaimPendenciesTracker = {
  status: 'sem_pendencias',
  summaryText: '',
  items: [],
};

export function getNormalizedPendenciesTracker(
  claim: Pick<ClaimRecord, 'pendenciesTracker'>
): ClaimPendenciesTracker {
  const raw = claim.pendenciesTracker;
  if (!raw) return { ...EMPTY_PENDENCIES_TRACKER, items: [] };
  return {
    status: raw.status ?? 'sem_pendencias',
    summaryText: typeof raw.summaryText === 'string' ? raw.summaryText : '',
    items: Array.isArray(raw.items) ? raw.items : [],
    updatedAt: raw.updatedAt,
  };
}

export function computePendencyProgress(tracker: ClaimPendenciesTracker) {
  const total = tracker.items.length;
  const done = tracker.items.filter((item) => item.done).length;
  const remaining = total - done;
  const hasText = tracker.summaryText.trim().length > 0;
  const isActive =
    tracker.status === 'aberta' ||
    tracker.status === 'parcial' ||
    (tracker.status !== 'completo' && (remaining > 0 || hasText));
  return { total, done, remaining, hasText, isActive };
}

export function getPendencyStatusMeta(status: ClaimPendencyStatus): {
  label: string;
  shortLabel: string;
  textClass: string;
  surfaceClass: string;
} {
  switch (status) {
    case 'aberta':
      return {
        label: 'Pendência aberta',
        shortLabel: 'Pendência aberta',
        textClass: 'text-amber-800',
        surfaceClass: 'bg-amber-50 border-amber-200 text-amber-900',
      };
    case 'parcial':
      return {
        label: 'Complemento parcial',
        shortLabel: 'Parcial',
        textClass: 'text-blue-800',
        surfaceClass: 'bg-blue-50 border-blue-200 text-blue-900',
      };
    case 'completo':
      return {
        label: 'OK Completo',
        shortLabel: 'OK Completo',
        textClass: 'text-emerald-800',
        surfaceClass: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      };
    default:
      return {
        label: 'Sem pendências',
        shortLabel: 'Livre',
        textClass: 'text-slate-500',
        surfaceClass: 'bg-slate-100 border-slate-200 text-slate-700',
      };
  }
}

export const CHAT_TAG_OPTIONS: Array<{
  tag: ClaimChatTag;
  label: string;
  shortLabel: string;
  historyAction: string;
}> = [
  {
    tag: 'acompanhamento',
    label: 'Acompanhamento',
    shortLabel: 'Acomp.',
    historyAction: 'Acompanhamento registrado no chat',
  },
  {
    tag: 'novo_pedido',
    label: 'Novo pedido',
    shortLabel: 'Pedido',
    historyAction: 'Novo pedido registrado no chat',
  },
  {
    tag: 'documento',
    label: 'Documento',
    shortLabel: 'Doc',
    historyAction: 'Documento registrado no chat',
  },
  {
    tag: 'parcial',
    label: 'Parcial',
    shortLabel: 'Parcial',
    historyAction: 'Complemento parcial registrado',
  },
  {
    tag: 'completo',
    label: 'OK Completo',
    shortLabel: 'OK Completo',
    historyAction: 'Complemento OK completo registrado',
  },
];

export function getChatTagMeta(tag: ClaimChatTag) {
  return (
    CHAT_TAG_OPTIONS.find((item) => item.tag === tag) ?? CHAT_TAG_OPTIONS[0]
  );
}

export function getChatTagTextClass(tag: ClaimChatTag): string {
  switch (tag) {
    case 'novo_pedido':
      return 'text-amber-800';
    case 'documento':
      return 'text-slate-800';
    case 'parcial':
      return 'text-blue-800';
    case 'completo':
      return 'text-emerald-800';
    default:
      return 'text-slate-600';
  }
}

export function formatChatTimestampBR(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}
