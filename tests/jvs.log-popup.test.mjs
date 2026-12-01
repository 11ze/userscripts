'use strict';

/**
 * 日志弹窗测试
 *
 * 从 showLogPopup 观察表格文字、行顺序、打开目标与弹出位置，不依赖 HTML
 * 序列化。名称特殊字符的原生 DOM 解析回归另见 jvs.browser.html。document
 * 外点监听器必须注册/摘除成对——toggle 关闭（再点日志按钮）曾只删弹窗
 * 元素不摘监听器，每次泄漏一个，多活到下一次任意点击才自摘。
 *
 * 弹出位置：日志栏可拖到视口任意位置（v0.8.31），弹窗须跟着避让——下方
 * 放不下翻到上方，两侧都紧就按剩余空间收高，左右不出视口。桩只仿布局：
 * 拖动与缩放走共享 makeDragStub；弹窗高收高后量到的是被压过的高度。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadJvsHooks, makeFakeEl, makeContainer, makeDragStub } from './jvs-harness.mjs';

const POPUP_ID = '11ze-jvs-log-popup';
const LOG_BAR_ID = 'ze-jvs-log-container';

/** 弹窗 680×800 */
const POPUP_SIZE = { width: 680, height: 800 };

function makeLogEntry(overrides = {}) {
  const id = overrides.id ?? '1';
  return {
    time: new Date('2026-09-17T10:30:00').getTime(),
    tabType: '逻辑设计',
    appName: '示例应用',
    jvsAppId: 'app-1',
    designName: '订单流程',
    id,
    url: `https://jvs.example.com/design?id=${id}`,
    type: '打开',
    ...overrides,
  };
}

/** 记录型 document 桩：弹窗与日志栏按 id 入册、click 监听器进出可数；拖动与缩放走共享 makeDragStub */
function makeLogPopupEnv({ logs = [], appModeMap = {} } = {}) {
  const byId = new Map();
  const clickHandlers = new Set();
  const drag = makeDragStub();

  const body = makeContainer();
  const appendChild = body.appendChild.bind(body);
  body.appendChild = (node) => {
    appendChild(node);
    if (node.id) byId.set(node.id, node);
    if (node.id === LOG_BAR_ID) drag.layoutLogBar(node);
    if (node.id === POPUP_ID) {
      node.offsetWidth = POPUP_SIZE.width;
      // 仿布局：实际高度不超过内联 max-height（收高后再量，量到的是被压过的高度）
      Object.defineProperty(node, 'offsetHeight', {
        get: () => Math.min(POPUP_SIZE.height, parseFloat(node.style.maxHeight) || Infinity),
      });
    }
  };
  const opened = [];
  const { hooks, store } = loadJvsHooks({
    open: (url, target) => opened.push({ url, target }),
    ...drag.windowListeners,
    document: {
      documentElement: drag.viewport,
      getElementsByTagName: () => [{ href: 'data:text/css,/*jvs-ui*/' }],
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => {
        const el = makeFakeEl();
        el.tagName = tag;
        const remove = el.remove.bind(el);
        el.remove = () => {
          byId.delete(el.id);
          remove();
        };
        el.contains = (target) => target === el || el.children.some((child) => child.contains(target));
        el.closest = () => null;
        return el;
      },
      addEventListener(type, handler) {
        if (type === 'click') clickHandlers.add(handler);
        drag.documentListeners.addEventListener(type, handler);
      },
      removeEventListener(type, handler) {
        if (type === 'click') clickHandlers.delete(handler);
        drag.documentListeners.removeEventListener(type, handler);
      },
      body,
    },
  });
  store.set('__11ze_JVS_LOG_LOGS_', JSON.stringify(logs));
  store.set('__11ze_JVS_APP_MODE_MAP__', JSON.stringify(appModeMap));
  return {
    hooks, byId, clickHandlers, opened, viewport: drag.viewport,
    click(target) {
      for (const handler of [...clickHandlers]) handler({ target });
    },
    /** 按住日志栏把手从 (0, 0) 拖到 (clientX, clientY)；须先 updateLogButton 建出日志栏 */
    dragTo(clientX, clientY) {
      drag.dragTo(byId.get(LOG_BAR_ID).children[1], clientX, clientY);
    },
    /** 触发一次 window resize */
    resize: drag.resize,
  };
}

