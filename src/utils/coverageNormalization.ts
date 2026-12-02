/**
 * Utilitário compartilhado (Backend + Frontend) para limpeza, desmembramento
 * e unificação semântica de coberturas extraídas de apólices e regras de seguradoras.
 */

export interface ParsedCoverageEntry {
  /** Nome limpo e individual da cobertura (ex: "Danos Elétricos", "Queda de Raio") */
  name: string;
  /** Detalhe curto opcional preservado da tabela da apólice (ex: "PI: 6 meses", "N/A") */
  detail?: string;
}

export function normalizeCoverageMatchText(value: string | undefined | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanSpacesLocal(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function cleanEdgePunctuation(raw: string): string {
  return cleanSpacesLocal(
    raw
      .replace(/^[\s\-–—•.,;:/|]+/, '')
      .replace(/[\s\-–—•.,;:/|]+$/, '')
  );
}

const UPPERCASE_ACRONYMS = new Set(['RCF-V', 'IPA', 'PI', 'N/A', 'APP', 'DM', 'DC', 'DMO', 'LMI']);
const LOWERCASE_CONNECTORS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'ou',
  'com',
  'em',
  'para',
  'por',
  'a',
  'ao',
  'à',
  'às',
  'na',
  'no',
  'sem',
]);

function smartTitleCasePortuguese(text: string): string {
  const words = cleanSpacesLocal(text).split(' ').filter(Boolean);
  return words
    .map((word, idx) => {
      const upper = word.toUpperCase();
      if (UPPERCASE_ACRONYMS.has(upper)) return upper;
      if (/^24\s*h(?:oras)?$/i.test(word)) {
        return word.toLowerCase() === '24h' ? '24h' : '24 horas';
      }
      if (/^\([A-Z0-9-]+\)$/i.test(word)) {
        return upper;
      }
      const lower = word.toLowerCase();
      if (idx > 0 && LOWERCASE_CONNECTORS.has(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Remove prefixos de cabeçalho que possam ter vazado da tabela de coberturas da apólice.
 */
export function stripCoverageHeaderPrefix(raw: string): string {
  let current = cleanSpacesLocal(raw);
  const headerPrefixes = [
    /^(?:descri[cç][aã]o\s+da\s+cobertura|coberturas?\s+(?:b[aá]sicas?|adicionais?|contratadas?|vigentes?)|cobertura\s+b[aá]sica)\s*[:\-–]?\s+/i,
    /^b[aá]sica\s*:\s*/i,
    /^adicional\s*:\s*/i,
  ];
  let changed = true;
  while (changed) {
    changed = false;
    for (const rx of headerPrefixes) {
      const next = current.replace(rx, '');
      if (next !== current) {
        current = cleanSpacesLocal(next);
        changed = true;
      }
    }
  }
  return current;
}

/**
 * Identifica linhas que são apenas cabeçalhos de tabela, totais ou avisos jurídicos de formulários.
 */
export function isCoverageHeaderOrNoise(raw: string): boolean {
  const norm = normalizeCoverageMatchText(raw).replace(/[:\-–.,;]+$/g, '').trim();
  if (!norm || norm.length < 3) return true;

  if (
    /^(?:descricao\s+da\s+cobertura|cobertura|coberturas|cobertura\s+basica|coberturas\s+basicas|coberturas\s+adicionais|coberturas\s+contratadas|coberturas\s+vigentes|garantias|limite\s+maximo(?:\s+de\s+indenizacao)?|lmi|valor\s+segurado|importancia\s+segurada|franquia|participacao\s+obrigatoria|p\.?\s*i\.?|premio(?:\s+liquido|\s+total)?|assistencias?(?:\s+24\s*horas?)?|total(?:\s+geral)?|subtotal|iof|contratada|nao\s+contratada|n\/a)$/.test(
      norm
    )
  ) {
    return true;
  }

  // Apenas números, moeda, percentual ou prazo isolado
  if (/^(?:r\$\s*[\d.,]+|[\d.,]+\s*%?|\d+\s+(?:mes|meses|dia|dias|ano|anos))$/.test(norm)) {
    return true;
  }

  // Textos jurídicos / rodapés de formulários (ex: Aviso de Sinistro / Auto de Pagamento)
  if (
    norm.length > 130 &&
    /(?:cnpj|susep|declaro|estou\s+ciente|codigo\s+civil|ouvidoria|resido\s+no\s+brasil|instrucao\s+normativa|sac\b|indenizacao\s+securitaria)/.test(
      norm
    )
  ) {
    return true;
  }
  if (/(?:cnpj\/mf|reg\.?\s*susep|central\s+de\s+relacionamento|deficiente\s+auditivo|cerqueira\s+cesar)/.test(norm)) {
    return true;
  }

  return false;
}

/**
 * Separa sufixos de tabela como "PI: 6 meses" ou "N/A" do nome da cobertura,
 * preservando-os como detalhe curto discreto.
 */
export function extractCoverageDetailSuffix(raw: string): { cleanName: string; detail?: string } {
  let working = cleanSpacesLocal(raw);
  const details: string[] = [];

  // Captura "· PI: 6 meses" / "(PI: 6 meses)" / "PI: 6 meses" no fim ou solto
  const piMatch = working.match(
    /(?:\s*[·\-–|]?\s*\(?\s*(P\.?\s*I\.?\s*:?\s*\d+\s*(?:mes(?:es)?|dias?|anos?))\s*\)?)$/i
  );
  if (piMatch) {
    const rawPi = cleanSpacesLocal(piMatch[1]).replace(/^p\.?\s*i\.?\s*:?\s*/i, 'PI: ');
    details.push(rawPi);
    working = cleanSpacesLocal(working.slice(0, piMatch.index));
  }

  // Captura "N/A" ou "Não contratada" no fim (ou após separador)
  const naMatch = working.match(/(?:\s*[·\-–|]?\s*\(?\s*(N\/A|N[aã]o\s+contratad[ao])\s*\)?)$/i);
  if (naMatch) {
    const label = /^n\/a$/i.test(naMatch[1]) ? 'N/A' : cleanSpacesLocal(naMatch[1]);
    details.push(label);
    working = cleanSpacesLocal(working.slice(0, naMatch.index));
  }

  // Captura eventual "(LMI ...)" ou "R$ ..." residual no fim
  const lmiTailMatch = working.match(/\s+(?:LMI\s*:?\s*)?R\$\s*[\d.,]+$/i);
  if (lmiTailMatch) {
    working = cleanSpacesLocal(working.slice(0, lmiTailMatch.index));
  }

  return {
    cleanName: cleanEdgePunctuation(working),
    detail: details.length > 0 ? details.join(' · ') : undefined,
  };
}

/**
 * Quebra strings onde várias coberturas da tabela acabaram concatenadas na mesma linha/célula.
 * Exemplo:
 * - "Danos Elétricos Perda ou Pagamento de Aluguel PI: 6 meses Roubo ou Subtração de Bens com Vestígios"
 *   -> ["Danos Elétricos", "Perda ou Pagamento de Aluguel PI: 6 meses", "Roubo ou Subtração de Bens com Vestígios"]
 */
export function splitConcatenatedCoverageStrings(raw: string): string[] {
  const preCleaned = stripCoverageHeaderPrefix(raw);
  if (!preCleaned || isCoverageHeaderOrNoise(preCleaned)) return [];

  // Passo 1: Quebrar imediatamente APÓS marcadores "PI: X meses" ou "N/A" seguidos de outra cobertura
  const splitAfterMarkers = preCleaned
    .replace(
      /(\bP\.?\s*I\.?\s*:?\s*\d+\s*(?:mes(?:es)?|dias?|anos?))\s+(?=[A-ZÀ-Ÿ])/gi,
      '$1\n'
    )
    .replace(/(\bN\/A)\s+(?=[A-ZÀ-Ÿ])/g, '$1\n');

  const firstChunks = splitAfterMarkers
    .split('\n')
    .map((s) => cleanSpacesLocal(s))
    .filter(Boolean);

  // Passo 2: Quebrar ANTES do início de uma nova cobertura conhecida quando concatenada após outra
  const coverageBoundaryStarts = [
    'Inc[eê]ndio',
    'Danos\\s+El[eé]tricos',
    'Perda\\s+ou\\s+Pagamento\\s+de\\s+Aluguel',
    'Pagamento\\s+(?:ou\\s+Perda\\s+)?de\\s+Aluguel',
    'Despesas\\s+com\\s+Aluguel',
    'Roubo\\s+(?:e|ou)\\s+Subtra[cç][aã]o',
    'Roubo\\s+(?:e|ou)\\s+Furto',
    'Subtra[cç][aã]o\\s+de\\s+Bens',
    'Rompimento\\s+de\\s+Tubula[cç]',
    'Ruptura\\s+de\\s+Tubula[cç]',
    'Vazamento\\s+de\\s+Tubula[cç]',
    'Vendaval',
    'Quebra\\s+de\\s+Vidros',
    'Despesas\\s+de\\s+(?:Salvamento|Conten[cç][aã]o)',
    'Impacto\\s+de\\s+Ve[ií]culos',
    'Impac\\.?\\s*Ve[ií]culos',
    'Responsabilidade\\s+Civil',
    'Recomposi[cç][aã]o\\s+de\\s+Documentos',
    'Equipamentos\\s+Eletr[oô]nicos',
    'Alagamento',
    'Desmoronamento',
    'Tumultos',
    'Lucros\\s+Cessantes',
    'Assist[eê]ncia\\s+(?:24|Essencial|Funeral|Residencial|Auto)',
    'Morte\\s+(?:Natural|Acidental)',
    'Invalidez\\s+Permanente',
    'Doen[cç]as\\s+Graves',
    'Terceiros\\s*\\(RCF-?V\\)',
  ];

  const boundaryRegex = new RegExp(
    `(?<=.{4})\\s+(?=(?:${coverageBoundaryStarts.join('|')})\\b)`,
    'gi'
  );

  const output: string[] = [];
  for (const chunk of firstChunks) {
    const pieces = chunk.split(boundaryRegex);
    let buffer = '';
    for (const piece of pieces) {
      const trimmed = cleanSpacesLocal(piece);
      if (!trimmed) continue;
      // Não quebrar se a parte anterior terminou em separador ou preposição de frase composta
      if (
        buffer &&
        /(?:,|;|\/|\+|\be|\bou|\bde|\bda|\bdo|\bdas|\bdos|\bcom|\bem)$/i.test(buffer)
      ) {
        buffer = `${buffer} ${trimmed}`;
      } else {
        if (buffer) output.push(buffer);
        buffer = trimmed;
      }
    }
    if (buffer) output.push(buffer);
  }

  return output.filter((item) => !isCoverageHeaderOrNoise(item));
}

/**
 * Reúne fragmentos adjacentes que foram partidos no meio de uma enumeração no PDF
 * (ex: ["Rompimento de Tubulação", "Vendaval, Furacão,"] + ["Ciclone, Tornado, Queda de Granizo e Neve"]).
 */
function repairBrokenCoverageFragments(items: string[]): string[] {
  const repaired: string[] = [];
  for (const rawItem of items) {
    const item = cleanSpacesLocal(rawItem);
    if (!item) continue;

    const prev = repaired[repaired.length - 1];
    if (
      prev &&
      (/(?:,|;|\/|\+|:)$/.test(prev) || /\b(?:e|ou|de|da|do|com)$/i.test(prev)) &&
      !/\b(?:N\/A|\d+\s*(?:mes|meses|dias))$/i.test(prev)
    ) {
      repaired[repaired.length - 1] = cleanSpacesLocal(`${prev} ${item}`);
    } else {
      repaired.push(item);
    }
  }
  return repaired;
}

/**
 * Expande siglas/abreviações comuns de apólices (ex: Mapfre INC/RAIO/EXPLOSAO)
 * e padroniza acentuação e capitalização.
 */
export function normalizeSingleCoverageLabel(raw: string): string {
  const cleaned = cleanEdgePunctuation(stripCoverageHeaderPrefix(raw));
  if (!cleaned) return '';

  const norm = normalizeCoverageMatchText(cleaned);

  // Abreviações comuns de apólices compactas
  if (norm === 'inc' || norm === 'inc.') return 'Incêndio';
  if (norm === 'raio') return 'Queda de Raio';
  if (norm === 'explosao' || norm === 'explosao de qualquer natureza') return 'Explosão';
  if (norm === 'fumaca') return 'Fumaça';
  if (norm === 'queda aeronave' || norm === 'queda de aeronave' || norm === 'queda de aeronaves') {
    return 'Queda de Aeronaves';
  }
  if (norm === 'impac.veiculos' || norm === 'impac veiculos' || norm === 'impacto de veiculos') {
    return 'Impacto de Veículos';
  }
  if (norm === 'granizo' || norm === 'queda de granizo') return 'Queda de Granizo';
  if (norm === 'furacao') return 'Furacão';
  if (norm === 'recomposicao de documentos') return 'Recomposição de Documentos';
  if (norm === 'danos eletricos') return 'Danos Elétricos';
  if (norm === 'responsabilidade civil familiar') return 'Responsabilidade Civil Familiar';
  if (norm === 'alugueis' || norm === 'aluguel') return 'Aluguéis';

  // Padroniza Title Case PT-BR quando houver palavras não-conectoras em minúsculas ou tudo em maiúsculas
  const words = cleaned.split(' ').filter(Boolean);
  const hasLowerContentWord = words.some((w, idx) => {
    if (idx === 0) return /^[a-zà-ÿ]/.test(w);
    const bare = w.replace(/^[^A-Za-zÀ-ÿ]+|[^A-Za-zÀ-ÿ]+$/g, '');
    if (!bare) return false;
    if (LOWERCASE_CONNECTORS.has(bare.toLowerCase())) return false;
    return /^[a-zà-ÿ]/.test(bare);
  });
  const letters = cleaned.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const isAllUpper = letters.length > 4 && cleaned === cleaned.toUpperCase();

  if (isAllUpper || hasLowerContentWord) {
    return smartTitleCasePortuguese(cleaned);
  }

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Preserva pares ligados por " e " que formam uma única cobertura indivisível
 * antes de separar listas amplas.
 */
function splitBroadCoverageTokens(raw: string): string[] {
  const cleaned = cleanEdgePunctuation(raw);
  if (!cleaned) return [];

  const normWhole = normalizeCoverageMatchText(cleaned);

  // Coberturas únicas cuja barra "/" ou parênteses fazem parte do nome padrão no Auto
  if (
    normWhole === 'colisao / compreensiva (segurado)' ||
    normWhole === 'terceiros (rcf-v)'
  ) {
    return [cleaned];
  }

  // "Compreensiva (Colisão, Incêndio e Roubo)" -> manter ou separar? Separamos apenas os riscos dentro ou preservamos
  if (normWhole.startsWith('compreensiva (')) {
    const inner = cleaned.match(/\(([^)]+)\)/)?.[1];
    if (inner) {
      return splitBroadCoverageTokens(inner);
    }
  }

  // Protege expressões atômicas com " e " / " ou " para não quebrar no meio
  let masked = cleaned
    .replace(/\b(Despesas\s+de\s+Salvamento)\s+e\s+(Conten[cç][aã]o)\b/gi, '$1__E__$2')
    .replace(/\b(Despesas\s+de\s+Conten[cç][aã]o)\s+ou\s+(Salvamento)\b/gi, '$1__OU__$2')
    .replace(/\b(Salvamento)\s+e\s+(Conten[cç][aã]o)\b/gi, '$1__E__$2')
    .replace(/\b(Roubo)\s+e\s+(Subtra[cç][aã]o\s+de\s+Bens[^\n,;]*)/gi, '$1__E__$2')
    .replace(/\b(Roubo)\s+e\s+(Furto\s+qualificado\s+de\s+Bens)\b/gi, '$1__E__$2')
    .replace(/\b(Quebra\s+de\s+Vidros)\s+e\s+(Espelhos)\b/gi, '$1__E__$2')
    .replace(/\b(M[aá]rmore)\s+e\s+(Granito)\b/gi, '$1__E__$2')
    .replace(/\b(Perda)\s+ou\s+(Pagamento\s+de\s+Aluguel)\b/gi, '$1__OU__$2')
    .replace(/\b(Morte\s+Natural)\s*\/\s*(Acidental)\b/gi, '$1__SLASH__$2');

  const rawTokens = masked
    .split(/\s*[,;/+]\s*|\s+\be\b\s+/i)
    .map((token) =>
      cleanEdgePunctuation(
        token
          .replace(/__E__/g, ' e ')
          .replace(/__OU__/g, ' ou ')
          .replace(/__SLASH__/g, ' / ')
      )
    )
    .filter((t) => {
      if (t.length < 2) return false;
      const n = normalizeCoverageMatchText(t);
      return Boolean(n && n !== 'etc' && n !== 'outros' && n !== 'outras');
    });

  // Re-expande "Morte Natural / Acidental" em ["Morte Natural", "Morte Acidental"]
  const expanded: string[] = [];
  for (const token of rawTokens) {
    if (normalizeCoverageMatchText(token) === 'morte natural / acidental') {
      expanded.push('Morte Natural', 'Morte Acidental');
    } else {
      expanded.push(token);
    }
  }

  return expanded;
}

/**
 * Chave canônica para evitar duplicatas semânticas entre coberturas da apólice e padrão do ramo.
 */
export function getCanonicalCoverageKey(name: string): string {
  const norm = normalizeCoverageMatchText(name);
  if (!norm) return '';

  if (
    norm === 'perda ou pagamento de aluguel' ||
    norm === 'pagamento ou perda de aluguel' ||
    norm === 'despesas com aluguel' ||
    norm === 'aluguel' ||
    norm === 'alugueis'
  ) {
    return 'sem:aluguel';
  }

  if (
    norm === 'rompimento de tubulacao' ||
    norm === 'rompimento de tubulacoes' ||
    norm === 'ruptura de tubulacao' ||
    norm === 'ruptura de tubulacoes' ||
    norm === 'vazamento de tubulacao' ||
    norm === 'vazamento de tubulacoes'
  ) {
    return 'sem:tubulacao';
  }

  if (
    norm === 'roubo ou subtracao de bens' ||
    norm === 'roubo ou subtracao de bens com vestigios' ||
    norm === 'roubo e subtracao de bens' ||
    norm === 'roubo e subtracao de bens com arrombamento' ||
    norm === 'roubo e furto qualificado de bens' ||
    norm === 'subtracao de bens'
  ) {
    return 'sem:roubo_subtracao_bens';
  }

  if (norm === 'granizo' || norm === 'queda de granizo') {
    return 'sem:granizo';
  }

  if (norm === 'queda de aeronave' || norm === 'queda de aeronaves' || norm === 'queda aeronave') {
    return 'sem:queda_aeronaves';
  }

  if (
    norm === 'despesas de salvamento e contencao' ||
    norm === 'despesas de contencao ou salvamento'
  ) {
    return 'sem:salvamento_contencao';
  }

  if (
    norm === 'quebra de vidros' ||
    norm === 'quebra de vidros e espelhos' ||
    norm === 'vidros'
  ) {
    return 'sem:vidros';
  }

  if (norm === 'explosao' || norm === 'explosao de qualquer natureza') {
    return 'sem:explosao';
  }

  if (norm === 'alagamento' || norm === 'inundacao' || norm === 'alagamento / inundacao') {
    return 'sem:alagamento';
  }

  if (norm === 'assistencia 24h' || norm === 'assistencia 24 horas' || norm === 'assistencia essencial - 24 horas' || norm === 'assistencia essencial') {
    return 'sem:assistencia_24h';
  }

  return norm;
}

/**
 * Limpa, separa coberturas concatenadas, remove cabeçalhos, extrai detalhes curtos (PI / N/A)
 * e desmembra coberturas amplas em botões individuais sem duplicatas.
 */
export function normalizeAndSplitCoverages(
  rawCoverages: Array<string | undefined | null>,
  existingDetailsByName?: Record<string, string>
): {
  entries: ParsedCoverageEntry[];
  names: string[];
  detailsByName: Record<string, string>;
} {
  // 1) Separa strings concatenadas
  const flatSplit: string[] = [];
  for (const raw of rawCoverages) {
    if (!raw || typeof raw !== 'string') continue;
    flatSplit.push(...splitConcatenatedCoverageStrings(raw));
  }

  // 2) Repara fragmentos que ficaram quebrados no meio da enumeração
  const repaired = repairBrokenCoverageFragments(flatSplit);

  // 3) Extrai detalhe curto e desmembra coberturas amplas em individuais
  const entries: ParsedCoverageEntry[] = [];
  const seenKeys = new Map<string, number>();

  for (const item of repaired) {
    const { cleanName, detail } = extractCoverageDetailSuffix(item);
    if (!cleanName || isCoverageHeaderOrNoise(cleanName)) continue;

    const parts = splitBroadCoverageTokens(cleanName);
    const effectiveParts = parts.length > 0 ? parts : [cleanName];

    for (const part of effectiveParts) {
      const normalizedName = normalizeSingleCoverageLabel(part);
      if (!normalizedName || isCoverageHeaderOrNoise(normalizedName)) continue;

      const canonical = getCanonicalCoverageKey(normalizedName);
      if (!canonical) continue;

      const inheritedDetail =
        detail ??
        existingDetailsByName?.[normalizedName] ??
        existingDetailsByName?.[cleanName];

      const existingIdx = seenKeys.get(canonical);
      if (existingIdx !== undefined) {
        // Se já existe e o novo traz detalhe curto que faltava, preserva o detalhe
        if (inheritedDetail && !entries[existingIdx].detail) {
          entries[existingIdx] = {
            ...entries[existingIdx],
            detail: inheritedDetail,
          };
        }
        continue;
      }

      seenKeys.set(canonical, entries.length);
      entries.push({
        name: normalizedName,
        ...(inheritedDetail ? { detail: inheritedDetail } : {}),
      });
    }
  }

  const names = entries.map((e) => e.name);
  const detailsByName: Record<string, string> = {};
  for (const e of entries) {
    if (e.detail) {
      detailsByName[e.name] = e.detail;
    }
  }

  return { entries, names, detailsByName };
}

/**
 * Unifica coberturas extraídas da apólice com coberturas padrão do ramo e regras,
 * eliminando equivalentes semânticos e garantindo botões individuais limpos.
 */
export function mergeCoveragesWithoutDuplicates(
  primaryRaw: Array<string | undefined | null>,
  extraRaw: Array<string | undefined | null>,
  existingDetailsByName?: Record<string, string>
): ParsedCoverageEntry[] {
  const primary = normalizeAndSplitCoverages(primaryRaw, existingDetailsByName);
  const extras = normalizeAndSplitCoverages(extraRaw);

  const merged: ParsedCoverageEntry[] = [...primary.entries];
  const seenKeys = new Set(primary.entries.map((e) => getCanonicalCoverageKey(e.name)));

  for (const extraEntry of extras.entries) {
    const key = getCanonicalCoverageKey(extraEntry.name);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    merged.push(extraEntry);
  }

  return merged;
}

/**
 * Verifica se uma regra cadastrada com nome composto (ex: "Vendaval, Furacão, Ciclone, Tornado e Granizo")
 * cobre a cobertura individual selecionada pelo atendente (ex: "Vendaval" ou "Queda de Granizo").
 */
export function doesRuleCoverageMatchSelection(
  ruleCoverage: string | undefined | null,
  selectedCoverage: string | undefined | null
): boolean {
  const normRule = normalizeCoverageMatchText(ruleCoverage);
  const normSel = normalizeCoverageMatchText(selectedCoverage);
  if (!normRule || !normSel) return false;
  if (normRule === normSel) return true;

  const selKey = getCanonicalCoverageKey(selectedCoverage ?? '');
  const ruleKey = getCanonicalCoverageKey(ruleCoverage ?? '');
  if (selKey && ruleKey && selKey === ruleKey) return true;

  // Verifica se algum item desmembrado da regra equivale à cobertura selecionada
  const expandedRule = normalizeAndSplitCoverages([ruleCoverage]).entries;
  return expandedRule.some((entry) => {
    const entryNorm = normalizeCoverageMatchText(entry.name);
    const entryKey = getCanonicalCoverageKey(entry.name);
    return entryNorm === normSel || (Boolean(selKey) && entryKey === selKey);
  });
}
