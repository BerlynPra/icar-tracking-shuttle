import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Compass, BusFront, Route, MapPin, ShieldCheck, ArrowRight, ArrowDown,
  Cpu, Radio, Users, BatteryCharging, Clock3, BarChart3, CheckCircle2,
  Leaf, Sparkles, Eye, ScanLine, Layers, Satellite
} from 'lucide-react';
import { go, eta, shortStop } from './ui.jsx';

const OFFICIAL_STOPS = [
  { code: 'H1', name: 'Asrama Mahasiswa ITS', area: 'Titik awal · Jl. Teknik Kimia', x: 50, y: 14 },
  { code: 'H2', name: 'Masjid Manarul Ilmi ITS', area: 'Pusat ibadah · Jl. Raya ITS', x: 80, y: 30 },
  { code: 'H3', name: 'Pintu Keluar Gerbang ITS', area: 'Bundaran & Gerbang Utama', x: 80, y: 71 },
  { code: 'H4', name: 'Departemen Teknik Lingkungan', area: 'Kawasan FTSPK · Main Spine', x: 50, y: 85 },
  { code: 'H5', name: 'Gedung Rektorat ITS', area: 'Plaza Dr. Angka & Perpustakaan', x: 20, y: 71 },
  { code: 'H6', name: 'Kantin Pusat ITS', area: 'Zona KHAS · Jl. Teknik Mesin', x: 20, y: 30 }
];

const CHAPTERS = [
  { id: 'hero', num: '01', label: 'i-Car ITS', scrollAt: 0.0 },
  { id: 'rektorat', num: '02', label: 'Kampus ITS', scrollAt: 0.34 },
  { id: 'lidar', num: '03', label: 'Scan LiDAR', scrollAt: 0.68 },
  { id: 'story', num: '04', label: 'Teknologi Nyata', sectionId: 'home-split-story' },
  { id: 'impact', num: '05', label: 'Bisnis & Riset', sectionId: 'home-impact' },
  { id: 'launch', num: '06', label: 'Mulai', sectionId: 'home-ecosystem' }
];

const TEAM_MEMBERS = [
  { name: 'Mohammad Rafly', nrp: '5010231144' },
  { name: 'Berlyn Pranata', nrp: '5010231156' },
  { name: 'Devina Aliefia', nrp: '5009231130' },
  { name: 'Benedicta Brenda', nrp: '5045231029' },
  { name: 'Aqilah Mayra', nrp: '5045231032' }
];

// Titik deteksi AI Computer Vision yang tepat di atas kursi & penumpang nyata di cabin-ai-vision.jpg
const CABIN_AI_BOXES = [
  { id: 's1', label: 'KURSI 1A · KOSONG', type: 'free', left: 9, top: 62, width: 22, height: 34 },
  { id: 's2', label: 'KURSI 1B · KOSONG', type: 'free', left: 30, top: 61, width: 21, height: 35 },
  { id: 's3', label: 'KURSI 1C · KOSONG', type: 'free', left: 60, top: 56, width: 18, height: 34 },
  { id: 'p1', label: 'TERISI · 98%', type: 'occ', left: 26, top: 38, width: 17, height: 29 },
  { id: 'p2', label: 'TERISI · 99%', type: 'occ', left: 50, top: 33, width: 17, height: 33 },
  { id: 'p3', label: 'TERISI · 99%', type: 'occ', left: 74, top: 38, width: 24, height: 48 },
  { id: 'p4', label: 'TERISI · 96%', type: 'occ', left: 11, top: 32, width: 16, height: 24 }
];

// Hotspot presisi pada foto LiDAR X-Ray i-Car
const LIDAR_HOTSPOTS = [
  {
    id: 'lidar-dome',
    num: '01',
    title: 'LiDAR 360° & Antena GPS RTK',
    desc: 'Mengirim koordinat presisi tiap 3 detik untuk menghitung posisi jalan & ETA halte (galat rata-rata < 1,5 mnt).',
    x: 42,
    y: 20,
    revealAt: 0.22
  },
  {
    id: 'ai-cam',
    num: '02',
    title: 'Kamera AI Okupansi (On-Device)',
    desc: 'Terpasang di plafon kabin untuk menghitung jumlah kursi terisi secara otomatis tanpa menyimpan wajah.',
    x: 56,
    y: 35,
    revealAt: 0.42
  },
  {
    id: 'cabin-seats',
    num: '03',
    title: 'Matriks 15 Kursi Penumpang Live',
    desc: 'Mahasiswa melihat langsung kursi yang masih kosong sebelum berjalan ke halte resmi ITS.',
    x: 36,
    y: 53,
    revealAt: 0.56
  },
  {
    id: 'ev-battery',
    num: '04',
    title: 'Baterai Lithium Nol Emisi',
    desc: 'Penggerak 100% elektrik yang senyap, ramah lingkungan, dan hemat energi di seluruh koridor Sukolilo.',
    x: 57,
    y: 69,
    revealAt: 0.72
  }
];

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function smoothWindow(p, inStart, inEnd, outStart, outEnd) {
  if (p <= inStart || p >= outEnd) return 0;
  if (p < inEnd) return (p - inStart) / Math.max(0.0001, inEnd - inStart);
  if (p > outStart) return (outEnd - p) / Math.max(0.0001, outEnd - outStart);
  return 1;
}

