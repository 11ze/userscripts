'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/url_viewer.user.js');

function findShadowRoot(node) {
  let current = node;
  while (current) {
    if (current.isShadowRoot) return current;
    current = current.parentElement;
  }
  return null;
}

function makeEl(tag, onFocus) {
  const el = {
    tagName: tag,
    id: '',
    className: '',
    textContent: '',
    value: '',
    title: '',
    focused: false,
    shadowRoot: null,
    isShadowRoot: false,
    // 模拟启用 require-trusted-types-for 'script' 的宿主页：innerHTML 写入被拦，
    // 脚本 match 所有站点，必须在这样的文档里也能打开弹窗
    get innerHTML() {
      return '';
    },
    set innerHTML(value) {
      throw new Error("This document requires 'TrustedHTML' assignment. The action has been blocked.");
    },
    style: {},
    children: [],
    listeners: {},
    attributes: {},
    parentElement: null,
    appendChild(child) {
      if (child.parentElement) {
        const prev = child.parentElement.children.indexOf(child);
        if (prev !== -1) child.parentElement.children.splice(prev, 1);
      }
      el.children.push(child);
      child.parentElement = el;
      return child;
    },
    remove() {
      const parent = el.parentElement;
      if (parent) {
        const index = parent.children.indexOf(el);
        if (index !== -1) parent.children.splice(index, 1);
      }
      el.parentElement = null;
    },
    setAttribute(name, value) {
      el.attributes[name] = String(value);
      el[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(el.attributes, name)
        ? el.attributes[name]
        : null;
    },
    removeAttribute(name) {
      delete el.attributes[name];
      delete el[name];
    },
    attachShadow({ mode }) {
      const shadow = makeEl('#shadow-root', onFocus);
      shadow.isShadowRoot = true;
      shadow.mode = mode;
      shadow.host = el;
      shadow.activeElement = null;
      el.shadowRoot = shadow;
      return shadow;
    },
    focus() {
      if (typeof onFocus === 'function') onFocus(el);
    },
    addEventListener(type, handler) {
      el.listeners[type] = handler;
    },
    removeEventListener(type, handler) {
      if (!handler || el.listeners[type] === handler) delete el.listeners[type];
    },
    replaceWith(replacement) {
      const parent = el.parentElement;
      if (parent) {
        const index = parent.children.indexOf(el);
        if (index !== -1) parent.children.splice(index, 1, replacement);
      }
      replacement.parentElement = parent;
      el.parentElement = null;
    },
    contains(node) {
      if (el === node) return true;
      return el.children.some(
        (child) => typeof child.contains === 'function' && child.contains(node)
      );
    },
    classList: {
      add(...names) {
        const classes = el.className ? el.className.split(/\s+/) : [];
        for (const name of names) {
          if (!classes.includes(name)) classes.push(name);
        }
        el.className = classes.join(' ');
      },
      remove(...names) {
        const classes = el.className ? el.className.split(/\s+/) : [];
        el.className = classes.filter((name) => !names.includes(name)).join(' ');
      },
      toggle(name, force) {
        const classes = el.className ? el.className.split(/\s+/) : [];
        const has = classes.includes(name);
        const should = force === undefined ? !has : Boolean(force);
        if (should && !has) classes.push(name);
        if (!should && has) classes.splice(classes.indexOf(name), 1);
        el.className = classes.join(' ');
      },
    },
  };
  return el;
}

/** 找子树里第一个匹配的元素（浅遍历整树） */
function findDescendant(root, predicate) {
  if (!root) return null;
  for (const child of root.children) {
    if (predicate(child)) return child;
    const found = findDescendant(child, predicate);
    if (found) return found;
  }
  return null;
}

function collectDescendants(root, predicate) {
  const found = [];
  if (!root) return found;
  const walk = (node) => {
    for (const child of node.children) {
      if (predicate(child)) found.push(child);
      walk(child);
    }
  };
  walk(root);
  return found;
}

function countDescendants(root, predicate) {
  return collectDescendants(root, predicate).length;
}

function hasClass(el, name) {
  return typeof el.className === 'string' && el.className.split(/\s+/).includes(name);
}

function findByAria(root, label) {
  return findDescendant(root, (el) => el.getAttribute('aria-label') === label);
}

function findByText(root, value) {
  return findDescendant(root, (el) => el.textContent === value);
}

function tick() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function loadScript({ href: pageHref = 'https://example.com/p?x=1#frag#b?y=2' } = {}) {
  const source = fs.readFileSync(sourcePath, 'utf8');
  const menuCommands = [];
  const docListeners = [];
  const navigation = { events: [] };
  const opened = [];
  const copied = [];
  const timers = [];
  const activeShadows = new Set();

  const setActive = (node) => {
    if (document.activeElement) document.activeElement.focused = false;
    for (const shadow of activeShadows) {
      if (shadow.activeElement) shadow.activeElement.focused = false;
      shadow.activeElement = null;
    }
    const shadow = findShadowRoot(node);
    if (shadow) {
      activeShadows.add(shadow);
      shadow.activeElement = node;
      node.focused = true;
      document.activeElement = shadow.host;
      return;
    }
    node.focused = true;
    document.activeElement = node;
  };
  const body = makeEl('body', setActive);
  const document = {
    createElement: (tag) => makeEl(tag, setActive),
    createElementNS: (namespaceURI, tag) => {
      const el = makeEl(tag, setActive);
      el.namespaceURI = namespaceURI;
      return el;
    },
    getElementById: (id) =>
      body.children.find((child) => child.id === id) ?? null,
    addEventListener(type, handler) {
      docListeners.push({ type, handler });
    },
    removeEventListener(type, handler) {
      const index = docListeners.findIndex(
        (entry) => entry.type === type && entry.handler === handler
      );
      if (index !== -1) docListeners.splice(index, 1);
    },
    body,
    activeElement: body,
  };

  const location = {
    reload() {
      navigation.events.push({ type: 'reload' });
    },
  };
  Object.defineProperty(location, 'href', {
    get() {
      return pageHref;
    },
    set(value) {
      navigation.events.push({ type: 'href', value });
    },
  });

  const addedStyles = [];
  const sandbox = {
    console: { log() {}, error() {}, warn() {} },
    URL,
    URLSearchParams,
    setTimeout(fn) {
      timers.push(fn);
      return timers.length;
    },
    clearTimeout(id) {
      if (id > 0) timers[id - 1] = null;
    },
    GM_addStyle(css) {
      addedStyles.push(css);
    },
    GM_registerMenuCommand(label, callback) {
      menuCommands.push({ label, callback });
    },
    navigator: {
      clipboard: {
        writeText(value) {
          copied.push(value);
          return Promise.resolve();
        },
      },
    },
    addEventListener() {},
    open(url, target, features) {
      opened.push({ url, target, features });
      return null;
    },
    document,
    location,
    __URL_VIEWER_TEST__: {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'url_viewer.user.js' });

  const getHost = () =>
    body.children.find((child) => child.id === '11ze-url-reader-root') ?? null;

  const getShadow = () => getHost()?.shadowRoot ?? null;

  return {
    body,
    document,
    docListeners,
    navigation,
    opened,
    copied,
    addedStyles,
    getHost,
    getShadow,
    openFromMenu: () => menuCommands[0].callback(),
    pressEscape: () => {
      const keydown = docListeners.find((entry) => entry.type === 'keydown');
      keydown.handler({ key: 'Escape', preventDefault() {} });
    },
    pressCtrlU: () => {
      const keydown = docListeners.find((entry) => entry.type === 'keydown');
      keydown.handler({ ctrlKey: true, key: 'u', preventDefault() {} });
    },
    pressTabOnDocument: (shiftKey = false) => {
      const keydown = docListeners.find((entry) => entry.type === 'keydown');
      keydown.handler({
        key: 'Tab',
        shiftKey,
        target: document.activeElement,
        preventDefault() {},
        stopPropagation() {},
      });
    },
    clickOutside: (target = body) => {
      target.focus();
      const click = docListeners.find((entry) => entry.type === 'click');
      click.handler({
        target,
        composedPath: () => [target, body],
      });
    },
    hostCount: () =>
      body.children.filter((child) => child.id === '11ze-url-reader-root').length,
    popupCount: () => {
      const shadow = getShadow();
      if (!shadow) return 0;
      return countDescendants(shadow, (el) => el.id === '11ze-url-reader-popup');
    },
    findCloseButton: (popup) => findByAria(popup, '关闭'),
    clickListeners: () =>
      docListeners.filter((entry) => entry.type === 'click').length,
  };
}

function getPopup(viewer) {
  const shadow = viewer.getShadow();
  if (!shadow) return null;
  return findDescendant(shadow, (el) => el.id === '11ze-url-reader-popup');
}

function clickAria(viewer, popup, label) {
  const el = findByAria(popup, label);
  assert.ok(el, `缺少 aria-label="${label}" 的元素`);
  el.onclick();
  return el;
}

function getKeyInput(popup) {
  return findDescendant(popup, (el) => el.tagName === 'input' && hasClass(el, 'uv-key-input'));
}

function getValInput(popup) {
  return findDescendant(popup, (el) => el.tagName === 'input' && hasClass(el, 'uv-val-input'));
}

function pressPopupKey(popup, key, target, options = {}) {
  const handler = popup.listeners.keydown;
  assert.ok(handler, 'popup 上没有 keydown 监听');
  handler({
    key,
    target,
    shiftKey: Boolean(options.shiftKey),
    preventDefault() {},
    stopPropagation() {},
  });
}

// ==================== 隔离与生命周期 ====================

test('Shadow DOM 隔离：启动零节点零样式，打开后挂宿主与 Shadow 内 style，不调 GM_addStyle', () => {
  const viewer = loadScript({ href: 'https://example.com/?a=1' });
  assert.equal(viewer.hostCount(), 0);
  assert.equal(viewer.addedStyles.length, 0);

  viewer.openFromMenu();
  const host = viewer.getHost();
  const shadow = viewer.getShadow();
  assert.ok(host, 'body 下应挂载 #11ze-url-reader-root 宿主');
  assert.ok(shadow, '宿主应创建 shadowRoot');
  assert.equal(shadow.mode, 'open');
  assert.equal(viewer.addedStyles.length, 0, '不应再调用 GM_addStyle 污染宿主样式');
  assert.equal(countDescendants(shadow, (el) => el.tagName === 'style'), 1);

  viewer.pressEscape();
  assert.equal(viewer.hostCount(), 0);

  viewer.openFromMenu();
  assert.equal(viewer.hostCount(), 1);
  assert.equal(countDescendants(viewer.getShadow(), (el) => el.tagName === 'style'), 1);
  assert.equal(viewer.addedStyles.length, 0);
});

test('菜单连点两次不叠层：始终只有一个宿主与 popup', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  viewer.openFromMenu();

  assert.equal(viewer.hostCount(), 1);
  assert.equal(viewer.popupCount(), 1);
});

