import type { MetricasSala } from '@syncboard/compartido';
import type { EstadoConexion } from '../red/clienteTiempoReal.js';

export type PanelMovilActivo =
  | 'ninguno'
  | 'herramientas'
  | 'actividad'
  | 'telemetria';

interface PropsBarraSuperior {
  readonly codigoSala: string;
  readonly versionSala: number;
  readonly estadoConexion: EstadoConexion;
  readonly metricas: MetricasSala | null;
  readonly cantidadUsuarios: number;
  readonly modoConectar: boolean;
  readonly panelAbierto: PanelMovilActivo;
  readonly alAlternarPanel: (
    panel: Exclude<PanelMovilActivo, 'ninguno'>,
  ) => void;
  readonly alCopiarCodigo: () => void;
  readonly alResincronizar: () => void;
  readonly alSalir: () => void;
}

export function BarraSuperior({
  codigoSala,
  versionSala,
  estadoConexion,
  metricas,
  cantidadUsuarios,
  modoConectar,
  panelAbierto,
  alAlternarPanel,
  alCopiarCodigo,
  alResincronizar,
  alSalir,
}: PropsBarraSuperior) {
  const etiquetaConexion =
    estadoConexion === 'conectado'
      ? 'Conectado'
      : estadoConexion === 'reconectando'
        ? 'Reconectando...'
        : 'Desconectado';

  return (
    <header className="contenedor-barra-superior">
      <div className="barra-superior">
        <div className="grupo-barra grupo-izquierda">
          <button
            type="button"
            className={`boton-drawer solo-compacto ${panelAbierto === 'herramientas' || modoConectar ? 'activo' : ''}`}
            onClick={() => alAlternarPanel('herramientas')}
            aria-expanded={panelAbierto === 'herramientas'}
            aria-label="Abrir herramientas y elementos"
          >
            ☰ <span className="texto-boton-drawer">Elementos</span>
          </button>

          <strong className="marca-logo">SyncBoard</strong>

          <div className="pill-sala">
            <span className="etiqueta-sala">Sala:</span>
            <code>{codigoSala}</code>
            <button
              type="button"
              className="boton-mini"
              onClick={alCopiarCodigo}
              title="Copiar código de sala"
            >
              Copiar
            </button>
          </div>

          <span
            className="pill-version solo-escritorio"
            title="Versión autoritativa de la sala"
          >
            vSala {versionSala}
          </span>
        </div>

        <div className="grupo-barra grupo-derecha">
          <div
            className="pill-telemetria solo-escritorio"
            title="Telemetría RxJS en tiempo real"
          >
            <span>⚡ {metricas?.operacionesAceptadas ?? 0} ops</span>
            <span className="separador">|</span>
            <span>⚠ {metricas?.conflictosDetectados ?? 0} conflictos</span>
            <span className="separador">|</span>
            <span>
              🎯 cursores {metricas?.cursoresEmitidos ?? 0}/
              {metricas?.cursoresRecibidos ?? 0}
            </span>
          </div>

          <button
            type="button"
            className={`boton-drawer solo-compacto ${panelAbierto === 'telemetria' ? 'activo' : ''}`}
            onClick={() => alAlternarPanel('telemetria')}
            aria-expanded={panelAbierto === 'telemetria'}
            title="Mostrar u ocultar telemetría RxJS"
          >
            ⚡ <span className="texto-boton-drawer">Métricas</span>
          </button>

          <button
            type="button"
            className={`boton-drawer solo-compacto ${panelAbierto === 'actividad' ? 'activo' : ''}`}
            onClick={() => alAlternarPanel('actividad')}
            aria-expanded={panelAbierto === 'actividad'}
            title="Abrir usuarios e historial"
          >
            👥 {cantidadUsuarios}
          </button>

          <div
            className={`pill-conexion ${estadoConexion}`}
            title={etiquetaConexion}
            aria-label={etiquetaConexion}
          >
            <span className={`punto-red ${estadoConexion}`} />
            <span className="texto-conexion">{etiquetaConexion}</span>
          </div>

          <button
            type="button"
            className="boton-secundario"
            onClick={alResincronizar}
            title="Resincronizar estado con el servidor"
          >
            <span className="texto-sincronizar">Sincronizar</span>
            <span className="icono-sincronizar" aria-hidden="true">
              ↻
            </span>
          </button>
          <button type="button" className="boton-peligro" onClick={alSalir}>
            Salir
          </button>
        </div>
      </div>

      {panelAbierto === 'telemetria' && (
        <div
          className="barra-telemetria-colapsable solo-compacto"
          role="region"
          aria-label="Telemetría RxJS en vivo"
        >
          <span>vSala {versionSala}</span>
          <span>⚡ {metricas?.operacionesAceptadas ?? 0} ops</span>
          <span>⚠ {metricas?.conflictosDetectados ?? 0} conflictos</span>
          <span>
            🎯 {metricas?.cursoresEmitidos ?? 0}/
            {metricas?.cursoresRecibidos ?? 0} cursores
          </span>
        </div>
      )}
    </header>
  );
}
