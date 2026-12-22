import { db } from './db.js';
import {
  createEmpresa,
  createAsiento,
  createAjusteDepreciacion,
  createAjusteDiferido,
  listCuentas
} from './accounting.js';

// Empresas de demostración (al menos 5, de servicio)
const EMPRESAS_DEMO = [
  {
    nombre: 'Otra Teja, S.A.',
    cedula_juridica: '3-101-555555',
    telefono: '2222-0001',
    provincia: 'San José',
    canton: 'San José',
    distrito: 'Merced',
    direccion: '200 m este del Parque Central, San José',
    codigo_actividad: '70201'
  },
  {
    nombre: 'Servicios Integrales del Valle S.A.',
    cedula_juridica: '3-101-666666',
    telefono: '2222-0002',
    provincia: 'Alajuela',
    canton: 'Alajuela',
    distrito: 'Alajuela',
    direccion: '100 m norte de la Municipalidad de Alajuela',
    codigo_actividad: '70201'
  },
  {
    nombre: 'Consultoría Financiera Omega S.A.',
    cedula_juridica: '3-101-777777',
    telefono: '2222-0003',
    provincia: 'Heredia',
    canton: 'Heredia',
    distrito: 'Heredia',
    direccion: 'Frente al Banco Nacional, Heredia',
    codigo_actividad: '70201'
  },
  {
    nombre: 'Estudio Contable Beta S.A.',
    cedula_juridica: '3-101-888888',
    telefono: '2222-0004',
    provincia: 'Cartago',
    canton: 'Cartago',
    distrito: 'Cartago',
    direccion: '50 m sur de la Basílica de Los Ángeles, Cartago',
    codigo_actividad: '69202'
  },
  {
    nombre: 'Soluciones Tecnológicas Gamma S.A.',
    cedula_juridica: '3-101-999999',
    telefono: '2222-0005',
    provincia: 'San José',
    canton: 'Escazú',
    distrito: 'Escazú',
    direccion: 'Plaza Escazú, segundo piso, Escazú',
    codigo_actividad: '62010'
  }
];

async function mapaCodigos(empresaId) {
  const cuentas = await listCuentas(empresaId);
  const m = new Map();
  for (const c of cuentas) m.set(c.codigo, c.id);
  return m;
}

function cuenta(mapa, codigo) {
  const id = mapa.get(codigo);
  if (!id) throw new Error(`Cuenta de catálogo no encontrada: ${codigo}`);
  return id;
}

