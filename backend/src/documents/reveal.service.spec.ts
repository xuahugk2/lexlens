import { EventEmitter } from 'node:events';
import { RevealService, RevealRuntime } from './reveal.service';
import type { DocumentsService } from './documents.service';

function fakeChild(exit: number | Error) {
  const child = new EventEmitter();
  setImmediate(() => {
    if (exit instanceof Error) child.emit('error', exit);
    else child.emit('exit', exit);
  });
  return child;
}

function make(platform: string, exit: number | Error = 0, fileInfo?: () => Promise<unknown>) {
  const calls: Array<{ cmd: string; args: string[]; opts: Record<string, unknown> }> = [];
  const runtime: RevealRuntime = {
    platform,
    spawn: ((cmd: string, args: string[], opts: Record<string, unknown>) => {
      calls.push({ cmd, args, opts });
      return fakeChild(exit);
    }) as unknown as RevealRuntime['spawn'],
  };
  const documents = {
    fileInfo: fileInfo ?? (async () => ({ path: 'C:\\store\\documents\\ab\\1.pdf', size: 1, fileName: 'x.pdf' })),
  } as unknown as DocumentsService;
  const service = new RevealService(documents);
  Object.assign(service.runtime, runtime);
  return { service, calls };
}

describe('RevealService', () => {
  it('spawns explorer.exe with an args array and no shell on win32', async () => {
    const { service, calls } = make('win32');
    await service.reveal(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].cmd).toBe('explorer.exe');
    expect(calls[0].args).toEqual(['/select,', 'C:\\store\\documents\\ab\\1.pdf']);
    expect(calls[0].opts.shell).toBeUndefined();
    // windowsHide would hide the Explorer window itself
    expect(calls[0].opts.windowsHide).toBeFalsy();
  });

  it('treats Explorer exit code 1 as success', async () => {
    await expect(make('win32', 1).service.reveal(1)).resolves.toBeUndefined();
  });

  it('rejects on another exit code and on a spawn error', async () => {
    await expect(make('win32', 2).service.reveal(1)).rejects.toThrow();
    await expect(make('win32', new Error('ENOENT')).service.reveal(1)).rejects.toThrow();
  });

  it.each(['linux', 'darwin'])('answers 501 REVEAL_UNSUPPORTED on %s without spawning', async (p) => {
    const { service, calls } = make(p);
    await expect(service.reveal(1)).rejects.toMatchObject({
      code: 'REVEAL_UNSUPPORTED',
      status: 501,
      message: 'Open folder works only on Windows.',
    });
    expect(calls).toHaveLength(0);
  });

  it('passes NOT_FOUND and FILE_MISSING through without spawning', async () => {
    const err = Object.assign(new Error('The PDF file is missing from storage. Run Rescan storage.'), {
      code: 'FILE_MISSING',
    });
    const { service, calls } = make('win32', 0, async () => {
      throw err;
    });
    await expect(service.reveal(1)).rejects.toBe(err);
    expect(calls).toHaveLength(0);
  });
});
