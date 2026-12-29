// ==UserScript==
// @name         哔哩哔哩优化
// @namespace    https://github.com/11ze
// @version      0.0.23
// @description  2026-11-22 保留直播标题右侧福袋入口
// @author       11ze
// @match        https://live.bilibili.com/*
// @match        https://www.bilibili.com/*
// @match        https://t.bilibili.com/*
// @noframes
// @icon         https://www.bilibili.com/favicon.ico
// @grant        GM_addStyle
// @run-at       document-start
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  let css = `
    /* 新版反馈 */
    .feed_back {
      display: none !important;
    }

    /* 首页 adblock 提示 */
    .adblock-tips {
      display: none !important;
    }
  `;

  // 直播
  if (window.location.href.includes('live.bilibili.com')) {
    const LIVE_ROOM_PATH_RE = /^\/(?:blanc\/)?\d+\/?$/;
    const isLiveRoomPage = () => LIVE_ROOM_PATH_RE.test(window.location.pathname);
    // 顶部导航只在直播间路径（/12345、/blanc/12345）精简；
    // 直播首页、分区页等共用同一导航，随路由动态挂载/移除避免误伤
    const LIVE_ROOM_NAV_CSS = `
      /* 顶部导航只留站点 logo，分类、首页、直播、更多全部隐藏 */
      #main-ctnr .nav-items-ctnr,
      #main-ctnr .entry-title,
      #main-ctnr .showmore-link {
        display: none !important;
      }
    `;

    css += `
      /* 提示送礼物 */
      .function_card_container {
        display: none !important;
      }

      /* 顶部右边的小轮播图 */
      .activity-gather-entry.activity-entry.s-activity-entry {
        display: none !important;
      }

      /* 购物车提示 */
      .shop-popover {
        display: none !important;
      }

      /* 直播下方轮播图 */
      .left-container > .flip-view.p-relative.over-hidden {
        display: none !important;
      }

      /* 直播间背景图 */
      #room-background-vm {
        display: none !important;
      }

      /* 头像框 */
      .blive-avatar-pendant {
        display: none !important;
      }

      /* 标题独占中栏剩余宽度，不挤压左侧主播信息 */
      #head-info-vm .header-left {
        flex: 0 0 auto;
      }

      /* head-info 中栏注入的完整直播间标题（超长时最多两行） */
      #head-info-vm .bili-11ze-live-title {
        flex: 1 1 auto;
        min-width: 0;
        margin: 0;
        padding: 0 4px 0 12px;
        word-break: break-word;
        font-size: 14px;
        line-height: 1.4;
        color: inherit;
        text-align: left;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
      }

      /* 新版直播窗口顶部右侧的活动入口、人气榜、节目单（保留注入的标题和福袋入口） */
      #head-info-vm .header-center > :not(.bili-11ze-live-title):not(.anchor-lottery-center-entry) {
        display: none !important;
      }
      #head-info-vm .header-right {
        display: none !important;
      }

      /* 主播信息卡：公告在上、简介在下，隐藏荣誉标签并取消固定高度 */
      .bili-11ze-room-detail-ready .room-info-cntr {
        height: auto !important;
      }
      .bili-11ze-room-detail-ready .room-info-cntr .tabs-ctnr {
        display: none !important;
      }
      .bili-11ze-room-detail-ready .room-info-cntr .content-wrapper {
        height: auto !important;
        max-height: none !important;
        overflow: visible !important;
      }
      .bili-11ze-room-detail-ready .room-info-cntr .content-wrapper .button-edit {
        position: static !important;
        display: flex;
        justify-content: space-between;
        width: auto !important;
        height: auto !important;
        margin-top: 8px;
      }
      .bili-11ze-room-detail-ready .room-info-cntr .content-wrapper .button-edit > * {
        position: static !important;
      }
      .bili-11ze-room-intro {
        margin: 12px 16px 0;
        padding-top: 12px;
        border-top: 1px solid var(--Ga2, #e3e5e7);
        color: var(--Ga9, #61666d);
        font-size: 14px;
        line-height: 21px;
        word-break: break-word;
      }
      .bili-11ze-room-announce-title,
      .bili-11ze-room-intro-title {
        margin-bottom: 6px;
        color: var(--text1, #18191c);
        font-size: 14px;
        font-weight: 500;
      }
      .bili-11ze-room-intro-tags {
        margin-bottom: 6px;
        color: var(--Ga10_t, #9499a0);
      }
      .bili-11ze-room-intro-tags span {
        margin-right: 12px;
      }
      .bili-11ze-room-intro-text {
        white-space: pre-line;
      }

      /* 直播窗口右上角的活动和更多设置（旧版布局） */
      .right-dynamic-modules {
        display: none !important;
      }
      .right-fixed-modules {
        display: none !important;
      }

      /* 右侧悬浮栏的「实验室」与「关注（推荐）」入口 */
      #sidebar-vm .side-bar-btn[data-upgrade-intro="Laboratory"],
      #sidebar-vm .side-bar-btn[data-upgrade-intro="Follow"] {
        display: none !important;
      }
      /* 按钮隐藏后容器仍占位，别让空白容器拦住鼠标；按钮本身保留可点 */
      #sidebar-vm .side-bar-cntr {
        pointer-events: none;
      }
      #sidebar-vm .side-bar-btn {
        pointer-events: auto;
      }

      /* 直播窗口左上角的入团和舰长 */
      .follow-ctnr.p-relative {
        display: none !important;
      }
    `;

    // 从 document.title 剥离出纯直播间标题：去站点后缀 + 去主播名（标题含「 - 」也安全）
    const extractLiveTitle = (rawTitle) => {
      const head = rawTitle.replace(/\s*-\s*哔哩哔哩直播[\s\S]*$/i, '').trim();
      const idx = head.lastIndexOf(' - ');
      return idx > -1 ? head.slice(0, idx).trim() : head;
    };

    // 直播间完整标题显示到 head-info 中栏（SPA 动态加载，事件驱动注入）
    let lastRawTitle = null;
    let lastLiveTitle = '';
    const injectLiveTitle = () => {
      try {
        const raw = document.title.trim();
        const center = document.querySelector('#head-info-vm .header-center');
        if (!center) return null;
        if (raw !== lastRawTitle) {
          lastRawTitle = raw;
          lastLiveTitle = extractLiveTitle(raw);
        }
        if (!lastLiveTitle) return center;
        let el = center.querySelector('.bili-11ze-live-title');
        if (!el) {
          el = document.createElement('div');
          el.className = 'bili-11ze-live-title';
          center.prepend(el);
        }
        if (el.textContent !== lastLiveTitle) el.textContent = lastLiveTitle;
        if (el.title !== lastLiveTitle) el.title = lastLiveTitle;
        return center;
      } catch (error) {
        console.error('[bilibili.js] 直播间标题注入失败:', error);
        return null;
      }
    };

    // 主播简介：站点用 keep-alive 只挂载选中的标签页，简介块由脚本自建
    const stripHtml = (html) => html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&amp;/gi, '&')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const buildIntroData = (anchor) => {
      const tags = Array.isArray(anchor && anchor.tags)
        ? anchor.tags.map((tag) => String(tag).trim()).filter(Boolean)
        : [];
      const description = anchor && typeof anchor.description === 'string'
        ? stripHtml(anchor.description)
        : '';
      return { tags, text: description || '主播还没有简介内容哦~' };
    };

    const renderIntroBox = (box, { tags, text }) => {
      box.textContent = '';
      const title = document.createElement('div');
      title.className = 'bili-11ze-room-intro-title';
      title.textContent = '主播简介';
      box.append(title);
      if (tags.length) {
        const tagRow = document.createElement('div');
        tagRow.className = 'bili-11ze-room-intro-tags';
        for (const tag of tags) {
          const tagEl = document.createElement('span');
          tagEl.textContent = tag;
          tagRow.append(tagEl);
        }
        box.append(tagRow);
      }
      const body = document.createElement('div');
      body.className = 'bili-11ze-room-intro-text';
      body.textContent = text;
      box.append(body);
    };

    const watchState = {
      bodyObserver: null,
      titleObserver: null,
      narrowObserver: null,
      unwatchStore: null,
      cachedStore: null,
      navStyleEl: null,
      navStyleActive: false,
      lastStorePanel: null,
      syncTimer: null,
      syncScheduled: false,
      pendingWhileHidden: false,
      observedHeader: null,
      observedPanel: null,
      observedTitle: null,
      watchingStore: false,
    };

    // Vue 2 把组件实例挂在元素的 __vue__ 上，$store 在根组件上也拿得到
    const storeOf = (instance) => {
      if (!instance) return null;
      if (instance.$store) return instance.$store;
      if (instance.$root && instance.$root.$store) return instance.$root.$store;
      return null;
    };

    const unwatchCurrentStore = () => {
      if (typeof watchState.unwatchStore === 'function') {
        watchState.unwatchStore();
        watchState.unwatchStore = null;
      }
      watchState.watchingStore = false;
    };

    const setActiveStore = (store) => {
      if (store === watchState.cachedStore) return store;
      unwatchCurrentStore();
      watchState.cachedStore = store;
      return watchState.cachedStore;
    };

    // 卡片本身不一定是组件根：直接取不到就扫后代组件，少一处「站点改版即整块消失」。
    // 仅在真正找到新 store 时才锁定 lastStorePanel；新 panel 后代尚未挂载时返回 null 避免锁死旧 store
    const resolveAnchorStore = (panel) => {
      const direct = storeOf(panel.__vue__);
      if (direct) {
        watchState.lastStorePanel = panel;
        return setActiveStore(direct);
      }
      if (!watchState.cachedStore || panel !== watchState.lastStorePanel) {
        for (const el of panel.querySelectorAll('*')) {
          const found = storeOf(el.__vue__);
          if (found) {
            watchState.lastStorePanel = panel;
            return setActiveStore(found);
          }
        }
        return panel === watchState.lastStorePanel ? watchState.cachedStore : null;
      }
      return watchState.cachedStore;
    };

    let storeWarned = false;
    const introCache = {
      anchorRef: null,
      desc: undefined,
      tagsKey: null,
      data: null,
      signature: '',
    };

    const tagsKeyOf = (anchor) => (Array.isArray(anchor && anchor.tags) ? anchor.tags.join('\u0001') : '');

    // 信息卡里没有简介数据（站点改版/数据未到）时保持原样，标签栏仍可用
    const injectRoomIntro = () => {
      try {
        const panel = document.querySelector('.room-detail-box');
        if (!panel) return null;
        const store = resolveAnchorStore(panel);
        if (!store) {
          // 只提示一次；取到后照常注入
          if (!storeWarned) {
            storeWarned = true;
            console.warn('[bilibili.js] 取不到直播间 Vuex store，主播简介暂不可用（站点可能已改版）');
          }
          return null;
        }
        const anchor = store.state ? store.state.baseInfoAnchor : null;
        // 空对象说明房间数据还没回来，等下一轮，避免先闪一下空态文案
        if (!anchor || !Object.keys(anchor).length) return null;
        const container = panel.querySelector('.room-info-cntr');
        if (!container) return null;
        const desc = anchor.description;
        const tagsKey = tagsKeyOf(anchor);
        if (!introCache.data || anchor !== introCache.anchorRef || desc !== introCache.desc || tagsKey !== introCache.tagsKey) {
          introCache.anchorRef = anchor;
          introCache.desc = desc;
          introCache.tagsKey = tagsKey;
          introCache.data = buildIntroData({ tags: anchor.tags, description: desc });
          introCache.signature = JSON.stringify([introCache.data.tags, introCache.data.text]);
        }
        let box = container.querySelector('.bili-11ze-room-intro');
        if (!box) {
          box = document.createElement('div');
          box.className = 'bili-11ze-room-intro';
          container.append(box);
        }
        const content = container.querySelector('.content-wrapper');
        if (content && !content.querySelector('.bili-11ze-room-announce-title')) {
          const announceTitle = document.createElement('div');
          announceTitle.className = 'bili-11ze-room-announce-title';
          announceTitle.textContent = '主播公告';
          content.prepend(announceTitle);
        }
        if (box.getAttribute('data-signature') !== introCache.signature) {
          renderIntroBox(box, introCache.data);
          box.setAttribute('data-signature', introCache.signature);
        }
        panel.classList.add('bili-11ze-room-detail-ready');
        return panel;
      } catch (error) {
        console.error('[bilibili.js] 主播简介注入失败:', error);
        return null;
      }
    };

    const removeNavStyle = () => {
      if (watchState.navStyleEl && typeof watchState.navStyleEl.remove === 'function') {
        watchState.navStyleEl.remove();
      }
      watchState.navStyleEl = null;
      watchState.navStyleActive = false;
    };

    const syncLiveRoomNavStyle = () => {
      if (isLiveRoomPage()) {
        if (!watchState.navStyleActive) {
          watchState.navStyleActive = true;
          const el = GM_addStyle(LIVE_ROOM_NAV_CSS);
          watchState.navStyleEl = el && typeof el.remove === 'function' ? el : null;
        }
        return;
      }
      if (watchState.navStyleActive) {
        removeNavStyle();
      }
    };

    const stopLiveObservers = () => {
      if (watchState.syncTimer !== null) {
        clearTimeout(watchState.syncTimer);
        watchState.syncTimer = null;
      }
      disconnectBodyObserver();
      disconnectNarrowObserver();
      if (watchState.titleObserver) {
        watchState.titleObserver.disconnect();
        watchState.titleObserver = null;
        watchState.observedTitle = null;
      }
      unwatchCurrentStore();
      watchState.cachedStore = null;
      watchState.lastStorePanel = null;
    };

    const takeAllRecords = () => {
      watchState.bodyObserver?.takeRecords?.();
      watchState.titleObserver?.takeRecords?.();
      watchState.narrowObserver?.takeRecords?.();
    };

    const disconnectBodyObserver = () => {
      if (watchState.bodyObserver) {
        watchState.bodyObserver.disconnect();
        watchState.bodyObserver = null;
      }
    };

    const disconnectNarrowObserver = () => {
      if (watchState.narrowObserver) {
        watchState.narrowObserver.disconnect();
        watchState.narrowObserver = null;
      }
      watchState.observedHeader = null;
      watchState.observedPanel = null;
    };

    const ensureBodyObserver = () => {
      if (watchState.bodyObserver || typeof MutationObserver !== 'function') return;
      const root = document.body || document.documentElement;
      if (!root) return;
      watchState.bodyObserver = new MutationObserver(scheduleBodySync);
      watchState.bodyObserver.observe(root, { childList: true, subtree: true });
    };

    const ensureTitleObserver = () => {
      if (typeof MutationObserver !== 'function') return;
      const titleEl = document.querySelector('title');
      const target = titleEl || document.head;
      if (!target || (watchState.titleObserver && watchState.observedTitle === target)) return;
      watchState.titleObserver?.disconnect();
      watchState.titleObserver = new MutationObserver(scheduleSync);
      watchState.titleObserver.observe(target, titleEl
        ? { childList: true, characterData: true, subtree: true }
        : { childList: true, subtree: true });
      watchState.observedTitle = target;
    };

    const ensureStoreWatch = () => {
      const store = watchState.cachedStore;
      if (watchState.watchingStore || !store || typeof store.watch !== 'function') return;
      watchState.watchingStore = true;
      try {
        watchState.unwatchStore = store.watch((s) => {
          const anchor = s.baseInfoAnchor;
          return anchor ? `${anchor.description ?? ''}\u0000${tagsKeyOf(anchor)}` : '';
        }, scheduleSync);
      } catch {
        watchState.watchingStore = false;
      }
    };

    const ensureNarrowObserver = (headerEl, panelEl) => {
      if (typeof MutationObserver !== 'function') return;
      if (watchState.narrowObserver && watchState.observedHeader === headerEl && watchState.observedPanel === panelEl) return;
      watchState.narrowObserver?.disconnect();
      watchState.narrowObserver = new MutationObserver(scheduleSync);
      const parents = new Set();
      if (headerEl) {
        watchState.narrowObserver.observe(headerEl, { childList: true, subtree: true });
        if (headerEl.parentNode) parents.add(headerEl.parentNode);
      }
      if (panelEl) {
        watchState.narrowObserver.observe(panelEl, { childList: true, subtree: true });
        if (panelEl.parentNode) parents.add(panelEl.parentNode);
      }
      for (const parent of parents) {
        watchState.narrowObserver.observe(parent, { childList: true });
      }
      watchState.observedHeader = headerEl;
      watchState.observedPanel = panelEl;
    };

    const isNodeConnected = (node) => Boolean(node && node.isConnected !== false);

    const liveTick = () => {
      try {
        syncLiveRoomNavStyle();
        if (!isLiveRoomPage()) {
          stopLiveObservers();
          return;
        }
        ensureTitleObserver();
        const center = injectLiveTitle();
        const panel = injectRoomIntro();
        ensureStoreWatch();

        const headerEl = center ? document.querySelector('#head-info-vm') : null;
        if (isNodeConnected(headerEl) && isNodeConnected(panel)) {
          // 两个目标容器均已稳态就绪，断开全局 body 观察器，免疫弹幕高频刷屏
          disconnectBodyObserver();
          ensureNarrowObserver(headerEl, panel);
        } else {
          disconnectNarrowObserver();
          ensureBodyObserver();
        }
      } finally {
        takeAllRecords();
      }
    };

    function scheduleSync() {
      if (document.hidden) {
        watchState.pendingWhileHidden = true;
        return;
      }
      if (watchState.syncScheduled) return;
      watchState.syncScheduled = true;
      const schedule = typeof queueMicrotask === 'function' ? queueMicrotask : (fn) => setTimeout(fn, 0);
      schedule(() => {
        watchState.syncScheduled = false;
        if (document.hidden) {
          watchState.pendingWhileHidden = true;
          return;
        }
        liveTick();
      });
    }

    // 引导期 body 观察用 100ms 节流合并弹幕刷屏，稳态后即刻断开
    function scheduleBodySync() {
      if (document.hidden) {
        watchState.pendingWhileHidden = true;
        return;
      }
      if (watchState.syncTimer !== null) return;
      watchState.syncTimer = setTimeout(() => {
        watchState.syncTimer = null;
        if (document.hidden) {
          watchState.pendingWhileHidden = true;
          return;
        }
        liveTick();
      }, 100);
    }

    const handleVisibilityChange = () => {
      if (!document.hidden && watchState.pendingWhileHidden) {
        watchState.pendingWhileHidden = false;
        scheduleSync();
      }
    };

    const cleanup = () => {
      stopLiveObservers();
      removeNavStyle();
    };

    if (document.hidden) {
      syncLiveRoomNavStyle();
      watchState.pendingWhileHidden = true;
    } else {
      liveTick();
    }

    document.addEventListener?.('DOMContentLoaded', scheduleSync);
    document.addEventListener?.('visibilitychange', handleVisibilityChange);
    window.addEventListener('load', scheduleSync);
    window.addEventListener('popstate', scheduleSync);
    window.addEventListener('hashchange', scheduleSync);
    window.navigation?.addEventListener?.('currententrychange', scheduleSync);
    window.addEventListener('beforeunload', cleanup);

    // 测试钩子：浏览器中 __BILIBILI_TEST__ 不存在，此分支永不执行
    if (window.__BILIBILI_TEST__) {
      window.__BILIBILI_TEST__.hooks = {
        extractLiveTitle,
        injectLiveTitle,
        buildIntroData,
        injectRoomIntro,
      };
    }
  }

  // 动态
  if (window.location.href.includes('t.bilibili.com')) {
    css += `
      /* 回到旧版 */
      .bili-dyn-sidebar__btn {
        display: none !important;
      }

      /* 左侧「正在直播」列表标题不省略，缩小字号以在原布局内完整显示 */
      .bili-dyn-live-users__item__title {
        display: block !important;
        overflow: visible !important;
        text-overflow: clip !important;
        white-space: normal !important;
        -webkit-box-orient: initial !important;
        -webkit-line-clamp: initial !important;
        font-size: 12px !important;
      }
    `;
  }

  GM_addStyle(css);
})();
