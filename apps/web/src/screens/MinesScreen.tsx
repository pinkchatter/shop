import {
  MINES_CELLS,
  MINES_MAX_BET,
  MINES_MAX_WIN,
  MINES_MIN_BET,
  MINES_RETURN,
  minesCanOpen,
  minesMultiplier,
  minesPayout,
  type MinesGame,
  type MinesMove,
} from '@stellz/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import confetti from 'canvas-confetti';
import { Bomb, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Amount } from '../components/ui';
import { api, ApiError } from '../lib/api';
import { fmt, t } from '../lib/i18n';
import { patchMe, refreshWallet, useMe } from '../lib/queries';
import { haptic } from '../lib/telegram';
import { notifyError, ui } from '../store';

const MINE_CHOICES = [3, 5, 10, 15, 20, 24];
/** Kept while the app is open, so switching tabs does not reset the stake. */
const remembered = { bet: 25, mines: 3 };

const times = (multiplier: number) => `×${multiplier < 100 ? multiplier.toFixed(2) : fmt(Math.round(multiplier))}`;
const clampBet = (bet: number) => Math.min(MINES_MAX_BET, Math.max(MINES_MIN_BET, Math.round(bet) || MINES_MIN_BET));

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-xl bg-white/5 px-2 py-2 text-center">
      <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className="mt-1 flex justify-center font-display text-[15px] font-bold tabular-nums">{children}</div>
    </div>
  );
}