test('日志弹窗：toggle 关闭时同步摘除 document 外点监听器', () => {
  const { hooks, byId, clickHandlers } = makeLogPopupEnv();

  hooks.showLogPopup();
  assert.ok(byId.has(POPUP_ID));
  assert.equal(clickHandlers.size, 1);

  hooks.showLogPopup();
  assert.ok(!byId.has(POPUP_ID));
  assert.equal(clickHandlers.size, 0);
});

test('日志弹窗：外点关闭删弹窗并自摘监听器', () => {
  const { hooks, byId, clickHandlers } = makeLogPopupEnv();

  hooks.showLogPopup();
  const handler = [...clickHandlers][0];
  handler({ target: { closest: () => null } });

  assert.ok(!byId.has(POPUP_ID));
  assert.equal(clickHandlers.size, 0);
});

test('日志弹窗：点击表格内部保持打开，随后点外部才关闭并摘除监听器', () => {
  const { hooks, byId, clickHandlers, click } = makeLogPopupEnv();

  hooks.showLogPopup();
  const popup = byId.get(POPUP_ID);
  click(popup.children[0]);
  assert.equal(byId.get(POPUP_ID), popup);
  assert.equal(clickHandlers.size, 1);

  click({ closest: () => null });
  assert.ok(!byId.has(POPUP_ID));
  assert.equal(clickHandlers.size, 0);
});

function openTable(options) {
  const env = makeLogPopupEnv(options);
  env.hooks.showLogPopup();
  const table = env.byId.get(POPUP_ID).children[0];
  return { ...env, header: table.children[0].children[0].children, rows: table.children[1].children };
}

test('日志表格：无模式目录时不产出模式列', () => {
  const { header, rows } = openTable({ logs: [makeLogEntry()] });
  assert.deepEqual(header.map((cell) => cell.textContent.trim()), ['时间', '应用', '类型', '名称']);
  assert.equal(rows[0].children.length, 4);
});

test('日志表格：模式列取目录色值并去掉「模式」二字', () => {
  const { header, rows } = openTable({
    logs: [makeLogEntry()], appModeMap: { 'app-1': '测试模式' },
  });
  assert.equal(header[1].textContent.trim(), '模式');
  assert.equal(rows[0].children[1].textContent.trim(), '测试');
  assert.equal(rows[0].children[1].style.color, 'green');
});

test('日志表格：跳过保存类日志且倒序输出', () => {
  const { rows } = openTable({ logs: [
    makeLogEntry({ id: '1', designName: '第一条' }),
    makeLogEntry({ id: '2', type: '保存', designName: '不该出现' }),
    makeLogEntry({ id: '3', designName: '第三条' }),
  ] });
  assert.deepEqual(rows.map((row) => row.children.at(-1).textContent.trim()), ['第三条', '第一条']);
});

test('日志表格：应用名超 16 字截断加省略号', () => {
  const { rows } = openTable({ logs: [makeLogEntry({ appName: '一二三四五六七八九十一二三四五六七' })] });
  assert.equal(rows[0].children[1].textContent.trim(), '一二三四五六七八九十一二三四五六…');
});

test('日志表格：未知类型回退红色未知', () => {
  const { rows } = openTable({ logs: [makeLogEntry({ tabType: '不存在' })] });
  assert.equal(rows[0].children[2].textContent.trim(), '未知');
  assert.equal(rows[0].children[2].style.color, 'red');
});

test('日志表格：名称、应用和模式中的 HTML 字符按原文显示', () => {
  const { rows } = openTable({
    logs: [makeLogEntry({ designName: '订单<b>紧急</b> & "复核"', appName: '研发 <i>内</i>' })],
    appModeMap: { 'app-1': '测试模式 <b>&</b>' },
  });
  const cells = rows[0].children;
  assert.equal(cells[1].textContent.trim(), '测试 <b>&</b>');
  assert.equal(cells[2].textContent.trim(), '研发 <i>内</i>');
  assert.equal(cells[4].textContent.trim(), '订单<b>紧急</b> & "复核"');
  assert.equal(cells[4].children.length, 0);
});

test('日志表格：每行左键和中键都打开原始目标，右键不打开', () => {
  const targetUrl = 'https://jvs.example.com/design?id=1&name="quoted"#part';
  const { rows, opened } = openTable({ logs: [
    makeLogEntry({ id: '1', url: targetUrl }),
    makeLogEntry({ id: '2', url: 'https://jvs.example.com/design?id=2' }),
  ] });
  const first = rows[0].children.at(-1);
  const second = rows[1].children.at(-1);
  first.listeners.click();
  second.listeners.click();
  second.listeners.auxclick({ button: 1 });
  second.listeners.auxclick({ button: 2 });
  assert.deepEqual(opened, [
    { url: 'https://jvs.example.com/design?id=2', target: '_blank' },
    { url: targetUrl, target: '_blank' },
    { url: targetUrl, target: '_blank' },
  ]);
});

