import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

let backend = 'sqlite';
let rawSqlite = null;
let pgPool = null;
let defaultExec = null;

function normalizeParams(params) {
  if (!params) return [];
  return params.map((v) => (v === undefined ? null : (typeof v === 'boolean' ? (v ? 1 : 0) : v)));
}

function toPgSql(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

function makeSqliteExec(raw) {
  return {
    async query(sql, params = []) {
      const st = raw.prepare(sql);
      return st.all(...normalizeParams(params));
    },
    async get(sql, params = []) {
      const st = raw.prepare(sql);
      return st.get(...normalizeParams(params));
    },
    async run(sql, params = []) {
      const st = raw.prepare(sql);
      const r = st.run(...normalizeParams(params));
      return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
    },
    async insert(sql, params = []) {
      const st = raw.prepare(sql);
      const r = st.run(...normalizeParams(params));
      return Number(r.lastInsertRowid);
    },
    async exec(sql) {
      raw.exec(sql);
    }
  };
}

function makePgExec(clientOrPool) {
  const target = clientOrPool;
  return {
    async query(sql, params = []) {
      const r = await target.query(toPgSql(sql), normalizeParams(params));
      return r.rows;
    },
    async get(sql, params = []) {
      const r = await target.query(toPgSql(sql), normalizeParams(params));
      return r.rows[0];
    },
    async run(sql, params = []) {
      const r = await target.query(toPgSql(sql), normalizeParams(params));
      return { changes: r.rowCount, lastId: null };
    },
    async insert(sql, params = []) {
      const r = await target.query(toPgSql(sql) + ' RETURNING id', normalizeParams(params));
      return Number(r.rows[0].id);
    },
    async exec(sql) {
      await target.query(sql);
    }
  };
}

function schemaStatements() {
  const pk = backend === 'pg' ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const real = backend === 'pg' ? 'DOUBLE PRECISION' : 'REAL';
  return [
    `CREATE TABLE IF NOT EXISTS empresas (
      id ${pk},
      nombre TEXT NOT NULL,
      cedula_juridica TEXT,
      telefono TEXT,
      provincia TEXT,
      canton TEXT,
      distrito TEXT,
      direccion TEXT,
      codigo_actividad TEXT,
      creada_en TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS cuentas (
      id ${pk},
      empresa_id INTEGER NOT NULL,
      codigo TEXT NOT NULL,
      nombre TEXT NOT NULL,
      tipo TEXT NOT NULL,
      grupo TEXT NOT NULL,
      naturaleza TEXT NOT NULL,
      estado TEXT NOT NULL,
      es_contra INTEGER NOT NULL DEFAULT 0,
      cuenta_vinculada_id INTEGER,
      activo INTEGER NOT NULL DEFAULT 1,
      orden INTEGER NOT NULL DEFAULT 0,
      UNIQUE (empresa_id, codigo)
    )`,
    `CREATE TABLE IF NOT EXISTS asientos (
      id ${pk},
      empresa_id INTEGER NOT NULL,
      fecha TEXT NOT NULL,
      tipo TEXT NOT NULL,
      descripcion TEXT,
      referencia TEXT,
      origen_ajuste TEXT,
      parametros TEXT,
      creado_en TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS asiento_lineas (
      id ${pk},
      asiento_id INTEGER NOT NULL,
      cuenta_id INTEGER NOT NULL,
      debe ${real} NOT NULL DEFAULT 0,
      haber ${real} NOT NULL DEFAULT 0,
      orden INTEGER NOT NULL DEFAULT 0
    )`,
    'CREATE INDEX IF NOT EXISTS idx_asientos_empresa_fecha ON asientos (empresa_id, fecha)',
    'CREATE INDEX IF NOT EXISTS idx_lineas_asiento ON asiento_lineas (asiento_id)',
    'CREATE INDEX IF NOT EXISTS idx_lineas_cuenta ON asiento_lineas (cuenta_id)'
  ];
}

export async function initDb(options = {}) {
  const databaseUrl = options.databaseUrl !== undefined ? options.databaseUrl : process.env.DATABASE_URL;
  if (databaseUrl && String(databaseUrl).trim()) {
    backend = 'pg';
    let pg;
    try {
      pg = await import('pg');
    } catch (err) {
      throw new Error('Se configuró DATABASE_URL pero no está instalado el paquete "pg". Ejecute: npm install');
    }
    const connectionString = String(databaseUrl).trim();
    const noSsl = process.env.PGSSL === 'disable' || /sslmode=disable/i.test(connectionString);
    pgPool = new pg.Pool({
      connectionString,
      ssl: noSsl ? false : { rejectUnauthorized: false }
    });
    await pgPool.query('SELECT 1');
    defaultExec = makePgExec(pgPool);
  } else {
    backend = 'sqlite';
    const dbPath = options.sqlitePath || process.env.SQLITE_PATH || path.join(projectRoot, 'data', 'contabilidad.db');
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    let sqliteMod;
    try {
      sqliteMod = await import('node:sqlite');
    } catch (err) {
      throw new Error('Este runtime de Node.js no tiene el módulo node:sqlite. Use Node.js 22.13+ / 24 LTS, o configure DATABASE_URL con PostgreSQL.');
    }
    rawSqlite = new sqliteMod.DatabaseSync(dbPath);
    rawSqlite.exec('PRAGMA foreign_keys = ON');
    defaultExec = makeSqliteExec(rawSqlite);
    if (process.env.SQLITE_WAL !== '0') {
      try { rawSqlite.exec('PRAGMA journal_mode = WAL'); } catch { /* noop */ }
    }
  }

  for (const stmt of schemaStatements()) {
    await defaultExec.exec(stmt);
  }

  // Columnas nuevas tolerantes a versiones previas (por si la BD ya existía)
  return { backend };
}

export const db = {
  get backend() { return backend; },
  query: (sql, params) => defaultExec.query(sql, params),
  get: (sql, params) => defaultExec.get(sql, params),
  run: (sql, params) => defaultExec.run(sql, params),
  insert: (sql, params) => defaultExec.insert(sql, params),
  exec: (sql) => defaultExec.exec(sql),
  async tx(fn) {
    if (backend === 'sqlite') {
      rawSqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(makeSqliteExec(rawSqlite));
        rawSqlite.exec('COMMIT');
        return result;
      } catch (err) {
        try { rawSqlite.exec('ROLLBACK'); } catch { /* noop */ }
        throw err;
      }
    }
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(makePgExec(client));
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch { /* noop */ }
      throw err;
    } finally {
      client.release();
    }
  }
};

export async function closeDb() {
  if (rawSqlite) {
    try { rawSqlite.close(); } catch { /* noop */ }
    rawSqlite = null;
  }
  if (pgPool) {
    try { await pgPool.end(); } catch { /* noop */ }
    pgPool = null;
  }
  defaultExec = null;
}
