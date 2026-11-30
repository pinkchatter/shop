import { REFERRAL_RATE } from '@stellz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, Send } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { SectionTitle } from '../components/ui';
import { api } from '../lib/api';
import { copyText } from '../lib/clipboard';
import { clock, t } from '../lib/i18n';
import { patchMe, refreshWallet, useCountdown, useMe } from '../lib/queries';
import { haptic, openTelegramLink } from '../lib/telegram';
import { notifyError, ui } from '../store';

function Card({ image, title, text, children }: { image: string; title: string; text: string; children: ReactNode }) {
  return (
    <section className="card p-4">
      <div className="flex items-center gap-3.5">
        <img src={`/art/${image}.webp`} alt="" className="h-14 w-14 drop-shadow-[0_8px_12px_rgba(0,0,0,.4)]" />
        <div className="min-w-0">
          <h3 className="font-display text-[16px] font-bold leading-tight">{title}</h3>
          <p className="mt-1 text-[13px] leading-snug text-muted">{text}</p>
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Promo() {
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ amount: number; balance: number }>('/promo', { code });
      patchMe(qc, { balance: res.balance });
      refreshWallet(qc);
      haptic.success();
      ui().showToast(t('promo.done', { amount: res.amount }));
      setCode('');
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex gap-2.5">
      <input
        className="field uppercase placeholder:normal-case"
        placeholder={t('promo.placeholder')}
        value={code}
        maxLength={32}
        autoCapitalize="characters"
        autoComplete="off"
        onChange={(e) => setCode(e.target.value)}
      />
      <button className="btn btn-primary shrink-0" disabled={busy || !code.trim()}>
        {t('promo.cta')}
      </button>
    </form>
  );
}

export function EarnScreen() {
  const { data: me } = useMe();
  const cooldown = useCountdown(me?.freeCaseAt ?? null);
  if (!me) return null;
  const link = `https://t.me/${me.botUsername}?start=ref_${me.id}`;
  const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(t('ref.shareText'))}`;

  return (
    <div className="px-4">
      <SectionTitle>{t('earn.title')}</SectionTitle>
      <div className="space-y-3">
        <Card image="case-daily" title={t('earn.daily.title')} text={t('earn.daily.text')}>
          <button
            className={`btn w-full tabular-nums ${cooldown > 0 ? 'btn-ghost' : 'btn-primary'}`}
            onClick={() => ui().set({ caseId: 'daily' })}
          >
            {cooldown > 0 ? clock(cooldown) : t('earn.daily.cta')}
          </button>
        </Card>

        <Card image="ui-promo" title={t('promo.title')} text={t('promo.text')}>
          <Promo />
        </Card>

        <Card
          image="ui-invite"
          title={t('ref.title')}
          text={t('ref.text', { percent: Math.round(REFERRAL_RATE * 100) })}
        >
          <div className="flex items-center justify-between rounded-2xl bg-black/25 px-4 py-3 text-[14px]">
            <span className="text-muted">{t('ref.count')}</span>
            <span className="font-display font-bold">{me.referrals}</span>
          </div>
          <div className="mt-2.5 truncate rounded-2xl border border-white/8 bg-black/25 px-4 py-3 font-mono text-[12px] text-white/70">
            {link.replace('https://', '')}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            <button className="btn btn-ghost" onClick={() => copyText(link, t('ref.copied'))}>
              <Copy size={16} className="shrink-0" /> {t('ref.copy')}
            </button>
            <button className="btn btn-primary" onClick={() => openTelegramLink(share)}>
              <Send size={16} className="shrink-0" /> {t('ref.share')}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
