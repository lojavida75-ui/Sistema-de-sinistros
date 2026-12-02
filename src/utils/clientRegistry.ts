import type {
  AddressInfo,
  BankAccountInfo,
  BoletoStatus,
  ClientRecord,
  ParsedDocumentResult,
  Policy,
  PolicyType,
  StoredPolicyDocumentRef,
} from '../types/claims';
import { isBrokerCorrespondenceAddress } from './storage';
import { normalizeAndSplitCoverages } from './coverageNormalization';

const PLACEHOLDER_CLIENT_NAMES = new Set([
  'segurado',
  'segurado a confirmar',
  'a confirmar',
  'a definir',
  'a complementar',
  'nao informado',
  'nao informada',
  'cliente',
  'desconhecido',
]);

export function isBrokerEmail(email?: string | null): boolean {
  const clean = (email ?? '').trim().toLowerCase();
  if (!clean) return false;
  return (
    clean.includes('dilamarseguros.com.br') ||
    clean.includes('santiniseguros.com.br')
  );
}

export function normalizeClientNameKey(value?: string | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeDocDigits(doc?: string | null): string {
  return (doc ?? '').replace(/\D/g, '');
}

export function isPlaceholderDocumentId(doc?: string | null): boolean {
  const digits = normalizeDocDigits(doc);
  if (!digits || digits.length < 8) return true;
  if (/^0+$/.test(digits) || /^(\d)\1+$/.test(digits)) return true;
  return false;
}

export function normalizeBrazilPhoneDigits(phone?: string | null): string {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('55') && digits.length >= 12) {
    digits = digits.slice(2);
  }
  return digits;
}

export function isPlaceholderPhone(phone?: string | null): boolean {
  const normText = normalizeClientNameKey(phone);
  if (
    !normText ||
    normText === 'nao informado' ||
    normText === 'a informar' ||
    normText === 'sem telefone'
  ) {
    return true;
  }
  const digits = normalizeBrazilPhoneDigits(phone);
  if (!digits || digits.length < 8) return true;
  if (/^0+$/.test(digits) || /^(\d)\1+$/.test(digits)) return true;
  if (digits === '46990000000' || digits === '00000000000') return true;
  return false;
}

export function phonesRoughlyMatch(a?: string | null, b?: string | null): boolean {
  const da = normalizeBrazilPhoneDigits(a);
  const db = normalizeBrazilPhoneDigits(b);
  if (!da || !db) return false;
  if (da === db) return true;
  const tailA = da.slice(-8);
  const tailB = db.slice(-8);
  return tailA.length === 8 && tailA === tailB;
}

export function isValidRegisterableClientName(name?: string | null): boolean {
  const trimmed = (name ?? '').trim();
  if (trimmed.length < 3) return false;
  const key = normalizeClientNameKey(trimmed);
  if (!key || PLACEHOLDER_CLIENT_NAMES.has(key)) return false;
  if (key.includes('(vinculo pendente)')) return false;
  const letters = trimmed.match(/[a-zA-ZÀ-ÿ]/g) ?? [];
  return letters.length >= 2;
}

export function findExactClientByName(
  name: string,
  clients: ClientRecord[]
): ClientRecord | undefined {
  const key = normalizeClientNameKey(name);
  if (!key || !isValidRegisterableClientName(name)) return undefined;
  return clients.find((c) => normalizeClientNameKey(c.name) === key);
}

export function findClientByCpfCnpj(
  doc: string | undefined | null,
  clients: ClientRecord[]
): ClientRecord | undefined {
  if (isPlaceholderDocumentId(doc)) return undefined;
  const target = normalizeDocDigits(doc);
  if (!target) return undefined;
  return clients.find((c) => {
    if (isPlaceholderDocumentId(c.documentId)) return false;
    return normalizeDocDigits(c.documentId) === target;
  });
}