test('弹窗语义：role=dialog、aria-modal=true、aria-label，打开后焦点落在关闭钮', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(popup.getAttribute('role'), 'dialog');
  assert.equal(popup.getAttribute('aria-label'), '网址参数');
  assert.equal(popup.getAttribute('aria-modal'), 'true');
  assert.equal(viewer.findCloseButton(popup).focused, true);
});

test('弹窗是模态：Shadow 内 Tab 首尾循环', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const buttons = collectDescendants(popup, (el) => el.tagName === 'button');
  const first = buttons[0];
  const last = buttons[buttons.length - 1];

  last.focus();
  assert.equal(viewer.getShadow().activeElement, last);
  pressPopupKey(popup, 'Tab', last);
  assert.equal(first.focused, true, 'Tab 从最后一项应回到第一项');

  first.focus();
  pressPopupKey(popup, 'Tab', first, { shiftKey: true });
  assert.equal(last.focused, true, 'Shift+Tab 从第一项应回到最后一项');
});

test('焦点掉到页面 body 后，Tab 仍被拉回弹窗', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const buttons = collectDescendants(popup, (el) => el.tagName === 'button');
  const first = buttons[0];
  const last = buttons[buttons.length - 1];

  viewer.body.focus();
  viewer.pressTabOnDocument();
  assert.equal(first.focused, true, '焦点在弹窗外时，Tab 应回到第一项');

  viewer.body.focus();
  viewer.pressTabOnDocument(true);
  assert.equal(last.focused, true, '焦点在弹窗外时，Shift+Tab 应回到最后一项');
});

