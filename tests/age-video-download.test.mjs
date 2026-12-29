'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/age-video-download.user.js', import.meta.url), 'utf8');

function loadScript({ readText = async () => '测试视频', writeText = async () => {}, playerPage = false, popupBlocked = false } = {}) {
  let reads = 0;
  let cleared = false;
  const downloads = [];
  const opened = [];
  const errors = [];
  const styles = [];
  const title = { textContent: '测试视频', appendChild(button) { this.button = button; } };
  const document = {
    title: '',
    head: { appendChild(style) { styles.push(style); } },
    getElementById(id) { return styles.find((style) => style.id === id) ?? null; },
    querySelector(selector) {
      if (selector === 'div.body_content_wrapper h5') return playerPage ? title : null;
      if (selector === '#iframeForVideo') return { src: 'https://video.example.com/movie.mp4' };
      if (selector === '.video_detail_spisode_playing') return { parentElement: { querySelector: () => ({ textContent: '第1集' }) } };
      if (selector === 'video') return playerPage ? null : { src: 'https://video.example.com/movie.mp4' };
      return null;
    },
    createElement(tag) {
      const attrs = {};
      return {
        tagName: tag.toUpperCase(),
        id: '',
        disabled: false,
        className: '',
        type: '',
        textContent: '',
        innerHTML: '',
        setAttribute(name, value) { attrs[name] = String(value); },
        getAttribute: (name) => attrs[name] ?? null,
        click() { downloads.push({ href: this.href, download: this.download }); },
      };
    },
  };
  const sandbox = {
    console: { error: (...args) => errors.push(args) },
    document,
    navigator: { clipboard: { readText() { reads++; return readText(); }, writeText } },
    setInterval() { return 1; },
    clearInterval() { cleared = true; },
    open(url) {
      if (popupBlocked) return null;
      const tab = { location: { href: url }, closed: false, close() { this.closed = true; } };
      opened.push(tab);
      return tab;
    },
    __AGE_VIDEO_DOWNLOAD_TEST__: {},
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'age-video-download.user.js' });
  return { document, title, styles, downloads, opened, errors, get reads() { return reads; }, get cleared() { return cleared; },
    async tick() { await sandbox.__AGE_VIDEO_DOWNLOAD_TEST__.hooks.main(); await new Promise(setImmediate); },
  };
}

