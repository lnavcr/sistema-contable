# Bitácora de desarrollo y pruebas

**Proyecto:** Sistema Contable para Ingenieros — Empresas de servicio (colones CRC)
**Fecha de construcción:** 21 de diciembre de 2026
**Carpeta:** `C:\Users\flaco\Downloads\Univ Central\ECN-20 Contabilidad\Proyecto`

---

## 1. Revisión de materiales del curso

- Se revisaron las plantillas de Excel de las semanas 2 a 11, con énfasis en:
  - **Semana 10:** `PRACTICA AJUSTES 3 OTRA TEJA ASIENTOS DE CIERRE .xlsx` (formato de referencia de Asientos, Mayorización, Balance de Comprobación, Estado de Resultados, Estado de Situación y Asientos de Cierre).
  - **Semana 15:** `CATALOGO DE CUENTAS.xls` (PUC comercial) y `GUIA TRABAJO FINAL CONTABILIDAD PARA INGENIEROS.docx`.
  - Transcripciones de clase (Semana 8, 9, 10) para confirmar criterios de:
    - Consumo de inventarios por diferencia: 15,000 − 11,000 = 4,000 y 10,000 − 8,000 = 2,000.
    - Ingresos cobrados por anticipado: 75,000 ÷ 2 meses = 37,500.
    - Depreciación en línea recta mensual.
    - Estructura de reportes (ES/ER, sumas iguales, presentación neta de activos no corrientes).
- **Catálogo simplificado:** se seleccionaron 56 cuentas del PUC aplicables a los ejemplos hechos a mano (Otra Teja, Zapatitos, etc.), incluyendo cuentas de activo, pasivo, patrimonio, ingreso, gasto y cuentas de depreciación acumulada vinculadas a su activo.

## 2. Arquitectura elegida

- **Backend:** Node.js 24 LTS / 22.13+ (ES Modules), servidor HTTP nativo (`node:http`), sin framework.
  - SQLite embebido con `node:sqlite` para ejecución local (sin dependencias externas).
  - PostgreSQL con `pg` para producción (configurable mediante `DATABASE_URL`).
  - Adaptador `src/db.js` que unifica consultas (`?` para SQLite → `$1..$n` en PostgreSQL), transacciones y generación de IDs.
- **Frontend:** SPA en HTML/CSS/JavaScript vanilla (`public/`), sin dependencias de compilación.
- **Base de datos:** 4 tablas (`empresas`, `cuentas`, `asientos`, `asiento_lineas`) + índices.
- **Multiempresa:** cada consulta filtra por `empresa_id`; al eliminar una empresa se borran en cascada sus líneas, asientos y cuentas.
- **Automatización:** `seed.js` carga 5 empresas de servicio y el ejemplo completo de Otra Teja, S.A.

## 3. Decisiones funcionales

| Tema | Decisión |
|---|---|
| Cuentas de ajuste automático | Solo **Depreciación** y **Activo diferido** (como pide la guía). Los demás ajustes del ejemplo de Otra Teja se cargan como asientos de ajuste manuales marcados como "Ajuste manual". |
| Depreciación | `(Costo − Valor residual) / (Vida útil años × 12) × Meses`. Genera Debe gasto / Haber depreciación acumulada. |
| Activo diferido | Por meses: `(Monto total / Meses del prepago) × Meses consumidos`; o monto directo. Genera Debe gasto / Haber activo diferido. |
| Asiento de diario | Valida partida doble (tolerancia de centavos), al menos 2 líneas, una cuenta por línea, monto > 0 y que las cuentas sean de la empresa. |
| Eliminación de cuentas | No permitida si la cuenta tiene movimientos. |
| Eliminación de empresa | Requiere confirmación; elimina todos los datos contables. |
| Moneda | Única: colones costarricenses (₡ CRC), formateada con prefijo ₡ y 2 decimales. |
| Períodos | Se derivan de los meses con asientos. El usuario escoge el período para ver mayorización, balance, resultados y situación. |
| Estado de situación | Los activos no corrientes se presentan a costo, depreciación acumulada y neto; el total debe cuadrar con pasivo + capital y el sistema lo verifica. |
| Seguridad | Autenticación HTTP Basic opcional (`BASIC_AUTH_USER` / `BASIC_AUTH_PASS`) para compartir el acceso con el profesor. |

## 4. Archivos principales creados

```
Proyecto/
  server.js
  package.json
  Dockerfile
  INICIAR.bat
  .env.example
  public/index.html, styles.css, app.js
  src/db.js, catalog.js, accounting.js, seed.js
  test/accounting.test.js, api.test.js
  pruebas/ui-dom.test.mjs
  README.md, MANUAL_DE_USUARIO.md, PASO_A_PASO_ACCESO_EN_LINEA.md, BITACORA.md
```