test('Trusted Types 页面：图标不经 innerHTML，用 SVG 命名空间节点构建', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const svg = findDescendant(popup, (el) => el.tagName === 'svg');

  assert.ok(svg, '弹窗缺少 SVG 图标');
  assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(svg.getAttribute('viewBox'), '0 0 24 24');
  assert.ok(
    findDescendant(svg, (el) => el.tagName === 'path' || el.tagName === 'rect'),
    'SVG 图标缺少图形子节点'
  );
});

test('Esc 关闭弹窗并摘除 click 监听器', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  viewer.pressEscape();

  assert.equal(viewer.popupCount(), 0);
  assert.equal(viewer.hostCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('遮罩位于 Shadow Root 内：打开出现，点击遮罩关闭并移除宿主', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const scrim = findDescendant(viewer.getShadow(), (el) => hasClass(el, 'uv-scrim'));
  assert.ok(scrim, '打开时应渲染 .uv-scrim 遮罩');
  assert.equal(typeof scrim.onclick, 'function', '点击遮罩应关闭弹窗');

  scrim.onclick();
  assert.equal(viewer.hostCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('关闭后焦点还给打开前的元素', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  viewer.pressEscape();

  assert.equal(viewer.body.focused, true);
});

test('点外部关闭不抢走点击处焦点', () => {
  const viewer = loadScript();
  const opener = viewer.document.createElement('button');
  opener.id = 'opener';
  const outsideInput = viewer.document.createElement('input');
  outsideInput.id = 'outside-input';
  viewer.body.appendChild(opener);
  viewer.body.appendChild(outsideInput);
  opener.focus();

  viewer.openFromMenu();
  viewer.clickOutside(outsideInput);

  assert.equal(viewer.document.activeElement, outsideInput);
  assert.equal(outsideInput.focused, true);
  assert.equal(viewer.hostCount(), 0);
});

test('Ctrl+U 关闭后 document 上无残留 click 监听器', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  assert.equal(viewer.clickListeners(), 1);

  viewer.pressCtrlU();
  assert.equal(viewer.popupCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('关闭钮关闭后宿主移除且 click 监听器成对摘除', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  viewer.findCloseButton(popup).onclick();

  assert.equal(viewer.popupCount(), 0);
  assert.equal(viewer.hostCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('裸 % 的 href：打开不抛 URIError，弹窗照常出现', () => {
  const viewer = loadScript({ href: 'https://example.com/p?q=100%' });

  viewer.openFromMenu();

  assert.equal(viewer.popupCount(), 1);
});

// ==================== 极简查看结构 ====================

test('顶栏无彩色 logo 方块，标题为纯文字网址参数，复制钮仅图标无文字', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-title-icon')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-title-icon')), 0);
  assert.ok(findByText(popup, '网址参数'));

  const copyBtn = findByAria(popup, '复制地址');
  assert.ok(copyBtn);
  assert.ok(hasClass(copyBtn, 'uv-icon-btn'));
  assert.equal(copyBtn.textContent, '');
  assert.equal(findByText(copyBtn, '复制地址'), null);
});

test('单段 URL：不渲染段头与分支导轨，直接列出参数行', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-branch')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-seg-head')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-row')), 2);
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'uv-url-text')).textContent,
    'https://example.com/p?x=1&y=2'
  );
});

