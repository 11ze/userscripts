'use strict';

/**
 * 反转色模式状态模块测试
 *
 * 通过 vm 桩环境执行 color_mode_switch.user.js 全文，从 window.__COLOR_MODE_SWITCH_TEST__
 * 条件钩子取出 IIFE 内部函数。
 * 见 plans/2026-08-16-color-mode-switch-deepening.md。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/color_mode_switch.user.js');
const sourceText = fs.readFileSync(sourcePath, 'utf8');

function createElementStub(tag) {
  const listeners = new Map();
  const attributes = new Map();
  const style = {
    setProperty(name, value, priority = '') {
      if (value === '') this.removeProperty(name);
      else { this[name] = value; this[`${name}:priority`] = priority; }
    },
    getPropertyValue(name) { return this[name] ?? ''; },
    getPropertyPriority(name) { return this[`${name}:priority`] ?? ''; },
    removeProperty(name) { delete this[name]; delete this[`${name}:priority`]; },
  };
  return {
    tagName: tag,
    nodeType: 1,
    style,
    children: [],
    isConnected: true,
    hasAttribute(name) { return attributes.has(name); },
    setAttribute(name, value) {
      attributes.set(name, value);
      if (name === 'id') this.id = value;
    },
    removeAttribute(name) { attributes.delete(name); },
    getAttribute(name) {
      return name === 'style' ? JSON.stringify(style) : attributes.get(name) ?? null;
    },
    getBoundingClientRect() {
      return this.__rect ?? { width: 100, height: 40 };
    },
    matches(selector) {
      return selector.split(',').some((name) => name.trim() === '*' || name.trim() === tag);
    },
    querySelectorAll(selector) {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector),
      ]);
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; },
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) ?? null; },
    appendChild(child) {
      this.children.push(child);
      child.parentElement = this;
    },
    remove() {
      this.isConnected = false;
      const list = this.parentElement?.children;
      if (!list) return;
      const index = list.indexOf(this);
      if (index !== -1) list.splice(index, 1);
      this.parentElement = null;
    },
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    fire(type) {
      listeners.get(type)?.call(this);
    },
  };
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

function loadScriptSandbox({ storage, readyState = 'complete', media = [], autoFlushFrames = true } = {}) {
  const domListeners = new Map();
  const frames = new Map();
  let frameId = 0;
  const sandbox = {
    atob: globalThis.atob,
    innerWidth: 1280,
    innerHeight: 800,
    console: {
      log() {},
      error() {},
      warn() {},
    },
    localStorage: storage ?? createStorageStub(),
    document: {
      readyState,
      addEventListener(type, handler) {
        domListeners.set(type, handler);
      },
      createElementNS(_, tag) {
        return createElementStub(tag);
      },
      createElement(tag) {
        const el = createElementStub(tag);
        if (tag === 'canvas') {
          el.getContext = () => ({
            clearRect() {},
            drawImage(img) { this.__lastImg = img; },
            getImageData(x, y, w, h) {
              const img = this.__lastImg;
              if (img?.__tainted) throw new Error('SecurityError');
              return { data: img?.__pixels ?? new Uint8ClampedArray(w * h * 4) };
            },
          });
        }
        return el;
      },
      body: createElementStub('body'),
      querySelectorAll(selector) { return this.body.querySelectorAll(selector); },
    },
    getComputedStyle(element) {
      // 记录读取瞬间冻结表状态：采集期间必须 disabled===false（过渡冻结中）
      sandbox.__freezeAtRead = sandbox.__styleElements.length > 1
        ? sandbox.__styleElements[1].disabled
        : null;
      const filter = element.style.filter === 'inherit' ? element.parentElement.style.filter : element.style.filter;
      const computed = {
        filter: filter ?? element.__filter ?? 'none',
        fill: element.__fill ?? 'rgb(0, 0, 0)',
        stroke: element.__stroke ?? 'none',
        backgroundColor: element.__backgroundColor ?? '',
        position: element.__position ?? 'static',
      };
      // 逐次读取日志：锁定"读发生在哪次写入之后、冻结与否"的次序契约
      sandbox.__computedReads.push({ element, frozen: sandbox.__freezeAtRead, filter: computed.filter });
      return computed;
    },
    __observers: [],
    __computedReads: [],
    __styleCalls: [],
    __styleElements: [],
    __styleRemovals: 0,
    GM_addStyle(css) {
      sandbox.__styleCalls.push(css);
      const sheet = {
        disabled: false,
        remove() {
          sandbox.__styleRemovals++;
        },
      };
      sandbox.__styleElements.push(sheet);
      return sheet;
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
  sandbox.__domListeners = domListeners;
  sandbox.MutationObserver = class {
    constructor(callback) {
      this.callback = (records) => {
        callback(records);
        if (autoFlushFrames) sandbox.__flushFrames();
      };
      sandbox.__observers.push(this);
    }
    observe() {}
    disconnect() { this.disconnected = true; }
  };
  for (const element of media) sandbox.document.body.appendChild(element);

  vm.createContext(sandbox);
  vm.runInContext(sourceText, sandbox, { filename: 'color_mode_switch.user.js' });

  return sandbox;
}

function loadScriptHooks() {
  return loadScriptSandbox().__COLOR_MODE_SWITCH_TEST__.hooks;
}

// 按 CSS Filter 的中性灰公式验收实际生成的滤镜；色相旋转与 keep 饱和对中性灰都是恒等。
function applyNeutralFilter(value, filter) {
  filter = filter.replace(/var\(--11ze-original-filter,\s*\)/g, '');
  for (const [, name, amount] of filter.matchAll(/([\w-]+)\(([^)]+)\)/g)) {
    assert.ok(
      ['invert', 'contrast', 'hue-rotate', 'saturate', 'brightness', 'url'].includes(name),
      `未支持的验收滤镜：${name}`,
    );
    if (name === 'invert') value = value + (255 - 2 * value) * Number(amount);
    if (name === 'contrast') value = (value - 127.5) * Number(amount) + 127.5;
    if (name === 'brightness') value = value * Number(amount);
    if (name === 'url' && amount.includes('reverse-color-mode-dark-tone-inv')) {
      const normalized = Math.max(0, Math.min(1, ((value / 255) - 0.05) / 0.9));
      value = (normalized ** (1 / 0.68)) * 255;
    } else if (name === 'url' && amount.includes('reverse-color-mode-dark-tone')) {
      const normalized = Math.max(0, Math.min(1, value / 255));
      value = (0.9 * (normalized ** 0.68) + 0.05) * 255;
    }
    value = Math.max(0, Math.min(255, value));
  }
  return value;
}

function pageFilterOf(css) {
  return css.match(/html\s*\{\s*filter:\s*([^;]+)/)[1];
}

function mediaFilterOf(css) {
  return css.match(/img, video[^{}]+\{\s*filter:\s*([^;]+)/)[1];
}

test('分向调色（暗色方向）：纯黑字封顶 #f2，纯白底落到 #0d，中灰经感知伽马抬升', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  const pageFilter = pageFilterOf(css);
  assert.match(pageFilter, /url\(#reverse-color-mode-dark-tone\)/, '暗色方向由感知伽马曲线收端点并抬中灰');
  assert.ok(Math.abs(applyNeutralFilter(0, pageFilter) - 242.25) < 0.01);
  assert.ok(Math.abs(applyNeutralFilter(255, pageFilter) - 12.75) < 0.01);
  const mid = applyNeutralFilter(127.5, pageFilter);
  assert.ok(mid > 150 && mid < 162, `中灰应经伽马曲线抬升至约 155.8，实际为 ${mid}`);
});

test('分向调色（亮色方向）：#121212 底抬回 #f6，正文保持 #18', () => {
  const { buildReverseColorCss, TUNING } = loadScriptHooks();
  const pageFilter = pageFilterOf(buildReverseColorCss(TUNING.light));
  assert.match(pageFilter, /brightness\(1\.04\)/, 'invert+contrast 族上限只有 1−L，抬底必须另加亮度');
  assert.doesNotMatch(pageFilter, /contrast/);
  assert.ok(Math.abs(applyNeutralFilter(18, pageFilter) - 246.48) < 0.01);
  assert.ok(Math.abs(applyNeutralFilter(232, pageFilter) - 23.92) < 0.01);
});

test('媒体补偿按当前链求逆：暗向 saturate+伽马逆滤镜，亮向 brightness', () => {
  const { buildReverseColorCss, TUNING } = loadScriptHooks();
  const mediaOf = mediaFilterOf;
  assert.match(
    mediaOf(buildReverseColorCss(TUNING.dark)),
    /saturate\(1\.0526315789473684\) url\(#reverse-color-mode-dark-tone-inv\) hue-rotate\(180deg\) invert\(1\)/,
  );
  assert.match(
    mediaOf(buildReverseColorCss(TUNING.light)),
    /brightness\(0\.9615384615384615\) hue-rotate\(180deg\) invert\(1\)/,
  );
});

test('亮向媒体补偿：灰阶往返无损', () => {
  const { buildReverseColorCss, TUNING } = loadScriptHooks();
  const css = buildReverseColorCss(TUNING.light);
  const pageFilter = pageFilterOf(css);
  const mediaFilter = mediaFilterOf(css);
  for (const value of [32, 64, 128, 192, 224]) {
    const result = applyNeutralFilter(applyNeutralFilter(value, mediaFilter), pageFilter);
    assert.ok(Math.abs(result - value) < 0.01, `灰阶 ${value} 不应改变，实际为 ${result}`);
  }
});

test('暗向媒体补偿：黑位与高光封顶（端点压缩的已知代价）', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  const pageFilter = pageFilterOf(css);
  const mediaFilter = mediaFilterOf(css);
  const roundTrip = (value) => applyNeutralFilter(applyNeutralFilter(value, mediaFilter), pageFilter);
  assert.ok(Math.abs(roundTrip(0) - 12.75) < 0.01, '纯黑裁到 #0d');
  assert.ok(Math.abs(roundTrip(255) - 242.25) < 0.01, '纯白裁到 #f2，正好压掉照片眩光');
});

test('原生细节：选区按链预反算、仅亮向文字灰度抗锯齿；根滚动条刻意不动', () => {
  const { buildReverseColorCss, TUNING } = loadScriptHooks();
  const dark = buildReverseColorCss(TUNING.dark);
  assert.match(dark, /::selection \{\s*background: #b8d8fe !important;/, '选区源色按链预反算');
  assert.doesNotMatch(
    dark,
    /-webkit-font-smoothing:\s*antialiased/,
    '暗向先按白底深字光栅化再反相，灰度抗锯齿叠加 sRGB 反相会让笔画双重变细发虚',
  );
  const light = buildReverseColorCss(TUNING.light);
  assert.match(light, /::selection \{\s*background: #162944 !important;/);
  assert.match(light, /-webkit-font-smoothing:\s*antialiased/, '亮向先按暗底浅字光栅化再反相，保留灰度抗锯齿抑制偏粗');
  for (const css of [dark, light]) {
    assert.doesNotMatch(
      css,
      /::-webkit-scrollbar/,
      '改根滚动条会在 macOS 上把叠加滚动条换成常驻经典条、挤占布局，开合时正文跳动',
    );
    assert.doesNotMatch(
      css,
      /\bcolor-scheme\s*:/,
      '设 color-scheme: dark 会让 UA 控件与未设色正文先按暗色画再被根滤镜反相成浅色，反而错位',
    );
  }
});

test('判向：body 亮色背景走暗色链，暗色背景走亮色链', () => {
  const light = loadScriptSandbox();
  light.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  light.__menuCommands['切换']();
  assert.match(light.__styleCalls[0], /url\(#reverse-color-mode-dark-tone\)/, '亮页反相成暗色');

  const dark = loadScriptSandbox();
  dark.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  dark.__menuCommands['切换']();
  const pageRule = dark.__styleCalls[0].match(/html\s*\{[^}]*\}/)[0];
  assert.match(pageRule, /brightness\(1\.04\)/, '暗页反相成亮色');
  assert.doesNotMatch(pageRule, /reverse-color-mode-dark-tone/, '暗色方向才用伽马曲线收端点');
});

test('判向（透明回退）：body 透明读 html，都透明按亮页处理', () => {
  const fromHtml = loadScriptSandbox();
  fromHtml.document.body.__backgroundColor = 'rgba(0, 0, 0, 0)';
  const html = createElementStub('html');
  html.__backgroundColor = 'rgb(10, 10, 10)';
  fromHtml.document.documentElement = html;
  fromHtml.__menuCommands['切换']();
  assert.match(fromHtml.__styleCalls[0].match(/html\s*\{[^}]*\}/)[0], /brightness\(1\.04\)/);

  const fallback = loadScriptSandbox();
  fallback.document.body.__backgroundColor = 'transparent';
  fallback.document.documentElement = createElementStub('html');
  fallback.__menuCommands['切换']();
  assert.match(fallback.__styleCalls[0].match(/html\s*\{[^}]*\}/)[0], /url\(#reverse-color-mode-dark-tone\)/, '无可用背景色时按亮页处理');
});

test('颜色解析：rgb / color(srgb) / oklch / oklab / lab / lch，透明与未知', () => {
  const { parseColor } = loadScriptHooks();
  const luminance = (value) => parseColor(value)?.luminance;
  assert.ok(luminance('rgb(255, 255, 255)') > 0.99);
  assert.ok(luminance('rgb(18, 18, 18)') < 0.01);
  assert.ok(luminance('rgb(250, 250, 250)') > 0.9);
  assert.ok(luminance('color(srgb 1 1 1)') > 0.99);
  assert.ok(luminance('oklch(1 0 0)') > 0.99, 'Tailwind v4 的 bg-white 是 oklch(1 0 0)');
  assert.ok(luminance('oklch(0.2 0 0)') < 0.01);
  assert.ok(luminance('oklab(0.95 0 0)') > 0.8);
  assert.ok(luminance('lab(6 0 0)') < 0.01);
  assert.ok(luminance('lch(60 0 0)') > 0.1 && luminance('lch(60 0 0)') < 0.3);
  assert.equal(parseColor('rgba(0, 0, 0, 0)').alpha, 0);
  assert.equal(parseColor('transparent').alpha, 0);
  assert.equal(parseColor('hsl(0 0% 0%)'), null);
});

test('媒体补偿：页面柔化后，照片与按钮的中间灰阶不随页面变灰', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  const pageFilter = pageFilterOf(css);
  const mediaFilter = mediaFilterOf(css);
  for (const value of [32, 64, 128, 192, 224]) {
    const result = applyNeutralFilter(applyNeutralFilter(value, mediaFilter), pageFilter);
    assert.ok(Math.abs(result - value) < 0.01, `灰阶 ${value} 不应改变，实际为 ${result}`);
  }
});

test('全屏视频：顶层内容只保留站点滤镜，不再叠加媒体补偿', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  const fullscreenRule = css.match(/:fullscreen,[^{]+\{([^}]+)\}/);
  assert.ok(fullscreenRule, '全屏内容脱离根滤镜后，必须撤掉反向补偿');
  assert.match(fullscreenRule[0], /:fullscreen :is\(img, video, iframe, canvas, svg\)/, '覆盖全屏容器内的媒体');
  assert.match(fullscreenRule[1], /filter:\s*var\(--11ze-original-filter, none\)\s*!important/);
});

test('原有媒体滤镜：启用时保留灰度，关闭时清理脚本属性且不改站点样式', () => {
  const photo = createElementStub('img');
  photo.style.filter = 'grayscale(1)';
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  const css = sandbox.__styleCalls[0];
  assert.match(css, /filter:\s*var\(--11ze-original-filter,\s*\)\s+saturate\(/, '站点滤镜须先执行，再做媒体补偿');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.filter, 'grayscale(1)');
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), '');
  assert.equal(sandbox.__observers[0].disconnected, true);
});

test('原有 important 滤镜：补偿生效且关闭后还原内联值与优先级', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'grayscale(1)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  assert.match(photo.style.filter, /var\(--11ze-original-filter,\s*\).*reverse-color-mode-dark-tone-inv/, '内联 important 不能挡住媒体补偿');
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.filter, 'grayscale(1)');
  assert.equal(photo.style.getPropertyPriority('filter'), 'important');
});

test('样式表 important 滤镜：采集计算值并用内联补偿，关闭后不留 filter 声明', () => {
  const photo = createElementStub('img');
  photo.__filter = 'grayscale(1)';
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  assert.match(photo.style.filter, /var\(--11ze-original-filter,\s*\).*reverse-color-mode-dark-tone-inv/);
  assert.equal(photo.style.getPropertyPriority('filter'), 'important');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('filter'), '');
});

test('动态媒体：追加图片、修改滤镜及移除元素时同步并清理', () => {
  const sandbox = loadScriptSandbox();
  sandbox.__menuCommands['切换']();
  const photo = createElementStub('img');
  photo.style.filter = 'blur(2px)';
  sandbox.document.body.appendChild(photo);
  const observer = sandbox.__observers[0];
  observer.callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [photo] }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'blur(2px)');
  photo.style.filter = 'grayscale(1)';
  observer.callback([{ type: 'attributes', attributeName: 'style', target: photo }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  photo.isConnected = false;
  observer.callback([{ type: 'childList', target: sandbox.document.body, addedNodes: [] }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), '');
  assert.equal(photo.style.filter, 'grayscale(1)');
});

test('动态 SVG：内部路径改为彩色后撤掉单色标记', () => {
  const icon = createElementStub('svg');
  const shape = createElementStub('path');
  shape.__fill = 'rgb(255, 255, 255)';
  icon.appendChild(shape);
  const sandbox = loadScriptSandbox({ media: [icon] });
  sandbox.__menuCommands['切换']();
  assert.equal(icon.getAttribute('data-11ze-monochrome'), '');
  shape.__fill = 'rgb(255, 0, 0)';
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'fill', target: shape }]);
  assert.equal(icon.getAttribute('data-11ze-monochrome'), null);
  assert.match(icon.style.filter, /var\(--11ze-original-filter, \) saturate\(/, '转彩色后挂上媒体补偿');
});

test('全屏切换：进入时撤掉补偿，退出时恢复，原有 important 滤镜保持不变', () => {
  const video = createElementStub('video');
  video.style.setProperty('filter', 'grayscale(1)', 'important');
  const sandbox = loadScriptSandbox({ media: [video] });
  sandbox.__menuCommands['切换']();
  const normalFilter = video.style.filter;
  sandbox.document.fullscreenElement = video;
  sandbox.__domListeners.get('fullscreenchange')();
  assert.equal(video.style.filter, 'var(--11ze-original-filter, none)');
  assert.equal(video.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  sandbox.document.fullscreenElement = null;
  sandbox.__domListeners.get('fullscreenchange')();
  assert.equal(video.style.filter, normalFilter);
  sandbox.__menuCommands['切换']();
  assert.equal(video.style.filter, 'grayscale(1)');
});

test('滤镜更新：不采集自己的补偿，保留站点的新值和关闭前尚未处理的修改', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'grayscale(1)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  const observer = sandbox.__observers[0];
  observer.callback([{ type: 'attributes', attributeName: 'style', target: photo }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  photo.style.setProperty('filter', 'blur(2px)', 'important');
  observer.callback([{ type: 'attributes', attributeName: 'style', target: photo }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'blur(2px)');
  photo.style.setProperty('filter', 'sepia(1)', 'important');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.filter, 'sepia(1)', '关闭不能覆盖站点刚写入的新值');
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), '');
});

// 纵深防御：内联 filter 若被写回 computed 展开链（写入方不限），尾部带脚本补偿，
// 采集时若不剥离，每轮重算链叠一层（闪、卡、负片）。
const EXPANDED_CHAIN_ROUNDED = ' saturate(1.05263) url("#reverse-color-mode-dark-tone-inv") hue-rotate(180deg) invert(1)';
const EXPANDED_CHAIN_DRIFT = ' saturate(1.0526) url("#reverse-color-mode-dark-tone-inv") hue-rotate(179.867deg) invert(0.999261)';
const EXPANDED_CHAIN_FULL_URL = ' saturate(1.05263) url("https://openuserjs.org/users/11ze/scripts#reverse-color-mode-dark-tone-inv") hue-rotate(180deg) invert(1)';
const EXPANDED_CHAIN_LIGHT = ' brightness(0.96154) hue-rotate(180deg) invert(1)';

function writeInlineFilter(sandbox, photo, filter) {
  photo.style.setProperty('filter', filter, 'important');
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'style', target: photo }]);
}

test('补偿链自捕获回归：写回 6 位舍入展开链，采集时剥离且关闭不残留', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'brightness(0.94)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  writeInlineFilter(sandbox, photo, `brightness(0.94)${EXPANDED_CHAIN_ROUNDED}`);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'brightness(0.94)', '展开链须剥离尾部补偿，只采站点滤镜');
  assert.match(photo.style.filter, /^var\(--11ze-original-filter,\s*\)/, '补偿仍走模板拼接');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('filter'), 'brightness(0.94)', '关闭还原站点原值，不残留补偿链');
  assert.equal(photo.style.getPropertyPriority('filter'), 'important');
});

test('补偿链自捕获回归：写回插值漂移形态同样剥离', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'brightness(0.94)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  writeInlineFilter(sandbox, photo, `brightness(0.94)${EXPANDED_CHAIN_DRIFT}`);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'brightness(0.94)');
});

test('补偿链自捕获回归：带完整源 URL 的逆滤镜展开链同样剥离', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'brightness(0.94)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  writeInlineFilter(sandbox, photo, `brightness(0.94)${EXPANDED_CHAIN_FULL_URL}`);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'brightness(0.94)');
});

test('补偿链自捕获回归：多层污染链一次全剥离，元素随重算自愈', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'brightness(0.94)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  writeInlineFilter(sandbox, photo, `brightness(0.94)${EXPANDED_CHAIN_ROUNDED}${EXPANDED_CHAIN_DRIFT}`);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'brightness(0.94)');
});

test('补偿链自捕获回归：站点无滤镜时写回的纯链剥离为 initial，关闭后无残留', () => {
  const photo = createElementStub('img');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  writeInlineFilter(sandbox, photo, EXPANDED_CHAIN_ROUNDED.trim());
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'initial');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('filter'), '');
});

test('补偿链增长断根：反复写回展开链，采集原值逐轮不叠层', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'brightness(0.94)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  for (let round = 1; round <= 3; round++) {
    writeInlineFilter(sandbox, photo, `brightness(0.94)${EXPANDED_CHAIN_ROUNDED.repeat(round)}`);
    assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'brightness(0.94)', `第 ${round} 轮采集不得叠层`);
  }
});

test('补偿链签名不误剥：站点自带 invert+hue-rotate 暗色滤镜原样采集', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'grayscale(1)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  writeInlineFilter(sandbox, photo, 'invert(1) hue-rotate(180deg)');
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'invert(1) hue-rotate(180deg)', '顺序与三元组签名不符，是站点原值');
});

// weekly.tw93.fun 第二轮排查定案：站点 .card-cover 带 transition:filter，采集周期内
// 恢复/重挂会让过渡反复重定向，飞行中的 getComputedStyle 返回插值中间值（实测
// contrast(1.0314) hue-rotate(107.384deg) invert(0.596579) ≈ 59.6% 插值点）被采为站点原值。
test('采集冻结：读取期间过渡被禁用，读取后恢复且不残留', () => {
  const photo = createElementStub('img');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  const freezeSheet = sandbox.__styleElements[1];
  assert.ok(freezeSheet, '开启反转时随反转样式表一并注入冻结表');
  assert.equal(sandbox.__styleCalls[1].includes('transition'), true, '冻结表须禁用过渡');
  assert.equal(freezeSheet.disabled, true, '非采集期间不得冻结站点过渡');
  photo.__filter = 'grayscale(1)';
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'class', target: photo }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  assert.equal(sandbox.__freezeAtRead, false, '采集读取期间过渡必须处于冻结状态');
  assert.equal(freezeSheet.disabled, true, '采集结束后冻结表回到禁用');
  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.__styleRemovals, 2, '关闭时两张样式表一并移除');
});

test('采集冻结契约：覆盖全部媒体与全屏容器，特异性压过 class 级 !important 过渡', () => {
  const css = loadScriptHooks().buildCaptureFreezeCss();
  for (const tag of ['img', 'video', 'iframe', 'canvas', 'svg', ':fullscreen']) {
    assert.ok(css.includes(tag), `冻结表须覆盖 ${tag}`);
  }
  assert.match(css, /transition:\s*none\s*!important/, '过渡须整表禁用');
  assert.match(css, /:not\(#/, '特异性须含 ID 位，压过 Tailwind .!transition 这类 class 级 !important 过渡');
});

// 第三轮排查定案：读原值时反转表停用，引擎把 none 记为前置样式；解冻边界
// none ≠ 补偿链会创建 0.12s 过渡——首屏从恒等（负片）渐回补偿即闪烁，无后续重算的
// 元素停在负片。解冻前须逐元素回读一次，把终值落定为最后记录的计算值。
// 桩不执行真过渡引擎，锁定次序契约：每个媒体的末次 computed 读取都在末次写入之后、且处于冻结区。
test('采集落定：每个媒体末次写入后、解冻前各回读一次 computed', () => {
  const photo = createElementStub('img');
  const cover = createElementStub('img');
  const sandbox = loadScriptSandbox({ media: [photo, cover] });
  sandbox.__menuCommands['切换']();
  for (const element of [photo, cover]) {
    const reads = sandbox.__computedReads.filter((read) => read.element === element);
    const last = reads[reads.length - 1];
    assert.ok(last, '媒体须有 computed 读取');
    assert.ok(last.filter.includes('var('), '末次读取须在补偿写入之后（落定终值，而非读取时的原值）');
    assert.equal(last.frozen, false, '落定读取须在解冻之前（冻结区内）');
  }
  // 关闭同一边界：清内联补偿也须冻结落定，否则 chain→none 过渡照样创建（关闭闪烁）
  sandbox.__menuCommands['切换']();
  for (const element of [photo, cover]) {
    const reads = sandbox.__computedReads.filter((read) => read.element === element);
    const last = reads[reads.length - 1];
    assert.ok(last, '关闭后媒体仍须有 computed 读取');
    assert.ok(!last.filter.includes('var('), '关闭的末次读取须在补偿清除之后（落定站点原值）');
    assert.equal(last.frozen, false, '关闭的落定读取须在冻结表移除之前（冻结区内）');
  }
});

test('迟到的样式表：加载后重新采集站点滤镜', () => {
  const photo = createElementStub('img');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  photo.__filter = 'grayscale(1)';
  sandbox.__domListeners.get('load')({ target: { tagName: 'LINK' } });
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
});

test('删除样式节点：重读 head 子树外的图片并撤掉已失效的灰度', () => {
  const photo = createElementStub('img');
  photo.__filter = 'grayscale(1)';
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  photo.__filter = 'none';
  sandbox.__observers[0].callback([{
    type: 'childList', target: createElementStub('head'),
    addedNodes: [], removedNodes: [createElementStub('style')],
  }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'initial');
});

test('相邻元素 class 改动：重读目标子树外新匹配滤镜的图片', () => {
  const photo = createElementStub('img');
  const sibling = createElementStub('div');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.document.body.appendChild(sibling);
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'initial');
  photo.__filter = 'blur(2px)';
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'class', target: sibling }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'blur(2px)');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('filter'), '');
});

test('全页重读：全屏容器本身的站点滤镜也必须更新', () => {
  const container = createElementStub('div');
  container.__filter = 'grayscale(1)';
  container.appendChild(createElementStub('video'));
  const sandbox = loadScriptSandbox({ media: [container] });
  sandbox.__menuCommands['切换']();
  sandbox.document.fullscreenElement = container;
  sandbox.__domListeners.get('fullscreenchange')();
  assert.equal(container.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  container.__filter = 'blur(2px)';
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'class', target: container }]);
  assert.equal(container.style.getPropertyValue('--11ze-original-filter'), 'blur(2px)');
});

test('嵌套媒体继承滤镜：先还原整批原始声明，再读取子元素计算值', () => {
  const outer = createElementStub('svg');
  outer.style.filter = 'grayscale(1)';
  const inner = createElementStub('svg');
  inner.style.filter = 'inherit';
  outer.appendChild(inner);
  const sandbox = loadScriptSandbox({ media: [outer] });
  sandbox.__menuCommands['切换']();
  assert.equal(inner.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  // 重新采集时也不能读到父元素已经挂上的脚本补偿。
  sandbox.__observers[0].callback([{ type: 'attributes', attributeName: 'class', target: outer }]);
  assert.equal(inner.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  sandbox.__menuCommands['切换']();
  assert.equal(inner.style.filter, 'inherit');
});

test('测试钩子暴露状态模块函数', () => {
  const hooks = loadScriptHooks();
  assert.equal(typeof hooks.readState, 'function');
  assert.equal(typeof hooks.writeState, 'function');
  assert.equal(typeof hooks.buildReverseColorCss, 'function');
});

test('readState：存储值 true 读出开启', () => {
  const { readState, STORAGE_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true' });
  assert.equal(readState(storage), true);
});

test('readState：false 与缺省读出关闭', () => {
  const { readState, STORAGE_KEY } = loadScriptHooks();
  assert.equal(readState(createStorageStub({ [STORAGE_KEY]: 'false' })), false);
  assert.equal(readState(createStorageStub()), false);
});

test('readState（隐私模式回归）：getItem 抛异常返回 false', () => {
  const { readState } = loadScriptHooks();
  const brokenStorage = {
    getItem() {
      throw new Error('SecurityError: storage denied');
    },
  };
  assert.equal(readState(brokenStorage), false);
});

test('writeState：写入后存储值正确且返回 true', () => {
  const { writeState, STORAGE_KEY } = loadScriptHooks();
  const storage = createStorageStub();
  assert.equal(writeState(storage, true), true);
  assert.equal(storage.store[STORAGE_KEY], 'true');
  assert.equal(writeState(storage, false), true);
  assert.equal(storage.store[STORAGE_KEY], 'false');
});

test('writeState（写失败回归）：setItem 抛异常返回 false 且存储不变', () => {
  const { writeState, STORAGE_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'false' });
  storage.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  assert.equal(writeState(storage, true), false);
  assert.equal(storage.store[STORAGE_KEY], 'false');
});

test('buildReverseColorCss：html 反转 + 媒体双反转 + 逃生舱', () => {
  const { buildReverseColorCss } = loadScriptHooks();
  const css = buildReverseColorCss();
  assert.ok(css.includes('filter: invert(1) hue-rotate(180deg)'));
  assert.ok(css.includes('img'));
  assert.ok(css.includes('.reverse-color-mode-ignore'));
  assert.ok(css.includes('var(--11ze-original-filter, none)'));
});

test('picture 图片保色：只给 img 抵消反转，不给 picture 包装层加滤镜', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  assert.match(css, /\bimg\s*,/, '实际承载图片的 img 仍须抵消整页反转');
  assert.doesNotMatch(css, /\bpicture\s*[,\{]/, 'picture 与 img 同时反转会让图片再次变成负片');
});

test('背景图容器可读：不对带文字的背景图容器整体抵消反转', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  assert.match(css, /html\s*\{\s*filter:/, '整页仍执行反转');
  assert.doesNotMatch(css, /\[style\*=["']background-image["']\]/, '背景图选择器会连同正文一起抵消反转');
});

test('SVG 图标可读：计算后的黑、白与灰色图标跟随页面变色', () => {
  for (const paint of ['rgb(255, 255, 255)', 'rgb(0, 0, 0)', 'rgb(184, 184, 184)']) {
    const icon = createElementStub('svg');
    icon.__fill = paint;
    const sandbox = loadScriptSandbox({ media: [icon] });
    sandbox.__menuCommands['切换']();
    assert.equal(icon.getAttribute('data-11ze-monochrome'), '', `单色图标 ${paint} 应跟随页面变色`);
    sandbox.__menuCommands['切换']();
    assert.equal(icon.getAttribute('data-11ze-monochrome'), null, '关闭时移除脚本标记');
  }
});

test('混合 SVG 保色：含 currentColor 文字的彩色图表仍按媒体处理', () => {
  const chart = createElementStub('svg');
  const label = createElementStub('text');
  label.__fill = 'rgb(229, 229, 229)';
  const bar = createElementStub('rect');
  bar.__fill = 'rgb(66, 134, 96)';
  chart.appendChild(label);
  chart.appendChild(bar);
  const sandbox = loadScriptSandbox({ media: [chart] });
  sandbox.__menuCommands['切换']();
  assert.equal(chart.getAttribute('data-11ze-monochrome'), null, '彩色图表不能按单色图标处理');
});

test('嵌套 SVG 保色：只让最外层 SVG 抵消反转', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  assert.match(css, /\bsvg\s*,/);
  assert.match(css, /svg svg\s*\{\s*filter:\s*var\(--11ze-original-filter, none\)\s*!important/, '嵌套 SVG 只保留站点滤镜');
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

test('buildReverseColorCss（死规则回归）：不含子集冗余的带冒号选择器', () => {
  const { buildReverseColorCss } = loadScriptHooks();
  assert.ok(!buildReverseColorCss().includes('background-image:'));
});

test('buildReverseColorCss（按钮自反回归）：按钮容器在双反转组内', () => {
  const { buildReverseColorCss } = loadScriptHooks();
  const css = buildReverseColorCss();
  assert.ok(css.includes("[id='11ze-reverse-color-mode-toggle-container']"));
});

test('buildReverseColorCss（图标三层反转回归）：容器内 img 豁免媒体双反转', () => {
  const { buildReverseColorCss } = loadScriptHooks();
  const noComments = buildReverseColorCss().replace(/\/\*[^*]*\*\//g, '');
  const rules = [...noComments.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({
    selector: m[1].trim(),
    body: m[2],
  }));
  const exemption = rules.find(
    (r) => r.selector === "[id='11ze-reverse-color-mode-toggle-container'] img",
  );
  assert.ok(exemption, '容器已带二次反转，容器内 img 再被媒体规则命中会叠成三层（奇数）反转');
  assert.match(exemption.body, /filter:\s*var\(--11ze-original-filter, none\)\s*!important/, '图标只保留站点滤镜，不再增加媒体补偿');
});

test('buildReverseColorCss（选择器合法性回归）：不含数字开头的 ID 选择器', () => {
  const { buildReverseColorCss } = loadScriptHooks();
  const css = buildReverseColorCss();
  assert.ok(!/[#.]11ze/.test(css), '数字开头 ID 是非法 CSS 选择器，会连累整组规则被浏览器丢弃');
});

test('buildReverseColorCss（逃生舱反杀回归）：不含 data-theme / data-color-mode 选择器', () => {
  const css = loadScriptHooks().buildReverseColorCss();
  assert.ok(
    !css.includes('[data-theme]') && !css.includes('[data-color-mode]'),
    '属性选择器特异性 (0,1,0) 高于 html (0,0,1)，挂在 <html> 上的站点整页反转被 filter:none 覆盖失效，图片仍二次反转变负片',
  );
});

test('菜单切换：关→开写入存储并注入反转样式，再切回移除', () => {
  const storage = createStorageStub();
  const sandbox = loadScriptSandbox({ storage });
  const { STORAGE_KEY } = sandbox.__COLOR_MODE_SWITCH_TEST__.hooks;

  sandbox.__menuCommands['切换']();
  assert.equal(storage.store[STORAGE_KEY], 'true');
  assert.equal(sandbox.__styleCalls.length, 2, '反转样式表 + 采集冻结表');

  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.__styleRemovals, 2);
  assert.equal(sandbox.__styleCalls.length, 2, '关闭不重复注入');
});

test('菜单切换（写失败回归）：存储写失败时不注入样式', () => {
  const storage = createStorageStub();
  storage.setItem = () => {
    throw new Error('QuotaExceededError');
  };
  const sandbox = loadScriptSandbox({ storage });

  sandbox.__menuCommands['切换']();
  assert.equal(sandbox.__styleCalls.length, 0, '写失败短路，UI 保持原状');
});

test('初始状态开启：init 即注入反转样式', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true' });
  const sandbox = loadScriptSandbox({ storage });

  assert.equal(sandbox.__styleCalls.length, 2, 'init 即注入反转与冻结两张样式表');
});

test('时序（闪白回归）：document-start 即注样式与菜单，按钮等 DOMContentLoaded', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true' });
  const sandbox = loadScriptSandbox({ storage, readyState: 'loading' });

  assert.equal(sandbox.__styleCalls.length, 2, '样式在 DOM 就绪前已注入');
  assert.match(sandbox.__styleCalls[0], /html\s*\{/, '反转表先注入防闪白，冻结表随后');
  assert.ok(sandbox.__menuCommands['切换'], '菜单命令即时注册');
  assert.ok(!getToggleButton(sandbox).container, 'body 未就绪，不挂按钮');

  sandbox.__domListeners.get('DOMContentLoaded')();
  assert.ok(getToggleButton(sandbox).button, 'DOMContentLoaded 后挂载按钮');
});

function readUserScriptHeader() {
  return sourceText.slice(0, sourceText.indexOf('==/UserScript=='));
}

test('元数据（iframe 回归）：头部声明 @noframes', () => {
  assert.ok(readUserScriptHeader().includes('@noframes'));
});

test('元数据（闪白回归）：头部声明 @run-at document-start', () => {
  assert.match(readUserScriptHeader(), /@run-at\s+document-start/);
});

test('元数据：@description 恰一条且含日期', () => {
  const header = readUserScriptHeader();
  assert.equal((header.match(/\/\/ @description/g) ?? []).length, 1);
  assert.match(header, /@description\s+.*\d{4}-\d{2}-\d{2}/);
});

function getToggleButton(sandbox) {
  const container = sandbox.document.body.children.find(
    (child) => child.id === '11ze-reverse-color-mode-toggle-container',
  );
  return { container, button: container?.children[0] };
}

test('按钮挂载：init 后容器挂到 body，内含圆形切换按钮', () => {
  const sandbox = loadScriptSandbox();
  const { container, button } = getToggleButton(sandbox);

  assert.ok(container, '容器应挂载到 body');
  assert.equal(button.tagName, 'button');
  assert.equal(button.id, '11ze-reverse-color-mode-toggle-button');
  assert.equal(button.style.borderRadius, '50%');
});

test('按钮挂载：图标为 img 元素而非 innerHTML 拼串', () => {
  const sandbox = loadScriptSandbox();
  const { button } = getToggleButton(sandbox);

  const icon = button.children[0];
  assert.equal(icon.tagName, 'img');
  assert.ok(icon.src.startsWith('data:image/svg+xml'));
});

test('切换按钮语义：原生 button、aria-label，图标 alt 为空', () => {
  const { button } = getToggleButton(loadScriptSandbox());
  const icon = button.children[0];

  assert.equal(button.type, 'button');
  assert.equal(button.getAttribute('aria-label'), '还原配色');
  assert.equal(icon.alt, '', '图标纯装饰，读屏只读按钮标签');
  assert.equal(icon.getAttribute('aria-hidden'), 'true');
});

test('键盘焦点：反转样式表给按钮双环 :focus-visible', () => {
  const css = loadScriptHooks().buildReverseColorCss();

  assert.match(css, /\[id='11ze-reverse-color-mode-toggle-button'\]:focus-visible/);
  assert.match(css, /outline:\s*2px solid #fff/);
  assert.match(css, /box-shadow:\s*0 0 0 5px/);
});

test('图标防站点样式污染：img 内联重置 border/outline/padding/background', () => {
  const icon = getToggleButton(loadScriptSandbox()).button.children[0];
  assert.equal(icon.style.border, 'none', '站点 img { border } 在图标上打出方框');
  assert.equal(icon.style.outline, 'none');
  assert.equal(icon.style.padding, '0');
  assert.equal(icon.style.background, 'none');
});

test('按钮显隐：初始关闭隐藏，切换后显示、再切换隐藏', () => {
  const sandbox = loadScriptSandbox();
  const { button } = getToggleButton(sandbox);

  assert.equal(button.style.display, 'none');
  sandbox.__menuCommands['切换']();
  assert.equal(button.style.display, 'flex');
  sandbox.__menuCommands['切换']();
  assert.equal(button.style.display, 'none');
});

test('按钮显隐：初始开启时显示', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true' });
  const sandbox = loadScriptSandbox({ storage });

  assert.equal(getToggleButton(sandbox).button.style.display, 'flex');
});

test('按钮交互：点击按钮等同菜单切换', () => {
  const sandbox = loadScriptSandbox();
  const { button } = getToggleButton(sandbox);

  button.fire('click');
  assert.equal(sandbox.__styleCalls.length, 2);
});

test('样式收编：源码不再含内联 cssText 与 innerHTML 拼串', () => {
  assert.ok(!sourceText.includes('cssText'), '样式应走 STYLES 常量 + setStyles');
  assert.ok(!sourceText.includes('innerHTML'), '图标应走 createEl 构建');
});

test('图标颜色（同底隐形回归）：按钮图标 #fff 黑底可见，@icon currentColor 面板可见', () => {
  const { ICON_SUN_DATA_URI } = loadScriptHooks();
  const svg = Buffer.from(ICON_SUN_DATA_URI.split(',')[1], 'base64').toString('utf8');
  assert.ok(
    svg.includes('#fff'),
    'img 加载的 SVG 是独立文档，currentColor 回落黑色，#000 按钮底上不可见',
  );
  // @icon 与按钮图标分家（v0.1.1 曾一刀切 #fff 致 @icon 在油猴浅色面板不可见）
  assert.match(readUserScriptHeader(), /@icon\s+data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+/, '@icon 须为独立 data URI');
  const iconUri = readUserScriptHeader().match(/@icon\s+(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)/)[1];
  const iconSvg = Buffer.from(iconUri.split(',')[1], 'base64').toString('utf8');
  assert.ok(iconSvg.includes('currentColor'), '@icon 底是油猴浅色面板，currentColor 回落黑色才可见');

  const { button } = getToggleButton(loadScriptSandbox());
  assert.equal(
    button.style.backgroundColor,
    '#000',
    '按钮只在反转开启时显示；主场景暗转亮，反转后的亮页上黑底白月对比度最高',
  );
});

test('按钮样式（暗页隐身回归）：黑底加发丝描边与阴影，hover 有过渡', () => {
  const { button } = getToggleButton(loadScriptSandbox());

  // v0.1.2 黑底唯一隐身场景是反转后暗页（亮站转暗，罕用），v0.1.3 定稿墨盘：
  // 描边让黑钮在暗页上勾出边界，阴影让黑钮在反转后亮页上不悬空
  assert.equal(
    button.style.border,
    '1px solid rgba(255, 255, 255, 0.22)',
    '发丝描边是暗页存活的唯一手段，删掉即回归隐身',
  );
  assert.ok(button.style.boxShadow);
  assert.match(button.style.transition, /transform/, 'hover 上浮需要过渡');
});

test('按钮交互：hover 三联动（上浮/描边亮），替代旧透明度契约', () => {
  const sandbox = loadScriptSandbox();
  const { container, button } = getToggleButton(sandbox);

  container.fire('mouseenter');
  assert.equal(button.style.transform, 'translateY(-2px)');
  assert.equal(button.style.borderColor, 'rgba(255, 255, 255, 0.55)');
  container.fire('mouseleave');
  assert.equal(button.style.transform, 'none');
  assert.equal(button.style.borderColor, 'rgba(255, 255, 255, 0.22)');

  // 旧契约（常态 0.7 透明度）已随定稿移除：0.7 会把发丝描边压没，暗页存活失效
  assert.equal(container.style.opacity, undefined);

  // mouseover 冒泡会在容器与子按钮间连击抖动，容器不监听它
  container.fire('mouseover');
  assert.equal(button.style.transform, 'none');
});

test('按钮交互：tooltip 挂 button 内，hover 浮出「还原配色」', () => {
  const sandbox = loadScriptSandbox();
  const { button } = getToggleButton(sandbox);

  const tooltip = button.children[1];
  assert.ok(tooltip, 'tooltip 应在 button 内（display:none 级联隐藏、随按钮位移）');
  assert.equal(tooltip.tagName, 'span');
  assert.equal(tooltip.textContent, '还原配色');
  assert.equal(tooltip.style.opacity, '0', '常态隐藏');
  assert.equal(tooltip.style.pointerEvents, 'none', '不参与 hover，防容器间连击');

  containerFire(sandbox, 'mouseenter');
  assert.equal(tooltip.style.opacity, '1');
  containerFire(sandbox, 'mouseleave');
  assert.equal(tooltip.style.opacity, '0');
});

test('tooltip 样式（暗页可读回归）：黑底气泡自带描边', () => {
  const { button } = getToggleButton(loadScriptSandbox());
  const tooltip = button.children[1];
  assert.ok(
    tooltip.style.border,
    '反转后暗页上黑底气泡无描边则边界不可见（与按钮描边同理）',
  );
});

function containerFire(sandbox, type) {
  const { container } = getToggleButton(sandbox);
  container.fire(type);
}

test('图标形状锁：@icon 与 ICON_SUN_DATA_URI 剥 fill 后逐字节一致', () => {
  const { ICON_SUN_DATA_URI } = loadScriptHooks();
  const iconUri = readUserScriptHeader().match(
    /@icon\s+(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)/
  )[1];
  // 两串只许 fill 不同：改月亮路径改一漏一，此断言变红（v0.1.2 整版还过这笔债）
  const shapeOnly = (uri) =>
    Buffer.from(uri.split(',')[1], 'base64')
      .toString('utf8')
      .replace(/fill="[^"]*"/, 'fill="X"');

  assert.equal(shapeOnly(iconUri), shapeOnly(ICON_SUN_DATA_URI));
});

test('连续外部变动：下一帧统一更新媒体，关闭后取消未执行的更新', () => {
  const photo = createElementStub('img');
  const sandbox = loadScriptSandbox({ media: [photo], autoFlushFrames: false });
  sandbox.__menuCommands['切换']();
  const observer = sandbox.__observers[0];
  photo.__filter = 'grayscale(1)';
  observer.callback([{ type: 'characterData', target: {} }]);
  photo.__filter = 'blur(2px)';
  observer.callback([{ type: 'attributes', attributeName: 'class', target: {} }]);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'initial', '重算等待下一帧，避免每批变动重新读取整页');
  sandbox.__flushFrames();
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'blur(2px)');
  observer.callback([{ type: 'characterData', target: {} }]);
  sandbox.__menuCommands['切换']();
  sandbox.__flushFrames();
  assert.equal(photo.style.getPropertyValue('filter'), '');
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), '');
});

test('补偿链剥离（亮向）：brightness 逆链同样不残留', () => {
  const photo = createElementStub('img');
  photo.style.setProperty('filter', 'grayscale(1)', 'important');
  const sandbox = loadScriptSandbox({ media: [photo] });
  sandbox.__menuCommands['切换']();
  writeInlineFilter(sandbox, photo, `grayscale(1)${EXPANDED_CHAIN_LIGHT}`);
  assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)');
  sandbox.__menuCommands['切换']();
  assert.equal(photo.style.getPropertyValue('filter'), 'grayscale(1)');
});

test('加载期纠偏：document-start 按亮页兜底，DOM 就绪后按真实基底换链', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const photo = createElementStub('img');
  const storage = createStorageStub({ [STORAGE_KEY]: 'true' });
  const sandbox = loadScriptSandbox({ storage, media: [photo], readyState: 'loading' });

  assert.match(sandbox.__styleCalls[0], /url\(#reverse-color-mode-dark-tone\)/, 'document-start 读不到 body 背景，先按亮页兜底');
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__domListeners.get('DOMContentLoaded')();

  const sheet = sandbox.__styleElements[0];
  assert.match(sheet.textContent, /brightness\(1\.04\)/, '暗站点在 DOM 就绪后切到亮向链');
  assert.doesNotMatch(sheet.textContent.match(/html\s*\{[^}]*\}/)[0], /reverse-color-mode-dark-tone/);
  assert.match(photo.style.filter, /brightness\(0\.9615384615384615\)/, '媒体补偿跟着换链');
});

test('加载期纠偏：判向一致时不重写样式表', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const storage = createStorageStub({ [STORAGE_KEY]: 'true' });
  const sandbox = loadScriptSandbox({ storage, readyState: 'loading' });

  const sheet = sandbox.__styleElements[0];
  sheet.textContent = '未重写';
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__domListeners.get('DOMContentLoaded')();
  assert.equal(sheet.textContent, '未重写', '亮页不触发换链');
});

test('判向（亮页边界）：#fafafa 与铺在白底上的半透明薄黑都按亮页处理', () => {
  const offWhite = loadScriptSandbox();
  offWhite.document.body.__backgroundColor = 'rgb(250, 250, 250)';
  offWhite.__menuCommands['切换']();
  assert.match(pageFilterOf(offWhite.__styleCalls[0]), /url\(#reverse-color-mode-dark-tone\)/);

  const translucent = loadScriptSandbox();
  translucent.document.body.__backgroundColor = 'rgba(0, 0, 0, 0.04)';
  translucent.__menuCommands['切换']();
  assert.match(
    pageFilterOf(translucent.__styleCalls[0]),
    /url\(#reverse-color-mode-dark-tone\)/,
    'rgba(0,0,0,.04) 铺在白底上仍是亮页，只看前景色亮度会误判成暗页',
  );
});

test('判向（半透明叠暗底）：合成后仍是暗页', () => {
  const sandbox = loadScriptSandbox();
  const html = createElementStub('html');
  html.__backgroundColor = 'rgb(10, 10, 10)';
  sandbox.document.documentElement = html;
  sandbox.document.body.__backgroundColor = 'rgba(0, 0, 0, 0.5)';
  sandbox.__menuCommands['切换']();
  assert.match(pageFilterOf(sandbox.__styleCalls[0]), /brightness\(1\.04\)/);
});

test('补偿链剥离：两条 TUNING 逆链都能识别，形状来自 media 本身', () => {
  const { TUNING } = loadScriptHooks();
  for (const [background, key] of [['rgb(255, 255, 255)', 'dark'], ['rgb(18, 18, 18)', 'light']]) {
    const photo = createElementStub('img');
    photo.style.setProperty('filter', 'grayscale(1)', 'important');
    const sandbox = loadScriptSandbox({ media: [photo] });
    sandbox.document.body.__backgroundColor = background;
    sandbox.__menuCommands['切换']();
    assert.match(photo.style.filter, key === 'dark' ? /saturate\(/ : /brightness\(/, '补偿按所选的链');
    writeInlineFilter(sandbox, photo, `grayscale(1) ${TUNING[key].media}`);
    assert.equal(photo.style.getPropertyValue('--11ze-original-filter'), 'grayscale(1)', `${key} 逆链应被剥离`);
    sandbox.__menuCommands['切换']();
    assert.equal(photo.style.getPropertyValue('filter'), 'grayscale(1)');
  }
});

test('单色 SVG img 图标：currentColor、纯黑与默认黑跟随页面变色，彩色与渐变保留补偿', () => {
  const encodeBase64Svg = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
  const monoCases = [
    ['base64 currentColor', encodeBase64Svg('<svg xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M0 0h10v10z"/></svg>')],
    ['url-encoded #000', `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><path fill="#000" d="M0 0h10v10z"/></svg>')}`],
    ['default black fill', encodeBase64Svg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10z"/></svg>')],
  ];
  const colorCases = [
    ['colored fill', encodeBase64Svg('<svg xmlns="http://www.w3.org/2000/svg"><rect fill="#4f46e5" width="10" height="10"/></svg>')],
    ['linearGradient', encodeBase64Svg('<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"><stop stop-color="#000"/></linearGradient></defs><rect fill="url(#g)" width="10" height="10"/></svg>')],
    ['embedded image', encodeBase64Svg('<svg xmlns="http://www.w3.org/2000/svg"><image href="x.png" width="10" height="10"/></svg>')],
  ];
  const icons = [...monoCases, ...colorCases].map(([label, src]) => {
    const img = createElementStub('img');
    img.src = src;
    img.__label = label;
    return img;
  });
  const sandbox = loadScriptSandbox({ media: icons });
  sandbox.__menuCommands['切换']();
  const css = sandbox.__styleCalls[0];
  assert.match(css, /img\[data-11ze-monochrome\]/, '样式表须匹配单色 img 标记');

  for (const img of icons.slice(0, monoCases.length)) {
    assert.equal(img.getAttribute('data-11ze-monochrome'), '', `${img.__label} 应标为单色`);
    assert.equal(img.style.filter, 'var(--11ze-original-filter, none)', `${img.__label} 不得叠加媒体补偿`);
  }
  for (const img of icons.slice(monoCases.length)) {
    assert.equal(img.getAttribute('data-11ze-monochrome'), null, `${img.__label} 不得标为单色`);
    assert.match(img.style.filter, /var\(--11ze-original-filter,\s*\).*saturate\(/, `${img.__label} 应保留媒体补偿`);
  }

  sandbox.__menuCommands['切换']();
  for (const img of icons) {
    assert.equal(img.getAttribute('data-11ze-monochrome'), null, `关闭后清除 ${img.__label} 标记`);
    assert.equal(img.style.getPropertyValue('filter'), '', `关闭后清除 ${img.__label} 内联滤镜`);
  }
});

function makeRasterPixels({ width, height, opaque, color = [0, 0, 0, 255], secondColor = null }) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < opaque; i++) {
    const px = secondColor && i % 2 === 1 ? secondColor : color;
    const offset = i * 4;
    data[offset] = px[0];
    data[offset + 1] = px[1];
    data[offset + 2] = px[2];
    data[offset + 3] = px[3];
  }
  return data;
}

function makeRasterImg({ src, width, height, complete = true, pixels, tainted = false }) {
  const img = createElementStub('img');
  img.src = src;
  img.naturalWidth = width;
  img.naturalHeight = height;
  img.complete = complete;
  img.__pixels = pixels;
  img.__tainted = tainted;
  return img;
}

test('透明底单色小位图 img 图标：单色黑标为跟随页面变色，彩色/无透明/高跨度/大图/跨域保留补偿', () => {
  const monoBlack = makeRasterImg({
    src: 'data:image/png;base64,mono',
    width: 32,
    height: 32,
    pixels: makeRasterPixels({ width: 32, height: 32, opaque: 104, color: [0, 0, 0, 255] }),
  });
  const colored = makeRasterImg({
    src: 'data:image/png;base64,color',
    width: 40,
    height: 40,
    pixels: makeRasterPixels({ width: 40, height: 40, opaque: 300, color: [0, 180, 240, 255] }),
  });
  const opaqueNoAlpha = makeRasterImg({
    src: 'data:image/png;base64,opaque',
    width: 32,
    height: 32,
    pixels: makeRasterPixels({ width: 32, height: 32, opaque: 32 * 32, color: [0, 0, 0, 255] }),
  });
  const bwPhoto = makeRasterImg({
    src: 'data:image/png;base64,bwphoto',
    width: 48,
    height: 48,
    pixels: makeRasterPixels({
      width: 48,
      height: 48,
      opaque: 400,
      color: [0, 0, 0, 255],
      secondColor: [240, 240, 240, 255],
    }),
  });
  const largeImg = makeRasterImg({
    src: 'data:image/png;base64,large',
    width: 80,
    height: 80,
    pixels: makeRasterPixels({ width: 80, height: 80, opaque: 100, color: [0, 0, 0, 255] }),
  });
  const taintedImg = makeRasterImg({
    src: 'https://other.example/icon.png',
    width: 32,
    height: 32,
    tainted: true,
  });

  const sandbox = loadScriptSandbox({
    media: [monoBlack, colored, opaqueNoAlpha, bwPhoto, largeImg, taintedImg],
  });
  sandbox.__menuCommands['切换']();

  assert.equal(monoBlack.getAttribute('data-11ze-monochrome'), '', '透明底纯黑 32x32 图标应标为单色');
  assert.equal(monoBlack.style.filter, 'var(--11ze-original-filter, none)');

  for (const [el, label] of [
    [colored, '彩色透明图标'],
    [opaqueNoAlpha, '无透明底图标'],
    [bwPhoto, '亮度跨度过大的黑白图'],
    [largeImg, '超过 64px 的大图'],
    [taintedImg, '跨域 tainted 图片'],
  ]) {
    assert.equal(el.getAttribute('data-11ze-monochrome'), null, `${label}不得标为单色`);
    assert.match(el.style.filter, /var\(--11ze-original-filter,\s*\).*saturate\(/, `${label}应保留补偿`);
  }
});

test('延迟加载位图 img：load 完成后重新评估并标为单色', () => {
  const deferred = makeRasterImg({
    src: 'data:image/png;base64,deferred',
    width: 0,
    height: 0,
    complete: false,
    pixels: makeRasterPixels({ width: 32, height: 32, opaque: 100, color: [0, 0, 0, 255] }),
  });
  const sandbox = loadScriptSandbox({ media: [deferred], autoFlushFrames: false });
  sandbox.__menuCommands['切换']();
  assert.equal(deferred.getAttribute('data-11ze-monochrome'), null, '未加载完成前先保留补偿');

  deferred.complete = true;
  deferred.naturalWidth = 32;
  deferred.naturalHeight = 32;
  sandbox.__domListeners.get('load')({ target: deferred });
  sandbox.__flushFrames();

  assert.equal(deferred.getAttribute('data-11ze-monochrome'), '', 'load 完成后应重新识别为单色');
  assert.equal(deferred.style.filter, 'var(--11ze-original-filter, none)');
});

test('亮页深色块保暗：最外层深色块套逆链，嵌套子块与内部媒体不三重反转，关闭完整清理且冻结落定', () => {
  const nav = createElementStub('nav');
  nav.__backgroundColor = 'rgb(44, 62, 80)';
  nav.__rect = { width: 1200, height: 50 };
  const activeTab = createElementStub('a');
  activeTab.__backgroundColor = 'rgb(26, 36, 47)';
  activeTab.__rect = { width: 100, height: 50 };
  const navImg = createElementStub('img');
  navImg.src = 'https://example.com/logo.png';
  const navSvg = createElementStub('svg');
  navSvg.__fill = 'rgb(255, 0, 0)';
  activeTab.appendChild(navImg);
  activeTab.appendChild(navSvg);
  nav.appendChild(activeTab);

  const badge = createElementStub('span');
  badge.__backgroundColor = 'rgb(51, 51, 51)';
  badge.__rect = { width: 80, height: 30 };

  const sandbox = loadScriptSandbox({ media: [nav, badge] });
  sandbox.document.body.__backgroundColor = 'rgb(230, 230, 230)';
  sandbox.__menuCommands['切换']();

  const css = sandbox.__styleCalls[0];
  assert.match(css, /\[data-11ze-preserve-surface\]/, '反转表须包含保暗块选择器');
  assert.match(
    css,
    /\[data-11ze-preserve-surface\]\s+:is\(img,\s*video,\s*iframe,\s*canvas,\s*svg\)\s*\{\s*filter:\s*var\(--11ze-original-filter,\s*none\)\s*!important/,
    '保暗块内媒体须豁免双反转以防三重反转',
  );
  assert.match(
    sandbox.__styleCalls[1],
    /\[data-11ze-preserve-surface\]/,
    '采集冻结表须覆盖保暗块',
  );

  assert.equal(nav.getAttribute('data-11ze-preserve-surface'), '', '顶栏应保暗');
  assert.match(nav.style.filter, /var\(--11ze-original-filter,\s*\).*saturate\(/);
  assert.equal(badge.getAttribute('data-11ze-preserve-surface'), '', '深色徽章应保暗');
  assert.equal(activeTab.getAttribute('data-11ze-preserve-surface'), null, '嵌套深色子块不得重复保暗');
  assert.equal(navImg.style.filter, 'var(--11ze-original-filter, none)', '保暗块内 img 不得三重反转');
  assert.equal(navSvg.style.filter, 'var(--11ze-original-filter, none)', '保暗块内 svg 不得三重反转');

  sandbox.__menuCommands['切换']();
  assert.equal(nav.getAttribute('data-11ze-preserve-surface'), null, '关闭后移除保暗属性');
  assert.equal(badge.getAttribute('data-11ze-preserve-surface'), null);
  assert.equal(nav.style.getPropertyValue('filter'), '');
  assert.equal(nav.style.getPropertyValue('--11ze-original-filter'), '');
  const navReads = sandbox.__computedReads.filter((r) => r.element === nav);
  const lastNavRead = navReads[navReads.length - 1];
  assert.ok(lastNavRead && lastNavRead.frozen === false && !lastNavRead.filter.includes('var('),
    '关闭时保暗块落定读取须在冻结区内且在清滤镜之后');
});

test('亮页深色块保暗边界：含 fixed 后代、全屏大容器与细线跳过保暗', () => {
  const withFixed = createElementStub('div');
  withFixed.__backgroundColor = 'rgb(30, 30, 30)';
  withFixed.__rect = { width: 800, height: 60 };
  const fixedChild = createElementStub('div');
  fixedChild.__position = 'fixed';
  fixedChild.__rect = { width: 40, height: 40 };
  withFixed.appendChild(fixedChild);

  const wrapper = createElementStub('div');
  wrapper.__backgroundColor = 'rgb(20, 20, 20)';
  wrapper.__rect = { width: 1200, height: 700 };

  const hairline = createElementStub('div');
  hairline.__backgroundColor = 'rgb(20, 20, 20)';
  hairline.__rect = { width: 500, height: 2 };

  const sandbox = loadScriptSandbox({ media: [withFixed, wrapper, hairline] });
  sandbox.document.body.__backgroundColor = 'rgb(255, 255, 255)';
  sandbox.__menuCommands['切换']();

  assert.equal(withFixed.getAttribute('data-11ze-preserve-surface'), null, '含 fixed 后代的容器不得保暗');
  assert.equal(wrapper.getAttribute('data-11ze-preserve-surface'), null, '占满视口的大容器不得保暗');
  assert.equal(hairline.getAttribute('data-11ze-preserve-surface'), null, '过细分割线不得保暗');
});

test('暗页转亮不启用深色块保暗，纠偏换向后清除此前已标记的深色块', () => {
  const { STORAGE_KEY } = loadScriptHooks();
  const nav = createElementStub('nav');
  nav.__backgroundColor = 'rgb(44, 62, 80)';
  nav.__rect = { width: 1000, height: 50 };
  const storage = createStorageStub({ [STORAGE_KEY]: 'true' });
  const sandbox = loadScriptSandbox({ storage, media: [nav], readyState: 'loading' });

  assert.equal(nav.getAttribute('data-11ze-preserve-surface'), '', 'document-start 兜底亮页时先标保暗');
  sandbox.document.body.__backgroundColor = 'rgb(18, 18, 18)';
  sandbox.__domListeners.get('DOMContentLoaded')();

  assert.equal(nav.getAttribute('data-11ze-preserve-surface'), null, '纠偏切到亮向链后须撤掉保暗标记');
  assert.equal(nav.style.getPropertyValue('filter'), '');
  assert.equal(nav.style.getPropertyValue('--11ze-original-filter'), '');
});

test('暗向伽马滤镜 SVG 生命周期：开启挂载定义节点且不参与媒体补偿，关闭后移除', () => {
  const sandbox = loadScriptSandbox();
  const html = createElementStub('html');
  sandbox.document.documentElement = html;
  sandbox.__menuCommands['切换']();

  const svg = html.children.find((child) => child.id === 'reverse-color-mode-filters');
  assert.ok(svg, '开启反转时须挂载 SVG 滤镜定义节点');
  assert.equal(svg.tagName, 'svg');
  assert.equal(svg.getAttribute('aria-hidden'), 'true');
  assert.equal(svg.getAttribute('data-11ze-monochrome'), null, '定义节点不得被标为单色');
  assert.equal(svg.style.getPropertyValue('filter'), '', '定义节点不得写入内联补偿');

  const filterIds = svg.children.map((node) => node.id);
  assert.deepEqual(filterIds, ['reverse-color-mode-dark-tone', 'reverse-color-mode-dark-tone-inv']);
  assert.match(sandbox.__styleCalls[0], /#reverse-color-mode-filters\s*\{\s*filter:\s*none\s*!important/);

  sandbox.__menuCommands['切换']();
  assert.equal(
    html.children.find((child) => child.id === 'reverse-color-mode-filters'),
    undefined,
    '关闭反转后须移除 SVG 滤镜定义节点',
  );
});
