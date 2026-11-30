import type { InventoryEntry } from '@stellz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Amount, ItemTile, rarityColor, SectionTitle } from '../components/ui';
import { api } from '../lib/api';
import { t, tr } from '../lib/i18n';
import { patchMe, refreshWallet, useInventory, useSell } from '../lib/queries';
import { haptic } from '../lib/telegram';
import { notifyError, ui } from '../store';

export function InventoryScreen() {
  const qc = useQueryClient();
  const { data: entries, isPending } = useInventory();
  const sell = useSell();
  const [selected, setSelected] = useState<InventoryEntry | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const shown = useRef(selected);
  if (selected) shown.current = selected;

  if (isPending || !entries) return null;
  const total = entries.reduce((sum, entry) => sum + entry.item.value, 0);

  async function run(action: () => Promise<number>) {
    setBusy(true);
    try {
      const amount = await action();
      haptic.success();
      ui().showToast(t('inv.sold', { amount }));
      setSelected(null);
    } catch (error) {
      notifyError(error);
    } finally {
      setBusy(false);
    }
  }

  function sellAll() {
    // Selling everything cannot be undone, so it takes a second tap.
    if (!confirming) {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 3000);
      return;
    }
    setConfirming(false);
    void run(async () => {
      const { balance } = await api<{ balance: number }>('/inventory/sell-all', {});
      patchMe(qc, { balance });
      refreshWallet(qc);
      return total;
    });
  }

  if (!entries.length) {
    return (
      <div className="px-4">
        <SectionTitle>{t('inv.title')}</SectionTitle>
        <div className="card flex flex-col items-center px-6 py-10 text-center">
          <img src="/emoji/backpack.png" alt="" className="h-24 w-24 animate-float" />
          <h3 className="mt-4 font-display text-[17px] font-bold">{t('inv.empty.title')}</h3>
          <p className="mt-1.5 text-[14px] text-muted">{t('inv.empty.text')}</p>
          <button className="btn btn-primary mt-6" onClick={() => ui().set({ tab: 'cases' })}>
            {t('inv.empty.cta')}
          </button>
        </div>
      </div>
    );
  }

  const item = shown.current?.item;
  return (
    <div className="px-4">
      <SectionTitle>{t('inv.title')}</SectionTitle>
      <div className="card mb-4 flex items-center justify-between gap-3 p-4">
        <div>
          <div className="text-[12px] text-muted">{t('inv.total')}</div>
          <Amount value={total} size={20} className="mt-1 font-display text-[22px]" />
          <div className="mt-1 text-[12px] text-muted">
            {t('inv.count')}: {entries.length}
          </div>
        </div>
        <button className={`btn h-11 px-4 text-[14px] ${confirming ? 'btn-gold' : 'btn-ghost'}`} onClick={sellAll} disabled={busy}>
          {confirming ? t('inv.confirm') : t('inv.sellAll')}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {entries.map((entry) => (
          <ItemTile key={entry.id} item={entry.item} onClick={() => setSelected(entry)} />
        ))}
      </div>

      <Sheet open={Boolean(selected)} onClose={() => setSelected(null)} title={item ? tr(item.name) : ''}>
        {item && shown.current && (
          <div className="flex flex-col items-center pb-2 text-center">
            <div className="relative grid h-44 w-44 place-items-center">
              <div
                className="absolute inset-6 rounded-full opacity-45 blur-2xl"
                style={{ background: rarityColor[item.rarity] }}
              />
              <img src={item.image} alt="" className="relative h-36 w-36 animate-float" />
            </div>
            <span
              className="text-[12px] font-bold uppercase tracking-[0.18em]"
              style={{ color: rarityColor[item.rarity] }}
            >
              {t(`rarity.${item.rarity}`)}
            </span>
            <button
              className="btn btn-gold mt-6 w-full"
              disabled={busy}
              onClick={() => {
                const { id } = shown.current!;
                void run(async () => {
                  await sell(id);
                  return item.value;
                });
              }}
            >
              {t('result.sell')} <Amount value={item.value} size={16} />
            </button>
          </div>
        )}
      </Sheet>
    </div>
  );
}
