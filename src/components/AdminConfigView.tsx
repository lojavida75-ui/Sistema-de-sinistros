import { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, RotateCcw, Check, X, Search, ExternalLink, Mail } from 'lucide-react';
import {
  COVERAGES_BY_TYPE,
  POLICY_TYPES,
  type BoletoStatus,
  type ClientRecord,
  type FlowQuestionsConfig,
  type InsurerRule,
  type PdfFormTemplate,
  type PolicyType,
  type RepairShop,
  type WorkflowAutomationConfig,
} from '../types/claims';
import { formatDateBR, isPolicyExpired } from '../utils/storage';
import { BoletoStatusBadge } from './StatusText';
import {
  ALL_INSURER_NAMES,
  DEFAULT_CLAIM_OPENING_EMAIL,
  DILAMAR_INSURERS,
  type InsurerCatalogItem,
} from '../data/insurers';
import { TemplateMapperView } from './TemplateMapperView';
import { EmailSettingsPanel } from './EmailSettingsPanel';
import { FlowQuestionsSettingsPanel } from './FlowQuestionsSettingsPanel';
import { WorkflowSettingsPanel } from './WorkflowSettingsPanel';
import type { CorpMailConfig } from '../services/corporateMail';
import type { OutlookUserSession } from '../services/outlookMail';

export type AdminSection =
  | 'rules'
  | 'workflow-automation'
  | 'flow-questions'
  | 'emails'
  | 'templates'
  | 'catalog'
  | 'shops'
  | 'clients';

interface AdminConfigViewProps {
  initialSection?: AdminSection;
  initialSectionNonce?: number;
  rules: InsurerRule[];
  onSaveRules: (rules: InsurerRule[]) => void;
  shops: RepairShop[];
  onSaveShops: (shops: RepairShop[]) => void;
  clients: ClientRecord[];
  onSaveClients: (clients: ClientRecord[]) => void;
  templates: PdfFormTemplate[];
  onSaveTemplates: (templates: PdfFormTemplate[]) => void;
  flowQuestionsConfig: FlowQuestionsConfig;
  onSaveFlowQuestionsConfig: (next: FlowQuestionsConfig) => void;
  workflowConfig: WorkflowAutomationConfig;
  onSaveWorkflowConfig: (next: WorkflowAutomationConfig) => void;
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
  shops,
  onSaveShops,
  clients,
  onSaveClients,
  templates,
  onSaveTemplates,
  flowQuestionsConfig,
  onSaveFlowQuestionsConfig,
  workflowConfig,
  onSaveWorkflowConfig,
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
  const [ruleCoverage, setRuleCoverage] = useState(COVERAGES_BY_TYPE.Auto[0]);
  const [ruleSlaDays, setRuleSlaDays] = useState(5);
  const [ruleFormName, setRuleFormName] = useState('');
  const [ruleEmail, setRuleEmail] = useState(DEFAULT_CLAIM_OPENING_EMAIL);
  const [ruleChecklistText, setRuleChecklistText] = useState('');

