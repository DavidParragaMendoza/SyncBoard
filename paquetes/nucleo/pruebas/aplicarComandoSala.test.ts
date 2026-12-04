import { describe, expect, it } from 'vitest';
import {
  MAX_CONEXIONES_POR_SALA,
  MAX_ENTRADAS_HISTORIAL,
  MAX_NODOS_POR_SALA,
  PALETA_COLORES_USUARIO,
  type ComandoSala,
  type ContextoEjecucion,
  type EstadoSala,
} from '@syncboard/compartido';
import {
  aplicarComandoSala,
  crearEstadoSalaInicial,
  reducirComandos,
} from '../src/index.js';
import { congelarProfundamente } from './congelarProfundamente.js';

const contextoBase = (
  indice: number,
  idElementoGenerado?: string,
): ContextoEjecucion => ({
  marcaTiempo: 1_700_000_000_000 + indice * 1_000,
  idEvento: `evt-${indice}`,
  ...(idElementoGenerado !== undefined ? { idElementoGenerado } : {}),
});

const crearSalaConDosUsuarios = (): EstadoSala => {
  const resCrear = aplicarComandoSala(
    undefined,
    {
      tipo: 'sala:crear',
      idOperacion: 'op-crear',
      codigoSala: 'ARQ-4K9B',
      idUsuario: 'usr-ana',
      nombreUsuario: 'Ana',
    },
    contextoBase(1),
  );
  if (!resCrear.ok) throw new Error('Falló creación inicial de sala en fixture');

  const resUnir = aplicarComandoSala(
    congelarProfundamente(resCrear.valor.nuevoEstado),
    {
      tipo: 'sala:unirse',
      idOperacion: 'op-unir',
      codigoSala: 'ARQ-4K9B',
      idUsuario: 'usr-beto',
      nombreUsuario: 'Beto',
    },
    contextoBase(2),
  );
  if (!resUnir.ok) throw new Error('Falló unión de usuario en fixture');

  return congelarProfundamente(resUnir.valor.nuevoEstado);
};

