import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  AlertTriangle,
  FileText,
  CheckSquare,
  Square,
  Mail,
  Wrench,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Download,
  Printer,
  FileUp,
  Lock,
  HardDrive,
  MessageCircle,
  Plus,
  Edit3,
  Check,
  Trash2,
  RotateCcw,
  BookmarkCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  SlidersHorizontal,
  CalendarClock,
  Paperclip,
  Search,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  WHATSAPP_CONTACT_RELATIONS,
  type AddressInfo,
  type AutoClaimDeclarationData,
  type AutoDeclarationProfile,
  type AutoDriverInfo,
  type AutoInvolvement,
  type BankAccountInfo,
  type BoletoStatus,
  type ClaimChecklistItem,
  type ClaimEmailRef,
  type ClaimRecord,
  type ClientRecord,
  type EmlPatternConfig,
  type InsurerRule,
  type LinkedWhatsAppContact,
  type ParsedDocumentResult,
  type ParserProfileInfo,
  type PdfFormTemplate,
  type Policy,
  type PolicyType,
  type PolicyTypeDefinition,
  type PreliminaryClaimStatus,
  type RepairShop,
  type StoredPolicyDocumentRef,
  type ThirdPartyInfo,
  type WorkflowAutomationConfig,
  type WorkflowTemplateKey,
  type WorkshopIndication,
  type WorkshopNotificationRecord,
} from '../types/claims';
import {
  DEFAULT_WORKFLOW_CONFIG,
  addDaysYmd,
  formatYmdBR,
  getTodayYmd,
  registerInsurerNotice,
  resolveTemplateKeyForPolicyType,
} from '../utils/workflowEngine';
import {
  BUILT_IN_POLICY_TYPE_DEFINITIONS,
  buildDriveFolderPath,
  checkPolicyValidity,
  formatDateBR,
  generateProtocol,
  getAllPolicyTypeNames,
  getDefaultCoveragesForPolicyType,
  isBrokerCorrespondenceAddress,
  isPolicyExpired,
  loadEmlPatternConfig,
  normalizePolicyTypeKey,
} from '../utils/storage';
import { buildOpeningEmailFromConfig, formatEmlFileName, buildClaimRecordVariables } from '../utils/emlTemplates';
import {
  areChecklistLabelsEqual,
  buildChecklistContextKey,
  normalizeMatchText,
  resolveChecklistForContext,
  upsertLearnedChecklistRule,
} from '../utils/checklistLearning';
import {
  extractCompositeCoverageOptions,
  resolveEffectiveCoverageDisplay,
} from '../utils/coverageDisplay';
import {
  mergeCoveragesWithoutDuplicates,
  normalizeAndSplitCoverages,
  type ParsedCoverageEntry,
} from '../utils/coverageNormalization';
import { BoletoStatusBadge } from './StatusText';
import {
  ALL_INSURER_NAMES,
  DEFAULT_CLAIM_OPENING_EMAIL,
  DILAMAR_INSURERS,
} from '../data/insurers';
import { downloadPdfBytes, generateFilledPdf, printPdfBytes } from '../utils/pdfFiller';
import {
  BUILT_IN_AUTO_DECLARATION_PROFILES,
  buildAutoDeclarationPdfFileName,
  buildAutoDeclarationWhatsAppUrl,
  formatDriverSummary,
  formatThirdPartiesSummary,
  generateAutoDeclarationPdfBytes,
  hasThirdPartyContent,
  normalizeThirdPartiesList,
  renderAutoDeclarationText,
  resolveBestAutoDeclarationProfile,
} from '../utils/autoDeclaration';
import {
  buildInternalClaimFormDataFromClaim,
  buildInternalClaimFormFileName,
  generateInternalClaimFormPdfBytes,
} from '../utils/internalClaimFormPdf';
import { AutoClaimWorkspace } from './AutoClaimWorkspace';
import { createClaimDossierInDrive } from '../services/googleWorkspace';
import { type OutlookUserSession } from '../services/outlookMail';
import { type CorpMailConfig } from '../services/corporateMail';
import { downloadOutlook2019EmlDraft, getEmailProviderLabel } from '../services/emailHelpers';
import {
  clearOpenClaimDraft,
  hasMeaningfulOpenClaimDraft,
  loadOpenClaimDraft,
  saveOpenClaimDraft,
  type OpenClaimModalDraft,
} from '../utils/claimDraftStorage';
import {
  base64ToUint8Array,
  downloadStoredPolicyFile,
  formatPolicyAttachmentName,
  loadStoredPolicyFile,
  saveStoredPolicyFile,
} from '../utils/policyFileStorage';
import {
  analyzeImportedPolicyClientConflict,
  buildCandidateFromParsedDocument,
  buildClientRecordFromInput,
  findClientByCpfCnpj,
  findClientMatchesByQuery,
  findExactClientByName,
  isBrokerEmail,
  isPlaceholderDocumentId,
  isPlaceholderPhone,
  isValidRegisterableClientName,
  normalizeClientNameKey,
  normalizeDocDigits,
  pickBestClientPolicy,
  type ImportedPolicyCandidate,
  type MergeClientOptions,
  type PolicyClientConflictAnalysis,
} from '../utils/clientRegistry';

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
  vehicleModel?: string;
  occurrenceTime?: string;
  occurrenceLocation?: string;
  occurrenceCity?: string;
  identifiedDamages?: string;
  driverInfo?: AutoDriverInfo;
  autoDeclaration?: AutoClaimDeclarationData;
  clientAddress?: AddressInfo;
  riskAddress?: AddressInfo;
  contractedCoverages?: string[];
  contractedCoverageDetails?: Record<string, string>;
  policyPdfBase64?: string;
  policyFileName?: string;
  policyMimeType?: string;
  fromPolicyImport?: boolean;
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
  insuredWorkshop?: WorkshopIndication;
  thirdPartyInfo?: ThirdPartyInfo;
  thirdParties?: ThirdPartyInfo[];
  linkedWhatsappContacts?: LinkedWhatsAppContact[];
}

interface WorkshopDispatchItem {
  shopId: string;
  enabled: boolean;
  message: string;
  targets: string[];
  manuallyEdited?: boolean;
}

