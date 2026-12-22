// ============================================================================
// Sistema Contable · Empresas de servicio · Colones costarricenses (CRC)
// Front-end SPA (vanilla JS) que consume la API de server.js
// ============================================================================

const TIPOS = ['ACTIVO', 'PASIVO', 'PATRIMONIO', 'INGRESO', 'GASTO'];
const TIPO_LABEL = { ACTIVO: 'Activo', PASIVO: 'Pasivo', PATRIMONIO: 'Patrimonio', INGRESO: 'Ingreso', GASTO: 'Gasto' };
const GRUPOS_POR_TIPO = {
  ACTIVO: [
    { value: 'circulante', label: 'Circulante' },
    { value: 'no_corriente', label: 'No corriente' },
    { value: 'diferido', label: 'Diferido' }
  ],
  PASIVO: [
    { value: 'circulante', label: 'Circulante' },
    { value: 'no_corriente', label: 'No corriente' },
    { value: 'diferido', label: 'Diferido' }
  ],
  PATRIMONIO: [
    { value: 'capital_social', label: 'Capital social' },
    { value: 'capital_contable', label: 'Capital contable' }
  ],
  INGRESO: [{ value: 'ingreso', label: 'Ingreso' }],
  GASTO: [{ value: 'gasto', label: 'Gasto' }]
};
const GRUPO_LABEL = {
  circulante: 'Circulante', no_corriente: 'No corriente', diferido: 'Diferido',
  capital_social: 'Capital social', capital_contable: 'Capital contable',
  ingreso: 'Ingreso', gasto: 'Gasto'
};

const state = {
  empresas: [],
  empresa: null,
  cuentas: [],
  periodos: [],
  resumen: null,
  view: 'home',
  periodo: '',
  flash: null
};

let tabAjuste = 'depreciacion';
let lineasForm = [];

const app = document.getElementById('app');
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Formato de moneda de Costa Rica: ₡ + miles con punto + decimales con coma.
// Ejemplo: 450000 -> ₡450.000,00
function money(n) {
  const v = Number(n) || 0;
  const [ent, dec] = Math.abs(v).toFixed(2).split('.');
  const miles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (v < -0.000001 ? '-' : '') + '₡' + miles + ',' + dec;
}

function fechaCorta(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function hoyLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function setFlash(msg, type = 'ok') { state.flash = { msg, type }; }
function flashHtml() {
  if (!state.flash) return '';
  const f = state.flash;
  state.flash = null;
  return `<div class="flash ${f.type}">${esc(f.msg)}</div>`;
}
function showViewFlash(msg, type = 'ok') {
  const area = document.getElementById('flash-area');
  if (!area) return;
  area.innerHTML = `<div class="flash ${type}">${esc(msg)}</div>`;
  setTimeout(() => { if (area.firstChild && area.textContent === msg) area.innerHTML = ''; }, 6000);
}

async function api(path, options = {}) {
  const opt = { method: options.method || 'GET', headers: {} };
  if (options.body !== undefined) {
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(options.body);
  }
  const res = await fetch('/api' + path, opt);
  let data = null;
  try { data = await res.json(); } catch { /* noop */ }
  if (!res.ok) throw new Error((data && data.error) || `Error ${res.status}`);
  return data;
}

function confirmDialog(message, title = 'Confirmar') {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    overlay.innerHTML = `<div class="modal"><h3>${esc(title)}</h3><p>${esc(message)}</p>
      <div class="modal-actions">
        <button class="btn btn-outline" data-r="no">Cancelar</button>
        <button class="btn btn-danger" data-r="si">Sí, eliminar</button>
      </div></div>`;
    document.body.appendChild(overlay);
    overlay.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-r]');
      if (!b) return;
      overlay.remove();
      resolve(b.dataset.r === 'si');
    });
  });
}

function qs(r) {
  const p = [];
  if (r.desde) p.push('desde=' + encodeURIComponent(r.desde));
  if (r.hasta) p.push('hasta=' + encodeURIComponent(r.hasta));
  return p.length ? '?' + p.join('&') : '';
}

function rangeActual() {
  if (!state.periodo) return { desde: '', hasta: '' };
  const p = state.periodos.find((x) => x.key === state.periodo);
  return p ? { desde: p.desde, hasta: p.hasta } : { desde: '', hasta: '' };
}

function periodoSelHtml() {
  const opts = state.periodos.map((p) => `<option value="${esc(p.key)}" ${p.key === state.periodo ? 'selected' : ''}>${esc(p.label)}</option>`).join('');
  return `<label class="inline">Período:
    <select id="periodo-select" class="input">
      <option value="">Todos los períodos</option>${opts}
    </select></label>`;
}

function attachPeriodoSelect(container, view) {
  const sel = $('#periodo-select', container);
  if (!sel) return;
  sel.addEventListener('change', () => {
    state.periodo = sel.value;
    renderView(view, container);
  });
}

function attachPrint(container) {
  const btn = $('#btn-imprimir', container);
  if (btn) btn.addEventListener('click', () => window.print());
}

async function loadEmpresas() {
  state.empresas = await api('/empresas');
}

async function reloadEmpresaData() {
  if (!state.empresa) return;
  const id = state.empresa.id;
  const [cuentas, periodos, resumen] = await Promise.all([
    api(`/empresas/${id}/cuentas`),
    api(`/empresas/${id}/periodos`),
    api(`/empresas/${id}/resumen`)
  ]);
  state.cuentas = cuentas;
  state.periodos = periodos;
  state.resumen = resumen;
  if (resumen && resumen.empresa) state.empresa = resumen.empresa;
  if (state.periodo && !periodos.some((p) => p.key === state.periodo)) state.periodo = '';
}

async function init() {
  try {
    await loadEmpresas();
    // Enlaces directos opcionales: ?empresa=1&view=balance&periodo=2015-09
    const params = new URLSearchParams(location.search);
    const empId = Number(params.get('empresa'));
    if (empId) {
      const emp = state.empresas.find((e) => e.id === empId);
      if (emp) {
        state.empresa = emp;
        state.view = params.get('view') || 'home';
        state.periodo = params.get('periodo') || '';
        await reloadEmpresaData();
        renderWorkspace(state.view);
        return;
      }
    }
    render();
  } catch (e) {
    app.innerHTML = `<div class="select-page"><div class="flash err">${esc(e.message)}</div></div>`;
  }
}

function render() {
  if (!state.empresa) renderSelect();
  else renderWorkspace(state.view);
}

// ============================================================================
// Selección / creación / eliminación de empresas
// ============================================================================

function renderSelect() {
  const listHtml = state.empresas.length
    ? state.empresas.map((e) => `
      <div class="company-card">
        <h3>${esc(e.nombre)}</h3>
        <div class="company-meta">
          Cédula jurídica: ${esc(e.cedula_juridica || '—')}<br>
          ${esc([e.provincia, e.canton, e.distrito].filter(Boolean).join(', ') || '—')}<br>
          Código actividad económica: ${esc(e.codigo_actividad || '—')}
        </div>
        <div class="company-stats">
          <span>Cuentas: <b>${e.total_cuentas ?? '—'}</b></span>
          <span>Asientos: <b>${e.total_asientos ?? '—'}</b></span>
        </div>
        <div class="company-actions">
          <button class="btn btn-primary btn-sm" data-enter="${e.id}">Seleccionar</button>
          <button class="btn btn-outline btn-sm" data-estados="${e.id}">Ver estados</button>
          <button class="btn btn-danger btn-sm" data-delete="${e.id}">Borrar empresa</button>
        </div>
      </div>`).join('')
    : `<div class="empty">No hay empresas registradas. Cree la primera empresa para comenzar.</div>`;

  app.innerHTML = `
    <div class="select-page">
      <div class="select-hero">
        <div>
          <div class="brand-title">Sistema Contable</div>
          <div class="brand-sub">Contabilidad para empresas de servicio · Asientos, mayorización y estados financieros</div>
        </div>
        <div class="currency-pill">Moneda: Colones costarricenses (₡ CRC)</div>
      </div>
      ${flashHtml()}
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <div>
            <h2 style="margin:0">Seleccione una empresa</h2>
            <div class="brand-sub" style="margin-top:4px">Elija una empresa existente de la lista o cree una nueva.</div>
          </div>
          <button class="btn btn-primary" id="btn-nueva-empresa">+ Nueva empresa</button>
        </div>
        <div class="company-list">${listHtml}</div>
      </div>
    </div>`;

  $('#btn-nueva-empresa').addEventListener('click', () => renderNuevaEmpresa());

  $$('[data-enter]').forEach((b) => b.addEventListener('click', () => selectEmpresa(Number(b.dataset.enter), 'home')));
  $$('[data-estados]').forEach((b) => b.addEventListener('click', () => selectEmpresa(Number(b.dataset.estados), 'periodos')));
  $$('[data-delete]').forEach((b) => b.addEventListener('click', async () => {
    const emp = state.empresas.find((e) => e.id === Number(b.dataset.delete));
    if (!emp) return;
    const ok = await confirmDialog(
      `¿Desea eliminar la empresa "${emp.nombre}" y todos los datos contables de dicha empresa (catálogo de cuentas, asientos y estados)? Esta acción no se puede deshacer.`,
      'Eliminar empresa'
    );
    if (!ok) return;
    try {
      await api(`/empresas/${emp.id}`, { method: 'DELETE' });
      await loadEmpresas();
      setFlash(`Empresa "${emp.nombre}" eliminada junto con todos sus datos contables.`, 'ok');
      renderSelect();
    } catch (e) {
      setFlash(e.message, 'err');
      renderSelect();
    }
  }));
}

