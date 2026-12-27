import type { ApiEndpoint, RcvDataset } from '../types/rcv';
import { buildOpenApi303, resolveEndpointGrade, toCleanYaml } from './openApiGovernance';

/**
 * C-Stage 4-Part Minimal Context Packet Builder & Deterministic 4-Gate Checker.
 *
 * Implements Thoughtworks SPDD + RCV Minimal Context discipline:
 *  Part 1: Single-operation OpenAPI 3.0.3 YAML slice
 *  Part 2: Minimal PostgreSQL 16 + PostGIS DDL for referenced entities
 *  Part 3: Layered architecture & negative anti-hallucination constraints
 *  Part 4: Positive & negative Schemathesis / contract acceptance test cases
 */

export interface MinimalContextPacket {
  apiId: string;
  endpointLabel: string;
  grade: 'A' | 'B' | 'C';
  estimatedTokens: number;
  part1OpenApiSliceYaml: string;
  part2MinimalDdlSql: string;
  part3ConstraintsPrompt: string;
  part4ContractAcceptanceCases: Array<{
    name: string;
    kind: 'positive' | 'negative' | 'boundary';
    inputSummary: string;
    expectedStatus: number;
    assertions: string[];
  }>;
  fullPromptMarkdown: string;
}

export interface GateCheckFinding {
  gate: 'static_check' | 'contract_test';
  severity: 'error' | 'warn';
  rule: string;
  message: string;
}

export interface DeterministicGateResult {
  staticPassed: boolean;
  contractPassed: boolean;
  overallPassed: boolean;
  staticIssueCount: number;
  contractPassRatePct: number;
  hallucinatedFields: string[];
  missingFields: string[];
  findings: GateCheckFinding[];
}

function inferTableNameFromEndpoint(endpoint: ApiEndpoint): string {
  const p = endpoint.path.toLowerCase();
  if (p.includes('scenic')) return 'scenic_spots';
  if (p.includes('poi')) return 'poi_nodes';
  if (p.includes('audio')) return 'poi_audio_guides';
  if (p.includes('route')) return 'tour_routes';
  if (p.includes('offline')) return 'offline_bundles';
  if (p.includes('footprint') || p.includes('checkin')) return 'user_checkins';
  if (p.includes('weather')) return 'weather_alerts';
  const seg = p.split('/').filter((s) => s && !s.startsWith(':') && !s.startsWith('{') && s !== 'api' && !/^v\d+$/.test(s));
  return `${(seg[seg.length - 1] || 'resource').replace(/[^a-z0-9]/g, '_')}_records`;
}

