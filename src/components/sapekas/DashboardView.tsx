import {
  ArrowUpRight,
  Cpu,
  Gauge,
  HardDrive,
  Layers,
  Monitor,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import heroMascotImg from '../../assets/images/sapekas_hero_mascot.png';
import promoFpsImg from '../../assets/images/sapekas_promo_fps_1795696734509.jpg';
import promoTweaksImg from '../../assets/images/sapekas_promo_tweaks_1795696731234.jpg';
import type { HardwareProfile } from '../../types/optimizer';
import type { SapekasView, TelemetryPoint } from '../../types/sapekas';
import type { RamPresetGb } from '../../utils/sapekas';

interface DashboardViewProps {
  username: string;
  latestTelemetry: TelemetryPoint;
  hardware: HardwareProfile | null;
  appliedCount: number;
  totalCount: number;
  backupCount: number;
  appliedRamGb: RamPresetGb | null;
  competitiveProgress: number | null;
  onRunCompetitiveMode: () => void;
  onApplyTier: (tierId: 'tier-basico' | 'tier-medio' | 'tier-avancado') => void;
  onNavigate: (view: SapekasView) => void;
}

export function DashboardView({
  username,
  latestTelemetry,
  hardware,
  appliedCount,
  totalCount,
  backupCount,
  appliedRamGb,
  competitiveProgress,
  onRunCompetitiveMode,
  onApplyTier,
  onNavigate,
}: DashboardViewProps) {
  const [mascotErr, setMascotErr] = useState(false);
  const [tweaksErr, setTweaksErr] = useState(false);
  const [fpsErr, setFpsErr] = useState(false);
  const isRunningComp = competitiveProgress !== null;
  const pct = isRunningComp
    ? competitiveProgress
    : Math.round((appliedCount / Math.max(1, totalCount)) * 100);

  return (
    <div className="space-y-6">
      {/* Main Hero Card — NO banner, ONLY the SPK purple mascot floating cleanly on the right */}
      <section className="sapekas-banner sapekas-banner-grid anim-banner-sheen rounded-[26px] p-6 sm:p-9">
        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <div className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#c084fc]">
              Sapekas · Seu espaço de performance
            </div>
            <h1 className="mt-2.5 text-3xl font-bold leading-[1.08] tracking-tight text-white sm:text-4xl">
              Bem-vindo de volta,{' '}
              <span className="text-[#c084fc]">{username}.</span>
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#bcaad9]">
              Mais controle para jogar do seu jeito. Explore seus ajustes reversíveis de Energia, Memória RAM, Display, Rede e Mouse 1:1 e deixe tudo pronto para a próxima partida.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onRunCompetitiveMode}
                disabled={isRunningComp}
                className="sapekas-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold disabled:opacity-70 whitespace-nowrap shrink-0"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isRunningComp
                    ? `Aplicando (${competitiveProgress}%)…`
                    : 'Ativar Modo Competitivo'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('otimizacao')}
                className="sapekas-btn-ghost inline-flex items-center gap-2 rounded-full border-[#4e2a85] bg-[#160a2a]/90 px-4 py-2.5 text-xs font-medium text-white hover:border-[#a855f7] hover:bg-[#231240] whitespace-nowrap shrink-0"
              >
                <ArrowUpRight className="h-3.5 w-3.5 text-[#c084fc]" aria-hidden="true" />
                <span>Ver Otimizações</span>
              </button>
              <span className="font-mono text-xs tabular-nums text-[#bcaad9]">
                {pct}% otimizado · {backupCount} backup(s)
              </span>
            </div>
          </div>

          {/* High-res 3D Sapekas purple mascot with soft studio rim glow */}
          <div className="relative flex items-center justify-center md:pr-2 shrink-0">
            <div
              aria-hidden="true"
              className="anim-glow-pulse pointer-events-none absolute h-52 w-52 rounded-full bg-[#8b2cf5]/30 blur-3xl"
            />
            {!mascotErr && (
              <img
                src={heroMascotImg}
                alt="Mascote roxo Sapekas Optimizer"
                referrerPolicy="no-referrer"
                onError={() => setMascotErr(true)}
                className="anim-float-slow relative z-10 h-48 w-48 sm:h-56 sm:w-56 object-contain drop-shadow-[0_18px_36px_rgba(139,44,245,0.55)] transition-transform duration-300 hover:scale-[1.04] select-none"
              />
            )}
          </div>
        </div>
      </section>

      {/* Split Editorial Cards matching reference screenshot #2 */}
      <section aria-label="Atalhos principais" className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <button
          type="button"
          onClick={() => onNavigate('otimizacao')}
          className="sapekas-banner sapekas-banner-grid sapekas-card-interactive anim-stagger-1 group relative flex min-h-[184px] flex-col justify-between rounded-[24px] p-6 text-left"
        >
          {!tweaksErr && (
            <img
              src={promoTweaksImg}
              alt="Hardware GPU em ambiente escuro"
              referrerPolicy="no-referrer"
              onError={() => setTweaksErr(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-45 mix-blend-luminosity transition-transform duration-300 group-hover:scale-[1.03] select-none"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#10071e] via-[#10071e]/92 to-[#3b1578]/35"
          />

          <div className="relative z-10 max-w-[72%]">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#c084fc]">
              Otimização · {appliedCount}/{totalCount} módulos
            </div>
            <h2 className="mt-1.5 text-xl font-bold leading-snug tracking-tight text-white">
              Seus tweaks. Suas regras.
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#bcaad9]">
              Energia, GPU, registro, serviços e reversão em um só lugar.
            </p>
          </div>

          <span className="relative z-10 inline-flex items-center gap-1.5 text-xs font-semibold text-[#e9d5ff]">
            <span>Personalizar</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('display')}
          className="sapekas-banner sapekas-banner-grid sapekas-card-interactive anim-stagger-2 group relative flex min-h-[184px] flex-col justify-between rounded-[24px] p-6 text-left"
        >
          {!fpsErr && (
            <img
              src={promoFpsImg}
              alt="Monitor de alta taxa de atualização"
              referrerPolicy="no-referrer"
              onError={() => setFpsErr(true)}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-45 mix-blend-luminosity transition-transform duration-300 group-hover:scale-[1.03] select-none"
            />
          )}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#10071e] via-[#10071e]/92 to-[#4c1d95]/35"
          />

          <div className="relative z-10 max-w-[72%]">
            <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#c084fc]">
              Seu setup, seu estilo
            </div>
            <h2 className="mt-1.5 text-xl font-bold leading-snug tracking-tight text-white">
              Prepare a sua próxima partida.
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#bcaad9]">
              Display Studio com calibração de cor, gamma, Hz e perfis salvos.
            </p>
          </div>

          <span className="relative z-10 inline-flex items-center gap-1.5 text-xs font-semibold text-[#e9d5ff]">
            <span>Explorar ajustes</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </span>
        </button>
      </section>

      {/* Visão rápida do sistema — 4-card strip matching screenshot #2 */}
      <section aria-label="Visão rápida do sistema" className="space-y-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Resumo
          </div>
          <h2 className="mt-0.5 text-lg font-bold text-[var(--text-primary)]">
            Visão rápida do sistema
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <button
            type="button"
            onClick={() => onNavigate('configuracoes')}
            className="sapekas-surface sapekas-card-interactive anim-stagger-1 group flex flex-col justify-between rounded-[22px] p-5 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-soft)] transition-transform duration-200 group-hover:scale-105">
                <Monitor className="h-4 w-4" aria-hidden="true" />
              </span>
              <ArrowUpRight className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-soft)]" aria-hidden="true" />
            </div>
            <div className="mt-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Sistema
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-[var(--text-primary)] truncate">
                {hardware?.platform || 'Windows 11'}
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                Ambiente detectado automaticamente
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('benchmark')}
            className="sapekas-surface sapekas-card-interactive anim-stagger-2 group flex flex-col justify-between rounded-[22px] p-5 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-soft)] transition-transform duration-200 group-hover:scale-105">
                <Cpu className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                {latestTelemetry.cpuPct}% · {latestTelemetry.tempC}°C
              </span>
            </div>
            <div className="mt-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                CPU
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {hardware?.cores ?? 8} cores
              </div>
              <div className="mt-1 truncate text-xs text-[var(--text-secondary)]">
                {hardware?.gpuRenderer ?? 'Telemetria em tempo real'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('memoria')}
            className="sapekas-surface sapekas-card-interactive anim-stagger-3 group flex flex-col justify-between rounded-[22px] p-5 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-soft)] transition-transform duration-200 group-hover:scale-105">
                <HardDrive className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-mono text-xs tabular-nums text-[var(--accent-soft)]">
                {latestTelemetry.ramPct}% uso
              </span>
            </div>
            <div className="mt-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                RAM
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                {appliedRamGb ?? hardware?.memoryGb ?? 16}.0 GB
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {appliedRamGb
                  ? `Perfil ${appliedRamGb}GB aplicado`
                  : 'Pronta para otimização'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('recursos')}
            className="sapekas-surface sapekas-card-interactive anim-stagger-4 group flex flex-col justify-between rounded-[22px] p-5 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-soft)] transition-transform duration-200 group-hover:scale-105">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-mono text-xs tabular-nums text-[var(--status-ok)]">
                {latestTelemetry.pingMs} ms
              </span>
            </div>
            <div className="mt-4">
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Painel
              </div>
              <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                14 páginas
              </div>
              <div className="mt-1 text-xs text-[var(--text-secondary)]">
                {appliedCount} de {totalCount} otimizações ativas
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* Performance bar + Quick Optimization Levels */}
      <section aria-label="Níveis rápidos de otimização" className="sapekas-surface rounded-[24px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] text-[var(--accent-soft)]">
              <Gauge className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Níveis de Otimização Rápida
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Pacotes prontos por nível — DWM, BootExecute e serviços críticos de rede permanecem sempre protegidos.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-[var(--status-ok)]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Backup automático antes de aplicar</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="sapekas-inset sapekas-card-interactive anim-stagger-1 flex flex-col justify-between rounded-2xl p-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Básico (Seguro)
                </h3>
                <span className="text-xs font-medium text-[var(--status-ok)]">Baixo risco</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                Plano Alto Desempenho, Game Mode, GameDVR OFF, Mouse 1:1, Teclado rápido, NTFS e TCP/IP seguro.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyTier('tier-basico')}
              className="sapekas-btn-ghost mt-4 w-full rounded-xl py-2 text-xs font-semibold"
            >
              Aplicar Básico
            </button>
          </div>

          <div className="sapekas-inset sapekas-card-interactive anim-stagger-2 flex flex-col justify-between rounded-2xl border-[var(--border-strong)] p-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Intermediário
                </h3>
                <span className="text-xs font-medium text-[var(--accent-soft)]">
                  Recomendado
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                Inclui Básico + HAGS, MMCSS Games, Win32PrioritySeparation 38, Memory Management, Nagle seguro e telemetria.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyTier('tier-medio')}
              className="sapekas-btn-primary mt-4 w-full rounded-xl py-2 text-xs font-semibold"
            >
              Aplicar Intermediário
            </button>
          </div>

          <div className="sapekas-inset sapekas-card-interactive anim-stagger-3 flex flex-col justify-between rounded-2xl p-4">
            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Avançado (Extremo)
                </h3>
                <span className="text-xs font-medium text-[var(--status-warn)]">
                  Requer reinício
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                Todos os módulos: Kernel Timer (bcdedit), PCIe ASPM/USB, Auto GPU NVIDIA/AMD, VBS OFF e Update Manual.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyTier('tier-avancado')}
              className="sapekas-btn-ghost mt-4 w-full rounded-xl py-2 text-xs font-semibold"
            >
              Aplicar Avançado
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