test('多段 URL：扁平导轨分支 + # 前缀，段头无参数计数与无参数文案', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card-node')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-caption')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-seg-head')), 3);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-branch')), 2);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-hash-prefix')), 2);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-row')), 2);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-count')), 0);
  assert.equal(findByText(popup, '1 个参数'), null);
  assert.equal(findByText(popup, '无参数'), null);
  assert.ok(findByText(popup, 'example.com'));
  assert.ok(findByText(popup, '/p'));
  assert.ok(findByText(popup, 'frag'));
  assert.ok(findByText(popup, 'b'));
  assert.ok(findByText(popup, '单击复制'));
  assert.equal(findByText(popup, '编辑'), null);
});

test('无参数 URL：极简空态，仅居中提示文案，无重复按钮与装饰图标块', () => {
  const viewer = loadScript({ href: 'https://example.com/path' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const empty = findDescendant(popup, (el) => hasClass(el, 'uv-empty'));

  assert.ok(empty);
  assert.equal(empty.textContent, '当前地址没有查询参数');
  assert.equal(countDescendants(empty, (el) => el.tagName === 'button'), 0);
  assert.equal(countDescendants(empty, (el) => el.tagName === 'svg'), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-row')), 0);
  assert.ok(findByText(popup, '开关'));
  assert.ok(findByText(popup, '关闭'));
});

test('多段无参数路由 #frag：不走空态，按分支展示各段且无参数文案', () => {
  const viewer = loadScript({ href: 'https://example.com/p#frag' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-empty')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-branch')), 1);
  assert.ok(findByText(popup, 'frag'));
  assert.equal(findByText(popup, '无参数'), null);
});

// ==================== 复制 ====================

test('复制键名 / 值 / 地址：剪贴板收到正确内容并出 toast', async () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(findByAria(popup, '复制键名 x').title, 'x');
  assert.equal(findByAria(popup, '复制值 1').title, '1');
  clickAria(viewer, popup, '复制键名 x');
  await tick();
  assert.deepEqual(viewer.copied, ['x']);
  assert.ok(findDescendant(popup, (el) => el.textContent === '已复制键名'));

  clickAria(viewer, popup, '复制值 1');
  await tick();
  assert.deepEqual(viewer.copied, ['x', '1']);
  assert.ok(findDescendant(popup, (el) => el.textContent === '已复制值'));

  clickAria(viewer, popup, '复制地址');
  await tick();
  assert.deepEqual(viewer.copied, [
    'x',
    '1',
    'https://example.com/p?x=1&y=2',
  ]);
  assert.ok(findDescendant(popup, (el) => el.textContent === '已复制地址'));
});

test('复制地址：无改动复制原始 href，有改动复制 buildUrl 结果', async () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  clickAria(viewer, popup, '编辑 x');
  const input = getValInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '复制地址');
  await tick();

  assert.deepEqual(viewer.copied, ['https://example.com/p?x=9']);
});

