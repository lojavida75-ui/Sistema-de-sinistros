import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import type {
  AddressInfo,
  ClaimChecklistItem,
  ClaimRecord,
  ClientRecord,
  CrisisOpeningPreset,
  CrisisOpeningRow,
  Policy,
} from '../types/claims';
import { formatDateBR, isBrokerCorrespondenceAddress } from './storage';
import { getClaimDisplayCoverage } from './coverageDisplay';
import { getTodayYmd } from './workflowEngine';

export const INTERNAL_CLAIM_FORM_PDF_URL =
  '/assets/aistudio/formulario_aviso_sinistro_simples_69e0cab6.pdf';

export interface InternalClaimFormDocsState {
  fotosVideos: boolean;
  boletimOcorrencia: boolean;
  orcamentosNotas: boolean;
  documentosPessoais: boolean;
  outros: boolean;
}

export interface InternalClaimFormData {
  clientName: string;
  cpfCnpj: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  insurer: string;
  policyNumber: string;
  policyType: string;
  vigencia: string;
  occurrenceDate: string;
  occurrenceTime: string;
  occurrenceLocation: string;
  occurrenceType: string;
  description: string;
  damages: string;
  docs: InternalClaimFormDocsState;
  observations: string;
  responsible: string;
  noticeDate: string;
}

let cachedTemplateBytesPromise: Promise<Uint8Array> | null = null;

async function loadInternalFormTemplateBytes(): Promise<Uint8Array> {
  if (!cachedTemplateBytesPromise) {
    cachedTemplateBytesPromise = fetch(INTERNAL_CLAIM_FORM_PDF_URL).then(async (res) => {
      if (!res.ok) {
        cachedTemplateBytesPromise = null;
        throw new Error('Não foi possível carregar o modelo do Formulário Interno de Sinistro.');
      }
      const buf = await res.arrayBuffer();
      return new Uint8Array(buf);
    });
  }
  return cachedTemplateBytesPromise;
}

function normalizeMatch(value: string | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function sanitizeWinAnsiText(value: string): string {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u2022\u25CF\u25E6]/g, '-')
    .replace(/[\u2192\u2794]/g, '->')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

function fitSingleLineText(text: string, font: PDFFont, fontSize: number, maxWidth: number): string {
  const clean = sanitizeWinAnsiText(text).replace(/\n+/g, ' ').trim();
  if (!clean) return '';
  if (font.widthOfTextAtSize(clean, fontSize) <= maxWidth) return clean;
  let trimmed = clean;
  while (trimmed.length > 1 && font.widthOfTextAtSize(`${trimmed}...`, fontSize) > maxWidth) {
    trimmed = trimmed.slice(0, -1).trimEnd();
  }
  return trimmed ? `${trimmed}...` : '';
}

function wrapMultilineText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines: number
): string[] {
  const clean = sanitizeWinAnsiText(text).trim();
  if (!clean) return [];
  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }

  if (lines.length <= maxLines) return lines;
  const sliced = lines.slice(0, maxLines);
  let last = sliced[maxLines - 1] ?? '';
  while (last.length > 1 && font.widthOfTextAtSize(`${last}...`, fontSize) > maxWidth) {
    last = last.slice(0, -1).trimEnd();
  }
  sliced[maxLines - 1] = last ? `${last}...` : '...';
  return sliced;
}

function formatStreetLine(addr?: AddressInfo): string {
  if (!addr) return '';
  const main = [addr.logradouro, addr.numero, addr.complemento].filter(Boolean).join(', ');
  const bairro = addr.bairro ? ` - ${addr.bairro}` : '';
  const cep = addr.cep ? ` (CEP ${addr.cep})` : '';
  return `${main}${bairro}${cep}`.trim();
}

function formatCityUf(addr?: AddressInfo): string {
  if (!addr) return '';
  return [addr.cidade, addr.estado].filter(Boolean).join('/');
}

function resolveSafeEmail(rawEmail?: string): string {
  const trimmed = (rawEmail ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower.includes('dilamarseguros.com.br') || lower.includes('santiniseguros.com.br')) {
    return '';
  }
  return trimmed;
}

function resolveSafePhone(primary?: string, secondary?: string): string {
  const candidates = [primary, secondary];
  for (const c of candidates) {
    const trimmed = (c ?? '').trim();
    if (!trimmed) continue;
    if (normalizeMatch(trimmed) === 'nao informado') continue;
    return trimmed;
  }
  return '';
}

