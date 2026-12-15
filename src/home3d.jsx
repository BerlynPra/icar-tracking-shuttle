import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Bangun model 3D detail i-Car ITS dengan grup part terpisah agar dapat mekar (exploded view) saat di-scroll!
function buildDetailedICarITS() {
  const root = new THREE.Group();

  // Material PBR berkualitas tinggi (Pearl White + ITS Navy + ITS Gold + Glass + Dark Trim)
  const pearlWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.22, metalness: 0.14 });
  const itsNavy = new THREE.MeshStandardMaterial({ color: 0x0f3d7a, roughness: 0.28, metalness: 0.28 });
  const itsBlue = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.25, metalness: 0.2 });
  const itsGold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.65 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.45 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9, metalness: 0.05 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.42,
    roughness: 0.08,
    metalness: 0.15,
    transmission: 0.35
  });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
    roughness: 0.2
  });
  const warmGlow = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.3
  });
  const redGlow = new THREE.MeshStandardMaterial({
    color: 0xfca5a5,
    emissive: 0xef4444,
    emissiveIntensity: 1.3
  });
  const batteryGlow = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.3
  });

  // ------------------------------------------------------------------
  // PART 1: CHASSIS, BATERAI LISTRIK & 4 RODA (bergerak ke bawah saat exploded)
  // ------------------------------------------------------------------
  const chassisGroup = new THREE.Group();
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.22, 3.16), itsNavy);
  basePlate.position.y = 0.38;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  chassisGroup.add(basePlate);

  // Paket baterai listrik lithium di tengah sasis (terlihat bersinar saat sasis turun!)
  const batteryPack = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 1.72), batteryGlow);
  batteryPack.position.set(0, 0.46, 0);
  chassisGroup.add(batteryPack);

  // Strip aksen emas ITS di kedua sisi bodi
  const sideGold = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.055, 2.55), itsGold);
  sideGold.position.set(0, 0.48, 0);
  chassisGroup.add(sideGold);

  // Moncong depan putih mutiara khas i-Car ITS
  const frontNose = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 0.68), pearlWhite);
  frontNose.position.set(0, 0.60, 1.30);
  frontNose.castShadow = true;
  chassisGroup.add(frontNose);

  // Bumper belakang putih
  const rearEnd = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.40, 0.48), pearlWhite);
  rearEnd.position.set(0, 0.58, -1.38);
  rearEnd.castShadow = true;
  chassisGroup.add(rearEnd);

  // Grille sensor ultrasonik & LED lightbar depan
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.20, 0.06), darkMetal);
  grille.position.set(0, 0.46, 1.64);
  chassisGroup.add(grille);

  const ledFront = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.065, 0.05), cyanGlow);
  ledFront.position.set(0, 0.68, 1.64);
  chassisGroup.add(ledFront);

  for (const sx of [-0.54, 0.54]) {
    const fog = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.05), warmGlow);
    fog.position.set(sx, 0.46, 1.645);
    chassisGroup.add(fog);
  }

  const ledRear = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.075, 0.05), redGlow);
  ledRear.position.set(0, 0.62, -1.62);
  chassisGroup.add(ledRear);

  // 4 Roda dengan velg alloy + animasi putar
  const wheels = [];
  const tireGeo = new THREE.CylinderGeometry(0.30, 0.30, 0.22, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.235, 16);
  rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.24, 0.26, 0.045);

  for (const [wx, wz] of [[-0.80, 0.96], [0.80, 0.96], [-0.80, -0.96], [0.80, -0.96]]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.30, wz);
    const tire = new THREE.Mesh(tireGeo, rubber);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, alloy);
    const s1 = new THREE.Mesh(spokeGeo, itsNavy);
    const s2 = new THREE.Mesh(spokeGeo, itsNavy);
    s2.rotation.x = Math.PI / 2;
    wg.add(tire, rim, s1, s2);
    chassisGroup.add(wg);
    wheels.push(wg);
  }
  root.add(chassisGroup);

  // ------------------------------------------------------------------
  // PART 2: KABIN PENUMPANG & KURSI 3D (merah terisi vs hijau kosong!)
  // ------------------------------------------------------------------
  const cabinGroup = new THREE.Group();
  const floorDeck = new THREE.Mesh(new THREE.BoxGeometry(1.40, 0.06, 2.24), darkMetal);
  floorDeck.position.set(0, 0.54, -0.02);
  cabinGroup.add(floorDeck);

  // 12 kursi individual (4 baris × 3 kursi) untuk visualisasi okupansi 3D yang dramatis!
  const occMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.1 });
  const freeMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.4, metalness: 0.1 });
  const occupiedIndices = new Set([0, 1, 3, 4, 6, 7, 9]); // 7 terisi, 5 kosong
  const seatMeshes = [];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      const isOcc = occupiedIndices.has(idx);
      const seat = new THREE.Group();
      const mat = (isOcc ? occMat : freeMat).clone();

      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.32), mat);
      cushion.position.y = 0.72;
      cushion.castShadow = true;
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.08), mat);
      backrest.position.set(0, 0.90, -0.14);
      backrest.castShadow = true;
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.08), darkMetal);
      headrest.position.set(0, 1.10, -0.14);

      const xPos = c === 0 ? -0.46 : c === 1 ? -0.06 : 0.44; // 2+1 dengan lorong
      const zPos = 0.76 - r * 0.54;
      seat.position.set(xPos, 0, zPos);
      seat.add(cushion, backrest, headrest);
      cabinGroup.add(seat);
      seatMeshes.push({ seat, basePos: seat.position.clone(), isOcc });
    }
  }
  root.add(cabinGroup);

  // ------------------------------------------------------------------
  // PART 3: KACA DEPAN PANORAMIK & PILAR KANOPI TERBUKA
  // ------------------------------------------------------------------
  const frameGroup = new THREE.Group();
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.86, 0.06), glassMat);
  windshield.position.set(0, 1.18, 1.18);
  windshield.rotation.x = -0.32;
  frameGroup.add(windshield);

  const pillarGeo = new THREE.BoxGeometry(0.075, 0.98, 0.075);
  for (const [px, pz] of [[-0.68, 1.00], [0.68, 1.00], [-0.68, -0.02], [0.68, -0.02], [-0.68, -1.18], [0.68, -1.18]]) {
    const p = new THREE.Mesh(pillarGeo, darkMetal);
    p.position.set(px, 1.08, pz);
    p.castShadow = true;
    frameGroup.add(p);
  }
  root.add(frameGroup);

  // ------------------------------------------------------------------
  // PART 4: ATAP KANOPI + MODUL AI CAMERA OKUPANSI (melayang ke atas!)
  // ------------------------------------------------------------------
  const roofGroup = new THREE.Group();
  const roofMain = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.13, 2.54), pearlWhite);
  roofMain.position.set(0, 1.60, -0.08);
  roofMain.castShadow = true;
  roofGroup.add(roofMain);

  const roofAccent = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.045, 0.55), itsBlue);
  roofAccent.position.set(0, 1.61, 0.92);
  roofGroup.add(roofAccent);

  // Modul Raspberry Pi AI Camera interior (terpasang di bawah atap depan menghadap kursi)
  const aiCamHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.20), darkMetal);
  aiCamHousing.position.set(0, 1.50, 0.86);
  const aiLens = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.06, 16), cyanGlow);
  aiLens.rotation.x = Math.PI / 2.5;
  aiLens.position.set(0, 1.46, 0.78);
  roofGroup.add(aiCamHousing, aiLens);

  // Kerucut scan AI Camera (menyala saat babak AI & Exploded!)
  const scanConeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const scanCone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.15, 24, 1, true), scanConeMat);
  scanCone.position.set(0, 0.94, 0.35);
  scanCone.rotation.x = -0.35;
  roofGroup.add(scanCone);
  root.add(roofGroup);

  // ------------------------------------------------------------------
  // PART 5: SENSOR LIDAR 360° + ANTENA GPS RTK & ESP32 (paling atas!)
  // ------------------------------------------------------------------
  const sensorGroup = new THREE.Group();
  const sensorRack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.74), darkMetal);
  sensorRack.position.set(0, 1.70, 0.35);
  sensorGroup.add(sensorRack);

  const lidarTurret = new THREE.Group();
  lidarTurret.position.set(0, 1.84, 0.42);
  const lidarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.22, 0.20, 24), darkMetal);
  const lidarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.065, 24), cyanGlow);
  const lidarCap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.20, 0.03, 24), itsGold);
  lidarCap.position.y = 0.11;
  lidarTurret.add(lidarBody, lidarRing, lidarCap);
  sensorGroup.add(lidarTurret);

  // Twin GPS RTK Antennas
  for (const ax of [-0.34, 0.34]) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.26, 10), pearlWhite);
    mast.position.set(ax, 1.82, 0.08);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), itsGold);
    dome.position.set(ax, 1.96, 0.08);
    sensorGroup.add(mast, dome);
  }
  root.add(sensorGroup);

  // ------------------------------------------------------------------
  // GELOMBANG RADAR AI & CINCIN SINYAL GPS HOLOGRAFIK
  // ------------------------------------------------------------------
  const wavesGroup = new THREE.Group();
  const radarRings = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i === 0 ? 0x38bdf8 : i === 1 ? 0x60a5fa : 0xf59e0b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9 + i * 0.55, 0.96 + i * 0.55, 48), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 1.85;
    wavesGroup.add(ring);
    radarRings.push({ ring, mat, idx: i });
  }
  root.add(wavesGroup);

  return {
    root,
    parts: { chassisGroup, cabinGroup, frameGroup, roofGroup, sensorGroup, lidarTurret, wheels, seatMeshes, scanConeMat, radarRings }
  };
}

