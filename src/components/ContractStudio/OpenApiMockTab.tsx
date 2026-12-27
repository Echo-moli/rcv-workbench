import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileCode2,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import { exportApiDocMarkdown } from '../../utils/multiFrontendAnalyzer';
import {
  buildOpenApi303,
  diffOpenApiBreaking,
  generateAclArtifacts,
  lintOpenApiSpec,
  simulatePrismGateway,
  toCleanYaml,
  type CanaryRouteMode,
  type PrismMode,
  type PrismSimulationResult,
} from '../../utils/openApiGovernance';
import type { ApiEndpoint } from '../../types/rcv';

const METHOD_BADGE: Record<ApiEndpoint['method'], string> = {
  GET: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  POST: 'text-blue-600 bg-blue-50 border-blue-200',
  PUT: 'text-amber-600 bg-amber-50 border-amber-200',
  DELETE: 'text-rose-600 bg-rose-50 border-rose-200',
};

const METHOD_BADGE_DARK: Record<ApiEndpoint['method'], string> = {
  GET: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
  POST: 'text-blue-300 bg-blue-500/10 border-blue-500/30',
  PUT: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
  DELETE: 'text-rose-300 bg-rose-500/10 border-rose-500/30',
};

function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const OpenApiMockTab: React.FC = () => {
  const { dataset, selectedApiId, selectApi, setSystemResurrected, themeMode, analysisResult } =
    useWorkbench();
  const isLight = themeMode === 'light';

  const [isSending, setIsSending] = useState(false);
  const [prismMode, setPrismMode] = useState<PrismMode>('mock');
  const [canaryModes, setCanaryModes] = useState<Record<string, CanaryRouteMode>>({});
  const [lastRun, setLastRun] = useState<{ apiId: string; result: PrismSimulationResult; timestamp: string } | null>(null);
  const [showAdapter, setShowAdapter] = useState(false);
  const [showGovernance, setShowGovernance] = useState(false);
  const [simulateBreakingMutation, setSimulateBreakingMutation] = useState(false);
  const sendTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (sendTimerRef.current !== null) window.clearTimeout(sendTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setLastRun(null);
    setShowAdapter(false);
    if (dataset.apiEndpoints.length > 0) {
      const exists = dataset.apiEndpoints.some((a) => a.id === selectedApiId);
      if (!exists) {
        selectApi(dataset.apiEndpoints[0].id);
      }
    }
  }, [dataset.metadata.projectName, dataset.apiEndpoints]);

  const activeApi: ApiEndpoint | null = useMemo(
    () => dataset.apiEndpoints.find((a) => a.id === selectedApiId) ?? dataset.apiEndpoints[0] ?? null,
    [dataset.apiEndpoints, selectedApiId]
  );

  const openApiDoc = useMemo(() => buildOpenApi303(dataset), [dataset]);
  const openApiYaml = useMemo(() => toCleanYaml(openApiDoc), [openApiDoc]);
  const lintReport = useMemo(() => lintOpenApiSpec(openApiDoc), [openApiDoc]);
  const aclBundle = useMemo(() => generateAclArtifacts(dataset), [dataset]);

  // Demonstrate live oasdiff breaking-change detection (baseline vs optional breaking mutation)
  const breakingDiff = useMemo(() => {
    if (!simulateBreakingMutation) {
      return diffOpenApiBreaking(openApiDoc, openApiDoc);
    }
    const mutated = JSON.parse(JSON.stringify(openApiDoc)) as typeof openApiDoc;
    const firstPath = Object.keys(mutated.paths)[0];
    if (firstPath) {
      const firstMethod = Object.keys(mutated.paths[firstPath])[0];
      const op = mutated.paths[firstPath][firstMethod];
      if (op) {
        op.parameters = [
          ...(op.parameters ?? []),
          {
            name: 'mandatoryApiKey',
            in: 'query',
            required: true,
            description: 'Simulated breaking required param',
            schema: { type: 'string' },
          },
        ];
        const okKey = Object.keys(op.responses).find((c) => c.startsWith('2'));
        const props = okKey
          ? (op.responses[okKey]?.content?.['application/json']?.schema?.properties as Record<string, unknown> | undefined)
          : undefined;
        if (props) {
          const dropKey = Object.keys(props)[0];
          if (dropKey) delete props[dropKey];
        }
      }
    }
    return diffOpenApiBreaking(openApiDoc, mutated);
  }, [openApiDoc, simulateBreakingMutation]);

  const activeCanary: CanaryRouteMode = activeApi
    ? canaryModes[activeApi.id] ?? (activeApi.contractVerified ? 'ADAPTED_V1' : 'MOCK')
    : 'MOCK';

  const activeRun = lastRun && activeApi && lastRun.apiId === activeApi.id ? lastRun : null;

  const isWebPlatform = Boolean(
    dataset.metadata.targetPlatform && dataset.metadata.targetPlatform !== 'wechat-miniprogram'
  );

  const handleSendTest = () => {
    if (!activeApi || isSending) return;
    setIsSending(true);
    setSystemResurrected(true);

    if (sendTimerRef.current !== null) window.clearTimeout(sendTimerRef.current);
    sendTimerRef.current = window.setTimeout(() => {
      sendTimerRef.current = null;
      const result = simulatePrismGateway(activeApi, prismMode, activeCanary, isWebPlatform);
      setLastRun({
        apiId: activeApi.id,
        result,
        timestamp: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
      });
      setIsSending(false);
    }, 240);
  };

  const handleExportApiDoc = () => {
    if (!analysisResult) return;
    const md = exportApiDocMarkdown(analysisResult);
    downloadText(`${analysisResult.projectName || 'api-spec'}-接口文档.md`, md, 'text/markdown;charset=utf-8');
  };

  if (dataset.apiEndpoints.length === 0) {
    return (
      <div
        className={`flex h-[calc(100vh-145px)] flex-col items-center justify-center rounded-2xl border p-8 text-center ${
          isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <p className="text-sm font-medium text-slate-700">当前工程未检测到后端 API 调用</p>
        <p className="mt-1 text-xs text-slate-400">
          可在第 1 步上传包含请求逻辑的前端源码，或切换到示例工程体验。
        </p>
      </div>
    );
  }

  return (
    <div className="grid h-[calc(100vh-145px)] grid-cols-1 gap-4 lg:grid-cols-[310px_1fr]">
      {/* Left: API List + Contract Governance Summary */}
      <aside
        className={`flex flex-col overflow-hidden rounded-2xl border ${
          isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between border-b px-4 py-3 text-xs font-medium ${
            isLight ? 'border-slate-200 text-slate-500' : 'border-slate-800 text-slate-400'
          }`}
        >
          <span>待复活接口</span>
          <span className="font-mono">{dataset.apiEndpoints.length}</span>
        </div>

        {/* Spectral & oasdiff Quick Status */}
        <button
          type="button"
          onClick={() => setShowGovernance((v) => !v)}
          className={`flex items-center justify-between border-b px-4 py-2.5 text-left text-[11px] transition ${
            isLight
              ? 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100/70'
              : 'border-slate-800 bg-slate-950/50 text-slate-300 hover:bg-slate-800/50'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Spectral 评分 {lintReport.score}/100
          </span>
          <span className="text-blue-600">{showGovernance ? '收起治理' : '契约治理'}</span>
        </button>

        <div
          className={`flex-1 overflow-y-auto divide-y ${
            isLight ? 'divide-slate-100' : 'divide-slate-800'
          }`}
        >
          {dataset.apiEndpoints.map((api) => {
            const active = activeApi?.id === api.id;
            const modeTag = canaryModes[api.id] ?? (api.contractVerified ? 'ADAPTED_V1' : 'MOCK');
            return (
              <button
                key={api.id}
                type="button"
                onClick={() => selectApi(api.id)}
                className={`w-full px-4 py-3 text-left transition ${
                  active
                    ? isLight
                      ? 'bg-blue-50/70'
                      : 'bg-slate-800/80'
                    : isLight
                      ? 'hover:bg-slate-50'
                      : 'hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        isLight ? METHOD_BADGE[api.method] : METHOD_BADGE_DARK[api.method]
                      }`}
                    >
                      {api.method}
                    </span>
                    <span
                      className={`truncate text-xs font-medium ${
                        active
                          ? isLight
                            ? 'text-blue-700'
                            : 'text-white'
                          : isLight
                            ? 'text-slate-800'
                            : 'text-slate-200'
                      }`}
                    >
                      {api.summary}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[9px] text-slate-400">{modeTag}</span>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-slate-400">{api.path}</div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right: Single Flat Card with Prism Dual-Mode, Governance & ACL */}
      {activeApi && (
        <div
          className={`overflow-y-auto rounded-2xl border p-6 ${
            isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
          }`}
        >
          {/* Optional Collapsible Contract Governance Drawer (OpenAPI 3.0.3 + Spectral + oasdiff) */}
          {showGovernance && (
            <div
              className={`mb-5 rounded-xl border p-4 text-xs ${
                isLight ? 'border-blue-200 bg-blue-50/40' : 'border-blue-500/30 bg-slate-950/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    OpenAPI 3.0.3 确定性契约治理（Spectral 校验 + oasdiff 破坏性变更拦截）
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    Spectral 得分 {lintReport.score}/100（错误 {lintReport.errorCount} · 警告 {lintReport.warnCount}） · oasdiff 破坏性变更 {breakingDiff.breakingCount} 项
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSimulateBreakingMutation((v) => !v)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      simulateBreakingMutation
                        ? 'border-rose-400 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : isLight
                          ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          : 'border-slate-700 bg-slate-800 text-slate-300'
                    }`}
                  >
                    {simulateBreakingMutation ? '恢复无损基线' : '模拟破坏性字段修改'}
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadText('openapi-3.0.3.yaml', openApiYaml, 'text/yaml;charset=utf-8')}
                    className="keep-white inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                  >
                    <Download className="h-3 w-3" />
                    下载 OpenAPI 3.0.3 (.yaml)
                  </button>
                </div>
              </div>

              {breakingDiff.changes.length > 0 ? (
                <div className="mt-3 space-y-1.5">
                  {breakingDiff.changes.map((c, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 rounded-lg border border-rose-300/60 bg-rose-50 px-3 py-1.5 text-[11px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span className="font-mono font-semibold">[{c.code}]</span>
                      <span>{c.detail}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  oasdiff 门控通过：与基线 OpenAPI 3.0.3 相比无任何破坏性变更。
                </div>
              )}
            </div>
          )}

          <div className={`divide-y ${isLight ? 'divide-slate-200' : 'divide-slate-800'}`}>
            {/* Section 1: Title, Prism Dual-Mode & Primary Blue Action */}
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5">
              <div>
                <h3
                  className={`text-base font-semibold ${
                    isLight ? 'text-slate-900' : 'text-slate-100'
                  }`}
                >
                  {activeApi.summary}
                </h3>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                      isLight ? METHOD_BADGE[activeApi.method] : METHOD_BADGE_DARK[activeApi.method]
                    }`}
                  >
                    {activeApi.method}
                  </span>
                  <span>{activeApi.path}</span>
                  <span>· 置信度 {Math.round(activeApi.confidence * 100)}%</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Prism Dual-Mode Switcher */}
                <div
                  className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                    isLight ? 'border-slate-200 bg-slate-100' : 'border-slate-700 bg-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setPrismMode('mock')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      prismMode === 'mock'
                        ? isLight
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'keep-white bg-slate-700 text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Prism Mock
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrismMode('proxy')}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      prismMode === 'proxy'
                        ? isLight
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'keep-white bg-slate-700 text-white'
                        : 'text-slate-500'
                    }`}
                  >
                    Prism Proxy (501绞杀)
                  </button>
                </div>

                {analysisResult && (
                  <button
                    type="button"
                    onClick={handleExportApiDoc}
                    className={`inline-flex items-center gap-1 text-xs font-medium transition ${
                      isLight
                        ? 'text-slate-500 hover:text-slate-800'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    导出文档 (.md)
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSendTest}
                  disabled={isSending}
                  className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {isSending ? '请求中...' : '发送测试请求'}
                </button>
              </div>
            </div>

            {/* Section 2: Clean Parameter Rows */}
            <div className="py-5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">请求参数</span>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-slate-400">ACL 灰度切流状态：</span>
                  {(['MOCK', 'ADAPTED_V1', 'CANARY_V2'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCanaryModes((prev) => ({ ...prev, [activeApi.id]: m }))}
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] transition ${
                        activeCanary === m
                          ? 'border-blue-500 bg-blue-500/15 font-semibold text-blue-700 dark:text-blue-300'
                          : isLight
                            ? 'border-slate-200 text-slate-500 hover:bg-slate-50'
                            : 'border-slate-700 text-slate-400 hover:bg-slate-800'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div
                className={`divide-y rounded-xl border ${
                  isLight
                    ? 'divide-slate-100 border-slate-200 bg-slate-50/50'
                    : 'divide-slate-800 border-slate-800 bg-slate-950/40'
                }`}
              >
                {Object.entries(activeApi.requestSchema).map(([field, desc]) => (
                  <div
                    key={field}
                    className="flex items-center justify-between gap-4 px-3.5 py-2 text-xs"
                  >
                    <span
                      className={`font-mono font-medium ${
                        isLight ? 'text-slate-800' : 'text-slate-200'
                      }`}
                    >
                      {field}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">{desc}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Simulated Response Body & Prism Trace */}
            <div className="py-5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">模拟返回结果</span>
                {activeRun ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    HTTP {activeRun.result.finalStatus} · {activeRun.result.latencyMs}ms ·{' '}
                    {activeRun.result.fellBackToMock
                      ? '上游 501 → Prism 自动回落 Mock'
                      : `${activeRun.result.mode.toUpperCase()} (${activeRun.result.canaryMode}) · 原前端 0 行改动`}
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">
                    点击右上角「发送测试请求」验证 Prism 双模与零改动拦截响应
                  </span>
                )}
              </div>

              <div className="keep-dark rounded-xl bg-slate-950 p-4">
                <pre className="max-h-56 overflow-auto font-mono text-xs leading-relaxed text-slate-200">
                  {JSON.stringify(
                    activeRun ? activeRun.result.payload : activeApi.responseExample,
                    null,
                    2
                  )}
                </pre>
              </div>
              {activeRun && activeRun.result.aclMappingsApplied.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {activeRun.result.aclMappingsApplied.map((line, i) => (
                    <span
                      key={i}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                        isLight
                          ? 'border-slate-200 bg-slate-50 text-slate-600'
                          : 'border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      {line}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Section 4: Collapsible ACL Config & Fastify Middleware Export */}
            <div className="pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdapter((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition hover:text-slate-800"
                >
                  <span>查看防腐适配层 (ACL) 与灰度配置</span>
                  {showAdapter ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadText('field-mapping.yaml', aclBundle.fieldMappingYaml, 'text/yaml')}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    <FileCode2 className="h-3 w-3" />
                    field-mapping.yaml
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadText('legacy-acl-middleware.ts', aclBundle.fastifyMiddlewareTs)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                  >
                    <Download className="h-3 w-3" />
                    Fastify ACL 中间件 (.ts)
                  </button>
                </div>
              </div>

              {showAdapter && (
                <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="keep-dark rounded-xl bg-slate-950 p-3.5">
                    <div className="mb-1.5 font-mono text-[10px] text-slate-400">
                      error-code-map.yaml &amp; canary-routes.yaml
                    </div>
                    <pre className="max-h-44 overflow-auto font-mono text-[11px] text-slate-200">
                      {aclBundle.errorCodeMapYaml}
                    </pre>
                  </div>
                  <div className="keep-dark rounded-xl bg-slate-950 p-3.5">
                    <div className="mb-1.5 font-mono text-[10px] text-slate-400">
                      legacy-acl-middleware.ts
                    </div>
                    <pre className="max-h-44 overflow-auto font-mono text-[11px] text-cyan-200">
                      {aclBundle.fastifyMiddlewareTs}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
