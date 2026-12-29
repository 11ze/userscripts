'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/color_mode_switch.user.js');
const sourceText = fs.readFileSync(sourcePath, 'utf8');

function srgbToLinear(channel) {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(rgb) {
  return 0.2126 * srgbToLinear(rgb[0]) + 0.7152 * srgbToLinear(rgb[1]) + 0.0722 * srgbToLinear(rgb[2]);
}

function contrastRatio(c1, c2) {
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function parseRgbOutput(value) {
  const hexMatch = String(value).match(/^#([0-9a-f]{6})$/i);
  if (hexMatch) return [...hexToRgb(value), 1];
  const rgbMatch = String(value).match(/^rgba?\(([^)]+)\)$/i);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  }
  throw new Error(`无法解析输出颜色：${value}`);
}

function createStyleDeclarationStub() {
  const map = new Map();
  const proxy = new Proxy(map, {
    get(target, prop) {
      if (prop === 'setProperty') {
        return (name, value, priority = '') => {
          if (value === '' || value == null) target.delete(name);
          else target.set(name, { value: String(value), priority: String(priority) });
        };
      }
      if (prop === 'getPropertyValue') return (name) => target.get(name)?.value ?? '';
      if (prop === 'getPropertyPriority') return (name) => target.get(name)?.priority ?? '';
      if (prop === 'removeProperty') return (name) => {
        const prev = target.get(name)?.value ?? '';
        target.delete(name);
        return prev;
      };
      if (prop === 'length') return target.size;
      if (prop === Symbol.iterator) {
        return function* () {
          yield* target.keys();
        };
      }
      if (typeof prop === 'string') {
        const num = Number(prop);
        if (Number.isInteger(num) && num >= 0) return [...target.keys()][num];
        const kebab = prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        return target.get(kebab)?.value;
      }
      return undefined;
    },
    set(target, prop, value) {
      if (typeof prop === 'string') {
        const kebab = prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        if (value === '' || value == null) target.delete(kebab);
        else target.set(kebab, { value: String(value), priority: '' });
      }
      return true;
    },
    deleteProperty(target, prop) {
      if (typeof prop === 'string') {
        const kebab = prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        target.delete(kebab);
      }
      return true;
    },
  });
  return proxy;
}

function createElementStub(tag) {
  const listeners = new Map();
  const attributes = new Map();
  const style = createStyleDeclarationStub();
  const el = {
    tagName: tag,
    nodeType: 1,
    style,
    children: [],
    get childElementCount() { return this.children.length; },
    isConnected: true,
    hasAttribute(name) { return attributes.has(name); },
    setAttribute(name, value) {
      attributes.set(name, String(value));
      if (name === 'id') this.id = String(value);
      if (name === 'class') this.className = String(value);
    },
    removeAttribute(name) {
      attributes.delete(name);
      if (name === 'id') delete this.id;
    },
    getAttribute(name) {
      if (name === 'style') {
        const pairs = [];
        for (const key of style) {
          const prio = style.getPropertyPriority(key);
          pairs.push(`${key}: ${style.getPropertyValue(key)}${prio ? ' !' + prio : ''}`);
        }
        return pairs.join('; ');
      }
      return attributes.get(name) ?? null;
    },
    getBoundingClientRect() {
      return this.__rect ?? { width: 100, height: 40 };
    },
    matches(selector) {
      return selector.split(',').some((raw) => {
        const part = raw.trim();
        if (part === '*') return true;
        const tagAttr = part.match(/^([a-z0-9-]+)\[([^=\]]+)(?:=.*)?\]$/i);
        if (tagAttr) return tag.toLowerCase() === tagAttr[1].toLowerCase() && this.hasAttribute(tagAttr[2]);
        if (part.startsWith('[') && part.endsWith(']')) {
          const attr = part.slice(1, -1).split('=')[0];
          return this.hasAttribute(attr);
        }
        if (part.startsWith('#')) return this.id === part.slice(1);
        if (part.startsWith('.')) {
          const classes = String(this.className ?? '').split(/\s+/).filter(Boolean);
          return classes.includes(part.slice(1));
        }
        return part.toLowerCase() === tag.toLowerCase();
      });
    },
    querySelectorAll(selector) {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector),
      ]);
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; },
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; },
    getRootNode() {
      let cur = this;
      while (cur.parentNode) cur = cur.parentNode;
      return cur;
    },
    appendChild(child) {
      if (child.parentNode) child.remove();
      this.children.push(child);
      child.parentElement = this;
      child.parentNode = this;
      child.isConnected = this.isConnected !== false;
    },
    after(node) {
      const siblings = this.parentNode?.children;
      if (!siblings) return;
      const idx = siblings.indexOf(this);
      if (idx === -1) return;
      if (node.parentNode) node.remove();
      siblings.splice(idx + 1, 0, node);
      node.parentElement = this.parentElement;
      node.parentNode = this.parentNode;
      node.isConnected = this.isConnected !== false;
    },
    remove() {
      this.isConnected = false;
      const list = this.parentNode?.children;
      if (!list) return;
      const index = list.indexOf(this);
      if (index !== -1) list.splice(index, 1);
      this.parentElement = null;
      this.parentNode = null;
    },
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    fire(type, event) {
      listeners.get(type)?.call(this, event);
    },
  };
  return el;
}

function createStorageStub(initial = {}) {
  const store = { ...initial };
  return {
    store,
    getItem(key) {
      return key in store ? store[key] : null;
    },
    setItem(key, value) {
      store[key] = String(value);
    },
  };
}

function loadScriptSandbox({
  storage,
  readyState = 'complete',
  media = [],
  styleSheets = [],
  adoptedStyleSheets = [],
  autoFlushFrames = true,
  fetchImpl = null,
  ImageImpl = null,
  locationHref = 'https://example.com/',
  top = null,
  parent = null,
  childFrames = [],
  standalone = false,
  postMessageImpl = null,
  scrollHeight = 800,
} = {}) {
  const domListeners = new Map();
  const windowListeners = new Map();
  const frames = new Map();
  let frameId = 0;
  const head = createElementStub('head');
  const body = createElementStub('body');
  const html = createElementStub('html');
  html.scrollHeight = scrollHeight;
  html.appendChild(head);
  html.appendChild(body);
  for (const element of media) body.appendChild(element);

  const sandbox = {
    atob: globalThis.atob,
    URL: globalThis.URL,
    location: new URL(locationHref),
    innerWidth: 1280,
    innerHeight: 800,
    console: { log() {}, error() {}, warn() {} },
    localStorage: storage ?? createStorageStub(),
    document: {
      readyState,
      hidden: false,
      head,
      body,
      documentElement: html,
      styleSheets,
      adoptedStyleSheets,
      addEventListener(type, handler) { domListeners.set(type, handler); },
      createElementNS(_, tag) { return createElementStub(tag); },
      createElement(tag) {
        const el = createElementStub(tag);
        if (tag === 'canvas') {
          let tainted = false;
          el.getContext = () => ({
            clearRect() {},
            drawImage(img) {
              this.__lastImg = img;
              if (img?.__tainted) tainted = true;
            },
            getImageData(x, y, w, h) {
              const img = this.__lastImg;
              if (tainted || img?.__tainted) throw new Error('SecurityError');
              return { data: img?.__pixels ?? new Uint8ClampedArray(w * h * 4) };
            },
          });
        }
        return el;
      },
      getElementById(id) {
        return html.querySelectorAll('*').find((el) => el.id === id) ?? null;
      },
      querySelectorAll(selector) { return html.querySelectorAll(selector); },
    },
    getComputedStyle(element) {
      const resolveColorProp = (val) => {
        if (val !== 'currentColor') return val;
        for (let cur = element; cur; cur = cur.parentElement) {
          const c = cur.style.getPropertyValue('color') || cur.__color;
          if (c) return c;
        }
        return 'rgb(0, 0, 0)';
      };
      return {
        color: element.__color ?? element.style.getPropertyValue('color') ?? 'rgb(0, 0, 0)',
        backgroundColor: element.__backgroundColor ?? element.style.getPropertyValue('background-color') ?? 'rgba(0, 0, 0, 0)',
        borderTopStyle: element.__borderTopStyle ?? 'none',
        borderRightStyle: element.__borderRightStyle ?? 'none',
        borderBottomStyle: element.__borderBottomStyle ?? 'none',
        borderLeftStyle: element.__borderLeftStyle ?? 'none',
        borderTopWidth: element.__borderTopWidth ?? '0px',
        borderRightWidth: element.__borderRightWidth ?? '0px',
        borderBottomWidth: element.__borderBottomWidth ?? '0px',
        borderLeftWidth: element.__borderLeftWidth ?? '0px',
        borderTopColor: element.__borderTopColor ?? element.__borderColor ?? element.style.getPropertyValue('border-color') ?? 'rgb(0, 0, 0)',
        borderRightColor: element.__borderRightColor ?? element.__borderColor ?? element.style.getPropertyValue('border-color') ?? 'rgb(0, 0, 0)',
        borderBottomColor: element.__borderBottomColor ?? element.__borderColor ?? element.style.getPropertyValue('border-color') ?? 'rgb(0, 0, 0)',
        borderLeftColor: element.__borderLeftColor ?? element.__borderColor ?? element.style.getPropertyValue('border-color') ?? 'rgb(0, 0, 0)',
        outlineStyle: element.__outlineStyle ?? 'none',
        outlineWidth: element.__outlineWidth ?? '0px',
        outlineColor: element.__outlineColor ?? 'rgb(0, 0, 0)',
        scrollbarColor: element.__scrollbarColor ?? 'auto',
        backgroundImage: element.__backgroundImage ?? 'none',
        textIndent: element.__textIndent ?? '0px',
        filter: element.style.getPropertyValue('filter') || element.__filter || 'none',
        fill: resolveColorProp(element.__fill ?? 'rgb(0, 0, 0)'),
        stroke: resolveColorProp(element.__stroke ?? 'none'),
        position: element.__position ?? 'static',
        pointerEvents: element.__pointerEvents ?? 'auto',
        zIndex: element.__zIndex ?? 'auto',
        width: element.__width ?? 'auto',
        height: element.__height ?? 'auto',
      };
    },
    ...(ImageImpl ? { Image: ImageImpl } : {}),
    __observers: [],
    __styleCalls: [],
    __styleElements: [],
    __styleRemovals: 0,
    __fetchCalls: [],
    GM_addStyle(css) {
      sandbox.__styleCalls.push(css);
      const sheet = createElementStub('style');
      sheet.textContent = css;
      const origRemove = sheet.remove.bind(sheet);
      sheet.remove = () => {
        sandbox.__styleRemovals++;
        origRemove();
      };
      head.appendChild(sheet);
      sandbox.__styleElements.push(sheet);
      return sheet;
    },
    fetch(url, opts) {
      sandbox.__fetchCalls.push({ url, opts });
      if (fetchImpl) return fetchImpl(url, opts);
      return Promise.reject(new TypeError('Failed to fetch'));
    },
    __menuCommands: {},
    GM_registerMenuCommand(label, command) {
      sandbox.__menuCommands[label] = command;
    },
    __COLOR_MODE_SWITCH_TEST__: {},
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id) { frames.delete(id); },
    __flushFrames() {
      for (const [id, callback] of [...frames]) {
        frames.delete(id);
        callback();
      }
    },
  };
  sandbox.window = sandbox;
  sandbox.top = top ?? sandbox;
  sandbox.parent = parent ?? top ?? sandbox;
  sandbox.frames = childFrames;
  sandbox.__postedMessages = [];
  sandbox.postMessage = (data, targetOrigin) => {
    sandbox.__postedMessages.push({ data, targetOrigin });
    if (postMessageImpl) postMessageImpl(data, targetOrigin);
  };
  if (standalone) sandbox.__COLOR_MODE_SWITCH_STANDALONE__ = true;
  sandbox.addEventListener = (type, handler) => { windowListeners.set(type, handler); };
  sandbox.__domListeners = domListeners;
  sandbox.__windowListeners = windowListeners;
  sandbox.MutationObserver = class {
    constructor(callback) {
      this.observedCalls = [];
      this.takeRecordsCalls = 0;
      this.callback = (records) => {
        callback(records);
        if (autoFlushFrames) sandbox.__flushFrames();
      };
      sandbox.__observers.push(this);
    }
    observe(target, options) { this.observedCalls.push({ target, options }); }
    takeRecords() { this.takeRecordsCalls++; return []; }
    disconnect() { this.disconnected = true; }
  };

  vm.createContext(sandbox);
  vm.runInContext(sourceText, sandbox, { filename: 'color_mode_switch.user.js' });
  return sandbox;
}

function loadScriptHooks() {
  return loadScriptSandbox().__COLOR_MODE_SWITCH_TEST__.hooks;
}

function readUserScriptHeader() {
  return sourceText.slice(0, sourceText.indexOf('==/UserScript=='));
}

function getToggleButton(sandbox) {
  const container = sandbox.document.body.children.find(
    (child) => child.id === '11ze-reverse-color-mode-toggle-container',
  );
  return { container, button: container?.children[0] };
}

test('ColorEngine：多格式颜色解析并保留透明通道', () => {
  const { parseColorToRgba } = loadScriptHooks();
  const same = (value, expected) => assert.deepEqual(value === null ? null : [...value], expected);
  same(parseColorToRgba('#fff'), [255, 255, 255, 1]);
  same(parseColorToRgba('#0008'), [0, 0, 0, 136 / 255]);
  same(parseColorToRgba('#0d1117'), [13, 17, 23, 1]);
  same(parseColorToRgba('rgb(18, 18, 18)'), [18, 18, 18, 1]);
  same(parseColorToRgba('rgba(255, 255, 255, 0.12)'), [255, 255, 255, 0.12]);
  same(parseColorToRgba('rgb(255 0 0 / 50%)'), [255, 0, 0, 0.5]);
  same(parseColorToRgba('hsl(0, 100%, 50%)'), [255, 0, 0, 1]);
  same(parseColorToRgba('hsla(120 100% 50% / 0.25)'), [0, 255, 0, 0.25]);
  same(parseColorToRgba('color(srgb 1 0 0 / 0.5)'), [255, 0, 0, 0.5]);
  const oklchWhite = parseColorToRgba('oklch(1 0 0)');
  assert.ok(oklchWhite[0] >= 254 && oklchWhite[1] >= 254 && oklchWhite[2] >= 254 && oklchWhite[3] === 1);
  same(parseColorToRgba('transparent'), [0, 0, 0, 0]);
  same(parseColorToRgba('white'), [255, 255, 255, 1]);
  same(parseColorToRgba('rebeccapurple'), [102, 51, 153, 1]);
  assert.equal(parseColorToRgba('not-a-color'), null);
});

test('ColorEngine：rgbToOklch 与 oklchToRgb 往返误差小', () => {
  const { rgbToOklch, oklchToRgb } = loadScriptHooks();
  for (const hex of ['#0d1117', '#ffffff', '#238636', '#1f6feb', '#df691a', '#58a6ff']) {
    const rgb = hexToRgb(hex);
    const oklch = rgbToOklch(rgb[0], rgb[1], rgb[2]);
    const back = oklchToRgb(oklch.L, oklch.C, oklch.H);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(back[i] - rgb[i]) <= 2, `${hex} 往返偏差过大：${rgb} vs ${back}`);
    }
  }
});

test('ColorEngine（暗转亮主场景）：深底映射纸白且保留层次，强调钮保色', () => {
  const { transformColor } = loadScriptHooks();
  const canvas = transformColor(hexToRgb('#0d1117'), 1, 'bg', 'light');
  const card = transformColor(hexToRgb('#161b22'), 1, 'bg', 'light');
  const elevated = transformColor(hexToRgb('#21262d'), 1, 'bg', 'light');
  const chip = transformColor(hexToRgb('#30363d'), 1, 'bg', 'light');

  assert.ok(relativeLuminance(canvas) > 0.90, `暗底应翻成纸白：${canvas}`);
  assert.ok(relativeLuminance(canvas) >= relativeLuminance(card), '层次应单调');
  assert.ok(relativeLuminance(card) > relativeLuminance(elevated), '卡片与浮层应有区分');
  assert.ok(relativeLuminance(elevated) > relativeLuminance(chip), '浮层与标签底应有区分');

  assert.deepEqual([...transformColor(hexToRgb('#ffffff'), 1, 'bg', 'light')], [255, 255, 255, 1]);
  assert.deepEqual([...transformColor(hexToRgb('#238636'), 1, 'bg', 'light')], [...hexToRgb('#238636'), 1], '绿钮保色');
  assert.deepEqual([...transformColor(hexToRgb('#1f6feb'), 1, 'bg', 'light')], [...hexToRgb('#1f6feb'), 1], '蓝钮保色');
  assert.deepEqual([...transformColor(hexToRgb('#dc2626'), 1, 'bg', 'light')], [...hexToRgb('#dc2626'), 1], '红钮保色');
});

test('ColorEngine（暗转亮主场景）：正文与彩色链接在纸白底高对比且保色相', () => {
  const { transformColor, rgbToOklch } = loadScriptHooks();
  const bg = transformColor(hexToRgb('#0d1117'), 1, 'bg', 'light').slice(0, 3);
  const text = transformColor(hexToRgb('#e6edf3'), 1, 'fg', 'light').slice(0, 3);
  const muted = transformColor(hexToRgb('#8b949e'), 1, 'fg', 'light').slice(0, 3);
  assert.ok(contrastRatio(text, bg) >= 12, `主正文对比度应 >= 12，实际 ${contrastRatio(text, bg)}`);
  assert.ok(contrastRatio(muted, bg) >= 5.5, `次要字对比度应 >= 5.5，实际 ${contrastRatio(muted, bg)}`);

  for (const hex of ['#58a6ff', '#ffa657', '#3fb950', '#d2a8ff']) {
    const orig = hexToRgb(hex);
    const out = transformColor(orig, 1, 'fg', 'light').slice(0, 3);
    assert.ok(contrastRatio(out, bg) >= 4.5, `${hex} 转亮后对比度应 >= 4.5，实际 ${contrastRatio(out, bg)}`);
    const hueDiff = Math.abs(rgbToOklch(...out).H - rgbToOklch(...orig).H);
    assert.ok(Math.min(hueDiff, 360 - hueDiff) < 25, `${hex} 应保留原色相`);
  }
});

test('ColorEngine（暗转亮主场景）：边框翻转与半透明白细线反转', () => {
  const { transformColor, transformColorString } = loadScriptHooks();
  const border = transformColor(hexToRgb('#30363d'), 1, 'bd', 'light');
  assert.ok(relativeLuminance(border) > 0.45, `暗边框应转浅灰：${border}`);
  const hairline = parseRgbOutput(transformColorString('rgba(255, 255, 255, 0.12)', 'bd', 'light'));
  assert.deepEqual(hairline.slice(0, 3), [0, 0, 0], '半透明白细线应反成黑细线');
  assert.ok(Math.abs(hairline[3] - 0.12) < 0.01);
});

test('ColorEngine（亮转暗）：浅底映射紧凑深炭，原深色块保暗，橙链提亮', () => {
  const { transformColor, rgbToOklch } = loadScriptHooks();
  const panel = transformColor(hexToRgb('#ffffff'), 1, 'bg', 'dark').slice(0, 3);
  const header = transformColor(hexToRgb('#f5f5f5'), 1, 'bg', 'dark').slice(0, 3);
  const body = transformColor(hexToRgb('#e6e6e6'), 1, 'bg', 'dark').slice(0, 3);
  assert.ok(relativeLuminance(panel) < 0.025, `白底应转深炭：${panel}`);
  assert.ok(panel[0] < header[0] && header[0] < body[0], '面板与外底层次清晰且紧凑');
  assert.ok(body[0] <= 42, `外底不得发灰：${body}`);

  for (const keepDark of ['#2c3e50', '#1a242f', '#333333', '#238636']) {
    assert.deepEqual([...transformColor(hexToRgb(keepDark), 1, 'bg', 'dark')], [...hexToRgb(keepDark), 1]);
  }

  const blackText = transformColor(hexToRgb('#000000'), 1, 'fg', 'dark').slice(0, 3);
  const oujsText = transformColor(hexToRgb('#2c3e50'), 1, 'fg', 'dark').slice(0, 3);
  assert.ok(contrastRatio(blackText, panel) >= 11);
  assert.ok(contrastRatio(oujsText, panel) >= 11);
  assert.deepEqual([...transformColor(hexToRgb('#eeeeee'), 1, 'fg', 'dark')], [...hexToRgb('#eeeeee'), 1]);

  for (const hex of ['#df691a', '#1759ac']) {
    const orig = hexToRgb(hex);
    const out = transformColor(orig, 1, 'fg', 'dark').slice(0, 3);
    assert.ok(contrastRatio(out, panel) >= 7, `${hex} 提亮后对比度应 >= 7`);
    const hueDiff = Math.abs(rgbToOklch(...out).H - rgbToOklch(...orig).H);
    assert.ok(Math.min(hueDiff, 360 - hueDiff) < 25, `${hex} 应保留原色相`);
  }
});

test('判向：暗 body/html/透明 body 下暗 main 判 light，亮底判 dark', () => {
  const darkBody = loadScriptSandbox();
  darkBody.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  assert.equal(darkBody.__COLOR_MODE_SWITCH_TEST__.hooks.detectTargetMode(), 'light');

  const darkHtml = loadScriptSandbox();
  darkHtml.document.body.__backgroundColor = 'rgba(0, 0, 0, 0)';
  darkHtml.document.documentElement.__backgroundColor = 'rgb(18, 18, 18)';
  assert.equal(darkHtml.__COLOR_MODE_SWITCH_TEST__.hooks.detectTargetMode(), 'light');

  const darkMain = loadScriptSandbox();
  darkMain.document.body.__backgroundColor = 'transparent';
  darkMain.document.documentElement.__backgroundColor = 'transparent';
  const main = createElementStub('main');
  main.__backgroundColor = 'rgb(20, 20, 24)';
  main.__rect = { width: 1000, height: 700 };
  darkMain.document.body.appendChild(main);
  assert.equal(darkMain.__COLOR_MODE_SWITCH_TEST__.hooks.detectTargetMode(), 'light');

  const lightPage = loadScriptSandbox();
  lightPage.document.body.__backgroundColor = 'rgb(230, 230, 230)';
  assert.equal(lightPage.__COLOR_MODE_SWITCH_TEST__.hooks.detectTargetMode(), 'dark');
});

test('元数据与右上角贴边角标基本契约', () => {
  const header = readUserScriptHeader();
  assert.match(header, /@run-at\s+document-start/);
  assert.ok(!header.includes('@noframes'));
  assert.equal((header.match(/\/\/ @description/g) ?? []).length, 1);
  assert.match(header, /@description\s+.*\d{4}-\d{2}-\d{2}/);

  const sandbox = loadScriptSandbox();
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  const { container, button } = getToggleButton(sandbox);
  assert.ok(container);
  assert.equal(container.style.top, '0');
  assert.equal(container.style.right, '0');
  assert.equal(container.style.width, '32px');
  assert.equal(container.style.height, '32px');
  assert.equal(container.style.pointerEvents, 'none');
  assert.equal(container.style.filter, undefined);
  assert.equal(button.type, 'button');
  assert.equal(button.style.display, 'block');
  assert.equal(button.style.width, '32px');
  assert.equal(button.style.height, '32px');
  assert.equal(button.style.borderRadius, '0 0 0 100%');
  assert.equal(button.style.boxShadow, 'none');
  assert.equal(button.style.backgroundImage, 'none');
  assert.equal(button.style.transition, 'opacity 0.14s ease');
  assert.equal(button.style.opacity, '0');
  assert.equal(button.style.visibility, 'hidden');
  assert.equal(button.style.pointerEvents, 'none');
  assert.equal(button.tabIndex, -1);
  assert.equal(button.children.length, 1);
  const icon = button.children[0];
  assert.equal(icon.tagName, 'svg');
  assert.equal(icon.style.position, 'absolute');
  assert.equal(icon.style.top, '5px');
  assert.equal(icon.style.right, '5px');
  assert.equal(icon.style.width, '13px');
  assert.equal(icon.style.height, '13px');
  assert.equal(icon.style.transition, 'none');
  assert.equal(icon.getAttribute('width'), '13');
  assert.equal(icon.getAttribute('height'), '13');
  assert.equal(icon.getAttribute('aria-hidden'), 'true');
  assert.equal(container.children.length, 2);

  const hotspot = container.children[1];
  assert.equal(hotspot.style.top, '0');
  assert.equal(hotspot.style.right, '0');
  assert.equal(hotspot.style.width, '32px');
  assert.equal(hotspot.style.height, '32px');
  assert.equal(hotspot.style.borderRadius, '0 0 0 100%');
  assert.equal(hotspot.style.background, 'transparent');
  assert.equal(hotspot.style.pointerEvents, 'auto');

  hotspot.fire('mouseenter');
  assert.equal(button.style.opacity, '1');
  assert.equal(button.style.visibility, 'visible');
  assert.equal(button.style.pointerEvents, 'auto');
  assert.equal(button.tabIndex, 0);
  assert.equal(button.getAttribute('aria-label'), '切换配色');
  assert.equal(button.style.backgroundColor, '#18181b');
  assert.equal(button.style.color, '#ffffff');

  hotspot.fire('mouseleave', { relatedTarget: null });
  assert.equal(button.style.opacity, '0');
  assert.equal(button.style.visibility, 'hidden');
  assert.equal(button.style.pointerEvents, 'none');

  hotspot.fire('mouseenter');
  hotspot.fire('mouseleave', { relatedTarget: button });
  assert.equal(button.style.opacity, '1');
  assert.equal(button.style.visibility, 'visible');

  button.fire('mouseleave', { relatedTarget: null });
  assert.equal(button.style.opacity, '0');
  assert.equal(button.style.visibility, 'hidden');
  assert.equal(button.style.pointerEvents, 'none');

  hotspot.fire('mouseenter');
  button.fire('click');
  assert.equal(button.style.opacity, '1');
  assert.equal(button.style.visibility, 'visible');
  assert.equal(button.style.pointerEvents, 'auto');
  assert.equal(button.getAttribute('aria-label'), '还原配色');
  assert.equal(hotspot.style.pointerEvents, 'none');
  assert.equal(button.style.backgroundColor, '#1e2026');
  assert.equal(button.style.borderColor, '#323640');
  assert.equal(button.style.color, '#d4d4d8');

  button.fire('mouseenter');
  assert.equal(button.style.backgroundColor, '#e4e4e7');
  assert.equal(button.style.borderColor, '#e4e4e7');
  assert.equal(button.style.color, '#18181b');

  button.fire('mouseleave');
  assert.equal(button.style.backgroundColor, '#1e2026');
  assert.equal(button.style.borderColor, '#323640');
  assert.equal(button.style.color, '#d4d4d8');

  button.fire('click');
  assert.equal(button.style.opacity, '0');
  assert.equal(button.style.visibility, 'hidden');
  assert.equal(button.style.pointerEvents, 'none');
  assert.equal(button.tabIndex, -1);
  assert.equal(hotspot.style.pointerEvents, 'auto');

  const darkSandbox = loadScriptSandbox({
    storage: createStorageStub({ '11ze_color_mode_switch_reverse_color_mode': 'true' }),
    readyState: 'loading',
  });
  darkSandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  darkSandbox.__domListeners.get('DOMContentLoaded')?.();
  const darkBadge = getToggleButton(darkSandbox).button;
  assert.equal(darkBadge.style.backgroundColor, '#f3f4f6');
  assert.equal(darkBadge.style.borderColor, '#d8dce3');
  assert.equal(darkBadge.style.color, '#27272a');
  darkBadge.fire('mouseenter');
  assert.equal(darkBadge.style.backgroundColor, '#18181b');
  assert.equal(darkBadge.style.color, '#ffffff');
});

