# Manual de usuario

## 1. Pantalla inicial: seleccionar o crear empresa

Al abrir el sistema se muestra la lista de empresas existentes (datos demo: 5 empresas). Cada tarjeta muestra razón social, cédula jurídica, ubicación, código de actividad económica, cantidad de cuentas y asientos.

Opciones por empresa:

- **Seleccionar:** entra al sistema con esa empresa y carga sus cuentas, asientos y estados.
- **Ver estados:** entra directamente a la lista de **Estados anteriores por período**.
- **Borrar empresa:** está habilitada porque la empresa ya existe. Pide confirmación indicando que se eliminará la empresa y todos sus datos contables.

Botón **+ Nueva empresa:** abre un formulario aparte con:

- Nombre de la empresa (Razón social) *
- Cédula Jurídica
- Teléfono
- Provincia
- Cantón
- Distrito
- Dirección exacta
- Código actividad económica

Al guardar, el sistema crea automáticamente el catálogo básico de cuentas de la nueva empresa y vuelve a la pantalla de selección, donde ya aparece en la lista.

## 2. Pantalla principal de la empresa

Al seleccionar una empresa se muestra un menú lateral con:

- **Inicio:** datos de la empresa, estadísticas, accesos rápidos y la lista de **Estados anteriores por período** con botones para ver Balance, Resultados y Situación de cada período.
- **Catálogo de cuentas:** mantenimiento de cuentas.
- **Asientos de diario:** registro de operaciones.
- **Asientos de ajuste:** depreciación y activo diferido.
- **Mayorización (T):** esquemas de mayor con saldos.
- **Balance de comprobación**, **Estado de resultados**, **Estado de situación**.
- **Estados anteriores:** lista de períodos para escoger y ver estados.

El botón **Cambiar empresa** regresa a la pantalla de selección.

## 3. Mantenimiento de cuentas

1. Menú **Catálogo de cuentas**.
2. Use el buscador (código o nombre) o el filtro por tipo.
3. Botón **+ Agregar cuenta**:
   - Código y nombre.
   - Tipo: Activo, Pasivo, Patrimonio, Ingreso o Gasto.
   - Grupo: para Activo/Pasivo (Circulante, No corriente, Diferido), para Patrimonio (Capital social, Capital contable), para Ingreso (Ingreso), para Gasto (Gasto).
   - Si es **depreciación acumulada**, marque la casilla *Es depreciación acumulada (contra-cuenta)*; el tipo se fija en Activo, la naturaleza en acreedora, el estado en ES y puede escoger la **cuenta vinculada (activo)** para que el Estado de Situación calcule el neto.
4. **Editar** modifica una cuenta. Si la cuenta ya tiene movimientos, solo se permite cambiar código, nombre y grupo (no el tipo, naturaleza o si es contra-cuenta).
5. **Eliminar** pide confirmación; no se permite eliminar cuentas con movimientos.

La columna **Saldo actual** muestra el saldo acumulado de la cuenta (Debe − Haber).

## 4. Asientos de diario

1. Menú **Asientos de diario** → **+ Nuevo asiento**.
2. Complete fecha, descripción y referencia (opcional).
3. En la tabla de líneas:
   - Seleccione la cuenta.
   - Escriba el monto en **Debe** o en **Haber** (no ambos en la misma línea).
   - **+ Agregar línea** agrega más líneas; **Quitar** elimina una.
4. El sistema muestra Total Debe, Total Haber y si está **Balanceado**. El botón de guardar se habilita solo cuando Debe = Haber y el monto es mayor a cero.
5. Al guardar se actualiza la lista de asientos (con formato de diario: FECHA, DETALLE, DEBE, HABER y la descripción debajo de cada asiento) y se recalifican mayorización y estados.

Cada asiento tiene un enlace **Eliminar** con confirmación.

## 5. Asientos de ajuste

El módulo tiene dos pestañas, correspondientes a los dos ajustes permitidos en el trabajo final:

### 5.1 Depreciación

Complete:

