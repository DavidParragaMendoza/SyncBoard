import { TIPOS_NODO_VALIDOS, type TipoNodo } from '@syncboard/compartido';
import { METADATOS_TIPO_NODO } from '../estado/proyectorSala.js';

interface PropsBarraHerramientas {
  readonly modoConectar: boolean;
  readonly idOrigenPendiente: string | null;
  readonly etiquetaConexion: string;
  readonly alCambiarEtiquetaConexion: (etiqueta: string) => void;
  readonly alCrearNodo: (tipoNodo: TipoNodo) => void;
  readonly alAlternarModoConectar: () => void;
}

export function BarraHerramientas({
  modoConectar,
  idOrigenPendiente,
  etiquetaConexion,
  alCambiarEtiquetaConexion,
  alCrearNodo,
  alAlternarModoConectar,
}: PropsBarraHerramientas) {
  return (
    <aside className="barra-herramientas">
      <div className="seccion-herramientas">
        <h3>Elementos</h3>
        {TIPOS_NODO_VALIDOS.map((tipo) => {
          const meta = METADATOS_TIPO_NODO[tipo];
          return (
            <button
              key={tipo}
              type="button"
              className="boton-elemento"
              onClick={() => alCrearNodo(tipo)}
            >
              <span
                className="insignia-tipo"
                style={{ backgroundColor: meta.acento }}
              >
                {meta.prefijo}
              </span>
              <span>+ {meta.etiqueta}</span>
            </button>
          );
        })}
      </div>

      <div className="seccion-herramientas">
        <h3>Conexiones</h3>
        <input
          id="campo-etiqueta-conexion"
          name="etiquetaConexion"
          type="text"
          className="entrada-etiqueta"
          value={etiquetaConexion}
          onChange={(e) => alCambiarEtiquetaConexion(e.target.value)}
          placeholder="Etiqueta (HTTP, SQL, gRPC...)"
          maxLength={40}
        />
        <button
          type="button"
          className={`boton-herramienta ${modoConectar ? 'activo' : ''}`}
          onClick={alAlternarModoConectar}
        >
          {modoConectar ? 'Cancelar conexión' : 'Conectar nodos'}
        </button>
        {modoConectar && (
          <p className="ayuda-conectar">
            {idOrigenPendiente
              ? 'Ahora haz clic en el nodo destino.'
              : 'Haz clic en el nodo origen.'}
          </p>
        )}
      </div>
    </aside>
  );
}
