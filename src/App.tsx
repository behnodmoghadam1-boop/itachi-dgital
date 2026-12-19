import { useEffect, useMemo, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { Bot, Cloud, Code2, Crown, Gift, Globe2, Instagram, MessageCircle, Search, ShieldCheck, Sparkles, Wallet, Wifi } from "lucide-react";
import "./styles.css";
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;
const key=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;
const db=url&&key?createClient(url,key):null;
const groups=[
{slug:"internet",title:"اینترنت و سرور",sub:"کانفیگ و سرویس اتصال",icon:Wifi},
{slug:"telegram",title:"خدمات تلگرام",sub:"ممبر، بوست، سین و ری‌اکشن",icon:MessageCircle},
{slug:"premium",title:"استارز و پریمیوم",sub:"Telegram Stars و Premium",icon:Crown},
{slug:"gifts",title:"گیفت و NFT",sub:"هدایا و کلکسیون تلگرام",icon:Gift},
{slug:"numbers",title:"شماره مجازی",sub:"کشورها و موجودی متنوع",icon:Globe2},
{slug:"instagram",title:"خدمات اینستاگرام",sub:"خدمات شبکه‌های اجتماعی",icon:Instagram},
{slug:"crypto",title:"TON و TRON",sub:"دارایی‌های دیجیتال",icon:Wallet},
{slug:"custom",title:"خدمات اختصاصی",sub:"ساخت ربات و وب‌سایت",icon:Code2}];
type Product={id:string;slug:string;product_type:string;title:Record<string,string>;description:Record<string,string>;price_irr:number;image_url:string|null;metadata:Record<string,unknown>};
export default function App(){
const [items,setItems]=useState<Product[]>([]);const [search,setSearch]=useState("");const [category,setCategory]=useState("all");const [busy,setBusy]=useState(true);const [lang,setLang]=useState("fa");
useEffect(()=>{const tg=window.Telegram?.WebApp;tg?.ready();tg?.expand();tg?.setHeaderColor?.("#090b14");tg?.setBackgroundColor?.("#090b14");},[]);
useEffect(()=>{let alive=true;async function load(){if(!db){setBusy(false);return;}const {data,error}=await db.from("products").select("id,slug,product_type,title,description,price_irr,image_url,metadata").eq("is_active",true).order("sort_order");if(alive){if(!error&&data)setItems(data as Product[]);setBusy(false);}}void load();return()=>{alive=false;};},[]);
const visible=useMemo(()=>items.filter(p=>(category==="all"||p.metadata?.category_slug===category)&&String(p.title?.[lang]??p.title?.fa??p.slug).toLowerCase().includes(search.toLowerCase())),[items,category,search,lang]);
const user=window.Telegram?.WebApp?.initDataUnsafe?.user;
return <main className="shell" dir={lang==="en"?"ltr":"rtl"}>
<header><a className="brand"><span className="brandmark"><Sparkles size={18}/></span>ITACHI <b>DGITAL</b></a><select aria-label="Language" value={lang} onChange={e=>setLang(e.target.value)}><option value="fa">FA</option><option value="en">EN</option><option value="ar">AR</option></select></header>
<section className="hero"><div className="hero-glow"/><div className="hero-text"><small><i/> DIGITAL MARKETPLACE</small><h1>دنیای دیجیتال،<br/><em>یک قدم جلوتر.</em></h1><p>فروشگاه هوشمند خدمات دیجیتال</p><div className="trust"><span><ShieldCheck size={14}/> پرداخت امن</span><span><Cloud size={14}/> پشتیبانی انسانی</span></div></div><div className="hero-symbol"><div className="orbit o1"/><div className="orbit o2"/><Sparkles size={48}/></div><footer>QUALITY • SPEED • TRUST</footer></section>
<div className="welcome"><div><small>{user?.first_name ? "خوش اومدی، "+user.first_name : "خوش اومدی"}</small><h2>چی لازم داری؟</h2></div><span className="secure"><ShieldCheck size={14}/> SAFE STORE</span></div>
<label className="search"><Search size={18}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="جست‌وجوی محصول و خدمات..."/></label>
<section><div className="section-title"><div><small>DISCOVER</small><h3>دسته‌بندی خدمات</h3></div><button onClick={()=>setCategory("all")}>همه</button></div><div className="categories">{groups.map(g=>{const Icon=g.icon;return <button key={g.slug} className={category===g.slug?"active":""} onClick={()=>setCategory(g.slug)}><span><Icon size={20}/></span><div><b>{g.title}</b><small>{g.sub}</small></div><i>‹</i></button>;})}</div></section>
<section className="products"><div className="section-title"><div><small>HANDPICKED FOR YOU</small><h3>محصولات و خدمات</h3></div><span>{visible.length.toString().padStart(2,"0")} ITEMS</span></div>{busy?<div className="empty">در حال دریافت فروشگاه…</div>:visible.length?<div className="product-grid">{visible.map(p=><article key={p.id}>{p.image_url?<img src={p.image_url} alt="" loading="lazy"/>:<div className="placeholder"><Sparkles/></div>}<div><small>{p.product_type.toUpperCase()}</small><b>{p.title?.[lang]??p.title?.fa??p.slug}</b><strong>{new Intl.NumberFormat(lang==="fa"?"fa-IR":lang).format(p.price_irr)} تومان</strong></div></article>)}</div>:<div className="empty"><Sparkles size={23}/><b>فعلاً محصولی برای نمایش ثبت نشده است.</b><small>محصولات پس از ثبت و تأیید مدیر نمایش داده می‌شوند.</small></div>}</section>
<aside><Bot size={23}/><div><b>پشتیبانی واقعی، تا لحظه تحویل</b><small>سفارش‌ها پس از بررسی مدیر آماده و تحویل می‌شوند.</small></div></aside><small className="foot">© ITACHI DGITAL · BUILT FOR EVERYWHERE</small></main>;}
