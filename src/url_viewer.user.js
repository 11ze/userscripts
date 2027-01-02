// ==UserScript==
// @name         查看网址
// @namespace    https://github.com/11ze
// @version      0.7.0
// @description  2027-01-02 极简重设计：支持键名与值同行编辑、修改后新标签页打开（不改当前页地址栏，关闭即丢弃修改）；Shadow DOM 隔离、纯 CSS token 与 data-state 驱动、扁平导轨分段、黑白几何图标
// @author       11ze
// @license      MIT
// @match        *://*/*
// @noframes
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTQiIGZpbGw9IiMxODE4MWIiLz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIj48cGF0aCBkPSJNMjYgMjJoLTZhMTAgMTAgMCAwIDAgMCAyMGg2Ii8+PHBhdGggZD0iTTM4IDIyaDZhMTAgMTAgMCAwIDEgMCAyMGgtNiIvPjxwYXRoIGQ9Ik0yMyAzMmgxOCIvPjwvZz48L3N2Zz4=
// @grant        GM_registerMenuCommand
// ==/UserScript==

(function () {
  'use strict';

  const HOST_ID = '11ze-url-reader-root';
  const POPUP_ID = '11ze-url-reader-popup';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Noto Sans SC", sans-serif';
  const FONT_MONO = 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace';

  // 图标按 [标签, 属性] 描述，用 createElementNS 构建：
  // 宿主页可能启用 require-trusted-types-for 'script'，innerHTML 会被拦截。
  const ICONS = {
    copy: [
      ['rect', { x: '9', y: '9', width: '11', height: '11', rx: '2' }],
      ['path', { d: 'M5 15V5a2 2 0 0 1 2-2h10' }],
    ],
    close: [['path', { d: 'M18 6 6 18M6 6l12 12' }]],
    pencil: [
      ['path', { d: 'M12 20h9' }],
      ['path', { d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z' }],
    ],
    check: [['path', { d: 'M20 6 9 17l-5-5' }]],
    undo: [
      ['path', { d: 'M9 14 4 9l5-5' }],
      ['path', { d: 'M4 9h10a6 6 0 0 1 6 6v1' }],
    ],
  };

  let cachedCss = null;
  let activeSession = null;

  function getViewerCss() {
    if (cachedCss) return cachedCss;
    cachedCss = `
      :host {
        all: initial;
        --uv-surface: #ffffff;
        --uv-subtle: #f5f5f5;
        --uv-hover: #ebebeb;
        --uv-border: #e5e5e5;
        --uv-hairline: #ececec;
        --uv-ink: #171717;
        --uv-secondary: #525252;
        --uv-muted: #737373;
        --uv-primary-bg: #171717;
        --uv-primary-fg: #ffffff;
        --uv-primary-hover: #000000;
        --uv-dirty-bg: rgba(180, 83, 9, 0.06);
        --uv-dirty-hover: rgba(180, 83, 9, 0.10);
        --uv-dirty-ink: #b45309;
        --uv-error: #dc2626;
        --uv-scrim: rgba(0, 0, 0, 0.24);
        --uv-shadow: 0 12px 32px rgba(0, 0, 0, 0.10), 0 1px 3px rgba(0, 0, 0, 0.06);
        color-scheme: light;
        font-family: ${FONT_SANS};
        font-size: 13px;
        line-height: 1.45;
        color: var(--uv-ink);
        -webkit-font-smoothing: antialiased;
      }

      @media (prefers-color-scheme: dark) {
        :host {
          --uv-surface: #141415;
          --uv-subtle: #1d1d1f;
          --uv-hover: #27272a;
          --uv-border: #2a2a2d;
          --uv-hairline: #232326;
          --uv-ink: #ededed;
          --uv-secondary: #a1a1a6;
          --uv-muted: #85858b;
          --uv-primary-bg: #ededed;
          --uv-primary-fg: #141415;
          --uv-primary-hover: #ffffff;
          --uv-dirty-bg: rgba(245, 158, 11, 0.10);
          --uv-dirty-hover: rgba(245, 158, 11, 0.15);
          --uv-dirty-ink: #f59e0b;
          --uv-error: #dc2626;
          --uv-scrim: rgba(0, 0, 0, 0.48);
          --uv-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
          color-scheme: dark;
        }
      }

      *, *::before, *::after {
        box-sizing: border-box;
      }

      button, input {
        font-family: inherit;
        color: inherit;
        margin: 0;
      }

      .uv-scrim {
        position: fixed;
        inset: 0;
        z-index: 2147483646;
        background: var(--uv-scrim);
        pointer-events: auto;
        animation: uv-fade 140ms cubic-bezier(0.22, 1, 0.36, 1);
      }

      .uv-popup {
        position: fixed;
        top: max(24px, 8vh);
        left: 0;
        right: 0;
        margin: 0 auto;
        width: min(640px, calc(100vw - 32px));
        max-height: 80vh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        z-index: 2147483647;
        background: var(--uv-surface);
        border: 1px solid var(--uv-border);
        border-radius: 12px;
        box-shadow: var(--uv-shadow);
        color: var(--uv-ink);
        text-align: left;
        animation: uv-in 180ms cubic-bezier(0.22, 1, 0.36, 1);
      }

      .uv-header {
        flex: none;
        padding: 12px 16px;
        border-bottom: 1px solid var(--uv-hairline);
      }

      .uv-head-top {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .uv-title {
        flex: 1;
        margin: 0;
        font-size: 14px;
        font-weight: 500;
        line-height: 20px;
        color: var(--uv-ink);
      }

      .uv-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 28px;
        padding: 0 10px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--uv-secondary);
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        cursor: pointer;
        white-space: nowrap;
        transition: background-color 140ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms cubic-bezier(0.22, 1, 0.36, 1);
      }

      .uv-btn:hover {
        background: var(--uv-subtle);
        color: var(--uv-ink);
      }

      .uv-btn-primary {
        background: var(--uv-primary-bg);
        color: var(--uv-primary-fg);
      }

      .uv-btn-primary:hover {
        background: var(--uv-primary-hover);
        color: var(--uv-primary-fg);
      }

      .uv-icon-btn {
        flex: none;
        width: 28px;
        height: 28px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--uv-muted);
        cursor: pointer;
        transition: background-color 140ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms cubic-bezier(0.22, 1, 0.36, 1);
      }

      .uv-icon-btn:hover {
        background: var(--uv-hover);
        color: var(--uv-ink);
      }

      .uv-url-box {
        margin-top: 8px;
        padding: 8px 10px;
        border-radius: 6px;
        background: var(--uv-subtle);
      }

      .uv-url-text {
        display: block;
        font-family: ${FONT_MONO};
        font-size: 12px;
        line-height: 18px;
        color: var(--uv-secondary);
        white-space: normal;
        overflow-wrap: anywhere;
        word-break: break-word;
        max-height: 112px;
        overflow-y: auto;
      }

      .uv-body {
        flex: 1 1 auto;
        min-height: 0;
        padding: 8px;
        overflow-y: auto;
      }

      .uv-rows {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .uv-seg-head {
        display: flex;
        align-items: baseline;
        gap: 6px;
        min-width: 0;
        padding: 6px 8px 4px;
      }

      .uv-hash-prefix {
        flex: none;
        font-family: ${FONT_MONO};
        font-size: 12px;
        font-weight: 400;
        color: var(--uv-muted);
      }

      .uv-host {
        flex: 0 1 auto;
        min-width: 0;
        font-family: ${FONT_MONO};
        font-size: 12px;
        font-weight: 500;
        color: var(--uv-ink);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .uv-path {
        flex: 1 1 auto;
        min-width: 0;
        font-family: ${FONT_MONO};
        font-size: 12px;
        font-weight: 400;
        color: var(--uv-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .uv-branch {
        margin: 6px 0 4px 12px;
        padding-left: 12px;
        border-left: 1px solid var(--uv-hairline);
      }

      .uv-row {
        display: grid;
        grid-template-columns: 12px minmax(88px, 140px) minmax(0, 1fr) 28px;
        align-items: start;
        gap: 4px;
        padding: 4px 6px;
        border-radius: 6px;
        transition: background-color 140ms cubic-bezier(0.22, 1, 0.36, 1);
      }

      .uv-row:not([data-editing="true"]):hover {
        background: var(--uv-subtle);
      }

      .uv-row[data-dirty="true"]:not([data-editing="true"]) {
        background: var(--uv-dirty-bg);
      }

      .uv-row[data-dirty="true"]:not([data-editing="true"]):hover {
        background: var(--uv-dirty-hover);
      }

      .uv-gutter {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 28px;
      }

      .uv-dirty-dot {
        display: none;
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: var(--uv-dirty-ink);
      }

      .uv-row[data-dirty="true"] .uv-dirty-dot {
        display: block;
      }

      .uv-key {
        min-width: 0;
        min-height: 28px;
        padding: 4px 6px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--uv-secondary);
        font-size: 13px;
        font-weight: 400;
        line-height: 20px;
        text-align: left;
        cursor: pointer;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .uv-val {
        min-width: 0;
        min-height: 28px;
        padding: 4px 6px;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--uv-ink);
        font-family: ${FONT_MONO};
        font-size: 13px;
        font-weight: 400;
        line-height: 20px;
        text-align: left;
        cursor: pointer;
        overflow-wrap: anywhere;
        word-break: break-word;
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        overflow: hidden;
      }

      .uv-edit-btn {
        opacity: 0.45;
      }

      .uv-row:hover .uv-edit-btn,
      .uv-row:focus-within .uv-edit-btn,
      .uv-edit-btn:hover {
        opacity: 1;
      }

      .uv-row[data-editing="true"] .uv-edit-btn {
        display: none;
      }

      .uv-edit-box {
        grid-column: 3 / 5;
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
      }

      .uv-input {
        flex: 1 1 auto;
        min-width: 0;
        height: 28px;
        padding: 0 8px;
        border: 1px solid var(--uv-ink);
        border-radius: 6px;
        background: var(--uv-surface);
        color: var(--uv-ink);
        font-family: ${FONT_MONO};
        font-size: 13px;
        line-height: 20px;
        outline: none;
      }

      .uv-key-input {
        width: 100%;
        padding: 0 6px;
        font-family: inherit;
      }

      .uv-empty {
        padding: 36px 16px;
        text-align: center;
        font-size: 13px;
        font-weight: 400;
        color: var(--uv-muted);
      }

      .uv-footer {
        flex: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 16px;
        border-top: 1px solid var(--uv-hairline);
      }

      .uv-hint {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 400;
        color: var(--uv-muted);
      }

      .uv-sep {
        color: var(--uv-muted);
        opacity: 0.6;
      }

      .uv-kbd {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        border: 1px solid var(--uv-border);
        border-radius: 4px;
        background: var(--uv-subtle);
        font-family: ${FONT_MONO};
        font-size: 11px;
        line-height: 1;
        color: var(--uv-secondary);
      }

      .uv-dirty-status {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        font-size: 12px;
        font-weight: 500;
        color: var(--uv-dirty-ink);
        font-variant-numeric: tabular-nums;
      }

      .uv-dirty-status .uv-dirty-dot {
        display: block;
      }

      .uv-footer-actions {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }

      .uv-toast {
        position: absolute;
        left: 50%;
        bottom: 52px;
        transform: translateX(-50%);
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 12px;
        border-radius: 6px;
        background: var(--uv-ink);
        color: var(--uv-surface);
        font-size: 12px;
        font-weight: 500;
        white-space: nowrap;
        pointer-events: none;
        z-index: 1;
        animation: uv-toast-in 140ms cubic-bezier(0.22, 1, 0.36, 1);
      }

      .uv-toast[data-error="true"] {
        background: var(--uv-error);
        color: #ffffff;
      }

      .uv-popup button:focus-visible {
        outline: 2px solid var(--uv-ink);
        outline-offset: 2px;
      }

      .uv-input:focus-visible {
        outline: none;
        box-shadow: 0 0 0 1px var(--uv-ink);
      }

      .uv-key:focus-visible,
      .uv-val:focus-visible {
        outline-offset: -2px;
      }

      @keyframes uv-fade {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      @keyframes uv-in {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: none; }
      }

      @keyframes uv-toast-in {
        from { opacity: 0; transform: translate(-50%, 4px); }
        to { opacity: 1; transform: translate(-50%, 0); }
      }

      @media (max-width: 480px) {
        .uv-popup {
          top: 16px;
          width: calc(100vw - 16px);
          max-height: calc(100vh - 32px);
        }

        .uv-row {
          grid-template-columns: 12px minmax(64px, 96px) minmax(0, 1fr) 28px;
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .uv-scrim,
        .uv-popup,
        .uv-toast {
          animation: none;
        }

        .uv-btn,
        .uv-icon-btn,
        .uv-row {
          transition: none;
        }
      }
    `;
    return cachedCss;
  }

  function createEl(tag, className, props) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (props) Object.assign(el, props);
    return el;
  }

  function createIcon(name, size, strokeWidth) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(strokeWidth));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const [tag, attrs] of ICONS[name]) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      svg.appendChild(node);
    }
    return svg;
  }

  function createText(tag, className, content) {
    return createEl(tag, className, { textContent: content });
  }

  function decodeSafe(value) {
    try {
      return decodeURIComponent(value);
    } catch (err) {
      return value;
    }
  }

  function isToggleShortcut(event) {
    return Boolean(event && event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'u');
  }

  function isSuppressedEnterClick(event) {
    return Boolean(activeSession && event && event.detail === 0 && Date.now() < activeSession.ignoreSyntheticClickUntil);
  }

  function copyTextToClipboard(value) {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value);
    }
    const area = document.createElement('textarea');
    area.value = value;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.focus();
    area.select();
    try {
      return document.execCommand('copy')
        ? Promise.resolve()
        : Promise.reject(new Error('复制失败'));
    } catch (err) {
      return Promise.reject(err);
    } finally {
      area.remove();
    }
  }

  function showToast(message, isError) {
    const session = activeSession;
    if (!session || !session.popup) return;
    if (session.toastTimer) {
      clearTimeout(session.toastTimer);
      session.toastTimer = null;
    }
    if (session.toastEl) {
      session.toastEl.remove();
      session.toastEl = null;
    }
    const toast = createEl('div', 'uv-toast');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    if (isError) toast.setAttribute('data-error', 'true');
    toast.appendChild(createIcon(isError ? 'close' : 'check', 12, 2));
    toast.appendChild(createText('span', '', message));
    session.popup.appendChild(toast);
    session.toastEl = toast;
    session.toastTimer = setTimeout(function () {
      toast.remove();
      if (activeSession === session && session.toastEl === toast) {
        session.toastEl = null;
        session.toastTimer = null;
      }
    }, 1500);
  }

  function copy(value, message) {
    copyTextToClipboard(value).then(
      function () {
        showToast(message, false);
      },
      function () {
        showToast('复制失败', true);
      }
    );
  }

  /**
   * 把 URL 拆成 host 段列表，每段携带自己的查询参数
   * 段内取第一个 ? 之后的全部作为查询串，参数值里的 ? 不截断
   * 原始地址先分段，URLSearchParams 只解码当前层参数。
   * URL 参数中的 hash 路由另存子段，编辑后仍序列化回原参数。
   */
  function parseUrl(url) {
    if (typeof url !== 'string' || !url) {
      console.error('parseUrl: 参数必须是非空字符串');
      return [];
    }

    const segments = [];

    for (const part of url.split('#')) {
      if (!part) continue;

      const [host, ...queryParts] = part.split('?');
      const queryString = queryParts.join('?');
      const params = [];

      if (queryString) {
        for (const [key, value] of new URLSearchParams(queryString).entries()) {
          const param = { key: key, value: value };
          const hashIndex = value.indexOf('#');
          if (hashIndex !== -1 && /^(https?:\/\/|\/)/.test(value)) {
            param.value = value.slice(0, hashIndex);
            param.hashSegments = parseUrl(value.slice(hashIndex + 1));
          }
          params.push(param);
        }
      }

      segments.push({ host: host, params: params });
    }

    return segments;
  }

  /**
   * parseUrl 的逆函数：段列表 + 基底地址 → URL 字符串
   * 主段（下标 0）参数写入 search，其余段按原序以 # 连接写入 hash，
   * 无参数段同样保留（按表格重建的旧实现会静默丢段）
   * 序列化走 URLSearchParams，是归一化而非逐字节还原（空格变 +、? 编码为 %3F）
   */
  function buildUrl(baseUrl, segments) {
    const url = new URL(baseUrl);
    const [main, ...hashSegments] = segments;

    if (main && main.params.length > 0) {
      url.search = serializeParams(main.params);
    }

    if (hashSegments.length > 0) {
      url.hash = serializeSegments(hashSegments);
    }

    return url.toString();
  }

  function serializeParams(params) {
    const query = new URLSearchParams();
    for (const param of params) {
      const value = param.value + (param.hashSegments ? '#' + serializeSegments(param.hashSegments) : '');
      query.append(param.key, value);
    }
    return query.toString();
  }

  function serializeSegments(segments) {
    return segments.map(function (segment) {
      const query = serializeParams(segment.params);
      return segment.host + (query ? '?' + query : '');
    }).join('#');
  }

  /**
   * 段头展示：把绝对 URL 拆成 host + path；相对路由没有可拆的 host，原样展示。
   */
  function splitHostPath(host) {
    if (typeof host !== 'string' || !host) return { host: host || '', path: '' };
    if (/^(https?:)?\/\//i.test(host)) {
      try {
        const url = new URL(host, 'https://placeholder.invalid');
        return {
          host: url.host,
          path: url.pathname === '/' ? '' : url.pathname,
        };
      } catch (err) {
        return { host: host, path: '' };
      }
    }
    return { host: host, path: '' };
  }

  function hasParams() {
    return Boolean(activeSession && activeSession.segments.some(function (segment) {
      return segment.params.length > 0;
    }));
  }

  function isEmptyState() {
    return Boolean(activeSession) && !hasParams() && activeSession.segments.length <= 1;
  }

  function isDirty(binding) {
    return binding.param.key !== binding.originalKey || binding.param.value !== binding.originalValue;
  }

  function dirtyCount() {
    if (!activeSession) return 0;
    return activeSession.bindings.filter(isDirty).length;
  }

  function currentUrl() {
    if (!activeSession) return '';
    return dirtyCount() > 0 ? buildUrl(activeSession.baseUrl, activeSession.segments) : activeSession.baseUrl;
  }

  function displayUrl() {
    return decodeSafe(currentUrl());
  }

  function updateUrl() {
    if (!activeSession || !activeSession.urlTextEl) return;
    activeSession.urlTextEl.textContent = displayUrl();
  }

  function updateRow(binding) {
    if (isDirty(binding)) binding.row.setAttribute('data-dirty', 'true');
    else binding.row.removeAttribute('data-dirty');
    binding.keyBtn.textContent = binding.param.key;
    binding.keyBtn.title = binding.param.key;
    binding.keyBtn.setAttribute('aria-label', '复制键名 ' + binding.param.key);
    binding.valueBtn.textContent = binding.param.value;
    binding.valueBtn.title = binding.param.value;
    binding.valueBtn.setAttribute('aria-label', '复制值 ' + binding.param.value);
    binding.editBtn.setAttribute('aria-label', '编辑 ' + binding.param.key);
  }

  function finishEdit(keepValue, focusField) {
    const session = activeSession;
    if (!session || !session.editing) return false;
    const { binding, keyInput, valInput, editBox } = session.editing;
    if (keepValue) {
      if (keyInput.value.trim() === '' && keyInput.value !== binding.param.key) {
        showToast('键名不能为空', true);
        keyInput.focus();
        return false;
      }
      binding.param.key = keyInput.value;
      binding.param.value = valInput.value;
    }
    keyInput.replaceWith(binding.keyBtn);
    editBox.replaceWith(binding.valueBtn);
    binding.row.removeAttribute('data-editing');
    session.editing = null;
    updateRow(binding);
    const restoreBtn = focusField === 'key' ? binding.keyBtn : binding.valueBtn;
    restoreBtn.focus();
    return true;
  }

  function commitEdit(fromEnter, focusField) {
    const session = activeSession;
    if (!session || !session.editing) return true;
    // Enter 提交后焦点立即落回按钮，需屏蔽浏览器随后派发的合成 click（detail === 0）。
    if (fromEnter) session.ignoreSyntheticClickUntil = Date.now() + 200;
    if (!finishEdit(true, focusField)) return false;
    updateUrl();
    updateFooter();
    return true;
  }

  function cancelEdit(focusField) {
    if (!activeSession || !activeSession.editing) return;
    finishEdit(false, focusField);
    updateUrl();
  }

  function handleEditInputKeydown(event, field) {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      commitEdit(true, field);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      if (event.stopPropagation) event.stopPropagation();
      cancelEdit(field);
    }
  }

  function beginEdit(binding, focusField) {
    const session = activeSession;
    if (!session || !binding) return;
    if (session.editing && session.editing.binding === binding) return;
    if (session.editing && !commitEdit(false, 'value')) return;

    binding.row.setAttribute('data-editing', 'true');

    const keyInput = createEl('input', 'uv-input uv-key-input', { type: 'text', value: binding.param.key });
    keyInput.setAttribute('aria-label', '编辑键名 ' + binding.param.key);
    keyInput.onkeydown = function (event) {
      handleEditInputKeydown(event, 'key');
    };

    const editBox = createEl('div', 'uv-edit-box');
    const valInput = createEl('input', 'uv-input uv-val-input', { type: 'text', value: binding.param.value });
    valInput.setAttribute('aria-label', '编辑值 ' + binding.param.key);
    valInput.onkeydown = function (event) {
      handleEditInputKeydown(event, 'value');
    };

    const saveBtn = createEl('button', 'uv-icon-btn', { type: 'button', title: '保存（Enter）' });
    saveBtn.setAttribute('aria-label', '保存修改');
    saveBtn.appendChild(createIcon('check', 14, 2));
    saveBtn.onclick = function () {
      commitEdit(false, 'value');
    };

    const cancelBtn = createEl('button', 'uv-icon-btn', { type: 'button', title: '取消（Esc）' });
    cancelBtn.setAttribute('aria-label', '取消修改');
    cancelBtn.appendChild(createIcon('close', 14, 1.8));
    cancelBtn.onclick = function () {
      cancelEdit('value');
    };

    editBox.appendChild(valInput);
    editBox.appendChild(saveBtn);
    editBox.appendChild(cancelBtn);

    session.editing = { binding, keyInput, valInput, editBox };
    binding.keyBtn.replaceWith(keyInput);
    binding.valueBtn.replaceWith(editBox);

    const targetInput = focusField === 'key' ? keyInput : valInput;
    targetInput.focus();
    if (targetInput.select) targetInput.select();
  }

  function findBinding(target) {
    if (!activeSession) return null;
    for (const binding of activeSession.bindings) {
      if (binding.keyBtn === target || binding.valueBtn === target || binding.editBtn === target) return binding;
    }
    return null;
  }

  function collectFocusable(node, out) {
    for (const child of node.children) {
      const tag = child.tagName ? child.tagName.toUpperCase() : '';
      if (
        (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') &&
        !child.disabled &&
        child.tabIndex !== -1 &&
        child.offsetParent !== null
      ) {
        out.push(child);
      }
      collectFocusable(child, out);
    }
  }

  function trapTab(event) {
    const session = activeSession;
    if (!session || !session.popup) return;
    const focusables = [];
    collectFocusable(session.popup, focusables);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = session.shadow.activeElement;
    const outside = !current || !session.popup.contains(current);

    if (event.shiftKey) {
      if (current === first || outside) {
        event.preventDefault();
        last.focus();
      }
      return;
    }
    if (current === last || outside) {
      event.preventDefault();
      first.focus();
    }
  }

  function handlePopupKeydown(event) {
    const session = activeSession;
    if (!session || !session.popup) return;
    const target = event.target;

    if (event.key === 'Tab') {
      trapTab(event);
      return;
    }

    if (event.key === 'Escape' && session.editing) {
      event.preventDefault();
      if (event.stopPropagation) event.stopPropagation();
      cancelEdit('value');
      return;
    }

    if (target && target.tagName && target.tagName.toLowerCase() === 'input') return;

    const binding = findBinding(target);
    if (!binding) return;

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const index = session.bindings.indexOf(binding);
      const total = session.bindings.length;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = session.bindings[(index + step + total) % total];
      next.valueBtn.focus();
      return;
    }

    if ((event.key === 'e' || event.key === 'E') && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      beginEdit(binding, target === binding.keyBtn ? 'key' : 'value');
    }
  }

  function createSegmentHeader(segment, isBranch) {
    const head = createEl('div', 'uv-seg-head');
    if (isBranch) head.appendChild(createText('span', 'uv-hash-prefix', '#'));

    const parts = splitHostPath(segment.host);
    head.appendChild(createText('span', 'uv-host', parts.host));
    if (parts.path) head.appendChild(createText('span', 'uv-path', parts.path));
    return head;
  }

  function renderSegmentTree(container, segments, isBranch) {
    for (let i = 0; i < segments.length; i += 1) {
      const segment = segments[i];
      const target = isBranch || i > 0 ? createEl('div', 'uv-branch') : container;
      if (target !== container) container.appendChild(target);
      target.appendChild(createSegmentHeader(segment, isBranch || i > 0));
      if (segment.params.length > 0) {
        const rows = createEl('div', 'uv-rows');
        target.appendChild(rows);
        for (const param of segment.params) createRow(rows, param);
      }
    }
  }

  function createRow(container, param) {
    const row = createEl('div', 'uv-row');

    const gutter = createEl('span', 'uv-gutter');
    gutter.appendChild(createEl('span', 'uv-dirty-dot'));
    row.appendChild(gutter);

    const keyBtn = createEl('button', 'uv-key', { type: 'button', textContent: param.key, title: param.key });
    keyBtn.setAttribute('aria-label', '复制键名 ' + param.key);
    keyBtn.onclick = function (event) {
      if (isSuppressedEnterClick(event)) return;
      copy(param.key, '已复制键名');
    };

    const valueBtn = createEl('button', 'uv-val', { type: 'button', textContent: param.value, title: param.value });
    valueBtn.setAttribute('aria-label', '复制值 ' + param.value);
    valueBtn.onclick = function (event) {
      if (isSuppressedEnterClick(event)) return;
      copy(param.value, '已复制值');
    };

    const editBtn = createEl('button', 'uv-icon-btn uv-edit-btn', { type: 'button', title: '编辑键值（E）' });
    editBtn.setAttribute('aria-label', '编辑 ' + param.key);
    editBtn.appendChild(createIcon('pencil', 14, 1.7));

    row.appendChild(keyBtn);
    row.appendChild(valueBtn);
    row.appendChild(editBtn);

    const binding = {
      param: param,
      row: row,
      keyBtn: keyBtn,
      valueBtn: valueBtn,
      editBtn: editBtn,
      originalKey: param.key,
      originalValue: param.value,
    };
    activeSession.bindings.push(binding);
    editBtn.onclick = function () {
      beginEdit(binding, 'value');
    };
    container.appendChild(row);

    if (param.hashSegments && param.hashSegments.length > 0) {
      renderSegmentTree(container, param.hashSegments, true);
    }

    return binding;
  }

  function renderBody(body) {
    if (isEmptyState()) {
      body.appendChild(createText('div', 'uv-empty', '当前地址没有查询参数'));
      return;
    }

    if (activeSession.segments.length === 1) {
      const rows = createEl('div', 'uv-rows');
      body.appendChild(rows);
      for (const param of activeSession.segments[0].params) createRow(rows, param);
      return;
    }

    renderSegmentTree(body, activeSession.segments, false);
  }

  function buildFooterElement() {
    const count = dirtyCount();
    const footer = createEl('footer', 'uv-footer');

    if (count > 0) {
      footer.setAttribute('data-dirty', 'true');
      const status = createEl('span', 'uv-dirty-status');
      status.appendChild(createEl('span', 'uv-dirty-dot'));
      status.appendChild(createText('span', '', count + ' 处修改'));

      const actions = createEl('div', 'uv-footer-actions');
      const revertBtn = createEl('button', 'uv-btn', { type: 'button', title: '还原' });
      revertBtn.setAttribute('aria-label', '还原');
      revertBtn.appendChild(createIcon('undo', 13, 1.8));
      revertBtn.appendChild(createText('span', '', '还原'));
      revertBtn.onclick = revertAll;

      const applyBtn = createEl('button', 'uv-btn uv-btn-primary', { type: 'button', title: '在新标签页打开修改后的地址' });
      applyBtn.setAttribute('aria-label', '新页面打开');
      applyBtn.appendChild(createText('span', '', '新页面打开'));
      applyBtn.onclick = applyChanges;

      actions.appendChild(revertBtn);
      actions.appendChild(applyBtn);
      footer.appendChild(status);
      footer.appendChild(actions);
      return footer;
    }

    const left = createEl('span', 'uv-hint');
    if (isEmptyState()) {
      left.appendChild(createText('kbd', 'uv-kbd', 'Ctrl'));
      left.appendChild(createText('span', 'uv-sep', '+'));
      left.appendChild(createText('kbd', 'uv-kbd', 'U'));
      left.appendChild(createText('span', '', '开关'));
    } else {
      left.appendChild(createText('span', '', '单击复制'));
    }

    const right = createEl('span', 'uv-hint');
    right.appendChild(createText('kbd', 'uv-kbd', 'Esc'));
    right.appendChild(createText('span', '', '关闭'));

    footer.appendChild(left);
    footer.appendChild(right);
    return footer;
  }

  function updateFooter() {
    const session = activeSession;
    if (!session || !session.footer) return;
    const next = buildFooterElement();
    if (session.footer.parentElement) session.footer.replaceWith(next);
    else if (session.popup) session.popup.appendChild(next);
    session.footer = next;
  }

  function revertAll() {
    const session = activeSession;
    if (!session) return;
    if (session.editing) cancelEdit('value');
    for (const binding of session.bindings) {
      binding.param.key = binding.originalKey;
      binding.param.value = binding.originalValue;
      updateRow(binding);
    }
    updateUrl();
    updateFooter();
  }

  function applyChanges() {
    const session = activeSession;
    if (!session) return;
    if (session.editing && !commitEdit(false, 'value')) return;
    window.open(currentUrl(), '_blank', 'noopener');
  }

  function createHeader() {
    const session = activeSession;
    const header = createEl('header', 'uv-header');
    const top = createEl('div', 'uv-head-top');

    top.appendChild(createText('h2', 'uv-title', '网址参数'));

    const copyBtn = createEl('button', 'uv-icon-btn', { type: 'button', title: '复制完整地址' });
    copyBtn.setAttribute('aria-label', '复制地址');
    copyBtn.appendChild(createIcon('copy', 15, 1.8));
    copyBtn.onclick = function () {
      copy(currentUrl(), '已复制地址');
    };
    top.appendChild(copyBtn);

    const closeBtn = createEl('button', 'uv-icon-btn', { type: 'button', title: '关闭（Esc）' });
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.appendChild(createIcon('close', 16, 1.8));
    closeBtn.onclick = function () {
      closeViewer(true);
    };
    top.appendChild(closeBtn);

    const urlBox = createEl('div', 'uv-url-box');
    const urlText = createText('span', 'uv-url-text', displayUrl());
    urlBox.appendChild(urlText);

    header.appendChild(top);
    header.appendChild(urlBox);

    session.urlTextEl = urlText;
    session.closeBtn = closeBtn;
    return header;
  }

  function closeViewer(shouldRestoreFocus) {
    const session = activeSession;
    if (!session) return;
    activeSession = null;

    if (session.toastTimer) clearTimeout(session.toastTimer);
    if (session.outsideClickHandler) document.removeEventListener('click', session.outsideClickHandler);
    if (session.host) session.host.remove();

    const restoreTarget = session.previousFocus;
    if (
      shouldRestoreFocus &&
      restoreTarget &&
      typeof restoreTarget.focus === 'function' &&
      restoreTarget.isConnected !== false
    ) {
      restoreTarget.focus();
    }
  }

  function openViewer() {
    closeViewer(false);

    const previousFocus = document.activeElement;
    const rawHref = window.location.href;
    const segments = parseUrl(rawHref);

    const host = createEl('div', '', { id: HOST_ID });
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = createEl('style', '', { textContent: getViewerCss() });
    shadow.appendChild(styleEl);

    const scrim = createEl('div', 'uv-scrim');
    scrim.setAttribute('aria-hidden', 'true');
    scrim.onclick = function () {
      closeViewer(false);
    };
    shadow.appendChild(scrim);

    const popup = createEl('section', 'uv-popup', { id: POPUP_ID });
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-modal', 'true');
    popup.setAttribute('aria-label', '网址参数');

    const outsideClickHandler = function (event) {
      if (event.target && event.target.isConnected === false) return;
      const inside = typeof event.composedPath === 'function'
        ? event.composedPath().includes(popup)
        : popup.contains(event.target);
      if (!inside) closeViewer(false);
    };

    activeSession = {
      host: host,
      shadow: shadow,
      popup: popup,
      previousFocus: previousFocus,
      outsideClickHandler: outsideClickHandler,
      baseUrl: rawHref,
      segments: segments,
      bindings: [],
      editing: null,
      toastTimer: null,
      toastEl: null,
      ignoreSyntheticClickUntil: 0,
      footer: null,
      urlTextEl: null,
      closeBtn: null,
    };

    popup.appendChild(createHeader());
    const body = createEl('div', 'uv-body');
    renderBody(body);
    popup.appendChild(body);
    const footer = buildFooterElement();
    activeSession.footer = footer;
    popup.appendChild(footer);

    shadow.appendChild(popup);
    document.body.appendChild(host);

    document.addEventListener('click', outsideClickHandler);
    popup.addEventListener('keydown', handlePopupKeydown);

    activeSession.closeBtn.focus();
  }

  // 测试钩子：浏览器中 __URL_VIEWER_TEST__ 不存在，此分支永不执行
  if (window.__URL_VIEWER_TEST__) {
    window.__URL_VIEWER_TEST__.hooks = {
      parseUrl: parseUrl,
      buildUrl: buildUrl,
      splitHostPath: splitHostPath,
    };
  }

  GM_registerMenuCommand('查看 (Ctrl + U)', openViewer);

  document.addEventListener('keydown', function (e) {
    if (!activeSession) {
      if (isToggleShortcut(e)) {
        e.preventDefault();
        openViewer();
      }
      return;
    }
    if (e.key === 'Tab' && (!activeSession.shadow.activeElement || !activeSession.popup.contains(activeSession.shadow.activeElement))) {
      trapTab(e);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (activeSession.editing) cancelEdit('value');
      else closeViewer(true);
      return;
    }
    if (isToggleShortcut(e)) {
      e.preventDefault();
      closeViewer(true);
    }
  });
})();
