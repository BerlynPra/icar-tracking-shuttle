import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createStore,uid,iso} from '../server/store.mjs';
import {createService} from '../server/service.mjs';

function fixture(t){
 const dir=mkdtempSync(path.join(tmpdir(),'icar-model-test-')),file=path.join(dir,'test.sqlite');
 const s=createStore(file),service=createService(s),campus=s.get('SELECT campus_id FROM campuses').campus_id;
 t.after(()=>{s.close();for(const suffix of ['','-wal','-shm'])rmSync(file+suffix,{force:true});rmdirSync(dir);});
 return {s,service,campus};
}

test('Basis data mengikuti 15 entitas ERD dan seed analisis dapat dihitung ulang',t=>{
 const {s,service,campus}=fixture(t);
 const tables=s.all("SELECT name FROM sqlite_master WHERE type='table'").map(x=>x.name);
 for(const name of ['campuses','users','campus_memberships','vehicles','routes','route_versions','stops','route_stops','devices','device_installations','trips','trip_stops','gps_readings','occupancy_readings','eta_predictions'])assert.ok(tables.includes(name),name);
 assert.deepEqual(s.all('PRAGMA foreign_key_check'),[]);
 const snap=service.snapshot(campus);assert.equal(snap.stats.total,5);assert.equal(snap.stats.running,3);assert.equal(snap.stats.maintenance,1);
 const a=service.analytics(campus,'yesterday');assert.equal(a.completed,8);assert.equal(a.mean_duration_min,18);assert.ok(Math.abs(a.mean_occupancy-60)<1e-9);assert.equal(a.predictions,24);assert.equal(a.mae_min,1.5);
});

test('Retry telemetri idempoten, isi yang berbeda ditolak, hitungan berlebih ditandai',t=>{
 const {s}=fixture(t),v=s.get("SELECT * FROM vehicles WHERE vehicle_code='IC-01'"),device=s.get("SELECT device_id FROM device_installations WHERE vehicle_id=? AND device_kind='occupancy' AND removed_at IS NULL",v.vehicle_id);
 const payload={event_id:uid(),recorded_at:iso(),raw_count:16};
 assert.equal(s.ingest(device.device_id,payload).duplicate,false);
 assert.equal(s.ingest(device.device_id,payload).duplicate,true);
 assert.throws(()=>s.ingest(device.device_id,{...payload,raw_count:9}),/isi berbeda/);
 const row=s.get('SELECT * FROM occupancy_readings WHERE occupancy_reading_id=?',payload.event_id);
 assert.equal(row.raw_count,16);assert.equal(row.passenger_count,null);assert.equal(row.quality_status,'suspect');
 assert.throws(()=>s.ingest(device.device_id,{...payload,event_id:uid(),raw_count:-1}),/Jumlah penumpang/);
 assert.throws(()=>s.ingest(device.device_id,{...payload,event_id:uid(),recorded_at:iso(Date.now()+120000)}),/toleransi/);
});

test('Data terlambat tidak menimpa posisi terbaru dan GPS buruk ditandai',t=>{
 const {s,service,campus}=fixture(t),v=s.get("SELECT * FROM vehicles WHERE vehicle_code='IC-01'"),device=s.get("SELECT device_id FROM device_installations WHERE vehicle_id=? AND device_kind='gps' AND removed_at IS NULL",v.vehicle_id);
 const now=Date.now();
 s.ingest(device.device_id,{event_id:uid(),recorded_at:iso(now),latitude:-7.28,longitude:112.79,accuracy_m:5});
 s.ingest(device.device_id,{event_id:uid(),recorded_at:iso(now-1000),latitude:-7.27,longitude:112.78,accuracy_m:5});
 assert.equal(service.snapshot(campus).vehicles.find(x=>x.vehicle_id===v.vehicle_id).position.latitude,-7.28);
 const id=uid();s.ingest(device.device_id,{event_id:id,recorded_at:iso(now+1),latitude:-7.28,longitude:112.79,accuracy_m:150});
 assert.equal(s.get('SELECT quality_status FROM gps_readings WHERE gps_reading_id=?',id).quality_status,'suspect');
 assert.equal(service.snapshot(campus).vehicles.find(x=>x.vehicle_id===v.vehicle_id).connection,false);
});