async function selectEmpresa(id, startView = 'home') {
  const emp = state.empresas.find((e) => e.id === id);
  if (!emp) return;
  state.empresa = emp;
  state.view = startView;
  state.periodo = '';
  state.flash = null;
  try {
    await reloadEmpresaData();
    renderWorkspace(startView);
  } catch (e) {
    state.empresa = null;
    setFlash(e.message, 'err');
    renderSelect();
  }
}

function renderNuevaEmpresa() {
  app.innerHTML = `
    <div class="form-page">
      <div class="select-hero">
        <div>
          <div class="brand-title">Nueva empresa</div>
          <div class="brand-sub">Complete los datos de la empresa. Se creará automáticamente su catálogo básico de cuentas.</div>
        </div>
        <div class="currency-pill">Colones costarricenses (₡ CRC)</div>
      </div>
      <div id="form-error"></div>
      <div class="card">
        <form id="form-empresa">
          <div class="form-grid">
            <label class="field full">Nombre de la empresa (Razón social) *
              <input class="input" name="nombre" required maxlength="200" autocomplete="off">
            </label>
            <label class="field">Cédula Jurídica
              <input class="input" name="cedula_juridica" placeholder="3-101-123456" autocomplete="off">
            </label>
            <label class="field">Teléfono
              <input class="input" name="telefono" autocomplete="off">
            </label>
            <label class="field">Provincia
              <input class="input" name="provincia" autocomplete="off">
            </label>
            <label class="field">Cantón
              <input class="input" name="canton" autocomplete="off">
            </label>
            <label class="field">Distrito
              <input class="input" name="distrito" autocomplete="off">
            </label>
            <label class="field full">Dirección exacta
              <textarea class="input" name="direccion"></textarea>
            </label>
            <label class="field">Código actividad económica
              <input class="input" name="codigo_actividad" placeholder="70201" autocomplete="off">
            </label>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-outline" id="btn-cancelar-empresa">Cancelar</button>
            <button type="submit" class="btn btn-primary">Guardar empresa</button>
          </div>
        </form>
      </div>
    </div>`;

  $('#btn-cancelar-empresa').addEventListener('click', () => renderSelect());
  $('#form-empresa').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = form.querySelector('button[type="submit"]');
    const fd = new FormData(form);
    const body = {};
    for (const [k, v] of fd.entries()) body[k] = String(v).trim();
    if (!body.nombre) { $('#form-error').innerHTML = '<div class="flash err">El nombre de la empresa es obligatorio.</div>'; return; }
    btn.disabled = true;
    try {
      const creada = await api('/empresas', { method: 'POST', body });
      await loadEmpresas();
      state.empresa = null;
      setFlash(`Empresa "${creada.nombre}" creada. Ya aparece en la lista para seleccionarla.`, 'ok');
      renderSelect();
    } catch (err) {
      btn.disabled = false;
      $('#form-error').innerHTML = `<div class="flash err">${esc(err.message)}</div>`;
    }
  });
}

// ============================================================================
// Workspace
// ============================================================================

const NAV_ITEMS = [
  { group: 'Empresa', items: [{ view: 'home', label: 'Inicio' }, { view: 'cuentas', label: 'Catálogo de cuentas' }] },
  { group: 'Registro', items: [{ view: 'diario', label: 'Asientos de diario' }, { view: 'ajustes', label: 'Asientos de ajuste' }] },
  {
    group: 'Mayorización y estados',
    items: [
      { view: 'mayor', label: 'Mayorización (T)' },
      { view: 'balance', label: 'Balance de comprobación' },
      { view: 'resultados', label: 'Estado de resultados' },
      { view: 'situacion', label: 'Estado de situación' },
      { view: 'periodos', label: 'Estados anteriores' }
    ]
  }
];

const VIEW_TITLES = {
  home: 'Inicio', cuentas: 'Catálogo de cuentas', diario: 'Asientos de diario', ajustes: 'Asientos de ajuste',
  mayor: 'Mayorización (T)', balance: 'Balance de comprobación', resultados: 'Estado de resultados',
  situacion: 'Estado de situación', periodos: 'Estados anteriores'
};

function renderWorkspace(view = state.view) {
  const emp = state.empresa;
  const nav = NAV_ITEMS.map((g) => `
    <div class="nav-group">${esc(g.group)}</div>
    ${g.items.map((it) => `<button class="nav-item ${it.view === view ? 'active' : ''}" data-view="${it.view}">${esc(it.label)}</button>`).join('')}
  `).join('');
  app.innerHTML = `
    <div class="workspace">
      <aside class="sidebar">
        <div class="brand">Sistema Contable<small>Colones costarricenses (CRC)</small></div>
        <div class="emp-box">
          <div class="emp-name">${esc(emp.nombre)}</div>
          <div class="emp-sub">${esc(emp.cedula_juridica || '')}</div>
        </div>
        <nav class="nav">${nav}</nav>
        <div class="sidebar-foot">Moneda única: ₡ Colones (CRC)<br>Contabilidad de servicio</div>
      </aside>
      <main class="main">
        <header class="topbar">
          <div class="crumb">Empresa: <b>${esc(emp.nombre)}</b> · ${esc(VIEW_TITLES[view] || '')}</div>
          <button class="btn btn-outline btn-sm no-print" id="btn-cambiar-empresa">Cambiar empresa</button>
        </header>
        <div id="flash-area" class="flash-area">${flashHtml()}</div>
        <section id="content" class="content"></section>
      </main>
    </div>`;

  $$('.nav-item').forEach((b) => b.addEventListener('click', () => go(b.dataset.view)));
  $('#btn-cambiar-empresa').addEventListener('click', async () => {
    state.empresa = null;
    state.view = 'home';
    state.periodo = '';
    state.flash = null;
    try { await loadEmpresas(); } catch { /* noop */ }
    renderSelect();
  });

  renderView(view, $('#content'));
}

async function go(view, periodo) {
  if (periodo !== undefined) state.periodo = periodo;
  state.view = view;
  try {
    await reloadEmpresaData();
  } catch (e) {
    showViewFlash(e.message, 'err');
  }
  renderWorkspace(view);
}

async function refreshView(message, type = 'ok') {
  try {
    await reloadEmpresaData();
    if (message) state.flash = { msg: message, type };
    renderWorkspace(state.view);
  } catch (e) {
    showViewFlash(e.message, 'err');
  }
}

function renderView(view, content) {
  switch (view) {
    case 'home': renderHome(content); break;
    case 'cuentas': renderCuentas(content); break;
    case 'diario': renderDiario(content); break;
    case 'ajustes': renderAjustes(content); break;
    case 'mayor': renderMayor(content); break;
    case 'balance': renderBalance(content); break;
    case 'resultados': renderResultados(content); break;
    case 'situacion': renderSituacion(content); break;
    case 'periodos': renderPeriodos(content); break;
    default: renderHome(content);
  }
}

// ============================================================================
// Inicio / resumen y estados anteriores
// ============================================================================

function periodosTableHtml() {
  if (!state.periodos.length) {
    return `<div class="empty">No hay asientos registrados todavía. Al registrar asientos de diario o ajustes aparecerán aquí los períodos para consultar los estados.</div>`;
  }
  return `
    <div class="table-wrap"><table class="data">
      <thead><tr><th>Período</th><th>Asientos</th><th>Ver balance de comprobación</th><th>Ver estado de resultados</th><th>Ver estado de situación</th></tr></thead>
      <tbody>
        ${state.periodos.map((p) => `
          <tr>
            <td><b>${esc(p.label)}</b><br><small>${fechaCorta(p.desde)} al ${fechaCorta(p.hasta)}</small></td>
            <td>${p.asientos}</td>
            <td><button class="btn btn-sm btn-outline" data-periodo="${esc(p.key)}" data-report="balance">Balance</button></td>
            <td><button class="btn btn-sm btn-outline" data-periodo="${esc(p.key)}" data-report="resultados">Resultados</button></td>
            <td><button class="btn btn-sm btn-outline" data-periodo="${esc(p.key)}" data-report="situacion">Situación</button></td>
          </tr>`).join('')}
      </tbody>
    </table></div>`;
}