// Bangun lintasan miniatur 3D Blueprint Kampus ITS Sukolilo (6 Halte Resmi) untuk Act 4!
function buildITSBlueprintStage() {
  const group = new THREE.Group();
  group.visible = false;

  // Grid teknis blueprint bergaya studio (terinspirasi cutting-mat / blueprint di video referensi)
  const grid = new THREE.GridHelper(22, 34, 0x0ea5e9, 0x1e3a5f);
  grid.position.y = -0.02;
  grid.material.transparent = true;
  grid.material.opacity = 0;
  group.add(grid);

  // Kurva rute 6 halte ITS versi miniatur proporsional
  const routePts = [
    new THREE.Vector3(-1.4, 0.04, 4.2),  // H1 Asrama Mahasiswa ITS
    new THREE.Vector3(-0.6, 0.04, 1.8),
    new THREE.Vector3(-1.1, 0.04, -0.5), // H2 Masjid Manarul Ilmi
    new THREE.Vector3(-2.6, 0.04, -2.5), // H3 Bundaran Gerbang ITS
    new THREE.Vector3(-1.9, 0.04, -3.3),
    new THREE.Vector3(-0.3, 0.04, -2.1), // H4 Teknik Lingkungan
    new THREE.Vector3(1.5, 0.04, -0.9),  // H5 Gedung Rektorat ITS
    new THREE.Vector3(0.4, 0.04, 1.4),   // H6 Kantin Pusat ITS
    new THREE.Vector3(-0.4, 0.04, 3.2)
  ];
  const curve = new THREE.CatmullRomCurve3(routePts, true, 'centripetal', 0.35);

  const tubeGeo = new THREE.TubeGeometry(curve, 140, 0.14, 8, true);
  tubeGeo.scale(1, 0.25, 1);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0
  });
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  group.add(tube);

  // 6 Marker pilar halte bercahaya + siluet gedung ITS
  const stopPositions = [0.0, 0.22, 0.38, 0.54, 0.69, 0.84];
  const stopOrbs = [];
  const buildingMeshes = [];
  const bMat = new THREE.MeshStandardMaterial({
    color: 0x1e40af,
    emissive: 0x0f2942,
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0,
    roughness: 0.35
  });

  stopPositions.forEach((t, idx) => {
    const p = curve.getPointAt(t);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 20), orbMat);
    ring.position.set(p.x, 0.06, p.z);
    group.add(ring);
    stopOrbs.push({ mesh: ring, mat: orbMat, t, idx });

    // Gedung miniatur ikonik di sebelah setiap halte
    const h = idx === 4 ? 1.25 : idx === 1 ? 0.75 : 0.62;
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.85, h, 0.75), bMat);
    const outX = p.x * 1.32 + (idx === 4 ? 0.5 : 0);
    const outZ = p.z * 1.22;
    b.position.set(outX, h / 2, outZ);
    group.add(b);
    buildingMeshes.push(b);
  });

  return { group, grid, curve, tubeMat, stopOrbs, bMat };
}

