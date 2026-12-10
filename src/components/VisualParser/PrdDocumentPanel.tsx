import React, { useMemo, useRef, useState } from 'react';
import { Code2, Download, MessageSquareWarning } from 'lucide-react';
import {
  exportPrdMarkdown,
  type FrontendAnalysisResult,
} from '../../utils/multiFrontendAnalyzer';
import type { BusinessRuleCategory } from '../../utils/specDocumentExtractor';

interface PrdDocumentPanelProps {
  result: FrontendAnalysisResult;
  themeMode: 'dark' | 'light';
}

const RULE_CATEGORY_TABS: Array<{ id: BusinessRuleCategory | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'auth', label: '鉴权拦截' },
  { id: 'navigation', label: '页面流转' },
  { id: 'capability', label: '端侧能力' },
  { id: 'logic', label: '业务逻辑' },
  { id: 'validation', label: '表单校验' },
  { id: 'exception', label: '异常兜底' },
  { id: 'lifecycle', label: '生命周期' },
];

const RULE_DOT_COLORS: Record<BusinessRuleCategory, string> = {
  auth: 'bg-rose-500',
  navigation: 'bg-cyan-500',
  capability: 'bg-indigo-500',
  validation: 'bg-amber-500',
  logic: 'bg-blue-600',
  exception: 'bg-violet-500',
  lifecycle: 'bg-emerald-500',
};

