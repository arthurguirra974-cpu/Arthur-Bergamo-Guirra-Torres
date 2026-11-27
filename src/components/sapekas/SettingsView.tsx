import {
  Cpu,
  ExternalLink,
  FileText,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  Square,
  Wrench,
  Zap,
} from 'lucide-react';
import type {
  AuditLogEntry,
  BackupSnapshot,
  ExternalToolConfig,
} from '../../types/sapekas';
import {
  downloadTextFile,
  formatLogsAsTxt,
} from '../../utils/sapekas';

interface SettingsViewProps {
  backups: BackupSnapshot[];
  onCreateManualBackup: () => void;
  onRestoreBackup: (snapshot: BackupSnapshot) => void;
  onRestoreAll: () => void;
  logs: AuditLogEntry[];
  externalTools: ExternalToolConfig[];
  onUpdateExternalTool: (id: string, patch: Partial<ExternalToolConfig>) => void;
  onApplyTier: (tierId: 'tier-basico' | 'tier-medio' | 'tier-avancado') => void;
  onRunAutoGpu: () => void;
  onRunSystemRepair: () => void;
  gpuBusy?: boolean;
  repairBusy?: boolean;
  onLog: (category: string, action: string, status?: 'ok' | 'aviso' | 'erro') => void;
}

