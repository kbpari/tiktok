// Build fix: keep VideoStudio JSX structure validated before account setup.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { LayoutDashboard, Users, Lightbulb, Clapperboard, CalendarDays, TrendingUp, ShieldCheck, Settings, LogIn, Copy, UploadCloud, Video, ExternalLink, RefreshCw, UserPlus, ImagePlus } from 'lucide-react';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;

const nav = [
  ['Overview', LayoutDashboard], ['Account Manager', Users], ['Riset Ide', Lightbulb],
  ['AI Video Factory', Clapperboard], ['Buat Akun TikTok', UserPlus], ['Jadwal Konten', CalendarDays],
  ['Growth Monitor', TrendingUp], ['Kesehatan Akun', ShieldCheck], ['Pengaturan', Settings]
];

const clipSeconds = 10;
const durations = [30, 60, 90, 120, 180, 300, 600, 900, 1800, 3600];

function buildContentPack({ product, audience, benefit, style, duration, cta }) {
  const name = product.trim();
  const who = audience.trim() || 'Pengguna TikTok di Indonesia';
  const why = benefit.trim() || 'menampilkan topik dengan jelas dan memberi informasi yang bermanfaat';
  const action = cta.trim() || 'Ikuti akun ini untuk informasi berikutnya';
  const partCount = Math.ceil(duration / clipSeconds);
  const voiceoverParts = Array.from({ length: partCount }, (_, i) => i === 0 ? `Pernah penasaran tentang ${name}? Simak penjelasan berikut.` : i === partCount - 1 ? `Itulah hal penting tentang ${name}. ${action}` : `${name}: ${why}. Perhatikan detail dan contoh yang ditampilkan.`);
  const segments = Array.from({ length: partCount }, (_, i) => {
    const from = i * clipSeconds;
    const to = Math.min((i + 1) * clipSeconds, duration);
    const role = i === 0 ? 'PEMBUKA' : i === partCount - 1 ? 'PENUTUP' : 'ISI UTAMA';
    const purpose = i === 0 ? `Buat hook visual dan perkenalkan ${name}.` : i === partCount - 1 ? `Rangkum ${name} dan tampilkan ajakan: ${action}.` : `Kembangkan pembahasan ${name}: ${why}. Tampilkan contoh visual yang relevan.`;
    return { label: `BAGIAN ${i + 1} — ${role}`, time: `${from}–${to} detik`, purpose };
  });
  const flowPrompts = segments.map((part, i) => `Create ONE vertical 10-second TikTok clip, PART ${i + 1} OF ${partCount}. FORMAT: 9:16, target 1080x1920 or highest available. TOPIC: ${name}. AUDIENCE: ${who}. STYLE: ${style}. TIMELINE: ${part.time} of the final ${duration}-second video. ACTION: ${part.purpose} INDONESIAN VOICEOVER: ${voiceoverParts[i]} CONTINUITY: maintain the same people, wardrobe, environment, colors, lighting and camera style across all ${partCount} clips. Connect naturally to adjacent clips. No watermark, fake logos, garbled text, or invented product claims.`).join('\n\n---\n\n');
  const voiceover = voiceoverParts.join(' ');
  const storyboard = segments.map(part => `${part.time} | ${part.label}: ${part.purpose}`).join('\n');
  const caption = `Kenali ${name}! ${why}. ${action}.`;
  const safeProductTag = name.replace(/[^a-zA-Z0-9]/g, '');
  const hashtags = ['#TikTokIndonesia', '#InfoMenarik', '#KontenEdukasi', '#FYP', `#${safeProductTag}`]
    .filter(tag => tag.length > 1).join(' ');
  return { prompt: flowPrompts, voiceover, storyboard, caption, hashtags, partCount };
}

function formatDuration(seconds) { const mins = Math.floor(seconds / 60); const secs = seconds % 60; return mins ? `${mins} menit${secs ? ` ${secs} detik` : ''}` : `${secs} detik`; }

