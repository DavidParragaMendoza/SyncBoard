import {
  MAX_BYTES_MENSAJE,
  MAX_LONGITUD_DESCRIPCION,
  MAX_LONGITUD_ETIQUETA_CONEXION,
  MAX_LONGITUD_IDENTIFICADOR,
  MAX_LONGITUD_NOMBRE_USUARIO,
  MAX_LONGITUD_TITULO,
  REGEX_CODIGO_SALA,
  TIPOS_NODO_VALIDOS,
} from './constantes.js';
import type { ErrorDominio, Posicion, TipoNodo } from './dominio.js';
import type { MensajeCliente } from './protocolo.js';
import { type Resultado, exito, fallo } from './resultado.js';

type ObjetoDesconocido = Readonly<Record<string, unknown>>;

const errorMensajeInvalido = (mensaje: string): Resultado<never, ErrorDominio> =>
  fallo({
    codigo: 'MENSAJE_INVALIDO',
    mensaje,
  });

const esObjetoPlano = (valor: unknown): valor is ObjetoDesconocido =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

export const esTamanoMensajeValido = (cantidadBytes: number): boolean =>
  Number.isInteger(cantidadBytes) &&
  cantidadBytes >= 0 &&
  cantidadBytes <= MAX_BYTES_MENSAJE;

export const normalizarCodigoSala = (codigo: string): string =>
  codigo.trim().toUpperCase();

export const esTipoNodoValido = (valor: unknown): valor is TipoNodo =>
  typeof valor === 'string' &&
  (TIPOS_NODO_VALIDOS as readonly string[]).includes(valor);

export const validarCodigoSala = (
  codigo: unknown,
): Resultado<string, ErrorDominio> => {
  if (typeof codigo !== 'string') {
    return errorMensajeInvalido('codigoSala debe ser una cadena de texto.');
  }
  const normalizado = normalizarCodigoSala(codigo);
  if (!REGEX_CODIGO_SALA.test(normalizado)) {
    return errorMensajeInvalido(
      'codigoSala debe tener entre 4 y 12 caracteres alfanuméricos o guiones.',
    );
  }
  return exito(normalizado);
};

const validarTextoObligatorio = (
  valor: unknown,
  nombreCampo: string,
  longitudMaxima: number,
): Resultado<string, ErrorDominio> => {
  if (typeof valor !== 'string') {
    return errorMensajeInvalido(`${nombreCampo} debe ser texto.`);
  }
  const saneado = valor.trim();
  if (saneado.length === 0) {
    return errorMensajeInvalido(`${nombreCampo} no puede estar vacío.`);
  }
  if (saneado.length > longitudMaxima) {
    return errorMensajeInvalido(
      `${nombreCampo} excede la longitud máxima de ${longitudMaxima} caracteres.`,
    );
  }
  return exito(saneado);
};

const validarTextoOpcional = (
  valor: unknown,
  nombreCampo: string,
  longitudMaxima: number,
): Resultado<string | undefined, ErrorDominio> => {
  if (valor === undefined) {
    return exito(undefined);
  }
  if (typeof valor !== 'string') {
    return errorMensajeInvalido(`${nombreCampo} debe ser texto.`);
  }
  const saneado = valor.trim();
  if (saneado.length > longitudMaxima) {
    return errorMensajeInvalido(
      `${nombreCampo} excede la longitud máxima de ${longitudMaxima} caracteres.`,
    );
  }
  return exito(saneado);
};

const validarIdentificador = (
  valor: unknown,
  nombreCampo: string,
): Resultado<string, ErrorDominio> =>
  validarTextoObligatorio(valor, nombreCampo, MAX_LONGITUD_IDENTIFICADOR);

const validarVersionEsperada = (
  valor: unknown,
): Resultado<number, ErrorDominio> => {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < 1) {
    return errorMensajeInvalido(
      'versionEsperada debe ser un número entero mayor o igual a 1.',
    );
  }
  return exito(valor);
};

const validarPosicion = (valor: unknown): Resultado<Posicion, ErrorDominio> => {
  if (!esObjetoPlano(valor)) {
    return errorMensajeInvalido('posicion debe ser un objeto con x e y.');
  }
  const x = valor['x'];
  const y = valor['y'];
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    !Number.isFinite(x) ||
    !Number.isFinite(y)
  ) {
    return errorMensajeInvalido('posicion.x y posicion.y deben ser números finitos.');
  }
  return exito({ x, y });
};

