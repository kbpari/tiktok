import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://kbduit.web.id",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Login diperlukan." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const githubToken = Deno.env.get("GITHUB_TOKEN");
  if (!githubToken) return json({ error: "Secret GITHUB_TOKEN belum dipasang di Supabase." }, 500);

  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return json({ error: "Sesi login tidak valid." }, 401);

  let jobId = "";
  try {
    ({ job_id: jobId } = await req.json());
    if (!jobId) return json({ error: "job_id wajib diisi." }, 400);
    const admin = createClient(supabaseUrl, serviceKey);
    const { data: job, error: jobError } = await admin.from("merge_video_jobs")
      .select("id,user_id,status,input_paths").eq("id", jobId).eq("user_id", user.id).single();
    if (jobError || !job) return json({ error: "Job tidak ditemukan atau bukan milik pengguna ini." }, 404);
    if (job.status !== "queued") return json({ error: "Job sudah pernah diproses.", status: job.status }, 409);
    const expectedPrefix = `${user.id}/merge-input/${job.id}/`;
    if (!Array.isArray(job.input_paths) || job.input_paths.length < 1 || job.input_paths.length > 360 ||
        job.input_paths.some((path: string) => typeof path !== "string" || !path.startsWith(expectedPrefix) || path.includes(".."))) {
      return json({ error: "Daftar file video tidak valid atau bukan milik pengguna ini." }, 400);
    }
    const { error: lockError } = await admin.from("merge_video_jobs")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", jobId).eq("user_id", user.id).eq("status", "queued");
    if (lockError) return json({ error: "Gagal mengunci pekerjaan penggabungan." }, 500);

    const dispatch = await fetch("https://api.github.com/repos/kbpari/tiktok/actions/workflows/merge-videos.yml/dispatches", {
      method: "POST",
      headers: {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${githubToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref: "main", inputs: { job_id: jobId } }),
    });
    if (!dispatch.ok) {
      const detail = await dispatch.text();
      await admin.from("merge_video_jobs").update({ status: "failed", error_message: `GitHub dispatch HTTP ${dispatch.status}: ${detail.slice(0, 500)}`, updated_at: new Date().toISOString() }).eq("id", jobId);
      return json({ error: "GitHub Actions gagal dipanggil. Periksa token dan izin Actions.", detail: detail.slice(0, 300) }, 502);
    }
    return json({ ok: true, job_id: jobId, status: "queued" }, 202);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Permintaan tidak valid." }, 400);
  }
});
