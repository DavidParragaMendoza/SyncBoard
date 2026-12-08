# SyncBoard — Pizarra Colaborativa de Arquitectura en Tiempo Real

**Programación Funcional · Unidad 4 · Reto integrador**

Lienzo colaborativo en tiempo real orientado a **Pizarra de Arquitectura de Software**, construido con **TypeScript**, **Node.js**, **WebSockets (`ws`)**, **RxJS** y **React + Vite (HTML/SVG)** bajo la arquitectura **Functional Core, Imperative Shell (FCIS)**.

> **Video demostrativo (3 a 5 minutos):** [Ver video demostrativo en SharePoint](https://upse-my.sharepoint.com/:f:/g/personal/ronald_parragamendoza3006_upse_edu_ec/IgCg4CzXGvPiTINsPAwFteXiAXf8cqOX32Ha8ExDGOWkK2E?e=spKQv9)

---

## Integrantes del equipo

| Integrante | Usuario GitHub | Contribuciones principales |
| :--- | :--- | :--- |
| **David Párraga Mendoza** | `@DavidParragaMendoza` | Arquitectura FCIS, núcleo funcional, pipeline RxJS, integración servidor/cliente y documentación |
| **Deivy** *(completar apellidos si corresponde)* | `@Deivy22` | Desarrollo, pruebas colaborativas remotas y validación funcional |


---

## 1. Descripción del proyecto y stack tecnológico

**SyncBoard** permite que varios usuarios ingresen simultáneamente a una misma sala mediante un código de acceso (`codigoSala`) y un nombre de usuario para diseñar diagramas de arquitectura de software en vivo sin recargar la página.

### Funcionalidades implementadas
- **Pizarra de Arquitectura de Software:** Creación, edición, movimiento y eliminación de nodos tipados (`servicio`, `baseDatos`, `apiGateway`, `cola`, `notaTecnica`) y conexiones dirigidas con etiqueta y **borrado en cascada puro** (al eliminar un nodo, el núcleo elimina automáticamente todas sus conexiones asociadas).
- **Salas aisladas:** Creación con código autogenerado (`ARQ-XXXX`) o personalizado, ingreso por código y aislamiento estricto de estado, cursores, historial y métricas entre salas.
- **Presencia en tiempo real:** Lista de usuarios conectados con color determinístico y cursores remotos suavizados sobre el lienzo.
- **Historial y auditoría:** Registro cronológico por sala indicando qué usuario realizó cada operación, cuándo y qué `versionSala` produjo.
- **Recuperación automática:** Al conectarse o reconectarse (con *backoff* exponencial + *jitter*), el cliente recibe la fotografía vigente completa (`sala:estado`) mientras el servidor siga activo.
- **Resolución explícita de conflictos:** Control de concurrencia optimista por `versionEsperada` con aviso visual y convergencia automática al estado autoritativo del servidor.

### Stack tecnológico
- **Obligatorio:** Node.js (v20+ LTS), TypeScript (modo estricto), WebSocket (`ws`), RxJS, Cloudflare Quick Tunnel (`cloudflared` con HTTPS/WSS).
- **Complementario:** Express (servidor HTTP y archivos estáticos desde el mismo origen), React + Vite (interfaz y lienzo HTML/SVG), Vitest (pruebas automatizadas), ESLint (calidad y candados de pureza).
- **Restricciones respetadas:** Sin *polling* para sincronización, sin Firebase/Supabase Realtime/Yjs, sin lógica de negocio en callbacks de WebSocket ni en componentes de interfaz.

---

## 2. Arquitectura obligatoria: Functional Core, Imperative Shell (FCIS)

El proyecto aplica estrictamente **FCIS** separando el proyecto en 4 paquetes mediante `npm workspaces`. Los paquetes `@syncboard/compartido` y `@syncboard/nucleo` mantienen `"dependencies": {}` en su `package.json`, garantizando de forma mecánica que ninguna regla de negocio dependa de red, WebSockets, DOM, reloj o almacenamiento.

```mermaid
flowchart TB
    subgraph Clientes["Clientes Web (Imperative Shell · React + Vite + RxJS)"]
        UI["Interfaz y Lienzo HTML/SVG\n(App, LienzoArquitectura, PanelLateral)"]
        CLI_RX["clienteTiempoReal.ts\nthrottleTime(40ms) · timeout(3000ms) · backoff"]
    end

    TUNEL["Cloudflare Quick Tunnel\nHTTPS / WSS (mismo origen :3000)"]

    subgraph Servidor["Servidor Node.js (Imperative Shell · Express + ws)"]
        HTTP["Express (:3000)\nSirve cliente/dist y GET /salud"]
        WS["puenteWebSocket.ts (/ws)\nAdaptador de entrada/salida y límites de bytes"]

        subgraph Pipeline["Pipeline Reactivo · RxJS (pipelineServidor.ts)"]
            VAL["Validación de entrada\nvalidarMensajeCliente()"]
            C1["Carril 1 · Comandos Autoritativos\ngroupBy(codigoSala) → scan(aplicarComandoSala)\n(Sin throttling · Cero pérdida)"]
            C2["Carril 2 · Cursores Efímeros\ngroupBy(sala:usuario) → throttleTime(40ms)\n(Control de ráfagas)"]
        end

        subgraph Consumidores["3 Consumidores Independientes"]
            CONS1["consumidorSincronizacion\nDifusión WS, confirmaciones y snapshots"]
            CONS2["consumidorMetricas\nTelemetría reactiva cada 500ms"]
            CONS3["consumidorAuditoria\nBitácora JSON estructurada"]
        end
    end

    subgraph Core["Núcleo Funcional Puro (0 dependencias)"]
        NUCLEO["aplicarComandoSala(estado, comando, contexto)\nResultado<TransicionSala, ErrorDominio>\nTransformaciones 100% inmutables"]
    end

    UI <--> CLI_RX
    CLI_RX <--> TUNEL
    TUNEL <--> HTTP
    TUNEL <--> WS
    WS --> VAL
    VAL --> C1
    VAL --> C2
    C1 --> NUCLEO
    NUCLEO --> C1
    C1 --> CONS1
    C1 --> CONS2
    C1 --> CONS3
    C2 --> CONS1
    C2 --> CONS2
    CONS1 --> WS
    CONS2 --> WS
```

### Separación de responsabilidades
- **Núcleo Funcional (`paquetes/nucleo` y `paquetes/compartido`):**
  - `aplicarComandoSala(estado, comando, contexto)` es una función pura y determinística: recibe el estado actual de la sala, el comando y el contexto inyectado (`marcaTiempo`, `idEvento`, `idElementoGenerado`) y retorna `Resultado<TransicionSala, ErrorDominio>` sin mutar el estado previo ni lanzar excepciones de negocio.
  - La pureza e inmutabilidad se verifican en pruebas con `congelarProfundamente()` (`Object.freeze` recursivo) sobre el estado de entrada.
- **Periferia Imperativa (`paquetes/servidor` y `paquetes/cliente`):**
  - El servidor es la **fuente autoritativa** de cada sala: genera IDs (`randomUUID`), marca de tiempo (`Date.now`), ordena secuencialmente los comandos aceptados por sala, incrementa `versionSala` y `version` de cada elemento, y difunde los resultados a los clientes conectados.
  - El cliente gestiona el DOM, el ciclo de vida del socket, la reconexión automática y los temporizadores de confirmación.

---

## 3. Evidencias de programación funcional, reactiva y asíncrona

### 3.1 Programación Funcional
- **Funciones puras e inmutabilidad:** `aplicarComandoSala` (`paquetes/nucleo/src/aplicarComandoSala.ts`) y los validadores de entrada (`paquetes/compartido/src/validadores.ts`) nunca mutan sus argumentos ni acceden a estado global, reloj o red.
- **Funciones de orden superior y composición:**
  - En `paquetes/compartido/src/resultado.ts`: tipo algebraico `Resultado<T, E>` con `exito`, `fallo`, `mapearResultado`, `encadenarResultado` y composición secuencial `tuberia`.
  - En `paquetes/nucleo/src/utilidadesFuncionales.ts`: utilidades inmutables de orden superior como `transformarMapa`, `filtrarRegistro`, `agregarARegistro`, `eliminarDeRegistro`, `asignarColorDeterministico` (vía `reduce`) y `agregarEntradaHistorial`.
- **Candado arquitectónico:** `paquetes/compartido` y `paquetes/nucleo` tienen `"dependencies": {}` y reglas estrictas en `eslint.config.mjs`.

### 3.2 Programación Reactiva (RxJS)
El uso de WebSocket y React no constituye programación reactiva por sí solo; en SyncBoard todo el procesamiento de eventos del servidor se modela explícitamente como flujos observables en `paquetes/servidor/src/reactivo/pipelineServidor.ts`:

1. **Fuente y validación (`mensajesEntrantes$`):** cada mensaje crudo pasa por `takeUntil(cierreServidor$)`, `map(validarMensajeCliente)` y `share()`, bifurcándose con `filter` hacia `erroresValidacion$` o `mensajesValidos$`.
2. **Doble carril con operadores compuestos:**
   - **Carril 1 — Comandos autoritativos (sin pérdida):** `merge(comandosDesdeClientes$, comandosDesconexion$)` → `groupBy(item => item.comando.codigoSala)` → `mergeMap` → `scan(aplicarComandoSala)` → `map` → `filter`. Cada sala mantiene su propio acumulador aislado y determinístico.
   - **Carril 2 — Cursores / Presencia (control de ráfagas):** `cursoresRecibidos$` → `groupBy(sala:usuario)` → `mergeMap` → `throttleTime(40, asyncScheduler, { leading: true, trailing: true })`. Controla ráfagas de movimiento sin afectar ni descartar jamás los comandos de edición del Carril 1.
3. **Tres consumidores independientes** (el enunciado pide al menos dos), suscritos a los mismos flujos compartidos (`share()`):
   - `consumidorSincronizacion.ts`: envía `sala:estado`, `operacion:confirmada`, `operacion:rechazada`, `sala:evento`, `cursor:actualizado` y `latido:pong`.
   - `consumidorMetricas.ts`: acumula métricas por sala (`operacionesAceptadas`, `conflictosDetectados`, `erroresProtocolo`, `cursoresRecibidos`, `cursoresEmitidos`, `usuariosConectados`) y las emite periódicamente (`metricas:actualizadas`).
   - `consumidorAuditoria.ts`: registra una bitácora JSON estructurada por cada operación aceptada, rechazada o error de protocolo.
4. **Gestión de errores y liberación de suscripciones:**
   - Los subflujos internos usan `catchError` para aislar fallos sin tumbar el pipeline global.
   - Al desconectarse un usuario, `takeUntil(desconexiones$)` completa su flujo de cursor; al detener el servidor (`crearServidorSyncBoard.ts`), se emite `cierreServidor$.next()`, se completan todos los `Subject` y se ejecuta `suscripciones.unsubscribe()`. En el cliente (`clienteTiempoReal.ts`), `desconectar()` emite `cierre$`, limpia temporizadores y ejecuta `suscripciones.unsubscribe()`.

### 3.3 Asincronía vs. Transformaciones Síncronas del Dominio

| Aspecto | Operaciones Asíncronas (Imperative Shell) | Transformaciones Síncronas (Functional Core) |
| :--- | :--- | :--- |
| **Naturaleza** | I/O no bloqueante sobre el *event loop* de Node.js y el navegador | Cómputo puro en memoria, determinístico y sin efectos secundarios |
| **Ejemplos en SyncBoard** | • Gestión concurrente de conexiones/desconexiones WebSocket (`ws`)<br>• **Espera asíncrona real con límite de tiempo:** `enviarConConfirmacion()` usa `firstValueFrom(mensajesServidor$.pipe(filter(...), first(), timeout({ first: 3000 })))` y falla controladamente con `TIMEOUT_CONFIRMACION`<br>• Reconexión automática con *backoff* exponencial (500ms → 8000ms + *jitter*)<br>• *Throttling* temporal de cursores (`throttleTime(40ms)`) y publicación periódica de métricas (500ms)<br>• Ping/pong de latencia (`latido:ping` / `latido:pong`) | • Validación de payloads (`validarMensajeCliente`)<br>• Creación, movimiento, actualización y borrado en cascada de nodos y conexiones (`aplicarComandoSala`)<br>• Verificación de concurrencia optimista (`versionEsperada !== actual.version`)<br>• Asignación determinística de color de usuario y construcción de entradas de historial<br>• Proyección pura del estado en el cliente (`proyectorSala.ts`) |

---

## 4. Protocolo de eventos WebSocket

La comunicación se realiza en formato JSON sobre `/ws` (con límite de tamaño de `16 KB` por mensaje y validación estricta en el servidor antes de entrar al dominio).

### Mensajes Cliente → Servidor

| Evento (`tipo`) | Campos principales | Propósito |
| :--- | :--- | :--- |
| `sala:crear` | `idOperacion`, `nombreUsuario`, `codigoSala?` | Crea una sala nueva (autogenera código si se omite) y une al creador. |
| `sala:unirse` | `idOperacion`, `codigoSala`, `nombreUsuario`, `idUsuarioAnterior?` | Une al usuario a una sala existente o recupera su sesión tras reconexión. |
| `sala:salir` | `idOperacion`, `codigoSala` | Abandona la sala de forma explícita. |
| `sala:sincronizar` | `idOperacion`, `codigoSala` | Solicita una fotografía actualizada completa del estado vigente. |
| `nodo:crear` | `idOperacion`, `codigoSala`, `tipoNodo`, `titulo`, `descripcion?`, `posicion` | Crea un nodo de arquitectura en el lienzo. |
| `nodo:mover` | `idOperacion`, `codigoSala`, `idNodo`, `posicion`, `versionEsperada` | Mueve un nodo validando su versión actual. |
| `nodo:actualizar` | `idOperacion`, `codigoSala`, `idNodo`, `titulo?`, `descripcion?`, `tipoNodo?`, `versionEsperada` | Edita propiedades de un nodo validando su versión actual. |
| `nodo:eliminar` | `idOperacion`, `codigoSala`, `idNodo`, `versionEsperada` | Elimina un nodo y en cascada todas sus conexiones asociadas. |
| `conexion:crear` | `idOperacion`, `codigoSala`, `idOrigen`, `idDestino`, `etiqueta?` | Crea una conexión dirigida entre dos nodos existentes. |
| `conexion:eliminar` | `idOperacion`, `codigoSala`, `idConexion`, `versionEsperada` | Elimina una conexión validando su versión actual. |
| `cursor:mover` | `codigoSala`, `posicion` | Actualiza la posición del cursor remoto (pasa por `throttleTime(40ms)`). |
| `latido:ping` | `marcaTiempoCliente` | Verifica conectividad y calcula latencia RTT. |

### Mensajes Servidor → Cliente

| Evento (`tipo`) | Campos principales | Destinatario y propósito |
| :--- | :--- | :--- |
| `sala:estado` | `idOperacion?`, `idUsuarioPropio`, `estado` | Unicast: fotografía completa (`nodos`, `conexiones`, `usuarios`, `historial`, `versionSala`) al crear, unirse o reconectar. |
| `operacion:confirmada` | `idOperacion`, `codigoSala`, `versionSala`, `evento`, `entradaHistorial`, `marcaTiempo` | Unicast al autor: confirma que la operación fue aceptada y aplicada. |
| `operacion:rechazada` | `idOperacion`, `codigoSala`, `error` | Unicast al autor: informa rechazo de negocio (ej. `CONFLICTO_VERSION` incluyendo `nodoVigente` o `conexionVigente`). |
| `sala:evento` | `codigoSala`, `versionSala`, `evento`, `entradaHistorial` | Broadcast a los demás integrantes de la sala: propaga el cambio aceptado. |
| `cursor:actualizado` | `codigoSala`, `idUsuario`, `nombreUsuario`, `color`, `posicion`, `marcaTiempo` | Broadcast a la sala (excepto emisor): dibuja el cursor remoto. |
| `cursor:ocultado` | `codigoSala`, `idUsuario` | Broadcast a la sala: oculta el cursor al salir o desconectarse un usuario. |
| `metricas:actualizadas` | `codigoSala`, `metricas` | Broadcast a la sala: telemetría en vivo del consumidor reactivo de métricas. |
| `error:protocolo` | `idOperacion?`, `codigo`, `mensaje` | Unicast: payload malformado, tamaño excedido o mensaje inválido. |
| `latido:pong` | `marcaTiempoCliente`, `marcaTiempoServidor` | Unicast: respuesta al ping de latencia. |

### Códigos de error explícitos
- **Dominio/Protocolo:** `MENSAJE_INVALIDO`, `SALA_NO_ENCONTRADA`, `SALA_YA_EXISTE`, `USUARIO_NO_EN_SALA`, `ELEMENTO_NO_ENCONTRADO`, `CONFLICTO_VERSION`, `CONEXION_INVALIDA`, `LIMITE_EXCEDIDO`.
- **Cliente (asincronía/red):** `TIMEOUT_CONFIRMACION` (sin respuesta en 3000 ms), `SIN_CONEXION`.

---

## 5. Política de resolución de conflictos

### Mecanismo adoptado: Control de Concurrencia Optimista (OCC) por versión de elemento
1. El **servidor es la fuente autoritativa** de cada sala. Todas las operaciones de una sala pasan en orden estricto por `scan(aplicarComandoSala)` en `pipelineServidor.ts`.
2. Cada nodo y conexión posee un campo `version` incremental (`v1`, `v2`, ...) y la sala mantiene un contador global `versionSala`.
3. Toda operación de modificación o eliminación (`nodo:mover`, `nodo:actualizar`, `nodo:eliminar`, `conexion:eliminar`) envía obligatoriamente `versionEsperada` (la versión que el cliente estaba viendo al iniciar la edición).
4. **Escenario de conflicto:** si Ana y Beto editan simultáneamente el mismo nodo en `v1`:
   - El comando de Ana llega primero: `versionEsperada (1) === nodo.version (1)` → se acepta, el nodo pasa a `v2`, se confirma a Ana y se difunde `sala:evento` a la sala.
   - El comando de Beto llega después con `versionEsperada: 1`: el núcleo detecta `1 !== 2` y retorna `fallo({ codigo: 'CONFLICTO_VERSION', versionEsperada: 1, versionVigente: 2, nodoVigente })`.
   - Beto recibe `operacion:rechazada`, ve una alerta amarilla en pantalla, su vista converge automáticamente al `nodoVigente (v2)` y el contador de métricas registra el conflicto detectado.

### Justificación técnica
Elegimos **concurrencia optimista por versión** en lugar de *Last-Write-Wins (LWW)* ciego porque:
- **Evita sobrescrituras silenciosas:** ningún usuario pisa el cambio reciente de otro sin enterarse.
- **Garantiza convergencia total y determinismo:** todos los clientes terminan exactamente en el mismo estado autoritativo del servidor, sin la complejidad innecesaria de CRDTs o Transformación Operacional (OT), cumpliendo el alcance del reto.

---

## 6. Prerrequisitos, instalación y ejecución

### Prerrequisitos
1. **Git:** `https://git-scm.com/downloads`
2. **Node.js (v20 LTS o superior, incluye `npm`):** `https://nodejs.org/`
3. **Cloudflared (Cloudflare Quick Tunnel):** solo para exponer el servidor local con HTTPS/WSS en pruebas remotas.
   - **Windows (winget):** `winget install --id Cloudflare.cloudflared`
   - **macOS (Homebrew):** `brew install cloudflared`
   - **Linux:** paquete oficial en `https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/`
   - *Importante:* tras instalar `cloudflared`, cierra y vuelve a abrir tu terminal para recargar el `PATH`.

Verifica la instalación:
```bash
git --version
node -v
npm -v
cloudflared --version
```

> **Nota para Windows PowerShell:** Si `npm` muestra error de política de ejecución (`npm.ps1`), usa `npm.cmd` (ej. `npm.cmd install`) o habilita scripts locales una sola vez con `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

### Instalación, compilación y ejecución paso a paso

```bash
# 1. Clonar el repositorio
git clone https://github.com/DavidParragaMendoza/SyncBoard
cd SyncBoard

# 2. Instalar dependencias del monorepo
npm install

# 3. Compilar los 4 paquetes (compartido, nucleo, servidor y cliente/dist)
npm run compilar

# 4. Ejecutar pruebas automatizadas y verificación de lint
npm test
npm run lint

# 5. Iniciar el servidor unificado (HTTP + WebSocket en el mismo origen)
npm run iniciar
```

El servidor quedará escuchando en el **puerto `3000`**:
- **Aplicación web:** `http://localhost:3000`
- **WebSocket:** `ws://localhost:3000/ws`
- **Estado / salud:** `http://localhost:3000/salud`

> **Cambiar puerto si `3000` está ocupado:**
> - **Windows PowerShell:** `$env:PUERTO=3001; npm.cmd run iniciar`
> - **macOS / Linux:** `PUERTO=3001 npm run iniciar`

---

## 7. Uso del túnel remoto (Cloudflare Quick Tunnel) y seguridad

Con el servidor corriendo en la **Terminal 1** (`npm run iniciar`), abre una **Terminal 2** y ejecuta:

```bash
cloudflared tunnel --url http://localhost:3000
```

La consola generará una URL pública temporal:
```text
https://<subdominio-aleatorio>.trycloudflare.com
```

- **Mismo origen (HTTP + WSS):** Express sirve la interfaz compilada y monta `ws` en `/ws` sobre el mismo puerto `3000`. El cliente detecta automáticamente `https:` y abre `wss://<subdominio-aleatorio>.trycloudflare.com/ws` sin configuración adicional.
- **No cierres ninguna de las dos terminales** durante la prueba remota.

### Medidas de seguridad aplicadas
- Se utilizan exclusivamente **datos y nombres ficticios** en las pruebas; el repositorio no contiene credenciales, tokens ni archivos `.env` secretos.
- El servidor valida estrictamente cada payload JSON entrante (`validarMensajeCliente`), el formato del código de sala (`/^[A-Z0-9-]{4,12}$/`), el tamaño máximo de mensaje (`16 KB`) y los límites de elementos por sala (`200` nodos / `400` conexiones).
- Al finalizar cada sesión de prueba, el túnel se cierra inmediatamente con `Ctrl + C` en la Terminal 2 y luego en la Terminal 1.

---

## 8. Resultados de pruebas

### 8.1 Pruebas automatizadas (`npm test` y `npm run lint`)
Todas las suites automatizadas con **Vitest** y las reglas de **ESLint** pasaron con **0 errores**:

| Paquete | Archivo de prueba | Tests | Qué valida | Estado |
| :--- | :--- | :---: | :--- | :---: |
| `@syncboard/compartido` | `resultado.test.ts` | 4 | Composición funcional (`exito`, `fallo`, `mapearResultado`, `encadenarResultado`, `tuberia`) | ✅ 4/4 |
| `@syncboard/compartido` | `validadores.test.ts` | 10 | Validación pura de códigos de sala, límites de texto, coordenadas y mensajes WS | ✅ 10/10 |
| `@syncboard/nucleo` | `aplicarComandoSala.test.ts` | 9 | Reglas puras del dominio, inmutabilidad estricta (`congelarProfundamente`), borrado en cascada y `CONFLICTO_VERSION` | ✅ 9/9 |
| `@syncboard/servidor` | `servidorIntegracion.test.ts` | 7 | Express + `ws` + RxJS + Core, aislamiento de salas, `throttleTime` sin perder ediciones, métricas y reconexión | ✅ 7/7 |
| `@syncboard/cliente` | `clienteTiempoReal.test.ts` | 4 | Timeout real de 3000 ms (`TIMEOUT_CONFIRMACION`), `throttleTime` saliente y reconexión con *backoff* | ✅ 4/4 |
| **Total** | **5 archivos (4 paquetes)** | **34** | **Suite completa + `eslint .` (0 errores)** | **✅ 34/34** |

### 8.2 Resultados registrados de la prueba colaborativa remota
Prueba ejecutada conectando **dispositivos físicos distintos** a través de **Cloudflare Quick Tunnel (`https://*.trycloudflare.com` / `wss://*.trycloudflare.com/ws`)** (PC anfitrión en Wi-Fi local y dispositivos de integrantes desde redes distintas / datos móviles):

| # | Escenario probado | Procedimiento ejecutado | Resultado real observado | Estado |
| :-: | :--- | :--- | :--- | :---: |
| 1 | **Conexión multiusuario remota** | Dispositivo A (PC) creó una sala y compartió el código; Dispositivo B (otro equipo/celular vía túnel HTTPS/WSS) se unió con otro usuario. | Ambos mostraron `Conectado` y `USUARIOS CONECTADOS (2)` en vivo sin recargar la página. | ✅ Aprobado |
| 2 | **Aislamiento entre salas** | Se abrió una segunda sala con código distinto (`OTRA-01`) y se crearon nodos en la sala original. | Ningún nodo, cursor, entrada de historial ni métrica se filtró hacia la otra sala. | ✅ Aprobado |
| 3 | **Edición colaborativa y cascada** | Se crearon nodos (`API Gateway`, `Servicio`, `Base de Datos`), se editaron títulos, se movieron, se conectaron con etiqueta `HTTP` y se eliminó un nodo conectado. | Sincronización inmediata en todos los dispositivos; al borrar el nodo, sus conexiones desaparecieron automáticamente en cascada y todo quedó en el **Historial** con autor, hora y `vSala`. | ✅ Aprobado |
| 4 | **Cursores remotos y `throttleTime`** | Movimiento rápido continuo del cursor en Dispositivo A observado desde Dispositivo B y barra de telemetría. | Cursor remoto fluido sobre el lienzo y reducción visible en telemetría (`cursores emitidos < cursores recibidos`, ej. `86/151`) sin perder ninguna edición. | ✅ Aprobado |
| 5 | **Conflicto concurrente (`CONFLICTO_VERSION`)** | Ambos usuarios abrieron la edición del mismo nodo en `v1`; Usuario A guardó (`v1 → v2`) y luego Usuario B intentó guardar con `versionEsperada: 1`. | Usuario B recibió el aviso `⚠ Conflicto de versión`, su nodo revirtió automáticamente al estado vigente (`v2`) y el contador de conflictos aumentó en las métricas. | ✅ Aprobado |
| 6 | **Timeout (3s), desconexión y reconexión** | Se cortó la red (Modo Avión / Offline) en Dispositivo B, se intentó editar (espera de 3s), Usuario A agregó un nodo nuevo y luego Dispositivo B volvió a conectarse. | Apareció el error controlado `TIMEOUT_CONFIRMACION` tras 3s, pasó a `Reconectando...`, reconectó automáticamente por *backoff* exponencial y recibió el estado completo (`sala:estado`) con el nodo creado durante su ausencia. | ✅ Aprobado |
| 7 | **Salud HTTP y auditoría JSON** | Consulta a `/salud` y revisión de logs de consola en el servidor durante la sesión. | `/salud` respondió `200 OK` y `consumidorAuditoria` imprimió registros JSON estructurados de cada operación aceptada, rechazada y error de protocolo. | ✅ Aprobado |

### 8.3 Solución de problemas frecuentes
- **`cloudflared` no se reconoce tras instalarlo:** cierra y vuelve a abrir la terminal para recargar el `PATH`.
- **La web muestra JSON indicando *"compila paquetes/cliente"***: ejecuta `npm run compilar` antes de `npm run iniciar`.
- **Cambios en frontend no aparecen en `:3000`:** vuelve a ejecutar `npm run compilar` para actualizar `paquetes/cliente/dist`.
- **Error `EADDRINUSE` en `:3000`:** detén el proceso previo o cambia el puerto con `PUERTO=3001`.

---

## 9. Declaración del uso de Inteligencia Artificial

Durante el desarrollo de SyncBoard utilizamos herramientas de Inteligencia Artificial como apoyo de ingeniería para:
- Consultar documentación y patrones de **RxJS** (`groupBy`, `scan`, `throttleTime`, `timeout`, `takeUntil`), **WebSockets (`ws`)** y **TypeScript** en monorepos con `npm workspaces`.
- Diseñar y refinar la estructura **FCIS**, generar borradores iniciales de componentes de interfaz, redactar casos de prueba con **Vitest** y mejorar la documentación técnica.

### Cómo verificamos y validamos sus aportes
Todo código sugerido por IA fue revisado, adaptado y comprendido por el equipo antes de integrarlo, verificándolo mediante:
1. **Compilación estricta de TypeScript** (`npm run compilar`) y **análisis estático con ESLint** (`npm run lint`) con reglas de pureza para el núcleo.
2. **Pruebas automatizadas unitarias e integración** (`npm test`: 34 pruebas en verde cubriendo inmutabilidad profunda, conflictos de versión, *throttling* y *timeout* de 3 segundos).
3. **Pruebas colaborativas remotas reales** desde distintos dispositivos a través de Cloudflare Tunnel, comprobando en vivo la sincronización, el aislamiento entre salas, los conflictos y la reconexión.

---

## 10. Estructura del monorepo y convenciones

```text
SyncBoard/
├── package.json              # Workspaces y scripts globales (compilar, iniciar, test, lint)
├── tsconfig.base.json        # Configuración TypeScript estricta compartida
├── eslint.config.mjs         # Reglas de código y candados funcionales para nucleo/compartido
└── paquetes/
    ├── compartido/           # Contratos TS, Resultado<T, E>, constantes y validadores puros (0 deps)
    ├── nucleo/               # Functional Core puro e inmutable + pruebas unitarias (0 deps)
    ├── servidor/             # Imperative Shell backend: Express + ws + Pipeline RxJS + 3 consumidores
    └── cliente/              # Imperative Shell frontend: React + Vite + lienzo HTML/SVG + RxJS
```

- **Idioma del código:** Todo identificador (archivos, variables, funciones, tipos y eventos WebSocket) está escrito en **español** usando `camelCase` (`PascalCase` para tipos/interfaces y componentes React; `MAYUSCULAS_CON_GUION_BAJO` para constantes y códigos de error).
- **Aislamiento de dependencias:** `paquetes/compartido` y `paquetes/nucleo` mantienen `"dependencies": {}` para garantizar pureza FCIS de forma mecánica.
