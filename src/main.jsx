// Build fix: keep VideoStudio JSX structure validated before account setup.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { LayoutDashboard, Users, Lightbulb, Clapperboard, CalendarDays, TrendingUp, ShieldCheck, Settings, LogIn, Copy, Video, ExternalLink, UserPlus, ImagePlus, Trash2 } from 'lucide-react';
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
  // Video 30 detik: satu pembuka + lima fakta, masing-masing lima detik.
  const sceneCount = duration === 30 ? 6 : Math.ceil(duration / clipSeconds);
  const sceneDuration = duration / sceneCount;
  const factPoints = [
    'Fakta pertama yang sudah diverifikasi. Jelaskan singkat dengan visual pendukung.',
    'Fakta kedua yang sudah diverifikasi. Berikan contoh visual yang mudah dipahami.',
    'Fakta ketiga yang sudah diverifikasi. Tampilkan detail pendukung yang relevan.',
    'Fakta keempat yang sudah diverifikasi. Jangan menambahkan klaim tanpa sumber.',
    'Fakta kelima yang sudah diverifikasi. Akhiri dengan kesimpulan singkat yang mengantar CTA.'
  ];
  const scenes = Array.from({ length: sceneCount }, (_, i) => {
    const from = Math.round(i * sceneDuration);
    const to = Math.round((i + 1) * sceneDuration);
    let role, purpose, narration;
    if (duration === 30) {
      if (i === 0) {
        role = 'HOOK / PEMBUKA';
        purpose = `Tampilkan judul besar “${name}” dan visual pembuka yang membuat penasaran. Perkenalkan bahwa video berisi lima fakta menarik.`;
        narration = `Kamu mungkin belum tahu lima fakta menarik tentang ${name}. Simak sampai akhir!`;
      } else {
        role = `FAKTA ${i}`;
        purpose = factPoints[i - 1];
        narration = i === 5
          ? `Fakta 5: [GANTI DENGAN FAKTA YANG SUDAH DIVERIFIKASI DAN SUMBERNYA]. ${action}`
          : `Fakta ${i}: [GANTI DENGAN FAKTA YANG SUDAH DIVERIFIKASI DAN SUMBERNYA].`;
      }
    } else {
      role = i === 0 ? 'PEMBUKA' : i === sceneCount - 1 ? 'PENUTUP' : 'ISI UTAMA';
      purpose = i === 0 ? `Buat hook visual dan perkenalkan ${name}.` : i === sceneCount - 1 ? `Rangkum ${name} dan tampilkan ajakan: ${action}.` : `Kembangkan pembahasan ${name}: ${why}. Tampilkan contoh visual yang relevan.`;
      narration = i === 0 ? `Pernah penasaran tentang ${name}? Simak penjelasan berikut.` : i === sceneCount - 1 ? `Itulah hal penting tentang ${name}. ${action}` : `${name}: ${why}. Perhatikan detail dan contoh yang ditampilkan.`;
    }
    return { label: `ADEGAN ${i + 1} — ${role}`, from, to, time: `${from}–${to} detik`, purpose, narration };
  });
  const flowPrompts = scenes.map((scene, i) =>
    `Create ONE standalone vertical video scene, SCENE ${i + 1} OF ${sceneCount}. MODEL: Omni 1.2 Flash (use this model by default). CHARACTER: Use the saved Google Flow character exactly named “Karakter tanpa judul” in this scene; keep the same character identity and appearance in every scene. EXACT DURATION: ${scene.to - scene.from} seconds. FORMAT: vertical 9:16. RESOLUTION: 360p (use 360p, do not upscale or request 1080p). TOPIC: ${name}. AUDIENCE: ${who}. STYLE: ${style}. FINAL VIDEO TIMELINE: ${scene.time} of ${duration} seconds. SCENE ROLE: ${scene.label}. VISUAL ACTION: ${scene.purpose} INDONESIAN VOICEOVER: ${scene.narration} CONTINUITY: maintain the same people, wardrobe, environment, colors, lighting and camera style across all scenes. This is one scene only; do not combine multiple scenes into a montage. No watermark, fake logos, garbled text, or invented factual/product claims.`
  ).join('\n\n---\n\n');
  const voiceover = scenes.map(scene => scene.narration).join(' ');
  const storyboard = scenes.map(scene => `${scene.time} | ${scene.label}: ${scene.purpose}`).join('\n');
  const caption = `Kenali ${name}! ${why}. ${action}.`;
  const safeProductTag = name.replace(/[^a-zA-Z0-9]/g, '');
  const hashtags = ['#TikTokIndonesia', '#InfoMenarik', '#KontenEdukasi', '#FYP', `#${safeProductTag}`]
    .filter(tag => tag.length > 1).join(' ');
  return { prompt: flowPrompts, voiceover, storyboard, caption, hashtags, partCount: sceneCount };
}
function formatDuration(seconds) { const mins = Math.floor(seconds / 60); const secs = seconds % 60; return mins ? `${mins} menit${secs ? ` ${secs} detik` : ''}` : `${secs} detik`; }

