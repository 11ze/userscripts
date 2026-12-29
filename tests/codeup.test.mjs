'use strict';

/**
 * codeup.user.js 纯函数测试
 *
 * 通过 vm 桩环境执行 codeup.user.js 全文，从 window.__CODEUP_TEST__
 * 条件钩子取出 IIFE 内部函数（浏览器中该钩子永不激活）。IIFE 顶层只执行
 * GM_addStyle、setInterval 和 addEventListener，桩齐即可跑通。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(currentDir, '../src/codeup.user.js');
const source = fs.readFileSync(sourcePath, 'utf8');

function loadScriptHooks(docOverride, overrides) {
  const warns = [];
  const sandbox = {
    console: {
      log() {},
      error() {},
      warn: (...args) => warns.push(args),
    },
    setInterval: () => 0,
    clearInterval() {},
    addEventListener() {},
    GM_addStyle() {},
    location: { href: 'https://codeup.aliyun.com/millcloud/edf/jvs/tags', pathname: '/millcloud/edf/jvs/tags' },
    document:
      docOverride ?? fakeDoc(),
    localStorage: {
      getItem: () => null,
      setItem() {},
    },
    __CODEUP_TEST__: {},
    ...overrides,
  };
  sandbox.window = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(source, sandbox, { filename: 'codeup.user.js' });

  const hooks = sandbox.__CODEUP_TEST__.hooks;
  hooks.warns = warns;
  return hooks;
}

function assertPage(hooks, pathname, repoKey, type) {
  const info = hooks.getPageInfo(pathname);
  // vm 跨 realm 对象原型不同，逐字段断言
  assert.equal(info?.repoKey, repoKey);
  assert.equal(info?.type, type);
}

test('getPageInfo：tags 页四段路径', () => {
  assertPage(loadScriptHooks(), '/millcloud/edf/jvs/tags', 'millcloud/edf/jvs', 'tags');
});

test('getPageInfo：commits 页含分支名', () => {
  assertPage(loadScriptHooks(), '/millcloud/edf/jvs/commits/project_qicong_v3.0_develop_csh', 'millcloud/edf/jvs', 'commits');
});

test('getPageInfo：分支名恰好叫 tags 仍是 commits 页', () => {
  assertPage(loadScriptHooks(), '/millcloud/edf/jvs/commits/tags', 'millcloud/edf/jvs', 'commits');
});

test('getPageInfo：带斜杠的分支名仍是 commits 页', () => {
  assertPage(loadScriptHooks(), '/millcloud/edf/jvs/commits/feature/sub', 'millcloud/edf/jvs', 'commits');
});

test('getPageInfo：其他页面返回 null', () => {
  const hooks = loadScriptHooks();
  assert.equal(hooks.getPageInfo('/millcloud/edf/jvs/tree/edf_v3.0_develop'), null);
  assert.equal(hooks.getPageInfo('/millcloud/edf/jvs/branches'), null);
  assert.equal(hooks.getPageInfo('/millcloud/edf/jvs'), null);
  assert.equal(hooks.getPageInfo('/'), null);
});

// vm 跨 realm 数组原型也不同，统一 JSON 序列化断言
function assertJson(actual, expected) {
  assert.equal(JSON.stringify(actual), JSON.stringify(expected));
}

test('mergeTagRows：新标签写入对应 sha', () => {
  const hooks = loadScriptHooks();
  assertJson(hooks.mergeTagRows({}, [{ tag: 'v1', sha: 'aaa' }]), { aaa: ['v1'] });
});

test('mergeTagRows：同一 sha 多个标签追加', () => {
  const hooks = loadScriptHooks();
  assertJson(
    hooks.mergeTagRows({ aaa: ['v1'] }, [{ tag: 'v2', sha: 'aaa' }]),
    { aaa: ['v1', 'v2'] }
  );
});

test('mergeTagRows：同名标签移动到新 sha，旧键清空后删除', () => {
  const hooks = loadScriptHooks();
  assertJson(
    hooks.mergeTagRows({ aaa: ['v1'] }, [{ tag: 'v1', sha: 'bbb' }]),
    { bbb: ['v1'] }
  );
});

test('mergeTagRows：标签移动后旧 sha 保留其余标签', () => {
  const hooks = loadScriptHooks();
  assertJson(
    hooks.mergeTagRows({ aaa: ['v1', 'v2'] }, [{ tag: 'v1', sha: 'bbb' }]),
    { aaa: ['v2'], bbb: ['v1'] }
  );
});

test('mergeTagRows：空行列表原样返回', () => {
  const hooks = loadScriptHooks();
  assertJson(hooks.mergeTagRows({}, []), {});
  assertJson(hooks.mergeTagRows({ aaa: ['v1'] }, []), { aaa: ['v1'] });
});

test('matchTags：8 位短 id 等值命中', () => {
  const hooks = loadScriptHooks();
  assertJson(hooks.matchTags('25512ddc', { '25512ddc': ['v1'] }), ['v1']);
});

test('matchTags：40 位完整 sha 前缀命中 8 位 key', () => {
  const hooks = loadScriptHooks();
  assertJson(
    hooks.matchTags('25512ddc8a3b1ca0e5a2355f43f05a9dd0a77f7c', { '25512ddc': ['v1'] }),
    ['v1']
  );
});

test('matchTags：不匹配返回空数组', () => {
  const hooks = loadScriptHooks();
  assertJson(hooks.matchTags('090b85b5', { '25512ddc': ['v1'] }), []);
  assertJson(hooks.matchTags('25512ddc', {}), []);
});

test('matchTags：命中 key 的多个标签全返回，未命中 key 不返回', () => {
  const hooks = loadScriptHooks();
  assertJson(
    hooks.matchTags('aaa11122', { aaa11122: ['v1', 'v2'], bbb22222: ['v3'] }),
    ['v1', 'v2']
  );
});

// 最小 DOM 树：支持 tag、.class、tag.class、:not(.class) 和直接子代选择器。
function parseSelector(selector) {
  return selector.split(/\s*>\s*/).map((part) => {
    const match = /^([a-z][\w-]*)?(?:\.([\w-]+))?(?::not\(\.([\w-]+)\))?$/i.exec(part);
    if (!match || (!match[1] && !match[2])) throw new Error(`不支持的选择器：${selector}`);
    return { tag: match[1], cls: match[2], excluded: match[3] };
  });
}

