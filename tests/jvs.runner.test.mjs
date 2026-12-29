'use strict';

/**
 * createOperationRunner 契约测试
 *
 * 通过共享 harness 的 vm 桩环境执行 jvs.user.js 全文（isJVS 走 JVS 分支完成初始化），
 * 从 window.__JVS_TEST__ 条件钩子取出 IIFE 内部的 createOperationRunner。
 * 浏览器中该钩子永不激活，见 plans/2026-08-14-candidate-2-poll-runner.md 决策 Q5。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadJvsHooks } from './jvs-harness.mjs';

function createTestRunner(operations) {
  const { hooks } = loadJvsHooks();
  const errors = [];
  const tick = hooks.createOperationRunner(operations, (name, error) => {
    errors.push({ name, error });
  });
  return { tick, errors };
}

test('脚本在桩环境完成初始化并暴露 createOperationRunner', () => {
  const { hooks } = loadJvsHooks();
  assert.equal(typeof hooks.createOperationRunner, 'function');
});

test('非 JVS 页面加载时直接返回：不暴露钩子，也不启动 200ms 轮询', () => {
  let timerCount = 0;
  const { hooks } = loadJvsHooks({
    setInterval() {
      timerCount += 1;
      return 1;
    },
    document: {
      getElementsByTagName: () => [],
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      addEventListener() {},
    },
  });

  assert.equal(hooks, undefined);
  assert.equal(timerCount, 0);
});

test('普通函数 operation 每 tick 执行', () => {
  const calls = [];
  const { tick, errors } = createTestRunner([
    function plainOperation() {
      calls.push('plain');
    },
  ]);

  tick();
  tick();

  assert.deepEqual(calls, ['plain', 'plain']);
  assert.deepEqual(errors, []);
});

test('probe 返回 null 时 apply 不执行', () => {
  const calls = [];
  const { tick } = createTestRunner([
    { name: 'watched', probe: () => null, apply: () => calls.push('apply') },
  ]);

  tick();
  tick();

  assert.deepEqual(calls, []);
});

test('probe 键不变时 apply 只执行一次，键变化后重新执行', () => {
  let probeKey = 'k1';
  const calls = [];
  const { tick } = createTestRunner([
    { name: 'watched', probe: () => probeKey, apply: () => calls.push(probeKey) },
  ]);

  tick();
  tick();
  probeKey = 'k2';
  tick();
  tick();

  assert.deepEqual(calls, ['k1', 'k2']);
});

test('probe 返回 { key, payload } → 键对比走 key，payload 直达 apply', () => {
  const calls = [];
  let payloadValue = 'p1';
  const { tick } = createTestRunner([
    {
      name: 'watched',
      probe: () => ({ key: 'k', payload: payloadValue }),
      apply(payload) {
        calls.push(payload);
      },
    },
  ]);

  tick();
  payloadValue = 'p2';
  tick(); // 键不变：apply 跳过，payload 不再消费

  assert.deepEqual(calls, ['p1']);
});

test('probe 返回字符串仍兼容：整体即键，apply 收到 undefined payload', () => {
  const calls = [];
  const { tick } = createTestRunner([
    {
      name: 'watched',
      probe: () => 'k',
      apply(payload) {
        calls.push(payload);
      },
    },
  ]);

  tick();

  assert.deepEqual(calls, [undefined]);
});

test('probe 返回 null 不覆盖上次记录的键', () => {
  let probeKey = 'k1';
  const calls = [];
  const { tick } = createTestRunner([
    { name: 'watched', probe: () => probeKey, apply: () => calls.push(probeKey) },
  ]);

  tick();
  probeKey = null;
  tick();
  probeKey = 'k1';
  tick();

  assert.deepEqual(calls, ['k1']);
});

test('apply 抛错不中断后续 operation，onError 收到 name 和 error', () => {
  const calls = [];
  const boom = new Error('boom');
  const { tick, errors } = createTestRunner([
    { name: 'badApply', probe: () => 'k', apply: () => { throw boom; } },
    function goodOperation() {
      calls.push('good');
    },
  ]);

  tick();

  assert.deepEqual(calls, ['good']);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].name, 'badApply');
  assert.equal(errors[0].error, boom);
});

test('probe 抛错同样被隔离，apply 不执行', () => {
  const calls = [];
  const probeBoom = new Error('probe boom');
  const { tick, errors } = createTestRunner([
    { name: 'badProbe', probe: () => { throw probeBoom; }, apply: () => calls.push('apply') },
    function goodOperation() {
      calls.push('good');
    },
  ]);

  tick();

  assert.deepEqual(calls, ['good']);
  assert.equal(errors.length, 1);
  assert.equal(errors[0].name, 'badProbe');
  assert.equal(errors[0].error, probeBoom);
});

test('apply 抛错后键不记录：下一 tick 同键重试，成功后才记录', () => {
  let failFirst = true;
  const calls = [];
  const { tick, errors } = createTestRunner([
    {
      name: 'watched',
      probe: () => 'k1',
      apply() {
        if (failFirst) throw new Error('boom');
        calls.push('ok');
      },
    },
  ]);

  tick(); // apply 抛错：键不得记录
  failFirst = false;
  tick(); // 同键重试，成功
  tick(); // 键已记录，同键跳过

  assert.deepEqual(calls, ['ok']);
  assert.equal(errors.length, 1);
});

test('普通函数抛错时 onError 收到函数名', () => {
  const { tick, errors } = createTestRunner([
    function brokenOperation() {
      throw new Error('fn boom');
    },
  ]);

  tick();

  assert.equal(errors.length, 1);
  assert.equal(errors[0].name, 'brokenOperation');
  assert.equal(errors[0].error.message, 'fn boom');
});

test('连续失败后指数退避：同一操作不会每 tick 重试', () => {
  let attempts = 0;
  let shouldFail = true;
  const { tick } = createTestRunner([
    {
      name: 'flaky',
      probe: () => 'k',
      apply() {
        attempts += 1;
        if (shouldFail) throw new Error('boom');
      },
    },
  ]);

  for (let i = 0; i < 10; i += 1) tick();
  assert.equal(attempts, 5, '前 10 tick 只尝试 5 次（第 1/2/3/5/9 tick）');

  shouldFail = false;
  for (let i = 0; i < 7; i += 1) tick(); // 第 17 tick 到点重试
  assert.equal(attempts, 6);

  tick();
  assert.equal(attempts, 6, '成功后键已记录，不再重试');
});

test('退避计数在成功后清零：再次失败仍下一 tick 立即恢复', () => {
  let key = 'k1';
  let fail = true;
  const attempts = [];
  const { tick } = createTestRunner([
    {
      name: 'flaky',
      probe: () => key,
      apply() {
        attempts.push(key);
        if (fail) throw new Error('boom');
      },
    },
  ]);

  tick(); // k1 失败 1
  tick(); // k1 失败 2
  fail = false;
  tick(); // k1 成功，计数清零
  fail = true;
  key = 'k2';
  tick(); // k2 失败 1
  tick(); // 下一 tick 立即重试，不应被旧计数拖住

  assert.equal(attempts.length, 5);
});

test('apply 返回 false 连续 3 次后同样退避，成功后不再重试', () => {
  let attempts = 0;
  let ready = false;
  const { tick } = createTestRunner([
    {
      name: 'pending',
      probe: () => 'k',
      apply() {
        attempts += 1;
        return ready;
      },
    },
  ]);

  tick();
  tick();
  tick();
  tick(); // 第 3 次失败后跳过
  assert.equal(attempts, 3);

  ready = true;
  tick(); // 第 5 tick 到点，成功
  assert.equal(attempts, 4);
  tick();
  assert.equal(attempts, 4, '成功后键已记录');
});

test('键变化后不沿用旧退避：新键下一 tick 立即执行', () => {
  let key = 'k1';
  let fail = true;
  let attempts = 0;
  const { tick } = createTestRunner([
    {
      name: 'flaky',
      probe: () => key,
      apply() {
        attempts += 1;
        if (fail) throw new Error('boom');
      },
    },
  ]);

  tick();
  tick();
  tick(); // k1 连续失败 3 次，进入退避
  assert.equal(attempts, 3);

  fail = false;
  key = 'k2';
  tick(); // 新键不应被 k1 的退避拖住

  assert.equal(attempts, 4);
});

test('事件驱动调度：支持 MutationObserver 时零 setInterval，合批执行且后台暂停', () => {
  let intervalCalls = 0;
  let rafQueue = [];
  const observers = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const body = { tagName: 'BODY' };

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.takeRecordsCalls = 0;
      this.disconnected = false;
      observers.push(this);
    }
    observe(target, options) {
      this.observed.push({ target, options });
    }
    takeRecords() {
      this.takeRecordsCalls++;
      return [];
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  let queryCount = 0;
  const doc = {
    body,
    hidden: false,
    getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
    querySelector: () => { queryCount++; return null; },
    querySelectorAll: () => [],
    getElementById: () => null,
    addEventListener(type, fn) { docListeners.set(type, fn); },
  };

  const { hooks } = loadJvsHooks({
    setInterval() { intervalCalls++; return 1; },
    setTimeout: () => 1,
    clearTimeout() {},
    requestAnimationFrame(cb) { rafQueue.push(cb); return rafQueue.length; },
    MutationObserver: FakeMutationObserver,
    addEventListener(type, fn) { winListeners.set(type, fn); },
    document: doc,
  });

  assert.ok(hooks);
  assert.equal(intervalCalls, 0, '支持 MutationObserver 时不应创建 setInterval');
  assert.equal(observers.length, 1);
  assert.equal(observers[0].observed[0].options.attributes, true);
  assert.ok(
    !observers[0].observed[0].options.attributeFilter.includes('style'),
    'attributeFilter 应排除 style 以避免拖拽平移触发风暴',
  );
  assert.ok(observers[0].takeRecordsCalls >= 1, 'tick 执行后应调用 takeRecords 抑制自触发');

  const afterInitQueries = queryCount;
  observers[0].cb();
  observers[0].cb();
  assert.equal(rafQueue.length, 1, '多次连续突变应合批到单个 rAF');
  assert.equal(queryCount, afterInitQueries, 'rAF 触发前不应立即扫描');
  rafQueue.shift()();
  assert.ok(queryCount > afterInitQueries, 'rAF 回调应执行一次 tick');

  doc.hidden = true;
  const beforeHiddenQueries = queryCount;
  observers[0].cb();
  assert.equal(rafQueue.length, 0, '后台标签页应暂停调度');
  assert.equal(queryCount, beforeHiddenQueries);

  doc.hidden = false;
  docListeners.get('visibilitychange')();
  assert.equal(rafQueue.length, 1, '恢复可见后应补调度');
  rafQueue.shift()();
  assert.ok(queryCount > beforeHiddenQueries, '恢复可见后应完成待处理 tick');

  winListeners.get('beforeunload')();
  assert.equal(observers[0].disconnected, true, 'beforeunload 应断开观察器');
});

test('事件驱动重试调度：无双重退避空转，且外部事件恢复后取消残留 retryTimer', () => {
  const observers = [];
  const timers = [];
  const clearedIds = [];
  const rafQueue = [];
  let timerSeq = 0;
  let containerReady = false;
  let failCreate = true;

  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
    takeRecords() { return []; }
    disconnect() {}
  }

  const existingContainer = {
    style: {},
    getAttribute: (name) => (name === 'data-mode' ? '' : null),
    setAttribute() {},
    remove() {},
  };
  const body = {
    classList: { contains: () => false, toggle() {}, remove() {} },
    querySelector: (selector) => (selector === '#ze-jvs-log-container' && containerReady ? existingContainer : null),
    appendChild() {},
  };
  const doc = {
    body,
    hidden: false,
    getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: (id) => (id === 'ze-jvs-log-container' && containerReady ? existingContainer : null),
    createElement: () => {
      if (failCreate) throw new Error('模拟瞬时故障');
      return { style: {}, addEventListener() {}, appendChild() {}, setAttribute() {}, querySelector: () => null };
    },
    addEventListener() {},
  };

  loadJvsHooks({
    location: { href: 'https://jvs.example.com/#/wel/index', hash: '#/wel/index', pathname: '/', hostname: 'jvs.example.com', search: '' },
    setTimeout(fn, ms) {
      const id = ++timerSeq;
      timers.push({ id, fn, ms, cleared: false });
      return id;
    },
    clearTimeout(id) {
      clearedIds.push(id);
      const item = timers.find((t) => t.id === id);
      if (item) item.cleared = true;
    },
    requestAnimationFrame(cb) { rafQueue.push(cb); return rafQueue.length; },
    MutationObserver: FakeMutationObserver,
    addEventListener() {},
    document: doc,
  });

  // 初始化失败第 1 次：安排第 1 个 retryTimer（1 tick = 200ms）
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 200);

  // 第 1 次重试再失败（第 2 次失败：1 tick = 200ms）
  timers[0].fn();
  assert.equal(timers.length, 2);
  assert.equal(timers[1].ms, 200);

  // 第 2 次重试再失败（第 3 次失败：2 tick = 400ms）
  timers[1].fn();
  assert.equal(timers.length, 3);
  assert.equal(timers[2].ms, 400);

  // 第 3 次重试再失败（第 4 次失败：4 tick = 800ms，无空转）
  timers[2].fn();
  assert.equal(timers.length, 4);
  assert.equal(timers[3].ms, 800, '不应叠加双重指数退避导致空转定时器');

  // 外部事件到达且探针键变化（containerReady）并恢复成功，应 clearTimeout 取消残留的 timers[3]
  failCreate = false;
  containerReady = true;
  observers[0].cb();
  rafQueue.shift()();
  assert.ok(clearedIds.includes(timers[3].id), '恢复成功后应取消残留 retryTimer');
});

function createControlledClock(start = 1000) {
  let now = start;
  let timerSeq = 0;
  const timers = [];
  const clearedIds = [];
  const rafQueue = [];

  class FakeDate {
    constructor(...args) {
      return args.length ? new Date(...args) : new Date(now);
    }
    static now() {
      return now;
    }
  }

  return {
    get now() { return now; },
    timers,
    clearedIds,
    rafQueue,
    FakeDate,
    setTimeout(fn, ms) {
      const item = { id: ++timerSeq, fn, ms, dueAt: now + ms, fired: false, cleared: false };
      timers.push(item);
      return item.id;
    },
    clearTimeout(id) {
      clearedIds.push(id);
      const item = timers.find((t) => t.id === id);
      if (item) item.cleared = true;
    },
    requestAnimationFrame(cb) {
      rafQueue.push(cb);
      return rafQueue.length;
    },
    advance(ms) {
      const target = now + ms;
      while (true) {
        while (rafQueue.length > 0) {
          rafQueue.shift()();
        }
        const next = timers
          .filter((t) => !t.fired && !t.cleared && t.dueAt <= target)
          .sort((a, b) => a.dueAt - b.dueAt)[0];
        if (!next) break;
        next.fired = true;
        now = next.dueAt;
        next.fn();
      }
      now = target;
      while (rafQueue.length > 0) {
        rafQueue.shift()();
      }
    },
    flushRaf() {
      while (rafQueue.length > 0) {
        rafQueue.shift()();
      }
    },
  };
}

function makeFakeTabElement({ active = false, onClick = () => {} } = {}) {
  const classes = new Set(active ? ['is-active'] : []);
  const attrs = active ? { 'aria-selected': 'true' } : {};
  const navListeners = [];
  const nav = {
    addEventListener(type, fn, opts) {
      if (type === 'click') navListeners.push({ fn, opts });
    },
    dispatchClick(event) {
      for (const item of navListeners) item.fn(event);
    },
  };
  const el = {
    clickCount: 0,
    parentElement: nav,
    closest: (selector) => (selector === '.el-tabs__nav' ? nav : null),
    contains: (target) => target === el,
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
    setAttribute(name, value) {
      attrs[name] = String(value);
    },
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    hasAttribute: (name) => name in attrs,
    setActive(next) {
      if (next) {
        classes.add('is-active');
        attrs['aria-selected'] = 'true';
      } else {
        classes.delete('is-active');
        delete attrs['aria-selected'];
      }
    },
    click() {
      el.clickCount += 1;
      onClick(el.clickCount, el);
    },
  };
  return { el, nav };
}

function createSchedulerEnv({ clock, tabRef = () => null, head = null, docExtra = {} } = {}) {
  const observers = [];
  const winListeners = new Map();
  const docListeners = new Map();

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.takeRecordsCalls = 0;
      this.disconnected = false;
      observers.push(this);
    }
    observe(target, options) {
      this.observed.push({ target, options });
    }
    takeRecords() {
      this.takeRecordsCalls += 1;
      return [];
    }
    disconnect() {
      this.disconnected = true;
    }
  }

  const body = { tagName: 'BODY' };
  const doc = {
    body,
    head,
    hidden: false,
    title: '',
    getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
    querySelector: (selector) => {
      if (selector === '#tab-design') return tabRef();
      return docExtra.querySelector?.(selector) ?? null;
    },
    querySelectorAll: (selector) => docExtra.querySelectorAll?.(selector) ?? [],
    getElementById: (id) => docExtra.getElementById?.(id) ?? null,
    createElement: () => docExtra.createElement?.() ?? {
      style: {},
      setAttribute() {},
      getAttribute: () => null,
      addEventListener() {},
      appendChild() {},
      prepend() {},
      querySelector: () => null,
    },
    addEventListener(type, fn) {
      docListeners.set(type, fn);
    },
  };

  const { hooks } = loadJvsHooks({
    Date: clock.FakeDate,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    requestAnimationFrame: clock.requestAnimationFrame,
    MutationObserver: FakeMutationObserver,
    addEventListener(type, fn) {
      winListeners.set(type, fn);
    },
    document: doc,
  });

  return { hooks, observers, winListeners, docListeners, doc };
}

test('enterTabDesign：16ms 连帧只点 1 次，满 200ms 仍未激活时定时补点第 2 次', () => {
  const clock = createControlledClock();
  const { el } = makeFakeTabElement({ active: false });
  const { observers } = createSchedulerEnv({ clock, tabRef: () => el });

  assert.equal(el.clickCount, 1, '首次进入应立即点击 1 次');

  // 连续 5 帧（每帧 16ms，总计 80ms）DOM 抖动：不得打光重试
  for (let i = 0; i < 5; i += 1) {
    clock.advance(16);
    observers[0].cb();
    clock.flushRaf();
  }
  assert.equal(el.clickCount, 1, '200ms 内连续突变不得重复点击');

  // 满 200ms（剩余 120ms），即使无外部 DOM 突变也应由定时回调补点第 2 次
  clock.advance(120);
  assert.equal(el.clickCount, 2, '满 200ms 仍未激活应补点第 2 次');
});

test('enterTabDesign：激活后被表单初始化重置会补点，稳定满 400ms 后不再拉回', () => {
  const clock = createControlledClock();
  const { el } = makeFakeTabElement({
    active: false,
    onClick: (_count, target) => target.setActive(true),
  });
  const { observers } = createSchedulerEnv({ clock, tabRef: () => el });

  assert.equal(el.clickCount, 1);
  assert.equal(el.classList.contains('is-active'), true);

  // 100ms 后表单初始化将其重置回首个 tab
  clock.advance(100);
  el.setActive(false);
  observers[0].cb();
  clock.flushRaf();
  assert.equal(el.clickCount, 1, '距上次点击不足 200ms 先等待');

  // 到 200ms 自动补点并重新激活
  clock.advance(100);
  assert.equal(el.clickCount, 2, '重置后满 200ms 应重新补点');
  assert.equal(el.classList.contains('is-active'), true);

  // 激活后稳定持续 400ms 以上
  clock.advance(600);
  assert.equal(el.clickCount, 2, '激活稳定期内不应多点');

  // 确认窗口过后用户/页面切换走，不再拉回
  el.setActive(false);
  observers[0].cb();
  clock.flushRaf();
  clock.advance(500);
  assert.equal(el.clickCount, 2, '确认稳定满 400ms 后不得再抢回 tab');
});

test('enterTabDesign：用户在 tab 栏真实点击其他 tab 后立即停止自动切换', () => {
  const clock = createControlledClock();
  const { el, nav } = makeFakeTabElement({ active: false });
  createSchedulerEnv({ clock, tabRef: () => el });

  assert.equal(el.clickCount, 1);

  nav.dispatchClick({ isTrusted: true, target: { tagName: 'DIV' } });
  clock.advance(1000);
  assert.equal(el.clickCount, 1, '用户真实点击其他 tab 后不应再补点');
});

test('enterTabDesign：非标 DOM 达最大 6 次停止，SPA 换页新元素独立生效', () => {
  const clock = createControlledClock();
  const first = makeFakeTabElement({ active: false }).el;
  let activeRef = first;
  const env = createSchedulerEnv({ clock, tabRef: () => activeRef });

  assert.equal(first.clickCount, 1);
  clock.advance(3000);
  assert.equal(first.clickCount, 6, '达最大尝试次数 6 次后应停止点击');

  const second = makeFakeTabElement({ active: false }).el;
  activeRef = second;
  env.observers[0].cb();
  clock.flushRaf();
  assert.equal(second.clickCount, 1, '新 #tab-design 元素不应被上一页状态污染');
});

test('模拟点击触发的同步 DOM 变化不被 takeRecords 吞掉，自动补排下一帧 rAF', () => {
  const clock = createControlledClock();
  let syncedTitle = '';
  const { el } = makeFakeTabElement({
    active: false,
    onClick: () => {
      syncedTitle = '表单设计器';
    },
  });
  const env = createSchedulerEnv({
    clock,
    tabRef: () => el,
    docExtra: {
      querySelector: (selector) => {
        if (selector === '.design-header-box') return {};
        if (selector === '#tab-design > span') return { textContent: '表单设计' };
        if (selector === '#app > div > div > div.design-header-box > div.header-left > span:nth-child(3)') {
          return { textContent: syncedTitle };
        }
        return null;
      },
    },
  });

  assert.equal(el.clickCount, 1);
  assert.equal(env.observers[0].takeRecordsCalls, 1);
  assert.equal(clock.rafQueue.length, 1, '发生模拟点击后即使 takeRecords 也不应吞掉下一帧调度');

  clock.flushRaf();
  assert.equal(env.doc.title, '表单设计器');
});

test('headObserver：观察 document.head 恢复被覆盖标题与 favicon，并随 beforeunload 断开', () => {
  const clock = createControlledClock();
  const head = { tagName: 'HEAD' };
  let title = '';
  let iconHref = 'https://example.com/native.ico';
  const icon = {
    get href() { return iconHref; },
    set href(val) { iconHref = val; },
  };

  const env = createSchedulerEnv({
    clock,
    head,
    docExtra: {
      querySelector: (selector) => {
        if (selector === '.design-header-box') return {};
        if (selector === '#tab-design > span') return { textContent: '逻辑设计' };
        if (selector === '#app > div > div > div.design-header-box > div.header-left > span:nth-child(3)') {
          return { textContent: '订单逻辑' };
        }
        return null;
      },
      querySelectorAll: (selector) => (selector === "link[rel*='icon']" ? [icon] : []),
    },
  });
  Object.defineProperty(env.doc, 'title', {
    get: () => title,
    set(val) { title = val; },
  });

  assert.equal(env.observers.length, 2, '存在 document.head 时应创建独立的 headObserver');
  const headObserver = env.observers.find((obs) => obs.observed[0]?.target === head);
  assert.ok(headObserver, '应观察 document.head');
  assert.deepEqual(Array.from(headObserver.observed[0].options.attributeFilter), ['href']);
  assert.ok(headObserver.takeRecordsCalls >= 1, 'flushTick 后应对 headObserver 调用 takeRecords');

  headObserver.cb();
  clock.flushRaf();
  assert.equal(title, '订单逻辑');
  assert.ok(iconHref.startsWith('data:image/'));

  const expectedIcon = iconHref;
  title = '站点默认标题';
  iconHref = 'https://example.com/other.ico';
  headObserver.cb();
  clock.flushRaf();
  assert.equal(title, '订单逻辑', 'head 突变应触发 changeTitle 恢复标题');
  assert.equal(iconHref, expectedIcon, 'head 突变应触发 changeTitle 恢复 favicon');

  env.winListeners.get('beforeunload')();
  assert.equal(headObserver.disconnected, true, 'beforeunload 应断开 headObserver');
});

test('retryTimer：已有长退避定时器时，外部事件触发更短失败会覆盖为更短定时器', () => {
  const clock = createControlledClock();
  let failCreate = true;
  let containerReady = false;
  let failLogWrite = false;
  let designName = '订单逻辑';
  const existingContainer = {
    style: {},
    getAttribute: (name) => (name === 'data-mode' ? '' : null),
    setAttribute() {},
    remove() {},
  };

  const localStorage = {
    getItem: () => null,
    setItem: (k) => {
      if (k === '__11ze_JVS_LOG_LOGS_' && failLogWrite) throw new Error('模拟日志写入失败');
    },
    removeItem() {},
  };

  const observers = [];
  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
    takeRecords() { return []; }
    disconnect() {}
  }

  const doc = {
    body: {
      classList: { contains: () => false, toggle() {}, remove() {} },
      querySelector: (sel) => (sel === '#ze-jvs-log-container' && containerReady ? existingContainer : null),
      appendChild() {},
    },
    hidden: false,
    getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
    querySelector: (sel) => {
      if (sel === '.design-header-box') return {};
      if (sel === '#tab-design > span') return { textContent: '逻辑设计' };
      if (sel === '#app > div > div > div.design-header-box > div.header-left > span:nth-child(3)') {
        return { textContent: designName };
      }
      return null;
    },
    querySelectorAll: (sel) => (sel === '#app > div > div > div.design-header-box > div.header-left' ? [{ textContent: '订单应用' }] : []),
    getElementById: (id) => (id === 'ze-jvs-log-container' && containerReady ? existingContainer : null),
    createElement: () => {
      if (failCreate) throw new Error('模拟按钮失败');
      return { style: {}, addEventListener() {}, appendChild() {}, setAttribute() {}, querySelector: () => null };
    },
    addEventListener() {},
  };

  loadJvsHooks({
    Date: clock.FakeDate,
    location: { href: 'https://jvs.example.com/#/ruleDesign?id=1&jvsAppId=a1', hash: '#/ruleDesign?id=1&jvsAppId=a1' },
    localStorage,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    requestAnimationFrame: clock.requestAnimationFrame,
    MutationObserver: FakeMutationObserver,
    addEventListener() {},
    document: doc,
  });

  // 推进到 updateLogButton 连续失败进入较长退避（4 tick = 800ms）
  clock.advance(200); // 第 2 次失败 -> 200ms
  clock.advance(200); // 第 3 次失败 -> 400ms
  clock.advance(400); // 第 4 次失败 -> 800ms
  const longTimer = clock.timers.at(-1);
  assert.equal(longTimer.ms, 800);

  // 此时外部事件到来，新设计名触发 saveCurrentLog 首次失败，只需要 1 tick = 200ms
  designName = '新订单逻辑';
  failLogWrite = true;
  observers[0].cb();
  clock.flushRaf();
  assert.ok(clock.clearedIds.includes(longTimer.id), '应取消较长的旧 retryTimer');
  assert.equal(clock.timers.at(-1).ms, 200, '应替换为更短的 200ms retryTimer');
});
