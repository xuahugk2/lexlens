import { describe, expect, it } from 'vitest';
import { formatForCopy, unwrapLines } from './copy-text';

describe('unwrapLines', () => {
  it('joins lines that the PDF wrapped in the middle of a sentence', () => {
    expect(unwrapLines('Người nào giết\nngười khác thì bị\nphạt tù.')).toBe(
      'Người nào giết người khác thì bị phạt tù.',
    );
  });

  it('starts a new line for numbered items, lettered points and dashes', () => {
    const text = [
      '1. Người nào giết',
      'người thì bị phạt tù;',
      'a) Có tổ chức;',
      'đ) Với người dưới 16 tuổi;',
      '- Đối với phụ nữ',
      'mang thai.',
      '2. Người phạm tội còn có thể',
      'bị cấm đảm nhiệm chức vụ.',
    ].join('\n');
    expect(unwrapLines(text).split('\n')).toEqual([
      '1. Người nào giết người thì bị phạt tù;',
      'a) Có tổ chức;',
      'đ) Với người dưới 16 tuổi;',
      '- Đối với phụ nữ mang thai.',
      '2. Người phạm tội còn có thể bị cấm đảm nhiệm chức vụ.',
    ]);
  });

  it('keeps a sentence that merely contains a number, such as 03 năm, joined', () => {
    expect(unwrapLines('phạt tù từ 03\nnăm đến 07 năm.')).toBe('phạt tù từ 03 năm đến 07 năm.');
  });

  it('collapses runs of spaces and ignores empty lines', () => {
    expect(unwrapLines('a  b\n\n  c   d ')).toBe('a b c d');
  });

  it('returns an empty string for no text', () => {
    expect(unwrapLines('')).toBe('');
  });
});

const DOC = { summary: 'Bộ luật Hình sự', docNumber: '100/2015/QH13' };

describe('formatForCopy', () => {
  it('uses the whole title when the PDF wrapped it over two lines', () => {
    const out = formatForCopy({
      text: 'Điều 22. Tội cố ý gây thương tích hoặc gây tổn hại\nsức khỏe của người khác\n1. Người nào cố ý gây thương tích.',
      unit: {
        kind: 'article',
        label: 'Điều 22',
        heading: 'Tội cố ý gây thương tích hoặc gây tổn hại sức khỏe của người khác',
        pageNo: 9,
      },
      document: DOC,
    });
    expect(out.split('\n').slice(0, 2)).toEqual([
      'Điều 22. Tội cố ý gây thương tích hoặc gây tổn hại sức khỏe của người khác',
      '1. Người nào cố ý gây thương tích.',
    ]);
  });

  it('puts the heading on its own line, the body under it and a source line last', () => {
    const out = formatForCopy({
      text: 'Điều 123. Tội giết\nngười\n1. Người nào giết\nngười thì bị phạt tù.',
      unit: { kind: 'article', label: 'Điều 123', heading: 'Tội giết người', pageNo: 135 },
      document: DOC,
    });
    expect(out).toBe(
      [
        'Điều 123. Tội giết người',
        '1. Người nào giết người thì bị phạt tù.',
        '',
        'Nguồn: Điều 123, Bộ luật Hình sự, 100/2015/QH13, trang 135',
      ].join('\n'),
    );
  });

  it('does not swallow the first body line into a heading that is already complete', () => {
    const out = formatForCopy({
      text: 'Điều 2. Cơ sở của trách nhiệm\nChỉ người nào phạm một tội mới phải chịu.',
      unit: { kind: 'article', label: 'Điều 2', heading: 'Cơ sở của trách nhiệm', pageNo: 3 },
      document: DOC,
    });
    expect(out.split('\n').slice(0, 2)).toEqual([
      'Điều 2. Cơ sở của trách nhiệm',
      'Chỉ người nào phạm một tội mới phải chịu.',
    ]);
  });

  it('handles an Article without a heading text', () => {
    const out = formatForCopy({
      text: 'Điều 4.\nNội dung điều bốn.',
      unit: { kind: 'article', label: 'Điều 4', heading: '', pageNo: 4 },
      document: DOC,
    });
    expect(out.split('\n')[0]).toBe('Điều 4.');
    expect(out).toContain('Nội dung điều bốn.');
  });

  it('cites a page unit by its page and a preamble as the opening', () => {
    const page = formatForCopy({
      text: 'Dòng một\nDòng hai.',
      unit: { kind: 'page', label: undefined, heading: '', pageNo: 12 },
      document: DOC,
    });
    expect(page).toBe('Dòng một Dòng hai.\n\nNguồn: Bộ luật Hình sự, 100/2015/QH13, trang 12');
    const pre = formatForCopy({
      text: 'Lời nói đầu.',
      unit: { kind: 'preamble', label: undefined, heading: '', pageNo: 1 },
      document: DOC,
    });
    expect(pre).toContain('Nguồn: Phần mở đầu, Bộ luật Hình sự, 100/2015/QH13, trang 1');
  });
});
