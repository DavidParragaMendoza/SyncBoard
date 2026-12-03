import type { TIPOS_NODO_VALIDOS } from './constantes.js';

export type TipoNodo = (typeof TIPOS_NODO_VALIDOS)[number];

export interface Posicion {
  readonly x: number;
  readonly y: number;
}

export interface NodoArquitectura {
  readonly id: string;
  readonly tipo: TipoNodo;
  readonly titulo: string;
  readonly descripcion: string;
  readonly posicion: Posicion;
  readonly version: number;
  readonly actualizadoPor: string;
  readonly actualizadoEn: number;
}

export interface ConexionArquitectura {
  readonly id: string;
  readonly idOrigen: string;
  readonly idDestino: string;
  readonly etiqueta: string;
  readonly version: number;
  readonly creadoPor: string;
  readonly creadoEn: number;
}

export interface UsuarioSala {
  readonly idUsuario: string;
  readonly nombreUsuario: string;
  readonly color: string;
  readonly conectadoEn: number;
}

export type AccionHistorial =
  | 'salaCreada'
  | 'usuarioUnido'
  | 'usuarioSalio'
  | 'nodoCreado'
  | 'nodoMovido'
  | 'nodoActualizado'
  | 'nodoEliminado'
  | 'conexionCreada'
  | 'conexionEliminada';

export interface EntradaHistorial {
  readonly idEvento: string;
  readonly marcaTiempo: number;
  readonly idUsuario: string;
  readonly nombreUsuario: string;
  readonly accion: AccionHistorial;
  readonly resumen: string;
  readonly versionSala: number;
}

export interface EstadoSala {
  readonly codigoSala: string;
  readonly versionSala: number;
  readonly creadaEn: number;
  readonly nodos: Readonly<Record<string, NodoArquitectura>>;
  readonly conexiones: Readonly<Record<string, ConexionArquitectura>>;
  readonly usuarios: Readonly<Record<string, UsuarioSala>>;
  readonly historial: readonly EntradaHistorial[];
}

export interface MetricasSala {
  readonly codigoSala: string;
  readonly operacionesAceptadas: number;
  readonly conflictosDetectados: number;
  readonly erroresProtocolo: number;
  readonly cursoresRecibidos: number;
  readonly cursoresEmitidos: number;
  readonly usuariosConectados: number;
}

export interface ContextoEjecucion {
  readonly marcaTiempo: number;
  readonly idEvento: string;
  readonly idElementoGenerado?: string;
}

export type CodigoErrorDominio =
  | 'MENSAJE_INVALIDO'
  | 'SALA_NO_ENCONTRADA'
  | 'SALA_YA_EXISTE'
  | 'USUARIO_NO_EN_SALA'
  | 'ELEMENTO_NO_ENCONTRADO'
  | 'CONFLICTO_VERSION'
  | 'CONEXION_INVALIDA'
  | 'LIMITE_EXCEDIDO';

export type CodigoErrorCliente =
  | CodigoErrorDominio
  | 'TIMEOUT_CONFIRMACION'
  | 'SIN_CONEXION';

export type ErrorDominio =
  | {
      readonly codigo: 'CONFLICTO_VERSION';
      readonly mensaje: string;
      readonly tipoElemento: 'nodo' | 'conexion';
      readonly idElemento: string;
      readonly versionEsperada: number;
      readonly versionVigente: number;
      readonly nodoVigente?: NodoArquitectura;
      readonly conexionVigente?: ConexionArquitectura;
    }
  | {
      readonly codigo: Exclude<CodigoErrorDominio, 'CONFLICTO_VERSION'>;
      readonly mensaje: string;
      readonly detalle?: string;
    };

export type EventoDominio =
  | { readonly tipo: 'salaCreada'; readonly usuario: UsuarioSala }
  | { readonly tipo: 'usuarioUnido'; readonly usuario: UsuarioSala }
  | {
      readonly tipo: 'usuarioSalio';
      readonly idUsuario: string;
      readonly nombreUsuario: string;
    }
  | { readonly tipo: 'nodoCreado'; readonly nodo: NodoArquitectura }
  | {
      readonly tipo: 'nodoMovido';
      readonly idNodo: string;
      readonly posicion: Posicion;
      readonly version: number;
      readonly actualizadoPor: string;
      readonly actualizadoEn: number;
    }
  | { readonly tipo: 'nodoActualizado'; readonly nodo: NodoArquitectura }
  | {
      readonly tipo: 'nodoEliminado';
      readonly idNodo: string;
      readonly idsConexionesEliminadas: readonly string[];
    }
  | { readonly tipo: 'conexionCreada'; readonly conexion: ConexionArquitectura }
  | { readonly tipo: 'conexionEliminada'; readonly idConexion: string };

export interface TransicionSala {
  readonly nuevoEstado: EstadoSala;
  readonly evento: EventoDominio;
  readonly entradaHistorial: EntradaHistorial;
  readonly idOperacion?: string;
  readonly idUsuarioActor: string;
}

export type ComandoSala =
  | {
      readonly tipo: 'sala:crear';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly nombreUsuario: string;
    }
  | {
      readonly tipo: 'sala:unirse';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly nombreUsuario: string;
    }
  | {
      readonly tipo: 'sala:salir';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
    }
  | {
      readonly tipo: 'usuario:desconectado';
      readonly codigoSala: string;
      readonly idUsuario: string;
    }
  | {
      readonly tipo: 'nodo:crear';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly tipoNodo: TipoNodo;
      readonly titulo: string;
      readonly descripcion: string;
      readonly posicion: Posicion;
    }
  | {
      readonly tipo: 'nodo:mover';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly idNodo: string;
      readonly posicion: Posicion;
      readonly versionEsperada: number;
    }
  | {
      readonly tipo: 'nodo:actualizar';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly idNodo: string;
      readonly titulo?: string;
      readonly descripcion?: string;
      readonly tipoNodo?: TipoNodo;
      readonly versionEsperada: number;
    }
  | {
      readonly tipo: 'nodo:eliminar';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly idNodo: string;
      readonly versionEsperada: number;
    }
  | {
      readonly tipo: 'conexion:crear';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly idOrigen: string;
      readonly idDestino: string;
      readonly etiqueta: string;
    }
  | {
      readonly tipo: 'conexion:eliminar';
      readonly idOperacion: string;
      readonly codigoSala: string;
      readonly idUsuario: string;
      readonly idConexion: string;
      readonly versionEsperada: number;
    };
