import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { TOUR_GUIDE_DATASET } from '../src/data/tourGuideData';
import {
  enumerate125StateSpace,
  evaluateReconstructability,
} from '../src/utils/reconstructabilityModel';
import { mergeJsonSamplesToSchema, parseMultiSampleJsonInput } from '../src/utils/jsonSchemaMerger';
import { buildProvOGraph } from '../src/utils/provOBuilder';
import {
  buildOpenApi303,
  diffOpenApiBreaking,
  generateAclArtifacts,
  lintOpenApiSpec,
  simulatePrismGateway,
  toCleanYaml,
} from '../src/utils/openApiGovernance';
import {
  buildMinimalContextPacket,
  generateFastifyHandlerScaffold,
  runDeterministicGateCheck,
} from '../src/utils/minimalContextBuilder';
import {
  DEFAULT_WESTLAKE_GEOFENCE,
  SAMPLE_SEED_POI_RECORDS,
  bd09ToGcj02,
  gcj02ToBd09,
  gcj02ToWgs84,
  generatePostgisSeedSql,
  haversineDistanceMeters,
  runSeedPipelineAudit,
  sha256HexSync,
  wgs84ToGcj02,
} from '../src/utils/gisCoordPipeline';
import {
  DEFAULT_CONTROLLED_PAIRS,
  DEFAULT_SUS_RESPONSES,
  computeSingleSusScore,
  computeSusSummary,
  generateBalancedCrossoverSchedule,
  nielsenDiscoveryProbability,
  wilcoxonSignedRankExact,
} from '../src/utils/empiricalStats';
import {
  computeMultiDimCoverage,
  generateAutomator2026Kit,
  generateDrIacPack,
  generateE2eRegressionKit,
} from '../src/utils/platformArtifacts';
// @ts-expect-error ESM Node CLI analyzer module
import { analyzeFrontendProject, analyzeMiniProgramProject } from '../tools/mini-rev-analyzer/index.mjs';

describe('R-Stage: 3D Reconstructability Model & Hard Safety Gate', () => {
  it('matches the exact 125 discrete integer state space distribution (A=31, B=51, C=43)', () => {
    const summary = enumerate125StateSpace();
    expect(summary.totalStates).toBe(125);
    expect(summary.counts).toEqual({ A: 31, B: 51, C: 43 });
    expect(summary.percentages).toEqual({ A: 24.8, B: 40.8, C: 34.4 });
    expect(summary.safetyGateInterceptCount).toBeGreaterThan(0);
  });

  it('enforces Hard Safety Gate (E < 3.5 can NEVER be Grade A even when S >= 0.60)', () => {
    const blocked = evaluateReconstructability({ E: 3.4, V: 5.0, C: 1.0 });
    expect(blocked.S).toBeGreaterThanOrEqual(0.6);
    expect(blocked.safetyGateTriggered).toBe(true);
    expect(blocked.grade).toBe('B');

    const allowed = evaluateReconstructability({ E: 3.5, V: 5.0, C: 1.0 });
    expect(allowed.safetyGateTriggered).toBe(false);
    expect(allowed.grade).toBe('A');
  });
});

describe('R-Stage: Multi-Sample JSON Schema Merger & W3C PROV-O', () => {
  it('infers required, optional, nullable, enum and cross-checks AST fields', () => {
    const samples = [
      { id: '1', level: 'low', tag: null },
      { id: '2', level: 'high', tag: 'vip', extra: 42 },
      { id: '3', level: 'moderate', tag: 'free' },
    ];
    const report = mergeJsonSamplesToSchema(samples, ['id', 'level', 'missingInTrace']);
    expect(report.sampleCount).toBe(3);
    expect(report.schema.required).toEqual(['id', 'level', 'tag']);
    expect(report.schema.properties?.tag?.nullable).toBe(true);
    expect(report.schema.properties?.level?.enum).toEqual(['low', 'high', 'moderate']);
    expect(report.alignedCount).toBe(2);
    expect(report.codeOnlyCount).toBe(1);
    expect(report.fields.some((f) => f.path === 'missingInTrace' && f.diffStatus === 'code_only')).toBe(true);

    const parsed = parseMultiSampleJsonInput('{"a":1}\n---\n{"a":2,"b":"x"}');
    expect(parsed.error).toBeUndefined();
    expect(parsed.samples).toHaveLength(2);
  });

  it('builds a valid W3C PROV-O JSON-LD lineage graph from RcvDataset', () => {
    const prov = buildProvOGraph(TOUR_GUIDE_DATASET);
    expect(prov['@context'].prov).toBe('http://www.w3.org/ns/prov#');
    expect(prov.summary.entityCount).toBeGreaterThan(15);
    expect(prov.summary.activityCount).toBe(3);
    expect(prov.summary.agentCount).toBe(3);
    expect(prov.summary.derivationLinkCount).toBeGreaterThan(20);
  });
});