interface OpenClaimModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefill: OpenClaimPrefill | null;
  claims?: ClaimRecord[];
  clients: ClientRecord[];
  rules: InsurerRule[];
  policyTypes?: PolicyTypeDefinition[];
  repairShops: RepairShop[];
  onQuickCreateShop?: (shop: RepairShop) => void;
  templates: PdfFormTemplate[];
  autoDeclarationProfiles?: AutoDeclarationProfile[];
  workflowConfig?: WorkflowAutomationConfig;
  emlConfig?: EmlPatternConfig;
  workspaceToken: string | null;
  outlookSession: OutlookUserSession | null;
  corpMailConfig: CorpMailConfig | null;
  onRequireWorkspaceLogin: () => Promise<string | null>;
  onSignInOutlook: () => Promise<OutlookUserSession | null>;
  onSaveClaim: (claim: ClaimRecord, isUpdate?: boolean) => void;
  onUpsertClient?: (
    client: ClientRecord,
    options?: MergeClientOptions & { forceNew?: boolean }
  ) => ClientRecord;
  onSavePolicyTypes?: (next: PolicyTypeDefinition[]) => void;
  onSaveRules?: (next: InsurerRule[]) => void;
  onNotify?: (msg: string) => void;
  onOpenEmlSettings?: () => void;
  onOpenAutoDeclarationSettings?: () => void;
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
  claims = [],
  clients,
  rules,
  policyTypes = BUILT_IN_POLICY_TYPE_DEFINITIONS,
  repairShops,
  onQuickCreateShop,
  templates,
  autoDeclarationProfiles = BUILT_IN_AUTO_DECLARATION_PROFILES,
  workflowConfig = DEFAULT_WORKFLOW_CONFIG,
  emlConfig,
  workspaceToken,
  onRequireWorkspaceLogin,
  onSaveClaim,
  onUpsertClient,
  onSavePolicyTypes,
  onSaveRules,
  onNotify,
  onOpenEmlSettings,
  onOpenAutoDeclarationSettings,
}: OpenClaimModalProps) {
  const resolvedEmlConfig = useMemo(
    () => emlConfig ?? loadEmlPatternConfig(),
    [emlConfig, isOpen]
  );
  const resolvedAutoProfiles = useMemo(
    () =>
      autoDeclarationProfiles && autoDeclarationProfiles.length > 0
        ? autoDeclarationProfiles
        : BUILT_IN_AUTO_DECLARATION_PROFILES,
    [autoDeclarationProfiles]
  );
  const todayYMD = new Date().toISOString().slice(0, 10);

  const [step, setStep] = useState<1 | 2>(1);

  // Quick inline policy upload state
  const [policyFileInfo, setPolicyFileInfo] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [savedPolicyDocRef, setSavedPolicyDocRef] = useState<StoredPolicyDocumentRef | null>(null);
  const [policyDocBusy, setPolicyDocBusy] = useState(false);
  const [inlineParserProfiles, setInlineParserProfiles] = useState<ParserProfileInfo[]>([]);
  const [inlineParserProfileId, setInlineParserProfileId] = useState<string>('auto');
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
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [clientHighlightIdx, setClientHighlightIdx] = useState(0);
  const clientDropdownNavigatedRef = useRef(false);
  const pickedClientFromDropdownRef = useRef(false);
  const clientAutocompleteRef = useRef<HTMLDivElement | null>(null);
  const policyConflictBannerRef = useRef<HTMLDivElement | null>(null);
  const [clientAutoStatusNote, setClientAutoStatusNote] = useState<string | null>(null);
  const [skipClientSyncForThisClaim, setSkipClientSyncForThisClaim] = useState(false);
  const [policyClientConflict, setPolicyClientConflict] = useState<{
    analysis: PolicyClientConflictAnalysis;
    updateExistingContactAndDoc: boolean;
  } | null>(null);
  const [whatsappAlias, setWhatsappAlias] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappRelationPreset, setWhatsappRelationPreset] = useState('');
  const [whatsappRelationCustom, setWhatsappRelationCustom] = useState('');
  const [whatsappSectionExpanded, setWhatsappSectionExpanded] = useState(false);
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
  const [vehicleModel, setVehicleModel] = useState('');
  const [occurrenceTime, setOccurrenceTime] = useState('');
  const [occurrenceLocation, setOccurrenceLocation] = useState('');
  const [occurrenceCity, setOccurrenceCity] = useState('');
  const [identifiedDamages, setIdentifiedDamages] = useState('');
  const [driverInfo, setDriverInfo] = useState<AutoDriverInfo>({ isInsured: true });
  const [autoInvolvement, setAutoInvolvement] = useState<AutoInvolvement>('segurado');
  const [insuredWorkshop, setInsuredWorkshop] = useState<WorkshopIndication | undefined>(undefined);
  const [thirdParties, setThirdParties] = useState<ThirdPartyInfo[]>([{ id: 'tp-1' }]);
  const thirdPartyInfo = thirdParties[0] ?? {};
  const [declarationProfileId, setDeclarationProfileId] = useState<string>(
    resolvedAutoProfiles[0]?.id ?? 'auto-decl-padrao'
  );
  const [declarationProfilePinned, setDeclarationProfilePinned] = useState(false);
  const [declarationMode, setDeclarationMode] = useState<'profile' | 'manual'>('profile');
  const [declarationManualText, setDeclarationManualText] = useState('');
  const [includeDeclarationInEmail, setIncludeDeclarationInEmail] = useState(true);
  const [step2DeclCopied, setStep2DeclCopied] = useState(false);
  const [step2DeclPdfBusy, setStep2DeclPdfBusy] = useState<'download' | 'print' | null>(null);
  const [contractedCoverages, setContractedCoverages] = useState<string[]>([]);
  const [contractedCoverageDetails, setContractedCoverageDetails] = useState<
    Record<string, string>
  >({});

  const applyNormalizedContractedCoverages = (
    rawCoverages: Array<string | undefined | null> | undefined | null,
    rawDetails?: Record<string, string>
  ) => {
    if (!rawCoverages || rawCoverages.length === 0) {
      setContractedCoverages([]);
      setContractedCoverageDetails({});
      return [];
    }
    const norm = normalizeAndSplitCoverages(rawCoverages, rawDetails);
    setContractedCoverages(norm.names);
    setContractedCoverageDetails(norm.detailsByName);
    return norm.names;
  };

  // Coverage & Sub-events & Checklist
  const [coverage, setCoverage] = useState('');
  const [selectedSubEvents, setSelectedSubEvents] = useState<string[]>([]);
  const [customCoverageLabel, setCustomCoverageLabel] = useState('');
  const [showCustomCoverageInput, setShowCustomCoverageInput] = useState(false);
  const [checklistLearnScope, setChecklistLearnScope] = useState<'specific' | 'official'>(
    'official'
  );
  const [checklist, setChecklist] = useState<ClaimChecklistItem[]>([]);
  const [newChecklistItemText, setNewChecklistItemText] = useState('');
  const [editingChecklistItemId, setEditingChecklistItemId] = useState<string | null>(null);
  const [editingChecklistItemText, setEditingChecklistItemText] = useState('');
  const [checklistInlineError, setChecklistInlineError] = useState<string | null>(null);
  const [checklistFeedback, setChecklistFeedback] = useState<string | null>(null);
  const [checklistEditedInSession, setChecklistEditedInSession] = useState(false);
  const lastChecklistContextKeyRef = useRef<string>('');
  const [showAllCreatedForms, setShowAllCreatedForms] = useState(false);

  // Email Dispatch (Step 2)
  const [emailRecipient, setEmailRecipient] = useState(DEFAULT_CLAIM_OPENING_EMAIL);
  const [emailRecipientManuallyEdited, setEmailRecipientManuallyEdited] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailContentManuallyEdited, setEmailContentManuallyEdited] = useState(false);
  const [notifyWorkshop, setNotifyWorkshop] = useState(true);
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [workshopMessage, setWorkshopMessage] = useState('');
  const [workshopDispatches, setWorkshopDispatches] = useState<WorkshopDispatchItem[]>([]);

  // Draft auto-save state (persists all form data if the modal is closed)
  const [isDraftHydrated, setIsDraftHydrated] = useState(false);
  const [hasActiveDraft, setHasActiveDraft] = useState(false);
  const [draftRestoredNotice, setDraftRestoredNotice] = useState(false);
  const [draftResetNonce, setDraftResetNonce] = useState(0);
  const skipDraftOnNextHydrateRef = useRef(false);
  const initialExistingSnapshotRef = useRef<string | null>(null);
  const hydratedSessionKeyRef = useRef<string | null>(null);
  const clientsRef = useRef(clients);
  clientsRef.current = clients;
  const onUpsertClientRef = useRef(onUpsertClient);
  onUpsertClientRef.current = onUpsertClient;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  useEffect(() => {
    if (!clientDropdownOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (
        clientAutocompleteRef.current &&
        !clientAutocompleteRef.current.contains(ev.target as Node)
      ) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [clientDropdownOpen]);

  // Workspace Drive / .eml / Workflow Schedule execution
  const [saveToDriveChecked, setSaveToDriveChecked] = useState(true);
  const [showEmailFullEditor, setShowEmailFullEditor] = useState(false);
  const [externalEmailSentChecked, setExternalEmailSentChecked] = useState(true);
  const [externalNoticeDate, setExternalNoticeDate] = useState(getTodayYmd());
  const [externalInsurerClaimNumber, setExternalInsurerClaimNumber] = useState('');
  const [externalEmailChannel, setExternalEmailChannel] = useState(
    'E-mail Outlook 2019 (.eml)'
  );
  const [autoDownloadEmlChecked, setAutoDownloadEmlChecked] = useState(true);
  const [triggerWorkflowScheduleChecked, setTriggerWorkflowScheduleChecked] = useState(true);
  const [workflowTemplateKeyOverride, setWorkflowTemplateKeyOverride] =
    useState<WorkflowTemplateKey | null>(null);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [pdfActionBusyId, setPdfActionBusyId] = useState<string | null>(null);
  const [internalFormBusy, setInternalFormBusy] = useState(false);

  // Quick inline new Policy Type state
  const [showNewPolicyTypeForm, setShowNewPolicyTypeForm] = useState(false);
  const [newPolicyTypeName, setNewPolicyTypeName] = useState('');
  const [newPolicyTypeWorkflow, setNewPolicyTypeWorkflow] = useState<WorkflowTemplateKey>('generico');
  const [newPolicyTypeCoverages, setNewPolicyTypeCoverages] = useState('');
  const [newPolicyTypeError, setNewPolicyTypeError] = useState<string | null>(null);
  const [policyTypeFeedback, setPolicyTypeFeedback] = useState<string | null>(null);

  // Inline Insurer Rule Editor modal state
  const [ruleEditorOpen, setRuleEditorOpen] = useState(false);
  const [ruleEditorScope, setRuleEditorScope] = useState<'all' | 'coverage'>('all');
  const [ruleEditorTargetCoverage, setRuleEditorTargetCoverage] = useState('');
  const [ruleEditorCoveragesText, setRuleEditorCoveragesText] = useState('');
  const [ruleEditorSlaDays, setRuleEditorSlaDays] = useState(5);
  const [ruleEditorEmail, setRuleEditorEmail] = useState(DEFAULT_CLAIM_OPENING_EMAIL);
  const [ruleEditorFormName, setRuleEditorFormName] = useState('');
  const [ruleEditorChecklistText, setRuleEditorChecklistText] = useState('');
  const [ruleEditorError, setRuleEditorError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || inlineParserProfiles.length > 0) return;
    let active = true;
    fetch('/api/parser-profiles')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && Array.isArray(json?.profiles)) {
          setInlineParserProfiles(json.profiles as ParserProfileInfo[]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, inlineParserProfiles.length]);

  const activeDraftClaimId =
    (prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit)?.id ?? null;

  useEffect(() => {
    if (!isOpen) {
      setIsDraftHydrated(false);
      hydratedSessionKeyRef.current = null;
      initialExistingSnapshotRef.current = null;
      return;
    }

    const existingClaim = prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit;
    const sessionKey = `${existingClaim?.id ?? 'new'}::${prefill?.policyNumber ?? ''}::${
      prefill?.name ?? ''
    }::${prefill?.whatsappPhone ?? ''}::${draftResetNonce}`;
    if (hydratedSessionKeyRef.current === sessionKey) return;
    hydratedSessionKeyRef.current = sessionKey;

    const currentClients = clientsRef.current;
    const skipDraft = skipDraftOnNextHydrateRef.current;
    skipDraftOnNextHydrateRef.current = false;

    const hasExplicitIncomingPrefill = Boolean(
      !existingClaim &&
        prefill &&
        (prefill.clientId ||
          prefill.name ||
          prefill.documentId ||
          prefill.phone ||
          prefill.email ||
          prefill.policyNumber ||
          prefill.policyPdfBase64 ||
          prefill.occurrenceDescription ||
          prefill.whatsappAlias ||
          prefill.whatsappPhone ||
          (prefill.contractedCoverages && prefill.contractedCoverages.length > 0))
    );

    const savedDraft =
      !skipDraft && (existingClaim || !hasExplicitIncomingPrefill)
        ? loadOpenClaimDraft(existingClaim?.id ?? null)
        : null;

    setInlineExtractError(null);
    setInlinePasswordNeeded(false);
    setInlinePdfPassword('');
    setShowEmailFullEditor(false);
    setWorkspaceError(null);
    setShowNewPolicyTypeForm(false);
    setNewPolicyTypeName('');
    setNewPolicyTypeWorkflow('generico');
    setNewPolicyTypeCoverages('');
    setNewPolicyTypeError(null);
    setPolicyTypeFeedback(null);
    setRuleEditorOpen(false);
    setRuleEditorError(null);
    setNewChecklistItemText('');
    setEditingChecklistItemId(null);
    setEditingChecklistItemText('');
    setChecklistInlineError(null);
    setChecklistFeedback(null);
    setShowAllCreatedForms(false);
    setClientDropdownOpen(false);
    setClientHighlightIdx(0);
    setClientAutoStatusNote(null);
    setSkipClientSyncForThisClaim(false);
    setPolicyClientConflict(null);

    if (savedDraft) {
      setStep(savedDraft.step === 2 ? 2 : 1);
      setInlineParserProfileId(savedDraft.inlineParserProfileId || 'auto');
      setInlineExtractSummary(savedDraft.inlineExtractSummary ?? null);
      setPolicyFileInfo(savedDraft.policyFileInfo ?? null);
      const restoredDocRef = savedDraft.policyDocument ?? existingClaim?.policyDocument ?? null;
      setSavedPolicyDocRef(restoredDocRef);
      if (savedDraft.policyFileInfo?.base64 && !restoredDocRef) {
        void saveStoredPolicyFile({
          name: savedDraft.policyFileInfo.name,
          mimeType: savedDraft.policyFileInfo.mimeType,
          base64: savedDraft.policyFileInfo.base64,
        }).then((ref) => {
          setSavedPolicyDocRef((prev) => prev ?? ref);
        });
      } else if (!savedDraft.policyFileInfo?.base64 && restoredDocRef?.fileId) {
        void loadStoredPolicyFile(restoredDocRef.fileId).then((loaded) => {
          if (loaded?.base64) {
            setPolicyFileInfo((prev) =>
              prev?.base64
                ? prev
                : { name: loaded.name, mimeType: loaded.mimeType, base64: loaded.base64 }
            );
          }
        });
      }
      setSelectedClientId(savedDraft.selectedClientId || 'custom');
      setClientName(savedDraft.clientName ?? '');
      setClientDocumentId(savedDraft.clientDocumentId ?? '');
      setClientPhone(savedDraft.clientPhone ?? '');
      setClientEmail(savedDraft.clientEmail ?? '');
      setWhatsappAlias(savedDraft.whatsappAlias ?? '');
      setWhatsappPhone(savedDraft.whatsappPhone ?? '');
      setWhatsappRelationPreset(savedDraft.whatsappRelationPreset ?? '');
      setWhatsappRelationCustom(savedDraft.whatsappRelationCustom ?? '');
      setWhatsappSectionExpanded(Boolean(savedDraft.whatsappSectionExpanded));
      setBoletoStatus(savedDraft.boletoStatus ?? 'Não localizado');
      setPaymentMethod(savedDraft.paymentMethod ?? '');
      setClientAddress(savedDraft.clientAddress ?? EMPTY_ADDRESS);
      setRiskAddress(savedDraft.riskAddress ?? EMPTY_ADDRESS);
      setBankAccount(savedDraft.bankAccount ?? EMPTY_BANK_ACCOUNT);
      setSelectedPolicyId(savedDraft.selectedPolicyId || 'manual');
      setManualInsurer(savedDraft.manualInsurer || 'Porto Seguro');
      setManualPolicyNumber(savedDraft.manualPolicyNumber ?? '');
      setManualPolicyType(savedDraft.manualPolicyType || 'Auto');
      setManualVigenciaStart(savedDraft.manualVigenciaStart || todayYMD);
      setManualVigenciaEnd(savedDraft.manualVigenciaEnd ?? '');
      setManualPlate(savedDraft.manualPlate ?? '');
      applyNormalizedContractedCoverages(
        Array.isArray(savedDraft.contractedCoverages) ? savedDraft.contractedCoverages : [],
        savedDraft.contractedCoverageDetails
      );
      setOccurrenceDate(savedDraft.occurrenceDate || todayYMD);
      setEstimatedLoss(savedDraft.estimatedLoss ?? '');
      setOccurrenceDescription(savedDraft.occurrenceDescription ?? '');
      setAssistCompany(savedDraft.assistCompany ?? '');
      setAssistContact(savedDraft.assistContact ?? '');
      setAssistPhone(savedDraft.assistPhone ?? '');
      setVehicleModel(savedDraft.vehicleModel ?? '');
      setOccurrenceTime(savedDraft.occurrenceTime ?? '');
      setOccurrenceLocation(savedDraft.occurrenceLocation ?? '');
      setOccurrenceCity(savedDraft.occurrenceCity ?? '');
      setIdentifiedDamages(savedDraft.identifiedDamages ?? '');
      setDriverInfo(savedDraft.driverInfo ?? { isInsured: true });
      setAutoInvolvement(savedDraft.autoInvolvement ?? 'segurado');
      setInsuredWorkshop(savedDraft.insuredWorkshop);
      const restoredThirds = normalizeThirdPartiesList(
        savedDraft.thirdParties,
        savedDraft.thirdPartyInfo
      );
      setThirdParties(restoredThirds.length > 0 ? restoredThirds : [{ id: 'tp-1' }]);
      if (savedDraft.declarationProfileId) {
        setDeclarationProfileId(savedDraft.declarationProfileId);
      }
      setDeclarationProfilePinned(Boolean(savedDraft.declarationProfilePinned));
      setDeclarationMode(savedDraft.declarationMode === 'manual' ? 'manual' : 'profile');
      setDeclarationManualText(savedDraft.declarationManualText ?? '');
      setIncludeDeclarationInEmail(savedDraft.includeDeclarationInEmail !== false);
      setCoverage(savedDraft.coverage ?? '');
      const restoredSubEvents = Array.isArray(savedDraft.selectedSubEvents)
        ? savedDraft.selectedSubEvents
        : [];
      setSelectedSubEvents(restoredSubEvents);
      setCustomCoverageLabel(savedDraft.customCoverageLabel ?? '');
      setShowCustomCoverageInput(Boolean(savedDraft.showCustomCoverageInput));
      setChecklistLearnScope(savedDraft.checklistLearnScope === 'specific' ? 'specific' : 'official');

      const matchedDraftClient = currentClients.find((cl) => cl.id === savedDraft.selectedClientId);
      const matchedDraftPolicy =
        matchedDraftClient && savedDraft.selectedPolicyId !== 'manual'
          ? matchedDraftClient.policies.find((p) => p.id === savedDraft.selectedPolicyId)
          : undefined;
      const restoredInsurer = matchedDraftPolicy?.insurer || savedDraft.manualInsurer || 'Porto Seguro';
      const restoredPolicyType = matchedDraftPolicy?.type || savedDraft.manualPolicyType || 'Auto';
      const restoredDisplay = resolveEffectiveCoverageDisplay({
        coverage: savedDraft.coverage ?? '',
        coverageSubEvents: restoredSubEvents,
        coverageCustomLabel: savedDraft.customCoverageLabel ?? '',
      });
      const restoredNarrowed = Boolean(
        (savedDraft.coverage ?? '').trim() &&
          restoredDisplay.trim() &&
          normalizeMatchText(restoredDisplay) !== normalizeMatchText(savedDraft.coverage ?? '')
      );
      if (Array.isArray(savedDraft.checklist) && savedDraft.checklist.length > 0) {
        lastChecklistContextKeyRef.current = buildChecklistContextKey(
          restoredInsurer,
          restoredPolicyType,
          savedDraft.coverage ?? '',
          restoredNarrowed ? restoredDisplay : undefined
        );
        setChecklist(savedDraft.checklist);
      } else {
        lastChecklistContextKeyRef.current = '';
      }
      setChecklistEditedInSession(Boolean(savedDraft.checklistEditedInSession));

      setEmailRecipient(savedDraft.emailRecipient || DEFAULT_CLAIM_OPENING_EMAIL);
      setEmailRecipientManuallyEdited(Boolean(savedDraft.emailRecipientManuallyEdited));
      setEmailSubject(savedDraft.emailSubject ?? '');
      setEmailBody(savedDraft.emailBody ?? '');
      setEmailContentManuallyEdited(Boolean(savedDraft.emailContentManuallyEdited));
      setNotifyWorkshop(savedDraft.notifyWorkshop !== false);
      setSelectedShopId(savedDraft.selectedShopId ?? '');
      setWorkshopMessage(savedDraft.workshopMessage ?? '');
      setWorkshopDispatches(
        Array.isArray(savedDraft.workshopDispatches) ? savedDraft.workshopDispatches : []
      );
      setSaveToDriveChecked(savedDraft.saveToDriveChecked !== false);
      setExternalEmailSentChecked(savedDraft.externalEmailSentChecked !== false);
      setExternalNoticeDate(savedDraft.externalNoticeDate || getTodayYmd());
      setExternalInsurerClaimNumber(savedDraft.externalInsurerClaimNumber ?? '');
      setExternalEmailChannel(
        savedDraft.externalEmailChannel || 'E-mail Outlook 2019 (.eml)'
      );
      setAutoDownloadEmlChecked(savedDraft.autoDownloadEmlChecked !== false);
      setTriggerWorkflowScheduleChecked(savedDraft.triggerWorkflowScheduleChecked !== false);
      setWorkflowTemplateKeyOverride(savedDraft.workflowTemplateKey ?? null);

      setHasActiveDraft(true);
      setDraftRestoredNotice(true);
      initialExistingSnapshotRef.current = existingClaim ? '__restored_edit_draft__' : null;
      setIsDraftHydrated(true);
      return;
    }

    setHasActiveDraft(false);
    setDraftRestoredNotice(false);
    setWhatsappSectionExpanded(false);
    setInlineExtractSummary(null);
    setChecklistEditedInSession(false);
    setExternalEmailSentChecked(true);
    setExternalNoticeDate(getTodayYmd());
    setExternalInsurerClaimNumber(existingClaim?.insurerClaimNumber ?? '');
    setExternalEmailChannel('E-mail Outlook 2019 (.eml)');
    setAutoDownloadEmlChecked(true);
    setTriggerWorkflowScheduleChecked(true);
    setWorkflowTemplateKeyOverride(existingClaim?.workflow?.templateKey ?? null);
    setEmailRecipientManuallyEdited(false);
    setEmailContentManuallyEdited(false);
    setSelectedSubEvents([]);
    setCustomCoverageLabel('');
    setShowCustomCoverageInput(false);
    setChecklistLearnScope('official');

    if (existingClaim) {
      const c = existingClaim;
      if (c.emailRecipient?.trim()) {
        setEmailRecipient(c.emailRecipient.trim());
        setEmailRecipientManuallyEdited(true);
      } else {
        setEmailRecipient(DEFAULT_CLAIM_OPENING_EMAIL);
      }
      setSelectedClientId(currentClients.some((cl) => cl.id === c.clientId) ? c.clientId : 'custom');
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
      setVehicleModel(c.vehicleModel ?? '');
      setOccurrenceTime(c.occurrenceTime ?? '');
      setOccurrenceLocation(c.occurrenceLocation ?? '');
      setOccurrenceCity(
        c.occurrenceCity ??
          ([c.clientAddress?.cidade, c.clientAddress?.estado].filter(Boolean).join('/') || '')
      );
      setIdentifiedDamages(c.identifiedDamages ?? '');
      setDriverInfo(c.driverInfo ?? { isInsured: true });
      setAutoInvolvement(c.autoInvolvement ?? 'segurado');
      setInsuredWorkshop(c.insuredWorkshop);
      const existingThirds = normalizeThirdPartiesList(c.thirdParties, c.thirdPartyInfo);
      setThirdParties(existingThirds.length > 0 ? existingThirds : [{ id: 'tp-1' }]);
      setWorkshopDispatches([]);
      if (c.autoDeclaration) {
        if (c.autoDeclaration.profileId) {
          setDeclarationProfileId(c.autoDeclaration.profileId);
          setDeclarationProfilePinned(true);
        } else {
          setDeclarationProfilePinned(false);
        }
        setDeclarationMode(c.autoDeclaration.mode);
        setDeclarationManualText(
          c.autoDeclaration.mode === 'manual' ? c.autoDeclaration.renderedText : ''
        );
        setIncludeDeclarationInEmail(c.autoDeclaration.includeInEmail !== false);
      } else {
        setDeclarationProfilePinned(false);
        setDeclarationMode('profile');
        setDeclarationManualText('');
        setIncludeDeclarationInEmail(true);
      }
      applyNormalizedContractedCoverages(
        c.contractedCoverages ?? [],
        c.contractedCoverageDetails
      );
      const restoredSubEvents = Array.isArray(c.coverageSubEvents) ? c.coverageSubEvents : [];
      const restoredCustomLabel =
        c.coverageCustomLabel?.trim() ||
        (restoredSubEvents.length === 0 &&
        c.coverageDisplay?.trim() &&
        normalizeMatchText(c.coverageDisplay) !== normalizeMatchText(c.coverage)
          ? c.coverageDisplay.trim()
          : '');
      const restoredDisplay = resolveEffectiveCoverageDisplay({
        coverage: c.coverage,
        coverageDisplay: c.coverageDisplay,
        coverageSubEvents: restoredSubEvents,
        coverageCustomLabel: restoredCustomLabel,
      });
      setCoverage(c.coverage);
      setSelectedSubEvents(restoredSubEvents);
      setCustomCoverageLabel(restoredCustomLabel);
      setShowCustomCoverageInput(Boolean(restoredCustomLabel));
      lastChecklistContextKeyRef.current = buildChecklistContextKey(
        c.insurer === 'A definir' ? 'Porto Seguro' : c.insurer,
        c.policyType,
        c.coverage,
        restoredDisplay
      );
      setChecklist(c.checklist);
      const claimClient = currentClients.find((cl) => cl.id === c.clientId);
      const claimPol = claimClient?.policies.find(
        (p) =>
          p.id === c.policyId ||
          (c.policyNumber &&
            p.policyNumber.trim().toLowerCase() === c.policyNumber.trim().toLowerCase())
      );
      const resolvedExistingDoc = c.policyDocument ?? claimPol?.policyDocument ?? null;
      setSavedPolicyDocRef(resolvedExistingDoc);
      setPolicyFileInfo(null);
      if (resolvedExistingDoc?.fileId) {
        void loadStoredPolicyFile(resolvedExistingDoc.fileId).then((loaded) => {
          if (loaded?.base64) {
            setPolicyFileInfo((prev) =>
              prev?.base64
                ? prev
                : { name: loaded.name, mimeType: loaded.mimeType, base64: loaded.base64 }
            );
          }
        });
      }
      setStep(prefill?.existingClaimToDispatch ? 2 : 1);
      setIsDraftHydrated(true);
      return;
    }

    const incomingPrefill = skipDraft ? null : prefill;

    lastChecklistContextKeyRef.current = '';
    setStep(1);
    setShowAllCreatedForms(false);
    setOccurrenceDate(incomingPrefill?.occurrenceDate || todayYMD);
    setEstimatedLoss('');
    setOccurrenceDescription(incomingPrefill?.occurrenceDescription ?? '');
    setVehicleModel(incomingPrefill?.vehicleModel ?? '');
    setOccurrenceTime(incomingPrefill?.occurrenceTime ?? '');
    setOccurrenceLocation(incomingPrefill?.occurrenceLocation ?? '');
    setOccurrenceCity(incomingPrefill?.occurrenceCity ?? '');
    setIdentifiedDamages(incomingPrefill?.identifiedDamages ?? '');
    setDriverInfo(incomingPrefill?.driverInfo ?? { isInsured: true });
    setAutoInvolvement(incomingPrefill?.autoInvolvement ?? 'segurado');
    setInsuredWorkshop(incomingPrefill?.insuredWorkshop);
    const prefillThirds = normalizeThirdPartiesList(
      incomingPrefill?.thirdParties,
      incomingPrefill?.thirdPartyInfo
    );
    setThirdParties(prefillThirds.length > 0 ? prefillThirds : [{ id: 'tp-1' }]);
    setWorkshopDispatches([]);
    setDeclarationProfilePinned(Boolean(incomingPrefill?.autoDeclaration?.profileId));
    if (incomingPrefill?.autoDeclaration?.profileId) {
      setDeclarationProfileId(incomingPrefill.autoDeclaration.profileId);
    }
    setDeclarationMode(incomingPrefill?.autoDeclaration?.mode ?? 'profile');
    setDeclarationManualText(
      incomingPrefill?.autoDeclaration?.mode === 'manual'
        ? incomingPrefill.autoDeclaration.renderedText
        : ''
    );
    setIncludeDeclarationInEmail(incomingPrefill?.autoDeclaration?.includeInEmail !== false);
    setAssistCompany('');
    setAssistContact('');
    setAssistPhone('');

    if (incomingPrefill?.policyPdfBase64 && incomingPrefill.policyFileName) {
      const incomingFile = {
        name: incomingPrefill.policyFileName,
        mimeType: incomingPrefill.policyMimeType || 'application/pdf',
        base64: incomingPrefill.policyPdfBase64,
      };
      setPolicyFileInfo(incomingFile);
      setSavedPolicyDocRef(null);
      void saveStoredPolicyFile(incomingFile).then((ref) => {
        setSavedPolicyDocRef(ref);
      });
    } else {
      setPolicyFileInfo(null);
      setSavedPolicyDocRef(null);
    }

    const incomingWaAlias = (incomingPrefill?.whatsappAlias ?? '').trim();
    const incomingWaPhone = (incomingPrefill?.whatsappPhone ?? '').trim();
    const incomingWaRelation = (incomingPrefill?.whatsappContactRelation ?? '').trim();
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
    if (
      incomingPrefill?.fromPolicyImport ||
      incomingPrefill?.policyNumber ||
      incomingPrefill?.contractedCoverages?.length
    ) {
      const safeImportedName = incomingPrefill.name?.trim() ?? '';
      const safeImportedDoc = !isPlaceholderDocumentId(incomingPrefill.documentId)
        ? (incomingPrefill.documentId ?? '').trim()
        : '';
      const safeImportedPhone = !isPlaceholderPhone(incomingPrefill.phone)
        ? (incomingPrefill.phone ?? '').trim()
        : '';
      const safeImportedEmail =
        incomingPrefill.email?.trim() && !isBrokerEmail(incomingPrefill.email)
          ? incomingPrefill.email.trim()
          : '';
      const safeClientAddr =
        incomingPrefill.clientAddress &&
        !isBrokerCorrespondenceAddress(incomingPrefill.clientAddress)
          ? incomingPrefill.clientAddress
          : EMPTY_ADDRESS;
      const safeRiskAddr =
        incomingPrefill.riskAddress && !isBrokerCorrespondenceAddress(incomingPrefill.riskAddress)
          ? incomingPrefill.riskAddress
          : safeClientAddr;
      const effectiveClientAddr = safeClientAddr.logradouro ? safeClientAddr : safeRiskAddr;

      setClientName(safeImportedName);
      setClientDocumentId(safeImportedDoc);
      setClientPhone(safeImportedPhone);
      setClientEmail(safeImportedEmail);
      setBoletoStatus(incomingPrefill.boletoStatus ?? 'Não localizado');
      setPaymentMethod(incomingPrefill.paymentMethod ?? '');
      setClientAddress(effectiveClientAddr);
      setRiskAddress(safeRiskAddr);
      setBankAccount({ ...EMPTY_BANK_ACCOUNT, holderCpf: safeImportedDoc });
      setManualInsurer(incomingPrefill.insurer || 'Seguros Unimed');
      setManualPolicyNumber(incomingPrefill.policyNumber || '');
      setManualPolicyType(incomingPrefill.policyType || 'Residencial');
      setManualVigenciaStart(incomingPrefill.vigenciaStart || todayYMD);
      setManualVigenciaEnd(incomingPrefill.vigenciaEnd || todayYMD);
      setManualPlate(incomingPrefill.vehiclePlate || '');
      if (incomingPrefill.vehicleModel) setVehicleModel(incomingPrefill.vehicleModel);
      const cityFromAddr = [
        safeRiskAddr.cidade || safeClientAddr.cidade,
        safeRiskAddr.estado || safeClientAddr.estado,
      ]
        .filter(Boolean)
        .join('/');
      if (cityFromAddr && !incomingPrefill.occurrenceCity) setOccurrenceCity(cityFromAddr);
      applyNormalizedContractedCoverages(
        incomingPrefill.contractedCoverages ?? [],
        incomingPrefill.contractedCoverageDetails
      );

      const candidate: ImportedPolicyCandidate = {
        name: safeImportedName || undefined,
        documentId: safeImportedDoc || undefined,
        phone: safeImportedPhone || undefined,
        email: safeImportedEmail || undefined,
        insurer: incomingPrefill.insurer || 'Seguros Unimed',
        policyNumber: incomingPrefill.policyNumber || undefined,
        policyType: incomingPrefill.policyType || 'Residencial',
        vigenciaStart: incomingPrefill.vigenciaStart || todayYMD,
        vigenciaEnd: incomingPrefill.vigenciaEnd || todayYMD,
        vehiclePlate: incomingPrefill.vehiclePlate || undefined,
        vehicleModel: incomingPrefill.vehicleModel || undefined,
        address: effectiveClientAddr.logradouro ? effectiveClientAddr : undefined,
        riskAddress: safeRiskAddr.logradouro ? safeRiskAddr : undefined,
        contractedCoverages: incomingPrefill.contractedCoverages,
        contractedCoverageDetails: incomingPrefill.contractedCoverageDetails,
        boletoStatus: incomingPrefill.boletoStatus,
      };

      const analysis = analyzeImportedPolicyClientConflict({
        candidate,
        clients: currentClients,
        currentSelectedClientId: incomingPrefill.clientId,
      });

      if (analysis.status === 'conflict' && analysis.matchedClient) {
        setSelectedClientId('custom');
        setSelectedPolicyId('manual');
        setPolicyClientConflict({
          analysis,
          updateExistingContactAndDoc: false,
        });
      } else if (analysis.status === 'clean_match' && analysis.matchedClient) {
        const upsertFn = onUpsertClientRef.current;
        const resolvedClient = upsertFn
          ? upsertFn(
              buildClientRecordFromInput({
                id: analysis.matchedClient.id,
                name: candidate.name || analysis.matchedClient.name,
                documentId: candidate.documentId || analysis.matchedClient.documentId,
                phone: candidate.phone || analysis.matchedClient.phone,
                email: candidate.email || analysis.matchedClient.email,
                boletoStatus: candidate.boletoStatus ?? analysis.matchedClient.boletoStatus,
                address: candidate.address ?? analysis.matchedClient.address,
                bankAccount: analysis.matchedClient.bankAccount,
                policy: candidate.insurer
                  ? {
                      insurer: candidate.insurer,
                      policyNumber: candidate.policyNumber,
                      type: candidate.policyType,
                      vigenciaStart: candidate.vigenciaStart,
                      vigenciaEnd: candidate.vigenciaEnd,
                      plate: candidate.vehiclePlate,
                      vehicleModel: candidate.vehicleModel,
                      riskAddress: candidate.riskAddress,
                      contractedCoverages: candidate.contractedCoverages,
                      contractedCoverageDetails: candidate.contractedCoverageDetails,
                    }
                  : undefined,
              })
            )
          : analysis.matchedClient;
        setSelectedClientId(resolvedClient.id);
        setClientName(resolvedClient.name);
        if (resolvedClient.documentId) {
          setClientDocumentId(resolvedClient.documentId);
          setBankAccount((prev) => ({
            ...prev,
            holderCpf: prev.holderCpf || resolvedClient.documentId || '',
          }));
        }
        if (resolvedClient.phone && !safeImportedPhone) setClientPhone(resolvedClient.phone);
        if (resolvedClient.email && !safeImportedEmail) setClientEmail(resolvedClient.email);
        if (resolvedClient.address && !effectiveClientAddr.logradouro) {
          setClientAddress(resolvedClient.address);
        }
        if (resolvedClient.bankAccount) {
          setBankAccount(resolvedClient.bankAccount);
        }
        const matchedPol = pickBestClientPolicy(resolvedClient, {
          policyNumber: candidate.policyNumber,
          insurer: candidate.insurer,
          policyType: candidate.policyType,
        });
        setSelectedPolicyId(matchedPol?.id ?? 'manual');
        setClientAutoStatusNote(
          `Apólice vinculada automaticamente ao cadastro de "${resolvedClient.name}".`
        );
      } else if (isValidRegisterableClientName(candidate.name) && onUpsertClientRef.current) {
        const createdClient = onUpsertClientRef.current(
          buildClientRecordFromInput({
            name: candidate.name!,
            documentId: candidate.documentId,
            phone: candidate.phone,
            email: candidate.email,
            boletoStatus: candidate.boletoStatus ?? 'Não localizado',
            address: candidate.address,
            policy: candidate.insurer
              ? {
                  insurer: candidate.insurer,
                  policyNumber: candidate.policyNumber,
                  type: candidate.policyType,
                  vigenciaStart: candidate.vigenciaStart,
                  vigenciaEnd: candidate.vigenciaEnd,
                  plate: candidate.vehiclePlate,
                  vehicleModel: candidate.vehicleModel,
                  riskAddress: candidate.riskAddress,
                  contractedCoverages: candidate.contractedCoverages,
                  contractedCoverageDetails: candidate.contractedCoverageDetails,
                }
              : undefined,
          })
        );
        setSelectedClientId(createdClient.id);
        const createdPol = pickBestClientPolicy(createdClient, {
          policyNumber: candidate.policyNumber,
          insurer: candidate.insurer,
          policyType: candidate.policyType,
        });
        setSelectedPolicyId(createdPol?.id ?? 'manual');
        setClientAutoStatusNote(
          `Cliente "${createdClient.name}" cadastrado automaticamente pela apólice.`
        );
      } else {
        setSelectedClientId('custom');
        setSelectedPolicyId('manual');
      }

      setIsDraftHydrated(true);
      return;
    }

    const normalizePhoneDigits = (p?: string) => {
      const digits = (p ?? '').replace(/\D/g, '');
      return digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
    };
    const prefillPhoneDigits = normalizePhoneDigits(incomingPrefill?.phone || incomingWaPhone);
    const lookupName = (incomingPrefill?.name || incomingWaAlias).trim().toLowerCase();

    const matchedClient =
      (incomingPrefill?.clientId && currentClients.find((c) => c.id === incomingPrefill.clientId)) ||
      ((lookupName || prefillPhoneDigits) &&
        currentClients.find((c) => {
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
      setBoletoStatus(incomingPrefill?.boletoStatus ?? matchedClient.boletoStatus);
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
        applyNormalizedContractedCoverages(
          firstPolicy.contractedCoverages ?? [],
          firstPolicy.contractedCoverageDetails
        );
        if (firstPolicy.vehicleModel) setVehicleModel(firstPolicy.vehicleModel);
        if (firstPolicy.declarationProfileId) {
          setDeclarationProfileId(firstPolicy.declarationProfileId);
          setDeclarationProfilePinned(true);
        }
        if (firstPolicy.policyDocument?.fileId && !incomingPrefill?.policyPdfBase64) {
          setSavedPolicyDocRef(firstPolicy.policyDocument);
          void loadStoredPolicyFile(firstPolicy.policyDocument.fileId).then((loaded) => {
            if (loaded?.base64) {
              setPolicyFileInfo((prev) =>
                prev?.base64
                  ? prev
                  : { name: loaded.name, mimeType: loaded.mimeType, base64: loaded.base64 }
              );
            }
          });
        }
        const matchedAddr = firstPolicy.riskAddress ?? matchedClient.address;
        if (matchedAddr && !isBrokerCorrespondenceAddress(matchedAddr)) {
          const cityStr = [matchedAddr.cidade, matchedAddr.estado].filter(Boolean).join('/');
          if (cityStr && !incomingPrefill?.occurrenceCity) setOccurrenceCity(cityStr);
        }
      } else {
        setSelectedPolicyId('manual');
        setRiskAddress(matchedClient.address ?? EMPTY_ADDRESS);
        setContractedCoverages([]);
      }
    } else {
      setSelectedClientId('custom');
      setClientName(incomingPrefill?.name ?? '');
      setClientDocumentId(incomingPrefill?.documentId ?? '');
      setClientPhone(incomingPrefill?.phone ?? '');
      setClientEmail(incomingPrefill?.email ?? '');
      setBoletoStatus(incomingPrefill?.boletoStatus ?? 'Não localizado');
      setPaymentMethod('');
      setClientAddress(EMPTY_ADDRESS);
      setRiskAddress(EMPTY_ADDRESS);
      setBankAccount({ ...EMPTY_BANK_ACCOUNT, holderCpf: incomingPrefill?.documentId ?? '' });
      setSelectedPolicyId('manual');
      setManualInsurer(incomingPrefill?.insurer || 'Porto Seguro');
      setManualPolicyNumber(incomingPrefill?.policyNumber || '');
      setManualPolicyType(incomingPrefill?.policyType || 'Auto');
      setManualVigenciaStart(incomingPrefill?.vigenciaStart || todayYMD);
      const nextYear = new Date();
      nextYear.setFullYear(nextYear.getFullYear() + 1);
      setManualVigenciaEnd(incomingPrefill?.vigenciaEnd || nextYear.toISOString().slice(0, 10));
      setManualPlate(incomingPrefill?.vehiclePlate || '');
      setContractedCoverages([]);
    }
    setIsDraftHydrated(true);
  }, [isOpen, prefill, todayYMD, draftResetNonce]);

  const activeClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId),
    [clients, selectedClientId]
  );

  const filteredClientMatches = useMemo(
    () => findClientMatchesByQuery(clientName, clients, 8),
    [clientName, clients]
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
  const effectiveVehicleModel = vehicleModel.trim() || selectedPolicy?.vehicleModel || '';
  const effectivePolicyDocRef: StoredPolicyDocumentRef | null =
    savedPolicyDocRef ??
    selectedPolicy?.policyDocument ??
    (prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit)?.policyDocument ??
    null;

  useEffect(() => {
    if (!isOpen) return;
    if (policyFileInfo?.base64) return;
    if (!effectivePolicyDocRef?.fileId) return;
    let active = true;
    void loadStoredPolicyFile(effectivePolicyDocRef.fileId).then((loaded) => {
      if (!active || !loaded?.base64) return;
      setPolicyFileInfo((prev) =>
        prev?.base64
          ? prev
          : { name: loaded.name, mimeType: loaded.mimeType, base64: loaded.base64 }
      );
    });
    return () => {
      active = false;
    };
  }, [isOpen, effectivePolicyDocRef?.fileId, policyFileInfo?.base64]);

  const suggestedCity = useMemo(() => {
    const addr = !isBrokerCorrespondenceAddress(riskAddress) && riskAddress.cidade
      ? riskAddress
      : !isBrokerCorrespondenceAddress(clientAddress) && clientAddress.cidade
        ? clientAddress
        : null;
    if (!addr) return '';
    return [addr.cidade, addr.estado].filter(Boolean).join('/');
  }, [riskAddress, clientAddress]);

  const activeDeclarationProfile = useMemo(() => {
    if (declarationProfilePinned) {
      const exact = resolvedAutoProfiles.find((p) => p.id === declarationProfileId);
      if (exact) return exact;
    }
    return resolveBestAutoDeclarationProfile({
      profiles: resolvedAutoProfiles,
      preferredProfileId: selectedPolicy?.declarationProfileId,
      insurer: effectiveInsurer,
      involvement: autoInvolvement,
      driverIsDifferent: !driverInfo.isInsured,
      coverage,
    });
  }, [
    resolvedAutoProfiles,
    declarationProfilePinned,
    declarationProfileId,
    selectedPolicy?.declarationProfileId,
    effectiveInsurer,
    autoInvolvement,
    driverInfo.isInsured,
    coverage,
  ]);

  useEffect(() => {
    if (!declarationProfilePinned && activeDeclarationProfile?.id) {
      setDeclarationProfileId(activeDeclarationProfile.id);
    }
  }, [declarationProfilePinned, activeDeclarationProfile?.id]);

  const renderedAutoDeclaration = useMemo(
    () =>
      renderAutoDeclarationText(activeDeclarationProfile, {
        clientName,
        clientDocumentId,
        occurrenceDate,
        occurrenceTime,
        occurrenceLocation,
        occurrenceCity,
        vehicleModel: effectiveVehicleModel,
        vehiclePlate: effectivePlate,
        occurrenceDescription,
        identifiedDamages,
        autoInvolvement,
        thirdParties,
        thirdPartyInfo,
        driverInfo,
        policyNumber: effectivePolicyNumber,
        insurer: effectiveInsurer,
      }),
    [
      activeDeclarationProfile,
      clientName,
      clientDocumentId,
      occurrenceDate,
      occurrenceTime,
      occurrenceLocation,
      occurrenceCity,
      effectiveVehicleModel,
      effectivePlate,
      occurrenceDescription,
      identifiedDamages,
      autoInvolvement,
      thirdParties,
      thirdPartyInfo,
      driverInfo,
      effectivePolicyNumber,
      effectiveInsurer,
    ]
  );

  const effectiveDeclarationText =
    declarationMode === 'manual' ? declarationManualText : renderedAutoDeclaration;

  const validityCheck = checkPolicyValidity(
    occurrenceDate,
    effectiveVigenciaStart,
    effectiveVigenciaEnd
  );
  const isOutOfValidity = !validityCheck.valid;
  const isBoletoUnpaid = boletoStatus !== 'Pago';
  const canSavePreliminary = Boolean(clientName.trim() || whatsappAlias.trim());
  const canOpenClaim = Boolean(clientName.trim()) && !isOutOfValidity && !isBoletoUnpaid;

  const policyTypeOptions = useMemo(() => {
    const base = getAllPolicyTypeNames(policyTypes);
    if (
      effectivePolicyType &&
      !base.some((p) => normalizePolicyTypeKey(p) === normalizePolicyTypeKey(effectivePolicyType))
    ) {
      return [...base, effectivePolicyType];
    }
    return base;
  }, [policyTypes, effectivePolicyType]);

  // Dynamic coverages: separate all coverages into individual buttons, preserve short PI/N/A details, and deduplicate equivalents
  const availableCoverageEntries: ParsedCoverageEntry[] = useMemo(() => {
    const normInsurer = effectiveInsurer.trim().toLowerCase();
    const normType = normalizePolicyTypeKey(effectivePolicyType);
    const insurerTypeRules = rules.filter(
      (r) =>
        r.insurer.trim().toLowerCase() === normInsurer &&
        normalizePolicyTypeKey(r.policyType) === normType
    );
    const fromInsurerRules = insurerTypeRules.flatMap((r) => [
      ...(Array.isArray(r.customCoverages) ? r.customCoverages : []),
      ...(!r.applyToAllCoverages && r.coverage && r.coverage !== 'Todas as coberturas'
        ? [r.coverage]
        : []),
    ]);

    if (contractedCoverages.length > 0 && selectedPolicyId === 'manual') {
      return mergeCoveragesWithoutDuplicates(
        contractedCoverages,
        fromInsurerRules,
        contractedCoverageDetails
      );
    }

    const base = getDefaultCoveragesForPolicyType(effectivePolicyType, policyTypes);
    const fromOtherRules = rules
      .filter((r) => normalizePolicyTypeKey(r.policyType) === normType && !r.applyToAllCoverages)
      .map((r) => r.coverage)
      .filter((c) => c && c !== 'Todas as coberturas');

    return mergeCoveragesWithoutDuplicates(
      contractedCoverages,
      [...base, ...fromInsurerRules, ...fromOtherRules],
      contractedCoverageDetails
    );
  }, [
    effectiveInsurer,
    effectivePolicyType,
    rules,
    contractedCoverages,
    contractedCoverageDetails,
    selectedPolicyId,
    policyTypes,
  ]);

  const availableCoverages = useMemo(
    () => availableCoverageEntries.map((entry) => entry.name),
    [availableCoverageEntries]
  );

  useEffect(() => {
    if (prefill?.existingClaimToDispatch) return;
    if (!availableCoverages.includes(coverage)) {
      const normInsurer = effectiveInsurer.trim().toLowerCase();
      const normType = normalizePolicyTypeKey(effectivePolicyType);
      const insurerRule = rules.find(
        (r) =>
          r.insurer.trim().toLowerCase() === normInsurer &&
          normalizePolicyTypeKey(r.policyType) === normType
      );
      const fallbackRuleCov =
        insurerRule?.customCoverages?.[0] ??
        (insurerRule && !insurerRule.applyToAllCoverages ? insurerRule.coverage : '');
      setCoverage(availableCoverages[0] ?? fallbackRuleCov ?? '');
      setSelectedSubEvents([]);
      setCustomCoverageLabel('');
      setShowCustomCoverageInput(false);
    }
  }, [availableCoverages, coverage, effectiveInsurer, effectivePolicyType, rules, prefill]);

  const compositeSubOptions = useMemo(
    () => extractCompositeCoverageOptions(coverage),
    [coverage]
  );

  const effectiveCoverageDisplay = useMemo(
    () =>
      resolveEffectiveCoverageDisplay({
        coverage,
        coverageSubEvents: selectedSubEvents,
        coverageCustomLabel: customCoverageLabel,
      }),
    [coverage, selectedSubEvents, customCoverageLabel]
  );

  const isCoverageNarrowed = Boolean(
    coverage.trim() &&
      effectiveCoverageDisplay.trim() &&
      normalizeMatchText(effectiveCoverageDisplay) !== normalizeMatchText(coverage)
  );

  const checklistContextKey = useMemo(
    () =>
      buildChecklistContextKey(
        effectiveInsurer,
        effectivePolicyType,
        coverage,
        isCoverageNarrowed ? effectiveCoverageDisplay : undefined
      ),
    [effectiveInsurer, effectivePolicyType, coverage, isCoverageNarrowed, effectiveCoverageDisplay]
  );

  const resolvedChecklistInfo = useMemo(
    () =>
      resolveChecklistForContext({
        rules,
        previousClaims: claims,
        insurer: effectiveInsurer,
        policyType: effectivePolicyType,
        coverage,
        specificCoverage: isCoverageNarrowed ? effectiveCoverageDisplay : undefined,
      }),
    [
      rules,
      claims,
      effectiveInsurer,
      effectivePolicyType,
      coverage,
      isCoverageNarrowed,
      effectiveCoverageDisplay,
    ]
  );

  const matchedRule: InsurerRule | undefined = resolvedChecklistInfo.matchedRule;

  useEffect(() => {
    if (!isCoverageNarrowed) {
      setChecklistLearnScope('official');
      return;
    }
    setChecklistLearnScope(resolvedChecklistInfo.specificExactRule ? 'specific' : 'official');
  }, [isCoverageNarrowed, effectiveCoverageDisplay, resolvedChecklistInfo.specificExactRule]);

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
    if (!isOpen) return;
    if (lastChecklistContextKeyRef.current === checklistContextKey) {
      return;
    }
    const prevBaseKey = lastChecklistContextKeyRef.current.split('|').slice(0, 3).join('|');
    const nextBaseKey = checklistContextKey.split('|').slice(0, 3).join('|');
    lastChecklistContextKeyRef.current = checklistContextKey;

    // If only sub-event changed while staying under the same official coverage and the user already
    // customized the checklist in this session, keep their edits unless the sub-event has its own dedicated rule.
    if (
      prevBaseKey === nextBaseKey &&
      checklistEditedInSession &&
      resolvedChecklistInfo.matchedScope !== 'specific-event'
    ) {
      return;
    }

    setChecklist(
      resolvedChecklistInfo.items.map((label, idx) => ({
        id: `chk-${Date.now()}-${idx + 1}`,
        label,
        received: false,
      }))
    );
    setEditingChecklistItemId(null);
    setEditingChecklistItemText('');
    setChecklistInlineError(null);
    setChecklistEditedInSession(false);
  }, [
    isOpen,
    checklistContextKey,
    resolvedChecklistInfo.items,
    resolvedChecklistInfo.matchedScope,
    checklistEditedInSession,
  ]);

  const currentChecklistLabels = useMemo(
    () => checklist.map((item) => item.label.trim()).filter(Boolean),
    [checklist]
  );

  const checklistDiffersFromSaved = useMemo(
    () => !areChecklistLabelsEqual(currentChecklistLabels, resolvedChecklistInfo.items),
    [currentChecklistLabels, resolvedChecklistInfo.items]
  );

  const canRestoreBaseline = useMemo(
    () => !areChecklistLabelsEqual(currentChecklistLabels, resolvedChecklistInfo.baselineItems),
    [currentChecklistLabels, resolvedChecklistInfo.baselineItems]
  );

  const checklistLearningTargetCoverage =
    isCoverageNarrowed && checklistLearnScope === 'specific'
      ? effectiveCoverageDisplay
      : coverage;

  const driveFolderPreview = useMemo(
    () =>
      buildDriveFolderPath(
        clientName || 'Cliente',
        occurrenceDate,
        effectivePolicyType,
        effectiveCoverageDisplay || 'Cobertura'
      ),
    [clientName, occurrenceDate, effectivePolicyType, effectiveCoverageDisplay]
  );

  const matchingPdfTemplates = useMemo(() => {
    const stripGenericInsurerWords = (value: string): string => {
      const cleaned = normalizeMatchText(value)
        .replace(/\b(seguros|seguradora|seguradoras|cia|companhia|s\/a|sa)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return cleaned.length >= 3 ? cleaned : normalizeMatchText(value);
    };

    const normInsurer = normalizeMatchText(effectiveInsurer);
    const coreInsurer = stripGenericInsurerWords(effectiveInsurer);
    const normPolicyType = normalizePolicyTypeKey(effectivePolicyType);

    if (!normInsurer || !normPolicyType) return [];

    return templates.filter((t) => {
      const tNormIns = normalizeMatchText(t.insurer);
      const tCoreIns = stripGenericInsurerWords(t.insurer);
      const insurerMatch =
        tNormIns === normInsurer ||
        tCoreIns === coreInsurer ||
        (coreInsurer.length >= 4 &&
          tCoreIns.length >= 4 &&
          (tCoreIns.includes(coreInsurer) || coreInsurer.includes(tCoreIns)));

      if (!insurerMatch) return false;

      return t.policyTypes.some((pt) => {
        const normPt = normalizePolicyTypeKey(pt);
        if (!normPt) return false;
        if (normPt === normPolicyType) return true;
        return (
          normPt.length >= 4 &&
          normPolicyType.length >= 4 &&
          (normPolicyType.includes(normPt) || normPt.includes(normPolicyType))
        );
      });
    });
  }, [templates, effectiveInsurer, effectivePolicyType]);

  const otherPdfTemplates = useMemo(() => {
    const matchingIds = new Set(matchingPdfTemplates.map((t) => t.id));
    return templates.filter((t) => !matchingIds.has(t.id));
  }, [templates, matchingPdfTemplates]);

  const resolvedWorkflowTemplateKey = useMemo<WorkflowTemplateKey>(
    () =>
      workflowTemplateKeyOverride ??
      resolveTemplateKeyForPolicyType(effectivePolicyType, policyTypes),
    [workflowTemplateKeyOverride, effectivePolicyType, policyTypes]
  );

  const activeWorkflowTemplate = useMemo(
    () =>
      workflowConfig.templates[resolvedWorkflowTemplateKey] ??
      workflowConfig.templates.generico,
    [workflowConfig, resolvedWorkflowTemplateKey]
  );

  const scheduledPreviewSteps = useMemo(() => {
    const baseYmd = externalNoticeDate || getTodayYmd();
    return activeWorkflowTemplate.steps
      .filter((s) => s.enabled !== false)
      .map((s) => {
        if (s.triggerType === 'on_notice') {
          const dueYmd = addDaysYmd(baseYmd, s.offsetDays);
          return {
            stepKey: s.stepKey,
            title: s.title,
            dueLabel: formatYmdBR(dueYmd),
            offsetLabel: s.offsetDays === 0 ? 'Hoje (D+0)' : `D+${s.offsetDays}`,
          };
        }
        return {
          stepKey: s.stepKey,
          title: s.title,
          dueLabel:
            s.offsetDays > 0
              ? `+${s.offsetDays} dia(s) após etapa anterior`
              : 'Ativada por evento',
          offsetLabel: 'Por evento',
        };
      });
  }, [activeWorkflowTemplate, externalNoticeDate]);

  const plannedEmailAttachmentNames = useMemo(() => {
    const list: string[] = [];
    if (effectivePolicyType === 'Auto' && includeDeclarationInEmail && effectiveDeclarationText.trim()) {
      list.push(
        buildAutoDeclarationPdfFileName({
          vehiclePlate: effectivePlate,
          protocol: prefill?.existingClaimToDispatch?.protocol ?? prefill?.existingClaimToEdit?.protocol ?? 'NOVO',
          clientName,
        })
      );
    }
    for (const tpl of matchingPdfTemplates) {
      list.push(`${tpl.name.slice(0, 45).replace(/[^a-zA-Z0-9-_]/g, '_')}.pdf`);
    }
    const policyDocName = policyFileInfo?.name || effectivePolicyDocRef?.name;
    if (policyDocName) {
      list.push(formatPolicyAttachmentName(policyDocName, effectivePolicyNumber));
    }
    return list;
  }, [
    effectivePolicyType,
    includeDeclarationInEmail,
    effectiveDeclarationText,
    effectivePlate,
    prefill,
    clientName,
    matchingPdfTemplates,
    policyFileInfo?.name,
    effectivePolicyDocRef?.name,
    effectivePolicyNumber,
  ]);

  const compatibleShops = useMemo(() => {
    const exact = repairShops.filter((s) => s.insurers.includes(effectiveInsurer));
    return exact.length > 0 ? exact : repairShops;
  }, [repairShops, effectiveInsurer]);

  // Derived workshop dispatch buckets from Step 1 (Insured + Third Parties)
  const indicatedWorkshopBuckets = useMemo(() => {
    if (effectivePolicyType !== 'Auto') return [];

    type BucketEntry = {
      targetLabel: string;
      lines: string[];
    };
    const byShop = new Map<
      string,
      {
        shopId: string;
        shopName: string;
        city?: string;
        phone?: string;
        email?: string;
        entries: BucketEntry[];
      }
    >();

    const pushToBucket = (shop: WorkshopIndication, entry: BucketEntry) => {
      if (!shop.shopId) return;
      const liveShop = repairShops.find((s) => s.id === shop.shopId);
      const existing = byShop.get(shop.shopId);
      if (existing) {
        existing.entries.push(entry);
      } else {
        byShop.set(shop.shopId, {
          shopId: shop.shopId,
          shopName: liveShop?.name ?? shop.shopName,
          city: liveShop?.city ?? shop.city,
          phone: liveShop?.phone ?? shop.phone,
          email: liveShop?.email ?? shop.email,
          entries: [entry],
        });
      }
    };

    if (autoInvolvement !== 'terceiro' && insuredWorkshop?.shopId) {
      const contactLine = clientPhone.trim() || whatsappPhone.trim() || 'A informar';
      const extraAttendLine =
        whatsappAlias.trim() || (whatsappPhone.trim() && whatsappPhone.trim() !== clientPhone.trim())
          ? `• Atendimento (WhatsApp): ${whatsappAlias.trim() || 'Contato'}${
              whatsappPhone.trim() ? ` — ${whatsappPhone.trim()}` : ''
            }`
          : '';
      pushToBucket(insuredWorkshop, {
        targetLabel: `Segurado${effectivePlate ? ` · ${effectivePlate}` : ''}`,
        lines: [
          `[SEGURADO]`,
          `• Cliente: ${clientName || 'A informar'}`,
          `• Veículo / Placa: ${[effectiveVehicleModel, effectivePlate].filter(Boolean).join(' — ') || 'A informar'}`,
          `• Seguradora: ${effectiveInsurer}`,
          `• Contato: ${contactLine}`,
          ...(extraAttendLine ? [extraAttendLine] : []),
        ],
      });
    }

    if (autoInvolvement !== 'segurado') {
      thirdParties.forEach((tp, idx) => {
        if (!tp.workshop?.shopId) return;
        const prefix = thirdParties.length > 1 ? `Terceiro ${idx + 1}` : 'Terceiro';
        const plateUpper = tp.vehiclePlate?.trim().toUpperCase() || '';
        pushToBucket(tp.workshop, {
          targetLabel: `${prefix}${plateUpper ? ` · ${plateUpper}` : ''}`,
          lines: [
            `[${prefix.toUpperCase()} — RCF-V]`,
            `• Nome: ${tp.name?.trim() || 'A informar'}`,
            `• Veículo / Placa: ${[tp.vehicleModel?.trim(), plateUpper].filter(Boolean).join(' — ') || 'A informar'}`,
            `• Seguradora (Segurado ${clientName || 'N/I'}): ${effectiveInsurer}`,
            `• Telefone do Terceiro: ${tp.phone?.trim() || 'A informar'}`,
          ],
        });
      });
    }

    return Array.from(byShop.values()).map((bucket) => {
      const intro =
        bucket.entries.length > 1
          ? `Encaminhamos atendimento de sinistro Auto (${bucket.entries.length} veículos envolvidos) para agendamento de vistoria/reparo:`
          : `Encaminhamos novo atendimento de sinistro Auto para agendamento de vistoria/reparo:`;
      const bodyBlocks = bucket.entries.map((e) => e.lines.join('\n')).join('\n\n');
      const message = `Olá ${bucket.shopName},\n\n${intro}\n\n${bodyBlocks}\n\nFavor confirmar disponibilidade para recebimento do(s) veículo(s).`;
      return {
        ...bucket,
        targets: bucket.entries.map((e) => e.targetLabel),
        defaultMessage: message,
      };
    });
  }, [
    effectivePolicyType,
    autoInvolvement,
    insuredWorkshop,
    thirdParties,
    repairShops,
    clientName,
    clientPhone,
    whatsappAlias,
    whatsappPhone,
    effectivePlate,
    effectiveVehicleModel,
    effectiveInsurer,
  ]);

  useEffect(() => {
    if (step !== 2) return;

    const riskText = riskAddress.logradouro
      ? `${riskAddress.logradouro}, ${riskAddress.numero} - ${riskAddress.bairro} - ${riskAddress.cidade}/${riskAddress.estado}`
      : 'A confirmar';

    const resolvedRelation =
      whatsappRelationPreset === 'Outro'
        ? whatsappRelationCustom.trim()
        : whatsappRelationPreset.trim();

    const existing = prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit;
    const built = buildOpeningEmailFromConfig(
      {
        protocol: existing?.protocol ?? 'SIN-NOVO',
        insurerClaimNumber: existing?.insurerClaimNumber,
        insurer: effectiveInsurer,
        clientName,
        clientDocumentId,
        clientPhone,
        whatsappAlias,
        whatsappPhone,
        whatsappRelation: resolvedRelation,
        clientEmail,
        policyNumber: effectivePolicyNumber,
        vigenciaStart: effectiveVigenciaStart,
        vigenciaEnd: effectiveVigenciaEnd,
        policyType: effectivePolicyType,
        coverage: effectiveCoverageDisplay,
        officialCoverage: coverage,
        vehiclePlate: effectivePlate,
        vehicleModel: effectiveVehicleModel,
        occurrenceTime,
        occurrenceLocation,
        occurrenceCity,
        identifiedDamages,
        driverSummary: formatDriverSummary(driverInfo, clientName),
        autoInvolvement,
        insuredWorkshop,
        thirdParties,
        thirdPartySummary: formatThirdPartiesSummary(
          autoInvolvement,
          thirdParties,
          thirdPartyInfo,
          activeDeclarationProfile.noThirdPartyFallbackText
        ),
        autoDeclarationText:
          effectivePolicyType === 'Auto' ? effectiveDeclarationText : undefined,
        includeAutoDeclarationInEmail:
          effectivePolicyType === 'Auto' && includeDeclarationInEmail,
        riskAddressText: riskText,
        occurrenceDate,
        estimatedLoss,
        occurrenceDescription,
        formName: resolvedFormName,
        driveFolderPreview,
        checklist,
        slaDays: resolvedSlaDays,
        stage: existing?.stage ?? 'Comunicado a cia',
      },
      resolvedEmlConfig
    );

    if (!emailRecipientManuallyEdited) {
      setEmailRecipient(resolvedInsurerEmail);
    }
    if (!emailContentManuallyEdited) {
      setEmailSubject(built.subject);
      setEmailBody(built.body);
    }

    if (effectivePolicyType === 'Auto') {
      if (indicatedWorkshopBuckets.length > 0) {
        setNotifyWorkshop(true);
        setSelectedShopId(indicatedWorkshopBuckets[0].shopId);
      } else if (compatibleShops.length > 0) {
        const firstShop = compatibleShops[0];
        setSelectedShopId((prev) => prev || firstShop.id);
        setNotifyWorkshop(true);
      }
    }
  }, [
    step,
    emailContentManuallyEdited,
    prefill,
    effectiveInsurer,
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
    effectiveVehicleModel,
    occurrenceTime,
    occurrenceLocation,
    occurrenceCity,
    identifiedDamages,
    driverInfo,
    autoInvolvement,
    insuredWorkshop,
    thirdParties,
    thirdPartyInfo,
    activeDeclarationProfile.noThirdPartyFallbackText,
    effectiveDeclarationText,
    includeDeclarationInEmail,
    riskAddress,
    coverage,
    effectiveCoverageDisplay,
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
    indicatedWorkshopBuckets,
    resolvedEmlConfig,
  ]);

  // Sync Stage 2 multi-workshop dispatches from Step 1 indications (preserving manual edits)
  useEffect(() => {
    if (effectivePolicyType !== 'Auto') return;
    if (indicatedWorkshopBuckets.length === 0) {
      setWorkshopDispatches((prev) => (prev.length > 0 ? [] : prev));
      return;
    }
    setWorkshopDispatches((prev) => {
      const prevByShop = new Map(prev.map((d) => [d.shopId, d]));
      return indicatedWorkshopBuckets.map((bucket) => {
        const existing = prevByShop.get(bucket.shopId);
        if (existing) {
          return {
            shopId: bucket.shopId,
            enabled: existing.enabled,
            targets: bucket.targets,
            manuallyEdited: existing.manuallyEdited,
            message: existing.manuallyEdited ? existing.message : bucket.defaultMessage,
          };
        }
        return {
          shopId: bucket.shopId,
          enabled: true,
          targets: bucket.targets,
          manuallyEdited: false,
          message: bucket.defaultMessage,
        };
      });
    });
  }, [effectivePolicyType, indicatedWorkshopBuckets]);

  useEffect(() => {
    if (effectivePolicyType !== 'Auto') return;
    if (indicatedWorkshopBuckets.length > 0) return;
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
    indicatedWorkshopBuckets.length,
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

  // Continuous auto-save of all filled fields so closing the modal never loses work
  useEffect(() => {
    if (!isOpen || !isDraftHydrated) return;

    const draftPayload: OpenClaimModalDraft = {
      updatedAt: new Date().toISOString(),
      step,
      inlineParserProfileId,
      inlineExtractSummary,
      policyFileInfo,
      policyDocument: savedPolicyDocRef,
      selectedClientId,
      clientName,
      clientDocumentId,
      clientPhone,
      clientEmail,
      whatsappAlias,
      whatsappPhone,
      whatsappRelationPreset,
      whatsappRelationCustom,
      whatsappSectionExpanded,
      boletoStatus,
      paymentMethod,
      clientAddress,
      riskAddress,
      bankAccount,
      selectedPolicyId,
      manualInsurer,
      manualPolicyNumber,
      manualPolicyType,
      manualVigenciaStart,
      manualVigenciaEnd,
      manualPlate,
      contractedCoverages,
      contractedCoverageDetails,
      occurrenceDate,
      estimatedLoss,
      occurrenceDescription,
      assistCompany,
      assistContact,
      assistPhone,
      vehicleModel,
      occurrenceTime,
      occurrenceLocation,
      occurrenceCity,
      identifiedDamages,
      driverInfo,
      autoInvolvement,
      insuredWorkshop,
      thirdPartyInfo,
      thirdParties,
      declarationProfileId,
      declarationProfilePinned,
      declarationMode,
      declarationManualText,
      includeDeclarationInEmail,
      coverage,
      selectedSubEvents,
      customCoverageLabel,
      showCustomCoverageInput,
      checklistLearnScope,
      checklist,
      checklistEditedInSession,
      emailRecipient,
      emailRecipientManuallyEdited,
      emailSubject,
      emailBody,
      emailContentManuallyEdited,
      notifyWorkshop,
      selectedShopId,
      workshopMessage,
      workshopDispatches,
      saveToDriveChecked,
      sendRealGmailChecked: false,
      emailSendProvider: 'gmail',
      externalEmailSentChecked,
      externalNoticeDate,
      externalInsurerClaimNumber,
      externalEmailChannel,
      autoDownloadEmlChecked,
      triggerWorkflowScheduleChecked,
      workflowTemplateKey: workflowTemplateKeyOverride,
    };

    if (activeDraftClaimId) {
      const { updatedAt: _u, ...comparable } = draftPayload;
      const serialized = JSON.stringify(comparable);
      if (initialExistingSnapshotRef.current === null) {
        initialExistingSnapshotRef.current = serialized;
        return;
      }
      if (
        initialExistingSnapshotRef.current === '__restored_edit_draft__' ||
        serialized !== initialExistingSnapshotRef.current
      ) {
        saveOpenClaimDraft(draftPayload, activeDraftClaimId);
        setHasActiveDraft(true);
      } else {
        clearOpenClaimDraft(activeDraftClaimId);
        setHasActiveDraft(false);
      }
      return;
    }

    if (hasMeaningfulOpenClaimDraft(draftPayload, todayYMD)) {
      saveOpenClaimDraft(draftPayload, null);
      setHasActiveDraft(true);
    } else {
      clearOpenClaimDraft(null);
      setHasActiveDraft(false);
    }
  }, [
    isOpen,
    isDraftHydrated,
    activeDraftClaimId,
    todayYMD,
    step,
    inlineParserProfileId,
    inlineExtractSummary,
    policyFileInfo,
    savedPolicyDocRef,
    selectedClientId,
    clientName,
    clientDocumentId,
    clientPhone,
    clientEmail,
    whatsappAlias,
    whatsappPhone,
    whatsappRelationPreset,
    whatsappRelationCustom,
    whatsappSectionExpanded,
    boletoStatus,
    paymentMethod,
    clientAddress,
    riskAddress,
    bankAccount,
    selectedPolicyId,
    manualInsurer,
    manualPolicyNumber,
    manualPolicyType,
    manualVigenciaStart,
    manualVigenciaEnd,
    manualPlate,
    contractedCoverages,
    contractedCoverageDetails,
    occurrenceDate,
    estimatedLoss,
    occurrenceDescription,
    assistCompany,
    assistContact,
    assistPhone,
    vehicleModel,
    occurrenceTime,
    occurrenceLocation,
    occurrenceCity,
    identifiedDamages,
    driverInfo,
    autoInvolvement,
    insuredWorkshop,
    thirdPartyInfo,
    thirdParties,
    declarationProfileId,
    declarationProfilePinned,
    declarationMode,
    declarationManualText,
    includeDeclarationInEmail,
    coverage,
    selectedSubEvents,
    customCoverageLabel,
    showCustomCoverageInput,
    checklistLearnScope,
    checklist,
    checklistEditedInSession,
    emailRecipient,
    emailRecipientManuallyEdited,
    emailSubject,
    emailBody,
    emailContentManuallyEdited,
    notifyWorkshop,
    selectedShopId,
    workshopMessage,
    workshopDispatches,
    saveToDriveChecked,
    externalEmailSentChecked,
    externalNoticeDate,
    externalInsurerClaimNumber,
    externalEmailChannel,
    autoDownloadEmlChecked,
    triggerWorkflowScheduleChecked,
    workflowTemplateKeyOverride,
  ]);

  const handleClearSavedDraft = () => {
    clearOpenClaimDraft(activeDraftClaimId);
    skipDraftOnNextHydrateRef.current = true;
    hydratedSessionKeyRef.current = null;
    initialExistingSnapshotRef.current = null;
    setIsDraftHydrated(false);
    setHasActiveDraft(false);
    setDraftRestoredNotice(false);
    setDraftResetNonce((n) => n + 1);
    onNotify?.(
      activeDraftClaimId
        ? 'Alterações não salvas descartadas. Dados originais restaurados.'
        : 'Rascunho limpo. Formulário reiniciado.'
    );
  };

  if (!isOpen) return null;

  const hasSubstantivePolicyForRegistry = (policyDocOverride?: StoredPolicyDocumentRef | null) =>
    Boolean(
      selectedPolicy ||
        manualPolicyNumber.trim() ||
        manualPlate.trim() ||
        contractedCoverages.length > 0 ||
        (policyDocOverride ?? effectivePolicyDocRef)?.fileId
    );

  const buildCurrentPolicyUpsertInput = (
    policyDocOverride?: StoredPolicyDocumentRef | null
  ) => {
    if (!hasSubstantivePolicyForRegistry(policyDocOverride)) return undefined;
    return {
      id: selectedPolicy?.id,
      insurer: effectiveInsurer,
      policyNumber: effectivePolicyNumber,
      type: effectivePolicyType,
      vigenciaStart: effectiveVigenciaStart,
      vigenciaEnd: effectiveVigenciaEnd,
      plate: effectivePlate || undefined,
      vehicleModel: effectiveVehicleModel || undefined,
      declarationProfileId: declarationProfilePinned ? declarationProfileId : undefined,
      riskAddress: riskAddress.logradouro ? riskAddress : undefined,
      contractedCoverages: contractedCoverages.length > 0 ? contractedCoverages : undefined,
      contractedCoverageDetails:
        Object.keys(contractedCoverageDetails).length > 0
          ? contractedCoverageDetails
          : undefined,
      policyDocument: policyDocOverride ?? effectivePolicyDocRef ?? undefined,
    };
  };

  const applyClientRecordToForm = (
    found: ClientRecord,
    options?: {
      preserveManualWhenMissing?: boolean;
      preserveImportedPolicyFields?: boolean;
      policyCriteria?: {
        policyId?: string | null;
        policyNumber?: string | null;
        insurer?: string | null;
        policyType?: string | null;
      };
    }
  ) => {
    setSelectedClientId(found.id);
    setSkipClientSyncForThisClaim(false);
    setPolicyClientConflict(null);
    setClientDropdownOpen(false);
    clientDropdownNavigatedRef.current = false;
    setClientName(found.name);

    const nextDoc =
      found.documentId?.trim() ||
      (options?.preserveManualWhenMissing ? clientDocumentId.trim() : '');
    setClientDocumentId(nextDoc);

    const nextPhone =
      found.phone?.trim() ||
      (options?.preserveManualWhenMissing ? clientPhone.trim() : '');
    setClientPhone(nextPhone);

    const nextEmail =
      found.email?.trim() ||
      (options?.preserveManualWhenMissing ? clientEmail.trim() : '');
    setClientEmail(nextEmail);

    if (
      found.boletoStatus !== 'Não localizado' ||
      !options?.preserveManualWhenMissing ||
      boletoStatus === 'Não localizado'
    ) {
      setBoletoStatus(found.boletoStatus);
    }

    if (found.address?.logradouro) {
      setClientAddress(found.address);
    } else if (!options?.preserveManualWhenMissing) {
      setClientAddress(EMPTY_ADDRESS);
    }

    if (found.bankAccount) {
      setBankAccount(found.bankAccount);
    } else if (!options?.preserveManualWhenMissing) {
      setBankAccount({
        ...EMPTY_BANK_ACCOUNT,
        holderCpf: nextDoc,
      });
    } else if (nextDoc) {
      setBankAccount((prev) => ({
        ...prev,
        holderCpf: prev.holderCpf || nextDoc,
      }));
    }

    const pol = pickBestClientPolicy(found, options?.policyCriteria);
    if (options?.preserveImportedPolicyFields) {
      setSelectedPolicyId(pol?.id ?? 'manual');
      return;
    }

    setSelectedPolicyId(pol?.id ?? 'manual');
    const resolvedRisk = pol?.riskAddress ?? found.address;
    if (resolvedRisk?.logradouro) {
      setRiskAddress(resolvedRisk);
    } else if (!options?.preserveManualWhenMissing) {
      setRiskAddress(EMPTY_ADDRESS);
    }
    if (pol) {
      applyNormalizedContractedCoverages(
        pol.contractedCoverages ?? [],
        pol.contractedCoverageDetails
      );
      if (pol.vehicleModel) setVehicleModel(pol.vehicleModel);
      if (pol.declarationProfileId) {
        setDeclarationProfileId(pol.declarationProfileId);
        setDeclarationProfilePinned(true);
      } else {
        setDeclarationProfilePinned(false);
      }
      if (pol.policyDocument?.fileId && !policyFileInfo?.base64) {
        setSavedPolicyDocRef(pol.policyDocument);
        void loadStoredPolicyFile(pol.policyDocument.fileId).then((loaded) => {
          if (loaded?.base64) {
            setPolicyFileInfo((prev) =>
              prev?.base64
                ? prev
                : { name: loaded.name, mimeType: loaded.mimeType, base64: loaded.base64 }
            );
          }
        });
      }
    } else if (!options?.preserveManualWhenMissing) {
      setContractedCoverages([]);
      setContractedCoverageDetails({});
    }

    if (resolvedRisk && !isBrokerCorrespondenceAddress(resolvedRisk) && resolvedRisk.cidade) {
      setOccurrenceCity([resolvedRisk.cidade, resolvedRisk.estado].filter(Boolean).join('/'));
    }
  };

  const syncLinkedClientProgressively = (options?: {
    overrideClient?: ClientRecord | null;
    policyDocOverride?: StoredPolicyDocumentRef | null;
    replaceDocumentOnConflict?: boolean;
    replaceContactOnConflict?: boolean;
    quiet?: boolean;
  }): ClientRecord | undefined => {
    if (skipClientSyncForThisClaim) return undefined;
    const baseClient = options?.overrideClient ?? activeClient ?? null;
    const resolvedName = (baseClient?.name || clientName).trim();
    if (!onUpsertClient || !isValidRegisterableClientName(resolvedName)) {
      return baseClient ?? undefined;
    }

    const docToSave = !isPlaceholderDocumentId(clientDocumentId)
      ? clientDocumentId.trim()
      : baseClient?.documentId || '';
    const phoneToSave = !isPlaceholderPhone(clientPhone)
      ? clientPhone.trim()
      : !isPlaceholderPhone(whatsappPhone)
      ? whatsappPhone.trim()
      : baseClient?.phone || '';
    const emailToSave =
      clientEmail.trim() && !isBrokerEmail(clientEmail)
        ? clientEmail.trim()
        : baseClient?.email || '';
    const hasBank = Boolean(
      bankAccount.accountType ||
        bankAccount.bankName.trim() ||
        bankAccount.bankCode.trim() ||
        bankAccount.agency.trim() ||
        bankAccount.accountNumber.trim()
    );
    const policyInput = buildCurrentPolicyUpsertInput(options?.policyDocOverride);

    const saved = onUpsertClient(
      buildClientRecordFromInput({
        id: baseClient?.id,
        name: resolvedName,
        documentId: docToSave,
        phone: phoneToSave,
        email: emailToSave,
        boletoStatus,
        address: clientAddress.logradouro ? clientAddress : riskAddress.logradouro ? riskAddress : baseClient?.address,
        bankAccount: hasBank
          ? {
              ...bankAccount,
              holderCpf: bankAccount.holderCpf.trim() || docToSave,
            }
          : baseClient?.bankAccount,
        policy: policyInput,
      }),
      {
        replaceDocumentOnConflict:
          options?.replaceDocumentOnConflict ??
          Boolean(
            baseClient &&
              !isPlaceholderDocumentId(clientDocumentId) &&
              normalizeDocDigits(clientDocumentId) !== normalizeDocDigits(baseClient.documentId)
          ),
        replaceContactOnConflict:
          options?.replaceContactOnConflict ??
          Boolean(
            baseClient &&
              ((!isPlaceholderPhone(clientPhone) && clientPhone.trim() !== baseClient.phone) ||
                (clientEmail.trim() && !isBrokerEmail(clientEmail) && clientEmail.trim() !== baseClient.email))
          ),
      }
    );

    if (selectedClientId !== saved.id) {
      setSelectedClientId(saved.id);
    }
    if (policyInput) {
      const syncedPol = pickBestClientPolicy(saved, {
        policyId: selectedPolicy?.id,
        policyNumber: effectivePolicyNumber,
        insurer: effectiveInsurer,
        policyType: effectivePolicyType,
      });
      if (syncedPol && selectedPolicyId === 'manual') {
        setSelectedPolicyId(syncedPol.id);
      }
    }
    if (!options?.quiet && !baseClient) {
      setClientAutoStatusNote(`Cliente "${saved.name}" cadastrado automaticamente.`);
    }
    return saved;
  };

  const resolveOrRegisterClientByName = (
    rawName: string,
    options?: { quiet?: boolean }
  ): ClientRecord | null => {
    const trimmed = rawName.trim();
    if (!trimmed) return null;

    if (
      activeClient &&
      normalizeClientNameKey(activeClient.name) === normalizeClientNameKey(trimmed)
    ) {
      return activeClient;
    }

    const existing =
      findExactClientByName(trimmed, clientsRef.current) ??
      findClientByCpfCnpj(trimmed, clientsRef.current) ??
      findClientByCpfCnpj(clientDocumentId, clientsRef.current);

    if (existing) {
      applyClientRecordToForm(existing, { preserveManualWhenMissing: true });
      setClientAutoStatusNote(`Cliente "${existing.name}" localizado e preenchido automaticamente.`);
      if (!options?.quiet) {
        onNotify?.(`Cliente "${existing.name}" localizado e preenchido.`);
      }
      return existing;
    }

    if (!isValidRegisterableClientName(trimmed) || !onUpsertClient || skipClientSyncForThisClaim) {
      return null;
    }

    const policyInput = buildCurrentPolicyUpsertInput();
    const hasBank = Boolean(
      bankAccount.accountType ||
        bankAccount.bankName.trim() ||
        bankAccount.bankCode.trim() ||
        bankAccount.agency.trim() ||
        bankAccount.accountNumber.trim()
    );
    const created = onUpsertClient(
      buildClientRecordFromInput({
        name: trimmed,
        documentId: clientDocumentId,
        phone: clientPhone || whatsappPhone,
        email: clientEmail,
        boletoStatus,
        address: clientAddress.logradouro ? clientAddress : riskAddress.logradouro ? riskAddress : undefined,
        bankAccount: hasBank
          ? {
              ...bankAccount,
              holderCpf: bankAccount.holderCpf.trim() || clientDocumentId.trim(),
            }
          : undefined,
        policy: policyInput,
      })
    );
    setSelectedClientId(created.id);
    setClientName(created.name);
    setClientDropdownOpen(false);
    if (policyInput && created.policies[0]) {
      setSelectedPolicyId(created.policies[0].id);
    }
    setClientAutoStatusNote(`Cliente "${created.name}" cadastrado automaticamente.`);
    if (!options?.quiet) {
      onNotify?.(`Cliente "${created.name}" cadastrado automaticamente.`);
    }
    return created;
  };

  const resolvePolicyClientConflictDecision = (
    decision: 'create_new' | 'use_existing' | 'only_this_claim'
  ) => {
    if (!policyClientConflict) return;
    const { analysis, updateExistingContactAndDoc } = policyClientConflict;
    const { candidate, matchedClient } = analysis;
    const resolvedDocRef = candidate.policyDocument ?? effectivePolicyDocRef;

    if (decision === 'only_this_claim') {
      setSelectedClientId('custom');
      setSelectedPolicyId('manual');
      setSkipClientSyncForThisClaim(true);
      setPolicyClientConflict(null);
      setClientAutoStatusNote('Mantido apenas neste sinistro (sem alterar cadastros de clientes).');
      return;
    }

    if (decision === 'create_new') {
      const nameToUse = candidate.name?.trim() || clientName.trim();
      if (isValidRegisterableClientName(nameToUse) && onUpsertClient) {
        const created = onUpsertClient(
          buildClientRecordFromInput({
            name: nameToUse,
            documentId: candidate.documentId || clientDocumentId,
            phone: candidate.phone || clientPhone || whatsappPhone,
            email: candidate.email || clientEmail,
            boletoStatus: candidate.boletoStatus ?? boletoStatus,
            address: candidate.address ?? (clientAddress.logradouro ? clientAddress : undefined),
            policy: candidate.insurer
              ? {
                  insurer: candidate.insurer,
                  policyNumber: candidate.policyNumber,
                  type: candidate.policyType,
                  vigenciaStart: candidate.vigenciaStart,
                  vigenciaEnd: candidate.vigenciaEnd,
                  plate: candidate.vehiclePlate,
                  vehicleModel: candidate.vehicleModel,
                  riskAddress: candidate.riskAddress,
                  contractedCoverages: candidate.contractedCoverages,
                  contractedCoverageDetails: candidate.contractedCoverageDetails,
                  policyDocument: resolvedDocRef,
                }
              : undefined,
          }),
          { forceNew: true }
        );
        setSelectedClientId(created.id);
        setSkipClientSyncForThisClaim(false);
        setClientName(created.name);
        if (created.documentId) {
          setClientDocumentId(created.documentId);
          setBankAccount((prev) => ({ ...prev, holderCpf: created.documentId || prev.holderCpf }));
        }
        const createdPol = pickBestClientPolicy(created, {
          policyNumber: candidate.policyNumber,
          insurer: candidate.insurer,
          policyType: candidate.policyType,
        });
        setSelectedPolicyId(createdPol?.id ?? 'manual');
        setPolicyClientConflict(null);
        setWorkspaceError(null);
        setClientAutoStatusNote(`Novo cadastro criado para "${created.name}".`);
        onNotify?.(`Novo cliente "${created.name}" cadastrado com os dados da apólice.`);
        return;
      }
      setPolicyClientConflict(null);
      return;
    }

    if (decision === 'use_existing' && matchedClient) {
      const updated = onUpsertClient
        ? onUpsertClient(
            buildClientRecordFromInput({
              id: matchedClient.id,
              name: matchedClient.name,
              documentId: updateExistingContactAndDoc
                ? candidate.documentId || matchedClient.documentId
                : matchedClient.documentId || candidate.documentId,
              phone: updateExistingContactAndDoc
                ? candidate.phone || matchedClient.phone
                : matchedClient.phone || candidate.phone,
              email: updateExistingContactAndDoc
                ? candidate.email || matchedClient.email
                : matchedClient.email || candidate.email,
              boletoStatus: candidate.boletoStatus ?? matchedClient.boletoStatus,
              address: candidate.address ?? matchedClient.address,
              bankAccount: matchedClient.bankAccount,
              policy: candidate.insurer
                ? {
                    insurer: candidate.insurer,
                    policyNumber: candidate.policyNumber,
                    type: candidate.policyType,
                    vigenciaStart: candidate.vigenciaStart,
                    vigenciaEnd: candidate.vigenciaEnd,
                    plate: candidate.vehiclePlate,
                    vehicleModel: candidate.vehicleModel,
                    riskAddress: candidate.riskAddress,
                    contractedCoverages: candidate.contractedCoverages,
                    contractedCoverageDetails: candidate.contractedCoverageDetails,
                    policyDocument: resolvedDocRef,
                  }
                : undefined,
            }),
            {
              replaceDocumentOnConflict: updateExistingContactAndDoc,
              replaceContactOnConflict: updateExistingContactAndDoc,
            }
          )
        : matchedClient;

      applyClientRecordToForm(updated, {
        preserveImportedPolicyFields: true,
        policyCriteria: {
          policyNumber: candidate.policyNumber,
          insurer: candidate.insurer,
          policyType: candidate.policyType,
        },
      });
      setPolicyClientConflict(null);
      setWorkspaceError(null);
      setClientAutoStatusNote(
        `Apólice vinculada ao cadastro existente de "${updated.name}".`
      );
      onNotify?.(`Apólice vinculada ao cadastro de "${updated.name}".`);
    }
  };

  const applyExtractedPolicy = async (
    data: ParsedDocumentResult,
    base64?: string,
    fileName?: string,
    mimeType?: string
  ) => {
    const previousSelectedClientId = selectedClientId;
    setSkipClientSyncForThisClaim(false);
    setPolicyClientConflict(null);

    if (data.nome_segurado) setClientName(data.nome_segurado);
    if (data.cpf_cnpj && !isPlaceholderDocumentId(data.cpf_cnpj)) {
      setClientDocumentId(data.cpf_cnpj);
      setBankAccount((prev) => ({
        ...prev,
        holderCpf: prev.holderCpf || data.cpf_cnpj,
      }));
    }
    if (data.telefone_segurado && !isPlaceholderPhone(data.telefone_segurado)) {
      setClientPhone(data.telefone_segurado);
    }
    if (data.email_segurado && !isBrokerEmail(data.email_segurado)) {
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
    const extractedModel = data.modelo_veiculo || data.local_risco?.modelo_veiculo || '';
    if (extractedModel) {
      setVehicleModel(extractedModel);
    }
    const extractedCityAddr = safeRiskAddr ?? safeClientAddr;
    if (extractedCityAddr?.cidade && !occurrenceCity.trim()) {
      setOccurrenceCity(
        [extractedCityAddr.cidade, extractedCityAddr.estado].filter(Boolean).join('/')
      );
    }
    if (data.forma_pagamento) setPaymentMethod(data.forma_pagamento);
    if (data.coberturas_contratadas?.length) {
      const cleanNames = applyNormalizedContractedCoverages(
        data.coberturas_contratadas,
        data.coberturas_detalhes
      );
      if (cleanNames.length > 0) {
        setCoverage(cleanNames[0]);
      }
      setSelectedSubEvents([]);
      setCustomCoverageLabel('');
      setShowCustomCoverageInput(false);
    }
    if (data.status_pagamento === 'pago') setBoletoStatus('Pago');
    else if (data.status_pagamento === 'pendente') setBoletoStatus('Pendente');

    let docRef: StoredPolicyDocumentRef | null = savedPolicyDocRef;
    if (base64 && fileName) {
      const nextFile = {
        name: fileName,
        mimeType: mimeType || 'application/pdf',
        base64,
      };
      setPolicyFileInfo(nextFile);
      try {
        docRef = await saveStoredPolicyFile({
          fileId: savedPolicyDocRef?.fileId,
          name: nextFile.name,
          mimeType: nextFile.mimeType,
          base64: nextFile.base64,
        });
        setSavedPolicyDocRef(docRef);
      } catch {
        // ignore storage error
      }
    }

    const candidate = buildCandidateFromParsedDocument(data, docRef);
    const analysis = analyzeImportedPolicyClientConflict({
      candidate,
      clients: clientsRef.current,
      currentSelectedClientId: previousSelectedClientId,
    });

    if (analysis.status === 'conflict' && analysis.matchedClient) {
      setSelectedClientId('custom');
      setSelectedPolicyId('manual');
      setClientAutoStatusNote(null);
      setPolicyClientConflict({
        analysis,
        updateExistingContactAndDoc: false,
      });
      return;
    }

    if (analysis.status === 'clean_match' && analysis.matchedClient) {
      const existingMatch = analysis.matchedClient;
      const synced = onUpsertClient
        ? onUpsertClient(
            buildClientRecordFromInput({
              id: existingMatch.id,
              name: candidate.name || existingMatch.name,
              documentId: candidate.documentId || existingMatch.documentId,
              phone: candidate.phone || existingMatch.phone,
              email: candidate.email || existingMatch.email,
              boletoStatus: candidate.boletoStatus ?? existingMatch.boletoStatus,
              address: candidate.address ?? existingMatch.address,
              bankAccount: existingMatch.bankAccount,
              policy: candidate.insurer
                ? {
                    insurer: candidate.insurer,
                    policyNumber: candidate.policyNumber,
                    type: candidate.policyType,
                    vigenciaStart: candidate.vigenciaStart,
                    vigenciaEnd: candidate.vigenciaEnd,
                    plate: candidate.vehiclePlate,
                    vehicleModel: candidate.vehicleModel,
                    riskAddress: candidate.riskAddress,
                    contractedCoverages: candidate.contractedCoverages,
                    contractedCoverageDetails: candidate.contractedCoverageDetails,
                    policyDocument: docRef,
                  }
                : undefined,
            })
          )
        : existingMatch;

      applyClientRecordToForm(synced, {
        preserveImportedPolicyFields: true,
        policyCriteria: {
          policyNumber: candidate.policyNumber,
          insurer: candidate.insurer,
          policyType: candidate.policyType,
        },
      });
      setClientAutoStatusNote(`Apólice vinculada ao cadastro de "${synced.name}".`);
      onNotify?.(`Apólice vinculada ao cliente "${synced.name}".`);
      return;
    }

    if (isValidRegisterableClientName(candidate.name) && onUpsertClient) {
      const created = onUpsertClient(
        buildClientRecordFromInput({
          name: candidate.name!,
          documentId: candidate.documentId,
          phone: candidate.phone,
          email: candidate.email,
          boletoStatus: candidate.boletoStatus ?? 'Não localizado',
          address: candidate.address,
          policy: candidate.insurer
            ? {
                insurer: candidate.insurer,
                policyNumber: candidate.policyNumber,
                type: candidate.policyType,
                vigenciaStart: candidate.vigenciaStart,
                vigenciaEnd: candidate.vigenciaEnd,
                plate: candidate.vehiclePlate,
                vehicleModel: candidate.vehicleModel,
                riskAddress: candidate.riskAddress,
                contractedCoverages: candidate.contractedCoverages,
                contractedCoverageDetails: candidate.contractedCoverageDetails,
                policyDocument: docRef,
              }
            : undefined,
        })
      );
      setSelectedClientId(created.id);
      const createdPol = pickBestClientPolicy(created, {
        policyNumber: candidate.policyNumber,
        insurer: candidate.insurer,
        policyType: candidate.policyType,
      });
      setSelectedPolicyId(createdPol?.id ?? 'manual');
      setClientAutoStatusNote(`Cliente "${created.name}" cadastrado automaticamente pela apólice.`);
      onNotify?.(`Cliente "${created.name}" cadastrado automaticamente pela apólice.`);
      return;
    }

    setSelectedClientId('custom');
    setSelectedPolicyId('manual');
  };

  const handleUploadPolicyFileOnly = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWorkspaceError(null);
    setPolicyDocBusy(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = reader.result as string;
        const base64 = dataUrl.split(',')[1] ?? '';
        const mimeType =
          file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/pdf');
        const nextFile = { name: file.name, mimeType, base64 };
        setPolicyFileInfo(nextFile);
        const ref = await saveStoredPolicyFile({
          name: file.name,
          mimeType,
          base64,
        });
        setSavedPolicyDocRef(ref);
        onNotify?.(`Apólice "${file.name}" salva no sistema.`);
      } catch (err) {
        setWorkspaceError(err instanceof Error ? err.message : 'Falha ao salvar apólice.');
      } finally {
        setPolicyDocBusy(false);
        e.target.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadSavedPolicy = async () => {
    setWorkspaceError(null);
    setPolicyDocBusy(true);
    try {
      const ok = await downloadStoredPolicyFile({
        inlineFile: policyFileInfo,
        policyDocument: effectivePolicyDocRef,
        fallbackName: formatPolicyAttachmentName(
          policyFileInfo?.name || effectivePolicyDocRef?.name,
          effectivePolicyNumber
        ),
      });
      if (!ok) {
        setWorkspaceError('Arquivo da apólice não encontrado para download.');
      }
    } finally {
      setPolicyDocBusy(false);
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
      void saveStoredPolicyFile({ name: file.name, mimeType, base64 }).then((ref) => {
        setSavedPolicyDocRef(ref);
      });

      // Envio único direto: /api/parse-document detecta senha e lê localmente sem IA em <80ms
      await runInlineExtraction(base64, mimeType, file.name);
    };
    reader.readAsDataURL(file);
  };

  const runInlineExtraction = async (
    base64: string,
    mimeType: string,
    fileName: string,
    password?: string,
    profileOverride?: string
  ) => {
    setInlineExtracting(true);
    setInlineExtractError(null);
    setInlineExtractSummary(null);
    const activeProfile = profileOverride ?? inlineParserProfileId;
    try {
      const res = await fetch('/api/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: base64,
          mimeType,
          fileName,
          password: password || undefined,
          profileId: activeProfile && activeProfile !== 'auto' ? activeProfile : undefined,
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
      await applyExtractedPolicy(data, finalBase64, fileName, mimeType);
      setInlinePasswordNeeded(false);
      if (json.meta?.profileLabel) {
        const replacedNote = json.meta.addressReplacedFromRisk
          ? ' · Endereço substituído pelo Local de Risco'
          : '';
        setInlineExtractSummary(
          `${json.meta.profileLabel} · ${json.meta.elapsedMs ?? 0} ms · Sem IA${replacedNote}`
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

  const buildDraftClaimObject = (
    withEmailSentAt: string | null,
    policyDocOverride?: StoredPolicyDocumentRef | null,
    clientOverride?: { clientId?: string; policyId?: string }
  ): ClaimRecord => {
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
        clientOverride?.clientId ??
        (selectedClientId !== 'custom'
          ? selectedClientId
          : existing?.clientId ?? `cli-${Date.now()}`),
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
      occurrenceType: isCoverageNarrowed
        ? effectiveCoverageDisplay
        : existing?.occurrenceType ?? prefill?.occurrenceType ?? effectiveCoverageDisplay,
      autoInvolvement:
        effectivePolicyType === 'Auto' ? autoInvolvement : undefined,
      insuredWorkshop:
        effectivePolicyType === 'Auto' && autoInvolvement !== 'terceiro' && insuredWorkshop?.shopId
          ? insuredWorkshop
          : undefined,
      ...(() => {
        if (effectivePolicyType !== 'Auto') {
          return { thirdPartyInfo: undefined, thirdParties: undefined };
        }
        const cleanedList: ThirdPartyInfo[] = thirdParties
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

        const includeThirds =
          autoInvolvement === 'terceiro' ||
          autoInvolvement === 'segurado_e_terceiro' ||
          cleanedList.length > 0;

        if (!includeThirds || cleanedList.length === 0) {
          return { thirdPartyInfo: undefined, thirdParties: undefined };
        }
        return {
          thirdPartyInfo: cleanedList[0],
          thirdParties: cleanedList,
        };
      })(),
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
      policyId:
        clientOverride?.policyId ??
        selectedPolicy?.id ??
        existing?.policyId ??
        `pol-${Date.now()}`,
      policyNumber: effectivePolicyNumber,
      insurer: effectiveInsurer,
      policyType: effectivePolicyType,
      policyVigenciaStart: effectiveVigenciaStart,
      policyVigenciaEnd: effectiveVigenciaEnd,
      vehiclePlate: effectivePolicyType === 'Auto' ? effectivePlate || undefined : undefined,
      vehicleModel: effectivePolicyType === 'Auto' ? effectiveVehicleModel || undefined : undefined,
      coverage,
      coverageSubEvents: selectedSubEvents.length > 0 ? selectedSubEvents : undefined,
      coverageCustomLabel: customCoverageLabel.trim() || undefined,
      coverageDisplay: isCoverageNarrowed ? effectiveCoverageDisplay : undefined,
      contractedCoverages: contractedCoverages.length ? contractedCoverages : undefined,
      contractedCoverageDetails:
        Object.keys(contractedCoverageDetails).length > 0
          ? contractedCoverageDetails
          : undefined,
      occurrenceDate,
      occurrenceTime: occurrenceTime.trim() || existing?.occurrenceTime || undefined,
      occurrenceLocation:
        effectivePolicyType === 'Auto'
          ? occurrenceLocation.trim() || undefined
          : existing?.occurrenceLocation,
      occurrenceCity:
        effectivePolicyType === 'Auto'
          ? occurrenceCity.trim() || undefined
          : existing?.occurrenceCity,
      identifiedDamages:
        effectivePolicyType === 'Auto'
          ? identifiedDamages.trim() || undefined
          : existing?.identifiedDamages,
      driverInfo:
        effectivePolicyType === 'Auto'
          ? {
              isInsured: driverInfo.isInsured,
              name: driverInfo.isInsured ? undefined : driverInfo.name?.trim() || undefined,
              documentId: driverInfo.isInsured ? undefined : driverInfo.documentId?.trim() || undefined,
              cnh: driverInfo.isInsured ? undefined : driverInfo.cnh?.trim() || undefined,
              relation: driverInfo.isInsured ? undefined : driverInfo.relation?.trim() || undefined,
            }
          : undefined,
      autoDeclaration:
        effectivePolicyType === 'Auto' && effectiveDeclarationText.trim()
          ? {
              profileId: activeDeclarationProfile.id,
              profileName: activeDeclarationProfile.name,
              mode: declarationMode,
              renderedText: effectiveDeclarationText,
              includeInEmail: includeDeclarationInEmail,
              updatedAt: nowIso,
            }
          : undefined,
      estimatedLoss: estimatedLoss.trim() || undefined,
      occurrenceCause: isCoverageNarrowed
        ? effectiveCoverageDisplay
        : existing?.occurrenceCause ?? prefill?.occurrenceType ?? effectiveCoverageDisplay,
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
      policyDocument: policyDocOverride ?? effectivePolicyDocRef ?? undefined,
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

  const handleDownloadInternalFormPdf = async () => {
    setInternalFormBusy(true);
    setWorkspaceError(null);
    try {
      const draftClaim = buildDraftClaimObject(null);
      const formData = buildInternalClaimFormDataFromClaim(draftClaim, {
        responsibleFallback: workflowConfig.defaultResponsible,
        noticeDateFallback: externalNoticeDate || getTodayYmd(),
      });
      const bytes = await generateInternalClaimFormPdfBytes([formData]);
      const fileName = buildInternalClaimFormFileName({
        clientName: formData.clientName,
        protocol: draftClaim.protocol,
      });
      downloadPdfBytes(bytes, fileName);
      onNotify?.(`Formulário interno de acompanhamento gerado para ${formData.clientName}.`);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error
          ? err.message
          : 'Erro ao gerar o Formulário Interno de Acompanhamento.'
      );
    } finally {
      setInternalFormBusy(false);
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
      if (effectivePolicyType === 'Auto' && includeDeclarationInEmail && effectiveDeclarationText.trim()) {
        const declBytes = await generateAutoDeclarationPdfBytes(effectiveDeclarationText, {
          protocol: draftClaim.protocol,
          insurer: draftClaim.insurer,
          policyNumber: draftClaim.policyNumber,
          clientName: draftClaim.clientName,
          clientDocumentId: draftClaim.clientDocumentId,
          vehiclePlate: draftClaim.vehiclePlate,
        });
        pdfAttachments.unshift({
          name: buildAutoDeclarationPdfFileName({
            vehiclePlate: draftClaim.vehiclePlate,
            protocol: draftClaim.protocol,
            clientName: draftClaim.clientName,
          }),
          mimeType: 'application/pdf',
          bytes: declBytes,
        });
      }

      // Sempre anexar o PDF da apólice no e-mail (.eml) quando disponível
      let resolvedPolicyBase64 = policyFileInfo?.base64 ?? '';
      let resolvedPolicyName = policyFileInfo?.name ?? effectivePolicyDocRef?.name ?? '';
      let resolvedPolicyMime = policyFileInfo?.mimeType ?? effectivePolicyDocRef?.mimeType ?? 'application/pdf';
      if (!resolvedPolicyBase64 && effectivePolicyDocRef?.fileId) {
        const loaded = await loadStoredPolicyFile(effectivePolicyDocRef.fileId);
        if (loaded?.base64) {
          resolvedPolicyBase64 = loaded.base64;
          resolvedPolicyName = loaded.name || resolvedPolicyName;
          resolvedPolicyMime = loaded.mimeType || resolvedPolicyMime;
        }
      }
      if (resolvedPolicyBase64) {
        pdfAttachments.push({
          name: formatPolicyAttachmentName(resolvedPolicyName, draftClaim.policyNumber),
          mimeType: resolvedPolicyMime,
          bytes: base64ToUint8Array(resolvedPolicyBase64),
        });
      }

      const emlFileName = formatEmlFileName(
        resolvedEmlConfig.fileNamePattern,
        buildClaimRecordVariables(draftClaim, resolvedEmlConfig),
        `Abertura_${draftClaim.protocol}_Outlook2019.eml`
      );
      downloadOutlook2019EmlDraft({
        to: emailRecipient.trim(),
        subject: emailSubject.trim(),
        bodyText: emailBody.trim(),
        fileName: emlFileName,
        attachments: pdfAttachments,
        emlConfig: resolvedEmlConfig,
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
    if (editingChecklistItemId === id) return;
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, received: !item.received } : item))
    );
  };

  const handleAddChecklistItem = () => {
    const clean = newChecklistItemText.trim();
    if (!clean) {
      setChecklistInlineError('Digite o nome do documento antes de adicionar.');
      return;
    }
    const normNew = normalizeMatchText(clean);
    if (checklist.some((item) => normalizeMatchText(item.label) === normNew)) {
      setChecklistInlineError('Este documento já consta no checklist.');
      return;
    }
    setChecklist((prev) => [
      ...prev,
      {
        id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: clean,
        received: false,
      },
    ]);
    setNewChecklistItemText('');
    setChecklistInlineError(null);
    setChecklistFeedback(null);
    setChecklistEditedInSession(true);
  };

  const handleStartEditChecklistItem = (item: ClaimChecklistItem) => {
    setEditingChecklistItemId(item.id);
    setEditingChecklistItemText(item.label);
    setChecklistInlineError(null);
  };

  const handleCancelEditChecklistItem = () => {
    setEditingChecklistItemId(null);
    setEditingChecklistItemText('');
    setChecklistInlineError(null);
  };

  const handleSaveEditChecklistItem = (itemId: string) => {
    const clean = editingChecklistItemText.trim();
    if (!clean) {
      setChecklistInlineError('O nome do item não pode ficar vazio.');
      return;
    }
    const normEdited = normalizeMatchText(clean);
    if (
      checklist.some(
        (item) => item.id !== itemId && normalizeMatchText(item.label) === normEdited
      )
    ) {
      setChecklistInlineError('Já existe outro item igual neste checklist.');
      return;
    }
    setChecklist((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, label: clean } : item))
    );
    setEditingChecklistItemId(null);
    setEditingChecklistItemText('');
    setChecklistInlineError(null);
    setChecklistFeedback(null);
    setChecklistEditedInSession(true);
  };

  const handleDeleteChecklistItem = (itemId: string) => {
    setChecklist((prev) => prev.filter((item) => item.id !== itemId));
    if (editingChecklistItemId === itemId) {
      setEditingChecklistItemId(null);
      setEditingChecklistItemText('');
    }
    setChecklistInlineError(null);
    setChecklistFeedback(null);
    setChecklistEditedInSession(true);
  };

  const handlePinChecklistAsStandard = () => {
    if (!onSaveRules) return;
    if (currentChecklistLabels.length === 0) {
      setChecklistInlineError('Adicione pelo menos 1 item antes de fixar o padrão.');
      return;
    }
    const targetCov = checklistLearningTargetCoverage || coverage;
    const { nextRules } = upsertLearnedChecklistRule({
      rules,
      insurer: effectiveInsurer,
      policyType: effectivePolicyType,
      coverage: targetCov,
      checklistLabels: currentChecklistLabels,
      baselineLabels: resolvedChecklistInfo.baselineItems,
      slaDays: resolvedSlaDays,
      formName: resolvedFormName,
      insurerEmail: resolvedInsurerEmail,
      availableCoverages,
      incrementLearningCount: false,
    });
    onSaveRules(nextRules);
    setChecklistEditedInSession(false);
    setChecklistInlineError(null);
    const contextLabel = `${effectiveInsurer} · ${effectivePolicyType}${targetCov ? ` · ${targetCov}` : ''}`;
    setChecklistFeedback(`Padrão fixado para ${contextLabel}.`);
    onNotify?.(`Checklist padrão fixado para ${contextLabel}.`);
  };

  const handleRestoreChecklistBaseline = () => {
    const receivedByLabel = new Map(
      checklist.map((item) => [normalizeMatchText(item.label), item.received])
    );
    setChecklist(
      resolvedChecklistInfo.baselineItems.map((label, idx) => ({
        id: `chk-${Date.now()}-${idx + 1}`,
        label,
        received: receivedByLabel.get(normalizeMatchText(label)) ?? false,
      }))
    );
    setEditingChecklistItemId(null);
    setEditingChecklistItemText('');
    setChecklistInlineError(null);
    setChecklistEditedInSession(true);
    setChecklistFeedback('Checklist restaurado para o padrão original.');
  };

  const learnChecklistFromClaimAction = () => {
    if (!onSaveRules || currentChecklistLabels.length === 0) return;
    const shouldLearn =
      checklistDiffersFromSaved ||
      checklistEditedInSession ||
      resolvedChecklistInfo.source === 'previous-claim' ||
      !matchedRule;
    if (!shouldLearn) return;

    const targetCov = checklistLearningTargetCoverage || coverage;
    const { nextRules } = upsertLearnedChecklistRule({
      rules,
      insurer: effectiveInsurer,
      policyType: effectivePolicyType,
      coverage: targetCov,
      checklistLabels: currentChecklistLabels,
      baselineLabels: resolvedChecklistInfo.baselineItems,
      slaDays: resolvedSlaDays,
      formName: resolvedFormName,
      insurerEmail: resolvedInsurerEmail,
      availableCoverages,
      incrementLearningCount: true,
    });
    onSaveRules(nextRules);
  };

  const handleSaveInitialStage = async () => {
    if (!canSavePreliminary) return;
    if (policyClientConflict) {
      onNotify?.('Confirme primeiro se deseja cadastrar o novo cliente da apólice importada.');
      policyConflictBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    learnChecklistFromClaimAction();
    const isUpdate = Boolean(prefill?.existingClaimToEdit ?? prefill?.existingClaimToDispatch);
    let ensuredDocRef = effectivePolicyDocRef;
    if (policyFileInfo?.base64 && (!ensuredDocRef || ensuredDocRef.name !== policyFileInfo.name)) {
      ensuredDocRef = await saveStoredPolicyFile({
        fileId: ensuredDocRef?.fileId,
        name: policyFileInfo.name,
        mimeType: policyFileInfo.mimeType,
        base64: policyFileInfo.base64,
      });
      setSavedPolicyDocRef(ensuredDocRef);
    }
    const syncedClient = !skipClientSyncForThisClaim
      ? syncLinkedClientProgressively({ policyDocOverride: ensuredDocRef, quiet: true })
      : undefined;
    const syncedPol = syncedClient
      ? pickBestClientPolicy(syncedClient, {
          policyId: selectedPolicy?.id,
          policyNumber: effectivePolicyNumber,
          insurer: effectiveInsurer,
          policyType: effectivePolicyType,
        })
      : undefined;
    const claim = buildDraftClaimObject(null, ensuredDocRef, {
      clientId: syncedClient?.id,
      policyId: syncedPol?.id,
    });
    clearOpenClaimDraft(activeDraftClaimId);
    onSaveClaim(claim, isUpdate);
    onClose();
  };

  const executeFinalDispatch = async () => {
    if (!canOpenClaim) return;
    if (policyClientConflict) {
      setStep(1);
      onNotify?.('Confirme primeiro se deseja cadastrar o novo cliente da apólice importada.');
      return;
    }
    setWorkspaceError(null);
    const isEmailSentConfirmed = Boolean(externalEmailSentChecked);
    const shouldDownloadEml = Boolean(autoDownloadEmlChecked);
    const shouldTriggerWorkflow = Boolean(triggerWorkflowScheduleChecked);
    const nowIso = new Date().toISOString();
    const resolvedNoticeYmd = externalNoticeDate || getTodayYmd();
    const effectiveSentIso = isEmailSentConfirmed
      ? resolvedNoticeYmd === getTodayYmd()
        ? nowIso
        : `${resolvedNoticeYmd}T12:00:00.000Z`
      : null;
    const chosenShop =
      effectivePolicyType === 'Auto' && notifyWorkshop
        ? repairShops.find((s) => s.id === selectedShopId)
        : undefined;

    let ensuredPolicyDocRef = effectivePolicyDocRef;
    if (
      policyFileInfo?.base64 &&
      (!ensuredPolicyDocRef || ensuredPolicyDocRef.name !== policyFileInfo.name)
    ) {
      ensuredPolicyDocRef = await saveStoredPolicyFile({
        fileId: ensuredPolicyDocRef?.fileId,
        name: policyFileInfo.name,
        mimeType: policyFileInfo.mimeType,
        base64: policyFileInfo.base64,
      });
      setSavedPolicyDocRef(ensuredPolicyDocRef);
    }

    const syncedClient = !skipClientSyncForThisClaim
      ? syncLinkedClientProgressively({ policyDocOverride: ensuredPolicyDocRef, quiet: true })
      : undefined;
    const syncedPol = syncedClient
      ? pickBestClientPolicy(syncedClient, {
          policyId: selectedPolicy?.id,
          policyNumber: effectivePolicyNumber,
          insurer: effectiveInsurer,
          policyType: effectivePolicyType,
        })
      : undefined;

    const claim = buildDraftClaimObject(effectiveSentIso, ensuredPolicyDocRef, {
      clientId: syncedClient?.id,
      policyId: syncedPol?.id,
    });
    if (externalInsurerClaimNumber.trim()) {
      claim.insurerClaimNumber = externalInsurerClaimNumber.trim();
    }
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
      if (effectivePolicyType === 'Auto' && includeDeclarationInEmail && effectiveDeclarationText.trim()) {
        const declBytes = await generateAutoDeclarationPdfBytes(effectiveDeclarationText, {
          protocol: claim.protocol,
          insurer: claim.insurer,
          policyNumber: claim.policyNumber,
          clientName: claim.clientName,
          clientDocumentId: claim.clientDocumentId,
          vehiclePlate: claim.vehiclePlate,
        });
        list.unshift({
          name: buildAutoDeclarationPdfFileName({
            vehiclePlate: claim.vehiclePlate,
            protocol: claim.protocol,
            clientName: claim.clientName,
          }),
          mimeType: 'application/pdf',
          bytes: declBytes,
        });
      }

      // Sempre anexar a apólice salva no e-mail (.eml) e dossiê
      let resolvedPolicyBase64 = policyFileInfo?.base64 ?? '';
      let resolvedPolicyName = policyFileInfo?.name ?? ensuredPolicyDocRef?.name ?? '';
      let resolvedPolicyMime = policyFileInfo?.mimeType ?? ensuredPolicyDocRef?.mimeType ?? 'application/pdf';
      if (!resolvedPolicyBase64 && ensuredPolicyDocRef?.fileId) {
        const loaded = await loadStoredPolicyFile(ensuredPolicyDocRef.fileId);
        if (loaded?.base64) {
          resolvedPolicyBase64 = loaded.base64;
          resolvedPolicyName = loaded.name || resolvedPolicyName;
          resolvedPolicyMime = loaded.mimeType || resolvedPolicyMime;
        }
      }
      if (resolvedPolicyBase64) {
        list.push({
          name: formatPolicyAttachmentName(resolvedPolicyName, claim.policyNumber),
          mimeType: resolvedPolicyMime,
          bytes: base64ToUint8Array(resolvedPolicyBase64),
        });
      }

      generatedPdfAttachments = list;
      return list;
    };

    if (Boolean(workspaceToken) && saveToDriveChecked && workspaceToken) {
      setWorkspaceBusy(true);
      try {
        const pdfAttachments = await ensurePdfAttachments();
        const dossier = await createClaimDossierInDrive(workspaceToken, claim, [...pdfAttachments]);
        claim.driveFolderId = dossier.folderId;
        claim.driveFiles = dossier.uploadedFiles;
        updatedHistory.push({
          id: `h-${Date.now() + 5}`,
          timestamp: nowIso,
          action: 'Pasta e formulários salvos no Google Drive',
          detail: `${dossier.uploadedFiles.length} arquivo(s) gravado(s) em ${driveFolderPreview}`,
          actor: 'Google Drive',
        });
      } catch (err) {
        setWorkspaceBusy(false);
        setWorkspaceError(err instanceof Error ? err.message : 'Erro ao salvar pasta no Google Drive.');
        return;
      }
      setWorkspaceBusy(false);
    }

    if (isEmailSentConfirmed) {
      updatedHistory.push({
        id: `h-${Date.now() + 1}`,
        timestamp: nowIso,
        action: `Envio confirmado para seguradora (${effectiveInsurer})`,
        detail: `Canal: ${externalEmailChannel} · Data do aviso: ${formatYmdBR(resolvedNoticeYmd)} · SLA de ${resolvedSlaDays} dias iniciado.`,
        actor: 'Operador Corretora',
      });
    }

    if (effectivePolicyType === 'Auto' && notifyWorkshop) {
      const enabledDispatches =
        workshopDispatches.length > 0
          ? workshopDispatches.filter((d) => d.enabled)
          : [];

      if (enabledDispatches.length > 0) {
        const notifiedRecords: WorkshopNotificationRecord[] = [];
        enabledDispatches.forEach((dispatch, idx) => {
          const shop =
            repairShops.find((s) => s.id === dispatch.shopId) ??
            indicatedWorkshopBuckets.find((b) => b.shopId === dispatch.shopId);
          const shopName =
            shop && 'name' in shop
              ? shop.name
              : shop && 'shopName' in shop
              ? shop.shopName
              : dispatch.shopId;
          notifiedRecords.push({
            shopId: dispatch.shopId,
            shopName,
            sentAt: nowIso,
            targets: dispatch.targets,
          });
          updatedHistory.push({
            id: `h-${Date.now() + 2 + idx}`,
            timestamp: nowIso,
            action: `Aviso enviado para oficina ${shopName}`,
            detail: `${dispatch.targets.join(' · ')} · Cliente: ${clientName}`,
            actor: 'Operador Corretora',
          });
        });
        claim.workshopsNotified = notifiedRecords;
        claim.workshopNotified = {
          shopId: notifiedRecords[0].shopId,
          shopName: notifiedRecords[0].shopName,
          sentAt: nowIso,
        };
      } else if (chosenShop) {
        claim.workshopNotified = { shopId: chosenShop.id, shopName: chosenShop.name, sentAt: nowIso };
        claim.workshopsNotified = [
          {
            shopId: chosenShop.id,
            shopName: chosenShop.name,
            sentAt: nowIso,
            targets: [`Segurado${effectivePlate ? ` · ${effectivePlate}` : ''}`],
          },
        ];
        updatedHistory.push({
          id: `h-${Date.now() + 2}`,
          timestamp: nowIso,
          action: `Aviso enviado para oficina ${chosenShop.name}`,
          detail: `Cliente: ${clientName} · Placa: ${effectivePlate || 'N/A'} · Contato: ${clientPhone}`,
          actor: 'Operador Corretora',
        });
      }
    }

    // Baixa automaticamente o arquivo .eml com os formulários PDF anexados
    if (shouldDownloadEml) {
      setWorkspaceBusy(true);
      const emlFileName = formatEmlFileName(
        resolvedEmlConfig.fileNamePattern,
        buildClaimRecordVariables(claim, resolvedEmlConfig),
        `Abertura_${claim.protocol}_Outlook2019.eml`
      );
      try {
        const pdfAttachments = await ensurePdfAttachments();
        downloadOutlook2019EmlDraft({
          to: emailRecipient.trim(),
          subject: emailSubject.trim(),
          bodyText: emailBody.trim(),
          fileName: emlFileName,
          attachments: pdfAttachments,
          emlConfig: resolvedEmlConfig,
        });
        updatedHistory.push({
          id: `h-${Date.now() + 7}`,
          timestamp: nowIso,
          action: 'Arquivo .eml baixado automaticamente',
          detail: `${emlFileName} (${pdfAttachments.length} PDF(s) anexado(s))`,
          actor: 'Operador Corretora',
        });
      } catch {
        downloadOutlook2019EmlDraft({
          to: emailRecipient.trim(),
          subject: emailSubject.trim(),
          bodyText: emailBody.trim(),
          fileName: emlFileName,
          emlConfig: resolvedEmlConfig,
        });
      } finally {
        setWorkspaceBusy(false);
      }
    }

    claim.history = updatedHistory;

    const finalClaim = shouldTriggerWorkflow
      ? registerInsurerNotice(
          claim,
          {
            noticeDate: resolvedNoticeYmd,
            insurerClaimNumber: externalInsurerClaimNumber,
            templateKey: resolvedWorkflowTemplateKey,
            externalEmailSent: isEmailSentConfirmed,
            externalEmailChannel,
            policyTypes,
          },
          workflowConfig
        )
      : claim;

    learnChecklistFromClaimAction();
    clearOpenClaimDraft(activeDraftClaimId);
    onSaveClaim(finalClaim, Boolean(prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit));

    const summaryParts: string[] = [];
    if (isEmailSentConfirmed) summaryParts.push('envio confirmado');
    if (shouldDownloadEml) summaryParts.push('.eml baixado');
    if (shouldTriggerWorkflow) {
      summaryParts.push(`programação "${activeWorkflowTemplate.label}" disparada na Agenda`);
    }
    if (summaryParts.length > 0) {
      onNotify?.(`Sinistro ${finalClaim.protocol}: ${summaryParts.join(', ')}.`);
    }

    onClose();
  };

  const handleOpenRuleEditor = () => {
    const initialCoverages = Array.from(
      new Set([
        ...(matchedRule?.customCoverages ?? []),
        ...availableCoverages,
      ].filter(Boolean))
    );
    const defaultScope: 'all' | 'coverage' =
      matchedRule && !matchedRule.applyToAllCoverages && coverage
        ? 'coverage'
        : 'all';
    setRuleEditorScope(defaultScope);
    setRuleEditorTargetCoverage(
      checklistLearningTargetCoverage || coverage || initialCoverages[0] || 'Cobertura Principal'
    );
    setRuleEditorCoveragesText(initialCoverages.join('\n'));
    setRuleEditorSlaDays(matchedRule?.slaDays ?? 5);
    setRuleEditorEmail(
      matchedRule?.insurerEmail?.trim() ||
        catalogInsurer?.defaultEmail ||
        DEFAULT_CLAIM_OPENING_EMAIL
    );
    setRuleEditorFormName(
      matchedRule?.formName ??
        `Aviso de Sinistro ${effectiveInsurer} (${effectivePolicyType})`
    );
    setRuleEditorChecklistText(
      (
        matchedRule?.checklist ??
        checklist.map((item) => item.label)
      ).join('\n')
    );
    setRuleEditorError(null);
    setRuleEditorOpen(true);
  };

  const handleCreateNewPolicyType = () => {
    const cleanName = newPolicyTypeName.trim();
    if (!cleanName) {
      setNewPolicyTypeError('Informe o nome do novo tipo de apólice.');
      return;
    }
    const norm = normalizePolicyTypeKey(cleanName);
    const already = policyTypes.find((pt) => normalizePolicyTypeKey(pt.name) === norm);
    if (already) {
      setNewPolicyTypeError(`O tipo "${already.name}" já está cadastrado.`);
      return;
    }
    const parsedCoverages = Array.from(
      new Set(
        newPolicyTypeCoverages
          .split(/[\n,;]/)
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );
    const newDef: PolicyTypeDefinition = {
      id: `ptype-${Date.now()}`,
      name: cleanName,
      workflowTemplateKey: newPolicyTypeWorkflow,
      defaultCoverages: parsedCoverages,
      isBuiltIn: false,
    };
    const nextList = [...policyTypes, newDef];
    onSavePolicyTypes?.(nextList);
    setSelectedPolicyId('manual');
    setManualPolicyType(newDef.name);
    if (parsedCoverages.length > 0) {
      setCoverage(parsedCoverages[0]);
      setSelectedSubEvents([]);
      setCustomCoverageLabel('');
      setShowCustomCoverageInput(false);
    }
    setShowNewPolicyTypeForm(false);
    setNewPolicyTypeName('');
    setNewPolicyTypeCoverages('');
    setNewPolicyTypeError(null);
    setPolicyTypeFeedback(
      `Tipo "${newDef.name}" cadastrado e selecionado para esta e próximas aberturas.`
    );
    onNotify?.(`Tipo de apólice "${newDef.name}" cadastrado para próximas aberturas.`);
  };

  const handleSaveInlineRule = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedCoverages = Array.from(
      new Set(
        ruleEditorCoveragesText
          .split('\n')
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );
    const parsedChecklist = Array.from(
      new Set(
        ruleEditorChecklistText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
      )
    );
    if (parsedChecklist.length === 0) {
      setRuleEditorError('Informe pelo menos 1 item no checklist de documentos.');
      return;
    }
    const cleanTargetCov =
      ruleEditorTargetCoverage.trim() ||
      parsedCoverages[0] ||
      coverage ||
      'Cobertura Principal';

    const normInsurer = effectiveInsurer.trim().toLowerCase();
    const normType = normalizePolicyTypeKey(effectivePolicyType);
    const isAllScope = ruleEditorScope === 'all';

    const existingTarget = isAllScope
      ? rules.find(
          (r) =>
            r.insurer.trim().toLowerCase() === normInsurer &&
            normalizePolicyTypeKey(r.policyType) === normType &&
            Boolean(r.applyToAllCoverages)
        )
      : rules.find(
          (r) =>
            r.insurer.trim().toLowerCase() === normInsurer &&
            normalizePolicyTypeKey(r.policyType) === normType &&
            !r.applyToAllCoverages &&
            r.coverage.trim().toLowerCase() === cleanTargetCov.toLowerCase()
        );

    const savedRule: InsurerRule = {
      id: existingTarget?.id ?? `rule-${Date.now()}`,
      insurer: effectiveInsurer.trim(),
      policyType: effectivePolicyType,
      coverage: isAllScope ? 'Todas as coberturas' : cleanTargetCov,
      applyToAllCoverages: isAllScope,
      customCoverages: parsedCoverages,
      slaDays: Math.max(1, Number(ruleEditorSlaDays) || 5),
      formName:
        ruleEditorFormName.trim() ||
        `Formulário ${effectiveInsurer} (${effectivePolicyType})`,
      insurerEmail: ruleEditorEmail.trim() || DEFAULT_CLAIM_OPENING_EMAIL,
      checklist: parsedChecklist,
      baselineChecklist: existingTarget?.baselineChecklist ?? parsedChecklist,
      learnedFromClaimsCount: existingTarget?.learnedFromClaimsCount,
      learnedUpdatedAt: existingTarget?.learnedUpdatedAt,
    };

    const nextRules = existingTarget
      ? rules.map((r) => (r.id === existingTarget.id ? savedRule : r))
      : [savedRule, ...rules];

    onSaveRules?.(nextRules);

    const receivedByLabel = new Map(
      checklist.map((item) => [normalizeMatchText(item.label), item.received])
    );
    setChecklist(
      parsedChecklist.map((label, idx) => ({
        id: `chk-${Date.now()}-${idx + 1}`,
        label,
        received: receivedByLabel.get(normalizeMatchText(label)) ?? false,
      }))
    );
    setChecklistEditedInSession(false);
    setChecklistFeedback(null);

    if (!isAllScope) {
      setCoverage(cleanTargetCov);
    } else if (parsedCoverages.length > 0 && !parsedCoverages.includes(coverage)) {
      setCoverage(parsedCoverages[0]);
    }
    if (!emailRecipientManuallyEdited) {
      setEmailRecipient(savedRule.insurerEmail);
    }

    setRuleEditorOpen(false);
    setRuleEditorError(null);
    setPolicyTypeFeedback(
      `Regra gravada para ${effectiveInsurer} · ${effectivePolicyType} e aplicada nesta abertura.`
    );
    onNotify?.(`Regra de ${effectiveInsurer} (${effectivePolicyType}) salva para próximas aberturas.`);
  };

  const handleConfirmStep2Click = () => {
    if (!canOpenClaim) return;
    void executeFinalDispatch();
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
      <div
        className={`bg-white border border-slate-200 rounded-lg w-full ${
          step === 1 && effectivePolicyType === 'Auto' ? 'max-w-6xl' : 'max-w-4xl'
        } max-h-[92vh] flex flex-col overflow-hidden shadow-xl transition-all`}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white">
          <div>
            <h2 id="open-claim-title" className="font-display font-bold text-lg text-slate-900">
              {step === 1
                ? effectivePolicyType === 'Auto'
                  ? 'Aviso de Sinistro Auto — Dados, Terceiros & Declaração'
                  : 'Abertura de Sinistro — Apólice, Risco e Regras'
                : 'Formulários Oficiais Preenchidos & Disparo'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Etapa {step} de 2 ·{' '}
              {step === 1
                ? effectivePolicyType === 'Auto'
                  ? 'Leia a apólice Auto para preencher nome, CPF e veículo ou preencha manualmente com geração automática da Declaração'
                  : 'Leia uma apólice PDF/foto ou selecione um segurado cadastrado'
                : 'Confira os formulários, o resumo do e-mail, confirme o envio (.eml) e dispare a programação'}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {hasActiveDraft && (
              <div className="flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{draftRestoredNotice ? 'Rascunho recuperado' : 'Rascunho salvo'}</span>
                </span>
                <button
                  type="button"
                  onClick={handleClearSavedDraft}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-red-700 border border-slate-200 hover:border-red-200 rounded hover:bg-red-50/50 transition-colors whitespace-nowrap shrink-0"
                  title="Limpar dados salvos no rascunho"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{activeDraftClaimId ? 'Descartar alterações' : 'Limpar rascunho'}</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
              aria-label="Fechar janela"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {step === 1 ? (
            <>
              {/* Quick Policy PDF / Photo Extractor Bar */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-900">
                      Leitura instantânea de Apólice PDF (sem IA)
                    </span>
                    <p className="text-[11px] text-slate-500">
                      Preenche automaticamente nome, CPF/CNPJ, vigência, modelo/placa do veículo, local de risco e coberturas.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded px-2 py-1">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <select
                        aria-label="Perfil de leitura de PDF da apólice"
                        value={inlineParserProfileId}
                        disabled={inlineExtracting}
                        onChange={(e) => {
                          const nextProf = e.target.value;
                          setInlineParserProfileId(nextProf);
                          if (policyFileInfo && !inlinePasswordNeeded) {
                            void runInlineExtraction(
                              policyFileInfo.base64,
                              policyFileInfo.mimeType,
                              policyFileInfo.name,
                              inlinePdfPassword || undefined,
                              nextProf
                            );
                          }
                        }}
                        className="text-xs bg-transparent text-slate-700 font-medium focus:outline-none max-w-[190px]"
                      >
                        <option value="auto">Perfil PDF: Automático</option>
                        {inlineParserProfiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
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
                          : policyFileInfo?.name || effectivePolicyDocRef?.name
                            ? policyFileInfo?.name || effectivePolicyDocRef?.name
                            : 'Importar PDF da Apólice'}
                      </span>
                    </label>
                    {(policyFileInfo?.base64 || effectivePolicyDocRef?.fileId) && (
                      <button
                        type="button"
                        disabled={policyDocBusy}
                        onClick={() => void handleDownloadSavedPolicy()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded text-xs font-semibold text-blue-800 whitespace-nowrap shrink-0 disabled:opacity-50"
                        title="Baixar PDF da apólice salva no sistema"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Baixar Apólice</span>
                      </button>
                    )}
                  </div>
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
                      autoFocus
                      value={inlinePdfPassword}
                      onChange={(e) => {
                        setInlinePdfPassword(e.target.value);
                        if (inlineExtractError) setInlineExtractError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && inlinePdfPassword.trim() && !inlineExtracting) {
                          e.preventDefault();
                          void runInlineExtraction(
                            policyFileInfo.base64,
                            policyFileInfo.mimeType,
                            policyFileInfo.name,
                            inlinePdfPassword
                          );
                        }
                      }}
                      placeholder="Digite a senha do PDF e pressione Enter..."
                      className="flex-1 px-2.5 py-1 text-xs bg-white border border-amber-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-600"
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
                      className="px-3 py-1 text-xs font-semibold bg-slate-900 text-white rounded hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Desbloquear e Ler
                    </button>
                  </div>
                )}

                {inlineExtractError && (
                  <p className="text-xs text-red-700">{inlineExtractError}</p>
                )}
              </div>

              {/* Policy Import Client Conflict Confirmation Banner */}
              {policyClientConflict && (
                <div
                  ref={policyConflictBannerRef}
                  className="p-4 bg-amber-50 border border-amber-300 rounded-md space-y-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-amber-950">
                        Dados divergentes na apólice importada — Deseja cadastrar novo cliente?
                      </h3>
                      <p className="text-xs text-amber-900 mt-0.5">
                        {policyClientConflict.analysis.reasons.includes('cpf') &&
                        policyClientConflict.analysis.reasons.includes('contact')
                          ? 'O CPF/CNPJ e o telefone/e-mail extraídos da apólice são diferentes do cadastro existente.'
                          : policyClientConflict.analysis.reasons.includes('cpf')
                          ? 'O CPF/CNPJ extraído da apólice é diferente do cadastro existente.'
                          : policyClientConflict.analysis.reasons.includes('contact')
                          ? 'O telefone ou e-mail extraído da apólice é diferente do cadastro existente.'
                          : 'Os dados da apólice divergem do cliente selecionado.'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-2.5 bg-white border border-amber-200 rounded space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                        Cadastro existente
                      </p>
                      <p className="font-semibold text-slate-900">
                        {policyClientConflict.analysis.conflictDetails.existingName || '—'}
                      </p>
                      <p className="font-mono text-[11px] text-slate-700">
                        CPF/CNPJ: {policyClientConflict.analysis.conflictDetails.existingCpf || 'Não informado'}
                      </p>
                      <p className="font-mono text-[11px] text-slate-700">
                        Tel: {policyClientConflict.analysis.conflictDetails.existingPhone || 'Não informado'}
                      </p>
                      <p className="text-[11px] text-slate-700 truncate">
                        E-mail: {policyClientConflict.analysis.conflictDetails.existingEmail || 'Não informado'}
                      </p>
                    </div>

                    <div className="p-2.5 bg-white border border-blue-200 rounded space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                        Apólice importada
                      </p>
                      <p className="font-semibold text-slate-900">
                        {policyClientConflict.analysis.conflictDetails.importedName || '—'}
                      </p>
                      <p className="font-mono text-[11px] text-slate-700">
                        CPF/CNPJ: {policyClientConflict.analysis.conflictDetails.importedCpf || 'Não informado'}
                      </p>
                      <p className="font-mono text-[11px] text-slate-700">
                        Tel: {policyClientConflict.analysis.conflictDetails.importedPhone || 'Não informado'}
                      </p>
                      <p className="text-[11px] text-slate-700 truncate">
                        E-mail: {policyClientConflict.analysis.conflictDetails.importedEmail || 'Não informado'}
                      </p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={policyClientConflict.updateExistingContactAndDoc}
                      onChange={(e) =>
                        setPolicyClientConflict((prev) =>
                          prev
                            ? { ...prev, updateExistingContactAndDoc: e.target.checked }
                            : null
                        )
                      }
                      className="rounded border-amber-400 text-blue-700 focus:ring-blue-600"
                    />
                    <span>
                      Ao escolher usar cadastro existente, atualizar também CPF/contato diferente
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => resolvePolicyClientConflictDecision('create_new')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Sim, cadastrar novo cliente</span>
                    </button>
                    {policyClientConflict.analysis.matchedClient && (
                      <button
                        type="button"
                        onClick={() => resolvePolicyClientConflictDecision('use_existing')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                        <span>
                          Não, usar cadastro de {policyClientConflict.analysis.matchedClient.name.split(' ')[0]}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => resolvePolicyClientConflictDecision('only_this_claim')}
                      className="px-3 py-1.5 text-xs font-medium text-amber-950 hover:underline whitespace-nowrap"
                    >
                      Manter apenas neste sinistro
                    </button>
                  </div>
                </div>
              )}

              {/* WhatsApp Contact / Alias Section (Attendance Contact) */}
              <div className="bg-emerald-50/40 border border-emerald-200/80 rounded-md overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => setWhatsappSectionExpanded((prev) => !prev)}
                    aria-expanded={whatsappSectionExpanded}
                    className="flex-1 min-w-0 flex items-center justify-between gap-3 text-left group"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <MessageCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        Contato do WhatsApp (Apelido / Atendimento)
                      </span>
                      {!whatsappSectionExpanded && (whatsappAlias.trim() || whatsappPhone.trim()) && (
                        <span className="hidden sm:inline-block text-[11px] text-slate-600 truncate">
                          · {[whatsappAlias.trim(), whatsappPhone.trim()].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800 group-hover:text-emerald-950 shrink-0 whitespace-nowrap">
                      <span>{whatsappSectionExpanded ? 'Minimizar' : 'Expandir'}</span>
                      {whatsappSectionExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </button>
                  {whatsappSectionExpanded && whatsappAlias.trim() && !clientName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setClientName(whatsappAlias.trim());
                        resolveOrRegisterClientByName(whatsappAlias.trim());
                      }}
                      className="text-[11px] font-medium text-blue-700 hover:text-blue-900 underline whitespace-nowrap shrink-0"
                    >
                      Usar apelido como Nome do Segurado
                    </button>
                  )}
                </div>

                {whatsappSectionExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-emerald-200/60 space-y-2.5">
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
                )}
              </div>

              {/* Client & Boleto Row (1º Nome -> 2º CPF/CNPJ -> 3º Contato e demais dados) */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-5 border-b border-slate-200">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      1º Segurado (Nome Oficial) · 2º CPF/CNPJ
                    </label>
                    {activeClient && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                        <UserCheck className="w-3 h-3" />
                        <span>Vinculado</span>
                      </span>
                    )}
                  </div>
                  <select
                    aria-label="Selecionar segurado cadastrado"
                    value={selectedClientId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedClientId(val);
                      setSkipClientSyncForThisClaim(false);
                      setPolicyClientConflict(null);
                      setClientAutoStatusNote(null);
                      if (val === 'custom') {
                        setSelectedPolicyId('manual');
                      } else {
                        const found = clients.find((c) => c.id === val);
                        if (found) {
                          applyClientRecordToForm(found);
                        }
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 mb-2"
                  >
                    <option value="custom">+ Novo segurado / buscar abaixo</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <div ref={clientAutocompleteRef} className="relative mb-1.5">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={clientName}
                      onFocus={() => {
                        setClientDropdownOpen(true);
                        setClientHighlightIdx(0);
                        clientDropdownNavigatedRef.current = false;
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setClientName(val);
                        setSkipClientSyncForThisClaim(false);
                        setClientAutoStatusNote(null);
                        setClientDropdownOpen(true);
                        setClientHighlightIdx(0);
                        clientDropdownNavigatedRef.current = false;
                        if (
                          activeClient &&
                          normalizeClientNameKey(activeClient.name) !== normalizeClientNameKey(val)
                        ) {
                          setSelectedClientId('custom');
                          setSelectedPolicyId('manual');
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setClientDropdownOpen(false);
                        } else if (e.key === 'ArrowDown' && filteredClientMatches.length > 0) {
                          e.preventDefault();
                          setClientDropdownOpen(true);
                          clientDropdownNavigatedRef.current = true;
                          setClientHighlightIdx((idx) => (idx + 1) % filteredClientMatches.length);
                        } else if (e.key === 'ArrowUp' && filteredClientMatches.length > 0) {
                          e.preventDefault();
                          clientDropdownNavigatedRef.current = true;
                          setClientHighlightIdx(
                            (idx) =>
                              (idx - 1 + filteredClientMatches.length) %
                              filteredClientMatches.length
                          );
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const raw = e.currentTarget.value;
                          const exactMatch =
                            findExactClientByName(raw, clients) ??
                            findClientByCpfCnpj(raw, clients);
                          if (
                            clientDropdownOpen &&
                            filteredClientMatches.length > 0 &&
                            (clientDropdownNavigatedRef.current || exactMatch)
                          ) {
                            const picked =
                              exactMatch ??
                              filteredClientMatches[
                                Math.min(clientHighlightIdx, filteredClientMatches.length - 1)
                              ];
                            if (picked) {
                              pickedClientFromDropdownRef.current = true;
                              applyClientRecordToForm(picked, { preserveManualWhenMissing: true });
                              setClientAutoStatusNote(
                                `Cliente "${picked.name}" localizado e preenchido automaticamente.`
                              );
                              return;
                            }
                          }
                          pickedClientFromDropdownRef.current = true;
                          resolveOrRegisterClientByName(raw);
                        }
                      }}
                      onBlur={(e) => {
                        const raw = e.currentTarget.value;
                        window.setTimeout(() => {
                          setClientDropdownOpen(false);
                          if (pickedClientFromDropdownRef.current) {
                            pickedClientFromDropdownRef.current = false;
                            return;
                          }
                          resolveOrRegisterClientByName(raw);
                        }, 150);
                      }}
                      placeholder="1º Nome completo oficial do segurado"
                      className={`w-full pl-8 pr-3 py-1.5 text-xs border rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                        activeClient
                          ? 'bg-emerald-50/70 border-emerald-300 font-medium'
                          : 'bg-white border-slate-200'
                      }`}
                    />
                    {clientDropdownOpen &&
                      clientName.trim().length > 0 &&
                      filteredClientMatches.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-md shadow-lg divide-y divide-slate-100">
                          {filteredClientMatches.map((c, idx) => (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={(ev) => {
                                ev.preventDefault();
                                pickedClientFromDropdownRef.current = true;
                                applyClientRecordToForm(c, { preserveManualWhenMissing: true });
                                setClientAutoStatusNote(
                                  `Cliente "${c.name}" localizado e preenchido automaticamente.`
                                );
                              }}
                              className={`w-full px-2.5 py-2 text-left transition-colors flex items-center justify-between gap-2 ${
                                clientDropdownNavigatedRef.current && idx === clientHighlightIdx
                                  ? 'bg-blue-50'
                                  : 'hover:bg-blue-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="text-xs font-medium text-slate-900 truncate block">
                                  {c.name}
                                </span>
                                <span className="text-[11px] text-slate-500 truncate block">
                                  {c.policies[0]?.insurer || 'Sem apólice'}
                                  {c.documentId ? ` · ${c.documentId}` : ''}
                                </span>
                              </div>
                              <span className="text-[11px] font-mono text-slate-500 shrink-0">
                                {c.phone || 'Sem tel.'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                  </div>

                  <input
                    type="text"
                    value={clientDocumentId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setClientDocumentId(val);
                      setBankAccount((prev) => ({
                        ...prev,
                        holderCpf:
                          !prev.holderCpf || prev.holderCpf === clientDocumentId
                            ? val
                            : prev.holderCpf,
                      }));
                    }}
                    onBlur={() => {
                      if (skipClientSyncForThisClaim) return;
                      if (activeClient) {
                        syncLinkedClientProgressively({
                          overrideClient: activeClient,
                          replaceDocumentOnConflict: true,
                          quiet: true,
                        });
                      } else {
                        const byCpf = findClientByCpfCnpj(clientDocumentId, clientsRef.current);
                        if (
                          byCpf &&
                          (!clientName.trim() ||
                            normalizeClientNameKey(byCpf.name) ===
                              normalizeClientNameKey(clientName))
                        ) {
                          applyClientRecordToForm(byCpf, { preserveManualWhenMissing: true });
                          setClientAutoStatusNote(
                            `Cliente "${byCpf.name}" localizado pelo CPF/CNPJ.`
                          );
                        }
                      }
                    }}
                    placeholder="2º CPF / CNPJ"
                    className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-700"
                  />
                  {clientAutoStatusNote && (
                    <p className="text-[11px] font-medium text-emerald-700 mt-1">
                      {clientAutoStatusNote}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    3º Telefone do Segurado e E-mail
                  </label>
                  <input
                    type="text"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    onBlur={() => {
                      if (activeClient && !skipClientSyncForThisClaim) {
                        syncLinkedClientProgressively({
                          overrideClient: activeClient,
                          replaceContactOnConflict: true,
                          quiet: true,
                        });
                      }
                    }}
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
                    onBlur={() => {
                      if (activeClient && !skipClientSyncForThisClaim) {
                        syncLinkedClientProgressively({
                          overrideClient: activeClient,
                          replaceContactOnConflict: true,
                          quiet: true,
                        });
                      }
                    }}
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Seleção de Apólice e Vigência
                  </h3>
                  <div className="flex items-center gap-3">
                    {onSavePolicyTypes && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewPolicyTypeForm((v) => !v);
                          setNewPolicyTypeError(null);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5 text-blue-700" />
                        <span>{showNewPolicyTypeForm ? 'Fechar novo tipo' : 'Novo tipo de apólice'}</span>
                      </button>
                    )}
                    {activeClient && activeClient.policies.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedPolicyId(
                            selectedPolicyId === 'manual' ? activeClient.policies[0].id : 'manual'
                          )
                        }
                        className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        {selectedPolicyId === 'manual'
                          ? 'Selecionar apólice cadastrada'
                          : '+ Informar outra apólice manualmente'}
                      </button>
                    )}
                  </div>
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
                          onClick={() => {
                            setSelectedPolicyId(pol.id);
                            setRiskAddress(pol.riskAddress ?? activeClient.address ?? EMPTY_ADDRESS);
                            applyNormalizedContractedCoverages(
                              pol.contractedCoverages ?? [],
                              pol.contractedCoverageDetails
                            );
                            if (pol.vehicleModel) setVehicleModel(pol.vehicleModel);
                            if (pol.declarationProfileId) {
                              setDeclarationProfileId(pol.declarationProfileId);
                              setDeclarationProfilePinned(true);
                            } else {
                              setDeclarationProfilePinned(false);
                            }
                            if (pol.policyDocument?.fileId) {
                              setSavedPolicyDocRef(pol.policyDocument);
                              void loadStoredPolicyFile(pol.policyDocument.fileId).then((loaded) => {
                                if (loaded?.base64) {
                                  setPolicyFileInfo({
                                    name: loaded.name,
                                    mimeType: loaded.mimeType,
                                    base64: loaded.base64,
                                  });
                                }
                              });
                            }
                          }}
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
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-medium text-slate-700">
                          Tipo de Apólice
                        </label>
                        {onSavePolicyTypes && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowNewPolicyTypeForm((v) => !v);
                              setNewPolicyTypeError(null);
                            }}
                            className="text-[11px] font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap"
                          >
                            + Novo tipo
                          </button>
                        )}
                      </div>
                      <select
                        value={manualPolicyType}
                        onChange={(e) => setManualPolicyType(e.target.value as PolicyType)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                      >
                        {policyTypeOptions.map((t) => (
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
                          placeholder="ABC1D23"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                        />
                      </div>
                    )}
                  </div>
                )}

                {showNewPolicyTypeForm && onSavePolicyTypes && (
                  <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-semibold text-slate-900">
                          Cadastrar Novo Tipo de Apólice
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Fica salvo para todas as próximas aberturas, filtros do painel e Agenda.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewPolicyTypeForm(false);
                          setNewPolicyTypeError(null);
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded"
                        aria-label="Fechar cadastro de tipo"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Nome do Tipo de Apólice
                        </label>
                        <input
                          type="text"
                          value={newPolicyTypeName}
                          onChange={(e) => {
                            setNewPolicyTypeName(e.target.value);
                            setNewPolicyTypeError(null);
                          }}
                          placeholder="Ex: Condomínio, Transporte, Agrícola..."
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Fluxo base na Agenda &amp; Prazos
                        </label>
                        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                          {(
                            [
                              { key: 'generico', label: 'Genérico' },
                              { key: 'residencial', label: 'Residencial' },
                              { key: 'auto', label: 'Auto' },
                            ] as const
                          ).map((wfOpt) => (
                            <button
                              key={wfOpt.key}
                              type="button"
                              onClick={() => setNewPolicyTypeWorkflow(wfOpt.key)}
                              className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                                newPolicyTypeWorkflow === wfOpt.key
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {wfOpt.label}
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {newPolicyTypeWorkflow === 'auto'
                            ? 'Vistoria, autorização (+2d), peças (+15d) e entrega.'
                            : newPolicyTypeWorkflow === 'residencial'
                              ? 'D+2 nº sinistro, D+10, D+20, D+30 prioritário + recorrência.'
                              : 'D+2 nº sinistro, D+10, D+20, D+30 e acompanhamento recorrente.'}
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Coberturas iniciais padrão (opcional — 1 por linha ou separadas por vírgula)
                      </label>
                      <input
                        type="text"
                        value={newPolicyTypeCoverages}
                        onChange={(e) => setNewPolicyTypeCoverages(e.target.value)}
                        placeholder="Ex: Incêndio, Danos Elétricos, Vendaval, Responsabilidade Civil"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                      />
                    </div>

                    {newPolicyTypeError && (
                      <p className="text-xs text-red-700">{newPolicyTypeError}</p>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewPolicyTypeForm(false);
                          setNewPolicyTypeError(null);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleCreateNewPolicyType}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Salvar e Aplicar Tipo</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Active Rule Summary Strip for Selected Insurer + Policy Type */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 bg-white border border-slate-200 rounded-md">
                  <div className="min-w-0 text-xs text-slate-700">
                    <span className="font-semibold text-slate-900">
                      {effectiveInsurer} · {effectivePolicyType}
                    </span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    {matchedRule ? (
                      <span>
                        <span className="font-medium text-emerald-700">Regra salva</span>
                        {' · '}
                        <span>
                          {matchedRule.applyToAllCoverages
                            ? 'Todas as coberturas'
                            : matchedRule.coverage}
                        </span>
                        {' · '}
                        <span className="font-mono tabular-nums">SLA {resolvedSlaDays}d</span>
                        {' · '}
                        <span className="font-mono tabular-nums">
                          {matchedRule.checklist.length} docs
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        Sem regra específica gravada para este tipo nesta seguradora (usando padrão)
                      </span>
                    )}
                  </div>
                  {onSaveRules && (
                    <button
                      type="button"
                      onClick={handleOpenRuleEditor}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-blue-700" />
                      <span>{matchedRule ? 'Editar regra' : 'Adicionar regra'}</span>
                    </button>
                  )}
                </div>

                {policyTypeFeedback && (
                  <p className="text-xs font-medium text-emerald-700">{policyTypeFeedback}</p>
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
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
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
                  {availableCoverageEntries.map((entry) => {
                    const active = coverage === entry.name;
                    return (
                      <button
                        key={entry.name}
                        type="button"
                        onClick={() => {
                          if (coverage !== entry.name) {
                            setCoverage(entry.name);
                            setSelectedSubEvents([]);
                            setCustomCoverageLabel('');
                            setShowCustomCoverageInput(false);
                          }
                        }}
                        className={`flex flex-col items-start justify-center px-3 py-2 text-left rounded-md border transition-colors ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className="text-xs font-medium leading-snug">{entry.name}</span>
                        {entry.detail && (
                          <span
                            className={`text-[11px] font-normal mt-0.5 tabular-nums ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {entry.detail}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Composite Coverage Sub-Event Selector + Optional Free Text */}
                {compositeSubOptions.length >= 2 ? (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          Especificar evento da cobertura
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Marque 1 ou mais itens para organizar o card, lista, e-mail, PDF e pasta Drive.
                        </p>
                      </div>
                      {isCoverageNarrowed && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSubEvents([]);
                            setCustomCoverageLabel('');
                          }}
                          className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline whitespace-nowrap shrink-0"
                        >
                          Usar cobertura completa
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {compositeSubOptions.map((sub) => {
                        const isPicked = selectedSubEvents.some(
                          (item) => normalizeMatchText(item) === normalizeMatchText(sub)
                        );
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => {
                              setSelectedSubEvents((prev) => {
                                const exists = prev.some(
                                  (item) => normalizeMatchText(item) === normalizeMatchText(sub)
                                );
                                if (exists) {
                                  return prev.filter(
                                    (item) => normalizeMatchText(item) !== normalizeMatchText(sub)
                                  );
                                }
                                const next = [...prev, sub];
                                // Keep options ordered as they appear in the composite coverage
                                return compositeSubOptions.filter((opt) =>
                                  next.some(
                                    (item) => normalizeMatchText(item) === normalizeMatchText(opt)
                                  )
                                );
                              });
                            }}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap transition-colors ${
                              isPicked
                                ? 'bg-blue-700 text-white border-blue-700'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400 hover:text-slate-900'
                            }`}
                          >
                            {isPicked && <Check className="w-3 h-3 shrink-0" />}
                            <span>{sub}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={customCoverageLabel}
                        onChange={(e) => setCustomCoverageLabel(e.target.value)}
                        placeholder="Texto livre opcional (ex.: Destelhamento, Queda de árvore...)"
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-500"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-[11px]">
                      <span className="text-slate-600">
                        Exibição no sinistro:{' '}
                        <strong className="text-slate-900 font-semibold">
                          {effectiveCoverageDisplay}
                        </strong>
                      </span>
                      {isCoverageNarrowed && (
                        <span className="text-slate-500 truncate max-w-full">
                          Apólice: {coverage}
                        </span>
                      )}
                    </div>
                  </div>
                ) : coverage ? (
                  <div>
                    {!showCustomCoverageInput && !customCoverageLabel ? (
                      <button
                        type="button"
                        onClick={() => setShowCustomCoverageInput(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-900"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Especificar rótulo / evento curto para o card (opcional)</span>
                      </button>
                    ) : (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={customCoverageLabel}
                            onChange={(e) => setCustomCoverageLabel(e.target.value)}
                            placeholder={`Rótulo curto para "${coverage}" (opcional)...`}
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setCustomCoverageLabel('');
                              setShowCustomCoverageInput(false);
                            }}
                            className="px-2 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
                          >
                            Usar original
                          </button>
                        </div>
                        {isCoverageNarrowed && (
                          <p className="text-[11px] text-slate-600">
                            Exibição no sinistro:{' '}
                            <strong className="text-slate-900 font-semibold">
                              {effectiveCoverageDisplay}
                            </strong>{' '}
                            <span className="text-slate-400">·</span>{' '}
                            <span className="text-slate-500">Apólice: {coverage}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Adaptive Auto Claim Workspace OR Generic Occurrence Details */}
              {effectivePolicyType === 'Auto' ? (
                <AutoClaimWorkspace
                  clientName={clientName}
                  clientDocumentId={clientDocumentId}
                  clientPhone={clientPhone || whatsappPhone}
                  insurer={effectiveInsurer}
                  policyNumber={effectivePolicyNumber}
                  protocol={(prefill?.existingClaimToDispatch ?? prefill?.existingClaimToEdit)?.protocol}
                  vehicleModel={effectiveVehicleModel}
                  onVehicleModelChange={setVehicleModel}
                  vehiclePlate={effectivePlate}
                  onVehiclePlateChange={(val) => {
                    if (selectedPolicy) {
                      setSelectedPolicyId('manual');
                      setManualInsurer(selectedPolicy.insurer);
                      setManualPolicyNumber(selectedPolicy.policyNumber);
                      setManualPolicyType(selectedPolicy.type);
                      setManualVigenciaStart(selectedPolicy.vigenciaStart);
                      setManualVigenciaEnd(selectedPolicy.vigenciaEnd);
                    }
                    setManualPlate(val);
                  }}
                  occurrenceDate={occurrenceDate}
                  onOccurrenceDateChange={setOccurrenceDate}
                  occurrenceTime={occurrenceTime}
                  onOccurrenceTimeChange={setOccurrenceTime}
                  occurrenceCity={occurrenceCity}
                  onOccurrenceCityChange={setOccurrenceCity}
                  occurrenceLocation={occurrenceLocation}
                  onOccurrenceLocationChange={setOccurrenceLocation}
                  suggestedCity={suggestedCity}
                  occurrenceDescription={occurrenceDescription}
                  onOccurrenceDescriptionChange={setOccurrenceDescription}
                  identifiedDamages={identifiedDamages}
                  onIdentifiedDamagesChange={setIdentifiedDamages}
                  estimatedLoss={estimatedLoss}
                  onEstimatedLossChange={setEstimatedLoss}
                  driverInfo={driverInfo}
                  onDriverInfoChange={setDriverInfo}
                  autoInvolvement={autoInvolvement}
                  onAutoInvolvementChange={setAutoInvolvement}
                  repairShops={repairShops}
                  onQuickCreateShop={onQuickCreateShop}
                  insuredWorkshop={insuredWorkshop}
                  onInsuredWorkshopChange={setInsuredWorkshop}
                  thirdParties={thirdParties}
                  onThirdPartiesChange={setThirdParties}
                  profiles={resolvedAutoProfiles}
                  selectedProfileId={activeDeclarationProfile.id}
                  onSelectProfileId={(pid) => {
                    setDeclarationProfileId(pid);
                    setDeclarationProfilePinned(true);
                  }}
                  declarationMode={declarationMode}
                  onDeclarationModeChange={(mode) => {
                    if (mode === 'manual' && !declarationManualText.trim()) {
                      setDeclarationManualText(renderedAutoDeclaration);
                    }
                    setDeclarationMode(mode);
                  }}
                  declarationText={effectiveDeclarationText}
                  onManualDeclarationChange={setDeclarationManualText}
                  onResetManualToProfile={() => {
                    setDeclarationMode('profile');
                    setDeclarationManualText('');
                  }}
                  includeDeclarationInEmail={includeDeclarationInEmail}
                  onIncludeDeclarationInEmailChange={setIncludeDeclarationInEmail}
                  onOpenAutoDeclarationSettings={onOpenAutoDeclarationSettings}
                  policyValidityBadge={
                    isOutOfValidity ? (
                      <span className="text-[11px] font-semibold text-red-700">
                        Fora da vigência
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-emerald-700">
                        Apólice vigente
                      </span>
                    )
                  }
                />
              ) : (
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
              )}

              {/* Dados Bancários do Cliente (para Formulários de Indenização — oculto para Auto) */}
              {effectivePolicyType !== 'Auto' && (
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
              )}

              {/* Regra & SLA + Editable Learning Checklist (Pasta no Google Drive removida desta etapa) */}
              <div className="border-t border-slate-200 pt-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                  <div className="md:col-span-5 p-4 bg-slate-50 border border-slate-200 rounded-md flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                          <FileText className="w-4 h-4 text-slate-700 shrink-0" />
                          <span className="tabular-nums">
                            Regra &amp; SLA ({resolvedSlaDays} dias)
                          </span>
                        </div>
                        {onSaveRules && (
                          <button
                            type="button"
                            onClick={handleOpenRuleEditor}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{matchedRule ? 'Editar' : 'Cadastrar'}</span>
                          </button>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-900 leading-relaxed">
                        {resolvedFormName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-600 break-all">
                        E-mail: {resolvedInsurerEmail}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-slate-200 text-[11px] text-slate-600 space-y-1">
                      <p
                        className="font-medium text-slate-700 truncate"
                        title={
                          isCoverageNarrowed
                            ? `${effectiveCoverageDisplay} · Apólice: ${coverage}`
                            : effectiveCoverageDisplay
                        }
                      >
                        {effectiveInsurer} · {effectivePolicyType}
                        {effectiveCoverageDisplay ? ` · ${effectiveCoverageDisplay}` : ''}
                      </p>
                      {isCoverageNarrowed && (
                        <p className="text-[11px] text-slate-500 truncate" title={coverage}>
                          Apólice: {coverage}
                        </p>
                      )}
                      <p className="text-slate-500">
                        {resolvedChecklistInfo.matchedScope === 'specific-event'
                          ? resolvedChecklistInfo.source === 'previous-claim'
                            ? `Lembrado do evento "${resolvedChecklistInfo.matchedCoverageLabel}" (${
                                resolvedChecklistInfo.lastClaimProtocol ?? ''
                              })`
                            : `Padrão específico do evento "${resolvedChecklistInfo.matchedCoverageLabel}"${
                                resolvedChecklistInfo.learnedCount > 0
                                  ? ` · ${resolvedChecklistInfo.learnedCount}x`
                                  : ''
                              }`
                          : resolvedChecklistInfo.matchedScope === 'official-coverage' &&
                              isCoverageNarrowed
                            ? `Herdado da cobertura oficial da apólice${
                                resolvedChecklistInfo.learnedCount > 0
                                  ? ` · ${resolvedChecklistInfo.learnedCount}x`
                                  : ''
                              }`
                            : resolvedChecklistInfo.source === 'learned-rule'
                              ? `Checklist aprendido com aberturas anteriores${
                                  resolvedChecklistInfo.learnedCount > 0
                                    ? ` · ${resolvedChecklistInfo.learnedCount}x`
                                    : ''
                                }`
                              : resolvedChecklistInfo.source === 'previous-claim'
                                ? `Lembrado do sinistro anterior ${
                                    resolvedChecklistInfo.lastClaimProtocol ?? ''
                                  }`
                                : resolvedChecklistInfo.source === 'rule'
                                  ? 'Regra configurada para esta seguradora'
                                  : 'Checklist padrão inicial (aprende ao salvar)'}
                      </p>
                    </div>
                  </div>

                  <div className="md:col-span-7 p-4 bg-white border border-slate-200 rounded-md flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            Checklist Obrigatório
                          </span>
                          <span className="text-xs font-mono text-slate-500 tabular-nums">
                            {checklist.filter((i) => i.received).length}/{checklist.length}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Edite, adicione ou remova itens — o sistema lembra por Seguradora, Ramo e Cobertura.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {canRestoreBaseline && (
                          <button
                            type="button"
                            onClick={handleRestoreChecklistBaseline}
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
                              checklistDiffersFromSaved || checklistEditedInSession
                                ? 'text-white bg-slate-900 hover:bg-slate-800 border-slate-900'
                                : 'text-blue-700 bg-blue-50/70 hover:bg-blue-100 border-blue-200'
                            }`}
                            title={`Salvar este checklist imediatamente como padrão para ${effectiveInsurer} · ${effectivePolicyType} · ${checklistLearningTargetCoverage}`}
                          >
                            <BookmarkCheck className="w-3.5 h-3.5" />
                            <span>Fixar padrão</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isCoverageNarrowed && onSaveRules && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded text-[11px]">
                        <span className="text-slate-600 font-medium">
                          Escopo ao salvar/aprender checklist:
                        </span>
                        <div className="inline-flex items-center gap-1 p-0.5 bg-slate-200/70 rounded">
                          <button
                            type="button"
                            onClick={() => setChecklistLearnScope('specific')}
                            className={`px-2 py-0.5 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
                              checklistLearnScope === 'specific'
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                            title={`Gravar regra exclusiva para "${effectiveCoverageDisplay}"`}
                          >
                            Evento ({effectiveCoverageDisplay})
                          </button>
                          <button
                            type="button"
                            onClick={() => setChecklistLearnScope('official')}
                            className={`px-2 py-0.5 text-[11px] font-medium rounded whitespace-nowrap transition-colors ${
                              checklistLearnScope === 'official'
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                            title={`Gravar regra compartilhada para "${coverage}"`}
                          >
                            Cobertura completa
                          </button>
                        </div>
                      </div>
                    )}

                    {checklist.length === 0 ? (
                      <div className="py-5 px-3 bg-slate-50 border border-dashed border-slate-200 rounded text-center space-y-2">
                        <p className="text-xs text-slate-600">
                          Nenhum documento listado neste checklist.
                        </p>
                        {canRestoreBaseline && (
                          <button
                            type="button"
                            onClick={handleRestoreChecklistBaseline}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restaurar padrão</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                        {checklist.map((item) => {
                          const isEditing = editingChecklistItemId === item.id;
                          return (
                            <div
                              key={item.id}
                              className="group flex items-start justify-between gap-2 rounded px-1.5 py-1 hover:bg-slate-50 transition-colors"
                            >
                              {isEditing ? (
                                <div className="flex-1 flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editingChecklistItemText}
                                    onChange={(e) => {
                                      setEditingChecklistItemText(e.target.value);
                                      setChecklistInlineError(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveEditChecklistItem(item.id);
                                      } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        handleCancelEditChecklistItem();
                                      }
                                    }}
                                    autoFocus
                                    className="flex-1 px-2 py-1 text-xs bg-white border border-blue-400 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveEditChecklistItem(item.id)}
                                    className="p-1 text-emerald-700 hover:bg-emerald-50 rounded shrink-0"
                                    aria-label="Salvar item"
                                    title="Salvar alteração"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleCancelEditChecklistItem}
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
                                    onClick={() => handleToggleChecklist(item.id)}
                                    className="flex-1 flex items-start gap-2 text-left text-xs text-slate-700 hover:text-slate-900 min-w-0"
                                  >
                                    {item.received ? (
                                      <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                                    ) : (
                                      <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                                    )}
                                    <span
                                      className={`break-words ${
                                        item.received ? 'line-through text-slate-400' : ''
                                      }`}
                                    >
                                      {item.label}
                                    </span>
                                  </button>
                                  <div className="flex items-center gap-1 shrink-0 opacity-80 group-hover:opacity-100">
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditChecklistItem(item)}
                                      className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded"
                                      aria-label={`Editar ${item.label}`}
                                      title="Editar item"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteChecklistItem(item.id)}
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

                    {/* Quick Create Checklist Item */}
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newChecklistItemText}
                          onChange={(e) => {
                            setNewChecklistItemText(e.target.value);
                            if (checklistInlineError) setChecklistInlineError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddChecklistItem();
                            }
                          }}
                          placeholder="Adicionar novo documento ao checklist..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddChecklistItem}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Adicionar</span>
                        </button>
                      </div>

                      {checklistInlineError && (
                        <p className="text-[11px] text-red-700">{checklistInlineError}</p>
                      )}
                      {checklistFeedback && (
                        <p className="text-[11px] font-medium text-emerald-700">
                          {checklistFeedback}
                        </p>
                      )}
                      {!checklistInlineError && !checklistFeedback && (checklistDiffersFromSaved || checklistEditedInSession) && (
                        <p className="text-[11px] text-slate-500">
                          Alterações serão aprendidas ao salvar/abrir este sinistro, ou clique em Fixar padrão agora.
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Formulários Oficiais da Seguradora e Tipo Relacionado */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-900 block">
                        Formulários Oficiais ({matchingPdfTemplates.length}{' '}
                        {matchingPdfTemplates.length === 1 ? 'disponível' : 'disponíveis'})
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Exibindo somente formulários de <strong>{effectiveInsurer}</strong> para o
                        tipo <strong>{effectivePolicyType}</strong>.
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 border border-slate-200 rounded bg-white">
                    {matchingPdfTemplates.length === 0 ? (
                      <div className="px-3 py-2.5 text-xs text-slate-500">
                        Nenhum formulário oficial vinculado a <strong>{effectiveInsurer}</strong> no
                        tipo <strong>{effectivePolicyType}</strong>.
                      </div>
                    ) : (
                      matchingPdfTemplates.map((tpl) => (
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
                      ))
                    )}

                    {/* Formulário Interno de Acompanhamento (Todas as Cias · Uso Interno) */}
                    <div className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          Formulário Interno de Acompanhamento (Registro Inicial)
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Todas as seguradoras · Uso interno · Não enviado à seguradora
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={internalFormBusy}
                          onClick={() => void handleDownloadInternalFormPdf()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap disabled:opacity-50"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{internalFormBusy ? 'Gerando...' : 'Baixar PDF'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Step 2: Auto Declaration + Official PDF Forms + Email Dispatch + Google Drive/Gmail */
            <div className="space-y-5">
              {/* Auto Declaration Card in Step 2 */}
              {effectivePolicyType === 'Auto' && (
                <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Declaração de Sinistro Automotivo ({activeDeclarationProfile.name})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Pronta para assinatura do segurado, envio por WhatsApp e anexo automático no e-mail / .eml.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={step2DeclPdfBusy !== null}
                        onClick={async () => {
                          setStep2DeclPdfBusy('download');
                          try {
                            const draftClaim = buildDraftClaimObject(null);
                            const bytes = await generateAutoDeclarationPdfBytes(
                              effectiveDeclarationText,
                              {
                                protocol: draftClaim.protocol,
                                insurer: draftClaim.insurer,
                                policyNumber: draftClaim.policyNumber,
                                clientName: draftClaim.clientName,
                                clientDocumentId: draftClaim.clientDocumentId,
                                vehiclePlate: draftClaim.vehiclePlate,
                              }
                            );
                            downloadPdfBytes(
                              bytes,
                              buildAutoDeclarationPdfFileName({
                                vehiclePlate: draftClaim.vehiclePlate,
                                protocol: draftClaim.protocol,
                                clientName: draftClaim.clientName,
                              })
                            );
                          } finally {
                            setStep2DeclPdfBusy(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded whitespace-nowrap disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{step2DeclPdfBusy === 'download' ? 'Gerando...' : 'Baixar PDF (Assinatura)'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={step2DeclPdfBusy !== null}
                        onClick={async () => {
                          setStep2DeclPdfBusy('print');
                          try {
                            const draftClaim = buildDraftClaimObject(null);
                            const bytes = await generateAutoDeclarationPdfBytes(
                              effectiveDeclarationText,
                              {
                                protocol: draftClaim.protocol,
                                insurer: draftClaim.insurer,
                                policyNumber: draftClaim.policyNumber,
                                clientName: draftClaim.clientName,
                                clientDocumentId: draftClaim.clientDocumentId,
                                vehiclePlate: draftClaim.vehiclePlate,
                              }
                            );
                            printPdfBytes(bytes);
                          } finally {
                            setStep2DeclPdfBusy(null);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded whitespace-nowrap disabled:opacity-60"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Imprimir</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(effectiveDeclarationText);
                            setStep2DeclCopied(true);
                            window.setTimeout(() => setStep2DeclCopied(false), 2000);
                          } catch {}
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded whitespace-nowrap"
                      >
                        {step2DeclCopied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{step2DeclCopied ? 'Copiado' : 'Copiar texto'}</span>
                      </button>
                      <a
                        href={buildAutoDeclarationWhatsAppUrl(
                          clientPhone || whatsappPhone,
                          effectiveDeclarationText
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeDeclarationInEmail}
                      onChange={(e) => setIncludeDeclarationInEmail(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <span>
                      Incluir texto da Declaração no corpo do e-mail e anexar o PDF automaticamente (.eml, Gmail, Outlook e Drive)
                    </span>
                  </label>
                </div>
              )}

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

                <div className="divide-y divide-slate-200 border border-slate-200 rounded bg-white">
                  {templates.length === 0 ? (
                    <p className="p-3 text-xs text-slate-500">
                      Nenhum modelo PDF oficial cadastrado. Você pode cadastrar novos PDFs em{' '}
                      <strong>Regras & Seguradoras → Modelos PDF Oficiais</strong>.
                    </p>
                  ) : matchingPdfTemplates.length === 0 && !showAllCreatedForms ? (
                    <p className="p-3 text-xs text-slate-500">
                      Nenhum formulário oficial vinculado a <strong>{effectiveInsurer}</strong> no
                      tipo <strong>{effectivePolicyType}</strong>.
                    </p>
                  ) : (
                    (showAllCreatedForms ? templates : matchingPdfTemplates).map((tpl) => (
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
                    ))
                  )}

                  {/* Formulário Interno de Acompanhamento (sempre no final para todos os sinistros · uso interno) */}
                  <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        Formulário Interno de Acompanhamento (Registro Inicial)
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Todas as seguradoras · Uso interno · Não anexado ao e-mail da seguradora
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={internalFormBusy}
                        onClick={() => void handleDownloadInternalFormPdf()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap disabled:opacity-50"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{internalFormBusy ? 'Gerando...' : 'Baixar PDF'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Saved Policy PDF row in Step 2 (Aviso) */}
                <div className="p-3 bg-white border border-slate-200 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        Apólice do Segurado (salva no sistema e anexada ao .eml)
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                      {policyFileInfo?.name || effectivePolicyDocRef?.name
                        ? `${policyFileInfo?.name || effectivePolicyDocRef?.name} · salva no sistema e incluída nos anexos do e-mail`
                        : 'Nenhum PDF da apólice anexado ainda — anexe abaixo para salvar e enviar no e-mail.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(policyFileInfo?.base64 || effectivePolicyDocRef?.fileId) && (
                      <button
                        type="button"
                        disabled={policyDocBusy}
                        onClick={() => void handleDownloadSavedPolicy()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded whitespace-nowrap shrink-0 disabled:opacity-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{policyDocBusy ? 'Baixando...' : 'Baixar Apólice'}</span>
                      </button>
                    )}
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer whitespace-nowrap shrink-0">
                      <input
                        type="file"
                        accept="application/pdf"
                        onChange={handleUploadPolicyFileOnly}
                        className="hidden"
                      />
                      <FileUp className="w-3.5 h-3.5" />
                      <span>
                        {policyFileInfo?.base64 || effectivePolicyDocRef?.fileId
                          ? 'Trocar PDF'
                          : 'Anexar Apólice PDF'}
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Resumo do E-mail (.eml) — exibição enxuta com opção de editar */}
              <div className="p-4 bg-white border border-slate-200 rounded-md space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="w-4 h-4 text-blue-700 shrink-0" />
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Resumo do E-mail (.eml)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Prévia do comunicado pronto para envio com formulários preenchidos em anexo.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {onOpenEmlSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenEmlSettings();
                        }}
                        className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        Personalizar padrão .eml
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={workspaceBusy}
                      onClick={() => void handleDownloadOutlook2019DraftWithPdfs()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded whitespace-nowrap disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar .eml</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEmailFullEditor((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 bg-white hover:bg-slate-50 rounded whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{showEmailFullEditor ? 'Ocultar edição' : 'Editar e-mail'}</span>
                    </button>
                  </div>
                </div>

                {!showEmailFullEditor ? (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded space-y-2.5 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
                          Para
                        </span>
                        <span className="font-mono text-slate-900 break-all">
                          {emailRecipient || DEFAULT_CLAIM_OPENING_EMAIL}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block">
                          Assunto
                        </span>
                        <span className="font-medium text-slate-900 break-words">
                          {emailSubject || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200/80">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 inline-flex items-center gap-1 mb-1">
                        <Paperclip className="w-3 h-3" />
                        <span>Anexos previstos no .eml ({plannedEmailAttachmentNames.length})</span>
                      </span>
                      {plannedEmailAttachmentNames.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {plannedEmailAttachmentNames.map((fileName) => (
                            <span
                              key={fileName}
                              className="inline-flex items-center px-2 py-0.5 text-[11px] font-mono bg-white border border-slate-200 rounded text-slate-700"
                            >
                              {fileName}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Nenhum formulário PDF vinculado — o .eml será gerado com o resumo no corpo.
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-200/80">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 block mb-1">
                        Resumo da mensagem
                      </span>
                      <div className="max-h-32 overflow-y-auto whitespace-pre-line text-slate-700 leading-relaxed font-mono text-[11px] bg-white border border-slate-200 rounded p-2.5">
                        {emailBody || 'Sem conteúdo.'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="block text-xs font-semibold text-slate-700">
                            E-mail de Abertura (Para)
                          </label>
                          {emailRecipient.trim().toLowerCase() !== DEFAULT_CLAIM_OPENING_EMAIL && (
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
                          className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Assunto do E-mail
                        </label>
                        <input
                          type="text"
                          value={emailSubject}
                          onChange={(e) => {
                            setEmailSubject(e.target.value);
                            setEmailContentManuallyEdited(true);
                          }}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          Corpo do E-mail
                        </label>
                        {emailContentManuallyEdited && (
                          <button
                            type="button"
                            onClick={() => setEmailContentManuallyEdited(false)}
                            className="text-[11px] font-medium text-blue-700 hover:text-blue-900 whitespace-nowrap"
                          >
                            Restaurar texto automático
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={7}
                        value={emailBody}
                        onChange={(e) => {
                          setEmailBody(e.target.value);
                          setEmailContentManuallyEdited(true);
                        }}
                        className="w-full px-3 py-2 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Confirmação de Envio, Download Automático do .eml e Disparo da Programação */}
              <div className="p-4 bg-emerald-50/50 border border-emerald-200 rounded-md space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Confirmação de Envio, Download .eml &amp; Disparo da Programação</span>
                </div>

                {/* 1. Confirmar que foi enviado */}
                <div className="space-y-2.5 bg-white border border-emerald-200/80 rounded-md p-3">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={externalEmailSentChecked}
                      onChange={(e) => setExternalEmailSentChecked(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-slate-900 block">
                        Confirmar que o e-mail foi enviado para a seguradora
                      </span>
                      <span className="text-[11px] text-slate-600 block mt-0.5">
                        Registra o aviso oficial enviado em {effectiveInsurer} e move o sinistro para &ldquo;Comunicado a cia&rdquo;.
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
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900"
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
                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Canal utilizado
                        </label>
                        <select
                          value={externalEmailChannel}
                          onChange={(e) => setExternalEmailChannel(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-900"
                        >
                          <option value="E-mail Outlook 2019 (.eml)">
                            E-mail Outlook (.eml)
                          </option>
                          <option value="E-mail externo (Gmail / Outlook)">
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
                </div>

                {/* 2. Baixar automaticamente o .eml */}
                <label className="flex items-start gap-2.5 bg-white border border-slate-200 rounded-md p-3 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoDownloadEmlChecked}
                    onChange={(e) => setAutoDownloadEmlChecked(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>
                    <strong className="text-slate-900">Baixar automaticamente o arquivo .eml</strong>{' '}
                    ao confirmar (já com formulários preenchidos, declaração e apólice em anexo).
                  </span>
                </label>

                {/* 3. Disparo da Programação (Agenda & Prazos) */}
                <div className="bg-white border border-slate-200 rounded-md p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={triggerWorkflowScheduleChecked}
                        onChange={(e) => setTriggerWorkflowScheduleChecked(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      <div>
                        <span className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5 text-emerald-700" />
                          <span>Disparar programação automática na Agenda &amp; Prazos</span>
                        </span>
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          Cria e agenda as etapas de acompanhamento e cobrança a partir de {formatYmdBR(externalNoticeDate || getTodayYmd())}.
                        </span>
                      </div>
                    </label>

                    {triggerWorkflowScheduleChecked && (
                      <select
                        aria-label="Selecionar modelo de programação"
                        value={resolvedWorkflowTemplateKey}
                        onChange={(e) =>
                          setWorkflowTemplateKeyOverride(e.target.value as WorkflowTemplateKey)
                        }
                        className="px-2.5 py-1 text-xs font-medium bg-slate-50 border border-slate-200 rounded text-slate-900"
                      >
                        <option value="residencial">
                          {workflowConfig.templates.residencial.label}
                        </option>
                        <option value="auto">{workflowConfig.templates.auto.label}</option>
                        <option value="generico">
                          {workflowConfig.templates.generico.label}
                        </option>
                      </select>
                    )}
                  </div>

                  {triggerWorkflowScheduleChecked && scheduledPreviewSteps.length > 0 && (
                    <div className="pl-6 pt-2 border-t border-slate-100 space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-600">
                        Etapas programadas ({scheduledPreviewSteps.length}):
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {scheduledPreviewSteps.map((s) => (
                          <div
                            key={s.stepKey}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-200/80 rounded text-[11px]"
                          >
                            <span className="text-slate-800 font-medium truncate">
                              {s.title}
                            </span>
                            <span className="font-mono text-slate-600 shrink-0 whitespace-nowrap">
                              {s.offsetLabel} · {s.dueLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Google Drive opcional apenas quando já conectado */}
                {workspaceToken && (
                  <label className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-md p-3 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveToDriveChecked}
                      onChange={(e) => setSaveToDriveChecked(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <HardDrive className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    <span>
                      Salvar também pasta ({driveFolderPreview}) e PDFs preenchidos no Google Drive
                    </span>
                  </label>
                )}
              </div>

              {/* Aviso automático para oficinas se Auto */}
              {effectivePolicyType === 'Auto' && (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <Wrench className="w-4 h-4 text-slate-800 shrink-0" />
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          Aviso Automático para Oficinas Cadastradas (Ramo Auto)
                        </h4>
                        {workshopDispatches.length > 0 && (
                          <p className="text-[11px] text-slate-500">
                            Pré-preenchido automaticamente pelas oficinas indicadas na Etapa 1 (
                            {workshopDispatches.length}{' '}
                            {workshopDispatches.length === 1 ? 'oficina' : 'oficinas'})
                          </p>
                        )}
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={notifyWorkshop}
                        onChange={(e) => setNotifyWorkshop(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>
                        {workshopDispatches.length > 1
                          ? 'Disparar avisos para oficinas'
                          : 'Disparar aviso para oficina'}
                      </span>
                    </label>
                  </div>

                  {notifyWorkshop && (
                    <div className="space-y-3 pt-2 border-t border-slate-200">
                      {workshopDispatches.length > 0 ? (
                        workshopDispatches.map((dispatch) => {
                          const shopObj = repairShops.find((s) => s.id === dispatch.shopId);
                          const bucketObj = indicatedWorkshopBuckets.find(
                            (b) => b.shopId === dispatch.shopId
                          );
                          const displayShopName =
                            shopObj?.name ?? bucketObj?.shopName ?? 'Oficina selecionada';
                          const displayMeta = [
                            shopObj?.city ?? bucketObj?.city,
                            shopObj?.phone ?? bucketObj?.phone,
                            shopObj?.email ?? bucketObj?.email,
                          ]
                            .filter(Boolean)
                            .join(' · ');

                          return (
                            <div
                              key={dispatch.shopId}
                              className="p-3 bg-white border border-slate-200 rounded-md space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={dispatch.enabled}
                                    onChange={(e) => {
                                      const checked = e.target.checked;
                                      setWorkshopDispatches((prev) =>
                                        prev.map((item) =>
                                          item.shopId === dispatch.shopId
                                            ? { ...item, enabled: checked }
                                            : item
                                        )
                                      );
                                    }}
                                    className="rounded border-slate-300 text-blue-700"
                                  />
                                  <span>{displayShopName}</span>
                                </label>
                                <span className="text-[11px] font-medium text-blue-700">
                                  {dispatch.targets.join(' · ')}
                                </span>
                              </div>
                              {displayMeta && (
                                <p className="text-[11px] text-slate-500">{displayMeta}</p>
                              )}
                              {dispatch.enabled && (
                                <textarea
                                  rows={5}
                                  value={dispatch.message}
                                  onChange={(e) => {
                                    const nextMsg = e.target.value;
                                    setWorkshopDispatches((prev) =>
                                      prev.map((item) =>
                                        item.shopId === dispatch.shopId
                                          ? { ...item, message: nextMsg, manuallyEdited: true }
                                          : item
                                      )
                                    );
                                  }}
                                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50/70 border border-slate-200 rounded-md text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                                />
                              )}
                            </div>
                          );
                        })
                      ) : (
                        <div className="space-y-2">
                          <select
                            value={selectedShopId}
                            onChange={(e) => setSelectedShopId(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                          >
                            {compatibleShops.map((shop) => (
                              <option key={shop.id} value={shop.id}>
                                {shop.name}
                                {shop.city ? ` — ${shop.city}` : ''}
                                {shop.cnpj ? ` · CNPJ ${shop.cnpj}` : ''}
                                {shop.phone ? ` (${shop.phone})` : ''}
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
                </div>
              )}

              {workspaceError && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-900">
                  {workspaceError}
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
                  onClick={() => {
                    if (policyClientConflict) {
                      onNotify?.(
                        'Confirme primeiro se deseja cadastrar o novo cliente da apólice importada.'
                      );
                      policyConflictBannerRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      });
                      return;
                    }
                    if (!skipClientSyncForThisClaim) {
                      syncLinkedClientProgressively({ quiet: true });
                    }
                    setStep(2);
                  }}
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
                <button
                  type="button"
                  disabled={workspaceBusy || !canOpenClaim}
                  onClick={handleConfirmStep2Click}
                  className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {workspaceBusy
                      ? 'Processando...'
                      : externalEmailSentChecked && autoDownloadEmlChecked && triggerWorkflowScheduleChecked
                        ? 'Confirmar Envio, Baixar .eml e Disparar Programação'
                        : externalEmailSentChecked && autoDownloadEmlChecked
                          ? 'Confirmar Envio e Baixar .eml'
                          : externalEmailSentChecked && triggerWorkflowScheduleChecked
                            ? 'Confirmar Envio e Disparar Programação'
                            : externalEmailSentChecked
                              ? 'Confirmar Envio'
                              : triggerWorkflowScheduleChecked
                                ? 'Salvar e Disparar Programação'
                                : 'Salvar Disparo'}
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Focused Modal: Inline Insurer Rule Editor (saves for this & future openings) */}
      {ruleEditorOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inline-rule-editor-title"
          onClick={() => setRuleEditorOpen(false)}
        >
          <form
            onSubmit={handleSaveInlineRule}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3
                  id="inline-rule-editor-title"
                  className="font-display font-bold text-base text-slate-900"
                >
                  Regras da Seguradora — {effectiveInsurer} · {effectivePolicyType}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  As alterações são aplicadas nesta abertura e ficam gravadas para próximas aberturas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRuleEditorOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                aria-label="Fechar editor de regra"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Scope Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-800">
                  Aplicação desta regra nas próximas aberturas
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRuleEditorScope('all')}
                    className={`p-3 text-left rounded-md border transition-colors ${
                      ruleEditorScope === 'all'
                        ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      Padrão para {effectiveInsurer} · {effectivePolicyType}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Vale para todas as coberturas deste tipo nesta seguradora.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRuleEditorScope('coverage')}
                    className={`p-3 text-left rounded-md border transition-colors ${
                      ruleEditorScope === 'coverage'
                        ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900">
                      Específica para uma cobertura
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Sobrescreve apenas a cobertura selecionada abaixo.
                    </p>
                  </button>
                </div>
              </div>

              {ruleEditorScope === 'coverage' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cobertura específica desta regra
                  </label>
                  <input
                    type="text"
                    required
                    value={ruleEditorTargetCoverage}
                    onChange={(e) => setRuleEditorTargetCoverage(e.target.value)}
                    placeholder="Ex: Danos Elétricos"
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Coberturas exibidas para {effectiveInsurer} · {effectivePolicyType} (1 por linha)
                </label>
                <textarea
                  rows={4}
                  value={ruleEditorCoveragesText}
                  onChange={(e) => setRuleEditorCoveragesText(e.target.value)}
                  placeholder={'Incêndio, Explosão e Queda de Raio\nDanos Elétricos\nVendaval e Granizo'}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Prazo SLA (dias)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    required
                    value={ruleEditorSlaDays}
                    onChange={(e) => setRuleEditorSlaDays(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    E-mail de Abertura da Seguradora
                  </label>
                  <input
                    type="email"
                    required
                    value={ruleEditorEmail}
                    onChange={(e) => setRuleEditorEmail(e.target.value)}
                    placeholder={DEFAULT_CLAIM_OPENING_EMAIL}
                    className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nome / Modelo do Formulário da Seguradora
                </label>
                <input
                  type="text"
                  required
                  value={ruleEditorFormName}
                  onChange={(e) => setRuleEditorFormName(e.target.value)}
                  placeholder={`Aviso de Sinistro ${effectiveInsurer} (${effectivePolicyType})`}
                  className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-md text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Checklist Obrigatório de Documentos (1 item por linha)
                </label>
                <textarea
                  rows={5}
                  required
                  value={ruleEditorChecklistText}
                  onChange={(e) => {
                    setRuleEditorChecklistText(e.target.value);
                    setRuleEditorError(null);
                  }}
                  placeholder={'Documento de identificação do segurado (RG/CNH)\nRelato descritivo da ocorrência\nFotos ou evidências dos danos'}
                  className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900"
                />
              </div>

              {ruleEditorError && (
                <p className="text-xs text-red-700">{ruleEditorError}</p>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRuleEditorOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Gravar Regra para Próximas Aberturas</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
