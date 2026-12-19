import type { MetadataSuggestion } from '@shared/contracts';
import { toNfc } from './normalize';

const TYPE_BY_SUFFIX: Record<string, string> = {
  QH: 'law',
  ND: 'decree',
  TT: 'circular',
  QD: 'decision',
  NQ: 'resolution',
};

const DATE_WORDS = String.raw`(\d{1,2})\s+tháng\s+(\d{1,2})\s+năm\s+(\d{4})`;
const TITLE =
  /^(THÔNG TƯ|NGHỊ ĐỊNH|BỘ LUẬT|LUẬT|QUYẾT ĐỊNH|NGHỊ QUYẾT|PHÁP LỆNH|CHỈ THỊ|LỆNH)(?!\p{L})/u;
const MOTTO = /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM|Độc lập\s*-\s*Tự do\s*-\s*Hạnh phúc/gi;
const STOP_SUMMARY = /^(Căn cứ|Điều|Chương|Theo đề nghị|Xét đề nghị|Phần)(?!\p{L})/u;
const SIGN_MARKER =
  /^(KT\.|TM\.|TUQ\.|Q\.|THỨ TRƯỞNG|BỘ TRƯỞNG|CHỦ TỊCH|THỦ TƯỚNG|TỔNG BÍ THƯ|PHÓ )/;
const PERSON = /^\p{Lu}\p{Ll}+(?:\s\p{Lu}\p{Ll}+){1,4}$/u;

function isoFrom(day: string, month: string, year: string): string | undefined {
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : undefined;
}

function isUpper(line: string): boolean {
  return /\p{L}/u.test(line) && line === line.toUpperCase();
}

function titleCase(line: string): string {
  return line
    .toLocaleLowerCase('vi')
    .split(/\s+/)
    .map((w) => w.charAt(0).toLocaleUpperCase('vi') + w.slice(1))
    .join(' ');
}

function sentenceCase(line: string): string {
  const l = line.toLocaleLowerCase('vi');
  return l.charAt(0).toLocaleUpperCase('vi') + l.slice(1);
}

function typeOf(docNumber: string): string | undefined {
  const suffix = docNumber.split('/').slice(2).join('/');
  const head = suffix.split('-')[0].replace(/\d+$/, '').toUpperCase().replace(/Đ/g, 'D');
  return TYPE_BY_SUFFIX[head];
}

/** Suggests metadata from the text of a document's first page; every field is optional, never throws. */
export function suggestMetadata(firstPageText: string): MetadataSuggestion {
  const out: MetadataSuggestion = {};
  const text = toNfc(firstPageText ?? '');
  if (text.trim() === '') return out;
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const number = /(?<!\p{L})Số\s*:?\s*(\d+(?:\/[\p{L}\d-]+)+)/iu.exec(text);
  if (number) {
    out.docNumber = number[1];
    const type = typeOf(number[1]);
    if (type) out.typeCode = type;
  }

  const issued = new RegExp(`,\\s*ngày\\s+${DATE_WORDS}`, 'i').exec(text);
  if (issued) {
    const iso = isoFrom(issued[1], issued[2], issued[3]);
    if (iso) out.issuedDate = iso;
  }

  const eff =
    new RegExp(`hiệu lực(?:\\s+thi hành)?\\s+(?:kể\\s+)?từ\\s+ngày\\s+${DATE_WORDS}`, 'i').exec(
      text,
    ) ??
    /hiệu lực(?:\s+thi hành)?\s+(?:kể\s+)?từ\s+ngày\s+(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/i.exec(
      text,
    );
  if (eff) {
    const iso = isoFrom(eff[1], eff[2], eff[3]);
    if (iso) out.effectiveDate = iso;
  }

  const numberIdx = lines.findIndex((l) => /(?<!\p{L})Số\s*:?\s*\d/iu.test(l));
  const head = lines.slice(0, numberIdx >= 0 ? numberIdx : Math.min(lines.length, 12));
  for (const raw of head) {
    const line = raw
      .replace(MOTTO, ' ')
      .replace(/[-–—_.\s]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (line.length < 3 || line.length > 80 || !isUpper(line) || TITLE.test(line)) continue;
    out.issuingBody = titleCase(line);
    break;
  }

  const titleIdx = lines.findIndex(
    (l, i) => i > Math.max(numberIdx, -1) && TITLE.test(l) && isUpper(l),
  );
  if (titleIdx >= 0) {
    const parts = [sentenceCase(lines[titleIdx])];
    for (const l of lines.slice(titleIdx + 1, titleIdx + 4)) {
      if (STOP_SUMMARY.test(l)) break;
      parts.push(isUpper(l) ? l.toLocaleLowerCase('vi') : l);
    }
    out.summary = parts.join(' ').slice(0, 500);
  }

  const markerIdx = lines.findIndex((l, i) => i > Math.max(numberIdx, -1) && SIGN_MARKER.test(l));
  if (markerIdx >= 0) {
    const name = lines.slice(markerIdx + 1, markerIdx + 5).find((l) => PERSON.test(l));
    if (name) out.signer = name;
  }
  return out;
}
