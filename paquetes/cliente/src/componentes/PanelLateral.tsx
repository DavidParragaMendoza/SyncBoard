import type {
  EntradaHistorial,
  MetricasSala,
  UsuarioSala,
} from '@syncboard/compartido';

interface PropsPanelLateral {
  readonly usuarios: readonly UsuarioSala[];
  readonly idUsuarioPropio: string | null;
  readonly historial: readonly EntradaHistorial[];
  readonly metricas: MetricasSala | null;
  readonly versionSala: number;
  readonly abiertoEnMovil: boolean;
  readonly alCerrarDrawer: () => void;
}

const formatearHora = (marcaTiempo: number): string =>
  new Date(marcaTiempo).toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

export function PanelLateral({
  usuarios,
  idUsuarioPropio,
  historial,
  metricas,
  versionSala,
  abiertoEnMovil,
  alCerrarDrawer,
}: PropsPanelLateral) {
  const historialReciente = [...historial].reverse();

  return (
    <aside
      className={`panel-lateral ${abiertoEnMovil ? 'abierto' : ''}`}
      aria-label="Usuarios conectados e historial"
    >
      <div className="cabecera-drawer solo-compacto">
        <strong>Actividad de sala</strong>
        <button
          type="button"
          className="boton-cerrar-drawer"
          onClick={alCerrarDrawer}
          aria-label="Cerrar panel de actividad"
        >
          ×
        </button>
      </div>

      <section className="bloque-panel solo-compacto">
        <h3>Telemetría RxJS</h3>
        <div className="resumen-telemetria-drawer">
          <span>vSala {versionSala}</span>
          <span>⚡ {metricas?.operacionesAceptadas ?? 0} ops</span>
          <span>⚠ {metricas?.conflictosDetectados ?? 0} conflictos</span>
          <span>
            🎯 {metricas?.cursoresEmitidos ?? 0}/
            {metricas?.cursoresRecibidos ?? 0} cursores
          </span>
        </div>
      </section>

      <section className="bloque-panel">
        <h3>Usuarios conectados ({usuarios.length})</h3>
        <ul className="lista-usuarios">
          {usuarios.map((usuario) => (
            <li key={usuario.idUsuario}>
              <span
                className="punto-usuario"
                style={{ backgroundColor: usuario.color }}
              />
              <span>
                {usuario.nombreUsuario}
                {usuario.idUsuario === idUsuarioPropio ? ' (tú)' : ''}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="bloque-panel historial">
        <h3>Historial ({historial.length})</h3>
        <ul className="lista-historial">
          {historialReciente.map((entrada) => (
            <li key={entrada.idEvento}>
              <div className="meta-historial">
                <span>{formatearHora(entrada.marcaTiempo)}</span>
                <span>v{entrada.versionSala}</span>
              </div>
              <p>{entrada.resumen}</p>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
