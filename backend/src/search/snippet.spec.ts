import { makeSnippet } from './snippet';

describe('makeSnippet', () => {
  it('marks matched words and keeps the original accents', () => {
    const s = makeSnippet('Điều 5. Tội giết người là hành vi nguy hiểm', ['giet', 'nguoi']);
    expect(s).toContain('<mark>giết</mark>');
    expect(s).toContain('<mark>người</mark>');
    expect(s).toContain('Điều 5.');
  });

  it('escapes HTML so only <mark> survives', () => {
    const s = makeSnippet('<script>alert(1)</script> giết & "x"', ['giet']);
    expect(s).toContain('&lt;script&gt;');
    expect(s).not.toContain('<script');
    expect(s).toContain('&amp;');
    expect(s).toContain('&quot;x&quot;');
    expect(s).toContain('<mark>giết</mark>');
  });

  it('crops long text around the first match with ellipses', () => {
    const text = `${'lorem ipsum '.repeat(100)}giết người ${'dolor sit '.repeat(100)}`;
    const s = makeSnippet(text, ['giet'], {}, 220);
    expect(s.length).toBeLessThan(400);
    expect(s.startsWith('…')).toBe(true);
    expect(s.endsWith('…')).toBe(true);
    expect(s).toContain('<mark>giết</mark>');
  });

  it('returns an escaped prefix when no term occurs', () => {
    expect(makeSnippet('AT&T <b>', ['zzz'])).toBe('AT&amp;T &lt;b&gt;');
  });

  it('matches whole words only and treats line breaks as spaces', () => {
    const s = makeSnippet('người\nnguoi giết nguoidung', ['nguoi']);
    expect(s).toBe('<mark>người</mark> <mark>nguoi</mark> giết nguoidung');
  });

  it('skips every line of a wrapped title when it is given the title', () => {
    const text =
      'Điều 5. Hiệu lực trên lãnh\nthổ nước Việt Nam\n1. Bộ luật có hiệu lực đối với mọi người.';
    expect(
      makeSnippet(text, ['hieu'], {
        skipHeading: true,
        headingText: 'Điều 5. Hiệu lực trên lãnh thổ nước Việt Nam',
      }),
    ).toBe('1. Bộ luật có <mark>hiệu</mark> lực đối với mọi người.');
  });
});
