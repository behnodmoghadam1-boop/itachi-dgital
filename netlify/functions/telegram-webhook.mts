import { createClient } from "@supabase/supabase-js";

type TelegramUser = { id: number; username?: string; first_name?: string; last_name?: string; language_code?: string };
type TelegramChat = { id: number; type: string; title?: string };
type TelegramMessage = {
  message_id: number; text?: string; chat: TelegramChat; from?: TelegramUser; photo?: Array<{ file_id: string; file_size?: number }>;
  successful_payment?: { currency: string; total_amount: number; invoice_payload: string; telegram_payment_charge_id: string };
};
type TelegramCallback = { id: string; from: TelegramUser; data?: string; message?: TelegramMessage };
type TelegramPreCheckout = { id: string; from: TelegramUser; currency: string; total_amount: number; invoice_payload: string };
type TelegramUpdate = { update_id: number; message?: TelegramMessage; callback_query?: TelegramCallback; pre_checkout_query?: TelegramPreCheckout };
type Category = { id: string; slug: string; sort_order: number; translations: Record<string, unknown> };
type Product = {
  id: string; category_id: string | null; slug: string; product_type: string;
  title: Record<string, string>; description: Record<string, string>;
  price_irr: number; image_url: string | null; metadata: Record<string, unknown>;
};
type CartItem = { product_id: string; quantity: number; configuration: Record<string, unknown> };
type CartSession = {
  telegram_user_id: number; chat_id: number; items: CartItem[];
  pending_action: Record<string, unknown>; terms_accepted_at: string | null; locale: string;
};

const env = (key: string) => Netlify.env.get(key)?.trim() ?? "";
const supabaseUrl = env("SUPABASE_URL");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
const db = supabaseUrl && serviceKey
  ? createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
  : null;

function getDb() {
  if (!db) throw new Error("Database is not configured");
  return db;
}

async function telegram(method: string, payload: Record<string, unknown>) {
  const token = env("TELEGRAM_BOT_TOKEN");
  if (!token) throw new Error("Missing TELEGRAM_BOT_TOKEN");
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  });
  const result = await response.json() as { ok?: boolean; description?: string; result?: unknown };
  if (!response.ok || !result.ok) throw new Error(result.description ?? ("Telegram API " + method + " failed"));
  return result;
}

