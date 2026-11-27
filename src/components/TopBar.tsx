import { Download } from 'lucide-react';
import type { ActiveView } from '../types/optimizer';

interface TopBarProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  selectedCount: number;
  onQuickDownload: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'bancada', label: 'Bancada' },
  { id: 'modulos', label: 'Módulos' },
  { id: 'codigo', label: 'Código' },
  { id: 'perfis', label: 'Perfis' },
];

export function TopBar({
  activeView,
  onChangeView,
  selectedCount,
  onQuickDownload,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#DDE2EA] bg-[#F4F6F9]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-8 px-5 sm:px-8">
        <button
          type="button"
          onClick={() => onChangeView('bancada')}
          className="font-display text-xl font-bold tracking-tight text-[#111318] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
        >
          Kinetik
        </button>

        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8] ${
                  isActive
                    ? 'text-[#111318]'
                    : 'text-[#525A6B] hover:text-[#111318]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#1D4ED8]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onQuickDownload}
            disabled={selectedCount === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:bg-[#94A3B8] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Baixar Executável</span>
          </button>
        </div>
      </div>
    </header>
  );
}
