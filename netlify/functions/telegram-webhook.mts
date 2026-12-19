type TelegramUser = { id: number; username?: string; first_name?: string };
type TelegramMessage = {
  message_id: number;
  text?: string;
  chat: { id: number; type: string };
  from?: TelegramUser;
};
type TelegramUpdate = { update_id: number; message?: TelegramMessage };

const env = (key: string) => Netlify.env.get(key)?.trim() ?? "";

async function telegram(method: string, payload: Record<string, unknown>) {
  const token = env("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("Missing TELEGRAM_BOT_TOKEN");
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = await response.json() as { ok?: boolean; description?: string };
  if (!response.ok || !result.ok) throw new Error(result.description ?? `Telegram API ${method} failed`);
  return result;
}

async function reply(chatId: number, text: string) {
  return telegram("sendMessage", { chat_id: chatId, text, disable_web_page_preview: true });
}

function isAdmin(userId: number) {
  const ids = env("TELEGRAM_ADMIN_IDS").split(",").map((id) => id.trim()).filter(Boolean);
  return ids.includes(String(userId));
}

export default async (req: Request) => {
  if (req.method === "GET") {
    return Response.json({
      ok: true,
      service: "ITACHI DIGITAL Telegram webhook",
      setup: "POST { action: 'setup', setup_secret: '...' } to register the webhook",
    });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json() as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // One-time/manual setup route. Keep setup_secret only in Netlify env vars.
  if (body.action === "setup") {
    const expected = env("TELEGRAM_SETUP_SECRET");
    if (!expected || body.setup_secret !== expected) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const webhookSecret = env("TELEGRAM_WEBHOOK_SECRET");
    const siteUrl = env("URL") || env("DEPLOY_PRIME_URL");
    if (!webhookSecret || !siteUrl) {
      return Response.json({ error: "Missing TELEGRAM_WEBHOOK_SECRET or Netlify URL environment" }, { status: 500 });
    }
    const webhookUrl = `${siteUrl.replace(/\/$/, "")}/.netlify/functions/telegram-webhook`;
    await telegram("setWebhook", {
      url: webhookUrl,
      secret_token: webhookSecret,
      allowed_updates: ["message"],
      drop_pending_updates: false,
    });
    return Response.json({ ok: true, webhook_url: webhookUrl });
  }

  // Telegram webhook route: reject requests without Telegram's configured secret header.
  const webhookSecret = env("TELEGRAM_WEBHOOK_SECRET");
  if (!webhookSecret || req.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const update = body as unknown as TelegramUpdate;
  const message = update.message;
  if (!message?.from || !message.chat || message.chat.type !== "private" || !message.text) {
    return Response.json({ ok: true });
  }

  const user = message.from;
  const chatId = message.chat.id;
  const text = message.text.trim();
  const command = text.split(/\s+/)[0].split("@")[0].toLowerCase();

  if (command === "/start" || command === "/id") {
    await reply(chatId,
      `سلام ${user.first_name ?? ""} 🌐
به ربات ITACHI DIGITAL خوش آمدی.

شناسه عددی تلگرام شما: ${user.id}

برای امنیت، این شناسه فقط برای شناسایی حساب است؛ اطلاعات حساس یا رمز عبور ارسال نکنید.`
    );
    return Response.json({ ok: true });
  }

  if (command === "/owner" || text === "OWNER ITACHI") {
    if (!isAdmin(user.id)) {
      await reply(chatId, "این بخش فقط برای مدیران تأییدشده فعال است. شناسه عددی شما ثبت نشده است.");
      return Response.json({ ok: true });
    }
    await reply(chatId,
      `پنل پایه مدیر ITACHI DIGITAL فعال است.
شناسه مدیر: ${user.id}

دستورهای فعلی:
 /status — بررسی اتصال ربات
 /id — نمایش شناسه عددی

برای فعال‌شدن دسترسی مدیران دیگر، شناسه عددی هر مدیر باید در متغیر محرمانه TELEGRAM_ADMIN_IDS در Netlify ثبت شود.
مدیریت سفارش‌ها، پرداخت‌ها و محصولات هنوز به پنل مدیریتی و اتصال دیتابیس نیاز دارد.`
    );
    return Response.json({ ok: true });
  }

  if (command === "/status") {
    if (!isAdmin(user.id)) {
      await reply(chatId, "دسترسی ندارید.");
    } else {
      await reply(chatId, "اتصال وب‌هوک و پاسخ‌گویی ربات فعال است. این بررسی به معنی آماده‌بودن پرداخت یا پنل کامل سفارش‌ها نیست.");
    }
    return Response.json({ ok: true });
  }

  await reply(chatId, "برای شروع /start را بفرستید. برای دیدن شناسه عددی خود /id را ارسال کنید.");
  return Response.json({ ok: true });
};