async function reply(chatId: number, text: string, replyMarkup?: Record<string, unknown>) {
  return telegram("sendMessage", {
    chat_id: chatId, text, disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

function mainKeyboard() {
  const miniAppUrl = env("TELEGRAM_MINI_APP_URL") || "https://itachi-dgital-store-d2hc.netlify.app";
  return {
    keyboard: [
      [{ text: "🚀 باز کردن مینی‌اپ", web_app: { url: miniAppUrl } }],
      [{ text: "🛍 خرید محصولات" }, { text: "🗂 دسته‌بندی‌ها" }],
      [{ text: "🛒 سبد خرید" }, { text: "📦 سفارش‌های من" }],
      [{ text: "🔎 جستجوی محصول" }, { text: "💎 پرداخت با استارز" }],
      [{ text: "🎁 گیفت و NFT" }, { text: "🆘 پشتیبانی" }],
      [{ text: "📜 قوانین خرید" }, { text: "🌐 زبان" }],
      [{ text: "🏠 خانه" }],
    ],
    resize_keyboard: true, is_persistent: true,
    input_field_placeholder: "یک بخش از فروشگاه را انتخاب کن",
  };
}

function translated(value: unknown, fallback: string) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    if (typeof obj.fa === "string") return obj.fa;
    if (typeof obj.title === "string") return obj.title;
  }
  return fallback;
}

function categoryTitle(category: Category, locale = "fa") {
  return translated(category.translations?.[locale] ?? category.translations?.fa, category.slug);
}
function productTitle(product: Product, locale = "fa") {
  return product.title?.[locale] ?? product.title?.fa ?? product.slug;
}
function productDescription(product: Product, locale = "fa") {
  return product.description?.[locale] ?? product.description?.fa ?? "";
}
function isQuote(product: Product) {
  return product.metadata?.price_on_request === true || Number(product.price_irr) <= 0;
}
function toman(irr: number) {
  return new Intl.NumberFormat("fa-IR").format(Math.round(Number(irr) / 10));
}
function priceText(product: Product, locale = "fa") {
  if (isQuote(product)) return locale === "en" ? "Price on request" : locale === "ar" ? "السعر عند الطلب" : "استعلام قیمت";
  const formatter = new Intl.NumberFormat(locale === "fa" ? "fa-IR" : locale);
  if (product.metadata?.unit === "GB" && Number(product.metadata?.price_per_gb_toman) > 0) {
    return formatter.format(Number(product.metadata.price_per_gb_toman)) + (locale === "fa" ? " تومان / GB" : " Toman / GB");
  }
  return formatter.format(Math.round(Number(product.price_irr) / 10)) + (locale === "fa" ? " تومان" : " Toman");
}

async function loadCategories(): Promise<Category[]> {
  const { data, error } = await getDb().from("categories")
    .select("id,slug,sort_order,translations").eq("is_active", true).order("sort_order");
  if (error) throw error;
  return (data ?? []) as Category[];
}
async function loadProducts(): Promise<Product[]> {
  const { data, error } = await getDb().from("products")
    .select("id,category_id,slug,product_type,title,description,price_irr,image_url,metadata")
    .eq("is_active", true).order("sort_order");
  if (error) throw error;
  return (data ?? []) as Product[];
}

async function getSession(userId: number, chatId: number): Promise<CartSession> {
  const { data, error } = await getDb().from("telegram_cart_sessions")
    .select("telegram_user_id,chat_id,items,pending_action,terms_accepted_at,locale")
    .eq("telegram_user_id", userId).maybeSingle();
  if (error) throw error;
  return data ? {
    telegram_user_id: userId, chat_id: chatId,
    items: Array.isArray(data.items) ? data.items as CartItem[] : [],
    pending_action: data.pending_action && typeof data.pending_action === "object" ? data.pending_action : {},
    terms_accepted_at: data.terms_accepted_at ?? null, locale: data.locale ?? "fa",
  } : { telegram_user_id: userId, chat_id: chatId, items: [], pending_action: {}, terms_accepted_at: null, locale: "fa" };
}

async function saveSession(session: CartSession) {
  const now = new Date();
  const { error } = await getDb().from("telegram_cart_sessions").upsert({
    telegram_user_id: session.telegram_user_id, chat_id: session.chat_id,
    items: session.items, pending_action: session.pending_action,
    terms_accepted_at: session.terms_accepted_at, locale: session.locale,
    updated_at: now.toISOString(), expires_at: new Date(now.getTime() + 30 * 86400000).toISOString(),
  }, { onConflict: "telegram_user_id" });
  if (error) throw error;
}

async function showCategories(chatId: number, userId: number) {
  const locale = (await getSession(userId, chatId)).locale;
  const categories = await loadCategories();
  if (!categories.length) {
    await reply(chatId, "فعلاً دسته‌بندی فعالی ثبت نشده است.", mainKeyboard());
    return;
  }
  const rows: Array<Array<{ text: string }>> = [];
  for (let i = 0; i < categories.length; i += 2) {
    rows.push(categories.slice(i, i + 2).map((category) => ({ text: categoryTitle(category, locale) })));
  }
  rows.push([{ text: "⬅️ منوی اصلی" }, { text: "🏠 خانه" }]);
  await reply(chatId, "🗂 دسته‌بندی خدمات فروشگاه\nیکی از دسته‌ها را انتخاب کن:", {
    keyboard: rows, resize_keyboard: true, is_persistent: true,
    input_field_placeholder: "دسته‌بندی موردنظرت را انتخاب کن",
  });
}

async function showProductList(chatId: number, products: Product[], title: string, page = 0, categoryId = "all", locale = "fa") {
  const pageSize = 8;
  const start = page * pageSize;
  const slice = products.slice(start, start + pageSize);
  if (!products.length) {
    await reply(chatId, "در این بخش فعلاً محصول فعالی برای نمایش وجود ندارد.", mainKeyboard());
    return;
  }
  const rows: Array<Array<{ text: string; callback_data: string }>> = slice.map((product) => [{
    text: (productTitle(product, locale) + " · " + priceText(product, locale)).slice(0, 64),
    callback_data: "prod:" + product.id,
  }]);
  const pages = Math.ceil(products.length / pageSize);
  if (pages > 1) {
    const nav: Array<{ text: string; callback_data: string }> = [];
    if (page > 0) nav.push({ text: "⬅️ قبلی", callback_data: "page:" + categoryId + ":" + (page - 1) });
    if (page + 1 < pages) nav.push({ text: "بعدی ➡️", callback_data: "page:" + categoryId + ":" + (page + 1) });
    if (nav.length) rows.push(nav);
  }
  await reply(chatId, title + "\n\n" + products.length + " محصول فعال؛ برای دیدن جزئیات انتخاب کن:", { inline_keyboard: rows });
  await reply(chatId, "برای سبد خرید، سفارش‌ها یا بخش‌های دیگر از منوی پایین استفاده کن.", mainKeyboard());
}

async function showProduct(chatId: number, product: Product, locale = "fa") {
  const meta = product.metadata ?? {};
  const details = [
    "🛍 " + productTitle(product, locale), "", productDescription(product, locale), "",
    (locale === "en" ? "Price: " : locale === "ar" ? "السعر: " : "قیمت: ") + priceText(product, locale),
    meta.duration_months ? "مدت: " + String(meta.duration_months) + " ماه" : "",
    meta.unit === "GB" ? "قیمت بر اساس حجم انتخابی محاسبه می‌شود." : "",
    meta.requires_config_name === true ? "برای ثبت سفارش، نام کانفیگ هم دریافت می‌شود." : "",
    meta.requires_customer_image === true ? "برای انجام این سفارش به عکس شما نیاز است؛ پس از ثبت درخواست، پشتیبانی برای دریافت فایل راهنمایی می‌کند." : "",
    isQuote(product) ? "این محصول قبل از پرداخت نیاز به استعلام قیمت دارد." : "",
  ].filter(Boolean).join("\n");
  const markup = {
    inline_keyboard: [
      [{ text: "➕ افزودن به سبد خرید", callback_data: "add:" + product.id }],
      [{ text: "🛒 مشاهده سبد خرید", callback_data: "cart" }],
    ],
  };
  if (product.image_url) {
    try {
      await telegram("sendPhoto", { chat_id: chatId, photo: product.image_url, caption: details.slice(0, 1024), reply_markup: markup });
      return;
    } catch { /* Fall back to a text product card if Telegram cannot fetch the image. */ }
  }
  await reply(chatId, details, markup);
}

async function addItem(session: CartSession, product: Product, configuration: Record<string, unknown>) {
  const existing = session.items.find((item) =>
    item.product_id === product.id && JSON.stringify(item.configuration ?? {}) === JSON.stringify(configuration ?? {})
  );
  if (existing) existing.quantity = Math.min(100, existing.quantity + 1);
  else session.items.push({ product_id: product.id, quantity: 1, configuration });
  session.pending_action = {};
  await saveSession(session);
}

async function beginAdd(chatId: number, session: CartSession, product: Product) {
  const meta = product.metadata ?? {};
  if (meta.requires_customer_image === true) {
    session.pending_action = { type: "gift_image", product_id: product.id };
    await saveSession(session);
    await reply(chatId, "برای «" + productTitle(product) + "» عکس موردنظر را همین‌جا به صورت تصویر ارسال کن تا به سفارش پیوست شود.", mainKeyboard());
    return;
  }
  if (meta.unit === "GB" && Number(meta.price_per_gb_toman) > 0) {
    session.pending_action = { type: "volume", product_id: product.id };
    await saveSession(session);
    await reply(chatId, "برای «" + productTitle(product) + "» حجم موردنیاز را به عدد GB بفرست.\nحداقل ۱ و حداکثر ۱۰۰ گیگابایت.", mainKeyboard());
    return;
  }
  const config: Record<string, unknown> = {};
  if (meta.volume_gb) config.volume_gb = Number(meta.volume_gb);
  if (meta.requires_config_name === true) {
    session.pending_action = { type: "config_name", product_id: product.id, configuration: config };
    await saveSession(session);
    await reply(chatId, "نام دلخواه کانفیگ برای «" + productTitle(product) + "» را بفرست (۲ تا ۵۰ کاراکتر).", mainKeyboard());
    return;
  }
  await addItem(session, product, config);
  await reply(chatId, "✅ «" + productTitle(product) + "» به سبد خرید اضافه شد.", mainKeyboard());
}

function cartSummary(items: CartItem[], products: Product[]) {
  let total = 0;
  let quote = false;
  const lines: string[] = ["🛒 سبد خرید شما", ""];
  for (const item of items) {
    const product = products.find((entry) => entry.id === item.product_id);
    if (!product) continue;
    const lineQuote = isQuote(product);
    quote = quote || lineQuote;
    const volume = Number(item.configuration?.volume_gb ?? 0);
    const unitIrr = product.metadata?.unit === "GB" && Number(product.metadata?.price_per_gb_toman) > 0
      ? Math.round(Number(product.metadata.price_per_gb_toman) * volume * 10)
      : Number(product.price_irr);
    const line = lineQuote ? "استعلام قیمت" : toman(unitIrr * item.quantity) + " تومان";
    if (!lineQuote) total += unitIrr * item.quantity;
    const config = item.configuration?.volume_gb ? " · " + String(item.configuration.volume_gb) + "GB" : "";
    lines.push("• " + productTitle(product, locale) + config + " × " + item.quantity + " — " + line);
  }
  lines.push("");
  lines.push("جمع فعلی: " + toman(total) + " تومان" + (quote ? " + موارد نیازمند استعلام" : ""));
  return { text: lines.join("\n"), total, quote };
}

async function showCart(chatId: number, userId: number) {
  const session = await getSession(userId, chatId);
  const products = await loadProducts();
  const summary = cartSummary(session.items, products, session.locale);
  if (!session.items.length) {
    await reply(chatId, "🛒 سبد خریدت خالی است.\nاز بخش محصولات، کالاها یا خدمات را اضافه کن.", mainKeyboard());
    return;
  }
  const rows: Array<Array<{ text: string; callback_data: string }>> = [];
  for (const item of session.items) {
    const product = products.find((entry) => entry.id === item.product_id);
    if (!product) continue;
    rows.push([
      { text: "➖", callback_data: "qty:-:" + item.product_id },
      { text: String(item.quantity) + " عدد", callback_data: "noop" },
      { text: "➕", callback_data: "qty:+:" + item.product_id },
      { text: "حذف", callback_data: "remove:" + item.product_id },
    ]);
  }
  rows.push([{ text: "🧹 خالی کردن سبد", callback_data: "clear" }]);
  rows.push([{ text: "📜 قوانین و ادامه خرید", callback_data: "checkout" }]);
  await reply(chatId, summary.text, { inline_keyboard: rows });
}

async function showOrders(chatId: number, user: TelegramUser) {
  const { data, error } = await getDb().from("orders")
    .select("order_number,product_snapshot,quantity,amount_irr,payment_status,fulfillment_status,created_at")
    .eq("customer_telegram_id", user.id).order("created_at", { ascending: false }).limit(10);
  if (error) throw error;
  if (!data?.length) {
    await reply(chatId, "هنوز سفارشی برای حساب تلگرام شما ثبت نشده است.", mainKeyboard());
    return;
  }
  const payment: Record<string, string> = { pending: "در انتظار پرداخت", submitted: "در انتظار بررسی پرداخت", verified: "پرداخت تأیید شد", rejected: "پرداخت رد شد", refunded: "بازپرداخت شد" };
  const fulfilment: Record<string, string> = { awaiting_review: "در انتظار بررسی", processing: "در حال انجام", ready: "آماده تحویل", delivered: "تحویل‌شده", cancelled: "لغوشده" };
  const lines = ["📦 آخرین سفارش‌های شما", ""];
  for (const order of data) {
    const snapshot = order.product_snapshot as Record<string, unknown> | null;
    const titleObj = snapshot?.title as Record<string, string> | undefined;
    lines.push("سفارش #" + order.order_number);
    lines.push("محصول: " + (titleObj?.fa ?? "چند محصول"));
    lines.push("مبلغ: " + toman(Number(order.amount_irr)) + " تومان");
    lines.push("پرداخت: " + (payment[order.payment_status] ?? order.payment_status));
    lines.push("وضعیت: " + (fulfilment[order.fulfillment_status] ?? order.fulfillment_status), "");
  }
  await reply(chatId, lines.join("\n"), mainKeyboard());
}

function termsText() {
  return [
    "📜 قوانین خرید ITACHI DGITAL", "",
    "۱) با ثبت سفارش، اطلاعات لازم برای ارائه خدمت را درست و کامل ارسال می‌کنید.",
    "۲) زمان تحویل خدمات دیجیتال به نوع سفارش و موجودی/ظرفیت ارائه‌دهنده بستگی دارد.",
    "۳) سفارش‌های دارای برچسب «استعلام قیمت» تا تأیید مبلغ نهایی، فاکتور پرداخت ندارند.",
    "۴) پرداخت سفارش دیجیتال داخل تلگرام فقط از طریق Telegram Stars (XTR) انجام می‌شود.",
    "۵) سفارش پس از پرداخت موفق، برای بررسی و انجام به مدیر ارجاع می‌شود؛ پرداخت به معنی تحویل فوری نیست.",
    "۶) برای پیگیری، اختلاف یا درخواست بازپرداخت از بخش پشتیبانی یا /paysupport استفاده کنید.",
    "۷) اطلاعات حساس مانند رمز عبور، کد ورود و کد دومرحله‌ای را در چت ارسال نکنید.", "",
    "با انتخاب «تأیید قوانین»، موافقت خود را با این شرایط اعلام می‌کنید.",
  ].join("\n");
}

async function showTerms(chatId: number, userId: number) {
  const session = await getSession(userId, chatId);
  await reply(chatId, termsText(), {
    inline_keyboard: [[{ text: "✅ قوانین را خواندم و می‌پذیرم", callback_data: "terms_accept" }]],
  });
  if (session.terms_accepted_at) await reply(chatId, "قبلاً قوانین را پذیرفته‌ای. در صورت تغییر قوانین، لطفاً دوباره مطالعه کن.", mainKeyboard());
}


// Payment routing is controlled by admins and stored separately from provider credentials.
type PayMethod = "telegram_stars" | "bank_transfer" | "crypto";
const methodAliases: Record<string, PayMethod> = {
  stars: "telegram_stars", telegram_stars: "telegram_stars", xtr: "telegram_stars",
  card: "bank_transfer", card_to_card: "bank_transfer", bank: "bank_transfer", bank_transfer: "bank_transfer",
  ton: "crypto", crypto: "crypto", crypto_wallet: "crypto",
};
function parsePayMethods(raw: string): PayMethod[] {
  return [...new Set(raw.split(/[,+]/).map((part) => methodAliases[part.trim().toLowerCase()]).filter((method): method is PayMethod => Boolean(method)))];
}
async function loadPaymentConfig() {
  const { data, error } = await getDb().from("store_settings").select("key,value")
    .in("key", ["checkout_payment_methods", "payment_routing"]);
  if (error) throw error;
  const values = Object.fromEntries((data ?? []).map((row) => [row.key, row.value as Record<string, unknown>]));
  const providers = values.checkout_payment_methods ?? {};
  const routing = values.payment_routing ?? {};
  return { providers, routing };
}
async function savePaymentRouting(routing: Record<string, unknown>) {
  const { error } = await getDb().from("store_settings").upsert({
    key: "payment_routing", value: routing, updated_at: new Date().toISOString(),
  }, { onConflict: "key" });
  if (error) throw error;
}
function providerEnabled(providers: Record<string, unknown>, method: PayMethod) {
  const key = method === "telegram_stars" ? "telegram_stars" : method === "bank_transfer" ? "card_to_card" : "crypto_wallet";
  const config = providers[key] as Record<string, unknown> | undefined;
  return config?.enabled === true;
}
async function allowedMethodsForProducts(products: Product[]): Promise<PayMethod[]> {
  const { providers, routing } = await loadPaymentConfig();
  const defaults = Array.isArray(routing.default) ? routing.default as string[] : ["telegram_stars"];
  const productRules = (routing.products && typeof routing.products === "object" ? routing.products : {}) as Record<string, string[]>;
  const categoryRules = (routing.categories && typeof routing.categories === "object" ? routing.categories : {}) as Record<string, string[]>;
  const sets = products.map((product) => {
    const meta = product.metadata ?? {};
    // These Telegram-native digital product types must use Stars inside Telegram.
    if (meta.telegram_stars_only === true || !["physical", "offline_service"].includes(product.product_type)) {
      return ["telegram_stars"] as string[];
    }
    const configured = Array.isArray(meta.payment_methods) ? meta.payment_methods as string[]
      : productRules[product.id] ?? (product.category_id ? categoryRules[product.category_id] : undefined) ?? defaults;
    return configured;
  });
  if (!sets.length) return [];
  return (["telegram_stars", "bank_transfer", "crypto"] as PayMethod[])
    .filter((method) => sets.every((set) => set.some((value) => methodAliases[String(value).toLowerCase()] === method)) && providerEnabled(providers, method));
}
async function adminSetPaymentRule(chatId: number, userId: number, text: string, scope: "default" | "category" | "product") {
  if (!isAdmin(userId)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
  const parts = text.trim().split(/\s+/);
  const target = parts[1];
  const methods = parsePayMethods(scope === "default" ? (parts[1] ?? "") : (parts[2] ?? ""));
  if ((scope !== "default" && !target) || !methods.length) {
    await reply(chatId, "روش‌ها: card,ton,stars\n/setpaydefault card,ton,stars\n/setpaycategory category-slug card,ton\n/setpayproduct product-slug stars", mainKeyboard());
    return;
  }
  const { routing } = await loadPaymentConfig();
  const next = { ...routing } as Record<string, unknown>;
  if (scope === "default") next.default = methods;
  if (scope === "category") {
    const { data: category, error } = await getDb().from("categories").select("id,slug").eq("slug", target).maybeSingle();
    if (error || !category) { await reply(chatId, "دسته‌بندی پیدا نشد: " + target, mainKeyboard()); return; }
    const map = { ...((next.categories ?? {}) as Record<string, string[]>) };
    map[category.id] = methods;
    next.categories = map;
  }
  if (scope === "product") {
    const { data: product, error } = await getDb().from("products").select("id,slug").eq("slug", target).maybeSingle();
    if (error || !product) { await reply(chatId, "محصول پیدا نشد: " + target, mainKeyboard()); return; }
    const map = { ...((next.products ?? {}) as Record<string, string[]>) };
    map[product.id] = methods;
    next.products = map;
  }
  await savePaymentRouting(next);
  await reply(chatId, "✅ تنظیم روش پرداخت ذخیره شد.\nمحدوده: " + (scope === "default" ? "پیش‌فرض فروشگاه" : target) +
    "\nروش‌ها: " + methods.join(", ") + "\n\nمحصولات و خدمات دیجیتال داخل تلگرام فقط با Stars قابل پرداخت‌اند؛ روش دستی برای کالای فیزیکی یا خدمت حضوری/آفلاین است.", mainKeyboard());
}
async function showPaymentRoutingHelp(chatId: number, userId: number) {
  if (!isAdmin(userId)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
  const { routing } = await loadPaymentConfig();
  const defaults = Array.isArray(routing.default) ? (routing.default as string[]).join(", ") : "telegram_stars (پیش‌فرض)";
  await reply(chatId, "⚙️ مدیریت روش‌های پرداخت\n\nپیش‌فرض فعلی: " + defaults +
    "\n\n/setpaydefault card,ton,stars\n/setpaycategory category-slug card,ton\n/setpayproduct product-slug stars\n\nنام روش‌ها: card یا bank_transfer، ton یا crypto، stars یا telegram_stars.\nقانون محصول بر دسته‌بندی و قانون دسته‌بندی بر پیش‌فرض اولویت دارد.\nبرای غیرفعال‌کردن روش در یک محدوده، همان دستور را با روش‌های باقی‌مانده اجرا کن.", mainKeyboard());
}
async function notifyManualPaymentAdmins(order: { id: string; order_number: number }, user: TelegramUser, method: PayMethod, extra = "") {
  const admins = env("TELEGRAM_ADMIN_IDS").split(",").map((id) => Number(id.trim())).filter((id) => Number.isSafeInteger(id) && id > 0);
  const caption = "🧾 پرداخت دستی سفارش #" + order.order_number + "\nکاربر: " + user.id +
    (user.username ? " @" + user.username : "") + "\nروش: " + method + (extra ? "\n" + extra : "") +
    "\n\nپس از بررسی واقعی تراکنش، یکی از گزینه‌ها را بزنید.";
  for (const adminId of admins) {
    try { await reply(adminId, caption, { inline_keyboard: [[
      { text: "✅ تأیید پرداخت", callback_data: "payapprove:" + order.id },
      { text: "❌ رد پرداخت", callback_data: "payreject:" + order.id },
    ]] }); } catch { /* order remains submitted for later review */ }
  }
}
async function reviewManualPayment(chatId: number, userId: number, orderId: string, approve: boolean) {
  if (!isAdmin(userId)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
  const { data: order, error } = await getDb().from("orders")
    .select("id,order_number,customer_telegram_id,payment_method,payment_status")
    .eq("id", orderId).maybeSingle();
  if (error || !order || !["bank_transfer", "crypto"].includes(order.payment_method) || order.payment_status !== "submitted") {
    await reply(chatId, "این سفارش در انتظار بررسی پرداخت دستی نیست یا قبلاً بررسی شده است.", mainKeyboard());
    return;
  }
  const nextStatus = approve ? "verified" : "rejected";
  const { error: updateError } = await getDb().from("orders").update({
    payment_status: nextStatus, ...(approve ? { verified_by_telegram_id: userId, verified_at: new Date().toISOString() } : {}),
    updated_at: new Date().toISOString(),
  }).eq("id", order.id).eq("payment_status", "submitted");
  if (updateError) { await reply(chatId, "ثبت نتیجه بررسی ناموفق بود.", mainKeyboard()); return; }
  await reply(order.customer_telegram_id, approve
    ? "✅ پرداخت سفارش #" + order.order_number + " توسط مدیر تأیید شد. سفارش برای بررسی و انجام به صف اجرا رفت."
    : "❌ پرداخت سفارش #" + order.order_number + " تأیید نشد. برای پیگیری با پشتیبانی پیام بده.", mainKeyboard());
  await reply(chatId, (approve ? "✅ پرداخت تأیید شد؛ سفارش همچنان در صف انجام مدیر است." : "❌ پرداخت رد شد.") + " سفارش #" + order.order_number, mainKeyboard());
}

async function beginCheckout(chatId: number, user: TelegramUser) {
  const session = await getSession(user.id, chatId);
  if (!session.items.length) { await reply(chatId, "سبد خرید خالی است.", mainKeyboard()); return; }
  if (!session.terms_accepted_at) {
    await reply(chatId, termsText(), { inline_keyboard: [[{ text: "✅ قوانین را می‌پذیرم", callback_data: "terms_accept" }]] });
    return;
  }
  const products = await loadProducts();
  const productMap = new Map(products.map((product) => [product.id, product]));
  const validItems = session.items.filter((item) => productMap.has(item.product_id));
  if (!validItems.length) { await reply(chatId, "محصولات سبد دیگر فعال نیستند. لطفاً سبد را دوباره بررسی کن.", mainKeyboard()); return; }
  const allowed = await allowedMethodsForProducts(validItems.map((item) => productMap.get(item.product_id)!));
  if (!allowed.length) {
    await reply(chatId, "برای این ترکیب از محصولات روش پرداخت مشترکی فعال نیست. لطفاً محصولات را جداگانه سفارش بده یا تنظیمات پرداخت را از مدیر پیگیری کن.", mainKeyboard());
    return;
  }
  const labels: Record<PayMethod,string> = { telegram_stars: "⭐ Telegram Stars", bank_transfer: "💳 کارت‌به‌کارت", crypto: "💎 کیف پول TON" };
  await reply(chatId, "روش پرداخت سفارش را انتخاب کن:", { inline_keyboard: allowed.map((method) => [{ text: labels[method], callback_data: "paymethod:" + method }]) });
}
async function completeCheckout(chatId: number, user: TelegramUser, method: PayMethod) {
  const session = await getSession(user.id, chatId);
  if (!session.items.length) {
    await reply(chatId, "سبد خرید خالی است.", mainKeyboard());
    return;
  }
  if (!session.terms_accepted_at) {
    await reply(chatId, termsText(), {
      inline_keyboard: [[{ text: "✅ قوانین را می‌پذیرم", callback_data: "terms_accept" }]],
    });
    return;
  }
  const products = await loadProducts();
  const productMap = new Map(products.map((product) => [product.id, product]));
  const validItems = session.items.filter((item) => productMap.has(item.product_id));
  if (!validItems.length) {
    await reply(chatId, "محصولات سبد دیگر فعال نیستند. لطفاً سبد را دوباره بررسی کن.", mainKeyboard());
    return;
  }
  const allowedNow = await allowedMethodsForProducts(validItems.map((item) => productMap.get(item.product_id)!));
  if (!allowedNow.includes(method)) { await reply(chatId, "این روش برای همه محصولات سبد مجاز نیست. سبد را دوباره بررسی کن.", mainKeyboard()); return; }

  let starsTotal = 0;
  let starsReady = true;
  for (const item of validItems) {
    const product = productMap.get(item.product_id)!;
    const meta = product.metadata ?? {};
    if (isQuote(product)) starsReady = false;
    let unitStars = Number(meta.telegram_stars_price ?? 0);
    if (meta.unit === "GB" && Number(meta.telegram_stars_per_gb) > 0) {
      unitStars = Number(meta.telegram_stars_per_gb) * Number(item.configuration?.volume_gb ?? 0);
    }
    if (!Number.isInteger(unitStars) || unitStars <= 0) starsReady = false;
    starsTotal += unitStars * item.quantity;
  }

  if (starsTotal > 2000000000) starsReady = false;

  const idempotencyKey = crypto.randomUUID();
  const rpcItems = validItems.map((item) => ({
    product_id: item.product_id, quantity: item.quantity, configuration: item.configuration ?? {},
  }));
  const { data, error } = await getDb().rpc("create_checkout_order", {
    p_customer_telegram_id: user.id,
    p_telegram_chat_id: chatId,
    p_customer_username: user.username ?? null,
    p_customer_name: [user.first_name, user.last_name].filter(Boolean).join(" ") || null,
    p_customer_locale: session.locale,
    p_payment_method: method,
    p_idempotency_key: idempotencyKey,
    p_items: rpcItems,
    p_customer_note: null,
  });
  if (error) throw error;
  const result = data as { order_id: string; order_number: number; quote_required?: boolean };
  const { error: sourceError } = await getDb().from("orders")
    .update({ checkout_source: "telegram_bot" }).eq("id", result.order_id).eq("customer_telegram_id", user.id);
  if (sourceError) throw sourceError;
  session.items = [];
  session.pending_action = {};
  await saveSession(session);

  if (method === "telegram_stars" && starsReady && !result.quote_required) {
    const payload = "itachi:" + result.order_id + ":" + user.id;
    const { error: updateError } = await getDb().from("orders")
      .update({ payment_reference: "xtr:" + starsTotal })
      .eq("id", result.order_id).eq("customer_telegram_id", user.id);
    if (updateError) throw updateError;
    const first = productMap.get(validItems[0].product_id)!;
    try {
      await telegram("sendInvoice", {
        chat_id: chatId,
        title: ("ITACHI · " + productTitle(first)).slice(0, 32),
        description: ("سفارش ITACHI DIGITAL #" + result.order_number + " · پرداخت با Telegram Stars").slice(0, 255),
        payload, provider_token: "", currency: "XTR",
        prices: [{ label: "سفارش #" + result.order_number, amount: starsTotal }],
        start_parameter: "itachi-" + result.order_number,
      });
      return;
    } catch (sendError) {
      await reply(chatId, "سفارش #" + result.order_number + " ثبت شد، اما ارسال فاکتور Stars انجام نشد. از بخش پشتیبانی پیگیری کن.\n" + String(sendError).slice(0, 250), mainKeyboard());
      return;
    }
  }

  if (method === "bank_transfer" || method === "crypto") {
    const { providers } = await loadPaymentConfig();
    const providerKey = method === "bank_transfer" ? "card_to_card" : "crypto_wallet";
    const paymentInfo = (providers[providerKey] ?? {}) as Record<string, unknown>;
    session.pending_action = { type: "manual_payment", order_id: result.order_id, method };
    await saveSession(session);
    const orderRow = await getDb().from("orders").select("amount_irr").eq("id", result.order_id).single();
    const amount = toman(Number(orderRow.data?.amount_irr ?? 0));
    const instructions = method === "bank_transfer"
      ? "💳 پرداخت کارت‌به‌کارت سفارش #" + result.order_number + "\nمبلغ: " + amount + " تومان\nشماره کارت: " + String(paymentInfo.card_number ?? "برای دریافت اطلاعات کارت با پشتیبانی تماس بگیرید") + "\nبه نام: " + String(paymentInfo.account_holder ?? "") + "\n\nپس از واریز، تصویر رسید را همین‌جا ارسال کن."
      : "💎 پرداخت با شبکه TON برای سفارش #" + result.order_number + "\nمبلغ سفارش: " + amount + " تومان\nآدرس کیف پول: " + String(paymentInfo.address ?? "برای دریافت آدرس با پشتیبانی تماس بگیرید") + "\nشبکه: TON فقط\n\nپس از انتقال، هش تراکنش (Transaction Hash) را همین‌جا بفرست.";
    await reply(chatId, instructions, mainKeyboard());
    return;
  }

  await reply(chatId,
    "✅ درخواست سفارش #" + result.order_number + " ثبت شد.\n\n" +
    (result.quote_required
      ? "این سفارش نیازمند استعلام قیمت است. پس از بررسی مدیر، مبلغ نهایی و فاکتور Stars اعلام می‌شود."
      : "برای این محصول هنوز مبلغ پرداخت با Telegram Stars (XTR) در تنظیمات ثبت نشده است. سفارش ثبت شد تا مدیر قیمت Stars را تعیین و فاکتور را ارسال کند.") +
    "\n\nوضعیت سفارش را از «سفارش‌های من» پیگیری کن.",
    mainKeyboard()
  );
  if (!starsReady || result.quote_required) {
    const slugs = validItems.map((item) => productMap.get(item.product_id)?.slug ?? item.product_id).join(", ");
    await notifyAdmins("سفارش #" + result.order_number + " برای صدور فاکتور Stars نیاز به تنظیم قیمت دارد. محصولات: " + slugs +
      "\nبرای تنظیم قیمت از /setstars یا /setstarsgb و سپس /invoice " + result.order_number + " استفاده کنید.");
  }
}

async function submitSupport(chatId: number, user: TelegramUser, message: string, requestType: "support" | "payment" | "refund") {
  const clean = message.trim().slice(0, 4000);
  if (clean.length < 3) {
    await reply(chatId, "پیامت خیلی کوتاهه؛ لطفاً جزئیات بیشتری بنویس.", mainKeyboard());
    return;
  }
  const { data, error } = await getDb().from("telegram_support_requests").insert({
    telegram_user_id: user.id, username: user.username ?? null,
    customer_name: [user.first_name, user.last_name].filter(Boolean).join(" ") || null,
    request_type: requestType, message: clean,
  }).select("id").single();
  if (error) throw error;
  const admins = env("TELEGRAM_ADMIN_IDS").split(",").map((id) => Number(id.trim())).filter((id) => Number.isSafeInteger(id) && id > 0);
  for (const adminId of admins) {
    try {
      await reply(adminId, "🆘 درخواست پشتیبانی جدید\nشناسه: " + data.id +
        "\nکاربر: " + user.id + (user.username ? " @" + user.username : "") +
        "\nنوع: " + requestType + "\n\n" + clean);
    } catch { /* Admin may not have opened the bot; request remains stored. */ }
  }
  await reply(chatId, "✅ درخواستت ثبت شد. شناسه پیگیری:\n" + data.id + "\n\nپشتیبانی پس از بررسی پاسخ می‌دهد.", mainKeyboard());
}

async function handlePendingText(chatId: number, user: TelegramUser, text: string, session: CartSession) {
  const pending = session.pending_action ?? {};
  if (pending.type === "manual_payment") {
    const orderId = String(pending.order_id ?? "");
    const method = String(pending.method ?? "");
    if (method === "crypto") {
      const hash = text.trim();
      if (!/^[A-Za-z0-9_+\\/=\\-]{32,128}$/.test(hash)) {
        await reply(chatId, "هش تراکنش TON معتبر به نظر نمی‌رسد. هش کامل تراکنش را بفرست؛ برای لغو /cancel را ارسال کن.", mainKeyboard());
        return true;
      }
      const { data: order, error } = await getDb().from("orders").select("id,order_number,payment_status,payment_method,customer_telegram_id").eq("id", orderId).maybeSingle();
      if (error || !order || order.customer_telegram_id !== user.id || order.payment_method !== "crypto" || order.payment_status !== "pending") {
        session.pending_action = {}; await saveSession(session);
        await reply(chatId, "سفارش پرداخت TON پیدا نشد یا دیگر در انتظار پرداخت نیست. با پشتیبانی تماس بگیر.", mainKeyboard());
        return true;
      }
      const { error: updateError } = await getDb().from("orders").update({
        payment_status: "submitted", crypto_network: "TON", crypto_tx_hash: hash,
        payment_reference: "ton:" + hash, updated_at: new Date().toISOString(),
      }).eq("id", order.id).eq("payment_status", "pending");
      if (updateError) throw updateError;
      session.pending_action = {}; await saveSession(session);
      await notifyManualPaymentAdmins(order, user, "crypto", "هش تراکنش: " + hash);
      await reply(chatId, "✅ هش تراکنش سفارش #" + order.order_number + " ثبت شد و برای بررسی مدیر ارسال شد. تا تأیید مدیر، سفارش در حالت انتظار می‌ماند.", mainKeyboard());
      return true;
    }
    await reply(chatId, "برای این سفارش کارت‌به‌کارت، لطفاً تصویر واضح رسید بانکی را به‌صورت عکس ارسال کن.", mainKeyboard());
    return true;
  }
  if (pending.type === "search") {
    session.pending_action = {};
    await saveSession(session);
    const products = await loadProducts();
    const q = text.toLocaleLowerCase(session.locale);
    const results = products.filter((product) =>
      (productTitle(product, session.locale) + " " + productDescription(product, session.locale) + " " + product.slug).toLocaleLowerCase(session.locale).includes(q)
    );
    await showProductList(chatId, results, "🔎 نتایج جستجو برای: " + text, 0, "all", session.locale);
    return true;
  }
  if (pending.type === "volume") {
    const volume = Number(text.replace(/[^\d]/g, ""));
    if (!Number.isInteger(volume) || volume < 1 || volume > 100) {
      await reply(chatId, "عدد معتبر نیست. حجم را به صورت عدد صحیح بین ۱ تا ۱۰۰ بفرست.", mainKeyboard());
      return true;
    }
    const products = await loadProducts();
    const product = products.find((entry) => entry.id === pending.product_id);
    if (!product) {
      session.pending_action = {};
      await saveSession(session);
      await reply(chatId, "این محصول دیگر فعال نیست.", mainKeyboard());
      return true;
    }
    const config: Record<string, unknown> = { volume_gb: volume };
    if (product.metadata?.requires_config_name === true) {
      session.pending_action = { type: "config_name", product_id: product.id, configuration: config };
      await saveSession(session);
      await reply(chatId, "حجم " + volume + "GB انتخاب شد. حالا نام دلخواه کانفیگ را بفرست (۲ تا ۵۰ کاراکتر).", mainKeyboard());
    } else {
      await addItem(session, product, config);
      await reply(chatId, "✅ " + productTitle(product) + " با حجم " + volume + "GB به سبد اضافه شد.", mainKeyboard());
    }
    return true;
  }
  if (pending.type === "gift_image") {
    await reply(chatId, "لطفاً عکس را به صورت تصویر (Photo) ارسال کن، نه متن یا فایل متنی.", mainKeyboard());
    return true;
  }
  if (pending.type === "config_name") {
    const name = text.trim();
    if (name.length < 2 || name.length > 50) {
      await reply(chatId, "نام کانفیگ باید بین ۲ تا ۵۰ کاراکتر باشد. دوباره بفرست.", mainKeyboard());
      return true;
    }
    const products = await loadProducts();
    const product = products.find((entry) => entry.id === pending.product_id);
    if (!product) {
      session.pending_action = {};
      await saveSession(session);
      await reply(chatId, "این محصول دیگر فعال نیست.", mainKeyboard());
      return true;
    }
    const config = (pending.configuration && typeof pending.configuration === "object" ? pending.configuration : {}) as Record<string, unknown>;
    config.config_name = name;
    await addItem(session, product, config);
    await reply(chatId, "✅ «" + productTitle(product) + "» به سبد خرید اضافه شد.", mainKeyboard());
    return true;
  }
  if (pending.type === "support" || pending.type === "payment" || pending.type === "refund") {
    session.pending_action = {};
    await saveSession(session);
    await submitSupport(chatId, user, text, pending.type as "support" | "payment" | "refund");
    return true;
  }
  return false;
}

async function answerCallback(id: string, text?: string) {
  await telegram("answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) });
}

async function handleCallback(query: TelegramCallback) {
  const chatId = query.message?.chat.id;
  if (!chatId || !query.data) {
    await answerCallback(query.id);
    return;
  }
  const userId = query.from.id;
  const data = query.data;
  if (data === "noop") { await answerCallback(query.id); return; }
  if (data.startsWith("payapprove:") || data.startsWith("payreject:")) {
    await answerCallback(query.id);
    const approve = data.startsWith("payapprove:");
    await reviewManualPayment(chatId, userId, data.slice(data.indexOf(":") + 1), approve);
    return;
  }
  if (data.startsWith("paymethod:")) {
    await answerCallback(query.id);
    const method = data.slice("paymethod:".length) as PayMethod;
    if (!["telegram_stars", "bank_transfer", "crypto"].includes(method)) {
      await reply(chatId, "روش پرداخت معتبر نیست.", mainKeyboard()); return;
    }
    await completeCheckout(chatId, query.from, method);
    return;
  }
  if (data === "terms_accept") {
    const session = await getSession(userId, chatId);
    session.terms_accepted_at = new Date().toISOString();
    await saveSession(session);
    await answerCallback(query.id, "قوانین تأیید شد");
    await reply(chatId, "✅ قوانین خرید ثبت شد. حالا می‌توانی ادامه بدهی.", mainKeyboard());
    return;
  }
  if (data === "cart") { await answerCallback(query.id); await showCart(chatId, userId); return; }
  if (data === "checkout") { await answerCallback(query.id); await beginCheckout(chatId, query.from); return; }
  if (data === "clear") {
    const session = await getSession(userId, chatId);
    session.items = [];
    await saveSession(session);
    await answerCallback(query.id, "سبد خالی شد");
    await reply(chatId, "سبد خرید خالی شد.", mainKeyboard());
    return;
  }
  if (data.startsWith("page:")) {
    const parts = data.split(":");
    const categoryId = parts[1];
    const page = Math.max(0, Number(parts[2]) || 0);
    const locale = (await getSession(userId, chatId)).locale;
    const products = await loadProducts();
    const filtered = categoryId === "all" ? products : products.filter((product) => product.category_id === categoryId);
    await answerCallback(query.id);
    await showProductList(chatId, filtered, "🛍 محصولات فروشگاه", page, categoryId, locale);
    return;
  }
  if (data.startsWith("prod:")) {
    const products = await loadProducts();
    const product = products.find((entry) => entry.id === data.slice(5));
    const locale = (await getSession(userId, chatId)).locale;
    await answerCallback(query.id);
    if (product) await showProduct(chatId, product, locale);
    else await reply(chatId, "این محصول دیگر فعال نیست.", mainKeyboard());
    return;
  }
  if (data.startsWith("add:")) {
    const products = await loadProducts();
    const product = products.find((entry) => entry.id === data.slice(4));
    await answerCallback(query.id);
    if (!product) { await reply(chatId, "این محصول دیگر فعال نیست.", mainKeyboard()); return; }
    await beginAdd(chatId, await getSession(userId, chatId), product);
    return;
  }
  if (data.startsWith("remove:")) {
    const id = data.slice(7);
    const session = await getSession(userId, chatId);
    session.items = session.items.filter((item) => item.product_id !== id);
    await saveSession(session);
    await answerCallback(query.id, "محصول حذف شد");
    await showCart(chatId, userId);
    return;
  }
  if (data.startsWith("qty:")) {
    const parts = data.split(":");
    const session = await getSession(userId, chatId);
    const current = session.items.find((entry) => entry.product_id === parts[2]);
    if (current) {
      current.quantity = Math.max(1, Math.min(100, current.quantity + (parts[1] === "+" ? 1 : -1)));
      await saveSession(session);
    }
    await answerCallback(query.id);
    await showCart(chatId, userId);
    return;
  }
  await answerCallback(query.id);
}

async function handlePreCheckout(query: TelegramPreCheckout) {
  const parts = query.invoice_payload.split(":");
  const orderId = parts[1];
  const payloadUserId = Number(parts[2]);
  let ok = false;
  if (parts[0] === "itachi" && orderId && payloadUserId === query.from.id && query.currency === "XTR") {
    const { data, error } = await getDb().from("orders")
      .select("id,customer_telegram_id,payment_method,payment_status,payment_reference")
      .eq("id", orderId).maybeSingle();
    if (!error && data && data.customer_telegram_id === query.from.id &&
        data.payment_method === "telegram_stars" && data.payment_status === "pending" &&
        data.payment_reference === "xtr:" + query.total_amount) ok = true;
  }
  await telegram("answerPreCheckoutQuery", {
    pre_checkout_query_id: query.id, ok,
    ...(!ok ? { error_message: "فاکتور معتبر نیست. لطفاً دوباره سفارش بدهید." } : {}),
  });
}

async function handleSuccessfulPayment(message: TelegramMessage) {
  const payment = message.successful_payment;
  const user = message.from;
  if (!payment || !user || payment.currency !== "XTR") return;
  const parts = payment.invoice_payload.split(":");
  if (parts[0] !== "itachi" || Number(parts[2]) !== user.id || !parts[1]) return;
  const orderId = parts[1];
  const { data: order, error } = await getDb().from("orders")
    .select("id,order_number,customer_telegram_id,payment_method,payment_status,payment_reference")
    .eq("id", orderId).maybeSingle();
  if (error || !order || order.customer_telegram_id !== user.id || order.payment_method !== "telegram_stars") {
    await reply(message.chat.id, "پرداخت دریافت شد اما تطبیق سفارش خودکار انجام نشد. لطفاً با /paysupport پیگیری کنید.");
    return;
  }
  if (order.payment_status === "verified" && order.payment_reference === payment.telegram_payment_charge_id) {
    await reply(message.chat.id, "⭐ پرداخت سفارش #" + order.order_number + " قبلاً تأیید شده است.", mainKeyboard());
    return;
  }
  if (order.payment_status !== "pending" || order.payment_reference !== "xtr:" + payment.total_amount) {
    await reply(message.chat.id, "پرداخت دریافت شد اما تطبیق سفارش خودکار انجام نشد. لطفاً با /paysupport پیگیری کنید.");
    return;
  }
  const { error: updateError } = await getDb().from("orders").update({
    payment_status: "verified", payment_reference: payment.telegram_payment_charge_id,
    verified_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }).eq("id", orderId).eq("payment_status", "pending");
  if (updateError) {
    await reply(message.chat.id, "پرداخت دریافت شد اما ثبت نهایی سفارش با مشکل روبه‌رو شد. با /paysupport پیگیری کنید.");
    return;
  }
  await getDb().from("payment_events").insert({
    order_id: orderId, provider: "telegram_stars",
    provider_event_id: payment.telegram_payment_charge_id, status: "verified",
    payload: { currency: payment.currency, total_amount: payment.total_amount, telegram_payment_charge_id: payment.telegram_payment_charge_id },
  });
  await reply(message.chat.id,
    "⭐ پرداخت سفارش #" + order.order_number + " با موفقیت تأیید شد.\nسفارش برای بررسی و انجام به مدیر ارجاع شد. وضعیت را از «سفارش‌های من» پیگیری کن.",
    mainKeyboard()
  );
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
      const result = await telegram("getChatMember", { chat_id: channel.username, user_id: userId }) as { result?: { status?: string } };
      const status = result.result?.status;
      if (!status || !["member", "administrator", "creator"].includes(status)) missing.push(channel);
    } catch { missing.push(channel); }
  }
  return missing;
}

function isAdmin(userId: number) {
  return env("TELEGRAM_ADMIN_IDS").split(",").map((id) => id.trim()).filter(Boolean).includes(String(userId));
}
function isOwner(userId: number) {
  return env("TELEGRAM_OWNER_ID").split(",").map((id) => id.trim()).filter(Boolean).includes(String(userId)) && isAdmin(userId);
}
function adminKeyboard() {
  const url = env("TELEGRAM_WEBAPP_URL");
  return url ? { inline_keyboard: [[{ text: "پنل مدیریت", web_app: { url: url + (url.includes("?") ? "&" : "?") + "admin=1" } }]] } : undefined;
}

async function notifyAdmins(message: string) {
  const admins = env("TELEGRAM_ADMIN_IDS").split(",").map((id) => Number(id.trim())).filter((id) => Number.isSafeInteger(id) && id > 0);
  for (const adminId of admins) {
    try { await reply(adminId, message); } catch { /* Admin may not have opened the bot. */ }
  }
}

async function adminSetStars(chatId: number, userId: number, text: string, perGb = false) {
  if (!isAdmin(userId)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
  const parts = text.trim().split(/\s+/);
  const slug = parts[1];
  const stars = Number(parts[2]);
  const tomanPrice = Number(parts[3] ?? 0);
  if (!slug || !Number.isInteger(stars) || stars < 1 || stars > 1000000) {
    await reply(chatId, perGb
      ? "فرمت: /setstarsgb product-slug stars_per_gb"
      : "فرمت: /setstars product-slug stars [price_toman]", mainKeyboard());
    return;
  }
  const { data: product, error } = await getDb().from("products")
    .select("id,slug,price_irr,metadata").eq("slug", slug).maybeSingle();
  if (error || !product) { await reply(chatId, "محصول پیدا نشد: " + slug, mainKeyboard()); return; }
  const metadata = (product.metadata ?? {}) as Record<string, unknown>;
  const wasQuote = metadata.price_on_request === true || Number(product.price_irr) <= 0;
  if (perGb) {
    if (metadata.unit !== "GB") { await reply(chatId, "این محصول قیمت‌گذاری بر اساس GB ندارد.", mainKeyboard()); return; }
    metadata.telegram_stars_per_gb = stars;
  } else {
    metadata.telegram_stars_price = stars;
    if (metadata.price_on_request === true || Number(product.price_irr) <= 0) {
      if (!Number.isInteger(tomanPrice) || tomanPrice < 1) {
        await reply(chatId, "برای محصول استعلامی، قیمت تومان هم لازم است. فرمت: /setstars " + slug + " " + stars + " price_toman", mainKeyboard());
        return;
      }
      metadata.price_on_request = false;
    }
  }
  const update: Record<string, unknown> = { metadata, updated_at: new Date().toISOString() };
  if (!perGb && wasQuote && Number.isInteger(tomanPrice) && tomanPrice > 0) update.price_irr = tomanPrice * 10;
  const { error: updateError } = await getDb().from("products").update(update).eq("id", product.id);
  if (updateError) { await reply(chatId, "ثبت قیمت Stars انجام نشد.", mainKeyboard()); return; }
  await getDb().from("admin_audit_logs").insert({
    telegram_user_id: userId, action: perGb ? "telegram_stars_per_gb_updated" : "telegram_stars_price_updated",
    entity_type: "product", entity_id: product.id,
    details: { stars, price_toman: tomanPrice || null },
  });
  await reply(chatId, "✅ قیمت Stars برای " + slug + " ثبت شد: " + stars + (perGb ? " استارز به‌ازای هر GB" : " استارز برای هر واحد") + ".", mainKeyboard());
}

async function adminSendInvoice(chatId: number, userId: number, orderNumber: number) {
  if (!isAdmin(userId)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
  if (!Number.isInteger(orderNumber) || orderNumber <= 0) {
    await reply(chatId, "فرمت: /invoice order_number", mainKeyboard());
    return;
  }
  const { data: order, error } = await getDb().from("orders")
    .select("id,order_number,customer_telegram_id,telegram_chat_id,payment_method,payment_status")
    .eq("order_number", orderNumber).maybeSingle();
  if (error || !order || order.payment_method !== "telegram_stars" || order.payment_status !== "pending") {
    await reply(chatId, "سفارش در انتظار پرداخت با این شماره پیدا نشد.", mainKeyboard());
    return;
  }
  const { data: items, error: itemError } = await getDb().from("order_items")
    .select("id,product_id,quantity,configuration,products(slug,title,metadata,price_irr)")
    .eq("order_id", order.id);
  if (itemError || !items?.length) { await reply(chatId, "اقلام سفارش پیدا نشدند.", mainKeyboard()); return; }
  let total = 0;
  let totalIrr = 0;
  let title = "سفارش ITACHI";
  for (const item of items) {
    const product = item.products as unknown as { slug: string; title: Record<string, string>; metadata: Record<string, unknown>; price_irr: number } | null;
    if (!product) { await reply(chatId, "اطلاعات محصول سفارش کامل نیست.", mainKeyboard()); return; }
    const meta = product.metadata ?? {};
    if (meta.price_on_request === true) { await reply(chatId, "ابتدا قیمت تومانی محصول " + product.slug + " را از حالت استعلام خارج و سپس مبلغ Stars را ثبت کن.", mainKeyboard()); return; }
    let unitStars = Number(meta.telegram_stars_price ?? 0);
    if (meta.unit === "GB" && Number(meta.telegram_stars_per_gb) > 0) {
      const config = item.configuration as Record<string, unknown>;
      unitStars = Number(meta.telegram_stars_per_gb) * Number(config?.volume_gb ?? 0);
    }
    if (!Number.isInteger(unitStars) || unitStars <= 0) {
      await reply(chatId, "قیمت Stars محصول " + product.slug + " هنوز ثبت نشده است.", mainKeyboard());
      return;
    }
    total += unitStars * Number(item.quantity);
    if (total > 2000000000) { await reply(chatId, "مبلغ فاکتور از سقف مجاز بیشتر است؛ سفارش را به چند سفارش کوچک‌تر تقسیم کن.", mainKeyboard()); return; }
    const configForPrice = item.configuration as Record<string, unknown>;
    const unitIrr = meta.unit === "GB" ? Math.round(Number(meta.price_per_gb_toman ?? 0) * Number(configForPrice?.volume_gb ?? 0) * 10) : Number(product.price_irr);
    totalIrr += unitIrr * Number(item.quantity);
    const { error: lineError } = await getDb().from("order_items")
      .update({ unit_price_irr: unitIrr, product_snapshot: { product_id: item.product_id, slug: product.slug, title: product.title, currency: "IRR", unit_price_irr: unitIrr } })
      .eq("id", item.id);
    if (lineError) { await reply(chatId, "به‌روزرسانی مبلغ اقلام سفارش انجام نشد.", mainKeyboard()); return; }
    title = product.title?.fa ?? product.slug;
  }
  const { error: updateError } = await getDb().from("orders")
    .update({ payment_reference: "xtr:" + total, amount_irr: totalIrr, product_snapshot: { title: { fa: title }, currency: "IRR", amount_irr: totalIrr } })
    .eq("id", order.id).eq("payment_status", "pending");
  if (updateError) { await reply(chatId, "ثبت مبلغ فاکتور انجام نشد.", mainKeyboard()); return; }
  const payload = "itachi:" + order.id + ":" + order.customer_telegram_id;
  try {
    await telegram("sendInvoice", {
      chat_id: order.telegram_chat_id ?? order.customer_telegram_id,
      title: ("ITACHI · " + title).slice(0, 32),
      description: ("سفارش ITACHI DIGITAL #" + order.order_number + " · پرداخت با Telegram Stars").slice(0, 255),
      payload, provider_token: "", currency: "XTR",
      prices: [{ label: "سفارش #" + order.order_number, amount: total }],
      start_parameter: "itachi-" + order.order_number,
    });
    await reply(chatId, "✅ فاکتور " + total + " استارزی برای سفارش #" + order.order_number + " ارسال شد.", mainKeyboard());
  } catch (error) {
    await reply(chatId, "ارسال فاکتور انجام نشد: " + String(error).slice(0, 200), mainKeyboard());
  }
}

async function adminRefund(chatId: number, userId: number, orderNumber: number) {
  if (!isAdmin(userId)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
  if (!Number.isInteger(orderNumber) || orderNumber <= 0) {
    await reply(chatId, "فرمت: /refund order_number", mainKeyboard());
    return;
  }
  const { data: order, error } = await getDb().from("orders")
    .select("id,order_number,customer_telegram_id,payment_method,payment_status,payment_reference,fulfillment_status")
    .eq("order_number", orderNumber).maybeSingle();
  if (error || !order || order.payment_method !== "telegram_stars" || order.payment_status !== "verified" || !order.payment_reference) {
    await reply(chatId, "سفارش پرداخت‌شده با Telegram Stars برای بازپرداخت پیدا نشد.", mainKeyboard());
    return;
  }
  try {
    await telegram("refundStarPayment", {
      user_id: order.customer_telegram_id,
      telegram_payment_charge_id: order.payment_reference,
    });
  } catch (error) {
    await reply(chatId, "درخواست بازپرداخت از تلگرام انجام نشد: " + String(error).slice(0, 220), mainKeyboard());
    return;
  }
  const nextFulfilment = order.fulfillment_status === "delivered" ? "delivered" : "cancelled";
  const { error: updateError } = await getDb().from("orders").update({
    payment_status: "refunded", fulfillment_status: nextFulfilment, updated_at: new Date().toISOString(),
  }).eq("id", order.id).eq("payment_status", "verified");
  if (updateError) {
    await reply(chatId, "تلگرام بازپرداخت را پذیرفت، اما به‌روزرسانی وضعیت دیتابیس ناموفق بود. سفارش #" + orderNumber + " را دستی بررسی کنید.", mainKeyboard());
    return;
  }
  await getDb().from("payment_events").insert({
    order_id: order.id, provider: "telegram_stars", provider_event_id: order.payment_reference,
    status: "refunded", payload: { order_number: orderNumber, refunded_by_telegram_id: userId },
  });
  await reply(order.customer_telegram_id, "بازپرداخت سفارش #" + orderNumber + " از طریق Telegram Stars انجام شد.", mainKeyboard());
  await reply(chatId, "✅ بازپرداخت سفارش #" + orderNumber + " انجام شد.", mainKeyboard());
}

async function showStarsPrices(chatId: number, userId: number) {
  if (!isAdmin(userId)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
  const products = await loadProducts();
  const lines = ["مدیریت قیمت Telegram Stars", ""];
  for (const product of products) {
    const meta = product.metadata ?? {};
    const price = meta.telegram_stars_price ?? meta.telegram_stars_per_gb ?? "تنظیم نشده";
    lines.push(product.slug + " — " + String(price));
  }
  lines.push("", "ثبت قیمت: /setstars slug stars [price_toman]");
  lines.push("قیمت هر گیگ: /setstarsgb slug stars_per_gb");
  lines.push("صدور فاکتور سفارش: /invoice order_number");
  await reply(chatId, lines.join("\n"), mainKeyboard());
}

async function showPaymentInfo(chatId: number) {
  await reply(chatId,
    "💎 روش پرداخت سفارش‌های دیجیتال\n\nپرداخت درون تلگرام فقط با Telegram Stars و واحد XTR انجام می‌شود.\n\nدر حال حاضر مبلغ Stars برای محصولات فروشگاه هنوز در تنظیمات ثبت نشده؛ درخواست سفارش ثبت می‌شود و مدیر پس از تعیین مبلغ، فاکتور Stars را صادر می‌کند.\n\nپرداخت خودکار با کارت یا رمزارز در این ربات فعال نیست.",
    mainKeyboard()
  );
}
async function showHelp(chatId: number) {
  await reply(chatId,
    "ℹ️ راهنمای فروشگاه ITACHI DGITAL\n\n🛍 خرید محصولات: مشاهده دسته‌بندی‌ها و جزئیات\n🛒 سبد خرید: افزودن، حذف و تغییر تعداد\n📦 سفارش‌های من: مشاهده وضعیت سفارش‌ها\n🔎 جستجوی محصول: جستجو در عنوان و توضیحات\n💎 پرداخت: انتخاب روش مجاز هنگام تسویه‌حساب\n🆘 پشتیبانی: ثبت درخواست مستقیم برای مدیران\n📜 قوانین خرید: شرایط سفارش و پرداخت\nمدیران: /paymethods ، /setpaydefault ، /setpaycategory ، /setpayproduct ، /approve ، /reject ، /starsprices ، /setstars ، /invoice\n\nبرای شروع /start و برای راهنمایی /help را بفرست.",
    mainKeyboard()
  );
}

async function handlePrivateMessage(message: TelegramMessage) {
  const user = message.from!;
  const chatId = message.chat.id;
  const text = (message.text ?? "").trim();
  const command = text.split(/\s+/)[0].split("@")[0].toLowerCase();

  if (message.successful_payment) { await handleSuccessfulPayment(message); return; }
  if (message.photo?.length) {
    const session = await getSession(user.id, chatId);
    if (session.pending_action?.type === "manual_payment") {
      const pending = session.pending_action;
      const orderId = String(pending.order_id ?? "");
      const { data: order, error } = await getDb().from("orders").select("id,order_number,payment_status,payment_method,customer_telegram_id").eq("id", orderId).maybeSingle();
      if (error || !order || order.customer_telegram_id !== user.id || order.payment_method !== "bank_transfer" || order.payment_status !== "pending") {
        session.pending_action = {}; await saveSession(session);
        await reply(chatId, "سفارش کارت‌به‌کارت پیدا نشد یا دیگر در انتظار رسید نیست.", mainKeyboard());
        return;
      }
      const photo = message.photo[message.photo.length - 1];
      const { error: updateError } = await getDb().from("orders").update({
        payment_status: "submitted", payment_reference: "telegram_photo:" + photo.file_id,
        updated_at: new Date().toISOString(),
      }).eq("id", order.id).eq("payment_status", "pending");
      if (updateError) throw updateError;
      session.pending_action = {}; await saveSession(session);
      const admins = env("TELEGRAM_ADMIN_IDS").split(",").map((id) => Number(id.trim())).filter((id) => Number.isSafeInteger(id) && id > 0);
      for (const adminId of admins) {
        try {
          await telegram("sendPhoto", { chat_id: adminId, photo: photo.file_id,
            caption: "🧾 رسید کارت‌به‌کارت سفارش #" + order.order_number + "\nکاربر: " + user.id + (user.username ? " @" + user.username : ""),
            reply_markup: { inline_keyboard: [[
              { text: "✅ تأیید پرداخت", callback_data: "payapprove:" + order.id },
              { text: "❌ رد پرداخت", callback_data: "payreject:" + order.id },
            ]] } });
        } catch { /* order remains submitted for admin review */ }
      }
      await reply(chatId, "✅ رسید سفارش #" + order.order_number + " دریافت شد و برای بررسی مدیر ارسال شد. پس از تأیید، سفارش وارد صف انجام می‌شود.", mainKeyboard());
      return;
    }
    if (session.pending_action?.type !== "gift_image") {
      await reply(chatId, "برای ارسال عکس، ابتدا محصولی را انتخاب کن که به تصویر نیاز دارد.", mainKeyboard());
      return;
    }
    const products = await loadProducts();
    const product = products.find((entry) => entry.id === session.pending_action.product_id);
    if (!product) {
      session.pending_action = {};
      await saveSession(session);
      await reply(chatId, "این محصول دیگر فعال نیست.", mainKeyboard());
      return;
    }
    const photo = message.photo[message.photo.length - 1];
    await addItem(session, product, { telegram_photo_file_id: photo.file_id });
    const admins = env("TELEGRAM_ADMIN_IDS").split(",").map((id) => Number(id.trim())).filter((id) => Number.isSafeInteger(id) && id > 0);
    for (const adminId of admins) {
      try {
        await telegram("sendPhoto", { chat_id: adminId, photo: photo.file_id, caption: "تصویر سفارش گیفت از کاربر " + user.id + " · محصول " + product.slug });
      } catch { /* Photo file id is also retained in the order item configuration. */ }
    }
    await reply(chatId, "✅ عکس دریافت شد و محصول به سبد خرید اضافه شد.", mainKeyboard());
    return;
  }
  if (command === "/id") { await reply(chatId, "شناسه عددی تلگرام شما: " + user.id, mainKeyboard()); return; }

  if (command === "/start" || command === "/verify") {
    const missing = await checkRequiredMembership(user.id);
    if (missing.length) {
      const buttons = missing.map((channel) => [{ text: "عضویت در " + channel.username, url: channel.url }]);
      await reply(chatId,
        "سلام " + (user.first_name ?? "") + " 🌐\nبرای استفاده از فروشگاه ابتدا عضو کانال‌های زیر شو و سپس /verify را بفرست:\n\nشناسه تلگرام: " + user.id,
        { inline_keyboard: buttons }
      );
      return;
    }
    await reply(chatId,
      command === "/start"
        ? "سلام " + (user.first_name ?? "") + " 🌐\nبه ITACHI DGITAL خوش آمدی.\nاز منوی پایین محصولات را ببین، به سبد اضافه کن و سفارش را داخل تلگرام ثبت کن."
        : "✅ عضویت شما تأیید شد. حالا می‌توانی از منوی پایین خرید کنی.",
      mainKeyboard()
    );
    return;
  }

  if (command === "/paymethods") { await showPaymentRoutingHelp(chatId, user.id); return; }
  if (command === "/setpaydefault") { await adminSetPaymentRule(chatId, user.id, text, "default"); return; }
  if (command === "/setpaycategory") { await adminSetPaymentRule(chatId, user.id, text, "category"); return; }
  if (command === "/setpayproduct") { await adminSetPaymentRule(chatId, user.id, text, "product"); return; }
  if (command === "/approve" || command === "/reject") {
    const orderNumber = Number(text.trim().split(/\s+/)[1]);
    if (!isAdmin(user.id) || !Number.isInteger(orderNumber) || orderNumber < 1) { await reply(chatId, "فرمت: /approve order_number یا /reject order_number", mainKeyboard()); return; }
    const { data: order } = await getDb().from("orders").select("id").eq("order_number", orderNumber).maybeSingle();
    if (!order) { await reply(chatId, "سفارش پیدا نشد.", mainKeyboard()); return; }
    await reviewManualPayment(chatId, user.id, order.id, command === "/approve");
    return;
  }
  if (command === "/cancel") {
    const session = await getSession(user.id, chatId);
    session.pending_action = {}; await saveSession(session);
    await reply(chatId, "عملیات فعلی لغو شد.", mainKeyboard()); return;
  }
  if (command === "/setstars") { await adminSetStars(chatId, user.id, text, false); return; }
  if (command === "/setstarsgb") { await adminSetStars(chatId, user.id, text, true); return; }
  if (command === "/starsprices") { await showStarsPrices(chatId, user.id); return; }
  if (command === "/invoice") { await adminSendInvoice(chatId, user.id, Number(text.trim().split(/\s+/)[1])); return; }
  if (command === "/refund") { await adminRefund(chatId, user.id, Number(text.trim().split(/\s+/)[1])); return; }
  if (command === "/terms") { await showTerms(chatId, user.id); return; }
  if (command === "/help") { await showHelp(chatId); return; }
  if (command === "/support" || command === "/paysupport") {
    const session = await getSession(user.id, chatId);
    session.pending_action = { type: command === "/paysupport" ? "payment" : "support" };
    await saveSession(session);
    await reply(chatId, "پیام پشتیبانی یا شرح مشکل پرداختت را در یک پیام بفرست. شناسه تلگرام شما هم همراه درخواست ثبت می‌شود.", mainKeyboard());
    return;
  }
  if (command === "/owner" || text === "OWNER ITACHI") {
    if (!isOwner(user.id)) { await reply(chatId, "دسترسی Owner تأیید نشد.", mainKeyboard()); return; }
    const keyboard = adminKeyboard();
    if (!keyboard) await reply(chatId, "آدرس پنل مدیریت تنظیم نشده است.", mainKeyboard());
    else await reply(chatId, "سلام مالک ITACHI DIGITAL 👑\nهویت شما تأیید شد.", keyboard);
    return;
  }
  if (command === "/reply") {
    if (!isAdmin(user.id)) { await reply(chatId, "دسترسی ندارید.", mainKeyboard()); return; }
    const parts = text.split(/\s+/);
    const targetId = Number(parts[1]);
    const responseText = parts.slice(2).join(" ").trim();
    if (!Number.isSafeInteger(targetId) || targetId <= 0 || responseText.length < 2) {
      await reply(chatId, "فرمت پاسخ: /reply telegram_user_id متن پاسخ", mainKeyboard());
      return;
    }
    try {
      await reply(targetId, "📩 پیام پشتیبانی ITACHI DGITAL:\n\n" + responseText, mainKeyboard());
      await reply(chatId, "✅ پاسخ برای کاربر ارسال شد.", mainKeyboard());
    } catch {
      await reply(chatId, "ارسال پیام ممکن نشد؛ کاربر باید ابتدا ربات را Start کرده باشد.", mainKeyboard());
    }
    return;
  }
  if (command === "/status") {
    await reply(chatId, isAdmin(user.id) ? "وب‌هوک فعال است. فاکتور Stars فقط برای محصولاتی که مبلغ XTR دارند صادر می‌شود." : "دسترسی ندارید.", mainKeyboard());
    return;
  }
  if (command === "/orders" && isAdmin(user.id)) {
    await reply(chatId, "مدیریت سفارش‌ها از پنل امن انجام می‌شود.", adminKeyboard());
    return;
  }
  if (command === "/card" || command === "/ton") {
    await reply(chatId, "روش پرداخت را هنگام تسویه‌حساب سبد خرید انتخاب کن.", mainKeyboard()); return;
  }

  const session = await getSession(user.id, chatId);
  const menuLabels = ["🛍 خرید محصولات", "🗂 دسته‌بندی‌ها", "🛒 سبد خرید", "📦 سفارش‌های من", "🔎 جستجوی محصول", "💎 پرداخت با استارز", "🎁 گیفت و NFT", "🆘 پشتیبانی", "📜 قوانین خرید", "🌐 زبان", "فارسی", "English", "العربية", "🏠 خانه"];
  if (menuLabels.includes(text)) {
    session.pending_action = {};
    await saveSession(session);
  } else if (await handlePendingText(chatId, user, text, session)) return;

  if (text === "🌐 زبان") {
    await reply(chatId, "زبان نمایش محصولات و دسته‌بندی‌ها را انتخاب کن:", {
      keyboard: [[{ text: "فارسی" }, { text: "English" }, { text: "العربية" }], [{ text: "⬅️ منوی اصلی" }]],
      resize_keyboard: true, is_persistent: true,
    });
    return;
  }
  if (text === "فارسی" || text === "English" || text === "العربية") {
    session.locale = text === "English" ? "en" : text === "العربية" ? "ar" : "fa";
    session.pending_action = {};
    await saveSession(session);
    await reply(chatId, "✅ زبان فروشگاه تغییر کرد.", mainKeyboard());
    return;
  }
  if (text === "🛍 خرید محصولات" || text === "🗂 دسته‌بندی‌ها" || text === "🎁 گیفت و NFT") {
    if (text === "🎁 گیفت و NFT") {
      const categories = await loadCategories();
      const category = categories.find((entry) => entry.slug === "gifts" || entry.slug === "gifts-nft");
      if (category) {
        const products = await loadProducts();
        await showProductList(chatId, products.filter((product) => product.category_id === category.id), "🎁 گیفت و NFT", 0, category.id, session.locale);
      } else await showCategories(chatId, user.id);
    } else await showCategories(chatId, user.id);
    return;
  }
  if (text === "🛒 سبد خرید") { await showCart(chatId, user.id); return; }
  if (text === "📦 سفارش‌های من") { await showOrders(chatId, user); return; }
  if (text === "🔎 جستجوی محصول") {
    session.pending_action = { type: "search" };
    await saveSession(session);
    await reply(chatId, "نام محصول یا بخشی از توضیحات را بفرست تا در فروشگاه جستجو کنم.", mainKeyboard());
    return;
  }
  if (text === "💎 پرداخت با استارز") { await showPaymentInfo(chatId); return; }
  if (text === "🆘 پشتیبانی") {
    session.pending_action = { type: "support" };
    await saveSession(session);
    await reply(chatId, "پیام یا مشکل خود را در یک پیام بنویس و ارسال کن. درخواست برای مدیران ثبت می‌شود.", mainKeyboard());
    return;
  }
  if (text === "📜 قوانین خرید") { await showTerms(chatId, user.id); return; }
  if (text === "⬅️ منوی اصلی" || text === "🏠 خانه") {
    await reply(chatId, "به منوی اصلی فروشگاه برگشتی.", mainKeyboard());
    return;
  }

  const categories = await loadCategories();
  const selectedCategory = categories.find((category) => categoryTitle(category, session.locale) === text);
  if (selectedCategory) {
    const products = await loadProducts();
    await showProductList(chatId, products.filter((product) => product.category_id === selectedCategory.id), "🗂 " + categoryTitle(selectedCategory, session.locale), 0, selectedCategory.id, session.locale);
    return;
  }
  if (text.length >= 2 && !text.startsWith("/")) {
    const products = await loadProducts();
    const q = text.toLocaleLowerCase(session.locale);
    const results = products.filter((product) =>
      (productTitle(product, session.locale) + " " + productDescription(product, session.locale) + " " + product.slug).toLocaleLowerCase(session.locale).includes(q)
    );
    if (results.length) { await showProductList(chatId, results, "🔎 نتایج جستجو", 0, "all", session.locale); return; }
  }
  await reply(chatId, "از گزینه‌های منوی پایین استفاده کن یا /help را بفرست.", mainKeyboard());
}

export default async (req: Request) => {
  if (req.method === "GET") return Response.json({ ok: true, service: "ITACHI DIGITAL Telegram webhook" });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  let body: Record<string, unknown>;
  try { body = await req.json() as Record<string, unknown>; }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }

  if (body.action === "setup") {
    const expected = env("TELEGRAM_SETUP_SECRET");
    if (!expected || body.setup_secret !== expected) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const webhookSecret = env("TELEGRAM_WEBHOOK_SECRET");
    const siteUrl = env("URL") || env("DEPLOY_PRIME_URL");
    if (!webhookSecret || !siteUrl) return Response.json({ error: "Missing webhook configuration" }, { status: 500 });
    const webhookUrl = siteUrl.replace(/\/$/, "") + "/.netlify/functions/telegram-webhook";
    await telegram("setWebhook", {
      url: webhookUrl, secret_token: webhookSecret,
      allowed_updates: ["message", "callback_query", "pre_checkout_query"],
      drop_pending_updates: false,
    });
    return Response.json({ ok: true, webhook_url: webhookUrl });
  }

  const webhookSecret = env("TELEGRAM_WEBHOOK_SECRET");
  if (!webhookSecret || req.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const update = body as unknown as TelegramUpdate;
  if (update.pre_checkout_query) {
    try { await handlePreCheckout(update.pre_checkout_query); }
    catch (error) {
      console.error("Pre-checkout handling failed", error);
      try {
        await telegram("answerPreCheckoutQuery", {
          pre_checkout_query_id: update.pre_checkout_query.id, ok: false,
          error_message: "امکان تأیید فاکتور وجود ندارد؛ لطفاً دوباره تلاش کنید.",
        });
      } catch { /* no-op */ }
    }
    return Response.json({ ok: true });
  }
  if (update.callback_query) {
    try { await handleCallback(update.callback_query); }
    catch (error) {
      console.error("Telegram callback failed", error);
      try { await answerCallback(update.callback_query.id, "خطا در اجرای درخواست؛ دوباره تلاش کن."); } catch { /* no-op */ }
    }
    return Response.json({ ok: true });
  }

  const message = update.message;
  if (!message?.from || !message.chat) return Response.json({ ok: true });
  if (message.chat.type === "group" || message.chat.type === "supergroup") {
    const command = (message.text ?? "").trim().split(/\s+/)[0].split("@")[0].toLowerCase();
    if (command === "/campaign_on" || command === "/campaign_off") {
      let member: { result?: { status?: string } };
      try {
        member = await telegram("getChatMember", { chat_id: message.chat.id, user_id: message.from.id }) as { result?: { status?: string } };
      } catch {
        await reply(message.chat.id, "برای مدیریت کمپین، دسترسی مدیر به ربات بدهید و دوباره تلاش کنید.");
        return Response.json({ ok: true });
      }
      if (!["administrator", "creator"].includes(member.result?.status ?? "")) {
        await reply(message.chat.id, "فقط مدیران گروه می‌توانند تنظیمات کمپین را تغییر دهند.");
        return Response.json({ ok: true });
      }
      if (!db) return Response.json({ ok: true });
      const { data: existing } = await db.from("group_campaigns").select("id").eq("chat_id", message.chat.id).maybeSingle();
      const enabled = command === "/campaign_on";
      const values = {
        chat_id: message.chat.id, chat_title: message.chat.title ?? null,
        approved_by_telegram_id: message.from.id, consent_at: new Date().toISOString(),
        is_enabled: enabled, daily_limit: 1,
        quiet_hours: { start: "22:00", end: "08:00", timezone: "UTC" },
      };
      const result = existing?.id
        ? await db.from("group_campaigns").update({ ...values, is_enabled: enabled }).eq("id", existing.id)
        : await db.from("group_campaigns").insert(values);
      await reply(message.chat.id, result.error ? "ثبت تنظیمات کمپین انجام نشد." : (enabled ? "کمپین برای این گروه فعال شد." : "کمپین برای این گروه غیرفعال شد."));
    }
    return Response.json({ ok: true });
  }
  if (message.chat.type !== "private") return Response.json({ ok: true });

  try { await handlePrivateMessage(message); }
  catch (error) {
    console.error("Telegram webhook handler failed", error);
    await reply(message.chat.id, "در انجام درخواست مشکلی پیش آمد. لطفاً دوباره تلاش کن یا از بخش پشتیبانی پیام بفرست.", mainKeyboard());
  }
  return Response.json({ ok: true });
};