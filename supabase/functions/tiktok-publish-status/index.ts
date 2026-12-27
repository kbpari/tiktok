import { createClient } from "npm:@supabase/supabase-js@2";
const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEY = Deno.env.get("TIKTOK_TOKEN_ENCRYPTION_KEY") || "";
const ORIGINS = new Set(["https://kbduit.web.id","https://www.kbduit.web.id","https://kbtiktok.pages.dev"]);
function headers(req:Request){const origin=req.headers.get("Origin")||"";const h:Record<string,string>={"Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};if(ORIGINS.has(origin))h["Access-Control-Allow-Origin"]=origin;return h;}
function reply(req:Request,data:unknown,status=200){return new Response(JSON.stringify(data),{status,headers:{...headers(req),"Content-Type":"application/json"}});}
function unb64(v:string){return Uint8Array.from(atob(v),c=>c.charCodeAt(0));}
async function decrypt(v:string){if(!KEY)throw new Error("Kunci enkripsi token belum dikonfigurasi.");const raw=unb64(KEY);if(raw.length!==32)throw new Error("Kunci enkripsi token tidak valid.");const key=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["decrypt"]);const [iv,cipher]=v.split(".");if(!iv||!cipher)throw new Error("Format token tidak valid.");const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(iv)},key,unb64(cipher));return new TextDecoder().decode(plain);}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:headers(req)});
 if(req.method!=="POST")return reply(req,{error:"Gunakan POST."},405);
 const jwt=(req.headers.get("Authorization")||"").replace(/^Bearer\\s+/i,"");
 if(!jwt)return reply(req,{error:"Sesi login tidak ditemukan."},401);
 const userClient=createClient(URL,ANON,{global:{headers:{Authorization:"Bearer "+jwt}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await userClient.auth.getUser(jwt);
 if(authError||!auth.user)return reply(req,{error:"Sesi login tidak valid."},401);
 let body:{queue_id?:string};try{body=await req.json();}catch{return reply(req,{error:"Data permintaan tidak valid."},400);}
 if(!body.queue_id)return reply(req,{error:"ID antrean wajib diisi."},400);
 const admin=createClient(URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:queue,error:qErr}=await admin.from("publishing_queue").select("id,user_id,account_id,video_id,platform_post_id,queue_status,publish_mode").eq("id",body.queue_id).eq("user_id",auth.user.id).maybeSingle();
 if(qErr||!queue)return reply(req,{error:"Antrean tidak ditemukan."},404);
 if(!queue.platform_post_id)return reply(req,{error:"Antrean ini belum memiliki ID proses TikTok."},409);
 const {data:token,error:tErr}=await admin.from("tiktok_oauth_tokens").select("access_token_enc,access_expires_at,granted_scopes").eq("user_id",auth.user.id).eq("account_id",queue.account_id).maybeSingle();
 if(tErr||!token)return reply(req,{error:"Token akun TikTok tidak ditemukan."},404);
 const required=queue.publish_mode==="direct"?"video.publish":"video.upload";
 const scopes:string[]=Array.isArray(token.granted_scopes)?token.granted_scopes:[];
 if(!scopes.includes(required))return reply(req,{error:"Token tidak memiliki izin "+required+"."},403);
 if(token.access_expires_at&&new Date(token.access_expires_at).getTime()<=Date.now()+30000)return reply(req,{error:"Access token kedaluwarsa. Perbarui koneksi TikTok."},409);
 try{
  const access=await decrypt(token.access_token_enc);
  const response=await fetch("https://open.tiktokapis.com/v2/post/publish/status/fetch/",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json; charset=UTF-8"},body:JSON.stringify({publish_id:queue.platform_post_id})});
  const payload=await response.json();
  if(!response.ok||payload?.error?.code!=="ok")return reply(req,{error:payload?.error?.message||"Status publikasi gagal dibaca.",provider_code:payload?.error?.code||"status_failed"},502);
  const status=String(payload?.data?.status||"UNKNOWN");
  let queueStatus=queue.queue_status;
  let message="TikTok sedang memproses video.";
  if(status==="PUBLISH_COMPLETE"){queueStatus="published";message=queue.publish_mode==="direct"?"TikTok menyatakan proses posting selesai. Periksa profil TikTok untuk memastikan visibilitas publik.":"Draft sudah dipublikasikan dari aplikasi TikTok.";}
  else if(status==="SEND_TO_USER_INBOX"){queueStatus="draft_ready";message="Draft sudah dikirim ke kotak masuk TikTok. Buka TikTok untuk menyelesaikan dan menerbitkannya.";}
  else if(status==="FAILED"){queueStatus="failed";message="TikTok gagal memproses video: "+String(payload?.data?.fail_reason||"alasan tidak tersedia");}
  else {queueStatus="processing";message="Status TikTok: "+status;}
  const {error:updateError}=await admin.from("publishing_queue").update({queue_status:queueStatus,error_message:status==="FAILED"?String(payload?.data?.fail_reason||"TikTok processing failed"):null,updated_at:new Date().toISOString()}).eq("id",queue.id).eq("user_id",auth.user.id);
  if(updateError)return reply(req,{error:"Status TikTok terbaca tetapi gagal disimpan ke antrean."},500);
  return reply(req,{ok:true,status,queue_status:queueStatus,message,fail_reason:payload?.data?.fail_reason||null,public_post_ids:payload?.data?.publicaly_available_post_id||[]});
 }catch(error){console.error("TikTok status error",error);return reply(req,{error:error instanceof Error?error.message:"Gagal memeriksa status TikTok."},500);}
});