import { createClient } from "@supabase/supabase-js";

type TgUser = { id: number; username?: string; first_name?: string; last_name?: string; language_code?: string };
const env = (key: string) => Netlify.env.get(key)?.trim() ?? "";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function hmac(key: ArrayBuffer | Uint8Array, message: string) {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
async function verifyInitData(initData: string, token: string): Promise<TgUser | null> {
  if (!initData || initData.length > 16_384) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  const userRaw = params.get("user");
  const now = Math.floor(Date.now() / 1000);
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !Number.isInteger(authDate) || authDate > now + 60 || now - authDate > 86_400 || !userRaw) return null;
  params.delete("hash"); params.delete("signature");
  const check = Array.from(params.entries()).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => `${k}=${v}`).join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), token);
  if (toHex(await hmac(secret, check)) !== hash.toLowerCase()) return null;
  try {
    const user = JSON.parse(userRaw) as TgUser;
    return Number.isSafeInteger(user.id) && user.id > 0 ? user : null;
  } catch { return null; }
}
function uuid(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
}

export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supabaseUrl = env("SUPABASE_URL");
  const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
  const botToken = env("TELEGRAM_BOT_TOKEN");
  if (!supabaseUrl || !serviceKey || !botToken) return json({ error: "Admin API is not configured." }, 503);

  let body: any;
  try {
    const raw = await req.text();
    if (raw.length > 32_768) return json({ error: "Request too large." }, 413);
    body = JSON.parse(raw);
  } catch { return json({ error: "Invalid JSON." }, 400); }

  const user = await verifyInitData(String(body.initData ?? ""), botToken);
  if (!user) return json({ error: "Invalid Telegram session." }, 401);

  const allowedIds = env("TELEGRAM_ADMIN_IDS").split(",").map((x) => x.trim()).filter(Boolean);
  if (!allowedIds.includes(String(user.id))) return json({ error: "Administrator access denied." }, 403);

  const ownerId = env("TELEGRAM_OWNER_ID");
  const role = ownerId && String(user.id) === ownerId ? "owner" : "admin";
  const db = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(" ") || null;
  const { error: adminError } = await db.from("telegram_admins").upsert({
    telegram_user_id: user.id, username: user.username ?? null, display_name: displayName, role, is_active: true,
  }, { onConflict: "telegram_user_id" });
  if (adminError) return json({ error: "Could not initialize administrator profile." }, 500);

  if (body.action === "list") {
    const [orders, products, settings, groups, gifts, inventory, audit] = await Promise.all([
      db.from("orders").select("id,order_number,customer_telegram_id,customer_username,customer_name,amount_irr,payment_method,payment_status,fulfillment_status,customer_note,admin_note,created_at,crypto_network,crypto_tx_hash,receipt_storage_path,order_items(product_snapshot,quantity,unit_price_irr,configuration)").order("created_at", { ascending: false }).limit(100),
      db.from("products").select("id,slug,title,price_irr,is_active,metadata").order("sort_order"),
      db.from("store_settings").select("key,value"),
      db.from("group_campaigns").select("id,chat_id,chat_title,approved_by_telegram_id,consent_at,is_enabled,quiet_hours,daily_limit").order("created_at", { ascending: false }),
      db.from("gift_requests").select("id,customer_telegram_id,source_image_path,requested_style,status,admin_note,created_at").order("created_at", { ascending: false }).limit(100),
      db.from("virtual_number_inventory").select("id,product_id,provider,country,number_type,price_irr,stock_count,is_active,notes").order("created_at", { ascending: false }),
      db.from("admin_audit_logs").select("id,telegram_user_id,action,entity_type,entity_id,details,created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (orders.error || products.error || settings.error || groups.error || gifts.error || inventory.error || audit.error) return json({ error: "Could not load admin data." }, 500);
    return json({ ok: true, role, orders: orders.data, products: products.data, settings: settings.data, groups: groups.data, gifts: gifts.data, inventory: inventory.data, audit: audit.data });
  }

  if (body.action === "update_order") {
    if (!uuid(body.orderId)) return json({ error: "Invalid order ID." }, 400);
    const { data, error } = await db.rpc("admin_update_order", {
      p_admin_telegram_id: user.id,
      p_order_id: body.orderId,
      p_payment_status: body.paymentStatus ?? null,
      p_fulfillment_status: body.fulfillmentStatus ?? null,
      p_admin_note: typeof body.adminNote === "string" ? body.adminNote.slice(0, 1000) : null,
    });
    if (error) return json({ error: "Order update rejected by database permissions or validation." }, 422);
    const { data: updatedOrder } = await db.from("orders")
      .select("customer_telegram_id,customer_locale,order_number,payment_status,fulfillment_status")
      .eq("id", body.orderId).single();
    if (updatedOrder?.customer_telegram_id) {
      let customerMessage = "";
      if (updatedOrder.payment_status === "verified") customerMessage = "پرداخت سفارش شما تأیید شد؛ لطفاً صبور باشید تا سفارش آماده شود.";
      if (updatedOrder.fulfillment_status === "ready") customerMessage = "سفارش شما آماده تحویل است. برای دریافت با پشتیبانی در ارتباط باشید.";
      if (updatedOrder.fulfillment_status === "delivered") customerMessage = "سفارش شما تحویل شد. از خرید شما سپاسگزاریم.";
      if (updatedOrder.fulfillment_status === "cancelled") customerMessage = "وضعیت سفارش شما لغو شد. برای پیگیری با پشتیبانی تماس بگیرید.";
      if (customerMessage) {
        try {
          await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method:"POST",headers:{"content-type":"application/json"},
            body:JSON.stringify({chat_id:updatedOrder.customer_telegram_id,text:`سفارش #${updatedOrder.order_number}\n${customerMessage}`}),
          });
        } catch (notifyError) { console.error("customer order notification failed", String(notifyError)); }
      }
    }
    return json({ ok: true, result: data });
  }

  if (body.action === "inventory_add") {
    if (!uuid(body.productId) || !["NoriP","Ripe","Other"].includes(body.provider) ||
        typeof body.country !== "string" || body.country.trim().length < 2 ||
        typeof body.numberType !== "string" || body.numberType.trim().length < 2 ||
        !Number.isSafeInteger(body.priceIrr) || body.priceIrr < 0 ||
        !Number.isInteger(body.stockCount) || body.stockCount < 0) {
      return json({ error: "Invalid virtual-number inventory fields." }, 400);
    }
    const { data, error } = await db.from("virtual_number_inventory").insert({
      product_id:body.productId, provider:body.provider, country:body.country.trim().slice(0,80),
      number_type:body.numberType.trim().slice(0,80), price_irr:body.priceIrr, stock_count:body.stockCount,
      is_active:true,
    }).select("id,provider,country,number_type,price_irr,stock_count").single();
    if (error) return json({ error:"Could not add inventory item." },422);
    await db.from("admin_audit_logs").insert({
      telegram_user_id:user.id, action:"virtual_number_inventory_added", entity_type:"virtual_number_inventory", entity_id:data.id,
      details:{provider:data.provider,country:data.country,stock_count:data.stock_count},
    });
    return json({ok:true,item:data});
  }

  if (body.action === "inventory_update") {
    if (!uuid(body.inventoryId)) return json({error:"Invalid inventory ID."},400);
    const updates: Record<string,unknown> = {};
    if (typeof body.stockCount === "number" && Number.isInteger(body.stockCount) && body.stockCount>=0) updates.stock_count=body.stockCount;
    if (typeof body.isActive === "boolean") updates.is_active=body.isActive;
    if (typeof body.priceIrr === "number" && Number.isSafeInteger(body.priceIrr) && body.priceIrr>=0) updates.price_irr=body.priceIrr;
    if (!Object.keys(updates).length) return json({error:"No valid inventory changes."},400);
    updates.updated_at=new Date().toISOString();
    const {data,error}=await db.from("virtual_number_inventory").update(updates).eq("id",body.inventoryId)
      .select("id,provider,country,number_type,price_irr,stock_count,is_active").single();
    if(error) return json({error:"Could not update inventory."},422);
    await db.from("admin_audit_logs").insert({
      telegram_user_id:user.id,action:"virtual_number_inventory_updated",entity_type:"virtual_number_inventory",entity_id:body.inventoryId,details:updates,
    });
    return json({ok:true,item:data});
  }

  if (body.action === "gift_image") {
    if (!uuid(body.giftId)) return json({ error: "Invalid gift request ID." }, 400);
    const { data: gift, error } = await db.from("gift_requests").select("source_image_path").eq("id", body.giftId).single();
    if (error || !gift?.source_image_path) return json({ error: "Gift image not found." }, 404);
    const { data: signed, error: signError } = await db.storage.from("gift-uploads").createSignedUrl(gift.source_image_path, 300);
    if (signError || !signed?.signedUrl) return json({ error: "Could not create a temporary image link." }, 500);
    return json({ ok: true, url: signed.signedUrl });
  }

  if (body.action === "update_gift") {
    if (!uuid(body.giftId) || !["pending","in_progress","completed","rejected"].includes(body.status)) return json({ error: "Invalid gift request update." }, 400);
    const { data, error } = await db.from("gift_requests").update({
      status: body.status, admin_note: typeof body.adminNote === "string" ? body.adminNote.slice(0,500) : null,
    }).eq("id", body.giftId).select("id,status").single();
    if (error) return json({ error: "Could not update gift request." }, 422);
    await db.from("admin_audit_logs").insert({
      telegram_user_id:user.id, action:"gift_request_updated", entity_type:"gift_request", entity_id:body.giftId,
      details:{status:body.status},
    });
    return json({ok:true,gift:data});
  }

  if (body.action === "group_toggle") {
    if (!uuid(body.groupId) || typeof body.enabled !== "boolean") return json({ error: "Invalid group update." }, 400);
    const { data, error } = await db.from("group_campaigns").update({ is_enabled: body.enabled })
      .eq("id", body.groupId).select("id,chat_id,is_enabled").single();
    if (error) return json({ error: "Could not update group consent status." }, 422);
    await db.from("admin_audit_logs").insert({
      telegram_user_id: user.id, action: "group_campaign_status_changed", entity_type: "group", entity_id: String(data.chat_id),
      details: { enabled: body.enabled },
    });
    return json({ ok: true, group: data });
  }

  if (body.action === "broadcast") {
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (message.length < 2 || message.length > 1000) return json({ error: "Message must contain 2 to 1000 characters." }, 400);
    const { data: groups, error: groupError } = await db.from("group_campaigns")
      .select("id,chat_id,chat_title,daily_limit,quiet_hours")
      .eq("is_enabled", true).limit(200);
    if (groupError) return json({ error: "Could not load opted-in groups." }, 500);

    const now = new Date();
    const results: Array<{ chat_id: number; status: string }> = [];
    for (const group of groups ?? []) {
      const cap = Math.max(0, Math.min(5, Number(group.daily_limit ?? 1)));
      if (cap === 0) { results.push({ chat_id: group.chat_id, status: "disabled_by_daily_limit" }); continue; }

      const quiet = (group.quiet_hours && typeof group.quiet_hours === "object") ? group.quiet_hours as Record<string,string> : {};
      const timezone = quiet.timezone || "UTC";
      const start = quiet.start || "22:00";
      const end = quiet.end || "08:00";
      let localTime = "";
      try {
        localTime = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
      } catch { localTime = now.toISOString().slice(11,16); }
      const minutes = (value: string) => { const [h,m] = value.split(":").map(Number); return h*60+m; };
      const current = minutes(localTime), from = minutes(start), to = minutes(end);
      const inQuiet = from > to ? current >= from || current < to : current >= from && current < to;
      if (inQuiet) { results.push({ chat_id: group.chat_id, status: "quiet_hours" }); continue; }

      const midnight = new Date(now); midnight.setUTCHours(0,0,0,0);
      const { count } = await db.from("admin_audit_logs").select("id", { count: "exact", head: true })
        .eq("action", "group_campaign_attempted").eq("entity_id", String(group.chat_id)).gte("created_at", midnight.toISOString());
      if ((count ?? 0) >= cap) { results.push({ chat_id: group.chat_id, status: "daily_limit_reached" }); continue; }

      const { data: auditEntry, error: auditError } = await db.from("admin_audit_logs").insert({
        telegram_user_id: user.id, action: "group_campaign_attempted", entity_type: "group", entity_id: String(group.chat_id),
        details: { chat_title: group.chat_title, message_length: message.length, status: "attempted" },
      }).select("id").single();
      if (auditError || !auditEntry) { results.push({ chat_id: group.chat_id, status: "audit_failed_no_send" }); continue; }
      try {
        const sent = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: group.chat_id, text: message, disable_web_page_preview: true }),
        });
        const sentBody = await sent.json() as { ok?: boolean };
        const status = sent.ok && sentBody.ok ? "sent" : "telegram_rejected";
        await db.from("admin_audit_logs").update({ details: { chat_title: group.chat_title, message_length: message.length, status } }).eq("id", auditEntry.id);
        results.push({ chat_id: group.chat_id, status });
      } catch {
        await db.from("admin_audit_logs").update({ details: { chat_title: group.chat_title, message_length: message.length, status: "send_failed" } }).eq("id", auditEntry.id);
        results.push({ chat_id: group.chat_id, status: "send_failed" });
      }
    }
    return json({ ok: true, results });
  }

  if (body.action === "set_price") {
    if (role !== "owner" && role !== "admin") return json({ error: "Only owner/admin can change prices." }, 403);
    if (!uuid(body.productId) || !Number.isSafeInteger(body.priceIrr) || body.priceIrr < 0) return json({ error: "Invalid product price." }, 400);
    const { data, error } = await db.rpc("admin_set_product_price", {
      p_admin_telegram_id: user.id,
      p_product_id: body.productId,
      p_price_irr: body.priceIrr,
      p_price_on_request: Boolean(body.priceOnRequest),
    });
    if (error) return json({ error: "Price update rejected by database permissions or validation." }, 422);
    return json({ ok: true, result: data });
  }

  return json({ error: "Unknown action." }, 400);
};
