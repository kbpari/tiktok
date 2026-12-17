import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';

const source = resolve('node_modules/@ffmpeg/core/dist/umd');
const destination = resolve('public/ffmpeg');

if (!existsSync(source)) {
  throw new Error('Paket @ffmpeg/core tidak ditemukan setelah instalasi npm.');
}

mkdirSync(destination, { recursive: true });
copyFileSync(resolve(source, 'ffmpeg-core.js'), resolve(destination, 'ffmpeg-core.js'));

const wasm = readFileSync(resolve(source, 'ffmpeg-core.wasm'));
const compressed = gzipSync(wasm, { level: 9 });
writeFileSync(resolve(destination, 'ffmpeg-core.wasm.gz'), compressed);

if (compressed.length >= 25 * 1024 * 1024) {
  throw new Error('FFmpeg WASM hasil kompresi masih melebihi batas 25 MiB Cloudflare Pages.');
}

console.log(`FFmpeg core JS disalin; WASM dikompres dari ${(wasm.length / 1024 / 1024).toFixed(1)} MiB menjadi ${(compressed.length / 1024 / 1024).toFixed(1)} MiB.`);
