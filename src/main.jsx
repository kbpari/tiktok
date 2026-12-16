import React from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { LayoutDashboard, Users, Lightbulb, Clapperboard, CalendarDays, TrendingUp, ShieldCheck, Settings, LogIn, Copy, UploadCloud, Video, ExternalLink, RefreshCw } from 'lucide-react';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;

const nav = [
  ['Overview', LayoutDashboard], ['Account Manager', Users], ['Riset Ide', Lightbulb],
  ['AI Video Factory', Clapperboard], ['Jadwal Konten', CalendarDays],
  ['Growth Monitor', TrendingUp], ['Kesehatan Akun', ShieldCheck], ['Pengaturan', Settings]
];

const durations = [15, 30, 45, 60, 90];

function buildFlowPrompt({ product, audience, benefit, style, duration, cta }) {
  const name = product.trim() || 'the featured product';
  const who = audience.trim() || 'Indonesian TikTok viewers';
  const why = benefit.trim() || 'show the product clearly and communicate its practical value';
  const action = cta.trim() || 'Check the product details and learn more';
  return `Create a ${duration}-second vertical TikTok product video (9:16, 1080x1920) for ${name}.

TARGET AUDIENCE: ${who}.
MAIN BENEFIT: ${why}.
VISUAL STYLE: ${style}.

STORY STRUCTURE:
- Opening 0-3 seconds: a strong visual hook that immediately catches attention.
- Middle section: show the product clearly in realistic use, with close-up details and 2-3 smooth scene changes. Demonstrate the benefit without making unsupported claims.
- Ending: a clear, friendly call to action: "${action}".

PRODUCTION DIRECTION:
Photorealistic commercial video, natural Indonesian setting and relatable people, professional lighting, smooth camera movement, crisp product details, clean composition, engaging pacing, consistent product appearance across every shot. Leave safe space for subtitles. Use Indonesian voice-over if supported, with natural conversational delivery and subtle background music. Keep the full video within ${duration} seconds.

IMPORTANT: Do not invent certifications, testimonials, discounts, prices, health benefits, or product specifications. Do not generate fake logos or garbled on-screen text. Avoid watermarks, distorted hands, duplicated products, and abrupt transitions. Keep the product as the main subject throughout.`;
}

