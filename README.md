# Sistema Contable · Empresas de Servicio · Colones (CRC)

Sistema web de contabilidad básica para **empresas de servicio**, desarrollado como trabajo final del curso **ECN-20 Contabilidad para Ingenieros**. Se basa en los formatos y la estructura de las plantillas del curso (Semana 10: `PRACTICA AJUSTES 3 OTRA TEJA ASIENTOS DE CIERRE`) y en el catálogo PUC comercial de la Semana 15.

## 1. Módulos incluidos

| Módulo | Descripción |
|---|---|
| **Selección / creación de empresas** | Lista de empresas existentes, creación en formulario aparte (Razón social, Cédula Jurídica, Teléfono, Provincia, Cantón, Distrito, Dirección exacta, Código actividad económica), eliminación con confirmación (borra empresa y todos sus datos contables). |
| **Mantenimiento de cuentas** | Catálogo básico reducido (56 cuentas PUC aplicables a los ejemplos del curso). Agregar, editar y eliminar cuentas (no permite eliminar cuentas con movimientos). Cuentas de depreciación acumulada vinculadas a su activo. |
| **Asientos de diario** | Registro de asientos con partida doble. Valida que Debe = Haber, cuentas de la empresa, fechas y montos. Se puede eliminar un asiento y se recalculan los estados. |
| **Asientos de ajuste** | Módulo automático de **Depreciación** (costo, valor residual, vida útil en años, meses) y **Activo diferido** (gasto pagado por adelantado, por meses o monto directo). Solo esos dos tipos se generan automáticamente. |
| **Mayorización (T)** | Esquemas de mayor en cuentas T con movimientos de Debe y Haber, totales y saldo deudor/acreedor. |
| **Balance de comprobación ajustado** | Cuenta, Debe, Haber y clasificación **ES** (Estado de Situación) / **ER** (Estado de Resultados), con fila **SUMAS IGUALES**. |
| **Estado de resultados** | Ingresos, Total de Ingresos, Gastos, Total gastos y Utilidad o pérdida del período. |
| **Estado de situación** | Activos circulantes, no corrientes (con depreciación acumulada y neto), diferidos, Total Activos; Pasivos circulantes, no corrientes y diferidos; Capital Social, Capital Contable y Total Pasivo y Capital. |
| **Estados anteriores** | Lista de períodos (meses) con asientos. Se escoge un período y el estado que se desea ver. |
| **Multiempresa** | Al menos 5 empresas de servicio con datos separados. Se incluyen 5 empresas demo (Otra Teja, S.A. con el ejemplo completo del curso y 4 empresas más). |
| **Moneda** | Única: **colones costarricenses (₡ CRC)**. |
| **En línea** | Local con SQLite (incluido en Node.js); en producción con **PostgreSQL** usando la variable `DATABASE_URL`. |

## 2. Requisitos del trabajo final (Semana 15)

- Mantenimiento de cuentas con catálogo básico: `Catálogo de cuentas`.
- Asientos de diario y ajustes (depreciación y activo diferido):** ✔ `Asientos de diario` y `Asientos de ajuste`.
- Proceso de mayorización en T y saldos:** ✔ `Mayorización (T)`.
- Reportes balance de comprobación, estado de resultados y estado de situación: ✔.
- Al menos 5 empresas de servicio:** ✔ (demo incluye 5; se pueden crear más).
- Moneda colones: ✔ (₡ CRC).
- Publicación en línea con base de datos:** ✔ guía en [`PASO_A_PASO_ACCESO_EN_LINEA.md`](PASO_A_PASO_ACCESO_EN_LINEA.md).
- Pruebas de programación:** ✔ pruebas automáticas en `test/` y registro en [`BITACORA.md`](BITACORA.md).

## 3. Cómo ejecutar localmente

Requiere **Node.js 24 LTS** (o 22.13+). No requiere instalar dependencias para usar SQLite local (el módulo `node:sqlite` viene incluido en Node.js).

```powershell
cd "C:\Users\flaco\Downloads\Univ Central\ECN-20 Contabilidad\Proyecto"
node server.js
```

Abrir en el navegador: <http://localhost:3000>

En Windows también puede hacer doble clic en [`INICIAR.bat`](INICIAR.bat).

