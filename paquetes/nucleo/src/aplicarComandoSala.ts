import {
  MAX_CONEXIONES_POR_SALA,
  MAX_NODOS_POR_SALA,
  exito,
  fallo,
  type AccionHistorial,
  type ComandoSala,
  type ConexionArquitectura,
  type ContextoEjecucion,
  type EntradaHistorial,
  type ErrorDominio,
  type EstadoSala,
  type EventoDominio,
  type NodoArquitectura,
  type Resultado,
  type TransicionSala,
  type UsuarioSala,
} from '@syncboard/compartido';
import {
  agregarARegistro,
  agregarEntradaHistorial,
  asignarColorDeterministico,
  eliminarDeRegistro,
  filtrarRegistro,
  transformarMapa,
} from './utilidadesFuncionales.js';

export interface PasoComando {
  readonly comando: ComandoSala;
  readonly contexto: ContextoEjecucion;
}

export interface ResultadoReduccion {
  readonly estadoFinal: EstadoSala | undefined;
  readonly transiciones: readonly TransicionSala[];
}

export const crearEstadoSalaInicial = (
  codigoSala: string,
  creadaEn: number,
): EstadoSala => ({
  codigoSala,
  versionSala: 0,
  creadaEn,
  nodos: {},
  conexiones: {},
  usuarios: {},
  historial: [],
});

const crearEntradaHistorial = (
  contexto: ContextoEjecucion,
  idUsuario: string,
  nombreUsuario: string,
  accion: AccionHistorial,
  resumen: string,
  versionSala: number,
): EntradaHistorial => ({
  idEvento: contexto.idEvento,
  marcaTiempo: contexto.marcaTiempo,
  idUsuario,
  nombreUsuario,
  accion,
  resumen,
  versionSala,
});

const construirTransicion = (
  nuevoEstado: EstadoSala,
  evento: EventoDominio,
  entradaHistorial: EntradaHistorial,
  idUsuarioActor: string,
  idOperacion?: string,
): Resultado<TransicionSala, ErrorDominio> =>
  exito({
    nuevoEstado,
    evento,
    entradaHistorial,
    idUsuarioActor,
    ...(idOperacion !== undefined ? { idOperacion } : {}),
  });

const exigirSalaExistente = (
  estadoActual: EstadoSala | undefined,
  codigoSala: string,
): Resultado<EstadoSala, ErrorDominio> =>
  estadoActual === undefined
    ? fallo({
        codigo: 'SALA_NO_ENCONTRADA',
        mensaje: `La sala ${codigoSala} no existe.`,
      })
    : exito(estadoActual);

const exigirUsuarioEnSala = (
  estado: EstadoSala,
  idUsuario: string,
): Resultado<UsuarioSala, ErrorDominio> => {
  const usuario = estado.usuarios[idUsuario];
  if (usuario === undefined) {
    return fallo({
      codigo: 'USUARIO_NO_EN_SALA',
      mensaje: `El usuario ${idUsuario} no pertenece a la sala ${estado.codigoSala}.`,
    });
  }
  return exito(usuario);
};

const exigirIdElementoGenerado = (
  contexto: ContextoEjecucion,
): Resultado<string, ErrorDominio> => {
  const id = contexto.idElementoGenerado?.trim();
  if (!id) {
    return fallo({
      codigo: 'MENSAJE_INVALIDO',
      mensaje: 'Falta idElementoGenerado en ContextoEjecucion.',
    });
  }
  return exito(id);
};

const exigirNodoConVersion = (
  estado: EstadoSala,
  idNodo: string,
  versionEsperada: number,
): Resultado<NodoArquitectura, ErrorDominio> => {
  const nodoActual = estado.nodos[idNodo];
  if (nodoActual === undefined) {
    return fallo({
      codigo: 'ELEMENTO_NO_ENCONTRADO',
      mensaje: `El nodo ${idNodo} no existe o ya fue eliminado.`,
    });
  }
  if (nodoActual.version !== versionEsperada) {
    return fallo({
      codigo: 'CONFLICTO_VERSION',
      mensaje: `Conflicto de versión en nodo ${nodoActual.titulo}: esperada v${versionEsperada}, vigente v${nodoActual.version}.`,
      tipoElemento: 'nodo',
      idElemento: nodoActual.id,
      versionEsperada,
      versionVigente: nodoActual.version,
      nodoVigente: nodoActual,
    });
  }
  return exito(nodoActual);
};