function VideoStudio({ session, accounts, notice, setNotice }) {
  const [product, setProduct] = React.useState('');
  const [audience, setAudience] = React.useState('Pengguna TikTok di Indonesia');
  const [benefit, setBenefit] = React.useState('');
  const [style, setStyle] = React.useState('Realistis, modern, sinematik, dan menarik');
  const [duration, setDuration] = React.useState(30);
  const [cta, setCta] = React.useState('Lihat detail produk sekarang');
  const [prompt, setPrompt] = React.useState('');
  const [flowPrompts, setFlowPrompts] = React.useState([]);
  const [voiceover, setVoiceover] = React.useState('');
  const [storyboard, setStoryboard] = React.useState('');
  const [hashtags, setHashtags] = React.useState('');
  const [caption, setCaption] = React.useState('');
  const [accountId, setAccountId] = React.useState('');
  const [file, setFile] = React.useState(null);
  const [preview, setPreview] = React.useState('');
  const [videos, setVideos] = React.useState([]);
  const [busy, setBusy] = React.useState(false);
  const [mergeFiles, setMergeFiles] = React.useState([]);
  const [mergeBusy, setMergeBusy] = React.useState(false);

  const loadVideos = React.useCallback(async () => {
    const { data, error } = await supabase.from('generated_videos')
      .select('id, account_id, script_id, storage_path, duration_seconds, created_at, video_scripts(title, caption, hashtags)')
      .order('created_at', { ascending: false }).limit(30);
    if (error) { setNotice(error.message); return; }
    const withUrls = await Promise.all((data || []).map(async item => {
      const { data: signed } = await supabase.storage.from('tiktok-videos').createSignedUrl(item.storage_path, 3600);
      return { ...item, signedUrl: signed?.signedUrl || '' };
    }));
    setVideos(withUrls);
  }, [setNotice]);

  React.useEffect(() => { loadVideos(); }, [loadVideos]);

  function generatePrompt() {
    if (!product.trim()) { setNotice('Isi nama produk atau topik terlebih dahulu.'); return; }
    const pack = buildContentPack({ product, audience, benefit, style, duration, cta });
    setFlowPrompts(pack.prompt.split('\n\n---\n\n'));
    setMergeFiles(Array(pack.partCount).fill(null));
    setPrompt(pack.prompt);
    setVoiceover(pack.voiceover);
    setStoryboard(pack.storyboard);
    setCaption(pack.caption);
    setHashtags(pack.hashtags);
    setNotice(`Paket konten berhasil disusun: ${pack.partCount} prompt Flow berdurasi 10 detik.`);
  }

  async function copyPrompt() {
    if (!prompt) return;
    try { await navigator.clipboard.writeText(prompt); setNotice('Semua prompt berhasil disalin.'); }
    catch { setNotice('Clipboard tidak tersedia. Pilih dan salin teks prompt secara manual.'); }
  }

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    setFile(selected);
    setPreview(selected ? URL.createObjectURL(selected) : '');
    if (selected && (selected.type !== 'video/mp4' || selected.size > 50 * 1024 * 1024)) {
      setNotice('File harus MP4 dan maksimal 50 MB.'); setFile(null); setPreview(''); event.target.value = '';
    } else if (selected) setNotice('');
  }

  async function uploadVideo(event) {
    event.preventDefault();
    if (!file) { setNotice('Pilih file MP4 terlebih dahulu.'); return; }
    if (!product.trim()) { setNotice('Isi nama produk atau topik terlebih dahulu.'); return; }
    setBusy(true); setNotice('');
    const userId = session.user.id;
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-');
    const path = `${userId}/${Date.now()}-${safeName}`;
    const tags = hashtags.split(/\\s+/).map(tag => tag.trim()).filter(tag => tag.startsWith('#'));
    const defaultCaption = caption.trim() || `${product.trim()} — ${cta.trim() || 'Lihat detailnya sekarang'}`;
    const savedScript = [ 'NASKAH NARASI:', voiceover, '', 'STORYBOARD:', storyboard, '', 'PROMPT GOOGLE FLOW:', prompt ].filter(Boolean).join('\n');
    let scriptId = null;
    try {
      const { data: script, error: scriptError } = await supabase.from('video_scripts').insert({
        user_id: userId, account_id: accountId || null, title: product.trim(),
        script_text: savedScript || `Video hasil Google Flow untuk: ${product.trim()}`,
        caption: defaultCaption, hashtags: tags, language: 'id', status: 'ready'
      }).select('id').single();
      if (scriptError) throw scriptError;
      scriptId = script.id;

      const originalPath = `${userId}/originals/${Date.now()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from('tiktok-videos').upload(originalPath, file, {
        contentType: 'video/mp4', cacheControl: '3600', upsert: false
      });
      if (uploadError) throw uploadError;

      setNotice('Video asli tersimpan. Sedang meningkatkan resolusi ke 1080 × 1920…');
      const { data: signedSource, error: signedError } = await supabase.storage.from('tiktok-videos').createSignedUrl(originalPath, 600);
      if (signedError || !signedSource?.signedUrl) throw signedError || new Error('Gagal membuat tautan video sementara.');
      const { data: authData } = await supabase.auth.getSession();
      const workerResponse = await fetch('https://video-worker-production-88b448b4.up.railway.app/api/video/upscale', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + authData.session.access_token },
        body: JSON.stringify({ sourceUrl: signedSource.signedUrl })
      });
      if (!workerResponse.ok) {
        const failure = await workerResponse.json().catch(() => ({}));
        throw new Error(failure.error || 'Proses peningkatan resolusi gagal.');
      }
      const enhancedBlob = await workerResponse.blob();
      const enhancedFile = new File([enhancedBlob], safeName.replace(/\.mp4$/i, '') + '-1080x1920.mp4', { type: 'video/mp4' });
      const enhancedPath = `${userId}/enhanced/${Date.now()}-${safeName}`;
      const { error: enhancedUploadError } = await supabase.storage.from('tiktok-videos').upload(enhancedPath, enhancedFile, {
        contentType: 'video/mp4', cacheControl: '3600', upsert: false
      });
      if (enhancedUploadError) throw enhancedUploadError;

      const { error: rowError } = await supabase.from('generated_videos').insert({
        user_id: userId, account_id: accountId || null, script_id: scriptId,
        storage_path: enhancedPath, render_status: 'ready', duration_seconds: duration,
        width: 1080, height: 1920, format: 'mp4'
      });
      if (rowError) {
        await supabase.storage.from('tiktok-videos').remove([path]);
        throw rowError;
      }
      setNotice('Video berhasil diproses ke 1080 × 1920 (upscale Lanczos), disimpan, dan siap ditinjau. Video belum dipublikasikan ke TikTok.');
      setFile(null); setPreview(''); event.target.reset();
      await loadVideos();
    } catch (error) {
      if (scriptId) await supabase.from('video_scripts').delete().eq('id', scriptId);
      setNotice(error.message || 'Upload gagal.');
    } finally { setBusy(false); }
  }

  async function mergeAndSave() {
    if (!flowPrompts.length || mergeFiles.length !== flowPrompts.length || mergeFiles.some(file => !file)) {
      setNotice('Lengkapi semua slot video sesuai jumlah bagian.'); return;
    }
    if (mergeFiles.some(file => file.type !== 'video/mp4' || file.size > 50 * 1024 * 1024)) {
      setNotice('Setiap bagian harus MP4 dan maksimal 50 MB.'); return;
    }
    const totalInputBytes = mergeFiles.reduce((sum, file) => sum + file.size, 0);
    if (totalInputBytes > 300 * 1024 * 1024) {
      setNotice('Total semua klip maksimal 300 MB agar proses browser tetap stabil.'); return;
    }
    setMergeBusy(true);
    let scriptId = null;
    let ffmpeg = null;
    let mergeStage = 'persiapan';
    try {
      setNotice('Memuat mesin penggabungan video di browser…');
      mergeStage = 'memuat pustaka FFmpeg';
      const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
        import('@ffmpeg/ffmpeg'),
        import('@ffmpeg/util')
      ]);
      mergeStage = 'memuat mesin FFmpeg dari CDN';
      const coreBases = [
        'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd',
        'https://unpkg.com/@ffmpeg/core@0.12.10/dist/umd'
      ];
      let coreLoadError = null;
      for (const coreBase of coreBases) {
        const candidate = new FFmpeg();
        candidate.on('progress', ({ progress }) => {
          const percent = Math.max(0, Math.min(100, Math.round(progress * 100)));
          setNotice('Menggabungkan video di komputer: ' + percent + '%');
        });
        try {
          const coreURL = await toBlobURL(coreBase + '/ffmpeg-core.js', 'text/javascript');
          const wasmURL = await toBlobURL(coreBase + '/ffmpeg-core.wasm', 'application/wasm');
          await candidate.load({ coreURL, wasmURL });
          ffmpeg = candidate;
          coreLoadError = null;
          break;
        } catch (loadError) {
          coreLoadError = loadError;
          try { await candidate.terminate(); } catch {}
        }
      }
      if (!ffmpeg) {
        const detail = coreLoadError?.message || String(coreLoadError || 'CDN tidak dapat diakses');
        throw new Error('Mesin FFmpeg tidak berhasil dimuat dari dua CDN (jsDelivr dan unpkg). ' + detail);
      }

      mergeStage = 'membaca file video';
      const list = [];
      for (let i = 0; i < mergeFiles.length; i++) {
        const filename = 'clip_' + String(i + 1).padStart(4, '0') + '.mp4';
        setNotice('Membaca bagian ' + (i + 1) + ' dari ' + mergeFiles.length + '…');
        await ffmpeg.writeFile(filename, new Uint8Array(await mergeFiles[i].arrayBuffer()));
        list.push("file '" + filename + "'");
      }
      await ffmpeg.writeFile('concat-list.txt', new TextEncoder().encode(list.join('\n')));
      setNotice('Menggabungkan ' + mergeFiles.length + ' bagian langsung di browser…');
      mergeStage = 'menjalankan proses penggabungan';
      const exitCode = await ffmpeg.exec([
        '-f', 'concat', '-safe', '0', '-i', 'concat-list.txt',
        '-c', 'copy', '-movflags', '+faststart', 'video-gabungan.mp4'
      ]);
      if (exitCode !== 0) throw new Error('FFmpeg gagal menggabungkan klip. Pastikan semua video MP4 berasal dari format yang kompatibel.');
      mergeStage = 'membaca hasil gabungan';
      const outputData = await ffmpeg.readFile('video-gabungan.mp4');
      const blob = new Blob([outputData.buffer], { type: 'video/mp4' });
      if (!blob.size) throw new Error('Hasil penggabungan kosong.');
      if (blob.size > 50 * 1024 * 1024) {
        const downloadUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = downloadUrl; link.download = 'video-gabungan.mp4'; link.click();
        URL.revokeObjectURL(downloadUrl);
        throw new Error('Video berhasil digabung dan diunduh ke komputer, tetapi ukurannya lebih dari 50 MB sehingga belum dapat disimpan ke galeri website.');
      }

      const userId = session.user.id;
      const outputFile = new File([blob], 'video-gabungan.mp4', { type: 'video/mp4' });
      const outputPath = userId + '/merged/' + Date.now() + '-video-gabungan.mp4';
      setNotice('Penggabungan selesai. Menyimpan hasil ke galeri…');
      mergeStage = 'menyimpan video ke Supabase';
      const { error: saveError } = await supabase.storage.from('tiktok-videos').upload(outputPath, outputFile, {
        contentType: 'video/mp4', cacheControl: '3600', upsert: false
      });
      if (saveError) throw saveError;

      const savedScript = ['NASKAH NARASI:', voiceover, '', 'STORYBOARD:', storyboard, '', 'PROMPT GOOGLE FLOW:', prompt].join('\n');
      mergeStage = 'menyimpan data video';
      const { data: script, error: scriptError } = await supabase.from('video_scripts').insert({
        user_id: userId, account_id: accountId || null, title: product.trim(), script_text: savedScript,
        caption: caption.trim(), hashtags: hashtags.split(/\s+/).filter(x => x.startsWith('#')),
        language: 'id', status: 'ready'
      }).select('id').single();
      if (scriptError) throw scriptError;
      scriptId = script.id;
      const { error: rowError } = await supabase.from('generated_videos').insert({
        user_id: userId, account_id: accountId || null, script_id: scriptId, storage_path: outputPath,
        render_status: 'ready', duration_seconds: duration, width: null, height: null, format: 'mp4'
      });
      if (rowError) throw rowError;

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl; link.download = 'video-gabungan.mp4'; link.click();
      URL.revokeObjectURL(downloadUrl);
      setNotice('Berhasil menggabungkan ' + mergeFiles.length + ' bagian di browser. Video diunduh dan disimpan ke galeri.');
      setMergeFiles(Array(flowPrompts.length).fill(null));
      await loadVideos();
    } catch (error) {
      if (scriptId) await supabase.from('video_scripts').delete().eq('id', scriptId);
      const detail = error?.message || (typeof error === 'string' ? error : JSON.stringify(error));
      setNotice('Gagal saat ' + mergeStage + ': ' + (detail && detail !== '{}' ? detail : 'Tidak ada detail error. Coba muat ulang halaman dan ulangi.'));
    } finally {
      if (ffmpeg) { try { await ffmpeg.terminate(); } catch {} }
      setMergeBusy(false);
    }
  }
  return <div className="studio">
    <section className="panel">
      <div className="panelhead"><div><h2>1. Buat prompt Google Flow</h2><p>Isi detail produk. Website menyusun prompt siap salin untuk Google Flow.</p></div><span className="stepbadge">PROMPT AI</span></div>
      <div className="formgrid">
        <label>Nama produk / topik<input value={product} onChange={e=>setProduct(e.target.value)} placeholder="Contoh: botol minum stainless"/></label>
        <label>Target penonton<input value={audience} onChange={e=>setAudience(e.target.value)} placeholder="Contoh: pekerja dan mahasiswa"/></label>
        <label className="wide">Manfaat utama / poin yang boleh disampaikan<textarea value={benefit} onChange={e=>setBenefit(e.target.value)} placeholder="Tuliskan manfaat nyata dan spesifikasi yang sudah dipastikan."/></label>
        <label>Gaya video<input value={style} onChange={e=>setStyle(e.target.value)}/></label>
        <label>Durasi<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>{durations.map(d=><option key={d} value={d}>{formatDuration(d)}</option>)}</select></label>
        <label className="wide">Ajakan (CTA)<input value={cta} onChange={e=>setCta(e.target.value)}/></label>
      </div>
      <div className="actions"><button onClick={generatePrompt}>Buat prompt</button><a className="textlink" href="https://labs.google/fx/tools/flow" target="_blank" rel="noreferrer">Buka Google Flow <ExternalLink size={14}/></a></div>
      {prompt && <div className="contentpack">
        <div className="promptbox"><div className="prompthead"><b>1. {flowPrompts.length} prompt Google Flow (masing-masing 10 detik)</b><button className="secondary" onClick={copyPrompt}><Copy size={15}/> Salin semua prompt</button></div>
          {flowPrompts.map((part, index) => <div className="flow-part" key={index}><b>Bagian {index + 1} · {index * 10}–{Math.min((index + 1) * 10, duration)} detik</b><textarea readOnly value={part}/><button type="button" className="secondary inlinecopy" onClick={()=>navigator.clipboard.writeText(part).then(()=>setNotice('Prompt bagian ' + (index + 1) + ' disalin.')).catch(()=>setNotice('Silakan salin prompt secara manual.'))}>Salin bagian {index + 1}</button></div>)}
        </div>
        <div className="formgrid">
          <label className="wide">2. Naskah narasi Bahasa Indonesia<textarea value={voiceover} onChange={e=>setVoiceover(e.target.value)}/><button type="button" className="secondary inlinecopy" onClick={()=>navigator.clipboard.writeText(voiceover).then(()=>setNotice('Naskah narasi disalin.')).catch(()=>setNotice('Silakan salin naskah secara manual.'))}>Salin naskah</button></label>
          <label className="wide">3. Storyboard / urutan adegan<textarea value={storyboard} onChange={e=>setStoryboard(e.target.value)}/><button type="button" className="secondary inlinecopy" onClick={()=>navigator.clipboard.writeText(storyboard).then(()=>setNotice('Storyboard disalin.')).catch(()=>setNotice('Silakan salin storyboard secara manual.'))}>Salin storyboard</button></label>
          <label className="wide">4. Caption TikTok<textarea value={caption} onChange={e=>setCaption(e.target.value)}/></label>
          <label className="wide">5. Hashtag<input value={hashtags} onChange={e=>setHashtags(e.target.value)} /></label>
        </div>
        <p className="storagehint">Periksa fakta dan sesuaikan naskah sebelum digunakan. Paket konten ini adalah draf yang dapat diedit.</p>
      </div>}
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>2. Upload satu video MP4</h2><p>Setelah video selesai dibuat di Google Flow, simpan sebagai MP4 lalu unggah di sini.</p></div><UploadCloud size={22}/></div>
      <form onSubmit={uploadVideo}>
        <div className="formgrid">
          <label>Akun TikTok tujuan (opsional)<select value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Pilih nanti</option>{accounts.map(a=><option key={a.id} value={a.id}>@{a.handle}</option>)}</select></label>
          <label>Caption video<input value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Tulis caption untuk TikTok"/></label>
        </div>
        <label className="uploadzone"><UploadCloud size={28}/><b>{file ? file.name : 'Pilih video MP4 dari komputer'}</b><span>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · siap diunggah` : 'MP4 · maksimal 50 MB · akan di-upscale ke 1080 × 1920'}</span><input type="file" accept="video/mp4,.mp4" onChange={chooseFile}/></label>
        {preview && <video className="localpreview" src={preview} controls/>}
        <div className="actions"><button type="submit" disabled={busy || !file}>{busy ? 'Mengunggah…' : 'Upload dan simpan video'}</button><button type="button" className="secondary" onClick={loadVideos}><RefreshCw size={14}/> Muat ulang daftar</button></div>
      </form>
      <p className="storagehint">Penyimpanan privat Supabase. Upscale 1080 × 1920 memakai FFmpeg Lanczos (bukan AI generatif); file asli tetap disimpan. Video tidak otomatis dipublikasikan.</p>
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>3. Gabungkan Video</h2><p>Jumlah slot mengikuti jumlah prompt yang dibuat berdasarkan durasi target.</p></div><Clapperboard size={22}/></div>
      {!flowPrompts.length ? <div className="empty"><Video size={26}/><p>Buat prompt terlebih dahulu untuk menyiapkan slot video.</p></div> : <>
        <p><b>{flowPrompts.length} bagian</b> · target {formatDuration(duration)} · urutan otomatis</p>
        <div className="merge-grid">{flowPrompts.map((_, index) => <label className="merge-part" key={index}>
          <b>Bagian {index + 1}</b><small>{index * 10}–{Math.min((index + 1) * 10, duration)} detik</small>
          <input type="file" accept="video/mp4,.mp4" onChange={e=>setMergeFiles(old=>old.map((f,i)=>i===index?(e.target.files?.[0]||null):f))}/>
          <small>{mergeFiles[index]?.name || "Belum dipilih"} · MP4 maksimal 50 MB</small>
        </label>)}</div>
        <p className="storagehint">Pilih seluruh klip sesuai urutan. Tiap file maksimal 50 MB dan total klip maksimal 300 MB. Proses memakai memori komputer; tutup aplikasi berat saat menggabungkan. Klip diproses lokal di browser, bukan dikirim ke Railway.</p>
        <button type="button" disabled={mergeBusy || mergeFiles.length!==flowPrompts.length || mergeFiles.some(f=>!f)} onClick={mergeAndSave}>{mergeBusy ? "Menggabungkan…" : `Gabungkan ${flowPrompts.length} bagian dan simpan`}</button>
      </>}
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>4. Video tersimpan</h2><p>Video yang sudah diunggah akan muncul di sini. Tautan pratinjau berlaku sementara.</p></div><span className="stepbadge">{videos.length} VIDEO</span></div>
      {videos.length === 0 ? <div className="empty"><Video size={28}/><p>Belum ada video. Buat prompt dan unggah video pertama Anda.</p></div> :
        <div className="videogrid">{videos.map(v=><article className="videocard" key={v.id}>
          {v.signedUrl ? <video src={v.signedUrl} controls preload="metadata"/> : <div className="videofallback"><Video size={28}/></div>}
          <div className="videoinfo"><b>{v.video_scripts?.title || 'Video TikTok'}</b><small>{new Date(v.created_at).toLocaleString('id-ID')} · {v.duration_seconds || '-'} detik</small><small>{v.video_scripts?.caption || 'Belum ada caption'}</small><span className="readytag">Siap ditinjau · belum dipublikasikan</span></div>
        </article>)}</div>}
    </section>
  </div>;
}