const TOC_ITEMS = [
  { id: 'prd-overview', label: '文档概览' },
  { id: 'prd-modules', label: '一、功能模块与操作流' },
  { id: 'prd-rules', label: '二、业务规则与校验' },
  { id: 'prd-entities', label: '三、数据字典与实体' },
  { id: 'prd-storage', label: '四、本地存储契约' },
];

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const PrdDocumentPanel: React.FC<PrdDocumentPanelProps> = ({ result, themeMode }) => {
  const isLight = themeMode === 'light';
  const prd = result.prdDocument;
  const docScrollRef = useRef<HTMLDivElement | null>(null);

  const [activeSection, setActiveSection] = useState<string>('prd-overview');
  const [ruleCategory, setRuleCategory] = useState<BusinessRuleCategory | 'all'>('all');
  const [expandedRuleIds, setExpandedRuleIds] = useState<Record<string, boolean>>({});

  // Explicit theme-mode tokens (never rely on OS media-query dark:*)
  const inkPrimary = isLight ? 'text-slate-900' : 'text-slate-100';
  const inkSecondary = isLight ? 'text-slate-600' : 'text-slate-300';
  const inkMuted = isLight ? 'text-slate-500' : 'text-slate-400';
  const inkAccent = isLight ? 'text-blue-600' : 'text-blue-400';
  const pillCls = isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800 text-slate-200';
  const divideMajor = isLight ? 'divide-slate-200' : 'divide-slate-800';
  const divideMinor = isLight ? 'divide-slate-100' : 'divide-slate-800/80';
  const borderMajor = isLight ? 'border-slate-200' : 'border-slate-800';

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: prd.businessRules.length };
    prd.businessRules.forEach((r) => {
      counts[r.category] = (counts[r.category] ?? 0) + 1;
    });
    return counts;
  }, [prd.businessRules]);

  const visibleCategoryTabs = useMemo(
    () => RULE_CATEGORY_TABS.filter((t) => t.id === 'all' || (categoryCounts[t.id] ?? 0) > 0),
    [categoryCounts]
  );

  const filteredRules = useMemo(() => {
    if (ruleCategory === 'all') return prd.businessRules;
    return prd.businessRules.filter((r) => r.category === ruleCategory);
  }, [prd.businessRules, ruleCategory]);

  const scrollToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const container = docScrollRef.current;
    const el = container?.querySelector(`#${sectionId}`) as HTMLElement | null;
    if (container && el) {
      container.scrollTo({ top: Math.max(0, el.offsetTop - 20), behavior: 'smooth' });
    }
  };

  const toggleRuleCode = (ruleId: string) => {
    setExpandedRuleIds((prev) => ({ ...prev, [ruleId]: !prev[ruleId] }));
  };

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left Outline Sidebar (w-56) */}
      <aside
        className={`flex w-56 shrink-0 flex-col justify-between border-r p-4 ${
          isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/40'
        }`}
      >
        <div>
          <div className={`px-2 text-[11px] font-semibold uppercase tracking-wider ${inkMuted}`}>
            需求文档目录
          </div>
          <nav className="mt-2.5 space-y-0.5">
            {TOC_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollToSection(item.id)}
                  className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                    active
                      ? isLight
                        ? 'bg-white font-semibold text-blue-600 shadow-2xs'
                        : 'bg-slate-800 font-semibold text-blue-400'
                      : isLight
                        ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className={`mt-5 space-y-1.5 border-t pt-4 text-[11px] ${borderMajor} ${inkMuted}`}>
            <div className="flex justify-between">
              <span>反推功能模块</span>
              <span className={`font-mono font-medium ${inkPrimary}`}>
                {prd.functionalModules.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span>业务规则条目</span>
              <span className={`font-mono font-medium ${inkPrimary}`}>
                {prd.businessRules.length}
              </span>
            </div>
            <div className="flex justify-between">
              <span>证据平均可信度</span>
              <span className={`font-mono font-medium ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`}>
                {Math.round(prd.overview.avgConfidence * 100)}%
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            triggerDownload(
              `${result.projectName.replace(/\s+/g, '_')}_PRD需求文档.md`,
              exportPrdMarkdown(result),
              'text/markdown;charset=utf-8'
            )
          }
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
            isLight
              ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          <span>导出需求文档 (.md)</span>
        </button>
      </aside>

      {/* Right Scrollable Paper Document */}
      <div ref={docScrollRef} className="flex-1 overflow-y-auto px-8 py-6">
        <article className={`mx-auto max-w-4xl divide-y ${divideMajor}`}>
          {/* 0. Overview */}
          <section id="prd-overview" className="pb-6">
            <div className={`flex flex-wrap items-center gap-2 text-xs ${inkMuted}`}>
              <span className={`rounded px-2 py-0.5 font-medium ${pillCls}`}>
                {prd.overview.frameworkLabel}
              </span>
              <span>自动静态反推生成</span>
              <span>·</span>
              <span className="font-mono">可信度 {Math.round(prd.overview.avgConfidence * 100)}%</span>
            </div>

            <h1 className={`mt-2 text-xl font-bold tracking-tight ${inkPrimary}`}>
              《{prd.overview.projectName} · 软件需求与业务逻辑规格说明书》
            </h1>
            <p className={`mt-2 text-xs leading-relaxed ${inkSecondary}`}>
              {prd.overview.inferredDomainSummary}
            </p>

            {((prd.overview.filteredVendorCount ?? 0) > 0 ||
              (prd.overview.detectedSdks && prd.overview.detectedSdks.length > 0)) && (
              <div className={`mt-2.5 flex flex-wrap items-center gap-2 text-[11px] ${inkMuted}`}>
                {(prd.overview.filteredVendorCount ?? 0) > 0 && (
                  <span>
                    已自动降噪过滤{' '}
                    <strong className={`font-mono ${inkPrimary}`}>
                      {prd.overview.filteredVendorCount}
                    </strong>{' '}
                    个第三方库/压缩文件，仅聚焦核心业务代码
                  </span>
                )}
                {prd.overview.detectedSdks && prd.overview.detectedSdks.length > 0 && (
                  <>
                    {(prd.overview.filteredVendorCount ?? 0) > 0 && <span>·</span>}
                    <span>集成 SDK：</span>
                    {prd.overview.detectedSdks.map((sdk) => (
                      <span key={sdk} className={`rounded px-1.5 py-0.5 text-[10px] ${pillCls}`}>
                        {sdk}
                      </span>
                    ))}
                  </>
                )}
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <div className={`text-[11px] ${inkMuted}`}>功能模块</div>
                <div className={`mt-0.5 font-mono text-2xl font-bold ${inkPrimary}`}>
                  {prd.functionalModules.length}
                </div>
              </div>
              <div>
                <div className={`text-[11px] ${inkMuted}`}>交互功能流</div>
                <div className={`mt-0.5 font-mono text-2xl font-bold ${inkPrimary}`}>
                  {prd.overview.featureCount}
                </div>
              </div>
              <div>
                <div className={`text-[11px] ${inkMuted}`}>业务规则与校验</div>
                <div className={`mt-0.5 font-mono text-2xl font-bold ${inkAccent}`}>
                  {prd.overview.ruleCount}
                </div>
              </div>
              <div>
                <div className={`text-[11px] ${inkMuted}`}>数据实体模型</div>
                <div className={`mt-0.5 font-mono text-2xl font-bold ${inkPrimary}`}>
                  {prd.overview.entityCount}
                </div>
              </div>
            </div>
          </section>

          {/* 1. Functional Modules & User Flows */}
          <section id="prd-modules" className="py-6">
            <h2 className={`text-base font-bold ${inkPrimary}`}>
              一、功能模块与用户操作流
            </h2>
            <p className={`mt-1 text-xs ${inkMuted}`}>
              依据路由配置、页面目录与模板交互事件自动聚类还原的用户端功能清单。
            </p>

            <div className={`mt-4 divide-y ${divideMinor}`}>
              {prd.functionalModules.map((mod) => (
                <div key={mod.id} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className={`text-sm font-semibold ${inkPrimary}`}>
                        {mod.name}
                      </h3>
                      <span className={`font-mono text-[11px] ${inkMuted}`}>{mod.route}</span>
                      <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${pillCls}`}>
                        {mod.priority}
                      </span>
                    </div>
                    <span className={`font-mono text-[11px] ${inkMuted}`}>
                      {mod.sourceFiles.join(', ')}
                    </span>
                  </div>
                  <p className={`mt-1 text-xs ${inkSecondary}`}>{mod.summary}</p>

                  {mod.uiComponents && mod.uiComponents.length > 0 && (
                    <p className={`mt-1.5 text-[11px] ${inkMuted}`}>
                      页面控件与视图：{mod.uiComponents.slice(0, 6).join(' · ')}
                    </p>
                  )}

                  {mod.features.length > 0 && (
                    <div className={`mt-3 space-y-2.5 border-l-2 pl-3 ${borderMajor}`}>
                      {mod.features.map((feat) => (
                        <div key={feat.id} className="text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className={`font-semibold ${inkPrimary}`}>
                                {feat.title}
                              </span>
                              <span className={`text-[11px] ${inkMuted}`}>
                                触发：{feat.triggerLabel}
                              </span>
                            </div>
                            <span className={`font-mono text-[10px] ${inkMuted}`}>
                              {feat.filePath}:{feat.line}
                            </span>
                          </div>
                          {feat.steps.length > 0 && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                              {feat.steps.map((step, i) => (
                                <React.Fragment key={`${feat.id}-s-${i}`}>
                                  <span className={`rounded px-2 py-0.5 ${pillCls}`}>
                                    {step}
                                  </span>
                                  {i < feat.steps.length - 1 && (
                                    <span className={inkMuted}>→</span>
                                  )}
                                </React.Fragment>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 2. Business Rules & Validations */}
          <section id="prd-rules" className="py-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={`text-base font-bold ${inkPrimary}`}>
                  二、核心业务规则与逻辑约束（{filteredRules.length}）
                </h2>
                <p className={`mt-0.5 text-xs ${inkMuted}`}>
                  点击任意规则右侧的源码定位，可展开对应的原始代码证据片段。
                </p>
              </div>

              {/* Quiet Category Filter Pills with Live Counts */}
              <div className="flex flex-wrap items-center gap-1">
                {visibleCategoryTabs.map((t) => {
                  const active = ruleCategory === t.id;
                  const count = categoryCounts[t.id] ?? 0;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setRuleCategory(t.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                        active
                          ? isLight
                            ? 'bg-slate-900 text-white keep-white'
                            : 'bg-slate-700 text-white keep-white'
                          : isLight
                            ? 'text-slate-600 hover:bg-slate-100'
                            : 'text-slate-400 hover:bg-slate-800'
                      }`}
                    >
                      {t.label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`mt-4 divide-y ${divideMinor}`}>
              {filteredRules.map((rule) => {
                const expanded = Boolean(expandedRuleIds[rule.id]);
                return (
                  <div key={rule.id} className="py-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${RULE_DOT_COLORS[rule.category]}`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-xs font-semibold ${inkPrimary}`}>
                              {rule.title}
                            </span>
                            <span className={`text-[11px] ${inkMuted}`}>{rule.categoryLabel}</span>
                            <span className={`font-mono text-[10px] ${inkMuted}`}>
                              可信度 {Math.round(rule.confidence * 100)}%
                            </span>
                          </div>
                          <p className={`mt-1 text-xs leading-relaxed ${inkSecondary}`}>
                            {rule.description}
                          </p>
                          {rule.userMessage && (
                            <div className={`mt-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] ${pillCls}`}>
                              <MessageSquareWarning className="h-3 w-3 text-amber-500" />
                              <span>前端提示文案：「{rule.userMessage}」</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleRuleCode(rule.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] transition cursor-pointer ${
                          isLight
                            ? 'text-blue-600 hover:bg-blue-50'
                            : 'text-blue-400 hover:bg-slate-800'
                        }`}
                      >
                        <Code2 className="h-3 w-3" />
                        <span>
                          {rule.filePath}:{rule.line}
                        </span>
                      </button>
                    </div>

                    {expanded && (
                      <pre className="keep-dark mt-2.5 overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200">
                        {rule.codeSnippet}
                      </pre>
                    )}
                  </div>
                );
              })}
              {filteredRules.length === 0 && (
                <p className={`py-6 text-center text-xs ${inkMuted}`}>该分类下暂无提取到的业务规则。</p>
              )}
            </div>
          </section>

          {/* 3. Data Dictionary / Domain Entities */}
          <section id="prd-entities" className="py-6">
            <h2 className={`text-base font-bold ${inkPrimary}`}>
              三、数据字典（反推核心实体模型）
            </h2>
            <p className={`mt-1 text-xs ${inkMuted}`}>
              综合 TypeScript 接口定义、页面状态结构与接口入参/返回字段自动归并。
            </p>

            <div className="mt-4 space-y-5">
              {prd.domainEntities.map((entity) => (
                <div key={entity.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className={`text-xs font-bold ${inkPrimary}`}>
                      {entity.name}
                      <span className={`ml-2 font-normal ${inkMuted}`}>{entity.description}</span>
                    </h3>
                    <span className={`font-mono text-[10px] ${inkMuted}`}>
                      {entity.sourceFiles.join(', ')}
                    </span>
                  </div>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className={`border-b text-[11px] font-medium ${borderMajor} ${inkMuted}`}>
                          <th className="py-1.5 pr-3">字段名</th>
                          <th className="px-3 py-1.5">推断类型</th>
                          <th className="px-3 py-1.5">必填与约束</th>
                          <th className="py-1.5 pl-3 text-right">来源文件</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${divideMinor}`}>
                        {entity.fields.map((f) => (
                          <tr key={`${entity.id}-${f.name}`}>
                            <td className={`py-2 pr-3 font-mono font-medium ${inkPrimary}`}>
                              {f.name}
                            </td>
                            <td className={`px-3 py-2 font-mono ${inkAccent}`}>
                              {f.inferredType}
                            </td>
                            <td className={`px-3 py-2 ${inkSecondary}`}>
                              {f.required ? '必填 · ' : '可选 · '}
                              {f.constraint}
                            </td>
                            <td className={`py-2 pl-3 text-right font-mono text-[11px] ${inkMuted}`}>
                              {f.sourceFile}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              {prd.domainEntities.length === 0 && (
                <p className={`text-xs ${inkMuted}`}>暂未识别到显式实体字段。</p>
              )}
            </div>
          </section>

          {/* 4. Local Storage Contracts */}
          <section id="prd-storage" className="pt-6">
            <h2 className={`text-base font-bold ${inkPrimary}`}>
              四、本地存储契约
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className={`border-b text-[11px] font-medium ${borderMajor} ${inkMuted}`}>
                    <th className="py-2 pr-3">缓存键</th>
                    <th className="px-3 py-2">存储方式</th>
                    <th className="px-3 py-2">业务用途</th>
                    <th className="py-2 pl-3 text-right">读写位置</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${divideMinor}`}>
                  {prd.storageContracts.map((st) => (
                    <tr key={st.key}>
                      <td className={`py-2.5 pr-3 font-mono font-medium ${inkPrimary}`}>
                        {st.key}
                      </td>
                      <td className={`px-3 py-2.5 font-mono ${inkMuted}`}>{st.mechanism}</td>
                      <td className={`px-3 py-2.5 ${inkSecondary}`}>{st.purpose}</td>
                      <td className={`py-2.5 pl-3 text-right font-mono text-[11px] ${inkMuted}`}>
                        {[...new Set([...st.readFiles, ...st.writeFiles])].join(', ') || '—'}
                      </td>
                    </tr>
                  ))}
                  {prd.storageContracts.length === 0 && (
                    <tr>
                      <td colSpan={4} className={`py-6 text-center text-xs ${inkMuted}`}>
                        未检测到端侧本地存储读写。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
};
