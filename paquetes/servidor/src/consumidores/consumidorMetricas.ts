import {
  Subscription,
  auditTime,
  filter,
  groupBy,
  map,
  merge,
  mergeMap,
  scan,
  takeUntil,
} from 'rxjs';
import type { MetricasSala } from '@syncboard/compartido';
import type { PipelineServidor } from '../reactivo/pipelineServidor.js';
import type { RegistroConexiones } from '../ws/tiposConexion.js';

type EventoMetrica =
  | {
      readonly tipo: 'operacionAceptada';
      readonly codigoSala: string;
      readonly usuariosConectados: number;
    }
  | {
      readonly tipo: 'desconexion';
      readonly codigoSala: string;
      readonly usuariosConectados: number;
    }
  | { readonly tipo: 'conflicto'; readonly codigoSala: string }
  | { readonly tipo: 'errorProtocolo'; readonly codigoSala: string }
  | { readonly tipo: 'cursorRecibido'; readonly codigoSala: string }
  | { readonly tipo: 'cursorEmitido'; readonly codigoSala: string };

const crearMetricasIniciales = (codigoSala: string): MetricasSala => ({
  codigoSala,
  operacionesAceptadas: 0,
  conflictosDetectados: 0,
  erroresProtocolo: 0,
  cursoresRecibidos: 0,
  cursoresEmitidos: 0,
  usuariosConectados: 0,
});

const acumularMetrica = (
  actual: MetricasSala,
  evento: EventoMetrica,
): MetricasSala => {
  switch (evento.tipo) {
    case 'operacionAceptada':
      return {
        ...actual,
        operacionesAceptadas: actual.operacionesAceptadas + 1,
        usuariosConectados: evento.usuariosConectados,
      };
    case 'desconexion':
      return {
        ...actual,
        usuariosConectados: evento.usuariosConectados,
      };
    case 'conflicto':
      return {
        ...actual,
        conflictosDetectados: actual.conflictosDetectados + 1,
      };
    case 'errorProtocolo':
      return {
        ...actual,
        erroresProtocolo: actual.erroresProtocolo + 1,
      };
    case 'cursorRecibido':
      return {
        ...actual,
        cursoresRecibidos: actual.cursoresRecibidos + 1,
      };
    case 'cursorEmitido':
      return {
        ...actual,
        cursoresEmitidos: actual.cursoresEmitidos + 1,
      };
  }
};

export const iniciarConsumidorMetricas = (
  pipeline: PipelineServidor,
  registro: RegistroConexiones,
  intervaloMetricasMs = 500,
): Subscription => {
  const desdeResultados$ = pipeline.resultadosSala$.pipe(
    map((resultado): EventoMetrica => {
      if (resultado.ok) {
        const usuariosConectados = Object.keys(
          resultado.transicion.nuevoEstado.usuarios,
        ).length;
        if (resultado.comando.tipo === 'usuario:desconectado') {
          return {
            tipo: 'desconexion',
            codigoSala: resultado.codigoSala,
            usuariosConectados,
          };
        }
        return {
          tipo: 'operacionAceptada',
          codigoSala: resultado.codigoSala,
          usuariosConectados,
        };
      }
      return resultado.error.codigo === 'CONFLICTO_VERSION'
        ? { tipo: 'conflicto', codigoSala: resultado.codigoSala }
        : { tipo: 'errorProtocolo', codigoSala: resultado.codigoSala };
    }),
  );

  const desdeCursoresRecibidos$ = pipeline.cursoresRecibidos$.pipe(
    map(
      (cursor): EventoMetrica => ({
        tipo: 'cursorRecibido',
        codigoSala: cursor.codigoSala,
      }),
    ),
  );

  const desdeCursoresEmitidos$ = pipeline.cursoresEmitidos$.pipe(
    map(
      (cursor): EventoMetrica => ({
        tipo: 'cursorEmitido',
        codigoSala: cursor.codigoSala,
      }),
    ),
  );

  const desdeErroresProtocolo$ = pipeline.erroresProtocolo$.pipe(
    filter((err) => err.codigoSala !== undefined),
    map(
      (err): EventoMetrica => ({
        tipo: 'errorProtocolo',
        codigoSala: err.codigoSala as string,
      }),
    ),
  );

  return merge(
    desdeResultados$,
    desdeCursoresRecibidos$,
    desdeCursoresEmitidos$,
    desdeErroresProtocolo$,
  )
    .pipe(
      groupBy((evento) => evento.codigoSala),
      mergeMap((flujoSala$) =>
        flujoSala$.pipe(
          scan(acumularMetrica, crearMetricasIniciales(flujoSala$.key)),
          auditTime(intervaloMetricasMs),
          takeUntil(pipeline.cierreServidor$),
        ),
      ),
    )
    .subscribe((metricas) => {
      registro.difundirASala(metricas.codigoSala, {
        tipo: 'metricas:actualizadas',
        codigoSala: metricas.codigoSala,
        metricas,
      });
    });
};
