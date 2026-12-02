import type {
  AutoInvolvement,
  ClaimChecklistItem,
  ClaimRecord,
  EmlPatternConfig,
  PolicyType,
  ThirdPartyInfo,
  WorkshopIndication,
} from '../types/claims';
import { DEFAULT_CLAIM_OPENING_EMAIL } from '../data/insurers';
import { getClaimDisplayCoverage } from './coverageDisplay';
import { formatThirdPartiesSummary, normalizeThirdPartiesList } from './autoDeclaration';

const LEGACY_DEFAULT_OPENING_SUBJECT = '{segurado} - {ramo} / {cobertura} - {data_ocorrencia}';

const LEGACY_DEFAULT_OPENING_BODY = [
  'Prezados,',
  '',
  'Solicitamos a abertura e protocolo de sinistro conforme os dados abaixo:',
  '',
  '• Segurado: {segurado} ({cpf_cnpj})',
  '• Telefone do Segurado: {telefone}',
  '{linha_whatsapp}',
  '• E-mail de contato: {email_cliente}',
  '• Apólice nº: {apolice}',
  '• Vigência: {vigencia}',
  '• Ramo / Cobertura: {ramo} — {cobertura}',
  '• {placa_ou_risco}',
  '• Data da Ocorrência: {data_ocorrencia}',
  '{linha_estimativa}',
  '{linha_descricao}',
  '• Formulário Vinculado: {formulario}',
  '• Pasta Digital (Drive): {pasta_drive}',
  '',
  'Checklist de Documentos Obrigatórios:',
  '{checklist}',
  '',
  'Prazo de retorno/acompanhamento configurado: {sla_dias} dias corridos.',
  '',
  '{assinatura}',
].join('\n');

export const DEFAULT_EML_PATTERN_CONFIG: EmlPatternConfig = {
  fromName: 'Dilamar Corretora de Seguros',
  fromEmail: '',
  defaultCc: '',
  replyTo: '',
  markAsUnsentDraft: true,
  bodyFormat: 'plain',
  fileNamePattern: 'Abertura_{protocolo}_Outlook2019.eml',
  signature: 'Atenciosamente,\nDilamar Corretora de Seguros',

  openingSubjectTemplate: '{segurado} - {seguradora} - {cobertura} - {data_ocorrencia}',
  openingBodyTemplate: [
    'Prezados,',
    '',
    'Solicitamos a abertura e protocolo de sinistro conforme os dados abaixo:',
    '',
    '{linha_segurado}',
    '{linha_telefone}',
    '{linha_whatsapp}',
    '',
    '{linha_apolice}',
    '{linha_cobertura}',
    '',
    '{linha_data_ocorrencia}',
    '{linha_relato}',
    '',
    '{assinatura}',
  ].join('\n'),

  slaFollowupSubjectTemplate:
    'Cobrança de retorno / Posição de sinistro — {protocolo} | {segurado}',
  slaFollowupBodyTemplate: [
    'Prezados ({seguradora}),',
    '',
    'Solicitamos atualização e posicionamento referente ao processo de sinistro abaixo:',
    '',
    '• Protocolo Corretora: {protocolo}',
    '• Sinistro Seguradora: {numero_sinistro}',
    '• Segurado: {segurado} (CPF/CNPJ: {cpf_cnpj})',
    '• Apólice: {apolice} ({ramo} — {cobertura})',
    '• Data da Ocorrência: {data_ocorrencia}',
    '• Etapa Atual: {etapa}',
    '',
    'Aguardamos retorno com a posição atualizada, número de sinistro da companhia ou eventuais pendências.',
    '',
    '{assinatura}',
  ].join('\n'),

  complementaryDocsSubjectTemplate:
    'Envio de documentos complementares — {protocolo} | {segurado}',
  complementaryDocsBodyTemplate: [
    'Prezados ({seguradora}),',
    '',
    'Encaminhamos os documentos complementares referentes ao sinistro abaixo para análise e prosseguimento:',
    '',
    '• Protocolo Corretora: {protocolo}',
    '• Segurado: {segurado}',
    '• Apólice: {apolice} ({ramo} — {cobertura})',
    '• Documentos conferidos até o momento: {documentos_recebidos}',
    '',
    'Por gentileza, confirmar o recebimento e informar o próximo prazo de retorno.',
    '',
    '{assinatura}',
  ].join('\n'),

  clientPendingDocsSubjectTemplate:
    'Documentos pendentes para andamento do sinistro {protocolo}',
  clientPendingDocsBodyTemplate: [
    'Olá {segurado},',
    '',
    'Para darmos continuidade à análise do seu sinistro ({seguradora} — {cobertura}, protocolo {protocolo}), precisamos que nos envie os itens abaixo:',
    '',
    '{documentos_pendentes}',
    '',
    'Você pode responder diretamente a este e-mail com os anexos ou enviar pelo nosso WhatsApp de sinistros.',
    '',
    '{assinatura}',
  ].join('\n'),

  customSubjectTemplate: 'Sinistro {protocolo} — {segurado} ({seguradora})',
  customBodyTemplate: [
    'Prezados,',
    '',
    'Referente ao sinistro {protocolo} ({segurado} — Apólice {apolice}):',
    '',
    '',
    '{assinatura}',
  ].join('\n'),
};

