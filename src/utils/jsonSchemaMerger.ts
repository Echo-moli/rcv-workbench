/**
 * Incremental Multi-Sample JSON Schema Merger (genson-js style, OpenAPI 3.0.3 compatible).
 *
 * Merges multiple end-side JSON trace / storage / screenshot response samples into a unified
 * OpenAPI 3.0.3 schema:
 *  - Keys appearing in ALL object samples -> `required`
 *  - Keys appearing in SOME object samples -> optional (annotated with presence ratio)
 *  - Mixed null + T -> `nullable: true`
 *  - Mixed integer + number -> `number`
 *  - Distinct incompatible types -> `oneOf`
 *  - Collects enum candidates for low-cardinality string fields & concrete `example` values
 *  - Cross-checks merged fields against AST-extracted response field paths
 */

export interface OpenApiSchemaNode {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  nullable?: boolean;
  properties?: Record<string, OpenApiSchemaNode>;
  required?: string[];
  items?: OpenApiSchemaNode;
  oneOf?: OpenApiSchemaNode[];
  enum?: unknown[];
  example?: unknown;
  'x-presence-ratio'?: number;
  'x-sample-count'?: number;
}

export interface FieldEvidenceSummary {
  path: string;
  inferredType: string;
  required: boolean;
  nullable: boolean;
  presenceRatio: number;
  sampleValues: unknown[];
  astMatched?: boolean;
  diffStatus?: 'aligned' | 'trace_only' | 'code_only';
}

export interface SchemaMergeReport {
  sampleCount: number;
  schema: OpenApiSchemaNode;
  fields: FieldEvidenceSummary[];
  alignedCount: number;
  traceOnlyCount: number;
  codeOnlyCount: number;
  typeCertaintyRatio: number;
}

type PrimitiveKind = 'null' | 'boolean' | 'integer' | 'number' | 'string' | 'array' | 'object';

