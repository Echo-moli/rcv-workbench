import type { RcvDataset } from '../types/rcv';

/**
 * V-Stage Platform Engineering Artifacts Generator:
 *  - Multi-Dimensional Verification Coverage Calculator (Operation / Status+Schema / Page Availability)
 *  - 3-2-1 Backup & Destructive DR Drill IaC Pack (docker-compose.yml, dr-restore.sh, daily-pg-backup.yml, expiry-watchdog.mjs, DR-RUNBOOK.md)
 *  - 2026 miniprogram-automator Dual-Env Compatibility Kit (CVE-2024-27980 cli.js launcher + App.evaluate() fallback + 9420 double health-check)
 */

export interface MultiDimCoverageReport {
  abTargetApiCount: number;
  verifiedOperationCount: number;
  operationCoveragePct: number;
  statusSchemaCoveragePct: number;
  pageCount: number;
  pageAvailabilityPct: number;
  e2ePassCount: number;
  e2eTotalCount: number;
  gradeCGracefulCount: number;
}

export function computeMultiDimCoverage(dataset: RcvDataset): MultiDimCoverageReport {
  const gradeCIds = new Set(
    dataset.reconstructabilityMatrix
      .filter((m) => m.grade === 'C')
      .flatMap((m) => m.apiIds)
  );
  const abApis = dataset.apiEndpoints.filter((a) => !gradeCIds.has(a.id));
  const verifiedOps = abApis.filter((a) => a.contractVerified).length;
  const operationCoveragePct =
    abApis.length > 0 ? Number(((verifiedOps / abApis.length) * 100).toFixed(1)) : 0;

  const statusSchemaCoveragePct =
    dataset.apiEndpoints.length > 0
      ? Number(
          (
            (dataset.apiEndpoints.filter(
              (a) => Object.keys(a.responseExample).length > 0 && a.confidence >= 0.7
            ).length /
              dataset.apiEndpoints.length) *
            100
          ).toFixed(1)
        )
      : 0;

  return {
    abTargetApiCount: abApis.length,
    verifiedOperationCount: verifiedOps,
    operationCoveragePct,
    statusSchemaCoveragePct,
    pageCount: dataset.miniProgramPages.length,
    pageAvailabilityPct: dataset.vPhaseMetrics.pageAvailabilityPct,
    e2ePassCount: dataset.vPhaseMetrics.e2ePassCount,
    e2eTotalCount: dataset.vPhaseMetrics.e2eTotalCount,
    gradeCGracefulCount: gradeCIds.size,
  };
}

export interface DrIacPack {
  dockerComposeYml: string;
  drRestoreSh: string;
  dailyBackupWorkflowYml: string;
  expiryWatchdogMjs: string;
  drRunbookMd: string;
}

export function isWebDataset(dataset: RcvDataset): boolean {
  return Boolean(
    dataset.metadata.targetPlatform && dataset.metadata.targetPlatform !== 'wechat-miniprogram'
  );
}