test('读取剪贴板被拒绝后：权限恢复可重试并按文件名触发一次下载', async () => {
  let allowed = false;
  const page = loadScript({ readText: async () => {
    if (!allowed) throw new Error('NotAllowedError');
    return '测试视频第1集';
  } });
  await page.tick();
  assert.equal(page.downloads.length, 0);
  assert.equal(page.cleared, false);
  allowed = true;
  await page.tick();
  assert.deepEqual(page.downloads, [{ href: 'https://video.example.com/movie.mp4', download: '测试视频第1集' }]);
  assert.equal(page.document.title, '测试视频第1集');
  assert.equal(page.cleared, true);
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('剪贴板读取尚未完成：后续轮询不重复请求，完成后停止轮询', async () => {
  const reading = deferred();
  const page = loadScript({ readText: () => reading.promise });
  const pending = page.tick();
  await page.tick();
  assert.equal(page.reads, 1);
  reading.resolve('等待完成');
  await pending;
  await page.tick();
  assert.equal(page.downloads.length, 1);
  assert.equal(page.cleared, true);
});

test('打开视频：同步保留标签页，剪贴板写入完成后才跳转，按钮页停止轮询', async () => {
  const writing = deferred();
  const names = [];
  const page = loadScript({ playerPage: true, writeText: (name) => { names.push(name); return writing.promise; } });
  await page.tick();
  const pending = page.title.button.onclick();
  assert.equal(page.opened.length, 1);
  assert.equal(page.opened[0].location.href, 'about:blank');
  assert.equal(page.title.button.disabled, true);
  writing.resolve();
  await pending;
  assert.deepEqual(names, ['测试视频第1集']);
  assert.equal(page.opened[0].location.href, 'https://video.example.com/movie.mp4');
  assert.equal(page.title.button.disabled, false);
  assert.equal(page.cleared, true);
});

test('写入剪贴板失败：关闭空白标签页，按钮可再次使用', async () => {
  let allowed = false;
  const page = loadScript({ playerPage: true, writeText: async () => {
    if (!allowed) throw new Error('NotAllowedError');
  } });
  await page.tick();
  await page.title.button.onclick();
  assert.equal(page.opened[0].closed, true);
  assert.equal(page.opened[0].location.href, 'about:blank');
  assert.equal(page.title.button.disabled, false);
  allowed = true;
  await page.title.button.onclick();
  assert.equal(page.opened[1].location.href, 'https://video.example.com/movie.mp4');
});

test('浏览器拦截新标签页：不覆盖剪贴板，按钮仍可用', async () => {
  let writes = 0;
  const page = loadScript({ playerPage: true, popupBlocked: true, writeText: async () => { writes++; } });
  await page.tick();
  await page.title.button.onclick();
  assert.equal(writes, 0);
  assert.equal(page.title.button.disabled, false);
});


test('播放按钮：类名命中、原生 button、aria-label 与内联播放图标', async () => {
  const page = loadScript({ playerPage: true });
  await page.tick();
  const button = page.title.button;

  assert.equal(button.className, 'age-11ze-newTabButton');
  assert.equal(button.type, 'button');
  assert.equal(button.getAttribute('aria-label'), '在新页面播放并下载视频');
  assert.match(button.innerHTML, /<svg[\s>]/);
  assert.doesNotMatch(button.innerHTML, /📺/);
});

test('播放按钮样式：30px 深色图标钮，含 hover/焦点/禁用态，且只注入一次', async () => {
  const page = loadScript({ playerPage: true });
  await page.tick();
  await page.tick();

  assert.equal(page.styles.length, 1);
  const css = page.styles[0].textContent;
  assert.match(css, /width:\s*30px/);
  assert.match(css, /height:\s*30px/);
  assert.match(css, /border-radius:\s*8px/);
  assert.match(css, /:hover/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /:disabled/);
});

test('事件驱动模式：零 setInterval，DOM 出现按钮节点后注入并断开观察器与监听', async () => {
  let intervalCalls = 0;
  let ready = false;
  const observers = [];
  const winListeners = new Map();
  const docListeners = new Map();
  const removedWin = [];
  const removedDoc = [];
  const styles = [];
  const title = { textContent: '测试视频', appendChild(button) { this.button = button; } };

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      observers.push(this);
    }
    observe() {}
    disconnect() { this.disconnected = true; }
  }

  const document = {
    title: '',
    hidden: false,
    head: { appendChild(style) { styles.push(style); } },
    body: {},
    getElementById(id) { return styles.find((style) => style.id === id) ?? null; },
    querySelector(selector) {
      if (!ready) return null;
      if (selector === 'div.body_content_wrapper h5') return title;
      if (selector === '#iframeForVideo') return { src: 'https://video.example.com/movie.mp4' };
      return null;
    },
    createElement(tag) {
      const attrs = {};
      return {
        tagName: tag.toUpperCase(),
        id: '',
        disabled: false,
        className: '',
        type: '',
        textContent: '',
        innerHTML: '',
        setAttribute(name, value) { attrs[name] = String(value); },
        getAttribute: (name) => attrs[name] ?? null,
      };
    },
    addEventListener(type, fn) { docListeners.set(type, fn); },
    removeEventListener(type, fn) { removedDoc.push({ type, fn }); },
  };
  const sandbox = {
    console: { error() {} },
    document,
    navigator: { clipboard: { readText: async () => '测试视频', writeText: async () => {} } },
    MutationObserver: FakeMutationObserver,
    queueMicrotask: (fn) => fn(),
    setInterval() { intervalCalls++; return 1; },
    clearInterval() {},
    addEventListener(type, fn) { winListeners.set(type, fn); },
    removeEventListener(type, fn) { removedWin.push({ type, fn }); },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'age-video-download.user.js' });
  await new Promise(setImmediate);

  assert.equal(intervalCalls, 0, '支持 MutationObserver 时不应使用 setInterval');
  assert.equal(observers.length, 1);
  assert.equal(observers[0].disconnected, false);
  assert.equal(title.button, undefined);

  ready = true;
  observers[0].cb();
  await new Promise(setImmediate);

  assert.ok(title.button, 'DOM 出现后应立即注入按钮');
  assert.equal(observers[0].disconnected, true, '注入后应断开观察器');
  assert.ok(removedWin.some((item) => item.type === 'focus'));
  assert.ok(removedDoc.some((item) => item.type === 'visibilitychange'));
});

