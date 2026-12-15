import React, { useEffect, useState } from 'react';
import {
  Home as HomeIcon, BusFront, MapPin, Route, ChevronRight, ArrowLeft, Search, ArrowUpRight,
  Clock3, LocateFixed, ArrowRight, Users, Compass, PanelLeftClose, PanelLeftOpen,
  Info, CalendarClock
} from 'lucide-react';
import { Badge, ServiceBadge, Occupancy, Empty, eta, ago, shortStop, stopSub, go, Notice } from './ui.jsx';
import { CampusMap, SeatCabinView } from './map.jsx';
import HomePage from './home.jsx';

export default function Student({ data, view = 'peta', theme = 'light' }) {
  const [selected, setSelected] = useState(null);
  const [stopId, setStopId] = useState(null);
  const [routeId, setRouteId] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('semua');
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [detailMode, setDetailMode] = useState(false);

  useEffect(() => {
    if (view !== 'peta') {
      setDrawerOpen(true);
      setDetailMode(false);
    }
    setSearch('');
    setFilter('semua');
  }, [view]);

  const vehicles = data.vehicles.filter(v => v.trip);
  const allVehicles = data.vehicles || [];
  const active = vehicles.find(v => v.vehicle_id === selected) || null;
  const stop = data.stops.find(s => s.stop_id === stopId) || null;
  const route = data.routes.find(r => r.route_id === routeId) || data.routes[0];

  const selectV = id => {
    setSelected(id);
    setStopId(null);
  };
  const trackOnMap = id => {
    setSelected(id);
    setStopId(null);
    setDetailMode(false);
    go('/mahasiswa/peta');
  };
  const selectS = id => {
    setStopId(id);
    setSelected(null);
    setDetailMode(false);
    setDrawerOpen(true);
  };
  const back = () => {
    setSelected(null);
    setStopId(null);
    setDetailMode(false);
  };

  const matches = text => text.toLowerCase().includes(search.toLowerCase());
  const shown = vehicles.filter(v =>
    (!routeId || v.route_id === routeId) &&
    matches(v.vehicle_name + ' ' + v.route_name + ' ' + v.vehicle_code) &&
    (filter === 'semua' ||
      (filter === 'tersedia' && v.occupancy.count !== null && !v.is_full) ||
      (filter === 'penuh' && v.is_full) ||
      (filter === 'terputus' && !v.connection))
  );

  const tabs = [
    ['beranda', HomeIcon, 'Beranda'],
    ['peta', Compass, 'Peta'],
    ['armada', BusFront, 'Armada'],
    ['rute', Route, 'Rute'],
    ['halte', MapPin, 'Halte']
  ];

  const distance = r => ((r?.version?.stops?.at(-1)?.distance_from_start_m || 0) / 1000).toFixed(1);
  const tripEta = v => (v.next_stop ? eta(v.etas?.[v.next_stop.stop_id]) : 'Belum tersedia');

  // Mini visual seat dots inside vehicle list row
  function renderMiniSeats(v) {
    if (v.occupancy?.count == null || !v.seats) return null;
    return (
      <div className="mini-seat-strip" aria-hidden="true">
        {v.seats.map(s => (
          <span key={s.code} className={s.occupied ? 'occ' : 'free'} />
        ))}
      </div>
    );
  }

  function vehicleRow(v) {
    const toneClass = !v.connection ? 'tone-offline' : v.is_full ? 'tone-full' : 'tone-ok';
    return (
      <button
        type="button"
        className={'vehicle-row ' + toneClass + (selected === v.vehicle_id ? ' selected' : '')}
        key={v.vehicle_id}
        onClick={() => selectV(v.vehicle_id)}
      >
        <div className="vehicle-row-top">
          <span className={'vehicle-icon ' + (!v.connection ? 'gray' : v.is_full ? 'coral' : '')}>
            <BusFront size={20} />
          </span>
          <span className="vehicle-name">
            <strong>{v.vehicle_name}</strong>
            <small>
              {v.connection
                ? 'Menuju ' + shortStop(v.next_stop?.stop_name_snapshot)
                : 'Terakhir aktif ' + ago(v.position?.age).toLowerCase()}
            </small>
          </span>
          <span className="vehicle-eta-chip">
            <Clock3 size={12} />
            {v.connection ? tripEta(v) : '—'}
          </span>
        </div>

        <div className="row-status">
          <ServiceBadge v={v} />
          <span className="seat-summary-text">
            {v.occupancy.count == null
              ? 'Sensor menunggu'
              : v.is_full
                ? `${v.capacity}/${v.capacity} · Penuh`
                : `${v.free_seats} kursi kosong (${v.occupancy.count}/${v.capacity})`}
          </span>
        </div>

        {renderMiniSeats(v) || <Occupancy v={v} />}
      </button>
    );
  }

  const showVehicleDrawerDetail = active && detailMode;

  // Halaman Beranda Scrollytelling 3D Interaktif
  if (view === 'beranda') {
    return (
      <>
        <HomePage data={data} />
        <nav className="mobile-nav" aria-label="Navigasi mahasiswa">
          {tabs.map(([k, Icon, label]) => (
            <button type="button" key={k} className={view === k ? 'active' : ''} onClick={() => go('/mahasiswa/' + k)}>
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </>
    );
  }

  // Halaman khusus Direktori Armada (berbeda penuh dari Peta Live!)
  if (view === 'armada') {
    const totalFreeSeats = vehicles.reduce((acc, v) => acc + (v.free_seats ?? 0), 0);
    const totalActiveCap = vehicles.reduce((acc, v) => acc + (v.occupancy?.count != null ? v.capacity : 0), 0);
    const fleetShown = allVehicles.filter(v =>
      matches(v.vehicle_name + ' ' + v.route_name + ' ' + v.vehicle_code) &&
      (filter === 'semua' ||
        (filter === 'beroperasi' && !!v.trip) ||
        (filter === 'tersedia' && v.trip && v.occupancy.count !== null && !v.is_full) ||
        (filter === 'penuh' && v.trip && v.is_full) ||
        (filter === 'terputus' && v.trip && !v.connection) ||
        (filter === 'nonaktif' && !v.trip))
    );

    return (
      <div className="fleet-page">
        <div className="fleet-container">
          <header className="fleet-hero">
            <div>
              <span className="eyebrow"><span className="tiny-dot" />DIREKTORI ARMADA · KAMPUS ITS SUKOLILO</span>
              <h1>Daftar & Ketersediaan Armada i-Car</h1>
              <p>Bandingkan status operasi, jumlah kursi kosong, dan estimasi tiba seluruh unit i-Car ITS dalam satu tampilan.</p>
            </div>
            <button type="button" className="btn primary" onClick={() => go('/mahasiswa/peta')}>
              <Compass size={16} /> Buka Peta Live 3D
            </button>
          </header>

          <div className="fleet-kpi-grid">
            <div className="fleet-kpi">
              <span className="kpi-label">Total Armada ITS</span>
              <strong className="tabular">{allVehicles.length} <span>unit</span></strong>
              <small>{data.stats.running} beroperasi · {data.stats.maintenance} perawatan</small>
            </div>
            <div className="fleet-kpi accent-green">
              <span className="kpi-label">Kursi Kosong Saat Ini</span>
              <strong className="tabular">{totalFreeSeats} <span>kursi</span></strong>
              <small>Dari {totalActiveCap || 30} kursi armada terhubung</small>
            </div>
            <div className="fleet-kpi accent-blue">
              <span className="kpi-label">Rute Utama Aktif</span>
              <strong>6 Halte</strong>
              <small>Asrama → Manarul Ilmi → Gerbang → TL → Rektorat → Kantin</small>
            </div>
            <div className="fleet-kpi accent-amber">
              <span className="kpi-label">Jadwal Shift Resmi</span>
              <strong>2 Shift / Hari</strong>
              <small>Senin–Jumat · 10.00–11.00 & 14.00–15.00 WIB</small>
            </div>
          </div>

          <div className="fleet-toolbar">
            <div className="fleet-search">
              <Search size={16} />
              <input
                aria-label="Cari armada i-Car"
                placeholder="Cari nama unit, kode (IC-01), atau rute…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && <button type="button" className="search-clear-btn" aria-label="Hapus pencarian" onClick={() => setSearch('')}>×</button>}
            </div>
            <div className="fleet-filter-pills">
              {[
                ['semua', `Semua (${allVehicles.length})`],
                ['beroperasi', `Beroperasi (${vehicles.length})`],
                ['tersedia', 'Ada Kursi'],
                ['penuh', 'Penuh'],
                ['terputus', 'Terputus'],
                ['nonaktif', 'Siap / Perawatan']
              ].map(([k, label]) => (
                <button type="button" key={k} className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="fleet-card-grid">
            {fleetShown.map(v => {
              const toneClass = !v.trip ? 'tone-idle' : !v.connection ? 'tone-offline' : v.is_full ? 'tone-full' : 'tone-ok';
              const count = v.occupancy?.count;
              return (
                <article key={v.vehicle_id} className={'fleet-unit-card ' + toneClass}>
                  <div className="fleet-unit-head">
                    <span className={'vehicle-icon ' + (!v.trip || !v.connection ? 'gray' : v.is_full ? 'coral' : '')}>
                      <BusFront size={22} />
                    </span>
                    <div className="fleet-unit-title">
                      <div className="fleet-unit-name-row">
                        <h3>{v.vehicle_name}</h3>
                        <Badge tone="neutral">{v.vehicle_code}</Badge>
                      </div>
                      <small>{v.route_name}</small>
                    </div>
                    <ServiceBadge v={v} />
                  </div>

                  <div className="fleet-unit-metrics">
                    <div className="fleet-metric">
                      <span><MapPin size={13} />Tujuan Berikutnya</span>
                      <b>{v.trip && v.connection ? shortStop(v.next_stop?.stop_name_snapshot) : v.trip ? 'Sinyal terputus' : v.service_status === 'maintenance' ? 'Dalam perawatan' : 'Menunggu jadwal'}</b>
                    </div>
                    <div className="fleet-metric">
                      <span><Clock3 size={13} />Estimasi Tiba</span>
                      <b className="tabular">{v.trip && v.connection ? tripEta(v) : '—'}</b>
                    </div>
                    <div className="fleet-metric">
                      <span><Users size={13} />Kapasitas</span>
                      <b className="tabular">
                        {!v.trip
                          ? `${v.capacity} kursi`
                          : count == null
                            ? `— / ${v.capacity}`
                            : v.is_full
                              ? `${count}/${v.capacity} (Penuh)`
                              : `${v.free_seats} kosong (${count}/${v.capacity})`}
                      </b>
                    </div>
                  </div>

                  {v.trip ? (
                    <div className="fleet-unit-seats">
                      {renderMiniSeats(v) || <Occupancy v={v} />}
                      <div className="fleet-seat-meta">
                        <span><LocateFixed size={12} />GPS {ago(v.position?.age).toLowerCase()}</span>
                        <span>{v.connection && v.occupancy?.count != null ? `${Math.round((v.occupancy.count / v.capacity) * 100)}% terisi` : 'Menunggu sensor'}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="fleet-unit-idle-note">
                      {v.service_status === 'maintenance'
                        ? 'Unit sedang menjalani pemeriksaan berkala di pool ITS.'
                        : 'Unit siaga di pool ITS dan siap ditugaskan saat jam sibuk.'}
                    </div>
                  )}

                  <div className="fleet-unit-footer">
                    {v.trip ? (
                      <button type="button" className="btn primary full-width" onClick={() => trackOnMap(v.vehicle_id)}>
                        <Compass size={15} /> Lacak & Zoom Kursi di Peta Live
                        <ArrowRight size={15} />
                      </button>
                    ) : (
                      <button type="button" className="btn secondary full-width" disabled>
                        Tidak Sedang Beroperasi
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {fleetShown.length === 0 && (
            <Empty title="Tidak ada unit armada yang cocok" description="Coba ubah filter atau kata kunci pencarian." />
          )}
        </div>

        <nav className="mobile-nav" aria-label="Navigasi mahasiswa">
          {tabs.map(([k, Icon, label]) => (
            <button type="button" key={k} className={view === k ? 'active' : ''} onClick={() => go('/mahasiswa/' + k)}>
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    );
  }

  return (
    <div className={'student-shell ' + (drawerOpen ? 'drawer-open' : 'drawer-collapsed')}>
      {/* Panel Samping Kiri (Floating/Docked ala Google Maps) */}
      <aside className={'student-drawer ' + (drawerOpen ? 'open' : 'closed')}>
        <div className="drawer-header">
          {showVehicleDrawerDetail || stop ? (
            <button type="button" className="back-text" onClick={back}>
              <ArrowLeft size={16} />
              <span>Kembali ke daftar</span>
            </button>
          ) : (
            <div className="drawer-title-group">
              <h2>{view === 'halte' ? '6 Halte Resmi i-Car' : view === 'rute' ? 'Rute Resmi ITS' : 'Armada i-Car ITS'}</h2>
              <span className="count-tag">
                {view === 'halte' ? data.stops.length : view === 'rute' ? data.routes.length : vehicles.length}
              </span>
            </div>
          )}
          <button
            type="button"
            className="drawer-toggle-btn desktop-only-btn"
            onClick={() => setDrawerOpen(false)}
            aria-label="Sembunyikan panel samping"
            title="Sembunyikan panel (peta penuh)"
          >
            <PanelLeftClose size={17} />
          </button>
        </div>

        {/* Konten Panel */}
        <div className="drawer-body">
          {showVehicleDrawerDetail ? (
            <div className="vehicle-detail">
              <div className="detail-hero">
                <span className={'vehicle-icon big ' + (active.is_full ? 'coral' : !active.connection ? 'gray' : '')}>
                  <BusFront size={26} />
                </span>
                <div>
                  <h2>{active.vehicle_name}</h2>
                  <p>{active.route_name}</p>
                </div>
              </div>

              <div className="detail-badges">
                <ServiceBadge v={active} />
                <Badge tone="blue">{active.vehicle_code}</Badge>
              </div>

              {!active.connection && (
                <Notice tone="amber">
                  Sinyal kendaraan terputus sejak {ago(active.position?.age).toLowerCase()}. Menunggu pembaruan GPS & sensor kabin.
                </Notice>
              )}

              <div className="arrival-panel">
                <span>Estimasi tiba di {shortStop(active.next_stop?.stop_name_snapshot)}</span>
                <strong>
                  {active.connection ? tripEta(active) : 'Belum tersedia'}
                  <ArrowUpRight size={24} />
                </strong>
                <small>Berhenti ±30 detik di setiap halte resmi ITS.</small>
              </div>

              {/* Denah Kursi Mobil juga tampil di detail panel */}
              <div className="drawer-cabin-box">
                <h3 className="section-label">DENAH KURSI KABIN</h3>
                <SeatCabinView vehicle={active} compact />
              </div>

              <Occupancy v={active} large />

              <div className="update-times">
                <span><LocateFixed size={14} />Pembaruan GPS <b>{ago(active.position?.age)}</b></span>
                <span><Users size={14} />Sensor Okupansi <b>{active.occupancy.count == null ? 'Belum tersedia' : ago(active.occupancy.age)}</b></span>
              </div>

              <h3 className="section-label">URUTAN HALTE PERJALANAN</h3>
              <div className="stop-timeline">
                {active.visits.map((p, i) => (
                  <button
                    key={p.trip_stop_id}
                    className={p.status === 'departed' ? 'passed' : p.stop_id === active.next_stop?.stop_id ? 'is-next' : ''}
                    onClick={() => selectS(p.stop_id)}
                  >
                    <span className="timeline-dot">{i + 1}</span>
                    <span>
                      <b>{shortStop(p.stop_name_snapshot)}</b>
                      <small>
                        {p.status === 'departed'
                          ? 'Sudah dilewati'
                          : p.stop_id === active.next_stop?.stop_id
                            ? `Tujuan berikutnya · ${active.connection ? eta(active.etas?.[p.stop_id]) : '—'}`
                            : active.connection && active.etas?.[p.stop_id] != null
                              ? `Estimasi ${eta(active.etas[p.stop_id])}`
                              : 'Dalam rute'}
                      </small>
                    </span>
                    <ChevronRight size={14} />
                  </button>
                ))}
              </div>
            </div>
          ) : stop ? (
            <div className="stop-detail">
              <div className="detail-hero">
                <span className="stop-icon"><MapPin size={24} /></span>
                <div>
                  <Badge tone="blue">Halte {stop.stop_code}</Badge>
                  <h2>{shortStop(stop.stop_name)}</h2>
                  <p>{stopSub(stop.stop_name)}</p>
                </div>
              </div>

              <h3 className="section-label">ARMADA MENUJU HALTE INI</h3>
              <div className="stop-arrivals-list">
                {vehicles
                  .filter(v => v.visits.some(p => p.stop_id === stop.stop_id))
                  .sort((a, b) => (a.etas?.[stop.stop_id] ?? Infinity) - (b.etas?.[stop.stop_id] ?? Infinity))
                  .map(v => (
                    <button className="stop-arrival" key={v.vehicle_id} onClick={() => selectV(v.vehicle_id)}>
                      <span className={'vehicle-icon ' + (v.is_full ? 'coral' : !v.connection ? 'gray' : '')}>
                        <BusFront size={19} />
                      </span>
                      <span>
                        <b>{v.vehicle_name}</b>
                        <small>
                          {v.occupancy.count == null
                            ? 'Sensor kabin belum aktif'
                            : v.is_full
                              ? `Penuh (${v.capacity}/${v.capacity})`
                              : `${v.free_seats} kursi kosong (${v.occupancy.count}/${v.capacity})`}
                        </small>
                      </span>
                      <strong className="arrival-eta-badge">{v.connection ? eta(v.etas?.[stop.stop_id]) : '—'}</strong>
                    </button>
                  ))}
                {!vehicles.some(v => v.visits.some(p => p.stop_id === stop.stop_id)) && (
                  <Empty title="Belum ada i-Car menuju halte ini" description="Halte ini tidak termasuk dalam perjalanan aktif saat ini." icon={MapPin} />
                )}
              </div>

              <div className="its-schedule-card">
                <CalendarClock size={16} />
                <div>
                  <b>Jam Operasional Resmi i-Car ITS</b>
                  <small>Hari kerja (Senin–Jumat): Shift 1 pukul 10.00–11.00 WIB & Shift 2 pukul 14.00–15.00 WIB. Gratis untuk sivitas ITS.</small>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Info singkat layanan i-Car ITS */}
              <div className="drawer-its-banner">
                <div>
                  <span className="eyebrow"><span className="tiny-dot" />KAMPUS ITS SUKOLILO</span>
                  <p>Klik ikon mobil di peta untuk zoom & melihat ketersediaan kursi secara langsung.</p>
                </div>
              </div>

              {/* Kotak pencarian */}
              <div className="panel-search">
                <Search size={16} />
                <input
                  aria-label={view === 'halte' ? 'Cari halte ITS' : 'Cari armada atau rute'}
                  placeholder={view === 'halte' ? 'Cari halte resmi ITS…' : view === 'rute' ? 'Cari rute kampus…' : 'Cari unit i-Car atau halte…'}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                {search && <button type="button" className="search-clear-btn" aria-label="Hapus pencarian" onClick={() => setSearch('')}>×</button>}
              </div>

              {(view === 'peta' || view === 'armada') && (
                <>
                  <div className="filter-chips">
                    {[
                      ['semua', 'Semua'],
                      ['tersedia', 'Ada Kursi'],
                      ['penuh', 'Penuh'],
                      ['terputus', 'Terputus']
                    ].map(([k, label]) => (
                      <button type="button" key={k} className={filter === k ? 'active' : ''} onClick={() => setFilter(k)}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="vehicle-list">
                    {shown.map(vehicleRow)}
                    {shown.length === 0 && (
                      <Empty
                        title={vehicles.length ? 'Tidak ada armada yang cocok' : 'Belum ada i-Car beroperasi'}
                        description={vehicles.length ? 'Coba ubah filter atau kata kunci pencarian.' : 'Armada akan tampil segera setelah perjalanan dimulai.'}
                      />
                    )}
                  </div>
                </>
              )}

              {view === 'halte' && (
                <div className="stops-list">
                  {data.stops.filter(s => matches(s.stop_name + ' ' + s.stop_code)).map(s => (
                    <button key={s.stop_id} className={stopId === s.stop_id ? 'selected' : ''} onClick={() => selectS(s.stop_id)}>
                      <span className="stop-letter">{s.stop_code}</span>
                      <span>
                        <b>{shortStop(s.stop_name)}</b>
                        <small>{stopSub(s.stop_name)}</small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                  {!data.stops.some(s => matches(s.stop_name + ' ' + s.stop_code)) && (
                    <Empty title="Halte tidak ditemukan" description="Coba kata kunci lain." icon={MapPin} />
                  )}
                </div>
              )}

              {view === 'rute' && (
                <div className="route-list">
                  {data.routes.filter(r => matches(r.route_name + ' ' + r.route_code)).map(r => (
                    <article className={'route-card ' + (route?.route_id === r.route_id ? 'selected' : '')} key={r.route_id}>
                      <button className="route-select" onClick={() => setRouteId(r.route_id)}>
                        <span className="route-symbol"><Route size={20} /></span>
                        <span>
                          <b>{r.route_name}</b>
                          <small>{distance(r)} km · Putaran resmi 6 halte · ±18 mnt/putaran</small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                      <div className="route-stops-inline">
                        {r.version.stops.map((p, i) => (
                          <button key={p.route_stop_id} onClick={() => selectS(p.stop_id)}>
                            <i className={i === 0 ? 'origin' : ''} />
                            <span>{shortStop(p.stop_name_snapshot)}</span>
                            {i === 0 && <small>Start</small>}
                            {i === r.version.stops.length - 1 && <small>Loop</small>}
                          </button>
                        ))}
                      </div>
                      <button className="btn secondary full-width" onClick={() => { setRouteId(r.route_id); go('/mahasiswa/peta'); }}>
                        Pantau armada di peta
                        <ArrowRight size={15} />
                      </button>
                    </article>
                  ))}
                  <div className="its-schedule-card" style={{ margin: '14px 16px' }}>
                    <Info size={16} />
                    <div>
                      <b>Sumber Rute Resmi ITS</b>
                      <small>6 halte utama mengacu pada jalur operasional i-Car Kampus ITS Sukolilo (Asrama → Masjid Manarul Ilmi → Gerbang ITS → Teknik Lingkungan → Rektorat → Kantin Pusat).</small>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="panel-foot">
          <span className="live-dot small" />
          <span>Pembaruan otomatis · ITS Sukolilo</span>
          <span className="foot-tz">WIB</span>
        </div>
      </aside>

      {/* Area Peta Penuh ala Google Maps */}
      <main className="map-stage">
        {!drawerOpen && (
          <button
            type="button"
            className="floating-open-drawer"
            onClick={() => setDrawerOpen(true)}
            aria-label="Buka panel armada"
          >
            <PanelLeftOpen size={17} />
            <span>Daftar Armada ({vehicles.length})</span>
          </button>
        )}

        {/* Toolbar melayang di atas peta */}
        <div className="map-floating-bar">
          <div className="floating-route-chip">
            <span className="route-accent-bar" />
            <div>
              <b>{active?.route_name || route?.route_name || 'Rute Utama i-Car ITS'}</b>
              <small>
                {route ? `${new Set(route.version.stops.map(s => s.stop_id)).size} halte resmi · ${distance(route)} km` : 'Kampus ITS Sukolilo'}
                {' · Shift 10.00–11.00 & 14.00–15.00 WIB'}
              </small>
            </div>
          </div>

          {data.routes.length > 1 && (
            <select
              aria-label="Pilih rute pada peta"
              value={routeId}
              onChange={e => { setRouteId(e.target.value); back(); }}
              className="floating-route-select"
            >
              <option value="">Semua rute aktif</option>
              {data.routes.map(r => <option key={r.route_id} value={r.route_id}>{r.route_name}</option>)}
            </select>
          )}
        </div>

        <CampusMap
          data={data}
          selectedId={selected}
          selectedStop={stopId}
          onVehicle={selectV}
          onStop={selectS}
          routeId={routeId}
          theme={theme}
          onClearSelection={back}
          onOpenFullDetail={() => { setDetailMode(true); setDrawerOpen(true); }}
        />

        {/* Legenda ringkas di bawah peta */}
        <div className="map-bottom-legend">
          <span><i className="dot-active" />Beroperasi</span>
          <span><i className="dot-full" />Penuh</span>
          <span><i className="dot-offline" />Terputus</span>
          <span className="legend-hint">Klik ikon mobil untuk zoom & lihat kursi</span>
        </div>
      </main>

      {/* Navigasi Bawah khusus Mobile */}
      <nav className="mobile-nav" aria-label="Navigasi mahasiswa">
        {tabs.map(([k, Icon, label]) => (
          <button
            key={k}
            className={view === k ? 'active' : ''}
            onClick={() => { go('/mahasiswa/' + k); setDrawerOpen(true); }}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
