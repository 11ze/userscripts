'use strict';

/**
 * popup 生命周期与交互测试
 *
 * 通过 vm 桩环境执行 url_viewer.user.js 全文，从 GM_registerMenuCommand 桩
 * 捕获菜单入口、从 document 桩捕获 keydown 入口，在入口行为层面断言：
 * open 幂等（连点菜单不叠层）、任何关路径都成对摘除 document click 监听器；
 * 以及重设计后的查看/编辑/脏值/应用/键盘结构。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/url_viewer.user.js');

function makeEl(tag, onFocus) {
  const el = {
    tagName: tag,
    id: '',
    className: '',
    textContent: '',
    value: '',
    title: '',
    focused: false,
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
    parentElement: null,
    appendChild(child) {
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
      el[name] = String(value);
    },
    getAttribute(name) {
      return name in el ? el[name] : null;
    },
    focus() {
      el.focused = true;
      if (typeof onFocus === 'function') onFocus(el);
    },
    addEventListener(type, handler) {
      el.listeners[type] = handler;
    },
    removeEventListener() {},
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
  for (const child of root.children) {
    if (predicate(child)) return child;
    const found = findDescendant(child, predicate);
    if (found) return found;
  }
  return null;
}

function collectDescendants(root, predicate) {
  const found = [];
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
  let count = 0;
  const walk = (node) => {
    for (const child of node.children) {
      if (predicate(child)) count += 1;
      walk(child);
    }
  };
  walk(root);
  return count;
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
  const copied = [];
  const timers = [];

  const setActive = (node) => {
    if (document.activeElement) document.activeElement.focused = false;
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
    document,
    location,
    __URL_VIEWER_TEST__: {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'url_viewer.user.js' });

  return {
    body,
    document,
    docListeners,
    navigation,
    copied,
    addedStyles,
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
      click.handler({ target });
    },
    popupCount: () =>
      body.children.filter((child) => child.id === '11ze-url-reader-popup')
        .length,
    findCloseButton: (popup) => findByAria(popup, '关闭'),
    clickListeners: () =>
      docListeners.filter((entry) => entry.type === 'click').length,
  };
}

function getPopup(viewer) {
  return viewer.body.children.find(
    (child) => child.id === '11ze-url-reader-popup'
  );
}

function clickAria(viewer, popup, label) {
  const el = findByAria(popup, label);
  assert.ok(el, `缺少 aria-label="${label}" 的元素`);
  el.onclick();
  return el;
}

function getInput(popup) {
  return findDescendant(popup, (el) => el.tagName === 'input');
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

// ==================== 生命周期 ====================

test('菜单连点两次不叠层：body 里始终只有一个 popup', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  viewer.openFromMenu();

  assert.equal(viewer.popupCount(), 1);
});

test('弹窗语义：role=dialog、aria-label，打开后焦点落在关闭钮', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(popup.getAttribute('role'), 'dialog');
  assert.equal(popup.getAttribute('aria-label'), '网址参数');
  assert.equal(
    popup.getAttribute('aria-modal'),
    'true',
    '全屏遮罩下用 aria-modal 声明焦点锁在弹窗内'
  );
  assert.equal(viewer.findCloseButton(popup).focused, true);
});

test('弹窗是模态：Tab 在弹窗内首尾循环', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const buttons = collectDescendants(popup, (el) => el.tagName === 'button');
  const first = buttons[0];
  const last = buttons[buttons.length - 1];

  last.focus();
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
    findDescendant(svg, (el) => el.tagName === 'path'),
    'SVG 图标缺少 path 子节点'
  );
});

test('Esc 关闭弹窗并摘除 click 监听器', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  viewer.pressEscape();

  assert.equal(viewer.popupCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('遮罩：打开时出现，关闭后一并移除', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  assert.equal(
    viewer.body.children.filter((child) => hasClass(child, 'pv-scrim')).length,
    1
  );

  viewer.pressEscape();
  assert.equal(
    viewer.body.children.filter((child) => hasClass(child, 'pv-scrim')).length,
    0
  );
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
});

test('Ctrl+U 关闭后 document 上无残留 click 监听器', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  assert.equal(viewer.clickListeners(), 1);

  viewer.pressCtrlU();
  assert.equal(viewer.popupCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('关闭钮关闭后 popup 移除且 click 监听器成对摘除', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  viewer.findCloseButton(popup).onclick();

  assert.equal(viewer.popupCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('点外部关闭后 click 监听器成对摘除', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  viewer.clickOutside();

  assert.equal(viewer.popupCount(), 0);
  assert.equal(viewer.clickListeners(), 0);
});

test('裸 % 的 href：打开不抛 URIError，弹窗照常出现', () => {
  const viewer = loadScript({ href: 'https://example.com/p?q=100%' });

  viewer.openFromMenu();

  assert.equal(viewer.popupCount(), 1);
});

// ==================== 查看结构 ====================

test('单段 URL：不渲染区段头，直接列出查询参数行', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-seg-head')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-section')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-row')), 2);
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'pv-url-text')).textContent,
    'https://example.com/p?x=1&y=2'
  );
});

test('多段 URL：根段头 + 两级嵌套卡片，深度与计数正确', () => {
  const viewer = loadScript();

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  const rootSeg = findDescendant(popup, (el) => hasClass(el, 'pv-root-seg'));
  assert.ok(rootSeg, '多段根段应有 10px 缩进包裹');
  assert.equal(rootSeg.style.paddingLeft, '10px');
  assert.ok(findDescendant(rootSeg, (el) => hasClass(el, 'pv-seg-head')));

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-seg-head')), 3);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card')), 2);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-depth-1')), 1);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-depth-2')), 1);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card-node')), 2);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-row')), 2);
  assert.ok(findByText(popup, '1 个参数'));
  assert.ok(findByText(popup, '无参数'));
  assert.ok(findByText(popup, 'example.com'));
  assert.ok(findByText(popup, '/p'));
  assert.ok(findByText(popup, 'frag'));
  assert.ok(findByText(popup, 'b'));
});

test('无参数 URL：空态，不渲染区段和行', () => {
  const viewer = loadScript({ href: 'https://example.com/path' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-empty')), 1);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-section')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-row')), 0);
  assert.ok(findByText(popup, '这个地址没有查询参数'));
  assert.ok(findByText(popup, '开关'));
  assert.ok(findByText(popup, '关闭'));
  assert.equal(popup.children[0].style.borderBottom, '1px solid var(--pv-hairline)');
});

test('多段无参数路由 #frag：不走空态，按树展示各段无参数', () => {
  const viewer = loadScript({ href: 'https://example.com/p#frag' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-empty')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card')), 1);
  assert.ok(findByText(popup, 'frag'));
  assert.ok(findByText(popup, '无参数'));
  assert.equal(findByText(popup, '共 2 段地址'), null, '页脚不再重复总段数');
});

test('≥3 深度：统一浅色子卡，序号方块递增', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1#a?y=2#b?z=3#c?w=4' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card')), 3);
  const card3 = findDescendant(popup, (el) => hasClass(el, 'pv-depth-3'));
  assert.ok(card3);
  assert.equal(card3.style.background, 'var(--pv-card-1)');
  const node = findDescendant(card3, (el) => hasClass(el, 'pv-card-node'));
  assert.equal(node.textContent, '4');
});

// ==================== 复制 ====================

test('复制键名 / 值 / 地址：剪贴板收到正确内容并出 toast', async () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);

  assert.equal(findByAria(popup, '复制键名 x').title, 'x', '键名悬停要能看全文');
  assert.equal(findByAria(popup, '复制值 1').title, '1', '值悬停要能看全文');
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
  const input = getInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '复制地址');
  await tick();

  assert.deepEqual(viewer.copied, ['https://example.com/p?x=9']);
});

// ==================== 逐行编辑 ====================

test('铅笔→输入→Enter：采纳值、dirty 点/计数、URL 文本更新', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');

  const input = getInput(popup);
  assert.ok(input, '编辑态应有 input');
  assert.equal(input.value, '1');
  assert.equal(input.focused, true);
  assert.equal(findByAria(popup, '复制值 1'), null);

  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  assert.equal(getInput(popup), null);
  const valueButton = findByAria(popup, '复制值 9');
  assert.ok(valueButton);
  assert.equal(valueButton.title, '9', '编辑后悬停全文同步更新');
  assert.equal(valueButton.focused, true);
  assert.ok(hasClass(valueButton.parentElement, 'dirty'));
  assert.ok(
    findDescendant(valueButton.parentElement, (el) => hasClass(el, 'pv-dirty-dot'))
  );
  assert.ok(findDescendant(popup, (el) => hasClass(el, 'pv-footer-dirty')));
  assert.ok(findByText(popup, '1 处修改'));
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'pv-url-text')).textContent,
    'https://example.com/p?x=9'
  );
});

test('应用并跳转：href 收到新串，search 变化不 reload', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  const input = getInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '应用并跳转');

  assert.deepEqual(viewer.navigation.events, [
    { type: 'href', value: 'https://example.com/p?x=9&y=2' },
  ]);
});

test('应用时提交当前草稿：另一个已改行也进 URL', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  let input = getInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  clickAria(viewer, popup, '编辑 y');
  input = getInput(popup);
  input.value = '8';
  clickAria(viewer, popup, '应用并跳转');

  assert.deepEqual(viewer.navigation.events, [
    { type: 'href', value: 'https://example.com/p?x=9&y=8' },
  ]);
});

test('Esc 取消编辑：不导航，值回到模型，弹窗仍在', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');

  const input = getInput(popup);
  input.value = 'zzz';
  input.onkeydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });

  assert.deepEqual(viewer.navigation.events, []);
  assert.equal(getInput(popup), null);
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

  assert.equal(getInput(popup), null);
  assert.equal(viewer.popupCount(), 1);
  assert.ok(findByAria(popup, '复制值 1'));
});

test('还原：清掉所有改动、dirty 计数与 URL 回落', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  let input = getInput(popup);
  input.value = '9';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '编辑 y');
  input = getInput(popup);
  input.value = '8';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  clickAria(viewer, popup, '还原');

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-row') && hasClass(el, 'dirty')), 0);
  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-footer-dirty')), 0);
  assert.equal(
    findDescendant(popup, (el) => hasClass(el, 'pv-url-text')).textContent,
    'https://example.com/p?x=1&y=2'
  );
  assert.ok(findByAria(popup, '复制值 1'));
  assert.ok(findByAria(popup, '复制值 2'));
});

// ==================== URL 展开 ====================

test('地址展开：aria 与视觉类同步切换', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  const urlText = findDescendant(popup, (el) => hasClass(el, 'pv-url-text'));
  const chevron = findDescendant(popup, (el) => hasClass(el, 'pv-chevron'));

  const toggle = findByAria(popup, '展开完整地址');
  toggle.onclick();

  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.ok(hasClass(urlText, 'expanded'));
  assert.ok(hasClass(chevron, 'expanded'));

  toggle.onclick();
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.ok(!hasClass(urlText, 'expanded'));
  assert.ok(!hasClass(chevron, 'expanded'));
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

  const input = getInput(popup);
  assert.ok(input);
  assert.equal(input.value, '1');
  assert.equal(input.focused, true);
});

test('点另一行铅笔：先提交当前草稿，再进入新行', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1&y=2' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  getInput(popup).value = '9';
  clickAria(viewer, popup, '编辑 y');

  assert.ok(findByAria(popup, '复制值 9'));
  assert.ok(findByText(popup, '1 处修改'));
  const input = getInput(popup);
  assert.ok(input);
  assert.equal(input.value, '2');
});

test('关闭丢弃未应用修改，不导航', () => {
  const viewer = loadScript({ href: 'https://example.com/p?x=1' });

  viewer.openFromMenu();
  const popup = getPopup(viewer);
  clickAria(viewer, popup, '编辑 x');
  const input = getInput(popup);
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
  const input = getInput(popup);
  input.value = 'C#';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });
  clickAria(viewer, popup, '应用并跳转');

  const nextHref = viewer.navigation.events[0].value;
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

  assert.equal(countDescendants(popup, (el) => hasClass(el, 'pv-card')), 2);
  assert.ok(findByText(popup, '/list/use'));
  assert.ok(findByAria(popup, '编辑 id'));

  clickAria(viewer, popup, '编辑 id');
  const input = getInput(popup);
  input.value = 'def&ghi';
  input.onkeydown({ key: 'Enter', preventDefault() {}, stopPropagation() {} });

  clickAria(viewer, popup, '应用并跳转');

  const nextHref = viewer.navigation.events[0].value;
  const params = new URLSearchParams(new URL(nextHref).hash.split('?')[1]);
  assert.equal(params.get('name'), 'demo');
  assert.equal(
    params.get('src'),
    '/page-design-ui/#/list/use?id=def%26ghi&jvsAppId=app1&lang=C%2B%2B&tag=a%23b'
  );
  assert.equal(params.has('jvsAppId'), false);
});

test('性能契约：启动时不注入样式，首次打开注入 1 次，多次开关仍总计 1 次', () => {
  const viewer = loadScript({ href: 'https://example.com/?a=1' });
  assert.equal(viewer.addedStyles.length, 0, '未打开弹窗前不应调用 GM_addStyle');

  viewer.openFromMenu();
  assert.equal(viewer.addedStyles.length, 1, '首次打开应注入一次样式');

  viewer.pressEscape();
  viewer.openFromMenu();
  assert.equal(viewer.addedStyles.length, 1, '再次打开不应重复注入样式');
});