export interface EmlTemplateVariableInfo {
  token: string;
  label: string;
  example: string;
}

export const EML_TEMPLATE_VARIABLES: EmlTemplateVariableInfo[] = [
  { token: '{protocolo}', label: 'Protocolo interno', example: 'SIN-2026-0042' },
  { token: '{numero_sinistro}', label: 'Nº Sinistro Cia', example: '5531-2026-009841' },
  { token: '{segurado}', label: 'Nome do segurado', example: 'Mariana Azevedo Costa' },
  { token: '{cpf_cnpj}', label: 'CPF / CNPJ', example: '123.456.789-00' },
  { token: '{telefone}', label: 'Telefone principal', example: '(46) 99912-3456' },
  { token: '{email_cliente}', label: 'E-mail de contato', example: 'cliente@exemplo.com.br' },
  { token: '{seguradora}', label: 'Seguradora', example: 'Porto Seguro' },
  { token: '{apolice}', label: 'Nº da apólice', example: '0531-2026-88412' },
  { token: '{vigencia}', label: 'Vigência da apólice', example: '01/01/2026 a 01/01/2027' },
  { token: '{ramo}', label: 'Ramo', example: 'Auto' },
  { token: '{cobertura}', label: 'Cobertura / Evento', example: 'Vendaval' },
  {
    token: '{cobertura_apolice}',
    label: 'Cobertura oficial da apólice',
    example: 'Vendaval, Furacão, Ciclone, Tornado e Granizo',
  },
  { token: '{placa}', label: 'Placa do veículo', example: 'ABC-1D23' },
  { token: '{modelo_veiculo}', label: 'Marca / Modelo do veículo', example: 'VW T-Cross 2023' },
  { token: '{horario_ocorrencia}', label: 'Horário do acidente', example: '14:30' },
  { token: '{local_acidente}', label: 'Local / Cidade do acidente', example: 'Av. Júlio Assis Cavalheiro, Francisco Beltrão/PR' },
  { token: '{danos_identificados}', label: 'Danos identificados (Auto)', example: 'Para-choque dianteiro e farol direito' },
  { token: '{condutor}', label: 'Condutor no acidente', example: 'Próprio segurado' },
  { token: '{terceiro_resumo}', label: 'Veículo(s) terceiro(s) (Auto)', example: 'Fiat Argo / Placa XYZ9A88' },
  { token: '{oficina_segurado}', label: 'Oficina indicada (Segurado)', example: 'Auto Center Beltrão — (46) 3524-1100' },
  { token: '{oficinas_terceiros}', label: 'Oficina(s) indicada(s) (Terceiros)', example: 'Terceiro 1 (XYZ9A88): Funilaria Express' },
  { token: '{linha_oficinas}', label: 'Bloco Oficinas Indicadas (auto)', example: '• Oficina Indicada (Segurado): Auto Center Beltrão' },
  { token: '{declaracao_auto}', label: 'Declaração de Sinistro Auto', example: 'DECLARAÇÃO DE SINISTRO AUTOMOTIVO...' },
  { token: '{local_risco}', label: 'Local do risco', example: 'Rua Exemplo, 100 - Centro' },
  { token: '{placa_ou_risco}', label: 'Linha placa ou local', example: 'Placa do Veículo: ABC-1D23' },
  { token: '{data_ocorrencia}', label: 'Data da ocorrência', example: '15/11/2026' },
  { token: '{estimativa_prejuizo}', label: 'Estimativa de prejuízo', example: 'R$ 8.500,00' },
  { token: '{descricao_fato}', label: 'Descrição do ocorrido', example: 'Colisão traseira em via urbana' },
  { token: '{formulario}', label: 'Formulário PDF vinculado', example: 'Aviso de Sinistro Auto' },
  { token: '{pasta_drive}', label: 'Pasta no Google Drive', example: 'Sinistros/Mariana/Auto' },
  { token: '{checklist}', label: 'Checklist de documentos', example: '1. [OK] CRLV...' },
  { token: '{documentos_recebidos}', label: 'Docs já recebidos', example: 'CRLV, CNH' },
  { token: '{documentos_pendentes}', label: 'Docs pendentes', example: '- Boletim de Ocorrência' },
  { token: '{sla_dias}', label: 'Prazo SLA (dias)', example: '5' },
  { token: '{etapa}', label: 'Etapa atual', example: 'Comunicado a cia' },
  { token: '{linha_segurado}', label: 'Linha Segurado (auto)', example: '• Segurado: Mariana Azevedo' },
  { token: '{linha_telefone}', label: 'Linha Telefone (auto)', example: '• Telefone: (46) 99912-3456' },
  { token: '{linha_apolice}', label: 'Linha Apólice (auto)', example: '• Apólice nº: 0531-2026-88412' },
  { token: '{linha_cobertura}', label: 'Linha Cobertura (auto)', example: '• Cobertura: Vendaval' },
  { token: '{linha_data_ocorrencia}', label: 'Linha Data (auto)', example: '• Data da Ocorrência: 15/11/2026' },
  { token: '{linha_relato}', label: 'Linha Relato (auto)', example: '• Relato: Destelhamento parcial...' },
  { token: '{assinatura}', label: 'Assinatura configurada', example: 'Atenciosamente,\nDilamar...' },
];

