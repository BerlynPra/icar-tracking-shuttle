import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard, BusFront, Route, MapPin, Navigation, Radio,
  ChartNoAxesCombined, Users, Building2, ChevronRight, ArrowUpRight,
  Plus, Search, LogOut, SlidersHorizontal, Clock3, Wifi, WifiOff,
  ArrowLeft, ArrowUp, ArrowDown, GripVertical, Save, Send, Download,
  RefreshCw, Check, Copy, Activity, CheckCircle2, ShieldCheck, ArrowRight,
  Eye, Settings2
} from 'lucide-react';
import {
  api, go, Badge, ServiceBadge, Occupancy, Empty, Modal, FormModal, Notice,
  formatDate, formatTime, ago, shortStop, roleName
} from './ui.jsx';
import { CampusMap } from './map.jsx';

const pages = {
  ringkasan: 'Ringkasan Operasional',
  armada: 'Armada Kampus',
  rute: 'Rute & Halte Resmi',
  perjalanan: 'Operasi Perjalanan',
  perangkat: 'Perangkat & Telemetri',
  analisis: 'Analisis Operasional',
  anggota: 'Anggota & Hak Akses',
  kampus: 'Manajemen Kampus'
};

const sub = {
  ringkasan: 'Pantau pergerakan i-Car, keterisian kursi, dan kesehatan perangkat ITS secara real-time.',
  armada: 'Kelola unit shuttle i-Car, kapasitas kursi, dan status kesiapan operasional.',
  rute: 'Atur lintasan rute resmi 6 halte ITS dan versi publikasi perjalanan.',
  perjalanan: 'Kelola penugasan armada dan riwayat putaran harian.',
  perangkat: 'Monitor status koneksi GPS dan sensor penghitung penumpang kabin.',
  analisis: 'Evaluasi okupansi, durasi putaran, dan akurasi estimasi kedatangan (ETA).',
  anggota: 'Atur peran dan hak akses pengelola di lingkungan kampus.',
  kampus: 'Kelola daftar institusi kampus yang terhubung pada platform.'
};

