import React from 'react';
import {
  Wifi,
  BatteryFull,
  Signal,
  Search,
  CloudSun,
  MapPin,
  Navigation,
  Volume2,
  Play,
  Pause,
  Award,
  Camera,
  Download,
  WifiOff,
  CheckCircle2,
  Clock,
  Compass,
  Home,
  Map as MapIcon,
  Landmark,
  HardDriveDownload,
  AlertOctagon,
  ServerCrash,
  Archive,
} from 'lucide-react';
import type { MiniProgramPage, UiProbeElement } from '../../types/rcv';

interface MiniProgramPhoneProps {
  pages: MiniProgramPage[];
  activePage: MiniProgramPage;
  onSelectPage: (pageId: string) => void;
  selectedUiId: string | null;
  onSelectUi: (uiId: string) => void;
  systemResurrected: boolean;
}

const PAGE_TAB_META: Record<string, { shortLabel: string; icon: React.ReactNode }> = {
  'page-home': { shortLabel: '导览首页', icon: <Home className="h-3.5 w-3.5" /> },
  'page-map': { shortLabel: '智慧地图', icon: <MapIcon className="h-3.5 w-3.5" /> },
  'page-poi': { shortLabel: '景点讲解', icon: <Landmark className="h-3.5 w-3.5" /> },
  'page-offline': { shortLabel: '离线足迹', icon: <HardDriveDownload className="h-3.5 w-3.5" /> },
};

const DeadBackendBanner: React.FC = () => (
  <div className="mx-3 mt-2 flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/80 px-2.5 py-1.5 text-rose-100">
    <ServerCrash className="h-4 w-4 shrink-0 text-rose-400" />
    <div className="min-w-0 leading-tight">
      <div className="text-[10px] font-semibold text-rose-200">服务器连接失败 (502)</div>
      <div className="text-[8.5px] text-rose-300/85">原云实例已销毁 · 后端接口失联</div>
    </div>
  </div>
);

/* ==================== DEAD / BROKEN BACKEND SCREENS ==================== */

const DeadHomeScreen: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-[#170E14] to-[#0D0C12] text-slate-100 select-none">
    <DeadBackendBanner />

    <div className="mx-3 mt-2 flex h-8 items-center justify-between rounded-xl border border-rose-500/30 bg-slate-950/75 px-2.5 text-[10px] text-slate-400">
      <span className="flex items-center gap-1.5 truncate">
        <Search className="h-3.5 w-3.5 text-rose-400/70 shrink-0" />
        <span>搜索不可用（查询接口失联）</span>
      </span>
    </div>

    <div className="mx-3 mt-2 flex h-8 items-center rounded-xl border border-amber-500/30 bg-amber-950/30 px-2.5 text-[10px] text-amber-300/90">
      <AlertOctagon className="mr-1.5 h-3.5 w-3.5 text-amber-400 shrink-0" />
      <span>气象预警接口超时</span>
    </div>

    <div className="mx-3 mt-2.5 overflow-hidden rounded-2xl border border-dashed border-rose-500/40 bg-slate-950/75 p-3">
      <div className="flex h-20 flex-col items-center justify-center rounded-xl bg-rose-950/25 text-center">
        <WifiOff className="h-5 w-5 text-rose-400 mb-1" />
        <div className="text-[11px] font-semibold text-rose-200">景区列表加载失败</div>
        <div className="mt-0.5 font-mono text-[9px] text-rose-400/80">
          GET /api/v1/scenics → 502
        </div>
      </div>
      <div className="mt-2 space-y-1.5">
        <div className="h-2 w-2/3 rounded bg-slate-800/80" />
        <div className="h-2 w-1/2 rounded bg-slate-800/50" />
      </div>
    </div>

    <div className="mx-3 mt-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-amber-200">
        <Archive className="h-3.5 w-3.5 text-amber-400 shrink-0" />
        <span>仅手机本地缓存残留可见</span>
      </div>
      <div className="mt-0.5 text-[9px] text-slate-400">上次浏览：西湖风景区 · 历史搜索词 2 条</div>
    </div>
  </div>
);

