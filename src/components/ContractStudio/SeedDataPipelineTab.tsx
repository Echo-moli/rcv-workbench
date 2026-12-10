import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import type { ProvenanceTier } from '../../types/rcv';

interface Props {
  onJumpToContractApi?: (apiId: string) => void;
}

const TIER_DOT: Record<ProvenanceTier, string> = {
  端侧残留: 'bg-emerald-500',
  文献规则: 'bg-amber-500',
  公开数据: 'bg-blue-500',
};

export const SeedDataPipelineTab: React.FC<Props> = ({ onJumpToContractApi }) => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    setExpandedId(null);
  }, [dataset.metadata.projectName]);

  return (
    <div className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-slate-800'}`}>
      {dataset.seedDataPipeline.map((item) => {
        const isOpen = expandedId === item.id;
        return (
          <div key={item.id} className="py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${TIER_DOT[item.provenance]}`} />
                  <span
                    className={`text-sm font-medium ${
                      isLight ? 'text-slate-900' : 'text-slate-100'
                    }`}
                  >
                    {item.entity}
                  </span>
                  <span className="text-xs text-slate-400">· {item.provenance}</span>
                </div>
                <p className="mt-1 pl-4 text-xs text-slate-500">{item.sourceDetail}</p>
              </div>

              <div className="flex shrink-0 items-center gap-4 text-xs text-slate-500">
                <span className="font-mono">{item.recordCount} 条</span>
                <span className="font-mono">可信度 {Math.round(item.confidence * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : item.id)}
                  className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                >
                  {isOpen ? '收起样本' : '查看样本'}
                  {isOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {isOpen && (
              <div className="mt-3 pl-4">
                <div className="keep-dark rounded-xl bg-slate-950 p-3.5">
                  <pre className="overflow-x-auto font-mono text-xs text-slate-200">
                    {JSON.stringify(item.sampleJson, null, 2)}
                  </pre>
                </div>
                {item.apiIds.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-400">关联接口：</span>
                    {item.apiIds.map((apiId) => (
                      <button
                        key={apiId}
                        type="button"
                        onClick={() => onJumpToContractApi?.(apiId)}
                        className="font-mono text-blue-600 hover:underline"
                      >
                        {apiId}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