function attachPeriodButtons(container) {
  $$('[data-periodo][data-report]', container).forEach((b) => b.addEventListener('click', () => {
    state.periodo = b.dataset.periodo;
    go(b.dataset.report);
  }));
}

function renderHome(content) {
  const emp = state.empresa;
  const r = state.resumen || {};
  content.innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(emp.nombre)}</h2>
        <div class="sub">Panel principal · Moneda: colones costarricenses (₡ CRC)</div>
      </div>
    </div>
    <div class="card" style="margin-bottom:16px">
      <h3>Datos de la empresa</h3>
      <div class="form-grid">
        <div><small>Cédula Jurídica</small><div>${esc(emp.cedula_juridica || '—')}</div></div>
        <div><small>Teléfono</small><div>${esc(emp.telefono || '—')}</div></div>
        <div><small>Provincia</small><div>${esc(emp.provincia || '—')}</div></div>
        <div><small>Cantón</small><div>${esc(emp.canton || '—')}</div></div>
        <div><small>Distrito</small><div>${esc(emp.distrito || '—')}</div></div>
        <div><small>Código actividad económica</small><div>${esc(emp.codigo_actividad || '—')}</div></div>
        <div class="full"><small>Dirección exacta</small><div>${esc(emp.direccion || '—')}</div></div>
      </div>
    </div>
    <div class="stat-grid">
      <div class="stat"><div class="k">Cuentas</div><div class="v">${r.cuentas ?? state.cuentas.length}</div></div>
      <div class="stat"><div class="k">Asientos de diario</div><div class="v">${r.diario ?? 0}</div></div>
      <div class="stat"><div class="k">Asientos de ajuste</div><div class="v">${r.ajustes ?? 0}</div></div>
      <div class="stat"><div class="k">Períodos con asientos</div><div class="v">${state.periodos.length}</div></div>
    </div>
    <div class="action-grid no-print">
      <button class="btn btn-primary" data-go="diario">Registrar asiento de diario</button>
      <button class="btn btn-primary" data-go="ajustes">Registrar asiento de ajuste</button>
      <button class="btn btn-outline" data-go="cuentas">Mantenimiento de cuentas</button>
      <button class="btn btn-outline" data-go="mayor">Ver mayorización (T)</button>
      <button class="btn btn-outline" data-go="balance">Balance de comprobación</button>
      <button class="btn btn-outline" data-go="resultados">Estado de resultados</button>
      <button class="btn btn-outline" data-go="situacion">Estado de situación</button>
    </div>
    <div class="panel">
      <div class="panel-head">
        <div>
          <h3>Estados anteriores por período</h3>
          <div class="sub">Seleccione un período de la lista para ver sus estados.</div>
        </div>
        <button class="btn btn-sm btn-outline no-print" data-go="periodos">Ver lista completa</button>
      </div>
      ${periodosTableHtml()}
    </div>`;
  $$('[data-go]', content).forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));
  attachPeriodButtons(content);
}

function renderPeriodos(content) {
  content.innerHTML = `
    <div class="view-head">
      <div>
        <h2>Estados anteriores</h2>
        <div class="sub">Lista de períodos con asientos registrados. Elija el período y el estado que desea ver.</div>
      </div>
    </div>
    <div class="panel">
      ${periodosTableHtml()}
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-sm btn-outline" id="btn-ver-todo-balance">Balance de comprobación (todos)</button>
        <button class="btn btn-sm btn-outline" id="btn-ver-todo-resultados">Estado de resultados (todos)</button>
        <button class="btn btn-sm btn-outline" id="btn-ver-todo-situacion">Estado de situación (todos)</button>
      </div>
    </div>`;
  attachPeriodButtons(content);
  $('#btn-ver-todo-balance').addEventListener('click', () => { state.periodo = ''; go('balance'); });
  $('#btn-ver-todo-resultados').addEventListener('click', () => { state.periodo = ''; go('resultados'); });
  $('#btn-ver-todo-situacion').addEventListener('click', () => { state.periodo = ''; go('situacion'); });
}

// ============================================================================
// Catálogo / Mantenimiento de cuentas
// ============================================================================

function filtrarCuentas() {
  const texto = ($('#filtro-cuenta')?.value || '').toLowerCase().trim();
  const tipo = $('#filtro-tipo')?.value || '';
  $$('#tabla-cuentas tbody tr').forEach((tr) => {
    const okTexto = !texto || tr.dataset.codigo.includes(texto) || tr.dataset.nombre.includes(texto);
    const okTipo = !tipo || tr.dataset.tipo === tipo;
    tr.style.display = okTexto && okTipo ? '' : 'none';
  });
}

function renderCuentas(content) {
  const cuentas = state.cuentas;
  const porId = new Map(cuentas.map((c) => [c.id, c]));
  const filas = cuentas.map((c) => {
    const vinculada = c.cuenta_vinculada_id ? porId.get(c.cuenta_vinculada_id) : null;
    return `<tr data-codigo="${esc(c.codigo.toLowerCase())}" data-nombre="${esc((c.nombre || '').toLowerCase())}" data-tipo="${c.tipo}">
      <td>${esc(c.codigo)}</td>
      <td>${esc(c.nombre)}${c.es_contra ? ' <span class="badge">Contra-cuenta</span>' : ''}${vinculada ? `<br><small>Depreciación de: ${esc(vinculada.nombre)}</small>` : ''}</td>
      <td><span class="badge ${c.tipo.toLowerCase()}">${TIPO_LABEL[c.tipo]}</span></td>
      <td>${esc(GRUPO_LABEL[c.grupo] || c.grupo)}</td>
      <td>${esc(c.naturaleza)}</td>
      <td>${esc(c.estado)}</td>
      <td class="num">${money(c.saldo)}</td>
      <td style="white-space:nowrap">
        <button class="btn btn-sm btn-outline" data-edit="${c.id}">Editar</button>
        <button class="btn btn-sm btn-danger" data-del="${c.id}">Eliminar</button>
      </td>
    </tr>`;
  }).join('');

  content.innerHTML = `
    <div class="view-head">
      <div>
        <h2>Catálogo de cuentas</h2>
        <div class="sub">Mantenimiento de cuentas · ${cuentas.length} cuentas · Catálogo básico reducido (PUC comercial)</div>
      </div>
      <button class="btn btn-primary no-print" id="btn-nueva-cuenta">+ Agregar cuenta</button>
    </div>
    <div id="cuenta-form-wrap" style="display:none"></div>
    <div class="toolbar no-print">
      <label class="field" style="min-width:230px">Buscar cuenta
        <input class="input" id="filtro-cuenta" placeholder="Código o nombre..."></label>
      <label class="field">Tipo de cuenta
        <select class="input" id="filtro-tipo">
          <option value="">Todos</option>
          ${TIPOS.map((t) => `<option value="${t}">${TIPO_LABEL[t]}</option>`).join('')}
        </select></label>
    </div>
    <div class="table-wrap">
      <table class="data" id="tabla-cuentas">
        <thead><tr>
          <th>Código</th><th>Nombre</th><th>Tipo</th><th>Grupo</th><th>Naturaleza</th><th>ES/ER</th><th class="num">Saldo actual</th><th>Acciones</th>
        </tr></thead>
        <tbody>${filas || '<tr><td colspan="8">Sin cuentas</td></tr>'}</tbody>
      </table>
    </div>`;

  $('#filtro-cuenta').addEventListener('input', filtrarCuentas);
  $('#filtro-tipo').addEventListener('change', filtrarCuentas);
  $('#btn-nueva-cuenta').addEventListener('click', () => abrirFormCuenta(null));

  $$('[data-edit]', content).forEach((b) => b.addEventListener('click', () => {
    const c = state.cuentas.find((x) => x.id === Number(b.dataset.edit));
    if (c) abrirFormCuenta(c);
  }));
  $$('[data-del]', content).forEach((b) => b.addEventListener('click', async () => {
    const c = state.cuentas.find((x) => x.id === Number(b.dataset.del));
    if (!c) return;
    const ok = await confirmDialog(`¿Desea eliminar la cuenta "${c.codigo} · ${c.nombre}"? Solo se puede eliminar si no tiene movimientos contables.`, 'Eliminar cuenta');
    if (!ok) return;
    try {
      await api(`/cuentas/${c.id}`, { method: 'DELETE' });
      await refreshView(`Cuenta "${c.nombre}" eliminada.`);
    } catch (e) {
      showViewFlash(e.message, 'err');
    }
  }));
}

function abrirFormCuenta(account) {
  const wrap = $('#cuenta-form-wrap');
  if (!wrap) return;
  const esEdicion = !!account;
  const activos = state.cuentas.filter((c) => c.tipo === 'ACTIVO' && !c.es_contra && !(account && c.id === account.id));
  wrap.style.display = 'block';
  wrap.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h3>${esEdicion ? 'Editar cuenta' : 'Nueva cuenta'}</h3>
        <button class="btn btn-sm btn-outline" id="btn-cerrar-cuenta">Cerrar</button>
      </div>
      <form id="form-cuenta">
        <div class="form-row">
          <label class="field">Código *
            <input class="input" name="codigo" value="${esc(account?.codigo || '')}" required maxlength="30"></label>
          <label class="field">Nombre *
            <input class="input" name="nombre" value="${esc(account?.nombre || '')}" required maxlength="200"></label>
          <label class="field">Tipo *
            <select class="input" name="tipo" id="cf-tipo">
              ${TIPOS.map((t) => `<option value="${t}" ${account?.tipo === t ? 'selected' : ''}>${TIPO_LABEL[t]}</option>`).join('')}
            </select></label>
          <label class="field">Grupo *
            <select class="input" name="grupo" id="cf-grupo"></select></label>
        </div>
        <div class="form-row">
          <label class="inline" style="align-self:end">
            <input type="checkbox" name="es_contra" id="cf-contra" ${account?.es_contra ? 'checked' : ''}>
            Es depreciación acumulada (contra-cuenta)
          </label>
          <label class="field" id="cf-vinculada-wrap">Cuenta vinculada (activo)
            <select class="input" name="cuenta_vinculada_id" id="cf-vinculada">
              <option value="">— Sin vincular —</option>
              ${activos.map((a) => `<option value="${a.id}" ${account?.cuenta_vinculada_id === a.id ? 'selected' : ''}>${esc(a.codigo)} · ${esc(a.nombre)}</option>`).join('')}
            </select></label>
          <div class="calc-box" id="cf-info"></div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-outline" id="btn-cancelar-cuenta">Cancelar</button>
          <button type="submit" class="btn btn-primary">Guardar cuenta</button>
        </div>
      </form>
    </div>`;

  const tipoSel = $('#cf-tipo');
  const grupoSel = $('#cf-grupo');
  const contraChk = $('#cf-contra');
  const vinWrap = $('#cf-vinculada-wrap');
  const info = $('#cf-info');

  function actualizarGrupos(preselect) {
    const tipo = tipoSel.value;
    const grupos = GRUPOS_POR_TIPO[tipo] || [];
    const actual = preselect || grupoSel.value;
    grupoSel.innerHTML = grupos.map((g) => `<option value="${g.value}" ${g.value === actual ? 'selected' : ''}>${esc(g.label)}</option>`).join('');
    if (grupos.length && !grupos.some((g) => g.value === actual)) grupoSel.value = grupos[0].value;
  }
  function actualizarInfo() {
    const tipo = tipoSel.value;
    const contra = contraChk.checked;
    vinWrap.style.display = contra ? '' : 'none';
    const nat = contra ? 'acreedora' : { ACTIVO: 'deudora', PASIVO: 'acreedora', PATRIMONIO: 'acreedora', INGRESO: 'acreedora', GASTO: 'deudora' }[tipo];
    const est = { ACTIVO: 'ES', PASIVO: 'ES', PATRIMONIO: 'ES', INGRESO: 'ER', GASTO: 'ER' }[tipo];
    info.innerHTML = `<b>Naturaleza:</b> ${nat}<br><b>Clasificación:</b> ${est} (${est === 'ES' ? 'Estado de Situación' : 'Estado de Resultados'})<br><small>El estado y la naturaleza se asignan automáticamente según el tipo.</small>`;
  }

  actualizarGrupos(account?.grupo);
  actualizarInfo();
  tipoSel.addEventListener('change', () => { actualizarGrupos(); actualizarInfo(); });
  contraChk.addEventListener('change', () => {
    if (contraChk.checked) {
      tipoSel.value = 'ACTIVO';
      actualizarGrupos('no_corriente');
    }
    actualizarInfo();
  });

  const cerrar = () => { wrap.style.display = 'none'; wrap.innerHTML = ''; };
  $('#btn-cerrar-cuenta').addEventListener('click', cerrar);
  $('#btn-cancelar-cuenta').addEventListener('click', cerrar);

  $('#form-cuenta').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('button[type="submit"]');
    const body = {
      codigo: f.codigo.value.trim(),
      nombre: f.nombre.value.trim(),
      tipo: f.tipo.value,
      grupo: f.grupo.value,
      es_contra: f.es_contra.checked,
      cuenta_vinculada_id: f.es_contra.checked && f.cuenta_vinculada_id.value ? Number(f.cuenta_vinculada_id.value) : null
    };
    if (body.es_contra && body.tipo !== 'ACTIVO') {
      showViewFlash('La depreciación acumulada debe ser una cuenta de ACTIVO.', 'err');
      return;
    }
    btn.disabled = true;
    try {
      if (esEdicion) await api(`/cuentas/${account.id}`, { method: 'PUT', body });
      else await api(`/empresas/${state.empresa.id}/cuentas`, { method: 'POST', body });
      await refreshView(`Cuenta "${body.codigo} · ${body.nombre}" ${esEdicion ? 'actualizada' : 'creada'} correctamente.`);
    } catch (err) {
      btn.disabled = false;
      showViewFlash(err.message, 'err');
    }
  });
}