function classifyValue(value: unknown): PrimitiveKind {
  if (value === null || value === undefined) return 'null';
  if (Array.isArray(value)) return 'array';
  const t = typeof value;
  if (t === 'boolean') return 'boolean';
  if (t === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  if (t === 'string') return 'string';
  if (t === 'object') return 'object';
  return 'string';
}

interface InternalStats {
  total: number;
  nullCount: number;
  kinds: Set<Exclude<PrimitiveKind, 'null'>>;
  primitives: unknown[];
  arrayItems: unknown[];
  objectSamples: Record<string, unknown>[];
}

function mergeValuesToSchema(values: unknown[], depth = 0): OpenApiSchemaNode {
  if (values.length === 0 || depth > 8) {
    return { type: 'object' };
  }

  const stats: InternalStats = {
    total: values.length,
    nullCount: 0,
    kinds: new Set(),
    primitives: [],
    arrayItems: [],
    objectSamples: [],
  };

  for (const v of values) {
    const k = classifyValue(v);
    if (k === 'null') {
      stats.nullCount += 1;
    } else if (k === 'array') {
      stats.kinds.add('array');
      for (const el of v as unknown[]) {
        stats.arrayItems.push(el);
      }
    } else if (k === 'object') {
      stats.kinds.add('object');
      stats.objectSamples.push(v as Record<string, unknown>);
    } else {
      stats.kinds.add(k);
      stats.primitives.push(v);
    }
  }

  // Promote integer + number -> number
  if (stats.kinds.has('integer') && stats.kinds.has('number')) {
    stats.kinds.delete('integer');
  }

  const nullable = stats.nullCount > 0;
  const kindList = Array.from(stats.kinds);

  if (kindList.length === 0) {
    return { type: 'string', nullable: true, example: null };
  }

  const buildSingleKind = (kind: Exclude<PrimitiveKind, 'null'>): OpenApiSchemaNode => {
    if (kind === 'object') {
      const keyBuckets = new Map<string, unknown[]>();
      const objCount = stats.objectSamples.length;
      for (const obj of stats.objectSamples) {
        for (const [k, val] of Object.entries(obj)) {
          const arr = keyBuckets.get(k) ?? [];
          arr.push(val);
          keyBuckets.set(k, arr);
        }
      }
      const properties: Record<string, OpenApiSchemaNode> = {};
      const required: string[] = [];
      for (const [k, bucket] of keyBuckets.entries()) {
        const sub = mergeValuesToSchema(bucket, depth + 1);
        const ratio = objCount > 0 ? Number((bucket.length / objCount).toFixed(2)) : 1;
        sub['x-presence-ratio'] = ratio;
        sub['x-sample-count'] = bucket.length;
        properties[k] = sub;
        if (bucket.length === objCount && objCount > 0) {
          required.push(k);
        }
      }
      const node: OpenApiSchemaNode = {
        type: 'object',
        properties,
      };
      if (required.length > 0) node.required = required.sort();
      return node;
    }

    if (kind === 'array') {
      const itemsSchema =
        stats.arrayItems.length > 0
          ? mergeValuesToSchema(stats.arrayItems, depth + 1)
          : ({ type: 'object' } as OpenApiSchemaNode);
      return {
        type: 'array',
        items: itemsSchema,
      };
    }

    const matching = stats.primitives.filter((p) => {
      const c = classifyValue(p);
      return c === kind || (kind === 'number' && c === 'integer');
    });
    const uniqueVals = Array.from(new Set(matching));
    const node: OpenApiSchemaNode = {
      type: kind,
      example: matching[0],
    };
    if (
      kind === 'string' &&
      stats.total >= 2 &&
      uniqueVals.length >= 2 &&
      uniqueVals.length <= 6 &&
      uniqueVals.every((u) => typeof u === 'string' && u.length <= 32)
    ) {
      node.enum = uniqueVals;
    }
    return node;
  };

  if (kindList.length === 1) {
    const node = buildSingleKind(kindList[0]);
    if (nullable) node.nullable = true;
    return node;
  }

  const oneOf = kindList.map((k) => buildSingleKind(k));
  return nullable ? { oneOf, nullable: true } : { oneOf };
}

function describeSchemaType(node: OpenApiSchemaNode): string {
  if (node.oneOf) {
    const joined = node.oneOf.map((n) => describeSchemaType(n)).join(' | ');
    return node.nullable ? `${joined} | null` : joined;
  }
  if (node.type === 'array') {
    const itemDesc = node.items ? describeSchemaType(node.items) : 'unknown';
    return node.nullable ? `array<${itemDesc}> | null` : `array<${itemDesc}>`;
  }
  const base = node.type ?? 'unknown';
  return node.nullable ? `${base} | null` : base;
}

function flattenSchemaFields(
  node: OpenApiSchemaNode,
  prefix = '',
  parentRequired = new Set<string>(),
  out: FieldEvidenceSummary[] = []
): FieldEvidenceSummary[] {
  if (node.type === 'object' && node.properties) {
    const reqSet = new Set(node.required ?? []);
    for (const [key, prop] of Object.entries(node.properties)) {
      const fieldPath = prefix ? `${prefix}.${key}` : key;
      const sampleValues: unknown[] = [];
      if (prop.enum) {
        sampleValues.push(...prop.enum.slice(0, 4));
      } else if (prop.example !== undefined) {
        sampleValues.push(prop.example);
      }

      out.push({
        path: fieldPath,
        inferredType: describeSchemaType(prop),
        required: reqSet.has(key),
        nullable: Boolean(prop.nullable),
        presenceRatio: prop['x-presence-ratio'] ?? 1,
        sampleValues,
      });

      if (prop.type === 'object' && prop.properties) {
        flattenSchemaFields(prop, fieldPath, new Set(prop.required ?? []), out);
      } else if (prop.type === 'array' && prop.items?.type === 'object' && prop.items.properties) {
        flattenSchemaFields(prop.items, `${fieldPath}[]`, new Set(prop.items.required ?? []), out);
      }
    }
  } else if (node.type === 'array' && node.items?.type === 'object') {
    flattenSchemaFields(node.items, prefix ? `${prefix}[]` : '[]', parentRequired, out);
  }
  return out;
}

/**
 * Merge multiple JSON samples into an OpenAPI 3.0.3 Schema and cross-check
 * with optional AST-extracted field names/paths.
 */
export function mergeJsonSamplesToSchema(
  samples: unknown[],
  astResponseFields: string[] = []
): SchemaMergeReport {
  const validSamples = samples.filter((s) => s !== undefined);
  const schema = validSamples.length > 0 ? mergeValuesToSchema(validSamples) : { type: 'object' as const };
  const fields = flattenSchemaFields(schema);

  const normalizedAst = new Set(
    astResponseFields
      .map((f) => f.trim().replace(/^res\.data\.?/, '').replace(/^data\.?/, ''))
      .filter(Boolean)
  );
  const matchedAstKeys = new Set<string>();

  let alignedCount = 0;
  let traceOnlyCount = 0;

  for (const field of fields) {
    const leafName = field.path.split('.').pop()?.replace(/\[\]$/, '') ?? field.path;
    const strippedDataPath = field.path.replace(/^data\.?/, '').replace(/\[\]/g, '');
    const isMatched =
      normalizedAst.size === 0
        ? false
        : normalizedAst.has(field.path) ||
          normalizedAst.has(strippedDataPath) ||
          normalizedAst.has(leafName);

    if (isMatched) {
      field.astMatched = true;
      field.diffStatus = 'aligned';
      alignedCount += 1;
      matchedAstKeys.add(leafName);
      matchedAstKeys.add(strippedDataPath);
      matchedAstKeys.add(field.path);
    } else if (normalizedAst.size > 0) {
      field.astMatched = false;
      field.diffStatus = 'trace_only';
      traceOnlyCount += 1;
    }
  }

  let codeOnlyCount = 0;
  for (const astField of normalizedAst) {
    const leaf = astField.split('.').pop() ?? astField;
    if (!matchedAstKeys.has(astField) && !matchedAstKeys.has(leaf)) {
      codeOnlyCount += 1;
      fields.push({
        path: astField,
        inferredType: 'unresolved (AST only)',
        required: false,
        nullable: false,
        presenceRatio: 0,
        sampleValues: [],
        astMatched: true,
        diffStatus: 'code_only',
      });
    }
  }

  const typedFields = fields.filter((f) => !f.inferredType.includes('unresolved'));
  const typeCertaintyRatio =
    fields.length > 0 ? Number((typedFields.length / fields.length).toFixed(3)) : 0;

  return {
    sampleCount: validSamples.length,
    schema,
    fields,
    alignedCount,
    traceOnlyCount,
    codeOnlyCount,
    typeCertaintyRatio,
  };
}

/** Parse either a JSON array of samples OR newline/separator-delimited JSON objects */
export function parseMultiSampleJsonInput(raw: string): { samples: unknown[]; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { samples: [], error: '请先输入至少 1 份 JSON 样本（支持 JSON 数组或以 --- 分隔的多份 JSON）。' };
  }

  // Try whole JSON first
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return { samples: parsed };
    }
    return { samples: [parsed] };
  } catch {
    // Fallback: split by --- delimiter
    const chunks = trimmed
      .split(/\n-{3,}\n/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (chunks.length > 1) {
      const results: unknown[] = [];
      for (let i = 0; i < chunks.length; i += 1) {
        try {
          results.push(JSON.parse(chunks[i]));
        } catch (err) {
          return {
            samples: [],
            error: `第 ${i + 1} 份样本 JSON 语法错误：${err instanceof Error ? err.message : '解析失败'}`,
          };
        }
      }
      return { samples: results };
    }
    return {
      samples: [],
      error: 'JSON 解析失败：请传入合法的 JSON 数组 [...] 或用 --- 分隔的多份 JSON 对象。',
    };
  }
}
