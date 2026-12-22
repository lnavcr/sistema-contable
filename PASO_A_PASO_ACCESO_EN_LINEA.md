# Paso a paso: publicar el Sistema Contable en línea

Esta guía explica **qué debe crear usted** para poner el sistema en internet y que el profesor pueda ingresar a verlo e interactuar con él. El sistema ya está programado y probado localmente; solo falta crear una base de datos PostgreSQL en la nube y alojar la aplicación Node.js.

> **Importante:** el sistema usa SQLite cuando se ejecuta localmente (sin instalar nada). Para producción en línea se debe usar **PostgreSQL**, porque el almacenamiento local de los servicios en la nube puede borrarse en cada despliegue. El código ya está preparado: solo hay que configurar la variable de entorno `DATABASE_URL` con la cadena de conexión de la base que usted cree.

---

## Lo que usted debe crear (lista de verificación)

| # | Recurso | Dónde | Para qué |
|---|---|---|---|
| 1 | Base de datos PostgreSQL | Neon.tech **o** Azure Database for PostgreSQL | Guardar empresas, cuentas, asientos y estados. |
| 2 | Repositorio con el código | GitHub (recomendado) **o** despliegue local con Azure CLI | Que el hosting tome el código. |
| 3 | Servicio web Node.js | Render.com (más fácil) **o** Azure App Service | Publicar la aplicación y obtener una URL https. |
| 4 | Variables de entorno | Panel del servicio web | `DATABASE_URL`, usuario/clave de acceso, etc. |
| 5 | (Opcional) Dominio | Render/Azure | URL personalizada; no es obligatorio. |

---

# Opción A (recomendada): Render.com + Neon.tech

Es la forma más rápida (aproximadamente 15 minutos) y no requiere tarjeta de crédito para los planes gratuitos.

## A1. Crear la base de datos PostgreSQL en Neon

1. Entre a <https://neon.tech> y cree una cuenta (puede usar GitHub o Google).
2. Cree un **Project**:
   - Nombre del proyecto: `sistema-contable`.
   - Región: la más cercana (por ejemplo `AWS us-east-1`).
   - PostgreSQL: la versión por defecto está bien (16).
3. En el panel del proyecto, abra **Connection Details** / **Connection string**.
4. Copie la cadena de conexión, se ve parecida a:
   ```
   postgresql://usuario:CONTRASENA@ep-xxxxx.us-east-1.aws.neon.tech/contabilidad?sslmode=require
   ```
   - Si la base por defecto no se llama `contabilidad`, puede usar el nombre que aparezca (por ejemplo `neondb`); no es necesario crearla aparte.
   - Guarde esta cadena en un lugar seguro. **Es la que irá en `DATABASE_URL`.**
5. No necesita crear tablas ni ejecutar SQL: el sistema las crea automáticamente al iniciar (y carga las 5 empresas demo si la base está vacía).

## A2. Subir el código a GitHub

1. Cree una cuenta en <https://github.com> si no la tiene.
2. Cree un repositorio nuevo, por ejemplo `sistema-contable` (puede ser privado).
3. Abra una terminal (PowerShell) en la carpeta del proyecto:
   ```powershell
   cd "C:\Users\flaco\Downloads\Univ Central\ECN-20 Contabilidad\Proyecto"
   git init
   git add .
   git commit -m "Sistema contable para empresas de servicio - moneda CRC"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/sistema-contable.git
   git push -u origin main
   ```
   - Si es la primera vez que usa Git, configure su nombre y correo:
     ```powershell
     git config --global user.name "Su Nombre"
     git config --global user.email "su@correo.com"
     ```
   - El archivo `.gitignore` ya excluye `node_modules/`, `data/` (SQLite local), `.env` y `_work/`, así que no se sube información sensible ni la base local.
   - Si no tiene Git, puede instalar **Git for Windows** desde <https://git-scm.com/download/win>.

## A3. Crear el servicio web en Render

