import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Edit3, RotateCcw, Check, X, Search, ExternalLink, Mail } from 'lucide-react';
import {
  COVERAGES_BY_TYPE,
  type AutoDeclarationProfile,
  type BoletoStatus,
  type ClientRecord,
  type EmlPatternConfig,
  type FlowQuestionsConfig,
  type InsurerRule,
  type PdfFormTemplate,
  type PolicyType,
  type PolicyTypeDefinition,
  type RepairShop,
  type WorkflowAutomationConfig,
  type WorkflowTemplateKey,
} from '../types/claims';
import {
  BUILT_IN_POLICY_TYPE_DEFINITIONS,
  formatDateBR,
  getAllPolicyTypeNames,
  getDefaultCoveragesForPolicyType,
  isPolicyExpired,
  normalizePolicyTypeKey,
} from '../utils/storage';
import { BoletoStatusBadge } from './StatusText';
import {
  ALL_INSURER_NAMES,
  DEFAULT_CLAIM_OPENING_EMAIL,
  DILAMAR_INSURERS,
  type InsurerCatalogItem,
} from '../data/insurers';
import { TemplateMapperView } from './TemplateMapperView';
import { EmailSettingsPanel } from './EmailSettingsPanel';
import { EmlSettingsPanel } from './EmlSettingsPanel';
import { FlowQuestionsSettingsPanel } from './FlowQuestionsSettingsPanel';
import { WorkflowSettingsPanel } from './WorkflowSettingsPanel';
import { AutoDeclarationSettingsPanel } from './AutoDeclarationSettingsPanel';
import { BUILT_IN_AUTO_DECLARATION_PROFILES } from '../utils/autoDeclaration';
import type { CorpMailConfig } from '../services/corporateMail';
import type { OutlookUserSession } from '../services/outlookMail';

export type AdminSection =
  | 'rules'
  | 'policy-types'
  | 'auto-declarations'
  | 'workflow-automation'
  | 'flow-questions'
  | 'emails'
  | 'eml-pattern'
  | 'templates'
  | 'catalog'
  | 'shops'
  | 'clients';

interface AdminConfigViewProps {
  initialSection?: AdminSection;
  initialSectionNonce?: number;
  rules: InsurerRule[];
  onSaveRules: (rules: InsurerRule[]) => void;
  policyTypes?: PolicyTypeDefinition[];
  onSavePolicyTypes?: (policyTypes: PolicyTypeDefinition[]) => void;
  shops: RepairShop[];
  onSaveShops: (shops: RepairShop[]) => void;
  clients: ClientRecord[];
  onSaveClients: (clients: ClientRecord[]) => void;
  onDeleteClient?: (clientId: string) => void;
  templates: PdfFormTemplate[];
  onSaveTemplates: (templates: PdfFormTemplate[]) => void;
  flowQuestionsConfig: FlowQuestionsConfig;
  onSaveFlowQuestionsConfig: (next: FlowQuestionsConfig) => void;
  workflowConfig: WorkflowAutomationConfig;
  onSaveWorkflowConfig: (next: WorkflowAutomationConfig) => void;
  emlConfig: EmlPatternConfig;
  onSaveEmlConfig: (next: EmlPatternConfig) => void;
  autoDeclarationProfiles?: AutoDeclarationProfile[];
  onSaveAutoDeclarationProfiles?: (next: AutoDeclarationProfile[]) => void;
  onResetDefaults: () => void;
  corpMailConfig: CorpMailConfig | null;
  onCorpMailConfigChange: (next: CorpMailConfig) => void;
  workspaceUserEmail: string | null;
  workspaceToken: string | null;
  outlookSession: OutlookUserSession | null;
  onSignInWorkspace: () => Promise<string | null>;
  onSignOutWorkspace: () => void;
  onSignInOutlook: () => Promise<OutlookUserSession | null>;
  onSignOutOutlook: () => void;
  onNotify: (msg: string) => void;
}

