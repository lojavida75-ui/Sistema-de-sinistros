import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import type {
  AutoDeclarationInvolvementScope,
  AutoDeclarationProfile,
  AutoDriverInfo,
  AutoInvolvement,
  ThirdPartyInfo,
} from '../types/claims';
import { formatDateBR } from './storage';

export interface AutoDeclarationVariableInfo {
  token: string;
  label: string;
  example: string;
}

export const AUTO_DECLARATION_VARIABLES: AutoDeclarationVariableInfo[] = [
  { token: '[NOME DO SEGURADO]', label: 'Nome do segurado', example: 'João Carlos da Silva' },
  { token: '[CPF]', label: 'CPF / CNPJ do segurado', example: '123.456.789-00' },
  { token: '[DATA]', label: 'Data do acidente', example: '15/11/2026' },
  { token: '[HORÁRIO]', label: 'Horário do acidente', example: '14:30' },
  {
    token: '[RUA/LOCAL/CIDADE]',
    label: 'Rua / Local / Cidade',
    example: 'Av. Júlio Assis Cavalheiro, 1200 - Francisco Beltrão/PR',
  },
  {
    token: '[MARCA/MODELO/PLACA]',
    label: 'Veículo segurado (Marca/Modelo/Placa)',
    example: 'VW T-Cross Highline 2023 - Placa ABC1D23',
  },
  { token: '[MODELO]', label: 'Marca / Modelo do veículo', example: 'VW T-Cross Highline 2023' },
  { token: '[PLACA]', label: 'Placa do veículo', example: 'ABC1D23' },
  {
    token: '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]',
    label: 'Descrição do ocorrido',
    example: 'Trafegava pela via preferencial quando...',
  },
  {
    token: '[MARCA/MODELO/PLACA/NOME DO PROPRIETÁRIO, SE HOUVER]',
    label: 'Veículo terceiro',
    example: 'Fiat Argo 2022 · Placa XYZ9A88 · Proprietário: Marcos Lima',
  },
  {
    token: '[DESCREVER OS DANOS]',
    label: 'Danos identificados',
    example: 'Para-choque dianteiro, farol direito e capô amassado',
  },
  {
    token: '[CONDUTOR]',
    label: 'Condutor no momento do acidente',
    example: 'Ana Paula Silva (CPF 987.654.321-00 · CNH 04589123400 · Cônjuge)',
  },
  { token: '[CIDADE]', label: 'Cidade (assinatura)', example: 'Francisco Beltrão/PR' },
  { token: '[DATA_HOJE]', label: 'Data atual (emissão)', example: '01/12/2026' },
  { token: '[APÓLICE]', label: 'Nº da apólice', example: '0531-2026-88412' },
  { token: '[SEGURADORA]', label: 'Seguradora', example: 'Porto Seguro' },
];

export const STANDARD_AUTO_DECLARATION_TEMPLATE = [
  'DECLARAÇÃO DE SINISTRO AUTOMOTIVO',
  'Eu, [NOME DO SEGURADO], CPF [CPF], declaro que no dia [DATA], por volta das [HORÁRIO], na [RUA/LOCAL/CIDADE], ocorreu um acidente envolvendo o veículo [MARCA/MODELO/PLACA].',
  'Descrição do ocorrido:',
  '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]',
  'Veículo terceiro: [MARCA/MODELO/PLACA/NOME DO PROPRIETÁRIO, SE HOUVER].',
  'Danos identificados: [DESCREVER OS DANOS].',
  'Declaro que as informações acima são verdadeiras.',
  '[CIDADE], [DATA].',
  'Assinatura: __________________________',
  'Nome: [NOME DO SEGURADO]',
].join('\n');

