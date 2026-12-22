import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from '../server.js';
import { closeDb } from '../src/db.js';

let server;
let baseUrl;
let tmpDb;
let otraTeja;

before(async () => {
  const dir = path.join(process.cwd(), '_work');
  fs.mkdirSync(dir, { recursive: true });
  tmpDb = path.join(dir, `api-test-${Date.now()}.db`);
  server = await startServer({ port: 0, host: '127.0.0.1', dbOptions: { sqlitePath: tmpDb } });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const emps = await (await fetch(`${baseUrl}/api/empresas`)).json();
  otraTeja = emps.find((e) => e.nombre.startsWith('Otra Teja'));
  assert.ok(otraTeja);
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await closeDb();
  for (const f of [tmpDb, tmpDb + '-wal', tmpDb + '-shm']) {
    try { fs.rmSync(f, { force: true }); } catch { /* noop */ }
  }
});

async function j(method, url, body) {
  const res = await fetch(baseUrl + url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
  return { status: res.status, data };
}

test('API: estático, health y empresas', async () => {
  const html = await (await fetch(`${baseUrl}/`)).text();
  assert.match(html, /Sistema Contable/);
  const js = await fetch(`${baseUrl}/app.js`);
  assert.equal(js.status, 200);
  const h = await j('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.data.backend, 'sqlite');
  const emps = await j('GET', '/api/empresas');
  assert.equal(emps.status, 200);
  assert.equal(emps.data.length, 5);
});

test('API: reportes de Otra Teja', async () => {
  const bc = await j('GET', `/api/empresas/${otraTeja.id}/balance-comprobacion?hasta=2015-09-30`);
  assert.equal(bc.status, 200);
  assert.ok(Math.abs(bc.data.totalDebe - 2923040.8333333335) < 0.05);
  const er = await j('GET', `/api/empresas/${otraTeja.id}/estado-resultados?desde=2015-09-01&hasta=2015-09-30`);
  assert.equal(er.status, 200);
  assert.ok(Math.abs(er.data.utilidad - 352664.1666666667) < 0.05);
  const es = await j('GET', `/api/empresas/${otraTeja.id}/estado-situacion?hasta=2015-09-30`);
  assert.equal(es.status, 200);
  assert.ok(es.data.cuadra);
  const ma = await j('GET', `/api/empresas/${otraTeja.id}/mayorizacion?desde=2015-09-01&hasta=2015-09-30`);
  assert.equal(ma.status, 200);
  assert.equal(ma.data.cuentas.length, 32);
  const pe = await j('GET', `/api/empresas/${otraTeja.id}/periodos`);
  assert.equal(pe.data[0].key, '2015-09');
});

test('API: empresa, cuenta, asiento y ajustes vía HTTP', async () => {
  const creada = await j('POST', '/api/empresas', { nombre: 'API Prueba S.A.', cedula_juridica: '3-101-010101' });
  assert.equal(creada.status, 201);
  const empId = creada.data.id;

  const cuentas = (await j('GET', `/api/empresas/${empId}/cuentas`)).data;
  const C = (code) => cuentas.find((c) => c.codigo === code).id;

  const asiento = await j('POST', `/api/empresas/${empId}/asientos`, {
    fecha: '2026-04-01', tipo: 'diario', descripcion: 'Apertura HTTP',
    lineas: [
      { cuenta_id: C('110505'), debe: 300000, haber: 0 },
      { cuenta_id: C('310505'), debe: 0, haber: 300000 }
    ]
  });
  assert.equal(asiento.status, 201);

  const desbalanceado = await j('POST', `/api/empresas/${empId}/asientos`, {
    fecha: '2026-04-02', tipo: 'diario', descripcion: 'Mal',
    lineas: [
      { cuenta_id: C('110505'), debe: 100, haber: 0 },
      { cuenta_id: C('310505'), debe: 0, haber: 50 }
    ]
  });
  assert.equal(desbalanceado.status, 400);
  assert.match(desbalanceado.data.error, /balanceado/);

  const dep = await j('POST', `/api/empresas/${empId}/ajustes/depreciacion`, {
    fecha: '2026-04-30', activo_cuenta_id: C('150515'), depreciacion_acumulada_cuenta_id: C('150520'),
    gasto_cuenta_id: C('510540'), costo: 120000, valor_residual: 0, vida_util_anios: 5, meses: 1
  });
  assert.equal(dep.status, 201);
  assert.ok(Math.abs(dep.data.totalDebe - 2000) < 0.01);

  const dif = await j('POST', `/api/empresas/${empId}/ajustes/diferido`, {
    fecha: '2026-04-30', activo_cuenta_id: C('160505'), gasto_cuenta_id: C('510530'),
    monto_total: 12000, meses_total: 12, meses_consumidos: 2
  });
  assert.equal(dif.status, 201);
  assert.ok(Math.abs(dif.data.totalDebe - 2000) < 0.01);

  const nuevaCuenta = await j('POST', `/api/empresas/${empId}/cuentas`, {
    codigo: '130599', nombre: 'Cuenta HTTP', tipo: 'ACTIVO', grupo: 'circulante'
  });
  assert.equal(nuevaCuenta.status, 201);
  const upd = await j('PUT', `/api/cuentas/${nuevaCuenta.data.id}`, { nombre: 'Cuenta HTTP editada' });
  assert.equal(upd.status, 200);
  const delCuenta = await j('DELETE', `/api/cuentas/${nuevaCuenta.data.id}`);
  assert.equal(delCuenta.status, 200);

  // No se puede borrar una cuenta con movimientos
  const delConMov = await j('DELETE', `/api/cuentas/${C('110505')}`);
  assert.equal(delConMov.status, 409);

  const es = await j('GET', `/api/empresas/${empId}/estado-situacion?hasta=2026-04-30`);
  assert.equal(es.status, 200);
  assert.ok(es.data.cuadra);

  const delEmp = await j('DELETE', `/api/empresas/${empId}`);
  assert.equal(delEmp.status, 200);
  const emps = await j('GET', '/api/empresas');
  assert.ok(!emps.data.some((e) => e.id === empId));
});
