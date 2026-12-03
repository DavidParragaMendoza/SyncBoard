import type {
  CodigoErrorDominio,
  EntradaHistorial,
  ErrorDominio,
  EstadoSala,
  EventoDominio,
  MetricasSala,
  Posicion,
  TipoNodo,
} from './dominio.js';

export interface MensajeCrearSala {
  readonly tipo: 'sala:crear';
  readonly idOperacion: string;
  readonly nombreUsuario: string;
  readonly codigoSala?: string;
}

export interface MensajeUnirseSala {
  readonly tipo: 'sala:unirse';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly nombreUsuario: string;
  readonly idUsuarioAnterior?: string;
}

export interface MensajeSalirSala {
  readonly tipo: 'sala:salir';
  readonly idOperacion: string;
  readonly codigoSala: string;
}

export interface MensajeSincronizarSala {
  readonly tipo: 'sala:sincronizar';
  readonly idOperacion: string;
  readonly codigoSala: string;
}

export interface MensajeCrearNodo {
  readonly tipo: 'nodo:crear';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly tipoNodo: TipoNodo;
  readonly titulo: string;
  readonly descripcion?: string;
  readonly posicion: Posicion;
}

export interface MensajeMoverNodo {
  readonly tipo: 'nodo:mover';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly idNodo: string;
  readonly posicion: Posicion;
  readonly versionEsperada: number;
}

export interface MensajeActualizarNodo {
  readonly tipo: 'nodo:actualizar';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly idNodo: string;
  readonly titulo?: string;
  readonly descripcion?: string;
  readonly tipoNodo?: TipoNodo;
  readonly versionEsperada: number;
}

export interface MensajeEliminarNodo {
  readonly tipo: 'nodo:eliminar';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly idNodo: string;
  readonly versionEsperada: number;
}

export interface MensajeCrearConexion {
  readonly tipo: 'conexion:crear';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly idOrigen: string;
  readonly idDestino: string;
  readonly etiqueta?: string;
}

export interface MensajeEliminarConexion {
  readonly tipo: 'conexion:eliminar';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly idConexion: string;
  readonly versionEsperada: number;
}

export interface MensajeMoverCursor {
  readonly tipo: 'cursor:mover';
  readonly codigoSala: string;
  readonly posicion: Posicion;
}

export interface MensajeLatidoPing {
  readonly tipo: 'latido:ping';
  readonly marcaTiempoCliente: number;
}

export type MensajeCliente =
  | MensajeCrearSala
  | MensajeUnirseSala
  | MensajeSalirSala
  | MensajeSincronizarSala
  | MensajeCrearNodo
  | MensajeMoverNodo
  | MensajeActualizarNodo
  | MensajeEliminarNodo
  | MensajeCrearConexion
  | MensajeEliminarConexion
  | MensajeMoverCursor
  | MensajeLatidoPing;

export interface MensajeEstadoSala {
  readonly tipo: 'sala:estado';
  readonly idOperacion?: string;
  readonly idUsuarioPropio: string;
  readonly estado: EstadoSala;
}

export interface MensajeOperacionConfirmada {
  readonly tipo: 'operacion:confirmada';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly versionSala: number;
  readonly evento: EventoDominio;
  readonly entradaHistorial: EntradaHistorial;
  readonly marcaTiempo: number;
}

export interface MensajeOperacionRechazada {
  readonly tipo: 'operacion:rechazada';
  readonly idOperacion: string;
  readonly codigoSala: string;
  readonly error: ErrorDominio;
}

export interface MensajeEventoSala {
  readonly tipo: 'sala:evento';
  readonly codigoSala: string;
  readonly versionSala: number;
  readonly evento: EventoDominio;
  readonly entradaHistorial: EntradaHistorial;
}

export interface MensajeCursorActualizado {
  readonly tipo: 'cursor:actualizado';
  readonly codigoSala: string;
  readonly idUsuario: string;
  readonly nombreUsuario: string;
  readonly color: string;
  readonly posicion: Posicion;
  readonly marcaTiempo: number;
}

export interface MensajeCursorOcultado {
  readonly tipo: 'cursor:ocultado';
  readonly codigoSala: string;
  readonly idUsuario: string;
}

export interface MensajeMetricasActualizadas {
  readonly tipo: 'metricas:actualizadas';
  readonly codigoSala: string;
  readonly metricas: MetricasSala;
}

export interface MensajeErrorProtocolo {
  readonly tipo: 'error:protocolo';
  readonly idOperacion?: string;
  readonly codigo: CodigoErrorDominio;
  readonly mensaje: string;
}

export interface MensajeLatidoPong {
  readonly tipo: 'latido:pong';
  readonly marcaTiempoCliente: number;
  readonly marcaTiempoServidor: number;
}

export type MensajeServidor =
  | MensajeEstadoSala
  | MensajeOperacionConfirmada
  | MensajeOperacionRechazada
  | MensajeEventoSala
  | MensajeCursorActualizado
  | MensajeCursorOcultado
  | MensajeMetricasActualizadas
  | MensajeErrorProtocolo
  | MensajeLatidoPong;
