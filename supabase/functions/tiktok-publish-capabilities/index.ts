import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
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
    .select("granted_scopes,access_expires_at")
    .eq("user_id", auth.user.id).eq("account_id", body.account_id).maybeSingle();
  if (error || !tokenRow) return json(req, { error: "Akun TikTok belum terhubung." }, 404);
  const scopes: string[] = Array.isArray(tokenRow.granted_scopes) ? tokenRow.granted_scopes : [];
  const expired = !!tokenRow.access_expires_at && new Date(tokenRow.access_expires_at).getTime() <= Date.now() + 30000;
  return json(req, {
    ok: true,
    granted_scopes: scopes,
    access_token_expired: expired,
    capabilities: {
      direct_post: scopes.includes("video.publish") && !expired,
      draft_upload: scopes.includes("video.upload") && !expired,
      creator_info: scopes.includes("video.publish") && !expired,
    },
  });
});