export function findClientMatchesByQuery(
  query: string,
  clients: ClientRecord[],
  limit = 8
): ClientRecord[] {
  const qNorm = normalizeClientNameKey(query);
  const qDigits = (query ?? '').replace(/\D/g, '');
  if (!qNorm && !qDigits) return clients.slice(0, limit);

  const exactName: ClientRecord[] = [];
  const prefixName: ClientRecord[] = [];
  const containsName: ClientRecord[] = [];
  const docOrPhoneMatch: ClientRecord[] = [];
  const policyOrPlateMatch: ClientRecord[] = [];
  const seen = new Set<string>();

  const pushUnique = (bucket: ClientRecord[], client: ClientRecord) => {
    if (seen.has(client.id)) return;
    seen.add(client.id);
    bucket.push(client);
  };

  for (const client of clients) {
    const cName = normalizeClientNameKey(client.name);
    if (qNorm && cName === qNorm) {
      pushUnique(exactName, client);
      continue;
    }
    if (qNorm && cName.startsWith(qNorm)) {
      pushUnique(prefixName, client);
      continue;
    }
    if (qNorm && cName.includes(qNorm)) {
      pushUnique(containsName, client);
      continue;
    }
    if (qDigits.length >= 3) {
      const cDoc = normalizeDocDigits(client.documentId);
      const cPhone = normalizeBrazilPhoneDigits(client.phone);
      if (
        (cDoc && cDoc.includes(qDigits)) ||
        (cPhone && cPhone.includes(qDigits))
      ) {
        pushUnique(docOrPhoneMatch, client);
        continue;
      }
    }
    const hasPolicyMatch = (client.policies ?? []).some((p) => {
      const pIns = normalizeClientNameKey(p.insurer);
      const pNum = normalizeClientNameKey(p.policyNumber);
      const pPlate = normalizeClientNameKey(p.plate);
      return (
        (qNorm && (pIns.includes(qNorm) || pNum.includes(qNorm) || pPlate.includes(qNorm))) ||
        (qDigits.length >= 3 && (p.policyNumber ?? '').replace(/\D/g, '').includes(qDigits))
      );
    });
    if (hasPolicyMatch) {
      pushUnique(policyOrPlateMatch, client);
    }
  }

  return [
    ...exactName,
    ...prefixName,
    ...containsName,
    ...docOrPhoneMatch,
    ...policyOrPlateMatch,
  ].slice(0, limit);
}

export function pickBestClientPolicy(
  client: ClientRecord,
  criteria?: {
    policyId?: string | null;
    policyNumber?: string | null;
    insurer?: string | null;
    policyType?: string | null;
  }
): Policy | undefined {
  const policies = client.policies ?? [];
  if (policies.length === 0) return undefined;

  if (criteria?.policyId) {
    const byId = policies.find((p) => p.id === criteria.policyId);
    if (byId) return byId;
  }

  const normNum = normalizeClientNameKey(criteria?.policyNumber);
  const hasRealNum =
    Boolean(normNum) &&
    normNum !== 'a confirmar' &&
    normNum !== 'a complementar' &&
    normNum !== 'a informar';
  const normIns = normalizeClientNameKey(criteria?.insurer);
  const normType = normalizeClientNameKey(criteria?.policyType);

  if (hasRealNum) {
    const byNum = policies.find(
      (p) =>
        normalizeClientNameKey(p.policyNumber) === normNum &&
        (!normIns || normalizeClientNameKey(p.insurer) === normIns)
    );
    if (byNum) return byNum;
  }

  if (normIns && normType) {
    const byInsAndType = policies.find(
      (p) =>
        normalizeClientNameKey(p.insurer) === normIns &&
        normalizeClientNameKey(p.type) === normType
    );
    if (byInsAndType) return byInsAndType;
  }

  if (normIns) {
    const byIns = policies.find((p) => normalizeClientNameKey(p.insurer) === normIns);
    if (byIns) return byIns;
  }

  if (normType) {
    const byType = policies.find((p) => normalizeClientNameKey(p.type) === normType);
    if (byType) return byType;
  }

  return policies[0];
}

