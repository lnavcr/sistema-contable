// Prueba de interfaz (DOM) con jsdom.
// Requiere: npm install --no-save jsdom
// Ejecutar desde la carpeta Proyecto:  node pruebas/ui-dom.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from '../server.js';
import { closeDb } from '../src/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const { JSDOM } = require('jsdom');

const workDir = path.join(projectRoot, '_work');
fs.mkdirSync(workDir, { recursive: true });
const tmpDb = path.join(workDir, `ui-test-${Date.now()}.db`);
const server = await startServer({ port: 0, host: '127.0.0.1', dbOptions: { sqlitePath: tmpDb } });
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const code = fs.readFileSync(path.join(projectRoot, 'public', 'app.js'), 'utf8');

const dom = new JSDOM('<!DOCTYPE html><html><body><div id="app"></div></body></html>', {
  url: baseUrl + '/', runScripts: 'dangerously', pretendToBeVisual: true
});
const { window } = dom;
const { document } = window;
window.fetch = (url, opts) => fetch(new URL(url, baseUrl), opts);
window.print = () => {};
const errors = [];
window.addEventListener('error', (e) => { errors.push('window error: ' + e.message); });
window.console.error = (...args) => { errors.push('console.error: ' + args.map(String).join(' ')); };

window.eval(code);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, label, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (fn()) return; } catch { /* noop */ }
    await sleep(50);
  }
  throw new Error('Timeout esperando: ' + label);
}
const text = () => document.body.textContent;
const click = (el, label) => {
  if (!el) throw new Error('No existe elemento: ' + label);
  el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
};

let passed = 0;
function check(cond, msg) {
  if (!cond) throw new Error('FALLO: ' + msg);
  passed++;
  console.log('  ok -', msg);
}

