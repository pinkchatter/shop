import { create } from 'zustand';
import { ApiError } from './lib/api';
import { errorText } from './lib/i18n';
import { haptic } from './lib/telegram';

export type Tab = 'cases' | 'games' | 'earn' | 'inventory' | 'profile';

export type Game = 'upgrade' | 'mines';

interface Toast {
  id: number;
  text: string;
  kind: 'success' | 'error';
}

interface UI {
  tab: Tab;
  /** Game shown on the Games tab. */
  game: Game;
  /** Case whose sheet is open. */
  caseId: string | null;
  topUpOpen: boolean;
  fairnessOpen: boolean;
  toast: Toast | null;
  set(patch: Partial<Pick<UI, 'tab' | 'game' | 'caseId' | 'topUpOpen' | 'fairnessOpen'>>): void;
  showToast(text: string, kind?: Toast['kind']): void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useUI = create<UI>((set) => ({
  tab: 'cases',
  game: 'upgrade',
  caseId: null,
  topUpOpen: false,
  fairnessOpen: false,
  toast: null,
  set: (patch) => set(patch),
  showToast: (text, kind = 'success') => {
    clearTimeout(toastTimer);
    set({ toast: { id: Date.now(), text, kind } });
    toastTimer = setTimeout(() => set({ toast: null }), 2600);
  },
}));

export const ui = () => useUI.getState();

export function notifyError(error: unknown) {
  haptic.error();
  ui().showToast(errorText(error instanceof ApiError ? error.code : 'internal'), 'error');
}
