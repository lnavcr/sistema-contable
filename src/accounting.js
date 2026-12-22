import { db } from './db.js';
import {
  CATALOGO_BASE,
  TIPOS,
  GRUPOS_POR_TIPO,
  NATURALEZA_POR_TIPO,
  ESTADO_POR_TIPO
} from './catalog.js';

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const NUM = (v) => (typeof v === 'number' ? v : Number(v) || 0);
const EPS = 1e-6;

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export function fechaLarga(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} de ${MESES[m - 1]} de ${y}`;
}

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

function fechaValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function ultimoDia(y, m) {
  return String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
}

function normalizarEmpresa(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    nombre: row.nombre,
    cedula_juridica: row.cedula_juridica || '',
    telefono: row.telefono || '',
    provincia: row.provincia || '',
    canton: row.canton || '',
    distrito: row.distrito || '',
    direccion: row.direccion || '',
    codigo_actividad: row.codigo_actividad || '',
    creada_en: row.creada_en || '',
    total_asientos: row.total_asientos !== undefined ? Number(row.total_asientos) : undefined,
    total_cuentas: row.total_cuentas !== undefined ? Number(row.total_cuentas) : undefined
  };
}

// ---------------------------------------------------------------------------
// Empresas
// ---------------------------------------------------------------------------

export async function listEmpresas() {
  const rows = await db.query(`
    SELECT e.*,
      (SELECT COUNT(*) FROM asientos a WHERE a.empresa_id = e.id) AS total_asientos,
      (SELECT COUNT(*) FROM cuentas c WHERE c.empresa_id = e.id) AS total_cuentas
    FROM empresas e ORDER BY e.id`);
  return rows.map(normalizarEmpresa);
}

export async function getEmpresa(id) {
  const row = await db.get(`
    SELECT e.*,
      (SELECT COUNT(*) FROM asientos a WHERE a.empresa_id = e.id) AS total_asientos,
      (SELECT COUNT(*) FROM cuentas c WHERE c.empresa_id = e.id) AS total_cuentas
    FROM empresas e WHERE e.id = ?`, [id]);
  if (!row) throw new AppError('Empresa no encontrada', 404);
  return normalizarEmpresa(row);
}

async function fetchEmpresaEx(ex, id) {
  const row = await ex.get('SELECT * FROM empresas WHERE id = ?', [id]);
  if (!row) throw new AppError('Empresa no encontrada', 404);
  return normalizarEmpresa(row);
}

async function crearCatalogoBaseTx(tx, empresaId) {
  const idByCode = new Map();
  for (const c of CATALOGO_BASE) {
    const id = await tx.insert(`
      INSERT INTO cuentas (empresa_id, codigo, nombre, tipo, grupo, naturaleza, estado, es_contra, cuenta_vinculada_id, activo, orden)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?)`,
      [empresaId, c.codigo, c.nombre, c.tipo, c.grupo, c.naturaleza, c.estado, c.es_contra, c.orden]);
    idByCode.set(c.codigo, id);
  }
  for (const c of CATALOGO_BASE) {
    if (c.vinculado) {
      const assetId = idByCode.get(c.vinculado) || null;
      await tx.run('UPDATE cuentas SET cuenta_vinculada_id = ? WHERE empresa_id = ? AND codigo = ?', [assetId, empresaId, c.codigo]);
    }
  }
}

export async function createEmpresa(data) {
  const nombre = String(data?.nombre || '').trim();
  if (!nombre) throw new AppError('El nombre (razón social) de la empresa es obligatorio');
  const fields = {
    cedula_juridica: String(data.cedula_juridica || '').trim(),
    telefono: String(data.telefono || '').trim(),
    provincia: String(data.provincia || '').trim(),
    canton: String(data.canton || '').trim(),
    distrito: String(data.distrito || '').trim(),
    direccion: String(data.direccion || '').trim(),
    codigo_actividad: String(data.codigo_actividad || '').trim()
  };
  return db.tx(async (tx) => {
    const id = await tx.insert(`
      INSERT INTO empresas (nombre, cedula_juridica, telefono, provincia, canton, distrito, direccion, codigo_actividad, creada_en)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [nombre, fields.cedula_juridica, fields.telefono, fields.provincia, fields.canton,
        fields.distrito, fields.direccion, fields.codigo_actividad, new Date().toISOString()]);
    await crearCatalogoBaseTx(tx, id);
    return fetchEmpresaEx(tx, id);
  });
}

