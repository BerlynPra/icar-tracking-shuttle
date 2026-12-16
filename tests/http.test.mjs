import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createStore,uid,iso} from '../server/store.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const dir=mkdtempSync(path.join(tmpdir(),'icar-http-test-')),file=path.join(dir,'http.sqlite');
let child,base,campus,vehicleId;
const cookies={};
before(async()=>{
 child=spawn(process.execPath,['server/index.mjs'],{cwd:root,env:{...process.env,PORT:'0',ICAR_DB:file},stdio:['ignore','pipe','pipe'],windowsHide:true});
 base=await new Promise((resolve,reject)=>{
  let output='';const timer=setTimeout(()=>reject(Error('Server uji tidak siap. '+output)),15000);
  child.on('error',reject);child.on('exit',code=>{if(!base)reject(Error('Server uji berhenti '+code+' '+output));});
  child.stderr.on('data',chunk=>{output+=chunk;});
  child.stdout.on('data',chunk=>{output+=chunk;const match=output.match(/http:\/\/localhost:(\d+)/);if(match){clearTimeout(timer);resolve('http://127.0.0.1:'+match[1]);}});
 });
 const response=await fetch(base+'/api/public/campuses');campus=(await response.json())[0].campus_id;
});
after(async()=>{
 if(child&&child.exitCode===null){const ended=new Promise(resolve=>child.once('exit',resolve));child.kill();await ended;}
 for(const suffix of ['','-wal','-shm'])rmSync(file+suffix,{force:true});rmdirSync(dir);
});
async function request(url,method='GET',body,role){
 const headers={'Content-Type':'application/json'};if(cookies[role])headers.Cookie=cookies[role];
 const res=await fetch(base+'/api'+url+(url.includes('?')?'&':'?')+'campus='+campus,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});
 return {status:res.status,data:await res.json(),cookie:res.headers.get('set-cookie')};
}
async function login(role){const r=await request('/auth/login','POST',{email:role+'@icar.local',password:'ICarDemo2026!'});assert.equal(r.status,200);assert.match(r.cookie,/HttpOnly/);cookies[role]=r.cookie.split(';')[0];}

test('API publik tidak membocorkan anggota dan admin memerlukan login',async()=>{
 const p=await request('/public/snapshot');assert.equal(p.status,200);assert.equal(p.data.vehicles.length,5);assert.equal(p.data.members,undefined);assert.equal(p.data.devices,undefined);
 assert.equal((await request('/admin/data')).status,401);
 assert.equal((await request('/auth/login','POST',{email:'admin@icar.local',password:'keliru'})).status,401);
 await login('admin');await login('operator');await login('analis');
 assert.equal((await request('/admin/data','GET',undefined,'admin')).data.role,'campus_admin');
});

test('Hak akses operator dan analis dijaga di server',async()=>{
 assert.equal((await request('/admin/simulation','PATCH',{speed:6},'operator')).status,200);
 assert.equal((await request('/admin/simulation','PATCH',{speed:12},'analis')).status,403);
 assert.equal((await request('/admin/vehicles','POST',{vehicle_name:'Dilarang'},'operator')).status,403);
 assert.equal((await request('/admin/campuses','GET',undefined,'admin')).status,403);
 assert.deepEqual((await request('/admin/data','GET',undefined,'operator')).data.members,[]);
});