function VideoStudio({ session, accounts, notice, setNotice }) {
  const [product, setProduct] = React.useState('');
  const [audience, setAudience] = React.useState('Pengguna TikTok di Indonesia');
  const [benefit, setBenefit] = React.useState('');
  const [style, setStyle] = React.useState('Realistis, modern, sinematik, dan menarik');
  const [duration, setDuration] = React.useState(30);
  const [cta, setCta] = React.useState('Ikuti Info Cerdas untuk mendapatkan tips dan informasi menarik lainnya.');
  const [prompt, setPrompt] = React.useState('');
  const [flowPrompts, setFlowPrompts] = React.useState([]);
  const [voiceover, setVoiceover] = React.useState('');
  const [storyboard, setStoryboard] = React.useState('');
  const [hashtags, setHashtags] = React.useState('');
  const [caption, setCaption] = React.useState('');
  const [accountId, setAccountId] = React.useState('');
  const [savedIdeas, setSavedIdeas] = React.useState([]);
  const [selectedIdeaId, setSelectedIdeaId] = React.useState('');
  const [videos, setVideos] = React.useState([]);
  const [mergeFiles, setMergeFiles] = React.useState([]);
  const [mergeBusy, setMergeBusy] = React.useState(false);
  const [reviewCaption, setReviewCaption] = React.useState('');
  const [reviewHashtags, setReviewHashtags] = React.useState('');
  const [reviewChecks, setReviewChecks] = React.useState({ watched: false, audio: false, facts: false, caption: false });
  const [reviewSaving, setReviewSaving] = React.useState(false);
  const [selectedReviewVideoId, setSelectedReviewVideoId] = React.useState('');
  const mergedVideos = videos.filter(v => v.storage_path?.includes('/merged/'));
  const selectedReviewVideo = mergedVideos.find(v => v.id === selectedReviewVideoId) || mergedVideos[0] || null;
  React.useEffect(() => {
    if (mergedVideos.length && !mergedVideos.some(v => v.id === selectedReviewVideoId)) {
      setSelectedReviewVideoId(mergedVideos[0].id);
    }
  }, [videos]);
  React.useEffect(() => {
    if (!selectedReviewVideo) return;
    setReviewCaption(selectedReviewVideo.video_scripts?.caption || '');
    setReviewHashtags((selectedReviewVideo.video_scripts?.hashtags || []).join(' '));
    setReviewChecks({ watched: false, audio: false, facts: false, caption: false });
  }, [selectedReviewVideo?.id]);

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
  React.useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.from('content_ideas').select('id, account_id, topic, niche, hook, outline, status, created_at').order('created_at', { ascending: false }).limit(50);
      if (!alive) return;
      if (error) setNotice('Gagal memuat bank ide: ' + error.message);
      else setSavedIdeas(data || []);
    })();
    return () => { alive = false; };
  }, [setNotice]);
  function loadSelectedIdea() {
    const idea = savedIdeas.find(item => item.id === selectedIdeaId);
    if (!idea) { setNotice('Pilih ide dari bank ide terlebih dahulu.'); return; }
    const raw = idea.outline || '';
    const match = raw.match(/NASKAH NARASI:\s*([\s\S]*)$/i);
    const scriptText = match ? match[1].trim() : raw;
    const outlineText = match ? raw.slice(0, match.index).trim() : raw;
    setProduct(idea.topic || '');
    setBenefit([idea.hook || '', outlineText].filter(Boolean).join('\n\n'));
    setVoiceover(scriptText);
    setStoryboard(outlineText);
    if (idea.account_id) setAccountId(idea.account_id);
    setPrompt(''); setFlowPrompts([]); setMergeFiles([]);
    setNotice('Ide "' + (idea.topic || 'tanpa judul') + '" dimuat. Periksa isinya lalu klik Buat prompt.');
  }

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
    setNotice(`Paket konten berhasil disusun: ${pack.partCount} prompt Flow. Setiap prompt memakai Omni 1.2 Flash dan resolusi 360p.`);
  }

  async function copyPrompt() {
    if (!prompt) return;
    try { await navigator.clipboard.writeText(prompt); setNotice('Semua prompt berhasil disalin.'); }
    catch { setNotice('Clipboard tidak tersedia. Pilih dan salin teks prompt secara manual.'); }
  }

  async function mergeAndSave() {
    if (!flowPrompts.length || mergeFiles.length !== flowPrompts.length || mergeFiles.some(file => !file)) {
      setNotice('Lengkapi semua slot video sesuai jumlah bagian.'); return;
    }
    if (mergeFiles.some(file => file.type !== 'video/mp4' || file.size > 50 * 1024 * 1024)) {
      setNotice('Setiap bagian harus MP4 dan maksimal 50 MB.'); return;
    }
    const totalInputBytes = mergeFiles.reduce((sum, file) => sum + file.size, 0);
    if (totalInputBytes > 8 * 1024 * 1024 * 1024) {
      setNotice('Total semua klip maksimal 8 GB untuk satu pekerjaan GitHub Actions.'); return;
    }

    setMergeBusy(true);
    const userId = session.user.id;
    const jobId = crypto.randomUUID();
    const inputPaths = [];
    try {
      setNotice('Mengunggah klip ke penyimpanan sementara Supabase…');
      for (let i = 0; i < mergeFiles.length; i++) {
        const file = mergeFiles[i];
        const path = userId + '/merge-input/' + jobId + '/clip-' + String(i + 1).padStart(4, '0') + '.mp4';
        setNotice('Mengunggah bagian ' + (i + 1) + ' dari ' + mergeFiles.length + ' ke antrean…');
        const { error } = await supabase.storage.from('tiktok-videos').upload(path, file, {
          contentType: 'video/mp4', cacheControl: '3600', upsert: false
        });
        if (error) throw error;
        inputPaths.push(path);
      }

      setNotice('Mendaftarkan pekerjaan penggabungan…');
      const { data: job, error: jobError } = await supabase.from('merge_video_jobs').insert({
        id: jobId,
        user_id: userId,
        account_id: accountId || null,
        title: product.trim() || 'Video gabungan',
        caption: caption.trim(),
        hashtags: hashtags.split(/\\s+/).filter(x => x.startsWith('#')),
        prompt,
        voiceover,
        storyboard,
        duration_seconds: duration,
        input_paths: inputPaths,
        status: 'queued'
      }).select('id').single();
      if (jobError) throw jobError;

      setNotice('Memanggil GitHub Actions untuk menjalankan FFmpeg…');
      const { data: dispatchData, error: dispatchError } = await supabase.functions.invoke('dispatch-video-merge', {
        body: { job_id: job.id }
      });
      if (dispatchError) throw dispatchError;
      if (!dispatchData?.ok) throw new Error(dispatchData?.error || 'GitHub Actions tidak menerima pekerjaan.');

      setNotice('GitHub Actions menerima pekerjaan. Menunggu FFmpeg menggabungkan ' + mergeFiles.length + ' bagian…');
      let completed = false;
      for (let attempt = 0; attempt < 720; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 5000));
        const { data: current, error: pollError } = await supabase.from('merge_video_jobs')
          .select('status, output_path, error_message')
          .eq('id', job.id).single();
        if (pollError) throw pollError;
        if (current.status === 'failed') throw new Error(current.error_message || 'GitHub Actions gagal menggabungkan video.');
        if (current.status === 'succeeded' && current.output_path) {
          const { data: signed, error: signedError } = await supabase.storage.from('tiktok-videos')
            .createSignedUrl(current.output_path, 3600);
          if (signedError || !signed?.signedUrl) throw signedError || new Error('Video selesai, tetapi tautan unduhan gagal dibuat.');
          const link = document.createElement('a');
          link.href = signed.signedUrl;
          link.download = 'video-gabungan.mp4';
          link.target = '_blank';
          link.rel = 'noreferrer';
          link.click();
          await supabase.storage.from('tiktok-videos').remove(inputPaths);
          completed = true;
          break;
        }
        if (attempt % 6 === 5) {
          setNotice('GitHub Actions masih memproses video… (' + Math.floor((attempt + 1) * 5 / 60) + ' menit)');
        }
      }
      if (!completed) throw new Error('Waktu tunggu website habis. Pekerjaan mungkin masih berjalan; muat ulang daftar video beberapa menit lagi.');
      setNotice('Berhasil! GitHub Actions menggabungkan ' + mergeFiles.length + ' bagian. Hasil disimpan ke galeri dan unduhan dimulai.');
      setMergeFiles(Array(flowPrompts.length).fill(null));
      await loadVideos();
    } catch (error) {
      const detail = error?.message || (typeof error === 'string' ? error : JSON.stringify(error));
      setNotice('Penggabungan melalui GitHub gagal: ' + (detail || 'Tidak ada detail error.'));
    } finally {
      setMergeBusy(false);
    }
  }
  return <div className="studio">
    <section className="panel">
      <div className="panelhead"><div><h2>1. Buat prompt Google Flow</h2><p>Isi detail produk. Website menyusun prompt siap salin untuk Google Flow.</p></div><span className="stepbadge">PROMPT AI</span></div>
      <div className="formgrid">
        <label className="wide">Ambil dari Bank Ide
          <select value={selectedIdeaId} onChange={e=>setSelectedIdeaId(e.target.value)}>
            <option value="">Pilih ide tersimpan…</option>
            {savedIdeas.map(idea=><option key={idea.id} value={idea.id}>{idea.topic} · {idea.status}</option>)}
          </select>
          <button type="button" className="secondary inlinecopy" onClick={loadSelectedIdea} disabled={!selectedIdeaId}>Muat ide ke Video Factory</button>
          <small className="fieldhint">Topik, hook, kerangka, dan naskah dari Riset Ide akan diisikan ke formulir ini.</small>
        </label>
        <label>Nama produk / topik<input value={product} onChange={e=>setProduct(e.target.value)} placeholder="Contoh: botol minum stainless"/></label>
        <label>Target penonton<input value={audience} onChange={e=>setAudience(e.target.value)} placeholder="Contoh: pekerja dan mahasiswa"/></label>
        <label className="wide">Manfaat utama / poin yang boleh disampaikan<textarea value={benefit} onChange={e=>setBenefit(e.target.value)} placeholder="Tuliskan manfaat nyata dan spesifikasi yang sudah dipastikan."/></label>
        <label>Gaya video<input value={style} onChange={e=>setStyle(e.target.value)}/></label>
        <label>Durasi<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>{durations.map(d=><option key={d} value={d}>{formatDuration(d)}</option>)}</select></label>
        <label className="wide">Ajakan (CTA)
          <select value={cta} onChange={e=>setCta(e.target.value)}>
            <option value="Ikuti Info Cerdas untuk mendapatkan tips dan informasi menarik lainnya.">Ikuti akun</option>
            <option value="Simpan video ini agar mudah ditemukan lagi.">Simpan video</option>
            <option value="Bagikan video ini kepada teman atau keluarga.">Bagikan video</option>
            <option value="Tulis pendapat atau pertanyaanmu di kolom komentar.">Tulis komentar</option>
            <option value="Tonton sampai selesai dan ikuti akun ini untuk fakta berikutnya.">Tonton dan ikuti</option>
            <option value="Cek tautan di bio untuk informasi selengkapnya.">Cek tautan di bio</option>
            <option value="Klik keranjang kuning untuk melihat produk.">Klik keranjang kuning</option>
            <option value="Lihat detail produk dan pilih sesuai kebutuhanmu.">Lihat detail produk</option>
          </select>
        </label>
      </div>
      <div className="actions"><button onClick={generatePrompt}>Buat prompt</button><a className="textlink" href="https://labs.google/fx/tools/flow" target="_blank" rel="noreferrer">Buka Google Flow <ExternalLink size={14}/></a></div>
      {prompt && <div className="contentpack">
        <div className="promptbox"><div className="prompthead"><b>1. {flowPrompts.length} prompt Google Flow (Omni 1.2 Flash · 360p)</b><button className="secondary" onClick={copyPrompt}><Copy size={15}/> Salin semua prompt</button></div>
          {flowPrompts.map((part, index) => <div className="flow-part" key={index}><b>Bagian {index + 1} · {Math.round(index * duration / flowPrompts.length)}–{Math.round((index + 1) * duration / flowPrompts.length)} detik</b><textarea readOnly value={part}/><button type="button" className="secondary inlinecopy" onClick={()=>navigator.clipboard.writeText(part).then(()=>setNotice('Prompt bagian ' + (index + 1) + ' disalin.')).catch(()=>setNotice('Silakan salin prompt secara manual.'))}>Salin bagian {index + 1}</button></div>)}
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
      <div className="panelhead"><div><h2>2. Gabungkan Video</h2><p>Jumlah slot mengikuti jumlah prompt yang dibuat berdasarkan durasi target.</p></div><Clapperboard size={22}/></div>
      {!flowPrompts.length ? <div className="empty"><Video size={26}/><p>Buat prompt terlebih dahulu untuk menyiapkan slot video.</p></div> : <>
        <p><b>{flowPrompts.length} bagian</b> · target {formatDuration(duration)} · urutan otomatis</p>
        <div className="merge-grid">{flowPrompts.map((_, index) => <label className="merge-part" key={index}>
          <b>Bagian {index + 1}</b><small>{Math.round(index * duration / flowPrompts.length)}–{Math.round((index + 1) * duration / flowPrompts.length)} detik</small>
          <input type="file" accept="video/mp4,.mp4" onChange={e=>setMergeFiles(old=>old.map((f,i)=>i===index?(e.target.files?.[0]||null):f))}/>
          <small>{mergeFiles[index]?.name || "Belum dipilih"} · MP4 maksimal 50 MB</small>
        </label>)}</div>
        <p className="storagehint">Pilih seluruh klip sesuai urutan. Tiap file maksimal 50 MB dan total seluruh klip maksimal 8 GB. Klip diunggah sementara ke Supabase, lalu GitHub Actions menjalankan FFmpeg di server. Hasil gabungan disimpan otomatis ke Supabase. Video tidak otomatis dipublikasikan ke TikTok.</p>
        <button type="button" disabled={mergeBusy || mergeFiles.length!==flowPrompts.length || mergeFiles.some(f=>!f)} onClick={mergeAndSave}>{mergeBusy ? "Menggabungkan…" : `Kirim ${flowPrompts.length} bagian ke GitHub untuk digabung`}</button>
      </>}
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>3. Hasil video gabungan</h2><p>Hanya video final yang dibuat dari beberapa bagian menggunakan FFmpeg.</p></div><span className="stepbadge">{videos.filter(v=>v.storage_path?.includes('/merged/')).length} VIDEO</span></div>
      {videos.filter(v=>v.storage_path?.includes('/merged/')).length === 0 ? <div className="empty"><Clapperboard size={28}/><p>Belum ada hasil penggabungan. Unggah bagian-bagian video melalui menu Gabungkan Video.</p></div> :
        <div className="videogrid">{videos.filter(v=>v.storage_path?.includes('/merged/')).map(v=><article className="videocard" key={v.id}>
          {v.signedUrl ? <video src={v.signedUrl} controls preload="metadata"/> : <div className="videofallback"><Video size={28}/></div>}
          <div className="videoinfo"><b>{v.video_scripts?.title || 'Video gabungan'}</b><small>HASIL GABUNGAN · {new Date(v.created_at).toLocaleString('id-ID')} · {v.duration_seconds || '-'} detik</small><small>{v.video_scripts?.caption || 'Belum ada caption'}</small><span className="readytag">Hasil final · belum dipublikasikan</span></div>
        </article>)}</div>}
    </section>

    <section className="panel review-panel">
      <div className="panelhead"><div><h2>4. Pemeriksaan sebelum publikasi</h2><p>Tonton video final, periksa isi, lalu simpan caption dan hashtag.</p></div><ShieldCheck size={22}/></div>
      {!selectedReviewVideo ? <div className="empty"><Video size={26}/><p>Belum ada video final untuk diperiksa.</p></div> : <>
        <label className="review-select">Pilih video
          <select value={selectedReviewVideo.id} onChange={e => setSelectedReviewVideoId(e.target.value)}>
            {mergedVideos.map(v => <option key={v.id} value={v.id}>{v.video_scripts?.title || 'Video gabungan'} · {new Date(v.created_at).toLocaleDateString('id-ID')}</option>)}
          </select>
        </label>
        <div className="review-layout">
          <div className="review-preview">
            {selectedReviewVideo.signedUrl ? <video src={selectedReviewVideo.signedUrl} controls preload="metadata"/> : <div className="videofallback"><Video size={28}/></div>}
            <small>{selectedReviewVideo.duration_seconds || '-'} detik · MP4 · belum dipublikasikan</small>
          </div>
          <div className="review-details">
            <label>Caption TikTok<textarea value={reviewCaption} onChange={e => setReviewCaption(e.target.value)} placeholder="Tulis caption video..."/></label>
            <label>Hashtag<input value={reviewHashtags} onChange={e => setReviewHashtags(e.target.value)} placeholder="#InfoMenarik #Edukasi"/></label>
            <button type="button" className="secondary" disabled={reviewSaving || !selectedReviewVideo.script_id} onClick={async () => {
              setReviewSaving(true);
              const tags = reviewHashtags.split(/\s+/).filter(tag => tag.startsWith('#'));
              const { error } = await supabase.from('video_scripts').update({ caption: reviewCaption.trim(), hashtags: tags }).eq('id', selectedReviewVideo.script_id);
              if (error) setNotice('Gagal menyimpan caption dan hashtag: ' + error.message);
              else {
                setVideos(old => old.map(v => v.id === selectedReviewVideo.id ? { ...v, video_scripts: { ...(v.video_scripts || {}), caption: reviewCaption.trim(), hashtags: tags } } : v));
                setNotice('Caption dan hashtag berhasil disimpan ke data video.');
              }
              setReviewSaving(false);
            }}>{reviewSaving ? 'Menyimpan…' : 'Simpan caption & hashtag'}</button>
          </div>
        </div>
        <div className="review-checklist">
          <b>Checklist kelayakan video</b>
          <label><input type="checkbox" checked={reviewChecks.watched} onChange={e => setReviewChecks(s => ({ ...s, watched: e.target.checked }))}/> Saya sudah menonton video dari awal sampai akhir.</label>
          <label><input type="checkbox" checked={reviewChecks.audio} onChange={e => setReviewChecks(s => ({ ...s, audio: e.target.checked }))}/> Suara, musik, dan narasi terdengar jelas.</label>
          <label><input type="checkbox" checked={reviewChecks.facts} onChange={e => setReviewChecks(s => ({ ...s, facts: e.target.checked }))}/> Fakta, klaim, dan informasi sudah saya periksa.</label>
          <label><input type="checkbox" checked={reviewChecks.caption} onChange={e => setReviewChecks(s => ({ ...s, caption: e.target.checked }))}/> Caption dan hashtag sudah sesuai isi video.</label>
          <div className={Object.values(reviewChecks).every(Boolean) ? 'review-status is-ready' : 'review-status'}>
            {Object.values(reviewChecks).every(Boolean) ? 'Pemeriksaan selesai di sesi ini. Video siap masuk tahap penjadwalan.' : 'Centang semua pemeriksaan setelah benar-benar memeriksa video.'}
          </div>
        </div>
      </>}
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
  function generateProfile() {
    const profiles = {
      'Edukasi': [
        { name:'Ruang Ilmu', user:'ruangilmu', bio:'Fakta menarik, ilmu praktis, dan wawasan baru untuk menemani harimu 📚' },
        { name:'Pintar Bareng', user:'pintarbareng', bio:'Belajar sedikit demi sedikit. Tips dan pengetahuan sederhana setiap hari.' },
        { name:'Kelas Ringkas', user:'kelasringkas', bio:'Pengetahuan penting dikemas singkat, jelas, dan mudah dipahami.' },
        { name:'Cerdas Daily', user:'cerdasdaily', bio:'Temukan ide, fakta, dan pelajaran baru yang berguna dalam keseharian.' }
      ],
      'Hiburan': [
        { name:'Ketawa Terus', user:'ketawaterus', bio:'Video seru, cerita lucu, dan hiburan ringan buat bikin harimu cerah 😄' },
        { name:'Pojok Santai', user:'pojoksantai', bio:'Tempat mampir untuk hiburan singkat dan momen yang menghibur.' },
        { name:'Dunia Receh', user:'duniareceh', bio:'Kumpulan hiburan ringan dan hal unik yang bikin senyum.' },
        { name:'Seru Banget', user:'serubanget', bio:'Temukan hal menarik dan hiburan baru. Yuk, ikut seru-seruan!' }
      ],
      'Kuliner': [
        { name:'Dapur Jelajah', user:'dapurjelajah', bio:'Eksplorasi rasa, rekomendasi tempat makan, dan ide menu lezat 🍜' },
        { name:'Lapar Terus', user:'laparterus', bio:'Inspirasi kuliner, jajanan favorit, dan makanan yang wajib dicoba.' },
        { name:'Rasa Nusantara', user:'rasanusantara', bio:'Cerita makanan lokal dan rekomendasi rasa dari berbagai daerah.' },
        { name:'Cicip Yuk', user:'cicipyuk', bio:'Review makanan dan temukan pilihan kuliner menarik di sekitarmu.' }
      ],
      'Bisnis': [
        { name:'Rintis Usaha', user:'rintisusaha', bio:'Ide bisnis realistis, strategi sederhana, dan tips mulai usaha.' },
        { name:'Bisnis Bertumbuh', user:'bisnisbertumbuh', bio:'Belajar mengembangkan usaha lewat insight dan langkah praktis.' },
        { name:'Catatan Cuan', user:'catatancuan', bio:'Wawasan usaha, pemasaran, dan pengelolaan bisnis untuk pemula.' },
        { name:'Peluang Kita', user:'peluangkita', bio:'Inspirasi peluang usaha dan cara mengelolanya dengan lebih baik.' }
      ],
      'Produk dan ulasan': [
        { name:'Cek Sebelum Beli', user:'ceksebelumbeli', bio:'Ulasan fitur, kelebihan, dan hal yang perlu dicek sebelum membeli.' },
        { name:'Pilihan Cermat', user:'pilihancermat', bio:'Temukan referensi produk dan pertimbangan belanja yang bijak.' },
        { name:'Review Apa Aja', user:'reviewapaaja', bio:'Bahas kegunaan produk sehari-hari secara ringkas dan informatif.' },
        { name:'Racik Rekomendasi', user:'racikrekomendasi', bio:'Ide produk menarik dan panduan memilih sesuai kebutuhan.' }
      ],
      'Musik': [
        { name:'Nada Hari Ini', user:'nadahariini', bio:'Cerita musik, rekomendasi lagu, dan suasana dalam setiap nada 🎵' },
        { name:'Ruang Nada', user:'ruangnada', bio:'Temukan inspirasi musik dan pilihan lagu untuk menemani aktivitas.' },
        { name:'Melodi Kita', user:'melodikita', bio:'Berbagi cerita dan rekomendasi musik dari berbagai suasana.' },
        { name:'Putar Lagu', user:'putarlagu', bio:'Teman dengar harian dengan pilihan musik dan cerita menarik.' }
      ],
      'Kecantikan': [
        { name:'Rawat Diri Yuk', user:'rawatdiriyuk', bio:'Tips perawatan sederhana dan inspirasi tampil percaya diri ✨' },
        { name:'Cantik Alami', user:'cantikalami', bio:'Rutinitas perawatan dan ide kecantikan untuk keseharian.' },
        { name:'Beauty Notes', user:'beautynotes', bio:'Catatan seputar skincare, kecantikan, dan perawatan diri.' },
        { name:'Glow Harian', user:'glowharian', bio:'Berbagi inspirasi merawat diri dengan cara yang nyaman.' }
      ],
      'Teknologi': [
        { name:'Tekno Praktis', user:'teknopraktis', bio:'Tips aplikasi, fitur digital, dan teknologi yang mudah dipakai.' },
        { name:'Digi Update', user:'digiupdate', bio:'Info teknologi terbaru dan panduan digital untuk aktivitas harian.' },
        { name:'Ngulik Gadget', user:'ngulikgadget', bio:'Bahas gadget, aplikasi, dan trik teknologi secara sederhana.' },
        { name:'Teknologi Kita', user:'teknologikita', bio:'Kenali perkembangan teknologi dan manfaatnya dalam kehidupan.' }
      ],
      'Gaya hidup': [
        { name:'Hidup Lebih Baik', user:'hiduplebihbaik', bio:'Ide kebiasaan positif dan inspirasi kecil untuk hari yang lebih baik.' },
        { name:'Langkah Harian', user:'langkahharian', bio:'Rutinitas, ide praktis, dan cerita untuk menemani keseharian.' },
        { name:'Ruang Inspirasi', user:'ruanginspirasi', bio:'Temukan sudut pandang dan inspirasi baru dalam hidup.' },
        { name:'Hari Berwarna', user:'hariberwarna', bio:'Berbagi hal sederhana yang membuat keseharian lebih bermakna.' }
      ],
      'Lainnya': [
        { name:'Cerita Kita', user:'ceritakita', bio:'Berbagi cerita, ide unik, dan hal menarik dari sekitar kita.' },
        { name:'Kreasi Harian', user:'kreasiharian', bio:'Kumpulan inspirasi dan karya kreatif untuk menemani harimu.' },
        { name:'Sudut Menarik', user:'sudutmenarik', bio:'Melihat hal biasa dari sudut pandang yang berbeda.' },
        { name:'Temukan Yuk', user:'temukanyuk', bio:'Eksplorasi topik, ide, dan informasi menarik setiap hari.' }
      ]
    };
    const category = profile.category || 'Edukasi';
    const options = profiles[category] || profiles['Edukasi'];
    const available = options.filter(item => item.name !== profile.display_name || item.bio !== profile.bio);
    const chosen = (available.length ? available : options)[Math.floor(Math.random() * (available.length || options.length))];
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    setProfile(p => ({
      ...p,
      category,
      display_name: chosen.name,
      desired_username: chosen.user + suffix,
      bio: chosen.bio
    }));
    setNotice('Profil baru berhasil dibuat. Tekan Generate lagi untuk pilihan berbeda, atau edit sebelum disimpan.');
  }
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
      <div className="actions"><button type="button" className="secondary" onClick={generateProfile}><ImagePlus size={15}/> Generate profil otomatis</button><small className="fieldhint">Membuat nama, username, bio, dan kategori sebagai draf yang bisa diedit.</small></div>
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

function PublicHome() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  const pages = {
    '/about': ['Tentang KBDuit', 'KBDuit adalah workspace berbasis web untuk membantu kreator mengatur akun, menyiapkan materi konten, dan memantau informasi akun yang tersedia. KBDuit bukan bagian dari TikTok dan tidak mengklaim sebagai layanan resmi TikTok.'],
    '/features': ['Fitur KBDuit', 'Fitur dirancang untuk membantu alur kerja kreator dari perencanaan hingga evaluasi konten. Ketersediaan data TikTok mengikuti izin yang diberikan pengguna dan akses API yang disetujui.'],
    '/how-it-works': ['Cara Kerja', 'Pengguna masuk ke dashboard, menghubungkan akun melalui TikTok Login Kit, lalu menggunakan alat pengelolaan konten yang tersedia. Pengguna tetap mengendalikan setiap tindakan publikasi.'],
    '/faq': ['Pertanyaan Umum', 'Informasi mengenai akun, koneksi TikTok, data, konten, dan keamanan penggunaan KBDuit.']
  };
  const page = pages[path];
  return <main className="public-home">
    <header className="public-header">
      <a className="public-brand" href="/"><span className="mark">KD</span><span><b>KBDuit</b><small>CREATOR WORKSPACE</small></span></a>
      <nav className="public-nav"><a href="/about">Tentang</a><a href="/features">Fitur</a><a href="/how-it-works">Cara kerja</a><a href="/faq">FAQ</a></nav>
      <a className="public-login" href="/login">Masuk ke Dashboard <LogIn size={16}/></a>
    </header>
    {page ? <section className="public-page">
      <p className="public-eyebrow">INFORMASI LAYANAN KBDUIT</p>
      <h1>{page[0]}</h1><p className="public-lead">{page[1]}</p>
      {path === '/about' && <>
        <h2>Tujuan layanan</h2><p>KBDuit menyediakan ruang kerja untuk menyimpan daftar akun yang dikelola, mengorganisasi ide, merencanakan jadwal, menyiapkan prompt video, dan melihat riwayat metrik yang tercatat.</p>
        <h2>Hubungan dengan TikTok</h2><p>KBDuit menggunakan TikTok Login Kit agar pengguna dapat mengotorisasi koneksi akun. KBDuit merupakan layanan independen dan tidak dimiliki, disponsori, atau didukung oleh TikTok.</p>
      </>}
      {path === '/features' && <>
        <h2>Pengelolaan akun</h2><p>Simpan akun yang dikelola dan hubungkan akun TikTok melalui alur otorisasi resmi. Koneksi dapat diperbarui dan profil dasar ditampilkan sesuai izin.</p>
        <h2>Riset dan persiapan konten</h2><p>Catat ide, hook, kerangka pembahasan, caption, dan prompt produksi video. Pengguna dapat menyiapkan beberapa bagian klip dan menggabungkannya menjadi satu video.</p>
        <h2>Jadwal dan pemantauan</h2><p>Susun agenda konten serta pantau riwayat pertumbuhan dari data yang benar-benar tersedia. Data contoh pada akun demonstrasi diberi label simulasi.</p>
        <h2>Batasan statistik</h2><p>Informasi profil dan statistik yang berasal dari TikTok hanya dapat dibaca apabila scope terkait telah diberikan dan diizinkan. Jika izin statistik tidak tersedia, KBDuit tidak menampilkan angka statistik seolah-olah berasal dari TikTok.</p>
      </>}
      {path === '/how-it-works' && <>
        <ol className="public-steps"><li><b>Buat sesi</b><span>Masuk ke dashboard KBDuit menggunakan akun yang telah disediakan atau akun pengguna.</span></li><li><b>Hubungkan akun TikTok</b><span>Pilih Hubungkan dengan TikTok, tinjau layar persetujuan TikTok, lalu setujui izin yang diminta.</span></li><li><b>Kelola konten</b><span>Simpan ide, siapkan prompt, atur jadwal, dan unggah klip untuk digabungkan.</span></li><li><b>Tinjau hasil</b><span>Periksa profil dan data yang tersedia di menu Kesehatan Akun atau Growth Monitor.</span></li></ol>
        <p>Pengguna tidak perlu memberikan password TikTok atau kode OTP kepada KBDuit. Otorisasi berlangsung melalui halaman resmi TikTok.</p>
      </>}
      {path === '/faq' && <>
        <h2>Apakah KBDuit memublikasikan video otomatis?</h2><p>Tidak. KBDuit tidak memublikasikan video secara otomatis. Pengguna tetap mengendalikan dan menyetujui publikasi di TikTok.</p>
        <h2>Data apa yang dibaca setelah menghubungkan TikTok?</h2><p>Data yang dibaca bergantung pada izin yang disetujui. Dengan izin user.info.basic, KBDuit dapat mengidentifikasi akun dan menampilkan informasi profil dasar yang disediakan TikTok.</p>
        <h2>Mengapa statistik belum muncul?</h2><p>Statistik seperti jumlah followers, following, likes, dan video memerlukan izin user.info.stats. Jika izin tersebut belum tersedia, statistik tidak akan diklaim sebagai data resmi TikTok.</p>
        <h2>Apakah KBDuit meminta password TikTok?</h2><p>Tidak. Password dan kode OTP dimasukkan langsung pada situs TikTok jika diperlukan, bukan pada KBDuit.</p>
        <h2>Bagaimana menghubungi pengelola?</h2><p>Untuk pertanyaan terkait layanan dan privasi, gunakan informasi kontak yang tercantum pada Kebijakan Privasi.</p>
      </>}
      <div className="public-actions"><a className="public-cta" href="/login">Masuk ke Dashboard <LogIn size={16}/></a><a className="textlink" href="/">Kembali ke halaman utama</a></div>
    </section> : <><section className="public-hero">
      <span className="public-eyebrow">WORKSPACE KREATOR</span>
      <h1>Kelola akun dan persiapan konten dalam satu workspace.</h1>
      <p>KBDuit membantu kreator menyimpan ide, menyiapkan prompt video, mengatur jadwal konten, menggabungkan klip, serta memantau informasi akun yang tersedia.</p>
      <a className="public-cta" href="/login">Masuk ke KBDuit <LogIn size={16}/></a>
      <small className="public-note">KBDuit tidak memublikasikan video secara otomatis. Setiap publikasi tetap dikendalikan pengguna.</small>
    </section>
    <section className="public-section"><div className="public-section-heading"><span className="public-eyebrow">FITUR UTAMA</span><h2>Alat kerja kreator yang terorganisasi</h2><p>Setiap fitur membantu bagian berbeda dari proses produksi dan pengelolaan konten.</p></div>
      <div className="public-features">
        <article><Lightbulb/><h2>Riset Ide</h2><p>Simpan topik, target penonton, hook pembuka, dan kerangka konten dalam bank ide pribadi.</p><a href="/features">Pelajari fitur</a></article>
        <article><Clapperboard/><h2>AI Video Factory</h2><p>Susun prompt video, caption, dan storyboard; unggah klip MP4 dan gabungkan menjadi video final.</p><a href="/features">Pelajari fitur</a></article>
        <article><TrendingUp/><h2>Growth Monitor</h2><p>Lihat riwayat pertumbuhan dari data yang tercatat dan statistik resmi yang tersedia sesuai izin.</p><a href="/features">Pelajari fitur</a></article>
        <article><Users/><h2>Account Manager</h2><p>Kelola daftar akun dalam dashboard pribadi dan hubungkan akun melalui otorisasi TikTok.</p><a href="/how-it-works">Cara kerja</a></article>
      </div>
    </section>
    <section className="public-section public-workflow"><div><span className="public-eyebrow">ALUR PENGGUNAAN</span><h2>Dari perencanaan sampai evaluasi</h2><p>Mulai dengan menghubungkan akun, siapkan ide dan materi, atur agenda, lalu tinjau data yang tersedia.</p><a className="textlink" href="/how-it-works">Lihat panduan lengkap →</a></div><ol className="public-steps"><li><b>Hubungkan akun</b><span>Otorisasi melalui TikTok Login Kit.</span></li><li><b>Siapkan konten</b><span>Kelola ide, prompt, dan klip video.</span></li><li><b>Pantau hasil</b><span>Periksa profil dan metrik yang diizinkan.</span></li></ol></section>
    <section className="public-section public-disclosure"><h2>Transparansi dan kendali pengguna</h2><p>KBDuit hanya membaca informasi TikTok sesuai izin yang diberikan. Ketersediaan statistik tergantung pada scope yang disetujui. KBDuit tidak meminta password atau OTP TikTok dan tidak melakukan publikasi otomatis.</p><div><a href="/about">Tentang KBDuit</a><a href="/faq">Baca FAQ</a></div></section></>}
    <footer className="public-footer"><span>© KBDuit · Creator Workspace</span><span><a href="/about">Tentang</a><a href="/features">Fitur</a><a href="/privacy-policy/">Kebijakan Privasi</a><a href="/terms-of-service/">Ketentuan Layanan</a></span></footer>
  </main>;
}
function IdeaResearch({ session, accounts, setNotice }) {
  const [ideas, setIdeas] = React.useState([]);
  const [topic, setTopic] = React.useState('5 Fakta Menarik yang Jarang Diketahui Banyak Orang');
  const [niche, setNiche] = React.useState('Edukasi dan informasi');
  const [hook, setHook] = React.useState('');
  const [outline, setOutline] = React.useState('');
  const [script, setScript] = React.useState('');
  const [accountId, setAccountId] = React.useState(accounts[0]?.id || '');
  const [busy, setBusy] = React.useState(false);
  const loadIdeas = React.useCallback(async () => {
    const { data, error } = await supabase.from('content_ideas').select('*').order('created_at', { ascending: false }).limit(50);
    if (error) setNotice('Gagal memuat ide konten: ' + error.message);
    else setIdeas(data || []);
  }, [setNotice]);
  React.useEffect(() => { loadIdeas(); }, [loadIdeas]);

  function generateDraft() {
    if (!topic.trim()) { setNotice('Isi topik terlebih dahulu.'); return; }
    const cleanTopic = topic.trim();
    const newHook = 'Kamu mungkin belum tahu hal-hal menarik tentang ' + cleanTopic + '. Simak sampai akhir, karena salah satunya bisa mengejutkanmu!';
    const newOutline = [
      'DURASI TARGET: 30 detik',
      'ADEGAN 1 (0–3 detik): Tampilkan judul besar dan visual yang membuat penasaran.',
      'ADEGAN 2 (3–8 detik): Perkenalkan topik dan jelaskan mengapa penonton perlu tahu.',
      'ADEGAN 3 (8–20 detik): Sampaikan 3 poin utama dengan visual pendukung yang relevan.',
      'ADEGAN 4 (20–26 detik): Berikan kesimpulan atau tips yang bisa langsung diingat.',
      'ADEGAN 5 (26–30 detik): Tampilkan ajakan mengikuti akun Info Cerdas.',
      '',
      'CATATAN RISET: Isi poin dengan fakta yang sudah diperiksa dari sumber tepercaya. Jangan menyajikan placeholder sebagai fakta.'
    ].join('\n');
    const newScript = [
      '[0–3 dtk] ' + newHook,
      '[3–8 dtk] Hari ini kita membahas ' + cleanTopic + '.',
      '[8–20 dtk] Pertama, [masukkan fakta terverifikasi nomor 1]. Kedua, [fakta terverifikasi nomor 2]. Ketiga, [fakta terverifikasi nomor 3].',
      '[20–26 dtk] Jadi, hal terpenting yang perlu kamu ingat adalah [kesimpulan singkat].',
      '[26–30 dtk] Kalau kamu suka informasi singkat dan bermanfaat, ikuti Info Cerdas!'
    ].join('\n');
    setHook(newHook);
    setOutline(newOutline);
    setScript(newScript);
    setNotice('Draft ide dan naskah 30 detik berhasil dibuat. Lengkapi bagian fakta dengan informasi yang sudah diverifikasi sebelum dipublikasikan.');
  }

  async function saveIdea(e) {
    e.preventDefault();
    if (!topic.trim()) return;
    setBusy(true);
    const completeOutline = [outline.trim(), script.trim() ? 'NASKAH NARASI:\n' + script.trim() : ''].filter(Boolean).join('\n\n');
    const { error } = await supabase.from('content_ideas').insert({
      user_id: session.user.id,
      account_id: accountId || null,
      topic: topic.trim(),
      niche: niche.trim() || null,
      hook: hook.trim() || null,
      outline: completeOutline || null,
      status: 'idea'
    });
    if (error) setNotice('Gagal menyimpan ide: ' + error.message);
    else {
      setTopic(''); setHook(''); setOutline(''); setScript('');
      setNotice('Ide, kerangka, dan naskah berhasil disimpan.');
      await loadIdeas();
    }
    setBusy(false);
  }
  async function updateStatus(idea, status) {
    const { error } = await supabase.from('content_ideas').update({ status, updated_at: new Date().toISOString() }).eq('id', idea.id).eq('user_id', session.user.id);
    if (error) setNotice('Gagal memperbarui status: ' + error.message);
    else { setNotice('Status ide diperbarui.'); loadIdeas(); }
  }
  async function removeIdea(idea) {
    if (!window.confirm('Hapus ide "' + idea.topic + '"?')) return;
    const { error } = await supabase.from('content_ideas').delete().eq('id', idea.id).eq('user_id', session.user.id);
    if (error) setNotice('Gagal menghapus ide: ' + error.message);
    else { setNotice('Ide berhasil dihapus.'); loadIdeas(); }
  }
  return <div className="studio">
    <section className="panel">
      <div className="panelhead"><div><h2>Riset & bank ide konten</h2><p>Buat draft ide, hook, kerangka adegan, dan naskah narasi 30 detik secara otomatis.</p></div><span className="stepbadge">IDE + NASKAH</span></div>
      <form className="addform" onSubmit={saveIdea} style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:10}}>
        <input placeholder="Topik ide konten *" value={topic} onChange={e=>setTopic(e.target.value)} required />
        <select value={niche} onChange={e=>setNiche(e.target.value)}><option value="">Pilih niche</option><option>Edukasi dan informasi</option><option>Tips harian</option><option>Review produk</option><option>Hiburan</option><option>Affiliate</option><option>Lainnya</option></select>
        <select value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Simpan sebagai ide umum</option>{accounts.map(a=><option key={a.id} value={a.id}>@{a.handle} {a.display_name ? '· '+a.display_name : ''}</option>)}</select>
        <button type="button" className="secondary" onClick={generateDraft}>Buat ide & naskah otomatis</button>
        <input placeholder="Hook / kalimat pembuka" value={hook} onChange={e=>setHook(e.target.value)} style={{gridColumn:'1 / -1'}} />
        <textarea placeholder="Kerangka / urutan adegan" value={outline} onChange={e=>setOutline(e.target.value)} rows="5" style={{gridColumn:'1 / -1'}} />
        <textarea placeholder="Naskah narasi video 30 detik" value={script} onChange={e=>setScript(e.target.value)} rows="6" style={{gridColumn:'1 / -1'}} />
        <button disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan ide & naskah'}</button>
      </form>
      <p className="storagehint">Generator menyusun draft dan placeholder. Untuk konten fakta, lengkapi dengan fakta yang telah diverifikasi sebelum dipublikasikan.</p>
    </section>
    <section className="panel">
      <div className="panelhead"><div><h2>Daftar ide tersimpan ({ideas.length})</h2><p>Data tersimpan secara privat di akun ini.</p></div><button type="button" className="secondary" onClick={loadIdeas}>Muat ulang</button></div>
      {ideas.length===0 ? <div className="empty">Belum ada ide tersimpan. Buat draft pertama di atas.</div> : <div className="tablewrap"><table><thead><tr><th>Topik</th><th>Hook / kerangka / naskah</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{ideas.map(idea=><tr key={idea.id}><td><b>{idea.topic}</b><small>{idea.niche || 'Tanpa kategori'} · {new Date(idea.created_at).toLocaleDateString('id-ID')}</small></td><td>{idea.hook || '—'}<small style={{whiteSpace:'pre-wrap'}}>{idea.outline || ''}</small></td><td><select value={idea.status} onChange={e=>updateStatus(idea,e.target.value)}><option value="idea">Ide</option><option value="draft">Draft</option><option value="ready">Siap dibuat</option><option value="published">Selesai</option></select></td><td><button type="button" className="secondary" onClick={()=>removeIdea(idea)}>Hapus</button></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}

function GrowthMonitor({ session, accounts, setNotice }) {
  const [history, setHistory] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const loadHistory = React.useCallback(async () => {
    const { data, error } = await supabase.from('growth_history').select('id, account_id, followers_count, target_followers, source, captured_at, tiktok_accounts(handle, display_name)').order('captured_at', { ascending: true }).limit(200);
    if (error) setNotice('Gagal memuat riwayat pertumbuhan: ' + error.message);
    else setHistory(data || []);
    setLoading(false);
  }, [setNotice]);
  React.useEffect(() => { loadHistory(); }, [loadHistory]);
  const latestByAccount = accounts.map(account => {
    const rows = history.filter(row => row.account_id === account.id);
    return { ...account, rows, latest: rows[rows.length - 1] };
  });
  return <section className="panel">
    <div className="panelhead"><div><h2>Growth Monitor</h2><p>Riwayat followers yang tercatat pada dashboard. Data simulasi diberi penanda pada akun demo.</p></div><button type="button" className="secondary" onClick={loadHistory}>Muat ulang</button></div>
    {loading ? <div className="empty">Memuat riwayat pertumbuhan…</div> : latestByAccount.length===0 ? <div className="empty">Belum ada akun yang dipantau.</div> : <div className="tablewrap"><table><thead><tr><th>Akun</th><th>Followers saat ini</th><th>Target</th><th>Perubahan tercatat</th><th>Riwayat</th></tr></thead><tbody>{latestByAccount.map(account=><tr key={account.id}><td><b>@{account.handle}</b>{account.notes?.startsWith('DEMO:') && <small>DATA SIMULASI</small>}</td><td>{Number(account.followers_count||0).toLocaleString('id-ID')}</td><td>{Number(account.target_followers||600).toLocaleString('id-ID')}</td><td>{account.rows.length>1 ? ((account.rows[account.rows.length-1].followers_count-account.rows[0].followers_count)>0?'+':'')+(account.rows[account.rows.length-1].followers_count-account.rows[0].followers_count).toLocaleString('id-ID') : 'Belum cukup data'}</td><td>{account.rows.length ? account.rows.map((row,i)=><small key={row.id}>{new Date(row.captured_at).toLocaleDateString('id-ID')}: {row.followers_count.toLocaleString('id-ID')} ({row.source})</small>) : <small>Belum ada catatan pertumbuhan.</small>}</td></tr>)}</tbody></table></div>}
    <p className="storagehint">Statistik hanya diperbarui dari data yang berhasil dicatat atau diambil melalui izin TikTok. KBDuit tidak menjanjikan kenaikan followers otomatis.</p>
  </section>;
}

function WorkspaceSettings({ session, setNotice }) {
  const [settings, setSettings] = React.useState({ growth_target:600, timezone:'Asia/Jakarta', daily_video_target:1, automation_enabled:false, publishing_requires_approval:true });
  const [busy, setBusy] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  React.useEffect(() => {
    let active = true;
    supabase.from('automation_settings').select('*').eq('user_id', session.user.id).maybeSingle().then(({data,error}) => {
      if (!active) return;
      if (error) setNotice('Gagal memuat pengaturan: ' + error.message);
      else if (data) setSettings({ growth_target:data.growth_target, timezone:data.timezone, daily_video_target:data.daily_video_target, automation_enabled:data.automation_enabled, publishing_requires_approval:data.publishing_requires_approval });
      setBusy(false);
    });
    return () => { active = false; };
  }, [session.user.id, setNotice]);
  async function save(e) {
    e.preventDefault(); setSaving(true);
    const payload = { user_id:session.user.id, growth_target:Number(settings.growth_target), timezone:settings.timezone, daily_video_target:Number(settings.daily_video_target), automation_enabled:settings.automation_enabled, publishing_requires_approval:true };
    const { data:existing, error:readError } = await supabase.from('automation_settings').select('id').eq('user_id',session.user.id).maybeSingle();
    if (readError) { setNotice('Gagal memeriksa pengaturan: ' + readError.message); setSaving(false); return; }
    const result = existing
      ? await supabase.from('automation_settings').update(payload).eq('id',existing.id).eq('user_id',session.user.id)
      : await supabase.from('automation_settings').insert(payload);
    if (result.error) setNotice('Gagal menyimpan pengaturan: ' + result.error.message);
    else setNotice('Pengaturan berhasil disimpan. Persetujuan sebelum publikasi tetap diwajibkan.');
    setSaving(false);
  }
  if (busy) return <section className="panel"><div className="empty">Memuat pengaturan…</div></section>;
  return <section className="panel">
    <div className="panelhead"><div><h2>Pengaturan workspace</h2><p>Atur target pemantauan dan preferensi kerja akun ini.</p></div></div>
    <form onSubmit={save} style={{display:'grid',gap:16,maxWidth:620}}>
      <label>Target followers per akun<input type="number" min="1" max="10000000" value={settings.growth_target} onChange={e=>setSettings(v=>({...v,growth_target:e.target.value}))}/></label>
      <label>Target video per hari<input type="number" min="1" max="50" value={settings.daily_video_target} onChange={e=>setSettings(v=>({...v,daily_video_target:e.target.value}))}/></label>
      <label>Zona waktu<select value={settings.timezone} onChange={e=>setSettings(v=>({...v,timezone:e.target.value}))}><option value="Asia/Jakarta">WIB — Asia/Jakarta</option><option value="Asia/Makassar">WITA — Asia/Makassar</option><option value="Asia/Jayapura">WIT — Asia/Jayapura</option></select></label>
      <label style={{display:'flex',alignItems:'center',gap:10}}><input type="checkbox" checked={settings.automation_enabled} onChange={e=>setSettings(v=>({...v,automation_enabled:e.target.checked}))}/> Aktifkan bantuan otomatis untuk alur kerja (tidak memublikasikan video)</label>
      <div style={{padding:14,border:'1px solid #d8d8d8',borderRadius:10}}><b>Persetujuan publikasi wajib aktif</b><p className="storagehint">Video tidak akan dipublikasikan otomatis. Pengguna tetap meninjau dan menyetujui setiap publikasi. Pengaturan ini dikunci aktif.</p></div>
      <button disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan pengaturan'}</button>
    </form>
  </section>;
}

function ContentSchedule({ session, accounts, setNotice }) {
  const [items, setItems] = React.useState([]);
  const [title, setTitle] = React.useState('');
  const [accountId, setAccountId] = React.useState('');
  const [plannedAt, setPlannedAt] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [readyVideos, setReadyVideos] = React.useState([]);
  const [queueItems, setQueueItems] = React.useState([]);
  const [selectedVideoId, setSelectedVideoId] = React.useState('');
  const [queueAccountId, setQueueAccountId] = React.useState('');
  const [publishAt, setPublishAt] = React.useState('');
  const [queueBusy, setQueueBusy] = React.useState(false);
  const [cancelBusy, setCancelBusy] = React.useState('');
  const [selectedQueueId, setSelectedQueueId] = React.useState('');
  const [prepareCaption, setPrepareCaption] = React.useState('');
  const [prepareHashtags, setPrepareHashtags] = React.useState('');
  const [prepareBusy, setPrepareBusy] = React.useState(false);
  const [publishBusy, setPublishBusy] = React.useState(false);
  const [creatorInfo, setCreatorInfo] = React.useState(null);
  const [publishCapabilities, setPublishCapabilities] = React.useState(null);
  const [creatorInfoBusy, setCreatorInfoBusy] = React.useState(false);
  const [privacyLevel, setPrivacyLevel] = React.useState('');
  const [allowComment, setAllowComment] = React.useState(false);
  const [allowDuet, setAllowDuet] = React.useState(false);
  const [allowStitch, setAllowStitch] = React.useState(false);
  const [musicConsent, setMusicConsent] = React.useState(false);
  const [commercialDisclosure, setCommercialDisclosure] = React.useState(false);
  const [promoteOwnBrand, setPromoteOwnBrand] = React.useState(false);
  const [promoteThirdParty, setPromoteThirdParty] = React.useState(false);
  const [isAigc, setIsAigc] = React.useState(true);

  const load = React.useCallback(async () => {
    const { data, error } = await supabase.from('content_schedule')
      .select('id,title,planned_at,status,notes,account_id,tiktok_accounts(handle)')
      .order('planned_at', { ascending:true }).limit(100);
    if (error) setNotice('Gagal memuat agenda konten: ' + error.message);
    else setItems(data || []);
  }, [setNotice]);

  const loadPublishing = React.useCallback(async () => {
    const [videoResult, queueResult] = await Promise.all([
      supabase.from('generated_videos')
        .select('id,account_id,script_id,storage_path,duration_seconds,created_at,video_scripts(title,caption,hashtags)')
        .eq('render_status','ready').like('storage_path','%/merged/%')
        .order('created_at',{ascending:false}).limit(50),
      supabase.from('publishing_queue')
        .select('id,video_id,account_id,scheduled_at,publish_mode,approval_status,queue_status,platform_post_id,created_at,generated_videos(id,script_id,storage_path,duration_seconds,video_scripts(title,caption,hashtags)),tiktok_accounts(handle)')
        .order('scheduled_at',{ascending:true}).limit(100)
    ]);
    if (videoResult.error) setNotice('Gagal memuat video final: ' + videoResult.error.message);
    else {
      const withUrls = await Promise.all((videoResult.data || []).map(async video => {
        const { data: signed } = await supabase.storage.from('tiktok-videos').createSignedUrl(video.storage_path,3600);
        return { ...video, signedUrl:signed?.signedUrl || '' };
      }));
      setReadyVideos(withUrls);
      if (withUrls.length && !withUrls.some(video => video.id === selectedVideoId)) {
        setSelectedVideoId(withUrls[0].id);
        setQueueAccountId(withUrls[0].account_id || accounts[0]?.id || '');
      }
    }
    if (queueResult.error) setNotice('Gagal memuat antrean publikasi: ' + queueResult.error.message);
    else {
      const withQueueUrls = await Promise.all((queueResult.data || []).map(async item => {
        const path = item.generated_videos?.storage_path;
        if (!path) return { ...item, signedUrl:'' };
        const { data: signed } = await supabase.storage.from('tiktok-videos').createSignedUrl(path,3600);
        return { ...item, signedUrl:signed?.signedUrl || '' };
      }));
      setQueueItems(withQueueUrls);
      if (withQueueUrls.length && !withQueueUrls.some(item => item.id === selectedQueueId)) {
        const next = withQueueUrls.find(item => item.queue_status !== 'cancelled') || withQueueUrls[0];
        setSelectedQueueId(next.id);
        setPrepareCaption(next.generated_videos?.video_scripts?.caption || '');
        setPrepareHashtags((next.generated_videos?.video_scripts?.hashtags || []).join(' '));
      }
    }
  }, [accounts, selectedVideoId, selectedQueueId, setNotice]);

  React.useEffect(() => { load(); loadPublishing(); }, [load, loadPublishing]);

  async function addSchedule(e) {
    e.preventDefault();
    if (!title.trim() || !plannedAt) return;
    setBusy(true);
    const { error } = await supabase.from('content_schedule').insert({
      user_id:session.user.id, account_id:accountId || null, title:title.trim(),
      planned_at:new Date(plannedAt).toISOString(), notes:notes.trim() || null, status:'scheduled'
    });
    if (error) setNotice('Gagal menyimpan agenda: ' + error.message);
    else { setTitle(''); setPlannedAt(''); setNotes(''); setAccountId(''); setNotice('Agenda konten berhasil disimpan.'); await load(); }
    setBusy(false);
  }

  async function changeStatus(item,status) {
    const { error } = await supabase.from('content_schedule').update({status,updated_at:new Date().toISOString()}).eq('id',item.id).eq('user_id',session.user.id);
    if (error) setNotice('Gagal mengubah status agenda: ' + error.message);
    else { setNotice('Status agenda diperbarui.'); load(); }
  }

  async function remove(item) {
    if (!window.confirm('Hapus agenda "' + item.title + '"?')) return;
    const { error } = await supabase.from('content_schedule').delete().eq('id',item.id).eq('user_id',session.user.id);
    if (error) setNotice('Gagal menghapus agenda: ' + error.message);
    else { setNotice('Agenda berhasil dihapus.'); load(); }
  }

  function selectVideo(id) {
    setSelectedVideoId(id);
    const video = readyVideos.find(item => item.id === id);
    if (video?.account_id) setQueueAccountId(video.account_id);
    else if (!queueAccountId && accounts[0]) setQueueAccountId(accounts[0].id);
  }

  async function scheduleVideo(e) {
    e.preventDefault();
    if (!selectedVideoId || !queueAccountId || !publishAt) {
      setNotice('Pilih video final, akun TikTok, serta tanggal dan jam terlebih dahulu.');
      return;
    }
    const scheduledDate = new Date(publishAt);
    if (Number.isNaN(scheduledDate.getTime()) || scheduledDate.getTime() <= Date.now()) {
      setNotice('Pilih waktu penjadwalan yang masih akan datang.');
      return;
    }
    setQueueBusy(true);
    const { error } = await supabase.from('publishing_queue').insert({
      user_id:session.user.id, account_id:queueAccountId, video_id:selectedVideoId,
      scheduled_at:scheduledDate.toISOString(), publish_mode:'draft',
      approval_status:'pending', queue_status:'queued'
    });
    if (error) setNotice('Gagal menyimpan jadwal video: ' + error.message);
    else {
      setPublishAt('');
      setNotice('Jadwal video berhasil disimpan. Ini pengingat/antrean persiapan; KBDuit belum menerbitkan video otomatis ke TikTok.');
      await loadPublishing();
    }
    setQueueBusy(false);
  }

  function chooseQueue(id) {
    setSelectedQueueId(id);
    setCreatorInfo(null); setPrivacyLevel(''); setMusicConsent(false);
    const item = queueItems.find(row => row.id === id);
    setPrepareCaption(item?.generated_videos?.video_scripts?.caption || '');
    setPrepareHashtags((item?.generated_videos?.video_scripts?.hashtags || []).join(' '));
  }

  async function savePublicationPack() {
    const item = queueItems.find(row => row.id === selectedQueueId);
    const scriptId = item?.generated_videos?.script_id;
    if (!item || !scriptId) { setNotice('Naskah video tidak ditemukan. Pilih antrean video yang valid.'); return; }
    setPrepareBusy(true);
    const tags = prepareHashtags.split(/\\s+/).map(tag=>tag.trim()).filter(tag=>tag.startsWith('#'));
    const { error } = await supabase.from('video_scripts').update({caption:prepareCaption.trim(),hashtags:tags,updated_at:new Date().toISOString()})
      .eq('id',scriptId).eq('user_id',session.user.id);
    if (error) setNotice('Gagal menyimpan caption dan hashtag: ' + error.message);
    else { setNotice('Caption dan hashtag berhasil disimpan untuk video ini.'); await loadPublishing(); }
    setPrepareBusy(false);
  }

  async function loadTikTokCreatorInfo() {
    const item = queueItems.find(row => row.id === selectedQueueId);
    if (!item?.account_id) { setNotice('Pilih antrean dengan akun TikTok yang terhubung.'); return; }
    setCreatorInfoBusy(true);
    setCreatorInfo(null);
    setPublishCapabilities(null);
    setPrivacyLevel('');
    setAllowComment(false); setAllowDuet(false); setAllowStitch(false);
    setMusicConsent(false);
    let { data: capabilityData, error: capabilityError } = await supabase.functions.invoke('tiktok-publish-capabilities', { body: { account_id: item.account_id } });
    if (capabilityError || !capabilityData?.ok) {
      setNotice(capabilityData?.error || capabilityError?.message || 'Izin publikasi akun belum dapat dibaca.');
      setCreatorInfoBusy(false);
      return;
    }
    if (capabilityData.access_token_expired) {
      setNotice('Memperbarui koneksi TikTok…');
      const { data: refreshData, error: refreshError } = await supabase.functions.invoke('refresh-tiktok-token', { body: { account_id: item.account_id } });
      if (refreshError || !refreshData?.ok) {
        setNotice(refreshData?.error || refreshError?.message || 'Koneksi TikTok perlu dihubungkan ulang.');
        setPublishCapabilities({ ...capabilityData, account_id: item.account_id });
        setCreatorInfoBusy(false);
        return;
      }
      const refreshed = await supabase.functions.invoke('tiktok-publish-capabilities', { body: { account_id: item.account_id } });
      capabilityData = refreshed.data;
      capabilityError = refreshed.error;
      if (capabilityError || !capabilityData?.ok) {
        setNotice(capabilityData?.error || capabilityError?.message || 'Izin akun belum dapat diperiksa setelah koneksi diperbarui.');
        setCreatorInfoBusy(false);
        return;
      }
    }
    setPublishCapabilities({ ...capabilityData, account_id: item.account_id });
    if (!capabilityData.capabilities?.direct_post) {
      const missing = capabilityData.access_token_expired ? 'Access token kedaluwarsa. Hubungkan ulang akun TikTok.' : 'Izin video.publish belum diberikan pada akun ini. Posting langsung belum bisa digunakan.';
      setNotice(missing + ' Izin saat ini: ' + (capabilityData.granted_scopes || []).join(', '));
      setCreatorInfoBusy(false);
      return;
    }
    const { data, error } = await supabase.functions.invoke('tiktok-creator-info', { body: { account_id: item.account_id } });
    if (error || !data?.ok) {
      setNotice(data?.error || error?.message || 'Informasi izin TikTok belum dapat dimuat.');
    } else {
      setCreatorInfo({ ...data.creator, account_id: item.account_id });
      const max = Number(data.creator?.max_video_post_duration_sec || 0);
      const duration = Number(item.generated_videos?.duration_seconds || 0);
      setNotice(max && duration > max
        ? 'Akun @' + (data.creator.nickname || data.creator.username) + ' hanya dapat memposting video hingga ' + max + ' detik. Video ini ' + duration + ' detik.'
        : 'Izin publikasi akun @' + (data.creator.nickname || data.creator.username) + ' berhasil dimuat.');
    }
    setCreatorInfoBusy(false);
  }

  async function sendToTikTok(mode) {
    const item = queueItems.find(row => row.id === selectedQueueId);
    if (!item?.video_id || !item?.account_id) { setNotice('Video atau akun TikTok pada antrean tidak lengkap.'); return; }
    if (publishCapabilities?.account_id === item.account_id) {
      const allowed = mode === 'direct' ? publishCapabilities.capabilities?.direct_post : publishCapabilities.capabilities?.draft_upload;
      if (!allowed) {
        setNotice(mode === 'direct'
          ? 'Posting langsung belum tersedia: izin video.publish belum diberikan atau token kedaluwarsa.'
          : 'Kirim draft belum tersedia: izin video.upload belum diberikan atau token kedaluwarsa.');
        return;
      }
    }
    if (mode === 'direct') {
      if (!creatorInfo || creatorInfo.account_id !== item.account_id) { setNotice('Muat ulang informasi izin untuk akun antrean yang dipilih.'); return; }
      if (!privacyLevel || !creatorInfo.privacy_level_options?.includes(privacyLevel)) { setNotice('Pilih privasi dari opsi resmi akun TikTok.'); return; }
      if (!musicConsent) { setNotice('Persetujuan penggunaan musik TikTok wajib dicentang.'); return; }
      if (commercialDisclosure && !promoteOwnBrand && !promoteThirdParty) { setNotice('Pilih apakah konten mempromosikan bisnis sendiri atau merek pihak ketiga.'); return; }
      if (promoteThirdParty && privacyLevel === 'SELF_ONLY') { setNotice('Konten bermerek pihak ketiga tidak dapat diatur privat.'); return; }
      const max = Number(creatorInfo.max_video_post_duration_sec || 0);
      const duration = Number(item.generated_videos?.duration_seconds || 0);
      if (max && duration > max) { setNotice('Durasi video melebihi batas akun TikTok (' + max + ' detik).'); return; }
    }
    const label = mode === 'direct' ? 'menerbitkan video langsung ke TikTok' : 'mengirim video sebagai draft ke TikTok';
    if (!window.confirm('Konfirmasi: KBDuit akan ' + label + '. Lanjutkan?')) return;
    setPublishBusy(true);
    const { data, error } = await supabase.functions.invoke('tiktok-publish-video', {
      body: {
        account_id: item.account_id,
        video_id: item.video_id,
        queue_id: item.id,
        mode,
        caption: (prepareCaption.trim() + (prepareHashtags.trim() ? '\n\n' + prepareHashtags.trim() : '')).trim(),
        privacy_level: privacyLevel,
        allow_comment: allowComment,
        allow_duet: allowDuet,
        allow_stitch: allowStitch,
        music_consent: musicConsent,
        brand_content_toggle: commercialDisclosure && promoteThirdParty,
        brand_organic_toggle: commercialDisclosure && promoteOwnBrand,
        is_aigc: isAigc,
        confirm_publish: true
      }
    });
    if (error || !data?.ok) {
      setNotice(data?.error || error?.message || 'TikTok belum menerima video. Periksa izin akun dan koneksi.');
    } else {
      setNotice(data.message + ' ID proses: ' + data.publish_id);
      await loadPublishing();
    }
    setPublishBusy(false);
  }

  async function refreshTikTokStatus() {
    const item = queueItems.find(row => row.id === selectedQueueId);
    if (!item?.platform_post_id || !item?.account_id) { setNotice('Video ini belum dikirim ke TikTok melalui KBDuit.'); return; }
    setPublishBusy(true);
    let { data: capability, error: capabilityError } = await supabase.functions.invoke('tiktok-publish-capabilities', { body: { account_id: item.account_id } });
    if (capabilityError || !capability?.ok) {
      setNotice(capability?.error || capabilityError?.message || 'Koneksi TikTok belum dapat diperiksa.');
      setPublishBusy(false);
      return;
    }
    if (capability.access_token_expired) {
      const { data: refreshed, error: refreshError } = await supabase.functions.invoke('refresh-tiktok-token', { body: { account_id: item.account_id } });
      if (refreshError || !refreshed?.ok) {
        setNotice(refreshed?.error || refreshError?.message || 'Koneksi TikTok perlu diperbarui.');
        setPublishBusy(false);
        return;
      }
    }
    const { data, error } = await supabase.functions.invoke('tiktok-publish-status', { body: { queue_id: item.id } });
    if (error || !data?.ok) setNotice(data?.error || error?.message || 'Status TikTok belum dapat diperiksa.');
    else { setNotice(data.message); await loadPublishing(); }
    setPublishBusy(false);
  }

  async function markManuallyPublished() {
    const item = queueItems.find(row => row.id === selectedQueueId);
    if (!item) { setNotice('Pilih video dari antrean terlebih dahulu.'); return; }
    if (!window.confirm('Konfirmasi bahwa video ini sudah benar-benar dipublikasikan secara manual di TikTok?')) return;
    setPublishBusy(true);
    const { error } = await supabase.from('publishing_queue').update({queue_status:'published',approval_status:'approved',updated_at:new Date().toISOString()})
      .eq('id',item.id).eq('user_id',session.user.id);
    if (error) setNotice('Gagal memperbarui status publikasi: ' + error.message);
    else { setNotice('Status diperbarui: video ditandai sudah terbit berdasarkan konfirmasi manual.'); await loadPublishing(); }
    setPublishBusy(false);
  }

  async function cancelVideo(item) {
    if (!window.confirm('Batalkan jadwal video ini? Video tetap tersimpan di galeri.')) return;
    setCancelBusy(item.id);
    const { error } = await supabase.from('publishing_queue')
      .update({queue_status:'cancelled',updated_at:new Date().toISOString()})
      .eq('id',item.id).eq('user_id',session.user.id);
    if (error) setNotice('Gagal membatalkan jadwal: ' + error.message);
    else { setNotice('Jadwal video dibatalkan. Video tetap aman di galeri.'); await loadPublishing(); }
    setCancelBusy('');
  }

  const selectedVideo = readyVideos.find(video => video.id === selectedVideoId) || null;
  const activeQueue = queueItems.filter(item => item.queue_status !== 'cancelled');
  const selectedQueue = queueItems.find(item => item.id === selectedQueueId) || null;
  return <div className="studio schedule-studio">
    <section className="panel">
      <div className="panelhead"><div><h2>Jadwalkan video final</h2><p>Pilih video yang sudah selesai diperiksa, akun tujuan, serta waktu rencana publikasi.</p></div><CalendarDays size={22}/></div>
      <div className="schedule-warning"><b>Penjadwalan belum berarti publikasi otomatis.</b><span>KBDuit menyimpan antrean dan waktu rencana. Kamu tetap menerbitkan video secara manual di TikTok sampai fitur publikasi resmi tersedia dan diaktifkan.</span></div>
      {readyVideos.length === 0 ? <div className="empty"><Video size={26}/><p>Belum ada video gabungan final. Selesaikan video di AI Video Factory terlebih dahulu.</p></div> : <>
        <form className="schedule-video-form" onSubmit={scheduleVideo}>
          <label>Video final
            <select value={selectedVideoId} onChange={e=>selectVideo(e.target.value)} required>
              {readyVideos.map(video=><option key={video.id} value={video.id}>{video.video_scripts?.title || 'Video gabungan'} · {Number(video.duration_seconds || 0)} detik</option>)}
            </select>
          </label>
          {selectedVideo && <div className="schedule-video-preview">
            {selectedVideo.signedUrl ? <video src={selectedVideo.signedUrl} controls preload="metadata"/> : <div className="videofallback"><Video size={26}/></div>}
            <div><b>{selectedVideo.video_scripts?.title || 'Video gabungan'}</b><small>{Number(selectedVideo.duration_seconds || 0)} detik · MP4 · {new Date(selectedVideo.created_at).toLocaleDateString('id-ID')}</small><small>{selectedVideo.video_scripts?.caption || 'Caption belum diisi'}</small></div>
          </div>}
          <div className="schedule-fields">
            <label>Akun TikTok
              <select value={queueAccountId} onChange={e=>setQueueAccountId(e.target.value)} required>
                <option value="">Pilih akun…</option>
                {accounts.map(account=><option key={account.id} value={account.id}>@{account.handle}{account.display_name ? ' · '+account.display_name : ''}</option>)}
              </select>
            </label>
            <label>Tanggal dan jam rencana
              <input type="datetime-local" value={publishAt} min={new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)} onChange={e=>setPublishAt(e.target.value)} required/>
            </label>
          </div>
          <button type="submit" disabled={queueBusy || !readyVideos.length || !accounts.length}>{queueBusy ? 'Menyimpan jadwal…' : 'Simpan jadwal video'}</button>
        </form>
      </>}
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>Antrean video ({activeQueue.length})</h2><p>Daftar video yang sudah diberi waktu rencana. Urut dari jadwal terdekat.</p></div><button type="button" className="secondary" onClick={loadPublishing}>Muat ulang</button></div>
      {activeQueue.length===0 ? <div className="empty">Belum ada video yang dijadwalkan.</div> : <div className="tablewrap"><table><thead><tr><th>Video</th><th>Waktu rencana</th><th>Akun</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{activeQueue.map(item=><tr key={item.id}>
        <td><b>{item.generated_videos?.video_scripts?.title || 'Video terjadwal'}</b><small>Mode persiapan · {item.queue_status === 'published' ? 'sudah ditandai terbit' : item.queue_status === 'processing' ? 'sedang diproses TikTok' : item.queue_status === 'draft_ready' ? 'draft sudah dikirim ke TikTok' : 'belum dipublikasikan'}</small></td>
        <td>{item.scheduled_at ? new Date(item.scheduled_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'}) : 'Belum ditentukan'}</td>
        <td>{item.tiktok_accounts?.handle ? '@'+item.tiktok_accounts.handle : '—'}</td>
        <td><span className="queue-state">{item.queue_status === 'published' ? 'Terbit' : item.queue_status === 'processing' ? 'Diproses TikTok' : item.queue_status === 'draft_ready' ? 'Draft di TikTok' : item.queue_status === 'failed' ? 'Gagal' : item.approval_status === 'approved' ? 'Disetujui' : 'Menunggu persiapan'}</span><small>Persetujuan: {item.approval_status === 'pending' ? 'menunggu' : item.approval_status}</small></td>
        <td><button type="button" className="secondary" disabled={cancelBusy===item.id || item.queue_status==='published'} onClick={()=>cancelVideo(item)}>{cancelBusy===item.id ? 'Membatalkan…' : 'Batalkan'}</button></td>
      </tr>)}</tbody></table></div>}
    </section>

    <section className="panel publication-panel">
      <div className="panelhead"><div><h2>Persiapan Publikasi</h2><p>Siapkan caption dan hashtag, buka halaman unggah TikTok, lalu konfirmasi setelah video benar-benar tayang.</p></div><ExternalLink size={22}/></div>
      {activeQueue.length===0 ? <div className="empty">Belum ada video dalam antrean. Simpan jadwal video final terlebih dahulu.</div> : <>
        <label className="publication-select">Pilih video antrean
          <select value={selectedQueueId} onChange={e=>chooseQueue(e.target.value)}>
            {queueItems.filter(item=>item.queue_status!=='cancelled').map(item=><option key={item.id} value={item.id}>{item.generated_videos?.video_scripts?.title || 'Video'} · {item.tiktok_accounts?.handle ? '@'+item.tiktok_accounts.handle : 'akun'} · {new Date(item.scheduled_at).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'})}</option>)}
          </select>
        </label>
        {selectedQueue && <>
          <div className="publication-preview">
            {selectedQueue.signedUrl ? <video src={selectedQueue.signedUrl} controls preload="metadata"/> : <div className="videofallback"><Video size={25}/></div>}
            <div><b>{selectedQueue.generated_videos?.video_scripts?.title || 'Video terjadwal'}</b><small>Akun tujuan: @{selectedQueue.tiktok_accounts?.handle || 'belum diketahui'}</small><small>Waktu rencana: {new Date(selectedQueue.scheduled_at).toLocaleString('id-ID',{dateStyle:'full',timeStyle:'short'})}</small><small>Status: {selectedQueue.queue_status === 'published' ? 'Sudah ditandai terbit' : selectedQueue.queue_status === 'processing' ? 'Sedang diproses TikTok' : selectedQueue.queue_status === 'draft_ready' ? 'Draft sudah dikirim ke TikTok — buka TikTok untuk menerbitkan.' : 'Belum dipublikasikan'}</small></div>
          </div>
          <div className="publication-fields">
            <label>Caption TikTok<textarea rows="4" value={prepareCaption} onChange={e=>setPrepareCaption(e.target.value)} placeholder="Tulis caption video…"/></label>
            <label>Hashtag<textarea rows="3" value={prepareHashtags} onChange={e=>setPrepareHashtags(e.target.value)} placeholder="#InfoMenarik #Edukasi"/></label>
          </div>
          <div className="publication-fields">
            <div>
              <button type="button" className="secondary" onClick={loadTikTokCreatorInfo} disabled={creatorInfoBusy || publishBusy}>
                {creatorInfoBusy ? 'Memuat izin akun…' : 'Periksa izin akun TikTok'}
              </button>
              {publishCapabilities && publishCapabilities.account_id === selectedQueue.account_id && <div className="storagehint" style={{marginTop:8}}>
                <b>Izin akun terhubung</b><br/>
                Posting langsung: {publishCapabilities.capabilities?.direct_post ? 'tersedia' : 'belum tersedia (video.publish)'}<br/>
                Kirim draft: {publishCapabilities.capabilities?.draft_upload ? 'tersedia' : 'belum tersedia (video.upload)'}<br/>
                Izin yang aktif: {(publishCapabilities.granted_scopes || []).join(', ') || 'tidak terbaca'}
                {publishCapabilities.access_token_expired ? <><br/>Token kedaluwarsa; hubungkan ulang akun TikTok.</> : null}
              </div>}
              {creatorInfo && <div className="storagehint" style={{marginTop:8}}>
                Akun tujuan: <b>{creatorInfo.nickname || creatorInfo.username}</b> (@{creatorInfo.username})
                <br/>Batas durasi akun: {creatorInfo.max_video_post_duration_sec || '—'} detik
              </div>}
            </div>
            <label>Privasi posting langsung
              <select value={privacyLevel} onChange={e=>setPrivacyLevel(e.target.value)} disabled={!creatorInfo}>
                <option value="">Pilih privasi akun…</option>
                {(creatorInfo?.privacy_level_options || []).map(value=><option key={value} value={value} disabled={promoteThirdParty && value==='SELF_ONLY'}>{value==='PUBLIC_TO_EVERYONE'?'Publik (semua orang)':value==='MUTUAL_FOLLOW_FRIENDS'?'Teman saling mengikuti':value==='FOLLOWER_OF_CREATOR'?'Pengikut':value==='SELF_ONLY'?'Hanya saya':value}</option>)}
              </select>
            </label>
            <div className="publication-consents">
              <b>Izinkan interaksi pada video</b>
              <label><input type="checkbox" checked={allowComment} disabled={!creatorInfo || creatorInfo.comment_disabled} onChange={e=>setAllowComment(e.target.checked)}/> Izinkan komentar {creatorInfo?.comment_disabled?'(dinonaktifkan di pengaturan TikTok)':''}</label>
              <label><input type="checkbox" checked={allowDuet} disabled={!creatorInfo || creatorInfo.duet_disabled} onChange={e=>setAllowDuet(e.target.checked)}/> Izinkan Duet {creatorInfo?.duet_disabled?'(dinonaktifkan di pengaturan TikTok)':''}</label>
              <label><input type="checkbox" checked={allowStitch} disabled={!creatorInfo || creatorInfo.stitch_disabled} onChange={e=>setAllowStitch(e.target.checked)}/> Izinkan Stitch {creatorInfo?.stitch_disabled?'(dinonaktifkan di pengaturan TikTok)':''}</label>
            </div>
            <div className="publication-consents">
              <label><input type="checkbox" checked={isAigc} onChange={e=>setIsAigc(e.target.checked)}/> Video ini dibuat dengan AI (beri label AI-generated)</label>
              <label><input type="checkbox" checked={commercialDisclosure} onChange={e=>{setCommercialDisclosure(e.target.checked); if(!e.target.checked){setPromoteOwnBrand(false);setPromoteThirdParty(false);}}}/> Konten ini mempromosikan bisnis, produk, atau layanan</label>
              {commercialDisclosure && <>
                <label><input type="checkbox" checked={promoteOwnBrand} onChange={e=>setPromoteOwnBrand(e.target.checked)}/> Bisnis/merek saya sendiri (label konten promosi)</label>
                <label><input type="checkbox" checked={promoteThirdParty} disabled={privacyLevel==='SELF_ONLY'} onChange={e=>{setPromoteThirdParty(e.target.checked); if(e.target.checked && privacyLevel==='SELF_ONLY') setPrivacyLevel('');}}/> Merek atau pihak ketiga (label kemitraan berbayar)</label>
                {promoteThirdParty && <small>Konten bermerek pihak ketiga tidak dapat menggunakan privasi “Hanya saya”.</small>}
              </>}
            </div>
            <label className="publication-consent-line">
              <input type="checkbox" checked={musicConsent} onChange={e=>setMusicConsent(e.target.checked)}/>
              {promoteThirdParty ? "By posting, you agree to TikTok's Branded Content Policy and Music Usage Confirmation." : "By posting, you agree to TikTok's Music Usage Confirmation."}
            </label>
          </div>
          <div className="publication-actions">
            <button type="button" onClick={savePublicationPack} disabled={prepareBusy || selectedQueue.queue_status==='published'}>{prepareBusy?'Menyimpan…':'Simpan caption & hashtag'}</button>
            <button type="button" className="secondary" onClick={()=>navigator.clipboard?.writeText(prepareCaption + (prepareHashtags ? '\n\n'+prepareHashtags : '')).then(()=>setNotice('Caption dan hashtag disalin.')).catch(()=>setNotice('Clipboard tidak tersedia; salin teks secara manual.'))}>Salin caption + hashtag</button>
            <button type="button" onClick={()=>sendToTikTok('direct')} disabled={publishBusy || selectedQueue.queue_status==='published' || !creatorInfo || !privacyLevel || !musicConsent || (commercialDisclosure && !promoteOwnBrand && !promoteThirdParty)}>{publishBusy?'Mengirim…':'Posting langsung ke TikTok'}</button>
            <button type="button" className="secondary" onClick={()=>sendToTikTok('draft')} disabled={publishBusy || selectedQueue.queue_status==='published' || publishCapabilities?.account_id !== selectedQueue.account_id || !publishCapabilities.capabilities?.draft_upload}>{publishBusy?'Mengirim…':'Kirim sebagai draft'}</button>
            <button type="button" className="secondary" onClick={()=>window.open('https://www.tiktok.com/upload','_blank','noopener,noreferrer')} disabled={selectedQueue.queue_status==='published'}>Buka unggah TikTok <ExternalLink size={14}/></button>
            <button type="button" className="secondary" onClick={refreshTikTokStatus} disabled={publishBusy || !selectedQueue.platform_post_id}>{publishBusy?'Memeriksa…':'Periksa status TikTok'}</button>
            <button type="button" className="published-button" onClick={markManuallyPublished} disabled={publishBusy || selectedQueue.queue_status==='published'}>{publishBusy?'Memperbarui…':'Tandai sudah dipublikasikan manual'}</button>
          </div>
          <div className="schedule-warning"><b>Posting langsung memerlukan izin video.publish dan audit TikTok.</b><span>Pengiriman draft memerlukan izin video.upload. Jika izin belum disetujui dan diberikan saat akun dihubungkan ulang, KBDuit akan menampilkan pesan dan tidak mengirim video. Untuk posting langsung, hasil awal dapat dibatasi privat sampai audit aplikasi disetujui.</span></div>
        </>}
      </>}
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>Agenda produksi konten</h2><p>Catat ide, riset, atau kegiatan produksi yang belum menjadi video final.</p></div><button type="button" className="secondary" onClick={load}>Muat ulang</button></div>
      <form onSubmit={addSchedule} className="schedule-fields schedule-plan-form">
        <label>Judul agenda<input placeholder="Contoh: Riset fakta untuk video berikutnya" value={title} onChange={e=>setTitle(e.target.value)} required/></label>
        <label>Waktu rencana<input type="datetime-local" value={plannedAt} onChange={e=>setPlannedAt(e.target.value)} required/></label>
        <label>Akun (opsional)<select value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Tanpa akun tertentu</option>{accounts.map(a=><option key={a.id} value={a.id}>@{a.handle}</option>)}</select></label>
        <label>Catatan (opsional)<input value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Catatan produksi"/></label>
        <button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Tambah agenda'}</button>
      </form>
      <div className="panelhead" style={{marginTop:24}}><div><h2>Agenda ({items.length})</h2><p>Urut berdasarkan waktu yang direncanakan.</p></div></div>
      {items.length===0 ? <div className="empty">Belum ada agenda produksi.</div> : <div className="tablewrap"><table><thead><tr><th>Agenda</th><th>Waktu</th><th>Akun</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{items.map(item=><tr key={item.id}><td><b>{item.title}</b><small>{item.notes || ''}</small></td><td>{new Date(item.planned_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})}</td><td>{item.tiktok_accounts?.handle ? '@'+item.tiktok_accounts.handle : '—'}</td><td><select value={item.status} onChange={e=>changeStatus(item,e.target.value)}><option value="draft">Draft</option><option value="scheduled">Terjadwal</option><option value="published">Selesai</option><option value="cancelled">Dibatalkan</option></select></td><td><button type="button" className="secondary" onClick={()=>remove(item)}>Hapus</button></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}

function AccountHealth({ session, accounts, setNotice }) {
  const [metrics, setMetrics] = React.useState([]);
  const [logs, setLogs] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState('');
  const [syncing, setSyncing] = React.useState('');
  const [reauthorizing, setReauthorizing] = React.useState('');
  const [videosByAccount, setVideosByAccount] = React.useState({});
  const [profilesByAccount, setProfilesByAccount] = React.useState({});
  const load = React.useCallback(async () => {
    setLoading(true);
    const [m,l] = await Promise.all([
      supabase.from('account_metrics').select('id,account_id,followers_count,recorded_at').order('recorded_at',{ascending:false}).limit(100),
      supabase.from('activity_logs').select('id,account_id,event_type,message,created_at').order('created_at',{ascending:false}).limit(30)
    ]);
    if (m.error) setNotice('Gagal memuat pemeriksaan metrik: ' + m.error.message);
    else setMetrics(m.data || []);
    if (l.error) setNotice('Gagal memuat log aktivitas: ' + l.error.message);
    else setLogs(l.data || []);
    setLoading(false);
  }, [setNotice]);
  React.useEffect(() => { load(); }, [load]);
  async function refreshConnection(account) {
    setRefreshing(account.id);
    setNotice('Memperbarui koneksi TikTok @' + account.handle + '…');
    try {
      const { data, error } = await supabase.functions.invoke('refresh-tiktok-token', { body: { account_id: account.id } });
      if (error) throw error;
      if (!data?.ok) {
        if (data?.reconnect_required) setNotice(data.error + ' Silakan hubungkan ulang akun ini melalui Login Kit.');
        else setNotice(data?.error || 'Koneksi belum berhasil diperbarui.');
        return;
      }
      setNotice('Berhasil memperbarui token TikTok @' + account.handle + '. Access token aktif sampai ' + new Date(data.access_expires_at).toLocaleString('id-ID') + '. Izin: ' + (data.granted_scopes || []).join(', '));
      await load();
    } catch (error) {
      setNotice('Gagal memperbarui koneksi: ' + (error?.message || 'Periksa jaringan lalu coba lagi.'));
    } finally { setRefreshing(''); }
  }
  async function reauthorizeTikTok(account) {
    setReauthorizing(account.id);
    setNotice('Membuka persetujuan ulang TikTok untuk mengaktifkan izin profil, statistik, dan video…');
    try {
      const { data, error } = await supabase.functions.invoke('tiktok-oauth', { body: { action: 'start' } });
      if (error) throw error;
      if (!data?.authorize_url) throw new Error(data?.error || 'URL otorisasi TikTok tidak tersedia.');
      window.location.assign(data.authorize_url);
    } catch (error) {
      setNotice('Gagal memulai otorisasi ulang: ' + (error?.message || 'Periksa koneksi lalu coba lagi.'));
      setReauthorizing('');
    }
  }
  async function syncTikTok(account) {
    setSyncing(account.id);
    setNotice('Mengambil data profil TikTok @' + account.handle + '…');
    try {
      const { data, error } = await supabase.functions.invoke('sync-tiktok-stats', { body: { account_id: account.id } });
      if (error) throw error;
      if (!data?.ok) {
        setNotice(data?.error || 'Sinkronisasi TikTok belum berhasil.');
        return;
      }
      setProfilesByAccount(current => ({ ...current, [account.id]: {
        bio: data.bio_description || '',
        profileUrl: data.profile_deep_link || '',
        isVerified: data.is_verified === true,
        username: data.username || account.handle,
      }}));
      setVideosByAccount(current => ({ ...current, [account.id]: Array.isArray(data.videos) ? data.videos : [] }));
      const statsText = data.stats_synced
        ? Number(data.followers_count).toLocaleString('id-ID') + ' followers, ' + Number(data.following_count || 0).toLocaleString('id-ID') + ' following, ' + Number(data.likes_count || 0).toLocaleString('id-ID') + ' likes'
        : 'statistik belum tersedia';
      const videosText = data.videos_synced ? (data.videos || []).length + ' video publik dimuat' : 'video publik belum berhasil dimuat';
      setNotice('Sinkronisasi selesai untuk @' + (data.username || account.handle) + ': ' + statsText + '; ' + videosText + '. Izin aktif: ' + (data.granted_scopes || []).join(', '));
      await load();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('kbduit-accounts-refresh'));
    } catch (error) {
      let detail = error?.message || 'Periksa koneksi lalu coba lagi.';
      if (error?.context && typeof error.context.json === 'function') {
        try { const payload = await error.context.json(); detail = payload?.error || payload?.message || detail; } catch {}
      }
      setNotice('Gagal sinkronisasi TikTok: ' + detail);
    } finally { setSyncing(''); }
  }
  const latest = account => metrics.find(m=>m.account_id===account.id);
  const latestLog = account => logs.find(l=>l.account_id===account.id);
  return <section className="panel">
    <div className="panelhead"><div><h2>Kesehatan akun</h2><p>Periksa koneksi, sinkronkan profil, dan ambil statistik resmi dari TikTok sesuai izin.</p></div><button type="button" className="secondary" onClick={load} disabled={loading}>Periksa ulang</button></div>
    {loading ? <div className="empty">Memeriksa data akun…</div> : accounts.length===0 ? <div className="empty">Belum ada akun untuk diperiksa.</div> : <div className="tablewrap"><table><thead><tr><th>Akun</th><th>Koneksi</th><th>Statistik terakhir</th><th>Aktivitas terakhir</th><th>Keterangan / Aksi</th></tr></thead><tbody>{accounts.map(a=>{
      const m=latest(a), log=latestLog(a), connected=a.connection_status==='connected', stamp=m?.recorded_at || a.last_metrics_at, age=stamp ? (Date.now()-new Date(stamp).getTime())/3600000 : null;
      const fresh=age!==null && age<24;
      const profile = profilesByAccount[a.id];
      const videos = videosByAccount[a.id] || [];
      return <tr key={a.id}><td><b>@{a.handle}</b>{a.display_name && <small>{a.display_name}</small>}{profile?.isVerified && <small>✓ Akun terverifikasi</small>}{profile?.bio && <small>{profile.bio}</small>}{profile?.profileUrl && <small><a href={profile.profileUrl} target="_blank" rel="noreferrer">Lihat profil TikTok</a></small>}{a.notes?.startsWith('DEMO:') && <small>DATA SIMULASI</small>}</td><td><small>{connected?'Terhubung':'Belum terhubung'}</small></td><td>{m ? Number(m.followers_count).toLocaleString('id-ID')+' followers' : 'Belum ada metrik'}<small>{stamp ? new Date(stamp).toLocaleString('id-ID') : 'Belum pernah diperbarui'}</small></td><td>{log ? log.message : 'Belum ada aktivitas' }<small>{log ? new Date(log.created_at).toLocaleString('id-ID') : ''}</small></td><td><small>{!connected?'Perlu hubungkan akun melalui Login Kit':fresh?'Data statistik kurang dari 24 jam':'Perlu sinkronkan statistik'}</small>{connected && <div style={{display:'grid',gap:6,marginTop:6}}><button type="button" className="secondary" disabled={!!refreshing || !!syncing || !!reauthorizing} onClick={()=>reauthorizeTikTok(a)}>{reauthorizing===a.id?'Membuka TikTok…':'Otorisasi ulang izin baru'}</button><button type="button" className="secondary" disabled={!!refreshing || !!syncing || !!reauthorizing} onClick={()=>refreshConnection(a)}>{refreshing===a.id?'Memperbarui…':'Perbarui koneksi'}</button><button type="button" disabled={!!refreshing || !!syncing || !!reauthorizing} onClick={()=>syncTikTok(a)}>{syncing===a.id?'Menyinkronkan…':'Sinkronkan TikTok'}</button>{videos.length>0 && <div style={{display:'grid',gap:6,marginTop:6}}><small>Video publik terbaru ({videos.length})</small>{videos.map(video=><a key={video.id} href={video.share_url || video.embed_link || '#'} target="_blank" rel="noreferrer" style={{display:'flex',gap:8,alignItems:'center',textDecoration:'none'}}>{video.cover_image_url && <img src={video.cover_image_url} alt="" style={{width:52,height:68,objectFit:'cover',borderRadius:6}}/>}<span><small>{video.title || video.video_description || 'Video TikTok'}</small><small>{Number(video.duration || 0)} detik</small></span></a>)}</div>}</div>}</td></tr>;
    })}</tbody></table></div>}
    <p className="storagehint">Sinkronisasi membaca data langsung dari TikTok melalui server dan hanya menyimpan kolom yang diizinkan. Jumlah followers, following, likes, dan video memerlukan izin user.info.stats yang telah disetujui serta diberikan saat pengguna menghubungkan ulang akun.</p>
  </section>;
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
  const [editingAccount, setEditingAccount] = React.useState(null);
  const [profileDraft, setProfileDraft] = React.useState({ handle:'', display_name:'', niche:'', bio:'' });
  const [savingProfile, setSavingProfile] = React.useState(false);

  React.useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  React.useEffect(() => {
    if (session && (window.location.pathname === '/login' || window.location.pathname === '/login/')) {
      window.history.replaceState({}, '', '/');
    }
  }, [session]);

  const load = React.useCallback(async () => {
    if (!supabase || !session) return;
    const { data, error } = await supabase.from('tiktok_accounts').select('*').order('created_at', { ascending: false });
    if (error) setNotice(error.message); else setAccounts(data || []);
  }, [session]);

  React.useEffect(() => { load(); }, [load]);

  React.useEffect(() => {
    const refreshAccounts = () => load();
    window.addEventListener('kbduit-accounts-refresh', refreshAccounts);
    return () => window.removeEventListener('kbduit-accounts-refresh', refreshAccounts);
  }, [load]);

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

  function openAccountProfile(account) {
    setEditingAccount(account);
    setProfileDraft({ handle: account.handle || '', display_name: account.display_name || '', niche: account.niche || '', bio: account.bio || '' });
  }

  async function saveAccountProfile(e) {
    e.preventDefault();
    if (!editingAccount) return;
    setSavingProfile(true);
    const cleanHandle = profileDraft.handle.trim().replace(/^@/, '');
    if (!/^[A-Za-z0-9._]{2,24}$/.test(cleanHandle) || cleanHandle.endsWith('.')) {
      setNotice('Username harus 2–24 karakter, hanya huruf, angka, titik, atau garis bawah, dan tidak boleh diakhiri titik.');
      setSavingProfile(false);
      return;
    }
    const updates = {
      handle: cleanHandle,
      display_name: profileDraft.display_name.trim() || null,
      niche: profileDraft.niche.trim() || null,
      bio: profileDraft.bio.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase.from('tiktok_accounts')
      .update(updates)
      .eq('id', editingAccount.id)
      .eq('user_id', session.user.id)
      .select('*')
      .single();
    if (error) {
      setNotice(error.code === '23505' ? 'Username tersebut sudah digunakan oleh akun lain di dashboard ini.' : 'Gagal menyimpan profil akun: ' + error.message);
    } else {
      setAccounts(current => current.map(item => item.id === data.id ? data : item));
      setEditingAccount(data);
      setNotice('Profil KBDuit berhasil disimpan. Username ini hanya mengubah label di dashboard, bukan username asli TikTok. Sinkronisasi TikTok berikutnya akan menampilkan kembali username asli dari TikTok.');
    }
    setSavingProfile(false);
  }

  async function deleteAccount(account) {
    const label = '@' + (account.handle || 'akun ini');
    if (!window.confirm('Hapus ' + label + ' dari dashboard? Akun TikTok asli tetap aman dan otorisasi TikTok tidak dicabut.')) return;
    setLoading(true);
    setNotice('Menghapus data akun dari dashboard…');
    const { error } = await supabase.from('tiktok_accounts')
      .delete()
      .eq('id', account.id)
      .eq('user_id', session.user.id);
    if (error) {
      setNotice('Gagal menghapus akun: ' + error.message);
    } else {
      setAccounts(current => current.filter(item => item.id !== account.id));
      setNotice(label + ' berhasil dihapus dari dashboard. Akun TikTok asli dan koneksi otorisasi tidak berubah.');
    }
    setLoading(false);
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
  const isLoginPath = window.location.pathname === '/login' || window.location.pathname === '/login/';
  if (!session && !isLoginPath) return <PublicHome />;
  if (!session && isLoginPath) return <main className="center"><form className="login" onSubmit={signIn}><a className="login-home-link" href="/">← Kembali ke halaman depan</a><div className="mark">KD</div><p className="eyebrow">WORKSPACE</p><h1>KBDuit</h1><p>Masuk untuk mengelola akun dan pertumbuhan organik.</p><label>Email</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/><button disabled={loading}>{loading ? 'Memproses…' : 'Masuk'} <LogIn size={16}/></button>{notice && <small>{notice}</small>}<small>Admin membuat akun melalui Supabase Authentication.</small></form></main>;

  const total = accounts.length;
  const followers = accounts.reduce((n,a)=>n+(a.followers_count||0),0);
  const reached = accounts.filter(a=>(a.followers_count||0)>=(a.target_followers||600)).length;
  return <div className="app"><aside><div className="brand"><div className="mark">KD</div><div><b>KBDuit</b><small>CREATOR WORKSPACE</small></div></div><nav>{nav.map(([label,Icon])=><button key={label} className={active===label?'selected':''} onClick={()=>setActive(label)}><Icon size={18}/>{label}</button>)}</nav><div className="sidebottom"><small>{session.user.email}</small><button onClick={()=>supabase.auth.signOut()}>Keluar</button></div></aside><main className="content"><header><div><p className="eyebrow">TIKTOK / WORKSPACE</p><h1>{active}</h1></div><span className="status">● Terhubung ke Supabase</span></header>{notice && <div className="notice">{notice}</div>}{active==='AI Video Factory' ? <VideoStudio session={session} accounts={accounts} notice={notice} setNotice={setNotice}/> : active==='Buat Akun TikTok' ? <TikTokAccountSetup session={session} notice={notice} setNotice={setNotice}/> : active==='Riset Ide' ? <IdeaResearch session={session} accounts={accounts} setNotice={setNotice}/> : active==='Growth Monitor' ? <GrowthMonitor session={session} accounts={accounts} setNotice={setNotice}/> : active==='Pengaturan' ? <WorkspaceSettings session={session} setNotice={setNotice}/> : active==='Jadwal Konten' ? <ContentSchedule session={session} accounts={accounts} setNotice={setNotice}/> : active==='Kesehatan Akun' ? <AccountHealth session={session} accounts={accounts} setNotice={setNotice}/> : active==='Overview' || active==='Account Manager' ? <><div className="stats"><article><small>Total akun</small><strong>{total}</strong><span>Akun yang dikelola</span></article><article><small>Total followers</small><strong>{followers.toLocaleString('id-ID')}</strong><span>Gabungan seluruh akun</span></article><article><small>Target tercapai</small><strong>{reached}/{total}</strong><span>Target 600 followers per akun</span></article></div><section className="panel"><div className="panelhead"><div><h2>Daftar akun TikTok</h2><p>Tambah akun milik Anda untuk memantau pertumbuhan.</p></div></div><form className="addform" onSubmit={addAccount}><input placeholder="@username TikTok" value={handle} onChange={e=>setHandle(e.target.value)}/><button>Tambah akun</button></form>
        <div className="actions"><button type="button" onClick={connectTikTok} disabled={loading}>{loading ? 'Memproses…' : 'Hubungkan dengan TikTok'}</button></div>
        <p className="storagehint">Koneksi memakai TikTok Login Kit untuk membaca username, nama profil, dan statistik akun sesuai izin yang Anda setujui. Password dan kode OTP tidak pernah diminta atau disimpan.</p>{accounts.length===0?<div className="empty">Belum ada akun. Tambahkan akun TikTok pertama.</div>:<div className="tablewrap"><table><thead><tr><th>Akun</th><th>Followers</th><th>Target</th><th>Progress</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td><b>@{a.handle}</b>{a.display_name && <small>{a.display_name}</small>}{a.notes?.startsWith('DEMO:') && <small className="demo-note">DATA SIMULASI • belum terhubung ke TikTok</small>}</td><td>{(a.followers_count||0).toLocaleString('id-ID')}</td><td>{a.target_followers}</td><td><div className="progress"><i style={{width:Math.min(100,(a.followers_count||0)/(a.target_followers||600)*100)+'%'}}/></div>{Math.min(100,Math.round((a.followers_count||0)/(a.target_followers||600)*100))}%</td><td>{a.account_status}</td><td><div style={{display:'flex',gap:6,flexWrap:'wrap'}}><button type="button" className="secondary" disabled={loading} onClick={()=>openAccountProfile(a)}>Kelola Profil</button><button type="button" className="secondary" disabled={loading} onClick={()=>deleteAccount(a)}><Trash2 size={14}/> Hapus</button></div></td></tr>)}</tbody></table></div>}
        {editingAccount && <form onSubmit={saveAccountProfile} className="panel profile-editor">
          <div className="profile-editor-head">
            <div><span className="profile-kicker">PENGATURAN AKUN</span><h2>Kelola Profil</h2><p>Atur identitas dan kategori konten untuk perencanaan akun KBDuit.</p></div>
            <button type="button" className="profile-close" onClick={()=>setEditingAccount(null)}>Tutup</button>
          </div>
          <div className="profile-account"><span className="profile-avatar">{(editingAccount.display_name || editingAccount.handle || 'K').slice(0,1).toUpperCase()}</span><div><small>AKUN TIKTOK</small><b>@{editingAccount.handle}</b><span>{editingAccount.display_name || 'Nama tampilan belum diisi'}</span></div><span className="profile-status">{editingAccount.account_status || 'active'}</span></div>
          <div className="profile-section-title"><span>01</span><div><b>Identitas akun</b><small>Nama yang digunakan untuk mengelola akun di KBDuit.</small></div></div>
          <div className="profile-fields">
            <label className="profile-field"><span>Username TikTok</span><input value={profileDraft.handle} onChange={e=>setProfileDraft(p=>({...p,handle:e.target.value.replace(/^@/, '')}))} placeholder="Contoh: infocerdas.harian" maxLength={24}/><small>Bisa diedit sebagai label di KBDuit. Tidak mengubah username asli TikTok.</small></label>
            <label className="profile-field"><span>Nama tampilan</span><input value={profileDraft.display_name} onChange={e=>setProfileDraft(p=>({...p,display_name:e.target.value}))} placeholder="Contoh: Info Cerdas" maxLength={60}/><small>Nama tampilan untuk catatan dan perencanaan di KBDuit.</small></label>
          </div>
          <div className="profile-section-title"><span>02</span><div><b>Strategi konten</b><small>Pilih topik utama yang akan dibahas akun.</small></div></div>
          <div className="profile-fields">
            <label className="profile-field profile-field-wide"><span>Kategori konten</span><select value={profileDraft.niche} onChange={e=>setProfileDraft(p=>({...p,niche:e.target.value}))}><option value="">Pilih kategori</option><option value="Edukasi dan informasi">Edukasi dan informasi</option><option value="Tips harian">Tips harian</option><option value="Review produk">Review produk</option><option value="Affiliate">Affiliate</option><option value="Hiburan">Hiburan</option><option value="Teknologi">Teknologi</option><option value="Kuliner">Kuliner</option><option value="Lainnya">Lainnya</option></select></label>
            <label className="profile-field profile-field-wide"><span>Bio / deskripsi profil <small className="profile-counter">{profileDraft.bio.length}/80</small></span><textarea rows="3" maxLength={80} value={profileDraft.bio} onChange={e=>setProfileDraft(p=>({...p,bio:e.target.value}))} placeholder="Contoh: Tips dan informasi menarik setiap hari."/></label>
          </div>
          <div className="profile-info"><b>Catatan username</b><p>Username di sini hanya untuk penamaan akun di KBDuit. Username asli TikTok tidak dapat diubah dari dashboard. Saat sinkronisasi TikTok berikutnya, username dashboard akan disesuaikan kembali dengan username asli dari TikTok.</p></div>
          <div className="profile-footer"><span>Pastikan data sudah benar sebelum disimpan.</span><button type="submit" disabled={savingProfile}>{savingProfile?'Menyimpan…':'Simpan Profil'}</button></div>
        </form>}
        </section></>:<section className="panel placeholder"><h2>{active}</h2><p>Modul ini disiapkan untuk tahap berikutnya. Fondasi akun, autentikasi, dan database sudah tersedia.</p></section>}</main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