export async function deleteEmpresa(id) {
  return db.tx(async (tx) => {
    const emp = await tx.get('SELECT id FROM empresas WHERE id = ?', [id]);
    if (!emp) throw new AppError('Empresa no encontrada', 404);
    await tx.run('DELETE FROM asiento_lineas WHERE asiento_id IN (SELECT id FROM asientos WHERE empresa_id = ?)', [id]);
    await tx.run('DELETE FROM asientos WHERE empresa_id = ?', [id]);
    await tx.run('DELETE FROM cuentas WHERE empresa_id = ?', [id]);
    await tx.run('DELETE FROM empresas WHERE id = ?', [id]);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Cuentas (catálogo / mantenimiento)
// ---------------------------------------------------------------------------

function validarCuenta(data) {
  const codigo = String(data.codigo || '').trim();
  const nombre = String(data.nombre || '').trim();
  const tipo = String(data.tipo || '').toUpperCase();
  const grupo = String(data.grupo || '').trim();
  const esContra = data.es_contra ? 1 : 0;
  if (!codigo) throw new AppError('El código de la cuenta es obligatorio');
  if (!nombre) throw new AppError('El nombre de la cuenta es obligatorio');
  if (!TIPOS.includes(tipo)) throw new AppError('Tipo de cuenta inválido');
  const gruposValidos = (GRUPOS_POR_TIPO[tipo] || []).map((g) => g.value);
  if (!gruposValidos.includes(grupo)) throw new AppError('Grupo inválido para el tipo de cuenta');
  if (esContra && tipo !== 'ACTIVO') throw new AppError('La depreciación acumulada debe ser una cuenta de ACTIVO');
  const naturaleza = esContra ? 'acreedora' : NATURALEZA_POR_TIPO[tipo];
  const estado = ESTADO_POR_TIPO[tipo];
  return {
    codigo, nombre, tipo, grupo, es_contra: esContra, naturaleza, estado,
    cuenta_vinculada_id: data.cuenta_vinculada_id ? Number(data.cuenta_vinculada_id) : null
  };
}

async function validarVinculo(ex, empresaId, cuentaVinculadaId) {
  if (!cuentaVinculadaId) return null;
  const asset = await ex.get('SELECT * FROM cuentas WHERE id = ? AND empresa_id = ?', [cuentaVinculadaId, empresaId]);
  if (!asset) throw new AppError('La cuenta vinculada no existe en esta empresa');
  if (asset.tipo !== 'ACTIVO' || Number(asset.es_contra) === 1) {
    throw new AppError('La cuenta vinculada debe ser una cuenta de activo (no de depreciación acumulada)');
  }
  return cuentaVinculadaId;
}

export async function listCuentas(empresaId) {
  const rows = await db.query(`
    SELECT c.*, COALESCE(s.debe, 0) AS debe, COALESCE(s.haber, 0) AS haber
    FROM cuentas c
    LEFT JOIN (
      SELECT l.cuenta_id, SUM(l.debe) AS debe, SUM(l.haber) AS haber
      FROM asiento_lineas l JOIN asientos a ON a.id = l.asiento_id
      WHERE a.empresa_id = ?
      GROUP BY l.cuenta_id
    ) s ON s.cuenta_id = c.id
    WHERE c.empresa_id = ?
    ORDER BY c.orden, c.codigo`, [empresaId, empresaId]);
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    empresa_id: Number(r.empresa_id),
    es_contra: Number(r.es_contra),
    activo: Number(r.activo),
    orden: Number(r.orden),
    cuenta_vinculada_id: r.cuenta_vinculada_id === null || r.cuenta_vinculada_id === undefined ? null : Number(r.cuenta_vinculada_id),
    debe: NUM(r.debe),
    haber: NUM(r.haber),
    saldo: NUM(r.debe) - NUM(r.haber)
  }));
}

