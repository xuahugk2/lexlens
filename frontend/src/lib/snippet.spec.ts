import { describe, expect, it } from 'vitest';
import { sanitizeSnippet } from './snippet';

describe('sanitizeSnippet', () => {
  it('keeps mark tags', () => {
    expect(sanitizeSnippet('a <mark>b</mark> c')).toBe('a <mark>b</mark> c');
  });
  it('escapes script tags', () => {
    expect(sanitizeSnippet('<script>x</script><mark>b</mark>')).toBe(
      '&lt;script&gt;x&lt;/script&gt;<mark>b</mark>',
    );
  });
  it('escapes an img with an event handler', () => {
    const out = sanitizeSnippet('<img src=x onerror=alert(1)>');
    expect(out).not.toContain('<img');
    expect(out).toContain('&lt;img');
  });
  it('does not treat a mark with attributes as a mark', () => {
    const out = sanitizeSnippet('<mark onclick="x">b</mark>');
    expect(out).not.toContain('<mark onclick');
    expect(out).toContain('&lt;mark onclick=&quot;x&quot;&gt;b');
    expect(out).not.toMatch(/<mark[^>]*>/);
  });
  it('flattens nested marks into one balanced mark', () => {
    expect(sanitizeSnippet('<mark><mark>b</mark></mark>')).toBe('<mark>b</mark>');
  });
  it('closes an unclosed mark and drops a stray closer', () => {
    expect(sanitizeSnippet('<mark>b')).toBe('<mark>b</mark>');
    expect(sanitizeSnippet('a</mark>b')).toBe('ab');
  });
  it('escapes ampersands and quotes in plain text', () => {
    expect(sanitizeSnippet(`A & B "C" 'D'`)).toBe('A &amp; B &quot;C&quot; &#39;D&#39;');
  });
});
