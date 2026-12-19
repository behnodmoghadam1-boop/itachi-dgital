import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Bot, Cloud, Code2, Crown, Gift, Globe2, Instagram, MessageCircle, Search, ShieldCheck, Sparkles, Wallet, Wifi, LoaderCircle, AlertCircle, ShoppingCart, Plus, Minus, Trash2, Send, X } from "lucide-react";
import "./styles.css";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const db = url && key ? createClient(url, key) : null;
const categoryImages: Record<string, string> = {
  internet: "https://images.unsplash.com/photo-1542751371-adc38448a05e?w=900&auto=format&fit=crop&q=85",
  "telegram-services": "https://images.unsplash.com/photo-1614680376573-df3480f0c6ff?w=900&auto=format&fit=crop&q=85",
  "premium-stars": "https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?w=900&auto=format&fit=crop&q=85",
  "gifts-nft": "https://images.unsplash.com/photo-1642104704074-907c0698cbd9?w=900&auto=format&fit=crop&q=85",
  "virtual-numbers": "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=900&auto=format&fit=crop&q=85",
  "instagram-services": "https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=900&auto=format&fit=crop&q=85",
  crypto: "https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=900&auto=format&fit=crop&q=85",
  "custom-services": "https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=900&auto=format&fit=crop&q=85",
};
const categoryIcons: Record<string, typeof Wifi> = {
  internet: Wifi, "telegram-services": MessageCircle, "premium-stars": Crown,
  "gifts-nft": Gift, "virtual-numbers": Globe2, "instagram-services": Instagram,
  crypto: Wallet, "custom-services": Code2,
};
const languages = ["fa", "en", "ar", "tr", "ru", "de", "fr", "es", "zh"];
const words: Record<string, Record<string, string>> = {
  fa: { welcome: "خوش اومدی", need: "چی لازم داری؟", search: "جست‌وجوی محصول و خدمات...", categories: "دسته‌بندی خدمات", all: "همه", products: "محصولات و خدمات", add: "افزودن به سبد", cart: "سبد خرید", empty: "سبد خرید خالی است.", checkout: "ثبت درخواست سفارش", quote: "استعلام قیمت", total: "مجموع", remove: "حذف", close: "بستن", config: "نام کانفیگ", volume: "حجم به گیگابایت", submit: "در حال ثبت...", success: "درخواست سفارش ثبت شد. هنوز پرداختی انجام نشده؛ برای دریافت روش پرداخت منتظر پیام پشتیبانی باشید.", openTelegram: "برای ثبت سفارش، فروشگاه را از ربات تلگرام باز کنید.", error: "ثبت سفارش انجام نشد؛ دوباره تلاش کنید.", manual: "تحویل پس از بررسی و آماده‌سازی مدیر انجام می‌شود." },
  en: { welcome: "Welcome", need: "What do you need?", search: "Search products and services...", categories: "Categories", all: "All", products: "Products & services", add: "Add to cart", cart: "Cart", empty: "Your cart is empty.", checkout: "Submit order request", quote: "Request a quote", total: "Total", remove: "Remove", close: "Close", config: "Configuration name", volume: "Volume in GB", submit: "Submitting...", success: "Your order request was submitted. No payment has been made; wait for support to provide payment instructions.", openTelegram: "Open this store from the Telegram bot to submit an order.", error: "Could not submit the order. Please try again.", manual: "Fulfilment is manual after administrator review." },
  ar: { welcome: "مرحباً", need: "ماذا تحتاج؟", search: "ابحث عن المنتجات والخدمات...", categories: "الفئات", all: "الكل", products: "المنتجات والخدمات", add: "أضف إلى السلة", cart: "السلة", empty: "السلة فارغة.", checkout: "إرسال طلب", quote: "طلب سعر", total: "الإجمالي", remove: "حذف", close: "إغلاق", config: "اسم الإعداد", volume: "الحجم بالجيجابايت", submit: "جارٍ الإرسال...", success: "تم إرسال طلبك. لم يتم الدفع؛ انتظر تعليمات الدفع من الدعم.", openTelegram: "افتح المتجر من روبوت تيليجرام لإرسال الطلب.", error: "تعذر إرسال الطلب. حاول مرة أخرى.", manual: "يتم التنفيذ يدوياً بعد مراجعة المدير." },
  tr: { welcome: "Hoş geldiniz", need: "Ne arıyorsunuz?", search: "Ürün ve hizmet ara...", categories: "Kategoriler", all: "Tümü", products: "Ürünler ve hizmetler", add: "Sepete ekle", cart: "Sepet", empty: "Sepetiniz boş.", checkout: "Sipariş isteği gönder", quote: "Fiyat iste", total: "Toplam", remove: "Sil", close: "Kapat", submit: "Gönderiliyor...", success: "Sipariş isteğiniz alındı. Ödeme yapılmadı; destek ekibinden talimat bekleyin.", openTelegram: "Sipariş vermek için mağazayı Telegram botundan açın.", error: "Sipariş gönderilemedi.", manual: "Yönetici incelemesinden sonra manuel teslimat yapılır." },
  ru: { welcome: "Добро пожаловать", need: "Что вам нужно?", search: "Поиск товаров и услуг...", categories: "Категории", all: "Все", products: "Товары и услуги", add: "В корзину", cart: "Корзина", empty: "Корзина пуста.", checkout: "Отправить заказ", quote: "Запросить цену", total: "Итого", remove: "Удалить", close: "Закрыть", submit: "Отправка...", success: "Заявка отправлена. Оплата не произведена; дождитесь инструкций поддержки.", openTelegram: "Откройте магазин через Telegram-бота.", error: "Не удалось отправить заказ.", manual: "Выполнение вручную после проверки администратором." },
  de: { welcome: "Willkommen", need: "Was benötigen Sie?", search: "Produkte und Dienste suchen...", categories: "Kategorien", all: "Alle", products: "Produkte und Dienste", add: "In den Warenkorb", cart: "Warenkorb", empty: "Der Warenkorb ist leer.", checkout: "Bestellanfrage senden", quote: "Preis anfragen", total: "Gesamt", remove: "Entfernen", close: "Schließen", submit: "Wird gesendet...", success: "Anfrage gesendet. Es wurde nicht bezahlt; warten Sie auf Zahlungsanweisungen.", openTelegram: "Öffnen Sie den Shop über den Telegram-Bot.", error: "Bestellung konnte nicht gesendet werden.", manual: "Manuelle Bearbeitung nach Administratorprüfung." },
  fr: { welcome: "Bienvenue", need: "De quoi avez-vous besoin ?", search: "Rechercher des produits et services...", categories: "Catégories", all: "Tout", products: "Produits et services", add: "Ajouter au panier", cart: "Panier", empty: "Votre panier est vide.", checkout: "Envoyer la demande", quote: "Demander un devis", total: "Total", remove: "Supprimer", close: "Fermer", submit: "Envoi...", success: "Demande envoyée. Aucun paiement effectué ; attendez les instructions du support.", openTelegram: "Ouvrez la boutique depuis le bot Telegram.", error: "Impossible d'envoyer la demande.", manual: "Traitement manuel après vérification par un administrateur." },
  es: { welcome: "Bienvenido", need: "¿Qué necesitas?", search: "Buscar productos y servicios...", categories: "Categorías", all: "Todo", products: "Productos y servicios", add: "Añadir al carrito", cart: "Carrito", empty: "El carrito está vacío.", checkout: "Enviar solicitud", quote: "Solicitar precio", total: "Total", remove: "Eliminar", close: "Cerrar", submit: "Enviando...", success: "Solicitud enviada. No se ha realizado ningún pago; espera las instrucciones de soporte.", openTelegram: "Abre la tienda desde el bot de Telegram.", error: "No se pudo enviar el pedido.", manual: "Entrega manual tras la revisión del administrador." },
  zh: { welcome: "欢迎", need: "您需要什么？", search: "搜索产品和服务...", categories: "类别", all: "全部", products: "产品与服务", add: "加入购物车", cart: "购物车", empty: "购物车为空。", checkout: "提交订单请求", quote: "询价", total: "总计", remove: "删除", close: "关闭", submit: "正在提交...", success: "订单请求已提交。尚未付款，请等待客服提供付款说明。", openTelegram: "请从 Telegram 机器人打开商店以提交订单。", error: "无法提交订单，请重试。", manual: "管理员审核后人工交付。" },
};
type Category = { id: string; slug: string; sort_order: number; translations: Record<string, string | { title?: string; description?: string }> };
type Product = { id: string; category_id: string | null; slug: string; product_type: string; title: Record<string, string>; description: Record<string, string>; price_irr: number; image_url: string | null; metadata: Record<string, any> };
type CartLine = { product: Product; quantity: number; configuration: Record<string, unknown> };
const translated = (value: Category["translations"][string] | undefined, field: "title" | "description", fallback: string) => typeof value === "string" ? value : value?.[field] ?? fallback;
const money = (irr: number, lang: string) => new Intl.NumberFormat(lang === "fa" ? "fa-IR" : lang).format(Math.round(irr / 10)) + " تومان";

