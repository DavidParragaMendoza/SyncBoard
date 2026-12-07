import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ConexionArquitectura,
  EstadoSala,
  MetricasSala,
  NodoArquitectura,
  Posicion,
  TipoNodo,
} from '@syncboard/compartido';
import {
  construirUrlWebSocketActual,
  crearClienteTiempoReal,
  type ClienteTiempoReal,
  type EstadoConexion,
  type ResultadoEnvio,
} from './red/clienteTiempoReal.js';
import {
  METADATOS_TIPO_NODO,
  aplicarEventoEnProyeccion,
  reconciliarElementoVigente,
  type AlertaUi,
  type CursorRemotoVista,
} from './estado/proyectorSala.js';
import { PantallaIngreso } from './componentes/PantallaIngreso.js';
import {
  BarraSuperior,
  type PanelMovilActivo,
} from './componentes/BarraSuperior.js';
import { BarraHerramientas } from './componentes/BarraHerramientas.js';
import {
  ALTO_LIENZO,
  ALTO_NODO,
  ANCHO_LIENZO,
  ANCHO_NODO,
  LienzoArquitectura,
} from './componentes/LienzoArquitectura.js';
import { PanelLateral } from './componentes/PanelLateral.js';
import { ContenedorAlertas } from './componentes/ContenedorAlertas.js';

interface SesionActiva {
  readonly codigoSala: string;
  readonly nombreUsuario: string;
  readonly idUsuario: string;
}