export function formatDateBrSafe(ymd?: string | null): string {
  if (!ymd) return '—';
  const clean = ymd.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function normalizeEmlPatternConfig(
  saved?: Partial<EmlPatternConfig> | null
): EmlPatternConfig {
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_EML_PATTERN_CONFIG };
  const pick = (val: unknown, fallback: string) =>
    typeof val === 'string' && val.trim().length > 0 ? val : fallback;
  const pickOptional = (val: unknown, fallback: string) =>
    typeof val === 'string' ? val : fallback;
  const normalizeTpl = (val: string) => val.replace(/\r\n/g, '\n').trim();

  const rawOpeningSubject = pick(
    saved.openingSubjectTemplate,
    DEFAULT_EML_PATTERN_CONFIG.openingSubjectTemplate
  );
  const normRawSubject = normalizeTpl(rawOpeningSubject);
  const isLegacyOpeningSubject =
    normRawSubject === normalizeTpl(LEGACY_DEFAULT_OPENING_SUBJECT) ||
    normRawSubject === '{segurado} - {ramo} - {cobertura} - {data_ocorrencia}';
  const openingSubjectTemplate = isLegacyOpeningSubject
    ? DEFAULT_EML_PATTERN_CONFIG.openingSubjectTemplate
    : rawOpeningSubject;

  const rawOpeningBody = pick(
    saved.openingBodyTemplate,
    DEFAULT_EML_PATTERN_CONFIG.openingBodyTemplate
  );
  const normRawBody = normalizeTpl(rawOpeningBody);
  const isLegacyOpeningBody =
    normRawBody === normalizeTpl(LEGACY_DEFAULT_OPENING_BODY) ||
    (normRawBody.includes('Checklist de Documentos Obrigatórios:') &&
      normRawBody.includes('Prazo de retorno/acompanhamento configurado:') &&
      normRawBody.includes('Formulário Vinculado:'));
  const openingBodyTemplate = isLegacyOpeningBody
    ? DEFAULT_EML_PATTERN_CONFIG.openingBodyTemplate
    : rawOpeningBody;

  return {
    fromName: pickOptional(saved.fromName, DEFAULT_EML_PATTERN_CONFIG.fromName),
    fromEmail: pickOptional(saved.fromEmail, DEFAULT_EML_PATTERN_CONFIG.fromEmail),
    defaultCc: pickOptional(saved.defaultCc, DEFAULT_EML_PATTERN_CONFIG.defaultCc),
    replyTo: pickOptional(saved.replyTo, DEFAULT_EML_PATTERN_CONFIG.replyTo),
    markAsUnsentDraft:
      typeof saved.markAsUnsentDraft === 'boolean'
        ? saved.markAsUnsentDraft
        : DEFAULT_EML_PATTERN_CONFIG.markAsUnsentDraft,
    bodyFormat:
      saved.bodyFormat === 'html' || saved.bodyFormat === 'plain'
        ? saved.bodyFormat
        : DEFAULT_EML_PATTERN_CONFIG.bodyFormat,
    fileNamePattern: pick(saved.fileNamePattern, DEFAULT_EML_PATTERN_CONFIG.fileNamePattern),
    signature: pickOptional(saved.signature, DEFAULT_EML_PATTERN_CONFIG.signature),
    openingSubjectTemplate,
    openingBodyTemplate,
    slaFollowupSubjectTemplate: pick(
      saved.slaFollowupSubjectTemplate,
      DEFAULT_EML_PATTERN_CONFIG.slaFollowupSubjectTemplate
    ),
    slaFollowupBodyTemplate: pick(
      saved.slaFollowupBodyTemplate,
      DEFAULT_EML_PATTERN_CONFIG.slaFollowupBodyTemplate
    ),
    complementaryDocsSubjectTemplate: pick(
      saved.complementaryDocsSubjectTemplate,
      DEFAULT_EML_PATTERN_CONFIG.complementaryDocsSubjectTemplate
    ),
    complementaryDocsBodyTemplate: pick(
      saved.complementaryDocsBodyTemplate,
      DEFAULT_EML_PATTERN_CONFIG.complementaryDocsBodyTemplate
    ),
    clientPendingDocsSubjectTemplate: pick(
      saved.clientPendingDocsSubjectTemplate,
      DEFAULT_EML_PATTERN_CONFIG.clientPendingDocsSubjectTemplate
    ),
    clientPendingDocsBodyTemplate: pick(
      saved.clientPendingDocsBodyTemplate,
      DEFAULT_EML_PATTERN_CONFIG.clientPendingDocsBodyTemplate
    ),
    customSubjectTemplate: pick(
      saved.customSubjectTemplate,
      DEFAULT_EML_PATTERN_CONFIG.customSubjectTemplate
    ),
    customBodyTemplate: pick(
      saved.customBodyTemplate,
      DEFAULT_EML_PATTERN_CONFIG.customBodyTemplate
    ),
  };
}

