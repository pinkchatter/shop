import { ui } from '../store';

/** Copies text and confirms with a toast; falls back for webviews without the async clipboard API. */
export async function copyText(text: string, confirmation: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  ui().showToast(confirmation);
}
