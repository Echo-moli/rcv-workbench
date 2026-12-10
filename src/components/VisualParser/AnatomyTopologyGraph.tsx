import React, { useMemo, useState } from 'react';
import { Code2, X } from 'lucide-react';
import type { FrontendAnalysisResult, ParsedFileNode } from '../../utils/multiFrontendAnalyzer';

interface AnatomyTopologyGraphProps {
  result: FrontendAnalysisResult;
  themeMode: 'dark' | 'light';
  simpleMode?: boolean;
}

interface FlowNode {
  id: string;
  col: 0 | 1 | 2 | 3;
  label: string;
  sub: string;
  dotColor: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fileNode?: ParsedFileNode;
}

interface FlowLink {
  id: string;
  fromId: string;
  toId: string;
}

function shortName(p: string): string {
  const parts = p.split('/');
  if (parts.length <= 2) return p;
  return `${parts[parts.length - 2]}/${parts[parts.length - 1]}`;
}

export const AnatomyTopologyGraph: React.FC<AnatomyTopologyGraphProps> = ({
  result,
  themeMode,
}) => {
  const isLight = themeMode === 'light';
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<ParsedFileNode | null>(null);

  const { nodes, links, svgHeight } = useMemo(() => {
    const cleanFiles = result.files.filter((f) => !f.isVendor);
    const activeFiles = cleanFiles.length > 0 ? cleanFiles : result.files;
    const col0Files = activeFiles.filter((f) => f.category === 'pages').slice(0, 6);
    const col1Files = activeFiles.filter((f) => f.category !== 'pages').slice(0, 6);

    const entries = col0Files.length > 0 ? col0Files : activeFiles.slice(0, 4);
    const modules =
      col1Files.length > 0
        ? col1Files
        : activeFiles.filter((f) => !entries.some((e) => e.id === f.id)).slice(0, 6);

    const stateStorageItems: Array<{
      id: string;
      label: string;
      sub: string;
      filePath: string;
      isStorage: boolean;
    }> = [];
    const seenKeys = new Set<string>();
    result.states.forEach((s) => {
      if (stateStorageItems.length >= 4) return;
      const k = `st-${s.key}`;
      if (seenKeys.has(k)) return;
      seenKeys.add(k);
      stateStorageItems.push({
        id: `n-st-${s.id}`,
        label: s.key,
        sub: s.kind,
        filePath: s.filePath,
        isStorage: false,
      });
    });
    result.storages.forEach((st) => {
      if (stateStorageItems.length >= 7) return;
      const k = `kv-${st.key}`;
      if (seenKeys.has(k)) return;
      seenKeys.add(k);
      stateStorageItems.push({
        id: `n-kv-${st.id}`,
        label: st.key,
        sub: st.engine,
        filePath: st.filePath,
        isStorage: true,
      });
    });

    const apiItems = result.apis.slice(0, 7);

    const maxRows = Math.max(entries.length, modules.length, stateStorageItems.length, apiItems.length, 3);
    const rowH = 54;
    const topPad = 46;
    const height = Math.max(320, topPad + maxRows * rowH + 20);
    const colX = [16, 254, 494, 726];
    const colW = [196, 196, 186, 218];

    const builtNodes: FlowNode[] = [];
    const nodeByFilePath = new Map<string, string>();
    const nodeByFileId = new Map<string, string>();

    const placeCol = <T,>(
      items: T[],
      col: 0 | 1 | 2 | 3,
      build: (item: T, y: number) => FlowNode
    ) => {
      const totalH = items.length * rowH;
      const startY = topPad + Math.max(0, (height - topPad - 16 - totalH) / 2);
      items.forEach((item, idx) => {
        const y = startY + idx * rowH;
        builtNodes.push(build(item, y));
      });
    };

    placeCol(entries, 0, (f, y) => {
      const nid = `f-${f.id}`;
      nodeByFilePath.set(f.path, nid);
      nodeByFileId.set(f.id, nid);
      return {
        id: nid,
        col: 0,
        label: shortName(f.path),
        sub: `${f.loc} 行${f.fromSourceMap ? ' · 琥珀还原' : ''}`,
        dotColor: '#2563EB',
        x: colX[0],
        y,
        w: colW[0],
        h: 40,
        fileNode: f,
      };
    });

    placeCol(modules, 1, (f, y) => {
      const nid = `f-${f.id}`;
      nodeByFilePath.set(f.path, nid);
      nodeByFileId.set(f.id, nid);
      return {
        id: nid,
        col: 1,
        label: shortName(f.path),
        sub: `${f.category} · ${f.loc} 行`,
        dotColor: '#10B981',
        x: colX[1],
        y,
        w: colW[1],
        h: 40,
        fileNode: f,
      };
    });

    placeCol(stateStorageItems, 2, (item, y) => ({
      id: item.id,
      col: 2,
      label: item.label,
      sub: item.sub,
      dotColor: item.isStorage ? '#8B5CF6' : '#64748B',
      x: colX[2],
      y,
      w: colW[2],
      h: 40,
    }));

    placeCol(apiItems, 3, (api, y) => ({
      id: `api-${api.id}`,
      col: 3,
      label: `${api.method} ${api.normalizedPath}`,
      sub: `${api.kind} · ${Math.round(api.confidence * 100)}%`,
      dotColor: '#F59E0B',
      x: colX[3],
      y,
      w: colW[3],
      h: 40,
    }));

    const builtLinks: FlowLink[] = [];
    const linkSet = new Set<string>();
    const addLink = (fromId: string | undefined, toId: string | undefined) => {
      if (!fromId || !toId || fromId === toId) return;
      const key = `${fromId}->${toId}`;
      if (linkSet.has(key)) return;
      linkSet.add(key);
      builtLinks.push({ id: key, fromId, toId });
    };

    result.edges.forEach((edge) => {
      const fromId = nodeByFileId.get(edge.from) ?? nodeByFilePath.get(edge.from);
      const toId = nodeByFileId.get(edge.to) ?? nodeByFilePath.get(edge.to);
      addLink(fromId, toId);
    });

    stateStorageItems.forEach((item) => {
      addLink(nodeByFilePath.get(item.filePath), item.id);
    });

    apiItems.forEach((api) => {
      const apiNodeId = `api-${api.id}`;
      const srcFile = nodeByFilePath.get(api.filePath);
      const matchingState = stateStorageItems.find((s) => s.filePath === api.filePath);
      if (matchingState) {
        addLink(matchingState.id, apiNodeId);
      } else {
        const fallbackEntryId = entries[0] ? `f-${entries[0].id}` : undefined;
        addLink(srcFile ?? fallbackEntryId, apiNodeId);
      }
    });

    return { nodes: builtNodes, links: builtLinks, svgHeight: height };
  }, [result]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, FlowNode>();
    nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [nodes]);

  const activeNodeId = hoveredNodeId ?? (selectedFile ? `f-${selectedFile.id}` : null);
  const connectedNodeIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeNodeId) return set;
    set.add(activeNodeId);
    links.forEach((l) => {
      if (l.fromId === activeNodeId) set.add(l.toId);
      if (l.toId === activeNodeId) set.add(l.fromId);
    });
    return set;
  }, [activeNodeId, links]);

  const colHeaders = [
    { x: 114, label: '页面与入口' },
    { x: 352, label: '组件与模块' },
    { x: 587, label: '状态与本地缓存' },
    { x: 835, label: '反推后端接口' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>悬停任意节点高亮上下游调用关系，点击文件节点可查看源码切片</span>
        <span className="font-mono">{nodes.length} 节点 · {links.length} 条连线</span>
      </div>

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 960 ${svgHeight}`} className="h-auto w-full min-w-[760px] select-none">
          {/* Calm Column Headers */}
          {colHeaders.map((h) => (
            <g key={h.label}>
              <text
                x={h.x}
                y={22}
                textAnchor="middle"
                fill={isLight ? '#475569' : '#94A3B8'}
                fontSize={11.5}
                fontWeight={600}
              >
                {h.label}
              </text>
              <line
                x1={h.x - 86}
                y1={31}
                x2={h.x + 86}
                y2={31}
                stroke={isLight ? '#E2E8F0' : '#334155'}
                strokeWidth={1}
              />
            </g>
          ))}

          {/* Calm Curved Links */}
          {links.map((l) => {
            const src = nodeMap.get(l.fromId);
            const dst = nodeMap.get(l.toId);
            if (!src || !dst) return null;

            const forward = src.x <= dst.x;
            const x1 = forward ? src.x + src.w : src.x;
            const y1 = src.y + src.h / 2;
            const x2 = forward ? dst.x : dst.x + dst.w;
            const y2 = dst.y + dst.h / 2;
            const mx = (x1 + x2) / 2;
            const pathD = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;

            const isHighlighted =
              !activeNodeId || l.fromId === activeNodeId || l.toId === activeNodeId;

            return (
              <path
                key={l.id}
                d={pathD}
                fill="none"
                stroke={isHighlighted && activeNodeId ? '#2563EB' : isLight ? '#CBD5E1' : '#475569'}
                strokeWidth={isHighlighted && activeNodeId ? 2 : 1.25}
                strokeOpacity={!activeNodeId ? 0.8 : isHighlighted ? 0.95 : 0.2}
              />
            );
          })}

          {/* Calm Flat Nodes with Subtle Status Dots */}
          {nodes.map((n) => {
            const isSelected = activeNodeId === n.id;
            const isConnected = !activeNodeId || connectedNodeIds.has(n.id);
            const displayLabel = n.label.length > 24 ? `${n.label.slice(0, 23)}…` : n.label;

            return (
              <g
                key={n.id}
                transform={`translate(${n.x}, ${n.y})`}
                onMouseEnter={() => setHoveredNodeId(n.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                onClick={() => {
                  if (n.fileNode) setSelectedFile(n.fileNode);
                }}
                className={n.fileNode ? 'cursor-pointer' : 'cursor-default'}
                style={{ opacity: isConnected ? 1 : 0.32 }}
              >
                <rect
                  width={n.w}
                  height={n.h}
                  rx={10}
                  fill={
                    isLight
                      ? isSelected
                        ? '#EFF6FF'
                        : '#FFFFFF'
                      : isSelected
                        ? '#1E3A5F'
                        : '#0F172A'
                  }
                  stroke={isSelected ? '#2563EB' : isLight ? '#E2E8F0' : '#334155'}
                  strokeWidth={isSelected ? 1.8 : 1}
                />
                <circle cx={14} cy={14} r={3.5} fill={n.dotColor} />
                <text
                  x={24}
                  y={17}
                  fill={isLight ? '#0F172A' : '#F1F5F9'}
                  fontSize={10.5}
                  fontWeight={600}
                  className="font-mono"
                >
                  {displayLabel}
                </text>
                <text
                  x={24}
                  y={32}
                  fill={isLight ? '#64748B' : '#94A3B8'}
                  fontSize={9}
                  className="font-mono"
                >
                  {n.sub}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Optional Clean Inline Code Drawer */}
      {selectedFile && (
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs">
              <Code2 className="h-4 w-4 text-blue-600" />
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {selectedFile.path}
              </span>
              <span className="text-slate-500">
                {selectedFile.loc} 行 · 接口 {selectedFile.apiCount} · 状态 {selectedFile.stateCount}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFile(null)}
              className="rounded-lg p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="关闭预览"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <pre className="keep-dark max-h-48 overflow-auto rounded-xl bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
            {selectedFile.snippet || '// 空文件'}
          </pre>
        </div>
      )}
    </div>
  );
};
