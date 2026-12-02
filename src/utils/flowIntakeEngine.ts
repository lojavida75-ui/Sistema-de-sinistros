import { ALL_INSURER_NAMES } from '../data/insurers';
import {
  COVERAGES_BY_TYPE,
  type AutoInvolvement,
  type ClaimRecord,
  type ClientRecord,
  type FlowQuestionFieldKey,
  type FlowQuestionsConfig,
  type LinkedWhatsAppContact,
  type PolicyType,
  type PreliminaryClaimStatus,
} from '../types/claims';
import { normalizePhoneDigits } from './extensionSync';

export const DEFAULT_FLOW_QUESTIONS_CONFIG: FlowQuestionsConfig = {
  greeting:
    'Olá! Para agilizarmos o registro inicial do seu sinistro aqui na corretora, poderia nos confirmar somente estas informações que ainda faltam?',
  closing:
    'Assim que nos responder, já damos andamento imediato por aqui. Se tiver fotos ou documentos, pode enviar nesta mesma conversa.',
  questions: [
    {
      key: 'insurer',
      label: 'Seguradora',
      promptText: 'Qual é a seguradora da apólice?',
      enabled: true,
      requiredForPreliminary: true,
    },
    {
      key: 'insuredLink',
      label: 'Nome do segurado / titular',
      promptText: 'Qual o nome completo do segurado titular da apólice (caso este WhatsApp seja de familiar, oficina ou terceiro)?',
      enabled: true,
      requiredForPreliminary: false,
    },
    {
      key: 'occurrenceDate',
      label: 'Data da ocorrência',
      promptText: 'Em qual data ocorreu o sinistro?',
      enabled: true,
      requiredForPreliminary: true,
    },
    {
      key: 'occurrenceType',
      label: 'Tipo de ocorrência',
      promptText: 'Qual foi o tipo de ocorrência (ex.: colisão, terceiro, danos elétricos, granizo, vendaval, roubo, incêndio)?',
      enabled: true,
      requiredForPreliminary: true,
    },
    {
      key: 'summary',
      label: 'Resumo do ocorrido',
      promptText: 'Pode nos contar brevemente o que aconteceu?',
      enabled: true,
      requiredForPreliminary: true,
    },
    {
      key: 'autoThirdParty',
      label: 'Dados iniciais de terceiro (Auto)',
      promptText: 'Se houver terceiro envolvido, informe se possível o nome, telefone ou placa do outro veículo (pode enviar depois se não tiver agora).',
      enabled: true,
      requiredForPreliminary: false,
    },
  ],
  customExtraQuestions: [],
};

