import { randomUUID } from 'node:crypto';
import type { Server as ServidorHttp } from 'node:http';
import { WebSocketServer, type RawData } from 'ws';
import { esTamanoMensajeValido } from '@syncboard/compartido';
import type { PipelineServidor } from '../reactivo/pipelineServidor.js';
import type { SesionSocket } from './tiposConexion.js';

const obtenerTamanoBytes = (datos: RawData): number => {
  if (typeof datos === 'string') {
    return Buffer.byteLength(datos, 'utf8');
  }
  if (Buffer.isBuffer(datos)) {
    return datos.byteLength;
  }
  if (Array.isArray(datos)) {
    return datos.reduce((total, bloque) => total + bloque.byteLength, 0);
  }
  return datos.byteLength;
};

const convertirATextoUtf8 = (datos: RawData): string => {
  if (typeof datos === 'string') return datos;
  if (Buffer.isBuffer(datos)) return datos.toString('utf8');
  if (Array.isArray(datos)) return Buffer.concat(datos).toString('utf8');
  return Buffer.from(datos).toString('utf8');
};

export const montarPuenteWebSocket = (
  servidorHttp: ServidorHttp,
  pipeline: PipelineServidor,
): WebSocketServer => {
  const servidorWs = new WebSocketServer({
    server: servidorHttp,
    path: '/ws',
  });

  servidorWs.on('connection', (socket) => {
    const sesion: SesionSocket = {
      idSocket: randomUUID(),
      socket,
    };

    socket.on('message', (datosCrudos) => {
      const cantidadBytes = obtenerTamanoBytes(datosCrudos);
      if (!esTamanoMensajeValido(cantidadBytes)) {
        pipeline.erroresProtocoloEntrada$.next({
          sesion,
          ...(sesion.codigoSala !== undefined
            ? { codigoSala: sesion.codigoSala }
            : {}),
          ...(sesion.idUsuario !== undefined
            ? { idUsuario: sesion.idUsuario }
            : {}),
          error: {
            codigo: 'MENSAJE_INVALIDO',
            mensaje: 'El mensaje excede el límite máximo de 16 KB.',
          },
          marcaTiempo: Date.now(),
        });
        return;
      }

      let datosParseados: unknown;
      try {
        datosParseados = JSON.parse(convertirATextoUtf8(datosCrudos));
      } catch {
        pipeline.erroresProtocoloEntrada$.next({
          sesion,
          ...(sesion.codigoSala !== undefined
            ? { codigoSala: sesion.codigoSala }
            : {}),
          ...(sesion.idUsuario !== undefined
            ? { idUsuario: sesion.idUsuario }
            : {}),
          error: {
            codigo: 'MENSAJE_INVALIDO',
            mensaje: 'JSON malformado en frame WebSocket.',
          },
          marcaTiempo: Date.now(),
        });
        return;
      }

      pipeline.mensajesEntrantes$.next({
        sesion,
        datos: datosParseados,
      });
    });

    socket.on('close', () => {
      pipeline.desconexiones$.next({
        sesion,
        ...(sesion.codigoSala !== undefined
          ? { codigoSala: sesion.codigoSala }
          : {}),
        ...(sesion.idUsuario !== undefined
          ? { idUsuario: sesion.idUsuario }
          : {}),
      });
    });
  });

  return servidorWs;
};