function resolveSafeAddress(riskAddress?: AddressInfo, clientAddress?: AddressInfo): AddressInfo | undefined {
  const safeRisk =
    riskAddress && !isBrokerCorrespondenceAddress(riskAddress) ? riskAddress : undefined;
  const safeClient =
    clientAddress && !isBrokerCorrespondenceAddress(clientAddress) ? clientAddress : undefined;
  return safeRisk ?? safeClient;
}

function detectDocsFromChecklist(
  checklist?: ClaimChecklistItem[],
  hasPolicyDoc?: boolean
): InternalClaimFormDocsState {
  const state: InternalClaimFormDocsState = {
    fotosVideos: false,
    boletimOcorrencia: false,
    orcamentosNotas: false,
    documentosPessoais: Boolean(hasPolicyDoc),
    outros: false,
  };

  if (!checklist || checklist.length === 0) return state;

  for (const item of checklist) {
    if (!item.received) continue;
    const norm = normalizeMatch(item.label);
    let matchedSpecific = false;

    if (/(foto|video|imagem|imagens)/.test(norm)) {
      state.fotosVideos = true;
      matchedSpecific = true;
    }
    if (/(boletim|\bb\.?o\.?\b|ocorrencia policial)/.test(norm)) {
      state.boletimOcorrencia = true;
      matchedSpecific = true;
    }
    if (/(orcamento|nota\s*fiscal|\bnf\b|recibo|comprovante|fatura)/.test(norm)) {
      state.orcamentosNotas = true;
      matchedSpecific = true;
    }
    if (/(\brg\b|\bcpf\b|\bcnh\b|documento|pessoal|identidade|apolice)/.test(norm)) {
      state.documentosPessoais = true;
      matchedSpecific = true;
    }
    if (!matchedSpecific) {
      state.outros = true;
    }
  }

  return state;
}

export function buildInternalClaimFormDataFromClaim(
  claim: ClaimRecord,
  options?: {
    responsibleFallback?: string;
    noticeDateFallback?: string;
  }
): InternalClaimFormData {
  const effectiveAddr = resolveSafeAddress(claim.riskAddress, claim.clientAddress);
  const addressText = formatStreetLine(effectiveAddr) || claim.occurrenceLocation?.trim() || '';
  const cityText = formatCityUf(effectiveAddr) || claim.occurrenceCity?.trim() || '';

  const policyNumClean =
    claim.policyNumber && normalizeMatch(claim.policyNumber) !== 'a complementar'
      ? claim.policyNumber.trim()
      : '';

  const startBR = claim.policyVigenciaStart ? formatDateBR(claim.policyVigenciaStart) : '';
  const endBR = claim.policyVigenciaEnd ? formatDateBR(claim.policyVigenciaEnd) : '';
  const vigenciaText =
    startBR && endBR ? `${startBR} a ${endBR}` : startBR || endBR || '';

  const occDateBR = claim.occurrenceDate ? formatDateBR(claim.occurrenceDate) : '';
  const occLocationText =
    claim.occurrenceLocation?.trim() ||
    [formatStreetLine(effectiveAddr), formatCityUf(effectiveAddr)].filter(Boolean).join(' - ');

  const baseOccType = (
    claim.occurrenceType?.trim() ||
    claim.occurrenceCause?.trim() ||
    getClaimDisplayCoverage(claim) ||
    ''
  ).trim();
  const vehicleTag = [claim.vehicleModel, claim.vehiclePlate].filter(Boolean).join(' / ');
  const occTypeText =
    claim.policyType === 'Auto' && vehicleTag && !normalizeMatch(baseOccType).includes(normalizeMatch(claim.vehiclePlate))
      ? `${baseOccType ? `${baseOccType} - ` : ''}${vehicleTag}`
      : baseOccType;

  const damagesParts = [
    claim.identifiedDamages?.trim(),
    claim.estimatedLoss?.trim() ? `Prejuizo estimado: ${claim.estimatedLoss.trim()}` : '',
    !claim.identifiedDamages?.trim() && claim.policyType === 'Auto' && vehicleTag
      ? `Veiculo: ${vehicleTag}`
      : '',
  ].filter(Boolean);

  const pendingItems = (claim.checklist ?? [])
    .filter((i) => !i.received)
    .map((i) => i.label)
    .slice(0, 3);

  const boletoLabel =
    claim.boletoStatus === 'Pendente' ? 'Em aberto' : claim.boletoStatus || 'Em aberto';

  const obsParts = [
    claim.notes?.trim() ? claim.notes.trim() : '',
    claim.protocol ? `Protocolo: ${claim.protocol}` : '',
    claim.insurerClaimNumber?.trim()
      ? `Sinistro Cia: ${claim.insurerClaimNumber.trim()}`
      : '',
    `Boleto: ${boletoLabel}`,
    pendingItems.length > 0 ? `Pendencias: ${pendingItems.join('; ')}` : '',
  ].filter(Boolean);

  const rawNoticeYmd =
    claim.workflow?.insurerNotifiedAt ||
    (claim.emailSentAt ? claim.emailSentAt.slice(0, 10) : '') ||
    options?.noticeDateFallback ||
    getTodayYmd();

  return {
    clientName: claim.clientName?.trim() || '',
    cpfCnpj: claim.clientDocumentId?.trim() || '',
    phone: resolveSafePhone(claim.whatsappPhone, claim.clientPhone),
    email: resolveSafeEmail(claim.clientEmail),
    address: addressText,
    city: cityText,
    insurer: claim.insurer?.trim() || '',
    policyNumber: policyNumClean,
    policyType: claim.policyType?.trim() || '',
    vigencia: vigenciaText,
    occurrenceDate: occDateBR,
    occurrenceTime: claim.occurrenceTime?.trim() || '',
    occurrenceLocation: occLocationText,
    occurrenceType: occTypeText,
    description: claim.occurrenceDescription?.trim() || '',
    damages: damagesParts.join(' | '),
    docs: detectDocsFromChecklist(claim.checklist, Boolean(claim.policyDocument)),
    observations: obsParts.join(' | '),
    responsible:
      claim.workflow?.defaultResponsible?.trim() ||
      claim.workflow?.steps?.[0]?.responsible?.trim() ||
      options?.responsibleFallback?.trim() ||
      '',
    noticeDate: rawNoticeYmd ? formatDateBR(rawNoticeYmd) : '',
  };
}

