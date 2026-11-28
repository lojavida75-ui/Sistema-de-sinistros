import { useEffect, useMemo, useState } from 'react';
import {
  X,
  AlertTriangle,
  FolderTree,
  FileText,
  CheckSquare,
  Square,
  Mail,
  Wrench,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Send,
  Download,
  Printer,
  FileUp,
  Lock,
  HardDrive,
  MessageCircle,
} from 'lucide-react';
import {
  COVERAGES_BY_TYPE,
  POLICY_TYPES,
  WHATSAPP_CONTACT_RELATIONS,
  type AddressInfo,
  type AutoInvolvement,
  type BankAccountInfo,
  type BoletoStatus,
  type ClaimChecklistItem,
  type ClaimEmailRef,
  type ClaimRecord,
  type ClientRecord,
  type EmailProvider,
  type InsurerRule,
  type LinkedWhatsAppContact,
  type ParsedDocumentResult,
  type PdfFormTemplate,
  type Policy,
  type PolicyType,
  type PreliminaryClaimStatus,
  type RepairShop,
  type ThirdPartyInfo,
  type WorkflowAutomationConfig,
} from '../types/claims';
import {
  DEFAULT_WORKFLOW_CONFIG,
  getTodayYmd,
  registerInsurerNotice,
} from '../utils/workflowEngine';
import {
  buildDriveFolderPath,
  checkPolicyValidity,
  formatDateBR,
  generateProtocol,
  isBrokerCorrespondenceAddress,
  isPolicyExpired,
} from '../utils/storage';
import { BoletoStatusBadge } from './StatusText';
import {
  ALL_INSURER_NAMES,
  DEFAULT_CLAIM_OPENING_EMAIL,
  DILAMAR_INSURERS,
} from '../data/insurers';
import { downloadPdfBytes, generateFilledPdf, printPdfBytes } from '../utils/pdfFiller';
import { createClaimDossierInDrive, sendEmailViaGmail } from '../services/googleWorkspace';
import { sendEmailViaOutlook, type OutlookUserSession } from '../services/outlookMail';
import { sendEmailViaCorpMail, type CorpMailConfig } from '../services/corporateMail';
import { downloadOutlook2019EmlDraft, getEmailProviderLabel } from '../services/emailHelpers';

export interface OpenClaimPrefill {
  clientId?: string;
  name?: string;
  documentId?: string;
  phone?: string;
  email?: string;
  boletoStatus?: BoletoStatus;
  paymentMethod?: string;
  occurrenceDate?: string;
  occurrenceDescription?: string;
  insurer?: string;
  policyNumber?: string;
  policyType?: PolicyType;
  vigenciaStart?: string;
  vigenciaEnd?: string;
  vehiclePlate?: string;
  clientAddress?: AddressInfo;
  riskAddress?: AddressInfo;
  contractedCoverages?: string[];
  policyPdfBase64?: string;
  policyFileName?: string;
  policyMimeType?: string;
  whatsappAlias?: string;
  whatsappPhone?: string;
  whatsappContactRelation?: string;
  fromWhatsApp?: boolean;
  sourceEmail?: ClaimEmailRef;
  existingClaimToDispatch?: ClaimRecord;
  existingClaimToEdit?: ClaimRecord;
  preliminaryStatus?: PreliminaryClaimStatus;
  insuredLinkStatus?: 'confirmado' | 'pendente';
  occurrenceType?: string;
  autoInvolvement?: AutoInvolvement;
  thirdPartyInfo?: ThirdPartyInfo;
  linkedWhatsappContacts?: LinkedWhatsAppContact[];
}

interface OpenClaimModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefill: OpenClaimPrefill | null;
  clients: ClientRecord[];
  rules: InsurerRule[];
  repairShops: RepairShop[];
  templates: PdfFormTemplate[];
  workflowConfig?: WorkflowAutomationConfig;
  workspaceToken: string | null;
  outlookSession: OutlookUserSession | null;
  corpMailConfig: CorpMailConfig | null;
  onRequireWorkspaceLogin: () => Promise<string | null>;
  onSignInOutlook: () => Promise<OutlookUserSession | null>;
  onSaveClaim: (claim: ClaimRecord, isUpdate?: boolean) => void;
}

const EMPTY_ADDRESS: AddressInfo = {
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  estado: '',
  cep: '',
};

const EMPTY_BANK_ACCOUNT: BankAccountInfo = {
  accountType: '',
  bankName: '',
  bankCode: '',
  agency: '',
  agencyDigit: '',
  accountNumber: '',
  accountDigit: '',
  holderCpf: '',
};

const COMMON_BRAZILIAN_BANKS = [
  { code: '001', name: 'Banco do Brasil' },
  { code: '104', name: 'Caixa Econômica Federal' },
  { code: '237', name: 'Bradesco' },
  { code: '341', name: 'Itaú' },
  { code: '033', name: 'Santander' },
  { code: '748', name: 'Sicredi' },
  { code: '756', name: 'Sicoob' },
  { code: '260', name: 'Nubank' },
  { code: '077', name: 'Banco Inter' },
  { code: '041', name: 'Banrisul' },
];

