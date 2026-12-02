import React, { useMemo, useState } from 'react';
import { Check, Plus, Wrench, X } from 'lucide-react';
import type { RepairShop, WorkshopIndication } from '../types/claims';

export function toWorkshopIndication(shop: RepairShop): WorkshopIndication {
  return {
    shopId: shop.id,
    shopName: shop.name,
    city: shop.city || undefined,
    phone: shop.phone || undefined,
    email: shop.email || undefined,
    cnpj: shop.cnpj || undefined,
  };
}

interface WorkshopSelectorFieldProps {
  label: string;
  value?: WorkshopIndication;
  onChange: (next: WorkshopIndication | undefined) => void;
  repairShops: RepairShop[];
  insurer?: string;
  onQuickCreateShop?: (shop: RepairShop) => void;
  sameAsWorkshop?: WorkshopIndication;
  sameAsLabel?: string;
  compact?: boolean;
}

export const WorkshopSelectorField: React.FC<WorkshopSelectorFieldProps> = ({
  label,
  value,
  onChange,
  repairShops,
  insurer,
  onQuickCreateShop,
  sameAsWorkshop,
  sameAsLabel = 'Usar mesma do segurado',
  compact = false,
}) => {
  const [addingNew, setAddingNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newCnpj, setNewCnpj] = useState('');
  const [linkInsurer, setLinkInsurer] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const normalizedInsurer = (insurer ?? '').trim().toLowerCase();

  const { matchedShops, otherShops } = useMemo(() => {
    if (!normalizedInsurer) {
      return { matchedShops: [] as RepairShop[], otherShops: repairShops };
    }
    const matched: RepairShop[] = [];
    const others: RepairShop[] = [];
    for (const shop of repairShops) {
      const hasMatch = shop.insurers.some(
        (ins) =>
          ins.trim().toLowerCase() === normalizedInsurer ||
          ins.trim().toLowerCase().includes(normalizedInsurer) ||
          normalizedInsurer.includes(ins.trim().toLowerCase())
      );
      if (hasMatch) matched.push(shop);
      else others.push(shop);
    }
    return { matchedShops: matched, otherShops: others };
  }, [repairShops, normalizedInsurer]);

  const selectedShopObj = useMemo(() => {
    if (!value?.shopId) return undefined;
    return repairShops.find((s) => s.id === value.shopId);
  }, [repairShops, value?.shopId]);

  const effectiveMetaLine = useMemo(() => {
    const src = selectedShopObj ?? value;
    if (!src) return '';
    const city = 'city' in src ? src.city : undefined;
    const phone = 'phone' in src ? src.phone : undefined;
    const email = 'email' in src ? src.email : undefined;
    const cnpj = 'cnpj' in src ? src.cnpj : undefined;
    return [city, phone, email, cnpj ? `CNPJ ${cnpj}` : '']
      .map((s) => (s ?? '').trim())
      .filter(Boolean)
      .join(' · ');
  }, [selectedShopObj, value]);

  const isLegacyUnlisted = Boolean(value?.shopId && !selectedShopObj && value.shopName);

  const showSameAsShortcut = Boolean(
    sameAsWorkshop?.shopId && sameAsWorkshop.shopId !== value?.shopId
  );

  const handleSelectChange = (shopId: string) => {
    if (!shopId) {
      onChange(undefined);
      return;
    }
    const found = repairShops.find((s) => s.id === shopId);
    if (found) {
      onChange(toWorkshopIndication(found));
    }
  };

  const resetForm = () => {
    setNewName('');
    setNewCity('');
    setNewPhone('');
    setNewEmail('');
    setNewCnpj('');
    setLinkInsurer(true);
    setFormError(null);
    setAddingNew(false);
  };

  const handleCreateSubmit = () => {
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFormError('Informe o nome da oficina.');
      return;
    }

    const existing = repairShops.find(
      (s) => s.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (existing) {
      onChange(toWorkshopIndication(existing));
      resetForm();
      return;
    }

    const created: RepairShop = {
      id: `shop-${Date.now()}`,
      name: trimmedName,
      cnpj: newCnpj.trim() || undefined,
      city: newCity.trim(),
      phone: newPhone.trim(),
      email: newEmail.trim(),
      insurers:
        linkInsurer && insurer?.trim() && insurer.trim() !== 'A definir'
          ? [insurer.trim()]
          : [],
    };

    onQuickCreateShop?.(created);
    onChange(toWorkshopIndication(created));
    resetForm();
  };

  const formatOptionLabel = (shop: RepairShop) => {
    const parts = [shop.name, shop.city ? `— ${shop.city}` : '', shop.phone ? `(${shop.phone})` : '']
      .filter(Boolean)
      .join(' ');
    return parts;
  };

  const inputPad = compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
          <Wrench className="w-3 h-3 text-slate-400 shrink-0" />
          <span>{label}</span>
        </label>
        {showSameAsShortcut && sameAsWorkshop && (
          <button
            type="button"
            onClick={() => onChange({ ...sameAsWorkshop })}
            className="text-[11px] font-medium text-blue-700 hover:text-blue-800 transition whitespace-nowrap shrink-0"
          >
            {sameAsLabel}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <select
          value={value?.shopId ?? ''}
          onChange={(e) => handleSelectChange(e.target.value)}
          className={`flex-1 min-w-0 ${inputPad} border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600`}
        >
          <option value="">Selecionar oficina cadastrada (opcional)...</option>
          {isLegacyUnlisted && value && (
            <option value={value.shopId}>{value.shopName}</option>
          )}
          {matchedShops.length > 0 ? (
            <>
              <optgroup label={`Credenciadas / ${insurer}`}>
                {matchedShops.map((shop) => (
                  <option key={shop.id} value={shop.id}>
                    {formatOptionLabel(shop)}
                  </option>
                ))}
              </optgroup>
              {otherShops.length > 0 && (
                <optgroup label="Outras oficinas cadastradas">
                  {otherShops.map((shop) => (
                    <option key={shop.id} value={shop.id}>
                      {formatOptionLabel(shop)}
                    </option>
                  ))}
                </optgroup>
              )}
            </>
          ) : (
            otherShops.map((shop) => (
              <option key={shop.id} value={shop.id}>
                {formatOptionLabel(shop)}
              </option>
            ))
          )}
        </select>

        {onQuickCreateShop && (
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setAddingNew((prev) => !prev);
            }}
            title={addingNew ? 'Fechar cadastro rápido' : 'Cadastrar nova oficina'}
            aria-label={addingNew ? 'Fechar cadastro rápido' : 'Cadastrar nova oficina'}
            className={`inline-flex items-center justify-center shrink-0 rounded-lg border transition ${
              compact ? 'w-8 h-8' : 'w-9 h-[38px]'
            } ${
              addingNew
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-500 hover:text-blue-700 hover:bg-blue-50/40'
            }`}
          >
            {addingNew ? <X className="w-3.5 h-3.5" /> : <Plus className="w-4 h-4" />}
          </button>
        )}
      </div>

      {effectiveMetaLine && !addingNew && (
        <p className="text-[11px] text-slate-500 truncate">{effectiveMetaLine}</p>
      )}

      {addingNew && (
        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-800">
              Nova Oficina (salva no cadastro do sistema)
            </span>
            <button
              type="button"
              onClick={resetForm}
              className="text-[11px] text-slate-500 hover:text-slate-800 whitespace-nowrap"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="sm:col-span-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Nome da oficina *"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
              />
            </div>
            <input
              type="text"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              placeholder="Cidade / UF"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
            <input
              type="text"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Telefone / WhatsApp"
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="E-mail da oficina (opcional)"
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
            <input
              type="text"
              value={newCnpj}
              onChange={(e) => setNewCnpj(e.target.value)}
              placeholder="CNPJ (opcional)"
              className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            {insurer?.trim() && insurer.trim() !== 'A definir' ? (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={linkInsurer}
                  onChange={(e) => setLinkInsurer(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>Vincular à seguradora {insurer}</span>
              </label>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={handleCreateSubmit}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md transition whitespace-nowrap shrink-0"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Salvar e selecionar</span>
            </button>
          </div>

          {formError && <p className="text-[11px] text-red-700 font-medium">{formError}</p>}
        </div>
      )}
    </div>
  );
};
