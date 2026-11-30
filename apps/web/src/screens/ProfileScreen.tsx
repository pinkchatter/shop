import { ChevronRight, ShieldCheck } from 'lucide-react';
import { Amount, Avatar, SectionTitle } from '../components/ui';
import { fmt, lang, t } from '../lib/i18n';
import { useHistory, useMe } from '../lib/queries';
import { ui } from '../store';

const dateFormat = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export function ProfileScreen() {
  const { data: me } = useMe();
  const { data: history = [] } = useHistory();
  if (!me) return null;

  return (
    <div className="space-y-3 px-4">
      <section className="card overflow-hidden">
        <div className="flex items-center gap-3.5 p-4">
          <Avatar name={me.name} photoUrl={me.photoUrl} size={56} />
          <div className="min-w-0">
            <h2 className="truncate font-display text-[18px] font-bold">{me.name}</h2>
            <p className="mt-0.5 truncate text-[13px] text-muted">{me.username ? `@${me.username}` : `ID ${me.id}`}</p>
          </div>
        </div>
        <div className="border-t border-white/8 bg-black/20 p-4 text-center">
          <div className="text-[13px] text-muted">{t('profile.balance')}</div>
          <Amount value={me.balance} size={30} className="mt-1 gap-2 font-display text-[34px] leading-none" />
          <button className="btn btn-primary mt-4 w-full" onClick={() => ui().set({ topUpOpen: true })}>
            {t('profile.topup')}
          </button>
        </div>
      </section>

      <button className="card flex w-full items-center gap-3.5 p-4 text-left" onClick={() => ui().set({ fairnessOpen: true })}>
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-mint/15 text-mint">
          <ShieldCheck size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t('profile.fair')}</span>
          <span className="block text-[13px] text-muted">{t('profile.fairText')}</span>
        </span>
        <ChevronRight size={20} className="text-white/35" />
      </button>

      <section className="pt-3">
        <SectionTitle>{t('profile.history')}</SectionTitle>
        <div className="card divide-y divide-white/6 px-4">
          {history.length === 0 && <p className="py-6 text-center text-[14px] text-muted">{t('profile.historyEmpty')}</p>}
          {history.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-medium">{t(`tx.${entry.type}`)}</div>
                <div className="text-[12px] text-muted">{dateFormat.format(new Date(entry.createdAt))}</div>
              </div>
              <span className={`shrink-0 font-semibold tabular-nums ${entry.amount > 0 ? 'text-mint' : 'text-white/70'}`}>
                {entry.amount > 0 ? '+' : '−'}
                {fmt(Math.abs(entry.amount))}
              </span>
            </div>
          ))}
        </div>
      </section>

      <p className="pt-2 text-center text-[11px] text-white/30">{t('profile.credits')}</p>
    </div>
  );
}
