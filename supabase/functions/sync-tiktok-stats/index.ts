import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ENCRYPTION_KEY = Deno.env.get("TIKTOK_TOKEN_ENCRYPTION_KEY") || "";
const allowedOrigins = new Set(["https://kbduit.web.id", "https://www.kbduit.web.id", "https://kbtiktok.pages.dev"]);

function corsHeaders(req: Request) {
  const origin = req.headers.get("Origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
function json(data: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...(req ? corsHeaders(req) : {}), "Content-Type": "application/json" },
  });
}
function fromB64(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
async function decryptToken(value: string) {
  if (!ENCRYPTION_KEY) throw new Error("Konfigurasi enkripsi token belum tersedia.");
  const rawKey = fromB64(ENCRYPTION_KEY);
  if (rawKey.length !== 32) throw new Error("Konfigurasi enkripsi token tidak valid.");
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["decrypt"]);
  const [ivPart, cipherPart] = value.split(".");
  if (!ivPart || !cipherPart) throw new Error("Format token tersimpan tidak valid.");
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivPart) }, key, fromB64(cipherPart));
  return new TextDecoder().decode(plain);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json({ error: "Method tidak didukung." }, 405, req);

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Sesi login tidak ditemukan." }, 401, req);

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: "Bearer " + jwt } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(jwt);
  if (authError || !authData.user) return json({ error: "Sesi login tidak valid. Silakan masuk ulang." }, 401, req);

  let body: { account_id?: string };
  try { body = await req.json(); } catch { return json({ error: "Body JSON tidak valid." }, 400, req); }
  if (!body.account_id || !/^[0-9a-f-]{36}$/i.test(body.account_id)) {
    return json({ error: "Pilih akun TikTok yang valid." }, 400, req);
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: tokenRow, error: readError } = await admin.from("tiktok_oauth_tokens")
    .select("id,user_id,account_id,provider_open_id,access_token_enc,access_expires_at,granted_scopes")
    .eq("user_id", authData.user.id).eq("account_id", body.account_id).maybeSingle();
  if (readError || !tokenRow) return json({ error: "Token TikTok tidak ditemukan untuk akun ini." }, 404, req);
  if (tokenRow.access_expires_at && new Date(tokenRow.access_expires_at).getTime() <= Date.now() + 30000) {
    return json({ error: "Access token hampir atau sudah kedaluwarsa. Klik Perbarui koneksi terlebih dahulu." }, 409, req);
  }

  try {
    const { data: accountRow, error: accountReadError } = await admin.from("tiktok_accounts")
      .select("id,target_followers").eq("id", body.account_id).eq("user_id", authData.user.id).maybeSingle();
    if (accountReadError || !accountRow) return json({ error: "Akun dashboard tidak ditemukan untuk pengguna ini." }, 404, req);
    const scopes: string[] = Array.isArray(tokenRow.granted_scopes) ? tokenRow.granted_scopes : [];
    const fields = ["open_id", "display_name", "avatar_url"];
    if (scopes.includes("user.info.profile")) fields.push("username", "bio_description", "profile_deep_link", "is_verified");
    if (scopes.includes("user.info.stats")) fields.push("follower_count", "following_count", "likes_count", "video_count");

    const accessToken = await decryptToken(tokenRow.access_token_enc);
    const url = new URL("https://open.tiktokapis.com/v2/user/info/");
    url.searchParams.set("fields", fields.join(","));
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: { Authorization: "Bearer " + accessToken, "Cache-Control": "no-cache" },
    });
    const payload = await response.json();
    const providerError = payload?.error;
    const profile = payload?.data?.user;
    if (!response.ok || (providerError?.code && providerError.code !== "ok") || !profile?.open_id) {
      const code = String(providerError?.code || "request_failed");
      console.error("TikTok user info failed", code, response.status);
      return json({
        error: code === "scope_not_authorized"
          ? "TikTok belum memberikan izin untuk sebagian data profil. Periksa izin aplikasi dan hubungkan ulang jika izin sudah disetujui."
          : "TikTok belum berhasil mengirim data profil. Coba perbarui koneksi lalu sinkronkan lagi.",
        provider_code: code,
        granted_scopes: scopes,
      }, response.status === 401 ? 401 : 502, req);
    }
    if (profile.open_id !== tokenRow.provider_open_id) {
      return json({ error: "Identitas akun dari TikTok tidak cocok. Data tidak disimpan." }, 409, req);
    }

    const now = new Date().toISOString();
    const accountUpdate: Record<string, unknown> = { display_name: profile.display_name || null, updated_at: now };
    if (profile.username) accountUpdate.handle = String(profile.username).replace(/^@/, "");
    if (typeof profile.bio_description === "string") accountUpdate.bio = profile.bio_description;
    const hasStats = Number.isFinite(Number(profile.follower_count)) && profile.follower_count !== undefined;
    if (hasStats) {
      accountUpdate.followers_count = Number(profile.follower_count);
      accountUpdate.last_metrics_at = now;
    }
    const { error: accountError } = await admin.from("tiktok_accounts").update(accountUpdate)
      .eq("id", body.account_id).eq("user_id", authData.user.id);
    if (accountError) {
      console.error("TikTok account profile save failed", accountError.message);
      return json({ error: "Profil berhasil dibaca tetapi gagal disimpan ke dashboard." }, 500, req);
    }

    if (hasStats) {
      const metric = {
        user_id: authData.user.id,
        account_id: body.account_id,
        followers_count: Number(profile.follower_count),
        following_count: Number.isFinite(Number(profile.following_count)) ? Number(profile.following_count) : null,
        likes_count: Number.isFinite(Number(profile.likes_count)) ? Number(profile.likes_count) : null,
        video_count: Number.isFinite(Number(profile.video_count)) ? Number(profile.video_count) : null,
        recorded_at: now,
      };
      const { error: metricError } = await admin.from("account_metrics").insert(metric);
      if (metricError) {
        console.error("TikTok metrics insert failed", metricError.message);
        return json({ error: "Profil tersinkron, tetapi penyimpanan statistik gagal." }, 500, req);
      }
      const { error: historyError } = await admin.from("growth_history").insert({
        user_id: authData.user.id,
        account_id: body.account_id,
        followers_count: Number(profile.follower_count),
        target_followers: Number(accountRow.target_followers || 600),
        source: "official_api",
        captured_at: now,
      });
      if (historyError) console.error("TikTok growth history insert failed", historyError.message);
    }

    let videos: Record<string, unknown>[] = [];
    let videosSynced = false;
    let videoError: string | null = null;
    if (scopes.includes("video.list")) {
      const videoUrl = new URL("https://open.tiktokapis.com/v2/video/list/");
      videoUrl.searchParams.set("fields", "id,title,video_description,duration,cover_image_url,share_url,embed_link,create_time");
      const videoResponse = await fetch(videoUrl.toString(), {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json", "Cache-Control": "no-cache" },
        body: JSON.stringify({ max_count: 20 }),
      });
      const videoPayload = await videoResponse.json();
      const videoProviderError = videoPayload?.error;
      if (videoResponse.ok && (!videoProviderError?.code || videoProviderError.code === "ok")) {
        videos = Array.isArray(videoPayload?.data?.videos) ? videoPayload.data.videos : [];
        videosSynced = true;
      } else {
        videoError = String(videoProviderError?.code || "video_list_failed");
        console.error("TikTok video list failed", videoError, videoResponse.status);
      }
    }

    const message = [
      "Profil TikTok berhasil disinkronkan.",
      hasStats ? "Statistik berhasil diperbarui." : "Statistik belum tersedia pada token ini.",
      videosSynced ? videos.length + " video publik berhasil dimuat." : scopes.includes("video.list") ? "Daftar video gagal dimuat." : "Izin video.list belum diberikan pada token.",
    ].join(" ");
    await admin.from("activity_logs").insert({
      user_id: authData.user.id,
      account_id: body.account_id,
      event_type: hasStats ? "tiktok_stats_synced" : "tiktok_profile_synced",
      message,
      metadata: { granted_scopes: scopes, stats_available: hasStats, videos_synced: videosSynced, videos_count: videos.length },
    });

    return json({
      ok: true,
      profile_synced: true,
      stats_synced: hasStats,
      display_name: profile.display_name || null,
      username: profile.username || null,
      bio_description: profile.bio_description || null,
      profile_deep_link: profile.profile_deep_link || null,
      is_verified: typeof profile.is_verified === "boolean" ? profile.is_verified : null,
      followers_count: hasStats ? Number(profile.follower_count) : null,
      following_count: hasStats && profile.following_count !== undefined ? Number(profile.following_count) : null,
      likes_count: hasStats && profile.likes_count !== undefined ? Number(profile.likes_count) : null,
      video_count: hasStats && profile.video_count !== undefined ? Number(profile.video_count) : null,
      videos_synced: videosSynced,
      videos,
      video_error: videoError,
      granted_scopes: scopes,
      missing_scopes: ["user.info.profile", "user.info.stats", "video.list"].filter(scope => !scopes.includes(scope)),
      message,
    }, 200, req);
  } catch (error) {
    console.error("TikTok profile sync error", error instanceof Error ? error.message : "unknown");
    return json({ error: "Terjadi kesalahan saat mengambil data TikTok." }, 500, req);
  }
});
