import { Check, Download, Laptop, Smartphone, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { buildExeBuilderBat } from '../../utils/clientDistribution';
import { downloadTextFile } from '../../utils/sapekas';

import { isNativeDesktopHost } from '../../utils/nativeDesktopBridge';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar';
  authToken?: string | null;
  onInstalledOrDownloaded?: (message: string) => void;
}

export function PWAInstallButton({
  variant = 'header',
  authToken,
  onInstalledOrDownloaded,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || isNativeDesktopHost()) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onInstalledOrDownloaded?.('Sapekas Optimizer instalado como aplicativo no PC!');
      }
      return;
    }
    setShowGuide(true);
  };

  const [downloadingExe, setDownloadingExe] = useState(false);

  const handleDownloadDirectExe = async () => {
    if (downloadingExe) return;
    setDownloadingExe(true);
    const appUrl =
      typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    try {
      const headers: Record<string, string> = {};
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(
        `/api/download/sapekas-optimizer.exe?url=${encodeURIComponent(appUrl)}`,
        { headers }
      );
      if (!res.ok) throw new Error('Falha ao baixar .exe');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = 'SapekasOptimizer.exe';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      onInstalledOrDownloaded?.(
        'SapekasOptimizer.exe baixado! Abra diretamente no Windows (sem janela preta e com ícone do mascote).'
      );
    } catch {
      const script = buildExeBuilderBat(appUrl);
      downloadTextFile(script, 'Gerar-SapekasOptimizer-EXE.bat');
      onInstalledOrDownloaded?.(
        'Gerar-SapekasOptimizer-EXE.bat baixado! Execute 1 vez no Windows para compilar o SapekasOptimizer.exe.'
      );
    } finally {
      setDownloadingExe(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'sidebar'
            ? 'sapekas-btn-ghost flex w-full items-center justify-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap'
            : 'sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0'
        }
      >
        <Laptop className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
        <span>Instalar App no PC</span>
      </button>

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-modal-title"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          >
            <div className="sapekas-surface w-full max-w-md rounded-[24px] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/spk-mascot.png"
                    alt="Ícone Sapekas Optimizer"
                    className="h-11 w-11 rounded-xl border border-[var(--border-strong)] object-cover"
                  />
                  <div>
                    <h2
                      id="pwa-install-modal-title"
                      className="text-base font-bold text-[var(--text-primary)]"
                    >
                      Instalar Sapekas como Aplicativo
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Funciona em janela própria no Windows, macOS ou celular (PWA)
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Fechar guia de instalação"
                  className="sapekas-btn-ghost rounded-lg p-1.5"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {isIOS ? (
                <div className="sapekas-inset mt-4 space-y-2 rounded-2xl p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <Smartphone className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
                    <span>Instalar no iPhone / iPad (Safari)</span>
                  </div>
                  <p>1. Toque no botão <strong>Compartilhar</strong> na barra do Safari.</p>
                  <p>2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.</p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <div className="sapekas-inset space-y-2 rounded-2xl p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <div className="font-semibold text-[var(--text-primary)]">
                      Opção 1 — Instalar direto pelo Chrome ou Edge (PWA)
                    </div>
                    <p>
                      Abra o painel em uma aba própria no <strong>Google Chrome</strong> ou{' '}
                      <strong>Microsoft Edge</strong> e clique no ícone de instalação{' '}
                      <span className="font-mono text-[var(--text-primary)]">(Instalar Sapekas Optimizer)</span>{' '}
                      no canto direito da barra de endereços, ou em{' '}
                      <span className="font-mono text-[var(--text-primary)]">Menu (⋮) → Salvar e compartilhar → Instalar página como app</span>.
                    </p>
                  </div>

                  <div className="sapekas-inset space-y-2.5 rounded-2xl p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                    <div className="font-semibold text-[var(--text-primary)]">
                      Opção 2 — Baixar Aplicativo Windows (SapekasOptimizer.exe)
                    </div>
                    <p>
                      Baixe diretamente o arquivo único{' '}
                      <span className="font-mono text-[var(--text-primary)]">SapekasOptimizer.exe</span>{' '}
                      para abrir em janela própria nativa (sem Chrome/Edge) com todas as otimizações e Mira Fixa integradas.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleDownloadDirectExe()}
                      disabled={downloadingExe}
                      className="sapekas-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{downloadingExe ? 'Gerando…' : 'Baixar SapekasOptimizer.exe'}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3.5 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-[var(--status-ok)]" aria-hidden="true" />
                  <span>Service Worker e cache offline ativos</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="font-semibold text-[var(--text-primary)] hover:underline"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline || isNativeDesktopHost()) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#1B1030] px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
      <span>Modo Offline — usando dados em cache local.</span>
    </div>
  );
}
