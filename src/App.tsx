import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Bot, Cloud, Code2, Crown, Gift, Globe2, Instagram, MessageCircle, Search, ShieldCheck, Sparkles, Wallet, Wifi, LoaderCircle, AlertCircle } from "lucide-react";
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
  internet: Wifi,
  "telegram-services": MessageCircle,
  "premium-stars": Crown,
  "gifts-nft": Gift,
  "virtual-numbers": Globe2,
  "instagram-services": Instagram,
  crypto: Wallet,
  "custom-services": Code2,
};

type Category = {
  id: string;
  slug: string;
  sort_order: number;
  translations: Record<string, string | { title?: string; description?: string }>;
};

type Product = {
  id: string;
  category_id: string | null;
  slug: string;
  product_type: string;
  title: Record<string, string>;
  description: Record<string, string>;
  price_irr: number;
  image_url: string | null;
  metadata: Record<string, unknown>;
};

function translated(value: Category["translations"][string] | undefined, field: "title" | "description", fallback: string) {
  if (typeof value === "string") return value;
  return value?.[field] ?? fallback;
}

export default function App() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [busy, setBusy] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [lang, setLang] = useState("fa");

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    tg?.ready();
    tg?.expand();
    tg?.setHeaderColor?.("#090b14");
    tg?.setBackgroundColor?.("#090b14");
  }, []);

  useEffect(() => {
    let alive = true;
    async function load() {
      if (!db) {
        setLoadError("اتصال فروشگاه به دیتابیس تنظیم نشده است.");
        setBusy(false);
        return;
      }
      setBusy(true);
      const [categoryResult, productResult] = await Promise.all([
        db.from("categories").select("id,slug,sort_order,translations").eq("is_active", true).order("sort_order"),
        db.from("products").select("id,category_id,slug,product_type,title,description,price_irr,image_url,metadata").eq("is_active", true).order("sort_order"),
      ]);
      if (!alive) return;
      if (categoryResult.error || productResult.error) {
        setLoadError("دریافت اطلاعات فروشگاه با مشکل روبه‌رو شد. لطفاً کمی بعد دوباره تلاش کنید.");
      } else {
        const wanted = ["internet", "telegram-services", "premium-stars", "gifts-nft", "virtual-numbers", "instagram-services", "crypto", "custom-services"];
        setCategories(((categoryResult.data ?? []) as Category[]).filter((item) => wanted.includes(item.slug)));
        setItems((productResult.data ?? []) as Product[]);
        setLoadError("");
      }
      setBusy(false);
    }
    void load();
    return () => { alive = false; };
  }, []);

  const visible = useMemo(() => items.filter((product) => {
    const selected = category === "all" || categories.some((item) => item.slug === category && item.id === product.category_id);
    const title = product.title?.[lang] ?? product.title?.fa ?? product.slug;
    return selected && String(title).toLowerCase().includes(search.toLowerCase());
  }), [items, categories, category, search, lang]);

  const user = window.Telegram?.WebApp?.initDataUnsafe?.user;

  return <main className="shell" dir={lang === "en" ? "ltr" : "rtl"}>
    <header><a className="brand"><span className="brandmark"><Sparkles size={18}/></span>ITACHI <b>DGITAL</b></a><select aria-label="Language" value={lang} onChange={(event) => setLang(event.target.value)}><option value="fa">FA</option><option value="en">EN</option><option value="ar">AR</option></select></header>
    <section className="hero"><div className="hero-glow"/><div className="hero-text"><small><i/> DIGITAL MARKETPLACE</small><h1>دنیای دیجیتال،<br/><em>یک قدم جلوتر.</em></h1><p>فروشگاه هوشمند خدمات دیجیتال</p><div className="trust"><span><ShieldCheck size={14}/> پرداخت امن</span><span><Cloud size={14}/> پشتیبانی انسانی</span></div></div><div className="hero-symbol"><div className="orbit o1"/><div className="orbit o2"/><Sparkles size={48}/></div><footer>QUALITY • SPEED • TRUST</footer></section>
    <div className="welcome"><div><small>{user?.first_name ? "خوش اومدی، " + user.first_name : "خوش اومدی"}</small><h2>چی لازم داری؟</h2></div><span className="secure"><ShieldCheck size={14}/> SAFE STORE</span></div>
    <label className="search"><Search size={18}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="جست‌وجوی محصول و خدمات..."/></label>
    <section><div className="section-title"><div><small>DISCOVER</small><h3>دسته‌بندی خدمات</h3></div><button onClick={() => setCategory("all")}>همه</button></div><div className="categories">
      {categories.map((item) => { const Icon = categoryIcons[item.slug] ?? Sparkles; const translation = item.translations?.[lang] ?? item.translations?.fa; const title = translated(translation, "title", item.slug); const description = translated(translation, "description", ""); return <button key={item.id} className={category === item.slug ? "active" : ""} style={{ backgroundImage: `linear-gradient(90deg,rgba(10,12,24,.96),rgba(10,12,24,.72)),url("${categoryImages[item.slug]}")` }} onClick={() => { setCategory(item.slug); document.querySelector(".products")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}><span><Icon size={20}/></span><div><b>{title}</b><small>{description}</small></div><i>‹</i></button>; })}
    </div></section>
    <section className="products"><div className="section-title"><div><small>{category === "all" ? "HANDPICKED FOR YOU" : "SELECTED CATEGORY"}</small><h3>{category === "all" ? "محصولات و خدمات" : translated(categories.find((item) => item.slug === category)?.translations?.[lang] ?? categories.find((item) => item.slug === category)?.translations?.fa, "title", "محصولات و خدمات")}</h3></div><span>{visible.length.toString().padStart(2, "0")} ITEMS</span></div>
      {busy ? <div className="empty"><LoaderCircle size={22}/>در حال دریافت فروشگاه…</div> : loadError ? <div className="empty"><AlertCircle size={22}/><b>{loadError}</b></div> : visible.length ? <div className="product-grid">{visible.map((product) => <article key={product.id}>{product.image_url ? <img src={product.image_url} alt="" loading="lazy"/> : <div className="placeholder"><Sparkles/></div>}<div><small>{product.product_type.toUpperCase()}</small><b>{product.title?.[lang] ?? product.title?.fa ?? product.slug}</b><small className="product-description">{product.description?.[lang] ?? product.description?.fa ?? ""}</small><strong>{product.metadata?.price_on_request === true || Number(product.price_irr) === 0 ? (lang === "fa" ? "استعلام قیمت" : lang === "ar" ? "السعر عند الطلب" : "Price on request") : `${new Intl.NumberFormat(lang === "fa" ? "fa-IR" : lang).format(Math.round(Number(product.price_irr) / 10))} تومان`}</strong></div></article>)}</div> : <div className="empty"><Sparkles size={23}/><b>{category === "all" ? "فعلاً محصولی برای نمایش ثبت نشده است." : "به‌زودی محصولات این دسته اضافه می‌شوند."}</b><small>{category === "all" ? "محصولات پس از ثبت و تأیید مدیر نمایش داده می‌شوند." : "این دسته انتخاب شد؛ به‌محض ثبت محصول، همین‌جا نمایش داده می‌شود."}</small>{category !== "all" && <button className="back-all" onClick={() => setCategory("all")}>نمایش همه محصولات</button>}</div>}
    </section>
    <aside><Bot size={23}/><div><b>پشتیبانی واقعی، تا لحظه تحویل</b><small>سفارش‌ها پس از بررسی مدیر آماده و تحویل می‌شوند.</small></div></aside><small className="foot">© ITACHI DGITAL · BUILT FOR EVERYWHERE</small>
  </main>;
}

// Storefront data remains managed in Supabase.