// ==================== 逐行编辑（data-* 状态契约） ====================

test('铅笔→输入→Enter：通过 data-editing / data-dirty 驱动，值与 URL 同步更新', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const row = findDescendant(popup, (el) => hasClass(el, 'uv-row'));
  clickAria(viewer, popup, '编辑 x');

  assert.equal(row.getAttribute('data-editing'), 'true');
  const input = getValInput(popup);
  assert.ok(input, '编辑态应有 input');
  assert.equal(input.value, '1');
  assert.equal(input.focused, true);
  assert.equal(findByAria(popup, '复制值 1'), null);

  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  assert.equal(getValInput(popup), null);
  assert.equal(row.getAttribute('data-editing'), null);
  assert.equal(row.getAttribute('data-dirty'), 'true');

  const valueButton = findByAria(popup, '复制值 9');
  assert.ok(valueButton);
  assert.equal(valueButton.title, '9');
  assert.equal(valueButton.focused, true);

  const footer = findDescendant(popup, (el) => hasClass(el, 'uv-footer'));
  assert.equal(footer.getAttribute('data-dirty'), 'true');
  assert.ok(findByText(popup, '1 处修改'));
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'uv-url-text')).textContent,
    'https://example.com/p?x=9'
  );
});

test('新页面打开：window.open 打开新标签页，不修改当前页地址栏也不 reload', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  const input = getValInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '新页面打开');

  assert.deepEqual(viewer.opened, [
    { url: 'https://example.com/p?x=9&y=2', target: '_blank', features: 'noopener' },
  ]);
  assert.deepEqual(viewer.navigation.events, []);
  assert.equal(viewer.popupCount(), 1);
  assert.equal(viewer.clickListeners(), 1);
});

test('新页面打开时提交当前草稿：另一个已改行也进 URL', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  let input = getValInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  clickAria(viewer, popup, '编辑 y');
  input = getValInput(popup);
  input.value = '8';
  clickAria(viewer, popup, '新页面打开');

  assert.deepEqual(viewer.opened, [
    { url: 'https://example.com/p?x=9&y=8', target: '_blank', features: 'noopener' },
  ]);
  assert.deepEqual(viewer.navigation.events, []);
});