export function buildInternalClaimFormDataFromCrisisRow(params: {
  row: CrisisOpeningRow;
  linkedClaim?: ClaimRecord;
  clients: ClientRecord[];
  preset: CrisisOpeningPreset;
  operatorName?: string;
  defaultResponsible?: string;
}): InternalClaimFormData {
  const { row, linkedClaim, clients, preset, operatorName, defaultResponsible } = params;
  const fallbackResponsible = operatorName?.trim() || defaultResponsible?.trim() || '';
  const fallbackNoticeDate = preset.noticeDate || getTodayYmd();

  if (linkedClaim) {
    const overlaidClaim: ClaimRecord = {
      ...linkedClaim,
      clientName: row.clientName.trim() || linkedClaim.clientName,
      insurer: row.insurer.trim() || linkedClaim.insurer,
      policyType: row.policyType || linkedClaim.policyType,
      occurrenceType: row.occurrenceType.trim() || linkedClaim.occurrenceType,
      occurrenceDate: row.occurrenceDate || linkedClaim.occurrenceDate,
      occurrenceTime: row.occurrenceTime || linkedClaim.occurrenceTime,
      boletoStatus: row.boletoStatus || linkedClaim.boletoStatus,
      insurerClaimNumber: row.insurerClaimNumber.trim() || linkedClaim.insurerClaimNumber,
      notes: row.notes.trim() || linkedClaim.notes,
    };
    return buildInternalClaimFormDataFromClaim(overlaidClaim, {
      responsibleFallback: fallbackResponsible,
      noticeDateFallback: fallbackNoticeDate,
    });
  }

  const trimmedName = row.clientName.trim();
  const matchedClient =
    (row.clientId ? clients.find((c) => c.id === row.clientId) : undefined) ||
    (trimmedName
      ? clients.find((c) => normalizeMatch(c.name) === normalizeMatch(trimmedName))
      : undefined);

  const matchedPolicy: Policy | undefined =
    matchedClient?.policies.find(
      (p) =>
        (!row.insurer.trim() ||
          normalizeMatch(p.insurer) === normalizeMatch(row.insurer)) &&
        normalizeMatch(p.type) === normalizeMatch(row.policyType)
    ) ||
    matchedClient?.policies.find(
      (p) => row.insurer.trim() && normalizeMatch(p.insurer) === normalizeMatch(row.insurer)
    ) ||
    matchedClient?.policies.find(
      (p) => normalizeMatch(p.type) === normalizeMatch(row.policyType)
    ) ||
    matchedClient?.policies[0];

  const effectiveAddr = resolveSafeAddress(matchedPolicy?.riskAddress, matchedClient?.address);
  const addressText = formatStreetLine(effectiveAddr);
  const cityText = formatCityUf(effectiveAddr);

  const occType = row.occurrenceType.trim() || preset.occurrenceType || '';
  const occDateYmd = row.occurrenceDate || preset.occurrenceDate || '';
  const occTime = row.occurrenceTime || preset.occurrenceTime || '';
  const insurerName = row.insurer.trim() || matchedPolicy?.insurer || '';
  const policyNum = row.policyNumber?.trim() || matchedPolicy?.policyNumber || '';
  const startBR = matchedPolicy?.vigenciaStart ? formatDateBR(matchedPolicy.vigenciaStart) : '';
  const endBR = matchedPolicy?.vigenciaEnd ? formatDateBR(matchedPolicy.vigenciaEnd) : '';
  const vigenciaText =
    startBR && endBR ? `${startBR} a ${endBR}` : startBR || endBR || '';

  const vehicleTag = [matchedPolicy?.vehicleModel, matchedPolicy?.plate]
    .filter(Boolean)
    .join(' / ');
  const occTypeText =
    row.policyType === 'Auto' && vehicleTag
      ? `${occType ? `${occType} - ` : ''}${vehicleTag}`
      : occType;

  const cleanNotes = (row.notes ?? '').trim();
  const descriptionParts = [
    occType ? `Ocorrencia de ${occType} registrada no Painel de Crise.` : '',
    cleanNotes,
  ].filter(Boolean);

  const boletoLabel = row.boletoStatus === 'Pago' ? 'Pago' : 'Em aberto';
  const obsParts = [
    cleanNotes,
    row.insurerClaimNumber.trim() ? `Sinistro Cia: ${row.insurerClaimNumber.trim()}` : '',
    `Boleto: ${boletoLabel}`,
  ].filter(Boolean);

  return {
    clientName: matchedClient?.name || trimmedName,
    cpfCnpj: matchedClient?.documentId || row.clientDocumentId || '',
    phone: resolveSafePhone(matchedClient?.phone, row.clientPhone),
    email: resolveSafeEmail(matchedClient?.email || row.clientEmail),
    address: addressText,
    city: cityText,
    insurer: insurerName,
    policyNumber: normalizeMatch(policyNum) === 'a complementar' ? '' : policyNum,
    policyType: row.policyType || matchedPolicy?.type || '',
    vigencia: vigenciaText,
    occurrenceDate: occDateYmd ? formatDateBR(occDateYmd) : '',
    occurrenceTime: occTime,
    occurrenceLocation: [addressText, cityText].filter(Boolean).join(' - '),
    occurrenceType: occTypeText,
    description: descriptionParts.join(' '),
    damages:
      row.policyType === 'Auto' && vehicleTag ? `Veiculo: ${vehicleTag}` : '',
    docs: {
      fotosVideos: false,
      boletimOcorrencia: false,
      orcamentosNotas: false,
      documentosPessoais: false,
      outros: false,
    },
    observations: obsParts.join(' | '),
    responsible: fallbackResponsible,
    noticeDate: fallbackNoticeDate ? formatDateBR(fallbackNoticeDate) : '',
  };
}

