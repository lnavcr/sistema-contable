import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { initDb, closeDb } from '../src/db.js';
import { seedIfEmpty } from '../src/seed.js';
import * as acc from '../src/accounting.js';

let tmpDb;
let otraTejaId;

before(async () => {
  const dir = path.join(process.cwd(), '_work');
  fs.mkdirSync(dir, { recursive: true });
  tmpDb = path.join(dir, `test-${Date.now()}.db`);
  await initDb({ sqlitePath: tmpDb });
  const r = await seedIfEmpty();
  assert.equal(r.seeded, true);
  const emps = await acc.listEmpresas();
  assert.equal(emps.length, 5);
  otraTejaId = emps.find((e) => e.nombre.startsWith('Otra Teja')).id;
});

after(async () => {
  await closeDb();
  for (const f of [tmpDb, tmpDb + '-wal', tmpDb + '-shm']) {
    try { fs.rmSync(f, { force: true }); } catch { /* noop */ }
  }
});

test('Otra Teja: diario y ajustes de prueba cargados', async () => {
  const res = await acc.getResumen(otraTejaId);
  assert.equal(res.diario, 12);
  assert.equal(res.ajustes, 10); // 3 depreciación + 3 diferidos + 4 manuales del ejemplo
  const asientos = await acc.listAsientos(otraTejaId);
  assert.equal(asientos.length, 22);
  for (const a of asientos) {
    assert.ok(Math.abs(a.totalDebe - a.totalHaber) < 0.01, `asiento ${a.id} no cuadra`);
  }
});

test('Otra Teja: balance de comprobación según el ejemplo del curso', async () => {
  const r = await acc.balanceComprobacion(otraTejaId, { hasta: '2015-09-30' });
  assert.ok(Math.abs(r.totalDebe - 2923040.8333333335) < 0.05, `Debe ${r.totalDebe}`);
  assert.ok(Math.abs(r.totalHaber - 2923040.8333333335) < 0.05, `Haber ${r.totalHaber}`);
  assert.ok(r.cuadra);
  assert.equal(r.cuentas.length, 32);
  const get = (n) => r.cuentas.find((c) => c.nombre === n);
  assert.ok(Math.abs(get('Efectivo').monto - 750000) < 0.01);
  assert.ok(Math.abs(get('Cuentas por cobrar').monto - 11000) < 0.01);
  assert.ok(Math.abs(get('Edificio').monto - 1110000) < 0.01);
  assert.ok(Math.abs(get('Depreciación acumulada de edificio').monto - 8125) < 0.01);
  assert.ok(Math.abs(get('Ingreso por servicios de asesoría').monto - 407500) < 0.01);
  assert.equal(get('Ingreso por servicios de asesoría').estado, 'ER');
  assert.equal(get('Capital social').estado, 'ES');
});

test('Otra Teja: estado de resultados', async () => {
  const r = await acc.estadoResultados(otraTejaId, { desde: '2015-09-01', hasta: '2015-09-30' });
  assert.ok(Math.abs(r.totalIngresos - 407519.1666666667) < 0.05, `ingresos ${r.totalIngresos}`);
  assert.ok(Math.abs(r.totalGastos - 54855) < 0.05, `gastos ${r.totalGastos}`);
  assert.ok(Math.abs(r.utilidad - 352664.1666666667) < 0.05, `utilidad ${r.utilidad}`);
  assert.equal(r.ingresos.length, 2);
  assert.equal(r.gastos.length, 10);
});