export default function Admin({ data, session, view, campus, setCampus, campuses, mutate, refresh, notify, theme = 'light', onLab, onLogout }) {
  const [modal, setModal] = useState(null);
  const [editor, setEditor] = useState(null);
  const [search, setSearch] = useState('');
  const [routeTab, setRouteTab] = useState('rute');
  const [tripTab, setTripTab] = useState('aktif');
  const [deviceScope, setDeviceScope] = useState('bertugas');
  const [deviceKey, setDeviceKey] = useState(null);
  const [platformCampuses, setPlatformCampuses] = useState([]);
  const [mapSelectedVehicle, setMapSelectedVehicle] = useState(null);

  useEffect(() => { setSearch(''); setEditor(null); setMapSelectedVehicle(null); }, [view, campus]);
  useEffect(() => {
    if (view === 'kampus' && session.user.is_platform_admin) {
      api('/admin/campuses?campus=' + campus).then(setPlatformCampuses).catch(e => notify(e.message, 'error'));
    }
  }, [view, campus, session.user.is_platform_admin, notify]);

  const canEdit = ['campus_admin', 'platform_admin'].includes(data.role);
  const canOperate = canEdit || data.role === 'operator';
  const nav = [
    ['ringkasan', LayoutDashboard, 'Ringkasan'],
    ['armada', BusFront, 'Armada'],
    ['rute', Route, 'Rute & Halte'],
    ['perjalanan', Navigation, 'Perjalanan'],
    ['perangkat', Radio, 'Perangkat'],
    ['analisis', ChartNoAxesCombined, 'Analisis'],
    ...(canEdit ? [['anggota', Users, 'Anggota']] : []),
    ...(session.user.is_platform_admin ? [['kampus', Building2, 'Kampus']] : [])
  ];

  const includes = s => s.toLowerCase().includes(search.toLowerCase());
  const save = async (path, method, values, message) => { const r = await mutate(path, method, values); notify(message); return r; };
  const routeOptions = [
    { value: '', label: 'Belum ditugaskan' },
    ...data.routes.filter(r => r.versions.some(v => v.status === 'published')).map(r => ({ value: r.route_id, label: r.route_name }))
  ];

  function openVehicle(v) { setModal({ type: 'vehicle', v }); }
  function openStop(s) { setModal({ type: 'stop', s }); }
  async function draft(r) {
    try {
      const result = await mutate('/admin/routes/' + r.route_id + '/draft', 'POST', {});
      setEditor(result.id);
    } catch (e) { notify(e.message, 'error'); }
  }

  const tableSearch = (
    <div className="table-search">
      <Search size={16} />
      <input
        aria-label="Cari data pada tabel"
        placeholder={view === 'armada' ? 'Cari unit i-Car…' : view === 'anggota' ? 'Cari nama atau email…' : 'Cari di halaman ini…'}
        value={search}
        onChange={e => setSearch(e.target.value)}
      />
    </div>
  );

  const activeVehicles = data.vehicles.filter(v => v.trip);
  const scopeDevices = data.devices.filter(d => !d.removed_at && (deviceScope === 'semua' || activeVehicles.some(v => v.vehicle_id === d.vehicle_id)));
  const deviceState = d => (!d.last_seen_at ? 'Menunggu data' : Date.now() - Date.parse(d.last_seen_at) < 20000 ? 'Terhubung' : 'Terputus');
  const selectedVersion = data.routes.flatMap(r => r.versions).find(v => v.route_version_id === editor);
  const selectedRoute = data.routes.find(r => r.versions.some(v => v.route_version_id === editor));
  const campusOptions = [...(campuses || [])];
  if (!campusOptions.some(c => c.campus_id === campus)) campusOptions.push(data.campus);
  const title = pages[view] || pages.ringkasan;

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="workspace-label">KAMPUS AKTIF</div>
        <div className="campus-picker">
          <span><Building2 size={18} /></span>
          <select aria-label="Pilih kampus" value={campus} onChange={e => setCampus(e.target.value)}>
            {campusOptions.filter(c => c.is_active !== 0).map(c => (
              <option key={c.campus_id} value={c.campus_id}>{c.campus_code || c.campus_name}</option>
            ))}
          </select>
        </div>

        <nav aria-label="Navigasi pengelola">
          {nav.map(([id, Icon, label]) => (
            <button key={id} className={view === id ? 'active' : ''} onClick={() => go('/pengelola/' + id)}>
              <Icon size={18} />
              <span>{label}</span>
              {view === id && <i />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          {canOperate && (
            <button className="simulation-link" onClick={onLab}>
              <SlidersHorizontal size={18} />
              <span>
                Kontrol Skenario
                <small>Uji okupansi & koneksi</small>
              </span>
              <ChevronRight size={15} />
            </button>
          )}
          <div className="sidebar-note">
            <span className="live-dot small" />
            <span>iCar Track Operations</span>
            <small>Kampus ITS Sukolilo · v2.0</small>
          </div>
        </div>
      </aside>

      <main className="admin-main">
        <div className="admin-topline">
          <div className="breadcrumb">
            Pengelola <ChevronRight size={13} /> <span>{title}</span>
          </div>
          <div className="profile">
            <span className="avatar">{session.user.full_name.slice(0, 1)}</span>
            <span>
              <b>{session.user.full_name}</b>
              <small>{roleName(data.role)}</small>
            </span>
            <button className="icon-btn" aria-label="Keluar dari dashboard" title="Keluar" onClick={onLogout}>
              <LogOut size={16} />
            </button>
          </div>
        </div>

        <header className="page-heading">
          <div>
            <span className="eyebrow">{data.campus.campus_code} · {formatDate(data.server_now).toUpperCase()}</span>
            <h1>{title}</h1>
            <p>{sub[view] || sub.ringkasan}</p>
          </div>
          <div className="page-actions">
            {view === 'ringkasan' && (
              <>
                <Badge tone="green" dot>Live {formatTime(data.server_now)} WIB</Badge>
                {canOperate && (
                  <button className="btn primary" onClick={() => go('/pengelola/perjalanan')}>
                    Kelola Perjalanan <ArrowUpRight size={16} />
                  </button>
                )}
              </>
            )}
            {view === 'armada' && canEdit && (
              <button className="btn primary" onClick={() => openVehicle(null)}>
                <Plus size={16} /> Tambah Armada
              </button>
            )}
            {view === 'rute' && canEdit && !editor && (
              <button className="btn primary" onClick={() => (routeTab === 'halte' ? openStop(null) : setModal({ type: 'route' }))}>
                <Plus size={16} /> {routeTab === 'halte' ? 'Tambah Halte' : 'Tambah Rute'}
              </button>
            )}
            {view === 'perjalanan' && canOperate && (
              <button className="btn primary" onClick={() => setModal({ type: 'trip' })}>
                <Plus size={16} /> Mulai Perjalanan
              </button>
            )}
            {view === 'perangkat' && canEdit && (
              <button className="btn primary" onClick={() => setModal({ type: 'device' })}>
                <Plus size={16} /> Pasang Perangkat
              </button>
            )}
            {view === 'anggota' && canEdit && (
              <button className="btn primary" onClick={() => setModal({ type: 'member' })}>
                <Plus size={16} /> Tambah Anggota
              </button>
            )}
            {view === 'kampus' && session.user.is_platform_admin && (
              <button className="btn primary" onClick={() => setModal({ type: 'campus' })}>
                <Plus size={16} /> Tambah Kampus
              </button>
            )}
          </div>
        </header>

        {!canOperate && (
          <div className="read-only">
            <Eye size={15} /> Mode Analis · Anda memiliki akses baca & evaluasi data operasional.
          </div>
        )}

        {(view === 'ringkasan' || !pages[view]) && (
          <>
            <div className="stat-grid">
              <Stat icon={BusFront} label="Total Armada" value={data.stats.total} unit="unit" note="Terdaftar di Kampus ITS" />
              <Stat icon={Navigation} label="Sedang Beroperasi" value={data.stats.running} unit="unit" note={`${data.stats.online} unit dengan GPS terkini`} color="blue" />
              <Stat icon={Settings2} label="Dalam Perawatan" value={data.stats.maintenance} unit="unit" note="Tidak menerima penugasan" color="amber" />
            </div>

            <div className="overview-grid">
              <section className="surface overview-map">
                <div className="surface-heading">
                  <div>
                    <h2>Peta Pantauan Kampus ITS</h2>
                    <p>Klik ikon mobil untuk zoom kabin kursi dan memeriksa okupansi live.</p>
                  </div>
                  <Badge tone="blue">{data.stats.running} beroperasi</Badge>
                </div>
                <CampusMap
                  data={data}
                  selectedId={mapSelectedVehicle}
                  onVehicle={id => setMapSelectedVehicle(id)}
                  onClearSelection={() => setMapSelectedVehicle(null)}
                  onStop={() => go('/mahasiswa/halte')}
                  theme={theme}
                />
                <div className="surface-footer">
                  <span className="muted">Rute Resmi i-Car ITS · 6 Halte Kampus Sukolilo</span>
                  <button className="text-btn" onClick={() => go('/mahasiswa/peta')}>
                    Buka Tampilan Mahasiswa <ArrowUpRight size={14} />
                  </button>
                </div>
              </section>

              <section className="surface overview-fleet">
                <div className="surface-heading">
                  <div>
                    <h2>Armada Bertugas</h2>
                    <p>Pilih unit untuk fokus di peta.</p>
                  </div>
                  <BusFront size={19} className="muted" />
                </div>
                {activeVehicles.length ? (
                  activeVehicles.map(v => (
                    <button
                      type="button"
                      className={'overview-vehicle clickable ' + (mapSelectedVehicle === v.vehicle_id ? 'selected' : '')}
                      key={v.vehicle_id}
                      onClick={() => setMapSelectedVehicle(v.vehicle_id)}
                    >
                      <div className="vehicle-row-top">
                        <span className={'vehicle-icon ' + (v.is_full ? 'coral' : !v.connection ? 'gray' : '')}>
                          <BusFront size={19} />
                        </span>
                        <span className="vehicle-name">
                          <strong>{v.vehicle_name}</strong>
                          <small>{v.vehicle_code}</small>
                        </span>
                        <ServiceBadge v={v} />
                      </div>
                      <Occupancy v={v} />
                      <small className="muted vehicle-location">
                        <MapPin size={12} />
                        {v.connection ? 'Menuju ' + shortStop(v.next_stop?.stop_name_snapshot) : 'Terputus ' + ago(v.position?.age).toLowerCase()}
                      </small>
                    </button>
                  ))
                ) : (
                  <Empty title="Belum ada perjalanan aktif" description="Mulai perjalanan untuk menampilkan armada." />
                )}
                <button className="list-footer-btn" onClick={() => go('/pengelola/armada')}>
                  Lihat Semua Armada <ArrowRight size={15} />
                </button>
              </section>
            </div>

            <section className="surface attention">
              <span className="attention-icon"><Activity size={22} /></span>
              <div>
                <h3>{activeVehicles.some(v => !v.connection) ? 'Perlu Pemeriksaan Perangkat' : 'Seluruh Armada Terpantau Optimal'}</h3>
                <p>
                  {activeVehicles
                    .filter(v => !v.connection)
                    .map(v => `${v.vehicle_name} tidak memperbarui GPS sejak ${ago(v.position?.age).toLowerCase()}`)
                    .join('. ') || 'Seluruh unit aktif mengirimkan telemetri GPS dan okupansi kabin secara berkala.'}
                </p>
              </div>
              <button className="btn secondary" onClick={() => go('/pengelola/perangkat')}>
                Periksa Perangkat <ArrowRight size={15} />
              </button>
            </section>
          </>
        )}

        {view === 'armada' && (
          <section className="surface table-surface">
            <div className="table-toolbar">
              <div>
                <h2>Daftar Armada <span className="count-tag">{data.vehicles.length}</span></h2>
                <p>Kapasitas kursi dapat disesuaikan per unit armada.</p>
              </div>
              {tableSearch}
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Kendaraan</th><th>Kapasitas</th><th>Rute Acuan</th><th>Kondisi</th><th>Status Layanan</th><th>Tindakan</th></tr>
                </thead>
                <tbody>
                  {data.vehicles.filter(v => includes(v.vehicle_name + ' ' + v.vehicle_code)).map(v => (
                    <tr key={v.vehicle_id}>
                      <td>
                        <div className="table-identity">
                          <span className="vehicle-icon"><BusFront size={18} /></span>
                          <span><b>{v.vehicle_name}</b><small>{v.vehicle_code}</small></span>
                        </div>
                      </td>
                      <td>{v.capacity_passengers} kursi</td>
                      <td>{data.routes.find(r => r.route_id === v.default_route_id)?.route_name || 'Belum ditugaskan'}</td>
                      <td>
                        <Badge tone={v.operational_condition === 'available' ? 'green' : 'neutral'}>
                          {v.operational_condition === 'available' ? 'Tersedia' : 'Perawatan'}
                        </Badge>
                      </td>
                      <td><ServiceBadge v={v} /></td>
                      <td>{canEdit ? <button className="btn small secondary" onClick={() => openVehicle(v)}>Edit</button> : <span className="muted">Akses baca</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.vehicles.filter(v => includes(v.vehicle_name + ' ' + v.vehicle_code)).length && <Empty title="Armada tidak ditemukan" description="Coba kata kunci lain." />}
            <div className="table-footnote">Perubahan kapasitas kursi otomatis diterapkan pada penugasan perjalanan berikutnya.</div>
          </section>
        )}

        {view === 'rute' && (
          editor && selectedVersion ? (
            <RouteEditor key={editor} route={selectedRoute} version={selectedVersion} data={data} mutate={mutate} notify={notify} onBack={() => setEditor(null)} />
          ) : (
            <>
              <div className="tabs-row">
                <button className={routeTab === 'rute' ? 'active' : ''} onClick={() => setRouteTab('rute')}>
                  <Route size={16} /> Rute Kampus <span>{data.routes.length}</span>
                </button>
                <button className={routeTab === 'halte' ? 'active' : ''} onClick={() => setRouteTab('halte')}>
                  <MapPin size={16} /> Master Halte <span>{data.stops.length}</span>
                </button>
              </div>

              {routeTab === 'rute' ? (
                <div className="admin-routes">
                  {data.routes.map(r => {
                    const published = r.versions.find(v => v.status === 'published');
                    const latest = r.versions[0];
                    const draftVersion = r.versions.find(v => v.status === 'draft');
                    return (
                      <section className="surface admin-route" key={r.route_id}>
                        <div className="admin-route-top">
                          <span className="route-symbol"><Route size={22} /></span>
                          <div>
                            <h2>{r.route_name}</h2>
                            <p>{r.route_code} · Rute Putaran Kampus</p>
                          </div>
                          <Badge tone={published ? 'green' : 'amber'}>{published ? 'Aktif Dipublikasikan' : 'Draf'}</Badge>
                        </div>
                        <div className="route-meta">
                          <span><MapPin size={15} />{new Set((published || latest).stops.map(s => s.stop_id)).size} halte</span>
                          <span><Navigation size={15} />Versi {published?.version_number || latest.version_number}</span>
                          <span><BusFront size={15} />{activeVehicles.filter(v => v.route_id === r.route_id).length} unit aktif</span>
                        </div>
                        <div className="route-mini-stops">
                          {(published || latest).stops.map((p, i) => (
                            <React.Fragment key={p.route_stop_id}>
                              {i > 0 && <i />}
                              <span title={p.stop_name_snapshot}>
                                {data.stops.find(s => s.stop_id === p.stop_id)?.stop_code || `H${i + 1}`}
                              </span>
                            </React.Fragment>
                          ))}
                        </div>
                        <div className="version-history">
                          <span className="section-label">RIWAYAT VERSI</span>
                          {r.versions.map(v => (
                            <div key={v.route_version_id}>
                              <span>Versi {v.version_number}</span>
                              <Badge tone={v.status === 'published' ? 'green' : v.status === 'draft' ? 'amber' : 'neutral'}>
                                {v.status === 'published' ? 'Aktif' : v.status === 'draft' ? 'Draf' : 'Arsip'}
                              </Badge>
                              <small>{formatDate(v.published_at || v.created_at)}</small>
                              {v.status === 'draft' && canEdit && (
                                <button className="text-btn" onClick={() => setEditor(v.route_version_id)}>Edit draf <ArrowRight size={13} /></button>
                              )}
                            </div>
                          ))}
                        </div>
                        {canEdit && (
                          <button className="btn secondary full-width" onClick={() => draft(r)}>
                            {draftVersion ? 'Lanjutkan Draf Versi ' + draftVersion.version_number : 'Buat Versi Rute Baru'}
                            <ArrowRight size={15} />
                          </button>
                        )}
                      </section>
                    );
                  })}
                  {data.routes.length === 0 && <Empty title="Belum ada rute" description="Tambahkan rute dan urutan halte terlebih dahulu." icon={Route} />}
                </div>
              ) : (
                <section className="surface table-surface">
                  <div className="table-toolbar">
                    <div>
                      <h2>Master Halte Kampus ITS</h2>
                      <p>Koordinat titik pemberhentian resmi di lingkungan Kampus ITS Sukolilo.</p>
                    </div>
                    {tableSearch}
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr><th>Nama Halte</th><th>Kode</th><th>Lintang</th><th>Bujur</th><th>Tindakan</th></tr>
                      </thead>
                      <tbody>
                        {data.stops.filter(s => includes(s.stop_name + ' ' + s.stop_code)).map(s => (
                          <tr key={s.stop_id}>
                            <td><b>{s.stop_name}</b></td>
                            <td><Badge>{s.stop_code}</Badge></td>
                            <td className="tabular">{s.latitude.toFixed(5)}</td>
                            <td className="tabular">{s.longitude.toFixed(5)}</td>
                            <td>{canEdit && <button className="btn small secondary" onClick={() => openStop(s)}>Edit</button>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )
        )}

        {view === 'perjalanan' && (
          <section className="surface table-surface">
            <div className="table-toolbar">
              <div className="tabs-row inside">
                <button className={tripTab === 'aktif' ? 'active' : ''} onClick={() => setTripTab('aktif')}>
                  Berlangsung <span>{activeVehicles.length}</span>
                </button>
                <button className={tripTab === 'riwayat' ? 'active' : ''} onClick={() => setTripTab('riwayat')}>Riwayat</button>
              </div>
              {tableSearch}
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr><th>Kendaraan</th><th>Rute & Versi</th><th>Mulai</th><th>{tripTab === 'aktif' ? 'Halte Berikutnya' : 'Selesai'}</th><th>Status</th><th>Tindakan</th></tr>
                </thead>
                <tbody>
                  {data.trips.filter(t => (tripTab === 'aktif' ? t.status === 'in_progress' : t.status !== 'in_progress') && includes(t.vehicle_name + ' ' + t.route_name)).map(t => {
                    const v = data.vehicles.find(x => x.vehicle_id === t.vehicle_id);
                    return (
                      <tr key={t.trip_id}>
                        <td><b>{t.vehicle_name}</b><small className="table-sub">{t.data_mode === 'simulation' ? 'Telemetri terpadu' : 'Perangkat fisik'}</small></td>
                        <td>{t.route_name}<small className="table-sub">Versi {t.version_number}</small></td>
                        <td>{formatTime(t.started_at)} WIB<small className="table-sub">{formatDate(t.started_at)}</small></td>
                        <td>{tripTab === 'aktif' ? (v?.connection ? shortStop(v?.next_stop?.stop_name_snapshot) : 'Belum diketahui') : formatTime(t.ended_at)}</td>
                        <td>
                          <Badge tone={t.status === 'in_progress' ? 'green' : 'neutral'}>
                            {t.status === 'in_progress' ? 'Berlangsung' : t.status === 'completed' ? 'Selesai' : t.status === 'cancelled' ? 'Dibatalkan' : 'Direncanakan'}
                          </Badge>
                          {t.status === 'in_progress' && !v?.connection && <small className="text-amber table-sub">Sinyal terputus</small>}
                        </td>
                        <td>
                          {t.status === 'in_progress' && canOperate ? (
                            <button className="btn small secondary" onClick={() => setModal({ type: 'endTrip', trip: t })}>Akhiri</button>
                          ) : <span className="muted">Tersimpan</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!data.trips.some(t => (tripTab === 'aktif' ? t.status === 'in_progress' : t.status !== 'in_progress')) && (
              <Empty title={tripTab === 'aktif' ? 'Belum ada perjalanan berlangsung' : 'Riwayat belum tersedia'} description="Perjalanan tercatat otomatis saat armada beroperasi." />
            )}
          </section>
        )}

        {view === 'perangkat' && (
          <>
            <div className="device-summary">
              <span><Radio size={16} /><b>{scopeDevices.length}</b> perangkat</span>
              <span className="text-green"><Wifi size={16} /><b>{scopeDevices.filter(d => deviceState(d) === 'Terhubung').length}</b> terhubung</span>
              <span className="text-amber"><WifiOff size={16} /><b>{scopeDevices.filter(d => deviceState(d) === 'Terputus').length}</b> terputus</span>
              <select aria-label="Cakupan perangkat" value={deviceScope} onChange={e => setDeviceScope(e.target.value)}>
                <option value="bertugas">Armada sedang bertugas</option>
                <option value="semua">Semua armada</option>
              </select>
            </div>
            <section className="surface table-surface">
              <div className="table-toolbar">
                <div>
                  <h2>Status Sensor & Pelacak GPS</h2>
                  <p>Setiap unit memiliki kanal GPS dan sensor penghitung kursi terpisah.</p>
                </div>
                {tableSearch}
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr><th>Perangkat</th><th>Kendaraan</th><th>Mode</th><th>Koneksi</th><th>Kontak Terakhir</th><th>Detail</th></tr>
                  </thead>
                  <tbody>
                    {scopeDevices.filter(d => includes(d.device_uid + ' ' + d.vehicle_name)).map(d => (
                      <tr key={d.installation_id}>
                        <td>
                          <div className="table-identity">
                            <span className="device-icon">{d.device_kind === 'gps' ? <Navigation size={16} /> : <Users size={16} />}</span>
                            <span><b>{d.device_kind === 'gps' ? 'Pelacak GPS' : 'Sensor Penumpang'}</b><small>{d.device_uid}</small></span>
                          </div>
                        </td>
                        <td>{d.vehicle_name}</td>
                        <td><Badge tone={d.source_mode === 'simulation' ? 'blue' : 'green'}>{d.source_mode === 'simulation' ? 'Terpadu' : 'Perangkat Fisik'}</Badge></td>
                        <td><Badge tone={deviceState(d) === 'Terhubung' ? 'green' : deviceState(d) === 'Terputus' ? 'amber' : 'neutral'}>{deviceState(d)}</Badge></td>
                        <td>{d.last_seen_at ? ago(Math.floor((Date.now() - Date.parse(d.last_seen_at)) / 1000)) : 'Belum ada data'}</td>
                        <td><button className="btn small secondary" onClick={() => setModal({ type: 'deviceDetail', device: d })}>Riwayat</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!scopeDevices.length && <Empty title="Belum ada perangkat pada cakupan ini" description="Ubah filter ke semua armada." icon={Radio} />}
            </section>
          </>
        )}

        {view === 'analisis' && <Analytics campus={campus} notify={notify} />}

        {view === 'anggota' && (
          canEdit ? (
            <section className="surface table-surface">
              <div className="table-toolbar">
                <div>
                  <h2>Tim Pengelola <span className="count-tag">{data.members.length}</span></h2>
                  <p>Hak akses dikontrol per peran di lingkup kampus.</p>
                </div>
                {tableSearch}
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Tindakan</th></tr>
                  </thead>
                  <tbody>
                    {data.members.filter(m => includes(m.full_name + ' ' + m.email)).map(m => (
                      <tr key={m.user_id}>
                        <td><div className="table-identity"><span className="avatar pale">{m.full_name.slice(0, 1)}</span><b>{m.full_name}</b></div></td>
                        <td>{m.email}</td>
                        <td>{roleName(m.role)}</td>
                        <td><Badge tone={m.is_active ? 'green' : 'neutral'}>{m.is_active ? 'Aktif' : 'Nonaktif'}</Badge></td>
                        <td><button className="btn small secondary" onClick={() => setModal({ type: 'member', member: m })}>Ubah Akses</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : (
            <Empty title="Khusus Admin Kampus" description="Hubungi admin kampus untuk mengelola anggota tim." icon={ShieldCheck} />
          )
        )}

        {view === 'kampus' && (
          session.user.is_platform_admin ? (
            <section className="surface table-surface">
              <div className="table-toolbar">
                <div>
                  <h2>Institusi Kampus Terdaftar</h2>
                  <p>Kelola tenant kampus yang menggunakan layanan iCar Track.</p>
                </div>
              </div>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr><th>Kampus</th><th>Kode</th><th>Zona Waktu</th><th>Status</th><th>Tindakan</th></tr>
                  </thead>
                  <tbody>
                    {platformCampuses.map(c => (
                      <tr key={c.campus_id}>
                        <td><b>{c.campus_name}</b></td>
                        <td><Badge>{c.campus_code}</Badge></td>
                        <td>{c.timezone}</td>
                        <td><Badge tone={c.is_active ? 'green' : 'neutral'}>{c.is_active ? 'Aktif' : 'Nonaktif'}</Badge></td>
                        <td>
                          {c.is_active && (
                            <button className="btn small secondary" onClick={() => { setCampus(c.campus_id); go('/pengelola/ringkasan'); }}>
                              Kelola
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : <Empty title="Khusus Admin Platform" icon={ShieldCheck} />
        )}

        <footer className="admin-footer">
          <span>iCar Track · Sistem Informasi & Pemantauan Shuttle Kampus ITS</span>
          <span>Kampus ITS Sukolilo, Surabaya</span>
        </footer>
      </main>

      {/* Modals */}
      {modal?.type === 'vehicle' && (
        <FormModal
          title={modal.v ? 'Edit Armada' : 'Tambah Armada'}
          subtitle="Kapasitas kursi baru berlaku pada penugasan perjalanan berikutnya."
          fields={[
            { name: 'vehicle_name', label: 'Nama kendaraan', value: modal.v?.vehicle_name },
            { name: 'vehicle_code', label: 'Kode kendaraan', value: modal.v?.vehicle_code },
            { name: 'capacity_passengers', label: 'Kapasitas kursi', type: 'number', min: 1, max: 100, value: modal.v?.capacity_passengers ?? 15 },
            {
              name: 'operational_condition',
              label: 'Kondisi kendaraan',
              type: 'select',
              value: modal.v?.operational_condition ?? 'available',
              options: [
                { value: 'available', label: 'Tersedia' },
                { value: 'maintenance', label: 'Perawatan' },
                ...(modal.v ? [{ value: 'retired', label: 'Arsipkan kendaraan' }] : [])
              ]
            },
            { name: 'default_route_id', label: 'Rute acuan', type: 'select', full: true, required: false, value: modal.v?.default_route_id ?? routeOptions[1]?.value ?? '', options: routeOptions }
          ]}
          onClose={() => setModal(null)}
          onSubmit={values => save('/admin/vehicles' + (modal.v ? '/' + modal.v.vehicle_id : ''), modal.v ? 'PUT' : 'POST', values, 'Data armada tersimpan.')}
        />
      )}

      {modal?.type === 'stop' && (
        <FormModal
          title={modal.s ? 'Edit Master Halte' : 'Tambah Halte'}
          subtitle="Versi rute yang sedang aktif tetap mempertahankan snapshot koordinat sebelumnya."
          fields={[
            { name: 'stop_name', label: 'Nama halte', value: modal.s?.stop_name },
            { name: 'stop_code', label: 'Kode halte', value: modal.s?.stop_code },
            { name: 'latitude', label: 'Lintang (Latitude)', type: 'number', step: 'any', min: -90, max: 90, value: modal.s?.latitude ?? -7.2818 },
            { name: 'longitude', label: 'Bujur (Longitude)', type: 'number', step: 'any', min: -180, max: 180, value: modal.s?.longitude ?? 112.7945 },
            ...(modal.s ? [{ name: 'is_active', label: 'Status', type: 'select', value: modal.s.is_active, options: [{ value: 1, label: 'Aktif' }, { value: 0, label: 'Nonaktif' }] }] : [])
          ]}
          onClose={() => setModal(null)}
          onSubmit={values => save('/admin/stops' + (modal.s ? '/' + modal.s.stop_id : ''), modal.s ? 'PUT' : 'POST', { ...values, is_active: Number(values.is_active ?? 1) }, 'Data halte tersimpan.')}
        />
      )}

      {modal?.type === 'route' && <NewRouteModal data={data} onClose={() => setModal(null)} onSubmit={values => save('/admin/routes', 'POST', values, 'Rute baru disimpan sebagai draf.')} />}

      {modal?.type === 'trip' && (
        <FormModal
          title="Mulai Perjalanan"
          subtitle="Setiap unit hanya dapat menjalankan satu perjalanan aktif dalam satu waktu."
          fields={[
            {
              name: 'vehicle_id',
              label: 'Unit Armada',
              type: 'select',
              value: data.vehicles.find(v => !v.trip && v.operational_condition === 'available')?.vehicle_id || '',
              options: [{ value: '', label: 'Pilih kendaraan' }, ...data.vehicles.filter(v => !v.trip && v.operational_condition === 'available').map(v => ({ value: v.vehicle_id, label: v.vehicle_name }))]
            },
            { name: 'route_id', label: 'Rute Terpublikasi', type: 'select', value: routeOptions[1]?.value || '', options: routeOptions },
            { name: 'data_mode', label: 'Sumber Data', type: 'select', value: 'simulation', options: [{ value: 'simulation', label: 'Telemetri Terpadu' }, { value: 'live', label: 'Perangkat Fisik (IoT)' }] }
          ]}
          submitLabel="Mulai Perjalanan"
          onClose={() => setModal(null)}
          onSubmit={values => save('/admin/trips', 'POST', values, 'Perjalanan dimulai.')}
        />
      )}

      {modal?.type === 'endTrip' && (
        <Confirm
          title="Akhiri perjalanan?"
          description={`${modal.trip.vehicle_name} akan selesai bertugas dan riwayat putarannya tersimpan di database.`}
          label="Akhiri Perjalanan"
          onClose={() => setModal(null)}
          onConfirm={() => save('/admin/trips/' + modal.trip.trip_id + '/end', 'POST', {}, 'Perjalanan diakhiri.')}
        />
      )}

      {modal?.type === 'device' && (
        <FormModal
          title="Pasang Perangkat Sumber Data"
          subtitle="Perangkat baru menggantikan pemasangan aktif sejenis. Token hanya ditampilkan sekali."
          fields={[
            {
              name: 'vehicle_id',
              label: 'Armada (tidak sedang bertugas)',
              type: 'select',
              value: '',
              options: [{ value: '', label: 'Pilih kendaraan' }, ...data.vehicles.filter(v => !v.trip).map(v => ({ value: v.vehicle_id, label: v.vehicle_name }))]
            },
            { name: 'device_kind', label: 'Jenis Perangkat', type: 'select', value: 'gps', options: [{ value: 'gps', label: 'Pelacak GPS' }, { value: 'occupancy', label: 'Sensor Penghitung Penumpang' }] },
            { name: 'source_mode', label: 'Mode', type: 'select', value: 'simulation', options: [{ value: 'simulation', label: 'Telemetri Terpadu' }, { value: 'live', label: 'Perangkat Fisik (IoT)' }] }
          ]}
          onClose={() => setModal(null)}
          onSubmit={async values => { const r = await save('/admin/devices', 'POST', values, 'Perangkat dipasang.'); setDeviceKey(r); }}
        />
      )}

      {modal?.type === 'deviceDetail' && (
        <Modal title="Riwayat Pemasangan Perangkat" subtitle={modal.device.device_uid} onClose={() => setModal(null)}>
          <div className="device-history">
            {data.devices.filter(d => d.device_id === modal.device.device_id).map(d => (
              <div key={d.installation_id}>
                <span className="timeline-dot"><Check size={13} /></span>
                <div>
                  <h3>{d.vehicle_name}</h3>
                  <p>{formatDate(d.installed_at)} · {formatTime(d.installed_at)} WIB</p>
                  <Badge tone={d.removed_at ? 'neutral' : 'green'}>{d.removed_at ? 'Dilepas ' + formatTime(d.removed_at) : 'Aktif terpasang'}</Badge>
                </div>
              </div>
            ))}
            <Notice>Kontak terakhir {modal.device.last_seen_at ? formatTime(modal.device.last_seen_at) + ' WIB' : 'belum tersedia'}.</Notice>
          </div>
        </Modal>
      )}

      {deviceKey && (
        <Modal title="Kunci Integrasi Perangkat" subtitle="Salin token ini sekarang. Kunci tidak dapat dilihat kembali setelah jendela ditutup." onClose={() => setDeviceKey(null)}>
          <div className="key-panel">
            <label>Bearer Token<textarea readOnly value={deviceKey.api_key} rows={3} /></label>
            <button
              className="btn primary"
              onClick={async () => {
                try { await navigator.clipboard.writeText(deviceKey.api_key); notify('Token disalin.'); }
                catch { notify('Pilih dan salin token dari kolom di atas.'); }
              }}
            >
              <Copy size={15} /> Salin Token
            </button>
            <p>Endpoint pengiriman telemetri: <code>POST /api/telemetry</code>.</p>
          </div>
        </Modal>
      )}

      {modal?.type === 'member' && (
        <FormModal
          title={modal.member ? 'Ubah Hak Akses' : 'Tambah Anggota'}
          subtitle="Akses berlaku pada ruang kerja kampus yang aktif."
          fields={[
            ...(!modal.member
              ? [
                  { name: 'full_name', label: 'Nama lengkap' },
                  { name: 'email', label: 'Email', type: 'email' },
                  { name: 'password', label: 'Kata sandi awal', type: 'password', hint: 'Minimal 8 karakter.' }
                ]
              : []),
            {
              name: 'role',
              label: 'Peran',
              type: 'select',
              value: modal.member?.role ?? 'operator',
              options: [
                { value: 'campus_admin', label: 'Admin Kampus' },
                { value: 'operator', label: 'Operator Armada' },
                { value: 'analyst', label: 'Analis Operasional' }
              ]
            },
            ...(modal.member ? [{ name: 'is_active', label: 'Status', type: 'select', value: modal.member.is_active, options: [{ value: 1, label: 'Aktif' }, { value: 0, label: 'Nonaktif' }] }] : [])
          ]}
          onClose={() => setModal(null)}
          onSubmit={values => save('/admin/members' + (modal.member ? '/' + modal.member.user_id : ''), modal.member ? 'PUT' : 'POST', { ...values, is_active: Number(values.is_active ?? 1) }, 'Keanggotaan diperbarui.')}
        />
      )}

      {modal?.type === 'campus' && (
        <FormModal
          title="Tambah Kampus"
          subtitle="Menambahkan tenant kampus baru pada platform."
          fields={[
            { name: 'campus_name', label: 'Nama kampus' },
            { name: 'campus_code', label: 'Kode kampus', maxLength: 30 },
            { name: 'is_active', label: 'Status', type: 'select', value: 1, options: [{ value: 1, label: 'Aktif' }, { value: 0, label: 'Nonaktif' }] }
          ]}
          onClose={() => setModal(null)}
          onSubmit={async values => {
            await save('/admin/campuses', 'POST', { ...values, is_active: Number(values.is_active) }, 'Kampus ditambahkan.');
            setPlatformCampuses(await api('/admin/campuses?campus=' + campus));
          }}
        />
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, unit, note, color = 'navy' }) {
  return (
    <section className="stat">
      <div>
        <span className="stat-label">{label}</span>
        <span className={'stat-icon ' + color}><Icon size={18} /></span>
      </div>
      <div className="stat-value tabular">{value}<span>{unit}</span></div>
      <p>{note}</p>
    </section>
  );
}

function Confirm({ title, description, label, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal title={title} onClose={onClose}>
      <div className="confirm-body">
        <p>{description}</p>
        {error && <p className="form-error">{error}</p>}
      </div>
      <footer className="modal-footer">
        <button className="btn secondary" onClick={onClose}>Batal</button>
        <button className="btn primary" disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm(); onClose(); } catch (e) { setError(e.message); setBusy(false); } }}>
          {busy ? 'Memproses…' : label}
        </button>
      </footer>
    </Modal>
  );
}

function NewRouteModal({ data, onClose, onSubmit }) {
  const [ids, setIds] = useState(data.stops.slice(0, 6).map(s => s.stop_id));
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Tambah Rute Kampus" subtitle="Pilih urutan halte. Halte awal otomatis ditutup sebagai titik akhir putaran." onClose={onClose}>
      <form onSubmit={async e => { e.preventDefault(); setBusy(true); try { await onSubmit({ route_name: name, route_code: code, stop_ids: ids }); onClose(); } catch (err) { setError(err.message); setBusy(false); } }}>
        <div className="form-grid">
          <label>Nama rute<input required value={name} maxLength={150} onChange={e => setName(e.target.value)} /></label>
          <label>Kode rute<input required value={code} maxLength={30} onChange={e => setCode(e.target.value)} /></label>
        </div>
        <div className="form-checklist">
          <span className="section-label">HALTE DALAM RUTE</span>
          {data.stops.map(s => (
            <label key={s.stop_id}>
              <input type="checkbox" checked={ids.includes(s.stop_id)} onChange={e => setIds(e.target.checked ? [...ids, s.stop_id] : ids.filter(x => x !== s.stop_id))} />
              <span>{s.stop_name}</span>
              <small>{ids.includes(s.stop_id) ? `#${ids.indexOf(s.stop_id) + 1}` : ''}</small>
            </label>
          ))}
        </div>
        {error && <p className="form-error">{error}</p>}
        <footer className="modal-footer">
          <button className="btn secondary" type="button" onClick={onClose}>Batal</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan Draf'}</button>
        </footer>
      </form>
    </Modal>
  );
}

function RouteEditor({ route, version, data, mutate, notify, onBack }) {
  const initial = version.stops.map(s => s.stop_id);
  if (initial.length > 1 && initial[0] === initial.at(-1)) initial.pop();
  const [ids, setIds] = useState(initial);
  const [minutes, setMinutes] = useState(Math.round(version.stops.reduce((n, s) => n + (s.expected_seconds_from_previous || 0), 0) / 60) || 18);
  const [add, setAdd] = useState(data.stops[0]?.stop_id || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(null);

  const ordered = ids.map(id => data.stops.find(s => s.stop_id === id)).filter(Boolean);
  const loop = ordered.length ? [...ordered, ordered[0]] : [];
  const preview = {
    ...data,
    vehicles: [],
    routes: [{
      ...route,
      version: {
        ...version,
        path: loop.map(s => [s.longitude, s.latitude]),
        stops: loop.map((s, i) => ({ ...s, route_stop_id: String(i), stop_name_snapshot: s.stop_name, latitude_snapshot: s.latitude, longitude_snapshot: s.longitude }))
      }
    }]
  };

  function move(a, b) {
    if (b < 0 || b >= ids.length) return;
    const next = [...ids];
    const item = next.splice(a, 1)[0];
    next.splice(b, 0, item);
    setIds(next);
  }

  async function save(publish = false) {
    setBusy(true);
    setError('');
    try {
      await mutate('/admin/versions/' + version.route_version_id, 'PUT', { stop_ids: ids, duration_minutes: Number(minutes) });
      if (publish) await mutate('/admin/versions/' + version.route_version_id + '/publish', 'POST', {});
      notify(publish ? 'Versi rute baru dipublikasikan.' : 'Draf rute tersimpan.');
      if (publish) onBack();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  return (
    <div className="route-editor">
      <div className="editor-top">
        <button className="back-text" onClick={onBack}><ArrowLeft size={16} /> Daftar Rute</button>
        <Badge tone="amber">Draf Versi {version.version_number}</Badge>
        <div>
          <button className="btn secondary" disabled={busy} onClick={() => save()}><Save size={15} /> Simpan Draf</button>
          <button className="btn primary" disabled={busy} onClick={() => save(true)}><Send size={15} /> Simpan & Publikasikan</button>
        </div>
      </div>

      <div className="editor-layout">
        <section className="surface editor-form">
          <h2>{route.route_name}</h2>
          <p>Perjalanan aktif tetap memakai versi rute sebelumnya hingga putaran selesai.</p>
          <label>
            Durasi acuan 1 putaran (menit)
            <input type="number" aria-label="Durasi acuan satu putaran" min="1" max="120" value={minutes} onChange={e => setMinutes(e.target.value)} />
          </label>
          <h3 className="section-label">URUTAN HALTE</h3>
          <div className="editor-stops">
            {ordered.map((s, i) => (
              <div
                key={i}
                draggable
                onDragStart={() => setDrag(i)}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); }}
              >
                <GripVertical size={15} className="muted" />
                <span className="stop-letter">{i + 1}</span>
                <b>{shortStop(s.stop_name)}</b>
                <div>
                  <button aria-label={'Naikkan ' + s.stop_name} disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp size={14} /></button>
                  <button aria-label={'Turunkan ' + s.stop_name} disabled={i === ids.length - 1} onClick={() => move(i, i + 1)}><ArrowDown size={14} /></button>
                  <button aria-label={'Hapus ' + s.stop_name} onClick={() => setIds(ids.filter((_, j) => j !== i))}>×</button>
                </div>
              </div>
            ))}
          </div>
          {ordered.length > 0 && <p className="loop-note"><RefreshCw size={13} /> Kembali ke {shortStop(ordered[0].stop_name)} di akhir putaran.</p>}
          <div className="inline-form">
            <select aria-label="Halte yang akan ditambahkan" value={add} onChange={e => setAdd(e.target.value)}>
              {data.stops.map(s => <option key={s.stop_id} value={s.stop_id}>{s.stop_name}</option>)}
            </select>
            <button className="icon-btn" title="Tambah halte" aria-label="Tambah halte" onClick={() => { if (add) setIds([...ids, add]); }}><Plus size={18} /></button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
        </section>

        <section className="surface editor-map">
          <CampusMap data={preview} routeId={route.route_id} editor showSpotlight={false} onStop={() => {}} />
        </section>
      </div>
    </div>
  );
}

function Analytics({ campus, notify }) {
  const [period, setPeriod] = useState('yesterday');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => api('/admin/analytics?campus=' + campus + '&period=' + period).then(d => { if (alive) { setData(d); setError(''); } }).catch(e => { if (alive) setError(e.message); });
    load();
    const t = setInterval(load, 10000);
    return () => { alive = false; clearInterval(t); };
  }, [campus, period]);

  if (error) return <Notice tone="amber">{error}</Notice>;
  if (!data) return <div className="loading">Menghitung metrik operasional…</div>;

  const hourly = data.hourly.filter(h => h.samples > 0);
  const peak = hourly.length ? hourly.reduce((a, b) => (b.value > a.value ? b : a)) : null;
  const number = (n, unit) => (n == null ? '—' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(n) + (unit || ''));

  function download() {
    const rows = [
      ['Indikator', 'Nilai'],
      ['Periode', period],
      ['Perjalanan selesai', data.completed],
      ['Rata-rata putaran (menit)', data.mean_duration_min ?? 'Belum tersedia'],
      ['Rata-rata okupansi (%)', data.mean_occupancy ?? 'Belum tersedia'],
      ['Galat absolut ETA (menit)', data.mae_min ?? 'Belum tersedia'],
      ['Prediksi dievaluasi', data.predictions],
      [],
      ['Jam', 'Okupansi (%)', 'Jumlah sampel'],
      ...data.hourly.map(h => [h.hour, h.value ?? 'Tidak ada sampel', h.samples])
    ];
    const csv = '\uFEFF' + rows.map(r => r.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iCar-Track-Analisis-' + period + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Ringkasan analisis CSV diunduh.');
  }

  return (
    <>
      <div className="analytics-toolbar">
        <div className="segmented">
          {[['today', 'Hari Ini'], ['yesterday', 'Kemarin'], ['week', '7 Hari']].map(([key, label]) => (
            <button key={key} className={period === key ? 'active' : ''} onClick={() => setPeriod(key)}>{label}</button>
          ))}
        </div>
        <span className="muted">{formatDate(data.from)}{period === 'week' ? ' – ' + formatDate(data.to) : ''}</span>
        <button className="btn secondary" onClick={download}><Download size={15} /> Unduh CSV</button>
      </div>

      <div className="stat-grid four">
        <Stat icon={CheckCircle2} label="Putaran Selesai" value={data.completed} unit="putaran" note="Hanya perjalanan tuntas" />
        <Stat icon={Clock3} label="Rata-rata Putaran" value={number(data.mean_duration_min)} unit="menit" note="Durasi penuh 6 halte" color="blue" />
        <Stat icon={Users} label="Rata-rata Okupansi" value={number(data.mean_occupancy, '%')} note={`${data.samples} sampel sensor`} color="green" />
        <Stat icon={Activity} label="Galat Absolut ETA" value={number(data.mae_min)} unit="menit" note={`${data.predictions} prediksi terevaluasi`} color="amber" />
      </div>

      <div className="charts-grid">
        <section className="surface chart-surface">
          <div className="surface-heading">
            <div>
              <h2>Profil Okupansi Harian</h2>
              <p>Persentase rata-rata keterisian kursi per jam.</p>
            </div>
            <Badge tone="blue">Okupansi</Badge>
          </div>
          {hourly.length ? (
            <svg className="bar-chart" viewBox="0 0 560 260" role="img" aria-label="Grafik okupansi harian">
              {[0, 25, 50, 75, 100].map(v => (
                <g key={v}>
                  <line x1="45" x2="542" y1={215 - v * 1.7} y2={215 - v * 1.7} stroke="#e8eef2" />
                  <text x="33" y={219 - v * 1.7} textAnchor="end">{v}%</text>
                </g>
              ))}
              {hourly.map((h, i) => {
                const w = 470 / hourly.length, x = 58 + i * w;
                return (
                  <g key={h.hour}>
                    <rect x={x} y={215 - h.value * 1.7} width={Math.min(48, w - 14)} height={h.value * 1.7} rx="6" fill={peak === h ? '#0f2942' : '#4285f4'} />
                    <text x={x + Math.min(48, w - 14) / 2} y={205 - h.value * 1.7} textAnchor="middle" className="bar-value">{Math.round(h.value)}%</text>
                    <text x={x + Math.min(48, w - 14) / 2} y="240" textAnchor="middle">{h.hour}</text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <Empty title="Belum ada sampel pada periode ini" description="Pilih periode Kemarin atau 7 Hari untuk melihat tren." icon={ChartNoAxesCombined} />
          )}
        </section>

        <section className="surface chart-surface">
          <div className="surface-heading">
            <div>
              <h2>Distribusi Akurasi ETA</h2>
              <p>Selisih absolut prediksi kedatangan dibanding waktu tiba aktual.</p>
            </div>
          </div>
          {data.predictions ? (
            <div className="error-bars">
              {data.error_bins.map(b => (
                <div key={b.label}>
                  <span>{b.label} mnt</span>
                  <div><i style={{ width: Math.max(3, (b.count / Math.max(...data.error_bins.map(x => x.count), 1)) * 100) + '%' }} /></div>
                  <b>{b.count}</b>
                </div>
              ))}
              <small>{data.predictions} sampel prediksi dibandingkan dengan waktu tiba di halte.</small>
            </div>
          ) : (
            <Empty title="Menunggu data kedatangan halte" description="Akurasi dihitung setelah armada melintasi halte." icon={Clock3} />
          )}
        </section>
      </div>

      <section className="surface analyst-note">
        <span className="attention-icon"><ChartNoAxesCombined size={22} /></span>
        <div>
          <Badge tone="blue">REKOMENDASI OPERASIONAL</Badge>
          <h3>{peak ? `Puncak Keterisian Kursi pada Pukul ${peak.hour} WIB` : 'Kumpulkan Data Lebih Lanjut'}</h3>
          <p>
            {peak
              ? `Rata-rata okupansi mencapai ${number(peak.value, '%')} dari ${peak.samples} sampel sensor. Pertimbangkan penyesuaian headway atau penambahan unit siaga pada jam pergantian kuliah tersebut.`
              : 'Evaluasi otomatis akan muncul setelah sampel perjalanan dan kedatangan halte terkumpul.'}
          </p>
        </div>
      </section>
    </>
  );
}
