import { splitIntoUnits, stripPageNoise } from './split-units';

const labels = (pages: string[]) => splitIntoUnits(pages).map((u) => u.label);

describe('splitIntoUnits', () => {
  it('splits at Article headings and keeps the preamble', () => {
    const units = splitIntoUnits([
      'QUỐC HỘI\nCăn cứ Hiến pháp\nĐiều 1. Phạm vi\nNội dung một\nĐiều 2. Nhiệm vụ\nNội dung hai\nĐiều 3. Hiệu lực\nNội dung ba',
    ]);
    expect(units.map((u) => [u.kind, u.label, u.heading, u.ordinal])).toEqual([
      ['preamble', '', '', 1],
      ['article', 'Điều 1', 'Phạm vi', 2],
      ['article', 'Điều 2', 'Nhiệm vụ', 3],
      ['article', 'Điều 3', 'Hiệu lực', 4],
    ]);
    expect(units[1].text.startsWith('Điều 1. Phạm vi')).toBe(true);
    expect(units[0].text).toContain('Căn cứ Hiến pháp');
  });

  it('splits a heading with no space after the full stop', () => {
    const units = splitIntoUnits([
      'Điều 126. A\nx\nĐiều 127.Thông báo về việc giữ người\nNội dung\nĐiều 128. C\nz',
    ]);
    const u = units.find((x) => x.label === 'Điều 127');
    expect(u?.heading).toBe('Thông báo về việc giữ người');
  });

  it('does not split on cross-references or quoted Articles', () => {
    const units = splitIntoUnits([
      [
        'Điều 1. A',
        'Điều 145 của Bộ luật này.',
        'Điều 34 và các khoản từ khoản 1',
        '“Điều 5. Quy định mới',
        'Điều 2. B',
        'b',
        'Điều 3. C',
        'c',
      ].join('\n'),
    ]);
    expect(units.map((u) => u.label)).toEqual(['Điều 1', 'Điều 2', 'Điều 3']);
    expect(units[0].text).toContain('Điều 145 của Bộ luật này.');
    expect(units[0].text).toContain('“Điều 5. Quy định mới');
  });

  it('keeps letter suffixes in the label', () => {
    expect(labels(['Điều 11. A\na\nĐiều 12a. Bổ sung\nb\nĐiều 13. C\nc'])).toContain('Điều 12a');
  });

  it('records pageStart and pageEnd for an Article spanning pages', () => {
    const units = splitIntoUnits([
      'Điều 1. A\na',
      'tiếp tục điều một\nĐiều 2. B\nb',
      'Điều 3. C\nc',
    ]);
    expect([units[0].pageStart, units[0].pageEnd]).toEqual([1, 2]);
    expect([units[1].pageStart, units[1].pageEnd]).toEqual([2, 2]);
    expect([units[2].pageStart, units[2].pageEnd]).toEqual([3, 3]);
  });

  it('produces no empty or duplicate units from a table of contents', () => {
    const units = splitIntoUnits([
      'MỤC LỤC\nĐiều 1. A\nĐiều 2. B\nĐiều 3. C',
      'Điều 1. A\nnội dung một',
      'Điều 2. B\nnội dung hai\nĐiều 3. C\nnội dung ba',
    ]);
    const articles = units.filter((u) => u.kind === 'article');
    expect(articles.map((u) => u.label)).toEqual(['Điều 1', 'Điều 2', 'Điều 3']);
    for (const a of articles) expect(a.text.split('\n').length).toBeGreaterThan(1);
  });

  it('keeps a one-line Article such as a repealed one', () => {
    expect(labels(['Điều 3. C\nz\nĐiều 4. (được bãi bỏ)\nĐiều 5. E\nw'])).toEqual(
      expect.arrayContaining(['Điều 3', 'Điều 4', 'Điều 5']),
    );
  });

  it('falls back to one unit per page with fewer than 3 Articles', () => {
    const units = splitIntoUnits(['Điều 1. A\nnội dung', 'Điều 2. B\nnội dung hai']);
    expect(units.map((u) => [u.kind, u.label, u.pageStart, u.pageEnd])).toEqual([
      ['page', '', 1, 1],
      ['page', '', 2, 2],
    ]);
  });

  it('removes page numbers and repeated headers at the edges only', () => {
    const pages = [1, 2, 3, 4, 5].map((n) =>
      [
        'LUẬT SỐ 36/2026/QH16',
        `Điều ${n}. Tiêu đề số ${'x'.repeat(n)}`,
        'a) Có tổ chức;',
        'nội dung',
        'tiếp theo',
        `- ${n} -`,
      ].join('\n'),
    );
    const units = splitIntoUnits(pages);
    expect(units.filter((u) => u.kind === 'article')).toHaveLength(5);
    for (const u of units) {
      expect(u.text).not.toContain('LUẬT SỐ 36');
      expect(u.text).not.toMatch(/^- \d -$/m);
      expect(u.text).toContain('a) Có tổ chức;');
    }
  });

  it('outputs NFC text and labels', () => {
    const d = 'Điều 1. A\na\nĐiều 2. B\nb\nĐiều 3. C\nc';
    const nfc = d.normalize('NFC');
    expect(labels([nfc])).toEqual(['Điều 1', 'Điều 2', 'Điều 3']);
    expect(splitIntoUnits([d]).map((u) => u.label)).toEqual(['Điều 1', 'Điều 2', 'Điều 3']);
  });

  it('returns nothing for empty input and never mixes page units with Articles', () => {
    expect(splitIntoUnits([])).toEqual([]);
    expect(splitIntoUnits(['', ' '])).toEqual([]);
    const kinds = new Set(
      splitIntoUnits(['Điều 1. A\na\nĐiều 2. B\nb\nĐiều 3. C\nc']).map((u) => u.kind),
    );
    expect(kinds.has('page')).toBe(false);
  });
});

