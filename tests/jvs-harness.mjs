'use strict';

/**
 * jvs 测试共享 harness
 *
 * vm 桩环境执行 jvs.user.js 全文（isJVS 走 JVS 分支完成初始化），
 * 从 window.__JVS_TEST__ 条件钩子取出 IIFE 内部函数（浏览器中该钩子永不激活）。
 * 各测试文件用 overrides 覆盖默认桩（如带路由的 document.querySelector）。
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/jvs.user.js');

/** Map 版 localStorage 桩，可断言存储字节 */
export function makeStorageStub() {
  const store = new Map();
  return {
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    },
    store,
  };
}

/** 通用元素桩：className/classList/attribute/listener/style/dataset 最小闭环。
 *  接口面以本函数为模板——源码新用到 hasAttribute/dataset 等元素能力时，
 *  这里补齐一处，其余测试文件复制桩时照此对齐，避免逐文件追补 */
export function makeFakeEl() {
  const classes = new Set();
  const attrs = {};
  return {
    className: '',
    title: '',
    type: '',
    innerHTML: '',
    innerText: '',
    style: {},
    dataset: {},
    parentElement: null,
    classList: {
      add: (name) => classes.add(name),
      toggle(name, force) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains: (name) => classes.has(name),
      remove: (name) => classes.delete(name),
    },
    setAttribute(key, value) {
      attrs[key] = String(value);
    },
    getAttribute: (key) => attrs[key],
    hasAttribute: (key) => key in attrs,
    getBoundingClientRect: () => ({ right: 0 }),
    listeners: {},
    children: [],
    addEventListener(type, handler) {
      this.listeners[type] = handler;
    },
    appendChild(child) {
      this.children.push(child);
      child.parentElement = this;
      return child;
    },
    prepend(...nodes) {
      for (const node of nodes) node.parentElement = this;
      this.children.unshift(...nodes);
    },
    remove() {
      const parent = this.parentElement;
      if (parent) {
        const index = parent.children.indexOf(this);
        if (index !== -1) parent.children.splice(index, 1);
      }
      this.parentElement = null;
    },
    click() {
      this.listeners.click({ stopPropagation() {} });
    },
  };
}

/** 容器桩：children + 按 class/id 递归查找 + prepend/append/appendChild + classList */
export function makeContainer(className = null) {
  const containerClasses = new Set();
  const container = {
    className,
    classList: {
      add: (name) => containerClasses.add(name),
      remove: (name) => containerClasses.delete(name),
      contains: (name) => containerClasses.has(name),
      toggle(name, force) {
        if (force) containerClasses.add(name);
        else containerClasses.delete(name);
      },
    },
    children: [],
    querySelector(selector) {
      const wanted = selector.slice(1);
      const direct = container.children.find(
        (child) =>
          (typeof child.className === 'string' &&
            child.className.split(' ').includes(wanted)) ||
          child.id === wanted
      );
      if (direct) return direct;
      for (const child of container.children) {
        if (typeof child.querySelector === 'function') {
          const found = child.querySelector(selector);
          if (found) return found;
        }
      }
      return null;
    },
    prepend(...nodes) {
      for (const node of nodes) node.parentElement = container;
      container.children.unshift(...nodes);
    },
    append(...nodes) {
      for (const node of nodes) node.parentElement = container;
      container.children.push(...nodes);
    },
    appendChild(node) {
      container.append(node);
    },
  };
  return container;
}

/** 日志栏拖动与窗口缩放的共用桩：布局视口 1920×1080、日志栏 96×34。
 *  vm 桩没有布局引擎，日志栏的 rect 与尺寸按内联 top/right 现算，仿浏览器布局 */
export function makeDragStub() {
  const moveHandlers = new Set();
  const resizeHandlers = new Set();
  const viewport = { clientWidth: 1920, clientHeight: 1080 };
  return {
    viewport,
    /** 展开进 overrides 顶层：window 的 resize 监听，由 resize() 触发 */
    windowListeners: {
      addEventListener(type, handler) {
        if (type === 'resize') resizeHandlers.add(handler);
      },
    },
    /** 展开进 document 覆盖：拖动期间挂在 document 上的 mousemove 监听 */
    documentListeners: {
      addEventListener(type, handler) {
        if (type === 'mousemove') moveHandlers.add(handler);
      },
      removeEventListener(type, handler) {
        if (type === 'mousemove') moveHandlers.delete(handler);
      },
    },
    /** 给日志栏节点设尺寸，rect 按内联 top/right 现算 */
    layoutLogBar(node) {
      node.offsetWidth = 96;
      node.offsetHeight = 34;
      node.getBoundingClientRect = () => ({
        top: parseFloat(node.style.top),
        bottom: parseFloat(node.style.top) + 34,
        right: viewport.clientWidth - parseFloat(node.style.right),
        width: 96,
        height: 34,
      });
    },
    /** 在 (0, 0) 按下把手，再移动到 (clientX, clientY) */
    dragTo(handle, clientX, clientY) {
      handle.listeners.mousedown({ clientX: 0, clientY: 0, preventDefault() {}, stopPropagation() {} });
      for (const handler of [...moveHandlers]) handler({ clientX, clientY, preventDefault() {} });
    },
    /** 触发一次 window resize */
    resize() {
      for (const handler of [...resizeHandlers]) handler();
    },
  };
}

/**
 * 默认桩环境执行脚本全文，返回 { hooks, sandbox, store }
 * overrides 浅合并进沙箱（后写覆盖），不含 window（强制指向沙箱自身）
 */
export function loadJvsHooks(overrides = {}) {
  const { localStorage, store } = makeStorageStub();
  const sandbox = {
    console: {
      log() {},
      error() {},
      warn() {},
    },
    setInterval() {
      return 1;
    },
    clearInterval() {},
    localStorage,
    GM_addStyle() {},
    location: { href: 'https://jvs.example.com/#/wel/index' },
    addEventListener() {},
    document: {
      getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      addEventListener() {},
    },
    __JVS_TEST__: {},
    ...overrides,
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(sourcePath, 'utf8'), sandbox, {
    filename: 'jvs.user.js',
  });

  return { hooks: sandbox.__JVS_TEST__.hooks, sandbox, store };
}