test('日志弹窗位置：日志栏在初始位时开在按钮下方', () => {
  const { hooks, byId } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  hooks.showLogPopup();
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.top, 54 + 'px'); // 14（栏顶）+ 34（栏高）+ 6（间距）
  assert.equal(popup.style.right, 310 + 'px');
});

test('日志弹窗位置：日志栏贴底时翻到按钮上方', () => {
  const { hooks, byId, dragTo } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  dragTo(0, 5000); // 日志栏贴底：top = 1080 − 34 = 1046
  hooks.showLogPopup();
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.top, '');
  assert.equal(popup.style.bottom, 40 + 'px'); // 1080 − 1046（栏顶）+ 6（间距）
});

test('日志弹窗位置：日志栏贴左时弹窗不出左缘', () => {
  const { hooks, byId, dragTo } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  dragTo(-5000, 0); // 日志栏贴左：right = 1920 − 96 = 1824
  hooks.showLogPopup();
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.right, 1240 + 'px'); // 1920 − 680（弹窗宽）
});

test('日志弹窗位置：翻到上方仍放不下时收高到上方剩余空间', () => {
  const { hooks, byId } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  byId.get(LOG_BAR_ID).style.top = 600 + 'px'; // 下方剩 440、上方剩 594，弹窗高 800
  hooks.showLogPopup();
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.top, '');
  assert.equal(popup.style.bottom, 486 + 'px'); // 1080 − 600（栏顶）+ 6（间距）
  assert.equal(popup.style.maxHeight, 594 + 'px'); // 600 − 6（间距）
});

test('日志弹窗位置：下方更宽裕但放不下时留在下方并收高', () => {
  const { hooks, byId } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  byId.get(LOG_BAR_ID).style.top = 500 + 'px'; // 下方剩 540、上方剩 494，弹窗高 800
  hooks.showLogPopup();
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.top, 540 + 'px'); // 500 + 34（栏高）+ 6（间距）
  assert.equal(popup.style.bottom, '');
  assert.equal(popup.style.maxHeight, 540 + 'px');
});

test('日志弹窗位置：日志栏贴顶贴右（内联值为 0）时弹窗对齐日志栏，不偏到初始位', () => {
  const { hooks, byId } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  byId.get(LOG_BAR_ID).style.top = 0 + 'px';
  byId.get(LOG_BAR_ID).style.right = 0 + 'px';
  hooks.showLogPopup();
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.top, 40 + 'px'); // 0 + 34（栏高）+ 6（间距）
  assert.equal(popup.style.right, 0 + 'px');
});

test('日志弹窗位置：拖动中跟随日志栏，拖到底后翻到上方', () => {
  const { hooks, byId, dragTo } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  hooks.showLogPopup();
  assert.equal(byId.get(POPUP_ID).style.top, 54 + 'px');
  dragTo(0, 5000);
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.top, '');
  assert.equal(popup.style.bottom, 40 + 'px');
});

test('日志弹窗位置：拖动中按新位置的剩余空间重新收高，宽裕处恢复高度', () => {
  const { hooks, byId, dragTo } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  byId.get(LOG_BAR_ID).style.top = 500 + 'px';
  hooks.showLogPopup();
  assert.equal(byId.get(POPUP_ID).style.maxHeight, 540 + 'px');

  dragTo(0, -160); // 日志栏上移到 340：下方剩 700，上方剩 334
  assert.equal(byId.get(POPUP_ID).style.maxHeight, 700 + 'px');

  dragTo(0, -1000); // 贴顶：下方剩 1020，弹窗 800 高放得下
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.maxHeight, '');
  assert.equal(popup.style.top, 40 + 'px');
});

test('日志弹窗位置：窗口变矮后开着的弹窗跟着收高，不出屏', () => {
  const { hooks, byId, viewport, resize } = makeLogPopupEnv();
  hooks.updateLogButton('测试模式');
  hooks.showLogPopup();
  assert.equal(byId.get(POPUP_ID).style.maxHeight, '');

  viewport.clientWidth = 1200;
  viewport.clientHeight = 600;
  resize();
  const popup = byId.get(POPUP_ID);
  assert.equal(popup.style.top, 54 + 'px'); // 日志栏在界内不动
  assert.equal(popup.style.maxHeight, 546 + 'px'); // 600 − 54（弹窗顶）
});
