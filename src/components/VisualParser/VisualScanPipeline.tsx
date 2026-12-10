import React from 'react';
import {
  Activity,
  Boxes,
  CheckCircle2,
  Cpu,
  FastForward,
  FileSearch,
  Gem,
  Loader2,
  Palette,
  RefreshCw,
  Rocket,
  Server,
  Wrench,
} from 'lucide-react';
import type { DetectedFramework, FrontendAnalysisResult } from '../../utils/multiFrontendAnalyzer';

interface VisualScanPipelineProps {
  result: FrontendAnalysisResult;
  scanStage: number; // 0..4 while scanning, 5 when complete
  isScanning: boolean;
  tickerFile: string;
  simpleMode: boolean;
  onSkipAnimation: () => void;
  onRescan: () => void;
  onApplyToWorkbench: (targetTab: 'ct' | 'city' | 'contract') => void;
}

const SCAN_STAGES = [
  {
    step: 1,
    title: '① 指纹与琥珀嗅探',
    sub: '识别框架与 .map 拆包',
    icon: Gem,
  },
  {
    step: 2,
    title: '② 代码骨骼拓扑',
    sub: '依赖关系与复杂度分析',
    icon: Cpu,
  },
  {
    step: 3,
    title: '③ 界面表皮基因',
    sub: '配色、字体与交互按钮',
    icon: Palette,
  },
  {
    step: 4,
    title: '④ 神经与本地缓存',
    sub: '状态变量与存储契约',
    icon: Activity,
  },
  {
    step: 5,
    title: '⑤ 网络血管反演',
    sub: '提取接口与 OpenAPI',
    icon: Server,
  },
];

const FRAMEWORK_LABELS: Record<DetectedFramework, string> = {
  'wechat-miniprogram': '微信小程序',
  react: 'React + TypeScript',
  vue: 'Vue 3 工程',
  'web-h5': 'Web H5 前端',
  'bundle-sourcemap': '构建包 + SourceMap',
  mixed: '多栈混合前端',
};

export const VisualScanPipeline: React.FC<VisualScanPipelineProps> = ({
  result,
  scanStage,
  isScanning,
  tickerFile,
  simpleMode,
  onSkipAnimation,
  onRescan,
  onApplyToWorkbench,
}) => {
  const progressPct = isScanning ? Math.min(96, Math.round(((scanStage + 0.5) / 5) * 100)) : 100;
  const amberCount = result.sourceMapAmbers.reduce((acc, a) => acc + a.recoverableCount, 0);

  return (
    <div className="glass-panel rounded-2xl p-4">
      {/* Top Row: Scanner Status & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {isScanning ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-cyan-400" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-bold text-slate-100">
                五层解剖实时可视化扫描仪 · {result.projectName}
              </h3>
              <span className="rounded-full border border-cyan-500/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                {FRAMEWORK_LABELS[result.detectedFramework] ?? result.detectedFramework}
              </span>
            </div>
            {isScanning ? (
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-cyan-300">
                <FileSearch className="h-3 w-3 shrink-0" />
                <span className="truncate">正在解剖扫描：{tickerFile || result.files[0]?.path}</span>
              </div>
            ) : (
              <p className="mt-0.5 text-[11px] text-slate-400">
                已完成全部 5 层静态解剖 · 综合可重建度评分{' '}
                <strong className="font-mono text-emerald-300">{result.summaryMetrics.reconstructabilityScore}</strong> 分
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isScanning ? (
            <button
              type="button"
              onClick={onSkipAnimation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>跳过动画</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRescan}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>重新播放扫描</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-800/80">
        <div
          className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-amber-400 to-emerald-400 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* 5 Anatomical Stage Nodes */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {SCAN_STAGES.map((stage, idx) => {
          const Icon = stage.icon;
          const isDone = !isScanning || scanStage > idx;
          const isCurrent = isScanning && scanStage === idx;
          return (
            <div
              key={stage.step}
              className={`rounded-xl border px-3 py-2 transition-all ${
                isCurrent
                  ? 'border-cyan-400/70 bg-cyan-500/15 glow-cyan'
                  : isDone
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : 'border-slate-800 bg-slate-900/50 opacity-55'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <Icon
                  className={`h-3.5 w-3.5 ${
                    isCurrent ? 'text-cyan-300' : isDone ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                />
                {isCurrent ? (
                  <Loader2 className="h-3 w-3 animate-spin text-cyan-300" />
                ) : isDone ? (
                  <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                ) : null}
              </div>
              <div className="mt-1.5 truncate text-[11px] font-semibold text-slate-100">{stage.title}</div>
              <div className="truncate text-[10px] text-slate-400">{stage.sub}</div>
            </div>
          );
        })}
      </div>

      {/* 5 Hero Summary Counters */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div className="glass-card rounded-xl px-3 py-2">
          <div className="text-[10px] text-slate-400">识别前端框架</div>
          <div className="mt-0.5 truncate text-xs font-bold text-cyan-300">
            {FRAMEWORK_LABELS[result.detectedFramework]}
          </div>
        </div>
        <div className="glass-card rounded-xl px-3 py-2">
          <div className="text-[10px] text-slate-400">解析文件与代码量</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-slate-100">
            {result.totalFiles} 文件 · {result.totalLoc} 行
          </div>
        </div>
        <div className="glass-card rounded-xl px-3 py-2">
          <div className="text-[10px] text-slate-400">{simpleMode ? '提取后端接口' : '提取 API 契约'}</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-amber-300">
            {result.apis.length} 个接口
          </div>
        </div>
        <div className="glass-card rounded-xl px-3 py-2">
          <div className="text-[10px] text-slate-400">交互状态与本地缓存</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-emerald-300">
            {result.states.length} 状态 · {result.storages.length} 缓存
          </div>
        </div>
        <div className="glass-card rounded-xl px-3 py-2">
          <div className="text-[10px] text-slate-400">琥珀还原与审计发现</div>
          <div className="mt-0.5 font-mono text-xs font-bold text-violet-300">
            {amberCount > 0 ? `💎 还原 ${amberCount} 源码` : `${result.findings.length} 项体检发现`}
          </div>
        </div>
      </div>

      {/* Prominent Action Banner: Apply Parsed Project to Whole Workbench */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-gradient-to-r from-amber-500/15 via-cyan-500/10 to-emerald-500/15 px-4 py-3">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-100">
            解析已完成！可直接把这份工程注入整个 RCV 五维工作台
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300">
            一键自动生成该项目的 3D 代码城市、CT 透视仪、交互状态图、OpenAPI 契约与模拟复活后端
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onApplyToWorkbench('ct')}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/70 bg-amber-500/25 px-4 py-2 text-xs font-bold text-amber-100 transition hover:bg-amber-500/35 glow-amber cursor-pointer"
          >
            <Rocket className="h-4 w-4" />
            <span>将此解析结果载入全站工作台</span>
          </button>

          <button
            type="button"
            onClick={() => onApplyToWorkbench('city')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25 cursor-pointer"
          >
            <Boxes className="h-3.5 w-3.5" />
            <span>生成 3D 城市</span>
          </button>

          <button
            type="button"
            onClick={() => onApplyToWorkbench('contract')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 cursor-pointer"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>去复活接口</span>
          </button>
        </div>
      </div>
    </div>
  );
};
