import { Inject, Injectable } from '@nestjs/common';
import { spawn } from 'node:child_process';
import type { EventEmitter } from 'node:events';
import type { BackupResponse } from '@shared/contracts';
import { AppError } from '../common/app-error';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { BackupError, runBackup } from './backup';

export interface BackupRuntime {
  platform: string;
  spawn: (cmd: string, args: string[], opts: Record<string, unknown>) => EventEmitter;
}

/** Runs a backup for the Back up dialog and can show the last one in Windows Explorer. */
@Injectable()
export class BackupService {
  /** Replaced by tests so no process is started. */
  readonly runtime: BackupRuntime = {
    platform: process.platform,
    spawn: spawn as unknown as BackupRuntime['spawn'],
  };
  private last: string | undefined;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async backUp(folder: string): Promise<BackupResponse> {
    try {
      const result = await runBackup(this.config, folder);
      this.last = result.folder;
      return result;
    } catch (e) {
      if (e instanceof BackupError) throw new AppError(400, 'BACKUP_FAILED', e.message);
      throw e;
    }
  }

  /** Opens the folder of the last backup made by this server; the path never comes from a request. */
  async revealLast(): Promise<void> {
    if (this.last === undefined) throw new AppError(404, 'NOT_FOUND', 'No backup was made yet.');
    if (this.runtime.platform !== 'win32') {
      throw new AppError(501, 'REVEAL_UNSUPPORTED', 'Open folder works only on Windows.');
    }
    const folder = this.last;
    await new Promise<void>((resolve, reject) => {
      const child = this.runtime.spawn('explorer.exe', [folder], { stdio: 'ignore' });
      child.once('error', reject);
      // Explorer reports exit code 1 even when it opened the folder
      child.once('exit', (code: number | null) =>
        code === 0 || code === 1
          ? resolve()
          : reject(new Error(`explorer.exe exited with ${code}`)),
      );
    });
  }
}