async function seedOtraTeja(empresaId) {
  const m = await mapaCodigos(empresaId);
  const C = (codigo) => cuenta(m, codigo);
  const fecha = (d) => `2015-09-${String(d).padStart(2, '0')}`;

  const diario = [
    { d: 1, desc: 'Registra asiento de apertura de empresa, según aporte de socios.', lineas: [
      [C('110505'), 450000, 0], [C('150515'), 850000, 0], [C('150505'), 975000, 0], [C('310505'), 0, 2275000]
    ] },
    { d: 3, desc: 'Compra de materiales de limpieza y suministros de oficina en efectivo', lineas: [
      [C('140505'), 15000, 0], [C('140510'), 10000, 0], [C('110505'), 0, 25000]
    ] },
    { d: 4, desc: 'Pago de prima de seguros de incendio y de vehículo', lineas: [
      [C('160505'), 7000, 0], [C('160510'), 12000, 0], [C('110505'), 0, 19000]
    ] },
    { d: 5, desc: 'Pago de alquiler de sucursal por seis meses', lineas: [
      [C('160515'), 20000, 0], [C('110505'), 0, 20000]
    ] },
    { d: 8, desc: 'Inversión a seis meses al 6% anual', lineas: [
      [C('120505'), 5000, 0], [C('110505'), 0, 5000]
    ] },
    { d: 10, desc: 'Venta de servicios a contado y a crédito a Audaces SRL', lineas: [
      [C('110505'), 259000, 0], [C('130505'), 111000, 0], [C('410505'), 0, 370000]
    ] },
    { d: 12, desc: 'Adiciones al edificio con hipoteca al 12% anual', lineas: [
      [C('150505'), 135000, 0], [C('220505'), 0, 135000]
    ] },
    { d: 15, desc: 'Venta de servicios que nos cancelan por adelantado, a prestar en dos meses', lineas: [
      [C('110505'), 75000, 0], [C('230505'), 0, 75000]
    ] },
    { d: 16, desc: 'Cancela salarios correspondientes a la primera quincena de setiembre', lineas: [
      [C('510505'), 20000, 0], [C('110505'), 0, 20000]
    ] },
    { d: 19, desc: 'Abono a cuenta servicios a crédito el 10 de setiembre a Audaces SRL', lineas: [
      [C('110505'), 100000, 0], [C('130505'), 0, 100000]
    ] },
    { d: 21, desc: 'Compra de equipo de oficina a crédito', lineas: [
      [C('150525'), 90000, 0], [C('210505'), 0, 90000]
    ] },
    { d: 23, desc: 'Abono del 50% de la compra a crédito del equipo de oficina del 21/09', lineas: [
      [C('210505'), 45000, 0], [C('110505'), 0, 45000]
    ] }
  ];

  for (const e of diario) {
    await createAsiento(empresaId, {
      fecha: fecha(e.d), tipo: 'diario', descripcion: e.desc,
      lineas: e.lineas.map(([cuenta_id, debe, haber]) => ({ cuenta_id, debe, haber }))
    });
  }

  // ---- Ajustes automáticos de depreciación (30/09/2015)
  await createAjusteDepreciacion(empresaId, {
    fecha: '2015-09-30', activo_cuenta_id: C('150515'), depreciacion_acumulada_cuenta_id: C('150520'),
    gasto_cuenta_id: C('510540'), costo: 850000, valor_residual: 50000, vida_util_anios: 5, meses: 1,
    descripcion: 'Registra ajuste por depreciación de equipo de cómputo setiembre'
  });
  await createAjusteDepreciacion(empresaId, {
    fecha: '2015-09-30', activo_cuenta_id: C('150505'), depreciacion_acumulada_cuenta_id: C('150510'),
    gasto_cuenta_id: C('510545'), costo: 975000, valor_residual: 0, vida_util_anios: 10, meses: 1,
    descripcion: 'Registra ajuste por depreciación de edificio setiembre'
  });
  await createAjusteDepreciacion(empresaId, {
    fecha: '2015-09-30', activo_cuenta_id: C('150525'), depreciacion_acumulada_cuenta_id: C('150530'),
    gasto_cuenta_id: C('510550'), costo: 90000, valor_residual: 5000, vida_util_anios: 10, meses: 1,
    descripcion: 'Registra ajuste por depreciación de equipo de oficina setiembre'
  });

  // ---- Ajustes automáticos de activo diferido (30/09/2015)
  await createAjusteDiferido(empresaId, {
    fecha: '2015-09-30', activo_cuenta_id: C('160505'), gasto_cuenta_id: C('510530'),
    monto_total: 7000, meses_total: 6, meses_consumidos: 1,
    descripcion: 'Ajuste gasto por seguro contra incendio pagado por adelantado setiembre'
  });
  await createAjusteDiferido(empresaId, {
    fecha: '2015-09-30', activo_cuenta_id: C('160510'), gasto_cuenta_id: C('510535'),
    monto_total: 12000, meses_total: 9, meses_consumidos: 1,
    descripcion: 'Ajuste gasto por seguro de vehículo pagado por adelantado setiembre'
  });
  await createAjusteDiferido(empresaId, {
    fecha: '2015-09-30', activo_cuenta_id: C('160515'), gasto_cuenta_id: C('510525'),
    monto_total: 20000, meses_total: 6, meses_consumidos: 1,
    descripcion: 'Ajuste gasto por alquiler setiembre'
  });

  // ---- Ajustes manuales del ejemplo del curso
  const interesCobrar = 5000 * 0.06 / 360 * 23;
  await createAsiento(empresaId, {
    fecha: '2015-09-30', tipo: 'ajuste',
    descripcion: 'Ajusta intereses ganados sobre la inversión setiembre, del 8 al 30/9 6% anual',
    lineas: [
      { cuenta_id: C('130515'), debe: interesCobrar, haber: 0 },
      { cuenta_id: C('410515'), debe: 0, haber: interesCobrar }
    ]
  });
  await createAsiento(empresaId, {
    fecha: '2015-09-30', tipo: 'ajuste',
    descripcion: 'Registra ajuste por intereses pagaderos mensualmente de la hipoteca por pagar al 12%, por ₡135.000,00, del 12 al 30/9',
    lineas: [
      { cuenta_id: C('510520'), debe: 855, haber: 0 },
      { cuenta_id: C('210515'), debe: 0, haber: 855 }
    ]
  });
  await createAsiento(empresaId, {
    fecha: '2015-09-30', tipo: 'ajuste',
    descripcion: 'Ajuste de ingresos cobrados por anticipado a setiembre 2015',
    lineas: [
      { cuenta_id: C('230505'), debe: 37500, haber: 0 },
      { cuenta_id: C('410505'), debe: 0, haber: 37500 }
    ]
  });
  await createAsiento(empresaId, {
    fecha: '2015-09-30', tipo: 'ajuste',
    descripcion: 'Registra gasto de material de limpieza y suministros de oficina setiembre',
    lineas: [
      { cuenta_id: C('510510'), debe: 4000, haber: 0 },
      { cuenta_id: C('510515'), debe: 2000, haber: 0 },
      { cuenta_id: C('140505'), debe: 0, haber: 4000 },
      { cuenta_id: C('140510'), debe: 0, haber: 2000 }
    ]
  });
}

