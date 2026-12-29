'use strict';

/**
 * azure_devops.user.js 测试：加载时识别 ADO、非 ADO 直接退出、提交页 tag 样式与标题复制菜单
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

// 只支持测试用到的简单选择器，不实现完整 CSS 选择器。
function matchesSimpleSelector(element, selector) {
  if (selector.startsWith('.')) {
    return element.className.split(/\s+/).includes(selector.slice(1));
  }
  if (selector === '[role="menuitem"]') {
    return element.attributes.role === 'menuitem';
  }
  if (selector.startsWith('[') && selector.endsWith(']')) {
    const name = selector.slice(1, -1).split('=')[0];
    return Object.prototype.hasOwnProperty.call(element.attributes, name);
  }
  return element.tag === selector;
}

function makeEl(tag = 'div') {
  return {
    tag,
    id: '',
    className: '',
    type: '',
    tabIndex: 0,
    title: '',
    textContent: '',
    style: {},
    attributes: {},
    listeners: {},
    parentElement: null,
    children: [],
    get firstChild() {
      return this.children[0] || null;
    },
    setAttribute(name, value) {
      this.attributes[name] = String(value);
      if (name === 'class') this.className = String(value);
    },
    getAttribute(name) {
      return this.attributes[name] ?? null;
    },
    removeAttribute(name) {
      delete this.attributes[name];
    },
    matches(selector) {
      return matchesSimpleSelector(this, selector);
    },
    querySelector(selector) {
      for (const child of this.children) {
        if (matchesSimpleSelector(child, selector)) return child;
        const found = child.querySelector(selector);
        if (found) return found;
      }
      return null;
    },
    querySelectorAll(selector) {
      const found = [];
      for (const child of this.children) {
        if (matchesSimpleSelector(child, selector)) found.push(child);
        found.push(...child.querySelectorAll(selector));
      }
      return found;
    },
    addEventListener(type, fn) {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push(fn);
    },
    dispatchEvent(event) {
      event.target = this;
      for (const fn of this.listeners[event.type] || []) fn(event);
      return true;
    },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    insertBefore(child, reference) {
      child.parentElement = this;
      const index = reference ? this.children.indexOf(reference) : -1;
      if (index === -1) this.children.push(child);
      else this.children.splice(index, 0, child);
      return child;
    },
    replaceChildren(...nodes) {
      this.children = [];
      for (const node of nodes) this.appendChild(node);
    },
    cloneNode(deep = false) {
      const copy = makeEl(this.tag);
      copy.id = this.id;
      copy.className = this.className;
      copy.type = this.type;
      copy.tabIndex = this.tabIndex;
      copy.title = this.title;
      copy.textContent = this.textContent;
      copy.attributes = { ...this.attributes };
      if (deep) {
        for (const child of this.children) copy.appendChild(child.cloneNode(true));
      }
      return copy;
    },
    getClientRects() {
      return [];
    },
    remove() {
      if (!this.parentElement) return;
      const index = this.parentElement.children.indexOf(this);
      if (index !== -1) this.parentElement.children.splice(index, 1);
      this.parentElement = null;
    },
    select() {},
    focus() {},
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

function loadScript({
  pathname = '/SystemDevelopment/x/_git/y/commits',
  markers = ['header'],
  titles = [],
  table = null,
  menus = [],
  clipboard = null,
  execCommand = () => true,
} = {}) {
  const errors = [];
  const intervals = [];
  const cleared = [];
  const windowListeners = {};
  const windowListenerMap = {};
  const windowRemoved = [];
  const documentListeners = {};
  const documentAdds = [];
  const timeouts = [];
  const observers = [];
  const navigationListeners = {};
  const navigationRemoved = [];
  const markerSet = new Set(markers);
  const root = makeEl();
  const head = root.appendChild(makeEl('head'));
  const body = root.appendChild(makeEl('body'));
  const activeClipboard = clipboard || {
    written: null,
    async writeText(text) {
      activeClipboard.written = text;
    },
  };

  class FakeMutationObserver {
    constructor(callback) {
      this.callback = callback;
      this.disconnected = false;
      this.observed = [];
      observers.push(this);
    }
    observe(target, options) {
      this.observed.push({ target, options });
    }
    disconnect() {
      this.disconnected = true;
    }
    takeRecords() {
      return [];
    }
  }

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
    navigator: { clipboard: activeClipboard },
    navigation: {
      addEventListener(type, fn) {
        (navigationListeners[type] ??= []).push(fn);
      },
      removeEventListener(type, fn) {
        navigationRemoved.push({ type, fn });
        if (navigationListeners[type]) {
          navigationListeners[type] = navigationListeners[type].filter((item) => item !== fn);
        }
      },
    },
    MutationObserver: FakeMutationObserver,
    queueMicrotask: (fn) => fn(),
    setInterval(fn, ms) {
      intervals.push({ fn, ms });
      return intervals.length;
    },
    clearInterval(id) {
      cleared.push(id);
    },
    setTimeout(fn, ms) {
      timeouts.push({ fn, ms });
      return timeouts.length;
    },
    clearTimeout() {},
    addEventListener(type, fn) {
      windowListeners[type] = fn;
      (windowListenerMap[type] ??= []).push(fn);
    },
    removeEventListener(type, fn) {
      windowRemoved.push({ type, fn });
      if (windowListenerMap[type]) {
        windowListenerMap[type] = windowListenerMap[type].filter((item) => item !== fn);
      }
    },
    KeyboardEvent: class {
      constructor(type, init = {}) {
        this.type = type;
        this.key = init.key;
        this.code = init.code;
        this.bubbles = init.bubbles;
      }
    },
    document: {
      head,
      body,
      hidden: false,
      addEventListener(type, fn, listenerOptions) {
        documentAdds.push({ type, fn, options: listenerOptions });
        documentListeners[type] = { fn, options: listenerOptions };
      },
      createElement: (tag) => makeEl(tag),
      querySelector(selector) {
        if (selector === '.repos-commits-table') return table;
        if (selector.includes('.bolt-header') && markerSet.has('header')) return {};
        if (selector.includes('.repos-commits-table-pills') && markerSet.has('pills')) return {};
        if (selector.includes('/_static/tfs/') && markerSet.has('tfs')) return {};
        return null;
      },
      querySelectorAll(selector) {
        if (selector === '.repos-commits-table .commit-title') return titles;
        if (selector === '[role="menu"]') return menus;
        return [];
      },
      getElementById(id) {
        return findById(root, id) || menus.find((menu) => menu.id === id) || null;
      },
      execCommand: (...args) => execCommand(...args),
      dispatchEvent() {
        return true;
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
    body,
    sandbox,
    clipboard: activeClipboard,
    hooks: sandbox.__AZURE_DEVOPS_TEST__.hooks,
    intervals,
    cleared,
    timeouts,
    observers,
    navigationListeners,
    navigationRemoved,
    windowListeners,
    windowListenerMap,
    windowRemoved,
    documentListeners,
    documentAdds,
    errors,
  };
}

function styleNodes(head) {
  return head.children.filter((el) => el.tag === 'style');
}

test('ADO 页面加载时启用：绑定一次滚轮，提交页立即注入样式且零轮询零观察器', () => {
  const { head, hooks, intervals, observers, documentAdds, errors } = loadScript();
  assert.deepEqual(errors, []);
  assert.equal(typeof hooks.isAzureDevOpsPage, 'function');
  assert.equal(hooks.isAzureDevOpsPage(), true);
  assert.equal(intervals.length, 0);
  assert.equal(observers.length, 0);

  const wheelAdds = documentAdds.filter((item) => item.type === 'wheel');
  assert.equal(wheelAdds.length, 1);
  assert.equal(wheelAdds[0].options.passive, false);
  assert.equal(wheelAdds[0].options.capture, true);

  const styles = styleNodes(head);
  assert.equal(styles.length, 1);
  assert.equal(styles[0].id, 'azure-devops-tag-style');
  assert.match(styles[0].textContent, /\.repos-commits-table-pills \.bolt-pill:has\(\.ms-Icon--Tag\)/);
  assert.match(styles[0].textContent, /--palette-primary-tint-30/);
  assert.match(styles[0].textContent, /--text-primary-color/);
  assert.match(styles[0].textContent, /:hover\s*\{[^}]*--palette-primary-tint-40/);

  assert.equal(hooks.injectTagStyles(), true);
  assert.equal(documentAdds.filter((item) => item.type === 'wheel').length, 1);
});

test('非提交页不注入，SPA 切到提交页后自动补注入并断开观察器与路由监听', () => {
  const { head, intervals, observers, navigationListeners, navigationRemoved, windowRemoved, sandbox } = loadScript({
    pathname: '/SystemDevelopment/x/_git/y/pulls',
  });
  assert.equal(intervals.length, 0);
  assert.equal(styleNodes(head).length, 0);
  assert.equal(observers.length, 1);
  assert.equal(observers[0].disconnected, false);

  sandbox.location.pathname = '/SystemDevelopment/x/_git/y/commits';
  navigationListeners.currententrychange[0]();
  assert.equal(styleNodes(head).length, 1);
  assert.equal(styleNodes(head)[0].id, 'azure-devops-tag-style');
  assert.equal(observers[0].disconnected, true);
  assert.ok(navigationRemoved.some((item) => item.type === 'currententrychange'));
  assert.ok(windowRemoved.some((item) => item.type === 'popstate'));
});

test('非提交页 DOM 变更触发补注入；beforeunload 清理未断开的观察器', () => {
  const first = loadScript({ pathname: '/SystemDevelopment/x/_git/y/pulls' });
  first.sandbox.location.pathname = '/SystemDevelopment/x/_git/y/commits';
  first.observers[0].callback();
  assert.equal(styleNodes(first.head).length, 1);
  assert.equal(first.observers[0].disconnected, true);

  const second = loadScript({ pathname: '/SystemDevelopment/x/_git/y/pulls' });
  assert.equal(second.observers[0].disconnected, false);
  second.windowListeners.beforeunload();
  assert.equal(second.observers[0].disconnected, true);
});

test('重复调用 injectTagStyles 保持单个 style', () => {
  const { head, hooks } = loadScript();
  hooks.injectTagStyles();
  hooks.injectTagStyles();
  assert.equal(styleNodes(head).length, 1);
});

test('非 ADO 页面加载时直接退出：不暴露钩子、不建定时器、不建观察器、不绑定滚轮', () => {
  const { hooks, intervals, cleared, observers, documentAdds, errors } = loadScript({ markers: [] });
  assert.equal(hooks, undefined);
  assert.equal(intervals.length, 0);
  assert.equal(observers.length, 0);
  assert.deepEqual(cleared, []);
  assert.equal(documentAdds.length, 0);
  assert.deepEqual(errors, []);
});

test('ADO Server 的 /_static/tfs/ 资源也能识别', () => {
  const { hooks, intervals, documentAdds } = loadScript({ markers: ['tfs'] });
  assert.equal(hooks.isAzureDevOpsPage(), true);
  assert.equal(intervals.length, 0);
  assert.equal(documentAdds.filter((item) => item.type === 'wheel').length, 1);
});

function makeMenu({ tag = 'div', templateTag = 'button' } = {}) {
  const menu = makeEl(tag);
  menu.setAttribute('role', 'menu');
  menu.getClientRects = () => [{}];
  const holder = tag === 'table' ? menu.appendChild(makeEl('tbody')) : menu;

  const template = makeEl(templateTag);
  template.setAttribute('role', 'menuitem');
  template.className = 'ms-ContextualMenu-link';
  template.textContent = '编辑';
  holder.appendChild(template);

  return { menu, template, holder };
}

function makeMoreButton(row) {
  const button = makeEl('button');
  button.className = 'bolt-table-button-more';
  button.closest = (selector) => {
    if (selector.includes('bolt-table-button-more')) return button;
    if (selector === '.bolt-table-row') return row;
    return null;
  };
  return button;
}

function makeCommitTitle(text) {
  const title = makeEl('div');
  title.className = 'commit-title';
  title.textContent = text;
  return title;
}

function makeCommitRow(title) {
  const row = makeEl('a');
  row.className = 'bolt-table-row';
  row.querySelector = (selector) => (selector === '.commit-title' ? title : null);
  return row;
}

function clickMenuItem(item) {
  let prevented = false;
  let stopped = false;
  item.listeners.click[0]({
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {
      stopped = true;
    },
  });
  return { prevented, stopped };
}

test('点击行尾更多按钮后，菜单里的复制项复制完整标题并提示成功', async () => {
  const title = makeCommitTitle('feat: 从菜单复制标题');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { menu } = makeMenu();
  const clipboard = {
    written: null,
    async writeText(text) {
      clipboard.written = text;
    },
  };
  const { body, documentListeners } = loadScript({
    titles: [title],
    menus: [menu],
    clipboard,
  });

  let escaped = false;
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') escaped = true;
  });

  documentListeners.click.fn({ target: moreButton });

  assert.equal(menu.children.length, 2);
  const item = menu.children[0];
  assert.equal(item.getAttribute('data-ado-copy-menu-item'), '1');
  assert.equal(item.getAttribute('aria-label'), '复制提交标题');
  assert.equal(item.textContent, '复制提交标题');

  const { prevented, stopped } = clickMenuItem(item);
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(clipboard.written, 'feat: 从菜单复制标题');
  assert.equal(escaped, true);
  const toast = body.children.find((child) => child.className === 'ado-copy-toast');
  assert.ok(toast);
  assert.equal(toast.textContent, '已复制提交标题');
});

test('重复注入菜单项时先移除旧项，只保留一个复制入口', () => {
  const { menu } = makeMenu();
  const { hooks } = loadScript({ menus: [menu] });

  hooks.addCopyMenuItem(menu, 'fix: 菜单项去重');
  hooks.addCopyMenuItem(menu, 'fix: 菜单项去重');

  const copyItems = menu.children.filter(
    (child) => child.getAttribute('data-ado-copy-menu-item') === '1',
  );
  assert.equal(copyItems.length, 1);
  assert.equal(menu.children.length, 2);
  assert.equal(menu.children[0].getAttribute('data-ado-copy-menu-item'), '1');
});

test('ADO 的 table 菜单把复制项插进 tbody，并只改文字格', () => {
  const menu = makeEl('table');
  menu.setAttribute('role', 'menu');
  menu.getClientRects = () => [{}];
  const tbody = menu.appendChild(makeEl('tbody'));
  const template = makeEl('tr');
  template.setAttribute('role', 'menuitem');
  const label = makeEl('div');
  label.className = 'bolt-menuitem-cell-text';
  label.textContent = '复制完整的 SHA';
  template.appendChild(label);
  tbody.appendChild(template);

  const { hooks } = loadScript({ menus: [menu] });
  assert.equal(hooks.addCopyMenuItem(menu, 'feat: table 菜单'), true);

  assert.equal(tbody.children.length, 2);
  assert.equal(tbody.children[0].tag, 'tr');
  assert.equal(tbody.children[0].getAttribute('data-ado-copy-menu-item'), '1');
  assert.equal(tbody.children[0].querySelector('.bolt-menuitem-cell-text').textContent, '复制提交标题');
  assert.equal(label.textContent, '复制完整的 SHA');
  assert.equal(menu.children.length, 1, '不应把 tr 直接插到 table 下');
});

test('菜单异步出现时按 50ms 重试注入', () => {
  const title = makeCommitTitle('perf: 菜单延迟出现');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { menu } = makeMenu();
  const menus = [];
  const { timeouts, documentListeners } = loadScript({ titles: [title], menus });

  documentListeners.click.fn({ target: moreButton });
  assert.equal(menu.children.length, 1);
  assert.equal(timeouts.length, 1);
  assert.equal(timeouts[0].ms, 50);

  menus.push(menu);
  timeouts[0].fn();
  assert.equal(menu.children.length, 2);
  assert.equal(menu.children[0].textContent, '复制提交标题');
});

test('菜单外壳先出现、菜单项后出现时继续重试', () => {
  const menu = makeEl('div');
  menu.setAttribute('role', 'menu');
  menu.getClientRects = () => [{}];
  const title = makeCommitTitle('feat: 菜单项后出现');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { documentListeners, timeouts } = loadScript({
    titles: [title],
    menus: [menu],
  });

  documentListeners.click.fn({ target: moreButton });
  assert.equal(timeouts.length, 1);

  const template = makeEl('button');
  template.setAttribute('role', 'menuitem');
  menu.appendChild(template);
  timeouts[0].fn();

  assert.equal(menu.children.length, 2);
  assert.equal(menu.children[0].getAttribute('data-ado-copy-menu-item'), '1');
});

test('菜单延迟出现时不会注入左侧导航 hub 菜单', () => {
  const nav = makeEl('div');
  nav.setAttribute('role', 'menu');
  nav.getClientRects = () => [{}];
  const hub = makeEl('a');
  hub.className = 'hub-group';
  hub.setAttribute('role', 'menuitem');
  nav.appendChild(hub);
  const title = makeCommitTitle('feat: 不注入导航菜单');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const menus = [nav];
  const { documentListeners, timeouts } = loadScript({ titles: [title], menus });

  documentListeners.click.fn({ target: moreButton });
  assert.equal(timeouts.length, 1);
  assert.equal(nav.children.length, 1);

  const menu = makeEl('div');
  menu.setAttribute('role', 'menu');
  menu.getClientRects = () => [{}];
  const template = makeEl('button');
  template.setAttribute('role', 'menuitem');
  menu.appendChild(template);
  menus.push(menu);
  timeouts[0].fn();

  assert.equal(menu.children.length, 2);
  assert.equal(nav.children.length, 1);
});

test('非提交页不处理行尾更多按钮', () => {
  const title = makeCommitTitle('feat: 非提交页菜单');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { menu } = makeMenu();
  const { documentListeners } = loadScript({
    pathname: '/SystemDevelopment/x/_git/y/pulls',
    titles: [title],
    menus: [menu],
  });

  documentListeners.click.fn({ target: moreButton });
  assert.equal(menu.children.length, 1);
});

test('多个菜单同时存在时注入最后一个可见菜单', () => {
  const hidden = makeMenu().menu;
  hidden.getClientRects = () => [];
  const visible = makeMenu().menu;
  const title = makeCommitTitle('feat: 可见菜单');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { documentListeners } = loadScript({ titles: [title], menus: [hidden, visible] });

  documentListeners.click.fn({ target: moreButton });
  assert.equal(hidden.children.length, 1);
  assert.equal(visible.children.length, 2);
});

test('多个菜单同时存在时按点击位置选最近的菜单', () => {
  const near = makeEl('div');
  near.setAttribute('role', 'menu');
  near.getClientRects = () => [{}];
  near.getBoundingClientRect = () => ({ left: 100, top: 100, right: 300, bottom: 300 });
  const far = makeEl('div');
  far.setAttribute('role', 'menu');
  far.getClientRects = () => [{}];
  far.getBoundingClientRect = () => ({ left: 800, top: 800, right: 900, bottom: 900 });
  for (const menu of [near, far]) {
    const template = makeEl('button');
    template.setAttribute('role', 'menuitem');
    menu.appendChild(template);
  }
  const title = makeCommitTitle('feat: 选最近的菜单');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { documentListeners } = loadScript({ titles: [title], menus: [far, near] });

  documentListeners.click.fn({ target: moreButton, clientX: 120, clientY: 120 });

  assert.equal(near.children.length, 2);
  assert.equal(far.children.length, 1);
});

test('aria-controls 指向菜单时优先使用该菜单', () => {
  const first = makeMenu().menu;
  const second = makeMenu().menu;
  first.id = 'row-menu';
  const title = makeCommitTitle('feat: 指定菜单');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  moreButton.setAttribute('aria-controls', 'row-menu');
  const { documentListeners } = loadScript({ titles: [title], menus: [first, second] });

  documentListeners.click.fn({ target: moreButton });
  assert.equal(first.children.length, 2);
  assert.equal(second.children.length, 1);
});

test('navigator.clipboard 失败时回退到 textarea + execCommand', async () => {
  const clipboard = {
    async writeText() {
      throw new Error('denied');
    },
  };
  let execCalls = 0;
  const { menu } = makeMenu();
  const title = makeCommitTitle('perf: 回退复制');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { body, documentListeners } = loadScript({
    menus: [menu],
    titles: [title],
    clipboard,
    execCommand: () => {
      execCalls += 1;
      return true;
    },
  });

  documentListeners.click.fn({ target: moreButton });
  clickMenuItem(menu.children[0]);
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(execCalls, 1);
  assert.equal(body.children.some((child) => child.tag === 'textarea'), false);
  const toast = body.children.find((child) => child.className === 'ado-copy-toast');
  assert.equal(toast.textContent, '已复制提交标题');
});

test('复制失败时显示失败提示', async () => {
  const { menu } = makeMenu();
  const title = makeCommitTitle('docs: 菜单复制失败');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { body, documentListeners } = loadScript({
    menus: [menu],
    titles: [title],
    clipboard: {
      async writeText() {
        throw new Error('denied');
      },
    },
    execCommand: () => false,
  });

  documentListeners.click.fn({ target: moreButton });
  clickMenuItem(menu.children[0]);
  await new Promise((resolve) => setImmediate(resolve));

  const toast = body.children.find((child) => child.className === 'ado-copy-toast');
  assert.ok(toast);
  assert.equal(toast.textContent, '复制失败，请重试');
});

test('标题为空时提示失败，不注入菜单项', () => {
  const { menu } = makeMenu();
  const title = makeCommitTitle('');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const { body, documentListeners } = loadScript({ menus: [menu], titles: [title] });

  documentListeners.click.fn({ target: moreButton });

  assert.equal(menu.children.length, 1);
  const toast = body.children.find((child) => child.className === 'ado-copy-toast');
  assert.ok(toast);
  assert.equal(toast.textContent, '复制失败，请重试');
});

test('点击更多按钮时捕获标题，行被回收后仍复制原标题', async () => {
  const { menu } = makeMenu();
  const title = makeCommitTitle('fix: 原标题');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const menus = [];
  const clipboard = {
    written: null,
    async writeText(text) {
      clipboard.written = text;
    },
  };
  const { timeouts, documentListeners } = loadScript({ menus, titles: [title], clipboard });

  documentListeners.click.fn({ target: moreButton });
  title.textContent = 'fix: 新标题';
  menus.push(menu);
  timeouts[0].fn();
  clickMenuItem(menu.children[0]);
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(clipboard.written, 'fix: 原标题');
});

test('标题文本为空时回退到 title 属性', async () => {
  const { menu } = makeMenu();
  const title = makeCommitTitle('');
  title.setAttribute('title', 'feat: title 属性里的完整标题');
  const row = makeCommitRow(title);
  const moreButton = makeMoreButton(row);
  const clipboard = {
    written: null,
    async writeText(text) {
      clipboard.written = text;
    },
  };
  const { documentListeners } = loadScript({ menus: [menu], titles: [title], clipboard });

  documentListeners.click.fn({ target: moreButton });
  clickMenuItem(menu.children[0]);
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(clipboard.written, 'feat: title 属性里的完整标题');
});

test('克隆链接菜单项时移除 href/target，避免中键打开原地址', () => {
  const menu = makeEl('div');
  menu.setAttribute('role', 'menu');
  menu.getClientRects = () => [{}];
  const template = makeEl('a');
  template.setAttribute('role', 'menuitem');
  template.setAttribute('href', 'https://example.test/commit/1');
  template.setAttribute('target', '_blank');
  template.textContent = '浏览提交';
  menu.appendChild(template);

  const { hooks } = loadScript({ menus: [menu] });
  hooks.addCopyMenuItem(menu, 'feat: 链接菜单');

  const item = menu.children[0];
  assert.equal(item.getAttribute('href'), null);
  assert.equal(item.getAttribute('target'), null);
});

test('点击监听使用 capture 阶段，且只绑定一次', () => {
  const { documentAdds } = loadScript({});
  const clicks = documentAdds.filter((entry) => entry.type === 'click');
  assert.equal(clicks.length, 1);
  assert.equal(clicks[0].options, true);
});