export function SettingsView({
  backups,
  onCreateManualBackup,
  onRestoreBackup,
  onRestoreAll,
  logs,
  externalTools,
  onUpdateExternalTool,
  onApplyTier,
  onRunAutoGpu,
  onRunSystemRepair,
  gpuBusy = false,
  repairBusy = false,
  onLog,
}: SettingsViewProps) {
  const handleExportLogs = (kind: 'txt' | 'json') => {
    if (kind === 'json') {
      downloadTextFile(
        JSON.stringify(logs, null, 2),
        'sapekas-logs.json',
        'application/json;charset=utf-8'
      );
    } else {
      downloadTextFile(formatLogsAsTxt(logs), 'sapekas-logs.txt');
    }
    onLog('Configurações', `Logs exportados em formato ${kind.toUpperCase()}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
            Sistema, Backups & Restauração
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Configurações e Restauração
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Aplique pacotes completos em segundo plano, restaure configurações anteriores e acompanhe o histórico do aplicativo.
          </p>
        </div>

        <button
          type="button"
          onClick={onRestoreAll}
          className="sapekas-btn-ghost inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-[var(--status-err)] whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Restaurar Tudo</span>
        </button>
      </div>

      {/* 3-Column Quick Tier Cards */}
      <section aria-label="Pacotes rápidos" className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(
          [
            [
              'tier-basico',
              'Otimização Básica',
              'Energia, Game Mode, Mouse 1:1, teclado rápido e rede estável.',
            ],
            [
              'tier-medio',
              'Otimização Intermediária',
              'Agendamento de GPU, prioridade de jogos, memória RAM e baixa latência.',
            ],
            [
              'tier-avancado',
              'Otimização Avançada',
              'Pacote completo com ajustes de timer, energia PCIe/USB e GPU.',
            ],
          ] as const
        ).map(([id, title, desc]) => (
          <div
            key={id}
            className="sapekas-surface flex flex-col justify-between gap-4 rounded-2xl p-4"
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--text-primary)]">{title}</div>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">{desc}</p>
            </div>
            <button
              type="button"
              onClick={() => onApplyTier(id)}
              className="sapekas-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aplicar otimização</span>
            </button>
          </div>
        ))}
      </section>

      {/* Integrated Automatic System Actions */}
      <section aria-label="Otimizações avançadas integradas" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <article className="sapekas-surface flex flex-col justify-between gap-4 rounded-[24px] p-5">
          <div className="flex items-start gap-3.5">
            <span className="sapekas-inset inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--accent-soft)]">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Otimização Automática de GPU (NVIDIA / AMD)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Detecta sua placa de vídeo e aplica configurações recomendadas de desempenho e baixa latência automaticamente em segundo plano.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-ok)]" aria-hidden="true" />
              <span>Solicita permissão de administrador se necessário</span>
            </span>
            <button
              type="button"
              disabled={gpuBusy}
              onClick={onRunAutoGpu}
              className="sapekas-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{gpuBusy ? 'Aplicando…' : 'Aplicar otimização'}</span>
            </button>
          </div>
        </article>

        <article className="sapekas-surface flex flex-col justify-between gap-4 rounded-[24px] p-5">
          <div className="flex items-start gap-3.5">
            <span className="sapekas-inset inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[var(--accent-soft)]">
              <Wrench className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Verificação e Reparo do Windows
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                Verifica a integridade de arquivos do sistema e garante que serviços essenciais do Windows estejam funcionando corretamente.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-ok)]" aria-hidden="true" />
              <span>Execução automática em segundo plano</span>
            </span>
            <button
              type="button"
              disabled={repairBusy}
              onClick={onRunSystemRepair}
              className="sapekas-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{repairBusy ? 'Verificando…' : 'Aplicar otimização'}</span>
            </button>
          </div>
        </article>
      </section>

      {/* External Tools (ISLC / EmptyStandbyList) */}
      <section className="sapekas-surface rounded-[24px] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Ferramentas Externas (ISLC e Standby RAM)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Aponte o caminho local de um utilitário que você já possui no computador para iniciar ou encerrar pelo painel.
            </p>
          </div>
          <ExternalLink
            className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
            aria-hidden="true"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {externalTools.map((tool) => (
            <div
              key={tool.id}
              className="sapekas-inset rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {tool.name}
                </span>
                <span
                  className={`text-xs font-medium ${
                    tool.running ? 'text-[var(--status-ok)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {tool.running ? 'Em execução' : 'Parado'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">{tool.description}</p>
              <div>
                <label
                  htmlFor={`tool-path-${tool.id}`}
                  className="block text-[11px] text-[var(--text-muted)]"
                >
                  Caminho do programa local
                </label>
                <input
                  id={`tool-path-${tool.id}`}
                  type="text"
                  value={tool.exePath}
                  onChange={(e) =>
                    onUpdateExternalTool(tool.id, { exePath: e.target.value })
                  }
                  placeholder={
                    tool.id === 'islc'
                      ? 'C:\\Ferramentas\\ISLC\\Intelligent standby list cleaner ISLC.exe'
                      : 'C:\\Ferramentas\\EmptyStandbyList.exe'
                  }
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!tool.exePath.trim()}
                  onClick={() => {
                    const nextRunning = !tool.running;
                    onUpdateExternalTool(tool.id, { running: nextRunning });
                    onLog(
                      'Ferramentas Externas',
                      `${tool.name}: ${nextRunning ? 'iniciado' : 'encerrado'} (${tool.exePath}).`
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                    tool.running ? 'sapekas-btn-ghost text-[var(--status-err)]' : 'sapekas-btn-primary'
                  }`}
                >
                  {tool.running ? (
                    <>
                      <Square className="h-3 w-3" aria-hidden="true" />
                      <span>Encerrar</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Iniciar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Backups & Audit Logs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="sapekas-surface rounded-[24px] p-5 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Backups Automáticos ({backups.length})
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Pontos de restauração salvos antes de cada alteração.
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateManualBackup}
              className="sapekas-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Criar Backup Manual</span>
            </button>
          </div>

          {backups.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Nenhum backup registrado ainda. Um ponto de restauração é criado automaticamente ao aplicar qualquer otimização.
            </p>
          ) : (
            <ul className="max-h-56 space-y-2 overflow-y-auto pr-1">
              {backups.map((snap) => (
                <li
                  key={snap.id}
                  className="sapekas-inset flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {snap.reason}
                    </div>
                    <div className="font-mono text-[11px] text-[var(--text-muted)]">
                      {snap.createdAt} · {snap.appliedTweakIds.length} ativas · DNS {snap.dnsId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreBackup(snap)}
                    className="sapekas-btn-ghost rounded-lg px-2.5 py-1 text-xs font-medium shrink-0"
                  >
                    Restaurar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="sapekas-surface rounded-[24px] p-5 lg:col-span-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Logs de Execução ({logs.length})
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Histórico de ações executadas pelo aplicativo.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportLogs('json')}
                className="sapekas-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportLogs('txt')}
                className="sapekas-btn-ghost inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs"
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>TXT</span>
              </button>
            </div>
          </div>

          <div className="sapekas-inset max-h-56 space-y-1.5 overflow-y-auto rounded-2xl p-3 font-mono text-[11px]">
            {logs.length === 0 ? (
              <div className="text-[var(--text-muted)]">Nenhum evento registrado.</div>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className="leading-relaxed text-[var(--text-secondary)]"
                >
                  <span className="text-[var(--text-muted)]">[{entry.timestamp}]</span>{' '}
                  <span
                    className={
                      entry.status === 'ok'
                        ? 'text-[var(--status-ok)]'
                        : entry.status === 'aviso'
                        ? 'text-[var(--status-warn)]'
                        : 'text-[var(--status-err)]'
                    }
                  >
                    [{entry.category}]
                  </span>{' '}
                  <span className="text-[var(--text-primary)]">{entry.action}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
