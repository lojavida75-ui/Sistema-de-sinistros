export type BuiltInPolicyType = 'Auto' | 'Residencial' | 'Empresarial' | 'Vida';

export type PolicyType = string;

export type BoletoStatus = 'Pago' | 'Pendente' | 'Não localizado';

export type ClaimStage =
  | 'Cliente fez pedido'
  | 'Comunicado a cia'
  | 'Cliente mandou documentos'
  | 'Documentos complementados'
  | 'Encerramento'
  | 'Pagamento efetivado ou encerrado';

export const CLAIM_STAGES: ClaimStage[] = [
  'Cliente fez pedido',
  'Comunicado a cia',
  'Cliente mandou documentos',
  'Documentos complementados',
  'Encerramento',
  'Pagamento efetivado ou encerrado',
];

export const POLICY_TYPES: BuiltInPolicyType[] = ['Auto', 'Residencial', 'Empresarial', 'Vida'];

export interface PolicyTypeDefinition {
  id: string;
  name: string;
  workflowTemplateKey: WorkflowTemplateKey;
  defaultCoverages: string[];
  isBuiltIn?: boolean;
}

export type PreliminaryClaimStatus =
  | 'Abertura inicial'
  | 'Dados pendentes'
  | 'Aguardando documentos'
  | 'Em preenchimento'
  | 'Pronto para abertura oficial'
  | 'Sinistro aberto na seguradora';

export const PRELIMINARY_CLAIM_STATUSES: PreliminaryClaimStatus[] = [
  'Abertura inicial',
  'Dados pendentes',
  'Aguardando documentos',
  'Em preenchimento',
  'Pronto para abertura oficial',
  'Sinistro aberto na seguradora',
];

export const OCCURRENCE_TYPES: string[] = [
  'Danos Elétricos',
  'Granizo',
  'Vendaval / Tempestade',
  'Colisão / Batida',
  'Terceiro (Auto / RCF-V)',
  'Roubo / Furto',
  'Incêndio / Explosão',
  'Vidros / Faróis / Retrovisores',
  'Vazamento / Rompimento de Tubulação',
  'Assistência 24h / Guincho',
  'Alagamento / Enchente',
  'Subtração de Bens',
  'Acidente Pessoal / Vida',
  'Outro',
];

export const WHATSAPP_CONTACT_RELATIONS: string[] = [
  'Próprio segurado',
  'Cônjuge / Esposa(o)',
  'Filho(a) / Familiar',
  'Oficina',
  'Terceiro (Auto)',
  'Oficina / Terceiro',
  'Corretor / Despachante',
  'Outro',
];

export type AutoInvolvement = 'segurado' | 'terceiro' | 'segurado_e_terceiro';

export interface LinkedWhatsAppContact {
  id: string;
  phone: string;
  alias: string;
  relation: string;
  role: 'segurado' | 'terceiro' | 'oficina' | 'familiar' | 'outro';
  linkedAt: string;
}

export interface WorkshopIndication {
  shopId: string;
  shopName: string;
  city?: string;
  phone?: string;
  email?: string;
  cnpj?: string;
}

export interface WorkshopNotificationRecord {
  shopId: string;
  shopName: string;
  sentAt: string;
  targets?: string[]; // e.g. ['Segurado (ABC1D23)', 'Terceiro 1 (XYZ9A88)']
}

export interface ThirdPartyInfo {
  id?: string;
  name?: string;
  documentId?: string;
  phone?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  workshop?: WorkshopIndication;
  notes?: string;
}

export interface AutoDriverInfo {
  isInsured: boolean;
  name?: string;
  documentId?: string;
  cnh?: string;
  relation?: string;
}

export type AutoDeclarationInvolvementScope = 'all' | 'segurado' | 'com_terceiro' | 'terceiro';

export interface AutoDeclarationProfile {
  id: string;
  name: string;
  description: string;
  insurer?: string; // Empty or undefined = applies to all insurers
  involvementScope: AutoDeclarationInvolvementScope;
  templateText: string;
  noThirdPartyFallbackText: string;
  isDefault?: boolean;
  isBuiltIn?: boolean;
  updatedAt?: string;
}