describe('Functional Core — aplicarComandoSala', () => {
  it('es 100% determinista al ejecutar la misma secuencia con reducirComandos', () => {
    const pasos: ReadonlyArray<{
      readonly comando: ComandoSala;
      readonly contexto: ContextoEjecucion;
    }> = [
      {
        comando: {
          tipo: 'sala:crear',
          idOperacion: 'op-1',
          codigoSala: 'ARQ-1000',
          idUsuario: 'usr-ana',
          nombreUsuario: 'Ana',
        },
        contexto: contextoBase(1),
      },
      {
        comando: {
          tipo: 'nodo:crear',
          idOperacion: 'op-2',
          codigoSala: 'ARQ-1000',
          idUsuario: 'usr-ana',
          tipoNodo: 'servicio',
          titulo: 'Auth Service',
          descripcion: 'JWT',
          posicion: { x: 100, y: 200 },
        },
        contexto: contextoBase(2, 'nodo-1'),
      },
      {
        comando: {
          tipo: 'nodo:mover',
          idOperacion: 'op-3',
          codigoSala: 'ARQ-1000',
          idUsuario: 'usr-ana',
          idNodo: 'nodo-1',
          posicion: { x: 350, y: 400 },
          versionEsperada: 1,
        },
        contexto: contextoBase(3),
      },
    ];

    const corrida1 = reducirComandos(undefined, pasos);
    const corrida2 = reducirComandos(undefined, pasos);

    expect(corrida1.ok).toBe(true);
    expect(corrida1).toEqual(corrida2);
  });

  it('crea estado inicial vacío con crearEstadoSalaInicial', () => {
    const inicial = crearEstadoSalaInicial('ARQ-0001', 1_700_000_000_000);
    expect(inicial).toEqual({
      codigoSala: 'ARQ-0001',
      versionSala: 0,
      creadaEn: 1_700_000_000_000,
      nodos: {},
      conexiones: {},
      usuarios: {},
      historial: [],
    });
  });

  it('crea sala, une usuarios con color determinístico y procesa salida/desconexión', () => {
    const estado = crearSalaConDosUsuarios();

    expect(estado.versionSala).toBe(2);
    expect(Object.keys(estado.usuarios)).toEqual(['usr-ana', 'usr-beto']);
    expect(PALETA_COLORES_USUARIO).toContain(estado.usuarios['usr-ana']?.color);
    expect(PALETA_COLORES_USUARIO).toContain(estado.usuarios['usr-beto']?.color);
    expect(estado.historial).toHaveLength(2);
    expect(estado.historial[0]?.accion).toBe('salaCreada');
    expect(estado.historial[1]?.accion).toBe('usuarioUnido');

    const resSalir = aplicarComandoSala(
      estado,
      {
        tipo: 'sala:salir',
        idOperacion: 'op-salir',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-beto',
      },
      contextoBase(3),
    );
    expect(resSalir.ok).toBe(true);
    if (resSalir.ok) {
      expect(resSalir.valor.idOperacion).toBe('op-salir');
      expect(resSalir.valor.evento).toEqual({
        tipo: 'usuarioSalio',
        idUsuario: 'usr-beto',
        nombreUsuario: 'Beto',
      });
      expect(resSalir.valor.nuevoEstado.usuarios['usr-beto']).toBeUndefined();
      expect(resSalir.valor.nuevoEstado.versionSala).toBe(3);

      const resDesconexion = aplicarComandoSala(
        congelarProfundamente(resSalir.valor.nuevoEstado),
        {
          tipo: 'usuario:desconectado',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
        },
        contextoBase(4),
      );
      expect(resDesconexion.ok).toBe(true);
      if (resDesconexion.ok) {
        expect(resDesconexion.valor.idOperacion).toBeUndefined();
        expect(Object.keys(resDesconexion.valor.nuevoEstado.usuarios)).toEqual([]);
      }
    }
  });

  it('rechaza sala duplicada, sala inexistente y usuario no miembro', () => {
    const estado = crearSalaConDosUsuarios();

    const duplicada = aplicarComandoSala(
      estado,
      {
        tipo: 'sala:crear',
        idOperacion: 'op-dup',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-otro',
        nombreUsuario: 'Otro',
      },
      contextoBase(10),
    );
    expect(duplicada.ok).toBe(false);
    if (!duplicada.ok) expect(duplicada.error.codigo).toBe('SALA_YA_EXISTE');

    const inexistente = aplicarComandoSala(
      undefined,
      {
        tipo: 'sala:unirse',
        idOperacion: 'op-no',
        codigoSala: 'ARQ-9999',
        idUsuario: 'usr-ana',
        nombreUsuario: 'Ana',
      },
      contextoBase(11),
    );
    expect(inexistente.ok).toBe(false);
    if (!inexistente.ok) expect(inexistente.error.codigo).toBe('SALA_NO_ENCONTRADA');

    const noMiembro = aplicarComandoSala(
      estado,
      {
        tipo: 'nodo:crear',
        idOperacion: 'op-intruso',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-intruso',
        tipoNodo: 'servicio',
        titulo: 'Intruso',
        descripcion: '',
        posicion: { x: 0, y: 0 },
      },
      contextoBase(12, 'nodo-x'),
    );
    expect(noMiembro.ok).toBe(false);
    if (!noMiembro.ok) expect(noMiembro.error.codigo).toBe('USUARIO_NO_EN_SALA');
  });

  it('ejecuta ciclo de vida de nodo (crear -> mover -> actualizar) preservando inmutabilidad estricta', () => {
    const estado0 = crearSalaConDosUsuarios();

    const resCrear = aplicarComandoSala(
      estado0,
      {
        tipo: 'nodo:crear',
        idOperacion: 'op-c',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        tipoNodo: 'apiGateway',
        titulo: 'Gateway',
        descripcion: 'Entrada HTTP',
        posicion: { x: 100, y: 120 },
      },
      contextoBase(3, 'nodo-1'),
    );
    expect(resCrear.ok).toBe(true);
    if (!resCrear.ok) return;

    const estado1 = congelarProfundamente(resCrear.valor.nuevoEstado);
    expect(estado1.nodos['nodo-1']?.version).toBe(1);

    const resMover = aplicarComandoSala(
      estado1,
      {
        tipo: 'nodo:mover',
        idOperacion: 'op-m',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-beto',
        idNodo: 'nodo-1',
        posicion: { x: 420, y: 260 },
        versionEsperada: 1,
      },
      contextoBase(4),
    );
    expect(resMover.ok).toBe(true);
    if (!resMover.ok) return;

    const estado2 = congelarProfundamente(resMover.valor.nuevoEstado);
    expect(estado2.nodos['nodo-1']?.version).toBe(2);
    expect(estado2.nodos['nodo-1']?.posicion).toEqual({ x: 420, y: 260 });
    expect(estado1.nodos['nodo-1']?.posicion).toEqual({ x: 100, y: 120 });

    const resActualizar = aplicarComandoSala(
      estado2,
      {
        tipo: 'nodo:actualizar',
        idOperacion: 'op-a',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idNodo: 'nodo-1',
        titulo: 'API Gateway Principal',
        tipoNodo: 'servicio',
        versionEsperada: 2,
      },
      contextoBase(5),
    );
    expect(resActualizar.ok).toBe(true);
    if (!resActualizar.ok) return;

    const nodoFinal = resActualizar.valor.nuevoEstado.nodos['nodo-1'];
    expect(nodoFinal?.version).toBe(3);
    expect(nodoFinal?.titulo).toBe('API Gateway Principal');
    expect(nodoFinal?.descripcion).toBe('Entrada HTTP');
    expect(nodoFinal?.tipo).toBe('servicio');
  });

  it('detecta CONFLICTO_VERSION y devuelve nodoVigente sin alterar el estado', () => {
    const estado0 = crearSalaConDosUsuarios();
    const resCrear = aplicarComandoSala(
      estado0,
      {
        tipo: 'nodo:crear',
        idOperacion: 'op-1',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        tipoNodo: 'servicio',
        titulo: 'Auth Service',
        descripcion: '',
        posicion: { x: 50, y: 50 },
      },
      contextoBase(3, 'nodo-auth'),
    );
    if (!resCrear.ok) throw new Error('fixture');

    const resAnaMueve = aplicarComandoSala(
      congelarProfundamente(resCrear.valor.nuevoEstado),
      {
        tipo: 'nodo:mover',
        idOperacion: 'op-2',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idNodo: 'nodo-auth',
        posicion: { x: 300, y: 200 },
        versionEsperada: 1,
      },
      contextoBase(4),
    );
    if (!resAnaMueve.ok) throw new Error('fixture');

    const estadoV2 = congelarProfundamente(resAnaMueve.valor.nuevoEstado);

    const resBetoObsoleto = aplicarComandoSala(
      estadoV2,
      {
        tipo: 'nodo:mover',
        idOperacion: 'op-3',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-beto',
        idNodo: 'nodo-auth',
        posicion: { x: 500, y: 400 },
        versionEsperada: 1,
      },
      contextoBase(5),
    );

    expect(resBetoObsoleto.ok).toBe(false);
    if (!resBetoObsoleto.ok) {
      expect(resBetoObsoleto.error.codigo).toBe('CONFLICTO_VERSION');
      if (resBetoObsoleto.error.codigo === 'CONFLICTO_VERSION') {
        expect(resBetoObsoleto.error.tipoElemento).toBe('nodo');
        expect(resBetoObsoleto.error.idElemento).toBe('nodo-auth');
        expect(resBetoObsoleto.error.versionEsperada).toBe(1);
        expect(resBetoObsoleto.error.versionVigente).toBe(2);
        expect(resBetoObsoleto.error.nodoVigente).toEqual(estadoV2.nodos['nodo-auth']);
      }
    }
  });

  it('ejecuta borrado en cascada puro de conexiones al eliminar un nodo y rechaza edición posterior', () => {
    const pasos: ReadonlyArray<{
      readonly comando: ComandoSala;
      readonly contexto: ContextoEjecucion;
    }> = [
      {
        comando: {
          tipo: 'nodo:crear',
          idOperacion: 'c1',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          tipoNodo: 'servicio',
          titulo: 'N1',
          descripcion: '',
          posicion: { x: 10, y: 10 },
        },
        contexto: contextoBase(3, 'N1'),
      },
      {
        comando: {
          tipo: 'nodo:crear',
          idOperacion: 'c2',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          tipoNodo: 'baseDatos',
          titulo: 'N2',
          descripcion: '',
          posicion: { x: 200, y: 10 },
        },
        contexto: contextoBase(4, 'N2'),
      },
      {
        comando: {
          tipo: 'nodo:crear',
          idOperacion: 'c3',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          tipoNodo: 'cola',
          titulo: 'N3',
          descripcion: '',
          posicion: { x: 100, y: 200 },
        },
        contexto: contextoBase(5, 'N3'),
      },
      {
        comando: {
          tipo: 'conexion:crear',
          idOperacion: 'e1',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          idOrigen: 'N1',
          idDestino: 'N2',
          etiqueta: 'SQL',
        },
        contexto: contextoBase(6, 'C12'),
      },
      {
        comando: {
          tipo: 'conexion:crear',
          idOperacion: 'e2',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          idOrigen: 'N3',
          idDestino: 'N1',
          etiqueta: 'AMQP',
        },
        contexto: contextoBase(7, 'C31'),
      },
      {
        comando: {
          tipo: 'conexion:crear',
          idOperacion: 'e3',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          idOrigen: 'N2',
          idDestino: 'N3',
          etiqueta: 'CDC',
        },
        contexto: contextoBase(8, 'C23'),
      },
    ];

    const armado = reducirComandos(crearSalaConDosUsuarios(), pasos);
    expect(armado.ok).toBe(true);
    if (!armado.ok || !armado.valor.estadoFinal) return;

    const estadoCongelado = congelarProfundamente(armado.valor.estadoFinal);
    const resEliminar = aplicarComandoSala(
      estadoCongelado,
      {
        tipo: 'nodo:eliminar',
        idOperacion: 'del-n1',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idNodo: 'N1',
        versionEsperada: 1,
      },
      contextoBase(9),
    );

    expect(resEliminar.ok).toBe(true);
    if (!resEliminar.ok) return;

    expect(resEliminar.valor.nuevoEstado.nodos['N1']).toBeUndefined();
    expect(Object.keys(resEliminar.valor.nuevoEstado.conexiones)).toEqual(['C23']);
    expect(resEliminar.valor.evento).toEqual({
      tipo: 'nodoEliminado',
      idNodo: 'N1',
      idsConexionesEliminadas: ['C12', 'C31'],
    });

    const editarEliminado = aplicarComandoSala(
      congelarProfundamente(resEliminar.valor.nuevoEstado),
      {
        tipo: 'nodo:mover',
        idOperacion: 'mv-eliminado',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-beto',
        idNodo: 'N1',
        posicion: { x: 99, y: 99 },
        versionEsperada: 1,
      },
      contextoBase(10),
    );
    expect(editarEliminado.ok).toBe(false);
    if (!editarEliminado.ok) {
      expect(editarEliminado.error.codigo).toBe('ELEMENTO_NO_ENCONTRADO');
    }
  });

  it('valida integridad referencial de conexiones y permite eliminar conexión con control de versión', () => {
    const pasos: ReadonlyArray<{
      readonly comando: ComandoSala;
      readonly contexto: ContextoEjecucion;
    }> = [
      {
        comando: {
          tipo: 'nodo:crear',
          idOperacion: 'n1',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          tipoNodo: 'servicio',
          titulo: 'A',
          descripcion: '',
          posicion: { x: 0, y: 0 },
        },
        contexto: contextoBase(3, 'A'),
      },
      {
        comando: {
          tipo: 'nodo:crear',
          idOperacion: 'n2',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          tipoNodo: 'baseDatos',
          titulo: 'B',
          descripcion: '',
          posicion: { x: 100, y: 0 },
        },
        contexto: contextoBase(4, 'B'),
      },
      {
        comando: {
          tipo: 'conexion:crear',
          idOperacion: 'c1',
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          idOrigen: 'A',
          idDestino: 'B',
          etiqueta: 'HTTP',
        },
        contexto: contextoBase(5, 'CON-1'),
      },
    ];

    const armado = reducirComandos(crearSalaConDosUsuarios(), pasos);
    if (!armado.ok || !armado.valor.estadoFinal) throw new Error('fixture');
    const estado = congelarProfundamente(armado.valor.estadoFinal);

    const autoConexion = aplicarComandoSala(
      estado,
      {
        tipo: 'conexion:crear',
        idOperacion: 'auto',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idOrigen: 'A',
        idDestino: 'A',
        etiqueta: '',
      },
      contextoBase(6, 'CON-AUTO'),
    );
    const nodoInexistente = aplicarComandoSala(
      estado,
      {
        tipo: 'conexion:crear',
        idOperacion: 'inex',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idOrigen: 'A',
        idDestino: 'Z',
        etiqueta: '',
      },
      contextoBase(7, 'CON-Z'),
    );
    const duplicada = aplicarComandoSala(
      estado,
      {
        tipo: 'conexion:crear',
        idOperacion: 'dup',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idOrigen: 'A',
        idDestino: 'B',
        etiqueta: 'gRPC',
      },
      contextoBase(8, 'CON-DUP'),
    );

    for (const falloEsperado of [autoConexion, nodoInexistente, duplicada]) {
      expect(falloEsperado.ok).toBe(false);
      if (!falloEsperado.ok) {
        expect(falloEsperado.error.codigo).toBe('CONEXION_INVALIDA');
      }
    }

    const conflictoEliminar = aplicarComandoSala(
      estado,
      {
        tipo: 'conexion:eliminar',
        idOperacion: 'del-conf',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idConexion: 'CON-1',
        versionEsperada: 99,
      },
      contextoBase(9),
    );
    expect(conflictoEliminar.ok).toBe(false);
    if (!conflictoEliminar.ok) {
      expect(conflictoEliminar.error.codigo).toBe('CONFLICTO_VERSION');
    }

    const eliminarOk = aplicarComandoSala(
      estado,
      {
        tipo: 'conexion:eliminar',
        idOperacion: 'del-ok',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idConexion: 'CON-1',
        versionEsperada: 1,
      },
      contextoBase(10),
    );
    expect(eliminarOk.ok).toBe(true);
    if (eliminarOk.ok) {
      expect(eliminarOk.valor.nuevoEstado.conexiones['CON-1']).toBeUndefined();
    }
  });

  it('respeta MAX_NODOS_POR_SALA, MAX_CONEXIONES_POR_SALA e historial acotado a MAX_ENTRADAS_HISTORIAL', () => {
    const base = crearSalaConDosUsuarios();
    const pasosNodos = Array.from({ length: MAX_NODOS_POR_SALA }, (_, i) => ({
      comando: {
        tipo: 'nodo:crear' as const,
        idOperacion: `op-n-${i}`,
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        tipoNodo: 'servicio' as const,
        titulo: `Servicio ${i}`,
        descripcion: '',
        posicion: { x: i * 10, y: 0 },
      },
      contexto: contextoBase(10 + i, `nodo-${i}`),
    }));

    const lleno = reducirComandos(base, pasosNodos);
    expect(lleno.ok).toBe(true);
    if (!lleno.ok || !lleno.valor.estadoFinal) return;

    const estadoLleno = congelarProfundamente(lleno.valor.estadoFinal);
    expect(Object.keys(estadoLleno.nodos)).toHaveLength(MAX_NODOS_POR_SALA);
    expect(estadoLleno.historial).toHaveLength(MAX_ENTRADAS_HISTORIAL);
    expect(estadoLleno.historial[estadoLleno.historial.length - 1]?.idEvento).toBe(
      `evt-${10 + MAX_NODOS_POR_SALA - 1}`,
    );

    const excesoNodos = aplicarComandoSala(
      estadoLleno,
      {
        tipo: 'nodo:crear',
        idOperacion: 'op-exceso',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        tipoNodo: 'servicio',
        titulo: 'Uno de más',
        descripcion: '',
        posicion: { x: 0, y: 0 },
      },
      contextoBase(500, 'nodo-extra'),
    );
    expect(excesoNodos.ok).toBe(false);
    if (!excesoNodos.ok) expect(excesoNodos.error.codigo).toBe('LIMITE_EXCEDIDO');

    const pasosConexiones = Array.from({ length: MAX_CONEXIONES_POR_SALA }, (_, i) => {
      const origen = Math.floor(i / 4);
      const destino = origen + 1 + (i % 4);
      return {
        comando: {
          tipo: 'conexion:crear' as const,
          idOperacion: `op-c-${i}`,
          codigoSala: 'ARQ-4K9B',
          idUsuario: 'usr-ana',
          idOrigen: `nodo-${origen}`,
          idDestino: `nodo-${destino}`,
          etiqueta: '',
        },
        contexto: contextoBase(600 + i, `con-${i}`),
      };
    });

    const llenoConexiones = reducirComandos(estadoLleno, pasosConexiones);
    expect(llenoConexiones.ok).toBe(true);
    if (!llenoConexiones.ok || !llenoConexiones.valor.estadoFinal) return;

    const excesoConexiones = aplicarComandoSala(
      congelarProfundamente(llenoConexiones.valor.estadoFinal),
      {
        tipo: 'conexion:crear',
        idOperacion: 'op-c-extra',
        codigoSala: 'ARQ-4K9B',
        idUsuario: 'usr-ana',
        idOrigen: 'nodo-198',
        idDestino: 'nodo-199',
        etiqueta: '',
      },
      contextoBase(1500, 'con-extra'),
    );
    expect(excesoConexiones.ok).toBe(false);
    if (!excesoConexiones.ok) {
      expect(excesoConexiones.error.codigo).toBe('LIMITE_EXCEDIDO');
    }
  });
});