describe('R-Stage: Real Node.js Babel AST + WXML + JSON Static Analyzer (mini-rev-analyzer)', () => {
  it('traces wrapped wx.request callers, stitches setData->WXML fields, flags zombie components & UNRESOLVED_DYNAMIC', () => {
    const fixture = [
      {
        relPath: 'app.json',
        content: `\uFEFF${JSON.stringify({
          pages: ['pages/map/index'],
          subPackages: [{ root: 'sub/audio', pages: ['player'] }],
          tabBar: { list: [{ pagePath: 'pages/map/index', text: '地图' }] },
        })}`,
      },
      {
        relPath: 'utils/request.js',
        content: `
          const BASE = 'https://api.tour.example.com';
          function request(opts) {
            return new Promise((resolve) => {
              wx.request({ url: BASE + opts.url, method: opts.method || 'GET', data: opts.data, success: resolve });
            });
          }
          module.exports = { get: (url, data) => request({ url, method: 'GET', data }), post: (url, data) => request({ url, method: 'POST', data }) };
        `,
      },
      {
        relPath: 'pages/map/index.json',
        content: JSON.stringify({
          usingComponents: {
            'poi-card': '/components/poi-card/index',
            'zombie-banner': '/components/zombie-banner/index',
          },
        }),
      },
      {
        relPath: 'pages/map/index.wxml',
        content: `
          <view wx:if="{{loading}}">Loading...</view>
          <poi-card wx:for="{{poiList}}" wx:key="id" title="{{item.poiTitle}}" bind:tap="onSelectPoi" />
          <navigator url="/sub/audio/player?id=1">Audio</navigator>
        `,
      },
      {
        relPath: 'pages/map/index.js',
        content: `
          const http = require('../../utils/request');
          Page({
            data: { loading: true, poiList: [] },
            async onLoad() {
              const cached = wx.getStorageSync('last_scenic_id');
              const res = await http.get('/api/v1/scenics/pois', { scenicId: cached });
              this.setData({ poiList: res.data.items, loading: false });
            },
            onSelectPoi(e) {
              wx.setStorageSync('selected_poi', e.detail.id);
              wx.navigateTo({ url: '/sub/audio/player' });
            },
            callDynamic(dynamicEndpoint) {
              wx.request({ url: dynamicEndpoint, method: 'POST' });
            }
          });
        `,
      },
    ];

    const out = analyzeMiniProgramProject(fixture, { projectName: 'fixture-tour' });
    expect(out.routeGraph.pages).toHaveLength(2);
    expect(out.routeGraph.edges.length).toBeGreaterThanOrEqual(2);
    expect(out.componentDeps.zombieComponents).toHaveLength(1);
    expect(out.componentDeps.zombieComponents[0].tagName).toBe('zombie-banner');

    expect(out.apiInventory.totalResolved).toBe(1);
    expect(out.apiInventory.endpoints[0].normalizedPath).toBe('/api/v1/scenics/pois');
    expect(out.apiInventory.endpoints[0].wrappedVia).toContain('utils/request.js');
    expect(out.apiInventory.endpoints[0].responseFields).toContain('poiList[].poiTitle');

    expect(out.apiInventory.totalUnresolvedDynamic).toBe(1);
    expect(out.apiInventory.unresolvedDynamic[0].reason).toContain('UNRESOLVED_DYNAMIC');

    expect(out.storageContracts.map((s: { key: string }) => s.key)).toEqual(
      expect.arrayContaining(['last_scenic_id', 'selected_poi'])
    );
    expect(out.pageFsms).toHaveLength(1);
    expect(out.pageFsms[0].conditionalRenderVars).toContain('loading');
    expect(out.rcvDataset.apiEndpoints).toHaveLength(1);
    expect(out.hashManifest).toHaveLength(5);
  });
});

