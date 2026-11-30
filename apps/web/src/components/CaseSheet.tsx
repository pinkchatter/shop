import type { CaseDrop, CaseInfo, Item, OpenResult } from '@stellz/shared';
import { useQueryClient } from '@tanstack/react-query';
import confetti from 'canvas-confetti';
import { Plus, ShieldCheck } from 'lucide-react';
import { animate, AnimatePresence, motion, useMotionValue } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, ApiError } from '../lib/api';
import { clock, t, time, tr } from '../lib/i18n';
import { patchMe, refreshWallet, useCases, useCatalog, useCountdown, useMe, useSell } from '../lib/queries';
import { haptic } from '../lib/telegram';
import { notifyError, ui, useUI } from '../store';
import { Sheet } from './Sheet';
import { Amount, ItemTile, rarityColor } from './ui';

const CELL = 104;
const GAP = 8;
const STEP = CELL + GAP;
const COUNT = 46;
/** Strip position the reel stops on; the server's drop is placed there. */
const WINNER = 40;
const START = 3;

function sample(drops: CaseDrop[]): Item {
  let ticket = Math.random() * 100;
  for (const drop of drops) {
    ticket -= drop.chance;
    if (ticket < 0) return drop.item;
  }
  return drops[drops.length - 1].item;
}

const percent = (chance: number) => (chance >= 1 ? chance.toFixed(1) : chance >= 0.01 ? chance.toFixed(2) : chance.toFixed(4));

/** Filler cells follow the real odds; only the winner cell carries the outcome, which the server already decided. */
const makeStrip = (drops: CaseDrop[], winner?: Item) =>
  Array.from({ length: COUNT }, (_, i) => (winner && i === WINNER ? winner : sample(drops)));

export function CaseSheet() {
  const caseId = useUI((s) => s.caseId);
  const { data: cases = [] } = useCases();
  const info = cases.find((c) => c.id === caseId);
  // Keep rendering the last case while the sheet slides away.
  const shown = useRef(info);
  if (info) shown.current = info;

  return (
    <Sheet
      open={Boolean(info)}
      onClose={() => ui().set({ caseId: null })}
      title={shown.current ? tr(shown.current.name) : ''}
      full
    >
      {shown.current && <CaseView key={shown.current.id} info={shown.current} />}
    </Sheet>
  );
}

