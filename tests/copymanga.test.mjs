'use strict';

/**
 * copymanga.user.js 测试
 *
 * 通过 vm 桩环境执行 copymanga.user.js 全文，从 window.__COPYMANGA_TEST__
 * 条件钩子取出内部函数（浏览器中该钩子永不激活），UI 交互统一通过 DOM 事件驱动。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/copymanga.user.js');
const GM_KEY = 'copymangaShujiaChapters';
const MIRROR_KEY = 'copymanga-shujia-chapters-11ze';

function emitChildList(node) {
  let cur = node;
  while (cur) {
    if (typeof cur._onChildList === 'function') {
      cur._onChildList(node);
      return;
    }
    cur = cur.parentNode;
  }
}

function makeEl(tag = 'div', classes = [], attrs = {}) {
  const classSet = new Set(classes);
  let text = '';
  const el = {
    tagName: tag.toUpperCase(),
    tag: tag.toLowerCase(),
    attrs: { ...attrs },
    children: [],
    parentElement: null,
    parentNode: null,
    disabled: false,
    type: '',
    listeners: {},
    classList: {
      add(...names) { for (const n of names) classSet.add(n); },
      remove(...names) { for (const n of names) classSet.delete(n); },
      contains(name) { return classSet.has(name); },
    },
    get className() {
      return [...classSet].join(' ');
    },
    set className(val) {
      classSet.clear();
      for (const n of String(val || '').split(/\s+/).filter(Boolean)) {
        classSet.add(n);
      }
    },
    get textContent() {
      return text;
    },
    set textContent(val) {
      const next = String(val ?? '');
      const hadContent = text.length > 0 || el.children.length > 0;
      text = next;
      if (hadContent || next.length > 0) emitChildList(el);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null;
    },
    setAttribute(name, value) {
      el.attrs[name] = String(value);
    },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = el;
      child.parentElement = el;
      el.children.push(child);
      emitChildList(el);
      return child;
    },
    removeChild(child) {
      const idx = el.children.indexOf(child);
      if (idx !== -1) {
        el.children.splice(idx, 1);
        child.parentNode = null;
        child.parentElement = null;
        emitChildList(el);
      }
      return child;
    },
    remove() {
      if (el.parentNode) el.parentNode.removeChild(el);
    },
    addEventListener(type, fn) {
      (el.listeners[type] ??= []).push(fn);
    },
    dispatchEvent(event) {
      const list = el.listeners[event.type] ?? [];
      return Promise.all(list.map((fn) => fn(event)));
    },
    closest(selector) {
      let cur = el;
      while (cur) {
        if (matchesCompoundSelector(cur, selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector) {
      return el.querySelectorAll(selector)[0] ?? null;
    },
    querySelectorAll(selector) {
      const results = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (matchesCompoundSelector(child, selector)) results.push(child);
          walk(child);
        }
      };
      walk(el);
      return results;
    },
  };
  return el;
}

function matchesSimpleSelector(el, part) {
  const trimmed = part.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) {
    return el.attrs.id === trimmed.slice(1);
  }
  const attrMatch = trimmed.match(/^([a-zA-Z0-9_-]*)\[([a-zA-Z0-9_-]+)\*="([^"]+)"\]$/);
  if (attrMatch) {
    const [, tag, attr, sub] = attrMatch;
    if (tag && el.tag !== tag.toLowerCase()) return false;
    const val = el.getAttribute(attr);
    return typeof val === 'string' && val.includes(sub);
  }
  const tokens = trimmed.match(/[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+/g);
  if (!tokens) throw new Error(`测试桩不支持选择器：${trimmed}`);
  for (const tok of tokens) {
    if (tok.startsWith('.')) {
      if (!el.classList.contains(tok.slice(1))) return false;
    } else if (el.tag !== tok.toLowerCase()) {
      return false;
    }
  }
  return true;
}

function matchesCompoundSelector(el, selector) {
  const parts = selector.trim().split(/\s+/);
  let i = parts.length - 1;
  let cur = el;
  if (!matchesSimpleSelector(cur, parts[i])) return false;
  i--;
  while (i >= 0) {
    if (parts[i] === '>') {
      i--;
      cur = cur.parentElement;
      if (!cur || !matchesSimpleSelector(cur, parts[i])) return false;
      i--;
      continue;
    }
    let found = false;
    cur = cur.parentElement;
    while (cur) {
      if (matchesSimpleSelector(cur, parts[i])) {
        found = true;
        break;
      }
      cur = cur.parentElement;
    }
    if (!found) return false;
    i--;
  }
  return true;
}

function createDoc(rootEl) {
  const body = rootEl ?? makeEl('body');
  const listeners = {};
  return {
    body,
    documentElement: body,
    hidden: false,
    cookie: '',
    listeners,
    createElement: (tag) => makeEl(tag),
    querySelector: (selector) => body.querySelector(selector),
    querySelectorAll: (selector) => body.querySelectorAll(selector),
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    dispatchEvent(event) {
      const list = listeners[event.type] ?? [];
      for (const fn of list) fn(event);
    },
  };
}

function loadScript(options = {}) {
  const source = fs.readFileSync(sourcePath, 'utf8');
  const gmData = new Map(Object.entries(options.gmInit ?? {}));
  const lsData = new Map(Object.entries(options.lsInit ?? {}));
  const gmWrites = [];
  const lsWrites = [];
  const styles = [];
  const timers = [];
  const observerRecords = [];

  const doc = options.doc ?? createDoc();
  if (typeof options.cookie === 'string') doc.cookie = options.cookie;

  const location = {
    origin: 'https://www.copy5000.com',
    hostname: 'www.copy5000.com',
    pathname: options.pathname ?? '/web/person/shujia',
    href: `https://www.copy5000.com${options.pathname ?? '/web/person/shujia'}`,
  };

  const liveObserver = Boolean(options.liveObserver);
  const maxMicrotaskTicks = options.maxMicrotaskTicks ?? 25;
  let deliveryQueued = false;
  let microtaskTicks = 0;
  let loopError = null;

  function matchesObservedTarget(observedTarget, mutatedNode) {
    let cur = mutatedNode;
    while (cur) {
      if (cur === observedTarget) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  function deliverObservers() {
    deliveryQueued = false;
    if (loopError) return;
    for (const obs of observerRecords) {
      if (!obs.active || obs.queue.length === 0) continue;
      const records = obs.queue.splice(0);
      try {
        obs.cb(records, obs);
      } catch (error) {
        loopError = error;
        return;
      }
    }
  }

  function notifyChildList(target) {
    if (!liveObserver || loopError) return;
    let queuedAny = false;
    for (const obs of observerRecords) {
      if (!obs.active) continue;
      const hits = obs.observed.some((entry) => entry.opts?.childList && matchesObservedTarget(entry.target, target));
      if (!hits) continue;
      obs.queue.push({ type: 'childList', target });
      queuedAny = true;
    }
    if (queuedAny && !deliveryQueued) {
      deliveryQueued = true;
      globalThis.queueMicrotask(deliverObservers);
    }
  }

  if (liveObserver) {
    doc.body._onChildList = notifyChildList;
  }

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.queue = [];
      this.active = false;
      observerRecords.push(this);
    }
    observe(target, opts) {
      this.observed.push({ target, opts });
      this.active = true;
    }
    takeRecords() {
      return this.queue.splice(0);
    }
    disconnect() {
      this.active = false;
      this.queue.length = 0;
    }
  }

  const sandbox = {
    console: { log() {}, info() {}, warn() {}, error() {} },
    URL,
    AbortController: globalThis.AbortController,
    MutationObserver: FakeMutationObserver,
    queueMicrotask: liveObserver
      ? (fn) => {
        if (loopError) return;
        microtaskTicks += 1;
        if (microtaskTicks > maxMicrotaskTicks) {
          loopError = new Error(`INFINITE_MICROTASK_LOOP after ${microtaskTicks} ticks`);
          throw loopError;
        }
        globalThis.queueMicrotask(fn);
      }
      : (fn) => fn(),
    setTimeout: (fn, ms) => {
      const id = timers.length + 1;
      timers.push({ fn, ms, id });
      return id;
    },
    clearTimeout() {},
    addEventListener() {},
    fetch: options.fetch ?? (() => Promise.reject(new Error('unexpected fetch'))),
    location,
    document: doc,
    localStorage: {
      getItem: (k) => (lsData.has(k) ? lsData.get(k) : null),
      setItem: (k, v) => {
        lsWrites.push([k, v]);
        lsData.set(k, String(v));
      },
    },
    GM_addStyle(css) { styles.push(String(css)); },
    GM_getValue: options.GM_getValue ?? ((k, def) => (gmData.has(k) ? gmData.get(k) : def)),
    GM_setValue: options.GM_setValue ?? ((k, v) => {
      gmWrites.push([k, structuredClone(v)]);
      gmData.set(k, structuredClone(v));
    }),
    __COPYMANGA_TEST__: {},
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'copymanga.user.js' });

  return {
    hooks: sandbox.__COPYMANGA_TEST__.hooks,
    doc,
    location,
    gmData,
    lsData,
    gmWrites,
    lsWrites,
    styles,
    timers,
    observerRecords,
    getMicrotaskTicks: () => microtaskTicks,
    getLoopError: () => loopError,
    cleanupObserver() {
      for (const obs of observerRecords) obs.disconnect();
      if (doc.body._onChildList === notifyChildList) delete doc.body._onChildList;
    },
  };
}

function makeCard(pathWord, chapterId, title = '测试漫画') {
  const section = makeEl('section');
  const coverLink = makeEl('a', [], { href: `/comic/${pathWord}` });
  coverLink.appendChild(makeEl('img'));
  const titleLink = makeEl('a', [], { href: `/comic/${pathWord}` });
  const h3 = makeEl('h3');
  h3.textContent = title;
  titleLink.appendChild(h3);
  const label = makeEl('span');
  label.textContent = '最後更新：';
  section.appendChild(coverLink);
  section.appendChild(titleLink);
  section.appendChild(label);
  if (chapterId) {
    const chLink = makeEl('a', [], { href: `/comic/${pathWord}/chapter/${chapterId}` });
    chLink.textContent = '第1话';
    section.appendChild(chLink);
  }
  return section;
}

function buildShujiaDom(cards) {
  const body = makeEl('body');
  const person = makeEl('div', [], { id: 'person' });
  const main = makeEl('main', ['shujialiulan']);
  const actionBar = makeEl('section', ['collectAction']);
  const listWrap = makeEl('div', ['man_']);
  for (const card of cards) listWrap.appendChild(card);
  main.appendChild(actionBar);
  main.appendChild(listWrap);
  person.appendChild(main);
  body.appendChild(person);
  return { doc: createDoc(body), actionBar, listWrap };
}

function assertJson(actual, expected) {
  assert.equal(JSON.stringify(actual), JSON.stringify(expected));
}

function clickMarkAll(actionBar) {
  const btn = actionBar.querySelector('.copymanga-11ze-mark-all');
  assert.ok(btn, '应存在全部标为已读按钮');
  return btn.dispatchEvent({ type: 'click', target: btn });
}

test('isShujiaPage：仅匹配 /web/person/shujia（允许尾斜杠）', () => {
  const { hooks } = loadScript();
  assert.equal(hooks.isShujiaPage('/web/person/shujia'), true);
  assert.equal(hooks.isShujiaPage('/web/person/shujia/'), true);
  assert.equal(hooks.isShujiaPage('/web/person/liulan'), false);
  assert.equal(hooks.isShujiaPage('/web/person/home'), false);
  assert.equal(hooks.isShujiaPage('/web/person/shujia/extra'), false);
});

test('parseChapterHref：支持相对与绝对 URL 并解码百分号编码段', () => {
  const { hooks } = loadScript();
  const rel = hooks.parseChapterHref('/comic/one-piece/chapter/abc-123');
  assert.equal(rel?.pathWord, 'one-piece');
  assert.equal(rel?.chapterId, 'abc-123');

  const abs = hooks.parseChapterHref('https://www.2026copy.com/comic/bleach/chapter/xyz-789?from=list#top');
  assert.equal(abs?.pathWord, 'bleach');
  assert.equal(abs?.chapterId, 'xyz-789');

  const encoded = hooks.parseChapterHref('/comic/my%20comic/chapter/ch%2D1');
  assert.equal(encoded?.pathWord, 'my comic');
  assert.equal(encoded?.chapterId, 'ch-1');

  assert.equal(hooks.parseChapterHref('/comic/one-piece'), null);
  assert.equal(hooks.parseChapterHref(''), null);
  assert.equal(hooks.parseChapterHref(null), null);
});

test('parseCardInfo：从卡片章节链接解析，忽略无章节链接的卡片', () => {
  const { hooks } = loadScript();
  const card = makeCard('naruto', 'ch-99');
  const info = hooks.parseCardInfo(card);
  assert.equal(info?.pathWord, 'naruto');
  assert.equal(info?.chapterId, 'ch-99');

  const noChapter = makeCard('draft', null);
  assert.equal(hooks.parseCardInfo(noChapter), null);
});

test('isCardUnread：区分未读/已读/更新，且不受原型属性名影响', () => {
  const { hooks } = loadScript();
  const records = {
    naruto: { chapterId: 'ch-10', at: 100 },
  };
  assert.equal(hooks.isCardUnread(records, 'one-piece', 'ch-1'), true);
  assert.equal(hooks.isCardUnread(records, 'naruto', 'ch-10'), false);
  assert.equal(hooks.isCardUnread(records, 'naruto', 'ch-11'), true);
  assert.equal(hooks.isCardUnread(records, 'constructor', 'ch-1'), true);
  assert.equal(hooks.isCardUnread(records, 'toString', 'ch-1'), true);
});

test('filterRecords：保留合法条目，非纯对象返回 null', () => {
  const { hooks } = loadScript();
  assert.equal(hooks.filterRecords(null), null);
  assert.equal(hooks.filterRecords([]), null);
  assert.equal(hooks.filterRecords('bad'), null);
  assertJson(
    hooks.filterRecords({
      good: { chapterId: 'ch-1', at: 10 },
      emptyChapter: { chapterId: '', at: 10 },
      badAt: { chapterId: 'ch-2', at: '10' },
      nanAt: { chapterId: 'ch-3', at: NaN },
      nullVal: null,
      '': { chapterId: 'ch-4', at: 10 },
    }),
    { good: { chapterId: 'ch-1', at: 10 } },
  );
});

test('mergeRecords：逐条按较新 at 合并，相同 at 时 override（GM）胜，兼容原型键名', () => {
  const { hooks } = loadScript();
  const mirror = {
    onlyMirror: { chapterId: 'm1', at: 100 },
    mirrorNewer: { chapterId: 'm2', at: 200 },
    gmNewer: { chapterId: 'm3', at: 100 },
    tie: { chapterId: 'm4', at: 150 },
  };
  const gm = {
    onlyGm: { chapterId: 'g1', at: 100 },
    mirrorNewer: { chapterId: 'g2', at: 100 },
    gmNewer: { chapterId: 'g3', at: 200 },
    tie: { chapterId: 'g4', at: 150 },
    toString: { chapterId: 'proto', at: 10 },
  };
  assertJson(hooks.mergeRecords(mirror, gm), {
    onlyMirror: { chapterId: 'm1', at: 100 },
    mirrorNewer: { chapterId: 'm2', at: 200 },
    gmNewer: { chapterId: 'g3', at: 200 },
    tie: { chapterId: 'g4', at: 150 },
    onlyGm: { chapterId: 'g1', at: 100 },
    toString: { chapterId: 'proto', at: 10 },
  });
});

test('chapterStore.load：两端一致时不回写；导入覆盖 GM 后保留本机镜像并回写合并结果', () => {
  const same = { a: { chapterId: 'c1', at: 10 } };
  const s1 = loadScript({
    gmInit: { [GM_KEY]: same },
    lsInit: { [MIRROR_KEY]: JSON.stringify(same) },
  });
  assertJson(s1.hooks.loadRecords(), same);
  assert.equal(s1.gmWrites.length, 0);
  assert.equal(s1.lsWrites.length, 0);

  const s2 = loadScript({
    gmInit: {
      [GM_KEY]: {
        importedOnly: { chapterId: 'g1', at: 50 },
        conflict: { chapterId: 'g2', at: 80 },
      },
    },
    lsInit: {
      [MIRROR_KEY]: JSON.stringify({
        localOnly: { chapterId: 'm1', at: 40 },
        conflict: { chapterId: 'm2', at: 90 },
      }),
    },
  });
  const merged = s2.hooks.loadRecords();
  const expected = {
    localOnly: { chapterId: 'm1', at: 40 },
    conflict: { chapterId: 'm2', at: 90 },
    importedOnly: { chapterId: 'g1', at: 50 },
  };
  assertJson(merged, expected);
  assert.equal(s2.gmWrites.length, 1);
  assert.equal(s2.lsWrites.length, 1);
  assertJson(s2.gmData.get(GM_KEY), expected);
  assertJson(JSON.parse(s2.lsData.get(MIRROR_KEY)), expected);
});

test('chapterStore.load：镜像 JSON 损坏或 GM 读取抛错时可从另一端恢复', () => {
  const s1 = loadScript({
    gmInit: { [GM_KEY]: { a: { chapterId: 'c1', at: 10 } } },
    lsInit: { [MIRROR_KEY]: '{broken json' },
  });
  assertJson(s1.hooks.loadRecords(), { a: { chapterId: 'c1', at: 10 } });
  assertJson(JSON.parse(s1.lsData.get(MIRROR_KEY)), { a: { chapterId: 'c1', at: 10 } });

  const s2 = loadScript({
    GM_getValue: () => { throw new Error('gm failed'); },
    lsInit: { [MIRROR_KEY]: JSON.stringify({ b: { chapterId: 'c2', at: 20 } }) },
  });
  assertJson(s2.hooks.loadRecords(), { b: { chapterId: 'c2', at: 20 } });
});

test('markComicRead 与 markManyRead：写入前重读且不覆盖更新的时间戳', () => {
  const env = loadScript({
    gmInit: { [GM_KEY]: { first: { chapterId: 'c1', at: 10 } } },
    lsInit: { [MIRROR_KEY]: JSON.stringify({ first: { chapterId: 'c1', at: 10 } }) },
  });

  env.gmData.set(GM_KEY, {
    first: { chapterId: 'c1', at: 10 },
    otherTab: { chapterId: 'c9', at: 999 },
  });

  env.hooks.markComicRead('second', 'c2', 100);
  const afterSingle = env.gmData.get(GM_KEY);
  assert.equal(afterSingle.otherTab.chapterId, 'c9');
  assert.equal(afterSingle.second.chapterId, 'c2');

  env.hooks.markManyRead([
    { pathWord: 'otherTab', chapterId: 'c-stale' },
    { pathWord: 'third', chapterId: 'c3' },
  ], 500);
  const afterMany = env.gmData.get(GM_KEY);
  assert.equal(afterMany.otherTab.chapterId, 'c9');
  assert.equal(afterMany.otherTab.at, 999);
  assert.equal(afterMany.third.chapterId, 'c3');
});

test('syncPage：仅标记 never/updated 未读类且不创建角标，已读和无章节卡片不标记且幂等', () => {
  const cardNever = makeCard('never-comic', 'c1');
  const cardRead = makeCard('read-comic', 'c2');
  const cardUpdated = makeCard('updated-comic', 'c3-new');
  const cardNoCh = makeCard('no-chapter', null);
  const { doc, actionBar } = buildShujiaDom([cardNever, cardRead, cardUpdated, cardNoCh]);

  const env = loadScript({
    doc,
    gmInit: {
      [GM_KEY]: {
        'read-comic': { chapterId: 'c2', at: 100 },
        'updated-comic': { chapterId: 'c3-old', at: 100 },
      },
    },
  });

  env.hooks.syncPage();
  assert.equal(cardNever.classList.contains('copymanga-11ze-unread'), true);
  assert.equal(cardNever.querySelector('.copymanga-11ze-badge'), null);

  assert.equal(cardRead.classList.contains('copymanga-11ze-unread'), false);
  assert.equal(cardRead.querySelector('.copymanga-11ze-badge'), null);

  assert.equal(cardUpdated.classList.contains('copymanga-11ze-unread'), true);
  assert.equal(cardUpdated.querySelector('.copymanga-11ze-badge'), null);

  assert.equal(cardNoCh.classList.contains('copymanga-11ze-unread'), false);
  assert.equal(cardNoCh.querySelector('.copymanga-11ze-badge'), null);

  assert.equal(Boolean(actionBar.querySelector('.copymanga-11ze-mark-all')), true);

  const btnRef = actionBar.querySelector('.copymanga-11ze-mark-all');
  env.hooks.syncPage();
  assert.equal(actionBar.querySelector('.copymanga-11ze-mark-all'), btnRef);
  assert.equal(cardNever.querySelectorAll('.copymanga-11ze-badge').length, 0);
  assert.equal(actionBar.querySelectorAll('.copymanga-11ze-mark-all').length, 1);
});

test('syncPage：切到 /web/person/liulan 时移除按钮与高亮，翻页后重新应用高亮', () => {
  const card1 = makeCard('comic-a', 'a1');
  const { doc, actionBar, listWrap } = buildShujiaDom([card1]);
  const env = loadScript({ doc });

  env.hooks.syncPage();
  assert.equal(listWrap.classList.contains('copymanga-11ze-list'), true);
  assert.equal(card1.classList.contains('copymanga-11ze-unread'), true);
  assert.equal(Boolean(actionBar.querySelector('.copymanga-11ze-mark-all')), true);

  env.location.pathname = '/web/person/liulan';
  env.hooks.syncPage();
  assert.equal(listWrap.classList.contains('copymanga-11ze-list'), false);
  assert.equal(card1.classList.contains('copymanga-11ze-unread'), false);
  assert.equal(card1.querySelector('.copymanga-11ze-badge'), null);
  assert.equal(actionBar.querySelector('.copymanga-11ze-mark-all'), null);

  env.location.pathname = '/web/person/shujia';
  const card2 = makeCard('comic-b', 'b1');
  listWrap.removeChild(card1);
  listWrap.appendChild(card2);
  env.hooks.syncPage();
  assert.equal(listWrap.classList.contains('copymanga-11ze-list'), true);
  assert.equal(card2.classList.contains('copymanga-11ze-unread'), true);
  assert.equal(Boolean(actionBar.querySelector('.copymanga-11ze-mark-all')), true);
});

test('事件委托：左键与中键点击卡片漫画链接记录已读并去高亮，右键忽略', () => {
  const cardA = makeCard('comic-a', 'a1');
  const cardB = makeCard('comic-b', 'b1');
  const cardC = makeCard('comic-c', 'c1');
  const { doc } = buildShujiaDom([cardA, cardB, cardC]);
  const env = loadScript({ doc });

  doc.dispatchEvent({ type: 'click', button: 0, target: cardA.querySelector('h3') });
  assert.equal(env.gmData.get(GM_KEY)['comic-a']?.chapterId, 'a1');
  assert.equal(cardA.classList.contains('copymanga-11ze-unread'), false);

  const chLinkB = cardB.querySelector('a[href*="/chapter/"]');
  doc.dispatchEvent({ type: 'auxclick', button: 1, target: chLinkB });
  assert.equal(env.gmData.get(GM_KEY)['comic-b']?.chapterId, 'b1');
  assert.equal(cardB.classList.contains('copymanga-11ze-unread'), false);

  const chLinkC = cardC.querySelector('a[href*="/chapter/"]');
  doc.dispatchEvent({ type: 'auxclick', button: 2, target: chLinkC });
  assert.equal(env.gmData.get(GM_KEY)['comic-c'], undefined);
  assert.equal(cardC.classList.contains('copymanga-11ze-unread'), true);
});

test('点击目标边界：封面图与文本节点标已读，非链接区与非漫画链接忽略', () => {
  const cardImg = makeCard('comic-img', 'i1');
  const cardText = makeCard('comic-txt', 't1');
  const cardBlank = makeCard('comic-blank', 'b1');
  const h4 = makeEl('h4');
  h4.textContent = '作者：某人';
  cardBlank.appendChild(h4);
  const authorLink = makeEl('a', [], { href: '/author/some-author' });
  authorLink.textContent = '某人';
  cardBlank.appendChild(authorLink);

  const { doc } = buildShujiaDom([cardImg, cardText, cardBlank]);
  const env = loadScript({ doc });

  doc.dispatchEvent({ type: 'click', button: 0, target: cardImg.querySelector('img') });
  assert.equal(env.gmData.get(GM_KEY)['comic-img']?.chapterId, 'i1');
  assert.equal(cardImg.classList.contains('copymanga-11ze-unread'), false);

  doc.dispatchEvent({ type: 'click', button: 0, target: { parentElement: cardText.querySelector('h3') } });
  assert.equal(env.gmData.get(GM_KEY)['comic-txt']?.chapterId, 't1');
  assert.equal(cardText.classList.contains('copymanga-11ze-unread'), false);

  doc.dispatchEvent({ type: 'click', button: 0, target: h4 });
  doc.dispatchEvent({ type: 'click', button: 0, target: cardBlank });
  doc.dispatchEvent({ type: 'click', button: 0, target: authorLink });
  assert.equal(env.gmData.get(GM_KEY)['comic-blank'], undefined);
  assert.equal(cardBlank.classList.contains('copymanga-11ze-unread'), true);
});

test('单卡片点击 GM 写入失败时弹出 toast 并与持久化状态保持一致', () => {
  const failCard = makeCard('comic-fail', 'f1');
  const { doc } = buildShujiaDom([failCard]);
  loadScript({
    doc,
    GM_setValue: () => { throw new Error('quota exceeded'); },
  });
  doc.dispatchEvent({ type: 'click', button: 0, target: failCard.querySelector('h3') });
  assert.match(doc.body.querySelector('.copymanga-11ze-toast')?.textContent ?? '', /保存失败/);
  assert.equal(failCard.classList.contains('copymanga-11ze-unread'), false);
});

test('readCookieToken：解析并解码 token Cookie', () => {
  const { hooks } = loadScript();
  assert.equal(hooks.readCookieToken('webp=1; token=abc%2B123; user_id=9'), 'abc+123');
  assert.equal(hooks.readCookieToken('token=xyz'), 'xyz');
  assert.equal(hooks.readCookieToken('webp=1; name=foo'), '');
  assert.equal(hooks.readCookieToken(''), '');
});

test('fetchAllCollectChapters：按实际 list.length 步进拉取全部分页并过滤缺字段项', async () => {
  const calls = [];
  const pages = {
    0: {
      code: 200,
      results: {
        total: 4,
        list: [
          { comic: { path_word: 'a', last_chapter_id: 'a1' } },
          { comic: { path_word: 'b', last_chapter_id: 'b1' } },
        ],
      },
    },
    2: {
      code: 200,
      results: {
        total: 4,
        list: [
          { comic: { path_word: 'c', last_chapter_id: '' } },
          { comic: { path_word: 'd', last_chapter_id: 'd1' } },
        ],
      },
    },
  };
  const { hooks } = loadScript();
  const progress = [];
  const entries = await hooks.fetchAllCollectChapters({
    token: 'tok-1',
    limit: 50,
    maxPages: 200,
    timeoutMs: 15000,
    fetchFn: async (url, init) => {
      calls.push({ url, auth: init.headers.Authorization });
      const offset = Number(new URL(url, 'https://www.copy5000.com').searchParams.get('offset'));
      return { ok: true, status: 200, json: async () => pages[offset] };
    },
    onProgress: (p) => progress.push(p),
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].auth, 'Token tok-1');
  assert.match(calls[0].url, /offset=0/);
  assert.match(calls[1].url, /offset=2/);
  assertJson(entries, [
    { pathWord: 'a', chapterId: 'a1' },
    { pathWord: 'b', chapterId: 'b1' },
    { pathWord: 'd', chapterId: 'd1' },
  ]);
  assertJson(progress, [
    { loaded: 2, total: 4 },
    { loaded: 4, total: 4 },
  ]);
});

test('fetchAllCollectChapters：缺 token、401、业务非 200、网络失败与超页数上限均报错', async () => {
  const { hooks } = loadScript();
  const base = { limit: 50, maxPages: 200, timeoutMs: 15000 };

  await assert.rejects(
    () => hooks.fetchAllCollectChapters({ ...base, token: '', fetchFn: async () => ({}) }),
    /token/,
  );

  await assert.rejects(
    () => hooks.fetchAllCollectChapters({
      ...base,
      token: 'tok',
      fetchFn: async () => ({ ok: false, status: 401, json: async () => ({}) }),
    }),
    /401/,
  );

  await assert.rejects(
    () => hooks.fetchAllCollectChapters({
      ...base,
      token: 'tok',
      fetchFn: async () => ({ ok: true, status: 200, json: async () => ({ code: 500, message: 'err' }) }),
    }),
    /err|500/,
  );

  await assert.rejects(
    () => hooks.fetchAllCollectChapters({
      ...base,
      token: 'tok',
      fetchFn: async () => { throw new Error('network down'); },
    }),
    /network down/,
  );

  await assert.rejects(
    () => hooks.fetchAllCollectChapters({
      ...base,
      token: 'tok',
      maxPages: 1,
      fetchFn: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          code: 200,
          results: { total: 100, list: [{ comic: { path_word: 'a', last_chapter_id: 'a1' } }] },
        }),
      }),
    }),
    /分页上限/,
  );
});

test('全部标为已读按钮：点击后合并全部分页并清高亮', async () => {
  const cardA = makeCard('a', 'a1');
  const { doc, actionBar } = buildShujiaDom([cardA]);

  const env = loadScript({
    doc,
    cookie: 'token=tok-ok',
    gmInit: { [GM_KEY]: { existing: { chapterId: 'e1', at: 50 } } },
    fetch: async (url) => {
      const offset = Number(new URL(url, 'https://www.copy5000.com').searchParams.get('offset'));
      if (offset === 0) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            results: { total: 2, list: [{ comic: { path_word: 'a', last_chapter_id: 'a1' } }] },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: 200,
          results: { total: 2, list: [{ comic: { path_word: 'page2', last_chapter_id: 'p2' } }] },
        }),
      };
    },
  });

  await clickMarkAll(actionBar);
  const btn = actionBar.querySelector('.copymanga-11ze-mark-all');
  assert.equal(btn.disabled, false);
  assert.equal(btn.textContent, '全部标为已读');
  assert.equal(cardA.classList.contains('copymanga-11ze-unread'), false);
  assert.equal(env.gmData.get(GM_KEY).existing.chapterId, 'e1');
  assert.equal(env.gmData.get(GM_KEY).a.chapterId, 'a1');
  assert.equal(env.gmData.get(GM_KEY).page2.chapterId, 'p2');
  assert.match(doc.body.querySelector('.copymanga-11ze-toast')?.textContent ?? '', /2/);
});

test('全部标为已读按钮：接口返回 401 时不改动已有记录并恢复按钮', async () => {
  const cardB = makeCard('b', 'b1');
  const { doc, actionBar } = buildShujiaDom([cardB]);
  const env = loadScript({
    doc,
    cookie: 'token=tok-bad',
    gmInit: { [GM_KEY]: { keep: { chapterId: 'k1', at: 50 } } },
    fetch: async () => ({ ok: false, status: 401, json: async () => ({}) }),
  });

  await clickMarkAll(actionBar);
  const btn = actionBar.querySelector('.copymanga-11ze-mark-all');
  assert.equal(btn.disabled, false);
  assert.equal(btn.textContent, '全部标为已读');
  assert.equal(env.gmData.get(GM_KEY).keep.chapterId, 'k1');
  assert.equal(env.gmData.get(GM_KEY).b, undefined);
  assert.equal(cardB.classList.contains('copymanga-11ze-unread'), true);
  assert.match(doc.body.querySelector('.copymanga-11ze-toast')?.textContent ?? '', /失败/);
});

test('全部标为已读按钮：进行中连点只发一次请求', async () => {
  let fetchCount = 0;
  let resolveFetch;
  const { doc, actionBar } = buildShujiaDom([makeCard('a', 'a1')]);
  loadScript({
    doc,
    cookie: 'token=tok-1',
    fetch: () => {
      fetchCount += 1;
      return new Promise((resolve) => { resolveFetch = resolve; });
    },
  });

  const p1 = clickMarkAll(actionBar);
  const p2 = clickMarkAll(actionBar);
  assert.equal(fetchCount, 1);

  resolveFetch({
    ok: true,
    status: 200,
    json: async () => ({
      code: 200,
      results: { total: 1, list: [{ comic: { path_word: 'a', last_chapter_id: 'a1' } }] },
    }),
  });
  await Promise.all([p1, p2]);
});

test('全部标为已读按钮：空书架跳过存储写入并给出提示', async () => {
  const { doc, actionBar } = buildShujiaDom([]);
  const env = loadScript({
    doc,
    cookie: 'token=tok-empty',
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ code: 200, results: { total: 0, list: [] } }),
    }),
  });

  await clickMarkAll(actionBar);
  assert.equal(env.gmWrites.length, 0);
  assert.equal(env.lsWrites.length, 0);
  assert.equal(doc.body.querySelector('.copymanga-11ze-toast')?.textContent, '书架暂无可标记的漫画');
});

test('全部标为已读按钮：请求超时中止，不写脏数据并恢复按钮', async () => {
  const { doc, actionBar } = buildShujiaDom([makeCard('t', 't1')]);
  const env = loadScript({
    doc,
    cookie: 'token=tok-timeout',
    gmInit: { [GM_KEY]: { keep: { chapterId: 'k1', at: 10 } } },
    fetch: (url, init) => new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    }),
  });

  const pending = clickMarkAll(actionBar);
  const abortTimer = env.timers.at(-1);
  assert.ok(abortTimer, '应注册请求超时定时器');
  abortTimer.fn();
  await pending;

  const btn = actionBar.querySelector('.copymanga-11ze-mark-all');
  assert.equal(btn.disabled, false);
  assert.equal(btn.textContent, '全部标为已读');
  assert.equal(env.gmData.get(GM_KEY).t, undefined);
  assert.equal(env.gmData.get(GM_KEY).keep.chapterId, 'k1');
  assert.match(doc.body.querySelector('.copymanga-11ze-toast')?.textContent ?? '', /失败/);
});

test('全部标为已读按钮：请求中切到浏览页不在浏览页泄露按钮、高亮或 toast', async () => {
  let resolveFetch;
  const { doc, actionBar } = buildShujiaDom([makeCard('a', 'a1')]);
  const env = loadScript({
    doc,
    cookie: 'token=tok-1',
    fetch: () => new Promise((resolve) => { resolveFetch = resolve; }),
  });

  const pending = clickMarkAll(actionBar);
  env.location.pathname = '/web/person/liulan';
  env.hooks.syncPage();

  resolveFetch({
    ok: true,
    status: 200,
    json: async () => ({
      code: 200,
      results: { total: 1, list: [{ comic: { path_word: 'a', last_chapter_id: 'a1' } }] },
    }),
  });
  await pending;

  assert.equal(env.gmData.get(GM_KEY).a?.chapterId, 'a1');
  assert.equal(actionBar.querySelector('.copymanga-11ze-mark-all'), null);
  assert.equal(doc.body.querySelectorAll('.copymanga-11ze-unread').length, 0);
  assert.equal(doc.body.querySelector('.copymanga-11ze-toast'), null);
});

test('全部标为已读按钮：请求中切走再切回书架页，新按钮保持禁用并实时更新进度', async () => {
  const resolvers = [];
  const { doc, actionBar } = buildShujiaDom([makeCard('a', 'a1')]);
  const env = loadScript({
    doc,
    cookie: 'token=tok-1',
    fetch: () => new Promise((resolve) => { resolvers.push(resolve); }),
  });

  const pending = clickMarkAll(actionBar);
  env.location.pathname = '/web/person/liulan';
  env.hooks.syncPage();
  assert.equal(actionBar.querySelector('.copymanga-11ze-mark-all'), null);

  env.location.pathname = '/web/person/shujia';
  env.hooks.syncPage();
  const recreatedBtn = actionBar.querySelector('.copymanga-11ze-mark-all');
  assert.equal(recreatedBtn.disabled, true);
  assert.equal(recreatedBtn.textContent, '读取中...');

  resolvers[0]({
    ok: true,
    status: 200,
    json: async () => ({
      code: 200,
      results: { total: 2, list: [{ comic: { path_word: 'a', last_chapter_id: 'a1' } }] },
    }),
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(recreatedBtn.disabled, true);
  assert.equal(recreatedBtn.textContent, '读取中 1/2');

  resolvers[1]({
    ok: true,
    status: 200,
    json: async () => ({
      code: 200,
      results: { total: 2, list: [{ comic: { path_word: 'b', last_chapter_id: 'b1' } }] },
    }),
  });
  await pending;

  assert.equal(recreatedBtn.disabled, false);
  assert.equal(recreatedBtn.textContent, '全部标为已读');
  assert.equal(env.gmData.get(GM_KEY).a?.chapterId, 'a1');
  assert.equal(env.gmData.get(GM_KEY).b?.chapterId, 'b1');
});

test('全部标为已读按钮：慢请求结束时不覆盖拉取期间其他标签页写入的新记录', async () => {
  let resolveFetch;
  const { doc, actionBar } = buildShujiaDom([makeCard('a', 'a-new')]);
  const env = loadScript({
    doc,
    cookie: 'token=tok-1',
    fetch: () => new Promise((resolve) => { resolveFetch = resolve; }),
  });

  const pending = clickMarkAll(actionBar);
  const newerAt = Date.now() + 1000;
  env.gmData.set(GM_KEY, { a: { chapterId: 'a-new', at: newerAt } });

  resolveFetch({
    ok: true,
    status: 200,
    json: async () => ({
      code: 200,
      results: { total: 1, list: [{ comic: { path_word: 'a', last_chapter_id: 'a-old' } }] },
    }),
  });
  await pending;

  assert.equal(env.gmData.get(GM_KEY).a.chapterId, 'a-new');
  assert.equal(env.gmData.get(GM_KEY).a.at, newerAt);
});

test('MutationObserver：原地更新章节链接 href 后自动重新高亮为更新', () => {
  const card = makeCard('comic-r', 'ch-old');
  const { doc } = buildShujiaDom([card]);
  const env = loadScript({
    doc,
    gmInit: { [GM_KEY]: { 'comic-r': { chapterId: 'ch-old', at: 100 } } },
  });

  const rec = env.observerRecords[0];
  assert.ok(rec, '应创建 MutationObserver');
  assert.equal(rec.observed[0].target, doc.body);
  assert.equal(rec.observed[0].opts.attributes, true);
  assertJson(rec.observed[0].opts.attributeFilter, ['href']);
  assert.equal(card.classList.contains('copymanga-11ze-unread'), false);

  const chLink = card.querySelector('a[href*="/chapter/"]');
  chLink.setAttribute('href', '/comic/comic-r/chapter/ch-new');
  rec.cb();
  assert.equal(card.classList.contains('copymanga-11ze-unread'), true);
  assert.equal(card.querySelector('.copymanga-11ze-badge'), null);
});

test('visibilitychange：标签页恢复可见时重读存储并刷新高亮，隐藏时不刷新', () => {
  const card = makeCard('comic-v', 'v1');
  const { doc } = buildShujiaDom([card]);
  const env = loadScript({ doc });
  assert.equal(card.classList.contains('copymanga-11ze-unread'), true);

  env.gmData.set(GM_KEY, { 'comic-v': { chapterId: 'v1', at: 500 } });

  doc.hidden = true;
  doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(card.classList.contains('copymanga-11ze-unread'), true);

  doc.hidden = false;
  doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(card.classList.contains('copymanga-11ze-unread'), false);
});

test('跨设备导入合并端到端：导入旧记录时保留本机更新记录', () => {
  const cardA = makeCard('comic-a', 'ch-new');
  const domA = buildShujiaDom([cardA]);
  loadScript({
    doc: domA.doc,
    gmInit: { [GM_KEY]: { 'comic-a': { chapterId: 'ch-old', at: 100 } } },
    lsInit: { [MIRROR_KEY]: JSON.stringify({ 'comic-a': { chapterId: 'ch-new', at: 200 } }) },
  });
  assert.equal(cardA.classList.contains('copymanga-11ze-unread'), false);
});

test('跨设备导入合并端到端：导入新记录时采纳新记录并取消高亮', () => {
  const cardB = makeCard('comic-b', 'ch-new');
  const domB = buildShujiaDom([cardB]);
  loadScript({
    doc: domB.doc,
    gmInit: { [GM_KEY]: { 'comic-b': { chapterId: 'ch-new', at: 300 } } },
    lsInit: { [MIRROR_KEY]: JSON.stringify({ 'comic-b': { chapterId: 'ch-old', at: 100 } }) },
  });
  assert.equal(cardB.classList.contains('copymanga-11ze-unread'), false);
});

test('MutationObserver：书架页已有按钮与未读卡片时不会陷入微任务死循环', async () => {
  const card = makeCard('comic-loop', 'ch-1');
  const { doc, actionBar, listWrap } = buildShujiaDom([card]);
  const env = loadScript({ doc, liveObserver: true });

  try {
    actionBar.appendChild(makeEl('span'));
    listWrap.appendChild(makeCard('comic-loop-2', 'ch-2'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(env.getLoopError(), null);
    assert.ok(env.getMicrotaskTicks() <= 10, `微任务次数异常：${env.getMicrotaskTicks()}`);
    assert.equal(actionBar.querySelector('.copymanga-11ze-mark-all')?.textContent, '全部标为已读');
    assert.equal(card.classList.contains('copymanga-11ze-unread'), true);
    assert.equal(card.querySelector('.copymanga-11ze-badge'), null);
  } finally {
    env.cleanupObserver();
  }
});

test('MutationObserver：点击全部标为已读进度更新与恢复期间不会触发死循环', async () => {
  const cardA = makeCard('a', 'a1');
  const cardB = makeCard('b', 'b1');
  const { doc, actionBar } = buildShujiaDom([cardA, cardB]);
  const env = loadScript({
    doc,
    cookie: 'token=tok-live',
    liveObserver: true,
    fetch: async (url) => {
      const offset = Number(new URL(url, 'https://www.copy5000.com').searchParams.get('offset'));
      if (offset === 0) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            code: 200,
            results: { total: 2, list: [{ comic: { path_word: 'a', last_chapter_id: 'a1' } }] },
          }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: 200,
          results: { total: 2, list: [{ comic: { path_word: 'b', last_chapter_id: 'b1' } }] },
        }),
      };
    },
  });

  try {
    await clickMarkAll(actionBar);
    await new Promise((resolve) => setTimeout(resolve, 0));

    assert.equal(env.getLoopError(), null);
    assert.ok(env.getMicrotaskTicks() <= 10, `微任务次数异常：${env.getMicrotaskTicks()}`);
    const btn = actionBar.querySelector('.copymanga-11ze-mark-all');
    assert.equal(btn?.disabled, false);
    assert.equal(btn?.textContent, '全部标为已读');
    assert.equal(cardA.classList.contains('copymanga-11ze-unread'), false);
    assert.equal(cardB.classList.contains('copymanga-11ze-unread'), false);
  } finally {
    env.cleanupObserver();
  }
});

test('STYLE_CSS：右下角夹页书签带标识，章节链接换行避让，无角标与卡片底色/阴影', () => {
  const { styles } = loadScript();
  assert.equal(styles.length, 1);
  const css = styles[0];

  const listRuleMatch = css.match(/\.copymanga-11ze-list\s*\{([^}]*)\}/);
  assert.ok(listRuleMatch, '应存在书架行距规则');
  assert.match(listRuleMatch[1], /row-gap:\s*16px/);

  const cardBaseMatch = css.match(/\.shujialiulan\s+\.man_\.copymanga-11ze-list\s+section\s*\{([^}]*)\}/);
  assert.ok(cardBaseMatch, '应存在卡片底部留白规则');
  assert.match(cardBaseMatch[1], /padding-bottom:\s*0\b/);

  const chapterRowMatch = css.match(/\.shujialiulan\s+\.man_\.copymanga-11ze-list\s+section\s+:has\(>\s*a\[href\*="\/chapter\/"\]\)\s*\{([^}]*)\}/);
  assert.ok(chapterRowMatch, '应存在章节容器换行规则');
  assert.match(chapterRowMatch[1], /flex-wrap:\s*wrap/);

  const chapterLinkMatch = css.match(/\.shujialiulan\s+\.man_\.copymanga-11ze-list\s+section\s+a\[href\*="\/chapter\/"\]\s*\{([^}]*)\}/);
  assert.ok(chapterLinkMatch, '应存在章节链接换行与避字规则');
  const chapterBody = chapterLinkMatch[1];
  assert.match(chapterBody, /display:\s*block/);
  assert.match(chapterBody, /width:\s*100%/);
  assert.match(chapterBody, /box-sizing:\s*border-box/);
  assert.match(chapterBody, /margin-top:\s*2px/);
  assert.match(chapterBody, /margin-left:\s*0/);
  assert.match(chapterBody, /padding-left:\s*0/);
  assert.match(chapterBody, /padding-right:\s*30px/);
  assert.match(chapterBody, /white-space:\s*normal/);
  assert.match(chapterBody, /overflow-wrap:\s*break-word/);

  const cardRuleMatch = css.match(/\.shujialiulan\s+\.man_\s+section\.copymanga-11ze-unread\s*\{([^}]*)\}/);
  assert.ok(cardRuleMatch, '应存在卡片定位规则');
  const cardBody = cardRuleMatch[1];
  assert.match(cardBody, /position:\s*relative/);
  assert.doesNotMatch(cardBody, /background-color\s*:/);
  assert.doesNotMatch(cardBody, /background\s*:/);
  assert.doesNotMatch(cardBody, /box-shadow\s*:/);
  assert.doesNotMatch(cardBody, /border-radius\s*:/);

  const cornerMatch = css.match(/\.shujialiulan\s+\.man_\s+section\.copymanga-11ze-unread::before\s*\{([^}]*)\}/);
  assert.ok(cornerMatch, '应存在右下角夹页书签带伪元素规则');
  const cornerBody = cornerMatch[1];
  assert.match(cornerBody, /content:\s*''/);
  assert.match(cornerBody, /position:\s*absolute/);
  assert.match(cornerBody, /right:\s*0/);
  assert.match(cornerBody, /bottom:\s*6px/);
  assert.match(cornerBody, /z-index:\s*2/);
  assert.match(cornerBody, /width:\s*36px/);
  assert.match(cornerBody, /height:\s*36px/);
  assert.match(cornerBody, /pointer-events:\s*none/);
  assert.doesNotMatch(cornerBody, /border-right\s*:/);
  assert.doesNotMatch(cornerBody, /border-bottom\s*:/);
  assert.doesNotMatch(cornerBody, /border-bottom-right-radius\s*:/);
  assert.doesNotMatch(cornerBody, /\btop\s*:/);
  assert.doesNotMatch(cornerBody, /\bleft\s*:/);
  assert.doesNotMatch(cornerBody, /box-shadow\s*:/);

  const bgMatch = cornerBody.match(/background:\s*url\("data:image\/svg\+xml,([^"]+)"\)\s+no-repeat\s+right\s+bottom\s*\/\s*contain/);
  assert.ok(bgMatch, '应使用内联 SVG data URI 背景图');
  assert.equal(bgMatch[1].includes('#'), false, 'SVG data URI 中不应包含裸 #');
  const svg = decodeURIComponent(bgMatch[1]);
  assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), '解码后应为完整 SVG');
  assert.match(svg, /viewBox="0 0 40 40"/);
  assert.match(svg, /#e11d48/);
  assert.match(svg, /#be123c/);
  assert.match(svg, /<linearGradient\b/);
  assert.match(svg, /<clipPath\b/);
  assert.match(svg, /<polygon\b/);
  assert.match(svg, /<line\b/);
  assert.match(svg, /stroke-dasharray/);
  assert.match(svg, /<path\b/);

  assert.doesNotMatch(css, /copymanga-11ze-badge/);
  assert.doesNotMatch(css, /a\s+img\s*\{/);
  assert.doesNotMatch(css, /data-state/);
  assert.doesNotMatch(css, /#fff1f2/);
  assert.doesNotMatch(css, /copymanga-11ze-read/);
});
