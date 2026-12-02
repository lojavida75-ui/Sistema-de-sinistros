import type {
  AddressInfo,
  AutoDriverInfo,
  AutoInvolvement,
  BankAccountInfo,
  BoletoStatus,
  ClaimChecklistItem,
  EmailProvider,
  PolicyType,
  PreliminaryClaimStatus,
  StoredPolicyDocumentRef,
  ThirdPartyInfo,
  WorkflowTemplateKey,
  WorkshopIndication,
} from '../types/claims';

export const DRAFT_STORAGE_KEYS = {
  OPEN_CLAIM_NEW: 'sinistroflow_open_claim_draft_v1',
  OPEN_CLAIM_EDITS: 'sinistroflow_open_claim_edit_drafts_v1',
  FLOW_INTAKE: 'sinistroflow_flow_intake_draft_v1',
} as const;

const MAX_INLINE_PDF_BASE64_CHARS = 450_000;
const MAX_STORED_EDIT_DRAFTS = 10;

export interface OpenClaimModalDraft {
  updatedAt: string;
  step: 1 | 2;
  inlineParserProfileId: string;
  inlineExtractSummary: string | null;
  policyFileInfo?: {
    name: string;
    mimeType: string;
    base64: string;
  } | null;
  policyDocument?: StoredPolicyDocumentRef | null;

  // Client & Contact & Address & Bank
  selectedClientId: string;
  clientName: string;
  clientDocumentId: string;
  clientPhone: string;
  clientEmail: string;
  whatsappAlias: string;
  whatsappPhone: string;
  whatsappRelationPreset: string;
  whatsappRelationCustom: string;
  whatsappSectionExpanded: boolean;
  boletoStatus: BoletoStatus;
  paymentMethod: string;
  clientAddress: AddressInfo;
  riskAddress: AddressInfo;
  bankAccount: BankAccountInfo;

  // Policy & Occurrence
  selectedPolicyId: string;
  manualInsurer: string;
  manualPolicyNumber: string;
  manualPolicyType: PolicyType;
  manualVigenciaStart: string;
  manualVigenciaEnd: string;
  manualPlate: string;
  contractedCoverages: string[];
  contractedCoverageDetails?: Record<string, string>;
  occurrenceDate: string;
  estimatedLoss: string;
  occurrenceDescription: string;
  assistCompany: string;
  assistContact: string;
  assistPhone: string;

  // Auto & Declaration
  vehicleModel: string;
  occurrenceTime: string;
  occurrenceLocation: string;
  occurrenceCity: string;
  identifiedDamages: string;
  driverInfo: AutoDriverInfo;
  autoInvolvement: AutoInvolvement;
  insuredWorkshop?: WorkshopIndication;
  thirdPartyInfo: ThirdPartyInfo;
  thirdParties?: ThirdPartyInfo[];
  declarationProfileId: string;
  declarationProfilePinned: boolean;
  declarationMode: 'profile' | 'manual';
  declarationManualText: string;
  includeDeclarationInEmail: boolean;

  // Coverage & Checklist
  coverage: string;
  selectedSubEvents: string[];
  customCoverageLabel: string;
  showCustomCoverageInput: boolean;
  checklistLearnScope: 'specific' | 'official';
  checklist: ClaimChecklistItem[];
  checklistEditedInSession: boolean;

  // Step 2 — Email & Dispatch
  emailRecipient: string;
  emailRecipientManuallyEdited: boolean;
  emailSubject: string;
  emailBody: string;
  emailContentManuallyEdited: boolean;
  notifyWorkshop: boolean;
  selectedShopId: string;
  workshopMessage: string;
  workshopDispatches?: Array<{
    shopId: string;
    enabled: boolean;
    message: string;
    targets: string[];
    manuallyEdited?: boolean;
  }>;
  saveToDriveChecked: boolean;
  sendRealGmailChecked: boolean;
  emailSendProvider: EmailProvider;
  externalEmailSentChecked: boolean;
  externalNoticeDate: string;
  externalInsurerClaimNumber: string;
  externalEmailChannel: string;
  autoDownloadEmlChecked: boolean;
  triggerWorkflowScheduleChecked?: boolean;
  workflowTemplateKey?: WorkflowTemplateKey | null;
}

export interface FlowIntakeModalDraft {
  updatedAt: string;
  whatsappAlias: string;
  whatsappPhone: string;
  contactRelation: string;
  customRelation: string;
  capturedMessages: string[];
  pasteBoxOpen: boolean;
  pasteText: string;
  selectedClientId: string;
  insuredName: string;
  insuredLinkStatus: 'confirmado' | 'pendente';
  matchedVia: 'phone' | 'claim_history' | 'name' | null;
  showNewClientInline: boolean;
  newClientDoc: string;
  newClientPhone: string;
  newClientEmail: string;
  insurer: string;
  policyType: PolicyType;
  policyNumber: string;
  vigenciaStart: string;
  vigenciaEnd: string;
  vehiclePlate: string;
  boletoStatus: BoletoStatus;
  occurrenceDate: string;
  occurrenceType: string;
  summary: string;
  detectedFlags: {
    insurer: boolean;
    occurrenceDate: boolean;
    occurrenceType: boolean;
    vehiclePlate: boolean;
    summary: boolean;
  };
  autoInvolvement: AutoInvolvement;
  thirdPartyName: string;
  thirdPartyPhone: string;
  thirdPartyVehicle: string;
  thirdPartyPlate: string;
  thirdPartyNotes: string;
  preliminaryStatus: PreliminaryClaimStatus;
  statusManuallyEdited: boolean;
  customMessageOverride: string | null;
}

