import type { ApiEndpoint, MiniProgramModule, ModuleCategory, ReconstructGrade } from '../../types/rcv';

export type CityColorMode = 'category' | 'confidence' | 'grade';

export interface DistrictConfig {
  category: ModuleCategory;
  label: string;
  enLabel: string;
  accentHex: string;
  accentInt: number;
  centerX: number;
  centerZ: number;
  width: number;
  depth: number;
}

export interface BuildingLayout {
  module: MiniProgramModule;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  district: DistrictConfig;
}

export interface ApiBeaconLayout {
  api: ApiEndpoint;
  x: number;
  y: number;
  z: number;
  colorInt: number;
  colorHex: string;
}

export const CATEGORY_COLORS: Record<ModuleCategory, { hex: string; int: number; label: string }> = {
  pages: { hex: '#06B6D4', int: 0x06b6d4, label: 'Pages 核心页面' },
  components: { hex: '#10B981', int: 0x10b981, label: 'Components 组件' },
  services: { hex: '#F59E0B', int: 0xf59e0b, label: 'Services 契约服务' },
  utils: { hex: '#8B5CF6', int: 0x8b5cf6, label: 'Utils 空间算法' },
  store: { hex: '#EC4899', int: 0xec4899, label: 'Store 全局状态' },
};

export const GRADE_COLORS: Record<ReconstructGrade, { hex: string; int: number; label: string }> = {
  A: { hex: '#10B981', int: 0x10b981, label: 'A 级 · 可全量重建' },
  B: { hex: '#F59E0B', int: 0xf59e0b, label: 'B 级 · 需补设计' },
  C: { hex: '#F43F5E', int: 0xf43f5e, label: 'C 级 · 降级裁剪' },
};

/**
 * Box-plot tiered heights (Q1..Q4+) prevent "skyscraper needle" distortion
 * while preserving clear visual hierarchy across complexity tiers.
 */
const BOX_PLOT_TIER_HEIGHTS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 0.95,
  2: 1.65,
  3: 2.45,
  4: 3.35,
  5: 4.35,
};

export const DISTRICT_CONFIGS: DistrictConfig[] = [
  {
    category: 'pages',
    label: 'Pages · 核心页面区',
    enLabel: 'PAGES DISTRICT',
    accentHex: '#06B6D4',
    accentInt: 0x06b6d4,
    centerX: -3.6,
    centerZ: 1.8,
    width: 8.6,
    depth: 6.4,
  },
  {
    category: 'components',
    label: 'Components · 交互组件区',
    enLabel: 'COMPONENTS DISTRICT',
    accentHex: '#10B981',
    accentInt: 0x10b981,
    centerX: 4.9,
    centerZ: 2.6,
    width: 6.4,
    depth: 4.6,
  },
  {
    category: 'services',
    label: 'Services · 契约通信区',
    enLabel: 'SERVICES DISTRICT',
    accentHex: '#F59E0B',
    accentInt: 0xf59e0b,
    centerX: 4.9,
    centerZ: -2.9,
    width: 6.4,
    depth: 4.6,
  },
  {
    category: 'utils',
    label: 'Utils · 空间算法区',
    enLabel: 'UTILS DISTRICT',
    accentHex: '#8B5CF6',
    accentInt: 0x8b5cf6,
    centerX: -5.5,
    centerZ: -3.4,
    width: 4.6,
    depth: 3.6,
  },
  {
    category: 'store',
    label: 'Store · 全局状态区',
    enLabel: 'STORE CORE',
    accentHex: '#EC4899',
    accentInt: 0xec4899,
    centerX: -0.6,
    centerZ: -3.4,
    width: 3.6,
    depth: 3.6,
  },
];

function safeFiniteNumber(value: unknown, fallback: number, min = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, value);
}

export function getModuleColor(mod: MiniProgramModule, mode: CityColorMode): { hex: string; int: number } {
  if (mode === 'category') {
    const c = CATEGORY_COLORS[mod.category] ?? CATEGORY_COLORS.pages;
    return { hex: c.hex, int: c.int };
  }
  if (mode === 'grade') {
    const g = GRADE_COLORS[mod.grade] ?? GRADE_COLORS.A;
    return { hex: g.hex, int: g.int };
  }
  // confidence mode
  const conf = safeFiniteNumber(mod.confidence, 0, 0);
  if (conf >= 0.9) return { hex: '#10B981', int: 0x10b981 };
  if (conf >= 0.78) return { hex: '#06B6D4', int: 0x06b6d4 };
  if (conf >= 0.6) return { hex: '#F59E0B', int: 0xf59e0b };
  return { hex: '#F43F5E', int: 0xf43f5e };
}

