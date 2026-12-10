import React from 'react';
import {
  Play,
  ArrowRight,
  ScanSearch,
  Boxes,
  Fingerprint,
  GitBranch,
  FileCode2,
  ShieldCheck,
  Flame,
  PackageOpen,
  Rocket,
  Sparkles,
  CheckCircle2,
  FlaskConical,
  Zap,
} from 'lucide-react';
import { useWorkbench } from '../store/WorkbenchContext';

export const OverviewStoryView: React.FC = () => {
  const {
    dataset,
    setActiveTab,
    startTour,
    simpleMode,
    setSimpleMode,
    setLiveAnalyzerOpen,
    systemResurrected,
  } = useWorkbench();

  const { legacyAssetsSummary } = dataset.metadata;
  const { vPhaseMetrics } = dataset;

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 py-4 pb-16">
      {/* Hero Section */}
      <section className="glass-panel relative overflow-hidden rounded-3xl border border-slate-700/50 px-6 py-10 sm:px-12 sm:py-12">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-cyan-500/10 blur-3xl" />

        <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>一图看懂 · 智能导游微信小程序“数字复活”全过程</span>
            </div>

            <h2 className="text-2xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              后端服务器被误删？
              <span className="bg-gradient-to-r from-amber-300 via-cyan-300 to-emerald-300 bg-clip-text text-transparent">
                {' '}3 步让小程序无损复活
              </span>
            </h2>

            <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
              先上传任意前端文件（<span className="font-medium text-slate-100">微信小程序 / React / Vue / SourceMap 琥珀 / HAR 抓包</span>）进行
              <span className="font-semibold text-violet-300">五层可视化解析</span>，再驱动{' '}
              <span className="font-semibold text-amber-300">R 透视</span> →{' '}
              <span className="font-semibold text-cyan-300">C 重建</span> →{' '}
              <span className="font-semibold text-emerald-300">V 验收</span>{' '}
              全流程，零改动复活后端并防二次删服。
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab('parser')}
                className="glow-amber inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:brightness-110"
              >
                <FlaskConical className="h-4 w-4" />
                <span>⚡ 第0步：上传前端文件可视化解析</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('ct')}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-5 py-3 text-sm font-semibold text-emerald-200 transition hover:border-emerald-400/70 hover:bg-emerald-500/25"
              >
                <Zap className="h-4 w-4" />
                <span>
                  {systemResurrected
                    ? '进入手机模拟器（已复活）'
                    : '去手机模拟器体验：一键起死回生'}
                </span>
              </button>

              <button
                type="button"
                onClick={startTour}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/45 bg-cyan-500/10 px-4 py-3 text-sm font-medium text-cyan-200 transition hover:border-cyan-400/70 hover:bg-cyan-500/20"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>1 分钟带你逛一遍</span>
              </button>
            </div>
          </div>

          {/* Right Key Results Summary */}
          <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:min-w-[340px]">
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">原前端代码改动</div>
              <div className="mt-1 font-mono text-2xl font-bold text-cyan-300">0 行</div>
              <div className="mt-1 text-[11px] text-slate-400">契约兼容，零改动跑通</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">页面恢复可用率</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-300">
                {vPhaseMetrics.pageAvailabilityPct}%
              </div>
              <div className="mt-1 text-[11px] text-slate-400">核心景区导览全复活</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">自动验收路径</div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-300">
                {vPhaseMetrics.e2ePassCount}/{vPhaseMetrics.e2eTotalCount} 条
              </div>
              <div className="mt-1 text-[11px] text-slate-400">机器人全链路回归全绿</div>
            </div>
            <div className="glass-card rounded-2xl p-4">
              <div className="text-xs text-slate-400">断网/删服降级切换</div>
              <div className="mt-1 font-mono text-2xl font-bold text-violet-300">
                {vPhaseMetrics.drDrillRtoSec}s
              </div>
              <div className="mt-1 text-[11px] text-slate-400">离线导览无缝兜底</div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Node Story Flow */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold tracking-wide text-slate-200">
            背景故事：发生了什么？我们怎么解决？
          </h3>
          <span className="text-xs text-slate-400">3 个节点看懂项目来龙去脉</span>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3">
          {/* Node 1: Incident */}
          <div className="glass-card relative rounded-2xl border border-rose-500/25 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-rose-400">起点 · 事故现场</div>
                <h4 className="text-base font-semibold text-slate-100">后端与数据库被删</h4>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              原云服务器到期释放，服务端代码与景点数据库全部丢失，微信小程序打开后接口报错、地图与语音导览全部瘫痪。
            </p>
          </div>

          {/* Node 2: Legacy Assets */}
          <div className="glass-card relative rounded-2xl border border-amber-500/25 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <PackageOpen className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-amber-400">线索 · 仅存遗留资产</div>
                <h4 className="text-base font-semibold text-slate-100">前端源码 + 论文 + 缓存</h4>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              手里只剩下{' '}
              <span className="font-medium text-amber-200">{legacyAssetsSummary.frontendFiles} 个小程序源码文件</span>、
              <span className="font-medium text-amber-200">{legacyAssetsSummary.thesisChapters} 章设计论文</span> 和{' '}
              <span className="font-medium text-amber-200">{legacyAssetsSummary.runtimeTraces} 条端侧缓存痕迹</span>
              ，三者互相交叉印证。
            </p>
          </div>

          {/* Node 3: Resurrection */}
          <div className="glass-card relative rounded-2xl border border-emerald-500/25 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Rocket className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[11px] font-medium text-emerald-400">目标 · RCV 三步复活</div>
                <h4 className="text-base font-semibold text-slate-100">3 步重建并防再次丢失</h4>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              不盲写、不瞎编：先精准还原接口清单与优先级，再用契约 + AI 闭环重建后端，最后用自动化测试和删服演练兜底。
            </p>
          </div>
        </div>
      </section>

      {/* 3 Big Airy Stage Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold tracking-wide text-slate-200">
            进入工作台：按 3 大步骤探索全部功能
          </h3>
          <span className="text-xs text-slate-400">点击任意卡片按钮即可直接进入对应视图</span>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Stage 1: R */}
          <div className="glass-panel flex flex-col justify-between rounded-2xl border border-amber-500/30 p-6 transition hover:border-amber-400/60">
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 font-mono text-xs font-bold text-amber-300">
                  第 1 步 · 摸清前端
                </span>
                <span className="font-mono text-xs text-amber-300/90">
                  {dataset.apiEndpoints.length} 个接口 · {vPhaseMetrics.contractCoveragePct}% 还原
                </span>
              </div>

              <h4 className="mt-4 text-xl font-bold text-slate-100">透视前端，找回丢失的接口</h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                把小程序的页面按钮、源码文件、交互状态和接口调用串成一条线，用手机 CT 透视和 3D 城市快速摸清哪些功能必须先复活。
              </p>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('ct')}
                className="flex items-center justify-between rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25"
              >
                <span className="flex items-center gap-1.5">
                  <ScanSearch className="h-3.5 w-3.5" />
                  手机CT透视
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('city')}
                className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-2.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
              >
                <span className="flex items-center gap-1.5">
                  <Boxes className="h-3.5 w-3.5 text-amber-400" />
                  3D代码城市
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('fingerprint')}
                className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-2.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
              >
                <span className="flex items-center gap-1.5">
                  <Fingerprint className="h-3.5 w-3.5 text-amber-400" />
                  全景与分级
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('statechart')}
                className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/70 px-3 py-2.5 text-xs font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
              >
                <span className="flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-amber-400" />
                  交互路线
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Stage 2: C */}
          <div className="glass-panel flex flex-col justify-between rounded-2xl border border-cyan-500/30 p-6 transition hover:border-cyan-400/60">
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1 font-mono text-xs font-bold text-cyan-300">
                  第 2 步 · 复活后端
                </span>
                <span className="font-mono text-xs text-cyan-300/90">
                  0 行前端改动 · {dataset.seedDataPipeline.length} 组溯源数据
                </span>
              </div>

              <h4 className="mt-4 text-xl font-bold text-slate-100">不改前端，按契约复活后端</h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                先用模拟服务（Mock）把原小程序直接跑通，再把每个接口的输入输出规则交给 AI 逐个生成后端代码，经测试和人工把关后上线，数据来源全部可查。
              </p>

              <ul className="mt-4 space-y-1.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>一键发送模拟请求，验证原前端零改动</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>AI 4 步生成闭环 + 人工裁决防幻觉</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span>云开发 vs 自建对比 + 三级数据溯源</span>
                </li>
              </ul>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => setActiveTab('contract')}
                className="flex w-full items-center justify-between rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-4 py-3 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <span className="flex items-center gap-2">
                  <FileCode2 className="h-4 w-4" />
                  进入第 2 步：复活后端工作室
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Stage 3: V */}
          <div className="glass-panel flex flex-col justify-between rounded-2xl border border-emerald-500/30 p-6 transition hover:border-emerald-400/60">
            <div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-bold text-emerald-300">
                  第 3 步 · 验收防删
                </span>
                <span className="font-mono text-xs text-emerald-300/90">
                  {vPhaseMetrics.e2ePassCount}/{vPhaseMetrics.e2eTotalCount} 路径全绿 · 1.8s 容灾
                </span>
              </div>

              <h4 className="mt-4 text-xl font-bold text-slate-100">自动验收与防再次删服演练</h4>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                用自动化脚本回放 8 条真实游客操作轨迹，并用“一键模拟云服务器被误删”演练验证断网降级与备份恢复，同时展示与传统人工重建的效率对比。
              </p>

              <ul className="mt-4 space-y-1.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>像剪辑视频一样拖动回放 8 条核心路径</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>一键演练“服务器再次被误删”分钟级自愈</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>对照组与消融实验数据一图看清优势</span>
                </li>
              </ul>
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => setActiveTab('verify')}
                className="flex w-full items-center justify-between rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" />
                  进入第 3 步：验收与灾备中心
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Subtle Bottom Mode & Provenance Tip */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-slate-900/40 px-5 py-3 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-amber-400" />
          <span>
            当前为 <strong className="text-slate-200">{simpleMode ? '极简视角' : '专家视角'}</strong>
            ：{simpleMode ? '已精简底层技术参数，优先呈现核心结论与操作体验。' : '已展开全部代码细节、契约字段与实验指标。'}
            {' · '}
            {dataset.metadata.sandboxBannerText}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSimpleMode(!simpleMode)}
          className="text-cyan-300 underline-offset-4 transition hover:text-cyan-200 hover:underline"
        >
          切换为{simpleMode ? '专家视角' : '极简视角'}
        </button>
      </section>
    </div>
  );
};

export default OverviewStoryView;