export interface UpsertClientPolicyInput {
  id?: string;
  insurer?: string;
  policyNumber?: string;
  type?: PolicyType;
  vigenciaStart?: string;
  vigenciaEnd?: string;
  plate?: string;
  vehicleModel?: string;
  declarationProfileId?: string;
  riskAddress?: AddressInfo;
  contractedCoverages?: string[];
  contractedCoverageDetails?: Record<string, string>;
  policyDocument?: StoredPolicyDocumentRef | null;
}

export interface BuildClientInput {
  id?: string;
  name: string;
  documentId?: string;
  phone?: string;
  email?: string;
  boletoStatus?: BoletoStatus;
  address?: AddressInfo;
  bankAccount?: BankAccountInfo;
  policy?: UpsertClientPolicyInput;
}

function sanitizeAddress(addr?: AddressInfo | null): AddressInfo | undefined {
  if (!addr || !addr.logradouro?.trim()) return undefined;
  if (isBrokerCorrespondenceAddress(addr)) return undefined;
  return {
    logradouro: addr.logradouro.trim(),
    numero: (addr.numero ?? '').trim(),
    complemento: addr.complemento?.trim() || undefined,
    bairro: (addr.bairro ?? '').trim(),
    cidade: (addr.cidade ?? '').trim(),
    estado: (addr.estado ?? '').trim().toUpperCase(),
    cep: (addr.cep ?? '').trim(),
  };
}

function sanitizeBankAccount(
  bank?: BankAccountInfo | null,
  fallbackCpf?: string
): BankAccountInfo | undefined {
  if (!bank) return undefined;
  const hasAny = Boolean(
    bank.accountType ||
      bank.bankName?.trim() ||
      bank.bankCode?.trim() ||
      bank.agency?.trim() ||
      bank.accountNumber?.trim()
  );
  if (!hasAny) return undefined;
  return {
    ...bank,
    holderCpf: bank.holderCpf?.trim() || fallbackCpf || '',
  };
}

function normalizePolicyInput(pol?: UpsertClientPolicyInput): Policy | null {
  if (!pol) return null;
  const insurer = (pol.insurer ?? '').trim();
  const hasPolicyNum = Boolean(
    pol.policyNumber?.trim() &&
      !['a informar', 'a complementar', 'a confirmar'].includes(
        normalizeClientNameKey(pol.policyNumber)
      )
  );
  if (!insurer || normalizeClientNameKey(insurer) === 'a definir') {
    return null;
  }
  const hasSubstantiveData = Boolean(
    hasPolicyNum ||
      pol.vigenciaStart ||
      pol.vigenciaEnd ||
      pol.plate?.trim() ||
      pol.vehicleModel?.trim() ||
      pol.policyDocument?.fileId ||
      (pol.contractedCoverages && pol.contractedCoverages.length > 0)
  );
  if (!hasSubstantiveData && !pol.type) return null;

  const normCov =
    pol.contractedCoverages && pol.contractedCoverages.length > 0
      ? normalizeAndSplitCoverages(pol.contractedCoverages, pol.contractedCoverageDetails)
      : null;

  return {
    id: pol.id?.trim() || `pol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    insurer,
    policyNumber: pol.policyNumber?.trim() || 'A informar',
    type: pol.type || 'Auto',
    vigenciaStart: pol.vigenciaStart?.trim() || '',
    vigenciaEnd: pol.vigenciaEnd?.trim() || '',
    plate: pol.plate?.trim().toUpperCase() || undefined,
    vehicleModel: pol.vehicleModel?.trim() || undefined,
    declarationProfileId: pol.declarationProfileId || undefined,
    riskAddress: sanitizeAddress(pol.riskAddress),
    contractedCoverages: normCov?.names.length ? normCov.names : undefined,
    contractedCoverageDetails:
      normCov && Object.keys(normCov.detailsByName).length > 0
        ? normCov.detailsByName
        : undefined,
    policyDocument: pol.policyDocument ?? undefined,
  };
}

export function buildClientRecordFromInput(input: BuildClientInput): ClientRecord {
  const cleanName = input.name.trim();
  const cleanDoc = !isPlaceholderDocumentId(input.documentId)
    ? (input.documentId ?? '').trim()
    : '';
  const cleanPhone = !isPlaceholderPhone(input.phone) ? (input.phone ?? '').trim() : '';
  const cleanEmail =
    input.email?.trim() && !isBrokerEmail(input.email) ? input.email.trim() : '';
  const cleanAddr = sanitizeAddress(input.address);
  const cleanBank = sanitizeBankAccount(input.bankAccount, cleanDoc);
  const normalizedPolicy = normalizePolicyInput(input.policy);

  return {
    id: input.id?.trim() || `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    documentId: cleanDoc,
    boletoStatus: input.boletoStatus ?? 'Não localizado',
    address: cleanAddr,
    bankAccount: cleanBank,
    policies: normalizedPolicy ? [normalizedPolicy] : [],
  };
}