test('CRUD kendaraan tersimpan, kode duplikat ditolak, integrasi perangkat memakai token terpisah',async()=>{
 const created=await request('/admin/vehicles','POST',{vehicle_code:'QA-06',vehicle_name:'Kendaraan Uji',capacity_passengers:15},'admin');assert.equal(created.status,201);vehicleId=created.data.id;
 assert.equal((await request('/admin/vehicles','POST',{vehicle_code:'QA-06',vehicle_name:'Duplikat',capacity_passengers:15},'admin')).status,409);
 const updated=await request('/admin/vehicles/'+vehicleId,'PUT',{vehicle_code:'QA-06',vehicle_name:'Kendaraan Uji Diperbarui',capacity_passengers:12,operational_condition:'available'},'admin');assert.equal(updated.status,200);
 const gps=await request('/admin/devices','POST',{vehicle_id:vehicleId,device_kind:'gps',source_mode:'live'},'admin');assert.equal(gps.status,201);assert.ok(gps.data.api_key);
 const event={event_id:uid(),recorded_at:iso(),latitude:-7.28,longitude:112.79,accuracy_m:5};
 let res=await fetch(base+'/api/telemetry',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+gps.data.api_key},body:JSON.stringify(event)});assert.equal(res.status,200);
 res=await fetch(base+'/api/telemetry',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer salah'},body:JSON.stringify(event)});assert.equal(res.status,401);
 const data=(await request('/admin/data','GET',undefined,'admin')).data;assert.equal(data.vehicles.find(v=>v.vehicle_id===vehicleId).capacity_passengers,12);
 assert.ok(data.devices.every(d=>!('credential_digest' in d)&&!('api_key' in d)));
 const stored=createStore(file,false);try{assert.equal(stored.vehicle(vehicleId).vehicle_name,'Kendaraan Uji Diperbarui');}finally{stored.close();}
});

test('Draf rute dapat diterbitkan tanpa menimpa perjalanan dan versi lama',async()=>{
 const data=(await request('/admin/data','GET',undefined,'admin')).data,route=data.routes.find(r=>r.versions.some(v=>v.status==='published')),old=route.versions.find(v=>v.status==='published'),active=data.vehicles.find(v=>v.trip&&v.route_id===route.route_id);
 assert.equal((await request('/admin/versions/'+old.route_version_id,'PUT',{stop_ids:data.stops.map(s=>s.stop_id),duration_minutes:20},'admin')).status,409);
 const draft=await request('/admin/routes/'+route.route_id+'/draft','POST',{},'admin');assert.equal(draft.status,201);
 assert.equal((await request('/admin/versions/'+draft.data.id,'PUT',{stop_ids:data.stops.slice(0,3).map(s=>s.stop_id),duration_minutes:20},'admin')).status,200);
 assert.equal((await request('/admin/versions/'+draft.data.id+'/publish','POST',{},'admin')).status,200);
 const next=(await request('/admin/data','GET',undefined,'admin')).data;
 assert.equal(next.routes.find(r=>r.route_id===route.route_id).versions.find(v=>v.status==='published').version_number,2);
 assert.equal(next.vehicles.find(v=>v.vehicle_id===active.vehicle_id).route_version,1);
 assert.equal(next.trips.find(t=>t.trip_id===active.trip.trip_id).route_version_id,old.route_version_id);
});

test('Penghentian awal tidak dihitung sebagai putaran selesai',async()=>{
 const data=(await request('/admin/data','GET',undefined,'operator')).data,v=data.vehicles.find(v=>v.vehicle_code==='IC-05');
 const start=await request('/admin/trips','POST',{vehicle_id:v.vehicle_id,route_id:v.default_route_id,data_mode:'simulation'},'operator');assert.equal(start.status,201);
 assert.equal((await request('/admin/trips/'+start.data.id+'/end','POST',{},'operator')).status,200);
 const next=(await request('/admin/data','GET',undefined,'operator')).data;
 assert.equal(next.trips.find(t=>t.trip_id===start.data.id).status,'cancelled');assert.equal(next.vehicles.find(x=>x.vehicle_id===v.vehicle_id).trip,null);
});

test('Analisis dihitung dari data tersimpan dan logout membatalkan sesi',async()=>{
 const a=await request('/admin/analytics?period=yesterday','GET',undefined,'analis');assert.equal(a.status,200);assert.equal(a.data.completed,8);assert.equal(a.data.mae_min,1.5);
 assert.equal((await request('/auth/logout','POST',{},'admin')).status,200);
 assert.equal((await request('/admin/data','GET',undefined,'admin')).status,401);
});