const exigirConexionConVersion = (
  estado: EstadoSala,
  idConexion: string,
  versionEsperada: number,
): Resultado<ConexionArquitectura, ErrorDominio> => {
  const conexionActual = estado.conexiones[idConexion];
  if (conexionActual === undefined) {
    return fallo({
      codigo: 'ELEMENTO_NO_ENCONTRADO',
      mensaje: `La conexión ${idConexion} no existe o ya fue eliminada.`,
    });
  }
  if (conexionActual.version !== versionEsperada) {
    return fallo({
      codigo: 'CONFLICTO_VERSION',
      mensaje: `Conflicto de versión en conexión ${idConexion}: esperada v${versionEsperada}, vigente v${conexionActual.version}.`,
      tipoElemento: 'conexion',
      idElemento: conexionActual.id,
      versionEsperada,
      versionVigente: conexionActual.version,
      conexionVigente: conexionActual,
    });
  }
  return exito(conexionActual);
};

const aplicarSalaCrear = (
  estadoActual: EstadoSala | undefined,
  comando: Extract<ComandoSala, { tipo: 'sala:crear' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  if (estadoActual !== undefined) {
    return fallo({
      codigo: 'SALA_YA_EXISTE',
      mensaje: `La sala ${comando.codigoSala} ya existe.`,
    });
  }

  const base = crearEstadoSalaInicial(comando.codigoSala, contexto.marcaTiempo);
  const usuario: UsuarioSala = {
    idUsuario: comando.idUsuario,
    nombreUsuario: comando.nombreUsuario,
    color: asignarColorDeterministico(comando.idUsuario),
    conectadoEn: contexto.marcaTiempo,
  };
  const versionSala = base.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    usuario.idUsuario,
    usuario.nombreUsuario,
    'salaCreada',
    `${usuario.nombreUsuario} creó la sala ${comando.codigoSala}`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...base,
    versionSala,
    usuarios: agregarARegistro(base.usuarios, usuario.idUsuario, usuario),
    historial: agregarEntradaHistorial(base.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    { tipo: 'salaCreada', usuario },
    entrada,
    usuario.idUsuario,
    comando.idOperacion,
  );
};

const aplicarSalaUnirse = (
  estado: EstadoSala,
  comando: Extract<ComandoSala, { tipo: 'sala:unirse' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  const usuario: UsuarioSala = {
    idUsuario: comando.idUsuario,
    nombreUsuario: comando.nombreUsuario,
    color: asignarColorDeterministico(comando.idUsuario),
    conectadoEn: contexto.marcaTiempo,
  };
  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    usuario.idUsuario,
    usuario.nombreUsuario,
    'usuarioUnido',
    `${usuario.nombreUsuario} se unió a la sala`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    usuarios: agregarARegistro(estado.usuarios, usuario.idUsuario, usuario),
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    { tipo: 'usuarioUnido', usuario },
    entrada,
    usuario.idUsuario,
    comando.idOperacion,
  );
};

const aplicarSalidaUsuario = (
  estado: EstadoSala,
  idUsuario: string,
  contexto: ContextoEjecucion,
  idOperacion?: string,
): Resultado<TransicionSala, ErrorDominio> => {
  const resUsuario = exigirUsuarioEnSala(estado, idUsuario);
  if (!resUsuario.ok) return resUsuario;

  const usuario = resUsuario.valor;
  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    usuario.idUsuario,
    usuario.nombreUsuario,
    'usuarioSalio',
    `${usuario.nombreUsuario} salió de la sala`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    usuarios: eliminarDeRegistro(estado.usuarios, usuario.idUsuario),
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    {
      tipo: 'usuarioSalio',
      idUsuario: usuario.idUsuario,
      nombreUsuario: usuario.nombreUsuario,
    },
    entrada,
    usuario.idUsuario,
    idOperacion,
  );
};