describe('C-Stage: OpenAPI 3.0.3 Governance, Minimal Context Gate & GIS Seed Pipeline', () => {
  it('generates clean OpenAPI 3.0.3 passing Spectral lint and detects breaking mutations via oasdiff', () => {
    const spec = buildOpenApi303(TOUR_GUIDE_DATASET);
    const yaml = toCleanYaml(spec);
    expect(yaml).toContain('openapi: 3.0.3');
    expect(yaml).toContain('x-evidence-source');

    const lint = lintOpenApiSpec(spec);
    expect(lint.passed).toBe(true);
    expect(lint.errorCount).toBe(0);
    expect(lint.score).toBe(100);

    // Mutate candidate by deleting an endpoint -> breaking change caught
    const mutated = JSON.parse(JSON.stringify(spec));
    delete mutated.paths['/api/v1/scenics'];
    const diff = diffOpenApiBreaking(spec, mutated);
    expect(diff.passed).toBe(false);
    expect(diff.breakingCount).toBeGreaterThan(0);

    // Prism Proxy 501 strangler fig fallback for unverified endpoint
    const unverifiedApi = TOUR_GUIDE_DATASET.apiEndpoints.find((a) => !a.contractVerified)!;
    const proxyRes = simulatePrismGateway(unverifiedApi, 'proxy', 'ADAPTED_V1');
    expect(proxyRes.upstreamStatus).toBe(501);
    expect(proxyRes.fellBackToMock).toBe(true);

    const acl = generateAclArtifacts(TOUR_GUIDE_DATASET);
    expect(acl.fastifyMiddlewareTs).toContain('registerLegacyAclMiddleware');
  });

  it('builds 4-part Minimal Context Packet and blocks SQL injection & LLM hallucinated fields', () => {
    const api = TOUR_GUIDE_DATASET.apiEndpoints[0];
    const packet = buildMinimalContextPacket(api, TOUR_GUIDE_DATASET);
    expect(packet.part1OpenApiSliceYaml).toContain('openapi: 3.0.3');
    expect(packet.part2MinimalDdlSql).toContain('CREATE EXTENSION IF NOT EXISTS postgis');
    expect(packet.part4ContractAcceptanceCases).toHaveLength(3);

    const cleanCode = generateFastifyHandlerScaffold(api, TOUR_GUIDE_DATASET);
    const passGate = runDeterministicGateCheck(api, cleanCode, JSON.stringify(api.responseExample));
    expect(passGate.overallPassed).toBe(true);
    expect(passGate.contractPassRatePct).toBe(100);

    const badCode = 'const q = `SELECT * FROM pois WHERE id = ${req.params.id}`; const apiKey = "sk-1234567890";';
    const hallucinatedResp = JSON.stringify({ ...api.responseExample, inventedField: true });
    const failGate = runDeterministicGateCheck(api, badCode, hallucinatedResp);
    expect(failGate.staticPassed).toBe(false);
    expect(failGate.contractPassed).toBe(false);
    expect(failGate.hallucinatedFields).toContain('inventedField');
  });

  it('converts WGS-84 <-> GCJ-02 <-> BD-09 accurately and matches Node crypto SHA-256 bit-for-bit', () => {
    const wgs = { lat: 30.2598, lng: 120.1419 };
    const gcj = wgs84ToGcj02(wgs.lat, wgs.lng);
    const offset = haversineDistanceMeters(wgs, gcj);
    expect(offset).toBeGreaterThan(250);
    expect(offset).toBeLessThan(700);

    const backToWgs = gcj02ToWgs84(gcj.lat, gcj.lng);
    expect(haversineDistanceMeters(wgs, backToWgs)).toBeLessThan(2);

    const bd = gcj02ToBd09(gcj.lat, gcj.lng);
    const backToGcj = bd09ToGcj02(bd.lat, bd.lng);
    expect(haversineDistanceMeters(gcj, backToGcj)).toBeLessThan(3);

    const expectedHash = crypto.createHash('sha256').update('rcv-westlake-seed-2026', 'utf8').digest('hex');
    expect(sha256HexSync('rcv-westlake-seed-2026')).toBe(expectedHash);

    const audit = runSeedPipelineAudit(SAMPLE_SEED_POI_RECORDS, DEFAULT_WESTLAKE_GEOFENCE);
    expect(audit.integrityPct).toBe(100);
    expect(audit.batchSha256).toHaveLength(64);
    expect(generatePostgisSeedSql(audit)).toContain('ST_SetSRID(ST_MakePoint');
  });
});

