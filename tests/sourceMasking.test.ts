import { describe, it, expect } from 'vitest';
import {
  buildLineStartOffsets,
  getLineNumberFast,
  maskSourceForCodeScan,
  normalizeApiEndpointPath,
} from '../src/utils/sourceMasking';

describe('sourceMasking & path normalization', () => {
  it('computes O(log n) 1-based line numbers accurately for LF and CRLF', () => {
    const src = 'line1\r\nline2\r\n  data: {}\r\nline4';
    const offsets = buildLineStartOffsets(src);
    expect(getLineNumberFast(offsets, 0)).toBe(1);
    expect(getLineNumberFast(offsets, src.indexOf('line2'))).toBe(2);
    expect(getLineNumberFast(offsets, src.indexOf('data:'))).toBe(3);
    expect(getLineNumberFast(offsets, src.indexOf('line4'))).toBe(4);
  });

  it('masks comments, strings, and regex literals while preserving newlines and template expressions', () => {
    const src = [
      '// wx.request({ url: "/fake-line" })',
      '/* wx.request({ url: "/fake-block" }) */',
      'const msg = "wx.request({ url: \'/fake-str\' })";',
      'const re = /wx\\.request\\(/g;',
      'const tpl = `wx.request ${realCall()}`;',
      '<map></map>',
      'wx.request({ url: "/real" });',
    ].join('\n');

    const masked = maskSourceForCodeScan(src);
    expect(masked.length).toBe(src.length);
    expect(masked.split('\n').length).toBe(src.split('\n').length);

    const matches = [...masked.matchAll(/\bwx\.request\b/g)];
    expect(matches).toHaveLength(1);
    expect(getLineNumberFast(buildLineStartOffsets(src), matches[0].index!)).toBe(7);
    expect(masked).toContain('realCall()');
    expect(masked).toContain('</map>');
  });

  it('preserves concatenated variable names, normalizes .. segments, and strips control/bidi chars', () => {
    expect(normalizeApiEndpointPath("'https://api.demo.com/api/v1/users/' + userId")).toBe(
      '/api/v1/users/{userId}'
    );
    expect(normalizeApiEndpointPath('"/api/v1/pois/" + this.data.poiId + "/detail"')).toBe(
      '/api/v1/pois/{poiId}/detail'
    );
    expect(normalizeApiEndpointPath('"/api/v1/admin/../public/./items?page=1"')).toBe(
      '/api/v1/public/items'
    );
    expect(normalizeApiEndpointPath('"/api/\u202ev1/\u0007pois"')).toBe('/api/v1/pois');
    expect(normalizeApiEndpointPath('tour-sync', '/cloud/')).toBe('/cloud/tour-sync');
  });
});
