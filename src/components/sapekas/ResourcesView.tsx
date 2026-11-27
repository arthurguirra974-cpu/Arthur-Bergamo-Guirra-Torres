import {
  ChevronRight,
  Cpu,
  Crosshair,
  Gamepad2,
  Globe,
  KeyRound,
  Monitor,
  Mouse,
  Shield,
  Sliders,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { SapekasView } from '../../types/sapekas';

interface ResourcesViewProps {
  onNavigate: (view: SapekasView) => void;
  onCreateBackup: () => void;
}

interface ResourceCardItem {
  id: string;
  category: string;
  title: string;
  description: string;
  icon: ReactNode;
  action: () => void;
}

export function ResourcesView({
  onNavigate,
  onCreateBackup,
}: ResourcesViewProps) {
  const [mascotErr, setMascotErr] = useState(false);

  const items: ResourceCardItem[] = [
    {
      id: 'res-backup',
      category: 'SISTEMA',
      title: 'Ponto de restauração',
      description:
        'Crie snapshots instantâneos de segurança e gerencie a restauração completa do sistema em um só lugar.',
      icon: <Shield className="h-4 w-4" aria-hidden="true" />,
      action: () => {
        onCreateBackup();
        onNavigate('configuracoes');
      },
    },
    {
      id: 'res-clean',
      category: 'AUTOMÁTICO',
      title: 'Limpeza profunda',
      description:
        'Remova caches temporários, Shader Cache, Prefetch e resíduos do Windows com análise prévia segura.',
      icon: <Trash2 className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('limpeza'),
    },
    {
      id: 'res-ram',
      category: 'MEMÓRIA',
      title: 'Sistema de Memória RAM',
      description:
        'Selecione a capacidade de RAM (4GB a 32GB) e aplique a otimização diretamente em segundo plano.',
      icon: <Cpu className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('memoria'),
    },
    {
      id: 'res-dns',
      category: 'REDE',
      title: 'DNS & Latência',
      description:
        'Troque rapidamente para Cloudflare, Google ou Quad9, limpe o cache de rede e estabilize sua conexão.',
      icon: <Globe className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('rede'),
    },
    {
      id: 'res-mira',
      category: 'MIRA FIXA',
      title: 'Personalizar Mira Fixa',
      description:
        'Crie sua mira ou pontinho personalizado com prévia ao vivo, presets salvos e overlay transparente no Windows.',
      icon: <Crosshair className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('mira'),
    },
    {
      id: 'res-display',
      category: 'MONITOR',
      title: 'Display Studio',
      description:
        'Calibre saturação, gamma, brilho, contraste e salve perfis de cor com resolução e taxa de atualização.',
      icon: <Monitor className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('display'),
    },
    {
      id: 'res-mouse',
      category: 'ENTRADA',
      title: 'Mouse 1:1 & Polling Rate',
      description:
        'Desative aceleração do Windows, teste seu polling rate em Hz ao vivo e gerencie perfis de DPI.',
      icon: <Mouse className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('mouse'),
    },
    {
      id: 'res-fivem',
      category: 'JOGOS',
      title: 'Booster FiveM',
      description:
        'Limpe caches do FiveM, configure afinidade de núcleos da CPU e defina prioridade automática.',
      icon: <Gamepad2 className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('fivem'),
    },
    {
      id: 'res-utils',
      category: 'SISTEMA',
      title: 'Auto GPU & Reparo do Windows',
      description:
        'Otimize sua GPU automaticamente, execute reparo do sistema e restaure configurações anteriores com 1 clique.',
      icon: <Wrench className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('configuracoes'),
    },
    {
      id: 'res-keys',
      category: 'LICENÇA',
      title: 'Conta & Gerenciador de Keys',
      description:
        'Visualize sua licença ativa, gere novas keys (Semanal, Mensal, Lifetime), revogue acessos e resete HWID.',
      icon: <KeyRound className="h-4 w-4" aria-hidden="true" />,
      action: () => onNavigate('conta'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner matching reference Central de Recursos screenshot */}
      <section className="sapekas-banner sapekas-banner-grid rounded-[26px] p-6 sm:p-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#c084fc]">
            Central de Recursos
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Tudo em um <span className="text-[#c084fc]">só lugar</span>
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#bcaad9]">
            Acesse rapidamente todas as ferramentas essenciais, módulos de otimização em 1 clique, gerenciador de keys e restauração automática do Sapekas Optimizer.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#d8b4fe]">
            <span>Recursos disponíveis: <strong className="text-white">{items.length}</strong></span>
            <span aria-hidden="true" className="text-[#6d4f9c]">·</span>
            <span>Todos 100% funcionais</span>
          </div>
        </div>

        {!mascotErr && (
          <img
            src="/spk-mascot.png"
            alt="Mascote Sapekas"
            referrerPolicy="no-referrer"
            onError={() => setMascotErr(true)}
            className="sapekas-mascot-blend hidden md:block h-32 w-32 shrink-0 object-contain drop-shadow-[0_12px_28px_rgba(139,44,245,0.5)] select-none"
          />
        )}
      </section>

      {/* Section Title */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Recursos
          </div>
          <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
            Recursos do aplicativo
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Escolha uma área abaixo para abrir imediatamente.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('otimizacao')}
          className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
        >
          <Sliders className="h-3.5 w-3.5 text-[var(--accent-soft)]" aria-hidden="true" />
          <span>Ver todos os tweaks</span>
        </button>
      </div>

      {/* 3-Column Bento Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.action}
            className="sapekas-surface group flex flex-col justify-between rounded-[22px] p-5 text-left transition-colors hover:border-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-soft)]">
                {item.icon}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] group-hover:text-[var(--accent-soft)]">
                <span>{item.category}</span>
                <ChevronRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </div>

            <div className="mt-5">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {item.description}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
