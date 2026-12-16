import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Home as HomeIcon, Compass, BusFront, Route, MapPin, Users, Play, Pause, ArrowRight,
  ShieldCheck, Eye, EyeOff, X, CheckCircle2, AlertTriangle, Wifi, WifiOff, Clock3, Sun, Moon
} from 'lucide-react';
import { api, Brand, POV, Badge, Loading, Modal, go, Notice } from './ui.jsx';
import Student from './student.jsx';
import Admin from './admin.jsx';

function LiveClockPill() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const timeStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(now).replaceAll('.', ':');
  const wibHour = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    hour12: false
  }).format(now));
  const inShift = wibHour === 10 || wibHour === 14;
  return (
    <div
      className={'live-clock-pill ' + (inShift ? 'in-shift' : 'off-shift')}
      title="Waktu saat ini (WIB) · Shift resmi i-Car ITS: 10.00–11.00 & 14.00–15.00 WIB"
    >
      <Clock3 size={14} />
      <strong className="tabular">{timeStr} WIB</strong>
      <span className="clock-shift-tag">{inShift ? 'Jam Shift' : 'Di Luar Shift'}</span>
    </div>
  );
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash.slice(1) || '/mahasiswa/beranda');
  const [theme, setTheme] = useState(() => localStorage.getItem('icar-theme') || 'light');
  const [session, setSession] = useState(null);
  const [campuses, setCampuses] = useState([]);
  const [campus, setCampus] = useState(localStorage.getItem('icar-campus') || '');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const [lab, setLab] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('icar-theme', theme);
  }, [theme]);

  const admin = hash.startsWith('/pengelola');
  const view = hash.split('/')[2] || (admin ? 'ringkasan' : 'beranda');
  const dataKey = campus + ':' + (admin && session?.user ? session.user.user_id : 'public');
  const activeKey = useRef(dataKey);
  activeKey.current = dataKey;

  useEffect(() => {
    const change = () => setHash(window.location.hash.slice(1) || '/mahasiswa/beranda');
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  useEffect(() => { window.scrollTo(0, 0); }, [hash]);

  const refreshSession = useCallback(async () => {
    const [me, cs] = await Promise.all([api('/auth/me'), api('/public/campuses')]);
    setSession(me);
    setCampuses(cs);
    setCampus(old => (cs.some(c => c.campus_id === old) ? old : cs[0]?.campus_id || ''));
    return me;
  }, []);

  useEffect(() => { refreshSession().catch(e => setError(e.message)); }, [refreshSession]);

  const load = useCallback(async () => {
    if (!campus) return;
    const result = await api((admin && session?.user ? '/admin/data' : '/public/snapshot') + '?campus=' + encodeURIComponent(campus));
    if (activeKey.current === dataKey) {
      if (result?.campus?.campus_id && result.campus.campus_id !== campus) {
        setCampus(result.campus.campus_id);
      }
      setData({ ...result, _context: dataKey });
      setError('');
    }
  }, [campus, admin, session?.user?.user_id, dataKey]);

  const handleLoadError = useCallback(e => {
    if (e?.status === 401) {
      setSession({ user: null, campuses: [] });
      setData(null);
      setError('');
      return;
    }
    setError(e?.message || 'Permintaan belum berhasil diproses.');
  }, []);

  useEffect(() => {
    let alive = true;
    const update = () => load().catch(e => { if (alive) handleLoadError(e); });
    update();
    const id = setInterval(() => { if (document.visibilityState === 'visible') update(); }, 1500);
    return () => { alive = false; clearInterval(id); };
  }, [load, handleLoadError]);

  useEffect(() => { if (campus) localStorage.setItem('icar-campus', campus); }, [campus]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (message, type = 'success') => setToast({ message, type });
  const mutate = async (path, method, body) => {
    const result = await api(path + (path.includes('?') ? '&' : '?') + 'campus=' + encodeURIComponent(campus), method, { ...body, campus_id: campus });
    await load();
    return result;
  };

  const tabs = [
    ['beranda', HomeIcon, 'Beranda'],
    ['peta', Compass, 'Peta Live'],
    ['armada', BusFront, 'Armada'],
    ['rute', Route, 'Rute Resmi'],
    ['halte', MapPin, 'Halte']
  ];

  return (
    <>
      <header className={'app-header ' + (admin ? 'admin-top' : '')}>
        <a className="brand-link" href="#/mahasiswa/beranda" aria-label="iCar Track beranda">
          <Brand />
        </a>

        {!admin && (
          <nav className="desktop-public-nav" aria-label="Navigasi mahasiswa">
            {tabs.map(([id, Icon, label]) => (
              <button type="button" key={id} className={view === id ? 'active' : ''} onClick={() => go('/mahasiswa/' + id)}>
                <Icon size={16} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        )}

        <div className="header-right">
          <LiveClockPill />
          {!admin && data?.stats && (
            <div className="header-live-pill" title="Status armada aktif Kampus ITS Sukolilo">
              <span className="live-dot" />
              <span><b>{data.stats.running}</b> aktif</span>
            </div>
          )}
          <button
            type="button"
            className="theme-toggle-btn"
            onClick={() => setTheme(t => (t === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Aktifkan mode gelap' : 'Aktifkan mode terang'}
            title={theme === 'light' ? 'Mode Gelap' : 'Mode Terang'}
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            <span>{theme === 'light' ? 'Gelap' : 'Terang'}</span>
          </button>
          <POV admin={admin} />
        </div>
      </header>

      {error && (
        <div className="connection-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
          <button onClick={() => { refreshSession().catch(() => {}); load().catch(handleLoadError); }}>Coba lagi</button>
        </div>
      )}

      {admin && !session?.user ? (
        <Login
          onLogin={async auth => {
            if (auth?.user) {
              setSession({ user: auth.user, campuses: auth.campuses || [] });
              if (auth.campuses?.length && !auth.campuses.some(c => c.campus_id === campus)) {
                setCampus(auth.campuses[0].campus_id);
              }
              setError('');
            }
            await refreshSession().catch(() => {});
            notify('Berhasil masuk ke dashboard pengelola.');
          }}
        />
      ) : !data || data._context !== dataKey ? (
        <Loading />
      ) : admin ? (
        <Admin
          data={data}
          session={session}
          view={view}
          campus={campus}
          setCampus={id => { setData(null); setCampus(id); }}
          campuses={session?.campuses}
          mutate={mutate}
          refresh={load}
          notify={notify}
          theme={theme}
          onLab={() => setLab(true)}
          onLogout={async () => {
            await api('/auth/logout', 'POST', {});
            setSession({ user: null, campuses: [] });
            setData(null);
            setLab(false);
            notify('Anda telah keluar dari dashboard pengelola.');
          }}
        />
      ) : (
        <Student key={campus} data={data} view={view} theme={theme} />
      )}

      {lab && admin && data?._context === dataKey && session?.user && (
        <Simulation data={data} mutate={mutate} onClose={() => setLab(false)} notify={notify} />
      )}

      {toast && (
        <div className={'toast ' + toast.type} role="status">
          {toast.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.message}</span>
          <button aria-label="Tutup pesan" onClick={() => setToast(null)}><X size={16} /></button>
        </div>
      )}
    </>
  );
}

function Login({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const auth = await api('/auth/login', 'POST', { email, password });
      await onLogin(auth);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-story">
        <div className="login-brand-pill">
          <img src="/logo-icar.jpg" alt="iCar Tracking Shuttle" className="login-logo-img" />
        </div>
        <Badge tone="yellow">PORTAL PENGELOLA ITS</Badge>
        <h1>
          Satu pusat kendali.<br />
          Mobilitas kampus<br />
          <span>lebih terukur.</span>
        </h1>
        <p>
          Kelola armada shuttle i-Car, pantau ketersediaan kursi secara real-time, atur versi rute resmi 6 halte ITS, dan evaluasi kinerja operasional dari satu tempat.
        </p>

        <div className="login-route-card">
          <div className="login-route-stops">
            <span>H1 Asrama ITS</span>
            <span className="route-arrow">→</span>
            <span>H2 Manarul Ilmi</span>
            <span className="route-arrow">→</span>
            <span>H5 Rektorat</span>
            <span className="route-arrow">→</span>
            <span>H6 Kantin Pusat</span>
          </div>
          <div className="login-route-meta">
            <span><Clock3 size={13} />Shift resmi 10.00–11.00 & 14.00–15.00 WIB</span>
          </div>
        </div>

        <div className="login-story-foot">
          <ShieldCheck size={20} />
          <span>
            iCar Track Operations Center
            <small>Institut Teknologi Sepuluh Nopember · Kampus Sukolilo</small>
          </span>
        </div>
      </section>

      <section className="login-form-area">
        <div className="login-form">
          <span className="login-icon"><ShieldCheck size={24} /></span>
          <h2>Masuk ke Portal Pengelola</h2>
          <p>Gunakan akun operasional kampus untuk mengakses dashboard manajemen armada.</p>

          <form onSubmit={submit}>
            <label>
              Email institusi
              <input
                type="email"
                autoComplete="username"
                required
                placeholder="nama@icar.local"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </label>
            <label>
              Kata sandi
              <div className="password-wrap">
                <input
                  type={show ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="btn primary full-width" disabled={busy}>
              {busy ? 'Memverifikasi akun…' : 'Masuk ke Dashboard'}
              <ArrowRight size={17} />
            </button>
          </form>

          <div className="demo-login">
            <div className="demo-login-head">
              <Badge tone="blue">AKSES CEPAT PERAN</Badge>
              <small>Pilih peran untuk mengisi kredensial otomatis</small>
            </div>
            <div className="demo-roles">
              {[
                ['admin', 'Admin Kampus'],
                ['operator', 'Operator'],
                ['analis', 'Analis'],
                ['platform', 'Admin Platform']
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setEmail(id + '@icar.local');
                    setPassword('ICarDemo2026!');
                    setError('');
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <small>Sandi default: <b>ICarDemo2026!</b></small>
          </div>

          <a href="#/mahasiswa/peta" className="back-link">
            Kembali ke Peta Live Mahasiswa
            <ArrowRight size={15} />
          </a>
        </div>
      </section>
    </main>
  );
}

function Simulation({ data, mutate, onClose, notify }) {
  const [id, setId] = useState(data.vehicles[0]?.vehicle_id || '');
  const [count, setCount] = useState('9');
  const [busy, setBusy] = useState(false);
  const v = data.vehicles.find(x => x.vehicle_id === id);
  const state = data.sim_states?.find(x => x.vehicle_id === id);

  const call = async (path, body, message) => {
    setBusy(true);
    try {
      await mutate(path, 'PATCH', body);
      notify(message);
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Kontrol Skenario Armada" subtitle="Uji perilaku okupansi kursi, kecepatan, dan status koneksi telemetri secara langsung." onClose={onClose}>
      <div className="simulation-panel">
        <div className="sim-global">
          <div>
            <h3>Pergerakan Armada</h3>
            <p>Jeda pergerakan tetap mempertahankan koneksi telemetri aktif.</p>
          </div>
          <button
            className="btn secondary"
            disabled={busy}
            onClick={() => call('/admin/simulation', { running: !data.simulation.running }, data.simulation.running ? 'Pergerakan dijeda.' : 'Pergerakan dilanjutkan.')}
          >
            {data.simulation.running ? <Pause size={15} /> : <Play size={15} />}
            {data.simulation.running ? 'Jeda' : 'Lanjutkan'}
          </button>
        </div>

        <label>
          Kecepatan pembaruan lintasan
          <select
            value={data.simulation.speed}
            disabled={busy}
            onChange={e => call('/admin/simulation', { speed: Number(e.target.value) }, 'Kecepatan lintasan diperbarui.')}
          >
            {[1, 3, 6, 12].map(n => <option key={n} value={n}>{n}× kecepatan acuan rute</option>)}
          </select>
        </label>

        <hr />

        <label>
          Pilih unit armada
          <select value={id} onChange={e => setId(e.target.value)}>
            {data.vehicles.map(item => <option key={item.vehicle_id} value={item.vehicle_id}>{item.vehicle_name}</option>)}
          </select>
        </label>

        {v && !v.trip && <Notice tone="amber">Mulai perjalanan unit ini terlebih dahulu agar terlihat bergerak di peta.</Notice>}

        <div className="scenario-buttons">
          <button disabled={busy} onClick={() => call('/admin/simulation/vehicles/' + id, { offline: false, forced_count: null }, 'Mode normal aktif.')}>
            <Wifi size={18} />
            <b>Normal</b>
            <small>Kursi terisi dinamis</small>
          </button>
          <button disabled={busy} onClick={() => call('/admin/simulation/vehicles/' + id, { offline: false, forced_count: v?.capacity ?? 15 }, 'Skenario armada penuh aktif.')}>
            <Users size={18} />
            <b>Penuh ({v?.capacity ?? 15})</b>
            <small>Seluruh kursi terisi</small>
          </button>
          <button disabled={busy} onClick={() => call('/admin/simulation/vehicles/' + id, { offline: true }, 'Koneksi unit diputus sementara.')}>
            <WifiOff size={18} />
            <b>Putus Sinyal</b>
            <small>Uji status offline</small>
          </button>
        </div>

        <label>
          Atur jumlah penumpang manual
          <div className="inline-form">
            <input aria-label="Jumlah penumpang manual" type="number" min="0" max="1000" value={count} onChange={e => setCount(e.target.value)} />
            <button className="btn primary" disabled={busy} onClick={() => call('/admin/simulation/vehicles/' + id, { forced_count: Number(count) }, 'Okupansi unit diperbarui.')}>
              Terapkan
            </button>
          </div>
        </label>

        <p className="muted small">
          Nilai di atas kapasitas kendaraan otomatis ditandai sebagai anomali sensor (<i>suspect</i>) dan tidak ditampilkan sebagai okupansi valid.
        </p>
        <Badge tone={state?.offline ? 'amber' : 'green'} dot>
          {state?.offline ? 'Sumber data sedang diputus' : 'Sumber data terhubung aktif'}
        </Badge>
      </div>
    </Modal>
  );
}
