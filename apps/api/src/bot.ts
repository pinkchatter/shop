import { and, eq } from 'drizzle-orm';
import { Bot, InlineKeyboard } from 'grammy';
import type { Config } from './config';
import type { Db } from './db';
import { payments } from './schema';
import { ensureUser } from './users';
import { creditPayment } from './wallet';

const paymentIdOf = (payload: string) => {
  const m = /^topup:(\d+)$/.exec(payload);
  return m ? Number(m[1]) : null;
};

const welcome = {
  ru: '<b>Stellz</b> — открывай кейсы и собирай подарки за звёзды ⭐\n\n🎁 Бесплатный кейс каждый день\n🛡 Честная игра: каждый результат можно проверить\n🤝 5% с пополнений друзей',
  en: '<b>Stellz</b> — open cases and collect gifts for stars ⭐\n\n🎁 A free case every day\n🛡 Provably fair: every result can be verified\n🤝 5% of your friends’ top-ups',
};

export function createBot(config: Config, db: Db) {
  const bot = new Bot(config.botToken);

  bot.command('start', async (ctx) => {
    if (!ctx.from) return;
    await ensureUser(db, ctx.from, ctx.match || undefined);
    const ru = ctx.from.language_code?.startsWith('ru');
    const keyboard = new InlineKeyboard();
    if (config.webAppUrl) keyboard.webApp(ru ? '🚀 Играть' : '🚀 Play', config.webAppUrl);
    await ctx.reply(ru ? welcome.ru : welcome.en, { parse_mode: 'HTML', reply_markup: keyboard });
  });

  bot.on('pre_checkout_query', async (ctx) => {
    const query = ctx.preCheckoutQuery;
    const id = paymentIdOf(query.invoice_payload);
    const [pending] =
      id === null || query.currency !== 'XTR'
        ? []
        : await db
            .select({ id: payments.id })
            .from(payments)
            .where(
              and(
                eq(payments.id, id),
                eq(payments.userId, query.from.id),
                eq(payments.amount, query.total_amount),
                eq(payments.status, 'pending'),
              ),
            );
    if (pending) await ctx.answerPreCheckoutQuery(true);
    else await ctx.answerPreCheckoutQuery(false, { error_message: 'This invoice is no longer valid.' });
  });

  bot.on('message:successful_payment', async (ctx) => {
    const paid = ctx.message.successful_payment;
    const id = paymentIdOf(paid.invoice_payload);
    if (id === null || paid.currency !== 'XTR') return;
    await creditPayment(db, id, 'stars', { amount: paid.total_amount, chargeId: paid.telegram_payment_charge_id });
  });

  bot.catch((err) => console.error('bot error', err.error));

  return {
    stars: {
      createLink: (paymentId: number, amount: number) =>
        bot.api.createInvoiceLink(
          `${amount} ⭐ Stellz`,
          `Top up your Stellz balance with ${amount} stars`,
          `topup:${paymentId}`,
          '',
          'XTR',
          [{ label: `${amount} ⭐`, amount }],
        ),
    },
    async start() {
      if (config.webAppUrl) {
        await bot.api.setChatMenuButton({
          menu_button: { type: 'web_app', text: 'Play', web_app: { url: config.webAppUrl } },
        });
      }
      // Long polling keeps the prototype free of webhook setup; bot.start() resolves only on shutdown.
      void bot.start({ allowed_updates: ['message', 'pre_checkout_query'] });
    },
  };
}

export type StarsGateway = ReturnType<typeof createBot>['stars'];
