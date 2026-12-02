/**
 * Motor local determinístico (zero IA) para leitura instantânea de apólices PDF,
 * boletos e comprovantes de seguradoras brasileiras usando pdfjs-dist.
 *
 * Inclui perfis geométricos dedicados e leitor para todas as seguradoras
 * brasileiras.
 */

import {
  isCoverageHeaderOrNoise,
  normalizeAndSplitCoverages,
} from '../src/utils/coverageNormalization.ts';

export interface ParsedAddress {
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  estado: string;
  cep: string;
}

export interface LocalParsedDocumentResult {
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
  endereco_segurado: ParsedAddress;
  local_risco: ParsedAddress & {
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

export interface LocalParseMeta {
  engine: 'local';
  profileId: string;
  profileLabel: string;
  elapsedMs: number;
  pagesRead: number;
  addressReplacedFromRisk?: boolean;
}

export interface LocalParseOutcome {
  data: LocalParsedDocumentResult;
  meta: LocalParseMeta;
}

export class PdfNoTextLayerError extends Error {
  code = 'NO_TEXT_LAYER' as const;
  constructor(message: string) {
    super(message);
    this.name = 'PdfNoTextLayerError';
  }
}

export class PdfPasswordRequiredError extends Error {
  code = 'PASSWORD_REQUIRED' as const;
  constructor(message = 'Este PDF é protegido por senha. Informe a senha do arquivo para continuar.') {
    super(message);
    this.name = 'PdfPasswordRequiredError';
  }
}

export class PdfInvalidPasswordError extends Error {
  code = 'INVALID_PASSWORD' as const;
  constructor(message = 'Senha incorreta para este PDF. Verifique a senha e tente novamente.') {
    super(message);
    this.name = 'PdfInvalidPasswordError';
  }
}

interface TextItemPos {
  str: string;
  x: number;
  y: number;
  width: number;
  page: number;
}

interface ExtractedPdfPage {
  pageNumber: number;
  items: TextItemPos[];
  lines: string[];
  fullText: string;
}

interface ExtractedPdfContent {
  pages: ExtractedPdfPage[];
  fullText: string;
  allLines: string[];
}

// Cache do módulo pdfjs-dist em memória para leituras subsequentes em ~20-40ms
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedPdfJs: any = null;

async function getPdfJs() {
  if (!cachedPdfJs) {
    cachedPdfJs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  }
  return cachedPdfJs;
}

const EMPTY_ADDRESS = (): ParsedAddress => ({
  logradouro: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  estado: '',
  cep: '',
});

function normalizeAccents(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function cleanSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function brDateToIso(brDate: string | null | undefined): string {
  if (!brDate) return '';
  const m = brDate.match(/(\d{2})[\/.-](\d{2})[\/.-](\d{4})/);
  if (!m) return '';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function isBrokerCorrespondenceAddress(addr?: ParsedAddress | null): boolean {
  if (!addr) return false;
  const street = normalizeAccents(addr.logradouro || '');
  const num = normalizeAccents(addr.numero || '');
  const city = normalizeAccents(addr.cidade || '');
  const cepDigits = (addr.cep || '').replace(/\D/g, '');
  const isPalmas2332 = street.includes('palmas') && (num.includes('2332') || street.includes('2332'));
  const isBrokerCep = cepDigits === '85601650';
  const isBeltraoPalmas = city.includes('francisco beltrao') && street.includes('palmas');
  return isPalmas2332 || isBrokerCep || isBeltraoPalmas;
}

/**
 * Catálogo de seguradoras brasileiras com CNPJ (quando conhecido) e padrões
 * para normalização automática no nome canônico do sistema.
 */
const INSURER_PATTERNS: Array<{ name: string; patterns: RegExp[]; cnpjs?: string[] }> = [
  {
    name: 'Ezze Seguros',
    patterns: [/\bezze\s+seguros\b/i, /\bap[oó]lice\s+de\s+seguro\s+ezze\b/i, /ezzeseguros\.com\.br/i, /\bsusep\s*:?\s*03646\b/i],
    cnpjs: ['31534848000124'],
  },
  {
    name: 'Seguros Unimed',
    patterns: [
      /\bseguros\s+unimed\b/i,
      /\bunimed\s+seguros\s+patrimoniais\b/i,
      /\bunimed\s+seguradora\b/i,
      /\bunimed\s+residencial\b/i,
      /\bunimed\s+empresarial\b/i,
      /segurosunimed\.com\.br/i,
      /\bsusep\s*(?:n[°ºo.]*)?\s*:?\s*01970\b/i,
    ],
    cnpjs: ['02812468000106', '12973906000171'],
  },
  {
    name: 'Porto Seguro',
    patterns: [/\bporto\s+seguro\b/i, /portoseguro\.com\.br/i],
    cnpjs: ['61198164000160'],
  },
  {
    name: 'Azul Seguros',
    patterns: [/\bazul\s+(?:companhia\s+de\s+)?seguros\b/i, /azulseguros\.com\.br/i],
    cnpjs: ['33448150000111'],
  },
  {
    name: 'Tokio Marine',
    patterns: [/\btokio\s+marine\b/i, /tokiomarine\.com\.br/i],
    cnpjs: ['33164021000100'],
  },
  {
    name: 'Bradesco Seguros',
    patterns: [/\bbradesco\s+(?:auto\/re\s+)?(?:companhia\s+de\s+)?seguros\b/i, /bradescoseguros\.com\.br/i],
    cnpjs: ['33055146000193', '92682038000100'],
  },
  {
    name: 'HDI Seguros',
    patterns: [/\bhdi\s+seguros\b/i, /hdiseguros\.com\.br/i],
    cnpjs: ['29980158000157'],
  },
  {
    name: 'Mapfre',
    patterns: [/\bmapfre\s+seguros\b/i, /\bmapfreconnect\.com\.br\b/i, /\bmapfre\b/i],
    cnpjs: ['61074175000138', '61074175002181'],
  },
  {
    name: 'Allseg Seguradora',
    patterns: [
      /\ball\s*seg\s+seguradora\b/i,
      /\ballseg\s+seguros?\b/i,
      /\ballseg\b/i,
      /allsegseguradora\.com\.br/i,
    ],
    cnpjs: ['67865360000127'],
  },
  {
    name: 'Allianz',
    patterns: [/\ballianz\s+seguros\b/i, /\ballianz\b/i],
    cnpjs: ['61573796000166'],
  },
  {
    name: 'Zurich',
    patterns: [/\bzurich\s+(?:minas\s+brasil\s+)?seguros\b/i, /zurich\.com\.br/i],
    cnpjs: ['17197385000121'],
  },
  {
    name: 'Suhai Seguradora',
    patterns: [/\bsuhai\s+seguradora\b/i, /\bsuhai\b/i],
    cnpjs: ['16825534000115'],
  },
  {
    name: 'Sancor Seguros',
    patterns: [/\bsancor\s+seguros\b/i, /sancorseguros\.com\.br/i],
    cnpjs: ['17643407000130'],
  },
  {
    name: 'Sompo Seguros',
    patterns: [/\bsompo\s+seguros\b/i, /\bsompo\b/i],
    cnpjs: ['61383493000180'],
  },
  {
    name: 'Mitsui Sumitomo',
    patterns: [/\bmitsui\s+sumitomo\b/i, /msig\.com\.br/i],
    cnpjs: ['33016221000107'],
  },
  {
    name: 'Seguros Sura',
    patterns: [/\bseguros\s+sura\b/i, /segurossura\.com\.br/i],
    cnpjs: ['33065699000127'],
  },
  {
    name: 'Alfa Seguradora',
    patterns: [/\balfa\s+seguradora\b/i],
    cnpjs: ['02713529000188'],
  },
  {
    name: 'AXA Seguros',
    patterns: [/\baxa\s+seguros\b/i],
    cnpjs: ['19323190000106'],
  },
  {
    name: 'Chubb',
    patterns: [/\bchubb\s+seguros\b/i, /\bchubb\b/i],
    cnpjs: ['03502099000118'],
  },
  {
    name: 'AIG Seguros',
    patterns: [/\baig\s+seguros\b/i],
    cnpjs: ['33040981000150'],
  },
  {
    name: 'Pottencial Seguradora',
    patterns: [
      /\bpottencial\s+seguradora\b/i,
      /\bpottencial\s+(?:residencial|empresarial|auto|vida)\b/i,
      /pottencial\.com\.br/i,
      /\bsusep\s*:?\s*03069\b/i,
    ],
    cnpjs: ['11699534000174'],
  },
  {
    name: 'Junto Seguros',
    patterns: [/\bjunto\s+seguros\b/i],
    cnpjs: ['84948157000133'],
  },
  {
    name: 'Berkley',
    patterns: [/\bberkley\s+international\b/i, /\bberkley\b/i],
    cnpjs: ['07021544000189'],
  },
  {
    name: 'Argo Seguros',
    patterns: [/\bargo\s+seguros\b/i],
    cnpjs: ['14868712000131'],
  },
  {
    name: 'FF Seguros (Fairfax)',
    patterns: [/\bfairfax\b/i, /\bff\s+seguros\b/i],
    cnpjs: ['10793428000192'],
  },
  {
    name: 'Essor Seguros',
    patterns: [/\bessor\s+seguros\b/i],
    cnpjs: ['14525684000150'],
  },
  {
    name: 'Excelsior Seguros',
    patterns: [/\bexcelsior\s+(?:companhia\s+de\s+)?seguros\b/i],
    cnpjs: ['33054826000192'],
  },
  {
    name: 'Gente Seguradora',
    patterns: [/\bgente\s+seguradora\b/i],
    cnpjs: ['90180605000102'],
  },
  {
    name: 'Icatu Seguros',
    patterns: [/\bicatu\s+seguros\b/i],
    cnpjs: ['42283770000139'],
  },
  {
    name: 'MAG Seguros (Mongeral)',
    patterns: [/\bmag\s+seguros\b/i, /\bmongeral\s+aegon\b/i],
    cnpjs: ['33608308000173'],
  },
  {
    name: 'MetLife',
    patterns: [/\bmetlife\b/i],
    cnpjs: ['02102498000129'],
  },
  {
    name: 'Prudential',
    patterns: [/\bprudential\s+do\s+brasil\b/i, /\bprudential\b/i],
    cnpjs: ['33061862000183'],
  },
  {
    name: 'Capemisa',
    patterns: [/\bcapemisa\b/i],
    cnpjs: ['08602745000132'],
  },
  {
    name: 'MBM Seguradora',
    patterns: [/\bmbm\s+seguradora\b/i],
    cnpjs: ['87883807000106'],
  },
  {
    name: 'Previsul',
    patterns: [/\bprevisul\b/i],
    cnpjs: ['92751213000173'],
  },
  {
    name: 'Yelum Seguradora',
    patterns: [/\byelum\s+seguradora\b/i, /\bliberty\s+seguros\b/i],
    cnpjs: ['61550141000172'],
  },
  {
    name: 'SulAmérica',
    patterns: [/\bsulam[eé]rica\b/i],
    cnpjs: ['33041062000109'],
  },
  {
    name: 'Brasilseg',
    patterns: [/\bbrasilseg\b/i],
    cnpjs: ['28196889000143'],
  },
];

const KNOWN_INSURER_CNPJS = new Set(
  INSURER_PATTERNS.flatMap((entry) => entry.cnpjs ?? [])
);

function detectInsurerName(text: string): string {
  const digitsOnly = text.replace(/\D/g, '');
  for (const entry of INSURER_PATTERNS) {
    if (entry.patterns.some((rx) => rx.test(text))) {
      return entry.name;
    }
  }
  for (const entry of INSURER_PATTERNS) {
    if (entry.cnpjs?.some((cnpj) => digitsOnly.includes(cnpj))) {
      return entry.name;
    }
  }
  return '';
}

function isEzzeDocument(text: string): boolean {
  const digitsOnly = text.replace(/\D/g, '');
  return (
    /\bezze\s+seguros\b/i.test(text) ||
    /\bap[oó]lice\s+de\s+seguro\s+ezze\b/i.test(text) ||
    /ezzeseguros\.com\.br/i.test(text) ||
    /\bsusep\s*:?\s*03646\b/i.test(text) ||
    digitsOnly.includes('31534848000124')
  );
}

function isZurichDocument(text: string): boolean {
  const digitsOnly = text.replace(/\D/g, '');
  return (
    /\bzurich\s+(?:resid[eê]ncia|minas\s+brasil|seguros|auto|empresarial|empresa|vida)\b/i.test(text) ||
    /zurich\.com\.br/i.test(text) ||
    /susep[^0-9]{0,25}05495\b/i.test(text) ||
    digitsOnly.includes('17197385000121')
  );
}

function isUnimedDocument(text: string): boolean {
  const digitsOnly = text.replace(/\D/g, '');
  return (
    /\bseguros\s+unimed\b/i.test(text) ||
    /\bunimed\s+seguros\s+patrimoniais\b/i.test(text) ||
    /\bunimed\s+seguradora\b/i.test(text) ||
    /\bunimed\s+(?:residencial|empresarial|vida)\b/i.test(text) ||
    /segurosunimed\.com\.br/i.test(text) ||
    /\bsusep\s*(?:n[°ºo.]*)?\s*:?\s*01970\b/i.test(text) ||
    digitsOnly.includes('12973906000171') ||
    digitsOnly.includes('02812468000106')
  );
}

/**
 * Une itens na mesma linha visual, colando fragmentos adjacentes com distância
 * horizontal menor que 1.3px (comum em PDFs com caracteres acentuados fragmentados
 * como "Endere" + "ç" + "o") e mantendo espaço normal entre palavras distintas.
 */
function joinLineItemsSmart(items: TextItemPos[]): string {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  let out = '';
  let prevEnd = -Infinity;
  for (const it of sorted) {
    if (!out) {
      out = it.str;
    } else {
      const gap = it.x - prevEnd;
      if (gap < 1.3 && !out.endsWith(' ') && !it.str.startsWith(' ')) {
        out += it.str;
      } else {
        out += ` ${it.str}`;
      }
    }
    prevEnd = Math.max(prevEnd, it.x + Math.max(0, it.width));
  }
  return out.trim();
}

/**
 * Verifica com precisão se um PDF exige senha de abertura (sem falso positivo
 * em arquivos que possuem apenas restrição de impressão/cópia).
 */
export async function checkPdfPasswordRequired(pdfBuffer: Buffer): Promise<boolean> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  try {
    const doc = await loadingTask.promise;
    await doc.destroy?.();
    return false;
  } catch (err: unknown) {
    const e = err as { name?: string };
    if (e?.name === 'PasswordException') {
      return true;
    }
    return false;
  }
}

/**
 * Extrai todos os itens de texto com coordenadas (x, y) de cada página do PDF,
 * suportando senha de abertura nativamente em memória via pdfjs-dist sem perda
 * de fontes ou da camada de texto.
 */
async function extractPdfContent(pdfBuffer: Buffer, password?: string): Promise<ExtractedPdfContent> {
  const pdfjs = await getPdfJs();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(pdfBuffer),
    password: password || undefined,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let doc: any;
  try {
    doc = await loadingTask.promise;
  } catch (err: unknown) {
    const e = err as { name?: string; code?: number };
    if (e?.name === 'PasswordException') {
      // pdfjs PasswordResponses: NEED_PASSWORD = 1, INCORRECT_PASSWORD = 2
      if (e.code === 2 || (password && password.length > 0)) {
        throw new PdfInvalidPasswordError();
      }
      throw new PdfPasswordRequiredError();
    }
    throw err;
  }

  let pages: ExtractedPdfPage[] = [];

  try {
    const pageIndices = Array.from({ length: doc.numPages }, (_, idx) => idx + 1);
    pages = await Promise.all(
      pageIndices.map(async (p) => {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const rawItems: TextItemPos[] = [];

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        for (const item of content.items as any[]) {
          if (!item || typeof item.str !== 'string') continue;
          const trimmed = item.str.trim();
          if (!trimmed) continue;
          rawItems.push({
            str: trimmed,
            x: Math.round((item.transform?.[4] ?? 0) * 10) / 10,
            y: Math.round((item.transform?.[5] ?? 0) * 10) / 10,
            width: Math.round((item.width ?? 0) * 10) / 10,
            page: p,
          });
        }

        // Ordena de cima para baixo (Y desc) e da esquerda para a direita (X asc)
        rawItems.sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

        // Agrupa em linhas visuais por proximidade de Y
        const lineGroups: Array<{ y: number; items: TextItemPos[] }> = [];
        for (const it of rawItems) {
          const last = lineGroups[lineGroups.length - 1];
          if (last && Math.abs(last.y - it.y) <= 3) {
            last.items.push(it);
          } else {
            lineGroups.push({ y: it.y, items: [it] });
          }
        }

        const lines = lineGroups.map((g) => joinLineItemsSmart(g.items));

        return {
          pageNumber: p,
          items: rawItems,
          lines,
          fullText: lines.join('\n'),
        };
      })
    );
  } finally {
    await doc.destroy?.();
  }

  const allLines = pages.flatMap((p) => p.lines);

  return {
    pages,
    fullText: pages.map((p) => p.fullText).join('\n\n'),
    allLines,
  };
}

// ============================================================================
// PERFIL DEDICADO #1: EZZE SEGUROS (LEITURA GEOMÉTRICA POR COORDENADAS)
// ============================================================================

interface SectionSlice {
  pageNumber: number;
  title: string;
  yTop: number;
  yBottom: number;
  items: TextItemPos[];
}

const EZZE_SECTION_TITLES = [
  'dados da apolice',
  'dados do segurado',
  'corretor',
  'demonstrativo de pagamento',
  'dados de pagamento',
  'local de risco',
  'dados do veiculo',
  'veiculo',
  'coberturas',
  'franquias',
  'assistencias',
  'beneficiarios',
  'canais de atendimento',
  'informacoes importantes',
  'disposicoes gerais',
  'emissao da apolice',
];

function isEzzeSectionHeading(item: TextItemPos): boolean {
  // Cabeçalhos de seção EZZE ficam centralizados (x entre 140 e 380) e abaixo do cabeçalho da página (y < 788)
  if (item.y >= 788 || item.y <= 50) return false;
  if (item.x < 120 || item.x > 420) return false;
  const norm = normalizeAccents(item.str).replace(/\s+\d+$/, '').trim();
  return EZZE_SECTION_TITLES.some((title) => norm === title || norm.startsWith(`${title} `));
}

function sliceEzzeSections(pages: ExtractedPdfPage[]): SectionSlice[] {
  const sections: SectionSlice[] = [];

  for (const page of pages) {
    // Filtra itens de corpo (descarta cabeçalho repetitivo y >= 790 e rodapé institucional y <= 45)
    const bodyItems = page.items.filter((it) => it.y < 790 && it.y > 45);
    const headings = bodyItems
      .filter(isEzzeSectionHeading)
      .sort((a, b) => b.y - a.y);

    for (let i = 0; i < headings.length; i++) {
      const h = headings[i];
      const nextH = headings[i + 1];
      const yTop = h.y - 4;
      const yBottom = nextH ? nextH.y + 4 : 45;
      const items = bodyItems.filter((it) => it.y < yTop && it.y > yBottom);
      sections.push({
        pageNumber: page.pageNumber,
        title: normalizeAccents(h.str),
        yTop,
        yBottom,
        items,
      });
    }
  }

  return sections;
}

/**
 * Lê campos no padrão de grade EZZE (rótulo acima, valor logo abaixo na mesma coluna X),
 * suportando valores quebrados em múltiplas linhas (ex.: Bairro "MARGARIDA" + "GALVAN").
 */
function readEzzeGridFields(section: SectionSlice | undefined, knownLabels: string[]): Record<string, string> {
  if (!section || section.items.length === 0) return {};

  const normKnown = knownLabels.map((l) => normalizeAccents(l));
  const isKnownLabel = (s: string) => {
    const n = normalizeAccents(s);
    return normKnown.some((k) => n === k);
  };

  // Agrupa itens por linha Y (tolerância 3px)
  const rows: Array<{ y: number; items: TextItemPos[] }> = [];
  const sorted = [...section.items].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
  for (const it of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 3) {
      last.items.push(it);
    } else {
      rows.push({ y: it.y, items: [it] });
    }
  }

  // Identifica quais linhas são linhas de rótulos
  const labelRowIndices: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const rowItems = rows[i].items;
    const matchCount = rowItems.filter((it) => isKnownLabel(it.str)).length;
    if (matchCount > 0 && matchCount >= Math.ceil(rowItems.length * 0.5)) {
      labelRowIndices.push(i);
    }
  }

  const values: Record<string, string> = {};

  for (let li = 0; li < labelRowIndices.length; li++) {
    const rowIdx = labelRowIndices[li];
    const nextLabelRowIdx = labelRowIndices[li + 1];
    const labelRow = rows[rowIdx];
    const yMax = labelRow.y - 4;
    const yMin = nextLabelRowIdx !== undefined ? rows[nextLabelRowIdx].y + 4 : section.yBottom;

    const labelsInRow = [...labelRow.items].sort((a, b) => a.x - b.x);

    for (let c = 0; c < labelsInRow.length; c++) {
      const lbl = labelsInRow[c];
      const nextLbl = labelsInRow[c + 1];
      const xMin = lbl.x - 8;
      const xMax = nextLbl ? nextLbl.x - 6 : Infinity;

      const cellItems = section.items
        .filter((it) => it.y < yMax && it.y > yMin && it.x >= xMin && it.x < xMax)
        .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

      const key = normalizeAccents(lbl.str);
      const joined = cleanSpaces(cellItems.map((it) => it.str).join(' '));
      if (joined && !values[key]) {
        values[key] = joined;
      }
    }
  }

  return values;
}

/**
 * Lê tabela chave-valor horizontal da EZZE (rótulo à esquerda, valor à direita no mesmo Y),
 * usada no DEMONSTRATIVO DE PAGAMENTO.
 */
function readEzzeHorizontalKeyValues(section: SectionSlice | undefined): Record<string, string> {
  if (!section || section.items.length === 0) return {};

  const rows: Array<{ y: number; items: TextItemPos[] }> = [];
  const sorted = [...section.items].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
  for (const it of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 3) {
      last.items.push(it);
    } else {
      rows.push({ y: it.y, items: [it] });
    }
  }

  const result: Record<string, string> = {};
  for (const row of rows) {
    const ordered = [...row.items].sort((a, b) => a.x - b.x);
    if (ordered.length >= 2) {
      const key = normalizeAccents(ordered[0].str);
      const val = cleanSpaces(ordered.slice(1).map((i) => i.str).join(' '));
      if (key && val) result[key] = val;
    }
  }
  return result;
}

/**
 * Lê tabela de COBERTURAS da EZZE (coluna esquerda antes de P.I. / LMI / Prêmio),
 * preservando nomes longos quebrados em mais de uma linha e parando antes de Total/FRANQUIAS.
 */
function readEzzeCoverages(sections: SectionSlice[]): string[] {
  const covSections = sections.filter((s) => s.title === 'coberturas' || s.title.startsWith('coberturas '));
  const coverages: string[] = [];

  for (const section of covSections) {
    const rows: Array<{ y: number; items: TextItemPos[] }> = [];
    const sorted = [...section.items].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
    for (const it of sorted) {
      const last = rows[rows.length - 1];
      if (last && Math.abs(last.y - it.y) <= 3) {
        last.items.push(it);
      } else {
        rows.push({ y: it.y, items: [it] });
      }
    }

    // Encontra a linha de cabeçalho da tabela ("Cobertura" + "LMI" / "Prêmio")
    let headerIdx = -1;
    let maxCovX = 290;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const hasCovCol = row.items.some((it) => normalizeAccents(it.str) === 'cobertura');
      const rightCols = row.items.filter((it) => {
        const n = normalizeAccents(it.str);
        return n === 'p.i.' || n === 'lmi' || n.startsWith('premio') || n.startsWith('importancia');
      });
      if (hasCovCol && rightCols.length > 0) {
        headerIdx = i;
        maxCovX = Math.min(...rightCols.map((c) => c.x)) - 10;
        break;
      }
    }

    if (headerIdx === -1) continue;

    for (let i = headerIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      const fullRowNorm = normalizeAccents(row.items.map((it) => it.str).join(' '));
      if (
        fullRowNorm.startsWith('total') ||
        /\btotal\s+r\$/i.test(fullRowNorm) ||
        fullRowNorm.startsWith('franquias') ||
        fullRowNorm.startsWith('assistencias')
      ) {
        break;
      }

      const leftItems = row.items.filter((it) => it.x < maxCovX).sort((a, b) => a.x - b.x);
      const rightItems = row.items.filter((it) => it.x >= maxCovX);
      const leftText = cleanSpaces(leftItems.map((it) => it.str).join(' '));
      if (!leftText || isCoverageHeaderOrNoise(leftText)) continue;

      // Ignora subtítulos de plano (ex.: "Plano Residencial Avançado") caso apareçam sem valor numérico
      if (/^plano\s+/i.test(leftText) && rightItems.length === 0) continue;

      const hasRightValue = rightItems.some((it) =>
        /r\$|\d+[.,]\d{2}|meses|dias|contratad|n\/a|\bpi\b|%/i.test(it.str)
      );

      if (hasRightValue || coverages.length === 0) {
        coverages.push(leftText);
      } else {
        // Continuação de linha quebrada da cobertura anterior
        coverages[coverages.length - 1] = cleanSpaces(`${coverages[coverages.length - 1]} ${leftText}`);
      }
    }
  }

  return Array.from(new Set(coverages));
}

function detectEzzeRamo(headerText: string, fullText: string): LocalParsedDocumentResult['ramo'] {
  const top = normalizeAccents(headerText);
  if (top.includes('residencial') || top.includes('habitacional') || top.includes('condominio')) {
    return 'Residencial';
  }
  if (top.includes('auto') || top.includes('automovel') || top.includes('frota') || top.includes('caminhao')) {
    return 'Auto';
  }
  if (top.includes('empresarial') || top.includes('empresa') || top.includes('comercial') || top.includes('patrimonial')) {
    return 'Empresarial';
  }
  if (top.includes('vida') || top.includes('acidentes pessoais') || top.includes('prestamista')) {
    return 'Vida';
  }
  const all = normalizeAccents(fullText);
  if (all.includes('tipo imovel') || all.includes('plano residencial')) return 'Residencial';
  if (all.includes('chassi') || all.includes('placa') || all.includes('fipe')) return 'Auto';
  if (all.includes('empresarial')) return 'Empresarial';
  if (all.includes('morte acidental') || all.includes('invalidez permanente')) return 'Vida';
  return 'Outros';
}