export interface AutoClaimDeclarationData {
  profileId?: string;
  profileName?: string;
  mode: 'profile' | 'manual';
  renderedText: string;
  includeInEmail?: boolean;
  updatedAt: string;
}

export type FlowQuestionFieldKey =
  | 'insurer'
  | 'insuredLink'
  | 'occurrenceDate'
  | 'occurrenceType'
  | 'summary'
  | 'autoThirdParty';

export interface FlowQuestionItem {
  key: FlowQuestionFieldKey;
  label: string;
  promptText: string;
  enabled: boolean;
  requiredForPreliminary: boolean;
}

export interface FlowQuestionsConfig {
  greeting: string;
  closing: string;
  questions: FlowQuestionItem[];
  customExtraQuestions: string[];
}

export interface WhatsAppIntakeDraft {
  draftId?: string;
  alias: string;
  phone: string;
  messages: string[];
  capturedAt?: string;
  insurerHint?: string;
  occurrenceDateHint?: string;
  occurrenceTypeHint?: string;
  summaryHint?: string;
  fromWhatsApp?: boolean;
}

export type WorkflowStatus =
  | 'Aguardando início'
  | 'Em andamento'
  | 'A vencer'
  | 'Vencido'
  | 'Aguardando seguradora'
  | 'Aguardando cliente'
  | 'Aguardando documentos'
  | 'Aguardando vistoria'
  | 'Aguardando autorização'
  | 'Aguardando peças'
  | 'Em reparo'
  | 'Acompanhamento especial'
  | 'Finalizado';

export const WORKFLOW_STATUSES: WorkflowStatus[] = [
  'Aguardando início',
  'Em andamento',
  'A vencer',
  'Vencido',
  'Aguardando seguradora',
  'Aguardando cliente',
  'Aguardando documentos',
  'Aguardando vistoria',
  'Aguardando autorização',
  'Aguardando peças',
  'Em reparo',
  'Acompanhamento especial',
  'Finalizado',
];

export type WorkflowTemplateKey = 'residencial' | 'auto' | 'generico';

export type WorkflowStepTrigger =
  | 'on_notice'
  | 'after_step'
  | 'recurring_post_d30'
  | 'recurring_parts_chase'
  | 'indefinite_charge';

export type WorkflowActionKind =
  | 'created'
  | 'activated'
  | 'completed'
  | 'rescheduled'
  | 'charge'
  | 'status_changed'
  | 'auto_closed'
  | 'auto_canceled'
  | 'note';

export type ChargeChannel = 'whatsapp' | 'email' | 'interno';
export type ChargeTarget = 'seguradora' | 'cliente' | 'oficina';

export interface WorkflowStepActionEntry {
  id: string;
  timestamp: string; // ISO
  kind: WorkflowActionKind;
  summary: string;
  detail?: string;
  channel?: ChargeChannel;
  target?: ChargeTarget;
  messageSent?: string;
  actor: string;
}

export interface WorkflowStep {
  id: string;
  stepKey: string; // Deterministic anti-duplication key
  title: string;
  description?: string;
  triggerType: WorkflowStepTrigger;
  dependsOnStepKey?: string;
  offsetDays: number;
  startDate: string | null; // YYYY-MM-DD
  dueDate: string | null; // YYYY-MM-DD
  status: WorkflowStatus;
  baseActiveStatus: WorkflowStatus;
  manualStatus?: WorkflowStatus;
  responsible: string;
  notes: string;
  completedAt: string | null; // ISO
  completedEventDate?: string | null; // YYYY-MM-DD
  canceledAt?: string | null; // ISO
  nextStepLabel?: string;
  isClaimNumberCheck?: boolean;
  isPartsTracking?: boolean;
  useEventDateAsDueDate?: boolean;
  eventDateLabel?: string;
  manuallyRescheduled?: boolean;
  cycleIndex?: number;
  actionHistory: WorkflowStepActionEntry[];
}

