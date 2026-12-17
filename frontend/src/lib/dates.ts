const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DISPLAY = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\s*$/;

/** 2026-03-07 -> 07-03-2026. Anything that is not an ISO date comes back unchanged. */
export function isoToDisplay(iso: string): string {
  const m = ISO.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

/** DD-MM-YYYY (also / or . and single digits) -> YYYY-MM-DD, or null when it is not a real date. */
export function displayToIso(text: string): string | null {
  const m = DISPLAY.exec(text);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day)
    return null;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
