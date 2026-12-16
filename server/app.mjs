import { createHmac, timingSafeEqual } from 'node:crypto';
import { createStore, uid, iso, digest, passwordHash, passwordMatches, AppError, must, text, integer } from './store.mjs';
import { createService } from './service.mjs';

const SESSION_SECRET = process.env.ICAR_SESSION_SECRET || 'icar-its-kbt-serverless-session-secret-2026';

function signSessionToken(payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.email || !Number.isFinite(payload.exp) || payload.exp <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function createAppHandler(dbPath, { serverless = false } = {}) {
  const s = createStore(dbPath);
  const service = createService(s);
  const { get, all, run, insert, transaction } = s;
  const attempts = new Map();
  const tileCache = new Map();

  // Pada cold-start serverless, pastikan timestamp GPS/okupansi langsung segar
  if (serverless) {
    const now = Date.now();
    service.tick(0, now);
    s.setSetting('last_sim_tick_ms', now);
  }

  const send = (res, status, data) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(data));
  };

  async function body(req) {
    if (req.body && typeof req.body === 'object') return req.body;
    let result = '';
    for await (const chunk of req) {
      result += chunk;
      must(Buffer.byteLength(result) <= 262144, 'Permintaan terlalu besar.', 413);
    }
    try {
      return result ? JSON.parse(result) : {};
    } catch {
      throw new AppError('JSON tidak valid.');
    }
  }

  function actor(req) {
    const token = req.headers.cookie
      ?.split(';')
      .map(x => x.trim())
      .find(x => x.startsWith('icar_session='))
      ?.slice(13);
    if (!token) return null;
    const dbUser =
      get(
        'SELECT u.user_id,u.full_name,u.email,u.is_platform_admin FROM sessions ss JOIN users u USING(user_id) WHERE ss.token_hash=? AND ss.expires_at>? AND u.is_active=1',
        digest(token),
        iso()
      ) ?? null;
    if (dbUser) return dbUser;
    if (!serverless) return null;
    const payload = verifySessionToken(token);
    if (!payload) return null;
    return (
      get(
        'SELECT user_id,full_name,email,is_platform_admin FROM users WHERE email=? AND is_active=1',
        String(payload.email).toLowerCase()
      ) ?? null
    );
  }

  function userCampuses(u) {
    if (!u) return [];
    return u.is_platform_admin
      ? all('SELECT campus_id,campus_name,campus_code,is_active FROM campuses')
      : all(
          'SELECT c.campus_id,c.campus_name,c.campus_code,m.role FROM campuses c JOIN campus_memberships m USING(campus_id) WHERE m.user_id=? AND m.is_active=1 AND c.is_active=1',
          u.user_id
        );
  }

  function authorize(user, campus, roles = ['campus_admin', 'operator', 'analyst']) {
    must(user, 'Silakan masuk sebagai pengelola.', 401);
    if (user.is_platform_admin) return 'platform_admin';
    const member = get(
      'SELECT role FROM campus_memberships WHERE user_id=? AND campus_id=? AND is_active=1',
      user.user_id,
      campus
    );
    must(member && roles.includes(member.role), 'Akun ini tidak memiliki hak untuk tindakan tersebut.', 403);
    return member.role;
  }

  function entity(table, key, id) {
    const e = get(`SELECT * FROM ${table} WHERE ${key}=?`, id);
    must(e, 'Data tidak ditemukan.', 404);
    return e;
  }

  function bool(v) {
    must(v === true || v === false || v === 0 || v === 1, 'Nilai status tidak valid.');
    return Number(v);
  }

  function routeInput(campus, b) {
    must(Array.isArray(b.stop_ids) && b.stop_ids.length >= 2 && b.stop_ids.length <= 50, 'Pilih 2 sampai 50 urutan halte.');
    const stops = b.stop_ids.map(id => {
      const stop = entity('stops', 'stop_id', id);
      must(stop.campus_id === campus && stop.is_active, 'Halte bukan milik kampus ini atau nonaktif.');
      return stop;
    });
    must(new Set(stops.map(x => x.stop_id)).size >= 2, 'Rute memerlukan sedikitnya dua halte berbeda.');
    if (stops[0].stop_id !== stops.at(-1).stop_id) stops.push(stops[0]);
    return stops;
  }

  function advanceServerlessClock() {
    if (!serverless) return;
    const now = Date.now();
    const lastTick = s.setting('last_sim_tick_ms', now - 1500);
    const elapsedMs = now - lastTick;
    if (elapsedMs >= 800) {
      const dt = Math.min(12, Math.max(0.5, elapsedMs / 1000));
      service.tick(dt, now);
      s.setSetting('last_sim_tick_ms', now);
    }
  }

  async function api(req, res, url) {
    const p = url.pathname;
    const method = req.method;
    const user = actor(req);
    if (method !== 'GET' && req.headers.origin) {
      const hosts = [req.headers.host, req.headers['x-forwarded-host']].filter(Boolean);
      const allowed = hosts.flatMap(h => [`http://${h}`, `https://${h}`]);
      must(
        allowed.includes(req.headers.origin),
        'Asal permintaan tidak diizinkan.',
        403
      );
    }
    const b = method === 'GET' ? {} : await body(req);
    const requestedCampus = url.searchParams.get('campus') || b.campus_id;
    const matchedCampus = requestedCampus
      ? get('SELECT campus_id FROM campuses WHERE campus_id=? AND is_active=1', requestedCampus)?.campus_id
      : null;
    const defaultCampus = get('SELECT campus_id FROM campuses WHERE is_active=1 ORDER BY created_at LIMIT 1')?.campus_id;
    const campus = matchedCampus || (p.startsWith('/api/public/') ? defaultCampus : requestedCampus || defaultCampus);
    const admin = roles => authorize(user, campus, roles ?? ['campus_admin']);

    if (p === '/api/health') {
      return send(res, 200, { ok: true, version: '1.0.0', mode: serverless ? 'vercel-serverless' : 'local-prototype' });
    }
    if (p === '/api/public/campuses' && method === 'GET') {
      return send(res, 200, all('SELECT campus_id,campus_code,campus_name FROM campuses WHERE is_active=1 ORDER BY campus_code'));
    }
    if (p === '/api/public/snapshot' && method === 'GET') {
      advanceServerlessClock();
      return send(res, 200, service.snapshot(campus));
    }
    if (p === '/api/auth/me' && method === 'GET') {
      return send(res, 200, { user, campuses: userCampuses(user) });
    }
    if (p === '/api/auth/login' && method === 'POST') {
      const ip = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
      const now = Date.now();
      const limit = attempts.get(ip);
      must(!limit || limit.until < now || limit.count < 15, 'Terlalu banyak percobaan. Coba lagi dalam satu menit.', 429);
      const email = text(b.email, 'Email', 255).toLowerCase();
      must(typeof b.password === 'string' && b.password.length <= 128, 'Kata sandi tidak valid.');
      const u = get('SELECT * FROM users WHERE email=? AND is_active=1', email);
      if (!u || !passwordMatches(b.password, u.password_hash)) {
        attempts.set(ip, { count: (limit?.until > now ? limit.count : 0) + 1, until: now + 60000 });
        throw new AppError('Email atau kata sandi belum sesuai.', 401);
      }
      attempts.delete(ip);
      const token = serverless
        ? signSessionToken({ email: u.email, exp: now + 86400000, jti: uid() })
        : uid() + uid();
      insert('sessions', { token_hash: digest(token), user_id: u.user_id, expires_at: iso(now + 86400000) });
      const isHttps = serverless || req.headers['x-forwarded-proto'] === 'https';
      res.setHeader(
        'Set-Cookie',
        `icar_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400${isHttps ? '; Secure' : ''}`
      );
      const safeUser = {
        user_id: u.user_id,
        full_name: u.full_name,
        email: u.email,
        is_platform_admin: u.is_platform_admin
      };
      return send(res, 200, { ok: true, user: safeUser, campuses: userCampuses(safeUser) });
    }
    if (p === '/api/auth/logout' && method === 'POST') {
      const token = req.headers.cookie
        ?.split(';')
        .map(x => x.trim())
        .find(x => x.startsWith('icar_session='))
        ?.slice(13);
      if (token) run('DELETE FROM sessions WHERE token_hash=?', digest(token));
      const isHttps = serverless || req.headers['x-forwarded-proto'] === 'https';
      res.setHeader(
        'Set-Cookie',
        `icar_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${isHttps ? '; Secure' : ''}`
      );
      return send(res, 200, { ok: true });
    }
    if (p === '/api/telemetry' && method === 'POST') {
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      must(token, 'Token perangkat diperlukan.', 401);
      const d = get('SELECT device_id FROM devices WHERE credential_digest=? AND is_active=1', digest(token));
      must(d, 'Token perangkat tidak valid.', 401);
      return send(res, 200, s.ingest(d.device_id, b));
    }

    if (p.startsWith('/api/admin/')) admin(['campus_admin', 'operator', 'analyst']);
    if (p === '/api/admin/data' && method === 'GET') {
      advanceServerlessClock();
      const role = admin(['campus_admin', 'operator', 'analyst']);
      const data = service.adminData(campus);
      if (!['campus_admin', 'platform_admin'].includes(role)) data.members = [];
      return send(res, 200, { ...data, role });
    }
    if (p === '/api/admin/analytics' && method === 'GET') {
      const period = url.searchParams.get('period') || 'yesterday';
      must(['today', 'yesterday', 'week'].includes(period), 'Periode tidak valid.');
      return send(res, 200, service.analytics(campus, period));
    }
    if (p === '/api/admin/simulation' && method === 'PATCH') {
      admin(['campus_admin', 'operator']);
      const config = service.sim();
      if (b.running !== undefined) config.running = !!bool(b.running);
      if (b.speed !== undefined) {
        must([1, 3, 6, 12].includes(Number(b.speed)), 'Kecepatan tidak valid.');
        config.speed = Number(b.speed);
      }
      s.setSetting('simulation', config);
      return send(res, 200, config);
    }
    const simMatch = p.match(/^\/api\/admin\/simulation\/vehicles\/([^/]+)$/);
    if (simMatch && method === 'PATCH') {
      const v = entity('vehicles', 'vehicle_id', simMatch[1]);
      authorize(user, v.campus_id, ['campus_admin', 'operator']);
      const state = get('SELECT * FROM sim_vehicle_state WHERE vehicle_id=?', v.vehicle_id);
      must(state, 'Kendaraan ini belum disiapkan untuk simulasi.');
      if (b.offline !== undefined) {
        run('UPDATE sim_vehicle_state SET offline=?,last_gps_at=NULL,last_occupancy_at=NULL WHERE vehicle_id=?', bool(b.offline), v.vehicle_id);
      }
      if (b.forced_count !== undefined) {
        run(
          'UPDATE sim_vehicle_state SET forced_count=?,last_occupancy_at=NULL WHERE vehicle_id=?',
          b.forced_count === null ? null : integer(b.forced_count, 'Jumlah penumpang', 0, 1000),
          v.vehicle_id
        );
      }
      service.tick(0);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/vehicles' && method === 'POST') {
      admin();
      const data = {
        vehicle_id: uid(),
        campus_id: campus,
        vehicle_code: text(b.vehicle_code, 'Kode', 30),
        vehicle_name: text(b.vehicle_name, 'Nama kendaraan', 100),
        capacity_passengers: integer(b.capacity_passengers, 'Kapasitas', 1, 100),
        operational_condition: b.operational_condition || 'available',
        default_route_id: b.default_route_id || null,
        created_at: iso()
      };
      if (data.default_route_id) must(entity('routes', 'route_id', data.default_route_id).campus_id === campus, 'Rute bukan milik kampus.');
      must(['available', 'maintenance', 'retired'].includes(data.operational_condition), 'Kondisi tidak valid.');
      transaction(() => {
        insert('vehicles', data);
        s.addDevice(data, 'gps');
        s.addDevice(data, 'occupancy');
        insert('sim_vehicle_state', {
          vehicle_id: data.vehicle_id,
          progress: 0,
          offline: 0,
          forced_count: null,
          last_gps_at: null,
          last_occupancy_at: null
        });
      });
      return send(res, 201, { id: data.vehicle_id });
    }
    const vm = p.match(/^\/api\/admin\/vehicles\/([^/]+)$/);
    if (vm && method === 'PUT') {
      const v = entity('vehicles', 'vehicle_id', vm[1]);
      authorize(user, v.campus_id, ['campus_admin']);
      const condition = b.operational_condition;
      must(['available', 'maintenance', 'retired'].includes(condition), 'Kondisi tidak valid.');
      must(!s.currentTrip(v.vehicle_id) || condition === 'available', 'Akhiri perjalanan sebelum mengubah kondisi kendaraan.');
      const route = b.default_route_id || null;
      if (route) must(entity('routes', 'route_id', route).campus_id === v.campus_id, 'Rute bukan milik kampus.');
      run(
        'UPDATE vehicles SET vehicle_name=?,vehicle_code=?,capacity_passengers=?,operational_condition=?,default_route_id=? WHERE vehicle_id=?',
        text(b.vehicle_name, 'Nama', 100),
        text(b.vehicle_code, 'Kode', 30),
        integer(b.capacity_passengers, 'Kapasitas', 1, 100),
        condition,
        route,
        v.vehicle_id
      );
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/stops' && method === 'POST') {
      admin();
      const lat = Number(b.latitude);
      const lon = Number(b.longitude);
      must(b.latitude !== '' && b.longitude !== '' && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180, 'Koordinat halte tidak valid.');
      const id = uid();
      insert('stops', {
        stop_id: id,
        campus_id: campus,
        stop_code: text(b.stop_code, 'Kode halte', 30),
        stop_name: text(b.stop_name, 'Nama halte'),
        latitude: lat,
        longitude: lon,
        is_active: 1,
        created_at: iso()
      });
      return send(res, 201, { id });
    }
    const sm = p.match(/^\/api\/admin\/stops\/([^/]+)$/);
    if (sm && method === 'PUT') {
      const stop = entity('stops', 'stop_id', sm[1]);
      authorize(user, stop.campus_id, ['campus_admin']);
      const lat = Number(b.latitude);
      const lon = Number(b.longitude);
      must(b.latitude !== '' && b.longitude !== '' && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180, 'Koordinat tidak valid.');
      run(
        'UPDATE stops SET stop_code=?,stop_name=?,latitude=?,longitude=?,is_active=? WHERE stop_id=?',
        text(b.stop_code, 'Kode', 30),
        text(b.stop_name, 'Nama'),
        lat,
        lon,
        bool(b.is_active ?? 1),
        stop.stop_id
      );
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/routes' && method === 'POST') {
      admin();
      const stops = routeInput(campus, b);
      const route = {
        route_id: uid(),
        campus_id: campus,
        route_code: text(b.route_code, 'Kode rute', 30),
        route_name: text(b.route_name, 'Nama rute'),
        is_active: 1,
        created_at: iso()
      };
      transaction(() => {
        insert('routes', route);
        s.makeVersion(route, stops);
      });
      return send(res, 201, { id: route.route_id });
    }
    const rd = p.match(/^\/api\/admin\/routes\/([^/]+)\/draft$/);
    if (rd && method === 'POST') {
      const r = entity('routes', 'route_id', rd[1]);
      authorize(user, r.campus_id, ['campus_admin']);
      const draft = get("SELECT route_version_id FROM route_versions WHERE route_id=? AND status='draft' ORDER BY version_number DESC LIMIT 1", r.route_id);
      if (draft) return send(res, 200, { id: draft.route_version_id });
      const last = get('SELECT * FROM route_versions WHERE route_id=? ORDER BY version_number DESC LIMIT 1', r.route_id);
      const stops = s.versionStops(last.route_version_id).map(x => entity('stops', 'stop_id', x.stop_id));
      const id = transaction(() => s.makeVersion(r, stops, 'draft', last.version_number + 1));
      return send(res, 201, { id });
    }
    const rv = p.match(/^\/api\/admin\/versions\/([^/]+)(\/publish)?$/);
    if (rv && ['PUT', 'POST'].includes(method)) {
      const version = entity('route_versions', 'route_version_id', rv[1]);
      authorize(user, version.campus_id, ['campus_admin']);
      must(version.status === 'draft', 'Versi yang sudah diterbitkan tidak dapat ditimpa.', 409);
      if (rv[2] && method === 'POST') {
        must(s.versionStops(version.route_version_id).length >= 3, 'Urutan halte belum lengkap.');
        transaction(() => {
          run("UPDATE route_versions SET status='archived' WHERE route_id=? AND status='published'", version.route_id);
          run("UPDATE route_versions SET status='published',published_at=? WHERE route_version_id=?", iso(), version.route_version_id);
        });
        return send(res, 200, { ok: true });
      }
      must(method === 'PUT' && !rv[2], 'Tindakan tidak tersedia.', 405);
      const stops = routeInput(version.campus_id, b);
      const minutes = integer(b.duration_minutes, 'Durasi putaran', 1, 120);
      transaction(() => {
        run('DELETE FROM route_stops WHERE route_version_id=?', version.route_version_id);
        const pathCoords = stops.map(x => [x.longitude, x.latitude]);
        run('UPDATE route_versions SET path_geojson=? WHERE route_version_id=?', JSON.stringify({ type: 'LineString', coordinates: pathCoords }), version.route_version_id);
        let dist = 0;
        stops.forEach((stop, i) => {
          if (i) {
            const a = stops[i - 1];
            dist += Math.hypot((stop.longitude - a.longitude) * 110400, (stop.latitude - a.latitude) * 111000);
          }
          insert('route_stops', {
            route_stop_id: uid(),
            campus_id: version.campus_id,
            route_version_id: version.route_version_id,
            stop_id: stop.stop_id,
            stop_sequence: i + 1,
            stop_name_snapshot: stop.stop_name,
            latitude_snapshot: stop.latitude,
            longitude_snapshot: stop.longitude,
            distance_from_start_m: dist,
            expected_seconds_from_previous: i ? Math.round((minutes * 60) / (stops.length - 1)) : 0
          });
        });
      });
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/trips' && method === 'POST') {
      admin(['campus_admin', 'operator']);
      const v = entity('vehicles', 'vehicle_id', b.vehicle_id);
      must(v.campus_id === campus, 'Kendaraan bukan milik kampus.');
      must(v.operational_condition === 'available', 'Kendaraan belum tersedia.');
      must(!s.currentTrip(v.vehicle_id), 'Kendaraan sudah memiliki perjalanan aktif.', 409);
      const route = entity('routes', 'route_id', b.route_id || v.default_route_id);
      must(route.campus_id === campus && route.is_active, 'Rute tidak dapat digunakan.');
      const ver = get("SELECT route_version_id FROM route_versions WHERE route_id=? AND status='published'", route.route_id);
      must(ver, 'Rute belum dipublikasikan.');
      const mode = b.data_mode || 'simulation';
      must(['live', 'simulation'].includes(mode), 'Mode tidak valid.');
      const devices = all(
        'SELECT d.device_kind FROM devices d JOIN device_installations i USING(device_id) WHERE i.vehicle_id=? AND i.removed_at IS NULL AND d.is_active=1 AND d.source_mode=?',
        v.vehicle_id,
        mode
      );
      must(
        devices.some(d => d.device_kind === 'gps') && devices.some(d => d.device_kind === 'occupancy'),
        'Pasang sumber GPS dan okupansi dengan mode yang sama terlebih dahulu.'
      );
      let id;
      transaction(() => {
        id = s.makeTrip(v, s.versionData(ver.route_version_id), mode, user.user_id).trip_id;
        run('UPDATE sim_vehicle_state SET progress=0,last_gps_at=NULL,last_occupancy_at=NULL WHERE vehicle_id=?', v.vehicle_id);
      });
      service.tick(0);
      return send(res, 201, { id });
    }
    const te = p.match(/^\/api\/admin\/trips\/([^/]+)\/end$/);
    if (te && method === 'POST') {
      const t = entity('trips', 'trip_id', te[1]);
      authorize(user, t.campus_id, ['campus_admin', 'operator']);
      must(t.status === 'in_progress', 'Perjalanan sudah berakhir.');
      const incomplete = get("SELECT count(*) n FROM trip_stops WHERE trip_id=? AND status='pending'", t.trip_id).n > 0;
      transaction(() => {
        run('UPDATE trips SET status=?,ended_at=? WHERE trip_id=?', incomplete ? 'cancelled' : 'completed', iso(), t.trip_id);
        run("UPDATE trip_stops SET status='skipped' WHERE trip_id=? AND status='pending'", t.trip_id);
      });
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/devices' && method === 'POST') {
      admin();
      const v = entity('vehicles', 'vehicle_id', b.vehicle_id);
      must(v.campus_id === campus, 'Kendaraan bukan milik kampus.');
      must(!s.currentTrip(v.vehicle_id), 'Akhiri perjalanan sebelum mengganti perangkat.');
      must(['gps', 'occupancy'].includes(b.device_kind) && ['live', 'simulation'].includes(b.source_mode), 'Jenis atau mode perangkat tidak valid.');
      let result;
      transaction(() => {
        run('UPDATE device_installations SET removed_at=? WHERE vehicle_id=? AND device_kind=? AND removed_at IS NULL', iso(), v.vehicle_id, b.device_kind);
        result = s.addDevice(v, b.device_kind, b.source_mode);
      });
      return send(res, 201, result);
    }
    if (p === '/api/admin/members' && method === 'POST') {
      admin();
      const email = text(b.email, 'Email', 255).toLowerCase();
      must(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Email tidak valid.');
      must(['campus_admin', 'operator', 'analyst'].includes(b.role), 'Peran tidak valid.');
      let u = get('SELECT * FROM users WHERE email=?', email);
      transaction(() => {
        if (!u) {
          must(typeof b.password === 'string' && b.password.length >= 8 && b.password.length <= 128, 'Kata sandi minimal 8 karakter.');
          u = {
            user_id: uid(),
            full_name: text(b.full_name, 'Nama'),
            email,
            password_hash: passwordHash(b.password),
            is_platform_admin: 0,
            is_active: 1,
            created_at: iso()
          };
          insert('users', u);
        }
        insert('campus_memberships', { campus_id: campus, user_id: u.user_id, role: b.role, is_active: 1, created_at: iso() });
      });
      return send(res, 201, { id: u.user_id });
    }
    const mm = p.match(/^\/api\/admin\/members\/([^/]+)$/);
    if (mm && method === 'PUT') {
      admin();
      const m = get('SELECT * FROM campus_memberships WHERE campus_id=? AND user_id=?', campus, mm[1]);
      must(m, 'Keanggotaan tidak ditemukan.', 404);
      must(['campus_admin', 'operator', 'analyst'].includes(b.role), 'Peran tidak valid.');
      const active = bool(b.is_active);
      if (m.role === 'campus_admin' && m.is_active && (b.role !== 'campus_admin' || !active)) {
        must(get("SELECT count(*) n FROM campus_memberships WHERE campus_id=? AND role='campus_admin' AND is_active=1", campus).n > 1, 'Sisakan setidaknya satu admin aktif.');
      }
      run('UPDATE campus_memberships SET role=?,is_active=? WHERE campus_id=? AND user_id=?', b.role, active, campus, m.user_id);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/campuses' && method === 'GET') {
      must(user?.is_platform_admin, 'Khusus admin platform.', 403);
      return send(res, 200, all('SELECT * FROM campuses ORDER BY created_at'));
    }
    if (p === '/api/admin/campuses' && method === 'POST') {
      must(user?.is_platform_admin, 'Khusus admin platform.', 403);
      const id = uid();
      transaction(() => {
        insert('campuses', {
          campus_id: id,
          campus_code: text(b.campus_code, 'Kode kampus', 30),
          campus_name: text(b.campus_name, 'Nama kampus'),
          timezone: 'Asia/Jakarta',
          is_active: bool(b.is_active ?? 1),
          created_at: iso()
        });
        insert('campus_memberships', { campus_id: id, user_id: user.user_id, role: 'campus_admin', is_active: 1, created_at: iso() });
      });
      return send(res, 201, { id });
    }
    throw new AppError('Endpoint tidak ditemukan.', 404);
  }

  async function serveMapTile(req, res, m) {
    const style = m[1];
    const z = Number(m[2]);
    const x = Number(m[3]);
    const y = Number(m[4]);
    if (!['roadmap', 'satellite', 'dark'].includes(style) || !Number.isInteger(z) || z < 14 || z > 19) {
      return send(res, 400, { error: 'Tile tidak valid.' });
    }
    const key = `${style}/${z}/${x}/${y}`;
    if (tileCache.has(key)) {
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
      return res.end(tileCache.get(key));
    }
    const sub = Math.abs(x + y) % 4;
    const urls =
      style === 'satellite'
        ? [
            `https://mt${sub}.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}&hl=id`,
            `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
          ]
        : style === 'dark'
          ? [
              `https://basemaps.cartocdn.com/dark_all/${z}/${x}/${y}.png`,
              `https://mt${sub}.google.com/vt/lyrs=m&x=${x}&y=${y}&z=${z}&hl=id`
            ]
          : [
              `https://mt${sub}.google.com/vt/lyrs=m&x=${x}&y=${y}&z=${z}&hl=id`,
              `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png`,
              `https://tile.openstreetmap.org/${z}/${x}/${y}.png`
            ];
    for (const u of urls) {
      try {
        const r = await fetch(u, { headers: { 'User-Agent': 'iCarTrack-ITS/2.0' }, signal: AbortSignal.timeout(4500) });
        if (!r.ok) continue;
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 200) continue;
        if (tileCache.size > 400) tileCache.delete(tileCache.keys().next().value);
        tileCache.set(key, buf);
        res.writeHead(200, {
          'Content-Type': r.headers.get('content-type') || 'image/png',
          'Cache-Control': 'public, max-age=86400'
        });
        return res.end(buf);
      } catch {}
    }
    res.writeHead(404);
    res.end();
  }

  async function handleApiRequest(req, res, url) {
    try {
      const tm = url.pathname.match(/^\/api\/map-tile\/(roadmap|satellite|dark)\/(\d+)\/(\d+)\/(\d+)$/);
      if (tm && req.method === 'GET') return await serveMapTile(req, res, tm);
      return await api(req, res, url);
    } catch (e) {
      if (res.headersSent) return res.end();
      let message = e.message;
      let status = e.status || 500;
      if (e.code?.startsWith('ERR_SQLITE')) {
        status = 409;
        message = e.message.includes('UNIQUE')
          ? 'Kode atau data tersebut sudah digunakan.'
          : e.message.includes('FOREIGN KEY')
            ? 'Data terkait tidak cocok atau masih dipakai.'
            : 'Data tidak memenuhi aturan database.';
      }
      if (status === 500) console.error(e);
      return send(res, status, { error: status === 500 ? 'Terjadi kesalahan server. Periksa terminal.' : message });
    }
  }

  return { store: s, service, send, handleApiRequest, close: () => s.close() };
}
