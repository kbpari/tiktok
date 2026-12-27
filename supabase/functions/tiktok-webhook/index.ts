import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const TIKTOK_CLIENT_KEY = Deno.env.get("TIKTOK_CLIENT_KEY") || "";
const TIKTOK_CLIENT_SECRET = Deno.env.get("TIKTOK_CLIENT_SECRET") || "";
const MAX_CLOCK_SKEW_SECONDS = 300;
const MAX_BODY_BYTES = 1024 * 1024;

const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifySignature(rawBody: string, header: string | null) {
  if (!header || !TIKTOK_CLIENT_SECRET) return false;
  const fields = new Map<string, string>();
  for (const part of header.split(",")) {
    const separator = part.indexOf("=");
    if (separator > 0) fields.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim());
  }
  const timestamp = fields.get("t") || "";
  const signature = (fields.get("s") || "").toLowerCase();
  if (!/^\d{10,13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature)) return false;
  const timestampSeconds = Number(timestamp.length > 10 ? Math.floor(Number(timestamp) / 1000) : timestamp);
  if (!Number.isSafeInteger(timestampSeconds) ||
      Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > MAX_CLOCK_SKEW_SECONDS) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(TIKTOK_CLIENT_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signedPayload = timestamp + "." + rawBody;
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload)));
  return constantTimeEqual(hex(digest), signature);
}

async function makeEventKey(payload: Record<string, unknown>, rawBody: string) {
  const stable = [
    payload.client_key || "",
    payload.event || "",
    payload.create_time || "",
    payload.user_openid || "",
    typeof payload.content === "string" ? payload.content : JSON.stringify(payload.content ?? {}),
  ].join("|");
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stable || rawBody)));
  return hex(bytes);
}

Deno.serve(async (req: Request) => {
  if (req.method === "GET") {
    return json({ ok: true, service: "KBDuit TikTok webhook receiver" });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !TIKTOK_CLIENT_KEY || !TIKTOK_CLIENT_SECRET) {
    console.error("Webhook receiver secrets are incomplete.");
    return json({ error: "Webhook receiver is not configured" }, 503);
  }

  const rawBody = await req.text();
  if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
    return json({ error: "Payload too large" }, 413);
  }
  if (!(await verifySignature(rawBody, req.headers.get("TikTok-Signature")))) {
    return json({ error: "Invalid webhook signature" }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  if (payload.client_key !== TIKTOK_CLIENT_KEY || typeof payload.event !== "string" ||
      !payload.event || !Number.isFinite(Number(payload.create_time))) {
    return json({ error: "Webhook payload does not match this app" }, 400);
  }

  let content: unknown = payload.content ?? {};
  if (typeof content === "string") {
    try { content = JSON.parse(content); } catch { content = { raw: content }; }
  }

  const eventKey = await makeEventKey(payload, rawBody);
  const { error } = await db.from("tiktok_webhook_events").insert({
    event_key: eventKey,
    client_key: String(payload.client_key),
    event_type: payload.event,
    user_openid: typeof payload.user_openid === "string" ? payload.user_openid : null,
    event_created_at: new Date(Number(payload.create_time) > 1e12 ? Number(payload.create_time) : Number(payload.create_time) * 1000).toISOString(),
    content,
    raw_payload: payload,
    request_log_id: req.headers.get("x-tt-logid"),
  });

  if (error && error.code !== "23505") {
    console.error("Failed to persist TikTok webhook event:", error.code);
    return json({ error: "Could not persist webhook event" }, 500);
  }

  // TikTok retries deliveries; duplicates are acknowledged after the first durable insert.
  return json({ ok: true, duplicate: error?.code === "23505" }, 200);
});
