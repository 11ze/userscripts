'use strict';

/**
 * toggleAppCenterSidebar 应用中心侧边栏展开/收起测试
 *
 * 通过共享 harness 的 vm 桩环境执行 jvs.user.js 全文：Map 桩 localStorage、最小 DOM 桩
 * （.sidebar-col 分类栏 + 其父容器 + document.body），从 window.__JVS_TEST__ 条件
 * 钩子取出内部函数。核心锁定「localStorage 是唯一事实来源」：JS 只产出
 * body class，收起/展开的视觉全由 CSS 承担。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadJvsHooks, makeFakeEl, makeContainer } from './jvs-harness.mjs';

const SIDEBAR_KEY = '__11ze_JVS_APPCENTER_SIDEBAR_COLLAPSED__';

/** center：应用中心在否（.sidebar-col 存在 = 按钮宿主容器在，SPA 离开 = 全没了） */
function loadScriptHooks() {
  const sidebar = makeFakeEl();
  sidebar.className = 'sidebar-col el-col el-col-8';
  let sidebarRight = 213;
  sidebar.getBoundingClientRect = () => ({ right: sidebarRight }); // 展开态按钮 left 按侧边栏右缘校准
  const host = makeContainer('container el-row');
  host.append(sidebar);
  sidebar.parentElement = host;
  const body = makeFakeEl();
  let center = true;
  const winListeners = {};
  const resizeObservers = [];

  class FakeResizeObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.disconnected = false;
      resizeObservers.push(this);
    }
    observe(target) {
      this.observed.push(target);
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  const { hooks, store } = loadJvsHooks({
    ResizeObserver: FakeResizeObserver,
    addEventListener(type, fn) {
      (winListeners[type] ??= []).push(fn);
    },
    document: {
      getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
      querySelector: (selector) => {
        if (selector === '.sidebar-col') return center ? sidebar : null;
        if (selector === '.ze-side-toggle-btn') {
          return center ? host.querySelector(selector) : null;
        }
        return null;
      },
      querySelectorAll: () => [],
      createElement: () => makeFakeEl(),
      getElementById: () => null,
      addEventListener() {},
      body,
    },
  });

  return {
    hooks,
    sidebar,
    host,
    body,
    winListeners,
    resizeObservers,
    setSidebarRight: (next) => { sidebarRight = next; },
    /** 模拟 SPA 路由切换：离开应用中心后宿主容器随 DOM 销毁 */
    setInCenter: (next) => {
      center = next;
      if (!next) host.children.splice(0);
    },
    readCollapsed: () => JSON.parse(store.get(SIDEBAR_KEY)),
    writeCollapsed: (value) => store.set(SIDEBAR_KEY, JSON.stringify(value)),
    countBtns: () =>
      host.children.filter(
        (child) =>
          typeof child.className === 'string' &&
          child.className.split(' ').includes('ze-side-toggle-btn')
      ).length,
  };
}

test('脚本暴露 toggleAppCenterSidebar 测试钩子', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(typeof hooks.toggleAppCenterSidebar, 'function');
});

test('进入应用中心：注入收起按钮，默认展开态', () => {
  const { hooks, host, body } = loadScriptHooks();

  hooks.toggleAppCenterSidebar();
  const btn = host.querySelector('.ze-side-toggle-btn');
  assert.notEqual(btn, null, '收起按钮应注入 sidebar 父级容器');
  assert.equal(body.classList.contains('ze-appcenter-side-collapsed'), false);
  assert.equal(btn.innerText, '«', '展开态文案应为 «');
  assert.equal(btn.getAttribute('aria-pressed'), 'false');
  assert.equal(btn.style.left, '197px', '展开态应骑在侧边栏右缘（213-16）');
});