export async function createCuenta(empresaId, data) {
  const c = validarCuenta(data);
  const emp = await db.get('SELECT id FROM empresas WHERE id = ?', [empresaId]);
  if (!emp) throw new AppError('Empresa no encontrada', 404);
  const dup = await db.get('SELECT id FROM cuentas WHERE empresa_id = ? AND codigo = ?', [empresaId, c.codigo]);
  if (dup) throw new AppError('Ya existe una cuenta con ese código en la empresa', 409);
  c.cuenta_vinculada_id = await validarVinculo(db, empresaId, c.cuenta_vinculada_id);
  const maxRow = await db.get('SELECT COALESCE(MAX(orden), 0) AS m FROM cuentas WHERE empresa_id = ?', [empresaId]);
  const orden = NUM(maxRow?.m) + 1;
  const id = await db.insert(`
    INSERT INTO cuentas (empresa_id, codigo, nombre, tipo, grupo, naturaleza, estado, es_contra, cuenta_vinculada_id, activo, orden)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    [empresaId, c.codigo, c.nombre, c.tipo, c.grupo, c.naturaleza, c.estado, c.es_contra, c.cuenta_vinculada_id, orden]);
  return db.get('SELECT * FROM cuentas WHERE id = ?', [id]);
}

export async function updateCuenta(id, data) {
  const actual = await db.get('SELECT * FROM cuentas WHERE id = ?', [id]);
  if (!actual) throw new AppError('Cuenta no encontrada', 404);
  const cuentaId = Number(actual.id);
  const empId = Number(actual.empresa_id);
  const movs = await db.get('SELECT COUNT(*) AS n FROM asiento_lineas WHERE cuenta_id = ?', [cuentaId]);
  const tieneMov = Number(movs?.n || 0) > 0;
  const esContra = data.es_contra !== undefined ? (data.es_contra ? 1 : 0) : Number(actual.es_contra);
  const merged = {
    codigo: data.codigo !== undefined ? data.codigo : actual.codigo,
    nombre: data.nombre !== undefined ? data.nombre : actual.nombre,
    tipo: data.tipo !== undefined ? data.tipo : actual.tipo,
    grupo: data.grupo !== undefined ? data.grupo : actual.grupo,
    es_contra: esContra,
    cuenta_vinculada_id: data.cuenta_vinculada_id !== undefined
      ? (data.cuenta_vinculada_id ? Number(data.cuenta_vinculada_id) : null)
      : (actual.cuenta_vinculada_id ? Number(actual.cuenta_vinculada_id) : null)
  };
  if (tieneMov) {
    const estructural = (
      String(actual.tipo) !== String(merged.tipo).toUpperCase() ||
      Number(actual.es_contra) !== esContra ||
      String(actual.naturaleza) !== (esContra ? 'acreedora' : NATURALEZA_POR_TIPO[String(merged.tipo).toUpperCase()]) ||
      String(actual.estado) !== ESTADO_POR_TIPO[String(merged.tipo).toUpperCase()]
    );
    if (estructural) {
      throw new AppError('La cuenta tiene movimientos: no se puede cambiar su tipo, naturaleza o si es contra-cuenta. Solo código, nombre y grupo.');
    }
  }
  const c = validarCuenta(merged);
  c.cuenta_vinculada_id = await validarVinculo(db, empId, c.cuenta_vinculada_id);
  const dup = await db.get('SELECT id FROM cuentas WHERE empresa_id = ? AND codigo = ? AND id <> ?', [empId, c.codigo, cuentaId]);
  if (dup) throw new AppError('Ya existe otra cuenta con ese código', 409);
  await db.run(`
    UPDATE cuentas SET codigo = ?, nombre = ?, tipo = ?, grupo = ?, naturaleza = ?, estado = ?, es_contra = ?, cuenta_vinculada_id = ?
    WHERE id = ?`,
    [c.codigo, c.nombre, c.tipo, c.grupo, c.naturaleza, c.estado, c.es_contra, c.cuenta_vinculada_id, cuentaId]);
  return db.get('SELECT * FROM cuentas WHERE id = ?', [cuentaId]);
}

export async function deleteCuenta(id) {
  const actual = await db.get('SELECT * FROM cuentas WHERE id = ?', [id]);
  if (!actual) throw new AppError('Cuenta no encontrada', 404);
  const movs = await db.get('SELECT COUNT(*) AS n FROM asiento_lineas WHERE cuenta_id = ?', [id]);
  if (Number(movs?.n || 0) > 0) {
    throw new AppError('No se puede eliminar la cuenta porque tiene movimientos contables', 409);
  }
  await db.run('DELETE FROM cuentas WHERE id = ?', [id]);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Asientos
// ---------------------------------------------------------------------------

function parseEntryRow(a, lineas) {
  let totalDebe = 0;
  let totalHaber = 0;
  for (const l of lineas) { totalDebe += l.debe; totalHaber += l.haber; }
  return {
    id: Number(a.id),
    empresa_id: Number(a.empresa_id),
    fecha: a.fecha,
    tipo: a.tipo,
    descripcion: a.descripcion || '',
    referencia: a.referencia || '',
    origen_ajuste: a.origen_ajuste || null,
    parametros: a.parametros ? safeJson(a.parametros) : null,
    creado_en: a.creado_en || '',
    totalDebe,
    totalHaber,
    lineas
  };
}

function safeJson(s) {
  try { return JSON.parse(s); } catch { return null; }
}

async function getAsientoEx(ex, asientoId) {
  const a = await ex.get('SELECT * FROM asientos WHERE id = ?', [asientoId]);
  if (!a) return null;
  const rows = await ex.query(`
    SELECT l.id, l.cuenta_id, l.debe, l.haber, l.orden, c.codigo AS cuenta_codigo, c.nombre AS cuenta_nombre, c.tipo AS cuenta_tipo
    FROM asiento_lineas l JOIN cuentas c ON c.id = l.cuenta_id
    WHERE l.asiento_id = ? ORDER BY l.orden, l.id`, [asientoId]);
  const lineas = rows.map((r) => ({
    id: Number(r.id), cuenta_id: Number(r.cuenta_id),
    cuenta_codigo: r.cuenta_codigo, cuenta_nombre: r.cuenta_nombre, cuenta_tipo: r.cuenta_tipo,
    debe: NUM(r.debe), haber: NUM(r.haber), orden: Number(r.orden)
  }));
  return parseEntryRow(a, lineas);
}

export async function getAsiento(asientoId) {
  return getAsientoEx(db, asientoId);
}

export async function listAsientos(empresaId, options = {}) {
  const { desde, hasta, tipo } = options;
  const where = ['a.empresa_id = ?'];
  const params = [empresaId];
  if (desde) { where.push('a.fecha >= ?'); params.push(desde); }
  if (hasta) { where.push('a.fecha <= ?'); params.push(hasta); }
  if (tipo) { where.push('a.tipo = ?'); params.push(tipo); }
  const rows = await db.query(`
    SELECT a.*, l.id AS linea_id, l.cuenta_id, l.debe, l.haber, l.orden AS linea_orden,
           c.codigo AS cuenta_codigo, c.nombre AS cuenta_nombre, c.tipo AS cuenta_tipo
    FROM asientos a
    LEFT JOIN asiento_lineas l ON l.asiento_id = a.id
    LEFT JOIN cuentas c ON c.id = l.cuenta_id
    WHERE ${where.join(' AND ')}
    ORDER BY a.fecha, a.id, l.orden, l.id`, params);
  const map = new Map();
  for (const r of rows) {
    const id = Number(r.id);
    if (!map.has(id)) map.set(id, { row: r, lineas: [] });
    if (r.linea_id !== null && r.linea_id !== undefined) {
      map.get(id).lineas.push({
        id: Number(r.linea_id), cuenta_id: Number(r.cuenta_id),
        cuenta_codigo: r.cuenta_codigo, cuenta_nombre: r.cuenta_nombre, cuenta_tipo: r.cuenta_tipo,
        debe: NUM(r.debe), haber: NUM(r.haber), orden: Number(r.linea_orden)
      });
    }
  }
  return [...map.values()].map(({ row, lineas }) => parseEntryRow(row, lineas));
}

export async function createAsiento(empresaId, data, extra = {}) {
  const emp = await db.get('SELECT id FROM empresas WHERE id = ?', [empresaId]);
  if (!emp) throw new AppError('Empresa no encontrada', 404);
  const fecha = String(data?.fecha || '').slice(0, 10);
  if (!fechaValida(fecha)) throw new AppError('Fecha inválida (use formato AAAA-MM-DD)');
  const tipo = data?.tipo === 'ajuste' ? 'ajuste' : 'diario';
  const descripcion = String(data?.descripcion || '').trim();
  const lineasIn = Array.isArray(data?.lineas) ? data.lineas : [];
  if (lineasIn.length < 2) throw new AppError('El asiento debe tener al menos dos líneas');
  const lineas = [];
  let sumaDebe = 0;
  let sumaHaber = 0;
  for (let i = 0; i < lineasIn.length; i++) {
    const raw = lineasIn[i];
    const cuentaId = Number(raw.cuenta_id);
    const debe = Number(raw.debe || 0);
    const haber = Number(raw.haber || 0);
    if (!cuentaId) throw new AppError(`Línea ${i + 1}: debe seleccionar una cuenta`);
    if (!Number.isFinite(debe) || !Number.isFinite(haber) || debe < 0 || haber < 0) throw new AppError(`Línea ${i + 1}: montos inválidos`);
    if (debe > 0 && haber > 0) throw new AppError(`Línea ${i + 1}: no puede tener Debe y Haber al mismo tiempo`);
    if (debe <= 0 && haber <= 0) throw new AppError(`Línea ${i + 1}: debe indicar un monto en Debe o en Haber`);
    const cuenta = await db.get('SELECT id FROM cuentas WHERE id = ? AND empresa_id = ?', [cuentaId, empresaId]);
    if (!cuenta) throw new AppError(`Línea ${i + 1}: la cuenta no pertenece a esta empresa`);
    sumaDebe += debe; sumaHaber += haber;
    lineas.push({ cuenta_id: cuentaId, debe, haber, orden: i + 1 });
  }
  if (Math.abs(sumaDebe - sumaHaber) > 0.01) {
    throw new AppError(`El asiento no está balanceado: Debe = ${sumaDebe.toFixed(2)}, Haber = ${sumaHaber.toFixed(2)}`);
  }
  if (sumaDebe <= 0) throw new AppError('El asiento debe tener un monto mayor que cero');
  return db.tx(async (tx) => {
    const asientoId = await tx.insert(`
      INSERT INTO asientos (empresa_id, fecha, tipo, descripcion, referencia, origen_ajuste, parametros, creado_en)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [empresaId, fecha, tipo, descripcion, extra.referencia || data.referencia || null,
        extra.origen_ajuste || null, extra.parametros ? JSON.stringify(extra.parametros) : null, new Date().toISOString()]);
    for (const l of lineas) {
      await tx.insert('INSERT INTO asiento_lineas (asiento_id, cuenta_id, debe, haber, orden) VALUES (?, ?, ?, ?, ?)',
        [asientoId, l.cuenta_id, l.debe, l.haber, l.orden]);
    }
    return getAsientoEx(tx, asientoId);
  });
}