test('编辑键名：键按钮/编辑钮/地址栏与新页面打开 URL 同步更新，行标记 dirty', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const row = findDescendant(popup, (el) => hasClass(el, 'uv-row'));
  clickAria(viewer, popup, '编辑 x');

  const keyInput = getKeyInput(popup);
  assert.ok(keyInput, '编辑态应有键名输入框');
  assert.equal(keyInput.value, 'x');
  assert.equal(keyInput.getAttribute('aria-label'), '编辑键名 x');

  keyInput.value = 'newKey';
  keyInput.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  assert.equal(getKeyInput(popup), null);
  assert.equal(row.getAttribute('data-dirty'), 'true');
  const keyBtn = findByAria(popup, '复制键名 newKey');
  assert.ok(keyBtn);
  assert.equal(keyBtn.textContent, 'newKey');
  assert.equal(keyBtn.title, 'newKey');
  assert.equal(keyBtn.focused, true);
  assert.ok(findByAria(popup, '编辑 newKey'));
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'uv-url-text')).textContent,
    'https://example.com/p?newKey=1&y=2'
  );

  clickAria(viewer, popup, '新页面打开');
  assert.deepEqual(viewer.opened, [
    { url: 'https://example.com/p?newKey=1&y=2', target: '_blank', features: 'noopener' },
  ]);
  assert.deepEqual(viewer.navigation.events, []);
});

test('焦点在键名按 E：聚焦键名输入框；键名输入框按 Escape 取消编辑且焦点回到键名', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const keyBtn = findByAria(popup, '复制键名 x');
  keyBtn.focus();
  pressPopupKey(popup, 'e', keyBtn);

  const keyInput = getKeyInput(popup);
  assert.ok(keyInput);
  assert.equal(keyInput.focused, true);
  keyInput.value = 'changedKey';
  keyInput.onkeydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });

  assert.equal(getKeyInput(popup), null);
  const restoredKeyBtn = findByAria(popup, '复制键名 x');
  assert.ok(restoredKeyBtn);
  assert.equal(restoredKeyBtn.focused, true);
  assert.equal(findByAria(popup, '复制键名 changedKey'), null);
  assert.equal(viewer.popupCount(), 1);
});

test('编辑态失焦后按 document Escape：仅取消编辑，不关闭弹窗', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  getValInput(popup).value = '999';
  viewer.body.focus();
  viewer.pressEscape();

  assert.equal(viewer.popupCount(), 1);
  assert.equal(getValInput(popup), null);
  assert.ok(findByAria(popup, '复制值 1'));
  assert.equal(findByAria(popup, '复制值 999'), null);

  viewer.pressEscape();
  assert.equal(viewer.popupCount(), 0);
});

test('清空非空键名拒绝提交并提示错误，不切行也不打开新页面', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  const keyInput = getKeyInput(popup);
  keyInput.value = '   ';
  keyInput.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  assert.ok(getKeyInput(popup), '键名为空时应留在编辑态');
  assert.equal(getKeyInput(popup).focused, true);
  const toast = findDescendant(popup, (el) => hasClass(el, 'uv-toast'));
  assert.ok(toast);
  assert.equal(toast.getAttribute('data-error'), 'true');
  assert.ok(findByText(toast, '键名不能为空'));

  clickAria(viewer, popup, '编辑 y');
  assert.equal(getKeyInput(popup).value, '   ', '校验失败不应切到 y 行');
  assert.equal(viewer.opened.length, 0);
});

test('中文输入法组字期间按 Enter 不提交编辑', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  const input = getValInput(popup);
  input.value = 'zhongwen';
  input.onkeydown({ key: 'Enter', isComposing: true, preventDefault() {}, stopPropagation() {} });

  assert.ok(getValInput(popup), 'isComposing 期间不应退出编辑态');
  assert.equal(findByAria(popup, '复制值 zhongwen'), null);
});