test('图标形状锁：@icon 与角标 SVG 弯月路径逐字节一致', () => {
  const sandbox = loadScriptSandbox();
  const { ICON_MOON_PATH } = sandbox.__COLOR_MODE_SWITCH_TEST__.hooks;
  const iconUri = readUserScriptHeader().match(
    /@icon\s+(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)/,
  )[1];
  const decoded = Buffer.from(iconUri.split(',')[1], 'base64').toString('utf8');
  assert.equal(
    decoded,
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="currentColor" d="${ICON_MOON_PATH}"/></svg>`,
  );
  const { button } = getToggleButton(sandbox);
  assert.equal(button.children[0].children[0].getAttribute('d'), ICON_MOON_PATH);
});

function createRuleStub({ selectorText, declarations = {}, type = 1, conditionText, name, cssRules }) {
  if (conditionText !== undefined) {
    return { type: 4, conditionText, media: { mediaText: conditionText }, cssRules: cssRules ?? [] };
  }
  if (name !== undefined) {
    return { type: 16, name, cssRules: cssRules ?? [] };
  }
  const style = createStyleDeclarationStub();
  for (const [k, v] of Object.entries(declarations)) {
    if (typeof v === 'object' && v !== null) style.setProperty(k, v.value, v.priority ?? '');
    else style.setProperty(k, v, '');
  }
  return { type, selectorText, style, cssRules: cssRules ?? [] };
}

test('SheetRewriter：普通规则、伪类、渐变、阴影与 @media/@layer 改写', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const rules = [
    createRuleStub({
      selectorText: '.card',
      declarations: {
        'background-color': '#0d1117',
        color: '#e6edf3',
        'border-color': '#30363d',
        display: 'flex',
        'box-shadow': '0 4px 12px rgba(255, 255, 255, 0.2)',
      },
    }),
    createRuleStub({
      selectorText: '.card:hover::before',
      declarations: {
        background: 'linear-gradient(90deg, #161b22, #21262d)',
        fill: '#ffffff',
        stroke: '#8b949e',
      },
    }),
    createRuleStub({
      conditionText: '(min-width: 768px)',
      cssRules: [
        createRuleStub({
          selectorText: '.wide',
          declarations: { 'background-color': { value: '#121212', priority: 'important' } },
        }),
      ],
    }),
  ];

  const css = rewriteStyleSheetRules(rules, 'light');
  assert.match(css, /\.card\s*\{/);
  assert.doesNotMatch(css, /display:\s*flex/, '非颜色布局属性不得出现在镜像表中');
  assert.match(css, /\.card:hover::before\s*\{/);
  assert.match(css, /linear-gradient\(90deg,\s*rgb\(/);
  assert.match(css, /fill:\s*rgb\(/);
  assert.match(css, /stroke:\s*rgb\(/);
  assert.match(css, /@media\s*\(min-width:\s*768px\)/);
  assert.match(css, /!important/, '源声明带 !important 时须保留');
  assert.match(css, /box-shadow:\s*0 4px 12px rgba\(0, 0, 0,/);
});

test('SheetRewriter：CSS 变量三角色分身与多层 var() 别名链', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const rules = [
    createRuleStub({
      selectorText: ':root',
      declarations: {
        '--surface': '#0d1117',
        '--alias': 'var(--surface)',
      },
    }),
    createRuleStub({
      selectorText: '.box',
      declarations: {
        'background-color': 'var(--alias)',
        color: 'var(--alias)',
        'border-color': 'var(--surface)',
      },
    }),
  ];

  const css = rewriteStyleSheetRules(rules, 'light');
  assert.match(css, /--11ze-bg--surface:\s*rgb\(/);
  assert.match(css, /--11ze-fg--surface:\s*#0d1117|rgb\(13,\s*17,\s*23\)/, '深色前景色在亮模式下保留');
  assert.match(css, /--11ze-bd--surface:\s*rgb\(/);
  assert.match(css, /--11ze-bg--alias:\s*var\(--11ze-bg--surface,\s*var\(--surface\)\)/);
  assert.match(css, /--11ze-fg--alias:\s*var\(--11ze-fg--surface,\s*var\(--surface\)\)/);
  assert.match(css, /background-color:\s*var\(--11ze-bg--alias,\s*var\(--alias\)\)/);
  assert.match(css, /color:\s*var\(--11ze-fg--alias,\s*var\(--alias\)\)/);
  assert.match(css, /border-color:\s*var\(--11ze-bd--surface,\s*var\(--surface\)\)/);
});

test('SheetRewriter：Tailwind/shadcn 裸 HSL/RGB 三元组变量转换', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const rules = [
    createRuleStub({
      selectorText: ':root',
      declarations: {
        '--bg': '222 84% 5%',
        '--rgb': '18 18 18',
      },
    }),
    createRuleStub({
      selectorText: '.tw',
      declarations: {
        'background-color': 'hsl(var(--bg))',
        color: 'rgb(var(--rgb))',
      },
    }),
  ];

  const css = rewriteStyleSheetRules(rules, 'light');
  assert.match(css, /background-color:\s*var\(--11ze-bg--bg\)/);
  assert.match(css, /color:\s*var\(--11ze-fg--rgb\)/);
  assert.match(css, /--11ze-bg--bg:\s*rgb\(/);
});

test('SheetRewriter：规则内强调色/深色背景与白字配对保对比度', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const lightRules = [
    createRuleStub({
      selectorText: '.btn-primary',
      declarations: {
        'background-color': '#238636',
        color: '#ffffff',
      },
    }),
  ];
  const lightCss = rewriteStyleSheetRules(lightRules, 'light');
  assert.match(lightCss, /\.btn-primary\s*\{[^}]*color:\s*#ffffff|rgb\(255,\s*255,\s*255\)/, '强调钮内白字保持白色');

  const darkRules = [
    createRuleStub({
      selectorText: '.navbar',
      declarations: {
        background: '#2c3e50',
        color: '#eeeeee',
      },
    }),
  ];
  const darkCss = rewriteStyleSheetRules(darkRules, 'dark');
  assert.match(darkCss, /\.navbar\s*\{[^}]*background:\s*#2c3e50|rgb\(44,\s*62,\s*80\)/);
  assert.match(darkCss, /\.navbar\s*\{[^}]*color:\s*#eeeeee|rgb\(238,\s*238,\s*238\)/);
});

test('buildBaseCss：原生 color-scheme、选区、焦点环与安全契约', () => {
  const { buildBaseCss } = loadScriptHooks();
  for (const target of ['light', 'dark']) {
    const css = buildBaseCss(target);
    assert.match(css, new RegExp(`color-scheme:\\s*${target}\\s*!important`));
    assert.match(css, /::selection\s*\{/);
    assert.match(css, /\[id='11ze-reverse-color-mode-toggle-button'\]:focus-visible/);
    assert.match(css, /outline-offset:\s*-2px/);
    assert.doesNotMatch(css, /drop-shadow/);
    assert.doesNotMatch(css, /html\s*\{[^}]*filter:/, '不再使用整页反相滤镜');
    assert.doesNotMatch(css, /::-webkit-scrollbar/);
    assert.doesNotMatch(css, /[#.]11ze/);
    assert.doesNotMatch(css, /\[data-theme\]/);
  }
});

test('元数据：不再声明 GM_xmlhttpRequest 与 @connect', () => {
  const header = readUserScriptHeader();
  assert.doesNotMatch(header, /@grant\s+GM_xmlhttpRequest/);
  assert.doesNotMatch(header, /@connect\b/);
  assert.doesNotMatch(sourceText, /\bGM_xmlhttpRequest\b/);
});

test('跨域样式表：cssRules 抛 SecurityError 时走无凭据 fetch 拉取并缓存，失败 URL 不重试，关闭期间回调丢弃', async () => {
  const pending = [];
  const flushMicrotasks = () => new Promise((r) => setImmediate(r));
  const corsSheet = {
    href: 'https://cdn.example.com/theme.css',
    get cssRules() { throw new Error('SecurityError'); },
  };
  const blockedSheet = {
    href: 'https://s3.mangafunb.fun/static/person.css',
    get cssRules() { throw new Error('SecurityError'); },
  };
  const sandbox = loadScriptSandbox({
    styleSheets: [corsSheet, blockedSheet],
    fetchImpl(url) {
      return new Promise((resolve, reject) => {
        pending.push({ url, resolve, reject });
      });
    },
  });
  sandbox.CSSStyleSheet = class {
    replaceSync(text) {
      this.cssRules = text.includes('#121212')
        ? [createRuleStub({ selectorText: '.cdn', declarations: { 'background-color': '#121212' } })]
        : [];
    }
  };
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.__fetchCalls.length, 2);
  assert.equal(sandbox.__fetchCalls[0].url, 'https://cdn.example.com/theme.css');
  assert.equal(sandbox.__fetchCalls[0].opts?.mode, 'cors');
  assert.equal(sandbox.__fetchCalls[0].opts?.credentials, 'omit');

  pending[0].resolve({ ok: true, text: async () => '.cdn { background-color: #121212; }' });
  pending[1].reject(new TypeError('CORS blocked'));
  await flushMicrotasks();

  const mirrors = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]');
  assert.ok(mirrors.length >= 1, 'CORS 允许的外链拉取后应生成镜像 style');
  assert.match(mirrors[0].textContent, /\.cdn\s*\{/);

  // 再次开关：成功 URL 命中内存缓存，失败 URL 不再重复请求
  sandbox.__menuCommands['切换']();
  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.__fetchCalls.length, 2, '已缓存与已失败的 URL 均不得重复 fetch');

  // 关闭后才到达的响应应被丢弃
  const lateSheet = {
    href: 'https://cdn.example.com/late.css',
    get cssRules() { throw new Error('SecurityError'); },
  };
  sandbox.document.styleSheets.push(lateSheet);
  sandbox.__menuCommands['切换']();
  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.__fetchCalls.length, 3);
  sandbox.__menuCommands['切换']();
  pending[2].resolve({ ok: true, text: async () => '.cdn { background-color: #121212; }' });
  await flushMicrotasks();
  assert.equal(sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').length, 0, '关闭后不得残留迟到镜像');
});

test('内联样式覆写与关闭还原：不覆盖关闭前站点刚写入的新值', () => {
  const card = createElementStub('div');
  card.style.setProperty('background-color', '#121212', '');
  card.style.setProperty('color', '#ffffff', 'important');
  const sandbox = loadScriptSandbox({ media: [card] });
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__menuCommands['切换']();

  const newBg = parseRgbOutput(card.style.getPropertyValue('background-color'));
  const newFg = parseRgbOutput(card.style.getPropertyValue('color'));
  assert.ok(relativeLuminance(newBg) > 0.85, '暗内联底应翻亮');
  assert.ok(relativeLuminance(newFg) < 0.2, '亮内联字应翻暗');

  // 模拟站点在关闭前改写 color
  card.style.setProperty('color', 'rgb(0, 100, 200)', '');
  sandbox.__menuCommands['切换']();
  assert.equal(card.style.getPropertyValue('background-color'), '#121212', '未改动的属性还原原值');
  assert.equal(card.style.getPropertyValue('color'), 'rgb(0, 100, 200)', '站点新写入的值不得被覆盖');
});

test('计算样式兜底：错误极性背景改色，强调色背景保色并维持浅字对比度', () => {
  const leaked = createElementStub('div');
  leaked.__backgroundColor = 'rgb(16, 18, 22)';
  leaked.__color = 'rgb(230, 237, 243)';
  const accentBtn = createElementStub('button');
  accentBtn.__backgroundColor = 'rgb(35, 134, 54)';
  accentBtn.__color = 'rgb(255, 255, 255)';

  const sandbox = loadScriptSandbox({ media: [leaked, accentBtn] });
  sandbox.document.body.__backgroundColor = 'rgb(16, 18, 22)';
  sandbox.__menuCommands['切换']();

  assert.equal(leaked.getAttribute('data-11ze-fallback-bg'), '', '漏网深底应走兜底标记');
  assert.ok(relativeLuminance(parseRgbOutput(leaked.style.getPropertyValue('background-color'))) > 0.85);
  assert.equal(accentBtn.getAttribute('data-11ze-fallback-bg'), null, '强调绿钮保色不兜底');
  assert.equal(accentBtn.style.getPropertyValue('background-color'), '', '强调绿钮不改写背景');

  sandbox.__menuCommands['切换']();
  assert.equal(leaked.getAttribute('data-11ze-fallback-bg'), null);
  assert.equal(leaked.style.getPropertyValue('background-color'), '');
});

test('双向单色图标极性反转：暗转亮只反白图标，亮转暗只反黑图标，彩色与照片零滤镜', () => {
  const encodeBase64Svg = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  const makePixels = (rgba) => {
    const data = new Uint8ClampedArray(32 * 32 * 4);
    for (let i = 0; i < 100; i++) {
      data.set(rgba, i * 4);
    }
    return data;
  };
  const makeImg = (src, pixels) => {
    const img = createElementStub('img');
    img.src = src;
    img.naturalWidth = 32;
    img.naturalHeight = 32;
    img.complete = true;
    img.__pixels = pixels;
    return img;
  };

  // 暗转亮场景：浅色单色反黑，深色单色与彩色不动
  const whiteSvg = createElementStub('svg');
  whiteSvg.__fill = 'rgb(255, 255, 255)';
  const blackSvg = createElementStub('svg');
  blackSvg.__fill = 'rgb(0, 0, 0)';
  const colorSvg = createElementStub('svg');
  colorSvg.__fill = 'rgb(66, 134, 96)';
  const whitePng = makeImg('data:image/png;base64,w', makePixels([255, 255, 255, 255]));
  const blackPng = makeImg('data:image/png;base64,b', makePixels([0, 0, 0, 255]));
  const blackDataSvg = makeImg(encodeBase64Svg('<svg><path fill="currentColor" d="M0 0"/></svg>'), null);

  const darkSite = loadScriptSandbox({ media: [whiteSvg, blackSvg, colorSvg, whitePng, blackPng, blackDataSvg] });
  darkSite.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  darkSite.__menuCommands['切换']();
  assert.equal(whiteSvg.getAttribute('data-11ze-monochrome-invert'), '');
  assert.equal(whitePng.getAttribute('data-11ze-monochrome-invert'), '');
  assert.equal(blackSvg.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(blackPng.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(blackDataSvg.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(colorSvg.getAttribute('data-11ze-monochrome-invert'), null);

  // 亮转暗场景：深色单色（含 currentColor img）反白，浅色单色与彩色不动
  const wSvg2 = createElementStub('svg');
  wSvg2.__fill = 'rgb(255, 255, 255)';
  const bSvg2 = createElementStub('svg');
  bSvg2.__fill = 'rgb(0, 0, 0)';
  const bPng2 = makeImg('data:image/png;base64,b2', makePixels([0, 0, 0, 255]));
  const bDataSvg2 = makeImg(encodeBase64Svg('<svg><path fill="currentColor" d="M0 0"/></svg>'), null);
  const wPng2 = makeImg('data:image/png;base64,w2', makePixels([255, 255, 255, 255]));

  const lightSite = loadScriptSandbox({ media: [wSvg2, bSvg2, bPng2, bDataSvg2, wPng2] });
  lightSite.document.body.__backgroundColor = 'rgb(245, 245, 245)';
  lightSite.__menuCommands['切换']();
  assert.equal(bSvg2.getAttribute('data-11ze-monochrome-invert'), '');
  assert.equal(bPng2.getAttribute('data-11ze-monochrome-invert'), '');
  assert.equal(bDataSvg2.getAttribute('data-11ze-monochrome-invert'), '');
  assert.equal(wSvg2.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(wPng2.getAttribute('data-11ze-monochrome-invert'), null);

  lightSite.__menuCommands['切换']();
  assert.equal(bSvg2.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(bPng2.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(bDataSvg2.getAttribute('data-11ze-monochrome-invert'), null);
});

test('方向缓存防闪与关闭零残留：document-start 按缓存注入，DOMContentLoaded 纠偏', () => {
  const { STORAGE_KEY, LAST_TARGET_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true', [LAST_TARGET_KEY]: 'light' });
  const sandbox = loadScriptSandbox({ storage, readyState: 'loading' });

  assert.match(sandbox.__styleCalls[0], /color-scheme:\s*light\s*!important/, '首屏按缓存先注入亮向基础表');
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__domListeners.get('DOMContentLoaded')();
  assert.match(sandbox.__styleElements[0].textContent, /color-scheme:\s*dark\s*!important/, '就绪后纠偏为暗向');
  assert.equal(storage.store[LAST_TARGET_KEY], 'dark', '更新缓存方向');

  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').length, 0);
  assert.equal(sandbox.__styleElements[0].isConnected, false);
  assert.equal(sandbox.__observers[0].disconnected, true);
});

test('展示页只保留单页，并运行当前脚本快照', () => {
  const previewPath = path.join(currentDir, '../site/color-mode-switch/index.html');
  const preview = fs.readFileSync(previewPath, 'utf8');
  const snapshot = preview.match(/<script id="script-source" type="application\/json">([^]*?)<\/script>/);
  assert.ok(snapshot, 'index.html 应运行实际脚本');
  assert.equal(JSON.parse(snapshot[1]), sourceText, '脚本变更后必须同步设计稿');
  const drafts = fs.readdirSync(path.dirname(previewPath)).filter((name) => /\.(html|jsx)$/.test(name));
  assert.deepEqual(drafts, ['index.html'], '展示入口只留一份页面，不保留旧稿与对照页');
});

test('样式收编：源码不再含内联 cssText 与 innerHTML 拼串', () => {
  assert.doesNotMatch(sourceText, /\.cssText\b/);
  assert.doesNotMatch(sourceText, /\binnerHTML\b/);
});

test('SheetRewriter：Chromium pending-substitution 简写 background: var(--x) 仍被改写', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const pendingStyle = createStyleDeclarationStub();
  // 模拟 Chromium 解析 `background: var(--bg)` 后：length 仅列展开的 longhand（值皆空），getPropertyValue('background') 返回原简写
  const origGetVal = pendingStyle.getPropertyValue;
  const pendingRule = {
    type: 1,
    selectorText: 'body',
    style: new Proxy(pendingStyle, {
      get(target, prop) {
        if (prop === 'length') return 1;
        if (prop === '0') return 'background-color';
        if (prop === 'getPropertyValue') {
          return (name) => (name === 'background' ? 'var(--bg)' : origGetVal(name));
        }
        return target[prop];
      },
    }),
  };
  const css = rewriteStyleSheetRules([pendingRule], 'light');
  assert.match(css, /background:\s*var\(--11ze-bg--bg,\s*var\(--bg\)\)/, '简写 var() 声明必须被改写');
});

test('双向单色 SVG：根 svg 默认黑色 fill 不稀释子图形白色平均亮度', () => {
  const whiteSvg = createElementStub('svg');
  whiteSvg.__fill = 'rgb(0, 0, 0)';
  const path = createElementStub('path');
  path.__fill = 'rgb(255, 255, 255)';
  whiteSvg.appendChild(path);

  const darkSite = loadScriptSandbox({ media: [whiteSvg] });
  darkSite.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  darkSite.__menuCommands['切换']();
  assert.equal(whiteSvg.getAttribute('data-11ze-monochrome-invert'), '', '白色子路径 SVG 应判为浅色单色并反转变黑');
});

test('计算样式兜底：覆盖 document.body 本身的漏网背景色', () => {
  const sandbox = loadScriptSandbox();
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.document.body.getAttribute('data-11ze-fallback-bg'), '');
  assert.ok(relativeLuminance(parseRgbOutput(sandbox.document.body.style.getPropertyValue('background-color'))) > 0.85);
});

test('SheetRewriter：递归改写 @import 规则（含 media 条件与跨域回调）', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const corsHits = [];
  const rules = [
    {
      type: 3,
      href: 'shared.css',
      media: { mediaText: '' },
      styleSheet: {
        cssRules: [
          createRuleStub({ selectorText: ':root', declarations: { '--color-text': 'rgb(83, 161, 179)' } }),
        ],
      },
    },
    {
      type: 3,
      href: 'screen.css',
      media: { mediaText: 'screen' },
      styleSheet: {
        cssRules: [
          createRuleStub({ selectorText: 'p', declarations: { color: '#e96c4c' } }),
        ],
      },
    },
    {
      type: 3,
      href: 'https://cdn.example.com/imported.css',
      media: { mediaText: '' },
      styleSheet: {
        href: 'https://cdn.example.com/imported.css',
        get cssRules() { throw new Error('SecurityError'); },
      },
    },
  ];
  const css = rewriteStyleSheetRules(rules, 'light', (href) => corsHits.push(href));
  assert.match(css, /--11ze-fg--color-text:\s*rgb\(/);
  assert.match(css, /@media\s+screen\s*\{\s*p\s*\{/);
  assert.deepEqual(corsHits, ['https://cdn.example.com/imported.css']);
});

test('计算样式兜底（暗转亮）：中浅青蓝前景色压暗至白底对比度 >= 4.5', () => {
  const textEl = createElementStub('p');
  textEl.__backgroundColor = 'rgb(242, 246, 249)';
  textEl.__color = 'rgb(83, 161, 179)';
  const sandbox = loadScriptSandbox({ media: [textEl] });
  sandbox.document.body.__backgroundColor = 'rgb(20, 30, 36)';
  sandbox.__menuCommands['切换']();
  assert.equal(textEl.getAttribute('data-11ze-fallback-fg'), '');
  const nextFg = parseRgbOutput(textEl.style.getPropertyValue('color')).slice(0, 3);
  assert.ok(contrastRatio(nextFg, [242, 246, 249]) >= 4.5, `压暗后对比度应 >= 4.5，实际 ${contrastRatio(nextFg, [242, 246, 249])}`);
});

test('SheetRewriter：scrollbar-color 双向改写（滑块走 fg，轨道走 bg，transparent 保持）', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const darkCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.custom-scrollbar',
      declarations: { 'scrollbar-color': 'var(--palette-black-alpha-20, rgba(0, 0, 0, .2)) transparent' },
    }),
    createRuleStub({
      selectorText: '.custom-scrollbar.scroll-auto-hide',
      declarations: { 'scrollbar-color': 'transparent transparent' },
    }),
  ], 'dark');
  assert.match(darkCss, /\.custom-scrollbar\s*\{[^}]*scrollbar-color:\s*var\(--11ze-fg--palette-black-alpha-20,\s*var\(--palette-black-alpha-20,\s*rgba\(/);
  const darkFallback = darkCss.match(/--11ze-fg--palette-black-alpha-20,\s*var\(--palette-black-alpha-20,\s*(rgba\([^)]+\))/);
  assert.ok(darkFallback, '滑块回退色应被重写为 rgba');
  const darkThumb = parseRgbOutput(darkFallback[1]);
  assert.ok(relativeLuminance(darkThumb.slice(0, 3)) > 0.5, `暗模式滑块回退色应提亮：${darkFallback[1]}`);
  assert.ok(Math.abs(darkThumb[3] - 0.2) < 0.01);
  assert.match(darkCss, /transparent;/, '轨道 transparent 应保留');
  assert.doesNotMatch(darkCss, /scroll-auto-hide/, 'transparent transparent 无需输出镜像');

  const lightCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.dark-scroll',
      declarations: { 'scrollbar-color': 'rgba(255, 255, 255, 0.2) #121212' },
    }),
  ], 'light');
  const lightMatch = lightCss.match(/scrollbar-color:\s*(rgba\([^)]+\))\s+(rgb\([^)]+\)|#[0-9a-f]{6})/i);
  assert.ok(lightMatch, `亮模式 scrollbar-color 应被改写：${lightCss}`);
  assert.ok(relativeLuminance(parseRgbOutput(lightMatch[1]).slice(0, 3)) < 0.3, '亮模式滑块应变暗');
  assert.ok(relativeLuminance(parseRgbOutput(lightMatch[2]).slice(0, 3)) > 0.85, '亮模式轨道应变亮');
});

test('SheetRewriter：::-webkit-scrollbar-thumb 与 .slider 按 fg 角色改写背景，轨道仍走 bg', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const darkCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.custom-scrollbar::-webkit-scrollbar-thumb',
      declarations: { 'background-color': 'rgba(0, 0, 0, 0.25)' },
    }),
    createRuleStub({
      selectorText: '.monaco-scrollable-element .slider',
      declarations: { background: 'rgba(50, 50, 50, 0.4)' },
    }),
    createRuleStub({
      selectorText: '.custom-scrollbar::-webkit-scrollbar-track',
      declarations: { 'background-color': '#1a1a1a' },
    }),
  ], 'dark');
  const thumbMatch = darkCss.match(/::-webkit-scrollbar-thumb\s*\{[^}]*background-color:\s*(rgba\([^)]+\))/);
  assert.ok(thumbMatch, darkCss);
  assert.ok(relativeLuminance(parseRgbOutput(thumbMatch[1]).slice(0, 3)) > 0.5, '暗模式 webkit 滑块应提亮');
  const sliderMatch = darkCss.match(/\.slider\s*\{[^}]*background:\s*(rgba\([^)]+\))/);
  assert.ok(sliderMatch, darkCss);
  assert.ok(relativeLuminance(parseRgbOutput(sliderMatch[1]).slice(0, 3)) > 0.4, '暗模式 Monaco slider 应提亮');
  const darkTrack = darkCss.match(/::-webkit-scrollbar-track\s*\{[^}]*background-color:\s*(rgb\([^)]+\)|#[0-9a-f]{6})/i);
  if (darkTrack) {
    assert.ok(relativeLuminance(parseRgbOutput(darkTrack[1]).slice(0, 3)) < 0.05, '暗模式原本深色的轨道按 bg 保暗');
  }

  const lightCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.custom-scrollbar::-webkit-scrollbar-thumb',
      declarations: { 'background-color': 'rgba(255, 255, 255, 0.35)' },
    }),
    createRuleStub({
      selectorText: '.custom-scrollbar::-webkit-scrollbar-track',
      declarations: { 'background-color': '#121212' },
    }),
  ], 'light');
  const lightThumb = lightCss.match(/::-webkit-scrollbar-thumb\s*\{[^}]*background-color:\s*(rgba\([^)]+\))/);
  assert.ok(lightThumb, lightCss);
  assert.ok(relativeLuminance(parseRgbOutput(lightThumb[1]).slice(0, 3)) < 0.3, '亮模式滑块应变暗');
  const lightTrack = lightCss.match(/::-webkit-scrollbar-track\s*\{[^}]*background-color:\s*(rgb\([^)]+\))/);
  assert.ok(lightTrack, lightCss);
  assert.ok(relativeLuminance(parseRgbOutput(lightTrack[1]).slice(0, 3)) > 0.85, '亮模式轨道应变亮');
});

test('SheetRewriter：rgba(var(--name, r, g, b), a) 展开为合法 var(--11ze-...) 与 color-mix，禁止嵌套 rgba(var(--11ze-', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const css = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.bolt-card',
      declarations: {
        'border-top-color': 'rgba(var(--palette-neutral-8, 234, 234, 234), 1)',
        'background-color': 'rgba(var(--palette-neutral-80, 51, 51, 51), .95)',
        color: 'rgba(var(--palette-neutral-0, 255, 255, 255), 1)',
      },
    }),
  ], 'dark');
  assert.doesNotMatch(css, /rgba\(\s*var\(--11ze-/, `不应产出无效嵌套 rgba(var(--11ze-：${css}`);
  assert.match(css, /border-top-color:\s*var\(--11ze-bd--palette-neutral-8,\s*rgb\(/);
  assert.match(css, /background-color:\s*color-mix\(in srgb,\s*var\(--11ze-bg--palette-neutral-80,\s*rgb\([^)]+\)\)\s*95%,\s*transparent\)/);
  assert.match(css, /color:\s*var\(--11ze-fg--palette-neutral-0,\s*rgb\(/);
});

test('防振荡：DOMContentLoaded 判向临时禁用自身样式，且 loading 阶段不提前启动 MutationObserver', () => {
  const { STORAGE_KEY, LAST_TARGET_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true', [LAST_TARGET_KEY]: 'dark' });

  for (let round = 1; round <= 2; round++) {
    const sandbox = loadScriptSandbox({ storage, readyState: 'loading' });
    assert.equal(sandbox.__observers.length, 0, `第 ${round} 次加载态不得提前启动 MutationObserver`);
    const baseStyle = sandbox.__styleElements[0];
    assert.match(baseStyle.textContent, /color-scheme:\s*dark\s*!important/);

    const origGetComputedStyle = sandbox.getComputedStyle;
    sandbox.getComputedStyle = (element) => {
      if (element === sandbox.document.documentElement || element === sandbox.document.body) {
        const active = !baseStyle.disabled && !baseStyle.sheet?.disabled;
        return {
          ...origGetComputedStyle(element),
          backgroundColor: active ? 'rgb(16, 16, 16)' : 'rgb(255, 255, 255)',
        };
      }
      return origGetComputedStyle(element);
    };

    sandbox.__domListeners.get('DOMContentLoaded')();
    assert.match(baseStyle.textContent, /color-scheme:\s*dark\s*!important/, `第 ${round} 次判向不得被自身暗底污染翻成 light`);
    assert.equal(storage.store[LAST_TARGET_KEY], 'dark', `第 ${round} 次缓存方向应保持 dark`);
    assert.equal(sandbox.__observers.length, 1, `第 ${round} 次就绪后才启动 MutationObserver`);
  }
});

test('延迟样式表：DOMContentLoaded 时 html/body 全透明，window.load 后按真实暗底纠偏为 light', () => {
  const { STORAGE_KEY, LAST_TARGET_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true', [LAST_TARGET_KEY]: 'dark' });
  const sandbox = loadScriptSandbox({ storage, readyState: 'loading' });
  sandbox.document.documentElement.__backgroundColor = 'rgba(0, 0, 0, 0)';
  sandbox.document.body.__backgroundColor = 'rgba(0, 0, 0, 0)';

  sandbox.__domListeners.get('DOMContentLoaded')();
  assert.match(sandbox.__styleElements[0].textContent, /color-scheme:\s*dark\s*!important/);
  assert.ok(sandbox.__windowListeners.has('load'), '全透明时应注册 window load 复检');

  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.document.readyState = 'complete';
  sandbox.__windowListeners.get('load')();
  assert.match(sandbox.__styleElements[0].textContent, /color-scheme:\s*light\s*!important/);
  assert.equal(storage.store[LAST_TARGET_KEY], 'light');
});

test('ColorEngine 增强对比度：双向正文、次要字与边框满足更清晰下限', () => {
  const { transformColor } = loadScriptHooks();

  const lightCanvas = transformColor(hexToRgb('#0d1117'), 1, 'bg', 'light').slice(0, 3);
  const lightText = transformColor(hexToRgb('#e6edf3'), 1, 'fg', 'light').slice(0, 3);
  const lightMuted = transformColor(hexToRgb('#8b949e'), 1, 'fg', 'light').slice(0, 3);
  const lightBorder = transformColor(hexToRgb('#30363d'), 1, 'bd', 'light').slice(0, 3);
  assert.ok(contrastRatio(lightText, lightCanvas) >= 16.5, `暗转亮主正文对比度应 >= 16.5，实际 ${contrastRatio(lightText, lightCanvas)}`);
  assert.ok(contrastRatio(lightMuted, lightCanvas) >= 7.0, `暗转亮次要字对比度应 >= 7.0，实际 ${contrastRatio(lightMuted, lightCanvas)}`);
  assert.ok(contrastRatio(lightBorder, lightCanvas) >= 1.8, `暗转亮边框对比度应 >= 1.8，实际 ${contrastRatio(lightBorder, lightCanvas)}`);
  assert.ok(relativeLuminance(lightBorder) > 0.45);

  const darkCanvas = transformColor(hexToRgb('#ffffff'), 1, 'bg', 'dark').slice(0, 3);
  const darkText = transformColor(hexToRgb('#1f2328'), 1, 'fg', 'dark').slice(0, 3);
  const darkBlack = transformColor(hexToRgb('#000000'), 1, 'fg', 'dark').slice(0, 3);
  const darkBorder = transformColor(hexToRgb('#d0d7de'), 1, 'bd', 'dark').slice(0, 3);
  assert.ok(contrastRatio(darkText, darkCanvas) >= 14.5, `亮转暗正文对比度应 >= 14.5，实际 ${contrastRatio(darkText, darkCanvas)}`);
  assert.ok(contrastRatio(darkBlack, darkCanvas) >= 16.0, `亮转暗纯黑字对比度应 >= 16.0，实际 ${contrastRatio(darkBlack, darkCanvas)}`);
  assert.ok(contrastRatio(darkBorder, darkCanvas) >= 1.7, `亮转暗边框对比度应 >= 1.7，实际 ${contrastRatio(darkBorder, darkCanvas)}`);
});

test('增强计算样式兜底：可见边框、outline 与 scrollbar-color 按极性纠偏，关闭零残留', () => {
  const card = createElementStub('div');
  card.__backgroundColor = 'rgb(255, 255, 255)';
  card.__borderTopStyle = 'solid';
  card.__borderTopWidth = '1px';
  card.__borderTopColor = 'rgb(220, 224, 228)';
  card.__borderRightStyle = 'none';
  card.__borderRightWidth = '0px';
  card.__borderRightColor = 'rgb(220, 224, 228)';
  card.__outlineStyle = 'solid';
  card.__outlineWidth = '1px';
  card.__outlineColor = 'rgb(220, 224, 228)';
  card.__scrollbarColor = 'rgba(0, 0, 0, 0.2) rgba(0, 0, 0, 0)';

  const sandbox = loadScriptSandbox({ media: [card] });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();

  assert.equal(card.getAttribute('data-11ze-fallback-bd'), '');
  const nextTopBd = parseRgbOutput(card.style.getPropertyValue('border-top-color')).slice(0, 3);
  assert.ok(relativeLuminance(nextTopBd) < 0.2, `亮转暗可见上边框应压暗：${nextTopBd}`);
  assert.equal(card.style.getPropertyValue('border-right-color'), '', '不可见右边框不得写入内联样式');
  const nextOutline = parseRgbOutput(card.style.getPropertyValue('outline-color')).slice(0, 3);
  assert.ok(relativeLuminance(nextOutline) < 0.2, `亮转暗可见 outline 应压暗：${nextOutline}`);
  const nextScroll = card.style.getPropertyValue('scrollbar-color');
  const thumbMatch = nextScroll.match(/^(rgba\([^)]+\))/i);
  assert.ok(thumbMatch, `暗模式 scrollbar-color 滑块应提亮：${nextScroll}`);
  assert.ok(relativeLuminance(parseRgbOutput(thumbMatch[1]).slice(0, 3)) > 0.5);

  sandbox.__menuCommands['切换']();
  assert.equal(card.getAttribute('data-11ze-fallback-bd'), null);
  assert.equal(card.style.getPropertyValue('border-top-color'), '');
  assert.equal(card.style.getPropertyValue('outline-color'), '');
  assert.equal(card.style.getPropertyValue('scrollbar-color'), '');
});

test('SheetRewriter：var() 改写保留原变量回退链，未定义分身时不让属性失效', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const css = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.dynamic-widget',
      declarations: {
        color: 'var(--color, #ffffff)',
        'text-shadow': 'var(--textShadow)',
        'background-image': 'var(--tailImage-url)',
        border: 'var(--bw) solid var(--bc)',
      },
    }),
  ], 'dark');
  assert.match(css, /color:\s*var\(--11ze-fg--color,\s*var\(--color,\s*rgb\(255,\s*255,\s*255\)\)\)/);
  assert.match(css, /text-shadow:\s*var\(--11ze-bd--textShadow,\s*var\(--textShadow\)\)/);
  assert.match(css, /background-image:\s*var\(--11ze-bg--tailImage-url,\s*var\(--tailImage-url\)\)/);
  assert.match(css, /border:\s*var\(--11ze-bd--bw,\s*var\(--bw\)\)\s+solid\s+var\(--11ze-bd--bc,\s*var\(--bc\)\)/);
});

test('SheetRewriter：视频浮层弹幕规则免改写，右侧聊天栏弹幕仍正常改写', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const rules = [
    createRuleStub({ selectorText: '.bili-danmaku-x-dm', declarations: { color: 'var(--color, #ffffff)', 'text-shadow': 'var(--textShadow)' } }),
    createRuleStub({ selectorText: '.bili-danmaku-x-like::before', declarations: { 'background-color': 'rgba(255, 255, 255, 0.5)', border: '1px solid #fff' } }),
    createRuleStub({ selectorText: '.bili-danmaku-x-dm-back-tail-image', declarations: { 'background-image': 'var(--tailImage-url)' } }),
    createRuleStub({ selectorText: '.bpx-player-dm-item', declarations: { color: '#ffffff' } }),
    createRuleStub({ selectorText: '.chat-history-panel .chat-item.danmaku-item', declarations: { color: '#333333' } }),
  ];
  for (const target of ['dark', 'light']) {
    const css = rewriteStyleSheetRules(rules, target);
    assert.doesNotMatch(css, /\.bili-danmaku-x-/, `${target} 模式下不得改写播放器弹幕规则`);
    assert.doesNotMatch(css, /\.bpx-player-dm-item/, `${target} 模式下不得改写 bpx 弹幕规则`);
    assert.match(css, /\.chat-history-panel \.chat-item\.danmaku-item\s*\{/, `${target} 模式下聊天栏消息仍需改写`);
  }
});

test('DomPatcher 与 MutationObserver：跳过视频浮层弹幕容器及其高频更新', () => {
  const playerOverlay = createElementStub('div');
  playerOverlay.setAttribute('class', 'web-player-danmaku');
  const container = createElementStub('div');
  container.setAttribute('class', 'danmaku-item-container');
  const dm = createElementStub('div');
  dm.setAttribute('class', 'bili-danmaku-x-dm');
  dm.__backgroundColor = 'rgb(255, 255, 255)';
  dm.__color = 'rgb(0, 0, 0)';
  dm.style.setProperty('color', 'rgb(0, 0, 0)', '');
  container.appendChild(dm);
  playerOverlay.appendChild(container);

  const scheduled = [];
  const sandbox = loadScriptSandbox({ media: [playerOverlay], autoFlushFrames: false });
  sandbox.requestAnimationFrame = (cb) => {
    scheduled.push(cb);
    return scheduled.length;
  };
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();

  assert.equal(dm.getAttribute('data-11ze-fallback-bg'), null, '浮层弹幕不得打 bg 兜底');
  assert.equal(dm.getAttribute('data-11ze-fallback-fg'), null, '浮层弹幕不得打 fg 兜底');
  assert.equal(dm.style.getPropertyValue('color'), 'rgb(0, 0, 0)', '浮层弹幕内联颜色不得被改写');

  const observer = sandbox.__observers[0];
  scheduled.length = 0;
  observer.callback([{ type: 'childList', target: container, addedNodes: [dm], removedNodes: [] }]);
  assert.equal(scheduled.length, 0, '视频浮层弹幕容器内的高频 DOM 变动不得调度重扫');
});

test('样式表缓存与失效：新增 style 不重解析未变样式表，规则数变化或 characterData 会重新改写', () => {
  let walk1 = 0;
  let walk2 = 0;
  let walk3 = 0;
  const wrapRule = (rule, onWalk) => {
    const sel = rule.selectorText;
    return Object.defineProperty({ ...rule }, 'selectorText', { get: () => { onWalk(); return sel; }, enumerable: true });
  };
  const rules1 = [wrapRule(createRuleStub({ selectorText: '.a', declarations: { 'background-color': '#121212' } }), () => { walk1++; })];
  const rules2 = [wrapRule(createRuleStub({ selectorText: '.b', declarations: { 'background-color': '#181818' } }), () => { walk2++; })];
  const rules3 = [wrapRule(createRuleStub({ selectorText: '.c', declarations: { 'background-color': '#202020' } }), () => { walk3++; })];
  const sheet1 = { get cssRules() { return rules1; } };
  const sheet2 = { get cssRules() { return rules2; } };
  const styleEl3 = createElementStub('style');
  const sheet3 = { ownerNode: styleEl3, get cssRules() { return rules3; } };
  styleEl3.sheet = sheet3;

  const sandbox = loadScriptSandbox({ styleSheets: [sheet1, sheet2] });
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__menuCommands['切换']();
  const prevWalk1 = walk1;
  const prevWalk2 = walk2;
  assert.ok(prevWalk1 > 0 && prevWalk2 > 0);

  // 动态新增第 3 张表
  sandbox.document.head.appendChild(styleEl3);
  sandbox.document.styleSheets.push(sheet3);
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.head, addedNodes: [styleEl3], removedNodes: [] }]);
  assert.equal(sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').length, 3);
  assert.ok(walk3 > 0, '新增表应解析一次');
  assert.equal(walk1, prevWalk1, '未变样式表 1 应命中缓存不重遍历规则');
  assert.equal(walk2, prevWalk2, '未变样式表 2 应命中缓存不重遍历规则');

  // 改写 sheet1 的规则数：应重新改写 sheet1，而 sheet2 仍命中缓存
  rules1.push(createRuleStub({ selectorText: '.a2', declarations: { color: '#ffffff' } }));
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.head, addedNodes: [createElementStub('style')], removedNodes: [] }]);
  const mirror1 = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]')[0];
  assert.match(mirror1.textContent, /\.a2\s*\{/, '规则数变化后必须失效并重新改写');
  assert.equal(walk2, prevWalk2, '未变样式表 2 仍命中缓存');

  // characterData 更新 styleEl3 文本应触发重解析
  const prevWalk3 = walk3;
  const textNode = { nodeType: 3, parentElement: styleEl3 };
  sandbox.__observers[0].callback([{ type: 'characterData', target: textNode }]);
  assert.ok(walk3 > prevWalk3, 'characterData 变更应使对应样式表缓存失效');
});

test('增量 DOM 扫描与脱离节点清理：新增节点只扫新增子树，不重扫无关兄弟', () => {
  const existing = createElementStub('div');
  existing.setAttribute('class', 'existing');
  existing.__backgroundColor = 'rgb(20, 20, 20)';
  const added = createElementStub('div');
  added.setAttribute('class', 'added');
  added.__backgroundColor = 'rgb(24, 24, 24)';
  const addedChild = createElementStub('span');
  addedChild.__color = 'rgb(240, 240, 240)';
  added.appendChild(addedChild);

  const sandbox = loadScriptSandbox({ media: [existing] });
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__menuCommands['切换']();

  const touched = new Set();
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    touched.add(el);
    return origCs(el);
  };

  sandbox.document.body.appendChild(added);
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [added], removedNodes: [] }]);
  assert.ok(touched.has(added), '新增节点应被扫描');
  assert.ok(touched.has(addedChild), '新增子树子节点应被扫描');
  assert.equal(touched.has(existing), false, '无关既有兄弟节点不应被重扫');

  added.remove();
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [], removedNodes: [added] }]);
  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').length, 0);
});

test('Open Shadow DOM 支持与关闭零残留：镜像 shadow 样式表、反色内部 SVG 并断开观察器', () => {
  const host = createElementStub('custom-card');
  const shadowCardStyle = createElementStub('style');
  const shadowSheet = {
    ownerNode: shadowCardStyle,
    cssRules: [createRuleStub({ selectorText: '.shadow-card', declarations: { 'background-color': '#111111', color: '#eeeeee' } })],
  };
  shadowCardStyle.sheet = shadowSheet;
  const shadowSvg = createElementStub('svg');
  shadowSvg.__fill = 'rgb(255, 255, 255)';

  const shadowRoot = {
    nodeType: 11,
    host,
    children: [],
    styleSheets: [shadowSheet],
    adoptedStyleSheets: [],
    appendChild(child) {
      if (child.parentNode) child.remove();
      this.children.push(child);
      child.parentNode = this;
      child.parentElement = null;
      child.isConnected = true;
    },
    querySelectorAll(selector) {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector),
      ]);
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; },
  };
  shadowRoot.appendChild(shadowCardStyle);
  shadowRoot.appendChild(shadowSvg);
  host.shadowRoot = shadowRoot;

  const sandbox = loadScriptSandbox({ media: [host] });
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__menuCommands['切换']();

  const shadowMirrors = shadowRoot.querySelectorAll('style[data-11ze-mirror]');
  const shadowCss = shadowMirrors.map((s) => s.textContent).join('\n');
  assert.ok(shadowMirrors.length >= 2, 'ShadowRoot 内应生成业务镜像样式表与反色基础规则表');
  assert.match(shadowCss, /\.shadow-card\s*\{/);
  assert.match(shadowCss, /\[data-11ze-monochrome-invert\]\s*\{[^}]*filter:\s*invert\(1\)/, 'ShadowRoot 内须注入单色反色基础规则');
  assert.equal(shadowSvg.getAttribute('data-11ze-monochrome-invert'), '', 'ShadowRoot 内白色单色 SVG 应反转');
  assert.equal(sandbox.__observers.length, 2, '应为 ShadowRoot 创建独立 MutationObserver');

  sandbox.__menuCommands['切换']();
  assert.equal(shadowRoot.querySelectorAll('style[data-11ze-mirror]').length, 0, '关闭后应移除 ShadowRoot 镜像');
  assert.equal(shadowSvg.getAttribute('data-11ze-monochrome-invert'), null, '关闭后应清除 ShadowRoot 单色标记');
  assert.equal(sandbox.__observers[1].disconnected, true, '关闭后应断开 ShadowRoot 观察器');
});

test('SPA 替换 body 后悬浮按钮自动保活，且源码不含死常量 MEDIA_SELECTOR', () => {
  assert.doesNotMatch(sourceText, /\bMEDIA_SELECTOR\b/, '未使用的死常量应移除');
  const sandbox = loadScriptSandbox();
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__menuCommands['切换']();
  const oldBody = sandbox.document.body;
  const oldContainer = oldBody.children.find((c) => c.id === '11ze-reverse-color-mode-toggle-container');
  assert.ok(oldContainer, '首次开启应挂载按钮');

  // 模拟 Turbo 整块替换 body
  const newBody = createElementStub('body');
  newBody.__backgroundColor = 'rgb(18, 18, 18)';
  oldBody.remove();
  for (const child of oldContainer.querySelectorAll('*')) child.isConnected = false;
  oldContainer.isConnected = false;
  sandbox.document.documentElement.appendChild(newBody);
  sandbox.document.body = newBody;

  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.documentElement, addedNodes: [newBody], removedNodes: [oldBody] }]);
  const { button } = getToggleButton(sandbox);
  assert.ok(button, '新 body 中应重新挂载悬浮按钮');
  assert.equal(button.style.opacity, '1');
  assert.equal(button.style.visibility, 'visible');
  assert.equal(button.style.pointerEvents, 'auto');
});

test('CSS background-image 单色 SVG 图标反转：支持 data URI 与 .svg URL 缓存，跳过彩色与双色徽章', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const encodeSvg = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;

  const paypal = createElementStub('span');
  paypal.setAttribute('class', 'paypal');
  paypal.__rect = { width: 51, height: 16 };
  paypal.__backgroundImage = 'url("https://darkreader.org/images/paypal-logo-white.svg")';

  const paypal2 = createElementStub('span');
  paypal2.setAttribute('class', 'paypal-2');
  paypal2.__rect = { width: 51, height: 16 };
  paypal2.__backgroundImage = 'url("https://darkreader.org/images/paypal-logo-white.svg")';

  const dataWhite = createElementStub('span');
  dataWhite.__rect = { width: 40, height: 16 };
  dataWhite.__backgroundImage = `url("${encodeSvg('<svg><path fill="white" d="M0 0h10v10"/></svg>')}")`;

  const colorLogo = createElementStub('span');
  colorLogo.__rect = { width: 24, height: 24 };
  colorLogo.__backgroundImage = `url("${encodeSvg('<svg><path fill="#eb001b" d="M0 0h10v10"/></svg>')}")`;

  const twoToneBadge = createElementStub('span');
  twoToneBadge.__rect = { width: 120, height: 40 };
  twoToneBadge.__backgroundImage = `url("${encodeSvg('<svg><rect fill="#000"/><path fill="#fff"/></svg>')}")`;

  const sandbox = loadScriptSandbox({
    media: [paypal, paypal2, dataWhite, colorLogo, twoToneBadge],
    fetchImpl: async (url) => {
      if (url.includes('paypal-logo-white.svg')) {
        return { ok: true, text: async () => '<svg><path fill="white" d="M0 0h10v10"/></svg>' };
      }
      return { ok: false, text: async () => '' };
    },
  });
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__menuCommands['切换']();
  await flush();
  await flush();
  sandbox.__flushFrames();

  assert.equal(dataWhite.getAttribute('data-11ze-monochrome-invert'), '', '白色 data URI SVG 背景图标应同步反转');
  assert.equal(paypal.getAttribute('data-11ze-monochrome-invert'), '', '白色 .svg 背景图标拉取后应反转');
  assert.equal(paypal2.getAttribute('data-11ze-monochrome-invert'), '', '同 URL 第二处图标应命中缓存并反转');
  assert.equal(sandbox.__fetchCalls.length, 1, '相同 .svg URL 应只 fetch 一次');
  assert.equal(colorLogo.getAttribute('data-11ze-monochrome-invert'), null, '彩色 SVG 背景图标不得反转');
  assert.equal(twoToneBadge.getAttribute('data-11ze-monochrome-invert'), null, '黑白双色徽章 SVG 不得反转');

  sandbox.__menuCommands['切换']();
  assert.equal(dataWhite.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(paypal.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(paypal2.getAttribute('data-11ze-monochrome-invert'), null);
});

test('CSS background-image 单色位图图标反转：支持 data URI 与外链 PNG/WebP 缓存、双向极性、跳过彩色/不透明/超大/JPEG 与关闭零残留', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const makePixels = (w, h, rgba, transparentCount = Math.floor(w * h * 0.5)) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = transparentCount; i < w * h; i++) {
      data.set(rgba, i * 4);
    }
    return data;
  };
  const makeBgBox = (bgImage, rect = { width: 20, height: 20 }) => {
    const el = createElementStub('div');
    el.__rect = rect;
    el.__backgroundImage = bgImage;
    return el;
  };

  const darkPngUrl = 'data:image/png;base64,dark-icon';
  const whitePngUrl = 'data:image/png;base64,white-icon';
  const remoteWebpUrl = 'https://i0.hdslb.com/bfs/live/icon.png@.webp';
  const colorPngUrl = 'data:image/png;base64,color-icon';
  const opaqueAvatarUrl = 'data:image/png;base64,opaque-avatar';
  const bigAvatarUrl = 'data:image/png;base64,big-avatar';
  const maskPngUrl = 'data:image/png;base64,mask-png';
  const jpegDataUrl = 'data:image/jpeg;base64,photo-jpeg';
  const jpgUrl = 'https://i0.hdslb.com/bfs/live/cover.jpg';

  const specs = new Map([
    [darkPngUrl, { w: 40, h: 40, pixels: makePixels(40, 40, [24, 25, 28, 255]) }],
    [whitePngUrl, { w: 40, h: 40, pixels: makePixels(40, 40, [255, 255, 255, 255]) }],
    [remoteWebpUrl, { w: 72, h: 72, pixels: makePixels(72, 72, [24, 25, 28, 255]) }],
    [colorPngUrl, { w: 40, h: 40, pixels: makePixels(40, 40, [0, 174, 236, 255]) }],
    [opaqueAvatarUrl, { w: 40, h: 40, pixels: makePixels(40, 40, [24, 25, 28, 255], 0) }],
    [bigAvatarUrl, { w: 100, h: 100, pixels: makePixels(100, 100, [24, 25, 28, 255]) }],
    [maskPngUrl, { w: 116, h: 116, pixels: makePixels(116, 116, [0, 0, 0, 255]) }],
  ]);

  const createdImages = [];
  const pendingLoads = [];
  class FakeImage {
    constructor() {
      this.crossOrigin = '';
      this.complete = false;
      this.naturalWidth = 0;
      this.naturalHeight = 0;
      this.__listeners = new Map();
      this.__src = '';
      createdImages.push(this);
    }
    addEventListener(type, fn) {
      this.__listeners.set(type, fn);
    }
    set src(value) {
      this.__src = value;
      const spec = specs.get(value);
      pendingLoads.push(() => {
        if (!spec) {
          this.__listeners.get('error')?.();
          return;
        }
        this.naturalWidth = spec.w;
        this.naturalHeight = spec.h;
        this.__pixels = spec.pixels;
        this.complete = true;
        this.__listeners.get('load')?.();
      });
    }
    get src() {
      return this.__src;
    }
  }

  // 亮页转暗：深色单色透明 PNG/WebP 反转，彩色/不透明/自然超限/盒超限/JPEG 跳过
  const darkIcon1 = makeBgBox(`url("${darkPngUrl}")`);
  const darkIcon2 = makeBgBox(`url("${darkPngUrl}")`);
  const remoteIcon = makeBgBox(`url("${remoteWebpUrl}")`, { width: 24, height: 24 });
  const colorIcon = makeBgBox(`url("${colorPngUrl}")`);
  const opaqueAvatar = makeBgBox(`url("${opaqueAvatarUrl}")`);
  const bigAvatar = makeBgBox(`url("${bigAvatarUrl}")`, { width: 36, height: 36 });
  const maskBox = makeBgBox(`url("${maskPngUrl}")`, { width: 40, height: 40 });
  const oversizedBox = makeBgBox(`url("${darkPngUrl}")`, { width: 80, height: 80 });
  const jpegDataBox = makeBgBox(`url("${jpegDataUrl}")`);
  const jpgUrlBox = makeBgBox(`url("${jpgUrl}")`);
  const whiteIcon = makeBgBox(`url("${whitePngUrl}")`);

  const lightSite = loadScriptSandbox({
    media: [darkIcon1, darkIcon2, remoteIcon, colorIcon, opaqueAvatar, bigAvatar, maskBox, oversizedBox, jpegDataBox, jpgUrlBox, whiteIcon],
    ImageImpl: FakeImage,
  });
  lightSite.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  lightSite.__menuCommands['切换']();

  const darkCreated = createdImages.filter((im) => im.src === darkPngUrl);
  assert.equal(darkCreated.length, 1, '相同位图 URL 应只创建一次 Image');
  const remoteCreated = createdImages.find((im) => im.src === remoteWebpUrl);
  assert.ok(remoteCreated, '外链 PNG/WebP 图标应发起 Image 解码');
  assert.equal(remoteCreated.crossOrigin, 'anonymous', '外链位图须先设置 crossOrigin="anonymous"');
  assert.equal(createdImages.some((im) => im.src === jpegDataUrl || im.src === jpgUrl), false, 'JPEG 图片不得创建 Image');

  // 快速关→开时，在途 Image 完成后仍应正常应用
  lightSite.__menuCommands['切换']();
  lightSite.__menuCommands['切换']();
  while (pendingLoads.length) pendingLoads.shift()();
  await flush();
  lightSite.__flushFrames();

  assert.equal(darkIcon1.getAttribute('data-11ze-monochrome-invert'), '', '亮转暗：深色单色 PNG 应反转');
  assert.equal(darkIcon2.getAttribute('data-11ze-monochrome-invert'), '', '同 URL 第二处图标应命中缓存并反转');
  assert.equal(remoteIcon.getAttribute('data-11ze-monochrome-invert'), '', '3× 视网膜 72×72 深色单色 WebP 应反转');
  assert.equal(colorIcon.getAttribute('data-11ze-monochrome-invert'), null, '彩色小图标不得反转');
  assert.equal(opaqueAvatar.getAttribute('data-11ze-monochrome-invert'), null, '无透明像素图像不得反转');
  assert.equal(bigAvatar.getAttribute('data-11ze-monochrome-invert'), null, '100×100 默认头像不得反转');
  assert.equal(maskBox.getAttribute('data-11ze-monochrome-invert'), null, '116×116 黑底遮罩不得反转');
  assert.equal(oversizedBox.getAttribute('data-11ze-monochrome-invert'), null, 'CSS 盒尺寸超 64×64 不得反转');
  assert.equal(jpegDataBox.getAttribute('data-11ze-monochrome-invert'), null, 'data:image/jpeg 不得反转');
  assert.equal(jpgUrlBox.getAttribute('data-11ze-monochrome-invert'), null, '.jpg 不得反转');
  assert.equal(whiteIcon.getAttribute('data-11ze-monochrome-invert'), null, '亮转暗：白色图标不得反转');

  lightSite.__menuCommands['切换']();
  assert.equal(darkIcon1.getAttribute('data-11ze-monochrome-invert'), null, '关闭后应零残留');
  assert.equal(darkIcon2.getAttribute('data-11ze-monochrome-invert'), null, '关闭后应零残留');
  assert.equal(remoteIcon.getAttribute('data-11ze-monochrome-invert'), null, '关闭后应零残留');

  // 暗页转亮：白色单色 PNG 反转，深色不反转
  pendingLoads.length = 0;
  const whiteOnDark = makeBgBox(`url("${whitePngUrl}")`);
  const darkOnDark = makeBgBox(`url("${darkPngUrl}")`);
  const darkSite = loadScriptSandbox({
    media: [whiteOnDark, darkOnDark],
    ImageImpl: FakeImage,
  });
  darkSite.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  darkSite.__menuCommands['切换']();
  while (pendingLoads.length) pendingLoads.shift()();
  await flush();
  darkSite.__flushFrames();

  assert.equal(whiteOnDark.getAttribute('data-11ze-monochrome-invert'), '', '暗转亮：白色单色 PNG 应反转');
  assert.equal(darkOnDark.getAttribute('data-11ze-monochrome-invert'), null, '暗转亮：深色单色 PNG 不得反转');
});

test('背景单色图标重扫稳态：自身反色规则产生的 computed filter 不得剥离标记', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const encodeSvg = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  const darkPngUrl = 'data:image/png;base64,rescan-dark-icon';
  const darkPixels = new Uint8ClampedArray(40 * 40 * 4);
  for (let i = 800; i < 1600; i++) darkPixels.set([24, 25, 28, 255], i * 4);

  class SyncFakeImage {
    constructor() {
      this.__listeners = new Map();
    }
    addEventListener(type, fn) { this.__listeners.set(type, fn); }
    set src(val) {
      this.__src = val;
      if (val === darkPngUrl) {
        this.naturalWidth = 40;
        this.naturalHeight = 40;
        this.__pixels = darkPixels;
        this.complete = true;
        this.__listeners.get('load')?.();
      }
    }
    get src() { return this.__src; }
  }

  const searchSvg = createElementStub('div');
  searchSvg.setAttribute('class', 'search-icon');
  searchSvg.__rect = { width: 17, height: 16 };
  searchSvg.__backgroundImage = `url("${encodeSvg('<svg><path fill="#18191C" d="M0 0h10v10"/></svg>')}")`;

  const itemPng = createElementStub('div');
  itemPng.setAttribute('class', 'item-icon');
  itemPng.__rect = { width: 20, height: 20 };
  itemPng.__backgroundImage = `url("${darkPngUrl}")`;

  const siteFiltered = createElementStub('div');
  siteFiltered.setAttribute('class', 'site-filtered');
  siteFiltered.__rect = { width: 17, height: 16 };
  siteFiltered.__filter = 'grayscale(1)';
  siteFiltered.__backgroundImage = `url("${encodeSvg('<svg><path fill="#18191C" d="M0 0h10v10"/></svg>')}")`;

  const sandbox = loadScriptSandbox({
    media: [searchSvg, itemPng, siteFiltered],
    ImageImpl: SyncFakeImage,
  });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();
  await flush();
  sandbox.__flushFrames();

  assert.equal(searchSvg.getAttribute('data-11ze-monochrome-invert'), '');
  assert.equal(itemPng.getAttribute('data-11ze-monochrome-invert'), '');
  assert.equal(siteFiltered.getAttribute('data-11ze-monochrome-invert'), null, '站点自带滤镜的未打标图标仍应跳过');

  // 模拟真实浏览器中自身 CSS 规则生效后的 computed filter，再触发 class 变更重扫
  searchSvg.__filter = 'invert(1) brightness(0.92)';
  itemPng.__filter = 'invert(1) brightness(0.92)';
  const observer = sandbox.__observers[0];
  observer.callback([
    { type: 'attributes', attributeName: 'class', target: searchSvg },
    { type: 'attributes', attributeName: 'class', target: itemPng },
  ]);
  await flush();
  sandbox.__flushFrames();

  assert.equal(searchSvg.getAttribute('data-11ze-monochrome-invert'), '', '重扫 SVG 背景图标不得被自身 filter 剥离');
  assert.equal(itemPng.getAttribute('data-11ze-monochrome-invert'), '', '重扫 PNG 背景图标不得被自身 filter 剥离');
});

test('隐藏下拉菜单背景图标：rect 为 0×0 但计算宽高为显式像素时仍可识别，auto 与超限尺寸仍跳过', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const encodeSvg = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  const darkPngUrl = 'data:image/png;base64,hidden-dark-icon';
  const darkPixels = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 512; i < 1024; i++) darkPixels.set([24, 25, 28, 255], i * 4);

  class SyncFakeImage {
    constructor() { this.__listeners = new Map(); }
    addEventListener(type, fn) { this.__listeners.set(type, fn); }
    set src(val) {
      this.__src = val;
      if (val === darkPngUrl) {
        this.naturalWidth = 32;
        this.naturalHeight = 32;
        this.__pixels = darkPixels;
        this.complete = true;
        this.__listeners.get('load')?.();
      }
    }
    get src() { return this.__src; }
  }

  const makeHidden = (bg, width, height) => {
    const el = createElementStub('div');
    el.__rect = { width: 0, height: 0 };
    el.__width = width;
    el.__height = height;
    el.__backgroundImage = bg;
    return el;
  };

  const hiddenSvg = makeHidden(`url("${encodeSvg('<svg><path fill="#61666D" d="M0 0h10v10"/></svg>')}")`, '16px', '14px');
  const hiddenPng = makeHidden(`url("${darkPngUrl}")`, '16px', '16px');
  const hiddenMask = makeHidden(`url("${darkPngUrl}")`, '80px', '80px');
  const hiddenAuto = makeHidden(`url("${darkPngUrl}")`, 'auto', 'auto');

  const sandbox = loadScriptSandbox({
    media: [hiddenSvg, hiddenPng, hiddenMask, hiddenAuto],
    ImageImpl: SyncFakeImage,
  });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();
  await flush();
  sandbox.__flushFrames();

  assert.equal(hiddenSvg.getAttribute('data-11ze-monochrome-invert'), '', '隐藏菜单显式像素宽高 SVG 图标应反转');
  assert.equal(hiddenPng.getAttribute('data-11ze-monochrome-invert'), '', '隐藏菜单显式像素宽高 PNG 图标应反转');
  assert.equal(hiddenMask.getAttribute('data-11ze-monochrome-invert'), null, '超限 80×80 遮罩应跳过');
  assert.equal(hiddenAuto.getAttribute('data-11ze-monochrome-invert'), null, 'auto 尺寸应跳过');
});