function mergePolicy(existing: Policy, incoming: Policy): Policy {
  const incomingNumKey = normalizeClientNameKey(incoming.policyNumber);
  const incomingHasRealNum =
    Boolean(incomingNumKey) &&
    incomingNumKey !== 'a informar' &&
    incomingNumKey !== 'a complementar' &&
    incomingNumKey !== 'a confirmar';
  const existingNumKey = normalizeClientNameKey(existing.policyNumber);
  const existingHasRealNum =
    Boolean(existingNumKey) &&
    existingNumKey !== 'a informar' &&
    existingNumKey !== 'a complementar' &&
    existingNumKey !== 'a confirmar';

  return {
    ...existing,
    insurer: incoming.insurer || existing.insurer,
    policyNumber: incomingHasRealNum
      ? incoming.policyNumber
      : existingHasRealNum
      ? existing.policyNumber
      : incoming.policyNumber || existing.policyNumber,
    type: incoming.type || existing.type,
    vigenciaStart: incoming.vigenciaStart || existing.vigenciaStart,
    vigenciaEnd: incoming.vigenciaEnd || existing.vigenciaEnd,
    plate: incoming.plate || existing.plate,
    vehicleModel: incoming.vehicleModel || existing.vehicleModel,
    declarationProfileId: incoming.declarationProfileId || existing.declarationProfileId,
    riskAddress: sanitizeAddress(incoming.riskAddress) ?? existing.riskAddress,
    contractedCoverages:
      incoming.contractedCoverages && incoming.contractedCoverages.length > 0
        ? incoming.contractedCoverages
        : existing.contractedCoverages,
    contractedCoverageDetails:
      incoming.contractedCoverageDetails &&
      Object.keys(incoming.contractedCoverageDetails).length > 0
        ? incoming.contractedCoverageDetails
        : existing.contractedCoverageDetails,
    policyDocument: incoming.policyDocument ?? existing.policyDocument,
  };
}

export interface MergeClientOptions {
  replaceDocumentOnConflict?: boolean;
  replaceContactOnConflict?: boolean;
  replaceName?: boolean;
  updateBoletoStatus?: boolean;
}

