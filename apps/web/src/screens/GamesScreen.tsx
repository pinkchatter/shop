import { Bomb, ChevronsUp } from 'lucide-react';
import { t, type Key } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { ui, useUI, type Game } from '../store';
import { MinesScreen } from './MinesScreen';
import { UpgradeScreen } from './UpgradeScreen';

const games: { id: Game; icon: typeof Bomb; label: Key }[] = [
  { id: 'upgrade', icon: ChevronsUp, label: 'up.title' },
  { id: 'mines', icon: Bomb, label: 'mines.title' },
];

export function GamesScreen() {
  const game = useUI((s) => s.game);
  return (
    <>
      <div className="mb-4 flex gap-2 px-4">
        {games.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => {
              haptic.tick();
              ui().set({ game: id });
            }}
            aria-pressed={game === id}
            className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl border text-[14px] font-semibold transition-colors ${
              game === id
                ? 'border-white/15 bg-gradient-to-b from-violet/45 to-violet/15 text-white'
                : 'border-white/8 bg-white/4 text-white/55'
            }`}
          >
            <Icon size={18} />
            {t(label)}
          </button>
        ))}
      </div>
      {game === 'upgrade' ? <UpgradeScreen /> : <MinesScreen />}
    </>
  );
}