// Keep account setup as a top-level component after the VideoStudio JSX closes.
function TikTokAccountSetup({ session, notice, setNotice }) {
  const [profile, setProfile] = React.useState({ display_name:'', desired_username:'', bio:'', category:'', website:'', signup_method:'email', profile_image_path:null });
  const [avatar, setAvatar] = React.useState(null);
  const [avatarPreview, setAvatarPreview] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const [checklist, setChecklist] = React.useState({ signup_started:false, birthdate_entered:false, contact_verified:false, username_set:false, profile_completed:false });
  React.useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.from('tiktok_account_setup').select('*').maybeSingle();
      if (!alive) return;
      if (error) setNotice(error.message);
      if (data) {
        setProfile({ display_name:data.display_name||'', desired_username:data.desired_username||'', bio:data.bio||'', category:data.category||'', website:data.website||'', signup_method:data.signup_method||'email', profile_image_path:data.profile_image_path||null });
        setChecklist(data.checklist || { signup_started:false, birthdate_entered:false, contact_verified:false, username_set:false, profile_completed:false });
        if (data.profile_image_path) {
          const { data: signed } = await supabase.storage.from('tiktok-profile-assets').createSignedUrl(data.profile_image_path, 3600);
          if (alive && signed?.signedUrl) setAvatarPreview(signed.signedUrl);
        }
      }
      setLoaded(true);
    })();
    return () => { alive=false; };
  }, [setNotice]);
  const change = (key,value) => setProfile(p=>({...p,[key]:value}));
  async function save() {
    setSaving(true); setNotice('');
    try {
      let imagePath = profile.profile_image_path;
      if (avatar) {
        const ext = avatar.name.split('.').pop()?.toLowerCase() || 'jpg';
        const path = session.user.id + '/profile-' + Date.now() + '.' + ext;
        const { error: uploadError } = await supabase.storage.from('tiktok-profile-assets').upload(path, avatar, { contentType:avatar.type, upsert:false });
        if (uploadError) throw uploadError;
        imagePath = path;
      }
      const payload = { user_id:session.user.id, ...profile, profile_image_path:imagePath, checklist, updated_at:new Date().toISOString() };
      const { error } = await supabase.from('tiktok_account_setup').upsert(payload, { onConflict:'user_id' });
      if (error) throw error;
      setProfile(p=>({...p,profile_image_path:imagePath}));
      setAvatar(null);
      setNotice('Data persiapan akun berhasil disimpan secara privat di Supabase.');
    } catch (e) { setNotice(e.message || 'Gagal menyimpan data.'); }
    finally { setSaving(false); }
  }
  function profileText() {
    return ['PERSIAPAN PROFIL TIKTOK','Nama tampilan: '+profile.display_name,'Username pilihan: @'+profile.desired_username,'Bio: '+profile.bio,'Kategori konten: '+profile.category,'Website: '+profile.website,'Metode daftar pilihan: '+profile.signup_method,'','Catatan: Username masih perlu dicek ketersediaannya langsung di TikTok. Jangan membagikan password atau kode OTP kepada siapa pun.'].join('\n');
  }
  async function copyProfile() {
    try { await navigator.clipboard.writeText(profileText()); setNotice('Ringkasan profil berhasil disalin.'); }
    catch { setNotice('Clipboard tidak tersedia. Gunakan tombol Unduh ringkasan.'); }
  }
  function downloadProfile() {
    const blob = new Blob([profileText()], {type:'text/plain;charset=utf-8'});
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=href; a.download='persiapan-profil-tiktok.txt'; a.click();
    URL.revokeObjectURL(href);
  }
  const bioCount = profile.bio.length;
  return <div className="studio">
    <section className="panel">
      <div className="panelhead"><div><h2>Persiapan profil TikTok</h2><p>Isi data profil sekali. Sistem menyimpan draf dan menyiapkan ringkasan yang bisa disalin saat mengatur profil TikTok.</p></div><span className="stepbadge">SETUP AKUN</span></div>
      <div className="setupnotice"><b>Pendaftaran dan verifikasi dilakukan langsung di TikTok.</b><span>Jangan masukkan password, kode OTP, PIN, atau foto identitas ke website ini. Tanggal lahir diisi langsung pada formulir resmi TikTok.</span></div>
      <div className="profile-preview">
        {avatarPreview ? <img src={avatarPreview} alt="Pratinjau foto profil"/> : <div className="avatar-placeholder"><ImagePlus size={28}/></div>}
        <div><b>{profile.display_name || 'Nama tampilan Anda'}</b><small>@{profile.desired_username || 'username'}</small><small>Pratinjau profil</small></div>
      </div>
      <div className="formgrid">
        <label>Nama tampilan<input value={profile.display_name} maxLength={30} onChange={e=>change('display_name',e.target.value)} placeholder="Nama yang tampil di TikTok"/></label>
        <label>Username yang diinginkan<input value={profile.desired_username} maxLength={24} onChange={e=>change('desired_username',e.target.value.replace(/[^a-zA-Z0-9._]/g,''))} placeholder="contoh: kreator_indonesia"/><small className="fieldhint">Huruf, angka, titik, dan garis bawah. Ketersediaan dicek saat mendaftar.</small></label>
        <label className="wide">Bio / deskripsi profil<textarea value={profile.bio} maxLength={80} onChange={e=>change('bio',e.target.value)} placeholder="Jelaskan konten yang akan Anda bagikan, singkat dan menarik."/><small className="fieldhint">{bioCount}/80 karakter</small></label>
        <label>Kategori konten<select value={profile.category} onChange={e=>change('category',e.target.value)}><option value="">Pilih kategori</option>{['Edukasi','Hiburan','Kuliner','Bisnis','Produk dan ulasan','Musik','Kecantikan','Teknologi','Gaya hidup','Lainnya'].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Website (opsional)<input value={profile.website} onChange={e=>change('website',e.target.value)} placeholder="https://contoh.com"/></label>
        <label>Metode pendaftaran pilihan<select value={profile.signup_method} onChange={e=>change('signup_method',e.target.value)}><option value="email">Email</option><option value="phone">Nomor telepon</option><option value="google">Google</option><option value="apple">Apple</option><option value="other">Metode lain yang tersedia</option></select><small className="fieldhint">Alamat email/nomor telepon tidak disimpan di sini.</small></label>
        <label className="wide">Foto profil (JPG, PNG, WebP · maksimal 5 MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0]; if(!f)return; if(f.size>5*1024*1024){setNotice('Foto maksimal 5 MB.');e.target.value='';return;} setAvatar(f);setAvatarPreview(URL.createObjectURL(f));}}/></label>
      </div>
      <div className="actions"><button onClick={save} disabled={saving || !loaded}>{saving?'Menyimpan…':'Simpan persiapan profil'}</button><button className="secondary" onClick={copyProfile}>Salin semua data profil</button><button className="secondary" onClick={downloadProfile}>Unduh ringkasan</button></div>
    </section>
    <section className="panel">
      <div className="panelhead"><div><h2>Checklist pendaftaran resmi</h2><p>Ikuti urutan ini di situs atau aplikasi TikTok. Persyaratan yang ditampilkan TikTok dapat berbeda menurut wilayah dan metode daftar.</p></div></div>
      <ol className="signupsteps">
        <li>Buka halaman pendaftaran TikTok dan pilih metode pendaftaran.</li>
        <li>Masukkan tanggal lahir asli Anda pada formulir TikTok.</li>
        <li>Masukkan email atau nomor telepon pada TikTok, lalu selesaikan kode verifikasi yang dikirim ke Anda.</li>
        <li>Buat password langsung di TikTok dan simpan dengan aman.</li>
        <li>Pilih username yang masih tersedia, lalu lengkapi nama, foto profil, dan bio.</li>
      </ol>
      <div className="actions"><a className="primarylink" href="https://www.tiktok.com/signup" target="_blank" rel="noreferrer">Buka pendaftaran TikTok <ExternalLink size={14}/></a><a className="textlink" href="https://support.tiktok.com/id/getting-started/creating-an-account" target="_blank" rel="noreferrer">Panduan resmi TikTok <ExternalLink size={14}/></a></div>
      <div className="checklist">
        <label><input type="checkbox" checked={!!checklist.signup_started} onChange={e=>setChecklist(p=>({...p,signup_started:e.target.checked}))}/> Saya sudah memulai pendaftaran</label>
        <label><input type="checkbox" checked={!!checklist.birthdate_entered} onChange={e=>setChecklist(p=>({...p,birthdate_entered:e.target.checked}))}/> Saya sudah mengisi tanggal lahir asli di TikTok</label>
        <label><input type="checkbox" checked={!!checklist.contact_verified} onChange={e=>setChecklist(p=>({...p,contact_verified:e.target.checked}))}/> Email atau nomor telepon sudah diverifikasi TikTok</label>
        <label><input type="checkbox" checked={!!checklist.username_set} onChange={e=>setChecklist(p=>({...p,username_set:e.target.checked}))}/> Username berhasil dipilih</label>
        <label><input type="checkbox" checked={!!checklist.profile_completed} onChange={e=>setChecklist(p=>({...p,profile_completed:e.target.checked}))}/> Foto, nama, dan bio sudah dipasang</label>
      </div>
      <div className="actions"><button className="secondary" onClick={save} disabled={saving}>Simpan progres pendaftaran</button></div>
      <p className="storagehint">Setelah akun jadi, kembali ke Account Manager untuk menambahkan username. Pengisian otomatis profil memerlukan izin dan endpoint resmi TikTok; API profil yang tersedia untuk aplikasi pihak ketiga utamanya memberikan data profil setelah pengguna memberi izin, bukan membuat akun atau mengubah seluruh profil.</p>
    </section>
  </div>;
}