// ============================================================================
// Asientos de diario
// ============================================================================

function opcionesCuentas(selected = '', filtro = null) {
  const groups = {};
  for (const c of state.cuentas) {
    if (filtro && !filtro(c)) continue;
    if (!groups[c.tipo]) groups[c.tipo] = [];
    groups[c.tipo].push(c);
  }
  return TIPOS.filter((t) => groups[t]).map((t) => `
    <optgroup label="${TIPO_LABEL[t]}">
      ${groups[t].map((c) => `<option value="${c.id}" ${String(selected) === String(c.id) ? 'selected' : ''}>${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join('')}
    </optgroup>`).join('');
}

function renderJournalTable(entries, opts = {}) {
  if (!entries.length) return `<div class="empty">${opts.empty || 'No hay asientos registrados.'}</div>`;
  let totalDebe = 0;
  let totalHaber = 0;
  let rows = '';
  for (const a of entries) {
    totalDebe += a.totalDebe;
    totalHaber += a.totalHaber;
    const lines = a.lineas || [];
    lines.forEach((l, i) => {
      const esDebe = l.debe > 0;
      rows += `<tr class="${esDebe ? 'debit-line' : 'credit-line'}">
        <td class="date">${i === 0 ? esc(fechaCorta(a.fecha)) : ''}</td>
        <td class="${esDebe ? '' : 'credit-account'}">${esc(l.cuenta_nombre)}</td>
        <td class="amount">${esDebe ? money(l.debe) : ''}</td>
        <td class="amount">${!esDebe ? money(l.haber) : ''}</td>
      </tr>`;
    });
    const badge = opts.showBadge ? badgeAjuste(a) : '';
    rows += `<tr class="desc-row">
      <td></td>
      <td colspan="3">${badge ? badge + ' ' : ''}${esc(a.descripcion || '')}
        <span class="entry-actions no-print"><button class="link-danger" data-del-entry="${a.id}">Eliminar</button></span>
      </td>
    </tr>`;
    rows += `<tr class="spacer-row"><td colspan="4"></td></tr>`;
  }
  return `<div class="journal-sheet">
    <table class="journal-table">
      <thead><tr><th>FECHA</th><th>DETALLE</th><th>DEBE</th><th>HABER</th></tr></thead>
      <tbody>${rows}
        <tr class="total-row"><td></td><td>TOTAL ASIENTOS</td><td class="amount">${money(totalDebe)}</td><td class="amount">${money(totalHaber)}</td></tr>
      </tbody>
    </table>
  </div>`;
}

function badgeAjuste(a) {
  if (a.tipo !== 'ajuste') return '';
  if (a.origen_ajuste === 'depreciacion') return '<span class="badge ajuste">Depreciación</span>';
  if (a.origen_ajuste === 'diferido') return '<span class="badge ajuste">Activo diferido</span>';
  return '<span class="badge">Ajuste manual</span>';
}

function attachEntryDelete(container) {
  $$('[data-del-entry]', container).forEach((b) => b.addEventListener('click', async () => {
    const id = Number(b.dataset.delEntry);
    const ok = await confirmDialog('¿Desea eliminar este asiento? Se eliminarán todas sus líneas y se recalcularán los estados.', 'Eliminar asiento');
    if (!ok) return;
    try {
      await api(`/empresas/${state.empresa.id}/asientos/${id}`, { method: 'DELETE' });
      await refreshView('Asiento eliminado correctamente.');
    } catch (e) {
      showViewFlash(e.message, 'err');
    }
  }));
}

function renderDiario(content) {
  content.innerHTML = `
    <div class="view-head">
      <div>
        <h2>Asientos de diario</h2>
        <div class="sub">Registro de operaciones del día a día · Partida doble (Debe = Haber)</div>
      </div>
      <div class="no-print"><button class="btn btn-primary" id="btn-nuevo-asiento">+ Nuevo asiento</button></div>
    </div>
    <div id="asiento-form-wrap" style="display:none"></div>
    <div id="diario-list"><div class="empty">Cargando asientos...</div></div>`;

  $('#btn-nuevo-asiento').addEventListener('click', () => abrirFormAsiento());
  loadDiarioList();
}

async function loadDiarioList() {
  const box = $('#diario-list');
  if (!box) return;
  try {
    const entries = await api(`/empresas/${state.empresa.id}/asientos?tipo=diario`);
    box.innerHTML = renderJournalTable(entries, { empty: 'No hay asientos de diario registrados. Presione "+ Nuevo asiento" para registrar el primero.' });
    attachEntryDelete(box);
  } catch (e) {
    box.innerHTML = `<div class="flash err">${esc(e.message)}</div>`;
  }
}

function abrirFormAsiento() {
  const wrap = $('#asiento-form-wrap');
  if (!wrap) return;
  lineasForm = [
    { cuenta_id: '', debe: '', haber: '' },
    { cuenta_id: '', debe: '', haber: '' }
  ];
  wrap.style.display = 'block';
  wrap.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h3>Nuevo asiento de diario</h3>
        <button class="btn btn-sm btn-outline" id="btn-cerrar-asiento">Cerrar</button>
      </div>
      <form id="form-asiento">
        <div class="form-row">
          <label class="field">Fecha *
            <input class="input" type="date" name="fecha" value="${hoyLocal()}" required></label>
          <label class="field" style="grid-column:span 2">Descripción *
            <input class="input" name="descripcion" placeholder="Ej.: Venta de servicios al contado" required></label>
          <label class="field">Referencia
            <input class="input" name="referencia" placeholder="Opcional"></label>
        </div>
        <div class="table-wrap">
          <table class="line-table">
            <thead><tr><th style="width:48%">Cuenta</th><th style="width:20%">Debe (₡)</th><th style="width:20%">Haber (₡)</th><th style="width:12%"></th></tr></thead>
            <tbody id="lineas-body"></tbody>
          </table>
        </div>
        <div style="margin-top:8px">
          <button type="button" class="btn btn-sm btn-outline" id="btn-add-linea">+ Agregar línea</button>
        </div>
        <div class="line-totals">
          <span>Total Debe: <b id="lin-debe">${money(0)}</b></span>
          <span>Total Haber: <b id="lin-haber">${money(0)}</b></span>
          <span id="lin-estado" class="unbalanced">Diferencia: ₡0,00</span>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-outline" id="btn-cancelar-asiento">Cancelar</button>
          <button type="submit" class="btn btn-primary" id="btn-guardar-asiento">Guardar asiento</button>
        </div>
      </form>
    </div>`;

  const body = $('#lineas-body');
  const guardar = $('#btn-guardar-asiento');

  function renderLineas() {
    body.innerHTML = lineasForm.map((l, i) => `
      <tr data-idx="${i}">
        <td><select data-field="cuenta_id" data-idx="${i}"><option value="">— Seleccione cuenta —</option>${opcionesCuentas(l.cuenta_id)}</select></td>
        <td class="num"><input data-field="debe" data-idx="${i}" type="number" step="0.01" min="0" value="${esc(l.debe)}" placeholder="0.00"></td>
        <td class="num"><input data-field="haber" data-idx="${i}" type="number" step="0.01" min="0" value="${esc(l.haber)}" placeholder="0.00"></td>
        <td style="text-align:center"><button type="button" class="link-danger" data-remove="${i}">Quitar</button></td>
      </tr>`).join('');
    actualizarTotales();
  }

  function actualizarTotales() {
    let debe = 0;
    let haber = 0;
    for (const l of lineasForm) {
      debe += Number(l.debe) || 0;
      haber += Number(l.haber) || 0;
    }
    const dif = debe - haber;
    const balanced = debe > 0 && Math.abs(dif) < 0.01;
    $('#lin-debe').textContent = money(debe);
    $('#lin-haber').textContent = money(haber);
    const est = $('#lin-estado');
    est.textContent = Math.abs(dif) < 0.01 ? '✓ Balanceado' : `Diferencia: ${money(dif)}`;
    est.className = balanced ? 'balanced' : 'unbalanced';
    guardar.disabled = !balanced;
  }

  body.addEventListener('input', (e) => {
    const field = e.target.dataset.field;
    if (!field) return;
    const i = Number(e.target.dataset.idx);
    if (!lineasForm[i]) return;
    lineasForm[i][field] = e.target.value;
    actualizarTotales();
  });
  body.addEventListener('change', (e) => {
    const field = e.target.dataset.field;
    if (!field) return;
    const i = Number(e.target.dataset.idx);
    if (!lineasForm[i]) return;
    lineasForm[i][field] = e.target.value;
    actualizarTotales();
  });
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    const i = Number(btn.dataset.remove);
    if (lineasForm.length <= 2) { showViewFlash('El asiento debe tener al menos dos líneas.', 'err'); return; }
    lineasForm.splice(i, 1);
    renderLineas();
  });

  $('#btn-add-linea').addEventListener('click', () => { lineasForm.push({ cuenta_id: '', debe: '', haber: '' }); renderLineas(); });
  $('#btn-cerrar-asiento').addEventListener('click', () => { wrap.style.display = 'none'; wrap.innerHTML = ''; });
  $('#btn-cancelar-asiento').addEventListener('click', () => { wrap.style.display = 'none'; wrap.innerHTML = ''; });

  renderLineas();

  $('#form-asiento').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const lineas = lineasForm.map((l) => ({
      cuenta_id: Number(l.cuenta_id) || null,
      debe: Number(l.debe) || 0,
      haber: Number(l.haber) || 0
    }));
    if (lineas.some((l) => !l.cuenta_id)) { showViewFlash('Seleccione una cuenta en todas las líneas.', 'err'); return; }
    if (lineas.some((l) => l.debe > 0 && l.haber > 0)) { showViewFlash('Una línea no puede tener Debe y Haber al mismo tiempo.', 'err'); return; }
    if (lineas.some((l) => l.debe <= 0 && l.haber <= 0)) { showViewFlash('Cada línea debe tener un monto en Debe o en Haber.', 'err'); return; }
    guardar.disabled = true;
    try {
      await api(`/empresas/${state.empresa.id}/asientos`, {
        method: 'POST',
        body: { fecha: f.fecha.value, tipo: 'diario', descripcion: f.descripcion.value.trim(), referencia: f.referencia.value.trim(), lineas }
      });
      await refreshView('Asiento de diario registrado correctamente.');
    } catch (err) {
      guardar.disabled = false;
      showViewFlash(err.message, 'err');
    }
  });
}