export interface IndefiniteDeadlineState {
  enabled: boolean;
  nextChargeDate: string | null; // YYYY-MM-DD
  intervalDays: number;
  notes: string;
  activatedAt?: string;
}

export interface ClaimWorkflowState {
  activated: boolean;
  insurerNotifiedAt: string | null; // YYYY-MM-DD (editable start date)
  templateKey: WorkflowTemplateKey;
  defaultResponsible: string;
  indefiniteDeadline: IndefiniteDeadlineState;
  steps: WorkflowStep[];
  lastChargeAt: string | null; // ISO
  lastActivityAt: string | null; // ISO
  awaitingReturnSince?: string | null; // ISO
  awaitingReturnFrom?: ChargeTarget | null;
  finalizedAt?: string | null; // ISO
}

export interface WorkflowStepTemplateDef {
  stepKey: string;
  title: string;
  description?: string;
  triggerType: 'on_notice' | 'after_step';
  dependsOnStepKey?: string;
  offsetDays: number;
  baseActiveStatus: WorkflowStatus;
  nextStepLabel?: string;
  isClaimNumberCheck?: boolean;
  isPartsTracking?: boolean;
  useEventDateAsDueDate?: boolean;
  eventDateLabel?: string;
  enabled: boolean;
}

export interface WorkflowTemplateConfig {
  key: WorkflowTemplateKey;
  label: string;
  description: string;
  recurringAfterLastStep: boolean;
  recurringIntervalDays: number;
  steps: WorkflowStepTemplateDef[];
}

export interface WorkflowAutomationConfig {
  warningDaysBeforeDue: number;
  stalledDaysThreshold: number;
  noReturnDaysThreshold: number;
  autoPartsChaseIntervalDays: number;
  defaultIndefiniteIntervalDays: number;
  defaultResponsible: string;
  whatsappChargeTemplate: string;
  emailChargeSubjectTemplate: string;
  emailChargeBodyTemplate: string;
  templates: Record<WorkflowTemplateKey, WorkflowTemplateConfig>;
}

export const COVERAGES_BY_TYPE: Record<string, string[]> = {
  Auto: [
    'Colisão / Compreensiva (Segurado)',
    'Terceiros (RCF-V)',
    'Vidros / Faróis / Retrovisores',
    'Roubo / Furto',
    'Assistência 24h / Guincho',
  ],
  Residencial: [
    'Incêndio, Explosão e Queda de Raio',
    'Vendaval, Furacão, Ciclone, Tornado e Granizo',
    'Rompimento de Tubulação',
    'Danos Elétricos',
    'Subtração de Bens',
  ],
  Empresarial: [
    'Danos Elétricos',
    'Incêndio / Conteúdo',
    'Equipamentos Eletrônicos',
    'Lucros Cessantes',
    'Responsabilidade Civil',
  ],
  Vida: [
    'Invalidez Permanente (IPA)',
    'Assistência Funeral',
    'Doenças Graves',
    'Morte Natural / Acidental',
  ],
};

export interface AddressInfo {
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;
  cep: string;
}

export interface BankAccountInfo {
  accountType: 'corrente' | 'poupanca' | '';
  bankName: string;
  bankCode: string;
  agency: string;
  agencyDigit: string;
  accountNumber: string;
  accountDigit: string;
  holderCpf: string;
}

export interface StoredPolicyDocumentRef {
  fileId: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  savedAt: string;
}

export interface Policy {
  id: string;
  insurer: string;
  policyNumber: string;
  type: PolicyType;
  vigenciaStart: string; // YYYY-MM-DD
  vigenciaEnd: string;   // YYYY-MM-DD
  plate?: string;
  vehicleModel?: string;
  declarationProfileId?: string;
  addressOrRisk?: string;
  riskAddress?: AddressInfo;
  contractedCoverages?: string[];
  contractedCoverageDetails?: Record<string, string>;
  paymentMethod?: string;
  policyDocument?: StoredPolicyDocumentRef;
}

