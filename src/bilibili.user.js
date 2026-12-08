// ==UserScript==
// @name         bilibili
// @namespace    https://github.com/11ze
// @version      0.0.22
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
    // 顶部导航只在直播间路径（/12345、/blanc/12345）精简；
    // 直播首页、分区页等共用同一导航，保留原样避免误伤
    if (/^\/(?:blanc\/)?\d+\/?$/.test(window.location.pathname)) {
      css += `
        /* 顶部导航只留站点 logo，分类、首页、直播、更多全部隐藏 */
        #main-ctnr .nav-items-ctnr,
        #main-ctnr .entry-title,
        #main-ctnr .showmore-link {
          display: none !important;
        }
      `;
    }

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

    // 直播间完整标题显示到 head-info 中栏（SPA 动态加载，轮询注入）
    const injectLiveTitle = () => {
      try {
        const raw = document.title.trim();
        const center = document.querySelector('#head-info-vm .header-center');
        if (!center) return;
        const liveTitle = extractLiveTitle(raw);
        if (!liveTitle) return;
        let el = center.querySelector('.bili-11ze-live-title');
        if (!el) {
          el = document.createElement('div');
          el.className = 'bili-11ze-live-title';
          center.prepend(el);
        }
        if (el.textContent !== liveTitle) el.textContent = liveTitle;
        if (el.title !== liveTitle) el.title = liveTitle;
      } catch (error) {
        console.error('[bilibili.js] 直播间标题注入失败:', error);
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

    // Vue 2 把组件实例挂在元素的 __vue__ 上，$store 在根组件上也拿得到
    const storeOf = (instance) => {
      if (!instance) return null;
      if (instance.$store) return instance.$store;
      if (instance.$root && instance.$root.$store) return instance.$root.$store;
      return null;
    };

    // 卡片本身不一定是组件根：直接取不到就扫后代组件，少一处「站点改版即整块消失」。
    // Vuex store 是应用单例，命中后缓存，避免每 200ms 重扫整张信息卡
    let cachedStore = null;
    const resolveAnchorStore = (panel) => {
      if (cachedStore) return cachedStore;
      const direct = storeOf(panel.__vue__);
      if (direct) {
        cachedStore = direct;
        return cachedStore;
      }
      for (const el of panel.querySelectorAll('*')) {
        const found = storeOf(el.__vue__);
        if (found) {
          cachedStore = found;
          return cachedStore;
        }
      }
      return null;
    };

    let storeWarned = false;

    // 信息卡里没有简介数据（站点改版/数据未到）时保持原样，标签栏仍可用
    const injectRoomIntro = () => {
      try {
        const panel = document.querySelector('.room-detail-box');
        if (!panel) return;
        const store = resolveAnchorStore(panel);
        if (!store) {
          // 轮询每 200ms 一次，只提示一次；取到后照常注入
          if (!storeWarned) {
            storeWarned = true;
            console.warn('[bilibili.js] 取不到直播间 Vuex store，主播简介暂不可用（站点可能已改版）');
          }
          return;
        }
        const anchor = store.state ? store.state.baseInfoAnchor : null;
        // 空对象说明房间数据还没回来，等下一轮，避免先闪一下空态文案
        if (!anchor || !Object.keys(anchor).length) return;
        const container = panel.querySelector('.room-info-cntr');
        if (!container) return;
        const data = buildIntroData(anchor);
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
        const signature = JSON.stringify([data.tags, data.text]);
        if (box.getAttribute('data-signature') !== signature) {
          renderIntroBox(box, data);
          box.setAttribute('data-signature', signature);
        }
        panel.classList.add('bili-11ze-room-detail-ready');
      } catch (error) {
        console.error('[bilibili.js] 主播简介注入失败:', error);
      }
    };

    const liveTick = () => {
      injectLiveTitle();
      injectRoomIntro();
    };

    const liveTimer = setInterval(liveTick, 200);
    window.addEventListener('beforeunload', () => clearInterval(liveTimer));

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
