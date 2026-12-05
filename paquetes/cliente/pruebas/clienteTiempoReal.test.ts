import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import type { AddressInfo } from 'node:net';
import type { MensajeCliente, MensajeServidor } from '@syncboard/compartido';
import {
  crearClienteTiempoReal,
  type ClienteTiempoReal,
} from '../src/red/clienteTiempoReal.js';

interface ServidorWsPrueba {
  readonly wss: WebSocketServer;
  readonly url: string;
  readonly recibidos: MensajeCliente[];
  cerrar: () => Promise<void>;
}

const crearServidorWsPrueba = async (
  alRecibir?: (
    mensaje: MensajeCliente,
    responder: (salida: MensajeServidor) => void,
  ) => void,
): Promise<ServidorWsPrueba> => {
  const wss = new WebSocketServer({ port: 0 });
  const recibidos: MensajeCliente[] = [];

  await new Promise<void>((resolver) => {
    wss.once('listening', () => resolver());
  });

  wss.on('connection', (socket) => {
    socket.on('message', (datos) => {
      const mensaje = JSON.parse(datos.toString('utf8')) as MensajeCliente;
      recibidos.push(mensaje);
      alRecibir?.(mensaje, (salida) => {
        if (socket.readyState === socket.OPEN) {
          socket.send(JSON.stringify(salida));
        }
      });
    });
  });

  const direccion = wss.address() as AddressInfo;
  return {
    wss,
    url: `ws://127.0.0.1:${direccion.port}`,
    recibidos,
    cerrar: () =>
      new Promise<void>((resolver) => {
        for (const cliente of wss.clients) {
          cliente.terminate();
        }
        wss.close(() => resolver());
      }),
  };
};

const esperar = (ms: number): Promise<void> =>
  new Promise((resolver) => setTimeout(resolver, ms));