export interface ClientRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  documentId: string; // CPF/CNPJ
  address?: AddressInfo;
  bankAccount?: BankAccountInfo;
  boletoStatus: BoletoStatus;
  boletoDueDate?: string;
  policies: Policy[];
}

export interface InsurerRule {
  id: string;
  insurer: string;
  policyType: PolicyType;
  coverage: string;
  applyToAllCoverages?: boolean;
  customCoverages?: string[];
  slaDays: number;
  formName: string;
  insurerEmail: string;
  checklist: string[];
  baselineChecklist?: string[];
  learnedFromClaimsCount?: number;
  learnedUpdatedAt?: string;
}

export interface RepairShop {
  id: string;
  name: string;
  cnpj?: string;
  city: string;
  phone: string;
  email: string;
  insurers: string[];
}

export interface ClaimChecklistItem {
  id: string;
  label: string;
  received: boolean;
}

export type ClaimPendencyStatus = 'sem_pendencias' | 'aberta' | 'parcial' | 'completo';

export type ClaimPendencyItemKind = 'pedido' | 'documento';

export interface ClaimPendencyItem {
  id: string;
  label: string;
  kind: ClaimPendencyItemKind;
  done: boolean;
  createdAt: string;
  doneAt?: string;
}

export interface ClaimPendenciesTracker {
  status: ClaimPendencyStatus;
  summaryText: string;
  items: ClaimPendencyItem[];
  updatedAt?: string;
}

export type ClaimChatTag =
  | 'acompanhamento'
  | 'novo_pedido'
  | 'documento'
  | 'parcial'
  | 'completo';

export interface ClaimFollowUpChatEntry {
  id: string;
  timestamp: string; // ISO string
  tag: ClaimChatTag;
  message: string;
  actor: string;
  linkedPendingItemId?: string;
}

export interface ClaimHistoryEntry {
  id: string;
  timestamp: string; // ISO string
  action: string;
  detail?: string;
  actor: string;
}

export interface DriveFileRef {
  id: string;
  name: string;
  webViewLink?: string;
}

export type EmailProvider = 'gmail' | 'outlook' | 'imap';

export interface EmailAttachmentRef {
  id: string;
  name: string;
  mimeType: string;
  size?: number;
}

export interface UnifiedEmailMessage {
  id: string;
  provider: EmailProvider;
  threadId?: string;
  internetMessageId?: string;
  fromName: string;
  fromEmail: string;
  to: string;
  cc?: string;
  subject: string;
  snippet: string;
  bodyText: string;
  receivedAt: string; // ISO string
  isRead: boolean;
  direction: 'inbound' | 'outbound';
  hasAttachments: boolean;
  attachments: EmailAttachmentRef[];
}

export interface ClaimEmailRef {
  id: string;
  provider: EmailProvider;
  threadId?: string;
  internetMessageId?: string;
  fromName: string;
  fromEmail: string;
  to: string;
  subject: string;
  snippet: string;
  bodyText?: string;
  receivedAt: string;
  direction: 'inbound' | 'outbound';
  attachments: EmailAttachmentRef[];
  linkedAt: string;
}

