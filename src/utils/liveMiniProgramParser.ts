export interface ExtractedApiCall {
  id: string;
  kind: 'wx.request' | 'wx.cloud.callFunction';
  line: number;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  rawUrl: string;
  normalizedPath: string;
  paramKeys: string[];
  responseFields: string[];
  confidence: number;
  confidenceReason: string;
}

export interface ExtractedStateKey {
  key: string;
  source: 'Page.data' | 'setData';
  line: number;
}

export interface ExtractedStorageKey {
  key: string;
  op: 'read' | 'write' | 'remove';
  line: number;
}

export interface ExtractedWxmlBinding {
  kind: 'event' | 'interpolation';
  name: string;
  line: number;
}

export interface LiveParseResult {
  lineCount: number;
  charCount: number;
  apis: ExtractedApiCall[];
  stateKeys: ExtractedStateKey[];
  storageKeys: ExtractedStorageKey[];
  wxmlBindings: ExtractedWxmlBinding[];
  openApiSpec: Record<string, unknown>;
  mockResponses: Record<string, Record<string, unknown>>;
}

export interface PresetCodeFile {
  id: string;
  filename: string;
  label: string;
  description: string;
  code: string;
}

/** Compute 1-based line number from character index */
function getLineNumber(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

/** Extract balanced {...} block starting at the first '{' at or after startIndex */
function extractBalancedBraces(
  source: string,
  startIndex: number
): { body: string; endIndex: number } | null {
  const openIdx = source.indexOf('{', startIndex);
  if (openIdx === -1) return null;

  let depth = 0;
  let inString: string | null = null;
  let escaped = false;

  for (let i = openIdx; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === inString) {
        inString = null;
      }
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      inString = ch;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return {
          body: source.slice(openIdx + 1, i),
          endIndex: i,
        };
      }
    }
  }
  return null;
}

