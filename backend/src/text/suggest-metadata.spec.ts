import { suggestMetadata } from './suggest-metadata';

const CIRCULAR = [
  'BỘ CÔNG THƯƠNG',
  'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
  'Độc lập - Tự do - Hạnh phúc',
  'Số: 71/2026/TT-BCT',
  'Hà Nội, ngày 19 tháng 11 năm 2026',
  'THÔNG TƯ',
  'Quy định về hoạt động logistics',
  'Căn cứ Luật Thương mại;',
  'Điều 1. Phạm vi điều chỉnh',
  'Thông tư này có hiệu lực kể từ ngày 01 tháng 01 năm 2027.',
  'KT. BỘ TRƯỞNG',
  'THỨ TRƯỞNG',
  'Nguyễn Văn An',
].join('\n');

describe('suggestMetadata', () => {
  it('reads a circular header', () => {
    expect(suggestMetadata(CIRCULAR)).toEqual({
      docNumber: '71/2026/TT-BCT',
      typeCode: 'circular',
      issuedDate: '2026-11-19',
      effectiveDate: '2027-01-01',
      issuingBody: 'Bộ Công Thương',
      summary: 'Thông tư Quy định về hoạt động logistics',
      signer: 'Nguyễn Văn An',
    });
  });

  it.each([
    ['100/2015/QH13', 'law'],
    ['71/2026/NĐ-CP', 'decree'],
    ['12/2020/QĐ-TTg', 'decision'],
    ['5/2021/NQ-HĐND', 'resolution'],
    ['3/2020/ABC', undefined],
  ])('guesses the type of %s', (num, code) => {
    expect(suggestMetadata(`Số: ${num}\nHà Nội, ngày 1 tháng 2 năm 2020`).typeCode).toBe(code);
  });

  it('takes the first "Số:" line when several appear', () => {
    const s = suggestMetadata('Số: 1/2020/TT-BYT\nCăn cứ Thông tư Số: 9/2019/TT-BYT');
    expect(s.docNumber).toBe('1/2020/TT-BYT');
  });

  it('accepts a numeric effective date', () => {
    expect(suggestMetadata('Có hiệu lực từ ngày 05/03/2027.').effectiveDate).toBe('2027-03-05');
  });

  it('ignores impossible dates', () => {
    const s = suggestMetadata('Số: 1/2020/TT-BYT\nHà Nội, ngày 31 tháng 2 năm 2026');
    expect(s.issuedDate).toBeUndefined();
    expect(s.docNumber).toBe('1/2020/TT-BYT');
  });

  it('never uses the national motto as the issuing body', () => {
    const s = suggestMetadata('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM\nSố: 1/2020/QH14');
    expect(s.issuingBody).toBeUndefined();
  });

  it('returns nothing for empty or unrelated text', () => {
    expect(suggestMetadata('')).toEqual({});
    expect(suggestMetadata('lorem ipsum dolor')).toEqual({});
  });
});