export const BUILT_IN_AUTO_DECLARATION_PROFILES: AutoDeclarationProfile[] = [
  {
    id: 'auto-decl-padrao',
    name: 'Padrão Sinistro Automotivo (Oficial)',
    description:
      'Modelo padrão da corretora para abertura de sinistro Auto com dados do segurado, veículo, relato, terceiro e danos.',
    insurer: '',
    involvementScope: 'all',
    templateText: STANDARD_AUTO_DECLARATION_TEMPLATE,
    noThirdPartyFallbackText: 'Não houve envolvimento de veículo terceiro',
    isDefault: true,
    isBuiltIn: true,
  },
  {
    id: 'auto-decl-condutor-terceiro',
    name: 'Condutor Diferente do Segurado',
    description:
      'Modelo para quando o veículo segurado era conduzido por outra pessoa no momento do acidente.',
    insurer: '',
    involvementScope: 'all',
    templateText: [
      'DECLARAÇÃO DE SINISTRO AUTOMOTIVO',
      'Eu, [NOME DO SEGURADO], CPF [CPF], declaro que no dia [DATA], por volta das [HORÁRIO], na [RUA/LOCAL/CIDADE], ocorreu um acidente envolvendo o veículo [MARCA/MODELO/PLACA].',
      'Condutor no momento do acidente: [CONDUTOR].',
      'Descrição do ocorrido:',
      '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]',
      'Veículo terceiro: [MARCA/MODELO/PLACA/NOME DO PROPRIETÁRIO, SE HOUVER].',
      'Danos identificados: [DESCREVER OS DANOS].',
      'Declaro que as informações acima são verdadeiras.',
      '[CIDADE], [DATA].',
      'Assinatura: __________________________',
      'Nome: [NOME DO SEGURADO]',
    ].join('\n'),
    noThirdPartyFallbackText: 'Não houve envolvimento de veículo terceiro',
    isDefault: false,
    isBuiltIn: true,
  },
  {
    id: 'auto-decl-terceiro-rcfv',
    name: 'Terceiro Exclusivo (RCF-V)',
    description:
      'Declaração voltada para acionamento de Responsabilidade Civil Facultativa (danos a terceiro) com autorização de atendimento.',
    insurer: '',
    involvementScope: 'terceiro',
    templateText: [
      'DECLARAÇÃO DE SINISTRO AUTOMOTIVO — TERCEIRO (RCF-V)',
      'Eu, [NOME DO SEGURADO], CPF [CPF], segurado pela [SEGURADORA] (Apólice nº [APÓLICE]), declaro que no dia [DATA], por volta das [HORÁRIO], na [RUA/LOCAL/CIDADE], ocorreu um acidente envolvendo o veículo [MARCA/MODELO/PLACA] e o veículo terceiro identificado abaixo.',
      'Condutor no momento do acidente: [CONDUTOR].',
      'Descrição do ocorrido:',
      '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]',
      'Veículo terceiro: [MARCA/MODELO/PLACA/NOME DO PROPRIETÁRIO, SE HOUVER].',
      'Danos identificados: [DESCREVER OS DANOS].',
      'Reconheço o envolvimento no evento acima e solicito a abertura de atendimento ao terceiro pela cobertura RCF-V, declarando que as informações acima são verdadeiras.',
      '[CIDADE], [DATA].',
      'Assinatura: __________________________',
      'Nome: [NOME DO SEGURADO]',
    ].join('\n'),
    noThirdPartyFallbackText: 'A informar dados completos do terceiro',
    isDefault: false,
    isBuiltIn: true,
  },
  {
    id: 'auto-decl-roubo-furto',
    name: 'Roubo / Furto de Veículo',
    description: 'Declaração específica para comunicação de roubo ou furto do veículo segurado.',
    insurer: '',
    involvementScope: 'segurado',
    templateText: [
      'DECLARAÇÃO DE SINISTRO AUTOMOTIVO — ROUBO / FURTO',
      'Eu, [NOME DO SEGURADO], CPF [CPF], declaro que no dia [DATA], por volta das [HORÁRIO], na [RUA/LOCAL/CIDADE], ocorreu o roubo/furto do veículo [MARCA/MODELO/PLACA] (Apólice nº [APÓLICE] — [SEGURADORA]).',
      'Condutor / responsável no momento do fato: [CONDUTOR].',
      'Descrição do ocorrido:',
      '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]',
      'Situação / bens e danos identificados: [DESCREVER OS DANOS].',
      'Declaro que as informações acima são verdadeiras e que o Boletim de Ocorrência correspondente acompanha este aviso.',
      '[CIDADE], [DATA].',
      'Assinatura: __________________________',
      'Nome: [NOME DO SEGURADO]',
    ].join('\n'),
    noThirdPartyFallbackText: 'Não se aplica',
    isDefault: false,
    isBuiltIn: true,
  },
  {
    id: 'auto-decl-vidros',
    name: 'Vidros / Faróis / Retrovisores',
    description: 'Declaração enxuta para acionamento da cobertura de vidros, faróis ou retrovisores.',
    insurer: '',
    involvementScope: 'segurado',
    templateText: [
      'DECLARAÇÃO DE SINISTRO AUTOMOTIVO — VIDROS / FARÓIS / RETROVISORES',
      'Eu, [NOME DO SEGURADO], CPF [CPF], declaro que no dia [DATA], por volta das [HORÁRIO], na [RUA/LOCAL/CIDADE], ocorreu avaria em vidro/farol/retrovisor do veículo [MARCA/MODELO/PLACA].',
      'Descrição do ocorrido:',
      '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]',
      'Danos identificados: [DESCREVER OS DANOS].',
      'Declaro que as informações acima são verdadeiras.',
      '[CIDADE], [DATA].',
      'Assinatura: __________________________',
      'Nome: [NOME DO SEGURADO]',
    ].join('\n'),
    noThirdPartyFallbackText: 'Não houve envolvimento de veículo terceiro',
    isDefault: false,
    isBuiltIn: true,
  },
];