const aplicarNodoCrear = (
  estado: EstadoSala,
  comando: Extract<ComandoSala, { tipo: 'nodo:crear' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  const resUsuario = exigirUsuarioEnSala(estado, comando.idUsuario);
  if (!resUsuario.ok) return resUsuario;

  if (Object.keys(estado.nodos).length >= MAX_NODOS_POR_SALA) {
    return fallo({
      codigo: 'LIMITE_EXCEDIDO',
      mensaje: `La sala alcanzó el límite máximo de ${MAX_NODOS_POR_SALA} nodos.`,
    });
  }

  const resId = exigirIdElementoGenerado(contexto);
  if (!resId.ok) return resId;

  const nodo: NodoArquitectura = {
    id: resId.valor,
    tipo: comando.tipoNodo,
    titulo: comando.titulo,
    descripcion: comando.descripcion,
    posicion: { x: comando.posicion.x, y: comando.posicion.y },
    version: 1,
    actualizadoPor: comando.idUsuario,
    actualizadoEn: contexto.marcaTiempo,
  };
  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    resUsuario.valor.idUsuario,
    resUsuario.valor.nombreUsuario,
    'nodoCreado',
    `${resUsuario.valor.nombreUsuario} creó [${nodo.titulo}] (v1)`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    nodos: agregarARegistro(estado.nodos, nodo.id, nodo),
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    { tipo: 'nodoCreado', nodo },
    entrada,
    resUsuario.valor.idUsuario,
    comando.idOperacion,
  );
};

const aplicarNodoMover = (
  estado: EstadoSala,
  comando: Extract<ComandoSala, { tipo: 'nodo:mover' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  const resUsuario = exigirUsuarioEnSala(estado, comando.idUsuario);
  if (!resUsuario.ok) return resUsuario;

  const resNodo = exigirNodoConVersion(
    estado,
    comando.idNodo,
    comando.versionEsperada,
  );
  if (!resNodo.ok) return resNodo;

  const nuevaVersion = resNodo.valor.version + 1;
  const nuevaPosicion = { x: comando.posicion.x, y: comando.posicion.y };
  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    resUsuario.valor.idUsuario,
    resUsuario.valor.nombreUsuario,
    'nodoMovido',
    `${resUsuario.valor.nombreUsuario} movió [${resNodo.valor.titulo}] a (${nuevaPosicion.x}, ${nuevaPosicion.y}) (v${nuevaVersion})`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    nodos: transformarMapa(estado.nodos, comando.idNodo, (actual) => ({
      ...actual,
      posicion: nuevaPosicion,
      version: nuevaVersion,
      actualizadoPor: comando.idUsuario,
      actualizadoEn: contexto.marcaTiempo,
    })),
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    {
      tipo: 'nodoMovido',
      idNodo: comando.idNodo,
      posicion: nuevaPosicion,
      version: nuevaVersion,
      actualizadoPor: comando.idUsuario,
      actualizadoEn: contexto.marcaTiempo,
    },
    entrada,
    resUsuario.valor.idUsuario,
    comando.idOperacion,
  );
};

const aplicarNodoActualizar = (
  estado: EstadoSala,
  comando: Extract<ComandoSala, { tipo: 'nodo:actualizar' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  const resUsuario = exigirUsuarioEnSala(estado, comando.idUsuario);
  if (!resUsuario.ok) return resUsuario;

  const resNodo = exigirNodoConVersion(
    estado,
    comando.idNodo,
    comando.versionEsperada,
  );
  if (!resNodo.ok) return resNodo;

  const nodoActualizado: NodoArquitectura = {
    ...resNodo.valor,
    titulo: comando.titulo ?? resNodo.valor.titulo,
    descripcion: comando.descripcion ?? resNodo.valor.descripcion,
    tipo: comando.tipoNodo ?? resNodo.valor.tipo,
    version: resNodo.valor.version + 1,
    actualizadoPor: comando.idUsuario,
    actualizadoEn: contexto.marcaTiempo,
  };
  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    resUsuario.valor.idUsuario,
    resUsuario.valor.nombreUsuario,
    'nodoActualizado',
    `${resUsuario.valor.nombreUsuario} actualizó [${nodoActualizado.titulo}] (v${nodoActualizado.version})`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    nodos: agregarARegistro(estado.nodos, nodoActualizado.id, nodoActualizado),
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    { tipo: 'nodoActualizado', nodo: nodoActualizado },
    entrada,
    resUsuario.valor.idUsuario,
    comando.idOperacion,
  );
};

