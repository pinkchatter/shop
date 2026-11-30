import type { CatalogInfo, Fairness, FeedEntry, HistoryEntry, InventoryEntry, Me } from '@stellz/shared';
import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, ApiError } from './api';

export const useMe = () =>
  useQuery({
    queryKey: ['me'],
    queryFn: () => api<Me>('/me'),
    // Payments are confirmed by the server out of band, so the balance is polled.
    refetchInterval: 15_000,
    retry: (count, error) => !(error instanceof ApiError && error.status === 401) && count < 2,
  });

/** Prize values and odds follow the market, so they are re-read every minute. */
export const useCatalog = () =>
  useQuery({ queryKey: ['cases'], queryFn: () => api<CatalogInfo>('/cases'), refetchInterval: 60_000 });

export const useCases = () => {
  const { data } = useCatalog();
  return { data: data?.cases };
};

export const useInventory = () => useQuery({ queryKey: ['inventory'], queryFn: () => api<InventoryEntry[]>('/inventory') });

export const useFeed = () =>
  useQuery({ queryKey: ['feed'], queryFn: () => api<FeedEntry[]>('/feed'), refetchInterval: 5_000 });

export const useHistory = () => useQuery({ queryKey: ['history'], queryFn: () => api<HistoryEntry[]>('/history') });

export const useFairness = (enabled: boolean) =>
  useQuery({ queryKey: ['fairness'], queryFn: () => api<Fairness>('/fairness'), enabled, staleTime: 0 });

export function patchMe(qc: QueryClient, patch: Partial<Me>) {
  qc.setQueryData<Me>(['me'], (old) => old && { ...old, ...patch });
}

/** Refreshes everything a balance change shows up in. */
export function refreshWallet(qc: QueryClient) {
  for (const key of ['me', 'inventory', 'history', 'feed']) void qc.invalidateQueries({ queryKey: [key] });
}

export function useSell() {
  const qc = useQueryClient();
  return async (inventoryId: number) => {
    const { balance } = await api<{ balance: number }>(`/inventory/${inventoryId}/sell`, {});
    patchMe(qc, { balance });
    refreshWallet(qc);
  };
}

/** Milliseconds left until the ISO time, ticking every second; 0 when there is nothing to wait for. */
export function useCountdown(iso: string | null): number {
  const target = iso ? Date.parse(iso) : 0;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!target) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [target]);
  return Math.max(0, target - now);
}
