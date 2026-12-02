import React, { useEffect, useMemo, useState } from 'react';
import {
  Car,
  Check,
  Copy,
  FileDown,
  FileText,
  MapPin,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Settings,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AutoDeclarationProfile,
  AutoDriverInfo,
  AutoInvolvement,
  RepairShop,
  ThirdPartyInfo,
  WorkshopIndication,
} from '../types/claims';
import {
  buildAutoDeclarationPdfFileName,
  buildAutoDeclarationWhatsAppUrl,
  generateAutoDeclarationPdfBytes,
  getMissingAutoDeclarationFields,
} from '../utils/autoDeclaration';
import { downloadPdfBytes, printPdfBytes } from '../utils/pdfFiller';
import { WorkshopSelectorField } from './WorkshopSelectorField';

interface AutoClaimWorkspaceProps {
  clientName: string;
  clientDocumentId: string;
  clientPhone: string;
  insurer: string;
  policyNumber: string;
  protocol?: string;

  vehicleModel: string;
  onVehicleModelChange: (value: string) => void;
  vehiclePlate: string;
  onVehiclePlateChange: (value: string) => void;

  occurrenceDate: string;
  onOccurrenceDateChange: (value: string) => void;
  occurrenceTime: string;
  onOccurrenceTimeChange: (value: string) => void;
  occurrenceCity: string;
  onOccurrenceCityChange: (value: string) => void;
  occurrenceLocation: string;
  onOccurrenceLocationChange: (value: string) => void;
  suggestedCity?: string;

  occurrenceDescription: string;
  onOccurrenceDescriptionChange: (value: string) => void;
  identifiedDamages: string;
  onIdentifiedDamagesChange: (value: string) => void;
  estimatedLoss: string;
  onEstimatedLossChange: (value: string) => void;

  driverInfo: AutoDriverInfo;
  onDriverInfoChange: (value: AutoDriverInfo) => void;

  autoInvolvement: AutoInvolvement;
  onAutoInvolvementChange: (value: AutoInvolvement) => void;

  repairShops: RepairShop[];
  onQuickCreateShop?: (shop: RepairShop) => void;
  insuredWorkshop?: WorkshopIndication;
  onInsuredWorkshopChange: (value: WorkshopIndication | undefined) => void;

  thirdParties: ThirdPartyInfo[];
  onThirdPartiesChange: (value: ThirdPartyInfo[]) => void;

  profiles: AutoDeclarationProfile[];
  selectedProfileId: string;
  onSelectProfileId: (profileId: string) => void;
  declarationMode: 'profile' | 'manual';
  onDeclarationModeChange: (mode: 'profile' | 'manual') => void;
  declarationText: string;
  onManualDeclarationChange: (text: string) => void;
  onResetManualToProfile: () => void;

  includeDeclarationInEmail: boolean;
  onIncludeDeclarationInEmailChange: (include: boolean) => void;
  onOpenAutoDeclarationSettings?: () => void;
  policyValidityBadge?: React.ReactNode;
}

const DRIVER_RELATION_OPTIONS = [
  'Cônjuge / Esposa(o)',
  'Filho(a)',
  'Pai / Mãe',
  'Funcionário / Motorista',
  'Familiar / Parente',
  'Outro condutor autorizado',
];

function createEmptyThirdParty(index: number): ThirdPartyInfo {
  return {
    id: `tp-${Date.now()}-${index}`,
  };
}

