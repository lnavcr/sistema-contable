import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { initDb, db } from './src/db.js';
import { seedIfEmpty } from './src/seed.js';
import * as acc from './src/accounting.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        reject(new acc.AppError('Cuerpo de solicitud demasiado grande', 413));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new acc.AppError('JSON inválido en la solicitud', 400)); }
    });
    req.on('error', reject);
  });
}

function basicAuthOk(req) {
  const user = process.env.BASIC_AUTH_USER;
  const pass = process.env.BASIC_AUTH_PASS;
  if (!user || !pass) return true;
  const header = req.headers.authorization || '';
  if (!header.startsWith('Basic ')) return false;
  try {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const idx = decoded.indexOf(':');
    if (idx < 0) return false;
    return decoded.slice(0, idx) === user && decoded.slice(idx + 1) === pass;
  } catch { return false; }
}

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.normalize(path.join(publicDir, rel));
  if (!filePath.startsWith(publicDir)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const p = url.pathname;
  const q = (name) => url.searchParams.get(name) || undefined;

  if (p === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, backend: db.backend });
  }

  // Empresas
  if (p === '/api/empresas') {
    if (method === 'GET') return sendJson(res, 200, await acc.listEmpresas());
    if (method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 201, await acc.createEmpresa(body));
    }
    throw new acc.AppError('Método no permitido', 405);
  }

  let m = p.match(/^\/api\/empresas\/(\d+)$/);
  if (m) {
    const id = Number(m[1]);
    if (method === 'GET') return sendJson(res, 200, await acc.getEmpresa(id));
    if (method === 'DELETE') return sendJson(res, 200, await acc.deleteEmpresa(id));
    throw new acc.AppError('Método no permitido', 405);
  }

  // Cuentas por empresa
  m = p.match(/^\/api\/empresas\/(\d+)\/cuentas$/);
  if (m) {
    const id = Number(m[1]);
    if (method === 'GET') return sendJson(res, 200, await acc.listCuentas(id));
    if (method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 201, await acc.createCuenta(id, body));
    }
    throw new acc.AppError('Método no permitido', 405);
  }

  m = p.match(/^\/api\/cuentas\/(\d+)$/);
  if (m) {
    const id = Number(m[1]);
    if (method === 'PUT') {
      const body = await readBody(req);
      return sendJson(res, 200, await acc.updateCuenta(id, body));
    }
    if (method === 'DELETE') return sendJson(res, 200, await acc.deleteCuenta(id));
    throw new acc.AppError('Método no permitido', 405);
  }

  // Asientos
  m = p.match(/^\/api\/empresas\/(\d+)\/asientos$/);
  if (m) {
    const id = Number(m[1]);
    if (method === 'GET') {
      return sendJson(res, 200, await acc.listAsientos(id, { desde: q('desde'), hasta: q('hasta'), tipo: q('tipo') }));
    }
    if (method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 201, await acc.createAsiento(id, body));
    }
    throw new acc.AppError('Método no permitido', 405);
  }

  m = p.match(/^\/api\/empresas\/(\d+)\/asientos\/(\d+)$/);
  if (m) {
    const empresaId = Number(m[1]);
    const asientoId = Number(m[2]);
    if (method === 'DELETE') return sendJson(res, 200, await acc.deleteAsiento(empresaId, asientoId));
    throw new acc.AppError('Método no permitido', 405);
  }

  // Ajustes
  m = p.match(/^\/api\/empresas\/(\d+)\/ajustes\/depreciacion$/);
  if (m) {
    if (method !== 'POST') throw new acc.AppError('Método no permitido', 405);
    const body = await readBody(req);
    return sendJson(res, 201, await acc.createAjusteDepreciacion(Number(m[1]), body));
  }
  m = p.match(/^\/api\/empresas\/(\d+)\/ajustes\/diferido$/);
  if (m) {
    if (method !== 'POST') throw new acc.AppError('Método no permitido', 405);
    const body = await readBody(req);
    return sendJson(res, 201, await acc.createAjusteDiferido(Number(m[1]), body));
  }

  // Resumen, periodos y reportes
  m = p.match(/^\/api\/empresas\/(\d+)\/resumen$/);
  if (m && method === 'GET') return sendJson(res, 200, await acc.getResumen(Number(m[1])));

  m = p.match(/^\/api\/empresas\/(\d+)\/periodos$/);
  if (m && method === 'GET') return sendJson(res, 200, await acc.getPeriodos(Number(m[1])));

  m = p.match(/^\/api\/empresas\/(\d+)\/mayorizacion$/);
  if (m && method === 'GET') {
    return sendJson(res, 200, await acc.mayorizacion(Number(m[1]), { desde: q('desde'), hasta: q('hasta') }));
  }
  m = p.match(/^\/api\/empresas\/(\d+)\/balance-comprobacion$/);
  if (m && method === 'GET') {
    return sendJson(res, 200, await acc.balanceComprobacion(Number(m[1]), { hasta: q('hasta') }));
  }
  m = p.match(/^\/api\/empresas\/(\d+)\/estado-resultados$/);
  if (m && method === 'GET') {
    return sendJson(res, 200, await acc.estadoResultados(Number(m[1]), { desde: q('desde'), hasta: q('hasta') }));
  }
  m = p.match(/^\/api\/empresas\/(\d+)\/estado-situacion$/);
  if (m && method === 'GET') {
    return sendJson(res, 200, await acc.estadoSituacion(Number(m[1]), { hasta: q('hasta') }));
  }

  throw new acc.AppError('Ruta no encontrada', 404);
}

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx < 0) continue;
      const key = line.slice(0, idx).trim();
      let val = line.slice(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
      if (key && process.env[key] === undefined) process.env[key] = val;
    }
  } catch (err) {
    console.warn('No se pudo leer .env:', err.message);
  }
}

export async function startServer(options = {}) {
  loadDotEnv();
  const dbInfo = await initDb(options.dbOptions || {});
  const seedInfo = process.env.SEED_DEMO === '0'
    ? { seeded: false, skipped: true }
    : await seedIfEmpty();
  const server = http.createServer(async (req, res) => {
    try {
      if (!basicAuthOk(req)) {
        res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Sistema Contable"' });
        res.end('Autenticación requerida');
        return;
      }
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else {
        serveStatic(req, res, url.pathname);
      }
    } catch (err) {
      if (res.headersSent) { try { res.end(); } catch { /* noop */ } return; }
      const status = err instanceof acc.AppError ? err.status : 500;
      if (status >= 500) console.error('[ERROR]', err);
      sendJson(res, status, { error: err.message || 'Error interno del servidor' });
    }
  });
  const port = options.port !== undefined ? options.port : (process.env.PORT ? Number(process.env.PORT) : 3000);
  const host = options.host || process.env.HOST || '0.0.0.0';
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  server.dbInfo = dbInfo;
  server.seedInfo = seedInfo;
  return server;
}

const isMain = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  startServer().then((server) => {
    const addr = server.address();
    const shown = typeof addr === 'string' ? addr : `${addr.address}:${addr.port}`;
    console.log(`Sistema Contable escuchando en http://localhost:${addr.port} (${db.backend})`);
    console.log(`Demo: Otra Teja, S.A. y 4 empresas más.`);
    console.log(`Seed: ${JSON.stringify(server.seedInfo)}`);
  }).catch((err) => {
    console.error('No se pudo iniciar el servidor:', err);
    process.exit(1);
  });
}
