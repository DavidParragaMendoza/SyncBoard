import { useState, type FormEvent } from 'react';
import type { EstadoConexion } from '../red/clienteTiempoReal.js';

interface PropsPantallaIngreso {
  readonly estadoConexion: EstadoConexion;
  readonly cargando: boolean;
  readonly errorIngreso: string | null;
  readonly alCrearSala: (nombreUsuario: string, codigoOpcional?: string) => void;
  readonly alUnirseSala: (nombreUsuario: string, codigoSala: string) => void;
}

export function PantallaIngreso({
  estadoConexion,
  cargando,
  errorIngreso,
  alCrearSala,
  alUnirseSala,
}: PropsPantallaIngreso) {
  const [modo, setModo] = useState<'crear' | 'unirse'>('crear');
  const [nombreUsuario, setNombreUsuario] = useState('');
  const [codigoSala, setCodigoSala] = useState('');

  const manejarEnvio = (evento: FormEvent) => {
    evento.preventDefault();
    const nombre = nombreUsuario.trim();
    if (!nombre) return;
    if (modo === 'crear') {
      const codigo = codigoSala.trim();
      alCrearSala(nombre, codigo.length > 0 ? codigo : undefined);
    } else {
      alUnirseSala(nombre, codigoSala.trim());
    }
  };

  return (
    <div className="pantalla-ingreso">
      <div className="tarjeta-ingreso">
        <div className="encabezado-ingreso">
          <span className="insignia-blueprint">FCIS · RxJS · WebSocket</span>
          <h1>SyncBoard</h1>
          <p>Pizarra colaborativa de Arquitectura de Software en tiempo real.</p>
        </div>

        <div className="selector-modo">
          <button
            type="button"
            className={modo === 'crear' ? 'activo' : ''}
            onClick={() => setModo('crear')}
          >
            Crear sala
          </button>
          <button
            type="button"
            className={modo === 'unirse' ? 'activo' : ''}
            onClick={() => setModo('unirse')}
          >
            Unirse con código
          </button>
        </div>

        <form onSubmit={manejarEnvio} className="formulario-ingreso">
          <label htmlFor="campo-nombre-usuario">
            Nombre de usuario
            <input
              id="campo-nombre-usuario"
              name="nombreUsuario"
              type="text"
              value={nombreUsuario}
              onChange={(e) => setNombreUsuario(e.target.value)}
              placeholder="Ej. Ana, Beto..."
              maxLength={30}
              required
            />
          </label>

          <label htmlFor="campo-codigo-sala">
            {modo === 'crear'
              ? 'Código de sala (opcional, se genera automático)'
              : 'Código de acceso de la sala'}
            <input
              id="campo-codigo-sala"
              name="codigoSala"
              type="text"
              value={codigoSala}
              onChange={(e) => setCodigoSala(e.target.value.toUpperCase())}
              placeholder="Ej. ARQ-4K9B"
              maxLength={12}
              required={modo === 'unirse'}
            />
          </label>

          {errorIngreso && <div className="error-ingreso">{errorIngreso}</div>}

          <button
            type="submit"
            className="boton-primario"
            disabled={cargando || estadoConexion !== 'conectado'}
          >
            {cargando
              ? 'Conectando a la sala...'
              : modo === 'crear'
                ? 'Crear pizarra'
                : 'Ingresar a la sala'}
          </button>
        </form>

        <div className="pie-estado-red">
          <span className={`punto-red ${estadoConexion}`} />
          <span>
            {estadoConexion === 'conectado'
              ? 'Servidor WebSocket listo'
              : estadoConexion === 'reconectando'
                ? 'Reconectando con el servidor...'
                : 'Conectando al servidor...'}
          </span>
        </div>
      </div>
    </div>
  );
}
