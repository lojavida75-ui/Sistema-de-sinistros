import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Car,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Link2,
  MessageSquareText,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { ALL_INSURER_NAMES } from '../data/insurers';
import {
  COVERAGES_BY_TYPE,
  OCCURRENCE_TYPES,
  PRELIMINARY_CLAIM_STATUSES,
  WHATSAPP_CONTACT_RELATIONS,
  type AutoInvolvement,
  type BoletoStatus,
  type ClaimRecord,
  type ClientRecord,
  type FlowQuestionsConfig,
  type InsurerRule,
  type LinkedWhatsAppContact,
  type PolicyType,
  type PolicyTypeDefinition,
  type PreliminaryClaimStatus,
  type ThirdPartyInfo,
  type WhatsAppIntakeDraft,
} from '../types/claims';
import {
  getClaimDisplayCoverage,
  hasNarrowedCoverageDisplay,
} from '../utils/coverageDisplay';
import {
  buildDriveFolderPath,
  formatDateBR,
  generateProtocol,
  getAllPolicyTypeNames,
  getDefaultCoveragesForPolicyType,
} from '../utils/storage';
import {
  buildWhatsAppWebSendUrl,
  downloadTextFile,
  evaluateFlowMissingQuestions,
  findDuplicateClaimCandidates,
  mapRelationToRole,
  matchClientByWhatsApp,
  normalizeSearchText,
  parseWhatsAppConversation,
  phonesMatch,
  suggestPreliminaryStatus,
} from '../utils/flowIntakeEngine';
import {
  buildClientRecordFromInput,
  findClientByCpfCnpj,
  findClientMatchesByQuery,
  findExactClientByName,
  isValidRegisterableClientName,
  pickBestClientPolicy,
  type MergeClientOptions,
} from '../utils/clientRegistry';
import type { OpenClaimPrefill } from './OpenClaimModal';
import {
  areChecklistLabelsEqual,
  DEFAULT_FALLBACK_CHECKLIST,
  LEGACY_FLOW_GENERIC_CHECKLIST,
  resolveChecklistForContext,
} from '../utils/checklistLearning';
import {
  clearFlowIntakeDraft,
  hasMeaningfulFlowDraft,
  loadFlowIntakeDraft,
  saveFlowIntakeDraft,
  type FlowIntakeModalDraft,
} from '../utils/claimDraftStorage';

function resolveFlowCoverageForParams(
  pType: PolicyType,
  occType: string,
  involvement: AutoInvolvement,
  policyTypesList?: PolicyTypeDefinition[]
): string {
  const normType = normalizeSearchText(occType);
  if (pType === 'Auto') {
    if (involvement === 'terceiro' || normType.includes('terceir')) {
      return 'Terceiros (RCF-V)';
    }
    if (normType.includes('vidro')) return 'Vidros / Faróis / Retrovisores';
    if (normType.includes('roubo') || normType.includes('furto')) return 'Roubo / Furto';
    if (normType.includes('guincho') || normType.includes('assist')) {
      return 'Assistência 24h / Guincho';
    }
    return COVERAGES_BY_TYPE.Auto[0];
  }
  if (pType === 'Residencial') {
    if (normType.includes('eletric')) return 'Danos Elétricos';
    if (normType.includes('granizo') || normType.includes('vendaval') || normType.includes('alag')) {
      return 'Vendaval, Furacão, Ciclone, Tornado e Granizo';
    }
    if (normType.includes('incendio')) return 'Incêndio, Explosão e Queda de Raio';
    if (normType.includes('vazamento') || normType.includes('tubul')) {
      return 'Rompimento de Tubulação';
    }
    if (normType.includes('roubo') || normType.includes('subtr')) return 'Subtração de Bens';
    return COVERAGES_BY_TYPE.Residencial[0];
  }
  if (pType === 'Empresarial') {
    if (normType.includes('eletric')) return 'Danos Elétricos';
    if (normType.includes('incendio')) return 'Incêndio / Conteúdo';
    return COVERAGES_BY_TYPE.Empresarial[0];
  }
  if (pType === 'Vida') {
    return COVERAGES_BY_TYPE.Vida[0];
  }
  const customCoverages = getDefaultCoveragesForPolicyType(pType, policyTypesList);
  return customCoverages[0] ?? 'Outra cobertura';
}

interface FlowIntakeModalProps {
  isOpen: boolean;
  draft: WhatsAppIntakeDraft | null;
  clients: ClientRecord[];
  claims: ClaimRecord[];
  rules: InsurerRule[];
  policyTypes?: PolicyTypeDefinition[];
  flowQuestionsConfig: FlowQuestionsConfig;
  onClose: () => void;
  onSavePreliminaryClaim: (
    claim: ClaimRecord,
    newClient?: ClientRecord,
    options?: { autoSave?: boolean; keepModalOpen?: boolean }
  ) => void;
  onUpsertClient?: (
    client: ClientRecord,
    options?: MergeClientOptions & { forceNew?: boolean }
  ) => ClientRecord;
  onDiscardAutoSavedClaim?: (claimId: string) => void;
  onLinkToExistingClaim: (
    claimId: string,
    payload: {
      whatsappPhone: string;
      whatsappAlias: string;
      relation: string;
      summaryToAppend: string;
      thirdPartyPatch?: ThirdPartyInfo;
      autoInvolvement?: AutoInvolvement;
    }
  ) => void;
  onOpenFullClaimScreen: (prefill: OpenClaimPrefill) => void;
  onOpenFlowQuestionsSettings: () => void;
  onNotify: (msg: string) => void;
}