export function MinesScreen() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isPending } = useQuery({
    queryKey: ['mines'],
    queryFn: () => api<{ game: MinesGame | null }>('/mines'),
    // A finished game stays on screen until the player sets up the next one.
    refetchOnWindowFocus: false,
  });
  const [bet, setBet] = useState(remembered.bet);
  const [mines, setMines] = useState(remembered.mines);
  /** The request in flight: a cell number, or the start or cash-out button. */
  const [pending, setPending] = useState<number | 'start' | 'cashout' | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  const game = data?.game ?? null;
  const opened = game?.revealed.length ?? 0;

  // Keep the next multiplier in view as the game advances.
  useEffect(() => {
    const row = strip.current;
    const chip = row?.querySelector<HTMLElement>(`[data-step="${opened}"]`);
    if (row && chip) row.scrollTo({ left: chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
  }, [opened, game?.id]);

  if (isPending || !me) return null;

  const active = game?.status === 'active';
  const over = game !== null && !active;
  const fieldBet = game ? game.bet : bet;
  const fieldMines = game ? game.mines : mines;
  const validBet = bet >= MINES_MIN_BET && bet <= MINES_MAX_BET;
  /** Multiplier after each cell that may still be opened, in order. */
  const steps: number[] = [];
  for (let safe = 0; minesCanOpen(fieldBet, fieldMines, safe); safe++) steps.push(minesMultiplier(fieldMines, safe + 1));

  async function move(kind: NonNullable<typeof pending>, path: string, body: object): Promise<MinesGame | null> {
    setPending(kind);
    try {
      const res = await api<MinesMove>(path, body);
      qc.setQueryData(['mines'], { game: res.game });
      patchMe(qc, { balance: res.balance });
      return res.game;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'insufficient_funds') ui().set({ topUpOpen: true });
      // The screen was out of date: show the game the server has.
      if (error instanceof ApiError && error.status === 409) void qc.invalidateQueries({ queryKey: ['mines'] });
      notifyError(error);
      return null;
    } finally {
      setPending(null);
    }
  }

  function celebrate(done: MinesGame) {
    haptic.success();
    refreshWallet(qc);
    void confetti({ particleCount: 110, spread: 80, startVelocity: 36, origin: { y: 0.4 }, colors: ['#34d399', '#ffffff', '#ffc94d'] });
    ui().showToast(t('mines.wonToast', { amount: fmt(done.payout) }));
  }

  async function start() {
    remembered.bet = bet;
    remembered.mines = mines;
    haptic.tap();
    await move('start', '/mines/start', { bet, mines });
  }

  async function open(cell: number) {
    if (!active || pending !== null) return;
    const next = await move(cell, '/mines/open', { cell });
    if (!next) return;
    if (next.status === 'lost') {
      haptic.error();
      refreshWallet(qc);
    } else if (next.status === 'won') celebrate(next);
    else haptic.tick();
  }

  async function cashOut() {
    const done = await move('cashout', '/mines/cashout', {});
    if (done) celebrate(done);
  }

  /** Changing the setup clears the finished game off the field. */
  function setup(next: { bet?: number; mines?: number }) {
    if (over) qc.setQueryData(['mines'], { game: null });
    if (next.bet !== undefined) setBet(next.bet);
    if (next.mines !== undefined) setMines(next.mines);
  }

  return (
    <div className="px-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[13px] leading-snug text-muted">{t('mines.text')}</p>
        <button
          onClick={() => ui().set({ fairnessOpen: true })}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2 text-[12px] font-medium text-mint"
        >
          <ShieldCheck size={14} />
          {t('profile.fair')}
        </button>
      </div>

      <section className="card p-4">
        {active && (
          <div className="mb-3 grid grid-cols-3 gap-2">
            <Stat label={t('mines.count')}>{game.mines}</Stat>
            <Stat label={t('mines.multiplier')}>{opened ? times(game.multiplier) : '—'}</Stat>
            <Stat label={t('mines.win')}>{opened ? <Amount value={game.payout} size={14} /> : '—'}</Stat>
          </div>
        )}
        {over && (
          <div
            className={`mb-3 flex h-[52px] items-center justify-center gap-2 rounded-2xl px-4 font-display text-[15px] font-bold ${
              game.status === 'won' ? 'bg-mint/12 text-mint' : 'bg-rose-500/12 text-rose-300'
            }`}
          >
            {game.status === 'won' ? (
              <>
                {t('mines.won')} <Amount value={game.payout} size={15} /> · {times(game.multiplier)}
              </>
            ) : (
              t('mines.lost')
            )}
          </div>
        )}

        <div ref={strip} className="no-scrollbar relative -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4">
          {steps.map((multiplier, i) => (
            <span
              key={i}
              data-step={i}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold tabular-nums ${
                i < opened
                  ? 'bg-mint/15 text-mint'
                  : i === opened && active
                    ? 'bg-white/14 text-white ring-1 ring-inset ring-white/30'
                    : 'bg-white/5 text-white/45'
              }`}
            >
              {times(multiplier)}
            </span>
          ))}
        </div>

        <div className="mx-auto grid max-w-[290px] grid-cols-5 gap-2">
          {Array.from({ length: MINES_CELLS }, (_, cell) => {
            const isOpen = game?.revealed.includes(cell) ?? false;
            const isMine = game?.minesAt?.includes(cell) ?? false;
            const isHit = game?.hit === cell;
            return (
              <button
                key={cell}
                data-cell={cell}
                aria-label={`${t('mines.cell')} ${cell + 1}`}
                disabled={!active || isOpen || pending !== null}
                onClick={() => open(cell)}
                className={`grid aspect-square place-items-center rounded-xl border transition ${
                  isHit
                    ? 'border-rose-400 bg-rose-500/40'
                    : isMine
                      ? 'border-rose-400/25 bg-rose-500/10'
                      : isOpen
                        ? 'border-mint/40 bg-mint/12'
                        : `border-white/10 bg-gradient-to-b from-white/14 to-white/5 ${active ? 'active:scale-95' : ''} ${over ? 'opacity-35' : ''}`
                } ${pending === cell ? 'animate-pulse' : ''}`}
              >
                {isOpen && (
                  <motion.img
                    src="/art/star.webp"
                    alt=""
                    className="h-[62%] w-[62%] drop-shadow-[0_4px_6px_rgba(0,0,0,.4)]"
                    initial={{ scale: 0.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                  />
                )}
                {isMine && (
                  <motion.span
                    className={isHit ? 'text-white' : 'text-rose-300/80'}
                    initial={{ scale: 0.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                  >
                    <Bomb size={20} />
                  </motion.span>
                )}
              </button>
            );
          })}
        </div>

        {active ? (
          <>
            <button className="btn btn-gold mt-4 w-full" disabled={!opened || pending !== null} onClick={cashOut}>
              {t('mines.cashout')} {opened > 0 && <Amount value={game.payout} size={16} />}
            </button>
            <p className="mt-2 text-center text-[12px] text-muted">
              {opened ? t('mines.next', { x: times(steps[opened]) }) : t('mines.pickFirst')}
            </p>
          </>
        ) : (
          <>
            <div className="mb-1.5 mt-4 flex items-center justify-between text-[12px] font-medium text-muted">
              <span>{t('mines.bet')}</span>
              <span className="tabular-nums">
                {fmt(MINES_MIN_BET)}–{fmt(MINES_MAX_BET)}
              </span>
            </div>
            <div className="flex gap-1.5">
              <input
                className="field min-w-0 flex-1 tabular-nums"
                inputMode="numeric"
                aria-label={t('mines.bet')}
                value={bet || ''}
                onChange={(event) => setup({ bet: Number(event.target.value.replace(/\D/g, '').slice(0, 6)) })}
                onBlur={() => setBet(clampBet(bet))}
              />
              {(
                [
                  [t('mines.min'), MINES_MIN_BET],
                  ['½', bet / 2],
                  ['×2', bet * 2],
                  [t('mines.max'), Math.min(MINES_MAX_BET, me.balance)],
                ] as const
              ).map(([label, value]) => (
                <button
                  key={label}
                  onClick={() => setup({ bet: clampBet(value) })}
                  className="h-12 shrink-0 rounded-xl bg-white/8 px-3 text-[13px] font-semibold text-white/80"
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mb-1.5 mt-3 text-[12px] font-medium text-muted">{t('mines.count')}</div>
            <div className="grid grid-cols-6 gap-1.5">
              {MINE_CHOICES.map((count) => (
                <button
                  key={count}
                  onClick={() => setup({ mines: count })}
                  aria-pressed={mines === count}
                  className={`h-10 rounded-xl text-[14px] font-semibold tabular-nums transition-colors ${
                    mines === count ? 'bg-violet text-white' : 'bg-white/8 text-white/65'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>

            {validBet && me.balance < bet ? (
              <button className="btn btn-gold mt-4 w-full" onClick={() => ui().set({ topUpOpen: true })}>
                {t('mines.topup')}
              </button>
            ) : (
              <button className="btn btn-primary mt-4 w-full" disabled={!validBet || pending !== null} onClick={start}>
                {t('mines.play')} <Amount value={bet} size={16} />
              </button>
            )}
          </>
        )}

        <p className="mt-3 text-center text-[11px] leading-snug text-white/40">
          {t('mines.rule', { percent: Math.round(MINES_RETURN * 100), max: fmt(MINES_MAX_WIN) })}
        </p>
      </section>
    </div>
  );
}
