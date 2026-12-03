export const MAX_NODOS_POR_SALA = 200;
export const MAX_CONEXIONES_POR_SALA = 400;
export const MAX_ENTRADAS_HISTORIAL = 200;
export const MAX_LONGITUD_TITULO = 80;
export const MAX_LONGITUD_DESCRIPCION = 240;
export const MAX_LONGITUD_NOMBRE_USUARIO = 30;
export const MAX_LONGITUD_ETIQUETA_CONEXION = 40;
export const MAX_LONGITUD_IDENTIFICADOR = 80;

export const LONGITUD_MINIMA_CODIGO_SALA = 4;
export const LONGITUD_MAXIMA_CODIGO_SALA = 12;
export const REGEX_CODIGO_SALA = /^[A-Z0-9-]{4,12}$/;

export const MAX_BYTES_MENSAJE = 16_384;
export const TIMEOUT_CONFIRMACION_MS = 3_000;

export const TIPOS_NODO_VALIDOS = [
  'servicio',
  'baseDatos',
  'apiGateway',
  'cola',
  'notaTecnica',
] as const;

export const PALETA_COLORES_USUARIO = [
  '#38BDF8', // azul cielo
  '#34D399', // esmeralda
  '#FBBF24', // ámbar
  '#F472B6', // rosa
  '#A78BFA', // violeta
  '#FB7185', // coral
  '#2DD4BF', // turquesa
  '#F97316', // naranja
] as const;
