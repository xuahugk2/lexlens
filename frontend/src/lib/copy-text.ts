// What lands on the clipboard when someone copies a result: the text without the PDF's line
// breaks, and one line saying where it came from. The text is Vietnamese because it is pasted
// into the person's own work.

/** A line that starts a new item: "1.", "a)", "đ)" or a dash. */
const ITEM_START = /^(\d{1,3}\.|[a-zđ]\)|[-–•])(\s|$)/;

/** Joins lines the PDF wrapped mid-sentence; numbered items, lettered points and dashes stay on their own line. */
export function unwrapLines(text: string): string {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;
    if (out.length === 0 || ITEM_START.test(line)) out.push(line);
    else out[out.length - 1] += ` ${line}`;
  }
  return out.join('\n');
}

export interface CopySource {
  text: string;
  unit: { kind: 'article' | 'page' | 'preamble'; label?: string; heading?: string; pageNo: number };
  document: { summary: string; docNumber: string };
}

export function formatForCopy({ text, unit, document }: CopySource): string {
  const label = unit.kind === 'article' ? (unit.label ?? '') : '';
  let head = '';
  let body = text;
  if (label) {
    // the heading may itself be wrapped over several lines; take lines until it is complete
    const target = `${label}. ${unit.heading ?? ''}`.trim();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    let acc = '';
    let used = 0;
    while (used < lines.length && acc.length < target.length) {
      acc = `${acc} ${lines[used].replace(/\s+/g, ' ').trim()}`.trim();
      used += 1;
    }
    if (acc.startsWith(label)) {
      head = acc;
      body = lines.slice(used).join('\n');
    }
  }
  const where = unit.kind === 'article' ? label : unit.kind === 'preamble' ? 'Phần mở đầu' : '';
  const source = [where, document.summary, document.docNumber, `trang ${unit.pageNo}`]
    .filter(Boolean)
    .join(', ');
  const main = [head, unwrapLines(body)].filter(Boolean).join('\n');
  return `${main}\n\nNguồn: ${source}`;
}