test('Kampus baru dapat dikelola platform dan ditolak untuk admin kampus lain',async()=>{
 await login('platform');await login('admin');
 const c=await request('/admin/campuses','POST',{campus_code:'QA-CAMPUS',campus_name:'Kampus Pengujian'},'platform');assert.equal(c.status,201);
 const original=campus;campus=c.data.id;
 try{
  assert.equal((await request('/admin/data','GET',undefined,'admin')).status,403);
  const data=await request('/admin/data','GET',undefined,'platform');assert.equal(data.status,200);assert.equal(data.data.vehicles.length,0);assert.equal(data.data.members[0].email,'platform@icar.local');
  const one=await request('/admin/stops','POST',{stop_code:'A',stop_name:'Halte A',latitude:-7.28,longitude:112.79},'platform');
  const two=await request('/admin/stops','POST',{stop_code:'B',stop_name:'Halte B',latitude:-7.281,longitude:112.791},'platform');
  const r=await request('/admin/routes','POST',{route_code:'QAR',route_name:'Rute Pengujian',stop_ids:[one.data.id,two.data.id]},'platform');assert.equal(r.status,201);
  const d=(await request('/admin/data','GET',undefined,'platform')).data.routes[0].versions[0];
  assert.equal((await request('/admin/versions/'+d.route_version_id+'/publish','POST',{},'platform')).status,200);
  const v=await request('/admin/vehicles','POST',{vehicle_code:'QAV',vehicle_name:'Kendaraan Pengujian',capacity_passengers:15,default_route_id:r.data.id},'platform');assert.equal(v.status,201);
  const started=await request('/admin/trips','POST',{vehicle_id:v.data.id,route_id:r.data.id,data_mode:'simulation'},'platform');assert.equal(started.status,201,JSON.stringify(started.data));
 }finally{campus=original;}
});

test('Sesi HMAC serverless tetap valid lintas kontainer DB untuk seluruh akun pengelola',async()=>{
 const {createAppHandler}=await import('../server/app.mjs');
 const {Readable,Writable}=await import('node:stream');
 const dbA=path.join(dir,'sls-a.sqlite'),dbB=path.join(dir,'sls-b.sqlite');
 const appA=createAppHandler(dbA,{serverless:true}),appB=createAppHandler(dbB,{serverless:true});
 const callApp=(app,method,urlPath,bodyObj,cookie='')=>new Promise((resolve,reject)=>{
  const req=Readable.from(bodyObj?[JSON.stringify(bodyObj)]:[]);
  req.method=method;req.url=urlPath;req.headers={host:'icar-tracking-shuttle.vercel.app','x-forwarded-proto':'https',cookie};
  let status=200,headers={},chunks=[];
  const res=new Writable({write(c,_,cb){chunks.push(c);cb();}});
  res.writeHead=(s,h)=>{status=s;Object.assign(headers,h||{});};
  res.setHeader=(k,v)=>{headers[k.toLowerCase()]=v;};
  res.end=(d)=>{if(d)chunks.push(Buffer.isBuffer(d)?d:Buffer.from(d));resolve({status,headers,data:JSON.parse(Buffer.concat(chunks).toString('utf8'))});};
  app.handleApiRequest(req,res,new URL('https://icar-tracking-shuttle.vercel.app'+urlPath)).catch(reject);
 });
 try{
  for(const role of ['admin','operator','analis','platform']){
   const loginRes=await callApp(appA,'POST','/api/auth/login',{email:role+'@icar.local',password:'ICarDemo2026!'});
   assert.equal(loginRes.status,200);assert.equal(loginRes.data.user.email,role+'@icar.local');
   const cookieHeader=String(loginRes.headers['set-cookie']).split(';')[0];
   const meB=await callApp(appB,'GET','/api/auth/me',null,cookieHeader);
   assert.equal(meB.status,200);assert.equal(meB.data.user.email,role+'@icar.local');
   const adminB=await callApp(appB,'GET','/api/admin/data?campus=campus-its-sukolilo',null,cookieHeader);
   assert.equal(adminB.status,200);assert.ok(adminB.data.role);
  }
 }finally{
  appA.close();appB.close();
  for(const p of [dbA,dbB])for(const s of ['','-wal','-shm'])rmSync(p+s,{force:true});
 }
});
