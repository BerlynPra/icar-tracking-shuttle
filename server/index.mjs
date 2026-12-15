import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { must } from './store.mjs';
import { createAppHandler } from './app.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 4173);
const dev = process.argv.includes('--dev');
const dbPath = process.env.ICAR_DB || path.join(root, 'data', 'icar.sqlite');

const { store: s, service, send, handleApiRequest } = createAppHandler(dbPath, { serverless: false });
const vite = dev
  ? await (await import('vite')).createServer({ root, server: { middlewareMode: true, host: '127.0.0.1' }, appType: 'spa' })
  : null;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json'
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return await handleApiRequest(req, res, url);
    if (vite) return vite.middlewares(req, res);

    const dist = path.join(root, 'dist');
    if (!existsSync(dist)) return send(res, 503, { error: 'Jalankan npm run build, lalu npm start. Atau gunakan npm run dev.' });
    let local = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
    must(local === dist || local.startsWith(dist + path.sep), 'Path tidak diizinkan.', 403);
    try {
      if (!(await stat(local)).isFile()) throw Error();
    } catch {
      if (path.extname(url.pathname)) return send(res, 404, { error: 'Berkas tidak ditemukan.' });
      local = path.join(dist, 'index.html');
    }
    res.writeHead(200, {
      'Content-Type': mime[path.extname(local)] || 'application/octet-stream',
      'Cache-Control': path.extname(local) === '.html' ? 'no-cache' : 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(await readFile(local));
  } catch (e) {
    if (res.headersSent) return res.end();
    const status = e.status || 500;
    if (status === 500) console.error(e);
    send(res, status, { error: status === 500 ? 'Terjadi kesalahan server. Periksa terminal.' : e.message });
  }
});

service.tick(0);
let last = Date.now();
const timer = setInterval(() => {
  const now = Date.now();
  const dt = Math.min(5, (now - last) / 1000);
  last = now;
  try {
    service.tick(dt, now);
  } catch (e) {
    console.error('Simulasi:', e.message);
  }
}, 1000);

server.on('error', e => {
  clearInterval(timer);
  console.error(e.code === 'EADDRINUSE' ? `Port ${port} sudah dipakai. Gunakan PORT lain atau buka server yang sudah berjalan.` : e);
  s.close();
  process.exitCode = 1;
});

server.listen(port, '127.0.0.1', () =>
  console.log(`\niCar Track siap di http://localhost:${server.address().port}\nMode ${dev ? 'pengembangan' : 'lokal'} · database ${process.env.ICAR_DB || 'data/icar.sqlite'}\nTekan Ctrl+C untuk berhenti.\n`)
);

async function stop() {
  clearInterval(timer);
  server.close();
  await vite?.close();
  s.close();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
