import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLIENT_KEY = Deno.env.get("TIKTOK_CLIENT_KEY") || "";
const CLIENT_SECRET = Deno.env.get("TIKTOK_CLIENT_SECRET") || "";
const ENCRYPTION_KEY = Deno.env.get("TIKTOK_TOKEN_ENCRYPTION_KEY") || "";

const allowedOrigins = new Set([
  "https://kbduit.web.id",
  "https://www.kbduit.web.id",
  "https://kbtiktok.pages.dev",
]);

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

function b64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

async function getCryptoKey() {
  if (!ENCRYPTION_KEY) throw new Error("Konfigurasi enkripsi token belum tersedia.");
  const rawKey = fromB64(ENCRYPTION_KEY);
  if (rawKey.length !== 32) throw new Error("Konfigurasi enkripsi token tidak valid.");
  return await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function decryptToken(value: string, key: CryptoKey) {
  const [ivPart, cipherPart] = value.split(".");
  if (!ivPart || !cipherPart) throw new Error("Format token tersimpan tidak valid.");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(ivPart) },
    key,
    fromB64(cipherPart),
  );
  return new TextDecoder().decode(plain);
}

async function encryptToken(value: string, key: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(value),
  );
  return b64(iv) + "." + b64(new Uint8Array(encrypted));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json({ error: "Method tidak didukung." }, 405, req);

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\\s+/i, "");
  if (!jwt) return json({ error: "Sesi login tidak ditemukan." }, 401, req);

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: "Bearer " + jwt } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(jwt);
  if (authError || !authData.user) return json({ error: "Sesi login tidak valid. Silakan masuk ulang." }, 401, req);

  if (!CLIENT_KEY || !CLIENT_SECRET || !ENCRYPTION_KEY) {
    return json({ error: "Konfigurasi TikTok OAuth belum lengkap." }, 503, req);
  }

  let body: { account_id?: string };
  try { body = await req.json(); } catch { return json({ error: "Body JSON tidak valid." }, 400, req); }
  if (!body.account_id || !/^[0-9a-f-]{36}$/i.test(body.account_id)) {
    return json({ error: "Pilih akun TikTok yang valid." }, 400, req);
  }

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: tokenRow, error: readError } = await admin
    .from("tiktok_oauth_tokens")
    .select("id,user_id,account_id,provider_open_id,refresh_token_enc,refresh_expires_at,granted_scopes")
    .eq("user_id", authData.user.id)
    .eq("account_id", body.account_id)
    .maybeSingle();

  if (readError || !tokenRow) return json({ error: "Token koneksi tidak ditemukan untuk akun ini." }, 404, req);
  if (tokenRow.refresh_expires_at && new Date(tokenRow.refresh_expires_at).getTime() <= Date.now()) {
    return json({ error: "Refresh token sudah kedaluwarsa. Hubungkan ulang akun TikTok." }, 409, req);
  }

  try {
    const key = await getCryptoKey();
    const refreshToken = await decryptToken(tokenRow.refresh_token_enc, key);
    const form = new URLSearchParams({
      client_key: CLIENT_KEY,
      client_secret: CLIENT_SECRET,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    });
    const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
      body: form,
    });
    const payload = await response.json();
    const tokenData = payload?.data ?? payload;
    if (!response.ok || (payload?.error?.code && payload.error.code !== "ok") ||
        !tokenData?.access_token || !tokenData?.refresh_token || !tokenData?.open_id) {
      const code = payload?.error?.code || payload?.error || "refresh_failed";
      console.error("TikTok refresh failed", code, response.status);
      const invalid = String(code).includes("invalid") || String(payload?.error_description || "").toLowerCase().includes("invalid");
      return json({
        error: invalid
          ? "TikTok menolak refresh token. Hubungkan ulang akun TikTok."
          : "TikTok belum berhasil memperbarui token. Coba lagi nanti.",
        reconnect_required: invalid,
      }, invalid ? 409 : 502, req);
    }
    if (tokenData.open_id !== tokenRow.provider_open_id) {
      console.error("TikTok refresh open_id mismatch");
      return json({ error: "Identitas akun dari TikTok tidak cocok. Token tidak diubah." }, 409, req);
    }

    const accessEncrypted = await encryptToken(tokenData.access_token, key);
    const refreshEncrypted = await encryptToken(tokenData.refresh_token, key);
    const now = Date.now();
    const accessExpiresAt = new Date(now + Number(tokenData.expires_in || 0) * 1000).toISOString();
    const refreshExpiresAt = new Date(now + Number(tokenData.refresh_expires_in || 0) * 1000).toISOString();
    const scopes = typeof tokenData.scope === "string"
      ? tokenData.scope.split(",").filter(Boolean)
      : tokenRow.granted_scopes;

    const { error: updateError } = await admin.from("tiktok_oauth_tokens")
      .update({
        access_token_enc: accessEncrypted,
        refresh_token_enc: refreshEncrypted,
        access_expires_at: accessExpiresAt,
        refresh_expires_at: refreshExpiresAt,
        granted_scopes: scopes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", tokenRow.id)
      .eq("user_id", authData.user.id);
    if (updateError) {
      console.error("Token refresh persistence failed", updateError.message);
      return json({ error: "Token baru diterima, tetapi gagal disimpan. Jangan jalankan refresh ulang sebelum diperiksa admin." }, 500, req);
    }

    return json({
      ok: true,
      access_expires_at: accessExpiresAt,
      refresh_expires_at: refreshExpiresAt,
      granted_scopes: scopes,
      message: "Koneksi TikTok berhasil diperbarui.",
    }, 200, req);
  } catch (error) {
    console.error("TikTok token refresh error", error instanceof Error ? error.message : "unknown");
    return json({ error: "Terjadi kesalahan saat memperbarui koneksi TikTok." }, 500, req);
  }
});