const OPTIONAL_ONLY_TOKENS = new Set([
  '{linha_segurado}',
  '{linha_telefone}',
  '{linha_whatsapp}',
  '{linha_apolice}',
  '{linha_cobertura}',
  '{linha_data_ocorrencia}',
  '{linha_relato}',
  '{linha_oficinas}',
  '{linha_estimativa}',
  '{linha_descricao}',
]);

function normalizeCompareText(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePhoneDigitsForCompare(phone: string | undefined | null): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
}

function isPlaceholderValue(value: string | undefined | null): boolean {
  const norm = normalizeCompareText(value);
  if (!norm) return true;
  return (
    norm === 'a confirmar' ||
    norm === 'a complementar' ||
    norm === 'a definir' ||
    norm === 'nao informado' ||
    norm === 'nao informada' ||
    norm === 'cpf/cnpj a confirmar' ||
    norm === 'em emissao' ||
    norm === '—' ||
    norm === '-'
  );
}

function isSelfWhatsappRelation(relation: string | undefined | null): boolean {
  const norm = normalizeCompareText(relation);
  return (
    norm === 'proprio segurado' ||
    norm === 'propria segurada' ||
    norm === 'segurado' ||
    norm === 'segurada' ||
    norm === 'titular'
  );
}

function isSamePhoneNumber(a: string, b: string): boolean {
  const da = normalizePhoneDigitsForCompare(a);
  const db = normalizePhoneDigitsForCompare(b);
  if (!da || !db) return false;
  if (da === db) return true;
  if (da.length >= 8 && db.length >= 8) {
    return da.endsWith(db) || db.endsWith(da);
  }
  return false;
}

export function interpolateEmlTemplate(
  template: string,
  vars: Record<string, string>
): string {
  const lines = template.replace(/\r\n/g, '\n').split('\n');
  const resolvedLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (OPTIONAL_ONLY_TOKENS.has(trimmed)) {
      const val = (vars[trimmed] ?? '').trim();
      if (!val) continue;
      resolvedLines.push(val);
      continue;
    }

    let replaced = line;
    for (const [token, val] of Object.entries(vars)) {
      if (replaced.includes(token)) {
        replaced = replaced.split(token).join(val);
      }
    }
    resolvedLines.push(replaced);
  }

  return resolvedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function formatEmlFileName(
  pattern: string,
  vars: Record<string, string>,
  fallbackName: string
): string {
  const basePattern = (pattern || '').trim() || fallbackName;
  let resolved = basePattern;
  for (const [token, val] of Object.entries(vars)) {
    if (resolved.includes(token)) {
      resolved = resolved.split(token).join(val || '');
    }
  }
  const sanitized = resolved
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  const finalName = sanitized || fallbackName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return finalName.toLowerCase().endsWith('.eml') ? finalName : `${finalName}.eml`;
}