export function buildMinimalDdlForEndpoint(endpoint: ApiEndpoint): string {
  const table = inferTableNameFromEndpoint(endpoint);
  const isGeo = /scenic|poi|route|checkin|footprint|map|geo/i.test(endpoint.path);
  const isCheckin = /checkin|footprint/i.test(endpoint.path);

  const lines: string[] = [
    `-- Minimal PostgreSQL 16${isGeo ? ' + PostGIS' : ''} DDL for ${endpoint.method} ${endpoint.path}`,
  ];
  if (isGeo) {
    lines.push(`CREATE EXTENSION IF NOT EXISTS postgis;`);
  }
  lines.push(``);
  lines.push(`CREATE TABLE IF NOT EXISTS ${table} (`);
  lines.push(`  id TEXT PRIMARY KEY,`);
  lines.push(`  name TEXT NOT NULL DEFAULT '',`);

  if (isGeo) {
    lines.push(`  lat DOUBLE PRECISION NOT NULL, -- GCJ-02 归一化纬度`);
    lines.push(`  lng DOUBLE PRECISION NOT NULL, -- GCJ-02 归一化经度`);
    lines.push(`  geom GEOMETRY(Point, 4326),    -- PostGIS 空间索引点位`);
  }
  if (isCheckin) {
    lines.push(`  poi_id TEXT NOT NULL,`);
    lines.push(`  user_id TEXT NOT NULL,`);
    lines.push(`  client_event_id TEXT NOT NULL UNIQUE, -- 离线补传幂等键`);
  }

  lines.push(`  payload JSONB NOT NULL DEFAULT '{}'::jsonb,`);
  lines.push(`  source_tier TEXT NOT NULL CHECK (source_tier IN ('L1_CLIENT_TRACE', 'L2_THESIS_RULE', 'L3_PUBLIC_POI')),`);
  lines.push(`  confidence NUMERIC(4,3) NOT NULL CHECK (confidence > 0 AND confidence <= 1),`);
  lines.push(`  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),`);
  lines.push(`  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
  lines.push(`);`);

  if (isGeo) {
    lines.push(`CREATE INDEX IF NOT EXISTS idx_${table}_geom ON ${table} USING GIST (geom);`);
  }
  if (isCheckin) {
    lines.push(`CREATE UNIQUE INDEX IF NOT EXISTS idx_${table}_idempotency ON ${table} (client_event_id);`);
  }

  return lines.join('\n');
}

/** Synthesize the exact 4-part Minimal Context Packet for any endpoint */
export function buildMinimalContextPacket(
  endpoint: ApiEndpoint,
  dataset: RcvDataset
): MinimalContextPacket {
  const fullSpec = buildOpenApi303(dataset);
  const oaPath = (endpoint.path.startsWith('/') ? endpoint.path : `/${endpoint.path}`).replace(
    /:([a-zA-Z0-9_]+)/g,
    '{$1}'
  );
  const methodKey = endpoint.method.toLowerCase();
  const op = fullSpec.paths[oaPath]?.[methodKey];
  const grade = resolveEndpointGrade(endpoint, dataset);

  const singleOpSlice = {
    openapi: '3.0.3',
    info: { title: `Single-Op Slice: ${endpoint.method} ${oaPath}`, version: fullSpec.info.version },
    paths: {
      [oaPath]: {
        [methodKey]: op ?? { summary: endpoint.summary },
      },
    },
  };
  const part1OpenApiSliceYaml = toCleanYaml(singleOpSlice);
  const part2MinimalDdlSql = buildMinimalDdlForEndpoint(endpoint);

  const isGeo = /scenic|poi|route|checkin|footprint|map|geo/i.test(endpoint.path);
  const isWeb = Boolean(
    dataset.metadata.targetPlatform && dataset.metadata.targetPlatform !== 'wechat-miniprogram'
  );

  const part3ConstraintsPrompt = [
    `[角色与工程约束 — RCV 最小上下文契约生成协议 · 目标平台: ${dataset.metadata.targetPlatform ?? 'wechat-miniprogram'}]`,
    `1. 分层架构：严格按 Router -> Service -> Repository 三层解耦实现（Fastify + TypeScript），禁止在路由层直接拼接 SQL。`,
    `2. 契约锚定（防幻觉否定性约束）：严禁自创 OpenAPI 切片中未声明的响应字段；严禁擅改既有字段命名风格（如 snake_case ↔ camelCase 由 ACL 负责）。`,
    isGeo
      ? `3. 坐标系规范：涉及地理经纬度字段一律以国测局 GCJ-02 对齐前端地图组件，数据库参数化查询使用 PostGIS。`
      : isWeb
        ? `3. Web 协议与鉴权规范：时间字段统一 ISO-8601 UTC，严格配置 CORS 白名单与 JWT/Cookie 鉴权中间件，严禁破坏原有前端响应信封结构。`
        : `3. 数据一致性规范：时间字段统一 ISO-8601 UTC，响应结构与既有前端页面字段严格对齐。`,
    `4. 安全与容错：所有 SQL 必须参数化绑定（$1, $2...），严禁硬编码 API Key / Token；参数非法返回 HTTP 400 与 { code: 40001, message }。`,
    grade === 'C'
      ? `5. C 级硬红线：当前接口被三维可重构矩阵定级为 C 级，禁止伪造算法或模型输出，必须返回标准 501 / code=50101 优雅降级响应。`
      : `5. 幂等与溯源：所有读取自数据库的种子实体必须保留 source_tier 与 confidence 溯源审计属性。`,
  ].join('\n');

  const topKeys = Object.keys(endpoint.responseExample);
  const part4ContractAcceptanceCases: MinimalContextPacket['part4ContractAcceptanceCases'] = [
    {
      name: '正向契约验收（标准合法入参）',
      kind: 'positive',
      inputSummary: Object.entries(endpoint.requestSchema)
        .map(([k, v]) => `${k}: ${v}`)
        .join('; ') || '无额外入参',
      expectedStatus: endpoint.id === 'api-audio-stream' ? 206 : grade === 'C' ? 501 : 200,
      assertions: [
        `响应 JSON 顶层键严格包含 [${topKeys.join(', ')}] 且无未声明幻觉键`,
        `通过 OpenAPI 3.0.3 Schema 类型校验与非空断言`,
      ],
    },
    {
      name: '负向契约验收（缺失必填参数 / 非法类型）',
      kind: 'negative',
      inputSummary: '构造空对象 / 越界数值 / SQL 注入载荷字符串',
      expectedStatus: 400,
      assertions: [
        '拒绝返回未处理 500 堆栈崩溃',
        '返回规范错误契约 { code: 40001, message }',
      ],
    },
    {
      name: '属性模糊边界测试（Schemathesis 有状态探测）',
      kind: 'boundary',
      inputSummary: 'Unicode 超长字符串、并发重复 clientEventId / 缺失鉴权头',
      expectedStatus: grade === 'C' ? 501 : 200,
      assertions: [
        '响应状态码位于 OpenAPI 声明集合内',
        '写接口重复提交满足幂等语义，数据库零脏写',
      ],
    },
  ];

  const fullPromptMarkdown = [
    `# Minimal Context Packet · ${endpoint.method} ${oaPath} (Grade ${grade})`,
    ``,
    `## 1. Single-Operation OpenAPI 3.0.3 Slice`,
    '```yaml',
    part1OpenApiSliceYaml,
    '```',
    ``,
    `## 2. Minimal PostgreSQL / PostGIS DDL`,
    '```sql',
    part2MinimalDdlSql,
    '```',
    ``,
    `## 3. Architecture & Anti-Hallucination Constraints`,
    part3ConstraintsPrompt,
    ``,
    `## 4. Contract Acceptance Cases`,
    ...part4ContractAcceptanceCases.map(
      (c, i) =>
        `${i + 1}. **${c.name}** (${c.kind}) — 期望状态码 \`${c.expectedStatus}\`\n   - 输入：${c.inputSummary}\n   - 断言：${c.assertions.join('；')}`
    ),
  ].join('\n');

  const estimatedTokens = Math.ceil(fullPromptMarkdown.length / 3.4);

  return {
    apiId: endpoint.id,
    endpointLabel: `${endpoint.method} ${oaPath}`,
    grade,
    estimatedTokens,
    part1OpenApiSliceYaml,
    part2MinimalDdlSql,
    part3ConstraintsPrompt,
    part4ContractAcceptanceCases,
    fullPromptMarkdown,
  };
}