export async function deleteAsiento(empresaId, asientoId) {
  return db.tx(async (tx) => {
    const a = await tx.get('SELECT id FROM asientos WHERE id = ? AND empresa_id = ?', [asientoId, empresaId]);
    if (!a) throw new AppError('Asiento no encontrado', 404);
    await tx.run('DELETE FROM asiento_lineas WHERE asiento_id = ?', [asientoId]);
    await tx.run('DELETE FROM asientos WHERE id = ?', [asientoId]);
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------
// Ajustes automáticos: depreciación y activo diferido
// ---------------------------------------------------------------------------

export async function createAjusteDepreciacion(empresaId, data) {
  const fecha = String(data?.fecha || '').slice(0, 10);
  if (!fechaValida(fecha)) throw new AppError('Fecha inválida');
  const activoId = Number(data.activo_cuenta_id);
  const acumId = Number(data.depreciacion_acumulada_cuenta_id);
  const gastoId = Number(data.gasto_cuenta_id);
  const activo = await db.get('SELECT * FROM cuentas WHERE id = ? AND empresa_id = ?', [activoId, empresaId]);
  const acum = await db.get('SELECT * FROM cuentas WHERE id = ? AND empresa_id = ?', [acumId, empresaId]);
  const gasto = await db.get('SELECT * FROM cuentas WHERE id = ? AND empresa_id = ?', [gastoId, empresaId]);
  if (!activo || !acum || !gasto) throw new AppError('Debe seleccionar cuentas válidas de la empresa');
  if (activo.tipo !== 'ACTIVO' || Number(activo.es_contra) === 1) throw new AppError('La cuenta del activo debe ser una cuenta de ACTIVO (no de depreciación acumulada)');
  if (acum.tipo !== 'ACTIVO' || Number(acum.es_contra) !== 1) throw new AppError('La cuenta de depreciación acumulada debe ser una contra-cuenta de activo (marque "Es depreciación acumulada")');
  if (gasto.tipo !== 'GASTO') throw new AppError('La cuenta de gasto debe ser de tipo GASTO');

  const costo = Number(data.costo);
  const residual = Number(data.valor_residual || 0);
  const vidaAnios = Number(data.vida_util_anios);
  const meses = data.meses !== undefined && data.meses !== '' ? Number(data.meses) : 1;
  if (!Number.isFinite(costo) || costo <= 0) throw new AppError('El costo (valor de adquisición) debe ser mayor que cero');
  if (!Number.isFinite(residual) || residual < 0) throw new AppError('El valor residual no puede ser negativo');
  if (residual >= costo) throw new AppError('El valor residual debe ser menor que el costo');
  if (!Number.isFinite(vidaAnios) || vidaAnios <= 0) throw new AppError('La vida útil (años) debe ser mayor que cero');
  if (!Number.isFinite(meses) || meses <= 0) throw new AppError('Los meses del período deben ser mayores que cero');

  const monto = ((costo - residual) / (vidaAnios * 12)) * meses;
  if (!(monto > 0)) throw new AppError('El monto de depreciación calculado no es válido');
  const descripcion = String(data.descripcion || '').trim() || `Ajuste por depreciación de ${activo.nombre} del período`;
  return createAsiento(empresaId, {
    fecha, tipo: 'ajuste', descripcion, lineas: [
      { cuenta_id: gastoId, debe: monto, haber: 0 },
      { cuenta_id: acumId, debe: 0, haber: monto }
    ]
  }, {
    origen_ajuste: 'depreciacion',
    parametros: {
      activo_cuenta_id: activoId, depreciacion_acumulada_cuenta_id: acumId, gasto_cuenta_id: gastoId,
      costo, valor_residual: residual, vida_util_anios: vidaAnios, meses, monto
    }
  });
}

export async function createAjusteDiferido(empresaId, data) {
  const fecha = String(data?.fecha || '').slice(0, 10);
  if (!fechaValida(fecha)) throw new AppError('Fecha inválida');
  const activoId = Number(data.activo_cuenta_id);
  const gastoId = Number(data.gasto_cuenta_id);
  const activo = await db.get('SELECT * FROM cuentas WHERE id = ? AND empresa_id = ?', [activoId, empresaId]);
  const gasto = await db.get('SELECT * FROM cuentas WHERE id = ? AND empresa_id = ?', [gastoId, empresaId]);
  if (!activo || !gasto) throw new AppError('Debe seleccionar cuentas válidas de la empresa');
  if (activo.tipo !== 'ACTIVO' || activo.grupo !== 'diferido' || Number(activo.es_contra) === 1) {
    throw new AppError('La cuenta de activo diferido debe ser una cuenta de ACTIVO del grupo DIFERIDO');
  }
  if (gasto.tipo !== 'GASTO') throw new AppError('La cuenta de gasto debe ser de tipo GASTO');

  let monto;
  let parametros = { activo_cuenta_id: activoId, gasto_cuenta_id: gastoId };
  if (data.monto !== undefined && data.monto !== null && data.monto !== '') {
    monto = Number(data.monto);
    parametros.monto = monto;
    parametros.modalidad = 'directo';
  } else {
    const total = Number(data.monto_total);
    const mesesTotal = Number(data.meses_total);
    const mesesConsumidos = Number(data.meses_consumidos);
    if (!Number.isFinite(total) || total <= 0) throw new AppError('El monto total del prepago debe ser mayor que cero');
    if (!Number.isFinite(mesesTotal) || mesesTotal <= 0) throw new AppError('Los meses del prepago deben ser mayores que cero');
    if (!Number.isFinite(mesesConsumidos) || mesesConsumidos < 0) throw new AppError('Los meses consumidos no pueden ser negativos');
    if (mesesConsumidos > mesesTotal) throw new AppError('Los meses consumidos no pueden exceder los meses del prepago');
    monto = (total / mesesTotal) * mesesConsumidos;
    parametros = { ...parametros, modalidad: 'meses', monto_total: total, meses_total: mesesTotal, meses_consumidos: mesesConsumidos, monto };
  }
  if (!Number.isFinite(monto) || monto <= 0) throw new AppError('El monto a amortizar debe ser mayor que cero');
  const descripcion = String(data.descripcion || '').trim() || `Ajuste de activo diferido: ${activo.nombre} del período`;
  return createAsiento(empresaId, {
    fecha, tipo: 'ajuste', descripcion, lineas: [
      { cuenta_id: gastoId, debe: monto, haber: 0 },
      { cuenta_id: activoId, debe: 0, haber: monto }
    ]
  }, { origen_ajuste: 'diferido', parametros });
}

// ---------------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------------

const RANK_TIPO = { ACTIVO: 1, GASTO: 2, PASIVO: 3, INGRESO: 4, PATRIMONIO: 5 };
const RANK_GRUPO = { circulante: 1, no_corriente: 2, diferido: 3, capital_social: 1, capital_contable: 2, ingreso: 1, gasto: 1 };

function ordenarCuentas(accounts) {
  return [...accounts].sort((a, b) => {
    const t = (RANK_TIPO[a.tipo] || 9) - (RANK_TIPO[b.tipo] || 9);
    if (t) return t;
    const g = (RANK_GRUPO[a.grupo] || 9) - (RANK_GRUPO[b.grupo] || 9);
    if (g) return g;
    return String(a.codigo).localeCompare(String(b.codigo));
  });
}

async function cuentasConSaldos(empresaId, { desde, hasta } = {}, ex = db) {
  const where = ['a.empresa_id = ?'];
  const params = [empresaId];
  if (desde) { where.push('a.fecha >= ?'); params.push(desde); }
  if (hasta) { where.push('a.fecha <= ?'); params.push(hasta); }
  const rows = await ex.query(`
    SELECT c.*, COALESCE(s.debe, 0) AS debe, COALESCE(s.haber, 0) AS haber
    FROM cuentas c
    LEFT JOIN (
      SELECT l.cuenta_id, SUM(l.debe) AS debe, SUM(l.haber) AS haber
      FROM asiento_lineas l JOIN asientos a ON a.id = l.asiento_id
      WHERE ${where.join(' AND ')}
      GROUP BY l.cuenta_id
    ) s ON s.cuenta_id = c.id
    WHERE c.empresa_id = ?
    ORDER BY c.orden, c.codigo`, [...params, empresaId]);
  return rows.map((r) => ({
    ...r,
    id: Number(r.id),
    empresa_id: Number(r.empresa_id),
    es_contra: Number(r.es_contra),
    orden: Number(r.orden),
    cuenta_vinculada_id: r.cuenta_vinculada_id === null || r.cuenta_vinculada_id === undefined ? null : Number(r.cuenta_vinculada_id),
    debe: NUM(r.debe),
    haber: NUM(r.haber)
  }));
}

async function fechaReporte(empresaId, hasta) {
  if (hasta) return String(hasta).slice(0, 10);
  const row = await db.get('SELECT MAX(fecha) AS m FROM asientos WHERE empresa_id = ?', [empresaId]);
  return (row && row.m) ? row.m : hoyIso();
}

export async function getPeriodos(empresaId) {
  const rows = await db.query('SELECT fecha FROM asientos WHERE empresa_id = ? ORDER BY fecha', [empresaId]);
  const map = new Map();
  for (const r of rows) {
    const key = String(r.fecha).slice(0, 7);
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()].map(([key, count]) => {
    const [y, m] = key.split('-').map(Number);
    return {
      key,
      label: `${MESES[m - 1]} ${y}`,
      desde: `${key}-01`,
      hasta: `${key}-${ultimoDia(y, m)}`,
      asientos: count
    };
  }).sort((a, b) => b.key.localeCompare(a.key));
}

export async function getResumen(empresaId) {
  const empresa = await getEmpresa(empresaId);
  const cuentas = await db.get('SELECT COUNT(*) AS n FROM cuentas WHERE empresa_id = ?', [empresaId]);
  const asientos = await db.get('SELECT COUNT(*) AS n FROM asientos WHERE empresa_id = ?', [empresaId]);
  const diario = await db.get('SELECT COUNT(*) AS n FROM asientos WHERE empresa_id = ? AND tipo = ?', [empresaId, 'diario']);
  const ajustes = await db.get('SELECT COUNT(*) AS n FROM asientos WHERE empresa_id = ? AND tipo = ?', [empresaId, 'ajuste']);
  const periodos = await getPeriodos(empresaId);
  return {
    empresa,
    cuentas: Number(cuentas?.n || 0),
    asientos: Number(asientos?.n || 0),
    diario: Number(diario?.n || 0),
    ajustes: Number(ajustes?.n || 0),
    periodos
  };
}

export async function mayorizacion(empresaId, options = {}) {
  const { desde, hasta } = options;
  const empresa = await getEmpresa(empresaId);
  const where = ['a.empresa_id = ?'];
  const params = [empresaId];
  if (desde) { where.push('a.fecha >= ?'); params.push(desde); }
  if (hasta) { where.push('a.fecha <= ?'); params.push(hasta); }
  const rows = await db.query(`
    SELECT l.cuenta_id, l.debe, l.haber
    FROM asiento_lineas l JOIN asientos a ON a.id = l.asiento_id
    WHERE ${where.join(' AND ')}
    ORDER BY a.fecha, a.id, l.orden, l.id`, params);
  const map = new Map();
  for (const r of rows) {
    const id = Number(r.cuenta_id);
    if (!map.has(id)) map.set(id, { debe: [], haber: [], totalDebe: 0, totalHaber: 0 });
    const m = map.get(id);
    const d = NUM(r.debe);
    const h = NUM(r.haber);
    if (d > 0) { m.debe.push(d); m.totalDebe += d; }
    if (h > 0) { m.haber.push(h); m.totalHaber += h; }
  }
  const cuentas = await cuentasConSaldos(empresaId, {}, db);
  const seleccion = ordenarCuentas(cuentas.filter((c) => map.has(c.id)));
  const items = seleccion.map((c) => {
    const m = map.get(c.id);
    const saldo = m.totalDebe - m.totalHaber;
    return {
      id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, grupo: c.grupo,
      debe: m.debe, haber: m.haber, totalDebe: m.totalDebe, totalHaber: m.totalHaber,
      saldo, saldoTipo: saldo > EPS ? 'deudor' : (saldo < -EPS ? 'acreedor' : 'cero')
    };
  });
  const totalDebe = items.reduce((s, c) => s + c.totalDebe, 0);
  const totalHaber = items.reduce((s, c) => s + c.totalHaber, 0);
  const fecha = await fechaReporte(empresaId, hasta);
  return {
    empresa: { id: empresa.id, nombre: empresa.nombre },
    titulo: 'Esquemas de Mayor (Mayorización)',
    fechaTexto: `Al ${fechaLarga(fecha)}`,
    fecha, cuentas: items, totalDebe, totalHaber,
    cuadra: Math.abs(totalDebe - totalHaber) < 0.01, moneda: 'CRC'
  };
}

export async function balanceComprobacion(empresaId, options = {}) {
  const { hasta } = options;
  const empresa = await getEmpresa(empresaId);
  const cuentas = await cuentasConSaldos(empresaId, { hasta }, db);
  const items = cuentas
    .map((c) => ({ ...c, saldo: c.debe - c.haber }))
    .filter((c) => Math.abs(c.saldo) > EPS)
    .map((c) => ({
      id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, grupo: c.grupo,
      estado: c.estado, columna: c.saldo > 0 ? 'debe' : 'haber', monto: Math.abs(c.saldo), saldo: c.saldo
    }));
  const ordenadas = ordenarCuentas(items).map((c) => ({
    id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, grupo: c.grupo,
    estado: c.estado, columna: c.columna, monto: c.monto
  }));
  const totalDebe = ordenadas.filter((c) => c.columna === 'debe').reduce((s, c) => s + c.monto, 0);
  const totalHaber = ordenadas.filter((c) => c.columna === 'haber').reduce((s, c) => s + c.monto, 0);
  const fecha = await fechaReporte(empresaId, hasta);
  return {
    empresa: { id: empresa.id, nombre: empresa.nombre },
    titulo: 'Balance de Comprobación Ajustado',
    fechaTexto: `Al ${fechaLarga(fecha)}`,
    fecha, cuentas: ordenadas, totalDebe, totalHaber,
    cuadra: Math.abs(totalDebe - totalHaber) < 0.01, moneda: 'CRC'
  };
}

export async function estadoResultados(empresaId, options = {}) {
  const { desde, hasta } = options;
  const empresa = await getEmpresa(empresaId);
  const cuentas = await cuentasConSaldos(empresaId, { desde, hasta }, db);
  const ingresos = cuentas
    .filter((c) => c.tipo === 'INGRESO')
    .map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.haber - c.debe }))
    .filter((c) => Math.abs(c.monto) > EPS);
  const gastos = cuentas
    .filter((c) => c.tipo === 'GASTO')
    .map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.debe - c.haber }))
    .filter((c) => Math.abs(c.monto) > EPS);
  const totalIngresos = ingresos.reduce((s, c) => s + c.monto, 0);
  const totalGastos = gastos.reduce((s, c) => s + c.monto, 0);
  const utilidad = totalIngresos - totalGastos;
  const fecha = await fechaReporte(empresaId, hasta);
  return {
    empresa: { id: empresa.id, nombre: empresa.nombre },
    titulo: 'Estado de Resultados',
    fechaTexto: `Al ${fechaLarga(fecha)}`,
    fecha, ingresos, gastos, totalIngresos, totalGastos, utilidad,
    esUtilidad: utilidad >= 0, moneda: 'CRC'
  };
}