test('Otra Teja: estado de situación cuadra', async () => {
  const r = await acc.estadoSituacion(otraTejaId, { hasta: '2015-09-30' });
  assert.ok(Math.abs(r.totalActivoCirculante - 785019.1666666666) < 0.05);
  assert.ok(Math.abs(r.totalActivosNoCorrientes - 2027833.3333333335) < 0.05);
  assert.ok(Math.abs(r.totalActivosDiferidos - 33166.66666666667) < 0.05);
  assert.ok(Math.abs(r.totalActivos - 2846019.1666666665) < 0.05);
  assert.ok(Math.abs(r.totalPasivos - 218355) < 0.05);
  assert.ok(Math.abs(r.totalCapital - 2627664.1666666665) < 0.05);
  assert.ok(Math.abs(r.totalPasivoCapital - r.totalActivos) < 0.05);
  assert.ok(r.cuadra);
  assert.equal(r.activosNoCorrientes.length, 3);
  const eq = r.activosNoCorrientes.find((a) => a.nombre === 'Equipo de cómputo');
  assert.ok(Math.abs(eq.neto - 836666.6666666666) < 0.05);
  assert.ok(Math.abs(eq.depreciaciones[0].monto - 13333.333333333334) < 0.05);
  const ed = r.activosNoCorrientes.find((a) => a.nombre === 'Edificio');
  assert.ok(Math.abs(ed.neto - 1101875) < 0.05);
});

test('Otra Teja: mayorización en T cuadra con el balance', async () => {
  const r = await acc.mayorizacion(otraTejaId, { desde: '2015-09-01', hasta: '2015-09-30' });
  assert.ok(Math.abs(r.totalDebe - r.totalHaber) < 0.01);
  assert.equal(r.cuentas.length, 32);
  const efectivo = r.cuentas.find((c) => c.nombre === 'Efectivo');
  assert.equal(efectivo.saldoTipo, 'deudor');
  assert.ok(Math.abs(efectivo.saldo - 750000) < 0.01);
  assert.equal(efectivo.debe.length, 4);
  assert.equal(efectivo.haber.length, 6);
  const capital = r.cuentas.find((c) => c.nombre === 'Capital social');
  assert.equal(capital.saldoTipo, 'acreedor');
  assert.ok(Math.abs(capital.saldo + 2275000) < 0.01);
});

test('Períodos: setiembre 2015', async () => {
  const p = await acc.getPeriodos(otraTejaId);
  assert.equal(p.length, 1);
  assert.equal(p[0].key, '2015-09');
  assert.equal(p[0].label, 'Setiembre 2015');
  assert.equal(p[0].desde, '2015-09-01');
  assert.equal(p[0].hasta, '2015-09-30');
});

test('Mantenimiento de cuentas: crear, duplicado, actualizar y eliminar', async () => {
  const nueva = await acc.createCuenta(otraTejaId, {
    codigo: '130599', nombre: 'Otras cuentas por cobrar', tipo: 'ACTIVO', grupo: 'circulante'
  });
  assert.equal(nueva.codigo, '130599');
  await assert.rejects(
    () => acc.createCuenta(otraTejaId, { codigo: '130599', nombre: 'Duplicada', tipo: 'ACTIVO', grupo: 'circulante' }),
    /Ya existe/
  );
  const upd = await acc.updateCuenta(nueva.id, { nombre: 'Otras cuentas por cobrar (editada)' });
  assert.equal(upd.nombre, 'Otras cuentas por cobrar (editada)');
  await acc.deleteCuenta(nueva.id);

  const cuentas = await acc.listCuentas(otraTejaId);
  const efectivo = cuentas.find((c) => c.codigo === '110505');
  await assert.rejects(() => acc.deleteCuenta(efectivo.id), /movimientos/);
});

test('Asientos: rechaza desbalanceado y acepta balanceado', async () => {
  const cuentas = await acc.listCuentas(otraTejaId);
  const C = (code) => cuentas.find((c) => c.codigo === code).id;
  await assert.rejects(() => acc.createAsiento(otraTejaId, {
    fecha: '2015-09-30', tipo: 'diario', descripcion: 'Prueba desbalanceada',
    lineas: [
      { cuenta_id: C('110505'), debe: 100, haber: 0 },
      { cuenta_id: C('410505'), debe: 0, haber: 90 }
    ]
  }), /no está balanceado/);

  const creado = await acc.createAsiento(otraTejaId, {
    fecha: '2015-09-30', tipo: 'diario', descripcion: 'Prueba balanceada',
    lineas: [
      { cuenta_id: C('110505'), debe: 100, haber: 0 },
      { cuenta_id: C('410505'), debe: 0, haber: 100 }
    ]
  });
  assert.ok(creado.id > 0);
  assert.equal(creado.totalDebe, 100);
  await acc.deleteAsiento(otraTejaId, creado.id);
});

