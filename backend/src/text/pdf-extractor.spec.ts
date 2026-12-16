import { buildPdf } from '../test-support/pdf-builder';
import { PdfReadError, extractPages, isTextless } from './pdf-extractor';

describe('extractPages', () => {
  it('extracts one NFC string per page, lines in order', async () => {
    const pages = await extractPages(
      await buildPdf(['Điều 1. Phạm vi điều chỉnh\nNội dung một', 'Điều 2. Nhiệm vụ']),
    );
    expect(pages).toHaveLength(2);
    expect(pages[0].split('\n')).toEqual(['Điều 1. Phạm vi điều chỉnh', 'Nội dung một']);
    expect(pages[1]).toBe('Điều 2. Nhiệm vụ');
    expect(pages[0]).toBe(pages[0].normalize('NFC'));
  });

  it('treats a PDF of blank pages as textless', async () => {
    const pages = await extractPages(await buildPdf(['', '']));
    expect(pages).toHaveLength(2);
    expect(isTextless(pages)).toBe(true);
    expect(isTextless(['x'.repeat(200)])).toBe(false);
    expect(isTextless([])).toBe(true);
  });

  it('throws PdfReadError corrupt for garbage', async () => {
    await expect(extractPages(Buffer.from('%PDF-1.4 garbage'))).rejects.toMatchObject({
      name: 'PdfReadError',
      reason: 'corrupt',
    });
    await expect(extractPages(Buffer.from([1, 2, 3, 4, 5, 6]))).rejects.toBeInstanceOf(
      PdfReadError,
    );
  });

  it('throws PdfReadError password for a protected PDF', async () => {
    const data = await buildPdf(['secret'], { password: 'pw' });
    await expect(extractPages(data)).rejects.toMatchObject({ reason: 'password' });
  });

  it('does not block the event loop', async () => {
    const data = await buildPdf(Array.from({ length: 30 }, (_, i) => `Trang ${i}\nNội dung`));
    let ticked = false;
    setImmediate(() => (ticked = true));
    const p = extractPages(data);
    let tickedBeforeDone = false;
    void p.then(() => (tickedBeforeDone = ticked));
    await p;
    expect(tickedBeforeDone).toBe(true);
  });
});