function VideoStudio({ session, accounts, notice, setNotice }) {
  const [product, setProduct] = React.useState('');
  const [audience, setAudience] = React.useState('Pengguna TikTok di Indonesia');
  const [benefit, setBenefit] = React.useState('');
  const [style, setStyle] = React.useState('Realistis, modern, sinematik, dan menarik');
  const [duration, setDuration] = React.useState(30);
  const [cta, setCta] = React.useState('Lihat detail produk sekarang');
  const [prompt, setPrompt] = React.useState('');
  const [caption, setCaption] = React.useState('');
  const [accountId, setAccountId] = React.useState('');
  const [file, setFile] = React.useState(null);
  const [preview, setPreview] = React.useState('');
  const [videos, setVideos] = React.useState([]);
  const [busy, setBusy] = React.useState(false);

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
    const next = buildFlowPrompt({ product, audience, benefit, style, duration, cta });
    setPrompt(next);
    setNotice('Prompt Google Flow berhasil dibuat. Salin prompt, lalu buat video di Google Flow.');
  }

  async function copyPrompt() {
    if (!prompt) return;
    try { await navigator.clipboard.writeText(prompt); setNotice('Prompt berhasil disalin.'); }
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
    const tags = ['#TikTok', '#Rekomendasi', '#Produk'];
    const defaultCaption = caption.trim() || `${product.trim()} — ${cta.trim() || 'Lihat detailnya sekarang'}`;
    let scriptId = null;
    try {
      const { data: script, error: scriptError } = await supabase.from('video_scripts').insert({
        user_id: userId, account_id: accountId || null, title: product.trim(),
        script_text: prompt || `Video hasil Google Flow untuk: ${product.trim()}`,
        caption: defaultCaption, hashtags: tags, language: 'id', status: 'ready'
      }).select('id').single();
      if (scriptError) throw scriptError;
      scriptId = script.id;

      const { error: uploadError } = await supabase.storage.from('tiktok-videos').upload(path, file, {
        contentType: 'video/mp4', cacheControl: '3600', upsert: false
      });
      if (uploadError) throw uploadError;

      const { error: rowError } = await supabase.from('generated_videos').insert({
        user_id: userId, account_id: accountId || null, script_id: scriptId,
        storage_path: path, render_status: 'ready', duration_seconds: duration,
        width: 1080, height: 1920, format: 'mp4'
      });
      if (rowError) {
        await supabase.storage.from('tiktok-videos').remove([path]);
        throw rowError;
      }
      setNotice('Video berhasil diunggah dan disimpan. Video belum dipublikasikan ke TikTok.');
      setFile(null); setPreview(''); event.target.reset();
      await loadVideos();
    } catch (error) {
      if (scriptId) await supabase.from('video_scripts').delete().eq('id', scriptId);
      setNotice(error.message || 'Upload gagal.');
    } finally { setBusy(false); }
  }

  return <div className="studio">
    <section className="panel">
      <div className="panelhead"><div><h2>1. Buat prompt Google Flow</h2><p>Isi detail produk. Website menyusun prompt siap salin untuk Google Flow.</p></div><span className="stepbadge">PROMPT AI</span></div>
      <div className="formgrid">
        <label>Nama produk / topik<input value={product} onChange={e=>setProduct(e.target.value)} placeholder="Contoh: botol minum stainless"/></label>
        <label>Target penonton<input value={audience} onChange={e=>setAudience(e.target.value)} placeholder="Contoh: pekerja dan mahasiswa"/></label>
        <label className="wide">Manfaat utama / poin yang boleh disampaikan<textarea value={benefit} onChange={e=>setBenefit(e.target.value)} placeholder="Tuliskan manfaat nyata dan spesifikasi yang sudah dipastikan."/></label>
        <label>Gaya video<input value={style} onChange={e=>setStyle(e.target.value)}/></label>
        <label>Durasi<select value={duration} onChange={e=>setDuration(Number(e.target.value))}>{durations.map(d=><option key={d} value={d}>{d} detik</option>)}</select></label>
        <label className="wide">Ajakan (CTA)<input value={cta} onChange={e=>setCta(e.target.value)}/></label>
      </div>
      <div className="actions"><button onClick={generatePrompt}>Buat prompt</button><a className="textlink" href="https://labs.google/fx/tools/flow" target="_blank" rel="noreferrer">Buka Google Flow <ExternalLink size={14}/></a></div>
      {prompt && <div className="promptbox"><div className="prompthead"><b>Prompt siap digunakan</b><button className="secondary" onClick={copyPrompt}><Copy size={15}/> Salin prompt</button></div><textarea readOnly value={prompt}/></div>}
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>2. Upload hasil Google Flow</h2><p>Setelah video selesai dibuat di Google Flow, simpan sebagai MP4 lalu unggah di sini.</p></div><UploadCloud size={22}/></div>
      <form onSubmit={uploadVideo}>
        <div className="formgrid">
          <label>Akun TikTok tujuan (opsional)<select value={accountId} onChange={e=>setAccountId(e.target.value)}><option value="">Pilih nanti</option>{accounts.map(a=><option key={a.id} value={a.id}>@{a.handle}</option>)}</select></label>
          <label>Caption video<input value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Tulis caption untuk TikTok"/></label>
        </div>
        <label className="uploadzone"><UploadCloud size={28}/><b>{file ? file.name : 'Pilih video MP4 dari komputer'}</b><span>{file ? `${(file.size / 1024 / 1024).toFixed(1)} MB · siap diunggah` : 'MP4 · maksimal 50 MB per file'}</span><input type="file" accept="video/mp4,.mp4" onChange={chooseFile}/></label>
        {preview && <video className="localpreview" src={preview} controls/>}
        <div className="actions"><button type="submit" disabled={busy || !file}>{busy ? 'Mengunggah…' : 'Upload dan simpan video'}</button><button type="button" className="secondary" onClick={loadVideos}><RefreshCw size={14}/> Muat ulang daftar</button></div>
      </form>
      <p className="storagehint">Penyimpanan privat Supabase. Maksimum upload mengikuti batas bucket 50 MB; video tidak otomatis dipublikasikan.</p>
    </section>

    <section className="panel">
      <div className="panelhead"><div><h2>3. Video tersimpan</h2><p>Video yang sudah diunggah akan muncul di sini. Tautan pratinjau berlaku sementara.</p></div><span className="stepbadge">{videos.length} VIDEO</span></div>
      {videos.length === 0 ? <div className="empty"><Video size={28}/><p>Belum ada video. Buat prompt dan unggah video pertama Anda.</p></div> :
        <div className="videogrid">{videos.map(v=><article className="videocard" key={v.id}>
          {v.signedUrl ? <video src={v.signedUrl} controls preload="metadata"/> : <div className="videofallback"><Video size={28}/></div>}
          <div className="videoinfo"><b>{v.video_scripts?.title || 'Video TikTok'}</b><small>{new Date(v.created_at).toLocaleString('id-ID')} · {v.duration_seconds || '-'} detik</small><small>{v.video_scripts?.caption || 'Belum ada caption'}</small><span className="readytag">Siap ditinjau · belum dipublikasikan</span></div>
        </article>)}</div>}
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

  if (!supabase) return <main className="center"><section className="login"><h1>Konfigurasi diperlukan</h1><p>Isi VITE_SUPABASE_ANON_KEY pada environment Cloudflare Pages. Jangan pernah memasukkan service role key ke frontend.</p></section></main>;
  if (!session) return <main className="center"><form className="login" onSubmit={signIn}><div className="mark">TG</div><p className="eyebrow">WORKSPACE</p><h1>TikTok Growth Manager</h1><p>Masuk untuk mengelola akun dan pertumbuhan organik.</p><label>Email</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/><label>Password</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/><button disabled={loading}>{loading ? 'Memproses…' : 'Masuk'} <LogIn size={16}/></button>{notice && <small>{notice}</small>}<small>Admin membuat akun melalui Supabase Authentication.</small></form></main>;

  const total = accounts.length;
  const followers = accounts.reduce((n,a)=>n+(a.followers_count||0),0);
  const reached = accounts.filter(a=>(a.followers_count||0)>=(a.target_followers||600)).length;
  return <div className="app"><aside><div className="brand"><div className="mark">TG</div><div><b>Growth Manager</b><small>CREATOR WORKSPACE</small></div></div><nav>{nav.map(([label,Icon])=><button key={label} className={active===label?'selected':''} onClick={()=>setActive(label)}><Icon size={18}/>{label}</button>)}</nav><div className="sidebottom"><small>{session.user.email}</small><button onClick={()=>supabase.auth.signOut()}>Keluar</button></div></aside><main className="content"><header><div><p className="eyebrow">TIKTOK / WORKSPACE</p><h1>{active}</h1></div><span className="status">● Terhubung ke Supabase</span></header>{notice && <div className="notice">{notice}</div>}{active==='AI Video Factory' ? <VideoStudio session={session} accounts={accounts} notice={notice} setNotice={setNotice}/> : active==='Overview' || active==='Account Manager' ? <><div className="stats"><article><small>Total akun</small><strong>{total}</strong><span>Akun yang dikelola</span></article><article><small>Total followers</small><strong>{followers.toLocaleString('id-ID')}</strong><span>Gabungan seluruh akun</span></article><article><small>Target tercapai</small><strong>{reached}/{total}</strong><span>Target 600 followers per akun</span></article></div><section className="panel"><div className="panelhead"><div><h2>Daftar akun TikTok</h2><p>Tambah akun milik Anda untuk memantau pertumbuhan.</p></div></div><form className="addform" onSubmit={addAccount}><input placeholder="@username TikTok" value={handle} onChange={e=>setHandle(e.target.value)}/><button>Tambah akun</button></form>{accounts.length===0?<div className="empty">Belum ada akun. Tambahkan akun TikTok pertama.</div>:<div className="tablewrap"><table><thead><tr><th>Akun</th><th>Followers</th><th>Target</th><th>Progress</th><th>Status</th></tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td>@{a.handle}</td><td>{(a.followers_count||0).toLocaleString('id-ID')}</td><td>{a.target_followers}</td><td><div className="progress"><i style={{width:Math.min(100,(a.followers_count||0)/(a.target_followers||600)*100)+'%'}}/></div>{Math.min(100,Math.round((a.followers_count||0)/(a.target_followers||600)*100))}%</td><td>{a.account_status}</td></tr>)}</tbody></table></div>}</section></>:<section className="panel placeholder"><h2>{active}</h2><p>Modul ini disiapkan untuk tahap berikutnya. Fondasi akun, autentikasi, dan database sudah tersedia.</p></section>}</main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
