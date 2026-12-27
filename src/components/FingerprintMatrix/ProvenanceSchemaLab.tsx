import React, { useMemo, useState } from 'react';
import { Download, GitMerge, ShieldCheck, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import {
  mergeJsonSamplesToSchema,
  parseMultiSampleJsonInput,
} from '../../utils/jsonSchemaMerger';
import { buildProvOGraph } from '../../utils/provOBuilder';

const DEFAULT_TRACE_SAMPLES = JSON.stringify(
  [
    {
      code: 0,
      data: {
        id: 'poi-duanqiao',
        name: '断桥残雪',
        lat: 30.2591,
        lng: 120.1512,
        fenceRadiusMeters: 35,
        crowdLevel: 'moderate',
        audioUrl: '/api/v1/audio/poi-duanqiao/stream',
        discountTag: null,
      },
    },
    {
      code: 0,
      data: {
        id: 'poi-baidi',
        name: '白堤锦带桥',
        lat: 30.2598,
        lng: 120.1419,
        fenceRadiusMeters: 40,
        crowdLevel: 'low',
        audioUrl: '/api/v1/audio/poi-baidi/stream',
        discountTag: '免费开放',
        legacyNote: '端侧残留扩展字段',
      },
    },
    {
      code: 0,
      data: {
        id: 'poi-pinghuqiuyue',
        name: '平湖秋月',
        lat: 30.2543,
        lng: 120.1451,
        fenceRadiusMeters: 30,
        crowdLevel: 'high',
        audioUrl: '/api/v1/audio/poi-pinghuqiuyue/stream',
        discountTag: null,
      },
    },
  ],
  null,
  2
);

const DEFAULT_AST_FIELDS = 'id, name, lat, lng, fenceRadiusMeters, crowdLevel, audioUrl, ticketPrice';

export const ProvenanceSchemaLab: React.FC = () => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';

  const [rawSamples, setRawSamples] = useState<string>(DEFAULT_TRACE_SAMPLES);
  const [astFieldsText, setAstFieldsText] = useState<string>(DEFAULT_AST_FIELDS);
  const [provFilter, setProvFilter] = useState<'all' | 'api-contract' | 'reconstructability-decision' | 'seed-dataset'>('all');

  const parsedSamples = useMemo(() => parseMultiSampleJsonInput(rawSamples), [rawSamples]);
  const astFields = useMemo(
    () =>
      astFieldsText
        .split(/[,，\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [astFieldsText]
  );

  const mergeReport = useMemo(
    () => mergeJsonSamplesToSchema(parsedSamples.samples, astFields),
    [parsedSamples.samples, astFields]
  );

  const provDoc = useMemo(() => buildProvOGraph(dataset), [dataset]);

  const filteredProvEntities = useMemo(() => {
    return provDoc['@graph'].filter((node) => {
      const cat = node['rcv:entityCategory'] as string | undefined;
      if (!cat) return false;
      if (provFilter === 'all') return true;
      return cat === provFilter;
    });
  }, [provDoc, provFilter]);

  const handleDownloadJson = (filename: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      {/* Left: Multi-Sample JSON Schema Incremental Merger */}
      <div
        className={`flex flex-col rounded-2xl border p-5 ${
          isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <GitMerge className="h-4 w-4 text-blue-600" />
              <h3 className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                多样本 JSON Schema 增量合并器 (GenSON 范式)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              自动归并端侧缓存/截图 JSON：全量出现升为 required，局部出现降为可选，混合 null 自动标 nullable，并与 AST 消费字段交叉核验
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadJson('inferred-openapi-schema.json', mergeReport.schema)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Download className="h-3.5 w-3.5" />
            导出 Schema
          </button>
        </div>

        <div className="mt-3 space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              端侧 JSON 样本数组（可直接编辑或粘贴真实缓存）
            </label>
            <textarea
              value={rawSamples}
              onChange={(e) => setRawSamples(e.target.value)}
              rows={7}
              spellCheck={false}
              className="keep-dark w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-200 focus:border-blue-500 focus:outline-none"
            />
            {parsedSamples.error && (
              <div className="mt-1.5 flex items-center gap-1.5 text-xs text-rose-600">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>{parsedSamples.error}</span>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-500">
              前端 AST 消费响应字段（逗号分隔，用于三源交并比对）
            </label>
            <input
              type="text"
              value={astFieldsText}
              onChange={(e) => setAstFieldsText(e.target.value)}
              className={`w-full rounded-lg border px-3 py-1.5 font-mono text-xs focus:border-blue-500 focus:outline-none ${
                isLight
                  ? 'border-slate-200 bg-slate-50 text-slate-800'
                  : 'border-slate-700 bg-slate-950 text-slate-200'
              }`}
            />
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
              <div className="text-[10px] text-slate-500">合并样本</div>
              <div className="font-mono text-sm font-bold text-blue-600">{mergeReport.sampleCount}</div>
            </div>
            <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
              <div className="text-[10px] text-slate-500">双源一致</div>
              <div className="font-mono text-sm font-bold text-emerald-600">{mergeReport.alignedCount}</div>
            </div>
            <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
              <div className="text-[10px] text-slate-500">仅代码消费</div>
              <div className="font-mono text-sm font-bold text-amber-600">{mergeReport.codeOnlyCount}</div>
            </div>
            <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
              <div className="text-[10px] text-slate-500">类型确定率</div>
              <div className="font-mono text-sm font-bold text-slate-800 dark:text-slate-100">
                {Math.round(mergeReport.typeCertaintyRatio * 100)}%
              </div>
            </div>
          </div>

          {/* Field Inference Table */}
          <div className="max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-[11px]">
              <thead className={isLight ? 'bg-slate-50 text-slate-500' : 'bg-slate-950 text-slate-400'}>
                <tr>
                  <th className="px-3 py-2 font-medium">字段路径</th>
                  <th className="px-2 py-2 font-medium">推断类型</th>
                  <th className="px-2 py-2 font-medium">必填/出现率</th>
                  <th className="px-2 py-2 font-medium">AST 比对</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mergeReport.fields.map((f) => (
                  <tr key={f.path}>
                    <td className="px-3 py-1.5 font-mono font-medium text-slate-800 dark:text-slate-200">
                      {f.path}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-blue-600 dark:text-cyan-300">
                      {f.inferredType}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-slate-500">
                      {f.required ? 'required' : 'optional'} ({Math.round(f.presenceRatio * 100)}%)
                    </td>
                    <td className="px-2 py-1.5">
                      {f.diffStatus === 'aligned' && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> 一致
                        </span>
                      )}
                      {f.diffStatus === 'code_only' && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                          代码多(待补样例)
                        </span>
                      )}
                      {f.diffStatus === 'trace_only' && (
                        <span className="rounded bg-slate-500/15 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                          仅样例存在
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Right: W3C PROV-O JSON-LD Lineage Graph */}
      <div
        className={`flex flex-col rounded-2xl border p-5 ${
          isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <h3 className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                W3C PROV-O 血缘溯源图谱 (JSON-LD)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              严格落实「禁止把猜测写成事实」：所有契约断言、分级裁决与种子数据集均绑定 Entity → Activity → Agent 溯源三元组
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadJson('rcv-prov-o.jsonld', provDoc)}
            className="keep-white inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            导出 PROV-O (.jsonld)
          </button>
        </div>

        {/* PROV-O KPI Strip */}
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
            <div className="text-[10px] text-slate-500">prov:Entity</div>
            <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
              {provDoc.summary.entityCount}
            </div>
          </div>
          <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
            <div className="text-[10px] text-slate-500">prov:Activity</div>
            <div className="font-mono text-sm font-bold text-blue-600">
              {provDoc.summary.activityCount}
            </div>
          </div>
          <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
            <div className="text-[10px] text-slate-500">血缘推导边</div>
            <div className="font-mono text-sm font-bold text-emerald-600">
              {provDoc.summary.derivationLinkCount}
            </div>
          </div>
          <div className={`rounded-xl border p-2 ${isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-950/60'}`}>
            <div className="text-[10px] text-slate-500">平均置信度</div>
            <div className="font-mono text-sm font-bold text-amber-600">
              {Math.round(provDoc.summary.avgConfidence * 100)}%
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: '全部实体' },
              { id: 'api-contract', label: '接口契约' },
              { id: 'reconstructability-decision', label: '分级裁决' },
              { id: 'seed-dataset', label: '种子数据' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setProvFilter(f.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                provFilter === f.id
                  ? isLight
                    ? 'keep-white border-slate-900 bg-slate-900 text-white'
                    : 'keep-white border-slate-700 bg-slate-700 text-white'
                  : isLight
                    ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Entity Lineage List */}
        <div className="mt-3 max-h-[340px] flex-1 space-y-2 overflow-y-auto pr-1">
          {filteredProvEntities.map((node) => {
            const sources = Array.isArray(node['prov:wasDerivedFrom'])
              ? (node['prov:wasDerivedFrom'] as string[])
              : [];
            const conf = typeof node['rcv:confidence'] === 'number' ? node['rcv:confidence'] : null;
            const gateTripped = Boolean(node['rcv:safetyGateTriggered']);
            return (
              <div
                key={node['@id']}
                className={`rounded-xl border p-3 text-xs ${
                  isLight ? 'border-slate-200 bg-slate-50/60' : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    {node.label}
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    {conf !== null && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-300">
                        conf={conf}
                      </span>
                    )}
                    {gateTripped && (
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-700 dark:text-rose-300">
                        安全门控拦截
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-500">
                  @id: {node['@id']} · by: {String(node['prov:wasAttributedTo'] ?? '')}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {sources.map((src) => (
                    <span
                      key={src}
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                        isLight
                          ? 'border-slate-200 bg-white text-slate-600'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      ← {src}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
