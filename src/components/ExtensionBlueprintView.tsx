import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Copy, Check, Download, ExternalLink, Package, RefreshCw } from 'lucide-react';
import {
  getChromeExtensionFiles,
  MODULE_4_BACKEND_SNIPPET,
} from '../data/moduleBlueprints';
import { EXTENSION_VERSION } from '../data/extension/sharedBlueprints';

async function generateExtensionIconPng(size: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D indisponível para gerar ícones.');
  }

  const radius = Math.max(2, Math.round(size * 0.2));

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(size - radius, 0);
  ctx.quadraticCurveTo(size, 0, size, radius);
  ctx.lineTo(size, size - radius);
  ctx.quadraticCurveTo(size, size, size - radius, size);
  ctx.lineTo(radius, size);
  ctx.quadraticCurveTo(0, size, 0, size - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fill();

  const stripeHeight = Math.max(2, Math.round(size * 0.14));
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(
    Math.round(size * 0.18),
    size - stripeHeight - Math.round(size * 0.12),
    Math.round(size * 0.64),
    stripeHeight
  );

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.round(size * 0.44)}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SF', size / 2, size * 0.46);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Falha ao gerar PNG do ícone.'));
    }, 'image/png');
  });
}

interface ExtensionBlueprintViewProps {
  activeClaimsCount: number;
  onForceSync: () => Promise<void>;
}

