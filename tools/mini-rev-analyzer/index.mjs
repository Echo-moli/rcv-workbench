#!/usr/bin/env node
/**
 * RCV Universal Frontend Static Analyzer (`tools/mini-rev-analyzer/index.mjs`)
 *
 * Real AST + Template + Config + SourceMap + HAR joint static analysis engine supporting:
 *  - WeChat Mini-Program (.js/.ts/.wxml/.json: wx.request, wx.cloud, app.json, usingComponents, Page.data/setData)
 *  - React / Next.js / TypeScript (.tsx/.jsx/.ts/.js: fetch, axios, custom wrapper tracing, React Router, useState/useReducer, localStorage/sessionStorage)
 *  - Vue 2 / Vue 3 / Nuxt (.vue SFC <script>+<template>: fetch/axios/$http, ref/reactive/defineStore, router.push, v-for/v-if/{{}} stitching)
 *  - SourceMap (.js.map/.map): unpacks sourcesContent into virtual source files for full AST analysis
 *  - HAR (.har): extracts real captured HTTP endpoints, params & response samples as high-confidence trace evidence
 *
 * Exports both `analyzeFrontendProject` (universal) and `analyzeMiniProgramProject` (backwards-compatible alias).
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as babelParser from '@babel/parser';
import traverseModule from '@babel/traverse';
import { Parser as HtmlParser } from 'htmlparser2';

const traverse = traverseModule.default ?? traverseModule;

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'miniprogram_npm',
  '.idea',
  '.vscode',
  'coverage',
]);

const SUPPORTED_EXTS = new Set([
  '.js',
  '.ts',
  '.jsx',
  '.tsx',
  '.mjs',
  '.cjs',
  '.vue',
  '.wxml',
  '.html',
  '.htm',
  '.json',
  '.wxss',
  '.wxs',
  '.map',
  '.har',
]);

function normalizePosix(p) {
  return p.replace(/\\/g, '/');
}

function collectFilesRecursive(rootDir) {
  const out = [];
  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (SUPPORTED_EXTS.has(ext)) {
          const content = fs.readFileSync(full, 'utf8');
          out.push({
            absPath: full,
            relPath: normalizePosix(path.relative(rootDir, full)),
            ext,
            content,
          });
        }
      }
    }
  }
  walk(rootDir);
  return out;
}

function parseJsAst(code, relPath) {
  try {
    return babelParser.parse(code, {
      sourceType: 'unambiguous',
      plugins: [
        'typescript',
        'jsx',
        'optionalChaining',
        'nullishCoalescingOperator',
        'classProperties',
        'decorators-legacy',
      ],
      errorRecovery: true,
    });
  } catch (err) {
    return { __parseError: `${relPath}: ${err.message}` };
  }
}

function extractVueSfcSections(sfcContent) {
  const scriptMatches = Array.from(sfcContent.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi));
  const scriptCode = scriptMatches.map((m) => m[1]).join('\n');
  const templateMatch = sfcContent.match(/<template\b[^>]*>([\s\S]*?)<\/template>/i);
  const templateHtml = templateMatch ? templateMatch[1] : '';
  return { scriptCode, templateHtml };
}

function parseTemplateMarkup(markup, mode = 'wxml') {
  const navigators = [];
  const customTags = new Set();
  const events = [];
  const interpolations = [];
  const loops = [];
  const conditionalVars = new Set();

  const BUILTIN_TAGS = new Set([
    'view', 'text', 'image', 'button', 'input', 'textarea', 'scroll-view', 'swiper', 'swiper-item',
    'icon', 'progress', 'rich-text', 'checkbox', 'checkbox-group', 'form', 'label', 'picker',
    'picker-view', 'radio', 'radio-group', 'slider', 'switch', 'navigator', 'audio', 'camera',
    'live-player', 'live-pusher', 'video', 'map', 'canvas', 'open-data', 'web-view', 'ad',
    'block', 'template', 'import', 'include', 'slot', 'wxs', 'cover-view', 'cover-image',
    'movable-area', 'movable-view', 'official-account', 'page-container', 'share-element',
    // Standard HTML tags for Vue / Web templates
    'div', 'span', 'p', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section',
    'article', 'header', 'footer', 'main', 'nav', 'aside', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'img', 'svg', 'path', 'select', 'option', 'strong', 'em', 'small', 'code', 'pre', 'br', 'hr',
  ]);

  const extractMustache = (text) => {
    const re = /\{\{([^}]+)\}\}/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      interpolations.push(m[1].trim());
    }
  };

  const parser = new HtmlParser(
    {
      onopentag(name, attribs) {
        const tag = name.toLowerCase();
        if (!BUILTIN_TAGS.has(tag)) {
          customTags.add(name);
        }
        if (tag === 'navigator' && attribs.url) {
          navigators.push({ url: attribs.url, openType: attribs['open-type'] || 'navigate' });
        }
        if ((tag === 'router-link' || tag === 'nuxt-link') && attribs.to) {
          navigators.push({ url: attribs.to, openType: 'router-link' });
        }
        if (tag === 'a' && attribs.href && attribs.href.startsWith('/')) {
          navigators.push({ url: attribs.href, openType: 'href' });
        }

        for (const [attr, val] of Object.entries(attribs)) {
          if (val) extractMustache(val);
          if (/^(bind|catch|mut-bind):?([a-zA-Z0-9_-]+)$/.test(attr) && val) {
            events.push({ tag: name, event: attr, handler: val.trim() });
          } else if (/^(@|v-on:)([a-zA-Z0-9_.-]+)$/.test(attr) && val) {
            events.push({ tag: name, event: attr, handler: val.trim() });
          }
          if (attr === 'wx:for' && val) {
            const listExpr = val.replace(/^\{\{|\}\}$/g, '').trim();
            loops.push({
              listExpr,
              itemVar: attribs['wx:for-item'] || 'item',
              indexVar: attribs['wx:for-index'] || 'index',
            });
          }
          if (attr === 'v-for' && val) {
            const m = val.match(/^\(?([a-zA-Z_$][a-zA-Z0-9_$]*)(?:\s*,\s*([a-zA-Z_$][a-zA-Z0-9_$]*))?\)?\s+(?:in|of)\s+([a-zA-Z_$][a-zA-Z0-9_$.]*)/);
            if (m) {
              loops.push({ listExpr: m[3], itemVar: m[1], indexVar: m[2] || 'index' });
            }
          }
          if (['wx:if', 'wx:elif', 'hidden', 'v-if', 'v-else-if', 'v-show'].includes(attr) && val) {
            const cleaned = val.replace(/^\{\{|\}\}$/g, '').trim();
            const idMatch = cleaned.match(/[a-zA-Z_$][a-zA-Z0-9_$.]*/);
            if (idMatch) conditionalVars.add(idMatch[0].split('.')[0]);
          }
        }
      },
      ontext(text) {
        extractMustache(text);
      },
    },
    { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true }
  );

  parser.write(markup);
  parser.end();

  const referencedPaths = new Set();
  for (const expr of interpolations) {
    const matches = expr.matchAll(/\b([a-zA-Z_$][a-zA-Z0-9_$]*(?:\.[a-zA-Z_$][a-zA-Z0-9_$]*)*)\b/g);
    for (const m of matches) {
      const token = m[1];
      if (!['true', 'false', 'null', 'undefined', 'Math', 'Date', 'String', 'Number'].includes(token)) {
        referencedPaths.add(token);
      }
    }
  }

  return {
    mode,
    navigators,
    customTags: Array.from(customTags),
    events,
    interpolations,
    referencedPaths: Array.from(referencedPaths),
    wxForLoops: loops,
    wxIfVars: Array.from(conditionalVars),
  };
}

