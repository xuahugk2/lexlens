import { toNfc } from './normalize';

export interface UnitDraft {
  kind: 'article' | 'page' | 'preamble';
  label: string;
  heading: string;
  pageStart: number;
  pageEnd: number;
  ordinal: number;
  text: string;
}

const HEADING = /^Điều (\d{1,4})([a-zđ]?)\.(?:\s*(\S.*))?$/;
const PAGE_NUMBER_LINES = [
  /^\d{1,4}$/,
  /^[-–—]\s*\d{1,4}\s*[-–—]$/,
  /^(trang|page)\s+\d+(\s*\/\s*\d+)?$/i,
];
const EDGE = 2;
const REPEAT_SHARE = 0.6;
const MIN_PAGES_FOR_REPEATS = 4;
const MAX_NOISE_LENGTH = 80;
const MIN_ARTICLES = 3;

function pageLines(page: string): string[] {
  return toNfc(page)
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);
}

function shape(line: string): string {
  return line.trim().replace(/\d+/g, '#');
}

/** Lines of each page with page numbers and repeated headers/footers removed (page edges only). */
export function stripPageNoise(pages: string[]): string[][] {
  const lines = pages.map(pageLines);
  const edgeKey = (i: number, n: number): string | undefined =>
    i < EDGE ? `top${i}` : i >= n - EDGE ? `bottom${n - 1 - i}` : undefined;

  const counts = new Map<string, number>();
  if (lines.length >= MIN_PAGES_FOR_REPEATS) {
    for (const pl of lines) {
      pl.forEach((line, i) => {
        const pos = edgeKey(i, pl.length);
        if (!pos || line.trim().length > MAX_NOISE_LENGTH || HEADING.test(line.trim())) return;
        const key = `${pos}|${shape(line)}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      });
    }
  }
  const repeated = new Set(
    [...counts].filter(([, c]) => c >= lines.length * REPEAT_SHARE).map(([k]) => k),
  );

  return lines.map((pl) =>
    pl.filter((line, i) => {
      const pos = edgeKey(i, pl.length);
      if (!pos) return true;
      const t = line.trim();
      if (PAGE_NUMBER_LINES.some((re) => re.test(t))) return false;
      return !repeated.has(`${pos}|${shape(line)}`);
    }),
  );
}

interface Line {
  text: string;
  page: number;
}

interface Segment {
  heading: RegExpExecArray | null;
  lines: Line[];
}

const MAX_TITLE_CONTINUATIONS = 3;

/**
 * An Article title the PDF wrapped continues on the next lines, which start in lower case.
 * Body lines start with a capital, a number ("1.") or a lettered point ("a)"), so they stop it.
 */
function fullHeading(seg: Segment): string {
  const parts = [(seg.heading?.[3] ?? '').trim()];
  for (const line of seg.lines.slice(1, 1 + MAX_TITLE_CONTINUATIONS)) {
    const t = line.text.trim();
    if (!/^\p{Ll}/u.test(t) || /^\p{Ll}\)/u.test(t)) break;
    parts.push(t);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function splitIntoUnits(pages: string[]): UnitDraft[] {
  const cleaned = stripPageNoise(pages);
  const all: Line[] = cleaned.flatMap((pl, idx) => pl.map((text) => ({ text, page: idx + 1 })));
  if (all.length === 0) return [];

  const segments: Segment[] = [{ heading: null, lines: [] }];
  for (const line of all) {
    const m = HEADING.exec(line.text.trim());
    if (m) segments.push({ heading: m, lines: [line] });
    else segments[segments.length - 1].lines.push(line);
  }

  const kept = segments.filter((seg, i) => {
    if (seg.lines.length === 0) return false;
    if (!seg.heading) return true;
    if (seg.lines.length > 1) return true;
    // a bodyless heading is a contents line only inside a run of two or more bodyless headings;
    // a lone one (e.g. "Điều 4. (được bãi bỏ)") is a real one-line Article
    const bodyless = (s?: Segment) => !!s && !!s.heading && s.lines.length === 1;
    return !(bodyless(segments[i - 1]) || bodyless(segments[i + 1]));
  });

  const articleCount = kept.filter((s) => s.heading).length;
  if (articleCount < MIN_ARTICLES) {
    return cleaned
      .map((pl, idx) => ({ pl, page: idx + 1 }))
      .filter(({ pl }) => pl.length > 0)
      .map(({ pl, page }, i): UnitDraft => ({
        kind: 'page',
        label: '',
        heading: '',
        pageStart: page,
        pageEnd: page,
        ordinal: i + 1,
        text: pl.join('\n').trim(),
      }));
  }

  return kept.map((seg, i): UnitDraft => {
    const first = seg.lines[0];
    const last = seg.lines[seg.lines.length - 1];
    return {
      kind: seg.heading ? 'article' : 'preamble',
      label: seg.heading ? `Điều ${seg.heading[1]}${seg.heading[2]}` : '',
      heading: seg.heading ? fullHeading(seg) : '',
      pageStart: first.page,
      pageEnd: last.page,
      ordinal: i + 1,
      text: seg.lines
        .map((l) => l.text)
        .join('\n')
        .trim(),
    };
  });
}