test('性能契约：DOM 读写分离消除写后脏读，渐变背景不触发 getBoundingClientRect', () => {
  const nodes = [];
  let styleDirty = false;
  let layoutDirty = false;
  let forcedRecalcs = 0;
  let forcedLayouts = 0;
  let rectReads = 0;

  const wrapElement = (el) => {
    const origSetAttr = el.setAttribute.bind(el);
    const origRemoveAttr = el.removeAttribute.bind(el);
    el.setAttribute = (n, v) => { styleDirty = true; return origSetAttr(n, v); };
    el.removeAttribute = (n) => { styleDirty = true; return origRemoveAttr(n); };
    const origStyle = el.style;
    el.style = new Proxy(origStyle, {
      get(t, p) {
        if (p === 'setProperty' || p === 'removeProperty') {
          return (...args) => { styleDirty = true; layoutDirty = true; return t[p](...args); };
        }
        return t[p];
      },
    });
    el.getBoundingClientRect = () => {
      rectReads++;
      if (layoutDirty) { forcedLayouts++; layoutDirty = false; }
      return { width: 100, height: 40 };
    };
    return el;
  };

  for (let i = 0; i < 30; i++) {
    const card = wrapElement(createElementStub('div'));
    card.__backgroundColor = 'rgb(16, 18, 22)';
    card.__color = 'rgb(230, 237, 243)';
    nodes.push(card);
  }
  for (let i = 0; i < 10; i++) {
    const grad = wrapElement(createElementStub('div'));
    grad.__backgroundImage = 'linear-gradient(90deg, #161b22, #21262d)';
    grad.__backgroundColor = 'rgba(0, 0, 0, 0)';
    grad.__color = 'rgb(230, 237, 243)';
    nodes.push(grad);
  }
  for (let i = 0; i < 5; i++) {
    const box = wrapElement(createElementStub('div'));
    box.style.setProperty('background-color', '#121212', '');
    box.style.setProperty('color', '#f0f0f0', '');
    box.__backgroundColor = 'rgb(18, 18, 18)';
    box.__color = 'rgb(240, 240, 240)';
    nodes.push(box);
  }

  const sandbox = loadScriptSandbox({ media: nodes });
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    if (styleDirty) { forcedRecalcs++; styleDirty = false; }
    return origCs(el);
  };

  sandbox.__menuCommands['切换']();
  assert.equal(nodes[0].getAttribute('data-11ze-fallback-bg'), '', '漏网暗底仍应被兜底');
  assert.ok(relativeLuminance(parseRgbOutput(nodes[40].style.getPropertyValue('background-color'))) > 0.85, '内联暗底仍应翻亮');
  assert.ok(forcedRecalcs <= 3, `写后脏读 forcedRecalcs 应 <= 3（含过渡冻结提交），实际 ${forcedRecalcs}`);
  assert.equal(forcedLayouts, 0, `强制同步回流 forcedLayouts 应为 0，实际 ${forcedLayouts}`);
  assert.equal(rectReads, 0, `渐变背景不得触发 getBoundingClientRect，实际 ${rectReads}`);
});

