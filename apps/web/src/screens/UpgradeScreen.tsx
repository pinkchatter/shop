import { UPGRADE_MAX_ITEMS, UPGRADE_RETURN, upgradeChance, type Item, type UpgradeResult } from '@stellz/shared';
import { useQueryClient } from '@tanstack/react-query';
import confetti from 'canvas-confetti';
import { Check, Plus, ShieldCheck } from 'lucide-react';
import { animate, motion, useMotionValue, type MotionValue } from 'motion/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Amount, ItemTile, rarityColor, SectionTitle } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { percent, t, tr } from '../lib/i18n';
import { refreshWallet, useCatalog, useInventory } from '../lib/queries';
import { haptic } from '../lib/telegram';
import { notifyError, ui } from '../store';

const RADIUS = 84;
const LENGTH = 2 * Math.PI * RADIUS;

/**
 * The bright arc is the winning share of the ring and the pointer stops at the roll,
 * so the upgrade succeeds exactly when the pointer lands on the arc.
 */
function Wheel({ chance, angle, children }: { chance: number; angle: MotionValue<number>; children: ReactNode }) {
  const id = useId();
  return (
    <div className="relative aspect-square w-[40vw] max-w-[160px]">
      <svg viewBox="0 0 200 200" className="h-full w-full -rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#34d399" />
            <stop offset="1" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r={RADIUS} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="14" />
        <circle
          cx="100"
          cy="100"
          r={RADIUS}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth="14"
          strokeDasharray={`${chance * LENGTH} ${LENGTH}`}
          style={{ transition: 'stroke-dasharray 0.35s ease' }}
        />
      </svg>
      <motion.div className="absolute inset-0" style={{ rotate: angle }}>
        <span className="absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 border-x-[8px] border-t-[14px] border-x-transparent border-t-white drop-shadow-[0_2px_6px_rgba(0,0,0,.6)]" />
      </motion.div>
      <div className="absolute inset-0 grid place-items-center px-6 text-center">{children}</div>
    </div>
  );
}

function Slot({
  label,
  items,
  value,
  dim,
  onClick,
}: {
  label: string;
  items: Item[];
  value: number;
  dim: boolean;
  onClick: () => void;
}) {
  const [first] = items;
  return (
    <button
      onClick={onClick}
      className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-white/8 bg-white/4 px-1 py-3"
    >
      <span className="text-[11px] text-muted">{label}</span>
      <span className={`relative grid h-12 w-12 place-items-center transition ${dim ? 'opacity-35 grayscale' : ''}`}>
        {first ? (
          <img src={first.image} alt="" className="h-12 w-12 drop-shadow-[0_8px_10px_rgba(0,0,0,.45)]" />
        ) : (
          <span className="grid h-11 w-11 place-items-center rounded-full border border-dashed border-white/20 text-white/40">
            <Plus size={18} />
          </span>
        )}
        {items.length > 1 && (
          <span className="absolute -right-2 -top-1 rounded-full bg-violet px-1.5 text-[11px] font-bold">
            +{items.length - 1}
          </span>
        )}
      </span>
      {first ? <Amount value={value} size={12} className="text-[12px]" /> : <span className="text-[12px] text-white/35">—</span>}
    </button>
  );
}

interface Round {
  items: Item[];
  stake: number;
  target: Item;
  chance: number;
}