function makeEl(tag, className = '', text = '') {
  let ownText = text;
  return {
    tag,
    className,
    attrs: {},
    children: [],
    parentNode: null,
    get textContent() {
      return ownText + this.children.map((child) => child.textContent).join('');
    },
    set textContent(value) {
      ownText = value;
      for (const child of this.children) child.parentNode = null;
      this.children.length = 0;
    },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      this.children.push(child);
      child.parentNode = this;
      return child;
    },
    removeChild(child) {
      const index = this.children.indexOf(child);
      assert.notEqual(index, -1);
      this.children.splice(index, 1);
      child.parentNode = null;
    },
    replaceWith(next) {
      const parent = this.parentNode;
      parent.children.splice(parent.children.indexOf(this), 1, next);
      next.parentNode = parent;
      this.parentNode = null;
    },
    getAttribute(name) {
      return this.attrs[name] ?? null;
    },
    setAttribute(name, value) {
      this.attrs[name] = value;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    },
    querySelectorAll(selector) {
      const parts = parseSelector(selector);
      const matches = (node, index) => {
        if (!node) return false;
        const { tag, cls, excluded } = parts[index];
        const classes = node.className.split(/\s+/);
        if ((tag && node.tag !== tag) || (cls && !classes.includes(cls))
          || (excluded && classes.includes(excluded))) return false;
        return index === 0 || matches(node.parentNode, index - 1);
      };
      const found = [];
      const visit = (node) => {
        for (const child of node.children) {
          if (matches(child, parts.length - 1)) found.push(child);
          visit(child);
        }
      };
      visit(this);
      return found;
    },
  };
}

