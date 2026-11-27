import { Check, Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ScriptFormat, ScriptOptions, TweakModule } from '../types/optimizer';
import {
  generateExecutableScript,
  getScriptFilename,
  triggerFileDownload,
} from '../utils/optimizer';

interface ScriptInspectorProps {
  selectedTweaks: TweakModule[];
  scriptOptions: ScriptOptions;
  onChangeOptions: (next: ScriptOptions) => void;
  activeFormat: ScriptFormat;
  onChangeFormat: (fmt: ScriptFormat) => void;
}

const FORMAT_TABS: { id: ScriptFormat; label: string; desc: string }[] = [
  {
    id: 'bat',
    label: 'Executável .bat',
    desc: 'Clique duplo direto no Windows com elevação automática.',
  },
  {
    id: 'ps1',
    label: 'PowerShell .ps1',
    desc: 'Script moderno com cmdlets nativos e log colorido.',
  },
  {
    id: 'reg',
    label: 'Registro .reg',
    desc: 'Apenas chaves de Registro do Windows para importação direta.',
  },
  {
    id: 'revert-bat',
    label: 'Reversão .bat',
    desc: 'Desfaz cada ajuste selecionado para o padrão do sistema.',
  },
];

export function ScriptInspector({
  selectedTweaks,
  scriptOptions,
  onChangeOptions,
  activeFormat,
  onChangeFormat,
}: ScriptInspectorProps) {
  const [copied, setCopied] = useState(false);

  const generatedCode = useMemo(
    () => generateExecutableScript(selectedTweaks, activeFormat, scriptOptions),
    [selectedTweaks, activeFormat, scriptOptions]
  );

  const filename = useMemo(
    () => getScriptFilename(activeFormat, scriptOptions.profileName),
    [activeFormat, scriptOptions.profileName]
  );

  const lines = useMemo(() => generatedCode.split(/\r?\n/), [generatedCode]);
  const activeTabInfo =
    FORMAT_TABS.find((t) => t.id === activeFormat) ?? FORMAT_TABS[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = generatedCode;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = () => {
    triggerFileDownload(generatedCode, filename);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111318]">
            Compilador de Script Executável
          </h1>
          <p className="mt-1 text-sm text-[#525A6B]">
            Código gerado em tempo real a partir dos {selectedTweaks.length} módulos ativos. Zero binários opacos — tudo legível antes de executar.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE2EA] bg-white px-4 py-2 text-xs font-medium text-[#111318] transition-colors hover:bg-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copiar Script</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={selectedTweaks.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:bg-[#94A3B8] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Baixar {filename}</span>
          </button>
        </div>
      </div>

      {/* Format & build options bar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-4">
          <section className="rounded-xl border border-[#DDE2EA] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#111318]">
              Formato do Executável
            </h2>
            <div className="mt-3 space-y-1.5" role="group" aria-label="Formato do arquivo">
              {FORMAT_TABS.map((tab) => {
                const isActive = activeFormat === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeFormat(tab.id)}
                    aria-pressed={isActive}
                    className={`w-full rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                      isActive
                        ? 'border-[#1D4ED8] bg-[#EEF2FF]/70 text-[#111318]'
                        : 'border-[#EAEFF5] bg-white text-[#334155] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <div className="text-xs font-semibold">{tab.label}</div>
                    <div className="mt-0.5 text-[11px] text-[#525A6B]">{tab.desc}</div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-[#DDE2EA] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#111318]">
              Opções de Segurança
            </h2>
            <div className="mt-3 space-y-3 text-sm">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={scriptOptions.includeRestorePoint}
                  onChange={(e) =>
                    onChangeOptions({
                      ...scriptOptions,
                      includeRestorePoint: e.target.checked,
                    })
                  }
                  disabled={activeFormat === 'reg' || activeFormat === 'revert-bat'}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#1D4ED8]"
                />
                <span>
                  <span className="block text-xs font-medium text-[#111318]">
                    Criar Ponto de Restauração
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    Executa Checkpoint-Computer antes de qualquer alteração.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={scriptOptions.requireAdminElevation}
                  onChange={(e) =>
                    onChangeOptions({
                      ...scriptOptions,
                      requireAdminElevation: e.target.checked,
                    })
                  }
                  disabled={activeFormat === 'reg'}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#1D4ED8]"
                />
                <span>
                  <span className="block text-xs font-medium text-[#111318]">
                    Elevação Automática (UAC)
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    Solicita permissão de Administrador automaticamente ao abrir.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={scriptOptions.pauseAtEnd}
                  onChange={(e) =>
                    onChangeOptions({
                      ...scriptOptions,
                      pauseAtEnd: e.target.checked,
                    })
                  }
                  disabled={activeFormat === 'reg'}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#1D4ED8]"
                />
                <span>
                  <span className="block text-xs font-medium text-[#111318]">
                    Manter janela aberta no final
                  </span>
                  <span className="block text-[11px] text-[#64748B]">
                    Permite revisar o resultado antes de fechar o terminal.
                  </span>
                </span>
              </label>
            </div>
          </section>

          <section className="rounded-xl border border-[#DDE2EA] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#111318]">
              Como executar no Windows
            </h2>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-[#525A6B]">
              <li>1. Baixe o arquivo <span className="font-mono text-[#111318]">{filename}</span>.</li>
              <li>2. Clique duas vezes (ou botão direito → Executar como Administrador).</li>
              <li>3. Para desfazer tudo depois, baixe e execute a aba <span className="font-medium text-[#111318]">Reversão .bat</span>.</li>
            </ol>
          </section>
        </div>

        {/* Code editor viewport */}
        <div className="lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-[#1F2430] bg-[#111318]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F2430] px-5 py-3 text-xs text-[#94A3B8]">
              <div className="flex items-center gap-2 font-mono text-[#E2E8F0]">
                <span>{filename}</span>
                <span aria-hidden="true" className="text-[#475569]">·</span>
                <span className="text-[#94A3B8]">{lines.length} linhas</span>
              </div>
              <span>{activeTabInfo.label}</span>
            </div>

            <div className="max-h-[560px] overflow-auto p-5 font-mono text-xs leading-6">
              <pre data-testid="generated-script-preview" className="text-[#E2E8F0]">
                {lines.map((line, i) => {
                  const isComment =
                    line.trim().startsWith('#') ||
                    line.trim().startsWith(';') ||
                    line.trim().startsWith('echo ');
                  return (
                    <div key={i} className="flex gap-4">
                      <span
                        aria-hidden="true"
                        className="w-7 shrink-0 select-none text-right tabular-nums text-[#475569]"
                      >
                        {i + 1}
                      </span>
                      <span
                        className={`whitespace-pre ${
                          isComment ? 'text-[#93C5FD]' : 'text-[#E2E8F0]'
                        }`}
                      >
                        {line || ' '}
                      </span>
                    </div>
                  );
                })}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
