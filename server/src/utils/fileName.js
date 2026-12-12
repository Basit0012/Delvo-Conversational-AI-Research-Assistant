import path from 'path';

const MAX_NAME_LENGTH = 120;

/**
 * Multer/busboy decode the multipart filename as latin1, so UTF-8 names
 * ("résumé.pdf") arrive mojibaked. Re-decode as UTF-8 when that yields a clean string.
 */
export const decodeOriginalName = (name) => {
  if (typeof name !== 'string' || name.length === 0) return '';
  // Only strings made entirely of single-byte code points can be latin1-decoded bytes.
  if (![...name].every((ch) => ch.charCodeAt(0) <= 0xff)) return name;
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('�') ? name : decoded;
};

/**
 * Make an uploaded file name safe to store and to place inside an LLM prompt:
 * strips any path, control/format characters, quotes and brackets that could be used
 * to break out of the quoted context, collapses whitespace and bounds the length.
 */
export const sanitizeFileName = (name, fallbackExt = '') => {
  let base = typeof name === 'string' ? name : '';
  base = base.split(/[\\/]/).pop() || '';
  base = base.normalize('NFC');
  base = base.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ');
  base = base.replace(/["'`<>[\]{}|\\]/g, '');
  base = base.replace(/\s+/g, ' ').trim();
  base = base.replace(/^\.+/, '');

  if (base.length > MAX_NAME_LENGTH) {
    const ext = path.extname(base).slice(0, 10);
    base = base.slice(0, MAX_NAME_LENGTH - ext.length).trim() + ext;
  }

  if (!base || base === path.extname(base)) {
    base = `document${fallbackExt}`;
  }
  return base;
};

export default { decodeOriginalName, sanitizeFileName };