// ============================================================================
// Asientos de ajuste (Depreciación y Activo diferido)
// ============================================================================

function renderAjustes(content) {
  content.innerHTML = `
    <div class="view-head">
      <div>
        <h2>Asientos de ajuste</h2>
        <div class="sub">Ajustes automáticos de <b>Depreciación</b> y <b>Activo diferido</b> (requisito del trabajo final). Abajo se muestran los ajustes registrados.</div>
      </div>
    </div>
    <div class="no-print" style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap">
      <button class="btn ${tabAjuste === 'depreciacion' ? 'btn-primary' : 'btn-outline'}" id="tab-dep">Depreciación</button>
      <button class="btn ${tabAjuste === 'diferido' ? 'btn-primary' : 'btn-outline'}" id="tab-dif">Activo diferido</button>
    </div>
    <div id="ajuste-form"></div>
    <div id="ajuste-list"><div class="empty">Cargando ajustes...</div></div>`;

  $('#tab-dep').addEventListener('click', () => { tabAjuste = 'depreciacion'; renderWorkspace('ajustes'); });
  $('#tab-dif').addEventListener('click', () => { tabAjuste = 'diferido'; renderWorkspace('ajustes'); });

  if (tabAjuste === 'depreciacion') renderFormDepreciacion(); else renderFormDiferido();
  loadAjustesList();
}

