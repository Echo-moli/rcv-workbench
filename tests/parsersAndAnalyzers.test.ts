import { describe, it, expect } from 'vitest';
import { parseMiniProgramSource } from '../src/utils/liveMiniProgramParser';
import {
  analyzeFrontendFiles,
  synthesizeRcvDatasetFromAnalysis,
  SAMPLE_FRONTEND_BUNDLES,
} from '../src/utils/multiFrontendAnalyzer';

describe('liveMiniProgramParser regression fixes', () => {
  it('ignores fake wx.request inside comments, strings, and regex literals', () => {
    const code = [
      '// wx.request({ url: "https://fake.com/a" })',
      '/* wx.request({ url: "https://fake.com/b" }) */',
      'const doc = "wx.request({ url: \'https://fake.com/c\' })";',
      'const pat = /wx\\.request\\(/;',
      'wx.request({',
      '  url: "https://real.com/api/v1/pois/" + poiId,',
      '  method: "POST",',
      '  data: { scenicId: "westlake" }',
      '});',
    ].join('\n');

    const res = parseMiniProgramSource(code);
    expect(res.apis).toHaveLength(1);
    expect(res.apis[0].line).toBe(5);
    expect(res.apis[0].method).toBe('POST');
    expect(res.apis[0].normalizedPath).toBe('/api/v1/pois/{poiId}');
    expect(res.apis[0].paramKeys).toEqual(['scenicId']);
  });

  it('reports exact line 3 for Page.data under CRLF line endings', () => {
    const code = 'Page({\r\n  // comment\r\n  data: {\r\n    poiList: []\r\n  }\r\n});';
    const res = parseMiniProgramSource(code);
    const dataKey = res.stateKeys.find((k) => k.key === 'poiList' && k.source === 'Page.data');
    expect(dataKey).toBeDefined();
    expect(dataKey?.line).toBe(3);
  });

  it('handles large sources in linear time without O(n^2) degradation', () => {
    const chunks = Array.from(
      { length: 2000 },
      (_, i) => `wx.request({ url: '/api/v1/item/${i}', method: 'GET' });`
    ).join('\n');
    const start = performance.now();
    const res = parseMiniProgramSource(chunks);
    const elapsed = performance.now() - start;
    expect(res.apis).toHaveLength(2000);
    expect(res.apis[1999].line).toBe(2000);
    expect(elapsed).toBeLessThan(1500);
  });
});

describe('multiFrontendAnalyzer & synthesizer regression fixes', () => {
  it('never produces dangling mod-u-1 references on empty project input', () => {
    const analysis = analyzeFrontendFiles([], '空工程');
    const dataset = synthesizeRcvDatasetFromAnalysis(analysis);
    expect(dataset.modules).toHaveLength(0);
    expect(dataset.stateNodes.every((s) => s.moduleId === '')).toBe(true);
    expect(dataset.e2ePaths.every((p) => !p.moduleIds.includes('mod-u-1'))).toBe(true);
  });

  it('tallies mixed framework votes non-exclusively and preserves concatenated variable names', () => {
    const analysis = analyzeFrontendFiles(
      [
        {
          path: 'src/hybrid.tsx',
          size: 300,
          content: [
            "import React, { useState } from 'react';",
            'Page({',
            '  // comment',
            '  data: { count: 0 },',
            '  load(userId) {',
            '    // wx.request({ url: "/fake" })',
            '    wx.request({ url: "https://api.example.com/v1/users/" + userId });',
            '  }',
            '});',
          ].join('\r\n'),
        },
      ],
      '混合测试工程'
    );
    expect(analysis.frameworkBreakdown['wechat-miniprogram']).toBeGreaterThan(0);
    expect(analysis.frameworkBreakdown.react).toBeGreaterThan(0);
    expect(analysis.apis).toHaveLength(1);
    expect(analysis.apis[0].normalizedPath).toBe('/v1/users/{userId}');
    const pageState = analysis.states.find((s) => s.key === 'count' && s.kind === 'Page.data');
    expect(pageState?.line).toBe(4);
  });

  it('analyzes all 3 built-in sample bundles cleanly with zero dangling references', () => {
    for (const bundle of SAMPLE_FRONTEND_BUNDLES) {
      const analysis = analyzeFrontendFiles(bundle.files, bundle.name);
      const dataset = synthesizeRcvDatasetFromAnalysis(analysis);
      const modIds = new Set(dataset.modules.map((m) => m.id));
      expect(dataset.modules.length).toBeGreaterThan(0);
      expect(dataset.apiEndpoints.length).toBeGreaterThan(0);
      for (const api of dataset.apiEndpoints) {
        for (const mid of api.moduleIds) {
          expect(modIds.has(mid)).toBe(true);
        }
      }
    }
  });
});