try {
  await waitFor(() => document.querySelectorAll('.company-card').length === 5, 'lista de 5 empresas');
  check(text().includes('Otra Teja, S.A.'), 'La lista inicial muestra Otra Teja, S.A.');
  check(text().includes('Borrar empresa'), 'La opción Borrar empresa está habilitada para empresas existentes');
  check(text().includes('Colones costarricenses'), 'Se muestra moneda colones (CRC)');

  const enter = Array.from(document.querySelectorAll('[data-enter]')).find((b) => b.textContent.includes('Seleccionar'));
  click(enter);
  await waitFor(() => document.querySelector('.sidebar') && document.querySelector('#content').textContent.includes('Datos de la empresa'), 'workspace inicio');
  check(text().includes('Cédula Jurídica'), 'Inicio muestra datos de la empresa');
  check(text().includes('Estados anteriores por período'), 'Inicio tiene lista de estados anteriores por período');
  check(text().includes('Setiembre 2015'), 'Inicio lista el período Setiembre 2015');

  const nav = (view) => document.querySelector(`.nav-item[data-view="${view}"]`);

  click(nav('balance'));
  await waitFor(() => document.querySelector('.report-sheet') && document.querySelector('.report-sheet').textContent.includes('SUMAS IGUALES'), 'balance de comprobación');
  check(text().includes('₡2.923.040,83'), 'Balance de comprobación muestra SUMAS IGUALES ₡2.923.040,83');
  check(!/[\u00C3\u00C2]/.test(text()), 'Sin caracteres corruptos por doble codificación en la interfaz');
  check(text().includes('Balance de Comprobación Ajustado'), 'Título Balance de Comprobación Ajustado');
  check(text().includes('ES/ER'), 'Clasificación ES/ER visible');
  check(document.querySelectorAll('.report-sheet tbody tr').length >= 30, 'Balance lista las cuentas');

  click(nav('resultados'));
  await waitFor(() => document.querySelector('.report-sheet') && document.querySelector('.report-sheet').textContent.includes('Utilidad o pérdida del período'), 'estado de resultados');
  check(text().includes('₡407.519,17'), 'Estado de resultados: total ingresos ₡407.519,17');
  check(text().includes('₡54.855,00'), 'Estado de resultados: total gastos ₡54.855,00');
  check(text().includes('₡352.664,17'), 'Estado de resultados: utilidad ₡352.664,17');
  check(document.querySelectorAll('.report-sheet tr.income-row').length === 2, 'Estado de resultados muestra 2 ingresos');

  click(nav('situacion'));
  await waitFor(() => document.querySelector('.report-sheet') && document.querySelector('.report-sheet').textContent.includes('Total Pasivo y Capital'), 'estado de situación');
  check(text().includes('₡785.019,17'), 'Estado de situación: total activo circulante ₡785.019,17');
  check(text().includes('₡2.027.833,33'), 'Estado de situación: total activos no corrientes ₡2.027.833,33');
  check(text().includes('₡33.166,67'), 'Estado de situación: total activos diferidos ₡33.166,67');
  check(text().includes('₡2.846.019,17'), 'Estado de situación: total activos = total pasivo y capital ₡2.846.019,17');
  check(text().includes('₡218.355,00'), 'Estado de situación: total pasivos ₡218.355,00');
  check(text().includes('₡2.627.664,17'), 'Estado de situación: total capital ₡2.627.664,17');

  click(nav('mayor'));
  await waitFor(() => document.querySelectorAll('.t-account').length === 32, 'mayorización con 32 cuentas T');
  check(document.querySelectorAll('.t-account').length === 32, 'Mayorización genera 32 cuentas T');
  check(text().includes('₡750.000,00'), 'Mayorización muestra saldo de Efectivo ₡750.000,00');
  check(text().includes('Saldo deudor') && text().includes('Saldo acreedor'), 'Mayorización muestra saldos deudores y acreedores');

  click(nav('diario'));
  await waitFor(() => document.querySelector('#diario-list .journal-sheet'), 'lista de asientos de diario');
  check(text().includes('asiento de apertura de empresa'), 'Diario muestra el asiento de apertura');
  check(text().includes('TOTAL ASIENTOS'), 'Diario muestra total de asientos');
  click(document.querySelector('#btn-nuevo-asiento'));
  await waitFor(() => document.querySelector('#form-asiento'), 'formulario nuevo asiento');
  check(document.querySelectorAll('#lineas-body tr').length === 2, 'Formulario de asiento inicia con 2 líneas');
  click(document.querySelector('#btn-add-linea'));
  check(document.querySelectorAll('#lineas-body tr').length === 3, 'Formulario permite agregar líneas');

  click(nav('cuentas'));
  await waitFor(() => document.querySelector('#tabla-cuentas tbody tr'), 'catálogo de cuentas');
  check(document.querySelectorAll('#tabla-cuentas tbody tr').length >= 50, 'Catálogo muestra al menos 50 cuentas');
  click(document.querySelector('#btn-nueva-cuenta'));
  await waitFor(() => document.querySelector('#form-cuenta'), 'formulario de cuenta');
  check(document.querySelector('#form-cuenta'), 'Formulario de mantenimiento de cuenta abre');

  click(nav('ajustes'));
  await waitFor(() => document.querySelector('#form-dep'), 'formulario ajuste depreciación');
  check(text().includes('Ajuste por depreciación'), 'Módulo de ajustes ofrece Depreciación');
  click(document.querySelector('#tab-dif'));
  await waitFor(() => document.querySelector('#form-dif'), 'formulario ajuste diferido');
  check(text().includes('Ajuste de activo diferido'), 'Módulo de ajustes ofrece Activo diferido');

  click(nav('periodos'));
  await waitFor(() => document.querySelector('#content').textContent.includes('Estados anteriores'), 'vista estados anteriores');
  check(document.querySelectorAll('[data-periodo][data-report]').length >= 3, 'Lista de estados anteriores permite escoger estado');

  check(errors.length === 0, 'Sin errores de JavaScript en consola: ' + errors.join(' | '));
  console.log(`\nUI TEST OK: ${passed} comprobaciones`);
} catch (e) {
  console.error('\nUI TEST FALLÓ:', e.message);
  console.error('Errores JS:', errors);
  process.exitCode = 1;
} finally {
  dom.window.close();
  await new Promise((r) => server.close(r));
  await closeDb();
  for (const f of [tmpDb, tmpDb + '-wal', tmpDb + '-shm']) {
    try { fs.rmSync(f, { force: true }); } catch { /* noop */ }
  }
}