- Base de datos local: `data/contabilidad.db` (SQLite).
- En el primer arranque se crean las tablas y se cargan los datos demo (5 empresas).
- Si desea una base vacía (sin empresas demo), iniciar con `SEED_DEMO=0`:
  ```powershell
  $env:SEED_DEMO='0'; node server.js
  ```
- Para usar PostgreSQL localmente o en la nube: configure `DATABASE_URL` y ejecute `npm install` (instala `pg`).

## 4. Pruebas automáticas

```powershell
cd Proyecto
node test/accounting.test.js
node test/api.test.js
```

Resultados esperados: 9 pruebas de contabilidad + 3 pruebas de API en verde. Ver [`BITACORA.md`](BITACORA.md).

También existe una prueba de interfaz (DOM con jsdom) opcional en `pruebas/ui-dom.test.mjs`; requiere `jsdom` instalado aparte (`npm install --no-save jsdom`).

## 5. Datos demo

Al inicializar una base vacía se cargan:

1. **Otra Teja, S.A.** — ejemplo completo del curso (12 asientos de diario + ajustes de depreciación, activo diferido, intereses, ingresos anticipados y consumo de inventarios). Resultados que coinciden con la plantilla de Semana 10:
   - Balance de comprobación: **₡2.923.040,83** por lado.
   - Estado de resultados: ingresos ₡407.519,17 − gastos ₡54.855,00 = utilidad **₡352.664,17**.
   - Estado de situación: activos **₡2.846.019,17** = pasivos ₡218.355,00 + capital ₡2.627.664,17.
2. **Servicios Integrales del Valle S.A.**
3. **Consultoría Financiera Omega S.A.**
4. **Estudio Contable Beta S.A.**
5. **Soluciones Tecnológicas Gamma S.A.**

Las últimas cuatro tienen asientos sencillos de ejemplo para demostrar la separación de datos.

## 6. Estructura del proyecto

```
Proyecto/
├── server.js                 Servidor HTTP + API REST
├── package.json
├── Dockerfile
├── INICIAR.bat
├── .env.example
├── public/
│   ├── index.html
│   ├── styles.css
│   └── app.js                SPA completa (vanilla JS)
├── src/
│   ├── db.js                 Adaptador SQLite / PostgreSQL
│   ├── catalog.js            Catálogo básico de cuentas (PUC)
│   ├── accounting.js         Lógica contable, ajustes y reportes
│   └── seed.js               Empresas y ejemplo Otra Teja
├── test/
│   ├── accounting.test.js    Pruebas de contabilidad
│   └── api.test.js           Pruebas de API HTTP
├── pruebas/
│   └── ui-dom.test.mjs       Prueba DOM de la interfaz (jsdom)
├── README.md
├── MANUAL_DE_USUARIO.md
├── PASO_A_PASO_ACCESO_EN_LINEA.md
└── BITACORA.md
```

## 7. Reglas de cálculo

**Depreciación** (ajuste automático):

```
D mensual = (Costo − Valor residual) ÷ (Vida útil en años × 12)
Ajuste del período = D mensual × Meses del período
```

Asiento: **Debe** cuenta de gasto por depreciación / **Haber** depreciación acumulada.

**Activo diferido** (ajuste automático):

```
Gasto del período = (Monto total del prepago ÷ Meses del prepago) × Meses consumidos
```

Asiento: **Debe** cuenta de gasto / **Haber** cuenta de activo diferido.

También se puede indicar un monto directo a amortizar.

## 8. Clasificación de cuentas y estados

- **ACTIVO / PASIVO / PATRIMONIO** → `ES` (Estado de Situación).
- **INGRESO / GASTO** → `ER` (Estado de Resultados).
- **Grupos**: Activo y Pasivo: circulante, no corriente, diferido; Patrimonio: capital social, capital contable; Ingreso y Gasto.
- Las cuentas de **depreciación acumulada** se marcan como contra-cuenta (`es_contra = 1`) y se vinculan a su cuenta de activo para presentar el valor neto en el Estado de Situación.
- La utilidad del período se calcula automáticamente y se incorpora al Capital Contable.

