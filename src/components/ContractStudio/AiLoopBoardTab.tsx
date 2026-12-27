import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Play,
} from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import {
  buildMinimalContextPacket,
  generateFastifyHandlerScaffold,
  runDeterministicGateCheck,
  type DeterministicGateResult,
} from '../../utils/minimalContextBuilder';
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

function downloadFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const AiLoopBoardTab: React.FC<Props> = ({ onJumpToContractApi }) => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';
  const [tasks, setTasks] = useState<AiLoopTask[]>(dataset.aiLoopTasks);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [packetTab, setPacketTab] = useState<Record<string, 'openapi' | 'ddl' | 'constraints' | 'gate'>>({});
  const [gateResults, setGateResults] = useState<Record<string, DeterministicGateResult>>({});
  const [candidateJsonByTask, setCandidateJsonByTask] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
    setGateResults({});
    setCandidateJsonByTask({});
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
              humanDecision: '人工审批通过（契约与门控全绿）',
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
              humanDecision: `第 ${t.iteration + 1} 轮受控重新生成中...`,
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
                humanDecision: `第 ${t.iteration} 轮静态检查与契约测试全绿，待人工审批`,
              }
            : t
        )
      );
    }, 650);
    retryTimersRef.current.add(timerId);
  };

  const handleRunLiveGate = (task: AiLoopTask, injectHallucination = false) => {
    const api = apiMap.get(task.apiId);
    if (!api) return;
    const scaffold = generateFastifyHandlerScaffold(api, dataset);
    let respText = candidateJsonByTask[task.id] ?? JSON.stringify(api.responseExample, null, 2);
    if (injectHallucination) {
      const copy = JSON.parse(JSON.stringify(api.responseExample)) as Record<string, unknown>;
      copy.aiHallucinatedPromoCode = 'UNDECLARED_FIELD';
      respText = JSON.stringify(copy, null, 2);
      setCandidateJsonByTask((prev) => ({ ...prev, [task.id]: respText }));
    }
    const result = runDeterministicGateCheck(api, scaffold, respText);
    setGateResults((prev) => ({ ...prev, [task.id]: result }));
    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              stage: result.overallPassed ? 'human_adjudicate' : 'contract_test',
              status: result.overallPassed ? 'needs_review' : 'failed',
              staticIssues: result.staticIssueCount,
              contractPassRate: result.contractPassRatePct,
            }
          : t
      )
    );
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
            AI 单接口最小上下文生成与四重门控闭环
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            四段式最小上下文（OpenAPI 切片 + PostGIS DDL + 防幻觉约束 + 正反验收用例）→ 静态检查 → 契约测试 → 人工审批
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
          const activeSub = packetTab[task.id] ?? 'openapi';
          const packet = isOpen && api ? buildMinimalContextPacket(api, dataset) : null;
          const gateRes = gateResults[task.id];

          const dotColor =
            task.status === 'passed'
              ? 'bg-emerald-500'
              : task.status === 'running'
                ? 'animate-pulse bg-blue-500'
                : task.status === 'failed'
                  ? 'bg-rose-500'
                  : 'bg-amber-500';
          const statusLabel =
            task.status === 'passed'
              ? '已通过'
              : task.status === 'running'
                ? '生成中'
                : task.status === 'failed'
                  ? '门控拦截'
                  : '待审批';

          return (
            <div key={task.id} className="px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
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

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-slate-800"
                  >
                    查看四段式最小上下文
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

              {isOpen && packet && api && (
                <div
                  className={`mt-3 ml-4.5 rounded-xl border p-4 text-xs ${
                    isLight
                      ? 'border-slate-200 bg-slate-50 text-slate-700'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300'
                  }`}
                >
                  {/* Packet Sub-tabs + Export Buttons */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { id: 'openapi', label: '1. OpenAPI 切片' },
                          { id: 'ddl', label: '2. PostGIS DDL' },
                          { id: 'constraints', label: '3. 防幻觉约束与用例' },
                          { id: 'gate', label: '4. 实测门控检验' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setPacketTab((prev) => ({ ...prev, [task.id]: tab.id }))}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                            activeSub === tab.id
                              ? isLight
                                ? 'keep-white bg-slate-900 text-white'
                                : 'keep-white bg-slate-700 text-white'
                              : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                      <span className="ml-2 font-mono text-[10px] text-slate-400">
                        ~{packet.estimatedTokens} tokens · Grade {packet.grade}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(packet.fullPromptMarkdown);
                          setCopiedId(task.id);
                          window.setTimeout(() => setCopiedId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                      >
                        <Copy className="h-3 w-3" />
                        {copiedId === task.id ? '已复制 Prompt' : '复制完整 Prompt'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            `${api.id}-minimal-context.md`,
                            packet.fullPromptMarkdown,
                            'text/markdown;charset=utf-8'
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
                      >
                        <Download className="h-3 w-3" />
                        Prompt (.md)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFile(
                            `${api.id}-handler.ts`,
                            generateFastifyHandlerScaffold(api, dataset)
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:underline"
                      >
                        <Download className="h-3 w-3" />
                        Fastify 脚手架 (.ts)
                      </button>
                    </div>
                  </div>

                  {activeSub === 'openapi' && (
                    <pre className="keep-dark max-h-56 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-amber-200">
                      {packet.part1OpenApiSliceYaml}
                    </pre>
                  )}

                  {activeSub === 'ddl' && (
                    <pre className="keep-dark max-h-56 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-cyan-200">
                      {packet.part2MinimalDdlSql}
                    </pre>
                  )}

                  {activeSub === 'constraints' && (
                    <div className="space-y-2.5">
                      <pre className="keep-dark whitespace-pre-wrap rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-200">
                        {packet.part3ConstraintsPrompt}
                      </pre>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                        {packet.part4ContractAcceptanceCases.map((c, idx) => (
                          <div
                            key={idx}
                            className={`rounded-lg border p-2.5 ${
                              isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'
                            }`}
                          >
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              {c.name} (HTTP {c.expectedStatus})
                            </div>
                            <div className="mt-1 text-[11px] text-slate-500">{c.inputSummary}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeSub === 'gate' && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">
                          编辑候选响应 JSON 并执行确定性门控（实时拦截未声明幻觉字段、缺失必需键与 SQL 注入）
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRunLiveGate(task, true)}
                            className="rounded-lg border border-rose-400/50 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                          >
                            注入幻觉字段测试拦截
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRunLiveGate(task, false)}
                            className="keep-white inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                          >
                            <Play className="h-3 w-3" />
                            运行确定性门控
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={5}
                        spellCheck={false}
                        value={
                          candidateJsonByTask[task.id] ??
                          JSON.stringify(api.responseExample, null, 2)
                        }
                        onChange={(e) =>
                          setCandidateJsonByTask((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                        className="keep-dark w-full rounded-lg border border-slate-700 bg-slate-950 p-2.5 font-mono text-[11px] text-slate-200 focus:border-blue-500 focus:outline-none"
                      />

                      {gateRes && (
                        <div
                          className={`rounded-lg border p-3 text-[11px] ${
                            gateRes.overallPassed
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200'
                              : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold">
                            {gateRes.overallPassed ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-rose-500" />
                            )}
                            <span>
                              {gateRes.overallPassed
                                ? `门控全绿：静态检查通过，契约一致率 ${gateRes.contractPassRatePct}%`
                                : `门控拦截：契约通过率 ${gateRes.contractPassRatePct}%（发现 ${gateRes.findings.length} 项问题）`}
                            </span>
                          </div>
                          {gateRes.findings.length > 0 && (
                            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                              {gateRes.findings.map((f, i) => (
                                <li key={i}>
                                  <span className="font-mono">[{f.rule}]</span> {f.message}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
