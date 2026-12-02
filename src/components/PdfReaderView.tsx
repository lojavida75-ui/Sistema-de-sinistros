import { useEffect, useRef, useState } from 'react';
import {
  FileUp,
  FileScan,
  ArrowUpRight,
  AlertCircle,
  CheckCircle2,
  Code2,
  Lock,
  MapPin,
  Shield,
  FileText,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  BoletoStatus,
  ParsedDocumentMeta,
  ParsedDocumentResult,
  ParserProfileInfo,
  PolicyType,
} from '../types/claims';
import type { OpenClaimPrefill } from './OpenClaimModal';
import { formatDateBR, isBrokerCorrespondenceAddress } from '../utils/storage';
import { normalizeAndSplitCoverages } from '../utils/coverageNormalization';

interface PdfReaderViewProps {
  onUseExtractedData: (prefill: OpenClaimPrefill) => void;
}

function isBrokerEmail(email?: string | null): boolean {
  if (!email) return false;
  const lower = email.toLowerCase();
  return lower.includes('dilamarseguros.com.br') || lower.includes('santiniseguros.com.br');
}

export function PdfReaderView({ onUseExtractedData }: PdfReaderViewProps) {
  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
    encrypted: boolean;
  } | null>(null);
  const [parserProfiles, setParserProfiles] = useState<ParserProfileInfo[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('auto');
  const [pdfPassword, setPdfPassword] = useState('');
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [rawText, setRawText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ParsedDocumentResult | null>(null);
  const [parseMeta, setParseMeta] = useState<ParsedDocumentMeta | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [unlockedBase64, setUnlockedBase64] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/parser-profiles')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && Array.isArray(json?.profiles)) {
          setParserProfiles(json.profiles as ParserProfileInfo[]);
        }
      })
      .catch(() => {
        // Fallback silencioso: detecção automática segue operando
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (passwordRequired) {
      passwordInputRef.current?.focus();
    }
  }, [passwordRequired]);

  const runLocalParse = async (params: {
    file?: { name: string; mimeType: string; base64: string } | null;
    password?: string;
    text?: string;
    profileId?: string;
  }) => {
    const file = params.file ?? null;
    const text = (params.text ?? '').trim();
    const effectiveProfile = params.profileId ?? selectedProfileId;

    if (!file && !text) {
      setError('Selecione um PDF digital da apólice ou cole o texto para ler.');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);
    setParseMeta(null);

    try {
      const res = await fetch('/api/parse-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: file?.base64,
          mimeType: file?.mimeType,
          fileName: file?.name,
          password: params.password?.trim() || undefined,
          profileId: effectiveProfile && effectiveProfile !== 'auto' ? effectiveProfile : undefined,
          rawText: text || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        if (json.code === 'PASSWORD_REQUIRED' || json.code === 'INVALID_PASSWORD') {
          setPasswordRequired(true);
          if (file) {
            setSelectedFile({ ...file, encrypted: true });
          }
        }
        throw new Error(json.error || 'Erro ao ler documento.');
      }

      setResult(json.data as ParsedDocumentResult);
      setParseMeta((json.meta as ParsedDocumentMeta | undefined) ?? null);
      setUnlockedBase64(json.unlockedBase64 ?? file?.base64 ?? null);
      setPasswordRequired(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro desconhecido ao processar documento.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setResult(null);
    setParseMeta(null);
    setUnlockedBase64(null);
    setPdfPassword('');
    setPasswordRequired(false);

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1] ?? '';
      const mimeType =
        file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      const nextFile = { name: file.name, mimeType, base64, encrypted: false };
      setSelectedFile(nextFile);
      void runLocalParse({ file: nextFile, text: rawText, profileId: selectedProfileId });
    };
    reader.readAsDataURL(file);
  };

  const handleProfileChange = (nextProfileId: string) => {
    setSelectedProfileId(nextProfileId);
    if (selectedFile || rawText.trim()) {
      if (selectedFile?.encrypted && !pdfPassword.trim()) return;
      void runLocalParse({
        file: selectedFile,
        password: pdfPassword,
        text: rawText,
        profileId: nextProfileId,
      });
    }
  };

  const handleLoadSamplePolicy = async (assetUrl: string, fileName: string) => {
    setError(null);
    setLoading(true);
    setPdfPassword('');
    setPasswordRequired(false);
    try {
      const res = await fetch(assetUrl);
      if (!res.ok) throw new Error(`Arquivo de exemplo (${fileName}) não encontrado.`);
      const blob = await res.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        const base64 = dataUrl.split(',')[1] ?? '';
        const sampleFile = {
          name: fileName,
          mimeType: 'application/pdf',
          base64,
          encrypted: false,
        };
        setSelectedFile(sampleFile);
        void runLocalParse({ file: sampleFile, profileId: selectedProfileId });
      };
      reader.readAsDataURL(blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao carregar exemplo.');
      setLoading(false);
    }
  };

  const handleAnalyze = async () => {
    if (selectedFile?.encrypted && !pdfPassword.trim()) {
      setPasswordRequired(true);
      setError('Este PDF é protegido por senha. Digite a senha do arquivo antes de continuar.');
      passwordInputRef.current?.focus();
      return;
    }
    await runLocalParse({
      file: selectedFile,
      password: pdfPassword,
      text: rawText,
      profileId: selectedProfileId,
    });
  };

  const handleOpenClaimFromResult = () => {
    if (!result) return;
    const mappedBoleto: BoletoStatus =
      result.status_pagamento === 'pago'
        ? 'Pago'
        : result.status_pagamento === 'pendente'
          ? 'Pendente'
          : 'Não localizado';

    const mappedType: PolicyType = result.ramo === 'Outros' ? 'Residencial' : result.ramo;

    const safeClientAddress =
      result.endereco_segurado && !isBrokerCorrespondenceAddress(result.endereco_segurado)
        ? result.endereco_segurado
        : undefined;
    const safeRiskAddress =
      result.local_risco && !isBrokerCorrespondenceAddress(result.local_risco)
        ? result.local_risco
        : safeClientAddress;

    onUseExtractedData({
      fromPolicyImport: true,
      name: result.nome_segurado,
      documentId: result.cpf_cnpj,
      phone: result.telefone_segurado || undefined,
      email:
        result.email_segurado && !isBrokerEmail(result.email_segurado)
          ? result.email_segurado
          : undefined,
      insurer: result.seguradora,
      policyNumber: result.numero_apolice,
      policyType: mappedType,
      vigenciaStart: result.vigencia_inicio,
      vigenciaEnd: result.vigencia_fim,
      vehiclePlate: result.placa_veiculo ?? result.local_risco?.placa_veiculo ?? undefined,
      vehicleModel: result.modelo_veiculo ?? result.local_risco?.modelo_veiculo ?? undefined,
      occurrenceCity:
        safeRiskAddress?.cidade || safeClientAddress?.cidade
          ? [
              safeRiskAddress?.cidade || safeClientAddress?.cidade,
              safeRiskAddress?.estado || safeClientAddress?.estado,
            ]
              .filter(Boolean)
              .join('/')
          : undefined,
      boletoStatus: mappedBoleto,
      paymentMethod: result.forma_pagamento,
      clientAddress: safeClientAddress ?? safeRiskAddress,
      riskAddress: safeRiskAddress,
      contractedCoverages: normalizeAndSplitCoverages(
        result.coberturas_contratadas ?? [],
        result.coberturas_detalhes
      ).names,
      contractedCoverageDetails: normalizeAndSplitCoverages(
        result.coberturas_contratadas ?? [],
        result.coberturas_detalhes
      ).detailsByName,
      policyPdfBase64: unlockedBase64 ?? selectedFile?.base64,
      policyFileName: selectedFile?.name,
      policyMimeType: selectedFile?.mimeType,
    });
  };

  const formatAddr = (addr?: ParsedDocumentResult['endereco_segurado']) => {
    if (!addr || !addr.logradouro) return '—';
    return `${addr.logradouro}${addr.numero ? `, ${addr.numero}` : ''}${addr.complemento && addr.complemento !== '-' ? ` (${addr.complemento})` : ''}${addr.bairro ? ` · ${addr.bairro}` : ''}${addr.cidade ? ` · ${addr.cidade}${addr.estado ? `/${addr.estado}` : ''}` : ''}${addr.cep ? ` · CEP ${addr.cep}` : ''}`;
  };

  const addressesDiffer =
    result &&
    result.local_risco?.logradouro &&
    result.endereco_segurado?.logradouro &&
    (result.local_risco.logradouro.toLowerCase() !== result.endereco_segurado.logradouro.toLowerCase() ||
      result.local_risco.cidade.toLowerCase() !== result.endereco_segurado.cidade.toLowerCase());

  const geometricProfiles = parserProfiles.filter((p) => p.mode === 'geometric');
  const dedicatedProfiles = parserProfiles.filter((p) => p.mode === 'dedicated');
  const genericProfiles = parserProfiles.filter((p) => p.mode === 'generic');

  const requiredChecks = result
    ? [
        { label: 'Nome', ok: Boolean(result.nome_segurado?.trim()) },
        { label: 'CPF/CNPJ', ok: Boolean(result.cpf_cnpj?.trim()) },
        {
          label: 'Endereço do Cliente',
          ok: Boolean(
            result.endereco_segurado?.logradouro?.trim() &&
              !isBrokerCorrespondenceAddress(result.endereco_segurado)
          ),
        },
        {
          label: 'Vigência',
          ok: Boolean(result.vigencia_inicio?.trim() && result.vigencia_fim?.trim()),
        },
      ]
    : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Input Panel */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div>
          <h2 className="font-display font-bold text-lg text-slate-900">
            Leitor Instantâneo de Apólice (PDF sem IA)
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Leitura 100% local e imediata, sem IA. Perfis geométricos dedicados para{' '}
            <strong className="text-slate-700">EZZE</strong>,{' '}
            <strong className="text-slate-700">Zurich</strong>,{' '}
            <strong className="text-slate-700">Pottencial</strong>,{' '}
            <strong className="text-slate-700">MAPFRE</strong> e{' '}
            <strong className="text-slate-700">Seguros Unimed</strong>, além de perfil dedicado
            para cada seguradora do catálogo e suporte nativo a PDFs com senha.
          </p>
        </div>

        {/* Profile Selector */}
        <div className="space-y-1.5">
          <label
            htmlFor="policy-parser-profile"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            <span>Perfil de Leitura</span>
          </label>
          <select
            id="policy-parser-profile"
            value={selectedProfileId}
            onChange={(e) => handleProfileChange(e.target.value)}
            disabled={loading}
            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white disabled:opacity-60"
          >
            <option value="auto">Detecção Automática por Seguradora (recomendado)</option>
            {geometricProfiles.length > 0 && (
              <optgroup label="Perfis Geométricos (por coordenadas)">
                {geometricProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
            {dedicatedProfiles.length > 0 && (
              <optgroup label="Perfis Dedicados por Seguradora">
                {dedicatedProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
            {genericProfiles.length > 0 && (
              <optgroup label="Leitura Genérica">
                {genericProfiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* File Dropzone */}
        <label className="block border border-dashed border-slate-300 hover:border-blue-600 rounded-md p-5 text-center cursor-pointer bg-slate-50 transition-colors">
          <input
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            className="hidden"
          />
          <FileUp className="w-6 h-6 text-slate-500 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900">
            {selectedFile ? selectedFile.name : 'Clique para selecionar o PDF da apólice'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            PDF digital da seguradora (inclusive protegido por senha) · leitura imediata ao selecionar
          </p>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/APOLICE_6e3ad463.pdf',
                  'APOLICE_EZZE_RESIDENCIAL.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar EZZE</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/Residencia_-_Apolice_-_ALTAIR_CHIOSSI_ZUANAZZI_-_0034720_0e343ff5.pdf',
                  'APOLICE_ZURICH_RESIDENCIA.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Zurich</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/PropostaPdfPrint__6__ee56635f.pdf',
                  'PROPOSTA_ZURICH_RESIDENCIA.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Proposta Zurich</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/CLEONILCE_CARLESSO_ALVES_DE_MIRANDA_0306920269901140152343000_f47c1d00.pdf',
                  'APOLICE_POTTENCIAL_RESIDENCIAL.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Pottencial</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/PROPOSTA_POTENCIAL_CENILDE_BURGREVER_3f467d18.pdf',
                  'PROPOSTA_POTTENCIAL_RESIDENCIAL.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Proposta Pottencial</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/APOLICE-3832001055730-10_08_2026_efe7c324.pdf',
                  'APOLICE_MAPFRE_RURAL.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar MAPFRE</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/Mapfre_Seguros_JOAO_MARIA_DE_SOUZA_BUENO_37933717.pdf',
                  'PROPOSTA_MAPFRE_RURAL.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Proposta MAPFRE</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/Mapfre_Seguros_2d1184a9.pdf',
                  'COTACAO_MAPFRE_RURAL.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Cotação MAPFRE</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/apolice_1001400055770_senha_28384_32582c36.pdf',
                  'APOLICE_UNIMED_COM_SENHA.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Testar Unimed (com senha)</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/PROPOSTA_ADELMO_PIZZATTO_36f8db3a.pdf',
                  'PROPOSTA_UNIMED_RESIDENCIAL.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Proposta Unimed</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                void handleLoadSamplePolicy(
                  '/assets/aistudio/apolice_1001400066979_unlocked_62c3f235.pdf',
                  'ENDOSSO_UNIMED_1001400066979.pdf'
                )
              }
              className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline disabled:opacity-50 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Testar Endosso Unimed</span>
            </button>
          </div>
          {selectedFile && (
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                setPasswordRequired(false);
                setPdfPassword('');
                setResult(null);
                setParseMeta(null);
                setError(null);
              }}
              className="text-slate-500 hover:text-red-700 font-medium whitespace-nowrap"
            >
              Limpar arquivo
            </button>
          )}
        </div>

        {/* Password Prompt for Encrypted PDFs */}
        {passwordRequired && (
          <div className="p-4 rounded-md bg-amber-50 border border-amber-200 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>PDF protegido por senha detectado</span>
            </div>
            <p className="text-xs text-amber-800">
              Informe a senha (geralmente os 5 primeiros dígitos do CPF/CNPJ) para desbloquear em
              memória e extrair os dados localmente. A senha não é salva nem registrada.
            </p>
            <input
              ref={passwordInputRef}
              type="password"
              value={pdfPassword}
              onChange={(e) => {
                setPdfPassword(e.target.value);
                if (error) setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleAnalyze();
                }
              }}
              placeholder="Digite a senha do PDF e pressione Enter..."
              className="w-full px-3 py-2 text-sm bg-white border border-amber-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}

        {/* Optional text input */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Ou cole o texto da apólice / boleto (opcional)
          </label>
          <textarea
            rows={4}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Cole o texto da apólice ou boleto para leitura local instantânea..."
            className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
          />
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-900">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleAnalyze}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
        >
          <FileScan className="w-4 h-4 shrink-0" />
          <span>
            {loading
              ? 'Lendo PDF localmente...'
              : passwordRequired
                ? 'Desbloquear e Extrair Dados'
                : 'Ler Apólice Agora (Sem IA)'}
          </span>
        </button>
      </div>

      {/* Output Panel */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="font-display font-semibold text-base text-slate-900">
              Estrutura Extraída para Abertura de Sinistro
            </h3>
            {parseMeta && (
              <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                {parseMeta.profileLabel} · {parseMeta.elapsedMs} ms · {parseMeta.pagesRead} pág. · Sem IA
              </p>
            )}
          </div>
          {result && (
            <button
              type="button"
              onClick={() => setShowRawJson(!showRawJson)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>{showRawJson ? 'Ver resumo visual' : 'Ver JSON'}</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 py-8">
            <div className="h-5 bg-slate-100 rounded animate-pulse w-2/3" />
            <div className="h-5 bg-slate-100 rounded animate-pulse w-1/2" />
            <div className="h-5 bg-slate-100 rounded animate-pulse w-4/5" />
            <div className="h-5 bg-slate-100 rounded animate-pulse w-3/5" />
          </div>
        ) : !result ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Selecione um PDF de apólice ao lado (ou clique em um dos modelos reais para testar)
            para extrair Nome, CPF/CNPJ, Endereço do Cliente, Local de Risco e Vigência sem IA.
          </div>
        ) : showRawJson ? (
          <pre className="p-4 bg-slate-900 text-slate-100 rounded-md text-xs font-mono overflow-x-auto leading-relaxed max-h-[520px]">
            {JSON.stringify(result, null, 2)}
          </pre>
        ) : (
          <div className="space-y-4">
            {/* Completeness Verification Strip */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs border-b border-slate-100 pb-3">
              {requiredChecks.map((chk) => (
                <span
                  key={chk.label}
                  className={`inline-flex items-center gap-1 font-medium ${
                    chk.ok ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {chk.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{chk.label}</span>
                </span>
              ))}
            </div>

            {/* Policy Header Info */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-slate-200 rounded-md p-4 bg-slate-50">
              <div>
                <span className="text-slate-500">Seguradora</span>
                <p className="font-semibold text-slate-900 mt-0.5">{result.seguradora || '—'}</p>
              </div>
              <div>
                <span className="text-slate-500">Ramo</span>
                <p className="font-semibold text-slate-900 mt-0.5">{result.ramo}</p>
              </div>
              <div>
                <span className="text-slate-500">
                  {result.numero_apolice?.startsWith('Proposta ') ? 'Nº da Proposta' : 'Nº da Apólice'}
                </span>
                <p className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                  {result.numero_apolice || (result.numero_proposta ? `Proposta ${result.numero_proposta}` : '—')}
                </p>
                {result.numero_proposta && !result.numero_apolice?.startsWith('Proposta ') && (
                  <p className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Prop.: {result.numero_proposta}
                  </p>
                )}
              </div>
              <div>
                <span className="text-slate-500">Vigência</span>
                <p className="font-mono text-slate-900 mt-0.5 tabular-nums">
                  {formatDateBR(result.vigencia_inicio)} a {formatDateBR(result.vigencia_fim)}
                </p>
              </div>
            </div>

            {/* Insured & Addresses */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-4 border border-slate-200 rounded-md space-y-1.5">
                <span className="font-semibold text-slate-700 block">Dados do Segurado</span>
                <p className="text-sm font-semibold text-slate-900">{result.nome_segurado || '—'}</p>
                <p className="font-mono text-slate-600 tabular-nums">
                  CPF/CNPJ: {result.cpf_cnpj || '—'}
                </p>
                {result.telefone_segurado && (
                  <p className="font-mono text-slate-600 tabular-nums">
                    Tel: {result.telefone_segurado}
                  </p>
                )}
                {result.email_segurado && !isBrokerEmail(result.email_segurado) && (
                  <p className="font-mono text-slate-600 break-all">
                    E-mail: {result.email_segurado}
                  </p>
                )}
                {parseMeta?.addressReplacedFromRisk && (
                  <p className="text-[11px] font-medium text-blue-800 pt-1">
                    Endereço da corretora substituído automaticamente pelo Local de Risco.
                  </p>
                )}
                <p className="text-slate-600 leading-relaxed pt-1">
                  {formatAddr(result.endereco_segurado)}
                </p>
              </div>

              <div
                className={`p-4 border rounded-md space-y-1.5 ${
                  addressesDiffer
                    ? 'border-blue-200 bg-blue-50/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-700" />
                  <span>Local de Risco Principal</span>
                </span>
                {addressesDiffer && (
                  <p className="text-[11px] font-medium text-blue-800">
                    Endereço do risco diferente do cadastro — será priorizado no Aviso de Sinistro.
                  </p>
                )}
                <p className="text-slate-700 leading-relaxed">
                  {formatAddr(result.local_risco)}
                </p>
                {result.local_risco?.tipo_imovel && (
                  <p className="text-slate-600">Tipo de Imóvel: {result.local_risco.tipo_imovel}</p>
                )}
                {(result.placa_veiculo ||
                  result.local_risco?.placa_veiculo ||
                  result.modelo_veiculo ||
                  result.local_risco?.modelo_veiculo) && (
                  <p className="font-mono font-semibold text-slate-900 pt-1">
                    {result.modelo_veiculo || result.local_risco?.modelo_veiculo || 'Veículo Auto'}
                    {(result.placa_veiculo || result.local_risco?.placa_veiculo)
                      ? ` · Placa ${result.placa_veiculo || result.local_risco?.placa_veiculo}`
                      : ''}
                  </p>
                )}
              </div>
            </div>

            {/* Coverages & Payment */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-7 p-4 border border-slate-200 rounded-md space-y-2">
                {(() => {
                  const normalizedEntries = normalizeAndSplitCoverages(
                    result.coberturas_contratadas ?? [],
                    result.coberturas_detalhes
                  ).entries;
                  return (
                    <>
                      <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-slate-700" />
                        <span>Coberturas Contratadas ({normalizedEntries.length})</span>
                      </span>
                      <ul className="space-y-1 text-slate-700 list-disc list-inside">
                        {normalizedEntries.map((entry, idx) => (
                          <li key={idx}>
                            <span>{entry.name}</span>
                            {entry.detail && (
                              <span className="text-slate-500 ml-1.5 tabular-nums">
                                · {entry.detail}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </>
                  );
                })()}
              </div>

              <div className="md:col-span-5 p-4 border border-slate-200 rounded-md space-y-2">
                <span className="font-semibold text-slate-900 block">Forma de Pagamento</span>
                <p className="text-slate-800 font-medium">{result.forma_pagamento || '—'}</p>
                {result.valor_documento && (
                  <p className="font-mono text-slate-600 tabular-nums">
                    Prêmio Total: {result.valor_documento}
                  </p>
                )}
                {result.data_vencimento_ou_pagamento && (
                  <p className="font-mono text-slate-600 tabular-nums">
                    1º Vencimento: {formatDateBR(result.data_vencimento_ou_pagamento)}
                  </p>
                )}
                <p className="inline-flex items-center gap-1 text-slate-700 pt-1">
                  {result.status_pagamento === 'pago' && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                  )}
                  <span>Status: {result.status_pagamento}</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenClaimFromResult}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-md transition-colors whitespace-nowrap"
            >
              <span>Abrir Sinistro e Preencher Formulários com Esta Apólice</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

