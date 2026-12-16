export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    const path = new URL(request.url).pathname;
    if (path === "/health") return Response.json({ ok: true, service: "tiktok-growth-manager-api" }, { headers: cors });
    return Response.json({ error: "Not found" }, { status: 404, headers: cors });
  }
};
