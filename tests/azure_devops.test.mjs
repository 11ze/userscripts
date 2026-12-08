'use strict';

/**
 * azure_devops.user.js 测试：加载时识别 ADO、非 ADO 直接退出、提交页 tag 样式
 *
 * 通过 vm 桩环境执行脚本全文，用 window.__AZURE_DEVOPS_TEST__ 条件钩子取内部函数
 * （浏览器中该钩子永不激活）。定时器只登记回调，测试手动推进。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(currentDir, '../src/azure_devops.user.js'), 'utf8');

function makeEl(tag = 'div') {
  return {
    tag,
    id: '',
    textContent: '',
    parentElement: null,
    children: [],
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
  };
}

function findById(root, id) {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
}

function loadScript({ pathname = '/SystemDevelopment/x/_git/y/commits', markers = ['header'] } = {}) {
  const errors = [];
  const intervals = [];
  const cleared = [];
  const windowListeners = {};
  const documentListeners = {};
  const documentAdds = [];
  const markerSet = new Set(markers);
  const root = makeEl();
  const head = root.appendChild(makeEl('head'));
  const body = root.appendChild(makeEl('body'));
  const sandbox = {
    console: {
      log() {},
      warn() {},
      error: (...args) => errors.push(args),
    },
    location: {
      pathname,
      href: `https://example.test${pathname}`,
    },
    setInterval(fn, ms) {
      intervals.push({ fn, ms });
      return intervals.length;
    },
    clearInterval(id) {
      cleared.push(id);
    },
    addEventListener(type, fn) {
      windowListeners[type] = fn;
    },
    document: {
      head,
      body,
      addEventListener(type, fn, options) {
        documentAdds.push({ type, fn, options });
        documentListeners[type] = { fn, options };
      },
      createElement: (tag) => makeEl(tag),
      getElementById: (id) => findById(root, id),
      querySelector(selector) {
        if (selector.includes('.bolt-header') && markerSet.has('header')) return {};
        if (selector.includes('.repos-commits-table-pills') && markerSet.has('pills')) return {};
        if (selector.includes('/_static/tfs/') && markerSet.has('tfs')) return {};
        return null;
      },
    },
    __AZURE_DEVOPS_TEST__: {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'azure_devops.user.js' });

  return {
    root,
    head,
    sandbox,
    hooks: sandbox.__AZURE_DEVOPS_TEST__.hooks,
    intervals,
    cleared,
    windowListeners,
    documentListeners,
    documentAdds,
    errors,
  };
}

function styleNodes(head) {
  return head.children.filter((el) => el.tag === 'style');
}

test('ADO 页面加载时启用：绑定一次滚轮，提交页轮询注入样式', () => {
  const { head, hooks, intervals, documentAdds, errors } = loadScript();
  assert.deepEqual(errors, []);
  assert.equal(typeof hooks.isAzureDevOpsPage, 'function');
  assert.equal(hooks.isAzureDevOpsPage(), true);
  assert.equal(intervals.length, 1);
  assert.equal(intervals[0].ms, 200);

  const wheelAdds = documentAdds.filter((item) => item.type === 'wheel');
  assert.equal(wheelAdds.length, 1);
  assert.equal(wheelAdds[0].options.passive, false);
  assert.equal(wheelAdds[0].options.capture, true);

  intervals[0].fn();
  const styles = styleNodes(head);
  assert.equal(styles.length, 1);
  assert.equal(styles[0].id, 'azure-devops-tag-style');
  assert.match(styles[0].textContent, /\.repos-commits-table-pills \.bolt-pill:has\(\.ms-Icon--Tag\)/);
  assert.match(styles[0].textContent, /--palette-primary-tint-30/);
  assert.match(styles[0].textContent, /--text-primary-color/);
  assert.match(styles[0].textContent, /:hover\s*\{[^}]*--palette-primary-tint-40/);

  intervals[0].fn();
  assert.equal(documentAdds.filter((item) => item.type === 'wheel').length, 1);
});

test('非提交页不注入，SPA 切到提交页后下一轮询补注入', () => {
  const { head, intervals, sandbox } = loadScript({ pathname: '/SystemDevelopment/x/_git/y/pulls' });
  intervals[0].fn();
  assert.equal(styleNodes(head).length, 0);

  sandbox.location.pathname = '/SystemDevelopment/x/_git/y/commits';
  intervals[0].fn();
  assert.equal(styleNodes(head).length, 1);
  assert.equal(styleNodes(head)[0].id, 'azure-devops-tag-style');
});

test('重复轮询保持单个 style，beforeunload 清理定时器', () => {
  const { head, hooks, intervals, cleared, windowListeners } = loadScript();
  hooks.injectTagStyles();
  intervals[0].fn();
  intervals[0].fn();
  assert.equal(styleNodes(head).length, 1);

  windowListeners.beforeunload();
  assert.deepEqual(cleared, [1]);
});

test('非 ADO 页面加载时直接退出：不暴露钩子、不建定时器、不绑定滚轮', () => {
  const { hooks, intervals, cleared, documentAdds, errors } = loadScript({ markers: [] });
  assert.equal(hooks, undefined);
  assert.equal(intervals.length, 0);
  assert.deepEqual(cleared, []);
  assert.equal(documentAdds.length, 0);
  assert.deepEqual(errors, []);
});

test('ADO Server 的 /_static/tfs/ 资源也能识别', () => {
  const { hooks, intervals, documentAdds } = loadScript({ markers: ['tfs'] });
  assert.equal(hooks.isAzureDevOpsPage(), true);
  assert.equal(intervals.length, 1);
  assert.equal(documentAdds.filter((item) => item.type === 'wheel').length, 1);
});