const validarSalaCrear = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const nombreUsuario = validarTextoObligatorio(
    obj['nombreUsuario'],
    'nombreUsuario',
    MAX_LONGITUD_NOMBRE_USUARIO,
  );
  if (!nombreUsuario.ok) return nombreUsuario;

  if (obj['codigoSala'] !== undefined) {
    const codigoSala = validarCodigoSala(obj['codigoSala']);
    if (!codigoSala.ok) return codigoSala;
    return exito({
      tipo: 'sala:crear',
      idOperacion: idOperacion.valor,
      nombreUsuario: nombreUsuario.valor,
      codigoSala: codigoSala.valor,
    });
  }

  return exito({
    tipo: 'sala:crear',
    idOperacion: idOperacion.valor,
    nombreUsuario: nombreUsuario.valor,
  });
};

const validarSalaUnirse = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const nombreUsuario = validarTextoObligatorio(
    obj['nombreUsuario'],
    'nombreUsuario',
    MAX_LONGITUD_NOMBRE_USUARIO,
  );
  if (!nombreUsuario.ok) return nombreUsuario;

  if (obj['idUsuarioAnterior'] !== undefined) {
    const idAnterior = validarIdentificador(
      obj['idUsuarioAnterior'],
      'idUsuarioAnterior',
    );
    if (!idAnterior.ok) return idAnterior;
    return exito({
      tipo: 'sala:unirse',
      idOperacion: idOperacion.valor,
      codigoSala: codigoSala.valor,
      nombreUsuario: nombreUsuario.valor,
      idUsuarioAnterior: idAnterior.valor,
    });
  }

  return exito({
    tipo: 'sala:unirse',
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
    nombreUsuario: nombreUsuario.valor,
  });
};

const validarSalaSimple = (
  obj: ObjetoDesconocido,
  tipo: 'sala:salir' | 'sala:sincronizar',
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  return exito({
    tipo,
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
  });
};

const validarNodoCrear = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const tipoNodo = obj['tipoNodo'];
  if (!esTipoNodoValido(tipoNodo)) {
    return errorMensajeInvalido('tipoNodo no corresponde a un tipo de nodo válido.');
  }

  const titulo = validarTextoObligatorio(
    obj['titulo'],
    'titulo',
    MAX_LONGITUD_TITULO,
  );
  if (!titulo.ok) return titulo;

  const descripcion = validarTextoOpcional(
    obj['descripcion'],
    'descripcion',
    MAX_LONGITUD_DESCRIPCION,
  );
  if (!descripcion.ok) return descripcion;

  const posicion = validarPosicion(obj['posicion']);
  if (!posicion.ok) return posicion;

  return exito({
    tipo: 'nodo:crear',
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
    tipoNodo,
    titulo: titulo.valor,
    ...(descripcion.valor !== undefined
      ? { descripcion: descripcion.valor }
      : {}),
    posicion: posicion.valor,
  });
};

const validarNodoMover = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const idNodo = validarIdentificador(obj['idNodo'], 'idNodo');
  if (!idNodo.ok) return idNodo;

  const posicion = validarPosicion(obj['posicion']);
  if (!posicion.ok) return posicion;

  const versionEsperada = validarVersionEsperada(obj['versionEsperada']);
  if (!versionEsperada.ok) return versionEsperada;

  return exito({
    tipo: 'nodo:mover',
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
    idNodo: idNodo.valor,
    posicion: posicion.valor,
    versionEsperada: versionEsperada.valor,
  });
};

const validarNodoActualizar = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const idNodo = validarIdentificador(obj['idNodo'], 'idNodo');
  if (!idNodo.ok) return idNodo;

  const versionEsperada = validarVersionEsperada(obj['versionEsperada']);
  if (!versionEsperada.ok) return versionEsperada;

  const titulo =
    obj['titulo'] !== undefined
      ? validarTextoObligatorio(obj['titulo'], 'titulo', MAX_LONGITUD_TITULO)
      : exito(undefined);
  if (!titulo.ok) return titulo;

  const descripcion = validarTextoOpcional(
    obj['descripcion'],
    'descripcion',
    MAX_LONGITUD_DESCRIPCION,
  );
  if (!descripcion.ok) return descripcion;

  const tipoNodoBruto = obj['tipoNodo'];
  if (tipoNodoBruto !== undefined && !esTipoNodoValido(tipoNodoBruto)) {
    return errorMensajeInvalido('tipoNodo no corresponde a un tipo de nodo válido.');
  }
  const tipoNodo = tipoNodoBruto;

  if (
    titulo.valor === undefined &&
    descripcion.valor === undefined &&
    tipoNodo === undefined
  ) {
    return errorMensajeInvalido(
      'nodo:actualizar debe incluir al menos titulo, descripcion o tipoNodo.',
    );
  }

  return exito({
    tipo: 'nodo:actualizar',
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
    idNodo: idNodo.valor,
    ...(titulo.valor !== undefined ? { titulo: titulo.valor } : {}),
    ...(descripcion.valor !== undefined
      ? { descripcion: descripcion.valor }
      : {}),
    ...(tipoNodo !== undefined ? { tipoNodo } : {}),
    versionEsperada: versionEsperada.valor,
  });
};