1. Entre a <https://render.com> con su cuenta de GitHub.
2. **New +** → **Web Service**.
3. Conecte el repositorio `sistema-contable`.
4. Complete:
   - **Name:** `sistema-contable` (o el nombre que prefiera; la URL será `https://sistema-contable.onrender.com`).
   - **Region:** la más cercana.
   - **Branch:** `main`.
   - **Runtime:** `Node`.
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
   - **Instance Type:** `Free` (para entrega/prueba del curso está bien; se suspende por inactividad y la primera carga puede tardar unos 30 segundos).
5. En **Environment Variables** agregue (una por una):

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | Pegue aquí la cadena de conexión de Neon del paso A1. |
   | `NODE_ENV` | `production` |
   | `BASIC_AUTH_USER` | Por ejemplo `profesor` (usuario para entrar). |
   | `BASIC_AUTH_PASS` | Una contraseña que usted elija (no la comparta en el repositorio). |
   | `SEED_DEMO` | Déjelo vacío o `1` para cargar las 5 empresas demo. Si quiere empezar sin datos demo, ponga `0`. |

   > Render asigna el puerto automáticamente en la variable `PORT`; el sistema ya la usa. No haga falta configurar ninguna otra variable.
6. Presione **Create Web Service**.
7. Espere a que el estado pase a **Live** (puede tardar 2–5 minutos la primera vez).
8. Abra la URL que muestra Render (por ejemplo `https://sistema-contable.onrender.com`).
9. El navegador pedirá usuario y contraseña (los de `BASIC_AUTH_USER` / `BASIC_AUTH_PASS`). Ese acceso es lo que le compartirá al profesor.

Al primer acceso, la base PostgreSQL vacía se inicializa automáticamente (tablas + datos demo). Si ya existe información, no se duplica nada.

## A4. Actualizar el sistema más adelante

```powershell
cd "C:\Users\flaco\Downloads\Univ Central\ECN-20 Contabilidad\Proyecto"
git add .
git commit -m "Descripción del cambio"
git push
```

Render vuelve a desplegar solo. La base de datos PostgreSQL conserva los datos.

---

# Opción B: Azure (App Service + Azure Database for PostgreSQL)

Use esta opción si prefiere Azure (por ejemplo, si cuenta con crédito de estudiante). También funciona con Azure CLI o con el Portal.

## B1. Crear la base de datos PostgreSQL en Azure

### Por el Portal web

1. Entre a <https://portal.azure.com>.
2. **Create a resource** → busque **Azure Database for PostgreSQL** → **Flexible Server** → **Create**.
3. Complete:
   - **Subscription:** su suscripción.
   - **Resource group:** cree uno nuevo, por ejemplo `rg-contabilidad`.
   - **Server name:** un nombre único, por ejemplo `pg-contabilidad-12345`.
   - **Region:** la más cercana (por ejemplo East US).
   - **Workload type / Compute:** **Burstable**, el tamaño más pequeño (B1ms) para probar.
   - **PostgreSQL version:** la que ofrezca el portal (16 o superior).
   - **Admin username:** por ejemplo `contadm`.
   - **Password:** una contraseña segura; anótela.
4. **Networking:**
   - **Connectivity method:** Public access (allowed IP addresses).
   - Marque **Allow public access from any Azure service within Azure to this server** o habilite la opción equivalente, y agregue su IP actual.
5. **Review + create** → **Create** y espere a que el servidor esté disponible.
6. Entre al recurso → **Databases** → **Add** → cree una base llamada `contabilidad` (o use la base por defecto `postgres`, aunque es mejor una dedicada).
7. Copie la cadena de conexión. En el resumen del servidor está el **Host** (por ejemplo `pg-contabilidad-12345.postgres.database.azure.com`). La cadena para la aplicación es:
   ```
   postgresql://contadm:TU_PASSWORD@pg-contabilidad-12345.postgres.database.azure.com:5432/contabilidad?sslmode=require
   ```
   - Si la contraseña tiene caracteres especiales como `@`, `:`, `/`, `#`, `%`, debe codificarlos en URL (por ejemplo `@` → `%40`). Una contraseña solo con letras y números evita problemas.

### Por Azure CLI (alternativa)