export interface ClaimRecord {
  id: string;
  protocol: string;
  clientId: string;
  clientName: string;
  clientDocumentId?: string; // CPF/CNPJ
  clientPhone: string;
  clientEmail?: string;
  whatsappAlias?: string; // Apelido / nome exibido no WhatsApp (pode ser terceiro atendendo pelo segurado)
  whatsappPhone?: string; // Telefone do WhatsApp utilizado no atendimento
  whatsappContactRelation?: string; // Vínculo com o segurado (ex: Esposa, Filho, Oficina, Terceiro)
  linkedWhatsappContacts?: LinkedWhatsAppContact[]; // Múltiplos números de WhatsApp vinculados ao mesmo sinistro
  preliminaryStatus?: PreliminaryClaimStatus; // Status da abertura preliminar no Flow
  isPreliminary?: boolean; // Criado via Comunicado Rápido (Flow) ou salvo preliminarmente
  insuredLinkStatus?: 'confirmado' | 'pendente'; // Permite abrir preliminar mesmo antes de confirmar vínculo oficial
  occurrenceType?: string; // Tipo de ocorrência (Danos Elétricos, Granizo, Colisão, etc.)
  autoInvolvement?: AutoInvolvement; // Para Auto: veículo do segurado, terceiro ou ambos
  insuredWorkshop?: WorkshopIndication; // Oficina indicada para o veículo do segurado (Auto)
  thirdPartyInfo?: ThirdPartyInfo; // Primeiro terceiro (compatibilidade legada)
  thirdParties?: ThirdPartyInfo[]; // Lista completa de terceiros envolvidos (Auto)
  insurerClaimNumber?: string; // Número oficial do sinistro gerado pela seguradora
  workflow?: ClaimWorkflowState; // Motor automático de etapas e prazos pós-aviso à seguradora
  clientAddress?: AddressInfo;
  riskAddress?: AddressInfo;
  bankAccount?: BankAccountInfo;
  boletoStatus: BoletoStatus;
  paymentMethod?: string;
  policyId: string;
  policyNumber: string;
  insurer: string;
  policyType: PolicyType;
  policyVigenciaStart: string;
  policyVigenciaEnd: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  coverage: string;
  coverageSubEvents?: string[];
  coverageCustomLabel?: string;
  coverageDisplay?: string;
  contractedCoverages?: string[];
  contractedCoverageDetails?: Record<string, string>;
  occurrenceDate: string; // YYYY-MM-DD
  occurrenceTime?: string; // HH:mm
  occurrenceLocation?: string; // Rua / local / referência
  occurrenceCity?: string; // Cidade / UF do acidente
  identifiedDamages?: string; // Danos identificados no(s) veículo(s)
  driverInfo?: AutoDriverInfo; // Condutor no momento do acidente
  autoDeclaration?: AutoClaimDeclarationData; // Declaração de Sinistro Automotivo
  estimatedLoss?: string;
  occurrenceCause?: string;
  occurrenceDescription?: string;
  repairAssistCompany?: string;
  repairAssistContact?: string;
  repairAssistPhone?: string;
  stage: ClaimStage;
  slaDays: number;
  emailSentAt: string | null; // ISO string, starts SLA countdown
  emailRecipient?: string;
  emailSubject?: string;
  emailBody?: string;
  workshopNotified?: {
    shopId: string;
    shopName: string;
    sentAt: string;
  } | null;
  workshopsNotified?: WorkshopNotificationRecord[];
  formName: string;
  driveFolderPath: string;
  driveFolderId?: string;
  driveFiles?: DriveFileRef[];
  policyDocument?: StoredPolicyDocumentRef;
  linkedEmails?: ClaimEmailRef[];
  checklist: ClaimChecklistItem[];
  pendenciesTracker?: ClaimPendenciesTracker;
  followUpChat?: ClaimFollowUpChatEntry[];
  history: ClaimHistoryEntry[];
  createdAt: string;
  notes?: string;
}

export interface ParsedDocumentResult {
  tipo_documento: 'apolice' | 'boleto' | 'comprovante';
  nome_segurado: string;
  cpf_cnpj: string;
  telefone_segurado?: string | null;
  email_segurado?: string | null;
  seguradora: string;
  numero_apolice: string;
  numero_proposta?: string | null;
  vigencia_inicio: string;
  vigencia_fim: string;
  ramo: 'Auto' | 'Residencial' | 'Vida' | 'Empresarial' | 'Outros';
  endereco_segurado: AddressInfo;
  local_risco: AddressInfo & {
    tipo_imovel?: string | null;
    placa_veiculo?: string | null;
    modelo_veiculo?: string | null;
  };
  coberturas_contratadas: string[];
  coberturas_detalhes?: Record<string, string>;
  forma_pagamento: string;
  placa_veiculo: string | null;
  modelo_veiculo?: string | null;
  ano_veiculo?: string | null;
  status_pagamento: 'pago' | 'pendente' | 'nao_identificado';
  data_vencimento_ou_pagamento: string | null;
  valor_documento?: string | null;
}

