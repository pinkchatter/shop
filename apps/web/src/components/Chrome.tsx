import { Backpack, Box, ChevronsUp, Gift, Plus, UserRound } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { t, type Key } from '../lib/i18n';
import { useMe } from '../lib/queries';
import { haptic } from '../lib/telegram';
import { ui, useUI, type Tab } from '../store';
import { Amount, Logo } from './ui';

export function Header() {
  const { data: me } = useMe();
  return (
    <header className="flex shrink-0 items-center justify-between px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)]">
      <div className="flex items-center gap-2">
        <Logo />
        {me?.devMode && (
          <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-white/55">
            DEV
          </span>
        )}
      </div>
      <button
        onClick={() => ui().set({ topUpOpen: true })}
        aria-label={t('profile.topup')}
        className="flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/7 pl-3.5 pr-1.5 backdrop-blur"
      >
        <Amount value={me?.balance ?? 0} size={16} className="text-[15px]" />
        <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-violet to-cyan">
          <Plus size={16} strokeWidth={3} />
        </span>
      </button>
    </header>
  );
}

const tabs: { id: Tab; icon: typeof Box; label: Key }[] = [
  { id: 'cases', icon: Box, label: 'tab.cases' },
  { id: 'upgrade', icon: ChevronsUp, label: 'tab.upgrade' },
  { id: 'earn', icon: Gift, label: 'tab.earn' },
  { id: 'inventory', icon: Backpack, label: 'tab.inventory' },
  { id: 'profile', icon: UserRound, label: 'tab.profile' },
];

export function TabBar() {
  const active = useUI((s) => s.tab);
  const { data: me } = useMe();
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-md px-4 pb-[calc(env(safe-area-inset-bottom)+12px)]">
      <div className="pointer-events-auto flex rounded-[26px] border border-white/10 bg-[#141939]/85 p-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,.8)] backdrop-blur-xl">
        {tabs.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => {
              haptic.tick();
              ui().set({ tab: id });
            }}
            aria-current={active === id ? 'page' : undefined}
            className={`relative flex flex-1 flex-col items-center gap-1 rounded-[20px] py-2 text-[11px] font-medium transition-colors ${
              active === id ? 'text-white' : 'text-white/45'
            }`}
          >
            {active === id && (
              <motion.span
                layoutId="active-tab"
                className="absolute inset-0 rounded-[20px] border border-white/10 bg-gradient-to-b from-violet/45 to-violet/15"
                transition={{ type: 'spring', damping: 30, stiffness: 380 }}
              />
            )}
            <span className="relative">
              <Icon size={21} />
              {id === 'earn' && me && !me.freeCaseAt && (
                <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-mint ring-2 ring-[#141939]" />
              )}
            </span>
            <span className="relative">{t(label)}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function Toast() {
  const toast = useUI((s) => s.toast);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[90] flex justify-center px-4">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            initial={{ opacity: 0, y: -16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            className={`max-w-sm rounded-2xl border px-4 py-3 text-center text-[14px] font-medium shadow-2xl backdrop-blur-xl ${
              toast.kind === 'error'
                ? 'border-rose-400/40 bg-rose-950/90 text-rose-100'
                : 'border-mint/40 bg-emerald-950/90 text-emerald-50'
            }`}
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
