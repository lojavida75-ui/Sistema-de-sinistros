import { useState, useEffect } from 'react';
import {
  LayoutGrid,
  FileScan,
  SlidersHorizontal,
  Puzzle,
  MessageSquare,
  ArrowUpRight,
  ShieldCheck,
  X,
  HardDrive,
  UploadCloud,
  DownloadCloud,
  LogOut,
  DatabaseBackup,
  Mail,
  FolderArchive,
  CalendarClock,
  BarChart3,
  CloudLightning,
} from 'lucide-react';
import type { ActiveTab, BoletoStatus, ClientRecord } from '../types/claims';
import { BoletoStatusBadge } from './StatusText';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  agendaUrgentCount?: number;
  clients: ClientRecord[];
  onSimulateWhatsAppOpen: (payload: {
    clientId?: string;
    name: string;
    phone: string;
    boletoStatus: BoletoStatus;
  }) => void;
  workspaceUserEmail: string | null;
  workspaceToken: string | null;
  isSyncingDrive: boolean;
  onSignInWorkspace: () => void;
  onSignOutWorkspace: () => void;
  onRequestDriveSave: () => void;
  onRequestDriveLoad: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeTab,
  onSelectTab,
  agendaUrgentCount = 0,
  clients,
  onSimulateWhatsAppOpen,
  workspaceUserEmail,
  workspaceToken,
  isSyncingDrive,
  onSignInWorkspace,
  onSignOutWorkspace,
  onRequestDriveSave,
  onRequestDriveLoad,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>(clients[0]?.id ?? 'custom');
  const [customName, setCustomName] = useState<string>(clients[0]?.name ?? '');
  const [customPhone, setCustomPhone] = useState<string>(clients[0]?.phone ?? '');
  const [customBoleto, setCustomBoleto] = useState<BoletoStatus>(
    clients[0]?.boletoStatus ?? 'Não localizado'
  );

  useEffect(() => {
    if (selectedClientId === 'custom') return;
    const found = clients.find((c) => c.id === selectedClientId);
    if (found) {
      setCustomName(found.name);
      setCustomPhone(found.phone);
      setCustomBoleto(found.boletoStatus);
    }
  }, [selectedClientId, clients]);

  const handleSelectChange = (val: string) => {
    setSelectedClientId(val);
    if (val === 'custom') {
      setCustomName('');
      setCustomPhone('');
      setCustomBoleto('Não localizado');
    }
  };

  const handleTrigger = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    onSimulateWhatsAppOpen({
      clientId: selectedClientId !== 'custom' ? selectedClientId : undefined,
      name: customName.trim(),
      phone: customPhone.trim() || '(11) 90000-0000',
      boletoStatus: customBoleto,
    });
    onCloseMobile();
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutGrid;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Painel de Sinistros', icon: LayoutGrid },
    { id: 'crisis-openings', label: 'Aberturas (Crise)', icon: CloudLightning },
    {
      id: 'agenda',
      label: 'Agenda & Prazos',
      icon: CalendarClock,
      count: agendaUrgentCount > 0 ? agendaUrgentCount : undefined,
    },
    { id: 'reports', label: 'Relatórios', icon: BarChart3 },
    { id: 'emails', label: 'Central de E-mails', icon: Mail },
    { id: 'archiver', label: 'Arquivador WhatsApp', icon: FolderArchive },
    { id: 'pdf-reader', label: 'Leitor de Apólice & Boleto', icon: FileScan },
    { id: 'admin', label: 'Configurações & Regras', icon: SlidersHorizontal },
    { id: 'extensions', label: 'Extensão & APIs', icon: Puzzle },
    { id: 'backup', label: 'Backup & Restauração', icon: DatabaseBackup },
  ];

  const isConnected = Boolean(workspaceToken && workspaceUserEmail);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64 shrink-0">
      {/* Brand Header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-slate-200">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap truncate">
            SinistroFlow
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Fechar menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="px-3 py-4 space-y-1 border-b border-slate-200">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors text-left whitespace-nowrap ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1">{item.label}</span>
              {item.count !== undefined && (
                <span
                  className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                    isActive ? 'text-amber-300' : 'text-red-700'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Lower Area: WhatsApp Simulator + Google Workspace */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
        {/* Simulador de Captura do WhatsApp */}
        <div className="p-4">
          <div className="flex items-center gap-2 mb-1">
            <MessageSquare className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-xs font-semibold text-slate-900 tracking-tight">
              Simulador WhatsApp Web
            </h2>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed mb-3">
            Simula o clique em &ldquo;Abrir Sinistro&rdquo; da extensão no chat do segurado.
          </p>

          <form onSubmit={handleTrigger} className="space-y-3">
            <div>
              <label
                htmlFor="wa-client-select"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Contato ativo na conversa
              </label>
              <select
                id="wa-client-select"
                value={selectedClientId}
                onChange={(e) => handleSelectChange(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value="custom">+ Inserir outro contato...</option>
              </select>
            </div>

            <div>
              <label htmlFor="wa-name" className="block text-xs font-medium text-slate-700 mb-1">
                Nome capturado
              </label>
              <input
                id="wa-name"
                type="text"
                required
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  if (selectedClientId !== 'custom') setSelectedClientId('custom');
                }}
                placeholder="Ex: João Silva"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="wa-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Telefone
              </label>
              <input
                id="wa-phone"
                type="text"
                value={customPhone}
                onChange={(e) => {
                  setCustomPhone(e.target.value);
                  if (selectedClientId !== 'custom') setSelectedClientId('custom');
                }}
                placeholder="(11) 99999-9999"
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-700">Verificação de Boleto</span>
              </div>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md space-y-2">
                <BoletoStatusBadge status={customBoleto} />
                <select
                  aria-label="Alterar status simulado do boleto"
                  value={customBoleto}
                  onChange={(e) => setCustomBoleto(e.target.value as BoletoStatus)}
                  className="w-full px-2 py-1 text-xs bg-white border border-slate-200 rounded text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-600"
                >
                  <option value="Pago">Simular: Pago</option>
                  <option value="Pendente">Simular: Pendente</option>
                  <option value="Não localizado">Simular: Não localizado</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <span>Abrir Sinistro</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </form>
        </div>

        {/* Google Workspace Integration (Drive & Gmail) */}
        <div className="p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-700 shrink-0" />
            <h2 className="text-xs font-semibold text-slate-900 tracking-tight">
              Google Drive &amp; Gmail
            </h2>
          </div>

          {!isConnected ? (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Conecte a conta Google da corretora para salvar pastas no Drive e enviar avisos pelo
                Gmail.
              </p>
              <button
                type="button"
                onClick={onSignInWorkspace}
                className="w-full h-9 px-3 bg-white hover:bg-slate-50 border border-[#747775] rounded text-[13px] font-medium text-[#1f1f1f] inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.5 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.18 7.21 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.56c0 1.57.38 3.06 1.04 4.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.82 1.04 6.86l3.99 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                  />
                </svg>
                <span>Entrar com o Google</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-md">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                  Workspace Conectado
                </span>
                <p className="text-xs font-medium text-slate-900 truncate mt-0.5">
                  {workspaceUserEmail}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isSyncingDrive}
                  onClick={onRequestDriveSave}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-slate-800 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span>Salvar Drive</span>
                </button>
                <button
                  type="button"
                  disabled={isSyncingDrive}
                  onClick={onRequestDriveLoad}
                  className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-slate-800 bg-white border border-slate-200 rounded hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                >
                  <DownloadCloud className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                  <span>Carregar</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onSignOutWorkspace}
                className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-500 hover:text-red-700 transition-colors"
              >
                <LogOut className="w-3 h-3" />
                <span>Desconectar conta Google</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0 shrink-0">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