export function FlowIntakeModal({
  isOpen,
  draft,
  clients,
  claims,
  rules,
  policyTypes,
  flowQuestionsConfig,
  onClose,
  onSavePreliminaryClaim,
  onUpsertClient,
  onDiscardAutoSavedClaim,
  onLinkToExistingClaim,
  onOpenFullClaimScreen,
  onOpenFlowQuestionsSettings,
  onNotify,
}: FlowIntakeModalProps) {
  const policyTypeOptions = useMemo(() => getAllPolicyTypeNames(policyTypes), [policyTypes]);
  const todayYMD = new Date().toISOString().slice(0, 10);
  const yesterdayYMD = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  // WhatsApp contact & raw messages
  const [whatsappAlias, setWhatsappAlias] = useState('');
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [contactRelation, setContactRelation] = useState('Próprio segurado');
  const [customRelation, setCustomRelation] = useState('');
  const [capturedMessages, setCapturedMessages] = useState<string[]>([]);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  // Insured identification & link
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [insuredName, setInsuredName] = useState('');
  const [insuredLinkStatus, setInsuredLinkStatus] = useState<'confirmado' | 'pendente'>('pendente');
  const [matchedVia, setMatchedVia] = useState<'phone' | 'claim_history' | 'name' | null>(null);
  const [showNewClientInline, setShowNewClientInline] = useState(false);
  const [newClientDoc, setNewClientDoc] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [insuredDropdownOpen, setInsuredDropdownOpen] = useState(false);
  const [insuredHighlightIdx, setInsuredHighlightIdx] = useState(0);
  const insuredDropdownNavigatedRef = useRef(false);
  const pickedInsuredFromDropdownRef = useRef(false);
  const [clientAutoStatusNote, setClientAutoStatusNote] = useState<string | null>(null);

  // Core 5 essential fields
  const [insurer, setInsurer] = useState('');
  const [policyType, setPolicyType] = useState<PolicyType>('Auto');
  const [policyNumber, setPolicyNumber] = useState('');
  const [vigenciaStart, setVigenciaStart] = useState('');
  const [vigenciaEnd, setVigenciaEnd] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [boletoStatus, setBoletoStatus] = useState<BoletoStatus>('Não localizado');
  const [occurrenceDate, setOccurrenceDate] = useState('');
  const [occurrenceType, setOccurrenceType] = useState('');
  const [summary, setSummary] = useState('');
  const [detectedFlags, setDetectedFlags] = useState({
    insurer: false,
    occurrenceDate: false,
    occurrenceType: false,
    vehiclePlate: false,
    summary: false,
  });

  // Auto — Segurado & Terceiro
  const [autoInvolvement, setAutoInvolvement] = useState<AutoInvolvement>('segurado');
  const [thirdPartyName, setThirdPartyName] = useState('');
  const [thirdPartyPhone, setThirdPartyPhone] = useState('');
  const [thirdPartyVehicle, setThirdPartyVehicle] = useState('');
  const [thirdPartyPlate, setThirdPartyPlate] = useState('');
  const [thirdPartyNotes, setThirdPartyNotes] = useState('');
  const [linkAutoSearch, setLinkAutoSearch] = useState('');
  const [showLinkAutoBox, setShowLinkAutoBox] = useState(false);

  // Preliminary Status & Duplicates
  const [preliminaryStatus, setPreliminaryStatus] =
    useState<PreliminaryClaimStatus>('Abertura inicial');
  const [statusManuallyEdited, setStatusManuallyEdited] = useState(false);
  const [dismissedDuplicateAlert, setDismissedDuplicateAlert] = useState(false);

  // WhatsApp Message Editor
  const [customMessageOverride, setCustomMessageOverride] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  // Auto-saved card state (prevents losing WhatsApp extension notices while avoiding duplicates)
  const [autoSavedClaim, setAutoSavedClaim] = useState<ClaimRecord | null>(null);
  const [pausedAutoSaveForDuplicate, setPausedAutoSaveForDuplicate] = useState(false);

  // Local form draft persistence (saves everything filled if modal is closed before saving)
  const [isFlowDraftHydrated, setIsFlowDraftHydrated] = useState(false);
  const [hasSavedFlowDraft, setHasSavedFlowDraft] = useState(false);
  const [flowDraftRestored, setFlowDraftRestored] = useState(false);
  const [flowDraftResetNonce, setFlowDraftResetNonce] = useState(0);
  const skipFlowDraftNextHydrateRef = useRef(false);

  // Latest props refs so hydration never resets user edits when claims update after auto-save
  const claimsRef = useRef(claims);
  claimsRef.current = claims;
  const clientsRef = useRef(clients);
  clientsRef.current = clients;
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const flowQuestionsConfigRef = useRef(flowQuestionsConfig);
  flowQuestionsConfigRef.current = flowQuestionsConfig;
  const onSaveRef = useRef(onSavePreliminaryClaim);
  onSaveRef.current = onSavePreliminaryClaim;
  const hydratedSessionKeyRef = useRef<string | null>(null);

  // Hydrate whenever modal opens with a new draft
  useEffect(() => {
    if (!isOpen) {
      hydratedSessionKeyRef.current = null;
      setIsFlowDraftHydrated(false);
      return;
    }

    const sessionKey = JSON.stringify({
      draftId: draft?.draftId ?? '',
      alias: draft?.alias ?? '',
      phone: draft?.phone ?? '',
      capturedAt: draft?.capturedAt ?? '',
      fromWhatsApp: Boolean(draft?.fromWhatsApp),
      summaryHint: draft?.summaryHint ?? '',
      resetNonce: flowDraftResetNonce,
    });
    if (hydratedSessionKeyRef.current === sessionKey) return;
    hydratedSessionKeyRef.current = sessionKey;

    const currentClients = clientsRef.current;
    const currentClaims = claimsRef.current;
    const currentRules = rulesRef.current;
    const currentQuestionsCfg = flowQuestionsConfigRef.current;

    const alias = (draft?.alias ?? '').trim();
    const phone = (draft?.phone ?? '').trim();
    const messages = Array.isArray(draft?.messages) ? draft.messages : [];
    const hasIncomingDraftPayload = Boolean(
      draft?.fromWhatsApp ||
        alias ||
        phone ||
        messages.length > 0 ||
        draft?.summaryHint ||
        draft?.insurerHint ||
        draft?.occurrenceDateHint ||
        draft?.occurrenceTypeHint
    );

    const skipSavedDraft = skipFlowDraftNextHydrateRef.current;
    skipFlowDraftNextHydrateRef.current = false;

    const savedLocalDraft =
      !skipSavedDraft && !hasIncomingDraftPayload ? loadFlowIntakeDraft() : null;

    if (savedLocalDraft) {
      setWhatsappAlias(savedLocalDraft.whatsappAlias ?? '');
      setWhatsappPhone(savedLocalDraft.whatsappPhone ?? '');
      setContactRelation(savedLocalDraft.contactRelation || 'Próprio segurado');
      setCustomRelation(savedLocalDraft.customRelation ?? '');
      setCapturedMessages(
        Array.isArray(savedLocalDraft.capturedMessages) ? savedLocalDraft.capturedMessages : []
      );
      setPasteBoxOpen(Boolean(savedLocalDraft.pasteBoxOpen));
      setPasteText(savedLocalDraft.pasteText ?? '');
      setSelectedClientId(savedLocalDraft.selectedClientId ?? '');
      setClientSearch('');
      setInsuredName(savedLocalDraft.insuredName ?? '');
      setInsuredLinkStatus(
        savedLocalDraft.insuredLinkStatus === 'confirmado' ? 'confirmado' : 'pendente'
      );
      setMatchedVia(savedLocalDraft.matchedVia ?? null);
      setShowNewClientInline(Boolean(savedLocalDraft.showNewClientInline));
      setNewClientDoc(savedLocalDraft.newClientDoc ?? '');
      setNewClientPhone(savedLocalDraft.newClientPhone ?? '');
      setNewClientEmail(savedLocalDraft.newClientEmail ?? '');
      setInsurer(savedLocalDraft.insurer ?? '');
      setPolicyType(savedLocalDraft.policyType || 'Auto');
      setPolicyNumber(savedLocalDraft.policyNumber ?? '');
      setVigenciaStart(savedLocalDraft.vigenciaStart ?? '');
      setVigenciaEnd(savedLocalDraft.vigenciaEnd ?? '');
      setVehiclePlate(savedLocalDraft.vehiclePlate ?? '');
      setBoletoStatus(savedLocalDraft.boletoStatus ?? 'Não localizado');
      setOccurrenceDate(savedLocalDraft.occurrenceDate ?? '');
      setOccurrenceType(savedLocalDraft.occurrenceType ?? '');
      setSummary(savedLocalDraft.summary ?? '');
      setDetectedFlags(
        savedLocalDraft.detectedFlags ?? {
          insurer: false,
          occurrenceDate: false,
          occurrenceType: false,
          vehiclePlate: false,
          summary: false,
        }
      );
      setAutoInvolvement(savedLocalDraft.autoInvolvement ?? 'segurado');
      setThirdPartyName(savedLocalDraft.thirdPartyName ?? '');
      setThirdPartyPhone(savedLocalDraft.thirdPartyPhone ?? '');
      setThirdPartyVehicle(savedLocalDraft.thirdPartyVehicle ?? '');
      setThirdPartyPlate(savedLocalDraft.thirdPartyPlate ?? '');
      setThirdPartyNotes(savedLocalDraft.thirdPartyNotes ?? '');
      setPreliminaryStatus(savedLocalDraft.preliminaryStatus ?? 'Abertura inicial');
      setStatusManuallyEdited(Boolean(savedLocalDraft.statusManuallyEdited));
      setCustomMessageOverride(savedLocalDraft.customMessageOverride ?? null);
      setDismissedDuplicateAlert(false);
      setCopiedMsg(false);
      setShowLinkAutoBox(false);
      setLinkAutoSearch('');
      setAutoSavedClaim(null);
      setPausedAutoSaveForDuplicate(false);
      setHasSavedFlowDraft(true);
      setFlowDraftRestored(true);
      setIsFlowDraftHydrated(true);
      return;
    }

    setHasSavedFlowDraft(false);
    setFlowDraftRestored(false);

    setWhatsappAlias(alias);
    setWhatsappPhone(phone);
    setCapturedMessages(messages);
    setPasteText(messages.join('\n'));
    setPasteBoxOpen(messages.length === 0 && !draft?.fromWhatsApp);
    setClientSearch('');
    setShowNewClientInline(false);
    setNewClientDoc('');
    setNewClientPhone(phone);
    setNewClientEmail('');
    setDismissedDuplicateAlert(false);
    setStatusManuallyEdited(false);
    setCustomMessageOverride(null);
    setCopiedMsg(false);
    setShowLinkAutoBox(false);
    setLinkAutoSearch('');
    setThirdPartyName('');
    setThirdPartyPhone('');
    setThirdPartyVehicle('');
    setThirdPartyPlate('');
    setThirdPartyNotes('');
    setAutoSavedClaim(null);
    setPausedAutoSaveForDuplicate(false);

    // 1. Run local instant parser on messages + hints
    const parsed = parseWhatsAppConversation(messages, draft?.summaryHint);

    // 2. Auto-match insured client by phone or history
    const clientMatch = matchClientByWhatsApp(phone, alias, currentClients, currentClaims);
    const matchedClient = clientMatch.client;
    setMatchedVia(clientMatch.matchedVia);

    const resolvedRelation = parsed.contactRelationHint || 'Próprio segurado';
    let resolvedInsurer = draft?.insurerHint || parsed.insurer;
    let resolvedPolicyType: PolicyType = parsed.suggestedPolicyType;
    let resolvedPolicyNumber = '';
    let resolvedVigStart = '';
    let resolvedVigEnd = '';
    let resolvedPlate = parsed.vehiclePlate;
    let resolvedBoleto: BoletoStatus = 'Não localizado';
    let resolvedInsuredName = resolvedRelation === 'Próprio segurado' ? alias : '';
    let resolvedLinkStatus: 'confirmado' | 'pendente' = 'pendente';

    if (matchedClient) {
      setSelectedClientId(matchedClient.id);
      resolvedInsuredName = matchedClient.name;
      resolvedLinkStatus = 'confirmado';
      resolvedBoleto = matchedClient.boletoStatus;
      setNewClientDoc(matchedClient.documentId ?? '');
      setNewClientPhone(matchedClient.phone || phone);
      setNewClientEmail(matchedClient.email ?? '');
      setClientAutoStatusNote(`Localizado automaticamente (${matchedClient.name}).`);
      const bestPolicy = pickBestClientPolicy(matchedClient, {
        insurer: parsed.insurer,
        policyType: parsed.suggestedPolicyType,
      });

      if (bestPolicy) {
        resolvedInsurer = draft?.insurerHint || parsed.insurer || bestPolicy.insurer;
        resolvedPolicyType = bestPolicy.type;
        resolvedPolicyNumber = bestPolicy.policyNumber;
        resolvedVigStart = bestPolicy.vigenciaStart;
        resolvedVigEnd = bestPolicy.vigenciaEnd;
        resolvedPlate = parsed.vehiclePlate || bestPolicy.plate || '';
      }
    } else {
      setSelectedClientId('');
      setClientAutoStatusNote(null);
    }

    setInsuredDropdownOpen(false);
    setInsuredName(resolvedInsuredName);
    setInsuredLinkStatus(resolvedLinkStatus);
    setBoletoStatus(resolvedBoleto);
    setInsurer(resolvedInsurer);
    setPolicyType(resolvedPolicyType);
    setPolicyNumber(resolvedPolicyNumber);
    setVigenciaStart(resolvedVigStart);
    setVigenciaEnd(resolvedVigEnd);
    setVehiclePlate(resolvedPlate);

    let resolvedAutoInvolvement: AutoInvolvement = parsed.autoInvolvement;
    let resolvedThirdParty: ThirdPartyInfo | undefined;
    if (resolvedRelation === 'Terceiro (Auto)') {
      resolvedAutoInvolvement = 'terceiro';
      setAutoInvolvement('terceiro');
      setThirdPartyName(alias);
      setThirdPartyPhone(phone);
      if (parsed.vehiclePlate) setThirdPartyPlate(parsed.vehiclePlate);
      resolvedThirdParty = {
        name: alias || undefined,
        phone: phone || undefined,
        vehiclePlate: parsed.vehiclePlate ? parsed.vehiclePlate.toUpperCase() : undefined,
      };
    } else {
      setAutoInvolvement(parsed.autoInvolvement);
    }

    const resolvedOccDate = draft?.occurrenceDateHint || parsed.occurrenceDate;
    const resolvedOccType = draft?.occurrenceTypeHint || parsed.occurrenceType;
    const resolvedSummary = draft?.summaryHint || parsed.summary;

    setContactRelation(resolvedRelation);
    setCustomRelation('');
    setOccurrenceDate(resolvedOccDate);
    setOccurrenceType(resolvedOccType);
    setSummary(resolvedSummary);
    setDetectedFlags({
      insurer: Boolean(draft?.insurerHint || parsed.detectedFields.insurer),
      occurrenceDate: Boolean(draft?.occurrenceDateHint || parsed.detectedFields.occurrenceDate),
      occurrenceType: Boolean(draft?.occurrenceTypeHint || parsed.detectedFields.occurrenceType),
      vehiclePlate: parsed.detectedFields.vehiclePlate,
      summary: Boolean(draft?.summaryHint || parsed.detectedFields.summary),
    });

    // 3. Auto-save card immediately when coming from WhatsApp extension — UNLESS an existing card is found!
    const hasExtensionPayload = Boolean(
      draft?.fromWhatsApp && (phone || alias || messages.length > 0 || resolvedSummary)
    );
    if (hasExtensionPayload) {
      const existingCandidates = findDuplicateClaimCandidates(
        {
          clientId: matchedClient?.id,
          insuredName: resolvedInsuredName,
          whatsappPhone: phone,
          whatsappAlias: alias,
          insurer: resolvedInsurer,
          occurrenceDate: resolvedOccDate,
          occurrenceType: resolvedOccType,
          summary: resolvedSummary,
          vehiclePlate: resolvedPlate,
        },
        currentClaims
      );

      if (existingCandidates.length > 0) {
        // Card already exists! Do NOT auto-save silently — ask the operator first.
        setPausedAutoSaveForDuplicate(true);
      } else {
        const nowIso = new Date().toISOString();
        const evalInput = {
          insurer: resolvedInsurer,
          insuredName: resolvedInsuredName,
          insuredLinkStatus: resolvedLinkStatus,
          contactRelation: resolvedRelation,
          occurrenceDate: resolvedOccDate,
          occurrenceType: resolvedOccType,
          summary: resolvedSummary,
          policyType: resolvedPolicyType,
          autoInvolvement: resolvedAutoInvolvement,
          thirdPartyName: resolvedThirdParty?.name,
          thirdPartyPhone: resolvedThirdParty?.phone,
          thirdPartyPlate: resolvedThirdParty?.vehiclePlate,
        };
        const autoStatus = suggestPreliminaryStatus(evalInput);
        const evalRes = evaluateFlowMissingQuestions(evalInput, currentQuestionsCfg);
        const finalInsurer = resolvedInsurer.trim() || 'A definir';
        const finalDate = resolvedOccDate.trim() || todayYMD;
        const finalClientName =
          matchedClient?.name ||
          resolvedInsuredName.trim() ||
          (alias ? `${alias} (Vínculo pendente)` : 'Segurado a confirmar');
        const defaultCoverage = resolveFlowCoverageForParams(
          resolvedPolicyType,
          resolvedOccType,
          resolvedAutoInvolvement,
          policyTypes
        );
        const resolvedAutoChecklist = resolveChecklistForContext({
          rules: currentRules,
          previousClaims: currentClaims,
          insurer: finalInsurer,
          policyType: resolvedPolicyType,
          coverage: defaultCoverage,
          specificCoverage: resolvedOccType.trim() || defaultCoverage,
        });
        const matchedRule = resolvedAutoChecklist.matchedRule;

        const autoClaim: ClaimRecord = {
          id: `clm-${Date.now()}`,
          protocol: generateProtocol(),
          clientId: matchedClient?.id || `cli-prelim-${Date.now()}`,
          clientName: finalClientName,
          clientDocumentId: matchedClient?.documentId || undefined,
          clientPhone: matchedClient?.phone || phone || 'Não informado',
          clientEmail: matchedClient?.email || undefined,
          whatsappAlias: alias || undefined,
          whatsappPhone: phone || undefined,
          whatsappContactRelation: resolvedRelation,
          linkedWhatsappContacts:
            phone || alias
              ? [
                  {
                    id: `wa-${Date.now()}-1`,
                    phone,
                    alias: alias || finalClientName,
                    relation: resolvedRelation,
                    role: mapRelationToRole(resolvedRelation),
                    linkedAt: nowIso,
                  },
                ]
              : [],
          preliminaryStatus: autoStatus,
          isPreliminary: true,
          insuredLinkStatus: resolvedLinkStatus,
          occurrenceType: resolvedOccType.trim() || 'Outro',
          autoInvolvement: resolvedPolicyType === 'Auto' ? resolvedAutoInvolvement : undefined,
          thirdPartyInfo: resolvedThirdParty,
          clientAddress: matchedClient?.address,
          bankAccount: matchedClient?.bankAccount,
          boletoStatus: resolvedBoleto,
          policyId: matchedClient?.policies[0]?.id || `pol-prelim-${Date.now()}`,
          policyNumber: resolvedPolicyNumber.trim() || 'A complementar',
          insurer: finalInsurer,
          policyType: resolvedPolicyType,
          policyVigenciaStart: resolvedVigStart,
          policyVigenciaEnd: resolvedVigEnd,
          vehiclePlate: resolvedPlate.trim().toUpperCase() || undefined,
          coverage: defaultCoverage,
          occurrenceDate: finalDate,
          occurrenceCause: resolvedOccType.trim() || undefined,
          occurrenceDescription: resolvedSummary.trim() || undefined,
          stage: 'Cliente fez pedido',
          slaDays: matchedRule?.slaDays ?? 5,
          emailSentAt: null,
          formName: matchedRule?.formName ?? `Aviso de Sinistro — ${finalInsurer}`,
          driveFolderPath: buildDriveFolderPath(
            finalClientName,
            finalDate,
            resolvedPolicyType,
            resolvedOccType.trim() || defaultCoverage
          ),
          checklist: resolvedAutoChecklist.items.map((label, idx) => ({
            id: `chk-${Date.now()}-${idx}`,
            label,
            received: false,
          })),
          history: [
            {
              id: `hist-${Date.now()}`,
              timestamp: nowIso,
              action: `Card salvo automaticamente ao abrir via WhatsApp Web (${autoStatus})`,
              detail: [
                resolvedOccType ? `Tipo: ${resolvedOccType}` : '',
                finalInsurer !== 'A definir' ? `Seguradora: ${finalInsurer}` : '',
                resolvedSummary ? `Resumo: ${resolvedSummary}` : '',
              ]
                .filter(Boolean)
                .join(' · '),
              actor: 'Flow · Auto-salvamento WhatsApp',
            },
          ],
          createdAt: nowIso,
          notes:
            evalRes.missingItems.length > 0
              ? `Pendências iniciais: ${evalRes.missingItems.map((m) => m.label).join(', ')}.`
              : undefined,
        };

        setAutoSavedClaim(autoClaim);
        onSaveRef.current(autoClaim, undefined, { autoSave: true, keepModalOpen: true });
      }
    }
    setIsFlowDraftHydrated(true);
  }, [isOpen, draft, todayYMD, flowDraftResetNonce]);

  const effectiveRelation =
    contactRelation === 'Outro' ? customRelation.trim() || 'Outro' : contactRelation;

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId]
  );

  const filteredClients = useMemo(() => {
    const query = clientSearch.trim() || insuredName;
    return findClientMatchesByQuery(query, clients, 10);
  }, [clients, clientSearch, insuredName]);

  const activeAutoClaims = useMemo(() => {
    const q = normalizeSearchText(linkAutoSearch);
    return claims
      .filter(
        (c) =>
          c.id !== autoSavedClaim?.id &&
          c.policyType === 'Auto' &&
          c.stage !== 'Pagamento efetivado ou encerrado'
      )
      .filter((c) => {
        if (!q) return true;
        return (
          normalizeSearchText(c.clientName).includes(q) ||
          normalizeSearchText(c.protocol).includes(q) ||
          normalizeSearchText(c.vehiclePlate).includes(q) ||
          normalizeSearchText(c.insurer).includes(q)
        );
      })
      .slice(0, 8);
  }, [claims, linkAutoSearch, autoSavedClaim?.id]);

  const draftEvalInput = useMemo(
    () => ({
      insurer,
      insuredName: selectedClient?.name || insuredName,
      insuredLinkStatus,
      contactRelation: effectiveRelation,
      occurrenceDate,
      occurrenceType,
      summary,
      policyType,
      autoInvolvement,
      thirdPartyName,
      thirdPartyPhone,
      thirdPartyPlate,
    }),
    [
      insurer,
      selectedClient,
      insuredName,
      insuredLinkStatus,
      effectiveRelation,
      occurrenceDate,
      occurrenceType,
      summary,
      policyType,
      autoInvolvement,
      thirdPartyName,
      thirdPartyPhone,
      thirdPartyPlate,
    ]
  );

  // Auto-update suggested preliminary status unless manually changed
  useEffect(() => {
    if (!statusManuallyEdited) {
      setPreliminaryStatus(suggestPreliminaryStatus(draftEvalInput));
    }
  }, [draftEvalInput, statusManuallyEdited]);

  // Continuous auto-save of manual Flow form fields so closing never loses work
  useEffect(() => {
    if (!isOpen || !isFlowDraftHydrated || autoSavedClaim) return;

    const snapshot: FlowIntakeModalDraft = {
      updatedAt: new Date().toISOString(),
      whatsappAlias,
      whatsappPhone,
      contactRelation,
      customRelation,
      capturedMessages,
      pasteBoxOpen,
      pasteText,
      selectedClientId,
      insuredName,
      insuredLinkStatus,
      matchedVia,
      showNewClientInline,
      newClientDoc,
      newClientPhone,
      newClientEmail,
      insurer,
      policyType,
      policyNumber,
      vigenciaStart,
      vigenciaEnd,
      vehiclePlate,
      boletoStatus,
      occurrenceDate,
      occurrenceType,
      summary,
      detectedFlags,
      autoInvolvement,
      thirdPartyName,
      thirdPartyPhone,
      thirdPartyVehicle,
      thirdPartyPlate,
      thirdPartyNotes,
      preliminaryStatus,
      statusManuallyEdited,
      customMessageOverride,
    };

    if (hasMeaningfulFlowDraft(snapshot)) {
      saveFlowIntakeDraft(snapshot);
      setHasSavedFlowDraft(true);
    } else {
      clearFlowIntakeDraft();
      setHasSavedFlowDraft(false);
    }
  }, [
    isOpen,
    isFlowDraftHydrated,
    autoSavedClaim,
    whatsappAlias,
    whatsappPhone,
    contactRelation,
    customRelation,
    capturedMessages,
    pasteBoxOpen,
    pasteText,
    selectedClientId,
    insuredName,
    insuredLinkStatus,
    matchedVia,
    showNewClientInline,
    newClientDoc,
    newClientPhone,
    newClientEmail,
    insurer,
    policyType,
    policyNumber,
    vigenciaStart,
    vigenciaEnd,
    vehiclePlate,
    boletoStatus,
    occurrenceDate,
    occurrenceType,
    summary,
    detectedFlags,
    autoInvolvement,
    thirdPartyName,
    thirdPartyPhone,
    thirdPartyVehicle,
    thirdPartyPlate,
    thirdPartyNotes,
    preliminaryStatus,
    statusManuallyEdited,
    customMessageOverride,
  ]);

  const handleClearFlowSavedDraft = () => {
    clearFlowIntakeDraft();
    skipFlowDraftNextHydrateRef.current = true;
    hydratedSessionKeyRef.current = null;
    setIsFlowDraftHydrated(false);
    setHasSavedFlowDraft(false);
    setFlowDraftRestored(false);
    setFlowDraftResetNonce((n) => n + 1);
    onNotify('Rascunho do Flow limpo.');
  };

  // Real-time duplicate detection (excluding our own auto-saved card!)
  const duplicateCandidates = useMemo(() => {
    if (!isOpen) return [];
    const otherClaims = autoSavedClaim
      ? claims.filter((c) => c.id !== autoSavedClaim.id)
      : claims;
    return findDuplicateClaimCandidates(
      {
        clientId: selectedClientId || undefined,
        insuredName: selectedClient?.name || insuredName,
        whatsappPhone,
        whatsappAlias,
        insurer,
        occurrenceDate,
        occurrenceType,
        summary,
        vehiclePlate: vehiclePlate || thirdPartyPlate,
      },
      otherClaims
    );
  }, [
    isOpen,
    autoSavedClaim,
    selectedClientId,
    selectedClient,
    insuredName,
    whatsappPhone,
    whatsappAlias,
    insurer,
    occurrenceDate,
    occurrenceType,
    summary,
    vehiclePlate,
    thirdPartyPlate,
    claims,
  ]);

  // Real-time missing-questions evaluation
  const flowEval = useMemo(
    () => evaluateFlowMissingQuestions(draftEvalInput, flowQuestionsConfig),
    [draftEvalInput, flowQuestionsConfig]
  );

  const displayedWhatsappMessage = customMessageOverride ?? flowEval.whatsappMessage;

  if (!isOpen) return null;

  const handleSelectClient = (client: ClientRecord, notifyLabel = false) => {
    setSelectedClientId(client.id);
    setInsuredName(client.name);
    setInsuredLinkStatus('confirmado');
    setMatchedVia('name');
    setBoletoStatus(client.boletoStatus);
    setNewClientDoc(client.documentId ?? '');
    setNewClientPhone(client.phone || whatsappPhone);
    setNewClientEmail(client.email ?? '');
    setShowNewClientInline(false);
    setClientSearch('');
    setInsuredDropdownOpen(false);
    insuredDropdownNavigatedRef.current = false;
    setClientAutoStatusNote(`Cliente localizado e preenchido automaticamente.`);

    const matchingPolicy = pickBestClientPolicy(client, {
      policyNumber,
      insurer,
      policyType,
    });

    if (matchingPolicy) {
      if (!insurer) setInsurer(matchingPolicy.insurer);
      setPolicyType(matchingPolicy.type);
      setPolicyNumber(matchingPolicy.policyNumber);
      setVigenciaStart(matchingPolicy.vigenciaStart);
      setVigenciaEnd(matchingPolicy.vigenciaEnd);
      if (!vehiclePlate && matchingPolicy.plate) setVehiclePlate(matchingPolicy.plate);
    }

    if (notifyLabel) {
      onNotify(`Cliente "${client.name}" localizado e preenchido.`);
    }
  };

  const resolveOrRegisterInsuredByName = (
    rawName: string,
    options?: { quiet?: boolean }
  ): ClientRecord | null => {
    const trimmed = rawName.trim();
    if (!trimmed) return null;

    if (
      selectedClient &&
      normalizeSearchText(selectedClient.name) === normalizeSearchText(trimmed)
    ) {
      return selectedClient;
    }

    const existing =
      findExactClientByName(trimmed, clientsRef.current) ??
      findClientByCpfCnpj(trimmed, clientsRef.current);
    if (existing) {
      handleSelectClient(existing, !options?.quiet);
      return existing;
    }

    if (!isValidRegisterableClientName(trimmed) || !onUpsertClient) return null;

    const created = onUpsertClient(
      buildClientRecordFromInput({
        name: trimmed,
        documentId: newClientDoc,
        phone: newClientPhone || whatsappPhone,
        email: newClientEmail,
        boletoStatus,
        policy: insurer.trim()
          ? {
              insurer: insurer.trim(),
              policyNumber,
              type: policyType,
              vigenciaStart,
              vigenciaEnd,
              plate: vehiclePlate,
            }
          : undefined,
      })
    );
    setSelectedClientId(created.id);
    setInsuredName(created.name);
    setInsuredLinkStatus('confirmado');
    setMatchedVia('name');
    setInsuredDropdownOpen(false);
    setClientAutoStatusNote(`Cliente "${created.name}" cadastrado automaticamente.`);
    if (!options?.quiet) {
      onNotify(`Cliente "${created.name}" cadastrado automaticamente.`);
    }
    return created;
  };

  const syncLinkedClientProgressively = (
    overrideClient?: ClientRecord | null
  ): ClientRecord | undefined => {
    const baseClient = overrideClient ?? selectedClient;
    const resolvedName = (baseClient?.name || insuredName).trim();
    if (!onUpsertClient || !isValidRegisterableClientName(resolvedName)) {
      return baseClient ?? undefined;
    }
    return onUpsertClient(
      buildClientRecordFromInput({
        id: baseClient?.id,
        name: resolvedName,
        documentId: newClientDoc || baseClient?.documentId,
        phone: newClientPhone || whatsappPhone || baseClient?.phone,
        email: newClientEmail || baseClient?.email,
        boletoStatus,
        address: baseClient?.address,
        bankAccount: baseClient?.bankAccount,
        policy: insurer.trim()
          ? {
              insurer: insurer.trim(),
              policyNumber,
              type: policyType,
              vigenciaStart,
              vigenciaEnd,
              plate: vehiclePlate,
            }
          : undefined,
      }),
      {
        replaceDocumentOnConflict: Boolean(
          baseClient && newClientDoc.trim() && newClientDoc.trim() !== baseClient.documentId
        ),
        replaceContactOnConflict: Boolean(
          baseClient &&
            ((newClientPhone.trim() && newClientPhone.trim() !== baseClient.phone) ||
              (newClientEmail.trim() && newClientEmail.trim() !== baseClient.email))
        ),
      }
    );
  };

  const handleApplyPastedText = () => {
    const lines = pasteText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const parsed = parseWhatsAppConversation(lines);
    setCapturedMessages(lines);
    if (parsed.insurer) {
      setInsurer(parsed.insurer);
      setDetectedFlags((f) => ({ ...f, insurer: true }));
    }
    if (parsed.occurrenceDate) {
      setOccurrenceDate(parsed.occurrenceDate);
      setDetectedFlags((f) => ({ ...f, occurrenceDate: true }));
    }
    if (parsed.occurrenceType) {
      setOccurrenceType(parsed.occurrenceType);
      setPolicyType(parsed.suggestedPolicyType);
      setDetectedFlags((f) => ({ ...f, occurrenceType: true }));
    }
    if (parsed.vehiclePlate) {
      setVehiclePlate(parsed.vehiclePlate);
      setDetectedFlags((f) => ({ ...f, vehiclePlate: true }));
    }
    if (parsed.summary) {
      setSummary(parsed.summary);
      setDetectedFlags((f) => ({ ...f, summary: true }));
    }
    if (parsed.contactRelationHint) {
      setContactRelation(parsed.contactRelationHint);
    }
    if (parsed.detectedFields.thirdPartyMentioned && parsed.suggestedPolicyType === 'Auto') {
      setAutoInvolvement(parsed.autoInvolvement);
    }
    setCustomMessageOverride(null);
    onNotify('Mensagens analisadas localmente e campos atualizados.');
  };

  const resolveCoverageFromOccurrence = (): string =>
    resolveFlowCoverageForParams(policyType, occurrenceType, autoInvolvement, policyTypes);

  const buildLinkedContacts = (): LinkedWhatsAppContact[] => {
    const list: LinkedWhatsAppContact[] = [];
    const nowIso = new Date().toISOString();
    if (whatsappPhone.trim() || whatsappAlias.trim()) {
      list.push({
        id: `wa-${Date.now()}-1`,
        phone: whatsappPhone.trim(),
        alias: whatsappAlias.trim() || insuredName.trim() || 'Contato WhatsApp',
        relation: effectiveRelation,
        role: mapRelationToRole(effectiveRelation),
        linkedAt: nowIso,
      });
    }
    if (
      policyType === 'Auto' &&
      thirdPartyPhone.trim() &&
      !phonesMatch(thirdPartyPhone, whatsappPhone)
    ) {
      list.push({
        id: `wa-${Date.now()}-2`,
        phone: thirdPartyPhone.trim(),
        alias: thirdPartyName.trim() || 'Terceiro (Auto)',
        relation: 'Terceiro (Auto)',
        role: 'terceiro',
        linkedAt: nowIso,
      });
    }
    return list;
  };

  const buildThirdPartyPayload = (): ThirdPartyInfo | undefined => {
    if (policyType !== 'Auto' || autoInvolvement === 'segurado') return undefined;
    const hasAny = Boolean(
      thirdPartyName.trim() ||
        thirdPartyPhone.trim() ||
        thirdPartyVehicle.trim() ||
        thirdPartyPlate.trim() ||
        thirdPartyNotes.trim()
    );
    if (!hasAny) return {};
    return {
      name: thirdPartyName.trim() || undefined,
      phone: thirdPartyPhone.trim() || undefined,
      vehicleModel: thirdPartyVehicle.trim() || undefined,
      vehiclePlate: thirdPartyPlate.trim().toUpperCase() || undefined,
      notes: thirdPartyNotes.trim() || undefined,
    };
  };

  const buildCurrentPreliminaryClaim = (
    reasonLabel?: string
  ): { claim: ClaimRecord; createdClient?: ClientRecord } => {
    const nowIso = new Date().toISOString();
    const resolvedClientName =
      selectedClient?.name ||
      insuredName.trim() ||
      (whatsappAlias.trim() ? `${whatsappAlias.trim()} (Vínculo pendente)` : 'Segurado a confirmar');
    const resolvedInsurer = insurer.trim() || 'A definir';
    const resolvedDate = occurrenceDate.trim() || todayYMD;
    const resolvedCoverage = resolveCoverageFromOccurrence();
    const resolvedChecklist = resolveChecklistForContext({
      rules,
      previousClaims: claims,
      insurer: resolvedInsurer,
      policyType,
      coverage: resolvedCoverage,
      specificCoverage: occurrenceType.trim() || resolvedCoverage,
    });
    const matchedRule = resolvedChecklist.matchedRule;

    let canonicalClient: ClientRecord | undefined = selectedClient ?? undefined;
    if (!canonicalClient && isValidRegisterableClientName(insuredName)) {
      canonicalClient =
        resolveOrRegisterInsuredByName(insuredName, { quiet: true }) ?? undefined;
    }
    if (canonicalClient) {
      canonicalClient = syncLinkedClientProgressively(canonicalClient) ?? canonicalClient;
    }

    const createdClient: ClientRecord | undefined = canonicalClient;
    const finalClientId =
      canonicalClient?.id || autoSavedClaim?.clientId || `cli-prelim-${Date.now()}`;

    const existingAutoLabels = (autoSavedClaim?.checklist ?? []).map((item) => item.label);
    const autoHasCheckedItems = (autoSavedClaim?.checklist ?? []).some((item) => item.received);
    const autoIsUntouchedGeneric =
      !autoHasCheckedItems &&
      (existingAutoLabels.length === 0 ||
        areChecklistLabelsEqual(existingAutoLabels, DEFAULT_FALLBACK_CHECKLIST) ||
        areChecklistLabelsEqual(existingAutoLabels, LEGACY_FLOW_GENERIC_CHECKLIST));

    const checklistItems =
      autoSavedClaim?.checklist && !autoIsUntouchedGeneric
        ? autoSavedClaim.checklist
        : resolvedChecklist.items.map((label, idx) => ({
            id: `chk-${Date.now()}-${idx}`,
            label,
            received: false,
          }));

    const detailLine = [
      occurrenceType ? `Tipo: ${occurrenceType}` : '',
      resolvedInsurer !== 'A definir' ? `Seguradora: ${resolvedInsurer}` : '',
      summary.trim() ? `Resumo: ${summary.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const newHistoryEntry = {
      id: `hist-${Date.now()}`,
      timestamp: nowIso,
      action:
        reasonLabel ||
        (autoSavedClaim
          ? `Comunicado preliminar atualizado no Flow (${preliminaryStatus})`
          : `Comunicado preliminar registrado no Flow (${preliminaryStatus})`),
      detail: detailLine,
      actor: draft?.fromWhatsApp ? 'Flow · WhatsApp Web' : 'Flow · Comunicado Rápido',
    };

    const claim: ClaimRecord = {
      ...(autoSavedClaim ?? {}),
      id: autoSavedClaim?.id ?? `clm-${Date.now()}`,
      protocol: autoSavedClaim?.protocol ?? generateProtocol(),
      clientId: finalClientId,
      clientName: canonicalClient?.name || resolvedClientName,
      clientDocumentId: canonicalClient?.documentId || newClientDoc.trim() || undefined,
      clientPhone:
        canonicalClient?.phone || newClientPhone.trim() || whatsappPhone.trim() || 'Não informado',
      clientEmail: canonicalClient?.email || newClientEmail.trim() || undefined,
      whatsappAlias: whatsappAlias.trim() || undefined,
      whatsappPhone: whatsappPhone.trim() || undefined,
      whatsappContactRelation: effectiveRelation,
      linkedWhatsappContacts: buildLinkedContacts(),
      preliminaryStatus,
      isPreliminary: true,
      insuredLinkStatus:
        canonicalClient || insuredLinkStatus === 'confirmado' ? 'confirmado' : 'pendente',
      occurrenceType: occurrenceType.trim() || 'Outro',
      autoInvolvement: policyType === 'Auto' ? autoInvolvement : undefined,
      thirdPartyInfo: buildThirdPartyPayload(),
      clientAddress: canonicalClient?.address,
      bankAccount: canonicalClient?.bankAccount,
      boletoStatus,
      policyId:
        canonicalClient?.policies[0]?.id ||
        autoSavedClaim?.policyId ||
        `pol-prelim-${Date.now()}`,
      policyNumber: policyNumber.trim() || 'A complementar',
      insurer: resolvedInsurer,
      policyType,
      policyVigenciaStart: vigenciaStart || '',
      policyVigenciaEnd: vigenciaEnd || '',
      vehiclePlate: vehiclePlate.trim().toUpperCase() || undefined,
      coverage: resolvedCoverage,
      occurrenceDate: resolvedDate,
      occurrenceCause: occurrenceType.trim() || undefined,
      occurrenceDescription: summary.trim() || undefined,
      stage: autoSavedClaim?.stage ?? 'Cliente fez pedido',
      slaDays: matchedRule?.slaDays ?? autoSavedClaim?.slaDays ?? 5,
      emailSentAt: autoSavedClaim?.emailSentAt ?? null,
      formName: matchedRule?.formName ?? `Aviso de Sinistro — ${resolvedInsurer}`,
      driveFolderPath: buildDriveFolderPath(
        resolvedClientName,
        resolvedDate,
        policyType,
        occurrenceType.trim() || resolvedCoverage
      ),
      checklist: checklistItems,
      history: autoSavedClaim ? [...autoSavedClaim.history, newHistoryEntry] : [newHistoryEntry],
      createdAt: autoSavedClaim?.createdAt ?? nowIso,
      notes:
        flowEval.missingItems.length > 0
          ? `Pendências iniciais: ${flowEval.missingItems.map((m) => m.label).join(', ')}.`
          : undefined,
    };

    return { claim, createdClient };
  };

  const handleSavePreliminary = () => {
    const { claim, createdClient } = buildCurrentPreliminaryClaim();
    clearFlowIntakeDraft();
    onSavePreliminaryClaim(claim, createdClient);
    onClose();
  };

  const handleConfirmOpenNewDespiteDuplicate = () => {
    setDismissedDuplicateAlert(true);
    setPausedAutoSaveForDuplicate(false);
    if (!autoSavedClaim) {
      const { claim, createdClient } = buildCurrentPreliminaryClaim(
        `Novo card aberto e salvo automaticamente após confirmação (${preliminaryStatus})`
      );
      setAutoSavedClaim(claim);
      clearFlowIntakeDraft();
      onSavePreliminaryClaim(claim, createdClient, { autoSave: true, keepModalOpen: true });
    }
  };

  const handleDiscardAutoSaved = () => {
    if (autoSavedClaim && onDiscardAutoSavedClaim) {
      onDiscardAutoSavedClaim(autoSavedClaim.id);
    }
    setAutoSavedClaim(null);
    clearFlowIntakeDraft();
    onClose();
  };

  const handleCloseKeepingAutoSave = () => {
    if (autoSavedClaim) {
      const { claim } = buildCurrentPreliminaryClaim(
        `Rascunho automático sincronizado ao fechar Flow (${preliminaryStatus})`
      );
      onSavePreliminaryClaim(claim, undefined, { keepModalOpen: true });
    }
    onClose();
  };

  const handleGoToFullScreen = () => {
    let syncedClaim: ClaimRecord | undefined;
    let resolvedClient = selectedClient;
    if (!resolvedClient && isValidRegisterableClientName(insuredName)) {
      resolvedClient = resolveOrRegisterInsuredByName(insuredName, { quiet: true });
    }
    if (resolvedClient) {
      resolvedClient = syncLinkedClientProgressively(resolvedClient) ?? resolvedClient;
    }
    clearFlowIntakeDraft();
    if (autoSavedClaim) {
      const { claim, createdClient } = buildCurrentPreliminaryClaim(
        `Transferido do Flow para Tela Completa (${preliminaryStatus})`
      );
      onSavePreliminaryClaim(claim, createdClient, { keepModalOpen: true });
      syncedClaim = claim;
    }
    const prefill: OpenClaimPrefill = {
      existingClaimToEdit: syncedClaim,
      clientId: resolvedClient?.id || undefined,
      name: resolvedClient?.name || insuredName.trim() || '',
      documentId: newClientDoc.trim() || resolvedClient?.documentId || undefined,
      phone: newClientPhone.trim() || resolvedClient?.phone || '',
      email: newClientEmail.trim() || resolvedClient?.email || undefined,
      boletoStatus,
      occurrenceDate: occurrenceDate || todayYMD,
      occurrenceDescription: summary.trim() || undefined,
      occurrenceType: occurrenceType.trim() || undefined,
      insurer: insurer.trim() || undefined,
      policyNumber: policyNumber.trim() || undefined,
      policyType,
      vigenciaStart: vigenciaStart || undefined,
      vigenciaEnd: vigenciaEnd || undefined,
      vehiclePlate: vehiclePlate.trim().toUpperCase() || undefined,
      whatsappAlias: whatsappAlias.trim() || undefined,
      whatsappPhone: whatsappPhone.trim() || undefined,
      whatsappContactRelation: effectiveRelation,
      fromWhatsApp: Boolean(draft?.fromWhatsApp || whatsappPhone || whatsappAlias),
      preliminaryStatus,
      insuredLinkStatus,
      autoInvolvement: policyType === 'Auto' ? autoInvolvement : undefined,
      thirdPartyInfo: buildThirdPartyPayload(),
      linkedWhatsappContacts: buildLinkedContacts(),
    };
    onOpenFullClaimScreen(prefill);
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(displayedWhatsappMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
      onNotify('Mensagem de perguntas copiada para a área de transferência.');
    } catch {
      onNotify('Não foi possível copiar automaticamente — selecione o texto e copie.');
    }
  };

  const handleDownloadMessage = () => {
    const safeName = (insuredName || whatsappAlias || 'comunicado')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 32);
    downloadTextFile(`perguntas_flow_${safeName}.txt`, displayedWhatsappMessage);
    onNotify('Arquivo .txt com as perguntas do Flow baixado.');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="flow-intake-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white shrink-0">
          <div className="min-w-0">
            <h2
              id="flow-intake-title"
              className="text-lg font-display font-bold text-slate-900 truncate"
            >
              Comunicado Rápido — Flow
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{draft?.fromWhatsApp ? 'Origem: Extensão WhatsApp Web' : 'Novo comunicado'}</span>
              <span aria-hidden="true">·</span>
              <span>Leitura local instantânea</span>
              {capturedMessages.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums text-emerald-700 font-medium">
                    {capturedMessages.length} msg(s) analisada(s)
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasSavedFlowDraft && !autoSavedClaim && (
              <div className="flex items-center gap-2 text-xs mr-1">
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{flowDraftRestored ? 'Rascunho recuperado' : 'Rascunho salvo'}</span>
                </span>
                <button
                  type="button"
                  onClick={handleClearFlowSavedDraft}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-red-700 border border-slate-200 hover:border-red-200 rounded hover:bg-red-50/50 transition-colors whitespace-nowrap shrink-0"
                  title="Limpar rascunho salvo do Flow"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Limpar</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleGoToFullScreen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Abrir Tela Completa</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCloseKeepingAutoSave}
              className="p-2 text-slate-400 hover:text-slate-700 rounded-md hover:bg-slate-100 transition-colors"
              aria-label="Fechar comunicado"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-slate-50/60">
          {/* Auto-saved Card Safety Banner */}
          {autoSavedClaim && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950">
                  <p className="font-semibold">
                    Card salvo automaticamente no painel ({autoSavedClaim.protocol})
                  </p>
                  <p className="text-emerald-800 mt-0.5">
                    Este aviso já está garantido em &ldquo;Cliente fez pedido&rdquo; mesmo se você
                    fechar esta janela. Qualquer edição abaixo atualiza este mesmo card.
                  </p>
                </div>
              </div>
              {onDiscardAutoSavedClaim && (
                <button
                  type="button"
                  onClick={handleDiscardAutoSaved}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-900 hover:text-red-700 bg-white border border-emerald-200 hover:border-red-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Descartar card</span>
                </button>
              )}
            </div>
          )}

          {/* Duplicate Detection / Open Card Alert Banner */}
          {duplicateCandidates.length > 0 && !dismissedDuplicateAlert && (
            <div className="bg-amber-50 border border-amber-300 rounded-lg p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-semibold text-amber-950">
                      {pausedAutoSaveForDuplicate
                        ? 'Já existe um card aberto / sinistro parecido para este contato. Deseja abrir um novo card mesmo assim ou relacionar ao existente?'
                        : 'Possível sinistro já cadastrado. Deseja relacionar esta conversa ao sinistro existente ou iniciar uma nova abertura?'}
                    </p>
                    <p className="text-xs text-amber-800 mt-0.5">
                      {pausedAutoSaveForDuplicate
                        ? 'O salvamento automático foi pausado para evitar duplicidade. Escolha relacionar abaixo ou confirme que deseja abrir um novo card.'
                        : 'Evita duplicidade vinculando este WhatsApp e o resumo diretamente ao registro localizado.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmOpenNewDespiteDuplicate}
                  className="px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
                >
                  {pausedAutoSaveForDuplicate
                    ? 'Sim, abrir novo card mesmo assim'
                    : 'Iniciar nova abertura'}
                </button>
              </div>

              <div className="divide-y divide-amber-200 bg-white border border-amber-200 rounded-md">
                {duplicateCandidates.map(({ claim, reasons }) => (
                  <div
                    key={claim.id}
                    className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <span className="font-mono text-xs text-blue-700">{claim.protocol}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="truncate">{claim.clientName}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-600 font-normal">{claim.insurer}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs font-medium text-emerald-700">{claim.stage}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                        <span>Data: {formatDateBR(claim.occurrenceDate)}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          title={
                            hasNarrowedCoverageDisplay(claim)
                              ? `Cobertura da apólice: ${claim.coverage}`
                              : undefined
                          }
                        >
                          {hasNarrowedCoverageDisplay(claim)
                            ? getClaimDisplayCoverage(claim)
                            : claim.occurrenceType || getClaimDisplayCoverage(claim)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-800 font-medium">{reasons.join(' · ')}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (autoSavedClaim && onDiscardAutoSavedClaim) {
                          onDiscardAutoSavedClaim(autoSavedClaim.id);
                          setAutoSavedClaim(null);
                        }
                        onLinkToExistingClaim(claim.id, {
                          whatsappPhone: whatsappPhone.trim(),
                          whatsappAlias: whatsappAlias.trim(),
                          relation: effectiveRelation,
                          summaryToAppend: summary.trim(),
                          thirdPartyPatch: buildThirdPartyPayload(),
                          autoInvolvement:
                            policyType === 'Auto' && autoInvolvement !== 'segurado'
                              ? autoInvolvement
                              : undefined,
                        });
                        clearFlowIntakeDraft();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-amber-700 rounded-md hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>Relacionar a este card</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main 2-Column Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN: Fast Structured Form */}
            <div className="lg:col-span-7 space-y-4">
              {/* Section 1: WhatsApp Contact & Insured Link */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-display font-semibold text-slate-900">
                      1. Contato do WhatsApp e Vínculo do Segurado
                    </h3>
                    <p className="text-xs text-slate-500">
                      Telefone usado como referência principal para localizar ou vincular o segurado.
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      insuredLinkStatus === 'confirmado' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {insuredLinkStatus === 'confirmado'
                      ? matchedVia === 'phone'
                        ? 'Vinculado automaticamente pelo WhatsApp'
                        : 'Segurado vinculado'
                      : 'Vínculo pendente (não impede salvar)'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Nome / Apelido no WhatsApp
                    </label>
                    <input
                      type="text"
                      value={whatsappAlias}
                      onChange={(e) => setWhatsappAlias(e.target.value)}
                      placeholder="Ex.: Camila Tartari"
                      className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Número do WhatsApp
                    </label>
                    <input
                      type="text"
                      value={whatsappPhone}
                      onChange={(e) => setWhatsappPhone(e.target.value)}
                      placeholder="(45) 99999-9999"
                      className="w-full px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Quem está falando?
                    </label>
                    <select
                      value={contactRelation}
                      onChange={(e) => {
                        const val = e.target.value;
                        setContactRelation(val);
                        if (val === 'Terceiro (Auto)') {
                          setPolicyType('Auto');
                          setAutoInvolvement('terceiro');
                          if (!thirdPartyName && whatsappAlias) setThirdPartyName(whatsappAlias);
                          if (!thirdPartyPhone && whatsappPhone) setThirdPartyPhone(whatsappPhone);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    >
                      {WHATSAPP_CONTACT_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {contactRelation === 'Outro' && (
                  <input
                    type="text"
                    value={customRelation}
                    onChange={(e) => setCustomRelation(e.target.value)}
                    placeholder="Especifique o vínculo (ex.: Contador, Sócio, Motorista)..."
                    className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                )}

                {/* Segurado Link Box (1º Nome -> 2º CPF/CNPJ -> 3º Demais Informações) */}
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Segurado Titular da Apólice (1º Nome · 2º CPF/CNPJ · 3º Contato)
                    </label>
                    <div className="flex items-center gap-3 text-xs">
                      {!selectedClient && whatsappAlias && (
                        <button
                          type="button"
                          onClick={() => {
                            resolveOrRegisterInsuredByName(whatsappAlias);
                          }}
                          className="text-blue-600 hover:underline font-medium"
                        >
                          Usar apelido como segurado
                        </button>
                      )}
                      {selectedClient && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId('');
                            setInsuredLinkStatus('pendente');
                            setClientAutoStatusNote(null);
                            setInsuredDropdownOpen(true);
                          }}
                          className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 underline font-medium"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Trocar segurado</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Unified 1st field: Client Name with instant autocomplete & auto-registration */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={insuredName}
                      onFocus={() => {
                        setInsuredDropdownOpen(true);
                        setInsuredHighlightIdx(0);
                        insuredDropdownNavigatedRef.current = false;
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInsuredName(val);
                        setClientSearch(val);
                        setInsuredDropdownOpen(true);
                        setInsuredHighlightIdx(0);
                        insuredDropdownNavigatedRef.current = false;
                        setClientAutoStatusNote(null);
                        if (
                          selectedClient &&
                          normalizeSearchText(selectedClient.name) !== normalizeSearchText(val)
                        ) {
                          setSelectedClientId('');
                          setInsuredLinkStatus(val.trim().length >= 3 ? 'confirmado' : 'pendente');
                        } else if (val.trim().length >= 3) {
                          setInsuredLinkStatus('confirmado');
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setInsuredDropdownOpen(false);
                        } else if (e.key === 'ArrowDown' && filteredClients.length > 0) {
                          e.preventDefault();
                          setInsuredDropdownOpen(true);
                          insuredDropdownNavigatedRef.current = true;
                          setInsuredHighlightIdx((idx) => (idx + 1) % filteredClients.length);
                        } else if (e.key === 'ArrowUp' && filteredClients.length > 0) {
                          e.preventDefault();
                          insuredDropdownNavigatedRef.current = true;
                          setInsuredHighlightIdx(
                            (idx) => (idx - 1 + filteredClients.length) % filteredClients.length
                          );
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          const raw = e.currentTarget.value;
                          const exactMatch =
                            findExactClientByName(raw, clients) ??
                            findClientByCpfCnpj(raw, clients);
                          if (
                            insuredDropdownOpen &&
                            filteredClients.length > 0 &&
                            (insuredDropdownNavigatedRef.current || exactMatch)
                          ) {
                            const picked =
                              exactMatch ??
                              filteredClients[
                                Math.min(insuredHighlightIdx, filteredClients.length - 1)
                              ];
                            if (picked) {
                              pickedInsuredFromDropdownRef.current = true;
                              handleSelectClient(picked, true);
                              return;
                            }
                          }
                          pickedInsuredFromDropdownRef.current = true;
                          resolveOrRegisterInsuredByName(raw);
                        }
                      }}
                      onBlur={(e) => {
                        const raw = e.currentTarget.value;
                        window.setTimeout(() => {
                          setInsuredDropdownOpen(false);
                          if (pickedInsuredFromDropdownRef.current) {
                            pickedInsuredFromDropdownRef.current = false;
                            return;
                          }
                          resolveOrRegisterInsuredByName(raw);
                        }, 150);
                      }}
                      placeholder="1º Digite o nome do segurado (busca, autocompleta ou cadastra automaticamente)..."
                      className={`w-full pl-8 pr-8 py-1.5 text-sm border rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white ${
                        selectedClient
                          ? 'bg-emerald-50/70 border-emerald-300 font-medium'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    />
                    {selectedClient && (
                      <UserCheck
                        className="w-4 h-4 text-emerald-700 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-label="Cliente vinculado"
                      />
                    )}

                    {insuredDropdownOpen &&
                      insuredName.trim().length > 0 &&
                      filteredClients.length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-30 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-md shadow-lg divide-y divide-slate-100">
                          {filteredClients.map((c, idx) => (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                pickedInsuredFromDropdownRef.current = true;
                                handleSelectClient(c, true);
                              }}
                              className={`w-full px-3 py-2 text-left transition-colors flex items-center justify-between gap-2 ${
                                insuredDropdownNavigatedRef.current && idx === insuredHighlightIdx
                                  ? 'bg-blue-50'
                                  : 'hover:bg-blue-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="text-sm font-medium text-slate-900 truncate block">
                                  {c.name}
                                </span>
                                <span className="text-[11px] text-slate-500 truncate block">
                                  {c.policies[0]?.insurer || 'Sem apólice'}
                                  {c.documentId ? ` · CPF/CNPJ ${c.documentId}` : ''}
                                </span>
                              </div>
                              <span className="text-xs font-mono text-slate-500 shrink-0">
                                {c.phone || 'Sem tel.'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                  </div>

                  {clientAutoStatusNote && (
                    <p className="text-[11px] font-medium text-emerald-700">
                      {clientAutoStatusNote}
                    </p>
                  )}

                  {/* 2º CPF/CNPJ + 3º Telefone / E-mail (pre-filled when linked, editable to enrich client) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={newClientDoc}
                      onChange={(e) => setNewClientDoc(e.target.value)}
                      onBlur={() => {
                        if (selectedClient) syncLinkedClientProgressively(selectedClient);
                      }}
                      placeholder="2º CPF / CNPJ"
                      className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                    <input
                      type="text"
                      value={newClientPhone}
                      onChange={(e) => setNewClientPhone(e.target.value)}
                      onBlur={() => {
                        if (selectedClient) syncLinkedClientProgressively(selectedClient);
                      }}
                      placeholder="3º Telefone do segurado"
                      className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                    <input
                      type="email"
                      value={newClientEmail}
                      onChange={(e) => setNewClientEmail(e.target.value)}
                      onBlur={() => {
                        if (selectedClient) syncLinkedClientProgressively(selectedClient);
                      }}
                      placeholder="3º E-mail (opcional)"
                      className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                  </div>

                  {/* Policy quick-select buttons if linked client has multiple policies */}
                  {selectedClient && selectedClient.policies.length > 0 && (
                    <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-md flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-emerald-900 mr-1">
                        Apólices de {selectedClient.name.split(' ')[0]}:
                      </span>
                      {selectedClient.policies.map((pol) => {
                        const active =
                          normalizeSearchText(pol.insurer) === normalizeSearchText(insurer) &&
                          pol.type === policyType;
                        return (
                          <button
                            key={pol.id}
                            type="button"
                            onClick={() => {
                              setInsurer(pol.insurer);
                              setPolicyType(pol.type);
                              setPolicyNumber(pol.policyNumber);
                              setVigenciaStart(pol.vigenciaStart);
                              setVigenciaEnd(pol.vigenciaEnd);
                              if (pol.plate) setVehiclePlate(pol.plate);
                            }}
                            className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-blue-600 text-white border-blue-600'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-blue-400'
                            }`}
                          >
                            {pol.insurer} · {pol.type}
                            {pol.plate ? ` (${pol.plate})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Core 5 Occurrence Fields */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-display font-semibold text-slate-900">
                    2. Dados Essenciais do Comunicado
                  </h3>
                  <button
                    type="button"
                    onClick={() => setPasteBoxOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    <span>
                      {pasteBoxOpen ? 'Ocultar texto da conversa' : 'Colar / ler mensagens do WhatsApp'}
                    </span>
                  </button>
                </div>

                {pasteBoxOpen && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                    <label className="block text-xs font-medium text-slate-600">
                      Cole mensagens do WhatsApp para extrair seguradora, data, tipo, placa e resumo
                      automaticamente:
                    </label>
                    <textarea
                      rows={3}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      placeholder="Ex.: Bom dia, meu seguro é na Porto Seguro. Ontem deu um vendaval e destelhou parte da casa..."
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleApplyPastedText}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors"
                      >
                        Extrair dados automaticamente
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-600">Seguradora</label>
                      {detectedFlags.insurer && insurer && (
                        <span className="text-[11px] text-emerald-700 font-medium">
                          Identificada
                        </span>
                      )}
                    </div>
                    <input
                      list="flow-insurers-datalist"
                      type="text"
                      value={insurer}
                      onChange={(e) => setInsurer(e.target.value)}
                      placeholder="Selecione ou digite a seguradora..."
                      className="w-full px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                    <datalist id="flow-insurers-datalist">
                      {ALL_INSURER_NAMES.map((name) => (
                        <option key={name} value={name} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-600">
                        Data da ocorrência
                      </label>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setOccurrenceDate(todayYMD)}
                          className="text-blue-600 hover:underline font-medium"
                        >
                          Hoje
                        </button>
                        <button
                          type="button"
                          onClick={() => setOccurrenceDate(yesterdayYMD)}
                          className="text-blue-600 hover:underline font-medium"
                        >
                          Ontem
                        </button>
                      </div>
                    </div>
                    <input
                      type="date"
                      value={occurrenceDate}
                      onChange={(e) => setOccurrenceDate(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-medium text-slate-600">
                        Tipo de ocorrência
                      </label>
                      {detectedFlags.occurrenceType && occurrenceType && (
                        <span className="text-[11px] text-emerald-700 font-medium">
                          Identificado
                        </span>
                      )}
                    </div>
                    <select
                      value={occurrenceType}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOccurrenceType(val);
                        const norm = normalizeSearchText(val);
                        if (
                          norm.includes('colis') ||
                          norm.includes('terceir') ||
                          norm.includes('vidro') ||
                          norm.includes('guincho')
                        ) {
                          setPolicyType('Auto');
                          if (norm.includes('terceir')) setAutoInvolvement('terceiro');
                        } else if (
                          norm.includes('eletric') ||
                          norm.includes('granizo') ||
                          norm.includes('vendaval') ||
                          norm.includes('vazamento') ||
                          norm.includes('incendio')
                        ) {
                          if (policyType !== 'Empresarial') setPolicyType('Residencial');
                        } else if (norm.includes('vida')) {
                          setPolicyType('Vida');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    >
                      <option value="">Ainda não informado...</option>
                      {OCCURRENCE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Ramo</label>
                    <select
                      value={policyType}
                      onChange={(e) => setPolicyType(e.target.value as PolicyType)}
                      className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    >
                      {policyTypeOptions.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-600">
                      Resumo do ocorrido
                    </label>
                    {detectedFlags.summary && summary && (
                      <span className="text-[11px] text-emerald-700 font-medium">
                        Extraído da conversa
                      </span>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Resumo rápido do que aconteceu (editável a qualquer momento)..."
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />
                </div>
              </div>

              {/* Section 3: Auto — Segurado & Terceiro */}
              {policyType === 'Auto' && (
                <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Car className="w-4 h-4 text-slate-700" />
                      <h3 className="text-sm font-display font-semibold text-slate-900">
                        3. Automóvel — Segurado e Terceiro
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowLinkAutoBox((v) => !v)}
                      className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
                    >
                      {showLinkAutoBox
                        ? 'Ocultar vínculo'
                        : 'Vincular conversa a sinistro Auto já aberto'}
                    </button>
                  </div>

                  {/* Segmented Involvement Control */}
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
                    {(
                      [
                        ['segurado', 'Veículo Segurado'],
                        ['terceiro', 'Somente Terceiro'],
                        ['segurado_e_terceiro', 'Segurado + Terceiro'],
                      ] as Array<[AutoInvolvement, string]>
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAutoInvolvement(val)}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                          autoInvolvement === val
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Link this third-party/extra WhatsApp to an existing Auto claim */}
                  {showLinkAutoBox && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                      <p className="text-xs text-slate-600">
                        Selecione um sinistro de Automóvel já aberto para anexar este WhatsApp e os
                        dados do terceiro sem criar registro duplicado:
                      </p>
                      <input
                        type="text"
                        value={linkAutoSearch}
                        onChange={(e) => setLinkAutoSearch(e.target.value)}
                        placeholder="Filtrar por protocolo, segurado, placa ou seguradora..."
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded-md">
                        {activeAutoClaims.length === 0 ? (
                          <p className="px-3 py-2 text-xs text-slate-500">
                            Nenhum sinistro Auto ativo localizado.
                          </p>
                        ) : (
                          activeAutoClaims.map((cl) => (
                            <div
                              key={cl.id}
                              className="px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 truncate">
                                  <span className="font-mono text-blue-700 mr-1.5">
                                    {cl.protocol}
                                  </span>
                                  {cl.clientName}
                                </p>
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  {cl.insurer} · {formatDateBR(cl.occurrenceDate)}
                                  {cl.vehiclePlate ? ` · Placa ${cl.vehiclePlate}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (autoSavedClaim && onDiscardAutoSavedClaim) {
                                    onDiscardAutoSavedClaim(autoSavedClaim.id);
                                    setAutoSavedClaim(null);
                                  }
                                  onLinkToExistingClaim(cl.id, {
                                    whatsappPhone: whatsappPhone.trim(),
                                    whatsappAlias: whatsappAlias.trim(),
                                    relation:
                                      effectiveRelation === 'Próprio segurado'
                                        ? 'Terceiro (Auto)'
                                        : effectiveRelation,
                                    summaryToAppend: summary.trim(),
                                    thirdPartyPatch: {
                                      name: thirdPartyName.trim() || whatsappAlias.trim() || undefined,
                                      phone: thirdPartyPhone.trim() || whatsappPhone.trim() || undefined,
                                      vehicleModel: thirdPartyVehicle.trim() || undefined,
                                      vehiclePlate: thirdPartyPlate.trim().toUpperCase() || undefined,
                                      notes: thirdPartyNotes.trim() || undefined,
                                    },
                                    autoInvolvement: 'segurado_e_terceiro',
                                  });
                                  clearFlowIntakeDraft();
                                  onClose();
                                }}
                                className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 rounded hover:bg-blue-700 whitespace-nowrap shrink-0"
                              >
                                Vincular aqui
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Placa do veículo segurado (opcional)
                      </label>
                      <input
                        type="text"
                        value={vehiclePlate}
                        onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                        placeholder="ABC-1D23"
                        className="w-full px-3 py-1.5 text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                      />
                    </div>
                    {autoInvolvement !== 'segurado' && (
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Placa do terceiro (opcional)
                        </label>
                        <input
                          type="text"
                          value={thirdPartyPlate}
                          onChange={(e) => setThirdPartyPlate(e.target.value.toUpperCase())}
                          placeholder="Pode preencher depois"
                          className="w-full px-3 py-1.5 text-sm font-mono uppercase bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                        />
                      </div>
                    )}
                  </div>

                  {autoInvolvement !== 'segurado' && (
                    <div className="pt-2 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs text-slate-500">
                        Dados iniciais do terceiro (todos opcionais agora — você pode completar
                        depois na ficha do sinistro):
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={thirdPartyName}
                          onChange={(e) => setThirdPartyName(e.target.value)}
                          placeholder="Nome do terceiro"
                          className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                        />
                        <input
                          type="text"
                          value={thirdPartyPhone}
                          onChange={(e) => setThirdPartyPhone(e.target.value)}
                          placeholder="WhatsApp do terceiro"
                          className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                        />
                        <input
                          type="text"
                          value={thirdPartyVehicle}
                          onChange={(e) => setThirdPartyVehicle(e.target.value)}
                          placeholder="Modelo / cor do veículo"
                          className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                        />
                      </div>
                      <input
                        type="text"
                        value={thirdPartyNotes}
                        onChange={(e) => setThirdPartyNotes(e.target.value)}
                        placeholder="Observação rápida do terceiro (opcional)"
                        className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Section 4: Preliminary Status & Non-Blocking Boleto Info */}
              <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Status da Abertura Preliminar
                    </label>
                    <select
                      value={preliminaryStatus}
                      onChange={(e) => {
                        setPreliminaryStatus(e.target.value as PreliminaryClaimStatus);
                        setStatusManuallyEdited(true);
                      }}
                      className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    >
                      {PRELIMINARY_CLAIM_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Status do Boleto (Informativo no Flow)
                    </label>
                    <select
                      value={boletoStatus}
                      onChange={(e) => setBoletoStatus(e.target.value as BoletoStatus)}
                      className="w-full px-2.5 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                    >
                      <option value="Não localizado">Não localizado</option>
                      <option value="Pendente">Pendente</option>
                      <option value="Pago">Pago</option>
                    </select>
                  </div>
                </div>

                {boletoStatus !== 'Pago' && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                    Abertura preliminar liberada mesmo com boleto <strong>{boletoStatus}</strong>. A
                    confirmação de boleto <strong>Pago</strong> será exigida apenas na Abertura
                    Oficial (envio de formulários e e-mail à seguradora).
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Smart Flow Missing-Fields Guide & Ready WhatsApp Message */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
                <div className="px-4 py-3.5 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-display font-semibold text-slate-900">
                      Guia de Perguntas do Flow
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {flowEval.missingItems.length === 0
                        ? 'Todos os dados básicos essenciais já foram preenchidos.'
                        : `${flowEval.missingItems.length} item(ns) ainda pendente(s) — só pergunta o que falta.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFlowQuestionsSettings();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700 whitespace-nowrap shrink-0"
                    title="Personalizar textos das perguntas padrão"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>Editar padrão</span>
                  </button>
                </div>

                {/* Live Checklist of Basic Fields */}
                <div className="p-4 space-y-2">
                  {flowEval.items
                    .filter((i) => i.enabled)
                    .map((item) => (
                      <div
                        key={item.key}
                        className="flex items-start justify-between gap-2 text-xs py-1"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          {item.present ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p
                              className={`font-medium ${
                                item.present ? 'text-slate-600 line-through' : 'text-slate-900'
                              }`}
                            >
                              {item.label}
                            </p>
                            {!item.present && (
                              <p className="text-slate-500 mt-0.5">{item.promptText}</p>
                            )}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            item.present ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {item.present ? 'OK' : 'Falta'}
                        </span>
                      </div>
                    ))}
                </div>

                {/* Ready-to-send / Downloadable WhatsApp Message */}
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Mensagem pronta para enviar ao cliente
                    </label>
                    {customMessageOverride !== null && (
                      <button
                        type="button"
                        onClick={() => setCustomMessageOverride(null)}
                        className="text-[11px] text-blue-600 hover:underline font-medium"
                      >
                        Atualizar automático
                      </button>
                    )}
                  </div>

                  <textarea
                    rows={8}
                    value={displayedWhatsappMessage}
                    onChange={(e) => setCustomMessageOverride(e.target.value)}
                    className="w-full px-3 py-2 text-xs leading-relaxed bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
                  />

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      {copiedMsg ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedMsg ? 'Copiado' : 'Copiar'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadMessage}
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Baixar .txt</span>
                    </button>

                    <a
                      href={buildWhatsAppWebSendUrl(whatsappPhone, displayedWhatsappMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCloseKeepingAutoSave}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            {autoSavedClaim ? 'Fechar (manter card salvo)' : 'Cancelar'}
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleGoToFullScreen}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Completar na Tela Cheia</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleSavePreliminary}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              {autoSavedClaim ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Atualizar Card Salvo</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Salvar Abertura Preliminar</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
