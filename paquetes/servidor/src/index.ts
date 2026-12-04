import { crearServidorSyncBoard } from './crearServidorSyncBoard.js';

const puertoEnv = Number(process.env['PUERTO'] ?? process.env['PORT'] ?? 3000);
const puerto = Number.isInteger(puertoEnv) && puertoEnv > 0 ? puertoEnv : 3000;

const servidor = crearServidorSyncBoard({ puerto });

servidor
  .iniciar()
  .then((puertoActivo) => {
    console.info(
      JSON.stringify({
        evento: 'servidor:iniciado',
        urlHttp: `http://localhost:${puertoActivo}`,
        urlWs: `ws://localhost:${puertoActivo}/ws`,
      }),
    );
  })
  .catch((error: unknown) => {
    console.error('Error al iniciar SyncBoard:', error);
    process.exitCode = 1;
  });

const apagarLimpiamente = (): void => {
  void servidor.detener().finally(() => {
    process.exit(0);
  });
};

process.on('SIGINT', apagarLimpiamente);
process.on('SIGTERM', apagarLimpiamente);
