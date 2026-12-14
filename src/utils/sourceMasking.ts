/**
 * Fast lexical masking and O(log n) line-number lookup utilities.
 * Prevents false-positive API/state/storage matches inside comments, strings,
 * and regex literals while preserving exact character offsets and newlines.
 */

/** Precompute 0-based start offsets of every line in `source`. */
export function buildLineStartOffsets(source: string): number[] {
  const offsets: number[] = [0];
  for (let i = 0; i < source.length; i++) {
    if (source.charCodeAt(i) === 10) {
      offsets.push(i + 1);
    }
  }
  return offsets;
}

/** O(log n) 1-based line number lookup using precomputed line start offsets. */
export function getLineNumberFast(offsets: number[], index: number): number {
  if (offsets.length === 0 || index <= 0) return 1;
  let lo = 0;
  let hi = offsets.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (offsets[mid] <= index) {
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return Math.max(1, hi + 1);
}

const REGEX_PREV_KEYWORDS = new Set([
  'return',
  'case',
  'throw',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'do',
  'else',
  'await',
  'yield',
  'new',
]);

function canStartRegexLiteral(source: string, slashIdx: number, isMarkup: boolean): boolean {
  // Never treat closing markup tags like </map> or </view> as regex literals
  if (slashIdx > 0 && source[slashIdx - 1] === '<') {
    return false;
  }
  if (isMarkup) {
    return false;
  }

  // Look back to previous non-whitespace token
  let j = slashIdx - 1;
  while (j >= 0 && /\s/.test(source[j])) j--;
  if (j < 0) return true;

  const prevCh = source[j];
  if ('([{:;,=!?&|+-*%^~<>'.includes(prevCh)) {
    return true;
  }
  if (/[A-Za-z0-9_$]/.test(prevCh)) {
    let k = j;
    while (k >= 0 && /[A-Za-z0-9_$]/.test(source[k])) k--;
    const word = source.slice(k + 1, j + 1);
    return REGEX_PREV_KEYWORDS.has(word);
  }
  return false;
}

/**
 * Single-pass lexical masking that replaces comments, string literal contents,
 * and regex literal contents with spaces while preserving `\n` and `\r` so all
 * indices and line numbers remain 1:1 identical to `source`.
 *
 * Inside template literals (`` `...${expr}...` ``), static text is masked while
 * `${expr}` interpolation expressions stay intact so real calls inside them
 * remain discoverable.
 */
export function maskSourceForCodeScan(source: string, isMarkup = false): string {
  const len = source.length;
  if (len === 0) return '';

  const out = new Array<string>(len);
  const templateBraceDepthStack: number[] = [];

  let i = 0;
  while (i < len) {
    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : '';

    // HTML / WXML comments: <!-- ... -->
    if (ch === '<' && source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      const stop = end === -1 ? len : end + 3;
      while (i < stop) {
        const c = source[i];
        out[i] = c === '\n' || c === '\r' ? c : ' ';
        i++;
      }
      continue;
    }

    // Single-line comment: // ...
    if (ch === '/' && next === '/') {
      while (i < len && source[i] !== '\n' && source[i] !== '\r') {
        out[i] = ' ';
        i++;
      }
      continue;
    }

    // Block comment: /* ... */
    if (ch === '/' && next === '*') {
      out[i++] = ' ';
      out[i++] = ' ';
      while (i < len) {
        if (source[i] === '*' && i + 1 < len && source[i + 1] === '/') {
          out[i++] = ' ';
          out[i++] = ' ';
          break;
        }
        const c = source[i];
        out[i] = c === '\n' || c === '\r' ? c : ' ';
        i++;
      }
      continue;
    }

    // Single or double quoted string literal
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out[i++] = quote;
      let escaped = false;
      while (i < len) {
        const c = source[i];
        if (escaped) {
          out[i] = c === '\n' || c === '\r' ? c : ' ';
          escaped = false;
          i++;
          continue;
        }
        if (c === '\\') {
          out[i] = ' ';
          escaped = true;
          i++;
          continue;
        }
        if (c === quote) {
          out[i++] = quote;
          break;
        }
        out[i] = c === '\n' || c === '\r' ? c : ' ';
        i++;
      }
      continue;
    }

    // Template literal: mask static chunks, keep `${ ... }` expressions visible
    if (ch === '`') {
      out[i++] = '`';
      let escaped = false;
      while (i < len) {
        const c = source[i];
        if (escaped) {
          out[i] = c === '\n' || c === '\r' ? c : ' ';
          escaped = false;
          i++;
          continue;
        }
        if (c === '\\') {
          out[i] = ' ';
          escaped = true;
          i++;
          continue;
        }
        if (c === '`') {
          out[i++] = '`';
          break;
        }
        if (c === '$' && i + 1 < len && source[i + 1] === '{') {
          out[i++] = '$';
          out[i++] = '{';
          templateBraceDepthStack.push(1);
          break;
        }
        out[i] = c === '\n' || c === '\r' ? c : ' ';
        i++;
      }
      continue;
    }

    // Track nested braces inside template `${ ... }` expressions
    if (templateBraceDepthStack.length > 0) {
      if (ch === '{') {
        templateBraceDepthStack[templateBraceDepthStack.length - 1]++;
        out[i++] = ch;
        continue;
      }
      if (ch === '}') {
        const top = templateBraceDepthStack[templateBraceDepthStack.length - 1] - 1;
        out[i++] = ch;
        if (top === 0) {
          templateBraceDepthStack.pop();
          // Resume masking remainder of the enclosing template literal
          let escaped = false;
          while (i < len) {
            const c = source[i];
            if (escaped) {
              out[i] = c === '\n' || c === '\r' ? c : ' ';
              escaped = false;
              i++;
              continue;
            }
            if (c === '\\') {
              out[i] = ' ';
              escaped = true;
              i++;
              continue;
            }
            if (c === '`') {
              out[i++] = '`';
              break;
            }
            if (c === '$' && i + 1 < len && source[i + 1] === '{') {
              out[i++] = '$';
              out[i++] = '{';
              templateBraceDepthStack.push(1);
              break;
            }
            out[i] = c === '\n' || c === '\r' ? c : ' ';
            i++;
          }
        } else {
          templateBraceDepthStack[templateBraceDepthStack.length - 1] = top;
        }
        continue;
      }
    }

    // Regex literal: /pattern/flags
    if (ch === '/' && next !== '/' && next !== '*' && canStartRegexLiteral(source, i, isMarkup)) {
      const start = i;
      let j = i + 1;
      let inClass = false;
      let escaped = false;
      let closed = false;
      while (j < len) {
        const c = source[j];
        if (c === '\n' || c === '\r') break;
        if (escaped) {
          escaped = false;
        } else if (c === '\\') {
          escaped = true;
        } else if (c === '[') {
          inClass = true;
        } else if (c === ']') {
          inClass = false;
        } else if (c === '/' && !inClass) {
          closed = true;
          j++;
          while (j < len && /[a-z]/i.test(source[j])) j++;
          break;
        }
        j++;
      }
      if (closed) {
        out[start] = '/';
        for (let k = start + 1; k < j; k++) {
          out[k] = ' ';
        }
        i = j;
        continue;
      }
    }

    out[i++] = ch;
  }

  return out.join('');
}

