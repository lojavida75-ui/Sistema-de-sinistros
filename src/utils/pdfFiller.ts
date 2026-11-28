import { PDFCheckBox, PDFDocument, PDFTextField, StandardFonts, rgb } from 'pdf-lib';
import type { AddressInfo, ClaimRecord, PdfFieldKey, PdfFormTemplate } from '../types/claims';
import { formatDateBR, isBrokerCorrespondenceAddress } from './storage';

function formatStreetAndNumber(addr?: AddressInfo): string {
  if (!addr) return '';
  return [addr.logradouro, addr.numero, addr.complemento].filter(Boolean).join(', ');
}

function formatCityState(addr?: AddressInfo): string {
  if (!addr) return '';
  return [addr.cidade, addr.estado].filter(Boolean).join('/');
}

export function resolveFieldValuesFromClaim(claim: ClaimRecord): Record<PdfFieldKey, string> {
  const safeRisk =
    claim.riskAddress && !isBrokerCorrespondenceAddress(claim.riskAddress)
      ? claim.riskAddress
      : undefined;
  const safeClient =
    claim.clientAddress && !isBrokerCorrespondenceAddress(claim.clientAddress)
      ? claim.clientAddress
      : undefined;

  // Forms must always prioritize Local de Risco and NEVER fall back to brokerage correspondence address (Rua Palmas, 2332)
  const effectiveRisk = safeRisk ?? safeClient;

  const todayDate = new Date();
  const todayBR = todayDate.toLocaleDateString('pt-BR');
  const todayDay = String(todayDate.getDate()).padStart(2, '0');
  const todayMonth = String(todayDate.getMonth() + 1).padStart(2, '0');
  const todayYear = String(todayDate.getFullYear());

  const occParts = (claim.occurrenceDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const occDay = occParts ? occParts[3] : '';
  const occMonth = occParts ? occParts[2] : '';
  const occYear = occParts ? occParts[1] : '';

  const cityLabel = effectiveRisk?.cidade || '';

  const bank = claim.bankAccount;
  const hasBankData = Boolean(
    bank && (bank.bankName || bank.bankCode || bank.agency || bank.accountNumber)
  );
  const bankNameCode = [bank?.bankName, bank?.bankCode].filter(Boolean).join(' / ');
  const bankAgencyFull = bank?.agency
    ? bank.agencyDigit
      ? `${bank.agency}-${bank.agencyDigit}`
      : bank.agency
    : '';
  const bankAccountFull = bank?.accountNumber
    ? bank.accountDigit
      ? `${bank.accountNumber}-${bank.accountDigit}`
      : bank.accountNumber
    : '';

  const coverageRaw = (claim.occurrenceCause || claim.coverage || '').trim();
  const coverageNorm = coverageRaw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const isIncendio = /incendio|explos|fumaca|raio|aeronave|implos/.test(coverageNorm);
  const isDanosEletricos = /dano[s]?\s*eletric|eletric/.test(coverageNorm);
  const isVendaval = /vendaval|furacao|ciclone|tornado|granizo|neve/.test(coverageNorm);
  const isRoubo = /roubo|furto|subtracao/.test(coverageNorm);
  const isVidros = /vidro|espelho|marmore|granito/.test(coverageNorm);
  const isTubulacoes = /tubulac|rompimento|ruptura|hidraulic|encan/.test(coverageNorm);
  const isImpacto = /impacto\s+de\s+veic|veiculo[s]?\s+terrestre/.test(coverageNorm);
  const isAluguel = /aluguel|alugueis/.test(coverageNorm);
  const isRc = /responsabilidade\s+civil|\brc\b/.test(coverageNorm);
  const anyKnownPottencialCob =
    isIncendio ||
    isDanosEletricos ||
    isVendaval ||
    isRoubo ||
    isVidros ||
    isTubulacoes ||
    isImpacto ||
    isAluguel ||
    isRc;

  const clientEmailSafe =
    claim.clientEmail &&
    !claim.clientEmail.toLowerCase().includes('dilamarseguros.com.br') &&
    !claim.clientEmail.toLowerCase().includes('santiniseguros.com.br')
      ? claim.clientEmail
      : '';

  return {
    nome_segurado: claim.clientName || '',
    qualidade_declarante: 'Segurado',
    cpf_cnpj: claim.clientDocumentId || '',
    telefone_segurado: claim.clientPhone || claim.whatsappPhone || '',
    email_segurado: clientEmailSafe,
    numero_sinistro: claim.insurerClaimNumber || '',
    numero_apolice: claim.policyNumber || '',
    vigencia_completa: `${formatDateBR(claim.policyVigenciaStart)} a ${formatDateBR(claim.policyVigenciaEnd)}`,
    endereco_segurado_rua: formatStreetAndNumber(effectiveRisk),
    endereco_segurado_bairro: effectiveRisk?.bairro || '',
    endereco_segurado_cidade_uf: formatCityState(effectiveRisk),
    endereco_segurado_cep: effectiveRisk?.cep || '',
    local_risco_rua: effectiveRisk?.logradouro || '',
    local_risco_rua_numero: formatStreetAndNumber(effectiveRisk),
    local_risco_numero: effectiveRisk?.numero || '',
    local_risco_complemento: effectiveRisk?.complemento || '',
    local_risco_bairro: effectiveRisk?.bairro || '',
    local_risco_cidade: effectiveRisk?.cidade || '',
    local_risco_uf: effectiveRisk?.estado || '',
    local_risco_cidade_uf: formatCityState(effectiveRisk),
    local_risco_cep: effectiveRisk?.cep || '',
    data_ocorrencia: formatDateBR(claim.occurrenceDate),
    data_ocorrencia_dia: occDay,
    data_ocorrencia_mes: occMonth,
    data_ocorrencia_ano: occYear,
    data_hoje_dia: todayDay,
    data_hoje_mes: todayMonth,
    data_hoje_ano: todayYear,
    declaracao_sem_outro_seguro_x: 'X',
    estimativa_prejuizo: (claim.estimatedLoss || '').replace(/^R\$\s*/i, ''),
    causa_evento: coverageRaw,
    descricao_fato: claim.occurrenceDescription || '',
    pottencial_cob_incendio_x: isIncendio ? 'X' : '',
    pottencial_cob_danos_eletricos_x: isDanosEletricos ? 'X' : '',
    pottencial_cob_vendaval_x: isVendaval ? 'X' : '',
    pottencial_cob_roubo_x: isRoubo ? 'X' : '',
    pottencial_cob_vidros_x: isVidros ? 'X' : '',
    pottencial_cob_tubulacoes_x: isTubulacoes ? 'X' : '',
    pottencial_cob_impacto_x: isImpacto ? 'X' : '',
    pottencial_cob_aluguel_x: isAluguel ? 'X' : '',
    pottencial_cob_rc_x: isRc ? 'X' : '',
    pottencial_cob_outra_x: coverageRaw && !anyKnownPottencialCob ? 'X' : '',
    pottencial_cob_outra_texto: coverageRaw && !anyKnownPottencialCob ? coverageRaw : '',
    assistencia_empresa: claim.repairAssistCompany || '',
    assistencia_contato: claim.repairAssistContact || '',
    assistencia_telefone: claim.repairAssistPhone || '',
    placa_veiculo: claim.vehiclePlate || '',
    local_e_data: cityLabel ? `${cityLabel}, ${todayBR}` : todayBR,
    banco_tipo_corrente_x: bank?.accountType === 'corrente' ? 'X' : '',
    banco_tipo_poupanca_x: bank?.accountType === 'poupanca' ? 'X' : '',
    banco_autorizacao_credito_x: hasBankData ? 'X' : '',
    banco_nome: bank?.bankName || '',
    banco_codigo: bank?.bankCode || '',
    banco_nome_codigo: bankNameCode,
    banco_agencia: bank?.agency || '',
    banco_agencia_digito: bank?.agencyDigit || '',
    banco_agencia_completa: bankAgencyFull,
    banco_conta: bank?.accountNumber || '',
    banco_conta_digito: bank?.accountDigit || '',
    banco_conta_completa: bankAccountFull,
    banco_titular_cpf: bank?.holderCpf || claim.clientDocumentId || '',
  };
}

function wrapLines(text: string, maxCharsPerLine: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxCharsPerLine && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export async function loadTemplatePdfBytes(template: PdfFormTemplate): Promise<Uint8Array> {
  if (template.customPdfBase64) {
    const binary = atob(template.customPdfBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  if (template.sourceUrl) {
    const res = await fetch(template.sourceUrl);
    if (!res.ok) {
      throw new Error(`Não foi possível carregar o modelo ${template.name}`);
    }
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new Error('Modelo sem arquivo PDF vinculado.');
}

export async function generateFilledPdf(
  template: PdfFormTemplate,
  claim: ClaimRecord
): Promise<Uint8Array> {
  const sourceBytes = await loadTemplatePdfBytes(template);
  const pdfDoc = await PDFDocument.load(sourceBytes);
  const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const pages = pdfDoc.getPages();
  const values = resolveFieldValuesFromClaim(claim);
  const form = template.fields.some((f) => f.acroFieldName) ? pdfDoc.getForm() : null;
  let usedAcroForm = false;

  // Limpa qualquer valor pré-existente no PDF original (evita vazar dados de clientes anteriores)
  if (form) {
    for (const existingField of form.getFields()) {
      try {
        if (existingField instanceof PDFTextField) {
          existingField.setText('');
          usedAcroForm = true;
        } else if (existingField instanceof PDFCheckBox) {
          existingField.uncheck();
          usedAcroForm = true;
        }
      } catch {
        // Ignora campos somente leitura ou protegidos
      }
    }
  }

  for (const field of template.fields) {
    const rawValue = (values[field.key] ?? '').trim();
    if (!rawValue) continue;

    if (form && field.acroFieldName) {
      try {
        if (field.acroFieldType === 'checkbox') {
          const cb = form.getCheckBox(field.acroFieldName);
          cb.check();
          usedAcroForm = true;
          continue;
        } else {
          const tf = form.getTextField(field.acroFieldName);
          if (field.fontSize) {
            tf.setFontSize(field.fontSize);
          }
          tf.setText(rawValue);
          usedAcroForm = true;
          continue;
        }
      } catch {
        // Fall through to coordinate drawing if the AcroForm field name is missing
      }
    }

    const page = pages[field.page];
    if (!page) continue;

    const fontSize = field.fontSize ?? 9.5;
    const textColor = rgb(0.06, 0.09, 0.16);

    if (field.multiline) {
      const approxChars = Math.max(30, Math.floor((field.maxWidth ?? 480) / (fontSize * 0.52)));
      const lines = wrapLines(rawValue, approxChars).slice(0, 6);
      const stepY = field.lineHeight ?? fontSize + 3.5;
      lines.forEach((line, idx) => {
        page.drawText(line, {
          x: field.x,
          y: field.y - idx * stepY,
          size: fontSize,
          font,
          color: textColor,
        });
      });
    } else {
      // Truncate safely if way too wide
      const maxWidth = field.maxWidth ?? 300;
      let text = rawValue;
      while (text.length > 3 && font.widthOfTextAtSize(text, fontSize) > maxWidth) {
        text = `${text.slice(0, -2)}…`;
      }
      page.drawText(text, {
        x: field.x,
        y: field.y,
        size: fontSize,
        font,
        color: textColor,
      });
    }
  }

  if (form && usedAcroForm) {
    try {
      const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
      form.updateFieldAppearances(regularFont);
    } catch {
      // Keep default viewer appearances if font update fails
    }
  }

  return await pdfDoc.save();
}

export function downloadPdfBytes(bytes: Uint8Array, fileName: string) {
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function printPdfBytes(bytes: Uint8Array) {
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.src = url;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // Fallback: trigger download if iframe print blocked
      downloadPdfBytes(bytes, 'formulario_sinistro.pdf');
    }
    setTimeout(() => {
      iframe.remove();
      URL.revokeObjectURL(url);
    }, 60000);
  };
}
