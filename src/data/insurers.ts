import type { PolicyType } from '../types/claims';

export interface InsurerCatalogItem {
  id: string;
  name: string;
  shortCode: string;
  category: 'Seguradora' | 'Parceiro';
  defaultEmail: string;
  typicalTypes: PolicyType[];
  accentBg: string;
  cnpj?: string;
  productsSummary?: string;
}

export const DEFAULT_CLAIM_OPENING_EMAIL = 'avisodesinistro@santiniseguros.com.br';

export const DILAMAR_INSURERS: InsurerCatalogItem[] = [
  { id: 'ins-porto', name: 'Porto Seguro', shortCode: 'PS', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'], accentBg: '#0057B8' },
  { id: 'ins-azul', name: 'Azul Seguros', shortCode: 'AZ', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial'], accentBg: '#0284C7' },
  { id: 'ins-tokio', name: 'Tokio Marine', shortCode: 'TM', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'], accentBg: '#047857' },
  { id: 'ins-bradesco', name: 'Bradesco Seguros', shortCode: 'BR', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'], accentBg: '#B91C1C' },
  { id: 'ins-hdi', name: 'HDI Seguros', shortCode: 'HDI', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial'], accentBg: '#15803D' },
  { id: 'ins-mapfre', name: 'Mapfre', shortCode: 'MAP', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'], accentBg: '#DC2626' },
  { id: 'ins-allianz', name: 'Allianz', shortCode: 'ALZ', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial'], accentBg: '#1D4ED8' },
  {
    id: 'ins-allseg',
    name: 'Allseg Seguradora',
    shortCode: 'ALL',
    category: 'Seguradora',
    defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL,
    typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'],
    accentBg: '#0F4C81',
    cnpj: '67.865.360/0001-27',
    productsSummary:
      'Vida e AP, Auto, Residencial, Empresarial, Seguro Garantia (Contratual/Judicial), Fiança Locatícia, RCO/RC Profissional, RETA Drone, Prestamista e Viagem',
  },
  { id: 'ins-zurich', name: 'Zurich', shortCode: 'ZUR', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'], accentBg: '#1E40AF' },
  { id: 'ins-suhai', name: 'Suhai Seguradora', shortCode: 'SUH', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto'], accentBg: '#0F766E' },
  { id: 'ins-sancor', name: 'Sancor Seguros', shortCode: 'SAN', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'], accentBg: '#4338CA' },
  { id: 'ins-sompo', name: 'Sompo Seguros', shortCode: 'SOM', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Empresarial'], accentBg: '#991B1B' },
  { id: 'ins-mitsui', name: 'Mitsui Sumitomo', shortCode: 'MS', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial'], accentBg: '#1E3A8A' },
  { id: 'ins-sura', name: 'Seguros Sura', shortCode: 'SUR', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Empresarial', 'Vida'], accentBg: '#0369A1' },
  { id: 'ins-alfa', name: 'Alfa Seguradora', shortCode: 'ALF', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Vida'], accentBg: '#334155' },
  { id: 'ins-axa', name: 'AXA Seguros', shortCode: 'AXA', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial', 'Vida'], accentBg: '#1E3A8A' },
  { id: 'ins-chubb', name: 'Chubb', shortCode: 'CHB', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Residencial', 'Empresarial', 'Vida'], accentBg: '#0F172A' },
  { id: 'ins-aig', name: 'AIG Seguros', shortCode: 'AIG', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial', 'Vida'], accentBg: '#0369A1' },
  { id: 'ins-ezze', name: 'Ezze Seguros', shortCode: 'EZZ', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial', 'Vida'], accentBg: '#6D28D9' },
  { id: 'ins-pottencial', name: 'Pottencial Seguradora', shortCode: 'POT', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Residencial', 'Empresarial'], accentBg: '#0F766E' },
  { id: 'ins-junto', name: 'Junto Seguros', shortCode: 'JNT', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#0284C7' },
  { id: 'ins-berkley', name: 'Berkley', shortCode: 'BRK', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#166534' },
  { id: 'ins-argo', name: 'Argo Seguros', shortCode: 'ARG', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#B45309' },
  { id: 'ins-ff', name: 'FF Seguros (Fairfax)', shortCode: 'FF', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#1E293B' },
  { id: 'ins-fator', name: 'Fator Seguradora', shortCode: 'FAT', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#334155' },
  { id: 'ins-essor', name: 'Essor Seguros', shortCode: 'ESS', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial', 'Auto'], accentBg: '#15803D' },
  { id: 'ins-excelsior', name: 'Excelsior Seguros', shortCode: 'EXC', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial', 'Empresarial'], accentBg: '#1D4ED8' },
  { id: 'ins-gente', name: 'Gente Seguradora', shortCode: 'GNT', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Vida'], accentBg: '#0369A1' },
  { id: 'ins-swissre', name: 'Swiss Re', shortCode: 'SR', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#334155' },
  { id: 'ins-icatu', name: 'Icatu Seguros', shortCode: 'ICA', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#0369A1' },
  { id: 'ins-mag', name: 'MAG Seguros (Mongeral)', shortCode: 'MAG', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#0284C7' },
  { id: 'ins-metlife', name: 'MetLife', shortCode: 'MET', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#1D4ED8' },
  { id: 'ins-prudential', name: 'Prudential', shortCode: 'PRU', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#0F172A' },
  { id: 'ins-capemisa', name: 'Capemisa', shortCode: 'CAP', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#1E40AF' },
  { id: 'ins-centauro', name: 'Centauro-ON', shortCode: 'CNT', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#475569' },
  { id: 'ins-mbm', name: 'MBM Seguradora', shortCode: 'MBM', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida', 'Residencial'], accentBg: '#1E3A8A' },
  { id: 'ins-americanlife', name: 'American Life', shortCode: 'AML', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#B91C1C' },
  { id: 'ins-aruana', name: 'Aruana Seguradora', shortCode: 'ARU', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#0F766E' },
  { id: 'ins-previsul', name: 'Previsul', shortCode: 'PRV', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#1D4ED8' },
  { id: 'ins-investprev', name: 'Investprev / Korv', shortCode: 'INV', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#334155' },
  { id: 'ins-unimed', name: 'Seguros Unimed', shortCode: 'UNI', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida', 'Residencial'], accentBg: '#15803D' },
  { id: 'ins-affinity', name: 'Affinity Seguro Viagem', shortCode: 'AFF', category: 'Seguradora', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Vida'], accentBg: '#0284C7' },

  // Parceiros listados na página da Dilamar Seguros
  { id: 'par-delta', name: 'Delta Global', shortCode: 'DLT', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto'], accentBg: '#0F172A' },
  { id: 'par-itau-consorcio', name: 'Itaú Consórcio', shortCode: 'ITAU', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial'], accentBg: '#EA580C' },
  { id: 'par-embracon', name: 'Embracon Consórcio', shortCode: 'EMB', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial'], accentBg: '#B91C1C' },
  { id: 'par-sponchiado', name: 'Sponchiado Consórcios', shortCode: 'SPN', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial'], accentBg: '#1E40AF' },
  { id: 'par-santarita', name: 'Santa Rita', shortCode: 'SRT', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Auto', 'Residencial'], accentBg: '#047857' },
  { id: 'par-exclusiva', name: 'Exclusiva', shortCode: 'EXC', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#334155' },
  { id: 'par-essor-agro', name: 'Essor AgroBrasil', shortCode: 'AGRO', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#166534' },
  { id: 'par-livonius', name: 'Livonius', shortCode: 'LIV', category: 'Parceiro', defaultEmail: DEFAULT_CLAIM_OPENING_EMAIL, typicalTypes: ['Empresarial'], accentBg: '#475569' },
];

export const ALL_INSURER_NAMES: string[] = DILAMAR_INSURERS.filter(
  (i) => i.category === 'Seguradora'
)
  .map((i) => i.name)
  .sort((a, b) => a.localeCompare(b, 'pt-BR'));