const CONTROL_AND_BIDI_RE = /[\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

/**
 * Strip ASCII control chars & Unicode bidi control chars, preserve variable names
 * in string concatenation (`+ userId` -> `/{userId}`), and normalize `.` / `..` segments.
 */
export function normalizeApiEndpointPath(raw: string, prefix = ''): string {
  const cleanedRaw = raw.replace(CONTROL_AND_BIDI_RE, '').trim();
  if (prefix) {
    const cleanName = cleanedRaw.replace(/^['"`]|['"`]$/g, '').trim();
    const resolved = cleanName || 'unknownFn';
    return normalizePathSegments(`${prefix}${resolved.replace(/^\/+/, '')}`);
  }

  let s = cleanedRaw.replace(/^['"`]|['"`]$/g, '');
  // Strip protocol/domain or BASE_URL expression
  s = s.replace(/^https?:\/\/[^/]+/i, '');
  s = s.replace(/^\$\{[^}]*(?:BASE|HOST|API_URL|API|ORIGIN|DOMAIN|URL)[^}]*\}/i, '');
  s = s.replace(/^[A-Za-z_$][\w$.]*\s*\+\s*['"`]/, '');

  // Preserve concatenated variable names: `'...' + userId` or `'...' + this.data.poiId` -> `/{userId}` / `/{poiId}`
  s = s.replace(
    /['"`]\s*\+\s*(?:[A-Za-z_$][\w$]*\.)*([A-Za-z_$][\w$]*)(?:\s*\+\s*['"`])?/g,
    (_m, varName: string) => `/{${varName}}/`
  );

  // Convert template expressions `${this.data.poiId}` -> `{poiId}`
  s = s.replace(
    /\$\{\s*(?:[A-Za-z_$][\w$]*\.)*([A-Za-z_$][\w$]*)\s*\}/g,
    '{$1}'
  );

  // Strip query string and hash
  const qIdx = s.indexOf('?');
  if (qIdx !== -1) s = s.slice(0, qIdx);
  const hIdx = s.indexOf('#');
  if (hIdx !== -1) s = s.slice(0, hIdx);

  // Strip stray quotes left after concatenation replacement
  s = s.replace(/['"`]/g, '').replace(CONTROL_AND_BIDI_RE, '').trim();
  if (!s) return '/api/unknown';
  if (!s.startsWith('/')) s = '/' + s;

  return normalizePathSegments(s);
}

function normalizePathSegments(pathStr: string): string {
  const parts = pathStr.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.length === 0 ? '/' : '/' + resolved.join('/');
}
