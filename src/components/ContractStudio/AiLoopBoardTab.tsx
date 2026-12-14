import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import type { AiLoopStage, AiLoopTask } from '../../types/rcv';

interface Props {
  onJumpToContractApi?: (apiId: string) => void;
}

const STAGE_LABEL: Record<AiLoopStage, string> = {
  generate: '生成代码',
  static_check: '静态检查',
  contract_test: '契约测试',
  human_adjudicate: '人工审批',
};

export const AiLoopBoardTab: React.FC<Props> = ({ onJumpToContractApi }) => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';
  const [tasks, setTasks] = useState<AiLoopTask[]>(dataset.aiLoopTasks);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const retryTimersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = retryTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    setTasks(dataset.aiLoopTasks);
    setExpandedIds({});
  }, [dataset.metadata.projectName, dataset.aiLoopTasks]);

  const apiMap = useMemo(
    () => new Map(dataset.apiEndpoints.map((a) => [a.id, a])),
    [dataset.apiEndpoints]
  );

  const handleApprove = (taskId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              stage: 'human_adjudicate',
              status: 'passed',
              staticIssues: 0,
              contractPassRate: 100,
              humanDecision: '人工审批通过',
            }
          : t
      )
    );
  };

  const handleRetry = (taskId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              stage: 'generate',
              status: 'running',
              iteration: t.iteration + 1,
              humanDecision: `第 ${t.iteration + 1} 轮重新生成中...`,
            }
          : t
      )
    );

    const timerId = window.setTimeout(() => {
      retryTimersRef.current.delete(timerId);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                stage: 'contract_test',
                status: 'needs_review',
                staticIssues: 0,
                contractPassRate: 100,
                humanDecision: `第 ${t.iteration} 轮契约全绿，待审批`,
              }
            : t
        )
      );
    }, 800);
    retryTimersRef.current.add(timerId);
  };

  const passedCount = tasks.filter((t) => t.status === 'passed').length;

  return (
    <div
      className={`flex h-[calc(100vh-145px)] flex-col overflow-hidden rounded-2xl border ${
        isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
      }`}
    >
      {/* Clean Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-6 py-4 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}
      >
        <div>
          <h3
            className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}
          >
            AI 单接口受控生成与人工审批
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            流程：生成代码 → 静态检查 → 契约测试 → 人工审批（每次仅提供单接口契约防幻觉）
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500">
          已通过 {passedCount} / {tasks.length}
        </span>
      </div>

      {/* Flat List */}
      <div
        className={`flex-1 overflow-y-auto divide-y ${
          isLight ? 'divide-slate-100' : 'divide-slate-800'
        }`}
      >
        {tasks.map((task) => {
          const api = apiMap.get(task.apiId);
          const isOpen = !!expandedIds[task.id];
          const dotColor =
            task.status === 'passed'
              ? 'bg-emerald-500'
              : task.status === 'running'
                ? 'animate-pulse bg-blue-500'
                : 'bg-amber-500';
          const statusLabel =
            task.status === 'passed'
              ? '已通过'
              : task.status === 'running'
                ? '生成中'
                : '待审批';

          return (
            <div key={task.id} className="px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                {/* Left: Status dot + Title + API */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                    <span
                      className={`text-sm font-medium ${
                        isLight ? 'text-slate-900' : 'text-slate-100'
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="text-xs text-slate-400">· 第 {task.iteration} 轮</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 pl-4.5 text-xs text-slate-500">
                    {api && (
                      <button
                        type="button"
                        onClick={() => onJumpToContractApi?.(api.id)}
                        className="font-mono text-blue-600 hover:underline"
                      >
                        {api.method} {api.path}
                      </button>
                    )}
                    <span>当前阶段：{STAGE_LABEL[task.stage]}</span>
                    <span>契约通过率 {task.contractPassRate}%</span>
                    <span>{statusLabel}</span>
                  </div>
                </div>

                {/* Right: Context Disclosure + Simple Approve / Retry */}
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-slate-800"
                  >
                    查看生成上下文
                    {isOpen ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={task.status === 'running'}
                    onClick={() => handleApprove(task.id)}
                    className="keep-white rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
                  >
                    通过
                  </button>
                  <button
                    type="button"
                    disabled={task.status === 'running'}
                    onClick={() => handleRetry(task.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                      isLight
                        ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    重试
                  </button>
                </div>
              </div>

              {isOpen && (
                <div
                  className={`mt-3 ml-4.5 rounded-xl border p-3.5 text-xs ${
                    isLight
                      ? 'border-slate-200 bg-slate-50 text-slate-600'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300'
                  }`}
                >
                  <div>
                    <strong className={isLight ? 'text-slate-800' : 'text-slate-100'}>
                      最小上下文约束：
                    </strong>
                    {task.promptSummary}
                  </div>
                  <div className="mt-1.5">
                    <strong className={isLight ? 'text-slate-800' : 'text-slate-100'}>
                      检查记录：
                    </strong>
                    {task.diffNote}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