export default function App() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [busy, setBusy] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [lang, setLang] = useState("fa");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [checkoutKey, setCheckoutKey] = useState(() => crypto.randomUUID());
  const [cartOpen, setCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [adminData, setAdminData] = useState<any>(null);
  const [adminError, setAdminError] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [giftPreviewUrl, setGiftPreviewUrl] = useState("");
  const adminMode = new URLSearchParams(window.location.search).get("admin") === "1";
  const t = words[lang] ?? words.fa;

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    tg?.ready(); tg?.expand(); tg?.setHeaderColor?.("#090b14"); tg?.setBackgroundColor?.("#090b14");
  }, []);
  useEffect(() => {
    let alive = true;
    async function load() {
      if (!db) { setLoadError("اتصال فروشگاه به دیتابیس تنظیم نشده است."); setBusy(false); return; }
      setBusy(true);
      const [cr, pr] = await Promise.all([
        db.from("categories").select("id,slug,sort_order,translations").eq("is_active", true).order("sort_order"),
        db.from("products").select("id,category_id,slug,product_type,title,description,price_irr,image_url,metadata").eq("is_active", true).order("sort_order"),
      ]);
      if (!alive) return;
      if (cr.error || pr.error) setLoadError("دریافت اطلاعات فروشگاه با مشکل روبه‌رو شد.");
      else {
        const wanted = ["internet","telegram-services","premium-stars","gifts-nft","virtual-numbers","instagram-services","crypto","custom-services"];
        setCategories(((cr.data ?? []) as Category[]).filter((x) => wanted.includes(x.slug)));
        setItems((pr.data ?? []) as Product[]); setLoadError("");
      }
      setBusy(false);
    }
    void load(); return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!adminMode) return;
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) { setAdminError("پنل مدیریت فقط از داخل مینی‌اپ تلگرام قابل دسترسی است."); return; }
    setAdminBusy(true);
    fetch("/.netlify/functions/admin-dashboard", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "list", initData }),
    }).then(async (r) => {
      const data = await r.json();
      if (!r.ok || !data.ok) throw new Error(data.error ?? "دسترسی مدیر تأیید نشد.");
      setAdminData(data); setAdminError("");
    }).catch((e) => setAdminError(e instanceof Error ? e.message : "خطا در بارگذاری پنل"))
      .finally(() => setAdminBusy(false));
  }, [adminMode]);

  const visible = useMemo(() => items.filter((p) => {
    const selected = category === "all" || categories.some((c) => c.slug === category && c.id === p.category_id);
    const title = p.title?.[lang] ?? p.title?.en ?? p.title?.fa ?? p.slug;
    return selected && String(title).toLowerCase().includes(search.toLowerCase());
  }), [items,categories,category,search,lang]);
  const user = window.Telegram?.WebApp?.initDataUnsafe?.user;
  const total = cart.reduce((sum, line) => {
    const volume = Number(line.configuration.volume_gb);
    const perGb = Number(line.product.metadata?.price_per_gb_toman);
    const dynamic = line.product.metadata?.unit === "GB" && volume > 0 && perGb > 0 ? volume * perGb * 10 : line.product.price_irr;
    return sum + (line.product.metadata?.price_on_request ? 0 : dynamic * line.quantity);
  }, 0);

  async function submitGiftPhoto() {
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) { setNotice(t.openTelegram); return; }
    const style = window.prompt("توضیح سبک یا مدل گیفت دلخواه (اختیاری)") ?? "";
    const picker = document.createElement("input");
    picker.type = "file"; picker.accept = "image/jpeg,image/png,image/webp";
    picker.onchange = async () => {
      const file = picker.files?.[0];
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) { setNotice("حجم تصویر نباید بیشتر از ۴ مگابایت باشد."); return; }
      if (!["image/jpeg","image/png","image/webp"].includes(file.type)) { setNotice("فقط تصویر JPG، PNG یا WEBP مجاز است."); return; }
      setSubmitting(true); setNotice("");
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let i=0; i<bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const response = await fetch("/.netlify/functions/submit-gift-request", {
          method:"POST", headers:{"content-type":"application/json"},
          body:JSON.stringify({initData,contentType:file.type,base64:btoa(binary),requestedStyle:style}),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.error ?? t.error);
        setNotice(`درخواست ساخت GIF ثبت شد. کد پیگیری: ${result.requestId}`);
      } catch (error) { setNotice(error instanceof Error ? error.message : t.error); }
      finally { setSubmitting(false); }
    };
    picker.click();
  }

  function addProduct(product: Product) {
    if (product.metadata?.requires_customer_image) { void submitGiftPhoto(); return; }
    const configuration: Record<string, unknown> = {};
    if (product.metadata?.unit === "GB" && product.metadata?.price_per_gb_toman) {
      const volume = Number(window.prompt(t.volume, String(product.metadata?.volume_gb ?? 5)));
      if (!Number.isInteger(volume) || volume < 1 || volume > 100) return;
      configuration.volume_gb = volume;
    } else if (product.metadata?.other_sizes_admin_priced) {
      const volume = Number(window.prompt(t.volume, "3"));
      if (volume !== 3) { setNotice("این حجم نیازمند استعلام مدیر است؛ فعلاً فقط بسته ۳ گیگ قابل ثبت است."); return; }
      configuration.volume_gb = 3;
    }
    if (product.metadata?.requires_config_name) {
      const name = window.prompt(t.config);
      if (!name || name.trim().length < 2 || name.trim().length > 50) return;
      configuration.config_name = name.trim();
    }
    setCheckoutKey(crypto.randomUUID());
    setCart((old) => {
      const found = old.find((line) => line.product.id === product.id && JSON.stringify(line.configuration) === JSON.stringify(configuration));
      return found ? old.map((line) => line === found ? { ...line, quantity: line.quantity + 1 } : line) : [...old, { product, quantity: 1, configuration }];
    });
    setNotice(""); setCartOpen(true);
  }
  function changeQuantity(index: number, delta: number) {
    setCheckoutKey(crypto.randomUUID());
    setCart((old) => old.map((line, i) => i === index ? { ...line, quantity: Math.max(1, line.quantity + delta) } : line));
  }
  async function previewGiftImage(giftId: string) {
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) return;
    const response = await fetch("/.netlify/functions/admin-dashboard", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "gift_image", giftId, initData }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error ?? "پیش‌نمایش تصویر در دسترس نیست.");
    setGiftPreviewUrl(result.url);
  }

  async function adminAction(payload: Record<string, unknown>) {
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) return;
    const response = await fetch("/.netlify/functions/admin-dashboard", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...payload, initData }),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error ?? "عملیات مدیر ناموفق بود.");
    const refreshed = await fetch("/.netlify/functions/admin-dashboard", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "list", initData }),
    });
    const data = await refreshed.json();
    if (refreshed.ok && data.ok) setAdminData(data);
    setNotice("تغییرات با موفقیت ثبت شد.");
  }

  async function submitOrder() {
    const initData = window.Telegram?.WebApp?.initData;
    if (!initData) { setNotice(t.openTelegram); return; }
    if (!cart.length) return;
    setSubmitting(true); setNotice("");
    try {
      const response = await fetch("/.netlify/functions/create-checkout-order", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          initData, idempotencyKey: checkoutKey,
          items: cart.map((line) => ({ product_id: line.product.id, quantity: line.quantity, configuration: line.configuration })),
          customerNote: "",
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error ?? t.error);
      setCart([]); setCheckoutKey(crypto.randomUUID()); setCartOpen(false);
      setNotice(`${t.success} شماره سفارش: ${result.order?.order_number ?? "—"}`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t.error);
    } finally { setSubmitting(false); }
  }

  return <main className="shell" dir={["fa","ar"].includes(lang) ? "rtl" : "ltr"}>
    <header><a className="brand"><span className="brandmark"><Sparkles size={18}/></span>ITACHI <b>DGITAL</b></a><div className="header-actions"><select aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value)}>{languages.map((x) => <option key={x} value={x}>{x.toUpperCase()}</option>)}</select><button className="cart-trigger" onClick={() => setCartOpen(true)}><ShoppingCart size={17}/><span>{cart.reduce((n,x)=>n+x.quantity,0)}</span></button></div></header>
    <section className="hero"><div className="hero-glow"/><div className="hero-text"><small><i/> DIGITAL MARKETPLACE</small><h1>دنیای دیجیتال،<br/><em>یک قدم جلوتر.</em></h1><p>فروشگاه هوشمند خدمات دیجیتال</p><div className="trust"><span><ShieldCheck size={14}/> پرداخت امن</span><span><Cloud size={14}/> پشتیبانی انسانی</span></div></div><div className="hero-symbol"><div className="orbit o1"/><div className="orbit o2"/><Sparkles size={48}/></div><footer>QUALITY • SPEED • TRUST</footer></section>
    <div className="welcome"><div><small>{user?.first_name ? `${t.welcome}، ${user.first_name}` : t.welcome}</small><h2>{t.need}</h2></div><span className="secure"><ShieldCheck size={14}/> SAFE STORE</span></div>
    <label className="search"><Search size={18}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t.search}/></label>
    <section><div className="section-title"><div><small>DISCOVER</small><h3>{t.categories}</h3></div><button onClick={() => setCategory("all")}>{t.all}</button></div><div className="categories">
      {categories.map((item) => { const Icon = categoryIcons[item.slug] ?? Sparkles; const translation = item.translations?.[lang] ?? item.translations?.en ?? item.translations?.fa; return <button key={item.id} className={category === item.slug ? "active" : ""} style={{ backgroundImage: `linear-gradient(90deg,rgba(10,12,24,.96),rgba(10,12,24,.72)),url("${categoryImages[item.slug]}")` }} onClick={() => { setCategory(item.slug); document.querySelector(".products")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><span><Icon size={20}/></span><div><b>{translated(translation,"title",item.slug)}</b><small>{translated(translation,"description","")}</small></div><i>‹</i></button>; })}
    </div></section>
    <section className="products"><div className="section-title"><div><small>{category === "all" ? "HANDPICKED FOR YOU" : "SELECTED CATEGORY"}</small><h3>{t.products}</h3></div><span>{visible.length.toString().padStart(2,"0")} ITEMS</span></div>
      {busy ? <div className="empty"><LoaderCircle size={22}/>در حال دریافت فروشگاه…</div> : loadError ? <div className="empty"><AlertCircle size={22}/><b>{loadError}</b></div> : visible.length ? <div className="product-grid">{visible.map((product) => {
        const quote = product.metadata?.price_on_request === true || Number(product.price_irr) === 0;
        const title = product.title?.[lang] ?? product.title?.en ?? product.title?.fa ?? product.slug;
        return <article key={product.id}>{product.image_url ? <img src={product.image_url} alt="" loading="lazy"/> : <div className="placeholder"><Sparkles/></div>}<div><small>{product.product_type.toUpperCase()}</small><b>{title}</b><small className="product-description">{product.description?.[lang] ?? product.description?.en ?? product.description?.fa ?? ""}</small><strong>{quote ? t.quote : money(product.price_irr,lang)}</strong><button className="add-cart" onClick={() => addProduct(product)}><Plus size={14}/>{t.add}</button></div></article>;
      })}</div> : <div className="empty"><Sparkles size={23}/><b>به‌زودی محصولات این دسته اضافه می‌شوند.</b></div>}
    </section>
    {adminMode && <section className="admin-panel">
      <div className="section-title"><div><small>OWNER CONSOLE</small><h3>پنل مدیریت سفارش‌ها</h3></div><button onClick={() => adminAction({ action: "list" }).catch((e) => setAdminError(e.message))}>بروزرسانی</button></div>
      {adminBusy && <div className="empty"><LoaderCircle/>در حال بارگذاری پنل…</div>}
      {adminError && <div className="empty"><AlertCircle/>{adminError}</div>}
      {adminData && <>
        <div className="admin-stats"><span>نقش: {adminData.role}</span><span>سفارش‌ها: {adminData.orders?.length ?? 0}</span><span>محصولات: {adminData.products?.length ?? 0}</span></div>
        <div className="admin-orders">{(adminData.orders ?? []).map((order: any) => <article key={order.id} className="admin-order">
          <div><b>سفارش #{order.order_number}</b><small>{order.customer_name ?? order.customer_username ?? order.customer_telegram_id} · {new Date(order.created_at).toLocaleString("fa-IR")}</small></div>
          <p>{(order.order_items ?? []).map((line: any) => `${line.product_snapshot?.title?.fa ?? line.product_snapshot?.slug ?? "محصول"} × ${line.quantity}`).join("، ")}</p>
          <small>مبلغ: {money(order.amount_irr, "fa")} · پرداخت: {order.payment_status} · تحویل: {order.fulfillment_status}</small>
          {order.crypto_tx_hash && <small>TX: {order.crypto_network} · {order.crypto_tx_hash}</small>}
          {order.receipt_storage_path && <small>رسید: {order.receipt_storage_path}</small>}
          <div className="admin-actions">
            {order.payment_status === "submitted" && <><button onClick={() => adminAction({ action:"update_order", orderId:order.id, paymentStatus:"verified" }).catch((e)=>setAdminError(e.message))}>تأیید پرداخت</button>
            <button onClick={() => adminAction({ action:"update_order", orderId:order.id, paymentStatus:"rejected" }).catch((e)=>setAdminError(e.message))}>رد پرداخت</button></>}
            {order.payment_status === "verified" && <><button onClick={() => adminAction({ action:"update_order", orderId:order.id, fulfillmentStatus:"processing" }).catch((e)=>setAdminError(e.message))}>در حال آماده‌سازی</button>
            <button onClick={() => adminAction({ action:"update_order", orderId:order.id, fulfillmentStatus:"ready" }).catch((e)=>setAdminError(e.message))}>آماده تحویل</button>
            {order.fulfillment_status === "ready" && <button onClick={() => adminAction({ action:"update_order", orderId:order.id, fulfillmentStatus:"delivered" }).catch((e)=>setAdminError(e.message))}>تحویل شد</button>}</>}
          </div>
        </article>)}</div>
        <div className="admin-campaign-head"><h3>مدیریت گروه‌های دارای رضایت</h3><button onClick={() => { const message = window.prompt("متن پیام کمپین (حداکثر ۱۰۰۰ کاراکتر)"); if (message?.trim()) adminAction({ action:"broadcast", message }).catch((e)=>setAdminError(e.message)); }}>ارسال پیام به گروه‌های فعال</button></div>
        <div className="admin-products">{(adminData.groups ?? []).map((group: any) => <div key={group.id}><span>{group.chat_title ?? group.chat_id} · {group.is_enabled ? "فعال" : "غیرفعال"} · سقف روزانه: {group.daily_limit}</span><button onClick={() => adminAction({ action:"group_toggle", groupId:group.id, enabled:!group.is_enabled }).catch((e)=>setAdminError(e.message))}>{group.is_enabled ? "غیرفعال‌سازی" : "فعال‌سازی"}</button></div>)}</div>
        <h3>درخواست‌های GIF و هدیه</h3><div className="admin-products">{(adminData.gifts ?? []).map((gift: any) => <div key={gift.id}><span>{gift.customer_telegram_id} · {gift.requested_style ?? "بدون توضیح"} · {gift.status}</span><button onClick={() => previewGiftImage(gift.id).catch((e)=>setAdminError(e.message))}>دیدن تصویر</button><button onClick={() => adminAction({action:"update_gift",giftId:gift.id,status:"in_progress"}).catch((e)=>setAdminError(e.message))}>شروع</button><button onClick={() => adminAction({action:"update_gift",giftId:gift.id,status:"completed"}).catch((e)=>setAdminError(e.message))}>تکمیل</button></div>)}</div>
        {giftPreviewUrl && <div className="gift-preview"><a href={giftPreviewUrl} target="_blank" rel="noreferrer">بازکردن تصویر خصوصی (لینک موقت)</a><button onClick={()=>setGiftPreviewUrl("")}>بستن</button></div>}
        <div className="admin-campaign-head"><h3>موجودی شماره‌های مجازی</h3><button onClick={() => {
          const provider = window.prompt("ارائه‌دهنده: NoriP یا Ripe یا Other","NoriP");
          const product = (adminData.products ?? []).find((p:any)=>p.slug === (provider==="Ripe"?"virtual-number-ripe":"virtual-number-norip"));
          const country = window.prompt("کشور شماره");
          const numberType = window.prompt("نوع شماره (مثلاً معمولی/دائمی)");
          const price = Number(window.prompt("قیمت به تومان","0"));
          const stock = Number(window.prompt("تعداد موجودی","1"));
          if (product && provider && country && numberType && Number.isSafeInteger(price) && price>=0 && Number.isInteger(stock) && stock>=0)
            adminAction({action:"inventory_add",productId:product.id,provider,country,numberType,priceIrr:price*10,stockCount:stock}).catch((e)=>setAdminError(e.message));
        }}>افزودن شماره</button></div>
        <div className="admin-products">{(adminData.inventory ?? []).map((item:any)=><div key={item.id}><span>{item.provider} · {item.country} · {item.number_type} · {money(item.price_irr,"fa")} · موجودی: {item.stock_count}</span><button onClick={()=>adminAction({action:"inventory_update",inventoryId:item.id,stockCount:item.stock_count+1}).catch((e)=>setAdminError(e.message))}>+۱</button><button onClick={()=>adminAction({action:"inventory_update",inventoryId:item.id,stockCount:Math.max(0,item.stock_count-1)}).catch((e)=>setAdminError(e.message))}>−۱</button><button onClick={()=>adminAction({action:"inventory_update",inventoryId:item.id,isActive:!item.is_active}).catch((e)=>setAdminError(e.message))}>{item.is_active?"غیرفعال":"فعال"}</button></div>)}</div>
        <div className="admin-campaign-head"><h3>گزارش سریع</h3><span>{(adminData.orders ?? []).filter((o:any)=>o.payment_status==="verified").length} پرداخت تأییدشده · {(adminData.orders ?? []).filter((o:any)=>o.fulfillment_status==="delivered").length} سفارش تحویل‌شده</span></div>
        <h3>تاریخچه اقدامات مدیران</h3><div className="admin-products">{(adminData.audit ?? []).slice(0,30).map((entry:any)=><div key={entry.id}><span>{entry.action} · {entry.entity_type} · {entry.telegram_user_id} · {new Date(entry.created_at).toLocaleString("fa-IR")}</span></div>)}</div>
        <h3>قیمت‌گذاری محصولات</h3><div className="admin-products">{(adminData.products ?? []).map((product: any) => <div key={product.id}><span>{product.title?.fa ?? product.slug}</span><button onClick={() => { const toman = Number(window.prompt("قیمت جدید به تومان", String(Math.round(product.price_irr/10)))); if (Number.isSafeInteger(toman) && toman >= 0) adminAction({ action:"set_price", productId:product.id, priceIrr:toman*10, priceOnRequest:false }).catch((e)=>setAdminError(e.message)); }}>تغییر قیمت</button><button onClick={() => adminAction({ action:"set_price", productId:product.id, priceIrr:0, priceOnRequest:true }).catch((e)=>setAdminError(e.message))}>استعلام قیمت</button></div>)}</div>
      </>}
    </section>}
    {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")}><X size={15}/></button></div>}
    <aside><Bot size={23}/><div><b>پشتیبانی واقعی، تا لحظه تحویل</b><small>{t.manual}</small></div></aside><small className="foot">© ITACHI DGITAL · BUILT FOR EVERYWHERE</small>
    {cartOpen && <div className="cart-backdrop" onClick={() => setCartOpen(false)}><section className="cart-panel" onClick={(e) => e.stopPropagation()}><div className="cart-heading"><h3><ShoppingCart size={18}/>{t.cart}</h3><button onClick={() => setCartOpen(false)}><X size={18}/></button></div>
      {!cart.length ? <div className="empty">{t.empty}</div> : <div className="cart-lines">{cart.map((line,index) => <div className="cart-line" key={`${line.product.id}-${index}`}><div className="cart-line-title"><b>{line.product.title?.[lang] ?? line.product.title?.en ?? line.product.title?.fa ?? line.product.slug}</b><small>{line.configuration.config_name ? String(line.configuration.config_name) : ""}{line.configuration.volume_gb ? ` · ${line.configuration.volume_gb} GB` : ""}</small></div><div className="cart-controls"><button onClick={() => changeQuantity(index,-1)}><Minus size={13}/></button><span>{line.quantity}</span><button onClick={() => changeQuantity(index,1)}><Plus size={13}/></button><button className="remove" onClick={() => { setCheckoutKey(crypto.randomUUID()); setCart((old) => old.filter((_,i) => i !== index)); }}><Trash2 size={14}/></button></div></div>)}</div>}
      <div className="cart-footer"><div><span>{t.total}</span><b>{money(total,lang)}</b></div><small>اقلام دارای قیمت استعلامی پس از بررسی مدیر قیمت‌گذاری می‌شوند.</small><button className="checkout" disabled={!cart.length || submitting} onClick={submitOrder}>{submitting ? <LoaderCircle size={16}/> : <Send size={16}/>} {submitting ? t.submit : t.checkout}</button><small>ثبت درخواست به معنی پرداخت نیست. روش پرداخت پس از بررسی سفارش اعلام می‌شود.</small></div>
    </section></div>}
  </main>;
}
