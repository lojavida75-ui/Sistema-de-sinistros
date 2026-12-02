import { useEffect, useMemo, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Mail,
  Wrench,
  Clock,
  FileText,
  Trash2,
  Download,
  Printer,
  ExternalLink,
  AlertCircle,
  MessageCircle,
  Save,
  Car,
  Plus,
  Edit3,
  CalendarClock,
  CheckCircle2,
  FileUp,
} from 'lucide-react';
import { normalizeAndSplitCoverages } from '../utils/coverageNormalization';
import {
  CLAIM_STAGES,
  PRELIMINARY_CLAIM_STATUSES,
  WHATSAPP_CONTACT_RELATIONS,
  type AddressInfo,
  type AutoDeclarationProfile,
  type AutoInvolvement,
  type BoletoStatus,
  type ClaimEmailRef,
  type ClaimRecord,
  type ClaimStage,
  type EmailProvider,
  type EmlPatternConfig,
  type InsurerRule,
  type LinkedWhatsAppContact,
  type PdfFormTemplate,
  type PolicyTypeDefinition,
  type PreliminaryClaimStatus,
  type RepairShop,
  type ThirdPartyInfo,
  type WorkflowAutomationConfig,
  type WorkshopIndication,
} from '../types/claims';
import { mapRelationToRole } from '../utils/flowIntakeEngine';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';
import {
  cancelFutureAlertsOnFinalize,
  DEFAULT_WORKFLOW_CONFIG,
  getTodayYmd,
  registerInsurerNotice,
  resolveClaimWorkflowSummaryStatus,
} from '../utils/workflowEngine';
import {
  checkPolicyValidity,
  computeSlaStatus,
  formatDateBR,
  formatDateTimeBR,
  loadEmlPatternConfig,
} from '../utils/storage';
import {
  getClaimDisplayCoverage,
  hasNarrowedCoverageDisplay,
} from '../utils/coverageDisplay';
import {
  buildClaimRecordVariables,
  buildOpeningEmailFromConfig,
  formatEmlFileName,
} from '../utils/emlTemplates';
import { BoletoStatusBadge, SlaStatusText } from './StatusText';
import { downloadPdfBytes, generateFilledPdf, printPdfBytes } from '../utils/pdfFiller';
import {
  BUILT_IN_AUTO_DECLARATION_PROFILES,
  buildAutoDeclarationPdfFileName,
  buildAutoDeclarationWhatsAppUrl,
  formatDriverSummary,
  generateAutoDeclarationPdfBytes,
  hasThirdPartyContent,
  normalizeThirdPartiesList,
  renderAutoDeclarationText,
  resolveBestAutoDeclarationProfile,
} from '../utils/autoDeclaration';
import type { OutlookUserSession } from '../services/outlookMail';
import type { CorpMailConfig } from '../services/corporateMail';
import { downloadOutlook2019EmlDraft } from '../services/emailHelpers';
import { ClaimChecklistSection } from './ClaimChecklistSection';
import { ClaimEmailsTab } from './ClaimEmailsTab';
import { ClaimFollowUpSidebar } from './ClaimFollowUpSidebar';
import { ClaimWorkflowTab, getWorkflowStatusTone } from './ClaimWorkflowTab';
import { WorkshopSelectorField } from './WorkshopSelectorField';
import {
  base64ToUint8Array,
  downloadStoredPolicyFile,
  formatPolicyAttachmentName,
  loadStoredPolicyFile,
  saveStoredPolicyFile,
} from '../utils/policyFileStorage';

interface ClaimDetailDrawerProps {
  claim: ClaimRecord | null;
  initialTab?: 'overview' | 'workflow';
  rules: InsurerRule[];
  allClaims?: ClaimRecord[];
  onSaveRules?: (nextRules: InsurerRule[]) => void;
  onNotify?: (msg: string) => void;
  policyTypes?: PolicyTypeDefinition[];
  repairShops?: RepairShop[];
  onQuickCreateShop?: (shop: RepairShop) => void;
  templates: PdfFormTemplate[];
  autoDeclarationProfiles?: AutoDeclarationProfile[];
  workflowConfig?: WorkflowAutomationConfig;
  emlConfig?: EmlPatternConfig;
  workspaceUserEmail: string | null;
  workspaceToken: string | null;
  outlookSession: OutlookUserSession | null;
  corpMailConfig: CorpMailConfig | null;
  onRequireWorkspaceLogin: () => Promise<string | null>;
  onSignInOutlook: () => Promise<OutlookUserSession | null>;
  onClose: () => void;
  onUpdateClaim: (updated: ClaimRecord) => void;
  onDeleteClaim: (claimId: string) => void;
  onDispatchEmailForClaim: (claim: ClaimRecord) => void;
  onEditInFullModal?: (claim: ClaimRecord) => void;
  onLinkEmailToClaim: (claimId: string, emailRef: ClaimEmailRef) => void;
  onUnlinkEmailFromClaim: (claimId: string, emailId: string, provider: EmailProvider) => void;
  onOpenEmailCenter: () => void;
  onOpenWorkflowSettings?: () => void;
}

function formatAddressLine(addr?: AddressInfo): string {
  if (!addr) return '';
  const parts = [
    [addr.logradouro, addr.numero, addr.complemento].filter(Boolean).join(', '),
    addr.bairro,
    [addr.cidade, addr.estado].filter(Boolean).join('/'),
    addr.cep ? `CEP ${addr.cep}` : '',
  ].filter(Boolean);
  return parts.join(' — ');
}

