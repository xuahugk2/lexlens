import PDFDocument from 'pdfkit';
import { join } from 'node:path';

const FONT = join(require.resolve('dejavu-fonts-ttf/package.json'), '..', 'ttf', 'DejaVuSans.ttf');

export interface BuildPdfOptions {
  password?: string;
  fontSize?: number;
}

/** Test helper: builds a PDF with one page per string; lines are split on "\n". */
export function buildPdf(pages: string[], opts: BuildPdfOptions = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const fontSize = opts.fontSize ?? 11;
    const doc = new PDFDocument({
      autoFirstPage: false,
      margin: 40,
      ...(opts.password ? { userPassword: opts.password, ownerPassword: opts.password } : {}),
    });
    doc.registerFont('body', FONT);
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    for (const page of pages) {
      doc.addPage();
      doc.fontSize(fontSize);
      let y = 50;
      doc.font('body');
      for (const line of page.normalize('NFC').split('\n')) {
        if (line.length > 0) doc.text(line, 40, y, { lineBreak: false });
        y += fontSize + 5;
      }
    }
    doc.end();
  });
}
