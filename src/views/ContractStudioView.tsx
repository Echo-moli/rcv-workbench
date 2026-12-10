import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useWorkbench } from '../store/WorkbenchContext';
import { OpenApiMockTab } from '../components/ContractStudio/OpenApiMockTab';
import { AiLoopBoardTab } from '../components/ContractStudio/AiLoopBoardTab';
import { ArchitectureRadarTab } from '../components/ContractStudio/ArchitectureRadarTab';
import { SeedDataPipelineTab } from '../components/ContractStudio/SeedDataPipelineTab';

type ContractSubTab = 'mock' | 'ai' | 'arch_seed';
type ArchSeedSubTab = 'architecture' | 'seed';

const TABS: { id: ContractSubTab; label: string }[] = [
  { id: 'mock', label: '接口模拟测试' },
  { id: 'ai', label: 'AI 生成后端' },
  { id: 'arch_seed', label: '架构与数据溯源' },
];

export const ContractStudioView: React.FC = () => {
  const { selectApi, setActiveTab, systemResurrected, setSystemResurrected, themeMode } =
    useWorkbench();
  const [subTab, setSubTab] = useState<ContractSubTab>('mock');
  const [archSeedTab, setArchSeedTab] = useState<ArchSeedSubTab>('architecture');
  const isLight = themeMode === 'light';

  const handleJumpToContractApi = (apiId: string) => {
    selectApi(apiId);
    setSubTab('mock');
  };

  return (
    <section>
      {/* Single Clean Top Row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Neutral 3-Pill Segmented Control */}
        <div
          className={`inline-flex items-center gap-1 rounded-xl border p-1 ${
            isLight
              ? 'border-slate-200 bg-white shadow-xs'
              : 'border-slate-800 bg-slate-900'
          }`}
          role="tablist"
        >
          {TABS.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? isLight
                      ? 'keep-white bg-slate-900 text-white'
                      : 'keep-white bg-slate-700 text-white'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Right: Compact Mock Status Toggle + ONE Primary Blue Button */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSystemResurrected(!systemResurrected)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                systemResurrected ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            {systemResurrected ? '模拟后端运行中' : '模拟后端：未开启'}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('verify')}
            className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <span>下一步：验收报告</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Active Workspace (Fits cleanly inside 100vh) */}
      {subTab === 'mock' && <OpenApiMockTab />}
      {subTab === 'ai' && <AiLoopBoardTab onJumpToContractApi={handleJumpToContractApi} />}
      {subTab === 'arch_seed' && (
        <div
          className={`flex h-[calc(100vh-145px)] flex-col overflow-hidden rounded-2xl border ${
            isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
          }`}
        >
          {/* Internal 2-Pill Toggle */}
          <div
            className={`flex items-center justify-between border-b px-6 py-3 ${
              isLight ? 'border-slate-200' : 'border-slate-800'
            }`}
          >
            <div
              className={`inline-flex items-center gap-1 rounded-lg p-1 ${
                isLight ? 'bg-slate-100' : 'bg-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setArchSeedTab('architecture')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  archSeedTab === 'architecture'
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'keep-white bg-slate-700 text-white'
                    : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                云开发 vs 自建对比
              </button>
              <button
                type="button"
                onClick={() => setArchSeedTab('seed')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  archSeedTab === 'seed'
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'keep-white bg-slate-700 text-white'
                    : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                三级种子数据来源
              </button>
            </div>
            <span className="text-xs text-slate-400">
              {archSeedTab === 'architecture'
                ? '轻量自建综合领先，彻底避免服务器到期失活'
                : '全部演示数据均标明出处，零凭空编造'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {archSeedTab === 'architecture' ? (
              <ArchitectureRadarTab />
            ) : (
              <SeedDataPipelineTab onJumpToContractApi={handleJumpToContractApi} />
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default ContractStudioView;
