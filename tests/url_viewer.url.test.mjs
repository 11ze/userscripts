'use strict';

/**
 * URL 解析与重建模型测试
 *
 * 通过 vm 桩环境执行 url_viewer.user.js 全文，从 window.__URL_VIEWER_TEST__
 * 条件钩子取出 IIFE 内部的解析/重建函数。断言用 JSON.stringify 字符串对比，
 * 避开 vm realm 的 deepEqual 引用相等误报。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/url_viewer.user.js');

function loadScriptHooks() {
  const source = fs.readFileSync(sourcePath, 'utf8');

  const sandbox = {
    console: {
      log() {},
      error() {},
      warn() {},
    },
    URLSearchParams: URLSearchParams,
    URL: URL,
    GM_addStyle() {},
    GM_registerMenuCommand() {},
    addEventListener() {},
    document: {
      addEventListener() {},
    },
    __URL_VIEWER_TEST__: {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'url_viewer.user.js' });

  return sandbox.__URL_VIEWER_TEST__.hooks;
}

test('测试钩子暴露 parseUrl', () => {
  const hooks = loadScriptHooks();
  assert.equal(typeof hooks.parseUrl, 'function');
});

test('parseUrl：单段无参数', () => {
  const { parseUrl } = loadScriptHooks();
  assert.equal(
    JSON.stringify(parseUrl('https://example.com/path')),
    JSON.stringify([{ host: 'https://example.com/path', params: [] }]),
  );
});

test('parseUrl：单段多参数', () => {
  const { parseUrl } = loadScriptHooks();
  assert.equal(
    JSON.stringify(parseUrl('https://example.com/p?a=1&b=2')),
    JSON.stringify([
      {
        host: 'https://example.com/p',
        params: [
          { key: 'a', value: '1' },
          { key: 'b', value: '2' },
        ],
      },
    ]),
  );
});

test('parseUrl：iframe 嵌套路由按 # 分段', () => {
  const { parseUrl } = loadScriptHooks();
  const actual = parseUrl(
    'https://jvs.example.com/#/myiframe/urlPath?name=学年学期管理&src=/page-design-ui/#/list/use?id=abc&jvsAppId=app1',
  );
  assert.equal(
    JSON.stringify(actual),
    JSON.stringify([
      { host: 'https://jvs.example.com/', params: [] },
      {
        host: '/myiframe/urlPath',
        params: [
          { key: 'name', value: '学年学期管理' },
          { key: 'src', value: '/page-design-ui/' },
        ],
      },
      {
        host: '/list/use',
        params: [
          { key: 'id', value: 'abc' },
          { key: 'jvsAppId', value: 'app1' },
        ],
      },
    ]),
  );
});

test('parseUrl：重复参数键保留多行', () => {
  const { parseUrl } = loadScriptHooks();
  assert.equal(
    JSON.stringify(parseUrl('https://example.com/?a=1&a=2')),
    JSON.stringify([
      {
        host: 'https://example.com/',
        params: [
          { key: 'a', value: '1' },
          { key: 'a', value: '2' },
        ],
      },
    ]),
  );
});

test('parseUrl：query 为空串时不产出参数', () => {
  const { parseUrl } = loadScriptHooks();
  assert.equal(
    JSON.stringify(parseUrl('https://example.com/?')),
    JSON.stringify([{ host: 'https://example.com/', params: [] }]),
  );
});

test('parseUrl：参数值包含 ? 时按整值处理（第一个 ? 之后的全部作为查询串）', () => {
  const { parseUrl } = loadScriptHooks();
  assert.equal(
    JSON.stringify(parseUrl('https://example.com/?redirect=https://x.com/path?foo=bar')),
    JSON.stringify([
      {
        host: 'https://example.com/',
        params: [{ key: 'redirect', value: 'https://x.com/path?foo=bar' }],
      },
    ]),
  );
});

test('parseUrl：空串与非字符串参数返回空数组', () => {
  const { parseUrl } = loadScriptHooks();
  assert.equal(JSON.stringify(parseUrl('')), '[]');
  assert.equal(JSON.stringify(parseUrl(null)), '[]');
  assert.equal(JSON.stringify(parseUrl(undefined)), '[]');
});

test('shouldReloadAfterNavigate：same-document（仅 hash 变化或 URL 全同）需要补 reload', () => {
  const { shouldReloadAfterNavigate } = loadScriptHooks();
  // same-document 导航不触发加载，需要 reload
  assert.equal(
    shouldReloadAfterNavigate(
      'https://example.com/p?a=1#/route?x=1',
      'https://example.com/p?a=1#/route?x=2',
    ),
    true,
  );
  // URL 完全相同：赋值不导航，需要 reload
  assert.equal(
    shouldReloadAfterNavigate('https://example.com/p?a=1', 'https://example.com/p?a=1'),
    true,
  );
});

test('shouldReloadAfterNavigate：跨文档导航不能 reload（会取消跳转）', () => {
  const { shouldReloadAfterNavigate } = loadScriptHooks();
  assert.equal(
    shouldReloadAfterNavigate('https://example.com/p?a=1', 'https://example.com/p?a=2'),
    false,
  );
  assert.equal(
    shouldReloadAfterNavigate('https://example.com/p?a=1', 'https://example.com/q?a=1'),
    false,
  );
  assert.equal(
    shouldReloadAfterNavigate('https://a.com/p', 'https://b.com/p'),
    false,
  );
});

test('parseUrl：空段跳过', () => {
  const { parseUrl } = loadScriptHooks();
  assert.equal(
    JSON.stringify(parseUrl('https://example.com/#')),
    JSON.stringify([{ host: 'https://example.com/', params: [] }]),
  );
  assert.equal(
    JSON.stringify(parseUrl('https://h.com/#/route')),
    JSON.stringify([
      { host: 'https://h.com/', params: [] },
      { host: '/route', params: [] },
    ]),
  );
});

// ==================== buildUrl（parseUrl 的逆函数） ====================

test('buildUrl：主段参数写入 search，重复键与空值保留', () => {
  const { buildUrl } = loadScriptHooks();
  assert.equal(
    buildUrl('https://example.com/', [
      {
        host: 'https://example.com/',
        params: [
          { key: 'a', value: '1' },
          { key: 'a', value: '2' },
          { key: 'empty', value: '' },
        ],
      },
    ]),
    'https://example.com/?a=1&a=2&empty=',
  );
});

test('buildUrl：主段无参数时基底 search 原样保留', () => {
  const { buildUrl } = loadScriptHooks();
  assert.equal(
    buildUrl('https://example.com/p', [
      { host: 'https://example.com/p', params: [] },
      { host: '/route', params: [{ key: 'id', value: 'abc' }] },
    ]),
    'https://example.com/p#/route?id=abc',
  );
});

test('buildUrl：无参数 hash 段保留在重建结果里（v0.4.4 前会被丢弃）', () => {
  const { parseUrl, buildUrl } = loadScriptHooks();
  const segments = parseUrl('https://example.com/p?x=1#frag#b?y=2');
  assert.equal(
    buildUrl('https://example.com/p?x=1#frag#b?y=2', segments),
    'https://example.com/p?x=1#frag#b?y=2',
  );
});

test('buildUrl：编辑后的值跨段生效', () => {
  const { parseUrl, buildUrl } = loadScriptHooks();
  const segments = parseUrl('https://example.com/p?x=1#frag#b?y=2');
  segments[0].params[0].value = '9';
  segments[2].params[0].value = 'edit';
  assert.equal(
    buildUrl('https://example.com/p?x=1#frag#b?y=2', segments),
    'https://example.com/p?x=9#frag#b?y=edit',
  );
});

test('buildUrl：值经 URLSearchParams 归一化（空格变 +，非逐字节还原）', () => {
  const { buildUrl } = loadScriptHooks();
  assert.equal(
    buildUrl('https://e.com/', [
      { host: 'https://e.com/', params: [{ key: 'q', value: 'a b' }] },
    ]),
    'https://e.com/?q=a+b',
  );
});

test('buildUrl 与 parseUrl 往返：iframe 嵌套路由段列表不丢不变形', () => {
  const { parseUrl, buildUrl } = loadScriptHooks();
  const fixture = 'https://jvs.example.com/#/myiframe/urlPath?name=学年学期管理&src=/page-design-ui/#/list/use?id=abc&jvsAppId=app1';
  const segments = parseUrl(fixture);
  assert.equal(
    JSON.stringify(parseUrl(buildUrl('https://jvs.example.com/', segments))),
    JSON.stringify(segments),
  );
});

test('splitHostPath：绝对 URL 拆 host/path，协议不展示', () => {
  const { splitHostPath } = loadScriptHooks();
  assert.equal(
    JSON.stringify(splitHostPath('https://admin.example.com/dashboard')),
    JSON.stringify({ host: 'admin.example.com', path: '/dashboard' }),
  );
  assert.equal(
    JSON.stringify(splitHostPath('http://localhost:3000/path/to')),
    JSON.stringify({ host: 'localhost:3000', path: '/path/to' }),
  );
  assert.equal(
    JSON.stringify(splitHostPath('//cdn.example.com/lib.js')),
    JSON.stringify({ host: 'cdn.example.com', path: '/lib.js' }),
  );
});

test('splitHostPath：根路径不展示 path，相对路由原样当 host', () => {
  const { splitHostPath } = loadScriptHooks();
  assert.equal(
    JSON.stringify(splitHostPath('https://example.com/')),
    JSON.stringify({ host: 'example.com', path: '' }),
  );
  assert.equal(
    JSON.stringify(splitHostPath('/myiframe/urlPath')),
    JSON.stringify({ host: '/myiframe/urlPath', path: '' }),
  );
  assert.equal(
    JSON.stringify(splitHostPath('frag')),
    JSON.stringify({ host: 'frag', path: '' }),
  );
});
