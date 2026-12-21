import Link from "next/link";
import { ArrowLeft, ArrowUpLeft, BadgeCheck, Box, Headphones, Search, ShieldCheck, Smartphone, Truck, Zap } from "lucide-react";

const categories = ["پرچمدارها", "گوشی اقتصادی", "گیمینگ", "لوازم جانبی"];
const highlights = [
  { icon: ShieldCheck, title: "خرید مطمئن", text: "شفافیت سفارش و پیگیری مرحله‌به‌مرحله" },
  { icon: Truck, title: "ارسال قابل پیگیری", text: "ثبت کد رهگیری پس از تحویل به پست" },
  { icon: Headphones, title: "پشتیبانی واقعی", text: "ارتباط با تیم پشتیبانی فروشگاه" }
];

export default function HomePage() {
  return <main>
    <header className="container" style={{height:76,display:"flex",alignItems:"center",justifyContent:"space-between",gap:20}}>
      <Link href="/" style={{fontWeight:800,fontSize:21,letterSpacing:-1}}>ITACHI <span className="accent">DGITAL</span></Link>
      <nav style={{display:"flex",gap:24,fontSize:14}} className="muted">
        <a href="#categories">دسته‌بندی‌ها</a><a href="#why">چرا ما؟</a><a href="/support">پشتیبانی</a>
      </nav>
      <div style={{display:"flex",gap:10,alignItems:"center"}}>
        <Link aria-label="جستجو" href="/search" className="panel" style={{padding:11}}><Search size={18}/></Link>
        <Link href="/cart" className="panel" style={{padding:"9px 16px",fontSize:13}}>سبد خرید</Link>
      </div>
    </header>

    <section className="container" style={{paddingTop:48,paddingBottom:62}}>
      <div className="panel" style={{minHeight:410,padding:"clamp(28px,6vw,72px)",display:"grid",gridTemplateColumns:"1.2fr .8fr",alignItems:"center",gap:30,overflow:"hidden",position:"relative"}}>
        <div style={{position:"relative",zIndex:1}}>
          <div className="accent" style={{fontSize:12,letterSpacing:2,fontWeight:700}}>TECHNOLOGY, REFINED.</div>
          <h1 style={{fontSize:"clamp(34px,5vw,62px)",lineHeight:1.35,margin:"18px 0",fontWeight:800}}>انتخاب هوشمندانه،<br/><span className="accent">تجربه‌ای متفاوت.</span></h1>
          <p className="muted" style={{maxWidth:470,lineHeight:2,fontSize:15}}>دنیای گوشی‌های هوشمند را با اطلاعات شفاف، قیمت‌گذاری روشن و پشتیبانی همراه کشف کنید.</p>
          <div style={{display:"flex",gap:12,marginTop:28,flexWrap:"wrap"}}>
            <Link href="/products" style={{background:"var(--accent)",color:"#111",padding:"13px 22px",borderRadius:13,fontWeight:700,fontSize:14,display:"flex",gap:8,alignItems:"center"}}>مشاهده محصولات <ArrowLeft size={17}/></Link>
            <Link href="/compare" className="panel" style={{padding:"12px 20px",fontSize:14}}>مقایسه گوشی‌ها</Link>
          </div>
        </div>
        <div style={{display:"grid",placeItems:"center",minHeight:260,position:"relative"}}>
          <div style={{position:"absolute",width:280,height:280,borderRadius:"50%",background:"rgba(200,241,105,.09)",filter:"blur(35px)"}}/>
          <div className="panel" style={{width:190,height:330,borderRadius:34,transform:"rotate(-9deg)",display:"grid",placeItems:"center",boxShadow:"0 35px 100px #000",borderColor:"rgba(200,241,105,.35)"}}>
            <div style={{width:166,height:306,borderRadius:27,background:"linear-gradient(145deg,#272e38,#090c11)",display:"grid",placeItems:"center",position:"relative"}}>
              <div style={{position:"absolute",top:10,width:54,height:13,borderRadius:12,background:"#050608"}}/>
              <Smartphone size={78} strokeWidth={1} color="#c8f169"/>
              <span className="accent" style={{fontSize:10,letterSpacing:3}}>NEXT GEN</span>
            </div>
          </div>
          <div className="panel" style={{position:"absolute",bottom:12,left:0,padding:"12px 16px",fontSize:12,display:"flex",gap:8,alignItems:"center"}}><Zap size={16} className="accent"/> انتخاب نسل جدید</div>
        </div>
      </div>
    </section>

    <section id="categories" className="container" style={{paddingBottom:65}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"end",marginBottom:22}}><div><div className="accent" style={{fontSize:11}}>EXPLORE</div><h2 style={{fontSize:26,margin:"6px 0"}}>دسته‌بندی محصولات</h2></div><Link href="/products" className="muted" style={{fontSize:13,display:"flex",gap:8,alignItems:"center"}}>همه محصولات <ArrowUpLeft size={16}/></Link></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:14}}>
        {categories.map((name,i)=><Link key={name} href="/products" className="panel" style={{padding:22,minHeight:125,display:"flex",justifyContent:"space-between",alignItems:"end",background:i===0?"linear-gradient(140deg,rgba(200,241,105,.12),rgba(255,255,255,.02))":undefined}}><div><div className="muted" style={{fontSize:11}}>0{i+1} / CATEGORY</div><h3 style={{fontSize:18,margin:"12px 0 0"}}>{name}</h3></div><ArrowLeft className="accent" size={20}/></Link>)}
      </div>
    </section>

    <section id="why" className="container" style={{paddingBottom:90}}>
      <div style={{textAlign:"center",marginBottom:28}}><div className="accent" style={{fontSize:11}}>THE ITACHI STANDARD</div><h2 style={{fontSize:26}}>خرید با اطمینان بیشتر</h2></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:14}}>
        {highlights.map(({icon:Icon,title,text})=><div className="panel" key={title} style={{padding:24}}><Icon className="accent" size={24}/><h3 style={{fontSize:17}}>{title}</h3><p className="muted" style={{fontSize:13,lineHeight:2}}>{text}</p></div>)}
      </div>
    </section>
    <footer className="container muted" style={{borderTop:"1px solid var(--line)",padding:"24px 0 38px",fontSize:12,display:"flex",justifyContent:"space-between"}}><span>© ITACHI DGITAL</span><span>فروشگاه تخصصی موبایل و تکنولوژی</span></footer>
  </main>;
}