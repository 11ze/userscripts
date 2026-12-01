'use strict';

/**
 * 日志按钮测试：模式前缀与拖动范围
 *
 * 通过共享 harness 的 vm 桩环境执行 jvs.user.js 全文，从 window.__JVS_TEST__
 * 条件钩子取出 updateLogButton。浏览器中该钩子永不激活。
 *
 * 背景：按钮换成仿应用内 plain 蓝（蓝字）后，模式前缀仍是纯黑内联 span
 * 加全角「｜」，黑字贴蓝字像两个元素硬拼。前缀用间距替代「｜」，与
 * 「日志」同字号同色——颜色由按钮按 data-mode 整体换色（色板断言见
 * jvs.styles 测试），任何时刻整钮只有一套色系。
 *
 * 拖动范围：经 updateLogButton 建容器后走把手的 mousedown/mousemove，拖动与
 * 缩放桩取自共享 makeDragStub。v0.8.30 前拿初始位
 * （top 14 / right 310）当边界：向左、向上拖不过初始位，向下却能拖出屏幕。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadJvsHooks, makeFakeEl, makeContainer, makeDragStub } from './jvs-harness.mjs';

test('日志按钮：模式中的 HTML 字符按原文显示', () => {
  const body = makeContainer();
  const { hooks } = loadJvsHooks({
    document: {
      getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      createElement: () => makeFakeEl(),
      addEventListener() {},
      body,
    },
  });
  hooks.updateLogButton('测试模式<b>只读</b>');
  const button = body.children[0].children[0];
  assert.equal(button.children[0]?.textContent, '测试模式<b>只读</b>');
  assert.equal(button.children[0]?.style.marginRight, '6px');
});

test('日志按钮 operation：无容器 probe 返回 missing，apply 全路径创建容器不炸', () => {
  const body = makeContainer();
  const { hooks } = loadJvsHooks({
    document: {
      getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      createElement: () => makeFakeEl(),
      addEventListener() {},
      body,
    },
  });

  const probeResult = hooks.updateLogButtonOperation.probe();
  assert.equal(probeResult?.key, 'missing');

  // apply 走 updateLogButton 全路径：历史锁 updateLogButtonOperation 与其内部
  // 局部变量曾遮蔽全局 currentMode() 触发 TDZ（真机每 tick 报错、单测盲区）
  hooks.updateLogButtonOperation.apply(probeResult.payload);
  assert.equal(body.children.length, 1);
});

test('updateLogButton 走 ensureInjected：容器 data-mode 为身份键，同键复用、键变重建', () => {
  const body = makeContainer();
  const { hooks } = loadJvsHooks({
    document: {
      getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
      createElement: () => makeFakeEl(),
      addEventListener() {},
      body,
    },
  });

  hooks.updateLogButton('开发模式');
  assert.equal(body.children.length, 1);
  const first = body.children[0];
  assert.equal(first.getAttribute('data-mode'), '开发模式');

  hooks.updateLogButton('开发模式'); // 同键：复用既有容器
  assert.equal(body.children[0], first);

  hooks.updateLogButton(''); // 键变：旧容器摘除、原位重建
  assert.equal(body.children.length, 1);
  assert.notEqual(body.children[0], first);
  assert.equal(body.children[0].getAttribute('data-mode'), '');
  const button = body.children[0].children[0];
  assert.equal(button.textContent, '日志');
  assert.equal(button.children.length, 0, '无模式时不产生前缀');
});

/** 拖动环境：经 updateLogButton 建容器；拖动、缩放与日志栏 rect 桩取自共享 makeDragStub */
function makeDragEnv() {
  const drag = makeDragStub();
  const body = makeContainer();
  const { hooks } = loadJvsHooks({
    ...drag.windowListeners,
    document: {
      documentElement: drag.viewport,
      getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: (id) => body.children.find((child) => child.id === id) ?? null,
      createElement: () => makeFakeEl(),
      ...drag.documentListeners,
      body,
    },
  });
  hooks.updateLogButton('测试模式');
  const container = body.children[0];
  drag.layoutLogBar(container);
  return {
    container,
    viewport: drag.viewport,
    /** 在 (0, 0) 按下把手，再移动到 (clientX, clientY) */
    dragTo: (clientX, clientY) => drag.dragTo(container.children[1], clientX, clientY),
    /** 触发一次 window resize */
    resize: drag.resize,
  };
}

test('日志栏拖动：向左拖过初始位 310px 不再截停', () => {
  const { container, dragTo } = makeDragEnv();
  dragTo(-600, 0);
  assert.equal(container.style.right, 910 + 'px');
});

test('日志栏拖动：向上拖过初始位 14px 不再截停', () => {
  const { container, dragTo } = makeDragEnv();
  dragTo(0, -10);
  assert.equal(container.style.top, 4 + 'px');
});

test('日志栏拖动：向下拖出视口时停在视口底，按钮整体可见', () => {
  const { container, dragTo } = makeDragEnv();
  dragTo(0, 5000);
  assert.equal(container.style.top, 1046 + 'px');
});

test('日志栏拖动：向右拖出视口时贴右缘', () => {
  const { container, dragTo } = makeDragEnv();
  dragTo(5000, 0);
  assert.equal(container.style.right, 0 + 'px');
});

test('日志栏拖动：向左拖出视口时贴左缘', () => {
  const { container, dragTo } = makeDragEnv();
  dragTo(-5000, 0);
  assert.equal(container.style.right, 1824 + 'px');
});

test('日志栏拖动：已贴顶贴右（内联值为 0）再拖，起点取实际位置不跳回默认位', () => {
  const { container, dragTo } = makeDragEnv();
  container.style.top = 0 + 'px';
  container.style.right = 0 + 'px';
  dragTo(-5, 5);
  assert.equal(container.style.top, 5 + 'px');
  assert.equal(container.style.right, 5 + 'px');
});

test('日志栏：窗口变窄后越界的日志栏被拉回视口', () => {
  const { container, dragTo, viewport, resize } = makeDragEnv();
  dragTo(-5000, 0); // 贴左：right = 1920 − 96 = 1824
  viewport.clientWidth = 1200;
  resize();
  assert.equal(container.style.right, 1104 + 'px'); // 1200 − 96
  assert.equal(container.style.top, 14 + 'px');
});

test('日志栏：窗口缩放时界内的位置保持不动，不重置到初始位', () => {
  const { container, dragTo, resize } = makeDragEnv();
  dragTo(-490, 186); // 拖到 top 200 / right 800
  resize();
  assert.equal(container.style.top, 200 + 'px');
  assert.equal(container.style.right, 800 + 'px');
});

test('日志栏不换行：在视口外时尺寸不塌缩，缩放拉回按原宽贴边', () => {
  // fixed 元素的可用宽度 = 视口宽 − right：日志栏被挤到视口外时「日志」折成两行
  // （真实浏览器 87×36 → 74×54），拉回按折行宽算边界后可用宽度仍只有 74，恢复不了
  const { container } = makeDragEnv();
  assert.equal(container.style.whiteSpace, 'nowrap');
});
