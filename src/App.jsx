import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import {
  LayoutDashboard, ArrowLeftRight, BookOpen, ChartNoAxesCombined, Users,
  Settings, LogOut, Plus, Search, Bell, Wallet, TrendingUp, TrendingDown,
  Clock3, CheckCircle2, XCircle, Menu, X, ShieldCheck, Download, ChevronDown,
  CalendarDays, CircleHelp, Landmark, FileText, LoaderCircle
} from 'lucide-react'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null
const money = n => new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(Number(n||0))
const dateLabel = d => new Date(d+'T00:00:00').toLocaleDateString('id-ID',{day:'2-digit',month:'short',year:'numeric'})
const roleNames = { chair:'Ketua', treasurer:'Bendahara', secretary:'Sekretaris', operator:'Operator', member:'Anggota' }

function App() {
  const [session,setSession] = useState(null)
  const [authLoading,setAuthLoading] = useState(true)
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [authMode,setAuthMode] = useState('login')
  const [authError,setAuthError] = useState('')
  const [busy,setBusy] = useState(false)
  const [profile,setProfile] = useState(null)
  const [membership,setMembership] = useState(null)
  const [org,setOrg] = useState(null)
  const [transactions,setTransactions] = useState([])
  const [categories,setCategories] = useState([])
  const [openingBalance,setOpeningBalance] = useState(0)
  const [page,setPage] = useState('dashboard')
  const [mobileNav,setMobileNav] = useState(false)
  const [showForm,setShowForm] = useState(false)
  const [notice,setNotice] = useState('')
  const [form,setForm] = useState({direction:'income',amount:'',transaction_date:new Date().toISOString().slice(0,10),category_id:'',description:''})

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return }
    let active = true
    const safetyTimer = window.setTimeout(() => {
      if (active) {
        setAuthLoading(false)
        setAuthError('Koneksi autentikasi membutuhkan waktu terlalu lama. Silakan coba masuk kembali.')
      }
    }, 8000)

    supabase.auth.getSession()
      .then(({data, error}) => {
        if (!active) return
        window.clearTimeout(safetyTimer)
        if (error) setAuthError('Sesi belum dapat diperiksa: ' + error.message)
        setSession(data?.session || null)
        setAuthLoading(false)
      })
      .catch(error => {
        if (!active) return
        window.clearTimeout(safetyTimer)
        setAuthError('Tidak dapat menghubungi layanan autentikasi: ' + (error?.message || 'Kesalahan koneksi'))
        setAuthLoading(false)
      })

    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,next)=>setSession(next))
    return () => {
      active = false
      window.clearTimeout(safetyTimer)
      subscription.unsubscribe()
    }
  },[])

  useEffect(() => { if(session) loadWorkspace(); else {setProfile(null);setMembership(null);setOrg(null);setTransactions([])} },[session])

  async function loadWorkspace() {
    if(!supabase || !session?.user) return
    setBusy(true); setNotice('')
    const uid = session.user.id
    const [{data:p},{data:m,error:me}] = await Promise.all([
      supabase.from('profiles').select('*').eq('id',uid).maybeSingle(),
      supabase.from('memberships').select('*, organizations(*)').eq('user_id',uid).eq('status','active').limit(1).maybeSingle()
    ])
    setProfile(p || {full_name:session.user.user_metadata?.full_name || session.user.email})
    if(me) setNotice('Belum ada organisasi aktif pada akun ini. Minta Ketua atau pengelola platform mengundang akun Anda.')
    setMembership(m || null); setOrg(m?.organizations || null)
    if(m?.organization_id) {
      const [{data:t,error:te},{data:c},{data:periods}] = await Promise.all([
        supabase.from('cash_transactions').select('*').eq('organization_id',m.organization_id).order('transaction_date',{ascending:false}).limit(300),
        supabase.from('transaction_categories').select('*').eq('organization_id',m.organization_id).eq('is_active',true),
        supabase.from('accounting_periods').select('opening_balance').eq('organization_id',m.organization_id).eq('status','open').order('start_date',{ascending:false}).limit(1)
      ])
      if(te) setNotice('Data kas belum dapat dimuat: '+te.message)
      setTransactions(t || []); setCategories(c || []); setOpeningBalance(Number(periods?.[0]?.opening_balance || 0))
    }
    setBusy(false)
  }

  async function signIn(e) {
    e.preventDefault(); setAuthError(''); setBusy(true)
    const {error} = authMode==='login'
      ? await supabase.auth.signInWithPassword({email,password})
      : await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}})
    setBusy(false)
    if(error) setAuthError(error.message)
    else if(authMode==='register') setAuthError('Pendaftaran diterima. Periksa email untuk verifikasi. Akses organisasi diberikan melalui undangan Ketua.')
  }
  async function signOut(){ await supabase.auth.signOut(); setPage('dashboard') }

  const approved = transactions.filter(t=>t.status==='approved')
  const income = approved.filter(t=>t.direction==='income').reduce((s,t)=>s+Number(t.amount),0)
  const expense = approved.filter(t=>t.direction==='expense').reduce((s,t)=>s+Number(t.amount),0)
  const balance = openingBalance + income-expense
  const pending = transactions.filter(t=>t.status==='submitted')
  const canEnter = ['chair','treasurer','operator'].includes(membership?.role)
  const canApprove = membership?.role==='chair'
  const nav = [
    {id:'dashboard',label:'Dashboard',icon:LayoutDashboard},
    {id:'transactions',label:'Transaksi',icon:ArrowLeftRight},
    {id:'cashbook',label:'Buku Kas',icon:BookOpen},
    {id:'reports',label:'Laporan',icon:ChartNoAxesCombined},
    {id:'members',label:'Anggota & Akses',icon:Users},
    {id:'settings',label:'Pengaturan',icon:Settings}
  ]

  async function saveTransaction(e) {
    e.preventDefault()
    if(!membership || !canEnter) return
    setBusy(true)
    const payload={organization_id:membership.organization_id,direction:form.direction,amount:Number(form.amount),transaction_date:form.transaction_date,category_id:form.category_id||null,description:form.description,created_by:session.user.id,status:'submitted'}
    const {error}=await supabase.from('cash_transactions').insert(payload)
    setBusy(false)
    if(error) setNotice('Transaksi gagal disimpan: '+error.message)
    else {setNotice('Transaksi berhasil dikirim untuk persetujuan Ketua.');setShowForm(false);setForm({...form,amount:'',description:'',category_id:''});loadWorkspace()}
  }
  async function decide(t,status) {
    if(!canApprove) return
    setBusy(true)
    const {error}=await supabase.from('cash_transactions').update({status}).eq('id',t.id)
    setBusy(false)
    setNotice(error?'Gagal memproses transaksi: '+error.message:'Status transaksi berhasil diperbarui.')
    loadWorkspace()
  }

  const filtered = useMemo(()=>transactions,[transactions])
  function exportCsv() {
    const rows=[['Tanggal','Jenis','Keterangan','Jumlah','Status'],...approved.map(t=>[t.transaction_date,t.direction,t.description,t.amount,t.status])]
    const csv=rows.map(r=>r.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n')
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='laporan-sipakat.csv';a.click();URL.revokeObjectURL(a.href)
  }

  if(!supabase) return <SetupNotice />
  if(authLoading) return <div className="loading-screen"><LoaderCircle className="spin"/> Memuat SIPAKAT...</div>
  if(!session) return <Login email={email} setEmail={setEmail} password={password} setPassword={setPassword} mode={authMode} setMode={setAuthMode} onSubmit={signIn} error={authError} busy={busy}/>

  return <div className="app-shell">
    <aside className={'sidebar '+(mobileNav?'mobile-open':'')}>
      <div className="brand"><div className="brand-mark"><Landmark size={21}/></div><div><b>SIPAKAT</b><small>Keuangan Organisasi</small></div><button className="mobile-close" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="org-switch"><span className="org-avatar">{org?.name?.slice(0,1)||'S'}</span><div><b>{org?.name||'Belum ada organisasi'}</b><small>{roleNames[membership?.role]||'Akun pengguna'}</small></div><ChevronDown size={15}/></div>
      <div className="nav-label">MENU UTAMA</div>
      <nav>{nav.map(item=><button key={item.id} className={'nav-item '+(page===item.id?'active':'')} onClick={()=>{setPage(item.id);setMobileNav(false)}}><item.icon size={18}/><span>{item.label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="secure-note"><ShieldCheck size={17}/><span>Data organisasi terlindungi<br/>dengan akses bertingkat</span></div><button className="nav-item" onClick={signOut}><LogOut size={18}/><span>Keluar</span></button></div>
    </aside>
    {mobileNav&&<div className="scrim" onClick={()=>setMobileNav(false)}/>}
    <main className="main-area">
      <header className="topbar"><button className="menu-toggle" onClick={()=>setMobileNav(true)}><Menu/></button><div className="breadcrumb">SIPAKAT <span>/</span> {nav.find(n=>n.id===page)?.label}</div><div className="top-actions"><button className="icon-button" title="Notifikasi"><Bell size={18}/></button><div className="user-chip"><div className="user-avatar">{(profile?.full_name||session.user.email||'U').slice(0,1).toUpperCase()}</div><div><b>{profile?.full_name||session.user.email}</b><small>{roleNames[membership?.role]||'Pengguna'}</small></div></div></div></header>
      <div className="content">
        <div className="welcome-row"><div><div className="eyebrow">SISTEM INFORMASI PEMBUKUAN ORGANISASI</div><h1>{page==='dashboard'?'Ringkasan Keuangan':nav.find(n=>n.id===page)?.label}</h1><p>Kelola pencatatan kas organisasi secara tertib dan transparan.</p></div>{canEnter&&<button className="primary-btn" onClick={()=>setShowForm(true)}><Plus size={17}/> Catat Transaksi</button>}</div>
        {notice&&<div className="notice"><CircleHelp size={17}/><span>{notice}</span><button onClick={()=>setNotice('')}><X size={15}/></button></div>}
        {!membership ? <div className="empty-state large"><div className="empty-icon"><Users size={27}/></div><h2>Belum terhubung dengan organisasi</h2><p>Akun berhasil masuk, tetapi belum memiliki keanggotaan organisasi aktif. Ketua organisasi perlu mengundang email akun ini dan menetapkan peran.</p><button className="secondary-btn" onClick={loadWorkspace}>Periksa kembali</button></div> :
        <>
          {page==='dashboard'&&<Dashboard balance={balance} income={income} expense={expense} pending={pending} transactions={filtered.slice(0,6)} canApprove={canApprove} decide={decide} setPage={setPage}/>}
          {page==='transactions'&&<Transactions rows={filtered} canApprove={canApprove} decide={decide} busy={busy}/>}
          {page==='cashbook'&&<Cashbook rows={approved} balance={balance}/>}
          {page==='reports'&&<Reports income={income} expense={expense} balance={balance} rows={approved} exportCsv={exportCsv}/>}
          {page==='members'&&<Members membership={membership} org={org}/>}
          {page==='settings'&&<SettingsPanel org={org} profile={profile} session={session}/>}
        </>}
        <footer className="footer">© 2026 SIPAKAT <span>•</span> Keuangan Tertib, Organisasi Transparan, Masyarakat Terpercaya</footer>
      </div>
    </main>
    {showForm&&<div className="modal-backdrop" onClick={()=>setShowForm(false)}><form className="modal" onClick={e=>e.stopPropagation()} onSubmit={saveTransaction}><div className="modal-head"><div><span className="eyebrow">PEMBUKUAN KAS</span><h2>Catat transaksi baru</h2></div><button type="button" className="icon-button" onClick={()=>setShowForm(false)}><X/></button></div><label>Jenis transaksi</label><div className="segmented"><button type="button" className={form.direction==='income'?'selected':''} onClick={()=>setForm({...form,direction:'income'})}>Pemasukan</button><button type="button" className={form.direction==='expense'?'selected':''} onClick={()=>setForm({...form,direction:'expense'})}>Pengeluaran</button></div><label>Tanggal transaksi</label><input required type="date" value={form.transaction_date} onChange={e=>setForm({...form,transaction_date:e.target.value})}/><label>Nominal (Rp)</label><input required min="1" type="number" placeholder="Contoh: 150000" value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})}/><label>Kategori</label><select value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">Pilih kategori (opsional)</option>{categories.filter(c=>c.direction===form.direction).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><label>Keterangan</label><textarea required rows="3" placeholder="Jelaskan tujuan atau sumber transaksi..." value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/><div className="modal-foot"><span>Transaksi akan menunggu persetujuan Ketua.</span><button className="primary-btn" disabled={busy}>{busy?'Menyimpan...':'Kirim transaksi'}</button></div></form></div>}
  </div>
}

function Login({email,setEmail,password,setPassword,mode,setMode,onSubmit,error,busy}) {
 return <div className="login-page"><div className="login-art"><div className="art-brand"><div className="brand-mark"><Landmark/></div><b>SIPAKAT</b></div><div className="art-copy"><span>KEUANGAN TERTIB, ORGANISASI TERPERCAYA</span><h1>Kelola kas organisasi dengan lebih mudah dan transparan.</h1><p>Satu ruang untuk pencatatan, pemantauan, dan pertanggungjawaban keuangan organisasi.</p><div className="art-stats"><div><b>Terstruktur</b><small>Pembukuan kas</small></div><div><b>Terjaga</b><small>Hak akses bertingkat</small></div><div><b>Transparan</b><small>Laporan organisasi</small></div></div></div><div className="art-footer">SIPAKAT • Sistem Informasi Pembukuan dan Akuntabilitas Terpadu</div></div><div className="login-panel"><div className="login-box"><div className="mobile-login-brand"><div className="brand-mark"><Landmark/></div><b>SIPAKAT</b></div><span className="eyebrow">SELAMAT DATANG</span><h2>{mode==='login'?'Masuk ke akun Anda':'Buat akun SIPAKAT'}</h2><p>{mode==='login'?'Gunakan email dan kata sandi yang telah terdaftar.':'Pendaftaran akun memerlukan verifikasi email dan undangan organisasi.'}</p><form onSubmit={onSubmit}><label>Email</label><input type="email" required autoComplete="email" placeholder="nama@email.com" value={email} onChange={e=>setEmail(e.target.value)}/><label>Kata sandi</label><input type="password" required minLength="6" autoComplete={mode==='login'?'current-password':'new-password'} placeholder="Masukkan kata sandi" value={password} onChange={e=>setPassword(e.target.value)}/>{error&&<div className="form-error">{error}</div>}<button className="primary-btn full-btn" disabled={busy}>{busy?'Memproses...':mode==='login'?'Masuk':'Daftar akun'}</button></form><div className="login-switch">{mode==='login'?'Belum memiliki akun?':'Sudah memiliki akun?'} <button onClick={()=>setMode(mode==='login'?'register':'login')}>{mode==='login'?'Daftar di sini':'Masuk'}</button></div><div className="login-security"><ShieldCheck size={16}/> Koneksi aman dengan Supabase Authentication</div></div></div></div>
}

function SetupNotice(){return <div className="loading-screen"><div className="setup-card"><div className="brand-mark"><Landmark/></div><h2>Konfigurasi SIPAKAT diperlukan</h2><p>Salin file <code>.env.example</code> menjadi <code>.env</code>, lalu isi URL dan publishable key Supabase sebelum menjalankan aplikasi.</p></div></div>}

function StatCard({label,value,icon:Icon,tone,caption}){return <div className="stat-card"><div className={'stat-icon '+tone}><Icon size={20}/></div><div className="stat-copy"><span>{label}</span><strong>{value}</strong><small>{caption}</small></div></div>}
function Status({status}){const map={approved:['Disetujui','green'],submitted:['Menunggu','amber'],rejected:['Ditolak','red'],draft:['Draft','gray']};const [label,color]=map[status]||map.draft;return <span className={'status '+color}><i/>{label}</span>}
function Dashboard({balance,income,expense,pending,transactions,canApprove,decide,setPage}) {
 return <><div className="stats-grid"><StatCard label="Saldo kas saat ini" value={money(balance)} icon={Wallet} tone="purple" caption="Akumulasi transaksi disetujui"/><StatCard label="Total pemasukan" value={money(income)} icon={TrendingUp} tone="green" caption="Transaksi yang disetujui"/><StatCard label="Total pengeluaran" value={money(expense)} icon={TrendingDown} tone="orange" caption="Transaksi yang disetujui"/><StatCard label="Menunggu persetujuan" value={pending.length+' transaksi'} icon={Clock3} tone="blue" caption="Perlu ditinjau Ketua"/></div><div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><h3>Transaksi terbaru</h3><p>Aktivitas pembukuan organisasi</p></div><button className="text-btn" onClick={()=>setPage('transactions')}>Lihat semua</button></div><TransactionTable rows={transactions}/></section><section className="panel approval-panel"><div className="panel-head"><div><h3>Perlu persetujuan</h3><p>Transaksi yang diajukan</p></div><span className="count-pill">{pending.length}</span></div>{pending.length===0?<div className="empty-state"><CheckCircle2 size={25}/><b>Tidak ada antrean</b><span>Semua transaksi sudah ditinjau.</span></div>:pending.slice(0,5).map(t=><div className="approval-item" key={t.id}><div className="approval-icon"><FileText size={17}/></div><div className="approval-info"><b>{t.description}</b><small>{dateLabel(t.transaction_date)} • {t.direction==='income'?'Pemasukan':'Pengeluaran'}</small><strong>{money(t.amount)}</strong></div>{canApprove&&<div className="approval-actions"><button title="Setujui" onClick={()=>decide(t,'approved')}><CheckCircle2 size={17}/></button><button title="Tolak" onClick={()=>decide(t,'rejected')}><XCircle size={17}/></button></div>}</div>)}</section></div></>
}
function TransactionTable({rows}){return <div className="table-wrap"><table><thead><tr><th>Transaksi</th><th>Tanggal</th><th>Jenis</th><th>Nominal</th><th>Status</th></tr></thead><tbody>{rows.length===0?<tr><td colSpan="5" className="table-empty">Belum ada transaksi.</td></tr>:rows.map(t=><tr key={t.id}><td><b>{t.description}</b><small className="cell-sub">{t.reference_number||'Tanpa nomor referensi'}</small></td><td>{dateLabel(t.transaction_date)}</td><td><span className={'type '+t.direction}>{t.direction==='income'?'Pemasukan':'Pengeluaran'}</span></td><td className="amount">{money(t.amount)}</td><td><Status status={t.status}/></td></tr>)}</tbody></table></div>}
function Transactions({rows,canApprove,decide,busy}){return <section className="panel"><div className="panel-head"><div><h3>Daftar transaksi</h3><p>Semua pencatatan kas organisasi</p></div><span className="count-pill">{rows.length} data</span></div><TransactionTable rows={rows}/>{canApprove&&rows.some(t=>t.status==='submitted')&&<div className="review-list"><h4>Tinjau pengajuan transaksi</h4>{rows.filter(t=>t.status==='submitted').map(t=><div className="review-row" key={t.id}><span>{t.description} — {money(t.amount)}</span><div><button className="approve-btn" disabled={busy} onClick={()=>decide(t,'approved')}>Setujui</button><button className="reject-btn" disabled={busy} onClick={()=>decide(t,'rejected')}>Tolak</button></div></div>)}</div>}</section>}
function Cashbook({rows,balance}){let running=balance;const list=[...rows].sort((a,b)=>a.transaction_date.localeCompare(b.transaction_date)).map(t=>{const before=running;running+=t.direction==='income'?-Number(t.amount):Number(t.amount);return {...t,balanceAfter:before}}).reverse();return <section className="panel"><div className="panel-head"><div><h3>Buku kas</h3><p>Daftar transaksi yang telah disetujui</p></div><div className="balance-chip">Saldo akhir <b>{money(balance)}</b></div></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Keterangan</th><th>Pemasukan</th><th>Pengeluaran</th><th>Saldo</th></tr></thead><tbody>{list.length===0?<tr><td colSpan="5" className="table-empty">Belum ada transaksi disetujui.</td></tr>:list.map(t=><tr key={t.id}><td>{dateLabel(t.transaction_date)}</td><td><b>{t.description}</b></td><td className="positive">{t.direction==='income'?money(t.amount):'—'}</td><td className="negative">{t.direction==='expense'?money(t.amount):'—'}</td><td className="amount">{money(t.balanceAfter)}</td></tr>)}</tbody></table></div></section>}
function Reports({income,expense,balance,rows,exportCsv}){return <><div className="stats-grid"><StatCard label="Pemasukan disetujui" value={money(income)} icon={TrendingUp} tone="green" caption="Akumulasi pemasukan"/><StatCard label="Pengeluaran disetujui" value={money(expense)} icon={TrendingDown} tone="orange" caption="Akumulasi pengeluaran"/><StatCard label="Saldo kas" value={money(balance)} icon={Wallet} tone="purple" caption="Saldo berdasarkan transaksi"/></div><section className="panel report-panel"><div className="panel-head"><div><h3>Ringkasan pertanggungjawaban</h3><p>Ringkasan transaksi yang telah disetujui</p></div><button className="secondary-btn" onClick={exportCsv}><Download size={16}/> Unduh CSV</button></div><div className="report-total"><span>Saldo akhir</span><strong>{money(balance)}</strong><small>Pemasukan dikurangi pengeluaran</small></div><div className="report-bars"><div><span>Pemasukan</span><b>{money(income)}</b><i><em style={{width:(income+expense?income/(income+expense)*100:0)+'%'}}/></i></div><div><span>Pengeluaran</span><b>{money(expense)}</b><i><em className="expense-bar" style={{width:(income+expense?expense/(income+expense)*100:0)+'%'}}/></i></div></div><p className="report-footnote">Laporan ini menghitung transaksi berstatus disetujui. Pastikan periode pembukuan dan saldo awal telah ditetapkan oleh Ketua.</p></section></>}
function Members({membership,org}){return <section className="panel"><div className="panel-head"><div><h3>Keanggotaan & hak akses</h3><p>Peran akun yang sedang digunakan</p></div><ShieldCheck color="#25856b"/></div><div className="member-card"><div className="member-avatar">{roleNames[membership.role]?.slice(0,1)}</div><div><b>{membership.invited_email||'Akun aktif'}</b><small>{roleNames[membership.role]} • Status aktif</small></div><Status status="approved"/></div><div className="info-callout"><ShieldCheck size={18}/><span>Pengelolaan undangan dan perubahan peran dilakukan oleh Ketua organisasi. Pengaturan ini dibatasi di database untuk menjaga keamanan akses.</span></div><div className="org-details"><span>Nama organisasi</span><b>{org?.name}</b><span>Jenis organisasi</span><b>{({rt_rw:'RT/RW',karang_taruna:'Karang Taruna',pkk:'PKK',other:'Lainnya'})[org?.organization_type]||'—'}</b><span>Alamat</span><b>{org?.address||'Belum diatur'}</b></div></section>}
function SettingsPanel({org,profile,session}){return <section className="panel settings-panel"><div className="panel-head"><div><h3>Informasi akun dan organisasi</h3><p>Detail dasar akun yang sedang masuk</p></div><Settings color="#25856b"/></div><div className="org-details"><span>Nama pengguna</span><b>{profile?.full_name||'—'}</b><span>Email akun</span><b>{session.user.email}</b><span>Nama organisasi</span><b>{org?.name||'—'}</b><span>Jenis organisasi</span><b>{org?.organization_type||'—'}</b><span>Alamat organisasi</span><b>{org?.address||'Belum diatur'}</b></div><div className="info-callout"><ShieldCheck size={18}/><span>Data akun dan organisasi dikelola melalui sistem autentikasi dan kebijakan keamanan Supabase.</span></div></section>}

export default App
