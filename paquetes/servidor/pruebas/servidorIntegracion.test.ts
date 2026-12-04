import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import type { MensajeCliente, MensajeServidor } from '@syncboard/compartido';
import {
  crearServidorSyncBoard,
  type InstanciaServidorSyncBoard,
  type RegistroAuditoria,
} from '../src/crearServidorSyncBoard.js';

interface ClientePrueba {
  readonly ws: WebSocket;
  readonly mensajes: MensajeServidor[];
  enviar: (mensaje: MensajeCliente) => void;
  enviarTextoCrudo: (texto: string) => void;
  esperarMensaje: <T extends MensajeServidor = MensajeServidor>(
    predicado: (m: MensajeServidor) => m is T,
    timeoutMs?: number,
  ) => Promise<T>;
  cerrar: () => Promise<void>;
}

const conectarClientePrueba = async (puerto: number): Promise<ClientePrueba> => {
  const ws = new WebSocket(`ws://127.0.0.1:${puerto}/ws`);
  const mensajes: MensajeServidor[] = [];
  const pendientes: Array<{
    predicado: (m: MensajeServidor) => boolean;
    resolver: (m: MensajeServidor) => void;
    rechazar: (err: Error) => void;
    temporizador: NodeJS.Timeout;
  }> = [];

  await new Promise<void>((resolver, rechazar) => {
    ws.once('open', () => resolver());
    ws.once('error', (err) => rechazar(err));
  });

  ws.on('message', (datos) => {
    const mensaje = JSON.parse(datos.toString('utf8')) as MensajeServidor;
    mensajes.push(mensaje);
    for (let i = pendientes.length - 1; i >= 0; i--) {
      const espera = pendientes[i];
      if (espera && espera.predicado(mensaje)) {
        clearTimeout(espera.temporizador);
        pendientes.splice(i, 1);
        espera.resolver(mensaje);
      }
    }
  });

  return {
    ws,
    mensajes,
    enviar: (mensaje) => {
      ws.send(JSON.stringify(mensaje));
    },
    enviarTextoCrudo: (texto) => {
      ws.send(texto);
    },
    esperarMensaje: <T extends MensajeServidor = MensajeServidor>(
      predicado: (m: MensajeServidor) => m is T,
      timeoutMs = 3_000,
    ) => {
      const existente = mensajes.find(predicado);
      if (existente) {
        return Promise.resolve(existente);
      }
      return new Promise<T>((resolver, rechazar) => {
        const temporizador = setTimeout(() => {
          rechazar(new Error(`Timeout esperando mensaje tras ${timeoutMs}ms`));
        }, timeoutMs);
        pendientes.push({
          predicado: (m) => predicado(m),
          resolver: (m) => resolver(m as T),
          rechazar,
          temporizador,
        });
      });
    },
    cerrar: () =>
      new Promise<void>((resolver) => {
        if (ws.readyState === WebSocket.CLOSED) {
          resolver();
          return;
        }
        ws.once('close', () => resolver());
        ws.close();
      }),
  };
};

const esperar = (ms: number): Promise<void> =>
  new Promise((resolver) => setTimeout(resolver, ms));