test('Koneksi terputus tidak mengakhiri perjalanan dan data lama tidak dianggap terkini',t=>{
 const {s,service,campus}=fixture(t),v=s.get("SELECT * FROM vehicles WHERE vehicle_code='IC-01'"),trip=s.currentTrip(v.vehicle_id),old=iso(Date.now()-60000);
 s.run('UPDATE sim_vehicle_state SET offline=1 WHERE vehicle_id=?',v.vehicle_id);
 s.run('UPDATE gps_readings SET recorded_at=?,received_at=? WHERE trip_id=?',old,old,trip.trip_id);
 s.run('UPDATE occupancy_readings SET recorded_at=?,received_at=? WHERE trip_id=?',old,old,trip.trip_id);
 service.tick(1);
 const actual=service.snapshot(campus).vehicles.find(x=>x.vehicle_id===v.vehicle_id);
 assert.equal(actual.service_status,'running');assert.equal(actual.connection,false);assert.equal(actual.occupancy.count,null);assert.deepEqual(actual.etas,{});
});

test('Jeda simulasi menghentikan pergerakan sambil mempertahankan kiriman data',t=>{
 const {s,service,campus}=fixture(t),v=s.get("SELECT * FROM vehicles WHERE vehicle_code='IC-01'"),before=s.get('SELECT progress FROM sim_vehicle_state WHERE vehicle_id=?',v.vehicle_id).progress;
 s.setSetting('simulation',{running:false,speed:3});service.tick(5);
 assert.equal(s.get('SELECT progress FROM sim_vehicle_state WHERE vehicle_id=?',v.vehicle_id).progress,before);
 const actual=service.snapshot(campus).vehicles.find(x=>x.vehicle_id===v.vehicle_id);assert.equal(actual.connection,true);assert.deepEqual(actual.etas,{});
});

test('Kapasitas dan rute perjalanan merupakan snapshot, satu kendaraan hanya satu perjalanan aktif',t=>{
 const {s}=fixture(t),v=s.get("SELECT * FROM vehicles WHERE vehicle_code='IC-01'"),trip=s.currentTrip(v.vehicle_id),version=s.versionData(trip.route_version_id),stop=version.stops[0];
 s.run('UPDATE vehicles SET capacity_passengers=20 WHERE vehicle_id=?',v.vehicle_id);
 s.run('UPDATE stops SET stop_name=? WHERE stop_id=?','Nama master berubah',stop.stop_id);
 assert.equal(s.currentTrip(v.vehicle_id).capacity_snapshot,15);
 assert.equal(s.versionStops(version.route_version_id)[0].stop_name_snapshot,stop.stop_name_snapshot);
 assert.throws(()=>s.transaction(()=>s.makeTrip(v,version)),/bertumpang|UNIQUE/);
});

test('Relasi lintas kampus dan dua sensor sejenis aktif dalam kendaraan yang sama ditolak',t=>{
 const {s}=fixture(t),v=s.get("SELECT * FROM vehicles WHERE vehicle_code='IC-05'"),route=s.get('SELECT * FROM routes LIMIT 1'),other=uid();
 s.insert('campuses',{campus_id:other,campus_code:'OTHER',campus_name:'Kampus Uji',timezone:'Asia/Jakarta',is_active:1,created_at:iso()});
 assert.throws(()=>s.insert('vehicles',{...v,vehicle_id:uid(),campus_id:other,vehicle_code:'CROSS',default_route_id:route.route_id}),/FOREIGN KEY/);
 assert.throws(()=>s.transaction(()=>s.addDevice(v,'gps')),/bertumpang|UNIQUE/);
});
