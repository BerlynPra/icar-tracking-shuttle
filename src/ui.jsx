import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin, BusFront, GraduationCap, ShieldCheck, ChevronRight, Clock3, Users,
  WifiOff, X, Plus, Minus, LocateFixed, Navigation, ArrowLeft, LoaderCircle,
  CheckCircle2, AlertTriangle
} from 'lucide-react';

export const ICONS = {
  MapPin, BusFront, GraduationCap, ShieldCheck, ChevronRight, Clock3, Users,
  WifiOff, X, Plus, Minus, LocateFixed, Navigation, ArrowLeft, LoaderCircle,
  CheckCircle2, AlertTriangle
};

export const go = path => { window.location.hash = path; };

export async function api(path, method = 'GET', body) {
  const r = await fetch('/api' + path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  let data;
  try {
    data = await r.json();
  } catch {
    throw new Error('Server belum dapat dihubungi. Pastikan layanan iCar Track sedang aktif.');
  }
  if (!r.ok) {
    const err = new Error(data.error || 'Permintaan belum berhasil diproses.');
    err.status = r.status;
    throw err;
  }
  return data;
}

export const formatTime = t =>
  t ? new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(t)) : '—';

export const formatDate = t =>
  new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(t || Date.now()));

export const ago = n =>
  n == null ? 'Belum ada data' : n < 5 ? 'Baru saja' : n < 60 ? `${n} dtk lalu` : `${Math.floor(n / 60)} mnt lalu`;

export const eta = n =>
  n == null ? 'Belum tersedia' : n < 20 ? 'Segera tiba' : n < 60 ? `${n} dtk` : `${Math.ceil(n / 60)} mnt`;

export const shortStop = name => name?.split(' · ')[0] || 'Belum diketahui';
export const stopSub = name => name?.split(' · ').slice(1).join(' · ') || 'Kampus ITS Sukolilo';

export const roleName = role =>
  ({ campus_admin: 'Admin Kampus', operator: 'Operator Armada', analyst: 'Analis Operasional', platform_admin: 'Admin Platform' })[role] || role;

export function Brand({ light = false }) {
  return (
    <div className={'brand ' + (light ? 'brand-light' : '')}>
      <img
        src="/logo-icar.jpg"
        alt="iCar Tracking Shuttle"
        className="brand-logo-img"
        draggable={false}
      />
      <span className="brand-divider" aria-hidden="true" />
      <span className="brand-tagline">
        <strong>ITS Sukolilo</strong>
        <small>Live Shuttle Map</small>
      </span>
    </div>
  );
}

export function POV({ admin = false }) {
  return (
    <div className="pov" role="tablist" aria-label="Pilihan tampilan">
      <button type="button" role="tab" aria-selected={!admin} className={!admin ? 'active' : ''} onClick={() => go('/mahasiswa/beranda')}>
        <GraduationCap size={15} />
        <span>Mahasiswa</span>
      </button>
      <button type="button" role="tab" aria-selected={admin} className={admin ? 'active' : ''} onClick={() => go('/pengelola/ringkasan')}>
        <ShieldCheck size={15} />
        <span>Pengelola</span>
      </button>
    </div>
  );
}

export function Badge({ tone = 'blue', children, dot = false }) {
  return (
    <span className={'badge ' + tone}>
      {dot && <i />}
      {children}
    </span>
  );
}

export function ServiceBadge({ v }) {
  if (v.service_status === 'maintenance') return <Badge tone="neutral">Perawatan</Badge>;
  if (!v.trip) return <Badge tone="neutral">Siap Bertugas</Badge>;
  if (!v.connection) return <Badge tone="amber">Terputus</Badge>;
  if (v.is_full) return <Badge tone="red">Penuh</Badge>;
  return <Badge tone="green" dot>Beroperasi</Badge>;
}

export function Occupancy({ v, large = false }) {
  const count = v.occupancy?.count;
  const percent = count == null ? 0 : Math.min(100, (count / v.capacity) * 100);
  return (
    <div className={'occupancy ' + (large ? 'large' : '')}>
      <div className="occupancy-label">
        <span>
          <Users size={large ? 16 : 13} />
          {count == null ? (
            'Okupansi belum tersedia'
          ) : (
            <>
              <b>{count}</b>
              <span> / {v.capacity} kursi</span>
            </>
          )}
        </span>
        {count != null && (
          <span className={v.is_full ? 'text-red strong-label' : 'text-green strong-label'}>
            {v.is_full ? 'Penuh' : `${v.free_seats} kosong`}
          </span>
        )}
      </div>
      <div className={'progress ' + (v.is_full ? 'full' : count == null ? 'unknown' : '')}>
        <span style={{ width: percent + '%' }} />
      </div>
      {large && (
        <small className="muted">
          {count == null ? 'Menunggu pengukuran sensor kabin.' : 'Sensor kabin diperbarui ' + ago(v.occupancy.age).toLowerCase()}
        </small>
      )}
    </div>
  );
}

export function Empty({ title = 'Belum ada data', description = 'Informasi akan tampil saat tersedia.', icon: Icon = BusFront }) {
  return (
    <div className="empty">
      <span><Icon size={26} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

export function Loading() {
  return (
    <div className="loading">
      <LoaderCircle className="spin" size={24} />
      <span>Memuat peta & posisi armada ITS…</span>
    </div>
  );
}

export function Notice({ children, tone = 'blue' }) {
  return (
    <div className={'notice ' + tone}>
      <AlertTriangle size={16} />
      <div>{children}</div>
    </div>
  );
}

export function Modal({ title, subtitle, children, onClose, wide = false }) {
  const box = useRef();
  const previous = useRef(document.activeElement);

  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setTimeout(() => box.current?.querySelector('input,select,button')?.focus(), 30);
    const key = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab') {
        const f = [...box.current.querySelectorAll('button,input,select,textarea,a[href]')].filter(el => !el.disabled);
        const first = f[0], last = f.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener('keydown', key);
      previous.current?.focus();
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section ref={box} className={'modal ' + (wide ? 'wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-btn" aria-label="Tutup dialog" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

export function FormModal({ title, subtitle, fields, onSubmit, onClose, submitLabel = 'Simpan perubahan', children }) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(f => [f.name, f.value ?? ''])));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onSubmit(values);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={title} subtitle={subtitle} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-grid">
          {fields.map(f => (
            <label className={f.full ? 'full-field' : ''} key={f.name}>
              {f.label}
              {f.type === 'select' ? (
                <select value={values[f.name]} required={f.required !== false} onChange={e => setValues({ ...values, [f.name]: e.target.value })}>
                  {f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              ) : (
                <input
                  type={f.type || 'text'}
                  value={values[f.name]}
                  required={f.required !== false}
                  min={f.min}
                  max={f.max}
                  maxLength={f.maxLength || 150}
                  step={f.step}
                  autoComplete={f.type === 'password' ? 'new-password' : 'off'}
                  placeholder={f.placeholder}
                  onChange={e => setValues({ ...values, [f.name]: e.target.value })}
                />
              )}
              {f.hint && <small>{f.hint}</small>}
            </label>
          ))}
        </div>
        {children}
        {error && <p className="form-error" role="alert">{error}</p>}
        <footer className="modal-footer">
          <button type="button" className="btn secondary" onClick={onClose}>Batal</button>
          <button className="btn primary" disabled={busy}>
            {busy ? <LoaderCircle className="spin" size={16} /> : null}
            {submitLabel}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