test('点击收起：存储与 body class 立即同步，按钮变 » 贴左缘', () => {
  const { hooks, host, body, readCollapsed } = loadScriptHooks();

  hooks.toggleAppCenterSidebar();
  const btn = host.querySelector('.ze-side-toggle-btn');

  btn.click();
  assert.equal(readCollapsed(), true, '点击后存储应翻为 true');
  assert.equal(body.classList.contains('ze-appcenter-side-collapsed'), true, 'body class 应立即同步');
  assert.equal(btn.innerText, '»', '收起态文案应为 »');
  assert.equal(btn.getAttribute('aria-pressed'), 'true');
  assert.equal(btn.style.left, '6px', '收起态应贴屏幕左缘');

  btn.click();
  assert.equal(readCollapsed(), false);
  assert.equal(body.classList.contains('ze-appcenter-side-collapsed'), false);
  assert.equal(btn.innerText, '«');
});

test('刷新后保持收起：预置存储，一次 tick 恢复收起态', () => {
  const { hooks, host, body, writeCollapsed } = loadScriptHooks();

  writeCollapsed(true);
  hooks.toggleAppCenterSidebar();
  assert.equal(
    body.classList.contains('ze-appcenter-side-collapsed'),
    true,
    '存储为收起时 body class 应恢复'
  );
  assert.equal(host.querySelector('.ze-side-toggle-btn').innerText, '»');
});

test('离开应用中心：body class 清理，存储保留', () => {
  const { hooks, body, readCollapsed, writeCollapsed, setInCenter } = loadScriptHooks();

  writeCollapsed(true);
  hooks.toggleAppCenterSidebar();
  assert.equal(body.classList.contains('ze-appcenter-side-collapsed'), true);

  // SPA 路由切走后宿主容器销毁，下一次 tick 只清理 class
  setInCenter(false);
  hooks.toggleAppCenterSidebar();
  assert.equal(body.classList.contains('ze-appcenter-side-collapsed'), false, '离开后 body class 应被移除');

  // 存储状态不动——回到应用中心时仍是收起
  assert.equal(readCollapsed(), true);
});

test('窗口 resize 后自动校准展开态侧边栏按钮位置', () => {
  const { hooks, host, winListeners, setSidebarRight } = loadScriptHooks();

  hooks.toggleAppCenterSidebar();
  const btn = host.querySelector('.ze-side-toggle-btn');
  assert.equal(btn.style.left, '197px');

  setSidebarRight(280);
  for (const fn of winListeners.resize || []) fn();
  assert.equal(btn.style.left, '264px', 'resize 后按钮 left 应跟随侧边栏右缘（280-16）');
});

test('轮询判重：按钮不重复注入', () => {
  const { hooks, countBtns } = loadScriptHooks();

  hooks.toggleAppCenterSidebar();
  hooks.toggleAppCenterSidebar();
  assert.equal(countBtns(), 1);
});

test('ResizeObserver：侧边栏宽度/布局变化自动校准按钮位置，离开应用中心断开观察', () => {
  const { hooks, sidebar, host, resizeObservers, setSidebarRight, setInCenter } = loadScriptHooks();

  hooks.toggleAppCenterSidebar();
  const btn = host.querySelector('.ze-side-toggle-btn');
  assert.equal(btn.style.left, '197px');
  assert.equal(resizeObservers.length, 1);
  assert.ok(resizeObservers[0].observed.includes(sidebar));

  setSidebarRight(260);
  resizeObservers[0].cb();
  assert.equal(btn.style.left, '244px', 'ResizeObserver 回调后按钮 left 应跟随侧边栏右缘（260-16）');

  setInCenter(false);
  hooks.toggleAppCenterSidebar();
  assert.equal(resizeObservers[0].disconnected, true, '离开应用中心后应断开 ResizeObserver');
});

test('transitionend：左侧导航折叠动画结束后自动校准展开态侧边栏按钮位置', () => {
  const { hooks, host, winListeners, setSidebarRight } = loadScriptHooks();

  hooks.toggleAppCenterSidebar();
  const btn = host.querySelector('.ze-side-toggle-btn');
  assert.equal(btn.style.left, '197px');

  setSidebarRight(160);
  assert.ok((winListeners.transitionend || []).length > 0, '应监听 transitionend');
  for (const fn of winListeners.transitionend || []) fn();
  assert.equal(btn.style.left, '144px', 'transitionend 后按钮 left 应跟随侧边栏右缘（160-16）');
});
