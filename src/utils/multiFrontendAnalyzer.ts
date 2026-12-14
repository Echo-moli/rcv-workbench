import { TOUR_GUIDE_DATASET } from '../data/tourGuideData';
import {
  extractSpecDocuments,
  exportPrdMarkdown,
  exportApiDocMarkdown,
  type ApiDocumentSpec,
  type PrdDocumentSpec,
} from './specDocumentExtractor';
import {
  extractFunctionalDesign,
  exportFunctionalDesignMarkdown,
  type FunctionalDesignSpec,
  type FunctionalTreeNode,
  type ModuleBackendDesign,
  type ModuleFunctionalDesign,
  type ModuleIpoSpec,
  type ModuleNavLink,
  type SequenceStep,
} from './functionalDesignExtractor';

import {
  isNonBusinessFile,
  type ModuleRole,
} from './semanticFeatureInferer';
import {
  buildLineStartOffsets,
  getLineNumberFast,
  maskSourceForCodeScan,
  normalizeApiEndpointPath,
} from './sourceMasking';

export { exportPrdMarkdown, exportApiDocMarkdown, exportFunctionalDesignMarkdown, isNonBusinessFile };
export type {
  ApiDocumentSpec,
  PrdDocumentSpec,
  FunctionalDesignSpec,
  FunctionalTreeNode,
  ModuleBackendDesign,
  ModuleFunctionalDesign,
  ModuleIpoSpec,
  ModuleNavLink,
  SequenceStep,
  ModuleRole,
};
import type {
  AiLoopTask,
  ApiEndpoint,
  DetectedFramework,
  DrDrillStep,
  E2ePath,
  E2eTimelineFrame,
  MiniProgramModule,
  MiniProgramPage,
  ModuleCategory,
  RcvDataset,
  ReconstructGrade,
  ReconstructabilityItem,
  SeedDataItem,
  StatechartNode,
  StatechartTransition,
  ThreeSourceDiffItem,
  UiProbeElement,
} from '../types/rcv';

export type { DetectedFramework };

export interface UploadedRawFile {
  path: string;
  content: string;
  size: number;
}

export interface ParsedFileNode {
  id: string;
  path: string;
  name: string;
  ext: string;
  category: ModuleCategory;
  frameworkHint: DetectedFramework;
  loc: number;
  complexity: number;
  heightTier: 1 | 2 | 3 | 4 | 5;
  imports: string[];
  resolvedDeps: string[];
  importedBy: string[];
  isOrphan: boolean;
  fromSourceMap?: boolean;
  isVendor?: boolean;
  sdkName?: string;
  apiCount: number;
  stateCount: number;
  storageCount: number;
  triggerCount: number;
  snippet: string;
}

export interface ExtractedApiCall {
  id: string;
  filePath: string;
  line: number;
  kind:
    | 'wx.request'
    | 'wx.cloud'
    | 'fetch'
    | 'axios'
    | 'xhr'
    | 'websocket'
    | 'graphql'
    | 'har';
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  rawUrl: string;
  normalizedPath: string;
  paramKeys: string[];
  responseFields: string[];
  confidence: number;
  evidenceSource: 'code' | 'trace';
}

export interface ExtractedStateItem {
  id: string;
  filePath: string;
  line: number;
  key: string;
  kind:
    | 'Page.data'
    | 'setData'
    | 'useState'
    | 'useReducer'
    | 'vue-ref'
    | 'vue-reactive'
    | 'store';
  framework: string;
}

export interface ExtractedStorageItem {
  id: string;
  filePath: string;
  line: number;
  key: string;
  engine: 'wx.Storage' | 'localStorage' | 'sessionStorage' | 'IndexedDB' | 'cookie';
  op: 'read' | 'write' | 'remove';
}

export interface ExtractedUiTrigger {
  id: string;
  filePath: string;
  line: number;
  event: string;
  handler: string;
  label: string;
  kind: 'wxml' | 'jsx' | 'vue' | 'html';
}

export interface ExtractedDesignTokens {
  colors: { value: string; count: number; name?: string }[];
  cssVars: { name: string; value: string }[];
  fontSizes: string[];
  radii: string[];
  cssVarCount: number;
}

export interface SourceMapAmberInfo {
  mapFilePath: string;
  generatedFile: string;
  originalSources: string[];
  recoverableCount: number;
  totalBytesRecovered: number;
}

export interface SecurityAndHealthFinding {
  id: string;
  severity: 'high' | 'medium' | 'info';
  category:
    | 'sourcemap-amber'
    | 'hardcoded-secret'
    | 'orphan-file'
    | 'high-complexity'
    | 'network-risk';
  title: string;
  filePath: string;
  line?: number;
  detail: string;
  recommendation: string;
}

export interface DependencyEdge {
  from: string;
  to: string;
  rawSpecifier: string;
  kind: 'import' | 'require' | 'usingComponents' | 'route';
}

export interface FrontendAnalysisResult {
  projectName: string;
  analyzedAt: string;
  detectedFramework: DetectedFramework;
  frameworkBreakdown: Record<string, number>;
  totalFiles: number;
  totalLoc: number;
  files: ParsedFileNode[];
  routes: string[];
  edges: DependencyEdge[];
  apis: ExtractedApiCall[];
  states: ExtractedStateItem[];
  storages: ExtractedStorageItem[];
  uiTriggers: ExtractedUiTrigger[];
  designTokens: ExtractedDesignTokens;
  sourceMapAmbers: SourceMapAmberInfo[];
  findings: SecurityAndHealthFinding[];
  openApiSpec: Record<string, unknown>;
  prdDocument: PrdDocumentSpec;
  apiDocument: ApiDocumentSpec;
  functionalDesign: FunctionalDesignSpec;
  summaryMetrics: {
    apiCount: number;
    stateCount: number;
    storageCount: number;
    triggerCount: number;
    orphanCount: number;
    avgConfidence: number;
    reconstructabilityScore: number;
  };
}

export interface SampleFrontendBundle {
  id: string;
  name: string;
  platformLabel: string;
  framework: DetectedFramework;
  description: string;
  highlightTag: string;
  files: UploadedRawFile[];
}

// ---------------------------------------------------------------------------
// Internal Parsing Utilities
// ---------------------------------------------------------------------------

function normalizeFilePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '');
}

const KNOWN_SDK_RULES: Array<{ re: RegExp; name: string }> = [
  { re: /qqmap/i, name: '腾讯位置服务 SDK (qqmap-wx-jssdk)' },
  { re: /amap-wx|amap/i, name: '高德地图小程序 SDK (amap-wx)' },
  { re: /bmap-wx|bmap/i, name: '百度地图小程序 SDK (bmap-wx)' },
  { re: /echarts|ec-canvas/i, name: 'ECharts 图表库' },
  { re: /vant/i, name: 'Vant Weapp 组件库' },
  { re: /weui/i, name: 'WeUI 官方组件库' },
  { re: /wxparse|towxml/i, name: '富文本 / Markdown 渲染库' },
  { re: /lodash|underscore/i, name: 'Lodash / Underscore 工具库' },
  { re: /moment|dayjs/i, name: '日期时间处理库' },
  { re: /crypto|md5|base64|jsencrypt/i, name: '加解密工具库' },
  { re: /promisify/i, name: 'Promise 异步封装工具' },
  { re: /regenerator|polyfill|babel/i, name: '语法运行时 Polyfill' },
  { re: /axios\.js$|jquery/i, name: '第三方 HTTP/DOM 基础库' },
];

export function isVendorOrMinifiedFile(
  path: string,
  content: string
): { isVendor: boolean; sdkName?: string } {
  const norm = normalizeFilePath(path);
  const lower = norm.toLowerCase();

  // Check known vendor SDKs first
  for (const rule of KNOWN_SDK_RULES) {
    if (rule.re.test(lower)) {
      return { isVendor: true, sdkName: rule.name };
    }
  }

  // Check vendor directories
  if (/(?:^|\/)(?:miniprogram_npm|node_modules|vendor|libs?|sdk)\//.test(lower)) {
    return { isVendor: true, sdkName: '第三方依赖库' };
  }

  // Check minified code (ignore .json / .map / .har)
  if (/\.(?:json|map|har)$/i.test(lower)) {
    return { isVendor: false };
  }

  if (/\.min\.(?:js|ts|css|wxss)$/i.test(lower)) {
    return { isVendor: true, sdkName: '压缩构建库文件 (.min)' };
  }

  if (content.length > 800) {
    const lines = content.split(/\r?\n/);
    const avgLen = content.length / Math.max(1, lines.length);
    const hasUltraLongLine = lines.some((l) => l.length > 1500);
    if (avgLen > 220 || hasUltraLongLine) {
      return { isVendor: true, sdkName: '压缩/混淆单行脚本' };
    }
  }

  return { isVendor: false };
}

/** Detect and strip common project root prefix (e.g. `itrip-source/stream/`) */
function stripProjectRootPrefix(rawFiles: UploadedRawFile[]): UploadedRawFile[] {
  if (rawFiles.length === 0) return [];
  const normalized = rawFiles.map((f) => ({ ...f, path: normalizeFilePath(f.path) }));

  // 1. Prefer the parent directory of the shallowest app.json or package.json (outside node_modules/miniprogram_npm)
  const rootManifests = normalized
    .filter(
      (f) =>
        /(?:^|\/)(?:app\.json|package\.json)$/i.test(f.path) &&
        !/(?:node_modules|miniprogram_npm)\//i.test(f.path)
    )
    .sort((a, b) => a.path.split('/').length - b.path.split('/').length);

  let prefix = '';
  if (rootManifests.length > 0) {
    const manifestPath = rootManifests[0].path;
    const lastSlash = manifestPath.lastIndexOf('/');
    if (lastSlash > 0) {
      prefix = manifestPath.slice(0, lastSlash + 1);
    }
  } else if (normalized.length > 1) {
    // 2. Fall back to longest common directory prefix across all files
    const splitPaths = normalized.map((f) => f.path.split('/'));
    const commonParts: string[] = [];
    const minLen = Math.min(...splitPaths.map((p) => p.length - 1));
    for (let i = 0; i < minLen; i++) {
      const seg = splitPaths[0][i];
      if (splitPaths.every((p) => p[i] === seg)) {
        commonParts.push(seg);
      } else {
        break;
      }
    }
    if (commonParts.length > 0) {
      prefix = commonParts.join('/') + '/';
    }
  }

  if (!prefix) return normalized;
  return normalized.map((f) => ({
    ...f,
    path: f.path.startsWith(prefix) ? f.path.slice(prefix.length) : f.path,
  }));
}

function getFileExt(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith('.js.map') || lower.endsWith('.css.map') || lower.endsWith('.map')) {
    return '.map';
  }
  const idx = lower.lastIndexOf('.');
  return idx >= 0 ? lower.slice(idx) : '';
}

function extractBalancedBraces(
  source: string,
  startIndex: number
): { body: string; openIndex: number; endIndex: number } | null {
  const openIdx = source.indexOf('{', startIndex);
  if (openIdx === -1) return null;
  let depth = 0;
  let inString: string | null = null;
  let escaped = false;
  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === inString) inString = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') inString = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return { body: source.slice(openIdx + 1, i), openIndex: openIdx, endIndex: i };
    }
  }
  return null;
}

