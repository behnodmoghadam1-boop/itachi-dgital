import { createClient } from "@supabase/supabase-js";

type TgUser = { id: number; username?: string; first_name?: string; last_name?: string };
const env = (key: string) => Netlify.env.get(key)?.trim() ?? "";
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function hmac(key: ArrayBuffer | Uint8Array, message: string) {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

async function verifyInitData(initData: string, token: string): Promise<TgUser | null> {
  if (!initData || initData.length > 16_384) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash"), authDate = Number(params.get("auth_date")), rawUser = params.get("user");
  const now = Math.floor(Date.now() / 1000);
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !Number.isInteger(authDate) ||
      authDate > now + 60 || now - authDate > 86_400 || !rawUser) return null;
  params.delete("hash"); params.delete("signature");
  const check = Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), token);
  if (hex(await hmac(secret, check)) !== hash.toLowerCase()) return null;
  try {
    const user = JSON.parse(rawUser) as TgUser;
    return Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch { return null; }
}

const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = env("SUPABASE_URL"), serviceKey = env("SUPABASE_SERVICE_ROLE_KEY"), token = env("TELEGRAM_BOT_TOKEN");
  if (!url || !serviceKey || !token) return json({ error: "Payment submission is not configured." }, 503);

  let body: any;
  try {
    const raw = await req.text();
    if (raw.length > 6_000_000) return json({ error: "Request is too large." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Invalid JSON." }, 400); }

  const user = await verifyInitData(String(body.initData ?? ""), token);
  if (!user) return json({ error: "Invalid or expired Telegram session." }, 401);
  if (!isUuid(body.orderId)) return json({ error: "Invalid order ID." }, 400);
  const method = body.paymentMethod;
  if (method !== "bank_transfer" && method !== "crypto") return json({ error: "Unsupported payment method." }, 400);

  const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: order, error: orderError } = await db.from("orders")
    .select("id,order_number,customer_telegram_id,payment_method,payment_status")
    .eq("id", body.orderId).eq("customer_telegram_id", user.id).maybeSingle();
  if (orderError || !order) return json({ error: "Order not found for this Telegram account." }, 404);
  if (order.payment_method !== method) {
    return json({ error: "This payment method does not match the order." }, 409);
  }
  if (!["pending", "submitted"].includes(order.payment_status)) {
    return json({ error: "This order is not accepting payment submissions." }, 409);
  }

  let receiptPath: string | null = null;
  let network: string | null = null;
  let txHash: string | null = null;
  if (method === "bank_transfer") {
    const mime = String(body.contentType ?? "");
    const ext = mime === "application/pdf" ? "pdf" : mime === "image/jpeg" ? "jpg" :
      mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : null;
    if (!ext || typeof body.base64 !== "string" || body.base64.length > 5_600_000) {
      return json({ error: "Attach a JPG, PNG, WEBP, or PDF receipt (maximum 4 MB)." }, 400);
    }
    let binary: string;
    try { binary = atob(body.base64); } catch { return json({ error: "Invalid receipt encoding." }, 400); }
    if (binary.length < 100 || binary.length > 4 * 1024 * 1024) return json({ error: "Receipt must be between 100 bytes and 4 MB." }, 400);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const valid = (mime === "application/pdf" && binary.startsWith("%PDF-")) ||
      (mime === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
      (mime === "image/png" && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
      (mime === "image/webp" && binary.slice(0, 4) === "RIFF" && binary.slice(8, 12) === "WEBP");
    if (!valid) return json({ error: "Receipt content does not match its file type." }, 400);
    const bucket = "payment-receipts";
    const { error: bucketError } = await db.storage.createBucket(bucket, {
      public: false, fileSizeLimit: "4MB",
      allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    });
    if (bucketError && !/already exists|duplicate|resource already exists/i.test(bucketError.message)) {
      return json({ error: "Private receipt storage could not be initialized." }, 500);
    }
    const uploadedPath = `${user.id}/${crypto.randomUUID()}.${ext}`;
    receiptPath = uploadedPath;
    const { error: uploadError } = await db.storage.from(bucket).upload(uploadedPath, bytes, { contentType: mime, upsert: false });
    if (uploadError) return json({ error: "Receipt upload failed." }, 500);
  } else {
    network = String(body.network ?? "").toUpperCase();
    txHash = typeof body.transactionHash === "string" ? body.transactionHash.trim() : "";
    if (typeof network !== "string" || !["TON", "TRON"].includes(network) || !/^[a-fA-F0-9]{32,128}$/.test(txHash)) {
      return json({ error: "Provide a valid TON or TRON transaction hash." }, 400);
    }
  }

  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const { data, error } = await db.rpc("record_manual_payment_submission", {
    p_order_id: order.id,
    p_customer_telegram_id: user.id,
    p_payment_method: method,
    p_receipt_storage_path: receiptPath ?? undefined,
    p_crypto_network: network ?? undefined,
    p_crypto_tx_hash: txHash ?? undefined,
    p_customer_note: note || null,
  });
  if (error) {
    if (receiptPath) await db.storage.from("payment-receipts").remove([receiptPath]);
    console.error("manual payment submission rejected", { code: error.code, message: error.message });
    return json({ error: "Payment submission could not be recorded. Contact support if you already transferred funds." }, 422);
  }

  const admins = env("TELEGRAM_ADMIN_IDS").split(",").map((x) => x.trim()).filter(Boolean);
  const notice = `💳 مدرک پرداخت سفارش #${order.order_number} ثبت شد.\nروش: ${method === "bank_transfer" ? "کارت‌به‌کارت" : network}\nشناسه کاربر: ${user.id}\nوضعیت: در انتظار بررسی دستی (هنوز تأیید نشده).`;
  await Promise.all(admins.map(async (chatId) => {
    try {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: notice }),
      });
    } catch (e) { console.error("payment admin notification failed", String(e)); }
  }));
  return json({ ok: true, result: data, message: "Payment submission received; funds have not been verified." });
};
