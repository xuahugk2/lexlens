import type { Cancellable, PdfPageSource, PdfSource, TextItemLite } from '../lib/pdf/types';

export interface FakePdfCalls {
  renders: number[];
  cancelled: number;
  destroyed: boolean;
  itemReads: number[];
}

/** A PdfSource over plain items, for tests; records what the viewer asked of it. */
export function fakePdf(
  pages: TextItemLite[][],
  failItems: number[] = [],
): PdfSource & { calls: FakePdfCalls } {
  const calls: FakePdfCalls = { renders: [], cancelled: 0, destroyed: false, itemReads: [] };
  const make = (n: number): PdfPageSource => ({
    getSize: (scale) => ({ width: 600 * scale, height: 800 * scale }),
    async getItems() {
      calls.itemReads.push(n);
      if (failItems.includes(n)) throw new Error('unreadable page');
      return pages[n - 1];
    },
    render(): Cancellable<void> {
      calls.renders.push(n);
      return {
        promise: new Promise(() => undefined),
        cancel: () => void calls.cancelled++,
      };
    },
    renderTextLayer(container): Cancellable<HTMLElement[]> {
      const divs = pages[n - 1].map((it) => {
        const span = document.createElement('span');
        span.textContent = it.str;
        container.append(span);
        return span;
      });
      return { promise: Promise.resolve(divs), cancel: () => void calls.cancelled++ };
    },
  });
  return {
    numPages: pages.length,
    getPage: async (n) => make(n),
    destroy: () => {
      calls.destroyed = true;
    },
    calls,
  };
}
