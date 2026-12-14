import { describe, it, expect } from 'vitest';
import {
  translateSlugToChinese,
  inferReadableModuleName,
  detectRepeatedBrandTitles,
  ensureUniqueModuleNames,
} from '../src/utils/semanticFeatureInferer';
import { computeCityLayout } from '../src/components/SoftwareCity/cityLayout';
import { TOUR_GUIDE_DATASET } from '../src/data/tourGuideData';
import type { MiniProgramModule } from '../src/types/rcv';

describe('semanticFeatureInferer prototype safety & naming quality', () => {
  it('does not crash on Object.prototype keys like __proto__, toString, constructor', () => {
    expect(translateSlugToChinese('__proto__')).toBeNull();
    expect(translateSlugToChinese('toString')).toBeNull();
    expect(translateSlugToChinese('constructor')).toBeNull();

    const name = inferReadableModuleName({
      slug: 'toString',
      route: '/toString',
      pageTitles: {},
      brandTitles: new Set(),
      files: [{ path: '__proto__.js', content: '' }],
      templateLabels: [],
    });
    expect(typeof name).toBe('string');
    expect(name).toBe('toString 页面');

    const brands = detectRepeatedBrandTitles({ app: '智游西湖' });
    expect(brands.has('智游西湖')).toBe(true);
  });

  it('merges overlapping boundary characters in compound slugs (audio-player -> 语音播放器)', () => {
    expect(translateSlugToChinese('audio-player')).toBe('语音播放器');
  });

  it('keeps the first duplicate module name clean and disambiguates only subsequent duplicates', () => {
    const mods = [
      { name: '景点详情', route: '/pages/poi/detail', slug: 'poi/detail' },
      { name: '景点详情', route: '/pages/spot/detail', slug: 'spot/detail' },
      { name: '景点详情', route: '/pages/spot/detail', slug: 'spot/detail' },
    ];
    ensureUniqueModuleNames(mods);
    expect(mods[0].name).toBe('景点详情');
    expect(mods[1].name).toBe('景点详情 (spot/detail)');
    expect(mods[2].name).toBe('景点详情 (spot/detail #2)');
  });
});

describe('cityLayout NaN/Infinity safety & tourGuideData consistency', () => {
  it('guards against NaN, Infinity, and negative metrics in computeCityLayout', () => {
    const badModule: MiniProgramModule = {
      ...TOUR_GUIDE_DATASET.modules[0],
      id: 'mod-nan',
      loc: Number.NaN,
      complexity: Number.POSITIVE_INFINITY,
      confidence: Number.NaN,
      heightTier: 99 as unknown as 1,
    };
    const layout = computeCityLayout([badModule], TOUR_GUIDE_DATASET.apiEndpoints.slice(0, 2));
    expect(layout.buildings).toHaveLength(1);
    const b = layout.buildings[0];
    expect(Number.isFinite(b.x)).toBe(true);
    expect(Number.isFinite(b.z)).toBe(true);
    expect(Number.isFinite(b.width) && b.width > 0).toBe(true);
    expect(Number.isFinite(b.depth) && b.depth > 0).toBe(true);
    expect(Number.isFinite(b.height) && b.height > 0).toBe(true);
  });

  it('ensures built-in tourGuideData vPhaseMetrics are internally consistent', () => {
    const actualPassed = TOUR_GUIDE_DATASET.e2ePaths.filter((p) => p.status === 'passed').length;
    expect(TOUR_GUIDE_DATASET.vPhaseMetrics.e2ePassCount).toBe(actualPassed);
    expect(TOUR_GUIDE_DATASET.vPhaseMetrics.e2ePassCount).toBe(7);

    const avgLatency =
      TOUR_GUIDE_DATASET.apiEndpoints.reduce((sum, a) => sum + a.mockLatencyMs, 0) /
      TOUR_GUIDE_DATASET.apiEndpoints.length;
    expect(TOUR_GUIDE_DATASET.vPhaseMetrics.avgMockLatencyMs).toBe(Number(avgLatency.toFixed(1)));
    expect(TOUR_GUIDE_DATASET.vPhaseMetrics.avgMockLatencyMs).toBe(52.7);
  });
});