function drawFormDataOnPage(
  page: ReturnType<PDFDocument['getPages']>[number],
  data: InternalClaimFormData,
  regularFont: PDFFont,
  boldFont: PDFFont
) {
  const color = rgb(0.06, 0.09, 0.16);
  const fontSize = 8.2;

  const drawSingle = (value: string, x: number, y: number, maxWidth: number) => {
    const fitted = fitSingleLineText(value, regularFont, fontSize, maxWidth);
    if (!fitted) return;
    page.drawText(fitted, { x, y, size: fontSize, font: regularFont, color });
  };

  const drawMulti = (
    value: string,
    x: number,
    startY: number,
    maxWidth: number,
    maxLines: number,
    lineHeight: number
  ) => {
    const lines = wrapMultilineText(value, regularFont, fontSize, maxWidth, maxLines);
    lines.forEach((line, idx) => {
      page.drawText(line, {
        x,
        y: startY - idx * lineHeight,
        size: fontSize,
        font: regularFont,
        color,
      });
    });
  };

  const drawCheck = (checked: boolean, boxX: number, boxY: number) => {
    if (!checked) return;
    page.drawText('X', {
      x: boxX + 1.5,
      y: boxY + 1.3,
      size: 7.8,
      font: boldFont,
      color,
    });
  };

  // DADOS DO SEGURADO
  drawSingle(data.clientName, 43.0, 738.0, 309);
  drawSingle(data.cpfCnpj, 360.5, 738.0, 162);
  drawSingle(data.phone, 43.0, 717.0, 210);
  drawSingle(data.email, 261.2, 717.0, 261);
  drawSingle(data.address, 43.0, 696.0, 309);
  drawSingle(data.city, 360.5, 696.0, 162);

  // DADOS DA APÓLICE
  drawSingle(data.insurer, 43.0, 659.0, 210);
  drawSingle(data.policyNumber, 261.2, 659.0, 261);
  drawSingle(data.policyType, 43.0, 638.0, 210);
  drawSingle(data.vigencia, 261.2, 638.0, 261);

  // DADOS DA OCORRÊNCIA
  drawSingle(data.occurrenceDate, 43.0, 598.0, 139);
  drawSingle(data.occurrenceTime, 190.4, 598.0, 97);
  drawSingle(data.occurrenceLocation, 295.3, 598.0, 227);
  drawSingle(data.occurrenceType, 43.0, 577.0, 479);

  // DESCRIÇÃO DO QUE ACONTECEU (3 linhas pautadas: 547.37, 530.37, 513.37)
  drawMulti(data.description, 43.0, 549.1, 506, 3, 17.0);

  // DANOS / BENS AFETADOS (2 linhas pautadas: 480.37, 463.37)
  drawMulti(data.damages, 43.0, 482.1, 506, 2, 17.0);

  // DOCUMENTOS / INFORMAÇÕES RECEBIDOS
  drawCheck(data.docs.fotosVideos, 42.52, 423.37);
  drawCheck(data.docs.boletimOcorrencia, 212.6, 423.37);
  drawCheck(data.docs.orcamentosNotas, 382.68, 423.37);
  drawCheck(data.docs.documentosPessoais, 42.52, 407.37);
  drawCheck(data.docs.outros, 212.6, 407.37);

  // OBSERVAÇÕES / PENDÊNCIAS (2 linhas pautadas: 379.37, 362.37)
  drawMulti(data.observations, 43.0, 381.1, 506, 2, 17.0);

  // RODAPÉ
  drawSingle(data.responsible, 43.0, 335.0, 266);
  drawSingle(data.noticeDate, 318.0, 335.0, 204);
}

