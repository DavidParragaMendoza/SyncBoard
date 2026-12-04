import { Subscription } from 'rxjs';
import type { EstadoSala } from '@syncboard/compartido';
import type { PipelineServidor } from '../reactivo/pipelineServidor.js';
import {
  enviarMensajeJson,
  type RegistroConexiones,
} from '../ws/tiposConexion.js';

export const iniciarConsumidorSincronizacion = (
  pipeline: PipelineServidor,
  registro: RegistroConexiones,
): Subscription => {
  const suscripciones = new Subscription();
  const estadosVigentes = new Map<string, EstadoSala>();

  suscripciones.add(
    pipeline.resultadosSala$.subscribe((resultado) => {
      if (!resultado.ok) {
        if (resultado.idOperacion !== undefined) {
          enviarMensajeJson(resultado.sesion.socket, {
            tipo: 'operacion:rechazada',
            idOperacion: resultado.idOperacion,
            codigoSala: resultado.codigoSala,
            error: resultado.error,
          });
        }
        return;
      }

      const { transicion, sesion, codigoSala, comando, marcaTiempo } = resultado;
      const { nuevoEstado, evento, entradaHistorial, idOperacion } = transicion;
      estadosVigentes.set(codigoSala, nuevoEstado);

      if (evento.tipo === 'salaCreada' || evento.tipo === 'usuarioUnido') {
        registro.asociarASala(
          codigoSala,
          evento.usuario.idUsuario,
          evento.usuario.nombreUsuario,
          evento.usuario.color,
          sesion,
        );
        enviarMensajeJson(sesion.socket, {
          tipo: 'sala:estado',
          ...(idOperacion !== undefined ? { idOperacion } : {}),
          idUsuarioPropio: evento.usuario.idUsuario,
          estado: nuevoEstado,
        });
        if (evento.tipo === 'usuarioUnido') {
          registro.difundirASala(
            codigoSala,
            {
              tipo: 'sala:evento',
              codigoSala,
              versionSala: nuevoEstado.versionSala,
              evento,
              entradaHistorial,
            },
            sesion.idSocket,
          );
        }
        return;
      }

      if (evento.tipo === 'usuarioSalio') {
        if (comando.tipo === 'sala:salir' && idOperacion !== undefined) {
          enviarMensajeJson(sesion.socket, {
            tipo: 'operacion:confirmada',
            idOperacion,
            codigoSala,
            versionSala: nuevoEstado.versionSala,
            evento,
            entradaHistorial,
            marcaTiempo,
          });
        }
        registro.desasociarDeSala(sesion);
        registro.difundirASala(codigoSala, {
          tipo: 'cursor:ocultado',
          codigoSala,
          idUsuario: evento.idUsuario,
        });
        registro.difundirASala(codigoSala, {
          tipo: 'sala:evento',
          codigoSala,
          versionSala: nuevoEstado.versionSala,
          evento,
          entradaHistorial,
        });
        return;
      }

      if (idOperacion !== undefined) {
        enviarMensajeJson(sesion.socket, {
          tipo: 'operacion:confirmada',
          idOperacion,
          codigoSala,
          versionSala: nuevoEstado.versionSala,
          evento,
          entradaHistorial,
          marcaTiempo,
        });
      }

      registro.difundirASala(
        codigoSala,
        {
          tipo: 'sala:evento',
          codigoSala,
          versionSala: nuevoEstado.versionSala,
          evento,
          entradaHistorial,
        },
        sesion.idSocket,
      );
    }),
  );

  suscripciones.add(
    pipeline.cursoresEmitidos$.subscribe((cursor) => {
      registro.difundirASala(
        cursor.codigoSala,
        {
          tipo: 'cursor:actualizado',
          codigoSala: cursor.codigoSala,
          idUsuario: cursor.idUsuario,
          nombreUsuario: cursor.nombreUsuario,
          color: cursor.color,
          posicion: cursor.posicion,
          marcaTiempo: cursor.marcaTiempo,
        },
        cursor.sesion.idSocket,
      );
    }),
  );

  suscripciones.add(
    pipeline.erroresProtocolo$.subscribe((eventoError) => {
      enviarMensajeJson(eventoError.sesion.socket, {
        tipo: 'error:protocolo',
        ...(eventoError.idOperacion !== undefined
          ? { idOperacion: eventoError.idOperacion }
          : {}),
        codigo: eventoError.error.codigo,
        mensaje: eventoError.error.mensaje,
      });
    }),
  );

  suscripciones.add(
    pipeline.solicitudesSincronizar$.subscribe((solicitud) => {
      const estado = estadosVigentes.get(solicitud.codigoSala);
      if (!estado) {
        enviarMensajeJson(solicitud.sesion.socket, {
          tipo: 'operacion:rechazada',
          idOperacion: solicitud.idOperacion,
          codigoSala: solicitud.codigoSala,
          error: {
            codigo: 'SALA_NO_ENCONTRADA',
            mensaje: `La sala ${solicitud.codigoSala} no existe.`,
          },
        });
        return;
      }
      if (
        solicitud.sesion.codigoSala !== solicitud.codigoSala ||
        !solicitud.sesion.idUsuario
      ) {
        enviarMensajeJson(solicitud.sesion.socket, {
          tipo: 'operacion:rechazada',
          idOperacion: solicitud.idOperacion,
          codigoSala: solicitud.codigoSala,
          error: {
            codigo: 'USUARIO_NO_EN_SALA',
            mensaje: `El socket no pertenece a la sala ${solicitud.codigoSala}.`,
          },
        });
        return;
      }
      enviarMensajeJson(solicitud.sesion.socket, {
        tipo: 'sala:estado',
        idOperacion: solicitud.idOperacion,
        idUsuarioPropio: solicitud.sesion.idUsuario,
        estado,
      });
    }),
  );

  suscripciones.add(
    pipeline.latidos$.subscribe((latido) => {
      enviarMensajeJson(latido.sesion.socket, {
        tipo: 'latido:pong',
        marcaTiempoCliente: latido.marcaTiempoCliente,
        marcaTiempoServidor: latido.marcaTiempoServidor,
      });
    }),
  );

  return suscripciones;
};
