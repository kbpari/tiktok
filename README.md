# TikTok Growth Manager

Dashboard untuk mengelola beberapa akun TikTok, riset ide, naskah, video, jadwal, metrik pertumbuhan, dan kesiapan menuju program affiliate.

## Stack
- React + Vite (frontend)
- Supabase Auth + PostgreSQL + RLS
- Cloudflare Pages/Workers (hosting/API)
- GitHub Actions + FFmpeg (penggabungan video)
- Supabase Storage (upload dan penyimpanan video)

## Status V1
Fondasi database telah disiapkan. Frontend dan worker masih tahap awal. Hubungkan layanan melalui environment variables; jangan commit secret.

## Menjalankan frontend
`npm install`
`npm run dev`

## Environment
Salin `.env.example` ke `.env.local` dan isi nilai milik deployment Anda.

## Keamanan dan kepatuhan
- Gunakan OAuth dan API resmi TikTok sesuai akses yang disetujui.
- Jangan menyimpan access token dalam kolom teks biasa; `token_secret_ref` hanya referensi ke secret vault.
- RLS membatasi data berdasarkan pemilik.
- Direct Post memerlukan persetujuan eksplisit sesuai ketentuan TikTok dan akses aplikasi yang telah disetujui. Jika belum tersedia, gunakan alur draft/upload agar pemilik menyelesaikan publikasi di TikTok.
- Tidak ada bot follow/unfollow, pembelian followers, atau engagement palsu.
- Target 600 followers adalah target pemantauan, bukan jaminan kelayakan atau persetujuan affiliate.

## Deploy
- Frontend: Cloudflare Pages, build `npm run build`, output `dist`.
- API: Cloudflare Workers dari folder `cloudflare-worker`.
- Pengolahan video utama tidak membutuhkan Railway. Upload langsung ke Supabase Storage; penggabungan dijalankan melalui GitHub Actions.
- Isi secrets pada dashboard layanan, bukan di Git.
