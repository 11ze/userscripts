// ==UserScript==
// @name         Azure DevOps 优化
// @namespace    https://github.com/11ze
// @version      0.0.7
// @description  2026-12-08 加载时识别 ADO 页面；提交页 tag 改用主题强调色，Ctrl+滚轮平移 Monaco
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
`;

  function injectTagStyles() {
    if (!COMMITS_PATH.test(location.pathname)) {
      return;
    }
    // 固定 id 兼作一次性标记，与 yesdev 的 addStyles 一致
    if (document.getElementById('azure-devops-tag-style')) {
      return;
    }
    const style = document.createElement('style');
    style.id = 'azure-devops-tag-style';
    style.textContent = STYLES;
    document.head.appendChild(style);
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

  const tagStyleTimer = setInterval(injectTagStyles, 200);
  window.addEventListener('beforeunload', () => {
    clearInterval(tagStyleTimer);
  });

  if (window.__AZURE_DEVOPS_TEST__) {
    window.__AZURE_DEVOPS_TEST__.hooks = { injectTagStyles, isAzureDevOpsPage };
  }

})();
