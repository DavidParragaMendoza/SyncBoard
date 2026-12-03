# SyncBoard

Lienzo colaborativo en tiempo real orientado a **Pizarra de Arquitectura de Software**, construido con **TypeScript**, **Node.js**, **WebSockets (`ws`)**, **RxJS** y **React + Vite (HTML/SVG)** bajo la arquitectura **Functional Core, Imperative Shell (FCIS)**.

## Características principales

- **Pizarra de Arquitectura de Software:** Nodos tipados (`servicio`, `baseDatos`, `apiGateway`, `cola`, `notaTecnica`) y conexiones dirigidas con borrado en cascada puro.
- **Salas aisladas:** Creación e ingreso con `codigoSala` y nombre de usuario, con aislamiento estricto entre salas.
- **Arquitectura FCIS:** Núcleo funcional 100% puro e inmutable (`paquetes/nucleo`) y contratos sin dependencias externas (`paquetes/compartido`).
- **Pipeline Reactivo (RxJS):** Doble carril en servidor (comandos autoritativos sin throttling vía `groupBy` + `scan`; cursores efímeros con `throttleTime(40ms)` por usuario) y 3 consumidores independientes (sincronización, métricas reactivas y auditoría).
- **Resolución de conflictos y asincronía:** Control de concurrencia optimista por `versionEsperada` (`CONFLICTO_VERSION`), espera asíncrona de confirmación con `timeout(3000)` (`TIMEOUT_CONFIRMACION`) y reconexión automática con *backoff* exponencial.
- **Mismo origen para túnel único:** Express sirve la aplicación web compilada y monta `ws` en `/ws` desde el puerto `3000`.

## Estructura del monorepo (`npm workspaces`)

```text
SyncBoard/
├── package.json              # Workspaces y scripts globales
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

## Comandos disponibles

```bash
# Instalar dependencias de todos los workspaces
npm install

# Compilar paquetes TypeScript
npm run compilar

# Ejecutar pruebas automatizadas (Vitest)
npm test

# Ejecutar verificación de lint (incluyendo reglas funcionales estrictas)
npm run lint

# Iniciar servidor (cuando servidor y cliente estén implementados)
npm run iniciar
```

### Exposición remota con Cloudflare Quick Tunnel

```bash
cloudflared tunnel --url http://localhost:3000
```