export interface OpeningEmailBuildInput {
  protocol?: string;
  insurerClaimNumber?: string;
  insurer: string;
  clientName: string;
  clientDocumentId?: string;
  clientPhone?: string;
  whatsappAlias?: string;
  whatsappPhone?: string;
  whatsappRelation?: string;
  clientEmail?: string;
  policyNumber?: string;
  vigenciaStart?: string;
  vigenciaEnd?: string;
  policyType: PolicyType | string;
  coverage: string;
  officialCoverage?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  occurrenceTime?: string;
  occurrenceLocation?: string;
  occurrenceCity?: string;
  identifiedDamages?: string;
  driverSummary?: string;
  thirdPartySummary?: string;
  autoInvolvement?: AutoInvolvement;
  insuredWorkshop?: WorkshopIndication;
  thirdParties?: ThirdPartyInfo[];
  autoDeclarationText?: string;
  includeAutoDeclarationInEmail?: boolean;
  riskAddressText?: string;
  occurrenceDate: string;
  estimatedLoss?: string;
  occurrenceDescription?: string;
  formName?: string;
  driveFolderPreview?: string;
  checklist: ClaimChecklistItem[];
  slaDays: number;
  stage?: string;
}

function formatWorkshopDetail(w?: WorkshopIndication | null): string {
  if (!w?.shopName?.trim()) return '';
  const details = [
    w.city?.trim(),
    w.phone?.trim(),
    w.cnpj?.trim() ? `CNPJ ${w.cnpj.trim()}` : '',
  ].filter(Boolean);
  return details.length > 0 ? `${w.shopName.trim()} (${details.join(' · ')})` : w.shopName.trim();
}

