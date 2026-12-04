import { randomBytes, randomUUID } from 'node:crypto';
import {
  EMPTY,
  Subject,
  asyncScheduler,
  catchError,
  filter,
  groupBy,
  map,
  merge,
  mergeMap,
  of,
  scan,
  share,
  takeUntil,
  throttleTime,
  type Observable,
} from 'rxjs';
import {
  validarMensajeCliente,
  type ComandoSala,
  type ContextoEjecucion,
  type ErrorDominio,
  type EstadoSala,
  type MensajeCliente,
  type Posicion,
  type TransicionSala,
} from '@syncboard/compartido';
import { aplicarComandoSala } from '@syncboard/nucleo';
import type { SesionSocket } from '../ws/tiposConexion.js';

export interface EntradaMensajeCrudo {
  readonly sesion: SesionSocket;
  readonly datos: unknown;
}

export interface EventoErrorProtocolo {
  readonly sesion: SesionSocket;
  readonly codigoSala?: string;
  readonly idUsuario?: string;
  readonly idOperacion?: string;
  readonly error: ErrorDominio;
  readonly marcaTiempo: number;
}

export interface EventoDesconexion {
  readonly sesion: SesionSocket;
  readonly codigoSala?: string;
  readonly idUsuario?: string;
}

export interface EventoCursorEntrante {
  readonly sesion: SesionSocket;
  readonly codigoSala: string;
  readonly idUsuario: string;
  readonly nombreUsuario: string;
  readonly color: string;
  readonly posicion: Posicion;
  readonly marcaTiempo: number;
}

export interface SolicitudSincronizar {
  readonly sesion: SesionSocket;
  readonly idOperacion: string;
  readonly codigoSala: string;
}

export interface SolicitudLatido {
  readonly sesion: SesionSocket;
  readonly marcaTiempoCliente: number;
  readonly marcaTiempoServidor: number;
}

export interface ComandoEnriquecido {
  readonly sesion: SesionSocket;
  readonly comando: ComandoSala;
  readonly contexto: ContextoEjecucion;
}

export type ResultadoSalaEmitido =
  | {
      readonly ok: true;
      readonly sesion: SesionSocket;
      readonly codigoSala: string;
      readonly comando: ComandoSala;
      readonly transicion: TransicionSala;
      readonly marcaTiempo: number;
    }
  | {
      readonly ok: false;
      readonly sesion: SesionSocket;
      readonly codigoSala: string;
      readonly comando: ComandoSala;
      readonly idOperacion?: string;
      readonly error: ErrorDominio;
      readonly marcaTiempo: number;
    };

interface AcumuladorSala {
  readonly estado: EstadoSala | undefined;
  readonly ultimo?: ResultadoSalaEmitido;
}

export interface OpcionesPipelineServidor {
  readonly tiempoThrottleCursorMs?: number;
}

export interface PipelineServidor {
  readonly mensajesEntrantes$: Subject<EntradaMensajeCrudo>;
  readonly erroresProtocoloEntrada$: Subject<EventoErrorProtocolo>;
  readonly desconexiones$: Subject<EventoDesconexion>;
  readonly cierreServidor$: Subject<void>;
  readonly erroresProtocolo$: Observable<EventoErrorProtocolo>;
  readonly resultadosSala$: Observable<ResultadoSalaEmitido>;
  readonly cursoresRecibidos$: Observable<EventoCursorEntrante>;
  readonly cursoresEmitidos$: Observable<EventoCursorEntrante>;
  readonly solicitudesSincronizar$: Observable<SolicitudSincronizar>;
  readonly latidos$: Observable<SolicitudLatido>;
}

const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const generarCodigoSalaAleatorio = (): string => {
  const bytes = randomBytes(4);
  const sufijo = Array.from(bytes)
    .map((b) => ALFABETO_CODIGO[b % ALFABETO_CODIGO.length])
    .join('');
  return `ARQ-${sufijo}`;
};