export interface AutoDeclarationRenderInput {
  clientName?: string;
  clientDocumentId?: string;
  occurrenceDate?: string; // YYYY-MM-DD or DD/MM/YYYY
  occurrenceTime?: string; // HH:mm
  occurrenceLocation?: string;
  occurrenceCity?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  occurrenceDescription?: string;
  identifiedDamages?: string;
  autoInvolvement?: AutoInvolvement;
  thirdPartyInfo?: ThirdPartyInfo;
  thirdParties?: ThirdPartyInfo[];
  driverInfo?: AutoDriverInfo;
  policyNumber?: string;
  insurer?: string;
}

function normalizeStr(v?: string | null): string {
  return (v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function formatVehicleSummary(model?: string, plate?: string): string {
  const cleanModel = (model ?? '').trim();
  const cleanPlate = (plate ?? '').trim().toUpperCase();
  if (cleanModel && cleanPlate) return `${cleanModel} / Placa ${cleanPlate}`;
  if (cleanModel) return cleanModel;
  if (cleanPlate) return `Placa ${cleanPlate}`;
  return '';
}

export function formatLocationSummary(location?: string, city?: string): string {
  const loc = (location ?? '').trim();
  const cid = (city ?? '').trim();
  if (loc && cid) {
    if (normalizeStr(loc).includes(normalizeStr(cid.split('/')[0]))) {
      return loc;
    }
    return `${loc}, ${cid}`;
  }
  return loc || cid;
}

export function formatDriverSummary(driverInfo?: AutoDriverInfo, insuredName?: string): string {
  if (!driverInfo || driverInfo.isInsured) {
    return insuredName?.trim() ? `Próprio segurado (${insuredName.trim()})` : 'Próprio segurado';
  }
  const parts: string[] = [];
  if (driverInfo.name?.trim()) parts.push(driverInfo.name.trim());
  if (driverInfo.documentId?.trim()) parts.push(`CPF ${driverInfo.documentId.trim()}`);
  if (driverInfo.cnh?.trim()) parts.push(`CNH ${driverInfo.cnh.trim()}`);
  if (driverInfo.relation?.trim()) parts.push(driverInfo.relation.trim());
  return parts.length > 0 ? parts.join(' · ') : 'Outro condutor (dados pendentes)';
}

export function hasThirdPartyContent(tp?: ThirdPartyInfo | null): boolean {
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

export function normalizeThirdPartiesList(
  thirdParties?: ThirdPartyInfo[] | null,
  legacySingle?: ThirdPartyInfo | null
): ThirdPartyInfo[] {
  if (Array.isArray(thirdParties) && thirdParties.length > 0) {
    return thirdParties.map((tp, idx) => ({
      ...tp,
      id: tp.id || `tp-${idx + 1}`,
    }));
  }
  if (legacySingle && hasThirdPartyContent(legacySingle)) {
    return [{ ...legacySingle, id: legacySingle.id || 'tp-1' }];
  }
  return [];
}

export function formatSingleThirdPartySummary(tp?: ThirdPartyInfo | null): string {
  if (!tp) return '';
  const parts: string[] = [];
  if (tp.vehicleModel?.trim()) parts.push(tp.vehicleModel.trim());
  if (tp.vehiclePlate?.trim()) {
    parts.push(`Placa ${tp.vehiclePlate.trim().toUpperCase()}`);
  }
  if (tp.name?.trim()) {
    parts.push(`Proprietário/Terceiro: ${tp.name.trim()}`);
  }
  if (tp.documentId?.trim()) {
    parts.push(`CPF: ${tp.documentId.trim()}`);
  }
  if (tp.phone?.trim()) {
    parts.push(`Tel: ${tp.phone.trim()}`);
  }
  return parts.join(' / ');
}

export function formatThirdPartiesSummary(
  involvement: AutoInvolvement | undefined,
  thirdParties: ThirdPartyInfo[] | undefined,
  legacySingle?: ThirdPartyInfo,
  fallbackText = 'Não houve envolvimento de veículo terceiro'
): string {
  const list = normalizeThirdPartiesList(thirdParties, legacySingle);
  const filledSummaries = list
    .map((tp) => formatSingleThirdPartySummary(tp))
    .filter((s) => s.length > 0);

  if (!involvement || involvement === 'segurado') {
    if (filledSummaries.length === 0) {
      return fallbackText;
    }
  }

  if (filledSummaries.length === 0) {
    return '[MARCA/MODELO/PLACA/NOME DO PROPRIETÁRIO, SE HOUVER]';
  }
  if (filledSummaries.length === 1) {
    return filledSummaries[0];
  }
  return filledSummaries
    .map((summary, idx) => `Terceiro ${idx + 1}: ${summary}`)
    .join('; ');
}

export function formatThirdPartySummary(
  involvement: AutoInvolvement | undefined,
  thirdPartyInfo: ThirdPartyInfo | undefined,
  fallbackText = 'Não houve envolvimento de veículo terceiro',
  thirdParties?: ThirdPartyInfo[]
): string {
  return formatThirdPartiesSummary(involvement, thirdParties, thirdPartyInfo, fallbackText);
}

function formatDateInputToBr(dateStr?: string): string {
  if (!dateStr?.trim()) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr.trim())) return dateStr.trim();
  const formatted = formatDateBR(dateStr);
  return formatted === '—' ? '' : formatted;
}

export function renderAutoDeclarationText(
  profile: AutoDeclarationProfile,
  input: AutoDeclarationRenderInput
): string {
  const clientName = (input.clientName ?? '').trim() || '[NOME DO SEGURADO]';
  const cpf = (input.clientDocumentId ?? '').trim() || '[CPF]';
  const occDate = formatDateInputToBr(input.occurrenceDate) || '[DATA]';
  const todayBr = new Date().toLocaleDateString('pt-BR');
  const occTime = (input.occurrenceTime ?? '').trim() || '[HORÁRIO]';
  const fullLocation =
    formatLocationSummary(input.occurrenceLocation, input.occurrenceCity) || '[RUA/LOCAL/CIDADE]';
  const city = (input.occurrenceCity ?? '').trim() || '[CIDADE]';
  const vehicleSummary =
    formatVehicleSummary(input.vehicleModel, input.vehiclePlate) || '[MARCA/MODELO/PLACA]';
  const modelOnly = (input.vehicleModel ?? '').trim() || '[MODELO]';
  const plateOnly = (input.vehiclePlate ?? '').trim().toUpperCase() || '[PLACA]';
  const relato =
    (input.occurrenceDescription ?? '').trim() ||
    '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]';
  const thirdPartySummary = formatThirdPartiesSummary(
    input.autoInvolvement,
    input.thirdParties,
    input.thirdPartyInfo,
    profile.noThirdPartyFallbackText || 'Não houve envolvimento de veículo terceiro'
  );
  const damages = (input.identifiedDamages ?? '').trim() || '[DESCREVER OS DANOS]';
  const driverSummary = formatDriverSummary(input.driverInfo, input.clientName);
  const policyNum = (input.policyNumber ?? '').trim() || '[APÓLICE]';
  const insurer = (input.insurer ?? '').trim() || '[SEGURADORA]';

  const templateHasDriverToken = profile.templateText.includes('[CONDUTOR]');
  let text = profile.templateText.replace(/\r\n/g, '\n');

  const replacements: Array<[string, string]> = [
    ['[NOME DO SEGURADO]', clientName],
    ['[CPF]', cpf],
    ['[DATA]', occDate],
    ['[DATA_HOJE]', todayBr],
    ['[HORÁRIO]', occTime],
    ['[HORARIO]', occTime],
    ['[RUA/LOCAL/CIDADE]', fullLocation],
    ['[MARCA/MODELO/PLACA]', vehicleSummary],
    ['[MODELO]', modelOnly],
    ['[PLACA]', plateOnly],
    [
      '[RELATO RESUMIDO DE COMO ACONTECEU O ACIDENTE, SENTIDO DE DESLOCAMENTO, MANOBRAS E PONTO DE IMPACTO.]',
      relato,
    ],
    ['[RELATO]', relato],
    ['[MARCA/MODELO/PLACA/NOME DO PROPRIETÁRIO, SE HOUVER]', thirdPartySummary],
    ['[VEICULO_TERCEIRO]', thirdPartySummary],
    ['[DESCREVER OS DANOS]', damages],
    ['[DANOS]', damages],
    ['[CONDUTOR]', driverSummary],
    ['[CIDADE]', city],
    ['[APÓLICE]', policyNum],
    ['[APOLICE]', policyNum],
    ['[SEGURADORA]', insurer],
  ];

  for (const [token, value] of replacements) {
    if (text.includes(token)) {
      text = text.split(token).join(value);
    }
  }

  // If a different driver was specified and the selected profile does not include [CONDUTOR],
  // insert the driver line right before "Descrição do ocorrido:" so the information is never lost.
  const hasDistinctDriver = Boolean(
    input.driverInfo &&
      !input.driverInfo.isInsured &&
      (input.driverInfo.name?.trim() || input.driverInfo.documentId?.trim() || input.driverInfo.cnh?.trim())
  );
  if (hasDistinctDriver && !templateHasDriverToken) {
    const driverLine = `Condutor no momento do acidente: ${driverSummary}.`;
    const descIdx = text.indexOf('Descrição do ocorrido:');
    if (descIdx !== -1) {
      text = `${text.slice(0, descIdx)}${driverLine}\n${text.slice(descIdx)}`;
    } else {
      const lines = text.split('\n');
      lines.splice(Math.min(2, lines.length), 0, driverLine);
      text = lines.join('\n');
    }
  }

  return text;
}

export function resolveBestAutoDeclarationProfile(params: {
  profiles: AutoDeclarationProfile[];
  preferredProfileId?: string;
  insurer?: string;
  involvement?: AutoInvolvement;
  driverIsDifferent?: boolean;
  coverage?: string;
}): AutoDeclarationProfile {
  const list =
    params.profiles && params.profiles.length > 0
      ? params.profiles
      : BUILT_IN_AUTO_DECLARATION_PROFILES;

  if (params.preferredProfileId) {
    const explicit = list.find((p) => p.id === params.preferredProfileId);
    if (explicit) return explicit;
  }

  const normInsurer = normalizeStr(params.insurer);
  const normCoverage = normalizeStr(params.coverage);

  const matchesScope = (scope: AutoDeclarationInvolvementScope): boolean => {
    if (scope === 'all') return true;
    if (scope === 'segurado') return !params.involvement || params.involvement === 'segurado';
    if (scope === 'terceiro') return params.involvement === 'terceiro';
    if (scope === 'com_terceiro') {
      return params.involvement === 'terceiro' || params.involvement === 'segurado_e_terceiro';
    }
    return true;
  };

  // 1) Insurer-specific profile matching scope
  if (normInsurer) {
    const insurerMatch = list.find(
      (p) =>
        p.insurer &&
        normalizeStr(p.insurer) === normInsurer &&
        matchesScope(p.involvementScope)
    );
    if (insurerMatch) return insurerMatch;

    const anyInsurerMatch = list.find(
      (p) => p.insurer && normalizeStr(p.insurer) === normInsurer
    );
    if (anyInsurerMatch) return anyInsurerMatch;
  }

  // 2) Coverage-specific built-in matches (roubo/furto or vidros)
  if (normCoverage.includes('roubo') || normCoverage.includes('furto')) {
    const rf = list.find((p) => p.id === 'auto-decl-roubo-furto');
    if (rf) return rf;
  }
  if (normCoverage.includes('vidro') || normCoverage.includes('farol') || normCoverage.includes('retrovisor')) {
    const vid = list.find((p) => p.id === 'auto-decl-vidros');
    if (vid) return vid;
  }

  // 3) Involvement-specific match for RCF-V third-party only
  if (params.involvement === 'terceiro') {
    const thirdOnly = list.find(
      (p) => !p.insurer && p.involvementScope === 'terceiro'
    );
    if (thirdOnly) return thirdOnly;
  }

  // 4) Driver is different from insured
  if (params.driverIsDifferent) {
    const driverProfile = list.find((p) => p.id === 'auto-decl-condutor-terceiro');
    if (driverProfile) return driverProfile;
  }

  // 5) Default profile or first profile
  return list.find((p) => p.isDefault) ?? list[0];
}

export function getMissingAutoDeclarationFields(input: AutoDeclarationRenderInput): string[] {
  const missing: string[] = [];
  if (!input.clientName?.trim()) missing.push('Nome do segurado');
  if (!input.clientDocumentId?.trim()) missing.push('CPF');
  if (!input.occurrenceDate?.trim()) missing.push('Data');
  if (!input.occurrenceTime?.trim()) missing.push('Horário');
  if (!input.occurrenceLocation?.trim() && !input.occurrenceCity?.trim()) {
    missing.push('Local / Cidade');
  }
  if (!input.vehicleModel?.trim() && !input.vehiclePlate?.trim()) {
    missing.push('Marca/Modelo ou Placa');
  }
  if (!input.occurrenceDescription?.trim()) missing.push('Descrição do ocorrido');
  if (!input.identifiedDamages?.trim()) missing.push('Danos identificados');
  if (input.driverInfo && !input.driverInfo.isInsured && !input.driverInfo.name?.trim()) {
    missing.push('Nome do condutor');
  }
  if (input.autoInvolvement === 'terceiro' || input.autoInvolvement === 'segurado_e_terceiro') {
    const allThirds = normalizeThirdPartiesList(input.thirdParties, input.thirdPartyInfo);
    const hasAnyFilled = allThirds.some(
      (tp) =>
        Boolean(tp.name?.trim()) ||
        Boolean(tp.vehiclePlate?.trim()) ||
        Boolean(tp.vehicleModel?.trim())
    );
    if (!hasAnyFilled) {
      missing.push('Dados do veículo terceiro');
    }
  }
  return missing;
}

/**
 * Sanitizes strings for WinAnsi encoding used by pdf-lib StandardFonts.
 */
function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, ' - ')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapParagraph(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const clean = sanitizeWinAnsi(text);
  if (!clean.trim()) return [''];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      // Handle exceptionally long single token
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(slice + ch, fontSize) > maxWidth && slice) {
            lines.push(slice);
            slice = ch;
          } else {
            slice += ch;
          }
        }
        current = slice;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface AutoDeclarationPdfMeta {
  protocol?: string;
  insurer?: string;
  policyNumber?: string;
  clientName?: string;
  clientDocumentId?: string;
  vehiclePlate?: string;
}

