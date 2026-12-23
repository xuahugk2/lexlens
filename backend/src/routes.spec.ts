import type { INestApplication } from '@nestjs/common';
import type { ApiEndpoints } from '@shared/contracts';
import { createTestApp } from './test-support/test-app';

/** Which phase implements each route of the contract. A new contract key fails to compile until listed. */
const PHASE: Record<
  keyof ApiEndpoints,
  '1a' | '1b' | '3' | '5a' | '5b' | '5c' | 'copy' | 'next' | 'backup'
> = {
  'GET /api/health': '1a',
  'GET /api/facets': '1b',
  'GET /api/search': '1b',
  'GET /api/documents/:id': '1b',
  'POST /api/documents': '1b',
  'PATCH /api/documents/:id': '1b',
  'DELETE /api/documents/:id': '1b',
  'GET /api/documents/:id/file': '1b',
  'POST /api/documents/:id/reveal': '3',
  'POST /api/documents/suggestion': '5a',
  'GET /api/documents/:id/metadata-suggestion': '5a',
  'POST /api/documents/rescan': '5b',
  'POST /api/documents/rescan/delete': '5b',
  'POST /api/index/rebuild': '5c',
  'GET /api/units/:id': 'copy',
  'GET /api/documents/needs-metadata': 'next',
  'GET /api/index/status': '1b',
  'POST /api/backup': 'backup',
  'POST /api/backup/reveal': 'backup',
};

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

function registeredRoutes(app: INestApplication): string[] {
  const instance = app.getHttpAdapter().getInstance() as { router: { stack: Layer[] } };
  const out: string[] = [];
  for (const layer of instance.router.stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) {
      out.push(`${method.toUpperCase()} ${layer.route.path}`);
    }
  }
  return out;
}

describe('route table', () => {
  it('registers exactly the contract routes of the phases done so far', async () => {
    const { app } = await createTestApp();
    try {
      const expected = Object.entries(PHASE)
        .filter(([, phase]) =>
          ['1a', '1b', '3', '5a', '5b', '5c', 'copy', 'next', 'backup'].includes(phase),
        )
        .map(([key]) => key)
        .sort();
      const actual = registeredRoutes(app)
        .filter((r) => r.includes('/api/') && !r.includes('/api/docs'))
        .sort();
      expect(actual).toEqual(expected);
    } finally {
      await app.close();
    }
  });
});