function CaseView({ info }: { info: CaseInfo }) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: catalog } = useCatalog();
  const sell = useSell();
  const [strip, setStrip] = useState(() => makeStrip(info.drops));
  const [phase, setPhase] = useState<'idle' | 'spinning' | 'result'>('idle');
  const [result, setResult] = useState<OpenResult | null>(null);
  const [selling, setSelling] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const spin = useRef<{ stop(): void } | null>(null);
  const cooldown = useCountdown(info.free ? (me?.freeCaseAt ?? null) : null);

  /** Strip offset that puts cell `index` under the marker. */
  const offsetFor = (index: number) => (viewport.current?.clientWidth ?? 390) / 2 - (index * STEP + CELL / 2);

  useLayoutEffect(() => {
    x.set(offsetFor(START));
    return () => spin.current?.stop();
  }, []);

  useEffect(() => {
    if (phase !== 'result' || !result) return;
    // Celebrate only real wins: a drop worth less than the case cost is not one.
    const { item } = result;
    const won = info.free ? item.rarity !== 'common' : item.value > info.price;
    if (!won) return;
    const color = rarityColor[item.rarity];
    void confetti({ particleCount: 110, spread: 85, startVelocity: 38, origin: { y: 0.42 }, colors: [color, '#ffffff', '#ffc94d'] });
  }, [phase, result]);

  async function open() {
    setPhase('spinning');
    haptic.tap();
    try {
      const opened = await api<OpenResult>(`/cases/${info.id}/open`, { version: catalog?.version });
      patchMe(qc, { balance: opened.balance, freeCaseAt: opened.freeCaseAt });
      setStrip(makeStrip(info.drops, opened.item));
      x.set(offsetFor(START));

      let lastCell = START;
      const stopTicks = x.on('change', (value) => {
        const cell = Math.floor((offsetFor(0) + CELL / 2 - value) / STEP);
        if (cell !== lastCell) {
          lastCell = cell;
          haptic.tick();
        }
      });
      // Stop off-centre so the reel does not look scripted.
      const landing = offsetFor(WINNER) + (Math.random() - 0.5) * CELL * 0.7;
      spin.current = animate(x, landing, { duration: 5.6, ease: [0.1, 0.7, 0.1, 1] });
      await spin.current;
      stopTicks();

      setResult(opened);
      setPhase('result');
      haptic.success();
      refreshWallet(qc);
    } catch (error) {
      setPhase('idle');
      if (error instanceof ApiError && error.code === 'insufficient_funds') ui().set({ topUpOpen: true });
      // Prices moved while the sheet was open: load the new odds before the player tries again.
      if (error instanceof ApiError && error.code === 'prices_changed') void qc.invalidateQueries({ queryKey: ['cases'] });
      notifyError(error);
    }
  }

  async function sellResult() {
    if (!result) return;
    setSelling(true);
    try {
      await sell(result.inventoryId);
      ui().showToast(t('inv.sold', { amount: result.item.value }));
      setPhase('idle');
    } catch (error) {
      notifyError(error);
    } finally {
      setSelling(false);
    }
  }

  const balance = me?.balance ?? 0;
  const canAfford = info.free || balance >= info.price;

  return (
    <div className="pt-1">
      <div className="relative -mx-5 border-y border-white/8 bg-black/30">
        <div
          ref={viewport}
          className="relative h-[156px] overflow-hidden"
          style={{ maskImage: 'linear-gradient(90deg, transparent, #000 16%, #000 84%, transparent)' }}
        >
          <motion.div className="absolute left-0 top-3 flex" style={{ x, gap: GAP }}>
            {strip.map((item, i) => (
              <ItemTile key={i} item={item} className="h-[132px] w-[104px] shrink-0 justify-center" />
            ))}
          </motion.div>
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-gradient-to-b from-gold via-gold/30 to-gold shadow-[0_0_12px_rgba(255,201,77,.9)]" />
        <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-gold" />
        <div className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 border-x-[7px] border-b-[9px] border-x-transparent border-b-gold" />
      </div>

      <div className="mt-5">
        {phase === 'spinning' ? (
          <button className="btn btn-primary w-full" disabled>
            {t('case.opening')}
          </button>
        ) : cooldown > 0 ? (
          <button className="btn btn-ghost w-full tabular-nums" disabled>
            {t('case.availableIn', { time: clock(cooldown) })}
          </button>
        ) : !canAfford ? (
          <button className="btn btn-gold w-full" onClick={() => ui().set({ topUpOpen: true })}>
            {t('case.topup')}
          </button>
        ) : (
          <button className="btn btn-primary w-full" onClick={open}>
            {info.free ? (
              t('case.openFree')
            ) : (
              <>
                {t('case.open')} <Amount value={info.price} size={16} />
              </>
            )}
          </button>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <button
          onClick={() => ui().set({ topUpOpen: true })}
          className="flex h-9 items-center gap-2 rounded-full border border-white/10 bg-white/6 pl-3 pr-1"
        >
          <Amount value={balance} size={14} className="text-[14px]" />
          <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-violet to-cyan">
            <Plus size={15} strokeWidth={3} />
          </span>
        </button>
        <button
          onClick={() => ui().set({ fairnessOpen: true })}
          className="flex h-9 items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-mint"
        >
          <ShieldCheck size={16} />
          {t('profile.fair')}
        </button>
      </div>

      <h3 className="mt-7 font-display text-[16px] font-bold">{t('case.contents')}</h3>
      <p className="mb-3 mt-1 text-[12px] text-muted">
        {catalog && t('case.pricesAt', { time: time(catalog.pricesAt) })}
      </p>
      <div className="grid grid-cols-3 gap-2.5">
        {info.drops.map(({ item, chance }) => (
          <div key={item.id} className="relative">
            <ItemTile item={item} className="w-full pt-7" />
            <span className="absolute left-2 top-2 rounded-md bg-black/45 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white/70">
              {percent(chance)}%
            </span>
          </div>
        ))}
      </div>

      {createPortal(
        <AnimatePresence>
          {phase === 'result' && result && (
            <ResultOverlay
              key={result.openingId}
              item={result.item}
              selling={selling}
              onKeep={() => setPhase('idle')}
              onSell={sellResult}
            />
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}

function ResultOverlay({
  item,
  selling,
  onKeep,
  onSell,
}: {
  item: Item;
  selling: boolean;
  onKeep: () => void;
  onSell: () => void;
}) {
  const color = rarityColor[item.rarity];
  return (
    <motion.div
      className="fixed inset-0 z-[70] grid place-items-center bg-[#05060f]/90 p-6 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="flex w-full max-w-xs flex-col items-center text-center">
        <span className="text-[12px] font-semibold uppercase tracking-[0.24em] text-white/50">{t('result.title')}</span>
        <div className="relative my-3 grid h-60 w-60 place-items-center">
          <div
            className="absolute inset-0 animate-rays rounded-full"
            style={{
              background: `repeating-conic-gradient(${color}00 0deg 10deg, ${color}70 10deg 20deg)`,
              maskImage: 'radial-gradient(circle, #000 12%, transparent 68%)',
            }}
          />
          <div className="absolute inset-12 rounded-full opacity-50 blur-2xl" style={{ background: color }} />
          <motion.img
            src={item.image}
            alt=""
            className="relative h-40 w-40 drop-shadow-[0_18px_24px_rgba(0,0,0,.5)]"
            initial={{ scale: 0.3, rotate: -14 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 11, stiffness: 150 }}
          />
        </div>
        <span className="text-[12px] font-bold uppercase tracking-[0.18em]" style={{ color }}>
          {t(`rarity.${item.rarity}`)}
        </span>
        <h3 className="mt-1.5 font-display text-[24px] font-bold leading-tight">{tr(item.name)}</h3>
        <Amount value={item.value} size={20} className="mt-2 text-[20px]" />
        <button className="btn btn-primary mt-8 w-full" onClick={onKeep}>
          {t('result.keep')}
        </button>
        <button className="btn btn-ghost mt-3 w-full" onClick={onSell} disabled={selling}>
          {t('result.sell')} <Amount value={item.value} size={15} />
        </button>
      </div>
    </motion.div>
  );
}