export function mergeClientWithIncoming(
  existing: ClientRecord,
  incoming: ClientRecord,
  options?: MergeClientOptions
): ClientRecord {
  const incomingValidName = isValidRegisterableClientName(incoming.name)
    ? incoming.name.trim()
    : '';
  const nextName =
    options?.replaceName && incomingValidName
      ? incomingValidName
      : isValidRegisterableClientName(existing.name)
      ? existing.name.trim()
      : incomingValidName || existing.name;

  const incomingHasRealDoc = !isPlaceholderDocumentId(incoming.documentId);
  const existingHasRealDoc = !isPlaceholderDocumentId(existing.documentId);
  const nextDoc =
    incomingHasRealDoc && (!existingHasRealDoc || options?.replaceDocumentOnConflict)
      ? incoming.documentId.trim()
      : existingHasRealDoc
      ? existing.documentId
      : '';

  const incomingHasRealPhone = !isPlaceholderPhone(incoming.phone);
  const existingHasRealPhone = !isPlaceholderPhone(existing.phone);
  const nextPhone =
    incomingHasRealPhone && (!existingHasRealPhone || options?.replaceContactOnConflict)
      ? incoming.phone.trim()
      : existingHasRealPhone
      ? existing.phone
      : '';

  const incomingCleanEmail =
    incoming.email?.trim() && !isBrokerEmail(incoming.email) ? incoming.email.trim() : '';
  const existingCleanEmail =
    existing.email?.trim() && !isBrokerEmail(existing.email) ? existing.email.trim() : '';
  const nextEmail =
    incomingCleanEmail && (!existingCleanEmail || options?.replaceContactOnConflict)
      ? incomingCleanEmail
      : existingCleanEmail;

  const nextAddress =
    sanitizeAddress(existing.address) ?? sanitizeAddress(incoming.address);

  const nextBank =
    sanitizeBankAccount(incoming.bankAccount, nextDoc) ??
    sanitizeBankAccount(existing.bankAccount, nextDoc);

  let nextBoleto = existing.boletoStatus;
  if (options?.updateBoletoStatus && incoming.boletoStatus) {
    nextBoleto = incoming.boletoStatus;
  } else if (
    existing.boletoStatus === 'Não localizado' &&
    incoming.boletoStatus &&
    incoming.boletoStatus !== 'Não localizado'
  ) {
    nextBoleto = incoming.boletoStatus;
  }

  const nextPolicies = [...(existing.policies ?? [])];
  for (const rawIncPol of incoming.policies ?? []) {
    const incPol = normalizePolicyInput(rawIncPol);
    if (!incPol) continue;
    const incNumKey = normalizeClientNameKey(incPol.policyNumber);
    const incHasRealNum =
      Boolean(incNumKey) &&
      incNumKey !== 'a informar' &&
      incNumKey !== 'a complementar' &&
      incNumKey !== 'a confirmar';
    const incInsKey = normalizeClientNameKey(incPol.insurer);
    const incTypeKey = normalizeClientNameKey(incPol.type);
    const incPlateKey = normalizeClientNameKey(incPol.plate);

    let matchIdx = nextPolicies.findIndex((p) => p.id === incPol.id);
    if (matchIdx === -1 && incHasRealNum) {
      matchIdx = nextPolicies.findIndex(
        (p) =>
          normalizeClientNameKey(p.policyNumber) === incNumKey &&
          normalizeClientNameKey(p.insurer) === incInsKey
      );
    }
    if (matchIdx === -1 && incPlateKey) {
      matchIdx = nextPolicies.findIndex(
        (p) =>
          normalizeClientNameKey(p.plate) === incPlateKey &&
          normalizeClientNameKey(p.insurer) === incInsKey
      );
    }
    if (matchIdx === -1 && !incHasRealNum) {
      // Match placeholder policy for same insurer + type
      matchIdx = nextPolicies.findIndex(
        (p) =>
          normalizeClientNameKey(p.insurer) === incInsKey &&
          normalizeClientNameKey(p.type) === incTypeKey &&
          ['a informar', 'a complementar', 'a confirmar'].includes(
            normalizeClientNameKey(p.policyNumber)
          )
      );
    }

    if (matchIdx >= 0) {
      nextPolicies[matchIdx] = mergePolicy(nextPolicies[matchIdx], incPol);
    } else {
      nextPolicies.unshift(incPol);
    }
  }

  return {
    ...existing,
    name: nextName,
    documentId: nextDoc,
    phone: nextPhone,
    email: nextEmail,
    boletoStatus: nextBoleto,
    address: nextAddress,
    bankAccount: nextBank,
    policies: nextPolicies,
  };
}