export async function estadoSituacion(empresaId, options = {}) {
  const { hasta } = options;
  const empresa = await getEmpresa(empresaId);
  const cuentas = (await cuentasConSaldos(empresaId, { hasta }, db)).map((c) => ({ ...c, saldo: c.debe - c.haber }));

  const activosCirculantes = cuentas
    .filter((c) => c.tipo === 'ACTIVO' && c.grupo === 'circulante' && !c.es_contra && Math.abs(c.saldo) > EPS)
    .map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.saldo }));

  const activosNC = cuentas.filter((c) => c.tipo === 'ACTIVO' && c.grupo === 'no_corriente' && !c.es_contra);
  const contraNC = cuentas.filter((c) => c.tipo === 'ACTIVO' && c.es_contra);
  const usados = new Set();
  const activosNoCorrientes = [];
  for (const a of activosNC) {
    const contras = contraNC.filter((c) => c.cuenta_vinculada_id === a.id && Math.abs(c.haber - c.debe) > EPS);
    contras.forEach((c) => usados.add(c.id));
    const monto = a.saldo;
    const depTotal = contras.reduce((s, c) => s + (c.haber - c.debe), 0);
    if (Math.abs(monto) > EPS || Math.abs(depTotal) > EPS) {
      activosNoCorrientes.push({
        id: a.id, codigo: a.codigo, nombre: a.nombre, monto,
        depreciaciones: contras.map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.haber - c.debe })),
        neto: monto - depTotal
      });
    }
  }
  const contrasSinVincular = contraNC.filter((c) => !usados.has(c.id) && Math.abs(c.haber - c.debe) > EPS);
  for (const c of contrasSinVincular) {
    activosNoCorrientes.push({
      id: c.id, codigo: c.codigo, nombre: c.nombre, monto: 0,
      depreciaciones: [{ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.haber - c.debe }],
      neto: -(c.haber - c.debe), esContraSuelta: true
    });
  }

  const activosDiferidos = cuentas
    .filter((c) => c.tipo === 'ACTIVO' && c.grupo === 'diferido' && !c.es_contra && Math.abs(c.saldo) > EPS)
    .map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.saldo }));

  const totalActivoCirculante = activosCirculantes.reduce((s, c) => s + c.monto, 0);
  const totalActivosNoCorrientes = activosNoCorrientes.reduce((s, c) => s + c.neto, 0);
  const totalActivosDiferidos = activosDiferidos.reduce((s, c) => s + c.monto, 0);
  const totalActivos = totalActivoCirculante + totalActivosNoCorrientes + totalActivosDiferidos;

  const pasivo = (grupo) => cuentas
    .filter((c) => c.tipo === 'PASIVO' && c.grupo === grupo && Math.abs(c.haber - c.debe) > EPS)
    .map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.haber - c.debe }));
  const pasivosCirculantes = pasivo('circulante');
  const pasivosNoCorrientes = pasivo('no_corriente');
  const pasivosDiferidos = pasivo('diferido');
  const totalPasivosCirculantes = pasivosCirculantes.reduce((s, c) => s + c.monto, 0);
  const totalPasivosNoCorrientes = pasivosNoCorrientes.reduce((s, c) => s + c.monto, 0);
  const totalPasivosDiferidos = pasivosDiferidos.reduce((s, c) => s + c.monto, 0);
  const totalPasivos = totalPasivosCirculantes + totalPasivosNoCorrientes + totalPasivosDiferidos;

  const capitalSocialItems = cuentas
    .filter((c) => c.tipo === 'PATRIMONIO' && c.grupo === 'capital_social' && Math.abs(c.haber - c.debe) > EPS)
    .map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.haber - c.debe }));
  const capitalContableItems = cuentas
    .filter((c) => c.tipo === 'PATRIMONIO' && c.grupo === 'capital_contable' && Math.abs(c.haber - c.debe) > EPS)
    .map((c) => ({ id: c.id, codigo: c.codigo, nombre: c.nombre, monto: c.haber - c.debe }));

  const totalIngresos = cuentas
    .filter((c) => c.tipo === 'INGRESO')
    .reduce((s, c) => s + (c.haber - c.debe), 0);
  const totalGastos = cuentas
    .filter((c) => c.tipo === 'GASTO')
    .reduce((s, c) => s + (c.debe - c.haber), 0);
  const utilidadPeriodo = totalIngresos - totalGastos;

  const totalCapitalSocial = capitalSocialItems.reduce((s, c) => s + c.monto, 0);
  const totalCapitalContable = capitalContableItems.reduce((s, c) => s + c.monto, 0) + utilidadPeriodo;
  const totalCapital = totalCapitalSocial + totalCapitalContable;
  const totalPasivoCapital = totalPasivos + totalCapital;
  const fecha = await fechaReporte(empresaId, hasta);
  return {
    empresa: { id: empresa.id, nombre: empresa.nombre },
    titulo: 'Balance de Situación',
    fechaTexto: `Al ${fechaLarga(fecha)}`,
    fecha,
    activosCirculantes, totalActivoCirculante,
    activosNoCorrientes, totalActivosNoCorrientes,
    activosDiferidos, totalActivosDiferidos,
    totalActivos,
    pasivosCirculantes, totalPasivosCirculantes,
    pasivosNoCorrientes, totalPasivosNoCorrientes,
    pasivosDiferidos, totalPasivosDiferidos,
    totalPasivos,
    capitalSocialItems, totalCapitalSocial,
    capitalContableItems, utilidadPeriodo, totalCapitalContable,
    totalCapital, totalPasivoCapital,
    cuadra: Math.abs(totalActivos - totalPasivoCapital) < 0.01,
    moneda: 'CRC'
  };
}
