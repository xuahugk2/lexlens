import type { TextItemLite } from '../highlight';

export type { TextItemLite };

export interface Cancellable<T> {
  promise: Promise<T>;
  cancel(): void;
}

/** What the viewer needs from one PDF page. */
export interface PdfPageSource {
  getSize(scale: number): { width: number; height: number };
  getItems(): Promise<TextItemLite[]>;
  /** Draws the page into the canvas; the canvas element is sized for the device pixel ratio. */
  render(canvas: HTMLCanvasElement, scale: number): Cancellable<void>;
  /** Builds the text layer; resolves to one element per item of `getItems()`, in the same order. */
  renderTextLayer(container: HTMLElement, scale: number): Cancellable<HTMLElement[]>;
}

export interface PdfSource {
  numPages: number;
  getPage(n: number): Promise<PdfPageSource>;
  destroy(): void;
}

export type PdfLoadReason = 'missing' | 'password' | 'corrupt';

export class PdfLoadError extends Error {
  constructor(readonly reason: PdfLoadReason) {
    super(`PDF load failed: ${reason}`);
  }
}
