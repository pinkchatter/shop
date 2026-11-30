import type { CaseInfo } from '@stellz/shared';
import { ArrowRight, Clock } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Amount, rarityColor, SectionTitle } from '../components/ui';
import { clock, t, tr } from '../lib/i18n';
import { useCases, useCountdown, useFeed, useMe } from '../lib/queries';
import { haptic } from '../lib/telegram';
import { ui } from '../store';

function openCase(id: string) {
  haptic.tap();
  ui().set({ caseId: id });
}

function Hero({ cooldown }: { cooldown: number }) {
  return (
    <button
      onClick={() => openCase('daily')}
      className="relative block w-full overflow-hidden rounded-[28px] border border-white/15 p-5 text-left shadow-[0_24px_48px_-24px_rgba(91,71,255,.9)]"
      style={{ background: 'linear-gradient(125deg, #4a27d8 0%, #5b47ff 42%, #1b9fe6 100%)' }}
    >
      <span className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-cyan/40 blur-3xl" />
      <span className="absolute -bottom-20 left-10 h-44 w-44 rounded-full bg-fuchsia-500/35 blur-3xl" />
      <img src="/art/ui-spark.webp" alt="" className="absolute right-[42%] top-3 h-7 w-7 animate-float opacity-90" />
      <img
        src="/art/star.webp"
        alt=""
        className="absolute bottom-4 right-[38%] h-6 w-6 animate-float [animation-delay:-2s]"
        style={{ '--tilt': '-14deg' } as React.CSSProperties}
      />
      <img
        src="/art/case-daily.webp"
        alt=""
        className="absolute right-1 bottom-2 h-[140px] w-[140px] animate-float drop-shadow-[0_18px_22px_rgba(10,5,60,.55)] [animation-delay:-1s]"
        style={{ '--tilt': '8deg' } as React.CSSProperties}
      />
      <div className="relative max-w-[58%]">
        <h1 className="font-display text-[21px] font-bold leading-[1.15]">{t('hero.title')}</h1>
        <p className="mt-2 text-[13px] leading-snug text-white/80">{t('hero.text')}</p>
        <span className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[14px] font-semibold text-[#2a1b8f] tabular-nums">
          {cooldown > 0 ? (
            <>
              <Clock size={15} /> {clock(cooldown)}
            </>
          ) : (
            <>
              {t('hero.cta')} <ArrowRight size={16} />
            </>
          )}
        </span>
      </div>
    </button>
  );
}

function LiveFeed() {
  const { data: feed = [] } = useFeed();
  if (!feed.length) return null;
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      <div className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-white/8 bg-white/5 px-2.5">
        <span className="h-2 w-2 animate-pulse-dot rounded-full bg-mint shadow-[0_0_8px_var(--color-mint)]" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-white/60">{t('live')}</span>
      </div>
      <AnimatePresence initial={false}>
        {feed.map((entry) => {
          const color = rarityColor[entry.item.rarity];
          return (
            <motion.div
              key={entry.id}
              layout
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative flex shrink-0 items-center gap-2 overflow-hidden rounded-2xl border border-white/8 py-1.5 pl-2 pr-3.5"
              style={{ background: `linear-gradient(90deg, ${color}3d, rgb(255 255 255 / 0.04) 75%)` }}
            >
              <img src={entry.item.image} alt="" className="h-9 w-9 drop-shadow-[0_4px_6px_rgba(0,0,0,.4)]" />
              <div>
                <div className="max-w-[88px] truncate text-[11px] leading-tight text-white/60">{entry.user}</div>
                <Amount value={entry.item.value} size={12} className="text-[13px] leading-tight" />
              </div>
              <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-t-full" style={{ background: color }} />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function CaseCard({ info, cooldown }: { info: CaseInfo; cooldown: number }) {
  // The two most valuable drops peek out from behind the case.
  const [first, second] = info.drops;
  return (
    <button
      onClick={() => openCase(info.id)}
      className="relative flex aspect-[5/6] flex-col items-center overflow-hidden rounded-[26px] border text-left transition-transform active:scale-[0.98]"
      style={{
        borderColor: `${info.accent}59`,
        background: `radial-gradient(80% 58% at 50% 36%, ${info.accent}d9 0%, ${info.accent}40 46%, transparent 76%), linear-gradient(180deg, color-mix(in srgb, ${info.accent} 30%, #141838), #0b0e22)`,
      }}
    >
      <img
        src={first.item.image}
        alt=""
        className="absolute left-2.5 top-3 h-10 w-10 animate-float opacity-90 [animation-delay:-3s]"
        style={{ '--tilt': '-18deg' } as React.CSSProperties}
      />
      {second && (
        <img
          src={second.item.image}
          alt=""
          className="absolute right-2.5 top-[34%] h-9 w-9 animate-float opacity-90 [animation-delay:-1.5s]"
          style={{ '--tilt': '16deg' } as React.CSSProperties}
        />
      )}
      <img
        src={info.image}
        alt=""
        className="mt-[9%] h-[48%] animate-float drop-shadow-[0_16px_18px_rgba(0,0,0,.5)]"
        loading="lazy"
      />
      <div className="mt-auto flex w-full flex-col items-start gap-1.5 p-3.5">
        <span className="font-display text-[13px] font-bold leading-tight">{tr(info.name)}</span>
        {info.free ? (
          <span className="rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-emerald-950 tabular-nums">
            {cooldown > 0 ? clock(cooldown) : t('free')}
          </span>
        ) : (
          <span className="rounded-full bg-black/40 px-2.5 py-1 text-[13px] backdrop-blur">
            <Amount value={info.price} size={13} />
          </span>
        )}
      </div>
    </button>
  );
}

export function CasesScreen() {
  const { data: cases = [] } = useCases();
  const { data: me } = useMe();
  const cooldown = useCountdown(me?.freeCaseAt ?? null);
  return (
    <div className="space-y-6 px-4">
      <Hero cooldown={cooldown} />
      <LiveFeed />
      <section>
        <SectionTitle>{t('cases.title')}</SectionTitle>
        <div className="grid grid-cols-2 gap-3">
          {cases.map((info) => (
            <CaseCard key={info.id} info={info} cooldown={cooldown} />
          ))}
        </div>
      </section>
    </div>
  );
}