test('事件驱动模式：剪贴板拒绝后通过 focus 事件重试并下载后清理监听', async () => {
  let allowed = false;
  let intervalCalls = 0;
  const downloads = [];
  const observers = [];
  const winListeners = new Map();
  const removedWin = [];
  const removedDoc = [];

  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; this.disconnected = false; observers.push(this); }
    observe() {}
    disconnect() { this.disconnected = true; }
  }

  const document = {
    title: '',
    hidden: false,
    head: { appendChild() {} },
    body: {},
    getElementById: () => null,
    querySelector(selector) {
      if (selector === 'video') return { src: 'https://video.example.com/movie.mp4' };
      return null;
    },
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        click() { downloads.push({ href: this.href, download: this.download }); },
      };
    },
    addEventListener() {},
    removeEventListener(type, fn) { removedDoc.push({ type, fn }); },
  };
  const sandbox = {
    console: { error() {} },
    document,
    navigator: {
      clipboard: {
        async readText() {
          if (!allowed) throw new Error('NotAllowedError');
          return '事件驱动视频';
        },
      },
    },
    MutationObserver: FakeMutationObserver,
    queueMicrotask: (fn) => fn(),
    setInterval() { intervalCalls++; return 1; },
    clearInterval() {},
    addEventListener(type, fn) { winListeners.set(type, fn); },
    removeEventListener(type, fn) { removedWin.push({ type, fn }); },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'age-video-download.user.js' });
  await new Promise(setImmediate);

  assert.equal(intervalCalls, 0);
  assert.equal(downloads.length, 0);
  assert.equal(observers[0].disconnected, false);

  allowed = true;
  winListeners.get('focus')();
  await new Promise(setImmediate);

  assert.deepEqual(downloads, [{ href: 'https://video.example.com/movie.mp4', download: '事件驱动视频' }]);
  assert.equal(observers[0].disconnected, true);
  assert.ok(removedWin.some((item) => item.type === 'focus'));
  assert.ok(removedDoc.some((item) => item.type === 'visibilitychange'));
});

test('事件驱动模式：观察 src 属性，iframe 初始空 src 异步赋值后立即注入并断开观察器', async () => {
  const iframe = { src: '' };
  const title = { textContent: '测试视频', appendChild(button) { this.button = button; } };
  const observers = [];

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      this.options = null;
      observers.push(this);
    }
    observe(_target, options) { this.options = options; }
    disconnect() { this.disconnected = true; }
  }

  const document = {
    title: '',
    hidden: false,
    head: { appendChild() {} },
    body: {},
    getElementById: () => null,
    querySelector(selector) {
      if (selector === 'div.body_content_wrapper h5') return title;
      if (selector === '#iframeForVideo') return iframe;
      return null;
    },
    createElement(tag) {
      const attrs = {};
      return {
        tagName: tag.toUpperCase(),
        id: '',
        disabled: false,
        className: '',
        type: '',
        textContent: '',
        innerHTML: '',
        setAttribute(name, value) { attrs[name] = String(value); },
        getAttribute: (name) => attrs[name] ?? null,
      };
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const sandbox = {
    console: { error() {} },
    document,
    navigator: { clipboard: { readText: async () => 'x', writeText: async () => {} } },
    MutationObserver: FakeMutationObserver,
    queueMicrotask: (fn) => fn(),
    setInterval() { assert.fail('不应启动 setInterval'); },
    clearInterval() {},
    addEventListener() {},
    removeEventListener() {},
  };
  sandbox.window = sandbox;
  vm.runInNewContext(source, sandbox, { filename: 'age-video-download.user.js' });
  await new Promise(setImmediate);

  assert.equal(observers[0].options?.attributes, true, '观察器必须监听属性变化');
  assert.deepEqual([...observers[0].options.attributeFilter], ['src'], '观察器必须限定监听 src 属性');
  assert.equal(title.button, undefined);

  iframe.src = 'https://video.example.com/late.mp4';
  observers[0].cb([{ type: 'attributes', attributeName: 'src', target: iframe }]);
  await new Promise(setImmediate);

  assert.ok(title.button, 'iframe.src 异步赋值后应立即注入播放按钮');
  assert.equal(observers[0].disconnected, true, '注入完成后应断开观察器');
});