const extraerIdOperacionCrudo = (datos: unknown): string | undefined => {
  if (typeof datos === 'object' && datos !== null && !Array.isArray(datos)) {
    const posible = (datos as Record<string, unknown>)['idOperacion'];
    if (typeof posible === 'string' && posible.trim().length > 0) {
      return posible.trim();
    }
  }
  return undefined;
};

const esMensajeDominio = (
  mensaje: MensajeCliente,
): mensaje is Exclude<
  MensajeCliente,
  | { tipo: 'cursor:mover' }
  | { tipo: 'latido:ping' }
  | { tipo: 'sala:sincronizar' }
> =>
  mensaje.tipo !== 'cursor:mover' &&
  mensaje.tipo !== 'latido:ping' &&
  mensaje.tipo !== 'sala:sincronizar';

const construirComandoDesdeMensaje = (
  sesion: SesionSocket,
  mensaje: Exclude<
    MensajeCliente,
    | { tipo: 'cursor:mover' }
    | { tipo: 'latido:ping' }
    | { tipo: 'sala:sincronizar' }
  >,
):
  | { readonly ok: true; readonly enriquecido: ComandoEnriquecido }
  | { readonly ok: false; readonly rechazo: ResultadoSalaEmitido } => {
  const marcaTiempo = Date.now();
  const idEvento = randomUUID();

  if (mensaje.tipo === 'sala:crear') {
    const codigoSala = mensaje.codigoSala ?? generarCodigoSalaAleatorio();
    const idUsuario = randomUUID();
    return {
      ok: true,
      enriquecido: {
        sesion,
        comando: {
          tipo: 'sala:crear',
          idOperacion: mensaje.idOperacion,
          codigoSala,
          idUsuario,
          nombreUsuario: mensaje.nombreUsuario,
        },
        contexto: { marcaTiempo, idEvento },
      },
    };
  }

  if (mensaje.tipo === 'sala:unirse') {
    const idUsuario = mensaje.idUsuarioAnterior ?? randomUUID();
    return {
      ok: true,
      enriquecido: {
        sesion,
        comando: {
          tipo: 'sala:unirse',
          idOperacion: mensaje.idOperacion,
          codigoSala: mensaje.codigoSala,
          idUsuario,
          nombreUsuario: mensaje.nombreUsuario,
        },
        contexto: { marcaTiempo, idEvento },
      },
    };
  }

  const idUsuario = sesion.idUsuario;
  if (!idUsuario || sesion.codigoSala !== mensaje.codigoSala) {
    const comandoFallido: ComandoSala = {
      tipo: 'sala:salir',
      idOperacion: mensaje.idOperacion,
      codigoSala: mensaje.codigoSala,
      idUsuario: idUsuario ?? 'desconocido',
    };
    return {
      ok: false,
      rechazo: {
        ok: false,
        sesion,
        codigoSala: mensaje.codigoSala,
        comando: comandoFallido,
        idOperacion: mensaje.idOperacion,
        error: {
          codigo: 'USUARIO_NO_EN_SALA',
          mensaje: `El socket no pertenece a la sala ${mensaje.codigoSala}.`,
        },
        marcaTiempo,
      },
    };
  }

  switch (mensaje.tipo) {
    case 'sala:salir':
      return {
        ok: true,
        enriquecido: {
          sesion,
          comando: {
            tipo: 'sala:salir',
            idOperacion: mensaje.idOperacion,
            codigoSala: mensaje.codigoSala,
            idUsuario,
          },
          contexto: { marcaTiempo, idEvento },
        },
      };
    case 'nodo:crear':
      return {
        ok: true,
        enriquecido: {
          sesion,
          comando: {
            tipo: 'nodo:crear',
            idOperacion: mensaje.idOperacion,
            codigoSala: mensaje.codigoSala,
            idUsuario,
            tipoNodo: mensaje.tipoNodo,
            titulo: mensaje.titulo,
            descripcion: mensaje.descripcion ?? '',
            posicion: mensaje.posicion,
          },
          contexto: {
            marcaTiempo,
            idEvento,
            idElementoGenerado: randomUUID(),
          },
        },
      };
    case 'nodo:mover':
      return {
        ok: true,
        enriquecido: {
          sesion,
          comando: {
            tipo: 'nodo:mover',
            idOperacion: mensaje.idOperacion,
            codigoSala: mensaje.codigoSala,
            idUsuario,
            idNodo: mensaje.idNodo,
            posicion: mensaje.posicion,
            versionEsperada: mensaje.versionEsperada,
          },
          contexto: { marcaTiempo, idEvento },
        },
      };
    case 'nodo:actualizar':
      return {
        ok: true,
        enriquecido: {
          sesion,
          comando: {
            tipo: 'nodo:actualizar',
            idOperacion: mensaje.idOperacion,
            codigoSala: mensaje.codigoSala,
            idUsuario,
            idNodo: mensaje.idNodo,
            ...(mensaje.titulo !== undefined ? { titulo: mensaje.titulo } : {}),
            ...(mensaje.descripcion !== undefined
              ? { descripcion: mensaje.descripcion }
              : {}),
            ...(mensaje.tipoNodo !== undefined
              ? { tipoNodo: mensaje.tipoNodo }
              : {}),
            versionEsperada: mensaje.versionEsperada,
          },
          contexto: { marcaTiempo, idEvento },
        },
      };
    case 'nodo:eliminar':
      return {
        ok: true,
        enriquecido: {
          sesion,
          comando: {
            tipo: 'nodo:eliminar',
            idOperacion: mensaje.idOperacion,
            codigoSala: mensaje.codigoSala,
            idUsuario,
            idNodo: mensaje.idNodo,
            versionEsperada: mensaje.versionEsperada,
          },
          contexto: { marcaTiempo, idEvento },
        },
      };
    case 'conexion:crear':
      return {
        ok: true,
        enriquecido: {
          sesion,
          comando: {
            tipo: 'conexion:crear',
            idOperacion: mensaje.idOperacion,
            codigoSala: mensaje.codigoSala,
            idUsuario,
            idOrigen: mensaje.idOrigen,
            idDestino: mensaje.idDestino,
            etiqueta: mensaje.etiqueta ?? '',
          },
          contexto: {
            marcaTiempo,
            idEvento,
            idElementoGenerado: randomUUID(),
          },
        },
      };
    case 'conexion:eliminar':
      return {
        ok: true,
        enriquecido: {
          sesion,
          comando: {
            tipo: 'conexion:eliminar',
            idOperacion: mensaje.idOperacion,
            codigoSala: mensaje.codigoSala,
            idUsuario,
            idConexion: mensaje.idConexion,
            versionEsperada: mensaje.versionEsperada,
          },
          contexto: { marcaTiempo, idEvento },
        },
      };
  }
};