export function UpgradeScreen() {
  const qc = useQueryClient();
  const { data: entries } = useInventory();
  const { data: catalog } = useCatalog();
  const [picked, setPicked] = useState<number[]>([]);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [list, setList] = useState<'items' | 'targets'>('items');
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'result'>('idle');
  const [round, setRound] = useState<Round | null>(null);
  const [result, setResult] = useState<UpgradeResult | null>(null);
  const angle = useMotionValue(0);
  const spin = useRef<{ stop(): void } | null>(null);

  useEffect(() => () => spin.current?.stop(), []);

  if (!entries || !catalog) return null;

  const staked = entries.filter((entry) => picked.includes(entry.id));
  const stake = staked.reduce((sum, entry) => sum + entry.item.value, 0);
  const targets = catalog.items.flatMap((item) => {
    const chance = upgradeChance(stake, item.value);
    return chance === null ? [] : [{ item, chance }];
  });
  const chosen = targets.find(({ item }) => item.id === targetId);
  // While a round plays out the wheel keeps showing what was staked, not the selection being rebuilt.
  const shown: Round | null =
    round ?? (chosen ? { items: staked.map((entry) => entry.item), stake, target: chosen.item, chance: chosen.chance } : null);
  const busy = phase !== 'idle';

  function toggle(id: number) {
    haptic.tick();
    const adding = !picked.includes(id);
    if (adding && staked.length >= UPGRADE_MAX_ITEMS) return ui().showToast(t('up.limit', { n: UPGRADE_MAX_ITEMS }), 'error');
    // Built from the latest selection, so two quick taps never overwrite each other.
    setPicked((current) => {
      const live = current.filter((other) => other !== id && entries!.some((entry) => entry.id === other));
      return adding && live.length < UPGRADE_MAX_ITEMS ? [...live, id] : live;
    });
  }

  async function run() {
    if (!chosen) return;
    const playing: Round = { items: staked.map((entry) => entry.item), stake, target: chosen.item, chance: chosen.chance };
    setRound(playing);
    setPhase('spinning');
    haptic.tap();
    try {
      const outcome = await api<UpgradeResult>('/upgrade', {
        inventoryIds: staked.map((entry) => entry.id),
        targetId: chosen.item.id,
        version: catalog!.version,
      });
      setRound({ ...playing, chance: outcome.chance });
      angle.set(0);
      const controls = animate(angle, 360 * 6 + outcome.proof.roll * 360, { duration: 4.6, ease: [0.12, 0.6, 0.1, 1] });
      spin.current = controls;
      await controls;

      setResult(outcome);
      setPhase('result');
      setPicked([]);
      setTargetId(null);
      setList('items');
      refreshWallet(qc);
      if (outcome.won) {
        haptic.success();
        const colors = [rarityColor[outcome.target.rarity], '#ffffff', '#34d399'];
        void confetti({ particleCount: 120, spread: 80, startVelocity: 36, origin: { y: 0.35 }, colors });
      } else {
        haptic.error();
      }
    } catch (error) {
      setPhase('idle');
      setRound(null);
      // Prices moved while the screen was open: load the new values before the player tries again.
      if (error instanceof ApiError && error.code === 'prices_changed') void qc.invalidateQueries({ queryKey: ['cases'] });
      if (error instanceof ApiError && error.code === 'item_not_found') void qc.invalidateQueries({ queryKey: ['inventory'] });
      notifyError(error);
    }
  }

  function reset() {
    setPhase('idle');
    setRound(null);
    setResult(null);
    setList('items');
    angle.set(0);
  }

  return (
    <div className="px-4">
      <SectionTitle
        aside={
          <button
            onClick={() => ui().set({ fairnessOpen: true })}
            className="flex h-8 items-center gap-1.5 rounded-full px-2 text-[12px] font-medium text-mint"
          >
            <ShieldCheck size={14} />
            {t('profile.fair')}
          </button>
        }
      >
        {t('up.title')}
      </SectionTitle>
      <p className="-mt-1.5 mb-3 text-[13px] leading-snug text-muted">{t('up.text')}</p>

      <section className="card p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5">
          <Slot
            label={t('up.stake')}
            items={shown?.items ?? staked.map((entry) => entry.item)}
            value={shown?.stake ?? stake}
            dim={phase === 'result'}
            onClick={() => !busy && setList('items')}
          />
          <Wheel chance={shown?.chance ?? 0} angle={angle}>
            {phase === 'result' && result ? (
              <div className={`font-display text-[17px] font-bold leading-tight ${result.won ? 'text-mint' : 'text-rose-300'}`}>
                {t(result.won ? 'up.won' : 'up.lost')}
              </div>
            ) : (
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{t('up.chance')}</div>
                <div className="mt-1 font-display text-[22px] font-bold leading-none tabular-nums">
                  {shown ? `${percent(shown.chance * 100)}%` : '—'}
                </div>
                {shown && <div className="mt-1.5 text-[12px] text-muted">×{(shown.target.value / shown.stake).toFixed(2)}</div>}
              </div>
            )}
          </Wheel>
          <Slot
            label={t('up.target')}
            items={shown ? [shown.target] : []}
            value={shown?.target.value ?? 0}
            dim={phase === 'result' && !result?.won}
            onClick={() => !busy && setList('targets')}
          />
        </div>

        {phase === 'result' && result && (
          <p className="mt-3 text-center text-[13px] text-muted">
            {result.won ? t('up.wonText', { name: tr(result.target.name) }) : t('up.lostText')}
          </p>
        )}

        {phase === 'spinning' ? (
          <button className="btn btn-primary mt-4 w-full" disabled>
            {t('up.spinning')}
          </button>
        ) : phase === 'result' ? (
          <button className="btn btn-ghost mt-4 w-full" onClick={reset}>
            {t('up.again')}
          </button>
        ) : !staked.length ? (
          <button className="btn btn-ghost mt-4 w-full" onClick={() => setList('items')}>
            {t('up.pickItems')}
          </button>
        ) : !chosen ? (
          <button className="btn btn-primary mt-4 w-full" onClick={() => setList('targets')}>
            {t('up.pickTarget')}
          </button>
        ) : (
          <button className="btn btn-gold mt-4 w-full" onClick={run}>
            {t('up.go')}
          </button>
        )}

        <p className="mt-3 text-center text-[11px] leading-snug text-white/40">
          {t('up.rule', { percent: Math.round(UPGRADE_RETURN * 100) })}
        </p>
      </section>

      <div className={`mt-5 transition-opacity ${busy ? 'pointer-events-none opacity-40' : ''}`}>
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-2xl bg-white/6 p-1">
          {(['items', 'targets'] as const).map((id) => (
            <button
              key={id}
              onClick={() => setList(id)}
              aria-pressed={list === id}
              className={`h-10 rounded-xl text-[14px] font-semibold transition-colors ${
                list === id ? 'bg-white/12 text-white' : 'text-white/50'
              }`}
            >
              {id === 'items' ? `${t('up.yours')}${staked.length ? ` · ${staked.length}` : ''}` : t('up.target')}
            </button>
          ))}
        </div>

        {list === 'items' ? (
          entries.length ? (
            <div className="grid grid-cols-3 gap-2.5">
              {entries.map((entry) => {
                const on = picked.includes(entry.id);
                return (
                  <div key={entry.id} className="relative">
                    <ItemTile
                      item={entry.item}
                      onClick={() => toggle(entry.id)}
                      className={`w-full ${on ? 'outline-2 -outline-offset-2 outline-mint' : ''}`}
                    />
                    {on && (
                      <span className="pointer-events-none absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-mint text-[#062b1f]">
                        <Check size={13} strokeWidth={3} />
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="card flex flex-col items-center px-6 py-8 text-center">
              <img src="/art/ui-empty.webp" alt="" className="h-20 w-20 animate-float" />
              <h3 className="mt-3 font-display text-[16px] font-bold">{t('up.empty.title')}</h3>
              <p className="mt-1.5 text-[14px] text-muted">{t('up.empty.text')}</p>
              <button className="btn btn-primary mt-5" onClick={() => ui().set({ tab: 'cases' })}>
                {t('inv.empty.cta')}
              </button>
            </div>
          )
        ) : !targets.length ? (
          <p className="card px-6 py-8 text-center text-[14px] text-muted">
            {t(staked.length ? 'up.noTargets' : 'up.firstItems')}
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2.5">
            {targets.map(({ item, chance }) => {
              const on = item.id === targetId;
              return (
                <div key={item.id} className="relative">
                  <ItemTile
                    item={item}
                    onClick={() => {
                      haptic.tick();
                      setTargetId(on ? null : item.id);
                    }}
                    className={`w-full pt-7 ${on ? 'outline-2 -outline-offset-2 outline-mint' : ''}`}
                  />
                  <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/45 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white/70">
                    {percent(chance * 100)}%
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
