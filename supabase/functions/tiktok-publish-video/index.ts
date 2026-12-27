import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ENCRYPTION_KEY = Deno.env.get("TIKTOK_TOKEN_ENCRYPTION_KEY") || "";
const allowedOrigins = new Set(["https://kbduit.web.id", "https://www.kbduit.web.id", "https://kbtiktok.pages.dev"]);

function cors(req: Request) {
  const origin = req.headers.get("Origin") || "";
  const h: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (allowedOrigins.has(origin)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}
function json(req: Request, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
}
function fromB64(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
async function decryptToken(value: string) {
  if (!ENCRYPTION_KEY) throw new Error("Kunci enkripsi token belum dikonfigurasi.");
  const raw = fromB64(ENCRYPTION_KEY);
  if (raw.length !== 32) throw new Error("Kunci enkripsi token tidak valid.");
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const [iv, cipher] = value.split(".");
  if (!iv || !cipher) throw new Error("Format token tersimpan tidak valid.");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(iv) }, key, fromB64(cipher));
  return new TextDecoder().decode(plain);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "Gunakan POST." }, 405);

  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
  if (!jwt) return json(req, { error: "Sesi login tidak ditemukan." }, 401);
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: "Bearer " + jwt } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authError } = await userClient.auth.getUser(jwt);
  if (authError || !auth.user) return json(req, { error: "Sesi login tidak valid." }, 401);

  let body: { account_id?: string; video_id?: string; queue_id?: string; mode?: string; caption?: string; privacy_level?: string; allow_comment?: boolean; allow_duet?: boolean; allow_stitch?: boolean; music_consent?: boolean; brand_content_toggle?: boolean; brand_organic_toggle?: boolean; confirm_publish?: boolean };
  try { body = await req.json(); } catch { return json(req, { error: "Data permintaan tidak valid." }, 400); }
  const { account_id, video_id, queue_id, mode, caption, privacy_level } = body;
  if (!account_id || !video_id || !["direct", "draft"].includes(mode || "") || body.confirm_publish !== true) {
    return json(req, { error: "Pilih akun, video, mode publikasi, dan berikan konfirmasi eksplisit terlebih dahulu." }, 400);
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: video, error: videoError } = await admin.from("generated_videos")
    .select("id,user_id,account_id,script_id,storage_path,format,render_status,duration_seconds")
    .eq("id", video_id).eq("user_id", auth.user.id).eq("account_id", account_id).maybeSingle();
  if (videoError || !video || video.render_status !== "ready" || !video.storage_path?.includes("/merged/")) {
    return json(req, { error: "Video final tidak ditemukan, belum siap, atau bukan milik akun ini." }, 404);
  }

  const { data: tokenRow, error: tokenError } = await admin.from("tiktok_oauth_tokens")
    .select("user_id,account_id,access_token_enc,access_expires_at,granted_scopes")
    .eq("user_id", auth.user.id).eq("account_id", account_id).maybeSingle();
  if (tokenError || !tokenRow) return json(req, { error: "Akun TikTok belum terhubung." }, 404);
  const requiredScope = mode === "direct" ? "video.publish" : "video.upload";
  const scopes: string[] = Array.isArray(tokenRow.granted_scopes) ? tokenRow.granted_scopes : [];
  if (!scopes.includes(requiredScope)) {
    return json(req, { error: `Izin ${requiredScope} belum diberikan oleh TikTok. Ajukan izin ini di Developer Portal, lalu hubungkan ulang akun TikTok.`, required_scope: requiredScope, granted_scopes: scopes }, 403);
  }
  if (tokenRow.access_expires_at && new Date(tokenRow.access_expires_at).getTime() <= Date.now() + 30000) {
    return json(req, { error: "Access token kedaluwarsa. Perbarui koneksi TikTok terlebih dahulu." }, 409);
  }

  if (queue_id) {
    const { data: queue, error: queueError } = await admin.from("publishing_queue").select("id")
      .eq("id", queue_id).eq("user_id", auth.user.id).eq("account_id", account_id).eq("video_id", video_id).maybeSingle();
    if (queueError || !queue) return json(req, { error: "Antrean publikasi tidak cocok dengan video dan akun ini." }, 404);
  }

  const { data: script, error: scriptError } = await admin.from("video_scripts")
    .select("caption").eq("id", video.script_id).eq("user_id", auth.user.id).maybeSingle();
  if (scriptError) return json(req, { error: "Caption video tidak dapat dibaca." }, 500);
  const title = String(caption ?? script?.caption ?? "").trim().slice(0, 2200);
  if (mode === "direct" && !title) return json(req, { error: "Isi caption sebelum menerbitkan video." }, 400);

  try {
    const accessToken = await decryptToken(tokenRow.access_token_enc);
    let selectedPrivacy = privacy_level || "";
    let creatorData: Record<string, unknown> | null = null;
    if (mode === "direct") {
      if (body.music_consent !== true) return json(req, { error: "Persetujuan Music Usage Confirmation wajib diberikan sebelum posting." }, 400);
      if (typeof body.allow_comment !== "boolean" || typeof body.allow_duet !== "boolean" || typeof body.allow_stitch !== "boolean") {
        return json(req, { error: "Pilihan komentar, Duet, dan Stitch harus ditentukan secara eksplisit." }, 400);
      }
      if (typeof body.brand_content_toggle !== "boolean" || typeof body.brand_organic_toggle !== "boolean") {
        return json(req, { error: "Pengungkapan konten komersial harus ditentukan." }, 400);
      }
      if ((body.brand_content_toggle || body.brand_organic_toggle) && !body.brand_content_toggle && !body.brand_organic_toggle) {
        return json(req, { error: "Pilih jenis pengungkapan konten komersial." }, 400);
      }
      if (body.brand_content_toggle && selectedPrivacy === "SELF_ONLY") {
        return json(req, { error: "Konten bermerek pihak ketiga tidak dapat dipublikasikan dengan privasi Hanya saya." }, 400);
      }
      const creatorRes = await fetch("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json; charset=UTF-8" },
      });
      const creatorJson = await creatorRes.json();
      if (!creatorRes.ok || creatorJson?.error?.code !== "ok") {
        return json(req, { error: creatorJson?.error?.message || "Informasi kreator TikTok gagal dibaca.", provider_code: creatorJson?.error?.code || "creator_info_failed", log_id: creatorJson?.error?.log_id || null }, 502);
      }
      creatorData = creatorJson.data || {};
      const options: string[] = Array.isArray(creatorData.privacy_level_options) ? creatorData.privacy_level_options as string[] : [];
      if (!selectedPrivacy || !options.includes(selectedPrivacy)) {
        return json(req, { error: "Pilih privasi yang tersedia pada akun TikTok. Pilihan tidak boleh diisi otomatis.", privacy_level_options: options }, 400);
      }
      const maxDuration = Number(creatorData.max_video_post_duration_sec || 0);
      if (maxDuration > 0 && Number(video.duration_seconds || 0) > maxDuration) {
        return json(req, { error: `Durasi video melewati batas akun TikTok (${maxDuration} detik).`, max_video_post_duration_sec: maxDuration }, 400);
      }
      if (body.allow_comment && creatorData.comment_disabled === true) return json(req, { error: "Komentar dinonaktifkan pada pengaturan akun TikTok." }, 400);
      if (body.allow_duet && creatorData.duet_disabled === true) return json(req, { error: "Duet dinonaktifkan pada pengaturan akun TikTok." }, 400);
      if (body.allow_stitch && creatorData.stitch_disabled === true) return json(req, { error: "Stitch dinonaktifkan pada pengaturan akun TikTok." }, 400);
    }

    const { data: file, error: fileError } = await admin.storage.from("tiktok-videos").download(video.storage_path);
    if (fileError || !file) return json(req, { error: "File video tidak dapat diambil dari penyimpanan." }, 502);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const size = bytes.byteLength;
    if (!size || size > 256 * 1024 * 1024) return json(req, { error: "Ukuran video kosong atau melebihi batas aman 256 MB." }, 413);

    const chunkSize = size <= 64 * 1024 * 1024 ? size : 64 * 1024 * 1024;
    const totalChunkCount = Math.floor(size / chunkSize);
    const endpoint = mode === "direct"
      ? "https://open.tiktokapis.com/v2/post/publish/video/init/"
      : "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/";
    const sourceInfo = { source: "FILE_UPLOAD", video_size: size, chunk_size: chunkSize, total_chunk_count: totalChunkCount };
    const postInfo = mode === "direct" ? {
      title,
      privacy_level: selectedPrivacy,
      disable_duet: !body.allow_duet,
      disable_stitch: !body.allow_stitch,
      disable_comment: !body.allow_comment,
      brand_content_toggle: body.brand_content_toggle === true,
      brand_organic_toggle: body.brand_organic_toggle === true,
    } : undefined;
    const initBody = mode === "direct" ? { post_info: postInfo, source_info: sourceInfo } : { source_info: sourceInfo };
    const initRes = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify(initBody),
    });
    const initJson = await initRes.json();
    if (!initRes.ok || initJson?.error?.code !== "ok" || !initJson?.data?.upload_url || !initJson?.data?.publish_id) {
      const providerCode = initJson?.error?.code || "publish_init_failed";
      return json(req, { error: initJson?.error?.message || "TikTok gagal memulai proses publikasi.", provider_code: providerCode, required_scope: requiredScope }, initRes.status === 401 ? 401 : 502);
    }

    const uploadUrl = String(initJson.data.upload_url);
    for (let index = 0; index < totalChunkCount; index++) {
      const start = index * chunkSize;
      const endExclusive = index === totalChunkCount - 1 ? size : start + chunkSize;
      const chunk = bytes.slice(start, endExclusive);
      const end = endExclusive - 1;
      const uploadRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": "video/mp4",
          "Content-Length": String(chunk.byteLength),
          "Content-Range": `bytes ${start}-${end}/${size}`,
        },
        body: chunk,
      });
      if (![201, 206].includes(uploadRes.status)) {
        const providerText = await uploadRes.text().catch(() => "");
        if (queue_id) await admin.from("publishing_queue").update({ queue_status: "failed", error_message: `TikTok upload gagal (${uploadRes.status}).`, updated_at: new Date().toISOString() }).eq("id", queue_id).eq("user_id", auth.user.id);
        return json(req, { error: "TikTok gagal menerima file video.", provider_status: uploadRes.status, provider_message: providerText.slice(0, 500) }, 502);
      }
    }

    if (queue_id) {
      await admin.from("publishing_queue").update({
        queue_status: "processing", approval_status: "approved", publish_mode: mode, platform_post_id: initJson.data.publish_id,
        error_message: null, updated_at: new Date().toISOString(),
      }).eq("id", queue_id).eq("user_id", auth.user.id);
    }
    return json(req, {
      ok: true, mode, publish_id: initJson.data.publish_id, status: "processing",
      message: mode === "direct" ? "Video terkirim ke TikTok untuk diproses. Periksa status publikasi sebelum menyatakan video sudah tayang." : "Video terkirim ke kotak masuk TikTok sebagai draft. Pengguna tetap perlu membuka TikTok untuk menyelesaikan dan menerbitkan draft.",
      privacy_level: mode === "direct" ? selectedPrivacy : undefined,
    });
  } catch (error) {
    console.error("TikTok publish error", error);
    return json(req, { error: error instanceof Error ? error.message : "Terjadi kesalahan saat mengirim video." }, 500);
  }
});