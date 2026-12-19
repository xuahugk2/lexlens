#!/usr/bin/env node
// Dev-only: writes generated Vietnamese-looking PDFs for a performance check.
// Usage: node scripts/make-perf-corpus.mjs <storageDir> [count=300] [articles=40]
// Files go to <storageDir>/documents/<type folder>/ . Never point it into the repo.
import { createRequire } from 'node:module';
import { createWriteStream, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const PDFDocument = require('../backend/node_modules/pdfkit');

const [, , outArg, countArg, articlesArg] = process.argv;
if (!outArg) {
  console.error('Usage: node scripts/make-perf-corpus.mjs <storageDir> [count] [articles]');
  process.exit(1);
}
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = resolve(outArg);
const rel = relative(root, out);
if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
  console.error('Refusing to write inside the repository; choose a temporary directory.');
  process.exit(1);
}
const count = Number(countArg ?? 300);
const articles = Number(articlesArg ?? 40);
const font = ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 'C:/Windows/Fonts/arial.ttf'].find(
  (f) => existsSync(f),
);
if (!font) {
  console.error('No Unicode font found; edit the font list in this script.');
  process.exit(1);
}

const types = [
  ['luat', 'QH15', 'LUẬT'],
  ['nghi-dinh', 'NĐ-CP', 'NGHỊ ĐỊNH'],
  ['thong-tu', 'TT-BCA', 'THÔNG TƯ'],
  ['nghi-quyet', 'NQ-CP', 'NGHỊ QUYẾT'],
  ['quyet-dinh', 'QĐ-TTg', 'QUYẾT ĐỊNH'],
];
const words =
  'người phạm tội hành vi xử phạt vi phạm hành chính tổ chức cá nhân trách nhiệm hình sự thi hành án quyền nghĩa vụ giao thông đường bộ tài sản thiệt hại bồi thường nhà nước cơ quan có thẩm quyền điều tra truy tố xét xử bị cáo bị can người bị hại chứng cứ tài liệu biện pháp ngăn chặn tạm giam tạm giữ khởi tố vụ án quyết định thời hạn kháng cáo kháng nghị giám đốc thẩm tái thẩm thuế doanh nghiệp đầu tư đất đai xây dựng môi trường lao động bảo hiểm y tế giáo dục'.split(
    ' ',
  );
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pick = () => words[Math.floor(rnd() * words.length)];
const sentence = (n) => Array.from({ length: n }, pick).join(' ');

function make(i) {
  const [folder, suffix, title] = types[i % types.length];
  const dir = join(out, 'documents', folder);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `perf-${String(i).padStart(4, '0')}.pdf`);
  return new Promise((done) => {
    const d = new PDFDocument({ margin: 50 });
    const s = createWriteStream(file);
    d.pipe(s);
    d.font(font).fontSize(11);
    d.text(`CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM\nSố: ${i + 1}/2026/${suffix}\n${title} về ${sentence(6)}\n`);
    for (let a = 1; a <= articles; a++) {
      d.text(`Điều ${a}. ${sentence(4)}`);
      d.text(`1. ${sentence(30)}. Người phạm tội ${sentence(12)}.`);
      d.text(`2. ${sentence(30)}.\n`);
    }
    d.end();
    s.on('finish', done);
  });
}

for (let i = 0; i < count; i++) await make(i);
console.log(`wrote ${count} PDFs (${articles} Articles each) under ${out}/documents`);