async function seedEmpresaSimple(empresaId, factor) {
  const m = await mapaCodigos(empresaId);
  const C = (codigo) => cuenta(m, codigo);
  const base = 500000 * factor;
  await createAsiento(empresaId, {
    fecha: '2026-02-05', tipo: 'diario', descripcion: 'Asiento de apertura: aporte de socios en efectivo',
    lineas: [
      { cuenta_id: C('110505'), debe: base, haber: 0 },
      { cuenta_id: C('310505'), debe: 0, haber: base }
    ]
  });
  await createAsiento(empresaId, {
    fecha: '2026-02-10', tipo: 'diario', descripcion: 'Prestación de servicios profesionales al contado',
    lineas: [
      { cuenta_id: C('110505'), debe: base * 0.6, haber: 0 },
      { cuenta_id: C('410510'), debe: 0, haber: base * 0.6 }
    ]
  });
  await createAsiento(empresaId, {
    fecha: '2026-02-15', tipo: 'diario', descripcion: 'Pago de salarios de la primera quincena de febrero',
    lineas: [
      { cuenta_id: C('510505'), debe: base * 0.16, haber: 0 },
      { cuenta_id: C('110505'), debe: 0, haber: base * 0.16 }
    ]
  });
}

export async function seedIfEmpty() {
  const row = await db.get('SELECT COUNT(*) AS n FROM empresas');
  if (Number(row?.n || 0) > 0) return { seeded: false };

  const ids = [];
  for (const emp of EMPRESAS_DEMO) {
    const creada = await createEmpresa(emp);
    ids.push(creada.id);
  }
  await seedOtraTeja(ids[0]);
  for (let i = 1; i < ids.length; i++) {
    await seedEmpresaSimple(ids[i], i === 1 ? 1 : (0.8 + i * 0.1));
  }
  return { seeded: true, empresas: ids.length };
}
