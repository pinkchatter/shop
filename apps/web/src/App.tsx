import { motion } from 'motion/react';
import { CaseSheet } from './components/CaseSheet';
import { Header, TabBar, Toast } from './components/Chrome';
import { FairnessSheet } from './components/FairnessSheet';
import { TopUpSheet } from './components/TopUpSheet';
import { Logo } from './components/ui';
import { ApiError } from './lib/api';
import { t } from './lib/i18n';
import { useMe } from './lib/queries';
import { CasesScreen } from './screens/CasesScreen';
import { EarnScreen } from './screens/EarnScreen';
import { InventoryScreen } from './screens/InventoryScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { UpgradeScreen } from './screens/UpgradeScreen';
import { useUI, type Tab } from './store';

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME ?? 'StellzStarbot';

const screens: Record<Tab, () => React.ReactNode> = {
  cases: CasesScreen,
  upgrade: UpgradeScreen,
  earn: EarnScreen,
  inventory: InventoryScreen,
  profile: ProfileScreen,
};

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="cosmos" />
      <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center px-8 text-center">{children}</div>
    </>
  );
}

export function App() {
  const me = useMe();
  const tab = useUI((s) => s.tab);

  if (me.isPending) {
    return (
      <Centered>
        <motion.div animate={{ opacity: [0.5, 1, 0.5] }} transition={{ duration: 1.6, repeat: Infinity }}>
          <Logo />
        </motion.div>
      </Centered>
    );
  }

  if (me.isError) {
    // A 401 means the page was opened outside Telegram (or with stale init data).
    const outside = me.error instanceof ApiError && me.error.status === 401;
    return (
      <Centered>
        <img src="/art/star.webp" alt="" className="h-28 w-28 animate-float" />
        <h1 className="mt-6 font-display text-[22px] font-bold leading-tight">
          {outside ? t('gate.title') : t('error.internal')}
        </h1>
        {outside && <p className="mt-3 text-[14px] leading-relaxed text-muted">{t('gate.text')}</p>}
        {outside ? (
          <a className="btn btn-primary mt-7" href={`https://t.me/${BOT_USERNAME}`}>
            {t('gate.cta', { bot: BOT_USERNAME })}
          </a>
        ) : (
          <button className="btn btn-primary mt-7" onClick={() => me.refetch()}>
            {t('retry')}
          </button>
        )}
      </Centered>
    );
  }

  const Screen = screens[tab];
  return (
    <>
      <div className="cosmos" />
      <div className="mx-auto flex h-full max-w-md flex-col">
        <Header />
        <main key={tab} className="no-scrollbar flex-1 overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+108px)] pt-1">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
            <Screen />
          </motion.div>
        </main>
      </div>
      <TabBar />
      <CaseSheet />
      <TopUpSheet />
      <FairnessSheet />
      <Toast />
    </>
  );
}