describe('splitIntoUnits: titles wrapped over several lines', () => {
  const heading = (page: string, label = 'Điều 5') =>
    splitIntoUnits([page]).find((u) => u.label === label)?.heading;
  const filler = 'Điều 1. A\nx\nĐiều 2. B\ny\nĐiều 3. C\nz\n';

  it('joins the lines of a title that the PDF wrapped', () => {
    const page = `${filler}Điều 5. Hiệu lực của Bộ luật đối với hành vi phạm tội trên lãnh\nthổ nước Cộng hòa\n1. Bộ luật được áp dụng.`;
    expect(heading(page)).toBe(
      'Hiệu lực của Bộ luật đối với hành vi phạm tội trên lãnh thổ nước Cộng hòa',
    );
  });

  it('keeps the text unchanged, wrapped lines and all', () => {
    const page = `${filler}Điều 5. Trách nhiệm của cơ quan trong\nđấu tranh phòng, chống\n1. Nội dung.`;
    const u = splitIntoUnits([page]).find((x) => x.label === 'Điều 5');
    expect(u?.text).toBe(
      'Điều 5. Trách nhiệm của cơ quan trong\nđấu tranh phòng, chống\n1. Nội dung.',
    );
  });

  it('follows a title over three lines', () => {
    const page = `${filler}Điều 5. Một tên rất dài gồm nhiều\nphần nối tiếp nhau và còn\ndài thêm nữa\nNgười nào làm điều đó thì bị phạt.`;
    expect(heading(page)).toBe('Một tên rất dài gồm nhiều phần nối tiếp nhau và còn dài thêm nữa');
  });

  it('stops at a numbered item, a lettered point, or a line that starts with a capital', () => {
    expect(heading(`${filler}Điều 5. Tên ngắn\n1. Nội dung`)).toBe('Tên ngắn');
    expect(heading(`${filler}Điều 5. Tên ngắn\na) điểm đầu`)).toBe('Tên ngắn');
    expect(heading(`${filler}Điều 5. Tên ngắn\nđ) điểm đ`)).toBe('Tên ngắn');
    expect(heading(`${filler}Điều 5. Tên ngắn\nNgười nào làm điều đó.`)).toBe('Tên ngắn');
    expect(heading(`${filler}Điều 5. Tên ngắn\n- gạch đầu dòng`)).toBe('Tên ngắn');
  });

  it('takes at most three more lines, so a body that starts in lower case is not swallowed', () => {
    const page = `${filler}Điều 5. Tên\nmột\nhai\nba\nbốn dòng thân bài`;
    expect(heading(page)).toBe('Tên một hai ba');
  });

  it('still treats a bodyless run as a table of contents', () => {
    const toc = 'Điều 1. Phạm vi\nĐiều 2. Giải thích từ ngữ\nĐiều 3. Nguyên tắc\n';
    const body =
      'Điều 1. Phạm vi\nNội dung một\nĐiều 2. Giải thích\nNội dung hai\nĐiều 3. Nguyên tắc\nNội dung ba';
    expect(splitIntoUnits([toc, body]).map((u) => u.label)).toEqual(['Điều 1', 'Điều 2', 'Điều 3']);
  });
});

describe('stripPageNoise', () => {
  it('drops page number lines found at the page edges', () => {
    const out = stripPageNoise(['a\nb\n12', 'Trang 3\nc\nd']);
    expect(out).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ]);
  });
});
