import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Download, Play, RotateCcw, Server } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import { generateDrIacPack } from '../../utils/platformArtifacts';

const PHASE_LABELS = ['1. 故障告警', '2. 离线兜底', '3. 暂存本地', '4. 自动重建', '5. 校验上线'];

const PLAIN_STEPS: { title: string; detail: string }[] = [
  {
    title: '服务器被删、接口失联',
    detail: '前端检测到连不上服务器后，立刻开启保护模式，界面不白屏、不卡死',
  },
  {
    title: '自动切换本地离线包',
    detail: '直接播放提前缓存的语音与静态资源，核心游览体验不受影响',
  },
  {
    title: '用户操作暂存本地队列',
    detail: '断网期间的打卡与提交先安全保存在本地，恢复后自动补传，0 条丢失',
  },
  {
    title: '每日备份自动重建服务',
    detail: '系统自动拉取备份重新拉起后端与数据库，并同步回传本地暂存数据',
  },
  {
    title: '次要能力安全兜底上线',
    detail: '暂不恢复的附加功能友好提示“暂不可用”，全系统恢复如初',
  },
];

interface LogLine {
  time: string;
  message: string;
}

export const DrDrillSimulator: React.FC = () => {
  const { dataset, themeMode, isCustomProject } = useWorkbench();
  const isLight = themeMode === 'light';
  const steps = dataset.drDrillSteps;

  const getStepTitle = (idx: number, fallback: string) =>
    isCustomProject ? fallback : (PLAIN_STEPS[idx]?.title ?? fallback);

  const getStepDetail = (idx: number, fallback: string) =>
    isCustomProject ? fallback : (PLAIN_STEPS[idx]?.detail ?? fallback);

  const [simState, setSimState] = useState<'idle' | 'running' | 'completed'>('idle');
  const [activeStepIdx, setActiveStepIdx] = useState<number>(-1);
  const [selectedStepIdx, setSelectedStepIdx] = useState<number>(0);
  const [showLog, setShowLog] = useState<boolean>(false);
  const [showIacPack, setShowIacPack] = useState<boolean>(false);
  const [iacTab, setIacTab] = useState<'compose' | 'restore' | 'backup' | 'watchdog' | 'runbook'>('compose');
  const drIacPack = useMemo(() => generateDrIacPack(dataset), [dataset]);

  const downloadIacFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };
  const [logs, setLogs] = useState<LogLine[]>([
    { time: '00:00.0', message: '灾备环境已就绪，点击「开始模拟演练」触发删服自愈测试。' },
  ]);

  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    clearTimers();
    setSimState('idle');
    setActiveStepIdx(-1);
    setSelectedStepIdx(0);
    setShowLog(false);
    setLogs([
      {
        time: '00:00.0',
        message: `「${dataset.metadata.projectName}」灾备环境已就绪，等待触发。`,
      },
    ]);
  }, [dataset.metadata.projectName]);

  const handleReset = () => {
    clearTimers();
    setSimState('idle');
    setActiveStepIdx(-1);
    setSelectedStepIdx(0);
    setLogs([{ time: '00:00.0', message: '演练状态已重置。' }]);
  };

  const handleStart = () => {
    clearTimers();
    setSimState('running');
    setActiveStepIdx(0);
    setSelectedStepIdx(0);
    setLogs([{ time: '00:00.1', message: '[模拟事故] 云服务器实例被误删，主接口失联。' }]);

    let cumulativeSec = 0;
    steps.forEach((step, idx) => {
      const t = window.setTimeout(() => {
        cumulativeSec += step.actualRtoSec;
        const ts = `00:${cumulativeSec.toFixed(1).padStart(4, '0')}`;
        setActiveStepIdx(idx);
        setSelectedStepIdx(idx);
        setLogs((prev) => [
          ...prev,
          {
            time: ts,
            message: `[${PHASE_LABELS[idx] ?? `步骤 ${idx + 1}`}] ${getStepTitle(idx, step.title)}（用时 ${step.actualRtoSec}s）`,
          },
        ]);
        if (idx === steps.length - 1) {
          setSimState('completed');
          setLogs((prev) => [
            ...prev,
            {
              time: ts,
              message: `[自愈通过] 总恢复耗时 ${cumulativeSec.toFixed(1)}s，数据丢失 0 条。`,
            },
          ]);
        }
      }, (idx + 1) * 850);
      timersRef.current.push(t);
    });
  };

  const totalActualRto = steps.reduce((sum, s) => sum + s.actualRtoSec, 0);
  const inspected = steps[selectedStepIdx] ?? steps[0];

  return (
    <div
      className={`h-[calc(100vh-145px)] overflow-y-auto rounded-2xl border p-8 ${
        isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
      }`}
    >
      {/* Header + ONE Primary Blue Button */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className={`text-lg font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
            防二次删服容灾演练
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            模拟云服务器再次被误删，验证离线零白屏兜底与每日备份秒级自愈
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleStart}
            disabled={simState === 'running'}
            className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5" />
            {simState === 'running' ? '正在演练...' : '开始模拟演练'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              isLight
                ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重置
          </button>
        </div>
      </div>

      {/* 3 Clean Borderless Big Numbers */}
      <div
        className={`my-8 grid grid-cols-1 gap-6 border-y py-6 sm:grid-cols-3 sm:divide-x ${
          isLight
            ? 'border-slate-100 sm:divide-slate-100'
            : 'border-slate-800 sm:divide-slate-800'
        }`}
      >
        <div>
          <div className="text-xs text-slate-500">数据丢失量</div>
          <div
            className={`mt-1.5 font-mono text-3xl font-semibold ${
              isLight ? 'text-slate-900' : 'text-slate-100'
            }`}
          >
            0 条
          </div>
          <div className="mt-1 text-xs text-slate-400">断网先存本地，恢复后自动补传</div>
        </div>

        <div className="sm:pl-6">
          <div className="text-xs text-slate-500">自动恢复耗时</div>
          <div
            className={`mt-1.5 font-mono text-3xl font-semibold ${
              isLight ? 'text-slate-900' : 'text-slate-100'
            }`}
          >
            {totalActualRto.toFixed(1)} 秒
          </div>
          <div className="mt-1 text-xs text-slate-400">一键拉取每日备份重建服务</div>
        </div>

        <div className="sm:pl-6">
          <div className="text-xs text-slate-500">当前演练状态</div>
          <div className="mt-2 flex items-center gap-2 text-lg font-semibold">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                simState === 'running'
                  ? 'animate-pulse bg-blue-600'
                  : simState === 'completed'
                    ? 'bg-emerald-500'
                    : 'bg-slate-300'
              }`}
            />
            <span className={isLight ? 'text-slate-900' : 'text-slate-100'}>
              {simState === 'idle' && '待机就绪'}
              {simState === 'running' && `执行第 ${activeStepIdx + 1} / ${steps.length} 步`}
              {simState === 'completed' && '演练全部通过'}
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-400">点击任意步骤可查看自愈说明</div>
        </div>
      </div>

      {/* 5-Step Horizontal Timeline Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
        {steps.map((step, idx) => {
          const isDone =
            simState === 'completed' || (simState === 'running' && idx < activeStepIdx);
          const isRunning = simState === 'running' && idx === activeStepIdx;
          const isSelected = selectedStepIdx === idx;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setSelectedStepIdx(idx)}
              className={`rounded-xl border p-4 text-left transition ${
                isRunning
                  ? isLight
                    ? 'border-blue-500 bg-blue-50/70'
                    : 'border-blue-500 bg-blue-950/30'
                  : isDone
                    ? isLight
                      ? 'border-emerald-300 bg-emerald-50/50'
                      : 'border-emerald-500/40 bg-emerald-950/20'
                    : isSelected
                      ? isLight
                        ? 'border-slate-400 bg-slate-50'
                        : 'border-slate-600 bg-slate-800/70'
                      : isLight
                        ? 'border-slate-200 bg-white hover:border-slate-300'
                        : 'border-slate-800 bg-slate-900 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-500">
                  {PHASE_LABELS[idx] ?? `步骤 ${step.stepOrder}`}
                </span>
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                ) : isRunning ? (
                  <span className="h-2 w-2 animate-pulse rounded-full bg-blue-600" />
                ) : (
                  <span className="font-mono text-slate-400">{step.actualRtoSec}s</span>
                )}
              </div>
              <div
                className={`mt-2 line-clamp-2 text-xs font-semibold ${
                  isLight ? 'text-slate-900' : 'text-slate-100'
                }`}
              >
                {getStepTitle(idx, step.title)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Step Detail */}
      {inspected && (
        <div
          className={`mt-5 rounded-xl border p-4 ${
            isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
              {getStepTitle(selectedStepIdx, inspected.title)}
            </span>
            <span className="font-mono text-slate-500">实测用时 {inspected.actualRtoSec} 秒</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {getStepDetail(selectedStepIdx, inspected.expectedBehavior)}
          </p>
          {isCustomProject && inspected.faultInjection && (
            <p className="mt-1.5 font-mono text-[11px] text-slate-400">
              故障注入：{inspected.faultInjection}
            </p>
          )}
        </div>
      )}

      {/* Collapsed Terminal Log + 3-2-1 IaC DR Pack Disclosure */}
      <div className="mt-5 flex flex-wrap items-center gap-5">
        <button
          type="button"
          onClick={() => setShowLog((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
        >
          <span>{showLog ? '收起恢复日志' : '查看恢复日志'}</span>
          {showLog ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setShowIacPack((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
        >
          <Server className="h-3.5 w-3.5" />
          <span>{showIacPack ? '收起 3-2-1 容灾脚本与一键复现包' : '展开 3-2-1 容灾脚本与一键复现包 (IaC)'}</span>
          {showIacPack ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {showLog && (
        <div className="keep-dark mt-3 rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-300">
          <div className="max-h-36 space-y-1.5 overflow-y-auto">
            {logs.map((line, i) => (
              <div key={i} className="flex gap-3">
                <span className="shrink-0 text-slate-500">{line.time}</span>
                <span>{line.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {showIacPack && (
        <div
          className={`mt-4 rounded-xl border p-4 ${
            isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'compose', label: 'docker-compose.yml', file: 'docker-compose.yml', content: drIacPack.dockerComposeYml },
                  { id: 'restore', label: 'dr-restore.sh', file: 'dr-restore.sh', content: drIacPack.drRestoreSh },
                  { id: 'backup', label: 'daily-pg-backup.yml', file: 'daily-pg-backup.yml', content: drIacPack.dailyBackupWorkflowYml },
                  { id: 'watchdog', label: 'expiry-watchdog.mjs', file: 'expiry-watchdog.mjs', content: drIacPack.expiryWatchdogMjs },
                  { id: 'runbook', label: 'DR-RUNBOOK.md', file: 'DR-RUNBOOK.md', content: drIacPack.drRunbookMd },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setIacTab(t.id)}
                  className={`rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                    iacTab === t.id
                      ? isLight
                        ? 'keep-white bg-slate-900 text-white'
                        : 'keep-white bg-slate-700 text-white'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                const map = {
                  compose: ['docker-compose.yml', drIacPack.dockerComposeYml],
                  restore: ['dr-restore.sh', drIacPack.drRestoreSh],
                  backup: ['daily-pg-backup.yml', drIacPack.dailyBackupWorkflowYml],
                  watchdog: ['expiry-watchdog.mjs', drIacPack.expiryWatchdogMjs],
                  runbook: ['DR-RUNBOOK.md', drIacPack.drRunbookMd],
                } as const;
                const [fn, body] = map[iacTab];
                downloadIacFile(fn, body);
              }}
              className="keep-white inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Download className="h-3.5 w-3.5" />
              下载当前脚本
            </button>
          </div>
          <pre className="keep-dark max-h-56 overflow-auto rounded-lg bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
            {iacTab === 'compose'
              ? drIacPack.dockerComposeYml
              : iacTab === 'restore'
                ? drIacPack.drRestoreSh
                : iacTab === 'backup'
                  ? drIacPack.dailyBackupWorkflowYml
                  : iacTab === 'watchdog'
                    ? drIacPack.expiryWatchdogMjs
                    : drIacPack.drRunbookMd}
          </pre>
        </div>
      )}
    </div>
  );
};