function parseEzzePdfProfile(extracted: ExtractedPdfContent): LocalParsedDocumentResult {
  const sections = sliceEzzeSections(extracted.pages);
  const page1Header = (extracted.pages[0]?.items ?? [])
    .filter((it) => it.y >= 785)
    .map((it) => it.str)
    .join(' ');

  const secApolice = sections.find((s) => s.title.includes('dados da apolice'));
  const secSegurado = sections.find((s) => s.title.includes('dados do segurado'));
  const secPagamento = sections.find(
    (s) => s.title.includes('demonstrativo de pagamento') || s.title.includes('dados de pagamento')
  );
  const secRisco = sections.find((s) => s.title.startsWith('local de risco'));
  const secVeiculo = sections.find((s) => s.title.includes('veiculo'));

  const apoliceFields = readEzzeGridFields(secApolice, [
    'Nº Apólice',
    'N° Apólice',
    'Apólice',
    'Nº Proposta',
    'N° Proposta',
    'Proposta',
    'Número Cotação/Versão Cotação',
    'Versão do Produto',
    'Tipo Contratação',
    'Data da Emissão',
    'Tipo Endosso',
    'Tipo Seguro',
    'Total Itens',
    'Limite Máximo de Garantia',
    'Vigência',
    'Processo Susep',
  ]);

  const seguradoFields = readEzzeGridFields(secSegurado, [
    'Nome/Razão Social',
    'Nome',
    'Segurado',
    'Documento',
    'CPF/CNPJ',
    'CPF',
    'CNPJ',
    'Tipo Pessoa',
    'CNAE / Ramo Atividade',
    'Telefone',
    'Celular',
    'Email',
    'E-mail',
    'Cep',
    'CEP',
    'Endereço',
    'Logradouro',
    'Número',
    'Nº',
    'N°',
    'Complemento',
    'Bairro',
    'Cidade',
    'Município',
    'UF',
    'Estado',
  ]);

  const riscoFields = readEzzeGridFields(secRisco, [
    'Item',
    'Tipo Seguro',
    'Cep',
    'CEP',
    'Logradouro',
    'Endereço',
    'Nº',
    'N°',
    'Número',
    'Complemento',
    'Bairro',
    'Cidade',
    'Município',
    'UF',
    'Estado',
    'Tipo Imóvel',
    'Tipo Utilização',
    'Tipo Construção',
    'Valor Imóvel',
  ]);

  const veiculoFields = readEzzeGridFields(secVeiculo, [
    'Placa',
    'Chassi',
    'Modelo',
    'Veículo',
    'Marca/Modelo',
    'Ano Modelo',
    'Ano Fabricação',
    'Código FIPE',
  ]);

  const pagamentoKV = readEzzeHorizontalKeyValues(secPagamento);

  // Número da Apólice (grade ou cabeçalho "Apólice N°: 1011400003710 - Endosso N°: 0")
  let numeroApolice =
    apoliceFields['no apolice'] ||
    apoliceFields['nº apolice'] ||
    apoliceFields['n° apolice'] ||
    apoliceFields['apolice'] ||
    '';
  if (!numeroApolice) {
    const headerPol = page1Header.match(/Ap[oó]lice\s*N[°ºo.]*:?\s*([0-9.\-\/]+)/i);
    if (headerPol) numeroApolice = headerPol[1].trim();
  }

  const numeroProposta =
    apoliceFields['no proposta'] ||
    apoliceFields['nº proposta'] ||
    apoliceFields['n° proposta'] ||
    apoliceFields['proposta'] ||
    null;

  // Vigência ("das 24:00 do dia 27/02/2025 até 24:00 do dia 27/02/2026")
  const vigenciaRaw = apoliceFields['vigencia'] || '';
  const vigDates = vigenciaRaw.match(/\d{2}\/\d{2}\/\d{4}/g) ?? [];
  const vigenciaInicio = brDateToIso(vigDates[0]);
  const vigenciaFim = brDateToIso(vigDates[1]);

  // Dados do segurado
  const nomeSegurado =
    seguradoFields['nome/razao social'] ||
    seguradoFields['nome'] ||
    seguradoFields['segurado'] ||
    '';
  const cpfCnpj =
    seguradoFields['documento'] ||
    seguradoFields['cpf/cnpj'] ||
    seguradoFields['cpf'] ||
    seguradoFields['cnpj'] ||
    '';
  const telefoneSegurado = seguradoFields['telefone'] || seguradoFields['celular'] || null;
  const emailSegurado = seguradoFields['email'] || seguradoFields['e-mail'] || null;

  const enderecoSegurado: ParsedAddress = {
    logradouro: seguradoFields['endereco'] || seguradoFields['logradouro'] || '',
    numero: seguradoFields['numero'] || seguradoFields['no'] || seguradoFields['nº'] || '',
    complemento: seguradoFields['complemento'] || '',
    bairro: seguradoFields['bairro'] || '',
    cidade: seguradoFields['cidade'] || seguradoFields['municipio'] || '',
    estado: (seguradoFields['uf'] || seguradoFields['estado'] || '').toUpperCase(),
    cep: seguradoFields['cep'] || '',
  };

  const rawLocalRisco: ParsedAddress = {
    logradouro: riscoFields['logradouro'] || riscoFields['endereco'] || '',
    numero: riscoFields['nº'] || riscoFields['n°'] || riscoFields['no'] || riscoFields['numero'] || '',
    complemento: riscoFields['complemento'] || '',
    bairro: riscoFields['bairro'] || '',
    cidade: riscoFields['cidade'] || riscoFields['municipio'] || '',
    estado: (riscoFields['uf'] || riscoFields['estado'] || '').toUpperCase(),
    cep: riscoFields['cep'] || '',
  };

  // Nunca usar endereço da corretora como local de risco
  const safeLocalRisco =
    rawLocalRisco.logradouro && !isBrokerCorrespondenceAddress(rawLocalRisco)
      ? rawLocalRisco
      : !isBrokerCorrespondenceAddress(enderecoSegurado)
        ? { ...enderecoSegurado }
        : EMPTY_ADDRESS();

  const tipoImovel = riscoFields['tipo imovel'] || null;
  const placa =
    veiculoFields['placa'] ||
    extractVehiclePlate(secVeiculo ? secVeiculo.items.map((i) => i.str).join(' ') : '') ||
    null;
  const modeloVeiculo =
    veiculoFields['modelo'] ||
    veiculoFields['marca/modelo'] ||
    veiculoFields['veiculo'] ||
    null;

  // Coberturas
  const coberturas = readEzzeCoverages(sections);

  // Demonstrativo de Pagamento
  const premioTotal = pagamentoKV['premio total'] || pagamentoKV['valor total'] || null;
  const qtdParcelas = pagamentoKV['quantidade parcelas'] || pagamentoKV['parcelas'] || '';
  const valorParcela = pagamentoKV['valor parcela'] || '';
  const vencimento1 =
    pagamentoKV['data vencimento 1a'] ||
    pagamentoKV['data vencimento 1ª'] ||
    pagamentoKV['vencimento 1a'] ||
    pagamentoKV['vencimento'] ||
    '';
  const meioPagamento =
    pagamentoKV['forma de pagamento'] ||
    pagamentoKV['meio de pagamento'] ||
    pagamentoKV['tipo pagamento'] ||
    '';

  let formaPagamento = '';
  if (meioPagamento && qtdParcelas) {
    formaPagamento = `${meioPagamento} - ${qtdParcelas}x${valorParcela ? ` de ${valorParcela}` : ''}`;
  } else if (qtdParcelas && valorParcela) {
    const n = Number.parseInt(qtdParcelas, 10);
    formaPagamento =
      n === 1
        ? `À vista (${valorParcela})`
        : `${qtdParcelas} parcelas de ${valorParcela}`;
  } else if (qtdParcelas) {
    formaPagamento = `${qtdParcelas} parcelas`;
  } else if (meioPagamento) {
    formaPagamento = meioPagamento;
  }

  const ramo = detectEzzeRamo(page1Header, extracted.fullText);

  const anoVeiculo =
    veiculoFields['ano modelo'] || veiculoFields['ano fabricacao'] || null;

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Ezze Seguros',
    numero_apolice: numeroApolice,
    numero_proposta: numeroProposta,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo,
    endereco_segurado: enderecoSegurado,
    local_risco: {
      ...safeLocalRisco,
      tipo_imovel: tipoImovel,
      placa_veiculo: placa,
      modelo_veiculo: modeloVeiculo,
    },
    coberturas_contratadas: coberturas,
    forma_pagamento: formaPagamento,
    placa_veiculo: placa,
    modelo_veiculo: modeloVeiculo,
    ano_veiculo: anoVeiculo,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: brDateToIso(vencimento1) || null,
    valor_documento: premioTotal,
  };
}

// ============================================================================
// PERFIL GENÉRICO BRASILEIRO (ZERO IA — APÓLICES, BOLETOS, COMPROVANTES E TEXTO)
// ============================================================================

function extractVehiclePlate(text: string): string | null {
  if (!text) return null;
  const patterns = [
    /\bplaca(?:\s+do\s+ve[íi]culo|\s*\/\s*uf|\s+atual)?\s*:?\s*\n?\s*([A-Z]{3}[- ]?\d[A-Z0-9]\d{2})\b/i,
    /\bchassi\s*\/\s*placa\s*:?[^\n]{0,30}?\b([A-Z]{3}[- ]?\d[A-Z0-9]\d{2})\b/i,
    /\bplaca\b[^\n]{0,20}?\b([A-Z]{3}[- ]?\d[A-Z0-9]\d{2})\b/i,
  ];
  for (const rx of patterns) {
    const match = text.match(rx);
    if (match?.[1]) {
      const normalized = match[1].replace(/[- ]/g, '').toUpperCase();
      if (!/^(CEP|CPF|CNPJ|SUSEP|PROPOSTA)/i.test(normalized)) {
        return normalized;
      }
    }
  }
  return null;
}

function cleanVehicleModelCandidate(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = cleanSpaces(raw)
    .replace(/\s+(?:placa|chassi|ano\s*(?:fab|mod)|combust[íi]vel|fipe|c[óo]d\.?\s*fipe|renavam|cor|0\s*km|zero\s*km)\b.*$/i, '')
    .replace(/^[:\-–\s]+|[:\-–\s]+$/g, '');
  if (cleaned.length < 3 || cleaned.length > 75) return null;
  if (
    /^(novo|usado|passeio|particular|nacional|importado|sim|n[aã]o|segurado|propriet[aá]rio|dados\s+do\s+ve[íi]culo|informado|a\s+informar|gasolina|flex|diesel|el[ée]trico|autom[áa]tico|manual)$/i.test(
      cleaned
    )
  ) {
    return null;
  }
  if (/^\d{4}\s*\/\s*\d{4}$/.test(cleaned)) return null;
  return cleaned;
}

