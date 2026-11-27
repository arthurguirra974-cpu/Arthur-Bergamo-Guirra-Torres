import {
  Activity,
  Cpu,
  Crosshair,
  Gamepad2,
  Globe,
  Home,
  KeyRound,
  Layers,
  LayoutGrid,
  Monitor,
  Mouse,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sliders,
  Trash2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { SapekasView } from '../../types/sapekas';
import { PLAN_LABELS, type ActiveSession } from '../../utils/licenseAuth';

interface SidebarProps {
  activeView: SapekasView;
  onNavigate: (view: SapekasView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  session: ActiveSession;
}

const NAV_ITEMS: { id: SapekasView; label: string; icon: ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <Home className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'limpeza', label: 'Limpeza', icon: <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'otimizacao', label: 'Otimização', icon: <Sliders className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'memoria', label: 'Memória RAM', icon: <Cpu className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'mira', label: 'Mira Fixa', icon: <Crosshair className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'display', label: 'Display Studio', icon: <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'mouse', label: 'Input & Mouse', icon: <Mouse className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'rede', label: 'Rede & DNS', icon: <Globe className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'recursos', label: 'Central de Recursos', icon: <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'fivem', label: 'FiveM', icon: <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'benchmark', label: 'Benchmark', icon: <Activity className="h-4 w-4 shrink-0" aria-hidden="true" /> },
  { id: 'perfis', label: 'Perfis', icon: <Layers className="h-4 w-4 shrink-0" aria-hidden="true" /> },
];

export function Sidebar({
  activeView,
  onNavigate,
  collapsed,
  onToggleCollapse,
  session,
}: SidebarProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <aside
      className={`hidden lg:flex lg:sticky lg:top-0 lg:h-screen shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] transition-[width] duration-200 ${
        collapsed ? 'w-[74px] px-2.5 py-3.5' : 'w-[248px] p-3.5'
      }`}
    >
      <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
        {/* Top Brand + Collapse Toggle matching reference screenshots */}
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center' : 'justify-between px-1'
          } pb-2.5`}
        >
          {!collapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[#10071e]">
                {imgError ? (
                  <div className="flex h-full w-full items-center justify-center text-[#c084fc]">
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                  </div>
                ) : (
                  <img
                    src="/spk-mascot.png"
                    alt="Mascote Sapekas"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <span className="font-display text-sm font-bold tracking-tight text-[var(--text-primary)] truncate">
                Sapekas
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className="sapekas-btn-ghost inline-flex h-8 w-8 items-center justify-center rounded-lg shrink-0"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Navigation links */}
        <nav aria-label="Menu principal" className="mt-1 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-label={collapsed ? item.label : undefined}
                title={collapsed ? item.label : undefined}
                className={`group flex w-full items-center rounded-xl text-[13px] font-medium transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] active:scale-[0.98] ${
                  collapsed ? 'justify-center px-0 py-2' : 'gap-3 px-3 py-2'
                } ${
                  isActive
                    ? 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[0_4px_16px_-6px_rgba(139,44,245,0.4)]'
                    : 'border border-transparent text-[var(--text-secondary)] hover:translate-x-0.5 hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span
                  className={`transition-transform duration-150 group-hover:scale-110 ${
                    isActive
                      ? 'text-[var(--accent-soft)]'
                      : 'text-[var(--text-muted)] group-hover:text-[var(--accent-soft)]'
                  }`}
                >
                  {item.icon}
                </span>
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Settings + Account Profile matching reference screenshot #2 */}
      <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
        <button
          type="button"
          onClick={() => onNavigate('configuracoes')}
          aria-current={activeView === 'configuracoes' ? 'page' : undefined}
          aria-label={collapsed ? 'Configurações' : undefined}
          title={collapsed ? 'Configurações' : undefined}
          className={`group flex w-full items-center rounded-xl text-[13px] font-medium transition-all duration-150 whitespace-nowrap active:scale-[0.98] ${
            collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2.5'
          } ${
            activeView === 'configuracoes'
              ? 'border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[0_4px_16px_-6px_rgba(139,44,245,0.4)]'
              : 'border border-transparent text-[var(--text-secondary)] hover:translate-x-0.5 hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Settings className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform duration-300 group-hover:rotate-45 group-hover:text-[var(--accent-soft)]" aria-hidden="true" />
          {!collapsed && <span>Configurações</span>}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('conta')}
          aria-current={activeView === 'conta' ? 'page' : undefined}
          aria-label={
            session.role === 'admin'
              ? `Gerador de Keys (${session.username})`
              : `Minha Conta (${session.username})`
          }
          title={
            session.role === 'admin'
              ? 'Painel Admin · Gerador de Keys'
              : `Conta: ${session.username} · ${PLAN_LABELS[session.plan]}`
          }
          className={`flex w-full items-center rounded-xl border transition-colors ${
            collapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-2'
          } ${
            activeView === 'conta'
              ? 'border-[var(--accent-primary)] bg-[var(--bg-elevated)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
          }`}
        >
          <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[#10071e]">
            {imgError ? (
              <div className="flex h-full w-full items-center justify-center text-[#c084fc]">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
              </div>
            ) : (
              <img
                src="/spk-mascot.png"
                alt="Mascote Sapekas"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            )}
          </div>
          {!collapsed && (
            <div className="min-w-0 text-left">
              <div className="truncate text-xs font-bold text-[var(--text-primary)]">
                {session.username}
              </div>
              <div className="truncate text-[10px] text-[var(--status-ok)]">
                {session.role === 'admin' ? 'Admin · Gerar Keys' : PLAN_LABELS[session.plan]}
              </div>
            </div>
          )}
        </button>
      </div>
    </aside>
  );
}
