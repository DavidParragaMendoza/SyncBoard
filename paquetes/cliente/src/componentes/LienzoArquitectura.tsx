import { useRef, useState, type PointerEvent } from 'react';
import type {
  ConexionArquitectura,
  NodoArquitectura,
  Posicion,
} from '@syncboard/compartido';
import {
  METADATOS_TIPO_NODO,
  type CursorRemotoVista,
} from '../estado/proyectorSala.js';

const ANCHO_LIENZO = 2400;
const ALTO_LIENZO = 1600;
const ANCHO_NODO = 210;
const ALTO_NODO = 92;

interface EstadoArrastre {
  readonly idNodo: string;
  readonly versionBase: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly posicionActual: Posicion;
}

interface EstadoEdicion {
  readonly idNodo: string;
  readonly versionBase: number;
  readonly titulo: string;
  readonly descripcion: string;
}

interface PropsLienzoArquitectura {
  readonly nodos: readonly NodoArquitectura[];
  readonly conexiones: readonly ConexionArquitectura[];
  readonly cursores: readonly CursorRemotoVista[];
  readonly modoConectar: boolean;
  readonly idOrigenPendiente: string | null;
  readonly alMoverCursor: (posicion: Posicion) => void;
  readonly alConfirmarMovimientoNodo: (
    nodo: NodoArquitectura,
    nuevaPosicion: Posicion,
    versionEsperada: number,
  ) => void;
  readonly alActualizarNodo: (
    nodo: NodoArquitectura,
    titulo: string,
    descripcion: string,
    versionEsperada: number,
  ) => void;
  readonly alEliminarNodo: (nodo: NodoArquitectura) => void;
  readonly alSeleccionarNodoParaConectar: (idNodo: string) => void;
  readonly alEliminarConexion: (conexion: ConexionArquitectura) => void;
}

const calcularPuntoBorde = (
  cxOrigen: number,
  cyOrigen: number,
  cxDestino: number,
  cyDestino: number,
): Posicion => {
  const dx = cxDestino - cxOrigen;
  const dy = cyDestino - cyOrigen;
  if (dx === 0 && dy === 0) return { x: cxDestino, y: cyDestino };

  const mediaAnchura = ANCHO_NODO / 2 + 6;
  const mediaAltura = ALTO_NODO / 2 + 6;
  const escalaX = dx !== 0 ? mediaAnchura / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const escalaY = dy !== 0 ? mediaAltura / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const escala = Math.min(escalaX, escalaY, 1);

  return {
    x: cxDestino - dx * escala,
    y: cyDestino - dy * escala,
  };
};