export function ClaimDetailDrawer({
  claim,
  initialTab = 'overview',
  rules,
  allClaims = [],
  onSaveRules,
  onNotify,
  policyTypes,
  repairShops = [],
  onQuickCreateShop,
  templates,
  autoDeclarationProfiles = BUILT_IN_AUTO_DECLARATION_PROFILES,
  workflowConfig = DEFAULT_WORKFLOW_CONFIG,
  emlConfig,
  workspaceUserEmail,
  workspaceToken,
  outlookSession,
  corpMailConfig,
  onRequireWorkspaceLogin,
  onSignInOutlook,
  onClose,
  onUpdateClaim,
  onDeleteClaim,
  onDispatchEmailForClaim,
  onEditInFullModal,
  onLinkEmailToClaim,
  onUnlinkEmailFromClaim,
  onOpenEmailCenter,
  onOpenWorkflowSettings,
}: ClaimDetailDrawerProps) {
  const resolvedEmlConfig = useMemo(() => emlConfig ?? loadEmlPatternConfig(), [emlConfig, claim?.id]);
  const resolvedAutoProfiles = useMemo(
    () =>
      autoDeclarationProfiles && autoDeclarationProfiles.length > 0
        ? autoDeclarationProfiles
        : BUILT_IN_AUTO_DECLARATION_PROFILES,
    [autoDeclarationProfiles]
  );
  const [drawerTab, setDrawerTab] = useState<'overview' | 'workflow' | 'emails' | 'whatsapp' | 'history'>(
    initialTab
  );
  const [mobilePane, setMobilePane] = useState<'details' | 'followup'>('details');
  const [copiedWaContact, setCopiedWaContact] = useState(false);
  const [copiedAutoDecl, setCopiedAutoDecl] = useState(false);
  const [busyAutoDeclPdf, setBusyAutoDeclPdf] = useState<'download' | 'print' | null>(null);
  const [editingAutoDecl, setEditingAutoDecl] = useState(false);
  const [autoDeclDraftText, setAutoDeclDraftText] = useState('');
  const [autoDeclSelectedProfileId, setAutoDeclSelectedProfileId] = useState('');
  const [waSaveFeedback, setWaSaveFeedback] = useState<string | null>(null);
  const [editWaAlias, setEditWaAlias] = useState('');
  const [editWaPhone, setEditWaPhone] = useState('');
  const [editClientPhone, setEditClientPhone] = useState('');
  const [editRelationPreset, setEditRelationPreset] = useState('');
  const [editRelationCustom, setEditRelationCustom] = useState('');
  const [extraWaAlias, setExtraWaAlias] = useState('');
  const [extraWaPhone, setExtraWaPhone] = useState('');
  const [extraWaRelation, setExtraWaRelation] = useState('Terceiro (Auto)');
  const [tpInvolvement, setTpInvolvement] = useState<AutoInvolvement>('segurado');
  const [editInsuredWorkshop, setEditInsuredWorkshop] = useState<WorkshopIndication | undefined>(
    undefined
  );
  const [editThirdParties, setEditThirdParties] = useState<ThirdPartyInfo[]>([{ id: 'tp-1' }]);
  const [activeEditTpIdx, setActiveEditTpIdx] = useState(0);
  const [tpSavedFeedback, setTpSavedFeedback] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [busyTemplateId, setBusyTemplateId] = useState<string | null>(null);
  const [policyDocBusy, setPolicyDocBusy] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showAllForms, setShowAllForms] = useState(false);
  const [showExternalSentForm, setShowExternalSentForm] = useState(false);
  const [extNoticeDate, setExtNoticeDate] = useState(getTodayYmd());
  const [extClaimNumber, setExtClaimNumber] = useState('');
  const [extChannel, setExtChannel] = useState('E-mail enviado fora do sistema');
  const [extAutoDownloadEml, setExtAutoDownloadEml] = useState(true);
  const [extBusy, setExtBusy] = useState(false);

  useEffect(() => {
    setDrawerTab(initialTab);
    setMobilePane('details');
    setShowExternalSentForm(false);
    setExtNoticeDate(getTodayYmd());
    setExtClaimNumber(claim?.insurerClaimNumber ?? '');
    setExtChannel('E-mail enviado fora do sistema');
    setExtAutoDownloadEml(true);
    setExtBusy(false);
    setEditingAutoDecl(false);
    setAutoDeclDraftText('');
    setAutoDeclSelectedProfileId('');
    setCopiedAutoDecl(false);
  }, [claim?.id, claim?.insurerClaimNumber, initialTab]);

  useEffect(() => {
    if (!claim) return;
    setEditWaAlias(claim.whatsappAlias ?? '');
    setEditWaPhone(claim.whatsappPhone ?? '');
    setEditClientPhone(claim.clientPhone ?? '');
    if (claim.whatsappContactRelation) {
      if (WHATSAPP_CONTACT_RELATIONS.includes(claim.whatsappContactRelation)) {
        setEditRelationPreset(claim.whatsappContactRelation);
        setEditRelationCustom('');
      } else {
        setEditRelationPreset('Outro');
        setEditRelationCustom(claim.whatsappContactRelation);
      }
    } else {
      setEditRelationPreset('');
      setEditRelationCustom('');
    }
    setExtraWaAlias('');
    setExtraWaPhone('');
    setExtraWaRelation('Terceiro (Auto)');
    setTpInvolvement(claim.autoInvolvement ?? 'segurado');
    setEditInsuredWorkshop(claim.insuredWorkshop);
    const normalized = normalizeThirdPartiesList(claim.thirdParties, claim.thirdPartyInfo);
    setEditThirdParties(normalized.length > 0 ? normalized : [{ id: 'tp-1' }]);
    setActiveEditTpIdx(0);
    setTpSavedFeedback(false);
    setWaSaveFeedback(null);
  }, [claim]);

  const matchingTemplates = useMemo(() => {
    if (!claim) return [];
    const normInsurer = claim.insurer.trim().toLowerCase();
    return templates.filter(
      (t) =>
        (t.insurer.trim().toLowerCase() === normInsurer ||
          normInsurer.includes(t.insurer.trim().toLowerCase()) ||
          t.insurer.trim().toLowerCase().includes(normInsurer)) &&
        t.policyTypes.includes(claim.policyType)
    );
  }, [claim, templates]);

  if (!claim) return null;

  const sla = computeSlaStatus(claim);
  const validity = checkPolicyValidity(
    claim.occurrenceDate,
    claim.policyVigenciaStart,
    claim.policyVigenciaEnd
  );
  const displayedTemplates = showAllForms ? templates : matchingTemplates;
  const hasBankAccount = Boolean(
    claim.bankAccount &&
      (claim.bankAccount.bankName ||
        claim.bankAccount.bankCode ||
        claim.bankAccount.agency ||
        claim.bankAccount.accountNumber ||
        claim.bankAccount.accountType ||
        claim.bankAccount.holderCpf)
  );

  const handleStageChange = (newStage: ClaimStage) => {
    if (newStage === claim.stage) return;
    const nowIso = new Date().toISOString();
    let updated: ClaimRecord = {
      ...claim,
      stage: newStage,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: `Etapa alterada para "${newStage}"`,
          actor: 'Operador Corretora',
        },
      ],
    };
    if (newStage === 'Pagamento efetivado ou encerrado') {
      updated = cancelFutureAlertsOnFinalize(
        updated,
        'Sinistro movido para Pagamento efetivado ou encerrado'
      );
    }
    onUpdateClaim(updated);
  };

  const handleBoletoChange = (status: BoletoStatus) => {
    if (status === claim.boletoStatus) return;
    const nowIso = new Date().toISOString();
    onUpdateClaim({
      ...claim,
      boletoStatus: status,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: `Status do boleto atualizado para "${status}"`,
          actor: 'Operador Corretora',
        },
      ],
    });
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    const nowIso = new Date().toISOString();
    const cleanNote = noteInput.trim();
    onUpdateClaim({
      ...claim,
      followUpChat: [
        ...(Array.isArray(claim.followUpChat) ? claim.followUpChat : []),
        {
          id: `chat-${Date.now()}`,
          timestamp: nowIso,
          tag: 'acompanhamento',
          message: cleanNote,
          actor: 'Operador Corretora',
        },
      ],
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Registro de acompanhamento',
          detail: cleanNote,
          actor: 'Operador Corretora',
        },
      ],
    });
    setNoteInput('');
  };

  const handleSaveWhatsappContact = (e: React.FormEvent) => {
    e.preventDefault();
    const nextAlias = editWaAlias.trim() || undefined;
    const nextWaPhone = editWaPhone.trim() || undefined;
    const nextRelation =
      (editRelationPreset === 'Outro'
        ? editRelationCustom.trim()
        : editRelationPreset.trim()) || undefined;
    const nextClientPhone = editClientPhone.trim() || nextWaPhone || 'Não informado';
    const nowIso = new Date().toISOString();

    const detailParts = [
      nextAlias ? `Apelido: ${nextAlias}` : null,
      nextRelation ? `Vínculo: ${nextRelation}` : null,
      nextWaPhone ? `WhatsApp: ${nextWaPhone}` : null,
      nextClientPhone !== nextWaPhone ? `Tel. segurado: ${nextClientPhone}` : null,
    ].filter(Boolean);

    onUpdateClaim({
      ...claim,
      clientPhone: nextClientPhone,
      whatsappAlias: nextAlias,
      whatsappPhone: nextWaPhone,
      whatsappContactRelation: nextRelation,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Contato WhatsApp / Apelido atualizado',
          detail: detailParts.join(' · ') || 'Dados limpos',
          actor: 'Operador Corretora',
        },
      ],
    });
    setWaSaveFeedback('Dados salvos e sincronizados com a extensão do WhatsApp.');
    setTimeout(() => setWaSaveFeedback(null), 3200);
  };

  const handlePreliminaryStatusChange = (nextStatus: PreliminaryClaimStatus) => {
    const nowIso = new Date().toISOString();
    onUpdateClaim({
      ...claim,
      preliminaryStatus: nextStatus,
      isPreliminary: nextStatus !== 'Sinistro aberto na seguradora',
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: `Status preliminar atualizado para "${nextStatus}"`,
          actor: 'Operador Corretora',
        },
      ],
    });
  };

  const handleSaveThirdPartyAuto = () => {
    const nowIso = new Date().toISOString();
    const cleanedThirds: ThirdPartyInfo[] =
      tpInvolvement === 'segurado'
        ? []
        : editThirdParties
            .map((tp, idx) => ({
              id: tp.id || `tp-${idx + 1}`,
              name: tp.name?.trim() || undefined,
              documentId: tp.documentId?.trim() || undefined,
              phone: tp.phone?.trim() || undefined,
              vehicleModel: tp.vehicleModel?.trim() || undefined,
              vehiclePlate: tp.vehiclePlate?.trim().toUpperCase() || undefined,
              workshop: tp.workshop?.shopId ? tp.workshop : undefined,
              notes: tp.notes?.trim() || undefined,
            }))
            .filter((tp) => hasThirdPartyContent(tp));

    const existingLinked = Array.isArray(claim.linkedWhatsappContacts)
      ? [...claim.linkedWhatsappContacts]
      : [];

    for (const tp of cleanedThirds) {
      if (
        tp.phone &&
        !existingLinked.some(
          (c) =>
            c.phone.replace(/\D/g, '').slice(-8) === tp.phone!.replace(/\D/g, '').slice(-8)
        )
      ) {
        existingLinked.push({
          id: `wa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          phone: tp.phone,
          alias: tp.name || 'Terceiro (Auto)',
          relation: 'Terceiro (Auto)',
          role: 'terceiro',
          linkedAt: nowIso,
        });
      }
    }

    const nextInsuredWorkshop =
      tpInvolvement !== 'terceiro' && editInsuredWorkshop?.shopId
        ? editInsuredWorkshop
        : undefined;

    const detailParts = [
      `Envolvimento: ${tpInvolvement}`,
      nextInsuredWorkshop ? `Oficina Segurado: ${nextInsuredWorkshop.shopName}` : '',
      cleanedThirds.length > 0
        ? `Terceiros (${cleanedThirds.length}): ${cleanedThirds
            .map(
              (tp, idx) =>
                [
                  cleanedThirds.length > 1 ? `T${idx + 1}` : '',
                  tp.name || tp.vehiclePlate || 'Sem nome',
                  tp.workshop?.shopName ? `Oficina: ${tp.workshop.shopName}` : '',
                ]
                  .filter(Boolean)
                  .join(' - ')
            )
            .join('; ')}`
        : '',
    ].filter(Boolean);

    onUpdateClaim({
      ...claim,
      autoInvolvement: tpInvolvement,
      insuredWorkshop: nextInsuredWorkshop,
      thirdPartyInfo: cleanedThirds[0],
      thirdParties: cleanedThirds.length > 0 ? cleanedThirds : undefined,
      linkedWhatsappContacts: existingLinked.length > 0 ? existingLinked : claim.linkedWhatsappContacts,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Dados de Automóvel / Oficinas e Terceiros atualizados',
          detail: detailParts.join(' · '),
          actor: 'Operador Corretora',
        },
      ],
    });
    setTpSavedFeedback(true);
    setTimeout(() => setTpSavedFeedback(false), 2200);
  };

  const handleAddLinkedWhatsapp = () => {
    const cleanPhone = extraWaPhone.trim();
    const cleanAlias = extraWaAlias.trim();
    if (!cleanPhone && !cleanAlias) return;
    const nowIso = new Date().toISOString();
    const nextItem: LinkedWhatsAppContact = {
      id: `wa-${Date.now()}`,
      phone: cleanPhone,
      alias: cleanAlias || cleanPhone,
      relation: extraWaRelation,
      role: mapRelationToRole(extraWaRelation),
      linkedAt: nowIso,
    };
    const nextList = [...(claim.linkedWhatsappContacts ?? []), nextItem];
    onUpdateClaim({
      ...claim,
      linkedWhatsappContacts: nextList,
      history: [
        ...claim.history,
        {
          id: `h-${Date.now()}`,
          timestamp: nowIso,
          action: 'Novo contato de WhatsApp vinculado ao sinistro',
          detail: `${nextItem.alias} (${nextItem.relation})${nextItem.phone ? ` · ${nextItem.phone}` : ''}`,
          actor: 'Operador Corretora',
        },
      ],
    });
    setExtraWaAlias('');
    setExtraWaPhone('');
    setWaSaveFeedback('Novo WhatsApp vinculado e sincronizado com a extensão.');
  };

  const handleRemoveLinkedWhatsapp = (id: string) => {
    const nextList = (claim.linkedWhatsappContacts ?? []).filter((c) => c.id !== id);
    onUpdateClaim({
      ...claim,
      linkedWhatsappContacts: nextList,
    });
  };

  const handleCopyWhatsappContact = async () => {
    const label = [
      editWaAlias.trim() || claim.clientName,
      editRelationPreset === 'Outro'
        ? editRelationCustom.trim()
        : editRelationPreset.trim(),
      editWaPhone.trim() || editClientPhone.trim(),
    ]
      .filter(Boolean)
      .join(' · ');
    try {
      await navigator.clipboard.writeText(label);
      setCopiedWaContact(true);
      setTimeout(() => setCopiedWaContact(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const rawWaDigits = (editWaPhone || claim.whatsappPhone || claim.clientPhone || '').replace(
    /\D/g,
    ''
  );
  const waDirectLink =
    rawWaDigits.length >= 10
      ? `https://wa.me/${
          rawWaDigits.length === 10 || rawWaDigits.length === 11
            ? `55${rawWaDigits}`
            : rawWaDigits
        }`
      : null;

  const handleTemplatePdfAction = async (
    tpl: PdfFormTemplate,
    mode: 'download' | 'print'
  ) => {
    setPdfError(null);
    setBusyTemplateId(tpl.id);
    try {
      const bytes = await generateFilledPdf(tpl, claim);
      const safeName = `${tpl.name.replace(/[^\w\d-]+/g, '_')}_${claim.protocol}.pdf`;
      if (mode === 'download') {
        downloadPdfBytes(bytes, safeName);
      } else {
        printPdfBytes(bytes);
      }
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Falha ao gerar formulário PDF.');
    } finally {
      setBusyTemplateId(null);
    }
  };

  const handleDownloadClaimEml = async (target: ClaimRecord) => {
    const displayCoverage = getClaimDisplayCoverage(target);
    const matchedRule =
      rules.find(
        (r) =>
          r.insurer.toLowerCase() === target.insurer.toLowerCase() &&
          r.policyType === target.policyType &&
          !r.applyToAllCoverages &&
          r.coverage.toLowerCase() === displayCoverage.toLowerCase()
      ) ??
      rules.find(
        (r) =>
          r.insurer.toLowerCase() === target.insurer.toLowerCase() &&
          r.policyType === target.policyType &&
          !r.applyToAllCoverages &&
          r.coverage.toLowerCase() === target.coverage.toLowerCase()
      ) ??
      rules.find(
        (r) =>
          r.insurer.toLowerCase() === target.insurer.toLowerCase() &&
          r.policyType === target.policyType &&
          Boolean(r.applyToAllCoverages)
      ) ??
      rules.find(
        (r) =>
          r.insurer.toLowerCase() === target.insurer.toLowerCase() &&
          r.policyType === target.policyType
      ) ??
      rules.find((r) => r.insurer.toLowerCase() === target.insurer.toLowerCase());

    const builtFromPattern = buildOpeningEmailFromConfig(
      {
        protocol: target.protocol,
        insurerClaimNumber: target.insurerClaimNumber,
        insurer: target.insurer,
        clientName: target.clientName,
        clientDocumentId: target.clientDocumentId,
        clientPhone: target.clientPhone,
        whatsappAlias: target.whatsappAlias,
        whatsappPhone: target.whatsappPhone,
        whatsappRelation: target.whatsappContactRelation,
        clientEmail: target.clientEmail,
        policyNumber: target.policyNumber,
        vigenciaStart: target.policyVigenciaStart,
        vigenciaEnd: target.policyVigenciaEnd,
        policyType: target.policyType,
        coverage: displayCoverage,
        officialCoverage: target.coverage,
        vehiclePlate: target.vehiclePlate,
        vehicleModel: target.vehicleModel,
        autoInvolvement: target.autoInvolvement,
        insuredWorkshop: target.insuredWorkshop,
        thirdParties: normalizeThirdPartiesList(target.thirdParties, target.thirdPartyInfo),
        riskAddressText: formatAddressLine(target.riskAddress),
        occurrenceDate: target.occurrenceDate,
        estimatedLoss: target.estimatedLoss,
        occurrenceDescription: target.occurrenceDescription,
        formName: matchedRule?.formName ?? 'Aviso de Sinistro',
        driveFolderPreview: target.driveFolderPath,
        checklist: target.checklist,
        slaDays: target.slaDays,
        stage: target.stage,
      },
      resolvedEmlConfig
    );

    const to = (
      target.emailRecipient ||
      matchedRule?.insurerEmail ||
      DEFAULT_CLAIM_OPENING_EMAIL
    ).trim();
    const subject = (target.emailSubject || builtFromPattern.subject).trim();
    const bodyText = (target.emailBody || builtFromPattern.body).trim();
    const emlFileName = formatEmlFileName(
      resolvedEmlConfig.fileNamePattern,
      buildClaimRecordVariables(target, resolvedEmlConfig),
      builtFromPattern.fileName
    );

    const attachments: Array<{ name: string; mimeType: string; bytes: Uint8Array }> = [];
    for (const tpl of matchingTemplates) {
      try {
        const bytes = await generateFilledPdf(tpl, target);
        attachments.push({
          name: `${tpl.name.slice(0, 45).replace(/[^a-zA-Z0-9-_]/g, '_')}.pdf`,
          mimeType: 'application/pdf',
          bytes,
        });
      } catch {
        // Keep generating EML even if one template fails
      }
    }
    if (target.policyDocument?.fileId) {
      try {
        const loaded = await loadStoredPolicyFile(target.policyDocument.fileId);
        if (loaded?.base64) {
          attachments.push({
            name: formatPolicyAttachmentName(
              loaded.name || target.policyDocument.name,
              target.policyNumber
            ),
            mimeType: loaded.mimeType || target.policyDocument.mimeType || 'application/pdf',
            bytes: base64ToUint8Array(loaded.base64),
          });
        }
      } catch {
        // Keep generating EML even if policy file retrieval fails
      }
    }

    downloadOutlook2019EmlDraft({
      to,
      subject,
      bodyText,
      fileName: emlFileName,
      attachments,
      emlConfig: resolvedEmlConfig,
    });
  };

  const handleDownloadClaimPolicy = async () => {
    if (!claim.policyDocument?.fileId) return;
    setPdfError(null);
    setPolicyDocBusy(true);
    try {
      const ok = await downloadStoredPolicyFile({
        policyDocument: claim.policyDocument,
        fallbackName: formatPolicyAttachmentName(claim.policyDocument.name, claim.policyNumber),
      });
      if (!ok) {
        setPdfError('PDF da apólice não encontrado no armazenamento local ou no servidor.');
      }
    } finally {
      setPolicyDocBusy(false);
    }
  };

  const handleAttachClaimPolicyFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfError(null);
    setPolicyDocBusy(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = reader.result as string;
        const base64 = dataUrl.split(',')[1] ?? '';
        const mimeType =
          file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/pdf');
        const ref = await saveStoredPolicyFile({
          fileId: claim.policyDocument?.fileId,
          name: file.name,
          mimeType,
          base64,
        });
        onUpdateClaim({
          ...claim,
          policyDocument: ref,
          history: [
            ...claim.history,
            {
              id: `h-${Date.now()}`,
              timestamp: new Date().toISOString(),
              action: 'Apólice PDF salva no sistema',
              detail: file.name,
              actor: 'Operador Corretora',
            },
          ],
        });
      } catch (err) {
        setPdfError(err instanceof Error ? err.message : 'Falha ao salvar PDF da apólice.');
      } finally {
        setPolicyDocBusy(false);
        e.target.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={onClose}>
      <div
        className="w-full max-w-2xl lg:max-w-[1140px] bg-white h-full border-l border-slate-200 flex flex-col lg:flex-row shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Switcher (< lg) */}
        <div className="lg:hidden px-4 py-2 border-b border-slate-200 bg-slate-100 flex items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => setMobilePane('details')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                mobilePane === 'details'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Detalhes do Sinistro
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('followup')}
              className={`px-3 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap tabular-nums ${
                mobilePane === 'followup'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pendências &amp; Chat ({claim.followUpChat?.length ?? 0})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-500 hover:text-slate-900 rounded-md"
            aria-label="Fechar detalhes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Always-Visible Left Fixed Column: Pendencies & Follow-up Chat */}
        <div
          className={`${
            mobilePane === 'followup' ? 'flex flex-1 min-h-0' : 'hidden'
          } lg:flex lg:w-[400px] xl:w-[430px] shrink-0 lg:border-r border-slate-200 flex-col h-full overflow-hidden`}
        >
          <ClaimFollowUpSidebar claim={claim} onUpdateClaim={onUpdateClaim} />
        </div>

        {/* Right Column: Existing Claim Details */}
        <div
          className={`${
            mobilePane === 'details' ? 'flex flex-1 min-h-0' : 'hidden'
          } lg:flex flex-1 min-w-0 flex-col h-full overflow-hidden bg-white`}
        >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
              <span>{claim.protocol}</span>
              {claim.insurerClaimNumber && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-slate-800">
                    Sinistro nº {claim.insurerClaimNumber}
                  </span>
                </>
              )}
              <span>·</span>
              <span>Ocorrência {formatDateBR(claim.occurrenceDate)}</span>
            </div>
            <h2 className="font-display font-bold text-lg text-slate-900 mt-0.5">
              {claim.clientName}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {claim.clientPhone}
              {claim.clientDocumentId ? ` · CPF/CNPJ ${claim.clientDocumentId}` : ''}
              {claim.clientEmail ? ` · ${claim.clientEmail}` : ''}
            </p>
            {(claim.whatsappAlias ||
              (claim.whatsappPhone && claim.whatsappPhone !== claim.clientPhone)) && (
              <p className="text-xs text-emerald-800 mt-1">
                WhatsApp: <span className="font-semibold">{claim.whatsappAlias || 'Contato'}</span>
                {claim.whatsappContactRelation ? ` · ${claim.whatsappContactRelation}` : ''}
                {claim.whatsappPhone ? (
                  <span className="font-mono text-[11px]"> · {claim.whatsappPhone}</span>
                ) : null}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hidden lg:inline-flex p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            aria-label="Fechar detalhes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Drawer Tabs */}
        <div className="px-6 py-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setDrawerTab('overview')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              drawerTab === 'overview'
                ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Resumo &amp; Documentos
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('workflow')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              drawerTab === 'workflow'
                ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5 text-blue-700" />
            <span>
              Etapas &amp; Prazos
              {claim.workflow?.activated
                ? ` (${claim.workflow.steps.filter((s) => !s.completedAt && !s.canceledAt && s.dueDate).length})`
                : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('emails')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              drawerTab === 'emails'
                ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-blue-700" />
            <span>E-mails ({claim.linkedEmails?.length ?? 0})</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('whatsapp')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              drawerTab === 'whatsapp'
                ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
            <span>Contato WhatsApp / Apelido</span>
          </button>
          <button
            type="button"
            onClick={() => setDrawerTab('history')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
              drawerTab === 'history'
                ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Histórico ({claim.history.length})
          </button>

          {claim.policyDocument?.fileId ? (
            <button
              type="button"
              disabled={policyDocBusy}
              onClick={() => void handleDownloadClaimPolicy()}
              title={`Baixar ${claim.policyDocument.name}`}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-md whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Download className="w-3 h-3" />
              <span>{policyDocBusy ? 'Baixando...' : 'Baixar Apólice'}</span>
            </button>
          ) : (
            <label className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 hover:border-blue-400 rounded-md cursor-pointer whitespace-nowrap shrink-0">
              <input
                type="file"
                accept="application/pdf"
                onChange={handleAttachClaimPolicyFile}
                className="hidden"
              />
              <FileUp className="w-3 h-3 text-blue-700" />
              <span>Anexar Apólice</span>
            </label>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {drawerTab === 'overview' && (
            <>
              {/* Preliminary Status & Complete Official Opening Bar */}
              <div className="p-3.5 bg-white border border-slate-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Status da Abertura Preliminar (Flow)
                    {claim.insuredLinkStatus === 'pendente' && (
                      <span className="ml-2 text-amber-700 font-semibold">
                        · Vínculo do segurado pendente
                      </span>
                    )}
                  </label>
                  <select
                    value={
                      claim.preliminaryStatus ??
                      (claim.emailSentAt ? 'Sinistro aberto na seguradora' : 'Abertura inicial')
                    }
                    onChange={(e) =>
                      handlePreliminaryStatusChange(e.target.value as PreliminaryClaimStatus)
                    }
                    className="w-full sm:max-w-xs px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded text-slate-900"
                  >
                    {PRELIMINARY_CLAIM_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {onEditInFullModal && (
                  <button
                    type="button"
                    onClick={() => onEditInFullModal(claim)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 self-start sm:self-end"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Completar na Tela Cheia</span>
                  </button>
                )}
              </div>

              {/* Workflow Trigger / Active Automation Shortcut Bar */}
              <div className="p-3.5 bg-white border border-slate-200 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Automação de Etapas &amp; Prazos (pós-aviso à seguradora)
                  </p>
                  {claim.workflow?.activated ? (
                    <p className="text-xs text-slate-700 mt-0.5">
                      <span
                        className={`font-semibold ${getWorkflowStatusTone(
                          resolveClaimWorkflowSummaryStatus(claim, workflowConfig)
                        )}`}
                      >
                        {resolveClaimWorkflowSummaryStatus(claim, workflowConfig)}
                      </span>
                      <span className="text-slate-400"> · </span>
                      <span>Avisado em {formatDateBR(claim.workflow.insurerNotifiedAt)}</span>
                      {claim.insurerClaimNumber ? (
                        <span className="font-mono text-slate-800">
                          {' '}
                          · Nº {claim.insurerClaimNumber}
                        </span>
                      ) : null}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-600 mt-0.5">
                      Cronograma ainda não iniciado. Registre &ldquo;AVISADO À SEGURADORA&rdquo;
                      para criar etapas e alertas automáticos.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerTab('workflow')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <CalendarClock className="w-3.5 h-3.5 text-blue-700" />
                  <span>
                    {claim.workflow?.activated
                      ? 'Abrir Etapas & Prazos'
                      : 'Registrar AVISADO À SEGURADORA'}
                  </span>
                </button>
              </div>

              {/* Stage & SLA & Boleto Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-md">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Etapa do Funil
              </label>
              <select
                value={claim.stage}
                onChange={(e) => handleStageChange(e.target.value as ClaimStage)}
                className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded text-slate-900"
              >
                {CLAIM_STAGES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-500 mb-1">
                Prazo de Acompanhamento ({claim.slaDays}d)
              </span>
              <div className="py-1">
                <SlaStatusText sla={sla} />
                {sla.dueDateBR && (
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Limite: {sla.dueDateBR}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Status do Boleto
              </label>
              <div className="space-y-1">
                <BoletoStatusBadge status={claim.boletoStatus} />
                <select
                  value={claim.boletoStatus}
                  onChange={(e) => handleBoletoChange(e.target.value as BoletoStatus)}
                  className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded text-slate-700"
                >
                  <option value="Pago">Pago</option>
                  <option value="Pendente">Pendente</option>
                  <option value="Não localizado">Não localizado</option>
                </select>
              </div>
            </div>
          </div>

          {/* Pending Email Dispatch CTA */}
          {!claim.emailSentAt && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-md space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-amber-900">
                    E-mail para seguradora ainda não disparado
                  </h3>
                  <p className="text-xs text-amber-800 mt-0.5">
                    A contagem regressiva do prazo ({claim.slaDays} dias) começa após confirmar o
                    envio — pelo sistema ou marcado como enviado fora do sistema.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowExternalSentForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-md whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Já enviei por fora (Ativar Fluxo)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDispatchEmailForClaim(claim)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-md whitespace-nowrap"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Disparar E-mail Agora</span>
                  </button>
                </div>
              </div>

              {showExternalSentForm && (
                <div className="pt-3 border-t border-amber-200/80 space-y-3">
                  <p className="text-xs font-medium text-amber-950">
                    Confirmar envio realizado fora do sistema e ativar automaticamente o cronograma de etapas e prazos na Agenda:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-amber-900 mb-1">
                        Data do aviso / envio
                      </label>
                      <input
                        type="date"
                        value={extNoticeDate}
                        onChange={(e) => setExtNoticeDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-amber-900 mb-1">
                        Nº do sinistro (opcional)
                      </label>
                      <input
                        type="text"
                        value={extClaimNumber}
                        onChange={(e) => setExtClaimNumber(e.target.value)}
                        placeholder="Se já tiver o nº"
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-amber-300 rounded text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-amber-900 mb-1">
                        Canal utilizado
                      </label>
                      <select
                        value={extChannel}
                        onChange={(e) => setExtChannel(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-300 rounded text-slate-900"
                      >
                        <option value="E-mail enviado fora do sistema">
                          E-mail externo (Gmail / Outlook)
                        </option>
                        <option value="Portal da seguradora">Portal da seguradora</option>
                        <option value="WhatsApp / Telefone da seguradora">
                          WhatsApp / Telefone
                        </option>
                      </select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={extAutoDownloadEml}
                      onChange={(e) => setExtAutoDownloadEml(e.target.checked)}
                      className="rounded border-amber-300"
                    />
                    <span>
                      <strong>Baixar automaticamente o arquivo .eml</strong> (com formulários PDF anexados) ao confirmar
                    </span>
                  </label>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={extBusy}
                      onClick={() => setShowExternalSentForm(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={extBusy}
                      onClick={async () => {
                        setExtBusy(true);
                        try {
                          if (extAutoDownloadEml) {
                            await handleDownloadClaimEml(claim);
                          }
                          const updated = registerInsurerNotice(
                            claim,
                            {
                              noticeDate: extNoticeDate || getTodayYmd(),
                              insurerClaimNumber: extClaimNumber,
                              externalEmailSent: true,
                              externalEmailChannel: extChannel,
                              policyTypes,
                            },
                            workflowConfig
                          );
                          onUpdateClaim(updated);
                          setShowExternalSentForm(false);
                          setDrawerTab('workflow');
                        } finally {
                          setExtBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{extBusy ? 'Gerando .eml...' : 'Confirmar e Ativar Fluxo'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Policy & Folder Summary */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Dados da Apólice e Pasta</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs border border-slate-200 rounded-md p-4 bg-white">
              <div>
                <span className="text-slate-500">Seguradora / Ramo:</span>
                <p className="font-medium text-slate-900 mt-0.5">
                  {claim.insurer} · {claim.policyType}
                </p>
              </div>
              <div>
                <span className="text-slate-500">Cobertura Aberta:</span>
                <p className="font-medium text-slate-900 mt-0.5">
                  {getClaimDisplayCoverage(claim)}
                </p>
                {hasNarrowedCoverageDisplay(claim) && (
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    Apólice: {claim.coverage}
                  </p>
                )}
              </div>
              <div>
                <span className="text-slate-500">Apólice:</span>
                <p className="font-mono text-slate-900 mt-0.5">{claim.policyNumber}</p>
              </div>
              <div>
                <span className="text-slate-500">Vigência:</span>
                <p
                  className={`font-mono mt-0.5 ${
                    !validity.valid ? 'text-red-700 font-semibold' : 'text-slate-900'
                  }`}
                >
                  {formatDateBR(claim.policyVigenciaStart)} a {formatDateBR(claim.policyVigenciaEnd)}
                  {validity.reason === 'expired'
                    ? ' (Vencida na ocorrência)'
                    : validity.reason === 'not_started'
                      ? ' (Anterior ao início)'
                      : ''}
                </p>
              </div>
              {claim.paymentMethod && (
                <div>
                  <span className="text-slate-500">Forma de Pagamento:</span>
                  <p className="font-medium text-slate-900 mt-0.5">{claim.paymentMethod}</p>
                </div>
              )}
              {(claim.vehicleModel || claim.vehiclePlate) && (
                <div>
                  <span className="text-slate-500">Veículo / Placa:</span>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5">
                    {[claim.vehicleModel, claim.vehiclePlate].filter(Boolean).join(' · ')}
                  </p>
                </div>
              )}
              {claim.policyType === 'Auto' && (claim.occurrenceTime || claim.occurrenceLocation || claim.occurrenceCity) && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Local / Horário do Acidente:</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {[
                      claim.occurrenceTime ? `Por volta das ${claim.occurrenceTime}` : '',
                      claim.occurrenceLocation,
                      claim.occurrenceCity,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}
              {claim.policyType === 'Auto' && claim.driverInfo && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Condutor no Acidente:</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {formatDriverSummary(claim.driverInfo, claim.clientName)}
                  </p>
                </div>
              )}
              {claim.policyType === 'Auto' && claim.identifiedDamages && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500">Danos Identificados:</span>
                  <p className="text-slate-800 mt-0.5">{claim.identifiedDamages}</p>
                </div>
              )}
              <div>
                <span className="text-slate-500">Formulário Vinculado:</span>
                <p className="font-medium text-slate-900 mt-0.5 flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>{claim.formName}</span>
                </p>
              </div>
              {claim.riskAddress && formatAddressLine(claim.riskAddress) && (
                <div className="sm:col-span-2 pt-1 border-t border-slate-100">
                  <span className="text-slate-500">Local de Risco:</span>
                  <p className="font-medium text-slate-900 mt-0.5">
                    {formatAddressLine(claim.riskAddress)}
                  </p>
                </div>
              )}
              {hasBankAccount && claim.bankAccount && (
                <div className="sm:col-span-2 pt-1 border-t border-slate-100">
                  <span className="text-slate-500">Dados Bancários para Indenização:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 mt-1 text-slate-900">
                    <p>
                      <span className="text-slate-500">Banco: </span>
                      <span className="font-medium">
                        {claim.bankAccount.bankName || '—'}
                        {claim.bankAccount.bankCode ? ` (${claim.bankAccount.bankCode})` : ''}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-500">Tipo: </span>
                      <span className="font-medium">
                        {claim.bankAccount.accountType === 'corrente'
                          ? 'Conta-Corrente'
                          : claim.bankAccount.accountType === 'poupanca'
                            ? 'Conta Poupança'
                            : '—'}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-500">Agência: </span>
                      <span className="font-mono font-medium">
                        {claim.bankAccount.agency || '—'}
                        {claim.bankAccount.agencyDigit ? `-${claim.bankAccount.agencyDigit}` : ''}
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-500">Conta: </span>
                      <span className="font-mono font-medium">
                        {claim.bankAccount.accountNumber || '—'}
                        {claim.bankAccount.accountDigit ? `-${claim.bankAccount.accountDigit}` : ''}
                      </span>
                    </p>
                    {(claim.bankAccount.holderCpf || claim.clientDocumentId) && (
                      <p className="sm:col-span-2">
                        <span className="text-slate-500">CPF Titular: </span>
                        <span className="font-mono font-medium">
                          {claim.bankAccount.holderCpf || claim.clientDocumentId}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              )}
              {claim.contractedCoverages && claim.contractedCoverages.length > 0 && (
                <div className="sm:col-span-2 pt-1 border-t border-slate-100">
                  <span className="text-slate-500">Coberturas Contratadas:</span>
                  <p className="text-slate-800 mt-0.5 leading-relaxed">
                    {normalizeAndSplitCoverages(
                      claim.contractedCoverages,
                      claim.contractedCoverageDetails
                    )
                      .entries.map((entry) =>
                        entry.detail ? `${entry.name} (${entry.detail})` : entry.name
                      )
                      .join(' · ')}
                  </p>
                </div>
              )}
            </div>

            {/* Declaração de Sinistro Automotivo (Auto claims) */}
            {claim.policyType === 'Auto' && (() => {
              const matchedAutoProf = resolveBestAutoDeclarationProfile({
                profiles: resolvedAutoProfiles,
                preferredProfileId: autoDeclSelectedProfileId || claim.autoDeclaration?.profileId,
                insurer: claim.insurer,
                involvement: claim.autoInvolvement,
                driverIsDifferent: Boolean(claim.driverInfo && !claim.driverInfo.isInsured),
                coverage: claim.coverage,
              });
              const defaultRendered = renderAutoDeclarationText(matchedAutoProf, {
                clientName: claim.clientName,
                clientDocumentId: claim.clientDocumentId,
                occurrenceDate: claim.occurrenceDate,
                occurrenceTime: claim.occurrenceTime,
                occurrenceLocation: claim.occurrenceLocation,
                occurrenceCity: claim.occurrenceCity,
                vehicleModel: claim.vehicleModel,
                vehiclePlate: claim.vehiclePlate,
                occurrenceDescription: claim.occurrenceDescription,
                identifiedDamages: claim.identifiedDamages,
                autoInvolvement: claim.autoInvolvement,
                thirdParties: claim.thirdParties,
                thirdPartyInfo: claim.thirdPartyInfo,
                driverInfo: claim.driverInfo,
                policyNumber: claim.policyNumber,
                insurer: claim.insurer,
              });
              const currentDeclText = editingAutoDecl
                ? autoDeclDraftText
                : claim.autoDeclaration?.renderedText || defaultRendered;

              return (
                <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900">
                        Declaração de Sinistro Automotivo
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {claim.autoDeclaration?.profileName || matchedAutoProf.name}
                        {claim.autoDeclaration?.mode === 'manual' ? ' · Editada manualmente' : ' · Gerada via perfil'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        disabled={busyAutoDeclPdf !== null}
                        onClick={async () => {
                          setBusyAutoDeclPdf('download');
                          try {
                            const bytes = await generateAutoDeclarationPdfBytes(currentDeclText, {
                              protocol: claim.protocol,
                              insurer: claim.insurer,
                              policyNumber: claim.policyNumber,
                              clientName: claim.clientName,
                              clientDocumentId: claim.clientDocumentId,
                              vehiclePlate: claim.vehiclePlate,
                            });
                            downloadPdfBytes(
                              bytes,
                              buildAutoDeclarationPdfFileName({
                                vehiclePlate: claim.vehiclePlate,
                                protocol: claim.protocol,
                                clientName: claim.clientName,
                              })
                            );
                          } finally {
                            setBusyAutoDeclPdf(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded whitespace-nowrap disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{busyAutoDeclPdf === 'download' ? 'Gerando...' : 'PDF'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyAutoDeclPdf !== null}
                        onClick={async () => {
                          setBusyAutoDeclPdf('print');
                          try {
                            const bytes = await generateAutoDeclarationPdfBytes(currentDeclText, {
                              protocol: claim.protocol,
                              insurer: claim.insurer,
                              policyNumber: claim.policyNumber,
                              clientName: claim.clientName,
                              clientDocumentId: claim.clientDocumentId,
                              vehiclePlate: claim.vehiclePlate,
                            });
                            printPdfBytes(bytes);
                          } finally {
                            setBusyAutoDeclPdf(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded whitespace-nowrap disabled:opacity-50"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Imprimir</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(currentDeclText);
                            setCopiedAutoDecl(true);
                            window.setTimeout(() => setCopiedAutoDecl(false), 1800);
                          } catch {}
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded whitespace-nowrap"
                      >
                        {copiedAutoDecl ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedAutoDecl ? 'Copiado' : 'Copiar'}</span>
                      </button>
                      <a
                        href={buildAutoDeclarationWhatsAppUrl(
                          claim.clientPhone || claim.whatsappPhone,
                          currentDeclText
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      {!editingAutoDecl && (
                        <button
                          type="button"
                          onClick={() => {
                            setAutoDeclSelectedProfileId(matchedAutoProf.id);
                            setAutoDeclDraftText(currentDeclText);
                            setEditingAutoDecl(true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {editingAutoDecl ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={autoDeclSelectedProfileId || matchedAutoProf.id}
                          onChange={(e) => {
                            const nextProf = resolvedAutoProfiles.find(
                              (p) => p.id === e.target.value
                            );
                            if (nextProf) {
                              setAutoDeclSelectedProfileId(nextProf.id);
                              setAutoDeclDraftText(
                                renderAutoDeclarationText(nextProf, {
                                  clientName: claim.clientName,
                                  clientDocumentId: claim.clientDocumentId,
                                  occurrenceDate: claim.occurrenceDate,
                                  occurrenceTime: claim.occurrenceTime,
                                  occurrenceLocation: claim.occurrenceLocation,
                                  occurrenceCity: claim.occurrenceCity,
                                  vehicleModel: claim.vehicleModel,
                                  vehiclePlate: claim.vehiclePlate,
                                  occurrenceDescription: claim.occurrenceDescription,
                                  identifiedDamages: claim.identifiedDamages,
                                  autoInvolvement: claim.autoInvolvement,
                                  thirdParties: claim.thirdParties,
                                  thirdPartyInfo: claim.thirdPartyInfo,
                                  driverInfo: claim.driverInfo,
                                  policyNumber: claim.policyNumber,
                                  insurer: claim.insurer,
                                })
                              );
                            }
                          }}
                          className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white text-slate-800"
                        >
                          {resolvedAutoProfiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              Aplicar perfil: {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        rows={11}
                        value={autoDeclDraftText}
                        onChange={(e) => setAutoDeclDraftText(e.target.value)}
                        className="w-full p-3 text-xs leading-relaxed border border-slate-200 rounded bg-white text-slate-800 font-sans"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingAutoDecl(false)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const usedProf =
                              resolvedAutoProfiles.find(
                                (p) => p.id === autoDeclSelectedProfileId
                              ) ?? matchedAutoProf;
                            onUpdateClaim({
                              ...claim,
                              autoDeclaration: {
                                profileId: usedProf.id,
                                profileName: usedProf.name,
                                mode: 'manual',
                                renderedText: autoDeclDraftText,
                                includeInEmail: claim.autoDeclaration?.includeInEmail ?? true,
                                updatedAt: new Date().toISOString(),
                              },
                            });
                            setEditingAutoDecl(false);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Salvar Declaração</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 bg-slate-50 border border-slate-200/80 rounded p-3">
                      {currentDeclText}
                    </pre>
                  )}
                </div>
              );
            })()}

            {/* Official Insurer PDF Forms */}
            <div className="p-4 bg-white border border-slate-200 rounded-md space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-xs font-semibold text-slate-900">
                  Formulários Oficiais Preenchidos
                </h4>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {displayedTemplates.length} modelo(s)
                  </span>
                  {templates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllForms((prev) => !prev)}
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-900 underline"
                    >
                      {showAllForms
                        ? 'Somente compatíveis'
                        : `Ver todos (${templates.length})`}
                    </button>
                  )}
                </div>
              </div>

              {displayedTemplates.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhum modelo PDF oficial compatível com {claim.insurer} ({claim.policyType}).
                  Clique em &ldquo;Ver todos&rdquo; acima ou cadastre em Regras &amp; Seguradoras
                  &rarr; Formulários PDF.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {displayedTemplates.map((tpl) => {
                    const isBusy = busyTemplateId === tpl.id;
                    return (
                      <div
                        key={tpl.id}
                        className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 truncate">{tpl.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {tpl.fields.length} campos mapeados · {tpl.insurer}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTemplatePdfAction(tpl, 'download')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTemplatePdfAction(tpl, 'print')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Imprimir</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Saved Policy PDF row in Acompanhamento */}
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 truncate">
                    Apólice do Segurado (anexada no .eml)
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {claim.policyDocument?.name
                      ? claim.policyDocument.name
                      : 'Nenhuma apólice salva ainda para este sinistro.'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {claim.policyDocument?.fileId && (
                    <button
                      type="button"
                      disabled={policyDocBusy}
                      onClick={() => void handleDownloadClaimPolicy()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{policyDocBusy ? 'Baixando...' : 'Baixar Apólice'}</span>
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0">
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handleAttachClaimPolicyFile}
                      className="hidden"
                    />
                    <FileUp className="w-3.5 h-3.5" />
                    <span>{claim.policyDocument?.fileId ? 'Trocar PDF' : 'Anexar Apólice PDF'}</span>
                  </label>
                </div>
              </div>

              {pdfError && (
                <div className="p-2.5 bg-red-50 border border-red-200 rounded text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{pdfError}</span>
                </div>
              )}
            </div>

            {(claim.emailSentAt ||
              claim.insuredWorkshop ||
              (claim.thirdParties && claim.thirdParties.some((tp) => tp.workshop?.shopName)) ||
              (claim.workshopsNotified && claim.workshopsNotified.length > 0) ||
              claim.workshopNotified) && (
              <div className="text-xs text-slate-600 space-y-1.5">
                {claim.emailSentAt && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-slate-500" />
                      <span>
                        E-mail enviado em <strong>{formatDateTimeBR(claim.emailSentAt)}</strong>
                      </span>
                    </span>
                  </div>
                )}

                {claim.policyType === 'Auto' &&
                  (claim.insuredWorkshop ||
                    claim.thirdParties?.some((tp) => tp.workshop?.shopName) ||
                    (claim.workshopsNotified && claim.workshopsNotified.length > 0) ||
                    claim.workshopNotified) && (
                    <div className="flex flex-col gap-1 pt-1 border-t border-slate-200/70">
                      {claim.insuredWorkshop && (
                        <span className="inline-flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>
                            Oficina indicada (Segurado):{' '}
                            <strong className="text-slate-900">
                              {claim.insuredWorkshop.shopName}
                            </strong>
                            {claim.insuredWorkshop.phone ? ` · ${claim.insuredWorkshop.phone}` : ''}
                          </span>
                        </span>
                      )}
                      {normalizeThirdPartiesList(claim.thirdParties, claim.thirdPartyInfo).map(
                        (tp, idx, arr) =>
                          tp.workshop?.shopName ? (
                            <span
                              key={tp.id ?? `tp-w-${idx}`}
                              className="inline-flex items-center gap-1.5"
                            >
                              <Wrench className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span>
                                Oficina indicada (
                                {arr.length > 1 ? `Terceiro ${idx + 1}` : 'Terceiro'}
                                {tp.vehiclePlate ? ` · ${tp.vehiclePlate}` : ''}):{' '}
                                <strong className="text-slate-900">{tp.workshop.shopName}</strong>
                                {tp.workshop.phone ? ` · ${tp.workshop.phone}` : ''}
                              </span>
                            </span>
                          ) : null
                      )}
                      {claim.workshopsNotified && claim.workshopsNotified.length > 0 ? (
                        <span className="text-[11px] text-slate-500">
                          Oficinas avisadas:{' '}
                          {claim.workshopsNotified
                            .map((w) =>
                              w.targets && w.targets.length > 0
                                ? `${w.shopName} (${w.targets.join(', ')})`
                                : w.shopName
                            )
                            .join(' · ')}
                        </span>
                      ) : claim.workshopNotified ? (
                        <span className="inline-flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                          <span>
                            Oficina avisada:{' '}
                            <strong className="text-slate-900">
                              {claim.workshopNotified.shopName}
                            </strong>
                          </span>
                        </span>
                      ) : null}
                    </div>
                  )}
              </div>
            )}
          </div>

          {/* Unified Interactive Checklist (synced with Checklist Obrigatório) */}
          <ClaimChecklistSection
            claim={claim}
            rules={rules}
            allClaims={allClaims}
            policyTypes={policyTypes}
            onUpdateClaim={onUpdateClaim}
            onSaveRules={onSaveRules}
            onNotify={onNotify}
          />

          {/* Auto Workshops & Multiple Third-Parties Editable Section */}
          {claim.policyType === 'Auto' && (() => {
            const safeList = editThirdParties.length > 0 ? editThirdParties : [{ id: 'tp-1' }];
            const safeIdx = Math.min(activeEditTpIdx, safeList.length - 1);
            const activeTp = safeList[safeIdx] ?? { id: 'tp-1' };

            const updateActiveTp = (patch: Partial<ThirdPartyInfo>) => {
              setEditThirdParties(
                safeList.map((tp, idx) => (idx === safeIdx ? { ...tp, ...patch } : tp))
              );
            };

            const addThirdParty = () => {
              const next = [...safeList, { id: `tp-${Date.now()}-${safeList.length + 1}` }];
              setEditThirdParties(next);
              setActiveEditTpIdx(next.length - 1);
            };

            const removeThirdParty = (idxToRemove: number) => {
              if (safeList.length <= 1) return;
              const next = safeList.filter((_, idx) => idx !== idxToRemove);
              setEditThirdParties(next);
              if (activeEditTpIdx >= next.length) {
                setActiveEditTpIdx(next.length - 1);
              } else if (activeEditTpIdx > idxToRemove) {
                setActiveEditTpIdx(activeEditTpIdx - 1);
              }
            };

            return (
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Car className="w-4 h-4 text-slate-700" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      Automóvel — Oficinas e Terceiros
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 bg-white border border-slate-200 rounded">
                    {(
                      [
                        ['segurado', 'Segurado'],
                        ['terceiro', 'Terceiro'],
                        ['segurado_e_terceiro', 'Ambos'],
                      ] as Array<[AutoInvolvement, string]>
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTpInvolvement(val)}
                        className={`px-2 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                          tpInvolvement === val
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Insured Workshop */}
                {tpInvolvement !== 'terceiro' && (
                  <WorkshopSelectorField
                    label="Oficina Indicada (Segurado)"
                    value={editInsuredWorkshop}
                    onChange={setEditInsuredWorkshop}
                    repairShops={repairShops}
                    insurer={claim.insurer}
                    onQuickCreateShop={onQuickCreateShop}
                    compact
                  />
                )}

                {tpInvolvement !== 'segurado' && (
                  <div className="space-y-2.5 pt-2.5 border-t border-slate-200/80">
                    {/* Compact Tabs for Multiple Third Parties */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 overflow-x-auto">
                        {safeList.map((tp, idx) => {
                          const isActive = idx === safeIdx;
                          const plateShort = tp.vehiclePlate?.trim().toUpperCase();
                          const tabLabel = plateShort
                            ? `Terceiro ${idx + 1} · ${plateShort}`
                            : `Terceiro ${idx + 1}`;
                          return (
                            <div
                              key={tp.id ?? `drawer-tp-${idx}`}
                              className={`inline-flex items-center rounded border transition shrink-0 ${
                                isActive
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => setActiveEditTpIdx(idx)}
                                className="px-2 py-1 text-[11px] font-medium whitespace-nowrap"
                              >
                                {tabLabel}
                              </button>
                              {safeList.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeThirdParty(idx)}
                                  title={`Remover Terceiro ${idx + 1}`}
                                  className={`pr-1.5 pl-0.5 py-1 transition ${
                                    isActive
                                      ? 'text-slate-300 hover:text-white'
                                      : 'text-slate-400 hover:text-red-600'
                                  }`}
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={addThirdParty}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded transition whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Novo</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={activeTp.name ?? ''}
                        onChange={(e) => updateActiveTp({ name: e.target.value })}
                        placeholder="Nome do terceiro"
                        className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900"
                      />
                      <input
                        type="text"
                        value={activeTp.documentId ?? ''}
                        onChange={(e) => updateActiveTp({ documentId: e.target.value })}
                        placeholder="CPF / CNPJ do terceiro"
                        className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-900"
                      />
                      <input
                        type="text"
                        value={activeTp.phone ?? ''}
                        onChange={(e) => updateActiveTp({ phone: e.target.value })}
                        placeholder="WhatsApp / Telefone do terceiro"
                        className="px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded text-slate-900"
                      />
                      <input
                        type="text"
                        value={activeTp.vehiclePlate ?? ''}
                        onChange={(e) =>
                          updateActiveTp({ vehiclePlate: e.target.value.toUpperCase() })
                        }
                        placeholder="Placa do veículo do terceiro"
                        className="px-2.5 py-1.5 text-xs font-mono tabular-nums uppercase bg-white border border-slate-200 rounded text-slate-900"
                      />
                      <input
                        type="text"
                        value={activeTp.vehicleModel ?? ''}
                        onChange={(e) => updateActiveTp({ vehicleModel: e.target.value })}
                        placeholder="Veículo / modelo / cor"
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900"
                      />
                      <div className="sm:col-span-2">
                        <WorkshopSelectorField
                          label={
                            safeList.length > 1
                              ? `Oficina Indicada (Terceiro ${safeIdx + 1})`
                              : 'Oficina Indicada (Terceiro)'
                          }
                          value={activeTp.workshop}
                          onChange={(workshop) => updateActiveTp({ workshop })}
                          repairShops={repairShops}
                          insurer={claim.insurer}
                          onQuickCreateShop={onQuickCreateShop}
                          sameAsWorkshop={
                            tpInvolvement !== 'terceiro' ? editInsuredWorkshop : undefined
                          }
                          compact
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={activeTp.notes ?? ''}
                        onChange={(e) => updateActiveTp({ notes: e.target.value })}
                        placeholder="Descrição / observações sobre o terceiro..."
                        className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-emerald-700 font-medium">
                    {tpSavedFeedback ? 'Dados de oficinas e terceiros salvos.' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveThirdPartyAuto}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded hover:bg-slate-100 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Salvar Dados Auto</span>
                  </button>
                </div>
              </div>
            );
          })()}
            </>
          )}

          {drawerTab === 'whatsapp' && (
            <form onSubmit={handleSaveWhatsappContact} className="space-y-5">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1">
                <h3 className="text-sm font-semibold text-slate-900">
                  Apelido e Contato de Atendimento no WhatsApp
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Use esta aba quando o nome salvo no WhatsApp for um apelido ou quando outra pessoa
                  (familiar, oficina ou terceiro) estiver conduzindo o atendimento em nome de{' '}
                  <strong>{claim.clientName}</strong>. A extensão do Chrome usa estes dados para
                  vincular automaticamente o sinistro à conversa correta.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Apelido / Nome exibido no WhatsApp
                  </label>
                  <input
                    type="text"
                    value={editWaAlias}
                    onChange={(e) => setEditWaAlias(e.target.value)}
                    placeholder="Ex: Veranice vitima nerindo gilioli, Oficina Zé..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Vínculo com o segurado
                  </label>
                  <select
                    aria-label="Vínculo com o segurado"
                    value={editRelationPreset}
                    onChange={(e) => setEditRelationPreset(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Selecionar vínculo...</option>
                    {WHATSAPP_CONTACT_RELATIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                  {editRelationPreset === 'Outro' && (
                    <input
                      type="text"
                      value={editRelationCustom}
                      onChange={(e) => setEditRelationCustom(e.target.value)}
                      placeholder="Descreva o vínculo..."
                      className="w-full mt-2 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp de atendimento
                  </label>
                  <input
                    type="text"
                    value={editWaPhone}
                    onChange={(e) => setEditWaPhone(e.target.value)}
                    placeholder="(46) 99982-4372"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="sm:col-span-2 pt-3 border-t border-slate-200">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone próprio do segurado ({claim.clientName})
                  </label>
                  <input
                    type="text"
                    value={editClientPhone}
                    onChange={(e) => setEditClientPhone(e.target.value)}
                    placeholder="Informe o telefone oficial do segurado (se diferente do WhatsApp)"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              {waSaveFeedback && (
                <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
                  {waSaveFeedback}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyWhatsappContact}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                  >
                    {copiedWaContact ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Contato copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar contato</span>
                      </>
                    )}
                  </button>

                  {waDirectLink && (
                    <a
                      href={waDirectLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Abrir no WhatsApp</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Salvar Contato WhatsApp</span>
                </button>
              </div>

              {/* Multiple WhatsApp Contacts linked to the same claim */}
              <div className="pt-5 border-t border-slate-200 space-y-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Múltiplas Conversas / WhatsApps Vinculados ({claim.linkedWhatsappContacts?.length ?? 0})
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Relacione outros números (terceiro, oficina, cônjuge) a este mesmo sinistro para
                    que a extensão identifique todas as conversas automaticamente.
                  </p>
                </div>

                {(claim.linkedWhatsappContacts ?? []).length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md bg-white">
                    {(claim.linkedWhatsappContacts ?? []).map((lc) => (
                      <div
                        key={lc.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-slate-900">{lc.alias}</span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-600">{lc.relation}</span>
                          {lc.phone && (
                            <>
                              <span className="text-slate-400 mx-1.5">·</span>
                              <span className="font-mono text-slate-700">{lc.phone}</span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveLinkedWhatsapp(lc.id)}
                          className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                          aria-label="Remover contato vinculado"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={extraWaAlias}
                    onChange={(e) => setExtraWaAlias(e.target.value)}
                    placeholder="Nome / apelido (ex.: Terceiro João)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900"
                  />
                  <input
                    type="text"
                    value={extraWaPhone}
                    onChange={(e) => setExtraWaPhone(e.target.value)}
                    placeholder="(45) 99999-0000"
                    className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900"
                  />
                  <div className="flex items-center gap-1.5">
                    <select
                      value={extraWaRelation}
                      onChange={(e) => setExtraWaRelation(e.target.value)}
                      className="flex-1 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900"
                    >
                      {WHATSAPP_CONTACT_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddLinkedWhatsapp}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded hover:bg-blue-700 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Vincular</span>
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {drawerTab === 'emails' && (
            <ClaimEmailsTab
              claim={claim}
              rules={rules}
              emlConfig={resolvedEmlConfig}
              workspaceUserEmail={workspaceUserEmail}
              workspaceToken={workspaceToken}
              outlookSession={outlookSession}
              corpMailConfig={corpMailConfig}
              onRequireWorkspaceLogin={onRequireWorkspaceLogin}
              onSignInOutlook={onSignInOutlook}
              onUpdateClaim={onUpdateClaim}
              onLinkEmailToClaim={onLinkEmailToClaim}
              onUnlinkEmailFromClaim={onUnlinkEmailFromClaim}
              onOpenEmailCenter={() => {
                onClose();
                onOpenEmailCenter();
              }}
            />
          )}

          {drawerTab === 'history' && (
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Histórico de Ações</h3>
              <form onSubmit={handleAddNote} className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Registrar nova ação ou retorno da seguradora..."
                  className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap"
                >
                  Registrar
                </button>
              </form>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-100 bg-white">
                {[...claim.history].reverse().map((entry) => (
                  <div key={entry.id} className="px-3.5 py-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{entry.action}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 shrink-0">
                        <Clock className="w-3 h-3" />
                        {formatDateTimeBR(entry.timestamp)}
                      </span>
                    </div>
                    {entry.detail && <p className="text-slate-600 mt-0.5">{entry.detail}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {drawerTab === 'workflow' && (
            <ClaimWorkflowTab
              claim={claim}
              config={workflowConfig}
              policyTypes={policyTypes}
              onUpdateClaim={onUpdateClaim}
              onOpenWorkflowSettings={onOpenWorkflowSettings}
              onDownloadClaimEml={() => handleDownloadClaimEml(claim)}
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              onDeleteClaim(claim.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 hover:text-red-900"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Excluir sinistro</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
          >
            Fechar
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