const nuevoIdOperacion = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `op-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function App() {
  const [estadoConexion, setEstadoConexion] =
    useState<EstadoConexion>('conectando');
  const [estadoSala, setEstadoSala] = useState<EstadoSala | null>(null);
  const [idUsuarioPropio, setIdUsuarioPropio] = useState<string | null>(null);
  const [cursoresRemotos, setCursoresRemotos] = useState<
    Readonly<Record<string, CursorRemotoVista>>
  >({});
  const [metricas, setMetricas] = useState<MetricasSala | null>(null);
  const [alertas, setAlertas] = useState<readonly AlertaUi[]>([]);
  const [cargandoIngreso, setCargandoIngreso] = useState(false);
  const [errorIngreso, setErrorIngreso] = useState<string | null>(null);
  const [modoConectar, setModoConectar] = useState(false);
  const [idOrigenPendiente, setIdOrigenPendiente] = useState<string | null>(
    null,
  );
  const [etiquetaConexion, setEtiquetaConexion] = useState('HTTP');
  const [panelAbierto, setPanelAbierto] =
    useState<PanelMovilActivo>('ninguno');

  const refCliente = useRef<ClienteTiempoReal | null>(null);
  const refSesionActiva = useRef<SesionActiva | null>(null);
  const refContadorNodos = useRef(1);
  const refContenedorLienzo = useRef<HTMLElement | null>(null);

  const agregarAlerta = useCallback(
    (nivel: AlertaUi['nivel'], texto: string) => {
      const id = nuevoIdOperacion();
      setAlertas((previas) => [...previas.slice(-3), { id, nivel, texto }]);
      window.setTimeout(() => {
        setAlertas((previas) => previas.filter((a) => a.id !== id));
      }, 5_000);
    },
    [],
  );

  const manejarErrorEnvio = useCallback(
    (resultado: Extract<ResultadoEnvio, { ok: false }>) => {
      if (resultado.errorDominio?.codigo === 'CONFLICTO_VERSION') {
        setEstadoSala((previo) =>
          previo
            ? reconciliarElementoVigente(previo, resultado.errorDominio!)
            : previo,
        );
        agregarAlerta('advertencia', `⚠ ${resultado.mensaje}`);
        return;
      }
      if (resultado.codigo === 'TIMEOUT_CONFIRMACION') {
        agregarAlerta('error', `⏱ ${resultado.mensaje}`);
        const sesion = refSesionActiva.current;
        if (sesion && refCliente.current) {
          void refCliente.current.enviarConConfirmacion({
            tipo: 'sala:sincronizar',
            idOperacion: nuevoIdOperacion(),
            codigoSala: sesion.codigoSala,
          });
        }
        return;
      }
      agregarAlerta('error', resultado.mensaje);
    },
    [agregarAlerta],
  );

  useEffect(() => {
    const manejarTecla = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setPanelAbierto('ninguno');
      }
    };
    window.addEventListener('keydown', manejarTecla);
    return () => window.removeEventListener('keydown', manejarTecla);
  }, []);

  useEffect(() => {
    const cliente = crearClienteTiempoReal({
      url: construirUrlWebSocketActual(),
      tiempoThrottleCursorMs: 16,
      alReconectar: () => {
        const sesion = refSesionActiva.current;
        if (!sesion) return;
        agregarAlerta(
          'info',
          `Reconectado. Recuperando estado vigente de ${sesion.codigoSala}...`,
        );
        void cliente
          .enviarConConfirmacion({
            tipo: 'sala:unirse',
            idOperacion: nuevoIdOperacion(),
            codigoSala: sesion.codigoSala,
            nombreUsuario: sesion.nombreUsuario,
            idUsuarioAnterior: sesion.idUsuario,
          })
          .then((res) => {
            if (!res.ok) {
              agregarAlerta('error', res.mensaje);
            }
          });
      },
    });
    refCliente.current = cliente;

    const subEstado = cliente.estadoConexion$.subscribe(setEstadoConexion);
    const subMensajes = cliente.mensajesServidor$.subscribe((mensaje) => {
      switch (mensaje.tipo) {
        case 'sala:estado':
          setEstadoSala(mensaje.estado);
          setIdUsuarioPropio(mensaje.idUsuarioPropio);
          setCursoresRemotos({});
          break;
        case 'operacion:confirmada':
        case 'sala:evento':
          setEstadoSala((previo) =>
            previo && previo.codigoSala === mensaje.codigoSala
              ? aplicarEventoEnProyeccion(
                  previo,
                  mensaje.versionSala,
                  mensaje.evento,
                  mensaje.entradaHistorial,
                )
              : previo,
          );
          break;
        case 'cursor:actualizado':
          setCursoresRemotos((previos) => ({
            ...previos,
            [mensaje.idUsuario]: {
              idUsuario: mensaje.idUsuario,
              nombreUsuario: mensaje.nombreUsuario,
              color: mensaje.color,
              posicion: mensaje.posicion,
              marcaTiempo: mensaje.marcaTiempo,
            },
          }));
          break;
        case 'cursor:ocultado':
          setCursoresRemotos((previos) =>
            Object.fromEntries(
              Object.entries(previos).filter(([id]) => id !== mensaje.idUsuario),
            ),
          );
          break;
        case 'metricas:actualizadas':
          setMetricas(mensaje.metricas);
          break;
      }
    });

    void cliente.conectar().catch(() => {
      // El adaptador gestiona la reconexión automática
    });

    return () => {
      subEstado.unsubscribe();
      subMensajes.unsubscribe();
      cliente.desconectar();
      refCliente.current = null;
    };
  }, [agregarAlerta]);

  const alAlternarPanel = (
    panel: Exclude<PanelMovilActivo, 'ninguno'>,
  ) => {
    setPanelAbierto((actual) => (actual === panel ? 'ninguno' : panel));
  };

  const alCrearSala = async (nombreUsuario: string, codigoSala?: string) => {
    const cliente = refCliente.current;
    if (!cliente) return;
    setCargandoIngreso(true);
    setErrorIngreso(null);

    const res = await cliente.enviarConConfirmacion({
      tipo: 'sala:crear',
      idOperacion: nuevoIdOperacion(),
      nombreUsuario,
      ...(codigoSala ? { codigoSala } : {}),
    });
    setCargandoIngreso(false);

    if (!res.ok) {
      setErrorIngreso(res.mensaje);
      return;
    }
    if (res.respuesta.tipo === 'sala:estado') {
      refSesionActiva.current = {
        codigoSala: res.respuesta.estado.codigoSala,
        nombreUsuario,
        idUsuario: res.respuesta.idUsuarioPropio,
      };
    }
  };

  const alUnirseSala = async (nombreUsuario: string, codigoSala: string) => {
    const cliente = refCliente.current;
    if (!cliente) return;
    setCargandoIngreso(true);
    setErrorIngreso(null);

    const res = await cliente.enviarConConfirmacion({
      tipo: 'sala:unirse',
      idOperacion: nuevoIdOperacion(),
      codigoSala,
      nombreUsuario,
    });
    setCargandoIngreso(false);

    if (!res.ok) {
      setErrorIngreso(res.mensaje);
      return;
    }
    if (res.respuesta.tipo === 'sala:estado') {
      refSesionActiva.current = {
        codigoSala: res.respuesta.estado.codigoSala,
        nombreUsuario,
        idUsuario: res.respuesta.idUsuarioPropio,
      };
    }
  };

  const alSalir = async () => {
    const cliente = refCliente.current;
    if (cliente && estadoSala) {
      await cliente.enviarConConfirmacion({
        tipo: 'sala:salir',
        idOperacion: nuevoIdOperacion(),
        codigoSala: estadoSala.codigoSala,
      });
    }
    refSesionActiva.current = null;
    setEstadoSala(null);
    setIdUsuarioPropio(null);
    setCursoresRemotos({});
    setMetricas(null);
    setModoConectar(false);
    setIdOrigenPendiente(null);
    setPanelAbierto('ninguno');
  };

  const alResincronizar = async () => {
    const cliente = refCliente.current;
    if (!cliente || !estadoSala) return;
    const res = await cliente.enviarConConfirmacion({
      tipo: 'sala:sincronizar',
      idOperacion: nuevoIdOperacion(),
      codigoSala: estadoSala.codigoSala,
    });
    if (!res.ok) {
      manejarErrorEnvio(res);
    } else {
      agregarAlerta('info', 'Estado sincronizado con el servidor.');
    }
  };

  const alCrearNodo = async (tipoNodo: TipoNodo) => {
    const cliente = refCliente.current;
    if (!cliente || !estadoSala) return;

    if (panelAbierto === 'herramientas') {
      setPanelAbierto('ninguno');
    }

    const indice = refContadorNodos.current++;
    const meta = METADATOS_TIPO_NODO[tipoNodo];
    const contenedor = refContenedorLienzo.current;
    const anchoVisible = contenedor?.clientWidth ?? 900;
    const scrollX = contenedor?.scrollLeft ?? 0;
    const scrollY = contenedor?.scrollTop ?? 0;

    const columnas = Math.max(
      1,
      Math.min(3, Math.floor((anchoVisible - 40) / 250)),
    );
    const columna = (indice - 1) % columnas;
    const fila = Math.floor((indice - 1) / columnas) % 4;
    const margenX = columnas === 1 ? 36 : 80;
    const posicion: Posicion = {
      x: Math.round(
        Math.min(
          ANCHO_LIENZO - ANCHO_NODO - 20,
          scrollX + margenX + columna * 260,
        ),
      ),
      y: Math.round(
        Math.min(
          ALTO_LIENZO - ALTO_NODO - 20,
          scrollY + 70 + fila * 136,
        ),
      ),
    };

    const res = await cliente.enviarConConfirmacion({
      tipo: 'nodo:crear',
      idOperacion: nuevoIdOperacion(),
      codigoSala: estadoSala.codigoSala,
      tipoNodo,
      titulo: `${meta.etiqueta} ${indice}`,
      descripcion: '',
      posicion,
    });
    if (!res.ok) manejarErrorEnvio(res);
  };

  const alConfirmarMovimientoNodo = async (
    nodo: NodoArquitectura,
    nuevaPosicion: Posicion,
    versionEsperada: number,
  ) => {
    const cliente = refCliente.current;
    if (!cliente || !estadoSala) return;
    const res = await cliente.enviarConConfirmacion({
      tipo: 'nodo:mover',
      idOperacion: nuevoIdOperacion(),
      codigoSala: estadoSala.codigoSala,
      idNodo: nodo.id,
      posicion: nuevaPosicion,
      versionEsperada,
    });
    if (!res.ok) manejarErrorEnvio(res);
  };

  const alActualizarNodo = async (
    nodo: NodoArquitectura,
    titulo: string,
    descripcion: string,
    versionEsperada: number,
  ) => {
    const cliente = refCliente.current;
    if (!cliente || !estadoSala) return;
    const res = await cliente.enviarConConfirmacion({
      tipo: 'nodo:actualizar',
      idOperacion: nuevoIdOperacion(),
      codigoSala: estadoSala.codigoSala,
      idNodo: nodo.id,
      titulo,
      descripcion,
      versionEsperada,
    });
    if (!res.ok) manejarErrorEnvio(res);
  };

  const alEliminarNodo = async (nodo: NodoArquitectura) => {
    const cliente = refCliente.current;
    if (!cliente || !estadoSala) return;
    const res = await cliente.enviarConConfirmacion({
      tipo: 'nodo:eliminar',
      idOperacion: nuevoIdOperacion(),
      codigoSala: estadoSala.codigoSala,
      idNodo: nodo.id,
      versionEsperada: nodo.version,
    });
    if (!res.ok) manejarErrorEnvio(res);
  };

  const alSeleccionarNodoParaConectar = async (idNodo: string) => {
    const cliente = refCliente.current;
    if (!cliente || !estadoSala) return;
    if (!idOrigenPendiente) {
      setIdOrigenPendiente(idNodo);
      return;
    }
    const idOrigen = idOrigenPendiente;
    setIdOrigenPendiente(null);
    setModoConectar(false);

    const res = await cliente.enviarConConfirmacion({
      tipo: 'conexion:crear',
      idOperacion: nuevoIdOperacion(),
      codigoSala: estadoSala.codigoSala,
      idOrigen,
      idDestino: idNodo,
      etiqueta: etiquetaConexion.trim(),
    });
    if (!res.ok) manejarErrorEnvio(res);
  };

  const alEliminarConexion = async (conexion: ConexionArquitectura) => {
    const cliente = refCliente.current;
    if (!cliente || !estadoSala) return;
    const res = await cliente.enviarConConfirmacion({
      tipo: 'conexion:eliminar',
      idOperacion: nuevoIdOperacion(),
      codigoSala: estadoSala.codigoSala,
      idConexion: conexion.id,
      versionEsperada: conexion.version,
    });
    if (!res.ok) manejarErrorEnvio(res);
  };

  const alCopiarCodigo = () => {
    if (!estadoSala) return;
    void navigator.clipboard?.writeText(estadoSala.codigoSala);
    agregarAlerta('info', `Código ${estadoSala.codigoSala} copiado.`);
  };

  if (!estadoSala) {
    return (
      <>
        <PantallaIngreso
          estadoConexion={estadoConexion}
          cargando={cargandoIngreso}
          errorIngreso={errorIngreso}
          alCrearSala={alCrearSala}
          alUnirseSala={alUnirseSala}
        />
        <ContenedorAlertas
          alertas={alertas}
          alCerrar={(id) =>
            setAlertas((prev) => prev.filter((alerta) => alerta.id !== id))
          }
        />
      </>
    );
  }

  const usuariosLista = Object.values(estadoSala.usuarios);
  const hayDrawerLateralAbierto =
    panelAbierto === 'herramientas' || panelAbierto === 'actividad';

  return (
    <div className="aplicacion-pizarra">
      <BarraSuperior
        codigoSala={estadoSala.codigoSala}
        versionSala={estadoSala.versionSala}
        estadoConexion={estadoConexion}
        metricas={metricas}
        cantidadUsuarios={usuariosLista.length}
        modoConectar={modoConectar}
        panelAbierto={panelAbierto}
        alAlternarPanel={alAlternarPanel}
        alCopiarCodigo={alCopiarCodigo}
        alResincronizar={alResincronizar}
        alSalir={alSalir}
      />

      <div className="cuerpo-pizarra">
        {hayDrawerLateralAbierto && (
          <div
            className="fondo-drawer solo-compacto"
            onClick={() => setPanelAbierto('ninguno')}
            aria-hidden="true"
          />
        )}

        <BarraHerramientas
          modoConectar={modoConectar}
          idOrigenPendiente={idOrigenPendiente}
          etiquetaConexion={etiquetaConexion}
          abiertoEnMovil={panelAbierto === 'herramientas'}
          alCerrarDrawer={() => setPanelAbierto('ninguno')}
          alCambiarEtiquetaConexion={setEtiquetaConexion}
          alCrearNodo={alCrearNodo}
          alAlternarModoConectar={() => {
            setModoConectar((activo) => {
              const siguiente = !activo;
              if (siguiente && panelAbierto === 'herramientas') {
                setPanelAbierto('ninguno');
              }
              return siguiente;
            });
            setIdOrigenPendiente(null);
          }}
        />

        <LienzoArquitectura
          refContenedor={refContenedorLienzo}
          nodos={Object.values(estadoSala.nodos)}
          conexiones={Object.values(estadoSala.conexiones)}
          cursores={Object.values(cursoresRemotos)}
          modoConectar={modoConectar}
          idOrigenPendiente={idOrigenPendiente}
          alCancelarConectar={() => {
            setModoConectar(false);
            setIdOrigenPendiente(null);
          }}
          alMoverCursor={(pos) =>
            refCliente.current?.emitirCursor(estadoSala.codigoSala, pos)
          }
          alConfirmarMovimientoNodo={alConfirmarMovimientoNodo}
          alActualizarNodo={alActualizarNodo}
          alEliminarNodo={alEliminarNodo}
          alSeleccionarNodoParaConectar={alSeleccionarNodoParaConectar}
          alEliminarConexion={alEliminarConexion}
        />

        <PanelLateral
          usuarios={usuariosLista}
          idUsuarioPropio={idUsuarioPropio}
          historial={estadoSala.historial}
          metricas={metricas}
          versionSala={estadoSala.versionSala}
          abiertoEnMovil={panelAbierto === 'actividad'}
          alCerrarDrawer={() => setPanelAbierto('ninguno')}
        />
      </div>

      <ContenedorAlertas
        alertas={alertas}
        alCerrar={(id) =>
          setAlertas((prev) => prev.filter((alerta) => alerta.id !== id))
        }
      />
    </div>
  );
}
