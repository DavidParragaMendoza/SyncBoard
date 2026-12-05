import {
  MAX_ENTRADAS_HISTORIAL,
  type EntradaHistorial,
  type ErrorDominio,
  type EstadoSala,
  type EventoDominio,
  type Posicion,
  type TipoNodo,
} from '@syncboard/compartido';

export interface CursorRemotoVista {
  readonly idUsuario: string;
  readonly nombreUsuario: string;
  readonly color: string;
  readonly posicion: Posicion;
  readonly marcaTiempo: number;
}

export interface AlertaUi {
  readonly id: string;
  readonly nivel: 'info' | 'advertencia' | 'error';
  readonly texto: string;
}

export const METADATOS_TIPO_NODO: Readonly<
  Record<TipoNodo, { readonly etiqueta: string; readonly acento: string; readonly prefijo: string }>
> = {
  servicio: { etiqueta: 'Servicio', acento: '#38BDF8', prefijo: 'SRV' },
  baseDatos: { etiqueta: 'Base de Datos', acento: '#34D399', prefijo: 'DB' },
  apiGateway: { etiqueta: 'API Gateway', acento: '#A78BFA', prefijo: 'GW' },
  cola: { etiqueta: 'Cola / Broker', acento: '#FBBF24', prefijo: 'MQ' },
  notaTecnica: { etiqueta: 'Nota Técnica', acento: '#F472B6', prefijo: 'DOC' },
};

export const aplicarEventoEnProyeccion = (
  estado: EstadoSala,
  versionSala: number,
  evento: EventoDominio,
  entradaHistorial: EntradaHistorial,
): EstadoSala => {
  const historial = [...estado.historial, entradaHistorial].slice(
    -MAX_ENTRADAS_HISTORIAL,
  );

  switch (evento.tipo) {
    case 'salaCreada':
    case 'usuarioUnido':
      return {
        ...estado,
        versionSala,
        usuarios: {
          ...estado.usuarios,
          [evento.usuario.idUsuario]: evento.usuario,
        },
        historial,
      };
    case 'usuarioSalio': {
      const usuarios = Object.fromEntries(
        Object.entries(estado.usuarios).filter(
          ([id]) => id !== evento.idUsuario,
        ),
      );
      return { ...estado, versionSala, usuarios, historial };
    }
    case 'nodoCreado':
    case 'nodoActualizado':
      return {
        ...estado,
        versionSala,
        nodos: { ...estado.nodos, [evento.nodo.id]: evento.nodo },
        historial,
      };
    case 'nodoMovido': {
      const actual = estado.nodos[evento.idNodo];
      if (!actual) return { ...estado, versionSala, historial };
      return {
        ...estado,
        versionSala,
        nodos: {
          ...estado.nodos,
          [evento.idNodo]: {
            ...actual,
            posicion: evento.posicion,
            version: evento.version,
            actualizadoPor: evento.actualizadoPor,
            actualizadoEn: evento.actualizadoEn,
          },
        },
        historial,
      };
    }
    case 'nodoEliminado': {
      const nodos = Object.fromEntries(
        Object.entries(estado.nodos).filter(([id]) => id !== evento.idNodo),
      );
      const eliminadas = new Set(evento.idsConexionesEliminadas);
      const conexiones = Object.fromEntries(
        Object.entries(estado.conexiones).filter(([id]) => !eliminadas.has(id)),
      );
      return { ...estado, versionSala, nodos, conexiones, historial };
    }
    case 'conexionCreada':
      return {
        ...estado,
        versionSala,
        conexiones: {
          ...estado.conexiones,
          [evento.conexion.id]: evento.conexion,
        },
        historial,
      };
    case 'conexionEliminada': {
      const conexiones = Object.fromEntries(
        Object.entries(estado.conexiones).filter(
          ([id]) => id !== evento.idConexion,
        ),
      );
      return { ...estado, versionSala, conexiones, historial };
    }
  }
};

export const reconciliarElementoVigente = (
  estado: EstadoSala,
  error: ErrorDominio,
): EstadoSala => {
  if (error.codigo !== 'CONFLICTO_VERSION') {
    return estado;
  }
  if (error.tipoElemento === 'nodo' && error.nodoVigente) {
    return {
      ...estado,
      nodos: {
        ...estado.nodos,
        [error.nodoVigente.id]: error.nodoVigente,
      },
    };
  }
  if (error.tipoElemento === 'conexion' && error.conexionVigente) {
    return {
      ...estado,
      conexiones: {
        ...estado.conexiones,
        [error.conexionVigente.id]: error.conexionVigente,
      },
    };
  }
  return estado;
};
