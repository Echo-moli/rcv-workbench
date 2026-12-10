import React from 'react';
import { ArrowRight, Box } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import { CATEGORY_COLORS } from './cityLayout';

export const CityInspectorPanel: React.FC = () => {
  const {
    dataset,
    themeMode,
    selectedModule,
    selectModule,
    jumpToViewWithEntity,
  } = useWorkbench();

  const isLight = themeMode === 'light';

  if (!selectedModule) {
    const sampleMod = dataset.modules[0];
    return (
      <aside
        className={`flex h-full flex-col items-center justify-center rounded-2xl border p-6 text-center ${
          isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
        }`}
      >
        <Box className="h-7 w-7 text-slate-400" />
        <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          点击任意大楼查看详情
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
          每栋楼代表一个前端代码文件，楼高对应代码体量。
        </p>
        {sampleMod && (
          <button
            type="button"
            onClick={() => selectModule(sampleMod.id)}
            className={`mt-4 max-w-full truncate rounded-lg border px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              isLight
                ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            先看看「{sampleMod.name}」
          </button>
        )}
      </aside>
    );
  }

  const catInfo = CATEGORY_COLORS[selectedModule.category] ?? CATEGORY_COLORS.pages;
  const linkedApis = dataset.apiEndpoints.filter((a) => selectedModule.apiIds.includes(a.id));

  return (
    <aside
      className={`flex h-full flex-col rounded-2xl border p-5 ${
        isLight ? 'border-slate-200 bg-white shadow-xs' : 'border-slate-800 bg-slate-900'
      }`}
    >
      {/* Header */}
      <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: catInfo.hex }} />
          <span>{catInfo.label}</span>
          <span>·</span>
          <span className="font-mono">{selectedModule.loc} 行</span>
        </div>
        <h3
          className="mt-1.5 truncate font-mono text-sm font-semibold text-slate-900 dark:text-slate-100"
          title={selectedModule.name}
        >
          {selectedModule.name}
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {selectedModule.summary}
        </p>
      </div>

      {/* Called APIs List */}
      <div className="mt-4 flex-1 overflow-y-auto">
        <div className="text-xs font-medium text-slate-500">
          调用的后端接口（{linkedApis.length}）
        </div>
        {linkedApis.length > 0 ? (
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800/80">
            {linkedApis.map((api) => (
              <li key={api.id} className="py-2.5">
                <div className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                  {api.summary}
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500">
                  <span className="mr-1.5 font-semibold text-blue-600">{api.method}</span>
                  {api.path}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-slate-400">纯前端辅助文件，不直接调用后端接口。</p>
        )}
      </div>

      {/* Single Clean Action Link */}
      <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
        <button
          type="button"
          onClick={() =>
            jumpToViewWithEntity('contract', {
              moduleId: selectedModule.id,
              apiId: selectedModule.apiIds[0] ?? null,
            })
          }
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white keep-white transition hover:bg-blue-700 cursor-pointer"
        >
          <span>去复活后端</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
};
