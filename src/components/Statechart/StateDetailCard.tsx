import React from 'react';
import { FileCode2, Globe, ArrowUpRight, Layers } from 'lucide-react';
import type {
  ApiEndpoint,
  MiniProgramModule,
  StatechartNode,
  UiProbeElement,
  WorkbenchTab,
} from '../../types/rcv';

interface StateDetailCardProps {
  stateNode: StatechartNode | null;
  module: MiniProgramModule | null;
  apis: ApiEndpoint[];
  uiElements: UiProbeElement[];
  onJump: (
    tab: WorkbenchTab,
    entity?: {
      moduleId?: string | null;
      apiId?: string | null;
      stateId?: string | null;
      uiId?: string | null;
    }
  ) => void;
}

const GROUP_LABEL: Record<StatechartNode['group'], string> = {
  discovery: '景区发现',
  navigation: '地图导航',
  audio: '语音讲解',
  offline: '离线容灾',
  user: '用户足迹',
};

export const StateDetailCard: React.FC<StateDetailCardProps> = ({
  stateNode,
  module,
  apis,
  uiElements,
  onJump,
}) => {
  if (!stateNode) {
    return (
      <div className="glass-panel flex h-full items-center justify-center rounded-2xl p-6 text-xs text-slate-400">
        点击左侧流程节点查看说明
      </div>
    );
  }

  return (
    <aside className="glass-panel flex h-full flex-col overflow-y-auto rounded-2xl p-5">
      {/* State Title & Plain Role */}
      <div className="pb-4">
        <span className="inline-block rounded-md bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
          {GROUP_LABEL[stateNode.group] ?? '业务状态'}
        </span>
        <h3 className="mt-2 text-base font-semibold text-slate-100">{stateNode.label}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{stateNode.description}</p>
      </div>

      <div className="divide-y divide-slate-800/70 border-t border-slate-800/70">
        {/* Owning File */}
        <div className="py-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
            <FileCode2 className="h-3.5 w-3.5 text-blue-500" />
            <span>所在代码文件</span>
          </div>
          <div className="mt-1.5 break-all font-mono text-xs text-slate-200">
            {module?.path ?? stateNode.moduleId}
          </div>
        </div>

        {/* Linked APIs */}
        <div className="py-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
            <Globe className="h-3.5 w-3.5 text-blue-500" />
            <span>关联后端接口 ({apis.length})</span>
          </div>
          {apis.length > 0 ? (
            <div className="mt-2 space-y-2">
              {apis.map((api) => (
                <button
                  key={api.id}
                  type="button"
                  onClick={() =>
                    onJump('contract', {
                      apiId: api.id,
                      stateId: stateNode.id,
                      moduleId: stateNode.moduleId,
                    })
                  }
                  className="flex w-full items-center justify-between rounded-xl border border-slate-800/80 px-3 py-2 text-left transition hover:border-blue-500/60"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-slate-200">{api.summary}</div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                      {api.method} {api.path}
                    </div>
                  </div>
                  <ArrowUpRight className="ml-2 h-3.5 w-3.5 shrink-0 text-blue-500" />
                </button>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-500">纯前端本地状态，无后端请求。</p>
          )}
        </div>

        {/* Linked UI Elements */}
        {uiElements.length > 0 && (
          <div className="py-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-400">
              <Layers className="h-3.5 w-3.5 text-blue-500" />
              <span>关联界面元素</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {uiElements.map((ui) => (
                <button
                  key={ui.id}
                  type="button"
                  onClick={() =>
                    onJump('ct', {
                      uiId: ui.id,
                      stateId: stateNode.id,
                      moduleId: stateNode.moduleId,
                      apiId: ui.apiId ?? apis[0]?.id ?? null,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 px-2.5 py-1 text-xs text-slate-300 transition hover:border-blue-500/60 hover:text-blue-500"
                >
                  <span>{ui.label}</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