export type PolicyClientConflictReason = 'cpf' | 'contact' | 'name';

export interface ImportedPolicyCandidate {
  name?: string;
  documentId?: string;
  phone?: string;
  email?: string;
  insurer?: string;
  policyNumber?: string;
  policyType?: PolicyType;
  vigenciaStart?: string;
  vigenciaEnd?: string;
  vehiclePlate?: string;
  vehicleModel?: string;
  address?: AddressInfo;
  riskAddress?: AddressInfo;
  contractedCoverages?: string[];
  contractedCoverageDetails?: Record<string, string>;
  boletoStatus?: BoletoStatus;
  policyDocument?: StoredPolicyDocumentRef | null;
}

export interface PolicyClientConflictAnalysis {
  status: 'no_match' | 'clean_match' | 'conflict';
  matchedClient?: ClientRecord;
  existingOtherClientByCpf?: ClientRecord;
  reasons: PolicyClientConflictReason[];
  candidate: ImportedPolicyCandidate;
  conflictDetails: {
    existingName?: string;
    importedName?: string;
    existingCpf?: string;
    importedCpf?: string;
    existingPhone?: string;
    importedPhone?: string;
    existingEmail?: string;
    importedEmail?: string;
  };
}

export function buildCandidateFromParsedDocument(
  data: ParsedDocumentResult,
  policyDocument?: StoredPolicyDocumentRef | null
): ImportedPolicyCandidate {
  const safeClientAddr =
    data.endereco_segurado?.logradouro && !isBrokerCorrespondenceAddress(data.endereco_segurado)
      ? data.endereco_segurado
      : undefined;
  const safeRiskAddr =
    data.local_risco?.logradouro && !isBrokerCorrespondenceAddress(data.local_risco)
      ? data.local_risco
      : safeClientAddr;

  return {
    name: data.nome_segurado?.trim() || undefined,
    documentId: !isPlaceholderDocumentId(data.cpf_cnpj) ? data.cpf_cnpj.trim() : undefined,
    phone: !isPlaceholderPhone(data.telefone_segurado)
      ? data.telefone_segurado?.trim() || undefined
      : undefined,
    email:
      data.email_segurado?.trim() && !isBrokerEmail(data.email_segurado)
        ? data.email_segurado.trim()
        : undefined,
    insurer: data.seguradora?.trim() || undefined,
    policyNumber: data.numero_apolice?.trim() || undefined,
    policyType:
      data.ramo && data.ramo !== 'Outros' ? (data.ramo as PolicyType) : 'Residencial',
    vigenciaStart: data.vigencia_inicio || undefined,
    vigenciaEnd: data.vigencia_fim || undefined,
    vehiclePlate: data.placa_veiculo || data.local_risco?.placa_veiculo || undefined,
    vehicleModel: data.modelo_veiculo || data.local_risco?.modelo_veiculo || undefined,
    address: safeClientAddr ?? safeRiskAddr,
    riskAddress: safeRiskAddr,
    contractedCoverages: data.coberturas_contratadas,
    contractedCoverageDetails: data.coberturas_detalhes,
    boletoStatus:
      data.status_pagamento === 'pago'
        ? 'Pago'
        : data.status_pagamento === 'pendente'
        ? 'Pendente'
        : undefined,
    policyDocument: policyDocument ?? undefined,
  };
}

