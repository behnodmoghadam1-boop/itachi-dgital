import { createClient } from "@supabase/supabase-js";
type TelegramUser = { id: number; username?: string; first_name?: string };
type TelegramMessage = {
  message_id: number;
  text?: string;
  chat: { id: number; type: string; title?: string };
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

async function reply(chatId: number, text: string, replyMarkup?: Record<string, unknown>) {
  return telegram("sendMessage", {
    chat_id: chatId, text, disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

const requiredChannels = [
  { username: "@ishowShopX", url: "https://t.me/ishowShopX" },
  { username: "@TrustishowShop", url: "https://t.me/TrustishowShop" },
  { username: "@itachi_channell", url: "https://t.me/itachi_channell" },
];

async function checkRequiredMembership(userId: number) {
  const missing: typeof requiredChannels = [];
  for (const channel of requiredChannels) {
    try {
      const result = await telegram("getChatMember", { chat_id: channel.username, user_id: userId }) as {
        result?: { status?: string };
      };
      const status = result.result?.status;
      if (!status || !["member", "administrator", "creator"].includes(status)) missing.push(channel);
    } catch {
      // Fail closed: without bot membership-check permissions, do not mark the user verified.
      missing.push(channel);
    }
  }
  return missing;
}

function storeKeyboard() {
  const url = env("TELEGRAM_WEBAPP_URL");
  return {
    keyboard: [
      ...(url ? [[{ text: "🛍 ورود به فروشگاه ITACHI", web_app: { url } }]] : []),
      [{ text: "💳 کارت‌به‌کارت" }, { text: "💎 پرداخت با TON" }],
    ],
    resize_keyboard: true,
    is_persistent: true,
    input_field_placeholder: "فروشگاه یا روش پرداخت را انتخاب کنید",
  };
}

async function sendPaymentInstructions(chatId: number, method: "card_to_card" | "crypto_wallet") {
  const supabaseUrl = env("SUPABASE_URL");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    await reply(chatId, "در حال حاضر دریافت اطلاعات پرداخت ممکن نیست. لطفاً با پشتیبانی تماس بگیرید.", storeKeyboard());
    return;
  }
  const db = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await db.from("store_settings").select("value").eq("key", "checkout_payment_methods").maybeSingle();
  if (error || !data?.value) {
    await reply(chatId, "اطلاعات روش پرداخت در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.", storeKeyboard());
    return;
  }
  const setting = data.value[method] as Record<string, unknown> | undefined;
  if (!setting || setting.enabled !== true) {
    await reply(chatId, "این روش پرداخت موقتاً غیرفعال است.", storeKeyboard());
    return;
  }
  if (method === "card_to_card") {
    const card = typeof setting.card_number === "string" ? setting.card_number : "";
    const holder = typeof setting.account_holder === "string" ? setting.account_holder : "";
    if (!/^\d{16}$/.test(card) || !holder) {
      await reply(chatId, "اطلاعات کارت‌به‌کارت هنوز کامل تنظیم نشده است. با پشتیبانی تماس بگیرید.", storeKeyboard());
      return;
    }
    await reply(chatId,
      `💳 اطلاعات پرداخت کارت‌به‌کارت

شماره کارت:
${card}

به نام:
${holder}

پس از واریز، تصویر رسید و شماره سفارش را برای پشتیبانی ارسال کنید. پرداخت پس از بررسی مدیر تأیید می‌شود؛ ارسال رسید به معنی تأیید پرداخت نیست.`,
      storeKeyboard()
    );
    return;
  }
  const networks = Array.isArray(setting.supported_networks) ? setting.supported_networks : [];
  const address = typeof setting.address === "string" ? setting.address : "";
  if (!networks.includes("TON") || !address.startsWith("UQ") && !address.startsWith("EQ")) {
    await reply(chatId, "آدرس کیف پول TON هنوز معتبر یا کامل تنظیم نشده است. با پشتیبانی تماس بگیرید.", storeKeyboard());
    return;
  }
  await reply(chatId,
    `💎 پرداخت با TON

شبکه: TON
آدرس کیف پول:
${address}

فقط روی شبکه TON انتقال دهید. پس از پرداخت، هش تراکنش (TxID) و شماره سفارش را برای پشتیبانی ارسال کنید. تراکنش پس از بررسی مدیر تأیید می‌شود.`,
    storeKeyboard()
  );
}

function adminKeyboard() {
  const url = env("TELEGRAM_WEBAPP_URL");
  return url ? { inline_keyboard: [[{ text: "پنل مدیریت", web_app: { url: url + (url.includes("?") ? "&" : "?") + "admin=1" } }]] } : undefined;
}

function isAdmin(userId: number) {
  const ids = env("TELEGRAM_ADMIN_IDS").split(",").map((id) => id.trim()).filter(Boolean);
  return ids.includes(String(userId));
}

function isOwner(userId: number) {
  const ownerId = env("TELEGRAM_OWNER_ID");
  const ownerIds = ownerId.split(",").map((id) => id.trim()).filter(Boolean);
  return ownerIds.includes(String(userId)) && isAdmin(userId);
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
  if (!message?.from || !message.chat || !message.text) return Response.json({ ok: true });

  const user = message.from;
  const chatId = message.chat.id;
  const text = message.text.trim();
  const command = text.split(/\s+/)[0].split("@")[0].toLowerCase();

  if (message.chat.type === "group" || message.chat.type === "supergroup") {
    if (command === "/campaign_on" || command === "/campaign_off") {
      let member: { result?: { status?: string } };
      try {
        member = await telegram("getChatMember", { chat_id: chatId, user_id: user.id }) as { result?: { status?: string } };
      } catch {
        await reply(chatId, "برای مدیریت عضویت کمپین، لطفاً دسترسی مدیر به ربات بدهید و دوباره تلاش کنید.");
        return Response.json({ ok: true });
      }
      if (!["administrator", "creator"].includes(member.result?.status ?? "")) {
        await reply(chatId, "فقط مدیران گروه می‌توانند عضویت در کمپین‌های اطلاع‌رسانی را فعال یا غیرفعال کنند.");
        return Response.json({ ok: true });
      }
      const supabaseUrl = env("SUPABASE_URL");
      const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
      if (!supabaseUrl || !serviceKey) {
        await reply(chatId, "تنظیمات سرور کامل نیست؛ ثبت رضایت گروه انجام نشد.");
        return Response.json({ ok: true });
      }
      const db = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
      const { data: existing } = await db.from("group_campaigns").select("id").eq("chat_id", chatId).maybeSingle();
      const enabled = command === "/campaign_on";
      const values = {
        chat_id: chatId, chat_title: message.chat.title ?? null,
        approved_by_telegram_id: user.id, consent_at: new Date().toISOString(),
        is_enabled: enabled, daily_limit: 1,
        quiet_hours: { start: "22:00", end: "08:00", timezone: "UTC" },
      };
      const result = existing?.id
        ? await db.from("group_campaigns").update({ ...values, is_enabled: enabled }).eq("id", existing.id)
        : await db.from("group_campaigns").insert(values);
      if (result.error) {
        await reply(chatId, "ثبت تنظیمات کمپین انجام نشد. لطفاً بعداً دوباره تلاش کنید.");
      } else if (enabled) {
        await reply(chatId, "رضایت مدیر گروه ثبت شد. گروه برای پیام‌های اطلاع‌رسانی محدود فعال شد. برای لغو، /campaign_off را بفرستید.");
      } else {
        await reply(chatId, "ارسال کمپین برای این گروه غیرفعال شد.");
      }
      return Response.json({ ok: true });
    }
    return Response.json({ ok: true });
  }
  if (message.chat.type !== "private") return Response.json({ ok: true });

  if (text === "💳 کارت‌به‌کارت" || command === "/card") {
    await sendPaymentInstructions(chatId, "card_to_card");
    return Response.json({ ok: true });
  }

  if (text === "💎 پرداخت با TON" || command === "/ton") {
    await sendPaymentInstructions(chatId, "crypto_wallet");
    return Response.json({ ok: true });
  }

  if (command === "/id") {
    await reply(chatId, `شناسه عددی تلگرام شما: ${user.id}`);
    return Response.json({ ok: true });
  }

  if (command === "/start") {
    const missing = await checkRequiredMembership(user.id);
    if (missing.length) {
      const buttons = missing.map((channel) => [{ text: "عضویت در " + channel.username, url: channel.url }]);
      await reply(chatId,
        `سلام ${user.first_name ?? ""} 🌐
برای استفاده از فروشگاه، ابتدا عضو کانال‌های زیر شو و سپس دستور /verify را بفرست:

شناسه عددی تلگرام شما: ${user.id}`,
        { inline_keyboard: buttons.filter((_, index) => index < missing.length) }
      );
      return Response.json({ ok: true });
    }
    await reply(chatId,
      `سلام ${user.first_name ?? ""} 🌐
به ربات ITACHI DIGITAL خوش آمدی.

شناسه عددی تلگرام شما: ${user.id}
برای شروع خرید از دکمه فروشگاه استفاده کن.

برای امنیت، اطلاعات حساس یا رمز عبور ارسال نکنید.`,
      storeKeyboard()
    );
    return Response.json({ ok: true });
  }

  if (command === "/verify") {
    const missing = await checkRequiredMembership(user.id);
    if (missing.length) {
      await reply(chatId, "هنوز عضویت همه کانال‌های الزامی تأیید نشده است. پس از عضویت دوباره /verify را بفرستید.");
    } else {
      await reply(chatId, "عضویت شما تأیید شد. حالا می‌توانید وارد فروشگاه شوید.", storeKeyboard());
    }
    return Response.json({ ok: true });
  }

  if (command === "/owner" || text === "OWNER ITACHI") {
    if (!isOwner(user.id)) {
      await reply(chatId, "دسترسی Owner تأیید نشد. این دستور فقط برای شناسه ثبت‌شده در TELEGRAM_OWNER_ID فعال است.");
      return Response.json({ ok: true });
    }
    const keyboard = adminKeyboard();
    if (!keyboard) {
      await reply(chatId, "پنل مدیریت هنوز آدرس وب‌اپ ندارد. متغیر TELEGRAM_WEBAPP_URL را در Netlify بررسی کنید.");
      return Response.json({ ok: true });
    }
    await reply(chatId,
      `سلام مالک ITACHI DIGITAL 👑
هویت شما تأیید شد.

از دکمه زیر پنل مدیریت را باز کنید. ورود به پنل دوباره در سرور بررسی می‌شود؛ صرف داشتن لینک دسترسی ایجاد نمی‌کند.
شناسه مالک: ${user.id}`,
      keyboard
    );
    return Response.json({ ok: true });
  }

  if (command === "/orders") {
    if (!isAdmin(user.id)) await reply(chatId, "دسترسی ندارید.");
    else await reply(chatId, "برای مدیریت سفارش‌ها و قیمت‌ها، پنل امن را باز کنید.", adminKeyboard());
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
