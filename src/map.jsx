import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import {
  Plus, Minus, Navigation, Layers, X, Clock3, Users,
  MapPin, WifiOff, Gauge, Radio, ChevronRight, ArrowUpRight, Compass, Box, RotateCcw
} from 'lucide-react';
import { ServiceBadge, eta, ago, shortStop } from './ui.jsx';

// Pusat & skala kawasan Kampus ITS Sukolilo, Surabaya
const CENTER_LON = 112.7938;
const CENTER_LAT = -7.2832;
const M_PER_DEG_LAT = 111320;
const M_PER_DEG_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);
const UNIT_METERS = 100; // 1 unit 3D = 100 meter

// Area peta menyeluruh (sekitar 3.0 km × 2.8 km meliputi ITS & kawasan Sukolilo sekitarnya)
const WORLD_BOUNDS = {
  minLon: 112.7800,
  maxLon: 112.8076,
  minLat: -7.2958,
  maxLat: -7.2706
};

// Poligon lahan Kampus ITS Sukolilo untuk efek highlight (area luar ITS menjadi blur & agak gelap saat zoom-in)
const ITS_LAND_POLY = [
  [112.7897, -7.2788], // Bundaran ITS / Gerbang Utama
  [112.7916, -7.2775], // Batas utara (selatan PPNS)
  [112.7952, -7.2772], // Utara-tengah
  [112.7988, -7.2766], // Timur-utara (Robotika & Danau 8)
  [112.7996, -7.2810], // Timur kampus
  [112.7991, -7.2862], // Timur-selatan
  [112.7966, -7.2896], // Selatan-timur (dekat Jl. Arief Rahman Hakim)
  [112.7902, -7.2898], // Selatan-barat (Asrama Mahasiswa ITS)
  [112.7894, -7.2864], // Barat-selatan
  [112.7897, -7.2816], // Barat-tengah (Jl. Raya ITS)
  [112.7897, -7.2788]
];

// Bangunan 3D ikonik Kampus ITS Sukolilo (seperti siluet bangunan biru-putih 3D pada peta kampus)
const ITS_BUILDINGS_3D = [
  { name: 'Rektorat ITS', lon: 112.79455, lat: -7.28135, w: 0.68, d: 0.52, h: 0.46, color: 0x60a5fa, accent: 0x1d4ed8, tiers: 2 },
  { name: 'Perpustakaan ITS', lon: 112.79555, lat: -7.28165, w: 0.54, d: 0.44, h: 0.34, color: 0x93c5fd, accent: 0x2563eb },
  { name: 'Masjid Manarul Ilmi', lon: 112.79308, lat: -7.28232, w: 0.52, d: 0.52, h: 0.28, color: 0xfef3c7, accent: 0xd97706, joglo: true },
  { name: 'Teknik Lingkungan', lon: 112.79272, lat: -7.27975, w: 0.56, d: 0.36, h: 0.28, color: 0x60a5fa, accent: 0x1e40af },
  { name: 'Teknik Sipil / FTSPK', lon: 112.79365, lat: -7.28045, w: 0.54, d: 0.34, h: 0.26, color: 0x93c5fd, accent: 0x2563eb },
  { name: 'Kantin Pusat ITS', lon: 112.79410, lat: -7.28385, w: 0.48, d: 0.34, h: 0.22, color: 0xfed7aa, accent: 0xea580c },
  { name: 'Asrama Mahasiswa A-E', lon: 112.79085, lat: -7.28865, w: 0.56, d: 0.32, h: 0.34, color: 0x60a5fa, accent: 0x1d4ed8 },
  { name: 'Asrama Mahasiswa G-J', lon: 112.79165, lat: -7.28895, w: 0.52, d: 0.30, h: 0.32, color: 0x93c5fd, accent: 0x2563eb },
  { name: 'Gedung Robotika', lon: 112.79745, lat: -7.27732, w: 0.52, d: 0.38, h: 0.30, color: 0x38bdf8, accent: 0x0369a1 },
  { name: 'Pascasarjana & FKK', lon: 112.79635, lat: -7.28075, w: 0.58, d: 0.42, h: 0.38, color: 0x60a5fa, accent: 0x1e40af },
  { name: 'Tower 2 / T. Industri', lon: 112.79685, lat: -7.28285, w: 0.46, d: 0.46, h: 0.54, color: 0x3b82f6, accent: 0x1e3a8a, tiers: 2 }
];

function geoToWorld(lon, lat) {
  return [
    ((lon - CENTER_LON) * M_PER_DEG_LON) / UNIT_METERS,
    -((lat - CENTER_LAT) * M_PER_DEG_LAT) / UNIT_METERS
  ];
}
function mercX(lon) {
  return (lon + 180) / 360;
}
function mercY(lat) {
  const rad = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}
function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// Bangun tekstur peta menyeluruh (sharp + versi blur untuk area luar ITS saat zoom-in!)
function createFullMapTextures(tileStyle) {
  const W = 2048, H = 2048;
  const sharpCanvas = document.createElement('canvas');
  sharpCanvas.width = W;
  sharpCanvas.height = H;
  const sCtx = sharpCanvas.getContext('2d');

  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = 1024;
  blurCanvas.height = 1024;
  const bCtx = blurCanvas.getContext('2d');

  // Warna latar awal halus sesuai tema
  const bg = tileStyle === 'dark' ? '#0f172a' : tileStyle === 'satellite' ? '#1e293b' : '#e8edf2';
  sCtx.fillStyle = bg;
  sCtx.fillRect(0, 0, W, H);
  bCtx.fillStyle = bg;
  bCtx.fillRect(0, 0, 1024, 1024);

  const sharpTex = new THREE.CanvasTexture(sharpCanvas);
  sharpTex.colorSpace = THREE.SRGBColorSpace;
  sharpTex.anisotropy = 8;

  const blurTex = new THREE.CanvasTexture(blurCanvas);
  blurTex.colorSpace = THREE.SRGBColorSpace;

  const minMX = mercX(WORLD_BOUNDS.minLon), maxMX = mercX(WORLD_BOUNDS.maxLon);
  const minMY = mercY(WORLD_BOUNDS.maxLat), maxMY = mercY(WORLD_BOUNDS.minLat);

  let cancelled = false;
  let blurTimer = null;
  const refreshBlur = () => {
    if (cancelled) return;
    if (blurTimer) clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      if (cancelled) return;
      bCtx.save();
      bCtx.filter = 'blur(8px) brightness(0.76) saturate(0.68)';
      bCtx.drawImage(sharpCanvas, 0, 0, 1024, 1024);
      bCtx.restore();
      blurTex.needsUpdate = true;
    }, 120);
  };

  // Layer dasar z=16 untuk seluruh area Surabaya Timur / Sukolilo (tampilan menyeluruh cepat & tajam)
  const loadZoom = (z, bounds) => {
    const n = Math.pow(2, z);
    const xMin = Math.floor(mercX(bounds.minLon) * n);
    const xMax = Math.floor(mercX(bounds.maxLon) * n);
    const yMin = Math.floor(mercY(bounds.maxLat) * n);
    const yMax = Math.floor(mercY(bounds.minLat) * n);

    for (let tx = xMin; tx <= xMax; tx++) {
      for (let ty = yMin; ty <= yMax; ty++) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (cancelled) return;
          const tLeft = ((tx / n - minMX) / (maxMX - minMX)) * W;
          const tRight = (((tx + 1) / n - minMX) / (maxMX - minMX)) * W;
          const tTop = ((ty / n - minMY) / (maxMY - minMY)) * H;
          const tBottom = (((ty + 1) / n - minMY) / (maxMY - minMY)) * H;
          sCtx.drawImage(img, tLeft, tTop, tRight - tLeft + 0.8, tBottom - tTop + 0.8);
          sharpTex.needsUpdate = true;
          refreshBlur();
        };
        img.src = `/api/map-tile/${tileStyle}/${z}/${tx}/${ty}`;
      }
    }
  };

  loadZoom(16, WORLD_BOUNDS);
  // Overlay resolusi tinggi z=17 khusus inti kawasan ITS agar detail jalan ITS ekstra tajam saat zoom-in!
  loadZoom(17, { minLon: 112.7888, maxLon: 112.7995, minLat: -7.2905, maxLat: -7.2770 });

  return {
    sharpTex,
    blurTex,
    cancel: () => {
      cancelled = true;
      if (blurTimer) clearTimeout(blurTimer);
    }
  };
}