function extractVehicleModelAndYear(
  text: string,
  pages?: ExtractedPdfPage[]
): { model: string | null; year: string | null } {
  let model: string | null = null;
  let year: string | null = null;

  const yearPatterns = [
    /\bano\s*(?:fab\.?\s*\/\s*mod\.?|fabrica[cç][aã]o\s*\/\s*modelo|mod\.?\s*\/\s*fab\.?)\s*:?\s*((?:19|20)\d{2}\s*\/\s*(?:19|20)\d{2})\b/i,
    /\bano\s*(?:do\s+)?modelo\s*:?\s*((?:19|20)\d{2})\b/i,
    /\bano\s*\/\s*modelo\s*:?\s*((?:19|20)\d{2}(?:\s*\/\s*(?:19|20)\d{2})?)\b/i,
    /\bano\s*fabrica[cç][aã]o\s*:?\s*((?:19|20)\d{2})\b/i,
  ];
  for (const rx of yearPatterns) {
    const m = text.match(rx);
    if (m?.[1]) {
      year = cleanSpaces(m[1]).replace(/\s*\/\s*/g, '/');
      break;
    }
  }

  const modelPatterns = [
    /(?:marca\s*\/\s*modelo|marca\s+e\s+modelo|descri[cç][aã]o\s+do\s+ve[íi]culo|modelo\s+do\s+ve[íi]culo)\s*:?\s*\n?\s*([A-Za-z0-9À-ÿ][A-Za-z0-9À-ÿ\s./()'-]{2,70}?)(?=\s*(?:\n|placa|chassi|ano\s|fipe|c[óo]d\.?\s*fipe|combust|renavam|$))/i,
    /\bve[íi]culo\s*(?:segurado)?\s*:?\s*([A-Za-z0-9À-ÿ][A-Za-z0-9À-ÿ\s./()'-]{2,65}?)(?=\s*(?:\n|placa|chassi|ano\s|fipe|combust|renavam|$))/i,
    /\bmodelo\s*:?\s*([A-Za-z0-9À-ÿ][A-Za-z0-9À-ÿ\s./()'-]{2,65}?)(?=\s*(?:\n|placa|chassi|ano\s|fipe|combust|renavam|$))/i,
  ];
  for (const rx of modelPatterns) {
    const m = text.match(rx);
    const candidate = cleanVehicleModelCandidate(m?.[1]);
    if (candidate) {
      model = candidate;
      break;
    }
  }

  if (!model && pages && pages.length > 0) {
    const colModel = extractColumnarValueBelow(
      pages,
      /^(?:marca\s*\/\s*modelo|descri[cç][aã]o\s+do\s+ve[íi]culo|modelo\s+do\s+ve[íi]culo|ve[íi]culo|modelo)\s*:?$/i,
      320
    );
    const candidate = cleanVehicleModelCandidate(colModel);
    if (candidate) model = candidate;
  }

  if (!year && pages && pages.length > 0) {
    const colYear = extractColumnarValueBelow(
      pages,
      /^(?:ano\s*(?:fab\.?\s*\/\s*mod\.?|modelo|fabrica[cç][aã]o))\s*:?$/i,
      140
    );
    const ym = colYear.match(/(?:19|20)\d{2}(?:\s*\/\s*(?:19|20)\d{2})?/);
    if (ym) year = ym[0].replace(/\s*\/\s*/g, '/');
  }

  // Append year to model if found and not already contained in model string
  if (model && year && !model.includes(year.slice(-4))) {
    model = `${model} (${year})`;
  }

  return { model, year };
}

function detectDocumentType(text: string): 'apolice' | 'boleto' | 'comprovante' {
  const norm = normalizeAccents(text);
  if (
    /comprovante\s+de\s+pagamento|autenticacao\s+bancaria|pagamento\s+efetuado|pix\s+enviado|recibo\s+de\s+pagamento|transferencia\s+realizada/.test(
      norm
    )
  ) {
    return 'comprovante';
  }
  if (
    /linha\s+digitavel|ficha\s+de\s+compensacao|nosso\s+numero|codigo\s+de\s+barras|boleto\s+bancario|\d{5}\.\d{5}\s+\d{5}\.\d{6}\s+\d{5}\.\d{6}\s+\d\s+\d{14}/.test(
      norm
    )
  ) {
    return 'boleto';
  }
  return 'apolice';
}

function detectGenericRamo(text: string): LocalParsedDocumentResult['ramo'] {
  const head = normalizeAccents(text.slice(0, 1500));
  const full = normalizeAccents(text);

  if (/\b(?:seguro\s+)?residencial\b|\bhabitacional\b|\bimovel\s+residencial\b|\bcondominio\b/.test(head)) {
    return 'Residencial';
  }
  if (/\b(?:seguro\s+)?auto(?:movel)?\b|\bveiculo\s+segurado\b|\bchassi\b|\brcf-?v\b|\bcasco\b/.test(head)) {
    return 'Auto';
  }
  if (/\b(?:seguro\s+)?empresarial\b|\bcompreensivo\s+empresarial\b|\bestabelecimento\s+comercial\b/.test(head)) {
    return 'Empresarial';
  }
  if (/\bseguro\s+de\s+vida\b|\bvida\s+(?:individual|em\s+grupo)\b|\bacidentes\s+pessoais\b/.test(head)) {
    return 'Vida';
  }

  if (/\bchassi\b|\bplaca\b|\bfipe\b/.test(full)) return 'Auto';
  if (/\bresidencial\b|\btipo\s+imovel\b/.test(full)) return 'Residencial';
  if (/\bempresarial\b/.test(full)) return 'Empresarial';
  if (/\binvalidez\s+permanente\b|\bmorte\s+acidental\b|\bassistencia\s+funeral\b/.test(full)) return 'Vida';
  return 'Outros';
}

function extractFirstCpfOrInsuredCnpj(text: string): string {
  // 1) Busca rótulo explícito de CPF/CNPJ do segurado
  const labeled = text.match(
    /(?:cpf\/cnpj|cpf|documento)\s*:?\s*(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/i
  );
  if (labeled) {
    const digits = labeled[1].replace(/\D/g, '');
    if (!KNOWN_INSURER_CNPJS.has(digits)) return labeled[1];
  }

  // 2) Qualquer CPF formatado (CPFs nunca são CNPJ da seguradora)
  const cpf = text.match(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/);
  if (cpf) return cpf[0];

  // 3) CNPJ que não pertença a seguradora conhecida
  const cnpjs = text.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g) ?? [];
  for (const cnpj of cnpjs) {
    const digits = cnpj.replace(/\D/g, '');
    if (!KNOWN_INSURER_CNPJS.has(digits)) return cnpj;
  }

  return '';
}

function extractAddressFromBlock(block: string): ParsedAddress {
  const addr = EMPTY_ADDRESS();
  if (!block) return addr;

  const cepMatch = block.match(/\b(\d{5}-\d{3})\b/);
  if (cepMatch) addr.cep = cepMatch[1];

  const logMatch = block.match(
    /(?:logradouro|endere[cç]o)\s*:?\s*([^\n,;]+?)(?:\s*(?:,|\s+n[°ºo.]*\s*:?|\s+cep|\s+bairro|$))/i
  );
  if (logMatch) addr.logradouro = cleanSpaces(logMatch[1]);

  const numMatch = block.match(/(?:n[úu]mero|n[°ºo.])\s*:?\s*([0-9A-Za-z\/-]+)\b/i);
  if (numMatch) addr.numero = numMatch[1].trim();

  const compMatch = block.match(/complemento\s*:?\s*([^\n,;]{1,40})/i);
  if (compMatch && !/^(bairro|cidade|uf|cep)/i.test(compMatch[1].trim())) {
    addr.complemento = cleanSpaces(compMatch[1]);
  }

  const bairroMatch = block.match(/bairro\s*:?\s*([^\n,;]{2,45}?)(?:\s+(?:cidade|munic[ií]pio|uf|cep)|$)/i);
  if (bairroMatch) addr.bairro = cleanSpaces(bairroMatch[1]);

  const cidadeUfMatch = block.match(
    /(?:cidade|munic[ií]pio)\s*:?\s*([A-Za-zÀ-ÿ\s.'-]{2,40}?)(?:\s*[-/]\s*|\s+uf\s*:?\s*|\s+estado\s*:?\s*)([A-Z]{2})\b/i
  );
  if (cidadeUfMatch) {
    addr.cidade = cleanSpaces(cidadeUfMatch[1]);
    addr.estado = cidadeUfMatch[2].toUpperCase();
  } else {
    const cidadeMatch = block.match(/(?:cidade|munic[ií]pio)\s*:?\s*([^\n,;]{2,40})/i);
    if (cidadeMatch) addr.cidade = cleanSpaces(cidadeMatch[1]);
    const ufMatch = block.match(/\b(?:uf|estado)\s*:?\s*([A-Z]{2})\b/i);
    if (ufMatch) addr.estado = ufMatch[1].toUpperCase();
  }

  return addr;
}

const KNOWN_COVERAGE_CATALOG = [
  { pattern: /inc[eê]ndio(?:,\s*queda\s+de\s+raio|,\s*explos[aã]o)?[^\n]{0,65}/i, fallback: 'Incêndio, Queda de Raio e Explosão' },
  { pattern: /danos\s+el[eé]tricos/i, fallback: 'Danos Elétricos' },
  { pattern: /vendaval(?:,\s*furac[aã]o|[^\n]{0,55}granizo)?/i, fallback: 'Vendaval, Furacão, Ciclone, Tornado e Granizo' },
  { pattern: /roubo\s+e\s+subtra[cç][aã]o\s+de\s+bens[^\n]{0,45}|subtra[cç][aã]o\s+de\s+bens/i, fallback: 'Roubo e Subtração de Bens' },
  { pattern: /despesas\s+com\s+aluguel|perda\s+ou\s+pagamento\s+de\s+aluguel/i, fallback: 'Despesas com Aluguel' },
  { pattern: /rompimento\s+de\s+tubula[cç][oõ]es?|vazamento\s+de\s+tubula[cç][oõ]es?/i, fallback: 'Rompimento de Tubulação' },
  { pattern: /quebra\s+de\s+vidros[^\n]{0,40}|vidros(?:,\s*far[oó]is)?[^\n]{0,35}/i, fallback: 'Quebra de Vidros' },
  { pattern: /responsabilidade\s+civil\s+familiar/i, fallback: 'Responsabilidade Civil Familiar' },
  { pattern: /responsabilidade\s+civil\s+facultativa|rcf-?v|danos\s+materiais\s+a\s+terceiros/i, fallback: 'Terceiros (RCF-V)' },
  { pattern: /colis[aã]o(?:,\s*inc[eê]ndio\s+e\s+roubo)?|compreensiva/i, fallback: 'Compreensiva (Colisão, Incêndio e Roubo)' },
  { pattern: /assist[eê]ncia\s+24\s*h/i, fallback: 'Assistência 24h' },
  { pattern: /alagamento|inunda[cç][aã]o/i, fallback: 'Alagamento / Inundação' },
  { pattern: /impacto\s+de\s+ve[ií]culos/i, fallback: 'Impacto de Veículos' },
  { pattern: /equipamentos\s+eletr[oô]nicos/i, fallback: 'Equipamentos Eletrônicos' },
  { pattern: /lucros\s+cessantes/i, fallback: 'Lucros Cessantes' },
  { pattern: /morte\s+acidental/i, fallback: 'Morte Acidental' },
  { pattern: /invalidez\s+permanente/i, fallback: 'Invalidez Permanente (IPA)' },
  { pattern: /assist[eê]ncia\s+funeral/i, fallback: 'Assistência Funeral' },
];

function extractGenericCoverages(text: string, pages?: ExtractedPdfPage[]): string[] {
  const found: string[] = [];

  // 1) Se houver páginas com coordenadas, tenta ler tabela de Coberturas/Garantias linha a linha
  if (pages && pages.length > 0) {
    for (const page of pages) {
      const covHeading = page.items.find((it) => {
        const norm = normalizeAccents(it.str);
        return (
          it.x < 240 &&
          (norm === 'coberturas' ||
            norm === 'coberturas contratadas' ||
            norm === 'coberturas vigentes' ||
            norm === 'coberturas basicas e adicionais' ||
            norm === 'garantias contratadas' ||
            norm === 'relacao de coberturas')
        );
      });
      if (!covHeading) continue;

      const stopItem = page.items.find((it) => {
        if (it.y >= covHeading.y - 6 || it.x > 220) return false;
        const norm = normalizeAccents(it.str);
        return (
          norm.startsWith('franquia') ||
          norm.startsWith('premio liquido') ||
          norm.startsWith('premio total') ||
          norm.startsWith('assistencia 24') ||
          norm.startsWith('clausula') ||
          norm.startsWith('observacoes')
        );
      });

      const yBottom = stopItem ? stopItem.y + 4 : 60;
      const zoneItems = page.items.filter((it) => it.y < covHeading.y - 6 && it.y > yBottom);

      const rows: Array<{ y: number; items: TextItemPos[] }> = [];
      for (const it of [...zoneItems].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))) {
        const last = rows[rows.length - 1];
        if (last && Math.abs(last.y - it.y) <= 3.5) last.items.push(it);
        else rows.push({ y: it.y, items: [it] });
      }

      for (const row of rows) {
        const ordered = [...row.items].sort((a, b) => a.x - b.x);
        const rightAnchor = ordered.find(
          (it) =>
            it.x >= 220 &&
            /(?:r\$\s*[\d.,]+|\b\d{1,3}(?:\.\d{3})*,\d{2}\b|\bn\/a\b|\bfipe\b|valor\s+de\s+mercado|\d+\s*(?:meses|dias)|contratad|inclus)/i.test(
              it.str
            )
        );
        if (!rightAnchor) continue;
        const leftText = cleanSpaces(
          ordered
            .filter((it) => it.x < rightAnchor.x - 8)
            .map((it) => it.str)
            .join(' ')
        );
        if (leftText && !isCoverageHeaderOrNoise(leftText) && leftText.length <= 130) {
          found.push(leftText);
        }
      }
    }
  }

  // 2) Tenta isolar a seção COBERTURAS no texto corrido antes de FRANQUIAS / CLAUSULAS
  const covSectionMatch = text.match(
    /COBERTURAS([\s\S]{10,3500}?)(?=\n\s*(?:FRANQUIAS|TOTAL\b|ASSIST[ÊE]NCIAS|CL[ÁA]USULAS|DISPOSI[ÇC][ÕO]ES|CANAIS\s+DE\s+ATENDIMENTO)|$)/i
  );
  const scopeText = covSectionMatch ? covSectionMatch[1] : text;

  // Se houver linhas com "Nome da cobertura ... R$ 10.000,00 | N/A | 100% FIPE | X meses"
  if (covSectionMatch) {
    const lines = scopeText.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (isCoverageHeaderOrNoise(line)) continue;
      const m = line.match(
        /^([A-Za-zÀ-ÿ][^0-9R$]{3,95}?)\s+(?:R\$\s*[\d.,]+|\d+\s+(?:meses|dias)|100%\s*FIPE|Valor\s+de\s+Mercado|N\/A\b|Contratad[ao]\b)/i
      );
      if (m) {
        const cleanName = cleanSpaces(m[1]).replace(/[-–:\s]+$/, '');
        if (cleanName.length >= 4 && !isCoverageHeaderOrNoise(cleanName)) {
          found.push(cleanName);
        }
      }
    }
  }

  // Fallback por catálogo brasileiro caso o layout não tenha valores na mesma linha
  if (found.length === 0) {
    for (const item of KNOWN_COVERAGE_CATALOG) {
      if (item.pattern.test(scopeText)) {
        found.push(item.fallback);
      }
    }
  }

  return Array.from(new Set(found));
}

function parseGenericBrazilianDocument(text: string): LocalParsedDocumentResult {
  const tipoDocumento = detectDocumentType(text);
  const seguradora = detectInsurerName(text);
  const ramo = detectGenericRamo(text);

  // Número da apólice
  const apoliceMatch = text.match(
    /(?:n[°ºo.]*\s*(?:da\s+)?)?ap[oó]lice\s*(?:n[°ºo.]*)?\s*:?\s*([0-9][0-9.\-\/]{4,28})/i
  );
  const numeroApolice = apoliceMatch ? apoliceMatch[1].trim() : '';

  // Número da proposta
  const propostaMatch = text.match(
    /(?:n[°ºo.]*\s*(?:da\s+)?)?proposta\s*(?:n[°ºo.]*)?\s*:?\s*([0-9][0-9.\-\/]{2,20})/i
  );
  const numeroProposta = propostaMatch ? propostaMatch[1].trim() : null;

  // Vigência
  let vigenciaInicio = '';
  let vigenciaFim = '';
  const vigRange = text.match(
    /vig[eê]ncia[\s\S]{0,60}?(\d{2}\/\d{2}\/\d{4})[\s\S]{0,40}?(\d{2}\/\d{2}\/\d{4})/i
  );
  if (vigRange) {
    vigenciaInicio = brDateToIso(vigRange[1]);
    vigenciaFim = brDateToIso(vigRange[2]);
  } else {
    const ini = text.match(/in[ií]cio\s+(?:de\s+)?vig[eê]ncia\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i);
    const fim = text.match(/(?:t[eé]rmino|fim)\s+(?:de\s+)?vig[eê]ncia\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i);
    if (ini) vigenciaInicio = brDateToIso(ini[1]);
    if (fim) vigenciaFim = brDateToIso(fim[1]);
  }

  // Nome do segurado
  let nomeSegurado = '';
  const nomePatterns = [
    /(?:nome\s*\/\s*raz[aã]o\s+social|nome\s+do\s+segurado|segurado)\s*:?\s*\n?\s*([A-ZÀ-Ÿ][A-Za-zÀ-ÿ\s.&'-]{3,70}?)(?=\s*(?:\n|cpf|cnpj|documento|tipo\s+pessoa|data\s+nasc|$))/i,
    /(?:pagador|sacado)\s*:?\s*([A-ZÀ-Ÿ][A-Za-zÀ-ÿ\s.&'-]{3,70}?)(?=\s*(?:\n|cpf|cnpj|-|$))/i,
  ];
  for (const rx of nomePatterns) {
    const m = text.match(rx);
    if (m && !/dados\s+do\s+segurado|seguradora|corretora/i.test(m[1])) {
      nomeSegurado = cleanSpaces(m[1]);
      break;
    }
  }

  const cpfCnpj = extractFirstCpfOrInsuredCnpj(text);

  // Telefone e email na seção de segurado (se existir)
  const seguradoBlockMatch = text.match(
    /(?:DADOS\s+DO\s+SEGURADO|SEGURADO)([\s\S]{0,900}?)(?=\n\s*(?:CORRETOR|LOCAL\s+DE\s+RISCO|COBERTURAS|DEMONSTRATIVO|DADOS\s+DO\s+VE[IÍ]CULO)|$)/i
  );
  const seguradoBlock = seguradoBlockMatch ? seguradoBlockMatch[1] : text.slice(0, 1800);

  const phoneMatch = seguradoBlock.match(/\(?\d{2}\)?\s*9?\d{4}[-.\s]?\d{4}/);
  const telefoneSegurado = phoneMatch ? phoneMatch[0].trim() : null;

  const emailMatch = seguradoBlock.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const emailSegurado = emailMatch ? emailMatch[0].trim() : null;

  const enderecoSegurado = extractAddressFromBlock(seguradoBlock);

  // Local de risco
  const riskBlockMatch = text.match(
    /(?:LOCAL\s+DE\s+RISCO(?:\s+PRINCIPAL|\s+\d+)?|ENDERE[ÇC]O\s+DO\s+(?:IM[ÓO]VEL|RISCO))([\s\S]{0,900}?)(?=\n\s*(?:COBERTURAS|FRANQUIAS|DEMONSTRATIVO|ASSIST[ÊE]NCIAS|CL[ÁA]USULAS)|$)/i
  );
  const rawRiskAddress = riskBlockMatch ? extractAddressFromBlock(riskBlockMatch[1]) : EMPTY_ADDRESS();

  const safeLocalRisco =
    rawRiskAddress.logradouro && !isBrokerCorrespondenceAddress(rawRiskAddress)
      ? rawRiskAddress
      : !isBrokerCorrespondenceAddress(enderecoSegurado)
        ? { ...enderecoSegurado }
        : EMPTY_ADDRESS();

  const placa = extractVehiclePlate(text);
  const { model: extractedModel, year: extractedYear } = extractVehicleModelAndYear(text);
  const effectiveRamo: LocalParsedDocumentResult['ramo'] =
    ramo === 'Outros' && (placa || extractedModel) ? 'Auto' : ramo;
  const modeloVeiculo = effectiveRamo === 'Auto' ? extractedModel : null;
  const anoVeiculo = effectiveRamo === 'Auto' ? extractedYear : null;

  const tipoImovelMatch = text.match(/tipo\s+(?:de\s+)?im[oó]vel\s*:?\s*([A-Za-zÀ-ÿ\s/]{2,30})/i);
  const tipoImovel = tipoImovelMatch ? cleanSpaces(tipoImovelMatch[1]) : null;

  // Valor, parcelas, pagamento e vencimento
  const valorMatch = text.match(
    /(?:pr[eê]mio\s+total|valor\s+do\s+documento|valor\s+pago|valor\s+total|valor\s+cobrado)\s*:?\s*(R\$\s*[\d.,]+)/i
  );
  const valorDocumento = valorMatch ? cleanSpaces(valorMatch[1]) : null;

  const parcMatch = text.match(/(?:quantidade\s+de?\s*parcelas|parcelamento|parcelas)\s*:?\s*(\d{1,2})/i);
  const valorParcMatch = text.match(/valor\s+(?:da\s+)?parcela\s*:?\s*(R\$\s*[\d.,]+)/i);
  const meioMatch = text.match(
    /\b(boleto(?:\s+banc[aá]rio)?|d[eé]bito\s+em\s+conta|cart[aã]o\s+de\s+cr[eé]dito|pix|ficha\s+de\s+compensa[cç][aã]o)\b/i
  );

  let formaPagamento = '';
  if (meioMatch && parcMatch) {
    formaPagamento = `${cleanSpaces(meioMatch[1])} - ${parcMatch[1]}x${valorParcMatch ? ` de ${cleanSpaces(valorParcMatch[1])}` : ''}`;
  } else if (parcMatch && valorParcMatch) {
    formaPagamento = `${parcMatch[1]} parcelas de ${cleanSpaces(valorParcMatch[1])}`;
  } else if (meioMatch) {
    formaPagamento = cleanSpaces(meioMatch[1]);
  } else if (parcMatch) {
    formaPagamento = `${parcMatch[1]} parcelas`;
  }

  const vencMatch = text.match(
    /(?:data\s+(?:de\s+)?vencimento(?:\s+1[aª])?|vencimento|data\s+do\s+pagamento)\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i
  );
  const dataVencimento = vencMatch ? brDateToIso(vencMatch[1]) : null;

  const statusPagamento: LocalParsedDocumentResult['status_pagamento'] =
    tipoDocumento === 'comprovante'
      ? 'pago'
      : tipoDocumento === 'boleto'
        ? 'pendente'
        : 'nao_identificado';

  const coberturas = tipoDocumento === 'apolice' ? extractGenericCoverages(text) : [];

  return {
    tipo_documento: tipoDocumento,
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora,
    numero_apolice: numeroApolice,
    numero_proposta: numeroProposta,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo: effectiveRamo,
    endereco_segurado: enderecoSegurado,
    local_risco: {
      ...safeLocalRisco,
      tipo_imovel: tipoImovel,
      placa_veiculo: placa,
      modelo_veiculo: modeloVeiculo,
    },
    coberturas_contratadas: coberturas,
    forma_pagamento: formaPagamento,
    placa_veiculo: placa,
    modelo_veiculo: modeloVeiculo,
    ano_veiculo: anoVeiculo,
    status_pagamento: statusPagamento,
    data_vencimento_ou_pagamento: dataVencimento,
    valor_documento: valorDocumento,
  };
}

// ============================================================================
// PERFIL DEDICADO #2: ZURICH SEGUROS (LEITURA POR COORDENADAS ONBASE / PDF)
// ============================================================================

function normalizeCep(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 8) {
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  }
  return cleanSpaces(raw);
}

function readZurichInlineFields(items: TextItemPos[]): Record<string, string> {
  const map: Record<string, string> = {};
  const ordered = [...items].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

  for (let i = 0; i < ordered.length; i++) {
    const it = ordered[i];
    const colonIdx = it.str.indexOf(':');
    if (colonIdx <= 0) continue;

    const rawKey = it.str.slice(0, colonIdx).trim();
    let rawVal = it.str.slice(colonIdx + 1).trim();

    // Caso o valor venha como item separado logo à direita na mesma linha Y (ex.: "Método de Pagamento:" + "Boleto")
    if (!rawVal) {
      const rightSameRow = ordered.filter(
        (other) =>
          other !== it &&
          Math.abs(other.y - it.y) <= 3 &&
          other.x > it.x + Math.max(20, it.width - 4) &&
          !other.str.includes(':')
      );
      if (rightSameRow.length > 0) {
        rightSameRow.sort((a, b) => a.x - b.x);
        rawVal = cleanSpaces(rightSameRow.map((r) => r.str).join(' '));
      }
    }

    const key = normalizeAccents(rawKey);
    if (key && !(key in map)) {
      map[key] = cleanSpaces(rawVal);
    }
  }

  return map;
}

function detectZurichRamo(page1Header: string, fullText: string): LocalParsedDocumentResult['ramo'] {
  const top = normalizeAccents(page1Header);
  if (top.includes('residencia') || top.includes('residencial') || top.includes('habitacional')) {
    return 'Residencial';
  }
  if (top.includes('auto') || top.includes('automovel') || top.includes('frota')) {
    return 'Auto';
  }
  if (top.includes('empresa') || top.includes('empresarial') || top.includes('patrimonial')) {
    return 'Empresarial';
  }
  if (top.includes('vida') || top.includes('acidentes pessoais')) {
    return 'Vida';
  }
  const all = normalizeAccents(fullText);
  if (all.includes('compreensivo residencial') || all.includes('tipo de residencia')) return 'Residencial';
  if (all.includes('chassi') || all.includes('placa') || all.includes('fipe')) return 'Auto';
  if (all.includes('compreensivo empresarial')) return 'Empresarial';
  if (all.includes('invalidez permanente') || all.includes('morte acidental')) return 'Vida';
  return 'Outros';
}

function readZurichCoverages(pages: ExtractedPdfPage[]): string[] {
  const coverages: string[] = [];

  for (const page of pages) {
    // Encontra o cabeçalho da tabela de Coberturas (se houver nesta página)
    const covHeading = page.items.find(
      (it) => normalizeAccents(it.str) === 'coberturas' && it.x < 200
    );

    let yStart: number | null = null;
    let yEnd = 30; // acima do rodapé "70-1-90-HO-Policy..." (y=23)

    if (covHeading) {
      // Pula possível segunda linha do cabeçalho ("de Indenização" logo abaixo)
      const subHeader = page.items.find(
        (it) =>
          normalizeAccents(it.str).includes('indenizacao') &&
          it.y < covHeading.y &&
          covHeading.y - it.y <= 15
      );
      yStart = (subHeader ? subHeader.y : covHeading.y) - 4;
    } else if (coverages.length > 0) {
      // Continuação da tabela no topo da página seguinte até "Prêmio Líquido Total"
      const totalItem = page.items.find((it) =>
        normalizeAccents(it.str).startsWith('premio liquido total')
      );
      if (totalItem) {
        yStart = 815;
        yEnd = totalItem.y + 4;
      }
    }

    if (yStart === null) continue;

    // Também para caso "Prêmio Líquido Total" apareça na mesma página
    const samePageTotal = page.items.find(
      (it) => it.y < yStart! && normalizeAccents(it.str).startsWith('premio liquido total')
    );
    if (samePageTotal) {
      yEnd = Math.max(yEnd, samePageTotal.y + 4);
    }

    const tableItems = page.items.filter((it) => it.y < yStart! && it.y > yEnd);
    if (tableItems.length === 0) continue;

    // Âncoras de linha pela coluna "Limite Máximo de Indenização" (x entre 200 e 340, valor R$ / N/A / prazo)
    const lmiAnchors = tableItems
      .filter(
        (it) =>
          it.x >= 200 &&
          it.x <= 345 &&
          /^(?:R\$\s*[\d.,]+|N\/A|Contratad[ao]|\d+\s*(?:meses|dias))$/i.test(it.str.trim())
      )
      .sort((a, b) => b.y - a.y);

    const leftItems = tableItems
      .filter((it) => it.x < 215 && !/^R\$/i.test(it.str))
      .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

    if (lmiAnchors.length > 0) {
      // Associa cada item da coluna esquerda à linha de LMI mais próxima verticalmente
      const buckets: TextItemPos[][] = lmiAnchors.map(() => []);
      for (const item of leftItems) {
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let idx = 0; idx < lmiAnchors.length; idx++) {
          const dist = Math.abs(item.y - lmiAnchors[idx].y);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        }
        if (bestIdx !== -1 && bestDist <= 18) {
          buckets[bestIdx].push(item);
        }
      }

      for (const bucket of buckets) {
        const name = cleanSpaces(
          bucket
            .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))
            .map((it) => it.str)
            .join(' ')
        );
        if (name && !isCoverageHeaderOrNoise(name) && !/^premio\s+liquido\s+total/i.test(normalizeAccents(name))) {
          coverages.push(name);
        }
      }
    }
  }

  return Array.from(new Set(coverages));
}

function readZurichPaymentDetails(pages: ExtractedPdfPage[]): {
  premioTotal: string | null;
  formaPagamento: string;
  firstDueDate: string | null;
} {
  let premioTotal: string | null = null;
  let metodoPagamento = '';
  const parcelas: Array<{ num: number; valor: string; vencimento: string }> = [];

  for (const page of pages) {
    // 1) Demonstrativo do Prêmio -> Prêmio Total
    const demoHeading = page.items.find(
      (it) => normalizeAccents(it.str) === 'demonstrativo do premio' && it.x < 150
    );
    const formaHeading = page.items.find(
      (it) => normalizeAccents(it.str) === 'forma de pagamento' && it.x < 150
    );

    if (demoHeading) {
      const yBottom = formaHeading && formaHeading.y < demoHeading.y ? formaHeading.y + 4 : 40;
      const demoItems = page.items.filter((it) => it.y < demoHeading.y && it.y > yBottom);
      const totalLbl = demoItems.find((it) => normalizeAccents(it.str) === 'premio total');
      if (totalLbl) {
        const totalVal = demoItems.find(
          (it) => Math.abs(it.y - totalLbl.y) <= 3 && it.x > totalLbl.x + 20 && /R\$/i.test(it.str)
        );
        if (totalVal) premioTotal = cleanSpaces(totalVal.str);
      }
    }

    // 2) Forma de Pagamento + tabela dupla de parcelas (colunas esquerda x < 285 e direita x >= 285)
    if (formaHeading) {
      const clausulasHeading = page.items.find(
        (it) =>
          it.y < formaHeading.y &&
          it.x < 150 &&
          (normalizeAccents(it.str) === 'clausulas' ||
            normalizeAccents(it.str) === 'assistencia' ||
            normalizeAccents(it.str).startsWith('dados de controle'))
      );
      const yBottom = clausulasHeading ? clausulasHeading.y + 4 : 45;
      const payItems = page.items.filter((it) => it.y < formaHeading.y && it.y > yBottom);

      const payKV = readZurichInlineFields(payItems);
      if (payKV['metodo de pagamento']) {
        metodoPagamento = payKV['metodo de pagamento'];
      }

      // Agrupa linhas da tabela de parcelas abaixo de "Nr. Parcela"
      const nrHeader = payItems.find((it) => normalizeAccents(it.str).startsWith('nr. parcela'));
      if (nrHeader) {
        const tableItems = payItems.filter((it) => it.y < nrHeader.y - 3);
        const rows: Array<{ y: number; items: TextItemPos[] }> = [];
        for (const it of tableItems.sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))) {
          const last = rows[rows.length - 1];
          if (last && Math.abs(last.y - it.y) <= 3) {
            last.items.push(it);
          } else {
            rows.push({ y: it.y, items: [it] });
          }
        }

        const parseHalfRow = (half: TextItemPos[]) => {
          const ordered = [...half].sort((a, b) => a.x - b.x);
          const numItem = ordered.find((it) => /^\d{1,2}$/.test(it.str));
          const valItem = ordered.find((it) => /^R\$\s*[\d.,]+/i.test(it.str));
          const dateItem = ordered.find((it) => /^\d{2}\/\d{2}\/\d{4}$/.test(it.str));
          if (numItem && (valItem || dateItem)) {
            parcelas.push({
              num: Number.parseInt(numItem.str, 10),
              valor: valItem ? cleanSpaces(valItem.str) : '',
              vencimento: dateItem ? brDateToIso(dateItem.str) : '',
            });
          }
        };

        for (const row of rows) {
          parseHalfRow(row.items.filter((it) => it.x < 285));
          parseHalfRow(row.items.filter((it) => it.x >= 285));
        }
      }
    }
  }

  parcelas.sort((a, b) => a.num - b.num);
  const uniqueParcelas = parcelas.filter(
    (p, idx, arr) => arr.findIndex((other) => other.num === p.num) === idx
  );

  const count = uniqueParcelas.length;
  const firstParcela = uniqueParcelas[0];
  const firstDueDate = firstParcela?.vencimento || null;

  let formaPagamento = metodoPagamento;
  if (count > 0) {
    const distinctVals = Array.from(new Set(uniqueParcelas.map((p) => p.valor).filter(Boolean)));
    const prefix = metodoPagamento ? `${metodoPagamento} - ` : '';
    if (count === 1) {
      formaPagamento = `${prefix}À vista${distinctVals[0] ? ` (${distinctVals[0]})` : ''}`;
    } else if (distinctVals.length === 1) {
      formaPagamento = `${prefix}${count} parcelas de ${distinctVals[0]}`;
    } else if (firstParcela?.valor) {
      const restVal = uniqueParcelas[1]?.valor;
      formaPagamento = restVal
        ? `${prefix}${count} parcelas (1ª ${firstParcela.valor} / demais ${restVal})`
        : `${prefix}${count} parcelas (1ª ${firstParcela.valor})`;
    } else {
      formaPagamento = `${prefix}${count} parcelas`;
    }
  }

  return {
    premioTotal,
    formaPagamento,
    firstDueDate,
  };
}

function parseZurichPdfProfile(extracted: ExtractedPdfContent): LocalParsedDocumentResult {
  const page1 = extracted.pages[0];
  const p1Items = page1?.items ?? [];

  const headerText = p1Items
    .filter((it) => it.y >= 680)
    .map((it) => it.str)
    .join(' ');

  const seguradoHeading = p1Items.find(
    (it) => normalizeAccents(it.str) === 'dados do segurado' && it.x < 150
  );
  const riscoHeading = p1Items.find(
    (it) =>
      (normalizeAccents(it.str) === 'dados do local de risco' ||
        normalizeAccents(it.str) === 'local de risco' ||
        normalizeAccents(it.str) === 'dados do veiculo') &&
      it.x < 150
  );
  const coberturasHeading = p1Items.find(
    (it) => normalizeAccents(it.str) === 'coberturas' && it.x < 200
  );

  const ySegurado = seguradoHeading?.y ?? 540;
  const yRisco = riscoHeading?.y ?? 392;
  const yCoberturas = coberturasHeading?.y ?? 180;

  const topPolicyItems = p1Items.filter((it) => it.y < 680 && it.y > ySegurado + 3);
  const seguradoItems = p1Items.filter((it) => it.y < ySegurado - 2 && it.y > yRisco + 3);
  const riscoItems = p1Items.filter((it) => it.y < yRisco - 2 && it.y > yCoberturas + 6);

  const policyFields = readZurichInlineFields(topPolicyItems);
  const seguradoFields = readZurichInlineFields(seguradoItems);
  const riscoFields = readZurichInlineFields(riscoItems);

  const numeroApolice = policyFields['apolice'] || '';
  const numeroProposta = policyFields['proposta'] || null;

  const vigInicioRaw =
    policyFields['inicio vigencia do seguro'] || policyFields['inicio de vigencia'] || '';
  const vigFimRaw =
    policyFields['termino vigencia do seguro'] || policyFields['termino de vigencia'] || '';
  const vigenciaInicio = brDateToIso(vigInicioRaw);
  const vigenciaFim = brDateToIso(vigFimRaw);

  const nomeSegurado =
    seguradoFields['nome completo/razao social'] ||
    seguradoFields['nome/razao social'] ||
    seguradoFields['nome'] ||
    '';
  const cpfCnpj =
    seguradoFields['cnpj/cpf'] ||
    seguradoFields['cpf/cnpj'] ||
    seguradoFields['cpf'] ||
    seguradoFields['cnpj'] ||
    '';
  const telefoneSegurado =
    seguradoFields['telefone'] || seguradoFields['celular'] || null;
  const emailSegurado =
    seguradoFields['e-mail'] || seguradoFields['email'] || null;

  const enderecoSegurado: ParsedAddress = {
    logradouro: seguradoFields['endereco'] || seguradoFields['logradouro'] || '',
    numero: seguradoFields['numero'] || seguradoFields['nº'] || '',
    complemento: seguradoFields['complemento'] || '',
    bairro: seguradoFields['bairro'] || '',
    cidade: seguradoFields['cidade'] || seguradoFields['municipio'] || '',
    estado: (seguradoFields['uf'] || seguradoFields['estado'] || '').toUpperCase(),
    cep: normalizeCep(seguradoFields['cep'] || ''),
  };

  const rawLocalRisco: ParsedAddress = {
    logradouro: riscoFields['endereco'] || riscoFields['logradouro'] || '',
    numero: riscoFields['numero'] || riscoFields['nº'] || '',
    complemento: riscoFields['complemento'] || '',
    bairro: riscoFields['bairro'] || '',
    cidade: riscoFields['cidade'] || riscoFields['municipio'] || '',
    estado: (riscoFields['uf'] || riscoFields['estado'] || '').toUpperCase(),
    cep: normalizeCep(riscoFields['cep'] || ''),
  };

  const safeLocalRisco =
    rawLocalRisco.logradouro && !isBrokerCorrespondenceAddress(rawLocalRisco)
      ? rawLocalRisco
      : !isBrokerCorrespondenceAddress(enderecoSegurado)
        ? { ...enderecoSegurado }
        : EMPTY_ADDRESS();

  const tipoImovel =
    riscoFields['tipo de residencia'] ||
    riscoFields['tipo de imovel'] ||
    riscoFields['tipo imovel'] ||
    null;

  const placa =
    riscoFields['placa'] ||
    extractVehiclePlate(riscoItems.map((i) => i.str).join(' ')) ||
    null;
  const modeloVeiculo =
    riscoFields['modelo'] || riscoFields['marca/modelo'] || riscoFields['veiculo'] || null;

  const coberturas = readZurichCoverages(extracted.pages);
  const payment = readZurichPaymentDetails(extracted.pages);
  const ramo = detectZurichRamo(headerText, extracted.fullText);

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Zurich',
    numero_apolice: numeroApolice || (numeroProposta ? `Proposta ${numeroProposta}` : ''),
    numero_proposta: numeroProposta,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo,
    endereco_segurado: enderecoSegurado,
    local_risco: {
      ...safeLocalRisco,
      tipo_imovel: tipoImovel,
      placa_veiculo: placa,
      modelo_veiculo: modeloVeiculo,
    },
    coberturas_contratadas: coberturas,
    forma_pagamento: payment.formaPagamento,
    placa_veiculo: placa,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: payment.firstDueDate,
    valor_documento: payment.premioTotal,
  };
}

// ============================================================================
// PERFIL DEDICADO #2B: ZURICH SEGUROS — PROPOSTA DE SEGURO (GRADE POR COORDENADAS)
// ============================================================================

function isZurichProposalDocument(extracted: ExtractedPdfContent): boolean {
  const page1Top = (extracted.pages[0]?.items ?? [])
    .filter((it) => it.y >= 680)
    .map((it) => it.str)
    .join(' ');
  const hasProposalHeader = /proposta\s+de\s+seguro/i.test(page1Top);
  const hasPolicyHeader = /opera[cç][aã]o\s*:\s*emiss[aã]o\s+da\s+ap[oó]lice/i.test(
    extracted.pages[0]?.fullText ?? ''
  );
  return hasProposalHeader && !hasPolicyHeader;
}

/**
 * Lê grade de rótulos acima dos valores da Proposta Zurich, suportando rótulos com ":"
 * opcional no final e colunas centralizadas (ex.: Número da Proposta / Data da Proposta).
 */
function readZurichProposalGrid(items: TextItemPos[], knownLabels: string[]): Record<string, string> {
  if (items.length === 0) return {};

  const stripColon = (s: string) => normalizeAccents(s).replace(/:\s*$/, '').trim();
  const normKnown = knownLabels.map(stripColon);
  const isKnownLabel = (s: string) => normKnown.includes(stripColon(s));

  const rows: Array<{ y: number; items: TextItemPos[] }> = [];
  const sorted = [...items].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
  for (const it of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 3) {
      last.items.push(it);
    } else {
      rows.push({ y: it.y, items: [it] });
    }
  }

  const labelRowIndices: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const rowItems = rows[i].items;
    const matchCount = rowItems.filter((it) => isKnownLabel(it.str)).length;
    if (matchCount > 0 && matchCount >= Math.ceil(rowItems.length * 0.5)) {
      labelRowIndices.push(i);
    }
  }

  const values: Record<string, string> = {};

  for (let li = 0; li < labelRowIndices.length; li++) {
    const rowIdx = labelRowIndices[li];
    const nextLabelRowIdx = labelRowIndices[li + 1];
    const labelRow = rows[rowIdx];
    const yMax = labelRow.y - 3;
    const yMin = nextLabelRowIdx !== undefined ? rows[nextLabelRowIdx].y + 3 : -Infinity;

    const labelsInRow = [...labelRow.items].sort((a, b) => a.x - b.x);
    for (let c = 0; c < labelsInRow.length; c++) {
      const lbl = labelsInRow[c];
      const prevLbl = labelsInRow[c - 1];
      const nextLbl = labelsInRow[c + 1];

      // Limites horizontais flexíveis para acomodar rótulos/valores centralizados
      const prevEnd = prevLbl ? prevLbl.x + Math.max(prevLbl.width, 20) : 0;
      const xMin = prevLbl ? Math.min(lbl.x - 10, (prevEnd + lbl.x) / 2) : 0;
      const lblEnd = lbl.x + Math.max(lbl.width, 20);
      const xMax = nextLbl ? Math.max(lblEnd + 6, (lblEnd + nextLbl.x) / 2) : Infinity;

      const cellItems = items
        .filter((it) => it.y < yMax && it.y > yMin && it.x >= xMin && it.x < xMax)
        .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

      const key = stripColon(lbl.str);
      const joined = cleanSpaces(cellItems.map((it) => it.str).join(' '));
      if (joined && !values[key]) {
        values[key] = joined;
      }
    }
  }

  return values;
}

