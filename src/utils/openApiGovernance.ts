import type { ApiEndpoint, RcvDataset, ReconstructGrade } from '../types/rcv';

/**
 * C-Stage OpenAPI 3.0.3 Governance, Spectral-Aligned Linter, oasdiff-Aligned Breaking Change Detector,
 * Prism Mock / Validation Proxy Simulator, and Anti-Corruption Layer (ACL) Generator.
 */

export interface OpenApi303Operation {
  operationId: string;
  summary: string;
  tags: string[];
  parameters?: Array<{
    name: string;
    in: 'path' | 'query' | 'header';
    required: boolean;
    description: string;
    schema: { type: string };
  }>;
  requestBody?: {
    required: boolean;
    content: {
      'application/json': {
        schema: Record<string, unknown>;
      };
    };
  };
  responses: Record<
    string,
    {
      description: string;
      content?: {
        'application/json': {
          schema: Record<string, unknown>;
          example?: unknown;
        };
      };
    }
  >;
  'x-evidence-source': string[];
  'x-confidence': number;
  'x-diff-status': string;
  'x-reconstruct-grade': ReconstructGrade;
  'x-prov-entity': string;
}

export interface OpenApi303Document {
  openapi: '3.0.3';
  info: {
    title: string;
    version: string;
    description: string;
    'x-rcv-generated-at': string;
  };
  servers: Array<{ url: string; description: string }>;
  paths: Record<string, Record<string, OpenApi303Operation>>;
}

export interface ContractLintIssue {
  ruleId: string;
  severity: 'error' | 'warn' | 'info';
  pointer: string;
  message: string;
}

export interface ContractLintReport {
  score: number;
  passed: boolean;
  errorCount: number;
  warnCount: number;
  infoCount: number;
  issues: ContractLintIssue[];
}

export interface BreakingChangeItem {
  code: string;
  severity: 'breaking' | 'non-breaking';
  path: string;
  method?: string;
  detail: string;
}

export interface BreakingDiffReport {
  breakingCount: number;
  nonBreakingCount: number;
  passed: boolean;
  changes: BreakingChangeItem[];
}

export type PrismMode = 'mock' | 'proxy';
export type CanaryRouteMode = 'MOCK' | 'ADAPTED_V1' | 'CANARY_V2';

export interface PrismSimulationResult {
  mode: PrismMode;
  canaryMode: CanaryRouteMode;
  upstreamStatus: number | null;
  finalStatus: number;
  fellBackToMock: boolean;
  latencyMs: number;
  contractViolations: string[];
  aclMappingsApplied: string[];
  payload: Record<string, unknown>;
}

function normalizeOpenApiPath(rawPath: string): string {
  const cleaned = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  return cleaned.replace(/:([a-zA-Z0-9_]+)/g, '{$1}');
}

function inferSchemaFromExample(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { type: 'string', nullable: true };
  if (Array.isArray(val)) {
    return {
      type: 'array',
      items: val.length > 0 ? inferSchemaFromExample(val[0]) : { type: 'object' },
    };
  }
  if (typeof val === 'object') {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      properties[k] = inferSchemaFromExample(v);
      if (v !== null && v !== undefined) required.push(k);
    }
    return {
      type: 'object',
      ...(required.length > 0 ? { required } : {}),
      properties,
    };
  }
  if (typeof val === 'number') return { type: Number.isInteger(val) ? 'integer' : 'number' };
  if (typeof val === 'boolean') return { type: 'boolean' };
  return { type: 'string' };
}

function inferParamType(desc: string): string {
  const lower = desc.toLowerCase();
  if (lower.includes('integer') || lower.includes('int')) return 'integer';
  if (lower.includes('number') || lower.includes('float') || lower.includes('lat') || lower.includes('lng')) {
    return 'number';
  }
  if (lower.includes('boolean') || lower.includes('bool')) return 'boolean';
  return 'string';
}

function makeOperationId(endpoint: ApiEndpoint): string {
  const slug = endpoint.path
    .replace(/^\/api\/v\d+\//, '')
    .replace(/[:{}]/g, '')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part, idx) =>
      idx === 0 ? part.toLowerCase() : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()
    )
    .join('');
  return `${endpoint.method.toLowerCase()}${slug.charAt(0).toUpperCase()}${slug.slice(1) || 'Resource'}`;
}

