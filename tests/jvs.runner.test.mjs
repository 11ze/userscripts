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