const validarNodoEliminar = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const idNodo = validarIdentificador(obj['idNodo'], 'idNodo');
  if (!idNodo.ok) return idNodo;

  const versionEsperada = validarVersionEsperada(obj['versionEsperada']);
  if (!versionEsperada.ok) return versionEsperada;

  return exito({
    tipo: 'nodo:eliminar',
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
    idNodo: idNodo.valor,
    versionEsperada: versionEsperada.valor,
  });
};

const validarConexionCrear = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const idOrigen = validarIdentificador(obj['idOrigen'], 'idOrigen');
  if (!idOrigen.ok) return idOrigen;

  const idDestino = validarIdentificador(obj['idDestino'], 'idDestino');
  if (!idDestino.ok) return idDestino;

  const etiqueta = validarTextoOpcional(
    obj['etiqueta'],
    'etiqueta',
    MAX_LONGITUD_ETIQUETA_CONEXION,
  );
  if (!etiqueta.ok) return etiqueta;

  return exito({
    tipo: 'conexion:crear',
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
    idOrigen: idOrigen.valor,
    idDestino: idDestino.valor,
    ...(etiqueta.valor !== undefined ? { etiqueta: etiqueta.valor } : {}),
  });
};

const validarConexionEliminar = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const idOperacion = validarIdentificador(obj['idOperacion'], 'idOperacion');
  if (!idOperacion.ok) return idOperacion;

  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const idConexion = validarIdentificador(obj['idConexion'], 'idConexion');
  if (!idConexion.ok) return idConexion;

  const versionEsperada = validarVersionEsperada(obj['versionEsperada']);
  if (!versionEsperada.ok) return versionEsperada;

  return exito({
    tipo: 'conexion:eliminar',
    idOperacion: idOperacion.valor,
    codigoSala: codigoSala.valor,
    idConexion: idConexion.valor,
    versionEsperada: versionEsperada.valor,
  });
};

const validarCursorMover = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const codigoSala = validarCodigoSala(obj['codigoSala']);
  if (!codigoSala.ok) return codigoSala;

  const posicion = validarPosicion(obj['posicion']);
  if (!posicion.ok) return posicion;

  return exito({
    tipo: 'cursor:mover',
    codigoSala: codigoSala.valor,
    posicion: posicion.valor,
  });
};

const validarLatidoPing = (
  obj: ObjetoDesconocido,
): Resultado<MensajeCliente, ErrorDominio> => {
  const marcaTiempoCliente = obj['marcaTiempoCliente'];
  if (
    typeof marcaTiempoCliente !== 'number' ||
    !Number.isFinite(marcaTiempoCliente) ||
    marcaTiempoCliente < 0
  ) {
    return errorMensajeInvalido(
      'marcaTiempoCliente debe ser un número finito mayor o igual a 0.',
    );
  }
  return exito({
    tipo: 'latido:ping',
    marcaTiempoCliente,
  });
};

export const validarMensajeCliente = (
  entrada: unknown,
): Resultado<MensajeCliente, ErrorDominio> => {
  if (!esObjetoPlano(entrada)) {
    return errorMensajeInvalido('El mensaje entrante debe ser un objeto JSON.');
  }

  const tipo = entrada['tipo'];
  if (typeof tipo !== 'string') {
    return errorMensajeInvalido('El mensaje debe incluir la propiedad tipo.');
  }

  switch (tipo) {
    case 'sala:crear':
      return validarSalaCrear(entrada);
    case 'sala:unirse':
      return validarSalaUnirse(entrada);
    case 'sala:salir':
      return validarSalaSimple(entrada, 'sala:salir');
    case 'sala:sincronizar':
      return validarSalaSimple(entrada, 'sala:sincronizar');
    case 'nodo:crear':
      return validarNodoCrear(entrada);
    case 'nodo:mover':
      return validarNodoMover(entrada);
    case 'nodo:actualizar':
      return validarNodoActualizar(entrada);
    case 'nodo:eliminar':
      return validarNodoEliminar(entrada);
    case 'conexion:crear':
      return validarConexionCrear(entrada);
    case 'conexion:eliminar':
      return validarConexionEliminar(entrada);
    case 'cursor:mover':
      return validarCursorMover(entrada);
    case 'latido:ping':
      return validarLatidoPing(entrada);
    default:
      return errorMensajeInvalido(`Tipo de mensaje no reconocido: ${tipo}`);
  }
};