function parseZurichProposalPdfProfile(extracted: ExtractedPdfContent): LocalParsedDocumentResult {
  const page1 = extracted.pages[0];
  const p1Items = page1?.items ?? [];

  const headerText = p1Items
    .filter((it) => it.y >= 735)
    .map((it) => it.str)
    .join(' ');

  const findHeadingY = (items: TextItemPos[], matcher: (norm: string) => boolean, fallback: number) => {
    const found = items.find((it) => it.x >= 120 && it.x <= 360 && matcher(normalizeAccents(it.str)));
    return found ? found.y : fallback;
  };

  const ySeguro = findHeadingY(p1Items, (s) => s === 'dados do seguro', 716);
  const ySegurado = findHeadingY(p1Items, (s) => s === 'dados do segurado', 607);
  const yItem = findHeadingY(
    p1Items,
    (s) => s === 'dados do item' || s === 'dados do local de risco' || s === 'dados do veiculo',
    497
  );
  const yCoberturas = findHeadingY(p1Items, (s) => s.startsWith('coberturas'), 308);
  const yQuestionario = findHeadingY(
    p1Items,
    (s) => s === 'questionario' || s === 'sistemas protecionais' || s === 'clausulas',
    152
  );

  const seguroItems = p1Items.filter((it) => it.y < ySeguro - 2 && it.y > ySegurado + 3);
  const seguradoItems = p1Items.filter((it) => it.y < ySegurado - 2 && it.y > yItem + 3);
  const itemItems = p1Items.filter((it) => it.y < yItem - 2 && it.y > yCoberturas + 3);
  const covItems = p1Items.filter((it) => it.y < yCoberturas - 2 && it.y > yQuestionario + 3);

  const seguroFields = readZurichProposalGrid(seguroItems, [
    'Número da Proposta',
    'Data da Proposta',
    'Versão',
    'Total de Itens',
    'Tipo de Cálculo',
    'Segurado',
    'CPF',
    'CNPJ',
    'CPF/CNPJ',
    'Vigência do Seguro',
    'Limite Máximo de Garantia (R$)',
  ]);

  const seguradoFields = readZurichProposalGrid(seguradoItems, [
    'Nome',
    'Nome Completo',
    'Nome/Razão Social',
    'Tipo de Pessoa',
    'CPF',
    'CNPJ',
    'CPF/CNPJ',
    'Telefone',
    'Celular',
    'E-mail',
    'Email',
    'Endereço Residencial',
    'Endereço',
    'Logradouro',
    'Número',
    'Complemento',
    'Bairro',
    'Cidade',
    'Estado',
    'UF',
    'CEP',
  ]);

  const itemFields = readZurichProposalGrid(itemItems, [
    'Número do Item',
    'Tipo de Residência:',
    'Tipo de Imóvel:',
    'Tipo de Localidade:',
    'Tipo de Contratação',
    'Tipo de Seguro',
    'Histórico de Sinistro:',
    'Valor L.M.I. (R$):',
    'Endereço do Risco',
    'Endereço',
    'Logradouro',
    'Número:',
    'Complemento:',
    'Bairro',
    'Cidade:',
    'UF:',
    'Estado:',
    'CEP:',
    'Placa',
    'Modelo',
    'Veículo',
  ]);

  // Número da proposta (grade ou cabeçalho "PROPOSTA DE SEGURO Nº 1402756541")
  let numeroProposta = seguroFields['numero da proposta'] || '';
  if (!numeroProposta) {
    const headerProp = headerText.match(/PROPOSTA\s+DE\s+SEGURO\s*N[°ºo.]*:?\s*([0-9.\-\/]+)/i);
    if (headerProp) numeroProposta = headerProp[1].trim();
  }

  // Vigência ("Das 24 horas do dia 19/10/2026 até as 24 horas do dia 19/10/2027")
  const vigRaw = seguroFields['vigencia do seguro'] || '';
  const vigDates = vigRaw.match(/\d{2}\/\d{2}\/\d{4}/g) ?? [];
  const vigenciaInicio = brDateToIso(vigDates[0]);
  const vigenciaFim = brDateToIso(vigDates[1]);

  const nomeSegurado =
    seguradoFields['nome'] ||
    seguradoFields['nome completo'] ||
    seguradoFields['nome/razao social'] ||
    seguroFields['segurado'] ||
    '';

  const cpfCnpj =
    seguradoFields['cpf'] ||
    seguradoFields['cnpj'] ||
    seguradoFields['cpf/cnpj'] ||
    seguroFields['cpf'] ||
    seguroFields['cnpj'] ||
    '';

  const telefoneSegurado = seguradoFields['telefone'] || seguradoFields['celular'] || null;
  const emailSegurado = seguradoFields['e-mail'] || seguradoFields['email'] || null;

  const enderecoSegurado: ParsedAddress = {
    logradouro:
      seguradoFields['endereco residencial'] ||
      seguradoFields['endereco'] ||
      seguradoFields['logradouro'] ||
      '',
    numero: seguradoFields['numero'] || '',
    complemento: seguradoFields['complemento'] || '',
    bairro: seguradoFields['bairro'] || '',
    cidade: seguradoFields['cidade'] || '',
    estado: (seguradoFields['estado'] || seguradoFields['uf'] || '').toUpperCase(),
    cep: normalizeCep(seguradoFields['cep'] || ''),
  };

  const rawLocalRisco: ParsedAddress = {
    logradouro:
      itemFields['endereco do risco'] ||
      itemFields['endereco'] ||
      itemFields['logradouro'] ||
      '',
    numero: itemFields['numero'] || '',
    complemento: itemFields['complemento'] || '',
    bairro: itemFields['bairro'] || '',
    cidade: itemFields['cidade'] || '',
    estado: (itemFields['uf'] || itemFields['estado'] || '').toUpperCase(),
    cep: normalizeCep(itemFields['cep'] || ''),
  };

  const safeLocalRisco =
    rawLocalRisco.logradouro && !isBrokerCorrespondenceAddress(rawLocalRisco)
      ? rawLocalRisco
      : !isBrokerCorrespondenceAddress(enderecoSegurado)
        ? { ...enderecoSegurado }
        : EMPTY_ADDRESS();

  const tipoImovel = itemFields['tipo de residencia'] || itemFields['tipo de imovel'] || null;
  const placa =
    itemFields['placa'] ||
    extractVehiclePlate(itemItems.map((i) => i.str).join(' ')) ||
    null;
  const modeloVeiculo = itemFields['modelo'] || itemFields['veiculo'] || null;

  // Coberturas da Proposta Zurich (coluna esquerda x < 250 abaixo do cabeçalho até "Prêmio Líquido")
  const coberturas: string[] = [];
  const covRows: Array<{ y: number; items: TextItemPos[] }> = [];
  for (const it of [...covItems].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))) {
    const last = covRows[covRows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it);
    else covRows.push({ y: it.y, items: [it] });
  }
  for (const row of covRows) {
    const rowNorm = normalizeAccents(row.items.map((i) => i.str).join(' '));
    if (rowNorm.includes('limite maximo de indenizacao') || rowNorm.includes('franquia:')) {
      continue;
    }
    if (rowNorm.startsWith('premio liquido') || rowNorm.startsWith('total')) {
      break;
    }
    const leftText = cleanSpaces(
      row.items
        .filter((i) => i.x < 250)
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str)
        .join(' ')
    );
    if (!leftText || isCoverageHeaderOrNoise(leftText)) continue;
    const hasNumericRight = row.items.some(
      (i) => i.x >= 250 && /[\d.,]+|\bN\/A\b|\bmeses\b|\bdias\b|contratad|%/i.test(i.str)
    );
    if (leftText && (hasNumericRight || coberturas.length === 0)) {
      coberturas.push(leftText);
    } else if (leftText && coberturas.length > 0) {
      coberturas[coberturas.length - 1] = cleanSpaces(
        `${coberturas[coberturas.length - 1]} ${leftText}`
      );
    }
  }

  // Demonstrativo do Prêmio + Forma de Pagamento (geralmente Página 2)
  let premioTotal: string | null = null;
  let metodoPagamento = '';
  const parcelas: Array<{ num: number; metodo: string; valor: string }> = [];

  for (const page of extracted.pages) {
    const demoHeading = page.items.find(
      (it) => it.x >= 100 && normalizeAccents(it.str).startsWith('demonstrativo do premio')
    );
    const formaHeading = page.items.find(
      (it) => it.x >= 100 && normalizeAccents(it.str).startsWith('forma de pagamento')
    );
    const infoHeading = page.items.find(
      (it) =>
        it.x >= 100 &&
        (normalizeAccents(it.str).startsWith('informacoes complementares') ||
          normalizeAccents(it.str).startsWith('observacoes'))
    );

    if (demoHeading) {
      const yBot = formaHeading && formaHeading.y < demoHeading.y ? formaHeading.y + 3 : 40;
      const demoItems = page.items.filter((it) => it.y < demoHeading.y - 2 && it.y > yBot);
      const demoGrid = readZurichProposalGrid(demoItems, [
        'Prêmio Líquido',
        'Adicional de Fracionamento',
        'IOF',
        'Prêmio Total',
      ]);
      if (demoGrid['premio total']) {
        const rawTotal = demoGrid['premio total'];
        premioTotal = /^R\$/i.test(rawTotal) ? rawTotal : `R$ ${rawTotal}`;
      }
    }

    if (formaHeading) {
      const yBot = infoHeading && infoHeading.y < formaHeading.y ? infoHeading.y + 3 : 40;
      const payItems = page.items.filter((it) => it.y < formaHeading.y - 2 && it.y > yBot);
      const payRows: Array<{ y: number; items: TextItemPos[] }> = [];
      for (const it of [...payItems].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))) {
        const last = payRows[payRows.length - 1];
        if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it);
        else payRows.push({ y: it.y, items: [it] });
      }
      for (const row of payRows) {
        const ordered = [...row.items].sort((a, b) => a.x - b.x);
        const numItem = ordered.find((i) => /^\d{1,2}$/.test(i.str) && i.x < 120);
        const valItem = ordered.find((i) => /R\$\s*[\d.,]+/i.test(i.str));
        const methodItems = ordered.filter(
          (i) => i !== numItem && i !== valItem && i.x >= 120 && i.x < 440
        );
        const rowMethod = cleanSpaces(methodItems.map((i) => i.str).join(' '));
        if (numItem && (valItem || rowMethod)) {
          parcelas.push({
            num: Number.parseInt(numItem.str, 10),
            metodo: rowMethod,
            valor: valItem ? cleanSpaces(valItem.str) : '',
          });
          if (!metodoPagamento && rowMethod) metodoPagamento = rowMethod;
        }
      }
    }
  }

  parcelas.sort((a, b) => a.num - b.num);
  const uniqueParcelas = parcelas.filter(
    (p, idx, arr) => arr.findIndex((other) => other.num === p.num) === idx
  );

  let formaPagamento = metodoPagamento;
  if (uniqueParcelas.length > 0) {
    const count = uniqueParcelas.length;
    const distinctVals = Array.from(new Set(uniqueParcelas.map((p) => p.valor).filter(Boolean)));
    const prefix = metodoPagamento ? `${metodoPagamento} - ` : '';
    if (count === 1) {
      formaPagamento = `${prefix}À vista${distinctVals[0] ? ` (${distinctVals[0]})` : ''}`;
    } else if (distinctVals.length === 1) {
      formaPagamento = `${prefix}${count} parcelas de ${distinctVals[0]}`;
    } else if (uniqueParcelas[0]?.valor) {
      const secondVal = uniqueParcelas[1]?.valor;
      formaPagamento = secondVal
        ? `${prefix}${count} parcelas (1ª ${uniqueParcelas[0].valor} / demais ${secondVal})`
        : `${prefix}${count} parcelas (1ª ${uniqueParcelas[0].valor})`;
    } else {
      formaPagamento = `${prefix}${count} parcelas`;
    }
  }

  const ramo = detectZurichRamo(headerText, extracted.fullText);

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Zurich',
    numero_apolice: numeroProposta ? `Proposta ${numeroProposta}` : '',
    numero_proposta: numeroProposta || null,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo,
    endereco_segurado: enderecoSegurado,
    local_risco: {
      ...safeLocalRisco,
      tipo_imovel: tipoImovel,
      placa_veiculo: placa,
      modelo_veiculo: modeloVeiculo,
    },
    coberturas_contratadas: Array.from(new Set(coberturas)),
    forma_pagamento: formaPagamento,
    placa_veiculo: placa,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: null,
    valor_documento: premioTotal,
  };
}

// ============================================================================
// PERFIL DEDICADO: POTTENCIAL SEGURADORA (APÓLICE E PROPOSTA · POR COORDENADAS)
// ============================================================================

function isPottencialDocument(fullText: string): boolean {
  const norm = normalizeAccents(fullText);
  return (
    norm.includes('pottencial seguradora') ||
    norm.includes('pottencial residencial') ||
    norm.includes('pottencial empresarial') ||
    norm.includes('www.pottencial.com.br') ||
    /11\.?699\.?534\/?0001-?74/.test(fullText) ||
    /susep\s*:\s*03069\b/i.test(fullText)
  );
}

function findPottencialMainPage(extracted: ExtractedPdfContent): ExtractedPdfPage | undefined {
  return (
    extracted.pages.find((p) => {
      const norm = normalizeAccents(p.fullText);
      return (
        norm.includes('vigencia do seguro') &&
        (norm.includes('segurado') || norm.includes('endereco do imovel'))
      );
    }) ?? extracted.pages[0]
  );
}

function isPottencialProposalDocument(extracted: ExtractedPdfContent): boolean {
  const mainPage = findPottencialMainPage(extracted);
  if (!mainPage) return false;
  const bannerText = normalizeAccents(
    mainPage.items
      .filter((it) => it.y >= 675)
      .map((it) => it.str)
      .join(' ')
  );
  const hasApolice =
    bannerText.includes('numero da apolice') ||
    /\bapolice\b/.test(bannerText);
  if (hasApolice) return false;
  return (
    bannerText.includes('proposta') ||
    normalizeAccents(extracted.fullText).includes('esta e a sua proposta do seguro pottencial')
  );
}

function detectPottencialRamo(headerText: string, fullText: string): LocalParsedDocumentResult['ramo'] {
  const normHeader = normalizeAccents(headerText);
  const normFull = normalizeAccents(fullText);
  if (normHeader.includes('residencial') || normFull.includes('compreensivo residencial')) {
    return 'Residencial';
  }
  if (normHeader.includes('empresarial') || normFull.includes('compreensivo empresarial')) {
    return 'Empresarial';
  }
  if (normHeader.includes('auto') || normHeader.includes('automovel') || normFull.includes('chassi')) {
    return 'Auto';
  }
  if (normHeader.includes('vida')) {
    return 'Vida';
  }
  return 'Residencial';
}

function toTitleCaseCityPottencial(city: string): string {
  const cleaned = cleanSpaces(city);
  if (!cleaned) return '';
  const lowers = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);
  return cleaned
    .toLowerCase()
    .split(' ')
    .map((word, idx) =>
      idx > 0 && lowers.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(' ');
}

function fixPottencialLigatures(text: string): string {
  return cleanSpaces(text).replace(/([A-Za-zÀ-ÿ])\s+(fi|fl)\s+([a-zà-ÿ])/g, '$1$2$3');
}

function parsePottencialAddressLine(rawLine: string): ParsedAddress {
  const addr = EMPTY_ADDRESS();
  let working = cleanSpaces(rawLine);
  if (!working) return addr;

  // Ex Proposta: "LINHA MAZURANA , 0 - 0 - ZONA RURAL - DOIS VIZINHOS/PR - CEP: 85660000"
  // Ex Apólice:  "RUA CB ALCY FRANCISCO ANDRADE, 100 - CASA MADEIRA - SANTA LUZIA - DOIS VIZINHOS/PR - CEP: 85660000"
  const cepMatch = working.match(/(?:[-,]\s*)?CEP\s*:?\s*(\d{5})-?(\d{3})/i);
  if (cepMatch) {
    addr.cep = `${cepMatch[1]}-${cepMatch[2]}`;
    working = cleanSpaces(working.slice(0, cepMatch.index).replace(/[-,\s]+$/, ''));
  }

  // Cidade/UF ao final
  const cityUfMatch = working.match(/(?:^|\s-\s)([^-/]+?)\s*\/\s*([A-Z]{2})$/i);
  if (cityUfMatch) {
    addr.cidade = toTitleCaseCityPottencial(cityUfMatch[1]);
    addr.estado = cityUfMatch[2].toUpperCase();
    working = cleanSpaces(working.slice(0, cityUfMatch.index).replace(/[-,\s]+$/, ''));
  }

  // Restante separado por " - " (ex: ["RUA ..., 100", "CASA MADEIRA", "SANTA LUZIA"])
  const parts = working
    .split(/\s+-\s+/)
    .map((p) => cleanSpaces(p))
    .filter(Boolean);

  if (parts.length >= 3) {
    addr.bairro = parts[parts.length - 1];
    const comp = parts.slice(1, -1).join(' - ').trim();
    addr.complemento = comp === '0' || comp === '-' ? '' : comp;
    working = parts[0];
  } else if (parts.length === 2) {
    addr.bairro = parts[1];
    working = parts[0];
  } else if (parts.length === 1) {
    working = parts[0];
  }

  // Logradouro , Número
  const commaIdx = working.lastIndexOf(',');
  if (commaIdx !== -1) {
    addr.logradouro = cleanSpaces(working.slice(0, commaIdx));
    addr.numero = cleanSpaces(working.slice(commaIdx + 1));
  } else {
    addr.logradouro = cleanSpaces(working);
  }

  return addr;
}

function parsePottencialPdfProfile(extracted: ExtractedPdfContent): LocalParsedDocumentResult {
  // Na Proposta os dados principais estão na Página 1; na Apólice estão na Página 3 (após capa e carta de boas-vindas)
  const mainPage = findPottencialMainPage(extracted);
  const p1Items = mainPage?.items ?? [];

  // 1) Cabeçalho (y >= 675): produto à esquerda, número da apólice/proposta à direita (x >= 445)
  const headerLeft = cleanSpaces(
    p1Items
      .filter((it) => it.y >= 675 && it.x < 445)
      .sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x))
      .map((it) => it.str)
      .join(' ')
  );
  const headerRightItems = p1Items
    .filter((it) => it.y >= 675 && it.x >= 445)
    .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
  const headerRightText = cleanSpaces(headerRightItems.map((it) => it.str).join(' '));

  let numeroApolice = '';
  let numeroProposta = '';

  const apoliceMatch = headerRightText.match(/N[ÚU]MERO\s+DA\s+AP[ÓO]LICE\s+([0-9./-]{4,})/i);
  if (apoliceMatch) {
    numeroApolice = cleanSpaces(apoliceMatch[1]);
  }
  const propostaMatch = headerRightText.match(/N[ÚU]MERO\s+DA\s+PROPOSTA\s+([0-9./-]{4,})/i);
  if (propostaMatch) {
    numeroProposta = cleanSpaces(propostaMatch[1]);
  }

  // Fallback global se vier fora do banner direito
  if (!numeroApolice) {
    const m = extracted.fullText.match(/N[ÚU]MERO\s+DA\s+AP[ÓO]LICE\s*:?\s*([0-9./-]{5,})/i);
    if (m) numeroApolice = cleanSpaces(m[1]);
  }
  if (!numeroProposta) {
    const m = extracted.fullText.match(/N[ÚU]MERO\s+DA\s+PROPOSTA\s*:?\s*([0-9./-]{5,})/i);
    if (m) numeroProposta = cleanSpaces(m[1]);
  }

  // 2) Coluna principal direita na página de dados (x >= 215 — na Apólice começa em x=230, na Proposta em x=245)
  const cobHeadingMain = p1Items.find(
    (it) => it.x < 100 && normalizeAccents(it.str) === 'coberturas'
  );
  const yMainBottom = cobHeadingMain ? cobHeadingMain.y + 4 : 425;
  const mainItems = p1Items.filter((it) => it.x >= 215 && it.y >= yMainBottom && it.y <= 665);
  const findSectionY = (titleNorm: string): number | null => {
    const found = mainItems.find((it) => normalizeAccents(it.str) === titleNorm);
    return found ? found.y : null;
  };

  const ySegurado = findSectionY('segurado') ?? 636;
  const yVigencia = findSectionY('vigencia do seguro') ?? 580;
  const yEndereco =
    findSectionY('endereco do imovel segurado') ??
    findSectionY('endereco do risco') ??
    findSectionY('local de risco') ??
    555;
  const yDadosImovel = findSectionY('dados do imovel') ?? 520;
  const renovacaoItem = mainItems.find((it) =>
    normalizeAccents(it.str).startsWith('renovacao da apolice')
  );
  const yDadosImovelBottom = renovacaoItem ? renovacaoItem.y + 3 : yMainBottom;

  // 2a) SEGURADO
  const seguradoItems = mainItems.filter((it) => it.y < ySegurado - 2 && it.y > yVigencia + 2);
  let nomeSegurado = '';
  let cpfCnpj = '';
  let telefoneSegurado: string | null = null;
  let emailSegurado: string | null = null;

  // Agrupar linhas dentro da seção SEGURADO
  const segRows: Array<{ y: number; items: TextItemPos[] }> = [];
  for (const it of [...seguradoItems].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))) {
    const last = segRows[segRows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it);
    else segRows.push({ y: it.y, items: [it] });
  }

  for (const row of segRows) {
    const ordered = [...row.items].sort((a, b) => a.x - b.x);
    const rowText = cleanSpaces(ordered.map((i) => i.str).join(' '));
    const normRow = normalizeAccents(rowText);

    if (normRow.startsWith('telefone')) {
      const val = cleanSpaces(rowText.replace(/^telefone\s*:?\s*/i, ''));
      if (val) telefoneSegurado = val;
      continue;
    }
    if (normRow.startsWith('e-mail') || normRow.startsWith('email')) {
      const val = cleanSpaces(rowText.replace(/^e-?mail\s*:?\s*/i, ''));
      const lowerVal = val.toLowerCase();
      if (
        val &&
        !lowerVal.includes('dilamarseguros.com.br') &&
        !lowerVal.includes('santiniseguros.com.br')
      ) {
        emailSegurado = val;
      }
      continue;
    }

    const docLabelIdx = ordered.findIndex((i) => /^(cpf|cnpj)\s*:?$/i.test(i.str.trim()));
    if (docLabelIdx !== -1) {
      const leftName = cleanSpaces(ordered.slice(0, docLabelIdx).map((i) => i.str).join(' '));
      const rightDoc = cleanSpaces(ordered.slice(docLabelIdx + 1).map((i) => i.str).join(' '));
      if (leftName && !nomeSegurado) nomeSegurado = leftName;
      if (rightDoc && !cpfCnpj) cpfCnpj = rightDoc;
    } else if (!nomeSegurado && rowText.length >= 3 && !/\d{3}\.\d{3}/.test(rowText)) {
      nomeSegurado = rowText;
    }
  }

  // 2b) VIGÊNCIA DO SEGURO
  const vigItems = mainItems
    .filter((it) => it.y < yVigencia - 2 && it.y > yEndereco + 2)
    .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
  const vigText = cleanSpaces(vigItems.map((i) => i.str).join(' '));
  const vigDates = Array.from(vigText.matchAll(/(\d{2}\/\d{2}\/\d{4})/g)).map((m) => m[1]);
  const vigenciaInicio = vigDates[0] ? brDateToIso(vigDates[0]) : '';
  const vigenciaFim = vigDates[1] ? brDateToIso(vigDates[1]) : '';

  // 2c) ENDEREÇO DO IMÓVEL SEGURADO
  const addrItems = mainItems
    .filter((it) => it.y < yEndereco - 2 && it.y > yDadosImovel + 2)
    .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
  const addrRawLine = cleanSpaces(addrItems.map((i) => i.str).join(' '));
  const parsedRiskAddr = parsePottencialAddressLine(addrRawLine);
  const safeRiskAddr = isBrokerCorrespondenceAddress(parsedRiskAddr)
    ? EMPTY_ADDRESS()
    : parsedRiskAddr;

  // 2d) DADOS DO IMÓVEL (Tipo de imóvel / Tipo de utilização / Tipo de construção)
  const dadosImovelItems = mainItems.filter(
    (it) => it.y < yDadosImovel - 2 && it.y >= yDadosImovelBottom
  );
  const readDadosImovelField = (labelNorm: string, xMin: number, xMax: number): string => {
    const labelItem = dadosImovelItems.find(
      (it) =>
        it.x >= xMin &&
        it.x <= xMax &&
        normalizeAccents(it.str).startsWith(labelNorm)
    );
    if (!labelItem) return '';
    const isFieldLabel = (s: string) => {
      const t = s.trim();
      const n = normalizeAccents(t);
      return (
        /:$/.test(t) ||
        n.startsWith('tipo de ') ||
        n.startsWith('valor do ') ||
        n.startsWith('renovacao')
      );
    };
    // Valores na mesma linha à direita do label, parando antes de qualquer próximo rótulo
    const sameLineSorted = dadosImovelItems
      .filter(
        (it) =>
          it !== labelItem &&
          Math.abs(it.y - labelItem.y) <= 3 &&
          it.x > labelItem.x &&
          it.x < xMax
      )
      .sort((a, b) => a.x - b.x);
    const sameLineVals: string[] = [];
    for (const it of sameLineSorted) {
      if (isFieldLabel(it.str)) break;
      sameLineVals.push(it.str);
    }
    // Possível continuação na linha imediatamente abaixo (ex: "Chácaras, Sítios ou" / "Fazendas"),
    // apenas se essa linha não tiver um novo rótulo na mesma faixa horizontal
    const belowCandidates = dadosImovelItems.filter(
      (it) =>
        it.y < labelItem.y - 4 &&
        it.y >= labelItem.y - 18 &&
        it.x >= labelItem.x - 4 &&
        it.x < xMax
    );
    const nextLineVals = belowCandidates.some((it) => isFieldLabel(it.str))
      ? []
      : belowCandidates
          .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))
          .map((it) => it.str);
    return cleanSpaces([...sameLineVals, ...nextLineVals].join(' '));
  };

  const tipoImovelBase = readDadosImovelField('tipo de imovel', 385, 580);
  const tipoUtilizacao = readDadosImovelField('tipo de utilizacao', 215, 398);
  const tipoConstrucao = readDadosImovelField('tipo de construcao', 385, 580);
  const tipoImovelParts = [tipoImovelBase, tipoUtilizacao, tipoConstrucao].filter(Boolean);
  const tipoImovel = tipoImovelParts.length > 0 ? tipoImovelParts.join(' · ') : null;

  // 3) COBERTURAS & ASSISTÊNCIA (página de dados e eventuais páginas seguintes com tabela COBERTURAS)
  const coberturas: string[] = [];
  for (const page of extracted.pages) {
    const cobHeading = page.items.find(
      (it) => it.x < 100 && normalizeAccents(it.str) === 'coberturas'
    );
    const assistHeading = page.items.find(
      (it) => it.x < 100 && normalizeAccents(it.str) === 'assistencia'
    );

    if (cobHeading) {
      const yBottom = assistHeading && assistHeading.y < cobHeading.y ? assistHeading.y + 4 : 60;
      const tableItems = page.items.filter(
        (it) => it.y < cobHeading.y - 4 && it.y > yBottom
      );

      // Cada linha de cobertura tem um "R$ ..." ou "N/A" na coluna VALOR SEGURADO (x entre 185 e 305)
      const valorRows = tableItems
        .filter(
          (it) =>
            it.x >= 185 &&
            it.x <= 305 &&
            /^(?:R\$\s*[\d.,]+|N\/A|Contratad[ao]|\d+\s*(?:meses|dias))$/i.test(it.str.trim())
        )
        .sort((a, b) => b.y - a.y);

      const leftNameItems = tableItems
        .filter((it) => it.x >= 20 && it.x < 185)
        .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

      if (valorRows.length > 0) {
        const buckets = valorRows.map((vr) => ({ y: vr.y, parts: [] as TextItemPos[] }));
        for (const nameItem of leftNameItems) {
          let bestIdx = -1;
          let bestDist = Infinity;
          for (let i = 0; i < buckets.length; i++) {
            const dist = Math.abs(nameItem.y - buckets[i].y);
            if (dist < bestDist) {
              bestDist = dist;
              bestIdx = i;
            }
          }
          if (bestIdx !== -1 && bestDist <= 24) {
            buckets[bestIdx].parts.push(nameItem);
          }
        }

        for (const bucket of buckets) {
          const joined = fixPottencialLigatures(
            bucket.parts
              .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))
              .map((p) => p.str)
              .join(' ')
          );
          if (joined && !isCoverageHeaderOrNoise(joined)) coberturas.push(joined);
        }
      }
    }

    if (assistHeading) {
      // Primeira linha de título logo abaixo de ASSISTÊNCIA (ex: "Assistência Essencial - 24 horas")
      const assistTitleItems = page.items
        .filter(
          (it) =>
            it.x >= 20 &&
            it.x < 450 &&
            it.y < assistHeading.y - 4 &&
            it.y >= assistHeading.y - 26
        )
        .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
      if (assistTitleItems.length > 0) {
        const firstY = assistTitleItems[0].y;
        const titleLine = fixPottencialLigatures(
          assistTitleItems
            .filter((it) => Math.abs(it.y - firstY) <= 3)
            .map((it) => it.str)
            .join(' ')
        );
        if (titleLine && titleLine.length <= 80) {
          coberturas.push(titleLine);
        }
      }
    }
  }

  // 4) VALOR DO SEGURO & FORMAS DE PAGAMENTO (geralmente Página 2)
  let valorDocumento: string | null = null;
  let formaPagamento = '';

  for (const page of extracted.pages) {
    const valHeading = page.items.find(
      (it) => it.x < 120 && normalizeAccents(it.str) === 'valor do seguro'
    );
    const payHeading = page.items.find(
      (it) =>
        it.x < 120 &&
        (normalizeAccents(it.str) === 'formas de pagamento' ||
          normalizeAccents(it.str) === 'forma de pagamento')
    );
    const corretorHeading = page.items.find(
      (it) => it.x < 120 && normalizeAccents(it.str) === 'corretor'
    );

    if (valHeading && !valorDocumento) {
      const yBot = payHeading && payHeading.y < valHeading.y ? payHeading.y + 4 : 400;
      const valText = cleanSpaces(
        page.items
          .filter((it) => it.y < valHeading.y - 2 && it.y > yBot)
          .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))
          .map((it) => it.str)
          .join(' ')
      );
      const totalMatch = valText.match(/(?:Valor\s+total|Pr[êe]mio\s+Total)\s*:?\s*(R\$\s*[\d.,]+)/i);
      if (totalMatch) {
        valorDocumento = cleanSpaces(totalMatch[1]);
      }
    }

    if (payHeading && !formaPagamento) {
      const yBot =
        corretorHeading && corretorHeading.y < payHeading.y ? corretorHeading.y + 4 : 350;
      const payItems = page.items
        .filter((it) => it.y < payHeading.y - 2 && it.y > yBot)
        .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

      const payRows: string[] = [];
      let curY: number | null = null;
      let curParts: TextItemPos[] = [];
      for (const it of payItems) {
        if (curY !== null && Math.abs(curY - it.y) <= 3) {
          curParts.push(it);
        } else {
          if (curParts.length > 0) {
            payRows.push(cleanSpaces(curParts.sort((a, b) => a.x - b.x).map((p) => p.str).join(' ')));
          }
          curY = it.y;
          curParts = [it];
        }
      }
      if (curParts.length > 0) {
        payRows.push(cleanSpaces(curParts.sort((a, b) => a.x - b.x).map((p) => p.str).join(' ')));
      }
      const cleanPayRows = payRows.filter(Boolean);
      if (cleanPayRows.length >= 2) {
        formaPagamento = `${cleanPayRows[0]} - ${cleanPayRows.slice(1).join(' ')}`;
      } else if (cleanPayRows.length === 1) {
        formaPagamento = cleanPayRows[0];
      }
    }
  }

  const ramo = detectPottencialRamo(headerLeft, extracted.fullText);

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Pottencial Seguradora',
    numero_apolice: numeroApolice || (numeroProposta ? `Proposta ${numeroProposta}` : ''),
    numero_proposta: numeroProposta || null,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo,
    endereco_segurado: { ...safeRiskAddr },
    local_risco: {
      ...safeRiskAddr,
      tipo_imovel: tipoImovel,
      placa_veiculo: null,
      modelo_veiculo: null,
    },
    coberturas_contratadas: Array.from(new Set(coberturas)),
    forma_pagamento: formaPagamento,
    placa_veiculo: null,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: null,
    valor_documento: valorDocumento,
  };
}