function normalizeUrlPath(raw) {
  if (!raw) return '';
  let s = raw.trim();
  s = s.replace(/^https?:\/\/[^/]+/i, '');
  s = s.replace(/^\$\{[^}]+\}/, '');
  s = s.replace(/^\{[A-Z0-9_]*BASE[A-Z0-9_]*\}/i, '');
  s = s.replace(/^\{baseUrl\}/i, '');
  s = s.split('?')[0];
  if (!s) return '';
  if (!s.startsWith('/')) s = `/${s}`;
  return s.replace(/\/{2,}/g, '/');
}

function resolveExpressionToUrl(node, constBindings) {
  if (!node) return { rawUrl: '', normalizedPath: '', unresolvedDynamic: true };
  if (node.type === 'StringLiteral') {
    return {
      rawUrl: node.value,
      normalizedPath: normalizeUrlPath(node.value),
      unresolvedDynamic: false,
    };
  }
  if (node.type === 'Identifier') {
    if (constBindings.has(node.name)) {
      const bound = constBindings.get(node.name);
      return {
        rawUrl: bound,
        normalizedPath: normalizeUrlPath(bound),
        unresolvedDynamic: false,
      };
    }
    return { rawUrl: `\${${node.name}}`, normalizedPath: '', unresolvedDynamic: true };
  }
  if (node.type === 'TemplateLiteral') {
    let raw = '';
    let hasUnknownLeading = false;
    node.quasis.forEach((q, idx) => {
      raw += q.value.cooked ?? q.value.raw;
      if (idx < node.expressions.length) {
        const expr = node.expressions[idx];
        if (expr.type === 'Identifier' && constBindings.has(expr.name)) {
          raw += constBindings.get(expr.name);
        } else if (expr.type === 'Identifier') {
          if (idx === 0 && raw.trim() === '') hasUnknownLeading = true;
          raw += `{${expr.name}}`;
        } else if (expr.type === 'MemberExpression' && expr.property?.name) {
          raw += `{${expr.property.name}}`;
        } else {
          raw += '{param}';
        }
      }
    });
    const norm = normalizeUrlPath(raw);
    return {
      rawUrl: raw,
      normalizedPath: norm,
      unresolvedDynamic: hasUnknownLeading && !norm.startsWith('/'),
    };
  }
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = resolveExpressionToUrl(node.left, constBindings);
    const right = resolveExpressionToUrl(node.right, constBindings);
    const combined = `${left.rawUrl}${right.rawUrl}`;
    const norm = normalizeUrlPath(combined);
    const hasStaticSegment = /[a-zA-Z0-9_-]+\//.test(combined) || combined.includes('/api');
    return {
      rawUrl: combined,
      normalizedPath: norm,
      unresolvedDynamic: !hasStaticSegment,
    };
  }
  return { rawUrl: '<dynamic>', normalizedPath: '', unresolvedDynamic: true };
}

function extractObjectKeys(objExpr) {
  if (!objExpr || objExpr.type !== 'ObjectExpression') return [];
  const keys = [];
  for (const prop of objExpr.properties) {
    if (prop.type === 'ObjectProperty') {
      if (prop.key.type === 'Identifier') keys.push(prop.key.name);
      else if (prop.key.type === 'StringLiteral') keys.push(prop.key.value);
    }
  }
  return keys;
}

function getPropertyValue(objExpr, keyName) {
  if (!objExpr || objExpr.type !== 'ObjectExpression') return null;
  for (const prop of objExpr.properties) {
    if (prop.type === 'ObjectProperty') {
      const name =
        prop.key.type === 'Identifier'
          ? prop.key.name
          : prop.key.type === 'StringLiteral'
            ? prop.key.value
            : null;
      if (name === keyName) return prop.value;
    }
  }
  return null;
}

function resolveImportPath(fromRelPath, specifier, fileSet) {
  if (!specifier.startsWith('.')) return null;
  const baseDir = path.posix.dirname(fromRelPath);
  const raw = path.posix.normalize(path.posix.join(baseDir, specifier));
  const candidates = [
    raw,
    `${raw}.js`,
    `${raw}.ts`,
    `${raw}.tsx`,
    `${raw}.jsx`,
    `${raw}.vue`,
    `${raw}/index.js`,
    `${raw}/index.ts`,
    `${raw}/index.tsx`,
  ];
  for (const c of candidates) {
    if (fileSet.has(c)) return c;
  }
  return null;
}

function isWxMemberCall(callee, methodNames) {
  return (
    callee &&
    callee.type === 'MemberExpression' &&
    callee.object?.type === 'Identifier' &&
    callee.object.name === 'wx' &&
    callee.property?.type === 'Identifier' &&
    methodNames.includes(callee.property.name)
  );
}

function isHttpClientCall(callee) {
  if (!callee) return false;
  if (callee.type === 'Identifier' && ['fetch', 'axios'].includes(callee.name)) return true;
  if (isWxMemberCall(callee, ['request', 'downloadFile', 'uploadFile'])) return true;
  if (callee.type === 'MemberExpression' && callee.property?.type === 'Identifier') {
    const objName = callee.object?.type === 'Identifier' ? callee.object.name : '';
    const propName = callee.property.name;
    if (propName === 'callFunction') return true;
    if (
      ['axios', 'api', 'http', '$http', 'request', 'client', 'apiClient'].includes(objName) &&
      ['get', 'post', 'put', 'delete', 'patch', 'request'].includes(propName)
    ) {
      return true;
    }
    if (objName === 'axios' && propName === 'create') return true;
  }
  return false;
}

/**
 * Universal multi-frontend static analyzer.
 * @param {string | Array<{relPath: string, content: string}>} input
 * @param {{ projectName?: string, traces?: Array<{endpoint?: string, samples: unknown[]}>, thesisHints?: Array<{name: string}> }} options
 */
