'use strict';

/**
 * bilibili.user.js 直播页测试
 *
 * 覆盖直播标题注入、主播简介、抽奖弹窗 iframe 与直播页样式隐藏规则。
 *
 * 通过 vm 桩环境执行 bilibili.user.js 全文（location 指向 live.bilibili.com
 * 以进入直播分支），从 window.__BILIBILI_TEST__ 条件钩子取出 IIFE 内部
 * 函数（浏览器中该钩子永不激活）。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/bilibili.user.js');
const source = fs.readFileSync(sourcePath, 'utf8');

function loadScriptHooks({ href = 'https://live.bilibili.com/123', onReady } = {}) {
  const intervals = [];
  const errors = [];
  const warns = [];
  const styles = [];
  const styleNodes = [];
  const observers = [];
  const windowListeners = {};
  const navListeners = {};
  const docListeners = {};
  const body = makeEl();
  const head = makeEl();
  const titleEl = makeEl('title');
  head.append(titleEl);
  const pathname = href.replace(/^https?:\/\/[^/?#]+/, '').split(/[?#]/)[0] || '/';

  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.observed = [];
      this.disconnected = false;
      this.takeRecordsCalls = 0;
      observers.push(this);
    }
    observe(target, options) {
      this.observed.push({ target, options });
    }
    disconnect() {
      this.disconnected = true;
      this.observed = [];
    }
    takeRecords() {
      this.takeRecordsCalls++;
      return [];
    }
  }

  const sandbox = {
    console: {
      log() {},
      error: (...args) => errors.push(args),
      warn: (...args) => warns.push(args),
    },
    setInterval: (fn, ms) => intervals.push({ fn, ms }),
    clearInterval() {},
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout() {},
    queueMicrotask: (fn) => fn(),
    MutationObserver: FakeMutationObserver,
    addEventListener: (type, fn) => { (windowListeners[type] ??= []).push(fn); },
    navigation: {
      addEventListener: (type, fn) => { (navListeners[type] ??= []).push(fn); },
    },
    GM_addStyle: (css) => {
      styles.push(css);
      const node = { css, removed: false, remove() { this.removed = true; } };
      styleNodes.push(node);
      return node;
    },
    location: { href, pathname },
    document: {
      body,
      head,
      hidden: false,
      title: '',
      querySelector: (selector) => {
        if (selector === 'title') return titleEl;
        return body.querySelector(selector);
      },
      querySelectorAll: () => [],
      createElement: () => makeEl(),
      addEventListener: (type, fn) => { (docListeners[type] ??= []).push(fn); },
    },
    __BILIBILI_TEST__: {},
  };
  sandbox.window = sandbox;
  if (onReady) onReady(sandbox);

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'bilibili.user.js' });

  return {
    hooks: sandbox.__BILIBILI_TEST__.hooks,
    sandbox,
    styles,
    styleNodes,
    warns,
    intervals,
    observers,
    windowListeners,
    navListeners,
    docListeners,
    titleEl,
    errors,
    tick() {
      assert.equal(intervals.length, 0, '不应启动 setInterval 轮询');
      for (const obs of [...observers]) {
        if (!obs.disconnected) obs.cb();
      }
      assert.deepEqual(errors, []);
    },
  };
}

test('测试钩子暴露 extractLiveTitle / injectLiveTitle', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(typeof hooks.extractLiveTitle, 'function');
  assert.equal(typeof hooks.injectLiveTitle, 'function');
});

test('测试钩子不再暴露福袋弹窗处理', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(hooks.styleLotteryFrame, undefined);
});

test('extractLiveTitle：剥站点后缀，再按最后一个「 - 」去主播名', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(
    hooks.extractLiveTitle('星秀直播间 - 主播小A - 哔哩哔哩直播，二次元弹幕直播平台'),
    '星秀直播间',
  );
});

test('extractLiveTitle：标题本身含「 - 」也安全（只去最后一段主播名）', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(
    hooks.extractLiveTitle('深夜 - 聊天电台 - 主播小A - 哔哩哔哩直播，高颜值在线直播'),
    '深夜 - 聊天电台',
  );
});

test('extractLiveTitle：无「 - 」无后缀 → 原样返回', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(hooks.extractLiveTitle('纯标题直播间'), '纯标题直播间');
});

test('extractLiveTitle：剥完只剩空 → 返回空字符串', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(hooks.extractLiveTitle(' - 哔哩哔哩直播'), '');
});

test('extractLiveTitle：无空格的连字符不当成分隔符', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(hooks.extractLiveTitle('直播间-主播 - 哔哩哔哩直播'), '直播间-主播');
});

/** 最小 DOM 树：支持 #id、.class 和后代选择器；其余形态报错。 */
function makeEl(className = '', id = '') {
  const el = {
    className,
    id,
    children: [],
    attrs: {},
    prepend(child) {
      el.children.unshift(child);
    },
    append(...nodes) {
      el.children.push(...nodes);
    },
    appendChild(child) {
      el.children.push(child);
      return child;
    },
    setAttribute(name, value) {
      el.attrs[name] = String(value);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null;
    },
    classList: {
      add(token) {
        const parts = el.className.split(/\s+/).filter(Boolean);
        if (!parts.includes(token)) {
          parts.push(token);
          el.className = parts.join(' ');
        }
      },
      contains(token) {
        return el.className.split(/\s+/).includes(token);
      },
    },
    querySelector(selector) {
      const parts = selector.split(/\s+/);
      if (!parts.every((part) => /^[.#][\w-]+$/.test(part))) {
        throw new Error(`不支持的选择器：${selector}`);
      }
      for (const child of this.children) {
        const matched = parts[0][0] === '#'
          ? child.id === parts[0].slice(1)
          : child.className.split(/\s+/).includes(parts[0].slice(1));
        if (matched) {
          if (parts.length === 1) return child;
          const found = child.querySelector(parts.slice(1).join(' '));
          if (found) return found;
        }
        const found = child.querySelector(selector);
        if (found) return found;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector !== '*') {
        throw new Error(`不支持的选择器：${selector}`);
      }
      const found = [];
      const visit = (node) => {
        for (const child of node.children) {
          found.push(child);
          visit(child);
        }
      };
      visit(el);
      return found;
    },
  };
  // 真实 DOM 里给 textContent 赋值会清空子节点；桩照此行为，避免重渲染后旧节点残留
  let ownText = '';
  Object.defineProperty(el, 'textContent', {
    configurable: true,
    get: () => ownText,
    set(value) {
      ownText = String(value);
      el.children.length = 0;
    },
  });
  return el;
}

function makeSection() {
  const section = makeEl('header-center');
  section.prepends = section.children;
  return section;
}

function mountSection(sandbox, section) {
  const header = makeEl('', 'head-info-vm');
  header.children.push(section);
  sandbox.document.body.children.splice(0, sandbox.document.body.children.length, header);
}

/** 接好注入链路的 DOM 桩，createdCount 返回 createElement 调用次数 */
function setupDom({ title }) {
  const { hooks, sandbox } = loadScriptHooks();
  let created = 0;
  const section = makeSection();
  sandbox.document.title = title;
  mountSection(sandbox, section);
  sandbox.document.createElement = () => {
    created += 1;
    return makeEl();
  };
  return { hooks, sandbox, section, createdCount: () => created };
}

test('injectLiveTitle：解析纯标题并注入 head-info 中栏', () => {
  const { hooks, section, createdCount } = setupDom({
    title: '星秀直播间 - 主播小A - 哔哩哔哩直播，二次元弹幕直播平台',
  });
  hooks.injectLiveTitle();
  assert.equal(createdCount(), 1);
  assert.equal(section.prepends.length, 1);
  assert.equal(section.prepends[0].className, 'bili-11ze-live-title');
  assert.equal(section.prepends[0].textContent, '星秀直播间');
});

test('injectLiveTitle：title 未变 → 不重复创建标题节点', () => {
  const { hooks, section, createdCount } = setupDom({
    title: '星秀直播间 - 主播小A - 哔哩哔哩直播，二次元弹幕直播平台',
  });
  hooks.injectLiveTitle();
  hooks.injectLiveTitle();
  assert.equal(createdCount(), 1);
  assert.equal(section.prepends.length, 1);
});

test('直播标题轮询：容器重建且 title 未变 → 在新容器补注入', () => {
  const { sandbox, tick } = loadScriptHooks();
  sandbox.document.title = '星秀直播间 - 主播小A - 哔哩哔哩直播';
  let section = makeSection();
  mountSection(sandbox, section);
  tick();
  assert.equal(section.prepends[0].textContent, '星秀直播间');

  section = makeSection();
  mountSection(sandbox, section);
  tick();
  assert.equal(section.prepends.length, 1);
  assert.equal(section.prepends[0].textContent, '星秀直播间');
});

test('injectLiveTitle：标题节点删除后补建，标题变化时更新现有节点，未变时不重写文本', () => {
  const { hooks, sandbox, section } = setupDom({ title: '星秀直播间 - 主播小A - 哔哩哔哩直播' });
  hooks.injectLiveTitle();
  section.prepends.length = 0;
  hooks.injectLiveTitle();
  assert.equal(section.prepends.length, 1);
  const titleEl = section.prepends[0];
  assert.equal(titleEl.textContent, '星秀直播间');

  let text = titleEl.textContent;
  let writes = 0;
  Object.defineProperty(titleEl, 'textContent', {
    get: () => text,
    set(value) {
      writes++;
      text = value;
    },
  });
  hooks.injectLiveTitle();
  assert.equal(writes, 0);
  sandbox.document.title = '新直播标题 - 主播小A - 哔哩哔哩直播';
  hooks.injectLiveTitle();
  assert.equal(section.prepends.length, 1);
  assert.equal(section.prepends[0], titleEl);
  assert.equal(text, '新直播标题');
  assert.equal(writes, 1);
});

test('injectLiveTitle：中栏缺席不记录，挂载后同 title 补注入', () => {
  const { hooks, sandbox } = loadScriptHooks();
  sandbox.document.title = '星秀直播间 - 主播小A - 哔哩哔哩直播，二次元弹幕直播平台';
  hooks.injectLiveTitle();

  const section = makeSection();
  mountSection(sandbox, section);
  hooks.injectLiveTitle();
  assert.equal(section.prepends.length, 1);
  assert.equal(section.prepends[0].textContent, '星秀直播间');
});

test('injectLiveTitle：标题剥完为空 → 不注入', () => {
  const { hooks, section, createdCount } = setupDom({ title: ' - 哔哩哔哩直播' });
  hooks.injectLiveTitle();
  assert.equal(createdCount(), 0);
  assert.equal(section.prepends.length, 0);
});

test('injectLiveTitle：注入的标题带原生 title 属性，标题变化时同步', () => {
  const { hooks, sandbox, section } = setupDom({ title: '星秀直播间 - 主播小A - 哔哩哔哩直播' });
  hooks.injectLiveTitle();
  assert.equal(section.prepends[0].title, '星秀直播间');
  sandbox.document.title = '新直播标题 - 主播小A - 哔哩哔哩直播';
  hooks.injectLiveTitle();
  assert.equal(section.prepends[0].title, '新直播标题');
});

test('直播页样式：隐藏 head-info 中栏模块与右侧更多，保留注入的标题和福袋入口', () => {
  const { styles } = loadScriptHooks();
  const css = styles.join('\n');
  assert.match(
    css,
    /#head-info-vm \.header-center > :not\(\.bili-11ze-live-title\):not\(\.anchor-lottery-center-entry\)\s*\{\s*display: none !important;/,
  );
  assert.match(css, /#head-info-vm \.header-right\s*\{\s*display: none !important;/);
});

test('直播页样式：隐藏右侧栏的实验室与关注（推荐）入口', () => {
  const { styles } = loadScriptHooks();
  const css = styles.join('\n');
  assert.match(css, /#sidebar-vm \.side-bar-btn\[data-upgrade-intro="Laboratory"\]/);
  assert.match(css, /#sidebar-vm \.side-bar-btn\[data-upgrade-intro="Follow"\]/);
  assert.match(
    css,
    /\[data-upgrade-intro="Laboratory"\],\s*#sidebar-vm \.side-bar-btn\[data-upgrade-intro="Follow"\]\s*\{[^}]*display: none !important;/,
  );
});

test('直播页样式：按钮隐藏后侧栏空容器不拦截点击，按钮仍可点', () => {
  const { styles } = loadScriptHooks();
  const css = styles.join('\n');
  assert.match(css, /#sidebar-vm \.side-bar-cntr\s*\{[^}]*pointer-events: none;/);
  assert.match(css, /#sidebar-vm \.side-bar-btn\s*\{[^}]*pointer-events: auto;/);
});

test('直播页样式：顶部导航只留 logo，分类/首页/直播/更多全部隐藏', () => {
  const { styles } = loadScriptHooks({ href: 'https://live.bilibili.com/blanc/440006' });
  const css = styles.join('\n');
  assert.match(
    css,
    /#main-ctnr \.nav-items-ctnr,\s*#main-ctnr \.entry-title,\s*#main-ctnr \.showmore-link\s*\{[^}]*display: none !important;/,
  );
});

test('直播页样式：顶部导航精简只在直播间路径生效，直播首页与分区页保留原导航', () => {
  const navRule = /#main-ctnr \.nav-items-ctnr/;
  assert.match(loadScriptHooks({ href: 'https://live.bilibili.com/440006' }).styles.join('\n'), navRule);
  assert.match(loadScriptHooks({ href: 'https://live.bilibili.com/blanc/440006' }).styles.join('\n'), navRule);
  assert.doesNotMatch(loadScriptHooks({ href: 'https://live.bilibili.com/' }).styles.join('\n'), navRule);
  assert.doesNotMatch(
    loadScriptHooks({ href: 'https://live.bilibili.com/p/eden/area-tags?parentAreaId=2&areaId=0' }).styles.join('\n'),
    navRule,
  );
});

/** 挂一张直播间信息卡：主播简介数据直接塞进 Vue 桩的 store */
function mountPanel(sandbox, anchor, options = {}) {
  const panel = makeEl('room-detail-box');
  const container = makeEl('room-info-cntr');
  const content = makeEl('content-wrapper');
  content.append(makeEl('announce-cntr'));
  container.append(content);
  panel.append(container);
  if (!options.noStore) {
    panel.__vue__ = { $store: { state: { baseInfoAnchor: anchor } } };
  }
  sandbox.document.body.append(panel);
  return { panel, container, content };
}

test('buildIntroData：标签去空白、简介剥标签并保留段落换行', () => {
  const { hooks } = loadScriptHooks();
  const data = hooks.buildIntroData({
    tags: [' 单机游戏 ', '闲聊', ''],
    description: '<p>喜欢游戏</p><p>每天晚 7 点准时播</p>',
  });
  assert.deepEqual(data.tags, ['单机游戏', '闲聊']);
  assert.equal(data.text, '喜欢游戏\n每天晚 7 点准时播');
});

test('buildIntroData：没写简介 → 空态文案', () => {
  const { hooks } = loadScriptHooks();
  assert.equal(hooks.buildIntroData({ tags: [] }).text, '主播还没有简介内容哦~');
  assert.equal(hooks.buildIntroData({}).text, '主播还没有简介内容哦~');
  assert.equal(hooks.buildIntroData(undefined).tags.length, 0);
});

test('injectRoomIntro：插入简介块（标题 + 标签 + 正文）并给卡片打就绪类', () => {
  const { hooks, sandbox } = loadScriptHooks();
  const { panel, container, content } = mountPanel(sandbox, {
    tags: ['单机游戏', '闲聊'],
    description: '<p>喜欢游戏</p><p>每天晚 7 点播</p>',
  });
  hooks.injectRoomIntro();

  assert.equal(content.querySelector('.bili-11ze-room-announce-title').textContent, '主播公告');
  const box = container.querySelector('.bili-11ze-room-intro');
  assert.equal(box.children.length, 3);
  assert.equal(box.children[0].textContent, '主播简介');
  assert.deepEqual(box.children[1].children.map((tag) => tag.textContent), ['单机游戏', '闲聊']);
  assert.equal(box.children[2].textContent, '喜欢游戏\n每天晚 7 点播');
  assert.ok(panel.classList.contains('bili-11ze-room-detail-ready'));
});

test('injectRoomIntro：没标签时只渲染标题和正文', () => {
  const { hooks, sandbox } = loadScriptHooks();
  mountPanel(sandbox, { tags: [], description: '<p>只有简介</p>' });
  hooks.injectRoomIntro();
  const box = sandbox.document.body.querySelector('.bili-11ze-room-intro');
  assert.equal(box.children.length, 2);
  assert.equal(box.children[1].textContent, '只有简介');
});

test('injectRoomIntro：数据未变不重复建块', () => {
  const { hooks, sandbox } = loadScriptHooks();
  const { container, content } = mountPanel(sandbox, { tags: ['单机游戏'], description: '<p>简介</p>' });
  hooks.injectRoomIntro();
  const box = container.querySelector('.bili-11ze-room-intro');
  const writes = box.children.length;
  hooks.injectRoomIntro();
  assert.equal(container.querySelector('.bili-11ze-room-intro'), box);
  assert.equal(box.children.length, writes);
  assert.equal(content.children.filter((child) => child.className.split(/\s+/).includes('bili-11ze-room-announce-title')).length, 1);
});

test('injectRoomIntro：取不到 store → 不插入简介块也不打就绪类', () => {
  const { hooks, sandbox } = loadScriptHooks();
  const { panel, container } = mountPanel(sandbox, undefined, { noStore: true });
  hooks.injectRoomIntro();
  assert.equal(container.querySelector('.bili-11ze-room-intro'), null);
  assert.equal(panel.classList.contains('bili-11ze-room-detail-ready'), false);
});

test('injectRoomIntro：卡片缺席时不报错', () => {
  const { hooks, tick } = loadScriptHooks();
  tick();
  hooks.injectRoomIntro();
});

test('直播页样式：信息卡就绪后隐藏标签栏并取消固定高度', () => {
  const { styles } = loadScriptHooks();
  const css = styles.join('\n');
  assert.match(css, /\.bili-11ze-room-detail-ready \.room-info-cntr \.tabs-ctnr\s*\{\s*display: none !important;/);
  assert.match(css, /\.bili-11ze-room-detail-ready \.room-info-cntr\s*\{\s*height: auto !important;/);
});

test('injectRoomIntro：房间数据未到（空对象）→ 不插入也不打就绪类', () => {
  const { hooks, sandbox } = loadScriptHooks();
  const { panel, container } = mountPanel(sandbox, {});
  hooks.injectRoomIntro();
  assert.equal(container.querySelector('.bili-11ze-room-intro'), null);
  assert.equal(panel.classList.contains('bili-11ze-room-detail-ready'), false);
});

test('injectRoomIntro：panel 上没有 __vue__ 时，从后代组件的 store 兜底注入', () => {
  const { hooks, sandbox } = loadScriptHooks();
  const { panel, container } = mountPanel(sandbox, undefined, { noStore: true });
  panel.__vue__ = undefined;
  // 站点改版后组件实例挂到卡片内的子元素上，$store 通过 $root 可达
  container.__vue__ = {
    $root: { $store: { state: { baseInfoAnchor: { tags: ['单机游戏'], description: '<p>简介</p>' } } } },
  };

  hooks.injectRoomIntro();

  const box = container.querySelector('.bili-11ze-room-intro');
  assert.ok(box, '兜底拿到 store 后应照常注入');
  assert.equal(container.querySelector('.bili-11ze-room-intro-text').textContent, '简介');
  assert.ok(panel.classList.contains('bili-11ze-room-detail-ready'));
});

test('injectRoomIntro：完全取不到 store → 只警告一次，不插入简介块', () => {
  const { hooks, sandbox, warns } = loadScriptHooks();
  const { container } = mountPanel(sandbox, undefined, { noStore: true });

  hooks.injectRoomIntro();
  hooks.injectRoomIntro();

  assert.equal(container.querySelector('.bili-11ze-room-intro'), null);
  assert.equal(warns.length, 1, '轮询每 200ms 一次，警告只该出现一次');
  assert.match(String(warns[0][0]), /store/);
});

test('injectRoomIntro：兜底拿到的 store 会缓存，卡片内部节点重建后仍能更新', () => {
  const { hooks, sandbox } = loadScriptHooks();
  const { container } = mountPanel(sandbox, undefined, { noStore: true });
  const store = { state: { baseInfoAnchor: { tags: [], description: '<p>旧简介</p>' } } };
  container.__vue__ = { $root: { $store: store } };

  hooks.injectRoomIntro();
  assert.equal(container.querySelector('.bili-11ze-room-intro-text').textContent, '旧简介');

  // 站点重建信息卡内部节点：DOM 上的组件实例没了，数据仍从缓存的 store 读到
  container.__vue__ = undefined;
  store.state.baseInfoAnchor = { tags: [], description: '<p>新简介</p>' };
  hooks.injectRoomIntro();
  assert.equal(container.querySelector('.bili-11ze-room-intro-text').textContent, '新简介');
});

test('直播间稳态后断开 body 观察器，弹幕刷屏零唤醒且 zero setInterval', () => {
  const { sandbox, intervals, observers, windowListeners } = loadScriptHooks({
    onReady(sb) {
      const header = makeEl('', 'head-info-vm');
      header.isConnected = true;
      const center = makeEl('header-center');
      center.isConnected = true;
      header.append(center);
      sb.document.title = '测试直播间 - 主播 - 哔哩哔哩直播';

      const panel = makeEl('room-detail-box');
      panel.isConnected = true;
      const container = makeEl('room-info-cntr');
      const content = makeEl('content-wrapper');
      container.append(content);
      panel.append(container);
      let unwatchCalled = false;
      sb.__unwatchCalled = () => unwatchCalled;
      panel.__vue__ = {
        $store: {
          state: { baseInfoAnchor: { tags: ['游戏'], description: '<p>稳态简介</p>' } },
          watch() {
            return () => { unwatchCalled = true; };
          },
        },
      };
      sb.document.body.append(header, panel);
    },
  });

  assert.equal(intervals.length, 0, '不得创建 setInterval');
  const activeBodyObservers = observers.filter(
    (obs) => !obs.disconnected && obs.observed.some((item) => item.target === sandbox.document.body && item.options?.subtree === true),
  );
  assert.equal(activeBodyObservers.length, 0, '稳态后必须断开对 body 的 subtree 观察');

  const origQuery = sandbox.document.querySelector;
  let queryCalls = 0;
  sandbox.document.querySelector = (...args) => {
    queryCalls++;
    return origQuery(...args);
  };
  for (const obs of observers) {
    if (!obs.disconnected && obs.observed.some((item) => item.target === sandbox.document.body)) {
      obs.cb([{ target: makeEl('chat-item'), type: 'childList' }]);
    }
  }
  assert.equal(queryCalls, 0, '弹幕区追加节点不得唤醒全量扫描');

  windowListeners.beforeunload[0]();
  assert.equal(sandbox.__unwatchCalled(), true, 'beforeunload 应退订 Vuex watch');
  assert.ok(observers.every((obs) => obs.disconnected), 'beforeunload 应断开全部观察器');
});

test('injectRoomIntro：anchor 未变时跳过重复 stripHtml / JSON.stringify', () => {
  const { hooks, sandbox } = loadScriptHooks();
  const anchor = { tags: ['单机游戏'], description: '<p>简介</p>' };
  mountPanel(sandbox, anchor);
  let descReads = 0;
  let desc = '<p>简介</p>';
  Object.defineProperty(anchor, 'description', {
    get() { descReads++; return desc; },
  });
  hooks.injectRoomIntro();
  const firstReads = descReads;
  assert.ok(firstReads >= 1);
  const origStringify = sandbox.JSON?.stringify ?? JSON.stringify;
  let stringifyCalls = 0;
  sandbox.JSON = { stringify: (...args) => { stringifyCalls++; return origStringify(...args); } };
  hooks.injectRoomIntro();
  assert.equal(stringifyCalls, 0, 'anchor 未变时不得重复 JSON.stringify');
});

test('ensureStoreWatch：同一 baseInfoAnchor 对象原地修改 description/tags 时 getter 返回值变化并触发刷新', () => {
  let watchGetter = null;
  let watchCallback = null;
  const anchor = { tags: ['游戏'], description: '<p>初始简介</p>' };
  const storeState = { baseInfoAnchor: anchor };
  const { sandbox } = loadScriptHooks({
    onReady(sb) {
      const header = makeEl('', 'head-info-vm');
      header.isConnected = true;
      const center = makeEl('header-center');
      header.append(center);
      const panel = makeEl('room-detail-box');
      panel.isConnected = true;
      const container = makeEl('room-info-cntr');
      container.append(makeEl('content-wrapper'));
      panel.append(container);
      panel.__vue__ = {
        $store: {
          state: storeState,
          watch(getter, cb) {
            watchGetter = getter;
            watchCallback = cb;
            return () => {};
          },
        },
      };
      sb.document.body.append(header, panel);
    },
  });

  assert.equal(typeof watchGetter, 'function', '应注册 Vuex store.watch');
  const before = watchGetter(storeState);
  anchor.description = '<p>更新简介</p>';
  const afterDesc = watchGetter(storeState);
  assert.notEqual(afterDesc, before, '原地修改 description 时 watch getter 值应变化');

  watchCallback();
  assert.equal(sandbox.document.body.querySelector('.bili-11ze-room-intro-text').textContent, '更新简介');

  anchor.tags.push('杂谈');
  const afterTags = watchGetter(storeState);
  assert.notEqual(afterTags, afterDesc, '原地修改 tags 时 watch getter 值应变化');
});

test('站内 SPA 跳转：直播首页进入直播间自动注入导航 CSS 与内容，退回首页移除 CSS 并断开观察器', () => {
  const { sandbox, styleNodes, observers, navListeners, windowListeners } = loadScriptHooks({
    href: 'https://live.bilibili.com/',
  });
  const navRule = /#main-ctnr \.nav-items-ctnr/;
  assert.equal(styleNodes.some((node) => navRule.test(node.css) && !node.removed), false, '首页不应注入导航精简 CSS');
  assert.equal(
    observers.filter((obs) => !obs.disconnected && obs.observed.some((item) => item.target === sandbox.document.body)).length,
    0,
    '首页不应挂 body 观察器',
  );
  assert.ok(Array.isArray(windowListeners.hashchange) && windowListeners.hashchange.length > 0, '应绑定 hashchange');

  // SPA 跳入直播间
  sandbox.location.pathname = '/440006';
  sandbox.location.href = 'https://live.bilibili.com/440006';
  sandbox.document.title = 'SPA直播间 - 主播B - 哔哩哔哩直播';
  const section = makeSection();
  mountSection(sandbox, section);
  mountPanel(sandbox, { tags: ['聊天'], description: '<p>SPA简介</p>' });
  navListeners.currententrychange[0]();

  const navStyle = styleNodes.find((node) => navRule.test(node.css));
  assert.ok(navStyle && !navStyle.removed, 'SPA 进直播间应注入导航精简 CSS');
  assert.equal(section.prepends[0]?.textContent, 'SPA直播间', 'SPA 进直播间应注入标题');
  assert.equal(sandbox.document.body.querySelector('.bili-11ze-room-intro-text')?.textContent, 'SPA简介', 'SPA 进直播间应注入简介');

  // SPA 退回首页
  sandbox.location.pathname = '/';
  sandbox.location.href = 'https://live.bilibili.com/';
  windowListeners.popstate[0]();

  assert.equal(navStyle.removed, true, 'SPA 退回首页应移除导航精简 CSS');
  assert.ok(observers.every((obs) => obs.disconnected), 'SPA 退回首页应断开观察器');
});

test('站内切房间：新 Vuex store 替换时退订旧 watch 并切换订阅新 store', () => {
  let oldUnwatched = 0;
  let newWatched = 0;
  const oldStore = {
    state: { baseInfoAnchor: { tags: ['旧'], description: '<p>旧房间</p>' } },
    watch() { return () => { oldUnwatched++; }; },
  };
  const newStore = {
    state: { baseInfoAnchor: { tags: ['新'], description: '<p>新房间</p>' } },
    watch() { newWatched++; return () => {}; },
  };
  const { sandbox, navListeners } = loadScriptHooks({
    href: 'https://live.bilibili.com/111',
    onReady(sb) {
      const header = makeEl('', 'head-info-vm');
      header.isConnected = true;
      header.append(makeEl('header-center'));
      const panel = makeEl('room-detail-box');
      panel.isConnected = true;
      const container = makeEl('room-info-cntr');
      container.append(makeEl('content-wrapper'));
      panel.append(container);
      panel.__vue__ = { $store: oldStore };
      sb.document.body.append(header, panel);
    },
  });
  assert.equal(sandbox.document.body.querySelector('.bili-11ze-room-intro-text').textContent, '旧房间');

  // 切换到新房间并替换 .room-detail-box 及其 store
  sandbox.location.pathname = '/222';
  sandbox.location.href = 'https://live.bilibili.com/222';
  const newPanel = makeEl('room-detail-box');
  newPanel.isConnected = true;
  const newContainer = makeEl('room-info-cntr');
  newContainer.append(makeEl('content-wrapper'));
  newPanel.append(newContainer);
  newPanel.__vue__ = { $store: newStore };
  sandbox.document.body.children.splice(1, 1, newPanel);
  navListeners.currententrychange[0]();

  assert.equal(oldUnwatched, 1, '切换新 store 时应退订旧 watch');
  assert.equal(newWatched, 1, '切换新 store 时应订阅新 watch');
  assert.equal(sandbox.document.body.querySelector('.bili-11ze-room-intro-text').textContent, '新房间');
});

test('刷新场景：document-start 时 body 为 null，启动即注入导航 CSS，DOMContentLoaded 后补齐标题与简介', () => {
  const { sandbox, styleNodes, docListeners } = loadScriptHooks({
    href: 'https://live.bilibili.com/440006',
    onReady(sb) {
      sb.document.readyState = 'loading';
      sb.__savedBody = sb.document.body;
      sb.document.body = null;
    },
  });
  const navRule = /#main-ctnr \.nav-items-ctnr/;
  assert.ok(styleNodes.some((node) => navRule.test(node.css) && !node.removed), 'document-start 启动即应注入导航 CSS');

  sandbox.document.body = sandbox.__savedBody;
  sandbox.document.title = '刷新直播间 - 主播C - 哔哩哔哩直播';
  const section = makeSection();
  mountSection(sandbox, section);
  mountPanel(sandbox, { tags: ['刷'], description: '<p>刷新简介</p>' });
  docListeners.DOMContentLoaded[0]();

  assert.equal(section.prepends[0]?.textContent, '刷新直播间');
  assert.equal(sandbox.document.body.querySelector('.bili-11ze-room-intro-text')?.textContent, '刷新简介');
});

test('切房后代 store 延迟挂载：不得锁死新 panel 到旧房间 store', () => {
  let unwatchedA = 0;
  let watchedB = 0;
  const storeA = {
    state: { baseInfoAnchor: { tags: ['A'], description: '<p>房间A</p>' } },
    watch() { return () => { unwatchedA++; }; },
  };
  const storeB = {
    state: { baseInfoAnchor: { tags: ['B'], description: '<p>房间B</p>' } },
    watch() { watchedB++; return () => {}; },
  };

  const { sandbox, navListeners } = loadScriptHooks({
    href: 'https://live.bilibili.com/101',
    onReady(sb) {
      const header = makeEl('', 'head-info-vm');
      header.isConnected = true;
      header.append(makeEl('header-center'));
      const panelA = makeEl('room-detail-box');
      panelA.isConnected = true;
      const containerA = makeEl('room-info-cntr');
      containerA.append(makeEl('content-wrapper'));
      containerA.__vue__ = { $root: { $store: storeA } };
      panelA.append(containerA);
      sb.document.body.append(header, panelA);
    },
  });
  assert.equal(sandbox.document.body.querySelector('.bili-11ze-room-intro-text').textContent, '房间A');

  // 切到房间 B：新 panelB 已挂，但后代组件 __vue__ 暂未挂载
  sandbox.location.pathname = '/202';
  sandbox.location.href = 'https://live.bilibili.com/202';
  const panelB = makeEl('room-detail-box');
  panelB.isConnected = true;
  const containerB = makeEl('room-info-cntr');
  containerB.append(makeEl('content-wrapper'));
  panelB.append(containerB);
  sandbox.document.body.children.splice(1, 1, panelB);
  navListeners.currententrychange[0]();

  assert.equal(panelB.querySelector('.bili-11ze-room-intro-text'), null, '新 panel 未挂 store 时不得渲染旧房间 A 简介');

  // 后代组件随后完成挂载
  containerB.__vue__ = { $root: { $store: storeB } };
  navListeners.currententrychange[0]();
  assert.equal(unwatchedA, 1, '切换后应退订旧房间 A 的 watch');
  assert.equal(watchedB, 1, '新房间 B store 就绪后应订阅 storeB');
  assert.equal(panelB.querySelector('.bili-11ze-room-intro-text')?.textContent, '房间B');
});

test('离场再进直播间：退回首页后进入无 store 的新房间不得残留旧房间简介', () => {
  const { sandbox, navListeners, windowListeners } = loadScriptHooks({
    href: 'https://live.bilibili.com/101',
    onReady(sb) {
      const header = makeEl('', 'head-info-vm');
      header.isConnected = true;
      header.append(makeEl('header-center'));
      const panelA = makeEl('room-detail-box');
      panelA.isConnected = true;
      const containerA = makeEl('room-info-cntr');
      containerA.append(makeEl('content-wrapper'));
      containerA.__vue__ = {
        $store: { state: { baseInfoAnchor: { tags: ['A'], description: '<p>房间A</p>' } } },
      };
      panelA.append(containerA);
      sb.document.body.append(header, panelA);
    },
  });
  assert.equal(sandbox.document.body.querySelector('.bili-11ze-room-intro-text').textContent, '房间A');

  sandbox.location.pathname = '/';
  sandbox.location.href = 'https://live.bilibili.com/';
  windowListeners.popstate[0]();

  const panelB = makeEl('room-detail-box');
  panelB.isConnected = true;
  const containerB = makeEl('room-info-cntr');
  containerB.append(makeEl('content-wrapper'));
  panelB.append(containerB);
  sandbox.document.body.children.splice(1, 1, panelB);
  sandbox.location.pathname = '/202';
  sandbox.location.href = 'https://live.bilibili.com/202';
  navListeners.currententrychange[0]();

  assert.equal(panelB.querySelector('.bili-11ze-room-intro-text'), null, '离场再进不得残留旧房间 store');
});