test('性能契约：SheetRewriter 跳过非颜色属性，纯布局规则零 getPropertyValue/getPropertyPriority', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  let getPropVal = 0;
  let getPropPrio = 0;
  const makeCountingStyle = (decls) => {
    const base = createStyleDeclarationStub();
    for (const [k, v] of Object.entries(decls)) base.setProperty(k, v, '');
    return new Proxy(base, {
      get(t, p) {
        if (p === 'getPropertyValue') return (name) => { getPropVal++; return t.getPropertyValue(name); };
        if (p === 'getPropertyPriority') return (name) => { getPropPrio++; return t.getPropertyPriority(name); };
        return t[p];
      },
    });
  };
  const rules = [];
  for (let i = 0; i < 50; i++) {
    rules.push({
      type: 1,
      selectorText: `.layout-${i}`,
      style: makeCountingStyle({ display: 'flex', margin: '8px', padding: '12px', width: '100%' }),
      cssRules: [],
    });
  }
  for (let i = 0; i < 5; i++) {
    rules.push({
      type: 1,
      selectorText: `.colored-${i}`,
      style: makeCountingStyle({ display: 'block', 'background-color': '#121212', color: '#ffffff' }),
      cssRules: [],
    });
  }
  const css = rewriteStyleSheetRules(rules, 'light');
  assert.match(css, /\.colored-0\s*\{/);
  assert.doesNotMatch(css, /\.layout-0\s*\{/);
  assert.ok(getPropVal <= 30, `纯布局规则不应调用 getPropertyValue，总计实际 ${getPropVal}`);
  assert.ok(getPropPrio <= 15, `getPropertyPriority 调用应按需发生，总计实际 ${getPropPrio}`);
});

test('能耗契约：观察器拆分 characterData 与事件唤醒隔离', async (t) => {
  const styleEl = createElementStub('style');
  const styleSheet = { ownerNode: styleEl, cssRules: [createRuleStub({ selectorText: '.s', declarations: { color: '#ffffff' } })] };
  styleEl.sheet = styleSheet;

  const app = createElementStub('div');
  app.setAttribute('class', 'app-shell');
  const bar = createElementStub('div');
  bar.style.setProperty('background-color', '#121212', '');
  bar.__backgroundColor = 'rgb(18, 18, 18)';
  const child = createElementStub('span');
  child.__color = 'rgb(230, 237, 243)';
  const img1 = createElementStub('img');
  img1.src = 'https://example.com/a.png';
  img1.complete = true;
  img1.naturalWidth = 32;
  img1.naturalHeight = 32;
  const img2 = createElementStub('img');
  img2.src = 'https://example.com/b.png';
  img2.complete = true;
  img2.naturalWidth = 32;
  img2.naturalHeight = 32;
  app.appendChild(bar);
  app.appendChild(child);
  app.appendChild(img1);
  app.appendChild(img2);

  const existingSibling = createElementStub('div');
  existingSibling.__backgroundColor = 'rgb(20, 20, 20)';

  const scheduled = [];
  const sandbox = loadScriptSandbox({
    media: [app, existingSibling],
    styleSheets: [styleSheet],
    autoFlushFrames: false,
  });
  sandbox.document.head.appendChild(styleEl);
  sandbox.requestAnimationFrame = (cb) => {
    scheduled.push(cb);
    return scheduled.length;
  };
  const flushScheduled = () => {
    while (scheduled.length) {
      const cb = scheduled.shift();
      cb();
    }
  };
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();

  const obs = sandbox.__observers[0];
  let csReads = 0;
  const touched = new Set();
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    csReads++;
    touched.add(el);
    return origCs(el);
  };
  const reset = () => { scheduled.length = 0; csReads = 0; touched.clear(); };

  await t.test('主文档不订阅 characterData，仅非自有 <style> 单独订阅', () => {
    assert.equal(sandbox.__observers.length, 1);
    const docCall = obs.observedCalls.find((c) => c.target === sandbox.document);
    assert.ok(docCall, '应对 document 调用 observe');
    assert.equal(Boolean(docCall.options.characterData), false, '主文档观察器不得订阅 characterData');
    const styleCall = obs.observedCalls.find((c) => c.target === styleEl);
    assert.ok(styleCall && styleCall.options.characterData === true, '应对非自有 <style> 单独订阅 characterData');
  });

  await t.test('非颜色 style 动画不调度 rAF 且不读 getComputedStyle', () => {
    reset();
    bar.style.setProperty('transform', 'scaleX(0.5)', '');
    obs.callback([{ type: 'attributes', attributeName: 'style', target: bar }]);
    bar.style.setProperty('width', '50%', '');
    obs.callback([{ type: 'attributes', attributeName: 'style', target: bar }]);
    assert.equal(scheduled.length, 0, '非颜色 style 动画不得调度 rAF');
    assert.equal(csReads, 0, '非颜色 style 动画不得读取 getComputedStyle');
  });

  await t.test('大容器 class 切换仅检查容器自身', () => {
    reset();
    app.setAttribute('class', 'app-shell scrolled');
    obs.callback([{ type: 'attributes', attributeName: 'class', target: app }]);
    flushScheduled();
    assert.ok(touched.has(app), 'class 变化应检查容器自身');
    assert.equal(touched.has(child), false, '容器 class 变化不得重扫子孙');
    assert.equal(touched.has(bar), false, '容器 class 变化不得重扫子孙');
  });

  await t.test('单张 img load 仅检查自身', () => {
    reset();
    sandbox.__domListeners.get('load')({ target: img1 });
    flushScheduled();
    assert.equal(csReads, 0, '单张 img load 不得触发无关元素 getComputedStyle');
    assert.equal(touched.has(existingSibling), false);
  });

  await t.test('preload link 插入与 load 不调度 rAF', () => {
    reset();
    const preload = createElementStub('link');
    preload.rel = 'preload';
    preload.setAttribute('rel', 'preload');
    obs.callback([{ type: 'childList', target: sandbox.document.head, addedNodes: [preload], removedNodes: [] }]);
    sandbox.__domListeners.get('load')({ target: preload });
    assert.equal(scheduled.length, 0, 'preload link 不得调度 rAF');
  });

  await t.test('单次批量插入 80 节点不退化为全页重扫', () => {
    reset();
    const batch = [];
    for (let i = 0; i < 80; i++) {
      const item = createElementStub('div');
      item.__backgroundColor = 'rgb(22, 27, 34)';
      sandbox.document.body.appendChild(item);
      batch.push(item);
    }
    obs.callback([{ type: 'childList', target: sandbox.document.body, addedNodes: batch, removedNodes: [] }]);
    flushScheduled();
    assert.ok(touched.has(batch[0]) && touched.has(batch[79]), '批量插入的新节点应被扫描');
    assert.equal(touched.has(existingSibling), false, '批量插入 80 个节点不得退化重扫无关既有兄弟');
  });

  await t.test('后台标签页暂停调度并在恢复可见后合并刷新', () => {
    reset();
    sandbox.document.hidden = true;
    const hiddenAdded = createElementStub('div');
    hiddenAdded.__backgroundColor = 'rgb(16, 18, 22)';
    sandbox.document.body.appendChild(hiddenAdded);
    obs.callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [hiddenAdded], removedNodes: [] }]);
    assert.equal(scheduled.length, 0, '后台标签页隐藏期间不得调度 rAF');

    sandbox.document.hidden = false;
    sandbox.__domListeners.get('visibilitychange')();
    assert.equal(scheduled.length, 1, '恢复可见后应合并调度一次 rAF');
    flushScheduled();
    assert.equal(hiddenAdded.getAttribute('data-11ze-fallback-bg'), '', '恢复可见后应完成待处理改色');
  });
});

test('回归 A：Canvas 跨域小图 taint 后必须重建，不连累后续同源单色图标', () => {
  const whitePixels = new Uint8ClampedArray(32 * 32 * 4);
  for (let i = 0; i < 100; i++) whitePixels.set([255, 255, 255, 255], i * 4);

  const taintedImg = createElementStub('img');
  taintedImg.src = 'https://other.example.com/cross.png';
  taintedImg.complete = true;
  taintedImg.naturalWidth = 32;
  taintedImg.naturalHeight = 32;
  taintedImg.__tainted = true;

  const sameOriginWhite = createElementStub('img');
  sameOriginWhite.src = 'data:image/png;base64,clean-white';
  sameOriginWhite.complete = true;
  sameOriginWhite.naturalWidth = 32;
  sameOriginWhite.naturalHeight = 32;
  sameOriginWhite.__pixels = whitePixels;

  const sandbox = loadScriptSandbox({ media: [taintedImg, sameOriginWhite] });
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();

  assert.equal(taintedImg.getAttribute('data-11ze-monochrome-invert'), null);
  assert.equal(sameOriginWhite.getAttribute('data-11ze-monochrome-invert'), '', '跨域图污染 canvas 后同源白色小图仍应反色');
});

test('回归 B：浏览器重序列化内联 box-shadow 后关闭仍零残留还原原值', () => {
  const box = createElementStub('div');
  const rawStyle = createStyleDeclarationStub();
  rawStyle.setProperty('box-shadow', '0 2px 4px rgba(255, 255, 255, 0.25)', '');
  box.style = new Proxy(rawStyle, {
    get(target, prop) {
      if (prop === 'setProperty') {
        return (name, value, priority = '') => {
          if (name === 'box-shadow') {
            const m = String(value).match(/^0 2px 4px (rgba?\([^)]+\))$/);
            target.setProperty(name, m ? `${m[1]} 0px 2px 4px 0px` : value, priority);
            return;
          }
          target.setProperty(name, value, priority);
        };
      }
      return target[prop];
    },
  });
  const sandbox = loadScriptSandbox({ media: [box] });
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();
  assert.match(box.style.getPropertyValue('box-shadow'), /rgba\(0,\s*0,\s*0,/);

  sandbox.__menuCommands['切换']();
  assert.equal(box.style.getPropertyValue('box-shadow'), 'rgba(255, 255, 255, 0.25) 0px 2px 4px 0px', '关闭后应还原为原始色值（经浏览器重序列化）');
});

test('回归 C：跨域嵌套 @import 镜像不被误删，且快速关→开不丢失在途 fetch', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const pending = [];
  const sheetA = {
    href: 'https://cdn.example.com/a.css',
    get cssRules() { throw new Error('SecurityError'); },
  };
  const sheetC = {
    href: 'https://cdn.example.com/c.css',
    get cssRules() { throw new Error('SecurityError'); },
  };
  const bgIcon = createElementStub('span');
  bgIcon.__rect = { width: 32, height: 32 };
  bgIcon.__backgroundImage = 'url("https://cdn.example.com/icon-white.svg")';

  const sandbox = loadScriptSandbox({
    media: [bgIcon],
    styleSheets: [sheetA],
    fetchImpl(url) {
      return new Promise((resolve) => pending.push({ url, resolve }));
    },
  });
  sandbox.CSSStyleSheet = class {
    replaceSync(text) {
      if (text.includes('IMPORT_B')) {
        this.cssRules = [{
          type: 3,
          href: 'https://cdn.example.com/b.css',
          media: { mediaText: '' },
          styleSheet: {
            href: 'https://cdn.example.com/b.css',
            get cssRules() { throw new Error('SecurityError'); },
          },
        }];
      } else {
        this.cssRules = [createRuleStub({ selectorText: '.from-cors', declarations: { 'background-color': '#121212' } })];
      }
    }
  };
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();

  const reqA = pending.find((p) => p.url.includes('a.css'));
  reqA.resolve({ ok: true, text: async () => 'IMPORT_B' });
  await flush();
  await flush();
  const reqB = pending.find((p) => p.url.includes('b.css'));
  reqB.resolve({ ok: true, text: async () => '.b { background-color: #121212; }' });
  await flush();
  await flush();
  assert.equal(sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').length, 1);

  const extraStyle = createElementStub('style');
  const extraSheet = { ownerNode: extraStyle, cssRules: [createRuleStub({ selectorText: '.extra', declarations: { color: '#ffffff' } })] };
  extraStyle.sheet = extraSheet;
  sandbox.document.head.appendChild(extraStyle);
  sandbox.document.styleSheets.push(extraSheet);
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.head, addedNodes: [extraStyle], removedNodes: [] }]);
  const allMirrorCss = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').map((s) => s.textContent).join('\n');
  assert.match(allMirrorCss, /\.from-cors\s*\{/, '无关样式表变化不得误删嵌套 @import 镜像');

  sandbox.document.styleSheets.push(sheetC);
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.head, addedNodes: [createElementStub('style')], removedNodes: [] }]);
  const reqC = pending.find((p) => p.url.includes('c.css'));
  const reqSvg = pending.find((p) => p.url.includes('icon-white.svg'));
  assert.ok(reqC && reqSvg, '应发起 c.css 与 icon-white.svg 请求');

  sandbox.__menuCommands['切换']();
  sandbox.__menuCommands['切换']();
  reqC.resolve({ ok: true, text: async () => '.c { background-color: #121212; }' });
  reqSvg.resolve({ ok: true, text: async () => '<svg><path fill="white" d="M0 0h10v10"/></svg>' });
  await flush();
  await flush();
  sandbox.__flushFrames();

  const mirrorCssAfterReopen = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').map((s) => s.textContent).join('\n');
  assert.match(mirrorCssAfterReopen, /\.from-cors\s*\{/, '快速关→开后在途 CORS CSS 仍应落盘');
  assert.equal(bgIcon.getAttribute('data-11ze-monochrome-invert'), '', '快速关→开后在途背景 SVG 仍应反转');
});

test('回归 D：pending-substitution border-color/column-rule 与内联 background: var(--x) 动态变更', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const baseStyle = createStyleDeclarationStub();
  const origGetVal = baseStyle.getPropertyValue;
  const rule = {
    type: 1,
    selectorText: '.pending-bd',
    style: new Proxy(baseStyle, {
      get(target, prop) {
        if (prop === 'length') return 2;
        if (prop === '0') return 'border-top-color';
        if (prop === '1') return 'column-rule-color';
        if (prop === 'getPropertyValue') {
          return (name) => {
            if (name === 'border-color') return 'var(--b)';
            if (name === 'column-rule') return '1px solid var(--c)';
            return origGetVal(name);
          };
        }
        return target[prop];
      },
    }),
  };
  const css = rewriteStyleSheetRules([rule], 'light');
  assert.match(css, /border-color:\s*var\(--11ze-bd--b,\s*var\(--b\)\)/, 'pending border-color 简写应被改写');
  assert.match(css, /column-rule:\s*1px solid var\(--11ze-bd--c,\s*var\(--c\)\)/, 'pending column-rule 简写应被改写');

  const box = createElementStub('div');
  let curBg = 'var(--a)';
  const rawInline = createStyleDeclarationStub();
  box.style = new Proxy(rawInline, {
    get(target, prop) {
      if (prop === 'length') return 1;
      if (prop === '0') return 'background-color';
      if (prop === 'getPropertyValue') {
        return (name) => (name === 'background' ? curBg : target.getPropertyValue(name));
      }
      if (prop === 'setProperty') {
        return (name, value, priority = '') => {
          if (name === 'background') curBg = value;
          target.setProperty(name, value, priority);
        };
      }
      return target[prop];
    },
  });
  const sandbox = loadScriptSandbox({ media: [box] });
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();
  assert.match(curBg, /--11ze-bg--a/, '初始内联 pending background 应改写');

  curBg = 'var(--b)';
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'style', target: box }]);
  assert.match(curBg, /--11ze-bg--b/, '内联 pending background 动态变更应被感知并改写');
});

test('回归 E：SVG 边界、ShadowRoot style 归属、容器包裹 style、背景 SVG 撤回、takeRecords 与分片跳过脱离节点', () => {
  const animSvg = createElementStub('svg');
  const initPath = createElementStub('path');
  initPath.__fill = 'rgb(0, 0, 0)';
  animSvg.appendChild(initPath);

  const bgSwitch = createElementStub('span');
  bgSwitch.__rect = { width: 32, height: 32 };
  bgSwitch.__backgroundImage = `url("data:image/svg+xml;base64,${Buffer.from('<svg><path fill="white" d="M0 0h10v10"/></svg>').toString('base64')}")`;

  const host = createElementStub('shadow-host');
  const shadowRoot = {
    nodeType: 11,
    host,
    children: [],
    styleSheets: [],
    adoptedStyleSheets: [],
    appendChild(child) {
      if (child.parentNode) child.remove();
      this.children.push(child);
      child.parentNode = this;
      child.parentElement = null;
      child.isConnected = true;
    },
    querySelectorAll(selector) {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector),
      ]);
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; },
  };
  host.shadowRoot = shadowRoot;

  const many = [];
  for (let i = 0; i < 300; i++) {
    const d = createElementStub('div');
    d.__backgroundColor = 'rgb(22, 27, 34)';
    many.push(d);
  }

  const scheduled = [];
  const sandbox = loadScriptSandbox({ media: [animSvg, bgSwitch, host, ...many], autoFlushFrames: false });
  sandbox.requestAnimationFrame = (cb) => { scheduled.push(cb); return scheduled.length; };
  const flushScheduled = () => { while (scheduled.length) scheduled.shift()(); };
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';

  let perfNow = 0;
  sandbox.performance = {
    now() {
      perfNow += 20;
      return perfNow;
    },
  };
  sandbox.__menuCommands['切换']();

  const docObs = sandbox.__observers[0];
  const shadowObs = sandbox.__observers[1];
  assert.ok(docObs.takeRecordsCalls > 0, '批写入后应调用 takeRecords 吞掉自身观察记录');
  assert.equal(bgSwitch.getAttribute('data-11ze-monochrome-invert'), '');

  many[280].isConnected = false;
  let touchedDetached = false;
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    if (el === many[280]) touchedDetached = true;
    return origCs(el);
  };
  flushScheduled();
  assert.equal(touchedDetached, false, '分片续跑应跳过已脱离 DOM 的节点');
  sandbox.getComputedStyle = origCs;

  scheduled.length = 0;
  animSvg.style.setProperty('transform', 'rotate(45deg)', '');
  docObs.callback([{ type: 'attributes', attributeName: 'style', target: animSvg }]);
  assert.equal(scheduled.length, 0, 'SVG 仅改非颜色 style 不得调度 rAF');

  const whitePath = createElementStub('path');
  whitePath.__fill = 'rgb(255, 255, 255)';
  whitePath.__backgroundColor = 'rgb(10, 10, 10)';
  initPath.remove();
  animSvg.appendChild(whitePath);
  docObs.callback([{ type: 'childList', target: animSvg, addedNodes: [whitePath], removedNodes: [initPath] }]);
  flushScheduled();
  assert.equal(animSvg.getAttribute('data-11ze-monochrome-invert'), '', 'SVG 子图形变为白色后应失效缓存并反转');
  assert.equal(whitePath.getAttribute('data-11ze-fallback-bg'), null, 'SVG 内部 path 不得被当普通 HTML 兜底改色');

  bgSwitch.__backgroundImage = 'none';
  bgSwitch.setAttribute('class', 'plain');
  docObs.callback([{ type: 'attributes', attributeName: 'class', target: bgSwitch }]);
  flushScheduled();
  assert.equal(bgSwitch.getAttribute('data-11ze-monochrome-invert'), null, '移除 SVG 背景后应撤回单色反转标记');

  const shadowStyle = createElementStub('style');
  shadowStyle.sheet = { ownerNode: shadowStyle, cssRules: [createRuleStub({ selectorText: '.sh', declarations: { color: '#ffffff' } })] };
  shadowRoot.appendChild(shadowStyle);
  shadowRoot.styleSheets.push(shadowStyle.sheet);
  shadowObs.callback([{ type: 'childList', target: shadowRoot, addedNodes: [shadowStyle], removedNodes: [] }]);
  assert.ok(shadowObs.observedCalls.some((c) => c.target === shadowStyle), 'ShadowRoot 内动态 <style> 应由 shadowObs 监听');
  assert.equal(docObs.observedCalls.some((c) => c.target === shadowStyle), false, 'ShadowRoot 内动态 <style> 不得挂到主观察器');

  const wrapper = createElementStub('div');
  const nestedStyle = createElementStub('style');
  nestedStyle.sheet = { ownerNode: nestedStyle, cssRules: [createRuleStub({ selectorText: '.wrapped', declarations: { 'background-color': '#121212' } })] };
  wrapper.appendChild(nestedStyle);
  sandbox.document.body.appendChild(wrapper);
  sandbox.document.styleSheets.push(nestedStyle.sheet);
  docObs.callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [wrapper], removedNodes: [] }]);
  flushScheduled();
  const mirrorCss = sandbox.document.querySelectorAll('style[data-11ze-mirror]').map((s) => s.textContent).join('\n');
  assert.match(mirrorCss, /\.wrapped\s*\{/, '容器包裹插入的 <style> 应触发样式表镜像');
  assert.ok(docObs.observedCalls.some((c) => c.target === nestedStyle), '容器包裹插入的 <style> 应订阅 characterData');
});

test('SheetRewriter：CSS Color 4 半变量颜色函数解析（Tailwind v3 rgb/hsl/oklch 与逗号四参）', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();

  const darkCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.text-gray-600',
      declarations: {
        '--tw-text-opacity': '1',
        color: 'rgb(75 85 99 / var(--tw-text-opacity, 1))',
      },
    }),
    createRuleStub({
      selectorText: '.text-gray-800',
      declarations: {
        color: 'rgb(31 41 55 / var(--tw-text-opacity, 1))',
      },
    }),
    createRuleStub({
      selectorText: '.bg-white',
      declarations: {
        'background-color': 'rgb(255 255 255 / var(--tw-bg-opacity, 1))',
      },
    }),
    createRuleStub({
      selectorText: '.hsl-alpha',
      declarations: {
        color: 'hsl(215 14% 34% / var(--op, 0.8))',
      },
    }),
    createRuleStub({
      selectorText: '.oklch-alpha',
      declarations: {
        color: 'oklch(0.45 0.03 250 / var(--op))',
      },
    }),
    createRuleStub({
      selectorText: '.legacy-rgba',
      declarations: {
        color: 'rgba(75, 85, 99, var(--alpha))',
      },
    }),
  ], 'dark');

  assert.doesNotMatch(darkCss, /--11ze-fg--tw-text-opacity/, '不应把 alpha 变量包装为 --11ze-fg--tw-text-opacity');

  const gray600 = darkCss.match(/\.text-gray-600\s*\{[^}]*color:\s*rgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*var\(--tw-text-opacity,\s*1\)\)/);
  assert.ok(gray600, `text-gray-600 应改写静态 RGB 并保留 var alpha：${darkCss}`);
  const gray600Rgb = [Number(gray600[1]), Number(gray600[2]), Number(gray600[3])];
  assert.ok(relativeLuminance(gray600Rgb) > 0.45, `text-gray-600 转暗后应为高可读浅灰：${gray600Rgb}`);

  const gray800 = darkCss.match(/\.text-gray-800\s*\{[^}]*color:\s*rgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*var\(--tw-text-opacity,\s*1\)\)/);
  assert.ok(gray800, `text-gray-800 应改写静态 RGB 并保留 var alpha：${darkCss}`);
  const gray800Rgb = [Number(gray800[1]), Number(gray800[2]), Number(gray800[3])];
  assert.ok(relativeLuminance(gray800Rgb) > 0.72, `text-gray-800 转暗后应为明亮标题色：${gray800Rgb}`);

  const bgWhite = darkCss.match(/\.bg-white\s*\{[^}]*background-color:\s*rgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*var\(--tw-bg-opacity,\s*1\)\)/);
  assert.ok(bgWhite, `bg-white 应改写静态 RGB 并保留 var alpha：${darkCss}`);
  const bgWhiteRgb = [Number(bgWhite[1]), Number(bgWhite[2]), Number(bgWhite[3])];
  assert.ok(relativeLuminance(bgWhiteRgb) < 0.05, `bg-white 转暗后应为深炭底色：${bgWhiteRgb}`);

  assert.match(darkCss, /\.hsl-alpha\s*\{[^}]*color:\s*rgb\(\d+\s+\d+\s+\d+\s*\/\s*var\(--op,\s*0\.8\)\)/);
  assert.match(darkCss, /\.oklch-alpha\s*\{[^}]*color:\s*rgb\(\d+\s+\d+\s+\d+\s*\/\s*var\(--op\)\)/);
  assert.match(darkCss, /\.legacy-rgba\s*\{[^}]*color:\s*rgb\(\d+\s+\d+\s+\d+\s*\/\s*var\(--alpha\)\)/);

  const lightCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: '.text-gray-200',
      declarations: {
        color: 'rgb(229 231 235 / var(--tw-text-opacity, 1))',
      },
    }),
  ], 'light');

  const gray200 = lightCss.match(/\.text-gray-200\s*\{[^}]*color:\s*rgb\((\d+)\s+(\d+)\s+(\d+)\s*\/\s*var\(--tw-text-opacity,\s*1\)\)/);
  assert.ok(gray200, `text-gray-200 暗转亮应改写静态 RGB 并保留 var alpha：${lightCss}`);
  const gray200Rgb = [Number(gray200[1]), Number(gray200[2]), Number(gray200[3])];
  assert.ok(relativeLuminance(gray200Rgb) < 0.15, `text-gray-200 暗转亮后应为深色文字：${gray200Rgb}`);
});

function splitShadowLayers(value) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '(') depth++;
    else if (value[i] === ')') depth = Math.max(0, depth - 1);
    else if (value[i] === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts;
}

test('SheetRewriter：box-shadow 零模糊语义分层与保留背景上的边框保护', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();

  const darkCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: 'time.iconic',
      declarations: {
        'background-color': '#ffffff',
        'box-shadow': '0 1px 0 #bdbdbd, 0 2px 0 #ffffff, 0 3px 0 #bdbdbd, 0 4px 0 #ffffff, 0 5px 0 #bdbdbd, 0 0 0 1px #bdbdbd',
      },
    }),
    createRuleStub({
      selectorText: '.mixed-shadow',
      declarations: {
        'box-shadow': '0 6px 14px -6px rgba(255, 255, 255, 0.2), 0 0 0 1px rgba(0, 0, 0, 0.12)',
      },
    }),
    createRuleStub({
      selectorText: 'time.iconic strong',
      declarations: {
        'background-color': '#2c3e50',
        color: '#ffffff',
        'border-bottom': '1px dotted #709ecc',
        'box-shadow': '0 2px 0 #2c3e50',
      },
    }),
  ], 'dark');

  const iconicShadowMatch = darkCss.match(/time\.iconic\s*\{[^}]*box-shadow:\s*([^;]+);/);
  assert.ok(iconicShadowMatch, `应输出 time.iconic 的 box-shadow：${darkCss}`);
  const layers = splitShadowLayers(iconicShadowMatch[1]);
  assert.equal(layers.length, 6, `应保留 6 层阴影，实际：${iconicShadowMatch[1]}`);
  assert.doesNotMatch(iconicShadowMatch[1], /rgba\(0,\s*0,\s*0,\s*0\.45\)/, '零模糊边框/纸页层不得坍缩为 rgba(0, 0, 0, 0.45)');
  const layerColors = layers.map((l) => {
    const m = l.match(/(rgba?\([^)]+\))/);
    assert.ok(m, `层应包含 rgb/rgba 色值：${l}`);
    return parseRgbOutput(m[1]).slice(0, 3);
  });
  const borderLum = relativeLuminance(layerColors[0]);
  const paperLum = relativeLuminance(layerColors[1]);
  assert.ok(borderLum > paperLum * 2, `边框层亮度(${borderLum})应显著高于纸页层(${paperLum})：${iconicShadowMatch[1]}`);
  assert.ok(paperLum < 0.05, `纸页层应映射为深炭色：${layerColors[1]}`);

  const mixedMatch = darkCss.match(/\.mixed-shadow\s*\{[^}]*box-shadow:\s*([^;]+);/);
  assert.ok(mixedMatch, `应输出 .mixed-shadow 的 box-shadow：${darkCss}`);
  assert.match(mixedMatch[1], /0 6px 14px -6px rgba\(0,\s*0,\s*0,/, '模糊层应走 shadow 压暗');
  assert.match(mixedMatch[1], /0 0 0 1px rgba\(255,\s*255,\s*255,\s*0\.12\)/, '零模糊细线层应走 bd 翻转');

  const strongBlock = darkCss.match(/time\.iconic strong\s*\{([^}]+)\}/);
  assert.ok(strongBlock, `应输出 time.iconic strong 规则：${darkCss}`);
  assert.match(strongBlock[1], /border-bottom:\s*1px dotted (?:rgb\(112,\s*158,\s*204\)|#709ecc)/, '保留深底上清晰彩色虚线边框不得压暗');
  assert.match(strongBlock[1], /box-shadow:\s*0 2px 0 (?:rgb\(44,\s*62,\s*80\)|#2c3e50)/, '保留深底上同色零模糊底边不得压暗');

  const lightCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: 'time.dark-iconic',
      declarations: {
        'box-shadow': '0 1px 0 #444444, 0 2px 0 #121212, 0 0 0 1px #444444',
      },
    }),
  ], 'light');
  const lightShadowMatch = lightCss.match(/time\.dark-iconic\s*\{[^}]*box-shadow:\s*([^;]+);/);
  assert.ok(lightShadowMatch, `应输出 light 模式 box-shadow：${lightCss}`);
  const lightLayers = splitShadowLayers(lightShadowMatch[1]);
  assert.equal(lightLayers.length, 3);
  const lightBorderRgb = parseRgbOutput(lightLayers[0].match(/(rgba?\([^)]+\))/)[1]).slice(0, 3);
  const lightPaperRgb = parseRgbOutput(lightLayers[1].match(/(rgba?\([^)]+\))/)[1]).slice(0, 3);
  assert.ok(relativeLuminance(lightBorderRgb) > 0.4, `亮模式零模糊边框层应映射浅灰：${lightBorderRgb}`);
  assert.ok(relativeLuminance(lightPaperRgb) > 0.9, `亮模式零模糊纸页层应映射纸白：${lightPaperRgb}`);
  assert.ok(relativeLuminance(lightPaperRgb) > relativeLuminance(lightBorderRgb), '亮模式纸页层与边框层应保持区分');
});