// =========================================================================
// MODEL 3D i-Car ASLI MILIK ITS (Autonomous Electric Shuttle ITS Sukolilo)
// Bodi putih mutiara, aksen biru tua & emas ITS, kabin terbuka, kursi 3D,
// sensor LiDAR 360° berputar, kamera stereo & lampu LED bar futuristik!
// =========================================================================
function createICar3DMesh(vehicle) {
  const group = new THREE.Group();
  group.userData = { vehicleId: vehicle.vehicle_id };

  // Bayangan kontak lembut
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.26, depthWrite: false })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.scale.set(0.84, 1.38, 1);
  shadowMesh.position.y = 0.015;
  group.add(shadowMesh);

  // Ring radar status di jalan
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.56, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.022;
  halo.name = 'halo';
  group.add(halo);

  // Material khas i-Car ITS (putih mutiara + biru ITS + emas ITS)
  const pearlWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.12 });
  const itsNavy = new THREE.MeshStandardMaterial({ color: 0x0f3d7a, roughness: 0.35, metalness: 0.22 });
  const itsGold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.45 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const statusMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.7 });

  // 1. Skirt bawah biru ITS + lantai kabin
  const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.94), itsNavy);
  lowerSkirt.position.y = 0.12;
  lowerSkirt.castShadow = true;
  lowerSkirt.name = 'skirt';
  group.add(lowerSkirt);

  // 2. Strip emas identitas ITS di kedua sisi bodi
  const stripeGeo = new THREE.BoxGeometry(0.495, 0.022, 0.76);
  const goldStripe = new THREE.Mesh(stripeGeo, itsGold);
  goldStripe.position.set(0, 0.165, 0);
  group.add(goldStripe);

  // 3. Moncong depan aerodinamis putih mutiara (khas i-Car ITS)
  const frontHood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.22), pearlWhite);
  frontHood.position.set(0, 0.20, 0.38);
  frontHood.castShadow = true;
  group.add(frontHood);

  // Bumper belakang putih
  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.16), pearlWhite);
  rearBody.position.set(0, 0.195, -0.40);
  rearBody.castShadow = true;
  group.add(rearBody);

  // Grille sensor ultrasonik depan
  const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.075, 0.03), darkTrim);
  frontGrille.position.set(0, 0.145, 0.492);
  group.add(frontGrille);

  // LED Lightbar futuristik depan & lampu sein
  const drlMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.1 });
  const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.026, 0.025), drlMat);
  ledBar.position.set(0, 0.225, 0.49);
  group.add(ledBar);

  const tailMat = new THREE.MeshStandardMaterial({ color: 0xfca5a5, emissive: 0xef4444, emissiveIntensity: 0.95 });
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.025), tailMat);
  tailBar.position.set(0, 0.21, -0.482);
  group.add(tailBar);

  // 4. 4 Roda dengan velg silver-biru
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.88 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.65 });
  const tireGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.065, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.07, 12);
  rimGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.245, 0.29], [0.245, 0.29], [-0.245, -0.29], [0.245, -0.29]]) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.position.set(wx, 0.09, wz);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(wx, 0.09, wz);
    group.add(tire, rim);
  }

  // 5. Kaca depan panoramik miring khas i-Car ITS
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.48,
    roughness: 0.08,
    metalness: 0.25
  });
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.25, 0.025), glassMat);
  windshield.position.set(0, 0.34, 0.36);
  windshield.rotation.x = -0.34;
  group.add(windshield);

  // 6. Pilar kanopi terbuka (3 pasang pilar khas i-Car shuttle ITS)
  const pillarGeo = new THREE.BoxGeometry(0.026, 0.26, 0.026);
  for (const [px, pz] of [[-0.21, 0.30], [0.21, 0.30], [-0.21, -0.02], [0.21, -0.02], [-0.21, -0.36], [0.21, -0.36]]) {
    const p = new THREE.Mesh(pillarGeo, darkTrim);
    p.position.set(px, 0.33, pz);
    group.add(p);
  }

  // 7. Atap kanopi putih dengan aksen garis status LED di sekelilingnya
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.08, transparent: true, opacity: 0.88 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.048, 0.78), roofMat);
  roof.position.set(0, 0.465, -0.03);
  roof.castShadow = true;
  roof.name = 'roof';
  group.add(roof);

  // Strip LED status atap (hijau = tersedia, merah = penuh, kuning = offline)
  const statusBar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.018, 0.14), statusMat);
  statusBar.position.set(0, 0.468, 0.28);
  statusBar.name = 'statusBar';
  group.add(statusBar);

  // 8. Modul Sensor Otonom i-Car ITS di atas atap (LiDAR 360° berputar + Kamera Stereo + Antena GPS RTK)
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.022, 0.26), darkTrim);
  rack.position.set(0, 0.50, 0.12);
  group.add(rack);

  const lidarTurret = new THREE.Group();
  lidarTurret.position.set(0, 0.545, 0.14);
  lidarTurret.name = 'lidarTurret';
  const lidarCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.074, 0.065, 18), darkTrim);
  const lidarBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.071, 0.071, 0.024, 18),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.25 })
  );
  const lidarEye = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.08), itsGold);
  lidarEye.position.z = 0.03;
  lidarTurret.add(lidarCyl, lidarBand, lidarEye);
  group.add(lidarTurret);

  // Antena GPS kembar di belakang LiDAR
  for (const ax of [-0.11, 0.11]) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.08, 8), pearlWhite);
    ant.position.set(ax, 0.535, 0.02);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), itsGold);
    dome.position.set(ax, 0.575, 0.02);
    group.add(ant, dome);
  }

  // 9. Kursi 3D di dalam kabin terbuka (terlihat langsung saat zoom-in 3D!)
  const seatsGroup = new THREE.Group();
  seatsGroup.name = 'seats3d';
  const cushionGeo = new THREE.BoxGeometry(0.11, 0.045, 0.10);
  const backGeo = new THREE.BoxGeometry(0.11, 0.095, 0.03);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      const seat = new THREE.Group();
      const sMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45 });
      const cush = new THREE.Mesh(cushionGeo, sMat);
      cush.position.y = 0.21;
      const back = new THREE.Mesh(backGeo, sMat);
      back.position.set(0, 0.26, -0.04);
      seat.add(cush, back);
      seat.position.set(c === 0 ? -0.105 : 0.105, 0, 0.16 - r * 0.21);
      seat.userData.mat = sMat;
      seatsGroup.add(seat);
    }
  }
  group.add(seatsGroup);

  updateICar3DAppearance(group, vehicle);
  return group;
}