export function LienzoArquitectura({
  nodos,
  conexiones,
  cursores,
  modoConectar,
  idOrigenPendiente,
  alMoverCursor,
  alConfirmarMovimientoNodo,
  alActualizarNodo,
  alEliminarNodo,
  alSeleccionarNodoParaConectar,
  alEliminarConexion,
}: PropsLienzoArquitectura) {
  const refEscenario = useRef<HTMLDivElement | null>(null);
  const [arrastre, setArrastre] = useState<EstadoArrastre | null>(null);
  const [edicion, setEdicion] = useState<EstadoEdicion | null>(null);

  const calcularPosicionEscenario = (
    evento: PointerEvent<HTMLElement>,
  ): Posicion => {
    const rect = refEscenario.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.round(
        Math.max(0, Math.min(ANCHO_LIENZO, evento.clientX - rect.left)),
      ),
      y: Math.round(
        Math.max(0, Math.min(ALTO_LIENZO, evento.clientY - rect.top)),
      ),
    };
  };

  const posicionEfectiva = (nodo: NodoArquitectura): Posicion =>
    arrastre && arrastre.idNodo === nodo.id
      ? arrastre.posicionActual
      : nodo.posicion;

  const mapaNodos = new Map(nodos.map((n) => [n.id, n]));

  const iniciarArrastre = (
    evento: PointerEvent<HTMLDivElement>,
    nodo: NodoArquitectura,
  ) => {
    if (modoConectar) {
      evento.stopPropagation();
      alSeleccionarNodoParaConectar(nodo.id);
      return;
    }
    if (edicion?.idNodo === nodo.id) return;
    if ((evento.target as HTMLElement).closest('button, input')) return;

    evento.stopPropagation();
    const pos = calcularPosicionEscenario(evento);
    setArrastre({
      idNodo: nodo.id,
      versionBase: nodo.version,
      offsetX: pos.x - nodo.posicion.x,
      offsetY: pos.y - nodo.posicion.y,
      posicionActual: nodo.posicion,
    });
  };

  const manejarPointerMove = (evento: PointerEvent<HTMLDivElement>) => {
    const pos = calcularPosicionEscenario(evento);
    alMoverCursor(pos);

    if (arrastre) {
      const x = Math.round(
        Math.max(0, Math.min(ANCHO_LIENZO - ANCHO_NODO, pos.x - arrastre.offsetX)),
      );
      const y = Math.round(
        Math.max(0, Math.min(ALTO_LIENZO - ALTO_NODO, pos.y - arrastre.offsetY)),
      );
      setArrastre({
        ...arrastre,
        posicionActual: { x, y },
      });
    }
  };

  const manejarPointerUp = () => {
    if (!arrastre) return;
    const nodo = mapaNodos.get(arrastre.idNodo);
    const destino = arrastre.posicionActual;
    const versionEsperada = arrastre.versionBase;
    setArrastre(null);

    if (
      nodo &&
      (nodo.posicion.x !== destino.x ||
        nodo.posicion.y !== destino.y ||
        nodo.version !== versionEsperada)
    ) {
      alConfirmarMovimientoNodo(nodo, destino, versionEsperada);
    }
  };

  const abrirEdicion = (nodo: NodoArquitectura) => {
    setEdicion({
      idNodo: nodo.id,
      versionBase: nodo.version,
      titulo: nodo.titulo,
      descripcion: nodo.descripcion,
    });
  };

  const guardarEdicion = (nodo: NodoArquitectura) => {
    if (!edicion || edicion.idNodo !== nodo.id) return;
    const titulo = edicion.titulo.trim();
    const descripcion = edicion.descripcion.trim();
    const versionEsperada = edicion.versionBase;
    setEdicion(null);

    if (titulo.length > 0) {
      alActualizarNodo(nodo, titulo, descripcion, versionEsperada);
    }
  };

  return (
    <main className="contenedor-lienzo">
      <div
        ref={refEscenario}
        className={`escenario-blueprint ${modoConectar ? 'modo-conectar' : ''}`}
        style={{ width: ANCHO_LIENZO, height: ALTO_LIENZO }}
        onPointerMove={manejarPointerMove}
        onPointerUp={manejarPointerUp}
        onPointerLeave={manejarPointerUp}
      >
        {/* Capa SVG inferior: conexiones dirigidas con puntas visibles en el borde */}
        <svg
          className="capa-svg capa-conexiones"
          width={ANCHO_LIENZO}
          height={ALTO_LIENZO}
          viewBox={`0 0 ${ANCHO_LIENZO} ${ALTO_LIENZO}`}
        >
          <defs>
            <marker
              id="punta-flecha"
              markerWidth="10"
              markerHeight="7"
              refX="9"
              refY="3.5"
              orient="auto"
            >
              <polygon points="0 0, 10 3.5, 0 7" fill="#60A5FA" />
            </marker>
          </defs>

          {conexiones.map((conexion) => {
            const origen = mapaNodos.get(conexion.idOrigen);
            const destino = mapaNodos.get(conexion.idDestino);
            if (!origen || !destino) return null;

            const posO = posicionEfectiva(origen);
            const posD = posicionEfectiva(destino);
            const cx1 = posO.x + ANCHO_NODO / 2;
            const cy1 = posO.y + ALTO_NODO / 2;
            const cx2 = posD.x + ANCHO_NODO / 2;
            const cy2 = posD.y + ALTO_NODO / 2;
            const puntoFinal = calcularPuntoBorde(cx1, cy1, cx2, cy2);
            const xm = (cx1 + puntoFinal.x) / 2;
            const ym = (cy1 + puntoFinal.y) / 2;

            return (
              <g
                key={conexion.id}
                className="grupo-conexion"
                onClick={() => alEliminarConexion(conexion)}
              >
                <line
                  x1={cx1}
                  y1={cy1}
                  x2={puntoFinal.x}
                  y2={puntoFinal.y}
                  stroke="#60A5FA"
                  strokeWidth={2.2}
                  markerEnd="url(#punta-flecha)"
                />
                <title>Clic para eliminar conexión</title>
                {conexion.etiqueta && (
                  <g transform={`translate(${xm}, ${ym})`}>
                    <rect
                      x={-36}
                      y={-11}
                      width={72}
                      height={22}
                      rx={6}
                      fill="#0f172a"
                      stroke="#334155"
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#e2e8f0"
                      fontSize={11}
                    >
                      {conexion.etiqueta}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Capa HTML intermedia: nodos interactivos */}
        {nodos.map((nodo) => {
          const meta = METADATOS_TIPO_NODO[nodo.tipo];
          const pos = posicionEfectiva(nodo);
          const esOrigen = idOrigenPendiente === nodo.id;
          const editando = edicion?.idNodo === nodo.id;

          return (
            <div
              key={nodo.id}
              className={`tarjeta-nodo ${esOrigen ? 'seleccionado-origen' : ''} ${arrastre?.idNodo === nodo.id ? 'arrastrando' : ''} ${editando ? 'editando' : ''}`}
              style={{
                left: pos.x,
                top: pos.y,
                width: ANCHO_NODO,
                borderTopColor: meta.acento,
              }}
              onPointerDown={(e) => iniciarArrastre(e, nodo)}
              onDoubleClick={() => abrirEdicion(nodo)}
            >
              <div className="cabecera-nodo">
                <span
                  className="etiqueta-nodo-tipo"
                  style={{ color: meta.acento }}
                >
                  {meta.prefijo} · {meta.etiqueta}
                </span>
                <div className="acciones-nodo">
                  <span className="badge-version">v{nodo.version}</span>
                  <button
                    type="button"
                    className="boton-icono"
                    title="Editar nodo"
                    onClick={() => abrirEdicion(nodo)}
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    className="boton-icono peligro"
                    title="Eliminar nodo"
                    onClick={() => alEliminarNodo(nodo)}
                  >
                    ×
                  </button>
                </div>
              </div>

              {editando && edicion ? (
                <div className="edicion-nodo">
                  <input
                    id={`editar-titulo-${nodo.id}`}
                    name="tituloNodo"
                    type="text"
                    value={edicion.titulo}
                    onChange={(e) =>
                      setEdicion({ ...edicion, titulo: e.target.value })
                    }
                    maxLength={80}
                    autoFocus
                  />
                  <input
                    id={`editar-descripcion-${nodo.id}`}
                    name="descripcionNodo"
                    type="text"
                    value={edicion.descripcion}
                    onChange={(e) =>
                      setEdicion({ ...edicion, descripcion: e.target.value })
                    }
                    placeholder="Descripción opcional"
                    maxLength={240}
                  />
                  <div className="botones-edicion">
                    <button
                      type="button"
                      className="boton-mini"
                      onClick={() => guardarEdicion(nodo)}
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      className="boton-mini"
                      onClick={() => setEdicion(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="cuerpo-nodo">
                  <strong>{nodo.titulo}</strong>
                  {nodo.descripcion && <p>{nodo.descripcion}</p>}
                </div>
              )}
            </div>
          );
        })}

        {/* Capa SVG superior: cursores remotos siempre visibles por encima de los nodos */}
        <svg
          className="capa-svg capa-cursores"
          width={ANCHO_LIENZO}
          height={ALTO_LIENZO}
          viewBox={`0 0 ${ANCHO_LIENZO} ${ALTO_LIENZO}`}
        >
          {cursores.map((cursor) => (
            <g
              key={cursor.idUsuario}
              transform={`translate(${cursor.posicion.x}, ${cursor.posicion.y})`}
            >
              <polygon
                points="0,0 14,6 8,9 5,15"
                fill={cursor.color}
                stroke="#0f172a"
                strokeWidth={1}
              />
              <rect
                x={12}
                y={10}
                width={Math.max(48, cursor.nombreUsuario.length * 7.5 + 14)}
                height={20}
                rx={5}
                fill={cursor.color}
              />
              <text
                x={19}
                y={24}
                fill="#0b1220"
                fontSize={11}
                fontWeight="700"
              >
                {cursor.nombreUsuario}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </main>
  );
}
