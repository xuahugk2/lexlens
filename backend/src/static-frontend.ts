import type { INestApplication } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Serves the built frontend from the API server (one command, one port). Any GET or HEAD
 * that is not under /api gets index.html so client-side URLs survive a reload.
 * Returns false, with one warning line, when the frontend has not been built.
 */
export function serveFrontend(app: INestApplication, distDir: string): boolean {
  const indexFile = join(distDir, 'index.html');
  if (!existsSync(indexFile)) {
    new Logger('Frontend').warn('Frontend not built: run npm run build');
    return false;
  }
  const server = app.getHttpAdapter().getInstance() as Express;
  server.use(express.static(distDir, { index: 'index.html' }));
  server.use((req: Request, res: Response, next: NextFunction) => {
    const isPageRequest =
      (req.method === 'GET' || req.method === 'HEAD') && !/^\/api(\/|$)/.test(req.path);
    if (isPageRequest) res.sendFile(indexFile);
    else next();
  });
  return true;
}
