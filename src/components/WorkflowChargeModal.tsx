import { useEffect, useState } from 'react';
import { X, Copy, Check, MessageCircle, Mail, Send, CalendarClock, Download } from 'lucide-react';
import type {
  ChargeChannel,
  ChargeTarget,
  ClaimRecord,
  WorkflowAutomationConfig,
  WorkflowStep,
} from '../types/claims';
import { addDaysYmd, buildChargeMessages, formatYmdBR, getTodayYmd } from '../utils/workflowEngine';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';
import { downloadOutlook2019EmlDraft } from '../services/emailHelpers';
import { loadEmlPatternConfig } from '../utils/storage';
import { buildClaimRecordVariables, formatEmlFileName } from '../utils/emlTemplates';

interface WorkflowChargeModalProps {
  isOpen: boolean;
  claim: ClaimRecord | null;
  step: WorkflowStep | null;
  config: WorkflowAutomationConfig;
  onClose: () => void;
  onConfirmCharge: (payload: {
    channel: ChargeChannel;
    target: ChargeTarget;
    messageText: string;
    note: string;
    nextFollowUpDate?: string;
  }) => void;
}

export function WorkflowChargeModal({
  isOpen,
  claim,
  step,
  config,
  onClose,
  onConfirmCharge,
}: WorkflowChargeModalProps) {
  const [target, setTarget] = useState<ChargeTarget>('seguradora');
  const [channel, setChannel] = useState<ChargeChannel>('whatsapp');
  const [whatsappText, setWhatsappText] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [note, setNote] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [copiedField, setCopiedField] = useState<'wa' | 'email' | null>(null);

  useEffect(() => {
    if (!isOpen || !claim) return;
    const defaultTarget: ChargeTarget =
      step?.baseActiveStatus === 'Aguardando cliente' ||
      step?.baseActiveStatus === 'Aguardando documentos'
        ? 'cliente'
        : step?.baseActiveStatus === 'Em reparo'
        ? 'oficina'
        : 'seguradora';
    setTarget(defaultTarget);
    setChannel(defaultTarget === 'seguradora' ? 'email' : 'whatsapp');
    setNote('');

    const generated = buildChargeMessages(claim, step, defaultTarget, config);
    setWhatsappText(generated.whatsappText);
    setEmailSubject(generated.emailSubject);
    setEmailBody(generated.emailBody);

    if (claim.workflow?.indefiniteDeadline.enabled) {
      setNextFollowUpDate(
        addDaysYmd(getTodayYmd(), claim.workflow.indefiniteDeadline.intervalDays || 10)
      );
    } else if (step?.triggerType === 'recurring_parts_chase' || step?.isPartsTracking) {
      setNextFollowUpDate(addDaysYmd(getTodayYmd(), config.autoPartsChaseIntervalDays || 3));
    } else {
      setNextFollowUpDate('');
    }
  }, [isOpen, claim, step, config]);

  if (!isOpen || !claim) return null;

  const currentLinks = buildChargeMessages(claim, step, target, config);
  const dynamicWaUrl = (() => {
    const rawPhone =
      target === 'cliente'
        ? claim.whatsappPhone || claim.clientPhone || ''
        : target === 'oficina'
        ? claim.repairAssistPhone || ''
        : '';
    const digits = rawPhone.replace(/\D/g, '');
    const fullDigits = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
    if (fullDigits.length < 12) return null;
    return `https://wa.me/${fullDigits}?text=${encodeURIComponent(whatsappText)}`;
  })();

  const dynamicMailtoUrl = (() => {
    const recipient =
      target === 'seguradora'
        ? claim.emailRecipient || DEFAULT_CLAIM_OPENING_EMAIL
        : target === 'cliente'
        ? claim.clientEmail || ''
        : '';
    return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(
      emailSubject
    )}&body=${encodeURIComponent(emailBody)}`;
  })();

  const handleCopy = async (text: string, field: 'wa' | 'email') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const messageText =
      channel === 'email'
        ? `Assunto: ${emailSubject}\n\n${emailBody}`
        : channel === 'whatsapp'
        ? whatsappText
        : note;
    onConfirmCharge({
      channel,
      target,
      messageText,
      note,
      nextFollowUpDate: nextFollowUpDate || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base text-slate-900">
              Registrar Cobrança e Mensagem Pronta
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {claim.clientName} · {claim.insurer}
              {claim.insurerClaimNumber ? ` · Sinistro nº ${claim.insurerClaimNumber}` : ''}
              {step ? ` · ${step.title}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-800 rounded-md"
            aria-label="Fechar janela de cobrança"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Target & Channel Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Quem será cobrado
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'seguradora', label: 'Seguradora' },
                    { id: 'cliente', label: 'Cliente' },
                    { id: 'oficina', label: 'Oficina' },
                  ] as Array<{ id: ChargeTarget; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTarget(item.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      target === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Canal do registro
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'whatsapp', label: 'WhatsApp' },
                    { id: 'email', label: 'E-mail' },
                    { id: 'interno', label: 'Interno' },
                  ] as Array<{ id: ChargeChannel; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setChannel(item.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      channel === item.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Ready-to-send WhatsApp Text */}
          {channel === 'whatsapp' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-900">
                  Mensagem pronta para WhatsApp (editável)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(whatsappText, 'wa')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
                  >
                    {copiedField === 'wa' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                  {dynamicWaUrl ? (
                    <a
                      href={dynamicWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Abrir WhatsApp</span>
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      Copie o texto para enviar no WhatsApp da seguradora/contato
                    </span>
                  )}
                </div>
              </div>
              <textarea
                rows={4}
                value={whatsappText}
                onChange={(e) => setWhatsappText(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          )}

          {/* Ready-to-send E-mail Text */}
          {channel === 'email' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-900">
                  Texto pronto para E-mail (editável)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(`Assunto: ${emailSubject}\n\n${emailBody}`, 'email')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
                  >
                    {copiedField === 'email' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar E-mail</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const emlCfg = loadEmlPatternConfig();
                      const recipient =
                        target === 'seguradora'
                          ? claim.emailRecipient || DEFAULT_CLAIM_OPENING_EMAIL
                          : target === 'cliente'
                          ? claim.clientEmail || ''
                          : '';
                      const fileName = formatEmlFileName(
                        emlCfg.fileNamePattern,
                        buildClaimRecordVariables(claim, emlCfg),
                        `Cobranca_${claim.protocol}_Outlook2019.eml`
                      );
                      downloadOutlook2019EmlDraft({
                        to: recipient,
                        subject: emailSubject,
                        bodyText: emailBody,
                        fileName,
                        emlConfig: emlCfg,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-blue-700" />
                    <span>Baixar .eml</span>
                  </button>
                  <a
                    href={dynamicMailtoUrl || currentLinks.mailtoUrl}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded transition-colors whitespace-nowrap"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Abrir no E-mail</span>
                  </a>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Assunto</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Corpo</label>
                <textarea
                  rows={6}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          )}

          {/* Observation & Optional Next Reminder Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-slate-200">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Observação interna da cobrança
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ex: Protocolo de ligação, atendente, retorno prometido..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <CalendarClock className="w-3.5 h-3.5 text-slate-500" />
                  <span>Próximo acompanhamento (opcional)</span>
                </span>
              </label>
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {nextFollowUpDate
                  ? `Reagenda a próxima cobrança para ${formatYmdBR(nextFollowUpDate)}.`
                  : 'Deixe em branco para manter o vencimento atual da etapa.'}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            O histórico de cobranças é permanente e nunca é apagado. O sinistro passará a aparecer na
            fila &ldquo;Sem retorno&rdquo; da Agenda até você registrar o retorno recebido.
          </p>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Registrar Cobrança no Histórico</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
