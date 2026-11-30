import type { Lang, Localized } from '@stellz/shared';
import { telegramLang } from './telegram';

const requested = new URLSearchParams(location.search).get('lang') ?? telegramLang ?? navigator.language;
export const lang: Lang = requested.toLowerCase().startsWith('ru') ? 'ru' : 'en';

const en = {
  'tab.cases': 'Cases',
  'tab.upgrade': 'Upgrade',
  'tab.earn': 'Earn',
  'tab.inventory': 'Items',
  'tab.profile': 'Profile',

  'hero.title': 'Free case every day',
  'hero.text': 'Open the Daily Drop and keep whatever falls out',
  'hero.cta': 'Open free',
  'live': 'Live',
  'cases.title': 'Cases',
  'free': 'Free',

  'case.open': 'Open for',
  'case.openFree': 'Open for free',
  'case.opening': 'Opening…',
  'case.topup': 'Top up to open',
  'case.availableIn': 'Available in {time}',
  'case.contents': 'What’s inside',
  'case.chance': 'Chance',
  'case.pricesAt': 'Values follow the gift market · updated {time}',
  'result.title': 'You got',
  'result.sell': 'Sell for',
  'result.keep': 'Keep',

  'topup.title': 'Top up',
  'topup.text': 'Choose how many stars to add',
  'topup.stars': 'Pay with Telegram Stars',
  'topup.crypto': 'Pay with Crypto Bot',
  'topup.dev': 'Demo top-up',
  'topup.done': 'Balance topped up',
  'topup.pending': 'Stars will arrive as soon as the payment is confirmed',
  'topup.cancelled': 'Payment was not completed',
  'topup.devHint': 'Dev mode: set BOT_TOKEN and CRYPTO_PAY_TOKEN to take real payments.',

  'earn.title': 'Earn stars',
  'earn.daily.title': 'Daily Drop',
  'earn.daily.text': 'One free case every 24 hours',
  'earn.daily.cta': 'Open',
  'promo.title': 'Promo code',
  'promo.text': 'Got a code? Turn it into stars',
  'promo.placeholder': 'Your code',
  'promo.cta': 'Activate',
  'promo.done': 'Promo code activated: +{amount}',
  'ref.title': 'Invite friends',
  'ref.text': 'Get {percent}% of every top-up your friends make',
  'ref.count': 'Friends invited',
  'ref.copy': 'Copy link',
  'ref.copied': 'Link copied',
  'ref.share': 'Share',
  'ref.shareText': 'Open cases and collect gifts in Stellz ⭐',

  'inv.title': 'Inventory',
  'inv.count': 'Items',
  'inv.total': 'Total value',
  'inv.sellAll': 'Sell all',
  'inv.confirm': 'Tap again to confirm',
  'inv.empty.title': 'Nothing here yet',
  'inv.empty.text': 'Open a case and your drops will appear here',
  'inv.empty.cta': 'Go to cases',
  'inv.sold': 'Sold: +{amount}',
  'up.title': 'Upgrade',
  'up.text': 'Stake your gifts for a chance at a more valuable one',
  'up.chance': 'Chance',
  'up.stake': 'Your stake',
  'up.target': 'Target',
  'up.yours': 'Your items',
  'up.pickItems': 'Choose your items',
  'up.pickTarget': 'Choose a target',
  'up.go': 'Upgrade',
  'up.spinning': 'Upgrading…',
  'up.won': 'Success!',
  'up.wonText': '{name} is now in your inventory',
  'up.lost': 'No luck',
  'up.lostText': 'The items you staked are gone',
  'up.again': 'Continue',
  'up.limit': 'No more than {n} items at once',
  'up.rule': 'Chance = your stake ÷ target value × {percent}%. If the upgrade fails, the staked items are lost.',
  'up.firstItems': 'First choose the items you are ready to stake',
  'up.noTargets': 'No gift fits this stake. Change the items you are staking',
  'up.empty.title': 'Nothing to upgrade yet',
  'up.empty.text': 'Win a gift in a case, then upgrade it here',

  'profile.balance': 'Balance',
  'profile.topup': 'Top up',
  'profile.fair': 'Provably fair',
  'profile.fairText': 'Check that every drop is honest',
  'profile.history': 'History',
  'profile.historyEmpty': 'No operations yet',
  'profile.credits': 'Gift artwork © Telegram · images via @GiftChanges · prices from Sales Tracker and TG Gifts',
  'tx.topup_stars': 'Top-up · Telegram Stars',
  'tx.topup_crypto': 'Top-up · Crypto Bot',
  'tx.topup_dev': 'Demo top-up',
  'tx.case_open': 'Case opened',
  'tx.item_sell': 'Item sold',
  'tx.promo': 'Promo code',
  'tx.referral': 'Referral bonus',

  'fair.title': 'Provably fair',
  'fair.text':
    'Before you open a case we lock in a secret server seed and show you its hash. Each drop is HMAC-SHA256(server seed, "client seed:nonce"). Rotate the pair to reveal the old server seed and re-check every drop made with it.',
  'fair.hash': 'Server seed hash (SHA-256)',
  'fair.client': 'Client seed',
  'fair.nonce': 'Cases opened with this pair',
  'fair.rotate': 'Reveal and rotate',
  'fair.revealed': 'Revealed server seed',
  'fair.copied': 'Copied',

  'rarity.common': 'Common',
  'rarity.rare': 'Rare',
  'rarity.epic': 'Epic',
  'rarity.legendary': 'Legendary',
  'rarity.mythic': 'Mythic',

  'gate.title': 'Open Stellz in Telegram',
  'gate.text': 'The mini-app works inside Telegram, where it can recognise your account.',
  'gate.cta': 'Open @{bot}',
  'retry': 'Try again',

  'error.insufficient_funds': 'Not enough stars',
  'error.free_case_cooldown': 'The free case is not ready yet',
  'error.promo_invalid': 'This promo code is not valid',
  'error.promo_already_used': 'You have already used this code',
  'error.payments_unavailable': 'This payment method is not connected yet',
  'error.payment_provider_error': 'The payment service did not respond, try again',
  'error.rate_limited': 'Too many requests, slow down a little',
  'error.item_not_found': 'This item is no longer in your inventory',
  'error.prices_changed': 'Prices have just been updated. Check the case and try again',
  'error.case_unavailable': 'This case is temporarily closed',
  'error.upgrade_invalid': 'This upgrade is not available',
  'error.internal': 'Something went wrong, try again',
};

