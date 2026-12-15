import type { RequestHandler } from 'express';
import type { AppConfig } from '../config/app-config';
import { buildApiError } from './build-api-error';

export function allowedHosts(config: Pick<AppConfig, 'port' | 'frontendDevPort'>): string[] {
  return [config.port, config.frontendDevPort].flatMap((port) => [
    `localhost:${port}`,
    `127.0.0.1:${port}`,
  ]);
}

function hostOfOrigin(origin: string): string | null {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return null; // includes the literal "null" sent by sandboxed pages
  }
}

/** Rejects requests whose Host, or Origin when present, is not one of the local addresses. */
export function originProtection(hosts: string[]): RequestHandler {
  return (req, res, next) => {
    const host = (req.headers.host ?? '').toLowerCase();
    const origin = req.headers.origin;
    const originHost = origin === undefined ? null : hostOfOrigin(origin);
    const hostOk = hosts.includes(host);
    const originOk = origin === undefined || (originHost !== null && hosts.includes(originHost));
    if (hostOk && originOk) {
      next();
      return;
    }
    res
      .status(403)
      .json(buildApiError(403, 'Requests from other origins are not allowed.', 'FOREIGN_ORIGIN'));
  };
}
