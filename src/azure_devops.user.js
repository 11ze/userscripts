// ==UserScript==
// @name         Azure DevOps 优化
// @namespace    https://github.com/11ze
// @version      0.0.9
// @description  2026-12-10 加载时识别 ADO 页面；提交页 tag 改用主题强调色，提交标题复制收进更多菜单，Ctrl+滚轮平移 Monaco
// @author       11ze
// @match        *://*/*
// @noframes
// @icon         https://azure.microsoft.com/favicon.ico
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  // 向上查找带有指定 class 的元素
  function findParentWithClass(element, className) {
    let current = element;
    while (current && current !== document.body) {
      if (current.classList.contains(className)) {
        return current;
      }
      current = current.parentElement;
    }
    return null;
  }

  // 提交页 tag 默认是 6% 黑底（对白底约 1.14:1），视线难辨。
  // 复用 ADO 自带的 themed-standard 配色，跟随站点明暗主题；选择器限定在提交表内。
  const TAG_PILL_SELECTOR = '.repos-commits-table-pills .bolt-pill:has(.ms-Icon--Tag)';
  const COMMITS_PATH = /\/_git\/[^/]+\/commits(?:\/|$)/;
  const COMMIT_TITLE_SELECTOR = '.commit-title';
  const COMMIT_ROW_SELECTOR = '.bolt-table-row';
  const MORE_BUTTON_SELECTOR = [
    '.bolt-table-cell-side-action .bolt-table-button-more button',
    '.bolt-table-cell-side-action .bolt-table-button-more',
    '.bolt-table-cell-side-action button[aria-label="更多选项"]',
    '.bolt-table-cell-side-action button[aria-label="More options"]',
  ].join(', ');
  const COPY_MENU_ITEM_ATTR = 'data-ado-copy-menu-item';
  const COPY_SUCCESS_MESSAGE = '已复制提交标题';
  const COPY_FAILED_MESSAGE = '复制失败，请重试';
  const MENU_RETRY_INTERVAL = 50;
  const MENU_MAX_ATTEMPTS = 20;

  // 与 JVS 的 isJVS 一致：加载时只判断一次，不是 ADO 就直接退出，不创建轮询。
  // ADO Server 的静态资源在 /_static/tfs/；页面 DOM 已渲染时再用 bolt-header / 提交表兜底。
  const ADO_PAGE_SELECTOR = [
    '.bolt-header',
    '.repos-commits-table-pills',
    'link[href*="/_static/tfs/"]',
    'script[src*="/_static/tfs/"]',
  ].join(', ');

  function isAzureDevOpsPage() {
    return Boolean(document.querySelector(ADO_PAGE_SELECTOR));
  }

  function isCommitsPage() {
    return COMMITS_PATH.test(location.pathname);
  }

  const COLORS = {
    tagPillBackground: 'rgba(var(--palette-primary-tint-30, 222, 236, 249), 1)',
    tagPillBackgroundHover: 'rgba(var(--palette-primary-tint-40, 239, 246, 252), 1)',
    tagPillText: 'var(--text-primary-color, rgba(0, 0, 0, .9))',
  };

  const STYLES = `
${TAG_PILL_SELECTOR} {
  background-color: ${COLORS.tagPillBackground} !important;
  color: ${COLORS.tagPillText} !important;
}

${TAG_PILL_SELECTOR}:hover {
  background-color: ${COLORS.tagPillBackgroundHover} !important;
}

.ado-copy-toast {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 2147483647;
  padding: 8px 14px;
  border-radius: 4px;
  background: var(--palette-neutral-80, rgba(0, 0, 0, .8));
  color: #fff;
  font-size: 12px;
  pointer-events: none;
}
`;

  function injectTagStyles() {
    if (!isCommitsPage()) {
      return false;
    }
    // 固定 id 兼作一次性标记，与 yesdev 的 addStyles 一致
    if (document.getElementById('azure-devops-tag-style')) {
      return true;
    }
    const style = document.createElement('style');
    style.id = 'azure-devops-tag-style';
    style.textContent = STYLES;
    document.head.appendChild(style);
    return true;
  }

  async function copyText(text) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        // 权限或焦点问题，继续走兼容回退
      }
    }

    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
    document.body.appendChild(textarea);
    textarea.select();

    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    textarea.remove();
    return copied;
  }

  function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'ado-copy-toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2000);
  }

  // 复制入口放进行尾“更多选项”菜单，避免在标题旁长期占位。
  // 菜单由 ADO/Fluent UI 渲染，克隆一个原生 menuitem 再改文案，样式和主题自动一致。
  let pendingMenu = null;

  function readCommitTitle(row) {
    const title = row && row.querySelector(COMMIT_TITLE_SELECTOR);
    if (!title) {
      return '';
    }
    const text = (title.textContent || '').trim();
    if (text) {
      return text;
    }
    return (title.getAttribute('title') || title.getAttribute('aria-label') || '').trim();
  }

  function isVisibleMenu(menu) {
    return Boolean(
      menu
      && typeof menu.getClientRects === 'function'
      && menu.getClientRects().length > 0,
    );
  }

  // 左侧导航的 hub 菜单也是 role=menu，且一直可见；命令行菜单才是行尾菜单。
  function isCommandMenu(menu) {
    return !menu.querySelector('.hub-group');
  }

  // 点击坐标到菜单矩形的距离；没有坐标或矩形信息时返回 Infinity。
  function menuDistance(menu, point) {
    if (!point || typeof menu.getBoundingClientRect !== 'function') {
      return Infinity;
    }
    const rect = menu.getBoundingClientRect();
    const dx = Math.max(rect.left - point.x, 0, point.x - rect.right);
    const dy = Math.max(rect.top - point.y, 0, point.y - rect.bottom);
    return dx * dx + dy * dy;
  }

  // 优先用 aria-controls/aria-owns 定位按钮对应的菜单；ADO 没给时按点击位置
  // 选最近的可见菜单，最后才退回最后一个可见菜单。
  function findOpenMenu(button, point) {
    if (button && typeof button.getAttribute === 'function') {
      for (const name of ['aria-controls', 'aria-owns']) {
        const ids = (button.getAttribute(name) || '').split(/\s+/).filter(Boolean);
        for (const id of ids) {
          const controlled = document.getElementById(id);
          if (isVisibleMenu(controlled) && isCommandMenu(controlled)) {
            return controlled;
          }
        }
      }
    }

    const menus = document.querySelectorAll('[role="menu"]');
    let fallback = null;
    let nearest = null;
    let nearestDistance = Infinity;
    for (let i = menus.length - 1; i >= 0; i -= 1) {
      const menu = menus[i];
      if (!isVisibleMenu(menu) || !isCommandMenu(menu)) {
        continue;
      }
      fallback = menu;
      const distance = menuDistance(menu, point);
      if (distance < nearestDistance) {
        nearest = menu;
        nearestDistance = distance;
      }
    }
    return nearest || fallback;
  }

  function closeActiveMenu(menu) {
    if (!menu) {
      return;
    }
    const event = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      bubbles: true,
    });
    Object.defineProperty(event, 'keyCode', { get: () => 27 });
    Object.defineProperty(event, 'which', { get: () => 27 });
    menu.dispatchEvent(event);
  }

  function copyTitle(title) {
    if (!title) {
      showToast(COPY_FAILED_MESSAGE);
      return Promise.resolve(false);
    }
    return copyText(title).then((copied) => {
      showToast(copied ? COPY_SUCCESS_MESSAGE : COPY_FAILED_MESSAGE);
      return copied;
    });
  }

  function addCopyMenuItem(menu, title) {
    if (!menu || !title) {
      return false;
    }
    const existing = menu.querySelector(`[${COPY_MENU_ITEM_ATTR}]`);
    if (existing) {
      existing.remove();
    }

    const template = menu.querySelector('[role="menuitem"]');
    if (!template) {
      return false;
    }
    const container = template.parentElement && template.parentElement.tagName === 'LI'
      ? template.parentElement
      : template;
    const cloned = container.cloneNode(true);
    const menuItem = cloned.matches('[role="menuitem"]')
      ? cloned
      : cloned.querySelector('[role="menuitem"]');
    if (!menuItem) {
      return false;
    }

    cloned.setAttribute(COPY_MENU_ITEM_ATTR, '1');
    cloned.removeAttribute('id');
    cloned.removeAttribute('aria-posinset');
    cloned.removeAttribute('aria-setsize');
    menuItem.removeAttribute('id');
    // 克隆只借样式和结构，不保留原菜单项的行为或链接目标。
    for (const node of [cloned, menuItem, ...menuItem.querySelectorAll('a')]) {
      node.removeAttribute('href');
      node.removeAttribute('target');
      node.removeAttribute('rel');
      node.removeAttribute('download');
    }
    // ADO 的菜单是 table，文字在 .bolt-menuitem-cell-text；Fluent UI 是 .ms-ContextualMenu-itemText。
    const label = menuItem.querySelector('.bolt-menuitem-cell-text')
      || menuItem.querySelector('.ms-ContextualMenu-itemText')
      || menuItem.querySelector('span');
    if (label) {
      label.textContent = '复制提交标题';
    } else {
      menuItem.textContent = '复制提交标题';
    }
    menuItem.setAttribute('aria-label', '复制提交标题');
    menuItem.removeAttribute('aria-disabled');
    menuItem.removeAttribute('disabled');
    menuItem.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeActiveMenu(menu);
      copyTitle(title);
    });

    const insertParent = container.parentElement || menu;
    insertParent.insertBefore(cloned, container);
    return true;
  }

  function scheduleMenuInjection(title, button, point) {
    if (!title) {
      showToast(COPY_FAILED_MESSAGE);
      return;
    }

    if (pendingMenu && pendingMenu.timer) {
      clearTimeout(pendingMenu.timer);
    }
    pendingMenu = { title, button, point, timer: null, attempts: 0 };

    const tryInject = () => {
      if (!pendingMenu) {
        return;
      }
      const menu = findOpenMenu(pendingMenu.button, pendingMenu.point);
      if (menu && addCopyMenuItem(menu, pendingMenu.title)) {
        pendingMenu = null;
        return;
      }

      pendingMenu.attempts += 1;
      if (pendingMenu.attempts < MENU_MAX_ATTEMPTS) {
        pendingMenu.timer = setTimeout(tryInject, MENU_RETRY_INTERVAL);
      } else {
        pendingMenu = null;
        showToast(COPY_FAILED_MESSAGE);
      }
    };
    tryInject();
  }

  function handleMoreButtonClick(event) {
    if (!isCommitsPage()) {
      return;
    }
    const target = event.target;
    if (!target || typeof target.closest !== 'function') {
      return;
    }
    const button = target.closest(MORE_BUTTON_SELECTOR);
    if (!button) {
      return;
    }
    const row = button.closest(COMMIT_ROW_SELECTOR);
    if (!row) {
      return;
    }
    const point = typeof event.clientX === 'number' && typeof event.clientY === 'number'
      ? { x: event.clientX, y: event.clientY }
      : null;
    scheduleMenuInjection(readCommitTitle(row), button, point);
  }

  function bindCopyActions() {
    document.addEventListener('click', handleMoreButtonClick, true);
  }

  function bindWheelScroll() {
    document.addEventListener(
      'wheel',
      (event) => {
        if (!event.ctrlKey) {
          return;
        }

        const monacoElement = findParentWithClass(event.target, 'monaco-scrollable-element');

        if (monacoElement) {
          event.preventDefault();
          event.stopPropagation();

          const scrollOptions = { behavior: 'auto' };
          if (event.deltaY !== 0) scrollOptions.top = event.deltaY;
          if (event.deltaX !== 0) scrollOptions.left = event.deltaX;

          monacoElement.scrollBy(scrollOptions);
        }
      },
      { passive: false, capture: true },
    );
  }

  // 只在 ADO 页面初始化；非 ADO 页面在这里直接结束，不挂监听、不建定时器。
  if (!isAzureDevOpsPage()) {
    return;
  }

  bindWheelScroll();
  bindCopyActions();

  let tagStyleObserver = null;
  let tagStyleCheckScheduled = false;
  let tagStyleWatching = false;
  let pendingTagStyleCheck = false;

  function stopTagStyleWatch() {
    if (tagStyleObserver) {
      tagStyleObserver.disconnect();
      tagStyleObserver = null;
    }
    if (tagStyleWatching) {
      tagStyleWatching = false;
      window.removeEventListener?.('popstate', scheduleTagStyleCheck);
      window.navigation?.removeEventListener?.('currententrychange', scheduleTagStyleCheck);
      document.removeEventListener?.('visibilitychange', handleTagStyleVisibility);
    }
  }

  function runTagStyleCheck() {
    tagStyleCheckScheduled = false;
    if (document.hidden) {
      pendingTagStyleCheck = true;
      return;
    }
    if (injectTagStyles()) {
      stopTagStyleWatch();
    }
  }

  function scheduleTagStyleCheck() {
    if (document.hidden) {
      pendingTagStyleCheck = true;
      return;
    }
    if (tagStyleCheckScheduled) {
      return;
    }
    tagStyleCheckScheduled = true;
    const schedule = typeof queueMicrotask === 'function' ? queueMicrotask : (fn) => setTimeout(fn, 0);
    schedule(runTagStyleCheck);
  }

  function handleTagStyleVisibility() {
    if (!document.hidden && pendingTagStyleCheck) {
      pendingTagStyleCheck = false;
      scheduleTagStyleCheck();
    }
  }

  if (!injectTagStyles()) {
    tagStyleWatching = true;
    window.addEventListener('popstate', scheduleTagStyleCheck);
    window.navigation?.addEventListener?.('currententrychange', scheduleTagStyleCheck);
    document.addEventListener?.('visibilitychange', handleTagStyleVisibility);
    const observeRoot = document.body || document.documentElement;
    if (typeof MutationObserver === 'function' && observeRoot) {
      tagStyleObserver = new MutationObserver(scheduleTagStyleCheck);
      tagStyleObserver.observe(observeRoot, { childList: true, subtree: true });
    }
  }

  window.addEventListener('beforeunload', () => {
    stopTagStyleWatch();
    if (pendingMenu && pendingMenu.timer) {
      clearTimeout(pendingMenu.timer);
    }
  });

  if (window.__AZURE_DEVOPS_TEST__) {
    window.__AZURE_DEVOPS_TEST__.hooks = {
      injectTagStyles,
      isAzureDevOpsPage,
      addCopyMenuItem,
    };
  }

})();
