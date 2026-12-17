const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeText = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c]);

/**
 * Makes a server snippet safe for innerHTML: only the exact tags <mark> and </mark> survive,
 * balanced and not nested; everything else is escaped as text.
 */
export function sanitizeSnippet(html: string): string {
  let out = '';
  let open = false;
  for (const part of html.split(/(<mark>|<\/mark>)/)) {
    if (part === '<mark>') {
      if (!open) {
        out += part;
        open = true;
      }
    } else if (part === '</mark>') {
      if (open) {
        out += part;
        open = false;
      }
    } else {
      out += escapeText(part);
    }
  }
  return open ? `${out}</mark>` : out;
}
