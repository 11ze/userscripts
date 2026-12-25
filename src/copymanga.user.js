// ==UserScript==
// @name         拷贝漫画优化
// @namespace    https://github.com/11ze
// @version      0.0.3
// @description  2026-12-25 书架页记录每部漫画上次点击时的最新一话，为未读/有更新项显示右下角夹页书签带标识并支持跨分页一键全部标为已读
// @author       11ze
// @license      MIT
// @match        https://www.copy5000.com/web/person/*
// @match        https://www.2026copy.com/web/person/*
// @noframes
// @icon         https://s3.mangafunb.fun/static/free.ico
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// ==/UserScript==

(function () {
  'use strict';

  const GM_KEY = 'copymangaShujiaChapters';
  const MIRROR_KEY = 'copymanga-shujia-chapters-11ze';
  const SHUJIA_PATH_RE = /^\/web\/person\/shujia\/?$/;
  const COMIC_PATH_RE = /^\/comic\/[^/?#]+/;
  const CHAPTER_PATH_RE = /^\/comic\/([^/?#]+)\/chapter\/([^/?#]+)/;

  const ACTION_BAR_SELECTOR = '.shujialiulan > section.collectAction';
  const LIST_SELECTOR = '.shujialiulan .man_';
  const CARD_SELECTOR = '.shujialiulan .man_ section';
  const LIST_CLASS = 'copymanga-11ze-list';
  const UNREAD_CLASS = 'copymanga-11ze-unread';
  const MARK_ALL_CLASS = 'copymanga-11ze-mark-all';
  const TOAST_CLASS = 'copymanga-11ze-toast';
  const MARK_ALL_DEFAULT_TEXT = '全部标为已读';
  const COLLECT_API_PATH = '/api/v3/member/collect/comics';
  const DEFAULT_PAGE_LIMIT = 50;
  const DEFAULT_MAX_PAGES = 200;
  const DEFAULT_TIMEOUT_MS = 15000;
  const TOAST_DURATION_MS = 2500;

  const UNREAD_CORNER_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40">'
    + '<defs>'
    + '<clipPath id="rbClip"><rect x="0" y="0" width="40" height="40" rx="4"/></clipPath>'
    + '<linearGradient id="rbFill" x1="0" y1="1" x2="1" y2="0">'
    + '<stop offset="0%" stop-color="#be123c"/>'
    + '<stop offset="50%" stop-color="#e11d48"/>'
    + '<stop offset="100%" stop-color="#be123c"/>'
    + '</linearGradient>'
    + '</defs>'
    + '<g clip-path="url(#rbClip)">'
    + '<polygon points="40,10.5 40,25.5 25.5,40 10.5,40" fill="#be123c" opacity="0.16"/>'
    + '<polygon points="40,8.5 40,23.5 23.5,40 8.5,40" fill="url(#rbFill)"/>'
    + '<line x1="39.5" y1="9.6" x2="9.6" y2="39.5" stroke="#ffffff" stroke-opacity="0.28" stroke-width="0.7"/>'
    + '<line x1="39.5" y1="22.4" x2="22.4" y2="39.5" stroke="#be123c" stroke-opacity="0.35" stroke-width="0.7"/>'
    + '<line x1="39" y1="16" x2="16" y2="39" stroke="#ffe4e6" stroke-opacity="0.92" stroke-width="0.9" stroke-dasharray="2.4 2.2"/>'
    + '<path d="M 33.4 30.8 L 36 33.4 L 33.4 36 L 30.8 33.4 Z" fill="#e11d48" fill-opacity="0.88"/>'
    + '</g>'
    + '</svg>';
  const UNREAD_CORNER_BG = `url("data:image/svg+xml,${encodeURIComponent(UNREAD_CORNER_SVG)}")`;

  const STYLE_CSS = `
    .${LIST_CLASS} {
      row-gap: 16px;
    }
    ${LIST_SELECTOR}.${LIST_CLASS} section {
      padding-bottom: 0;
    }
    ${LIST_SELECTOR}.${LIST_CLASS} section :has(> a[href*="/chapter/"]) {
      flex-wrap: wrap;
    }
    ${LIST_SELECTOR}.${LIST_CLASS} section a[href*="/chapter/"] {
      display: block;
      width: 100%;
      box-sizing: border-box;
      margin-top: 2px;
      margin-left: 0;
      padding-left: 0;
      padding-right: 30px;
      white-space: normal;
      overflow-wrap: break-word;
    }
    ${CARD_SELECTOR}.${UNREAD_CLASS} {
      position: relative;
    }
    ${CARD_SELECTOR}.${UNREAD_CLASS}::before {
      content: '';
      position: absolute;
      right: 0;
      bottom: 6px;
      z-index: 2;
      width: 36px;
      height: 36px;
      background: ${UNREAD_CORNER_BG} no-repeat right bottom / contain;
      pointer-events: none;
    }
    .${MARK_ALL_CLASS} {
      margin-left: 16px;
      height: 40px;
      padding: 0 16px;
      border: 1px solid #dcdfe6;
      border-radius: 4px;
      background: #fff;
      color: #606266;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
      vertical-align: middle;
    }
    .${MARK_ALL_CLASS}:hover:not(:disabled) {
      border-color: #c6e2ff;
      background: #ecf5ff;
      color: #409eff;
    }
    .${MARK_ALL_CLASS}:disabled {
      cursor: not-allowed;
      opacity: 0.65;
    }
    .${TOAST_CLASS} {
      position: fixed;
      left: 50%;
      bottom: 36px;
      transform: translateX(-50%);
      z-index: 10001;
      padding: 10px 18px;
      border-radius: 6px;
      background: rgba(28, 30, 36, 0.92);
      color: #fff;
      font-size: 14px;
      line-height: 1.4;
      max-width: calc(100vw - 32px);
      width: max-content;
      pointer-events: none;
    }
  `;

  function isValidEntry(entry) {
    return Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry)
      && typeof entry.chapterId === 'string' && entry.chapterId.length > 0
      && typeof entry.at === 'number' && Number.isFinite(entry.at);
  }

  function filterRecords(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    for (const [key, entry] of Object.entries(raw)) {
      if (!key) continue;
      if (isValidEntry(entry)) {
        out[key] = { chapterId: entry.chapterId, at: entry.at };
      }
    }
    return out;
  }

  // 同时间戳时 GM 优先，与 agedm 双存裁决保持一致，避免跨设备导入后回弹
  function mergeRecords(base, override) {
    const out = { ...base };
    for (const [key, entry] of Object.entries(override)) {
      const existing = Object.hasOwn(out, key) ? out[key] : null;
      if (!existing || entry.at >= existing.at) {
        out[key] = entry;
      }
    }
    return out;
  }

  function recordsEqual(a, b) {
    if (!a || !b) return false;
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    for (const key of keysA) {
      if (!Object.hasOwn(b, key)) return false;
      const ea = a[key];
      const eb = b[key];
      if (ea.chapterId !== eb.chapterId || ea.at !== eb.at) return false;
    }
    return true;
  }

  // 双存镜像：Tampermonkey 整库导入会覆盖 GM，本机 localStorage 镜像可保留另一台设备的记录
  const chapterStore = {
    load() {
      let gm = null;
      try {
        gm = filterRecords(GM_getValue(GM_KEY, null));
      } catch {
        // GM 读异常视同无键，镜像仍可恢复
      }
      let mirror = null;
      try {
        mirror = filterRecords(JSON.parse(localStorage.getItem(MIRROR_KEY)));
      } catch {
        // 镜像损坏视同无键
      }
      if (!gm && !mirror) return {};
      const winner = mergeRecords(mirror ?? {}, gm ?? {});
      if (!recordsEqual(gm, winner) || !recordsEqual(mirror, winner)) {
        this.save(winner);
      }
      return winner;
    },
    save(value) {
      let saved = true;
      try {
        GM_setValue(GM_KEY, value);
      } catch {
        saved = false;
      }
      try {
        localStorage.setItem(MIRROR_KEY, JSON.stringify(value));
      } catch {
        // localStorage 不可写时降级只写 GM
      }
      return saved;
    },
  };

  function markManyRead(entries, at) {
    const records = chapterStore.load();
    for (const { pathWord, chapterId } of entries) {
      if (!Object.hasOwn(records, pathWord) || at >= records[pathWord].at) {
        records[pathWord] = { chapterId, at };
      }
    }
    const saved = chapterStore.save(records);
    return { records, saved };
  }

  function markComicRead(pathWord, chapterId, at) {
    return markManyRead([{ pathWord, chapterId }], at);
  }

  function isShujiaPage(pathname) {
    return typeof pathname === 'string' && SHUJIA_PATH_RE.test(pathname);
  }

  function decodeSegment(value) {
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  function extractPathname(href) {
    if (typeof href !== 'string' || !href) return null;
    if (/^https?:\/\//i.test(href)) {
      try {
        return new URL(href).pathname;
      } catch {
        return null;
      }
    }
    return href.split(/[?#]/, 1)[0];
  }

  function isComicHref(href) {
    const pathname = extractPathname(href);
    return Boolean(pathname && COMIC_PATH_RE.test(pathname));
  }

  function parseChapterHref(href) {
    const pathname = extractPathname(href);
    if (!pathname) return null;
    const match = pathname.match(CHAPTER_PATH_RE);
    if (!match) return null;
    return {
      pathWord: decodeSegment(match[1]),
      chapterId: decodeSegment(match[2]),
    };
  }

  function parseCardInfo(card) {
    if (!card) return null;
    for (const anchor of card.querySelectorAll('a')) {
      const info = parseChapterHref(anchor.getAttribute('href'));
      if (info) return info;
    }
    return null;
  }

  function isCardUnread(records, pathWord, chapterId) {
    return !Object.hasOwn(records, pathWord) || records[pathWord].chapterId !== chapterId;
  }

  function clearCardUnread(card) {
    if (card.classList.contains(UNREAD_CLASS)) {
      card.classList.remove(UNREAD_CLASS);
    }
  }

  function syncCard(card, records) {
    const info = parseCardInfo(card);
    if (!info || !isCardUnread(records, info.pathWord, info.chapterId)) {
      clearCardUnread(card);
      return;
    }
    if (!card.classList.contains(UNREAD_CLASS)) {
      card.classList.add(UNREAD_CLASS);
    }
  }

  function readCookieToken(cookieStr) {
    if (typeof cookieStr !== 'string' || !cookieStr) return '';
    const match = cookieStr.match(/(?:^|;\s*)token=([^;]*)/);
    if (!match) return '';
    return decodeSegment(match[1]);
  }

  async function fetchCollectPage({ fetchFn, token, limit, offset, timeoutMs }) {
    const url = `${COLLECT_API_PATH}?limit=${limit}&offset=${offset}&free_type=1&ordering=-datetime_modifier`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(url, {
        credentials: 'include',
        headers: {
          Authorization: `Token ${token}`,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`请求失败（HTTP ${res.status}）`);
      }
      const data = await res.json();
      if (!data || data.code !== 200 || !Array.isArray(data.results?.list)) {
        const detail = data?.message || data?.code || '响应格式异常';
        throw new Error(`接口返回异常（${detail}）`);
      }
      return data.results;
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchAllCollectChapters({ fetchFn, token, limit, maxPages, timeoutMs, onProgress }) {
    if (!token) {
      throw new Error('未检测到登录状态（缺少 token）');
    }
    const entries = [];
    let offset = 0;
    let total = 0;
    let pages = 0;

    while (true) {
      const results = await fetchCollectPage({ fetchFn, token, limit, offset, timeoutMs });
      const list = results.list;
      total = typeof results.total === 'number' ? results.total : offset + list.length;
      for (const item of list) {
        const pathWord = item?.comic?.path_word;
        const chapterId = item?.comic?.last_chapter_id;
        if (typeof pathWord === 'string' && pathWord && typeof chapterId === 'string' && chapterId) {
          entries.push({ pathWord, chapterId });
        }
      }
      offset += list.length;
      pages += 1;
      if (onProgress) onProgress({ loaded: offset, total });
      if (list.length === 0 || offset >= total) break;
      if (pages >= maxPages) {
        throw new Error(`超出最大分页上限（${maxPages} 页）`);
      }
    }
    return entries;
  }

  let toastTimer = null;
  function clearToast() {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    const toast = document.body.querySelector(`.${TOAST_CLASS}`);
    if (toast) toast.remove();
  }

  function showToast(message) {
    let toast = document.body.querySelector(`.${TOAST_CLASS}`);
    if (!toast) {
      toast = document.createElement('div');
      toast.className = TOAST_CLASS;
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastTimer = null;
      toast.remove();
    }, TOAST_DURATION_MS);
  }

  let markAllRunning = false;
  let markAllStatus = '';
  let observer = null;

  function syncMarkAllButton(btn) {
    const nextText = markAllRunning ? markAllStatus : MARK_ALL_DEFAULT_TEXT;
    if (btn.disabled !== markAllRunning) btn.disabled = markAllRunning;
    if (btn.textContent !== nextText) btn.textContent = nextText;
  }

  async function handleMarkAllClick() {
    if (markAllRunning) return;
    const startedAt = Date.now();
    markAllRunning = true;
    markAllStatus = '读取中...';
    const initialBtn = document.querySelector(`.${MARK_ALL_CLASS}`);
    if (initialBtn) syncMarkAllButton(initialBtn);

    try {
      const token = readCookieToken(document.cookie);
      const entries = await fetchAllCollectChapters({
        fetchFn: fetch,
        token,
        limit: DEFAULT_PAGE_LIMIT,
        maxPages: DEFAULT_MAX_PAGES,
        timeoutMs: DEFAULT_TIMEOUT_MS,
        onProgress: ({ loaded, total }) => {
          markAllStatus = `读取中 ${loaded}/${total}`;
          const currentBtn = document.querySelector(`.${MARK_ALL_CLASS}`);
          if (currentBtn) syncMarkAllButton(currentBtn);
        },
      });
      if (entries.length === 0) {
        syncPage();
        if (isShujiaPage(location.pathname)) {
          showToast('书架暂无可标记的漫画');
        }
        return;
      }
      const { saved } = markManyRead(entries, startedAt);
      syncPage();
      if (isShujiaPage(location.pathname)) {
        showToast(saved ? `已将 ${entries.length} 部漫画标为已读` : `已标记 ${entries.length} 部漫画，但 GM 保存失败`);
      }
    } catch (error) {
      if (isShujiaPage(location.pathname)) {
        const reason = error?.message || String(error);
        showToast(`全部标为已读失败：${reason}`);
      }
    } finally {
      markAllRunning = false;
      markAllStatus = '';
      const currentBtn = document.querySelector(`.${MARK_ALL_CLASS}`);
      if (currentBtn) syncMarkAllButton(currentBtn);
    }
  }

  function ensureMarkAllButton() {
    const actionBar = document.querySelector(ACTION_BAR_SELECTOR);
    if (!actionBar) return null;
    const existing = actionBar.querySelector(`.${MARK_ALL_CLASS}`);
    if (existing) {
      syncMarkAllButton(existing);
      return existing;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = MARK_ALL_CLASS;
    syncMarkAllButton(btn);
    btn.addEventListener('click', handleMarkAllClick);
    actionBar.appendChild(btn);
    return btn;
  }

  function cleanupPage() {
    clearToast();
    for (const list of document.querySelectorAll(`.${LIST_CLASS}`)) {
      list.classList.remove(LIST_CLASS);
    }
    for (const btn of document.querySelectorAll(`.${MARK_ALL_CLASS}`)) {
      btn.remove();
    }
    for (const card of document.querySelectorAll(`${CARD_SELECTOR}.${UNREAD_CLASS}`)) {
      clearCardUnread(card);
    }
  }

  function syncPage() {
    try {
      if (!isShujiaPage(location.pathname)) {
        cleanupPage();
        return;
      }
      ensureMarkAllButton();
      for (const list of document.querySelectorAll(LIST_SELECTOR)) {
        if (!list.classList.contains(LIST_CLASS)) {
          list.classList.add(LIST_CLASS);
        }
      }
      const records = chapterStore.load();
      for (const card of document.querySelectorAll(CARD_SELECTOR)) {
        syncCard(card, records);
      }
    } finally {
      // 清掉脚本自身同步产生的 DOM 变更记录，避免无意义二次回调
      observer?.takeRecords();
    }
  }

  function handleCardPointer(event) {
    if (event.type === 'click' && event.button !== undefined && event.button !== 0) return;
    if (event.type === 'auxclick' && event.button !== 1) return;
    if (!isShujiaPage(location.pathname)) return;
    const target = event.target?.closest ? event.target : event.target?.parentElement;
    if (!target || !target.closest) return;
    const anchor = target.closest('a');
    if (!anchor || !isComicHref(anchor.getAttribute('href'))) return;
    const card = anchor.closest(CARD_SELECTOR);
    if (!card) return;
    const info = parseCardInfo(card);
    if (!info) return;
    const { records, saved } = markComicRead(info.pathWord, info.chapterId, Date.now());
    if (!saved) {
      showToast('已读记录保存失败，请稍后重试');
      syncCard(card, chapterStore.load());
      return;
    }
    syncCard(card, records);
  }

  let syncScheduled = false;
  function scheduleSync() {
    if (syncScheduled) return;
    syncScheduled = true;
    queueMicrotask(() => {
      syncScheduled = false;
      syncPage();
    });
  }

  function handleVisibilityChange() {
    if (!document.hidden) scheduleSync();
  }

  GM_addStyle(STYLE_CSS);
  document.addEventListener('click', handleCardPointer);
  document.addEventListener('auxclick', handleCardPointer);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('popstate', scheduleSync);
  window.addEventListener('hashchange', scheduleSync);

  syncPage();

  // Vue 2 挂载时会替换原 #person 节点，直接观察 body 避免绑定失效；
  // 监听 href 属性变化，覆盖点站点「刷新列表」时按 key 原地复用节点更新章节链接的场景
  const observeRoot = document.body || document.documentElement;
  if (observeRoot) {
    observer = new MutationObserver(scheduleSync);
    observer.observe(observeRoot, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href'],
    });
  }

  if (window.__COPYMANGA_TEST__) {
    window.__COPYMANGA_TEST__.hooks = {
      isShujiaPage,
      parseChapterHref,
      parseCardInfo,
      isCardUnread,
      filterRecords,
      mergeRecords,
      loadRecords: () => chapterStore.load(),
      markComicRead,
      markManyRead,
      syncPage,
      readCookieToken,
      fetchAllCollectChapters,
    };
  }
})();
