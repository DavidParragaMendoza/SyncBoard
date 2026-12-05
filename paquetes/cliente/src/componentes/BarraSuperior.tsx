import type { MetricasSala } from '@syncboard/compartido';
import type { EstadoConexion } from '../red/clienteTiempoReal.js';

interface PropsBarraSuperior {
  readonly codigoSala: string;
  readonly versionSala: number;
  readonly estadoConexion: EstadoConexion;
  readonly metricas: MetricasSala | null;
  readonly alCopiarCodigo: () => void;
  readonly alResincronizar: () => void;
  readonly alSalir: () => void;
}

export function BarraSuperior({
  codigoSala,
  versionSala,
  estadoConexion,
  metricas,
  alCopiarCodigo,
  alResincronizar,
  alSalir,
}: PropsBarraSuperior) {
  return (
    <header className="barra-superior">
      <div className="grupo-barra">
        <strong className="marca-logo">SyncBoard</strong>
        <div className="pill-sala">
          <span>Sala:</span>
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
        <span className="pill-version" title="Versión autoritativa de la sala">
          vSala {versionSala}
        </span>
      </div>

      <div className="grupo-barra">
        <div className="pill-telemetria" title="Telemetría RxJS en tiempo real">
          <span>⚡ {metricas?.operacionesAceptadas ?? 0} ops</span>
          <span className="separador">|</span>
          <span>⚠ {metricas?.conflictosDetectados ?? 0} conflictos</span>
          <span className="separador">|</span>
          <span>
            🎯 cursores {metricas?.cursoresEmitidos ?? 0}/
            {metricas?.cursoresRecibidos ?? 0}
          </span>
        </div>

        <div className={`pill-conexion ${estadoConexion}`}>
          <span className={`punto-red ${estadoConexion}`} />
          <span>
            {estadoConexion === 'conectado'
              ? 'Conectado'
              : estadoConexion === 'reconectando'
                ? 'Reconectando...'
                : 'Desconectado'}
          </span>
        </div>

        <button
          type="button"
          className="boton-secundario"
          onClick={alResincronizar}
        >
          Sincronizar
        </button>
        <button type="button" className="boton-peligro" onClick={alSalir}>
          Salir
        </button>
      </div>
    </header>
  );
}
