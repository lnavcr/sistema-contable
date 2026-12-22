// Catálogo básico reducido de cuentas.
// Está basado en el PUC comercial (Semana 15) y en las cuentas usadas
// en los ejemplos del curso (Otra Teja, Zapatitos, etc.).

export const TIPOS = ['ACTIVO', 'PASIVO', 'PATRIMONIO', 'INGRESO', 'GASTO'];

export const GRUPOS_POR_TIPO = {
  ACTIVO: [
    { value: 'circulante', label: 'Activ. circulante' },
    { value: 'no_corriente', label: 'Activ. no corriente' },
    { value: 'diferido', label: 'Activo diferido' }
  ],
  PASIVO: [
    { value: 'circulante', label: 'Pasivo circulante' },
    { value: 'no_corriente', label: 'Pasivo no corriente' },
    { value: 'diferido', label: 'Pasivo diferido' }
  ],
  PATRIMONIO: [
    { value: 'capital_social', label: 'Capital social' },
    { value: 'capital_contable', label: 'Capital contable' }
  ],
  INGRESO: [{ value: 'ingreso', label: 'Ingreso' }],
  GASTO: [{ value: 'gasto', label: 'Gasto' }]
};

export const NATURALEZA_POR_TIPO = {
  ACTIVO: 'deudora',
  PASIVO: 'acreedora',
  PATRIMONIO: 'acreedora',
  INGRESO: 'acreedora',
  GASTO: 'deudora'
};

export const ESTADO_POR_TIPO = {
  ACTIVO: 'ES',
  PASIVO: 'ES',
  PATRIMONIO: 'ES',
  INGRESO: 'ER',
  GASTO: 'ER'
};