export default function Home({ data }) {
  const heroTrackRef = useRef(null);
  const splitSectionRef = useRef(null);
  const [heroP, setHeroP] = useState(0);
  const [splitP, setSplitP] = useState(0);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });
  const [activeChapter, setActiveChapter] = useState('hero');
  const [activeHotspot, setActiveHotspot] = useState('lidar-dome');

  const vehicles = data?.vehicles?.filter(v => v.trip) || [];
  const totalFreeSeats = vehicles.reduce((acc, v) => acc + (v.free_seats ?? 0), 0);
  const leadCar = vehicles.find(v => v.connection) || vehicles[0] || null;

  // Scroll listener halus (60fps RAF) untuk Zona Hero Sinematik & Zona Split-Screen
  useEffect(() => {
    let ticking = false;
    const update = () => {
      ticking = false;
      const headerH = window.innerWidth <= 760 ? 58 : 64;
      const viewH = Math.max(1, window.innerHeight - headerH);

      const heroEl = heroTrackRef.current;
      let hP = 0;
      if (heroEl) {
        const rect = heroEl.getBoundingClientRect();
        const scrollable = Math.max(1, heroEl.offsetHeight - viewH);
        hP = clamp((headerH - rect.top) / scrollable);
        setHeroP(hP);
      }

      const splitEl = splitSectionRef.current;
      let sP = 0;
      if (splitEl) {
        const rect = splitEl.getBoundingClientRect();
        const scrollable = Math.max(1, splitEl.offsetHeight - viewH);
        sP = clamp((headerH - rect.top) / scrollable);
        setSplitP(sP);
      }

      // Tentukan chapter rail yang aktif
      const impactEl = document.getElementById('home-impact');
      const ecoEl = document.getElementById('home-ecosystem');
      if (ecoEl && ecoEl.getBoundingClientRect().top < window.innerHeight * 0.55) {
        setActiveChapter('launch');
      } else if (impactEl && impactEl.getBoundingClientRect().top < window.innerHeight * 0.55) {
        setActiveChapter('impact');
      } else if (splitEl && splitEl.getBoundingClientRect().top < window.innerHeight * 0.5) {
        setActiveChapter('story');
      } else if (hP >= 0.52) {
        setActiveChapter('lidar');
      } else if (hP >= 0.24) {
        setActiveChapter('rektorat');
      } else {
        setActiveChapter('hero');
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Mouse parallax sangat halus untuk kedalaman foto
  useEffect(() => {
    const onMove = e => {
      setMouse({
        x: (e.clientX / window.innerWidth - 0.5) * 2,
        y: (e.clientY / window.innerHeight - 0.5) * 2
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  const jumpToChapter = useCallback(ch => {
    if (ch.sectionId) {
      document.getElementById(ch.sectionId)?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const el = heroTrackRef.current;
    if (!el) return;
    const headerH = window.innerWidth <= 760 ? 58 : 64;
    const scrollable = Math.max(1, el.offsetHeight - (window.innerHeight - headerH));
    const targetY = Math.max(0, el.offsetTop - headerH + scrollable * ch.scrollAt);
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  }, []);

  const jumpToSplitStep = useCallback(stepIdx => {
    const el = splitSectionRef.current;
    if (!el) return;
    const headerH = window.innerWidth <= 760 ? 58 : 64;
    const scrollable = Math.max(1, el.offsetHeight - (window.innerHeight - headerH));
    const targets = [0.04, 0.34, 0.64, 0.90];
    window.scrollTo({ top: Math.max(0, el.offsetTop - headerH + scrollable * targets[stepIdx]), behavior: 'smooth' });
  }, []);

  // =========================================================================
  // KALKULASI FASE CINEMATIC HERO (0.00 → 1.00)
  // =========================================================================
  // 0.00–0.28: Hero Golden-Hour i-Car ITS
  const heroOverlayOp = smoothWindow(heroP, -0.1, 0.0, 0.16, 0.25);
  // 0.24–0.54: Aerial Gedung Rektorat ITS & i-Car melaju di boulevard
  const rektoratLayerOp = smoothWindow(heroP, 0.22, 0.31, 0.49, 0.56);
  const rektoratTextOp = smoothWindow(heroP, 0.26, 0.34, 0.47, 0.54);
  // 0.52–0.88: Sapuan Laser LiDAR X-Ray (clip-path 0% → 100% mengikuti scroll!)
  const lidarPhase = clamp((heroP - 0.52) / 0.30);
  const lidarLayerOp = smoothWindow(heroP, 0.50, 0.56, 0.86, 0.94);
  const lidarTextOp = smoothWindow(heroP, 0.54, 0.61, 0.83, 0.90);
  // 0.86–1.00: Transisi Dark AI-Native Grid ke Editorial Terang (ala video Terminal!)
  const bridgeOp = smoothWindow(heroP, 0.84, 0.92, 1.05, 1.2);

  // Skala & gerak halus (Ken Burns scrubbed by scroll + mouse parallax)
  const carScale = 1.04 + clamp(heroP / 0.28) * 0.08;
  const rektoratScale = 1.15 - clamp((heroP - 0.22) / 0.34) * 0.12;
  const px = mouse.x * -10;
  const py = mouse.y * -6;

  // =========================================================================
  // KALKULASI FASE SPLIT-SCREEN STICKY (0.00 → 1.00) — ALA TERMINAL VIDEO!
  // =========================================================================
  // 4 babak cerita:
  // 0: 0.00–0.27 -> Hardware GPS RTK & ESP32 Nyata
  // 1: 0.27–0.54 -> AI Computer Vision Kabin Penumpang Nyata
  // 2: 0.54–0.78 -> Foto Udara Kampus ITS + Awal Sapuan LiDAR Twin
  // 3: 0.78–1.00 -> Digital Twin LiDAR 6 Halte Resmi ITS Aktif
  const activeSplitStep = splitP < 0.27 ? 0 : splitP < 0.54 ? 1 : splitP < 0.78 ? 2 : 3;

  const hwOpacity = smoothWindow(splitP, -0.1, 0.0, 0.23, 0.30);
  const cabinOpacity = smoothWindow(splitP, 0.23, 0.30, 0.50, 0.57);
  const aerialOpacity = smoothWindow(splitP, 0.50, 0.57, 1.1, 1.2);
  // Tirai sapuan vertikal LiDAR di atas foto udara Kampus ITS (0% → 100% dari splitP 0.64 → 0.86!)
  const twinCurtainPct = clamp((splitP - 0.63) / 0.24) * 100;
  // Halte aktif yang menyala di Digital Twin sesuai scroll akhir
  const activeTwinStop = Math.min(5, Math.floor(clamp((splitP - 0.76) / 0.22) * 6));

  return (
    <div className="home-root real-home">
      {/* Rail Indikator Babak di Kanan Layar */}
      <aside className="home-chapter-rail" aria-label="Navigasi babak beranda">
        {CHAPTERS.map(ch => (
          <button
            type="button"
            key={ch.id}
            className={'rail-dot ' + (activeChapter === ch.id ? 'active' : '')}
            onClick={() => jumpToChapter(ch)}
            title={`${ch.num} · ${ch.label}`}
          >
            <span className="rail-label">{ch.num} {ch.label}</span>
            <i />
          </button>
        ))}
      </aside>

      {/* =================================================================
          BAGIAN 1: PANGGUNG FOTOREALISTIS FULL-BLEED (460vh STICKY)
          Hero Golden-Hour → Drone Gedung Rektorat ITS → Sapuan Laser LiDAR X-Ray
          ================================================================= */}
      <section ref={heroTrackRef} className="real-scroll-track" aria-label="Presentasi visual fotorealistis iCar Tracking Shuttle">
        <div className="real-sticky-stage">
          {/* Progress Bar Atas */}
          <div className="home-scroll-bar" aria-hidden="true">
            <span style={{ width: `${Math.round(heroP * 100)}%` }} />
          </div>

          {/* LAPISAN VISUAL 1: FOTO REALISTIS GOLDEN-HOUR i-CAR ITS */}
          <div className="cinema-layer base-car-layer">
            <img
              src="/home/hero-icar-sunset.jpg"
              alt="Mobil listrik otonom i-Car ITS di jalan kampus saat senja"
              className="cinema-photo"
              style={{
                transform: `translate3d(${px}px, ${py}px, 0) scale(${heroP < 0.50 ? carScale : 1.06})`
              }}
            />
            <div className="cinema-vignette" />
          </div>

          {/* LAPISAN VISUAL 2: FOTO DRONE UDARA GEDUNG REKTORAT ITS SUKOLILO */}
          <div
            className="cinema-layer rektorat-layer"
            style={{ opacity: rektoratLayerOp }}
          >
            <img
              src="/home/its-rektorat-aerial.jpg"
              alt="Foto udara Gedung Rektorat ITS Sukolilo dengan i-Car melaju di boulevard kampus"
              className="cinema-photo"
              style={{
                transform: `translate3d(${px * 0.8}px, ${py * 0.8}px, 0) scale(${rektoratScale})`
              }}
            />
            <div className="cinema-vignette warm" />

            {/* Pin Telemetri Live yang menempel di posisi i-Car pada boulevard Gedung Rektorat! */}
            <div
              className="aerial-live-pin"
              style={{ opacity: rektoratTextOp }}
            >
              <span className="pin-pulse" />
              <div className="pin-card">
                <div className="pin-head">
                  <span className="live-dot" />
                  <b>{leadCar?.vehicle_name || 'i-Car 01 · Sukolilo'}</b>
                </div>
                <small>
                  {leadCar?.next_stop
                    ? `Menuju ${shortStop(leadCar.next_stop.stop_name_snapshot)} · ETA ${eta(leadCar.etas?.[leadCar.next_stop.stop_id])}`
                    : 'Koridor Gedung Rektorat ITS · 18 km/j'}
                </small>
              </div>
            </div>
          </div>

          {/* LAPISAN VISUAL 3: SAPUAN LASER LIDAR X-RAY (SCRUBBED BY SCROLL!) */}
          <div
            className="cinema-layer lidar-reveal-layer"
            style={{ opacity: lidarLayerOp }}
          >
            {/* Latar mobil gelap di bawah lapisan X-Ray */}
            <img
              src="/home/hero-icar-sunset.jpg"
              alt=""
              aria-hidden="true"
              className="cinema-photo dimmed"
              style={{ transform: `translate3d(${px * 0.5}px, ${py * 0.5}px, 0) scale(1.04)` }}
            />

            {/* Foto LiDAR X-Ray Point-Cloud yang tersapu bersih dari kiri ke kanan mengikuti scroll */}
            <div
              className="lidar-clip-wrap"
              style={{ clipPath: `inset(0 ${Math.max(0, 100 - lidarPhase * 108)}% 0 0)` }}
            >
              <img
                src="/home/hero-icar-lidar-scan.jpg"
                alt="Pemindaian X-Ray LiDAR 360 derajat dan arsitektur sensor internal i-Car ITS"
                className="cinema-photo"
                style={{ transform: `translate3d(${px * 0.5}px, ${py * 0.5}px, 0) scale(1.04)` }}
              />
            </div>

            {/* Garis Laser Pemindai Cyan yang bergerak mulus mengikuti batas clip-path */}
            {lidarPhase > 0.01 && lidarPhase < 0.96 && (
              <div
                className="lidar-laser-beam"
                style={{ left: `${Math.min(100, lidarPhase * 108)}%` }}
              >
                <span className="laser-tag">SCANNING LIDAR · {Math.round(lidarPhase * 100)}%</span>
              </div>
            )}

            {/* Hotspot Interaktif di atas komponen nyata (LiDAR, Kamera AI, Kursi, Baterai) */}
            <div className="lidar-hotspots-layer" style={{ pointerEvents: lidarTextOp > 0.35 ? 'auto' : 'none' }}>
              {LIDAR_HOTSPOTS.map(spot => {
                const visible = lidarPhase >= spot.revealAt;
                const isSelected = activeHotspot === spot.id;
                return (
                  <button
                    type="button"
                    key={spot.id}
                    className={'lidar-hotspot ' + (visible ? 'visible ' : '') + (isSelected ? 'selected' : '')}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    onMouseEnter={() => setActiveHotspot(spot.id)}
                    onClick={() => setActiveHotspot(spot.id)}
                  >
                    <span className="hs-ring" />
                    <span className="hs-num">{spot.num}</span>
                    <span className="hs-label">{spot.title}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* LAPISAN VISUAL 4: TRANSISI DARK MATRIX GRID (ALA VIDEO TERMINAL 00:06) */}
          <div
            className="cinema-layer bridge-matrix-layer"
            style={{ opacity: bridgeOp, pointerEvents: 'none' }}
          >
            <div className="matrix-grid-bg" />
            <div className="bridge-copy">
              <span className="stage-kicker">AI-NATIVE CAMPUS MOBILITY</span>
              <h2>
                Teknologi <span>AI & IoT</span> yang mengubah<br />
                shuttle kampus menjadi sistem terukur.
              </h2>
            </div>
          </div>

          {/* ==============================================================
              TEXT OVERLAYS (TERKENDALI OPACITY HALUS SESUAI POSISI SCROLL)
              ============================================================== */}

          {/* OVERLAY BABAK 1: HERO GOLDEN HOUR */}
          <div
            className="stage-overlay real-hero-overlay"
            style={{
              opacity: heroOverlayOp,
              transform: `translate3d(0, ${(1 - heroOverlayOp) * -26}px, 0)`,
              pointerEvents: heroOverlayOp > 0.3 ? 'auto' : 'none'
            }}
          >
            <div className="real-hero-top">
              <span className="hero-eyebrow">
                <Sparkles size={13} /> SMART CAMPUS MOBILITY · KAMPUS ITS SUKOLILO
              </span>
              <h1>
                Masa depan mobilitas<br />
                <span>Kampus ITS, real-time.</span>
              </h1>
              <p className="real-hero-sub">
                <strong>iCar Tracking Shuttle</strong> memadukan kendaraan listrik otonom ITS dengan perangkat GPS RTK dan kamera AI okupansi—agar mahasiswa tahu posisi, estimasi tiba (ETA), dan kursi kosong sebelum melangkah ke halte.
              </p>
              <div className="hero-live-stats">
                <span className="hero-stat-pill">
                  <i className="live-dot" />
                  <b>{data?.stats?.running ?? 3}</b> Armada Aktif
                </span>
                <span className="hero-stat-pill">
                  <Users size={13} />
                  <b>{totalFreeSeats}</b> Kursi Kosong Live
                </span>
                <span className="hero-stat-pill">
                  <MapPin size={13} />
                  <b>6</b> Halte Resmi ITS
                </span>
              </div>
              <div className="hero-cta-row">
                <button type="button" className="btn primary home-cta-btn" onClick={() => go('/mahasiswa/peta')}>
                  <Compass size={16} /> Buka Peta Live 3D
                  <ArrowRight size={16} />
                </button>
                <button type="button" className="btn home-ghost-btn" onClick={() => jumpToChapter(CHAPTERS[2])}>
                  <ScanLine size={15} /> Lihat Scan LiDAR & Sensor
                </button>
              </div>
            </div>

            <div className="hero-scroll-cue">
              <span>Gulir ke bawah untuk menjelajahi Kampus ITS & anatomi sensor</span>
              <ArrowDown size={15} className="bounce-down" />
            </div>
          </div>

          {/* OVERLAY BABAK 2: AERIAL GEDUNG REKTORAT ITS */}
          <div
            className="stage-overlay rektorat-overlay"
            style={{
              opacity: rektoratTextOp,
              transform: `translate3d(0, ${(1 - rektoratTextOp) * 24}px, 0)`,
              pointerEvents: 'none'
            }}
          >
            <div className="rektorat-copy">
              <span className="stage-kicker warm">GEDUNG REKTORAT · KORIDOR UTAMA ITS SUKOLILO</span>
              <h2>
                Dari Asrama hingga Rektorat,<br />
                <span>setiap menit kini terprediksi.</span>
              </h2>
              <p>
                Melintasi 3,2 km lintasan resmi kampus dan 6 halte utama—membantu ribuan sivitas ITS berpindah antar fakultas tanpa menebak-nebak kapan shuttle tiba.
              </p>
            </div>
          </div>

          {/* OVERLAY BABAK 3: HEADER + KARTU DETAIL LIDAR X-RAY */}
          <div
            className="stage-overlay lidar-overlay"
            style={{
              opacity: lidarTextOp,
              pointerEvents: lidarTextOp > 0.3 ? 'auto' : 'none'
            }}
          >
            <div className="lidar-head">
              <span className="stage-kicker"><ScanLine size={13} /> LIDAR POINT-CLOUD & SENSOR X-RAY</span>
              <h2>Di balik bodi <span>i-Car ITS</span></h2>
              <p>Gulir untuk menyapu pemindaian X-Ray atau klik nomor komponen pada kendaraan.</p>
            </div>

            <div className="lidar-mobile-tabs" aria-label="Pilih komponen LiDAR">
              {LIDAR_HOTSPOTS.map(spot => (
                <button
                  type="button"
                  key={spot.id}
                  className={activeHotspot === spot.id ? 'active' : ''}
                  onClick={() => setActiveHotspot(spot.id)}
                >
                  <span>{spot.num}</span>
                </button>
              ))}
            </div>

            <div className="lidar-detail-dock">
              {LIDAR_HOTSPOTS.map(spot => (
                <button
                  type="button"
                  key={spot.id}
                  className={'lidar-dock-card ' + (activeHotspot === spot.id ? 'active' : '') + (lidarPhase >= spot.revealAt ? ' unlocked' : '')}
                  onClick={() => setActiveHotspot(spot.id)}
                >
                  <span className="dock-num">{spot.num}</span>
                  <div>
                    <b>{spot.title}</b>
                    <small>{spot.desc}</small>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          BAGIAN 2: TRANSISI EDITORIAL TERANG (ALA VIDEO TERMINAL 00:07–00:08)
          ================================================================= */}
      <section className="editorial-bridge-section">
        <div className="home-container">
          <div className="bridge-statement">
            <span className="editorial-tag">
              <Leaf size={14} /> EKOSISTEM PERANGKAT NYATA · KAMPUS ITS SUKOLILO
            </span>
            <h2>
              Bayangkan i-Car ITS sebagai{' '}
              <mark className="highlight-phrase">jembatan cerdas</mark>{' '}
              yang menghubungkan halte, armada, dan data kampus secara langsung.
            </h2>
          </div>
        </div>
      </section>

      {/* =================================================================
          BAGIAN 3: SPLIT-SCREEN STICKY STORYTELLING (ALA VIDEO TERMINAL 00:09–00:15!)
          Kiri: Narasi terstruktur | Kanan: Visual Fotorealistis + AI Vision + LiDAR Wipe
          ================================================================= */}
      <section id="home-split-story" ref={splitSectionRef} className="split-story-section">
        <div className="split-story-grid">
          {/* KOLOM KIRI: 4 LANGKAH NARASI YANG MENYALA SAAT DI-SCROLL */}
          <div className="split-left-col">
            <article
              className={'split-step ' + (activeSplitStep === 0 ? 'active' : '')}
              onClick={() => jumpToSplitStep(0)}
            >
              <span className="step-index">01 · PERANGKAT KERAS NYATA</span>
              <h3>Modul GPS RTK & ESP32 terpasang langsung di setiap unit i-Car.</h3>
              <p>
                Bukan sekadar simulasi—arsitektur iCar Track dirancang untuk perangkat keras asli: mikrokontroler ESP32 dengan antena GNSS/GPS RTK konektor SMA berpresisi tinggi yang mengirim koordinat dan kecepatan ke server setiap 3 detik.
              </p>
              <div className="step-chips">
                <span><Satellite size={13} /> Update GPS 3 detik</span>
                <span><Radio size={13} /> Validasi anomali otomatis</span>
              </div>
            </article>

            <article
              className={'split-step ' + (activeSplitStep === 1 ? 'active' : '')}
              onClick={() => jumpToSplitStep(1)}
            >
              <span className="step-index">02 · EDGE AI COMPUTER VISION</span>
              <h3>Kamera AI plafon membedakan kursi terisi & kosong secara real-time.</h3>
              <p>
                Diproses langsung di perangkat (<em>on-device</em>) menggunakan Raspberry Pi AI Camera. Sistem hanya mengirim angka jumlah penumpang—sehingga privasi mahasiswa tetap terjaga 100% tanpa penyimpanan video wajah.
              </p>
              <div className="step-chips">
                <span><Eye size={13} /> Tanpa perekaman wajah</span>
                <span><Users size={13} /> Status kursi langsung ke peta</span>
              </div>
            </article>

            <article
              className={'split-step ' + (activeSplitStep === 2 ? 'active' : '')}
              onClick={() => jumpToSplitStep(2)}
            >
              <span className="step-index">03 · PETA UDARA KAMPUS ITS</span>
              <h3>Terpetakan akurat di atas jalan riil Kampus ITS Sukolilo.</h3>
              <p>
                Setiap lintasan diselaraskan dengan jaringan jalan asli Sukolilo dari Asrama Mahasiswa ITS, Masjid Manarul Ilmi, Gerbang Utama, Teknik Lingkungan, Gedung Rektorat, hingga Kantin Pusat.
              </p>
              <div className="step-chips">
                <span><Route size={13} /> Lintasan riil 3,2 km</span>
                <span><MapPin size={13} /> 6 halte resmi ITS</span>
              </div>
            </article>

            <article
              className={'split-step ' + (activeSplitStep === 3 ? 'active' : '')}
              onClick={() => jumpToSplitStep(3)}
            >
              <span className="step-index">04 · DIGITAL TWIN & OPERASIONAL</span>
              <h3>Satu layar kendali untuk pengelola armada & evaluasi kampus.</h3>
              <p>
                Seluruh log perjalanan, tingkat keterisian per jam sibuk, hingga galat prediksi ETA diolah otomatis menjadi analitik Teknik Industri untuk penjadwalan headway dan penambahan rute baru.
              </p>
              <div className="step-cta-inline">
                <button type="button" className="btn primary" onClick={e => { e.stopPropagation(); go('/mahasiswa/peta'); }}>
                  <Compass size={15} /> Coba Peta Live 3D
                  <ArrowRight size={15} />
                </button>
                <button type="button" className="btn secondary" onClick={e => { e.stopPropagation(); go('/pengelola/ringkasan'); }}>
                  <BarChart3 size={15} /> Portal Pengelola
                </button>
              </div>
            </article>
          </div>

          {/* KOLOM KANAN: FRAME VISUAL FOTOREALISTIS STICKY */}
          <div className="split-right-col">
            <div className="split-sticky-frame">
              {/* FRAME 1: MACRO STUDIO HARDWARE GPS RTK + ESP32 + AI CAMERA */}
              <div className="frame-layer" style={{ opacity: hwOpacity }}>
                <img
                  src="/home/hardware-gps-iot.jpg"
                  alt="Modul perangkat keras GPS RTK, ESP32, dan lensa kamera AI iCar Track"
                  className="frame-photo"
                  style={{ transform: `scale(${1.02 + clamp(splitP / 0.28) * 0.06})` }}
                />
                <div className="frame-hud-overlay">
                  <div className="frame-badge top-left">
                    <span className="live-dot" /> HARDWARE TELEMETRY NODE · V2.4
                  </div>
                  <div className="frame-spec-bar">
                    <div><span>GNSS / GPS</span><b>RTK SMA 3s</b></div>
                    <div><span>EDGE COMPUTE</span><b>ESP32 + RPi AI</b></div>
                    <div><span>PRIVASI</span><b>Count-Only</b></div>
                  </div>
                </div>
              </div>

              {/* FRAME 2: FOTO KABIN PENUMPANG NYATA + BOUNDING BOX AI COMPUTER VISION */}
              <div className="frame-layer" style={{ opacity: cabinOpacity }}>
                <img
                  src="/home/cabin-ai-vision.jpg"
                  alt="Suasana kabin penumpang i-Car ITS dengan mahasiswa dan kursi kosong"
                  className="frame-photo"
                  style={{ transform: `scale(${1.01 + clamp((splitP - 0.25) / 0.3) * 0.05})` }}
                />

                {/* Overlay Bounding Box AI Computer Vision di atas kursi & penumpang nyata! */}
                <div className="ai-vision-boxes" aria-hidden="true">
                  {CABIN_AI_BOXES.map(box => (
                    <div
                      key={box.id}
                      className={'cv-box ' + box.type}
                      style={{
                        left: `${box.left}%`,
                        top: `${box.top}%`,
                        width: `${box.width}%`,
                        height: `${box.height}%`
                      }}
                    >
                      <span className="cv-tag">{box.label}</span>
                    </div>
                  ))}
                </div>

                <div className="frame-hud-overlay">
                  <div className="frame-badge top-left green">
                    <Cpu size={13} /> EDGE AI VISION · DETEKSI KURSI LIVE
                  </div>
                  <div className="frame-spec-bar">
                    <div><span>TERDETEKSI</span><b>5 Penumpang</b></div>
                    <div><span>KURSI KOSONG</span><b className="ok-val">{totalFreeSeats} Live di Peta</b></div>
                    <div><span>MODE PRIVASI</span><b>No Face Saved</b></div>
                  </div>
                </div>
              </div>

              {/* FRAME 3 & 4: FOTO UDARA TOP-DOWN ITS → SAPUAN TIRAI DIGITAL TWIN LIDAR! */}
              <div className="frame-layer" style={{ opacity: aerialOpacity }}>
                {/* Foto Udara Siang Kampus ITS */}
                <img
                  src="/home/its-topdown-campus.jpg"
                  alt="Foto udara tegak lurus kawasan Kampus ITS Sukolilo"
                  className="frame-photo"
                  style={{ transform: `scale(${1.06 - clamp((splitP - 0.54) / 0.46) * 0.06})` }}
                />

                {/* Lapisan Digital Twin LiDAR Gelap yang menyapu dari atas ke bawah mengikuti scroll! */}
                <div
                  className="twin-curtain-wrap"
                  style={{ clipPath: `inset(0 0 ${Math.max(0, 100 - twinCurtainPct)}% 0)` }}
                >
                  <img
                    src="/home/its-topdown-lidar.jpg"
                    alt="Digital Twin LiDAR 6 halte resmi Kampus ITS Sukolilo"
                    className="frame-photo"
                    style={{ transform: `scale(${1.06 - clamp((splitP - 0.54) / 0.46) * 0.06})` }}
                  />

                  {/* Node 6 Halte Resmi ITS yang menyala interaktif di atas peta LiDAR */}
                  <div className="twin-stops-overlay">
                    {OFFICIAL_STOPS.map((st, idx) => (
                      <button
                        type="button"
                        key={st.code}
                        className={'twin-stop-node ' + (activeTwinStop === idx ? 'active' : '')}
                        style={{ left: `${st.x}%`, top: `${st.y}%` }}
                        onClick={() => go('/mahasiswa/halte')}
                        title={`${st.code} · ${st.name}`}
                      >
                        <b>{st.code}</b>
                        <span>{st.name.replace(' ITS', '')}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Garis Laser Horizon Pemisah Siang vs Digital Twin LiDAR */}
                {twinCurtainPct > 1 && twinCurtainPct < 99 && (
                  <div className="twin-scan-line" style={{ top: `${twinCurtainPct}%` }}>
                    <span>DIGITAL TWIN SYNC · {Math.round(twinCurtainPct)}%</span>
                  </div>
                )}

                <div className="frame-hud-overlay">
                  <div className="frame-badge top-left">
                    <Layers size={13} />
                    {twinCurtainPct > 45 ? 'ITS LIDAR DIGITAL TWIN · 6 HALTE' : 'FOTO UDARA KAMPUS ITS SUKOLILO'}
                  </div>
                  <div className="frame-spec-bar">
                    <div><span>HALTE FOKUS</span><b>{OFFICIAL_STOPS[activeTwinStop].code} · {OFFICIAL_STOPS[activeTwinStop].name.split(' ')[0]}</b></div>
                    <div><span>PANJANG LOOP</span><b>3,2 km</b></div>
                    <div><span>SHIFT RESMI</span><b>10.00 & 14.00 WIB</b></div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          BAGIAN 4: SURVEI MAHASISWA ITS & MODEL BISNIS B2B KAMPUS
          ================================================================= */}
      <section id="home-impact" className="home-editorial-section">
        <div className="home-container">
          <div className="editorial-hero-block">
            <span className="editorial-tag">
              <Leaf size={14} /> ZERO-EMISSION CAMPUS MOBILITY · TEKNIK INDUSTRI ITS
            </span>
            <h2 className="editorial-giant-title">sustainability</h2>
            <p className="editorial-lead">
              <strong>Perjalanan terpantau. Keputusan lebih terarah.</strong> iCar Track dirancang bukan hanya sebagai website pelacak bagi mahasiswa, tetapi juga platform analisis operasional bagi pengelola transportasi kampus untuk menata jadwal, halte, dan armada secara berbasis data.
            </p>
          </div>

          <div className="impact-grid">
            <article className="impact-card survey-card">
              <div className="impact-card-head">
                <span className="impact-badge">HASIL SURVEI AWAL MAHASISWA ITS</span>
                <span className="impact-n">n = 23 responden</span>
              </div>
              <h3>Apa yang paling dibutuhkan mahasiswa saat menunggu shuttle?</h3>
              <div className="survey-bars">
                {[
                  { label: 'Posisi kendaraan real-time di peta', count: '18 / 23', pct: 78 },
                  { label: 'Estimasi waktu kedatangan (ETA)', count: '14 / 23', pct: 61 },
                  { label: 'Informasi rute & daftar halte resmi', count: '12 / 23', pct: 52 }
                ].map(item => (
                  <div className="survey-row" key={item.label}>
                    <div className="survey-row-top">
                      <span>{item.label}</span>
                      <strong className="tabular">{item.pct}% <small>({item.count})</small></strong>
                    </div>
                    <div className="survey-track">
                      <span style={{ width: `${item.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="impact-footnote">
                Temuan eksploratif ini menjadi fondasi fitur utama iCar Track sekaligus analisis lanjutan operasional kampus.
              </p>
            </article>

            <article className="impact-card model-card">
              <div className="impact-card-head">
                <span className="impact-badge blue">MODEL BISNIS B2B KAMPUS</span>
              </div>
              <h3>Gratis untuk mahasiswa, terukur untuk pengelola kampus.</h3>
              <ul className="value-list">
                <li>
                  <CheckCircle2 size={17} />
                  <span><b>Akses Publik Tanpa Login:</b> Mahasiswa cukup buka website di HP atau laptop untuk cek posisi 3D, kursi kosong, dan ETA halte.</span>
                </li>
                <li>
                  <CheckCircle2 size={17} />
                  <span><b>Langganan SaaS + Perangkat IoT:</b> Kampus berlangganan paket terpadu (perangkat GPS & AI Camera, dashboard operasional, serta pendampingan evaluasi bulanan).</span>
                </li>
                <li>
                  <CheckCircle2 size={17} />
                  <span><b>Analisis Teknik Industri:</b> Mengubah log okupansi & galat ETA menjadi rekomendasi headway, jam sibuk kuliah, dan kapasitas armada.</span>
                </li>
              </ul>
              <div className="shift-highlight-box">
                <Clock3 size={16} />
                <div>
                  <b>Jadwal Operasional Resmi i-Car ITS</b>
                  <small>Hari kerja (Senin–Jumat) · Shift 1 pukul 10.00–11.00 WIB & Shift 2 pukul 14.00–15.00 WIB · Gratis.</small>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* =================================================================
          BAGIAN 5: EKOSISTEM WEBSITE, TIM KELOMPOK 8 & CTA AKHIR
          ================================================================= */}
      <section id="home-ecosystem" className="home-ecosystem-section">
        <div className="home-container">
          <div className="eco-header">
            <span className="editorial-tag"><Sparkles size={14} /> JELAJAHI FITUR AKTIF WEBSITE INI</span>
            <h2>Satu Platform, Dua Sudut Pandang.</h2>
            <p>Coba langsung seluruh fitur interaktif iCar Tracking Shuttle—mulai dari peta 3D ITS hingga dashboard pengelola.</p>
          </div>

          <div className="eco-bento-grid">
            <button type="button" className="eco-card featured" onClick={() => go('/mahasiswa/peta')}>
              <span className="eco-icon blue"><Compass size={22} /></span>
              <h3>Peta Live 3D ITS</h3>
              <p>Peta menyeluruh 2D yang berubah menjadi 3D perspektif dengan highlight area ITS saat di-zoom, plus klik mobil untuk zoom kabin kursi.</p>
              <span className="eco-link">Buka Peta Live <ArrowRight size={15} /></span>
            </button>

            <button type="button" className="eco-card" onClick={() => go('/mahasiswa/armada')}>
              <span className="eco-icon green"><BusFront size={22} /></span>
              <h3>Direktori Armada</h3>
              <p>Bandingkan status seluruh 5 unit i-Car ITS, total kursi kosong saat ini, serta filter unit beroperasi atau siaga dalam satu grid card.</p>
              <span className="eco-link">Lihat Armada <ArrowRight size={15} /></span>
            </button>

            <button type="button" className="eco-card" onClick={() => go('/mahasiswa/rute')}>
              <span className="eco-icon amber"><Route size={22} /></span>
              <h3>Rute & 6 Halte Resmi</h3>
              <p>Telusuri jalur jalan riil 3,2 km dari Asrama Mahasiswa ITS hingga Kantin Pusat lengkap dengan estimasi kedatangan per halte.</p>
              <span className="eco-link">Jelajahi Rute <ArrowRight size={15} /></span>
            </button>

            <button type="button" className="eco-card" onClick={() => go('/pengelola/ringkasan')}>
              <span className="eco-icon navy"><BarChart3 size={22} /></span>
              <h3>Dashboard Pengelola</h3>
              <p>Pantau armada, susun versi rute baru, uji skenario okupansi, integrasi API telemetri IoT, dan unduh laporan analisis CSV.</p>
              <span className="eco-link">Masuk Portal Pengelola <ArrowRight size={15} /></span>
            </button>
          </div>

          <div className="home-final-banner">
            <div className="final-banner-left">
              <div className="final-logo-badge">
                <img src="/logo-icar.jpg" alt="iCar Tracking Shuttle" />
              </div>
              <div>
                <span className="final-kicker">KELOMPOK 8 · KEWIRAUSAHAAN BERBASIS TEKNOLOGI · TEKNIK INDUSTRI ITS</span>
                <h3>Siap merasakan perjalanan kampus yang lebih pasti?</h3>
                <div className="team-chips">
                  {TEAM_MEMBERS.map(m => (
                    <span key={m.nrp} className="team-chip">
                      <b>{m.name}</b> <small>{m.nrp}</small>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="final-banner-actions">
              <button type="button" className="btn primary home-cta-btn" onClick={() => go('/mahasiswa/peta')}>
                <Compass size={16} /> Mulai Lacak i-Car Sekarang
                <ArrowRight size={16} />
              </button>
              <button type="button" className="btn secondary" onClick={() => go('/pengelola/ringkasan')}>
                <ShieldCheck size={16} /> Portal Pengelola
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