export function analyzeImportedPolicyClientConflict(params: {
  candidate: ImportedPolicyCandidate;
  clients: ClientRecord[];
  currentSelectedClientId?: string;
}): PolicyClientConflictAnalysis {
  const { candidate, clients, currentSelectedClientId } = params;
  const candName = (candidate.name ?? '').trim();
  const candDoc = !isPlaceholderDocumentId(candidate.documentId)
    ? (candidate.documentId ?? '').trim()
    : '';
  const candPhone = !isPlaceholderPhone(candidate.phone) ? (candidate.phone ?? '').trim() : '';
  const candEmail =
    candidate.email?.trim() && !isBrokerEmail(candidate.email)
      ? candidate.email.trim()
      : '';

  const selectedClient =
    currentSelectedClientId && currentSelectedClientId !== 'custom'
      ? clients.find((c) => c.id === currentSelectedClientId)
      : undefined;
  const byCpf = candDoc ? findClientByCpfCnpj(candDoc, clients) : undefined;
  const byName = isValidRegisterableClientName(candName)
    ? findExactClientByName(candName, clients)
    : undefined;

  let targetClient: ClientRecord | undefined;
  let existingOtherClientByCpf: ClientRecord | undefined;

  if (selectedClient) {
    targetClient = selectedClient;
    if (byCpf && byCpf.id !== selectedClient.id) {
      existingOtherClientByCpf = byCpf;
    }
  } else if (byCpf) {
    targetClient = byCpf;
  } else if (byName) {
    targetClient = byName;
  }

  if (!targetClient) {
    return {
      status: 'no_match',
      reasons: [],
      candidate: {
        ...candidate,
        name: candName || undefined,
        documentId: candDoc || undefined,
        phone: candPhone || undefined,
        email: candEmail || undefined,
      },
      conflictDetails: {},
    };
  }

  const reasons: PolicyClientConflictReason[] = [];

  const targetHasRealDoc = !isPlaceholderDocumentId(targetClient.documentId);
  const cpfDiffers =
    Boolean(existingOtherClientByCpf) ||
    Boolean(
      candDoc &&
        targetHasRealDoc &&
        normalizeDocDigits(candDoc) !== normalizeDocDigits(targetClient.documentId)
    );
  if (cpfDiffers) reasons.push('cpf');

  const targetHasRealPhone = !isPlaceholderPhone(targetClient.phone);
  const phoneDiffers = Boolean(
    candPhone && targetHasRealPhone && !phonesRoughlyMatch(candPhone, targetClient.phone)
  );
  const targetCleanEmail =
    targetClient.email?.trim() && !isBrokerEmail(targetClient.email)
      ? targetClient.email.trim()
      : '';
  const emailDiffers = Boolean(
    candEmail &&
      targetCleanEmail &&
      candEmail.toLowerCase() !== targetCleanEmail.toLowerCase()
  );
  if (phoneDiffers || emailDiffers) reasons.push('contact');

  const nameDiffers = Boolean(
    isValidRegisterableClientName(candName) &&
      targetClient.name.trim() &&
      normalizeClientNameKey(candName) !== normalizeClientNameKey(targetClient.name)
  );
  if (nameDiffers && (selectedClient || cpfDiffers || phoneDiffers || emailDiffers)) {
    reasons.push('name');
  }

  const conflictDetails = {
    existingName: targetClient.name,
    importedName: candName || undefined,
    existingCpf: targetHasRealDoc ? targetClient.documentId : undefined,
    importedCpf: candDoc || undefined,
    existingPhone: targetHasRealPhone ? targetClient.phone : undefined,
    importedPhone: candPhone || undefined,
    existingEmail: targetCleanEmail || undefined,
    importedEmail: candEmail || undefined,
  };

  if (reasons.length > 0) {
    return {
      status: 'conflict',
      matchedClient: targetClient,
      existingOtherClientByCpf,
      reasons,
      candidate: {
        ...candidate,
        name: candName || undefined,
        documentId: candDoc || undefined,
        phone: candPhone || undefined,
        email: candEmail || undefined,
      },
      conflictDetails,
    };
  }

  return {
    status: 'clean_match',
    matchedClient: targetClient,
    reasons: [],
    candidate: {
      ...candidate,
      name: candName || undefined,
      documentId: candDoc || undefined,
      phone: candPhone || undefined,
      email: candEmail || undefined,
    },
    conflictDetails,
  };
}