// ============================================================================
// PERFIL DEDICADO: MAPFRE SEGUROS (APÓLICE, PROPOSTA E COTAÇÃO · POR COORDENADAS)
// ============================================================================

function isMapfreDocument(fullText: string): boolean {
  const norm = normalizeAccents(fullText);
  return (
    norm.includes('mapfre seguros gerais') ||
    norm.includes('mapfreconnect.com.br') ||
    norm.includes('www.mapfre.com.br') ||
    norm.includes('grupo mapfre') ||
    /61\.?074\.?175\/?0001-?38/.test(fullText) ||
    /cod\.\s*seguradora\s*:\s*6238\b/i.test(norm) ||
    /codigo\s+na\s+seguradora\s*:\s*6238\b/i.test(norm)
  );
}

function detectMapfreDocKind(extracted: ExtractedPdfContent): 'apolice' | 'proposta' | 'cotacao' {
  const p1Top = normalizeAccents(
    (extracted.pages[0]?.items ?? [])
      .filter((it) => it.y >= 620)
      .map((it) => it.str)
      .join(' ')
  );
  if (p1Top.includes('cotacao de seguro')) return 'cotacao';
  if (p1Top.includes('proposta de seguro')) return 'proposta';
  if (p1Top.includes('apolice de seguro')) return 'apolice';
  const normFull = normalizeAccents(extracted.fullText);
  if (normFull.includes('cotacao de seguro')) return 'cotacao';
  if (normFull.includes('proposta de seguro') && !normFull.includes('apolice de seguro')) {
    return 'proposta';
  }
  return 'apolice';
}

function detectMapfreRamo(headerText: string, fullText: string): LocalParsedDocumentResult['ramo'] {
  const normHeader = normalizeAccents(headerText);
  const normFull = normalizeAccents(fullText);
  if (
    normHeader.includes('multirisco rural') ||
    normHeader.includes('residencial') ||
    /\brural\b/.test(normHeader) ||
    normFull.includes('multirisco rural')
  ) {
    return 'Residencial';
  }
  if (/\bauto\b|\bautomovel\b/.test(normHeader) || /\bchassi\b/.test(normFull)) {
    return 'Auto';
  }
  if (/\bvidas?\b/.test(normHeader) || normHeader.includes('seguro de vida')) {
    return 'Vida';
  }
  if (normHeader.includes('empresarial')) {
    return 'Empresarial';
  }
  return 'Residencial';
}

function formatBrPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return cleanSpaces(raw);
}

function isBrokerageEmailAddress(email: string): boolean {
  const lower = email.toLowerCase();
  return lower.includes('dilamarseguros.com.br') || lower.includes('santiniseguros.com.br');
}

function formatMapfreCurrency(raw: string): string {
  const cleaned = cleanSpaces(raw);
  if (!cleaned) return '';
  return /^R\$/i.test(cleaned) ? cleaned : `R$ ${cleaned}`;
}

/**
 * Extrai pares "Rótulo: Valor" em linhas horizontais da MAPFRE, preservando
 * rótulos compostos (ex.: "Nome do Segurado:", "Vigência início 24h do dia:",
 * "Nº Apólice:", "CPF/CNPJ:") sem invadir o rótulo seguinte na mesma linha.
 */
function readMapfreKeyValuesFromSection(
  items: TextItemPos[],
  knownLabels: string[]
): Record<string, string> {
  const result: Record<string, string> = {};
  if (items.length === 0) return result;

  // Agrupa em linhas horizontais (tolerância 3.5pt)
  const rows: Array<{ y: number; items: TextItemPos[] }> = [];
  for (const it of [...items].sort((a, b) => (Math.abs(b.y - a.y) > 3.5 ? b.y - a.y : a.x - b.x))) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 3.5) last.items.push(it);
    else rows.push({ y: it.y, items: [it] });
  }

  // Ordena rótulos conhecidos do mais longo para o mais curto
  const sortedLabels = [...knownLabels].sort((a, b) => b.length - a.length);
  const labelRegexParts = sortedLabels.map((lbl) =>
    lbl
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\s+/g, '\\s+')
  );
  const matcher = new RegExp(`(${labelRegexParts.join('|')})\\s*:?`, 'gi');

  for (const row of rows) {
    const lineText = cleanSpaces(
      [...row.items]
        .sort((a, b) => a.x - b.x)
        .map((i) => i.str)
        .join(' ')
    );
    const normLine = normalizeAccents(lineText);
    const matches = Array.from(normLine.matchAll(matcher));
    if (matches.length === 0) continue;

    // Constrói mapa de posições entre texto original e texto normalizado (mesmo tamanho pois normalizeAccents remove apenas diacríticos)
    // Para segurança caso algum caractere varie em tamanho, fatiamos sobre `lineText` usando regex acento-insensível
    const rawMatches: Array<{ key: string; start: number; end: number }> = [];
    const accentInsensitiveParts = sortedLabels.map((lbl) =>
      lbl
        .split('')
        .map((ch) => {
          const map: Record<string, string> = {
            a: '[aáàâãä]',
            e: '[eéèêë]',
            i: '[iíìîï]',
            o: '[oóòôõö]',
            u: '[uúùûü]',
            c: '[cç]',
            n: '[nñ]',
            ' ': '\\s+',
          };
          if (map[ch]) return map[ch];
          return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        })
        .join('')
    );
    const rawRe = new RegExp(`(${accentInsensitiveParts.join('|')})\\s*:?`, 'gi');
    for (const m of lineText.matchAll(rawRe)) {
      if (m.index === undefined) continue;
      // Garante limite de palavra à esquerda (não casar "nr" dentro de outra palavra)
      if (m.index > 0 && /[A-Za-zÀ-ÿ0-9]/.test(lineText[m.index - 1])) continue;
      const key = normalizeAccents(m[1]).replace(/:\s*$/, '').trim();
      rawMatches.push({ key, start: m.index, end: m.index + m[0].length });
    }

    for (let i = 0; i < rawMatches.length; i++) {
      const cur = rawMatches[i];
      const next = rawMatches[i + 1];
      const sliceEnd = next ? next.start : lineText.length;
      const val = cleanSpaces(lineText.slice(cur.end, sliceEnd));
      if (val && !result[cur.key]) {
        result[cur.key] = val;
      }
    }
  }

  return result;
}

function parseMapfreApolicePdfProfile(extracted: ExtractedPdfContent): LocalParsedDocumentResult {
  const page1 = extracted.pages[0];
  const p1Items = page1?.items ?? [];

  const findHeadingY = (items: TextItemPos[], titleNorm: string, xMax = 120): number | null => {
    const found = items.find(
      (it) => it.x <= xMax && normalizeAccents(it.str).startsWith(titleNorm)
    );
    return found ? found.y : null;
  };

  // Página 1: DADOS GERAIS e DADOS DO SEGURADO (isolados de SEGURADORA, SUCURSAL e CORRETOR)
  const headerText = cleanSpaces(
    p1Items
      .filter((it) => it.y >= 740)
      .map((it) => it.str)
      .join(' ')
  );
  const yDadosGerais = findHeadingY(p1Items, 'dados gerais') ?? 716;
  const ySeguradora = findHeadingY(p1Items, 'dados da seguradora') ?? 595;
  const ySegurado = findHeadingY(p1Items, 'dados do segurado') ?? 263;

  const geraisItems = p1Items.filter((it) => it.y < yDadosGerais - 2 && it.y > ySeguradora + 3);
  const seguradoItems = p1Items.filter((it) => it.y < ySegurado - 2 && it.y > 45);

  const geraisKV = readMapfreKeyValuesFromSection(geraisItems, [
    'processo susep nº',
    'processo susep n°',
    'vigencia inicio 24h do dia',
    'termino 24h do dia',
    'data e hora da proposta',
    'renova apolice nº',
    'renova apolice n°',
    'nº apolice',
    'n° apolice',
    'nº proposta',
    'n° proposta',
    'produto',
    'endosso',
    'ramo',
  ]);

  const seguradoKV = readMapfreKeyValuesFromSection(seguradoItems, [
    'nome social',
    'tipo de pessoa',
    'cpf/cnpj',
    'endereco',
    'telefone',
    'e-mail',
    'bairro',
    'cidade',
    'nome',
    'cep',
    'uf',
  ]);

  const numeroApolice = geraisKV['nº apolice'] || geraisKV['n° apolice'] || '';
  const numeroProposta = geraisKV['nº proposta'] || geraisKV['n° proposta'] || null;
  const vigenciaInicio = brDateToIso(geraisKV['vigencia inicio 24h do dia'] || '');
  const vigenciaFim = brDateToIso(geraisKV['termino 24h do dia'] || '');

  const nomeSegurado = seguradoKV['nome'] || '';
  const cpfCnpj = seguradoKV['cpf/cnpj'] || '';
  const telefoneSegurado = seguradoKV['telefone'] ? formatBrPhone(seguradoKV['telefone']) : null;
  const rawEmail = seguradoKV['e-mail'] || '';
  const emailSegurado = rawEmail && !isBrokerageEmailAddress(rawEmail) ? rawEmail : null;

  const enderecoSegurado: ParsedAddress = {
    logradouro: seguradoKV['endereco'] || '',
    numero: '',
    complemento: '',
    bairro: seguradoKV['bairro'] || '',
    cidade: toTitleCaseCityPottencial(seguradoKV['cidade'] || ''),
    estado: (seguradoKV['uf'] || '').toUpperCase(),
    cep: normalizeCep(seguradoKV['cep'] || ''),
  };

  // Página 2 (ou onde aparecer): DEMONSTRATIVO DE PRÊMIO e PAGAMENTO DO PRÊMIO
  let valorDocumento: string | null = null;
  let formaPagamento = '';
  let firstDueDate: string | null = null;

  for (const page of extracted.pages) {
    const yDemo = findHeadingY(page.items, 'demonstrativo de premio');
    const yPag = findHeadingY(page.items, 'pagamento do premio');
    const yInfo = findHeadingY(page.items, 'informacoes relevantes');

    if (yDemo !== null && !valorDocumento) {
      const yBot = yPag !== null && yPag < yDemo ? yPag + 4 : yDemo - 100;
      const demoItems = page.items.filter((it) => it.y < yDemo - 2 && it.y > yBot);
      const demoKV = readMapfreKeyValuesFromSection(demoItems, [
        'premio liquido',
        'premio total',
        'encargos',
        'adicional',
        'custo',
        'iof',
      ]);
      if (demoKV['premio total']) {
        valorDocumento = formatMapfreCurrency(demoKV['premio total']);
      }
    }

    if (yPag !== null && !formaPagamento) {
      const yBot = yInfo !== null && yInfo < yPag ? yInfo + 4 : yPag - 90;
      const pagItems = page.items.filter((it) => it.y < yPag - 2 && it.y > yBot);
      const pagKV = readMapfreKeyValuesFromSection(pagItems, [
        'vencimento da 1ª parcela',
        'valor da 1ª parcela',
        'nº de parcela',
        'n° de parcela',
        'taxa de juros',
        'forma',
      ]);
      const formaRaw = pagKV['forma'] || '';
      const qtdParc = pagKV['nº de parcela'] || pagKV['n° de parcela'] || '';
      const valParc = pagKV['valor da 1ª parcela']
        ? formatMapfreCurrency(pagKV['valor da 1ª parcela'])
        : '';
      if (pagKV['vencimento da 1ª parcela']) {
        firstDueDate = brDateToIso(pagKV['vencimento da 1ª parcela']) || null;
      }
      const formaLabel = /ficha\s+de\s+compensa/i.test(formaRaw)
        ? 'Ficha de Compensação'
        : formaRaw;
      if (formaLabel || qtdParc || valParc) {
        const parts: string[] = [];
        if (formaLabel) parts.push(formaLabel);
        if (qtdParc && valParc) parts.push(`${qtdParc}x de ${valParc}`);
        else if (qtdParc) parts.push(`${qtdParc} parcela(s)`);
        else if (valParc) parts.push(valParc);
        formaPagamento = parts.join(' - ');
      }
    }
  }

  // Páginas de Risco: DADOS DA CONTRATAÇÃO + ESPECIFICAÇÃO DA APÓLICE
  let riskAddr: ParsedAddress = { ...enderecoSegurado };
  const contratacaoDescricoes: string[] = [];
  let atividadePrincipal = '';
  let tipoRisco = '';
  let nomePropriedade = '';

  for (const page of extracted.pages) {
    const yContr = findHeadingY(page.items, 'dados da contratacao');
    const yEspec = findHeadingY(page.items, 'especificacao da apolice');

    if (yContr !== null) {
      const yBot = yEspec !== null && yEspec < yContr ? yEspec + 4 : 45;
      const contrItems = page.items.filter((it) => it.y < yContr - 2 && it.y > yBot);
      // Agrupa por linha e coleta todas as "Descrição:"
      const rows: Array<{ y: number; items: TextItemPos[] }> = [];
      for (const it of [...contrItems].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))) {
        const last = rows[rows.length - 1];
        if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it);
        else rows.push({ y: it.y, items: [it] });
      }
      for (const r of rows) {
        const txt = cleanSpaces(r.items.sort((a, b) => a.x - b.x).map((i) => i.str).join(' '));
        const m = txt.match(/^Descri[cç][aã]o\s*:\s*(.+)$/i);
        if (m && cleanSpaces(m[1])) contratacaoDescricoes.push(cleanSpaces(m[1]));
      }
    }

    if (yEspec !== null) {
      const especItems = page.items.filter((it) => it.y < yEspec - 2 && it.y > 45);
      const especKV = readMapfreKeyValuesFromSection(especItems, [
        'nome da propriedade',
        'codigo microregiao',
        'codigo da cidade',
        'atividade principal',
        'descricao do risco',
        'tipo de risco',
        'microregiao',
        'endereco',
        'bairro',
        'cidade',
        'cep',
        'uf',
        'nº',
        'n°',
      ]);

      if (especKV['endereco']) {
        const candidate: ParsedAddress = {
          logradouro: especKV['endereco'],
          numero: especKV['nº'] || especKV['n°'] || '',
          complemento: '',
          bairro: especKV['bairro'] || enderecoSegurado.bairro,
          cidade: toTitleCaseCityPottencial(especKV['cidade'] || '') || enderecoSegurado.cidade,
          estado: (especKV['uf'] || enderecoSegurado.estado || '').toUpperCase(),
          cep: normalizeCep(especKV['cep'] || '') || enderecoSegurado.cep,
        };
        if (!isBrokerCorrespondenceAddress(candidate)) {
          riskAddr = candidate;
        }
      }
      if (especKV['atividade principal']) atividadePrincipal = especKV['atividade principal'];
      if (especKV['tipo de risco']) tipoRisco = especKV['tipo de risco'];
      if (especKV['nome da propriedade']) nomePropriedade = especKV['nome da propriedade'];
    }
  }

  const tipoImovelParts: string[] = [];
  if (tipoRisco) tipoImovelParts.push(tipoRisco);
  if (atividadePrincipal) tipoImovelParts.push(atividadePrincipal);
  const uniqueDesc = Array.from(new Set(contratacaoDescricoes));
  if (uniqueDesc.length > 0) tipoImovelParts.push(uniqueDesc.join(', '));
  else if (nomePropriedade && nomePropriedade.toUpperCase() !== nomeSegurado.toUpperCase()) {
    tipoImovelParts.push(`Prop. ${nomePropriedade}`);
  }
  const tipoImovel = tipoImovelParts.length > 0 ? tipoImovelParts.join(' · ') : null;

  // Páginas de Coberturas: COBERTURAS VIGENTES
  const coberturas: string[] = [];
  for (const page of extracted.pages) {
    const cobHeading = page.items.find(
      (it) => it.x <= 120 && normalizeAccents(it.str).startsWith('coberturas vigentes')
    );
    if (!cobHeading) continue;

    const tableItems = page.items.filter((it) => it.y < cobHeading.y - 12 && it.y > 50);
    // Cada cobertura tem valor LMI (ex.: "500.000,00") na coluna x entre 220 e 315
    const lmiRows = tableItems
      .filter((it) => it.x >= 220 && it.x <= 315 && /^[\d.]+,\d{2}$/.test(it.str.trim()))
      .sort((a, b) => b.y - a.y);

    const leftItems = tableItems
      .filter(
        (it) =>
          it.x >= 30 &&
          it.x < 220 &&
          !normalizeAccents(it.str).startsWith('descricao da cobertura')
      )
      .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

    const buckets = lmiRows.map((lr) => ({ y: lr.y, parts: [] as TextItemPos[] }));
    for (const li of leftItems) {
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let i = 0; i < buckets.length; i++) {
        const d = Math.abs(li.y - buckets[i].y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1 && bestDist <= 22) {
        buckets[bestIdx].parts.push(li);
      }
    }

    for (const b of buckets) {
      const name = cleanSpaces(
        b.parts
          .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))
          .map((p) => p.str)
          .join(' ')
      );
      if (name) coberturas.push(name);
    }
  }

  const safeRisk = isBrokerCorrespondenceAddress(riskAddr) ? EMPTY_ADDRESS() : riskAddr;
  const safeSegAddr = isBrokerCorrespondenceAddress(enderecoSegurado)
    ? { ...safeRisk }
    : enderecoSegurado;

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Mapfre',
    numero_apolice: numeroApolice || (numeroProposta ? `Proposta ${numeroProposta}` : ''),
    numero_proposta: numeroProposta,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo: detectMapfreRamo(headerText, extracted.fullText),
    endereco_segurado: safeSegAddr,
    local_risco: {
      ...safeRisk,
      tipo_imovel: tipoImovel,
      placa_veiculo: null,
      modelo_veiculo: null,
    },
    coberturas_contratadas: Array.from(new Set(coberturas)),
    forma_pagamento: formaPagamento,
    placa_veiculo: null,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: firstDueDate,
    valor_documento: valorDocumento,
  };
}

