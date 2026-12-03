import { describe, expect, it } from 'vitest';
import {
  MAX_BYTES_MENSAJE,
  MAX_LONGITUD_DESCRIPCION,
  MAX_LONGITUD_NOMBRE_USUARIO,
  MAX_LONGITUD_TITULO,
} from '../src/constantes.js';
import {
  esTamanoMensajeValido,
  normalizarCodigoSala,
  validarCodigoSala,
  validarMensajeCliente,
} from '../src/validadores.js';

describe('Validadores puros de contratos WebSocket', () => {
  it('verifica el límite de tamaño de frame en bytes (16 KB)', () => {
    expect(esTamanoMensajeValido(0)).toBe(true);
    expect(esTamanoMensajeValido(MAX_BYTES_MENSAJE)).toBe(true);
    expect(esTamanoMensajeValido(MAX_BYTES_MENSAJE + 1)).toBe(false);
    expect(esTamanoMensajeValido(-1)).toBe(false);
  });

  it('normaliza y valida códigos de sala correctamente', () => {
    expect(normalizarCodigoSala('  arq-4k9b ')).toBe('ARQ-4K9B');
    expect(validarCodigoSala('  arq-4k9b ')).toEqual({ ok: true, valor: 'ARQ-4K9B' });

    const muyCorto = validarCodigoSala('AB');
    const conEspacios = validarCodigoSala('SALA 123');
    const muyLargo = validarCodigoSala('ABCDEFGHIJKLM');

    expect(muyCorto.ok).toBe(false);
    expect(conEspacios.ok).toBe(false);
    expect(muyLargo.ok).toBe(false);
    if (!muyCorto.ok) expect(muyCorto.error.codigo).toBe('MENSAJE_INVALIDO');
  });

  it('acepta sala:crear saneando nombreUsuario y normalizando codigoSala opcional', () => {
    const res = validarMensajeCliente({
      tipo: 'sala:crear',
      idOperacion: 'op-1',
      nombreUsuario: '  Ana  ',
      codigoSala: ' arq-4k9b ',
    });

    expect(res).toEqual({
      ok: true,
      valor: {
        tipo: 'sala:crear',
        idOperacion: 'op-1',
        nombreUsuario: 'Ana',
        codigoSala: 'ARQ-4K9B',
      },
    });
  });

  it('acepta sala:unirse, sala:salir y sala:sincronizar válidos', () => {
    const unirse = validarMensajeCliente({
      tipo: 'sala:unirse',
      idOperacion: 'op-2',
      codigoSala: 'arq-1234',
      nombreUsuario: 'Beto',
      idUsuarioAnterior: 'usr-99',
    });
    const salir = validarMensajeCliente({
      tipo: 'sala:salir',
      idOperacion: 'op-3',
      codigoSala: 'ARQ-1234',
    });
    const sincronizar = validarMensajeCliente({
      tipo: 'sala:sincronizar',
      idOperacion: 'op-4',
      codigoSala: 'ARQ-1234',
    });

    expect(unirse.ok).toBe(true);
    expect(salir.ok).toBe(true);
    expect(sincronizar.ok).toBe(true);
  });

  it('acepta comandos de nodo válidos (crear, mover, actualizar, eliminar)', () => {
    const crear = validarMensajeCliente({
      tipo: 'nodo:crear',
      idOperacion: 'op-10',
      codigoSala: 'arq-4k9b',
      tipoNodo: 'servicio',
      titulo: '  Auth Service  ',
      descripcion: '  Emite JWT  ',
      posicion: { x: 420, y: 240 },
    });
    const mover = validarMensajeCliente({
      tipo: 'nodo:mover',
      idOperacion: 'op-11',
      codigoSala: 'ARQ-4K9B',
      idNodo: 'nodo-1',
      posicion: { x: 610, y: 280 },
      versionEsperada: 1,
    });
    const actualizar = validarMensajeCliente({
      tipo: 'nodo:actualizar',
      idOperacion: 'op-12',
      codigoSala: 'ARQ-4K9B',
      idNodo: 'nodo-1',
      titulo: 'Auth API',
      versionEsperada: 2,
    });
    const eliminar = validarMensajeCliente({
      tipo: 'nodo:eliminar',
      idOperacion: 'op-13',
      codigoSala: 'ARQ-4K9B',
      idNodo: 'nodo-1',
      versionEsperada: 3,
    });

    expect(crear).toEqual({
      ok: true,
      valor: {
        tipo: 'nodo:crear',
        idOperacion: 'op-10',
        codigoSala: 'ARQ-4K9B',
        tipoNodo: 'servicio',
        titulo: 'Auth Service',
        descripcion: 'Emite JWT',
        posicion: { x: 420, y: 240 },
      },
    });
    expect(mover.ok).toBe(true);
    expect(actualizar.ok).toBe(true);
    expect(eliminar.ok).toBe(true);
  });

  it('acepta comandos de conexión, cursor y latido válidos', () => {
    const crearConexion = validarMensajeCliente({
      tipo: 'conexion:crear',
      idOperacion: 'op-20',
      codigoSala: 'ARQ-4K9B',
      idOrigen: 'nodo-1',
      idDestino: 'nodo-2',
      etiqueta: ' HTTP ',
    });
    const eliminarConexion = validarMensajeCliente({
      tipo: 'conexion:eliminar',
      idOperacion: 'op-21',
      codigoSala: 'ARQ-4K9B',
      idConexion: 'con-1',
      versionEsperada: 1,
    });
    const cursor = validarMensajeCliente({
      tipo: 'cursor:mover',
      codigoSala: 'arq-4k9b',
      posicion: { x: 100, y: 200 },
    });
    const ping = validarMensajeCliente({
      tipo: 'latido:ping',
      marcaTiempoCliente: 1700000000000,
    });

    expect(crearConexion.ok).toBe(true);
    if (crearConexion.ok && crearConexion.valor.tipo === 'conexion:crear') {
      expect(crearConexion.valor.etiqueta).toBe('HTTP');
    }
    expect(eliminarConexion.ok).toBe(true);
    expect(cursor.ok).toBe(true);
    expect(ping.ok).toBe(true);
  });

  it('rechaza entradas no objeto, sin tipo o con tipo desconocido', () => {
    const casos = [null, undefined, 'texto', 123, [], {}, { tipo: 'evento:desconocido' }];
    for (const caso of casos) {
      const res = validarMensajeCliente(caso);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.codigo).toBe('MENSAJE_INVALIDO');
    }
  });

  it('rechaza coordenadas NaN, Infinity o tipos inválidos en posicion', () => {
    const conNaN = validarMensajeCliente({
      tipo: 'cursor:mover',
      codigoSala: 'ARQ-4K9B',
      posicion: { x: Number.NaN, y: 10 },
    });
    const conInfinito = validarMensajeCliente({
      tipo: 'cursor:mover',
      codigoSala: 'ARQ-4K9B',
      posicion: { x: 10, y: Number.POSITIVE_INFINITY },
    });
    const conTexto = validarMensajeCliente({
      tipo: 'cursor:mover',
      codigoSala: 'ARQ-4K9B',
      posicion: { x: '10', y: 20 },
    });

    expect(conNaN.ok).toBe(false);
    expect(conInfinito.ok).toBe(false);
    expect(conTexto.ok).toBe(false);
  });

  it('rechaza textos vacíos o que exceden longitudes máximas', () => {
    const tituloVacio = validarMensajeCliente({
      tipo: 'nodo:crear',
      idOperacion: 'op-30',
      codigoSala: 'ARQ-4K9B',
      tipoNodo: 'servicio',
      titulo: '   ',
      posicion: { x: 0, y: 0 },
    });
    const tituloLargo = validarMensajeCliente({
      tipo: 'nodo:crear',
      idOperacion: 'op-31',
      codigoSala: 'ARQ-4K9B',
      tipoNodo: 'servicio',
      titulo: 'A'.repeat(MAX_LONGITUD_TITULO + 1),
      posicion: { x: 0, y: 0 },
    });
    const descripcionLarga = validarMensajeCliente({
      tipo: 'nodo:crear',
      idOperacion: 'op-32',
      codigoSala: 'ARQ-4K9B',
      tipoNodo: 'servicio',
      titulo: 'Servicio',
      descripcion: 'D'.repeat(MAX_LONGITUD_DESCRIPCION + 1),
      posicion: { x: 0, y: 0 },
    });
    const nombreLargo = validarMensajeCliente({
      tipo: 'sala:crear',
      idOperacion: 'op-33',
      nombreUsuario: 'N'.repeat(MAX_LONGITUD_NOMBRE_USUARIO + 1),
    });

    for (const res of [tituloVacio, tituloLargo, descripcionLarga, nombreLargo]) {
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.codigo).toBe('MENSAJE_INVALIDO');
    }
  });

  it('rechaza versionEsperada menor o igual a 0, decimal o tipoNodo inválido', () => {
    const versionCero = validarMensajeCliente({
      tipo: 'nodo:mover',
      idOperacion: 'op-40',
      codigoSala: 'ARQ-4K9B',
      idNodo: 'n1',
      posicion: { x: 1, y: 2 },
      versionEsperada: 0,
    });
    const versionDecimal = validarMensajeCliente({
      tipo: 'nodo:eliminar',
      idOperacion: 'op-41',
      codigoSala: 'ARQ-4K9B',
      idNodo: 'n1',
      versionEsperada: 1.5,
    });
    const tipoInvalido = validarMensajeCliente({
      tipo: 'nodo:crear',
      idOperacion: 'op-42',
      codigoSala: 'ARQ-4K9B',
      tipoNodo: 'servidorMagico',
      titulo: 'X',
      posicion: { x: 1, y: 2 },
    });
    const actualizarSinCampos = validarMensajeCliente({
      tipo: 'nodo:actualizar',
      idOperacion: 'op-43',
      codigoSala: 'ARQ-4K9B',
      idNodo: 'n1',
      versionEsperada: 1,
    });

    for (const res of [versionCero, versionDecimal, tipoInvalido, actualizarSinCampos]) {
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.codigo).toBe('MENSAJE_INVALIDO');
    }
  });
});
