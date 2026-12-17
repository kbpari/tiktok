import http from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ffmpegPath from 'ffmpeg-static';

const port = Number(process.env.PORT || 3000);
const supabaseUrl = (process.env.SUPABASE_URL || '').replace(/\\/$/, '');
const supabaseKey = process.env.SUPABASE_ANON_KEY || '';
const allowedOrigins = new Set([
  ...(process.env.ALLOWED_ORIGIN || '').split(',').map(value => value.trim()).filter(Boolean),
  'https://kbduit.web.id',
  'https://kbtiktok.pages.dev'
]);
const isAllowedOrigin = origin => {
  if (!origin) return false;
  if (allowedOrigins.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === 'https:' &&
      (parsed.hostname === 'kbtiktok.pages.dev' || parsed.hostname.endsWith('.kbtiktok.pages.dev'));
  } catch {
    return false;
  }
};
const corsHeaders = origin => {
  const headers = { 'access-control-allow-methods':'GET, POST, OPTIONS', 'access-control-allow-headers':'content-type, authorization', 'vary':'Origin' };
  if (isAllowedOrigin(origin)) headers['access-control-allow-origin'] = origin;
  return headers;
};
const json = (res, status, body, origin) => {
  res.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', ...corsHeaders(origin) });
  res.end(JSON.stringify(body));
};
async function verifyUser(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\\s+/i, '');
  if (!token || !supabaseUrl || !supabaseKey) return false;
  const response = await fetch(supabaseUrl + '/auth/v1/user', {
    headers: { apikey:supabaseKey, authorization:'Bearer ' + token },
    signal:AbortSignal.timeout(10000)
  });
  return response.ok;
}
function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegPath, args, { stdio:['ignore','ignore','pipe'] });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk.toString(); if (stderr.length > 12000) stderr = stderr.slice(-12000); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(stderr.slice(-2500) || 'FFmpeg processing failed')));
  });
}
async function readLimited(response, maxBytes) {
  if (!response.ok) throw new Error('Gagal mengambil video sumber (' + response.status + ').');
  const declared = Number(response.headers.get('content-length') || 0);
  if (declared > maxBytes) throw new Error('Ukuran video sumber melebihi 50 MB.');
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > maxBytes) throw new Error('Ukuran video sumber melebihi 50 MB.');
  return data;
}
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders(req.headers.origin)); return res.end(); }
  const url = new URL(req.url || '/', 'http://localhost');
  if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, {ok:true,service:'tiktok-video-upscaler',version:'1.0.1',mode:'ffmpeg-lanczos'}, req.headers.origin);
  if (req.method === 'POST' && url.pathname === '/api/video/merge') {
    let dir;
    try {
      if (!(await verifyUser(req))) return json(res, 401, {error:'Sesi Supabase tidak valid. Silakan masuk ulang.'}, req.headers.origin);
      let raw = '';
      for await (const chunk of req) { raw += chunk; if (raw.length > 600000) throw new Error('Daftar sumber terlalu besar.'); }
      const urls = JSON.parse(raw || '{}').sourceUrls;
      if (!Array.isArray(urls) || urls.length < 2 || urls.length > 360) return json(res, 400, {error:'Jumlah bagian harus antara 2 dan 360 video.'}, req.headers.origin);
      if (urls.some(item => typeof item !== 'string' || !item.startsWith(supabaseUrl + '/storage/v1/'))) return json(res, 400, {error:'Ada URL video sumber yang tidak valid.'}, req.headers.origin);
      dir = await mkdtemp(path.join(os.tmpdir(), 'tiktok-merge-'));
      const listLines = [];
      let totalBytes = 0;
      for (let i = 0; i < urls.length; i++) {
        const response = await fetch(urls[i], {signal:AbortSignal.timeout(120000)});
        const data = await readLimited(response, 50 * 1024 * 1024);
        totalBytes += data.length;
        if (totalBytes > 500 * 1024 * 1024) throw new Error('Total semua klip melebihi 500 MB.');
        const filename = 'part-' + String(i + 1).padStart(4, '0') + '.mp4';
        await writeFile(path.join(dir, filename), data);
        listLines.push("file '" + filename + "'");
      }
      const listPath = path.join(dir, 'inputs.txt');
      const outputPath = path.join(dir, 'merged.mp4');
      await writeFile(listPath, listLines.join('\\n') + '\\n');
      await runFfmpeg(['-y','-f','concat','-safe','0','-i',listPath,'-map','0:v:0','-map','0:a?','-vf','scale=1080:1920:force_original_aspect_ratio=decrease:flags=lanczos,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1','-c:v','libx264','-preset','veryfast','-crf','27','-pix_fmt','yuv420p','-c:a','aac','-b:a','64k','-movflags','+faststart',outputPath]);
      const output = await readFile(outputPath);
      if (output.length > 50 * 1024 * 1024) throw new Error('Hasil gabungan melebihi batas penyimpanan 50 MB. Kompres klip atau kurangi durasi video.');
      res.writeHead(200, {'content-type':'video/mp4','content-length':output.length,'cache-control':'no-store',...corsHeaders(req.headers.origin),'x-video-processing':'ffmpeg-concat-lanczos','x-video-parts':String(urls.length)});
      return res.end(output);
    } catch (error) { return json(res, 422, {error:error.message || 'Penggabungan video gagal.'}, req.headers.origin); }
    finally { if (dir) await rm(dir,{recursive:true,force:true}).catch(()=>{}); }
  }
  if (req.method === 'POST' && url.pathname === '/api/video/upscale') {
    try {
      if (!(await verifyUser(req))) return json(res, 401, {error:'Sesi Supabase tidak valid. Silakan masuk ulang.'}, req.headers.origin);
      let raw = '';
      for await (const chunk of req) { raw += chunk.toString(); if (raw.length > 12000) throw new Error('Request terlalu besar.'); }
      const payload = JSON.parse(raw || '{}');
      if (typeof payload.sourceUrl !== 'string' || !payload.sourceUrl.startsWith(supabaseUrl + '/storage/v1/')) return json(res, 400, {error:'URL video sumber tidak valid.'}, req.headers.origin);
      const sourceResponse = await fetch(payload.sourceUrl, {signal:AbortSignal.timeout(60000)});
      const input = await readLimited(sourceResponse, 50 * 1024 * 1024);
      const dir = await mkdtemp(path.join(os.tmpdir(), 'tiktok-upscale-'));
      const inputPath = path.join(dir, 'input.mp4');
      const outputPath = path.join(dir, 'output.mp4');
      try {
        await writeFile(inputPath, input);
        await runFfmpeg(['-y','-i',inputPath,'-map','0:v:0','-map','0:a?','-vf','scale=1080:1920:flags=lanczos,setsar=1','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart',outputPath]);
        const output = await readFile(outputPath);
        if (output.length > 50 * 1024 * 1024) throw new Error('Hasil video melebihi batas penyimpanan 50 MB.');
        res.writeHead(200, {'content-type':'video/mp4','content-length':output.length,'cache-control':'no-store',
          ...corsHeaders(req.headers.origin),'x-video-processing':'ffmpeg-lanczos','x-output-width':'1080','x-output-height':'1920'});
        return res.end(output);
      } finally { await rm(dir,{recursive:true,force:true}); }
    } catch (error) { return json(res, 422, {error:error.message || 'Upscale gagal.'}, req.headers.origin); }
  }
  return json(res, 404, {error:'Not found'}, req.headers.origin);
});
server.listen(port, '0.0.0.0', () => console.log('TikTok video upscaler listening on ' + port));