test('改回原值后直接点新页面打开：返回原 URL 不改写 %20 编码', () => {
  const rawHref = 'https://example.com/p?q=a%20b';
  const viewer = loadScript({ href: rawHref });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 q');
  let input = getValInput(popup);
  input.value = 'changed';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  clickAria(viewer, popup, '编辑 q');
  input = getValInput(popup);
  input.value = 'a b';
  clickAria(viewer, popup, '新页面打开');

  assert.deepEqual(viewer.opened, [
    { url: rawHref, target: '_blank', features: 'noopener' },
  ]);
});

test('同时修改键名与值后还原：键名与值均回到原始值且清除脏态', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  getKeyInput(popup).value = 'kx';
  getValInput(popup).value = '9';
  getValInput(popup).onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  assert.ok(findByAria(popup, '复制键名 kx'));
  assert.ok(findByAria(popup, '复制值 9'));

  clickAria(viewer, popup, '还原');

  assert.ok(findByAria(popup, '复制键名 x'));
  assert.ok(findByAria(popup, '复制值 1'));
  assert.ok(findByAria(popup, '编辑 x'));
  assert.equal(
    countDescendants(popup, (el) => hasClass(el, 'uv-row') && el.getAttribute('data-dirty') === 'true'),
    0
  );
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'uv-url-text')).textContent,
    'https://example.com/p?x=1&y=2'
  );
});

test('新页面打开后弹窗保留不动；关闭重开后回到当前页原始状态', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  let popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  getKeyInput(popup).value = 'kx';
  getValInput(popup).value = '9';
  getValInput(popup).onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '新页面打开');

  assert.equal(viewer.popupCount(), 1);
  assert.ok(findByAria(popup, '复制键名 kx'));
  assert.ok(findByAria(popup, '复制值 9'));

  viewer.findCloseButton(popup).onclick();
  viewer.openFromMenu();
  popup = getPopup(viewer);
  assert.ok(findByAria(popup, '复制键名 x'));
  assert.ok(findByAria(popup, '复制值 1'));
  assert.equal(findByAria(popup, '复制键名 kx'), null);
  assert.equal(findByAria(popup, '复制值 9'), null);
  assert.equal(
    countDescendants(popup, (el) => hasClass(el, 'uv-row') && el.getAttribute('data-dirty') === 'true'),
    0
  );
  const footer = findDescendant(popup, (el) => hasClass(el, 'uv-footer'));
  assert.equal(footer.getAttribute('data-dirty'), null);
});

test('Esc 取消编辑：不导航，值回到模型，弹窗仍在', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');

  const input = getValInput(popup);
  input.value = 'zzz';
  input.onkeydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });

  assert.deepEqual(viewer.navigation.events, []);
  assert.equal(getValInput(popup), null);
  assert.ok(findByAria(popup, '复制值 1'));
  assert.equal(findByAria(popup, '复制值 zzz'), null);
  assert.equal(viewer.popupCount(), 1);
});

test('编辑态按 Esc（焦点在保存钮）：取消编辑而不是关弹窗', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  const save = findByAria(popup, '保存修改');
  pressPopupKey(popup, 'Escape', save);

  assert.equal(getValInput(popup), null);
  assert.equal(viewer.popupCount(), 1);
  assert.ok(findByAria(popup, '复制值 1'));
});

test('还原：清掉所有改动、dirty 状态与 URL 回落', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  let input = getValInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '编辑 y');
  input = getValInput(popup);
  input.value = '8';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  clickAria(viewer, popup, '还原');

  assert.equal(
    countDescendants(popup, (el) => hasClass(el, 'uv-row') && el.getAttribute('data-dirty') === 'true'),
    0
  );
  const footer = findDescendant(popup, (el) => hasClass(el, 'uv-footer'));
  assert.equal(footer.getAttribute('data-dirty'), null);
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'uv-url-text')).textContent,
    'https://example.com/p?x=1&y=2'
  );
  assert.ok(findByAria(popup, '复制值 1'));
  assert.ok(findByAria(popup, '复制值 2'));
});

// ==================== URL 直接展开 ====================