// es_contra = 1 => cuenta de depreciación acumulada (contra-activo)
// vinculado = código de la cuenta de activo a la que se asocia
export const CATALOGO_BASE = [
  // ---- Activos circulantes
  { codigo: '110505', nombre: 'Efectivo', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '111005', nombre: 'Bancos', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '120505', nombre: 'Inversión a corto plazo', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '130505', nombre: 'Cuentas por cobrar', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '130510', nombre: 'Documentos por cobrar', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '130515', nombre: 'Intereses acumulados por cobrar', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '130520', nombre: 'Préstamo por cobrar', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '140505', nombre: 'Materiales de limpieza', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '140510', nombre: 'Suministros de oficina', tipo: 'ACTIVO', grupo: 'circulante' },
  { codigo: '140515', nombre: 'Inventario de mercancías', tipo: 'ACTIVO', grupo: 'circulante' },

  // ---- Activos no corrientes
  { codigo: '150505', nombre: 'Edificio', tipo: 'ACTIVO', grupo: 'no_corriente' },
  { codigo: '150510', nombre: 'Depreciación acumulada de edificio', tipo: 'ACTIVO', grupo: 'no_corriente', es_contra: 1, vinculado: '150505' },
  { codigo: '150515', nombre: 'Equipo de cómputo', tipo: 'ACTIVO', grupo: 'no_corriente' },
  { codigo: '150520', nombre: 'Depreciación acumulada de equipo de cómputo', tipo: 'ACTIVO', grupo: 'no_corriente', es_contra: 1, vinculado: '150515' },
  { codigo: '150525', nombre: 'Equipo de oficina', tipo: 'ACTIVO', grupo: 'no_corriente' },
  { codigo: '150530', nombre: 'Depreciación acumulada de equipo de oficina', tipo: 'ACTIVO', grupo: 'no_corriente', es_contra: 1, vinculado: '150525' },
  { codigo: '150535', nombre: 'Equipo de transporte', tipo: 'ACTIVO', grupo: 'no_corriente' },
  { codigo: '150540', nombre: 'Depreciación acumulada de equipo de transporte', tipo: 'ACTIVO', grupo: 'no_corriente', es_contra: 1, vinculado: '150535' },
  { codigo: '150545', nombre: 'Maquinaria', tipo: 'ACTIVO', grupo: 'no_corriente' },
  { codigo: '150550', nombre: 'Depreciación acumulada de maquinaria', tipo: 'ACTIVO', grupo: 'no_corriente', es_contra: 1, vinculado: '150545' },
  { codigo: '150555', nombre: 'Mobiliario y equipo', tipo: 'ACTIVO', grupo: 'no_corriente' },
  { codigo: '150560', nombre: 'Depreciación acumulada de mobiliario y equipo', tipo: 'ACTIVO', grupo: 'no_corriente', es_contra: 1, vinculado: '150555' },

  // ---- Activos diferidos
  { codigo: '160505', nombre: 'Seguro contra incendio pagado por adelantado', tipo: 'ACTIVO', grupo: 'diferido' },
  { codigo: '160510', nombre: 'Seguro de vehículo pagado por adelantado', tipo: 'ACTIVO', grupo: 'diferido' },
  { codigo: '160515', nombre: 'Alquiler pagado por adelantado', tipo: 'ACTIVO', grupo: 'diferido' },
  { codigo: '160520', nombre: 'Gastos pagados por anticipado', tipo: 'ACTIVO', grupo: 'diferido' },

  // ---- Pasivos circulantes
  { codigo: '210505', nombre: 'Cuentas por pagar', tipo: 'PASIVO', grupo: 'circulante' },
  { codigo: '210510', nombre: 'Documentos por pagar', tipo: 'PASIVO', grupo: 'circulante' },
  { codigo: '210515', nombre: 'Intereses acumulados por pagar', tipo: 'PASIVO', grupo: 'circulante' },
  { codigo: '210520', nombre: 'Obligaciones laborales', tipo: 'PASIVO', grupo: 'circulante' },

  // ---- Pasivos no corrientes
  { codigo: '220505', nombre: 'Hipoteca por pagar', tipo: 'PASIVO', grupo: 'no_corriente' },
  { codigo: '220510', nombre: 'Préstamo por pagar', tipo: 'PASIVO', grupo: 'no_corriente' },

  // ---- Pasivos diferidos
  { codigo: '230505', nombre: 'Ingreso por servicios cobrados por adelantado', tipo: 'PASIVO', grupo: 'diferido' },
  { codigo: '230510', nombre: 'Ingresos cobrados por anticipado', tipo: 'PASIVO', grupo: 'diferido' },

  // ---- Patrimonio
  { codigo: '310505', nombre: 'Capital social', tipo: 'PATRIMONIO', grupo: 'capital_social' },
  { codigo: '310510', nombre: 'Utilidades retenidas', tipo: 'PATRIMONIO', grupo: 'capital_contable' },

  // ---- Ingresos
  { codigo: '410505', nombre: 'Ingreso por servicios de asesoría', tipo: 'INGRESO', grupo: 'ingreso' },
  { codigo: '410510', nombre: 'Ingreso por servicios', tipo: 'INGRESO', grupo: 'ingreso' },
  { codigo: '410515', nombre: 'Intereses ganados', tipo: 'INGRESO', grupo: 'ingreso' },
  { codigo: '410520', nombre: 'Ventas', tipo: 'INGRESO', grupo: 'ingreso' },
  { codigo: '410525', nombre: 'Otros ingresos', tipo: 'INGRESO', grupo: 'ingreso' },

  // ---- Gastos
  { codigo: '510505', nombre: 'Salarios pagados', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510510', nombre: 'Gasto material de limpieza', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510515', nombre: 'Gasto suministros de oficina', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510520', nombre: 'Gasto por intereses', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510525', nombre: 'Gasto por alquiler', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510530', nombre: 'Gasto por seguro de incendio', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510535', nombre: 'Gasto por seguro de vehículo', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510540', nombre: 'Depreciación de equipo de cómputo', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510545', nombre: 'Depreciación de edificio', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510550', nombre: 'Depreciación de equipo de oficina', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510555', nombre: 'Depreciación de equipo de transporte', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510560', nombre: 'Depreciación de maquinaria', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510565', nombre: 'Depreciación de mobiliario y equipo', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510570', nombre: 'Gasto por seguros', tipo: 'GASTO', grupo: 'gasto' },
  { codigo: '510575', nombre: 'Gastos generales', tipo: 'GASTO', grupo: 'gasto' }
].map((c, i) => ({
  ...c,
  orden: i + 1,
  naturaleza: c.es_contra ? 'acreedora' : NATURALEZA_POR_TIPO[c.tipo],
  estado: ESTADO_POR_TIPO[c.tipo],
  es_contra: c.es_contra ? 1 : 0,
  vinculado: c.vinculado || null
}));

export function normalizarCuenta(c) {
  const tipo = String(c.tipo || '').toUpperCase();
  const esContra = c.es_contra ? 1 : 0;
  return {
    codigo: String(c.codigo || '').trim(),
    nombre: String(c.nombre || '').trim(),
    tipo,
    grupo: String(c.grupo || '').trim(),
    naturaleza: esContra ? 'acreedora' : (c.naturaleza || NATURALEZA_POR_TIPO[tipo]),
    estado: c.estado || ESTADO_POR_TIPO[tipo],
    es_contra: esContra,
    cuenta_vinculada_id: c.cuenta_vinculada_id || null
  };
}
