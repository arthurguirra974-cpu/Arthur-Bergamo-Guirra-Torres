import { Check, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import heroFiveMImg from '../../assets/images/sapekas_hero_fivem_1795696732709.jpg';
import promoTweaksImg from '../../assets/images/sapekas_promo_tweaks_1795696731234.jpg';
import type { GameProfile } from '../../types/sapekas';

interface ProfilesViewProps {
  profiles: GameProfile[];
  activeProfileId: string | null;
  appliedTweakCount: number;
  onApplyProfile: (profile: GameProfile) => void;
  onSaveCustomProfile: (name: string) => void;
  onDeleteCustomProfile: (id: string) => void;
}

const GAME_COVER_ART: Record<string, string> = {
  'prof-valorant': '/assets/aistudio/valorant-BrkivBSW_00f6c7e6.jpg',
  'prof-fortnite': '/assets/aistudio/fortnite-CTqiTGUp_8f2fd58a.jpg',
  'prof-minecraft': '/assets/aistudio/minecraft-Dw09LOUS_1ced02ba.png',
  'prof-fivem': heroFiveMImg,
  'prof-cs2': promoTweaksImg,
};

export function ProfilesView({
  profiles,
  activeProfileId,
  appliedTweakCount,
  onApplyProfile,
  onSaveCustomProfile,
  onDeleteCustomProfile,
}: ProfilesViewProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failedCovers, setFailedCovers] = useState<Record<string, boolean>>({});

  const gameProfiles = profiles.filter((p) => p.category === 'jogo');
  const tierProfiles = profiles.filter((p) => p.category === 'nivel');
  const userProfiles = profiles.filter((p) => p.category === 'usuario');

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) {
      setError('Digite um nome com pelo menos 3 caracteres.');
      return;
    }
    if (appliedTweakCount === 0) {
      setError('Ative ao menos 1 otimização antes de salvar um perfil.');
      return;
    }
    onSaveCustomProfile(name.trim());
    setName('');
    setError(null);
  };

  const renderGrid = (list: GameProfile[], showCover = false) => (
    <div
      className={`grid grid-cols-1 gap-4 ${
        showCover ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2'
      }`}
    >
      {list.map((prof) => {
        const isActive = activeProfileId === prof.id;
        const coverSrc = showCover ? GAME_COVER_ART[prof.id] : undefined;
        const hasCover = Boolean(coverSrc && !failedCovers[prof.id]);

        return (
          <article
            key={prof.id}
            className={`flex flex-col justify-between overflow-hidden rounded-[22px] border transition-colors ${
              isActive
                ? 'border-[var(--accent-soft)] bg-[var(--bg-elevated)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            <div>
              {hasCover && (
                <div className="relative h-40 w-full overflow-hidden border-b border-[var(--border-subtle)] bg-[#10071e]">
                  <img
                    src={coverSrc}
                    alt={`Capa do perfil ${prof.name}`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedCovers((prev) => ({ ...prev, [prof.id]: true }))
                    }
                    className="h-full w-full object-cover object-[50%_20%] transition-transform duration-300 hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#10071e] via-[#10071e]/35 to-transparent"
                  />
                  <div className="absolute bottom-3 left-4 right-4 flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold text-white drop-shadow-xs">
                      {prof.name}
                    </h3>
                    <span className="font-mono text-[11px] font-medium text-[#e9d5ff]">
                      {prof.tweakIds.length} tweaks
                    </span>
                  </div>
                </div>
              )}

              <div className="p-5 pb-0">
                {!hasCover && (
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold text-[var(--text-primary)]">
                      {prof.name}
                    </h3>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {prof.tweakIds.length} tweaks
                      {prof.dnsId ? ` · DNS ${prof.dnsId.toUpperCase()}` : ''}
                    </span>
                  </div>
                )}
                <p
                  className={`${
                    hasCover ? '' : 'mt-2'
                  } text-xs leading-relaxed text-[var(--text-secondary)]`}
                >
                  {prof.summary}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3.5">
              {prof.isCustom ? (
                <button
                  type="button"
                  onClick={() => onDeleteCustomProfile(prof.id)}
                  aria-label={`Excluir perfil ${prof.name}`}
                  className="inline-flex items-center gap-1 text-xs text-[var(--status-err)] hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Excluir</span>
                </button>
              ) : (
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {prof.dnsId ? `DNS ${prof.dnsId.toUpperCase()}` : 'Pré-configurado'}
                </span>
              )}

              <button
                type="button"
                onClick={() => onApplyProfile(prof)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive ? 'sapekas-btn-primary' : 'sapekas-btn-ghost'
                }`}
              >
                {isActive && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{isActive ? 'Ativo' : 'Aplicar Perfil'}</span>
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent-soft)]">
          Presets & Configurações Salvas
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          Perfis por Jogo e Nível
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Perfis pré-criados para Valorant, Fortnite, Minecraft, FiveM e CS2, pacotes por nível e seus perfis salvos localmente.
        </p>
      </div>

      <section aria-label="Perfis de jogos">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Jogos Populares
        </h2>
        {renderGrid(gameProfiles, true)}
      </section>

      <section aria-label="Níveis de otimização">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
          Pacotes por Nível (Básico / Intermediário / Avançado)
        </h2>
        {renderGrid(tierProfiles)}
      </section>

      <section
        aria-label="Meus perfis personalizados"
        className="sapekas-surface rounded-[24px] p-5 space-y-4"
      >
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Salvar Seleção Atual como Perfil ({appliedTweakCount} ativas)
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Seus perfis personalizados ficam persistidos no armazenamento local.
          </p>
        </div>

        <form onSubmit={handleCreate} noValidate className="flex flex-wrap gap-2.5">
          <label htmlFor="custom-game-profile-name" className="sr-only">
            Nome do novo perfil
          </label>
          <input
            id="custom-game-profile-name"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Ex.: Meu PC Stream + FiveM"
            className="sapekas-inset min-w-[220px] flex-1 rounded-xl px-3.5 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
          <button
            type="submit"
            className="sapekas-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Salvar Perfil</span>
          </button>
          {error && (
            <p role="alert" className="w-full text-xs text-[var(--status-err)]">
              {error}
            </p>
          )}
        </form>

        {userProfiles.length > 0 && <div className="pt-2">{renderGrid(userProfiles)}</div>}
      </section>
    </div>
  );
}