function parseMapfreProposalOrQuotePdfProfile(
  extracted: ExtractedPdfContent,
  kind: 'proposta' | 'cotacao'
): LocalParsedDocumentResult {
  const page1 = extracted.pages[0];
  const p1Items = page1?.items ?? [];

  const headerText = cleanSpaces(
    p1Items
      .filter((it) => it.y >= 620)
      .map((it) => it.str)
      .join(' ')
  );

  const findSectionY = (items: TextItemPos[], titleNorm: string, xMax = 120): number | null => {
    const found = items.find(
      (it) => it.x <= xMax && normalizeAccents(it.str) === titleNorm
    );
    return found ? found.y : null;
  };

  const ySeguro = findSectionY(p1Items, 'dados do seguro') ?? 718;
  const ySegurado = findSectionY(p1Items, 'dados do segurado');
  const yResp = findSectionY(p1Items, 'dados do responsavel pelo pagamento');
  const yRisco = findSectionY(p1Items, 'dados do risco');
  const yQuest = findSectionY(p1Items, 'questionario de aceitacao do risco');

  const ySeguroBottom = ySegurado ?? yRisco ?? yQuest ?? 520;
  const seguroItems = p1Items.filter((it) => it.y < ySeguro - 2 && it.y > ySeguroBottom + 2);

  const seguroKV = readMapfreKeyValuesFromSection(seguroItems, [
    'vig.:inicio 24hr do dia',
    'termino 24hr do dia',
    'data proposta - hora',
    'validade da cotacao',
    'data da cotacao',
    'tipo de calculo',
    'tipo de seguro',
    'orgao publico',
    'tipo calculo',
    'nr. proposta',
    'nr. cotacao',
    'kit apolice',
    'nome social',
    'cpf/cnpj',
    'vigencia',
    'segurado',
    'negocio',
  ]);

  const numeroProposta = seguroKV['nr. proposta'] || seguroKV['nr. cotacao'] || '';
  let vigenciaInicio = brDateToIso(seguroKV['vig.:inicio 24hr do dia'] || '');
  let vigenciaFim = brDateToIso(seguroKV['termino 24hr do dia'] || '');
  if ((!vigenciaInicio || !vigenciaFim) && seguroKV['vigencia']) {
    const dates = Array.from(seguroKV['vigencia'].matchAll(/(\d{2}\/\d{2}\/\d{4})/g)).map(
      (m) => m[1]
    );
    if (dates[0]) vigenciaInicio = brDateToIso(dates[0]);
    if (dates[1]) vigenciaFim = brDateToIso(dates[1]);
  }

  let nomeSegurado = seguroKV['segurado'] || '';
  let cpfCnpj = seguroKV['cpf/cnpj'] || '';
  let telefoneSegurado: string | null = null;
  let emailSegurado: string | null = null;
  let enderecoSegurado: ParsedAddress = EMPTY_ADDRESS();

  if (ySegurado !== null) {
    const ySegBottom = yResp ?? yRisco ?? yQuest ?? 410;
    const segItems = p1Items.filter((it) => it.y < ySegurado - 2 && it.y > ySegBottom + 2);
    const segKV = readMapfreKeyValuesFromSection(segItems, [
      'faixa de renda mensal',
      'pais de residencia',
      'nome do segurado',
      'orgao expedidor',
      'data expedicao',
      'tipo documento',
      'tipo pessoa',
      'nome social',
      'data nasc.',
      'est. civil',
      'atividade',
      'cpf/cnpj',
      'endereco',
      'numero',
      'bairro',
      'cidade',
      'e-mail',
      'compl',
      'mail',
      'fone',
      'sexo',
      'cep',
      'nº',
      'n°',
      'uf',
    ]);

    if (segKV['nome do segurado']) nomeSegurado = segKV['nome do segurado'];
    if (segKV['cpf/cnpj']) cpfCnpj = segKV['cpf/cnpj'];
    if (segKV['fone']) telefoneSegurado = formatBrPhone(segKV['fone']);
    const rawMail = segKV['e-mail'] || segKV['mail'] || '';
    if (rawMail && !isBrokerageEmailAddress(rawMail)) {
      emailSegurado = rawMail;
    }
    enderecoSegurado = {
      logradouro: segKV['endereco'] || '',
      numero: segKV['nº'] || segKV['n°'] || '',
      complemento: segKV['compl'] || '',
      bairro: segKV['bairro'] || '',
      cidade: toTitleCaseCityPottencial(segKV['cidade'] || ''),
      estado: (segKV['uf'] || '').toUpperCase(),
      cep: normalizeCep(segKV['cep'] || ''),
    };
  }

  // Dados do Risco (Página 1)
  let riskAddr: ParsedAddress = { ...enderecoSegurado };
  let atividadePrincipal = '';
  let nomePropriedade = '';

  if (yRisco !== null) {
    const yRiscoBottom = yQuest ?? 240;
    const riscoItems = p1Items.filter((it) => it.y < yRisco - 2 && it.y > yRiscoBottom + 2);
    const riscoKV = readMapfreKeyValuesFromSection(riscoItems, [
      'n° contrato de financiamento',
      'multiplicador de franquia',
      'numero da inspecao',
      'atividade principal',
      'nome da propriedade',
      'ponto gps do item',
      'endereco',
      'bairro',
      'cidade',
      'compl',
      'cep',
      'nº',
      'n°',
      'uf',
    ]);

    // Continuação de Atividade Principal na linha logo abaixo à esquerda (x < 290)
    const ativLabel = riscoItems.find((it) =>
      normalizeAccents(it.str).startsWith('atividade principal')
    );
    atividadePrincipal = riscoKV['atividade principal'] || '';
    if (ativLabel) {
      const belowRowItems = riscoItems.filter(
        (it) =>
          it.x < 290 &&
          it.y < ativLabel.y - 4 &&
          it.y >= ativLabel.y - 12
      );
      const belowHasLabel = belowRowItems.some((it) => /:$/.test(it.str.trim()));
      if (!belowHasLabel) {
        const extraAtiv = cleanSpaces(
          belowRowItems
            .sort((a, b) => a.x - b.x)
            .map((i) => i.str)
            .join(' ')
        );
        if (extraAtiv && !atividadePrincipal.includes(extraAtiv)) {
          atividadePrincipal = cleanSpaces(`${atividadePrincipal} ${extraAtiv}`);
        }
      }
    }
    nomePropriedade = riscoKV['nome da propriedade'] || '';

    const candidateRisk: ParsedAddress = {
      logradouro: riscoKV['endereco'] || enderecoSegurado.logradouro,
      numero: riscoKV['nº'] || riscoKV['n°'] || enderecoSegurado.numero,
      complemento: riscoKV['compl'] || enderecoSegurado.complemento || '',
      bairro: riscoKV['bairro'] || enderecoSegurado.bairro,
      cidade: toTitleCaseCityPottencial(riscoKV['cidade'] || '') || enderecoSegurado.cidade,
      estado: (riscoKV['uf'] || enderecoSegurado.estado || '').toUpperCase(),
      cep: normalizeCep(riscoKV['cep'] || '') || enderecoSegurado.cep,
    };
    if (!isBrokerCorrespondenceAddress(candidateRisk)) {
      riskAddr = candidateRisk;
    }
  }

  // Varre todas as páginas para: Dados da Contratação, Coberturas e Prêmios / Condições de Pagamento
  const itemDescricoes: string[] = [];
  const coberturas: string[] = [];
  let valorDocumento: string | null = null;
  let formaPagamento = '';

  for (const page of extracted.pages) {
    const yContr = findSectionY(page.items, 'dados da contratacao');
    const cobHeading = page.items.find(
      (it) =>
        it.x <= 120 &&
        normalizeAccents(it.str).startsWith('dados do risco - coberturas')
    );
    const payHeading = page.items.find(
      (it) =>
        it.x <= 120 &&
        normalizeAccents(it.str).startsWith('premios / condicoes de pagamento')
    );
    const obsHeading = page.items.find(
      (it) =>
        it.x <= 120 &&
        normalizeAccents(it.str).startsWith('observacoes')
    );

    if (yContr !== null) {
      const yBot = cobHeading && cobHeading.y < yContr ? cobHeading.y + 4 : yContr - 90;
      const contrItems = page.items.filter(
        (it) =>
          it.y < yContr - 14 &&
          it.y > yBot &&
          it.x >= 130 &&
          it.x <= 290 &&
          normalizeAccents(it.str) !== 'descricao'
      );
      const rows: Array<{ y: number; items: TextItemPos[] }> = [];
      for (const it of [...contrItems].sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x))) {
        const last = rows[rows.length - 1];
        if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it);
        else rows.push({ y: it.y, items: [it] });
      }
      for (const r of rows) {
        const desc = cleanSpaces(r.items.sort((a, b) => a.x - b.x).map((i) => i.str).join(' '));
        if (desc && !/^\d+$/.test(desc)) itemDescricoes.push(desc);
      }
    }

    if (cobHeading) {
      const premioLiqStop = page.items.find(
        (it) =>
          it.x <= 120 &&
          it.y < cobHeading.y &&
          normalizeAccents(it.str).startsWith('premio liquido')
      );
      const yBot = premioLiqStop
        ? premioLiqStop.y + 3
        : payHeading && payHeading.y < cobHeading.y
          ? payHeading.y + 4
          : 80;
      const tableItems = page.items.filter((it) => it.y < cobHeading.y - 12 && it.y > yBot);

      const lmiRows = tableItems
        .filter((it) => it.x >= 285 && it.x <= 355 && /^[\d.]+,\d{2}$/.test(it.str.trim()))
        .sort((a, b) => b.y - a.y);

      const leftItems = tableItems
        .filter((it) => it.x >= 50 && it.x < 285 && normalizeAccents(it.str) !== 'coberturas')
        .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

      const buckets = lmiRows.map((lr) => ({ y: lr.y, parts: [] as TextItemPos[] }));
      for (const li of leftItems) {
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let i = 0; i < buckets.length; i++) {
          const d = Math.abs(li.y - buckets[i].y);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = i;
          }
        }
        if (bestIdx !== -1 && bestDist <= 10) {
          buckets[bestIdx].parts.push(li);
        }
      }
      for (const b of buckets) {
        const name = cleanSpaces(
          b.parts
            .sort((a, b) => a.x - b.x)
            .map((p) => p.str)
            .join(' ')
        );
        if (name) coberturas.push(name);
      }
    }

    if (payHeading && !valorDocumento) {
      const yBot = obsHeading && obsHeading.y < payHeading.y ? obsHeading.y + 4 : payHeading.y - 95;
      const payItems = page.items.filter((it) => it.y < payHeading.y - 2 && it.y > yBot);

      // Prêmio Total: inline (Cotação) ou na linha logo abaixo (Proposta)
      const ptLbl = payItems.find((it) => normalizeAccents(it.str).startsWith('premio total'));
      if (ptLbl) {
        const inlineVal = payItems.find(
          (it) =>
            it !== ptLbl &&
            Math.abs(it.y - ptLbl.y) <= 3 &&
            it.x > ptLbl.x &&
            /[\d.,]+/.test(it.str)
        );
        const belowVal = payItems.find(
          (it) =>
            it.y < ptLbl.y - 4 &&
            it.y >= ptLbl.y - 20 &&
            Math.abs(it.x - ptLbl.x) <= 35 &&
            /^[\d.]+,\d{2}$/.test(it.str.trim())
        );
        const chosen = inlineVal ?? belowVal;
        if (chosen) valorDocumento = formatMapfreCurrency(chosen.str);
      }

      // Condições / Cód. Plano + Primeira Parc / Demais Parc
      const codPlanoLbl = payItems.find((it) => normalizeAccents(it.str).startsWith('cod. plano'));
      const condLbl = payItems.find((it) => normalizeAccents(it.str).startsWith('condicoes'));
      const primParcLbl = payItems.find((it) =>
        normalizeAccents(it.str).startsWith('primeira parc')
      );
      const diaVencItem = payItems.find((it) =>
        normalizeAccents(it.str).startsWith('dia vencimento')
      );

      let planoTexto = '';
      if (codPlanoLbl) {
        const rightSame = payItems
          .filter(
            (it) =>
              it !== codPlanoLbl &&
              Math.abs(it.y - codPlanoLbl.y) <= 3 &&
              it.x > codPlanoLbl.x &&
              it.x < (primParcLbl ? primParcLbl.x - 10 : 260)
          )
          .sort((a, b) => a.x - b.x)
          .map((i) => i.str);
        const contBelow = payItems
          .filter(
            (it) =>
              it.y < codPlanoLbl.y - 4 &&
              it.y >= codPlanoLbl.y - 13 &&
              it.x < (primParcLbl ? primParcLbl.x - 10 : 240) &&
              !normalizeAccents(it.str).startsWith('dia vencimento')
          )
          .sort((a, b) => a.x - b.x)
          .map((i) => i.str);
        planoTexto = cleanSpaces([...rightSame, ...contBelow].join(' ')).replace(/^\d+\s*-\s*/, '');
      } else if (condLbl) {
        const belowCond = payItems
          .filter(
            (it) =>
              it.y < condLbl.y - 4 &&
              it.y >= condLbl.y - 16 &&
              it.x < (primParcLbl ? primParcLbl.x - 10 : 395)
          )
          .sort((a, b) => a.x - b.x)
          .map((i) => i.str);
        planoTexto = cleanSpaces(belowCond.join(' '));
      }

      let parcVal = '';
      if (primParcLbl) {
        const pv = payItems.find(
          (it) =>
            it.y < primParcLbl.y - 4 &&
            it.y >= primParcLbl.y - 20 &&
            Math.abs(it.x - primParcLbl.x) <= 50 &&
            /^[\d.]+,\d{2}$/.test(it.str.trim())
        );
        if (pv) parcVal = formatMapfreCurrency(pv.str);
      }

      const diaVencMatch = diaVencItem?.str.match(/(\d{1,2})/);
      const payParts: string[] = [];
      if (planoTexto) payParts.push(planoTexto);
      if (parcVal) payParts.push(`Parcelas de ${parcVal}`);
      if (diaVencMatch) payParts.push(`venc. dia ${diaVencMatch[1]}`);
      if (payParts.length > 0) formaPagamento = payParts.join(' · ');
    }
  }

  const tipoImovelParts: string[] = [];
  const uniqueItems = Array.from(new Set(itemDescricoes));
  if (uniqueItems.length > 0) tipoImovelParts.push(uniqueItems.join(', '));
  if (nomePropriedade) tipoImovelParts.push(`Prop. ${nomePropriedade}`);
  if (atividadePrincipal) tipoImovelParts.push(atividadePrincipal);
  const tipoImovel = tipoImovelParts.length > 0 ? tipoImovelParts.join(' · ') : null;

  const idLabel =
    numeroProposta
      ? kind === 'cotacao'
        ? `Cotação ${numeroProposta}`
        : `Proposta ${numeroProposta}`
      : '';

  const safeRisk = isBrokerCorrespondenceAddress(riskAddr) ? EMPTY_ADDRESS() : riskAddr;
  const safeSegAddr = isBrokerCorrespondenceAddress(enderecoSegurado)
    ? { ...safeRisk }
    : enderecoSegurado;

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Mapfre',
    numero_apolice: idLabel,
    numero_proposta: numeroProposta || null,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo: detectMapfreRamo(headerText, extracted.fullText),
    endereco_segurado: safeSegAddr,
    local_risco: {
      ...safeRisk,
      tipo_imovel: tipoImovel,
      placa_veiculo: null,
      modelo_veiculo: null,
    },
    coberturas_contratadas: Array.from(new Set(coberturas)),
    forma_pagamento: formaPagamento,
    placa_veiculo: null,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: null,
    valor_documento: valorDocumento,
  };
}

function parseMapfrePdfProfile(
  extracted: ExtractedPdfContent
): { data: LocalParsedDocumentResult; kind: 'apolice' | 'proposta' | 'cotacao' } {
  const kind = detectMapfreDocKind(extracted);
  const data =
    kind === 'apolice'
      ? parseMapfreApolicePdfProfile(extracted)
      : parseMapfreProposalOrQuotePdfProfile(extracted, kind);
  return { data, kind };
}

// ============================================================================
// PERFIL DEDICADO #5: SEGUROS UNIMED (APÓLICE FO.049 & PROPOSTA DE CONTRATAÇÃO)
// ============================================================================

function stitchTextItemsOnLine(items: TextItemPos[]): TextItemPos[] {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const out: TextItemPos[] = [];
  for (const it of sorted) {
    const prev = out[out.length - 1];
    if (prev && it.x - (prev.x + prev.width) < 1.3) {
      prev.str += it.str;
      prev.width = Math.max(prev.width, it.x + it.width - prev.x);
    } else {
      out.push({ ...it });
    }
  }
  return out;
}

function groupPageRowsStitched(items: TextItemPos[]): Array<{ y: number; items: TextItemPos[]; text: string }> {
  const body = items.filter((it) => it.y < 825 && it.y > 52);
  const sorted = [...body].sort((a, b) => (Math.abs(b.y - a.y) > 2.8 ? b.y - a.y : a.x - b.x));
  const rows: Array<{ y: number; items: TextItemPos[] }> = [];
  for (const it of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(last.y - it.y) <= 2.8) {
      last.items.push(it);
    } else {
      rows.push({ y: it.y, items: [it] });
    }
  }
  return rows.map((r) => {
    const stitched = stitchTextItemsOnLine(r.items);
    return {
      y: r.y,
      items: stitched,
      text: joinLineItemsSmart(stitched),
    };
  });
}

function parseCommaSeparatedBrAddress(raw: string): ParsedAddress {
  const addr = EMPTY_ADDRESS();
  const cleaned = cleanSpaces(raw);
  if (!cleaned) return addr;

  const cepMatch = cleaned.match(/\b(\d{5}-\d{3}|\d{8})\b/);
  if (cepMatch) {
    const d = cepMatch[1].replace(/\D/g, '');
    addr.cep = d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : cepMatch[1];
  }

  const parts = cleaned
    .split(',')
    .map((p) => cleanSpaces(p))
    .filter(Boolean);

  // Formato padrão Unimed Proposta:
  // "RUA AUGUSTO KUFFNER, S/N, ESPERANÇA, DOIS VIZINHOS, PR, 85660-000"
  // ou com complemento: "RUA X, 123, APTO 4, CENTRO, CIDADE, PR, 85660-000"
  if (parts.length >= 5) {
    // Remove CEP da cauda se for o último item
    const working = [...parts];
    if (/^\d{5}-?\d{3}$/.test(working[working.length - 1])) {
      working.pop();
    }
    // UF costuma ser o último item restante (2 letras)
    if (working.length > 0 && /^[A-Za-z]{2}$/.test(working[working.length - 1])) {
      addr.estado = working.pop()!.toUpperCase();
    }
    // Cidade
    if (working.length > 0) {
      addr.cidade = working.pop()!;
    }
    // Bairro
    if (working.length > 0) {
      addr.bairro = working.pop()!;
    }
    // Logradouro + Número (+ eventual Complemento)
    if (working.length >= 1) {
      addr.logradouro = working[0];
    }
    if (working.length >= 2) {
      addr.numero = working[1];
    }
    if (working.length >= 3) {
      addr.complemento = working.slice(2).join(', ');
    }
    return addr;
  }

  return extractAddressFromBlock(cleaned);
}

function detectUnimedRamo(text: string): LocalParsedDocumentResult['ramo'] {
  const head = normalizeAccents(text.slice(0, 800));
  if (head.includes('residencial') || head.includes('0114')) return 'Residencial';
  if (head.includes('empresarial') || head.includes('0118')) return 'Empresarial';
  if (head.includes('vida') || head.includes('acidentes pessoais')) return 'Vida';
  if (head.includes('auto') || head.includes('automovel')) return 'Auto';
  return detectGenericRamo(text);
}

function isUnimedProposalDocument(extracted: ExtractedPdfContent): boolean {
  const p1 = normalizeAccents(extracted.pages[0]?.fullText ?? extracted.fullText.slice(0, 1500));
  return p1.includes('proposta de contratacao') || p1.includes('dados do proponente');
}

function isUnimedEndossoDocument(extracted: ExtractedPdfContent): boolean {
  const p1 = normalizeAccents(extracted.pages[0]?.fullText ?? extracted.fullText.slice(0, 1500));
  return (
    p1.includes('endosso de seguro') ||
    /n[°ºo.]?\s*do\s*endosso\b/.test(p1) ||
    p1.includes('vigencia do endosso')
  );
}

function formatBrCurrencyClean(raw: string): string {
  const m = raw.match(/R?\$?\s*([\d.]+,\d{2})/);
  return m ? `R$ ${m[1]}` : cleanSpaces(raw);
}

function isKnownUnimedGridLabel(norm: string): boolean {
  const clean = norm.replace(/\s*\|\s*/g, '|').trim();
  return (
    clean === 'no do endosso' ||
    clean === 'nº do endosso' ||
    clean === 'n° do endosso' ||
    clean === 'no da apolice' ||
    clean === 'nº da apolice' ||
    clean === 'n° da apolice' ||
    clean === 'no da proposta' ||
    clean === 'nº da proposta' ||
    clean === 'n° da proposta' ||
    clean === 'ramo susep' ||
    clean.startsWith('no da apolice unimed') ||
    clean.startsWith('nº da apolice unimed') ||
    clean.startsWith('n° da apolice unimed') ||
    clean === 'codigo do cliente' ||
    clean.startsWith('nome|razao social') ||
    clean.startsWith('cpf|cnpj') ||
    clean.startsWith('nome social|nome fantasia') ||
    clean.startsWith('endereco completo') ||
    clean.startsWith('endereco (') ||
    clean === 'endereco' ||
    clean === 'numero' ||
    clean === 'complemento' ||
    clean === 'bairro' ||
    clean === 'cidade' ||
    clean === 'estado' ||
    clean === 'cep' ||
    clean === 'e-mail' ||
    clean === 'email' ||
    clean.startsWith('telefone') ||
    clean === 'produto' ||
    clean.startsWith('data de emissao') ||
    clean === 'tipo de movimento' ||
    clean.startsWith('vigencia') ||
    clean.startsWith('desconto por experiencia') ||
    clean === 'tipo de imovel' ||
    clean === 'tipo de ocupacao' ||
    clean === 'tipo de construcao' ||
    clean.startsWith('vrd') ||
    clean.startsWith('lmg') ||
    clean === 'premio liquido' ||
    clean.startsWith('adicional') ||
    clean === 'iof' ||
    clean === 'premio total' ||
    clean === 'forma de pagamento' ||
    clean === 'quantidade de parcelas' ||
    clean === 'premio das parcelas' ||
    clean === 'banco' ||
    clean === 'agencia' ||
    clean.startsWith('conta/')
  );
}

function extractUnimedObservacoesRiskAddress(pages: ExtractedPdfPage[]): ParsedAddress | null {
  for (const page of pages) {
    const bodyItems = page.items.filter((it) => it.y < 825 && it.y > 52);
    const rows = groupPageRowsStitched(bodyItems);
    const obsIdx = rows.findIndex((r) => normalizeAccents(r.text) === 'observacoes');
    if (obsIdx === -1) continue;

    const obsLines: string[] = [];
    for (let i = obsIdx + 1; i < rows.length; i++) {
      const line = cleanSpaces(rows[i].text);
      const norm = normalizeAccents(line);
      if (
        norm === 'importante' ||
        norm.startsWith('clausulas ') ||
        norm.startsWith('informacoes do corretor')
      ) {
        break;
      }
      obsLines.push(line);
    }

    const obsJoined = normalizeAccents(obsLines.join(' '));
    if (
      !obsJoined.includes('local de risco') &&
      !obsJoined.includes('endereco de risco') &&
      !obsJoined.includes('correcao do local')
    ) {
      continue;
    }

    // Se houver "Para:", lê apenas o bloco do novo endereço após "Para:"
    const paraIdx = obsLines.findIndex((l) => /^para\s*:?$/i.test(l) || /^para\s*:/i.test(l));
    let targetLines = paraIdx >= 0 ? [...obsLines.slice(paraIdx)] : [...obsLines];
    if (targetLines.length > 0 && /^para\s*:?/i.test(targetLines[0])) {
      const remainder = cleanSpaces(targetLines[0].replace(/^para\s*:?\s*/i, ''));
      if (remainder) {
        targetLines[0] = remainder;
      } else {
        targetLines = targetLines.slice(1);
      }
    }

    const addr = EMPTY_ADDRESS();
    for (const rawLine of targetLines) {
      const line = cleanSpaces(rawLine);
      const norm = normalizeAccents(line);
      if (!line) continue;
      if (norm.startsWith('permanecem inalterados') || norm.startsWith('demais dados')) break;

      if (/^complemento\s*:/i.test(line)) {
        addr.complemento = cleanSpaces(line.replace(/^complemento\s*:\s*/i, ''));
      } else if (/^bairro\s*:/i.test(line)) {
        addr.bairro = cleanSpaces(line.replace(/^bairro\s*:\s*/i, ''));
      } else if (/^cidade\s*:/i.test(line)) {
        const ufMatch = line.match(/^cidade\s*:\s*(.+?)\s+(?:uf|estado)\s*:\s*([A-Za-z]{2})\b/i);
        if (ufMatch) {
          addr.cidade = cleanSpaces(ufMatch[1]);
          addr.estado = ufMatch[2].toUpperCase();
        } else {
          addr.cidade = cleanSpaces(line.replace(/^cidade\s*:\s*/i, ''));
        }
      } else if (/^(?:uf|estado)\s*:/i.test(line)) {
        const uf = line.match(/^(?:uf|estado)\s*:\s*([A-Za-z]{2})\b/i);
        if (uf) addr.estado = uf[1].toUpperCase();
      } else if (/^cep\s*:/i.test(line)) {
        const cep = line.match(/(\d{5}-?\d{3})/);
        if (cep) {
          const d = cep[1].replace(/\D/g, '');
          addr.cep = d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : cep[1];
        }
      } else if (
        !addr.logradouro &&
        !/^(?:declara-se|conforme\s+abaixo|de\s*:)/i.test(norm)
      ) {
        const cleanStreetLine = cleanSpaces(
          line.replace(/^(?:endere[cç]o|logradouro)\s*:\s*/i, '')
        );
        const commaNum = cleanStreetLine.match(/^(.+?),\s*([0-9A-Za-z\/-]+)$/);
        if (commaNum) {
          addr.logradouro = cleanSpaces(commaNum[1]);
          addr.numero = commaNum[2].trim();
        } else {
          addr.logradouro = cleanStreetLine;
        }
      }
    }

    if (addr.logradouro || addr.cidade || addr.cep) {
      return addr;
    }
  }
  return null;
}

