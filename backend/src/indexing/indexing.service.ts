import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import type { IndexStatusResponse } from '@shared/contracts';
import { readFile } from 'node:fs/promises';
import { DocumentsRepository } from '../documents/documents.repository';
import { StorageService } from '../storage/storage.service';
import { PdfReadError, extractPages, isTextless } from '../text/pdf-extractor';
import { splitIntoUnits } from '../text/split-units';

@Injectable()
export class IndexingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('IndexingService');
  private readonly queue: number[] = [];
  private running: number | null = null;
  private runningCancelled = false;
  private looping = false;
  private idleWaiters: (() => void)[] = [];
  private onIndexed: (documentId: number) => void = () => undefined;

  constructor(
    private readonly repo: DocumentsRepository,
    private readonly storage: StorageService,
  ) {}

  onApplicationBootstrap(): void {
    for (const id of this.repo.listPendingIds()) this.enqueue(id);
  }

  /** Shutdown: drop queued jobs and let the running one finish before the database closes. */
  async onModuleDestroy(): Promise<void> {
    this.queue.length = 0;
    await this.idle();
  }

  /** Called after a document reaches a final status (done, need_ocr or failed). */
  setIndexedListener(fn: (documentId: number) => void): void {
    this.onIndexed = fn;
  }

  enqueue(id: number): void {
    if (this.running === id && !this.runningCancelled) return;
    if (this.queue.includes(id)) return;
    this.queue.push(id);
    void this.loop();
  }

  cancel(id: number): void {
    const i = this.queue.indexOf(id);
    if (i >= 0) this.queue.splice(i, 1);
    if (this.running === id) this.runningCancelled = true;
  }

  status(): IndexStatusResponse {
    return { pending: this.repo.countPending(), rebuilding: false };
  }

  idle(): Promise<void> {
    if (!this.looping && this.queue.length === 0) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  private async loop(): Promise<void> {
    if (this.looping) return;
    this.looping = true;
    try {
      while (this.queue.length > 0) {
        const id = this.queue.shift() as number;
        this.running = id;
        this.runningCancelled = false;
        try {
          await this.process(id);
        } catch (e) {
          this.logger.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
          this.markFailed(id, 'Indexing failed.');
        }
        this.running = null;
      }
    } finally {
      this.looping = false;
      const waiters = this.idleWaiters;
      this.idleWaiters = [];
      waiters.forEach((w) => w());
    }
  }

  private markFailed(id: number, reason: string): void {
    if (!this.repo.findById(id) || this.runningCancelled) return;
    this.repo.setIndexResult(id, { status: 'failed', error: reason, pageCount: null });
    this.notify(id);
  }

  /** Tells the search index that the document's rows changed (any final status). */
  private notify(id: number): void {
    try {
      this.onIndexed(id);
    } catch (e) {
      this.logger.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
    }
  }

  private async process(id: number): Promise<void> {
    const row = this.repo.findById(id);
    if (!row) return;

    let data: Buffer;
    try {
      data = await readFile(this.storage.resolve(row.file_path));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        this.markFailed(id, 'The PDF file is missing from storage.');
        return;
      }
      throw e;
    }

    let pages: string[];
    try {
      pages = await extractPages(data);
    } catch (e) {
      if (e instanceof PdfReadError) {
        this.markFailed(id, e.message);
        return;
      }
      throw e;
    }

    if (this.runningCancelled || !this.repo.findById(id)) return;

    if (isTextless(pages)) {
      this.repo.replaceSections(id, []);
      this.repo.setIndexResult(id, { status: 'need_ocr', error: null, pageCount: pages.length });
      this.notify(id);
      return;
    }
    this.repo.replaceSections(id, splitIntoUnits(pages));
    this.repo.setIndexResult(id, { status: 'done', error: null, pageCount: pages.length });
    this.notify(id);
  }
}