```powershell
az login
az group create --name rg-contabilidad --location eastus
az postgres flexible-server create `
  --resource-group rg-contabilidad `
  --name pg-contabilidad-12345 `
  --location eastus `
  --admin-user contadm `
  --admin-password "SuPasswordSegura123" `
  --sku-name Standard_B1ms `
  --tier Burstable `
  --public-access 0.0.0.0
az postgres flexible-server db create `
  --resource-group rg-contabilidad `
  --server-name pg-contabilidad-12345 `
  --database-name contabilidad
```

Luego construya la `DATABASE_URL` con el host que muestre `az postgres flexible-server show --resource-group rg-contabilidad --name pg-contabilidad-12345 --query fullyQualifiedDomainName -o tsv`.

## B2. Publicar la aplicación en Azure App Service

### Por Azure CLI (desde la carpeta Proyecto)

1. Instale la CLI de Azure desde <https://learn.microsoft.com/cli/azure/install-azure-cli> e inicie sesión con `az login`.
2. Desde la carpeta `Proyecto`:
   ```powershell
   cd "C:\Users\flaco\Downloads\Univ Central\ECN-20 Contabilidad\Proyecto"
   az webapp up --name sistema-contable-12345 --resource-group rg-contabilidad --runtime "NODE:24-lts" --sku B1
   ```
   - El nombre debe ser único en todo Azure (la URL será `https://sistema-contable-12345.azurewebsites.net`).
   - Si su suscripción no tiene el runtime `NODE:24-lts`, use `NODE:22-lts` o el más reciente que muestre `az webapp list-runtimes --os linux`.
3. Configure el comando de inicio (necesario porque el servidor no usa Express sino `node server.js`):
   ```powershell
   az webapp config set --resource-group rg-contabilidad --name sistema-contable-12345 --startup-file "node server.js"
   ```
4. Configure las variables de entorno:
   ```powershell
   az webapp config appsettings set --resource-group rg-contabilidad --name sistema-contable-12345 --settings `
     DATABASE_URL="postgresql://contadm:TU_PASSWORD@pg-contabilidad-12345.postgres.database.azure.com:5432/contabilidad?sslmode=require" `
     NODE_ENV="production" `
     BASIC_AUTH_USER="profesor" `
     BASIC_AUTH_PASS="SuClaveDeAcceso123" `
     SCM_DO_BUILD_DURING_DEPLOYMENT="true"
   ```
5. Espere a que termine el despliegue y abra `https://sistema-contable-12345.azurewebsites.net`. Pida usuario y contraseña (Basic Auth).
6. Si la App Service no instala `pg` automáticamente, revise **Deployment Center / Log stream**: el comando de compilación debe ejecutar `npm install`. Alternativamente, active **Settings → Configuration → General settings → Startup Command** con `npm start` y verifique que en `package.json` está `"start": "node server.js"`.

### Por el Portal (resumen)

1. **Create a resource** → **Web App** → Runtime stack **Node 24 LTS** (o 22 LTS), OS Linux, plan B1 (o F1 si está disponible).
2. **Deployment Center:** conecte su repositorio de GitHub y la rama `main`; Azure ejecutará `npm install` y `npm start`.
3. **Configuration → Application settings:** agregue `DATABASE_URL`, `NODE_ENV`, `BASIC_AUTH_USER`, `BASIC_AUTH_PASS` (y `SCM_DO_BUILD_DURING_DEPLOYMENT=true` si despliega con zip/local git).
4. **Configuration → General settings → Startup Command:** `node server.js`.
5. Guarde y reinicie; abra la URL.

## B3. Poner el sistema bajo el dominio o URL que verá el profesor

- La URL gratuita `https://<nombre>.azurewebsites.net` ya sirve.
- Si desea un dominio propio: **Custom domains** en App Service, agregue el dominio y un certificado TLS administrado.

---

# Opción C: Docker (cualquier VPS o Azure Container Apps)

El proyecto incluye un `Dockerfile` (Node 24 Alpine). Para probar en un servidor con Docker:

```powershell
cd "C:\Users\flaco\Downloads\Univ Central\ECN-20 Contabilidad\Proyecto"
docker build -t sistema-contable .
docker run -d --name contabilidad -p 8080:8080 `
  -e DATABASE_URL="postgresql://usuario:clave@host:5432/contabilidad?sslmode=require" `
  -e BASIC_AUTH_USER="profesor" `
  -e BASIC_AUTH_PASS="SuClaveDeAcceso123" `
  sistema-contable
```