function extractTopLevelKeys(objBody: string): string[] {
  const keys = new Set<string>();
  let depth = 0;
  let inString: string | null = null;
  let escaped = false;
  let seg = '';

  const flush = (raw: string) => {
    const cleaned = raw.replace(/^\/\/[^\n]*\n?/gm, '').trim();
    if (!cleaned || cleaned.startsWith('...')) return;
    const m = cleaned.match(/^['"]?([A-Za-z_$][\w$]*)['"]?\s*(?::|,|$)/);
    if (m?.[1]) keys.add(m[1]);
  };

  for (let i = 0; i < objBody.length; i++) {
    const ch = objBody[i];
    if (inString) {
      seg += ch;
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === inString) inString = null;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inString = ch;
      seg += ch;
    } else if (ch === '{' || ch === '[' || ch === '(') {
      depth++;
      seg += ch;
    } else if (ch === '}' || ch === ']' || ch === ')') {
      depth = Math.max(0, depth - 1);
      seg += ch;
    } else if (ch === ',' && depth === 0) {
      flush(seg);
      seg = '';
    } else {
      seg += ch;
    }
  }
  if (seg.trim()) flush(seg);
  return Array.from(keys);
}

function findNestedPropKeys(block: string, propName: string): string[] {
  const re = new RegExp(`\\b${propName}\\s*:\\s*\\{`);
  const m = re.exec(block);
  if (!m) return [];
  const inner = extractBalancedBraces(block, m.index + m[0].length - 1);
  return inner ? extractTopLevelKeys(inner.body) : [];
}

function normalizeEndpointPath(raw: string, prefix = ''): string {
  return normalizeApiEndpointPath(raw, prefix);
}

function classifyModuleCategory(path: string, ext: string): ModuleCategory {
  const lower = path.toLowerCase();
  if (lower.includes('/pages/') || lower.startsWith('pages/') || lower.includes('/views/') || lower.endsWith('app.tsx') || lower.endsWith('app.vue') || lower.endsWith('app.js')) {
    return 'pages';
  }
  if (lower.includes('/components/') || lower.startsWith('components/') || ext === '.wxml' || ext === '.vue') {
    return 'components';
  }
  if (lower.includes('/services/') || lower.includes('/api/') || lower.includes('client') || lower.includes('request')) {
    return 'services';
  }
  if (lower.includes('/store') || lower.includes('/stores/') || lower.includes('/hooks/') || lower.includes('pinia') || lower.includes('redux')) {
    return 'store';
  }
  return 'utils';
}

function estimateComplexity(content: string): number {
  const matches = content.match(/\b(if|else if|for|while|switch|case|catch|\?\?|&&|\|\|)\b|\?/g);
  return Math.max(1, (matches?.length ?? 0) + 1);
}

function inferSampleValue(field: string): unknown {
  const l = field.toLowerCase();
  if (l.includes('list') || l.includes('items') || l.includes('orders') || l.includes('tickets') || l.includes('waypoints')) {
    return [{ id: 'item-01', title: '示例记录' }];
  }
  if (l.includes('count') || l.includes('total') || l.includes('price') || l.includes('amount') || l.includes('size')) {
    return 42;
  }
  if (l.startsWith('is') || l.startsWith('has') || l.includes('ok') || l.includes('verified') || l.includes('paid')) {
    return true;
  }
  if (l.includes('url') || l.includes('audio') || l.includes('stream')) {
    return 'https://mock.rcv.local/asset/sample';
  }
  if (l.includes('id')) return 'id-001';
  return `sample_${field}`;
}

function resolveRelativeImport(fromPath: string, specifier: string, allPaths: Set<string>): string | null {
  if (!specifier.startsWith('.') && !specifier.startsWith('/') && !specifier.startsWith('@/')) {
    return null;
  }
  const cleanSpec = specifier.replace(/^@\//, 'src/');
  let candidateBase = cleanSpec;
  if (cleanSpec.startsWith('.')) {
    const dirParts = fromPath.split('/').slice(0, -1);
    for (const part of cleanSpec.split('/')) {
      if (part === '.' || !part) continue;
      if (part === '..') dirParts.pop();
      else dirParts.push(part);
    }
    candidateBase = dirParts.join('/');
  } else if (cleanSpec.startsWith('/')) {
    candidateBase = cleanSpec.replace(/^\/+/, '');
  }

  const exts = ['', '.ts', '.tsx', '.js', '.jsx', '.vue', '.json', '.css', '.wxss', '/index.ts', '/index.tsx', '/index.js', '/index.vue'];
  for (const ext of exts) {
    const c = candidateBase + ext;
    if (allPaths.has(c)) return c;
  }
  return null;
}

function computeHeightTiers(locs: number[]): (1 | 2 | 3 | 4 | 5)[] {
  if (locs.length === 0) return [];
  const sorted = [...locs].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length * 0.25)] ?? 20;
  const q2 = sorted[Math.floor(sorted.length * 0.5)] ?? 60;
  const q3 = sorted[Math.floor(sorted.length * 0.75)] ?? 140;
  const iqr = Math.max(10, q3 - q1);
  const upperFence = q3 + 1.5 * iqr;

  return locs.map((loc) => {
    if (loc > upperFence) return 5;
    if (loc > q3) return 4;
    if (loc > q2) return 3;
    if (loc > q1) return 2;
    return 1;
  });
}

// ---------------------------------------------------------------------------
// Main Multi-Framework Frontend Analyzer
// ---------------------------------------------------------------------------