export function buildOpeningEmailVariables(
  input: OpeningEmailBuildInput,
  config: EmlPatternConfig
): Record<string, string> {
  const rawClientName = (input.clientName || '').trim();
  const cleanClientName = isPlaceholderValue(rawClientName) ? '' : rawClientName;

  const rawCpf = (input.clientDocumentId || '').trim();
  const cleanCpf = isPlaceholderValue(rawCpf) ? '' : rawCpf;

  const rawClientPhone = (input.clientPhone || '').trim();
  const cleanClientPhone = isPlaceholderValue(rawClientPhone) ? '' : rawClientPhone;

  const rawWaPhone = (input.whatsappPhone || '').trim();
  const cleanWaPhone = isPlaceholderValue(rawWaPhone) ? '' : rawWaPhone;

  const rawWaAlias = (input.whatsappAlias || '').trim();
  const cleanWaAlias = isPlaceholderValue(rawWaAlias) ? '' : rawWaAlias;

  const rawWaRelation = (input.whatsappRelation || '').trim();
  const cleanWaRelation = isPlaceholderValue(rawWaRelation) ? '' : rawWaRelation;

  const primaryPhoneClean = cleanClientPhone || cleanWaPhone;
  const primaryPhone = primaryPhoneClean || 'Não informado';

  const samePhoneAsClient = Boolean(
    cleanWaPhone && primaryPhoneClean && isSamePhoneNumber(cleanWaPhone, primaryPhoneClean)
  );
  const normClientName = normalizeCompareText(cleanClientName);
  const normWaAlias = normalizeCompareText(cleanWaAlias);
  const sameNameAsClient = Boolean(
    normWaAlias &&
      normClientName &&
      (normWaAlias === normClientName ||
        normClientName.includes(normWaAlias) ||
        normWaAlias.includes(normClientName))
  );
  const selfRelation = isSelfWhatsappRelation(cleanWaRelation);

  // Show WhatsApp contact line ONLY when it's a genuinely distinct phone or non-self third-party contact
  const hasDistinctWaPhone = Boolean(cleanWaPhone && primaryPhoneClean && !samePhoneAsClient);
  const hasDistinctWaPerson = Boolean(cleanWaAlias && !selfRelation && !sameNameAsClient);
  const hasDistinctWa = hasDistinctWaPhone || hasDistinctWaPerson;

  const waLine = hasDistinctWa
    ? `• Contato WhatsApp: ${cleanWaAlias || 'Contato'}${
        cleanWaRelation && !selfRelation ? ` (${cleanWaRelation})` : ''
      }${cleanWaPhone && !samePhoneAsClient ? ` — ${cleanWaPhone}` : ''}`
    : '';

  const rawPolicy = (input.policyNumber || '').trim();
  const cleanPolicy = isPlaceholderValue(rawPolicy) ? '' : rawPolicy;

  const rawCoverage = (input.coverage || '').trim();
  const cleanCoverage = isPlaceholderValue(rawCoverage) ? '' : rawCoverage;

  const formattedOccDate = formatDateBrSafe(input.occurrenceDate);
  const cleanOccDate = formattedOccDate && formattedOccDate !== '—' ? formattedOccDate : '';

  const rawDesc = (input.occurrenceDescription || '').trim();
  const cleanDesc = isPlaceholderValue(rawDesc) ? '' : rawDesc;

  const linhaSegurado = cleanClientName
    ? `• Segurado: ${cleanClientName}${cleanCpf ? ` (${cleanCpf})` : ''}`
    : '';
  const linhaTelefone = primaryPhoneClean ? `• Telefone: ${primaryPhoneClean}` : '';
  const linhaApolice = cleanPolicy ? `• Apólice nº: ${cleanPolicy}` : '';
  const linhaCobertura = cleanCoverage ? `• Cobertura: ${cleanCoverage}` : '';
  const linhaDataOcorrencia = cleanOccDate ? `• Data da Ocorrência: ${cleanOccDate}` : '';
  const linhaRelato = cleanDesc ? `• Relato: ${cleanDesc}` : '';

  const docsListText =
    input.checklist.length > 0
      ? input.checklist
          .map((item, i) => `${i + 1}. [${item.received ? 'OK' : 'Pendente'}] ${item.label}`)
          .join('\n')
      : '1. Documentação básica conforme apólice';

  const receivedDocs = input.checklist.filter((i) => i.received).map((i) => i.label);
  const pendingDocs = input.checklist.filter((i) => !i.received).map((i) => i.label);

  const isAuto = input.policyType === 'Auto';
  const plateVal = (input.vehiclePlate || '').trim() || 'A confirmar';
  const modelVal = (input.vehicleModel || '').trim() || 'A confirmar';
  const riskVal = (input.riskAddressText || '').trim() || 'A confirmar';
  const vehicleComposite =
    input.vehicleModel?.trim() && input.vehiclePlate?.trim()
      ? `${input.vehicleModel.trim()} — Placa ${input.vehiclePlate.trim().toUpperCase()}`
      : plateVal;
  const placaOuRisco = isAuto ? `Veículo / Placa: ${vehicleComposite}` : `Local do Risco: ${riskVal}`;

  const occTimeClean = (input.occurrenceTime || '').trim();
  const occLocClean = [input.occurrenceLocation?.trim(), input.occurrenceCity?.trim()]
    .filter(Boolean)
    .join(' - ');
  const damagesClean = (input.identifiedDamages || '').trim();
  const driverClean = (input.driverSummary || '').trim();
  const thirdPartyClean = (input.thirdPartySummary || '').trim();
  const declarationClean = (input.autoDeclarationText || '').trim();

  const includeInsuredShop = !input.autoInvolvement || input.autoInvolvement !== 'terceiro';
  const insuredWorkshopFormatted =
    isAuto && includeInsuredShop ? formatWorkshopDetail(input.insuredWorkshop) : '';

  const activeThirdParties =
    isAuto && (!input.autoInvolvement || input.autoInvolvement !== 'segurado')
      ? input.thirdParties ?? []
      : [];

  const thirdPartyWorkshopEntries = activeThirdParties
    .map((tp, idx) => {
      const formatted = formatWorkshopDetail(tp.workshop);
      if (!formatted) return null;
      const tagParts = [
        activeThirdParties.length > 1 ? `Terceiro ${idx + 1}` : 'Terceiro',
        tp.vehiclePlate?.trim() ? tp.vehiclePlate.trim().toUpperCase() : tp.name?.trim() || '',
      ].filter(Boolean);
      return {
        label: tagParts.join(' — '),
        value: formatted,
      };
    })
    .filter((entry): entry is { label: string; value: string } => Boolean(entry));

  const workshopLines: string[] = [];
  if (insuredWorkshopFormatted) {
    workshopLines.push(`• Oficina Indicada (Segurado): ${insuredWorkshopFormatted}`);
  }
  for (const entry of thirdPartyWorkshopEntries) {
    workshopLines.push(`• Oficina Indicada (${entry.label}): ${entry.value}`);
  }
  const linhaOficinas = workshopLines.join('\n');
  const oficinasTerceirosText = thirdPartyWorkshopEntries
    .map((e) => `${e.label}: ${e.value}`)
    .join('; ');

  const estLoss = (input.estimatedLoss || '').trim();
  const cleanEstLoss = isPlaceholderValue(estLoss) ? '' : estLoss;

  return {
    '{protocolo}': (input.protocol || '').trim() || 'SIN-NOVO',
    '{numero_sinistro}': (input.insurerClaimNumber || '').trim() || 'Em emissão',
    '{segurado}': cleanClientName || 'Cliente',
    '{cpf_cnpj}': cleanCpf || 'CPF/CNPJ a confirmar',
    '{telefone}': primaryPhone,
    '{linha_segurado}': linhaSegurado,
    '{linha_telefone}': linhaTelefone,
    '{linha_whatsapp}': waLine,
    '{linha_apolice}': linhaApolice,
    '{linha_cobertura}': linhaCobertura,
    '{linha_data_ocorrencia}': linhaDataOcorrencia,
    '{linha_relato}': linhaRelato,
    '{linha_oficinas}': linhaOficinas,
    '{oficina_segurado}': insuredWorkshopFormatted || 'Não informada',
    '{oficinas_terceiros}': oficinasTerceirosText || 'Não informada',
    '{email_cliente}': (input.clientEmail || '').trim() || 'monteiro@dilamarseguros.com.br',
    '{seguradora}': (input.insurer || '').trim() || 'Seguradora',
    '{apolice}': cleanPolicy || 'A confirmar',
    '{vigencia}': `${formatDateBrSafe(input.vigenciaStart)} a ${formatDateBrSafe(input.vigenciaEnd)}`,
    '{ramo}': String(input.policyType || ''),
    '{cobertura}': cleanCoverage || 'Cobertura',
    '{cobertura_apolice}':
      (input.officialCoverage || input.coverage || '').trim() || 'Cobertura',
    '{placa}': plateVal,
    '{modelo_veiculo}': modelVal,
    '{horario_ocorrencia}': occTimeClean || 'Não informado',
    '{local_acidente}': occLocClean || 'Não informado',
    '{danos_identificados}': damagesClean || 'Não informados',
    '{condutor}': driverClean || 'Próprio segurado',
    '{terceiro_resumo}': thirdPartyClean || 'Não houve envolvimento de veículo terceiro',
    '{declaracao_auto}': declarationClean,
    '{local_risco}': riskVal,
    '{placa_ou_risco}': placaOuRisco,
    '{data_ocorrencia}': formattedOccDate,
    '{estimativa_prejuizo}': cleanEstLoss || 'Não informada',
    '{linha_estimativa}': cleanEstLoss ? `• Estimativa de Prejuízos: ${cleanEstLoss}` : '',
    '{descricao_fato}': cleanDesc || 'Sem relato adicional.',
    '{linha_descricao}': cleanDesc ? `• Descrição do Fato: ${cleanDesc}` : '',
    '{formulario}': (input.formName || '').trim() || 'Aviso de Sinistro Padrão',
    '{pasta_drive}': (input.driveFolderPreview || '').trim() || 'Sinistros/',
    '{checklist}': docsListText,
    '{documentos_recebidos}': receivedDocs.length > 0 ? receivedDocs.join(', ') : 'Nenhum marcado ainda',
    '{documentos_pendentes}':
      pendingDocs.length > 0
        ? pendingDocs.map((d) => `- ${d}`).join('\n')
        : '- Documentação complementar solicitada pela seguradora',
    '{sla_dias}': String(input.slaDays ?? 5),
    '{etapa}': (input.stage || '').trim() || 'Comunicado a cia',
    '{assinatura}': config.signature || '',
  };
}