test('Multiempresa aislada y ajustes automáticos', async () => {
  const emp = await acc.createEmpresa({ nombre: 'Prueba Ajustes S.A.', cedula_juridica: '3-101-000000' });
  const cuentas = await acc.listCuentas(emp.id);
  assert.ok(cuentas.length >= 50);
  const C = (code) => cuentas.find((c) => c.codigo === code).id;

  // Apertura y compra de equipo
  await acc.createAsiento(emp.id, {
    fecha: '2026-03-01', tipo: 'diario', descripcion: 'Apertura',
    lineas: [
      { cuenta_id: C('110505'), debe: 1000000, haber: 0 },
      { cuenta_id: C('310505'), debe: 0, haber: 1000000 }
    ]
  });
  await acc.createAsiento(emp.id, {
    fecha: '2026-03-02', tipo: 'diario', descripcion: 'Compra equipo de cómputo',
    lineas: [
      { cuenta_id: C('150515'), debe: 600000, haber: 0 },
      { cuenta_id: C('110505'), debe: 0, haber: 600000 }
    ]
  });
  const dep = await acc.createAjusteDepreciacion(emp.id, {
    fecha: '2026-03-31',
    activo_cuenta_id: C('150515'),
    depreciacion_acumulada_cuenta_id: C('150520'),
    gasto_cuenta_id: C('510540'),
    costo: 600000, valor_residual: 60000, vida_util_anios: 5, meses: 1,
    descripcion: 'Depreciación marzo'
  });
  assert.equal(dep.tipo, 'ajuste');
  assert.equal(dep.origen_ajuste, 'depreciacion');
  assert.ok(Math.abs(dep.totalDebe - 9000) < 0.01, `dep ${dep.totalDebe}`);

  // Activo diferido
  await acc.createAsiento(emp.id, {
    fecha: '2026-03-03', tipo: 'diario', descripcion: 'Pago póliza de incendio',
    lineas: [
      { cuenta_id: C('160505'), debe: 12000, haber: 0 },
      { cuenta_id: C('110505'), debe: 0, haber: 12000 }
    ]
  });
  const dif = await acc.createAjusteDiferido(emp.id, {
    fecha: '2026-03-31', activo_cuenta_id: C('160505'), gasto_cuenta_id: C('510530'),
    monto_total: 12000, meses_total: 12, meses_consumidos: 3,
    descripcion: 'Amortización seguro marzo'
  });
  assert.equal(dif.origen_ajuste, 'diferido');
  assert.ok(Math.abs(dif.totalDebe - 3000) < 0.01, `dif ${dif.totalDebe}`);

  const es = await acc.estadoSituacion(emp.id, { hasta: '2026-03-31' });
  assert.ok(es.cuadra);
  assert.ok(Math.abs(es.utilidadPeriodo - (-9000 - 3000)) < 0.01, `utilidad ${es.utilidadPeriodo}`);

  // No afecta a Otra Teja
  const bcOtra = await acc.balanceComprobacion(otraTejaId, { hasta: '2015-09-30' });
  assert.ok(Math.abs(bcOtra.totalDebe - 2923040.8333333335) < 0.05);

  // Borrar empresa elimina todos sus datos
  await acc.deleteEmpresa(emp.id);
  const emps = await acc.listEmpresas();
  assert.ok(!emps.some((e) => e.id === emp.id));
  await assert.rejects(() => acc.getEmpresa(emp.id), /no encontrada/);
});