function hasAnyAddressValue(addr?: AddressInfo | null): boolean {
  if (!addr) return false;
  return Boolean(
    addr.logradouro?.trim() ||
      addr.numero?.trim() ||
      addr.complemento?.trim() ||
      addr.bairro?.trim() ||
      addr.cidade?.trim() ||
      addr.estado?.trim() ||
      addr.cep?.trim()
  );
}

function hasAnyBankValue(bank?: BankAccountInfo | null): boolean {
  if (!bank) return false;
  return Boolean(
    bank.accountType ||
      bank.bankName?.trim() ||
      bank.bankCode?.trim() ||
      bank.agency?.trim() ||
      bank.accountNumber?.trim() ||
      bank.holderCpf?.trim()
  );
}

function hasAnyThirdPartyValue(tp?: ThirdPartyInfo | null): boolean {
  if (!tp) return false;
  return Boolean(
    tp.name?.trim() ||
      tp.documentId?.trim() ||
      tp.phone?.trim() ||
      tp.vehicleModel?.trim() ||
      tp.vehiclePlate?.trim() ||
      tp.notes?.trim() ||
      tp.workshop?.shopName?.trim()
  );
}

function hasAnyDriverValue(driver?: AutoDriverInfo | null): boolean {
  if (!driver) return false;
  return Boolean(
    !driver.isInsured ||
      driver.name?.trim() ||
      driver.documentId?.trim() ||
      driver.cnh?.trim() ||
      driver.relation?.trim()
  );
}

export function hasMeaningfulOpenClaimDraft(
  draft: OpenClaimModalDraft,
  todayYMD: string
): boolean {
  return Boolean(
    draft.step === 2 ||
      draft.clientName.trim() ||
      draft.clientDocumentId.trim() ||
      draft.clientPhone.trim() ||
      draft.clientEmail.trim() ||
      draft.whatsappAlias.trim() ||
      draft.whatsappPhone.trim() ||
      draft.whatsappRelationPreset.trim() ||
      draft.whatsappRelationCustom.trim() ||
      (draft.selectedClientId && draft.selectedClientId !== 'custom') ||
      (draft.selectedPolicyId && draft.selectedPolicyId !== 'manual') ||
      draft.manualPolicyNumber.trim() ||
      draft.manualPlate.trim() ||
      draft.manualInsurer !== 'Porto Seguro' ||
      draft.manualPolicyType !== 'Auto' ||
      (draft.occurrenceDate && draft.occurrenceDate !== todayYMD) ||
      draft.estimatedLoss.trim() ||
      draft.occurrenceDescription.trim() ||
      draft.assistCompany.trim() ||
      draft.assistContact.trim() ||
      draft.assistPhone.trim() ||
      draft.vehicleModel.trim() ||
      draft.occurrenceTime.trim() ||
      draft.occurrenceLocation.trim() ||
      draft.occurrenceCity.trim() ||
      draft.identifiedDamages.trim() ||
      draft.declarationMode === 'manual' ||
      draft.declarationManualText.trim() ||
      draft.declarationProfilePinned ||
      draft.autoInvolvement !== 'segurado' ||
      hasAnyDriverValue(draft.driverInfo) ||
      Boolean(draft.insuredWorkshop?.shopName?.trim()) ||
      hasAnyThirdPartyValue(draft.thirdPartyInfo) ||
      Boolean(draft.thirdParties?.some((tp) => hasAnyThirdPartyValue(tp))) ||
      hasAnyAddressValue(draft.clientAddress) ||
      hasAnyAddressValue(draft.riskAddress) ||
      hasAnyBankValue(draft.bankAccount) ||
      draft.boletoStatus !== 'Não localizado' ||
      draft.paymentMethod.trim() ||
      draft.contractedCoverages.length > 0 ||
      draft.selectedSubEvents.length > 0 ||
      draft.customCoverageLabel.trim() ||
      draft.checklistEditedInSession ||
      draft.emailRecipientManuallyEdited ||
      draft.emailContentManuallyEdited ||
      draft.externalEmailSentChecked ||
      draft.externalInsurerClaimNumber.trim() ||
      draft.policyFileInfo ||
      draft.policyDocument
  );
}

function sanitizeOpenClaimDraftForStorage(
  draft: OpenClaimModalDraft,
  stripFile = false
): OpenClaimModalDraft {
  const fileTooLarge =
    Boolean(draft.policyFileInfo?.base64) &&
    (draft.policyFileInfo?.base64.length ?? 0) > MAX_INLINE_PDF_BASE64_CHARS;
  if (stripFile || fileTooLarge) {
    return {
      ...draft,
      policyFileInfo: null,
    };
  }
  return draft;
}

