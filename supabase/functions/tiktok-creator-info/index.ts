import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ENCRYPTION_KEY = Deno.env.get("TIKTOK_TOKEN_ENCRYPTION_KEY") || "";
const allowedOrigins = new Set(["https://kbduit.web.id", "https://www.kbduit.web.id", "https://kbtiktok.pages.dev"]);

function cors(req: Request) {
  const origin = req.headers.get("Origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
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

  let body: { account_id?: string };
  try { body = await req.json(); } catch { return json(req, { error: "Data permintaan tidak valid." }, 400); }
  if (!body.account_id) return json(req, { error: "Pilih akun TikTok terlebih dahulu." }, 400);

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: tokenRow, error } = await admin.from("tiktok_oauth_tokens")
    .select("access_token_enc,access_expires_at,granted_scopes")
    .eq("user_id", auth.user.id).eq("account_id", body.account_id).maybeSingle();
  if (error || !tokenRow) return json(req, { error: "Akun TikTok belum terhubung." }, 404);
  const scopes: string[] = Array.isArray(tokenRow.granted_scopes) ? tokenRow.granted_scopes : [];
  if (!scopes.includes("video.publish")) {
    return json(req, { error: "Izin video.publish belum diberikan. Hubungkan ulang akun setelah izin ini disetujui TikTok.", required_scope: "video.publish", granted_scopes: scopes }, 403);
  }
  if (tokenRow.access_expires_at && new Date(tokenRow.access_expires_at).getTime() <= Date.now() + 30000) {
    return json(req, { error: "Access token kedaluwarsa. Hubungkan ulang akun TikTok." }, 409);
  }

  try {
    const accessToken = await decryptToken(tokenRow.access_token_enc);
    const response = await fetch("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", {
      method: "POST",
      headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json; charset=UTF-8" },
    });
    const result = await response.json();
    if (!response.ok || result?.error?.code !== "ok") {
      return json(req, {
        error: result?.error?.message || "TikTok gagal memberikan informasi kreator.",
        provider_code: result?.error?.code || "creator_info_failed",
        log_id: result?.error?.log_id || null,
      }, response.status === 401 ? 401 : 502);
    }
    const data = result.data || {};
    return json(req, {
      ok: true,
      creator: {
        username: data.creator_username || "",
        nickname: data.creator_nickname || "",
        avatar_url: data.creator_avatar_url || "",
        privacy_level_options: Array.isArray(data.privacy_level_options) ? data.privacy_level_options : [],
        comment_disabled: data.comment_disabled === true,
        duet_disabled: data.duet_disabled === true,
        stitch_disabled: data.stitch_disabled === true,
        max_video_post_duration_sec: Number(data.max_video_post_duration_sec || 0),
      },
    });
  } catch (error) {
    console.error("TikTok creator info error", error);
    return json(req, { error: error instanceof Error ? error.message : "Gagal membaca informasi kreator." }, 500);
  }
});