export function OpenClaimModal({
  isOpen,
  onClose,
  prefill,
  clients,
  rules,
  repairShops,
  templates,
  workflowConfig = DEFAULT_WORKFLOW_CONFIG,
  workspaceToken,
  outlookSession,
  corpMailConfig,
  onRequireWorkspaceLogin,
  onSignInOutlook,
  onSaveClaim,
}: OpenClaimModalProps) {
  const isCorpMailReady = Boolean(corpMailConfig?.configured && corpMailConfig?.hasPassword);
  const outlook2019DraftsEnabled = corpMailConfig?.outlook2019DraftsEnabled !== false;
  const todayYMD = new Date().toISOString().slice(0, 10);

  const [step, setStep] = useState<1 | 2>(1);

  // Quick inline policy upload state
  const [policyFileInfo, setPolicyFileInfo] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [inlinePasswordNeeded, setInlinePasswordNeeded] = useState(false);
  const [inlinePdfPassword, setInlinePdfPassword] = useState('');
  const [inlineExtracting, setInlineExtracting] = useState(false);
  const [inlineExtractError, setInlineExtractError] = useState<string | null>(null);
  const [inlineExtractSummary, setInlineExtractSummary] = useState<string | null>(null);

  // Client & Boleto & Bank Account
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientDocumentId, setClientDocumentId] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [whatsappAlias, setWhatsappAlias] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappRelationPreset, setWhatsappRelationPreset] = useState('');
  const [whatsappRelationCustom, setWhatsappRelationCustom] = useState('');
  const [boletoStatus, setBoletoStatus] = useState<BoletoStatus>('Não localizado');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [clientAddress, setClientAddress] = useState<AddressInfo>(EMPTY_ADDRESS);
  const [riskAddress, setRiskAddress] = useState<AddressInfo>(EMPTY_ADDRESS);
  const [bankAccount, setBankAccount] = useState<BankAccountInfo>(EMPTY_BANK_ACCOUNT);

  // Occurrence & Policy
  const [occurrenceDate, setOccurrenceDate] = useState(todayYMD);
  const [estimatedLoss, setEstimatedLoss] = useState('');
  const [occurrenceDescription, setOccurrenceDescription] = useState('');
  const [assistCompany, setAssistCompany] = useState('');
  const [assistContact, setAssistContact] = useState('');
  const [assistPhone, setAssistPhone] = useState('');

  const [selectedPolicyId, setSelectedPolicyId] = useState<string>('');
  const [manualInsurer, setManualInsurer] = useState('Porto Seguro');
  const [manualPolicyNumber, setManualPolicyNumber] = useState('');
  const [manualPolicyType, setManualPolicyType] = useState<PolicyType>('Auto');
  const [manualVigenciaStart, setManualVigenciaStart] = useState(todayYMD);
  const [manualVigenciaEnd, setManualVigenciaEnd] = useState('');
  const [manualPlate, setManualPlate] = useState('');
  const [contractedCoverages, setContractedCoverages] = useState<string[]>([]);

  // Coverage & Checklist
  const [coverage, setCoverage] = useState('');
  const [checklist, setChecklist] = useState<ClaimChecklistItem[]>([]);
  const [showAllCreatedForms, setShowAllCreatedForms] = useState(false);

  // Email Dispatch (Step 2)
  const [emailRecipient, setEmailRecipient] = useState(DEFAULT_CLAIM_OPENING_EMAIL);
  const [emailRecipientManuallyEdited, setEmailRecipientManuallyEdited] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [notifyWorkshop, setNotifyWorkshop] = useState(true);
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [workshopMessage, setWorkshopMessage] = useState('');

  // Workspace Drive / Gmail / Outlook execution
  const [saveToDriveChecked, setSaveToDriveChecked] = useState(true);
  const [sendRealGmailChecked, setSendRealGmailChecked] = useState(false);
  const [emailSendProvider, setEmailSendProvider] = useState<EmailProvider>('gmail');
  const [externalEmailSentChecked, setExternalEmailSentChecked] = useState(false);
  const [externalNoticeDate, setExternalNoticeDate] = useState(getTodayYmd());
  const [externalInsurerClaimNumber, setExternalInsurerClaimNumber] = useState('');
  const [externalEmailChannel, setExternalEmailChannel] = useState(
    'E-mail enviado fora do sistema'
  );
  const [autoDownloadEmlChecked, setAutoDownloadEmlChecked] = useState(true);
  const [confirmWorkspaceDialog, setConfirmWorkspaceDialog] = useState(false);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [pdfActionBusyId, setPdfActionBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setInlineExtractError(null);
    setInlinePasswordNeeded(false);
    setInlinePdfPassword('');
    setConfirmWorkspaceDialog(false);
    setWorkspaceError(null);
    setExternalEmailSentChecked(false);
    setExternalNoticeDate(getTodayYmd());
    setExternalInsurerClaimNumber(
      (prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit)?.insurerClaimNumber ?? ''
    );
    setExternalEmailChannel('E-mail enviado fora do sistema');
    setAutoDownloadEmlChecked(true);
    setEmailRecipientManuallyEdited(false);

    const existingClaim = prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit;
    if (existingClaim) {
      const c = existingClaim;
      if (c.emailRecipient?.trim()) {
        setEmailRecipient(c.emailRecipient.trim());
        setEmailRecipientManuallyEdited(true);
      } else {
        setEmailRecipient(DEFAULT_CLAIM_OPENING_EMAIL);
      }
      setSelectedClientId(clients.some((cl) => cl.id === c.clientId) ? c.clientId : 'custom');
      setClientName(c.clientName);
      setClientDocumentId(c.clientDocumentId ?? '');
      setClientPhone(c.clientPhone);
      setClientEmail(c.clientEmail ?? '');
      setWhatsappAlias(c.whatsappAlias ?? '');
      setWhatsappPhone(c.whatsappPhone ?? '');
      if (c.whatsappContactRelation) {
        if (WHATSAPP_CONTACT_RELATIONS.includes(c.whatsappContactRelation)) {
          setWhatsappRelationPreset(c.whatsappContactRelation);
          setWhatsappRelationCustom('');
        } else {
          setWhatsappRelationPreset('Outro');
          setWhatsappRelationCustom(c.whatsappContactRelation);
        }
      } else {
        setWhatsappRelationPreset('');
        setWhatsappRelationCustom('');
      }
      setBoletoStatus(c.boletoStatus);
      setPaymentMethod(c.paymentMethod ?? '');
      setClientAddress(c.clientAddress ?? EMPTY_ADDRESS);
      setRiskAddress(c.riskAddress ?? EMPTY_ADDRESS);
      setBankAccount(c.bankAccount ?? { ...EMPTY_BANK_ACCOUNT, holderCpf: c.clientDocumentId ?? '' });
      setOccurrenceDate(c.occurrenceDate || todayYMD);
      setEstimatedLoss(c.estimatedLoss ?? '');
      setOccurrenceDescription(c.occurrenceDescription ?? '');
      setAssistCompany(c.repairAssistCompany ?? '');
      setAssistContact(c.repairAssistContact ?? '');
      setAssistPhone(c.repairAssistPhone ?? '');
      setSelectedPolicyId('manual');
      setManualInsurer(c.insurer === 'A definir' ? 'Porto Seguro' : c.insurer);
      setManualPolicyNumber(c.policyNumber === 'A complementar' ? '' : c.policyNumber);
      setManualPolicyType(c.policyType);
      setManualVigenciaStart(c.policyVigenciaStart || todayYMD);
      const fallbackEnd = new Date();
      fallbackEnd.setFullYear(fallbackEnd.getFullYear() + 1);
      setManualVigenciaEnd(c.policyVigenciaEnd || fallbackEnd.toISOString().slice(0, 10));
      setManualPlate(c.vehiclePlate ?? '');
      setContractedCoverages(c.contractedCoverages ?? []);
      setCoverage(c.coverage);
      setChecklist(c.checklist);
      setPolicyFileInfo(null);
      setStep(prefill?.existingClaimToDispatch ? 2 : 1);
      return;
    }

    setStep(1);
    setShowAllCreatedForms(false);
    setEmailSendProvider(
      workspaceToken ? 'gmail' : isCorpMailReady ? 'imap' : outlookSession ? 'outlook' : 'gmail'
    );
    setOccurrenceDate(prefill?.occurrenceDate || todayYMD);
    setEstimatedLoss('');
    setOccurrenceDescription(prefill?.occurrenceDescription ?? '');
    setAssistCompany('');
    setAssistContact('');
    setAssistPhone('');

    if (prefill?.policyPdfBase64 && prefill.policyFileName) {
      setPolicyFileInfo({
        name: prefill.policyFileName,
        mimeType: prefill.policyMimeType || 'application/pdf',
        base64: prefill.policyPdfBase64,
      });
    } else {
      setPolicyFileInfo(null);
    }

    const incomingWaAlias = (prefill?.whatsappAlias ?? '').trim();
    const incomingWaPhone = (prefill?.whatsappPhone ?? '').trim();
    const incomingWaRelation = (prefill?.whatsappContactRelation ?? '').trim();
    setWhatsappAlias(incomingWaAlias);
    setWhatsappPhone(incomingWaPhone);
    if (incomingWaRelation) {
      if (WHATSAPP_CONTACT_RELATIONS.includes(incomingWaRelation)) {
        setWhatsappRelationPreset(incomingWaRelation);
        setWhatsappRelationCustom('');
      } else {
        setWhatsappRelationPreset('Outro');
        setWhatsappRelationCustom(incomingWaRelation);
      }
    } else {
      setWhatsappRelationPreset('');
      setWhatsappRelationCustom('');
    }

    // If prefill already carries extracted policy data (from PdfReaderView)
    if (prefill?.policyNumber || prefill?.contractedCoverages?.length) {
      setSelectedClientId('custom');
      setClientName(prefill.name ?? '');
      setClientDocumentId(prefill.documentId ?? '');
      setClientPhone(prefill.phone ?? '');
      setClientEmail(prefill.email ?? '');
      setBoletoStatus(prefill.boletoStatus ?? 'Não localizado');
      setPaymentMethod(prefill.paymentMethod ?? '');
      const safeClientAddr =
        prefill.clientAddress && !isBrokerCorrespondenceAddress(prefill.clientAddress)
          ? prefill.clientAddress
          : EMPTY_ADDRESS;
      const safeRiskAddr =
        prefill.riskAddress && !isBrokerCorrespondenceAddress(prefill.riskAddress)
          ? prefill.riskAddress
          : safeClientAddr;
      setClientAddress(safeClientAddr.logradouro ? safeClientAddr : safeRiskAddr);
      setRiskAddress(safeRiskAddr);
      setBankAccount({ ...EMPTY_BANK_ACCOUNT, holderCpf: prefill.documentId ?? '' });
      setSelectedPolicyId('manual');
      setManualInsurer(prefill.insurer || 'Seguros Unimed');
      setManualPolicyNumber(prefill.policyNumber || '');
      setManualPolicyType(prefill.policyType || 'Residencial');
      setManualVigenciaStart(prefill.vigenciaStart || todayYMD);
      setManualVigenciaEnd(prefill.vigenciaEnd || todayYMD);
      setManualPlate(prefill.vehiclePlate || '');
      setContractedCoverages(prefill.contractedCoverages ?? []);
      return;
    }

    const normalizePhoneDigits = (p?: string) => {
      const digits = (p ?? '').replace(/\D/g, '');
      return digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
    };
    const prefillPhoneDigits = normalizePhoneDigits(prefill?.phone || incomingWaPhone);
    const lookupName = (prefill?.name || incomingWaAlias).trim().toLowerCase();

    const matchedClient =
      (prefill?.clientId && clients.find((c) => c.id === prefill.clientId)) ||
      ((lookupName || prefillPhoneDigits) &&
        clients.find((c) => {
          const nameMatch = Boolean(lookupName) && c.name.toLowerCase() === lookupName;
          const clientPhoneDigits = normalizePhoneDigits(c.phone);
          const phoneMatch =
            Boolean(prefillPhoneDigits) &&
            Boolean(clientPhoneDigits) &&
            (clientPhoneDigits === prefillPhoneDigits ||
              clientPhoneDigits.endsWith(prefillPhoneDigits) ||
              prefillPhoneDigits.endsWith(clientPhoneDigits));
          return nameMatch || phoneMatch;
        }));

    if (matchedClient) {
      setSelectedClientId(matchedClient.id);
      setClientName(matchedClient.name);
      setClientDocumentId(matchedClient.documentId ?? '');
      setClientPhone(matchedClient.phone);
      setClientEmail(matchedClient.email);
      setBoletoStatus(prefill?.boletoStatus ?? matchedClient.boletoStatus);
      setPaymentMethod('');
      setClientAddress(matchedClient.address ?? EMPTY_ADDRESS);
      setBankAccount(
        matchedClient.bankAccount ?? {
          ...EMPTY_BANK_ACCOUNT,
          holderCpf: matchedClient.documentId ?? '',
        }
      );
      const firstPolicy = matchedClient.policies[0];
      if (firstPolicy) {
        setSelectedPolicyId(firstPolicy.id);
        setRiskAddress(firstPolicy.riskAddress ?? matchedClient.address ?? EMPTY_ADDRESS);
        setContractedCoverages(firstPolicy.contractedCoverages ?? []);
      } else {
        setSelectedPolicyId('manual');
        setRiskAddress(matchedClient.address ?? EMPTY_ADDRESS);
        setContractedCoverages([]);
      }
    } else {
      setSelectedClientId('custom');
      setClientName(prefill?.name ?? '');
      setClientDocumentId(prefill?.documentId ?? '');
      setClientPhone(prefill?.phone ?? '');
      setClientEmail(prefill?.email ?? '');
      setBoletoStatus(prefill?.boletoStatus ?? 'Não localizado');
      setPaymentMethod('');
      setClientAddress(EMPTY_ADDRESS);
      setRiskAddress(EMPTY_ADDRESS);
      setBankAccount({ ...EMPTY_BANK_ACCOUNT, holderCpf: prefill?.documentId ?? '' });
      setSelectedPolicyId('manual');
      setManualInsurer(prefill?.insurer || 'Porto Seguro');
      setManualPolicyNumber(prefill?.policyNumber || '');
      setManualPolicyType(prefill?.policyType || 'Auto');
      setManualVigenciaStart(prefill?.vigenciaStart || todayYMD);
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      setManualVigenciaEnd(prefill?.vigenciaEnd || nextYear.toISOString().slice(0, 10));
      setManualPlate(prefill?.vehiclePlate || '');
      setContractedCoverages([]);
    }
  }, [isOpen, prefill, clients, todayYMD]);

  const activeClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId),
    [clients, selectedClientId]
  );

  const selectedPolicy: Policy | null = useMemo(() => {
    if (!activeClient || selectedPolicyId === 'manual') return null;
    return activeClient.policies.find((p) => p.id === selectedPolicyId) ?? null;
  }, [activeClient, selectedPolicyId]);

  const effectiveInsurer = selectedPolicy ? selectedPolicy.insurer : manualInsurer;
  const effectivePolicyType: PolicyType = selectedPolicy
    ? selectedPolicy.type
    : manualPolicyType;
  const effectivePolicyNumber = selectedPolicy
    ? selectedPolicy.policyNumber
    : manualPolicyNumber || 'A confirmar';
  const effectiveVigenciaStart = selectedPolicy
    ? selectedPolicy.vigenciaStart
    : manualVigenciaStart;
  const effectiveVigenciaEnd = selectedPolicy
    ? selectedPolicy.vigenciaEnd
    : manualVigenciaEnd;
  const effectivePlate = selectedPolicy ? selectedPolicy.plate ?? '' : manualPlate;

  const validityCheck = checkPolicyValidity(
    occurrenceDate,
    effectiveVigenciaStart,
    effectiveVigenciaEnd
  );
  const isOutOfValidity = !validityCheck.valid;
  const isBoletoUnpaid = boletoStatus !== 'Pago';
  const canSavePreliminary = Boolean(clientName.trim() || whatsappAlias.trim());
  const canOpenClaim = Boolean(clientName.trim()) && !isOutOfValidity && !isBoletoUnpaid;

  // Dynamic coverages: prioritize coverages extracted from the policy PDF!
  const availableCoverages = useMemo(() => {
    if (contractedCoverages.length > 0 && selectedPolicyId === 'manual') {
      return contractedCoverages;
    }
    const base = COVERAGES_BY_TYPE[effectivePolicyType] ?? [];
    const fromRules = rules
      .filter((r) => r.policyType === effectivePolicyType)
      .map((r) => r.coverage);
    return Array.from(new Set([...contractedCoverages, ...base, ...fromRules]));
  }, [effectivePolicyType, rules, contractedCoverages, selectedPolicyId]);

  useEffect(() => {
    if (prefill?.existingClaimToDispatch) return;
    if (!availableCoverages.includes(coverage)) {
      const insurerRule = rules.find(
        (r) => r.insurer === effectiveInsurer && r.policyType === effectivePolicyType
      );
      setCoverage(availableCoverages[0] ?? insurerRule?.coverage ?? '');
    }
  }, [availableCoverages, coverage, effectiveInsurer, effectivePolicyType, rules, prefill]);

  const matchedRule: InsurerRule | undefined = useMemo(() => {
    return (
      rules.find(
        (r) =>
          r.insurer.toLowerCase() === effectiveInsurer.toLowerCase() &&
          r.policyType === effectivePolicyType &&
          r.coverage === coverage
      ) ||
      rules.find(
        (r) =>
          r.insurer.toLowerCase() === effectiveInsurer.toLowerCase() &&
          r.policyType === effectivePolicyType
      )
    );
  }, [rules, effectiveInsurer, effectivePolicyType, coverage]);

  const catalogInsurer = DILAMAR_INSURERS.find(
    (i) => i.name.toLowerCase() === effectiveInsurer.toLowerCase()
  );
  const resolvedSlaDays = matchedRule?.slaDays ?? 5;
  const resolvedFormName =
    matchedRule?.formName ?? `Formulário Padrão ${effectiveInsurer} (${effectivePolicyType})`;
  const resolvedInsurerEmail =
    matchedRule?.insurerEmail?.trim() ||
    catalogInsurer?.defaultEmail ||
    DEFAULT_CLAIM_OPENING_EMAIL;

  useEffect(() => {
    if (prefill?.existingClaimToDispatch) return;
    const baseItems = matchedRule?.checklist ?? [
      'Documento de identificação do segurado (RG/CNH)',
      'Relato descritivo da ocorrência',
      'Fotos ou evidências dos danos',
    ];
    setChecklist(
      baseItems.map((label, idx) => ({
        id: `chk-${idx + 1}`,
        label,
        received: false,
      }))
    );
  }, [matchedRule, coverage, effectivePolicyType, effectiveInsurer, prefill]);

  const driveFolderPreview = useMemo(
    () =>
      buildDriveFolderPath(
        clientName || 'Cliente',
        occurrenceDate,
        effectivePolicyType,
        coverage || 'Cobertura'
      ),
    [clientName, occurrenceDate, effectivePolicyType, coverage]
  );

  const matchingPdfTemplates = useMemo(() => {
    const normInsurer = effectiveInsurer.trim().toLowerCase();
    return templates.filter((t) => {
      const tIns = t.insurer.trim().toLowerCase();
      const insurerMatch =
        tIns === normInsurer ||
        (normInsurer.length >= 4 && (tIns.includes(normInsurer) || normInsurer.includes(tIns)));
      return insurerMatch && t.policyTypes.includes(effectivePolicyType);
    });
  }, [templates, effectiveInsurer, effectivePolicyType]);

  const otherPdfTemplates = useMemo(() => {
    const matchingIds = new Set(matchingPdfTemplates.map((t) => t.id));
    return templates.filter((t) => !matchingIds.has(t.id));
  }, [templates, matchingPdfTemplates]);

  const compatibleShops = useMemo(() => {
    const exact = repairShops.filter((s) => s.insurers.includes(effectiveInsurer));
    return exact.length > 0 ? exact : repairShops;
  }, [repairShops, effectiveInsurer]);

  useEffect(() => {
    if (step !== 2) return;

    const subject = `${clientName || 'Cliente'} - ${effectivePolicyType} / ${coverage} - ${formatDateBR(occurrenceDate)}`;
    const docsListText = checklist
      .map((item, i) => `${i + 1}. [${item.received ? 'OK' : 'Pendente'}] ${item.label}`)
      .join('\n');

    const riskText = riskAddress.logradouro
      ? `${riskAddress.logradouro}, ${riskAddress.numero} - ${riskAddress.bairro} - ${riskAddress.cidade}/${riskAddress.estado}`
      : 'A confirmar';

    const resolvedRelation =
      whatsappRelationPreset === 'Outro'
        ? whatsappRelationCustom.trim()
        : whatsappRelationPreset.trim();
    const primaryContactPhone = clientPhone.trim() || whatsappPhone.trim() || 'Não informado';
    const hasDistinctWaContact = Boolean(
      whatsappAlias.trim() ||
        (whatsappPhone.trim() && whatsappPhone.trim() !== clientPhone.trim())
    );

    const body = [
      `Prezados,`,
      ``,
      `Solicitamos a abertura e protocolo de sinistro conforme os dados abaixo:`,
      ``,
      `• Segurado: ${clientName} (${clientDocumentId || 'CPF/CNPJ a confirmar'})`,
      `• Telefone do Segurado: ${primaryContactPhone}`,
      hasDistinctWaContact
        ? `• Contato WhatsApp (Atendimento): ${whatsappAlias.trim() || 'Contato'}${
            resolvedRelation ? ` (${resolvedRelation})` : ''
          }${whatsappPhone.trim() ? ` — ${whatsappPhone.trim()}` : ''}`
        : null,
      `• E-mail de contato: ${clientEmail || 'monteiro@dilamarseguros.com.br'}`,
      `• Apólice nº: ${effectivePolicyNumber}`,
      `• Vigência: ${formatDateBR(effectiveVigenciaStart)} a ${formatDateBR(effectiveVigenciaEnd)}`,
      `• Ramo / Cobertura: ${effectivePolicyType} — ${coverage}`,
      effectivePolicyType === 'Auto'
        ? `• Placa do Veículo: ${effectivePlate || 'A confirmar'}`
        : `• Local do Risco: ${riskText}`,
      `• Data da Ocorrência: ${formatDateBR(occurrenceDate)}`,
      estimatedLoss ? `• Estimativa de Prejuízos: ${estimatedLoss}` : null,
      occurrenceDescription ? `• Descrição do Fato: ${occurrenceDescription}` : null,
      `• Formulário Vinculado: ${resolvedFormName}`,
      `• Pasta Digital (Drive): ${driveFolderPreview}`,
      ``,
      `Checklist de Documentos Obrigatórios:`,
      docsListText,
      ``,
      `Prazo de retorno/acompanhamento configurado: ${resolvedSlaDays} dias corridos.`,
      ``,
      `Atenciosamente,`,
      `Dilamar Corretora de Seguros`,
    ]
      .filter((line) => line !== null)
      .join('\n');

    if (!emailRecipientManuallyEdited) {
      setEmailRecipient(resolvedInsurerEmail);
    }
    setEmailSubject(subject);
    setEmailBody(body);

    if (effectivePolicyType === 'Auto' && compatibleShops.length > 0) {
      const firstShop = compatibleShops[0];
      setSelectedShopId((prev) => prev || firstShop.id);
      setNotifyWorkshop(true);
    }
  }, [
    step,
    clientName,
    clientDocumentId,
    clientPhone,
    whatsappAlias,
    whatsappPhone,
    whatsappRelationPreset,
    whatsappRelationCustom,
    clientEmail,
    effectivePolicyNumber,
    effectiveVigenciaStart,
    effectiveVigenciaEnd,
    effectivePolicyType,
    effectivePlate,
    riskAddress,
    coverage,
    occurrenceDate,
    estimatedLoss,
    occurrenceDescription,
    resolvedFormName,
    driveFolderPreview,
    checklist,
    resolvedSlaDays,
    resolvedInsurerEmail,
    emailRecipientManuallyEdited,
    compatibleShops,
  ]);

  useEffect(() => {
    if (effectivePolicyType !== 'Auto') return;
    const shop = repairShops.find((s) => s.id === selectedShopId) ?? compatibleShops[0];
    if (!shop) return;
    const contactLine = clientPhone.trim() || whatsappPhone.trim() || 'A informar';
    const extraAttendLine =
      whatsappAlias.trim() || (whatsappPhone.trim() && whatsappPhone.trim() !== clientPhone.trim())
        ? `\n• Contato de Atendimento (WhatsApp): ${whatsappAlias.trim() || 'Contato'}${
            whatsappPhone.trim() ? ` — ${whatsappPhone.trim()}` : ''
          }`
        : '';
    setWorkshopMessage(
      `Olá ${shop.name},\n\nEncaminhamos novo atendimento de sinistro Auto para agendamento de vistoria/reparo:\n• Nome do Cliente: ${clientName}\n• Placa: ${effectivePlate || 'A informar'}\n• Seguradora: ${effectiveInsurer}\n• Contato do Segurado: ${contactLine}${extraAttendLine}\n\nFavor confirmar disponibilidade para recebimento do veículo.`
    );
  }, [
    effectivePolicyType,
    selectedShopId,
    compatibleShops,
    repairShops,
    clientName,
    effectivePlate,
    effectiveInsurer,
    clientPhone,
    whatsappAlias,
    whatsappPhone,
  ]);

  if (!isOpen) return null;

  const applyExtractedPolicy = (data: ParsedDocumentResult, base64?: string, fileName?: string, mimeType?: string) => {
    setSelectedClientId('custom');
    setSelectedPolicyId('manual');
    if (data.nome_segurado) setClientName(data.nome_segurado);
    if (data.cpf_cnpj) {
      setClientDocumentId(data.cpf_cnpj);
      setBankAccount((prev) => ({
        ...prev,
        holderCpf: prev.holderCpf || data.cpf_cnpj,
      }));
    }
    if (data.telefone_segurado && !clientPhone.trim()) {
      setClientPhone(data.telefone_segurado);
    }
    if (
      data.email_segurado &&
      !clientEmail.trim() &&
      !data.email_segurado.toLowerCase().includes('dilamarseguros.com.br') &&
      !data.email_segurado.toLowerCase().includes('santiniseguros.com.br')
    ) {
      setClientEmail(data.email_segurado);
    }
    const safeClientAddr =
      data.endereco_segurado?.logradouro && !isBrokerCorrespondenceAddress(data.endereco_segurado)
        ? data.endereco_segurado
        : undefined;
    const safeRiskAddr =
      data.local_risco?.logradouro && !isBrokerCorrespondenceAddress(data.local_risco)
        ? data.local_risco
        : undefined;

    if (safeRiskAddr) {
      setRiskAddress(safeRiskAddr);
      setClientAddress(safeClientAddr ?? safeRiskAddr);
    } else if (safeClientAddr) {
      setClientAddress(safeClientAddr);
      setRiskAddress(safeClientAddr);
    } else {
      setClientAddress(EMPTY_ADDRESS);
      setRiskAddress(EMPTY_ADDRESS);
    }
    if (data.seguradora) setManualInsurer(data.seguradora);
    if (data.numero_apolice) setManualPolicyNumber(data.numero_apolice);
    if (data.ramo && data.ramo !== 'Outros') setManualPolicyType(data.ramo);
    if (data.vigencia_inicio) setManualVigenciaStart(data.vigencia_inicio);
    if (data.vigencia_fim) setManualVigenciaEnd(data.vigencia_fim);
    if (data.placa_veiculo || data.local_risco?.placa_veiculo) {
      setManualPlate(data.placa_veiculo || data.local_risco?.placa_veiculo || '');
    }
    if (data.forma_pagamento) setPaymentMethod(data.forma_pagamento);
    if (data.coberturas_contratadas?.length) {
      setContractedCoverages(data.coberturas_contratadas);
      setCoverage(data.coberturas_contratadas[0]);
    }
    if (data.status_pagamento === 'pago') setBoletoStatus('Pago');
    else if (data.status_pagamento === 'pendente') setBoletoStatus('Pendente');

    if (base64 && fileName) {
      setPolicyFileInfo({
        name: fileName,
        mimeType: mimeType || 'application/pdf',
        base64,
      });
    }
  };

  const handleInlineFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInlineExtractError(null);
    setInlineExtractSummary(null);
    setInlinePasswordNeeded(false);
    setInlinePdfPassword('');

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1] ?? '';
      const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      setPolicyFileInfo({ name: file.name, mimeType, base64 });

      // Envio único direto: /api/parse-document detecta senha e lê localmente sem IA em <80ms
      await runInlineExtraction(base64, mimeType, file.name);
    };
    reader.readAsDataURL(file);
  };

  const runInlineExtraction = async (
    base64: string,
    mimeType: string,
    fileName: string,
    password?: string
  ) => {
    setInlineExtracting(true);
    setInlineExtractError(null);
    setInlineExtractSummary(null);
    try {
      const res = await fetch('/api/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: base64,
          mimeType,
          fileName,
          password: password || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.code === 'PASSWORD_REQUIRED' || json.code === 'INVALID_PASSWORD') {
          setInlinePasswordNeeded(true);
        }
        throw new Error(json.error || 'Erro ao ler apólice.');
      }
      const data = json.data as ParsedDocumentResult;
      const finalBase64 = json.unlockedBase64 ?? base64;
      applyExtractedPolicy(data, finalBase64, fileName, mimeType);
      setInlinePasswordNeeded(false);
      if (json.meta?.profileLabel) {
        setInlineExtractSummary(
          `${json.meta.profileLabel} · ${json.meta.elapsedMs ?? 0} ms · Sem IA`
        );
      }
    } catch (err) {
      setInlineExtractError(err instanceof Error ? err.message : 'Falha na leitura da apólice.');
    } finally {
      setInlineExtracting(false);
    }
  };

  const hasBankAccountData = Boolean(
    bankAccount.accountType ||
      bankAccount.bankName.trim() ||
      bankAccount.bankCode.trim() ||
      bankAccount.agency.trim() ||
      bankAccount.accountNumber.trim()
  );

  const buildDraftClaimObject = (withEmailSentAt: string | null): ClaimRecord => {
    const existing = prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit;
    const baseProtocol = existing?.protocol ?? generateProtocol();
    const nowIso = new Date().toISOString();

    const resolvedRelation =
      whatsappRelationPreset === 'Outro'
        ? whatsappRelationCustom.trim()
        : whatsappRelationPreset.trim();

    const resolvedPrelimStatus: PreliminaryClaimStatus = withEmailSentAt
      ? 'Sinistro aberto na seguradora'
      : existing?.preliminaryStatus ??
        prefill?.preliminaryStatus ??
        (isBoletoUnpaid ? 'Em preenchimento' : 'Pronto para abertura oficial');

    return {
      id: existing?.id ?? `clm-${Date.now()}`,
      protocol: baseProtocol,
      clientId:
        selectedClientId !== 'custom'
          ? selectedClientId
          : existing?.clientId ?? `cli-${Date.now()}`,
      clientName: clientName.trim() || whatsappAlias.trim() || 'Segurado',
      clientDocumentId: clientDocumentId.trim() || undefined,
      clientPhone: clientPhone.trim() || whatsappPhone.trim() || 'Não informado',
      clientEmail: clientEmail.trim() || undefined,
      whatsappAlias: whatsappAlias.trim() || undefined,
      whatsappPhone: whatsappPhone.trim() || undefined,
      whatsappContactRelation: resolvedRelation || undefined,
      linkedWhatsappContacts:
        existing?.linkedWhatsappContacts ?? prefill?.linkedWhatsappContacts,
      preliminaryStatus: resolvedPrelimStatus,
      isPreliminary: !withEmailSentAt,
      insuredLinkStatus:
        clientName.trim()
          ? 'confirmado'
          : existing?.insuredLinkStatus ?? prefill?.insuredLinkStatus ?? 'pendente',
      occurrenceType: existing?.occurrenceType ?? prefill?.occurrenceType ?? coverage,
      autoInvolvement:
        effectivePolicyType === 'Auto'
          ? existing?.autoInvolvement ?? prefill?.autoInvolvement
          : undefined,
      thirdPartyInfo:
        effectivePolicyType === 'Auto'
          ? existing?.thirdPartyInfo ?? prefill?.thirdPartyInfo
          : undefined,
      clientAddress: clientAddress.logradouro ? clientAddress : undefined,
      riskAddress: riskAddress.logradouro ? riskAddress : undefined,
      bankAccount: hasBankAccountData
        ? {
            ...bankAccount,
            holderCpf: bankAccount.holderCpf.trim() || clientDocumentId.trim(),
          }
        : undefined,
      boletoStatus,
      paymentMethod: paymentMethod || undefined,
      policyId: selectedPolicy?.id ?? existing?.policyId ?? `pol-${Date.now()}`,
      policyNumber: effectivePolicyNumber,
      insurer: effectiveInsurer,
      policyType: effectivePolicyType,
      policyVigenciaStart: effectiveVigenciaStart,
      policyVigenciaEnd: effectiveVigenciaEnd,
      vehiclePlate: effectivePolicyType === 'Auto' ? effectivePlate || undefined : undefined,
      coverage,
      contractedCoverages: contractedCoverages.length ? contractedCoverages : undefined,
      occurrenceDate,
      estimatedLoss: estimatedLoss.trim() || undefined,
      occurrenceCause: existing?.occurrenceCause ?? prefill?.occurrenceType ?? coverage,
      occurrenceDescription: occurrenceDescription.trim() || undefined,
      repairAssistCompany: assistCompany.trim() || undefined,
      repairAssistContact: assistContact.trim() || undefined,
      repairAssistPhone: assistPhone.trim() || undefined,
      stage: withEmailSentAt ? 'Comunicado a cia' : existing?.stage ?? 'Cliente fez pedido',
      slaDays: resolvedSlaDays,
      emailSentAt: withEmailSentAt ?? existing?.emailSentAt ?? null,
      emailRecipient: emailRecipient.trim() || existing?.emailRecipient || resolvedInsurerEmail,
      emailSubject: withEmailSentAt ? emailSubject : existing?.emailSubject,
      emailBody: withEmailSentAt ? emailBody : existing?.emailBody,
      formName: resolvedFormName,
      driveFolderPath: driveFolderPreview,
      driveFolderId: existing?.driveFolderId,
      driveFiles: existing?.driveFiles,
      linkedEmails: existing?.linkedEmails ?? (prefill?.sourceEmail ? [prefill.sourceEmail] : []),
      checklist,
      history: existing
        ? [
            ...existing.history,
            {
              id: `h-${Date.now()}`,
              timestamp: nowIso,
              action: withEmailSentAt
                ? 'Abertura oficial enviada à seguradora'
                : 'Dados do sinistro complementados na tela completa',
              detail: `Boleto: ${boletoStatus} · Status preliminar: ${resolvedPrelimStatus}.`,
              actor: 'Operador Corretora',
            },
          ]
        : [
            {
              id: `h-${Date.now()}`,
              timestamp: nowIso,
              action: prefill?.sourceEmail
                ? `Sinistro aberto a partir de e-mail (${getEmailProviderLabel(prefill.sourceEmail.provider)})`
                : 'Sinistro registrado',
              detail: prefill?.sourceEmail
                ? `E-mail "${prefill.sourceEmail.subject}" vinculado · Boleto: ${boletoStatus}.`
                : `Boleto: ${boletoStatus}.`,
              actor: 'Operador Corretora',
            },
          ],
      createdAt: existing?.createdAt ?? nowIso,
      notes: existing?.notes,
    };
  };

  const handleDownloadOrPrintTemplate = async (
    tpl: PdfFormTemplate,
    mode: 'download' | 'print'
  ) => {
    setPdfActionBusyId(tpl.id);
    try {
      const draftClaim = buildDraftClaimObject(null);
      const bytes = await generateFilledPdf(tpl, draftClaim);
      const safeName = `${tpl.name.replace(/[^a-zA-Z0-9-_]/g, '_')}_${draftClaim.protocol}.pdf`;
      if (mode === 'download') {
        downloadPdfBytes(bytes, safeName);
      } else {
        printPdfBytes(bytes);
      }
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Erro ao gerar PDF preenchido.');
    } finally {
      setPdfActionBusyId(null);
    }
  };

  const handleDownloadOutlook2019DraftWithPdfs = async () => {
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const draftClaim = buildDraftClaimObject(null);
      const pdfAttachments: Array<{ name: string; mimeType: string; bytes: Uint8Array }> = [];
      for (const tpl of matchingPdfTemplates) {
        const bytes = await generateFilledPdf(tpl, draftClaim);
        pdfAttachments.push({
          name: `${tpl.name.slice(0, 45).replace(/[^a-zA-Z0-9-_]/g, '_')}.pdf`,
          mimeType: 'application/pdf',
          bytes,
        });
      }
      downloadOutlook2019EmlDraft({
        to: emailRecipient.trim(),
        subject: emailSubject.trim(),
        bodyText: emailBody.trim(),
        fileName: `Abertura_${draftClaim.protocol}_Outlook2019.eml`,
        attachments: pdfAttachments,
      });
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Erro ao montar rascunho .eml para Outlook 2019.'
      );
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleToggleChecklist = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, received: !item.received } : item))
    );
  };

  const handleSaveInitialStage = () => {
    if (!canSavePreliminary) return;
    const isUpdate = Boolean(prefill?.existingClaimToEdit ?? prefill?.existingClaimToDispatch);
    const claim = buildDraftClaimObject(null);
    onSaveClaim(claim, isUpdate);
    onClose();
  };

  const executeFinalDispatch = async (
    useRealWorkspace: boolean,
    options?: { externalSent?: boolean }
  ) => {
    if (!canOpenClaim) return;
    setWorkspaceError(null);
    const isExternalSent = Boolean(options?.externalSent ?? externalEmailSentChecked);
    const nowIso = new Date().toISOString();
    const resolvedNoticeYmd = externalNoticeDate || getTodayYmd();
    const effectiveSentIso = isExternalSent
      ? resolvedNoticeYmd === getTodayYmd()
        ? nowIso
        : `${resolvedNoticeYmd}T12:00:00.000Z`
      : nowIso;
    const chosenShop =
      effectivePolicyType === 'Auto' && notifyWorkshop
        ? repairShops.find((s) => s.id === selectedShopId)
        : undefined;

    const claim = buildDraftClaimObject(effectiveSentIso);
    const updatedHistory = [...claim.history];
    let generatedPdfAttachments: Array<{ name: string; mimeType: string; bytes: Uint8Array }> | null =
      null;

    const ensurePdfAttachments = async () => {
      if (generatedPdfAttachments) return generatedPdfAttachments;
      const list: Array<{ name: string; mimeType: string; bytes: Uint8Array }> = [];
      for (const tpl of matchingPdfTemplates) {
        const bytes = await generateFilledPdf(tpl, claim);
        list.push({
          name: `${tpl.name.slice(0, 45).replace(/[^a-zA-Z0-9-_]/g, '_')}.pdf`,
          mimeType: 'application/pdf',
          bytes,
        });
      }
      generatedPdfAttachments = list;
      return list;
    };

    if (useRealWorkspace) {
      setWorkspaceBusy(true);
      try {
        const pdfAttachments = await ensurePdfAttachments();

        const shouldSendRealEmail = !isExternalSent && sendRealGmailChecked;
        const needsGoogleToken =
          (saveToDriveChecked && Boolean(workspaceToken)) ||
          (shouldSendRealEmail && emailSendProvider === 'gmail');

        let googleToken = workspaceToken;
        if (needsGoogleToken && !googleToken) {
          googleToken = await onRequireWorkspaceLogin();
        }

        if (saveToDriveChecked && googleToken) {
          const driveAttachments = [...pdfAttachments];
          if (policyFileInfo?.base64) {
            const binary = atob(policyFileInfo.base64);
            const policyBytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) policyBytes[i] = binary.charCodeAt(i);
            driveAttachments.unshift({
              name: policyFileInfo.name,
              mimeType: policyFileInfo.mimeType,
              bytes: policyBytes,
            });
          }

          const dossier = await createClaimDossierInDrive(googleToken, claim, driveAttachments);
          claim.driveFolderId = dossier.folderId;
          claim.driveFiles = dossier.uploadedFiles;
          updatedHistory.push({
            id: `h-${Date.now() + 5}`,
            timestamp: nowIso,
            action: 'Pasta e formulários salvos no Google Drive',
            detail: `${dossier.uploadedFiles.length} arquivo(s) gravado(s) em ${driveFolderPreview}`,
            actor: 'Google Drive',
          });
        }

        if (!isExternalSent && sendRealGmailChecked) {
          if (emailSendProvider === 'gmail') {
            if (!googleToken) {
              throw new Error('Autenticação Google cancelada. Conecte sua conta Gmail ou selecione Outlook.');
            }
            const sent = await sendEmailViaGmail(
              googleToken,
              emailRecipient,
              emailSubject,
              emailBody,
              pdfAttachments
            );
            claim.linkedEmails = [
              ...(claim.linkedEmails ?? []),
              {
                id: sent.id,
                provider: 'gmail',
                threadId: sent.threadId,
                fromName: 'Dilamar Corretora',
                fromEmail: 'Gmail Conectado',
                to: emailRecipient,
                subject: emailSubject,
                snippet: emailBody.slice(0, 200),
                bodyText: emailBody,
                receivedAt: nowIso,
                direction: 'outbound',
                attachments: pdfAttachments.map((a, idx) => ({
                  id: `att-${idx}`,
                  name: a.name,
                  mimeType: a.mimeType,
                  size: a.bytes.byteLength,
                })),
                linkedAt: nowIso,
              },
            ];
            updatedHistory.push({
              id: `h-${Date.now() + 6}`,
              timestamp: nowIso,
              action: `E-mail enviado via Gmail para ${emailRecipient}`,
              detail: `${pdfAttachments.length} formulário(s) oficial(is) anexado(s).`,
              actor: 'Gmail API',
            });
          } else if (emailSendProvider === 'imap') {
            if (!isCorpMailReady) {
              throw new Error(
                'Conta Outlook 2019 / SMTP não configurada. Acesse Configurações → Contas de E-mail.'
              );
            }
            const sent = await sendEmailViaCorpMail({
              to: emailRecipient,
              subject: emailSubject,
              bodyText: emailBody,
              attachments: pdfAttachments,
            });
            claim.linkedEmails = [
              ...(claim.linkedEmails ?? []),
              {
                id: sent.id,
                provider: 'imap',
                fromName: corpMailConfig?.displayName || 'Dilamar Corretora',
                fromEmail: corpMailConfig?.email || 'corretora@dominio.com.br',
                to: emailRecipient,
                subject: emailSubject,
                snippet: emailBody.slice(0, 200),
                bodyText: emailBody,
                receivedAt: nowIso,
                direction: 'outbound',
                attachments: pdfAttachments.map((a, idx) => ({
                  id: `att-${idx}`,
                  name: a.name,
                  mimeType: a.mimeType,
                  size: a.bytes.byteLength,
                })),
                linkedAt: nowIso,
              },
            ];
            updatedHistory.push({
              id: `h-${Date.now() + 6}`,
              timestamp: nowIso,
              action: `E-mail enviado via Outlook 2019 / SMTP para ${emailRecipient}`,
              detail: `${pdfAttachments.length} formulário(s) oficial(is) anexado(s).`,
              actor: 'E-mail Corporativo (SMTP)',
            });
          } else {
            const activeOutlook = outlookSession || (await onSignInOutlook());
            if (!activeOutlook) {
              throw new Error('Autenticação Outlook cancelada. Conecte sua conta Microsoft ou selecione Gmail.');
            }
            const sent = await sendEmailViaOutlook(activeOutlook.sessionToken, {
              to: emailRecipient,
              subject: emailSubject,
              bodyText: emailBody,
              attachments: pdfAttachments,
            });
            claim.linkedEmails = [
              ...(claim.linkedEmails ?? []),
              {
                id: sent.id,
                provider: 'outlook',
                fromName: 'Dilamar Corretora',
                fromEmail: activeOutlook.email,
                to: emailRecipient,
                subject: emailSubject,
                snippet: emailBody.slice(0, 200),
                bodyText: emailBody,
                receivedAt: nowIso,
                direction: 'outbound',
                attachments: pdfAttachments.map((a, idx) => ({
                  id: `att-${idx}`,
                  name: a.name,
                  mimeType: a.mimeType,
                  size: a.bytes.byteLength,
                })),
                linkedAt: nowIso,
              },
            ];
            updatedHistory.push({
              id: `h-${Date.now() + 6}`,
              timestamp: nowIso,
              action: `E-mail enviado via Outlook para ${emailRecipient}`,
              detail: `${pdfAttachments.length} formulário(s) oficial(is) anexado(s).`,
              actor: 'Outlook / Microsoft Graph',
            });
          }
        }
      } catch (err) {
        setWorkspaceBusy(false);
        setWorkspaceError(err instanceof Error ? err.message : 'Erro ao executar envio real.');
        return;
      }
      setWorkspaceBusy(false);
    }

    updatedHistory.push({
      id: `h-${Date.now() + 1}`,
      timestamp: nowIso,
      action: `Sinistro protocolado em Comunicado a cia (${effectiveInsurer})`,
      detail: `Prazo SLA de ${resolvedSlaDays} dias iniciado.`,
      actor: 'Operador Corretora',
    });

    if (chosenShop) {
      claim.workshopNotified = { shopId: chosenShop.id, shopName: chosenShop.name, sentAt: nowIso };
      updatedHistory.push({
        id: `h-${Date.now() + 2}`,
        timestamp: nowIso,
        action: `Aviso enviado para oficina ${chosenShop.name}`,
        detail: `Cliente: ${clientName} · Placa: ${effectivePlate || 'N/A'} · Contato: ${clientPhone}`,
        actor: 'Operador Corretora',
      });
    }

    // Download .eml automatically when not sending directly via system email provider
    const sentThroughSystemEmail = useRealWorkspace && !isExternalSent && sendRealGmailChecked;
    if (!sentThroughSystemEmail && autoDownloadEmlChecked) {
      setWorkspaceBusy(true);
      try {
        const pdfAttachments = await ensurePdfAttachments();
        downloadOutlook2019EmlDraft({
          to: emailRecipient.trim(),
          subject: emailSubject.trim(),
          bodyText: emailBody.trim(),
          fileName: `Abertura_${claim.protocol}_Outlook2019.eml`,
          attachments: pdfAttachments,
        });
      } catch {
        // Fallback without PDFs if PDF generation fails, so the .eml still downloads
        downloadOutlook2019EmlDraft({
          to: emailRecipient.trim(),
          subject: emailSubject.trim(),
          bodyText: emailBody.trim(),
          fileName: `Abertura_${claim.protocol}_Outlook2019.eml`,
        });
      } finally {
        setWorkspaceBusy(false);
      }
    }

    claim.history = updatedHistory;
    const finalClaim = isExternalSent
      ? registerInsurerNotice(
          claim,
          {
            noticeDate: resolvedNoticeYmd,
            insurerClaimNumber: externalInsurerClaimNumber,
            externalEmailSent: true,
            externalEmailChannel,
          },
          workflowConfig
        )
      : claim;
    onSaveClaim(finalClaim, Boolean(prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit));
    onClose();
  };

  const handleConfirmStep2Click = () => {
    if (!canOpenClaim) return;
    const wantsDrive = Boolean(workspaceToken) && saveToDriveChecked;
    const wantsRealEmail =
      !externalEmailSentChecked &&
      sendRealGmailChecked &&
      ((emailSendProvider === 'gmail' && Boolean(workspaceToken)) ||
        (emailSendProvider === 'outlook' && Boolean(outlookSession)) ||
        (emailSendProvider === 'imap' && isCorpMailReady));
    if (wantsDrive || wantsRealEmail) {
      setConfirmWorkspaceDialog(true);
    } else {
      void executeFinalDispatch(false, { externalSent: externalEmailSentChecked });
    }
  };

  const uniqueInsurerNames = Array.from(
    new Set([...ALL_INSURER_NAMES, ...rules.map((r) => r.insurer)])
  ).sort((a, b) => a.localeCompare(b, 'pt-BR'));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="open-claim-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div>
            <h2 id="open-claim-title" className="font-display font-bold text-lg text-slate-900">
              {step === 1
                ? 'Abertura de Sinistro — Apólice, Risco e Regras'
                : 'Formulários Oficiais Preenchidos & Disparo'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Etapa {step} de 2 ·{' '}
              {step === 1
                ? 'Leia uma apólice PDF/foto ou selecione um segurado cadastrado'
                : 'Baixe/imprima os PDFs preenchidos e dispare o comunicado'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
            aria-label="Fechar janela"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {step === 1 ? (
            <>
              {/* Quick Policy PDF / Photo Extractor Bar */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-slate-900">
                      Leitura instantânea de Apólice PDF (sem IA)
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Perfis EZZE e Zurich + leitor local: preenche automaticamente nome, CPF/CNPJ,
                      vigência, local de risco e coberturas.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:border-blue-600 rounded text-xs font-semibold text-slate-800 cursor-pointer whitespace-nowrap shrink-0">
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={handleInlineFileUpload}
                      className="hidden"
                    />
                    <FileUp className="w-3.5 h-3.5 text-blue-700" />
                    <span>
                      {inlineExtracting
                        ? 'Lendo PDF...'
                        : policyFileInfo
                          ? policyFileInfo.name
                          : 'Importar PDF da Apólice'}
                    </span>
                  </label>
                </div>

                {inlineExtractSummary && !inlineExtractError && (
                  <p className="text-[11px] font-medium text-emerald-700">
                    Leitura concluída · {inlineExtractSummary}
                  </p>
                )}

                {inlinePasswordNeeded && policyFileInfo && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                      <span>PDF protegido por senha:</span>
                    </div>
                    <input
                      type="password"
                      value={inlinePdfPassword}
                      onChange={(e) => setInlinePdfPassword(e.target.value)}
                      placeholder="Digite a senha do PDF..."
                      className="flex-1 px-2.5 py-1 text-xs bg-white border border-amber-300 rounded"
                    />
                    <button
                      type="button"
                      disabled={inlineExtracting || !inlinePdfPassword.trim()}
                      onClick={() =>
                        void runInlineExtraction(
                          policyFileInfo.base64,
                          policyFileInfo.mimeType,
                          policyFileInfo.name,
                          inlinePdfPassword
                        )
                      }
                      className="px-3 py-1 text-xs font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 disabled:opacity-50"
                    >
                      Desbloquear e Ler
                    </button>
                  </div>
                )}

                {inlineExtractError && (
                  <p className="text-xs text-red-700">{inlineExtractError}</p>
                )}
              </div>

              {/* WhatsApp Contact / Alias Section (Attendance Contact) */}
              <div className="p-3.5 bg-emerald-50/40 border border-emerald-200/80 rounded-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-xs font-semibold text-slate-900">
                      Contato do WhatsApp (Apelido / Atendimento)
                    </span>
                  </div>
                  {whatsappAlias.trim() && !clientName.trim() && (
                    <button
                      type="button"
                      onClick={() => setClientName(whatsappAlias.trim())}
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-900 underline whitespace-nowrap"
                    >
                      Usar apelido como Nome do Segurado
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Mantém o contato do WhatsApp vinculado à extensão mesmo quando o nome no chat
                  está incompleto ou quando um familiar/oficina faz o atendimento pelo segurado.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Apelido / Nome no WhatsApp
                    </label>
                    <input
                      type="text"
                      value={whatsappAlias}
                      onChange={(e) => setWhatsappAlias(e.target.value)}
                      placeholder="Ex: Veranice (esposa), Oficina Zé..."
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      WhatsApp de atendimento
                    </label>
                    <input
                      type="text"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="(46) 99982-4372"
                      className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Vínculo com o segurado
                    </label>
                    <select
                      aria-label="Vínculo do contato WhatsApp com o segurado"
                      value={whatsappRelationPreset}
                      onChange={(e) => setWhatsappRelationPreset(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                    >
                      <option value="">Selecionar vínculo...</option>
                      {WHATSAPP_CONTACT_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                    {whatsappRelationPreset === 'Outro' && (
                      <input
                        type="text"
                        value={whatsappRelationCustom}
                        onChange={(e) => setWhatsappRelationCustom(e.target.value)}
                        placeholder="Informe o vínculo (ex: vizinho, gerente)..."
                        className="w-full mt-1.5 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Client & Boleto Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-5 border-b border-slate-200">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Segurado (Nome Oficial da Apólice)
                  </label>
                  <select
                    value={selectedClientId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedClientId(val);
                      if (val === 'custom') {
                        setSelectedPolicyId('manual');
                      } else {
                        const found = clients.find((c) => c.id === val);
                        if (found) {
                          setClientName(found.name);
                          setClientDocumentId(found.documentId ?? '');
                          setClientPhone(found.phone);
                          setClientEmail(found.email);
                          setBoletoStatus(found.boletoStatus);
                          setClientAddress(found.address ?? EMPTY_ADDRESS);
                          setBankAccount(
                            found.bankAccount ?? {
                              ...EMPTY_BANK_ACCOUNT,
                              holderCpf: found.documentId ?? '',
                            }
                          );
                          const pol = found.policies[0];
                          setSelectedPolicyId(pol?.id ?? 'manual');
                          setRiskAddress(pol?.riskAddress ?? found.address ?? EMPTY_ADDRESS);
                          setContractedCoverages(pol?.contractedCoverages ?? []);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 mb-2"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                    <option value="custom">+ Novo segurado / apólice importada</option>
                  </select>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Nome completo oficial do segurado"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 mb-1.5"
                  />
                  <input
                    type="text"
                    value={clientDocumentId}
                    onChange={(e) => setClientDocumentId(e.target.value)}
                    placeholder="CPF / CNPJ"
                    className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone do Segurado e E-mail
                  </label>
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder={
                      whatsappPhone.trim()
                        ? 'Opcional (se diferente do WhatsApp)'
                        : '(46) 99982-4372'
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900 mb-2"
                  />
                  <input
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="email@cliente.com.br"
                    className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-700 mb-1.5"
                  />
                  {whatsappPhone.trim() && !clientPhone.trim() && (
                    <p className="text-[11px] text-slate-500">
                      Se deixar vazio, será usado o WhatsApp de atendimento ({whatsappPhone}).
                    </p>
                  )}
                  {paymentMethod && (
                    <p className="text-[11px] text-slate-600">
                      Pagamento apólice: <strong>{paymentMethod}</strong>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data do Sinistro & Status do Boleto
                  </label>
                  <input
                    type="date"
                    value={occurrenceDate}
                    onChange={(e) => setOccurrenceDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900 mb-2"
                  />
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-md">
                    <BoletoStatusBadge status={boletoStatus} />
                    <select
                      aria-label="Status do boleto"
                      value={boletoStatus}
                      onChange={(e) => setBoletoStatus(e.target.value as BoletoStatus)}
                      className="text-xs bg-transparent text-slate-700 font-medium focus:outline-none"
                    >
                      <option value="Pago">Pago</option>
                      <option value="Pendente">Pendente</option>
                      <option value="Não localizado">Não localizado</option>
                    </select>
                  </div>
                </div>
              </div>

              {isBoletoUnpaid && (
                <div className="flex items-start gap-3 p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <span className="font-semibold">
                      Abertura oficial aguarda boleto Pago ({boletoStatus}):
                    </span>{' '}
                    Você já pode salvar como <strong>Abertura Preliminar</strong> em &ldquo;Cliente
                    fez pedido&rdquo; agora. Para gerar formulários e disparar o e-mail oficial à
                    seguradora, confirme o boleto como <strong>Pago</strong>.
                  </div>
                </div>
              )}

              {/* Policy Selection */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Seleção de Apólice e Vigência
                  </h3>
                  {activeClient && activeClient.policies.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPolicyId(
                          selectedPolicyId === 'manual' ? activeClient.policies[0].id : 'manual'
                        )
                      }
                      className="text-xs font-medium text-blue-700 hover:underline"
                    >
                      {selectedPolicyId === 'manual'
                        ? 'Selecionar apólice cadastrada'
                        : '+ Informar outra apólice manualmente'}
                    </button>
                  )}
                </div>

                {activeClient &&
                activeClient.policies.length > 0 &&
                selectedPolicyId !== 'manual' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeClient.policies.map((pol) => {
                      const expired = isPolicyExpired(pol.vigenciaEnd, occurrenceDate);
                      const isSelected = pol.id === selectedPolicyId;
                      return (
                        <button
                          key={pol.id}
                          type="button"
                          onClick={() => setSelectedPolicyId(pol.id)}
                          className={`text-left p-3.5 rounded-md border transition-colors ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {pol.insurer} · {pol.type}
                            </span>
                            {expired ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                <span>Vigência vencida</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Vigente</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono text-slate-600 mt-1">
                            Apólice: {pol.policyNumber}
                            {pol.plate ? ` · Placa: ${pol.plate}` : ''}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            Vigência: {formatDateBR(pol.vigenciaStart)} até{' '}
                            {formatDateBR(pol.vigenciaEnd)}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-slate-50 border border-slate-200 rounded-md">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Seguradora
                      </label>
                      <select
                        value={manualInsurer}
                        onChange={(e) => setManualInsurer(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                      >
                        {uniqueInsurerNames.map((ins) => (
                          <option key={ins} value={ins}>
                            {ins}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tipo de Apólice
                      </label>
                      <select
                        value={manualPolicyType}
                        onChange={(e) => setManualPolicyType(e.target.value as PolicyType)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                      >
                        {POLICY_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Número da Apólice
                      </label>
                      <input
                        type="text"
                        value={manualPolicyNumber}
                        onChange={(e) => setManualPolicyNumber(e.target.value)}
                        placeholder="1001400041475"
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Início da Vigência
                      </label>
                      <input
                        type="date"
                        value={manualVigenciaStart}
                        onChange={(e) => setManualVigenciaStart(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Fim da Vigência
                      </label>
                      <input
                        type="date"
                        value={manualVigenciaEnd}
                        onChange={(e) => setManualVigenciaEnd(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                      />
                    </div>
                    {manualPolicyType === 'Auto' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Placa do Veículo
                        </label>
                        <input
                          type="text"
                          value={manualPlate}
                          onChange={(e) => setManualPlate(e.target.value.toUpperCase())}
                          placeholder="ABC-1D23"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                        />
                      </div>
                    )}
                  </div>
                )}

                {isOutOfValidity && (
                  <div className="flex items-start gap-3 p-3 rounded-md bg-red-50 border border-red-200 text-red-900">
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    <div className="text-xs leading-relaxed">
                      <span className="font-semibold">
                        Abertura bloqueada — Fora da vigência (
                        {formatDateBR(effectiveVigenciaStart)} a{' '}
                        {formatDateBR(effectiveVigenciaEnd)}):
                      </span>{' '}
                      {validityCheck.reason === 'not_started'
                        ? `A data do sinistro (${formatDateBR(occurrenceDate)}) é anterior ao início da vigência.`
                        : `A data do sinistro (${formatDateBR(occurrenceDate)}) é posterior ao fim da vigência.`}
                    </div>
                  </div>
                )}
              </div>

              {/* Local de Risco Principal (for Formulários Oficiais) */}
              {effectivePolicyType !== 'Auto' && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-900">
                      Local de Risco Principal (Endereço para Aviso de Sinistro)
                    </h3>
                    {clientAddress.logradouro &&
                      !isBrokerCorrespondenceAddress(clientAddress) &&
                      !riskAddress.logradouro && (
                        <button
                          type="button"
                          onClick={() => setRiskAddress(clientAddress)}
                          className="text-xs text-blue-700 hover:underline"
                        >
                          Copiar endereço do segurado
                        </button>
                      )}
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
                    <input
                      type="text"
                      value={riskAddress.logradouro}
                      onChange={(e) => setRiskAddress({ ...riskAddress, logradouro: e.target.value })}
                      placeholder="Endereço (Rua/Av)"
                      className="col-span-2 md:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={riskAddress.numero}
                      onChange={(e) => setRiskAddress({ ...riskAddress, numero: e.target.value })}
                      placeholder="Nº"
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={riskAddress.bairro}
                      onChange={(e) => setRiskAddress({ ...riskAddress, bairro: e.target.value })}
                      placeholder="Bairro"
                      className="col-span-1 md:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={riskAddress.cidade}
                      onChange={(e) => setRiskAddress({ ...riskAddress, cidade: e.target.value })}
                      placeholder="Cidade"
                      className="col-span-1 md:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={riskAddress.estado}
                      onChange={(e) => setRiskAddress({ ...riskAddress, estado: e.target.value.toUpperCase() })}
                      placeholder="UF"
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    />
                    <input
                      type="text"
                      value={riskAddress.cep}
                      onChange={(e) => setRiskAddress({ ...riskAddress, cep: e.target.value })}
                      placeholder="CEP"
                      className="col-span-2 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>
                </div>
              )}

              {/* Dynamic Coverage Selection */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-semibold text-slate-900">
                    Cobertura Aberta ({effectivePolicyType})
                  </label>
                  {contractedCoverages.length > 0 && (
                    <span className="text-xs font-medium text-blue-700">
                      Coberturas extraídas da apólice
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {availableCoverages.map((cov) => {
                    const active = coverage === cov;
                    return (
                      <button
                        key={cov}
                        type="button"
                        onClick={() => setCoverage(cov)}
                        className={`px-3 py-2 text-left text-xs font-medium rounded-md border transition-colors ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {cov}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Occurrence Details for Official Forms */}
              <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  Dados da Ocorrência (para Preenchimento dos Formulários Oficiais)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Estimativa de Prejuízos (R$)
                    </label>
                    <input
                      type="text"
                      value={estimatedLoss}
                      onChange={(e) => setEstimatedLoss(e.target.value)}
                      placeholder="Ex: R$ 4.500,00"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Assistência Técnica / Oficina (se aplicável)
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={assistCompany}
                        onChange={(e) => setAssistCompany(e.target.value)}
                        placeholder="Empresa"
                        className="px-2 py-1.5 text-xs border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        value={assistContact}
                        onChange={(e) => setAssistContact(e.target.value)}
                        placeholder="Contato"
                        className="px-2 py-1.5 text-xs border border-slate-200 rounded"
                      />
                      <input
                        type="text"
                        value={assistPhone}
                        onChange={(e) => setAssistPhone(e.target.value)}
                        placeholder="Telefone"
                        className="px-2 py-1.5 text-xs font-mono border border-slate-200 rounded"
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Descrição Objetiva do Fato
                  </label>
                  <textarea
                    rows={2}
                    value={occurrenceDescription}
                    onChange={(e) => setOccurrenceDescription(e.target.value)}
                    placeholder="Relate objetivamente a causa, horário e itens atingidos..."
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded"
                  />
                </div>
              </div>

              {/* Dados Bancários do Cliente (para Formulários de Indenização) */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-900">
                      Dados Bancários do Cliente (Opcional — Autorização de Pagamento)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Preenchidos automaticamente no formulário Autorização de Pagamento de
                      Indenização.
                    </p>
                  </div>
                  <select
                    aria-label="Selecionar banco comum"
                    value={bankAccount.bankCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      const found = COMMON_BRAZILIAN_BANKS.find((b) => b.code === code);
                      setBankAccount((prev) => ({
                        ...prev,
                        bankCode: code,
                        bankName: found ? found.name : prev.bankName,
                      }));
                    }}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-700"
                  >
                    <option value="">Atalho: Selecionar banco...</option>
                    {COMMON_BRAZILIAN_BANKS.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} — {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
                  <div className="col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tipo da Conta
                    </label>
                    <select
                      value={bankAccount.accountType}
                      onChange={(e) =>
                        setBankAccount({
                          ...bankAccount,
                          accountType: e.target.value as BankAccountInfo['accountType'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    >
                      <option value="">Não informado</option>
                      <option value="corrente">Conta-Corrente</option>
                      <option value="poupanca">Conta Poupança</option>
                    </select>
                  </div>

                  <div className="col-span-2 md:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nome do Banco
                    </label>
                    <input
                      type="text"
                      value={bankAccount.bankName}
                      onChange={(e) =>
                        setBankAccount({ ...bankAccount, bankName: e.target.value })
                      }
                      placeholder="Ex: Banco do Brasil, Sicredi, Caixa..."
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nº Banco
                    </label>
                    <input
                      type="text"
                      value={bankAccount.bankCode}
                      onChange={(e) =>
                        setBankAccount({ ...bankAccount, bankCode: e.target.value })
                      }
                      placeholder="001"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>

                  <div className="col-span-1 md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Agência
                    </label>
                    <input
                      type="text"
                      value={bankAccount.agency}
                      onChange={(e) => setBankAccount({ ...bankAccount, agency: e.target.value })}
                      placeholder="0000"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Díg. Ag.
                    </label>
                    <input
                      type="text"
                      value={bankAccount.agencyDigit}
                      onChange={(e) =>
                        setBankAccount({ ...bankAccount, agencyDigit: e.target.value })
                      }
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>

                  <div className="col-span-1 md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Nº da Conta
                    </label>
                    <input
                      type="text"
                      value={bankAccount.accountNumber}
                      onChange={(e) =>
                        setBankAccount({ ...bankAccount, accountNumber: e.target.value })
                      }
                      placeholder="000000"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Díg. Conta
                    </label>
                    <input
                      type="text"
                      value={bankAccount.accountDigit}
                      onChange={(e) =>
                        setBankAccount({ ...bankAccount, accountDigit: e.target.value })
                      }
                      placeholder="0"
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>

                  <div className="col-span-2 md:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      CPF/CNPJ do Titular da Conta
                    </label>
                    <input
                      type="text"
                      value={bankAccount.holderCpf}
                      onChange={(e) =>
                        setBankAccount({ ...bankAccount, holderCpf: e.target.value })
                      }
                      placeholder={clientDocumentId || '000.000.000-00'}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded"
                    />
                  </div>
                </div>
              </div>

              {/* Auto-generated Preview Panel & Formulários Já Criados */}
              <div className="border-t border-slate-200 pt-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1">
                        <FolderTree className="w-4 h-4 text-blue-700 shrink-0" />
                        <span>Pasta no Google Drive</span>
                      </div>
                      <p className="text-xs font-mono text-slate-900 break-all">
                        {driveFolderPreview}
                      </p>
                    </div>

                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-1">
                        <FileText className="w-4 h-4 text-slate-700 shrink-0" />
                        <span>Regra &amp; SLA ({resolvedSlaDays} dias)</span>
                      </div>
                      <p className="text-xs font-medium text-slate-900">{resolvedFormName}</p>
                    </div>
                  </div>

                  <div className="p-3.5 bg-white border border-slate-200 rounded-md">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-900">
                        Checklist Obrigatório
                      </span>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        {checklist.filter((i) => i.received).length}/{checklist.length}
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {checklist.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleToggleChecklist(item.id)}
                          className="w-full flex items-start gap-2 text-left text-xs text-slate-700 hover:text-slate-900 py-0.5"
                        >
                          {item.received ? (
                            <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <span className={item.received ? 'line-through text-slate-400' : ''}>
                            {item.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Formulários Oficiais Já Criados (sempre acessíveis) */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-900 block">
                        Formulários Oficiais Já Criados ({templates.length} disponíveis)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Baixe ou imprima já preenchidos com os dados informados acima.
                      </span>
                    </div>
                    {otherPdfTemplates.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAllCreatedForms((v) => !v)}
                        className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                      >
                        {showAllCreatedForms
                          ? 'Mostrar apenas vinculados'
                          : `Ver todos (${templates.length})`}
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded bg-white">
                    {(showAllCreatedForms || matchingPdfTemplates.length === 0
                      ? templates
                      : matchingPdfTemplates
                    ).map((tpl) => (
                      <div
                        key={tpl.id}
                        className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 truncate">{tpl.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {tpl.insurer} · {tpl.policyTypes.join(', ')} · {tpl.fields.length}{' '}
                            campos
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={pdfActionBusyId === tpl.id}
                            onClick={() => void handleDownloadOrPrintTemplate(tpl, 'download')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={pdfActionBusyId === tpl.id}
                            onClick={() => void handleDownloadOrPrintTemplate(tpl, 'print')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Imprimir</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Step 2: Official PDF Forms + Email Dispatch + Google Drive/Gmail */
            <div className="space-y-5">
              {/* Official PDF Forms Ready for Download / Print */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Formulários Oficiais Preenchidos ({effectiveInsurer})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Gerados sobre o PDF oficial da seguradora com os dados da apólice, risco e
                      conta bancária.
                    </p>
                  </div>
                  {otherPdfTemplates.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllCreatedForms((v) => !v)}
                      className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      {showAllCreatedForms
                        ? 'Mostrar apenas vinculados'
                        : `Ver todos (${templates.length})`}
                    </button>
                  )}
                </div>

                {templates.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Nenhum modelo PDF oficial cadastrado. Você pode cadastrar novos PDFs em{' '}
                    <strong>Regras & Seguradoras → Modelos PDF Oficiais</strong>.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded bg-white">
                    {(showAllCreatedForms || matchingPdfTemplates.length === 0
                      ? templates
                      : matchingPdfTemplates
                    ).map((tpl) => (
                      <div
                        key={tpl.id}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {tpl.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tpl.insurer} · {tpl.fields.length} campos preenchidos automaticamente
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={pdfActionBusyId === tpl.id}
                            onClick={() => void handleDownloadOrPrintTemplate(tpl, 'download')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Baixar PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={pdfActionBusyId === tpl.id}
                            onClick={() => void handleDownloadOrPrintTemplate(tpl, 'print')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Imprimir</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Email Draft */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      E-mail de Abertura (Para)
                    </label>
                    {emailRecipient.trim().toLowerCase() !== DEFAULT_CLAIM_OPENING_EMAIL ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEmailRecipient(DEFAULT_CLAIM_OPENING_EMAIL);
                          setEmailRecipientManuallyEdited(false);
                        }}
                        className="text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        Restaurar matriz
                      </button>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        Padrão matriz · opcional alterar
                      </span>
                    )}
                  </div>
                  <input
                    type="email"
                    value={emailRecipient}
                    onChange={(e) => {
                      setEmailRecipient(e.target.value);
                      setEmailRecipientManuallyEdited(true);
                    }}
                    placeholder={DEFAULT_CLAIM_OPENING_EMAIL}
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assunto do E-mail
                  </label>
                  <input
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Corpo do E-mail (Dados do Sinistro + Checklist)
                </label>
                <textarea
                  rows={8}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white"
                />
              </div>

              {/* Google Drive, Gmail, Outlook 365 & Outlook 2019 Real Execution Controls */}
              <div className="p-4 bg-blue-50/50 border border-blue-200 rounded-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <HardDrive className="w-4 h-4 text-blue-700" />
                    <span>Envio Real (Gmail / Outlook 365 / Outlook 2019) &amp; Google Drive</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {!workspaceToken && (
                      <button
                        type="button"
                        onClick={() => void onRequireWorkspaceLogin()}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        Conectar Google
                      </button>
                    )}
                    {!outlookSession && (
                      <button
                        type="button"
                        onClick={() => void onSignInOutlook()}
                        className="text-xs font-semibold text-slate-800 hover:underline"
                      >
                        Conectar Outlook 365
                      </button>
                    )}
                  </div>
                </div>

                {workspaceToken || outlookSession || isCorpMailReady ? (
                  <div className="space-y-2 text-xs text-slate-800">
                    {workspaceToken && (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveToDriveChecked}
                          onChange={(e) => setSaveToDriveChecked(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>
                          Criar pasta no Google Drive e salvar apólice, formulários PDF preenchidos e
                          checklist.txt
                        </span>
                      </label>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sendRealGmailChecked}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setSendRealGmailChecked(checked);
                            if (checked) setExternalEmailSentChecked(false);
                          }}
                          className="rounded border-slate-300"
                        />
                        <span>
                          Enviar este aviso por e-mail real com os formulários PDF preenchidos em anexo
                        </span>
                      </label>

                      {sendRealGmailChecked && (
                        <select
                          aria-label="Selecionar provedor de envio do e-mail"
                          value={emailSendProvider}
                          onChange={(e) => setEmailSendProvider(e.target.value as EmailProvider)}
                          className="px-2 py-1 text-xs bg-white border border-slate-300 rounded font-medium text-slate-900"
                        >
                          <option value="gmail" disabled={!workspaceToken}>
                            Gmail {workspaceToken ? '(conectado)' : '(desconectado)'}
                          </option>
                          <option value="outlook" disabled={!outlookSession}>
                            Outlook 365 {outlookSession ? `(${outlookSession.email})` : '(desconectado)'}
                          </option>
                          <option value="imap" disabled={!isCorpMailReady}>
                            Outlook 2019 / SMTP {isCorpMailReady ? `(${corpMailConfig?.email})` : '(não configurado)'}
                          </option>
                        </select>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    Nenhuma conta Gmail, Outlook 365 ou Outlook 2019 / SMTP conectada nesta sessão — você pode registrar no painel local ou abrir o rascunho direto no Outlook 2019 abaixo.
                  </p>
                )}

                {outlook2019DraftsEnabled && (
                  <div className="pt-2 border-t border-blue-200/70 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-600">
                      Prefere revisar e disparar direto no programa Microsoft Outlook 2019 do Windows?
                    </span>
                    <button
                      type="button"
                      disabled={workspaceBusy}
                      onClick={() => void handleDownloadOutlook2019DraftWithPdfs()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5 text-blue-700" />
                      <span>Abrir rascunho no Outlook 2019 (.eml)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Opção: Já enviei o e-mail fora do sistema — apenas confirmar e ativar fluxo */}
              <div
                className={`p-4 border rounded-md space-y-3 transition-colors ${
                  externalEmailSentChecked
                    ? 'bg-emerald-50/70 border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={externalEmailSentChecked}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setExternalEmailSentChecked(checked);
                      if (checked) setSendRealGmailChecked(false);
                    }}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-900 block">
                      Já enviei o e-mail fora do sistema — apenas confirmar aviso e ativar o fluxo
                    </span>
                    <span className="text-[11px] text-slate-600 block mt-0.5">
                      Use quando você já mandou o aviso pelo seu Gmail/Outlook/portal da seguradora. Não dispara e-mail pelo sistema e já ativa todas as etapas e prazos na Agenda.
                    </span>
                  </div>
                </label>

                {externalEmailSentChecked && (
                  <div className="pl-6 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Data do aviso à seguradora
                      </label>
                      <input
                        type="date"
                        value={externalNoticeDate}
                        onChange={(e) => setExternalNoticeDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-emerald-200 rounded text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Nº do sinistro (opcional)
                      </label>
                      <input
                        type="text"
                        value={externalInsurerClaimNumber}
                        onChange={(e) => setExternalInsurerClaimNumber(e.target.value)}
                        placeholder="Se já recebeu"
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-emerald-200 rounded text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Canal utilizado
                      </label>
                      <select
                        value={externalEmailChannel}
                        onChange={(e) => setExternalEmailChannel(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-emerald-200 rounded text-slate-900"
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
                )}

                <label className="flex items-center gap-2 pt-2 border-t border-slate-200/80 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoDownloadEmlChecked}
                    onChange={(e) => setAutoDownloadEmlChecked(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>
                    <strong>Baixar automaticamente o arquivo .eml</strong> (com os formulários PDF preenchidos em anexo) ao confirmar sem envio pelo sistema
                  </span>
                </label>
              </div>

              {/* Aviso automático para oficinas se Auto */}
              {effectivePolicyType === 'Auto' && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-slate-800 shrink-0" />
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Aviso Automático para Oficinas Cadastradas (Ramo Auto)
                        </h4>
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={notifyWorkshop}
                        onChange={(e) => setNotifyWorkshop(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Disparar aviso para oficina</span>
                    </label>
                  </div>

                  {notifyWorkshop && (
                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <select
                        value={selectedShopId}
                        onChange={(e) => setSelectedShopId(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                      >
                        {compatibleShops.map((shop) => (
                          <option key={shop.id} value={shop.id}>
                            {shop.name} — {shop.city} ({shop.phone})
                          </option>
                        ))}
                      </select>
                      <textarea
                        rows={4}
                        value={workshopMessage}
                        onChange={(e) => setWorkshopMessage(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-800"
                      />
                    </div>
                  )}
                </div>
              )}

              {workspaceError && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-900">
                  {workspaceError}
                </div>
              )}

              {/* Explicit Confirmation Dialog for Drive / Gmail / Outlook Mutating Actions */}
              {confirmWorkspaceDialog && (
                <div className="p-4 rounded-md bg-amber-50 border border-amber-300 space-y-3">
                  <h4 className="text-sm font-semibold text-amber-950">
                    Confirmar envio externo ({getEmailProviderLabel(emailSendProvider)} / Drive)
                  </h4>
                  <ul className="text-xs text-amber-900 list-disc list-inside space-y-1">
                    {saveToDriveChecked && workspaceToken && (
                      <li>
                        Criar pasta <strong>{driveFolderPreview}</strong> no Google Drive e enviar{' '}
                        {matchingPdfTemplates.length} formulário(s) PDF preenchido(s) +
                        checklist.txt
                        {policyFileInfo ? ' + apólice original' : ''}.
                      </li>
                    )}
                    {sendRealGmailChecked && (
                      <li>
                        Enviar e-mail via{' '}
                        <strong>{getEmailProviderLabel(emailSendProvider)}</strong>{' '}
                        para <strong>{emailRecipient}</strong> com assunto &ldquo;{emailSubject}&rdquo;.
                      </li>
                    )}
                  </ul>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={workspaceBusy}
                      onClick={() => setConfirmWorkspaceDialog(false)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded"
                    >
                      Voltar
                    </button>
                    <button
                      type="button"
                      disabled={workspaceBusy}
                      onClick={() => void executeFinalDispatch(true)}
                      className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded disabled:opacity-60"
                    >
                      {workspaceBusy ? 'Enviando...' : 'Confirmar e Executar Agora'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          {step === 1 ? (
            <>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  Cancelar
                </button>
                {(isOutOfValidity || isBoletoUnpaid) && (
                  <span className="text-xs font-medium text-amber-800">
                    {isOutOfValidity && isBoletoUnpaid
                      ? 'Envio oficial bloqueado: fora da vigência e boleto não pago (preliminar liberada).'
                      : isOutOfValidity
                        ? 'Envio oficial bloqueado: data fora da vigência (preliminar liberada).'
                        : 'Envio oficial exige boleto Pago (preliminar liberada).'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  disabled={!canSavePreliminary}
                  onClick={handleSaveInitialStage}
                  className="px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {prefill?.existingClaimToEdit
                    ? 'Salvar Complementação'
                    : 'Salvar em “Cliente fez pedido”'}
                </button>
                <button
                  type="button"
                  disabled={!canOpenClaim}
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Mail className="w-4 h-4" />
                  <span>Gerar Formulários &amp; E-mail</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              {!prefill?.existingClaimToDispatch ? (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar para Dados</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  Cancelar
                </button>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {!externalEmailSentChecked && (
                  <button
                    type="button"
                    disabled={workspaceBusy || !canOpenClaim}
                    onClick={() => void executeFinalDispatch(false, { externalSent: true })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-md hover:bg-emerald-100 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>Já enviei fora (Ativar Fluxo)</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={workspaceBusy || !canOpenClaim}
                  onClick={handleConfirmStep2Click}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {externalEmailSentChecked ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Confirmar Envio Externo &amp; Ativar Fluxo</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Confirmar e Enviar E-mail</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
