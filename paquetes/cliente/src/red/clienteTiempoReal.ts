import {
  BehaviorSubject,
  Subject,
  Subscription,
  TimeoutError,
  asyncScheduler,
  filter,
  first,
  firstValueFrom,
  takeUntil,
  throttleTime,
  timeout,
} from 'rxjs';
import {
  TIMEOUT_CONFIRMACION_MS,
  type CodigoErrorCliente,
  type ErrorDominio,
  type MensajeCliente,
  type MensajeServidor,
  type Posicion,
} from '@syncboard/compartido';

export type EstadoConexion =
  | 'desconectado'
  | 'conectando'
  | 'conectado'
  | 'reconectando';

export type MensajeClienteConOperacion = Extract<
  MensajeCliente,
  { readonly idOperacion: string }
>;

export type ResultadoEnvio =
  | {
      readonly ok: true;
      readonly respuesta: Extract<
        MensajeServidor,
        { tipo: 'operacion:confirmada' | 'sala:estado' }
      >;
    }
  | {
      readonly ok: false;
      readonly codigo: CodigoErrorCliente;
      readonly mensaje: string;
      readonly errorDominio?: ErrorDominio;
    };

export interface OpcionesClienteTiempoReal {
  readonly url: string;
  readonly timeoutConfirmacionMs?: number;
  readonly tiempoThrottleCursorMs?: number;
  readonly retardoBaseReconexionMs?: number;
  readonly retardoMaximoReconexionMs?: number;
  readonly deshabilitarJitter?: boolean;
  readonly alReconectar?: () => void;
}

export interface ClienteTiempoReal {
  readonly mensajesServidor$: Subject<MensajeServidor>;
  readonly estadoConexion$: BehaviorSubject<EstadoConexion>;
  conectar: () => Promise<void>;
  desconectar: () => void;
  enviarConConfirmacion: (
    mensaje: MensajeClienteConOperacion,
  ) => Promise<ResultadoEnvio>;
  emitirCursor: (codigoSala: string, posicion: Posicion) => void;
  enviarLatido: () => void;
}

export const construirUrlWebSocketActual = (): string => {
  const protocolo = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocolo}//${window.location.host}/ws`;
};

const extraerIdOperacionRespuesta = (
  mensaje: MensajeServidor,
): string | undefined => {
  switch (mensaje.tipo) {
    case 'operacion:confirmada':
    case 'operacion:rechazada':
      return mensaje.idOperacion;
    case 'sala:estado':
    case 'error:protocolo':
      return mensaje.idOperacion;
    default:
      return undefined;
  }
};

