# SyncBoard

Lienzo colaborativo en tiempo real orientado a **Pizarra de Arquitectura de Software**, construido con **TypeScript**, **Node.js**, **WebSockets (`ws`)**, **RxJS** y **React + Vite (HTML/SVG)** bajo la arquitectura **Functional Core, Imperative Shell (FCIS)**.

---

## Características principales

- **Pizarra de Arquitectura de Software:** Nodos tipados (`servicio`, `baseDatos`, `apiGateway`, `cola`, `notaTecnica`) y conexiones dirigidas con borrado en cascada puro.
- **Salas aisladas:** Creación e ingreso con `codigoSala` y nombre de usuario, con aislamiento estricto entre salas.
- **Arquitectura FCIS:** Núcleo funcional 100% puro e inmutable (`paquetes/nucleo`) y contratos sin dependencias externas (`paquetes/compartido`).
- **Pipeline Reactivo (RxJS):** Doble carril en servidor (comandos autoritativos sin throttling vía `groupBy` + `scan`; cursores efímeros con `throttleTime(40ms)` por usuario) y 3 consumidores independientes (sincronización, métricas reactivas y auditoría).
- **Resolución de conflictos y asincronía:** Control de concurrencia optimista por `versionEsperada` (`CONFLICTO_VERSION`), espera asíncrona de confirmación con `timeout(3000)` (`TIMEOUT_CONFIRMACION`) y reconexión automática con *backoff* exponencial.
- **Mismo origen para túnel único:** Express sirve la aplicación web compilada y monta `ws` en `/ws` desde el puerto `3000`.

---

## 1. Prerrequisitos (qué descargar e instalar)

Antes de clonar y ejecutar el proyecto, asegúrate de tener instaladas las siguientes herramientas:

1. **Git:** Para clonar el repositorio (`https://git-scm.com/downloads`).
2. **Node.js (v20 LTS o superior, incluye `npm`):** Descárgalo desde `https://nodejs.org/`.
3. **Cloudflared (Cloudflare Quick Tunnel):** Necesario solo si vas a exponer tu servidor local a internet con HTTPS/WSS para pruebas remotas desde otro dispositivo.
   - **Windows (con winget):**
     ```powershell
     winget install --id Cloudflare.cloudflared
     ```
   - **macOS (con Homebrew):**
     ```bash
     brew install cloudflared
     ```
   - **Linux (Debian / Ubuntu):**
     Descarga e instala el paquete oficial desde `https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/`.

   > **Importante:** Después de instalar `cloudflared`, **cierra y vuelve a abrir tu terminal** para que el sistema reconozca el comando en el `PATH`.

Verifica que todo quedó bien instalado:

```bash
git --version
node -v
npm -v
cloudflared --version
```

> **Nota para Windows PowerShell:** Si al ejecutar `npm` aparece el error *"no se puede cargar el archivo npm.ps1 porque la ejecución de scripts está deshabilitada"*, tienes dos opciones:
> - Usar `npm.cmd` en lugar de `npm` (ej. `npm.cmd install`, `npm.cmd run iniciar`), o
> - Habilitar scripts locales una sola vez en PowerShell:
>   ```powershell
>   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
>   ```

---

## 2. Instalación, compilación y ejecución paso a paso

### Enlace a video demostrativo:
```bash
https://upse-my.sharepoint.com/:f:/g/personal/ronald_parragamendoza3006_upse_edu_ec/IgCg4CzXGvPiTINsPAwFteXiAXf8cqOX32Ha8ExDGOWkK2E?e=spKQv9
```

### Paso 1: Clonar el repositorio

```bash
git clone https://github.com/DavidParragaMendoza/SyncBoard
cd SyncBoard
```

### Paso 2: Instalar dependencias del monorepo

```bash
npm install
```
*(En PowerShell si `npm.ps1` está bloqueado: `npm.cmd install`)*

### Paso 3: Compilar los 4 paquetes

Este comando compila el frontend React/Vite en `paquetes/cliente/dist` y transpila TypeScript en `compartido`, `nucleo` y `servidor`:

```bash
npm run compilar
```

### Paso 4: Verificar pruebas automatizadas y lint (recomendado)

```bash
npm test
npm run lint
```

Deberías ver todas las pruebas Vitest en verde (en `compartido`, `nucleo`, `servidor` y `cliente`) y cero errores de ESLint.

### Paso 5: Iniciar el servidor unificado (HTTP + WebSocket)

```bash
npm run iniciar
```