## 9. API principal

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/api/empresas` | Listar / crear empresa |
| GET/DELETE | `/api/empresas/:id` | Obtener / eliminar empresa y sus datos |
| GET/POST | `/api/empresas/:id/cuentas` | Listar / crear cuenta |
| PUT/DELETE | `/api/cuentas/:id` | Editar / eliminar cuenta |
| GET/POST | `/api/empresas/:id/asientos` | Listar / crear asiento de diario |
| DELETE | `/api/empresas/:id/asientos/:asientoId` | Eliminar asiento |
| POST | `/api/empresas/:id/ajustes/depreciacion` | Generar ajuste de depreciación |
| POST | `/api/empresas/:id/ajustes/diferido` | Generar ajuste de activo diferido |
| GET | `/api/empresas/:id/mayorizacion?desde=&hasta=` | Mayorización en T |
| GET | `/api/empresas/:id/balance-comprobacion?hasta=` | Balance de comprobación |
| GET | `/api/empresas/:id/estado-resultados?desde=&hasta=` | Estado de resultados |
| GET | `/api/empresas/:id/estado-situacion?hasta=` | Estado de situación |
| GET | `/api/empresas/:id/periodos` | Períodos con asientos |
| GET | `/api/empresas/:id/resumen` | Conteos y datos de la empresa |

## 10. Variables de entorno

| Variable | Uso |
|---|---|
| `PORT` | Puerto HTTP (por defecto `3000`; en la nube se usa el que asigne la plataforma). |
| `DATABASE_URL` | Cadena de conexión PostgreSQL (producción). Si no se define, se usa SQLite local. |
| `SQLITE_PATH` | Ruta de la base SQLite local (opcional). |
| `SEED_DEMO` | `0` para no cargar empresas demo en una base vacía. |
| `BASIC_AUTH_USER` / `BASIC_AUTH_PASS` | Si ambos se definen, protege toda la aplicación con autenticación HTTP Basic. |
| `PGSSL` | `disable` para PostgreSQL sin SSL (local). Por defecto SSL activo. |

## 11. Dónde personalizar textos, formularios y formato de moneda

Todo el texto visible de la interfaz está en **`public/app.js`** (no hay que recompilar ni reiniciar el servidor; basta guardar y recargar la página con Ctrl+F5):

| Qué desea cambiar | Dónde está en `public/app.js` |
|---|---|
| Título de la página | `public/index.html` (`<title>`). |
| Títulos, menú lateral, botones y etiquetas | Plantillas dentro de `renderSelect`, `renderNuevaEmpresa`, `renderWorkspace`, `renderHome`, `renderCuentas`, `renderDiario`, `renderAjustes`, `renderMayor`, `renderBalance`, `renderResultados`, `renderSituacion`, `renderPeriodos`. |
| Formulario de empresa (Nueva empresa) | `renderNuevaEmpresa()` — busca `<form id="form-empresa">`. |
| Formulario de cuenta (Catálogo) | `abrirFormCuenta()` — busca `<form id="form-cuenta">`. |
| Formulario de asiento de diario | `abrirFormAsiento()` — busca `<form id="form-asiento">`. |
| Formulario de ajuste por depreciación | `renderFormDepreciacion()` — busca `<form id="form-dep">`. |
| Formulario de ajuste de activo diferido | `renderFormDiferido()` — busca `<form id="form-dif">`. |
| Estilos, colores y tamaños | `public/styles.css`. |
| Nombres y códigos de las cuentas del catálogo | `src/catalog.js` (aplica a empresas **nuevas**; las ya creadas se editan desde el sistema, en **Catálogo de cuentas**, o con SQL). |
| Empresas demo y descripciones de asientos | `src/seed.js` (solo aplica cuando la base está vacía). |

**Formato de moneda:** la función `money()` al inicio de `public/app.js` controla cómo se muestran todos los montos. Está configurada para colones de Costa Rica con punto de miles y coma decimal: `₡450.000,00`.

**Importante al editar:** guarde siempre los archivos como **UTF-8 (sin BOM)**. Si los edita con PowerShell, use `Set-Content -Encoding utf8` de PowerShell 7 o mejor un editor como VS Code / Notepad++; no use `Get-Content`/`Set-Content` sin codificación en Windows PowerShell 5.1 porque puede dañar las tildes y el símbolo ₡ (texto corrupto por doble codificación).