test('完整地址栏直接展开：无折叠按钮与箭头，底栏无编辑提示', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const urlBox = findDescendant(popup, (el) => hasClass(el, 'uv-url-box'));
  const urlText = findDescendant(popup, (el) => hasClass(el, 'uv-url-text'));

  assert.ok(urlBox);
  assert.equal(urlText.textContent, 'https://example.com/p?x=1');
  assert.equal(findDescendant(popup, (el) => hasClass(el, 'uv-url-toggle')), null);
  assert.equal(findDescendant(popup, (el) => hasClass(el, 'uv-chevron')), null);
  assert.equal(findByAria(popup, '展开完整地址'), null);

  const footer = findDescendant(popup, (el) => hasClass(el, 'uv-footer'));
  assert.ok(findByText(footer, '单击复制'));
  assert.equal(findByText(footer, '编辑'), null);
  assert.equal(findByText(footer, 'E'), null);
  assert.ok(findByText(footer, 'Esc'));
  assert.ok(findByText(footer, '关闭'));
});

// ==================== 键盘 ====================

test('↑↓ 在行间移动焦点，落在值按钮上', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const x = findByAria(popup, '复制值 1');
  const y = findByAria(popup, '复制值 2');

  x.focus();
  pressPopupKey(popup, 'ArrowDown', x);
  assert.equal(y.focused, true);

  pressPopupKey(popup, 'ArrowUp', y);
  assert.equal(x.focused, true);
});

test('E 打开当前行的编辑输入', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const x = findByAria(popup, '复制值 1');

  x.focus();
  pressPopupKey(popup, 'e', x);

  const input = getValInput(popup);
  assert.ok(input);
  assert.equal(input.value, '1');
  assert.equal(input.focused, true);
});

test('点另一行铅笔：先提交当前草稿，再进入新行', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  getValInput(popup).value = '9';
  clickAria(viewer, popup, '编辑 y');

  assert.ok(findByAria(popup, '复制值 9'));
  assert.ok(findByText(popup, '1 处修改'));
  const input = getValInput(popup);
  assert.ok(input);
  assert.equal(input.value, '2');
});

test('关闭丢弃未应用修改，不导航', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  const input = getValInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  viewer.findCloseButton(popup).onclick();

  assert.equal(viewer.popupCount(), 0);
  assert.deepEqual(viewer.navigation.events, []);
});

// ==================== 编码边界 ====================

test('编辑一个参数后，编码的参数边界与加号保持原义', () => {
  const href = 'https://example.com/p?q=a%26b%3Dc&lang=C%2B%2B&tag=a%23b&percent=%2526';
  const viewer = loadScript({ href });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 lang');
  const input = getValInput(popup);
  input.value = 'C#';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '新页面打开');

  const nextHref = viewer.opened[0].url;
  assert.deepEqual(viewer.navigation.events, []);
  const params = new URLSearchParams(new URL(nextHref).search);
  assert.equal(params.get('q'), 'a&b=c');
  assert.equal(params.get('lang'), 'C#');
  assert.equal(params.get('tag'), 'a#b');
  assert.equal(params.get('percent'), '%26');
});

test('编码的 iframe 路由：内部参数可编辑，应用后仍属于 src 参数', () => {
  const viewer = loadScript({
    href: 'https://jvs.example.com/#/myiframe?name=demo&src=%2Fpage-design-ui%2F%23%2Flist%2Fuse%3Fid%3Dabc%26jvsAppId%3Dapp1%26lang%3DC%252B%252B%26tag%3Da%2523b',
  });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'uv-branch')), 2);
  assert.ok(findByText(popup, '/list/use'));
  assert.ok(findByAria(popup, '编辑 id'));

  clickAria(viewer, popup, '编辑 id');
  const input = getValInput(popup);
  input.value = 'def&ghi';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  clickAria(viewer, popup, '新页面打开');

  const nextHref = viewer.opened[0].url;
  assert.deepEqual(viewer.navigation.events, []);
  const params = new URLSearchParams(new URL(nextHref).hash.split('?')[1]);
  assert.equal(params.get('name'), 'demo');
  assert.equal(
    params.get('src'),
    '/page-design-ui/#/list/use?id=def%26ghi&jvsAppId=app1&lang=C%2B%2B&tag=a%23b'
  );
  assert.equal(params.has('jvsAppId'), false);
});