export interface ParserProfileInfo {
  id: string;
  label: string;
  insurer: string;
  mode: 'geometric' | 'dedicated' | 'generic';
}

export interface ParsedDocumentMeta {
  engine: 'local';
  profileId: string;
  profileLabel: string;
  elapsedMs: number;
  pagesRead: number;
  addressReplacedFromRisk?: boolean;
}

export type PdfFieldKey =
  | 'nome_segurado'
  | 'qualidade_declarante'
  | 'cpf_cnpj'
  | 'telefone_segurado'
  | 'telefone_ddd'
  | 'telefone_numero'
  | 'email_segurado'
  | 'numero_sinistro'
  | 'numero_apolice'
  | 'vigencia_completa'
  | 'endereco_segurado_rua'
  | 'endereco_segurado_bairro'
  | 'endereco_segurado_cidade_uf'
  | 'endereco_segurado_cep'
  | 'local_risco_rua'
  | 'local_risco_rua_numero'
  | 'local_risco_numero'
  | 'local_risco_complemento'
  | 'local_risco_bairro'
  | 'local_risco_cidade'
  | 'local_risco_uf'
  | 'local_risco_cidade_uf'
  | 'local_risco_cep'
  | 'data_ocorrencia'
  | 'data_ocorrencia_dia'
  | 'data_ocorrencia_mes'
  | 'data_ocorrencia_ano'
  | 'data_hoje_dia'
  | 'data_hoje_mes'
  | 'data_hoje_mes_extenso'
  | 'data_hoje_ano'
  | 'declaracao_sem_outro_seguro_x'
  | 'recebido_por_segurado_x'
  | 'pep_nao_x'
  | 'estimativa_prejuizo'
  | 'causa_evento'
  | 'descricao_fato'
  | 'pottencial_cob_incendio_x'
  | 'pottencial_cob_danos_eletricos_x'
  | 'pottencial_cob_vendaval_x'
  | 'pottencial_cob_roubo_x'
  | 'pottencial_cob_vidros_x'
  | 'pottencial_cob_tubulacoes_x'
  | 'pottencial_cob_impacto_x'
  | 'pottencial_cob_aluguel_x'
  | 'pottencial_cob_rc_x'
  | 'pottencial_cob_outra_x'
  | 'pottencial_cob_outra_texto'
  | 'assistencia_empresa'
  | 'assistencia_contato'
  | 'assistencia_telefone'
  | 'placa_veiculo'
  | 'local_e_data'
  | 'banco_tipo_corrente_x'
  | 'banco_tipo_poupanca_x'
  | 'banco_autorizacao_credito_x'
  | 'banco_nome'
  | 'banco_codigo'
  | 'banco_nome_codigo'
  | 'banco_agencia'
  | 'banco_agencia_digito'
  | 'banco_agencia_completa'
  | 'banco_conta'
  | 'banco_conta_digito'
  | 'banco_conta_completa'
  | 'banco_titular_cpf';