function parseUnimedApolicePdfProfile(extracted: ExtractedPdfContent): LocalParsedDocumentResult {
  const p1Items = (extracted.pages[0]?.items ?? []).filter((it) => it.y < 825 && it.y > 52);

  // Helper geométrico adaptativo para grades Unimed (suporta FO.049 e FO.050 / Endosso)
  const readUnimedGridField = (
    items: TextItemPos[],
    labelMatcher: (norm: string) => boolean,
    opts: {
      centered?: boolean;
      joinNoSpace?: boolean;
      yMin?: number;
      yMax?: number;
    } = {}
  ): string => {
    const lbl = items.find((it) => {
      if (opts.yMin !== undefined && it.y < opts.yMin) return false;
      if (opts.yMax !== undefined && it.y > opts.yMax) return false;
      return labelMatcher(normalizeAccents(it.str));
    });
    if (!lbl) return '';

    const sameRowSiblings = items
      .filter((it) => it !== lbl && Math.abs(it.y - lbl.y) <= 9)
      .sort((a, b) => a.x - b.x);
    const prevSibling = [...sameRowSiblings].reverse().find((it) => it.x < lbl.x - 8);
    const nextSibling = sameRowSiblings.find((it) => it.x > lbl.x + 8);

    let xMin: number;
    let xMax: number;
    if (opts.centered) {
      const lblCenter = lbl.x + lbl.width / 2;
      xMin = prevSibling
        ? (prevSibling.x + prevSibling.width / 2 + lblCenter) / 2
        : Math.max(15, lbl.x - 45);
      xMax = nextSibling
        ? (lblCenter + nextSibling.x + nextSibling.width / 2) / 2
        : 580;
    } else {
      xMin = lbl.x - 12;
      xMax = nextSibling ? nextSibling.x - 8 : 580;
    }

    const nextRowLabels = items.filter(
      (it) => it.y < lbl.y - 12 && isKnownUnimedGridLabel(normalizeAccents(it.str))
    );
    const nextRowY =
      nextRowLabels.length > 0 ? Math.max(...nextRowLabels.map((it) => it.y)) : -Infinity;

    const candidates = items
      .filter(
        (it) =>
          it !== lbl &&
          it.y < lbl.y - 3 &&
          it.y > nextRowY + 4 &&
          it.x >= xMin &&
          it.x < xMax &&
          !isKnownUnimedGridLabel(normalizeAccents(it.str))
      )
      .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));

    if (candidates.length === 0) return '';
    if (opts.joinNoSpace) {
      return candidates.map((i) => i.str.trim()).join('');
    }
    return cleanSpaces(candidates.map((i) => i.str).join(' '));
  };

  // Identificação (y ~ 745..655)
  const ySegTop = p1Items.find((i) => normalizeAccents(i.str) === 'dados do segurado')?.y ?? 630;
  const identItems = p1Items.filter((i) => i.y > ySegTop);

  const numeroApolice = readUnimedGridField(
    identItems,
    (n) => n === 'no da apolice' || n === 'nº da apolice' || n === 'n° da apolice',
    { centered: true, yMin: 660 }
  );
  const numeroPropostaRaw = readUnimedGridField(
    identItems,
    (n) => n === 'no da proposta' || n === 'nº da proposta' || n === 'n° da proposta',
    { centered: true, joinNoSpace: true, yMin: 660 }
  );
  const numeroProposta = numeroPropostaRaw.replace(/[^0-9A-Za-z-]/g, '') || null;

  // Dados do Segurado
  const yCaracTop = p1Items.find((i) => normalizeAccents(i.str).includes('caracteristicas do seguro'))?.y ?? 435;
  const segItems = p1Items.filter((i) => i.y < ySegTop && i.y > yCaracTop);

  const nomeSegurado = readUnimedGridField(segItems, (n) =>
    n.replace(/\s*\|\s*/g, '|').startsWith('nome|razao social')
  );
  const cpfCnpj = readUnimedGridField(segItems, (n) =>
    n.replace(/\s*\|\s*/g, '|').startsWith('cpf|cnpj')
  );

  const segLogradouro = readUnimedGridField(
    segItems,
    (n) => n.startsWith('endereco completo') || n.startsWith('endereco (') || n === 'endereco'
  );
  const segNumero = readUnimedGridField(segItems, (n) => n === 'numero');
  const segComp = readUnimedGridField(segItems, (n) => n === 'complemento');
  const segBairro = readUnimedGridField(segItems, (n) => n === 'bairro');
  const segCidade = readUnimedGridField(segItems, (n) => n === 'cidade');
  const segEstado = readUnimedGridField(segItems, (n) => n === 'estado');
  const segCep = readUnimedGridField(segItems, (n) => n === 'cep');
  const emailSegurado =
    readUnimedGridField(segItems, (n) => n === 'e-mail' || n === 'email') || null;
  const telefoneSegurado =
    readUnimedGridField(segItems, (n) => n.startsWith('telefone')) || null;

  const enderecoSegurado: ParsedAddress = {
    logradouro: segLogradouro,
    numero: segNumero,
    complemento: segComp === '-' ? '' : segComp,
    bairro: segBairro,
    cidade: segCidade,
    estado: segEstado.toUpperCase(),
    cep: segCep,
  };

  // Características do Seguro (Vigência: prioriza "Vigência da Apólice" quando houver Endosso)
  const yRiscoTop = p1Items.find((i) => normalizeAccents(i.str).startsWith('local de risco'))?.y ?? 300;
  const caracItems = p1Items.filter((i) => i.y < yCaracTop && i.y > yRiscoTop);
  const vigenciaRaw =
    readUnimedGridField(caracItems, (n) => n.startsWith('vigencia da apolice')) ||
    readUnimedGridField(caracItems, (n) => n.startsWith('vigencia'));
  const vigDates = vigenciaRaw.match(/\d{2}\/\d{2}\/\d{4}/g) ?? [];
  const vigenciaInicio = brDateToIso(vigDates[0]);
  const vigenciaFim = brDateToIso(vigDates[1]);

  // Local de Risco Principal (Página 1) + eventual correção em Observações (Endosso)
  const yCov1Top = p1Items.find((i) => normalizeAccents(i.str).startsWith('cobertura basica'))?.y ?? 145;
  const riscoItems = p1Items.filter((i) => i.y < yRiscoTop && i.y > yCov1Top);

  const riskLogradouro = readUnimedGridField(
    riscoItems,
    (n) => n.startsWith('endereco completo') || n.startsWith('endereco (') || n === 'endereco'
  );
  const riskNumero = readUnimedGridField(riscoItems, (n) => n === 'numero');
  const riskComp = readUnimedGridField(riscoItems, (n) => n === 'complemento');
  const riskBairro = readUnimedGridField(riscoItems, (n) => n === 'bairro');
  const riskCidade = readUnimedGridField(riscoItems, (n) => n === 'cidade');
  const riskEstado = readUnimedGridField(riscoItems, (n) => n === 'estado');
  const riskCep = readUnimedGridField(riscoItems, (n) => n === 'cep');
  const tipoImovelVal = readUnimedGridField(riscoItems, (n) => n === 'tipo de imovel');
  const tipoOcupacaoVal = readUnimedGridField(riscoItems, (n) => n === 'tipo de ocupacao');
  const tipoConstrucaoVal = readUnimedGridField(riscoItems, (n) => n === 'tipo de construcao');
  const tipoImovel = [tipoImovelVal, tipoOcupacaoVal, tipoConstrucaoVal].filter(Boolean).join(' · ') || null;

  const page1Risk: ParsedAddress = {
    logradouro: riskLogradouro,
    numero: riskNumero,
    complemento: riskComp === '-' ? '' : riskComp,
    bairro: riskBairro,
    cidade: riskCidade,
    estado: riskEstado.toUpperCase(),
    cep: riskCep,
  };
  const observacoesRisk = extractUnimedObservacoesRiskAddress(extracted.pages);
  const localRisco: ParsedAddress = observacoesRisk ?? page1Risk;

  // Coberturas: Página 1 (Cobertura Básica) + Coberturas Adicionais (em qualquer página, geralmente Pág. 2)
  const coberturas: string[] = [];
  const unimedDocType = detectDocumentType(extracted.fullText);

  if (unimedDocType === 'apolice') {
    const cov1Heading = p1Items.find((i) => normalizeAccents(i.str).startsWith('cobertura basica'));
    if (cov1Heading) {
      const cov1Items = p1Items
        .filter(
          (i) =>
            i.y < cov1Heading.y - 10 &&
            i.y > 55 &&
            i.x < 200 &&
            !isCoverageHeaderOrNoise(i.str)
        )
        .sort((a, b) => b.y - a.y);
      const cov1Text = cleanSpaces(cov1Items.map((i) => i.str).join(' '));
      if (cov1Text && !isCoverageHeaderOrNoise(cov1Text)) coberturas.push(cov1Text);
    }

    const cov2Page = extracted.pages.find((p) =>
      p.items.some((i) => normalizeAccents(i.str).startsWith('coberturas adicionais'))
    );
    if (cov2Page) {
      const cov2PageItems = cov2Page.items.filter((it) => it.y < 825 && it.y > 52);
      const cov2Heading = cov2PageItems.find((i) =>
        normalizeAccents(i.str).startsWith('coberturas adicionais')
      );
      if (cov2Heading) {
        const stopYCandidates = cov2PageItems
          .filter((i) => {
            if (i.y >= cov2Heading.y - 10) return false;
            const n = normalizeAccents(i.str);
            return (
              n.startsWith('assistencias 24') ||
              n.startsWith('clausula beneficiaria') ||
              n.startsWith('caracteristicas do endosso') ||
              n.startsWith('premio de seguro')
            );
          })
          .map((i) => i.y);
        const yCov2Bottom = stopYCandidates.length > 0 ? Math.max(...stopYCandidates) + 5 : 52;
        const cov2Zone = cov2PageItems.filter(
          (i) => i.y < cov2Heading.y - 10 && i.y > yCov2Bottom
        );
        const cov2Rows = groupPageRowsStitched(cov2Zone);

        let prevLeftY = Infinity;
        for (const row of cov2Rows) {
          const leftText = cleanSpaces(
            joinLineItemsSmart(row.items.filter((i) => i.x < 205)).replace(
              /,(?=[A-Za-zÀ-ÿ])/g,
              ', '
            )
          );
          if (!leftText) continue;

          const hasRightAnchor = row.items.some(
            (i) =>
              i.x >= 200 &&
              /(?:R\$|\d+[.,]\d{2}|\bN\/A\b|\bPI\b|\d+\s*(?:meses|dias)|contratad|inclus|%)/i.test(
                i.str
              )
          );
          const prevCov = coberturas[coberturas.length - 1] ?? '';
          const prevIsComplete =
            /(?:\bN\/A|\d+\s*(?:mes(?:es)?|dias?|anos?)|R\$\s*[\d.,]+)$/i.test(prevCov);
          const prevEndsOpen =
            !prevIsComplete &&
            (/(?:,|;|\/|\+|:)$/.test(prevCov) ||
              /\b(?:e|ou|de|da|do|das|dos|com|em|para|por|sem|sob|pi:?)$/i.test(prevCov));
          const isCloseLine = prevLeftY - row.y <= 16.5;

          const isHeaderRow = /^(?:descri[cç][aã]o\s+da\s+cobertura|coberturas?\s+adicionais?|lmi|franquia|pr[eê]mio|n\/a)$/i.test(
            leftText
          );
          if (isHeaderRow) continue;

          if (
            coberturas.length > 0 &&
            (prevEndsOpen || (!hasRightAnchor && isCloseLine))
          ) {
            coberturas[coberturas.length - 1] = cleanSpaces(`${prevCov} ${leftText}`);
            prevLeftY = row.y;
            continue;
          }

          if (isCoverageHeaderOrNoise(leftText)) continue;
          coberturas.push(leftText);
          prevLeftY = row.y;
        }
      }
    }
  }

  // Prêmio de Seguro (busca em qualquer página — Pág. 2 em FO.049 e FO.050)
  let valorDocumento: string | null = null;
  let formaPagamento = '';
  const premioPage = extracted.pages.find((p) =>
    p.items.some((i) => normalizeAccents(i.str).startsWith('premio de seguro'))
  );
  if (premioPage) {
    const premioPageItems = premioPage.items.filter((it) => it.y < 825 && it.y > 52);
    const yPremioTop =
      premioPageItems.find((i) => normalizeAccents(i.str).startsWith('premio de seguro'))?.y ?? 435;
    const premioStopCandidates = premioPageItems
      .filter((i) => {
        if (i.y >= yPremioTop - 10) return false;
        const n = normalizeAccents(i.str);
        return (
          n.startsWith('vencimento das parcelas') ||
          n.startsWith('informacoes do corretor') ||
          n.startsWith('clausulas ') ||
          n === 'observacoes' ||
          n === 'importante'
        );
      })
      .map((i) => i.y);
    const yPremioBottom = premioStopCandidates.length > 0 ? Math.max(...premioStopCandidates) : 52;
    const premioItems = premioPageItems.filter(
      (i) => i.y < yPremioTop && i.y > yPremioBottom
    );

    const premioTotalRaw = readUnimedGridField(premioItems, (n) => n === 'premio total');
    const formaPagRaw = readUnimedGridField(premioItems, (n) => n === 'forma de pagamento');
    const qtdParcRaw = readUnimedGridField(premioItems, (n) => n === 'quantidade de parcelas');
    const valParcRaw = readUnimedGridField(premioItems, (n) => n === 'premio das parcelas');

    valorDocumento = premioTotalRaw ? formatBrCurrencyClean(premioTotalRaw) : null;
    const valorParcFmt = valParcRaw ? formatBrCurrencyClean(valParcRaw) : '';
    if (formaPagRaw && qtdParcRaw) {
      formaPagamento = `${formaPagRaw} - ${qtdParcRaw}x${valorParcFmt ? ` de ${valorParcFmt}` : ''}`;
    } else if (formaPagRaw) {
      formaPagamento = formaPagRaw;
    }
  }

  // Vencimento das Parcelas (busca em qualquer página — Pág. 2 na Apólice FO.049, Pág. 3 no Endosso FO.050)
  let dataVencimento: string | null = null;
  const vencPage = extracted.pages.find((p) =>
    p.items.some((i) => normalizeAccents(i.str).startsWith('vencimento das parcelas'))
  );
  if (vencPage) {
    const vencPageItems = vencPage.items.filter((it) => it.y < 825 && it.y > 52);
    const yVencTop =
      vencPageItems.find((i) => normalizeAccents(i.str).startsWith('vencimento das parcelas'))?.y ?? 680;
    const vencStopCandidates = vencPageItems
      .filter((i) => {
        if (i.y >= yVencTop - 10) return false;
        const n = normalizeAccents(i.str);
        return (
          n.startsWith('informacoes do corretor') ||
          n.startsWith('clausulas ') ||
          n === 'observacoes' ||
          n === 'importante'
        );
      })
      .map((i) => i.y);
    const yVencBottom = vencStopCandidates.length > 0 ? Math.max(...vencStopCandidates) : 52;
    const vencItems = vencPageItems.filter((i) => i.y < yVencTop && i.y > yVencBottom);
    const firstParcelRowY = vencItems.find((i) => i.x < 80 && i.str.trim() === '1')?.y;
    if (firstParcelRowY !== undefined) {
      const dateItem = vencItems.find(
        (i) => Math.abs(i.y - firstParcelRowY) <= 4 && /\d{2}\/\d{2}\/\d{4}/.test(i.str)
      );
      if (dateItem) dataVencimento = brDateToIso(dateItem.str) || null;
    }
  }

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Seguros Unimed',
    numero_apolice: numeroApolice,
    numero_proposta: numeroProposta,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo: detectUnimedRamo(extracted.fullText),
    endereco_segurado: enderecoSegurado,
    local_risco: {
      ...localRisco,
      tipo_imovel: tipoImovel,
      placa_veiculo: null,
      modelo_veiculo: null,
    },
    coberturas_contratadas: Array.from(new Set(coberturas)),
    forma_pagamento: formaPagamento,
    placa_veiculo: null,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: dataVencimento,
    valor_documento: valorDocumento,
  };
}

function parseUnimedProposalPdfProfile(extracted: ExtractedPdfContent): LocalParsedDocumentResult {
  const rows = groupPageRowsStitched(extracted.pages[0]?.items ?? []);

  const findRowIndex = (matcher: (normText: string) => boolean, startIdx = 0): number => {
    for (let i = startIdx; i < rows.length; i++) {
      if (matcher(normalizeAccents(rows[i].text))) return i;
    }
    return -1;
  };

  // Nº Proposta (mesma linha: "Nº Proposta: CALC-C2606366388")
  let numeroProposta: string | null = null;
  const propRow = rows.find((r) => /n[°ºo.]*\s*proposta/i.test(r.text));
  if (propRow) {
    const m = propRow.text.match(/proposta\s*:?\s*([A-Z0-9][A-Z0-9._/-]{3,30})/i);
    if (m) numeroProposta = m[1].trim();
  }

  // Nome | Razão Social & CPF | CNPJ (linha logo abaixo do cabeçalho)
  let nomeSegurado = '';
  let cpfCnpj = '';
  const nomeHdrIdx = findRowIndex((t) => t.includes('nome | razao social') && t.includes('cpf'));
  if (nomeHdrIdx >= 0 && rows[nomeHdrIdx + 1]) {
    const valRow = rows[nomeHdrIdx + 1];
    const cpfItem = valRow.items.find((it) => it.x >= 400 && /\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(it.str));
    if (cpfItem) cpfCnpj = cpfItem.str.trim();
    const nameItems = valRow.items.filter((it) => it.x < 395);
    nomeSegurado = joinLineItemsSmart(nameItems);
  }

  // Endereço Completo para Correspondência
  let enderecoSegurado = EMPTY_ADDRESS();
  const correspHdrIdx = findRowIndex((t) => t.includes('endereco completo para correspondencia'));
  if (correspHdrIdx >= 0 && rows[correspHdrIdx + 1]) {
    enderecoSegurado = parseCommaSeparatedBrAddress(rows[correspHdrIdx + 1].text);
  }

  // E-mail & Telefone | Celular
  let emailSegurado: string | null = null;
  let telefoneSegurado: string | null = null;
  const contactHdrIdx = findRowIndex((t) => t.includes('e-mail') && t.includes('telefone'));
  if (contactHdrIdx >= 0 && rows[contactHdrIdx + 1]) {
    const valRow = rows[contactHdrIdx + 1];
    const leftText = joinLineItemsSmart(valRow.items.filter((it) => it.x < 400));
    const rightText = joinLineItemsSmart(valRow.items.filter((it) => it.x >= 400));
    if (leftText.includes('@')) emailSegurado = leftText.trim();
    if (/\d{8,}/.test(rightText.replace(/\D/g, ''))) telefoneSegurado = rightText.trim();
  }

  // Vigência: linha logo abaixo de "Vigência:" -> "De: 18/06/2026 Até: 18/06/2027"
  let vigenciaInicio = '';
  let vigenciaFim = '';
  const vigHdrIdx = findRowIndex((t) => t.startsWith('vigencia'));
  if (vigHdrIdx >= 0 && rows[vigHdrIdx + 1]) {
    const dates = rows[vigHdrIdx + 1].text.match(/\d{2}\/\d{2}\/\d{4}/g) ?? [];
    vigenciaInicio = brDateToIso(dates[0]);
    vigenciaFim = brDateToIso(dates[1]);
  }

  // Local de Risco Principal
  const riskSecIdx = findRowIndex((t) => t.startsWith('local de risco principal'));
  let localRisco = EMPTY_ADDRESS();
  let tipoImovel: string | null = null;
  if (riskSecIdx >= 0) {
    const tipoHdrIdx = findRowIndex((t) => t.includes('tipo de imovel'), riskSecIdx);
    if (tipoHdrIdx >= 0 && rows[tipoHdrIdx + 1]) {
      const valRow = rows[tipoHdrIdx + 1];
      const imovel = joinLineItemsSmart(valRow.items.filter((i) => i.x < 260));
      const resid = joinLineItemsSmart(valRow.items.filter((i) => i.x >= 260 && i.x < 410));
      const constr = joinLineItemsSmart(valRow.items.filter((i) => i.x >= 410));
      tipoImovel = [imovel, resid, constr].filter(Boolean).join(' · ') || null;
    }
    const riskAddrHdrIdx = findRowIndex((t) => t === 'endereco completo:' || t.startsWith('endereco completo'), riskSecIdx);
    if (riskAddrHdrIdx >= 0 && rows[riskAddrHdrIdx + 1]) {
      localRisco = parseCommaSeparatedBrAddress(rows[riskAddrHdrIdx + 1].text);
    }
  }

  // Coberturas Contratadas (entre cabeçalho "Cobertura ... Limite Máximo" e "Assistências 24 horas")
  const coberturas: string[] = [];
  const covHdrIdx = findRowIndex((t) => t.startsWith('cobertura') && t.includes('limite maximo'));
  const assistIdx = findRowIndex((t) => t.startsWith('assistencias 24'), Math.max(0, covHdrIdx));
  if (covHdrIdx >= 0) {
    const endIdx = assistIdx > covHdrIdx ? assistIdx : rows.length;
    const covRows = rows.slice(covHdrIdx + 1, endIdx);
    let prevLeftY = Infinity;
    for (const r of covRows) {
      const leftItems = r.items.filter((i) => i.x < 245);
      const leftText = cleanSpaces(joinLineItemsSmart(leftItems));
      if (!leftText || isCoverageHeaderOrNoise(leftText)) continue;

      const hasRightAnchor = r.items.some(
        (i) =>
          i.x >= 245 &&
          /(?:R\$|\d+[.,]\d{2}|\bN\/A\b|\bPI\b|\d+\s*(?:meses|dias)|contratad|inclus|%)/i.test(
            i.str
          )
      );
      const prevCov = coberturas[coberturas.length - 1] ?? '';
      const prevEndsOpen =
        /(?:,|;|\/|\+)$/.test(prevCov) || /\b(?:e|ou|de|da|do)$/i.test(prevCov);
      const isContinuation =
        !hasRightAnchor && coberturas.length > 0 && (prevEndsOpen || prevLeftY - r.y <= 11.5);

      if (isContinuation) {
        coberturas[coberturas.length - 1] = cleanSpaces(`${prevCov} ${leftText}`);
      } else {
        coberturas.push(leftText);
      }
      prevLeftY = r.y;
    }
  }

  // Forma de Pagamento
  let valorDocumento: string | null = null;
  let formaPagamento = '';
  const payHdrIdx = findRowIndex((t) => t.includes('premio total anual') && t.includes('opcao de pagamento'));
  if (payHdrIdx >= 0 && rows[payHdrIdx + 1]) {
    const valRow = rows[payHdrIdx + 1];
    const premioStr = joinLineItemsSmart(valRow.items.filter((i) => i.x < 140));
    const opcaoStr = joinLineItemsSmart(valRow.items.filter((i) => i.x >= 195 && i.x < 315));
    const parcStr = joinLineItemsSmart(valRow.items.filter((i) => i.x >= 315));
    if (premioStr) valorDocumento = formatBrCurrencyClean(premioStr);
    if (opcaoStr && parcStr) {
      formaPagamento = `${opcaoStr} - ${parcStr}x`;
    } else if (opcaoStr) {
      formaPagamento = opcaoStr;
    }
  }

  return {
    tipo_documento: 'apolice',
    nome_segurado: nomeSegurado,
    cpf_cnpj: cpfCnpj,
    telefone_segurado: telefoneSegurado,
    email_segurado: emailSegurado,
    seguradora: 'Seguros Unimed',
    numero_apolice: numeroProposta ? `Proposta ${numeroProposta}` : '',
    numero_proposta: numeroProposta,
    vigencia_inicio: vigenciaInicio,
    vigencia_fim: vigenciaFim,
    ramo: detectUnimedRamo(extracted.fullText),
    endereco_segurado: enderecoSegurado,
    local_risco: {
      ...localRisco,
      tipo_imovel: tipoImovel,
      placa_veiculo: null,
      modelo_veiculo: null,
    },
    coberturas_contratadas: Array.from(new Set(coberturas)),
    forma_pagamento: formaPagamento,
    placa_veiculo: null,
    status_pagamento: 'nao_identificado',
    data_vencimento_ou_pagamento: null,
    valor_documento: valorDocumento,
  };
}

function parseUnimedPdfProfile(
  extracted: ExtractedPdfContent
): { data: LocalParsedDocumentResult; kind: 'proposta' | 'endosso' | 'apolice' } {
  const isProposal = isUnimedProposalDocument(extracted);
  if (isProposal) {
    return {
      data: parseUnimedProposalPdfProfile(extracted),
      kind: 'proposta',
    };
  }
  const isEndosso = isUnimedEndossoDocument(extracted);
  return {
    data: parseUnimedApolicePdfProfile(extracted),
    kind: isEndosso ? 'endosso' : 'apolice',
  };
}

// ============================================================================
// CATÁLOGO DE PERFIS DEDICADOS PARA CADA SEGURADORA BRASILEIRA
// ============================================================================

interface DedicatedInsurerProfileSpec {
  id: string;
  insurer: string;
  label: string;
  patterns: RegExp[];
  cnpjs?: string[];
  apoliceRegexes?: RegExp[];
  propostaRegexes?: RegExp[];
  vigenciaRegexes?: RegExp[];
  seguradoNameRegexes?: RegExp[];
  defaultRamo?: LocalParsedDocumentResult['ramo'];
}

const DEDICATED_INSURER_PROFILES: DedicatedInsurerProfileSpec[] = [
  {
    id: 'porto-seguro',
    insurer: 'Porto Seguro',
    label: 'Perfil Porto Seguro',
    patterns: [/\bporto\s+seguro\b/i, /portoseguro\.com\.br/i, /\bsusep\s*:?\s*05886\b/i],
    cnpjs: ['61198164000160'],
    apoliceRegexes: [/(?:ap[oó]lice|n[°ºo.]*\s*ap[oó]lice)\s*:?\s*(\d{2,4}[.\s-]?\d{2,4}[.\s-]?\d{5,12})/i],
  },
  {
    id: 'azul',
    insurer: 'Azul Seguros',
    label: 'Perfil Azul Seguros',
    patterns: [/\bazul\s+(?:companhia\s+de\s+)?seguros\b/i, /azulseguros\.com\.br/i],
    cnpjs: ['33448150000111'],
  },
  {
    id: 'tokio-marine',
    insurer: 'Tokio Marine',
    label: 'Perfil Tokio Marine',
    patterns: [/\btokio\s+marine\b/i, /tokiomarine\.com\.br/i, /\bsusep\s*:?\s*06190\b/i],
    cnpjs: ['33164021000100'],
  },
  {
    id: 'bradesco',
    insurer: 'Bradesco Seguros',
    label: 'Perfil Bradesco Seguros',
    patterns: [/\bbradesco\s+(?:auto\/re\s+)?(?:companhia\s+de\s+)?seguros\b/i, /bradescoseguros\.com\.br/i],
    cnpjs: ['33055146000193', '92682038000100'],
  },
  {
    id: 'hdi',
    insurer: 'HDI Seguros',
    label: 'Perfil HDI Seguros',
    patterns: [/\bhdi\s+seguros\b/i, /hdiseguros\.com\.br/i, /\bsusep\s*:?\s*06572\b/i],
    cnpjs: ['29980158000157'],
  },
  {
    id: 'allianz',
    insurer: 'Allianz',
    label: 'Perfil Allianz Seguros',
    patterns: [/\ballianz\s+seguros\b/i, /\ballianz\b/i, /allianz\.com\.br/i],
    cnpjs: ['61573796000166'],
  },
  {
    id: 'suhai',
    insurer: 'Suhai Seguradora',
    label: 'Perfil Suhai Seguradora',
    patterns: [/\bsuhai\s+seguradora\b/i, /\bsuhai\b/i, /suhaiseguradora\.com/i],
    cnpjs: ['16825534000115'],
    defaultRamo: 'Auto',
  },
  {
    id: 'sancor',
    insurer: 'Sancor Seguros',
    label: 'Perfil Sancor Seguros',
    patterns: [/\bsancor\s+seguros\b/i, /sancorseguros\.com\.br/i],
    cnpjs: ['17643407000130'],
  },
  {
    id: 'sompo',
    insurer: 'Sompo Seguros',
    label: 'Perfil Sompo Seguros',
    patterns: [/\bsompo\s+seguros\b/i, /\bsompo\b/i, /sompo\.com\.br/i],
    cnpjs: ['61383493000180'],
  },
  {
    id: 'mitsui',
    insurer: 'Mitsui Sumitomo',
    label: 'Perfil Mitsui Sumitomo',
    patterns: [/\bmitsui\s+sumitomo\b/i, /msig\.com\.br/i],
    cnpjs: ['33016221000107'],
  },
  {
    id: 'sura',
    insurer: 'Seguros Sura',
    label: 'Perfil Seguros Sura',
    patterns: [/\bseguros\s+sura\b/i, /segurossura\.com\.br/i],
    cnpjs: ['33065699000127'],
  },
  {
    id: 'alfa',
    insurer: 'Alfa Seguradora',
    label: 'Perfil Alfa Seguradora',
    patterns: [/\balfa\s+seguradora\b/i, /alfaseguradora\.com\.br/i],
    cnpjs: ['02713529000188'],
  },
  {
    id: 'axa',
    insurer: 'AXA Seguros',
    label: 'Perfil AXA Seguros',
    patterns: [/\baxa\s+seguros\b/i, /axa\.com\.br/i],
    cnpjs: ['19323190000106'],
  },
  {
    id: 'chubb',
    insurer: 'Chubb',
    label: 'Perfil Chubb Seguros',
    patterns: [/\bchubb\s+seguros\b/i, /\bchubb\b/i, /chubb\.com/i],
    cnpjs: ['03502099000118'],
  },
  {
    id: 'aig',
    insurer: 'AIG Seguros',
    label: 'Perfil AIG Seguros',
    patterns: [/\baig\s+seguros\b/i, /aig\.com\.br/i],
    cnpjs: ['33040981000150'],
  },
  {
    id: 'junto',
    insurer: 'Junto Seguros',
    label: 'Perfil Junto Seguros',
    patterns: [/\bjunto\s+seguros\b/i, /juntoseguros\.com/i],
    cnpjs: ['84948157000133'],
  },
  {
    id: 'berkley',
    insurer: 'Berkley',
    label: 'Perfil Berkley',
    patterns: [/\bberkley\s+international\b/i, /\bberkley\b/i],
    cnpjs: ['07021544000189'],
  },
  {
    id: 'argo',
    insurer: 'Argo Seguros',
    label: 'Perfil Argo Seguros',
    patterns: [/\bargo\s+seguros\b/i],
    cnpjs: ['14868712000131'],
  },
  {
    id: 'fairfax',
    insurer: 'FF Seguros (Fairfax)',
    label: 'Perfil FF Seguros (Fairfax)',
    patterns: [/\bfairfax\b/i, /\bff\s+seguros\b/i],
    cnpjs: ['10793428000192'],
  },
  {
    id: 'fator',
    insurer: 'Fator Seguradora',
    label: 'Perfil Fator Seguradora',
    patterns: [/\bfator\s+seguradora\b/i],
    cnpjs: ['33061813000140'],
  },
  {
    id: 'essor',
    insurer: 'Essor Seguros',
    label: 'Perfil Essor Seguros',
    patterns: [/\bessor\s+seguros\b/i],
    cnpjs: ['14525684000150'],
  },
  {
    id: 'excelsior',
    insurer: 'Excelsior Seguros',
    label: 'Perfil Excelsior Seguros',
    patterns: [/\bexcelsior\s+(?:companhia\s+de\s+)?seguros\b/i],
    cnpjs: ['33054826000192'],
  },
  {
    id: 'gente',
    insurer: 'Gente Seguradora',
    label: 'Perfil Gente Seguradora',
    patterns: [/\bgente\s+seguradora\b/i],
    cnpjs: ['90180605000102'],
  },
  {
    id: 'swissre',
    insurer: 'Swiss Re',
    label: 'Perfil Swiss Re',
    patterns: [/\bswiss\s+re\b/i],
  },
  {
    id: 'icatu',
    insurer: 'Icatu Seguros',
    label: 'Perfil Icatu Seguros',
    patterns: [/\bicatu\s+seguros\b/i],
    cnpjs: ['42283770000139'],
    defaultRamo: 'Vida',
  },
  {
    id: 'mag',
    insurer: 'MAG Seguros (Mongeral)',
    label: 'Perfil MAG Seguros',
    patterns: [/\bmag\s+seguros\b/i, /\bmongeral\s+aegon\b/i],
    cnpjs: ['33608308000173'],
    defaultRamo: 'Vida',
  },
  {
    id: 'metlife',
    insurer: 'MetLife',
    label: 'Perfil MetLife',
    patterns: [/\bmetlife\b/i],
    cnpjs: ['02102498000129'],
    defaultRamo: 'Vida',
  },
  {
    id: 'prudential',
    insurer: 'Prudential',
    label: 'Perfil Prudential',
    patterns: [/\bprudential\s+do\s+brasil\b/i, /\bprudential\b/i],
    cnpjs: ['33061862000183'],
    defaultRamo: 'Vida',
  },
  {
    id: 'capemisa',
    insurer: 'Capemisa',
    label: 'Perfil Capemisa',
    patterns: [/\bcapemisa\b/i],
    cnpjs: ['08602745000132'],
    defaultRamo: 'Vida',
  },
  {
    id: 'centauro',
    insurer: 'Centauro-ON',
    label: 'Perfil Centauro-ON',
    patterns: [/\bcentauro-?on\b/i, /\bcentauro\s+vida\b/i],
    defaultRamo: 'Vida',
  },
  {
    id: 'mbm',
    insurer: 'MBM Seguradora',
    label: 'Perfil MBM Seguradora',
    patterns: [/\bmbm\s+seguradora\b/i],
    cnpjs: ['87883807000106'],
  },
  {
    id: 'americanlife',
    insurer: 'American Life',
    label: 'Perfil American Life',
    patterns: [/\bamerican\s+life\b/i],
    defaultRamo: 'Vida',
  },
  {
    id: 'aruana',
    insurer: 'Aruana Seguradora',
    label: 'Perfil Aruana Seguradora',
    patterns: [/\baruana\s+seguradora\b/i],
    defaultRamo: 'Vida',
  },
  {
    id: 'previsul',
    insurer: 'Previsul',
    label: 'Perfil Previsul',
    patterns: [/\bprevisul\b/i],
    cnpjs: ['92751213000173'],
    defaultRamo: 'Vida',
  },
  {
    id: 'investprev',
    insurer: 'Investprev / Korv',
    label: 'Perfil Investprev / Korv',
    patterns: [/\binvestprev\b/i, /\bkorv\b/i],
    defaultRamo: 'Vida',
  },
  {
    id: 'affinity',
    insurer: 'Affinity Seguro Viagem',
    label: 'Perfil Affinity',
    patterns: [/\baffinity\s+seguro\b/i],
    defaultRamo: 'Vida',
  },
  {
    id: 'yelum',
    insurer: 'Yelum Seguradora',
    label: 'Perfil Yelum / Liberty',
    patterns: [/\byelum\s+seguradora\b/i, /\bliberty\s+seguros\b/i],
    cnpjs: ['61550141000172'],
  },
  {
    id: 'sulamerica',
    insurer: 'SulAmérica',
    label: 'Perfil SulAmérica',
    patterns: [/\bsulam[eé]rica\b/i],
    cnpjs: ['33041062000109'],
  },
  {
    id: 'brasilseg',
    insurer: 'Brasilseg',
    label: 'Perfil Brasilseg',
    patterns: [/\bbrasilseg\b/i, /\bbb\s+seguros\b/i],
    cnpjs: ['28196889000143'],
  },
];