  // Shop Form State
  const [shopName, setShopName] = useState('');
  const [shopCity, setShopCity] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopEmail, setShopEmail] = useState('');
  const [shopInsurersText, setShopInsurersText] = useState('Porto Seguro, Tokio Marine');

  // Client Quick Add State
  const [cliName, setCliName] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliBoleto, setCliBoleto] = useState<BoletoStatus>('Pago');
  const [cliInsurer, setCliInsurer] = useState('Porto Seguro');
  const [cliType, setCliType] = useState<PolicyType>('Auto');
  const [cliPolicyNo, setCliPolicyNo] = useState('');
  const [cliVigStart, setCliVigStart] = useState('2026-01-01');
  const [cliVigEnd, setCliVigEnd] = useState('2027-01-01');
  const [cliPlate, setCliPlate] = useState('');

  const resetRuleForm = () => {
    setEditingRuleId(null);
    setRuleInsurer('Porto Seguro');
    setRuleType('Auto');
    setRuleCoverage(COVERAGES_BY_TYPE.Auto[0]);
    setRuleSlaDays(5);
    setRuleFormName('');
    setRuleEmail(DEFAULT_CLAIM_OPENING_EMAIL);
    setRuleChecklistText('');
  };

  const handleEditRule = (r: InsurerRule) => {
    setEditingRuleId(r.id);
    setRuleInsurer(r.insurer);
    setRuleType(r.policyType);
    setRuleCoverage(r.coverage);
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
    if (!ruleInsurer.trim() || !ruleCoverage.trim() || checklist.length === 0) return;

    if (editingRuleId) {
      onSaveRules(
        rules.map((r) =>
          r.id === editingRuleId
            ? {
                ...r,
                insurer: ruleInsurer.trim(),
                policyType: ruleType,
                coverage: ruleCoverage.trim(),
                slaDays: Math.max(1, Number(ruleSlaDays) || 5),
                formName: ruleFormName.trim() || `Formulário ${ruleInsurer}`,
                insurerEmail: ruleEmail.trim() || DEFAULT_CLAIM_OPENING_EMAIL,
                checklist,
              }
            : r
        )
      );
    } else {
      const newRule: InsurerRule = {
        id: `rule-${Date.now()}`,
        insurer: ruleInsurer.trim(),
        policyType: ruleType,
        coverage: ruleCoverage.trim(),
        slaDays: Math.max(1, Number(ruleSlaDays) || 5),
        formName: ruleFormName.trim() || `Formulário ${ruleInsurer}`,
        insurerEmail: ruleEmail.trim() || DEFAULT_CLAIM_OPENING_EMAIL,
        checklist,
      };
      onSaveRules([newRule, ...rules]);
    }
    resetRuleForm();
  };

  const handleAddShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopName.trim()) return;
    const newShop: RepairShop = {
      id: `shop-${Date.now()}`,
      name: shopName.trim(),
      city: shopCity.trim() || 'São Paulo',
      phone: shopPhone.trim() || '(11) 3000-0000',
      email: shopEmail.trim() || 'contato@oficina.com.br',
      insurers: shopInsurersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    onSaveShops([...shops, newShop]);
    setShopName('');
    setShopCity('');
    setShopPhone('');
    setShopEmail('');
  };

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliName.trim()) return;
    const newClient: ClientRecord = {
      id: `cli-${Date.now()}`,
      name: cliName.trim(),
      phone: cliPhone.trim() || '(11) 99000-0000',
      email: '',
      documentId: '000.000.000-00',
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
        },
      ],
    };
    onSaveClients([newClient, ...clients]);
    setCliName('');
    setCliPhone('');
    setCliPolicyNo('');
    setCliPlate('');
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
                    setRuleCoverage(COVERAGES_BY_TYPE[nextType][0]);
                  }}
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
                >
                  {POLICY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cobertura (selecione ou digite)
              </label>
              <input
                type="text"
                required
                list="coverage-suggestions"
                value={ruleCoverage}
                onChange={(e) => setRuleCoverage(e.target.value)}
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
              <datalist id="coverage-suggestions">
                {COVERAGES_BY_TYPE[ruleType].map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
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
                    <span className="text-xs font-medium text-blue-700">{rule.coverage}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Formulário: <strong>{rule.formName}</strong> · Prazo SLA:{' '}
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {rule.slaDays} dias
                    </span>{' '}
                    · E-mail: <span className="font-mono text-slate-700">{rule.insurerEmail}</span>
                  </p>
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
            <h2 className="font-display font-semibold text-base text-slate-900">
              Cadastrar Oficina Credenciada (Auto)
            </h2>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome da Oficina
              </label>
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Ex: Oficina Central Automotiva"
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cidade / Bairro</label>
                <input
                  type="text"
                  value={shopCity}
                  onChange={(e) => setShopCity(e.target.value)}
                  placeholder="São Paulo / Centro"
                  className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Telefone</label>
                <input
                  type="text"
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  placeholder="(11) 3000-0000"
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
                placeholder="agendamento@oficina.com.br"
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
                className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-md"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-md"
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar Oficina</span>
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-3.5 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">Oficinas Cadastradas</h3>
            </div>
            {shops.map((shop) => (
              <div key={shop.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">{shop.name}</h4>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {shop.city} · <span className="font-mono">{shop.phone}</span> · {shop.email}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Credenciada: {shop.insurers.join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSaveShops(shops.filter((s) => s.id !== shop.id))}
                  className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                  title="Excluir oficina"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">WhatsApp</label>
                <input
                  type="text"
                  value={cliPhone}
                  onChange={(e) => setCliPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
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
                  {POLICY_TYPES.map((t) => (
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
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Placa</label>
                <input
                  type="text"
                  value={cliPlate}
                  onChange={(e) => setCliPlate(e.target.value.toUpperCase())}
                  placeholder="XYZ-1A23"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-md"
                />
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
                  <p className="text-xs font-mono text-slate-500">{cli.phone}</p>
                  <div className="text-xs text-slate-600 space-y-0.5 pt-1">
                    {cli.policies.map((p) => {
                      const expired = isPolicyExpired(p.vigenciaEnd);
                      return (
                        <p key={p.id}>
                          {p.insurer} · {p.type} ·{' '}
                          <span className="font-mono">{p.policyNumber}</span> · Vigência até{' '}
                          <span
                            className={`font-mono ${
                              expired ? 'text-red-700 font-semibold' : 'text-slate-700'
                            }`}
                          >
                            {formatDateBR(p.vigenciaEnd)}
                            {expired ? ' (Vencida)' : ''}
                          </span>
                        </p>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSaveClients(clients.filter((c) => c.id !== cli.id))}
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
      {section === 'catalog' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Catálogo de Seguradoras e Parceiros (Dilamar Seguros)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                41 seguradoras e 8 parceiros mapeados · Clique em &ldquo;Configurar Regra&rdquo; para
                personalizar prazo e checklist.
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
                placeholder="Buscar seguradora ou parceiro..."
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
                  {cat === 'Todos' ? 'Todos (49)' : cat === 'Seguradora' ? 'Seguradoras (41)' : 'Parceiros (8)'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-slate-200">
            {DILAMAR_INSURERS.filter((item: InsurerCatalogItem) => {
              if (catalogFilter !== 'Todos' && item.category !== catalogFilter) return false;
              if (!catalogSearch.trim()) return true;
              return item.name.toLowerCase().includes(catalogSearch.trim().toLowerCase());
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
                      setEditingRuleId(null);
                      setRuleInsurer(item.name);
                      setRuleType(item.typicalTypes[0] ?? 'Auto');
                      setRuleCoverage(COVERAGES_BY_TYPE[item.typicalTypes[0] ?? 'Auto'][0]);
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
      )}
      {section === 'templates' && (
        <TemplateMapperView templates={templates} onSaveTemplates={onSaveTemplates} />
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
        />
      )}
    </div>
  );
}
