import { useEffect, useState } from 'react';
import { buildPageText, type TextItemLite } from '../lib/highlight';
import type { PdfSource } from '../lib/pdf/types';

interface Pages {
  source: PdfSource | null;
  texts: string[];
  items: TextItemLite[][];
  done: boolean;
}

const EMPTY: Pages = { source: null, texts: [], items: [], done: false };
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Reads the text of every page in the background, one page at a time. */
export function usePageTexts(source: PdfSource | null) {
  const [pages, setPages] = useState<Pages>(EMPTY);

  useEffect(() => {
    if (!source) return;
    let live = true;
    const texts: string[] = Array.from({ length: source.numPages }, () => '');
    const items: TextItemLite[][] = Array.from({ length: source.numPages }, () => []);
    (async () => {
      for (let n = 1; n <= source.numPages && live; n++) {
        try {
          const list = await (await source.getPage(n)).getItems();
          items[n - 1] = list;
          texts[n - 1] = buildPageText(list).text;
        } catch {
          // a page that cannot be read counts as empty
        }
        if (!live) return;
        if (n % 10 === 0) setPages({ source, texts: [...texts], items: [...items], done: false });
        await tick();
      }
      if (live) setPages({ source, texts: [...texts], items: [...items], done: true });
    })();
    return () => {
      live = false;
    };
  }, [source]);

  const mine = pages.source === source && source !== null ? pages : EMPTY;
  return { pages: mine.texts, items: mine.items, done: mine.done };
}