/**
 * Generates an A4 signature-ready PDF for the Declaração de Sinistro Automotivo.
 */
export async function generateAutoDeclarationPdfBytes(
  declarationText: string,
  meta?: AutoDeclarationPdfMeta
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 pt
  const pageHeight = 841.89;
  const marginX = 54;
  const contentWidth = pageWidth - marginX * 2;
  const bottomMargin = 62;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 54;

  // Quiet corporate header
  page.drawText(sanitizeWinAnsi('DILAMAR CORRETORA DE SEGUROS'), {
    x: marginX,
    y,
    size: 9,
    font: fontBold,
    color: rgb(0.32, 0.38, 0.46),
  });

  const rightMeta = [
    meta?.insurer ? `Seguradora: ${meta.insurer}` : '',
    meta?.policyNumber ? `Apolice: ${meta.policyNumber}` : '',
    meta?.protocol ? `Ref.: ${meta.protocol}` : '',
  ]
    .filter(Boolean)
    .join('  |  ');

  if (rightMeta) {
    const cleanRight = sanitizeWinAnsi(rightMeta);
    const rw = fontRegular.widthOfTextAtSize(cleanRight, 8.5);
    page.drawText(cleanRight, {
      x: Math.max(marginX, pageWidth - marginX - rw),
      y,
      size: 8.5,
      font: fontRegular,
      color: rgb(0.4, 0.46, 0.54),
    });
  }

  y -= 10;
  page.drawLine({
    start: { x: marginX, y },
    end: { x: pageWidth - marginX, y },
    thickness: 1,
    color: rgb(0.84, 0.87, 0.91),
  });
  y -= 30;

  const rawLines = declarationText.replace(/\r\n/g, '\n').split('\n');
  const firstNonEmptyIdx = rawLines.findIndex((l) => l.trim().length > 0);

  const ensureSpace = (needed: number) => {
    if (y - needed < bottomMargin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 60;
    }
  };

  for (let i = 0; i < rawLines.length; i++) {
    const rawLine = rawLines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      y -= 10;
      continue;
    }

    // Main title line
    if (i === firstNonEmptyIdx && /^DECLARA[ÇC][ÃA]O/i.test(trimmed)) {
      const titleLines = wrapParagraph(trimmed.toUpperCase(), fontBold, 14, contentWidth);
      for (const tl of titleLines) {
        ensureSpace(24);
        const tw = fontBold.widthOfTextAtSize(tl, 14);
        page.drawText(tl, {
          x: marginX + Math.max(0, (contentWidth - tw) / 2),
          y,
          size: 14,
          font: fontBold,
          color: rgb(0.08, 0.12, 0.2),
        });
        y -= 20;
      }
      y -= 10;
      continue;
    }

    // Signature line formatting
    if (/^Assinatura\s*:/i.test(trimmed)) {
      ensureSpace(64);
      y -= 26;
      page.drawText(sanitizeWinAnsi('Assinatura:'), {
        x: marginX,
        y,
        size: 11,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.23),
      });
      page.drawLine({
        start: { x: marginX + 68, y: y - 2 },
        end: { x: marginX + 340, y: y - 2 },
        thickness: 0.9,
        color: rgb(0.2, 0.25, 0.33),
      });
      y -= 20;
      continue;
    }

    // Section labels with bold prefix (e.g. "Descrição do ocorrido:", "Veículo terceiro:", "Danos identificados:", "Condutor no momento do acidente:", "Nome:")
    const labelMatch = trimmed.match(
      /^(Descri[çc][ãa]o do ocorrido:|Ve[íi]culos? terceiros?:|Danos identificados:|Condutor(?:[^:]{0,35})?:|Nome:|Situa[çc][ãa]o[^:]{0,35}:)\s*(.*)$/i
    );

    if (labelMatch) {
      const prefix = sanitizeWinAnsi(labelMatch[1]);
      const rest = labelMatch[2].trim();
      const fontSize = 11;
      const lineHeight = 17;

      if (!rest) {
        ensureSpace(lineHeight + 4);
        y -= 6;
        page.drawText(prefix, {
          x: marginX,
          y,
          size: fontSize,
          font: fontBold,
          color: rgb(0.08, 0.12, 0.2),
        });
        y -= lineHeight;
      } else {
        y -= 4;
        const combined = `${prefix} ${sanitizeWinAnsi(rest)}`;
        const wrapped = wrapParagraph(combined, fontRegular, fontSize, contentWidth);
        for (let wIdx = 0; wIdx < wrapped.length; wIdx++) {
          ensureSpace(lineHeight);
          if (wIdx === 0 && wrapped[0].startsWith(prefix)) {
            const afterPrefix = wrapped[0].slice(prefix.length);
            page.drawText(prefix, {
              x: marginX,
              y,
              size: fontSize,
              font: fontBold,
              color: rgb(0.08, 0.12, 0.2),
            });
            const pw = fontBold.widthOfTextAtSize(prefix, fontSize);
            page.drawText(afterPrefix, {
              x: marginX + pw,
              y,
              size: fontSize,
              font: fontRegular,
              color: rgb(0.12, 0.16, 0.23),
            });
          } else {
            page.drawText(wrapped[wIdx], {
              x: marginX,
              y,
              size: fontSize,
              font: fontRegular,
              color: rgb(0.12, 0.16, 0.23),
            });
          }
          y -= lineHeight;
        }
      }
      continue;
    }

    // Standard body paragraph
    const fontSize = 11;
    const lineHeight = 17;
    const wrapped = wrapParagraph(trimmed, fontRegular, fontSize, contentWidth);
    for (const line of wrapped) {
      ensureSpace(lineHeight);
      page.drawText(line, {
        x: marginX,
        y,
        size: fontSize,
        font: fontRegular,
        color: rgb(0.12, 0.16, 0.23),
      });
      y -= lineHeight;
    }
    y -= 6;
  }

  // Subtle CPF line below Nome if CPF provided and not already near signature
  if (meta?.clientDocumentId?.trim()) {
    const lastLines = rawLines.slice(-3).join(' ');
    if (!lastLines.includes(meta.clientDocumentId.trim())) {
      ensureSpace(16);
      page.drawText(sanitizeWinAnsi(`CPF: ${meta.clientDocumentId.trim()}`), {
        x: marginX,
        y,
        size: 10,
        font: fontRegular,
        color: rgb(0.35, 0.4, 0.48),
      });
    }
  }

  // Footer on every page
  const pages = pdfDoc.getPages();
  const generatedStamp = new Date().toLocaleDateString('pt-BR');
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: marginX, y: 40 },
      end: { x: pageWidth - marginX, y: 40 },
      thickness: 0.6,
      color: rgb(0.88, 0.9, 0.93),
    });
    const leftFooter = sanitizeWinAnsi(
      `Documento emitido para assinatura do segurado em ${generatedStamp}${
        meta?.vehiclePlate ? `  -  Placa ${meta.vehiclePlate.toUpperCase()}` : ''
      }`
    );
    p.drawText(leftFooter, {
      x: marginX,
      y: 26,
      size: 8,
      font: fontRegular,
      color: rgb(0.47, 0.53, 0.6),
    });
    const pageTag = `Pagina ${idx + 1} de ${pages.length}`;
    const ptw = fontRegular.widthOfTextAtSize(pageTag, 8);
    p.drawText(pageTag, {
      x: pageWidth - marginX - ptw,
      y: 26,
      size: 8,
      font: fontRegular,
      color: rgb(0.47, 0.53, 0.6),
    });
  });

  return pdfDoc.save();
}

export function buildAutoDeclarationPdfFileName(meta?: {
  vehiclePlate?: string;
  protocol?: string;
  clientName?: string;
}): string {
  const slug = (v?: string) =>
    (v ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);

  const idPart = slug(meta?.vehiclePlate) || slug(meta?.protocol) || slug(meta?.clientName) || 'Auto';
  return `Declaracao_Sinistro_Auto_${idPart}.pdf`;
}

export function buildAutoDeclarationWhatsAppUrl(
  phone: string | undefined,
  declarationText: string
): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const withCountry =
    digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits;
  const encoded = encodeURIComponent(declarationText);
  if (withCountry.length >= 12) {
    return `https://wa.me/${withCountry}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}
