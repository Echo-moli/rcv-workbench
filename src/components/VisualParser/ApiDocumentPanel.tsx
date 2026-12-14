import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, FileJson, Lock, Unlock } from 'lucide-react';
import {
  exportApiDocMarkdown,
  type FrontendAnalysisResult,
} from '../../utils/multiFrontendAnalyzer';
import type { ApiDocEndpoint } from '../../utils/specDocumentExtractor';

interface ApiDocumentPanelProps {
  result: FrontendAnalysisResult;
  themeMode: 'dark' | 'light';
}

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

export const ApiDocumentPanel: React.FC<ApiDocumentPanelProps> = ({ result, themeMode }) => {
  const isLight = themeMode === 'light';
  const apiDoc = result.apiDocument;

  const [selectedId, setSelectedId] = useState<string | null>(apiDoc.endpoints[0]?.id ?? null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Explicit theme-mode tokens (never rely on OS media-query dark:*)
  const inkPrimary = isLight ? 'text-slate-900' : 'text-slate-100';
  const inkSecondary = isLight ? 'text-slate-600' : 'text-slate-300';
  const inkMuted = isLight ? 'text-slate-500' : 'text-slate-400';
  const inkAccent = isLight ? 'text-blue-600' : 'text-blue-400';
  const pillCls = isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-800 text-slate-200';
  const divideMajor = isLight ? 'divide-slate-200' : 'divide-slate-800';
  const divideMinor = isLight ? 'divide-slate-100' : 'divide-slate-800/80';
  const borderMajor = isLight ? 'border-slate-200' : 'border-slate-800';

  useEffect(() => {
    setSelectedId(apiDoc.endpoints[0]?.id ?? null);
  }, [result.projectName, apiDoc.endpoints]);

  const groupedEndpoints = useMemo(() => {
    const map = new Map<string, ApiDocEndpoint[]>();
    apiDoc.endpoints.forEach((ep) => {
      const list = map.get(ep.domain) ?? [];
      list.push(ep);
      map.set(ep.domain, list);
    });
    return Array.from(map.entries());
  }, [apiDoc.endpoints]);

  const activeEndpoint =
    apiDoc.endpoints.find((ep) => ep.id === selectedId) ?? apiDoc.endpoints[0] ?? null;

  const copyJson = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1400);
  };

  const methodTextColor = (method: ApiDocEndpoint['method']) => {
    switch (method) {
      case 'GET':
        return isLight ? 'text-blue-600' : 'text-blue-400';
      case 'POST':
        return isLight ? 'text-emerald-600' : 'text-emerald-400';
      case 'PUT':
        return isLight ? 'text-amber-600' : 'text-amber-400';
      case 'DELETE':
        return isLight ? 'text-rose-600' : 'text-rose-400';
    }
  };

  return (
    <div className="flex h-full overflow-hidden">
      {/* Left API Directory (w-64) */}
      <aside
        className={`flex w-64 shrink-0 flex-col border-r ${
          isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/40'
        }`}
      >
        <div className={`border-b px-4 py-3 text-xs font-semibold ${borderMajor} ${inkPrimary}`}>
          接口目录（{apiDoc.overview.totalEndpoints}）
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-3">
          {groupedEndpoints.map(([domain, list]) => (
            <div key={domain}>
              <div className={`px-2 text-[10px] font-semibold uppercase tracking-wider ${inkMuted}`}>
                {domain}
              </div>
              <div className="mt-1 space-y-0.5">
                {list.map((ep) => {
                  const active = activeEndpoint?.id === ep.id;
                  return (
                    <button
                      key={ep.id}
                      type="button"
                      onClick={() => setSelectedId(ep.id)}
                      className={`block w-full rounded-lg px-2.5 py-2 text-left transition cursor-pointer ${
                        active
                          ? isLight
                            ? 'bg-white shadow-2xs ring-1 ring-slate-200'
                            : 'bg-slate-800 ring-1 ring-slate-700'
                          : isLight
                            ? 'hover:bg-slate-100'
                            : 'hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`font-mono text-[10px] font-bold ${methodTextColor(ep.method)}`}>
                          {ep.method}
                        </span>
                        <span className={`truncate text-xs font-medium ${inkPrimary}`}>
                          {ep.name}
                        </span>
                      </div>
                      <div className={`mt-0.5 truncate font-mono text-[10px] ${inkMuted}`}>
                        {ep.path}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {apiDoc.endpoints.length === 0 && (
            <p className={`px-2 py-6 text-center text-xs ${inkMuted}`}>
              当前工程未提取到网络接口调用。
            </p>
          )}
        </div>

        {/* Bottom Export Buttons */}
        <div className={`space-y-1.5 border-t p-3 ${borderMajor}`}>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `${result.projectName.replace(/\s+/g, '_')}_API接口文档.md`,
                exportApiDocMarkdown(result),
                'text/markdown;charset=utf-8'
              )
            }
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出接口文档 (.md)</span>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `${result.projectName.replace(/\s+/g, '_')}_openapi.json`,
                JSON.stringify(result.openApiSpec, null, 2),
                'application/json'
              )
            }
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <FileJson className="h-3.5 w-3.5" />
            <span>导出 OpenAPI (.json)</span>
          </button>
        </div>
      </aside>

      {/* Right Scrollable API Specification Sheet */}
      <div className="flex-1 overflow-y-auto px-8 py-6">
        {activeEndpoint ? (
          <div className={`mx-auto max-w-4xl divide-y ${divideMajor}`}>
            {/* Endpoint Header */}
            <section className="pb-5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded px-2 py-0.5 font-medium ${pillCls}`}>
                  {activeEndpoint.domain}
                </span>
                <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 ${pillCls}`}>
                  {activeEndpoint.authRequired ? (
                    <>
                      <Lock className="h-3 w-3 text-amber-500" />
                      需登录鉴权 ({activeEndpoint.authMechanism})
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3 w-3 text-emerald-500" />
                      公开接口
                    </>
                  )}
                </span>
                <span className={`font-mono ${inkMuted}`}>
                  Grade {activeEndpoint.reconstructGrade} · 可信度 {Math.round(activeEndpoint.confidence * 100)}%
                </span>
              </div>

              <h1 className={`mt-2.5 text-lg font-bold ${inkPrimary}`}>
                {activeEndpoint.name}
              </h1>

              <div className={`mt-2 inline-flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-xs ${pillCls}`}>
                <span className={`font-bold ${methodTextColor(activeEndpoint.method)}`}>
                  {activeEndpoint.method}
                </span>
                <span className={`font-medium ${inkPrimary}`}>
                  {activeEndpoint.path}
                </span>
                <span className={`text-[10px] ${inkMuted}`}>({activeEndpoint.protocol})</span>
              </div>

              <p className={`mt-3 text-xs leading-relaxed ${inkSecondary}`}>
                {activeEndpoint.description}
              </p>

              {/* Caller Sites */}
              {activeEndpoint.callerSites.length > 0 && (
                <div className={`mt-3 flex flex-wrap items-center gap-2 text-[11px] ${inkMuted}`}>
                  <span>前端调用位置：</span>
                  {activeEndpoint.callerSites.map((site, idx) => (
                    <span
                      key={`${site.filePath}-${site.line}-${idx}`}
                      className={`rounded px-2 py-0.5 font-mono ${pillCls}`}
                    >
                      {site.filePath}:{site.line}
                      {site.handlerName ? ` (${site.handlerName})` : ''}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Request Parameters */}
            <section className="py-5">
              <h2 className={`text-sm font-bold ${inkPrimary}`}>
                请求参数（{activeEndpoint.requestParams.length}）
              </h2>
              {activeEndpoint.requestParams.length > 0 ? (
                <div className="mt-2.5 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] font-medium ${borderMajor} ${inkMuted}`}>
                        <th className="py-1.5 pr-3">参数名</th>
                        <th className="px-3 py-1.5">位置</th>
                        <th className="px-3 py-1.5">类型</th>
                        <th className="px-3 py-1.5">必填</th>
                        <th className="py-1.5 pl-3">说明与示例</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${divideMinor}`}>
                      {activeEndpoint.requestParams.map((p) => (
                        <tr key={`${p.location}-${p.name}`}>
                          <td className={`py-2 pr-3 font-mono font-medium ${inkPrimary}`}>
                            {p.name}
                          </td>
                          <td className={`px-3 py-2 font-mono ${inkMuted}`}>{p.location}</td>
                          <td className={`px-3 py-2 font-mono ${inkAccent}`}>
                            {p.type}
                          </td>
                          <td className={`px-3 py-2 ${inkSecondary}`}>
                            {p.required ? '是' : '否'}
                          </td>
                          <td className={`py-2 pl-3 ${inkSecondary}`}>
                            {p.description}
                            {p.example && (
                              <span className={`ml-2 font-mono text-[11px] ${inkMuted}`}>
                                例: {p.example}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className={`mt-2 text-xs ${inkMuted}`}>无显式请求入参。</p>
              )}
            </section>

            {/* Response Fields */}
            <section className="py-5">
              <h2 className={`text-sm font-bold ${inkPrimary}`}>
                响应字段推导（{activeEndpoint.responseFields.length}）
              </h2>
              {activeEndpoint.responseFields.length > 0 ? (
                <div className="mt-2.5 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className={`border-b text-[11px] font-medium ${borderMajor} ${inkMuted}`}>
                        <th className="py-1.5 pr-3">字段路径</th>
                        <th className="px-3 py-1.5">推断类型</th>
                        <th className="px-3 py-1.5">字段说明</th>
                        <th className="py-1.5 pl-3 text-right">消费文件</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${divideMinor}`}>
                      {activeEndpoint.responseFields.map((rf) => (
                        <tr key={rf.path}>
                          <td className={`py-2 pr-3 font-mono font-medium ${inkPrimary}`}>
                            {rf.path}
                          </td>
                          <td className={`px-3 py-2 font-mono ${inkAccent}`}>
                            {rf.type}
                          </td>
                          <td className={`px-3 py-2 ${inkSecondary}`}>
                            {rf.description}
                          </td>
                          <td className={`py-2 pl-3 text-right font-mono text-[11px] ${inkMuted}`}>
                            {rf.usedInFiles.join(', ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className={`mt-2 text-xs ${inkMuted}`}>返回通用状态结构。</p>
              )}
            </section>

            {/* Frontend Error Handling */}
            {activeEndpoint.errorHandling.length > 0 && (
              <section className="py-5">
                <h2 className={`text-sm font-bold ${inkPrimary}`}>
                  前端异常处理与提示文案
                </h2>
                <ul className={`mt-2.5 divide-y text-xs ${divideMinor}`}>
                  {activeEndpoint.errorHandling.map((err, i) => (
                    <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <span className={`font-semibold ${inkPrimary}`}>
                          {err.scenario}：
                        </span>
                        <span className={inkSecondary}>{err.behavior}</span>
                      </div>
                      {err.toastMessage && (
                        <span className={`rounded px-2 py-0.5 text-[11px] ${pillCls}`}>
                          提示：「{err.toastMessage}」
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Side-by-Side Request & Response JSON Examples */}
            <section className="pt-5">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className={`font-semibold ${inkPrimary}`}>请求示例 JSON</span>
                    <button
                      type="button"
                      onClick={() => copyJson('req', activeEndpoint.requestExampleJson)}
                      className={`inline-flex items-center gap-1 text-[11px] transition hover:text-blue-500 cursor-pointer ${inkMuted}`}
                    >
                      {copiedKey === 'req' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedKey === 'req' ? '已复制' : '复制'}</span>
                    </button>
                  </div>
                  <pre className="keep-dark max-h-56 overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
                    {activeEndpoint.requestExampleJson}
                  </pre>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className={`font-semibold ${inkPrimary}`}>响应示例 JSON</span>
                    <button
                      type="button"
                      onClick={() => copyJson('res', activeEndpoint.responseExampleJson)}
                      className={`inline-flex items-center gap-1 text-[11px] transition hover:text-blue-500 cursor-pointer ${inkMuted}`}
                    >
                      {copiedKey === 'res' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedKey === 'res' ? '已复制' : '复制'}</span>
                    </button>
                  </div>
                  <pre className="keep-dark max-h-56 overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
                    {activeEndpoint.responseExampleJson}
                  </pre>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <div className={`flex h-full items-center justify-center text-xs ${inkMuted}`}>
            请从左侧选择一个接口查看完整规格文档。
          </div>
        )}
      </div>
    </div>
  );
};