export function resolveEndpointGrade(endpoint: ApiEndpoint, dataset: RcvDataset): ReconstructGrade {
  const match = dataset.reconstructabilityMatrix.find((m) => m.apiIds.includes(endpoint.id));
  if (match) return match.grade;
  if (endpoint.confidence >= 0.85 && endpoint.contractVerified) return 'A';
  if (endpoint.confidence < 0.6) return 'C';
  return 'B';
}

/** Generate a complete, spec-compliant OpenAPI 3.0.3 document from an RcvDataset */
export function buildOpenApi303(dataset: RcvDataset): OpenApi303Document {
  const paths: Record<string, Record<string, OpenApi303Operation>> = {};
  const usedOpIds = new Set<string>();

  for (const api of dataset.apiEndpoints) {
    const oaPath = normalizeOpenApiPath(api.path);
    const methodKey = api.method.toLowerCase();
    const grade = resolveEndpointGrade(api, dataset);

    let opId = makeOperationId(api);
    let suffix = 2;
    while (usedOpIds.has(opId)) {
      opId = `${makeOperationId(api)}${suffix}`;
      suffix += 1;
    }
    usedOpIds.add(opId);

    // Extract path params from {param}
    const pathParamNames = new Set(
      Array.from(oaPath.matchAll(/\{([^}]+)\}/g)).map((m) => m[1])
    );

    const parameters: NonNullable<OpenApi303Operation['parameters']> = [];
    const bodyProps: Record<string, unknown> = {};
    const bodyRequired: string[] = [];

    for (const [paramName, desc] of Object.entries(api.requestSchema)) {
      if (paramName.startsWith('_')) continue;
      const isOptional = /optional|default/i.test(desc);
      if (pathParamNames.has(paramName)) {
        parameters.push({
          name: paramName,
          in: 'path',
          required: true,
          description: desc,
          schema: { type: inferParamType(desc) },
        });
      } else if (api.method === 'GET' || api.method === 'DELETE') {
        parameters.push({
          name: paramName,
          in: 'query',
          required: !isOptional,
          description: desc,
          schema: { type: inferParamType(desc) },
        });
      } else {
        bodyProps[paramName] = { type: inferParamType(desc), description: desc };
        if (!isOptional) bodyRequired.push(paramName);
      }
    }

    // Ensure every {pathParam} is declared
    for (const pName of pathParamNames) {
      if (!parameters.some((p) => p.name === pName && p.in === 'path')) {
        parameters.push({
          name: pName,
          in: 'path',
          required: true,
          description: `Path parameter ${pName}`,
          schema: { type: 'string' },
        });
      }
    }

    const successCode = api.id === 'api-audio-stream' ? '206' : grade === 'C' ? '501' : '200';
    const responses: OpenApi303Operation['responses'] = {
      [successCode]: {
        description:
          grade === 'C'
            ? 'C 级裁剪接口的优雅降级契约占位响应'
            : `标准成功响应 (${api.summary})`,
        content: {
          'application/json': {
            schema: inferSchemaFromExample(api.responseExample),
            example: api.responseExample,
          },
        },
      },
      '400': {
        description: '请求参数契约校验失败',
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['code', 'message'],
              properties: {
                code: { type: 'integer' },
                message: { type: 'string' },
              },
            },
            example: { code: 40001, message: '参数校验未通过' },
          },
        },
      },
    };

    if (grade !== 'C') {
      responses['501'] = {
        description: 'Prism Validation Proxy 绞杀切流占位：返回 501 自动回落至 Mock 响应',
      };
    }

    const op: OpenApi303Operation = {
      operationId: opId,
      summary: api.summary,
      tags: [api.tag || 'default'],
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(Object.keys(bodyProps).length > 0
        ? {
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    ...(bodyRequired.length > 0 ? { required: bodyRequired } : {}),
                    properties: bodyProps,
                  },
                },
              },
            },
          }
        : {}),
      responses,
      'x-evidence-source': api.evidenceSources,
      'x-confidence': api.confidence,
      'x-diff-status': api.diffStatus,
      'x-reconstruct-grade': grade,
      'x-prov-entity': `rcv:entity/api/${api.id}`,
    };

    if (!paths[oaPath]) paths[oaPath] = {};
    paths[oaPath][methodKey] = op;
  }

  return {
    openapi: '3.0.3',
    info: {
      title: `${dataset.metadata.miniProgramName || dataset.metadata.projectName} · RCV 逆向复活契约`,
      version: dataset.metadata.version || '1.0.0',
      description:
        '基于 RCV（Reverse-Contract-Verify & Harden）三源证据逆向生成的可执行 OpenAPI 3.0.3 规格，附带 W3C PROV-O 溯源扩展字段。',
      'x-rcv-generated-at': dataset.metadata.generatedAt,
    },
    servers: [
      { url: 'http://localhost:4010', description: 'Prism Mock / Validation Proxy 本地零改动联调入口' },
      { url: 'http://localhost:3000', description: '轻量容器化 Fastify + PostgreSQL/PostGIS 后端' },
    ],
    paths,
  };
}