export const crearClienteTiempoReal = (
  opciones: OpcionesClienteTiempoReal,
): ClienteTiempoReal => {
  const timeoutMs = opciones.timeoutConfirmacionMs ?? TIMEOUT_CONFIRMACION_MS;
  const throttleCursorMs = opciones.tiempoThrottleCursorMs ?? 40;
  const retardoBaseMs = opciones.retardoBaseReconexionMs ?? 500;
  const retardoMaximoMs = opciones.retardoMaximoReconexionMs ?? 8_000;

  const mensajesServidor$ = new Subject<MensajeServidor>();
  const estadoConexion$ = new BehaviorSubject<EstadoConexion>('desconectado');
  const movimientosCursor$ = new Subject<{
    readonly codigoSala: string;
    readonly posicion: Posicion;
  }>();
  const cierre$ = new Subject<void>();
  const suscripciones = new Subscription();

  let socketActual: WebSocket | null = null;
  let cierreIntencional = false;
  let conectadoPreviamente = false;
  let intentosReconexion = 0;
  let temporizadorReconexion: ReturnType<typeof setTimeout> | null = null;

  const enviarRaw = (mensaje: MensajeCliente): boolean => {
    if (!socketActual || socketActual.readyState !== WebSocket.OPEN) {
      return false;
    }
    socketActual.send(JSON.stringify(mensaje));
    return true;
  };

  suscripciones.add(
    movimientosCursor$
      .pipe(
        throttleTime(throttleCursorMs, asyncScheduler, {
          leading: true,
          trailing: true,
        }),
        takeUntil(cierre$),
      )
      .subscribe(({ codigoSala, posicion }) => {
        enviarRaw({
          tipo: 'cursor:mover',
          codigoSala,
          posicion,
        });
      }),
  );

  const programarReconexion = (): void => {
    if (cierreIntencional || temporizadorReconexion !== null) {
      return;
    }
    estadoConexion$.next('reconectando');
    const exponencial = Math.min(
      retardoBaseMs * Math.pow(2, intentosReconexion),
      retardoMaximoMs,
    );
    const jitter = opciones.deshabilitarJitter
      ? 0
      : Math.floor(Math.random() * 250);
    intentosReconexion += 1;

    temporizadorReconexion = setTimeout(() => {
      temporizadorReconexion = null;
      if (!cierreIntencional) {
        void abrirSocket();
      }
    }, exponencial + jitter);
  };

  const abrirSocket = (): Promise<void> =>
    new Promise<void>((resolver, rechazar) => {
      if (socketActual && socketActual.readyState === WebSocket.OPEN) {
        resolver();
        return;
      }

      if (estadoConexion$.value !== 'reconectando') {
        estadoConexion$.next('conectando');
      }

      const ws = new WebSocket(opciones.url);
      socketActual = ws;
      let resuelto = false;

      ws.addEventListener('open', () => {
        const esReconexion = conectadoPreviamente;
        conectadoPreviamente = true;
        intentosReconexion = 0;
        estadoConexion$.next('conectado');
        if (esReconexion) {
          opciones.alReconectar?.();
        }
        if (!resuelto) {
          resuelto = true;
          resolver();
        }
      });

      ws.addEventListener('message', (evento) => {
        try {
          const texto =
            typeof evento.data === 'string'
              ? evento.data
              : String(evento.data);
          const mensaje = JSON.parse(texto) as MensajeServidor;
          mensajesServidor$.next(mensaje);
        } catch {
          // Ignorar frames no JSON del servidor
        }
      });

      ws.addEventListener('error', () => {
        if (!resuelto && !conectadoPreviamente) {
          resuelto = true;
          rechazar(new Error('No se pudo conectar al servidor WebSocket.'));
        }
      });

      ws.addEventListener('close', () => {
        if (socketActual === ws) {
          socketActual = null;
        }
        if (cierreIntencional) {
          estadoConexion$.next('desconectado');
          return;
        }
        programarReconexion();
      });
    });

  const conectar = (): Promise<void> => {
    cierreIntencional = false;
    return abrirSocket();
  };

  const desconectar = (): void => {
    cierreIntencional = true;
    if (temporizadorReconexion !== null) {
      clearTimeout(temporizadorReconexion);
      temporizadorReconexion = null;
    }
    cierre$.next();
    cierre$.complete();
    suscripciones.unsubscribe();
    if (socketActual) {
      socketActual.close();
      socketActual = null;
    }
    estadoConexion$.next('desconectado');
  };

  const enviarConConfirmacion = async (
    mensaje: MensajeClienteConOperacion,
  ): Promise<ResultadoEnvio> => {
    if (!socketActual || socketActual.readyState !== WebSocket.OPEN) {
      return {
        ok: false,
        codigo: 'SIN_CONEXION',
        mensaje: 'No hay conexión activa con el servidor.',
      };
    }

    const espera$ = mensajesServidor$.pipe(
      filter(
        (respuesta) =>
          extraerIdOperacionRespuesta(respuesta) === mensaje.idOperacion,
      ),
      first(),
      timeout({ first: timeoutMs }),
    );

    const promesa = firstValueFrom(espera$);
    enviarRaw(mensaje);

    try {
      const respuesta = await promesa;
      if (
        respuesta.tipo === 'operacion:confirmada' ||
        respuesta.tipo === 'sala:estado'
      ) {
        return { ok: true, respuesta };
      }
      if (respuesta.tipo === 'operacion:rechazada') {
        return {
          ok: false,
          codigo: respuesta.error.codigo,
          mensaje: respuesta.error.mensaje,
          errorDominio: respuesta.error,
        };
      }
      if (respuesta.tipo === 'error:protocolo') {
        return {
          ok: false,
          codigo: respuesta.codigo,
          mensaje: respuesta.mensaje,
        };
      }
      return {
        ok: false,
        codigo: 'MENSAJE_INVALIDO',
        mensaje: 'Respuesta inesperada del servidor.',
      };
    } catch (error: unknown) {
      if (error instanceof TimeoutError) {
        return {
          ok: false,
          codigo: 'TIMEOUT_CONFIRMACION',
          mensaje: `Tiempo de espera agotado (${Math.round(timeoutMs / 1000)}s) esperando confirmación del servidor.`,
        };
      }
      return {
        ok: false,
        codigo: 'SIN_CONEXION',
        mensaje: 'Se interrumpió la espera de confirmación.',
      };
    }
  };

  const emitirCursor = (codigoSala: string, posicion: Posicion): void => {
    movimientosCursor$.next({ codigoSala, posicion });
  };

  const enviarLatido = (): void => {
    enviarRaw({
      tipo: 'latido:ping',
      marcaTiempoCliente: Date.now(),
    });
  };

  return {
    mensajesServidor$,
    estadoConexion$,
    conectar,
    desconectar,
    enviarConConfirmacion,
    emitirCursor,
    enviarLatido,
  };
};