export function AdminConfigView({
  initialSection,
  initialSectionNonce,
  rules,
  onSaveRules,
  policyTypes,
  onSavePolicyTypes,
  shops,
  onSaveShops,
  clients,
  onSaveClients,
  onDeleteClient,
  templates,
  onSaveTemplates,
  flowQuestionsConfig,
  onSaveFlowQuestionsConfig,
  workflowConfig,
  onSaveWorkflowConfig,
  emlConfig,
  onSaveEmlConfig,
  autoDeclarationProfiles,
  onSaveAutoDeclarationProfiles,
  onResetDefaults,
  corpMailConfig,
  onCorpMailConfigChange,
  workspaceUserEmail,
  workspaceToken,
  outlookSession,
  onSignInWorkspace,
  onSignOutWorkspace,
  onSignInOutlook,
  onSignOutOutlook,
  onNotify,
}: AdminConfigViewProps) {
  const resolvedPolicyTypes = policyTypes ?? BUILT_IN_POLICY_TYPE_DEFINITIONS;
  const resolvedAutoProfiles =
    autoDeclarationProfiles && autoDeclarationProfiles.length > 0
      ? autoDeclarationProfiles
      : BUILT_IN_AUTO_DECLARATION_PROFILES;
  const policyTypeOptions = useMemo(
    () => getAllPolicyTypeNames(resolvedPolicyTypes),
    [resolvedPolicyTypes]
  );
  const [section, setSection] = useState<AdminSection>(initialSection ?? 'rules');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFilter, setCatalogFilter] = useState<'Todos' | 'Seguradora' | 'Parceiro'>('Todos');

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection);
    }
  }, [initialSection, initialSectionNonce]);

  // Rule Form State
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleInsurer, setRuleInsurer] = useState('Porto Seguro');
  const [ruleType, setRuleType] = useState<PolicyType>('Auto');
  const [ruleApplyToAllCoverages, setRuleApplyToAllCoverages] = useState(false);
  const [ruleCoverage, setRuleCoverage] = useState(COVERAGES_BY_TYPE.Auto[0]);
  const [ruleCustomCoveragesText, setRuleCustomCoveragesText] = useState('');
  const [ruleSlaDays, setRuleSlaDays] = useState(5);
  const [ruleFormName, setRuleFormName] = useState('');
  const [ruleEmail, setRuleEmail] = useState(DEFAULT_CLAIM_OPENING_EMAIL);
  const [ruleChecklistText, setRuleChecklistText] = useState('');

  // Policy Type Form State
  const [editingPolicyTypeId, setEditingPolicyTypeId] = useState<string | null>(null);
  const [ptName, setPtName] = useState('');
  const [ptWorkflowKey, setPtWorkflowKey] = useState<WorkflowTemplateKey>('generico');
  const [ptCoveragesText, setPtCoveragesText] = useState('');

  // Shop Form State
  const [editingShopId, setEditingShopId] = useState<string | null>(null);
  const [shopName, setShopName] = useState('');
  const [shopCnpj, setShopCnpj] = useState('');
  const [shopCity, setShopCity] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopEmail, setShopEmail] = useState('');
  const [shopInsurersText, setShopInsurersText] = useState('');

  // Client Quick Add State
  const [cliName, setCliName] = useState('');
  const [cliDoc, setCliDoc] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliBoleto, setCliBoleto] = useState<BoletoStatus>('Pago');
  const [cliInsurer, setCliInsurer] = useState('Porto Seguro');
  const [cliType, setCliType] = useState<PolicyType>('Auto');
  const [cliPolicyNo, setCliPolicyNo] = useState('');
  const [cliVigStart, setCliVigStart] = useState('2026-01-01');
  const [cliVigEnd, setCliVigEnd] = useState('2027-01-01');
  const [cliPlate, setCliPlate] = useState('');
  const [cliVehicleModel, setCliVehicleModel] = useState('');
  const [cliDeclProfileId, setCliDeclProfileId] = useState('');

  const ruleCoverageSuggestions = useMemo(
    () => getDefaultCoveragesForPolicyType(ruleType, resolvedPolicyTypes),
    [ruleType, resolvedPolicyTypes]
  );

  const resetPolicyTypeForm = () => {
    setEditingPolicyTypeId(null);
    setPtName('');
    setPtWorkflowKey('generico');
    setPtCoveragesText('');
  };

  const handleEditPolicyType = (pt: PolicyTypeDefinition) => {
    setEditingPolicyTypeId(pt.id);
    setPtName(pt.name);
    setPtWorkflowKey(pt.workflowTemplateKey);
    setPtCoveragesText(pt.defaultCoverages.join('\n'));
  };

  const handleSubmitPolicyType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSavePolicyTypes) return;
    const trimmedName = ptName.trim();
    if (!trimmedName) {
      onNotify('Informe o nome do Tipo de Apólice.');
      return;
    }
    const norm = normalizePolicyTypeKey(trimmedName);
    const duplicate = resolvedPolicyTypes.find(
      (pt) => normalizePolicyTypeKey(pt.name) === norm && pt.id !== editingPolicyTypeId
    );
    if (duplicate) {
      onNotify(`Já existe o tipo de apólice "${duplicate.name}".`);
      return;
    }
    const parsedCoverages = Array.from(
      new Set(
        ptCoveragesText
          .split(/\n|;/)
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );

    if (editingPolicyTypeId) {
      const target = resolvedPolicyTypes.find((p) => p.id === editingPolicyTypeId);
      const nextList = resolvedPolicyTypes.map((p) =>
        p.id === editingPolicyTypeId
          ? {
              ...p,
              name: target?.isBuiltIn ? p.name : trimmedName,
              workflowTemplateKey: target?.isBuiltIn ? p.workflowTemplateKey : ptWorkflowKey,
              defaultCoverages:
                parsedCoverages.length > 0 ? parsedCoverages : ['Cobertura Geral'],
            }
          : p
      );
      onSavePolicyTypes(nextList);
      onNotify(`Tipo de apólice "${target?.isBuiltIn ? target.name : trimmedName}" atualizado.`);
    } else {
      const created: PolicyTypeDefinition = {
        id: `pt-${Date.now()}`,
        name: trimmedName,
        workflowTemplateKey: ptWorkflowKey,
        defaultCoverages: parsedCoverages.length > 0 ? parsedCoverages : ['Cobertura Geral'],
        isBuiltIn: false,
      };
      onSavePolicyTypes([...resolvedPolicyTypes, created]);
      onNotify(`Tipo de apólice "${created.name}" cadastrado.`);
    }
    resetPolicyTypeForm();
  };

  const resetRuleForm = () => {
    setEditingRuleId(null);
    setRuleInsurer('Porto Seguro');
    setRuleType('Auto');
    setRuleApplyToAllCoverages(false);
    setRuleCoverage(COVERAGES_BY_TYPE.Auto[0]);
    setRuleCustomCoveragesText('');
    setRuleSlaDays(5);
    setRuleFormName('');
    setRuleEmail(DEFAULT_CLAIM_OPENING_EMAIL);
    setRuleChecklistText('');
  };

  const handleEditRule = (r: InsurerRule) => {
    setEditingRuleId(r.id);
    setRuleInsurer(r.insurer);
    setRuleType(r.policyType);
    setRuleApplyToAllCoverages(Boolean(r.applyToAllCoverages));
    setRuleCoverage(r.coverage);
    setRuleCustomCoveragesText((r.customCoverages ?? []).join('\n'));
    setRuleSlaDays(r.slaDays);
    setRuleFormName(r.formName);
    setRuleEmail(r.insurerEmail);
    setRuleChecklistText(r.checklist.join('\n'));
  };

  const handleSubmitRule = (e: React.FormEvent) => {
    e.preventDefault();
    const checklist = ruleChecklistText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const customCoverages = Array.from(
      new Set(
        ruleCustomCoveragesText
          .split(/\n|;/)
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );
    const effectiveCoverage = ruleApplyToAllCoverages
      ? ruleCoverage.trim() || 'Todas as coberturas'
      : ruleCoverage.trim();
    if (!ruleInsurer.trim() || !effectiveCoverage || checklist.length === 0) return;

    if (editingRuleId) {
      onSaveRules(
        rules.map((r) =>
          r.id === editingRuleId
            ? {
                ...r,
                insurer: ruleInsurer.trim(),
                policyType: ruleType,
                coverage: effectiveCoverage,
                applyToAllCoverages: ruleApplyToAllCoverages,
                customCoverages: customCoverages.length > 0 ? customCoverages : undefined,
                slaDays: Math.max(1, Number(ruleSlaDays) || 5),
                formName: ruleFormName.trim() || `Formulário ${ruleInsurer}`,
                insurerEmail: ruleEmail.trim() || DEFAULT_CLAIM_OPENING_EMAIL,
                checklist,
              }
            : r
        )
      );
      onNotify(`Regra "${ruleInsurer.trim()} · ${ruleType}" atualizada.`);
    } else {
      const newRule: InsurerRule = {
        id: `rule-${Date.now()}`,
        insurer: ruleInsurer.trim(),
        policyType: ruleType,
        coverage: effectiveCoverage,
        applyToAllCoverages: ruleApplyToAllCoverages,
        customCoverages: customCoverages.length > 0 ? customCoverages : undefined,
        slaDays: Math.max(1, Number(ruleSlaDays) || 5),
        formName: ruleFormName.trim() || `Formulário ${ruleInsurer}`,
        insurerEmail: ruleEmail.trim() || DEFAULT_CLAIM_OPENING_EMAIL,
        checklist,
      };
      onSaveRules([newRule, ...rules]);
      onNotify(`Regra "${ruleInsurer.trim()} · ${ruleType}" cadastrada.`);
    }
    resetRuleForm();
  };

  const resetShopForm = () => {
    setEditingShopId(null);
    setShopName('');
    setShopCnpj('');
    setShopCity('');
    setShopPhone('');
    setShopEmail('');
    setShopInsurersText('');
  };

  const handleEditShop = (shop: RepairShop) => {
    setEditingShopId(shop.id);
    setShopName(shop.name);
    setShopCnpj(shop.cnpj ?? '');
    setShopCity(shop.city ?? '');
    setShopPhone(shop.phone ?? '');
    setShopEmail(shop.email ?? '');
    setShopInsurersText(shop.insurers.join(', '));
  };

  const handleAddShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) return;
    const parsedInsurers = shopInsurersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingShopId) {
      onSaveShops(
        shops.map((s) =>
          s.id === editingShopId
            ? {
                ...s,
                name: shopName.trim(),
                cnpj: shopCnpj.trim() || undefined,
                city: shopCity.trim(),
                phone: shopPhone.trim(),
                email: shopEmail.trim(),
                insurers: parsedInsurers,
              }
            : s
        )
      );
      onNotify(`Oficina "${shopName.trim()}" atualizada.`);
    } else {
      const newShop: RepairShop = {
        id: `shop-${Date.now()}`,
        name: shopName.trim(),
        cnpj: shopCnpj.trim() || undefined,
        city: shopCity.trim(),
        phone: shopPhone.trim(),
        email: shopEmail.trim(),
        insurers: parsedInsurers,
      };
      onSaveShops([...shops, newShop]);
      onNotify(`Oficina "${shopName.trim()}" cadastrada.`);
    }
    resetShopForm();
  };

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliName.trim()) return;
    const newClient: ClientRecord = {
      id: `cli-${Date.now()}`,
      name: cliName.trim(),
      phone: cliPhone.trim() || '(46) 99000-0000',
      email: '',
      documentId: cliDoc.trim() || '000.000.000-00',
      boletoStatus: cliBoleto,
      policies: [
        {
          id: `pol-${Date.now()}`,
          insurer: cliInsurer.trim(),
          policyNumber: cliPolicyNo.trim() || `AP-${Math.floor(10000 + Math.random() * 90000)}`,
          type: cliType,
          vigenciaStart: cliVigStart,
          vigenciaEnd: cliVigEnd,
          plate: cliType === 'Auto' ? cliPlate.toUpperCase() || undefined : undefined,
          vehicleModel: cliType === 'Auto' ? cliVehicleModel.trim() || undefined : undefined,
          declarationProfileId:
            cliType === 'Auto' && cliDeclProfileId ? cliDeclProfileId : undefined,
        },
      ],
    };
    onSaveClients([newClient, ...clients]);
    setCliName('');
    setCliDoc('');
    setCliPhone('');
    setCliPolicyNo('');
    setCliPlate('');
    setCliVehicleModel('');
    setCliDeclProfileId('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Section Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
          <button
            type="button"
            onClick={() => setSection('rules')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'rules' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Regras por Seguradora ({rules.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('policy-types')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'policy-types' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Tipos de Apólice ({resolvedPolicyTypes.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('auto-declarations')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'auto-declarations'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Declaração Auto ({resolvedAutoProfiles.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('workflow-automation')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'workflow-automation'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Fluxos &amp; Prazos
          </button>
          <button
            type="button"
            onClick={() => setSection('flow-questions')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'flow-questions' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Perguntas do Flow
          </button>
          <button
            type="button"
            onClick={() => setSection('emails')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'emails' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-blue-700" />
            <span>Contas de E-mail (Outlook 2019 / IMAP)</span>
            {corpMailConfig?.configured && (
              <span className="text-[10px] font-semibold text-emerald-700">· Ativo</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSection('eml-pattern')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'eml-pattern' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-slate-700" />
            <span>Padrão E-mail (.eml)</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('templates')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'templates' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Modelos PDF Oficiais ({templates.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('catalog')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'catalog' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Catálogo Seguradoras ({DILAMAR_INSURERS.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('shops')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'shops' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Oficinas Auto ({shops.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('clients')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              section === 'clients' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Carteira de Teste ({clients.length})
          </button>
        </div>

        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 self-start md:self-auto whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restaurar dados iniciais</span>
        </button>
      </div>

      {/* Shared Datalist with all 41+ Dilamar insurers */}
      <datalist id="dilamar-insurer-suggestions">
        {ALL_INSURER_NAMES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>

      {section === 'workflow-automation' && (
        <WorkflowSettingsPanel
          config={workflowConfig}
          onSave={onSaveWorkflowConfig}
          onNotify={onNotify}
        />
      )}

      {section === 'auto-declarations' && (
        <AutoDeclarationSettingsPanel
          profiles={resolvedAutoProfiles}
          onSaveProfiles={(next) => {
            onSaveAutoDeclarationProfiles?.(next);
            onNotify('Perfis de Declaração Auto atualizados.');
          }}
        />
      )}

      {section === 'policy-types' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitPolicyType}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900">
                {editingPolicyTypeId ? 'Editar Tipo de Apólice' : 'Novo Tipo de Apólice'}
              </h2>
              {editingPolicyTypeId && (
                <button
                  type="button"
                  onClick={resetPolicyTypeForm}
                  className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do Tipo / Ramo
              </label>
              <input
                type="text"
                required
                disabled={Boolean(
                  editingPolicyTypeId &&
                    resolvedPolicyTypes.find((p) => p.id === editingPolicyTypeId)?.isBuiltIn
                )}
                value={ptName}
                onChange={(e) => setPtName(e.target.value)}
                placeholder="Ex: Condomínio, Transportes, Frota, Riscos Diversos"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md disabled:bg-slate-50 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fluxo base de prazos na Agenda
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    { key: 'generico', label: 'Genérico' },
                    { key: 'residencial', label: 'Residencial' },
                    { key: 'auto', label: 'Auto' },
                  ] as const
                ).map((item) => {
                  const locked = Boolean(
                    editingPolicyTypeId &&
                      resolvedPolicyTypes.find((p) => p.id === editingPolicyTypeId)?.isBuiltIn
                  );
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={locked}
                      onClick={() => setPtWorkflowKey(item.key)}
                      className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap disabled:opacity-70 ${
                        ptWorkflowKey === item.key
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Define o modelo de etapas automáticas ao avisar o sinistro à seguradora.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Coberturas padrão deste tipo (1 por linha)
              </label>
              <textarea
                rows={5}
                value={ptCoveragesText}
                onChange={(e) => setPtCoveragesText(e.target.value)}
                placeholder={'Danos Elétricos\nIncêndio / Explosão\nResponsabilidade Civil'}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
              />
            </div>

            <button
              type="submit"
              disabled={!onSavePolicyTypes}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-md disabled:opacity-50"
            >
              {editingPolicyTypeId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {editingPolicyTypeId ? 'Salvar Tipo de Apólice' : 'Cadastrar Tipo de Apólice'}
              </span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Tipos de Apólice Disponíveis na Abertura
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {resolvedPolicyTypes.length} tipos
              </span>
            </div>

            {resolvedPolicyTypes.map((pt) => {
              const workflowLabel =
                pt.workflowTemplateKey === 'auto'
                  ? 'Fluxo Auto'
                  : pt.workflowTemplateKey === 'residencial'
                  ? 'Fluxo Residencial'
                  : 'Fluxo Genérico';
              return (
                <div key={pt.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{pt.name}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs font-medium text-blue-700">{workflowLabel}</span>
                      <span className="text-xs text-slate-400">·</span>
                      <span className="text-xs text-slate-500">
                        {pt.isBuiltIn ? 'Padrão do sistema' : 'Personalizado'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {pt.defaultCoverages.length} cobertura(s):{' '}
                      {pt.defaultCoverages.join(' · ') || 'Cobertura Geral'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditPolicyType(pt)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                      title="Editar tipo de apólice"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {!pt.isBuiltIn && onSavePolicyTypes && (
                      <button
                        type="button"
                        onClick={() => {
                          onSavePolicyTypes(resolvedPolicyTypes.filter((item) => item.id !== pt.id));
                          if (editingPolicyTypeId === pt.id) resetPolicyTypeForm();
                          onNotify(`Tipo de apólice "${pt.name}" removido.`);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                        title="Remover tipo personalizado"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {section === 'flow-questions' && (
        <FlowQuestionsSettingsPanel
          config={flowQuestionsConfig}
          onSaveConfig={onSaveFlowQuestionsConfig}
          onNotify={onNotify}
        />
      )}

      {section === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Rule Form */}
          <form
            onSubmit={handleSubmitRule}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-semibold text-base text-slate-900">
                {editingRuleId ? 'Editar Regra' : 'Nova Regra de Sinistro'}
              </h2>
              {editingRuleId && (
                <button
                  type="button"
                  onClick={resetRuleForm}
                  className="text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Seguradora</label>
                <input
                  type="text"
                  required
                  list="dilamar-insurer-suggestions"
                  value={ruleInsurer}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRuleInsurer(val);
                    const match = DILAMAR_INSURERS.find(
                      (i) => i.name.toLowerCase() === val.toLowerCase()
                    );
                    if (match && !editingRuleId) {
                      setRuleEmail(match.defaultEmail);
                    }
                  }}
                  placeholder="Ex: Porto Seguro"
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tipo de Apólice
                </label>
                <select
                  value={ruleType}
                  onChange={(e) => {
                    const nextType = e.target.value as PolicyType;
                    setRuleType(nextType);
                    const nextCoverages = getDefaultCoveragesForPolicyType(
                      nextType,
                      resolvedPolicyTypes
                    );
                    setRuleCoverage(nextCoverages[0] ?? 'Outra cobertura');
                  }}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
                >
                  {policyTypeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ruleApplyToAllCoverages}
                  onChange={(e) => setRuleApplyToAllCoverages(e.target.checked)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>Aplicar como regra padrão para todas as coberturas deste tipo</span>
              </label>

              {!ruleApplyToAllCoverages && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cobertura específica (selecione ou digite)
                  </label>
                  <input
                    type="text"
                    required={!ruleApplyToAllCoverages}
                    list="coverage-suggestions"
                    value={ruleCoverage}
                    onChange={(e) => setRuleCoverage(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                  />
                  <datalist id="coverage-suggestions">
                    {ruleCoverageSuggestions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Coberturas sugeridas nesta Seguradora + Tipo (opcional, 1 por linha)
              </label>
              <textarea
                rows={2}
                value={ruleCustomCoveragesText}
                onChange={(e) => setRuleCustomCoveragesText(e.target.value)}
                placeholder={'Deixe em branco para usar as coberturas padrão do tipo'}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-md"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Prazo de Acompanhamento (dias)
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  required
                  value={ruleSlaDays}
                  onChange={(e) => setRuleSlaDays(Number(e.target.value))}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  E-mail de Abertura (padrão matriz)
                </label>
                <input
                  type="email"
                  value={ruleEmail}
                  onChange={(e) => setRuleEmail(e.target.value)}
                  placeholder={DEFAULT_CLAIM_OPENING_EMAIL}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome / Modelo do Formulário da Seguradora
              </label>
              <input
                type="text"
                required
                value={ruleFormName}
                onChange={(e) => setRuleFormName(e.target.value)}
                placeholder="Ex: Aviso de Sinistro Porto Auto (Mod. PS-204)"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Checklist de Documentos (1 item por linha)
              </label>
              <textarea
                rows={5}
                required
                value={ruleChecklistText}
                onChange={(e) => setRuleChecklistText(e.target.value)}
                placeholder={'CNH do condutor\nCRLV do veículo\nBoletim de Ocorrência\nFotos dos danos'}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-md"
            >
              {editingRuleId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{editingRuleId ? 'Salvar Alterações' : 'Cadastrar Regra'}</span>
            </button>
          </form>

          {/* Rules List */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Regras Configuradas por Seguradora
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {rules.length} regras
              </span>
            </div>

            {rules.map((rule) => (
              <div key={rule.id} className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{rule.insurer}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-medium text-slate-700">{rule.policyType}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-medium text-blue-700">
                      {rule.applyToAllCoverages
                        ? 'Todas as coberturas (padrão do tipo)'
                        : rule.coverage}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Formulário: <strong>{rule.formName}</strong> · Prazo SLA:{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {rule.slaDays} dias
                    </span>{' '}
                    · E-mail: <span className="font-mono text-slate-700">{rule.insurerEmail}</span>
                  </p>
                  {rule.customCoverages && rule.customCoverages.length > 0 && (
                    <p className="text-xs text-slate-500">
                      Coberturas personalizadas: {rule.customCoverages.join(' · ')}
                    </p>
                  )}
                  <p className="text-xs text-slate-500">
                    {rule.checklist.length} documentos obrigatórios: {rule.checklist.join(' · ')}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditRule(rule)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                    title="Editar regra"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSaveRules(rules.filter((r) => r.id !== rule.id))}
                    className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                    title="Remover regra"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'shops' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddShop}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-semibold text-base text-slate-900">
                {editingShopId ? 'Editar Oficina Cadastrada' : 'Cadastrar Oficina Credenciada (Auto)'}
              </h2>
              {editingShopId && (
                <button
                  type="button"
                  onClick={resetShopForm}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome da Oficina
              </label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Ex: Gudoski Reparação Automotiva"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">CNPJ</label>
              <input
                type="text"
                value={shopCnpj}
                onChange={(e) => setShopCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cidade / UF</label>
                <input
                  type="text"
                  value={shopCity}
                  onChange={(e) => setShopCity(e.target.value)}
                  placeholder="Dois Vizinhos – PR"
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Telefone</label>
                <input
                  type="text"
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  placeholder="(46) 3536-0000"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">E-mail</label>
              <input
                type="email"
                value={shopEmail}
                onChange={(e) => setShopEmail(e.target.value)}
                placeholder="contato@oficina.com.br"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Seguradoras Atendidas (separadas por vírgula)
              </label>
              <input
                type="text"
                value={shopInsurersText}
                onChange={(e) => setShopInsurersText(e.target.value)}
                placeholder="Ex: Porto Seguro, Tokio Marine, Mapfre"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-md"
            >
              {editingShopId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{editingShopId ? 'Salvar Alterações' : 'Adicionar Oficina'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Oficinas Cadastradas</h3>
              <span className="text-xs text-slate-500 font-mono">{shops.length} cadastradas</span>
            </div>
            {shops.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Nenhuma oficina cadastrada. Utilize o formulário ao lado para adicionar.
              </div>
            ) : (
              shops.map((shop) => (
                <div key={shop.id} className="p-4 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <h4 className="text-sm font-semibold text-slate-900">{shop.name}</h4>
                      {shop.cnpj && (
                        <span className="text-xs font-mono text-slate-600">
                          CNPJ {shop.cnpj}
                        </span>
                      )}
                    </div>
                    {(shop.city || shop.phone || shop.email) && (
                      <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        {shop.city && <span>{shop.city}</span>}
                        {shop.phone && (
                          <>
                            {shop.city && <span className="text-slate-300">·</span>}
                            <span className="font-mono">{shop.phone}</span>
                          </>
                        )}
                        {shop.email && (
                          <>
                            {(shop.city || shop.phone) && <span className="text-slate-300">·</span>}
                            <span>{shop.email}</span>
                          </>
                        )}
                      </p>
                    )}
                    {shop.insurers.length > 0 && (
                      <p className="text-xs text-slate-500 mt-0.5">
                        Credenciada: {shop.insurers.join(', ')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditShop(shop)}
                      className="p-1.5 text-slate-400 hover:text-slate-800 rounded"
                      title="Editar oficina"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingShopId === shop.id) resetShopForm();
                        onSaveShops(shops.filter((s) => s.id !== shop.id));
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                      title="Excluir oficina"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {section === 'clients' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddClient}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3"
          >
            <h2 className="font-display font-semibold text-base text-slate-900">
              Adicionar Cliente & Apólice de Teste
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nome Completo</label>
                <input
                  type="text"
                  required
                  value={cliName}
                  onChange={(e) => setCliName(e.target.value)}
                  placeholder="Nome do segurado"
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">CPF / CNPJ</label>
                <input
                  type="text"
                  value={cliDoc}
                  onChange={(e) => setCliDoc(e.target.value)}
                  placeholder="000.000.000-00"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
                <input
                  type="text"
                  value={cliPhone}
                  onChange={(e) => setCliPhone(e.target.value)}
                  placeholder="(46) 99999-9999"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Status Boleto
                </label>
                <select
                  value={cliBoleto}
                  onChange={(e) => setCliBoleto(e.target.value as BoletoStatus)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
                >
                  <option value="Pago">Pago</option>
                  <option value="Pendente">Pendente</option>
                  <option value="Não localizado">Não localizado</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Seguradora</label>
                <input
                  type="text"
                  list="dilamar-insurer-suggestions"
                  value={cliInsurer}
                  onChange={(e) => setCliInsurer(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Ramo</label>
                <select
                  value={cliType}
                  onChange={(e) => setCliType(e.target.value as PolicyType)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
                >
                  {policyTypeOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Início Vigência
                </label>
                <input
                  type="date"
                  value={cliVigStart}
                  onChange={(e) => setCliVigStart(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Fim Vigência
                </label>
                <input
                  type="date"
                  value={cliVigEnd}
                  onChange={(e) => setCliVigEnd(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
              </div>
            </div>
            {cliType === 'Auto' && (
              <div className="space-y-3 pt-1 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Marca / Modelo do Veículo
                    </label>
                    <input
                      type="text"
                      value={cliVehicleModel}
                      onChange={(e) => setCliVehicleModel(e.target.value)}
                      placeholder="Ex: VW T-Cross 2023"
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Placa</label>
                    <input
                      type="text"
                      value={cliPlate}
                      onChange={(e) => setCliPlate(e.target.value.toUpperCase())}
                      placeholder="XYZ1A23"
                      className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Perfil de Declaração Auto vinculado (opcional)
                  </label>
                  <select
                    value={cliDeclProfileId}
                    onChange={(e) => setCliDeclProfileId(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
                  >
                    <option value="">Automático (por seguradora / padrão)</option>
                    {resolvedAutoProfiles.map((prof) => (
                      <option key={prof.id} value={prof.id}>
                        {prof.name}
                        {prof.insurer ? ` — ${prof.insurer}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-md"
            >
              <Plus className="w-4 h-4" />
              <span>Cadastrar Cliente</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">Clientes Simulados</h3>
            </div>
            {clients.map((cli) => (
              <div key={cli.id} className="p-4 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-slate-900">{cli.name}</span>
                    <BoletoStatusBadge status={cli.boletoStatus} />
                  </div>
                  <p className="text-xs font-mono text-slate-500">
                    {cli.phone}
                    {cli.documentId ? ` · CPF/CNPJ ${cli.documentId}` : ''}
                  </p>
                  <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                    {cli.policies.map((p) => {
                      const expired = isPolicyExpired(p.vigenciaEnd);
                      const linkedProfile = p.declarationProfileId
                        ? resolvedAutoProfiles.find((pr) => pr.id === p.declarationProfileId)
                        : null;
                      return (
                        <p key={p.id}>
                          {p.insurer} · {p.type} ·{' '}
                          <span className="font-mono">{p.policyNumber}</span>
                          {p.vehicleModel ? ` · ${p.vehicleModel}` : ''}
                          {p.plate ? ` (${p.plate})` : ''} · Vigência até{' '}
                          <span
                            className={`font-mono ${
                              expired ? 'text-red-700 font-semibold' : 'text-slate-700'
                            }`}
                          >
                            {formatDateBR(p.vigenciaEnd)}
                            {expired ? ' (Vencida)' : ''}
                          </span>
                          {linkedProfile ? (
                            <span className="text-blue-700"> · Declaração: {linkedProfile.name}</span>
                          ) : null}
                        </p>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onDeleteClient
                      ? onDeleteClient(cli.id)
                      : onSaveClients(clients.filter((c) => c.id !== cli.id))
                  }
                  className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                  title="Remover cliente"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {section === 'catalog' && (() => {
        const insurerCount = DILAMAR_INSURERS.filter((i) => i.category === 'Seguradora').length;
        const partnerCount = DILAMAR_INSURERS.filter((i) => i.category === 'Parceiro').length;
        return (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Catálogo de Seguradoras e Parceiros (Dilamar Seguros)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {insurerCount} seguradoras e {partnerCount} parceiros mapeados · Clique em &ldquo;+
                Regra&rdquo; para personalizar prazo e checklist.
              </p>
            </div>
            <a
              href="https://dilamarseguros.com.br/seguradoras/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              <span>Página oficial</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Buscar seguradora, parceiro ou produto..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
              {(['Todos', 'Seguradora', 'Parceiro'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCatalogFilter(cat)}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    catalogFilter === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {cat === 'Todos'
                    ? `Todos (${DILAMAR_INSURERS.length})`
                    : cat === 'Seguradora'
                      ? `Seguradoras (${insurerCount})`
                      : `Parceiros (${partnerCount})`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-slate-200">
            {DILAMAR_INSURERS.filter((item: InsurerCatalogItem) => {
              if (catalogFilter !== 'Todos' && item.category !== catalogFilter) return false;
              const rawQ = catalogSearch.trim().toLowerCase();
              if (!rawQ) return true;
              const compactQ = rawQ.replace(/\s+/g, '');
              const nameLower = item.name.toLowerCase();
              const nameCompact = nameLower.replace(/\s+/g, '');
              const summaryLower = (item.productsSummary ?? '').toLowerCase();
              return (
                nameLower.includes(rawQ) ||
                nameCompact.includes(compactQ) ||
                item.shortCode.toLowerCase().includes(compactQ) ||
                summaryLower.includes(rawQ)
              );
            }).map((item) => {
              const configuredCount = rules.filter(
                (r) => r.insurer.toLowerCase() === item.name.toLowerCase()
              ).length;
              return (
                <div
                  key={item.id}
                  className="bg-white p-4 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-md text-white font-mono text-[11px] font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: item.accentBg }}
                    >
                      {item.shortCode}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {item.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {item.category} · {item.typicalTypes.join(', ')}
                      </p>
                      {item.cnpj && (
                        <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                          CNPJ {item.cnpj}
                        </p>
                      )}
                      {item.productsSummary && (
                        <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                          {item.productsSummary}
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                        {item.defaultEmail}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-1 tabular-nums">
                        {configuredCount > 0
                          ? `${configuredCount} regra(s) configurada(s)`
                          : 'Usando checklist padrão'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextType = item.typicalTypes[0] ?? 'Auto';
                      const nextCoverages = getDefaultCoveragesForPolicyType(
                        nextType,
                        resolvedPolicyTypes
                      );
                      setEditingRuleId(null);
                      setRuleInsurer(item.name);
                      setRuleType(nextType);
                      setRuleApplyToAllCoverages(false);
                      setRuleCoverage(nextCoverages[0] ?? 'Outra cobertura');
                      setRuleCustomCoveragesText('');
                      setRuleEmail(item.defaultEmail);
                      setRuleFormName(`Formulário ${item.name}`);
                      setSection('rules');
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 whitespace-nowrap shrink-0"
                  >
                    + Regra
                  </button>
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}
      {section === 'templates' && (
        <TemplateMapperView
          templates={templates}
          policyTypes={resolvedPolicyTypes}
          onSaveTemplates={onSaveTemplates}
        />
      )}
      {section === 'emails' && (
        <EmailSettingsPanel
          corpConfig={corpMailConfig}
          onCorpConfigChange={onCorpMailConfigChange}
          workspaceUserEmail={workspaceUserEmail}
          workspaceToken={workspaceToken}
          outlookSession={outlookSession}
          onSignInWorkspace={onSignInWorkspace}
          onSignOutWorkspace={onSignOutWorkspace}
          onSignInOutlook={onSignInOutlook}
          onSignOutOutlook={onSignOutOutlook}
          onNotify={onNotify}
          onOpenEmlSettings={() => setSection('eml-pattern')}
        />
      )}
      {section === 'eml-pattern' && (
        <EmlSettingsPanel
          config={emlConfig}
          onSave={onSaveEmlConfig}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
