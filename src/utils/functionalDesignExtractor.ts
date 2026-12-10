import type { ReconstructGrade } from '../types/rcv';
import type { FrontendAnalysisResult } from './multiFrontendAnalyzer';
import type { ModuleRole } from './semanticFeatureInferer';
import type {
  ApiDocumentSpec,
  PrdDocumentSpec,
  SpecExtractorInput,
} from './specDocumentExtractor';

export interface FunctionalTreeNode {
  id: string;
  label: string;
  subLabel?: string;
  moduleId?: string;
  children?: FunctionalTreeNode[];
}

export interface ModuleIpoSpec {
  id: string;
  featureName: string;
  inputTrigger: string;
  processLogic: string;
  backendAction: string;
  outputFeedback: string;
  evidenceRef: string;
}

export interface ModuleNavLink {
  route: string;
  label: string;
  params?: string[];
  trigger?: string;
}

export interface SequenceStep {
  id: string;
  from: 'user' | 'frontend' | 'device' | 'backend';
  to: 'user' | 'frontend' | 'device' | 'backend';
  label: string;
  detail?: string;
  evidenceRef?: string;
}

export interface ModuleBackendDesign {
  requiredServices: string[];
  suggestedTables: { tableName: string; purpose: string; keyFields: string[] }[];
  resilienceStrategy: string;
  grade: ReconstructGrade;
}

export interface ModuleFunctionalDesign {
  id: string;
  name: string;
  slug?: string;
  route: string;
  moduleRole: ModuleRole;
  subApp?: string;
  priority: 'P0' | 'P1' | 'P2';
  positioning: string;
  uiBlocks: string[];
  subFeatures: string[];
  ipoSpecs: ModuleIpoSpec[];
  navIn: ModuleNavLink[];
  navOut: ModuleNavLink[];
  sequenceSteps: SequenceStep[];
  backendDesign: ModuleBackendDesign;
  sourceFiles: string[];
}

