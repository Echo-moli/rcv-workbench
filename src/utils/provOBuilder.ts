import type { RcvDataset } from '../types/rcv';
import { evaluateMatrixItem } from './reconstructabilityModel';

/**
 * W3C PROV-O Provenance Graph Builder (JSON-LD).
 *
 * Models every reverse-engineered API contract, three-source diff item, reconstructability
 * grading decision, and seed dataset via standard W3C PROV-O triples:
 *   prov:Entity --(prov:wasGeneratedBy)--> prov:Activity --(prov:wasAssociatedWith)--> prov:Agent
 *   prov:Entity --(prov:wasDerivedFrom)--> Source Evidence Entity (code / thesis / trace)
 */

export interface ProvNode {
  '@id': string;
  '@type': string | string[];
  label: string;
  [key: string]: unknown;
}

export interface ProvODocument {
  '@context': Record<string, string>;
  '@graph': ProvNode[];
  summary: {
    projectName: string;
    generatedAt: string;
    entityCount: number;
    activityCount: number;
    agentCount: number;
    derivationLinkCount: number;
    avgConfidence: number;
  };
}

export function buildProvOGraph(dataset: RcvDataset): ProvODocument {
  const generatedAt = dataset.metadata.generatedAt || new Date().toISOString();
  const graph: ProvNode[] = [];
  let derivationLinkCount = 0;

  // 1. Agents
  const agents: ProvNode[] = [
    {
      '@id': 'rcv:agent/mini-rev-analyzer',
      '@type': ['prov:Agent', 'prov:SoftwareAgent'],
      label: 'mini-rev-analyzer (JS AST + WXML + JSON 联合静态解析引擎)',
      version: dataset.metadata.version,
    },
    {
      '@id': 'rcv:agent/llm-contract-synth',
      '@type': ['prov:Agent', 'prov:SoftwareAgent'],
      label: 'Minimal-Context Contract-Anchored LLM Synthesizer',
    },
    {
      '@id': 'rcv:agent/human-adjudicator',
      '@type': ['prov:Agent', 'prov:Person'],
      label: 'RCV 课题研究者 / 人工裁决者',
    },
  ];
  graph.push(...agents);

  // 2. Primary Source Entities (Three-Source Inputs)
  const sourceEntities: ProvNode[] = [
    {
      '@id': 'rcv:source/code',
      '@type': 'prov:Entity',
      label: `前端源码资产 (${dataset.metadata.legacyAssetsSummary.frontendFiles} files)`,
      'rcv:sourceKind': 'code',
      'rcv:fileCount': dataset.metadata.legacyAssetsSummary.frontendFiles,
    },
    {
      '@id': 'rcv:source/doc',
      '@type': 'prov:Entity',
      label: `历史设计文献/学位论文规则 (${dataset.metadata.legacyAssetsSummary.thesisChapters} chapters)`,
      'rcv:sourceKind': 'doc',
      'rcv:note': '仅提炼业务规则与数据字典，严格隔离原文段落与源码',
    },
    {
      '@id': 'rcv:source/trace',
      '@type': 'prov:Entity',
      label: `端侧运行痕迹与本地缓存 (${dataset.metadata.legacyAssetsSummary.runtimeTraces} traces)`,
      'rcv:sourceKind': 'trace',
    },
  ];
  graph.push(...sourceEntities);

  // 3. Core RCV Activities
  const activities: ProvNode[] = [
    {
      '@id': 'rcv:activity/r-static-analysis',
      '@type': 'prov:Activity',
      label: 'R1: JS AST + WXML + JSON 三元联合逆向分析',
      'prov:used': ['rcv:source/code'],
      'prov:wasAssociatedWith': 'rcv:agent/mini-rev-analyzer',
      'prov:endedAtTime': generatedAt,
    },
    {
      '@id': 'rcv:activity/r-three-source-fusion',
      '@type': 'prov:Activity',
      label: 'R2: 三源证据交叉比对与可重构性硬门控裁决',
      'prov:used': ['rcv:source/code', 'rcv:source/doc', 'rcv:source/trace'],
      'prov:wasAssociatedWith': 'rcv:agent/human-adjudicator',
      'prov:endedAtTime': generatedAt,
    },
    {
      '@id': 'rcv:activity/c-contract-synthesis',
      '@type': 'prov:Activity',
      label: 'C: 契约先行最小上下文 AI 生成与四重门控闭环',
      'prov:wasAssociatedWith': ['rcv:agent/llm-contract-synth', 'rcv:agent/human-adjudicator'],
      'prov:endedAtTime': generatedAt,
    },
  ];
  graph.push(...activities);

  // 4. API Contract Entities
  const confidences: number[] = [];
  for (const api of dataset.apiEndpoints) {
    const derivedFrom = api.evidenceSources.map((src) => `rcv:source/${src}`);
    derivationLinkCount += derivedFrom.length;
    confidences.push(api.confidence);

    graph.push({
      '@id': `rcv:entity/api/${api.id}`,
      '@type': 'prov:Entity',
      label: `${api.method} ${api.path}`,
      'rcv:entityCategory': 'api-contract',
      'rcv:summary': api.summary,
      'rcv:diffStatus': api.diffStatus,
      'rcv:confidence': api.confidence,
      'rcv:contractVerified': api.contractVerified,
      'prov:wasDerivedFrom': derivedFrom,
      'prov:wasGeneratedBy': 'rcv:activity/r-three-source-fusion',
      'prov:wasAttributedTo': api.contractVerified
        ? 'rcv:agent/human-adjudicator'
        : 'rcv:agent/mini-rev-analyzer',
    });
  }

  // 5. Reconstructability Matrix Decisions (with Hard Safety Gate audit)
  for (const item of dataset.reconstructabilityMatrix) {
    const evalRes = evaluateMatrixItem(item);
    const derivedFrom = item.apiIds.map((id) => `rcv:entity/api/${id}`);
    if (derivedFrom.length === 0) derivedFrom.push('rcv:source/doc');
    derivationLinkCount += derivedFrom.length;

    graph.push({
      '@id': `rcv:entity/decision/${item.id}`,
      '@type': 'prov:Entity',
      label: `分级裁决: ${item.featureName} → Grade ${evalRes.grade}`,
      'rcv:entityCategory': 'reconstructability-decision',
      'rcv:grade': evalRes.grade,
      'rcv:E': evalRes.E,
      'rcv:V': evalRes.V,
      'rcv:C': evalRes.C,
      'rcv:S': evalRes.S,
      'rcv:safetyGateTriggered': evalRes.safetyGateTriggered,
      'rcv:rationale': item.rationale,
      'prov:wasDerivedFrom': derivedFrom,
      'prov:wasGeneratedBy': 'rcv:activity/r-three-source-fusion',
      'prov:wasAttributedTo': 'rcv:agent/human-adjudicator',
    });
  }

  // 6. Seed Data Entities
  for (const seed of dataset.seedDataPipeline) {
    const sourceId =
      seed.provenance === '端侧残留'
        ? 'rcv:source/trace'
        : seed.provenance === '文献规则'
          ? 'rcv:source/doc'
          : 'rcv:source/public-gis';
    derivationLinkCount += 1;
    confidences.push(seed.confidence);

    graph.push({
      '@id': `rcv:entity/seed/${seed.id}`,
      '@type': 'prov:Entity',
      label: `种子数据: ${seed.entity} (${seed.tableName})`,
      'rcv:entityCategory': 'seed-dataset',
      'rcv:provenanceTier': seed.provenance,
      'rcv:recordCount': seed.recordCount,
      'rcv:confidence': seed.confidence,
      'prov:wasDerivedFrom': [sourceId],
      'prov:wasGeneratedBy': 'rcv:activity/c-contract-synthesis',
      'prov:wasAttributedTo': 'rcv:agent/human-adjudicator',
    });
  }

  const entityCount = graph.filter((n) =>
    Array.isArray(n['@type']) ? n['@type'].includes('prov:Entity') : n['@type'] === 'prov:Entity'
  ).length;
  const avgConfidence =
    confidences.length > 0
      ? Number((confidences.reduce((a, b) => a + b, 0) / confidences.length).toFixed(3))
      : 0;

  return {
    '@context': {
      prov: 'http://www.w3.org/ns/prov#',
      rcv: 'https://rcv-workbench.dev/ns#',
      xsd: 'http://www.w3.org/2001/XMLSchema#',
    },
    '@graph': graph,
    summary: {
      projectName: dataset.metadata.projectName,
      generatedAt,
      entityCount,
      activityCount: activities.length,
      agentCount: agents.length,
      derivationLinkCount,
      avgConfidence,
    },
  };
}
