import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfViewer } from './PdfViewer';
import { fakePdf } from '../../test-support/fake-pdf';
import type { TextItemLite } from '../../lib/highlight';

const item = (str: string, y = 100, hasEOL = false): TextItemLite => ({
  str,
  x: 0,
  y,
  width: str.length * 5,
  height: 10,
  hasEOL,
});

let observers: Array<{ el: Element; cb: IntersectionObserverCallback }> = [];
const scrollIntoView = vi.fn();

function show(el: Element, on = true) {
  const o = observers.find((x) => x.el === el)!;
  act(() =>
    o.cb(
      [{ isIntersecting: on, target: el } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    ),
  );
}

beforeEach(() => {
  observers = [];
  scrollIntoView.mockClear();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private cb: IntersectionObserverCallback) {}
      observe(el: Element) {
        observers.push({ el, cb: this.cb });
      }
      disconnect() {}
      unobserve() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const slot = (c: HTMLElement, n: number) => c.querySelector(`[data-page="${n}"]`)!;
const marks = (el: Element) => [...el.querySelectorAll('mark')].map((m) => m.textContent);

describe('PdfViewer', () => {
  it('makes a slot per page but renders only the visible ones', async () => {
    const pdf = fakePdf(Array.from({ length: 200 }, () => [item('Giết người')]));
    const { container } = render(
      <PdfViewer source={pdf} page={1} terms={['giet']} activeMatch={null} />,
    );
    await waitFor(() => expect(container.querySelectorAll('.pdf-page')).toHaveLength(200));
    expect(pdf.calls.renders).toHaveLength(0);
    show(slot(container, 1));
    show(slot(container, 2));
    await waitFor(() => expect(pdf.calls.renders).toEqual([1, 2]));
  });

  it('marks the unaccented terms in accented text', async () => {
    const pdf = fakePdf([[item('Tội Giết người khác')]]);
    const { container } = render(
      <PdfViewer source={pdf} page={1} terms={['giet', 'nguoi']} activeMatch={null} />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(marks(container)).toEqual(['Giết', 'người']));
  });

  it('marks a phrase wrapped over two lines in both items', async () => {
    const pdf = fakePdf([[item('tội giết', 100, true), item('người khác', 80)]]);
    const { container } = render(
      <PdfViewer source={pdf} page={1} terms={['toi giet nguoi']} activeMatch={null} />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(marks(container)).toEqual(['tội giết', 'người']));
  });

  it('flags only the active match and scrolls to it', async () => {
    const pdf = fakePdf([[item('giết'), item('giết', 80)]]);
    const { container } = render(
      <PdfViewer
        source={pdf}
        page={1}
        terms={['giet']}
        activeMatch={{ page: 1, ordinalInPage: 1 }}
      />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(container.querySelectorAll('mark')).toHaveLength(2));
    const active = container.querySelectorAll('mark[data-active="true"]');
    expect(active).toHaveLength(1);
    expect((active[0] as HTMLElement).dataset.match).toBe('1');
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('scrolls to the slot of the page and clamps odd page numbers', async () => {
    const pdf = fakePdf([[item('a')], [item('b')], [item('c')]]);
    const { container, rerender } = render(
      <PdfViewer source={pdf} page={2} terms={[]} activeMatch={null} />,
    );
    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(scrollIntoView.mock.contexts.at(-1)).toBe(slot(container, 2));
    for (const p of [0, 99999, NaN, -4]) {
      expect(() =>
        rerender(<PdfViewer source={pdf} page={p} terms={[]} activeMatch={null} />),
      ).not.toThrow();
    }
    rerender(<PdfViewer source={pdf} page={99999} terms={[]} activeMatch={null} />);
    await waitFor(() => expect(scrollIntoView.mock.contexts.at(-1)).toBe(slot(container, 3)));
  });

  it('does not jump back to the active match when its page is drawn again', async () => {
    const pdf = fakePdf([[item('giết')]]);
    const { container } = render(
      <PdfViewer
        source={pdf}
        page={1}
        terms={['giet']}
        activeMatch={{ page: 1, ordinalInPage: 0 }}
      />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(container.querySelector('mark[data-active="true"]')).toBeTruthy());
    show(slot(container, 1), false);
    await waitFor(() => expect(container.querySelectorAll('mark')).toHaveLength(0));
    scrollIntoView.mockClear();
    show(slot(container, 1));
    await waitFor(() => expect(container.querySelector('mark[data-active="true"]')).toBeTruthy());
    const marks = scrollIntoView.mock.contexts.filter((c) => (c as HTMLElement).tagName === 'MARK');
    expect(marks).toHaveLength(0);
  });

  it('cancels pending work on unmount', async () => {
    const pdf = fakePdf([[item('giết')]]);
    const { container, unmount } = render(
      <PdfViewer source={pdf} page={1} terms={['giet']} activeMatch={null} />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(pdf.calls.renders).toEqual([1]));
    unmount();
    expect(pdf.calls.cancelled).toBeGreaterThanOrEqual(2);
  });

  it('still shows a page whose text cannot be read, without marks', async () => {
    const pdf = fakePdf([[item('giết')]], [1]);
    const { container } = render(
      <PdfViewer source={pdf} page={1} terms={['giet']} activeMatch={null} />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(pdf.calls.renders).toEqual([1]));
    expect(container.querySelectorAll('mark')).toHaveLength(0);
  });

  it('treats text as text, never as HTML', async () => {
    const pdf = fakePdf([[item('giết <img src=x onerror=alert(1)>')]]);
    const { container } = render(
      <PdfViewer source={pdf} page={1} terms={['giet']} activeMatch={null} />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(marks(container)).toEqual(['giết']));
    expect(container.querySelector('img')).toBeNull();
  });

  it('re-marks a rendered page when the terms change without drawing again', async () => {
    const pdf = fakePdf([[item('giết người')]]);
    const { container, rerender } = render(
      <PdfViewer source={pdf} page={1} terms={['giet']} activeMatch={null} />,
    );
    await waitFor(() => expect(container.querySelector('.pdf-page')).toBeTruthy());
    show(slot(container, 1));
    await waitFor(() => expect(marks(container)).toEqual(['giết']));
    rerender(<PdfViewer source={pdf} page={1} terms={['nguoi']} activeMatch={null} />);
    await waitFor(() => expect(marks(container)).toEqual(['người']));
    expect(pdf.calls.renders).toEqual([1]);
  });
});
