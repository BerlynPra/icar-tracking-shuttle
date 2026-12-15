import { uid, iso, must, pointOnPath, pathInfo, progressOnPath, headingBetween } from './store.mjs';
function buildSeatMap(vehicleCode, capacity, occupiedCount) {
  if (occupiedCount === null || occupiedCount === undefined) return null;
  const count = Math.max(0, Math.min(capacity, occupiedCount));
  // Natural deterministic seat fill order (window seats & front-mid seats fill first, stable across polls)
  const seed = [...String(vehicleCode)].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const cols = capacity <= 6 ? 2 : 3;
  const order = Array.from({ length: capacity }, (_, i) => i).sort((a, b) => {
    const score = idx => {
      const row = Math.floor(idx / cols), col = idx % cols;
      const windowPref = (col === 0 || col === cols - 1) ? 0 : 12;
      const hash = ((idx * 37 + seed * 17) % 11);
      return windowPref + Math.abs(row - 1) * 3 + hash * 0.4;
    };
    return score(a) - score(b);
  });
  const occupiedSet = new Set(order.slice(0, count));
  const letters = ['A', 'B', 'C', 'D'];
  return Array.from({ length: capacity }, (_, i) => ({
    index: i,
    code: `${Math.floor(i / cols) + 1}${letters[i % cols]}`,
    occupied: occupiedSet.has(i)
  }));
}
export function createService(s) {
 const {all,get,run,insert,setting,versionData,currentTrip,vehicle,makeTrip,ingest}=s;
 const duration=v=>Math.max(60,v.stops.reduce((n,p)=>n+(p.expected_seconds_from_previous||0),0)||1080);
 const sim=()=>setting('simulation',{running:true,speed:3});
 function tick(delta=1, now=Date.now()) {
  const conf=sim();
  s.transaction(()=>{
   const trips=all("SELECT * FROM trips WHERE status='in_progress' AND data_mode='simulation'");
   for(let trip of trips){const v=vehicle(trip.vehicle_id); let state=get('SELECT * FROM sim_vehicle_state WHERE vehicle_id=?',v.vehicle_id);
    if(!state){insert('sim_vehicle_state',{vehicle_id:v.vehicle_id,progress:0,offline:0,forced_count:null,last_gps_at:null,last_occupancy_at:null});state=get('SELECT * FROM sim_vehicle_state WHERE vehicle_id=?',v.vehicle_id);}
    if(state.offline)continue;
    let ver=versionData(trip.route_version_id),progress=state.progress+(conf.running?delta*conf.speed/duration(ver):0);
    if(progress>=1){
     run("UPDATE trip_stops SET status='departed',arrived_at=COALESCE(arrived_at,?),departed_at=COALESCE(departed_at,?) WHERE trip_id=?",iso(now),iso(now),trip.trip_id);
     run("UPDATE trips SET status='completed',ended_at=? WHERE trip_id=?",iso(now),trip.trip_id);
     const next=get("SELECT * FROM route_versions WHERE route_id=? AND status='published'",v.default_route_id);
     if(!next||v.operational_condition!=='available')continue;
     ver=versionData(next.route_version_id); trip=makeTrip(v,ver,'simulation',null,iso(now));progress%=1;
    }
    run('UPDATE sim_vehicle_state SET progress=? WHERE vehicle_id=?',progress,v.vehicle_id);
    const {total}=pathInfo(ver.path);
    for(const stop of ver.stops.slice(1))if(stop.distance_from_start_m/total<=progress)run("UPDATE trip_stops SET status='departed',arrived_at=COALESCE(arrived_at,?),departed_at=COALESCE(departed_at,?) WHERE trip_id=? AND route_stop_id=? AND status='pending'",iso(now),iso(now),trip.trip_id,stop.route_stop_id);
    const ds=all('SELECT d.*,i.installation_id FROM devices d JOIN device_installations i USING(device_id) WHERE i.vehicle_id=? AND i.removed_at IS NULL AND d.source_mode=\'simulation\' AND d.is_active=1',v.vehicle_id);
    let gpsId=null;
    if(!state.last_gps_at||now-Date.parse(state.last_gps_at)>=3000){const d=ds.find(d=>d.device_kind==='gps');if(d){const p=pointOnPath(ver.path,progress),pNext=pointOnPath(ver.path,(progress+0.004)%1),event_id=uid(); ingest(d.device_id,{event_id,recorded_at:iso(now),latitude:p[1],longitude:p[0],speed_mps:conf.running?total/duration(ver)*conf.speed:0,heading_deg:headingBetween(p,pNext),accuracy_m:3});gpsId=event_id;run('UPDATE sim_vehicle_state SET last_gps_at=? WHERE vehicle_id=?',iso(now),v.vehicle_id);}}
    if(!state.last_occupancy_at||now-Date.parse(state.last_occupancy_at)>=6000){const d=ds.find(d=>d.device_kind==='occupancy');if(d){const count=state.forced_count??Math.max(0,Math.min(trip.capacity_snapshot,Math.round(trip.capacity_snapshot*(.5+.23*Math.sin(now/21000+v.vehicle_code.charCodeAt(v.vehicle_code.length-1))))));ingest(d.device_id,{event_id:uid(),recorded_at:iso(now),raw_count:count,model_version:'simulator-v1'});run('UPDATE sim_vehicle_state SET last_occupancy_at=? WHERE vehicle_id=?',iso(now),v.vehicle_id);}}
    if(gpsId&&conf.running){
     const pending=all("SELECT ts.*,rs.distance_from_start_m FROM trip_stops ts JOIN route_stops rs USING(route_stop_id) WHERE ts.trip_id=? AND ts.status='pending' ORDER BY rs.stop_sequence",trip.trip_id);
     for(const stop of pending){const seconds=Math.max(0,(stop.distance_from_start_m/total-progress)*duration(ver)/conf.speed); insert('eta_predictions',{eta_prediction_id:uid(),campus_id:v.campus_id,trip_id:trip.trip_id,trip_stop_id:stop.trip_stop_id,gps_reading_id:gpsId,generated_at:iso(now),predicted_arrival_at:iso(now+seconds*1000),expires_at:iso(now+15000),algorithm_version:'simulated-route-progress-v1'});}
    }
   }
  });
 }
 function publishedRoutes(campusId){return all("SELECT r.*,v.route_version_id FROM routes r JOIN route_versions v ON v.route_id=r.route_id AND v.status='published' WHERE r.campus_id=? AND r.is_active=1",campusId).map(r=>({...r,version:versionData(r.route_version_id)}));}
 function snapshot(campusId) {
  const campus=get('SELECT campus_id,campus_code,campus_name,timezone FROM campuses WHERE campus_id=? AND is_active=1',campusId);must(campus,'Kampus tidak ditemukan.',404);
  const now=Date.now(),conf=sim(),routes=publishedRoutes(campusId),stops=all('SELECT * FROM stops WHERE campus_id=? AND is_active=1 ORDER BY stop_code',campusId);
  const vehicles=all("SELECT * FROM vehicles WHERE campus_id=? AND operational_condition!='retired' ORDER BY vehicle_code",campusId).map(v=>{
   const trip=currentTrip(v.vehicle_id),ver=trip?versionData(trip.route_version_id):routes.find(r=>r.route_id===v.default_route_id)?.version;
   const gps=get('SELECT * FROM gps_readings WHERE vehicle_id=? ORDER BY recorded_at DESC,received_at DESC LIMIT 1',v.vehicle_id);
   const occ=trip?get('SELECT * FROM occupancy_readings WHERE vehicle_id=? AND trip_id=? ORDER BY recorded_at DESC,received_at DESC LIMIT 1',v.vehicle_id,trip.trip_id):null;
   const gpsAge=gps?Math.max(0,Math.floor((now-Date.parse(gps.recorded_at))/1000)):null,occAge=occ?Math.max(0,Math.floor((now-Date.parse(occ.recorded_at))/1000)):null;
   const connection=!!gps&&gpsAge<=18&&now-Date.parse(gps.received_at)<=18000&&gps.quality_status==='valid';
   const validOcc=!!occ&&occAge<=24&&now-Date.parse(occ.received_at)<=24000&&occ.quality_status==='valid';
   const cap=trip?.capacity_snapshot??v.capacity_passengers,count=validOcc?occ.passenger_count:null;
   const visits=trip?all('SELECT ts.*,rs.stop_id,rs.stop_name_snapshot,rs.stop_sequence,rs.distance_from_start_m FROM trip_stops ts JOIN route_stops rs USING(route_stop_id) WHERE trip_id=? ORDER BY rs.stop_sequence',trip.trip_id):[];
   const progress=gps&&ver?progressOnPath(ver.path,[gps.longitude,gps.latitude]):0;
   const total=ver?pathInfo(ver.path).total:1;
   const next=ver?.stops.find(p=>p.distance_from_start_m/total>progress+.005)??ver?.stops.at(-1);
   const etas={};if(connection&&trip&&ver&&(trip.data_mode!=='simulation'||conf.running))for(const p of ver.stops){if(etas[p.stop_id]!=null)continue;let delta=p.distance_from_start_m/total-progress;if(delta<.005)delta+=1;etas[p.stop_id]=Math.max(0,Math.round(delta*duration(ver)/(trip.data_mode==='simulation'?conf.speed:1)));}
   return {...v,path:ver?.path??null,trip:trip?{trip_id:trip.trip_id,started_at:trip.started_at,data_mode:trip.data_mode,capacity_snapshot:trip.capacity_snapshot}:null,capacity:cap,service_status:trip?'running':v.operational_condition==='maintenance'?'maintenance':'ready',connection,position:gps?{latitude:gps.latitude,longitude:gps.longitude,recorded_at:gps.recorded_at,age:gpsAge,heading_deg:gps.heading_deg??0,speed_mps:gps.speed_mps??0}:null,occupancy:{count,raw_count:occ?.raw_count??null,age:occAge,quality:occ?.quality_status??null,recorded_at:occ?.recorded_at??null},seats:buildSeatMap(v.vehicle_code,cap,count),free_seats:count===null?null:Math.max(0,cap-count),is_full:count!==null&&count>=cap,route_id:ver?.route_id??v.default_route_id,route_name:routes.find(r=>r.route_id===ver?.route_id)?.route_name??'Belum ditugaskan',route_version:ver?.version_number??null,next_stop:next??null,etas,visits};
  });
  return {campus,server_now:iso(now),simulation:conf,vehicles,routes,stops,stats:{total:vehicles.length,running:vehicles.filter(v=>v.trip).length,online:vehicles.filter(v=>v.trip&&v.connection).length,maintenance:vehicles.filter(v=>v.operational_condition==='maintenance').length}};
 }
 function adminData(campusId) {
  const snap=snapshot(campusId);
  return {...snap,routes:all('SELECT * FROM routes WHERE campus_id=? ORDER BY route_code',campusId).map(r=>({...r,versions:all('SELECT route_version_id FROM route_versions WHERE route_id=? ORDER BY version_number DESC',r.route_id).map(v=>versionData(v.route_version_id))})),devices:all('SELECT d.device_id,d.device_uid,d.device_kind,d.source_mode,d.firmware_version,d.last_seen_at,d.is_active,i.installation_id,i.installed_at,i.removed_at,v.vehicle_id,v.vehicle_name FROM devices d JOIN device_installations i USING(device_id) JOIN vehicles v USING(vehicle_id) WHERE i.campus_id=? ORDER BY v.vehicle_code,d.device_kind,i.installed_at DESC',campusId),trips:all('SELECT t.*,v.vehicle_name,r.route_name,rv.version_number FROM trips t JOIN vehicles v USING(vehicle_id) JOIN route_versions rv ON rv.route_version_id=t.route_version_id JOIN routes r ON r.route_id=rv.route_id WHERE t.campus_id=? ORDER BY t.started_at DESC LIMIT 100',campusId),members:all('SELECT u.user_id,u.full_name,u.email,m.role,m.is_active FROM users u JOIN campus_memberships m USING(user_id) WHERE m.campus_id=? ORDER BY m.role,u.full_name',campusId),sim_states:all('SELECT ss.* FROM sim_vehicle_state ss JOIN vehicles v USING(vehicle_id) WHERE v.campus_id=?',campusId)};
 }
 function analytics(campusId,period='yesterday') {
  const day=iso(Date.now()+7*3600000).slice(0,10), midnight=Date.parse(day+'T00:00:00+07:00');
  const start=period==='today'?midnight:period==='week'?midnight-6*86400000:midnight-86400000,end=period==='yesterday'?midnight:Date.now();
  const from=iso(start),to=iso(end);
  const trips=all("SELECT * FROM trips WHERE campus_id=? AND data_mode='simulation' AND status='completed' AND started_at>=? AND ended_at<=?",campusId,from,to);
  const readings=all("SELECT o.recorded_at,o.passenger_count,t.capacity_snapshot FROM occupancy_readings o JOIN trips t USING(trip_id) WHERE o.campus_id=? AND t.data_mode='simulation' AND o.quality_status='valid' AND o.recorded_at>=? AND o.recorded_at<?",campusId,from,to);
  const errors=all("SELECT e.predicted_arrival_at,ts.arrived_at FROM eta_predictions e JOIN trips t USING(trip_id) JOIN trip_stops ts ON ts.trip_stop_id=e.trip_stop_id WHERE e.campus_id=? AND t.data_mode='simulation' AND ts.arrived_at IS NOT NULL AND e.generated_at>=? AND e.generated_at<? AND e.generated_at<ts.arrived_at",campusId,from,to).map(e=>Math.abs(Date.parse(e.predicted_arrival_at)-Date.parse(e.arrived_at))/60000);
  const hourly=Array.from({length:13},(_,i)=>{const hour=i+6,rr=readings.filter(r=>new Date(Date.parse(r.recorded_at)+7*3600000).getUTCHours()===hour);return {hour:`${String(hour).padStart(2,'0')}.00`,value:rr.length?rr.reduce((n,r)=>n+r.passenger_count/r.capacity_snapshot*100,0)/rr.length:null,samples:rr.length};});
  return {period,from,to,mode:'simulation',completed:trips.length,mean_duration_min:trips.length?trips.reduce((n,t)=>n+(Date.parse(t.ended_at)-Date.parse(t.started_at))/60000,0)/trips.length:null,mean_occupancy:readings.length?readings.reduce((n,r)=>n+r.passenger_count/r.capacity_snapshot*100,0)/readings.length:null,mae_min:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null,predictions:errors.length,samples:readings.length,hourly,error_bins:[0,1,2,3].map((v)=>({label:v===3?'≥ 3':String(v),count:errors.filter(x=>v===3?x>=3:x>=v&&x<v+1).length}))};
 }
 return {tick,sim,snapshot,adminData,analytics,publishedRoutes};
}