/** Extract top-level property keys from an object literal body (supports shorthand & key: val) */
function extractTopLevelObjectKeys(objBody: string): string[] {
  const keys = new Set<string>();
  let depth = 0;
  let inString: string | null = null;
  let escaped = false;
  let token = '';

  const flushSegment = (seg: string) => {
    const trimmed = seg.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('...')) return;
    // Remove leading single-line comments
    const cleaned = trimmed.replace(/^\/\/[^\n]*\n?/gm, '').trim();
    const match = cleaned.match(/^['"]?([A-Za-z_$][\w$]*)['"]?\s*(?::|,|$)/);
    if (match && match[1]) {
      keys.add(match[1]);
    }
  };

  for (let i = 0; i < objBody.length; i++) {
    const ch = objBody[i];
    if (inString) {
      token += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === inString) {
        inString = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      inString = ch;
      token += ch;
    } else if (ch === '{' || ch === '[' || ch === '(') {
      depth++;
      token += ch;
    } else if (ch === '}' || ch === ']' || ch === ')') {
      depth = Math.max(0, depth - 1);
      token += ch;
    } else if (ch === ',' && depth === 0) {
      flushSegment(token);
      token = '';
    } else {
      token += ch;
    }
  }
  if (token.trim()) flushSegment(token);

  return Array.from(keys);
}

/** Find a named object property like `data: { ... }` inside an options block */
function findNestedObjectKeys(block: string, propName: string): string[] {
  const re = new RegExp(`\\b${propName}\\s*:\\s*\\{`);
  const m = re.exec(block);
  if (!m) return [];
  const extracted = extractBalancedBraces(block, m.index + m[0].length - 1);
  if (!extracted) return [];
  return extractTopLevelObjectKeys(extracted.body);
}

/** Normalize raw URL or template string into a clean OpenAPI path */
function normalizeUrlPath(raw: string, isCloud: boolean): string {
  if (isCloud) {
    const cleanName = raw.replace(/^['"`]|['"`]$/g, '').trim();
    return `/cloud/${cleanName || 'unknownFn'}`;
  }
  let s = raw.trim();
  // Strip outer quotes or backticks
  s = s.replace(/^['"`]|['"`]$/g, '');
  // Strip leading protocol/domain or BASE_URL expression
  s = s.replace(/^https?:\/\/[^/]+/i, '');
  s = s.replace(/^\$\{[^}]*(?:BASE|HOST|API_URL|DOMAIN)[^}]*\}/i, '');
  s = s.replace(/^[A-Za-z_$][\w$.]*\s*\+\s*['"`]/, '');
  s = s.replace(/['"`]\s*\+\s*[A-Za-z_$][\w$.]*/g, '/{param}');
  // Convert template expressions like ${poiId} -> {poiId}
  s = s.replace(/\$\{\s*(?:this\.data\.|query\.|options\.)?([A-Za-z_$][\w$]*)\s*\}/g, '{$1}');
  // Strip query string
  const qIdx = s.indexOf('?');
  if (qIdx !== -1) s = s.slice(0, qIdx);
  s = s.trim();
  if (!s) return '/api/unknown';
  if (!s.startsWith('/')) s = '/' + s;
  return s.replace(/\/{2,}/g, '/');
}

/** Infer a plausible sample value for a field name */
function inferSampleValue(field: string): unknown {
  const lower = field.toLowerCase();
  if (lower.includes('list') || lower.includes('items') || lower.includes('pois') || lower.includes('waypoints')) {
    return [{ id: 'item-01', name: '示例条目' }];
  }
  if (lower.includes('count') || lower.includes('total') || lower.includes('duration') || lower.includes('distance') || lower.includes('radius')) {
    return 12;
  }
  if (lower.includes('lat')) return 30.2591;
  if (lower.includes('lng') || lower.includes('lon')) return 120.1512;
  if (lower.startsWith('is') || lower.startsWith('has') || lower.includes('ok') || lower.includes('synced')) {
    return true;
  }
  if (lower.includes('url') || lower.includes('audio') || lower.includes('stream')) {
    return 'https://mock.rcv.local/media/sample.mp3';
  }
  if (lower.includes('id')) return 'id-demo-001';
  if (lower.includes('time') || lower.includes('ts')) return 1732411800000;
  return `sample_${field}`;
}

export function parseMiniProgramSource(source: string): LiveParseResult {
  const lineCount = source ? source.split(/\r?\n/).length : 0;
  const charCount = source.length;
  const apis: ExtractedApiCall[] = [];
  const stateKeys: ExtractedStateKey[] = [];
  const storageKeys: ExtractedStorageKey[] = [];
  const wxmlBindings: ExtractedWxmlBinding[] = [];

  // 1. Scan wx.request({ ... })
  const reqRegex = /wx\.request\s*\(/g;
  let match: RegExpExecArray | null;
  let apiCounter = 1;

  while ((match = reqRegex.exec(source)) !== null) {
    const line = getLineNumber(source, match.index);
    const block = extractBalancedBraces(source, match.index + match[0].length);
    if (!block) continue;

    const body = block.body;

    // Extract url
    const urlMatch =
      body.match(/\burl\s*:\s*(`[^`]*`|'[^']*'|"[^"]*"|[^\n,}]+)/) ?? null;
    const rawUrl = urlMatch ? urlMatch[1].trim() : '/api/unknown';
    const normalizedPath = normalizeUrlPath(rawUrl, false);

    // Extract method
    const methodMatch = body.match(/\bmethod\s*:\s*['"`](GET|POST|PUT|DELETE)['"`]/i);
    const method = (methodMatch ? methodMatch[1].toUpperCase() : 'GET') as ExtractedApiCall['method'];

    // Extract data params
    const paramKeys = findNestedObjectKeys(body, 'data');

    // Extract response fields from res.data.xxx inside block or following 6 lines
    const lookahead = source.slice(match.index, Math.min(source.length, block.endIndex + 260));
    const respFields = new Set<string>();
    const respFieldRe = /\b(?:res|resp|response|result)\.data(?:\.data)?\.([A-Za-z_$][\w$]*)/g;
    let rf: RegExpExecArray | null;
    while ((rf = respFieldRe.exec(lookahead)) !== null) {
      if (rf[1] && rf[1] !== 'data') respFields.add(rf[1]);
    }

    const isDynamic = rawUrl.includes('${') || rawUrl.includes('+');
    let confidence = 0.82;
    const reasons: string[] = [];
    if (!isDynamic && rawUrl !== '/api/unknown') {
      confidence += 0.08;
      reasons.push('静态路径明确');
    } else {
      reasons.push('含动态拼接路径');
    }
    if (paramKeys.length > 0) {
      confidence += 0.04;
      reasons.push(`${paramKeys.length} 个请求参数`);
    }
    if (respFields.size > 0) {
      confidence += 0.04;
      reasons.push(`${respFields.size} 个响应字段`);
    }

    apis.push({
      id: `live-api-${apiCounter++}`,
      kind: 'wx.request',
      line,
      method,
      rawUrl,
      normalizedPath,
      paramKeys,
      responseFields: Array.from(respFields),
      confidence: Math.min(0.99, Number(confidence.toFixed(2))),
      confidenceReason: reasons.join(' · ') || '静态调用特征',
    });
  }

  // 2. Scan wx.cloud.callFunction({ ... })
  const cloudRegex = /wx\.cloud\.callFunction\s*\(/g;
  while ((match = cloudRegex.exec(source)) !== null) {
    const line = getLineNumber(source, match.index);
    const block = extractBalancedBraces(source, match.index + match[0].length);
    if (!block) continue;
    const body = block.body;

    const nameMatch = body.match(/\bname\s*:\s*['"`]([^'"`]+)['"`]/);
    const fnName = nameMatch ? nameMatch[1] : 'unknownCloudFn';
    const paramKeys = findNestedObjectKeys(body, 'data');

    const lookahead = source.slice(match.index, Math.min(source.length, block.endIndex + 260));
    const respFields = new Set<string>();
    const rfRe = /\b(?:res|resp)\.result(?:\.data)?\.([A-Za-z_$][\w$]*)/g;
    let rf: RegExpExecArray | null;
    while ((rf = rfRe.exec(lookahead)) !== null) {
      if (rf[1]) respFields.add(rf[1]);
    }

    apis.push({
      id: `live-api-${apiCounter++}`,
      kind: 'wx.cloud.callFunction',
      line,
      method: 'POST',
      rawUrl: `cloud://${fnName}`,
      normalizedPath: normalizeUrlPath(fnName, true),
      paramKeys,
      responseFields: Array.from(respFields),
      confidence: nameMatch ? 0.93 : 0.75,
      confidenceReason: nameMatch ? `云函数名明确 (${fnName})` : '云函数名动态传入',
    });
  }

  // 3. Scan Page({ data: { ... } }) / Component({ data: { ... } })
  const pageDataRe = /(?:Page|Component)\s*\(\s*\{/g;
  while ((match = pageDataRe.exec(source)) !== null) {
    const pageBlock = extractBalancedBraces(source, match.index + match[0].length - 1);
    if (!pageBlock) continue;
    const dataPropRe = /\bdata\s*:\s*\{/;
    const dm = dataPropRe.exec(pageBlock.body);
    if (!dm) continue;
    const dataBlock = extractBalancedBraces(pageBlock.body, dm.index + dm[0].length - 1);
    if (!dataBlock) continue;
    const baseLine = getLineNumber(source, match.index + dm.index);
    extractTopLevelObjectKeys(dataBlock.body).forEach((key) => {
      stateKeys.push({ key, source: 'Page.data', line: baseLine });
    });
  }

  // 4. Scan this.setData({ ... })
  const setDataRe = /\.setData\s*\(/g;
  while ((match = setDataRe.exec(source)) !== null) {
    const line = getLineNumber(source, match.index);
    const block = extractBalancedBraces(source, match.index + match[0].length);
    if (!block) continue;
    extractTopLevelObjectKeys(block.body).forEach((key) => {
      stateKeys.push({ key, source: 'setData', line });
    });
  }

  // 5. Scan wx.*Storage*
  const storageSyncRe = /wx\.(get|set|remove)StorageSync\s*\(\s*['"`]([^'"`]+)['"`]/g;
  while ((match = storageSyncRe.exec(source)) !== null) {
    const op = match[1] === 'get' ? 'read' : match[1] === 'set' ? 'write' : 'remove';
    storageKeys.push({
      key: match[2],
      op,
      line: getLineNumber(source, match.index),
    });
  }

  const storageAsyncRe = /wx\.(get|set|remove)Storage\s*\(\s*\{[^}]*\bkey\s*:\s*['"`]([^'"`]+)['"`]/g;
  while ((match = storageAsyncRe.exec(source)) !== null) {
    const op = match[1] === 'get' ? 'read' : match[1] === 'set' ? 'write' : 'remove';
    storageKeys.push({
      key: match[2],
      op,
      line: getLineNumber(source, match.index),
    });
  }

  // 6. Optional WXML bindings if template tags exist
  const eventRe = /\b(?:bind|catch)(?:tap|confirm|change|input|markertap)\s*=\s*['"]([^'"]+)['"]/g;
  while ((match = eventRe.exec(source)) !== null) {
    wxmlBindings.push({
      kind: 'event',
      name: match[1],
      line: getLineNumber(source, match.index),
    });
  }

  // 7. Build OpenAPI 3.0.3 Spec + Mock JSON dynamically from extracted APIs
  const pathsObj: Record<string, Record<string, unknown>> = {};
  const mockResponses: Record<string, Record<string, unknown>> = {};

  apis.forEach((api) => {
    const pathKey = api.normalizedPath;
    const methodKey = api.method.toLowerCase();
    if (!pathsObj[pathKey]) pathsObj[pathKey] = {};

    const respProps: Record<string, { type: string; example: unknown }> = {};
    const mockDataObj: Record<string, unknown> = {};

    const fieldsToUse =
      api.responseFields.length > 0 ? api.responseFields : ['status', 'items'];
    fieldsToUse.forEach((f) => {
      const sample = inferSampleValue(f);
      mockDataObj[f] = sample;
      respProps[f] = {
        type: Array.isArray(sample) ? 'array' : typeof sample,
        example: sample,
      };
    });

    const operation: Record<string, unknown> = {
      summary: `逆向提取自第 ${api.line} 行 (${api.kind})`,
      'x-rcv-confidence': api.confidence,
      'x-rcv-source-line': api.line,
      responses: {
        '200': {
          description: 'OK (RCV 契约自动推导)',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  code: { type: 'integer', example: 0 },
                  data: {
                    type: 'object',
                    properties: respProps,
                  },
                },
              },
            },
          },
        },
      },
    };

    if (api.paramKeys.length > 0) {
      if (api.method === 'GET' || api.method === 'DELETE') {
        operation.parameters = api.paramKeys.map((p) => ({
          name: p,
          in: 'query',
          required: false,
          schema: { type: 'string' },
        }));
      } else {
        const bodyProps: Record<string, { type: string }> = {};
        api.paramKeys.forEach((p) => {
          bodyProps[p] = { type: 'string' };
        });
        operation.requestBody = {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: bodyProps,
              },
            },
          },
        };
      }
    }

    pathsObj[pathKey][methodKey] = operation;
    mockResponses[`${api.method} ${pathKey}`] = {
      code: 0,
      _generatedBy: 'RCV Live Static Analyzer',
      data: mockDataObj,
    };
  });

  const openApiSpec = {
    openapi: '3.0.3',
    info: {
      title: 'RCV 现场逆向推导 OpenAPI 契约',
      version: '1.0.0-auto',
      description: `由浏览器端静态分析器实时提取（共扫描 ${lineCount} 行源码，识别 ${apis.length} 个接口）`,
    },
    paths: pathsObj,
  };

  return {
    lineCount,
    charCount,
    apis,
    stateKeys,
    storageKeys,
    wxmlBindings,
    openApiSpec,
    mockResponses,
  };
}

export const PRESET_MINI_PROGRAM_FILES: PresetCodeFile[] = [
  {
    id: 'preset-poi',
    filename: 'pages/poi/detail.js',
    label: '景点详情与语音打卡',
    description: '包含 wx.request 详情拉取、打卡 POST 与本地缓存读写',
    code: `// pages/poi/detail.js — 智能导游小程序遗留前端源码
Page({
  data: {
    poiInfo: null,
    audioUrl: '',
    isPlaying: false,
    badgeUnlocked: ''
  },

  onLoad(query) {
    const token = wx.getStorageSync('auth_token');
    wx.request({
      url: \`https://api.tourguide.old/api/v1/pois/\${query.poiId}\`,
      method: 'GET',
      header: { Authorization: \`Bearer \${token}\` },
      data: {
        lang: 'zh-CN',
        includeAudio: true
      },
      success: (res) => {
        this.setData({
          poiInfo: res.data.poiDetail,
          audioUrl: res.data.audioStreamUrl
        });
        wx.setStorageSync('last_visited_poi', res.data.poiDetail);
      }
    });
  },

  onTapCheckin() {
    wx.request({
      url: 'https://api.tourguide.old/api/v1/footprints/checkin',
      method: 'POST',
      data: {
        poiId: this.data.poiInfo?.id,
        clientEventId: 'evt-uuid',
        lat: 30.2591,
        lng: 120.1512
      },
      success: (res) => {
        this.setData({
          badgeUnlocked: res.data.badgeName
        });
      }
    });
  }
});`,
  },
  {
    id: 'preset-map',
    filename: 'pages/map/index.js',
    label: '地图路线与云函数',
    description: '包含主题路线 POST、电子围栏状态与 wx.cloud.callFunction',
    code: `// pages/map/index.js — 智慧地图与路线规划
Page({
  data: {
    scenicList: [],
    polyline: [],
    offlineMode: false
  },

  onLoad() {
    const cachedScenic = wx.getStorageSync('last_scenic_id');
    wx.request({
      url: 'https://api.tourguide.old/api/v1/scenics',
      method: 'GET',
      data: { region: 'hangzhou', cachedScenic },
      success: (res) => {
        this.setData({ scenicList: res.data.items });
      }
    });
  },

  onPlanRoute() {
    wx.request({
      url: 'https://api.tourguide.old/api/v1/routes/plan',
      method: 'POST',
      data: {
        scenicId: 'scenic-westlake',
        theme: 'heritage',
        avoidCrowds: true
      },
      success: (res) => {
        this.setData({
          polyline: res.data.waypoints
        });
      }
    });
  },

  onSyncCloudFootprint() {
    wx.cloud.callFunction({
      name: 'tour-footprint-sync',
      data: {
        scenicId: 'scenic-westlake',
        pendingCount: 3
      },
      success: (res) => {
        wx.setStorageSync('sync_timestamp', res.result.syncedAt);
      }
    });
  }
});`,
  },
  {
    id: 'preset-offline',
    filename: 'pages/offline/manager.js',
    label: '离线导览包管理',
    description: '包含离线 Manifest 校验、弱网降级开关与缓存清理',
    code: `// pages/offline/manager.js — 离线包下载与弱网兜底
Page({
  data: {
    manifestVersion: '',
    downloadSizeMb: 0,
    offlineReady: false
  },

  onCheckManifest() {
    const currentVer = wx.getStorageSync('offline_tile_version');
    wx.request({
      url: 'https://api.tourguide.old/api/v1/offline/manifest',
      method: 'GET',
      data: {
        scenicId: 'scenic-westlake',
        currentVer
      },
      success: (res) => {
        this.setData({
          manifestVersion: res.data.version,
          downloadSizeMb: res.data.sizeMb,
          offlineReady: res.data.verified
        });
        wx.setStorageSync('offline_pkg_manifest', res.data.version);
      }
    });
  },

  onClearOfflineCache() {
    wx.removeStorageSync('offline_pkg_manifest');
    this.setData({ offlineReady: false });
  }
});`,
  },
];