El servidor quedará escuchando en el **puerto `3000`** sirviendo todo desde el mismo origen:
- **Aplicación web:** `http://localhost:3000`
- **WebSocket:** `ws://localhost:3000/ws`
- **Estado / salud:** `http://localhost:3000/salud`

> **Si el puerto `3000` ya está ocupado:** puedes indicar otro puerto con la variable de entorno `PUERTO`:
> - **Windows PowerShell:** `$env:PUERTO=3001; npm.cmd run iniciar`
> - **macOS / Linux (bash/zsh):** `PUERTO=3001 npm run iniciar`

---

## 3. Compartir el puerto `3000` con Cloudflare Quick Tunnel (`cloudflared`)

Con el servidor corriendo en la **Terminal 1** (`npm run iniciar`), abre una **Terminal 2** y ejecuta:

```bash
cloudflared tunnel --url http://localhost:3000
```
*(Si usaste otro puerto, ej. `3001`, cambia la URL a `http://localhost:3001`.)*

En la consola aparecerá una URL pública temporal similar a:

```text
https://<subdominio-aleatorio>.trycloudflare.com
```

### Qué tener en cuenta al usar el túnel
- Abre esa URL `https://...trycloudflare.com` desde otro computador o desde un teléfono conectado a otra red (por ejemplo datos móviles).
- El cliente detecta automáticamente el protocolo `https:` y abre el WebSocket seguro `wss://<subdominio-aleatorio>.trycloudflare.com/ws` sobre el mismo origen, sin configuración extra.
- **No cierres ninguna de las dos terminales** mientras dure la prueba o demostración.
- Para detener todo al finalizar, presiona `Ctrl + C` en la **Terminal 2** (`cloudflared`) y luego `Ctrl + C` en la **Terminal 1** (servidor Node.js).

---

## 4. Guía de pruebas manuales (paso a paso)

Usa esta lista de verificación para probar todas las funcionalidades y requisitos técnicos una vez levantado el servidor (en `http://localhost:3000` o mediante la URL `https://...trycloudflare.com`):

### Prueba 1 — Conexión multiusuario / remota
1. En el **Dispositivo A** (PC), abre la URL, escribe tu nombre (ej. `Ana`), opcionalmente un código de sala (o déjalo vacío para autogenerarlo) y haz clic en **Crear pizarra**.
2. En la barra superior, haz clic en **Copiar** junto al código de sala.
3. En el **Dispositivo B** (otra ventana/navegador o celular vía `cloudflared`), abre la misma URL, selecciona **Unirse con código**, ingresa otro nombre (ej. `Beto`) y pega el código de la sala.
4. **Resultado esperado:** Ambos dispositivos muestran `Conectado` y la lista `USUARIOS CONECTADOS (2)` actualizada al instante sin recargar la página.

### Prueba 2 — Aislamiento estricto entre salas
1. Abre una **tercera pestaña**, crea una sala con otro código distinto (ej. `OTRA-01`).
2. Crea nodos en la sala original.
3. **Resultado esperado:** Ningún nodo, cursor ni métrica de la primera sala aparece en la segunda sala.

### Prueba 3 — Edición colaborativa, conexiones y borrado en cascada
1. En `Ana`, agrega elementos desde la barra izquierda (`+ API Gateway`, `+ Servicio`, `+ Base de Datos`).
2. En `Beto`, edita el título de un nodo con el botón `✎` y haz clic en **Guardar** (observa cómo el badge sube de `v1` a `v2`).
3. En `Beto`, escribe una etiqueta (ej. `HTTP`), haz clic en **Conectar nodos**, selecciona el nodo origen y luego el nodo destino.
4. En `Ana`, arrastra un nodo a otra posición y suéltalo (`pointerup`).
5. Haz clic en `×` sobre uno de los nodos que tenga una conexión.
6. **Resultado esperado:** Todos los cambios se reflejan en vivo en ambos clientes; al eliminar un nodo conectado, el **Functional Core** elimina automáticamente sus conexiones asociadas (borrado en cascada) y todo queda registrado en el panel derecho **Historial** con usuario, hora y `vSala`.

### Prueba 4 — Cursores remotos y telemetría RxJS (`throttleTime`)
1. Mueve el cursor rápidamente en círculos sobre el lienzo de `Ana` mientras miras el **Dispositivo B** y la barra superior.
2. **Resultado esperado:** El cursor remoto de `Ana` se mueve fluido por encima de los nodos en `Beto`, y en la píldora de telemetría se observa que `cursores emitidos` es menor que `cursores recibidos` (por ejemplo `🎯 cursores 86/151`), demostrando el control de ráfagas con `throttleTime(40ms)` sin frenar las operaciones de edición.

