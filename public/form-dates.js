// Dates on forms: which format a form asks for, and writing a date that way.
// Used by the server and by the form page in the browser.
// Formats use YYYY, YY, MMMM (December), MMM (Dec), MM, M, DD and D.
// "Y:202" means only the digits after a printed 202, as in "202__".

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The date format written somewhere in a text, or null. */
export function findDateFormat(text) {
  const t = String(text || '').toUpperCase()
    .replace(/(?<=\b[YAMDJ]) (?=[YAMDJ]\b)/g, '')
    .replace(/A{4}/g, 'YYYY').replace(/J{2}/g, 'DD')
    .replace(/\bYEAR\b/g, 'YYYY').replace(/\bMONTH\b/g, 'MM').replace(/\bDAY\b/g, 'DD');
  const m = /(?<![A-Z])(YYYY|YY|M{1,4}|D{1,2})( ?[-/.] ?|, ?| ?)(YYYY|YY|M{1,4}|D{1,2})( ?[-/.] ?|, ?| ?)(YYYY|YY|M{1,4}|D{1,2})(?![A-Z])/.exec(t);
  if (!m || new Set([m[1][0], m[3][0], m[5][0]]).size !== 3) return null;
  // "D M Y" without anything between single letters is more likely initials than a date.
  return m[0].length < 5 ? null : m[0];
}

/** Writes a date (YYYY-MM-DD) in a format. Anything that is not such a date is given back as it is. */
export function writeDate(iso, format) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
  if (!m) return String(iso || '');
  const [, y, mo, d] = m;
  if (format.startsWith('Y:')) return y.startsWith(format.slice(2)) ? y.slice(format.length - 2) : '';
  const name = MONTHS[Number(mo) - 1] || mo;
  return format.replace(/YYYY|YY|M{1,4}|D{1,2}/g, (k) => ({ YYYY: y, YY: y.slice(2), MMMM: name, MMM: name.slice(0, 3), MM: mo, M: String(Number(mo)), DD: d, D: String(Number(d)) }[k]));
}

/** Other ways a list of choices can write the same part of a date. */
export function sameDatePart(format) {
  if (/^M+$/.test(format)) return ['MMMM', 'MMM', 'MM', 'M'];
  if (/^D+$/.test(format)) return ['DD', 'D'];
  if (/^Y+$/.test(format)) return ['YYYY', 'YY'];
  return [format];
}

/** Today where you are, as YYYY-MM-DD. */
export function todayIso(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
