import { describe, expect, it } from 'vitest';
import {
  encadenarResultado,
  exito,
  fallo,
  mapearResultado,
  tuberia,
} from '../src/resultado.js';

describe('Resultado<T, E> y combinadores funcionales', () => {
  it('construye resultados exitosos y fallidos inmutables', () => {
    const ok = exito(42);
    const err = fallo({ codigo: 'MENSAJE_INVALIDO', mensaje: 'inválido' });

    expect(ok).toEqual({ ok: true, valor: 42 });
    expect(err).toEqual({
      ok: false,
      error: { codigo: 'MENSAJE_INVALIDO', mensaje: 'inválido' },
    });
  });

  it('mapearResultado transforma el valor cuando ok es true y conserva el error cuando ok es false', () => {
    const duplicado = mapearResultado(exito(10), (n) => n * 2);
    const sinCambios = mapearResultado(fallo('ERROR_PRUEBA'), (n: number) => n * 2);

    expect(duplicado).toEqual(exito(20));
    expect(sinCambios).toEqual(fallo('ERROR_PRUEBA'));
  });

  it('encadenarResultado encadena validaciones puras y corta al primer error', () => {
    const validarPositivo = (n: number) =>
      n > 0 ? exito(n) : fallo('NO_POSITIVO');
    const validarPar = (n: number) =>
      n % 2 === 0 ? exito(n / 2) : fallo('NO_PAR');

    expect(encadenarResultado(validarPositivo(8), validarPar)).toEqual(exito(4));
    expect(encadenarResultado(validarPositivo(-2), validarPar)).toEqual(fallo('NO_POSITIVO'));
    expect(encadenarResultado(validarPositivo(5), validarPar)).toEqual(fallo('NO_PAR'));
  });

  it('tuberia compone transformaciones puras de izquierda a derecha', () => {
    const resultado = tuberia(
      '  arq-4k9b  ',
      (texto) => texto.trim(),
      (texto) => texto.toUpperCase(),
      (texto) => `SALA:${texto}`,
    );

    expect(resultado).toBe('SALA:ARQ-4K9B');
  });
});