/** Deterministic, dependency-free YAML serializer for OpenAPI 3.0.3 & ACL configs */
export function toCleanYaml(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (
      value === '' ||
      /^[\s]|[\s]$/.test(value) ||
      /[:#{}[\],&*?|>!'"%@`]|^(true|false|null|yes|no|\d+(\.\d+)?)$/i.test(value) ||
      value.includes('\n')
    ) {
      return JSON.stringify(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map((item) => {
        if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
          const entries = Object.entries(item as Record<string, unknown>);
          if (entries.length === 0) return `${pad}- {}`;
          const [firstK, firstV] = entries[0];
          const firstLine = `${pad}- ${firstK}: ${formatYamlValue(firstV, indent + 2)}`;
          const rest = entries
            .slice(1)
            .map(([k, v]) => `${pad}  ${k}: ${formatYamlValue(v, indent + 2)}`);
          return [firstLine, ...rest].join('\n');
        }
        return `${pad}- ${toCleanYaml(item, indent + 1)}`;
      })
      .join('\n');
  }
  const obj = value as Record<string, unknown>;
  const entries = Object.entries(obj);
  if (entries.length === 0) return '{}';
  return entries
    .map(([k, v]) => {
      const safeKey = /[^a-zA-Z0-9_/-]/.test(k) ? JSON.stringify(k) : k;
      return `${pad}${safeKey}: ${formatYamlValue(v, indent + 1)}`;
    })
    .join('\n');
}

function formatYamlValue(v: unknown, nextIndent: number): string {
  if (v === null || v === undefined || typeof v !== 'object') {
    return toCleanYaml(v, nextIndent);
  }
  if (Array.isArray(v) && v.length === 0) return '[]';
  if (!Array.isArray(v) && Object.keys(v as Record<string, unknown>).length === 0) return '{}';
  return `\n${toCleanYaml(v, nextIndent)}`;
}

/** Spectral-aligned OpenAPI 3.0.3 deterministic contract governance linter */
export function lintOpenApiSpec(spec: OpenApi303Document): ContractLintReport {
  const issues: ContractLintIssue[] = [];
  const seenOpIds = new Set<string>();

  if (spec.openapi !== '3.0.3') {
    issues.push({
      ruleId: 'rcv-openapi-version-303',
      severity: 'error',
      pointer: '/openapi',
      message: `推荐使用 OpenAPI 3.0.3 以保障 Prism / Schemathesis 最大兼容性（当前为 ${String(spec.openapi)}）。`,
    });
  }

  for (const [pathKey, methods] of Object.entries(spec.paths || {})) {
    if (/:[a-zA-Z0-9_]+/.test(pathKey)) {
      issues.push({
        ruleId: 'rcv-path-param-syntax',
        severity: 'error',
        pointer: `/paths/${pathKey}`,
        message: '路径参数应采用 OpenAPI 花括号格式 {param}，避免 Express 冒号风格 :param。',
      });
    }

    for (const [method, op] of Object.entries(methods || {})) {
      const ptr = `/paths/${pathKey}/${method}`;
      if (!op.operationId || !op.operationId.trim()) {
        issues.push({
          ruleId: 'rcv-operation-id',
          severity: 'error',
          pointer: ptr,
          message: '缺少 operationId，将影响自动化契约测试与代码生成定位。',
        });
      } else if (seenOpIds.has(op.operationId)) {
        issues.push({
          ruleId: 'rcv-no-duplicate-operation-id',
          severity: 'error',
          pointer: ptr,
          message: `存在重复的 operationId: ${op.operationId}。`,
        });
      } else {
        seenOpIds.add(op.operationId);
      }

      if (!op.summary || op.summary.trim().length < 4) {
        issues.push({
          ruleId: 'rcv-operation-summary',
          severity: 'warn',
          pointer: ptr,
          message: '操作缺少清晰的中文业务 summary 描述。',
        });
      }

      if (!Array.isArray(op['x-evidence-source']) || op['x-evidence-source'].length === 0) {
        issues.push({
          ruleId: 'rcv-evidence-provenance',
          severity: 'error',
          pointer: `${ptr}/x-evidence-source`,
          message: '违背 RCV 溯源红线：接口必须标注 x-evidence-source 证据来源。',
        });
      }

      const conf = op['x-confidence'];
      if (typeof conf !== 'number' || conf <= 0 || conf > 1) {
        issues.push({
          ruleId: 'rcv-confidence-range',
          severity: 'error',
          pointer: `${ptr}/x-confidence`,
          message: 'x-confidence 必须位于 (0, 1] 区间内。',
        });
      } else if (conf < 0.7 && op['x-reconstruct-grade'] === 'A') {
        issues.push({
          ruleId: 'rcv-hard-safety-gate',
          severity: 'error',
          pointer: `${ptr}/x-reconstruct-grade`,
          message: '触发证据安全硬门控冲突：低置信度 (<0.70) 接口不可标记为 A 级。',
        });
      }

      const respKeys = Object.keys(op.responses || {});
      const primaryCode = respKeys.find((k) => k.startsWith('2') || k === '501');
      if (!primaryCode) {
        issues.push({
          ruleId: 'rcv-response-schema-example',
          severity: 'error',
          pointer: `${ptr}/responses`,
          message: '缺少 2xx 成功响应或 C 级 501 降级响应定义。',
        });
      } else {
        const jsonContent = op.responses[primaryCode]?.content?.['application/json'];
        if (!jsonContent?.schema || jsonContent.example === undefined) {
          issues.push({
            ruleId: 'rcv-response-schema-example',
            severity: 'warn',
            pointer: `${ptr}/responses/${primaryCode}`,
            message: '缺少 JSON Schema 或脱敏 example，Prism Mock 无法返回确定性业务样例。',
          });
        }
      }

      if (!respKeys.some((k) => k.startsWith('4'))) {
        issues.push({
          ruleId: 'rcv-error-responses',
          severity: 'info',
          pointer: `${ptr}/responses`,
          message: '建议补充 400/401 异常契约响应以支持 Schemathesis 负向模糊测试。',
        });
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warnCount = issues.filter((i) => i.severity === 'warn').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;
  const score = Math.max(0, 100 - errorCount * 15 - warnCount * 5 - infoCount * 1);

  return {
    score,
    passed: errorCount === 0,
    errorCount,
    warnCount,
    infoCount,
    issues,
  };
}

function collectPropertyKeys(schema: Record<string, unknown> | undefined, prefix = ''): Map<string, string> {
  const map = new Map<string, string>();
  if (!schema || typeof schema !== 'object') return map;
  const props = schema.properties as Record<string, Record<string, unknown>> | undefined;
  if (props && typeof props === 'object') {
    for (const [k, sub] of Object.entries(props)) {
      const full = prefix ? `${prefix}.${k}` : k;
      map.set(full, String(sub?.type ?? 'unknown'));
      if (sub?.type === 'object') {
        for (const [ck, cv] of collectPropertyKeys(sub, full).entries()) map.set(ck, cv);
      } else if (sub?.type === 'array' && sub.items && typeof sub.items === 'object') {
        for (const [ck, cv] of collectPropertyKeys(sub.items as Record<string, unknown>, `${full}[]`).entries()) {
          map.set(ck, cv);
        }
      }
    }
  }
  return map;
}

/** oasdiff-aligned breaking-change detector comparing Baseline vs Candidate OpenAPI specs */
export function diffOpenApiBreaking(
  baseline: OpenApi303Document,
  candidate: OpenApi303Document
): BreakingDiffReport {
  const changes: BreakingChangeItem[] = [];

  for (const [pKey, baseMethods] of Object.entries(baseline.paths || {})) {
    const candMethods = candidate.paths?.[pKey];
    if (!candMethods) {
      changes.push({
        code: 'endpoint-removed',
        severity: 'breaking',
        path: pKey,
        detail: `基线路径 ${pKey} 在候选契约中被删除，将破坏原前端零改动兼容。`,
      });
      continue;
    }

    for (const [mKey, baseOp] of Object.entries(baseMethods || {})) {
      const candOp = candMethods[mKey];
      if (!candOp) {
        changes.push({
          code: 'operation-removed',
          severity: 'breaking',
          path: pKey,
          method: mKey.toUpperCase(),
          detail: `操作 ${mKey.toUpperCase()} ${pKey} 被移除。`,
        });
        continue;
      }

      // Check new required parameters
      const baseReqParams = new Set(
        (baseOp.parameters || []).filter((p) => p.required).map((p) => `${p.in}:${p.name}`)
      );
      for (const cp of candOp.parameters || []) {
        const key = `${cp.in}:${cp.name}`;
        if (cp.required && !baseReqParams.has(key)) {
          changes.push({
            code: 'new-required-request-param',
            severity: 'breaking',
            path: pKey,
            method: mKey.toUpperCase(),
            detail: `新增必填请求参数 ${cp.name} (${cp.in})，遗留前端未传递该参数将报错。`,
          });
        }
      }

      // Check response schema fields (removed or type-changed properties)
      const baseSuccess = Object.keys(baseOp.responses || {}).find((c) => c.startsWith('2'));
      if (baseSuccess) {
        const baseSchema = baseOp.responses[baseSuccess]?.content?.['application/json']?.schema;
        const candSchema = candOp.responses?.[baseSuccess]?.content?.['application/json']?.schema;
        if (!candSchema) {
          changes.push({
            code: 'response-status-removed',
            severity: 'breaking',
            path: pKey,
            method: mKey.toUpperCase(),
            detail: `成功响应状态码 ${baseSuccess} 或 JSON Schema 被移除。`,
          });
        } else {
          const baseFields = collectPropertyKeys(baseSchema);
          const candFields = collectPropertyKeys(candSchema);
          for (const [field, bType] of baseFields.entries()) {
            if (!candFields.has(field)) {
              changes.push({
                code: 'response-property-removed',
                severity: 'breaking',
                path: pKey,
                method: mKey.toUpperCase(),
                detail: `响应字段 ${field} 被删除或改名，将导致前端模板渲染为空。`,
              });
            } else if (candFields.get(field) !== bType) {
              changes.push({
                code: 'response-property-type-changed',
                severity: 'breaking',
                path: pKey,
                method: mKey.toUpperCase(),
                detail: `响应字段 ${field} 类型由 ${bType} 变更为 ${candFields.get(field)}。`,
              });
            }
          }
          for (const field of candFields.keys()) {
            if (!baseFields.has(field)) {
              changes.push({
                code: 'response-property-added',
                severity: 'non-breaking',
                path: pKey,
                method: mKey.toUpperCase(),
                detail: `新增非破坏性响应字段 ${field}（需复核是否属于 LLM 幻觉多余字段）。`,
              });
            }
          }
        }
      }
    }
  }

  const breakingCount = changes.filter((c) => c.severity === 'breaking').length;
  const nonBreakingCount = changes.filter((c) => c.severity === 'non-breaking').length;

  return {
    breakingCount,
    nonBreakingCount,
    passed: breakingCount === 0,
    changes,
  };
}

/** Simulate Prism Mock vs Prism Validation Proxy (501 -> automatic Mock strangler fig) */
export function simulatePrismGateway(
  endpoint: ApiEndpoint,
  mode: PrismMode,
  canaryMode: CanaryRouteMode,
  isWebPlatform = false
): PrismSimulationResult {
  const isAudio = endpoint.id === 'api-audio-stream';
  const isGradeCStub = !endpoint.contractVerified && endpoint.confidence < 0.6;
  const isGeo = /scenic|poi|route|checkin|footprint|map|geo/i.test(endpoint.path);
  const aclMappingsApplied = [
    `route: ${endpoint.path} → ${endpoint.selfHostedHandler}`,
    'envelope: legacy { code, data } ↔ domain DTO (无损兼容)',
    isGeo && !isWebPlatform
      ? 'coord_crs: GCJ-02 归一化校验已启用'
      : 'http_headers: CORS / UTF-8 / Schema 双向契约校验已启用',
  ];

  if (mode === 'mock' || canaryMode === 'MOCK') {
    return {
      mode,
      canaryMode,
      upstreamStatus: null,
      finalStatus: isAudio ? 206 : isGradeCStub ? 501 : 200,
      fellBackToMock: false,
      latencyMs: Math.max(12, Math.round(endpoint.mockLatencyMs * 0.65)),
      contractViolations: [],
      aclMappingsApplied: ['Prism Mock 确定性响应引擎直接拦截，原前端 0 行改动'],
      payload: endpoint.responseExample,
    };
  }

  // Proxy mode: if endpoint isn't contractVerified yet, backend returns 501 -> Prism falls back to Mock
  if (!endpoint.contractVerified && canaryMode === 'ADAPTED_V1') {
    return {
      mode: 'proxy',
      canaryMode,
      upstreamStatus: 501,
      finalStatus: isGradeCStub ? 501 : 200,
      fellBackToMock: true,
      latencyMs: endpoint.mockLatencyMs + 11,
      contractViolations: [],
      aclMappingsApplied: [
        ...aclMappingsApplied,
        'Prism Proxy 捕获上游 HTTP 501 Not Implemented → 自动降级回落至 OpenAPI Mock 响应',
      ],
      payload: endpoint.responseExample,
    };
  }

  return {
    mode: 'proxy',
    canaryMode,
    upstreamStatus: isAudio ? 206 : 200,
    finalStatus: isAudio ? 206 : 200,
    fellBackToMock: false,
    latencyMs: endpoint.mockLatencyMs + 6,
    contractViolations: [],
    aclMappingsApplied,
    payload: endpoint.responseExample,
  };
}

export interface AclArtifactBundle {
  fieldMappingYaml: string;
  errorCodeMapYaml: string;
  canaryRoutesYaml: string;
  fastifyMiddlewareTs: string;
}

/** Generate declarative Anti-Corruption Layer (ACL) configs and Fastify TypeScript middleware */
export function generateAclArtifacts(dataset: RcvDataset): AclArtifactBundle {
  const isWeb = Boolean(
    dataset.metadata.targetPlatform && dataset.metadata.targetPlatform !== 'wechat-miniprogram'
  );
  const hasGeo = dataset.apiEndpoints.some((a) => /scenic|poi|route|checkin|map|geo/i.test(a.path));

  const fieldMapping = {
    version: '1.0',
    target_platform: dataset.metadata.targetPlatform ?? 'wechat-miniprogram',
    ...(hasGeo ? { crs_standard: 'GCJ-02' } : { timestamp_standard: 'ISO-8601 UTC' }),
    conventions: {
      legacy_wire_style: 'mixed_camel_and_snake',
      internal_domain_style: 'camelCase',
      transport: isWeb ? 'HTTP REST (fetch / axios)' : 'WeChat Mini-Program (wx.request / wx.cloud)',
    },
    endpoints: dataset.apiEndpoints.map((api) => ({
      id: api.id,
      path: normalizeOpenApiPath(api.path),
      method: api.method,
      ...(isWeb ? { legacy_web_client: `fetch/axios("${api.path}")` } : { legacy_cloudbase_fn: api.cloudbaseFnName }),
      target_handler: api.selfHostedHandler,
      inbound_aliases: {
        poi_id: 'poiId',
        scenic_id: 'scenicId',
        client_event_id: 'clientEventId',
        order_id: 'orderId',
        user_id: 'userId',
      },
      outbound_envelope: {
        success_code_field: 'code',
        success_code_value: 0,
        data_wrapper: 'data',
      },
    })),
  };

  const errorCodeMap = {
    version: '1.0',
    mappings: [
      { internal: 'VALIDATION_ERROR', http_status: 400, legacy_code: 40001, message: '请求参数契约校验未通过' },
      { internal: 'UNAUTHORIZED', http_status: 401, legacy_code: 40101, message: '登录态失效，请重新授权' },
      { internal: 'NOT_FOUND', http_status: 404, legacy_code: 40401, message: '请求的景点或资源不存在' },
      { internal: 'GRADE_C_DEGRADED', http_status: 501, legacy_code: 50101, message: '该能力已按 C 级裁剪优雅降级，不阻塞核心导览' },
      { internal: 'UPSTREAM_TIMEOUT', http_status: 503, legacy_code: 50301, message: '上游服务暂不可用，请切换至离线导览包' },
    ],
  };

  const canaryRoutes = {
    version: '1.0',
    fallback_on_error_rate_pct: 5.0,
    routes: dataset.apiEndpoints.map((api) => {
      const grade = resolveEndpointGrade(api, dataset);
      return {
        id: api.id,
        path: normalizeOpenApiPath(api.path),
        method: api.method,
        grade,
        mode: grade === 'A' ? 'CANARY_V2' : grade === 'B' ? 'ADAPTED_V1' : 'MOCK',
      };
    }),
  };

  const fastifyMiddlewareTs = `import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

export type CanaryMode = 'MOCK' | 'ADAPTED_V1' | 'CANARY_V2';

export interface AclRoutePolicy {
  method: string;
  path: string;
  mode: CanaryMode;
  grade: 'A' | 'B' | 'C';
}

const LEGACY_TO_DOMAIN_KEYS: Record<string, string> = {
  poi_id: 'poiId',
  scenic_id: 'scenicId',
  client_event_id: 'clientEventId',
};

/**
 * RCV Anti-Corruption Layer (ACL) Middleware for Fastify.
 * Keeps modern clean domain DTOs internally while preserving 100% legacy frontend wire compatibility.
 */
export async function registerLegacyAclMiddleware(
  app: FastifyInstance,
  policies: Map<string, AclRoutePolicy>
) {
  app.addHook('preValidation', async (req: FastifyRequest, reply: FastifyReply) => {
    const routeKey = \`\${req.method.toUpperCase()} \${req.routeOptions?.url ?? req.url.split('?')[0]}\`;
    const policy = policies.get(routeKey);

    // 1. Strangler Fig: return 501 so Prism Validation Proxy falls back to OpenAPI Mock seamlessly
    if (policy?.mode === 'MOCK' && policy.grade !== 'C') {
      return reply.code(501).send({ code: 50100, message: 'Not Implemented Yet - Prism Mock Fallback' });
    }
    if (policy?.grade === 'C') {
      return reply.code(501).send({
        code: 50101,
        degraded: true,
        message: 'C 级裁剪能力优雅降级占位，不阻塞核心导览主链路',
      });
    }

    // 2. Inbound legacy snake_case -> internal camelCase normalization
    if (req.query && typeof req.query === 'object') {
      const q = req.query as Record<string, unknown>;
      for (const [legacyKey, domainKey] of Object.entries(LEGACY_TO_DOMAIN_KEYS)) {
        if (q[legacyKey] !== undefined && q[domainKey] === undefined) {
          q[domainKey] = q[legacyKey];
        }
      }
    }
  });
}
`;

  return {
    fieldMappingYaml: toCleanYaml(fieldMapping),
    errorCodeMapYaml: toCleanYaml(errorCodeMap),
    canaryRoutesYaml: toCleanYaml(canaryRoutes),
    fastifyMiddlewareTs,
  };
}