async function loadAjustesList() {
  const box = $('#ajuste-list');
  if (!box) return;
  try {
    const entries = await api(`/empresas/${state.empresa.id}/asientos?tipo=ajuste`);
    box.innerHTML = `<div class="view-head"><div><h3>Ajustes registrados</h3><div class="sub">${entries.length} asientos de ajuste</div></div></div>` +
      renderJournalTable(entries, { showBadge: true, empty: 'No hay ajustes registrados todavía.' });
    attachEntryDelete(box);
  } catch (e) {
    box.innerHTML = `<div class="flash err">${esc(e.message)}</div>`;
  }
}

function renderFormDepreciacion() {
  const box = $('#ajuste-form');
  const activos = state.cuentas.filter((c) => c.tipo === 'ACTIVO' && !c.es_contra && c.grupo === 'no_corriente');
  const acumuladas = state.cuentas.filter((c) => c.tipo === 'ACTIVO' && c.es_contra);
  const gastos = state.cuentas.filter((c) => c.tipo === 'GASTO');
  if (!activos.length || !acumuladas.length || !gastos.length) {
    box.innerHTML = `<div class="empty">Para usar este ajuste necesita: una cuenta de activo no corriente, una cuenta de depreciación acumulada (contra-cuenta) y una cuenta de gasto. Puede crearlas o revisarlas en el Catálogo de cuentas.</div>`;
    return;
  }
  box.innerHTML = `
    <div class="panel">
      <h3>Ajuste por depreciación</h3>
      <form id="form-dep">
        <div class="form-row">
          <label class="field">Fecha *
            <input class="input" type="date" name="fecha" value="${hoyLocal()}" required></label>
          <label class="field" style="grid-column:span 2">Cuenta del activo *
            <select class="input" name="activo_cuenta_id" id="dep-activo" required>
              <option value="">— Seleccione el activo —</option>
              ${activos.map((c) => `<option value="${c.id}">${esc(c.codigo)} · ${esc(c.nombre)} (saldo: ${money(c.saldo)})</option>`).join('')}
            </select></label>
        </div>
        <div class="form-row">
          <label class="field">Cuenta de depreciación acumulada *
            <select class="input" name="depreciacion_acumulada_cuenta_id" required>
              <option value="">— Seleccione la contra-cuenta —</option>
              ${acumuladas.map((c) => `<option value="${c.id}">${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join('')}
            </select></label>
          <label class="field">Cuenta de gasto por depreciación *
            <select class="input" name="gasto_cuenta_id" required>
              <option value="">— Seleccione la cuenta de gasto —</option>
              ${gastos.map((c) => `<option value="${c.id}">${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join('')}
            </select></label>
          <label class="field">Meses del período
            <input class="input" type="number" name="meses" id="dep-meses" min="0.01" step="0.01" value="1"></label>
        </div>
        <div class="form-row">
          <label class="field">Costo (valor de adquisición) ₡ *
            <input class="input" type="number" name="costo" id="dep-costo" min="0" step="0.01" required></label>
          <label class="field">Valor residual ₡
            <input class="input" type="number" name="valor_residual" id="dep-residual" min="0" step="0.01" value="0"></label>
          <label class="field">Vida útil (años) *
            <input class="input" type="number" name="vida_util_anios" id="dep-vida" min="0.1" step="0.1" value="5" required></label>
        </div>
        <div class="form-row">
          <label class="field full">Descripción (opcional)
            <input class="input" name="descripcion" placeholder="Se genera automáticamente si la deja vacía"></label>
        </div>
        <div class="calc-box" id="dep-calc">Seleccione un activo y complete los datos para ver el cálculo.</div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Registrar ajuste de depreciación</button>
        </div>
      </form>
    </div>`;

  const calc = () => {
    const costo = Number($('#dep-costo').value) || 0;
    const residual = Number($('#dep-residual').value) || 0;
    const vida = Number($('#dep-vida').value) || 0;
    const meses = Number($('#dep-meses').value) || 0;
    let html = 'Complete costo, valor residual, vida útil y meses.';
    if (costo > 0 && vida > 0 && meses > 0 && residual < costo) {
      const mensual = (costo - residual) / (vida * 12);
      const monto = mensual * meses;
      html = `<b>Fórmula:</b> D = (Costo − Valor residual) ÷ (Vida útil × 12) × Meses<br>
        D = (${money(costo)} − ${money(residual)}) ÷ (${vida} × 12) × ${meses}<br>
        <b>Depreciación mensual:</b> ${money(mensual)} &nbsp;·&nbsp; <b>Ajuste del período:</b> ${money(monto)}<br>
        <small>Asiento: Debe ${money(monto)} a la cuenta de gasto / Haber ${money(monto)} a depreciación acumulada.</small>`;
      $('#dep-calc').innerHTML = html;
    } else {
      $('#dep-calc').innerHTML = html;
    }
  };
  ['#dep-costo', '#dep-residual', '#dep-vida', '#dep-meses'].forEach((sel) => $(sel).addEventListener('input', calc));
  $('#dep-activo').addEventListener('change', (e) => {
    const c = state.cuentas.find((x) => x.id === Number(e.target.value));
    if (c && c.saldo > 0) $('#dep-costo').value = Number(c.saldo.toFixed(2));
    calc();
  });
  calc();

  $('#form-dep').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('button[type="submit"]');
    const body = {
      fecha: f.fecha.value,
      activo_cuenta_id: Number(f.activo_cuenta_id.value) || null,
      depreciacion_acumulada_cuenta_id: Number(f.depreciacion_acumulada_cuenta_id.value) || null,
      gasto_cuenta_id: Number(f.gasto_cuenta_id.value) || null,
      costo: Number(f.costo.value),
      valor_residual: Number(f.valor_residual.value || 0),
      vida_util_anios: Number(f.vida_util_anios.value),
      meses: Number(f.meses.value || 1),
      descripcion: f.descripcion.value.trim()
    };
    if (!body.activo_cuenta_id || !body.depreciacion_acumulada_cuenta_id || !body.gasto_cuenta_id) {
      showViewFlash('Seleccione las tres cuentas del ajuste.', 'err');
      return;
    }
    btn.disabled = true;
    try {
      await api(`/empresas/${state.empresa.id}/ajustes/depreciacion`, { method: 'POST', body });
      await refreshView('Ajuste por depreciación registrado correctamente.');
    } catch (err) {
      btn.disabled = false;
      showViewFlash(err.message, 'err');
    }
  });
}