test('DOM 边框兜底（亮转暗）：深蓝底上清晰彩色虚线边框不得被压暗覆盖', () => {
  const strong = createElementStub('strong');
  strong.__backgroundColor = 'rgb(44, 62, 80)';
  strong.__color = 'rgb(255, 255, 255)';
  strong.__borderBottomStyle = 'dotted';
  strong.__borderBottomWidth = '1px';
  strong.__borderBottomColor = 'rgb(112, 158, 204)';

  const sandbox = loadScriptSandbox({ media: [strong] });
  sandbox.document.body.__backgroundColor = 'rgb(230, 230, 230)';
  sandbox.__menuCommands['切换']();

  assert.equal(strong.style.getPropertyValue('border-bottom-color'), '', '清晰彩色虚线边框不得被压暗覆盖');
  assert.equal(strong.getAttribute('data-11ze-fallback-bd'), null);
});

test('APCA-W3 数学基准与暗色标题/描述亮度层次', () => {
  const { apcaContrast, ensureApcaContrast, transformColor } = loadScriptHooks();

  const blkOnWht = apcaContrast([0, 0, 0], [255, 255, 255]);
  const whtOnBlk = apcaContrast([255, 255, 255], [0, 0, 0]);
  const gray600OnDark = apcaContrast([75, 85, 99], [16, 16, 16]);
  assert.ok(blkOnWht >= 105 && blkOnWht <= 107, `黑字白底 Lc 应在 [105, 107]，实际 ${blkOnWht}`);
  assert.ok(whtOnBlk >= -109 && whtOnBlk <= -107, `白字黑底 Lc 应在 [-109, -107]，实际 ${whtOnBlk}`);
  assert.ok(Math.abs(gray600OnDark) < 25, `#4b5563 在 #101010 上 |Lc| 应 < 25，实际 ${gray600OnDark}`);

  const boosted = ensureApcaContrast([75, 85, 99], [16, 16, 16], 65);
  assert.ok(Math.abs(apcaContrast(boosted, [16, 16, 16])) >= 65, `ensureApcaContrast 应推升至 |Lc| >= 65，实际 ${apcaContrast(boosted, [16, 16, 16])}`);

  const title = transformColor(hexToRgb('#1f2937'), 1, 'fg', 'dark').slice(0, 3);
  const desc = transformColor(hexToRgb('#4b5563'), 1, 'fg', 'dark').slice(0, 3);
  assert.ok(Math.abs(apcaContrast(title, [16, 16, 16])) >= 92, `#1f2937 转暗后对 #101010 |Lc| 应 >= 92，实际 ${apcaContrast(title, [16, 16, 16])}`);
  assert.ok(Math.abs(apcaContrast(desc, [16, 16, 16])) >= 78, `#4b5563 转暗后对 #101010 |Lc| 应 >= 78，实际 ${apcaContrast(desc, [16, 16, 16])}`);
  assert.ok(relativeLuminance(title) > relativeLuminance(desc), `标题亮度(${relativeLuminance(title)})应严格高于描述(${relativeLuminance(desc)})`);
});

test('DOM 前景兜底：按真实有效背景执行 APCA 闭环（覆盖漏网中灰字并保护强调钮子字）', () => {
  const { apcaContrast } = loadScriptHooks();

  // 亮转暗：透明元素上中灰字（text-gray-600/700）在变暗 body 上必须被兜底推升
  const descP = createElementStub('p');
  descP.__backgroundColor = 'rgba(0, 0, 0, 0)';
  descP.__color = 'rgb(75, 85, 99)';
  const subDiv = createElementStub('div');
  subDiv.__backgroundColor = 'rgba(0, 0, 0, 0)';
  subDiv.__color = 'rgb(55, 65, 81)';

  const darkSandbox = loadScriptSandbox({ media: [descP, subDiv] });
  darkSandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  darkSandbox.__menuCommands['切换']();

  for (const [label, el] of [['text-gray-600', descP], ['text-gray-700', subDiv]]) {
    assert.equal(el.getAttribute('data-11ze-fallback-fg'), '', `${label} 应触发 APCA 前景兜底`);
    const nextRgb = parseRgbOutput(el.style.getPropertyValue('color')).slice(0, 3);
    const lc = Math.abs(apcaContrast(nextRgb, [16, 16, 16]));
    assert.ok(lc >= 65, `${label} 兜底后对 #101010 |Lc| 应 >= 65，实际 ${lc}`);
  }

  // 暗转亮：透明 p 上浅灰字在变纸白 body 上被压暗
  const lightP = createElementStub('p');
  lightP.__backgroundColor = 'rgba(0, 0, 0, 0)';
  lightP.__color = 'rgb(160, 170, 180)';

  // 暗转亮：保留强调色按钮内的透明白字 span 不得被误压暗
  const accentBtn = createElementStub('div');
  accentBtn.__backgroundColor = 'rgb(35, 134, 54)';
  accentBtn.__color = 'rgb(255, 255, 255)';
  const innerSpan = createElementStub('span');
  innerSpan.__backgroundColor = 'rgba(0, 0, 0, 0)';
  innerSpan.__color = 'rgb(255, 255, 255)';
  accentBtn.appendChild(innerSpan);

  const lightSandbox = loadScriptSandbox({ media: [lightP, accentBtn] });
  lightSandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  lightSandbox.__menuCommands['切换']();

  assert.equal(lightP.getAttribute('data-11ze-fallback-fg'), '', '暗转亮漏网浅灰字应触发兜底');
  const nextLightRgb = parseRgbOutput(lightP.style.getPropertyValue('color')).slice(0, 3);
  assert.ok(apcaContrast(nextLightRgb, [255, 255, 255]) >= 65, `暗转亮兜底后 Lc 应 >= 65，实际 ${apcaContrast(nextLightRgb, [255, 255, 255])}`);

  assert.equal(innerSpan.getAttribute('data-11ze-fallback-fg'), null, '保留强调色按钮内的透明白字不应被误改色');
  assert.equal(innerSpan.style.getPropertyValue('color'), '', '保留强调色按钮内的透明白字应保持原状');
});

test('同批次 SVG 防双反：父元素兜底改亮 color 后，currentColor SVG 不得再叠加 invert', () => {
  const actionWrap = createElementStub('div');
  actionWrap.__color = 'rgb(97, 102, 109)';
  actionWrap.__backgroundColor = 'rgba(0, 0, 0, 0)';
  const currentColorSvg = createElementStub('svg');
  const currentColorPath = createElementStub('path');
  currentColorPath.__fill = 'currentColor';
  currentColorSvg.appendChild(currentColorPath);
  actionWrap.appendChild(currentColorSvg);

  const hardcodedSvg = createElementStub('svg');
  const hardcodedPath = createElementStub('path');
  hardcodedPath.__fill = 'rgb(97, 102, 109)';
  hardcodedSvg.appendChild(hardcodedPath);

  const sandbox = loadScriptSandbox({ media: [actionWrap, hardcodedSvg] });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();

  assert.equal(actionWrap.getAttribute('data-11ze-fallback-fg'), '', '父容器应触发前景兜底改亮');
  assert.ok(relativeLuminance(parseRgbOutput(actionWrap.style.getPropertyValue('color'))) > 0.5, '父容器 color 应改为浅色');
  assert.equal(currentColorSvg.getAttribute('data-11ze-monochrome-invert'), null, 'currentColor SVG 不得再叠加 invert');
  assert.equal(hardcodedSvg.getAttribute('data-11ze-monochrome-invert'), '', '硬编码深色 SVG 仍应反色');
});

test('CORS 镜像注入后重评已反色 SVG：CSS 改亮图标撤销 invert，硬编码深色图标保留', async () => {
  const flushMicrotasks = () => new Promise((r) => setImmediate(r));
  const pending = [];
  const corsSheet = {
    href: 'https://cdn.example.com/theme.css',
    get cssRules() { throw new Error('SecurityError'); },
  };
  const cssDrivenSvg = createElementStub('svg');
  const cssDrivenPath = createElementStub('path');
  cssDrivenSvg.appendChild(cssDrivenPath);
  const hardcodedSvg = createElementStub('svg');
  const hardcodedPath = createElementStub('path');
  hardcodedPath.__fill = 'rgb(97, 102, 109)';
  hardcodedSvg.appendChild(hardcodedPath);

  const sandbox = loadScriptSandbox({
    media: [cssDrivenSvg, hardcodedSvg],
    styleSheets: [corsSheet],
    fetchImpl(url) {
      return new Promise((resolve) => {
        pending.push({ url, resolve });
      });
    },
  });
  sandbox.CSSStyleSheet = class {
    replaceSync() {
      this.cssRules = [createRuleStub({ selectorText: '.theme-icon', declarations: { color: '#61666d' } })];
    }
  };
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    const res = origCs(el);
    if (el === cssDrivenPath) {
      const hasMirror = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').length > 0;
      res.fill = hasMirror ? 'rgb(205, 209, 215)' : 'rgb(97, 102, 109)';
    }
    return res;
  };
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();

  assert.equal(cssDrivenSvg.getAttribute('data-11ze-monochrome-invert'), '', 'CORS 未返回前 cssDrivenSvg 先被反色');
  assert.equal(hardcodedSvg.getAttribute('data-11ze-monochrome-invert'), '', 'hardcodedSvg 被反色');

  pending[0].resolve({ ok: true, text: async () => '.theme-icon { color: #61666d; }' });
  await flushMicrotasks();
  await flushMicrotasks();
  sandbox.__flushFrames();

  assert.equal(cssDrivenSvg.getAttribute('data-11ze-monochrome-invert'), null, 'CORS 镜像注入改亮后应撤销 invert');
  assert.equal(hardcodedSvg.getAttribute('data-11ze-monochrome-invert'), '', '硬编码深色 SVG 仍应保留 invert');
});

test('装饰性固定背景图层双向处理：暗色压暗/亮色淡化/重扫稳态/关闭零残留/负例不误伤', () => {
  const { buildBaseCss } = loadScriptHooks();
  const darkBase = buildBaseCss('dark');
  const lightBase = buildBaseCss('light');
  assert.match(darkBase, /\[data-11ze-backdrop-dim\]\s*\{[^}]*filter:\s*brightness\(0\.13\)\s*!important/);
  assert.match(lightBase, /\[data-11ze-backdrop-dim\]\s*\{[^}]*opacity:\s*0\.08\s*!important/);
  assert.doesNotMatch(lightBase, /brightness\(0\.13\)/);

  const makeBackdrop = (overrides = {}) => {
    const el = createElementStub('div');
    el.__position = 'fixed';
    el.__pointerEvents = 'none';
    el.__zIndex = '0';
    el.__backgroundImage = 'url("https://i0.hdslb.com/bfs/static/jinkela/long/images/dynamic/bg.png@1c.avif")';
    el.__rect = { width: 1280, height: 480 };
    Object.assign(el, overrides);
    return el;
  };

  const hit = makeBackdrop();
  const withChild = makeBackdrop();
  withChild.appendChild(createElementStub('span'));
  const withText = makeBackdrop({ textContent: '水印' });
  const pointerAuto = makeBackdrop({ __pointerEvents: 'auto' });
  const highZ = makeBackdrop({ __zIndex: '100' });
  const staticPos = makeBackdrop({ __position: 'static' });
  const smallBox = makeBackdrop({ __rect: { width: 200, height: 60 } });
  const gradientOnly = makeBackdrop({ __backgroundImage: 'linear-gradient(180deg, #d3e9e8, #fff)' });
  const customFilter = makeBackdrop({ __filter: 'blur(8px)' });

  const sandbox = loadScriptSandbox({
    media: [hit, withChild, withText, pointerAuto, highZ, staticPos, smallBox, gradientOnly, customFilter],
  });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();

  assert.equal(hit.getAttribute('data-11ze-backdrop-dim'), '', '纯装饰固定背景层应打标压暗');
  for (const [label, el] of [
    ['含子节点', withChild],
    ['含文本', withText],
    ['pointer-events: auto', pointerAuto],
    ['z-index: 100', highZ],
    ['position: static', staticPos],
    ['小尺寸', smallBox],
    ['纯渐变', gradientOnly],
    ['已有 filter', customFilter],
  ]) {
    assert.equal(el.getAttribute('data-11ze-backdrop-dim'), null, `${label} 不应被打标压暗`);
  }

  // 重扫稳态：自身规则产生的 computed filter 不得剥离标记
  hit.__filter = 'brightness(0.13)';
  sandbox.__observers[0].callback([{ type: 'attributes', target: hit, attributeName: 'class' }]);
  assert.equal(hit.getAttribute('data-11ze-backdrop-dim'), '', '重扫不得剥离自身压暗标记');

  // 关闭零残留
  sandbox.__menuCommands['切换']();
  assert.equal(hit.getAttribute('data-11ze-backdrop-dim'), null, '关闭后应移除压暗标记');

  // 暗转亮模式命中淡化且关闭零残留
  const lightHit = makeBackdrop();
  const lightSandbox = loadScriptSandbox({ media: [lightHit] });
  lightSandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  lightSandbox.__menuCommands['切换']();
  assert.equal(lightHit.getAttribute('data-11ze-backdrop-dim'), '', '暗转亮模式应对纯装饰固定背景层打标淡化');
  lightSandbox.__menuCommands['切换']();
  assert.equal(lightHit.getAttribute('data-11ze-backdrop-dim'), null, '暗转亮关闭后应移除淡化标记');
});

test('过渡态防双反：含 color/fill transition 的按钮在开启与关闭再开启时不误触发兜底和 SVG invert，且无残留冻结样式', () => {
  const hasFreezeStyle = (head) => head.querySelectorAll('style').some((s) => /transition:\s*none\s*!important/.test(s.textContent || ''));

  // 场景 A：镜像样式 + ON-1 -> OFF -> ON-2 循环
  const btn = createElementStub('a');
  btn.className = 'btn';
  btn.__backgroundColor = 'rgba(0, 0, 0, 0)';
  const svg = createElementStub('svg');
  const svgPath = createElementStub('path');
  svgPath.__fill = 'currentColor';
  svg.appendChild(svgPath);
  btn.appendChild(svg);

  const sheet = {
    cssRules: [createRuleStub({ selectorText: '.btn', declarations: { color: '#1f2328' } })],
  };
  const sandbox = loadScriptSandbox({ media: [btn], styleSheets: [sheet] });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';

  let committedBtnColor = 'rgb(31, 35, 40)';
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    const mirrorExists = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').some((s) => /\.btn\s*\{/.test(s.textContent || ''));
    const targetBtnColor = mirrorExists ? 'rgb(230, 234, 239)' : 'rgb(31, 35, 40)';
    if (hasFreezeStyle(sandbox.document.head)) committedBtnColor = targetBtnColor;
    if (el === btn) {
      return { ...origCs(el), color: el.style.getPropertyValue('color') || committedBtnColor };
    }
    if (el === svgPath) {
      return { ...origCs(el), fill: btn.style.getPropertyValue('color') || committedBtnColor };
    }
    return origCs(el);
  };

  // ON-1
  sandbox.__menuCommands['切换']();
  assert.equal(btn.getAttribute('data-11ze-fallback-fg'), null, 'ON-1 含 transition 按钮不应误触发 fg 兜底');
  assert.equal(svg.getAttribute('data-11ze-monochrome-invert'), null, 'ON-1 子 currentColor SVG 不应被反色');
  assert.equal(hasFreezeStyle(sandbox.document.head), false, 'ON-1 返回后不得残留冻结样式');

  // OFF
  sandbox.__menuCommands['切换']();
  assert.equal(hasFreezeStyle(sandbox.document.head), false, 'OFF 返回后不得残留冻结样式');

  // ON-2
  sandbox.__menuCommands['切换']();
  assert.equal(btn.getAttribute('data-11ze-fallback-fg'), null, 'ON-2 含 transition 按钮不应误触发 fg 兜底');
  assert.equal(svg.getAttribute('data-11ze-monochrome-invert'), null, 'ON-2 子 currentColor SVG 不应被反色');
  assert.equal(hasFreezeStyle(sandbox.document.head), false, 'ON-2 返回后不得残留冻结样式');

  // 场景 B：增量 DOM 中 planFgFallback 改色带 transition 的父元素 + 子 currentColor SVG
  const dynBtn = createElementStub('a');
  dynBtn.__backgroundColor = 'rgba(0, 0, 0, 0)';
  const dynSvg = createElementStub('svg');
  const dynPath = createElementStub('path');
  dynPath.__fill = 'currentColor';
  dynSvg.appendChild(dynPath);
  dynBtn.appendChild(dynSvg);

  let committedDynColor = 'rgb(31, 35, 40)';
  const prevCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    const inlineColor = dynBtn.style.getPropertyValue('color');
    const targetDynColor = inlineColor || 'rgb(31, 35, 40)';
    if (hasFreezeStyle(sandbox.document.head)) committedDynColor = targetDynColor;
    if (el === dynBtn) return { ...prevCs(el), color: committedDynColor };
    if (el === dynPath) return { ...prevCs(el), fill: committedDynColor };
    return prevCs(el);
  };

  sandbox.document.body.appendChild(dynBtn);
  sandbox.__observers[0].callback([{
    type: 'childList',
    target: sandbox.document.body,
    addedNodes: [dynBtn],
    removedNodes: [],
  }]);
  assert.equal(dynBtn.getAttribute('data-11ze-fallback-fg'), '', '增量无镜像按钮应触发 fg 兜底');
  assert.equal(dynSvg.getAttribute('data-11ze-monochrome-invert'), null, '增量 transition 父元素改色后子 currentColor SVG 不应被反色');
  assert.equal(hasFreezeStyle(sandbox.document.head), false, '增量回调返回后不得残留冻结样式');
});

test('性能与能耗契约：持续运行零空转（叶子节点移除、高频动画、无关元素与属性）', () => {
  const leafUntracked = createElementStub('span');
  const leafTracked = createElementStub('span');
  leafTracked.__backgroundColor = 'rgb(20, 20, 20)';
  const container = createElementStub('div');
  const containerChild = createElementStub('span');
  container.appendChild(containerChild);
  const animEl = createElementStub('div');
  animEl.style.setProperty('background-color', '#121212', '');
  animEl.__backgroundColor = 'rgb(18, 18, 18)';
  const video = createElementStub('video');
  const plainDiv = createElementStub('div');

  const scheduled = [];
  const sandbox = loadScriptSandbox({
    media: [leafUntracked, leafTracked, container, animEl, video, plainDiv],
    autoFlushFrames: false,
  });
  sandbox.requestAnimationFrame = (cb) => {
    scheduled.push(cb);
    return scheduled.length;
  };
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();

  const obs = sandbox.__observers[0];
  let csReads = 0;
  let styleAttrGets = 0;
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    csReads++;
    return origCs(el);
  };
  const origGetAttr = animEl.getAttribute.bind(animEl);
  animEl.getAttribute = (name) => {
    if (name === 'style') styleAttrGets++;
    return origGetAttr(name);
  };

  assert.equal(leafTracked.getAttribute('data-11ze-fallback-bg'), '');
  scheduled.length = 0;
  csReads = 0;

  // 1. 移除普通叶子节点与已跟踪叶子节点不调度 rAF
  leafUntracked.remove();
  leafTracked.remove();
  obs.callback([
    { type: 'childList', target: sandbox.document.body, addedNodes: [], removedNodes: [leafUntracked, leafTracked] },
  ]);
  assert.equal(scheduled.length, 0, '移除叶子节点不得调度 rAF');

  // 2. 移除带子树容器在未达节流阈值时不立即每帧空转 rAF
  container.remove();
  obs.callback([
    { type: 'childList', target: sandbox.document.body, addedNodes: [], removedNodes: [container] },
  ]);
  assert.equal(scheduled.length, 0, '单次移除容器未达节流阈值时不得调度 rAF');

  // 3. 含颜色内联样式元素做高频非颜色 style 动画：零 getAttribute('style')、零 rAF、零 getComputedStyle
  for (let i = 0; i < 10; i++) {
    animEl.style.setProperty('transform', `translateX(${i}px)`, '');
    obs.callback([{ type: 'attributes', attributeName: 'style', target: animEl }]);
  }
  assert.equal(styleAttrGets, 0, '高频非颜色 style 动画不得调用 getAttribute("style")');
  assert.equal(scheduled.length, 0, '高频非颜色 style 动画不得调度 rAF');
  assert.equal(csReads, 0, '高频非颜色 style 动画不得读取 getComputedStyle');

  // 4. video class 变更、插入 video、非 SVG 元素 fill/stroke 变更均不调度 rAF
  const addedVideo = createElementStub('video');
  obs.callback([
    { type: 'attributes', attributeName: 'class', target: video },
    { type: 'childList', target: sandbox.document.body, addedNodes: [addedVideo], removedNodes: [] },
    { type: 'attributes', attributeName: 'fill', target: plainDiv },
    { type: 'attributes', attributeName: 'stroke', target: plainDiv },
  ]);
  assert.equal(scheduled.length, 0, '无关元素与非 SVG fill/stroke 变更不得调度 rAF');
});

test('性能契约：关→再开复用持久化样式表缓存，characterData 与规则数变化仍失效', () => {
  let walkCount = 0;
  const wrapRule = (rule) => {
    const sel = rule.selectorText;
    return Object.defineProperty({ ...rule }, 'selectorText', {
      get: () => { walkCount++; return sel; },
      enumerable: true,
    });
  };
  const rules = [wrapRule(createRuleStub({ selectorText: '.persist', declarations: { 'background-color': '#121212', color: '#ffffff' } }))];
  const styleEl = createElementStub('style');
  const sheet = { ownerNode: styleEl, get cssRules() { return rules; } };
  styleEl.sheet = sheet;

  const sandbox = loadScriptSandbox({ styleSheets: [sheet] });
  sandbox.document.head.appendChild(styleEl);
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';

  sandbox.__menuCommands['切换']();
  const walkAfterFirstOpen = walkCount;
  assert.ok(walkAfterFirstOpen > 0, '首次开启应解析样式表');

  // 关闭再开：未变更样式表不应重新遍历规则
  sandbox.__menuCommands['切换']();
  sandbox.__menuCommands['切换']();
  assert.equal(walkCount, walkAfterFirstOpen, '关→再开应复用持久化样式表缓存，不重遍历规则');
  const mirrors = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]');
  assert.ok(mirrors.some((s) => /\.persist\s*\{/.test(s.textContent)), '复用缓存后仍应正确挂载镜像样式表');

  // characterData 变更后必须失效并重解析
  const textNode = { nodeType: 3, parentElement: styleEl };
  sandbox.__observers[0].callback([{ type: 'characterData', target: textNode }]);
  assert.ok(walkCount > walkAfterFirstOpen, 'characterData 变更应失效持久化缓存');
  const walkAfterCharData = walkCount;

  // 规则数变化后必须失效并重解析
  rules.push(createRuleStub({ selectorText: '.persist-2', declarations: { color: '#cccccc' } }));
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.head, addedNodes: [createElementStub('style')], removedNodes: [] }]);
  assert.ok(walkCount > walkAfterCharData, '规则数变化应失效持久化缓存');
  assert.match(sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').map((s) => s.textContent).join('\n'), /\.persist-2\s*\{/);
});

test('性能契约：跨 Chunk 共享祖先背景、精准触发冻结、borderStyle/backgroundImage/scrollbarColor 少读', () => {
  // 1. 跨 Chunk 共享祖先有效背景
  const ancestor = createElementStub('section');
  ancestor.__backgroundColor = 'rgb(15, 20, 30)';
  const many = [];
  for (let i = 0; i < 300; i++) {
    const child = createElementStub('p');
    child.__backgroundColor = 'rgba(0, 0, 0, 0)';
    child.__color = 'rgb(200, 205, 210)';
    ancestor.appendChild(child);
    many.push(child);
  }
  const scheduled = [];
  const sandbox = loadScriptSandbox({ media: [ancestor, ...many], autoFlushFrames: false });
  sandbox.requestAnimationFrame = (cb) => { scheduled.push(cb); return scheduled.length; };
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';

  let ancestorCsReads = 0;
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    if (el === ancestor) ancestorCsReads++;
    return origCs(el);
  };
  let perfNow = 0;
  sandbox.performance = { now() { perfNow += 20; return perfNow; } };
  sandbox.__menuCommands['切换']();
  while (scheduled.length) scheduled.shift()();
  assert.equal(ancestorCsReads, 1, `祖先 getComputedStyle 应在跨 chunk 扫描中只读 1 次，实际 ${ancestorCsReads}`);

  // 2. 仅修改背景色或非 SVG 祖先文字色时，不挂载 data-11ze-freeze
  let freezeMounts = 0;
  const origAppend = sandbox.document.head.appendChild.bind(sandbox.document.head);
  sandbox.document.head.appendChild = (node) => {
    if (node.hasAttribute?.('data-11ze-freeze')) freezeMounts++;
    return origAppend(node);
  };
  const unrelatedCard = createElementStub('div');
  unrelatedCard.__backgroundColor = 'rgb(20, 24, 32)';
  unrelatedCard.__color = 'rgb(150, 155, 160)';
  const unrelatedSvg = createElementStub('svg');
  const unrelatedPath = createElementStub('path');
  unrelatedPath.__fill = 'rgb(255, 255, 255)';
  unrelatedSvg.appendChild(unrelatedPath);
  sandbox.document.body.appendChild(unrelatedCard);
  sandbox.document.body.appendChild(unrelatedSvg);
  sandbox.__observers[0].callback([{
    type: 'childList',
    target: sandbox.document.body,
    addedNodes: [unrelatedCard, unrelatedSvg],
    removedNodes: [],
  }]);
  while (scheduled.length) scheduled.shift()();
  assert.equal(freezeMounts, 0, '同批未修改任何 SVG 祖先 color 时不应挂载全页冻结样式');

  // 3. borderStyle: 'none' 跳过四边读取；backgroundImage 与 scrollbarColor 各最多读 1 次
  const getters = { borderSide: 0, bgImage: 0, scrollColor: 0 };
  const probe = createElementStub('div');
  probe.__backgroundColor = 'rgb(240, 242, 245)';
  const prevCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    const base = prevCs(el);
    if (el !== probe) return base;
    return new Proxy({ ...base, borderStyle: 'none', scrollbarColor: 'auto', backgroundImage: 'none' }, {
      get(t, p) {
        if (typeof p === 'string' && /^border(?:Top|Right|Bottom|Left)(?:Style|Width|Color)$/.test(p)) getters.borderSide++;
        if (p === 'backgroundImage') getters.bgImage++;
        if (p === 'scrollbarColor') getters.scrollColor++;
        return t[p];
      },
    });
  };
  sandbox.document.body.appendChild(probe);
  sandbox.__observers[0].callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [probe], removedNodes: [] }]);
  while (scheduled.length) scheduled.shift()();
  assert.equal(getters.borderSide, 0, `borderStyle: none 时应跳过四边读取，实际 ${getters.borderSide}`);
  assert.ok(getters.bgImage <= 1, `backgroundImage 每元素至多读 1 次，实际 ${getters.bgImage}`);
  assert.ok(getters.scrollColor <= 1, `scrollbarColor 每元素至多读 1 次，实际 ${getters.scrollColor}`);
});

test('性能契约：SheetRewriter 跳过非颜色自定义属性，且 window.load 同向不重复全页扫描', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  const css = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: ':root',
      declarations: {
        '--space-4': '16px',
        '--ease': 'cubic-bezier(0.4, 0, 0.2, 1)',
        '--shift': 'translateX(var(--x))',
        '--ratio': 'calc(var(--base) * 2)',
        '--bg': '#121212',
        '--alias': 'var(--bg)',
        '--shadow-val': '0 2px 4px var(--sh)',
      },
    }),
  ], 'light');

  assert.doesNotMatch(css, /--11ze-[a-z]+--space-4/);
  assert.doesNotMatch(css, /--11ze-[a-z]+--ease/);
  assert.doesNotMatch(css, /--11ze-[a-z]+--shift/);
  assert.doesNotMatch(css, /--11ze-[a-z]+--ratio/);
  assert.match(css, /--11ze-bg--bg:/);
  assert.match(css, /--11ze-bg--alias:/);
  assert.match(css, /--11ze-bg--shadow-val:/);

  // window.load 复检同向且无新样式表时不重复全页扫描 DOM
  const item = createElementStub('div');
  item.__backgroundColor = 'rgba(0, 0, 0, 0)';
  item.__color = 'rgb(31, 41, 55)';
  const sandbox = loadScriptSandbox({
    storage: createStorageStub({ '11ze_color_mode_switch_reverse_color_mode': 'true' }),
    readyState: 'loading',
    media: [item],
  });
  sandbox.document.documentElement.__backgroundColor = 'rgba(0, 0, 0, 0)';
  sandbox.document.body.__backgroundColor = 'rgba(0, 0, 0, 0)';
  sandbox.document.readyState = 'interactive';
  sandbox.__domListeners.get('DOMContentLoaded')();

  let itemCsReads = 0;
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    if (el === item) itemCsReads++;
    return origCs(el);
  };
  sandbox.document.readyState = 'complete';
  sandbox.__windowListeners.get('load')?.();
  assert.equal(itemCsReads, 0, `window.load 同向且无新样式表时不应重复扫描已有 DOM 节点，实际 ${itemCsReads}`);
});