function updateICar3DAppearance(group, vehicle) {
  const isOffline = !vehicle.connection;
  const isFull = vehicle.is_full;
  const skirtColor = isOffline ? 0x475569 : isFull ? 0xb91c1c : 0x0f3d7a;
  const statusHex = isOffline ? 0xf59e0b : isFull ? 0xef4444 : 0x10b981;
  const haloHex = isOffline ? 0xf59e0b : isFull ? 0xf87171 : 0x38bdf8;

  const skirt = group.getObjectByName('skirt');
  const statusBar = group.getObjectByName('statusBar');
  const halo = group.getObjectByName('halo');
  if (skirt) skirt.material.color.setHex(skirtColor);
  if (statusBar) {
    statusBar.material.color.setHex(statusHex);
    statusBar.material.emissive.setHex(statusHex);
  }
  if (halo) halo.material.color.setHex(haloHex);

  const seatsGroup = group.getObjectByName('seats3d');
  if (seatsGroup) {
    const total3d = seatsGroup.children.length;
    const count = vehicle.occupancy?.count;
    const occ3d = count == null ? -1 : Math.round((count / Math.max(1, vehicle.capacity)) * total3d);
    seatsGroup.children.forEach((seat, idx) => {
      const m = seat.userData.mat;
      if (!m) return;
      if (occ3d < 0) m.color.setHex(0x94a3b8);
      else if (idx < occ3d) m.color.setHex(0xef4444);
      else m.color.setHex(0x10b981);
    });
  }
}

