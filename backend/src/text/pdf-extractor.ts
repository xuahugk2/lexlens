import { toNfc } from './normalize';

export class PdfReadError extends Error {
  constructor(
    readonly reason: 'corrupt' | 'password',
    message: string,
  ) {
    super(message);
    this.name = 'PdfReadError';
  }
}

interface TextItem {
  str: string;
  transform: number[];
  width: number;
}
interface PdfPage {
  getTextContent(): Promise<{ items: unknown[] }>;
  cleanup(): void;
}
interface PdfDocument {
  numPages: number;
  getPage(n: number): Promise<PdfPage>;
  destroy(): Promise<void>;
}
interface PdfJs {
  getDocument(src: Record<string, unknown>): { promise: Promise<PdfDocument> };
}

// pdfjs-dist 3.11.x is the last CommonJS release; the legacy build runs in Node without a worker.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfjs = require('pdfjs-dist/legacy/build/pdf.js') as PdfJs;

const LINE_TOLERANCE = 2.5;
const AVERAGE_CHARS_THRESHOLD = 50;

function isTextItem(x: unknown): x is TextItem {
  return (
    typeof x === 'object' &&
    x !== null &&
    typeof (x as TextItem).str === 'string' &&
    Array.isArray((x as TextItem).transform)
  );
}

/** Groups the text items of a page into lines (top to bottom, left to right). */
function pageToText(items: unknown[]): string {
  const rows: { y: number; parts: { x: number; width: number; str: string }[] }[] = [];
  for (const it of items) {
    if (!isTextItem(it) || it.str.length === 0) continue;
    const x = it.transform[4];
    const y = it.transform[5];
    let row = rows.find((r) => Math.abs(r.y - y) <= LINE_TOLERANCE);
    if (!row) {
      row = { y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x, width: it.width, str: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows
    .map((row) => {
      row.parts.sort((a, b) => a.x - b.x);
      let line = '';
      let prevEnd = 0;
      row.parts.forEach((p, i) => {
        const gap = p.x - prevEnd;
        if (i > 0 && gap > 1.5 && !line.endsWith(' ') && !p.str.startsWith(' ')) line += ' ';
        line += p.str;
        prevEnd = p.x + p.width;
      });
      return toNfc(line).trim();
    })
    .filter((l) => l.length > 0)
    .join('\n');
}

export async function extractPages(data: Buffer, maxPages = Infinity): Promise<string[]> {
  let doc: PdfDocument;
  try {
    doc = await pdfjs.getDocument({
      data: new Uint8Array(data),
      useSystemFonts: false,
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    }).promise;
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') {
      throw new PdfReadError('password', 'The PDF is password-protected.');
    }
    throw new PdfReadError('corrupt', 'The PDF is corrupt and cannot be read.');
  }
  try {
    const pages: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push(pageToText(content.items));
      page.cleanup();
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    return pages;
  } catch {
    throw new PdfReadError('corrupt', 'The PDF is corrupt and cannot be read.');
  } finally {
    await doc.destroy().catch(() => undefined);
  }
}

/** True when the average text per page is under 50 characters (or there are no pages). */
export function isTextless(pages: string[]): boolean {
  if (pages.length === 0) return true;
  const total = pages.reduce((sum, p) => sum + p.length, 0);
  return total / pages.length < AVERAGE_CHARS_THRESHOLD;
}

/** NFC text of page 1 only (empty for a document without pages); throws `PdfReadError`. */
export async function extractFirstPage(data: Buffer): Promise<string> {
  return (await extractPages(data, 1))[0] ?? '';
}