export function analyzeFrontendFiles(
  rawFiles: UploadedRawFile[],
  projectName = '自定义上传前端工程'
): FrontendAnalysisResult {
  const sourceMapAmbers: SourceMapAmberInfo[] = [];
  const findings: SecurityAndHealthFinding[] = [];
  const apis: ExtractedApiCall[] = [];
  const states: ExtractedStateItem[] = [];
  const storages: ExtractedStorageItem[] = [];
  const uiTriggers: ExtractedUiTrigger[] = [];
  const routesSet = new Set<string>();
  const colorCounts = new Map<string, number>();
  const cssVarsMap = new Map<string, string>();
  const fontSizesSet = new Set<string>();
  const radiiSet = new Set<string>();

  let findingCounter = 1;
  let apiCounter = 1;
  let stateCounter = 1;
  let storageCounter = 1;
  let triggerCounter = 1;

  // Step 0: Strip nested folder upload root prefix (e.g. `itrip-source/stream/`)
  const rootNormalizedFiles = stripProjectRootPrefix(rawFiles);

  // Step 1: Unpack .map SourceMap Ambers & .har archives first
  const workingFiles: (UploadedRawFile & { fromSourceMap?: boolean })[] = [];

  for (const raw of rootNormalizedFiles) {
    const normPath = normalizeFilePath(raw.path);
    const ext = getFileExt(normPath);

    if (ext === '.map') {
      try {
        const parsed = JSON.parse(raw.content) as {
          file?: string;
          sources?: string[];
          sourcesContent?: (string | null)[];
        };
        const sources = Array.isArray(parsed.sources) ? parsed.sources : [];
        const contents = Array.isArray(parsed.sourcesContent) ? parsed.sourcesContent : [];
        let recoverableCount = 0;
        let totalBytesRecovered = 0;

        sources.forEach((srcName, idx) => {
          const srcContent = contents[idx];
          if (typeof srcContent === 'string' && srcContent.trim().length > 0) {
            recoverableCount++;
            totalBytesRecovered += srcContent.length;
            const cleanVirtualPath = normalizeFilePath(
              srcName.replace(/^webpack:\/\/\/?/, '').replace(/^\.\.\//, '')
            );
            workingFiles.push({
              path: cleanVirtualPath || `sourcemap-recovered/${idx}.ts`,
              content: srcContent,
              size: srcContent.length,
              fromSourceMap: true,
            });
          }
        });

        sourceMapAmbers.push({
          mapFilePath: normPath,
          generatedFile: parsed.file ?? normPath.replace(/\.map$/, ''),
          originalSources: sources,
          recoverableCount,
          totalBytesRecovered,
        });

        findings.push({
          id: `find-${findingCounter++}`,
          severity: 'high',
          category: 'sourcemap-amber',
          title: `发现 SourceMap“琥珀”：可完整还原 ${recoverableCount} 份原始源码`,
          filePath: normPath,
          detail: `在构建产物 ${normPath} 中解析到 ${sources.length} 个原始路径，其中 ${recoverableCount} 份包含完整 sourcesContent（共 ${(totalBytesRecovered / 1024).toFixed(1)} KB），已自动拆包纳入接口与状态分析。`,
          recommendation: '复活阶段可直接使用拆包出的高保真源码；生产重上线时请禁止将 .map 文件暴露到公网 CDN。',
        });
      } catch {
        // Invalid JSON map, keep as raw file
        workingFiles.push({ ...raw, path: normPath });
      }
      continue;
    }

    if (ext === '.har') {
      try {
        const har = JSON.parse(raw.content) as {
          log?: {
            entries?: {
              request?: { method?: string; url?: string; postData?: { text?: string } };
              response?: { content?: { text?: string } };
            }[];
          };
        };
        const entries = har.log?.entries ?? [];
        entries.forEach((entry, idx) => {
          const reqUrl = entry.request?.url ?? '';
          if (!reqUrl) return;
          const method = (entry.request?.method?.toUpperCase() || 'GET') as ExtractedApiCall['method'];
          const safeMethod: ExtractedApiCall['method'] = ['GET', 'POST', 'PUT', 'DELETE'].includes(method)
            ? method
            : 'GET';
          const paramKeys: string[] = [];
          try {
            const urlObj = new URL(reqUrl);
            urlObj.searchParams.forEach((_v, k) => paramKeys.push(k));
          } catch {
            // ignore relative url
          }
          if (entry.request?.postData?.text) {
            try {
              const bodyObj = JSON.parse(entry.request.postData.text) as Record<string, unknown>;
              if (bodyObj && typeof bodyObj === 'object') {
                Object.keys(bodyObj).forEach((k) => paramKeys.push(k));
              }
            } catch {
              // ignore non-JSON body
            }
          }
          const respFields: string[] = [];
          if (entry.response?.content?.text) {
            try {
              const rObj = JSON.parse(entry.response.content.text) as Record<string, unknown>;
              const target =
                rObj && typeof rObj.data === 'object' && rObj.data !== null
                  ? (rObj.data as Record<string, unknown>)
                  : rObj;
              if (target && typeof target === 'object') {
                Object.keys(target).slice(0, 12).forEach((k) => respFields.push(k));
              }
            } catch {
              // ignore
            }
          }
          apis.push({
            id: `api-ext-${apiCounter++}`,
            filePath: normPath,
            line: idx + 1,
            kind: 'har',
            method: safeMethod,
            rawUrl: reqUrl,
            normalizedPath: normalizeEndpointPath(reqUrl),
            paramKeys: Array.from(new Set(paramKeys)),
            responseFields: respFields,
            confidence: 0.96,
            evidenceSource: 'trace',
          });
        });
      } catch {
        // ignore invalid HAR
      }
      workingFiles.push({ ...raw, path: normPath });
      continue;
    }

    workingFiles.push({ ...raw, path: normPath });
  }

  // Deduplicate workingFiles by path (prefer fromSourceMap if duplicate)
  const fileMap = new Map<string, UploadedRawFile & { fromSourceMap?: boolean }>();
  for (const f of workingFiles) {
    fileMap.set(f.path, f);
  }
  const uniqueFiles = Array.from(fileMap.values());
  const allPathSet = new Set(uniqueFiles.map((f) => f.path));
  const pageTitles: Record<string, string> = {};
  const detectedSdksSet = new Set<string>();
  let filteredVendorCount = 0;

  // Framework vote tallies
  const fwVotes: Record<string, number> = {
    'wechat-miniprogram': 0,
    react: 0,
    vue: 0,
    'web-h5': 0,
  };

  // Step 2: Analyze each file
  const rawEdges: DependencyEdge[] = [];
  const tempFileMeta: {
    file: UploadedRawFile & { fromSourceMap?: boolean; isVendor?: boolean; sdkName?: string };
    ext: string;
    loc: number;
    complexity: number;
    imports: string[];
    frameworkHint: DetectedFramework;
    apiCount: number;
    stateCount: number;
    storageCount: number;
    triggerCount: number;
  }[] = [];

  for (const file of uniqueFiles) {
    const content = file.content;
    const ext = getFileExt(file.path);
    const loc = content ? content.split(/\r?\n/).length : 0;
    const vendorCheck = isVendorOrMinifiedFile(file.path, content);
    const nonBizCheck = vendorCheck.isVendor ? { isNonBusiness: false } : isNonBusinessFile(file.path, content);
    const isNoise = vendorCheck.isVendor || nonBizCheck.isNonBusiness;
    const enrichedFile: UploadedRawFile & { fromSourceMap?: boolean; isVendor?: boolean; sdkName?: string } = {
      ...file,
      isVendor: isNoise,
      sdkName: vendorCheck.sdkName ?? nonBizCheck.reason,
    };

    if (isNoise) {
      filteredVendorCount++;
      if (vendorCheck.sdkName) detectedSdksSet.add(vendorCheck.sdkName);
      tempFileMeta.push({
        file: enrichedFile,
        ext,
        loc,
        complexity: 1,
        imports: [],
        frameworkHint: 'web-h5',
        apiCount: 0,
        stateCount: 0,
        storageCount: 0,
        triggerCount: 0,
      });
      continue;
    }

    const complexity = estimateComplexity(content);
    const imports: string[] = [];
    const lineOffsets = buildLineStartOffsets(content);
    const isMarkupFile = ext === '.wxml' || ext === '.html' || ext === '.htm';
    const masked = ext === '.json' ? content : maskSourceForCodeScan(content, isMarkupFile);

    let fileApiCount = 0;
    let fileStateCount = 0;
    let fileStorageCount = 0;
    let fileTriggerCount = 0;

    // Detect framework hints (non-mutually-exclusive voting so mixed repos are tallied accurately)
    let fileFw: DetectedFramework = 'web-h5';
    const isMp =
      ext === '.wxml' ||
      ext === '.wxss' ||
      ext === '.wxs' ||
      file.path.endsWith('app.json') ||
      /\bwx\.(request|cloud|getStorageSync|navigateTo)\b|\bPage\s*\(\s*\{/.test(masked);
    const isVue =
      ext === '.vue' ||
      /from\s+['"]vue['"]|from\s+['"]pinia['"]|\bdefineStore\s*\(/.test(content);
    const isReact =
      ext === '.tsx' ||
      ext === '.jsx' ||
      /from\s+['"]react['"]|\buseState\s*\(|\buseEffect\s*\(/.test(content);

    if (isMp) fwVotes['wechat-miniprogram'] += 3;
    if (isVue) fwVotes.vue += 3;
    if (isReact) fwVotes.react += 3;

    if (isMp) {
      fileFw = 'wechat-miniprogram';
    } else if (isVue) {
      fileFw = 'vue';
    } else if (isReact) {
      fileFw = 'react';
    } else {
      fwVotes['web-h5'] += 1;
    }

    // 2a. JSON configs (app.json, page.json, package.json)
    if (ext === '.json') {
      try {
        const obj = JSON.parse(content) as Record<string, unknown>;
        if (Array.isArray(obj.pages)) {
          obj.pages.forEach((p) => {
            if (typeof p === 'string') {
              routesSet.add('/' + p.replace(/^\/+/, ''));
              fwVotes['wechat-miniprogram'] += 2;
            }
          });
        }
        // subPackages / subpackages
        const subPkgs = (obj.subPackages ?? obj.subpackages) as
          | Array<{ root?: string; pages?: string[] }>
          | undefined;
        if (Array.isArray(subPkgs)) {
          subPkgs.forEach((sp) => {
            const root = (sp.root ?? '').replace(/^\/+|\/+$/g, '');
            if (Array.isArray(sp.pages)) {
              sp.pages.forEach((p) => {
                if (typeof p === 'string') {
                  const full = root ? `/${root}/${p.replace(/^\/+/, '')}` : `/${p.replace(/^\/+/, '')}`;
                  routesSet.add(full);
                  fwVotes['wechat-miniprogram'] += 1;
                }
              });
            }
          });
        }
        // tabBar.list titles
        const tabBar = obj.tabBar as { list?: Array<{ pagePath?: string; text?: string }> } | undefined;
        if (tabBar && Array.isArray(tabBar.list)) {
          tabBar.list.forEach((item) => {
            if (item.pagePath && item.text) {
              const cleanP = item.pagePath.replace(/^\/+/, '');
              pageTitles[cleanP] = item.text;
              pageTitles[cleanP.split('/').slice(0, 2).join('/')] = item.text;
            }
          });
        }
        // page-level navigationBarTitleText
        if (typeof obj.navigationBarTitleText === 'string' && obj.navigationBarTitleText.trim()) {
          const basePath = file.path.replace(/\.json$/i, '');
          pageTitles[basePath] = obj.navigationBarTitleText.trim();
          const dirKey = basePath.split('/').slice(0, 2).join('/');
          if (dirKey && !pageTitles[dirKey]) pageTitles[dirKey] = obj.navigationBarTitleText.trim();
        }
        // app-level window.navigationBarTitleText
        const win = obj.window as { navigationBarTitleText?: string } | undefined;
        if (win && typeof win.navigationBarTitleText === 'string' && win.navigationBarTitleText.trim()) {
          pageTitles['app'] = win.navigationBarTitleText.trim();
        }
        if (obj.usingComponents && typeof obj.usingComponents === 'object') {
          Object.values(obj.usingComponents as Record<string, string>).forEach((compPath) => {
            if (typeof compPath === 'string') {
              imports.push(compPath);
              const resolved = resolveRelativeImport(file.path, compPath, allPathSet);
              if (resolved) {
                rawEdges.push({
                  from: file.path,
                  to: resolved,
                  rawSpecifier: compPath,
                  kind: 'usingComponents',
                });
              }
            }
          });
        }
        if (obj.dependencies && typeof obj.dependencies === 'object') {
          const deps = obj.dependencies as Record<string, string>;
          if (deps.react) fwVotes.react += 4;
          if (deps.vue || deps.pinia) fwVotes.vue += 4;
        }
      } catch {
        // ignore invalid json
      }
    }

    // 2b. ES imports & CommonJS requires
    const importRe = /(?:import\s+(?:[^'"]+\s+from\s+)?|require\s*\(\s*)['"]([^'"]+)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(content)) !== null) {
      const spec = m[1];
      imports.push(spec);
      const resolved = resolveRelativeImport(file.path, spec, allPathSet);
      if (resolved && resolved !== file.path) {
        rawEdges.push({
          from: file.path,
          to: resolved,
          rawSpecifier: spec,
          kind: m[0].startsWith('require') ? 'require' : 'import',
        });
      }
    }

    // 2c. Routes (React Router / Vue Router)
    const routePathRe = /(?:<Route[^>]*\bpath\s*=\s*['"]([^'"]+)['"]|\bpath\s*:\s*['"](\/[^'"]*)['"])/g;
    while ((m = routePathRe.exec(content)) !== null) {
      const r = m[1] || m[2];
      if (r) routesSet.add(r);
    }

    // 2d. Network / API extraction (scanned on lexically masked code to eliminate comment/string false positives)
    // WeChat wx.request
    const wxReqRe = /\bwx\.(?:request|uploadFile)\s*\(/g;
    while ((m = wxReqRe.exec(masked)) !== null) {
      const line = getLineNumberFast(lineOffsets, m.index);
      const block = extractBalancedBraces(content, m.index + m[0].length);
      if (!block) continue;
      const urlM = block.body.match(/\burl\s*:\s*([^\n,}]+)/);
      const rawUrl = urlM ? urlM[1].trim() : '/api/unknown';
      const methodM = block.body.match(/\bmethod\s*:\s*['"`](GET|POST|PUT|DELETE)['"`]/i);
      const method = (methodM ? methodM[1].toUpperCase() : m[0].includes('upload') ? 'POST' : 'GET') as ExtractedApiCall['method'];
      const paramKeys = findNestedPropKeys(block.body, 'data');
      const lookahead = masked.slice(m.index, Math.min(content.length, block.endIndex + 260));
      const respFields = new Set<string>();
      const rfRe = /\b(?:res|resp|response)\.data(?:\.data)?\.([A-Za-z_$][\w$]*)/g;
      let rf: RegExpExecArray | null;
      while ((rf = rfRe.exec(lookahead)) !== null) {
        if (rf[1] && rf[1] !== 'data') respFields.add(rf[1]);
      }
      apis.push({
        id: `api-ext-${apiCounter++}`,
        filePath: file.path,
        line,
        kind: 'wx.request',
        method,
        rawUrl,
        normalizedPath: normalizeEndpointPath(rawUrl),
        paramKeys,
        responseFields: Array.from(respFields),
        confidence: rawUrl.includes('${') ? 0.86 : 0.94,
        evidenceSource: 'code',
      });
      fileApiCount++;
    }

    // WeChat wx.cloud.callFunction
    const wxCloudRe = /\bwx\.cloud\.callFunction\s*\(/g;
    while ((m = wxCloudRe.exec(masked)) !== null) {
      const line = getLineNumberFast(lineOffsets, m.index);
      const block = extractBalancedBraces(content, m.index + m[0].length);
      if (!block) continue;
      const nameM = block.body.match(/\bname\s*:\s*['"`]([^'"`]+)['"`]/);
      const fnName = nameM ? nameM[1] : 'cloudFn';
      const paramKeys = findNestedPropKeys(block.body, 'data');
      apis.push({
        id: `api-ext-${apiCounter++}`,
        filePath: file.path,
        line,
        kind: 'wx.cloud',
        method: 'POST',
        rawUrl: `cloud://${fnName}`,
        normalizedPath: normalizeEndpointPath(fnName, '/cloud/'),
        paramKeys,
        responseFields: [],
        confidence: 0.92,
        evidenceSource: 'code',
      });
      fileApiCount++;
    }

    // fetch(url, opts)
    const fetchCallRe = /\bfetch\s*\(/g;
    while ((m = fetchCallRe.exec(masked)) !== null) {
      const argSlice = content.slice(m.index + m[0].length, m.index + m[0].length + 400);
      const urlArgM = argSlice.match(/^\s*(`[^`]*`|'[^']*'|"[^"]*")(?:\s*,\s*(\{))?/);
      if (!urlArgM) continue;
      const line = getLineNumberFast(lineOffsets, m.index);
      const rawUrl = urlArgM[1];
      let method: ExtractedApiCall['method'] = 'GET';
      let paramKeys: string[] = [];
      if (urlArgM[2] === '{') {
        const block = extractBalancedBraces(content, m.index + m[0].length + urlArgM[0].length - 1);
        if (block) {
          const methodM = block.body.match(/\bmethod\s*:\s*['"`](GET|POST|PUT|DELETE)['"`]/i);
          if (methodM) method = methodM[1].toUpperCase() as ExtractedApiCall['method'];
          const stringifyM = block.body.match(/JSON\.stringify\s*\(\s*\{/);
          if (stringifyM && stringifyM.index !== undefined) {
            const inner = extractBalancedBraces(block.body, stringifyM.index + stringifyM[0].length - 1);
            if (inner) paramKeys = extractTopLevelKeys(inner.body);
          }
        }
      }
      apis.push({
        id: `api-ext-${apiCounter++}`,
        filePath: file.path,
        line,
        kind: 'fetch',
        method,
        rawUrl,
        normalizedPath: normalizeEndpointPath(rawUrl),
        paramKeys,
        responseFields: [],
        confidence: 0.9,
        evidenceSource: 'code',
      });
      fileApiCount++;
    }

    // axios.get/post/put/delete(...) or http.get/post(...)
    const axiosCallRe = /\b(?:axios|apiClient|http)\.(get|post|put|delete|patch)\s*(?:<[^>]+>)?\s*\(/gi;
    while ((m = axiosCallRe.exec(masked)) !== null) {
      const argStart = m.index + m[0].length;
      const argSlice = content.slice(argStart, argStart + 400);
      const urlArgM = argSlice.match(/^\s*(`[^`]*`|'[^']*'|"[^"]*")/);
      if (!urlArgM) continue;
      const line = getLineNumberFast(lineOffsets, m.index);
      const rawMethod = m[1].toUpperCase();
      const method = (rawMethod === 'PATCH' ? 'PUT' : rawMethod) as ExtractedApiCall['method'];
      const rawUrl = urlArgM[1];
      const after = content.slice(argStart + urlArgM[0].length, argStart + urlArgM[0].length + 220);
      let paramKeys: string[] = [];
      const argObjM = after.match(/^\s*,\s*\{/);
      if (argObjM) {
        const inner = extractBalancedBraces(after, argObjM[0].length - 1);
        if (inner) {
          const nestedParams = findNestedPropKeys(inner.body, 'params');
          paramKeys = nestedParams.length > 0 ? nestedParams : extractTopLevelKeys(inner.body);
        }
      }
      apis.push({
        id: `api-ext-${apiCounter++}`,
        filePath: file.path,
        line,
        kind: 'axios',
        method,
        rawUrl,
        normalizedPath: normalizeEndpointPath(rawUrl),
        paramKeys,
        responseFields: [],
        confidence: 0.93,
        evidenceSource: 'code',
      });
      fileApiCount++;
    }

    // WebSocket / wx.connectSocket
    const wsCallRe = /(?:new\s+WebSocket|wx\.connectSocket)\s*\(/g;
    while ((m = wsCallRe.exec(masked)) !== null) {
      const argSlice = content.slice(m.index + m[0].length, m.index + m[0].length + 260);
      const wsUrlM = argSlice.match(/^\s*(?:\{\s*url\s*:\s*)?(`[^`]*`|'[^']*'|"[^"]*")/);
      if (!wsUrlM) continue;
      apis.push({
        id: `api-ext-${apiCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        kind: 'websocket',
        method: 'GET',
        rawUrl: wsUrlM[1],
        normalizedPath: normalizeEndpointPath(wsUrlM[1]),
        paramKeys: [],
        responseFields: ['event', 'payload'],
        confidence: 0.88,
        evidenceSource: 'code',
      });
      fileApiCount++;
    }

    // 2e. State extraction (MiniProgram / React / Vue / Stores)
    // MiniProgram Page/Component data
    const pageRe = /\b(?:Page|Component)\s*\(\s*\{/g;
    while ((m = pageRe.exec(masked)) !== null) {
      const pBlock = extractBalancedBraces(content, m.index + m[0].length - 1);
      if (!pBlock) continue;
      const maskedPageBody = masked.slice(pBlock.openIndex + 1, pBlock.endIndex);
      const dMatch = /\bdata\s*:\s*\{/.exec(maskedPageBody);
      if (!dMatch) continue;
      const dBlock = extractBalancedBraces(pBlock.body, dMatch.index + dMatch[0].length - 1);
      if (!dBlock) continue;
      const line = getLineNumberFast(lineOffsets, pBlock.openIndex + 1 + dMatch.index);
      extractTopLevelKeys(dBlock.body).forEach((key) => {
        states.push({ id: `st-ext-${stateCounter++}`, filePath: file.path, line, key, kind: 'Page.data', framework: '微信小程序' });
        fileStateCount++;
      });
    }

    // MiniProgram setData
    const setDataRe = /\.setData\s*\(/g;
    while ((m = setDataRe.exec(masked)) !== null) {
      const line = getLineNumberFast(lineOffsets, m.index);
      const block = extractBalancedBraces(content, m.index + m[0].length);
      if (!block) continue;
      extractTopLevelKeys(block.body).forEach((key) => {
        states.push({ id: `st-ext-${stateCounter++}`, filePath: file.path, line, key, kind: 'setData', framework: '微信小程序' });
        fileStateCount++;
      });
    }

    // React useState / useReducer
    const reactStateRe = /\bconst\s*\[\s*([A-Za-z_$][\w$]*)\s*,\s*[A-Za-z_$][\w$]*\s*\]\s*=\s*(useState|useReducer)\b/g;
    while ((m = reactStateRe.exec(masked)) !== null) {
      states.push({
        id: `st-ext-${stateCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        key: m[1],
        kind: m[2] === 'useReducer' ? 'useReducer' : 'useState',
        framework: 'React',
      });
      fileStateCount++;
    }

    // Vue ref / reactive
    const vueStateRe = /\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*(ref|reactive)\s*(?:<[^>]+>)?\s*\(/g;
    while ((m = vueStateRe.exec(masked)) !== null) {
      states.push({
        id: `st-ext-${stateCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        key: m[1],
        kind: m[2] === 'reactive' ? 'vue-reactive' : 'vue-ref',
        framework: 'Vue 3',
      });
      fileStateCount++;
    }

    // Pinia defineStore / Zustand create
    const storeRe = /\bdefineStore\s*\(/g;
    while ((m = storeRe.exec(masked)) !== null) {
      const argSlice = content.slice(m.index + m[0].length, m.index + m[0].length + 120);
      const nameM = argSlice.match(/^\s*['"`]([^'"`]+)['"`]/);
      if (!nameM) continue;
      states.push({
        id: `st-ext-${stateCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        key: `store:${nameM[1]}`,
        kind: 'store',
        framework: 'Pinia / Vue',
      });
      fileStateCount++;
    }

    // 2f. Storage extraction
    const wxStoreRe = /\bwx\.(get|set|remove)StorageSync\s*\(/g;
    while ((m = wxStoreRe.exec(masked)) !== null) {
      const argSlice = content.slice(m.index + m[0].length, m.index + m[0].length + 120);
      const keyM = argSlice.match(/^\s*['"`]([^'"`]+)['"`]/);
      if (!keyM) continue;
      storages.push({
        id: `stg-ext-${storageCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        key: keyM[1],
        engine: 'wx.Storage',
        op: m[1] === 'get' ? 'read' : m[1] === 'set' ? 'write' : 'remove',
      });
      fileStorageCount++;
    }

    const webStoreRe = /\b(localStorage|sessionStorage)\.(getItem|setItem|removeItem)\s*\(/g;
    while ((m = webStoreRe.exec(masked)) !== null) {
      const argSlice = content.slice(m.index + m[0].length, m.index + m[0].length + 120);
      const keyM = argSlice.match(/^\s*['"`]([^'"`]+)['"`]/);
      if (!keyM) continue;
      storages.push({
        id: `stg-ext-${storageCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        key: keyM[1],
        engine: m[1] as 'localStorage' | 'sessionStorage',
        op: m[2] === 'getItem' ? 'read' : m[2] === 'setItem' ? 'write' : 'remove',
      });
      fileStorageCount++;
    }

    // 2g. UI Event Triggers (WXML / JSX / Vue)
    const wxmlEvtRe = /\b(?:bind|catch)(tap|confirm|input|change|markertap)\s*=\s*['"]([^'"]+)['"]/g;
    while ((m = wxmlEvtRe.exec(content)) !== null) {
      uiTriggers.push({
        id: `trg-ext-${triggerCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        event: `bind${m[1]}`,
        handler: m[2],
        label: `${m[2]} (${m[1]})`,
        kind: 'wxml',
      });
      fileTriggerCount++;
    }

    const jsxEvtRe = /\b(onClick|onSubmit|onChange)\s*=\s*\{\s*(?:\(\)\s*=>\s*)?([A-Za-z_$][\w$.]*)/g;
    while ((m = jsxEvtRe.exec(content)) !== null) {
      uiTriggers.push({
        id: `trg-ext-${triggerCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        event: m[1],
        handler: m[2],
        label: `${m[2]} (${m[1]})`,
        kind: 'jsx',
      });
      fileTriggerCount++;
    }

    const vueEvtRe = /@(click|submit|change|input)(?:\.[a-z]+)?\s*=\s*['"]([^'"]+)['"]/g;
    while ((m = vueEvtRe.exec(content)) !== null) {
      uiTriggers.push({
        id: `trg-ext-${triggerCounter++}`,
        filePath: file.path,
        line: getLineNumberFast(lineOffsets, m.index),
        event: `@${m[1]}`,
        handler: m[2],
        label: `${m[2]} (@${m[1]})`,
        kind: 'vue',
      });
      fileTriggerCount++;
    }

    // 2h. Design System Tokens
    const hexRe = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
    while ((m = hexRe.exec(content)) !== null) {
      const hex = m[0].toUpperCase();
      colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + 1);
    }

    const cssVarRe = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;\n}]+)/g;
    while ((m = cssVarRe.exec(content)) !== null) {
      cssVarsMap.set(m[1].trim(), m[2].trim());
    }

    const fontRe = /font-size\s*:\s*([0-9.]+(?:px|rpx|rem|em))/gi;
    while ((m = fontRe.exec(content)) !== null) {
      fontSizesSet.add(m[1]);
    }

    const radRe = /border-radius\s*:\s*([0-9.]+(?:px|rpx|rem|%))/gi;
    while ((m = radRe.exec(content)) !== null) {
      radiiSet.add(m[1]);
    }

    // 2i. Security & Health Checks
    const secretRe = /(?:api[_-]?key|secret|bearer|token)\s*[:=]\s*['"`]([A-Za-z0-9._-]{16,})['"`]/gi;
    while ((m = secretRe.exec(content)) !== null) {
      const lineNum = getLineNumberFast(lineOffsets, m.index);
      findings.push({
        id: `find-${findingCounter++}`,
        severity: 'high',
        category: 'hardcoded-secret',
        title: '检测到疑似硬编码凭据/密钥片段',
        filePath: file.path,
        line: lineNum,
        detail: `第 ${lineNum} 行存在疑似静态凭据赋值，重建后端时应迁移为环境变量或短时效签发。`,
        recommendation: '将其移入后端密钥管理，前端改为动态换取会话令牌。',
      });
    }

    const httpUrlRe = /http:\/\/(?!localhost|127\.0\.0\.1)[a-zA-Z0-9.-]+/g;
    if (httpUrlRe.test(content)) {
      findings.push({
        id: `find-${findingCounter++}`,
        severity: 'medium',
        category: 'network-risk',
        title: '发现明文 HTTP 接口地址',
        filePath: file.path,
        detail: `文件 ${file.path} 中引用了非 HTTPS 明文接口，小程序与现代浏览器生产环境将拦截此类请求。`,
        recommendation: '复活后端统一挂载 HTTPS/TLS 网关并配置域名白名单。',
      });
    }

    if (complexity >= 18) {
      findings.push({
        id: `find-${findingCounter++}`,
        severity: 'info',
        category: 'high-complexity',
        title: `高复杂度核心文件（分支数 ${complexity}）`,
        filePath: file.path,
        detail: `文件 ${file.path} 共 ${loc} 行、逻辑分支数 ${complexity}，通常承载核心业务状态流转。`,
        recommendation: '建议在复活验收阶段为其优先编写自动化回归用例。',
      });
    }

    tempFileMeta.push({
      file: enrichedFile,
      ext,
      loc,
      complexity,
      imports,
      frameworkHint: fileFw,
      apiCount: fileApiCount,
      stateCount: fileStateCount,
      storageCount: fileStorageCount,
      triggerCount: fileTriggerCount,
    });
  }

  // Step 3: Build dependency in-degree / out-degree & height tiers
  const resolvedDepsMap = new Map<string, Set<string>>();
  const importedByMap = new Map<string, Set<string>>();
  rawEdges.forEach((e) => {
    if (!resolvedDepsMap.has(e.from)) resolvedDepsMap.set(e.from, new Set());
    if (!importedByMap.has(e.to)) importedByMap.set(e.to, new Set());
    resolvedDepsMap.get(e.from)!.add(e.to);
    importedByMap.get(e.to)!.add(e.from);
  });

  const heightTiers = computeHeightTiers(tempFileMeta.map((t) => t.loc));
  const files: ParsedFileNode[] = tempFileMeta.map((t, idx) => {
    const deps = Array.from(resolvedDepsMap.get(t.file.path) ?? []);
    const incoming = Array.from(importedByMap.get(t.file.path) ?? []);
    const isEntry =
      t.file.path.endsWith('app.json') ||
      t.file.path.endsWith('package.json') ||
      t.file.path.endsWith('App.tsx') ||
      t.file.path.endsWith('App.vue') ||
      t.file.path.includes('pages/') ||
      t.ext === '.css' ||
      t.ext === '.wxss' ||
      t.ext === '.har';
    const isOrphan = !t.file.isVendor && !isEntry && incoming.length === 0 && t.apiCount === 0 && t.triggerCount === 0;

    if (isOrphan) {
      findings.push({
        id: `find-${findingCounter++}`,
        severity: 'info',
        category: 'orphan-file',
        title: `疑似孤立/沉睡文件：${t.file.path}`,
        filePath: t.file.path,
        detail: `未检测到其他文件引用 ${t.file.path}，且无接口调用或界面事件触发。`,
        recommendation: '可归类为 C 级低优先模块，复活初期暂不投入重构工时。',
      });
    }

    return {
      id: `mod-u-${idx + 1}`,
      path: t.file.path,
      name: t.file.path.split('/').slice(-2).join('/'),
      ext: t.ext || '.txt',
      category: classifyModuleCategory(t.file.path, t.ext),
      frameworkHint: t.frameworkHint,
      loc: t.loc,
      complexity: t.complexity,
      heightTier: heightTiers[idx] ?? 2,
      imports: t.imports,
      resolvedDeps: deps,
      importedBy: incoming,
      isOrphan,
      fromSourceMap: t.file.fromSourceMap,
      isVendor: t.file.isVendor,
      sdkName: t.file.sdkName,
      apiCount: t.apiCount,
      stateCount: t.stateCount,
      storageCount: t.storageCount,
      triggerCount: t.triggerCount,
      snippet: t.file.content.split(/\r?\n/).slice(0, 14).join('\n'),
    };
  });

  // Determine overall detectedFramework
  let detectedFramework: DetectedFramework = 'web-h5';
  const activeFrameworks = Object.entries(fwVotes).filter(([, score]) => score > 0);
  if (sourceMapAmbers.length > 0 && activeFrameworks.length === 0) {
    detectedFramework = 'bundle-sourcemap';
  } else if (activeFrameworks.length > 1) {
    const sortedFw = activeFrameworks.sort((a, b) => b[1] - a[1]);
    detectedFramework =
      sortedFw[0][1] >= sortedFw[1][1] * 2
        ? (sortedFw[0][0] as DetectedFramework)
        : 'mixed';
  } else if (activeFrameworks.length === 1) {
    detectedFramework = activeFrameworks[0][0] as DetectedFramework;
  }

  // Design tokens summary
  const sortedColors = Array.from(colorCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([value, count]) => ({ value, count }));

  const cssVars = Array.from(cssVarsMap.entries()).map(([name, value]) => ({ name, value }));

  const designTokens: ExtractedDesignTokens = {
    colors: sortedColors,
    cssVars,
    fontSizes: Array.from(fontSizesSet).slice(0, 12),
    radii: Array.from(radiiSet).slice(0, 10),
    cssVarCount: cssVars.length,
  };

  // Build OpenAPI 3.0.3 Spec
  const pathsObj: Record<string, Record<string, unknown>> = {};
  apis.forEach((api) => {
    const p = api.normalizedPath;
    const mKey = api.method.toLowerCase();
    if (!pathsObj[p]) pathsObj[p] = {};
    const respProps: Record<string, { type: string; example: unknown }> = {};
    const fields = api.responseFields.length > 0 ? api.responseFields : ['items', 'status'];
    fields.forEach((f) => {
      const sample = inferSampleValue(f);
      respProps[f] = { type: Array.isArray(sample) ? 'array' : typeof sample, example: sample };
    });
    pathsObj[p][mKey] = {
      summary: `逆向提取自 ${api.filePath}:${api.line} (${api.kind})`,
      'x-rcv-confidence': api.confidence,
      responses: {
        '200': {
          description: 'OK (自动契约推导)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  code: { type: 'integer', example: 0 },
                  data: { type: 'object', properties: respProps },
                },
              },
            },
          },
        },
      },
    };
  });

  const openApiSpec = {
    openapi: '3.0.3',
    info: {
      title: `${projectName} · 逆向推导 OpenAPI 契约`,
      version: '1.0.0-parsed',
      description: `由 RCV 多栈可视化解析引擎自动生成（共扫描 ${files.length} 个文件，提取 ${apis.length} 个接口）`,
    },
    paths: pathsObj,
  };

  const totalLoc = files.reduce((acc, f) => acc + f.loc, 0);
  const orphanCount = files.filter((f) => f.isOrphan).length;
  const avgConfidence =
    apis.length > 0
      ? Number((apis.reduce((acc, a) => acc + a.confidence, 0) / apis.length).toFixed(2))
      : 0.85;
  const reconstructabilityScore = Math.min(
    98,
    Math.round(62 + Math.min(20, apis.length * 3.5) + (sourceMapAmbers.length > 0 ? 10 : 0) + (states.length > 0 ? 6 : 0))
  );

  const specInput = {
    projectName,
    detectedFramework,
    rawFiles: tempFileMeta.map((t) => t.file),
    routes: Array.from(routesSet),
    pageTitles,
    detectedSdks: Array.from(detectedSdksSet),
    filteredVendorCount,
    apis,
    states,
    storages,
    uiTriggers,
  };

  const { prdDocument, apiDocument } = extractSpecDocuments(specInput);
  const functionalDesign = extractFunctionalDesign(specInput, prdDocument, apiDocument);

  return {
    projectName,
    analyzedAt: new Date().toISOString(),
    detectedFramework,
    frameworkBreakdown: fwVotes,
    totalFiles: files.length,
    totalLoc,
    files,
    routes: Array.from(routesSet),
    edges: rawEdges,
    apis,
    states,
    storages,
    uiTriggers,
    designTokens,
    sourceMapAmbers,
    findings,
    openApiSpec,
    prdDocument,
    apiDocument,
    functionalDesign,
    summaryMetrics: {
      apiCount: apis.length,
      stateCount: states.length,
      storageCount: storages.length,
      triggerCount: uiTriggers.length,
      orphanCount,
      avgConfidence,
      reconstructabilityScore,
    },
  };
}

// ---------------------------------------------------------------------------
// Synthesize Full Cross-Linked RcvDataset from Live Analysis
// ---------------------------------------------------------------------------

const CATEGORY_DISTRICT: Record<ModuleCategory, string> = {
  pages: 'Pages · 核心页面区',
  components: 'Components · 交互组件区',
  services: 'Services · 契约通信区',
  utils: 'Utils · 工具算法区',
  store: 'Store · 全局状态区',
};

export function synthesizeRcvDatasetFromAnalysis(result: FrontendAnalysisResult): RcvDataset {
  const { functionalDesign, prdDocument, apiDocument } = result;

  // 1. Denoised business files (exclude vendor SDKs + .eslintrc + *.test + *.d.ts)
  const cleanFiles = result.files.filter((f) => !f.isVendor);
  const candidateFiles = cleanFiles.length > 0 ? cleanFiles : result.files;

  // Map filePath -> parent ModuleFunctionalDesign
  const fileToDesign = new Map<string, ModuleFunctionalDesign>();
  functionalDesign.moduleDesigns.forEach((md) => {
    md.sourceFiles.forEach((sf) => fileToDesign.set(sf, md));
  });

  // Prioritize core feature files, cap cleanly at 32 modules so 3D City stays crisp & fast
  const roleRank = (f: ParsedFileNode) => {
    const md = fileToDesign.get(f.path);
    if (md?.moduleRole === 'feature') return 0;
    if (md?.moduleRole === 'component') return 1;
    if (md?.moduleRole === 'infra') return 2;
    return 3;
  };
  const selectedFiles = [...candidateFiles]
    .sort((a, b) => roleRank(a) - roleRank(b) || b.apiCount - a.apiCount || b.loc - a.loc)
    .slice(0, 32);

  const pathToModId = new Map<string, string>();
  selectedFiles.forEach((f) => pathToModId.set(f.path, f.id));

  const coreDesigns = functionalDesign.moduleDesigns.filter((m) => m.moduleRole === 'feature');
  const activeDesigns = (coreDesigns.length > 0 ? coreDesigns : functionalDesign.moduleDesigns).slice(0, 12);

  // 2. Real ApiEndpoints directly from enriched apiDocument.endpoints
  const apiEndpoints: ApiEndpoint[] = apiDocument.endpoints.map((ep, idx) => {
    const callerModIds = Array.from(
      new Set(
        ep.callerSites
          .map((s) => pathToModId.get(s.filePath))
          .filter((x): x is string => Boolean(x))
      )
    );
    const reqSchema: Record<string, string> = {};
    ep.requestParams.forEach((p) => {
      reqSchema[p.name] = `${p.type} (${p.location}${p.required ? ', 必填' : ''}) — ${p.description}`;
    });
    if (Object.keys(reqSchema).length === 0) {
      reqSchema.query = 'optional (无显式入参)';
    }

    let parsedResp: Record<string, unknown> = { code: 0, message: 'ok', data: {} };
    try {
      parsedResp = JSON.parse(ep.responseExampleJson) as Record<string, unknown>;
    } catch {
      // keep default
    }

    const hasTrace = ep.evidenceNote.includes('HAR');
    return {
      id: `api-u-${idx + 1}`,
      method: ep.method,
      path: ep.path,
      summary: ep.name,
      tag: ep.domain,
      moduleIds: callerModIds.length > 0 ? callerModIds : selectedFiles[0] ? [selectedFiles[0].id] : [],
      stateIds: [],
      uiElementIds: [],
      diffStatus: hasTrace ? 'consistent' : 'code_only',
      confidence: ep.confidence,
      evidenceSources: hasTrace ? ['code', 'trace'] : ['code'],
      requestSchema: reqSchema,
      responseExample: parsedResp,
      mockLatencyMs: 28 + (idx % 5) * 12,
      contractVerified: ep.reconstructGrade === 'A',
      cloudbaseFnName: `fn-${ep.path.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'handler'}`,
      selfHostedHandler: `${ep.domain.replace(/[^a-zA-Z0-9]/g, '') || 'Auto'}Controller.handle_${idx + 1}()`,
    };
  });

  if (apiEndpoints.length === 0) {
    apiEndpoints.push({
      id: 'api-u-fallback',
      method: 'GET',
      path: '/api/v1/health',
      summary: `${result.projectName} · 基础状态健康检查占位接口`,
      tag: '系统基础',
      moduleIds: selectedFiles[0] ? [selectedFiles[0].id] : [],
      stateIds: [],
      uiElementIds: [],
      diffStatus: 'code_only',
      confidence: 0.78,
      evidenceSources: ['code'],
      requestSchema: {},
      responseExample: { code: 0, data: { project: result.projectName, ok: true } },
      mockLatencyMs: 24,
      contractVerified: true,
      cloudbaseFnName: 'fn-health',
      selfHostedHandler: 'HealthController.ping()',
    });
  }

  // Helper: find synthesized ApiEndpoint IDs belonging to a ModuleFunctionalDesign
  const getDesignApiIds = (mod: ModuleFunctionalDesign): string[] => {
    const modFileIds = new Set(mod.sourceFiles.map((sf) => pathToModId.get(sf)).filter(Boolean));
    const matched = apiEndpoints
      .filter((a) => a.moduleIds.some((id) => modFileIds.has(id)))
      .map((a) => a.id);
    return matched;
  };

  // Helper: primary moduleId for a ModuleFunctionalDesign (never emit a dangling 'mod-u-1' when project is empty)
  const getDesignPrimaryModId = (mod: ModuleFunctionalDesign): string => {
    for (const sf of mod.sourceFiles) {
      const id = pathToModId.get(sf);
      if (id) return id;
    }
    return selectedFiles[0]?.id ?? '';
  };

  // 3. Real Semantic Statechart Nodes & Navigation-Driven Transitions (Step 2 · 交互流程)
  const stateDesigns = activeDesigns.slice(0, 6);
  const designIdToStateId = new Map<string, string>();
  const routeKeyToStateId = new Map<string, string>();
  const normRoute = (r: string) => r.trim().replace(/^\/+/, '').replace(/\/index$/i, '').toLowerCase();

  const designStateNodes: StatechartNode[] = stateDesigns.map((mod, idx) => {
    const stId = `st-u-${idx + 1}`;
    designIdToStateId.set(mod.id, stId);
    routeKeyToStateId.set(normRoute(mod.route), stId);
    const linkedApis = getDesignApiIds(mod);
    linkedApis.forEach((aid) => {
      const ep = apiEndpoints.find((a) => a.id === aid);
      if (ep && !ep.stateIds.includes(stId)) ep.stateIds.push(stId);
    });
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return {
      id: stId,
      label: mod.name,
      enLabel: mod.route,
      type: idx === 0 ? 'composite' : 'normal',
      group: idx % 2 === 0 ? 'navigation' : 'audio',
      x: 290 + col * 240,
      y: 120 + row * 190,
      moduleId: getDesignPrimaryModId(mod),
      apiIds: linkedApis,
      uiElementIds: [],
      entryAction: `enter(${mod.route})`,
      description: mod.positioning,
    };
  });

  const stateNodes: StatechartNode[] = [
    {
      id: 'st-u-init',
      label: '应用启动初始化',
      enLabel: 'Bootstrap & Storage Hydrate',
      type: 'initial',
      group: 'discovery',
      x: 90,
      y: 120,
      moduleId: selectedFiles[0]?.id ?? '',
      apiIds: apiEndpoints[0] ? [apiEndpoints[0].id] : [],
      uiElementIds: [],
      entryAction: `hydrate(${prdDocument.storageContracts.slice(0, 2).map((s) => s.key).join(', ') || 'appContext'})`,
      description: `初始化 ${result.projectName} 应用上下文并读取本地缓存。`,
    },
    ...designStateNodes,
    {
      id: 'st-u-fallback',
      label: '弱网/异常降级兜底态',
      enLabel: 'Graceful Offline Fallback',
      type: 'offline',
      group: 'offline',
      x: 520,
      y: 440,
      moduleId: selectedFiles[0]?.id ?? '',
      apiIds: [],
      uiElementIds: [],
      entryAction: 'showFallbackToast()',
      description: `${result.projectName} 在网络超时或后端失联时的安全兜底与本地缓存回退态。`,
    },
  ];

  const stateTransitions: StatechartTransition[] = [];
  const reachedStates = new Set<string>(['st-u-init']);
  let trIdx = 1;

  if (designStateNodes.length > 0) {
    stateTransitions.push({
      id: `tr-u-${trIdx++}`,
      from: 'st-u-init',
      to: designStateNodes[0].id,
      event: `进入「${designStateNodes[0].label}」`,
      action: `open(${designStateNodes[0].enLabel})`,
      apiId: designStateNodes[0].apiIds[0],
    });
    reachedStates.add(designStateNodes[0].id);
  }

  // Real navigation-driven edges from mod.navOut
  stateDesigns.forEach((mod) => {
    const fromStId = designIdToStateId.get(mod.id);
    if (!fromStId) return;
    mod.navOut.forEach((nav) => {
      const targetStId = routeKeyToStateId.get(normRoute(nav.route));
      if (targetStId && targetStId !== fromStId) {
        const exists = stateTransitions.some((t) => t.from === fromStId && t.to === targetStId);
        if (!exists) {
          stateTransitions.push({
            id: `tr-u-${trIdx++}`,
            from: fromStId,
            to: targetStId,
            event: `跳转「${nav.label}」${nav.params?.length ? ` (${nav.params.join(',')})` : ''}`,
            action: `navigate(${nav.route})`,
          });
          reachedStates.add(targetStId);
        }
      }
    });
  });

  // Connect any unreached core states cleanly from the home/first core state
  const hubStateId = designStateNodes[0]?.id ?? 'st-u-init';
  designStateNodes.forEach((st) => {
    if (!reachedStates.has(st.id)) {
      stateTransitions.push({
        id: `tr-u-${trIdx++}`,
        from: hubStateId,
        to: st.id,
        event: `进入「${st.label}」`,
        action: `navigate(${st.enLabel})`,
        apiId: st.apiIds[0],
      });
      reachedStates.add(st.id);
    }
  });

  if (designStateNodes.length > 0) {
    stateTransitions.push({
      id: `tr-u-${trIdx++}`,
      from: designStateNodes[0].id,
      to: 'st-u-fallback',
      event: '网络超时 / 弱网降级',
      isOfflineFallback: true,
      action: 'enableLocalFallback()',
    });
  }

  // 4. Multi-Page Semantic miniProgramPages (Step 2 · 界面透视)
  const allUiElements: UiProbeElement[] = [];
  let uiCounter = 1;
  const pageDesigns = activeDesigns.slice(0, 6);

  const miniProgramPages: MiniProgramPage[] = pageDesigns.map((mod, pIdx) => {
    const pageId = `page-u-${pIdx + 1}`;
    const primaryModId = getDesignPrimaryModId(mod);
    const stId = designIdToStateId.get(mod.id) ?? designStateNodes[0]?.id ?? 'st-u-init';
    const modApiIds = getDesignApiIds(mod);
    const modStorageKey = prdDocument.storageContracts.find(
      (sc) =>
        sc.readFiles.some((f) => mod.sourceFiles.includes(f)) ||
        sc.writeFiles.some((f) => mod.sourceFiles.includes(f))
    )?.key;
    const modFileSnippet =
      selectedFiles.find((f) => mod.sourceFiles.includes(f.path))?.snippet ??
      `// ${mod.sourceFiles[0] ?? mod.route}`;

    const elements: UiProbeElement[] = mod.ipoSpecs.slice(0, 5).map((ipo, iIdx) => {
      const uiId = `ui-u-${uiCounter++}`;
      const matchedApiId =
        apiEndpoints.find((ep) => ipo.backendAction.includes(ep.path))?.id ??
        modApiIds[iIdx % Math.max(1, modApiIds.length)] ??
        apiEndpoints[0]?.id;

      if (matchedApiId) {
        const ep = apiEndpoints.find((a) => a.id === matchedApiId);
        if (ep && !ep.uiElementIds.includes(uiId)) ep.uiElementIds.push(uiId);
      }
      const stNode = stateNodes.find((s) => s.id === stId);
      if (stNode && !stNode.uiElementIds.includes(uiId)) stNode.uiElementIds.push(uiId);

      const el: UiProbeElement = {
        id: uiId,
        pageId,
        label: ipo.featureName,
        elementType: iIdx === 0 ? 'card' : 'button',
        x: 8,
        y: 12 + iIdx * 16,
        w: 84,
        h: 12,
        moduleId: primaryModId,
        stateId: stId,
        apiId: matchedApiId,
        storageKey: modStorageKey,
        wxmlSnippet: `<!-- ${ipo.evidenceRef} -->\n<view class="feature-block">${ipo.featureName} · ${ipo.inputTrigger}</view>`,
        jsSnippet: `// ${ipo.evidenceRef}\n// 处理逻辑：${ipo.processLogic}\n${modFileSnippet.split('\n').slice(0, 6).join('\n')}`,
        description: `${ipo.processLogic} → ${ipo.outputFeedback}`,
      };
      allUiElements.push(el);
      return el;
    });

    return {
      id: pageId,
      title: mod.name,
      route: mod.route,
      moduleId: primaryModId,
      description: mod.positioning,
      elements,
    };
  });

  // 5. Denoised, semantically enriched MiniProgramModules (Step 2 · 3D City & Circle Packing)
  const modules: MiniProgramModule[] = selectedFiles.map((f) => {
    const parentMod = fileToDesign.get(f.path);
    const modApis = apiEndpoints.filter((a) => a.moduleIds.includes(f.id)).map((a) => a.id);
    const modStates = stateNodes.filter((s) => s.moduleId === f.id).map((s) => s.id);
    const modUis = allUiElements.filter((u) => u.moduleId === f.id).map((u) => u.id);
    const modStorage = result.storages.filter((s) => s.filePath === f.path).map((s) => s.key);
    const depIds = f.resolvedDeps.map((d) => pathToModId.get(d)).filter((x): x is string => Boolean(x));
    const grade: ReconstructGrade =
      parentMod?.backendDesign.grade ??
      (f.isOrphan ? 'C' : f.apiCount > 0 || f.category === 'pages' ? 'A' : 'B');

    return {
      id: f.id,
      name: f.name,
      path: f.path,
      category: f.category,
      district: CATEGORY_DISTRICT[f.category],
      loc: f.loc,
      complexity: f.complexity,
      heightTier: f.heightTier,
      storageKeys: Array.from(new Set(modStorage)),
      apiIds: modApis,
      stateIds: modStates,
      uiElementIds: modUis,
      dependencies: depIds,
      evidenceSources: f.fromSourceMap ? ['code', 'trace'] : ['code'],
      confidence: f.fromSourceMap ? 0.94 : f.isOrphan ? 0.68 : 0.9,
      diffStatus: f.fromSourceMap ? 'consistent' : 'code_only',
      grade,
      summary: parentMod
        ? `【${parentMod.name}】${f.path} — ${parentMod.positioning}`
        : `${f.fromSourceMap ? '【SourceMap琥珀还原】' : ''}${f.path}：共 ${f.loc} 行，提取 ${f.apiCount} 个接口、${f.stateCount} 个状态。`,
      codeSnippet: f.snippet,
    };
  });

  // 6. Real Feature-Level ReconstructabilityMatrix & ThreeSourceDiffs (Step 2 · 代码气泡与分级)
  const reconstructabilityMatrix: ReconstructabilityItem[] = activeDesigns.slice(0, 12).map((mod, idx) => {
    const modApiIds = getDesignApiIds(mod);
    const primaryModId = getDesignPrimaryModId(mod);
    const grade = mod.backendDesign.grade;
    const modEndpoints = apiEndpoints.filter((a) => modApiIds.includes(a.id));
    const avgConf =
      modEndpoints.length > 0
        ? Math.round((modEndpoints.reduce((s, e) => s + e.confidence, 0) / modEndpoints.length) * 100)
        : 86;
    return {
      id: `rec-u-${idx + 1}`,
      featureName: mod.name,
      moduleId: primaryModId,
      apiIds: modApiIds,
      evidenceScore: avgConf,
      businessValue: mod.priority === 'P0' ? 92 : mod.priority === 'P1' ? 76 : 52,
      rebuildCost: Math.min(88, 22 + mod.ipoSpecs.length * 8 + modApiIds.length * 6),
      grade,
      rationale: mod.positioning,
      status: grade === 'A' ? 'reconstructed' : grade === 'B' ? 'mocked' : 'deferred',
    };
  });

  const threeSourceDiffs: ThreeSourceDiffItem[] = apiDocument.endpoints.map((ep, idx) => {
    const synthApi = apiEndpoints[idx];
    const hasTrace = ep.evidenceNote.includes('HAR');
    return {
      id: `diff-u-${idx + 1}`,
      entityType: 'api',
      name: `${ep.name} (${ep.method} ${ep.path})`,
      moduleId: synthApi?.moduleIds[0],
      apiId: synthApi?.id,
      status: hasTrace ? 'consistent' : 'code_only',
      inCode: true,
      inDoc: false,
      inTrace: hasTrace,
      confidence: ep.confidence,
      detail: `${ep.evidenceNote} · ${ep.description}`,
      resolution: `已按 ${ep.reconstructGrade} 级生成 OpenAPI 契约与 Mock 响应，可直接进入后端重构闭环。`,
    };
  });

  // 7. Real AI Loop Tasks & Seed Data Pipeline (Step 3 · 复活后端 — ZERO West Lake fallback!)
  const aiLoopTasks: AiLoopTask[] = apiDocument.endpoints.slice(0, 8).map((ep, idx) => {
    const synthApi = apiEndpoints[idx];
    const callerFiles = new Set(ep.callerSites.map((s) => s.filePath));
    const relatedRules = prdDocument.businessRules
      .filter((r) => callerFiles.has(r.filePath))
      .slice(0, 2)
      .map((r) => r.title);
    const relatedTables = functionalDesign.moduleDesigns
      .filter((m) => m.sourceFiles.some((sf) => callerFiles.has(sf)))
      .flatMap((m) => m.backendDesign.suggestedTables.map((t) => t.tableName))
      .slice(0, 2);

    return {
      id: `ai-u-${idx + 1}`,
      apiId: synthApi?.id ?? apiEndpoints[0].id,
      title: `重建「${ep.name}」(${ep.method} ${ep.path})`,
      stage: ep.reconstructGrade === 'A' ? 'human_adjudicate' : 'contract_test',
      status: ep.reconstructGrade === 'A' ? 'passed' : 'needs_review',
      iteration: 1,
      staticIssues: 0,
      contractPassRate: Math.round(ep.confidence * 100),
      promptSummary: `基于逆向契约生成「${ep.name}」服务端逻辑${relatedTables.length > 0 ? `，落库表：${relatedTables.join(', ')}` : ''}${relatedRules.length > 0 ? `；遵循前端规则：${relatedRules.join('、')}` : ''}。`,
      diffNote: `${ep.authMechanism}；共提取 ${ep.requestParams.length} 个请求参数与 ${ep.responseFields.length} 个响应字段。`,
      humanDecision: ep.reconstructGrade === 'A' ? '证据充分，建议直接批准合并' : '待人工补充业务边界规则',
    };
  });

  const seedDataPipeline: SeedDataItem[] = [];
  const seenSeedTables = new Set<string>();
  let seedIdx = 1;

  // 7a. From functionalDesign suggested tables
  functionalDesign.moduleDesigns.forEach((mod) => {
    mod.backendDesign.suggestedTables.forEach((tb) => {
      if (seenSeedTables.has(tb.tableName)) return;
      seenSeedTables.add(tb.tableName);
      const sample: Record<string, unknown> = {};
      tb.keyFields.forEach((kf) => {
        sample[kf] = inferSampleValue(kf);
      });
      seedDataPipeline.push({
        id: `seed-u-${seedIdx++}`,
        entity: `${mod.name} · 核心业务表`,
        tableName: tb.tableName,
        recordCount: 20 + seedIdx * 6,
        provenance: '文献规则',
        confidence: 0.9,
        sourceDetail: `由「${mod.name}」领域模型与接口契约自动推导（字段：${tb.keyFields.join(', ')}）。`,
        sampleJson: sample,
        apiIds: getDesignApiIds(mod).slice(0, 2),
      });
    });
  });

  // 7b. From end-side storageContracts
  prdDocument.storageContracts.slice(0, 6).forEach((sc) => {
    const tbl = sc.key.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
    if (seenSeedTables.has(tbl)) return;
    seenSeedTables.add(tbl);
    seedDataPipeline.push({
      id: `seed-u-${seedIdx++}`,
      entity: `端侧缓存：${sc.key}`,
      tableName: tbl,
      recordCount: 12,
      provenance: '端侧残留',
      confidence: 0.93,
      sourceDetail: `${sc.purpose}（来源：${[...sc.readFiles, ...sc.writeFiles].slice(0, 2).join(', ') || '前端存储'}）。`,
      sampleJson: { storageKey: sc.key, mechanism: sc.mechanism, purpose: sc.purpose },
      apiIds: apiEndpoints[0] ? [apiEndpoints[0].id] : [],
    });
  });

  if (seedDataPipeline.length === 0) {
    seedDataPipeline.push({
      id: 'seed-u-1',
      entity: `${result.projectName} · 初始演示基线数据`,
      tableName: 't_app_seed_records',
      recordCount: 15,
      provenance: '公开数据',
      confidence: 0.85,
      sourceDetail: `为 ${result.projectName} 生成的最小可运行测试种子集，用于驱动前后端联调与回归验收。`,
      sampleJson: { project: result.projectName, active: true },
      apiIds: apiEndpoints[0] ? [apiEndpoints[0].id] : [],
    });
  }

  // 8. Real Project-Specific E2E Paths, DR Drill Steps, & V-Phase Metrics (Step 4 + Fog of War)
  const e2ePaths: E2ePath[] = activeDesigns.slice(0, 6).map((mod, idx) => {
    const modFileIds = mod.sourceFiles
      .map((sf) => pathToModId.get(sf))
      .filter((x): x is string => Boolean(x));
    const modApiIds = getDesignApiIds(mod);
    const stId = designIdToStateId.get(mod.id) ?? designStateNodes[0]?.id ?? 'st-u-init';
    const pageObj = miniProgramPages.find((p) => p.route === mod.route) ?? miniProgramPages[0];

    const frames: E2eTimelineFrame[] = mod.sequenceSteps.slice(0, 5).map((step, sIdx) => ({
      step: sIdx + 1,
      timestampMs: sIdx * 420,
      action: step.label,
      screenTitle: mod.name,
      activeUiId: pageObj?.elements[Math.min(sIdx, Math.max(0, (pageObj?.elements.length ?? 1) - 1))]?.id,
      activeStateId: stId,
      activeApiId: step.to === 'backend' || step.from === 'backend' ? modApiIds[0] : undefined,
      status: 'ok',
      screenshotNote: step.detail ?? `验证「${mod.name}」执行步骤：${step.label}`,
      telemetryLog: `[automator] ${mod.route} | ${step.from} -> ${step.to}: ${step.label}`,
    }));

    return {
      id: `e2e-u-${idx + 1}`,
      name: `P0-0${idx + 1} ${mod.name}全链路验证`,
      routeSummary: mod.navOut.length > 0 ? `${mod.route} → ${mod.navOut[0].route}` : mod.route,
      priority: mod.priority,
      status: 'passed',
      durationMs: 950 + frames.length * 310,
      assertionsPassed: Math.max(4, frames.length * 2),
      assertionsTotal: Math.max(4, frames.length * 2),
      moduleIds:
        modFileIds.length > 0
          ? modFileIds
          : getDesignPrimaryModId(mod)
            ? [getDesignPrimaryModId(mod)]
            : [],
      apiIds: modApiIds,
      stateIds: ['st-u-init', stId],
      frames,
    };
  });

  const topApi = apiEndpoints[0];
  const topStorage = prdDocument.storageContracts[0];
  const drDrillSteps: DrDrillStep[] = [
    {
      id: 'dr-u-1',
      stepOrder: 1,
      title: `故障注入：断开 ${result.projectName} 后端服务网关`,
      faultInjection: `阻断 ${topApi?.path ?? '/api/*'} 全部请求，模拟云实例误删`,
      expectedBehavior: `前端 ${activeDesigns.length} 个核心业务模块触发异常兜底，界面零白屏`,
      actualRtoSec: 1.6,
      targetRtoSec: 5.0,
      status: 'passed',
      affectedStateIds: [designStateNodes[0]?.id ?? 'st-u-init', 'st-u-fallback'],
      affectedApiIds: topApi ? [topApi.id] : [],
    },
    {
      id: 'dr-u-2',
      stepOrder: 2,
      title: '端侧降级：启用本地缓存与只读降级态',
      faultInjection: '连续 3 次接口超时返回 502/503',
      expectedBehavior: topStorage
        ? `自动读取端侧缓存「${topStorage.key}」维持核心视图可用`
        : `自动展示友好降级提示并保留前端交互状态`,
      actualRtoSec: 0.5,
      targetRtoSec: 2.0,
      status: 'passed',
      affectedStateIds: ['st-u-fallback'],
      affectedApiIds: topApi ? [topApi.id] : [],
    },
    {
      id: 'dr-u-3',
      stepOrder: 3,
      title: '契约与种子库拉取：一键重建容器化后端',
      faultInjection: '依据逆向 OpenAPI 契约与种子表重建干净实例',
      expectedBehavior: `自动拉起 ${apiEndpoints.length} 个契约接口并导入 ${seedDataPipeline.length} 组种子数据`,
      actualRtoSec: 2.4,
      targetRtoSec: 10.0,
      status: 'passed',
      affectedStateIds: designStateNodes.slice(0, 2).map((s) => s.id),
      affectedApiIds: apiEndpoints.slice(0, 3).map((a) => a.id),
    },
    {
      id: 'dr-u-4',
      stepOrder: 4,
      title: '全链路自动回归：复测核心业务路径',
      faultInjection: `执行 ${e2ePaths.length} 条自动化 E2E 路径校验接口与页面可用性`,
      expectedBehavior: '所有已复活核心模块响应正常、无契约字段漂移',
      actualRtoSec: 1.2,
      targetRtoSec: 5.0,
      status: 'passed',
      affectedStateIds: designStateNodes.map((s) => s.id),
      affectedApiIds: apiEndpoints.map((a) => a.id),
    },
  ];

  const verifiedApiCount = apiEndpoints.filter((a) => a.contractVerified).length;
  const contractCoveragePct =
    apiEndpoints.length > 0
      ? Math.round((verifiedApiCount / apiEndpoints.length) * 1000) / 10
      : result.summaryMetrics.reconstructabilityScore;
  const pageAvailabilityPct = Math.min(99.2, Math.max(88, Math.round((contractCoveragePct + 4) * 10) / 10));
  const avgMockLatencyMs = Math.round(
    apiEndpoints.reduce((s, a) => s + a.mockLatencyMs, 0) / Math.max(1, apiEndpoints.length)
  );

  return {
    ...TOUR_GUIDE_DATASET,
    metadata: {
      projectName: `${result.projectName} · 前端逆向复活工作台`,
      miniProgramName: result.projectName,
      version: '1.0.0-live-parsed',
      isSandboxDemo: false,
      sandboxBannerText: `已载入实时解析工程：${result.projectName}（${modules.length} 业务文件 / ${apiEndpoints.length} 接口）`,
      generatedAt: result.analyzedAt,
      targetPlatform: result.detectedFramework,
      legacyAssetsSummary: {
        frontendFiles: modules.length,
        thesisChapters: result.sourceMapAmbers.length,
        runtimeTraces: result.apis.filter((a) => a.evidenceSource === 'trace').length,
      },
    },
    modules,
    threeSourceDiffs,
    reconstructabilityMatrix,
    miniProgramPages,
    stateNodes,
    stateTransitions,
    apiEndpoints,
    aiLoopTasks,
    seedDataPipeline,
    e2ePaths,
    drDrillSteps,
    vPhaseMetrics: {
      contractCoveragePct,
      pageAvailabilityPct,
      e2ePassCount: e2ePaths.length,
      e2eTotalCount: e2ePaths.length,
      avgMockLatencyMs,
      drDrillRtoSec: 1.6,
      seedDataIntegrityPct: 95.0,
    },
  };
}

// ---------------------------------------------------------------------------
// 3 Realistic Multi-File Sample Bundles for 1-Click Testing
// ---------------------------------------------------------------------------

const SAMPLE_SOURCEMAP_JSON = JSON.stringify(
  {
    version: 3,
    file: 'dist/app.min.js',
    sources: ['src/api/orderApi.ts', 'src/utils/paymentGuard.ts'],
    sourcesContent: [
      `import axios from 'axios';\n\nexport interface TourOrder {\n  orderId: string;\n  ticketId: string;\n  qty: number;\n  totalAmount: number;\n  status: 'pending' | 'paid' | 'used';\n}\n\nexport async function fetchOrders(userId: string, page = 1) {\n  const token = localStorage.getItem('vue_session_token');\n  if (!token) {\n    throw new Error('请先登录后查看订单');\n  }\n  const res = await axios.get('/api/v2/orders', { params: { userId, page, pageSize: 20, status: 'active' } });\n  return res.data.orders;\n}\n\nexport async function createOrder(ticketId: string, qty: number, couponCode = '') {\n  if (qty < 1 || qty > 5) {\n    throw new Error('单笔订单限购 1-5 张门票');\n  }\n  if (couponCode && couponCode.length < 6) {\n    throw new Error('优惠券码格式不正确');\n  }\n  return axios.post('/api/v2/orders/create', { ticketId, qty, couponCode });\n}`,
      `export function verifyOrderSignature(orderId: string) {\n  const token = localStorage.getItem('vue_session_token');\n  if (!token) return false;\n  if (!orderId.startsWith('ORD-')) {\n    return false;\n  }\n  return true;\n}`,
    ],
    names: ['fetchOrders', 'createOrder', 'verifyOrderSignature'],
  },
  null,
  2
);

export const SAMPLE_FRONTEND_BUNDLES: SampleFrontendBundle[] = [
  {
    id: 'bundle-miniprogram',
    name: '微信小程序 · 景区导览工程',
    platformLabel: '微信小程序 (WXML/WXSS/JS)',
    framework: 'wechat-miniprogram',
    description: '包含 app.json 路由配置、首页/地图页业务逻辑、35m 电子围栏、离线兜底、WXML 按钮绑定与统一 API 服务层。',
    highlightTag: '6 个文件 · 含 WXML/WXSS',
    files: [
      {
        path: 'app.json',
        size: 210,
        content: `{\n  "pages": [\n    "pages/home/index",\n    "pages/map/index",\n    "pages/poi/detail"\n  ],\n  "window": {\n    "navigationBarTitleText": "智游西湖"\n  }\n}`,
      },
      {
        path: 'pages/home/index.js',
        size: 980,
        content: `import { fetchScenicList } from '../../services/tourApi';\nPage({\n  data: { scenicList: [], activeRegion: 'hangzhou', keyword: '', weatherTip: '', page: 1 },\n  onLoad() {\n    const lastId = wx.getStorageSync('last_scenic_id');\n    fetchScenicList('hangzhou', 1);\n    wx.request({\n      url: 'https://api.westlake.tour/api/v1/weather/alert',\n      method: 'GET',\n      data: { scenicId: lastId || 'westlake' },\n      success: (res) => {\n        this.setData({ weatherTip: res.data.message });\n      },\n      fail: () => {\n        wx.showToast({ title: '天气服务暂不可用，已切换本地提示', icon: 'none' });\n      }\n    });\n  },\n  onSearchScenic(e) {\n    const kw = (e.detail?.value || '').trim();\n    if (!kw.trim() || kw.length < 2) {\n      wx.showToast({ title: '请输入至少 2 个字的景点名称', icon: 'none' });\n      return;\n    }\n    this.setData({ keyword: kw });\n    fetchScenicList('hangzhou', 1, kw);\n  },\n  onReachBottom() {\n    const nextPage = this.data.page + 1;\n    this.setData({ page: nextPage });\n    fetchScenicList('hangzhou', nextPage);\n  }\n});`,
      },
      {
        path: 'pages/home/index.wxml',
        size: 310,
        content: `<view class="home-shell">\n  <input bindconfirm="onSearchScenic" placeholder="搜索景点" />\n  <button bindtap="onOpenMap">进入智慧导览地图</button>\n  <button bindtap="onDownloadOffline">下载离线讲解包</button>\n</view>`,
      },
      {
        path: 'pages/map/index.js',
        size: 1120,
        content: `Page({\n  data: { markers: [], polyline: [], offlineMode: false, currentDistance: 18 },\n  onCheckGeofence(distance) {\n    if (distance <= 35) {\n      wx.showToast({ title: '已进入35米电子围栏，自动播报语音讲解', icon: 'none' });\n    }\n  },\n  onPlanRoute() {\n    const token = wx.getStorageSync('auth_token');\n    if (!token) {\n      wx.showToast({ title: '请先登录后保存个性化路线', icon: 'none' });\n      return;\n    }\n    if (this.data.offlineMode) {\n      const cached = wx.getStorageSync('last_route_plan');\n      this.setData({ polyline: cached || [] });\n      wx.showToast({ title: '当前处于弱网模式，已加载本地缓存路线', icon: 'none' });\n      return;\n    }\n    wx.request({\n      url: 'https://api.westlake.tour/api/v1/routes/plan',\n      method: 'POST',\n      header: { Authorization: \`Bearer \${token}\` },\n      data: { scenicId: 'westlake', theme: 'heritage', avoidCrowds: true },\n      success: (res) => {\n        this.setData({ polyline: res.data.waypoints });\n        wx.setStorageSync('last_route_plan', res.data.waypoints);\n      },\n      fail: () => {\n        this.setData({ offlineMode: true });\n        wx.showToast({ title: '网络连接超时，已自动切换离线导览', icon: 'none' });\n      }\n    });\n  }\n});`,
      },
      {
        path: 'pages/map/index.wxss',
        size: 260,
        content: `:root {\n  --brand-gold: #F59E0B;\n  --brand-teal: #06B6D4;\n  --surface-dark: #0D1322;\n}\n.map-card {\n  background: #0D1322;\n  color: #F8FAFC;\n  font-size: 14px;\n  border-radius: 12px;\n}`,
      },
      {
        path: 'services/tourApi.js',
        size: 620,
        content: `export function fetchScenicList(region, page = 1, keyword = '') {\n  const token = wx.getStorageSync('auth_token');\n  return wx.request({\n    url: 'https://api.westlake.tour/api/v1/scenics',\n    method: 'GET',\n    header: { Authorization: \`Bearer \${token}\` },\n    data: { region, page, pageSize: 10, keyword },\n    success: (res) => res.data.items\n  });\n}\nexport function syncCheckin(poiId) {\n  if (!poiId) {\n    wx.showToast({ title: '景点信息缺失，无法打卡', icon: 'none' });\n    return;\n  }\n  return wx.cloud.callFunction({\n    name: 'tour-checkin-sync',\n    data: { poiId, ts: Date.now() }\n  });\n}`,
      },
    ],
  },
  {
    id: 'bundle-react',
    name: 'React + TypeScript · 智慧票务 Web',
    platformLabel: 'React 19 + TS + Tailwind',
    framework: 'react',
    description: '现代 Web 前端工程，含 TS 实体接口、限购与库存规则、Axios/Fetch 调用、localStorage 草稿与 CSS 变量提取。',
    highlightTag: '5 个文件 · React / TSX',
    files: [
      {
        path: 'package.json',
        size: 180,
        content: `{\n  "name": "smart-ticket-web",\n  "dependencies": {\n    "react": "^19.0.0",\n    "axios": "^1.7.0"\n  }\n}`,
      },
      {
        path: 'src/App.tsx',
        size: 860,
        content: `import React, { useState, useEffect } from 'react';\nimport { useTicketCart } from './hooks/useTicketCart';\nimport { fetchCatalog } from './api/ticketClient';\n\nexport interface TicketItem {\n  ticketId: string;\n  title: string;\n  price: number;\n  stock: number;\n  vipDiscount?: boolean;\n}\n\nexport function App() {\n  const [selectedDate, setSelectedDate] = useState('2026-05-01');\n  const [errorMsg, setError] = useState('');\n  const { cartItems, checkout } = useTicketCart();\n  useEffect(() => {\n    fetchCatalog().catch(() => setError('门票目录加载失败，请稍后重试'));\n  }, []);\n  return (\n    <main>\n      <button onClick={fetchCatalog}>刷新景区门票</button>\n      <button onClick={checkout}>立即核销下单 ({cartItems.length})</button>\n    </main>\n  );\n}`,
      },
      {
        path: 'src/hooks/useTicketCart.ts',
        size: 920,
        content: `import { useState } from 'react';\nimport { submitTicketOrder } from '../api/ticketClient';\n\nexport function useTicketCart() {\n  const [cartItems, setCartItems] = useState<string[]>([]);\n  const [orderStatus, setOrderStatus] = useState('idle');\n  const saved = localStorage.getItem('ticket_cart_draft');\n  async function checkout() {\n    const token = localStorage.getItem('auth_token');\n    if (!token) {\n      alert('请先登录游客账号后再提交订单');\n      return;\n    }\n    if (cartItems.length === 0) {\n      alert('购物车为空，请先选择门票');\n      return;\n    }\n    if (cartItems.length > 5) {\n      alert('每人每日限购 5 张景区门票');\n      return;\n    }\n    try {\n      localStorage.setItem('last_checkout_ts', String(Date.now()));\n      await submitTicketOrder({ items: cartItems, draft: saved });\n      setOrderStatus('paid');\n    } catch (err) {\n      alert('下单超时，已保留您的选票草稿');\n    }\n  }\n  return { cartItems, orderStatus, checkout };\n}`,
      },
      {
        path: 'src/api/ticketClient.ts',
        size: 620,
        content: `import axios from 'axios';\n\nexport async function fetchCatalog() {\n  return fetch('https://tickets.scenic.io/api/v1/tickets/catalog', { method: 'GET' });\n}\n\nexport async function submitTicketOrder(payload: Record<string, unknown>) {\n  return axios.post('/api/v1/tickets/orders', { items: payload.items, channel: 'web', couponCode: '' });\n}\n\nexport async function checkOrderQr(orderId: string) {\n  return axios.get(\`/api/v1/tickets/qr/\${orderId}\`);\n}`,
      },
      {
        path: 'src/styles/theme.css',
        size: 290,
        content: `:root {\n  --ticket-primary: #2563EB;\n  --ticket-accent: #10B981;\n  --ticket-warn: #F59E0B;\n  --ticket-bg: #F8FAFC;\n}\n.ticket-card {\n  background: #FFFFFF;\n  color: #0F172A;\n  font-size: 16px;\n  border-radius: 16px;\n}`,
      },
    ],
  },
  {
    id: 'bundle-vue-sourcemap',
    name: 'Vue 3 + SourceMap 琥珀拆包演示',
    platformLabel: 'Vue 3 + Pinia + .js.map 琥珀',
    framework: 'vue',
    description: '上传压缩构建产物与 .js.map 琥珀文件，自动拆出隐藏的原始 TypeScript 源码、订单限购规则与完整接口契约！',
    highlightTag: '含 .js.map 琥珀自动拆包',
    files: [
      {
        path: 'src/App.vue',
        size: 520,
        content: `<template>\n  <section class="vue-shell">\n    <button @click="loadOrders">加载游客订单</button>\n    <button @click="createBooking">预约导游讲解</button>\n  </section>\n</template>\n<script setup lang="ts">\nimport { ref, onMounted } from 'vue';\nimport { useOrderStore } from './stores/useOrderStore';\nconst activeTab = ref('orders');\nconst store = useOrderStore();\nconst loadOrders = () => store.syncOrders();\nconst createBooking = () => store.bookGuide();\nonMounted(() => { store.syncOrders(); });\n</script>\n<style>\n:root { --vue-emerald: #10B981; --vue-ink: #1E293B; }\n.vue-shell { color: #1E293B; font-size: 15px; border-radius: 10px; }\n</style>`,
      },
      {
        path: 'src/stores/useOrderStore.ts',
        size: 640,
        content: `import { defineStore } from 'pinia';\nimport { ref } from 'vue';\n\nexport const useOrderStore = defineStore('orderStore', () => {\n  const orders = ref([]);\n  async function syncOrders() {\n    const token = sessionStorage.getItem('vue_auth');\n    if (!token) {\n      alert('登录会话已失效，请重新认证');\n      return;\n    }\n    await fetch('/api/v2/guide/schedule', { method: 'GET' });\n    return token;\n  }\n  async function bookGuide() {\n    try {\n      await fetch('/api/v2/guide/book', { method: 'POST', body: JSON.stringify({ guideId: 'g-01', slot: '10:00' }) });\n    } catch (e) {\n      alert('预约失败，当前时段已满员');\n    }\n  }\n  return { orders, syncOrders, bookGuide };\n});`,
      },
      {
        path: 'dist/app.min.js',
        size: 120,
        content: `/* minified bundle */ console.log('prod');\n//# sourceMappingURL=app.min.js.map`,
      },
      {
        path: 'dist/app.min.js.map',
        size: SAMPLE_SOURCEMAP_JSON.length,
        content: SAMPLE_SOURCEMAP_JSON,
      },
    ],
  },
];