export type Key = keyof typeof en;

const ru: Record<Key, string> = {
  'tab.cases': 'Кейсы',
  'tab.upgrade': 'Апгрейд',
  'tab.earn': 'Заработок',
  'tab.inventory': 'Предметы',
  'tab.profile': 'Профиль',

  'hero.title': 'Бесплатный кейс каждый день',
  'hero.text': 'Открывай «Подарок дня» и забирай всё, что выпадет',
  'hero.cta': 'Открыть',
  'live': 'Live',
  'cases.title': 'Кейсы',
  'free': 'Бесплатно',

  'case.open': 'Открыть за',
  'case.openFree': 'Открыть бесплатно',
  'case.opening': 'Открываем…',
  'case.topup': 'Пополнить и открыть',
  'case.availableIn': 'Доступно через {time}',
  'case.contents': 'Содержимое кейса',
  'case.chance': 'Шанс',
  'case.pricesAt': 'Цены следуют за рынком подарков · обновлено {time}',
  'result.title': 'Ваш приз',
  'result.sell': 'Продать за',
  'result.keep': 'Забрать',

  'topup.title': 'Пополнение',
  'topup.text': 'Выберите, сколько звёзд добавить',
  'topup.stars': 'Оплатить Telegram Stars',
  'topup.crypto': 'Оплатить через Crypto Bot',
  'topup.dev': 'Демо-пополнение',
  'topup.done': 'Баланс пополнен',
  'topup.pending': 'Звёзды придут сразу после подтверждения оплаты',
  'topup.cancelled': 'Оплата не завершена',
  'topup.devHint': 'Dev-режим: укажите BOT_TOKEN и CRYPTO_PAY_TOKEN, чтобы принимать реальные платежи.',

  'earn.title': 'Заработок',
  'earn.daily.title': 'Подарок дня',
  'earn.daily.text': 'Один бесплатный кейс каждые 24 часа',
  'earn.daily.cta': 'Открыть',
  'promo.title': 'Промокод',
  'promo.text': 'Есть код? Превратите его в звёзды',
  'promo.placeholder': 'Ваш код',
  'promo.cta': 'Активировать',
  'promo.done': 'Промокод активирован: +{amount}',
  'ref.title': 'Приглашайте друзей',
  'ref.text': 'Получайте {percent}% с каждого пополнения друзей',
  'ref.count': 'Приглашено друзей',
  'ref.copy': 'Скопировать',
  'ref.copied': 'Ссылка скопирована',
  'ref.share': 'Поделиться',
  'ref.shareText': 'Открывай кейсы и собирай подарки в Stellz ⭐',

  'inv.title': 'Инвентарь',
  'inv.count': 'Предметов',
  'inv.total': 'Общая стоимость',
  'inv.sellAll': 'Продать всё',
  'inv.confirm': 'Нажмите ещё раз',
  'inv.empty.title': 'Пока пусто',
  'inv.empty.text': 'Откройте кейс — призы появятся здесь',
  'inv.empty.cta': 'К кейсам',
  'inv.sold': 'Продано: +{amount}',
  'up.title': 'Апгрейд',
  'up.text': 'Поставьте свои подарки ради шанса получить более ценный',
  'up.chance': 'Шанс',
  'up.stake': 'Ваша ставка',
  'up.target': 'Цель',
  'up.yours': 'Ваши предметы',
  'up.pickItems': 'Выберите предметы',
  'up.pickTarget': 'Выберите цель',
  'up.go': 'Улучшить',
  'up.spinning': 'Улучшаем…',
  'up.won': 'Успех!',
  'up.wonText': '{name} уже в вашем инвентаре',
  'up.lost': 'Не повезло',
  'up.lostText': 'Поставленные предметы сгорели',
  'up.again': 'Продолжить',
  'up.limit': 'Не больше {n} предметов за раз',
  'up.rule': 'Шанс = ваша ставка ÷ цена цели × {percent}%. При неудаче поставленные предметы сгорают.',
  'up.firstItems': 'Сначала выберите предметы, которые готовы поставить',
  'up.noTargets': 'Под такую ставку нет подходящего подарка. Измените набор предметов',
  'up.empty.title': 'Пока нечего улучшать',
  'up.empty.text': 'Выиграйте подарок в кейсе и улучшите его здесь',

  'profile.balance': 'Баланс',
  'profile.topup': 'Пополнить',
  'profile.fair': 'Честная игра',
  'profile.fairText': 'Проверьте честность каждого дропа',
  'profile.history': 'История',
  'profile.historyEmpty': 'Операций пока нет',
  'profile.credits': 'Изображения подарков © Telegram · источник @GiftChanges · цены: Sales Tracker и TG Gifts',
  'tx.topup_stars': 'Пополнение · Telegram Stars',
  'tx.topup_crypto': 'Пополнение · Crypto Bot',
  'tx.topup_dev': 'Демо-пополнение',
  'tx.case_open': 'Открытие кейса',
  'tx.item_sell': 'Продажа предмета',
  'tx.promo': 'Промокод',
  'tx.referral': 'Реферальный бонус',

  'fair.title': 'Честная игра',
  'fair.text':
    'Перед открытием кейса мы фиксируем секретный серверный сид и показываем его хеш. Каждый дроп — это HMAC-SHA256(серверный сид, "клиентский сид:nonce"). Смените пару, чтобы раскрыть старый серверный сид и перепроверить все дропы с ним.',
  'fair.hash': 'Хеш серверного сида (SHA-256)',
  'fair.client': 'Клиентский сид',
  'fair.nonce': 'Открытий с этой парой',
  'fair.rotate': 'Раскрыть и сменить',
  'fair.revealed': 'Раскрытый серверный сид',
  'fair.copied': 'Скопировано',

  'rarity.common': 'Обычный',
  'rarity.rare': 'Редкий',
  'rarity.epic': 'Эпический',
  'rarity.legendary': 'Легендарный',
  'rarity.mythic': 'Мифический',

  'gate.title': 'Откройте Stellz в Telegram',
  'gate.text': 'Мини-приложение работает внутри Telegram — там оно узнаёт ваш аккаунт.',
  'gate.cta': 'Открыть @{bot}',
  'retry': 'Повторить',

  'error.insufficient_funds': 'Недостаточно звёзд',
  'error.free_case_cooldown': 'Бесплатный кейс ещё не готов',
  'error.promo_invalid': 'Промокод недействителен',
  'error.promo_already_used': 'Вы уже использовали этот код',
  'error.payments_unavailable': 'Этот способ оплаты пока не подключён',
  'error.payment_provider_error': 'Платёжный сервис не ответил, попробуйте ещё раз',
  'error.rate_limited': 'Слишком много запросов, чуть медленнее',
  'error.item_not_found': 'Этого предмета уже нет в инвентаре',
  'error.prices_changed': 'Цены только что обновились. Проверьте кейс и попробуйте снова',
  'error.case_unavailable': 'Этот кейс временно закрыт',
  'error.upgrade_invalid': 'Такой апгрейд недоступен',
  'error.internal': 'Что-то пошло не так, попробуйте ещё раз',
};

const dict = lang === 'ru' ? ru : en;

export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return dict[key].replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''));
}

export const tr = (text: Localized) => text[lang];

const timeFormat = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
/** Day and time of an ISO timestamp in the user's time zone. */
export const time = (iso: string) => timeFormat.format(new Date(iso));

/** A percentage with as many decimals as its size needs. */
export const percent = (value: number) =>
  value >= 1 ? value.toFixed(1) : value >= 0.01 ? value.toFixed(2) : value.toFixed(4);

export const fmt = (n: number) => n.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US');

export function errorText(code: string): string {
  const key = `error.${code}`;
  return key in en ? t(key as Key) : t('error.internal');
}

/** hh:mm:ss until a moment that is `ms` away. */
export function clock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
