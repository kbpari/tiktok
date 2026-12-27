import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CLIENT_KEY = Deno.env.get("TIKTOK_CLIENT_KEY") || "";
const CLIENT_SECRET = Deno.env.get("TIKTOK_CLIENT_SECRET") || "";
const REDIRECT_URI = Deno.env.get("TIKTOK_REDIRECT_URI") || "";
const ENCRYPTION_KEY = Deno.env.get("TIKTOK_TOKEN_ENCRYPTION_KEY") || "";
// Enable only after the corresponding TikTok products/scopes are approved in Developer Portal.
const CONTENT_POSTING_ENABLED = Deno.env.get("TIKTOK_CONTENT_POSTING_ENABLED") === "true";
const VIDEO_MANAGE_ENABLED = Deno.env.get("TIKTOK_VIDEO_MANAGE_ENABLED") === "true";
const BASE_SCOPES = ["user.info.basic", "user.info.profile", "user.info.stats", "video.list"];
const CONTENT_POSTING_SCOPES = ["video.publish", "video.upload"];
const VIDEO_MANAGE_SCOPES = ["video.manage"];
const APP_URL = "https://kbduit.web.id/";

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

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function json(data: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...(req ? corsHeaders(req) : {}), "Content-Type": "application/json" },
  });
}

function b64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromB64(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

async function encryptToken(value: string) {
  if (!ENCRYPTION_KEY) throw new Error("TIKTOK_TOKEN_ENCRYPTION_KEY belum diatur.");
  const rawKey = fromB64(ENCRYPTION_KEY);
  if (rawKey.length !== 32) throw new Error("TIKTOK_TOKEN_ENCRYPTION_KEY harus berupa Base64 dari 32 byte acak.");
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return b64(iv) + "." + b64(new Uint8Array(encrypted));
}

function redirectResult(status: string, reason = "") {
  const url = new URL(APP_URL);
  url.searchParams.set("tiktok_oauth", status);
  if (reason) url.searchParams.set("reason", reason.slice(0, 180));
  return Response.redirect(url.toString(), 302);
}

async function start(req: Request) {
  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Sesi login tidak ditemukan." }, 401, req);

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: "Bearer " + jwt } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(jwt);
  if (authError || !authData.user) return json({ error: "Sesi login tidak valid. Silakan masuk ulang." }, 401, req);

  if (!CLIENT_KEY || !CLIENT_SECRET || !REDIRECT_URI || !ENCRYPTION_KEY) {
    return json({ error: "Konfigurasi OAuth belum lengkap. Admin perlu mengatur kredensial TikTok di Supabase Edge Function Secrets." }, 503, req);
  }

  const stateBytes = crypto.getRandomValues(new Uint8Array(32));
  const state = b64(stateBytes).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  const { error: stateError } = await admin.from("tiktok_oauth_states").insert({
    state,
    user_id: authData.user.id,
    expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  });
  if (stateError) return json({ error: "Tidak dapat memulai koneksi TikTok." }, 500, req);

  const authorize = new URL("https://www.tiktok.com/v2/auth/authorize/");
  authorize.searchParams.set("client_key", CLIENT_KEY);
  authorize.searchParams.set("response_type", "code");
  const requestedScopes = [
    ...BASE_SCOPES,
    ...(CONTENT_POSTING_ENABLED ? CONTENT_POSTING_SCOPES : []),
    ...(VIDEO_MANAGE_ENABLED ? VIDEO_MANAGE_SCOPES : []),
  ];
  authorize.searchParams.set("scope", requestedScopes.join(","));
  authorize.searchParams.set("redirect_uri", REDIRECT_URI);
  authorize.searchParams.set("state", state);
  return json({ authorize_url: authorize.toString() }, 200, req);
}