function fakeTagRow(tag, sha, options) {
  const row = makeEl('li', 'next-list-item');
  const title = row.appendChild(makeEl('div', 'next-list-item-title'));
  title.appendChild(makeEl('a', '', tag));
  if (options?.withCommitInfo !== false) {
    const info = row.appendChild(makeEl('div', 'tag-msg-commitinfo'));
    info.appendChild(makeEl('a', 'tag-msg-commitinfo-msg', '提交说明'));
    info.appendChild(makeEl('a', '', ` ${sha} `));
  }
  return row;
}

function fakeCommitRow(sha, title) {
  const row = makeEl('li', 'commit-wrapper');
  row.appendChild(makeEl('span', 'commit-id-link-btn', ` ${sha} `));
  row.appendChild(title);
  return row;
}

function fakeTitle() {
  return makeEl('span', 'commit-msg-title');
}

function fakeDoc(tagRows, commitRows) {
  const body = makeEl('body');
  const list = body.appendChild(makeEl('ul'));
  for (const row of [...(tagRows ?? []), ...(commitRows ?? [])]) list.appendChild(row);
  return {
    body,
    querySelector: (selector) => body.querySelector(selector),
    querySelectorAll: (selector) => body.querySelectorAll(selector),
    createElement: (tag) => makeEl(tag),
  };
}

test('DOM 桩：只查询 body 中已挂载的行，不支持的选择器报错', () => {
  const row = fakeTagRow('v1', 'aaa11122');
  const doc = fakeDoc([row]);
  assert.ok(doc.body, 'fixture 必须挂到 body 树');
  assert.equal(doc.querySelector('li.next-list-item'), row);
  assert.equal(doc.querySelector('.next-list-item-title > a').textContent, 'v1');
  assert.equal(doc.querySelector('.tag-msg-commitinfo').querySelector('a:not(.tag-msg-commitinfo-msg)').textContent.trim(), 'aaa11122');
  assert.deepEqual(doc.querySelectorAll('.missing'), []);
  row.parentNode.removeChild(row);
  assert.deepEqual(doc.querySelectorAll('li.next-list-item'), []);
  assert.throws(() => doc.querySelectorAll('li + li'), /不支持的选择器/);
});

function fakeStorage(initial) {
  const store = { ...(initial ?? {}) };
  const writes = [];
  return {
    writes,
    getItem: (key) => store[key] ?? null,
    setItem(key, value) {
      writes.push({ key, value });
      store[key] = value;
    },
    dump: () => store,
  };
}

test('saveTags：tags 页抓行写入 localStorage', () => {
  const storage = fakeStorage();
  const doc = fakeDoc([fakeTagRow('v1', 'aaa11122'), fakeTagRow('v2', 'bbb22222')]);
  const hooks = loadScriptHooks(doc, { localStorage: storage });

  hooks.saveTags();

  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { aaa11122: ['v1'], bbb22222: ['v2'] },
  });
});

test('saveTags：相同标签快照连续保存 50 次只写入一次，标签移动后仍更新', () => {
  const storage = fakeStorage();
  const rows = [fakeTagRow('v1', 'aaa11122')];
  const hooks = loadScriptHooks(fakeDoc(rows), { localStorage: storage });
  for (let i = 0; i < 50; i++) hooks.saveTags();
  assert.equal(storage.writes.length, 1);
  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { aaa11122: ['v1'] },
  });

  // 外部把存储写坏为非法 JSON 后，saveTags 必须识别损坏并用当前页有效数据修复
  storage.dump()['codeup-tags-11ze'] = '{broken';
  hooks.saveTags();
  assert.equal(storage.writes.length, 2, '外部写坏存储后 saveTags 应重新写入修复');
  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { aaa11122: ['v1'] },
  });

  rows[0].replaceWith(fakeTagRow('v1', 'bbb22222'));
  hooks.saveTags();
  hooks.saveTags();
  assert.equal(storage.writes.length, 3);
  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { bbb22222: ['v1'] },
  });
});

test('saveTags：非 tags 页不写入', () => {
  const storage = fakeStorage();
  const doc = fakeDoc([fakeTagRow('v1', 'aaa11122')]);
  const hooks = loadScriptHooks(doc, {
    localStorage: storage,
    location: { href: 'https://codeup.aliyun.com/millcloud/edf/jvs/commits/main', pathname: '/millcloud/edf/jvs/commits/main' },
  });

  hooks.saveTags();

  assertJson(storage.dump(), {});
});

