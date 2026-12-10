import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  FileCode2,
  FolderOpen,
  Layers,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  SAMPLE_FRONTEND_BUNDLES,
  type SampleFrontendBundle,
  type UploadedRawFile,
} from '../../utils/multiFrontendAnalyzer';

interface UploadScannerBayProps {
  activeProjectName: string | null;
  isScanning: boolean;
  onFilesReady: (files: UploadedRawFile[], projectName: string) => void;
  onSelectSample: (bundle: SampleFrontendBundle) => void;
}

const ALLOWED_EXTENSIONS = new Set([
  '.js',
  '.ts',
  '.tsx',
  '.jsx',
  '.vue',
  '.wxml',
  '.wxss',
  '.css',
  '.scss',
  '.less',
  '.html',
  '.htm',
  '.json',
  '.wxs',
  '.map',
  '.har',
]);

const SKIP_SEGMENTS = ['node_modules/', '.git/', 'dist/', '.next/', '.nuxt/', 'build/', '__pycache__/'];
const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2MB per text file safety limit

function shouldAcceptFile(file: File, relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/').toLowerCase();
  if (SKIP_SEGMENTS.some((seg) => norm.includes(seg))) return false;
  if (file.size > MAX_FILE_BYTES) return false;
  const dotIdx = norm.lastIndexOf('.');
  if (dotIdx < 0) return false;
  const ext = norm.slice(dotIdx);
  return ALLOWED_EXTENSIONS.has(ext);
}

export const UploadScannerBay: React.FC<UploadScannerBayProps> = ({
  activeProjectName,
  isScanning,
  onFilesReady,
  onSelectSample,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadNote, setUploadNote] = useState<string | null>(null);

  const processFileList = async (rawList: FileList | File[]) => {
    const arr = Array.from(rawList);
    if (arr.length === 0) return;

    const accepted: UploadedRawFile[] = [];
    let skipped = 0;
    let inferredFolderName = '';

    for (const file of arr) {
      const webkitPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const relPath = webkitPath && webkitPath.length > 0 ? webkitPath : file.name;
      if (!inferredFolderName && webkitPath && webkitPath.includes('/')) {
        inferredFolderName = webkitPath.split('/')[0];
      }
      if (!shouldAcceptFile(file, relPath)) {
        skipped++;
        continue;
      }
      try {
        const content = await file.text();
        accepted.push({
          path: relPath.replace(/\\/g, '/'),
          content,
          size: file.size,
        });
      } catch {
        skipped++;
      }
    }

    if (accepted.length === 0) {
      setUploadNote('未检测到可解析的前端文本文件（支持 .js/.ts/.tsx/.vue/.wxml/.wxss/.css/.json/.map/.har）。');
      return;
    }

    const projectName =
      inferredFolderName ||
      (accepted.length === 1 ? accepted[0].path : `自定义前端工程 (${accepted.length} 文件)`);

    setUploadNote(
      `已读取 ${accepted.length} 个源码文件${skipped > 0 ? `（已自动跳过 ${skipped} 个无关/超大文件）` : ''}`
    );
    onFilesReady(accepted, projectName);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processFileList(e.dataTransfer.files);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
      {/* Left: Drag & Drop Multi-File / Folder Upload Bay */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`glass-panel relative flex flex-col justify-between rounded-2xl border-2 border-dashed p-5 transition-all lg:col-span-7 ${
          isDragOver
            ? 'border-cyan-400 bg-cyan-500/10 glow-cyan'
            : 'border-slate-700/80 hover:border-cyan-500/50'
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/35 bg-cyan-500/15 text-cyan-300">
                <Upload className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-100">
                  上传任意前端文件或整个工程文件夹
                </h2>
                <p className="text-[11px] text-slate-400">
                  100% 浏览器本地实时解析，代码不上传外部服务器 · 自动跳过 node_modules 与大体积图片
                </p>
              </div>
            </div>
          </div>

          {/* Supported Formats Strip */}
          <div className="mt-3.5 flex flex-wrap gap-1.5 text-[10px]">
            {[
              { label: '微信小程序 (.wxml/.wxss/.js/app.json)', cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300' },
              { label: 'React / Vue (.tsx/.jsx/.vue)', cls: 'border-cyan-500/35 bg-cyan-500/10 text-cyan-300' },
              { label: 'SourceMap 琥珀 (.js.map)', cls: 'border-amber-500/35 bg-amber-500/10 text-amber-300' },
              { label: 'HAR 抓包 (.har)', cls: 'border-violet-500/35 bg-violet-500/10 text-violet-300' },
            ].map((tag) => (
              <span key={tag.label} className={`rounded-full border px-2.5 py-0.5 font-medium ${tag.cls}`}>
                {tag.label}
              </span>
            ))}
          </div>
        </div>

        {/* Upload Action Buttons */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".js,.ts,.tsx,.jsx,.vue,.wxml,.wxss,.css,.scss,.less,.html,.json,.wxs,.map,.har"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void processFileList(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void processFileList(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={isScanning}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30 disabled:opacity-50 cursor-pointer"
          >
            <FileCode2 className="h-4 w-4" />
            <span>选择多个前端文件</span>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer"
          >
            <FolderOpen className="h-4 w-4" />
            <span>上传整个前端文件夹</span>
          </button>

          <span className="text-[11px] text-slate-400">或直接把文件拖进虚线框内</span>
        </div>

        {uploadNote && (
          <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>{uploadNote}</span>
          </div>
        )}
      </div>

      {/* Right: 3 Built-in Multi-Framework Sample Bundles */}
      <div className="glass-panel flex flex-col justify-between rounded-2xl p-4 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-amber-400" />
            <h3 className="text-xs font-bold text-slate-100">一键试测 · 多技术栈内置工程样本</h3>
          </div>
          <span className="font-mono text-[10px] text-slate-400">{SAMPLE_FRONTEND_BUNDLES.length} 套样本</span>
        </div>

        <div className="mt-2.5 space-y-2">
          {SAMPLE_FRONTEND_BUNDLES.map((bundle) => {
            const isActive = activeProjectName === bundle.name;
            return (
              <button
                key={bundle.id}
                type="button"
                onClick={() => {
                  setUploadNote(null);
                  onSelectSample(bundle);
                }}
                className={`group flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                  isActive
                    ? 'border-amber-400/60 bg-amber-500/15 glow-amber'
                    : 'border-slate-800 bg-slate-900/65 hover:border-cyan-400/50 hover:bg-slate-800/70'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-semibold text-slate-100">{bundle.name}</span>
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-cyan-300">
                      {bundle.files.length} 文件
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-400">{bundle.description}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-950/60 px-2 py-1 text-[10px] font-semibold text-amber-300 group-hover:border-amber-400/50">
                  <Sparkles className="h-3 w-3" />
                  {isActive ? '当前已载入' : '一键解析'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
