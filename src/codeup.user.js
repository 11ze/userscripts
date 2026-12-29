// ==UserScript==
// @name         Codeup 优化
// @namespace    https://github.com/11ze
// @version      0.0.10
// @description  2026-11-25 复用提交标签匹配结果，缓存或提交变化时刷新徽章
// @author       11ze
// @match        https://codeup.aliyun.com/*
// @noframes
// @icon         https://img.alicdn.com/tfs/TB1t0Nlgvb2gK0jSZK9XXaEgFXa-64-64.ico
// @grant        GM_addStyle
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  // 徽章颜色集中管理，站点换主题时只改这一处
  const COLORS = {
    badgeBg: '#e6f4ff',
    badgeFg: '#1677ff',
  };

  const css = `
    /* 分支下拉框列表 */
    .next-overlay-inner.next-select-popup-wrap {
      width: 550px !important;
    }
    .teamix-title.teamix-title-tooltip-trigger {
      max-width: 550px !important;
    }

    /* 分支选择下拉框 */
    .next-input.next-medium.next-select-inner,
    .next-input.next-medium.next-select-inner > .teamix-title,
    .next-select-values.next-input-text-field > .teamix-title {
      min-width: 550px !important;
    }
    .branch-select-label-branch > .teamix-title,
    .branch-select-label-branch {
      max-width: 550px !important;
    }

    /* 创建拉取请求的分支下拉框 */
    .next-overlay-inner.next-select-spacing-tb.next-select-single-menu {
      width: 550px !important;
    }

    /* 查看拉取请求的分支下拉框 */
    .next-overlay-wrapper.opened > .next-overlay-inner {
      width: 550px !important;
    }

    /* 提交列表的标签徽章 */
    .tag-badge-11ze {
      display: inline-block;
      margin-left: 8px;
      padding: 0 8px;
      border-radius: 3px;
      background: ${COLORS.badgeBg};
      color: ${COLORS.badgeFg};
      font-size: 12px;
      line-height: 20px;
      white-space: nowrap;
      vertical-align: middle;
    }
  `;

  const storageKey = 'codeup-tags-11ze';

  let corruptWarned = false;
  let writeWarned = false;
  let lastRaw;
  let lastStore;

  /**
   * 读本地存储：内容被写坏（手改、导出导入、其他脚本）时按空数据继续。
   * 只警告一次——每 200ms 轮询都往控制台抛错反而盖住真正的问题
   */
  function readStore() {
    try {
      const raw = localStorage.getItem(storageKey) ?? '{}';
      if (raw !== lastRaw) {
        const parsed = JSON.parse(raw);
        lastStore = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        lastRaw = raw;
      }
      return lastStore;
    } catch (error) {
      lastRaw = undefined;
      lastStore = {};
      if (!corruptWarned) {
        corruptWarned = true;
        console.warn('「Codeup」本地标签数据损坏，已按空数据继续：', error);
      }
      return {};
    }
  }

  function getStoreRaw() {
    return lastRaw;
  }

  /**
   * 写本地存储：值与当前存储相同时跳过；读取失败（存储被禁用）或超配额
   * 时同样不能让调用每拍抛错，只警告一次
   */
  function writeStore(next, parsed) {
    try {
      if (localStorage.getItem(storageKey) === next) {
        lastRaw = next;
        lastStore = parsed;
        return next;
      }
      localStorage.setItem(storageKey, next);
      lastRaw = next;
      lastStore = parsed;
      return next;
    } catch (error) {
      if (!writeWarned) {
        writeWarned = true;
        console.warn('「Codeup」本地标签写入失败，本轮数据未保存：', error);
      }
      return undefined;
    }
  }

  /** 单仓库节点被写成字符串等非对象值时同样按空数据处理 */
  function readRepoData(data, repoKey) {
    const repoData = data[repoKey];
    if (!repoData || typeof repoData !== 'object' || Array.isArray(repoData)) return {};
    const valid = Object.create(null);
    for (const [sha, tags] of Object.entries(repoData)) {
      if (!sha.trim() || !Array.isArray(tags)) continue;
      const names = tags.filter((tag) => typeof tag === 'string' && tag.trim());
      if (names.length) valid[sha] = names;
    }
    return valid;
  }

  /**
   * 按 pathname 分类当前仓库页：tags 页采集、commits 页标记
   */
  function getPageInfo(pathname) {
    const parts = pathname.replace(/^\//, '').split('/');
    if (parts.length < 4) {
      return null;
    }
    const repoKey = parts.slice(0, 3).join('/');
    if (parts.length === 4 && parts[3] === 'tags') {
      return { repoKey, type: 'tags' };
    }
    if (parts[3] === 'commits') {
      return { repoKey, type: 'commits' };
    }
    return null;
  }

  /**
   * 合并本轮抓到的（标签名 → 短 sha）：同名标签先从旧 sha 移除再写入新位置，
   * 处理标签被移动到其他提交的情况
   */
  function mergeTagRows(repoData, rows) {
    const incomingTags = new Set(rows.map((row) => row.tag));
    const next = Object.create(null);
    for (const [sha, tags] of Object.entries(repoData)) {
      const kept = incomingTags.size === 0 ? tags : tags.filter((tag) => !incomingTags.has(tag));
      if (kept.length > 0) {
        next[sha] = kept;
      }
    }
    for (const row of rows) {
      next[row.sha] = [...(next[row.sha] ?? []), row.tag];
    }
    return next;
  }

  /**
   * 找出 sha 命中的所有标签：key 与 sha 均为短 id 时等值，
   * sha 为完整 40 位时前缀命中
   */
  function matchTags(sha, repoData) {
    const tags = [];
    for (const [key, val] of Object.entries(repoData)) {
      if (sha.startsWith(key)) {
        tags.push(...val);
      }
    }
    return tags;
  }

  let lastSavedTagsSig;
  let lastSavedTagsRaw;

  /**
   * tags 页：抓当前列表的（标签名 → 短 sha）合并进存储
   */
  function saveTags() {
    const info = getPageInfo(window.location.pathname);
    if (!info || info.type !== 'tags') {
      return;
    }

    const rows = [];
    for (const item of document.querySelectorAll('li.next-list-item')) {
      const commitInfo = item.querySelector('.tag-msg-commitinfo');
      const nameEl = item.querySelector('.next-list-item-title > a');
      const shaEl = commitInfo?.querySelector('a:not(.tag-msg-commitinfo-msg)');
      if (!nameEl || !shaEl) {
        continue;
      }
      const tag = nameEl.textContent.trim();
      const sha = shaEl.textContent.trim();
      // 渲染中间态文本为空：空 sha 入库会让 startsWith('') 恒真，误标所有提交
      if (!tag || !sha) {
        continue;
      }
      rows.push({ tag, sha });
    }

    const data = readStore();
    const currentRaw = getStoreRaw();
    const sig = `${info.repoKey}\u0000${rows.map((row) => `${row.tag}\u0001${row.sha}`).join('\u0002')}`;
    if (sig === lastSavedTagsSig && currentRaw === lastSavedTagsRaw && currentRaw !== undefined) {
      return;
    }
    const merged = mergeTagRows(readRepoData(data, info.repoKey), rows);
    const nextData = { ...data, [info.repoKey]: merged };
    const writtenRaw = writeStore(JSON.stringify(nextData), nextData);
    lastSavedTagsSig = sig;
    lastSavedTagsRaw = writtenRaw;
  }

  let commitCache;

  /** 只保留当前仓库的匹配结果。列表移除的行可随 DOM 一起回收。 */
  function commitTagsForRow(row, sha) {
    const saved = commitCache.rows.get(row);
    if (saved && saved.sha === sha) return saved.tags;
    const tags = matchTags(sha, commitCache.repoData);
    commitCache.rows.set(row, { sha, tags });
    return tags;
  }

  /**
   * commits 页：短 sha 命中已记录标签时，在提交标题行插徽章
   */
  function markCommits() {
    const info = getPageInfo(window.location.pathname);
    if (!info || info.type !== 'commits') {
      return;
    }

    const data = readStore();
    if (!commitCache || commitCache.store !== data || commitCache.repoKey !== info.repoKey) {
      const repoData = readRepoData(data, info.repoKey);
      commitCache = {
        store: data,
        repoKey: info.repoKey,
        repoData,
        hasTags: Object.keys(repoData).length > 0,
        rows: new WeakMap(),
      };
    }

    if (!commitCache.hasTags && !document.querySelector('.tag-badge-11ze')) {
      return;
    }

    for (const row of document.querySelectorAll('li.commit-wrapper')) {
      const shaEl = row.querySelector('.commit-id-link-btn');
      const title = row.querySelector('.commit-msg-title');
      if (!shaEl || !title) {
        continue;
      }
      const tags = commitTagsForRow(row, shaEl.textContent.trim());
      const badges = title.querySelectorAll('.tag-badge-11ze');
      if (badges.length === tags.length &&
          tags.every((tag, index) => badges[index].textContent === '🏷 ' + tag)) {
        continue;
      }
      for (const badge of badges) badge.parentNode.removeChild(badge);
      for (const tag of tags) {
        const badge = document.createElement('span');
        badge.className = 'tag-badge-11ze';
        badge.textContent = '🏷 ' + tag;
        title.appendChild(badge);
      }
    }
  }

  GM_addStyle(css);

  let observer = null;
  let runScheduled = false;
  let pendingWhileHidden = false;

  const runOperations = () => {
    const operations = [saveTags, markCommits];

    try {
      for (const operation of operations) {
        try {
          operation();
        } catch (error) {
          console.error('「Codeup」' + operation.name + ' 运行错误：');
          console.error(error);
        }
      }
    } finally {
      observer?.takeRecords?.();
    }
  };

  const scheduleRun = () => {
    if (document.hidden) {
      pendingWhileHidden = true;
      return;
    }
    if (runScheduled) return;
    runScheduled = true;
    const schedule = typeof queueMicrotask === 'function' ? queueMicrotask : (fn) => setTimeout(fn, 0);
    schedule(() => {
      runScheduled = false;
      if (document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      runOperations();
    });
  };

  const handleStorage = (event) => {
    if (!event?.key || event.key === storageKey) {
      scheduleRun();
    }
  };

  const handleVisibilityChange = () => {
    if (!document.hidden && pendingWhileHidden) {
      pendingWhileHidden = false;
      scheduleRun();
    }
  };

  if (document.hidden) {
    pendingWhileHidden = true;
  } else {
    runOperations();
  }

  const observeRoot = document.body || document.documentElement;
  if (typeof MutationObserver === 'function' && observeRoot) {
    observer = new MutationObserver(scheduleRun);
    observer.observe(observeRoot, { childList: true, subtree: true, characterData: true });
  }

  window.addEventListener('popstate', scheduleRun);
  window.addEventListener('hashchange', scheduleRun);
  window.navigation?.addEventListener?.('currententrychange', scheduleRun);
  window.addEventListener('storage', handleStorage);
  document.addEventListener?.('visibilitychange', handleVisibilityChange);
  window.addEventListener('beforeunload', () => {
    observer?.disconnect();
  });

  // 测试钩子：浏览器中 __CODEUP_TEST__ 不存在，此分支永不执行
  if (window.__CODEUP_TEST__) {
    window.__CODEUP_TEST__.hooks = { getPageInfo, mergeTagRows, matchTags, saveTags, markCommits };
  }
})();