test('性能契约：大页面块级视口惰性扫描（首屏同步、离屏延迟、相交展开、移除与关闭零泄漏）', () => {
  const sections = [];
  for (let i = 0; i < 40; i++) {
    const sec = createElementStub('section');
    sec.__backgroundColor = 'rgb(20, 24, 30)';
    for (let j = 0; j < 15; j++) {
      const child = createElementStub('div');
      child.__backgroundColor = 'rgb(24, 28, 36)';
      sec.appendChild(child);
    }
    sections.push(sec);
  }

  let ioCallback = null;
  let ioDisconnected = false;
  const ioObserved = new Set();
  const ioUnobserved = [];
  const ioOptions = [];
  class FakeIntersectionObserver {
    constructor(cb, opts) {
      ioCallback = cb;
      ioOptions.push(opts);
    }
    observe(el) { ioObserved.add(el); }
    unobserve(el) { ioObserved.delete(el); ioUnobserved.push(el); }
    disconnect() { ioDisconnected = true; ioObserved.clear(); }
  }

  const scheduled = [];
  const sandbox = loadScriptSandbox({ media: sections, autoFlushFrames: false });
  sandbox.IntersectionObserver = FakeIntersectionObserver;
  sandbox.requestAnimationFrame = (cb) => { scheduled.push(cb); return scheduled.length; };
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';

  const csCountByEl = new Map();
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    csCountByEl.set(el, (csCountByEl.get(el) ?? 0) + 1);
    return origCs(el);
  };

  sandbox.__menuCommands['切换']();
  while (scheduled.length) scheduled.shift()();

  assert.ok(ioCallback, '超出首屏预算时应创建 IntersectionObserver');
  assert.equal(ioOptions[0]?.rootMargin, '600px 0px');
  assert.equal(sections[0].getAttribute('data-11ze-fallback-bg'), '', '首屏区块应立即完成改色');
  assert.equal(sections[0].children[0].getAttribute('data-11ze-fallback-bg'), '', '首屏子节点应立即完成改色');
  assert.ok(ioObserved.has(sections[35]), '离屏后部 section[35] 应进入 IntersectionObserver');
  assert.ok(ioObserved.has(sections[39]), '离屏后部 section[39] 应进入 IntersectionObserver');
  assert.equal(csCountByEl.get(sections[35].children[0]) ?? 0, 0, '离屏 section[35] 子节点不应被读取 getComputedStyle');
  assert.equal(sections[35].getAttribute('data-11ze-fallback-bg'), null, '离屏 section[35] 不应提前改色');

  // 手动触发 section[35] 进入视口
  ioCallback([{ target: sections[35], isIntersecting: true }]);
  while (scheduled.length) scheduled.shift()();

  assert.equal(ioObserved.has(sections[35]), false, '相交展开后应 unobserve section[35]');
  assert.ok(ioUnobserved.includes(sections[35]));
  assert.equal(sections[35].getAttribute('data-11ze-fallback-bg'), '', 'section[35] 相交后应完成改色');
  assert.equal(sections[35].children[0].getAttribute('data-11ze-fallback-bg'), '', 'section[35] 子节点相交后应完成改色');
  assert.equal(csCountByEl.get(sections[39].children[0]) ?? 0, 0, '未相交 section[39] 子节点仍应为 0 次读取');

  // 移除仍在待观察集合中的 section[38] 自动 unobserve
  const obs = sandbox.__observers[0];
  assert.ok(ioObserved.has(sections[38]));
  sections[38].remove();
  obs.callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [], removedNodes: [sections[38]] }]);
  assert.equal(ioObserved.has(sections[38]), false, '被移除的待观察区块应自动 unobserve');

  // 关闭切换：disconnect 且无残留标记
  sandbox.__menuCommands['切换']();
  assert.equal(ioDisconnected, true, '关闭切换应调用 IntersectionObserver.disconnect()');
  assert.equal(sections[0].getAttribute('data-11ze-fallback-bg'), null);
  assert.equal(sections[35].getAttribute('data-11ze-fallback-bg'), null);
});

test('性能契约：边框无简写 borderStyle 时惰性读取 Width/Color', () => {
  const counts = { width: 0, color: 0, otherWidth: 0, otherColor: 0 };
  const makeBorderStub = (bottomSolid) => {
    const el = createElementStub('div');
    el.__backgroundColor = 'rgb(240, 242, 245)';
    el.__bottomSolid = bottomSolid;
    return el;
  };
  const noneEl = makeBorderStub(false);
  const bottomOnlyEl = makeBorderStub(true);

  const sandbox = loadScriptSandbox({ media: [noneEl, bottomOnlyEl] });
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    const base = origCs(el);
    if (el !== noneEl && el !== bottomOnlyEl) return base;
    const raw = {
      ...base,
      borderTopStyle: 'none',
      borderRightStyle: 'none',
      borderBottomStyle: el.__bottomSolid ? 'solid' : 'none',
      borderLeftStyle: 'none',
      borderTopWidth: '0px',
      borderRightWidth: '0px',
      borderBottomWidth: el.__bottomSolid ? '1px' : '0px',
      borderLeftWidth: '0px',
      borderTopColor: 'rgb(0, 0, 0)',
      borderRightColor: 'rgb(0, 0, 0)',
      borderBottomColor: 'rgb(220, 225, 230)',
      borderLeftColor: 'rgb(0, 0, 0)',
    };
    delete raw.borderStyle;
    return new Proxy(raw, {
      get(t, p) {
        if (el === noneEl) {
          if (typeof p === 'string' && /^border(?:Top|Right|Bottom|Left)Width$/.test(p)) counts.width++;
          if (typeof p === 'string' && /^border(?:Top|Right|Bottom|Left)Color$/.test(p)) counts.color++;
        } else {
          if (typeof p === 'string' && /^border(?:Top|Right|Left)Width$/.test(p)) counts.otherWidth++;
          if (typeof p === 'string' && /^border(?:Top|Right|Left)Color$/.test(p)) counts.otherColor++;
        }
        return t[p];
      },
    });
  };
  sandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  sandbox.__menuCommands['切换']();

  assert.equal(counts.width, 0, `四边全 none 时不应读取 border*Width，实际 ${counts.width}`);
  assert.equal(counts.color, 0, `四边全 none 时不应读取 border*Color，实际 ${counts.color}`);
  assert.equal(counts.otherWidth, 0, `仅底边 solid 时不应读取其他三边 Width，实际 ${counts.otherWidth}`);
  assert.equal(counts.otherColor, 0, `仅底边 solid 时不应读取其他三边 Color，实际 ${counts.otherColor}`);
});

test('性能契约：SheetRewriter 对纯布局规则零 selectorText 读取，含颜色规则至多读 1 次', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();
  let layoutSelectorReads = 0;
  const coloredReads = [];

  const makeRule = (sel, decls, onRead) => {
    const base = createRuleStub({ selectorText: sel, declarations: decls });
    return Object.defineProperty(base, 'selectorText', {
      get: () => { onRead(); return sel; },
      enumerable: true,
    });
  };

  const rules = [];
  for (let i = 0; i < 50; i++) {
    rules.push(makeRule(`.layout-${i}`, { display: 'flex', margin: '8px', padding: '12px' }, () => { layoutSelectorReads++; }));
  }
  for (let i = 0; i < 5; i++) {
    coloredReads.push(0);
    const idx = i;
    rules.push(makeRule(`.colored-${i}`, { 'background-color': '#121212', color: '#ffffff' }, () => { coloredReads[idx]++; }));
  }

  const css = rewriteStyleSheetRules(rules, 'light');
  assert.match(css, /\.colored-0\s*\{/);
  assert.doesNotMatch(css, /\.layout-0\s*\{/);
  assert.equal(layoutSelectorReads, 0, `纯布局规则不应读取 selectorText，实际 ${layoutSelectorReads}`);
  for (let i = 0; i < coloredReads.length; i++) {
    assert.ok(coloredReads[i] <= 1, `含颜色规则 .colored-${i} 的 selectorText 应最多读 1 次，实际 ${coloredReads[i]}`);
  }
});

test('回归 F：SheetRewriter 裁剪与持久化缓存边界（角度单位 HSL、复合值、紧凑多色、纯跨域 @import、关→开更新）', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const { rewriteStyleSheetRules } = loadScriptHooks();

  // #7: 带角度单位的裸 HSL 三元组
  const angleCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: ':root',
      declarations: {
        '--bg-deg': '220deg 14% 96%',
        '--bg-turn': '0.6turn 14% 96%',
        '--bg-rad': '3.8rad 14% 96%',
        '--bg-grad': '240grad 14% 96%',
      },
    }),
  ], 'dark');
  for (const name of ['--bg-deg', '--bg-turn', '--bg-rad', '--bg-grad']) {
    assert.match(angleCss, new RegExp(`--11ze-bg${name}:`), `${name} 应生成背景分身`);
    assert.match(angleCss, new RegExp(`--11ze-fg${name}:`), `${name} 应生成前景分身`);
    assert.match(angleCss, new RegExp(`--11ze-bd${name}:`), `${name} 应生成边框分身`);
  }

  // #8: url()/calc() 开头的复合颜色值（含 var() 与 rgba()/hsla()）
  const compoundCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: ':root',
      declarations: {
        '--hero-bg': 'url(/noise.png), var(--surface)',
        '--card-border': 'calc(var(--bw) * 1px) solid var(--line)',
        '--shadow-calc': 'calc(var(--dx) * 1px) 0 4px rgba(255, 255, 255, 0.8)',
      },
    }),
  ], 'dark');
  assert.match(compoundCss, /--11ze-bg--hero-bg:\s*url\(\/noise\.png\),\s*var\(--11ze-bg--surface/);
  assert.match(compoundCss, /--11ze-bd--card-border:\s*calc\(var\(--bw\) \* 1px\) solid var\(--11ze-bd--line/);
  assert.match(compoundCss, /--11ze-bg--shadow-calc:\s*calc\(var\(--dx\) \* 1px\) 0 4px rgba\(16, 16, 16, 0\.8\)/);

  // #9: <=9 字符紧凑多色值
  const compactCss = rewriteStyleSheetRules([
    createRuleStub({
      selectorText: ':root',
      declarations: {
        '--grad-stops': '#fff,#eee',
        '--pair-named': '#fff,red',
        '--pair-nl': '#fff\n#eee',
      },
    }),
  ], 'dark');
  assert.match(compactCss, /--11ze-bg--grad-stops:\s*rgb\(16, 16, 16\),rgb\(/);
  assert.match(compactCss, /--11ze-bg--pair-named:\s*rgb\(16, 16, 16\),/);
  assert.match(compactCss, /--11ze-bg--pair-nl:\s*rgb\(16, 16, 16\)\nrgb\(/);

  // #4: 纯跨域 @import 样式表关→再开后仍重新挂载镜像
  const styleOwner = createElementStub('style');
  const wrapperSheet = {
    ownerNode: styleOwner,
    cssRules: [{
      type: 3,
      href: 'https://cdn.example.com/theme.css',
      media: { mediaText: '' },
      styleSheet: {
        href: 'https://cdn.example.com/theme.css',
        get cssRules() { throw new Error('SecurityError'); },
      },
    }],
  };
  styleOwner.sheet = wrapperSheet;
  const corsSandbox = loadScriptSandbox({
    styleSheets: [wrapperSheet],
    fetchImpl: async () => ({ ok: true, text: async () => '.cdn-card { background-color: #ffffff; }' }),
  });
  corsSandbox.CSSStyleSheet = class {
    replaceSync() {
      this.cssRules = [createRuleStub({ selectorText: '.cdn-card', declarations: { 'background-color': '#ffffff' } })];
    }
  };
  corsSandbox.document.head.appendChild(styleOwner);
  corsSandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  const readMirrors = (sb) => sb.document.head.querySelectorAll('style[data-11ze-mirror]').map((s) => s.textContent);
  corsSandbox.__menuCommands['切换']();
  await flush();
  assert.match(readMirrors(corsSandbox).join('\n'), /\.cdn-card\s*\{/);
  corsSandbox.__menuCommands['切换']();
  corsSandbox.__menuCommands['切换']();
  await flush();
  assert.match(readMirrors(corsSandbox).join('\n'), /\.cdn-card\s*\{/, '纯跨域 @import 关→再开后应重新挂载镜像');

  // #5: 关闭期间 adoptedStyleSheets 与 <style> 同规则数变更颜色，再开应反映新颜色
  let adoptedBg = '#ffffff';
  const adoptedSheet = {
    get cssRules() {
      return [createRuleStub({ selectorText: '.adopted-btn', declarations: { 'background-color': adoptedBg } })];
    },
  };
  let inlineStyleBg = '#ffffff';
  const inlineStyleEl = createElementStub('style');
  inlineStyleEl.textContent = '.inline-btn { background-color: #ffffff; }';
  const inlineSheet = {
    ownerNode: inlineStyleEl,
    get cssRules() {
      return [createRuleStub({ selectorText: '.inline-btn', declarations: { 'background-color': inlineStyleBg } })];
    },
  };
  inlineStyleEl.sheet = inlineSheet;
  const updateSandbox = loadScriptSandbox({
    styleSheets: [inlineSheet],
    adoptedStyleSheets: [adoptedSheet],
  });
  updateSandbox.document.head.appendChild(inlineStyleEl);
  updateSandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  updateSandbox.__menuCommands['切换']();
  assert.match(readMirrors(updateSandbox).join('\n'), /\.adopted-btn\s*\{\s*background-color:\s*rgb\(16, 16, 16\)/);
  assert.match(readMirrors(updateSandbox).join('\n'), /\.inline-btn\s*\{\s*background-color:\s*rgb\(16, 16, 16\)/);

  updateSandbox.__menuCommands['切换']();
  adoptedBg = '#2563eb';
  inlineStyleBg = '#2563eb';
  inlineStyleEl.textContent = '.inline-btn { background-color: #2563eb; }';
  updateSandbox.__menuCommands['切换']();
  const reopenedCss = readMirrors(updateSandbox).join('\n');
  assert.match(reopenedCss, /\.adopted-btn\s*\{\s*background-color:\s*rgb\(37, 99, 235\)/, 'adoptedStyleSheets 同规则数变更再开应生效');
  assert.match(reopenedCss, /\.inline-btn\s*\{\s*background-color:\s*rgb\(37, 99, 235\)/, '<style> 同规则数文本变更再开应生效');
});

test('回归 G：视口惰性扫描、Shadow DOM 与跨帧有效背景边界', () => {
  const makeFakeIO = () => {
    const state = { cb: null, observed: new Set() };
    class FakeIO {
      constructor(cb) { state.cb = cb; }
      observe(el) { state.observed.add(el); }
      unobserve(el) { state.observed.delete(el); }
      disconnect() { state.observed.clear(); }
    }
    return { state, FakeIO };
  };

  // #1: 单子容器下钻不得丢弃节点（main、button>svg、p>a）
  const header = createElementStub('header');
  for (let i = 0; i < 260; i++) header.appendChild(createElementStub('span'));
  const main = createElementStub('main');
  main.__backgroundColor = 'rgb(20, 24, 30)';
  const list = createElementStub('div');
  list.__backgroundColor = 'rgb(20, 24, 30)';
  list.appendChild(createElementStub('div'));
  list.appendChild(createElementStub('div'));
  main.appendChild(list);
  const iconBtn = createElementStub('button');
  iconBtn.__backgroundColor = 'rgb(22, 27, 34)';
  iconBtn.__color = 'rgb(255, 255, 255)';
  const btnSvg = createElementStub('svg');
  const btnPath = createElementStub('path');
  btnPath.__fill = 'currentColor';
  btnSvg.appendChild(btnPath);
  iconBtn.appendChild(btnSvg);
  const para = createElementStub('p');
  para.__backgroundColor = 'rgb(22, 27, 34)';
  para.__color = 'rgb(230, 237, 243)';
  para.appendChild(createElementStub('a'));

  const io1 = makeFakeIO();
  const s1 = loadScriptSandbox({ media: [header, main, iconBtn, para] });
  s1.IntersectionObserver = io1.FakeIO;
  const origCs1 = s1.getComputedStyle;
  s1.getComputedStyle = (el) => {
    const res = origCs1(el);
    if (el === btnPath) res.fill = iconBtn.style.getPropertyValue('color') || iconBtn.__color;
    return res;
  };
  s1.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  s1.__menuCommands['切换']();
  if (io1.state.observed.size > 0) {
    io1.state.cb([...io1.state.observed].map((target) => ({ target, isIntersecting: true })));
    s1.__flushFrames();
  }
  assert.equal(main.getAttribute('data-11ze-fallback-bg'), '', 'main 单子容器不得被丢弃');
  assert.equal(iconBtn.getAttribute('data-11ze-fallback-bg'), '', 'button>svg 不得被丢弃');
  assert.equal(btnSvg.getAttribute('data-11ze-monochrome-invert'), null, 'button 改暗字后子 currentColor SVG 不得反色');
  assert.equal(para.getAttribute('data-11ze-fallback-bg'), '', 'p>a 不得被丢弃');

  // #3: 离屏延迟区块内动态插入节点不得按未改色背景锁死错误前景色
  const filler = [];
  for (let i = 0; i < 260; i++) filler.push(createElementStub('div'));
  const deferredSec = createElementStub('section');
  deferredSec.__backgroundColor = 'rgb(20, 24, 30)';
  deferredSec.appendChild(createElementStub('span'));
  deferredSec.appendChild(createElementStub('span'));
  const io2 = makeFakeIO();
  const s2 = loadScriptSandbox({ media: [...filler, deferredSec] });
  s2.IntersectionObserver = io2.FakeIO;
  s2.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  s2.__menuCommands['切换']();
  assert.ok(io2.state.observed.has(deferredSec));
  const dynamicP = createElementStub('p');
  dynamicP.__backgroundColor = 'rgba(0, 0, 0, 0)';
  dynamicP.__color = 'rgb(20, 23, 26)';
  deferredSec.appendChild(dynamicP);
  s2.__observers[0].callback([{ type: 'childList', target: deferredSec, addedNodes: [dynamicP], removedNodes: [] }]);
  io2.state.cb([{ target: deferredSec, isIntersecting: true }]);
  s2.__flushFrames();
  assert.equal(deferredSec.getAttribute('data-11ze-fallback-bg'), '', '延迟区块相交展开后应完成背景改色');
  assert.equal(dynamicP.style.getPropertyValue('color'), '', '延迟区块展开后深字配纸白底不应被锁成浅灰字');
  assert.equal(dynamicP.getAttribute('data-11ze-fallback-fg'), null);

  // #10: findAffectedSvgs 跨越 ShadowRoot 宿主边界触发冻结与防双反
  const s3 = loadScriptSandbox();
  s3.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  const host = createElementStub('icon-button');
  host.__backgroundColor = 'rgb(20, 24, 30)';
  host.__color = 'rgb(255, 255, 255)';
  let freezeInShadow = 0;
  const shadowRoot = {
    nodeType: 11,
    host,
    styleSheets: [],
    adoptedStyleSheets: [],
    children: [],
    appendChild(c) {
      if (c.hasAttribute?.('data-11ze-freeze')) freezeInShadow++;
      this.children.push(c);
      c.parentElement = null;
      c.parentNode = this;
      c.isConnected = true;
    },
    querySelectorAll() { return []; },
  };
  const shSvg = createElementStub('svg');
  const shPath = createElementStub('path');
  shPath.__fill = 'currentColor';
  shSvg.appendChild(shPath);
  shadowRoot.appendChild(shSvg);
  host.shadowRoot = shadowRoot;
  const origCs3 = s3.getComputedStyle;
  s3.getComputedStyle = (el) => {
    const res = origCs3(el);
    if (el === shPath) {
      const frozen = shadowRoot.children.some((c) => c.hasAttribute?.('data-11ze-freeze'));
      res.fill = frozen ? (host.style.getPropertyValue('color') || host.__color) : host.__color;
    }
    return res;
  };
  s3.__menuCommands['切换']();
  s3.document.body.appendChild(host);
  s3.__observers[0].callback([{ type: 'childList', target: s3.document.body, addedNodes: [host], removedNodes: [] }]);
  assert.ok(freezeInShadow >= 1, 'host 改写 color 时应在 shadowRoot 挂载过渡冻结');
  assert.equal(shSvg.getAttribute('data-11ze-monochrome-invert'), null, 'Shadow DOM 内 currentColor SVG 不得双反');

  // #11: 离屏延迟区块内的 Shadow Host 相交展开时冻结过渡后再挂载镜像样式表
  const filler4 = [];
  for (let i = 0; i < 260; i++) filler4.push(createElementStub('div'));
  const defSec4 = createElementStub('section');
  const host4 = createElementStub('my-widget');
  const shStyle4 = createElementStub('style');
  const shSheet4 = { ownerNode: shStyle4, cssRules: [createRuleStub({ selectorText: '.btn', declarations: { color: '#111111' } })] };
  let mirrorFrozen4 = null;
  const sr4 = {
    nodeType: 11,
    host: host4,
    styleSheets: [shSheet4],
    adoptedStyleSheets: [],
    children: [shStyle4],
    appendChild(c) {
      if (c.hasAttribute?.('data-11ze-mirror')) {
        mirrorFrozen4 = this.children.some((x) => x.hasAttribute?.('data-11ze-freeze'));
      }
      this.children.push(c);
      c.parentElement = null;
      c.parentNode = this;
      c.isConnected = true;
    },
    querySelectorAll() { return [shStyle4]; },
  };
  shStyle4.parentNode = sr4;
  shStyle4.after = (n) => sr4.appendChild(n);
  const shBtn4 = createElementStub('button');
  sr4.appendChild(shBtn4);
  host4.shadowRoot = sr4;
  defSec4.appendChild(host4);
  defSec4.appendChild(createElementStub('span'));
  const io4 = makeFakeIO();
  const s4 = loadScriptSandbox({ media: [...filler4, defSec4] });
  s4.IntersectionObserver = io4.FakeIO;
  const origCs4 = s4.getComputedStyle;
  s4.getComputedStyle = (el) => {
    const res = origCs4(el);
    if (el === shBtn4) res.color = mirrorFrozen4 ? 'rgb(238, 241, 244)' : 'rgb(17, 17, 17)';
    return res;
  };
  s4.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  s4.__menuCommands['切换']();
  const s4ObsAfterOpen = io4.state.observed.has(defSec4);
  if (s4ObsAfterOpen) {
    io4.state.cb([{ target: defSec4, isIntersecting: true }]);
    s4.__flushFrames();
  }
  assert.equal(s4ObsAfterOpen, true, 'defSec4 应进入延迟观察队列');
  assert.equal(mirrorFrozen4, true, '延迟区块 ShadowRoot 首次挂载镜像样式表时应冻结过渡');
  assert.equal(shBtn4.getAttribute('data-11ze-fallback-fg'), null, '冻结下镜像生效的按钮不应误触发前景兜底');

  // #12: 跨 rAF 分片期间祖先背景变更应失效旧 effectiveBgMap
  const panel = createElementStub('section');
  panel.__backgroundColor = 'rgb(255, 255, 255)';
  const items = [];
  for (let i = 0; i < 300; i++) {
    const p = createElementStub('p');
    p.__backgroundColor = 'rgba(0, 0, 0, 0)';
    p.__color = 'rgb(20, 23, 26)';
    panel.appendChild(p);
    items.push(p);
  }
  const scheduled = [];
  const s5 = loadScriptSandbox({ media: [panel], autoFlushFrames: false });
  s5.requestAnimationFrame = (cb) => { scheduled.push(cb); return scheduled.length; };
  let perfNow = 0;
  s5.performance = { now() { perfNow += 20; return perfNow; } };
  s5.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  s5.__menuCommands['切换']();
  panel.__backgroundColor = 'rgb(20, 75, 180)';
  for (const p of items) p.__color = 'rgb(255, 255, 255)';
  s5.__observers[0].callback([{ type: 'attributes', attributeName: 'class', target: panel }]);
  while (scheduled.length) scheduled.shift()();
  assert.equal(items[280].style.getPropertyValue('color'), '', 'Chunk 2 应在深蓝底上保留高对比白字');
  assert.equal(items[280].getAttribute('data-11ze-fallback-fg'), null);
});

test('回归 H：MutationObserver、Prune 与 window.load 边界', () => {
  // #2: 移动节点保留备份与标记，关闭后零残留还原
  const listA = createElementStub('div');
  const listB = createElementStub('div');
  const card = createElementStub('div');
  card.style.setProperty('background-color', '#ffffff', '');
  card.__color = 'rgb(17, 17, 17)';
  listA.appendChild(card);
  const s1 = loadScriptSandbox({ media: [listA, listB] });
  s1.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  s1.__menuCommands['切换']();
  assert.equal(card.getAttribute('data-11ze-fallback-fg'), '');
  listB.appendChild(card);
  s1.__observers[0].callback([
    { type: 'childList', target: listA, removedNodes: [card], addedNodes: [] },
    { type: 'childList', target: listB, removedNodes: [], addedNodes: [card] },
  ]);
  s1.__menuCommands['切换']();
  assert.equal(card.style.getPropertyValue('background-color'), '#ffffff', '移动节点关闭后应还原内联背景');
  assert.equal(card.style.getPropertyValue('color'), '', '移动节点关闭后应还原兜底前景');
  assert.equal(card.getAttribute('data-11ze-fallback-fg'), null);

  // #13: SVG 子元素 style.fill 改为彩色时失效 svgCache 并撤回反色
  const svg = createElementStub('svg');
  const path = createElementStub('path');
  path.style.setProperty('fill', 'rgb(0, 0, 0)', '');
  svg.appendChild(path);
  const s2 = loadScriptSandbox({ media: [svg] });
  const origCs2 = s2.getComputedStyle;
  s2.getComputedStyle = (el) => {
    const res = origCs2(el);
    if (el === path) res.fill = path.style.getPropertyValue('fill');
    return res;
  };
  s2.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  s2.__menuCommands['切换']();
  assert.equal(svg.getAttribute('data-11ze-monochrome-invert'), '');
  path.style.setProperty('fill', 'rgb(255, 0, 0)', '');
  s2.__observers[0].callback([{ type: 'attributes', attributeName: 'style', target: path }]);
  assert.equal(svg.getAttribute('data-11ze-monochrome-invert'), null, 'SVG 子元素 style 变彩色后应撤回反色');

  // #14: 移除叶子 Shadow Host 立即断开观察器；超过节流时间后首次移除容器立即 prune
  const makeHost = () => {
    const host = createElementStub('my-card');
    host.shadowRoot = {
      nodeType: 11,
      host,
      children: [],
      styleSheets: [],
      adoptedStyleSheets: [],
      appendChild(c) { this.children.push(c); c.parentNode = this; },
      querySelectorAll() { return []; },
    };
    return host;
  };
  const leafHost = makeHost();
  const modal = createElementStub('div');
  const modalHost = makeHost();
  modal.appendChild(modalHost);
  const s3 = loadScriptSandbox({ media: [leafHost, modal] });
  let now = 5000;
  s3.performance = { now: () => now };
  s3.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  s3.__menuCommands['切换']();
  const leafObs = s3.__observers.find((o) => o.observedCalls.some((c) => c.target === leafHost.shadowRoot));
  const modalObs = s3.__observers.find((o) => o.observedCalls.some((c) => c.target === modalHost.shadowRoot));
  leafHost.remove();
  s3.__observers[0].callback([{ type: 'childList', target: s3.document.body, addedNodes: [], removedNodes: [leafHost] }]);
  assert.equal(leafObs.disconnected, true, '移除叶子 Shadow Host 应立即断开观察器');
  now += 10000;
  modal.remove();
  modalHost.isConnected = false;
  s3.__observers[0].callback([{ type: 'childList', target: s3.document.body, addedNodes: [], removedNodes: [modal] }]);
  assert.equal(modalObs.disconnected, true, '超过节流窗口后首次移除容器应触发 prune 并断开其 ShadowRoot 观察器');

  // #6: window.load 同向且出现新样式表时应冻结过渡并补扫 DOM
  const loadIcon = createElementStub('div');
  loadIcon.__rect = { width: 24, height: 24 };
  const loadBackdrop = createElementStub('div');
  loadBackdrop.__rect = { width: 1280, height: 800 };
  const loadCard = createElementStub('div');
  const s4 = loadScriptSandbox({
    storage: createStorageStub({ '11ze_color_mode_switch_reverse_color_mode': 'true' }),
    readyState: 'loading',
    media: [loadIcon, loadBackdrop, loadCard],
  });
  let loadMirrorFrozen = null;
  const origHeadAppend4 = s4.document.head.appendChild.bind(s4.document.head);
  s4.document.head.appendChild = (c) => {
    if (c.hasAttribute?.('data-11ze-mirror')) {
      loadMirrorFrozen = s4.document.head.children.some((x) => x.hasAttribute?.('data-11ze-freeze'));
    }
    return origHeadAppend4(c);
  };
  s4.document.documentElement.__backgroundColor = 'rgba(0, 0, 0, 0)';
  s4.document.body.__backgroundColor = 'rgba(0, 0, 0, 0)';
  s4.document.readyState = 'interactive';
  s4.__domListeners.get('DOMContentLoaded')();
  s4.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  loadIcon.__backgroundImage = 'url("data:image/svg+xml,%3Csvg%3E%3Cpath%20fill%3D%27%23000%27/%3E%3C/svg%3E")';
  loadBackdrop.__backgroundImage = 'url("https://cdn.example.com/hero.jpg")';
  loadBackdrop.__position = 'fixed';
  loadBackdrop.__pointerEvents = 'none';
  loadCard.__backgroundColor = 'rgb(248, 248, 248)';
  s4.document.styleSheets.push({
    ownerNode: createElementStub('link'),
    cssRules: [createRuleStub({ selectorText: 'body', declarations: { 'background-color': '#ffffff' } })],
  });
  s4.document.readyState = 'complete';
  s4.__windowListeners.get('load')();
  assert.equal(loadMirrorFrozen, true, 'window.load 有新样式表时应在过渡冻结下注入镜像');
  assert.equal(loadIcon.getAttribute('data-11ze-monochrome-invert'), '', 'window.load 补扫应识别新背景图标');
  assert.equal(loadBackdrop.getAttribute('data-11ze-backdrop-dim'), '', 'window.load 补扫应压暗装饰背景');
  assert.equal(loadCard.getAttribute('data-11ze-fallback-bg'), '', 'window.load 补扫应兜底漏网背景');

  // #15: 移除未入 inlineBackups 的内联 background-image 应撤回反色标记
  const bgToggle = createElementStub('div');
  bgToggle.__rect = { width: 24, height: 24 };
  bgToggle.style.setProperty('background-position', 'center', '');
  const s5 = loadScriptSandbox({ media: [bgToggle] });
  const origCs5 = s5.getComputedStyle;
  s5.getComputedStyle = (el) => {
    const res = origCs5(el);
    if (el === bgToggle) res.backgroundImage = bgToggle.style.getPropertyValue('background-image') || 'none';
    return res;
  };
  s5.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  s5.__menuCommands['切换']();
  bgToggle.style.setProperty('background-image', 'url("data:image/svg+xml,%3Csvg%3E%3Cpath%20fill%3D%27%23000%27/%3E%3C/svg%3E")', '');
  s5.__observers[0].callback([{ type: 'attributes', attributeName: 'style', target: bgToggle }]);
  assert.equal(bgToggle.getAttribute('data-11ze-monochrome-invert'), '');
  bgToggle.style.removeProperty('background-image');
  s5.__observers[0].callback([{ type: 'attributes', attributeName: 'style', target: bgToggle }]);
  assert.equal(bgToggle.getAttribute('data-11ze-monochrome-invert'), null, '移除 background-image 后应撤回反色');

  // #16: 移除弹幕类名后 videoOverlayCache 失效并恢复兜底
  const dmCard = createElementStub('div');
  dmCard.className = 'dplayer-danmaku';
  dmCard.__backgroundColor = 'rgb(255, 255, 255)';
  const s6 = loadScriptSandbox({ media: [dmCard] });
  s6.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  s6.__menuCommands['切换']();
  assert.equal(dmCard.getAttribute('data-11ze-fallback-bg'), null);
  dmCard.className = 'normal-card';
  s6.__observers[0].callback([{ type: 'attributes', attributeName: 'class', target: dmCard }]);
  assert.equal(dmCard.getAttribute('data-11ze-fallback-bg'), '', '移除弹幕类名后应恢复背景兜底');
});

test('子帧隔离：不挂载角标按钮、不注册油猴菜单、不读写 localStorage，独立预览标记维持顶层行为', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const parentMsgs = [];
  const fakeTop = {
    postMessage(data, targetOrigin) {
      parentMsgs.push({ data, targetOrigin });
    },
  };
  let storageReads = 0;
  let storageWrites = 0;
  const trackedStorage = {
    getItem() {
      storageReads++;
      return 'true';
    },
    setItem() {
      storageWrites++;
    },
  };

  const child = loadScriptSandbox({
    top: fakeTop,
    parent: fakeTop,
    storage: trackedStorage,
  });
  assert.equal(getToggleButton(child).container, undefined, '子帧不得挂载切换角标');
  assert.equal(Object.keys(child.__menuCommands).length, 0, '子帧不得注册油猴菜单');
  assert.equal(storageReads, 0, '子帧不得读取 localStorage');
  assert.equal(storageWrites, 0, '子帧不得写入 localStorage');
  assert.equal(child.__styleCalls.length, 0, '未收到父帧指令前子帧不得注入样式');
  assert.equal(parentMsgs.length, 1, '子帧启动时应向父帧发起一次状态查询');
  assert.deepEqual({ ...parentMsgs[0].data }, {
    source: '11ze-color-mode-switch',
    type: 'query',
  });

  const standaloneMsgs = [];
  const fakeOuter = {
    postMessage(data, targetOrigin) {
      standaloneMsgs.push({ data, targetOrigin });
    },
  };
  const preview = loadScriptSandbox({
    top: fakeOuter,
    parent: fakeOuter,
    standalone: true,
    storage: createStorageStub({ [STORAGE_KEY]: 'true' }),
  });
  assert.ok(getToggleButton(preview).container, '独立预览模式应维持顶层挂按钮行为');
  assert.equal(typeof preview.__menuCommands['切换'], 'function', '独立预览模式应注册菜单');
  assert.equal(preview.__styleCalls.length, 1, '独立预览模式应按本地存储直接应用样式');
  assert.equal(standaloneMsgs.length, 0, '独立预览模式不得向外部父帧发送 query');
});

test('buildBaseCss（子帧透明底保护）：isSubframe 为 true 时保留 color-scheme 与前景色，不强制覆写 html background-color', () => {
  const { buildBaseCss } = loadScriptHooks();
  const topDark = buildBaseCss('dark', false);
  const subDark = buildBaseCss('dark', true);
  assert.match(buildBaseCss('dark'), /html\s*\{[^}]*background-color:\s*#101010/);
  assert.match(topDark, /html\s*\{[^}]*background-color:\s*#101010/);
  assert.match(topDark, /\[id='11ze-reverse-color-mode-toggle-button'\]:focus-visible/);

  assert.match(subDark, /color-scheme:\s*dark\s*!important/);
  assert.match(subDark, /html\s*\{[^}]*color:\s*#eef1f4/);
  assert.doesNotMatch(subDark, /html\s*\{[^}]*background-color:/, '子帧不得强塞实心底色');
  assert.doesNotMatch(subDark, /11ze-reverse-color-mode-toggle-button/, '子帧不含角标焦点环规则');

  const subLight = buildBaseCss('light', true);
  assert.match(subLight, /color-scheme:\s*light\s*!important/);
  assert.doesNotMatch(subLight, /html\s*\{[^}]*background-color:/);
});

test('SheetRewriter：改写声明中的 color-scheme（单声明与多声明规则）', () => {
  const { rewriteStyleSheetRules } = loadScriptHooks();

  const singleLight = [createRuleStub({ selectorText: ':root', declarations: { 'color-scheme': 'light' } })];
  assert.match(rewriteStyleSheetRules(singleLight, 'dark'), /color-scheme:\s*dark;/);
  assert.equal(rewriteStyleSheetRules(singleLight, 'light'), '', '同向 color-scheme 不冗余输出');

  const multiGiscus = [
    createRuleStub({
      selectorText: 'main',
      declarations: {
        '--color-fg-default': '#262626',
        '--color-canvas-default': '#fff',
        'color-scheme': 'light',
      },
    }),
  ];
  const rewrittenDark = rewriteStyleSheetRules(multiGiscus, 'dark');
  assert.match(rewrittenDark, /--11ze-fg--color-fg-default:/);
  assert.match(rewrittenDark, /--11ze-bg--color-canvas-default:/);
  assert.match(rewrittenDark, /color-scheme:\s*dark;/);

  const singleDark = [createRuleStub({ selectorText: ':root', declarations: { 'color-scheme': 'dark' } })];
  assert.match(rewriteStyleSheetRules(singleDark, 'light'), /color-scheme:\s*light;/);
  assert.equal(rewriteStyleSheetRules(singleDark, 'dark'), '');

  const multiLight = [
    createRuleStub({
      selectorText: 'main',
      declarations: {
        '--color-fg-default': '#e7e9ea',
        'color-scheme': 'dark',
      },
    }),
  ];
  assert.match(rewriteStyleSheetRules(multiLight, 'light'), /color-scheme:\s*light;/);
});

function wireParentChild(parentWin, childWin) {
  if (!parentWin.frames.includes(childWin)) parentWin.frames.push(childWin);
}

test('父子帧协同（Giscus 端到端场景）：开启、跨域主题改色、关闭零残留与方向纠偏', async () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const parent = loadScriptSandbox({
    storage: createStorageStub({ [STORAGE_KEY]: 'true' }),
    locationHref: 'https://weekly.tw93.fun/posts/248/',
  });
  parent.document.body.__backgroundColor = 'rgb(255, 255, 255)';

  const giscusLocalSheet = {
    ownerNode: createElementStub('style'),
    cssRules: [
      createRuleStub({
        selectorText: '.gsc-reactions-count:after',
        declarations: { color: 'var(--color-fg-default)' },
      }),
      createRuleStub({
        selectorText: '.gsc-comment',
        declarations: { 'background-color': 'var(--color-canvas-default)' },
      }),
      createRuleStub({
        selectorText: '.gsc-social-reaction-summary-item',
        declarations: { 'background-color': 'var(--color-neutral-muted)' },
      }),
      createRuleStub({
        selectorText: '.gsc-comment-box-textarea',
        declarations: { 'background-color': 'var(--color-btn-bg)' },
      }),
    ],
  };
  const giscusThemeLink = createElementStub('link');
  const giscusCorsSheet = {
    ownerNode: giscusThemeLink,
    href: 'https://weekly.tw93.fun/styles/giscus-light.css?v=163fc2c4',
    get cssRules() {
      throw new Error('SecurityError');
    },
  };
  const giscusCorsCss = `main {
    --color-fg-default: #262626;
    --color-canvas-default: #fff;
    --color-neutral-muted: #f5f5f5;
    --color-btn-bg: #f5f5f5;
    color-scheme: light;
  }`;

  const child = loadScriptSandbox({
    top: parent,
    parent,
    locationHref: 'https://giscus.app/zh-CN/widget',
    styleSheets: [giscusLocalSheet, giscusCorsSheet],
    fetchImpl: () => Promise.resolve({ ok: true, text: () => Promise.resolve(giscusCorsCss) }),
  });
  child.CSSStyleSheet = class {
    replaceSync(text) {
      this.cssRules = text.includes('--color-fg-default')
        ? [createRuleStub({
            selectorText: 'main',
            declarations: {
              '--color-fg-default': '#262626',
              '--color-canvas-default': '#fff',
              '--color-neutral-muted': '#f5f5f5',
              '--color-btn-bg': '#f5f5f5',
              'color-scheme': 'light',
            },
          })]
        : [];
    }
  };
  const childProxy = {
    postMessage(data, targetOrigin) {
      child.__windowListeners.get('message')?.({ data, origin: targetOrigin, source: parent });
    },
  };
  wireParentChild(parent, childProxy);
  parent.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'query' },
    source: childProxy,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(child.__styleElements.length, 1, '子帧应注入基础样式');
  assert.doesNotMatch(child.__styleElements[0].textContent, /html\s*\{[^}]*background-color:/, '子帧基础样式保留透明底');
  assert.match(child.__styleElements[0].textContent, /color-scheme:\s*dark\s*!important/);

  const mirrors = child.document.head.querySelectorAll('style[data-11ze-mirror]').map((el) => el.textContent).join('\n');
  assert.match(mirrors, /--11ze-fg--color-fg-default:/, 'Giscus 前景变量应生成暗向分身');
  assert.match(mirrors, /--11ze-bg--color-canvas-default:/, 'Giscus 画布背景变量应生成暗向分身');
  assert.match(mirrors, /--11ze-bg--color-neutral-muted:/, 'Giscus 表情回应背景变量应生成暗向分身');
  assert.match(mirrors, /--11ze-bg--color-btn-bg:/, 'Giscus 输入框背景变量应生成暗向分身');
  assert.match(mirrors, /color-scheme:\s*dark;/, 'Giscus 主题表 color-scheme 应切为 dark');

  // 父页关闭 → 子帧彻底清理
  parent.__menuCommands['切换']();
  assert.equal(child.document.head.querySelectorAll('style[data-11ze-mirror]').length, 0, '关闭后子帧应移除镜像');
  assert.equal(child.__styleElements[0].isConnected, false, '关闭后子帧应移除基础样式');
  assert.equal(child.__observers[0].disconnected, true, '关闭后子帧应断开 MutationObserver');

  // 父页 loading 态缓存 dark，DOMContentLoaded 纠偏为 light → 子帧同步切至 light
  const recParent = loadScriptSandbox({
    storage: createStorageStub({ [STORAGE_KEY]: 'true', '11ze_color_mode_switch_last_target': 'dark' }),
    readyState: 'loading',
  });
  const recChild = loadScriptSandbox({
    top: recParent,
    parent: recParent,
    styleSheets: [giscusLocalSheet],
  });
  const recChildProxy = {
    postMessage(data, targetOrigin) {
      recChild.__windowListeners.get('message')?.({ data, origin: targetOrigin, source: recParent });
    },
  };
  recParent.frames.push(recChildProxy);
  recParent.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'query' },
    source: recChildProxy,
  });
  assert.match(recChild.__styleElements[0].textContent, /color-scheme:\s*dark\s*!important/);

  recParent.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  recParent.document.readyState = 'interactive';
  recParent.__domListeners.get('DOMContentLoaded')();
  assert.match(recChild.__styleElements[0].textContent, /color-scheme:\s*light\s*!important/, '父页纠偏后子帧应同步切换为 light');
});

test('父子帧协同（loading 态与延迟 iframe）：loading 期只注基础表，DOMContentLoaded 后启动扫描；未同步补发 query；iframe load 补推', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const parentMsgs = [];
  const fakeParent = {
    postMessage(data, targetOrigin) {
      parentMsgs.push({ data, targetOrigin });
    },
  };

  // 子帧 loading 期收到 sync(enabled: true, target: 'dark')
  const loadingChild = loadScriptSandbox({
    top: fakeParent,
    parent: fakeParent,
    readyState: 'loading',
    styleSheets: [
      {
        ownerNode: createElementStub('style'),
        cssRules: [createRuleStub({ selectorText: 'p', declarations: { color: '#222222' } })],
      },
    ],
  });
  loadingChild.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'sync', enabled: true, target: 'dark' },
    source: fakeParent,
  });
  assert.equal(loadingChild.__styleElements.length, 1, 'loading 期应先注入基础样式');
  assert.equal(loadingChild.__observers.length, 0, 'loading 期不得提前启动 MutationObserver');

  loadingChild.document.readyState = 'interactive';
  loadingChild.__domListeners.get('DOMContentLoaded')();
  assert.equal(loadingChild.__observers.length, 1, 'DOMContentLoaded 后应启动观察器');
  assert.ok(loadingChild.document.head.querySelectorAll('style[data-11ze-mirror]').length > 0, 'DOMContentLoaded 后应扫描样式表');

  // 若 loading 期收到开启后又在 DOMContentLoaded 前收到关闭，就绪后不得启动
  const cancelledChild = loadScriptSandbox({
    top: fakeParent,
    parent: fakeParent,
    readyState: 'loading',
  });
  cancelledChild.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'sync', enabled: true, target: 'dark' },
    source: fakeParent,
  });
  cancelledChild.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'sync', enabled: false, target: 'dark' },
    source: fakeParent,
  });
  cancelledChild.document.readyState = 'interactive';
  cancelledChild.__domListeners.get('DOMContentLoaded')();
  assert.equal(cancelledChild.__observers.length, 0, '已取消后 DOMContentLoaded 不得启动观察器');

  // 首次 query 丢失时 DOMContentLoaded 补发 query
  const retryMsgs = [];
  const retryParent = {
    postMessage(data, targetOrigin) {
      retryMsgs.push({ data, targetOrigin });
    },
  };
  const retryChild = loadScriptSandbox({
    top: retryParent,
    parent: retryParent,
    readyState: 'loading',
  });
  assert.equal(retryMsgs.length, 1);
  retryChild.document.readyState = 'interactive';
  retryChild.__domListeners.get('DOMContentLoaded')();
  assert.equal(retryMsgs.length, 2, '未同步时 DOMContentLoaded 应补发 query');

  // 父页开启状态下 iframe load 捕获事件补推 sync
  const top = loadScriptSandbox({ storage: createStorageStub({ [STORAGE_KEY]: 'true' }) });
  const lateFrameMsgs = [];
  const iframeEl = createElementStub('iframe');
  iframeEl.contentWindow = {
    postMessage(data, targetOrigin) {
      lateFrameMsgs.push({ data, targetOrigin });
    },
  };
  top.__domListeners.get('load')({ target: iframeEl });
  assert.equal(lateFrameMsgs.length, 1, 'iframe load 应向 contentWindow 推送 sync');
  assert.deepEqual({ ...lateFrameMsgs[0].data }, {
    source: '11ze-color-mode-switch',
    type: 'sync',
    enabled: true,
    target: 'dark',
  });
});

