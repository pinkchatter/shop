interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: { language_code?: string } };
  ready(): void;
  expand(): void;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  disableVerticalSwipes(): void;
  openInvoice(url: string, callback?: (status: InvoiceStatus) => void): void;
  openTelegramLink(url: string): void;
  HapticFeedback: {
    impactOccurred(style: 'light' | 'medium' | 'heavy'): void;
    notificationOccurred(type: 'success' | 'warning' | 'error'): void;
    selectionChanged(): void;
  };
}

export type InvoiceStatus = 'paid' | 'cancelled' | 'failed' | 'pending';

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const webApp = window.Telegram?.WebApp;

/** Empty outside Telegram: the script still defines WebApp in a plain browser, but without init data. */
export const initData = webApp?.initData ?? '';
export const inTelegram = initData !== '';
export const telegramLang = webApp?.initDataUnsafe.user?.language_code;

/** Older Telegram clients throw or lack newer methods; none of these calls are essential. */
function attempt(fn: (app: TelegramWebApp) => void) {
  if (!webApp || !inTelegram) return;
  try {
    fn(webApp);
  } catch {
    // Unsupported by this client version.
  }
}

export function initTelegram() {
  attempt((app) => app.ready());
  attempt((app) => app.expand());
  attempt((app) => app.setHeaderColor('#070914'));
  attempt((app) => app.setBackgroundColor('#070914'));
  // Otherwise scrolling the page down can swipe the whole mini-app closed.
  attempt((app) => app.disableVerticalSwipes());
}

export const haptic = {
  tick: () => attempt((app) => app.HapticFeedback.selectionChanged()),
  tap: () => attempt((app) => app.HapticFeedback.impactOccurred('light')),
  success: () => attempt((app) => app.HapticFeedback.notificationOccurred('success')),
  error: () => attempt((app) => app.HapticFeedback.notificationOccurred('error')),
};

export function openInvoice(url: string): Promise<InvoiceStatus> {
  return new Promise((resolve) => {
    if (!webApp || !inTelegram) return resolve('failed');
    try {
      webApp.openInvoice(url, resolve);
    } catch {
      resolve('failed');
    }
  });
}

export function openTelegramLink(url: string) {
  if (webApp && inTelegram) {
    try {
      return webApp.openTelegramLink(url);
    } catch {
      // Fall through to a normal navigation.
    }
  }
  window.open(url, '_blank', 'noopener');
}
