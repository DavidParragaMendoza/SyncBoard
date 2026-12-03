export type Resultado<T, E> =
  | { readonly ok: true; readonly valor: T }
  | { readonly ok: false; readonly error: E };

export const exito = <T>(valor: T): Resultado<T, never> => ({
  ok: true,
  valor,
});

export const fallo = <E>(error: E): Resultado<never, E> => ({
  ok: false,
  error,
});

export const mapearResultado = <T, U, E>(
  resultado: Resultado<T, E>,
  transformar: (valor: T) => U,
): Resultado<U, E> =>
  resultado.ok ? exito(transformar(resultado.valor)) : resultado;

export const encadenarResultado = <T, U, E>(
  resultado: Resultado<T, E>,
  siguiente: (valor: T) => Resultado<U, E>,
): Resultado<U, E> =>
  resultado.ok ? siguiente(resultado.valor) : resultado;

export function tuberia<A>(valor: A): A;
export function tuberia<A, B>(valor: A, f1: (a: A) => B): B;
export function tuberia<A, B, C>(valor: A, f1: (a: A) => B, f2: (b: B) => C): C;
export function tuberia<A, B, C, D>(
  valor: A,
  f1: (a: A) => B,
  f2: (b: B) => C,
  f3: (c: C) => D,
): D;
export function tuberia<A, B, C, D, E>(
  valor: A,
  f1: (a: A) => B,
  f2: (b: B) => C,
  f3: (c: C) => D,
  f4: (d: D) => E,
): E;
export function tuberia(
  valorInicial: unknown,
  ...pasos: ReadonlyArray<(valor: unknown) => unknown>
): unknown {
  return pasos.reduce((acumulado, paso) => paso(acumulado), valorInicial);
}