describe('V-Stage: Exact Wilcoxon Cliff, SUS, Crossover & Platform IaC Artifacts', () => {
  it('proves the exact Wilcoxon two-tailed significance cliff at N=4 (0.125), N=5 (0.0625), N=6 (0.03125)', () => {
    const w4 = wilcoxonSignedRankExact([5, 6, 7, 8], [1, 2, 3, 4]);
    expect(w4.pValueTwoTailed).toBe(0.125);
    expect(w4.meetsMinSampleThreshold).toBe(false);
    expect(w4.isSignificantAt05).toBe(false);

    const w5 = wilcoxonSignedRankExact([5, 6, 7, 8, 9], [1, 2, 3, 4, 5]);
    expect(w5.pValueTwoTailed).toBe(0.0625);
    expect(w5.isSignificantAt05).toBe(false);

    const w6 = wilcoxonSignedRankExact([5, 6, 7, 8, 9, 10], [1, 2, 3, 4, 5, 6]);
    expect(w6.pValueTwoTailed).toBe(0.03125);
    expect(w6.meetsMinSampleThreshold).toBe(true);
    expect(w6.isSignificantAt05).toBe(true);

    const w8 = wilcoxonSignedRankExact(
      DEFAULT_CONTROLLED_PAIRS.map((r) => r.baselineValue),
      DEFAULT_CONTROLLED_PAIRS.map((r) => r.treatmentValue)
    );
    expect(w8.pValueTwoTailed).toBeLessThan(0.01);
    expect(w8.effectMagnitude).toBe('large');
  });

  it('computes exact SUS scores, Nielsen curve, balanced crossover & V-stage DR/Automator packs', () => {
    expect(computeSingleSusScore([5, 1, 5, 1, 5, 1, 5, 1, 5, 1])).toBe(100);
    expect(computeSingleSusScore([3, 3, 3, 3, 3, 3, 3, 3, 3, 3])).toBe(50);
    expect(computeSingleSusScore([1, 5, 1, 5, 1, 5, 1, 5, 1, 5])).toBe(0);
    expect(nielsenDiscoveryProbability(12)).toBeGreaterThan(98);

    const sus = computeSusSummary(DEFAULT_SUS_RESPONSES);
    expect(sus.userCount).toBe(12);
    expect(sus.meanSus).toBeGreaterThan(75);

    const schedule = generateBalancedCrossoverSchedule(TOUR_GUIDE_DATASET.apiEndpoints, '3-arm-latin');
    expect(schedule).toHaveLength(TOUR_GUIDE_DATASET.apiEndpoints.length);
    expect(schedule.some((s) => s.arm === 'RCV-NoContract' && s.antiLeakageNote.includes('知识泄漏'))).toBe(true);

    const cov = computeMultiDimCoverage(TOUR_GUIDE_DATASET);
    expect(cov.operationCoveragePct).toBe(100);

    const dr = generateDrIacPack(TOUR_GUIDE_DATASET);
    expect(dr.dockerComposeYml).toContain('postgis/postgis:16-3.4-alpine');
    expect(dr.drRestoreSh).toContain('sha256sum');

    const kit = generateAutomator2026Kit(TOUR_GUIDE_DATASET);
    expect(kit.kind).toBe('miniprogram-automator');
    expect(kit.compatLauncherMjs).toContain('CVE-2024-27980');
    expect(kit.compatLauncherMjs).toContain('getCurrentPages');
  });
});