export const AutoClaimWorkspace: React.FC<AutoClaimWorkspaceProps> = ({
  clientName,
  clientDocumentId,
  clientPhone,
  insurer,
  policyNumber,
  protocol,
  vehicleModel,
  onVehicleModelChange,
  vehiclePlate,
  onVehiclePlateChange,
  occurrenceDate,
  onOccurrenceDateChange,
  occurrenceTime,
  onOccurrenceTimeChange,
  occurrenceCity,
  onOccurrenceCityChange,
  occurrenceLocation,
  onOccurrenceLocationChange,
  suggestedCity,
  occurrenceDescription,
  onOccurrenceDescriptionChange,
  identifiedDamages,
  onIdentifiedDamagesChange,
  estimatedLoss,
  onEstimatedLossChange,
  driverInfo,
  onDriverInfoChange,
  autoInvolvement,
  onAutoInvolvementChange,
  repairShops,
  onQuickCreateShop,
  insuredWorkshop,
  onInsuredWorkshopChange,
  thirdParties,
  onThirdPartiesChange,
  profiles,
  selectedProfileId,
  onSelectProfileId,
  declarationMode,
  onDeclarationModeChange,
  declarationText,
  onManualDeclarationChange,
  onResetManualToProfile,
  includeDeclarationInEmail,
  onIncludeDeclarationInEmailChange,
  onOpenAutoDeclarationSettings,
  policyValidityBadge,
}) => {
  const [copied, setCopied] = useState(false);
  const [pdfBusy, setPdfBusy] = useState<'download' | 'print' | null>(null);
  const [activeThirdPartyIdx, setActiveThirdPartyIdx] = useState(0);

  const hasThirdParty =
    autoInvolvement === 'terceiro' || autoInvolvement === 'segurado_e_terceiro';

  const effectiveThirdParties = useMemo<ThirdPartyInfo[]>(
    () => (thirdParties.length > 0 ? thirdParties : [{ id: 'tp-1' }]),
    [thirdParties]
  );

  useEffect(() => {
    if (activeThirdPartyIdx >= effectiveThirdParties.length) {
      setActiveThirdPartyIdx(Math.max(0, effectiveThirdParties.length - 1));
    }
  }, [activeThirdPartyIdx, effectiveThirdParties.length]);

  const safeIdx = Math.min(activeThirdPartyIdx, effectiveThirdParties.length - 1);
  const activeTp = effectiveThirdParties[safeIdx] ?? { id: 'tp-1' };

  const handleUpdateActiveThirdParty = (patch: Partial<ThirdPartyInfo>) => {
    const next = effectiveThirdParties.map((tp, idx) =>
      idx === safeIdx ? { ...tp, ...patch } : tp
    );
    onThirdPartiesChange(next);
  };

  const handleAddThirdParty = () => {
    const next = [...effectiveThirdParties, createEmptyThirdParty(effectiveThirdParties.length + 1)];
    onThirdPartiesChange(next);
    setActiveThirdPartyIdx(next.length - 1);
  };

  const handleRemoveThirdParty = (idxToRemove: number) => {
    if (effectiveThirdParties.length <= 1) return;
    const next = effectiveThirdParties.filter((_, idx) => idx !== idxToRemove);
    onThirdPartiesChange(next);
    if (activeThirdPartyIdx >= next.length) {
      setActiveThirdPartyIdx(next.length - 1);
    } else if (activeThirdPartyIdx > idxToRemove) {
      setActiveThirdPartyIdx(activeThirdPartyIdx - 1);
    }
  };

  const missingFields = useMemo(
    () =>
      getMissingAutoDeclarationFields({
        clientName,
        clientDocumentId,
        occurrenceDate,
        occurrenceTime,
        occurrenceLocation,
        occurrenceCity,
        vehicleModel,
        vehiclePlate,
        occurrenceDescription,
        identifiedDamages,
        autoInvolvement,
        thirdParties: effectiveThirdParties,
        thirdPartyInfo: effectiveThirdParties[0],
        driverInfo,
      }),
    [
      clientName,
      clientDocumentId,
      occurrenceDate,
      occurrenceTime,
      occurrenceLocation,
      occurrenceCity,
      vehicleModel,
      vehiclePlate,
      occurrenceDescription,
      identifiedDamages,
      autoInvolvement,
      effectiveThirdParties,
      driverInfo,
    ]
  );

  const handleCopyDeclaration = async () => {
    try {
      await navigator.clipboard.writeText(declarationText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = declarationText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleExportPdf = async (action: 'download' | 'print') => {
    setPdfBusy(action);
    try {
      const bytes = await generateAutoDeclarationPdfBytes(declarationText, {
        protocol,
        insurer,
        policyNumber,
        clientName,
        clientDocumentId,
        vehiclePlate,
      });
      if (action === 'download') {
        const fileName = buildAutoDeclarationPdfFileName({
          vehiclePlate,
          protocol,
          clientName,
        });
        downloadPdfBytes(bytes, fileName);
      } else {
        printPdfBytes(bytes);
      }
    } finally {
      setPdfBusy(null);
    }
  };

  const whatsappUrl = useMemo(
    () => buildAutoDeclarationWhatsAppUrl(clientPhone, declarationText),
    [clientPhone, declarationText]
  );

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) ?? profiles[0],
    [profiles, selectedProfileId]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left column: Structured Auto Claim Notice Fields */}
      <div className="lg:col-span-7 space-y-4">
        {/* Card 1: Veículo Segurado, Condutor e Oficina */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Car className="w-4 h-4 text-blue-700 shrink-0" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                Veículo Segurado e Condutor
              </h3>
            </div>
            <span className="text-[11px] text-slate-500">
              {insurer ? `${insurer} · ` : ''}Ramo Auto
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Marca / Modelo / Ano do Veículo *
              </label>
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => onVehicleModelChange(e.target.value)}
                placeholder="Ex: VW T-Cross Highline 2023"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Placa *
              </label>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => onVehiclePlateChange(e.target.value.toUpperCase())}
                placeholder="ABC1D23"
                maxLength={8}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums uppercase border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          {/* Insured Workshop Selector (shown when insured vehicle is involved) */}
          {autoInvolvement !== 'terceiro' && (
            <div className="pt-2.5 border-t border-slate-100">
              <WorkshopSelectorField
                label="Oficina Indicada (Segurado)"
                value={insuredWorkshop}
                onChange={onInsuredWorkshopChange}
                repairShops={repairShops}
                insurer={insurer}
                onQuickCreateShop={onQuickCreateShop}
              />
            </div>
          )}

          {/* Driver Toggle */}
          <div className="pt-2.5 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-slate-500" />
                <span className="text-xs font-medium text-slate-700">
                  Quem estava conduzindo o veículo no momento do acidente?
                </span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => onDriverInfoChange({ ...driverInfo, isInsured: true })}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                    driverInfo.isInsured
                      ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Próprio segurado
                </button>
                <button
                  type="button"
                  onClick={() => onDriverInfoChange({ ...driverInfo, isInsured: false })}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                    !driverInfo.isInsured
                      ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Outro condutor
                </button>
              </div>
            </div>

            {!driverInfo.isInsured && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nome Completo do Condutor *
                  </label>
                  <input
                    type="text"
                    value={driverInfo.name ?? ''}
                    onChange={(e) =>
                      onDriverInfoChange({ ...driverInfo, name: e.target.value })
                    }
                    placeholder="Nome de quem dirigia o veículo"
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    CPF do Condutor
                  </label>
                  <input
                    type="text"
                    value={driverInfo.documentId ?? ''}
                    onChange={(e) =>
                      onDriverInfoChange({ ...driverInfo, documentId: e.target.value })
                    }
                    placeholder="000.000.000-00"
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nº da CNH
                  </label>
                  <input
                    type="text"
                    value={driverInfo.cnh ?? ''}
                    onChange={(e) =>
                      onDriverInfoChange({ ...driverInfo, cnh: e.target.value })
                    }
                    placeholder="Registro CNH"
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Vínculo com o Segurado
                  </label>
                  <select
                    value={driverInfo.relation ?? ''}
                    onChange={(e) =>
                      onDriverInfoChange({ ...driverInfo, relation: e.target.value })
                    }
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  >
                    <option value="">Selecionar vínculo...</option>
                    {DRIVER_RELATION_OPTIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Card 2: Data, Horário, Local e Relato do Acidente */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-700 shrink-0" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                Local, Horário, Relato e Danos
              </h3>
            </div>
            {policyValidityBadge}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Data do Acidente *
              </label>
              <input
                type="date"
                value={occurrenceDate}
                onChange={(e) => onOccurrenceDateChange(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Horário aprox. *
              </label>
              <input
                type="time"
                value={occurrenceTime}
                onChange={(e) => onOccurrenceTimeChange(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>

            <div className="sm:col-span-5">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[11px] font-medium text-slate-600">
                  Cidade / UF *
                </label>
                {suggestedCity && suggestedCity !== occurrenceCity && (
                  <button
                    type="button"
                    onClick={() => onOccurrenceCityChange(suggestedCity)}
                    className="text-[11px] text-blue-700 hover:text-blue-800 font-medium whitespace-nowrap"
                  >
                    Usar {suggestedCity}
                  </button>
                )}
              </div>
              <input
                type="text"
                value={occurrenceCity}
                onChange={(e) => onOccurrenceCityChange(e.target.value)}
                placeholder="Ex: Francisco Beltrão/PR"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Rua / Rodovia / Local exato e ponto de referência *
            </label>
            <input
              type="text"
              value={occurrenceLocation}
              onChange={(e) => onOccurrenceLocationChange(e.target.value)}
              placeholder="Ex: Av. Júlio Assis Cavalheiro, esquina com Rua Palmas, Centro"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Descrição do Ocorrido *
            </label>
            <textarea
              rows={3}
              value={occurrenceDescription}
              onChange={(e) => onOccurrenceDescriptionChange(e.target.value)}
              placeholder="Relato resumido de como aconteceu o acidente, sentido de deslocamento, manobras realizadas e ponto de impacto..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Danos Identificados *
              </label>
              <textarea
                rows={2}
                value={identifiedDamages}
                onChange={(e) => onIdentifiedDamagesChange(e.target.value)}
                placeholder="Ex: Para-choque dianteiro quebrado, farol direito trincado, paralama amassado..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 resize-y"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Estimativa (opcional)
              </label>
              <input
                type="text"
                value={estimatedLoss}
                onChange={(e) => onEstimatedLossChange(e.target.value)}
                placeholder="Ex: R$ 8.500,00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
          </div>
        </section>

        {/* Card 3: Envolvimento & Veículo(s) Terceiro(s) */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-700 shrink-0" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                Envolvimento e Terceiros
              </h3>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(
                [
                  { id: 'segurado', label: 'Somente segurado' },
                  { id: 'segurado_e_terceiro', label: 'Segurado + Terceiro' },
                  { id: 'terceiro', label: 'Somente terceiro (RCF-V)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onAutoInvolvementChange(opt.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                    autoInvolvement === opt.id
                      ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {!hasThirdParty ? (
            <p className="text-xs text-slate-500">
              Sem envolvimento de terceiro — a declaração será preenchida automaticamente com:{' '}
              <span className="text-slate-700 font-medium">
                "{selectedProfile?.noThirdPartyFallbackText || 'Não houve envolvimento de veículo terceiro'}"
              </span>
              .
            </p>
          ) : (
            <div className="space-y-3">
              {/* Subtle Compact Tab Bar for Multiple Third Parties */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {effectiveThirdParties.map((tp, idx) => {
                    const isActive = idx === safeIdx;
                    const shortPlate = tp.vehiclePlate?.trim().toUpperCase();
                    const tabLabel = shortPlate
                      ? `Terceiro ${idx + 1} · ${shortPlate}`
                      : `Terceiro ${idx + 1}`;
                    return (
                      <div
                        key={tp.id ?? `tp-tab-${idx}`}
                        className={`inline-flex items-center rounded-md border transition shrink-0 ${
                          isActive
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveThirdPartyIdx(idx)}
                          className="px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
                        >
                          {tabLabel}
                        </button>
                        {effectiveThirdParties.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveThirdParty(idx)}
                            title={`Remover Terceiro ${idx + 1}`}
                            aria-label={`Remover Terceiro ${idx + 1}`}
                            className={`pr-1.5 pl-0.5 py-1 transition ${
                              isActive
                                ? 'text-slate-300 hover:text-white'
                                : 'text-slate-400 hover:text-red-600'
                            }`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleAddThirdParty}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded-md transition whitespace-nowrap shrink-0"
                  title="Adicionar outro terceiro envolvido neste acidente"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Novo</span>
                </button>
              </div>

              {/* Active Third Party Form */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Marca / Modelo do Veículo Terceiro
                  </label>
                  <input
                    type="text"
                    value={activeTp.vehicleModel ?? ''}
                    onChange={(e) =>
                      handleUpdateActiveThirdParty({ vehicleModel: e.target.value })
                    }
                    placeholder="Ex: Fiat Argo 1.0 2022 Prata"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Placa do Terceiro
                  </label>
                  <input
                    type="text"
                    value={activeTp.vehiclePlate ?? ''}
                    onChange={(e) =>
                      handleUpdateActiveThirdParty({
                        vehiclePlate: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="XYZ9A88"
                    maxLength={8}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums uppercase border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nome do Proprietário / Terceiro
                  </label>
                  <input
                    type="text"
                    value={activeTp.name ?? ''}
                    onChange={(e) =>
                      handleUpdateActiveThirdParty({ name: e.target.value })
                    }
                    placeholder="Nome completo do terceiro"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Telefone / WhatsApp do Terceiro
                  </label>
                  <input
                    type="text"
                    value={activeTp.phone ?? ''}
                    onChange={(e) =>
                      handleUpdateActiveThirdParty({ phone: e.target.value })
                    }
                    placeholder="(46) 99999-0000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    CPF / CNPJ do Terceiro (opcional)
                  </label>
                  <input
                    type="text"
                    value={activeTp.documentId ?? ''}
                    onChange={(e) =>
                      handleUpdateActiveThirdParty({ documentId: e.target.value })
                    }
                    placeholder="000.000.000-00"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Observações do Terceiro (opcional)
                  </label>
                  <input
                    type="text"
                    value={activeTp.notes ?? ''}
                    onChange={(e) =>
                      handleUpdateActiveThirdParty({ notes: e.target.value })
                    }
                    placeholder="Ex: Terceiro possui seguro próprio / observações"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                  />
                </div>

                {/* Third Party Workshop Selector */}
                <div className="sm:col-span-2 pt-1.5 border-t border-slate-100">
                  <WorkshopSelectorField
                    label={
                      effectiveThirdParties.length > 1
                        ? `Oficina Indicada (Terceiro ${safeIdx + 1})`
                        : 'Oficina Indicada (Terceiro)'
                    }
                    value={activeTp.workshop}
                    onChange={(workshop) => handleUpdateActiveThirdParty({ workshop })}
                    repairShops={repairShops}
                    insurer={insurer}
                    onQuickCreateShop={onQuickCreateShop}
                    sameAsWorkshop={autoInvolvement !== 'terceiro' ? insuredWorkshop : undefined}
                  />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Right column: Live Declaração de Sinistro Automotivo */}
      <aside className="lg:col-span-5 lg:sticky lg:top-0 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-700 shrink-0" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                Declaração de Sinistro Automotivo
              </h3>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Preenchida automaticamente pelo perfil ou editável manualmente
            </p>
          </div>
          {onOpenAutoDeclarationSettings && (
            <button
              type="button"
              onClick={onOpenAutoDeclarationSettings}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-blue-700 transition whitespace-nowrap shrink-0"
              title="Gerenciar perfis de Declaração Auto nas Configurações"
            >
              <Settings className="w-3.5 h-3.5" />
              Perfis
            </button>
          )}
        </div>

        {/* Profile Selector & Mode Toggle */}
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Perfil de Declaração
            </label>
            <select
              value={selectedProfileId}
              onChange={(e) => {
                onSelectProfileId(e.target.value);
                if (declarationMode === 'manual') {
                  onDeclarationModeChange('profile');
                }
              }}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            >
              {profiles.map((prof) => (
                <option key={prof.id} value={prof.id}>
                  {prof.name}
                  {prof.insurer ? ` — ${prof.insurer}` : ''}
                  {prof.isDefault ? ' (Padrão)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => onDeclarationModeChange('profile')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                  declarationMode === 'profile'
                    ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Automático (Perfil)
              </button>
              <button
                type="button"
                onClick={() => onDeclarationModeChange('manual')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition whitespace-nowrap shrink-0 ${
                  declarationMode === 'manual'
                    ? 'bg-white text-blue-700 shadow-xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Edição Manual
              </button>
            </div>

            {declarationMode === 'manual' && (
              <button
                type="button"
                onClick={onResetManualToProfile}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                Sincronizar
              </button>
            )}
          </div>
        </div>

        {/* Missing fields quiet indicator */}
        {missingFields.length > 0 ? (
          <p className="text-[11px] text-amber-700 leading-snug">
            Pendentes para completar: {missingFields.join(' · ')}
          </p>
        ) : (
          <p className="text-[11px] text-emerald-700 font-medium">
            Todos os campos da declaração preenchidos.
          </p>
        )}

        {/* Live editable declaration document */}
        <div className="relative">
          <textarea
            rows={15}
            value={declarationText}
            onChange={(e) => {
              if (declarationMode !== 'manual') {
                onDeclarationModeChange('manual');
              }
              onManualDeclarationChange(e.target.value);
            }}
            className="w-full p-3.5 text-xs leading-relaxed text-slate-800 bg-slate-50/70 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:bg-white font-sans resize-y"
          />
          <span className="block text-[10px] text-slate-400 mt-1">
            {declarationMode === 'profile'
              ? 'Sincronizado em tempo real · clique no texto para ajustar manualmente'
              : 'Texto personalizado manualmente · use "Sincronizar" para voltar ao perfil'}
          </span>
        </div>

        {/* Include in email toggle */}
        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={includeDeclarationInEmail}
            onChange={(e) => onIncludeDeclarationInEmailChange(e.target.checked)}
            className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          <span>Incluir Declaração no e-mail / .eml e anexar PDF na Etapa 2</span>
        </label>

        {/* Action bar */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => handleExportPdf('download')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-60 transition whitespace-nowrap shrink-0"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            {pdfBusy === 'download' ? 'Gerando...' : 'Baixar PDF'}
          </button>

          <button
            type="button"
            disabled={pdfBusy !== null}
            onClick={() => handleExportPdf('print')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            {pdfBusy === 'print' ? 'Preparando...' : 'Imprimir'}
          </button>

          <button
            type="button"
            onClick={handleCopyDeclaration}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-emerald-700">Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                Copiar texto
              </>
            )}
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            WhatsApp
          </a>
        </div>
      </aside>
    </div>
  );
};
