import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildHighlightRegex,
  buildPageText,
  findMatches,
  segmentsByItem,
  type TextItemLite,
} from '../../lib/highlight';
import type { PdfSource } from '../../lib/pdf/types';

interface Layer {
  divs: HTMLElement[];
  items: TextItemLite[];
}

/** Marks the matches inside the text-layer elements; plain text nodes only, never HTML. */
function applyMarks(
  layer: Layer,
  terms: string[],
  activeOrdinal: number | null,
): HTMLElement | null {
  const { divs, items } = layer;
  if (divs.length !== items.length) return null;
  const { text, starts } = buildPageText(items);
  const segs = segmentsByItem(starts, items, findMatches(text, buildHighlightRegex(terms)));
  let active: HTMLElement | null = null;
  items.forEach((item, i) => {
    const div = divs[i];
    const list = segs[i];
    if (list.length === 0) {
      if (div.firstElementChild) div.textContent = item.str;
      return;
    }
    const nodes: Node[] = [];
    let pos = 0;
    for (const s of list) {
      if (s.from > pos) nodes.push(document.createTextNode(item.str.slice(pos, s.from)));
      const mark = document.createElement('mark');
      mark.textContent = item.str.slice(s.from, s.to);
      mark.dataset.match = String(s.matchIndex);
      if (s.matchIndex === activeOrdinal) {
        mark.dataset.active = 'true';
        active ??= mark;
      }
      nodes.push(mark);
      pos = s.to;
    }
    if (pos < item.str.length) nodes.push(document.createTextNode(item.str.slice(pos)));
    div.replaceChildren(...nodes);
  });
  return active;
}

export function PdfPage({
  source,
  n,
  scale,
  size,
  root,
  terms,
  activeOrdinal,
}: {
  source: PdfSource;
  n: number;
  scale: number;
  /** Size at scale 1 until this page's own size is known. */
  size: { width: number; height: number };
  root: HTMLElement | null;
  terms: string[];
  activeOrdinal: number | null;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layerEl = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');
  const [ownSize, setOwnSize] = useState<{ width: number; height: number } | null>(null);
  const [layer, setLayer] = useState<Layer | null>(null);
  const scrolledFor = useRef<number | null>(null);
  const termKey = JSON.stringify(terms);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableTerms = useMemo(() => terms, [termKey]);

  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) setVisible(e.isIntersecting);
      },
      { root, rootMargin: '200% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    const cancels: Array<() => void> = [];
    const canvasEl = canvas.current;
    const layerNode = layerEl.current;
    (async () => {
      let page;
      try {
        page = await source.getPage(n);
      } catch {
        return;
      }
      if (!live || !canvasEl || !layerNode) return;
      setOwnSize(page.getSize(1));
      const drawing = page.render(canvasEl, scale);
      cancels.push(drawing.cancel);
      drawing.promise.catch(() => undefined);
      layerNode.replaceChildren();
      const text = page.renderTextLayer(layerNode, scale);
      cancels.push(text.cancel);
      const [divs, items] = await Promise.all([
        text.promise.catch(() => [] as HTMLElement[]),
        page.getItems().catch(() => [] as TextItemLite[]),
      ]);
      if (live) setLayer({ divs, items });
    })();
    return () => {
      live = false;
      cancels.forEach((c) => c());
      if (canvasEl) {
        canvasEl.width = 0;
        canvasEl.height = 0;
      }
      layerNode?.replaceChildren();
      setLayer(null);
    };
  }, [visible, source, n, scale]);

  useEffect(() => {
    if (!layer) return;
    const active = applyMarks(layer, stableTerms, activeOrdinal);
    // scroll when the active match changes, not each time this page is drawn again
    if (active && scrolledFor.current !== activeOrdinal) {
      scrolledFor.current = activeOrdinal;
      active.scrollIntoView?.({ block: 'center', inline: 'nearest' });
    }
  }, [layer, stableTerms, activeOrdinal]);

  useEffect(() => {
    if (activeOrdinal === null) scrolledFor.current = null;
  }, [activeOrdinal]);

  const base = ownSize ?? size;
  return (
    <div
      className="pdf-page"
      data-page={n}
      ref={slot}
      style={{ width: base.width * scale, height: base.height * scale }}
    >
      <canvas ref={canvas} width={0} height={0} aria-hidden="true" />
      <div className="textLayer" ref={layerEl} style={{ ['--scale-factor' as string]: scale }} />
      <span className="pdf-page-number">{n}</span>
    </div>
  );
}