function renderFormDiferido() {
  const box = $('#ajuste-form');
  const activos = state.cuentas.filter((c) => c.tipo === 'ACTIVO' && c.grupo === 'diferido' && !c.es_contra);
  const gastos = state.cuentas.filter((c) => c.tipo === 'GASTO');
  if (!activos.length || !gastos.length) {
    box.innerHTML = `<div class="empty">Para usar este ajuste necesita una cuenta de activo diferido y una cuenta de gasto. Puede crearlas o revisarlas en el Catálogo de cuentas.</div>`;
    return;
  }
  box.innerHTML = `
    <div class="panel">
      <h3>Ajuste de activo diferido (gasto pagado por adelantado)</h3>
      <form id="form-dif">
        <div class="form-row">
          <label class="field">Fecha *
            <input class="input" type="date" name="fecha" value="${hoyLocal()}" required></label>
          <label class="field" style="grid-column:span 2">Cuenta de activo diferido *
            <select class="input" name="activo_cuenta_id" id="dif-activo" required>
              <option value="">— Seleccione el activo diferido —</option>
              ${activos.map((c) => `<option value="${c.id}">${esc(c.codigo)} · ${esc(c.nombre)} (saldo: ${money(c.saldo)})</option>`).join('')}
            </select></label>
        </div>
        <div class="form-row">
          <label class="field" style="grid-column:span 2">Cuenta de gasto *
            <select class="input" name="gasto_cuenta_id" required>
              <option value="">— Seleccione la cuenta de gasto —</option>
              ${gastos.map((c) => `<option value="${c.id}">${esc(c.codigo)} · ${esc(c.nombre)}</option>`).join('')}
            </select></label>
          <label class="field">Modalidad de cálculo
            <select class="input" name="modalidad" id="dif-modalidad">
              <option value="meses">Por meses del prepago</option>
              <option value="directo">Monto directo a amortizar</option>
            </select></label>
        </div>
        <div class="form-row" id="dif-grupo-meses">
          <label class="field">Monto total del prepago ₡ *
            <input class="input" type="number" name="monto_total" id="dif-total" min="0" step="0.01"></label>
          <label class="field">Meses del prepago *
            <input class="input" type="number" name="meses_total" id="dif-meses-total" min="1" step="1" value="6"></label>
          <label class="field">Meses consumidos del período *
            <input class="input" type="number" name="meses_consumidos" id="dif-meses-cons" min="0" step="0.01" value="1"></label>
        </div>
        <div class="form-row" id="dif-grupo-directo" style="display:none">
          <label class="field">Monto a amortizar ₡ *
            <input class="input" type="number" name="monto" id="dif-monto" min="0" step="0.01"></label>
        </div>
        <div class="form-row">
          <label class="field full">Descripción (opcional)
            <input class="input" name="descripcion" placeholder="Se genera automáticamente si la deja vacía"></label>
        </div>
        <div class="calc-box" id="dif-calc">Complete los datos para ver el cálculo.</div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Registrar ajuste de activo diferido</button>
        </div>
      </form>
    </div>`;

  const calc = () => {
    const modalidad = $('#dif-modalidad').value;
    $('#dif-grupo-meses').style.display = modalidad === 'meses' ? '' : 'none';
    $('#dif-grupo-directo').style.display = modalidad === 'directo' ? '' : 'none';
    let monto = 0;
    let html = '';
    if (modalidad === 'meses') {
      const total = Number($('#dif-total').value) || 0;
      const mt = Number($('#dif-meses-total').value) || 0;
      const mc = Number($('#dif-meses-cons').value) || 0;
      if (total > 0 && mt > 0 && mc >= 0 && mc <= mt) {
        monto = (total / mt) * mc;
        html = `<b>Fórmula:</b> Gasto del período = (Monto total ÷ Meses del prepago) × Meses consumidos<br>
          Gasto = (${money(total)} ÷ ${mt}) × ${mc} = <b>${money(monto)}</b><br>
          <small>Asiento: Debe ${money(monto)} a la cuenta de gasto / Haber ${money(monto)} al activo diferido.</small>`;
      } else {
        html = 'Complete monto total, meses del prepago y meses consumidos (consumidos ≤ total).';
      }
    } else {
      monto = Number($('#dif-monto').value) || 0;
      html = monto > 0
        ? `<b>Monto a amortizar:</b> ${money(monto)}<br><small>Asiento: Debe ${money(monto)} a la cuenta de gasto / Haber ${money(monto)} al activo diferido.</small>`
        : 'Indique el monto a amortizar.';
    }
    $('#dif-calc').innerHTML = html;
  };
  ['#dif-modalidad', '#dif-total', '#dif-meses-total', '#dif-meses-cons', '#dif-monto'].forEach((sel) => $(sel).addEventListener('input', calc));
  $('#dif-modalidad').addEventListener('change', calc);
  $('#dif-activo').addEventListener('change', (e) => {
    const c = state.cuentas.find((x) => x.id === Number(e.target.value));
    if (c && c.saldo > 0 && !$('#dif-total').value) $('#dif-total').value = Number(c.saldo.toFixed(2));
    calc();
  });
  calc();

  $('#form-dif').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector('button[type="submit"]');
    const modalidad = f.modalidad.value;
    const body = {
      fecha: f.fecha.value,
      activo_cuenta_id: Number(f.activo_cuenta_id.value) || null,
      gasto_cuenta_id: Number(f.gasto_cuenta_id.value) || null,
      descripcion: f.descripcion.value.trim()
    };
    if (!body.activo_cuenta_id || !body.gasto_cuenta_id) {
      showViewFlash('Seleccione el activo diferido y la cuenta de gasto.', 'err');
      return;
    }
    if (modalidad === 'meses') {
      body.monto_total = Number(f.monto_total.value);
      body.meses_total = Number(f.meses_total.value);
      body.meses_consumidos = Number(f.meses_consumidos.value);
    } else {
      body.monto = Number(f.monto.value);
    }
    btn.disabled = true;
    try {
      await api(`/empresas/${state.empresa.id}/ajustes/diferido`, { method: 'POST', body });
      await refreshView('Ajuste de activo diferido registrado correctamente.');
    } catch (err) {
      btn.disabled = false;
      showViewFlash(err.message, 'err');
    }
  });
}

// ============================================================================
// Mayorización (T)
// ============================================================================

async function renderMayor(content) {
  content.innerHTML = `
    <div class="view-head">
      <div>
        <h2>Mayorización (Esquemas de Mayor)</h2>
        <div class="sub">Cuentas T con movimientos de Debe y Haber del período seleccionado y su saldo.</div>
      </div>
    </div>
    <div class="periodo-bar no-print">
      ${periodoSelHtml()}
      <button class="btn btn-outline btn-sm" id="btn-imprimir">Imprimir / PDF</button>
      <span class="badge">Colones (₡ CRC)</span>
    </div>
    <div id="mayor-body"><div class="empty">Cargando mayorización...</div></div>`;
  attachPeriodoSelect(content, 'mayor');
  attachPrint(content);
  try {
    const r = rangeActual();
    const data = await api(`/empresas/${state.empresa.id}/mayorizacion${qs(r)}`);
    const body = $('#mayor-body');
    if (!data.cuentas.length) {
      body.innerHTML = `<div class="empty">No hay movimientos en el período seleccionado.</div>`;
      return;
    }
    const summary = `<div class="t-report-head">
      <div class="report-head" style="text-align:left;margin:0">
        <div class="report-company">${esc(data.empresa.nombre)}</div>
        <div class="report-title">${esc(data.titulo)}</div>
        <div class="report-date">${esc(data.fechaTexto)}</div>
      </div>
      <div class="t-summary">
        <span>Total Debe: <b>${money(data.totalDebe)}</b></span>
        <span>Total Haber: <b>${money(data.totalHaber)}</b></span>
        <span class="badge ${data.cuadra ? 'ok' : 'warn'}">${data.cuadra ? 'Cuadra' : 'No cuadra'}</span>
      </div>
    </div>`;
    const grid = data.cuentas.map((c) => {
      const n = Math.max(c.debe.length, c.haber.length);
      let rows = '';
      for (let i = 0; i < n; i++) {
        rows += `<tr><td>${c.debe[i] !== undefined ? money(c.debe[i]) : ''}</td><td>${c.haber[i] !== undefined ? money(c.haber[i]) : ''}</td></tr>`;
      }
      const saldoTxt = c.saldoTipo === 'deudor' ? 'Saldo deudor' : (c.saldoTipo === 'acreedor' ? 'Saldo acreedor' : 'Saldo');
      return `<div class="t-account">
        <div class="t-title">${esc(c.nombre)}<small>${esc(c.codigo)}</small></div>
        <table class="t-table">
          <thead><tr><th>DEBE</th><th>HABER</th></tr></thead>
          <tbody>${rows || '<tr><td></td><td></td></tr>'}</tbody>
          <tfoot>
            <tr class="t-total"><td>${money(c.totalDebe)}</td><td>${money(c.totalHaber)}</td></tr>
          </tfoot>
        </table>
        <div class="t-saldo"><span class="tipo">${saldoTxt}:</span> ${money(Math.abs(c.saldo))}</div>
      </div>`;
    }).join('');
    body.innerHTML = summary + `<div class="t-grid">${grid}</div>`;
  } catch (e) {
    $('#mayor-body').innerHTML = `<div class="flash err">${esc(e.message)}</div>`;
  }
}

// ============================================================================
// Reportes
// ============================================================================

function reportHeadHtml(data) {
  return `<div class="report-head">
    <div class="report-company">${esc(data.empresa.nombre)}</div>
    <div class="report-title">${esc(data.titulo)}</div>
    <div class="report-date">${esc(data.fechaTexto)}</div>
  </div>`;
}

function reportShell(content, view, title, sub) {
  content.innerHTML = `
    <div class="view-head">
      <div>
        <h2>${esc(title)}</h2>
        <div class="sub">${sub || ''}</div>
      </div>
    </div>
    <div class="periodo-bar no-print">
      ${periodoSelHtml()}
      <button class="btn btn-outline btn-sm" id="btn-imprimir">Imprimir / PDF</button>
      <span class="badge">Colones (₡ CRC)</span>
    </div>
    <div id="report-body"><div class="empty">Cargando reporte...</div></div>`;
  attachPeriodoSelect(content, view);
  attachPrint(content);
}