async function callback(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const providerError = url.searchParams.get("error_description") || url.searchParams.get("error") || "";
  if (providerError) return redirectResult("error", "Persetujuan TikTok tidak diselesaikan.");
  if (!code || !state || !CLIENT_KEY || !CLIENT_SECRET || !REDIRECT_URI || !ENCRYPTION_KEY) {
    return redirectResult("error", "Parameter callback atau konfigurasi OAuth tidak lengkap.");
  }

  const { data: stateRow, error: stateError } = await admin
    .from("tiktok_oauth_states")
    .delete()
    .eq("state", state)
    .gt("expires_at", new Date().toISOString())
    .select("user_id")
    .maybeSingle();
  if (stateError || !stateRow?.user_id) return redirectResult("error", "State OAuth tidak valid atau sudah kedaluwarsa.");

  const form = new URLSearchParams({
    client_key: CLIENT_KEY,
    client_secret: CLIENT_SECRET,
    code,
    grant_type: "authorization_code",
    redirect_uri: REDIRECT_URI,
  });
  const tokenResponse = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "Cache-Control": "no-cache" },
    body: form,
  });
  const tokenJson = await tokenResponse.json();
  const tokenData = tokenJson?.data ?? tokenJson;
  if (!tokenResponse.ok || tokenJson?.error?.code && tokenJson.error.code !== "ok" || !tokenData?.access_token || !tokenData?.refresh_token || !tokenData?.open_id) {
    console.error("TikTok token exchange failed", tokenJson?.error?.code || tokenResponse.status);
    return redirectResult("error", "TikTok gagal memberikan token. Periksa konfigurasi aplikasi developer.");
  }

  const infoResponse = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url", {
    headers: { Authorization: "Bearer " + tokenData.access_token },
  });
  const infoJson = await infoResponse.json();
  const profile = infoJson?.data?.user;
  if (!infoResponse.ok || !profile?.open_id) {
    console.error("TikTok profile request failed", infoJson?.error?.code || infoResponse.status);
    console.error("TikTok username profile request failed", infoJson?.error?.code || infoResponse.status);
    return redirectResult("error", "Data dasar profil TikTok belum berhasil dibaca.");
  }

  const openId = profile.open_id;
  const accessEncrypted = await encryptToken(tokenData.access_token);
  const refreshEncrypted = await encryptToken(tokenData.refresh_token);
  const { data: existing } = await admin.from("tiktok_oauth_tokens")
    .select("id,user_id,account_id")
    .eq("provider_open_id", openId)
    .maybeSingle();
  if (existing && existing.user_id !== stateRow.user_id) {
    return redirectResult("error", "Akun TikTok ini sudah terhubung ke pengguna dashboard lain.");
  }

  const displayName = profile.display_name || "TikTok Creator";
  const handle = profile.username ? String(profile.username).replace(/^@/, "") : `tiktok_${openId.slice(0, 8)}`;
  let accountId = existing?.account_id;
  if (accountId) {
    const { error: accountError } = await admin.from("tiktok_accounts").update({
      handle,
      display_name: displayName,
      ...(Number.isFinite(Number(profile.follower_count)) ? { followers_count: Number(profile.follower_count), last_metrics_at: new Date().toISOString() } : {}),
      account_status: "active",
      connection_status: "connected",
      updated_at: new Date().toISOString(),
    }).eq("id", accountId).eq("user_id", stateRow.user_id);
    if (accountError) return redirectResult("error", "Profil terhubung, tetapi data akun dashboard gagal diperbarui.");
  } else {
    const { data: account, error: accountError } = await admin.from("tiktok_accounts").insert({
      user_id: stateRow.user_id,
      handle,
      display_name: displayName,
      followers_count: Number.isFinite(Number(profile.follower_count)) ? Number(profile.follower_count) : 0,
      target_followers: 600,
      last_metrics_at: Number.isFinite(Number(profile.follower_count)) ? new Date().toISOString() : null,
      account_status: "active",
      connection_status: "connected",
      notes: profile.username ? "Terhubung melalui TikTok Login Kit. Username TikTok berhasil dibaca." : "Terhubung dengan izin dasar user.info.basic. Username asli dan statistik menunggu persetujuan scope tambahan TikTok.",
    }).select("id").single();
    if (accountError || !account) {
      console.error("Account insert failed", accountError?.message);
      return redirectResult("error", "Profil berhasil dibaca, tetapi gagal membuat data akun dashboard.");
    }
    accountId = account.id;
  }

  const tokenPayload = {
    user_id: stateRow.user_id,
    account_id: accountId,
    provider_open_id: openId,
    access_token_enc: accessEncrypted,
    refresh_token_enc: refreshEncrypted,
    access_expires_at: new Date(Date.now() + Number(tokenData.expires_in || 86400) * 1000).toISOString(),
    refresh_expires_at: new Date(Date.now() + Number(tokenData.refresh_expires_in || 31536000) * 1000).toISOString(),
    granted_scopes: String(tokenData.scope || "").split(",").filter(Boolean),
    updated_at: new Date().toISOString(),
  };
  const { error: saveError } = await admin.from("tiktok_oauth_tokens").upsert(tokenPayload, { onConflict: "provider_open_id" });
  if (saveError) {
    console.error("Encrypted token save failed", saveError.message);
    return redirectResult("error", "Token berhasil diterima tetapi gagal disimpan secara aman.");
  }

  if (Number.isFinite(Number(profile.follower_count))) {
    const recordedAt = new Date().toISOString();
    const followers = Number(profile.follower_count);
    const { data: accountRow } = await admin.from("tiktok_accounts")
      .select("target_followers")
      .eq("id", accountId)
      .eq("user_id", stateRow.user_id)
      .maybeSingle();
    const { error: metricError } = await admin.from("account_metrics").insert({
      user_id: stateRow.user_id,
      account_id: accountId,
      followers_count: followers,
      following_count: Number.isFinite(Number(profile.following_count)) ? Number(profile.following_count) : null,
      likes_count: Number.isFinite(Number(profile.likes_count)) ? Number(profile.likes_count) : null,
      video_count: Number.isFinite(Number(profile.video_count)) ? Number(profile.video_count) : null,
      recorded_at: recordedAt,
    });
    if (metricError) console.error("TikTok metrics history insert failed", metricError.message);
    const { error: growthError } = await admin.from("growth_history").insert({
      user_id: stateRow.user_id,
      account_id: accountId,
      followers_count: followers,
      target_followers: accountRow?.target_followers || 600,
      source: "tiktok_api",
      captured_at: recordedAt,
    });
    if (growthError) console.error("TikTok growth history insert failed", growthError.message);
  }

  return redirectResult("success");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.has("code")) return await callback(req);
  if (req.method === "GET" && url.searchParams.has("error")) return await callback(req);
  if (req.method !== "POST") return json({ error: "Method tidak didukung." }, 405, req);
  let body: { action?: string };
  try { body = await req.json(); } catch { return json({ error: "Body JSON tidak valid." }, 400, req); }
  if (body.action !== "start") return json({ error: "Aksi tidak dikenal." }, 400, req);
  return await start(req);
});