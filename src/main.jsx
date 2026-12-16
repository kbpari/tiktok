import React from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { LayoutDashboard, Users, Lightbulb, Clapperboard, CalendarDays, TrendingUp, ShieldCheck, Settings, LogIn } from 'lucide-react';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;

const nav = [
  ['Overview', LayoutDashboard], ['Account Manager', Users], ['Riset Ide', Lightbulb],
  ['AI Video Factory', Clapperboard], ['Jadwal Konten', CalendarDays],
  ['Growth Monitor', TrendingUp], ['Kesehatan Akun', ShieldCheck], ['Pengaturan', Settings]
];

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
  return <div className="app"><aside><div className="brand"><div className="mark">TG</div><div><b>Growth Manager</b><small>CREATOR WORKSPACE</small></div></div><nav>{nav.map(([label,Icon])=><button key={label} className={active===label?'selected':''} onClick={()=>setActive(label)}><Icon size={18}/>{label}</button>)}</nav><div className="sidebottom"><small>{session.user.email}</small><button onClick={()=>supabase.auth.signOut()}>Keluar</button></div></aside><main className="content"><header><div><p className="eyebrow">TIKTOK / WORKSPACE</p><h1>{active}</h1></div><span className="status">● Terhubung ke Supabase</span></header>{notice && <div className="notice">{notice}</div>}{active==='Overview' || active==='Account Manager' ? <><div className="stats"><article><small>Total akun</small><strong>{total}</strong><span>Akun yang dikelola</span></article><article><small>Total followers</small><strong>{followers.toLocaleString('id-ID')}</strong><span>Gabungan seluruh akun</span></article><article><small>Target tercapai</small><strong>{reached}/{total}</strong><span>Target 600 followers per akun</span></article></div><section className="panel"><div className="panelhead"><div><h2>Daftar akun TikTok</h2><p>Tambah akun milik Anda untuk memantau pertumbuhan.</p></div></div><form className="addform" onSubmit={addAccount}><input placeholder="@username TikTok" value={handle} onChange={e=>setHandle(e.target.value)}/><button>Tambah akun</button></form>{accounts.length===0?<div className="empty">Belum ada akun. Tambahkan akun TikTok pertama.</div>:<div className="tablewrap"><table><thead><tr><th>Akun</th><th>Followers</th><th>Target</th><th>Progress</th><th>Status</th></tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td>@{a.handle}</td><td>{a.followers_count.toLocaleString('id-ID')}</td><td>{a.target_followers}</td><td><div className="progress"><i style={{width:Math.min(100,a.followers_count/a.target_followers*100)+'%'}}/></div>{Math.min(100,Math.round(a.followers_count/a.target_followers*100))}%</td><td>{a.account_status}</td></tr>)}</tbody></table></div>}</section></>:<section className="panel placeholder"><h2>{active}</h2><p>Modul ini disiapkan untuk tahap berikutnya. Fondasi akun, autentikasi, dan database sudah tersedia.</p></section>}</main></div>;
}
createRoot(document.getElementById('root')).render(<App/>);