### Prueba 5 — Conflicto concurrente (`CONFLICTO_VERSION`)
1. Con un nodo en la misma versión (ej. `v1`), abre el editor `✎` de ese **mismo nodo** en `Ana` y en `Beto` antes de guardar ninguno *(o arrástralo simultáneamente en ambos y suelta uno después del otro)*.
2. En `Ana`, cambia el título a `Auth A` y haz clic en **Guardar** (`v1 → v2` aceptado).
3. Luego en `Beto`, cambia el título a `Auth B` y haz clic en **Guardar** (todavía lleva `versionEsperada: 1`).
4. **Resultado esperado:** `Beto` recibe un aviso amarillo en pantalla (`⚠ Conflicto de versión...`), su tarjeta revierte automáticamente a `Auth A (v2)` y el contador en la barra superior sube a `⚠ 1 conflictos`.

### Prueba 6 — Timeout real de 3s (`TIMEOUT_CONFIRMACION`), reconexión y recuperación
1. En la pestaña de `Beto`, abre **DevTools (`F12`) → Network** y cambia el throttling a **Offline** *(o activa Modo Avión si estás en celular)*.
2. Intenta mover o editar un nodo en `Beto` y espera **3 segundos**.
3. **Resultado esperado:** Aparece la notificación controlada de timeout (`⏱ Tiempo de espera agotado (3s)...`) y el indicador pasa a `Reconectando...`.
4. Mientras `Beto` sigue sin red, crea un nodo nuevo desde `Ana`.
5. Vuelve a poner a `Beto` **Online** (`No throttling`).
6. **Resultado esperado:** `Beto` se reconecta automáticamente por *backoff* exponencial y recibe el estado vigente completo (`sala:estado`) incluyendo el nodo creado durante su desconexión y todo el historial.

### Prueba 7 — Salud del servidor y auditoría JSON
1. Abre `http://localhost:3000/salud` en el navegador (debe responder `200 OK` con `{ "estado": "ok", ... }`).
2. Revisa la **Terminal 1** donde corre el servidor: verás la bitácora JSON estructurada emitida por `consumidorAuditoria` para cada operación aceptada, rechazada y error de protocolo.

---

## 5. Solución de problemas frecuentes

- **`cloudflared` no se reconoce después de instalarlo:** Cierra todas las ventanas de terminal y abre una nueva para recargar el `PATH`.
- **La interfaz web muestra texto JSON diciendo *"compila paquetes/cliente"***: Te faltó ejecutar `npm run compilar` antes de `npm run iniciar`.
- **Cambios en el frontend no se reflejan en `http://localhost:3000`:** El servidor en `:3000` sirve los archivos compilados en `paquetes/cliente/dist`; ejecuta nuevamente `npm run compilar` y recarga el navegador.
- **Error `EADDRINUSE` en el puerto `3000`:** Ya tienes otra instancia corriendo o otro servicio usa el `3000`. Detén el proceso anterior o usa `PUERTO=3001`.

---

## Estructura del monorepo (`npm workspaces`)

```text
SyncBoard/
├── package.json              # Workspaces y scripts globales (compilar, iniciar, test, lint)
├── tsconfig.base.json        # Configuración TypeScript estricta compartida
├── eslint.config.mjs         # Reglas de código y candados funcionales para nucleo/compartido
└── paquetes/
    ├── compartido/           # Contratos TS, Resultado<T, E>, constantes y validadores puros (0 deps)
    ├── nucleo/               # Functional Core puro e inmutable + pruebas unitarias (0 deps)
    ├── servidor/             # Imperative Shell backend: Express + ws + Pipeline RxJS
    └── cliente/              # Imperative Shell frontend: React + Vite + lienzo HTML/SVG + RxJS ligero
```

## Convenciones del proyecto

- **Idioma del código:** Todo identificador (archivos, variables, funciones, tipos y eventos WebSocket) se escribe en **español** usando `camelCase` (`PascalCase` para tipos/interfaces y componentes React; `MAYUSCULAS_CON_GUION_BAJO` para constantes y códigos de error).
- **Aislamiento de dependencias:** `paquetes/compartido` y `paquetes/nucleo` mantienen `"dependencies": {}` para garantizar pureza FCIS de forma mecánica.