export interface PdfRedactionRect {
  page: number; // 0-indexed
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfFieldMapping {
  id: string;
  key: PdfFieldKey;
  label: string;
  page: number; // 0-indexed
  x: number;
  y: number;
  maxWidth?: number;
  fontSize?: number;
  multiline?: boolean;
  lineHeight?: number;
  maxLines?: number;
  acroFieldName?: string;
  acroFieldType?: 'text' | 'checkbox';
}

export interface PdfFormTemplate {
  id: string;
  name: string;
  insurer: string;
  policyTypes: PolicyType[];
  sourceUrl?: string; // Built-in public asset path
  customPdfBase64?: string; // Uploaded PDF base64 for other insurers
  driveFileId?: string;
  isBuiltIn?: boolean;
  redactions?: PdfRedactionRect[];
  fields: PdfFieldMapping[];
}

export type ActiveTab =
  | 'dashboard'
  | 'crisis-openings'
  | 'agenda'
  | 'reports'
  | 'emails'
  | 'archiver'
  | 'pdf-reader'
  | 'admin'
  | 'extensions'
  | 'backup';

export interface CrisisOpeningPreset {
  occurrenceType: string;
  policyType: PolicyType;
  occurrenceDate: string; // YYYY-MM-DD (ex: dia 10)
  occurrenceTime: string; // HH:mm
  noticeDate: string; // YYYY-MM-DD
}

export interface CrisisOpeningRow {
  id: string;
  clientId?: string;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  clientDocumentId?: string;
  insurer: string;
  policyType: PolicyType;
  policyNumber?: string;
  occurrenceType: string;
  occurrenceDate: string;
  occurrenceTime: string;
  boletoStatus: BoletoStatus; // Sempre inicia como 'Pendente' (Em aberto) até habilitar como 'Pago'
  insurerClaimNumber: string;
  notes: string;
  createdClaimId?: string;
  createdProtocol?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CrisisOnlineUser {
  clientId: string;
  name: string;
  color: string;
  joinedAt: string;
  activeCell?: { rowId: string; field: string } | null;
}

export type EmlBodyFormat = 'plain' | 'html';

export interface EmlPatternConfig {
  fromName: string;
  fromEmail: string;
  defaultCc: string;
  replyTo: string;
  markAsUnsentDraft: boolean;
  bodyFormat: EmlBodyFormat;
  fileNamePattern: string;
  signature: string;
  openingSubjectTemplate: string;
  openingBodyTemplate: string;
  slaFollowupSubjectTemplate: string;
  slaFollowupBodyTemplate: string;
  complementaryDocsSubjectTemplate: string;
  complementaryDocsBodyTemplate: string;
  clientPendingDocsSubjectTemplate: string;
  clientPendingDocsBodyTemplate: string;
  customSubjectTemplate: string;
  customBodyTemplate: string;
}

export interface BackupDataBundle {
  claims: ClaimRecord[];
  rules: InsurerRule[];
  clients: ClientRecord[];
  shops: RepairShop[];
  templates: PdfFormTemplate[];
  policyTypes?: PolicyTypeDefinition[];
  flowQuestionsConfig?: FlowQuestionsConfig;
  workflowConfig?: WorkflowAutomationConfig;
  emlConfig?: EmlPatternConfig;
  autoDeclarationProfiles?: AutoDeclarationProfile[];
}

export interface BackupRecordCounts {
  claims: number;
  rules: number;
  clients: number;
  shops: number;
  customTemplates: number;
}

export interface SinistroFlowBackupFile {
  format: 'sinistroflow-backup';
  schemaVersion: 1;
  appVersion: string;
  exportedAt: string;
  source: 'manual-export' | 'auto-scheduled' | 'auto-change' | 'pre-import-safety' | 'template';
  notes?: string;
  summary: BackupRecordCounts;
  data: BackupDataBundle;
}

export type AutoBackupIntervalMinutes = 15 | 30 | 60 | 360 | 1440;

export interface AutoBackupConfig {
  enabled: boolean;
  intervalMinutes: AutoBackupIntervalMinutes;
  backupOnChange: boolean;
  maxSnapshots: number;
  autoDownloadFile: boolean;
  syncDriveWhenConnected: boolean;
  lastBackupAt: string | null;
  lastChangeHash: string | null;
}

export type BackupTriggerKind = 'manual' | 'auto-scheduled' | 'auto-change' | 'pre-import-safety';

export interface BackupSnapshotMeta {
  id: string;
  fileName: string;
  createdAt: string;
  trigger: BackupTriggerKind;
  sizeBytes: number;
  counts: BackupRecordCounts;
  storage: 'server' | 'local' | 'both';
}

export type BackupImportMode = 'merge' | 'replace';

