import { Subscription } from 'rxjs';
import type { PipelineServidor } from '../reactivo/pipelineServidor.js';

export interface RegistroAuditoria {
  readonly marcaTiempo: number;
  readonly codigoSala?: string;
  readonly idUsuario?: string;
  readonly accion: string;
  readonly versionSala?: number;
  readonly resultado: 'aceptado' | 'rechazado' | 'errorProtocolo';
  readonly codigoError?: string;
}

export type EscritorAuditoria = (registro: RegistroAuditoria) => void;

const escritorPorDefecto: EscritorAuditoria = (registro) => {
  if (registro.resultado === 'aceptado') {
    console.info(JSON.stringify(registro));
  } else {
    console.warn(JSON.stringify(registro));
  }
};

export const iniciarConsumidorAuditoria = (
  pipeline: PipelineServidor,
  escribir: EscritorAuditoria = escritorPorDefecto,
): Subscription => {
  const suscripciones = new Subscription();

  suscripciones.add(
    pipeline.resultadosSala$.subscribe((resultado) => {
      if (resultado.ok) {
        escribir({
          marcaTiempo: resultado.marcaTiempo,
          codigoSala: resultado.codigoSala,
          idUsuario: resultado.transicion.idUsuarioActor,
          accion: resultado.transicion.evento.tipo,
          versionSala: resultado.transicion.nuevoEstado.versionSala,
          resultado: 'aceptado',
        });
      } else {
        escribir({
          marcaTiempo: resultado.marcaTiempo,
          codigoSala: resultado.codigoSala,
          idUsuario: resultado.comando.idUsuario,
          accion: resultado.comando.tipo,
          resultado: 'rechazado',
          codigoError: resultado.error.codigo,
        });
      }
    }),
  );

  suscripciones.add(
    pipeline.erroresProtocolo$.subscribe((eventoError) => {
      escribir({
        marcaTiempo: eventoError.marcaTiempo,
        ...(eventoError.codigoSala !== undefined
          ? { codigoSala: eventoError.codigoSala }
          : {}),
        ...(eventoError.idUsuario !== undefined
          ? { idUsuario: eventoError.idUsuario }
          : {}),
        accion: 'mensaje:invalido',
        resultado: 'errorProtocolo',
        codigoError: eventoError.error.codigo,
      });
    }),
  );

  return suscripciones;
};
