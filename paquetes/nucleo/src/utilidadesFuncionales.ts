import {
  MAX_ENTRADAS_HISTORIAL,
  PALETA_COLORES_USUARIO,
  type EntradaHistorial,
} from '@syncboard/compartido';

export const agregarARegistro = <T>(
  registro: Readonly<Record<string, T>>,
  clave: string,
  valor: T,
): Readonly<Record<string, T>> => ({
  ...registro,
  [clave]: valor,
});

export const transformarMapa = <T>(
  registro: Readonly<Record<string, T>>,
  clave: string,
  transformar: (actual: T) => T,
): Readonly<Record<string, T>> => {
  const actual = registro[clave];
  if (actual === undefined) {
    return registro;
  }
  return {
    ...registro,
    [clave]: transformar(actual),
  };
};

export const filtrarRegistro = <T>(
  registro: Readonly<Record<string, T>>,
  predicado: (valor: T, clave: string) => boolean,
): Readonly<Record<string, T>> =>
  Object.fromEntries(
    Object.entries(registro).filter(([clave, valor]) => predicado(valor, clave)),
  );

export const eliminarDeRegistro = <T>(
  registro: Readonly<Record<string, T>>,
  claveObjetivo: string,
): Readonly<Record<string, T>> =>
  filtrarRegistro(registro, (_valor, clave) => clave !== claveObjetivo);

export const asignarColorDeterministico = (idUsuario: string): string => {
  const sumaHash = Array.from(idUsuario).reduce(
    (acumulado, caracter) => (acumulado * 31 + caracter.charCodeAt(0)) % 2_147_483_647,
    7,
  );
  const indice = Math.abs(sumaHash) % PALETA_COLORES_USUARIO.length;
  return PALETA_COLORES_USUARIO[indice] ?? PALETA_COLORES_USUARIO[0];
};

export const agregarEntradaHistorial = (
  historial: readonly EntradaHistorial[],
  entrada: EntradaHistorial,
): readonly EntradaHistorial[] =>
  [...historial, entrada].slice(-MAX_ENTRADAS_HISTORIAL);
