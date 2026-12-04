import { WebSocket } from 'ws';
import type { MensajeServidor } from '@syncboard/compartido';

export interface SesionSocket {
  readonly idSocket: string;
  readonly socket: WebSocket;
  codigoSala?: string;
  idUsuario?: string;
  nombreUsuario?: string;
  color?: string;
}

export const enviarMensajeJson = (
  socket: WebSocket,
  mensaje: MensajeServidor,
): void => {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(mensaje));
  }
};

export class RegistroConexiones {
  private readonly porSala = new Map<string, Map<string, SesionSocket>>();

  public asociarASala(
    codigoSala: string,
    idUsuario: string,
    nombreUsuario: string,
    color: string,
    sesion: SesionSocket,
  ): void {
    if (sesion.codigoSala && sesion.codigoSala !== codigoSala) {
      this.desasociarDeSala(sesion);
    }
    sesion.codigoSala = codigoSala;
    sesion.idUsuario = idUsuario;
    sesion.nombreUsuario = nombreUsuario;
    sesion.color = color;

    let mapaSala = this.porSala.get(codigoSala);
    if (!mapaSala) {
      mapaSala = new Map<string, SesionSocket>();
      this.porSala.set(codigoSala, mapaSala);
    }
    mapaSala.set(idUsuario, sesion);
  }

  public desasociarDeSala(sesion: SesionSocket): void {
    const { codigoSala, idUsuario } = sesion;
    if (codigoSala && idUsuario) {
      const mapaSala = this.porSala.get(codigoSala);
      if (mapaSala && mapaSala.get(idUsuario)?.idSocket === sesion.idSocket) {
        mapaSala.delete(idUsuario);
        if (mapaSala.size === 0) {
          this.porSala.delete(codigoSala);
        }
      }
    }
    sesion.codigoSala = undefined;
    sesion.idUsuario = undefined;
    sesion.nombreUsuario = undefined;
    sesion.color = undefined;
  }

  public obtenerSesionesDeSala(codigoSala: string): readonly SesionSocket[] {
    const mapaSala = this.porSala.get(codigoSala);
    return mapaSala ? Array.from(mapaSala.values()) : [];
  }

  public difundirASala(
    codigoSala: string,
    mensaje: MensajeServidor,
    excluirIdSocket?: string,
  ): void {
    for (const sesion of this.obtenerSesionesDeSala(codigoSala)) {
      if (excluirIdSocket && sesion.idSocket === excluirIdSocket) {
        continue;
      }
      enviarMensajeJson(sesion.socket, mensaje);
    }
  }

  public limpiarTodo(): void {
    this.porSala.clear();
  }
}