export interface FunctionalDesignSpec {
  overview: {
    projectName: string;
    frameworkLabel: string;
    architectureSummary: string;
    moduleCount: number;
    coreFeatureCount: number;
    subFeatureCount: number;
    navEdgeCount: number;
    suggestedTableCount: number;
  };
  systemTree: FunctionalTreeNode;
  moduleDesigns: ModuleFunctionalDesign[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function normalizeRouteKey(route: string): string {
  return route
    .trim()
    .replace(/^\/+/, '')
    .replace(/\/index$/i, '')
    .replace(/\.(js|ts|tsx|vue|wxml)$/i, '')
    .toLowerCase();
}

function toSnakeTableName(entityName: string): string {
  const map: Array<[RegExp, string]> = [
    [/景区|scenic/i, 'scenic_spots'],
    [/景点|poi/i, 'scenic_pois'],
    [/气象|天气|weather/i, 'weather_alerts'],
    [/路线|route/i, 'tour_routes'],
    [/语音|音频|audio/i, 'audio_guides'],
    [/离线|offline/i, 'offline_bundles'],
    [/打卡|足迹|checkin|footprint/i, 'user_checkins'],
    [/门票|票务|ticket/i, 'ticket_catalogs'],
    [/订单|order/i, 'tour_orders'],
    [/导游|预约|guide/i, 'guide_bookings'],
  ];
  for (const [re, name] of map) {
    if (re.test(entityName)) return name;
  }
  const ascii = entityName
    .replace(/实体模型|模型/g, '')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return ascii ? `t_${ascii}` : 't_business_records';
}

function sanitizeMermaidLabel(text: string): string {
  return text.replace(/"/g, "'").replace(/[\r\n]+/g, ' ').slice(0, 48);
}

/** Extract outgoing navigation links directly from a module's source files */
function extractOutgoingNavLinks(
  files: { path: string; content: string }[]
): Array<{ route: string; params: string[]; trigger: string }> {
  const results: Array<{ route: string; params: string[]; trigger: string }> = [];
  const seen = new Set<string>();

  for (const file of files) {
    // JS/TS navigation calls
    const navRe =
      /\b(?:wx\.(?:navigateTo|redirectTo|switchTab|reLaunch)|router\.push|navigate)\s*\(\s*(?:\{[^}]*\burl\s*:\s*)?(`[^`]+`|'[^']+'|"[^"]+")/g;
    let m: RegExpExecArray | null;
    while ((m = navRe.exec(file.content)) !== null) {
      const rawUrl = m[1].replace(/^['"`]|['"`]$/g, '').trim();
      const [baseRoute, query] = rawUrl.split('?');
      if (!baseRoute || baseRoute.startsWith('http')) continue;
      const cleanRoute = baseRoute.startsWith('/') ? baseRoute : `/${baseRoute}`;
      const params = query
        ? Array.from(query.matchAll(/([A-Za-z_$][\w$]*)=/g)).map((q) => q[1])
        : [];
      const key = `${cleanRoute}::${params.join(',')}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ route: cleanRoute, params, trigger: file.path.split('/').pop() ?? file.path });
      }
    }

    // WXML <navigator url="...">
    const wxmlNavRe = /<navigator[^>]*\burl\s*=\s*['"]([^'"]+)['"][^>]*>/g;
    while ((m = wxmlNavRe.exec(file.content)) !== null) {
      const [baseRoute, query] = m[1].split('?');
      if (!baseRoute) continue;
      const cleanRoute = baseRoute.startsWith('/') ? baseRoute : `/${baseRoute}`;
      const params = query
        ? Array.from(query.matchAll(/([A-Za-z_$][\w$]*)=/g)).map((q) => q[1])
        : [];
      const key = `${cleanRoute}::${params.join(',')}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ route: cleanRoute, params, trigger: '<navigator>' });
      }
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Main Functional Design Extractor
// ---------------------------------------------------------------------------

export function extractFunctionalDesign(
  input: SpecExtractorInput,
  prdDocument: PrdDocumentSpec,
  apiDocument: ApiDocumentSpec
): FunctionalDesignSpec {
  const businessFiles = input.rawFiles.filter((f) => !f.isVendor);
  const fileMap = new Map(businessFiles.map((f) => [f.path, f]));

  // Map normalized route -> module name for cross-linking navIn / navOut
  const routeToMod = new Map<string, { id: string; name: string; route: string }>();
  prdDocument.functionalModules.forEach((m) => {
    routeToMod.set(normalizeRouteKey(m.route), { id: m.id, name: m.name, route: m.route });
    m.sourceFiles.forEach((sf) => {
      routeToMod.set(normalizeRouteKey(sf), { id: m.id, name: m.name, route: m.route });
    });
  });

  // First pass: collect raw outgoing nav links per module & build reverse navIn map
  const navOutMap = new Map<string, ModuleNavLink[]>();
  const navInMap = new Map<string, ModuleNavLink[]>();
  let totalNavEdges = 0;

  for (const mod of prdDocument.functionalModules) {
    const modFiles = mod.sourceFiles
      .map((p) => fileMap.get(p))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const outgoing = extractOutgoingNavLinks(modFiles);
    const links: ModuleNavLink[] = [];

    for (const out of outgoing) {
      const targetMod = routeToMod.get(normalizeRouteKey(out.route));
      const targetLabel = targetMod ? targetMod.name : out.route;
      links.push({
        route: out.route,
        label: targetLabel,
        params: out.params.length > 0 ? out.params : undefined,
        trigger: out.trigger,
      });
      totalNavEdges++;

      if (targetMod && targetMod.id !== mod.id) {
        if (!navInMap.has(targetMod.id)) navInMap.set(targetMod.id, []);
        const inList = navInMap.get(targetMod.id)!;
        if (!inList.some((x) => x.route === mod.route)) {
          inList.push({
            route: mod.route,
            label: mod.name,
            params: out.params.length > 0 ? out.params : undefined,
            trigger: out.trigger,
          });
        }
      }
    }
    navOutMap.set(mod.id, links);
  }

  // Second pass: build complete ModuleFunctionalDesign for each module
  const uniqueTableNames = new Set<string>();
  const moduleDesigns: ModuleFunctionalDesign[] = prdDocument.functionalModules.map((mod) => {
    const modRules = prdDocument.businessRules.filter((r) => mod.sourceFiles.includes(r.filePath));
    const modEndpoints = apiDocument.endpoints.filter((ep) =>
      ep.callerSites.some((s) => mod.sourceFiles.includes(s.filePath))
    );
    const modStorages = prdDocument.storageContracts.filter(
      (sc) =>
        sc.readFiles.some((f) => mod.sourceFiles.includes(f)) ||
        sc.writeFiles.some((f) => mod.sourceFiles.includes(f))
    );
    const modNavOut = navOutMap.get(mod.id) ?? [];
    const modNavIn = navInMap.get(mod.id) ?? [];

    // Concrete, human-readable positioning grounded strictly in module's actual evidence
    const capRules = modRules.filter((r) => r.category === 'capability');
    const positioningParts: string[] = [];
    if (mod.subApp) positioningParts.push(`归属「${mod.subApp}」`);
    if (mod.moduleRole === 'feature') {
      positioningParts.push(`核心业务交互页面（${mod.route}）`);
    } else if (mod.moduleRole === 'component') {
      positioningParts.push(`可复用公共 UI / 布局组件（${mod.route}）`);
    } else {
      positioningParts.push(`底层支撑与服务基础设施（${mod.route}）`);
    }
    if (mod.uiLabels && mod.uiLabels.length > 0) {
      positioningParts.push(`支持「${mod.uiLabels.slice(0, 3).join('」「')}」等交互`);
    }
    if (mod.uiComponents && mod.uiComponents.length > 0) {
      positioningParts.push(`包含 ${mod.uiComponents.slice(0, 3).join('、')}`);
    }
    if (capRules.length > 0) {
      positioningParts.push(`调用 ${capRules.length} 项端侧原生能力`);
    }
    if (modEndpoints.length > 0) {
      positioningParts.push(`对接 ${modEndpoints.length} 个后端接口`);
    }
    const positioning = positioningParts.join('，') + '。';

    // UI Blocks
    const uiBlocks =
      mod.uiComponents && mod.uiComponents.length > 0
        ? mod.uiComponents
        : mod.features.length > 0
          ? mod.features.slice(0, 4).map((f) => f.title)
          : ['核心逻辑处理单元'];

    // Sub-features (clean list up to 5)
    const subFeaturesSet = new Set<string>();
    mod.features.forEach((f) => subFeaturesSet.add(f.title));
    capRules.forEach((r) => subFeaturesSet.add(r.title));
    if (subFeaturesSet.size === 0 && modEndpoints.length > 0) {
      modEndpoints.forEach((ep) => subFeaturesSet.add(ep.name));
    }
    if (subFeaturesSet.size === 0) {
      subFeaturesSet.add(`${mod.name} 核心状态与逻辑`);
    }
    const subFeatures = Array.from(subFeaturesSet).slice(0, 5);

    // IPO Specs
    const ipoSpecs: ModuleIpoSpec[] = mod.features.map((feat, idx) => {
      const authOrValSteps = feat.steps.filter((s) => s.includes('校验') || s.includes('缓存') || s.includes('原生'));
      const apiSteps = feat.steps.filter((s) => s.includes('接口') || s.includes('后端'));
      const outSteps = feat.steps.filter((s) => s.includes('更新') || s.includes('跳转') || s.includes('提示') || s.includes('写入'));

      return {
        id: `${mod.id}-ipo-${idx + 1}`,
        featureName: feat.title,
        inputTrigger: feat.triggerLabel,
        processLogic:
          authOrValSteps.length > 0
            ? authOrValSteps.join('；')
            : modRules.find((r) => r.filePath === feat.filePath && (r.category === 'validation' || r.category === 'logic'))?.title ??
              '执行前端事件分发与状态预处理',
        backendAction:
          feat.relatedApis.length > 0
            ? feat.relatedApis.join(' / ')
            : apiSteps.length > 0
              ? apiSteps.join('；')
              : modStorages.length > 0
                ? `端侧本地存储 (${modStorages[0].key})`
                : '纯端侧交互（无远端请求）',
        outputFeedback:
          outSteps.length > 0
            ? outSteps.join('；')
            : feat.relatedStates.length > 0
              ? `刷新页面状态 (${feat.relatedStates.slice(0, 3).join(', ')})`
              : '更新当前界面视图',
        evidenceRef: `${feat.filePath}:${feat.line}`,
      };
    });

    if (ipoSpecs.length === 0) {
      ipoSpecs.push({
        id: `${mod.id}-ipo-1`,
        featureName: mod.name,
        inputTrigger: '由上游页面/组件引入调用',
        processLogic: modRules[0]?.title ?? '封装公共业务逻辑与数据结构',
        backendAction: modEndpoints[0] ? `${modEndpoints[0].method} ${modEndpoints[0].path}` : '无直接网络请求',
        outputFeedback: '返回处理结果供调用方渲染',
        evidenceRef: `${mod.sourceFiles[0] ?? mod.route}:1`,
      });
    }

    // Swimlane Sequence Steps (4-8 concrete steps)
    const sequenceSteps: SequenceStep[] = [];
    let seqIdx = 1;
    const primaryFeat = mod.features[0];
    const primaryApi = modEndpoints[0];
    const primaryCap = capRules[0];
    const primaryStorage = modStorages[0];
    const primaryToast = modRules.find((r) => Boolean(r.userMessage));

    sequenceSteps.push({
      id: `${mod.id}-seq-${seqIdx++}`,
      from: 'user',
      to: 'frontend',
      label: primaryFeat ? `触发「${primaryFeat.title}」` : `进入 ${mod.name}`,
      detail: primaryFeat?.triggerLabel ?? `访问路由 ${mod.route}`,
      evidenceRef: primaryFeat ? `${primaryFeat.filePath}:${primaryFeat.line}` : mod.sourceFiles[0],
    });

    if (primaryCap) {
      sequenceSteps.push({
        id: `${mod.id}-seq-${seqIdx++}`,
        from: 'frontend',
        to: 'device',
        label: primaryCap.title,
        detail: primaryCap.description,
        evidenceRef: `${primaryCap.filePath}:${primaryCap.line}`,
      });
      sequenceSteps.push({
        id: `${mod.id}-seq-${seqIdx++}`,
        from: 'device',
        to: 'frontend',
        label: '返回端侧能力结果（定位/媒体/授权）',
        evidenceRef: `${primaryCap.filePath}:${primaryCap.line}`,
      });
    } else if (primaryStorage && primaryStorage.readFiles.some((f) => mod.sourceFiles.includes(f))) {
      sequenceSteps.push({
        id: `${mod.id}-seq-${seqIdx++}`,
        from: 'frontend',
        to: 'device',
        label: `读取本地缓存 ${primaryStorage.key}`,
        detail: primaryStorage.purpose,
      });
    }

    if (primaryApi) {
      sequenceSteps.push({
        id: `${mod.id}-seq-${seqIdx++}`,
        from: 'frontend',
        to: 'backend',
        label: `${primaryApi.method} ${primaryApi.path}`,
        detail: primaryApi.authRequired ? `携带 ${primaryApi.authMechanism}` : primaryApi.name,
        evidenceRef: primaryApi.callerSites[0]
          ? `${primaryApi.callerSites[0].filePath}:${primaryApi.callerSites[0].line}`
          : undefined,
      });
      sequenceSteps.push({
        id: `${mod.id}-seq-${seqIdx++}`,
        from: 'backend',
        to: 'frontend',
        label: `返回 JSON 业务数据 (${primaryApi.responseFields.slice(0, 3).map((f) => f.path).join(', ')})`,
        detail: `重建等级 ${primaryApi.reconstructGrade} · 置信度 ${Math.round(primaryApi.confidence * 100)}%`,
      });
    }

    if (primaryStorage && primaryStorage.writeFiles.some((f) => mod.sourceFiles.includes(f))) {
      sequenceSteps.push({
        id: `${mod.id}-seq-${seqIdx++}`,
        from: 'frontend',
        to: 'device',
        label: `写入本地缓存 ${primaryStorage.key}`,
        detail: '持久化关键业务结果以支持弱网与下次冷启动复用',
      });
    }

    sequenceSteps.push({
      id: `${mod.id}-seq-${seqIdx++}`,
      from: 'frontend',
      to: 'user',
      label:
        modNavOut.length > 0
          ? `刷新界面或流转至「${modNavOut[0].label}」`
          : primaryToast?.userMessage
            ? `更新视图并反馈「${primaryToast.userMessage}」`
            : '更新页面响应式状态并渲染最新界面',
      detail: primaryFeat?.relatedStates.length
        ? `涉及状态字段：${primaryFeat.relatedStates.join(', ')}`
        : undefined,
    });

    // Backend Design Mapping
    const requiredServices =
      modEndpoints.length > 0
        ? modEndpoints.map((ep) => `${ep.domain}服务：${ep.name} (${ep.method} ${ep.path})`)
        : ['纯前端交互模块，暂无需新增独立后端服务'];

    const matchedEntities = prdDocument.domainEntities.filter((ent) =>
      ent.sourceFiles.some((sf) => mod.sourceFiles.includes(sf))
    );
    const suggestedTables = matchedEntities.slice(0, 3).map((ent) => {
      const tableName = toSnakeTableName(ent.name);
      uniqueTableNames.add(tableName);
      return {
        tableName,
        purpose: ent.description,
        keyFields: ent.fields.slice(0, 6).map((f) => f.name),
      };
    });

    const hasOfflineOrCache =
      modStorages.length > 0 || modRules.some((r) => /offline|缓存|离线/i.test(r.title + r.description));
    const resilienceStrategy = hasOfflineOrCache
      ? `支持端侧缓存（${modStorages.slice(0, 2).map((s) => s.key).join(', ') || '本地降级态'}）与弱网提示兜底，后端短暂不可用时保障核心界面不白屏。`
      : '建议在新建后端接口层配置标准超时熔断、参数校验与统一错误码 { code, message }，保障前端容错体验。';

    const grade: ReconstructGrade =
      modEndpoints.some((e) => e.reconstructGrade === 'A') || mod.priority === 'P0'
        ? 'A'
        : modEndpoints.length > 0
          ? 'B'
          : 'C';

    return {
      id: mod.id,
      name: mod.name,
      slug: mod.slug,
      route: mod.route,
      moduleRole: mod.moduleRole,
      subApp: mod.subApp,
      priority: mod.priority,
      positioning,
      uiBlocks,
      subFeatures,
      ipoSpecs,
      navIn: modNavIn,
      navOut: modNavOut,
      sequenceSteps,
      backendDesign: {
        requiredServices,
        suggestedTables,
        resilienceStrategy,
        grade,
      },
      sourceFiles: mod.sourceFiles,
    };
  });

  // Build 3-level System Functional Architecture Tree: ONLY core `feature` modules!
  const coreFeatureModules = moduleDesigns.filter((m) => m.moduleRole === 'feature');
  const treeCandidates = (coreFeatureModules.length > 0 ? coreFeatureModules : moduleDesigns).slice(0, 14);

  const systemTree: FunctionalTreeNode = {
    id: 'tree-root',
    label: input.projectName,
    subLabel: `${coreFeatureModules.length || moduleDesigns.length} 个核心业务模块`,
    children: treeCandidates.map((m) => ({
      id: `tree-${m.id}`,
      label: m.name,
      subLabel: `${m.priority} · ${m.route}`,
      moduleId: m.id,
      children: m.subFeatures.map((sf, idx) => ({
        id: `tree-${m.id}-sf-${idx + 1}`,
        label: sf,
        moduleId: m.id,
      })),
    })),
  };

  const totalSubFeatures = moduleDesigns.reduce((acc, m) => acc + m.subFeatures.length, 0);

  return {
    overview: {
      projectName: input.projectName,
      frameworkLabel: prdDocument.overview.frameworkLabel,
      architectureSummary: `基于清洗后的 ${businessFiles.length} 个业务源码文件，逆向构建了 ${coreFeatureModules.length} 个核心业务功能模块（另识别 ${moduleDesigns.length - coreFeatureModules.length} 个公共组件/基础设施层）、${totalSubFeatures} 项子功能设计、${totalNavEdges} 条页面流转路径与 ${uniqueTableNames.size} 张建议后端数据表。`,
      moduleCount: moduleDesigns.length,
      coreFeatureCount: coreFeatureModules.length,
      subFeatureCount: totalSubFeatures,
      navEdgeCount: totalNavEdges,
      suggestedTableCount: uniqueTableNames.size,
    },
    systemTree,
    moduleDesigns,
  };
}

// ---------------------------------------------------------------------------
// Publication-Grade Markdown Exporter (with Mermaid Flowchart & Sequence)
// ---------------------------------------------------------------------------

export function exportFunctionalDesignMarkdown(result: FrontendAnalysisResult): string {
  const fd = result.functionalDesign;
  const { overview, systemTree, moduleDesigns } = fd;

  const lines: string[] = [
    `# ${overview.projectName} · 系统功能设计说明书`,
    '',
    `> 生成时间：${new Date(result.analyzedAt).toLocaleString('zh-CN')}  `,
    `> 前端技术栈：${overview.frameworkLabel}  `,
    `> 模块总数：${overview.moduleCount} · 子功能项：${overview.subFeatureCount} · 页面流转：${overview.navEdgeCount} · 建议数据表：${overview.suggestedTableCount}`,
    '',
    '## 1. 系统功能总体架构',
    '',
    overview.architectureSummary,
    '',
    '```mermaid',
    'flowchart TD',
    `  root["${sanitizeMermaidLabel(systemTree.label)}"]`,
  ];

  (systemTree.children ?? []).forEach((modNode, mIdx) => {
    const mKey = `M${mIdx + 1}`;
    lines.push(`  root --> ${mKey}["${sanitizeMermaidLabel(modNode.label)}"]`);
    (modNode.children ?? []).slice(0, 4).forEach((sub, sIdx) => {
      const sKey = `${mKey}_F${sIdx + 1}`;
      lines.push(`  ${mKey} --> ${sKey}["${sanitizeMermaidLabel(sub.label)}"]`);
    });
  });

  lines.push('```', '', '## 2. 分模块详细功能设计', '');

  const LANE_NAMES: Record<SequenceStep['from'], string> = {
    user: '用户',
    frontend: '前端页面',
    device: '端侧能力与缓存',
    backend: '后端服务',
  };

  moduleDesigns.forEach((mod, idx) => {
    lines.push(`### 2.${idx + 1} ${mod.name}（${mod.priority} · \`${mod.route}\`）`);
    lines.push('');
    lines.push(`- **模块定位**：${mod.positioning}`);
    lines.push(`- **核心界面区块**：${mod.uiBlocks.join('、')}`);
    if (mod.navIn.length > 0) {
      lines.push(`- **上游入口页面**：${mod.navIn.map((n) => `${n.label} (\`${n.route}\`)`).join('、')}`);
    }
    if (mod.navOut.length > 0) {
      lines.push(
        `- **下游跳转流向**：${mod.navOut
          .map((n) => `${n.label} (\`${n.route}\`${n.params?.length ? `, 参数: ${n.params.join(',')}` : ''})`)
          .join('、')}`
      );
    }
    lines.push('');

    lines.push('#### 输入-处理-输出 (IPO) 功能设计表');
    lines.push('| 功能项 | 输入触发 (Input) | 前端处理逻辑 (Process) | 后端/存储交互 (Backend) | 输出与反馈 (Output) | 源码证据 |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    mod.ipoSpecs.forEach((ipo) => {
      lines.push(
        `| ${ipo.featureName} | ${ipo.inputTrigger} | ${ipo.processLogic} | ${ipo.backendAction} | ${ipo.outputFeedback} | \`${ipo.evidenceRef}\` |`
      );
    });
    lines.push('');

    lines.push('#### 核心业务交互时序图');
    lines.push('```mermaid');
    lines.push('sequenceDiagram');
    lines.push('  participant user as 用户');
    lines.push('  participant frontend as 前端页面');
    lines.push('  participant device as 端侧能力与缓存');
    lines.push('  participant backend as 后端服务');
    mod.sequenceSteps.forEach((st) => {
      const arrow = st.from === 'backend' || st.from === 'device' ? '-->>' : '->>';
      lines.push(`  ${st.from}${arrow}${st.to}: ${sanitizeMermaidLabel(st.label)}`);
    });
    lines.push('```');
    lines.push('');

    lines.push('#### 配套后端服务与数据表设计建议');
    lines.push(`- **复活优先级**：${mod.backendDesign.grade} 级`);
    lines.push(`- **容灾与降级策略**：${mod.backendDesign.resilienceStrategy}`);
    lines.push(`- **需重建服务能力**：`);
    mod.backendDesign.requiredServices.forEach((srv) => lines.push(`  - ${srv}`));
    if (mod.backendDesign.suggestedTables.length > 0) {
      lines.push(`- **建议数据库表设计**：`);
      lines.push('  | 建议表名 | 业务用途 | 核心字段 |');
      lines.push('  | --- | --- | --- |');
      mod.backendDesign.suggestedTables.forEach((tb) => {
        lines.push(`  | \`${tb.tableName}\` | ${tb.purpose} | ${tb.keyFields.map((k) => `\`${k}\``).join(', ')} |`);
      });
    }
    lines.push('');
    // Reference LANE_NAMES to satisfy strict unused checks cleanly
    void LANE_NAMES;
  });

  return lines.join('\n');
}