const DeadMapScreen: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-[#130D14] text-slate-100 select-none">
    <svg viewBox="0 0 320 460" className="absolute inset-0 h-full w-full opacity-45">
      <defs>
        <pattern id="deadMapGrid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(244,63,94,0.16)" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="320" height="460" fill="#130D14" />
      <rect width="320" height="460" fill="url(#deadMapGrid)" />
    </svg>

    <div className="relative z-10">
      <DeadBackendBanner />
    </div>

    <div className="relative z-10 mx-3 mt-2">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/45 bg-rose-950/85 px-2.5 py-1 text-[10px] text-rose-200">
        <WifiOff className="h-3 w-3 text-rose-400" />
        地图与后端连接已断开
      </div>
    </div>

    <div
      className="absolute z-10 flex flex-col items-center"
      style={{ left: '30%', top: '38%', width: '44%' }}
    >
      <div className="rounded-lg border border-rose-500/55 bg-rose-950/90 px-2.5 py-1.5 text-center">
        <div className="text-[10px] font-semibold text-rose-200">景点锚点失联</div>
        <div className="text-[8.5px] text-rose-300/85">详情接口 502 无响应</div>
      </div>
    </div>

    <div className="absolute inset-x-4 bottom-6 z-10">
      <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-950/80 px-3 py-2 text-rose-200">
        <div className="flex items-center gap-2">
          <AlertOctagon className="h-4 w-4 text-rose-400" />
          <div>
            <div className="text-[11px] font-semibold">路线接口无响应</div>
            <div className="text-[9px] text-rose-300/80">POST /api/v1/routes/plan 超时</div>
          </div>
        </div>
        <span className="font-mono text-[9px] text-rose-300">502</span>
      </div>
    </div>
  </div>
);

const DeadPoiScreen: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-[#170E14] to-[#0D0C12] text-slate-100 select-none">
    <DeadBackendBanner />

    <div className="mx-3 mt-2 rounded-xl border border-rose-500/30 bg-slate-950/75 p-2.5">
      <div className="text-xs font-semibold text-rose-200">景点图文详情加载失败</div>
      <div className="mt-0.5 text-[9px] text-slate-400">无法从服务器获取「断桥残雪」图文介绍</div>
    </div>

    <div className="mx-3 mt-2.5 flex h-11 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/45 px-3">
      <WifiOff className="h-4 w-4 text-rose-300 shrink-0" />
      <div>
        <div className="text-[11px] font-semibold text-rose-200">语音流加载超时</div>
        <div className="text-[9px] text-rose-300/80">音频服务器已销毁 · 无法播放</div>
      </div>
    </div>

    <div className="mx-3 mt-2.5 grid grid-cols-2 gap-2">
      <div className="flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-900/70 text-[9.5px] text-amber-200">
        <Archive className="h-3 w-3 text-amber-400" />
        <span>打卡写入本地缓存</span>
      </div>
      <div className="flex h-9 items-center justify-center gap-1 rounded-xl border border-rose-500/35 bg-rose-950/35 text-[9.5px] text-rose-200">
        <AlertOctagon className="h-3 w-3 text-rose-400" />
        <span>AR 接口失联</span>
      </div>
    </div>

    <div className="absolute inset-x-3 bottom-3 flex h-9 items-center justify-between rounded-xl border border-rose-500/30 bg-slate-950/90 px-2.5">
      <span className="text-[10px] text-rose-300">音频播放器已停止（无数据流）</span>
      <span className="font-mono text-[9px] text-rose-400">502</span>
    </div>
  </div>
);

