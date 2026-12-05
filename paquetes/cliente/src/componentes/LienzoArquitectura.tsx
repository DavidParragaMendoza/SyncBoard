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
  readonly offsetX: number;
  readonly offsetY: number;
  readonly posicionActual: Posicion;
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
  ) => void;
  readonly alActualizarNodo: (
    nodo: NodoArquitectura,
    titulo: string,
    descripcion: string,
  ) => void;
  readonly alEliminarNodo: (nodo: NodoArquitectura) => void;
  readonly alSeleccionarNodoParaConectar: (idNodo: string) => void;
  readonly alEliminarConexion: (conexion: ConexionArquitectura) => void;
}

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
  const [idEditando, setIdEditando] = useState<string | null>(null);
  const [borradorTitulo, setBorradorTitulo] = useState('');
  const [borradorDescripcion, setBorradorDescripcion] = useState('');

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
    if (idEditando === nodo.id) return;
    if ((evento.target as HTMLElement).closest('button, input')) return;

    evento.stopPropagation();
    const pos = calcularPosicionEscenario(evento);
    setArrastre({
      idNodo: nodo.id,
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
    setArrastre(null);

    if (
      nodo &&
      (nodo.posicion.x !== destino.x || nodo.posicion.y !== destino.y)
    ) {
      alConfirmarMovimientoNodo(nodo, destino);
    }
  };

  const abrirEdicion = (nodo: NodoArquitectura) => {
    setIdEditando(nodo.id);
    setBorradorTitulo(nodo.titulo);
    setBorradorDescripcion(nodo.descripcion);
  };

  const guardarEdicion = (nodo: NodoArquitectura) => {
    const titulo = borradorTitulo.trim();
    if (titulo.length > 0) {
      alActualizarNodo(nodo, titulo, borradorDescripcion.trim());
    }
    setIdEditando(null);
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
        {/* Capa SVG: conexiones dirigidas + cursores remotos */}
        <svg
          className="capa-svg"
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
            const x1 = posO.x + ANCHO_NODO / 2;
            const y1 = posO.y + ALTO_NODO / 2;
            const x2 = posD.x + ANCHO_NODO / 2;
            const y2 = posD.y + ALTO_NODO / 2;
            const xm = (x1 + x2) / 2;
            const ym = (y1 + y2) / 2;

            return (
              <g
                key={conexion.id}
                className="grupo-conexion"
                onClick={() => alEliminarConexion(conexion)}
              >
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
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

          {cursores.map((cursor) => (
            <g
              key={cursor.idUsuario}
              transform={`translate(${cursor.posicion.x}, ${cursor.posicion.y})`}
              style={{ pointerEvents: 'none' }}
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

        {/* Capa HTML: nodos interactivos */}
        {nodos.map((nodo) => {
          const meta = METADATOS_TIPO_NODO[nodo.tipo];
          const pos = posicionEfectiva(nodo);
          const esOrigen = idOrigenPendiente === nodo.id;
          const editando = idEditando === nodo.id;

          return (
            <div
              key={nodo.id}
              className={`tarjeta-nodo ${esOrigen ? 'seleccionado-origen' : ''} ${arrastre?.idNodo === nodo.id ? 'arrastrando' : ''}`}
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

              {editando ? (
                <div className="edicion-nodo">
                  <input
                    type="text"
                    value={borradorTitulo}
                    onChange={(e) => setBorradorTitulo(e.target.value)}
                    maxLength={80}
                    autoFocus
                  />
                  <input
                    type="text"
                    value={borradorDescripcion}
                    onChange={(e) => setBorradorDescripcion(e.target.value)}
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
                      onClick={() => setIdEditando(null)}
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
      </div>
    </main>
  );
}
