import 'reflect-metadata';
import { bootstrap } from './bootstrap';
import { BIND_HOST } from './config/app-config';

bootstrap()
  .then((app) => {
    const { port } = app.getHttpServer().address() as { port: number };
    console.log(`LexLens backend listening on http://${BIND_HOST}:${port}`);
  })
  .catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