async function renderBalance(content) {
  reportShell(content, 'balance', 'Balance de comprobación', 'Balance de Comprobación Ajustado al cierre del período, con Debe, Haber y clasificación ES / ER.');
  try {
    const r = rangeActual();
    const data = await api(`/empresas/${state.empresa.id}/balance-comprobacion?hasta=${encodeURIComponent(r.hasta)}`);
    const rows = data.cuentas.map((c) => `<tr>
      <td>${esc(c.nombre)}</td>
      <td class="num">${c.columna === 'debe' ? money(c.monto) : ''}</td>
      <td class="num">${c.columna === 'haber' ? money(c.monto) : ''}</td>
      <td class="estado">${esc(c.estado)}</td>
    </tr>`).join('');
    $('#report-body').innerHTML = `
      <div class="report-sheet">
        ${reportHeadHtml(data)}
        <table class="report-table tb-table">
          <thead><tr><th>Cuenta</th><th>Debe</th><th>Haber</th><th>ES/ER</th></tr></thead>
          <tbody>
            ${rows || '<tr><td colspan="4">Sin saldos en el período.</td></tr>'}
            <tr class="grand-row">
              <td>SUMAS IGUALES</td>
              <td class="num">${money(data.totalDebe)}</td>
              <td class="num">${money(data.totalHaber)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <div class="report-footer-note">ES = Estado de Situación · ER = Estado de Resultados. Montos en colones costarricenses (₡ CRC).</div>
        ${data.cuadra ? '' : '<div class="report-warning">El balance de comprobación no cuadra. Revise los asientos registrados.</div>'}
      </div>`;
  } catch (e) {
    $('#report-body').innerHTML = `<div class="flash err">${esc(e.message)}</div>`;
  }
}

async function renderResultados(content) {
  reportShell(content, 'resultados', 'Estado de resultados', 'Ingresos, gastos y utilidad o pérdida del período. Estructura según la plantilla del curso.');
  try {
    const r = rangeActual();
    const data = await api(`/empresas/${state.empresa.id}/estado-resultados${qs(r)}`);
    const ingresos = data.ingresos.map((i) => `<tr class="income-row"><td>${esc(i.nombre)}</td><td class="num">${money(i.monto)}</td><td></td><td></td></tr>`).join('');
    const gastos = data.gastos.map((g) => `<tr class="expense-row"><td>${esc(g.nombre)}</td><td class="num">${money(g.monto)}</td><td></td><td></td></tr>`).join('');
    $('#report-body').innerHTML = `
      <div class="report-sheet">
        ${reportHeadHtml(data)}
        <table class="report-table">
          <thead><tr><th class="etiqueta-col">Cuenta</th><th>Monto</th><th>Total</th><th>Resultado</th></tr></thead>
          <tbody>
            <tr class="section-row"><td colspan="4">Ingresos</td></tr>
            ${ingresos || '<tr><td colspan="4">Sin ingresos.</td></tr>'}
            <tr class="subtotal-row"><td>Total de Ingresos</td><td></td><td class="num">${money(data.totalIngresos)}</td><td></td></tr>
            <tr class="empty-row"><td colspan="4"></td></tr>
            <tr class="section-row"><td colspan="4">Gastos</td></tr>
            ${gastos || '<tr><td colspan="4">Sin gastos.</td></tr>'}
            <tr class="subtotal-row"><td>Total gastos</td><td></td><td class="num">${money(data.totalGastos)}</td><td></td></tr>
            <tr class="empty-row"><td colspan="4"></td></tr>
            <tr class="grand-row"><td>Utilidad o pérdida del período</td><td></td><td></td><td class="num">${money(data.utilidad)}</td></tr>
          </tbody>
        </table>
        <div class="report-footer-note">Montos en colones costarricenses (₡ CRC).</div>
      </div>`;
  } catch (e) {
    $('#report-body').innerHTML = `<div class="flash err">${esc(e.message)}</div>`;
  }
}

function filaReport(c1, c2, c3, c4, c5, c6, cls = '') {
  const cell = (v, idx) => {
    if (typeof v === 'object' && v !== null) return `<td class="${v.cls || ''}"${v.colspan ? ` colspan="${v.colspan}"` : ''}>${v.html ?? ''}</td>`;
    return `<td>${v ?? ''}</td>`;
  };
  return `<tr class="${cls}">${[c1, c2, c3, c4, c5, c6].map((v, i) => cell(v, i)).join('')}</tr>`;
}

function numCell(n) { return { html: money(n), cls: 'num' }; }

async function renderSituacion(content) {
  reportShell(content, 'situacion', 'Estado de situación', 'Balance de Situación / Estado de Situación Financiera. Activos, pasivos y capital.');
  try {
    const r = rangeActual();
    const data = await api(`/empresas/${state.empresa.id}/estado-situacion?hasta=${encodeURIComponent(r.hasta)}`);
    let rows = '';
    const subhead = (t) => `<tr><td colspan="6" style="font-weight:700;border:none;padding-top:10px">${esc(t)}</td></tr>`;
    rows += `<tr class="section-row"><td colspan="6">Activos</td></tr>`;
    rows += subhead('Activos Circulantes');
    for (const a of data.activosCirculantes) rows += filaReport(esc(a.nombre), '', numCell(a.monto), '', '', '');
    rows += filaReport('Total Activo Circulante', '', '', numCell(data.totalActivoCirculante), '', '', 'subtotal-row');
    rows += subhead('Activos No Corrientes');
    for (const a of data.activosNoCorrientes) {
      rows += filaReport(esc(a.nombre), numCell(a.monto), '', '', '', '');
      for (const d of a.depreciaciones) rows += filaReport(esc(d.nombre), numCell(d.monto), '', '', '', '');
      rows += filaReport(`${esc(a.nombre)} neto`, '', numCell(a.neto), '', '', '', 'net-row');
    }
    rows += filaReport('Total activos no corrientes', '', '', numCell(data.totalActivosNoCorrientes), '', '', 'subtotal-row');
    rows += subhead('Activos Diferidos');
    for (const a of data.activosDiferidos) rows += filaReport(esc(a.nombre), '', numCell(a.monto), '', '', '');
    rows += filaReport('Total activos diferidos', '', '', numCell(data.totalActivosDiferidos), '', '', 'subtotal-row');
    rows += filaReport('Total Activos', '', '', '', '', numCell(data.totalActivos), 'grand-row');
    rows += `<tr class="section-row"><td colspan="6">Pasivos</td></tr>`;
    rows += subhead('Pasivos Circulantes');
    for (const p of data.pasivosCirculantes) rows += filaReport(esc(p.nombre), '', numCell(p.monto), '', '', '');
    rows += filaReport('Total pasivos circulantes', '', '', numCell(data.totalPasivosCirculantes), '', '', 'subtotal-row');
    rows += subhead('Pasivos no Circulantes');
    for (const p of data.pasivosNoCorrientes) rows += filaReport(esc(p.nombre), '', numCell(p.monto), '', '', '');
    rows += filaReport('Total pasivos no circulantes', '', '', numCell(data.totalPasivosNoCorrientes), '', '', 'subtotal-row');
    rows += subhead('Pasivos Diferidos');
    for (const p of data.pasivosDiferidos) rows += filaReport(esc(p.nombre), '', numCell(p.monto), '', '', '');
    rows += filaReport('Total pasivos diferidos', '', '', numCell(data.totalPasivosDiferidos), '', '', 'subtotal-row');
    rows += filaReport('Total Pasivos', '', '', '', numCell(data.totalPasivos), '', 'subtotal-row');
    rows += `<tr class="section-row"><td colspan="6">Capital</td></tr>`;
    rows += subhead('Capital Social');
    for (const c of data.capitalSocialItems) rows += filaReport(esc(c.nombre), '', numCell(c.monto), '', '', '');
    rows += filaReport('Total capital social', '', '', numCell(data.totalCapitalSocial), '', '', 'subtotal-row');
    rows += subhead('Capital Contable');
    for (const c of data.capitalContableItems) rows += filaReport(esc(c.nombre), '', numCell(c.monto), '', '', '');
    rows += filaReport('Utilidad o pérdida del período', '', numCell(data.utilidadPeriodo), '', '', '');
    rows += filaReport('Total capital contable', '', '', numCell(data.totalCapitalContable), '', '', 'subtotal-row');
    rows += filaReport('Total capital', '', '', '', numCell(data.totalCapital), '', 'subtotal-row');
    rows += filaReport('Total Pasivo y Capital', '', '', '', '', numCell(data.totalPasivoCapital), 'grand-row');
    $('#report-body').innerHTML = `
      <div class="report-sheet">
        ${reportHeadHtml(data)}
        <table class="report-table">
          <thead><tr><th>Cuenta</th><th>Costo / Dep. acumulada</th><th>Monto / Neto</th><th>Subtotal</th><th>Total</th><th>Total general</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="report-footer-note">Montos en colones costarricenses (₡ CRC). Los activos no corrientes se presentan netos de depreciación acumulada.</div>
        ${data.cuadra ? '' : '<div class="report-warning">El activo total no coincide con pasivo más capital. Revise la clasificación de cuentas y los asientos.</div>'}
      </div>`;
  } catch (e) {
    $('#report-body').innerHTML = `<div class="flash err">${esc(e.message)}</div>`;
  }
}

// ============================================================================
// Arranque
// ============================================================================
init();
