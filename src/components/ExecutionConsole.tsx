import { Check, Download, Play, RotateCcw, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ExecutionStepLog, TweakModule } from '../types/optimizer';

interface ExecutionConsoleProps {
  selectedTweaks: TweakModule[];
  includeRestorePoint: boolean;
  onDownloadBat: () => void;
  onDownloadRevert: () => void;
}

export function ExecutionConsole({
  selectedTweaks,
  includeRestorePoint,
  onDownloadBat,
  onDownloadRevert,
}: ExecutionConsoleProps) {
  const [status, setStatus] = useState<'idle' | 'running' | 'completed'>('idle');
  const [steps, setSteps] = useState<ExecutionStepLog[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerRef = useRef<number | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  const buildStepQueue = (): ExecutionStepLog[] => {
    const queue: ExecutionStepLog[] = [];
    if (includeRestorePoint && selectedTweaks.length > 0) {
      queue.push({
        tweakId: '__restore__',
        title: 'Criar Ponto de Restauração do Windows',
        command:
          'Checkpoint-Computer -Description "Kinetik Pre-Otimizacao" -RestorePointType MODIFY_SETTINGS',
        status: 'pending',
        durationMs: 180,
      });
    }
    selectedTweaks.forEach((tweak, i) => {
      queue.push({
        tweakId: tweak.id,
        title: tweak.title,
        command: tweak.applyCmd,
        status: 'pending',
        durationMs: 90 + ((i * 37) % 110),
      });
    });
    return queue;
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  // Reset simulation cleanly if user modifies module selection while idle or completed
  useEffect(() => {
    if (status !== 'running') {
      setStatus('idle');
      setSteps([]);
      setCurrentIndex(-1);
      setElapsedMs(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTweaks.length, includeRestorePoint]);

  useEffect(() => {
    if (logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [currentIndex, steps.length]);

  const stopSimulation = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setStatus('idle');
    setSteps([]);
    setCurrentIndex(-1);
    setElapsedMs(0);
  };

  const runSimulation = () => {
    if (selectedTweaks.length === 0) return;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }

    const queue = buildStepQueue();
    setSteps(queue);
    setStatus('running');
    setElapsedMs(0);

    let idx = 0;
    let totalTime = 0;

    const advance = () => {
      if (idx >= queue.length) {
        setStatus('completed');
        setCurrentIndex(queue.length - 1);
        timerRef.current = null;
        return;
      }

      setCurrentIndex(idx);
      setSteps((prev) =>
        prev.map((item, i) => {
          if (i < idx) return { ...item, status: 'done' };
          if (i === idx) return { ...item, status: 'running' };
          return item;
        })
      );

      const stepDelay = queue[idx].durationMs;
      timerRef.current = window.setTimeout(() => {
        totalTime += stepDelay;
        setElapsedMs(totalTime);
        setSteps((prev) =>
          prev.map((item, i) => (i <= idx ? { ...item, status: 'done' } : item))
        );
        idx += 1;
        advance();
      }, stepDelay);
    };

    advance();
  };

  const completedCount = steps.filter((s) => s.status === 'done').length;
  const totalSteps =
    steps.length > 0
      ? steps.length
      : selectedTweaks.length + (includeRestorePoint && selectedTweaks.length > 0 ? 1 : 0);
  const progressPct =
    totalSteps > 0 && steps.length > 0
      ? Math.round((completedCount / totalSteps) * 100)
      : 0;

  return (
    <section
      aria-label="Simulador de Execução e Compilação"
      className="flex flex-col justify-between rounded-xl border border-[#1F2430] bg-[#111318] p-6 text-[#F1F5F9]"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-white">
              Terminal de Pré-Execução
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Valide a sequência exata de comandos antes de rodar o executável no Windows.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {status === 'running' ? (
              <button
                type="button"
                onClick={stopSimulation}
                className="inline-flex items-center gap-2 rounded-lg border border-[#334155] bg-[#1E2430] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#273041] whitespace-nowrap shrink-0"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Interromper</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={runSimulation}
                disabled={selectedTweaks.length === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2563EB] disabled:cursor-not-allowed disabled:bg-[#334155] disabled:text-[#94A3B8] whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{status === 'completed' ? 'Simular Novamente' : 'Simular Execução'}</span>
              </button>
            )}

            {status === 'completed' && (
              <button
                type="button"
                onClick={stopSimulation}
                aria-label="Limpar console de execução"
                className="inline-flex items-center justify-center rounded-lg border border-[#2C3344] p-2 text-[#94A3B8] transition-colors hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Progress rail */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>
              {status === 'idle' &&
                (selectedTweaks.length > 0
                  ? `Pronto para testar ${totalSteps} etapas`
                  : 'Selecione ao menos 1 módulo para simular')}
              {status === 'running' &&
                `Executando etapa ${Math.min(currentIndex + 1, totalSteps)} de ${totalSteps}`}
              {status === 'completed' &&
                `Validação concluída · ${completedCount} etapas verificadas`}
            </span>
            <span className="font-mono tabular-nums text-[#E2E8F0]">
              {progressPct}% · {(elapsedMs / 1000).toFixed(2)}s
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1E2430]">
            <div
              className={`h-full transition-all duration-150 ${
                status === 'completed' ? 'bg-[#22C55E]' : 'bg-[#3B82F6]'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Console viewport */}
        <div
          ref={logContainerRef}
          data-testid="execution-console-log"
          className="mt-4 h-[236px] overflow-y-auto rounded-lg border border-[#222836] bg-[#0A0C10] p-4 font-mono text-xs leading-relaxed"
        >
          {steps.length === 0 ? (
            <div className="space-y-2 text-[#94A3B8]">
              <p className="text-[#CBD5E1]">
                Kinetik Executor · Modo de Inspeção Segura (Browser Dry-Run)
              </p>
              <p>
                Clique em <span className="text-white">Simular Execução</span> para percorrer os comandos abaixo sem alterar o seu sistema agora, ou clique em <span className="text-white">Baixar Executável</span> para gerar o arquivo <span className="text-[#93C5FD]">.bat</span> nativo do Windows.
              </p>
              {selectedTweaks.slice(0, 4).map((tweak, i) => (
                <div key={tweak.id} className="truncate text-[#64748B]">
                  [{i + 1}/{selectedTweaks.length}] {tweak.applyCmd}
                </div>
              ))}
              {selectedTweaks.length > 4 && (
                <div className="text-[#64748B]">
                  … mais {selectedTweaks.length - 4} comandos prontos na fila
                </div>
              )}
            </div>
          ) : (
            <ol className="space-y-2.5">
              {steps.map((step, index) => {
                if (step.status === 'pending') return null;
                return (
                  <li key={`${step.tweakId}-${index}`} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#E2E8F0]">
                        [{index + 1}/{steps.length}] {step.title}
                      </span>
                      <span
                        className={
                          step.status === 'done'
                            ? 'inline-flex items-center gap-1 text-[#4ADE80] shrink-0'
                            : 'text-[#60A5FA] shrink-0'
                        }
                      >
                        {step.status === 'done' ? (
                          <>
                            <Check className="h-3 w-3" aria-hidden="true" />
                            <span>OK · {step.durationMs}ms</span>
                          </>
                        ) : (
                          <span>Executando…</span>
                        )}
                      </span>
                    </div>
                    <div className="truncate text-[#64748B]">{step.command}</div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {/* Bottom direct export actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#1F2430] pt-4">
        <span className="text-xs text-[#94A3B8]">
          {includeRestorePoint
            ? 'Ponto de restauração incluso no script'
            : 'Sem ponto de restauração automático'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDownloadRevert}
            disabled={selectedTweaks.length === 0}
            className="rounded-md border border-[#2C3344] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:border-[#475569] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Baixar Reversão
          </button>
          <button
            type="button"
            onClick={onDownloadBat}
            disabled={selectedTweaks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#E2E8F0] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Baixar .bat</span>
          </button>
        </div>
      </div>
    </section>
  );
}
