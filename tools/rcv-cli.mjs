#!/usr/bin/env node
/**
 * RCV Unified Platform CLI (`tools/rcv-cli.mjs`)
 *
 * Subcommands:
 *  - analyze <miniProgramDir> [--out <outDir>] : Run real Babel AST + WXML + JSON joint static analyzer
 *  - seal <sourceDir> [--out <manifest.json>]  : Compute SHA-256 read-only evidence manifest for legacy assets
 *  - scaffold-monorepo <targetDir>             : Initialize the complete thesis Monorepo skeleton on disk
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { analyzeFrontendProject } from './mini-rev-analyzer/index.mjs';

const [, , cmd, ...args] = process.argv;

function walkFiles(dir, base = dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist', 'build'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, base, acc);
    else acc.push({ full, rel: path.relative(base, full).replace(/\\/g, '/') });
  }
  return acc;
}

if (cmd === 'analyze') {
  const srcDir = args.find((a) => !a.startsWith('-'));
  const outIdx = args.indexOf('--out');
  const outDir =
    outIdx >= 0 && args[outIdx + 1]
      ? path.resolve(args[outIdx + 1])
      : path.resolve(process.cwd(), 'rcv-analysis-output');

  if (!srcDir || !fs.existsSync(srcDir)) {
    console.error('Usage: npm run analyze -- <frontendSourceDir> [--out <outputDir>]');
    process.exit(1);
  }

  const res = analyzeFrontendProject(path.resolve(srcDir));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'route-graph.json'), JSON.stringify(res.routeGraph, null, 2));
  fs.writeFileSync(path.join(outDir, 'component-deps.json'), JSON.stringify(res.componentDeps, null, 2));
  fs.writeFileSync(path.join(outDir, 'api-inventory.raw.json'), JSON.stringify(res.apiInventory, null, 2));
  fs.writeFileSync(path.join(outDir, 'page-fsm.json'), JSON.stringify(res.pageFsms, null, 2));
  fs.writeFileSync(path.join(outDir, 'storage-contract.json'), JSON.stringify(res.storageContracts, null, 2));
  fs.writeFileSync(path.join(outDir, 'legacy-sha256-manifest.json'), JSON.stringify(res.hashManifest, null, 2));
  fs.writeFileSync(path.join(outDir, 'rcv-dataset.json'), JSON.stringify(res.rcvDataset, null, 2));

  console.log(`[rcv-cli] Universal AST analysis (${res.targetPlatform}) saved to: ${outDir}`);
  console.log(
    `  pages=${res.routeGraph.pages.length}, apis=${res.apiInventory.totalResolved}, unresolvedDynamic=${res.apiInventory.totalUnresolvedDynamic}, zombies=${res.componentDeps.zombieComponents.length}`
  );
} else if (cmd === 'seal') {
  const srcDir = args.find((a) => !a.startsWith('-'));
  const outIdx = args.indexOf('--out');
  const outFile =
    outIdx >= 0 && args[outIdx + 1]
      ? path.resolve(args[outIdx + 1])
      : path.resolve(process.cwd(), 'legacy-sha256-manifest.json');
  if (!srcDir || !fs.existsSync(srcDir)) {
    console.error('Usage: node tools/rcv-cli.mjs seal <legacyAssetsDir> [--out <manifest.json>]');
    process.exit(1);
  }
  const files = walkFiles(path.resolve(srcDir));
  const manifest = {
    sealedAt: new Date().toISOString(),
    root: path.basename(path.resolve(srcDir)),
    fileCount: files.length,
    entries: files.map((f) => {
      const buf = fs.readFileSync(f.full);
      return {
        path: f.rel,
        bytes: buf.length,
        sha256: crypto.createHash('sha256').update(buf).digest('hex'),
      };
    }),
  };
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2));
  console.log(`[rcv-cli] Sealed ${files.length} legacy assets -> ${outFile}`);
} else if (cmd === 'scaffold-monorepo') {
  const targetDir = path.resolve(args[0] || './rcv-monorepo');
  const dirs = [
    'legacy-readonly',
    'tools/reverse-analyzer',
    'contracts/openapi',
    'contracts/acl',
    'backend/src/routes',
    'backend/src/services',
    'backend/src/repositories',
    'backend/migrations',
    'seed-pipeline/raw',
    'seed-pipeline/normalized',
    'tests/e2e-automator',
    'ops-dr/scripts',
    'experiments/logs',
  ];
  for (const d of dirs) {
    fs.mkdirSync(path.join(targetDir, d), { recursive: true });
    fs.writeFileSync(path.join(targetDir, d, '.gitkeep'), '');
  }
  console.log(`[rcv-cli] Monorepo skeleton initialized at: ${targetDir}`);
} else {
  console.log('RCV Platform CLI — Commands:');
  console.log('  node tools/rcv-cli.mjs analyze <miniProgramDir> [--out <outDir>]');
  console.log('  node tools/rcv-cli.mjs seal <legacyAssetsDir> [--out <manifest.json>]');
  console.log('  node tools/rcv-cli.mjs scaffold-monorepo <targetDir>');
}