export function analyzeFrontendProject(input, options = {}) {
  const initialFiles =
    typeof input === 'string'
      ? collectFilesRecursive(input)
      : input.map((f) => ({
          absPath: f.relPath,
          relPath: normalizePosix(f.relPath),
          ext: path.extname(f.relPath).toLowerCase(),
          content: f.content,
        }));

  const projectName =
    options.projectName || (typeof input === 'string' ? path.basename(input) : 'frontend-project');

  const files = [...initialFiles];
  const parseWarnings = [];
  const frameworkVotes = {
    'wechat-miniprogram': 0,
    react: 0,
    vue: 0,
    'web-h5': 0,
    'bundle-sourcemap': 0,
  };
  const harExtractedApis = [];

  // Unpack .map SourceMaps into virtual source files & parse .har traces
  for (const f of initialFiles) {
    const cleanText = f.content.replace(/^\uFEFF/, '');
    if (f.ext === '.map') {
      try {
        const sm = JSON.parse(cleanText);
        if (Array.isArray(sm.sources) && Array.isArray(sm.sourcesContent)) {
          frameworkVotes['bundle-sourcemap'] += 3;
          sm.sources.forEach((srcName, idx) => {
            const srcCode = sm.sourcesContent[idx];
            if (typeof srcCode === 'string' && !srcName.includes('node_modules')) {
              const normSrc = normalizePosix(srcName.replace(/^webpack:\/\/\/?/, '').replace(/^\.\//, ''));
              const ext = path.extname(normSrc).toLowerCase() || '.js';
              files.push({
                absPath: `${f.absPath}#${normSrc}`,
                relPath: `sourcemap/${normSrc}`,
                ext,
                content: srcCode,
                fromSourceMap: true,
              });
            }
          });
        }
      } catch (err) {
        parseWarnings.push(`SourceMap parse error in ${f.relPath}: ${err.message}`);
      }
    } else if (f.ext === '.har') {
      try {
        const har = JSON.parse(cleanText);
        const entries = har?.log?.entries || [];
        for (const entry of entries) {
          const req = entry?.request;
          const resp = entry?.response;
          if (!req?.url) continue;
          const normPath = normalizeUrlPath(req.url);
          if (!normPath || /\.(js|css|png|jpg|svg|woff2?|ico)$/i.test(normPath)) continue;
          let respFields = [];
          let respExample = { ok: true };
          if (resp?.content?.text) {
            try {
              const parsedResp = JSON.parse(resp.content.text);
              respExample = parsedResp;
              if (parsedResp && typeof parsedResp === 'object') {
                respFields = Object.keys(parsedResp);
              }
            } catch {
              // non-JSON response body
            }
          }
          harExtractedApis.push({
            method: (req.method || 'GET').toUpperCase(),
            rawUrl: req.url,
            normalizedPath: normPath,
            file: f.relPath,
            line: 1,
            paramKeys: (req.queryString || []).map((q) => q.name).filter(Boolean),
            responseFields: respFields,
            responseExample: respExample,
          });
        }
      } catch (err) {
        parseWarnings.push(`HAR parse error in ${f.relPath}: ${err.message}`);
      }
    }
  }

  const fileByPath = new Map(files.map((f) => [f.relPath, f]));
  const fileSet = new Set(files.map((f) => f.relPath));

  // Parse all JSON, Templates (.wxml / .vue / .html), and JS/TS/JSX/TSX/Vue <script> ASTs
  const jsonMap = new Map();
  const templateMap = new Map();
  const astMap = new Map();

  for (const f of files) {
    const cleanText = f.content.replace(/^\uFEFF/, '');
    if (f.ext === '.json') {
      try {
        jsonMap.set(f.relPath, JSON.parse(cleanText));
      } catch (err) {
        parseWarnings.push(`JSON parse error in ${f.relPath}: ${err.message}`);
      }
    } else if (f.ext === '.wxml') {
      frameworkVotes['wechat-miniprogram'] += 2;
      templateMap.set(f.relPath, parseTemplateMarkup(cleanText, 'wxml'));
    } else if (f.ext === '.html' || f.ext === '.htm') {
      frameworkVotes['web-h5'] += 1;
      templateMap.set(f.relPath, parseTemplateMarkup(cleanText, 'html'));
    } else if (f.ext === '.vue') {
      frameworkVotes.vue += 3;
      const { scriptCode, templateHtml } = extractVueSfcSections(cleanText);
      if (templateHtml) {
        templateMap.set(f.relPath, parseTemplateMarkup(templateHtml, 'vue'));
      }
      if (scriptCode.trim()) {
        const ast = parseJsAst(scriptCode, f.relPath);
        if (ast.__parseError) parseWarnings.push(ast.__parseError);
        else astMap.set(f.relPath, ast);
      }
    } else if (['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'].includes(f.ext)) {
      if (f.ext === '.tsx' || f.ext === '.jsx') frameworkVotes.react += 2;
      if (/from\s+['"]react['"]|require\(['"]react['"]\)/.test(cleanText)) frameworkVotes.react += 2;
      if (/from\s+['"]vue['"]|defineStore|createApp/.test(cleanText)) frameworkVotes.vue += 2;
      if (/\bPage\s*\(|\bComponent\s*\(|\bwx\.(request|getStorage|navigateTo)/.test(cleanText)) {
        frameworkVotes['wechat-miniprogram'] += 2;
      }
      const ast = parseJsAst(cleanText, f.relPath);
      if (ast.__parseError) parseWarnings.push(ast.__parseError);
      else astMap.set(f.relPath, ast);
    }
  }

  // =========================================================================
  // PASS 1: Route Topology (app.json + React/Vue routes) & Wrapper Discovery
  // =========================================================================
  const appJson = jsonMap.get('app.json') || jsonMap.get('miniprogram/app.json') || {};
  const pages = [];
  if (Array.isArray(appJson.pages)) {
    frameworkVotes['wechat-miniprogram'] += 3;
    for (const p of appJson.pages) {
      pages.push({ route: `/${p.replace(/^\//, '')}`, subPackage: null });
    }
  }
  const subPackages = appJson.subPackages || appJson.subpackages || [];
  if (Array.isArray(subPackages)) {
    for (const sp of subPackages) {
      const root = (sp.root || '').replace(/^\/|\/$/g, '');
      for (const p of sp.pages || []) {
        pages.push({ route: `/${root}/${p.replace(/^\//, '')}`, subPackage: root });
      }
    }
  }
  const tabBarPages = (appJson.tabBar?.list || []).map((t) => `/${(t.pagePath || '').replace(/^\//, '')}`);

  // Identify wrapper files that encapsulate wx.request / fetch / axios.create
  const wrapperFiles = new Map();
  for (const [relPath, ast] of astMap.entries()) {
    const fnCallsHttp = new Map();
    let createsAxiosInstance = false;

    traverse(ast, {
      CallExpression(p) {
        if (
          p.node.callee.type === 'MemberExpression' &&
          p.node.callee.object?.name === 'axios' &&
          p.node.callee.property?.name === 'create'
        ) {
          createsAxiosInstance = true;
        }
      },
      FunctionDeclaration(p) {
        if (!p.node.id) return;
        let wraps = false;
        p.traverse({
          CallExpression(cp) {
            if (isHttpClientCall(cp.node.callee)) wraps = true;
          },
        });
        if (wraps) fnCallsHttp.set(p.node.id.name, true);
      },
      VariableDeclaration(p) {
        for (const decl of p.node.declarations) {
          if (
            decl.id.type === 'Identifier' &&
            (decl.init?.type === 'ArrowFunctionExpression' || decl.init?.type === 'FunctionExpression')
          ) {
            let wraps = false;
            p.traverse({
              CallExpression(cp) {
                if (isHttpClientCall(cp.node.callee)) wraps = true;
              },
            });
            if (wraps) fnCallsHttp.set(decl.id.name, true);
          }
        }
      },
    });

    const isLikelyWrapperFile =
      createsAxiosInstance ||
      (fnCallsHttp.size > 0 && /(?:request|http|client|api|fetch|service)/i.test(relPath));

    if (isLikelyWrapperFile) {
      const exported = new Set(fnCallsHttp.keys());
      exported.add('default');
      traverse(ast, {
        AssignmentExpression(p) {
          const left = p.node.left;
          if (
            left.type === 'MemberExpression' &&
            left.object?.name === 'module' &&
            left.property?.name === 'exports' &&
            p.node.right.type === 'ObjectExpression'
          ) {
            for (const k of extractObjectKeys(p.node.right)) exported.add(k);
          }
        },
        ExportNamedDeclaration(p) {
          if (p.node.declaration?.id?.name) exported.add(p.node.declaration.id.name);
        },
      });
      wrapperFiles.set(relPath, exported);
    }
  }

  // =========================================================================
  // PASS 2: Extract Route Edges, Components, APIs, State Machines, Storage
  // =========================================================================
  const routeEdges = [];
  const componentDeps = [];
  const apiInventory = [];
  const unresolvedDynamic = [];
  const pageFsms = [];
  const storageContracts = [];
  const moduleSummaries = [];

  // Mini-Program .json usingComponents + zombie component detection
  for (const [jsonPath, jsonObj] of jsonMap.entries()) {
    if (jsonPath.endsWith('app.json')) continue;
    const using = jsonObj?.usingComponents;
    if (using && typeof using === 'object') {
      const wxmlPath = jsonPath.replace(/\.json$/, '.wxml');
      const tpl = templateMap.get(wxmlPath);
      const usedTags = new Set(tpl?.customTags || []);
      for (const [tagName, compPath] of Object.entries(using)) {
        const isUsed = usedTags.has(tagName);
        componentDeps.push({
          owner: jsonPath.replace(/\.json$/, ''),
          tagName,
          componentPath: String(compPath),
          usedInWxml: isUsed,
          isZombie: !isUsed,
        });
      }
    }
  }

  // Template navigator / router-link edges
  for (const [tplPath, parsed] of templateMap.entries()) {
    const fromRoute = `/${tplPath.replace(/\.(wxml|vue|html|htm)$/, '').replace(/^miniprogram\//, '')}`;
    for (const nav of parsed.navigators) {
      routeEdges.push({
        from: fromRoute,
        to: nav.url.split('?')[0],
        trigger: `${parsed.mode}:<${nav.openType}>`,
        file: tplPath,
      });
    }
  }

  let apiCounter = 0;

  // Ingest HAR trace APIs first as high-confidence trace evidence
  for (const h of harExtractedApis) {
    apiCounter += 1;
    apiInventory.push({
      id: `api-har-${String(apiCounter).padStart(3, '0')}`,
      kind: 'har',
      method: h.method,
      rawUrl: h.rawUrl,
      normalizedPath: h.normalizedPath,
      file: h.file,
      line: 1,
      wrappedVia: null,
      paramKeys: h.paramKeys,
      authHeaders: [],
      responseFields: h.responseFields,
      responseExample: h.responseExample,
      evidenceSources: ['trace'],
      confidence: 0.94,
    });
  }

  for (const [relPath, ast] of astMap.entries()) {
    const fileContent = fileByPath.get(relPath)?.content || '';
    const loc = fileContent.split(/\r?\n/).length;
    const constBindings = new Map();
    const importedWrappers = new Map();
    const fileImports = [];
    const fileStorageKeys = [];
    const fileApiIds = [];

    const companionTpl =
      templateMap.get(relPath) ||
      templateMap.get(relPath.replace(/\.(js|ts)$/, '.wxml')) ||
      null;

    traverse(ast, {
      VariableDeclarator(p) {
        if (p.node.id.type === 'Identifier' && p.node.init?.type === 'StringLiteral') {
          constBindings.set(p.node.id.name, p.node.init.value);
        }
        if (
          p.node.init?.type === 'CallExpression' &&
          p.node.init.callee.type === 'Identifier' &&
          p.node.init.callee.name === 'require' &&
          p.node.init.arguments[0]?.type === 'StringLiteral'
        ) {
          const resolved = resolveImportPath(relPath, p.node.init.arguments[0].value, fileSet);
          if (resolved) {
            fileImports.push(resolved);
            if (wrapperFiles.has(resolved)) {
              if (p.node.id.type === 'Identifier') {
                importedWrappers.set(p.node.id.name, { sourceFile: resolved, kind: 'default' });
              } else if (p.node.id.type === 'ObjectPattern') {
                for (const prop of p.node.id.properties) {
                  if (prop.type === 'ObjectProperty' && prop.value.type === 'Identifier') {
                    importedWrappers.set(prop.value.name, {
                      sourceFile: resolved,
                      kind: 'named',
                      exportName: prop.key.name || prop.value.name,
                    });
                  }
                }
              }
            }
          }
        }
      },
      ImportDeclaration(p) {
        const resolved = resolveImportPath(relPath, p.node.source.value, fileSet);
        if (resolved) {
          fileImports.push(resolved);
          if (wrapperFiles.has(resolved)) {
            for (const s of p.node.specifiers) {
              if (s.type === 'ImportDefaultSpecifier' || s.type === 'ImportNamespaceSpecifier') {
                importedWrappers.set(s.local.name, { sourceFile: resolved, kind: 'default' });
              } else if (s.type === 'ImportSpecifier') {
                importedWrappers.set(s.local.name, {
                  sourceFile: resolved,
                  kind: 'named',
                  exportName: s.imported.name || s.local.name,
                });
              }
            }
          }
        }
      },
    });

    const stitchResponseFields = (callPath) => {
      const fields = new Set();
      const boundStateKeys = new Set();
      const enclosingFn = callPath.getFunctionParent();
      const targetPath = enclosingFn || callPath;

      targetPath.traverse({
        MemberExpression(mp) {
          const codeSlice = fileContent.slice(mp.node.start ?? 0, mp.node.end ?? 0);
          const m = codeSlice.match(/\b(?:res|response|result|data)\.data\.([a-zA-Z_$][a-zA-Z0-9_$.]*)/);
          if (m) fields.add(m[1]);
        },
        CallExpression(cp) {
          // Mini-Program setData({ key: ... })
          if (
            cp.node.callee.type === 'MemberExpression' &&
            cp.node.callee.property?.name === 'setData' &&
            cp.node.arguments[0]?.type === 'ObjectExpression'
          ) {
            for (const k of extractObjectKeys(cp.node.arguments[0])) boundStateKeys.add(k);
          }
          // React setXxx(...)
          if (cp.node.callee.type === 'Identifier' && /^set[A-Z]/.test(cp.node.callee.name)) {
            const stateVar =
              cp.node.callee.name.charAt(3).toLowerCase() + cp.node.callee.name.slice(4);
            boundStateKeys.add(stateVar);
          }
        },
        AssignmentExpression(ap) {
          // Vue ref.value = ...
          if (
            ap.node.left.type === 'MemberExpression' &&
            ap.node.left.property?.name === 'value' &&
            ap.node.left.object?.type === 'Identifier'
          ) {
            boundStateKeys.add(ap.node.left.object.name);
          }
        },
      });

      if (companionTpl) {
        for (const key of boundStateKeys) {
          fields.add(key);
          for (const refPath of companionTpl.referencedPaths) {
            if (refPath.startsWith(`${key}.`)) fields.add(refPath.slice(key.length + 1));
          }
          for (const loop of companionTpl.wxForLoops) {
            if (loop.listExpr === key || loop.listExpr.startsWith(`${key}.`)) {
              for (const refPath of companionTpl.referencedPaths) {
                if (refPath.startsWith(`${loop.itemVar}.`)) {
                  fields.add(`${key}[].${refPath.slice(loop.itemVar.length + 1)}`);
                }
              }
            }
          }
        }
      } else {
        for (const key of boundStateKeys) fields.add(key);
      }

      return Array.from(fields);
    };

    const registerApi = ({ kind, method, urlRes, paramKeys, authHeaders, line, callPath, wrappedVia }) => {
      const responseFields = stitchResponseFields(callPath);
      if (urlRes.unresolvedDynamic) {
        unresolvedDynamic.push({
          file: relPath,
          line,
          kind,
          rawExpression: urlRes.rawUrl,
          contextSnippet: fileContent
            .split(/\r?\n/)
            .slice(Math.max(0, line - 2), line + 3)
            .join('\n'),
          reason: 'UNRESOLVED_DYNAMIC: URL 包含运行时动态变量且无法静态求值，严禁脚本猜测，请人工复核。',
        });
        return;
      }
      if (!urlRes.normalizedPath) return;

      apiCounter += 1;
      const id = `api-ast-${String(apiCounter).padStart(3, '0')}`;
      fileApiIds.push(id);
      apiInventory.push({
        id,
        kind,
        method: (method || 'GET').toUpperCase(),
        rawUrl: urlRes.rawUrl,
        normalizedPath: urlRes.normalizedPath,
        file: relPath,
        line,
        wrappedVia: wrappedVia || null,
        paramKeys,
        authHeaders,
        responseFields,
        evidenceSources: ['code'],
        confidence: wrappedVia ? 0.84 : 0.88,
      });
    };

    const stateKeys = [];
    const stateTransitions = [];
    let isViewOrPage = false;

    traverse(ast, {
      // React Router <Route path="/tickets" />
      JSXOpeningElement(p) {
        if (p.node.name?.type === 'JSXIdentifier' && p.node.name.name === 'Route') {
          const pathAttr = p.node.attributes.find(
            (a) => a.type === 'JSXAttribute' && a.name?.name === 'path'
          );
          if (pathAttr?.value?.type === 'StringLiteral') {
            pages.push({ route: pathAttr.value.value, subPackage: null });
          }
        }
      },
      // React useState / Vue ref / reactive
      VariableDeclarator(p) {
        const init = p.node.init;
        if (init?.type === 'CallExpression' && init.callee.type === 'Identifier') {
          if (
            (init.callee.name === 'useState' || init.callee.name === 'useReducer') &&
            p.node.id.type === 'ArrayPattern' &&
            p.node.id.elements[0]?.type === 'Identifier'
          ) {
            isViewOrPage = true;
            stateKeys.push(p.node.id.elements[0].name);
          } else if (
            ['ref', 'reactive', 'computed'].includes(init.callee.name) &&
            p.node.id.type === 'Identifier'
          ) {
            isViewOrPage = true;
            stateKeys.push(p.node.id.name);
          }
        }
      },
      CallExpression(p) {
        const callee = p.node.callee;
        const line = p.node.loc?.start.line ?? 1;

        // A. Mini-Program Page({...}) / Component({...})
        if (
          callee.type === 'Identifier' &&
          (callee.name === 'Page' || callee.name === 'Component') &&
          p.node.arguments[0]?.type === 'ObjectExpression'
        ) {
          isViewOrPage = true;
          const dataProp = getPropertyValue(p.node.arguments[0], 'data');
          if (dataProp?.type === 'ObjectExpression') {
            stateKeys.push(...extractObjectKeys(dataProp));
          }
        }

        // B. Route transitions: wx.navigateTo / router.push / navigate('/...')
        if (isWxMemberCall(callee, ['navigateTo', 'redirectTo', 'switchTab', 'reLaunch', 'navigateBack'])) {
          const fromRoute = `/${relPath.replace(/\.(js|ts)$/, '').replace(/^miniprogram\//, '')}`;
          const urlVal = getPropertyValue(p.node.arguments[0], 'url');
          const resolved = urlVal
            ? resolveExpressionToUrl(urlVal, constBindings)
            : { rawUrl: '<back>', normalizedPath: '<back>' };
          routeEdges.push({
            from: fromRoute,
            to: resolved.normalizedPath || resolved.rawUrl,
            trigger: `wx.${callee.property.name}`,
            file: relPath,
            line,
          });
        } else if (
          (callee.type === 'MemberExpression' &&
            ['router', '$router', 'history'].includes(callee.object?.name || '') &&
            ['push', 'replace'].includes(callee.property?.name || '')) ||
          (callee.type === 'Identifier' && callee.name === 'navigate')
        ) {
          const arg0 = p.node.arguments[0];
          const pathNode =
            arg0?.type === 'ObjectExpression' ? getPropertyValue(arg0, 'path') : arg0;
          if (pathNode) {
            const resolved = resolveExpressionToUrl(pathNode, constBindings);
            if (!resolved.unresolvedDynamic && resolved.normalizedPath) {
              routeEdges.push({
                from: `/${relPath.replace(/\.(tsx|jsx|ts|js|vue)$/, '')}`,
                to: resolved.normalizedPath,
                trigger: callee.type === 'Identifier' ? 'navigate()' : `${callee.object.name}.${callee.property.name}`,
                file: relPath,
                line,
              });
            }
          }
        }

        // C. Storage contracts: wx.Storage + Web localStorage / sessionStorage
        if (
          isWxMemberCall(callee, [
            'setStorage',
            'setStorageSync',
            'getStorage',
            'getStorageSync',
            'removeStorage',
            'removeStorageSync',
          ])
        ) {
          const methodName = callee.property.name;
          const op = methodName.startsWith('set') ? 'write' : methodName.startsWith('remove') ? 'remove' : 'read';
          let keyName = null;
          if (methodName.endsWith('Sync') && p.node.arguments[0]?.type === 'StringLiteral') {
            keyName = p.node.arguments[0].value;
          } else if (p.node.arguments[0]?.type === 'ObjectExpression') {
            const kNode = getPropertyValue(p.node.arguments[0], 'key');
            if (kNode?.type === 'StringLiteral') keyName = kNode.value;
          }
          if (keyName) {
            fileStorageKeys.push(keyName);
            storageContracts.push({ key: keyName, op, api: `wx.${methodName}`, file: relPath, line });
          }
        } else if (
          callee.type === 'MemberExpression' &&
          callee.object?.type === 'Identifier' &&
          ['localStorage', 'sessionStorage'].includes(callee.object.name) &&
          callee.property?.type === 'Identifier' &&
          ['getItem', 'setItem', 'removeItem'].includes(callee.property.name) &&
          p.node.arguments[0]?.type === 'StringLiteral'
        ) {
          const keyName = p.node.arguments[0].value;
          const op =
            callee.property.name === 'setItem'
              ? 'write'
              : callee.property.name === 'removeItem'
                ? 'remove'
                : 'read';
          fileStorageKeys.push(keyName);
          storageContracts.push({
            key: keyName,
            op,
            api: `${callee.object.name}.${callee.property.name}`,
            file: relPath,
            line,
          });
        }

        // D. Direct wx.request({...})
        if (isWxMemberCall(callee, ['request', 'downloadFile', 'uploadFile'])) {
          const arg0 = p.node.arguments[0];
          if (arg0?.type === 'ObjectExpression') {
            const urlNode = getPropertyValue(arg0, 'url');
            const methodNode = getPropertyValue(arg0, 'method');
            const dataNode = getPropertyValue(arg0, 'data');
            const headerNode = getPropertyValue(arg0, 'header');
            const isGenericWrapperParam =
              wrapperFiles.has(relPath) &&
              urlNode &&
              (urlNode.type === 'Identifier' ||
                (urlNode.type === 'BinaryExpression' &&
                  urlNode.right.type === 'Identifier' &&
                  ['url', 'path', 'endpoint'].includes(urlNode.right.name)));
            if (!isGenericWrapperParam) {
              registerApi({
                kind: `wx.${callee.property.name}`,
                method:
                  methodNode?.type === 'StringLiteral'
                    ? methodNode.value
                    : callee.property.name === 'uploadFile'
                      ? 'POST'
                      : 'GET',
                urlRes: resolveExpressionToUrl(urlNode, constBindings),
                paramKeys: extractObjectKeys(dataNode),
                authHeaders: extractObjectKeys(headerNode),
                line,
                callPath: p,
              });
            }
          }
        }

        // E. Direct fetch(url, init)
        if (callee.type === 'Identifier' && callee.name === 'fetch') {
          const urlNode = p.node.arguments[0];
          const initNode = p.node.arguments[1];
          const isGenericWrapperParam =
            wrapperFiles.has(relPath) && urlNode?.type === 'Identifier';
          if (!isGenericWrapperParam && urlNode) {
            const methodNode = getPropertyValue(initNode, 'method');
            const headerNode = getPropertyValue(initNode, 'headers');
            registerApi({
              kind: 'fetch',
              method: methodNode?.type === 'StringLiteral' ? methodNode.value : 'GET',
              urlRes: resolveExpressionToUrl(urlNode, constBindings),
              paramKeys: [],
              authHeaders: extractObjectKeys(headerNode),
              line,
              callPath: p,
            });
          }
        }

        // F. Direct axios.get/post/put/delete(...) or axios({ url, method })
        if (
          callee.type === 'MemberExpression' &&
          callee.object?.type === 'Identifier' &&
          ['axios', '$http'].includes(callee.object.name) &&
          callee.property?.type === 'Identifier' &&
          ['get', 'post', 'put', 'delete', 'patch'].includes(callee.property.name)
        ) {
          const urlNode = p.node.arguments[0];
          const arg1 = p.node.arguments[1];
          const isGenericWrapperParam =
            wrapperFiles.has(relPath) && urlNode?.type === 'Identifier';
          if (!isGenericWrapperParam && urlNode) {
            registerApi({
              kind: 'axios',
              method: callee.property.name.toUpperCase(),
              urlRes: resolveExpressionToUrl(urlNode, constBindings),
              paramKeys: extractObjectKeys(arg1),
              authHeaders: [],
              line,
              callPath: p,
            });
          }
        } else if (
          callee.type === 'Identifier' &&
          callee.name === 'axios' &&
          p.node.arguments[0]?.type === 'ObjectExpression'
        ) {
          const arg0 = p.node.arguments[0];
          const urlNode = getPropertyValue(arg0, 'url');
          const methodNode = getPropertyValue(arg0, 'method');
          const dataNode = getPropertyValue(arg0, 'data') || getPropertyValue(arg0, 'params');
          registerApi({
            kind: 'axios',
            method: methodNode?.type === 'StringLiteral' ? methodNode.value : 'GET',
            urlRes: resolveExpressionToUrl(urlNode, constBindings),
            paramKeys: extractObjectKeys(dataNode),
            authHeaders: [],
            line,
            callPath: p,
          });
        }

        // G. Direct wx.cloud.callFunction({ name, data })
        if (
          callee.type === 'MemberExpression' &&
          callee.property?.name === 'callFunction' &&
          p.node.arguments[0]?.type === 'ObjectExpression'
        ) {
          const arg0 = p.node.arguments[0];
          const nameNode = getPropertyValue(arg0, 'name');
          const dataNode = getPropertyValue(arg0, 'data');
          if (nameNode?.type === 'StringLiteral') {
            registerApi({
              kind: 'wx.cloud.callFunction',
              method: 'POST',
              urlRes: {
                rawUrl: `cloud://${nameNode.value}`,
                normalizedPath: `/cloud/${nameNode.value}`,
                unresolvedDynamic: false,
              },
              paramKeys: extractObjectKeys(dataNode),
              authHeaders: [],
              line,
              callPath: p,
            });
          }
        }

        // H. Inter-procedural wrapper call tracing (works for wx.request, fetch, and axios.create wrappers!)
        if (callee.type === 'Identifier' && importedWrappers.has(callee.name)) {
          const info = importedWrappers.get(callee.name);
          const arg0 = p.node.arguments[0];
          const arg1 = p.node.arguments[1];
          if (arg0?.type === 'ObjectExpression') {
            const urlNode = getPropertyValue(arg0, 'url');
            const methodNode = getPropertyValue(arg0, 'method');
            const dataNode = getPropertyValue(arg0, 'data') || getPropertyValue(arg0, 'params');
            registerApi({
              kind: 'wrapped-http',
              method: methodNode?.type === 'StringLiteral' ? methodNode.value : 'GET',
              urlRes: resolveExpressionToUrl(urlNode, constBindings),
              paramKeys: extractObjectKeys(dataNode),
              authHeaders: [],
              line,
              callPath: p,
              wrappedVia: `${info.sourceFile}:${callee.name}`,
            });
          } else if (arg0) {
            const guessedMethod = /^(post|put|del|delete)/i.test(callee.name)
              ? callee.name.toUpperCase().replace(/^DEL$/, 'DELETE')
              : 'GET';
            registerApi({
              kind: 'wrapped-http',
              method: guessedMethod,
              urlRes: resolveExpressionToUrl(arg0, constBindings),
              paramKeys: extractObjectKeys(arg1),
              authHeaders: [],
              line,
              callPath: p,
              wrappedVia: `${info.sourceFile}:${callee.name}`,
            });
          }
        } else if (
          callee.type === 'MemberExpression' &&
          callee.object.type === 'Identifier' &&
          importedWrappers.has(callee.object.name) &&
          callee.property.type === 'Identifier'
        ) {
          const info = importedWrappers.get(callee.object.name);
          const propName = callee.property.name.toLowerCase();
          const methodMap = { get: 'GET', post: 'POST', put: 'PUT', delete: 'DELETE', del: 'DELETE', patch: 'PUT' };
          const method = methodMap[propName] || 'GET';
          const arg0 = p.node.arguments[0];
          const arg1 = p.node.arguments[1];
          if (arg0?.type === 'ObjectExpression') {
            const urlNode = getPropertyValue(arg0, 'url');
            const methodNode = getPropertyValue(arg0, 'method');
            const dataNode = getPropertyValue(arg0, 'data') || getPropertyValue(arg0, 'params');
            registerApi({
              kind: 'wrapped-http',
              method: methodNode?.type === 'StringLiteral' ? methodNode.value : method,
              urlRes: resolveExpressionToUrl(urlNode, constBindings),
              paramKeys: extractObjectKeys(dataNode),
              authHeaders: [],
              line,
              callPath: p,
              wrappedVia: `${info.sourceFile}:${callee.object.name}.${callee.property.name}`,
            });
          } else if (arg0) {
            registerApi({
              kind: 'wrapped-http',
              method,
              urlRes: resolveExpressionToUrl(arg0, constBindings),
              paramKeys: extractObjectKeys(arg1),
              authHeaders: [],
              line,
              callPath: p,
              wrappedVia: `${info.sourceFile}:${callee.object.name}.${callee.property.name}`,
            });
          }
        }

        // I. State updates: this.setData({...}) or React setXxx(...)
        if (
          callee.type === 'MemberExpression' &&
          callee.property?.name === 'setData' &&
          p.node.arguments[0]?.type === 'ObjectExpression'
        ) {
          const parentFn = p.getFunctionParent();
          const triggerName = parentFn?.node?.id?.name || parentFn?.parent?.key?.name || 'anonymous';
          stateTransitions.push({
            trigger: triggerName,
            updatedKeys: extractObjectKeys(p.node.arguments[0]),
            line,
          });
        } else if (callee.type === 'Identifier' && /^set[A-Z]/.test(callee.name)) {
          const parentFn = p.getFunctionParent();
          const triggerName = parentFn?.node?.id?.name || 'handler';
          stateTransitions.push({
            trigger: triggerName,
            updatedKeys: [callee.name.charAt(3).toLowerCase() + callee.name.slice(4)],
            line,
          });
        }
      },
    });

    if (isViewOrPage || stateKeys.length > 0 || stateTransitions.length > 0) {
      pageFsms.push({
        file: relPath,
        initialStateKeys: Array.from(new Set(stateKeys)),
        conditionalRenderVars: companionTpl?.wxIfVars || [],
        wxmlEvents: companionTpl?.events || [],
        transitions: stateTransitions,
      });
    }

    moduleSummaries.push({
      relPath,
      loc,
      imports: Array.from(new Set(fileImports)),
      storageKeys: Array.from(new Set(fileStorageKeys)),
      apiIds: fileApiIds,
      isWrapper: wrapperFiles.has(relPath),
      snippet: fileContent.split(/\r?\n/).slice(0, 18).join('\n'),
    });
  }

  // Determine dominant targetPlatform
  const sortedFrameworks = Object.entries(frameworkVotes)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const targetPlatform =
    sortedFrameworks.length === 0
      ? 'web-h5'
      : sortedFrameworks.length > 1 && sortedFrameworks[1][1] >= sortedFrameworks[0][1] * 0.6
        ? 'mixed'
        : sortedFrameworks[0][0];

  // =========================================================================
  // PASS 3: Synthesize Universal RcvDataset JSON
  // =========================================================================
  const modIdMap = new Map();
  const modules = moduleSummaries.map((m, idx) => {
    const id = `mod-ast-${idx + 1}`;
    modIdMap.set(m.relPath, id);
    const cat =
      /(?:pages|views|routes|app)\//i.test(m.relPath)
        ? 'pages'
        : /components?\//i.test(m.relPath)
          ? 'components'
          : /(?:services?|api|http|client)\//i.test(m.relPath)
            ? 'services'
            : /stores?|redux|pinia/i.test(m.relPath)
              ? 'store'
              : 'utils';
    const complexity = Math.min(50, Math.max(4, Math.round(m.loc / 12) + m.apiIds.length * 4));
    const heightTier =
      complexity >= 35 ? 5 : complexity >= 25 ? 4 : complexity >= 16 ? 3 : complexity >= 10 ? 2 : 1;
    return {
      id,
      name: path.posix.basename(m.relPath),
      path: m.relPath,
      category: cat,
      district:
        cat === 'pages'
          ? 'Pages · 核心页面区'
          : cat === 'components'
            ? 'Components · 组件区'
            : cat === 'services'
              ? 'Services · 网络契约层'
              : cat === 'store'
                ? 'Store · 状态管理层'
                : 'Utils · 基础工具层',
      loc: m.loc,
      complexity,
      heightTier,
      storageKeys: m.storageKeys,
      apiIds: m.apiIds,
      stateIds: [],
      uiElementIds: [],
      dependencies: [],
      evidenceSources: ['code'],
      confidence: 0.88,
      diffStatus: 'code_only',
      grade: m.apiIds.length > 0 ? 'A' : 'B',
      summary: `AST 静态提取模块（${m.loc} 行，${m.apiIds.length} 个接口调用，${m.storageKeys.length} 个缓存键）`,
      codeSnippet: m.snippet,
    };
  });

  moduleSummaries.forEach((m, idx) => {
    modules[idx].dependencies = m.imports.map((imp) => modIdMap.get(imp)).filter(Boolean);
  });

  const apiEndpoints = apiInventory.map((a) => {
    const modId = modIdMap.get(a.file);
    const reqSchema = {};
    for (const k of a.paramKeys) reqSchema[k] = 'string (AST extracted)';
    const respObj = {};
    for (const f of a.responseFields) respObj[f] = '<extracted_from_state_template>';
    return {
      id: a.id,
      method: ['GET', 'POST', 'PUT', 'DELETE'].includes(a.method) ? a.method : 'GET',
      path: a.normalizedPath,
      summary: `${a.method} ${a.normalizedPath} (${path.posix.basename(a.file)}:${a.line})`,
      tag: a.normalizedPath.split('/')[2] || 'default',
      moduleIds: modId ? [modId] : [],
      stateIds: [],
      uiElementIds: [],
      diffStatus: a.evidenceSources.includes('trace') ? 'consistent' : 'code_only',
      confidence: a.confidence,
      evidenceSources: a.evidenceSources,
      requestSchema: Object.keys(reqSchema).length > 0 ? reqSchema : { _note: '无显式入参' },
      responseExample:
        a.responseExample || { code: 0, data: Object.keys(respObj).length > 0 ? respObj : { ok: true } },
      mockLatencyMs: 35,
      contractVerified: false,
      cloudbaseFnName: a.normalizedPath.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, ''),
      selfHostedHandler: `Handler_${a.id}()`,
    };
  });

  const stateNodes = pageFsms.map((fsm, idx) => {
    const modId = modIdMap.get(fsm.file) || '';
    const stId = `st-ast-${idx + 1}`;
    const mod = modules.find((m) => m.id === modId);
    if (mod) mod.stateIds.push(stId);
    return {
      id: stId,
      label: path.posix.basename(fsm.file, path.extname(fsm.file)),
      enLabel: fsm.file,
      type: idx === 0 ? 'initial' : 'normal',
      group: 'discovery',
      x: 120 + (idx % 4) * 220,
      y: 120 + Math.floor(idx / 4) * 160,
      moduleId: modId,
      apiIds: mod ? mod.apiIds : [],
      uiElementIds: [],
      description: `状态键: ${fsm.initialStateKeys.join(', ') || '无'}；条件渲染变量: ${fsm.conditionalRenderVars.join(', ') || '无'}`,
    };
  });

  const threeSourceDiffs = apiInventory.map((a, idx) => ({
    id: `diff-ast-${idx + 1}`,
    entityType: 'api',
    name: `${a.method} ${a.normalizedPath}`,
    moduleId: modIdMap.get(a.file),
    apiId: a.id,
    status: a.evidenceSources.includes('trace') ? 'consistent' : 'code_only',
    inCode: a.evidenceSources.includes('code'),
    inDoc: false,
    inTrace: a.evidenceSources.includes('trace'),
    confidence: a.confidence,
    detail: `通用 AST 引擎于 ${a.file}:${a.line} (${a.kind}) 提取${a.wrappedVia ? `（跨过程追踪自 ${a.wrappedVia}）` : ''}。`,
    resolution: '待补充设计文档与端侧 Trace 样本后完成三源交叉定级。',
  }));

  const reconstructabilityMatrix = apiInventory.map((a, idx) => ({
    id: `rec-ast-${idx + 1}`,
    featureName: `${a.method} ${a.normalizedPath}`,
    moduleId: modIdMap.get(a.file) || '',
    apiIds: [a.id],
    evidenceScore: Math.round(a.confidence * 100),
    businessValue: 80,
    rebuildCost: 35,
    grade: a.confidence >= 0.85 ? 'A' : 'B',
    rationale: `基于 ${a.file}:${a.line} (${a.kind}) 提取，响应字段 ${a.responseFields.length} 项。`,
    status: 'mocked',
  }));

  const rcvDataset = {
    metadata: {
      projectName: `${projectName} (RCV Universal AST 实测)`,
      miniProgramName: projectName,
      version: '1.0.0-ast',
      isSandboxDemo: false,
      sandboxBannerText: `由 RCV 通用前端 AST 引擎真实解析生成 (${targetPlatform} · ${files.length} 文件)`,
      generatedAt: new Date().toISOString(),
      targetPlatform,
      legacyAssetsSummary: {
        frontendFiles: files.length,
        thesisChapters: options.thesisHints?.length || 0,
        runtimeTraces: harExtractedApis.length + (options.traces?.length || 0),
      },
    },
    modules,
    threeSourceDiffs,
    reconstructabilityMatrix,
    miniProgramPages: pages.map((p, idx) => ({
      id: `page-ast-${idx + 1}`,
      title: p.route,
      route: p.route,
      moduleId: modIdMap.get(`${p.route.replace(/^\//, '')}.js`) || '',
      description: p.subPackage ? `分包 ${p.subPackage} 页面` : '路由页面',
      elements: [],
    })),
    stateNodes,
    stateTransitions: routeEdges.slice(0, 20).map((edge, idx) => ({
      id: `tr-ast-${idx + 1}`,
      from: stateNodes[0]?.id || 'st-ast-1',
      to: stateNodes[Math.min(idx + 1, Math.max(0, stateNodes.length - 1))]?.id || 'st-ast-1',
      event: edge.trigger,
      action: `route -> ${edge.to}`,
    })),
    apiEndpoints,
    aiLoopTasks: apiEndpoints.map((api, idx) => ({
      id: `ai-ast-${idx + 1}`,
      apiId: api.id,
      title: `${api.method} ${api.path} 后端接口生成`,
      stage: 'generate',
      status: 'needs_review',
      iteration: 1,
      staticIssues: 0,
      contractPassRate: 0,
      promptSummary: `依据 AST 提取的 ${api.path} 契约切片与最小 DDL 生成服务端实现。`,
      diffNote: '等待 OpenAPI 契约固化与 Prism Mock 零改动联调。',
    })),
    architectureComparison: [],
    seedDataPipeline: [],
    e2ePaths: [],
    drDrillSteps: [],
    experiments: [],
    vPhaseMetrics: {
      contractCoveragePct: 0,
      pageAvailabilityPct: 0,
      e2ePassCount: 0,
      e2eTotalCount: 0,
      avgMockLatencyMs: 35,
      drDrillRtoSec: 0,
      seedDataIntegrityPct: 0,
    },
  };

  const hashManifest = initialFiles.map((f) => ({
    path: f.relPath,
    bytes: Buffer.byteLength(f.content, 'utf8'),
    sha256: crypto.createHash('sha256').update(f.content, 'utf8').digest('hex'),
  }));

  return {
    targetPlatform,
    frameworkVotes,
    routeGraph: { pages, tabBarPages, edges: routeEdges },
    componentDeps: {
      totalDeclarations: componentDeps.length,
      zombieComponents: componentDeps.filter((c) => c.isZombie),
      dependencies: componentDeps,
    },
    apiInventory: {
      totalResolved: apiInventory.length,
      totalUnresolvedDynamic: unresolvedDynamic.length,
      wrapperFiles: Array.from(wrapperFiles.keys()),
      endpoints: apiInventory,
      unresolvedDynamic,
    },
    pageFsms,
    storageContracts,
    hashManifest,
    parseWarnings,
    rcvDataset,
  };
}

// Backwards-compatible alias
export const analyzeMiniProgramProject = analyzeFrontendProject;

const isDirectCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

if (isDirectCli) {
  const args = process.argv.slice(2);
  const srcDir = args.find((a) => !a.startsWith('-'));
  const outIdx = args.indexOf('--out');
  const outDir = outIdx >= 0 && args[outIdx + 1] ? args[outIdx + 1] : path.resolve(process.cwd(), 'rcv-analysis-output');

  if (!srcDir || !fs.existsSync(srcDir)) {
    console.error('Usage: node tools/mini-rev-analyzer/index.mjs <frontendSourceDir> [--out <outputDir>]');
    process.exit(1);
  }

  const result = analyzeFrontendProject(path.resolve(srcDir));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'route-graph.json'), JSON.stringify(result.routeGraph, null, 2));
  fs.writeFileSync(path.join(outDir, 'component-deps.json'), JSON.stringify(result.componentDeps, null, 2));
  fs.writeFileSync(path.join(outDir, 'api-inventory.raw.json'), JSON.stringify(result.apiInventory, null, 2));
  fs.writeFileSync(path.join(outDir, 'page-fsm.json'), JSON.stringify(result.pageFsms, null, 2));
  fs.writeFileSync(path.join(outDir, 'storage-contract.json'), JSON.stringify(result.storageContracts, null, 2));
  fs.writeFileSync(path.join(outDir, 'legacy-sha256-manifest.json'), JSON.stringify(result.hashManifest, null, 2));
  fs.writeFileSync(path.join(outDir, 'rcv-dataset.json'), JSON.stringify(result.rcvDataset, null, 2));

  console.log(`[rcv-analyzer] Universal analysis complete (${result.targetPlatform}) -> ${outDir}`);
  console.log(
    `  Pages/Routes: ${result.routeGraph.pages.length}, APIs: ${result.apiInventory.totalResolved} resolved, ${result.apiInventory.totalUnresolvedDynamic} UNRESOLVED_DYNAMIC`
  );
  console.log(
    `  State Machines: ${result.pageFsms.length}, Storage contracts: ${result.storageContracts.length}, Zombies: ${result.componentDeps.zombieComponents.length}`
  );
}
