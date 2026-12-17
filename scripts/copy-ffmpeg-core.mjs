import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const source = resolve('node_modules/@ffmpeg/core/dist/umd');
const destination = resolve('public/ffmpeg');

if (!existsSync(source)) {
  throw new Error('Paket @ffmpeg/core tidak ditemukan setelah instalasi npm.');
}

mkdirSync(destination, { recursive: true });
cpSync(source, destination, { recursive: true });
console.log('FFmpeg core berhasil disalin ke public/ffmpeg.');