const aplicarNodoEliminar = (
  estado: EstadoSala,
  comando: Extract<ComandoSala, { tipo: 'nodo:eliminar' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  const resUsuario = exigirUsuarioEnSala(estado, comando.idUsuario);
  if (!resUsuario.ok) return resUsuario;

  const resNodo = exigirNodoConVersion(
    estado,
    comando.idNodo,
    comando.versionEsperada,
  );
  if (!resNodo.ok) return resNodo;

  const idsConexionesEliminadas = Object.values(estado.conexiones)
    .filter(
      (conexion) =>
        conexion.idOrigen === comando.idNodo ||
        conexion.idDestino === comando.idNodo,
    )
    .map((conexion) => conexion.id);

  const conexionesRestantes = filtrarRegistro(
    estado.conexiones,
    (conexion) =>
      conexion.idOrigen !== comando.idNodo &&
      conexion.idDestino !== comando.idNodo,
  );

  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    resUsuario.valor.idUsuario,
    resUsuario.valor.nombreUsuario,
    'nodoEliminado',
    `${resUsuario.valor.nombreUsuario} eliminó [${resNodo.valor.titulo}]`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    nodos: eliminarDeRegistro(estado.nodos, comando.idNodo),
    conexiones: conexionesRestantes,
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    {
      tipo: 'nodoEliminado',
      idNodo: comando.idNodo,
      idsConexionesEliminadas,
    },
    entrada,
    resUsuario.valor.idUsuario,
    comando.idOperacion,
  );
};

const aplicarConexionCrear = (
  estado: EstadoSala,
  comando: Extract<ComandoSala, { tipo: 'conexion:crear' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  const resUsuario = exigirUsuarioEnSala(estado, comando.idUsuario);
  if (!resUsuario.ok) return resUsuario;

  if (Object.keys(estado.conexiones).length >= MAX_CONEXIONES_POR_SALA) {
    return fallo({
      codigo: 'LIMITE_EXCEDIDO',
      mensaje: `La sala alcanzó el límite máximo de ${MAX_CONEXIONES_POR_SALA} conexiones.`,
    });
  }

  if (comando.idOrigen === comando.idDestino) {
    return fallo({
      codigo: 'CONEXION_INVALIDA',
      mensaje: 'No se permite conectar un nodo consigo mismo.',
    });
  }

  const nodoOrigen = estado.nodos[comando.idOrigen];
  const nodoDestino = estado.nodos[comando.idDestino];
  if (nodoOrigen === undefined || nodoDestino === undefined) {
    return fallo({
      codigo: 'CONEXION_INVALIDA',
      mensaje: 'Tanto el nodo origen como el nodo destino deben existir.',
    });
  }

  const existeDuplicada = Object.values(estado.conexiones).some(
    (conexion) =>
      conexion.idOrigen === comando.idOrigen &&
      conexion.idDestino === comando.idDestino,
  );
  if (existeDuplicada) {
    return fallo({
      codigo: 'CONEXION_INVALIDA',
      mensaje: 'Ya existe una conexión entre el mismo origen y destino.',
    });
  }

  const resId = exigirIdElementoGenerado(contexto);
  if (!resId.ok) return resId;

  const conexion: ConexionArquitectura = {
    id: resId.valor,
    idOrigen: comando.idOrigen,
    idDestino: comando.idDestino,
    etiqueta: comando.etiqueta,
    version: 1,
    creadoPor: comando.idUsuario,
    creadoEn: contexto.marcaTiempo,
  };
  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    resUsuario.valor.idUsuario,
    resUsuario.valor.nombreUsuario,
    'conexionCreada',
    `${resUsuario.valor.nombreUsuario} conectó [${nodoOrigen.titulo}] → [${nodoDestino.titulo}]`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    conexiones: agregarARegistro(estado.conexiones, conexion.id, conexion),
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    { tipo: 'conexionCreada', conexion },
    entrada,
    resUsuario.valor.idUsuario,
    comando.idOperacion,
  );
};