- Fecha.
- Cuenta del activo (cuenta de activo no corriente, no contra-cuenta). Al seleccionarla se propone su saldo actual como costo (puede editarlo).
- Cuenta de depreciación acumulada (contra-cuenta de activo).
- Cuenta de gasto por depreciación (gasto).
- Costo (valor de adquisición), valor residual, vida útil en años y meses del período (normalmente 1).

El sistema muestra en pantalla:

```
Depreciación mensual = (Costo − Valor residual) ÷ (Vida útil años × 12)
Ajuste del período   = Depreciación mensual × Meses
```

y genera automáticamente:

- **Debe:** cuenta de gasto por depreciación.
- **Haber:** depreciación acumulada.

### 5.2 Activo diferido

Complete:

- Fecha.
- Cuenta del activo diferido (grupo Diferido).
- Cuenta de gasto.
- Modalidad:
  - **Por meses del prepago:** monto total del prepago, meses del prepago y meses consumidos (el sistema calcula `(total ÷ meses) × consumidos`).
  - **Monto directo:** monto a amortizar.

Genera:

- **Debe:** cuenta de gasto.
- **Haber:** cuenta de activo diferido.

### 5.3 Ajustes registrados

Debajo de los formularios se listan todos los asientos de ajuste registrados, con una etiqueta (**Depreciación**, **Activo diferido** o **Ajuste manual** para los del ejemplo del curso) y botón **Eliminar**. Los ajustes manuales que trae Otra Teja, S.A. provienen del ejercicio original del curso (intereses, ingresos anticipados y consumo de inventarios), pero el sistema solo genera automáticamente los dos tipos solicitados.

## 6. Mayorización (T)

1. Menú **Mayorización (T)**.
2. Seleccione el período (o "Todos los períodos") en la lista desplegable.
3. Se muestran las cuentas T de las cuentas con movimientos en el período: debe, haber, totales y saldo deudor o acreedor.
4. Botón **Imprimir / PDF** para imprimir el reporte.

## 7. Balance de comprobación

1. Seleccione el período (o todos).
2. Se muestra el **Balance de Comprobación Ajustado** con:
   - Cuenta, Debe, Haber y clasificación **ES / ER**.
   - Fila **SUMAS IGUALES** con los totales de Debe y Haber.
3. Botón **Imprimir / PDF**.

## 8. Estado de resultados

1. Seleccione el período.
2. Se muestra:
   - **Ingresos** (cuentas de ingreso) y **Total de Ingresos**.
   - **Gastos** (cuentas de gasto) y **Total gastos**.
   - **Utilidad o pérdida del período**.

## 9. Estado de situación

1. Seleccione el período.
2. Se muestra:
   - **Activos**: circulantes, no corrientes (cada activo con su depreciación acumulada y su valor neto) y diferidos; **Total Activos**.
   - **Pasivos**: circulantes, no corrientes y diferidos; **Total Pasivos**.
   - **Capital**: Capital Social y Capital Contable (utilidad o pérdida del período); **Total capital**.
   - **Total Pasivo y Capital** (debe igualar el Total Activos; el sistema indica visualmente si cuadra).

## 10. Estados anteriores

- **Inicio** muestra la lista de períodos con botones Balance, Resultados y Situación.
- **Estados anteriores** muestra la misma lista completa y botones para ver los estados de todos los períodos.
- Al elegir un período, en los reportes puede cambiar de período con el selector de la parte superior sin volver al inicio.

## 11. Ejemplo de prueba (Otra Teja, S.A.)

La empresa demo **Otra Teja, S.A.** contiene el ejercicio del curso (Semana 10):

- 12 asientos de diario de setiembre 2015.
- Ajustes: depreciación de equipo de cómputo, edificio y equipo de oficina; seguros de incendio y vehículo; alquiler; intereses ganados y gastados; ingresos cobrados por adelantado; consumo de materiales y suministros.
- Balance de comprobación: **₡2.923.040,83** por lado.
- Estado de resultados: utilidad **₡352.664,17**.
- Estado de situación: activos **₡2.846.019,17** = pasivos **₡218.355,00** + capital **₡2.627.664,17**.
