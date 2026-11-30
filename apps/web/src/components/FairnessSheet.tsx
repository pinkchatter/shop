import type { Fairness, RevealedSeed } from '@stellz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { copyText } from '../lib/clipboard';
import { t } from '../lib/i18n';
import { useFairness } from '../lib/queries';
import { notifyError, ui, useUI } from '../store';
import { Sheet } from './Sheet';

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="mb-1.5 text-[12px] font-medium text-muted">{label}</div>
      <button
        onClick={() => copyText(value, t('fair.copied'))}
        className="flex w-full items-center gap-3 rounded-2xl border border-white/8 bg-black/30 px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1 break-all font-mono text-[12px] leading-relaxed text-white/85">{value}</span>
        <Copy size={16} className="shrink-0 text-white/40" />
      </button>
    </div>
  );
}

export function FairnessSheet() {
  const open = useUI((s) => s.fairnessOpen);
  const { data } = useFairness(open);
  const qc = useQueryClient();
  const [clientSeed, setClientSeed] = useState('');
  const [revealed, setRevealed] = useState<RevealedSeed | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) setClientSeed(data.clientSeed);
  }, [data?.clientSeed]);

  async function rotate() {
    setBusy(true);
    try {
      const res = await api<{ revealed: RevealedSeed; current: Fairness }>('/fairness/rotate', {
        clientSeed: clientSeed.trim() || undefined,
      });
      setRevealed(res.revealed);
      qc.setQueryData(['fairness'], res.current);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={() => ui().set({ fairnessOpen: false })} title={t('fair.title')}>
      <p className="-mt-1 mb-5 text-[13px] leading-relaxed text-muted">{t('fair.text')}</p>
      {data && (
        <div className="space-y-4">
          <Value label={t('fair.hash')} value={data.serverSeedHash} />
          <div>
            <div className="mb-1.5 text-[12px] font-medium text-muted">{t('fair.client')}</div>
            <input
              className="field font-mono !text-[13px]"
              value={clientSeed}
              maxLength={64}
              onChange={(e) => setClientSeed(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-black/30 px-4 py-3 text-[13px]">
            <span className="text-muted">{t('fair.nonce')}</span>
            <span className="font-mono font-semibold">{data.nonce}</span>
          </div>
          <button className="btn btn-primary w-full" onClick={rotate} disabled={busy}>
            {t('fair.rotate')}
          </button>
          {revealed && (
            <div className="space-y-3 rounded-3xl border border-mint/30 bg-mint/8 p-4">
              <Value label={t('fair.revealed')} value={revealed.serverSeed} />
              <Value label={t('fair.hash')} value={revealed.serverSeedHash} />
              <Value label={t('fair.client')} value={revealed.clientSeed} />
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
