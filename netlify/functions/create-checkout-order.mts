import { createClient } from "@supabase/supabase-js";

type TelegramUser = {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
};

type CartItem = {
  product_id: string;
  variant_id?: string | null;
  quantity?: number;
  configuration?: Record<string, unknown>;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

async function hmac(key: ArrayBuffer | Uint8Array, message: string) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function verifyTelegramInitData(initData: string, botToken: string) {
  if (!initData || initData.length > 16_384) return null;
  const params = new URLSearchParams(initData);
  const receivedHash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  const userRaw = params.get("user");
  if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash) || !Number.isInteger(authDate) || !userRaw) return null;

  const now = Math.floor(Date.now() / 1000);
  if (authDate > now + 60 || now - authDate > 86_400) return null;

  params.delete("hash");
  params.delete("signature");
  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = await hmac(new TextEncoder().encode("WebAppData"), botToken);
  const expectedHash = hex(await hmac(secretKey, dataCheckString));
  if (!constantTimeEqual(expectedHash, receivedHash.toLowerCase())) return null;

  try {
    const user = JSON.parse(userRaw) as TelegramUser;
    if (!Number.isSafeInteger(user.id) || user.id <= 0) return null;
    return user;
  } catch {
    return null;
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Netlify.env.get("SUPABASE_URL")?.trim();
  const serviceRoleKey = Netlify.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  const botToken = Netlify.env.get("TELEGRAM_BOT_TOKEN")?.trim();
  if (!supabaseUrl || !serviceRoleKey || !botToken) {
    return json({ error: "Checkout is not configured on the server." }, 503);
  }

  let body: {
    initData?: string;
    idempotencyKey?: string;
    items?: CartItem[];
    customerNote?: string;
  };
  try {
    const raw = await req.text();
    if (raw.length > 65_536) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const user = await verifyTelegramInitData(body.initData ?? "", botToken);
  if (!user) return json({ error: "Telegram session is invalid or expired. Reopen the Mini App." }, 401);
  if (!isUuid(body.idempotencyKey)) return json({ error: "A valid checkout idempotency key is required." }, 400);
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) {
    return json({ error: "Cart must contain between 1 and 30 items." }, 400);
  }

  const items: CartItem[] = [];
  for (const item of body.items) {
    if (!item || !isUuid(item.product_id) || (item.variant_id != null && !isUuid(item.variant_id))) {
      return json({ error: "One or more cart items are invalid." }, 400);
    }
    const quantity = item.quantity ?? 1;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      return json({ error: "Invalid item quantity." }, 400);
    }
    const configuration = item.configuration && typeof item.configuration === "object" && !Array.isArray(item.configuration)
      ? item.configuration
      : {};
    items.push({
      product_id: item.product_id,
      variant_id: item.variant_id ?? null,
      quantity,
      configuration,
    });
  }

  // Digital goods sold inside Telegram Mini Apps must use Telegram Stars.
  // External payment methods belong to a separate, clearly identified web checkout.
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await supabase.rpc("create_checkout_order", {
    p_customer_telegram_id: user.id,
    p_telegram_chat_id: user.id,
    p_customer_username: user.username ?? null,
    p_customer_name: [user.first_name, user.last_name].filter(Boolean).join(" ") || null,
    p_customer_locale: user.language_code ?? "fa",
    p_payment_method: "telegram_stars",
    p_idempotency_key: body.idempotencyKey,
    p_items: items,
    p_customer_note: typeof body.customerNote === "string" ? body.customerNote.slice(0, 1000) : null,
  });

  if (error) {
    console.error("checkout order creation failed", { code: error.code, message: error.message });
    return json({ error: "Could not create the order. Please review your cart and try again." }, 422);
  }
  const ownerIds = (Netlify.env.get("TELEGRAM_ADMIN_IDS") ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  if (ownerIds.length) {
    const order = data as { order_number?: number; amount_irr?: number; quote_required?: boolean };
    const amount = order.quote_required ? "نیازمند استعلام قیمت" : `${Math.round(Number(order.amount_irr ?? 0) / 10).toLocaleString("fa-IR")} تومان`;
    const message = `🛍 درخواست سفارش جدید ITACHI DGITAL
شماره سفارش: #${order.order_number ?? "—"}
مبلغ ثبت‌شده: ${amount}
وضعیت: در انتظار بررسی مدیر
پرداخت انجام نشده است.`;
    await Promise.all(ownerIds.map(async (chatId) => {
      try {
        await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: message }),
        });
      } catch (notifyError) {
        console.error("owner notification failed", { chatId, error: String(notifyError) });
      }
    }));
  }
  return json({ ok: true, order: data });
};
