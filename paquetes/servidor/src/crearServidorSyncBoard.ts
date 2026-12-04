import http, { type Server as ServidorHttp } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Subscription } from 'rxjs';
import type { WebSocketServer } from 'ws';
import { crearAppExpress } from './http/crearAppExpress.js';
import { montarPuenteWebSocket } from './ws/puenteWebSocket.js';
import { RegistroConexiones } from './ws/tiposConexion.js';
import { crearPipelineServidor } from './reactivo/pipelineServidor.js';
import { iniciarConsumidorSincronizacion } from './consumidores/consumidorSincronizacion.js';
import { iniciarConsumidorMetricas } from './consumidores/consumidorMetricas.js';
import {
  iniciarConsumidorAuditoria,
  type EscritorAuditoria,
  type RegistroAuditoria,
} from './consumidores/consumidorAuditoria.js';

export type { EscritorAuditoria, RegistroAuditoria };

export interface OpcionesServidorSyncBoard {
  readonly puerto?: number;
  readonly rutaClienteDist?: string;
  readonly tiempoThrottleCursorMs?: number;
  readonly intervaloMetricasMs?: number;
  readonly escribirAuditoria?: EscritorAuditoria;
}

export interface InstanciaServidorSyncBoard {
  readonly servidorHttp: ServidorHttp;
  readonly servidorWs: WebSocketServer;
  readonly puerto: number;
  iniciar: () => Promise<number>;
  detener: () => Promise<void>;
  estaCerrado: () => boolean;
}

export const crearServidorSyncBoard = (
  opciones: OpcionesServidorSyncBoard = {},
): InstanciaServidorSyncBoard => {
  const puertoSolicitado = opciones.puerto ?? 3000;
  let puertoActual = puertoSolicitado;
  let cerrado = false;

  const app = crearAppExpress(opciones.rutaClienteDist);
  const servidorHttp = http.createServer(app);
  const registro = new RegistroConexiones();
  const pipeline = crearPipelineServidor({
    ...(opciones.tiempoThrottleCursorMs !== undefined
      ? { tiempoThrottleCursorMs: opciones.tiempoThrottleCursorMs }
      : {}),
  });

  const suscripciones = new Subscription();
  // Orden intencional: sincronización primero para registrar sesión antes de métricas/auditoría
  suscripciones.add(iniciarConsumidorSincronizacion(pipeline, registro));
  suscripciones.add(
    iniciarConsumidorMetricas(
      pipeline,
      registro,
      opciones.intervaloMetricasMs ?? 500,
    ),
  );
  suscripciones.add(
    iniciarConsumidorAuditoria(pipeline, opciones.escribirAuditoria),
  );

  const servidorWs = montarPuenteWebSocket(servidorHttp, pipeline);

  const iniciar = (): Promise<number> =>
    new Promise<number>((resolver, rechazar) => {
      servidorHttp.once('error', rechazar);
      servidorHttp.listen(puertoSolicitado, () => {
        servidorHttp.off('error', rechazar);
        const direccion = servidorHttp.address() as AddressInfo | null;
        puertoActual = direccion ? direccion.port : puertoSolicitado;
        resolver(puertoActual);
      });
    });

  const detener = async (): Promise<void> => {
    if (cerrado) return;
    cerrado = true;

    pipeline.cierreServidor$.next();
    pipeline.cierreServidor$.complete();
    pipeline.mensajesEntrantes$.complete();
    pipeline.erroresProtocoloEntrada$.complete();
    pipeline.desconexiones$.complete();
    suscripciones.unsubscribe();
    registro.limpiarTodo();

    for (const cliente of servidorWs.clients) {
      cliente.terminate();
    }

    await new Promise<void>((resolver) => {
      servidorWs.close(() => resolver());
    });

    await new Promise<void>((resolver) => {
      if (!servidorHttp.listening) {
        resolver();
        return;
      }
      servidorHttp.close(() => resolver());
    });
  };

  return {
    servidorHttp,
    servidorWs,
    get puerto(): number {
      return puertoActual;
    },
    iniciar,
    detener,
    estaCerrado: () => cerrado,
  };
};