export function buildOpeningEmailFromConfig(
  input: OpeningEmailBuildInput,
  config: EmlPatternConfig
): { subject: string; body: string; fileName: string } {
  const vars = buildOpeningEmailVariables(input, config);
  const subject = interpolateEmlTemplate(config.openingSubjectTemplate, vars)
    .replace(/\s*-\s*—\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  let bodyTemplate = config.openingBodyTemplate;

  const hasWorkshopLines = Boolean(vars['{linha_oficinas}']?.trim());
  const templateHasWorkshopToken =
    bodyTemplate.includes('{linha_oficinas}') ||
    bodyTemplate.includes('{oficina_segurado}') ||
    bodyTemplate.includes('{oficinas_terceiros}');
  if (hasWorkshopLines && !templateHasWorkshopToken) {
    if (bodyTemplate.includes('{linha_relato}')) {
      bodyTemplate = bodyTemplate.replace('{linha_relato}', '{linha_relato}\n\n{linha_oficinas}');
    } else if (bodyTemplate.includes('{assinatura}')) {
      bodyTemplate = bodyTemplate.replace('{assinatura}', '{linha_oficinas}\n\n{assinatura}');
    } else {
      bodyTemplate = `${bodyTemplate}\n\n{linha_oficinas}`;
    }
  }

  const shouldInjectDeclaration =
    Boolean(input.includeAutoDeclarationInEmail) &&
    Boolean(input.autoDeclarationText?.trim()) &&
    !bodyTemplate.includes('{declaracao_auto}');

  if (shouldInjectDeclaration) {
    const declBlock = `\n\n----------------------------------------\n{declaracao_auto}\n----------------------------------------\n\n`;
    if (bodyTemplate.includes('{assinatura}')) {
      bodyTemplate = bodyTemplate.replace('{assinatura}', `${declBlock}{assinatura}`);
    } else {
      bodyTemplate = `${bodyTemplate}${declBlock}`;
    }
  }

  const body = interpolateEmlTemplate(bodyTemplate, vars);
  const fileName = formatEmlFileName(
    config.fileNamePattern,
    vars,
    `Abertura_${vars['{protocolo}']}_Outlook2019.eml`
  );
  return { subject, body, fileName };
}

export function buildClaimRecordVariables(
  claim: ClaimRecord,
  config: EmlPatternConfig
): Record<string, string> {
  const riskAddr = claim.riskAddress
    ? [
        claim.riskAddress.logradouro,
        claim.riskAddress.numero,
        claim.riskAddress.bairro,
        [claim.riskAddress.cidade, claim.riskAddress.estado].filter(Boolean).join('/'),
      ]
        .filter(Boolean)
        .join(' - ')
    : '';

  const allThirds = normalizeThirdPartiesList(claim.thirdParties, claim.thirdPartyInfo);

  return buildOpeningEmailVariables(
    {
      protocol: claim.protocol,
      insurerClaimNumber: claim.insurerClaimNumber,
      insurer: claim.insurer,
      clientName: claim.clientName,
      clientDocumentId: claim.clientDocumentId,
      clientPhone: claim.clientPhone,
      whatsappAlias: claim.whatsappAlias,
      whatsappPhone: claim.whatsappPhone,
      whatsappRelation: claim.whatsappContactRelation,
      clientEmail: claim.clientEmail,
      policyNumber: claim.policyNumber,
      vigenciaStart: claim.policyVigenciaStart,
      vigenciaEnd: claim.policyVigenciaEnd,
      policyType: claim.policyType,
      coverage: getClaimDisplayCoverage(claim),
      officialCoverage: claim.coverage,
      vehiclePlate: claim.vehiclePlate,
      vehicleModel: claim.vehicleModel,
      occurrenceTime: claim.occurrenceTime,
      occurrenceLocation: claim.occurrenceLocation,
      occurrenceCity: claim.occurrenceCity,
      identifiedDamages: claim.identifiedDamages,
      autoInvolvement: claim.autoInvolvement,
      insuredWorkshop: claim.insuredWorkshop,
      thirdParties: allThirds,
      thirdPartySummary: formatThirdPartiesSummary(claim.autoInvolvement, allThirds),
      autoDeclarationText: claim.autoDeclaration?.renderedText,
      riskAddressText: riskAddr,
      occurrenceDate: claim.occurrenceDate,
      estimatedLoss: claim.estimatedLoss,
      occurrenceDescription: claim.occurrenceDescription,
      formName: 'Aviso de Sinistro',
      driveFolderPreview: claim.driveFolderPath,
      checklist: claim.checklist,
      slaDays: claim.slaDays,
      stage: claim.stage,
    },
    config
  );
}

export type ClaimEmlTemplateKind =
  | 'sla_followup'
  | 'complementary_docs'
  | 'client_pending_docs'
  | 'custom';

export function buildClaimTabEmailFromConfig(
  kind: ClaimEmlTemplateKind,
  claim: ClaimRecord,
  fallbackInsurerEmail: string | undefined,
  config: EmlPatternConfig
): { to: string; subject: string; body: string; fileName: string } {
  const insurerTo = claim.emailRecipient || fallbackInsurerEmail || DEFAULT_CLAIM_OPENING_EMAIL;
  const vars = buildClaimRecordVariables(claim, config);

  let subjectTpl = config.customSubjectTemplate;
  let bodyTpl = config.customBodyTemplate;
  let to = insurerTo || claim.clientEmail || '';

  if (kind === 'sla_followup') {
    subjectTpl = config.slaFollowupSubjectTemplate;
    bodyTpl = config.slaFollowupBodyTemplate;
    to = insurerTo;
  } else if (kind === 'complementary_docs') {
    subjectTpl = config.complementaryDocsSubjectTemplate;
    bodyTpl = config.complementaryDocsBodyTemplate;
    to = insurerTo;
  } else if (kind === 'client_pending_docs') {
    subjectTpl = config.clientPendingDocsSubjectTemplate;
    bodyTpl = config.clientPendingDocsBodyTemplate;
    to = claim.clientEmail || '';
  }

  return {
    to,
    subject: interpolateEmlTemplate(subjectTpl, vars),
    body: interpolateEmlTemplate(bodyTpl, vars),
    fileName: formatEmlFileName(
      config.fileNamePattern,
      vars,
      `Sinistro_${claim.protocol}_Outlook2019.eml`
    ),
  };
}
