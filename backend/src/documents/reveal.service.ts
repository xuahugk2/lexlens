import { Injectable } from '@nestjs/common';
import { spawn } from 'node:child_process';
import type { EventEmitter } from 'node:events';
import { AppError } from '../common/app-error';
import { DocumentsService } from './documents.service';

export interface RevealRuntime {
  platform: string;
  spawn: (cmd: string, args: string[], opts: Record<string, unknown>) => EventEmitter;
}

/** Shows a stored PDF in Windows Explorer. The path comes only from the database. */
@Injectable()
export class RevealService {
  /** Replaced by tests so no process is started. */
  readonly runtime: RevealRuntime = {
    platform: process.platform,
    spawn: spawn as unknown as RevealRuntime['spawn'],
  };

  constructor(private readonly documents: DocumentsService) {}

  async reveal(id: number): Promise<void> {
    const info = await this.documents.fileInfo(id);
    if (this.runtime.platform !== 'win32') {
      throw new AppError(501, 'REVEAL_UNSUPPORTED', 'Open folder works only on Windows.');
    }
    await new Promise<void>((resolve, reject) => {
      const child = this.runtime.spawn('explorer.exe', ['/select,', info.path], {
        // no windowsHide: it would hide the Explorer window that this call is meant to show
        stdio: 'ignore',
      });
      child.once('error', reject);
      // Explorer reports exit code 1 even when it opened the folder
      child.once('exit', (code: number | null) =>
        code === 0 || code === 1 ? resolve() : reject(new Error(`explorer.exe exited with ${code}`)),
      );
    });
  }
}