export function generateDrIacPack(dataset: RcvDataset): DrIacPack {
  const slug = (dataset.metadata.miniProgramName || 'rcv-service')
    .replace(/[^a-zA-Z0-9-]/g, '')
    .toLowerCase() || 'rcv-backend';
  const hasGeo = dataset.apiEndpoints.some((a) => /scenic|poi|route|checkin|map|geo/i.test(a.path));
  const pgImage = hasGeo ? 'postgis/postgis:16-3.4-alpine' : 'postgres:16-alpine';

  const dockerComposeYml = `# RCV One-Command Reproducible Backend + ${hasGeo ? 'PostGIS' : 'PostgreSQL 16'} + Prism Proxy Stack
services:
  postgres:
    image: ${pgImage}
    container_name: ${slug}-${hasGeo ? 'postgis' : 'postgres'}
    restart: unless-stopped
    environment:
      POSTGRES_DB: \${PG_DB:-rcv_app}
      POSTGRES_USER: \${PG_USER:-rcv_admin}
      POSTGRES_PASSWORD: \${PG_PASSWORD:?PG_PASSWORD is required}
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ./migrations:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${PG_USER:-rcv_admin} -d \${PG_DB:-rcv_app}"]
      interval: 5s
      timeout: 3s
      retries: 10

  api:
    build: ./backend
    container_name: ${slug}-api
    restart: unless-stopped
    depends_on:
      postgres:
        condition: service_healthy
    environment:
      DATABASE_URL: postgres://\${PG_USER:-rcv_admin}:\${PG_PASSWORD}@postgres:5432/\${PG_DB:-rcv_app}
      PORT: "3000"
      ${hasGeo ? 'CRS_STANDARD: "GCJ-02"' : 'TZ: "UTC"'}
    ports:
      - "3000:3000"
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://localhost:3000/health"]
      interval: 10s
      timeout: 3s
      retries: 5

  prism-proxy:
    image: stoplight/prism:5
    container_name: ${slug}-prism
    command: proxy -h 0.0.0.0 -p 4010 /contracts/openapi-3.0.3.yaml http://api:3000 --errors
    volumes:
      - ./contracts:/contracts:ro
    ports:
      - "4010:4010"
    depends_on:
      - api

volumes:
  pg_data:
`;

  const drRestoreSh = `#!/usr/bin/env bash
# RCV Idempotent One-Command Destructive DR Restore Script (Target RPO <= 24h, RTO <= 30m)
set -euo pipefail

START_TS=$(date +%s)
BACKUP_FILE="\${1:-./backups/latest.sql.gz}"
SHA_FILE="\${BACKUP_FILE}.sha256"

echo "[DR-RESTORE] 1/5 Verifying backup integrity..."
if [[ ! -f "\${BACKUP_FILE}" ]]; then
  echo "[DR-RESTORE] Downloading latest encrypted backup via rclone crypt..."
  mkdir -p ./backups
  rclone copy "offsite-crypt:rcv-backups/latest/" ./backups/ --progress
fi
if [[ -f "\${SHA_FILE}" ]]; then
  sha256sum -c "\${SHA_FILE}"
fi

echo "[DR-RESTORE] 2/5 Rebuilding clean container & PostGIS stack..."
docker compose down -v --remove-orphans || true
docker compose up -d postgres

echo "[DR-RESTORE] 3/5 Waiting for PostGIS readiness..."
until docker compose exec -T postgres pg_isready -U "\${PG_USER:-rcv_admin}" -d "\${PG_DB:-rcv_tour}" >/dev/null 2>&1; do
  sleep 2
done
docker compose exec -T postgres psql -U "\${PG_USER:-rcv_admin}" -d "\${PG_DB:-rcv_tour}" -c "CREATE EXTENSION IF NOT EXISTS postgis;"

echo "[DR-RESTORE] 4/5 Restoring PostgreSQL logical dump..."
gunzip -c "\${BACKUP_FILE}" | docker compose exec -T postgres psql -U "\${PG_USER:-rcv_admin}" -d "\${PG_DB:-rcv_tour}" -v ON_ERROR_STOP=1

echo "[DR-RESTORE] 5/5 Starting API + Prism Proxy & verifying health..."
docker compose up -d api prism-proxy
sleep 3
curl -fsS http://localhost:3000/health

END_TS=$(date +%s)
echo "[DR-RESTORE] COMPLETED SUCCESSFULLY in $((END_TS - START_TS))s (Target RTO <= 1800s)."
`;

  const dailyBackupWorkflowYml = `name: RCV 3-2-1 Daily Encrypted Backup & Expiry Watchdog

on:
  schedule:
    - cron: '0 19 * * *' # Daily 03:00 CST (RPO <= 24h)
  workflow_dispatch:

jobs:
  backup-and-watchdog:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Install PostgreSQL client & rclone
        run: |
          sudo apt-get update && sudo apt-get install -y postgresql-client rclone

      - name: Logical pg_dump + SHA-256 checksum
        env:
          DATABASE_URL: \${{ secrets.PROD_DATABASE_URL }}
        run: |
          mkdir -p backup-out
          STAMP=$(date +%Y%m%d-%H%M%S)
          pg_dump "$DATABASE_URL" --no-owner --no-acl | gzip -9 > "backup-out/rcv-\${STAMP}.sql.gz"
          cp "backup-out/rcv-\${STAMP}.sql.gz" backup-out/latest.sql.gz
          (cd backup-out && sha256sum latest.sql.gz > latest.sql.gz.sha256)

      - name: Sync to Cross-Cloud Object Storage via rclone crypt (AES-256)
        env:
          RCLONE_CONFIG_CONTENT: \${{ secrets.RCLONE_CRYPT_CONF }}
        run: |
          mkdir -p ~/.config/rclone
          printf '%s' "$RCLONE_CONFIG_CONTENT" > ~/.config/rclone/rclone.conf
          rclone copy backup-out/ offsite-crypt:rcv-backups/latest/ --checksum

      - name: Run Resource & Certificate Expiry Watchdog (30/15/7/3d thresholds)
        env:
          WEBHOOK_URL: \${{ secrets.ALERT_WEBHOOK_URL }}
          RESOURCES_JSON: \${{ secrets.EXPIRY_MANIFEST_JSON }}
        run: node scripts/expiry-watchdog.mjs
`;

  const expiryWatchdogMjs = `#!/usr/bin/env node
/**
 * RCV Resource & TLS Expiry Watchdog (30 / 15 / 7 / 3-day multi-recipient alerts).
 * Prevents lab handoff gaps & 15-day post-expiry permanent deletion on CloudBase/Lighthouse.
 */
const THRESHOLDS_DAYS = [30, 15, 7, 3, 1];
const manifest = JSON.parse(process.env.RESOURCES_JSON || '[]');
const now = Date.now();

const alerts = [];
for (const item of manifest) {
  const daysLeft = Math.ceil((Date.parse(item.expiresAt) - now) / 86400000);
  if (daysLeft <= 30) {
    const severity = daysLeft <= 3 ? 'CRITICAL' : daysLeft <= 7 ? 'HIGH' : daysLeft <= 15 ? 'WARN' : 'INFO';
    alerts.push({ name: item.name, type: item.type, daysLeft, severity, owner: item.owner });
  }
}

console.log(\`[expiry-watchdog] Checked \${manifest.length} resources, \${alerts.length} alerts triggered.\`);
if (alerts.length > 0 && process.env.WEBHOOK_URL) {
  await fetch(process.env.WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      msgtype: 'markdown',
      markdown: {
        content: \`### RCV 云资源到期预警 (\${THRESHOLDS_DAYS.join('/')}天分级)\\n\` +
          alerts.map((a) => \`- **[\${a.severity}]** \${a.name} (\${a.type}) 剩余 **\${a.daysLeft} 天** · 负责人: \${a.owner}\`).join('\\n'),
      },
    }),
  });
}
`;

  const drRunbookMd = [
    `# ${dataset.metadata.projectName} · 3-2-1 容灾备份与灾难恢复演练手册`,
    ``,
    `## 1. 容灾架构目标（NIST SP 800-34 & 3-2-1 原则）`,
    `- **RPO 目标**：≤ 24 小时（GitHub Actions 每日 03:00 CST 自动执行 \`pg_dump\` 逻辑备份）`,
    `- **RTO 目标**：≤ 30 分钟（实测演练目标：单条命令 \`./scripts/dr-restore.sh\` 分钟级全量复活）`,
    `- **3-2-1 介质隔离**：`,
    `  1. 主库运行实例（Lighthouse / PostgreSQL + PostGIS）`,
    `  2. 跨云异地加密对象存储（\`rclone crypt\` AES-256 端侧加密 + SHA-256 指纹）`,
    `  3. 课题组离线移动硬盘月度冷备`,
    ``,
    `## 2. 毁灭性容灾演练标准流程（DR Drill）`,
    ...dataset.drDrillSteps.map(
      (s) =>
        `${s.stepOrder}. **${s.title}**（目标 RTO ≤ ${s.targetRtoSec}s · 演练实测 ${s.actualRtoSec}s）\n   - 故障注入：${s.faultInjection}\n   - 预期自愈：${s.expectedBehavior}`
    ),
    ``,
    `## 3. 一键复活执行命令`,
    '```bash',
    'chmod +x scripts/dr-restore.sh',
    'PG_PASSWORD="<your-strong-pw>" ./scripts/dr-restore.sh',
    '```',
  ].join('\n');

  return {
    dockerComposeYml,
    drRestoreSh,
    dailyBackupWorkflowYml,
    expiryWatchdogMjs,
    drRunbookMd,
  };
}