describe('Universal Multi-Frontend Support (React, Vue, SourceMap, HAR & Web E2E/DR adaptation)', () => {
  it('analyzes React/TSX with axios.create wrapper, fetch, localStorage, and React Router via CLI AST', () => {
    const reactFixture = [
      {
        relPath: 'src/api/client.ts',
        content: `
          import axios from 'axios';
          const apiClient = axios.create({ baseURL: '/api/v2' });
          export default apiClient;
        `,
      },
      {
        relPath: 'src/pages/Tickets.tsx',
        content: `
          import React, { useState } from 'react';
          import apiClient from '../api/client';
          export function TicketsPage() {
            const [orders, setOrders] = useState([]);
            const load = async () => {
              const token = localStorage.getItem('auth_token');
              await apiClient.get('/api/v2/tickets/orders', { token });
              await fetch('/api/v2/tickets/summary', { method: 'GET' });
              setOrders([]);
            };
            return <Route path="/tickets" />;
          }
        `,
      },
    ];

    const out = analyzeFrontendProject(reactFixture, { projectName: 'react-ticketing' });
    expect(out.targetPlatform).toBe('react');
    expect(out.routeGraph.pages.some((p: { route: string }) => p.route === '/tickets')).toBe(true);
    expect(out.apiInventory.endpoints.map((e: { normalizedPath: string }) => e.normalizedPath)).toEqual(
      expect.arrayContaining(['/api/v2/tickets/orders', '/api/v2/tickets/summary'])
    );
    expect(out.storageContracts.map((s: { key: string }) => s.key)).toContain('auth_token');

    // Verify C/V platform artifacts auto-adapt to Web (Playwright + standard PostgreSQL)
    const webKit = generateE2eRegressionKit(out.rcvDataset);
    expect(webKit.kind).toBe('playwright-web');
    expect(webKit.launcherFilename).toBe('playwright-e2e-runner.mjs');
    expect(webKit.compatLauncherMjs).toContain("from 'playwright'");

    const webDr = generateDrIacPack(out.rcvDataset);
    expect(webDr.dockerComposeYml).toContain('postgres:16-alpine');
    expect(webDr.dockerComposeYml).not.toContain('postgis/postgis');

    const nonGeoPacket = buildMinimalContextPacket(out.rcvDataset.apiEndpoints[0], out.rcvDataset);
    expect(nonGeoPacket.part2MinimalDdlSql).not.toContain('CREATE EXTENSION IF NOT EXISTS postgis');
    expect(nonGeoPacket.part3ConstraintsPrompt).toContain('CORS');
  });

  it('analyzes Vue 3 SFC (<script>+<template>), unpacks SourceMap .map, and ingests HAR trace endpoints', () => {
    const vueAndArtifacts = [
      {
        relPath: 'src/views/Catalog.vue',
        content: `
          <template>
            <div v-if="ready">
              <div v-for="prod in products">{{ prod.skuName }}</div>
              <router-link to="/checkout">Checkout</router-link>
            </div>
          </template>
          <script setup>
          import axios from 'axios';
          import { ref } from 'vue';
          const ready = ref(true);
          const products = ref([]);
          async function fetchCatalog() {
            const res = await axios.get('/api/v1/catalog/items');
            products.value = res.data.items;
          }
          </script>
        `,
      },
      {
        relPath: 'dist/bundle.js.map',
        content: JSON.stringify({
          version: 3,
          sources: ['webpack:///src/legacyBilling.js'],
          sourcesContent: [`fetch('/api/v1/billing/invoice', { method: 'POST' });`],
        }),
      },
      {
        relPath: 'captures/session.har',
        content: JSON.stringify({
          log: {
            entries: [
              {
                request: { method: 'GET', url: 'https://shop.example.com/api/v1/cart?uid=7', queryString: [{ name: 'uid' }] },
                response: { content: { text: JSON.stringify({ code: 0, cartItems: [{ id: 1 }] }) } },
              },
            ],
          },
        }),
      },
    ];

    const out = analyzeFrontendProject(vueAndArtifacts, { projectName: 'vue-shop-amber' });
    const paths = out.apiInventory.endpoints.map((e: { normalizedPath: string }) => e.normalizedPath);
    expect(paths).toEqual(
      expect.arrayContaining(['/api/v1/catalog/items', '/api/v1/billing/invoice', '/api/v1/cart'])
    );
    const catalogApi = out.apiInventory.endpoints.find(
      (e: { normalizedPath: string }) => e.normalizedPath === '/api/v1/catalog/items'
    );
    expect(catalogApi.responseFields).toContain('products[].skuName');
    const cartApi = out.apiInventory.endpoints.find(
      (e: { normalizedPath: string }) => e.normalizedPath === '/api/v1/cart'
    );
    expect(cartApi.evidenceSources).toContain('trace');
  });
});