export async function generateInternalClaimFormPdfBytes(
  items: InternalClaimFormData[]
): Promise<Uint8Array> {
  if (items.length === 0) {
    throw new Error('Nenhum registro disponível para gerar o formulário interno.');
  }

  const templateBytes = await loadInternalFormTemplateBytes();

  if (items.length === 1) {
    const pdfDoc = await PDFDocument.load(templateBytes);
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const page = pdfDoc.getPages()[0];
    drawFormDataOnPage(page, items[0], regularFont, boldFont);
    return await pdfDoc.save();
  }

  const mergedDoc = await PDFDocument.create();
  for (const item of items) {
    const singleDoc = await PDFDocument.load(templateBytes);
    const regularFont = await singleDoc.embedFont(StandardFonts.Helvetica);
    const boldFont = await singleDoc.embedFont(StandardFonts.HelveticaBold);
    const page = singleDoc.getPages()[0];
    drawFormDataOnPage(page, item, regularFont, boldFont);
    const [copiedPage] = await mergedDoc.copyPages(singleDoc, [0]);
    mergedDoc.addPage(copiedPage);
  }

  return await mergedDoc.save();
}

export function buildInternalClaimFormFileName(params: {
  clientName?: string;
  protocol?: string;
  isBatch?: boolean;
}): string {
  const todayYmd = getTodayYmd();
  if (params.isBatch) {
    return `Formularios_Internos_Crise_${todayYmd}.pdf`;
  }
  const safeClient = (params.clientName ?? 'Segurado')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 38);
  const suffix = params.protocol?.trim() || todayYmd;
  return `Formulario_Interno_${safeClient || 'Segurado'}_${suffix}.pdf`;
}