test('saveTags：无 .tag-msg-commitinfo 的行（发行版等）跳过', () => {
  const storage = fakeStorage();
  const doc = fakeDoc([fakeTagRow('v1', 'aaa11122'), fakeTagRow('release-1', 'x', { withCommitInfo: false })]);
  const hooks = loadScriptHooks(doc, { localStorage: storage });

  hooks.saveTags();

  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { aaa11122: ['v1'] },
  });
});

test('saveTags：渲染中间态的空 tag 名或空 sha 不入库', () => {
  const storage = fakeStorage();
  const doc = fakeDoc([fakeTagRow('', 'aaa11122'), fakeTagRow('v2', ''), fakeTagRow('v3', 'ccc33333')]);
  const hooks = loadScriptHooks(doc, { localStorage: storage });

  hooks.saveTags();

  // 空入库会让 matchTags 的 startsWith('') 恒真，误标所有提交
  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { ccc33333: ['v3'] },
  });
});

test('saveTags：与已有数据合并（跨翻页轮次）', () => {
  const storage = fakeStorage({
    'codeup-tags-11ze': JSON.stringify({ 'millcloud/edf/jvs': { old99999: ['v0'] } }),
  });
  const doc = fakeDoc([fakeTagRow('v1', 'aaa11122')]);
  const hooks = loadScriptHooks(doc, { localStorage: storage });

  hooks.saveTags();

  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { old99999: ['v0'], aaa11122: ['v1'] },
  });
});

const commitsLocation = {
  href: 'https://codeup.aliyun.com/millcloud/edf/jvs/commits/main',
  pathname: '/millcloud/edf/jvs/commits/main',
};

function tagStorage(entries) {
  return fakeStorage({
    'codeup-tags-11ze': JSON.stringify({ 'millcloud/edf/jvs': entries }),
  });
}

test('markCommits：命中 sha 的行插入徽章', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: tagStorage({ aaa11122: ['v1'] }),
    location: commitsLocation,
  });

  hooks.markCommits();

  assert.equal(title.children.length, 1);
  assert.equal(title.children[0].className, 'tag-badge-11ze');
  assert.equal(title.children[0].textContent, '🏷 v1');
});

test('markCommits：不匹配的行不插徽章', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('bbb22222', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: tagStorage({ aaa11122: ['v1'] }),
    location: commitsLocation,
  });

  hooks.markCommits();

  assert.equal(title.children.length, 0);
});

test('markCommits：同一 sha 多个标签插多个徽章', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: tagStorage({ aaa11122: ['v1', 'v2'] }),
    location: commitsLocation,
  });

  hooks.markCommits();

  assert.equal(title.children.length, 2);
  assert.equal(title.children[0].textContent, '🏷 v1');
  assert.equal(title.children[1].textContent, '🏷 v2');
});

test('markCommits：旧版标记不妨碍补回缺失徽章', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  row.attrs['data-11ze-tagged'] = '1';
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: tagStorage({ aaa11122: ['v1'] }),
    location: commitsLocation,
  });

  hooks.markCommits();

  assert.equal(title.textContent, '🏷 v1');
});

test('markCommits：无存储数据不处理任何行', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: fakeStorage(),
    location: commitsLocation,
  });

  hooks.markCommits();

  assert.equal(title.children.length, 0);
});

test('markCommits：非 commits 页不处理', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: tagStorage({ aaa11122: ['v1'] }),
    location: { href: 'https://codeup.aliyun.com/millcloud/edf/jvs/tags', pathname: '/millcloud/edf/jvs/tags' },
  });

  hooks.markCommits();

  assert.equal(title.children.length, 0);
});

