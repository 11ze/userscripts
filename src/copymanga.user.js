// ==UserScript==
// @name         拷贝漫画优化
// @namespace    https://github.com/11ze
// @version      0.0.6
// @description  2027-01-02 隐藏个人中心顶部蓝条与底部版权栏，书架页记录每部漫画上次点击时的最新一话，为未读/有更新项显示整卡浅红柔光晕边并支持跨分页一键全部标为已读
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
  const PERSON_PATH_RE = /^\/web\/person(?:\/|$)/;
  const SHUJIA_PATH_RE = /^\/web\/person\/shujia\/?$/;
  const COMIC_PATH_RE = /^\/comic\/[^/?#]+/;
  const CHAPTER_PATH_RE = /^\/comic\/([^/?#]+)\/chapter\/([^/?#]+)/;

  const ACTION_BAR_SELECTOR = '.shujialiulan > section.collectAction';
  const LIST_SELECTOR = '.shujialiulan .man_';
  const CARD_SELECTOR = '.shujialiulan .man_ section';
  const PERSON_CLASS = 'copymanga-11ze-person';
  const LIST_CLASS = 'copymanga-11ze-list';
  const LIST_CARD_SELECTOR = `${LIST_SELECTOR}.${LIST_CLASS} section`;
  const UNREAD_CLASS = 'copymanga-11ze-unread';
  const MARK_ALL_CLASS = 'copymanga-11ze-mark-all';
  const TOAST_CLASS = 'copymanga-11ze-toast';
  const MARK_ALL_DEFAULT_TEXT = '全部标为已读';
  const COLLECT_API_PATH = '/api/v3/member/collect/comics';
  const DEFAULT_PAGE_LIMIT = 50;
  const DEFAULT_MAX_PAGES = 200;
  const DEFAULT_TIMEOUT_MS = 15000;
  const TOAST_DURATION_MS = 2500;

  const PERSON_STYLE_CSS = `
    html.${PERSON_CLASS} #header,
    html.${PERSON_CLASS} footer.footer {
      display: none !important;
    }
  `;

  const SHUJIA_STYLE_CSS = `
    ${LIST_SELECTOR}.${LIST_CLASS} {
      box-sizing: border-box;
      padding: 12px;
      row-gap: 16px;
    }
    ${LIST_CARD_SELECTOR} {
      box-sizing: border-box;
      padding: 8px !important;
      height: auto !important;
      border-radius: 8px;
      transition: box-shadow 150ms ease;
    }
    ${LIST_CARD_SELECTOR} > :first-child {
      margin-top: 0 !important;
    }
    ${LIST_CARD_SELECTOR} > :last-child {
      margin-bottom: 0 !important;
      padding-bottom: 0 !important;
    }
    ${LIST_CARD_SELECTOR} a[href*="/comic/"] img {
      display: block;
      width: 100%;
      max-width: 100%;
      border-radius: 4px;
      object-fit: cover;
    }
    ${CARD_SELECTOR}.${UNREAD_CLASS} {
      box-shadow: 0 0 0 1px rgba(225, 29, 72, 0.42), 0 0 0 3px rgba(244, 63, 94, 0.09), 0 4px 12px rgba(225, 29, 72, 0.14);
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

  function matchesStoredRecords(raw, expected) {
    if (raw === expected) return true;
    const expectedKeys = Object.keys(expected);
    if (raw === null) return expectedKeys.length === 0;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const rawKeys = Object.keys(raw);
    if (rawKeys.length !== expectedKeys.length) return false;
    for (const key of expectedKeys) {
      if (!Object.hasOwn(raw, key)) return false;
      const a = raw[key];
      const b = expected[key];
      if (!a || typeof a !== 'object' || Array.isArray(a)) return false;
      if (a.chapterId !== b.chapterId || a.at !== b.at) return false;
    }
    return true;
  }

  // 双存镜像：Tampermonkey 整库导入会覆盖 GM，本机 localStorage 镜像可保留另一台设备的记录
  const chapterStore = (() => {
    const cache = {
      gmRef: undefined,
      mirrorRaw: undefined,
      winner: null,
      valid: false,
    };

    function setCache(gmRef, mirrorRaw, winner, valid) {
      cache.gmRef = gmRef;
      cache.mirrorRaw = mirrorRaw;
      cache.winner = winner;
      cache.valid = valid;
    }

    return {
      load() {
        let gm = null;
        let gmReadable = true;
        try {
          gm = GM_getValue(GM_KEY, null);
        } catch {
          gmReadable = false;
        }
        let mirrorRaw = null;
        let mirrorReadable = true;
        try {
          mirrorRaw = localStorage.getItem(MIRROR_KEY);
        } catch {
          mirrorReadable = false;
        }
        if (
          cache.valid
          && gmReadable
          && mirrorReadable
          && mirrorRaw === cache.mirrorRaw
          && (gm === cache.gmRef || matchesStoredRecords(gm, cache.winner))
        ) {
          return cache.winner;
        }
        const gmFiltered = gmReadable ? filterRecords(gm) : null;
        let mirrorFiltered = null;
        if (mirrorReadable && mirrorRaw !== null) {
          try {
            mirrorFiltered = filterRecords(JSON.parse(mirrorRaw));
          } catch {
            // 镜像损坏视同无键
          }
        }
        if (!gmFiltered && !mirrorFiltered) {
          const empty = {};
          setCache(gm, mirrorRaw, empty, gmReadable && mirrorReadable);
          return empty;
        }
        const winner = mergeRecords(mirrorFiltered ?? {}, gmFiltered ?? {});
        if (!recordsEqual(gmFiltered, winner) || !recordsEqual(mirrorFiltered, winner)) {
          this.save(winner);
        } else {
          setCache(gm, mirrorRaw, winner, gmReadable && mirrorReadable);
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
        let serialized = null;
        try {
          serialized = JSON.stringify(value);
          localStorage.setItem(MIRROR_KEY, serialized);
        } catch {
          serialized = null;
        }
        if (saved && serialized !== null) {
          setCache(value, serialized, value, true);
        } else {
          cache.valid = false;
        }
        return saved;
      },
    };
  })();

  function markManyRead(entries, at) {
    const records = { ...chapterStore.load() };
    for (const { pathWord, chapterId } of entries) {
      if (!Object.hasOwn(records, pathWord) || at >= records[pathWord].at) {
        records[pathWord] = { chapterId, at };
      }
    }
    const saved = chapterStore.save(records);
    return { records, saved };
  }

  function isPersonPage(pathname) {
    return typeof pathname === 'string' && PERSON_PATH_RE.test(pathname);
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

  const cardInfoCache = new WeakMap();

  function parseCardInfo(card) {
    if (!card) return null;
    if (typeof card.querySelector === 'function') {
      const chapterAnchor = card.querySelector('a[href*="/chapter/"]');
      if (chapterAnchor) {
        const href = chapterAnchor.getAttribute('href');
        const cached = cardInfoCache.get(card);
        if (cached && cached.href === href) return cached.info;
        const info = parseChapterHref(href);
        if (info) {
          cardInfoCache.set(card, { href, info });
          return info;
        }
      }
    }
    for (const anchor of card.querySelectorAll('a')) {
      const href = anchor.getAttribute('href');
      const info = parseChapterHref(href);
      if (info) {
        cardInfoCache.set(card, { href, info });
        return info;
      }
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

  function refreshMarkAllButton() {
    const btn = document.querySelector(`.${MARK_ALL_CLASS}`);
    if (btn) syncMarkAllButton(btn);
  }

  function showShujiaToast(message) {
    if (isShujiaPage(location.pathname)) showToast(message);
  }

  async function handleMarkAllClick() {
    if (markAllRunning) return;
    const startedAt = Date.now();
    markAllRunning = true;
    markAllStatus = '读取中...';
    refreshMarkAllButton();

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
          refreshMarkAllButton();
        },
      });
      if (entries.length === 0) {
        syncPage();
        showShujiaToast('书架暂无可标记的漫画');
        return;
      }
      const { saved } = markManyRead(entries, startedAt);
      syncPage();
      showShujiaToast(saved ? `已将 ${entries.length} 部漫画标为已读` : `已标记 ${entries.length} 部漫画，但 GM 保存失败`);
    } catch (error) {
      const reason = error?.message || String(error);
      showShujiaToast(`全部标为已读失败：${reason}`);
    } finally {
      markAllRunning = false;
      markAllStatus = '';
      refreshMarkAllButton();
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

  let hasInjectedUi = false;

  function cleanupPage() {
    clearToast();
    if (!hasInjectedUi) return;
    hasInjectedUi = false;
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
      hasInjectedUi = true;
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
    const { records, saved } = markManyRead([info], Date.now());
    if (!saved) {
      showToast('已读记录保存失败，请稍后重试');
      syncCard(card, chapterStore.load());
      return;
    }
    syncCard(card, records);
  }

  let syncScheduled = false;

  function scheduleSync() {
    if (document.hidden || syncScheduled) return;
    syncScheduled = true;
    queueMicrotask(() => {
      syncScheduled = false;
      if (document.hidden) return;
      syncPage();
    });
  }

  function isOwnUiNode(node) {
    if (!node) return false;
    const el = node.classList ? node : node.parentElement;
    if (!el || !el.classList) return false;
    if (el.classList.contains(TOAST_CLASS) || el.classList.contains(MARK_ALL_CLASS)) return true;
    return typeof el.closest === 'function' && Boolean(el.closest(`.${TOAST_CLASS}, .${MARK_ALL_CLASS}`));
  }

  function areAllOwnNodes(nodes) {
    for (let i = 0; i < nodes.length; i++) {
      if (!isOwnUiNode(nodes[i])) return false;
    }
    return true;
  }

  function isOwnMutationRecord(record) {
    if (isOwnUiNode(record.target)) return true;
    if (record.type !== 'childList') return false;
    const added = record.addedNodes;
    const removed = record.removedNodes;
    const hasAdded = Boolean(added && added.length > 0);
    const hasRemoved = Boolean(removed && removed.length > 0);
    if (!hasAdded && !hasRemoved) return false;
    if (hasAdded && !areAllOwnNodes(added)) return false;
    if (hasRemoved && !areAllOwnNodes(removed)) return false;
    return true;
  }

  function handleMutations(records) {
    if (Array.isArray(records) && records.length > 0) {
      let hasExternal = false;
      for (let i = 0; i < records.length; i++) {
        if (!isOwnMutationRecord(records[i])) {
          hasExternal = true;
          break;
        }
      }
      if (!hasExternal) return;
    }
    scheduleSync();
  }

  function handleVisibilityChange() {
    if (!document.hidden) {
      scheduleSync();
    }
  }

  const injectedStyles = new Set();

  function ensureStyle(css) {
    if (injectedStyles.has(css)) return;
    injectedStyles.add(css);
    GM_addStyle(css);
  }

  function syncPersonClass(active) {
    const root = document.documentElement;
    if (!root?.classList) return;
    if (active) {
      if (!root.classList.contains(PERSON_CLASS)) root.classList.add(PERSON_CLASS);
      return;
    }
    if (root.classList.contains(PERSON_CLASS)) root.classList.remove(PERSON_CLASS);
  }

  function ensureObserver() {
    if (observer) return;
    // Vue 2 挂载时会替换原 #person 节点，直接观察 body 避免绑定失效；
    // 监听 href 属性变化，覆盖点站点「刷新列表」时按 key 原地复用节点更新章节链接的场景
    const observeRoot = document.body || document.documentElement;
    if (!observeRoot || typeof MutationObserver !== 'function') return;
    observer = new MutationObserver(handleMutations);
    observer.observe(observeRoot, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href'],
    });
  }

  function stopObserver() {
    if (!observer) return;
    observer.disconnect();
    observer = null;
  }

  function syncRoute(immediate) {
    const onPerson = isPersonPage(location.pathname);
    syncPersonClass(onPerson);
    if (onPerson) {
      ensureStyle(PERSON_STYLE_CSS);
    }
    if (isShujiaPage(location.pathname)) {
      ensureStyle(SHUJIA_STYLE_CSS);
      ensureObserver();
      if (document.hidden) return;
      if (immediate) syncPage();
      else scheduleSync();
      return;
    }
    stopObserver();
    cleanupPage();
  }

  function handleRouteChange() {
    syncRoute(false);
  }

  document.addEventListener('click', handleCardPointer);
  document.addEventListener('auxclick', handleCardPointer);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('popstate', handleRouteChange);
  window.addEventListener('hashchange', handleRouteChange);
  window.navigation?.addEventListener?.('currententrychange', handleRouteChange);

  syncRoute(true);

  if (window.__COPYMANGA_TEST__) {
    window.__COPYMANGA_TEST__.hooks = {
      isPersonPage,
      isShujiaPage,
      parseChapterHref,
      parseCardInfo,
      isCardUnread,
      filterRecords,
      mergeRecords,
      loadRecords: () => chapterStore.load(),
      markManyRead,
      syncPage,
      readCookieToken,
      fetchAllCollectChapters,
    };
  }
})();
