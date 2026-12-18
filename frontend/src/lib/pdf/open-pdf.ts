import * as pdfjs from 'pdfjs-dist';
import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import type { Cancellable, PdfPageSource, PdfSource, TextItemLite } from './types';
import { mapPdfError } from './map-error';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

function wrapPage(page: pdfjs.PDFPageProxy): PdfPageSource {
  let textContent: Promise<TextContent> | null = null;
  const content = () => (textContent ??= page.getTextContent());
  return {
    getSize(scale) {
      const v = page.getViewport({ scale });
      return { width: v.width, height: v.height };
    },
    async getItems() {
      const tc = await content();
      const out: TextItemLite[] = [];
      for (const it of tc.items) {
        if (!('str' in it)) continue;
        const t = it as TextItem;
        out.push({
          str: t.str,
          x: t.transform[4],
          y: t.transform[5],
          width: t.width,
          height: Math.hypot(t.transform[2], t.transform[3]),
          hasEOL: t.hasEOL,
        });
      }
      return out;
    },
    render(canvas, scale): Cancellable<void> {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: scale * dpr });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
      canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return { promise: Promise.resolve(), cancel() {} };
      const task = page.render({ canvasContext: ctx, viewport });
      return { promise: task.promise, cancel: () => task.cancel() };
    },
    renderTextLayer(container, scale): Cancellable<HTMLElement[]> {
      const viewport = page.getViewport({ scale });
      const divs: HTMLElement[] = [];
      let task: ReturnType<typeof pdfjs.renderTextLayer> | null = null;
      let cancelled = false;
      const promise = content().then(async (tc) => {
        if (cancelled) return divs;
        task = pdfjs.renderTextLayer({
          textContentSource: tc,
          container,
          viewport,
          textDivs: divs,
        });
        await task.promise;
        return divs;
      });
      return {
        promise,
        cancel() {
          cancelled = true;
          task?.cancel();
        },
      };
    },
  };
}

export async function openPdf(url: string): Promise<PdfSource> {
  const task = pdfjs.getDocument({ url, disableAutoFetch: true, rangeChunkSize: 262144 });
  let doc: pdfjs.PDFDocumentProxy;
  try {
    doc = await task.promise;
  } catch (err) {
    throw mapPdfError(err);
  }
  return {
    numPages: doc.numPages,
    async getPage(n) {
      return wrapPage(await doc.getPage(n));
    },
    destroy() {
      void task.destroy();
    },
  };
}
