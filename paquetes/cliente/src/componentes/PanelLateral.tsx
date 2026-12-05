import type { EntradaHistorial, UsuarioSala } from '@syncboard/compartido';

interface PropsPanelLateral {
  readonly usuarios: readonly UsuarioSala[];
  readonly idUsuarioPropio: string | null;
  readonly historial: readonly EntradaHistorial[];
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
}: PropsPanelLateral) {
  const historialReciente = [...historial].reverse();

  return (
    <aside className="panel-lateral">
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
