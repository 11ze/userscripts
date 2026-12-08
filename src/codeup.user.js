// ==UserScript==
// @name         阿里云效代码管理
// @namespace    https://github.com/11ze
// @version      0.0.9
// @description  2026-11-25 复用提交标签匹配结果，缓存或提交变化时刷新徽章
// @author       11ze
// @match        https://codeup.aliyun.com/*
// @noframes
// @icon         data:image/svg+xml,%3Csvg%20width%3D%22240%22%20height%3D%22240%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Cdefs%3E%3ClinearGradient%20x1%3D%220%25%22%20y1%3D%2250%25%22%20x2%3D%22100.126%25%22%20y2%3D%2250%25%22%20id%3D%22a%22%3E%3Cstop%20stop-color%3D%22%23006ad4%22%20stop-opacity%3D%22.5%22%20offset%3D%220%25%22%2F%3E%3Cstop%20stop-color%3D%22%23006ad4%22%20stop-opacity%3D%22.2%22%20offset%3D%22100%25%22%2F%3E%3C%2FlinearGradient%3E%3ClinearGradient%20x1%3D%220%25%22%20y1%3D%2250%25%22%20x2%3D%22100%25%22%20y2%3D%2250%25%22%20id%3D%22b%22%3E%3Cstop%20stop-color%3D%22%23006ad4%22%20offset%3D%220%25%22%2F%3E%3Cstop%20stop-color%3D%22%23006ad4%22%20stop-opacity%3D%22.5%22%20offset%3D%22100%25%22%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Cg%20transform%3D%22translate(36%2024)%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M94.84%20148.36c-22.8%200-42.022-14.923-49.398-35.952-2.235-6.33-4.47-13.566-5.141-25.55-.224-5.427.223-10.628.223-10.628%206.93-19.898%2027.717-31.656%2051.633-32.56%2020.34-1.13%2038.445%209.723%2047.833%2026.23l36.657-22.16h.224C160.107%2018.572%20128.367-.874%2092.38.03%2042.76%201.16%202.079%2042.087.068%2092.284-1.944%20147.004%2041.195%20192%2095.063%20192c29.951%200%2056.774-14.019%2074.208-35.952%201.565-2.035%201.341-4.974-.67-6.557l-27.046-21.255c-2.012-1.583-4.694-1.13-6.259.679-9.835%2011.757-24.14%2019.445-40.457%2019.445Z%22%20fill%3D%22url(%23a)%22%2F%3E%3Cpath%20d%3D%22m168.6%20149.49-27.045-21.254c-2.012-1.583-4.694-1.13-6.259.679-9.835%2011.757-24.14%2019.445-40.457%2019.445-22.798%200-42.021-14.923-49.397-35.952-2.235-6.33-4.47-13.566-5.141-25.55-.224-5.427.223-10.628.223-10.628v-.452c3.8-40.7%2037.775-72.13%2078.679-72.582A95.87%2095.87%200%200%200%2092.381.03C42.76%201.16%202.079%2042.087.068%2092.284-1.944%20147.004%2041.195%20192%2095.063%20192c29.951%200%2056.774-14.019%2074.208-35.952%201.565-2.035%201.341-4.974-.67-6.557Z%22%20fill%3D%22url(%23b)%22%2F%3E%3Cellipse%20fill%3D%22%23006ad4%22%20cx%3D%22158.542%22%20cy%3D%2259.046%22%20rx%3D%2221.458%22%20ry%3D%2221.707%22%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E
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
      if (!corruptWarned) {
        corruptWarned = true;
        console.warn('「阿里云效代码管理」本地标签数据损坏，已按空数据继续：', error);
      }
      return {};
    }
  }

  /**
   * 写本地存储：值与当前存储相同时跳过；读取失败（存储被禁用）或超配额
   * 时同样不能让轮询每拍抛错，只警告一次
   */
  function writeStore(next) {
    try {
      if (localStorage.getItem(storageKey) === next) {
        return;
      }
      localStorage.setItem(storageKey, next);
    } catch (error) {
      if (!writeWarned) {
        writeWarned = true;
        console.warn('「阿里云效代码管理」本地标签写入失败，本轮数据未保存：', error);
      }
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
    const next = Object.create(null);
    for (const [sha, tags] of Object.entries(repoData)) {
      const kept = tags.filter((tag) => !rows.some((row) => row.tag === tag));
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
    const merged = mergeTagRows(readRepoData(data, info.repoKey), rows);
    writeStore(JSON.stringify({ ...data, [info.repoKey]: merged }));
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
      commitCache = {
        store: data,
        repoKey: info.repoKey,
        repoData: readRepoData(data, info.repoKey),
        rows: new WeakMap(),
      };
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

  const runOperations = () => {
    const operations = [saveTags, markCommits];

    for (const operation of operations) {
      try {
        operation();
      } catch (error) {
        console.error('「阿里云效代码管理」' + operation.name + ' 运行错误：');
        console.error(error);
      }
    }
  };

  const timer = setInterval(runOperations, 200);
  window.addEventListener('beforeunload', () => {
    clearInterval(timer);
  });

  // 测试钩子：浏览器中 __CODEUP_TEST__ 不存在，此分支永不执行
  if (window.__CODEUP_TEST__) {
    window.__CODEUP_TEST__.hooks = { getPageInfo, mergeTagRows, matchTags, saveTags, markCommits };
  }
})();