export const crearPipelineServidor = (
  opciones: OpcionesPipelineServidor = {},
): PipelineServidor => {
  const tiempoThrottleCursorMs = opciones.tiempoThrottleCursorMs ?? 40;

  const mensajesEntrantes$ = new Subject<EntradaMensajeCrudo>();
  const erroresProtocoloEntrada$ = new Subject<EventoErrorProtocolo>();
  const desconexiones$ = new Subject<EventoDesconexion>();
  const cierreServidor$ = new Subject<void>();

  const evaluados$ = mensajesEntrantes$.pipe(
    takeUntil(cierreServidor$),
    map((entrada) => ({
      sesion: entrada.sesion,
      datosCrudos: entrada.datos,
      resultado: validarMensajeCliente(entrada.datos),
      marcaTiempo: Date.now(),
    })),
    share(),
  );

  const erroresValidacion$: Observable<EventoErrorProtocolo> = evaluados$.pipe(
    filter((item) => !item.resultado.ok),
    map((item) => {
      const idOperacion = extraerIdOperacionCrudo(item.datosCrudos);
      return {
        sesion: item.sesion,
        ...(item.sesion.codigoSala !== undefined
          ? { codigoSala: item.sesion.codigoSala }
          : {}),
        ...(item.sesion.idUsuario !== undefined
          ? { idUsuario: item.sesion.idUsuario }
          : {}),
        ...(idOperacion !== undefined ? { idOperacion } : {}),
        error: item.resultado.ok
          ? { codigo: 'MENSAJE_INVALIDO' as const, mensaje: 'Mensaje inválido' }
          : item.resultado.error,
        marcaTiempo: item.marcaTiempo,
      };
    }),
  );

  const erroresProtocolo$ = merge(
    erroresProtocoloEntrada$.pipe(takeUntil(cierreServidor$)),
    erroresValidacion$,
  ).pipe(share());

  const mensajesValidos$ = evaluados$.pipe(
    filter(
      (
        item,
      ): item is {
        sesion: SesionSocket;
        datosCrudos: unknown;
        resultado: { readonly ok: true; readonly valor: MensajeCliente };
        marcaTiempo: number;
      } => item.resultado.ok,
    ),
    map((item) => ({
      sesion: item.sesion,
      mensaje: item.resultado.valor,
      marcaTiempo: item.marcaTiempo,
    })),
    share(),
  );

  const latidos$: Observable<SolicitudLatido> = mensajesValidos$.pipe(
    filter(
      (
        item,
      ): item is {
        sesion: SesionSocket;
        mensaje: Extract<MensajeCliente, { tipo: 'latido:ping' }>;
        marcaTiempo: number;
      } => item.mensaje.tipo === 'latido:ping',
    ),
    map((item) => ({
      sesion: item.sesion,
      marcaTiempoCliente: item.mensaje.marcaTiempoCliente,
      marcaTiempoServidor: item.marcaTiempo,
    })),
    share(),
  );

  const solicitudesSincronizar$: Observable<SolicitudSincronizar> =
    mensajesValidos$.pipe(
      filter(
        (
          item,
        ): item is {
          sesion: SesionSocket;
          mensaje: Extract<MensajeCliente, { tipo: 'sala:sincronizar' }>;
          marcaTiempo: number;
        } => item.mensaje.tipo === 'sala:sincronizar',
      ),
      map((item) => ({
        sesion: item.sesion,
        idOperacion: item.mensaje.idOperacion,
        codigoSala: item.mensaje.codigoSala,
      })),
      share(),
    );

  // Carril 2 — Cursores / Presencia con throttleTime por usuario (sin afectar ediciones)
  const cursoresRecibidos$: Observable<EventoCursorEntrante> =
    mensajesValidos$.pipe(
      filter(
        (
          item,
        ): item is {
          sesion: SesionSocket;
          mensaje: Extract<MensajeCliente, { tipo: 'cursor:mover' }>;
          marcaTiempo: number;
        } =>
          item.mensaje.tipo === 'cursor:mover' &&
          item.sesion.codigoSala === item.mensaje.codigoSala &&
          item.sesion.idUsuario !== undefined &&
          item.sesion.nombreUsuario !== undefined &&
          item.sesion.color !== undefined,
      ),
      map((item) => ({
        sesion: item.sesion,
        codigoSala: item.mensaje.codigoSala,
        idUsuario: item.sesion.idUsuario as string,
        nombreUsuario: item.sesion.nombreUsuario as string,
        color: item.sesion.color as string,
        posicion: item.mensaje.posicion,
        marcaTiempo: item.marcaTiempo,
      })),
      share(),
    );

  const cursoresEmitidos$: Observable<EventoCursorEntrante> =
    cursoresRecibidos$.pipe(
      groupBy((cursor) => `${cursor.codigoSala}:${cursor.idUsuario}`),
      mergeMap((flujoUsuario$) =>
        flujoUsuario$.pipe(
          throttleTime(tiempoThrottleCursorMs, asyncScheduler, {
            leading: true,
            trailing: true,
          }),
          takeUntil(
            desconexiones$.pipe(
              filter(
                (desc) =>
                  desc.codigoSala !== undefined &&
                  desc.idUsuario !== undefined &&
                  `${desc.codigoSala}:${desc.idUsuario}` === flujoUsuario$.key,
              ),
            ),
          ),
          takeUntil(cierreServidor$),
          catchError(() => EMPTY),
        ),
      ),
      share(),
    );

  // Carril 1 — Comandos autoritativos (sin throttling, cero pérdida)
  const traduccionesDominio$ = mensajesValidos$.pipe(
    filter(
      (
        item,
      ): item is {
        sesion: SesionSocket;
        mensaje: Exclude<
          MensajeCliente,
          | { tipo: 'cursor:mover' }
          | { tipo: 'latido:ping' }
          | { tipo: 'sala:sincronizar' }
        >;
        marcaTiempo: number;
      } => esMensajeDominio(item.mensaje),
    ),
    map((item) => construirComandoDesdeMensaje(item.sesion, item.mensaje)),
    share(),
  );

  const rechazosSesion$: Observable<ResultadoSalaEmitido> =
    traduccionesDominio$.pipe(
      filter(
        (
          item,
        ): item is { readonly ok: false; readonly rechazo: ResultadoSalaEmitido } =>
          !item.ok,
      ),
      map((item) => item.rechazo),
    );

  const comandosDesdeClientes$: Observable<ComandoEnriquecido> =
    traduccionesDominio$.pipe(
      filter(
        (
          item,
        ): item is {
          readonly ok: true;
          readonly enriquecido: ComandoEnriquecido;
        } => item.ok,
      ),
      map((item) => item.enriquecido),
    );

  const comandosDesconexion$: Observable<ComandoEnriquecido> =
    desconexiones$.pipe(
      takeUntil(cierreServidor$),
      filter(
        (
          desc,
        ): desc is {
          readonly sesion: SesionSocket;
          readonly codigoSala: string;
          readonly idUsuario: string;
        } => desc.codigoSala !== undefined && desc.idUsuario !== undefined,
      ),
      map((desc) => ({
        sesion: desc.sesion,
        comando: {
          tipo: 'usuario:desconectado' as const,
          codigoSala: desc.codigoSala,
          idUsuario: desc.idUsuario,
        },
        contexto: {
          marcaTiempo: Date.now(),
          idEvento: randomUUID(),
        },
      })),
    );

  const resultadosCore$: Observable<ResultadoSalaEmitido> = merge(
    comandosDesdeClientes$,
    comandosDesconexion$,
  ).pipe(
    groupBy((item) => item.comando.codigoSala),
    mergeMap((flujoSala$) =>
      flujoSala$.pipe(
        scan<ComandoEnriquecido, AcumuladorSala>(
          (acumulador, item) => {
            const resultado = aplicarComandoSala(
              acumulador.estado,
              item.comando,
              item.contexto,
            );
            if (resultado.ok) {
              return {
                estado: resultado.valor.nuevoEstado,
                ultimo: {
                  ok: true,
                  sesion: item.sesion,
                  codigoSala: item.comando.codigoSala,
                  comando: item.comando,
                  transicion: resultado.valor,
                  marcaTiempo: item.contexto.marcaTiempo,
                },
              };
            }
            const idOperacion =
              'idOperacion' in item.comando
                ? item.comando.idOperacion
                : undefined;
            return {
              estado: acumulador.estado,
              ultimo: {
                ok: false,
                sesion: item.sesion,
                codigoSala: item.comando.codigoSala,
                comando: item.comando,
                ...(idOperacion !== undefined ? { idOperacion } : {}),
                error: resultado.error,
                marcaTiempo: item.contexto.marcaTiempo,
              },
            };
          },
          { estado: undefined },
        ),
        map((acumulador) => acumulador.ultimo),
        filter((ultimo): ultimo is ResultadoSalaEmitido => ultimo !== undefined),
        takeUntil(cierreServidor$),
        catchError(() => of(undefined).pipe(filter((x): x is never => x !== undefined))),
      ),
    ),
  );

  const resultadosSala$: Observable<ResultadoSalaEmitido> = merge(
    resultadosCore$,
    rechazosSesion$,
  ).pipe(share());

  return {
    mensajesEntrantes$,
    erroresProtocoloEntrada$,
    desconexiones$,
    cierreServidor$,
    erroresProtocolo$,
    resultadosSala$,
    cursoresRecibidos$,
    cursoresEmitidos$,
    solicitudesSincronizar$,
    latidos$,
  };
};