function findClosestT(curveSamples, wx, wz) {
  let bestDist = Infinity;
  let bestIdx = 0;
  for (let i = 0; i < curveSamples.length; i++) {
    const p = curveSamples[i];
    const dx = p.x - wx, dz = p.z - wz;
    const d = dx * dx + dz * dz;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx / Math.max(1, curveSamples.length - 1);
}

// Komponen visualisasi denah kursi kabin i-Car
export function SeatCabinView({ vehicle, compact = false }) {
  const capacity = vehicle?.capacity || 15;
  const count = vehicle?.occupancy?.count;
  const unknown = count === null || count === undefined || !vehicle?.connection;
  const seats = useMemo(() => {
    if (vehicle?.seats && vehicle.seats.length === capacity) return vehicle.seats;
    const cols = capacity <= 6 ? 2 : 3;
    const letters = ['A', 'B', 'C', 'D'];
    return Array.from({ length: capacity }, (_, i) => ({
      index: i,
      code: `${Math.floor(i / cols) + 1}${letters[i % cols]}`,
      occupied: !unknown && i < (count || 0)
    }));
  }, [vehicle?.seats, capacity, count, unknown]);

  const cols = capacity <= 6 ? 2 : 3;
  const rows = [];
  for (let i = 0; i < seats.length; i += cols) rows.push(seats.slice(i, i + cols));

  return (
    <div className={'cabin-shell ' + (compact ? 'compact ' : '') + (unknown ? 'is-unknown ' : '') + (vehicle?.is_full ? 'is-full ' : '')}>
      <div className="cabin-chassis">
        <div className="cabin-front">
          <span className="headlight left" />
          <div className="lidar-pod" title="Sensor LiDAR 360° & Kamera Okupansi i-Car ITS">
            <span className="lidar-dot" />
            <span>i-Car ITS Autonomous</span>
          </div>
          <span className="headlight right" />
        </div>
        <div className="cabin-windshield">
          <span>DEPAN · LIDAR & KAMERA</span>
        </div>
        <div className="cabin-door-tag" aria-hidden="true">PINTU</div>
        <div className={'cabin-seat-rows cols-' + cols} role="group" aria-label={`Denah kursi ${vehicle?.vehicle_name}`}>
          {rows.map((row, rIdx) => (
            <div className="cabin-seat-row" key={rIdx}>
              {row.map((seat, cIdx) => {
                const state = unknown ? 'unknown' : seat.occupied ? 'occupied' : 'available';
                const hasAisleAfter = cols === 3 && cIdx === 1;
                return (
                  <React.Fragment key={seat.code}>
                    <div
                      className={'seat-unit ' + state}
                      title={
                        unknown
                          ? `Kursi ${seat.code} · Menunggu pembaruan sensor`
                          : seat.occupied
                            ? `Kursi ${seat.code} · Terisi`
                            : `Kursi ${seat.code} · Kosong (Tersedia)`
                      }
                    >
                      <span className="seat-headrest" />
                      <span className="seat-cushion">
                        <span className="seat-code">{seat.code}</span>
                      </span>
                    </div>
                    {hasAisleAfter && <span className="seat-aisle" aria-hidden="true" />}
                  </React.Fragment>
                );
              })}
            </div>
          ))}
        </div>
        <div className="cabin-rear">
          <span className="taillight" />
          <span className="cabin-plate">{vehicle?.vehicle_code || 'IC-01'}</span>
          <span className="taillight" />
        </div>
      </div>

      <div className="cabin-legend">
        <span><i className="swatch occupied" />Terisi {unknown ? '—' : `(${count})`}</span>
        <span><i className="swatch available" />Kosong {unknown ? '—' : `(${vehicle.free_seats})`}</span>
      </div>
    </div>
  );
}

// Floating card & kabin kursi saat mobil diklik
function VehicleSpotlightOverlay({ vehicle, onClose, onSelectStop, onOpenFullDetail }) {
  if (!vehicle) return null;
  const count = vehicle.occupancy?.count;
  const pct = count == null ? 0 : Math.min(100, Math.round((count / vehicle.capacity) * 100));
  const nextStopName = shortStop(vehicle.next_stop?.stop_name_snapshot);
  const nextEta = vehicle.next_stop ? eta(vehicle.etas?.[vehicle.next_stop.stop_id]) : 'Belum tersedia';
  const speedKmh = vehicle.connection && vehicle.position?.speed_mps != null
    ? Math.round(vehicle.position.speed_mps * 3.6)
    : null;

  const upcomingStops = (vehicle.visits || []).filter(p => p.status !== 'departed').slice(0, 3);

  return (
    <div
      className="spotlight-stage"
      role="region"
      aria-label={`Inspeksi kabin ${vehicle.vehicle_name}`}
      onPointerDown={e => e.stopPropagation()}
      onClick={e => e.stopPropagation()}
    >
      <div className="spotlight-cabin-card">
        <div className="spotlight-cabin-head">
          <span className="spotlight-pill">
            <span className={'pulse-dot ' + (!vehicle.connection ? 'amber' : vehicle.is_full ? 'red' : 'green')} />
            Kabin Live
          </span>
          <span className="spotlight-cap">{vehicle.capacity} Kursi</span>
        </div>
        <SeatCabinView vehicle={vehicle} />
      </div>

      <div className="spotlight-info-card">
        <div className="spotlight-info-head">
          <div>
            <div className="spotlight-title-row">
              <h3>{vehicle.vehicle_name}</h3>
              <ServiceBadge v={vehicle} />
            </div>
            <p className="spotlight-route-sub">{vehicle.route_name}</p>
          </div>
          <button
            type="button"
            className="spotlight-close"
            onClick={e => { e.stopPropagation(); onClose(); }}
            aria-label="Tutup tampilan kendaraan"
            title="Tutup & kembali ke peta ITS"
          >
            <X size={18} />
          </button>
        </div>

        {!vehicle.connection && (
          <div className="spotlight-alert amber">
            <WifiOff size={15} />
            <span>Sinyal GPS/sensor terputus ({ago(vehicle.position?.age).toLowerCase()}). Menampilkan posisi terakhir.</span>
          </div>
        )}

        <div className="spotlight-metrics">
          <div className={'metric-box occ ' + (vehicle.is_full ? 'full' : count == null ? 'unknown' : 'ok')}>
            <span className="metric-label"><Users size={13} />Okupansi</span>
            <div className="metric-value-row">
              <strong>{count == null ? '—' : `${count}/${vehicle.capacity}`}</strong>
              {count != null && <span className="metric-pct">{pct}%</span>}
            </div>
            <div className={'metric-bar ' + (vehicle.is_full ? 'full' : count == null ? 'unknown' : '')}>
              <span style={{ width: `${pct}%` }} />
            </div>
            <small>
              {count == null ? 'Menunggu data sensor' : vehicle.is_full ? 'Semua kursi terisi penuh' : `${vehicle.free_seats} kursi masih kosong`}
            </small>
          </div>

          <div className="metric-box eta">
            <span className="metric-label"><Clock3 size={13} />Estimasi Tiba</span>
            <div className="metric-value-row">
              <strong>{vehicle.connection ? nextEta : '—'}</strong>
              {vehicle.connection && <ArrowUpRight size={18} className="eta-arrow" />}
            </div>
            <small className="eta-dest" title={nextStopName}>
              <MapPin size={11} />
              {nextStopName}
            </small>
            <small className="eta-sub">Berhenti ±30 dtk di halte</small>
          </div>
        </div>

        {upcomingStops.length > 0 && (
          <div className="spotlight-stops">
            <span className="spotlight-section-title">HALTE BERIKUTNYA</span>
            <div className="spotlight-stop-list">
              {upcomingStops.map((st, idx) => (
                <button
                  type="button"
                  key={st.trip_stop_id}
                  className={'spotlight-stop-item ' + (idx === 0 ? 'next' : '')}
                  onClick={e => { e.stopPropagation(); onSelectStop?.(st.stop_id); }}
                >
                  <span className="stop-step-dot">{idx === 0 ? '●' : '○'}</span>
                  <span className="stop-step-name">{shortStop(st.stop_name_snapshot)}</span>
                  <span className="stop-step-eta">{vehicle.connection ? eta(vehicle.etas?.[st.stop_id]) : '—'}</span>
                  <ChevronRight size={13} />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="spotlight-meta-strip">
          <span><Radio size={12} />GPS {ago(vehicle.position?.age).toLowerCase()}</span>
          {speedKmh != null && <span><Gauge size={12} />{speedKmh} km/j</span>}
        </div>

        <div className="spotlight-actions">
          {onOpenFullDetail && (
            <button type="button" className="btn primary small" onClick={e => { e.stopPropagation(); onOpenFullDetail(); }}>
              Detail Rute
            </button>
          )}
          <button type="button" className="btn secondary small" onClick={e => { e.stopPropagation(); onClose(); }}>
            Kembali ke Peta
          </button>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// PETA MENYELURUH 2D (ZOOM OUT) → 3D HIGHLIGHT BLUR AREA ITS (ZOOM IN)
// =========================================================================
export function CampusMap({
  data,
  selectedId,
  onVehicle,
  onStop,
  selectedStop,
  routeId,
  editor = false,
  showSpotlight = true,
  onClearSelection,
  onOpenFullDetail,
  theme = 'light'
}) {
  const stageRef = useRef(null);
  const [mapStyle, setMapStyle] = useState('roadmap'); // 'roadmap' | 'satellite'
  const [cameraMode, setCameraMode] = useState('auto'); // 'auto' | '3d' | '2d'
  const [is3DActive, setIs3DActive] = useState(false);

  // Peta selalu memakai gaya terang (Google Maps Roadmap / Satelit) agar jalan & halte ITS tetap tajam meski UI sedang mode gelap
  const effectiveTileStyle = mapStyle === 'satellite' ? 'satellite' : 'roadmap';

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const onVehicleRef = useRef(onVehicle);
  onVehicleRef.current = onVehicle;
  const onStopRef = useRef(onStop);
  onStopRef.current = onStop;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const selectedVehicle = useMemo(
    () => data.vehicles?.find(v => v.vehicle_id === selectedId) || null,
    [data.vehicles, selectedId]
  );

  const route = data.routes?.find(r => r.route_id === routeId) || data.routes?.[0];
  const version = route?.version || route?.versions?.find(v => v.status === 'published') || route?.versions?.[0];
  const path = selectedVehicle?.path || version?.path || [];
  const vehicleList = useMemo(
    () => data.vehicles?.filter(v => v.trip && v.position && (!routeId || v.route_id === routeId)) || [],
    [data.vehicles, routeId]
  );
  const stops = useMemo(() => {
    const activeStops = (version?.stops ?? []).filter((s, i, a) => a.findIndex(x => x.stop_id === s.stop_id) === i);
    return editor
      ? data.stops || []
      : activeStops.length
        ? activeStops.map(p => ({ ...p, latitude: p.latitude_snapshot, longitude: p.longitude_snapshot, stop_name: p.stop_name_snapshot }))
        : data.stops || [];
  }, [editor, data.stops, version]);

  const camStateRef = useRef({
    tx: -0.3, tz: 0.4, dist: 19.5, pitch: 86, azim: 0,
    tTx: -0.3, tTz: 0.4, tDist: 19.5, tPitch: 86, tAzim: 0,
    manualTilt: false,
    followingId: null
  });

  const threeRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    baseMat: null,
    blurMaskMat: null,
    darkVeilMat: null,
    borderLineMat: null,
    buildingsGroup: null,
    routeGroup: null,
    stopGroup: null,
    vehicleGroup: null,
    curve: null,
    curveSamples: [],
    pulseBeads: [],
    vehicleMap: new Map(),
    stopMeshes: [],
    labelEls: new Map()
  });

  // Hitung sudut 2D (zoom-out) ↔ 3D miring (zoom-in) secara halus
  const computeAutoAngles = useCallback((dist, mode) => {
    if (mode === '2d') return { pitch: 86, azim: 0 };
    if (mode === '3d') return { pitch: 38, azim: -18 };
    const zf = clamp((17.5 - dist) / (17.5 - 5.5), 0, 1);
    const smooth = zf * zf * (3 - 2 * zf);
    return {
      pitch: 86 - smooth * 50,
      azim: -smooth * 18
    };
  }, []);

  // Init scene Three.js
  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe8edf2);
    scene.fog = new THREE.Fog(0xe8edf2, 32, 72);

    const width = host.clientWidth || 900;
    const height = host.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.2, 140);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.18);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.05);
    sun.position.set(12, 20, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 52;
    const d = 12;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xbfdbfe, 0.4);
    fill.position.set(-10, 10, -8);
    scene.add(fill);

    // 1. BIDANG PETA MENYELURUH (Surabaya Timur / Sukolilo & ITS tanpa terpotong di 2D!)
    const [xMin, zMax] = geoToWorld(WORLD_BOUNDS.minLon, WORLD_BOUNDS.minLat);
    const [xMax, zMin] = geoToWorld(WORLD_BOUNDS.maxLon, WORLD_BOUNDS.maxLat);
    const planeW = xMax - xMin;
    const planeH = zMax - zMin;
    const cx = (xMin + xMax) / 2;
    const cz = (zMin + zMax) / 2;

    const baseGeo = new THREE.PlaneGeometry(planeW, planeH);
    baseGeo.rotateX(-Math.PI / 2);
    baseGeo.translate(cx, 0, cz);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.receiveShadow = true;
    scene.add(baseMesh);

    // 2. MASKER BLUR + AGAK GELAP UNTUK AREA DI LUAR ITS (aktif mulus saat zoom-in!)
    const outerShape = new THREE.Shape();
    outerShape.moveTo(xMin, -zMax);
    outerShape.lineTo(xMax, -zMax);
    outerShape.lineTo(xMax, -zMin);
    outerShape.lineTo(xMin, -zMin);
    outerShape.closePath();

    const itsHole = new THREE.Path();
    ITS_LAND_POLY.forEach(([lon, lat], i) => {
      const [wx, wz] = geoToWorld(lon, lat);
      if (i === 0) itsHole.moveTo(wx, -wz);
      else itsHole.lineTo(wx, -wz);
    });
    outerShape.holes.push(itsHole);

    const outerGeo = new THREE.ShapeGeometry(outerShape);
    outerGeo.rotateX(-Math.PI / 2);

    // Recompute exact Mercator UV pada outerGeo agar lapisan blur presisi sejajar peta di bawahnya!
    const posAttr = outerGeo.attributes.position;
    const uvAttr = outerGeo.attributes.uv;
    const minMX = mercX(WORLD_BOUNDS.minLon), maxMX = mercX(WORLD_BOUNDS.maxLon);
    const minMY = mercY(WORLD_BOUNDS.maxLat), maxMY = mercY(WORLD_BOUNDS.minLat);
    for (let i = 0; i < posAttr.count; i++) {
      const wx = posAttr.getX(i), wz = posAttr.getZ(i);
      const lon = CENTER_LON + (wx * UNIT_METERS) / M_PER_DEG_LON;
      const lat = CENTER_LAT - (wz * UNIT_METERS) / M_PER_DEG_LAT;
      const u = (mercX(lon) - minMX) / (maxMX - minMX);
      const v = 1 - (mercY(lat) - minMY) / (maxMY - minMY);
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;

    const blurMaskMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const blurMaskMesh = new THREE.Mesh(outerGeo, blurMaskMat);
    blurMaskMesh.position.y = 0.012;
    scene.add(blurMaskMesh);

    const darkVeilMat = new THREE.MeshBasicMaterial({
      color: 0x091322,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const darkVeilMesh = new THREE.Mesh(outerGeo, darkVeilMat);
    darkVeilMesh.position.y = 0.016;
    scene.add(darkVeilMesh);

    // Garis batas lahan ITS (muncul halus saat zoom-in agar lahan ITS ter-highlight jelas)
    const borderPts = ITS_LAND_POLY.map(([lon, lat]) => {
      const [wx, wz] = geoToWorld(lon, lat);
      return new THREE.Vector3(wx, 0.025, wz);
    });
    const borderLineMat = new THREE.LineBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.15 });
    const borderLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(borderPts), borderLineMat);
    scene.add(borderLine);

    // 3. BANGUNAN 3D KAMPUS ITS (tumbuh mulus dari 2D → 3D saat zoom-in!)
    const buildingsGroup = new THREE.Group();
    ITS_BUILDINGS_3D.forEach(b => {
      const [bx, bz] = geoToWorld(b.lon, b.lat);
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, 0, bz);

      const mainMat = new THREE.MeshStandardMaterial({ color: b.color, roughness: 0.42, metalness: 0.08, transparent: true, opacity: 0.88 });
      const accentMat = new THREE.MeshStandardMaterial({ color: b.accent, roughness: 0.35, metalness: 0.14 });

      const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mainMat);
      base.position.y = b.h / 2;
      base.castShadow = true;
      base.receiveShadow = true;
      bGroup.add(base);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.02, 0.03, b.d + 0.02), accentMat);
      cap.position.y = b.h + 0.015;
      bGroup.add(cap);

      if (b.tiers === 2) {
        const upper = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.6, b.h * 0.52, b.d * 0.6), mainMat);
        upper.position.y = b.h + (b.h * 0.52) / 2;
        upper.castShadow = true;
        bGroup.add(upper);
      }
      if (b.joglo) {
        const roof = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.64, 0.24, 4), accentMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = b.h + 0.14;
        roof.castShadow = true;
        bGroup.add(roof);
      }
      buildingsGroup.add(bGroup);
    });
    scene.add(buildingsGroup);

    const routeGroup = new THREE.Group();
    const stopGroup = new THREE.Group();
    const vehicleGroup = new THREE.Group();
    scene.add(routeGroup, stopGroup, vehicleGroup);

    threeRef.current = {
      ...threeRef.current,
      scene, camera, renderer, baseMat, blurMaskMat, darkVeilMat, borderLineMat,
      buildingsGroup, routeGroup, stopGroup, vehicleGroup
    };

    const ro = new ResizeObserver(() => {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    const tmpVec = new THREE.Vector3();
    let rafId = 0;
    let lastTime = performance.now();
    let last3DFlag = false;

    const animate = now => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const tr = threeRef.current;
      const cs = camStateRef.current;

      // 1. Update posisi 3D setiap i-Car LANGSUNG pada kurva rute jalan riil (100% nempel di rute!)
      if (tr.curve) {
        tr.vehicleMap.forEach((entry, vId) => {
          let diff = entry.targetT - entry.displayT;
          if (diff > 0.5) diff -= 1;
          if (diff < -0.5) diff += 1;
          entry.displayT = (entry.displayT + diff * Math.min(1, dt * 4.5) + 1) % 1;

          const pt = tr.curve.getPointAt(entry.displayT);
          const tan = tr.curve.getTangentAt(entry.displayT);
          entry.mesh.position.set(pt.x, 0.05, pt.z);
          entry.mesh.rotation.y = Math.atan2(tan.x, tan.z);

          // Putar sensor LiDAR 360° khas i-Car ITS!
          const lidar = entry.mesh.getObjectByName('lidarTurret');
          if (lidar) lidar.rotation.y = now * 0.004;

          const isSel = selectedIdRef.current === vId;
          const halo = entry.mesh.getObjectByName('halo');
          if (halo) {
            const pulse = 1 + 0.16 * Math.sin(now * 0.005);
            halo.scale.setScalar(isSel ? pulse * 1.25 : pulse);
          }
          const roof = entry.mesh.getObjectByName('roof');
          if (roof) roof.material.opacity = isSel && cs.dist < 9 ? 0.34 : 0.88;

          if (cs.followingId === vId && !editorRef.current) {
            const w = host.clientWidth || 900;
            const azRad = (cs.tAzim * Math.PI) / 180;
            const sideShift = w > 1024 ? 0.85 : 0;
            cs.tTx = clamp(pt.x + Math.cos(azRad) * sideShift, -8.5, 8.5);
            cs.tTz = clamp(pt.z - Math.sin(azRad) * sideShift, -8.5, 8.5);
          }
        });

        tr.pulseBeads.forEach((bead, idx) => {
          const bt = ((now * 0.000042) + idx / tr.pulseBeads.length) % 1;
          const p = tr.curve.getPointAt(bt);
          bead.position.set(p.x, 0.088, p.z);
        });
      }

      // 2. Interpolasi kamera 3D halus
      const smooth = 1 - Math.exp(-8.5 * dt);
      cs.tx += (cs.tTx - cs.tx) * smooth;
      cs.tz += (cs.tTz - cs.tz) * smooth;
      cs.dist += (cs.tDist - cs.dist) * smooth;
      cs.pitch += (cs.tPitch - cs.pitch) * smooth;
      cs.azim += (cs.tAzim - cs.azim) * smooth;

      // 3. Efek dinamis saat zoom-in: area luar ITS menjadi blur & agak gelap, bangunan 3D ITS terangkat!
      const focusStrength = clamp((16.2 - cs.dist) / (16.2 - 7.0), 0, 1);
      const easedFocus = focusStrength * focusStrength * (3 - 2 * focusStrength);
      if (tr.blurMaskMat) tr.blurMaskMat.opacity = easedFocus * 0.92;
      if (tr.darkVeilMat) tr.darkVeilMat.opacity = easedFocus * 0.32;
      if (tr.borderLineMat) tr.borderLineMat.opacity = 0.14 + easedFocus * 0.65;
      if (tr.buildingsGroup) {
        // Saat 2D jauh bangunan rendah tipis, saat zoom-in 3D bangunan menonjol penuh!
        const bScaleY = 0.25 + easedFocus * 0.85;
        tr.buildingsGroup.scale.set(1, bScaleY, 1);
      }

      const isNow3D = cs.pitch < 66;
      if (isNow3D !== last3DFlag) {
        last3DFlag = isNow3D;
        setIs3DActive(isNow3D);
      }

      const pitchRad = (clamp(cs.pitch, 24, 88) * Math.PI) / 180;
      const azimRad = (cs.azim * Math.PI) / 180;
      const horiz = cs.dist * Math.cos(pitchRad);
      camera.position.set(
        cs.tx + horiz * Math.sin(azimRad),
        cs.dist * Math.sin(pitchRad),
        cs.tz + horiz * Math.cos(azimRad)
      );
      camera.lookAt(cs.tx, 0.04, cs.tz);

      renderer.render(scene, camera);

      // 4. Proyeksi label HTML sinkron 0ms lag
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      const projectToEl = (key, worldPos, yOffset = 0) => {
        const el = tr.labelEls.get(key);
        if (!el) return;
        tmpVec.copy(worldPos);
        tmpVec.y += yOffset;
        tmpVec.project(camera);
        if (tmpVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const sx = (tmpVec.x * 0.5 + 0.5) * w;
        const sy = (-tmpVec.y * 0.5 + 0.5) * h;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      };

      tr.stopMeshes.forEach(sm => projectToEl('stop:' + sm.userData.stopId, sm.position, 0.48));
      tr.vehicleMap.forEach((entry, vId) => projectToEl('veh:' + vId, entry.mesh.position, 0.78));
    };

    rafId = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, []);

  // Update tekstur peta saat Layer (Peta/Satelit) berubah (peta selalu terang agar jelas dibaca)
  useEffect(() => {
    const tr = threeRef.current;
    if (!tr.baseMat || !tr.scene) return;
    tr.scene.background.setHex(0xe8edf2);
    tr.scene.fog.color.setHex(0xe8edf2);

    const { sharpTex, blurTex, cancel } = createFullMapTextures(effectiveTileStyle);
    const oldSharp = tr.baseMat.map;
    const oldBlur = tr.blurMaskMat.map;
    tr.baseMat.map = sharpTex;
    tr.baseMat.needsUpdate = true;
    tr.blurMaskMat.map = blurTex;
    tr.blurMaskMat.needsUpdate = true;
    if (oldSharp) oldSharp.dispose();
    if (oldBlur) oldBlur.dispose();
    return () => { cancel(); };
  }, [effectiveTileStyle]);

  // Bangun ulang 3D Route Ribbon & 3D Halte Pins saat rute/halte berubah
  useEffect(() => {
    const tr = threeRef.current;
    if (!tr.routeGroup || !tr.stopGroup) return;

    while (tr.routeGroup.children.length) tr.routeGroup.remove(tr.routeGroup.children[0]);
    while (tr.stopGroup.children.length) tr.stopGroup.remove(tr.stopGroup.children[0]);
    tr.pulseBeads = [];
    tr.stopMeshes = [];

    if (path && path.length >= 2) {
      const pts = path.map(([lon, lat]) => {
        const [wx, wz] = geoToWorld(lon, lat);
        return new THREE.Vector3(wx, 0.048, wz);
      });
      const first = pts[0], last = pts[pts.length - 1];
      const isClosed = pts.length > 3 && first.distanceTo(last) < 0.05;
      const curvePts = isClosed ? pts.slice(0, -1) : pts;
      // Gunakan tension rendah agar garis jalan OSRM tidak melenceng di tikungan tajam!
      const curve = new THREE.CatmullRomCurve3(curvePts, isClosed, 'centripetal', 0.15);
      tr.curve = curve;
      tr.curveSamples = curve.getPoints(480);

      const outerGeo = new THREE.TubeGeometry(curve, 260, 0.088, 8, isClosed);
      outerGeo.scale(1, 0.35, 1);
      const outerMesh = new THREE.Mesh(outerGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }));
      outerMesh.position.y = 0.02;
      tr.routeGroup.add(outerMesh);

      const innerGeo = new THREE.TubeGeometry(curve, 260, 0.06, 8, isClosed);
      innerGeo.scale(1, 0.45, 1);
      const innerMesh = new THREE.Mesh(
        innerGeo,
        new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.3, roughness: 0.25 })
      );
      innerMesh.position.y = 0.032;
      tr.routeGroup.add(innerMesh);

      const beadGeo = new THREE.SphereGeometry(0.048, 10, 10);
      const beadMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      for (let i = 0; i < 16; i++) {
        const bead = new THREE.Mesh(beadGeo, beadMat);
        tr.routeGroup.add(bead);
        tr.pulseBeads.push(bead);
      }
    }

    stops.forEach(s => {
      const [sx, sz] = geoToWorld(s.longitude, s.latitude);
      const isSel = selectedStop === s.stop_id;
      const pin = new THREE.Group();
      pin.position.set(sx, 0.02, sz);
      pin.userData = { stopId: s.stop_id };

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.16, 0.055, 20),
        new THREE.MeshStandardMaterial({ color: isSel ? 0x2563eb : 0xffffff, roughness: 0.3 })
      );
      base.position.y = 0.028;
      pin.add(base);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.15, 0.026, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x2563eb, emissiveIntensity: isSel ? 0.6 : 0.2 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.045;
      pin.add(ring);

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8),
        new THREE.MeshStandardMaterial({ color: 0x1e3a8a })
      );
      pole.position.y = 0.17;
      pin.add(pole);

      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(isSel ? 0.095 : 0.072, 14, 14),
        new THREE.MeshStandardMaterial({ color: isSel ? 0xf59e0b : 0x2563eb, emissive: isSel ? 0xd97706 : 0x1d4ed8, emissiveIntensity: 0.4 })
      );
      orb.position.y = 0.34;
      pin.add(orb);

      tr.stopGroup.add(pin);
      tr.stopMeshes.push(pin);
    });
  }, [path, stops, selectedStop]);

  // Sinkronisasi model 3D i-Car dengan snapshot backend
  useEffect(() => {
    const tr = threeRef.current;
    if (!tr.vehicleGroup) return;

    const currentIds = new Set(vehicleList.map(v => v.vehicle_id));
    tr.vehicleMap.forEach((entry, id) => {
      if (!currentIds.has(id)) {
        tr.vehicleGroup.remove(entry.mesh);
        tr.vehicleMap.delete(id);
      }
    });

    vehicleList.forEach(v => {
      const [wx, wz] = geoToWorld(v.position.longitude, v.position.latitude);
      const t = tr.curveSamples.length ? findClosestT(tr.curveSamples, wx, wz) : 0;

      if (!tr.vehicleMap.has(v.vehicle_id)) {
        const mesh = createICar3DMesh(v);
        if (tr.curve) {
          const p = tr.curve.getPointAt(t);
          const tan = tr.curve.getTangentAt(t);
          mesh.position.set(p.x, 0.05, p.z);
          mesh.rotation.y = Math.atan2(tan.x, tan.z);
        } else {
          mesh.position.set(wx, 0.05, wz);
        }
        tr.vehicleGroup.add(mesh);
        tr.vehicleMap.set(v.vehicle_id, { mesh, displayT: t, targetT: t, data: v });
      } else {
        const entry = tr.vehicleMap.get(v.vehicle_id);
        entry.targetT = t;
        entry.data = v;
        updateICar3DAppearance(entry.mesh, v);
      }
    });
  }, [vehicleList]);

  // Animasi zoom ke mobil yang diklik
  useEffect(() => {
    const cs = camStateRef.current;
    if (selectedVehicle && showSpotlight && !editor) {
      cs.followingId = selectedVehicle.vehicle_id;
      cs.manualTilt = false;
      cs.tDist = 5.4;
      cs.tPitch = 34;
      cs.tAzim = -20;
      const entry = threeRef.current.vehicleMap.get(selectedVehicle.vehicle_id);
      if (entry) {
        cs.tTx = clamp(entry.mesh.position.x + 0.7, -8.5, 8.5);
        cs.tTz = clamp(entry.mesh.position.z, -8.5, 8.5);
      }
    } else if (cs.followingId) {
      cs.followingId = null;
      if (!selectedStop) {
        cs.tTx = -0.3;
        cs.tTz = 0.4;
        cs.tDist = 19.5;
        const ang = computeAutoAngles(19.5, cameraModeRef.current);
        cs.tPitch = ang.pitch;
        cs.tAzim = ang.azim;
      }
    }
  }, [selectedVehicle?.vehicle_id, showSpotlight, editor, selectedStop, computeAutoAngles]);

  // Animasi zoom halus ke halte
  useEffect(() => {
    if (!selectedStop || selectedVehicle || editor) return;
    const s = stops.find(x => x.stop_id === selectedStop);
    if (!s) return;
    const [wx, wz] = geoToWorld(s.longitude, s.latitude);
    const cs = camStateRef.current;
    cs.followingId = null;
    cs.tTx = clamp(wx, -8.5, 8.5);
    cs.tTz = clamp(wz, -8.5, 8.5);
    cs.tDist = 8.4;
    const ang = computeAutoAngles(8.4, cameraModeRef.current);
    cs.tPitch = ang.pitch;
    cs.tAzim = ang.azim;
  }, [selectedStop, selectedVehicle, editor, stops, computeAutoAngles]);

  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && selectedIdRef.current) onClearSelection?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClearSelection]);

  const dragRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchRef = useRef(null);

  const handlePointerDown = e => {
    if (!stageRef.current) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}

    if (pointersRef.current.size === 2) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      dragRef.current = null;
      pinchRef.current = {
        startDist: Math.max(12, dist),
        startZoomDist: camStateRef.current.tDist,
        lastMidX: midX,
        lastMidY: midY,
        active: true
      };
      return;
    }

    if (pointersRef.current.size === 1) {
      pinchRef.current = null;
      const isOrbit = e.button === 2 || e.shiftKey;
      dragRef.current = {
        x: e.clientX, y: e.clientY, moved: false, isOrbit,
        wasPinch: false,
        startTx: camStateRef.current.tTx, startTz: camStateRef.current.tTz,
        startPitch: camStateRef.current.tPitch, startAzim: camStateRef.current.tAzim
      };
    }
  };

  const handlePointerMove = e => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    const cs = camStateRef.current;

    // Gestur 2 Jari (Pinch-to-Zoom + Geser Tengah ala Google Maps Mobile)
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const curDist = Math.max(12, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const pinch = pinchRef.current;

      const scale = pinch.startDist / curDist;
      cs.tDist = clamp(pinch.startZoomDist * scale, 4.3, 25.0);
      if (!cs.manualTilt) {
        const ang = computeAutoAngles(cs.tDist, cameraModeRef.current);
        cs.tPitch = ang.pitch;
        cs.tAzim = ang.azim;
      }

      const mdx = midX - pinch.lastMidX;
      const mdy = midY - pinch.lastMidY;
      pinch.lastMidX = midX;
      pinch.lastMidY = midY;
      if (Math.hypot(mdx, mdy) > 0.5) {
        cs.followingId = null;
        const panScale = cs.dist * 0.00145;
        const azRad = (cs.azim * Math.PI) / 180;
        const cosA = Math.cos(azRad), sinA = Math.sin(azRad);
        cs.tTx = clamp(cs.tTx - (mdx * cosA + mdy * sinA) * panScale, -8.5, 8.5);
        cs.tTz = clamp(cs.tTz + (mdx * sinA - mdy * cosA) * panScale, -8.5, 8.5);
      }
      return;
    }

    const d = dragRef.current;
    if (!d || pointersRef.current.size !== 1) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 4) d.moved = true;

    if (d.isOrbit) {
      cs.manualTilt = true;
      cs.tAzim = d.startAzim - dx * 0.28;
      cs.tPitch = clamp(d.startPitch + dy * 0.25, 24, 87);
    } else if (d.moved) {
      cs.followingId = null;
      const panScale = cs.dist * 0.00145;
      const azRad = (cs.azim * Math.PI) / 180;
      const cosA = Math.cos(azRad), sinA = Math.sin(azRad);
      cs.tTx = clamp(d.startTx - (dx * cosA + dy * sinA) * panScale, -8.5, 8.5);
      cs.tTz = clamp(d.startTz + (dx * sinA - dy * cosA) * panScale, -8.5, 8.5);
    }
  };

  const handlePointerUp = e => {
    pointersRef.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}

    // Jika baru selesai pinch 2 jari lalu tersisa 1 jari, reset anchor drag agar peta tidak melompat
    if (pinchRef.current && pointersRef.current.size === 1) {
      const rem = Array.from(pointersRef.current.values())[0];
      pinchRef.current = null;
      dragRef.current = {
        x: rem.x, y: rem.y, moved: true, isOrbit: false, wasPinch: true,
        startTx: camStateRef.current.tTx, startTz: camStateRef.current.tTz,
        startPitch: camStateRef.current.tPitch, startAzim: camStateRef.current.tAzim
      };
      return;
    }
    if (pinchRef.current && pointersRef.current.size === 0) {
      pinchRef.current = null;
      dragRef.current = null;
      return;
    }

    const d = dragRef.current;
    dragRef.current = null;
    if (!d || d.moved || d.isOrbit || d.wasPinch) return;
    const tr = threeRef.current, host = stageRef.current;
    if (!tr.camera || !host) return;
    const rect = host.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const ray = new THREE.Raycaster();
    ray.setFromCamera(mouse, tr.camera);

    const vehHits = ray.intersectObjects(tr.vehicleGroup.children, true);
    if (vehHits.length) {
      let obj = vehHits[0].object;
      while (obj && !obj.userData?.vehicleId) obj = obj.parent;
      if (obj?.userData?.vehicleId) { onVehicleRef.current?.(obj.userData.vehicleId); return; }
    }
    const stopHits = ray.intersectObjects(tr.stopGroup.children, true);
    if (stopHits.length) {
      let obj = stopHits[0].object;
      while (obj && !obj.userData?.stopId) obj = obj.parent;
      if (obj?.userData?.stopId) onStopRef.current?.(obj.userData.stopId);
    }
  };

  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;
    const onWheel = e => {
      e.preventDefault();
      const cs = camStateRef.current;
      cs.tDist = clamp(cs.tDist * (e.deltaY > 0 ? 1.13 : 0.88), 4.3, 25.0);
      if (!cs.manualTilt) {
        const ang = computeAutoAngles(cs.tDist, cameraModeRef.current);
        cs.tPitch = ang.pitch;
        cs.tAzim = ang.azim;
      }
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [computeAutoAngles]);

  const zoomBy = mult => {
    const cs = camStateRef.current;
    cs.tDist = clamp(cs.tDist * mult, 4.3, 25.0);
    cs.manualTilt = false;
    const ang = computeAutoAngles(cs.tDist, cameraModeRef.current);
    cs.tPitch = ang.pitch;
    cs.tAzim = ang.azim;
  };

  const toggle3DMode = () => {
    const cs = camStateRef.current;
    cs.manualTilt = false;
    if (is3DActive) {
      setCameraMode('2d');
      cs.tPitch = 86;
      cs.tAzim = 0;
    } else {
      setCameraMode('3d');
      cs.tDist = Math.min(cs.tDist, 10.5);
      cs.tPitch = 36;
      cs.tAzim = -18;
    }
  };

  const resetView = () => {
    onClearSelection?.();
    setCameraMode('auto');
    const cs = camStateRef.current;
    cs.followingId = null;
    cs.manualTilt = false;
    cs.tTx = -0.3;
    cs.tTz = 0.4;
    cs.tDist = 19.5;
    cs.tPitch = 86;
    cs.tAzim = 0;
  };

  const setLabelRef = key => el => {
    if (el) threeRef.current.labelEls.set(key, el);
    else threeRef.current.labelEls.delete(key);
  };

  return (
    <div className={'gmap-canvas three-map-root ' + (mapStyle === 'satellite' ? 'is-satellite ' : '')}>
      <div
        ref={stageRef}
        className="three-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={e => e.preventDefault()}
        aria-label="Peta interaktif rute resmi i-Car Kampus ITS Sukolilo"
      />

      <div className="three-labels-layer">
        {stops.map((s, idx) => {
          const master = data.stops?.find(x => x.stop_id === s.stop_id);
          const code = master?.stop_code || `H${idx + 1}`;
          const name = shortStop(s.stop_name).replace(/^Halte\s+\w+\s*·\s*/i, '');
          const isSel = selectedStop === s.stop_id;
          return (
            <button
              type="button"
              key={s.stop_id}
              ref={setLabelRef('stop:' + s.stop_id)}
              className={'map-float-stop ' + (isSel ? 'selected' : '')}
              onClick={e => { e.stopPropagation(); onStop?.(s.stop_id); }}
              title={`Halte ${code} · ${name}`}
            >
              <span className="stop-code-badge">{code}</span>
              <span className="stop-name-pill">{name}</span>
            </button>
          );
        })}

        {vehicleList.map(v => {
          const isSel = selectedId === v.vehicle_id;
          const shortCode = v.vehicle_code.replace('IC-', 'iCar ');
          const occLabel = v.occupancy?.count == null ? 'Offline' : v.is_full ? 'PENUH' : `${v.occupancy.count}/${v.capacity}`;
          const tone = !v.connection ? 'offline' : v.is_full ? 'full' : 'ok';
          return (
            <button
              type="button"
              key={v.vehicle_id}
              ref={setLabelRef('veh:' + v.vehicle_id)}
              className={'map-float-vehicle ' + tone + (isSel ? ' selected' : '')}
              onClick={e => { e.stopPropagation(); onVehicle?.(v.vehicle_id); }}
              title={`Klik untuk zoom & lihat kursi ${v.vehicle_name}`}
            >
              <span className="veh-dot" />
              <b>{shortCode}</b>
              <span className="veh-sep">·</span>
              <span className="veh-occ">{occLabel}</span>
            </button>
          );
        })}
      </div>

      <div className="gmap-area-pill">
        <Compass size={14} />
        <span>Kampus ITS Sukolilo</span>
        <span className="pill-divider" />
        <span className="pill-sub">{is3DActive ? '3D Fokus Lahan ITS' : '2D Peta Menyeluruh'}</span>
      </div>

      <div className="gmap-layer-switch">
        <button
          type="button"
          onClick={() => setMapStyle(s => (s === 'roadmap' ? 'satellite' : 'roadmap'))}
          title={mapStyle === 'roadmap' ? 'Ubah ke tampilan Satelit' : 'Ubah ke tampilan Peta Jalan'}
        >
          <span className={'layer-thumb ' + (mapStyle === 'roadmap' ? 'to-sat' : 'to-road')}>
            <Layers size={15} />
          </span>
          <span>{mapStyle === 'roadmap' ? 'Satelit' : 'Peta'}</span>
        </button>
      </div>

      <div className="gmap-controls">
        <button type="button" aria-label="Perbesar (masuk 3D & highlight ITS)" title="Perbesar / 3D" onClick={() => zoomBy(0.76)}>
          <Plus size={18} />
        </button>
        <button type="button" aria-label="Perkecil (kembali 2D)" title="Perkecil / 2D" onClick={() => zoomBy(1.30)}>
          <Minus size={18} />
        </button>
        <button
          type="button"
          className={is3DActive ? 'ctrl-active' : ''}
          aria-label="Ganti sudut pandang 2D atau 3D"
          title={is3DActive ? 'Ubah ke tampilan 2D datar' : 'Ubah ke tampilan 3D miring'}
          onClick={toggle3DMode}
        >
          <Box size={16} />
        </button>
        <button type="button" aria-label="Reset posisi peta ITS" title="Reset Peta ITS" onClick={resetView}>
          <RotateCcw size={16} />
        </button>
      </div>

      <div className="gmap-compass" aria-hidden="true">
        <Navigation size={14} />
        <span>U</span>
      </div>

      {selectedVehicle && showSpotlight && !editor && (
        <VehicleSpotlightOverlay
          vehicle={selectedVehicle}
          onClose={resetView}
          onSelectStop={id => {
            onClearSelection?.();
            onStop?.(id);
          }}
          onOpenFullDetail={onOpenFullDetail}
        />
      )}
    </div>
  );
}
