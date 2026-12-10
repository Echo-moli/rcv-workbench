import type { DetectedFramework, ReconstructGrade } from '../types/rcv';
import {
  classifyModuleRole,
  detectRepeatedBrandTitles,
  detectSubApp,
  ensureUniqueModuleNames,
  extractTemplateUiLabels,
  getCanonicalPageGroupKey,
  inferReadableModuleName,
  type ModuleRole,
} from './semanticFeatureInferer';
import type {
  ExtractedApiCall,
  ExtractedStateItem,
  ExtractedStorageItem,
  ExtractedUiTrigger,
  FrontendAnalysisResult,
} from './multiFrontendAnalyzer';

// ---------------------------------------------------------------------------
// PRD (需求功能与业务逻辑文档) Types
// ---------------------------------------------------------------------------

export interface PrdUserFeature {
  id: string;
  title: string;
  triggerLabel: string;
  handlerName: string;
  steps: string[];
  relatedApis: string[];
  relatedStates: string[];
  filePath: string;
  line: number;
  confidence: number;
}

export interface PrdFeatureModule {
  id: string;
  name: string;
  slug?: string;
  route: string;
  moduleRole: ModuleRole;
  subApp?: string;
  summary: string;
  priority: 'P0' | 'P1' | 'P2';
  sourceFiles: string[];
  uiComponents?: string[];
  uiLabels?: string[];
  features: PrdUserFeature[];
}

export type BusinessRuleCategory =
  | 'auth'
  | 'navigation'
  | 'capability'
  | 'validation'
  | 'logic'
  | 'exception'
  | 'lifecycle';

export interface PrdBusinessRule {
  id: string;
  category: BusinessRuleCategory;
  categoryLabel: string;
  title: string;
  description: string;
  conditionExpr: string;
  userMessage?: string;
  filePath: string;
  line: number;
  codeSnippet: string;
  confidence: number;
}

export interface PrdEntityField {
  name: string;
  inferredType: string;
  required: boolean;
  constraint: string;
  sourceFile: string;
}

export interface PrdDomainEntity {
  id: string;
  name: string;
  description: string;
  sourceFiles: string[];
  fields: PrdEntityField[];
}

export interface PrdStorageContract {
  key: string;
  mechanism: string;
  purpose: string;
  readFiles: string[];
  writeFiles: string[];
}

export interface PrdDocumentSpec {
  overview: {
    projectName: string;
    frameworkLabel: string;
    inferredDomainSummary: string;
    pageCount: number;
    featureCount: number;
    ruleCount: number;
    entityCount: number;
    avgConfidence: number;
    detectedSdks: string[];
    filteredVendorCount: number;
  };
  functionalModules: PrdFeatureModule[];
  businessRules: PrdBusinessRule[];
  domainEntities: PrdDomainEntity[];
  storageContracts: PrdStorageContract[];
}

// ---------------------------------------------------------------------------
// API Specification Document (服务端接口文档) Types
// ---------------------------------------------------------------------------

export interface ApiDocCallerSite {
  filePath: string;
  line: number;
  handlerName: string;
  uiTrigger?: string;
}

export interface ApiDocParam {
  name: string;
  location: 'path' | 'query' | 'body' | 'header';
  type: string;
  required: boolean;
  description: string;
  example: string;
}

export interface ApiDocResponseField {
  path: string;
  type: string;
  description: string;
  usedInFiles: string[];
}

export interface ApiDocErrorHandling {
  scenario: string;
  behavior: string;
  toastMessage?: string;
}

export interface ApiDocEndpoint {
  id: string;
  domain: string;
  name: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  protocol: string;
  authRequired: boolean;
  authMechanism: string;
  description: string;
  callerSites: ApiDocCallerSite[];
  requestParams: ApiDocParam[];
  responseFields: ApiDocResponseField[];
  errorHandling: ApiDocErrorHandling[];
  requestExampleJson: string;
  responseExampleJson: string;
  reconstructGrade: ReconstructGrade;
  confidence: number;
  evidenceNote: string;
}

export interface ApiDocumentSpec {
  overview: {
    totalEndpoints: number;
    authRequiredCount: number;
    publicCount: number;
    domains: string[];
    avgConfidence: number;
  };
  endpoints: ApiDocEndpoint[];
}