const aplicarConexionEliminar = (
  estado: EstadoSala,
  comando: Extract<ComandoSala, { tipo: 'conexion:eliminar' }>,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  const resUsuario = exigirUsuarioEnSala(estado, comando.idUsuario);
  if (!resUsuario.ok) return resUsuario;

  const resConexion = exigirConexionConVersion(
    estado,
    comando.idConexion,
    comando.versionEsperada,
  );
  if (!resConexion.ok) return resConexion;

  const versionSala = estado.versionSala + 1;
  const entrada = crearEntradaHistorial(
    contexto,
    resUsuario.valor.idUsuario,
    resUsuario.valor.nombreUsuario,
    'conexionEliminada',
    `${resUsuario.valor.nombreUsuario} eliminó la conexión ${comando.idConexion}`,
    versionSala,
  );
  const nuevoEstado: EstadoSala = {
    ...estado,
    versionSala,
    conexiones: eliminarDeRegistro(estado.conexiones, comando.idConexion),
    historial: agregarEntradaHistorial(estado.historial, entrada),
  };

  return construirTransicion(
    nuevoEstado,
    { tipo: 'conexionEliminada', idConexion: comando.idConexion },
    entrada,
    resUsuario.valor.idUsuario,
    comando.idOperacion,
  );
};

export const aplicarComandoSala = (
  estadoActual: EstadoSala | undefined,
  comando: ComandoSala,
  contexto: ContextoEjecucion,
): Resultado<TransicionSala, ErrorDominio> => {
  if (comando.tipo === 'sala:crear') {
    return aplicarSalaCrear(estadoActual, comando, contexto);
  }

  const resSala = exigirSalaExistente(estadoActual, comando.codigoSala);
  if (!resSala.ok) return resSala;
  const estado = resSala.valor;

  switch (comando.tipo) {
    case 'sala:unirse':
      return aplicarSalaUnirse(estado, comando, contexto);
    case 'sala:salir':
      return aplicarSalidaUsuario(
        estado,
        comando.idUsuario,
        contexto,
        comando.idOperacion,
      );
    case 'usuario:desconectado':
      return aplicarSalidaUsuario(estado, comando.idUsuario, contexto);
    case 'nodo:crear':
      return aplicarNodoCrear(estado, comando, contexto);
    case 'nodo:mover':
      return aplicarNodoMover(estado, comando, contexto);
    case 'nodo:actualizar':
      return aplicarNodoActualizar(estado, comando, contexto);
    case 'nodo:eliminar':
      return aplicarNodoEliminar(estado, comando, contexto);
    case 'conexion:crear':
      return aplicarConexionCrear(estado, comando, contexto);
    case 'conexion:eliminar':
      return aplicarConexionEliminar(estado, comando, contexto);
  }
};

export const reducirComandos = (
  estadoInicial: EstadoSala | undefined,
  pasos: readonly PasoComando[],
): Resultado<ResultadoReduccion, ErrorDominio> =>
  pasos.reduce<Resultado<ResultadoReduccion, ErrorDominio>>(
    (acumulado, paso) => {
      if (!acumulado.ok) return acumulado;
      const res = aplicarComandoSala(
        acumulado.valor.estadoFinal,
        paso.comando,
        paso.contexto,
      );
      if (!res.ok) return res;
      return exito({
        estadoFinal: res.valor.nuevoEstado,
        transiciones: [...acumulado.valor.transiciones, res.valor],
      });
    },
    exito({ estadoFinal: estadoInicial, transiciones: [] }),
  );
