import { DatabaseSync } from 'node:sqlite';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export const uid = () => randomUUID();
export const iso = (n = Date.now()) => new Date(n).toISOString();
export const digest = s => createHash('sha256').update(s).digest('hex');
export function passwordHash(password) { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`; }
export function passwordMatches(password, hash) { if (!hash) return false; const [salt, hex] = hash.split(':'); const expected = Buffer.from(hex, 'hex'); const got = scryptSync(password, salt, 64); return expected.length === got.length && timingSafeEqual(got, expected); }
export class AppError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }
export const must = (condition, message, status = 400) => { if (!condition) throw new AppError(message, status); };
export const text = (v, name, max = 150) => { must(typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max, `${name} wajib diisi (maksimal ${max} karakter).`); return v.trim(); };
export const integer = (v, name, min, max) => { must(Number.isInteger(Number(v)) && v !== '' && v !== null && Number(v) >= min && Number(v) <= max, `${name} harus ${min} sampai ${max}.`); return Number(v); };
export const distance = (a,b) => { const r = Math.PI/180, x=(b[0]-a[0])*r*Math.cos((a[1]+b[1])*r/2), y=(b[1]-a[1])*r; return Math.hypot(x,y)*6371000; };
export function pathInfo(points) { const lengths=[0]; for(let i=1;i<points.length;i++) lengths.push(lengths.at(-1)+distance(points[i-1],points[i])); return { lengths,total:lengths.at(-1)||1 }; }
export function pointOnPath(points, fraction) { const {lengths,total}=pathInfo(points), target=Math.max(0,Math.min(1,fraction))*total; let i=1; while(i<lengths.length-1&&lengths[i]<target)i++; const t=(target-lengths[i-1])/(lengths[i]-lengths[i-1]||1); return [points[i-1][0]+(points[i][0]-points[i-1][0])*t, points[i-1][1]+(points[i][1]-points[i-1][1])*t]; }
export function progressOnPath(points, point) { const {lengths,total}=pathInfo(points); let best=Infinity, result=0; for(let i=1;i<points.length;i++){ const a=points[i-1],b=points[i],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((point[0]-a[0])*dx+(point[1]-a[1])*dy)/(dx*dx+dy*dy||1))),p=[a[0]+t*dx,a[1]+t*dy],d=distance(p,point); if(d<best){best=d;result=(lengths[i-1]+t*(lengths[i]-lengths[i-1]))/total;}} return result; }

export function headingBetween(a, b) {
  const rad = Math.PI / 180;
  const dLon = (b[0] - a[0]) * rad;
  const lat1 = a[1] * rad, lat2 = b[1] * rad;
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
}

// Rute resmi i-Car ITS (132 titik jalan riil hasil snap OSRM/OpenStreetMap Kampus ITS Sukolilo, ~3.22 km)
const ITS_OFFICIAL_LOOP_PATH = [
  [112.79253,-7.289062],[112.792971,-7.287957],[112.793126,-7.287564],[112.793565,-7.286423],
  [112.793541,-7.28635],[112.793484,-7.286075],[112.793461,-7.285882],[112.79342,-7.285589],
  [112.79338,-7.285189],[112.793278,-7.284587],[112.793222,-7.284175],[112.793112,-7.283365],
  [112.793072,-7.283325],[112.792371,-7.283228],[112.792299,-7.283185],[112.792247,-7.283111],
  [112.792225,-7.283041],[112.792448,-7.28195],[112.792514,-7.281624],[112.792538,-7.281527],
  [112.791154,-7.280064],[112.791052,-7.279958],[112.790894,-7.279796],[112.790668,-7.279564],
  [112.790532,-7.279615],[112.790377,-7.279604],[112.790282,-7.279559],[112.790159,-7.27947],
  [112.790016,-7.279446],[112.789806,-7.279467],[112.789754,-7.279395],[112.789776,-7.279302],
  [112.789938,-7.27928],[112.790056,-7.279252],[112.790134,-7.279188],[112.79023,-7.279024],
  [112.790322,-7.278957],[112.79045,-7.278924],[112.790567,-7.278931],[112.790642,-7.27896],
  [112.790719,-7.279014],[112.790777,-7.279083],[112.790821,-7.279188],[112.790831,-7.279282],
  [112.790814,-7.279376],[112.790743,-7.2795],[112.79096,-7.27974],[112.791092,-7.27988],
  [112.791186,-7.279984],[112.791388,-7.279993],[112.791906,-7.280037],[112.792031,-7.280141],
  [112.792391,-7.280529],[112.792785,-7.280935],[112.792613,-7.281512],[112.792653,-7.281538],
  [112.793391,-7.28155],[112.793647,-7.281849],[112.793767,-7.281738],[112.794021,-7.281503],
  [112.794172,-7.281368],[112.794271,-7.281492],[112.794484,-7.28174],[112.794517,-7.281798],
  [112.794524,-7.281853],[112.794474,-7.281928],[112.794348,-7.282051],[112.794217,-7.282179],
  [112.794057,-7.282305],[112.793348,-7.282941],[112.793223,-7.283076],[112.793198,-7.283228],
  [112.793229,-7.28329],[112.793372,-7.284451],[112.793467,-7.285164],[112.793552,-7.285856],
  [112.793607,-7.286233],[112.793659,-7.286297],[112.793698,-7.286376],[112.793663,-7.286432],
  [112.793226,-7.287607],[112.792415,-7.289675],[112.792308,-7.289639],[112.792501,-7.289145],
  [112.79253,-7.289062]
];

const ITS_ROBOTIKA_PATH = [
  [112.79253,-7.289062],[112.793372,-7.284451],[112.794517,-7.281798],
  [112.79595,-7.28020],[112.79745,-7.27731],[112.79490,-7.27885],
  [112.792391,-7.280529],[112.793372,-7.284451],[112.79253,-7.289062]
];

export function createStore(file, shouldSeed = true) {
 mkdirSync(dirname(file), {recursive:true}); const db = new DatabaseSync(file);
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const all=(sql,...p)=>db.prepare(sql).all(...p), get=(sql,...p)=>db.prepare(sql).get(...p), run=(sql,...p)=>db.prepare(sql).run(...p);
 const insert=(table,data)=> { const keys=Object.keys(data); return run(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')})`,...Object.values(data)); };
 const transaction=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r;}catch(e){db.exec('ROLLBACK');throw e;}};
 const setting=(key,fallback)=>{const r=get('SELECT value FROM app_settings WHERE key=?',key);return r?JSON.parse(r.value):fallback;};
 const setSetting=(key,value)=>run('INSERT INTO app_settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',key,JSON.stringify(value));
 const versionStops=id=>all('SELECT * FROM route_stops WHERE route_version_id=? ORDER BY stop_sequence',id);
 const versionData=id=>{const v=get('SELECT * FROM route_versions WHERE route_version_id=?',id);return v?{...v,path:JSON.parse(v.path_geojson).coordinates,stops:versionStops(id)}:null;};
 const vehicle=id=>get('SELECT * FROM vehicles WHERE vehicle_id=?',id);
 const currentTrip=id=>get("SELECT * FROM trips WHERE vehicle_id=? AND status='in_progress'",id);
 function makeVersion(route, stops, status='draft', number=1, customPath=null) {
  must(stops.length>=2,'Pilih paling sedikit dua halte.');
  const path=customPath&&customPath.length>=2?customPath:stops.map(s=>[s.longitude,s.latitude]);
  const {lengths,total}=pathInfo(path), id=uid();
  insert('route_versions',{route_version_id:id,campus_id:route.campus_id,route_id:route.route_id,version_number:number,status,is_loop:1,path_geojson:JSON.stringify({type:'LineString',coordinates:path}),published_at:status==='published'?iso():null,created_at:iso()});
  let searchFrom=0;
  const stopDistances=stops.map((s,i)=>{
   if(i===0)return 0;
   if(i===stops.length-1&&s.stop_id===stops[0].stop_id)return total;
   if(!customPath)return lengths[i]??total;
   let bestIdx=searchFrom,bestDist=Infinity;
   for(let j=searchFrom;j<path.length;j++){const d=distance(path[j],[s.longitude,s.latitude]);if(d<bestDist){bestDist=d;bestIdx=j;}}
   searchFrom=bestIdx;
   return lengths[bestIdx];
  });
  stops.forEach((s,i)=>insert('route_stops',{route_stop_id:uid(),campus_id:route.campus_id,route_version_id:id,stop_id:s.stop_id,stop_sequence:i+1,stop_name_snapshot:s.stop_name,latitude_snapshot:s.latitude,longitude_snapshot:s.longitude,distance_from_start_m:stopDistances[i],expected_seconds_from_previous:i?Math.round(1080/(stops.length-1)):0}));
  return id;
 }
 function makeTrip(v, version, mode='simulation', actor=null, started=iso(), status='in_progress') {
  const id=uid(); insert('trips',{trip_id:id,campus_id:v.campus_id,vehicle_id:v.vehicle_id,route_version_id:version.route_version_id,capacity_snapshot:v.capacity_passengers,data_mode:mode,status,start_trigger:actor?'manual':'simulator',created_by_user_id:actor,planned_start_at:started,started_at:started,ended_at:null,created_at:iso()});
  version.stops.forEach((s,i)=>insert('trip_stops',{trip_stop_id:uid(),campus_id:v.campus_id,trip_id:id,route_version_id:version.route_version_id,route_stop_id:s.route_stop_id,status:i===0?'departed':'pending',arrived_at:i===0?started:null,departed_at:i===0?started:null,event_source:'simulator'})); return get('SELECT * FROM trips WHERE trip_id=?',id);
 }
 function addDevice(v,kind,mode='simulation',installedAt=iso()) {
  const key=randomBytes(24).toString('hex'), device_id=uid();
  insert('devices',{device_id,device_uid:`${mode==='simulation'?'SIM':'DEV'}-${kind==='gps'?'GPS':'OCC'}-${v.vehicle_code}-${device_id.slice(0,4).toUpperCase()}`,device_kind:kind,source_mode:mode,credential_digest:digest(key),firmware_version:mode==='simulation'?'simulator-1.0':'external-1.0',last_seen_at:null,is_active:1,created_at:iso()});
  insert('device_installations',{installation_id:uid(),campus_id:v.campus_id,vehicle_id:v.vehicle_id,device_id,device_kind:kind,installed_at:installedAt,removed_at:null}); return {device_id,api_key:key};
 }
 // Shared ingestion path: both simulator and future device requests use this validation.
 function ingest(deviceId,payload,{allowHistorical=false}={}) {
  const d=get('SELECT * FROM devices WHERE device_id=? AND is_active=1',deviceId); must(d,'Perangkat tidak aktif.',401);
  const ts=Date.parse(payload.recorded_at); must(Number.isFinite(ts),'recorded_at harus berupa waktu ISO yang valid.');
  if(!allowHistorical)must(ts<=Date.now()+30000&&ts>=Date.now()-86400000,'Waktu pengukuran di luar toleransi 24 jam / 30 detik.');
  const recorded=iso(ts), received=allowHistorical?recorded:iso();
  const inst=get('SELECT * FROM device_installations WHERE device_id=? AND installed_at<=? AND (removed_at IS NULL OR removed_at>?)',deviceId,recorded,recorded); must(inst,'Tidak ada pemasangan perangkat pada waktu pengukuran.');
  const trip=get("SELECT * FROM trips WHERE vehicle_id=? AND started_at<=? AND (ended_at IS NULL OR ended_at>=?) AND status IN('in_progress','completed') ORDER BY started_at DESC LIMIT 1",inst.vehicle_id,recorded,recorded);
  if(trip)must(trip.data_mode===d.source_mode,'Mode sumber dan perjalanan berbeda.');
  const id=payload.event_id; must(typeof id==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(id),'event_id wajib unik dan stabil saat retry.');
  const common={campus_id:inst.campus_id,vehicle_id:inst.vehicle_id,installation_id:inst.installation_id,trip_id:trip?.trip_id??null,recorded_at:recorded,received_at:received};
  let table,pk,data;
  if(d.device_kind==='gps') {
   const latitude=Number(payload.latitude),longitude=Number(payload.longitude);must(payload.latitude!=null&&payload.longitude!=null&&Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180,'Koordinat GPS tidak valid.');
   const optional=(key,min,max)=>{const v=payload[key];if(v==null)return null;must(Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max,`${key} tidak valid.`);return Number(v);};
   table='gps_readings';pk='gps_reading_id';data={[pk]:id,...common,latitude,longitude,speed_mps:optional('speed_mps',0,100),heading_deg:optional('heading_deg',0,359.999),accuracy_m:optional('accuracy_m',0,100000),quality_status:payload.accuracy_m>100?'suspect':'valid'};
  } else {
   const count=integer(payload.raw_count,'Jumlah penumpang',0,1000), cap=trip?.capacity_snapshot??vehicle(inst.vehicle_id).capacity_passengers;
   table='occupancy_readings';pk='occupancy_reading_id';data={[pk]:id,...common,raw_count:count,passenger_count:count<=cap?count:null,quality_status:count<=cap?'valid':'suspect',model_version:String(payload.model_version??'external-v1').slice(0,50),manual_reference_count:null,checked_by_user_id:null,checked_at:null};
  }
  const prior=get(`SELECT * FROM ${table} WHERE ${pk}=?`,id);
  if(prior){must(Object.entries(data).every(([k,v])=>k==='received_at'||prior[k]===v),'event_id sudah digunakan dengan isi berbeda.',409);return {id,duplicate:true};}
  insert(table,data);run('UPDATE devices SET last_seen_at=CASE WHEN last_seen_at IS NULL OR last_seen_at<? THEN ? ELSE last_seen_at END WHERE device_id=?',received,received,deviceId);return {id,duplicate:false};
 }
 function seed() {
  const verNum = setting('schema_version', 0);
  const existingCampus = get('SELECT campus_id FROM campuses LIMIT 1');
  if (existingCampus) {
   // Upgrade legacy v1/v2 seed to v3 exact OSRM road-snapped ITS route
   const legacyRoute = verNum < 3 && get("SELECT route_id FROM routes WHERE route_code IN ('SIM-A','ICAR-R1') LIMIT 1");
   const campusCount = get('SELECT count(*) n FROM campuses').n;
   if (!legacyRoute || campusCount > 1) return;
   db.exec('PRAGMA foreign_keys = OFF; DELETE FROM eta_predictions; DELETE FROM occupancy_readings; DELETE FROM gps_readings; DELETE FROM trip_stops; DELETE FROM trips; DELETE FROM device_installations; DELETE FROM devices; DELETE FROM sim_vehicle_state; DELETE FROM vehicles; DELETE FROM route_stops; DELETE FROM route_versions; DELETE FROM routes; DELETE FROM stops; DELETE FROM campus_memberships; DELETE FROM sessions; DELETE FROM users; DELETE FROM campuses; DELETE FROM app_settings; PRAGMA foreign_keys = ON;');
  }
  transaction(()=>{
   const campus_id='campus-its-sukolilo';insert('campuses',{campus_id,campus_code:'ITS',campus_name:'Institut Teknologi Sepuluh Nopember',timezone:'Asia/Jakarta',is_active:1,created_at:iso()});
   const hash=passwordHash('ICarDemo2026!');
   for(const [name,email,role,platform] of [['Admin ITS','admin@icar.local','campus_admin',0],['Petugas Armada','operator@icar.local','operator',0],['Analis Operasional','analis@icar.local','analyst',0],['Admin Platform','platform@icar.local','campus_admin',1]]){const user_id=uid();insert('users',{user_id,full_name:name,email,password_hash:hash,is_platform_admin:platform,is_active:1,created_at:iso()});insert('campus_memberships',{campus_id,user_id,role,is_active:1,created_at:iso()});}
   // 6 Halte Resmi i-Car ITS (koordinat ter-snap tepat ke jalan asli OpenStreetMap/OSRM)
   const points=[
    ['H1','Asrama Mahasiswa ITS','Koridor Asrama & Gerbang Selatan ITS',112.79253,-7.289062],
    ['H2','Masjid Manarul Ilmi ITS','Jl. Raya ITS · Kawasan Pusat Ibadah',112.792448,-7.28195],
    ['H3','Pintu Keluar Gerbang ITS','Bundaran & Gerbang Utama ITS',112.79045,-7.278924],
    ['H4','Departemen Teknik Lingkungan','Main Spine ITS · Kawasan FTSPK',112.792391,-7.280529],
    ['H5','Gedung Rektorat ITS','Plaza Dr. Angka & Perpustakaan Pusat',112.794517,-7.281798],
    ['H6','Kantin Pusat ITS','Koridor Jl. Teknik Mesin · Zona KHAS',112.793372,-7.284451],
    ['H7','Gedung Robotika ITS','Koridor Timur Kampus · Rute Pengembangan',112.79745,-7.277314]
   ];
   const stops=points.map(([code,name,area,longitude,latitude])=>{const s={stop_id:uid(),campus_id,stop_code:code,stop_name:`${name} · ${area}`,latitude,longitude,is_active:1,created_at:iso()};insert('stops',s);return s;});
   const route={route_id:uid(),campus_id,route_code:'ICAR-R1',route_name:'Rute Utama i-Car ITS (6 Halte Resmi)',is_active:1,created_at:iso()};insert('routes',route);
   const versionId=makeVersion(route,[...stops.slice(0,6),stops[0]],'published',1,ITS_OFFICIAL_LOOP_PATH);
   const other={route_id:uid(),campus_id,route_code:'ICAR-R2',route_name:'Rute Pengembangan Robotika – Rektorat',is_active:1,created_at:iso()};insert('routes',other);
   makeVersion(other,[stops[0],stops[6],stops[3],stops[4],stops[5],stops[0]],'draft',1,ITS_ROBOTIKA_PATH);
   const ver=versionData(versionId), vehicles=[];
   const fleetNames=['i-Car 01 · Sukolilo','i-Car 02 · Manarul Ilmi','i-Car 03 · Rektorat','i-Car 04 · Keputih','i-Car 05 · Cadangan'];
   for(let n=1;n<=5;n++){const v={vehicle_id:uid(),campus_id,vehicle_code:`IC-0${n}`,vehicle_name:fleetNames[n-1],capacity_passengers:15,operational_condition:n===4?'maintenance':'available',default_route_id:route.route_id,created_at:iso()};insert('vehicles',v);vehicles.push(v);const installedAt=iso(Date.now()-172800000);addDevice(v,'gps','simulation',installedAt);addDevice(v,'occupancy','simulation',installedAt);insert('sim_vehicle_state',{vehicle_id:v.vehicle_id,progress:[.16,.54,.76,0,0][n-1],offline:n===3?1:0,forced_count:n===2?15:null,last_gps_at:null,last_occupancy_at:null});}
   const dayStart=new Date(iso(Date.now()-86400000).slice(0,10)+'T01:00:00.000Z').getTime();
   for(let i=0;i<8;i++){
    const v=vehicles[i%3], start=dayStart+i*25*60000, t=makeTrip(v,ver,'simulation',null,iso(start));
    const visits=all('SELECT * FROM trip_stops WHERE trip_id=? ORDER BY rowid',t.trip_id);
    const stepMs=Math.round(1080000/Math.max(1,visits.length-1));
    visits.forEach((p,k)=>run("UPDATE trip_stops SET status='departed',arrived_at=?,departed_at=? WHERE trip_stop_id=?",iso(start+k*stepMs),iso(start+k*stepMs),p.trip_stop_id));
    run("UPDATE trips SET status='completed',ended_at=? WHERE trip_id=?",iso(start+1080000),t.trip_id);
    const devices=all('SELECT d.*,i.installation_id FROM devices d JOIN device_installations i USING(device_id) WHERE i.vehicle_id=? AND i.removed_at IS NULL',v.vehicle_id);
    for(let k=1;k<=3;k++){const target=visits[k],actual=start+k*stepMs,recorded_at=iso(actual-180000),frac=Math.min(0.99,Math.max(0.01,(actual-180000-start)/1080000)),p=pointOnPath(ver.path,frac),g=uid();ingest(devices.find(d=>d.device_kind==='gps').device_id,{event_id:g,recorded_at,latitude:p[1],longitude:p[0],speed_mps:3},{allowHistorical:true});ingest(devices.find(d=>d.device_kind==='occupancy').device_id,{event_id:uid(),recorded_at,raw_count:[6,7,11,12,12,11,7,6][i],model_version:'seed-demo'},{allowHistorical:true});
     insert('eta_predictions',{eta_prediction_id:uid(),campus_id,trip_id:t.trip_id,trip_stop_id:target.trip_stop_id,gps_reading_id:g,generated_at:iso(actual-180000),predicted_arrival_at:iso(actual+(i%4)*60000),expires_at:iso(actual+300000),algorithm_version:'its-route-v2'});}
   }
   for(let i=0;i<3;i++){const v=vehicles[i],frac=[.16,.54,.76][i],start=Date.now()-(i===2?540000:Math.floor(frac*360000));const t=makeTrip(v,ver,'simulation',null,iso(start));const ds=all('SELECT d.* FROM devices d JOIN device_installations i USING(device_id) WHERE i.vehicle_id=? AND i.removed_at IS NULL',v.vehicle_id),p=pointOnPath(ver.path,frac),pAhead=pointOnPath(ver.path,(frac+0.005)%1),hdg=headingBetween(p,pAhead),recorded_at=iso(Date.now()-(i===2?420000:0));for(const d of ds)ingest(d.device_id,{event_id:uid(),recorded_at,latitude:p[1],longitude:p[0],speed_mps:3.2,heading_deg:hdg,raw_count:i===1?15:9,model_version:'icar-vision-v2'});}
   setSetting('simulation',{running:true,speed:3});setSetting('schema_version',3);
  });
 }
 if(shouldSeed)seed();
 return {db,all,get,run,insert,transaction,setting,setSetting,versionStops,versionData,vehicle,currentTrip,makeVersion,makeTrip,addDevice,ingest,close:()=>db.close()};
}