test('saveTags：本地数据损坏 → 不抛错，按空数据重建并写入合法 JSON', () => {
  const storage = fakeStorage({ 'codeup-tags-11ze': '{坏掉的 json' });
  const hooks = loadScriptHooks(fakeDoc([fakeTagRow('v1', 'aaa11122')]), { localStorage: storage });

  assert.doesNotThrow(() => hooks.saveTags());
  assertJson(JSON.parse(storage.dump()['codeup-tags-11ze']), {
    'millcloud/edf/jvs': { aaa11122: ['v1'] },
  });
});

test('markCommits：本地数据损坏 → 不抛错也不插徽章', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: fakeStorage({ 'codeup-tags-11ze': 'oops' }),
    location: { href: 'https://codeup.aliyun.com/millcloud/edf/jvs/commits/main', pathname: '/millcloud/edf/jvs/commits/main' },
  });

  assert.doesNotThrow(() => hooks.markCommits());
  assert.equal(title.children.length, 0);
});

test('markCommits：仓库节点不是对象（被写坏成字符串）→ 不抛错也不插徽章', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: fakeStorage({ 'codeup-tags-11ze': JSON.stringify({ 'millcloud/edf/jvs': 'broken' }) }),
    location: { href: 'https://codeup.aliyun.com/millcloud/edf/jvs/commits/main', pathname: '/millcloud/edf/jvs/commits/main' },
  });

  assert.doesNotThrow(() => hooks.markCommits());
  assert.equal(title.children.length, 0);
});

test('saveTags：存储访问抛错（被禁用）→ 不抛错，也不写坏其他数据', () => {
  const storage = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('SecurityError');
    },
  };
  const hooks = loadScriptHooks(fakeDoc([fakeTagRow('v1', 'aaa11122')]), { localStorage: storage });

  assert.doesNotThrow(() => hooks.saveTags());
  assert.doesNotThrow(() => hooks.saveTags());
});

test('saveTags：写入抛错（超配额）→ 不抛错，只警告一次', () => {
  const storage = {
    getItem: () => null,
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  const hooks = loadScriptHooks(fakeDoc([fakeTagRow('v1', 'aaa11122')]), { localStorage: storage });

  for (let i = 0; i < 3; i++) assert.doesNotThrow(() => hooks.saveTags());
  assert.equal(hooks.warns.length, 1, '轮询每 200ms 一次，警告只该出现一次');
});

test('markCommits：存储访问抛错（被禁用）→ 不抛错也不插徽章', () => {
  const title = fakeTitle();
  const row = fakeCommitRow('aaa11122', title);
  const hooks = loadScriptHooks(fakeDoc(null, [row]), {
    localStorage: {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('SecurityError');
      },
    },
    location: { href: 'https://codeup.aliyun.com/millcloud/edf/jvs/commits/main', pathname: '/millcloud/edf/jvs/commits/main' },
  });

  assert.doesNotThrow(() => hooks.markCommits());
  assert.equal(title.children.length, 0);
});

test('saveTags：跳过异常记录，保留有效标签并采集新行', () => {
  const storage = tagStorage({ abc: 'broken', '': ['ghost'], def: [null, 'v1', ' '] });
  const hooks = loadScriptHooks(fakeDoc([fakeTagRow('v2', 'ace')]), { localStorage: storage });
  hooks.saveTags();
  assertJson(JSON.parse(storage.getItem('codeup-tags-11ze'))['millcloud/edf/jvs'], {
    def: ['v1'], ace: ['v2'],
  });
});