Luego abra `http://IP-o-dominio:8080`. Para HTTPS y dominio, use un proxy inverso (Caddy/Nginx) o un servicio como Azure Container Apps.

---

# Seguridad recomendada para compartir con el profesor

- **Configure `BASIC_AUTH_USER` y `BASIC_AUTH_PASS`** en el hosting: así solo entra quien tenga la URL, usuario y contraseña. Comparta esos datos con el profesor por separado del repositorio.
- No suba contraseñas al repositorio ni al archivo `README`.
- Use una contraseña distinta y segura para la base de datos.
- La base de datos PostgreSQL debe tener SSL habilitado (Neon y Azure lo traen por defecto; la aplicación usa SSL automáticamente).
- Haga copias de seguridad: Neon y Azure PostgreSQL ofrecen respaldos automáticos; en el plan gratuito pueden ser limitados.

---

# Qué debe hacer para probar el sistema localmente antes de publicarlo

1. Instale Node.js 24 LTS desde <https://nodejs.org>.
2. Abra PowerShell en la carpeta `Proyecto`.
3. Ejecute:
   ```powershell
   node server.js
   ```
4. Abra <http://localhost:3000>. Verá la pantalla de selección con 5 empresas demo. Seleccione **Otra Teja, S.A.** para ver el ejercicio completo del curso.
5. Pruebas automáticas:
   ```powershell
   node test/accounting.test.js
   node test/api.test.js
   ```

---

# Solución de problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Se configuró DATABASE_URL pero no está instalado el paquete "pg"` | El hosting no ejecutó `npm install` o usó `--omit=dev` sin instalar dependencias. | Verifique el **Build Command** (`npm install`) en Render, o `SCM_DO_BUILD_DURING_DEPLOYMENT=true` en Azure, y redespliegue. |
| `Este runtime de Node.js no tiene el módulo node:sqlite` | Intentó usar SQLite con una versión antigua de Node. | Use Node 24 LTS localmente; en la nube configure `DATABASE_URL` (PostgreSQL) para no depender de SQLite. |
| Error de SSL al conectar PostgreSQL | La cadena no incluye SSL o el servidor no lo permite. | Asegure `?sslmode=require` en la cadena. Para PostgreSQL local sin SSL use `PGSSL=disable`. |
| `The server does not support SSL connections` en PostgreSQL local | Usa PostgreSQL local sin SSL y la aplicación pide SSL por defecto. | Agregue `PGSSL=disable` en variables de entorno. |
| La página tarda mucho en abrir en Render | Plan gratuito: la instancia se suspende por inactividad. | Espere ~30–60 s y recargue; es normal en el plan gratuito. |
| Error 404 o página en blanco | No se copió la carpeta `public/` o el build falló. | Revise los logs del hosting; el repositorio debe incluir `public/`. |
| No se cargan empresas demo | Base ya tenía datos o `SEED_DEMO=0`. | Si desea datos demo, use una base vacía y no configure `SEED_DEMO=0`; si no, cree sus empresas con **Nueva empresa**. |
| Cambié el código y no aparece la nueva versión | No se hizo commit/push o el hosting aún está desplegando. | Haga `git commit` y `git push`; espere el nuevo deploy en Render/Azure. |

---

## Resumen de variables de entorno

| Variable | Obligatoria en producción | Valor de ejemplo |
|---|---|---|
| `DATABASE_URL` | Sí | `postgresql://usuario:clave@host:5432/contabilidad?sslmode=require` |
| `PORT` | No (la asigna el hosting) | `8080` |
| `NODE_ENV` | No | `production` |
| `BASIC_AUTH_USER` | Recomendada | `profesor` |
| `BASIC_AUTH_PASS` | Recomendada | `ClaveSegura123` |
| `SEED_DEMO` | No | `0` para no cargar demo; omitir para demo |
| `PGSSL` | No | `disable` solo para PostgreSQL local sin SSL |

Con esto, el sistema queda en línea con la base de datos que usted cree y el profesor puede ingresar con el usuario y la contraseña configurados a la URL del servicio.