const DeadOfflineScreen: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-[#170E14] to-[#0D0C12] text-slate-100 select-none">
    <DeadBackendBanner />

    <div className="mx-3 mt-2.5 flex h-11 items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3">
      <AlertOctagon className="h-4 w-4 text-rose-400 shrink-0" />
      <div>
        <div className="text-[11px] font-semibold text-rose-200">离线包下载接口失联</div>
        <div className="text-[9px] text-rose-300/80">无法获取云端最新导览包清单</div>
      </div>
    </div>

    <div className="mx-3 mt-2.5 flex h-9 items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 px-3">
      <span className="text-[10px] text-amber-200">已被迫进入断网状态</span>
      <span className="text-[9px] text-rose-300">无服务</span>
    </div>

    <div className="mx-3 mt-2.5 rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
      <div className="mb-2 flex items-center justify-between text-[10px]">
        <span className="font-medium text-amber-200">仅手机本地缓存残留</span>
        <span className="text-[9px] text-rose-300">云端足迹失联</span>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between rounded-lg bg-slate-900/90 px-2 py-1.5 text-[10px]">
          <span className="text-slate-300">平湖秋月 · 本地缓存</span>
          <span className="text-[9px] text-amber-300">待补传</span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-slate-900/90 px-2 py-1.5 text-[10px]">
          <span className="text-slate-300">断桥残雪 · 本地缓存</span>
          <span className="text-[9px] text-amber-300">待补传</span>
        </div>
      </div>
    </div>
  </div>
);

/* ==================== RESURRECTED WORKING SCREENS ==================== */

const HomeScreenContent: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-[#0E1B2E] to-[#09101D] text-slate-100 select-none">
    <div className="px-3.5 pt-2 pb-1 flex items-center justify-between">
      <div>
        <div className="flex items-center gap-1 text-[10px] text-sky-300">
          <MapPin className="h-2.5 w-2.5" />
          <span>杭州 · 附近景点定位已就绪</span>
        </div>
        <div className="text-xs font-semibold text-white">探索江南人文秘境</div>
      </div>
      <div className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] text-emerald-300">
        24 处语音点
      </div>
    </div>

    <div className="mx-3 mt-1.5 flex h-8 items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-900/80 px-2.5 text-[11px] text-slate-400">
      <Search className="h-3.5 w-3.5 text-sky-400 shrink-0" />
      <span className="truncate">搜索西湖、灵隐寺、断桥残雪...</span>
    </div>

    <div className="mx-3 mt-2 flex h-8 items-center gap-1.5 rounded-xl border border-sky-400/25 bg-sky-500/10 px-2.5">
      <CloudSun className="h-3.5 w-3.5 text-amber-300 shrink-0" />
      <span className="truncate text-[10px] text-slate-200">
        午后湖区微风 22°C · 断桥客流适中
      </span>
    </div>

    <div className="mx-3 mt-2.5 overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-900/90">
      <div className="relative h-24 w-full overflow-hidden bg-gradient-to-br from-teal-900 via-cyan-950 to-slate-950">
        <svg viewBox="0 0 300 100" className="h-full w-full opacity-90">
          <rect width="300" height="100" fill="#0f2942" />
          <circle cx="242" cy="26" r="12" fill="#F59E0B" opacity="0.3" />
          <circle cx="242" cy="26" r="7" fill="#FBBF24" opacity="0.7" />
          <path d="M0 72 Q65 44 135 64 T300 58 L300 100 L0 100 Z" fill="#0d3b46" opacity="0.85" />
          <path d="M82 78 Q115 56 148 78" fill="none" stroke="#F59E0B" strokeWidth="2.2" />
        </svg>
        <div className="absolute top-2 left-2 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-bold text-slate-950">
          5A · 推荐首站
        </div>
        <div className="absolute bottom-1.5 left-2.5 right-2.5 flex items-end justify-between">
          <div>
            <div className="text-sm font-bold text-white">杭州西湖风景名胜区</div>
            <div className="text-[9px] text-sky-200/90">断桥残雪 · 白堤 · 平湖秋月 · 孤山</div>
          </div>
          <span className="rounded-md bg-slate-950/60 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
            4.9 ★
          </span>
        </div>
      </div>
      <div className="flex items-center justify-between px-3 py-2 text-[10px] text-slate-300">
        <span className="flex items-center gap-1">
          <Volume2 className="h-3 w-3 text-amber-400" />
          24 讲语音
        </span>
        <span className="text-emerald-400">35m 电子围栏</span>
        <span className="text-sky-300 font-medium">进入地图 →</span>
      </div>
    </div>

    <div className="mx-3 mt-2 grid grid-cols-2 gap-2">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2">
        <div className="text-[10px] font-medium text-slate-200">灵隐飞来峰</div>
        <div className="mt-0.5 text-[9px] text-slate-400">16 个语音点 · 距 4.2km</div>
      </div>
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-2">
        <div className="text-[10px] font-medium text-slate-200">西溪湿地公园</div>
        <div className="mt-0.5 text-[9px] text-slate-400">12 个语音点 · 距 6.8km</div>
      </div>
    </div>
  </div>
);