function collectLeafKeys(obj: unknown, prefix = '', out = new Set<string>()): Set<string> {
  if (!obj || typeof obj !== 'object') return out;
  if (Array.isArray(obj)) {
    if (obj.length > 0) collectLeafKeys(obj[0], `${prefix}[]`, out);
    return out;
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${k}` : k;
    out.add(path);
    if (v && typeof v === 'object') {
      collectLeafKeys(v, path, out);
    }
  }
  return out;
}

/**
 * Deterministic Gate 2 (Static Check) + Gate 3 (Contract Test) evaluator.
 * Actually inspects candidate handler code and candidate JSON response against the endpoint contract.
 */
export function runDeterministicGateCheck(
  endpoint: ApiEndpoint,
  candidateCode: string,
  candidateResponseJson: string
): DeterministicGateResult {
  const findings: GateCheckFinding[] = [];

  // Gate 2: Static Security & Architecture Checks
  if (/SELECT[\s\S]{0,80}\$\{|INSERT[\s\S]{0,80}\$\{|UPDATE[\s\S]{0,80}\$\{|DELETE[\s\S]{0,80}\$\{/i.test(candidateCode)) {
    findings.push({
      gate: 'static_check',
      severity: 'error',
      rule: 'sql-parameterization',
      message: '检测到模板字符串拼接 SQL 语句，存在 SQL 注入风险，必须改为 $1/$2 参数化查询。',
    });
  }
  if (/(?:api[_-]?key|secret|password|appsecret)\s*[:=]\s*['"][^'"]{6,}['"]/i.test(candidateCode)) {
    findings.push({
      gate: 'static_check',
      severity: 'error',
      rule: 'no-hardcoded-secret',
      message: '检测到硬编码密钥/凭证，必须通过 process.env 环境变量注入。',
    });
  }
  if (/\bany\b/.test(candidateCode)) {
    findings.push({
      gate: 'static_check',
      severity: 'warn',
      rule: 'ts-no-explicit-any',
      message: '存在 TypeScript 显式 any 类型，建议替换为严格 DTO 接口。',
    });
  }
  if (/\beval\s*\(|new\s+Function\s*\(/.test(candidateCode)) {
    findings.push({
      gate: 'static_check',
      severity: 'error',
      rule: 'no-dynamic-eval',
      message: '禁止使用 eval / new Function 动态执行代码。',
    });
  }

  // Gate 3: Contract Fidelity & Anti-Hallucination Check
  const expectedKeys = collectLeafKeys(endpoint.responseExample);
  const hallucinatedFields: string[] = [];
  const missingFields: string[] = [];
  let totalAssertions = Math.max(1, expectedKeys.size + 1);
  let passedAssertions = 0;

  try {
    const parsed = JSON.parse(candidateResponseJson);
    passedAssertions += 1; // valid JSON
    const actualKeys = collectLeafKeys(parsed);

    for (const k of expectedKeys) {
      if (actualKeys.has(k)) {
        passedAssertions += 1;
      } else {
        missingFields.push(k);
        findings.push({
          gate: 'contract_test',
          severity: 'error',
          rule: 'contract-missing-field',
          message: `响应体缺失契约必需字段: ${k}`,
        });
      }
    }

    for (const k of actualKeys) {
      if (!expectedKeys.has(k)) {
        hallucinatedFields.push(k);
        findings.push({
          gate: 'contract_test',
          severity: 'error',
          rule: 'contract-hallucinated-field',
          message: `检测到 LLM 幻觉未声明字段: ${k}（违反契约锚定约束）`,
        });
      }
    }
    totalAssertions += hallucinatedFields.length;
  } catch (err) {
    findings.push({
      gate: 'contract_test',
      severity: 'error',
      rule: 'contract-invalid-json',
      message: `候选响应体不是合法 JSON：${err instanceof Error ? err.message : '解析失败'}`,
    });
  }

  const staticErrors = findings.filter((f) => f.gate === 'static_check' && f.severity === 'error');
  const contractErrors = findings.filter((f) => f.gate === 'contract_test' && f.severity === 'error');
  const contractPassRatePct = Math.max(
    0,
    Math.min(100, Math.round((passedAssertions / totalAssertions) * 100))
  );

  return {
    staticPassed: staticErrors.length === 0,
    contractPassed: contractErrors.length === 0,
    overallPassed: staticErrors.length === 0 && contractErrors.length === 0,
    staticIssueCount: findings.filter((f) => f.gate === 'static_check').length,
    contractPassRatePct,
    hallucinatedFields,
    missingFields,
    findings,
  };
}

/** Generate a clean, layered Fastify TypeScript route + repository scaffold for any endpoint */
export function generateFastifyHandlerScaffold(endpoint: ApiEndpoint, dataset: RcvDataset): string {
  const grade = resolveEndpointGrade(endpoint, dataset);
  const oaPath = endpoint.path.startsWith('/') ? endpoint.path : `/${endpoint.path}`;
  const table = inferTableNameFromEndpoint(endpoint);
  const method = endpoint.method.toLowerCase();

  return `import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';

/**
 * Auto-scaffolded by RCV Minimal-Context Generator
 * Endpoint: ${endpoint.method} ${oaPath}
 * Grade: ${grade} | Confidence: ${endpoint.confidence} | Evidence: [${endpoint.evidenceSources.join(', ')}]
 */
export async function register_${endpoint.id.replace(/[^a-zA-Z0-9]/g, '_')}(
  app: FastifyInstance,
  db: Pool
) {
  app.${method}('${oaPath}', async (request, reply) => {
    ${
      grade === 'C'
        ? `// Hard C-Grade Guard: return contract-compliant graceful degradation stub
    return reply.code(501).send(${JSON.stringify(endpoint.responseExample, null, 2)});`
        : `const params = (request.params ?? {}) as Record<string, string>;
    const query = (request.query ?? {}) as Record<string, string>;
    const idFilter = params.poiId ?? params.bundleId ?? query.scenicId ?? null;

    // Parameterized PostgreSQL / PostGIS query (zero SQL injection)
    const { rows } = await db.query(
      idFilter
        ? 'SELECT id, name, payload, source_tier, confidence FROM ${table} WHERE id = $1 LIMIT 50'
        : 'SELECT id, name, payload, source_tier, confidence FROM ${table} ORDER BY created_at DESC LIMIT 50',
      idFilter ? [idFilter] : []
    );

    if (rows.length === 0) {
      // Fallback to verified seed baseline during incremental migration
      return reply.code(${endpoint.id === 'api-audio-stream' ? 206 : 200}).send(${JSON.stringify(endpoint.responseExample, null, 2)});
    }

    return reply.code(${endpoint.id === 'api-audio-stream' ? 206 : 200}).send({
      code: 0,
      data: rows.length === 1 && idFilter ? rows[0].payload : rows.map((r) => r.payload),
    });`
    }
  });
}
`;
}