export function loadOpenClaimDraft(claimId?: string | null): OpenClaimModalDraft | null {
  try {
    if (claimId) {
      const rawMap = localStorage.getItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_EDITS);
      if (!rawMap) return null;
      const parsed = JSON.parse(rawMap) as Record<string, OpenClaimModalDraft>;
      return parsed && typeof parsed === 'object' ? parsed[claimId] ?? null : null;
    }
    const raw = localStorage.getItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_NEW);
    if (!raw) return null;
    return JSON.parse(raw) as OpenClaimModalDraft;
  } catch {
    return null;
  }
}

export function saveOpenClaimDraft(
  draft: OpenClaimModalDraft,
  claimId?: string | null
): boolean {
  const writeAttempt = (payload: OpenClaimModalDraft): boolean => {
    try {
      if (claimId) {
        const rawMap = localStorage.getItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_EDITS);
        const parsed = rawMap ? (JSON.parse(rawMap) as Record<string, OpenClaimModalDraft>) : {};
        const nextMap: Record<string, OpenClaimModalDraft> =
          parsed && typeof parsed === 'object' ? { ...parsed } : {};
        nextMap[claimId] = payload;
        const entries = Object.entries(nextMap).sort((a, b) =>
          (b[1]?.updatedAt ?? '').localeCompare(a[1]?.updatedAt ?? '')
        );
        const trimmed = Object.fromEntries(entries.slice(0, MAX_STORED_EDIT_DRAFTS));
        localStorage.setItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_EDITS, JSON.stringify(trimmed));
      } else {
        localStorage.setItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_NEW, JSON.stringify(payload));
      }
      return true;
    } catch {
      return false;
    }
  };

  if (writeAttempt(sanitizeOpenClaimDraftForStorage(draft, false))) {
    return true;
  }
  return writeAttempt(sanitizeOpenClaimDraftForStorage(draft, true));
}

export function clearOpenClaimDraft(claimId?: string | null): void {
  try {
    if (claimId) {
      const rawMap = localStorage.getItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_EDITS);
      if (!rawMap) return;
      const parsed = JSON.parse(rawMap) as Record<string, OpenClaimModalDraft>;
      if (parsed && typeof parsed === 'object' && claimId in parsed) {
        delete parsed[claimId];
        if (Object.keys(parsed).length === 0) {
          localStorage.removeItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_EDITS);
        } else {
          localStorage.setItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_EDITS, JSON.stringify(parsed));
        }
      }
    } else {
      localStorage.removeItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_NEW);
    }
  } catch {
    // Ignore storage errors
  }
}

export function hasMeaningfulFlowDraft(draft: FlowIntakeModalDraft): boolean {
  return Boolean(
    draft.whatsappAlias.trim() ||
      draft.whatsappPhone.trim() ||
      draft.customRelation.trim() ||
      draft.contactRelation !== 'Próprio segurado' ||
      draft.capturedMessages.length > 0 ||
      draft.pasteText.trim() ||
      draft.selectedClientId ||
      draft.insuredName.trim() ||
      draft.newClientDoc.trim() ||
      draft.newClientPhone.trim() ||
      draft.newClientEmail.trim() ||
      draft.insurer.trim() ||
      draft.policyType !== 'Auto' ||
      draft.policyNumber.trim() ||
      draft.vigenciaStart.trim() ||
      draft.vigenciaEnd.trim() ||
      draft.vehiclePlate.trim() ||
      draft.boletoStatus !== 'Não localizado' ||
      draft.occurrenceDate.trim() ||
      draft.occurrenceType.trim() ||
      draft.summary.trim() ||
      draft.autoInvolvement !== 'segurado' ||
      draft.thirdPartyName.trim() ||
      draft.thirdPartyPhone.trim() ||
      draft.thirdPartyVehicle.trim() ||
      draft.thirdPartyPlate.trim() ||
      draft.thirdPartyNotes.trim() ||
      draft.statusManuallyEdited ||
      Boolean(draft.customMessageOverride)
  );
}

export function loadFlowIntakeDraft(): FlowIntakeModalDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEYS.FLOW_INTAKE);
    if (!raw) return null;
    return JSON.parse(raw) as FlowIntakeModalDraft;
  } catch {
    return null;
  }
}

export function saveFlowIntakeDraft(draft: FlowIntakeModalDraft): void {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEYS.FLOW_INTAKE, JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearFlowIntakeDraft(): void {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEYS.FLOW_INTAKE);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllClaimDrafts(): void {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_NEW);
    localStorage.removeItem(DRAFT_STORAGE_KEYS.OPEN_CLAIM_EDITS);
    localStorage.removeItem(DRAFT_STORAGE_KEYS.FLOW_INTAKE);
  } catch {
    // Ignore storage errors
  }
}