export interface SpecExtractorInput {
  projectName: string;
  detectedFramework: DetectedFramework;
  rawFiles: { path: string; content: string; fromSourceMap?: boolean; isVendor?: boolean; sdkName?: string }[];
  routes: string[];
  pageTitles: Record<string, string>;
  detectedSdks: string[];
  filteredVendorCount: number;
  apis: ExtractedApiCall[];
  states: ExtractedStateItem[];
  storages: ExtractedStorageItem[];
  uiTriggers: ExtractedUiTrigger[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const FRAMEWORK_LABELS: Record<DetectedFramework, string> = {
  'wechat-miniprogram': '微信小程序 (WXML / WXSS / JS)',
  react: 'React + TypeScript Web 应用',
  vue: 'Vue 3 + Pinia Web 应用',
  'web-h5': '标准 Web H5 前端工程',
  'bundle-sourcemap': '构建产物 + SourceMap 琥珀还原工程',
  mixed: '多框架混合前端工程',
};

export const RULE_CATEGORY_LABELS: Record<BusinessRuleCategory, string> = {
  auth: '鉴权与登录拦截',
  navigation: '页面跳转与流转',
  capability: '端侧原生与硬件能力',
  validation: '表单与入参校验',
  logic: '核心业务条件与阈值',
  exception: '异常处理与降级兜底',
  lifecycle: '分页、轮询与生命周期',
};

const CATEGORY_SORT_WEIGHT: Record<BusinessRuleCategory, number> = {
  auth: 1,
  navigation: 2,
  capability: 3,
  logic: 4,
  validation: 5,
  exception: 6,
  lifecycle: 7,
};

function getSnippetAroundLine(lines: string[], line1Based: number, radius = 2): string {
  const start = Math.max(0, line1Based - 1 - radius);
  const end = Math.min(lines.length, line1Based + radius);
  return lines
    .slice(start, end)
    .map((l, idx) => `${String(start + idx + 1).padStart(3, ' ')} | ${l.slice(0, 140)}`)
    .join('\n');
}

/** Look 1-3 lines above a given 0-based line index for a meaningful Chinese comment */
function findNearbyChineseComment(lines: string[], line0Based: number): string | undefined {
  for (let i = line0Based - 1; i >= Math.max(0, line0Based - 3); i--) {
    const raw = lines[i]?.trim() ?? '';
    if (!raw) continue;
    const cm =
      raw.match(/^\/\/\s*(.+)$/) ??
      raw.match(/^\/\*+\s*(.+?)\s*\*\/$/) ??
      raw.match(/^\*\s*(.+)$/);
    if (cm?.[1]) {
      const cleaned = cm[1].replace(/\*\/$/, '').trim();
      if (/[\u4e00-\u9fa5]{2,}/.test(cleaned) && cleaned.length <= 60) {
        return cleaned;
      }
    } else if (!raw.startsWith('/*') && !raw.startsWith('*')) {
      break;
    }
  }
  return undefined;
}

function inferFieldTypeFromName(name: string): string {
  const l = name.toLowerCase();
  if (l.includes('list') || l.includes('items') || l.includes('orders') || l.includes('waypoints') || l.includes('markers')) return 'Array<object>';
  if (l.startsWith('is') || l.startsWith('has') || l.includes('avoid') || l.includes('verified') || l.includes('offline') || l.includes('paid')) return 'boolean';
  if (l.includes('count') || l.includes('total') || l.includes('price') || l.includes('amount') || l.includes('qty') || l.includes('stock') || l.includes('radius') || l.includes('distance') || l.includes('page') || l.includes('lat') || l.includes('lng') || l.includes('ts')) return 'number';
  return 'string';
}

function inferFieldDescription(name: string): string {
  const map: Record<string, string> = {
    scenicId: '景区唯一标识',
    poiId: '景点/兴趣点 ID',
    region: '所属城市/区域编码',
    theme: '游览主题偏好（如 heritage/family）',
    avoidCrowds: '是否开启避开拥挤路段',
    userId: '用户唯一标识',
    ticketId: '门票商品 ID',
    orderId: '订单编号',
    qty: '购买数量',
    couponCode: '优惠券兑换码',
    items: '业务数据条目列表',
    orders: '订单记录数组',
    waypoints: '规划路线途经点坐标序列',
    message: '提示/预警文案信息',
    status: '当前业务状态枚举',
    version: '资源/离线包版本号',
    guideId: '导游人员 ID',
    slot: '预约时间段',
    channel: '下单渠道标识',
    keyword: '搜索关键词',
    clientEventId: '前端幂等防重事件 ID',
    ts: '客户端时间戳 (ms)',
    page: '当前分页页码',
    pageSize: '每页条数',
  };
  if (map[name]) return map[name];
  if (name.toLowerCase().includes('id')) return `${name} 关联主键标识`;
  if (name.toLowerCase().includes('url')) return '媒体或资源访问地址';
  if (name.toLowerCase().includes('time') || name.toLowerCase().includes('date')) return '时间/日期字段';
  if (name.toLowerCase().includes('token')) return '身份鉴权令牌';
  return `业务字段 ${name}`;
}

function inferSampleValue(name: string, type: string): unknown {
  if (type === 'boolean') return true;
  if (type === 'number') {
    if (name.toLowerCase().includes('price') || name.toLowerCase().includes('amount')) return 120;
    if (name.toLowerCase().includes('qty') || name.toLowerCase().includes('count')) return 2;
    if (name.toLowerCase().includes('page')) return 1;
    return 35;
  }
  if (type.startsWith('Array')) return [{ id: 'item-01', name: '示例数据' }];
  if (name === 'theme') return 'heritage';
  if (name === 'region') return 'hangzhou';
  if (name === 'slot') return '10:00';
  if (name.toLowerCase().includes('id')) return `${name.replace(/Id$/i, '') || 'rec'}-001`;
  return `demo_${name}`;
}

function inferStoragePurpose(key: string): string {
  const l = key.toLowerCase();
  if (l.includes('token') || l.includes('auth') || l.includes('session')) return '持久化用户登录鉴权令牌，供接口请求头携带';
  if (l.includes('cart') || l.includes('draft')) return '暂存用户未提交的购物车/表单草稿';
  if (l.includes('scenic') || l.includes('poi')) return '记忆用户最近访问的景区/景点，优化冷启动直达';
  if (l.includes('route') || l.includes('plan')) return '缓存最近一次路线规划结果，支持弱网复用';
  if (l.includes('offline') || l.includes('manifest')) return '记录已下载的离线包版本与本地资源索引';
  if (l.includes('checkin') || l.includes('pending') || l.includes('queue')) return '断网时暂存待补传的打卡/提交队列，防数据丢失';
  if (l.includes('checkout') || l.includes('sync')) return '记录最近一次业务提交或数据同步时间戳';
  if (l.includes('user') || l.includes('profile')) return '缓存当前用户信息与个性化偏好设置';
  return `端侧本地状态持久化缓存键 (${key})`;
}

function inferEndpointDomain(path: string): string {
  const segs = path.split('/').filter(Boolean);
  const meaningful = segs.find((s) => !['api', 'v1', 'v2', 'cloud'].includes(s.toLowerCase())) ?? 'core';
  const domainMap: Record<string, string> = {
    scenics: '景区发现',
    pois: '景点详情',
    weather: '气象预警',
    routes: '路线规划',
    audio: '语音导览',
    offline: '离线包管理',
    footprints: '足迹打卡',
    tickets: '票务与核销',
    orders: '订单交易',
    guide: '导游预约',
    'tour-checkin-sync': '云函数 · 打卡同步',
  };
  return domainMap[meaningful] ?? meaningful;
}

function inferEndpointName(api: ExtractedApiCall, handlerName: string, uiTrigger?: string): string {
  const p = api.normalizedPath.toLowerCase();
  if (p.includes('weather')) return '获取景区气象与客流预警';
  if (p.includes('routes/plan')) return '计算主题游览步行路线';
  if (p.includes('scenics')) return '查询景区列表与基础信息';
  if (p.includes('checkin')) return '提交游客景点打卡记录';
  if (p.includes('tickets/catalog')) return '获取景区门票商品目录';
  if (p.includes('tickets/orders')) return '提交门票订单并校验库存';
  if (p.includes('tickets/qr')) return '查询订单核销二维码';
  if (p.includes('orders/create')) return '创建游客预约/票务订单';
  if (p.includes('/orders')) return '查询用户历史订单列表';
  if (p.includes('guide/schedule')) return '获取导游排班与可预约时段';
  if (p.includes('guide/book')) return '提交导游讲解预约申请';
  if (p.includes('offline/manifest')) return '查询离线导览包版本清单';
  if (uiTrigger) return `${uiTrigger} 关联接口`;
  if (handlerName && handlerName !== 'anonymous') return `${handlerName} 业务接口`;
  return `${api.method} ${api.normalizedPath}`;
}

function findEnclosingHandlerName(lines: string[], line1Based: number): string {
  for (let i = Math.min(lines.length - 1, line1Based - 1); i >= Math.max(0, line1Based - 30); i--) {
    const line = lines[i];
    const fnM =
      line.match(/(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/) ??
      line.match(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/) ??
      line.match(/^\s*([A-Za-z_$][\w$]*)\s*:\s*(?:async\s+)?function\s*\(/) ??
      line.match(/^\s*(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{/);
    if (fnM?.[1] && !['if', 'for', 'while', 'switch', 'catch', 'success', 'fail', 'complete'].includes(fnM[1])) {
      return fnM[1];
    }
  }
  return 'anonymous';
}

function extractUserMessage(text: string): string | undefined {
  const m =
    text.match(/(?:showToast|showModal)\s*\(\s*\{[^}]*(?:title|content)\s*:\s*['"`]([^'"`]+)['"`]/) ??
    text.match(/(?:alert|toast(?:\.error|\.warning|\.info)?|message\.(?:error|warning|info)|setError)\s*\(\s*['"`]([^'"`]+)['"`]/);
  return m?.[1];
}

function traceHandlerSteps(body: string, fileApis: ExtractedApiCall[]): string[] {
  const steps: string[] = [];
  if (/\b(?:token|auth|isLogin|sessionStorage|userInfo)\b/.test(body)) {
    steps.push('校验用户登录态 / 鉴权令牌');
  }
  if (/\.trim\(\)|\.length\s*(?:===?\s*0|<\s*\d|>\s*\d)|qty\s*<|stock\s*<|!/.test(body)) {
    steps.push('校验表单输入或业务前置条件');
  }
  if (/getStorageSync|localStorage\.getItem|sessionStorage\.getItem/.test(body)) {
    steps.push('读取端侧本地缓存上下文');
  }
  if (/wx\.getLocation|wx\.createInnerAudioContext|wx\.getBackgroundAudioManager|wx\.openLocation|wx\.scanCode|wx\.chooseImage|wx\.chooseMedia/.test(body)) {
    steps.push('调用微信端侧原生能力（定位/音频/地图/媒体）');
  }
  if (/wx\.request|wx\.cloud\.callFunction|\bfetch\s*\(|\baxios\.|\bsubmit|\bfetch[A-Z]/.test(body)) {
    const firstApi = fileApis[0];
    steps.push(
      firstApi ? `调用后端接口 ${firstApi.method} ${firstApi.normalizedPath}` : '发起后端服务接口请求'
    );
  }
  if (/setData|set[A-Z]\w*\(|\.value\s*=/.test(body)) {
    steps.push('更新页面响应式状态并刷新视图');
  }
  if (/setStorageSync|localStorage\.setItem|sessionStorage\.setItem/.test(body)) {
    steps.push('将关键结果写入本地缓存持久化');
  }
  if (/navigateTo|redirectTo|switchTab|reLaunch|router\.push|navigate\(/.test(body)) {
    steps.push('执行页面路由跳转');
  }
  const msg = extractUserMessage(body);
  if (msg) {
    steps.push(`向用户弹出反馈提示「${msg}」`);
  }
  if (steps.length === 0) {
    steps.push('响应用户交互并触发组件内部状态流转');
  }
  return steps;
}

/** Extract Chinese UI labels & structural widgets from WXML / JSX / Vue templates */
function extractTemplateInsights(content: string): {
  handlerLabelMap: Map<string, string>;
  widgets: string[];
  navigatorRoutes: { url: string; label?: string }[];
} {
  const handlerLabelMap = new Map<string, string>();
  const widgets = new Set<string>();
  const navigatorRoutes: { url: string; label?: string }[] = [];

  // Map event handlers to adjacent Chinese text inside tags like <button bindtap="onOpenMap">进入地图</button>
  const tagWithTextRe =
    /<(?:button|view|text|a|div|span)[^>]*(?:bind|catch)(?:tap|confirm|change)\s*=\s*['"]([^'"]+)['"][^>]*>\s*([^<>{}\n]{2,24})\s*</g;
  let m: RegExpExecArray | null;
  while ((m = tagWithTextRe.exec(content)) !== null) {
    const label = m[2].trim();
    if (/[\u4e00-\u9fa5]/.test(label)) {
      handlerLabelMap.set(m[1], label);
    }
  }

  // JSX / Vue button text
  const jsxVueTextRe =
    /<(?:button|a)[^>]*(?:onClick\s*=\s*\{\s*(?:\(\)\s*=>\s*)?([A-Za-z_$][\w$.]*)|@(?:click|submit)\s*=\s*['"]([^'"]+)['"])[^>]*>\s*([^<>{}\n]{2,24})\s*</g;
  while ((m = jsxVueTextRe.exec(content)) !== null) {
    const handler = m[1] || m[2];
    const label = m[3].trim();
    if (handler && /[\u4e00-\u9fa5]/.test(label)) {
      handlerLabelMap.set(handler, label);
    }
  }

  // Input placeholders
  const inputPlaceholderRe = /<input[^>]*placeholder\s*=\s*['"]([^'"]+)['"][^>]*>/g;
  while ((m = inputPlaceholderRe.exec(content)) !== null) {
    widgets.add(`输入框「${m[1].slice(0, 14)}」`);
  }

  // <navigator url="...">label</navigator>
  const navRe = /<navigator[^>]*url\s*=\s*['"]([^'"]+)['"][^>]*>(?:\s*([^<>{}\n]{1,20})\s*)?/g;
  while ((m = navRe.exec(content)) !== null) {
    navigatorRoutes.push({ url: m[1], label: m[2]?.trim() });
  }

  // Rich native widgets
  if (/<map\b/.test(content)) widgets.add('交互式地图组件 <map>');
  if (/<swiper\b/.test(content)) widgets.add('轮播图组件 <swiper>');
  if (/<picker\b/.test(content)) widgets.add('选择器组件 <picker>');
  if (/<scroll-view\b/.test(content)) widgets.add('滚动列表容器');
  if (/<audio\b|<video\b/.test(content)) widgets.add('音视频媒体播放器');
  if (/<form\b/.test(content)) widgets.add('表单提交容器');
  if (/wx:for=|v-for=|\.map\(/.test(content)) widgets.add('动态列表渲染');
  if (/wx:if=|v-if=/.test(content)) widgets.add('条件视图切换');

  return { handlerLabelMap, widgets: Array.from(widgets), navigatorRoutes };
}

// ---------------------------------------------------------------------------
// Main Extractor
// ---------------------------------------------------------------------------

export function extractSpecDocuments(input: SpecExtractorInput): {
  prdDocument: PrdDocumentSpec;
  apiDocument: ApiDocumentSpec;
} {
  const {
    projectName,
    detectedFramework,
    rawFiles,
    routes,
    pageTitles,
    detectedSdks,
    filteredVendorCount,
    apis,
    states,
    storages,
    uiTriggers,
  } = input;

  // Strictly exclude vendor / minified files from PRD & business logic analysis
  const businessFiles = rawFiles.filter((f) => !f.isVendor);

  const fileLinesMap = new Map<string, string[]>();
  businessFiles.forEach((f) => fileLinesMap.set(f.path, f.content.split(/\r?\n/)));

  // -------------------------------------------------------------------------
  // 1. Extract Business Rules (7 Real Categories, Zero Vendor Noise)
  // -------------------------------------------------------------------------
  const businessRules: PrdBusinessRule[] = [];
  const seenRuleDedup = new Set<string>();
  const perFileCategoryCount = new Map<string, number>();
  let ruleCounter = 1;

  const pushRule = (
    category: BusinessRuleCategory,
    title: string,
    description: string,
    conditionExpr: string,
    filePath: string,
    line: number,
    lines: string[],
    confidence: number,
    userMessage?: string
  ) => {
    const titleDedup = `${filePath}::${category}::${title}`;
    if (seenRuleDedup.has(titleDedup)) return;

    const capKey = `${filePath}::${category}`;
    const currentCount = perFileCategoryCount.get(capKey) ?? 0;
    const maxPerFile = category === 'exception' || category === 'lifecycle' ? 4 : 8;
    if (currentCount >= maxPerFile) return;

    seenRuleDedup.add(titleDedup);
    perFileCategoryCount.set(capKey, currentCount + 1);
    businessRules.push({
      id: `rule-${ruleCounter++}`,
      category,
      categoryLabel: RULE_CATEGORY_LABELS[category],
      title,
      description,
      conditionExpr: conditionExpr.slice(0, 120),
      userMessage,
      filePath,
      line,
      codeSnippet: getSnippetAroundLine(lines, line, 2),
      confidence,
    });
  };

  for (const file of businessFiles) {
    if (
      file.path.endsWith('.css') ||
      file.path.endsWith('.wxss') ||
      file.path.endsWith('.json') ||
      file.path.endsWith('.har') ||
      file.path.endsWith('.wxml')
    ) {
      continue;
    }

    const lines = fileLinesMap.get(file.path) ?? [];
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      const trimmed = lineText.trim();
      const lineNo = i + 1;
      if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) continue;

      const handlerName = findEnclosingHandlerName(lines, lineNo);
      const handlerTag = handlerName !== 'anonymous' ? `「${handlerName}」` : '';
      const nearbyComment = findNearbyChineseComment(lines, i);
      const windowText = lines.slice(i, Math.min(lines.length, i + 6)).join('\n');
      const toastMsg = extractUserMessage(windowText);

      // (a) Auth & Login Guard
      if (
        /if\s*\(\s*!\s*(?:token|authToken|isLogin|userInfo|session|openid)\b/.test(trimmed) ||
        /Authorization\s*:\s*`Bearer/.test(trimmed)
      ) {
        const isHeader = /Authorization/.test(trimmed);
        pushRule(
          'auth',
          isHeader
            ? `${handlerTag}请求自动携带 Bearer 鉴权令牌`
            : `${handlerTag}未登录 / 无有效令牌时拦截操作`,
          nearbyComment ??
            (isHeader
              ? `在 ${file.path} 发起受保护接口请求时，自动从端侧缓存注入 Authorization Bearer 令牌。`
              : `执行前强校验登录态或令牌有效性；若缺失则阻断请求${toastMsg ? `并提示「${toastMsg}」` : '并引导用户登录'}。`),
          trimmed,
          file.path,
          lineNo,
          lines,
          0.93,
          toastMsg
        );
      }

      // (b) Navigation & Page Transitions
      const navCallM = trimmed.match(
        /\b(wx\.(?:navigateTo|redirectTo|switchTab|reLaunch|navigateBack)|router\.push|navigate)\s*\(/
      );
      if (navCallM) {
        const callKind = navCallM[1];
        const urlM = windowText.match(/(?:url\s*:\s*|push\s*\(\s*|navigate\s*\(\s*)(`[^`]+`|'[^']+'|"[^"]+")/);
        const rawTarget = urlM ? urlM[1].replace(/^['"`]|['"`]$/g, '') : '';
        const [destRoute, queryStr] = rawTarget.split('?');
        const queryKeys = queryStr
          ? Array.from(queryStr.matchAll(/([A-Za-z_$][\w$]*)=/g)).map((q) => q[1])
          : [];
        const isBack = callKind.includes('navigateBack');
        const navTitle = isBack
          ? `${handlerTag}返回上一级页面`
          : destRoute
            ? `${handlerTag}跳转至 ${destRoute}${queryKeys.length > 0 ? `（透传：${queryKeys.join(', ')}）` : ''}`
            : `${handlerTag}执行页面路由跳转 (${callKind})`;
        pushRule(
          'navigation',
          navTitle,
          nearbyComment ??
            (isBack
              ? `通过 ${callKind} 返回上一页面。`
              : `通过 ${callKind} 流转至目标页面 ${destRoute || '动态路由'}${queryKeys.length > 0 ? `，并传递查询参数 ${queryKeys.join('、')}` : ''}。`),
          trimmed,
          file.path,
          lineNo,
          lines,
          0.94
        );
      }

      // (c) Native & Platform Capabilities
      const capRules: Array<{ re: RegExp; title: string; desc: string }> = [
        {
          re: /\bwx\.(?:getLocation|startLocationUpdate|onLocationChange)\b/,
          title: `${handlerTag}调用端侧地理位置定位`,
          desc: '获取用户当前 GPS 经纬度坐标，用于地图定位、周边景区推荐或距离计算。',
        },
        {
          re: /\bwx\.(?:createInnerAudioContext|getBackgroundAudioManager)\b/,
          title: `${handlerTag}初始化端侧音频讲解播放器`,
          desc: '创建或控制小程序音频播放器，承载语音导览播放、暂停与进度同步。',
        },
        {
          re: /\bwx\.(?:createMapContext|openLocation)\b/,
          title: `${handlerTag}调用地图上下文 / 外部导航能力`,
          desc: '操控地图视野缩放、点位标记或拉起系统第三方地图进行实地导航。',
        },
        {
          re: /\bwx\.(?:login|getUserProfile|authorize|openSetting)\b/,
          title: `${handlerTag}调用微信身份登录与权限授权`,
          desc: '触发微信静默登录换取 code，或向用户申请定位/用户信息等系统权限。',
        },
        {
          re: /\bwx\.(?:chooseImage|chooseMedia|uploadFile)\b/,
          title: `${handlerTag}调用端侧媒体采集与文件上传`,
          desc: '支持用户从相册或相机选择图片/媒体文件并上传至后端服务。',
        },
        {
          re: /\bwx\.scanCode\b/,
          title: `${handlerTag}调用端侧二维码/条码扫描`,
          desc: '拉起手机摄像头扫码识别景区/票务核销码。',
        },
        {
          re: /\bwx\.requestPayment\b/,
          title: `${handlerTag}调起微信原生支付收银台`,
          desc: '使用后端返回的预支付签名参数完成微信订单支付闭环。',
        },
        {
          re: /\bonShareAppMessage\s*\(/,
          title: '支持微信好友转发分享能力',
          desc: '自定义小程序转发卡片标题、路径参数与封面图，支持裂变分享。',
        },
      ];
      for (const cr of capRules) {
        if (cr.re.test(trimmed)) {
          pushRule(
            'capability',
            cr.title,
            nearbyComment ?? cr.desc,
            trimmed,
            file.path,
            lineNo,
            lines,
            0.95
          );
          break;
        }
      }

      // (d) Form & Input Validation
      if (
        /if\s*\([^)]*(?:\.trim\(\)|\.length\s*(?:===?\s*0|<\s*\d|>\s*\d)|qty\s*<\s*1|qty\s*>\s*\d|!.*(?:Id|Phone|Mobile|Keyword)\b|\.test\()/.test(
          trimmed
        )
      ) {
        pushRule(
          'validation',
          nearbyComment
            ? `${handlerTag}${nearbyComment}`
            : `${handlerTag}表单输入与请求参数校验`,
          `执行前置输入校验（条件：${trimmed.replace(/^if\s*/, '')}）${toastMsg ? `，不满足时提示「${toastMsg}」` : ''}。`,
          trimmed,
          file.path,
          lineNo,
          lines,
          0.91,
          toastMsg
        );
      }

      // (e) Core Domain Business Logic & Thresholds (strictly evidence-based, ZERO fabrications)
      if (
        /if\s*\([^)]*(?:offlineMode|avoidCrowds|coupon|discount|vip|stock|status\s*===|startsWith|verified|pending|geofence|fence|radius)/.test(
          trimmed
        ) ||
        (/if\s*\([^)]*distance\s*<=\s*35/.test(trimmed) && /geofence|fence|围栏|语音|audio/i.test(windowText))
      ) {
        let title = nearbyComment
          ? `${handlerTag}${nearbyComment}`
          : `${handlerTag}业务条件分支规则`;
        let desc = `根据运行态业务条件（${trimmed.replace(/^if\s*/, '')}）执行差异化流程控制。`;

        if (/distance\s*<=\s*35/.test(trimmed) && /geofence|fence|围栏|语音|audio/i.test(windowText)) {
          title = `${handlerTag}35米电子围栏自动触发规则`;
          desc = '当游客与景点的实测距离小于等于 35 米时，触发语音导览或景点围栏提示。';
        } else if (/offlineMode/.test(trimmed)) {
          title = `${handlerTag}弱网 / 离线模式本地回退规则`;
          desc = '检测到处于离线模式时，直接读取本地缓存路线或离线导览资源，保障核心功能不断链。';
        } else if (/stock|qty/.test(trimmed)) {
          title = `${handlerTag}票务库存与限购数量约束`;
          desc = `校验库存或限购数量约束（${trimmed.replace(/^if\s*/, '')}）${toastMsg ? `，超限时提示「${toastMsg}」` : ''}。`;
        } else if (/coupon|discount|vip/.test(trimmed)) {
          title = `${handlerTag}优惠券 / 会员折扣校验规则`;
          desc = `根据优惠券或会员条件执行折扣校验${toastMsg ? `，异常时提示「${toastMsg}」` : ''}。`;
        } else if (/startsWith/.test(trimmed)) {
          title = `${handlerTag}业务单号格式前缀校验`;
          desc = `校验业务单号格式前缀（${trimmed.replace(/^if\s*/, '')}），过滤非法单据。`;
        }
        pushRule('logic', title, nearbyComment ?? desc, trimmed, file.path, lineNo, lines, 0.9, toastMsg);
      }

      // (f) Exception Handling & User Feedback (STRICT: only when concrete user-visible action exists!)
      const isCatchOrFail = /\bcatch\s*\(|\bfail\s*[:(]/.test(trimmed);
      const isHttpStatusErr = /status(?:Code)?\s*===?\s*(?:401|403|404|500|502|503)/.test(trimmed);
      if (isCatchOrFail || isHttpStatusErr) {
        const hasConcreteAction =
          Boolean(toastMsg) ||
          /offlineMode|retry|navigateTo|redirectTo|reLaunch|removeStorage|clearStorage|401|403|500|502/.test(
            windowText
          );
        if (hasConcreteAction) {
          const excTitle = toastMsg
            ? `${handlerTag}异常提示：「${toastMsg}」`
            : isHttpStatusErr
              ? `${handlerTag}HTTP 状态码异常拦截 (${trimmed.match(/401|403|404|500|502|503/)?.[0] ?? 'Error'})`
              : `${handlerTag}请求失败降级处理`;
          pushRule(
            'exception',
            excTitle,
            nearbyComment ??
              `当 ${handlerName !== 'anonymous' ? handlerName : file.path} 请求异常或超时时执行容错处理${toastMsg ? `，并向用户提示「${toastMsg}」` : ''}。`,
            trimmed,
            file.path,
            lineNo,
            lines,
            0.92,
            toastMsg
          );
        }
      } else {
        const directMsg = extractUserMessage(trimmed);
        if (directMsg) {
          pushRule(
            'exception',
            `${handlerTag}交互提示：「${directMsg}」`,
            nearbyComment ?? `在 ${handlerName !== 'anonymous' ? handlerName : file.path} 中向用户展示的明确操作反馈文案。`,
            trimmed,
            file.path,
            lineNo,
            lines,
            0.93,
            directMsg
          );
        }
      }

      // (g) Lifecycle / Pagination / Polling
      const lifeM = trimmed.match(
        /\b(onLoad|onShow|onPullDownRefresh|onReachBottom|useEffect|onMounted|setInterval)\s*\(/
      );
      if (lifeM) {
        const hookName = lifeM[1];
        const lifeLabelMap: Record<string, string> = {
          onLoad: '页面初始化加载 (onLoad)',
          onShow: '页面切入前台刷新 (onShow)',
          onPullDownRefresh: '下拉刷新重拉数据 (onPullDownRefresh)',
          onReachBottom: '触底分页加载更多 (onReachBottom)',
          useEffect: '组件挂载与副作用同步 (useEffect)',
          onMounted: '组件挂载初始化 (onMounted)',
          setInterval: '定时轮询任务 (setInterval)',
        };
        pushRule(
          'lifecycle',
          `${lifeLabelMap[hookName] ?? hookName}`,
          nearbyComment ?? `在 ${file.path} 的 ${hookName} 阶段自动初始化数据、恢复缓存或驱动分页/轮询更新。`,
          trimmed,
          file.path,
          lineNo,
          lines,
          0.88
        );
      }
    }
  }

  // Smart Priority Sorting: business pages/components FIRST, high-value categories FIRST
  businessRules.sort((a, b) => {
    const fileRank = (p: string) =>
      p.startsWith('pages/') || p.includes('/pages/') || p.includes('/views/') || p.endsWith('App.tsx') || p.endsWith('App.vue')
        ? 0
        : p.startsWith('components/') || p.includes('/components/')
          ? 1
          : 2;
    const fDiff = fileRank(a.filePath) - fileRank(b.filePath);
    if (fDiff !== 0) return fDiff;
    const cDiff = CATEGORY_SORT_WEIGHT[a.category] - CATEGORY_SORT_WEIGHT[b.category];
    if (cDiff !== 0) return cDiff;
    return a.filePath.localeCompare(b.filePath) || a.line - b.line;
  });

  // -------------------------------------------------------------------------
  // 2. Extract Functional Modules & User Workflows (Semantic & Deduplicated)
  // -------------------------------------------------------------------------
  const brandTitles = detectRepeatedBrandTitles(pageTitles);
  const subAppPresence = new Set<string>();
  businessFiles.forEach((f) => {
    const sa = detectSubApp(f.path, f.content);
    if (sa) subAppPresence.add(sa);
  });
  const isMonorepoMixed = subAppPresence.size > 1;

  const moduleGroups = new Map<
    string,
    { slug: string; route: string; role: ModuleRole; subApp?: string; files: string[] }
  >();

  for (const file of businessFiles) {
    if (file.path.endsWith('.json') || file.path.endsWith('.har')) {
      continue;
    }
    const { groupKey, slug, route } = getCanonicalPageGroupKey(file.path);
    const role = classifyModuleRole(file.path, groupKey);
    const subApp = isMonorepoMixed ? detectSubApp(file.path, file.content) : undefined;

    if (!moduleGroups.has(groupKey)) {
      moduleGroups.set(groupKey, { slug, route, role, subApp, files: [] });
    }
    const grp = moduleGroups.get(groupKey)!;
    grp.files.push(file.path);
    if (!grp.subApp && subApp) grp.subApp = subApp;
  }

  const functionalModules: PrdFeatureModule[] = [];
  let modIdx = 1;
  let featIdx = 1;

  for (const [, grp] of moduleGroups.entries()) {
    // Skip pure stylesheet-only orphan buckets with no logic/template
    const hasCodeOrTemplate = grp.files.some(
      (f) => !f.endsWith('.css') && !f.endsWith('.wxss') && !f.endsWith('.less') && !f.endsWith('.scss')
    );
    if (!hasCodeOrTemplate) continue;

    const grpFileObjs = grp.files
      .map((p) => businessFiles.find((r) => r.path === p))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const modApis = apis.filter((a) => grp.files.includes(a.filePath));
    const modStates = states.filter((s) => grp.files.includes(s.filePath));
    const modTriggers = uiTriggers.filter((t) => grp.files.includes(t.filePath));
    const modCaps = businessRules.filter(
      (r) => r.category === 'capability' && grp.files.includes(r.filePath)
    );

    // Mine WXML / JSX / Vue template labels & widgets
    const handlerLabels = new Map<string, string>();
    const widgetSet = new Set<string>();
    const uiLabelSet = new Set<string>();
    for (const raw of grpFileObjs) {
      if (
        raw.path.endsWith('.wxml') ||
        raw.path.endsWith('.tsx') ||
        raw.path.endsWith('.jsx') ||
        raw.path.endsWith('.vue') ||
        raw.path.endsWith('.html')
      ) {
        const insights = extractTemplateInsights(raw.content);
        insights.handlerLabelMap.forEach((lbl, h) => handlerLabels.set(h, lbl));
        insights.widgets.forEach((w) => widgetSet.add(w));
        extractTemplateUiLabels(raw.content).forEach((l) => uiLabelSet.add(l));
      }
    }

    const templateLabels = Array.from(uiLabelSet);
    const readableName = inferReadableModuleName({
      slug: grp.slug,
      route: grp.route,
      pageTitles,
      brandTitles,
      files: grpFileObjs,
      templateLabels,
    });

    const features: PrdUserFeature[] = [];
    const seenHandlers = new Set<string>();

    // Features from UI triggers (enriched with real Chinese button/comment labels!)
    for (const trig of modTriggers) {
      if (seenHandlers.has(trig.handler)) continue;
      seenHandlers.add(trig.handler);

      let handlerBody = '';
      let handlerFile = trig.filePath;
      let handlerLine = trig.line;
      let commentTitle: string | undefined;

      for (const raw of grpFileObjs) {
        const idx = raw.content.indexOf(trig.handler);
        if (
          idx !== -1 &&
          (raw.path.endsWith('.js') ||
            raw.path.endsWith('.ts') ||
            raw.path.endsWith('.tsx') ||
            raw.path.endsWith('.vue'))
        ) {
          handlerFile = raw.path;
          const lNum = raw.content.slice(0, idx).split(/\r?\n/).length;
          handlerLine = lNum;
          handlerBody = raw.content.slice(idx, idx + 700);
          commentTitle = findNearbyChineseComment(fileLinesMap.get(raw.path) ?? [], lNum - 1);
          break;
        }
      }

      const uiLabel = handlerLabels.get(trig.handler);
      const readableTitle = uiLabel
        ? `${uiLabel}（${trig.handler}）`
        : commentTitle
          ? `${commentTitle}（${trig.handler}）`
          : `交互操作：${trig.handler}`;

      features.push({
        id: `feat-${featIdx++}`,
        title: readableTitle,
        triggerLabel: `${trig.event} → ${trig.handler}`,
        handlerName: trig.handler,
        steps: traceHandlerSteps(handlerBody, modApis),
        relatedApis: modApis.slice(0, 2).map((a) => `${a.method} ${a.normalizedPath}`),
        relatedStates: Array.from(new Set(modStates.map((s) => s.key))).slice(0, 4),
        filePath: handlerFile,
        line: handlerLine,
        confidence: uiLabel || commentTitle ? 0.94 : 0.9,
      });
    }

    // Features from API calls not already covered
    for (const api of modApis) {
      const lines = fileLinesMap.get(api.filePath) ?? [];
      const hName = findEnclosingHandlerName(lines, api.line);
      if (seenHandlers.has(hName)) continue;
      seenHandlers.add(hName);
      const bodySlice = lines.slice(Math.max(0, api.line - 4), Math.min(lines.length, api.line + 14)).join('\n');
      const commentTitle = findNearbyChineseComment(lines, api.line - 1);
      features.push({
        id: `feat-${featIdx++}`,
        title: commentTitle ?? inferEndpointName(api, hName),
        triggerLabel: hName === 'onLoad' ? '页面初始化自动加载' : `业务方法 ${hName}()`,
        handlerName: hName,
        steps: traceHandlerSteps(bodySlice, [api]),
        relatedApis: [`${api.method} ${api.normalizedPath}`],
        relatedStates: Array.from(new Set(modStates.map((s) => s.key))).slice(0, 4),
        filePath: api.filePath,
        line: api.line,
        confidence: api.confidence,
      });
    }

    const widgetsArr = Array.from(widgetSet);
    // Concrete human-readable summary grounded in real evidence
    const summaryParts: string[] = [];
    if (templateLabels.length > 0) {
      summaryParts.push(`支持「${templateLabels.slice(0, 3).join('」「')}」等交互操作`);
    } else if (features.length > 0) {
      summaryParts.push(`包含 ${features.length} 项核心功能流程`);
    }
    if (widgetsArr.length > 0) {
      summaryParts.push(`内含 ${widgetsArr.slice(0, 3).join('、')}`);
    }
    if (modCaps.length > 0) {
      summaryParts.push(`调用 ${modCaps.length} 项端侧原生能力`);
    }
    if (modApis.length > 0) {
      summaryParts.push(`对接 ${modApis.length} 个后端接口`);
    }
    if (summaryParts.length === 0) {
      summaryParts.push(`由 ${grp.files.length} 个源码文件构成（${grp.route}）`);
    }

    functionalModules.push({
      id: `prd-mod-${modIdx++}`,
      name: readableName,
      slug: grp.slug,
      route: grp.route,
      moduleRole: grp.role,
      subApp: grp.subApp,
      summary: summaryParts.join('，') + '。',
      priority:
        grp.role === 'feature' && (modApis.length > 0 || features.length > 0 || widgetsArr.length > 0)
          ? 'P0'
          : grp.role === 'feature'
            ? 'P1'
            : 'P2',
      sourceFiles: grp.files,
      uiComponents: widgetsArr,
      uiLabels: templateLabels,
      features,
    });
  }

  // Enforce strict uniqueness across all module names & sort: core features first, by richness!
  ensureUniqueModuleNames(functionalModules);
  const roleOrder: Record<ModuleRole, number> = { feature: 0, component: 1, infra: 2 };
  functionalModules.sort((a, b) => {
    const rDiff = roleOrder[a.moduleRole] - roleOrder[b.moduleRole];
    if (rDiff !== 0) return rDiff;
    const scoreA = a.features.length * 3 + (a.uiComponents?.length ?? 0) * 2 + (a.uiLabels?.length ?? 0);
    const scoreB = b.features.length * 3 + (b.uiComponents?.length ?? 0) * 2 + (b.uiLabels?.length ?? 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  // -------------------------------------------------------------------------
  // 3. Extract Domain Entities (Data Dictionary)
  // -------------------------------------------------------------------------
  const domainEntities: PrdDomainEntity[] = [];
  let entIdx = 1;

  for (const file of businessFiles) {
    const ifaceRe = /(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)\s*\{([^}]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = ifaceRe.exec(file.content)) !== null) {
      const ifaceName = m[1];
      const body = m[2];
      const fields: PrdEntityField[] = [];
      body.split(/\r?\n|;/).forEach((row) => {
        const fm = row.trim().match(/^([A-Za-z_$][\w$]*)(\?)?\s*:\s*([^;]+)/);
        if (fm) {
          fields.push({
            name: fm[1],
            inferredType: fm[3].trim(),
            required: !fm[2],
            constraint: fm[2] ? '可选字段' : '必填字段',
            sourceFile: file.path,
          });
        }
      });
      if (fields.length > 0) {
        domainEntities.push({
          id: `ent-${entIdx++}`,
          name: ifaceName,
          description: `从 TypeScript 接口定义直接提取的强类型领域模型 (${file.path})。`,
          sourceFiles: [file.path],
          fields,
        });
      }
    }
  }

  const domainFieldBuckets = new Map<string, { files: Set<string>; fields: Map<string, PrdEntityField> }>();
  for (const api of apis) {
    const dom = inferEndpointDomain(api.normalizedPath);
    if (!domainFieldBuckets.has(dom)) {
      domainFieldBuckets.set(dom, { files: new Set(), fields: new Map() });
    }
    const bucket = domainFieldBuckets.get(dom)!;
    bucket.files.add(api.filePath);
    [...api.paramKeys, ...api.responseFields].forEach((fName) => {
      if (!bucket.fields.has(fName)) {
        bucket.fields.set(fName, {
          name: fName,
          inferredType: inferFieldTypeFromName(fName),
          required: api.paramKeys.includes(fName),
          constraint: api.paramKeys.includes(fName) ? '接口请求入参' : '接口响应返回字段',
          sourceFile: api.filePath,
        });
      }
    });
  }

  domainFieldBuckets.forEach((bucket, domName) => {
    if (bucket.fields.size === 0) return;
    domainEntities.push({
      id: `ent-${entIdx++}`,
      name: `${domName}实体模型`,
      description: `从「${domName}」相关接口入参、响应字段及页面状态反推的核心业务数据字典。`,
      sourceFiles: Array.from(bucket.files),
      fields: Array.from(bucket.fields.values()),
    });
  });

  // -------------------------------------------------------------------------
  // 4. Storage Contracts
  // -------------------------------------------------------------------------
  const storageMap = new Map<string, PrdStorageContract>();
  for (const st of storages) {
    if (!storageMap.has(st.key)) {
      storageMap.set(st.key, {
        key: st.key,
        mechanism: st.engine,
        purpose: inferStoragePurpose(st.key),
        readFiles: [],
        writeFiles: [],
      });
    }
    const entry = storageMap.get(st.key)!;
    if (st.op === 'read' && !entry.readFiles.includes(st.filePath)) entry.readFiles.push(st.filePath);
    if ((st.op === 'write' || st.op === 'remove') && !entry.writeFiles.includes(st.filePath)) {
      entry.writeFiles.push(st.filePath);
    }
  }
  const storageContracts = Array.from(storageMap.values());

  // -------------------------------------------------------------------------
  // 5. Enriched API Specification Document
  // -------------------------------------------------------------------------
  const endpointGroups = new Map<string, ExtractedApiCall[]>();
  apis.forEach((api) => {
    const key = `${api.method} ${api.normalizedPath}`;
    if (!endpointGroups.has(key)) endpointGroups.set(key, []);
    endpointGroups.get(key)!.push(api);
  });

  const endpoints: ApiDocEndpoint[] = [];
  let epIdx = 1;

  for (const [, calls] of endpointGroups.entries()) {
    const primary = calls[0];
    const domain = inferEndpointDomain(primary.normalizedPath);
    const callerSites: ApiDocCallerSite[] = calls.map((c) => {
      const lines = fileLinesMap.get(c.filePath) ?? [];
      const handlerName = findEnclosingHandlerName(lines, c.line);
      const trigger = uiTriggers.find((t) => t.handler === handlerName)?.label;
      return { filePath: c.filePath, line: c.line, handlerName, uiTrigger: trigger };
    });

    let authRequired = false;
    let authMechanism = '无需鉴权（公开接口）';
    for (const c of calls) {
      const content = businessFiles.find((r) => r.path === c.filePath)?.content ?? '';
      if (/Authorization|Bearer|auth_token|session_token|vue_auth|wx\.cloud/.test(content)) {
        authRequired = true;
        authMechanism = c.kind === 'wx.cloud' ? '微信云开发 OpenID 自动鉴权' : 'HTTP Header: Authorization: Bearer <token>';
        break;
      }
    }

    const requestParams: ApiDocParam[] = [];
    const pathParamMatches = primary.normalizedPath.matchAll(/\{([A-Za-z_$][\w$]*)\}/g);
    for (const pm of pathParamMatches) {
      const pName = pm[1];
      const pType = inferFieldTypeFromName(pName);
      requestParams.push({
        name: pName,
        location: 'path',
        type: pType,
        required: true,
        description: inferFieldDescription(pName),
        example: String(inferSampleValue(pName, pType)),
      });
    }

    const allParamKeys = Array.from(new Set(calls.flatMap((c) => c.paramKeys)));
    allParamKeys.forEach((pk) => {
      if (requestParams.some((p) => p.name === pk)) return;
      const pType = inferFieldTypeFromName(pk);
      requestParams.push({
        name: pk,
        location: primary.method === 'GET' || primary.method === 'DELETE' ? 'query' : 'body',
        type: pType,
        required: primary.method === 'POST' || primary.method === 'PUT',
        description: inferFieldDescription(pk),
        example: String(inferSampleValue(pk, pType)),
      });
    });

    if (authRequired && primary.kind !== 'wx.cloud') {
      requestParams.push({
        name: 'Authorization',
        location: 'header',
        type: 'string',
        required: true,
        description: 'Bearer 访问令牌',
        example: 'Bearer eyJhbGciOi...',
      });
    }

    const allRespFields = Array.from(new Set(calls.flatMap((c) => c.responseFields)));
    const effectiveRespFields = allRespFields.length > 0 ? allRespFields : ['items', 'status'];
    const responseFields: ApiDocResponseField[] = effectiveRespFields.map((rf) => ({
      path: `data.${rf}`,
      type: inferFieldTypeFromName(rf),
      description: inferFieldDescription(rf),
      usedInFiles: Array.from(new Set(calls.map((c) => c.filePath))),
    }));

    const errorHandling: ApiDocErrorHandling[] = [];
    const relatedExc = businessRules.filter(
      (r) => r.category === 'exception' && calls.some((c) => c.filePath === r.filePath)
    );
    relatedExc.slice(0, 2).forEach((ex) => {
      errorHandling.push({
        scenario: ex.title,
        behavior: ex.description,
        toastMessage: ex.userMessage,
      });
    });
    if (errorHandling.length === 0) {
      errorHandling.push({
        scenario: '网络超时或 5xx 服务端异常',
        behavior: '返回标准错误结构 { code, message }，前端保持当前视图并允许重试',
      });
    }

    const reqObj: Record<string, unknown> = {};
    requestParams
      .filter((p) => p.location !== 'header')
      .forEach((p) => {
        reqObj[p.name] = inferSampleValue(p.name, p.type);
      });
    const respDataObj: Record<string, unknown> = {};
    effectiveRespFields.forEach((rf) => {
      respDataObj[rf] = inferSampleValue(rf, inferFieldTypeFromName(rf));
    });

    const avgConf = Number((calls.reduce((s, c) => s + c.confidence, 0) / calls.length).toFixed(2));
    const grade: ReconstructGrade = avgConf >= 0.9 ? 'A' : avgConf >= 0.8 ? 'B' : 'C';

    endpoints.push({
      id: `doc-api-${epIdx++}`,
      domain,
      name: inferEndpointName(primary, callerSites[0]?.handlerName ?? '', callerSites[0]?.uiTrigger),
      method: primary.method,
      path: primary.normalizedPath,
      protocol: primary.kind === 'wx.cloud' ? 'WeChat CloudBase Function' : primary.kind === 'websocket' ? 'WebSocket' : 'HTTPS REST / JSON',
      authRequired,
      authMechanism,
      description: `由前端 ${callerSites.map((s) => `${s.filePath}:${s.line}`).join('、')} 发起调用，服务于「${domain}」核心业务链路。`,
      callerSites,
      requestParams,
      responseFields,
      errorHandling,
      requestExampleJson: JSON.stringify(reqObj, null, 2),
      responseExampleJson: JSON.stringify({ code: 0, message: 'ok', data: respDataObj }, null, 2),
      reconstructGrade: grade,
      confidence: avgConf,
      evidenceNote: `静态调用特征 (${primary.kind})${calls.some((c) => c.evidenceSource === 'trace') ? ' + HAR 流量实证' : ''}`,
    });
  }

  const totalFeatures = functionalModules.reduce((acc, m) => acc + m.features.length, 0);
  const avgPrdConf =
    businessRules.length > 0
      ? Number((businessRules.reduce((acc, r) => acc + r.confidence, 0) / businessRules.length).toFixed(2))
      : 0.88;
  const avgApiConf =
    endpoints.length > 0
      ? Number((endpoints.reduce((acc, e) => acc + e.confidence, 0) / endpoints.length).toFixed(2))
      : 0.9;

  const domainList = Array.from(new Set(endpoints.map((e) => e.domain)));

  const prdDocument: PrdDocumentSpec = {
    overview: {
      projectName,
      frameworkLabel: FRAMEWORK_LABELS[detectedFramework],
      inferredDomainSummary: `基于 ${businessFiles.length} 个业务源码文件静态分析${filteredVendorCount > 0 ? `（已自动降噪过滤 ${filteredVendorCount} 个第三方 SDK / 压缩库文件）` : ''}，自动识别出 ${functionalModules.length} 个功能模块、${totalFeatures} 条用户操作流程、${businessRules.length} 条可溯源业务规则与 ${domainEntities.length} 个核心数据实体。`,
      pageCount: Math.max(routes.length, functionalModules.length),
      featureCount: totalFeatures,
      ruleCount: businessRules.length,
      entityCount: domainEntities.length,
      avgConfidence: avgPrdConf,
      detectedSdks,
      filteredVendorCount,
    },
    functionalModules,
    businessRules,
    domainEntities,
    storageContracts,
  };

  const apiDocument: ApiDocumentSpec = {
    overview: {
      totalEndpoints: endpoints.length,
      authRequiredCount: endpoints.filter((e) => e.authRequired).length,
      publicCount: endpoints.filter((e) => !e.authRequired).length,
      domains: domainList,
      avgConfidence: avgApiConf,
    },
    endpoints,
  };

  return { prdDocument, apiDocument };
}

// ---------------------------------------------------------------------------
// Publication-Grade Markdown Exporters
// ---------------------------------------------------------------------------

export function exportPrdMarkdown(result: FrontendAnalysisResult): string {
  const { prdDocument } = result;
  const { overview, functionalModules, businessRules, domainEntities, storageContracts } = prdDocument;
  const lines: string[] = [
    `# ${overview.projectName} · 逆向反推需求功能与业务逻辑文档 (PRD)`,
    '',
    `> 生成时间：${new Date(result.analyzedAt).toLocaleString('zh-CN')}  `,
    `> 识别技术栈：${overview.frameworkLabel}  `,
    `> 综合证据置信度：${Math.round(overview.avgConfidence * 100)}%（所有规则均附源码文件与行号溯源）`,
    '',
    '## 1. 项目概览',
    '',
    overview.inferredDomainSummary,
    '',
  ];

  if (overview.detectedSdks.length > 0) {
    lines.push(`- **已识别集成的第三方 SDK（已自动降噪过滤 ${overview.filteredVendorCount} 个库文件）**：${overview.detectedSdks.join('、')}`);
    lines.push('');
  }

  lines.push(
    `| 指标 | 统计值 |`,
    `| --- | --- |`,
    `| 页面 / 功能模块数 | ${overview.pageCount} |`,
    `| 用户操作流程数 | ${overview.featureCount} |`,
    `| 业务规则与约束数 | ${overview.ruleCount} |`,
    `| 领域数据实体数 | ${overview.entityCount} |`,
    '',
    '## 2. 功能模块与用户操作流程',
    ''
  );

  functionalModules.forEach((mod, idx) => {
    lines.push(`### 2.${idx + 1} ${mod.name}（${mod.priority} · 路由 \`${mod.route}\`）`);
    lines.push('');
    lines.push(`${mod.summary}`);
    lines.push(`- 关联源码：${mod.sourceFiles.map((f) => `\`${f}\``).join('、')}`);
    lines.push('');
    mod.features.forEach((feat) => {
      lines.push(`#### • ${feat.title}（触发：\`${feat.triggerLabel}\`）`);
      lines.push(`- 源码位置：\`${feat.filePath}:${feat.line}\`（置信度 ${Math.round(feat.confidence * 100)}%）`);
      lines.push(`- 执行流程：${feat.steps.map((s, i) => `${i + 1}. ${s}`).join(' → ')}`);
      if (feat.relatedApis.length > 0) {
        lines.push(`- 关联接口：${feat.relatedApis.map((a) => `\`${a}\``).join('、')}`);
      }
      lines.push('');
    });
  });

  lines.push('## 3. 核心业务规则、流转与端侧能力（源码溯源）');
  lines.push('');
  businessRules.forEach((rule, idx) => {
    lines.push(`### 3.${idx + 1} [${rule.categoryLabel}] ${rule.title}`);
    lines.push(`- **规则说明**：${rule.description}`);
    if (rule.userMessage) lines.push(`- **用户提示文案**：\`${rule.userMessage}\``);
    lines.push(`- **源码证据**：\`${rule.filePath}:${rule.line}\`（置信度 ${Math.round(rule.confidence * 100)}%）`);
    lines.push('```js');
    lines.push(rule.codeSnippet);
    lines.push('```');
    lines.push('');
  });

  lines.push('## 4. 领域数据字典');
  lines.push('');
  domainEntities.forEach((ent) => {
    lines.push(`### ${ent.name}`);
    lines.push(ent.description);
    lines.push('');
    lines.push('| 字段名 | 推导类型 | 必填 | 约束说明 | 来源文件 |');
    lines.push('| --- | --- | --- | --- | --- |');
    ent.fields.forEach((f) => {
      lines.push(`| \`${f.name}\` | \`${f.inferredType}\` | ${f.required ? '是' : '否'} | ${f.constraint} | \`${f.sourceFile}\` |`);
    });
    lines.push('');
  });

  if (storageContracts.length > 0) {
    lines.push('## 5. 端侧本地存储契约');
    lines.push('');
    lines.push('| 缓存键 | 存储引擎 | 业务用途 | 读取文件 | 写入文件 |');
    lines.push('| --- | --- | --- | --- | --- |');
    storageContracts.forEach((sc) => {
      lines.push(
        `| \`${sc.key}\` | ${sc.mechanism} | ${sc.purpose} | ${sc.readFiles.join(', ') || '-'} | ${sc.writeFiles.join(', ') || '-'} |`
      );
    });
    lines.push('');
  }

  return lines.join('\n');
}

export function exportApiDocMarkdown(result: FrontendAnalysisResult): string {
  const { apiDocument } = result;
  const { overview, endpoints } = apiDocument;
  const lines: string[] = [
    `# ${result.projectName} · 逆向反推服务端接口文档 (API Spec)`,
    '',
    `> 接口总数：${overview.totalEndpoints}（需鉴权 ${overview.authRequiredCount} / 公开 ${overview.publicCount}）  `,
    `> 覆盖业务域：${overview.domains.join('、') || '通用'}  `,
    `> 平均推导置信度：${Math.round(overview.avgConfidence * 100)}%`,
    '',
    '## 1. 接口总览清单',
    '',
    '| 编号 | 方法 | 路径 | 业务域 | 接口名称 | 鉴权 | 复活分级 | 置信度 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  endpoints.forEach((ep, idx) => {
    lines.push(
      `| ${idx + 1} | \`${ep.method}\` | \`${ep.path}\` | ${ep.domain} | ${ep.name} | ${ep.authRequired ? '是' : '否'} | ${ep.reconstructGrade} | ${Math.round(ep.confidence * 100)}% |`
    );
  });

  lines.push('');
  lines.push('## 2. 接口详细定义');
  lines.push('');

  endpoints.forEach((ep, idx) => {
    lines.push(`### 2.${idx + 1} ${ep.name}`);
    lines.push('');
    lines.push(`- **请求地址**：\`${ep.method} ${ep.path}\``);
    lines.push(`- **通信协议**：${ep.protocol}`);
    lines.push(`- **鉴权方式**：${ep.authMechanism}`);
    lines.push(`- **调用位置**：${ep.callerSites.map((s) => `\`${s.filePath}:${s.line}\` (${s.handlerName})`).join('、')}`);
    lines.push(`- **证据来源**：${ep.evidenceNote}（置信度 ${Math.round(ep.confidence * 100)}%）`);
    lines.push('');

    if (ep.requestParams.length > 0) {
      lines.push('#### 请求参数');
      lines.push('| 参数名 | 位置 | 类型 | 必填 | 说明 | 示例 |');
      lines.push('| --- | --- | --- | --- | --- | --- |');
      ep.requestParams.forEach((p) => {
        lines.push(`| \`${p.name}\` | ${p.location} | \`${p.type}\` | ${p.required ? '是' : '否'} | ${p.description} | \`${p.example}\` |`);
      });
      lines.push('');
    }

    lines.push('#### 响应字段');
    lines.push('| 字段路径 | 推导类型 | 说明 | 前端使用位置 |');
    lines.push('| --- | --- | --- | --- |');
    ep.responseFields.forEach((rf) => {
      lines.push(`| \`${rf.path}\` | \`${rf.type}\` | ${rf.description} | ${rf.usedInFiles.map((f) => `\`${f}\``).join(', ')} |`);
    });
    lines.push('');

    lines.push('#### 请求 / 响应示例');
    lines.push('```json');
    lines.push('// Request');
    lines.push(ep.requestExampleJson);
    lines.push('// Response 200 OK');
    lines.push(ep.responseExampleJson);
    lines.push('```');
    lines.push('');
  });

  return lines.join('\n');
}
