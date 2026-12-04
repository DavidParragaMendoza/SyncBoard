import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';

const directorioActual = path.dirname(fileURLToPath(import.meta.url));
const rutaDistClientePorDefecto = path.resolve(
  directorioActual,
  '../../../cliente/dist',
);

export const crearAppExpress = (
  rutaClienteDist: string = rutaDistClientePorDefecto,
): Express => {
  const app = express();

  app.get('/salud', (_req, res) => {
    res.status(200).json({
      estado: 'ok',
      marcaTiempo: Date.now(),
    });
  });

  if (fs.existsSync(rutaClienteDist)) {
    app.use(express.static(rutaClienteDist));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(rutaClienteDist, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(200).json({
        servicio: 'SyncBoard',
        estado: 'servidor activo (compila paquetes/cliente para servir la interfaz web)',
      });
    });
  }

  return app;
};
