'use strict';

/**
 * 仓库契约测试：脚本元数据、独立性、Trusted Types 与文档链接校验
 *
 * 将原本靠人工遵守、容易漂移的仓库约定固化为自动化测试。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src');
const docsDir = path.join(root, 'docs/scripts');
const agentsPath = path.join(root, 'AGENTS.md');

const scripts = fs
  .readdirSync(srcDir)
  .filter((file) => file.endsWith('.user.js'))
  .sort();
const docs = fs.existsSync(docsDir)
  ? fs
      .readdirSync(docsDir)
      .filter((file) => file.endsWith('.md'))
      .sort()
  : [];

function readScript(file) {
  return fs.readFileSync(path.join(srcDir, file), 'utf8');
}

function stripHeaderAndComments(source) {
  const marker = '// ==/UserScript==';
  const index = source.indexOf(marker);
  const body = index === -1 ? source : source.slice(index + marker.length);
  return body
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

function baseName(file) {
  return file.replace(/\.user\.js$/, '');
}

// 元数据块之后是一个被立即调用的函数体，而不是在枚举 (function.../(() =>... 的具体写法
function isIifeWrapped(source) {
  const marker = '// ==/UserScript==';
  const index = source.indexOf(marker);
  const body = (index === -1 ? source : source.slice(index + marker.length))
    .replace(/^(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)+/, '');
  return /^(\(|!function\b)/.test(body) && /[)}]\s*\(\s*\)\s*;\s*$/.test(body);
}

// 历史站点专用脚本的遗留 innerHTML 赋值计数上限（只降不升，防新增）
const LEGACY_INNER_HTML_LIMIT = {
  'age-video-download.user.js': 1,
  'agedm.user.js': 1,
  'jvs.user.js': 2,
};

test('没有孤立的脚本文档', () => {
  const known = new Set(scripts.map(baseName));
  for (const doc of docs) {
    assert.ok(known.has(doc.replace(/\.md$/, '')), `docs/scripts/${doc} 没有对应脚本`);
  }
});

test('AGENTS.md 站内相对链接全部有效', () => {
  const content = fs.readFileSync(agentsPath, 'utf8');
  for (const match of content.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
    const target = match[1].trim();
    if (/^(?:https?:|mailto:)/i.test(target)) continue;
    if (/<[^>]+>/.test(target)) {
      const parentDir = path.dirname(target.replace(/<[^>]+>/g, 'placeholder'));
      assert.ok(
        fs.existsSync(path.join(root, parentDir)),
        `AGENTS.md 模板链接目录不存在：${target}`,
      );
      continue;
    }
    assert.ok(
      fs.existsSync(path.join(root, target)),
      `AGENTS.md 链接目标不存在：${target}`,
    );
  }
});

test('元数据块完整且位于文件开头', () => {
  for (const file of scripts) {
    const source = readScript(file);
    assert.ok(source.startsWith('// ==UserScript=='), `${file} 元数据块不在开头`);
    const end = source.indexOf('// ==/UserScript==');
    assert.ok(end > 0, `${file} 元数据块未闭合`);
    const block = source.slice(0, end);

    for (const field of ['name', 'namespace', 'version', 'description', 'match', 'license']) {
      assert.match(block, new RegExp(`//\\s*@${field}\\s+\\S`), `${file} 缺少 @${field}`);
    }
    assert.match(block, /\/\/\s*@version\s+\d+\.\d+\.\d+/, `${file} 的 @version 不是语义化版本`);
  }
});

test('每个脚本都启用严格模式并包在 IIFE 内', () => {
  for (const file of scripts) {
    const source = readScript(file);
    assert.ok(source.includes("'use strict'"), `${file} 缺少 'use strict'`);
    assert.ok(isIifeWrapped(source), `${file} 未包在 IIFE 内`);
  }
});

test('脚本之间不相互引用', () => {
  for (const file of scripts) {
    const source = readScript(file);
    assert.doesNotMatch(source, /^\s*(import|export)\s/m, `${file} 不应使用模块语法`);
    assert.doesNotMatch(source, /\brequire\s*\(/, `${file} 不应 require 其他脚本`);
  }
});

test('禁止覆盖宿主全局事件处理器（应使用 addEventListener）', () => {
  const hostOnHandler = /\b(?:window|document(?:\.(?:body|documentElement))?)\.on[a-z]+\s*=/;
  for (const file of scripts) {
    const body = stripHeaderAndComments(readScript(file));
    assert.doesNotMatch(body, hostOnHandler, `${file} 不应直接覆盖宿主全局 on* 处理器`);
  }
});

test('Trusted Types 契约：禁止不安全 HTML 注入与新增 innerHTML 赋值', () => {
  for (const file of scripts) {
    const body = stripHeaderAndComments(readScript(file));
    assert.doesNotMatch(body, /\.outerHTML\s*=/, `${file} 禁止 outerHTML 赋值`);
    assert.doesNotMatch(body, /\binsertAdjacentHTML\s*\(/, `${file} 禁止 insertAdjacentHTML`);
    assert.doesNotMatch(body, /\bdocument\.write(?:ln)?\s*\(/, `${file} 禁止 document.write`);

    const count = (body.match(/\.innerHTML\s*=/g) || []).length;
    const limit = LEGACY_INNER_HTML_LIMIT[file] ?? 0;
    assert.ok(
      count <= limit,
      `${file} 的 innerHTML 赋值数（${count}）超出上限（${limit}）：Trusted Types 站点会拦截 innerHTML`,
    );
  }
});

test('不写过时的 -moz- / -ms- 浏览器厂商前缀（目标 Chromium 120+）', () => {
  for (const file of scripts) {
    const body = stripHeaderAndComments(readScript(file));
    assert.doesNotMatch(body, /-(?:moz|ms)-[a-z]/i, `${file} 包含过时的厂商前缀`);
  }
});

test('测试钩子统一挂在 window.__*_TEST__ 上', () => {
  for (const file of scripts) {
    const source = readScript(file);
    for (const match of source.matchAll(/window\.(__[A-Za-z0-9_]*_TEST__)/g)) {
      assert.match(match[1], /^__[A-Z0-9]+(?:_[A-Z0-9]+)*_TEST__$/, `${file} 的钩子 ${match[1]} 命名不合规`);
    }
  }
});

test('IIFE 检测接受常见包裹写法，不认未调用的函数体', () => {
  for (const wrapped of [
    '(function () {\n})();',
    '(function named() {\n})();',
    '(() => {\n})();',
    '(async () => {\n})();',
    '!function () {\n}();',
  ]) {
    assert.equal(isIifeWrapped(wrapped), true, `应认作 IIFE：${wrapped.split('\n')[0]}`);
  }
  assert.equal(isIifeWrapped('const a = 1;\n'), false);
  assert.equal(isIifeWrapped('(function () {\n})'), false, '没调用的函数体不算');
});