test('父子帧协同（多层嵌套与来源校验）：top → mid → leaf 双向时序中继，拒绝伪造 source', () => {
  const { STORAGE_KEY } = loadScriptHooks();

  // 时序 A：mid 先拿到 sync，leaf 后 query
  const topA = loadScriptSandbox({ storage: createStorageStub({ [STORAGE_KEY]: 'true' }) });
  const midA = loadScriptSandbox({ top: topA, parent: topA });
  const leafA = loadScriptSandbox({ top: topA, parent: midA });

  const midAProxy = { postMessage(data, targetOrigin) { midA.__windowListeners.get('message')?.({ data, origin: targetOrigin, source: topA }); } };
  const leafAProxy = { postMessage(data, targetOrigin) { leafA.__windowListeners.get('message')?.({ data, origin: targetOrigin, source: midA }); } };
  topA.frames.push(midAProxy);
  midA.frames.push(leafAProxy);

  topA.__windowListeners.get('message')?.({ data: { source: '11ze-color-mode-switch', type: 'query' }, source: midAProxy });
  assert.equal(midA.__styleElements.length, 1, 'mid 应先同步到 dark');
  midA.__windowListeners.get('message')?.({ data: { source: '11ze-color-mode-switch', type: 'query' }, source: leafAProxy });
  assert.equal(leafA.__styleElements.length, 1, 'leaf 后发起 query 应立即收到 mid 转发的 sync');

  // 时序 B：leaf 先 query（此时 mid 未同步），之后 mid 收到 sync 并主动广播给 leaf
  const topB = loadScriptSandbox({ storage: createStorageStub({ [STORAGE_KEY]: 'true' }) });
  const midB = loadScriptSandbox({ top: topB, parent: topB });
  const leafB = loadScriptSandbox({ top: topB, parent: midB });

  const midBProxy = { postMessage(data, targetOrigin) { midB.__windowListeners.get('message')?.({ data, origin: targetOrigin, source: topB }); } };
  const leafBProxy = { postMessage(data, targetOrigin) { leafB.__windowListeners.get('message')?.({ data, origin: targetOrigin, source: midB }); } };
  topB.frames.push(midBProxy);
  midB.frames.push(leafBProxy);

  midB.__windowListeners.get('message')?.({ data: { source: '11ze-color-mode-switch', type: 'query' }, source: leafBProxy });
  assert.equal(leafB.__styleElements.length, 0, 'mid 未同步前不得向 leaf 误发状态');
  topB.__windowListeners.get('message')?.({ data: { source: '11ze-color-mode-switch', type: 'query' }, source: midBProxy });
  assert.equal(midB.__styleElements.length, 1, 'mid 收到 top 状态');
  assert.equal(leafB.__styleElements.length, 1, 'mid 收到 sync 后应主动广播给 leaf');

  // 来源校验：拒绝伪造 source 的 sync 与不在 frames 中的 query
  const intruderMsgs = [];
  const intruder = { postMessage(data, targetOrigin) { intruderMsgs.push({ data, targetOrigin }); } };
  leafB.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'sync', enabled: false, target: 'light' },
    source: intruder,
  });
  assert.equal(leafB.__styleElements[0].isConnected, true, '非父帧发送的 sync 必须被忽略');

  topB.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'query' },
    source: intruder,
  });
  assert.equal(intruderMsgs.length, 0, '非直接子帧发送的 query 必须被拒绝');
});

test('子帧纯视频保护：铺满视口的 video 播放器子帧不应用改色，普通含 video 的长文子帧正常改色', () => {
  const fakeParent = { postMessage() {} };

  // 场景 A：就绪态纯视频播放器子帧（640×360，video 铺满视口）
  const playerVideo = createElementStub('video');
  playerVideo.__rect = { width: 640, height: 360 };
  const playerFrame = loadScriptSandbox({
    top: fakeParent,
    parent: fakeParent,
    media: [playerVideo],
    scrollHeight: 360,
  });
  playerFrame.innerWidth = 640;
  playerFrame.innerHeight = 360;
  playerFrame.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'sync', enabled: true, target: 'light' },
    source: fakeParent,
  });
  assert.equal(playerFrame.__styleElements.length, 0, '纯视频播放器子帧不得注入基础样式');
  assert.equal(playerFrame.__observers.length, 0, '纯视频播放器子帧不得启动观察器');

  // 场景 B：loading 期先收到 sync 注入了基础表，DOMContentLoaded 后检出纯视频并撤回
  const lateVideo = createElementStub('video');
  lateVideo.__rect = { width: 640, height: 360 };
  const latePlayerFrame = loadScriptSandbox({
    top: fakeParent,
    parent: fakeParent,
    readyState: 'loading',
    media: [lateVideo],
    scrollHeight: 360,
  });
  latePlayerFrame.innerWidth = 640;
  latePlayerFrame.innerHeight = 360;
  latePlayerFrame.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'sync', enabled: true, target: 'dark' },
    source: fakeParent,
  });
  assert.equal(latePlayerFrame.__styleElements.length, 1);
  latePlayerFrame.document.readyState = 'interactive';
  latePlayerFrame.__domListeners.get('DOMContentLoaded')();
  assert.equal(latePlayerFrame.__styleElements[0].isConnected, false, '就绪后检出纯视频应撤回基础样式');
  assert.equal(latePlayerFrame.__observers.length, 0, '就绪后检出纯视频不得启动观察器');

  // 场景 C：含小尺寸 video 的长文子帧正常改色
  const inlineVideo = createElementStub('video');
  inlineVideo.__rect = { width: 320, height: 180 };
  const articleFrame = loadScriptSandbox({
    top: fakeParent,
    parent: fakeParent,
    media: [inlineVideo],
    scrollHeight: 1600,
  });
  articleFrame.innerWidth = 640;
  articleFrame.innerHeight = 360;
  articleFrame.__windowListeners.get('message')?.({
    data: { source: '11ze-color-mode-switch', type: 'sync', enabled: true, target: 'dark' },
    source: fakeParent,
  });
  assert.equal(articleFrame.__styleElements.length, 1, '长文含视频子帧应正常应用改色');
  assert.equal(articleFrame.__observers.length, 1, '长文含视频子帧应启动观察器');
});

test('性能契约：禁用态启动零 LUT 幂运算与零 Map 预分配', () => {
  let mapConstructs = 0;
  const OrigMap = Map;
  const source = fs.readFileSync(path.join(currentDir, '../src/color_mode_switch.user.js'), 'utf8');
  let lutAllocated = 0;
  class TrackedFloat32Array extends Float32Array {
    constructor(arg) {
      if (arg === 4097) lutAllocated++;
      super(arg);
    }
  }
  const origSet = Map.prototype.set;
  class TrackedMap extends OrigMap {
    constructor(...args) {
      mapConstructs++;
      super(...args);
    }
    set(...args) { return origSet.apply(this, args); }
  }
  const fakeSandbox = {
    console: { log() {}, warn() {}, error() {} },
    localStorage: createStorageStub(),
    document: {
      readyState: 'interactive',
      hidden: false,
      documentElement: createElementStub('html'),
      head: createElementStub('head'),
      body: createElementStub('body'),
      styleSheets: [],
      addEventListener() {},
      removeEventListener() {},
      createElement: (tag) => createElementStub(tag),
      createElementNS: (_, tag) => createElementStub(tag),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
    },
    GM_addStyle() {},
    GM_registerMenuCommand() {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)', color: 'rgb(0, 0, 0)' }),
    addEventListener() {},
    removeEventListener() {},
    Map: TrackedMap,
    Float32Array: TrackedFloat32Array,
    Float64Array,
    __COLOR_MODE_SWITCH_TEST__: {},
  };
  fakeSandbox.window = fakeSandbox;
  fakeSandbox.top = fakeSandbox;
  fakeSandbox.self = fakeSandbox;
  fakeSandbox.parent = fakeSandbox;
  vm.createContext(fakeSandbox);
  vm.runInContext(source, fakeSandbox, { filename: 'color_mode_switch.user.js' });

  // 确认禁用态启动时未分配 4097 项 LUT；首次调用 transformColor 时才惰性分配
  const beforeTransformMaps = mapConstructs;
  assert.equal(lutAllocated, 0, '禁用态启动时不得提前分配 4097 项 LUT');
  const hooks = fakeSandbox.__COLOR_MODE_SWITCH_TEST__.hooks;
  hooks.transformColor([255, 255, 255], 1, 'bg', 'dark');
  assert.ok(mapConstructs > beforeTransformMaps, 'RingCache Map 应在首次使用色彩引擎时才惰性分配');
  assert.equal(lutAllocated, 1, '首次色彩变换时应惰性分配 4097 项 LUT');
});

test('性能契约：未打标元素不触发 fallback hasAttribute，fg 缓存命中跳过颜色解析', () => {
  const items = [];
  const fallbackAttrChecks = { count: 0 };
  for (let i = 0; i < 10; i++) {
    const el = createElementStub('p');
    el.__backgroundColor = 'rgba(0, 0, 0, 0)';
    el.__color = 'rgb(20, 24, 28)';
    const origHas = el.hasAttribute.bind(el);
    el.hasAttribute = (attr) => {
      if (attr.startsWith('data-11ze-fallback-')) fallbackAttrChecks.count++;
      return origHas(attr);
    };
    items.push(el);
  }
  const sandbox = loadScriptSandbox({ media: items });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();
  assert.equal(fallbackAttrChecks.count, 0, `未打标元素不应调用 hasAttribute('data-11ze-fallback-*')，实际 ${fallbackAttrChecks.count}`);
});

test('APCA 极性判定：中亮强调色背景保护白字，黑字翻亮', () => {
  const { apcaContrast, ensureApcaContrast } = loadScriptHooks();

  for (const [label, bg] of [
    ['blue-500 #3b82f6', [59, 130, 246]],
    ['red-500 #ef4444', [239, 68, 68]],
    ['purple-500 #a855f7', [168, 85, 247]],
  ]) {
    const fixed = ensureApcaContrast([0, 0, 0], bg, 65);
    const lc = apcaContrast(fixed, bg);
    assert.ok(lc <= -65, `${label} 上黑字应翻亮至 Lc <= -65，实际 ${lc} (${fixed})`);
    assert.ok(fixed[0] > 180 && fixed[1] > 180 && fixed[2] > 180, `${label} 结果应为浅色，实际 ${fixed}`);
  }

  for (const [label, bodyBg] of [['亮转暗', 'rgb(255, 255, 255)'], ['暗转亮', 'rgb(13, 17, 23)']]) {
    const whiteTextBtn = createElementStub('div');
    whiteTextBtn.__backgroundColor = 'rgb(59, 130, 246)';
    whiteTextBtn.__color = 'rgb(255, 255, 255)';

    const blackTextBtn = createElementStub('div');
    blackTextBtn.__backgroundColor = 'rgb(59, 130, 246)';
    blackTextBtn.__color = 'rgb(0, 0, 0)';

    const sandbox = loadScriptSandbox({ media: [whiteTextBtn, blackTextBtn] });
    sandbox.document.body.__backgroundColor = bodyBg;
    sandbox.__menuCommands['切换']();

    assert.equal(whiteTextBtn.getAttribute('data-11ze-fallback-fg'), null, `${label} blue-500 上白字不得被改写`);
    assert.equal(whiteTextBtn.style.getPropertyValue('color'), '', `${label} blue-500 上白字应保持原样`);
    assert.equal(blackTextBtn.getAttribute('data-11ze-fallback-fg'), '', `${label} blue-500 上黑字应触发兜底`);
    const nextBtnFg = parseRgbOutput(blackTextBtn.style.getPropertyValue('color')).slice(0, 3);
    assert.ok(apcaContrast(nextBtnFg, [59, 130, 246]) <= -65, `${label} blue-500 上黑字兜底后 Lc 应 <= -65，实际 ${apcaContrast(nextBtnFg, [59, 130, 246])}`);
  }
});