export function ExtensionBlueprintView({
  activeClaimsCount,
  onForceSync,
}: ExtensionBlueprintViewProps) {
  const [targetOrigin, setTargetOrigin] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000'
  );
  const [activeFile, setActiveFile] = useState<string>('manifest.json');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [zipFeedback, setZipFeedback] = useState<string | null>(null);

  const files = useMemo(() => getChromeExtensionFiles(targetOrigin), [targetOrigin]);
  const fileTabs = useMemo(() => Object.keys(files), [files]);
  const currentFileKey = files[activeFile] !== undefined ? activeFile : (fileTabs[0] || 'manifest.json');
  const currentFileContent = files[currentFileKey] ?? '';

  const handleCopy = async (key: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.replace(/\//g, '_');
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleManualSync = async () => {
    setSyncingNow(true);
    try {
      await onForceSync();
      setZipFeedback(
        `${activeClaimsCount} sinistro(s) ativo(s) sincronizado(s) com o servidor e disponíveis para a extensão.`
      );
    } finally {
      setSyncingNow(false);
    }
  };

  const handleDownloadExtensionZip = async () => {
    setDownloadingZip(true);
    setZipFeedback(null);
    try {
      await onForceSync();
      const zip = new JSZip();

      (Object.entries(files) as Array<[string, string]>).forEach(([filename, content]) => {
        zip.file(filename, content);
      });

      const [icon16, icon48, icon128] = await Promise.all([
        generateExtensionIconPng(16),
        generateExtensionIconPng(48),
        generateExtensionIconPng(128),
      ]);
      zip.file('icons/icon-16.png', icon16);
      zip.file('icons/icon-48.png', icon48);
      zip.file('icons/icon-128.png', icon128);

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sinistroflow-extensao-whatsapp.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setZipFeedback(
        `Extensão Mini CRM v${EXTENSION_VERSION} (arquitetura modular com ${fileTabs.length} arquivos) empacotada em sinistroflow-extensao-whatsapp.zip! Extraia substituindo a pasta anterior e clique em Recarregar em chrome://extensions.`
      );
    } finally {
      setDownloadingZip(false);
    }
  };

  const testDeepLink = `${targetOrigin.replace(/\/$/, '')}/abrir-sinistro?apelido=Veranice%20(Esposa%20Segurado)&telefone=(11)%2098432-1190&origem=whatsapp`;

  return (
    <div className="space-y-6">
      {/* Module 2: Chrome Extension Manifest V3 */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">
              Extensão Chrome (v{EXTENSION_VERSION}) — Mini CRM Modular + Arquivador Automático WhatsApp
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              <span className="font-semibold text-blue-700">Arquitetura modular MV3 ({fileTabs.length} arquivos)</span>,{' '}
              <span className="font-semibold text-slate-700">identidade soberana por telefone</span>,{' '}
              <span className="font-semibold text-slate-700">gravação atômica com mutex</span>,{' '}
              <span className="font-semibold text-slate-700">limpeza automática de memória HD</span> e{' '}
              <span className="font-semibold text-slate-700">Arquivador Automático Windows local</span>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={testDeepLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Testar /abrir-sinistro</span>
            </a>
            <button
              type="button"
              disabled={downloadingZip}
              onClick={handleDownloadExtensionZip}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md shadow-xs disabled:opacity-60 whitespace-nowrap"
            >
              <Package className="w-4 h-4" />
              <span>
                {downloadingZip ? 'Empacotando ZIP...' : 'Baixar Extensão Completa (.zip)'}
              </span>
            </button>
          </div>
        </div>

        {/* Sync Status + Feature Highlights */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex items-center justify-between gap-3">
            <div>
              <span className="block text-[11px] font-semibold text-slate-500">
                Sincronização Bidirecional Ativa
              </span>
              <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {activeClaimsCount} sinistro(s) ativo(s)
              </p>
            </div>
            <button
              type="button"
              disabled={syncingNow}
              onClick={handleManualSync}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
              <span>Sincronizar</span>
            </button>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed">
            <strong className="text-slate-900">Clientes Antigos + Reabertura do Chrome:</strong>{' '}
            Adicione clientes anteriores ao sistema em 1 clique (<span className="font-semibold">+ Atendimento</span>) ou em lote (<span className="font-semibold">Alimentar fila</span>), com sincronização automática do Store ao reabrir o navegador.
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-700 leading-relaxed">
            <strong className="text-slate-900">Mídias Completas em HD + Barra Dedicada:</strong>{' '}
            Carrega todas as fotos, vídeos e documentos da conversa via Store interno com botão{' '}
            <span className="font-semibold">Carregar mais antigas</span> e download original, além de todos os controles visíveis abaixo do cabeçalho.
          </div>
        </div>

        {zipFeedback && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{zipFeedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              URL de destino do sistema SinistroFlow
            </label>
            <input
              type="text"
              value={targetOrigin}
              onChange={(e) => setTargetOrigin(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-900"
            />
          </div>
          <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-3 leading-relaxed">
            <strong>Instalação / Atualização no Chrome:</strong> Extraia o{' '}
            <span className="font-mono">.zip</span>, acesse{' '}
            <span className="font-mono font-semibold">chrome://extensions</span>, ative o{' '}
            <strong>Modo do desenvolvedor</strong> e clique em{' '}
            <strong>Carregar sem compactação</strong> (ou no ícone de recarregar se já estiver
            instalada).
          </div>
        </div>

        {/* File Tabs */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
              {fileTabs.map((fname) => (
                <button
                  key={fname}
                  type="button"
                  onClick={() => setActiveFile(fname)}
                  className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap ${
                    currentFileKey === fname
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {fname}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy(currentFileKey, currentFileContent)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedKey === currentFileKey ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleDownloadFile(currentFileKey, currentFileContent)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar {currentFileKey}</span>
              </button>
            </div>
          </div>

          <pre className="p-4 bg-slate-900 text-slate-100 rounded-md text-xs font-mono overflow-x-auto max-h-96 leading-relaxed">
            {currentFileContent}
          </pre>
        </div>
      </div>

      {/* Module 4: Google Drive + Gmail API Integration Blueprint */}
      <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display font-bold text-lg text-slate-900">
              Módulo 4: Ponte Google Drive (Pastas) & Gmail API (Disparo Real)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Rota Express pronta para conectar com as variáveis{' '}
              <span className="font-mono">CLIENT_ID</span>,{' '}
              <span className="font-mono">CLIENT_SECRET</span>,{' '}
              <span className="font-mono">REFRESH_TOKEN</span> e{' '}
              <span className="font-mono">ROOT_FOLDER_ID</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('module4', MODULE_4_BACKEND_SNIPPET)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 shrink-0 whitespace-nowrap"
          >
            {copiedKey === 'module4' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar Código</span>
              </>
            )}
          </button>
        </div>

        <pre className="p-4 bg-slate-900 text-slate-100 rounded-md text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
          {MODULE_4_BACKEND_SNIPPET}
        </pre>
      </div>
    </div>
  );
}
