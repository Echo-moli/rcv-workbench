import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, FileText, Gem } from 'lucide-react';
import type { FrontendAnalysisResult } from '../../utils/multiFrontendAnalyzer';

export type MinimalAnalysisTab = 'topology' | 'design-audit' | 'apis';

interface ComprehensiveAnalysisTabsProps {
  result: FrontendAnalysisResult;
  activeTab: Exclude<MinimalAnalysisTab, 'topology'>;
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

function buildMarkdownReport(result: FrontendAnalysisResult): string {
  return [
    `# ${result.projectName} · 前端解析体检报告`,
    ``,
    `- 技术栈：${result.detectedFramework}`,
    `- 文件规模：${result.totalFiles} 个文件 / ${result.totalLoc} 行代码`,
    `- 提取接口：${result.apis.length} 个`,
    `- 交互状态：${result.states.length} 个 · 本地缓存：${result.storages.length} 个`,
    ``,
    `## 提取的后端接口`,
    ...result.apis.map(
      (a) => `- \`${a.method} ${a.normalizedPath}\` (${a.kind} · ${a.filePath}:${a.line})`
    ),
    ``,
    `## 健康与安全审计`,
    ...result.findings.map((f) => `- [${f.severity}] ${f.title} (${f.filePath})：${f.detail}`),
  ].join('\n');
}

export const ComprehensiveAnalysisTabs: React.FC<ComprehensiveAnalysisTabsProps> = ({
  result,
  activeTab,
  themeMode,
}) => {
  const isLight = themeMode === 'light';
  const [selectedAmberPath, setSelectedAmberPath] = useState<string | null>(null);
  const [copiedColor, setCopiedColor] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const amberFiles = result.files.filter((f) => f.fromSourceMap);
  const activeAmberFile = amberFiles.find((f) => f.path === selectedAmberPath) ?? amberFiles[0] ?? null;
  const orphanFiles = result.files.filter((f) => f.isOrphan);

  const handleCopyColor = (hex: string) => {
    void navigator.clipboard?.writeText(hex);
    setCopiedColor(hex);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedColor((prev) => (prev === hex ? null : prev));
    }, 1400);
  };

  if (activeTab === 'design-audit') {
    return (
      <div className="divide-y divide-slate-200 dark:divide-slate-800">
        {/* SourceMap Amber Section (shown prominently when .map files exist) */}
        {amberFiles.length > 0 && (
          <div className="pb-6">
            <div className="flex items-center gap-2">
              <Gem className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                SourceMap 源码琥珀还原（已无损解封 {amberFiles.length} 个原始文件）
              </h3>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-1.5 lg:col-span-4">
                {amberFiles.map((f) => {
                  const active = activeAmberFile?.path === f.path;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSelectedAmberPath(f.path)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition cursor-pointer ${
                        active
                          ? 'border-blue-500 bg-blue-50/70 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                          : isLight
                            ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            : 'border-slate-800 bg-slate-950/40 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate font-mono">{f.path}</span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">{f.loc} 行</span>
                    </button>
                  );
                })}
              </div>
              {activeAmberFile && (
                <pre className="keep-dark max-h-52 overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200 lg:col-span-8">
                  {activeAmberFile.snippet}
                </pre>
              )}
            </div>
          </div>
        )}

        {/* Color Swatches & Design Tokens */}
        <div className={amberFiles.length > 0 ? 'py-6' : 'pb-6'}>
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              提取出的界面色板（{result.designTokens.colors.length} 色）
            </h3>
            <span className="text-xs text-slate-400">点击色卡复制色值</span>
          </div>

          {result.designTokens.colors.length > 0 ? (
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
              {result.designTokens.colors.slice(0, 12).map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => handleCopyColor(c.value)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition cursor-pointer ${
                    isLight
                      ? 'border-slate-200 bg-white hover:border-slate-300'
                      : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                  }`}
                >
                  <span
                    className="h-7 w-7 shrink-0 rounded-lg border border-slate-300/60"
                    style={{ backgroundColor: c.value }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-mono text-[11px] font-medium text-slate-900 dark:text-slate-100">
                      {c.value}
                    </div>
                    <div className="flex items-center gap-1 text-[10px] text-slate-400">
                      {copiedColor === c.value ? (
                        <span className="inline-flex items-center gap-0.5 text-emerald-600">
                          <Check className="h-3 w-3" /> 已复制
                        </span>
                      ) : (
                        <>
                          <span>{c.count} 次</span>
                          <Copy className="h-2.5 w-2.5 opacity-60" />
                        </>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">当前上传文件中未检测到显式颜色定义。</p>
          )}
        </div>

        {/* Code Health & Security Audit */}
        <div className="pt-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              代码体检与孤立文件审计（{result.findings.length} 项发现 · {orphanFiles.length} 个孤立文件）
            </h3>
          </div>

          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800/80">
            {result.findings.length > 0 ? (
              result.findings.map((f) => {
                const dotCls =
                  f.severity === 'high'
                    ? 'bg-rose-500'
                    : f.severity === 'medium'
                      ? 'bg-amber-500'
                      : 'bg-blue-500';
                return (
                  <div key={f.id} className="flex flex-wrap items-start justify-between gap-2 py-3 text-xs">
                    <div className="flex items-start gap-2.5">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dotCls}`} />
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{f.title}</div>
                        <p className="mt-0.5 text-slate-500">{f.detail}</p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400">{f.filePath}</span>
                  </div>
                );
              })
            ) : (
              <p className="py-4 text-xs text-slate-500">未发现明显安全风险或孤立死代码。</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Tab 3: Extracted APIs & Export
  return (
    <div className="flex flex-col">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            已反推后端接口清单（{result.apis.length} 个）
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            自动识别请求方法、路径、参数键与返回字段，可直接导出 OpenAPI 3.0 契约
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `${result.projectName.replace(/\s+/g, '_')}_openapi.json`,
                JSON.stringify(result.openApiSpec, null, 2),
                'application/json'
              )
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            <span>导出 OpenAPI JSON</span>
          </button>

          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `${result.projectName.replace(/\s+/g, '_')}_report.md`,
                buildMarkdownReport(result),
                'text/markdown;charset=utf-8'
              )
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>导出 Markdown 报告</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 dark:border-slate-800">
              <th className="py-2.5 pr-3">方法与接口路径</th>
              <th className="px-3 py-2.5">调用方式</th>
              <th className="px-3 py-2.5">请求参数</th>
              <th className="px-3 py-2.5">可信度</th>
              <th className="py-2.5 pl-3 text-right">所在文件</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {result.apis.map((api) => (
              <tr key={api.id}>
                <td className="py-3 pr-3 font-mono">
                  <span className="mr-2 font-semibold text-blue-600">{api.method}</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{api.normalizedPath}</span>
                </td>
                <td className="px-3 py-3 font-mono text-slate-500">{api.kind}</td>
                <td className="px-3 py-3 font-mono text-slate-500">
                  {api.paramKeys.length > 0 ? api.paramKeys.join(', ') : '—'}
                </td>
                <td className="px-3 py-3 font-mono text-slate-700 dark:text-slate-300">
                  {Math.round(api.confidence * 100)}%
                </td>
                <td className="py-3 pl-3 text-right font-mono text-[11px] text-slate-400">
                  {api.filePath}:{api.line}
                </td>
              </tr>
            ))}
            {result.apis.length === 0 && (
              <tr>
                <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                  未检测到网络接口调用。
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
