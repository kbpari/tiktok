import http from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';

const port = Number(process.env.PORT || 3000);
const apiToken = process.env.WORKER_API_TOKEN || '';
const videoApiUrl = process.env.VIDEO_API_URL || '';
const videoApiKey = process.env.VIDEO_API_KEY || '';
const comfyUrl = process.env.COMFYUI_URL || '';

const json = (res, status, body) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': process.env.ALLOWED_ORIGIN || 'null',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
  });
  res.end(JSON.stringify(body));
};

const authorized = (req) => {
  if (!apiToken) return false;
  const supplied = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const a = Buffer.from(supplied);
  const b = Buffer.from(apiToken);
  return a.length === b.length && timingSafeEqual(a, b);
};

const readBody = (req) => new Promise((resolve, reject) => {
  let raw = '';
  req.on('data', (chunk) => {
    raw += chunk;
    if (raw.length > 1_000_000) {
      reject(new Error('Request body too large'));
      req.destroy();
    }
  });
  req.on('end', () => {
    try { resolve(raw ? JSON.parse(raw) : {}); }
    catch { reject(new Error('Invalid JSON body')); }
  });
  req.on('error', reject);
});

const providerStatus = () => ({
  cloudApi: Boolean(videoApiUrl && videoApiKey),
  localComfyUI: Boolean(comfyUrl),
  activeProvider: videoApiUrl && videoApiKey ? 'http-api' : comfyUrl ? 'comfyui' : 'not-configured',
  note: 'A provider must be configured before video generation is available.',
});

async function createVideoJob(payload) {
  if (videoApiUrl && videoApiKey) {
    const response = await fetch(new URL('/jobs', videoApiUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${videoApiKey}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Video API returned ${response.status}`);
    return { provider: 'http-api', providerJob: data };
  }
  if (comfyUrl) {
    if (!payload.workflow || typeof payload.workflow !== 'object') {
      throw new Error('ComfyUI requires a workflow object in this V1 gateway.');
    }
    const response = await fetch(new URL('/prompt', comfyUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: payload.workflow, client_id: randomUUID() }),
      signal: AbortSignal.timeout(30_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.prompt_id) throw new Error(data.error || 'ComfyUI did not accept the workflow');
    return { provider: 'comfyui', providerJob: data };
  }
  const error = new Error('No video provider configured. Set VIDEO_API_URL + VIDEO_API_KEY, or COMFYUI_URL.');
  error.statusCode = 503;
  throw error;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return json(res, 204, {});
  const url = new URL(req.url || '/', 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/health') {
    return json(res, 200, { ok: true, service: 'tiktok-growth-manager-worker', version: '0.2.0' });
  }
  if (req.method === 'GET' && url.pathname === '/api/providers') {
    return json(res, 200, providerStatus());
  }
  if (url.pathname.startsWith('/api/')) {
    if (!authorized(req)) return json(res, 401, { error: 'Unauthorized' });
  }
  if (req.method === 'POST' && url.pathname === '/api/video/jobs') {
    try {
      const payload = await readBody(req);
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        return json(res, 400, { error: 'Expected a JSON object' });
      }
      if (typeof payload.prompt !== 'string' || payload.prompt.trim().length < 8) {
        return json(res, 400, { error: 'prompt must contain at least 8 characters' });
      }
      const result = await createVideoJob(payload);
      return json(res, 202, { id: randomUUID(), status: 'submitted', ...result });
    } catch (error) {
      return json(res, error.statusCode || 502, { error: error.message || 'Video job failed' });
    }
  }
  return json(res, 404, { error: 'Not found' });
});

server.listen(port, '0.0.0.0', () => console.log(`TikTok Growth Manager worker listening on ${port}`));
