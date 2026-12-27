import React, { useMemo } from 'react';
import { Download, Package, X, CheckCircle2 } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import { buildProvOGraph } from '../../utils/provOBuilder';
import {
  buildOpenApi303,
  generateAclArtifacts,
  lintOpenApiSpec,
  toCleanYaml,
} from '../../utils/openApiGovernance';
import {
  DEFAULT_WESTLAKE_GEOFENCE,
  SAMPLE_SEED_POI_RECORDS,
  generatePostgisSeedSql,
  runSeedPipelineAudit,
} from '../../utils/gisCoordPipeline';
import {
  DEFAULT_ABLATION_PAIRS,
  DEFAULT_CONTROLLED_PAIRS,
  DEFAULT_SUS_RESPONSES,
  computeSusSummary,
  exportEmpiricalReportMarkdown,
  wilcoxonSignedRankExact,
} from '../../utils/empiricalStats';
import {
  generateAutomator2026Kit,
  generateDrIacPack,
} from '../../utils/platformArtifacts';

interface Props {
  open: boolean;
  onClose: () => void;
}

function triggerDownload(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const PlatformExportModal: React.FC<Props> = ({ open, onClose }) => {
  const { dataset, themeMode } = useWorkbench();
  const isLight = themeMode === 'light';

  const bundleItems = useMemo(() => {
    if (!open) return [];
    const openApiDoc = buildOpenApi303(dataset);
    const openApiYaml = toCleanYaml(openApiDoc);
    const lint = lintOpenApiSpec(openApiDoc);
    const provDoc = buildProvOGraph(dataset);
    const acl = generateAclArtifacts(dataset);
    const seedAudit = runSeedPipelineAudit(SAMPLE_SEED_POI_RECORDS, DEFAULT_WESTLAKE_GEOFENCE);
    const seedSql = generatePostgisSeedSql(seedAudit);
    const drPack = generateDrIacPack(dataset);
    const autoKit = generateAutomator2026Kit(dataset);
    const empiricalMd = exportEmpiricalReportMarkdown({
      projectName: dataset.metadata.miniProgramName || dataset.metadata.projectName,
      controlledStats: wilcoxonSignedRankExact(
        DEFAULT_CONTROLLED_PAIRS.map((r) => r.baselineValue),
        DEFAULT_CONTROLLED_PAIRS.map((r) => r.treatmentValue)
      ),
      ablationStats: wilcoxonSignedRankExact(
        DEFAULT_ABLATION_PAIRS.map((r) => r.baselineValue),
        DEFAULT_ABLATION_PAIRS.map((r) => r.treatmentValue)
      ),
      susSummary: computeSusSummary(DEFAULT_SUS_RESPONSES),
    });

    return [
      {
        stage: 'R 阶段',
        name: 'W3C PROV-O 溯源图谱',
        filename: 'rcv-prov-o.jsonld',
        desc: `${provDoc.summary.entityCount} 个实体 · ${provDoc.summary.derivationLinkCount} 条血缘边 · 平均置信度 ${Math.round(provDoc.summary.avgConfidence * 100)}%`,
        content: JSON.stringify(provDoc, null, 2),
        mime: 'application/ld+json;charset=utf-8',
      },
      {
        stage: 'R 阶段',
        name: '标准 RcvDataset 工程快照',
        filename: 'rcv-dataset.json',
        desc: `${dataset.modules.length} 模块 · ${dataset.apiEndpoints.length} 接口 · 可随时重新导入工作台`,
        content: JSON.stringify(dataset, null, 2),
        mime: 'application/json;charset=utf-8',
      },
      {
        stage: 'C 阶段',
        name: 'OpenAPI 3.0.3 契约规格 (含溯源扩展)',
        filename: 'openapi-3.0.3.yaml',
        desc: `Spectral 评分 ${lint.score}/100 · 支持 Prism Mock/Proxy 与 Schemathesis`,
        content: openApiYaml,
        mime: 'text/yaml;charset=utf-8',
      },
      {
        stage: 'C 阶段',
        name: 'ACL 防腐适配中间件 (Fastify TS)',
        filename: 'legacy-acl-middleware.ts',
        desc: '兼容遗留前端字段与错误码，支持 MOCK / ADAPTED_V1 / CANARY_V2 灰度切流',
        content: acl.fastifyMiddlewareTs,
        mime: 'text/typescript;charset=utf-8',
      },
      {
        stage: 'C 阶段',
        name: 'PostGIS 归一化种子数据 SQL (GCJ-02)',
        filename: 'rcv-seed-postgis-gcj02.sql',
        desc: `四项一致性 ${seedAudit.integrityPct}% · SHA-256 ${seedAudit.batchSha256.slice(0, 12)}...`,
        content: seedSql,
        mime: 'text/sql;charset=utf-8',
      },
      {
        stage: 'V 阶段',
        name: '3-2-1 容灾 Docker Compose 编排',
        filename: 'docker-compose.yml',
        desc: 'PostGIS 16 + Fastify API + Prism 校验代理一键编排',
        content: drPack.dockerComposeYml,
        mime: 'text/yaml;charset=utf-8',
      },
      {
        stage: 'V 阶段',
        name: '一键毁灭性灾备恢复脚本',
        filename: 'dr-restore.sh',
        desc: '幂等拉取 rclone crypt 备份、校验 SHA-256、恢复 PostGIS 并探活',
        content: drPack.drRestoreSh,
        mime: 'text/x-shellscript;charset=utf-8',
      },
      {
        stage: 'V 阶段',
        name: autoKit.title,
        filename: autoKit.launcherFilename,
        desc: autoKit.subtitle,
        content: autoKit.compatLauncherMjs,
        mime: 'text/javascript;charset=utf-8',
      },
      {
        stage: 'V 阶段',
        name: 'Baltes 2026 实证统计与 SUS 评估报告',
        filename: 'empirical-report-baltes2026.md',
        desc: '精确双尾 Wilcoxon + Cliff δ + SUS + 效度威胁声明 Markdown 报告',
        content: empiricalMd,
        mime: 'text/markdown;charset=utf-8',
      },
    ];
  }, [dataset, open]);

  if (!open) return null;

  const handleDownloadAllBundle = () => {
    const manifest = {
      exportedAt: new Date().toISOString(),
      projectName: dataset.metadata.miniProgramName || dataset.metadata.projectName,
      files: Object.fromEntries(bundleItems.map((i) => [i.filename, i.content])),
    };
    triggerDownload(
      'rcv-platform-full-bundle.json',
      JSON.stringify(manifest, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        className={`flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isLight ? 'border-slate-200 bg-white' : 'border-slate-700 bg-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            isLight ? 'border-slate-200' : 'border-slate-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="keep-white flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Package className="h-4 w-4" />
            </div>
            <div>
              <h2 className={`text-sm font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                RCV 全阶段工程资产导出中心
              </h2>
              <p className="text-xs text-slate-500">
                当前项目：{dataset.metadata.miniProgramName || dataset.metadata.projectName} · 所有产物均由平台引擎实时生成
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="关闭导出弹窗"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-5 pb-7">
          {bundleItems.map((item) => (
            <div
              key={item.filename}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                isLight ? 'border-slate-200 bg-slate-50/50' : 'border-slate-800 bg-slate-950/50'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-blue-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:text-blue-300">
                    {item.stage}
                  </span>
                  <span className={`text-xs font-semibold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                    {item.name}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">{item.filename}</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{item.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => triggerDownload(item.filename, item.content, item.mime)}
                className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  isLight
                    ? 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                下载
              </button>
            </div>
          ))}
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5 ${
            isLight ? 'border-slate-200 bg-slate-50/60' : 'border-slate-800 bg-slate-950/40'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
            命令行支持任意前端：<code className="font-mono">npm run analyze -- &lt;React/Vue/小程序目录&gt;</code>
          </span>
          <button
            type="button"
            onClick={handleDownloadAllBundle}
            className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            打包导出全套工程资产 (.json)
          </button>
        </div>
      </div>
    </div>
  );
};