function App() {
  const [session, setSession] = React.useState(null);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [accounts, setAccounts] = React.useState([]);
  const [active, setActive] = React.useState('Overview');
  const [notice, setNotice] = React.useState('');
  const [handle, setHandle] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  React.useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const load = React.useCallback(async () => {
    if (!supabase || !session) return;
    const { data, error } = await supabase.from('tiktok_accounts').select('*').order('created_at', { ascending: false });
    if (error) setNotice(error.message); else setAccounts(data || []);
  }, [session]);

  React.useEffect(() => { load(); }, [load]);

  async function signIn(e) {
    e.preventDefault(); setLoading(true); setNotice('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setNotice(error.message);
    setLoading(false);
  }
  async function addAccount(e) {
    e.preventDefault();
    const clean = handle.trim().replace(/^@/, '');
    if (!clean) return;
    const { error } = await supabase.from('tiktok_accounts').insert({ user_id: session.user.id, handle: clean });
    if (error) setNotice(error.message); else { setHandle(''); setNotice('Akun berhasil ditambahkan.'); load(); }
  }

  async function connectTikTok() {
    setLoading(true); setNotice('Menyiapkan koneksi resmi TikTok…');
    try {
      const { data, error } = await supabase.functions.invoke('tiktok-oauth', { body: { action: 'start' } });
      if (error) throw error;
      if (!data?.authorize_url) throw new Error(data?.error || 'URL otorisasi TikTok tidak tersedia.');
      window.location.assign(data.authorize_url);
    } catch (error) {
      setNotice(error.message || 'Gagal memulai koneksi TikTok.');
      setLoading(false);
    }
  }

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('tiktok_oauth');
    if (!result) return;
    if (result === 'success') {
      setNotice('Akun TikTok berhasil dihubungkan melalui izin resmi. Memuat data akun…');
      load();
    } else {
      setNotice('Koneksi TikTok belum berhasil: ' + (params.get('reason') || 'silakan coba lagi.'));
    }
    window.history.replaceState({}, '', window.location.pathname);
  }, [load]);

  if (!supabase) return <main className="center"><section className="login"><h1>Konfigurasi diperlukan</h1><p>Isi VITE_SUPABASE_ANON_KEY pada environment Cloudflare Pages. Jangan pernah memasukkan service role key ke frontend.</p></section></main>;
  if (!session) return <main className="center"><form className="login" onSubmit={signIn}><div className="mark">TG</div><p className="eyebrow">WORKSPACE</p><h1>TikTok Growth Manager</h1><p>Masuk untuk mengelola akun dan pertumbuhan organik.</p><label>Email</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/><button disabled={loading}>{loading ? 'Memproses…' : 'Masuk'} <LogIn size={16}/></button>{notice && <small>{notice}</small>}<small>Admin membuat akun melalui Supabase Authentication.</small></form></main>;

  const total = accounts.length;
  const followers = accounts.reduce((n,a)=>n+(a.followers_count||0),0);
  const reached = accounts.filter(a=>(a.followers_count||0)>=(a.target_followers||600)).length;
  return <div className="app"><aside><div className="brand"><div className="mark">TG</div><div><b>Growth Manager</b><small>CREATOR WORKSPACE</small></div></div><nav>{nav.map(([label,Icon])=><button key={label} className={active===label?'selected':''} onClick={()=>setActive(label)}><Icon size={18}/>{label}</button>)}</nav><div className="sidebottom"><small>{session.user.email}</small><button onClick={()=>supabase.auth.signOut()}>Keluar</button></div></aside><main className="content"><header><div><p className="eyebrow">TIKTOK / WORKSPACE</p><h1>{active}</h1></div><span className="status">● Terhubung ke Supabase</span></header>{notice && <div className="notice">{notice}</div>}{active==='AI Video Factory' ? <VideoStudio session={session} accounts={accounts} notice={notice} setNotice={setNotice}/> : active==='Buat Akun TikTok' ? <TikTokAccountSetup session={session} notice={notice} setNotice={setNotice}/> : active==='Overview' || active==='Account Manager' ? <><div className="stats"><article><small>Total akun</small><strong>{total}</strong><span>Akun yang dikelola</span></article><article><small>Total followers</small><strong>{followers.toLocaleString('id-ID')}</strong><span>Gabungan seluruh akun</span></article><article><small>Target tercapai</small><strong>{reached}/{total}</strong><span>Target 600 followers per akun</span></article></div><section className="panel"><div className="panelhead"><div><h2>Daftar akun TikTok</h2><p>Tambah akun milik Anda untuk memantau pertumbuhan.</p></div></div><form className="addform" onSubmit={addAccount}><input placeholder="@username TikTok" value={handle} onChange={e=>setHandle(e.target.value)}/><button>Tambah akun</button></form>
        <div className="actions"><button type="button" onClick={connectTikTok} disabled={loading}>{loading ? 'Memproses…' : 'Hubungkan dengan TikTok'}</button></div>
        <p className="storagehint">Koneksi memakai TikTok Login Kit. Dashboard hanya meminta izin profil dasar; password dan kode OTP tidak pernah diminta atau disimpan.</p>{accounts.length===0?<div className="empty">Belum ada akun. Tambahkan akun TikTok pertama.</div>:<div className="tablewrap"><table><thead><tr><th>Akun</th><th>Followers</th><th>Target</th><th>Progress</th><th>Status</th></tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td>@{a.handle}</td><td>{(a.followers_count||0).toLocaleString('id-ID')}</td><td>{a.target_followers}</td><td><div className="progress"><i style={{width:Math.min(100,(a.followers_count||0)/(a.target_followers||600)*100)+'%'}}/></div>{Math.min(100,Math.round((a.followers_count||0)/(a.target_followers||600)*100))}%</td><td>{a.account_status}</td></tr>)}</tbody></table></div>}</section></>:<section className="panel placeholder"><h2>{active}</h2><p>Modul ini disiapkan untuk tahap berikutnya. Fondasi akun, autentikasi, dan database sudah tersedia.</p></section>}</main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
