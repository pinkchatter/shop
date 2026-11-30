import { TOPUP_PACKS } from '@stellz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { fmt, t } from '../lib/i18n';
import { patchMe, refreshWallet, useMe } from '../lib/queries';
import { haptic, openInvoice, openTelegramLink } from '../lib/telegram';
import { notifyError, ui, useUI } from '../store';
import { Sheet } from './Sheet';
import { Star } from './ui';

type Method = 'stars' | 'crypto' | 'dev';

export function TopUpSheet() {
  const open = useUI((s) => s.topUpOpen);
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [amount, setAmount] = useState<number>(TOPUP_PACKS[2]);
  const [busy, setBusy] = useState<Method | null>(null);
  const close = () => ui().set({ topUpOpen: false });

  async function pay(method: Method) {
    setBusy(method);
    try {
      if (method === 'dev') {
        const { balance } = await api<{ balance: number }>('/topup/dev', { amount });
        patchMe(qc, { balance });
        refreshWallet(qc);
      } else {
        const { url } = await api<{ url: string }>(`/topup/${method}`, { amount });
        if (method === 'crypto') {
          // Payment happens in Crypto Bot; its webhook credits the balance later.
          openTelegramLink(url);
          ui().showToast(t('topup.pending'));
          return close();
        }
        if ((await openInvoice(url)) !== 'paid') return ui().showToast(t('topup.cancelled'), 'error');
        // Telegram notifies the bot a moment after the invoice closes.
        for (const delay of [600, 2500, 6000]) setTimeout(() => refreshWallet(qc), delay);
      }
      haptic.success();
      ui().showToast(t('topup.done'));
      close();
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(null);
    }
  }

  const usd = me ? (Math.ceil((amount / me.payments.starsPerUsd) * 100) / 100).toFixed(2) : '';

  return (
    <Sheet open={open} onClose={close} title={t('topup.title')}>
      <p className="-mt-1 mb-4 text-[14px] text-muted">{t('topup.text')}</p>
      <div className="grid grid-cols-3 gap-2.5">
        {TOPUP_PACKS.map((pack) => {
          const selected = pack === amount;
          return (
            <button
              key={pack}
              onClick={() => {
                haptic.tick();
                setAmount(pack);
              }}
              aria-pressed={selected}
              className={`flex flex-col items-center gap-1 rounded-2xl border py-4 transition-colors ${
                selected
                  ? 'border-violet bg-violet/20 shadow-[0_0_0_1px_var(--color-violet),0_10px_24px_-10px_rgba(124,92,255,.9)]'
                  : 'border-white/8 bg-white/4'
              }`}
            >
              <Star size={26} />
              <span className="font-display text-[15px] font-bold tabular-nums">{fmt(pack)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 space-y-2.5">
        <button className="btn btn-gold w-full" disabled={!me?.payments.stars || busy !== null} onClick={() => pay('stars')}>
          <Star size={18} className="brightness-75" />
          {t('topup.stars')}
        </button>
        <button
          className="btn btn-ghost w-full"
          disabled={!me?.payments.crypto || busy !== null}
          onClick={() => pay('crypto')}
        >
          {t('topup.crypto')}
          <span className="text-white/50">≈ ${usd}</span>
        </button>
        {me?.devMode && (
          <>
            <button
              className="btn w-full border border-dashed border-mint/50 text-mint"
              disabled={busy !== null}
              onClick={() => pay('dev')}
            >
              {t('topup.dev')} +{fmt(amount)}
            </button>
            <p className="px-2 text-center text-[12px] leading-snug text-muted">{t('topup.devHint')}</p>
          </>
        )}
      </div>
    </Sheet>
  );
}
