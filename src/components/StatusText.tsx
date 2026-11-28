import { CheckCircle2, Clock, AlertTriangle, HelpCircle } from 'lucide-react';
import type { BoletoStatus } from '../types/claims';
import type { SlaStatusInfo } from '../utils/storage';

export function BoletoStatusBadge({ status }: { status: BoletoStatus }) {
  if (status === 'Pago') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Boleto Pago</span>
      </span>
    );
  }
  if (status === 'Pendente') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>Boleto Pendente</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
      <span>Boleto Não localizado</span>
    </span>
  );
}

export function SlaStatusText({ sla }: { sla: SlaStatusInfo }) {
  if (sla.state === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 tabular-nums whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{sla.label}</span>
      </span>
    );
  }
  if (sla.state === 'overdue') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 tabular-nums whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>{sla.label}</span>
      </span>
    );
  }
  if (sla.state === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 tabular-nums whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{sla.label}</span>
      </span>
    );
  }
  if (sla.state === 'not_started') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        <span>{sla.label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 tabular-nums whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{sla.label}</span>
    </span>
  );
}