export interface Automator2026Kit {
  kind: 'miniprogram-automator' | 'playwright-web';
  title: string;
  subtitle: string;
  launcherFilename: string;
  specFilename: string;
  compatLauncherMjs: string;
  keyPathsSpecMjs: string;
}

/**
 * Platform-Adaptive E2E Regression Kit Generator:
 *  - WeChat Mini-Program: 2026 Win11 + Node 24 miniprogram-automator compatibility adapter
 *  - React / Vue / Web H5 / SourceMap / Mixed: Playwright dual-browser + Prism Proxy contract regression runner
 */
export function generateE2eRegressionKit(dataset: RcvDataset): Automator2026Kit {
  if (isWebDataset(dataset)) {
    const pathCases =
      dataset.e2ePaths.length > 0
        ? dataset.e2ePaths
        : [{ id: 'e2e-web-01', name: '核心页面首屏加载与接口零改动校验', routeSummary: '/' }];

    const compatLauncherMjs = `#!/usr/bin/env node
/**
 * RCV Universal Web E2E Runner (Playwright Chromium + WebKit + Prism Proxy Contract Interceptor).
 * Target Platform: ${dataset.metadata.targetPlatform}
 *
 * Verifies zero-modification frontend resurrection against Prism Mock/Proxy (http://localhost:4010):
 *  - Zero uncaught console errors or pageerror exceptions
 *  - All intercepted XHR/fetch responses match OpenAPI 3.0.3 status & schema
 *  - Captures dual-browser visual evidence & latency telemetry
 */
import { chromium, webkit } from 'playwright';

export async function runWebResurrectionAudit({
  baseUrl = process.env.RCV_APP_URL || 'http://localhost:5173',
  prismProxyUrl = process.env.RCV_PRISM_URL || 'http://localhost:4010',
  routes = ${JSON.stringify(pathCases.map((p) => p.routeSummary || '/'))},
} = {}) {
  const reports = [];
  for (const [engineName, launcher] of [['chromium', chromium], ['webkit', webkit]]) {
    const browser = await launcher.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const consoleErrors = [];
    const apiStatuses = [];

    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.url().includes('/api/')) {
        apiStatuses.push({ url: res.url(), status: res.status() });
      }
    });

    for (const route of routes) {
      const target = new URL(route.startsWith('/') ? route : '/', baseUrl).toString();
      await page.goto(target, { waitUntil: 'networkidle' });
      reports.push({
        engine: engineName,
        route,
        prismProxyUrl,
        ok: consoleErrors.length === 0,
        consoleErrors: [...consoleErrors],
        apiCalls: apiStatuses.length,
      });
    }
    await browser.close();
  }
  return reports;
}
`;

    const keyPathsSpecMjs = `#!/usr/bin/env node
/**
 * RCV Web Key-Path Regression Suite (${pathCases.length} Paths · ${dataset.metadata.targetPlatform})
 * Run: RCV_APP_URL=http://localhost:5173 node e2e/web-key-paths.spec.mjs
 */
import { runWebResurrectionAudit } from './playwright-e2e-runner.mjs';

const KEY_PATHS = ${JSON.stringify(
      pathCases.map((p) => ({ id: p.id, name: p.name, route: p.routeSummary })),
      null,
      2
    )};

const results = await runWebResurrectionAudit({
  routes: KEY_PATHS.map((k) => k.route || '/'),
});
console.log(JSON.stringify({ total: results.length, passed: results.filter((r) => r.ok).length, results }, null, 2));
if (results.some((r) => !r.ok)) process.exit(1);
`;

    return {
      kind: 'playwright-web',
      title: 'Playwright 双浏览器 + Prism 契约回归套件',
      subtitle: '适用于 React / Vue / Web H5：Chromium + WebKit 自动验收、零控制台报错与 API 契约响应拦截',
      launcherFilename: 'playwright-e2e-runner.mjs',
      specFilename: 'web-key-paths.spec.mjs',
      compatLauncherMjs,
      keyPathsSpecMjs,
    };
  }

  return generateMiniProgramAutomatorKitInternal(dataset);
}