## 5. Pruebas realizadas y resultados

### 5.1 Pruebas de contabilidad (`node test/accounting.test.js`) — 9/9 en verde

| Prueba | Resultado |
|---|---|
| Otra Teja: diario y ajustes cargados (12 diario + 10 ajustes, todos cuadran) | ✔ |
| Otra Teja: balance de comprobación (Debe = Haber = ₡2.923.040,83; 32 cuentas) | ✔ |
| Otra Teja: estado de resultados (ingresos ₡407.519,17; gastos ₡54.855,00; utilidad ₡352.664,17) | ✔ |
| Otra Teja: estado de situación (activos ₡2.846.019,17 = pasivos ₡218.355,00 + capital ₡2.627.664,17; cuadra) | ✔ |
| Mayorización (32 cuentas T; efectivo saldo deudor ₡750.000,00; capital acreedor ₡2.275.000,00) | ✔ |
| Período Setiembre 2015 detectado correctamente | ✔ |
| Mantenimiento de cuentas: crear, rechazar código duplicado, actualizar, eliminar; no elimina cuenta con movimientos | ✔ |
| Asientos: rechaza asiento desbalanceado y acepta balanceado | ✔ |
| Multiempresa aislada: nueva empresa con 2 ajustes automáticos (depreciación ₡9.000,00 y activo diferido ₡3.000,00), no afecta a Otra Teja; eliminación de empresa | ✔ |

### 5.2 Pruebas de API HTTP (`node test/api.test.js`) — 3/3 en verde

| Prueba | Resultado |
|---|---|
| Sirve HTML y JS estáticos, `/api/health`, lista de 5 empresas | ✔ |
| Endpoints de reportes de Otra Teja (balance, resultados, situación, mayorización, períodos) | ✔ |
| Flujo HTTP completo: crear empresa, asiento, rechazo de desbalanceado, ajustes de depreciación y diferido, CRUD de cuenta, eliminación de empresa | ✔ |

### 5.3 Prueba de interfaz DOM (`pruebas/ui-dom.test.mjs`, con jsdom) — 33/33 en verde

Se simuló la interfaz real (DOM) con jsdom y un servidor real:
- Pantalla inicial con 5 empresas, botón Borrar empresa y moneda colones.
- Selección de Otra Teja y carga de inicio con datos y períodos.
- Balance de comprobación: título, SUMAS IGUALES ₡2.923.040,83, clasificación ES/ER y listado de cuentas.
- Estado de resultados: ingresos ₡407.519,17, gastos ₡54.855,00, utilidad ₡352.664,17 y 2 ingresos.
- Estado de situación: circulantes ₡785.019,17, no corrientes ₡2.027.833,33, diferidos ₡33.166,67, activos = pasivo y capital ₡2.846.019,17, pasivos ₡218.355,00, capital ₡2.627.664,17.
- Mayorización: 32 cuentas T, saldo de efectivo ₡750.000,00, saldos deudores y acreedores.
- Diario: asiento de apertura, totales, formulario con 2 líneas iniciales y opción de agregar línea.
- Catálogo: al menos 50 cuentas y apertura del formulario de cuenta.
- Ajustes: formularios de Depreciación y Activo diferido disponibles.
- Estados anteriores: lista de períodos permite escoger y ver estados.
- Sin errores de JavaScript en consola.

> Nota: no se pudo generar capturas de pantalla en navegador headless dentro del entorno de ejecución (bloqueo de sandbox a procesos de Chrome/Edge); la verificación visual del diseño no se completó. La estructura y el contenido del DOM se comprobaron con jsdom y las pruebas de peticiones HTTP.

## 6. Verificación manual sugerida para el video de 20 minutos

1. Pantalla inicial: mostrar las 5 empresas, crear una nueva empresa con todos los datos y volver a la lista.
2. Seleccionar Otra Teja, S.A. y mostrar el inicio con la lista de estados anteriores.
3. Catálogo de cuentas: agregar una cuenta, editarla y mostrar que no se puede eliminar una cuenta con movimientos.
4. Asientos de diario: crear un asiento (debe = haber), mostrar el rechazo de un asiento desbalanceado.
5. Asientos de ajuste: registrar una depreciación y un activo diferido; ver el cálculo en pantalla y el asiento generado.
6. Mayorización: mostrar cuentas T y saldos.
7. Balance de comprobación: SUMAS IGUALES.
8. Estado de resultados y Estado de situación: utilidad y cuadre de activos = pasivos + capital.
9. Eliminar la empresa nueva con confirmación (demuestra que se borran todos sus datos) y verificar que las demás empresas siguen intactas.
10. Mostrar la ejecución de las pruebas automáticas (`node test/accounting.test.js` y `node test/api.test.js`).
