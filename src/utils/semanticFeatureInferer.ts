export type ModuleRole = 'feature' | 'component' | 'infra';

const NON_BUSINESS_FILE_PATTERNS: Array<{ re: RegExp; reason: string }> = [
  // Dotfiles & linter/formatter configs
  { re: /(?:^|\/)\.[^/]+$/, reason: '隐藏配置文件 (dotfile)' },
  {
    re: /(?:^|\/)(?:eslintrc|prettierrc|babelrc|stylelintrc|commitlint|lintstaged)/i,
    reason: '代码规范配置',
  },
  // Build / bundler / tooling configs
  {
    re: /\.config\.(?:js|ts|mjs|cjs|json)$/i,
    reason: '构建/工程配置文件',
  },
  {
    re: /(?:^|\/)(?:webpack|vite|jest|babel|postcss|tailwind|gulpfile|gruntfile|rollup|umi|tsconfig|jsconfig|project\.config|project\.private\.config|sitemap|manifest)\b/i,
    reason: '构建/工程配置文件',
  },
  {
    re: /(?:^|\/)config\/(?:config|proxy|plugin|defaultSettings|routes|theme)\./i,
    reason: '工程环境配置',
  },
  // Tests, E2E & mocks
  {
    re: /\.(?:test|spec|e2e)\.(?:js|ts|jsx|tsx|mjs|cjs)$/i,
    reason: '自动化测试文件',
  },
  {
    re: /(?:^|\/)(?:__tests__|__mocks__|tests?|e2e|mocks?)\//i,
    reason: '测试或 Mock 目录',
  },
  {
    re: /(?:^|\/)(?:run-tests|setupTests|test-setup)\b/i,
    reason: '测试运行脚本',
  },
  // Type declarations & boilerplate
  { re: /\.d\.ts$/i, reason: 'TypeScript 类型声明文件' },
  { re: /(?:^|\/)typings\//i, reason: '类型声明目录' },
  {
    re: /(?:^|\/)(?:serviceWorker|registerServiceWorker|reportWebVitals|polyfill|polyfills|global\.(?:js|ts|less|css|scss))$/i,
    reason: '前端运行时样板文件',
  },
];

export function isNonBusinessFile(
  path: string,
  _content?: string
): { isNonBusiness: boolean; reason?: string } {
  const norm = path.replace(/\\/g, '/').replace(/^\/+/, '');
  for (const rule of NON_BUSINESS_FILE_PATTERNS) {
    if (rule.re.test(norm)) {
      return { isNonBusiness: true, reason: rule.reason };
    }
  }
  return { isNonBusiness: false };
}

const INFRA_SLUG_RE =
  /^(?:404|403|500|exception|error|notfound|util|utils|common|helper|helpers|constant|constants|config|configs|service|services|api|apis|request|http|client|store|stores|hooks?|models?|locales?|i18n|assets?|styles?|theme|global|authority|authorized)$/i;

const COMPONENT_SLUG_RE =
  /^(?:mainlayout|basiclayout|securitylayout|blanklayout|userlayout|layout|layouts|header|footer|navbar|nav|tabbar|sidebar|menu|drawer|modal|dialog|popup|toast|loading|spinner|empty|card|icon|avatar|badge|button|components?)$/i;

export function classifyModuleRole(path: string, groupKey: string): ModuleRole {
  const lowerPath = path.toLowerCase();
  const lowerKey = groupKey.toLowerCase();
  const segments = lowerKey.split('/').filter(Boolean);
  const lastSeg = segments[segments.length - 1] ?? '';

  // Explicit infra paths or slugs
  if (
    lowerPath.includes('/services/') ||
    lowerPath.startsWith('services/') ||
    lowerPath.includes('/api/') ||
    lowerPath.startsWith('api/') ||
    lowerPath.includes('/utils/') ||
    lowerPath.startsWith('utils/') ||
    lowerPath.includes('/stores/') ||
    lowerPath.startsWith('stores/') ||
    lowerPath.includes('/hooks/') ||
    lowerPath.startsWith('hooks/') ||
    lowerPath.includes('/models/') ||
    lowerPath.startsWith('models/') ||
    lowerPath.includes('/locales/') ||
    lowerPath.includes('/exception/') ||
    INFRA_SLUG_RE.test(lastSeg)
  ) {
    return 'infra';
  }

  // Explicit layout / shared UI component paths or slugs
  if (
    lowerPath.includes('/components/') ||
    lowerPath.startsWith('components/') ||
    lowerPath.includes('/layouts/') ||
    lowerPath.startsWith('layouts/') ||
    COMPONENT_SLUG_RE.test(lastSeg)
  ) {
    return 'component';
  }

  return 'feature';
}

export function detectSubApp(path: string, content: string): '小程序端' | 'Web 管理端' | undefined {
  const lower = path.toLowerCase();
  if (
    lower.endsWith('.wxml') ||
    lower.endsWith('.wxss') ||
    lower.endsWith('.wxs') ||
    lower.includes('miniprogram/') ||
    lower.includes('stream/pages/') ||
    /\bwx\.(?:request|navigateTo|getStorageSync|getLocation|createInnerAudioContext)\b|\bPage\s*\(\s*\{/.test(
      content
    )
  ) {
    return '小程序端';
  }
  if (
    lower.endsWith('.tsx') ||
    lower.endsWith('.jsx') ||
    lower.endsWith('.vue') ||
    /from\s+['"](?:react|antd|vue|pinia|umi|@ant-design)/.test(content)
  ) {
    return 'Web 管理端';
  }
  return undefined;
}

/**
 * Group sibling files of the same page/component folder (e.g. `.js/.wxml/.wxss/.json/.tsx/.less`)
 * into ONE canonical module key and clean slug.
 */
export function getCanonicalPageGroupKey(path: string): {
  groupKey: string;
  slug: string;
  route: string;
} {
  const norm = path.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = norm.split('/');
  const fileName = parts[parts.length - 1] ?? '';
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const isGenericFile = /^(?:index|main|page|app)$/i.test(baseName);

  // Locate `pages/` or `views/` or `components/` anchor anywhere in nested monorepo paths
  const anchorIdx = parts.findIndex((p) =>
    /^(?:pages|views|components|layouts|services|api|stores|hooks|utils)$/i.test(p)
  );

  if (anchorIdx !== -1) {
    const anchor = parts[anchorIdx].toLowerCase();
    const prefix = anchorIdx > 0 ? parts.slice(0, anchorIdx).join('/') + '/' : '';
    const rest = parts.slice(anchorIdx + 1);

    if (anchor === 'services' || anchor === 'api') {
      return {
        groupKey: `${prefix}services`,
        slug: 'services',
        route: '/api/*',
      };
    }
    if (anchor === 'stores' || anchor === 'hooks') {
      return {
        groupKey: `${prefix}${anchor}`,
        slug: anchor,
        route: `/${anchor}`,
      };
    }
    if (anchor === 'utils') {
      return {
        groupKey: `${prefix}utils`,
        slug: 'utils',
        route: '/utils',
      };
    }

    // For pages/views/components/layouts: merge sibling files in the same directory!
    if (rest.length >= 2) {
      // e.g. pages/listen/index.js, pages/scenic/detail/index.js, pages/User/Login/index.tsx
      const dirSegments = rest.slice(0, -1);
      const lastDir = dirSegments[dirSegments.length - 1];
      // If filename is meaningful and different from parent folder (e.g. pages/user/profile.js vs pages/user/index.js)
      const isSameAsDir = baseName.toLowerCase() === lastDir.toLowerCase();
      const effectiveSegs =
        isGenericFile || isSameAsDir ? dirSegments : [...dirSegments, baseName];
      const keyPath = `${prefix}${anchor}/${effectiveSegs.join('/')}`;
      const slug = effectiveSegs.slice(-2).join('/');
      return {
        groupKey: keyPath,
        slug,
        route: `/${anchor}/${effectiveSegs.join('/')}`,
      };
    }

    if (rest.length === 1) {
      const slug = isGenericFile ? anchor : baseName;
      return {
        groupKey: `${prefix}${anchor}/${slug}`,
        slug,
        route: `/${anchor}/${slug}`,
      };
    }
  }

  // Root-level App.tsx / App.vue / app.js
  if (/^app\.(?:tsx|jsx|vue|js|ts)$/i.test(fileName)) {
    const dir = parts.slice(0, -1).join('/');
    return {
      groupKey: dir ? `${dir}/app-entry` : 'app-entry',
      slug: 'home',
      route: '/',
    };
  }

  // Fallback: parent folder + meaningful file name (never just `index`)
  const parentDir = parts.length >= 2 ? parts[parts.length - 2] : '';
  const slug = isGenericFile && parentDir ? parentDir : baseName || parentDir || 'core';
  const dirPath = parts.slice(0, -1).join('/');
  return {
    groupKey: dirPath ? `${dirPath}/${slug}` : slug,
    slug,
    route: `/${dirPath ? `${dirPath}/${slug}` : slug}`,
  };
}

function getOwnString(record: Record<string, string>, key: string): string | undefined {
  if (!record || !Object.prototype.hasOwnProperty.call(record, key)) return undefined;
  const val = record[key];
  return typeof val === 'string' ? val : undefined;
}

/** Detect repeated app brand titles (app.json title OR any title shared by >= 3 distinct pages) */
export function detectRepeatedBrandTitles(pageTitles: Record<string, string>): Set<string> {
  const brandTitles = new Set<string>();
  const appTitle = getOwnString(pageTitles, 'app');
  if (appTitle && appTitle.trim()) {
    brandTitles.add(appTitle.trim());
  }
  const counts = new Map<string, number>();
  for (const [k, v] of Object.entries(pageTitles)) {
    if (k === 'app' || typeof v !== 'string') continue;
    const trimmed = v.trim();
    if (!trimmed) continue;
    counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
  }
  counts.forEach((cnt, title) => {
    if (cnt >= 3) brandTitles.add(title);
  });
  return brandTitles;
}

// Comprehensive 100+ term bilingual domain dictionary for real-world Mini Program & Web slugs
const DOMAIN_SLUG_DICT: Record<string, string> = {
  // Audio / Voice / Tour Guide
  listen: '语音听讲',
  audio: '语音播放',
  voice: '语音讲解',
  sound: '声景导览',
  play: '播放控制',
  player: '播放器',
  guide: '智能导游',
  tour: '景区导览',
  itrip: '智慧游览',
  trip: '行程游览',
  travel: '文旅出行',
  // Scenic / Map / Route
  map: '导览地图',
  spot: '景点',
  spots: '景点列表',
  scenic: '景区',
  scenics: '景区发现',
  sight: '景点导览',
  poi: '景点',
  pois: '景点列表',
  attraction: '景区景点',
  route: '游览路线',
  routes: '路线规划',
  line: '游览线路',
  lines: '线路列表',
  path: '路径导航',
  nav: '导航',
  navigation: '导航指引',
  location: '位置定位',
  geo: '地理围栏',
  // Cultural / Interactive / Blessing
  bless: '祈福互动',
  blessing: '祈福许愿',
  wish: '许愿祈福',
  pray: '祈福互动',
  story: '文化故事',
  culture: '文化典故',
  history: '历史记录',
  heritage: '古迹文化',
  intro: '简介介绍',
  introduce: '景区介绍',
  // Pages & Common CRUD
  home: '主首页',
  index: '主首页',
  main: '主界面',
  welcome: '欢迎引导',
  detail: '详情',
  details: '详情',
  info: '信息',
  list: '列表',
  search: '检索发现',
  find: '探索发现',
  discover: '发现页',
  explore: '探索漫游',
  category: '分类浏览',
  catalog: '目录',
  // User / Auth / Account
  login: '用户登录',
  signin: '用户登录',
  register: '账号注册',
  signup: '账号注册',
  user: '用户',
  users: '用户管理',
  mine: '个人中心',
  me: '个人中心',
  my: '我的',
  profile: '个人资料',
  account: '账号中心',
  center: '中心',
  member: '会员中心',
  vip: '会员权益',
  authority: '权限管理',
  auth: '认证授权',
  role: '角色管理',
  permission: '权限控制',
  // Footprint / Checkin / Social
  footprint: '游览足迹',
  footprints: '游览足迹',
  track: '行程轨迹',
  record: '记录',
  records: '历史记录',
  checkin: '打卡签到',
  punch: '打卡签到',
  sign: '签到',
  badge: '勋章墙',
  medal: '成就勋章',
  comment: '评价评论',
  comments: '评论列表',
  review: '游客评价',
  feedback: '意见反馈',
  eval: '评分评价',
  collect: '我的收藏',
  collection: '收藏夹',
  fav: '我的收藏',
  favorite: '我的收藏',
  favorites: '我的收藏',
  star: '收藏点赞',
  like: '点赞互动',
  share: '分享海报',
  poster: '分享海报',
  invite: '邀请好友',
  // Commerce / Ticket / Order
  ticket: '门票',
  tickets: '票务管理',
  order: '订单',
  orders: '订单管理',
  pay: '支付结算',
  payment: '支付结算',
  checkout: '结算下单',
  cart: '购物车',
  shop: '文创商城',
  store: '商城',
  goods: '商品',
  product: '产品服务',
  products: '商品列表',
  coupon: '优惠券',
  voucher: '核销券',
  activity: '主题活动',
  activities: '活动列表',
  event: '活动资讯',
  // Media / AR / Offline / Utility
  ar: 'AR 实景',
  vr: 'VR 全景',
  panorama: '全景漫游',
  scan: '扫码识别',
  camera: '拍照识景',
  offline: '离线导览',
  download: '离线下载',
  cache: '本地缓存',
  album: '景区相册',
  photo: '实景相册',
  gallery: '图集画廊',
  image: '图片浏览',
  media: '多媒体',
  video: '视频导览',
  weather: '景区天气',
  // Info / Notice / Help
  about: '关于我们',
  help: '帮助中心',
  faq: '常见问题',
  notice: '公告通知',
  msg: '消息中心',
  message: '消息通知',
  messages: '消息中心',
  news: '景区资讯',
  article: '图文资讯',
  setting: '偏好设置',
  settings: '系统设置',
  prefer: '偏好设置',
  // Admin / Dashboard / Forms / Scheduling
  dashboard: '数据看板',
  workplace: '工作台',
  analysis: '数据分析',
  monitor: '运行监控',
  chart: '统计图表',
  report: '统计报表',
  table: '数据列表',
  manage: '后台管理',
  management: '管理中心',
  admin: '管理后台',
  crud: '数据维护',
  form: '表单编辑',
  edit: '信息编辑',
  create: '新增创建',
  add: '新增',
  calendar: '日程排班',
  schedule: '排班预约',
  book: '在线预约',
  booking: '预约管理',
  reserve: '预约登记',
  rank: '热门排行',
  top: '精选榜单',
  hot: '热门推荐',
  chat: '在线咨询',
  ai: 'AI 智能助手',
  bot: '智能客服',
  qa: '智能问答',
  plan: '规划',
  planner: '路线规划',
  // Infrastructure / Layout
  services: '统一接口服务层',
  utils: '公共工具层',
  stores: '全局状态管理',
  hooks: '业务 Hook 层',
  header: '顶部导航组件',
  footer: '底部栏组件',
  mainlayout: '主布局框架',
  basiclayout: '基础布局框架',
  securitylayout: '鉴权布局框架',
  userlayout: '登录布局框架',
  '404': '404 异常兜底页',
  '403': '403 无权限页',
  '500': '500 服务异常页',
  exception: '异常兜底页',
};

const UI_LABEL_STOPWORDS = new Set([
  '确定',
  '取消',
  '返回',
  '提交',
  '加载中',
  '首页',
  '关闭',
  '更多',
  '查看',
  '点击',
  '我知道了',
  '好的',
  '确认',
  '保存',
  '删除',
  '编辑',
  '重置',
]);

/** Merge two adjacent Chinese terms cleanly when suffix of `a` overlaps prefix of `b` (e.g. 语音播放 + 播放器 -> 语音播放器) */
function mergeOverlappingTerms(a: string, b: string): string {
  const maxOverlap = Math.min(a.length, b.length);
  for (let len = maxOverlap; len >= 1; len--) {
    if (a.endsWith(b.slice(0, len))) {
      return a + b.slice(len);
    }
  }
  return a + b;
}

/** Translate compound camelCase / kebab-case / snake_case / slash slug into natural Chinese */
export function translateSlugToChinese(slug: string): string | null {
  const clean = slug.replace(/^\/+|\/+$/g, '');
  if (!clean) return null;

  // Direct full match first (prototype-safe lookup)
  const direct = getOwnString(DOMAIN_SLUG_DICT, clean.toLowerCase());
  if (direct) return direct;

  // Split by '/', '-', '_', and camelCase boundaries
  const rawTokens = clean
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[/_\-\s]+/)
    .map((t) => t.toLowerCase())
    .filter((t) => t && t !== 'index' && t !== 'page' && t !== 'pages' && t !== 'view' && t !== 'views');

  if (rawTokens.length === 0) return null;

  const translated: string[] = [];
  for (const tok of rawTokens) {
    const mapped = getOwnString(DOMAIN_SLUG_DICT, tok);
    if (!mapped) continue;
    const prev = translated[translated.length - 1];
    if (prev) {
      if (prev === mapped || prev.includes(mapped)) continue;
      if (mapped.includes(prev)) {
        translated[translated.length - 1] = mapped;
        continue;
      }
    }
    if (!translated.some((t) => t === mapped || t.includes(mapped))) {
      translated.push(mapped);
    }
  }

  if (translated.length === 0) return null;
  return translated.slice(0, 2).reduce((acc, cur) => mergeOverlappingTerms(acc, cur));
}

/** Extract top-of-file Chinese block or line comment within lines 1-12 */
export function extractTopChineseComment(content: string): string | null {
  const topLines = content.split(/\r?\n/).slice(0, 12);
  for (const raw of topLines) {
    const trimmed = raw.trim();
    const cm =
      trimmed.match(/^\/\/\s*(.+)$/) ??
      trimmed.match(/^\/\*+\s*(.+?)\s*\*\/$/) ??
      trimmed.match(/^\*\s*(.+)$/);
    if (cm?.[1]) {
      const cleaned = cm[1]
        .replace(/\*\/$/, '')
        .replace(/^pages\/[^\s—–:-]+[\s—–:-]*/i, '')
        .replace(/^src\/[^\s—–:-]+[\s—–:-]*/i, '')
        .trim();
      if (
        /[\u4e00-\u9fa5]{2,}/.test(cleaned) &&
        cleaned.length <= 26 &&
        !/copyright|author|created|eslint|prettier|license|todo/i.test(cleaned)
      ) {
        return cleaned;
      }
    }
  }
  return null;
}

/** Mine prominent Chinese UI headings / button labels from WXML / JSX / Vue templates */
export function extractTemplateUiLabels(content: string): string[] {
  const labels = new Set<string>();
  const re = /<(?:h1|h2|h3|button|view|text|navigator|a|span)[^>]*>\s*([^<>{}\n]{2,16})\s*<\/(?:h1|h2|h3|button|view|text|navigator|a|span)>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    const text = m[1].trim();
    if (
      /[\u4e00-\u9fa5]{2,}/.test(text) &&
      !UI_LABEL_STOPWORDS.has(text) &&
      !/^[\d\s.%+-]+$/.test(text)
    ) {
      labels.add(text);
    }
  }
  return Array.from(labels).slice(0, 8);
}

/** 5-level evidence-grounded semantic module naming */
export function inferReadableModuleName(params: {
  slug: string;
  route: string;
  pageTitles: Record<string, string>;
  brandTitles: Set<string>;
  files: { path: string; content: string }[];
  templateLabels: string[];
}): string {
  const { slug, route, pageTitles, brandTitles, files, templateLabels } = params;

  // Level 1: Unique page navigationBarTitleText or tabBar text (strictly excluding repeated brand titles!)
  const routeKey = route.replace(/^\/+/, '');
  const candidateTitles = [
    getOwnString(pageTitles, routeKey),
    getOwnString(pageTitles, `${routeKey}/index`),
    ...files.map((f) => getOwnString(pageTitles, f.path.replace(/\.[^.]+$/, ''))),
  ].filter((t): t is string => Boolean(t && t.trim() && !brandTitles.has(t.trim())));

  if (candidateTitles.length > 0) {
    return candidateTitles[0].trim();
  }

  // Level 2: Top-of-file Chinese comment (lines 1-12)
  for (const f of files) {
    if (f.path.endsWith('.js') || f.path.endsWith('.ts') || f.path.endsWith('.tsx') || f.path.endsWith('.vue')) {
      const topComment = extractTopChineseComment(f.content);
      if (topComment && !brandTitles.has(topComment)) {
        return topComment;
      }
    }
  }

  // Level 3: Comprehensive 100+ term bilingual compound slug dictionary
  const dictName = translateSlugToChinese(slug);
  if (dictName) {
    return dictName;
  }

  // Level 4: Prominent Chinese UI heading / primary button label from template
  if (templateLabels.length > 0) {
    return `${templateLabels[0]}模块`;
  }

  // Level 5: Clean fallback using meaningful slug (never generic `index 业务模块`)
  const cleanSlug = slug.replace(/^\/+|\/+$/g, '') || '核心';
  return `${cleanSlug} 页面`;
}

/** Guarantee strict uniqueness across all module names while keeping the first occurrence clean */
export function ensureUniqueModuleNames<
  T extends { name: string; route: string; slug?: string; subApp?: string }
>(modules: T[]): void {
  const seenFinal = new Set<string>();
  for (const m of modules) {
    if (!seenFinal.has(m.name)) {
      seenFinal.add(m.name);
      continue;
    }
    // Disambiguate subsequent duplicates using subApp or concise slug/route tail
    const suffix =
      m.subApp && !seenFinal.has(`${m.name} (${m.subApp})`)
        ? m.subApp
        : m.slug || m.route.split('/').filter(Boolean).slice(-2).join('/') || 'alt';
    let candidate = `${m.name} (${suffix})`;
    let counter = 2;
    while (seenFinal.has(candidate)) {
      candidate = `${m.name} (${suffix} #${counter++})`;
    }
    m.name = candidate;
    seenFinal.add(candidate);
  }
}