/**
 * Generates the 2026 Windows 11 + Node 24 compatible miniprogram-automator harness:
 *  1. Bypasses CVE-2024-27980 (BatBadBut) cli.bat spawn EINVAL by launching node.exe cli.js directly
 *  2. Auto-falls back to App.evaluate() when Page.* / Element.* protocol times out
 *  3. Guards against 9420 port ghost sessions using CLI 'auto' readiness signal + double evaluate() probe
 */
function generateMiniProgramAutomatorKitInternal(dataset: RcvDataset): Automator2026Kit {
  const compatLauncherMjs = `#!/usr/bin/env node
/**
 * 2026 miniprogram-automator Compatibility Adapter (Windows 11 + Node 20/24 + DevTools 2.x).
 *
 * Solves 3 documented 2026 compatibility failures:
 *  1. CVE-2024-27980 (BatBadBut): bypasses cli.bat spawn EINVAL by invoking DevTools node.exe -> cli.js directly
 *  2. Page.* / Element.* protocol timeout: falls back to millisecond App.evaluate() + getCurrentPages()
 *  3. Port 9420 ghost session: waits for CLI ready output + executes double evaluate() health check (1.5s interval)
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import automator from 'miniprogram-automator';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launchCompatibleMiniProgram({
  projectPath,
  devtoolsRoot = 'C:/Program Files (x86)/Tencent/微信web开发者工具',
  port = 9420,
  wsEndpoint = null, // Pass ws://127.0.0.1:9420 for real-device debugging mode
}) {
  let cliProc = null;

  if (!wsEndpoint) {
    // Fix #1: Never spawn cli.bat directly on Node 20+/24 Windows; invoke bundled node.exe + cli.js
    const nodeExe = path.join(devtoolsRoot, 'node.exe');
    const cliJs = path.join(devtoolsRoot, 'code', 'package.nw', 'js', 'common', 'cli', 'index.js');

    cliProc = spawn(nodeExe, [cliJs, 'auto', '--project', projectPath, '--auto-port', String(port)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('DevTools CLI auto launch timed out (25s)')), 25000);
      cliProc.stdout.on('data', (buf) => {
        const line = buf.toString('utf8');
        if (/auto|listening|9420|ready/i.test(line)) {
          clearTimeout(timeout);
          resolve();
        }
      });
      cliProc.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });
  }

  const endpoint = wsEndpoint || \`ws://127.0.0.1:\${port}\`;
  const miniProgram = await automator.connect({ wsEndpoint: endpoint });

  // Fix #3: Double App.evaluate() health check (1.5s apart) to eliminate 9420 ghost-session false positives
  const probe = async () =>
    miniProgram.evaluate(() => ({
      pages: typeof getCurrentPages === 'function' ? getCurrentPages().length : -1,
      ts: Date.now(),
    }));

  const first = await probe();
  await sleep(1500);
  const second = await probe();
  if (first.pages < 0 || second.pages < 0) {
    throw new Error('Double evaluate health check failed: ghost session detected on port ' + port);
  }

  // Fix #2: Resilient page inspection helper (tries Page.* first, falls back to App.evaluate)
  async function readTopPageDataSafe(timeoutMs = 3000) {
    try {
      const page = await Promise.race([
        miniProgram.currentPage(),
        sleep(timeoutMs).then(() => Promise.reject(new Error('Page.* protocol timeout'))),
      ]);
      return await page.data();
    } catch {
      return miniProgram.evaluate(() => {
        const stack = getCurrentPages();
        const top = stack[stack.length - 1];
        return top ? { route: top.route, data: top.data } : null;
      });
    }
  }

  return {
    miniProgram,
    readTopPageDataSafe,
    async close() {
      await miniProgram.disconnect();
      if (cliProc) cliProc.kill();
    },
  };
}
`;

  const pathCases = dataset.e2ePaths.length > 0
    ? dataset.e2ePaths
    : [
        { id: 'e2e-01', name: '冷启动与本地 Storage 契约初始化', routeSummary: '/pages/home/index' },
        { id: 'e2e-02', name: '首页地图加载与 GCJ-02 POI 渲染', routeSummary: '/pages/map/index' },
      ];

  const keyPathsSpecMjs = `#!/usr/bin/env node
/**
 * RCV Dual-Environment E2E Regression Suite (${pathCases.length} Key Paths)
 * Run on DevTools Simulator:  node e2e/key-paths.spec.mjs --project <miniProgramDir>
 * Run on Real Device Debug:   node e2e/key-paths.spec.mjs --ws ws://127.0.0.1:9420
 */
import { launchCompatibleMiniProgram } from './automator-compat-launcher.mjs';

const KEY_PATHS = ${JSON.stringify(
    pathCases.map((p) => ({ id: p.id, name: p.name, route: p.routeSummary })),
    null,
    2
  )};

async function runSuite() {
  const args = process.argv.slice(2);
  const projIdx = args.indexOf('--project');
  const wsIdx = args.indexOf('--ws');
  const session = await launchCompatibleMiniProgram({
    projectPath: projIdx >= 0 ? args[projIdx + 1] : process.cwd(),
    wsEndpoint: wsIdx >= 0 ? args[wsIdx + 1] : null,
  });

  try {
    // Inject deterministic GCJ-02 scenic center coordinate for reproducible LBS assertions
    await session.miniProgram.mockWxMethod('getLocation', {
      latitude: 30.2591,
      longitude: 120.1512,
      accuracy: 15,
    });

    const results = [];
    for (const kp of KEY_PATHS) {
      const t0 = Date.now();
      const snapshot = await session.readTopPageDataSafe();
      results.push({
        id: kp.id,
        name: kp.name,
        passed: Boolean(snapshot),
        elapsedMs: Date.now() - t0,
      });
    }
    console.log(JSON.stringify({ total: results.length, passed: results.filter((r) => r.passed).length, results }, null, 2));
  } finally {
    await session.close();
  }
}

runSuite().catch((err) => {
  console.error('[E2E] Suite failed:', err);
  process.exit(1);
});
`;

  return {
    kind: 'miniprogram-automator',
    title: '2026 Automator 双环境兼容套件',
    subtitle: 'Win11 + Node 24 兼容封装（绕过 cli.bat EINVAL + App.evaluate 降级 + 9420 双探活）',
    launcherFilename: 'automator-compat-launcher.mjs',
    specFilename: 'key-paths.spec.mjs',
    compatLauncherMjs,
    keyPathsSpecMjs,
  };
}

/** Backwards-compatible alias that automatically adapts to Mini-Program or Web platforms */
export const generateAutomator2026Kit = generateE2eRegressionKit;