export function normalizeSearchText(value?: string | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function phonesMatch(a?: string | null, b?: string | null): boolean {
  const da = normalizePhoneDigits(a ?? '');
  const db = normalizePhoneDigits(b ?? '');
  if (da.length < 8 || db.length < 8) return false;
  if (da === db) return true;
  // Compare last 8 digits (handles BR 9th digit & optional DDD differences)
  const tailA = da.slice(-8);
  const tailB = db.slice(-8);
  if (tailA !== tailB) return false;
  // If both have DDD (>=10 digits), verify DDD also matches
  if (da.length >= 10 && db.length >= 10) {
    return da.slice(0, 2) === db.slice(0, 2);
  }
  return true;
}

export function getAllClaimPhones(claim: ClaimRecord): string[] {
  const list: string[] = [];
  if (claim.clientPhone) list.push(claim.clientPhone);
  if (claim.whatsappPhone) list.push(claim.whatsappPhone);
  if (claim.thirdPartyInfo?.phone) list.push(claim.thirdPartyInfo.phone);
  if (Array.isArray(claim.thirdParties)) {
    for (const tp of claim.thirdParties) {
      if (tp?.phone) list.push(tp.phone);
    }
  }
  if (Array.isArray(claim.linkedWhatsappContacts)) {
    for (const c of claim.linkedWhatsappContacts) {
      if (c?.phone) list.push(c.phone);
    }
  }
  return list;
}

export function mapRelationToRole(relation: string): LinkedWhatsAppContact['role'] {
  const norm = normalizeSearchText(relation);
  if (norm.includes('terceir')) return 'terceiro';
  if (norm.includes('oficina') || norm.includes('funilaria') || norm.includes('mecan')) return 'oficina';
  if (
    norm.includes('esposa') ||
    norm.includes('conjuge') ||
    norm.includes('marido') ||
    norm.includes('filh') ||
    norm.includes('familiar') ||
    norm.includes('pai') ||
    norm.includes('mae')
  ) {
    return 'familiar';
  }
  if (norm.includes('proprio') || norm.includes('segurado')) return 'segurado';
  return 'outro';
}

export interface ParsedWhatsAppIntake {
  insurer: string;
  occurrenceDate: string; // YYYY-MM-DD or ''
  occurrenceType: string;
  suggestedPolicyType: PolicyType;
  suggestedCoverage: string;
  vehiclePlate: string;
  autoInvolvement: AutoInvolvement;
  contactRelationHint: string;
  summary: string;
  detectedFields: {
    insurer: boolean;
    occurrenceDate: boolean;
    occurrenceType: boolean;
    vehiclePlate: boolean;
    thirdPartyMentioned: boolean;
    summary: boolean;
  };
}

const INSURER_SYNONYMS: Array<[RegExp, string]> = [
  [/\bporto\s*seguro\b|\bporto\b/i, 'Porto Seguro'],
  [/\bazul\s*seguros?\b|\bda\s+azul\b|\bseguro\s+azul\b/i, 'Azul Seguros'],
  [/\bita[uú]\s*seguros?\b|\bita[uú]\b/i, 'Itaú Seguros'],
  [/\btokio\s*marine\b|\btokio\b|\btoquio\b/i, 'Tokio Marine'],
  [/\bbradesco\s*seguros?\b|\bbradesco\b/i, 'Bradesco Seguros'],
  [/\ball\s*seg(?:\s+seguradora|\s+seguros)?\b|\ballseg\b/i, 'Allseg Seguradora'],
  [/\ballianz\b|\balianz\b/i, 'Allianz'],
  [/\bmapfre\b|\bmafre\b/i, 'Mapfre'],
  [/\bhdi\b/i, 'HDI Seguros'],
  [/\byelum\b|\bliberty\b/i, 'Yelum (Liberty)'],
  [/\bsul\s*am[eé]rica\b|\bsulamerica\b/i, 'SulAmérica'],
  [/\bzurich\b|\bzurique\b/i, 'Zurich'],
  [/\bsompo\b|\byasuda\b/i, 'Sompo Seguros'],
  [/\balfa\s*seguradora\b|\bseguro\s+alfa\b/i, 'Alfa Seguradora'],
  [/\bmitsui\b/i, 'Mitsui Sumitomo'],
  [/\bsuhai\b/i, 'Suhai'],
  [/\bsura\b/i, 'Sura'],
  [/\bchubb\b/i, 'Chubb'],
  [/\baxa\b/i, 'AXA'],
  [/\baliro\b/i, 'Aliro'],
  [/\bezze\b/i, 'Ezze Seguros'],
  [/\bessor\b/i, 'Essor'],
  [/\bdarwin\b/i, 'Darwin Seguros'],
  [/\bunimed\b/i, 'Seguros Unimed'],
  [/\bjustos\b/i, 'Justos'],
  [/\bpier\b/i, 'Pier'],
  [/\bsicoob\b/i, 'Sicoob Seguros'],
  [/\bsicredi\b/i, 'Sicredi'],
  [/\bcaisse|caixa\s*seguradora\b|\byouse\b/i, 'Caixa Seguradora'],
  [/\bbrasilseg\b|\bbb\s*seguros\b/i, 'Brasilseg (BB)'],
  [/\btoo\s*seguros\b/i, 'Too Seguros'],
  [/\bfairfax\b/i, 'Fairfax'],
  [/\bpottencial\b/i, 'Pottencial'],
];

function resolveInsurerFromText(text: string): string {
  const normText = normalizeSearchText(text);
  if (!normText) return '';

  for (const [regex, canonical] of INSURER_SYNONYMS) {
    if (regex.test(text)) {
      const exactCatalog = ALL_INSURER_NAMES.find(
        (name) => normalizeSearchText(name) === normalizeSearchText(canonical)
      );
      if (exactCatalog) return exactCatalog;
      const partialCatalog = ALL_INSURER_NAMES.find((name) =>
        normalizeSearchText(name).includes(normalizeSearchText(canonical).split(' ')[0])
      );
      return partialCatalog || canonical;
    }
  }

  for (const name of ALL_INSURER_NAMES) {
    const clean = normalizeSearchText(name);
    if (clean.length >= 4 && normText.includes(clean)) {
      return name;
    }
  }

  return '';
}

function toYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolveOccurrenceDateFromText(text: string, now: Date = new Date()): string {
  // 1. DD/MM/YYYY or DD-MM-YYYY
  const fullMatch = text.match(/\b([0-3]?\d)[/-]([01]?\d)[/-](20\d{2}|\d{2})\b/);
  if (fullMatch) {
    const day = Number(fullMatch[1]);
    const month = Number(fullMatch[2]);
    let year = Number(fullMatch[3]);
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // 2. DD/MM (without year — assume current year or previous year if > 30 days ahead)
  const shortMatch = text.match(/\b([0-3]?\d)\/([01]?\d)\b/);
  if (shortMatch) {
    const day = Number(shortMatch[1]);
    const month = Number(shortMatch[2]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      let year = now.getFullYear();
      const candidate = new Date(year, month - 1, day);
      if (candidate.getTime() - now.getTime() > 30 * 86400000) {
        year -= 1;
      }
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  const norm = normalizeSearchText(text);

  // 3. "dia 18", "no dia 05"
  const diaMatch = norm.match(/\b(?:no\s+)?dia\s+([0-3]?\d)\b/);
  if (diaMatch) {
    const day = Number(diaMatch[1]);
    if (day >= 1 && day <= 31) {
      const candidate = new Date(now.getFullYear(), now.getMonth(), day);
      if (candidate.getTime() > now.getTime() + 86400000) {
        candidate.setMonth(candidate.getMonth() - 1);
      }
      return toYMD(candidate);
    }
  }

  // 4. Relative Portuguese keywords
  if (/\banteontem\b|\bantes\s+de\s+ontem\b/.test(norm)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 2);
    return toYMD(d);
  }
  if (/\bontem\b/.test(norm)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return toYMD(d);
  }
  if (/\bhoje\b|\bagora\s+pouco\b|\bessa\s+madrugada\b|\bhoje\s+cedo\b|\bhoje\s+de\s+manha\b|\bacabou\s+de\b|\bacabei\s+de\b/.test(norm)) {
    return toYMD(now);
  }

  // 5. Recent weekday mentions ("domingo", "sabado", "sexta", ...)
  const weekdays: Array<[RegExp, number]> = [
    [/\bdomingo\b/, 0],
    [/\bsegunda(?:-feira)?\b/, 1],
    [/\bterca(?:-feira)?\b/, 2],
    [/\bquarta(?:-feira)?\b/, 3],
    [/\bquinta(?:-feira)?\b/, 4],
    [/\bsexta(?:-feira)?\b/, 5],
    [/\bsabado\b/, 6],
  ];
  for (const [rx, targetDay] of weekdays) {
    if (rx.test(norm)) {
      const d = new Date(now);
      let diff = d.getDay() - targetDay;
      if (diff <= 0) diff += 7;
      d.setDate(d.getDate() - diff);
      return toYMD(d);
    }
  }

  return '';
}

interface OccurrenceRule {
  pattern: RegExp;
  occurrenceType: string;
  policyType: PolicyType;
  coverage: string;
}

const OCCURRENCE_RULES: OccurrenceRule[] = [
  {
    pattern: /\b(dano(?:s)?\s+eletrico(?:s)?|queimou|queima(?:ram)?|curto[\s-]circuito|oscilacao|pico\s+de\s+energia|queda\s+de\s+energia|raio\s+queimou|geladeira|televisao|\btv\b|ar[\s-]condicionado|portao\s+eletronico|motor\s+do\s+portao|placa\s+queimada|inversor\s+solar|energia\s+queimou)\b/i,
    occurrenceType: 'Danos Elétricos',
    policyType: 'Residencial',
    coverage: 'Danos Elétricos',
  },
  {
    pattern: /\b(granizo|chuva\s+de\s+pedra|pedra\s+de\s+gelo|pedras\s+no\s+telhado)\b/i,
    occurrenceType: 'Granizo',
    policyType: 'Residencial',
    coverage: 'Vendaval, Furacão, Ciclone, Tornado e Granizo',
  },
  {
    pattern: /\b(vendaval|tempestade|ventania|destelhou|destelhamento|telhado\s+voou|arrancou\s+telha|arvore\s+caiu|vento\s+forte|ciclone|tornado)\b/i,
    occurrenceType: 'Vendaval / Tempestade',
    policyType: 'Residencial',
    coverage: 'Vendaval, Furacão, Ciclone, Tornado e Granizo',
  },
  {
    pattern: /\b(incendio|pegou\s+fogo|fogo\s+na|explosao|queimou\s+a\s+casa|chamas)\b/i,
    occurrenceType: 'Incêndio / Explosão',
    policyType: 'Residencial',
    coverage: 'Incêndio, Explosão e Queda de Raio',
  },
  {
    pattern: /\b(vazamento|cano\s+estourou|estourou\s+o\s+cano|rompimento\s+de\s+tubulacao|tubulacao\s+rompida|infiltracao\s+de\s+cano)\b/i,
    occurrenceType: 'Vazamento / Rompimento de Tubulação',
    policyType: 'Residencial',
    coverage: 'Rompimento de Tubulação',
  },
  {
    pattern: /\b(vidro|para[\s-]?brisa|parabrisa|retrovisor|farol|lanterna\s+quebrada|trincou\s+o\s+vidro|pedra\s+no\s+vidro)\b/i,
    occurrenceType: 'Vidros / Faróis / Retrovisores',
    policyType: 'Auto',
    coverage: 'Vidros / Faróis / Retrovisores',
  },
  {
    pattern: /\b(guincho|pane\s+seca|pane\s+eletrica|bateria\s+morreu|chaveiro\s+do\s+carro|assistencia\s+24)\b/i,
    occurrenceType: 'Assistência 24h / Guincho',
    policyType: 'Auto',
    coverage: 'Assistência 24h / Guincho',
  },
  {
    pattern: /\b(roubaram|roubo|furtaram|furto|assalto|levaram\s+o\s+carro|levaram\s+a\s+moto|arrombaram)\b/i,
    occurrenceType: 'Roubo / Furto',
    policyType: 'Auto',
    coverage: 'Roubo / Furto',
  },
  {
    pattern: /\b(colisao|colidiu|bati|bateu|batida|acidente\s+de\s+transito|atropel|capotou|amassou\s+o\s+carro|para[\s-]?choque|parachoque|engavetamento|cruzamento|sinal\s+vermelho|lateral\s+do\s+carro|traseira\s+do\s+carro)\b/i,
    occurrenceType: 'Colisão / Batida',
    policyType: 'Auto',
    coverage: 'Colisão / Compreensiva (Segurado)',
  },
  {
    pattern: /\b(alagamento|enchente|agua\s+invadiu|inundacao)\b/i,
    occurrenceType: 'Alagamento / Enchente',
    policyType: 'Residencial',
    coverage: 'Vendaval, Furacão, Ciclone, Tornado e Granizo',
  },
  {
    pattern: /\b(obito|falecimento|faleceu|funeral|invalidez|doenca\s+grave|internacao)\b/i,
    occurrenceType: 'Acidente Pessoal / Vida',
    policyType: 'Vida',
    coverage: 'Morte Natural / Acidental',
  },
];

const VEHICLE_CONTEXT_RX =
  /\b(carro|veiculo|moto|caminhonete|caminhao|placa|para[\s-]?choque|parabrisa|para[\s-]?brisa|oficina|funilaria|motorista|condutor|transito|cnh|crlv|estrada|rodovia|estacionamento)\b/i;

const ENTERPRISE_CONTEXT_RX =
  /\b(empresa|loja|escritorio|galpao|fabrica|comercio|cnpj|estoque|maquina\s+industrial|barrac[aã]o)\b/i;

const THIRD_PARTY_RX =
  /\b(terceiro|terceira|outro\s+carro|outro\s+veiculo|outro\s+motorista|bati\s+no\s+carro\s+de|bati\s+na\s+traseira\s+de|bateu\s+em\s+mim|me\s+bateu|sou\s+o\s+terceiro|sou\s+a\s+terceira|rcf|danos\s+materiais\s+a\s+terceiro)\b/i;

function extractVehiclePlate(text: string): string {
  // Mercosul: ABC1D23 or ABC-1D23
  const mercosul = text.toUpperCase().match(/\b([A-Z]{3})[- ]?(\d[A-Z]\d{2})\b/);
  if (mercosul) return `${mercosul[1]}-${mercosul[2]}`;
  // Old BR plate: ABC-1234 or ABC 1234 (require hyphen or space or preceded by "placa")
  const oldExplicit = text.toUpperCase().match(/\b(?:PLACA[:\s-]*)?([A-Z]{3})-(\d{4})\b/);
  if (oldExplicit) return `${oldExplicit[1]}-${oldExplicit[2]}`;
  const oldLabel = text.toUpperCase().match(/\bPLACA[:\s-]+([A-Z]{3})\s?(\d{4})\b/);
  if (oldLabel) return `${oldLabel[1]}-${oldLabel[2]}`;
  return '';
}

function detectContactRelationHint(text: string): string {
  const norm = normalizeSearchText(text);
  if (/\b(sou\s+o\s+terceiro|sou\s+a\s+terceira|bateu\s+no\s+meu\s+carro|segurado\s+de\s+voces\s+bateu)\b/.test(norm)) {
    return 'Terceiro (Auto)';
  }
  if (/\b(aqui\s+e\s+da\s+oficina|falo\s+da\s+oficina|da\s+funilaria|da\s+autocenter|orcamento\s+da\s+oficina)\b/.test(norm)) {
    return 'Oficina';
  }
  if (/\b(sou\s+esposa|sou\s+a\s+esposa|sou\s+marido|meu\s+marido|minha\s+esposa)\b/.test(norm)) {
    return 'Cônjuge / Esposa(o)';
  }
  if (/\b(sou\s+filho|sou\s+filha|meu\s+pai|minha\s+mae)\b/.test(norm)) {
    return 'Filho(a) / Familiar';
  }
  return '';
}

function isPureGreetingLine(line: string): boolean {
  const norm = normalizeSearchText(line).replace(/[!.,?]+/g, '').trim();
  if (!norm || norm.length < 2) return true;
  return /^(oi+|ola+|bom dia|boa tarde|boa noite|tudo bem|td bem|td certo|tudo certo|blz|beleza|obrigado|obrigada|valeu|ok|certo|joia|show|por favor|pfv|ola bom dia|ola boa tarde|oi bom dia|oi boa tarde|oi tudo bem)$/.test(
    norm
  );
}

function buildCleanSummary(messages: string[], fallbackText?: string): string {
  const lines = messages
    .flatMap((m) => String(m || '').split(/\r?\n/))
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !isPureGreetingLine(l));

  if (lines.length === 0 && fallbackText) {
    const cleanFallback = fallbackText.trim();
    return isPureGreetingLine(cleanFallback) ? '' : cleanFallback.slice(0, 600);
  }

  // Deduplicate adjacent identical lines and join concisely
  const unique: string[] = [];
  for (const line of lines) {
    if (unique[unique.length - 1] !== line) unique.push(line);
  }
  const joined = unique.join(' | ').trim();
  return joined.length > 650 ? `${joined.slice(0, 647)}...` : joined;
}

export function parseWhatsAppConversation(
  messages: string[],
  fallbackText?: string
): ParsedWhatsAppIntake {
  const rawJoined = [...messages, fallbackText ?? '']
    .filter((s) => typeof s === 'string' && s.trim().length > 0)
    .join('\n');

  const insurer = resolveInsurerFromText(rawJoined);
  const occurrenceDate = resolveOccurrenceDateFromText(rawJoined);
  const vehiclePlate = extractVehiclePlate(rawJoined);
  const thirdPartyMentioned = THIRD_PARTY_RX.test(rawJoined);
  const hasVehicleContext = Boolean(vehiclePlate) || VEHICLE_CONTEXT_RX.test(rawJoined);
  const hasEnterpriseContext = ENTERPRISE_CONTEXT_RX.test(rawJoined);
  const contactRelationHint = detectContactRelationHint(rawJoined);

  let occurrenceType = '';
  let suggestedPolicyType: PolicyType = hasVehicleContext
    ? 'Auto'
    : hasEnterpriseContext
      ? 'Empresarial'
      : 'Auto';
  let suggestedCoverage = '';

  const normJoined = normalizeSearchText(rawJoined);
  for (const rule of OCCURRENCE_RULES) {
    if (rule.pattern.test(normJoined)) {
      occurrenceType = rule.occurrenceType;
      suggestedPolicyType = rule.policyType;
      suggestedCoverage = rule.coverage;
      break;
    }
  }

  // Context refinements (e.g., granizo/roubo/incêndio on vehicle -> Auto; danos elétricos in empresa -> Empresarial)
  if (occurrenceType === 'Granizo' && hasVehicleContext) {
    suggestedPolicyType = 'Auto';
    suggestedCoverage = COVERAGES_BY_TYPE.Auto[0];
  } else if (occurrenceType === 'Roubo / Furto' && !hasVehicleContext && !thirdPartyMentioned) {
    if (/\b(casa|residencia|apartamento|portao|muro|tv|notebook|bicicleta)\b/i.test(normJoined)) {
      suggestedPolicyType = 'Residencial';
      suggestedCoverage = 'Subtração de Bens';
    }
  } else if (
    (occurrenceType === 'Danos Elétricos' || occurrenceType === 'Incêndio / Explosão') &&
    hasEnterpriseContext
  ) {
    suggestedPolicyType = 'Empresarial';
    suggestedCoverage =
      occurrenceType === 'Danos Elétricos' ? 'Danos Elétricos' : 'Incêndio / Conteúdo';
  }

  // If third party is explicitly mentioned and no other non-Auto occurrence matched
  if (thirdPartyMentioned && (!occurrenceType || suggestedPolicyType === 'Auto')) {
    suggestedPolicyType = 'Auto';
    if (!occurrenceType) {
      occurrenceType = 'Terceiro (Auto / RCF-V)';
      suggestedCoverage = 'Terceiros (RCF-V)';
    }
  }

  if (!suggestedCoverage) {
    suggestedCoverage = COVERAGES_BY_TYPE[suggestedPolicyType]?.[0] ?? 'Outro';
  }

  let autoInvolvement: AutoInvolvement = 'segurado';
  if (suggestedPolicyType === 'Auto' && thirdPartyMentioned) {
    if (
      contactRelationHint === 'Terceiro (Auto)' ||
      /\bsomente\s+terceiro\b|\bso\s+o\s+terceiro\b/i.test(normJoined)
    ) {
      autoInvolvement = 'terceiro';
    } else if (/\bmeu\s+carro\b|\bambos\b|\bos\s+dois\b|\btambem\s+amassou\b/i.test(normJoined)) {
      autoInvolvement = 'segurado_e_terceiro';
    } else {
      autoInvolvement = 'terceiro';
    }
  }

  const summary = buildCleanSummary(messages, fallbackText);

  return {
    insurer,
    occurrenceDate,
    occurrenceType,
    suggestedPolicyType,
    suggestedCoverage,
    vehiclePlate,
    autoInvolvement,
    contactRelationHint,
    summary,
    detectedFields: {
      insurer: Boolean(insurer),
      occurrenceDate: Boolean(occurrenceDate),
      occurrenceType: Boolean(occurrenceType),
      vehiclePlate: Boolean(vehiclePlate),
      thirdPartyMentioned,
      summary: summary.length >= 10,
    },
  };
}

export interface DuplicateMatchCandidate {
  claim: ClaimRecord;
  score: number;
  reasons: string[];
}

export interface DuplicateCheckInput {
  clientId?: string;
  insuredName?: string;
  whatsappPhone?: string;
  whatsappAlias?: string;
  insurer?: string;
  occurrenceDate?: string;
  occurrenceType?: string;
  summary?: string;
  vehiclePlate?: string;
}

function tokenizeForSimilarity(text: string): Set<string> {
  const stop = new Set([
    'de',
    'da',
    'do',
    'dos',
    'das',
    'em',
    'no',
    'na',
    'nos',
    'nas',
    'um',
    'uma',
    'que',
    'com',
    'para',
    'por',
    'foi',
    'meu',
    'minha',
    'seu',
    'sua',
    'esta',
    'este',
    'isso',
    'aqui',
    'ola',
    'bom',
    'dia',
    'tarde',
    'noite',
    'sinistro',
    'seguro',
  ]);
  const tokens = normalizeSearchText(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stop.has(w));
  return new Set(tokens);
}

function daysBetweenYMD(a?: string, b?: string): number | null {
  if (!a || !b) return null;
  const da = Date.parse(`${a.slice(0, 10)}T12:00:00Z`);
  const db = Date.parse(`${b.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(da) || Number.isNaN(db)) return null;
  return Math.abs(Math.round((da - db) / 86400000));
}

export function findDuplicateClaimCandidates(
  input: DuplicateCheckInput,
  existingClaims: ClaimRecord[]
): DuplicateMatchCandidate[] {
  const normInsured = normalizeSearchText(input.insuredName);
  const normAlias = normalizeSearchText(input.whatsappAlias);
  const normInsurer = normalizeSearchText(input.insurer);
  const normOccType = normalizeSearchText(input.occurrenceType);
  const normPlate = (input.vehiclePlate ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const summaryTokens = tokenizeForSimilarity(input.summary ?? '');

  const results: DuplicateMatchCandidate[] = [];

  for (const claim of existingClaims) {
    let score = 0;
    const reasons: string[] = [];

    // 1. Insured / Client match
    const sameClientId = Boolean(
      input.clientId && claim.clientId && input.clientId === claim.clientId && !input.clientId.startsWith('cli-prelim-')
    );
    const normClaimClient = normalizeSearchText(claim.clientName);
    const sameName =
      Boolean(normInsured && normInsured.length >= 4 && normClaimClient) &&
      (normClaimClient === normInsured ||
        normClaimClient.includes(normInsured) ||
        normInsured.includes(normClaimClient));

    if (sameClientId || sameName) {
      score += 35;
      reasons.push('Mesmo segurado');
    }

    // 2. WhatsApp / Phone match (across clientPhone, whatsappPhone, thirdParty, linkedWhatsappContacts)
    const claimPhones = getAllClaimPhones(claim);
    const phoneMatched = Boolean(
      input.whatsappPhone && claimPhones.some((p) => phonesMatch(p, input.whatsappPhone))
    );
    const aliasMatched = Boolean(
      !phoneMatched &&
        normAlias &&
        normAlias.length >= 4 &&
        ((claim.whatsappAlias && normalizeSearchText(claim.whatsappAlias) === normAlias) ||
          normalizeSearchText(claim.clientName) === normAlias)
    );
    if (phoneMatched) {
      score += 40;
      reasons.push('Mesmo número de WhatsApp');
    } else if (aliasMatched) {
      score += 35;
      reasons.push('Mesmo contato no WhatsApp');
    }

    // 3. Vehicle Plate match (very strong signal for Auto)
    const claimPlate = (claim.vehiclePlate ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const thirdPlates = new Set<string>();
    if (claim.thirdPartyInfo?.vehiclePlate) {
      thirdPlates.add(claim.thirdPartyInfo.vehiclePlate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase());
    }
    if (Array.isArray(claim.thirdParties)) {
      for (const tp of claim.thirdParties) {
        if (tp?.vehiclePlate) {
          thirdPlates.add(tp.vehiclePlate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase());
        }
      }
    }
    if (normPlate.length >= 7 && (normPlate === claimPlate || thirdPlates.has(normPlate))) {
      score += 45;
      reasons.push(`Mesma placa (${normPlate})`);
    }

    // 4. Insurer match
    const normClaimInsurer = normalizeSearchText(claim.insurer);
    const sameInsurer =
      Boolean(normInsurer && normClaimInsurer && normInsurer !== 'a definir') &&
      (normClaimInsurer === normInsurer ||
        normClaimInsurer.includes(normInsurer) ||
        normInsurer.includes(normClaimInsurer));
    if (sameInsurer) {
      score += 15;
      reasons.push(`Mesma seguradora (${claim.insurer})`);
    }

    // 5. Occurrence date match (exact or within 3 days)
    const diffDays = daysBetweenYMD(input.occurrenceDate, claim.occurrenceDate);
    if (diffDays === 0) {
      score += 25;
      reasons.push('Mesma data de ocorrência');
    } else if (diffDays !== null && diffDays <= 3) {
      score += 15;
      reasons.push(`Data próxima (±${diffDays}d)`);
    }

    // 6. Occurrence type / coverage match
    const claimTypeText = normalizeSearchText(
      [claim.occurrenceType, claim.coverage, claim.occurrenceCause].filter(Boolean).join(' ')
    );
    if (
      normOccType &&
      normOccType !== 'outro' &&
      claimTypeText &&
      (claimTypeText.includes(normOccType) ||
        normOccType
          .split(/[\/\s]+/)
          .some((part) => part.length >= 5 && claimTypeText.includes(part)))
    ) {
      score += 15;
      reasons.push('Mesmo tipo de ocorrência');
    }

    // 7. Summary / description token similarity
    if (summaryTokens.size >= 2 && claim.occurrenceDescription) {
      const claimTokens = tokenizeForSimilarity(claim.occurrenceDescription);
      let shared = 0;
      for (const t of summaryTokens) {
        if (claimTokens.has(t)) shared += 1;
      }
      if (shared >= 2) {
        score += Math.min(25, shared * 8);
        reasons.push('Resumo semelhante');
      }
    }

    // Strong candidate gate:
    // - Score >= 50, OR
    // - Phone/client/exact-alias matched on an ACTIVE (not closed) claim with score >= 35
    const isClosed = claim.stage === 'Pagamento efetivado ou encerrado';
    const qualifies =
      score >= 50 || (!isClosed && (phoneMatched || sameClientId || aliasMatched) && score >= 35);

    if (qualifies) {
      // Slight boost for active claims so they surface first
      const finalScore = isClosed ? score : score + 8;
      results.push({ claim, score: finalScore, reasons });
    }
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 4);
}

export function matchClientByWhatsApp(
  phone: string,
  alias: string,
  clients: ClientRecord[],
  claims: ClaimRecord[]
): { client: ClientRecord | null; matchedVia: 'phone' | 'claim_history' | 'name' | null } {
  if (phone) {
    const byPhone = clients.find((c) => phonesMatch(c.phone, phone));
    if (byPhone) return { client: byPhone, matchedVia: 'phone' };

    // Also check if this WhatsApp phone was previously linked to a client's claim
    const priorClaim = claims.find(
      (cl) =>
        cl.clientId &&
        getAllClaimPhones(cl).some((p) => phonesMatch(p, phone))
    );
    if (priorClaim) {
      const linkedClient = clients.find((c) => c.id === priorClaim.clientId);
      if (linkedClient) return { client: linkedClient, matchedVia: 'claim_history' };
    }
  }

  const normAlias = normalizeSearchText(alias);
  if (normAlias.length >= 5) {
    const byExactName = clients.find((c) => normalizeSearchText(c.name) === normAlias);
    if (byExactName) return { client: byExactName, matchedVia: 'name' };
  }

  return { client: null, matchedVia: null };
}

export interface FlowDraftEvaluationInput {
  insurer: string;
  insuredName: string;
  insuredLinkStatus: 'confirmado' | 'pendente';
  contactRelation: string;
  occurrenceDate: string;
  occurrenceType: string;
  summary: string;
  policyType: PolicyType;
  autoInvolvement: AutoInvolvement;
  thirdPartyName?: string;
  thirdPartyPhone?: string;
  thirdPartyPlate?: string;
}

export interface FlowFieldStatusItem {
  key: FlowQuestionFieldKey;
  label: string;
  promptText: string;
  present: boolean;
  enabled: boolean;
  requiredForPreliminary: boolean;
}

export function evaluateFlowMissingQuestions(
  draft: FlowDraftEvaluationInput,
  config: FlowQuestionsConfig
): {
  items: FlowFieldStatusItem[];
  missingItems: FlowFieldStatusItem[];
  whatsappMessage: string;
  allCoreComplete: boolean;
} {
  const hasInsurer = Boolean(draft.insurer.trim() && normalizeSearchText(draft.insurer) !== 'a definir');
  const isOtherPerson =
    draft.contactRelation &&
    normalizeSearchText(draft.contactRelation) !== 'proprio segurado';
  const hasInsuredLink =
    draft.insuredLinkStatus === 'confirmado' ||
    (Boolean(draft.insuredName.trim()) && !isOtherPerson);
  const hasDate = Boolean(draft.occurrenceDate.trim());
  const hasType = Boolean(draft.occurrenceType.trim());
  const hasSummary = draft.summary.trim().length >= 8;
  const needsThirdPartyQuestion =
    draft.policyType === 'Auto' &&
    (draft.autoInvolvement === 'terceiro' || draft.autoInvolvement === 'segurado_e_terceiro');
  const hasThirdPartyAny = Boolean(
    (draft.thirdPartyName ?? '').trim() ||
      (draft.thirdPartyPhone ?? '').trim() ||
      (draft.thirdPartyPlate ?? '').trim()
  );

  const presenceMap: Record<FlowQuestionFieldKey, boolean> = {
    insurer: hasInsurer,
    insuredLink: hasInsuredLink,
    occurrenceDate: hasDate,
    occurrenceType: hasType,
    summary: hasSummary,
    autoThirdParty: !needsThirdPartyQuestion || hasThirdPartyAny,
  };

  const items: FlowFieldStatusItem[] = config.questions.map((q) => ({
    key: q.key,
    label: q.label,
    promptText: q.promptText,
    present: presenceMap[q.key],
    enabled: q.enabled,
    requiredForPreliminary: q.requiredForPreliminary,
  }));

  const missingItems = items.filter((item) => item.enabled && !item.present);
  const allCoreComplete = items
    .filter((i) => i.requiredForPreliminary)
    .every((i) => i.present);

  const lines: string[] = [];
  if (config.greeting.trim()) {
    lines.push(config.greeting.trim());
    lines.push('');
  }

  let idx = 1;
  for (const item of missingItems) {
    lines.push(`${idx}. ${item.promptText.trim()}`);
    idx += 1;
  }

  for (const extra of config.customExtraQuestions) {
    const clean = extra.trim();
    if (clean) {
      lines.push(`${idx}. ${clean}`);
      idx += 1;
    }
  }

  if (missingItems.length === 0 && config.customExtraQuestions.filter((q) => q.trim()).length === 0) {
    lines.length = 0;
    lines.push(
      'Olá! Já recebemos as informações iniciais do seu sinistro e registramos o comunicado aqui na corretora. Assim que precisarmos de algum documento complementar, avisamos por aqui.'
    );
  } else if (config.closing.trim()) {
    lines.push('');
    lines.push(config.closing.trim());
  }

  return {
    items,
    missingItems,
    whatsappMessage: lines.join('\n'),
    allCoreComplete,
  };
}

export function suggestPreliminaryStatus(
  draft: FlowDraftEvaluationInput
): PreliminaryClaimStatus {
  const hasInsurer = Boolean(draft.insurer.trim() && normalizeSearchText(draft.insurer) !== 'a definir');
  const hasDate = Boolean(draft.occurrenceDate.trim());
  const hasType = Boolean(draft.occurrenceType.trim());
  const hasSummary = draft.summary.trim().length >= 8;

  if (!hasInsurer || !hasDate || !hasType || !hasSummary || draft.insuredLinkStatus === 'pendente') {
    return 'Dados pendentes';
  }
  return 'Abertura inicial';
}

export function buildWhatsAppWebSendUrl(phone: string, message: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  const withCountry = digits.length >= 10 && !digits.startsWith('55') ? `55${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return withCountry
    ? `https://web.whatsapp.com/send?phone=${withCountry}&text=${encoded}`
    : `https://web.whatsapp.com/send?text=${encoded}`;
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob(['\ufeff', content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
