import { useEffect, useRef, useState } from 'react';
import type { PdfSource } from '../../lib/pdf/types';
import { PdfPage } from './PdfPage';

const PADDING = 32;

export function PdfViewer({
  source,
  page,
  terms,
  activeMatch,
}: {
  source: PdfSource;
  page: number;
  terms: string[];
  activeMatch: { page: number; ordinalInPage: number } | null;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const [first, setFirst] = useState<{ width: number; height: number } | null>(null);
  const numPages = source.numPages;
  const target = Number.isFinite(page) ? Math.min(Math.max(Math.trunc(page), 1), numPages) : 1;

  useEffect(() => {
    let live = true;
    source
      .getPage(1)
      .then((p) => live && setFirst(p.getSize(1)))
      .catch(() => live && setFirst({ width: 595, height: 842 }));
    return () => {
      live = false;
    };
  }, [source]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    setWidth(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => setWidth(el.clientWidth), 150);
    });
    ro.observe(el);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, []);

  const scale =
    first && width > 0 ? Math.min(Math.max((width - PADDING) / first.width, 0.4), 3) : 1;
  const ready = first !== null;

  useEffect(() => {
    if (!ready) return;
    const slot = scroller.current?.querySelector(`[data-page="${target}"]`);
    (slot as HTMLElement | null)?.scrollIntoView?.({ block: 'start' });
  }, [target, ready, source]);

  return (
    <div
      className="pdf-scroll"
      role="region"
      aria-label="PDF pages"
      tabIndex={0}
      ref={(el) => {
        scroller.current = el;
        setRoot((prev) => (prev === el ? prev : el));
      }}
    >
      {!first && <p className="pdf-loading">Loading pages…</p>}
      {first &&
        Array.from({ length: numPages }, (_, i) => i + 1).map((n) => (
          <PdfPage
            key={n}
            source={source}
            n={n}
            scale={scale}
            size={first}
            root={root}
            terms={terms}
            activeOrdinal={activeMatch && activeMatch.page === n ? activeMatch.ordinalInPage : null}
          />
        ))}
    </div>
  );
}
