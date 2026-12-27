import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Compass, Download, ShieldCheck } from 'lucide-react';
import { useWorkbench } from '../../store/WorkbenchContext';
import {
  DEFAULT_WESTLAKE_GEOFENCE,
  SAMPLE_SEED_POI_RECORDS,
  generatePostgisSeedSql,
  haversineDistanceMeters,
  normalizeToGcj02,
  runSeedPipelineAudit,
  type GisCrs,
} from '../../utils/gisCoordPipeline';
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

  // Interactive GIS Coordinate Converter (WGS-84 / BD-09 -> GCJ-02)
  const [inputLat, setInputLat] = useState<string>('30.2598');
  const [inputLng, setInputLng] = useState<string>('120.1419');
  const [inputCrs, setInputCrs] = useState<GisCrs>('WGS-84');

  useEffect(() => {
    setExpandedId(null);
  }, [dataset.metadata.projectName]);

  const auditReport = useMemo(
    () => runSeedPipelineAudit(SAMPLE_SEED_POI_RECORDS, DEFAULT_WESTLAKE_GEOFENCE),
    []
  );

  const liveConverted = useMemo(() => {
    const lat = Number(inputLat);
    const lng = Number(inputLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const gcj = normalizeToGcj02(lat, lng, inputCrs);
    const shift = haversineDistanceMeters({ lat, lng }, gcj);
    return { gcj, shift };
  }, [inputLat, inputLng, inputCrs]);

  const handleDownloadSeedSql = () => {
    const sql = generatePostgisSeedSql(auditReport);
    const blob = new Blob([sql], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rcv-seed-postgis-gcj02.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Interactive 5-Step Seed Pipeline Auditor & GIS Coordinate Normalizer */}
      <div
        className={`rounded-xl border p-4 ${
          isLight ? 'border-slate-200 bg-slate-50/70' : 'border-slate-800 bg-slate-950/60'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span>五步种子数据管道四项一致性审计 &amp; GIS 坐标系归一化 (WGS-84 / BD-09 → GCJ-02)</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              批次 SHA-256 指纹：<code className="font-mono">{auditReport.batchSha256.slice(0, 24)}...</code> · 开源纠偏均值误差约 8.9m（论文如实披露）
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSeedSql}
            className="keep-white inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            导出 PostGIS 种子 SQL
          </button>
        </div>

        {/* 4 Consistency Checks Strip */}
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className={`rounded-lg border p-2.5 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'}`}>
            <div className="text-[10px] text-slate-500">1. 景区围栏边界校验</div>
            <div className="mt-1 flex items-center gap-1 font-mono text-xs font-bold text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {auditReport.geofencePassCount}/{auditReport.totalRecords} 通过
            </div>
          </div>
          <div className={`rounded-lg border p-2.5 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'}`}>
            <div className="text-[10px] text-slate-500">2. 路线外键完整性</div>
            <div className="mt-1 flex items-center gap-1 font-mono text-xs font-bold text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {auditReport.fkPassCount}/{auditReport.totalRecords} 通过
            </div>
          </div>
          <div className={`rounded-lg border p-2.5 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'}`}>
            <div className="text-[10px] text-slate-500">3. 媒体 URL 协议核验</div>
            <div className="mt-1 flex items-center gap-1 font-mono text-xs font-bold text-emerald-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {auditReport.mediaPassCount}/{auditReport.totalRecords} 通过
            </div>
          </div>
          <div className={`rounded-lg border p-2.5 ${isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'}`}>
            <div className="text-[10px] text-slate-500">4. 三级溯源 &amp; 置信度</div>
            <div className="mt-1 flex items-center gap-1 font-mono text-xs font-bold text-blue-600">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {auditReport.integrityPct}% 完整
            </div>
          </div>
        </div>

        {/* Live GIS Coordinate Converter Tool */}
        <div
          className={`mt-3 flex flex-wrap items-center gap-3 rounded-lg border p-3 text-xs ${
            isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-900'
          }`}
        >
          <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
            <Compass className="h-3.5 w-3.5 text-blue-600" />
            实时纠偏器：
          </span>
          <select
            aria-label="源坐标系"
            value={inputCrs}
            onChange={(e) => setInputCrs(e.target.value as GisCrs)}
            className={`rounded-md border px-2 py-1 font-mono text-xs ${
              isLight ? 'border-slate-200 bg-slate-50 text-slate-800' : 'border-slate-700 bg-slate-800 text-slate-200'
            }`}
          >
            <option value="WGS-84">WGS-84 (OSM/GPS)</option>
            <option value="BD-09">BD-09 (百度)</option>
            <option value="GCJ-02">GCJ-02 (微信/高德)</option>
          </select>
          <input
            type="text"
            aria-label="纬度"
            value={inputLat}
            onChange={(e) => setInputLat(e.target.value)}
            className={`w-24 rounded-md border px-2 py-1 font-mono text-xs ${
              isLight ? 'border-slate-200 bg-white text-slate-800' : 'border-slate-700 bg-slate-950 text-slate-200'
            }`}
            placeholder="lat"
          />
          <input
            type="text"
            aria-label="经度"
            value={inputLng}
            onChange={(e) => setInputLng(e.target.value)}
            className={`w-24 rounded-md border px-2 py-1 font-mono text-xs ${
              isLight ? 'border-slate-200 bg-white text-slate-800' : 'border-slate-700 bg-slate-950 text-slate-200'
            }`}
            placeholder="lng"
          />
          {liveConverted && (
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
              → GCJ-02 ({liveConverted.gcj.lat}, {liveConverted.gcj.lng}) · 消除偏移{' '}
              <strong>{liveConverted.shift} m</strong>
            </span>
          )}
        </div>
      </div>

      {/* Provenance Seed Datasets List */}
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
    </div>
  );
};