const MapScreenContent: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-[#091522] text-slate-100 select-none">
    <svg viewBox="0 0 320 460" className="absolute inset-0 h-full w-full">
      <rect width="320" height="460" fill="#091522" />
      <path
        d="M52,118 C92,82 220,76 266,128 C292,188 278,312 224,352 C158,386 68,358 46,290 C28,232 24,154 52,118 Z"
        fill="#0D2F42"
        stroke="rgba(56,189,248,0.3)"
        strokeWidth="1.5"
      />
      <ellipse cx="145" cy="186" rx="44" ry="22" fill="#12303B" />
      <path d="M178,194 Q205,180 238,148" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeDasharray="5 4" />
      <circle cx="164" cy="196" r="42" fill="rgba(56,189,248,0.10)" stroke="#38BDF8" strokeWidth="1" strokeDasharray="3 3" />
      <circle cx="114" cy="186" r="3.5" fill="#10B981" />
      <text x="88" y="176" fill="#94A3B8" fontSize="9">平湖秋月</text>
      <circle cx="118" cy="316" r="3.5" fill="#38BDF8" />
      <text x="96" y="332" fill="#94A3B8" fontSize="9">苏堤春晓</text>
    </svg>

    <div className="relative z-10 mx-3 mt-3 flex items-center justify-between">
      <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/85 px-2.5 py-1 text-[10px] text-emerald-300 border border-emerald-500/30">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        在线导览正常 · 离线包就绪
      </div>
      <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-950/85 text-sky-300 border border-slate-700">
        <Compass className="h-3.5 w-3.5" />
      </div>
    </div>

    <div
      className="absolute z-10 flex flex-col items-center"
      style={{ left: '35%', top: '37%', width: '34%' }}
    >
      <div className="rounded-lg border border-amber-400/50 bg-slate-950/90 px-2 py-1 text-center">
        <div className="text-[10px] font-bold text-amber-300">断桥残雪</div>
        <div className="text-[8px] text-sky-300">35m 围栏已触发</div>
      </div>
      <div className="mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950">
        <MapPin className="h-2.5 w-2.5" />
      </div>
    </div>

    <div className="absolute inset-x-4 bottom-6 z-10">
      <div className="flex items-center justify-between rounded-xl bg-blue-600 px-3.5 py-2 text-white">
        <div className="flex items-center gap-2">
          <Navigation className="h-4 w-4 text-sky-200" />
          <div>
            <div className="text-[11px] font-semibold">一键规划「古迹漫步」路线</div>
            <div className="text-[9px] text-blue-100">预计 3.45km · 75 分钟</div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const PoiScreenContent: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-[#0E182B] to-[#080E1A] text-slate-100 select-none">
    <div className="h-24 w-full bg-gradient-to-br from-slate-800 via-slate-900 to-cyan-950 px-3.5 pt-3">
      <div className="text-[9px] text-amber-300">西湖十景 · 语音导览已就绪</div>
      <div className="mt-1 text-base font-bold text-white">断桥残雪</div>
      <div className="mt-1 flex items-center gap-1.5 text-[9px] text-slate-300">
        <span className="rounded bg-slate-800 px-1.5 py-0.5">围栏 35m</span>
        <span className="rounded bg-slate-800 px-1.5 py-0.5">语音 03:42</span>
        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">已缓存</span>
      </div>
    </div>

    <div className="mx-3 mt-2.5 flex h-11 items-center justify-between rounded-xl border border-amber-400/35 bg-amber-500/15 px-3">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950">
          <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
        </div>
        <div>
          <div className="text-[11px] font-semibold text-amber-200">播放语音导览 (03:42)</div>
          <div className="text-[9px] text-slate-400">高清播放 · 断网自动切本地</div>
        </div>
      </div>
    </div>

    <div className="mx-3 mt-2.5 grid grid-cols-2 gap-2">
      <div className="flex h-9 items-center justify-center gap-1 rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-[10px] font-medium text-emerald-200">
        <Award className="h-3.5 w-3.5" />
        <span>到此一游打卡</span>
      </div>
      <div className="flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-900/80 text-[10px] font-medium text-slate-300">
        <Camera className="h-3.5 w-3.5" />
        <span>AR 识景</span>
      </div>
    </div>

    <div className="mx-3 mt-2.5 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
      <div className="text-[10px] font-semibold text-slate-200">景点典故与建筑沿革</div>
      <p className="mt-1 text-[9px] leading-relaxed text-slate-400">
        断桥位于白堤东端，冬日雪后初霁，桥阳面积雪先融，远望似断非断，故称“断桥残雪”。
      </p>
    </div>

    <div className="absolute inset-x-3 bottom-3 flex h-9 items-center justify-between rounded-xl border border-slate-700 bg-slate-950/90 px-2.5">
      <div className="flex items-center gap-2 min-w-0">
        <Volume2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
        <div className="truncate text-[10px] text-slate-200">正在讲解：断桥残雪</div>
      </div>
      <Pause className="h-3.5 w-3.5 text-sky-300" />
    </div>
  </div>
);

const OfflineScreenContent: React.FC = () => (
  <div className="relative h-full w-full overflow-hidden bg-gradient-to-b from-[#0D1628] to-[#080D18] text-slate-100 select-none">
    <div className="mx-3 mt-2.5 rounded-xl border border-slate-700/70 bg-slate-900/80 p-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-slate-200">离线容灾导览包</span>
        <span className="text-[9px] text-emerald-300">v2.4.0 · 完整</span>
      </div>
      <div className="mt-0.5 text-[9px] text-slate-400">24 份 MP3 语音与手绘瓦片 · 18.4 MB</div>
    </div>

    <div className="mx-3 mt-2.5 flex h-11 items-center justify-between rounded-xl bg-blue-600/90 px-3 text-white">
      <div className="flex items-center gap-2">
        <Download className="h-4 w-4" />
        <span className="text-[11px] font-semibold">下载西湖离线导览包</span>
      </div>
      <span className="text-[9px] text-blue-100">18.4 MB</span>
    </div>

    <div className="mx-3 mt-2.5 flex h-9 items-center justify-between rounded-xl border border-slate-700 bg-slate-900/80 px-3">
      <span className="text-[10px] text-slate-200">模拟景区山地断网（离线演练）</span>
      <div className="flex h-4 w-8 items-center rounded-full bg-blue-500/40 p-0.5">
        <div className="h-3 w-3 translate-x-4 rounded-full bg-blue-400" />
      </div>
    </div>

    <div className="mx-3 mt-2.5 rounded-xl border border-slate-800 bg-slate-900/75 p-2.5">
      <div className="mb-1.5 flex items-center justify-between text-[10px]">
        <span className="font-semibold text-slate-200">我的足迹与待补传队列</span>
        <span className="text-[9px] text-sky-300">已解锁 6 处</span>
      </div>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-2 py-1.5 text-[10px]">
          <span className="text-slate-200">断桥残雪 · 14:12</span>
          <span className="inline-flex items-center gap-1 text-[9px] text-emerald-400">
            <CheckCircle2 className="h-3 w-3" /> 已同步
          </span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-slate-950/70 px-2 py-1.5 text-[10px]">
          <span className="text-slate-200">平湖秋月 · 14:25</span>
          <span className="inline-flex items-center gap-1 text-[9px] text-amber-300">
            <Clock className="h-3 w-3" /> 待补传
          </span>
        </div>
      </div>
    </div>
  </div>
);

const GenericScreenContent: React.FC<{
  page: MiniProgramPage;
  resurrected: boolean;
  selectedUiId: string | null;
  onSelectUi: (uiId: string) => void;
}> = ({ page, resurrected, selectedUiId, onSelectUi }) => (
  <div
    className={`relative h-full w-full overflow-y-auto p-3 text-slate-100 select-none ${
      resurrected ? 'bg-[#0B1220]' : 'bg-[#170E14]'
    }`}
  >
    {/* Page Semantic Header */}
    <div className="mb-2.5 rounded-xl border border-slate-800/90 bg-slate-900/80 px-2.5 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-semibold text-white">{page.title}</span>
        <span className="shrink-0 truncate max-w-[120px] font-mono text-[8.5px] text-slate-400">
          {page.route}
        </span>
      </div>
      {page.description && (
        <p className="mt-1 line-clamp-2 text-[9px] leading-relaxed text-slate-400">
          {page.description}
        </p>
      )}
    </div>

    {!resurrected ? (
      <div className="mb-2.5 flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/80 px-2.5 py-1.5 text-[10px] font-medium text-rose-200">
        <ServerCrash className="h-3.5 w-3.5 text-rose-400 shrink-0" />
        <span>后端失联 (502) · 点击组件查看接口</span>
      </div>
    ) : (
      <div className="mb-2.5 flex items-center justify-between rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[10px] text-emerald-200">
        <span>契约模拟已接管 · 0 行前端改动</span>
        <span className="font-mono text-[9px]">200 OK</span>
      </div>
    )}

    <div className="space-y-2">
      {page.elements.map((el) => {
        const isSelected = el.id === selectedUiId;
        return (
          <button
            key={el.id}
            type="button"
            onClick={() => onSelectUi(el.id)}
            className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition-all focus:outline-none ${
              isSelected
                ? 'ring-2 ring-blue-500 bg-blue-500/15'
                : resurrected
                  ? 'border border-slate-700/80 bg-slate-800/75 hover:ring-1 hover:ring-blue-400/80'
                  : 'border border-dashed border-rose-500/45 bg-rose-950/25 hover:ring-1 hover:ring-blue-400/80'
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-[10.5px] font-medium text-slate-100">{el.label}</div>
              <div className="mt-0.5 line-clamp-1 text-[9px] text-slate-400">{el.description}</div>
            </div>
            <span
              className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[8.5px] font-mono ${
                resurrected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/25 text-rose-200'
              }`}
            >
              {resurrected ? '正常' : '502'}
            </span>
          </button>
        );
      })}
    </div>
  </div>
);

const SANDBOX_PAGE_IDS = new Set(['page-home', 'page-map', 'page-poi', 'page-offline']);

export const MiniProgramPhone: React.FC<MiniProgramPhoneProps> = ({
  pages,
  activePage,
  onSelectPage,
  selectedUiId,
  onSelectUi,
  systemResurrected,
}) => {
  const isSandboxPage = SANDBOX_PAGE_IDS.has(activePage.id);

  const renderPageScreen = () => {
    if (!isSandboxPage) {
      return (
        <GenericScreenContent
          page={activePage}
          resurrected={systemResurrected}
          selectedUiId={selectedUiId}
          onSelectUi={onSelectUi}
        />
      );
    }

    if (!systemResurrected) {
      switch (activePage.id) {
        case 'page-home':
          return <DeadHomeScreen />;
        case 'page-map':
          return <DeadMapScreen />;
        case 'page-poi':
          return <DeadPoiScreen />;
        case 'page-offline':
          return <DeadOfflineScreen />;
      }
    }

    switch (activePage.id) {
      case 'page-home':
        return <HomeScreenContent />;
      case 'page-map':
        return <MapScreenContent />;
      case 'page-poi':
        return <PoiScreenContent />;
      case 'page-offline':
        return <OfflineScreenContent />;
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col items-center">
      {/* Sleek compact iPhone bezel sized cleanly to fit 900px desktop without cutoff */}
      <div className="keep-dark relative w-[316px] rounded-[38px] border-[3px] border-slate-700/90 bg-[#0B0F19] p-2 shadow-xl">
        <div className="relative flex h-[545px] max-h-[calc(100vh-215px)] min-h-[450px] flex-col overflow-hidden rounded-[30px] border border-slate-800 bg-[#09101D]">
          {/* iOS Status Bar */}
          <div className="flex h-8 shrink-0 items-center justify-between bg-[#0A1322] px-5 text-[10px] font-medium text-slate-200">
            <span className="font-mono">14:28</span>
            <div className="h-3.5 w-16 rounded-full bg-black" />
            <div className="flex items-center gap-1.5 text-slate-300">
              <Signal className="h-3 w-3" />
              {systemResurrected ? (
                <Wifi className="h-3 w-3 text-emerald-400" />
              ) : (
                <WifiOff className="h-3 w-3 text-rose-400" />
              )}
              <BatteryFull className="h-3.5 w-3.5 text-emerald-400" />
            </div>
          </div>

          {/* WeChat Mini Program Header */}
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-slate-800/80 bg-[#0C1628] px-3">
            <span className="truncate text-xs font-semibold text-slate-100">
              {activePage.title}
            </span>
            <div className="flex h-5 items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/80 px-2 text-slate-300">
              <span className="text-[10px] leading-none tracking-widest">•••</span>
              <span className="h-2.5 w-[1px] bg-slate-700" />
              <span className="flex h-2.5 w-2.5 items-center justify-center rounded-full border border-slate-300">
                <span className="h-1 w-1 rounded-full bg-slate-200" />
              </span>
            </div>
          </div>

          {/* Clean Interactive Viewport — subtle blue ring on click/hover, zero laser/P01 clutter */}
          <div className="relative flex-1 overflow-hidden">
            {renderPageScreen()}

            {isSandboxPage && (
              <div className="absolute inset-0 z-20">
                {activePage.elements.map((probe: UiProbeElement) => {
                  const isSelected = probe.id === selectedUiId;
                  return (
                    <button
                      key={probe.id}
                      type="button"
                      onClick={() => onSelectUi(probe.id)}
                      title={`点击查看：${probe.label}`}
                      style={{
                        left: `${probe.x}%`,
                        top: `${probe.y}%`,
                        width: `${probe.w}%`,
                        height: `${probe.h}%`,
                      }}
                      className={`absolute rounded-xl transition-all duration-150 focus:outline-none ${
                        isSelected
                          ? 'ring-2 ring-blue-500 bg-blue-500/12'
                          : 'hover:ring-1 hover:ring-blue-400/80 hover:bg-blue-500/5'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* WeChat Bottom Tab Bar (dynamically renders all pages up to 6 cleanly) */}
          <div className="flex h-13 shrink-0 items-center justify-around gap-0.5 overflow-x-auto border-t border-slate-800 bg-[#0A1324] px-1.5 py-1.5">
            {pages.map((page, idx) => {
              const isCurrent = page.id === activePage.id;
              const fallbackIcons = [
                <Home key="i0" className="h-3.5 w-3.5" />,
                <MapIcon key="i1" className="h-3.5 w-3.5" />,
                <Landmark key="i2" className="h-3.5 w-3.5" />,
                <HardDriveDownload key="i3" className="h-3.5 w-3.5" />,
              ];
              const meta = PAGE_TAB_META[page.id] ?? {
                shortLabel: page.title.length > 5 ? page.title.slice(0, 4) : page.title,
                icon: fallbackIcons[idx % fallbackIcons.length],
              };
              return (
                <button
                  key={page.id}
                  type="button"
                  title={`${page.title} (${page.route})`}
                  onClick={() => onSelectPage(page.id)}
                  className={`flex min-w-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-0.5 text-[9px] transition-colors ${
                    isCurrent ? 'text-blue-400 font-semibold' : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {meta.icon}
                  <span className="max-w-[56px] truncate">{meta.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