test('单色图标有效背景感知、<use>、双色保护、Wordmark 与外链 SVG img', async () => {
  const mkSvg = (fill) => {
    const svg = createElementStub('svg');
    const path = createElementStub('path');
    path.__fill = fill;
    path.__stroke = 'none';
    svg.appendChild(path);
    return svg;
  };
  const mkDataSvg = (fill) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${fill}" d="M0 0h24v24H0z"/></svg>`)}`;

  const greenBtn = createElementStub('div');
  greenBtn.__backgroundColor = 'rgb(35, 134, 54)';
  greenBtn.__color = 'rgb(255, 255, 255)';
  const whiteSvgOnGreen = mkSvg('rgb(255, 255, 255)');
  const blackSvgOnGreen = mkSvg('rgb(0, 0, 0)');
  const whiteImgOnGreen = createElementStub('img');
  whiteImgOnGreen.src = mkDataSvg('#ffffff');
  const blackImgOnGreen = createElementStub('img');
  blackImgOnGreen.src = mkDataSvg('#000000');
  const whiteBgIconOnGreen = createElementStub('span');
  whiteBgIconOnGreen.__backgroundImage = `url("${mkDataSvg('#ffffff')}")`;
  whiteBgIconOnGreen.__width = '20px';
  whiteBgIconOnGreen.__height = '20px';
  greenBtn.appendChild(whiteSvgOnGreen);
  greenBtn.appendChild(blackSvgOnGreen);
  greenBtn.appendChild(whiteImgOnGreen);
  greenBtn.appendChild(blackImgOnGreen);
  greenBtn.appendChild(whiteBgIconOnGreen);

  const monoSymbol = createElementStub('symbol');
  monoSymbol.id = 'icon-mono';
  const monoSymPath = createElementStub('path');
  monoSymPath.__fill = 'rgb(255, 255, 255)';
  monoSymPath.__stroke = 'none';
  monoSymbol.appendChild(monoSymPath);

  const colorSymbol = createElementStub('symbol');
  colorSymbol.id = 'icon-color';
  const colorSymPath = createElementStub('path');
  colorSymPath.__fill = 'rgb(255, 0, 0)';
  colorSymPath.__stroke = 'none';
  colorSymbol.appendChild(colorSymPath);

  const useMonoSvg = createElementStub('svg');
  const useMono = createElementStub('use');
  useMono.setAttribute('href', '#icon-mono');
  useMonoSvg.appendChild(useMono);

  const useColorSvg = createElementStub('svg');
  const useColor = createElementStub('use');
  useColor.setAttribute('href', '#icon-color');
  useColorSvg.appendChild(useColor);

  const useMissingSvg = createElementStub('svg');
  const useMissing = createElementStub('use');
  useMissing.setAttribute('href', '#icon-not-found');
  useMissingSvg.appendChild(useMissing);

  const twoToneSvg = createElementStub('svg');
  const twoToneBg = createElementStub('rect');
  twoToneBg.__fill = 'rgb(17, 17, 17)';
  twoToneBg.__stroke = 'none';
  const twoToneCheck = createElementStub('path');
  twoToneCheck.__fill = 'rgb(255, 255, 255)';
  twoToneCheck.__stroke = 'none';
  twoToneSvg.appendChild(twoToneBg);
  twoToneSvg.appendChild(twoToneCheck);

  const lightSandbox = loadScriptSandbox({
    media: [greenBtn, useMonoSvg, useColorSvg, useMissingSvg, twoToneSvg],
  });
  lightSandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  const origGetById = lightSandbox.document.getElementById;
  lightSandbox.document.getElementById = (id) => {
    if (id === 'icon-mono') return monoSymbol;
    if (id === 'icon-color') return colorSymbol;
    return origGetById(id);
  };
  lightSandbox.__menuCommands['切换']();

  assert.equal(whiteSvgOnGreen.hasAttribute('data-11ze-monochrome-invert'), false, '绿底按钮内白色 SVG 不得反色');
  assert.equal(blackSvgOnGreen.hasAttribute('data-11ze-monochrome-invert'), true, '绿底按钮内黑色 SVG 应反色变白');
  assert.equal(whiteImgOnGreen.hasAttribute('data-11ze-monochrome-invert'), false, '绿底按钮内白色 img 不得反色');
  assert.equal(blackImgOnGreen.hasAttribute('data-11ze-monochrome-invert'), true, '绿底按钮内黑色 img 应反色变白');
  assert.equal(whiteBgIconOnGreen.hasAttribute('data-11ze-monochrome-invert'), false, '绿底按钮内白色 bg 图标不得反色');
  assert.equal(useMonoSvg.hasAttribute('data-11ze-monochrome-invert'), true, '同文档单色 <use> SVG 应反色');
  assert.equal(useColorSvg.hasAttribute('data-11ze-monochrome-invert'), false, '同文档彩色 <use> SVG 不得反色');
  assert.equal(useMissingSvg.hasAttribute('data-11ze-monochrome-invert'), false, '目标不存在的 <use> SVG 不得反色');
  assert.equal(twoToneSvg.hasAttribute('data-11ze-monochrome-invert'), false, '深底+白勾双色内联 SVG 不得反色');

  const makeRasterImg = (src, w, h, rgb) => {
    const img = createElementStub('img');
    img.src = src;
    img.complete = true;
    img.naturalWidth = w;
    img.naturalHeight = h;
    img.__pixels = new Uint8ClampedArray(Math.max(1, Math.min(w, 64)) * Math.max(1, Math.min(h, 64)) * 4);
    for (let i = 0; i < img.__pixels.length; i += 4) {
      const isTransparent = i % 8 === 0;
      img.__pixels[i] = rgb[0];
      img.__pixels[i + 1] = rgb[1];
      img.__pixels[i + 2] = rgb[2];
      img.__pixels[i + 3] = isTransparent ? 0 : 255;
    }
    return img;
  };
  const wordmark = makeRasterImg('https://cdn.example.com/wordmark.png', 200, 40, [0, 0, 0]);
  const bigPhoto = makeRasterImg('https://cdn.example.com/big.png', 200, 150, [0, 0, 0]);
  const remoteSvgImg = createElementStub('img');
  remoteSvgImg.src = 'https://cdn.example.com/mono-logo.svg';
  remoteSvgImg.complete = true;
  remoteSvgImg.naturalWidth = 120;
  remoteSvgImg.naturalHeight = 32;

  const drawSizes = [];
  const createTrackingCanvasElement = (tag) => {
    const el = createElementStub(tag);
    if (tag === 'canvas') {
      let lastImg = null;
      el.getContext = () => ({
        clearRect() {},
        drawImage(img, _x, _y, dw, dh) {
          lastImg = img;
          drawSizes.push([dw, dh]);
        },
        getImageData(_x, _y, w, h) {
          const data = new Uint8ClampedArray(w * h * 4);
          for (let i = 0; i < data.length; i += 4) {
            const isTransparent = i % 8 === 0;
            data[i] = 0;
            data[i + 1] = 0;
            data[i + 2] = 0;
            data[i + 3] = isTransparent ? 0 : 255;
          }
          return { data: lastImg?.__pixels?.length === data.length ? lastImg.__pixels : data };
        },
      });
    }
    return el;
  };
  const darkSandbox = loadScriptSandbox({
    media: [wordmark, bigPhoto, remoteSvgImg],
    fetchImpl: (url) => {
      if (url === 'https://cdn.example.com/mono-logo.svg') {
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32"><path fill="#000000" d="M0 0h120v32H0z"/></svg>'),
        });
      }
      return Promise.reject(new TypeError('Failed to fetch'));
    },
  });
  const baseCreate = darkSandbox.document.createElement;
  darkSandbox.document.createElement = (tag) => (tag === 'canvas' ? createTrackingCanvasElement(tag) : baseCreate(tag));
  darkSandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  darkSandbox.__menuCommands['切换']();
  const flush = () => new Promise((r) => setImmediate(r));
  await flush();
  await flush();
  darkSandbox.__flushFrames();

  assert.equal(wordmark.hasAttribute('data-11ze-monochrome-invert'), true, '横向单色 PNG Wordmark 应反色');
  assert.ok(drawSizes.some(([dw, dh]) => dw <= 64 && dh <= 64), '超大边长 Wordmark 应缩放到 64px 内采样');
  assert.equal(bigPhoto.hasAttribute('data-11ze-monochrome-invert'), false, '超大图片（min>96）不得反色');
  assert.equal(remoteSvgImg.hasAttribute('data-11ze-monochrome-invert'), true, '外链 .svg img 应复用 fetch 拉取并反色');
});

test('ColorEngine：低透明底色双向翻转、暗色语义浅底保色度与暗色柔和投影增强', () => {
  const { transformColor, rgbToOklch, parseColorToRgba } = loadScriptHooks();

  assert.deepEqual([...transformColor([0, 0, 0], 0.05, 'bg', 'dark')], [255, 255, 255, 0.05]);
  assert.deepEqual([...transformColor([27, 31, 35], 0.05, 'bg', 'dark')], [255, 255, 255, 0.05]);
  assert.deepEqual([...transformColor([0, 0, 0], 0.5, 'bg', 'dark')], [0, 0, 0, 0.5]);

  assert.deepEqual([...transformColor([255, 255, 255], 0.08, 'bg', 'light')], [0, 0, 0, 0.08]);
  assert.deepEqual([...transformColor([255, 255, 255], 1, 'bg', 'light')], [255, 255, 255, 1]);

  for (const [label, hex] of [
    ['blue-50', '#eff6ff'],
    ['blue-100', '#dbeafe'],
    ['red-50', '#fef2f2'],
    ['green-50', '#f0fdf4'],
  ]) {
    const src = parseColorToRgba(hex);
    const out = transformColor(src, src[3], 'bg', 'dark');
    const o = rgbToOklch(out[0], out[1], out[2]);
    assert.ok(o.C >= 0.0125, `${label} (${hex}) 暗底色度应 >= 0.0125，实际 ${o.C.toFixed(4)} (${out})`);
    assert.ok(o.L >= 0.21, `${label} (${hex}) 暗底亮度应 >= 0.21，实际 ${o.L.toFixed(4)} (${out})`);
  }

  const whiteOut = transformColor([255, 255, 255], 1, 'bg', 'dark');
  const grayOut = transformColor([245, 245, 245], 1, 'bg', 'dark');
  assert.ok(relativeLuminance(whiteOut) < 0.025, `白底应仍为紧凑深炭：${whiteOut}`);
  assert.ok(whiteOut[0] < grayOut[0], '中性灰层次不变');

  const softDarkShadow = transformColor([0, 0, 0], 0.12, 'shadow', 'dark');
  assert.deepEqual([...softDarkShadow.slice(0, 3)], [0, 0, 0]);
  assert.equal(softDarkShadow[3], 0.24, '暗色柔和投影 alpha 应增强为 0.24');
  const cappedShadow = transformColor([0, 0, 0], 0.35, 'shadow', 'dark');
  assert.equal(cappedShadow[3], 0.55, '暗色柔和投影增强上限为 0.55');
  const strongShadow = transformColor([0, 0, 0], 0.5, 'shadow', 'dark');
  assert.equal(strongShadow[3], 0.5, '已足够强的暗色投影保持原 alpha');
  const lightWhiteShadow = transformColor([255, 255, 255], 0.5, 'shadow', 'dark');
  assert.deepEqual([...lightWhiteShadow], [0, 0, 0, 0.45], '亮转暗白阴影既有行为不回归');
  const toLightShadow = transformColor([0, 0, 0], 0.12, 'shadow', 'light');
  assert.deepEqual([...toLightShadow], [0, 0, 0, 0.12], '暗转亮深色阴影既有行为不回归');
});

test('渐变文字与现代 CSS 语法：background-clip:text、none 通道、light-dark()、@scope、逻辑边框与 accent-color', () => {
  const { parseColorToRgba, rewriteStyleSheetRules } = loadScriptHooks();

  const oklchNone = parseColorToRgba('oklch(0.985 0 none)');
  assert.ok(oklchNone && oklchNone[0] >= 245 && oklchNone[1] >= 245 && oklchNone[2] >= 245, `oklch(0.985 0 none) 应解析为近白，实际 ${oklchNone}`);
  const hslNone = parseColorToRgba('hsl(none 0% 100%)');
  assert.deepEqual([...hslNone], [255, 255, 255, 1]);

  const gradRule = createRuleStub({
    selectorText: '.grad-title',
    declarations: {
      'background-image': 'linear-gradient(90deg, #111111, #555555)',
      'background-clip': 'text',
    },
  });
  const darkGradCss = rewriteStyleSheetRules([gradRule], 'dark');
  const darkStops = [...darkGradCss.matchAll(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  assert.equal(darkStops.length, 2, `暗模式渐变文字应改写两个色标：${darkGradCss}`);
  assert.ok(relativeLuminance(darkStops[0]) > 0.7 && relativeLuminance(darkStops[1]) > 0.5, `亮转暗渐变文字色标应翻亮：${darkGradCss}`);

  const lightGradRule = createRuleStub({
    selectorText: '.grad-title-light',
    declarations: {
      'background-image': 'linear-gradient(90deg, #ffffff, #cccccc)',
      '-webkit-background-clip': 'text',
    },
  });
  const lightGradCss = rewriteStyleSheetRules([lightGradRule], 'light');
  const lightStops = [...lightGradCss.matchAll(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  assert.equal(lightStops.length, 2, `亮模式渐变文字应改写两个色标：${lightGradCss}`);
  assert.ok(relativeLuminance(lightStops[0]) < 0.1 && relativeLuminance(lightStops[1]) < 0.2, `暗转亮渐变文字色标应压暗：${lightGradCss}`);

  const gradHeading = createElementStub('h1');
  gradHeading.style.setProperty('background-image', 'linear-gradient(90deg, #111111, #555555)');
  gradHeading.style.setProperty('-webkit-background-clip', 'text');
  const gradSandbox = loadScriptSandbox({ media: [gradHeading] });
  gradSandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  gradSandbox.__menuCommands['切换']();
  const inlineGradStops = [...gradHeading.style.getPropertyValue('background-image').matchAll(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  assert.equal(inlineGradStops.length, 2, '内联渐变文字应改写两个色标');
  assert.ok(relativeLuminance(inlineGradStops[0]) > 0.7, '内联亮转暗渐变文字应翻亮');

  const ldRule = createRuleStub({
    selectorText: '.ld-box',
    declarations: {
      'background-color': 'light-dark(#ffffff, #1e293b)',
      color: 'light-dark(rgb(17, 24, 39), var(--dark-fg))',
    },
  });
  const ldDark = rewriteStyleSheetRules([ldRule], 'dark');
  assert.match(ldDark, /background-color:\s*#1e293b;/, `dark 模式 light-dark 应选深分支：${ldDark}`);
  assert.match(ldDark, /color:\s*var\(--dark-fg\);/, `dark 模式 light-dark 应选第二分支：${ldDark}`);
  const ldLight = rewriteStyleSheetRules([ldRule], 'light');
  assert.match(ldLight, /background-color:\s*#ffffff;/, `light 模式 light-dark 应选浅分支：${ldLight}`);
  assert.match(ldLight, /color:\s*rgb\(17,\s*24,\s*39\);/, `light 模式 light-dark 应选第一分支：${ldLight}`);

  const scopeRule = {
    constructor: { name: 'CSSScopeRule' },
    start: '.card',
    end: '.content',
    cssRules: [
      createRuleStub({
        selectorText: '.title',
        declarations: {
          color: '#111111',
          'border-inline-start': '2px solid #d0d7de',
          'border-block-end-color': '#e5e7eb',
          'accent-color': '#1e3a8a',
          'background-color': 'oklch(0.985 0 none)',
        },
      }),
    ],
  };
  const scopeDark = rewriteStyleSheetRules([scopeRule], 'dark');
  assert.match(scopeDark, /@scope\s*\(\.card\)\s*to\s*\(\.content\)\s*\{/, `应输出 @scope 块：${scopeDark}`);
  assert.match(scopeDark, /border-inline-start:\s*2px solid rgb\(/, `逻辑边框简写应改写：${scopeDark}`);
  assert.match(scopeDark, /border-block-end-color:\s*rgb\(/, `逻辑边框子属性应改写：${scopeDark}`);
  assert.match(scopeDark, /accent-color:\s*rgb\(/, `accent-color 应改写：${scopeDark}`);
  assert.match(scopeDark, /background-color:\s*rgb\(/, `oklch(0.985 0 none) 应改写：${scopeDark}`);
});

test('DOM 兜底切类自愈：切换 class 后撤销旧 !important、按新样式重判，不覆盖站点新写 inline 值', () => {
  const { apcaContrast } = loadScriptHooks();

  const tabItem = createElementStub('div');
  tabItem.__backgroundColor = 'rgba(0, 0, 0, 0)';
  tabItem.__color = 'rgb(75, 85, 99)';

  const card = createElementStub('div');
  card.__backgroundColor = 'rgb(255, 255, 255)';
  card.__color = 'rgb(238, 241, 244)';

  const jsColored = createElementStub('div');
  jsColored.__backgroundColor = 'rgba(0, 0, 0, 0)';
  jsColored.__color = 'rgb(75, 85, 99)';

  const sandbox = loadScriptSandbox({ media: [tabItem, card, jsColored], autoFlushFrames: true });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();

  assert.equal(tabItem.getAttribute('data-11ze-fallback-fg'), '', '初始漏网中灰字应打上 fg 兜底标记');
  assert.equal(tabItem.style.getPropertyPriority('color'), 'important');
  assert.equal(card.getAttribute('data-11ze-fallback-bg'), '', '初始浅底应打上 bg 兜底标记');
  const firstCardBg = card.style.getPropertyValue('background-color');
  assert.equal(jsColored.getAttribute('data-11ze-fallback-fg'), '', '初始 jsColored 应打上 fg 兜底标记');

  tabItem.__color = 'rgb(147, 197, 253)';
  tabItem.setAttribute('class', 'active-tab');
  card.__backgroundColor = 'rgb(229, 231, 235)';
  card.setAttribute('class', 'selected-card');
  jsColored.style.setProperty('color', 'rgb(147, 197, 253)', '');
  jsColored.__color = 'rgb(147, 197, 253)';
  jsColored.setAttribute('class', 'js-updated');

  const obs = sandbox.__observers[0];
  obs.callback([
    { type: 'attributes', attributeName: 'class', target: tabItem },
    { type: 'attributes', attributeName: 'class', target: card },
    { type: 'attributes', attributeName: 'class', target: jsColored },
  ]);

  assert.equal(tabItem.getAttribute('data-11ze-fallback-fg'), null, '切类变高对比浅色后应移除 fg 兜底标记');
  assert.equal(tabItem.style.getPropertyValue('color'), '', '切类变高对比浅色后应清除旧 !important 内联 color');
  assert.equal(card.getAttribute('data-11ze-fallback-bg'), '', '切类变为另一浅灰底后应重新打上 bg 兜底标记');
  assert.notEqual(card.style.getPropertyValue('background-color'), firstCardBg, '新浅灰底应产生新的兜底背景色');
  const nextJsColor = jsColored.style.getPropertyValue('color');
  assert.ok(nextJsColor && nextJsColor !== '', '站点通过 JS 新写入的 inline color 不得被清空');
  assert.equal(jsColored.getAttribute('data-11ze-fallback-fg'), null, '站点新写入高对比浅色后应移除旧 fg 兜底标记');
  const nextJsRgb = parseRgbOutput(nextJsColor).slice(0, 3);
  assert.ok(Math.abs(apcaContrast(nextJsRgb, [16, 16, 16])) >= 60, `站点新写入的高对比蓝字应保持可读：${nextJsColor}`);
  assert.deepEqual(nextJsRgb, [147, 197, 253], '站点新写入的高对比 inline color 应原样保留');
});

test('DOM 兜底延迟与 CORS 样式表自愈：镜像注入后撤销旧 !important 兜底', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const corsLink = createElementStub('link');
  corsLink.rel = 'stylesheet';
  corsLink.href = 'https://cdn.example.com/theme.css';
  const corsSheet = {
    href: 'https://cdn.example.com/theme.css',
    ownerNode: corsLink,
    get cssRules() { throw new DOMException('SecurityError', 'SecurityError'); },
  };
  const label = createElementStub('p');
  label.__backgroundColor = 'rgba(0, 0, 0, 0)';
  label.__color = 'rgb(75, 85, 99)';

  const sandbox = loadScriptSandbox({
    media: [label],
    styleSheets: [corsSheet],
    autoFlushFrames: true,
    fetchImpl: (url) => {
      if (url === corsSheet.href) {
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve('.later { color: #333333; }'),
        });
      }
      return Promise.reject(new TypeError('Failed to fetch'));
    },
  });
  sandbox.document.head.appendChild(corsLink);
  sandbox.CSSStyleSheet = class {
    replaceSync() {
      this.cssRules = [createRuleStub({ selectorText: '.later', declarations: { color: '#333333' } })];
    }
  };
  const origCs = sandbox.getComputedStyle;
  sandbox.getComputedStyle = (el) => {
    const res = origCs(el);
    if (el === label) {
      const hasMirror = sandbox.document.head.querySelectorAll('style[data-11ze-mirror]').length > 0;
      res.color = hasMirror ? 'rgb(218, 218, 218)' : 'rgb(75, 85, 99)';
    }
    return res;
  };
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';

  sandbox.__menuCommands['切换']();
  assert.equal(label.getAttribute('data-11ze-fallback-fg'), '', 'CORS 样式表到达前应打上 fg 兜底');

  await flush();
  await flush();
  sandbox.__flushFrames();

  assert.equal(label.getAttribute('data-11ze-fallback-fg'), null, 'CORS 镜像注入后应撤销 fg 兜底标记');
  assert.equal(label.style.getPropertyValue('color'), '', 'CORS 镜像注入后应清除旧 !important 内联 color');
});

test('DOM 兜底切类过渡冻结：带 transition 元素重判时不读到旧兜底起始帧', () => {
  const hasFreezeStyle = (head) => head.querySelectorAll('style').some((s) => /transition:\s*none\s*!important/.test(s.textContent || ''));
  const item = createElementStub('p');
  item.__backgroundColor = 'rgba(0, 0, 0, 0)';
  item.__color = 'rgb(75, 85, 99)';

  const sandbox = loadScriptSandbox({ media: [item], autoFlushFrames: true });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  const origGcs = sandbox.getComputedStyle;
  let switched = false;
  sandbox.getComputedStyle = (el) => {
    const base = origGcs(el);
    if (el === item && switched) {
      return {
        ...base,
        color: hasFreezeStyle(sandbox.document.head) ? 'rgb(75, 85, 99)' : 'rgb(200, 206, 213)',
      };
    }
    return base;
  };

  sandbox.__menuCommands['切换']();
  assert.equal(item.getAttribute('data-11ze-fallback-fg'), '', '初始应打上 fg 兜底');

  switched = true;
  item.setAttribute('class', 're-themed');
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'class', target: item }]);

  assert.equal(item.getAttribute('data-11ze-fallback-fg'), '', '冻结过渡后应按新暗灰字重新打上 fg 兜底');
  assert.equal(item.style.getPropertyPriority('color'), 'important', '冻结过渡后应重新写入 !important 颜色');
  assert.equal(hasFreezeStyle(sandbox.document.head), false, '重判完成后不得残留冻结样式');
});

test('SVG <use> 样式继承、Shadow DOM 查找与链式 <use> 展开', () => {
  const symInherit = createElementStub('symbol');
  symInherit.id = 'sym-inherit';
  const inheritPath = createElementStub('path');
  inheritPath.__fill = 'rgb(0, 0, 0)';
  inheritPath.__stroke = 'none';
  symInherit.appendChild(inheritPath);

  const symCurrentColor = createElementStub('symbol');
  symCurrentColor.id = 'sym-cc';
  const ccPath = createElementStub('path');
  ccPath.setAttribute('fill', 'currentColor');
  ccPath.__fill = 'rgb(0, 0, 0)';
  ccPath.__stroke = 'none';
  symCurrentColor.appendChild(ccPath);

  const symColor = createElementStub('symbol');
  symColor.id = 'sym-color';
  const colorPath = createElementStub('path');
  colorPath.setAttribute('fill', 'rgb(255, 0, 0)');
  colorPath.__fill = 'rgb(255, 0, 0)';
  colorPath.__stroke = 'none';
  symColor.appendChild(colorPath);

  const useMid = createElementStub('use');
  useMid.id = 'use-mid';
  useMid.setAttribute('href', '#sym-color');

  const redHostSvg = createElementStub('svg');
  redHostSvg.setAttribute('fill', 'rgb(255, 0, 0)');
  redHostSvg.__fill = 'rgb(255, 0, 0)';
  redHostSvg.__stroke = 'none';
  const redUse = createElementStub('use');
  redUse.setAttribute('href', '#sym-inherit');
  redHostSvg.appendChild(redUse);

  const whiteHostSvg = createElementStub('svg');
  whiteHostSvg.style.setProperty('color', 'rgb(255, 255, 255)');
  whiteHostSvg.__color = 'rgb(255, 255, 255)';
  whiteHostSvg.__fill = 'none';
  whiteHostSvg.__stroke = 'none';
  const whiteUse = createElementStub('use');
  whiteUse.setAttribute('href', '#sym-cc');
  whiteHostSvg.appendChild(whiteUse);

  const chainedSvg = createElementStub('svg');
  const chainedUse = createElementStub('use');
  chainedUse.setAttribute('href', '#use-mid');
  chainedSvg.appendChild(chainedUse);

  const shadowSym = createElementStub('symbol');
  shadowSym.id = 'shadow-mono';
  const shadowPath = createElementStub('path');
  shadowPath.setAttribute('fill', '#000000');
  shadowPath.__fill = 'rgb(0, 0, 0)';
  shadowPath.__stroke = 'none';
  shadowSym.appendChild(shadowPath);

  const shadowHost = createElementStub('div');
  const shadowRoot = {
    host: shadowHost,
    children: [],
    styleSheets: [],
    adoptedStyleSheets: [],
    getElementById: (id) => (id === 'shadow-mono' ? shadowSym : null),
    querySelectorAll: () => [],
    appendChild(node) { this.children.push(node); node.parentNode = this; return node; },
  };
  shadowHost.shadowRoot = shadowRoot;
  const shadowSvg = createElementStub('svg');
  const shadowUse = createElementStub('use');
  shadowUse.setAttribute('href', '#shadow-mono');
  shadowUse.getRootNode = () => shadowRoot;
  shadowSvg.appendChild(shadowUse);
  shadowRoot.appendChild(shadowSvg);

  const sandbox = loadScriptSandbox({
    media: [redHostSvg, whiteHostSvg, chainedSvg, shadowHost],
  });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  const origGetById = sandbox.document.getElementById;
  sandbox.document.getElementById = (id) => {
    if (id === 'sym-inherit') return symInherit;
    if (id === 'sym-cc') return symCurrentColor;
    if (id === 'sym-color') return symColor;
    if (id === 'use-mid') return useMid;
    return origGetById(id);
  };

  sandbox.__menuCommands['切换']();

  assert.equal(redHostSvg.hasAttribute('data-11ze-monochrome-invert'), false, '引用红色宿主 fill 的 sprite 图标应判彩色不反色');
  assert.equal(whiteHostSvg.hasAttribute('data-11ze-monochrome-invert'), false, '引用白色宿主 currentColor 的 sprite 图标在亮转暗下不应反色');
  assert.equal(chainedSvg.hasAttribute('data-11ze-monochrome-invert'), false, '链式 <use> 指向彩色 symbol 不应反色');
  assert.equal(shadowSvg.hasAttribute('data-11ze-monochrome-invert'), true, 'ShadowRoot 内同根 <use> 单色图标应反色');
});

test('外链 SVG img 相对路径解析、fetch 失败撤标与 SVG/IMG 自身背景感知', async () => {
  const flush = () => new Promise((r) => setImmediate(r));
  const relImg = createElementStub('img');
  relImg.setAttribute('src', '/icons/brand.svg');
  relImg.src = 'https://example.com/icons/brand.svg';
  relImg.complete = true;
  relImg.naturalWidth = 40;
  relImg.naturalHeight = 40;

  const swapImg = createElementStub('img');
  swapImg.src = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#000000" d="M0 0h24v24H0z"/></svg>')}`;

  const greenBgSvg = createElementStub('svg');
  greenBgSvg.__backgroundColor = 'rgb(35, 134, 54)';
  const greenSvgPath = createElementStub('path');
  greenSvgPath.__fill = 'rgb(255, 255, 255)';
  greenSvgPath.__stroke = 'none';
  greenBgSvg.appendChild(greenSvgPath);

  const sandbox = loadScriptSandbox({
    media: [relImg, swapImg, greenBgSvg],
    autoFlushFrames: true,
    fetchImpl: (url) => {
      if (url === 'https://example.com/icons/brand.svg') {
        return Promise.resolve({
          ok: true,
          text: () => Promise.resolve('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="#000000" d="M0 0h40v40H0z"/></svg>'),
        });
      }
      return Promise.reject(new TypeError('CORS blocked'));
    },
  });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();
  await flush();
  await flush();
  sandbox.__flushFrames();

  assert.equal(relImg.hasAttribute('data-11ze-monochrome-invert'), true, '相对路径解析后为 https 的 .svg img 应走 fetch 反色');
  assert.equal(swapImg.hasAttribute('data-11ze-monochrome-invert'), true, '初始黑色单色 SVG img 应反色');

  swapImg.setAttribute('src', '/icons/broken.svg');
  swapImg.src = 'https://example.com/icons/broken.svg';
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'src', target: swapImg }]);
  await flush();
  await flush();
  sandbox.__flushFrames();

  assert.equal(swapImg.hasAttribute('data-11ze-monochrome-invert'), false, '外链 SVG fetch 失败后应触发重扫并撤回旧反色标记');

  const lightSandbox = loadScriptSandbox({ media: [greenBgSvg] });
  lightSandbox.document.body.__backgroundColor = 'rgb(13, 17, 23)';
  lightSandbox.__menuCommands['切换']();
  assert.equal(greenBgSvg.hasAttribute('data-11ze-monochrome-invert'), false, '自身为绿底的白色 SVG 在暗转亮下不得反色');
});

test('CSS 现代边界：逻辑边框 pending 简写、/ none alpha、畸形 light-dark 与 background var() text', () => {
  const { parseColorToRgba, rewriteStyleSheetRules } = loadScriptHooks();

  const noneAlpha = parseColorToRgba('oklch(0.985 0 none / none)');
  assert.ok(noneAlpha && noneAlpha[0] >= 245 && noneAlpha[3] === 0, `oklch / none alpha 应解析为 alpha=0 近白，实际 ${noneAlpha}`);

  const malformedLd = rewriteStyleSheetRules(
    [createRuleStub({ selectorText: '.bad-ld', declarations: { color: 'light-dark(#fff, )' } })],
    'dark',
  );
  assert.doesNotMatch(malformedLd, /color:\s*;/, `畸形 light-dark 不得输出空属性值：${malformedLd}`);

  const createPendingRule = (selectorText, emptyLonghands, shorthandName, shorthandVal) => {
    const style = createStyleDeclarationStub();
    const origGetVal = style.getPropertyValue;
    for (const k of emptyLonghands) style.setProperty(k, 'placeholder');
    return {
      type: 1,
      selectorText,
      style: new Proxy(style, {
        get(target, prop) {
          if (prop === 'getPropertyValue') {
            return (name) => {
              if (name === shorthandName) return shorthandVal;
              if (emptyLonghands.includes(name)) return '';
              return origGetVal(name);
            };
          }
          return target[prop];
        },
      }),
    };
  };

  const blockCss = rewriteStyleSheetRules(
    [createPendingRule('.blk', ['border-block-start-color', 'border-block-end-color'], 'border-block-color', 'var(--bd)')],
    'dark',
  );
  assert.match(blockCss, /border-block-color:\s*var\(--11ze-bd--bd,\s*var\(--bd\)\)/, `border-block-color pending 简写应改写：${blockCss}`);

  const inlineCss = rewriteStyleSheetRules(
    [createPendingRule('.inl', ['border-inline-start-color', 'border-inline-end-color'], 'border-inline-color', 'var(--bd)')],
    'dark',
  );
  assert.match(inlineCss, /border-inline-color:\s*var\(--11ze-bd--bd,\s*var\(--bd\)\)/, `border-inline-color pending 简写应改写：${inlineCss}`);

  const clipTextPending = rewriteStyleSheetRules(
    [createPendingRule('.clip-var', ['background-image'], 'background', 'linear-gradient(90deg, var(--a), var(--b)) text')],
    'dark',
  );
  assert.match(clipTextPending, /--11ze-fg--a/, `background var() text 简写应按 fg 改写 --a：${clipTextPending}`);
  assert.match(clipTextPending, /--11ze-fg--b/, `background var() text 简写应按 fg 改写 --b：${clipTextPending}`);
});