const GEOMETRIC_PROFILES: ParserProfileInfo[] = [
  { id: 'ezze', label: 'Perfil EZZE Seguros', insurer: 'Ezze Seguros', mode: 'geometric' },
  { id: 'zurich', label: 'Perfil Zurich Seguros', insurer: 'Zurich', mode: 'geometric' },
  { id: 'pottencial', label: 'Perfil Pottencial Seguradora', insurer: 'Pottencial Seguradora', mode: 'geometric' },
  { id: 'mapfre', label: 'Perfil MAPFRE Seguros', insurer: 'Mapfre', mode: 'geometric' },
  { id: 'unimed', label: 'Perfil Seguros Unimed', insurer: 'Seguros Unimed', mode: 'geometric' },
  {
    id: 'unimed-endosso',
    label: 'Perfil Seguros Unimed (Endosso / FO.050)',
    insurer: 'Seguros Unimed',
    mode: 'geometric',
  },
];

const ALL_PARSER_PROFILES: ParserProfileInfo[] = [
  ...GEOMETRIC_PROFILES,
  ...DEDICATED_INSURER_PROFILES.map((spec) => ({
    id: spec.id,
    label: spec.label,
    insurer: spec.insurer,
    mode: 'dedicated' as const,
  })),
  { id: 'generic-br', label: 'Perfil Local Padrão BR', insurer: 'Outras / Padrão BR', mode: 'generic' },
];

const VALID_PARSER_PROFILE_IDS = new Set<string>(['auto', ...ALL_PARSER_PROFILES.map((p) => p.id)]);

export function getAvailableParserProfiles(): ParserProfileInfo[] {
  return ALL_PARSER_PROFILES;
}

export function isValidParserProfileId(profileId: unknown): profileId is string {
  return typeof profileId === 'string' && VALID_PARSER_PROFILE_IDS.has(profileId);
}

function detectDedicatedInsurerProfile(text: string): DedicatedInsurerProfileSpec | null {
  const digitsOnly = text.replace(/\D/g, '');
  for (const spec of DEDICATED_INSURER_PROFILES) {
    if (spec.patterns.some((rx) => rx.test(text))) {
      return spec;
    }
  }
  for (const spec of DEDICATED_INSURER_PROFILES) {
    if (spec.cnpjs?.some((cnpj) => digitsOnly.includes(cnpj))) {
      return spec;
    }
  }
  return null;
}

/**
 * Busca auxiliar por proximidade vertical (rótulo acima, valor logo abaixo)
 * para apólices tabulares de seguradoras do catálogo dedicado.
 */
function extractColumnarValueBelow(
  pages: ExtractedPdfPage[],
  labelRegex: RegExp,
  maxWidth = 220,
  maxDy = 24
): string {
  for (const page of pages.slice(0, 2)) {
    const lbl = page.items.find((it) => it.y > 50 && it.y < 820 && labelRegex.test(it.str));
    if (!lbl) continue;
    const candidates = page.items
      .filter(
        (it) =>
          it !== lbl &&
          it.y < lbl.y - 3 &&
          it.y >= lbl.y - maxDy &&
          it.x >= lbl.x - 15 &&
          it.x <= lbl.x + maxWidth
      )
      .sort((a, b) => (Math.abs(b.y - a.y) > 3 ? b.y - a.y : a.x - b.x));
    if (candidates.length === 0) continue;
    const firstY = candidates[0].y;
    const rowItems = candidates.filter((c) => Math.abs(c.y - firstY) <= 3);
    const joined = joinLineItemsSmart(rowItems);
    if (joined && !labelRegex.test(joined)) return joined;
  }
  return '';
}

function parseDedicatedInsurerDocument(
  text: string,
  spec: DedicatedInsurerProfileSpec,
  pages?: ExtractedPdfPage[]
): LocalParsedDocumentResult {
  const base = parseGenericBrazilianDocument(text);
  base.seguradora = spec.insurer;

  if (base.tipo_documento === 'apolice' && pages && pages.length > 0) {
    const tableCovs = extractGenericCoverages(text, pages);
    if (tableCovs.length > 0) {
      base.coberturas_contratadas = tableCovs;
    }
  }

  if (base.ramo === 'Outros' && spec.defaultRamo) {
    base.ramo = spec.defaultRamo;
  }

  // Tenta regexes específicas da seguradora quando algum campo principal ficou vazio
  if (!base.numero_apolice && spec.apoliceRegexes) {
    for (const rx of spec.apoliceRegexes) {
      const m = text.match(rx);
      if (m?.[1]) {
        base.numero_apolice = cleanSpaces(m[1]);
        break;
      }
    }
  }
  if (!base.numero_proposta && spec.propostaRegexes) {
    for (const rx of spec.propostaRegexes) {
      const m = text.match(rx);
      if (m?.[1]) {
        base.numero_proposta = cleanSpaces(m[1]);
        break;
      }
    }
  }

  // Fallback tabular por coordenadas (rótulo em cima, valor embaixo) para Nome, CPF, Vigência e Endereço
  if (pages && pages.length > 0) {
    if (!base.nome_segurado || base.nome_segurado.length < 4 || /susep|corretor|seguradora/i.test(base.nome_segurado)) {
      const colName = extractColumnarValueBelow(
        pages,
        /^(?:nome\s*(?:\||\/)\s*raz[aã]o\s+social|nome\s+do\s+segurado|segurado|proponente)\s*:?$/i,
        300
      );
      if (colName && colName.length >= 4 && !/susep|corretor|seguradora/i.test(colName)) {
        base.nome_segurado = colName;
      }
    }
    if (!base.vigencia_inicio || !base.vigencia_fim) {
      const colVig = extractColumnarValueBelow(pages, /^vig[eê]ncia(?:\s+da\s+ap[oó]lice)?\s*:?$/i, 320);
      const dates = colVig.match(/\d{2}\/\d{2}\/\d{4}/g) ?? [];
      if (dates.length >= 2) {
        base.vigencia_inicio = brDateToIso(dates[0]);
        base.vigencia_fim = brDateToIso(dates[1]);
      }
    }
    if (!base.endereco_segurado.logradouro) {
      const colEnd = extractColumnarValueBelow(
        pages,
        /^(?:endere[cç]o(?:\s+completo)?|logradouro)\s*:?$/i,
        340
      );
      if (colEnd && colEnd.length >= 5) {
        if (colEnd.split(',').length >= 5) {
          base.endereco_segurado = parseCommaSeparatedBrAddress(colEnd);
        } else {
          base.endereco_segurado.logradouro = colEnd;
        }
      }
    }
    if (!base.cpf_cnpj) {
      const colCpf = extractColumnarValueBelow(
        pages,
        /^(?:cpf\s*\/\s*cnpj|cpf|cnpj|documento)\s*:?$/i,
        180
      );
      const cpfFound = extractFirstCpfOrInsuredCnpj(colCpf);
      if (cpfFound) base.cpf_cnpj = cpfFound;
    }
    if (!base.placa_veiculo) {
      const colPlate = extractColumnarValueBelow(
        pages,
        /^(?:placa(?:\s+do\s+ve[íi]culo|\s*\/\s*uf)?)\s*:?$/i,
        140
      );
      const pm = colPlate.match(/\b([A-Z]{3}[- ]?\d[A-Z0-9]\d{2})\b/i);
      if (pm?.[1]) {
        base.placa_veiculo = pm[1].replace(/[- ]/g, '').toUpperCase();
        base.local_risco.placa_veiculo = base.placa_veiculo;
      }
    }
    if (!base.modelo_veiculo) {
      const { model, year } = extractVehicleModelAndYear(text, pages);
      if (model) {
        base.modelo_veiculo = model;
        base.local_risco.modelo_veiculo = model;
      }
      if (year && !base.ano_veiculo) {
        base.ano_veiculo = year;
      }
    }
  }

  return base;
}

// ============================================================================
// PÓS-PROCESSAMENTO COMUM OBRIGATÓRIO (CORRETORA → LOCAL DE RISCO, NORMALIZAÇÃO)
// ============================================================================

function isBrokerEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return lower.includes('dilamarseguros.com.br') || lower.includes('santiniseguros.com.br');
}

function formatBrPhoneClean(phone?: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return cleanSpaces(phone) || null;
}

function normalizeParsedAddress(addr?: ParsedAddress | null): ParsedAddress {
  const cleanVal = (v?: string) => {
    const s = cleanSpaces(v || '');
    if (!s || s === '-' || s === '--' || /^n\/a$/i.test(s)) return '';
    return s;
  };
  const out: ParsedAddress = {
    logradouro: cleanVal(addr?.logradouro),
    numero: cleanVal(addr?.numero),
    complemento: cleanVal(addr?.complemento),
    bairro: cleanVal(addr?.bairro),
    cidade: cleanVal(addr?.cidade),
    estado: cleanVal(addr?.estado).toUpperCase().slice(0, 2),
    cep: cleanVal(addr?.cep),
  };

  // Normaliza CEP para XXXXX-XXX
  const cepDigits = out.cep.replace(/\D/g, '');
  if (cepDigits.length === 8) {
    out.cep = `${cepDigits.slice(0, 5)}-${cepDigits.slice(5)}`;
  }

  // Separa logradouro concatenado com número e bairro/localidade no final (ex.: MAPFRE "RUA EST FAZ MAZURANA ... 0 MAZURANA")
  if (out.logradouro && !out.numero) {
    const concatWithBairro = out.logradouro.match(/^(.{6,}?)\s+(0|s\/n|\d{1,5}[a-z]?)\s+([A-ZÀ-ÿ][A-ZÀ-ÿ\s]{2,25})$/i);
    if (concatWithBairro) {
      const candidateBairro = cleanSpaces(concatWithBairro[3]);
      const isZeroOrSn = concatWithBairro[2] === '0' || /^s\/n$/i.test(concatWithBairro[2]);
      if (
        isZeroOrSn ||
        !out.bairro ||
        normalizeAccents(out.bairro) === normalizeAccents(candidateBairro) ||
        normalizeAccents(candidateBairro).includes(normalizeAccents(out.bairro))
      ) {
        out.logradouro = cleanSpaces(concatWithBairro[1]);
        out.numero = concatWithBairro[2] === '0' ? 'S/N' : concatWithBairro[2].toUpperCase();
        if (!out.bairro) {
          out.bairro = candidateBairro;
        } else if (
          !out.complemento &&
          normalizeAccents(out.bairro) !== normalizeAccents(candidateBairro) &&
          !normalizeAccents(out.logradouro).includes(normalizeAccents(candidateBairro))
        ) {
          out.complemento = candidateBairro;
        }
      }
    } else {
      const trailingNum = out.logradouro.match(/^(.{6,}?),?\s+(s\/n|\d{1,5}[a-z]?)$/i);
      if (trailingNum && !/\b(?:km|br|pr|sp|sc|rs|mg|rod|est|lote)\s*$/i.test(trailingNum[1])) {
        out.logradouro = cleanSpaces(trailingNum[1]);
        out.numero = trailingNum[2].toUpperCase();
      }
    }
  }

  return out;
}

function hasAnyAddressData(addr?: ParsedAddress | null): boolean {
  if (!addr) return false;
  return Boolean(addr.logradouro || addr.cidade || addr.cep);
}

function postProcessParsedResult(raw: LocalParsedDocumentResult): {
  data: LocalParsedDocumentResult;
  addressReplacedFromRisk: boolean;
} {
  const data = applyProposalNumberFallback({ ...raw });
  data.nome_segurado = cleanSpaces(data.nome_segurado || '');
  data.cpf_cnpj = cleanSpaces(data.cpf_cnpj || '');
  data.telefone_segurado = formatBrPhoneClean(data.telefone_segurado);
  data.email_segurado = isBrokerEmailAddress(data.email_segurado)
    ? null
    : cleanSpaces(data.email_segurado || '') || null;

  const cleanClientAddr = normalizeParsedAddress(data.endereco_segurado);
  const cleanRiskBase = normalizeParsedAddress(data.local_risco);

  const clientIsBroker = isBrokerCorrespondenceAddress(cleanClientAddr);
  const riskIsBroker = isBrokerCorrespondenceAddress(cleanRiskBase);

  const safeRiskBase: ParsedAddress = !riskIsBroker && hasAnyAddressData(cleanRiskBase)
    ? cleanRiskBase
    : !clientIsBroker && hasAnyAddressData(cleanClientAddr)
      ? { ...cleanClientAddr }
      : EMPTY_ADDRESS();

  let addressReplacedFromRisk = false;
  let finalClientAddr: ParsedAddress;

  if (clientIsBroker && hasAnyAddressData(safeRiskBase)) {
    // Regra obrigatória do usuário: substituir endereço da corretora pelo Local de Risco
    finalClientAddr = { ...safeRiskBase };
    addressReplacedFromRisk = true;
  } else if (clientIsBroker) {
    finalClientAddr = EMPTY_ADDRESS();
  } else if (!hasAnyAddressData(cleanClientAddr) && hasAnyAddressData(safeRiskBase)) {
    // Quando a cotação/proposta só traz cidade/UF/CEP no Local de Risco, preenche o Endereço do Cliente
    finalClientAddr = { ...safeRiskBase };
  } else {
    finalClientAddr = cleanClientAddr;
  }

  data.endereco_segurado = finalClientAddr;
  const resolvedModel = cleanSpaces(data.modelo_veiculo || data.local_risco?.modelo_veiculo || '') || null;
  const resolvedPlate = (data.placa_veiculo || data.local_risco?.placa_veiculo || '')
    .replace(/[- ]/g, '')
    .toUpperCase() || null;

  data.placa_veiculo = resolvedPlate;
  data.modelo_veiculo = resolvedModel;
  data.ano_veiculo = data.ano_veiculo ? cleanSpaces(data.ano_veiculo) : null;
  if (data.ramo === 'Outros' && (resolvedPlate || resolvedModel)) {
    data.ramo = 'Auto';
  }
  data.local_risco = {
    ...safeRiskBase,
    tipo_imovel: data.local_risco?.tipo_imovel ?? null,
    placa_veiculo: resolvedPlate,
    modelo_veiculo: resolvedModel,
  };

  if (data.tipo_documento !== 'apolice') {
    data.coberturas_contratadas = [];
    data.coberturas_detalhes = undefined;
  } else {
    const normalizedCovs = normalizeAndSplitCoverages(
      data.coberturas_contratadas ?? [],
      data.coberturas_detalhes
    );
    data.coberturas_contratadas = normalizedCovs.names;
    data.coberturas_detalhes =
      Object.keys(normalizedCovs.detailsByName).length > 0
        ? normalizedCovs.detailsByName
        : undefined;
  }

  return { data, addressReplacedFromRisk };
}

// ============================================================================
// ENTRYPOINTS PÚBLICOS
// ============================================================================

/**
 * Garante que propostas sem número de apólice ainda preencham o identificador
 * no formulário de sinistro ("Proposta <número>").
 */
function applyProposalNumberFallback(data: LocalParsedDocumentResult): LocalParsedDocumentResult {
  if (!data.numero_apolice && data.numero_proposta) {
    return {
      ...data,
      numero_apolice: `Proposta ${data.numero_proposta}`,
    };
  }
  return data;
}

/**
 * Pré-carrega o motor e o worker do pdfjs-dist em segundo plano no boot do servidor
 * para que até a primeira leitura de PDF execute em <60ms.
 */
export async function warmUpPdfParser(): Promise<void> {
  try {
    const pdfjs = await getPdfJs();
    const minimalPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer<< /Size 4 /Root 1 0 R >>\nstartxref\n183\n%%EOF\n',
      'ascii'
    );
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(minimalPdf),
      useSystemFonts: true,
      disableFontFace: true,
      verbosity: 0,
    }).promise;
    await doc.destroy?.();
  } catch {
    // Será inicializado sob demanda caso falhe no boot
  }
}

export interface ParsePdfOptions {
  password?: string;
  profileId?: string;
}

/**
 * Faz leitura local instantânea (sem IA) de um PDF em memória.
 * Detecta automaticamente os perfis dedicados por coordenadas (EZZE, Zurich,
 * Pottencial, MAPFRE, Seguros Unimed) e os perfis dedicados de cada seguradora
 * do catálogo brasileiro — ou aplica o perfil forçado pelo operador.
 */
export async function parsePolicyPdfLocal(
  pdfBuffer: Buffer,
  options?: ParsePdfOptions
): Promise<LocalParseOutcome> {
  const startedAt = Date.now();
  const extracted = await extractPdfContent(pdfBuffer, options?.password);
  const totalChars = extracted.fullText.replace(/\s+/g, '').length;

  if (totalChars < 20) {
    throw new PdfNoTextLayerError(
      'Este PDF não possui camada de texto selecionável (imagem digitalizada ou texto em curvas). Como o leitor opera 100% localmente sem IA, envie o PDF digital original emitido pela seguradora ou cole os dados no campo de texto.'
    );
  }

  const forcedId = options?.profileId && options.profileId !== 'auto' ? options.profileId : null;

  const finalize = (
    raw: LocalParsedDocumentResult,
    profileId: string,
    profileLabel: string
  ): LocalParseOutcome => {
    const { data, addressReplacedFromRisk } = postProcessParsedResult(raw);
    return {
      data,
      meta: {
        engine: 'local',
        profileId,
        profileLabel,
        elapsedMs: Math.max(1, Date.now() - startedAt),
        pagesRead: extracted.pages.length,
        addressReplacedFromRisk,
      },
    };
  };

  if (forcedId === 'ezze' || (!forcedId && isEzzeDocument(extracted.fullText))) {
    return finalize(parseEzzePdfProfile(extracted), 'ezze', 'Perfil EZZE Seguros');
  }

  if (forcedId === 'zurich' || (!forcedId && isZurichDocument(extracted.fullText))) {
    const isProposal = isZurichProposalDocument(extracted);
    return finalize(
      isProposal ? parseZurichProposalPdfProfile(extracted) : parseZurichPdfProfile(extracted),
      'zurich',
      isProposal ? 'Perfil Zurich Seguros (Proposta)' : 'Perfil Zurich Seguros'
    );
  }

  if (forcedId === 'pottencial' || (!forcedId && isPottencialDocument(extracted.fullText))) {
    const isProposal = isPottencialProposalDocument(extracted);
    return finalize(
      parsePottencialPdfProfile(extracted),
      'pottencial',
      isProposal ? 'Perfil Pottencial Seguradora (Proposta)' : 'Perfil Pottencial Seguradora'
    );
  }

  if (forcedId === 'mapfre' || (!forcedId && isMapfreDocument(extracted.fullText))) {
    const { data: rawMapfre, kind } = parseMapfrePdfProfile(extracted);
    const profileLabel =
      kind === 'cotacao'
        ? 'Perfil MAPFRE Seguros (Cotação)'
        : kind === 'proposta'
          ? 'Perfil MAPFRE Seguros (Proposta)'
          : 'Perfil MAPFRE Seguros';
    return finalize(rawMapfre, 'mapfre', profileLabel);
  }

  if (
    forcedId === 'unimed' ||
    forcedId === 'unimed-endosso' ||
    (!forcedId && isUnimedDocument(extracted.fullText))
  ) {
    const { data: rawUnimed, kind } = parseUnimedPdfProfile(extracted);
    const profileLabel =
      kind === 'proposta'
        ? 'Perfil Seguros Unimed (Proposta)'
        : kind === 'endosso' || forcedId === 'unimed-endosso'
          ? 'Perfil Seguros Unimed (Endosso)'
          : 'Perfil Seguros Unimed';
    const resolvedId =
      forcedId === 'unimed-endosso' || kind === 'endosso' ? 'unimed-endosso' : 'unimed';
    return finalize(rawUnimed, resolvedId, profileLabel);
  }

  if (forcedId && forcedId !== 'generic-br') {
    const spec = DEDICATED_INSURER_PROFILES.find((p) => p.id === forcedId);
    if (spec) {
      return finalize(
        parseDedicatedInsurerDocument(extracted.fullText, spec, extracted.pages),
        spec.id,
        spec.label
      );
    }
  }

  if (!forcedId) {
    const matchedSpec = detectDedicatedInsurerProfile(extracted.fullText);
    if (matchedSpec) {
      return finalize(
        parseDedicatedInsurerDocument(extracted.fullText, matchedSpec, extracted.pages),
        matchedSpec.id,
        matchedSpec.label
      );
    }
  }

  const rawGeneric = parseGenericBrazilianDocument(extracted.fullText);
  return finalize(
    rawGeneric,
    'generic-br',
    rawGeneric.seguradora ? `Perfil Local · ${rawGeneric.seguradora}` : 'Perfil Local Padrão BR'
  );
}

/**
 * Faz leitura local instantânea (sem IA) de texto colado de apólice, boleto ou comprovante.
 */
export function parsePolicyTextLocal(
  rawText: string,
  options?: { profileId?: string }
): LocalParseOutcome {
  const startedAt = Date.now();
  const cleaned = rawText.trim();
  const forcedId = options?.profileId && options.profileId !== 'auto' ? options.profileId : null;

  let profileId = 'generic-br';
  let profileLabel = 'Perfil Local Padrão BR';
  let rawData: LocalParsedDocumentResult;

  const forcedSpec = forcedId ? DEDICATED_INSURER_PROFILES.find((p) => p.id === forcedId) : undefined;
  const detectedSpec = !forcedId ? detectDedicatedInsurerProfile(cleaned) : undefined;

  if (forcedSpec) {
    rawData = parseDedicatedInsurerDocument(cleaned, forcedSpec);
    profileId = forcedSpec.id;
    profileLabel = `${forcedSpec.label} (Texto)`;
  } else if (forcedId === 'ezze' || (!forcedId && isEzzeDocument(cleaned))) {
    rawData = parseGenericBrazilianDocument(cleaned);
    rawData.seguradora = 'Ezze Seguros';
    profileId = 'ezze';
    profileLabel = 'Perfil EZZE Seguros (Texto)';
  } else if (forcedId === 'zurich' || (!forcedId && isZurichDocument(cleaned))) {
    rawData = parseGenericBrazilianDocument(cleaned);
    rawData.seguradora = 'Zurich';
    profileId = 'zurich';
    profileLabel = 'Perfil Zurich Seguros (Texto)';
  } else if (forcedId === 'pottencial' || (!forcedId && isPottencialDocument(cleaned))) {
    rawData = parseGenericBrazilianDocument(cleaned);
    rawData.seguradora = 'Pottencial Seguradora';
    profileId = 'pottencial';
    profileLabel = 'Perfil Pottencial Seguradora (Texto)';
  } else if (forcedId === 'mapfre' || (!forcedId && isMapfreDocument(cleaned))) {
    rawData = parseGenericBrazilianDocument(cleaned);
    rawData.seguradora = 'Mapfre';
    profileId = 'mapfre';
    profileLabel = 'Perfil MAPFRE Seguros (Texto)';
  } else if (
    forcedId === 'unimed' ||
    forcedId === 'unimed-endosso' ||
    (!forcedId && isUnimedDocument(cleaned))
  ) {
    rawData = parseGenericBrazilianDocument(cleaned);
    rawData.seguradora = 'Seguros Unimed';
    const isEndossoText =
      forcedId === 'unimed-endosso' || /\bendosso\s+de\s+seguro\b/i.test(cleaned);
    profileId = isEndossoText ? 'unimed-endosso' : 'unimed';
    profileLabel = isEndossoText
      ? 'Perfil Seguros Unimed (Endosso · Texto)'
      : 'Perfil Seguros Unimed (Texto)';
  } else if (detectedSpec) {
    rawData = parseDedicatedInsurerDocument(cleaned, detectedSpec);
    profileId = detectedSpec.id;
    profileLabel = `${detectedSpec.label} (Texto)`;
  } else {
    rawData = parseGenericBrazilianDocument(cleaned);
    if (rawData.seguradora) {
      profileLabel = `Perfil Local · ${rawData.seguradora}`;
    }
  }

  const { data, addressReplacedFromRisk } = postProcessParsedResult(rawData);

  return {
    data,
    meta: {
      engine: 'local',
      profileId,
      profileLabel,
      elapsedMs: Math.max(1, Date.now() - startedAt),
      pagesRead: 1,
      addressReplacedFromRisk,
    },
  };
}