describe('Adaptador RxJS del Cliente (clienteTiempoReal)', () => {
  const servidores: ServidorWsPrueba[] = [];
  const clientes: ClienteTiempoReal[] = [];

  afterEach(async () => {
    for (const cliente of clientes.splice(0)) {
      cliente.desconectar();
    }
    for (const servidor of servidores.splice(0)) {
      await servidor.cerrar();
    }
  });

  it('falla controladamente con TIMEOUT_CONFIRMACION tras 3000 ms si el servidor no responde al idOperacion', async () => {
    // Servidor silencioso: acepta la conexión pero nunca contesta el ACK
    const servidor = await crearServidorWsPrueba();
    servidores.push(servidor);

    const cliente = crearClienteTiempoReal({ url: servidor.url });
    clientes.push(cliente);
    await cliente.conectar();

    const inicio = Date.now();
    const resultado = await cliente.enviarConConfirmacion({
      tipo: 'nodo:mover',
      idOperacion: 'op-silenciosa',
      codigoSala: 'ARQ-1234',
      idNodo: 'n1',
      posicion: { x: 100, y: 200 },
      versionEsperada: 1,
    });
    const duracionMs = Date.now() - inicio;

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.codigo).toBe('TIMEOUT_CONFIRMACION');
    }
    expect(duracionMs).toBeGreaterThanOrEqual(2_900);
    expect(duracionMs).toBeLessThan(4_500);
  }, 6_000);

  it('correlaciona sala:estado, operacion:confirmada, operacion:rechazada y error:protocolo antes del timeout', async () => {
    const servidor = await crearServidorWsPrueba((mensaje, responder) => {
      if (mensaje.tipo === 'sala:crear') {
        responder({
          tipo: 'sala:estado',
          idOperacion: mensaje.idOperacion,
          idUsuarioPropio: 'usr-1',
          estado: {
            codigoSala: 'ARQ-1000',
            versionSala: 1,
            creadaEn: 1_700_000_000_000,
            nodos: {},
            conexiones: {},
            usuarios: {},
            historial: [],
          },
        });
      } else if (mensaje.tipo === 'nodo:mover') {
        responder({
          tipo: 'operacion:rechazada',
          idOperacion: mensaje.idOperacion,
          codigoSala: mensaje.codigoSala,
          error: {
            codigo: 'CONFLICTO_VERSION',
            mensaje: 'Conflicto de versión',
            tipoElemento: 'nodo',
            idElemento: mensaje.idNodo,
            versionEsperada: mensaje.versionEsperada,
            versionVigente: 2,
          },
        });
      } else if (mensaje.tipo === 'nodo:eliminar') {
        responder({
          tipo: 'error:protocolo',
          idOperacion: mensaje.idOperacion,
          codigo: 'MENSAJE_INVALIDO',
          mensaje: 'Frame inválido',
        });
      } else if (mensaje.tipo === 'sala:salir') {
        responder({
          tipo: 'operacion:confirmada',
          idOperacion: mensaje.idOperacion,
          codigoSala: mensaje.codigoSala,
          versionSala: 2,
          evento: {
            tipo: 'usuarioSalio',
            idUsuario: 'usr-1',
            nombreUsuario: 'Ana',
          },
          entradaHistorial: {
            idEvento: 'evt-2',
            marcaTiempo: 1_700_000_001_000,
            idUsuario: 'usr-1',
            nombreUsuario: 'Ana',
            accion: 'usuarioSalio',
            resumen: 'Ana salió',
            versionSala: 2,
          },
          marcaTiempo: 1_700_000_001_000,
        });
      }
    });
    servidores.push(servidor);

    const cliente = crearClienteTiempoReal({ url: servidor.url });
    clientes.push(cliente);
    await cliente.conectar();

    const resCrear = await cliente.enviarConConfirmacion({
      tipo: 'sala:crear',
      idOperacion: 'op-1',
      nombreUsuario: 'Ana',
    });
    expect(resCrear.ok).toBe(true);
    if (resCrear.ok) expect(resCrear.respuesta.tipo).toBe('sala:estado');

    const resConflicto = await cliente.enviarConConfirmacion({
      tipo: 'nodo:mover',
      idOperacion: 'op-2',
      codigoSala: 'ARQ-1000',
      idNodo: 'n1',
      posicion: { x: 10, y: 20 },
      versionEsperada: 1,
    });
    expect(resConflicto.ok).toBe(false);
    if (!resConflicto.ok) expect(resConflicto.codigo).toBe('CONFLICTO_VERSION');

    const resProto = await cliente.enviarConConfirmacion({
      tipo: 'nodo:eliminar',
      idOperacion: 'op-3',
      codigoSala: 'ARQ-1000',
      idNodo: 'n1',
      versionEsperada: 1,
    });
    expect(resProto.ok).toBe(false);
    if (!resProto.ok) expect(resProto.codigo).toBe('MENSAJE_INVALIDO');

    const resSalir = await cliente.enviarConConfirmacion({
      tipo: 'sala:salir',
      idOperacion: 'op-4',
      codigoSala: 'ARQ-1000',
    });
    expect(resSalir.ok).toBe(true);
    if (resSalir.ok) expect(resSalir.respuesta.tipo).toBe('operacion:confirmada');
  });

  it('aplica throttleTime (leading+trailing) a los cursores salientes', async () => {
    const servidor = await crearServidorWsPrueba();
    servidores.push(servidor);

    const cliente = crearClienteTiempoReal({
      url: servidor.url,
      tiempoThrottleCursorMs: 40,
    });
    clientes.push(cliente);
    await cliente.conectar();

    for (let i = 1; i <= 20; i++) {
      cliente.emitirCursor('ARQ-1000', { x: i * 10, y: i * 5 });
      await esperar(5);
    }
    await esperar(100);

    const cursores = servidor.recibidos.filter(
      (m): m is Extract<MensajeCliente, { tipo: 'cursor:mover' }> =>
        m.tipo === 'cursor:mover',
    );
    expect(cursores.length).toBeGreaterThan(0);
    expect(cursores.length).toBeLessThan(12);
    expect(cursores[cursores.length - 1]?.posicion).toEqual({ x: 200, y: 100 });
  });

  it('reconecta automáticamente con backoff exponencial tras un corte inesperado', async () => {
    const servidor = await crearServidorWsPrueba();
    servidores.push(servidor);

    let reconexiones = 0;
    const estadosVistos: string[] = [];

    const cliente = crearClienteTiempoReal({
      url: servidor.url,
      retardoBaseReconexionMs: 80,
      deshabilitarJitter: true,
      alReconectar: () => {
        reconexiones += 1;
      },
    });
    clientes.push(cliente);

    const sub = cliente.estadoConexion$.subscribe((estado) => {
      estadosVistos.push(estado);
    });

    await cliente.conectar();

    // El servidor corta abruptamente el socket
    for (const sock of servidor.wss.clients) {
      sock.terminate();
    }

    await esperar(250);
    sub.unsubscribe();

    expect(estadosVistos).toContain('reconectando');
    expect(reconexiones).toBeGreaterThanOrEqual(1);
    expect(cliente.estadoConexion$.value).toBe('conectado');
  });
});