export function getTierLabel(tier: 1 | 2 | 3 | 4 | 5): string {
  switch (tier) {
    case 1:
      return 'T1 · Q1 基础模块';
    case 2:
      return 'T2 · Q2 常规模块';
    case 3:
      return 'T3 · Q3 核心模块';
    case 4:
      return 'T4 · Q4 关键枢纽';
    case 5:
      return 'T5 · Q4+ 架构核心';
  }
}

export function computeCityLayout(
  modules: MiniProgramModule[],
  apiEndpoints: ApiEndpoint[]
): {
  districts: DistrictConfig[];
  buildings: BuildingLayout[];
  apiBeacons: ApiBeaconLayout[];
} {
  const byCategory = new Map<ModuleCategory, MiniProgramModule[]>();
  modules.forEach((m) => {
    const list = byCategory.get(m.category) ?? [];
    list.push(m);
    byCategory.set(m.category, list);
  });

  const activeDistricts = DISTRICT_CONFIGS.filter((d) => (byCategory.get(d.category)?.length ?? 0) > 0);
  const buildings: BuildingLayout[] = [];

  activeDistricts.forEach((district) => {
    const list = [...(byCategory.get(district.category) ?? [])].sort(
      (a, b) => safeFiniteNumber(b.loc, 0) - safeFiniteNumber(a.loc, 0)
    );
    const count = list.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt(count * (district.width / district.depth))));
    const rows = Math.max(1, Math.ceil(count / cols));

    const padX = 0.85;
    const padZ = 0.85;
    const usableW = Math.max(1.4, district.width - padX * 2);
    const usableD = Math.max(1.4, district.depth - padZ * 2);
    const cellW = usableW / cols;
    const cellD = usableD / rows;

    list.forEach((mod, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const itemsInRow = row === rows - 1 ? count - row * cols : cols;
      const rowOffset = ((cols - itemsInRow) * cellW) / 2;

      const x = district.centerX - usableW / 2 + rowOffset + (col + 0.5) * cellW;
      const z = district.centerZ - usableD / 2 + (row + 0.5) * cellD;

      // Base footprint reflects state & data complexity, guarded against NaN / Infinity
      const safeComplexity = safeFiniteNumber(mod.complexity, 1, 0);
      const safeLoc = safeFiniteNumber(mod.loc, 0, 0);
      const storageCount = Array.isArray(mod.storageKeys) ? mod.storageKeys.length : 0;
      const stateCount = Array.isArray(mod.stateIds) ? mod.stateIds.length : 0;
      const dataComplexity = safeComplexity + storageCount * 2.5 + stateCount * 1.5;
      const normFootprint = Math.min(1, Math.max(0.28, dataComplexity / 36));
      const maxFootprint = Math.min(cellW * 0.72, cellD * 0.72, 1.55);
      const minFootprint = Math.min(maxFootprint * 0.62, 0.78);
      const baseSize = minFootprint + (maxFootprint - minFootprint) * normFootprint;

      // Box-plot tiered height + subtle LOC micro-modulation (±0.22)
      const baseTierH = BOX_PLOT_TIER_HEIGHTS[mod.heightTier] ?? 1.8;
      const locMicro = Math.min(0.22, (safeLoc / 500) * 0.22);
      const height = Number((baseTierH + locMicro).toFixed(2));

      buildings.push({
        module: mod,
        x,
        z,
        width: Number(baseSize.toFixed(2)),
        depth: Number((baseSize * 0.92).toFixed(2)),
        height,
        district,
      });
    });
  });

  // Arrange API contract beacons in a sleek northern arc overlooking the city
  const apiCount = apiEndpoints.length;
  const apiBeacons: ApiBeaconLayout[] = apiEndpoints.map((api, idx) => {
    const t = apiCount <= 1 ? 0.5 : idx / (apiCount - 1);
    const angle = -Math.PI * 0.82 + t * Math.PI * 0.64; // northern semicircular arc
    const radiusX = 9.2;
    const radiusZ = 7.4;
    const x = Math.cos(angle) * radiusX;
    const z = Math.sin(angle) * radiusZ - 1.5;
    const y = 1.65 + (idx % 2) * 0.45;

    const colorHex =
      api.diffStatus === 'consistent'
        ? '#06B6D4'
        : api.diffStatus === 'code_only'
          ? '#F59E0B'
          : '#F43F5E';
    const colorInt =
      api.diffStatus === 'consistent'
        ? 0x06b6d4
        : api.diffStatus === 'code_only'
          ? 0xf59e0b
          : 0xf43f5e;

    return { api, x, y, z, colorHex, colorInt };
  });

  return { districts: activeDistricts, buildings, apiBeacons };
}