describe('Integración Servidor SyncBoard (Express + ws + RxJS + Functional Core)', () => {
  const servidoresActivos: InstanciaServidorSyncBoard[] = [];
  const clientesActivos: ClientePrueba[] = [];

  afterEach(async () => {
    for (const cliente of clientesActivos.splice(0)) {
      await cliente.cerrar();
    }
    for (const servidor of servidoresActivos.splice(0)) {
      await servidor.detener();
    }
  });

  const levantarServidor = async (
    logsAuditoria: RegistroAuditoria[] = [],
  ): Promise<InstanciaServidorSyncBoard> => {
    const servidor = crearServidorSyncBoard({
      puerto: 0,
      intervaloMetricasMs: 120,
      tiempoThrottleCursorMs: 40,
      escribirAuditoria: (registro) => {
        logsAuditoria.push(registro);
      },
    });
    await servidor.iniciar();
    servidoresActivos.push(servidor);
    return servidor;
  };

  it('expone GET /salud en el mismo origen HTTP con 200 OK', async () => {
    const servidor = await levantarServidor();
    const respuesta = await fetch(`http://127.0.0.1:${servidor.puerto}/salud`);
    const cuerpo = (await respuesta.json()) as { estado: string };

    expect(respuesta.status).toBe(200);
    expect(cuerpo.estado).toBe('ok');
  });

  it('mantiene aislamiento estricto entre dos salas simultáneas', async () => {
    const servidor = await levantarServidor();
    const c1 = await conectarClientePrueba(servidor.puerto);
    const c2 = await conectarClientePrueba(servidor.puerto);
    clientesActivos.push(c1, c2);

    c1.enviar({
      tipo: 'sala:crear',
      idOperacion: 'op-a',
      codigoSala: 'SALA-A',
      nombreUsuario: 'Ana',
    });
    c2.enviar({
      tipo: 'sala:crear',
      idOperacion: 'op-b',
      codigoSala: 'SALA-B',
      nombreUsuario: 'Beto',
    });

    await c1.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');
    await c2.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');

    c1.enviar({
      tipo: 'nodo:crear',
      idOperacion: 'op-n1',
      codigoSala: 'SALA-A',
      tipoNodo: 'servicio',
      titulo: 'Pagos',
      posicion: { x: 100, y: 100 },
    });
    c1.enviar({
      tipo: 'cursor:mover',
      codigoSala: 'SALA-A',
      posicion: { x: 250, y: 300 },
    });

    await c1.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'operacion:confirmada' }> =>
        m.tipo === 'operacion:confirmada' && m.idOperacion === 'op-n1',
    );
    await esperar(200);

    const eventosDeSalaAEnC2 = c2.mensajes.filter(
      (m) => 'codigoSala' in m && m.codigoSala === 'SALA-A',
    );
    expect(eventosDeSalaAEnC2).toHaveLength(0);
  });

  it('resuelve conflicto concurrente real por versionEsperada devolviendo CONFLICTO_VERSION y nodoVigente', async () => {
    const servidor = await levantarServidor();
    const ana = await conectarClientePrueba(servidor.puerto);
    const beto = await conectarClientePrueba(servidor.puerto);
    clientesActivos.push(ana, beto);

    ana.enviar({
      tipo: 'sala:crear',
      idOperacion: 'op-crear',
      codigoSala: 'SALA-1',
      nombreUsuario: 'Ana',
    });
    await ana.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');

    beto.enviar({
      tipo: 'sala:unirse',
      idOperacion: 'op-unir',
      codigoSala: 'SALA-1',
      nombreUsuario: 'Beto',
    });
    await beto.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');

    ana.enviar({
      tipo: 'nodo:crear',
      idOperacion: 'op-nodo',
      codigoSala: 'SALA-1',
      tipoNodo: 'servicio',
      titulo: 'Auth Service',
      posicion: { x: 100, y: 100 },
    });
    const confirmadoNodo = await ana.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'operacion:confirmada' }> =>
        m.tipo === 'operacion:confirmada' && m.idOperacion === 'op-nodo',
    );
    expect(confirmadoNodo.evento.tipo).toBe('nodoCreado');
    if (confirmadoNodo.evento.tipo !== 'nodoCreado') return;
    const idNodo = confirmadoNodo.evento.nodo.id;

    // Ambos envían movimiento concurrente sobre versionEsperada = 1
    ana.enviar({
      tipo: 'nodo:mover',
      idOperacion: 'op-mv-ana',
      codigoSala: 'SALA-1',
      idNodo,
      posicion: { x: 300, y: 200 },
      versionEsperada: 1,
    });
    beto.enviar({
      tipo: 'nodo:mover',
      idOperacion: 'op-mv-beto',
      codigoSala: 'SALA-1',
      idNodo,
      posicion: { x: 500, y: 400 },
      versionEsperada: 1,
    });

    const respAna = await ana.esperarMensaje(
      (
        m,
      ): m is Extract<
        MensajeServidor,
        { tipo: 'operacion:confirmada' | 'operacion:rechazada' }
      > =>
        (m.tipo === 'operacion:confirmada' || m.tipo === 'operacion:rechazada') &&
        m.idOperacion === 'op-mv-ana',
    );
    const respBeto = await beto.esperarMensaje(
      (
        m,
      ): m is Extract<
        MensajeServidor,
        { tipo: 'operacion:confirmada' | 'operacion:rechazada' }
      > =>
        (m.tipo === 'operacion:confirmada' || m.tipo === 'operacion:rechazada') &&
        m.idOperacion === 'op-mv-beto',
    );

    const respuestas = [respAna, respBeto];
    const aceptadas = respuestas.filter((r) => r.tipo === 'operacion:confirmada');
    const rechazadas = respuestas.filter((r) => r.tipo === 'operacion:rechazada');

    expect(aceptadas).toHaveLength(1);
    expect(rechazadas).toHaveLength(1);
    const rechazada = rechazadas[0];
    if (rechazada && rechazada.tipo === 'operacion:rechazada') {
      expect(rechazada.error.codigo).toBe('CONFLICTO_VERSION');
      if (rechazada.error.codigo === 'CONFLICTO_VERSION') {
        expect(rechazada.error.versionVigente).toBe(2);
        expect(rechazada.error.nodoVigente?.version).toBe(2);
      }
    }
  });

  it('controla ráfagas de cursor con throttleTime (leading+trailing) sin perder ediciones', async () => {
    const servidor = await levantarServidor();
    const ana = await conectarClientePrueba(servidor.puerto);
    const beto = await conectarClientePrueba(servidor.puerto);
    clientesActivos.push(ana, beto);

    ana.enviar({
      tipo: 'sala:crear',
      idOperacion: 'c',
      codigoSala: 'SALA-RX',
      nombreUsuario: 'Ana',
    });
    await ana.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');

    beto.enviar({
      tipo: 'sala:unirse',
      idOperacion: 'u',
      codigoSala: 'SALA-RX',
      nombreUsuario: 'Beto',
    });
    await beto.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');

    // 30 cursores en ~150ms intercalados con 3 nodo:crear
    for (let i = 1; i <= 30; i++) {
      ana.enviar({
        tipo: 'cursor:mover',
        codigoSala: 'SALA-RX',
        posicion: { x: i * 10, y: i * 5 },
      });
      if (i === 5 || i === 15 || i === 25) {
        ana.enviar({
          tipo: 'nodo:crear',
          idOperacion: `op-n-${i}`,
          codigoSala: 'SALA-RX',
          tipoNodo: 'servicio',
          titulo: `Nodo ${i}`,
          posicion: { x: i * 20, y: 100 },
        });
      }
      await esperar(5);
    }

    await esperar(120);

    const nodosRecibidosBeto = beto.mensajes.filter(
      (m) => m.tipo === 'sala:evento' && m.evento.tipo === 'nodoCreado',
    );
    const cursoresRecibidosBeto = beto.mensajes.filter(
      (m): m is Extract<MensajeServidor, { tipo: 'cursor:actualizado' }> =>
        m.tipo === 'cursor:actualizado',
    );

    expect(nodosRecibidosBeto).toHaveLength(3);
    expect(cursoresRecibidosBeto.length).toBeGreaterThan(0);
    expect(cursoresRecibidosBeto.length).toBeLessThan(15);
    expect(cursoresRecibidosBeto[cursoresRecibidosBeto.length - 1]?.posicion).toEqual({
      x: 300,
      y: 150,
    });
  });

  it('mantiene activos los 3 consumidores y resiste JSON corrupto sin romper el stream', async () => {
    const logsAuditoria: RegistroAuditoria[] = [];
    const servidor = await levantarServidor(logsAuditoria);
    const ana = await conectarClientePrueba(servidor.puerto);
    clientesActivos.push(ana);

    ana.enviar({
      tipo: 'sala:crear',
      idOperacion: 'op-crear',
      codigoSala: 'SALA-ERR',
      nombreUsuario: 'Ana',
    });
    await ana.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');

    ana.enviarTextoCrudo('{json roto sin cerrar');
    const errorProto = await ana.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'error:protocolo' }> =>
        m.tipo === 'error:protocolo',
    );
    expect(errorProto.codigo).toBe('MENSAJE_INVALIDO');

    ana.enviar({
      tipo: 'nodo:crear',
      idOperacion: 'op-despues-error',
      codigoSala: 'SALA-ERR',
      tipoNodo: 'baseDatos',
      titulo: 'Postgres',
      posicion: { x: 200, y: 200 },
    });
    const okDespues = await ana.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'operacion:confirmada' }> =>
        m.tipo === 'operacion:confirmada' && m.idOperacion === 'op-despues-error',
    );
    expect(okDespues.versionSala).toBe(2);

    const metricas = await ana.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'metricas:actualizadas' }> =>
        m.tipo === 'metricas:actualizadas' &&
        m.metricas.erroresProtocolo >= 1 &&
        m.metricas.operacionesAceptadas >= 2,
    );
    expect(metricas.metricas.codigoSala).toBe('SALA-ERR');

    expect(logsAuditoria.some((l) => l.resultado === 'errorProtocolo')).toBe(true);
    expect(logsAuditoria.some((l) => l.accion === 'nodoCreado')).toBe(true);
  });

  it('recupera el estado vigente completo (nodos, conexiones e historial) al reconectarse', async () => {
    const servidor = await levantarServidor();
    const ana = await conectarClientePrueba(servidor.puerto);
    const beto = await conectarClientePrueba(servidor.puerto);
    clientesActivos.push(ana, beto);

    ana.enviar({
      tipo: 'sala:crear',
      idOperacion: 'c-r',
      codigoSala: 'SALA-R',
      nombreUsuario: 'Ana',
    });
    const estadoInicialAna = await ana.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado',
    );
    const idUsuarioAna = estadoInicialAna.idUsuarioPropio;

    beto.enviar({
      tipo: 'sala:unirse',
      idOperacion: 'u-r',
      codigoSala: 'SALA-R',
      nombreUsuario: 'Beto',
    });
    await beto.esperarMensaje((m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado');

    // Ana se desconecta
    await ana.cerrar();
    await beto.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'cursor:ocultado' }> =>
        m.tipo === 'cursor:ocultado' && m.idUsuario === idUsuarioAna,
    );

    // Beto crea 2 nodos y 1 conexión mientras Ana está desconectada
    beto.enviar({
      tipo: 'nodo:crear',
      idOperacion: 'b-n1',
      codigoSala: 'SALA-R',
      tipoNodo: 'servicio',
      titulo: 'API',
      posicion: { x: 100, y: 100 },
    });
    const conf1 = await beto.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'operacion:confirmada' }> =>
        m.tipo === 'operacion:confirmada' && m.idOperacion === 'b-n1',
    );
    beto.enviar({
      tipo: 'nodo:crear',
      idOperacion: 'b-n2',
      codigoSala: 'SALA-R',
      tipoNodo: 'baseDatos',
      titulo: 'DB',
      posicion: { x: 350, y: 100 },
    });
    const conf2 = await beto.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'operacion:confirmada' }> =>
        m.tipo === 'operacion:confirmada' && m.idOperacion === 'b-n2',
    );
    if (conf1.evento.tipo !== 'nodoCreado' || conf2.evento.tipo !== 'nodoCreado') return;

    beto.enviar({
      tipo: 'conexion:crear',
      idOperacion: 'b-c1',
      codigoSala: 'SALA-R',
      idOrigen: conf1.evento.nodo.id,
      idDestino: conf2.evento.nodo.id,
      etiqueta: 'SQL',
    });
    await beto.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'operacion:confirmada' }> =>
        m.tipo === 'operacion:confirmada' && m.idOperacion === 'b-c1',
    );

    // Ana reconecta reutilizando su idUsuarioAnterior
    const anaReconectada = await conectarClientePrueba(servidor.puerto);
    clientesActivos.push(anaReconectada);
    anaReconectada.enviar({
      tipo: 'sala:unirse',
      idOperacion: 're-ana',
      codigoSala: 'SALA-R',
      nombreUsuario: 'Ana',
      idUsuarioAnterior: idUsuarioAna,
    });
    const recuperado = await anaReconectada.esperarMensaje(
      (m): m is Extract<MensajeServidor, { tipo: 'sala:estado' }> => m.tipo === 'sala:estado',
    );

    expect(recuperado.idUsuarioPropio).toBe(idUsuarioAna);
    expect(Object.keys(recuperado.estado.nodos)).toHaveLength(2);
    expect(Object.keys(recuperado.estado.conexiones)).toHaveLength(1);
    expect(recuperado.estado.historial.length).toBeGreaterThanOrEqual(6);
  });

  it('libera sockets y suscripciones limpiamente al llamar detener()', async () => {
    const servidor = await levantarServidor();
    const cliente = await conectarClientePrueba(servidor.puerto);
    clientesActivos.push(cliente);

    const cerrado = new Promise<void>((resolver) => {
      cliente.ws.once('close', () => resolver());
    });

    await servidor.detener();
    await cerrado;

    expect(cliente.ws.readyState).toBe(WebSocket.CLOSED);
    expect(servidor.estaCerrado()).toBe(true);
  });
});
