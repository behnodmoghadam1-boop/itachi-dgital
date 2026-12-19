import { createClient } from "@supabase/supabase-js";

type TgUser = { id: number; username?: string; first_name?: string };
const env = (key: string) => Netlify.env.get(key)?.trim() ?? "";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
async function hmac(key: ArrayBuffer | Uint8Array, message: string) {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}
const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
async function verify(initData: string, token: string): Promise<TgUser | null> {
  if (!initData || initData.length > 16_384) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash"), authDate = Number(params.get("auth_date")), rawUser = params.get("user");
  const now = Math.floor(Date.now()/1000);
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash) || !Number.isInteger(authDate) || authDate > now+60 || now-authDate > 86_400 || !rawUser) return null;
  params.delete("hash"); params.delete("signature");
  const check = Array.from(params.entries()).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join("\n");
  const secret = await hmac(new TextEncoder().encode("WebAppData"), token);
  if (toHex(await hmac(secret,check)) !== hash.toLowerCase()) return null;
  try { const user = JSON.parse(rawUser) as TgUser; return Number.isSafeInteger(user.id) && user.id>0 ? user : null; } catch { return null; }
}
export default async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" },405);
  const supabaseUrl=env("SUPABASE_URL"), serviceKey=env("SUPABASE_SERVICE_ROLE_KEY"), botToken=env("TELEGRAM_BOT_TOKEN");
  if (!supabaseUrl || !serviceKey || !botToken) return json({ error:"Gift request service is not configured." },503);
  let body: any;
  try { const raw=await req.text(); if(raw.length>6_000_000) return json({error:"Image upload is too large."},413); body=JSON.parse(raw); }
  catch { return json({error:"Invalid JSON."},400); }
  const user=await verify(String(body.initData??""),botToken);
  if(!user) return json({error:"Invalid Telegram session."},401);
  const mime=String(body.contentType??"");
  const extension = mime==="image/jpeg"?"jpg":mime==="image/png"?"png":mime==="image/webp"?"webp":null;
  if(!extension || typeof body.base64!=="string" || body.base64.length>5_600_000) return json({error:"Only JPEG, PNG, and WEBP images up to 5 MB are accepted."},400);
  const style=typeof body.requestedStyle==="string"?body.requestedStyle.trim().slice(0,500):"";
  let binary: string;
  try { binary=atob(body.base64); } catch { return json({error:"Invalid image encoding."},400); }
  if(binary.length<100 || binary.length>4*1024*1024) return json({error:"Image must be between 100 bytes and 5 MB."},400);
  const bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  const db=createClient(supabaseUrl,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
  const since = new Date(Date.now() - 24*60*60*1000).toISOString();
  const { count: recentRequests, error: rateLimitError } = await db.from("gift_requests").select("id",{count:"exact",head:true})
    .eq("customer_telegram_id",user.id).gte("created_at",since);
  if (rateLimitError) return json({error:"Could not verify image-request limit."},503);
  if ((recentRequests ?? 0) >= 5) return json({error:"Daily image-request limit reached. Please try again tomorrow."},429);

  const isJpeg = bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff;
  const isPng = bytes[0]===0x89 && bytes[1]===0x50 && bytes[2]===0x4e && bytes[3]===0x47;
  const isWebp = binary.slice(0,4)==="RIFF" && binary.slice(8,12)==="WEBP";
  if (!(mime==="image/jpeg"&&isJpeg) && !(mime==="image/png"&&isPng) && !(mime==="image/webp"&&isWebp)) {
    return json({error:"Image file content does not match its declared type."},400);
  }
  const bucket="gift-uploads";
  const {error: bucketError}=await db.storage.createBucket(bucket,{public:false,fileSizeLimit:"4MB",allowedMimeTypes:["image/jpeg","image/png","image/webp"]});
  if(bucketError && !/already exists|duplicate|resource already exists/i.test(bucketError.message)) return json({error:"Private image storage could not be initialized."},500);
  const path=`${user.id}/${crypto.randomUUID()}.${extension}`;
  const {error: uploadError}=await db.storage.from(bucket).upload(path,bytes,{contentType:mime,upsert:false});
  if(uploadError) return json({error:"Image upload failed."},500);
  const {data,error}=await db.from("gift_requests").insert({
    customer_telegram_id:user.id,source_image_path:path,requested_style:style,status:"pending",
  }).select("id,created_at").single();
  if(error) {
    await db.storage.from(bucket).remove([path]);
    return json({error:"Gift request could not be saved."},500);
  }
  const ids=env("TELEGRAM_ADMIN_IDS").split(",").map((x)=>x.trim()).filter(Boolean);
  const notice=`🎁 درخواست ساخت GIF/گیفت جدید\nشناسه درخواست: ${data.id}\nکاربر: ${user.id}\nتوضیحات: ${style||"بدون توضیح"}\nتصویر در فضای خصوصی ذخیره شد.`;
  await Promise.all(ids.map(async(chatId)=>{try{await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chatId,text:notice})});}catch{}}));
  return json({ok:true,requestId:data.id,message:"Request received. The image is stored privately and the request awaits manual review."});
};
