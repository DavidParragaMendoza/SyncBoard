import type { AlertaUi } from '../estado/proyectorSala.js';

interface PropsContenedorAlertas {
  readonly alertas: readonly AlertaUi[];
  readonly alCerrar: (id: string) => void;
}

export function ContenedorAlertas({
  alertas,
  alCerrar,
}: PropsContenedorAlertas) {
  if (alertas.length === 0) return null;

  return (
    <div className="contenedor-alertas" role="status" aria-live="polite">
      {alertas.map((alerta) => (
        <div key={alerta.id} className={`toast-alerta ${alerta.nivel}`}>
          <span>{alerta.texto}</span>
          <button type="button" onClick={() => alCerrar(alerta.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