test('提交页保持打开时，徽章跟随标签移动，缓存清空后移除', () => {
  const storage = tagStorage({ aaa: ['v1'] });
  const titles = [fakeTitle(), fakeTitle()];
  const rows = ['aaa', 'bbb'].map((sha, i) => fakeCommitRow(sha, titles[i]));
  const windowListeners = {};
  const observers = [];
  let intervalCalls = 0;
  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.disconnected = false;
      this.takeRecordsCalls = 0;
      this.options = null;
      observers.push(this);
    }
    observe(_target, options) { this.options = options; }
    disconnect() { this.disconnected = true; }
    takeRecords() { this.takeRecordsCalls++; return []; }
  }
  loadScriptHooks(fakeDoc([], rows), {
    location: commitsLocation,
    localStorage: storage,
    setInterval() { intervalCalls++; return 0; },
    MutationObserver: FakeMutationObserver,
    queueMicrotask: (fn) => fn(),
    addEventListener(type, fn) { (windowListeners[type] ??= []).push(fn); },
    console: { error(message) { throw new Error(String(message)); } },
  });
  assert.equal(intervalCalls, 0, '不应启动 setInterval 轮询');
  assert.equal(observers.length, 1);
  assert.equal(observers[0].options?.characterData, true, '观察器应开启 characterData 覆盖 React 原地更新文本');
  const badge = titles[0].children[0];
  assert.equal(badge.textContent, '🏷 v1');
  observers[0].cb();
  assert.equal(titles[0].children[0], badge);
  assert.ok(observers[0].takeRecordsCalls >= 1, '运行后应调用 takeRecords 抑制自触发');
  storage.setItem('codeup-tags-11ze', JSON.stringify({ 'millcloud/edf/jvs': { bbb: ['v1'] } }));
  windowListeners.storage[0]({ key: 'codeup-tags-11ze' });
  assert.deepEqual(titles.map((el) => el.textContent), ['', '🏷 v1']);
  storage.setItem('codeup-tags-11ze', '{}');
  windowListeners.storage[0]({ key: 'codeup-tags-11ze' });
  assert.equal(titles[1].children.length, 0);
  windowListeners.beforeunload[0]();
  assert.equal(observers[0].disconnected, true);
});

test('后台标签页暂停刷新，恢复可见后合并刷新且零定时器', () => {
  const storage = tagStorage({ aaa: ['v1'] });
  const title = fakeTitle();
  const doc = fakeDoc([], [fakeCommitRow('aaa', title)]);
  doc.hidden = true;
  const docListeners = {};
  const windowListeners = {};
  const observers = [];
  let intervalCalls = 0;
  doc.addEventListener = (type, fn) => { (docListeners[type] ??= []).push(fn); };
  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; observers.push(this); }
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
  }
  loadScriptHooks(doc, {
    location: commitsLocation,
    localStorage: storage,
    setInterval() { intervalCalls++; return 0; },
    MutationObserver: FakeMutationObserver,
    queueMicrotask: (fn) => fn(),
    addEventListener(type, fn) { (windowListeners[type] ??= []).push(fn); },
  });
  assert.equal(intervalCalls, 0);
  assert.equal(title.children.length, 0, '后台标签页初始化时暂不渲染');
  observers[0].cb();
  assert.equal(title.children.length, 0, '后台期间 DOM 变更暂停执行');
  doc.hidden = false;
  docListeners.visibilitychange[0]();
  assert.equal(title.textContent, '🏷 v1', '恢复可见后合并刷新');
});

test('缓存不变时复用匹配结果，提交行换 SHA 或仓库时重新匹配', () => {
  const storage = fakeStorage({
    'codeup-tags-11ze': JSON.stringify({
      'millcloud/edf/jvs': { aaa: ['v1'], bbb: ['v2'] },
      'other/org/repo': { bbb: ['release'] },
    }),
  });
  let scans = 0;
  class CountedObject extends Object {
    static entries(value) {
      if (Object.hasOwn(value, 'aaa')) scans++;
      return Object.entries(value);
    }
  }
  const title = fakeTitle();
  const row = fakeCommitRow('aaa', title);
  const location = { ...commitsLocation };
  const hooks = loadScriptHooks(fakeDoc([], [row]), { localStorage: storage, location, Object: CountedObject });
  hooks.markCommits();
  assert.equal(title.textContent, '🏷 v1');
  const initialScans = scans;
  title.removeChild(title.children[0]);
  hooks.markCommits();
  assert.equal(title.textContent, '🏷 v1');
  assert.equal(scans, initialScans, '相同缓存、相同提交无需再次遍历标签记录');
  row.querySelector('.commit-id-link-btn').textContent = 'bbb';
  hooks.markCommits();
  assert.equal(title.textContent, '🏷 v2');
  location.pathname = '/other/org/repo/commits/main';
  hooks.markCommits();
  assert.equal(title.textContent, '🏷 release');
});