export default function HomeShowcase3D({ progressRef, onActiveStop }) {
  const mountRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x07111f);
    scene.background = bgColor;
    scene.fog = new THREE.Fog(0x07111f, 14, 34);

    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(4.2, 2.3, 5.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);

    // Pencahayaan sinematik dramatis (Rim light emas + key light dingin + fill biru ITS)
    const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0f172a, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
    keyLight.position.set(7, 10, 8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    scene.add(keyLight);

    const goldRim = new THREE.PointLight(0xf59e0b, 14, 18);
    goldRim.position.set(-5.2, 3.8, -3.5);
    scene.add(goldRim);

    const cyanRim = new THREE.PointLight(0x38bdf8, 12, 18);
    cyanRim.position.set(5.2, 2.5, -4.0);
    scene.add(cyanRim);

    // Pedestal studio reflektif halus untuk Hero & Exploded View
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x0c1b30,
      roughness: 0.32,
      metalness: 0.55,
      transparent: true,
      opacity: 0.95
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.12, 48), pedestalMat);
    pedestal.position.y = -0.06;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const pedestalRingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 });
    const pedestalRing = new THREE.Mesh(new THREE.RingGeometry(3.38, 3.45, 64), pedestalRingMat);
    pedestalRing.rotation.x = -Math.PI / 2;
    pedestalRing.position.y = 0.01;
    scene.add(pedestalRing);

    // Partikel bintang/data halus mengambang di latar studio
    const partCount = 90;
    const partPos = new Float32Array(partCount * 3);
    for (let i = 0; i < partCount; i++) {
      partPos[i * 3] = (Math.random() - 0.5) * 22;
      partPos[i * 3 + 1] = Math.random() * 8 - 0.5;
      partPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
    }
    const partGeo = new THREE.BufferGeometry();
    partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3));
    const partMat = new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.06, transparent: true, opacity: 0.45 });
    const particles = new THREE.Points(partGeo, partMat);
    scene.add(particles);

    // Model 3D i-Car ITS & panggung Blueprint 6 Halte ITS
    const icar = buildDetailedICarITS();
    scene.add(icar.root);

    const blueprint = buildITSBlueprintStage();
    scene.add(blueprint.group);

    // Mouse parallax halus
    const onMouseMove = e => {
      mouseRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });

    const ro = new ResizeObserver(() => {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    // Warna mood tiap babak (0 = Hero Obsidian, 1 = AI/IoT Deep Indigo, 2 = Exploded Tech, 3 = ITS Blueprint, 4 = Terang Sustainability!)
    const colObsidian = new THREE.Color(0x07111f);
    const colIndigo = new THREE.Color(0x0c1732);
    const colBlueprint = new THREE.Color(0x071d33);
    const colDaylight = new THREE.Color(0xf4f7fb);
    const curBg = new THREE.Color();

    let smoothP = 0;
    let rafId = 0;
    let lastTime = performance.now();
    let lastStopIdx = -1;

    const animate = now => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Damping mulus pada progress scroll [0..1]
      const targetP = clamp(progressRef.current ?? 0, 0, 1);
      smoothP += (targetP - smoothP) * (1 - Math.exp(-8.5 * dt));

      const p = smoothP;
      const { chassisGroup, cabinGroup, frameGroup, roofGroup, sensorGroup, lidarTurret, wheels, seatMeshes, scanConeMat, radarRings } = icar.parts;

      // Putaran LiDAR selalu aktif (ciri khas otonom i-Car ITS)
      lidarTurret.rotation.y = now * 0.0038;
      particles.rotation.y = now * 0.00018;

      // ================================================================
      // 1. TRANSISI WARNA LATAR & MOOD PENCAHAYAAN ANTAR BABAK
      // ================================================================
      const act2 = smoothstep(0.14, 0.24, p);
      const act4 = smoothstep(0.56, 0.68, p);
      const act5 = smoothstep(0.84, 0.96, p);

      curBg.copy(colObsidian).lerp(colIndigo, act2).lerp(colBlueprint, act4).lerp(colDaylight, act5);
      scene.background.copy(curBg);
      scene.fog.color.copy(curBg);
      hemi.intensity = lerp(0.95, 1.45, act5);
      partMat.opacity = lerp(0.45, 0.0, act5);

      // ================================================================
      // 2. ANIMASI EXPLODED VIEW (BABAK 3: p ∈ [0.30 .. 0.58])
      // ================================================================
      const explodeIn = smoothstep(0.28, 0.40, p);
      const explodeOut = 1 - smoothstep(0.52, 0.62, p);
      const explode = explodeIn * explodeOut;

      sensorGroup.position.y = explode * 1.45;
      roofGroup.position.y = explode * 0.82;
      frameGroup.position.y = explode * 0.34;
      cabinGroup.position.x = explode * 0.48;
      cabinGroup.position.y = explode * 0.14;
      chassisGroup.position.y = -explode * 0.42;

      // Kursi 3D menyebar halus saat exploded agar merah (terisi) vs hijau (kosong) super dramatis!
      seatMeshes.forEach(({ seat, basePos }, i) => {
        const spreadX = (basePos.x) * (1 + explode * 0.24);
        const spreadZ = (basePos.z) * (1 + explode * 0.14);
        const bob = explode * 0.06 * Math.sin(now * 0.003 + i * 0.6);
        seat.position.set(spreadX, bob, spreadZ);
      });

      // Kerucut scan AI Camera menyala di Babak 2 (AI/IoT) & Babak 3 (Exploded)
      const aiActive = smoothstep(0.14, 0.24, p) * (1 - smoothstep(0.54, 0.62, p));
      scanConeMat.opacity = aiActive * (0.14 + 0.06 * Math.sin(now * 0.006));

      // Gelombang radar GPS/LiDAR memancar di Babak 2 & 3
      radarRings.forEach(({ ring, mat, idx }) => {
        const waveT = ((now * 0.00055) + idx * 0.33) % 1;
        const sc = 0.4 + waveT * 2.1;
        ring.scale.setScalar(sc);
        mat.opacity = aiActive * (1 - waveT) * 0.55;
      });

      // ================================================================
      // 3. TRANSISI KE LINTASAN BLUEPRINT 6 HALTE ITS (BABAK 4: p ∈ [0.58 .. 0.90])
      // ================================================================
      const trackFade = smoothstep(0.58, 0.68, p) * (1 - smoothstep(0.88, 0.98, p));
      blueprint.group.visible = trackFade > 0.01;
      blueprint.grid.material.opacity = trackFade * 0.55;
      blueprint.tubeMat.opacity = trackFade * 0.92;
      blueprint.bMat.opacity = trackFade * 0.72;
      blueprint.stopOrbs.forEach(o => { o.mat.opacity = trackFade * 0.95; });

      // Pedestal studio memudar saat lintasan ITS muncul
      const pedFade = 1 - smoothstep(0.56, 0.66, p);
      pedestal.visible = pedFade > 0.02;
      pedestalRing.visible = pedFade > 0.02;
      pedestalMat.opacity = pedFade * 0.95;
      pedestalRingMat.opacity = pedFade * 0.45;

      // Posisi & skala mobil: di pedestal (Babak 1–3) → melaju di rute 6 Halte ITS (Babak 4!)
      const driveBlend = smoothstep(0.60, 0.69, p);
      const driveT = clamp((p - 0.64) / 0.24, 0, 1);

      if (driveBlend > 0.01) {
        const pt = blueprint.curve.getPointAt(driveT % 1);
        const tan = blueprint.curve.getTangentAt(driveT % 1);
        const trackYaw = Math.atan2(tan.x, tan.z);

        const heroYaw = 0.65 + p * Math.PI * 2.1 + now * 0.00018;
        icar.root.position.set(lerp(0, pt.x, driveBlend), lerp(0, 0.02, driveBlend), lerp(0, pt.z, driveBlend));
        icar.root.scale.setScalar(lerp(1.0, 0.48, driveBlend));
        icar.root.rotation.y = lerp(heroYaw, trackYaw, driveBlend);

        // Putar roda sesuai laju mobil di lintasan ITS
        wheels.forEach(w => { w.rotation.x = driveT * 36; });

        // Sorot halte terdekat yang sedang dilalui mobil
        const activeIdx = Math.min(5, Math.floor(driveT * 6));
        if (activeIdx !== lastStopIdx) {
          lastStopIdx = activeIdx;
          onActiveStop?.(activeIdx);
        }
        blueprint.stopOrbs.forEach(o => {
          const isCur = o.idx === activeIdx;
          o.mesh.scale.setScalar(isCur ? 1.45 + 0.15 * Math.sin(now * 0.008) : 1.0);
        });
      } else {
        icar.root.position.set(0, 0, 0);
        icar.root.scale.setScalar(1.0);
        // Rotasi dramatis mengikuti scroll + idle breathing super halus
        icar.root.rotation.y = 0.55 + p * Math.PI * 2.3 + now * 0.00022;
        wheels.forEach(w => { w.rotation.x = p * 10; });
      }

      // ================================================================
      // 4. KOREOGRAFI KAMERA SINEMATIK ANTAR BABAK + PARALLAX MOUSE
      // ================================================================
      const mx = mouseRef.current.x * 0.35;
      const my = mouseRef.current.y * 0.2;

      // Keyframe kamera [posX, posY, posZ, lookX, lookY, lookZ]
      let camX, camY, camZ, lookX, lookY, lookZ;
      if (p < 0.28) {
        // Babak 1 (Hero) → Babak 2 (AI/IoT orbit dekat atap sensor)
        const t = smoothstep(0.0, 0.28, p);
        camX = lerp(4.3, -3.4, t);
        camY = lerp(2.0, 2.75, t);
        camZ = lerp(5.1, 4.4, t);
        lookX = lerp(0, 0.2, t);
        lookY = lerp(0.9, 1.35, t);
        lookZ = 0;
      } else if (p < 0.58) {
        // Babak 3 (Exploded View: jarak sedikit melebar agar seluruh layer terpecah terlihat utuh!)
        const t = smoothstep(0.28, 0.44, p);
        camX = lerp(-3.4, 4.9, t);
        camY = lerp(2.75, 2.65, t);
        camZ = lerp(4.4, 5.8, t);
        lookX = lerp(0.2, -0.35, t);
        lookY = lerp(1.35, 1.25, t);
        lookZ = 0;
      } else if (p < 0.88) {
        // Babak 4 (Blueprint 6 Halte ITS: kamera miring 3D mengikuti mobil melaju di kampus!)
        const t = smoothstep(0.58, 0.70, p);
        const carP = icar.root.position;
        camX = lerp(4.9, carP.x + 5.2, t);
        camY = lerp(2.65, 5.4, t);
        camZ = lerp(5.8, carP.z + 6.4, t);
        lookX = lerp(-0.35, carP.x, t);
        lookY = lerp(1.25, 0.3, t);
        lookZ = lerp(0, carP.z, t);
      } else {
        // Babak 5 (Transisi keluar elegan ke bagian Terang / Sustainability)
        const t = smoothstep(0.88, 1.0, p);
        camX = lerp(5.2, 6.2, t);
        camY = lerp(5.4, 7.6, t);
        camZ = lerp(6.4, 9.2, t);
        lookX = 0;
        lookY = 0.2;
        lookZ = 0;
      }

      camera.position.set(camX + mx, camY - my, camZ);
      camera.lookAt(lookX, lookY, lookZ);

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      ro.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [progressRef, onActiveStop]);

  return <div ref={mountRef} className="home-3d-canvas" aria-hidden="true" />;
}
