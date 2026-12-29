// ==UserScript==
// @name         查看网址
// @namespace    https://github.com/11ze
// @version      0.6.3
// @description  2026-12-09 弹窗视觉重做：玻璃面板、轻遮罩、分段地址条、嵌套子卡与拐弯说明、空态操作、深浅色统一；2026-12-03 修复 Trusted Types 页面 innerHTML 被拦导致弹窗打不开（图标改 SVG 命名空间节点构建）；2026-12-02 弹窗重设计：顶部居中面板、逐行编辑与未保存状态、多段嵌套树、深色模式、复制完整地址与新图标；2026-11-20 弹窗补 role=dialog、Esc 关闭、焦点入钮与归还；2026-11-11 按 URL 编码层级解析与重建参数，保留嵌套路由编辑，避免编码分隔符与加号改变原义
// @author       11ze
// @license      MIT
// @match        *://*/*
// @noframes
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTQiIGZpbGw9IiM0ZjQ2ZTUiLz48ZyBmaWxsPSJub25lIiBzdHJva2U9IiNmZmZmZmYiIHN0cm9rZS13aWR0aD0iNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIiB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxMiAxMikgc2NhbGUoMS42NjY3KSI+PHBhdGggZD0iTTEwIDEzYTUgNSAwIDAgMCA3LjU0LjU0bDMtM2E1IDUgMCAwIDAtNy4wNy03LjA3bC0xLjcyIDEuNzEiLz48cGF0aCBkPSJNMTQgMTFhNSA1IDAgMCAwLTcuNTQtLjU0bC0zIDNhNSA1IDAgMCAwIDcuMDcgNy4wN2wxLjcxLTEuNzEiLz48L2c+PC9zdmc+
// @grant        GM_registerMenuCommand
// @grant        GM_addStyle
// ==/UserScript==

(function () {
  'use strict';

  const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Noto Sans SC", sans-serif';
  const FONT_MONO = 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  let ICONS = null;
  let STYLES = null;
  let styleInjected = false;

  function ensureUiResources() {
    if (styleInjected) return;
    ICONS = buildIcons();
    STYLES = buildStyles();
    styleInjected = true;
    GM_addStyle(getViewerCss());
  }

  function buildIcons() {
    // 图标按 [标签, 属性] 描述，createIcon 用 createElementNS 逐节点构建：
    // 脚本 match 所有站点，部分宿主页启用 require-trusted-types-for 'script'，
    // 拼字符串写 innerHTML 会被拦截，整个弹窗都建不出来
    return {
      link: [
        ['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }],
        ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }],
      ],
      chevron: [['path', { d: 'm6 9 6 6 6-6' }]],
      copy: [
        ['rect', { x: '9', y: '9', width: '11', height: '11', rx: '2' }],
        ['path', { d: 'M5 15V5a2 2 0 0 1 2-2h10' }],
      ],
      close: [['path', { d: 'M18 6 6 18M6 6l12 12' }]],
      corner: [
        ['path', { d: 'M4 4v7a4 4 0 0 0 4 4h12' }],
        ['path', { d: 'm16 11 4 4-4 4' }],
      ],
      pencil: [
        ['path', { d: 'M12 20h9' }],
        ['path', { d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z' }],
      ],
      check: [['path', { d: 'M20 6 9 17l-5-5' }]],
      undo: [
        ['path', { d: 'M9 14 4 9l5-5' }],
        ['path', { d: 'M4 9h10a6 6 0 0 1 6 6v1' }],
      ],
      arrow: [
        ['path', { d: 'M7 17 17 7' }],
        ['path', { d: 'M7 7h10v10' }],
      ],
      unlink: [
        ['path', { d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' }],
        ['path', { d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' }],
        ['line', { x1: '4', y1: '4', x2: '20', y2: '20' }],
      ],
    };
  }

  function buildStyles() {
    const FOOTER_BTN_STYLE = {
      display: 'flex',
      alignItems: 'center',
      gap: '5px',
      height: '32px',
      padding: '0 12px',
      borderRadius: '8px',
      fontSize: '11.5px',
      fontWeight: '620',
      cursor: 'pointer',
    };
    return {
    popup: {
      position: 'fixed',
      top: 'max(16px, 9vh)',
      left: '0',
      right: '0',
      margin: '0 auto',
      width: 'min(500px, calc(100vw - 32px))',
      maxHeight: '80vh',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      zIndex: '9999',
      background: 'var(--pv-surface)',
      WebkitBackdropFilter: 'var(--pv-backdrop)',
      backdropFilter: 'var(--pv-backdrop)',
      border: '1px solid var(--pv-border)',
      borderRadius: '18px',
      boxShadow: 'var(--pv-shadow)',
      color: 'var(--pv-ink)',
      fontFamily: FONT_SANS,
      fontSize: '13px',
      lineHeight: '1.45',
      textAlign: 'left',
    },
    scrim: {
      position: 'fixed',
      top: '0',
      left: '0',
      right: '0',
      bottom: '0',
      zIndex: '9998',
    },
    header: { flex: 'none', padding: '15px 14px 0' },
    headTop: { display: 'flex', alignItems: 'center', gap: '10px' },
    titleIcon: {
      flex: 'none',
      width: '26px',
      height: '26px',
      borderRadius: '8px',
      background: 'var(--pv-tile-bg)',
      boxShadow: 'var(--pv-tile-shadow)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--pv-tile-ink)',
    },
    title: { flex: '1', margin: '0', fontSize: '13.5px', fontWeight: '640', letterSpacing: '0.01em' },
    iconBtn: {
      flex: 'none',
      width: '28px',
      height: '28px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: 0,
      borderRadius: '7px',
      cursor: 'pointer',
      padding: '0',
    },
    copyBtn: {
      flex: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '5px',
      height: '27px',
      padding: '0 9px',
      border: 0,
      borderRadius: '7px',
      cursor: 'pointer',
      fontSize: '11.5px',
      fontWeight: '600',
    },
    urlRow: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      minHeight: '34px',
      marginTop: '11px',
      padding: '7px 8px 7px 11px',
      boxSizing: 'border-box',
      border: '1px solid var(--pv-url-border)',
      borderRadius: '10px',
      background: 'var(--pv-url-bg)',
      boxShadow: 'var(--pv-url-shadow)',
    },
    urlToggle: {
      flex: '1 1 auto',
      minWidth: '0',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '0',
      border: 0,
      background: 'none',
      color: 'inherit',
      cursor: 'pointer',
      textAlign: 'left',
    },
    body: { flex: '1 1 auto', minHeight: '0', overflowY: 'auto' },
    sectionLabel: { padding: '16px 16px 6px', display: 'flex', alignItems: 'center', gap: '8px' },
    sectionText: { fontSize: '10.5px', fontWeight: '680', letterSpacing: '0.1em', color: 'var(--pv-muted)' },
    hairline: {
      flex: '1',
      height: '1px',
      background: 'linear-gradient(90deg, var(--pv-hairline), transparent)',
    },
    rows: { display: 'flex', flexDirection: 'column', gap: '1px', padding: '0 8px 10px' },
    cardRows: { display: 'flex', flexDirection: 'column', gap: '1px', padding: '0 4px 3px 26px' },
    row: { display: 'flex', alignItems: 'center', gap: '2px', minHeight: '36px', borderRadius: '9px', padding: '0 4px' },
    gutter: { flex: 'none', width: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    dot: { width: '5px', height: '5px', borderRadius: '50%', background: 'var(--pv-dirty-dot)' },
    key: {
      flex: '0 0 118px',
      minWidth: '0',
      padding: '8px 6px',
      border: 0,
      borderRadius: '6px',
      background: 'none',
      color: 'var(--pv-key)',
      fontSize: '12px',
      fontWeight: '560',
      lineHeight: '1.4',
      textAlign: 'left',
      cursor: 'pointer',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
    value: {
      flex: '1 1 auto',
      minWidth: '0',
      padding: '8px 6px',
      border: 0,
      borderRadius: '6px',
      background: 'none',
      color: 'var(--pv-value)',
      fontFamily: FONT_MONO,
      fontSize: '12.5px',
      lineHeight: '1.45',
      textAlign: 'left',
      cursor: 'pointer',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
    pencil: {
      flex: 'none',
      width: '26px',
      height: '26px',
      marginLeft: '2px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: 0,
      borderRadius: '6px',
      cursor: 'pointer',
      padding: '0',
    },
    input: {
      flex: '1 1 auto',
      minWidth: '0',
      height: '30px',
      boxSizing: 'border-box',
      border: '1px solid var(--pv-input-border)',
      borderRadius: '7px',
      background: 'var(--pv-input-bg)',
      color: 'var(--pv-ink)',
      fontFamily: FONT_MONO,
      fontSize: '12.5px',
      padding: '0 8px',
      outline: 'none',
      boxShadow: '0 0 0 3px var(--pv-ring)',
    },
    miniBtn: {
      flex: 'none',
      width: '26px',
      height: '26px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: 0,
      borderRadius: '6px',
      cursor: 'pointer',
      padding: '0',
    },
    segHead: { display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 8px 4px', minWidth: '0' },
    segDot: { flex: 'none', width: '6px', height: '6px', borderRadius: '50%', alignSelf: 'center' },
    host: {
      fontFamily: FONT_MONO,
      fontSize: '11.5px',
      fontWeight: '600',
      color: 'var(--pv-ink)',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
    path: {
      fontFamily: FONT_MONO,
      fontSize: '11.5px',
      color: 'var(--pv-muted)',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
    },
    chip: {
      marginLeft: 'auto',
      flex: 'none',
      padding: '2px 6px',
      borderRadius: '5px',
      background: 'var(--pv-chip-bg)',
      fontSize: '10px',
      lineHeight: '1.4',
      color: 'var(--pv-muted)',
      whiteSpace: 'nowrap',
    },
    card: {
      position: 'relative',
      marginLeft: '10px',
      padding: '4px 4px 5px',
      border: '1px solid var(--pv-card-border)',
      background: 'var(--pv-card-1)',
      borderRadius: '12px',
    },
    cardNode: {
      position: 'absolute',
      left: '8px',
      top: '9px',
      width: '18px',
      height: '18px',
      boxSizing: 'border-box',
      borderRadius: '6px',
      background: 'var(--pv-node-bg)',
      border: '1px solid var(--pv-node-border)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: FONT_MONO,
      fontSize: '9.5px',
      fontWeight: '600',
      lineHeight: '1',
      color: 'var(--pv-accent)',
    },
    caption: { display: 'flex', alignItems: 'center', gap: '7px', padding: '10px 10px 4px' },
    captionText: { fontSize: '10.5px', letterSpacing: '0.02em', color: 'var(--pv-muted)' },
    footer: {
      flex: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '11px 16px 12px',
      borderTop: '1px solid var(--pv-hairline)',
    },
    footerDirty: {
      flex: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '10px 12px 10px 14px',
      borderTop: '1px solid var(--pv-hairline)',
      background: 'var(--pv-footer-dirty-bg)',
    },
    hint: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10.5px', color: 'var(--pv-muted)' },
    sep: { color: 'var(--pv-sep)' },
    kbd: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: '17px',
      height: '17px',
      boxSizing: 'border-box',
      padding: '0 4px',
      border: '1px solid var(--pv-kbd-border)',
      borderBottomWidth: '2px',
      borderRadius: '4px',
      background: 'var(--pv-kbd-bg)',
      fontFamily: FONT_MONO,
      fontSize: '9px',
      color: 'var(--pv-kbd-ink)',
    },
    dirtyChip: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      height: '24px',
      padding: '0 9px',
      borderRadius: '999px',
      background: 'var(--pv-dirty-bg)',
      border: '1px solid var(--pv-amber-border)',
      fontSize: '11px',
      fontWeight: '620',
      color: 'var(--pv-dirty-ink)',
    },
    ghostBtn: Object.assign({}, FOOTER_BTN_STYLE),
    primaryBtn: Object.assign({}, FOOTER_BTN_STYLE),
    empty: { padding: '26px 30px 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' },
    emptyTile: {
      width: '48px',
      height: '48px',
      borderRadius: '15px',
      background: 'var(--pv-empty-tile)',
      border: '1px solid var(--pv-empty-border)',
      boxShadow: 'var(--pv-empty-shadow)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--pv-empty-ink)',
    },
    emptyTitle: { marginTop: '14px', fontSize: '13.5px', fontWeight: '640', color: 'var(--pv-ink)' },
    emptyDesc: { marginTop: '6px', maxWidth: '320px', fontSize: '11.5px', lineHeight: '1.65', color: 'var(--pv-muted)' },
    emptyActions: { display: 'flex', alignItems: 'center', gap: '8px', marginTop: '18px' },
    emptyBtn: {
      display: 'flex',
      alignItems: 'center',
      gap: '5px',
      height: '32px',
      padding: '0 13px',
      border: '1px solid var(--pv-btn-border)',
      borderRadius: '8px',
      background: 'var(--pv-btn-bg)',
      color: 'var(--pv-secondary)',
      fontSize: '11.5px',
      fontWeight: '620',
      cursor: 'pointer',
    },
    emptyPrimary: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      height: '32px',
      padding: '0 13px',
      border: 0,
      borderRadius: '8px',
      background: 'var(--pv-accent)',
      color: 'var(--pv-accent-fg)',
      fontSize: '11.5px',
      fontWeight: '620',
      cursor: 'pointer',
      boxShadow: 'var(--pv-accent-shadow)',
    },
    toast: {
      position: 'absolute',
      left: '50%',
      bottom: '54px',
      transform: 'translateX(-50%)',
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      padding: '7px 11px',
      borderRadius: '8px',
      background: 'var(--pv-toast-bg)',
      border: '1px solid var(--pv-toast-border)',
      color: 'var(--pv-toast-fg)',
      fontSize: '11.5px',
      fontWeight: '600',
      whiteSpace: 'nowrap',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.22)',
      pointerEvents: 'none',
      zIndex: '1',
    },
    toastError: { background: 'var(--pv-error)', color: '#fff', borderColor: 'var(--pv-error)' },
    };
  }

  function getViewerCss() {
    return `
    .pv-root {
      --pv-surface: rgba(255, 255, 255, 0.94);
      --pv-backdrop: blur(30px) saturate(150%);
      --pv-ink: #16161a;
      --pv-secondary: #3f3f46;
      --pv-muted: #71717a;
      --pv-key: #5f5f68;
      --pv-value: #16161a;
      --pv-pencil: #8a8a93;
      --pv-url: #4b4b55;
      --pv-url-bg: #f4f4f6;
      --pv-url-border: rgba(12, 12, 16, 0.05);
      --pv-url-shadow: inset 0 1px 2px rgba(12, 12, 16, 0.04);
      --pv-border: rgba(255, 255, 255, 0.72);
      --pv-hairline: rgba(12, 12, 16, 0.07);
      --pv-soft: #f2f2f5;
      --pv-row-hover: #f5f5f7;
      --pv-card-row-hover: #ffffff;
      --pv-accent: #2f4fe0;
      --pv-accent-fg: #ffffff;
      --pv-accent-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 2px rgba(47, 79, 224, 0.3);
      --pv-focus: #2f4fe0;
      --pv-tile-bg: #2f4fe0;
      --pv-tile-ink: #ffffff;
      --pv-tile-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 1px 2px rgba(47, 79, 224, 0.3);
      --pv-card-1: #f6f6f8;
      --pv-card-border: rgba(12, 12, 16, 0.055);
      --pv-node-bg: #ffffff;
      --pv-node-border: rgba(12, 12, 16, 0.08);
      --pv-chip-bg: rgba(12, 12, 16, 0.055);
      --pv-dirty-bg: rgba(180, 83, 9, 0.055);
      --pv-dirty-bg-hover: rgba(180, 83, 9, 0.09);
      --pv-dirty-ink: #92400e;
      --pv-dirty-dot: #b45309;
      --pv-amber-border: rgba(180, 83, 9, 0.16);
      --pv-footer-dirty-bg: rgba(251, 251, 252, 0.92);
      --pv-btn-bg: #ffffff;
      --pv-btn-border: rgba(12, 12, 16, 0.1);
      --pv-primary-bg: #16161a;
      --pv-primary-fg: #ffffff;
      --pv-primary-hover: #000000;
      --pv-toast-bg: #16161a;
      --pv-toast-fg: #ffffff;
      --pv-toast-border: rgba(255, 255, 255, 0.12);
      --pv-error: #dc2626;
      --pv-kbd-bg: #ffffff;
      --pv-kbd-border: rgba(12, 12, 16, 0.1);
      --pv-kbd-ink: #5f5f68;
      --pv-sep: #d4d4d8;
      --pv-shadow: 0 0 0 1px rgba(12, 12, 16, 0.08), 0 1px 2px rgba(12, 12, 16, 0.04), 0 18px 36px -12px rgba(12, 12, 16, 0.18), 0 48px 90px -30px rgba(12, 12, 16, 0.4);
      --pv-dot-root: #16161a;
      --pv-halo: #f1f1f4;
      --pv-input-bg: #ffffff;
      --pv-input-border: #2f4fe0;
      --pv-ring: rgba(47, 79, 224, 0.13);
      --pv-empty-tile: linear-gradient(180deg, #f7f7f9 0%, #f1f1f4 100%);
      --pv-empty-border: rgba(12, 12, 16, 0.07);
      --pv-empty-shadow: 0 6px 14px -6px rgba(12, 12, 16, 0.18), inset 0 1px 0 #ffffff;
      --pv-empty-ink: #9a9aa3;
      color-scheme: light;
    }

    @media (prefers-color-scheme: dark) {
      .pv-root {
        --pv-surface: rgba(24, 24, 29, 0.92);
        --pv-backdrop: blur(30px) saturate(150%);
        --pv-ink: #f5f5f7;
        --pv-secondary: #d4d4dc;
        --pv-muted: #9a9aa4;
        --pv-key: #a8a8b2;
        --pv-value: #f0f0f3;
        --pv-pencil: #8f8f99;
        --pv-url: #c9c9d1;
        --pv-url-bg: rgba(255, 255, 255, 0.055);
        --pv-url-border: rgba(255, 255, 255, 0.06);
        --pv-url-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.25);
        --pv-border: rgba(255, 255, 255, 0.09);
        --pv-hairline: rgba(255, 255, 255, 0.08);
        --pv-soft: rgba(255, 255, 255, 0.08);
        --pv-row-hover: rgba(255, 255, 255, 0.045);
        --pv-card-row-hover: rgba(255, 255, 255, 0.07);
        --pv-accent: #8fa1ff;
        --pv-accent-fg: #ffffff;
        --pv-accent-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 2px rgba(0, 0, 0, 0.4);
        --pv-focus: #8fa1ff;
        --pv-tile-bg: #2f4fe0;
        --pv-tile-ink: #ffffff;
        --pv-tile-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 1px 2px rgba(0, 0, 0, 0.45);
        --pv-card-1: #1f1f25;
        --pv-card-border: rgba(255, 255, 255, 0.06);
        --pv-node-bg: #26262d;
        --pv-node-border: rgba(255, 255, 255, 0.1);
        --pv-chip-bg: rgba(255, 255, 255, 0.08);
        --pv-dirty-bg: rgba(251, 191, 36, 0.1);
        --pv-dirty-bg-hover: rgba(251, 191, 36, 0.14);
        --pv-dirty-ink: #fbbf24;
        --pv-dirty-dot: #fbbf24;
        --pv-amber-border: rgba(251, 191, 36, 0.22);
        --pv-footer-dirty-bg: rgba(23, 23, 26, 0.92);
        --pv-btn-bg: rgba(255, 255, 255, 0.06);
        --pv-btn-border: rgba(255, 255, 255, 0.12);
        --pv-primary-bg: #f5f5f7;
        --pv-primary-fg: #16161a;
        --pv-primary-hover: #ffffff;
        --pv-toast-bg: #f5f5f7;
        --pv-toast-fg: #16161a;
        --pv-toast-border: rgba(0, 0, 0, 0.1);
        --pv-kbd-bg: rgba(255, 255, 255, 0.06);
        --pv-kbd-border: rgba(255, 255, 255, 0.12);
        --pv-kbd-ink: #c9c9d1;
        --pv-sep: #3f3f46;
        --pv-shadow: 0 0 0 1px rgba(0, 0, 0, 0.55), 0 1px 0 rgba(255, 255, 255, 0.045) inset, 0 24px 48px -16px rgba(0, 0, 0, 0.7), 0 60px 100px -30px rgba(0, 0, 0, 0.85);
        --pv-dot-root: #f5f5f7;
        --pv-halo: rgba(255, 255, 255, 0.08);
        --pv-input-bg: #1f1f25;
        --pv-input-border: #8fa1ff;
        --pv-ring: rgba(143, 161, 255, 0.18);
        --pv-empty-tile: #232329;
        --pv-empty-border: rgba(255, 255, 255, 0.08);
        --pv-empty-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
        --pv-empty-ink: #9a9aa4;
        color-scheme: dark;
      }
    }

    .pv-root,
    .pv-root * {
      box-sizing: border-box;
    }

    .pv-root {
      font-family: ${FONT_SANS};
      text-align: left;
      -webkit-font-smoothing: antialiased;
    }

    .pv-root button,
    .pv-root input {
      font-family: inherit;
    }

    .pv-scrim {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      z-index: 9998;
      background: rgba(16, 16, 21, 0.14);
      animation: pv-fade 0.2s ease-out;
    }

    @media (prefers-color-scheme: dark) {
      .pv-scrim {
        background: rgba(0, 0, 0, 0.28);
      }
    }

    @keyframes pv-fade {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    .pv-popup {
      animation: pv-in 0.22s cubic-bezier(0.16, 1, 0.3, 1);
    }

    @keyframes pv-in {
      from { opacity: 0; transform: translateY(10px) scale(0.99); }
      to { opacity: 1; transform: none; }
    }

    .pv-url-text {
      display: block;
      flex: 1 1 auto;
      min-width: 0;
      font-family: ${FONT_MONO};
      font-size: 11.5px;
      line-height: 1.6;
      color: var(--pv-url);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      text-align: left;
    }

    .pv-url-text.expanded {
      white-space: normal;
      overflow-wrap: anywhere;
      word-break: break-all;
      max-height: 92px;
      overflow-y: auto;
      text-overflow: clip;
    }

    .pv-chevron {
      display: flex;
      flex: none;
      color: var(--pv-muted);
      transition: transform 0.15s ease;
    }

    .pv-chevron.expanded {
      transform: rotate(180deg);
    }

    .pv-icon-btn {
      background: none;
      border: 0;
      color: var(--pv-muted);
    }

    .pv-icon-btn:hover {
      background: var(--pv-soft);
      color: var(--pv-ink);
    }

    .pv-copy-btn {
      background: none;
      border: 0;
      color: var(--pv-muted);
      transition: background-color 0.12s ease, color 0.12s ease;
    }

    .pv-copy-btn:hover {
      background: var(--pv-soft);
      color: var(--pv-ink);
    }

    .pv-pencil {
      color: var(--pv-pencil);
      background: none;
      opacity: 0.55;
    }

    .pv-pencil:hover {
      background: var(--pv-soft);
      color: var(--pv-accent);
      opacity: 1;
    }

    .pv-mini-btn {
      color: var(--pv-key);
      background: none;
    }

    .pv-mini-btn.muted {
      color: var(--pv-muted);
    }

    .pv-mini-btn:hover {
      background: var(--pv-soft);
    }

    .pv-btn-ghost {
      background: var(--pv-btn-bg);
      border: 1px solid var(--pv-btn-border);
      color: var(--pv-secondary);
    }

    .pv-btn-ghost:hover {
      background: var(--pv-row-hover);
    }

    .pv-btn-primary {
      background: var(--pv-primary-bg);
      border: 0;
      color: var(--pv-primary-fg);
    }

    .pv-btn-primary:hover {
      background: var(--pv-primary-hover);
    }

    .pv-empty-btn {
      background: var(--pv-btn-bg);
      border: 1px solid var(--pv-btn-border);
      color: var(--pv-secondary);
    }

    .pv-empty-btn:hover {
      background: var(--pv-row-hover);
    }

    .pv-empty-primary {
      background: var(--pv-accent);
      border: 0;
      color: var(--pv-accent-fg);
      box-shadow: var(--pv-accent-shadow);
    }

    .pv-empty-primary:hover {
      background: #2845c9;
    }

    .pv-row {
      transition: background-color 0.12s ease;
    }

    .pv-row:not(.editing):hover {
      background: var(--pv-row-hover);
    }

    .pv-card .pv-row:not(.editing):hover {
      background: var(--pv-card-row-hover);
    }

    .pv-row.dirty:not(.editing) {
      background: var(--pv-dirty-bg);
    }

    .pv-row.dirty:not(.editing):hover {
      background: var(--pv-dirty-bg-hover);
    }

    .pv-row .pv-dirty-dot {
      display: none;
    }

    .pv-row.dirty .pv-dirty-dot {
      display: block;
    }

    .pv-caption svg {
      color: var(--pv-caption-ink, var(--pv-muted));
    }

    .pv-popup button:focus-visible {
      outline: 2px solid var(--pv-focus);
      outline-offset: 2px;
    }

    .pv-popup .pv-key:focus-visible,
    .pv-popup .pv-val:focus-visible {
      outline-offset: -2px;
    }

    .pv-toast {
      animation: pv-toast-in 0.16s ease-out;
    }

    @keyframes pv-toast-in {
      from { opacity: 0; transform: translate(-50%, 4px); }
      to { opacity: 1; transform: translate(-50%, 0); }
    }

    @media (prefers-reduced-motion: reduce) {
      .pv-popup,
      .pv-toast,
      .pv-scrim {
        animation: none;
      }
    }
  `;
  }


  // ==================== 工具函数 ====================
  function setStyles(el, styles) {
    Object.assign(el.style, styles);
  }

  function createEl(tag, styles, props) {
    const el = document.createElement(tag);
    if (styles) setStyles(el, styles);
    if (props) Object.assign(el, props);
    return el;
  }

  function createIcon(name, size, strokeWidth) {
    const wrap = createEl('span', { display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' });
    wrap.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(strokeWidth));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    for (const [tag, attrs] of ICONS[name]) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      svg.appendChild(node);
    }
    wrap.appendChild(svg);
    return wrap;
  }

  function text(value, styles) {
    const props = { textContent: value };
    const clean = {};
    if (styles) {
      for (const key of Object.keys(styles)) {
        if (key === 'className') props.className = styles[key];
        else clean[key] = styles[key];
      }
    }
    return createEl('span', clean, props);
  }

  function kbd(value) {
    return createEl('kbd', STYLES.kbd, { textContent: value });
  }

  function sep(value) {
    return createEl('span', STYLES.sep, { textContent: value });
  }

  function decodeSafe(value) {
    try {
      return decodeURIComponent(value);
    } catch (err) {
      return value;
    }
  }

  // ==================== 复制与提示 ====================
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
    if (!activePopup || !session) return;
    if (session.toastTimer) {
      clearTimeout(session.toastTimer);
      session.toastTimer = null;
    }
    if (session.toastEl) {
      session.toastEl.remove();
      session.toastEl = null;
    }
    const toast = createEl('div', isError ? Object.assign({}, STYLES.toast, STYLES.toastError) : STYLES.toast, {
      className: 'pv-toast',
    });
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.appendChild(createIcon(isError ? 'close' : 'check', 12, isError ? 1.9 : 2.6));
    toast.appendChild(text(message));
    activePopup.appendChild(toast);
    session.toastEl = toast;
    session.toastTimer = setTimeout(function () {
      toast.remove();
      if (session && session.toastEl === toast) session.toastEl = null;
      if (session) session.toastTimer = null;
    }, 1500);
  }

  function copy(value, message) {
    copyTextToClipboard(value).then(
      function () {
        showToast(message);
      },
      function () {
        showToast('复制失败', true);
      }
    );
  }

  // ==================== URL 解析与重建 ====================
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

  // ==================== 会话 ====================
  let activePopup = null;
  let outsideClickHandler = null;
  let previousFocus = null;
  let session = null;

  function hasParams() {
    return Boolean(session && session.segments.some(function (segment) {
      return segment.params.length > 0;
    }));
  }

  function isEmptyState() {
    return Boolean(session) && !hasParams() && session.segments.length <= 1;
  }

  function isDirty(binding) {
    return binding.param.value !== binding.original;
  }

  function dirtyCount() {
    if (!session) return 0;
    return session.bindings.filter(isDirty).length;
  }

  function hasDirty() {
    return dirtyCount() > 0;
  }

  function currentUrl() {
    return hasDirty() ? buildUrl(session.baseUrl, session.segments) : session.baseUrl;
  }

  function displayUrl() {
    return decodeSafe(currentUrl());
  }

  function updateUrl() {
    if (!session || !session.urlTextEl) return;
    session.urlTextEl.textContent = displayUrl();
  }

  function toggleUrl() {
    if (!session) return;
    session.expanded = !session.expanded;
    session.urlTextEl.classList.toggle('expanded', session.expanded);
    session.chevronEl.classList.toggle('expanded', session.expanded);
    session.urlToggle.setAttribute('aria-expanded', session.expanded ? 'true' : 'false');
    session.urlToggle.setAttribute('aria-label', session.expanded ? '收起完整地址' : '展开完整地址');
    session.urlToggle.title = session.expanded ? '收起完整地址' : '展开完整地址';
  }

  function copyUrl() {
    copy(currentUrl(), '已复制地址');
  }

  // ==================== 行绑定与编辑 ====================
  function updateRow(binding) {
    const dirty = isDirty(binding);
    binding.row.classList.toggle('dirty', dirty);
    if (binding.valueBtn) {
      binding.valueBtn.textContent = binding.param.value;
      binding.valueBtn.title = binding.param.value;
      binding.valueBtn.setAttribute('aria-label', '复制值 ' + binding.param.value);
    }
  }

  function finishEdit(keepValue) {
    const binding = session.editing;
    if (!binding) return;
    if (keepValue) binding.param.value = binding.input.value;
    binding.input.replaceWith(binding.valueBtn);
    if (binding.checkBtn) {
      binding.checkBtn.remove();
      binding.checkBtn = null;
    }
    if (binding.cancelBtn) {
      binding.cancelBtn.remove();
      binding.cancelBtn = null;
    }
    binding.pencil.style.display = '';
    binding.row.classList.remove('editing');
    binding.input = null;
    session.editing = null;
    updateRow(binding);
    binding.valueBtn.focus();
  }

  function commitEdit() {
    if (!session || !session.editing) return;
    finishEdit(true);
    updateUrl();
    updateFooter();
  }

  function cancelEdit() {
    if (!session || !session.editing) return;
    finishEdit(false);
    updateUrl();
  }

  function beginEdit(binding) {
    if (!session || !binding || session.editing === binding) return;
    if (session.editing) commitEdit();
    session.editing = binding;
    binding.row.classList.add('editing');

    const input = createEl('input', STYLES.input, { type: 'text', value: binding.param.value });
    input.setAttribute('aria-label', '编辑 ' + binding.param.key);
    input.onkeydown = function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        commitEdit();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if (event.stopPropagation) event.stopPropagation();
        cancelEdit();
      }
    };
    binding.input = input;
    binding.valueBtn.replaceWith(input);
    binding.pencil.style.display = 'none';

    const check = createEl('button', STYLES.miniBtn, { type: 'button', className: 'pv-mini-btn' });
    check.setAttribute('aria-label', '保存修改');
    check.title = '保存（Enter）';
    check.appendChild(createIcon('check', 14, 2));
    check.onclick = commitEdit;

    const cancel = createEl('button', STYLES.miniBtn, { type: 'button', className: 'pv-mini-btn muted' });
    cancel.setAttribute('aria-label', '取消修改');
    cancel.title = '取消（Esc）';
    cancel.appendChild(createIcon('close', 14, 1.8));
    cancel.onclick = cancelEdit;

    binding.checkBtn = check;
    binding.cancelBtn = cancel;
    binding.row.appendChild(check);
    binding.row.appendChild(cancel);

    input.focus();
    if (input.select) input.select();
  }

  function findBinding(target) {
    if (!session) return null;
    for (const binding of session.bindings) {
      if (binding.keyBtn === target || binding.valueBtn === target || binding.pencil === target) return binding;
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
    if (!activePopup) return;
    const focusables = [];
    collectFocusable(activePopup, focusables);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const current = document.activeElement;
    const outside = !activePopup.contains(current);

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
    if (!session || !activePopup) return;
    const target = event.target;

    if (event.key === 'Tab') {
      trapTab(event);
      return;
    }

    if (event.key === 'Escape' && session.editing) {
      event.preventDefault();
      if (event.stopPropagation) event.stopPropagation();
      cancelEdit();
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
      beginEdit(binding);
    }
  }

  // ==================== 渲染 ====================
  function createSectionLabel(label) {
    const row = createEl('div', STYLES.sectionLabel, { className: 'pv-section' });
    row.appendChild(text(label, Object.assign({}, STYLES.sectionText, { className: 'pv-section-text' })));
    row.appendChild(createEl('span', Object.assign({}, STYLES.hairline, { className: 'pv-hairline' })));
    return row;
  }

  function createChainHint(label) {
    const row = createEl('div', STYLES.caption, { className: 'pv-caption' });
    row.appendChild(createIcon('corner', 13, 1.9));
    row.appendChild(text(label, Object.assign({}, STYLES.captionText, { className: 'pv-caption-text' })));
    row.appendChild(createEl('span', { flex: '1', height: '1px', background: 'var(--pv-hairline)' }));
    return row;
  }

  function createSegmentHeader(segment, level) {
    const head = createEl('div', STYLES.segHead, { className: 'pv-seg-head' });
    if (level > 0) head.style.paddingLeft = '36px';
    if (level === 0) {
      const dot = createEl('span', STYLES.segDot, { className: 'pv-seg-dot' });
      dot.style.background = 'var(--pv-dot-root)';
      dot.style.boxShadow = '0 0 0 3px var(--pv-halo)';
      head.appendChild(dot);
    }

    const parts = splitHostPath(segment.host);
    head.appendChild(text(parts.host, Object.assign({}, STYLES.host, { className: 'pv-host' })));
    if (parts.path) head.appendChild(text(parts.path, Object.assign({}, STYLES.path, { className: 'pv-path' })));
    head.appendChild(text(
      segment.params.length ? segment.params.length + ' 个参数' : '无参数',
      Object.assign({}, STYLES.chip, { className: 'pv-chip' })
    ));
    return head;
  }

  function createCard(level) {
    const depth = Math.min(level, 3);
    const card = createEl('div', Object.assign({}, STYLES.card, {
      marginTop: level === 1 ? '2px' : '4px',
    }), { className: 'pv-card pv-depth-' + depth });

    const node = createEl('span', STYLES.cardNode, { className: 'pv-card-node', textContent: String(level + 1) });
    node.setAttribute('aria-hidden', 'true');
    card.appendChild(node);
    return card;
  }

  function renderSegmentContent(container, segment, level) {
    container.appendChild(createSegmentHeader(segment, level));
    if (segment.params.length === 0) return;
    const isRoot = level === 0;
    const rows = createEl('div', isRoot ? STYLES.rows : STYLES.cardRows, {
      className: isRoot ? 'pv-rows' : 'pv-card-rows',
    });
    container.appendChild(rows);
    for (const param of segment.params) createRow(rows, param, level);
  }

  function createChainCard(segments, level) {
    const card = createCard(level);
    renderSegmentContent(card, segments[0], level);

    if (segments.length > 1) {
      card.appendChild(createChainCard(segments.slice(1), level + 1));
    }
    return card;
  }

  function createRow(container, param, level) {
    const row = createEl('div', STYLES.row, { className: 'pv-row' });
    const gutter = createEl('span', STYLES.gutter);
    gutter.appendChild(createEl('span', STYLES.dot, { className: 'pv-dirty-dot' }));
    row.appendChild(gutter);

    const keyBtn = createEl('button', STYLES.key, { type: 'button', className: 'pv-key', textContent: param.key });
    keyBtn.setAttribute('aria-label', '复制键名 ' + param.key);
    keyBtn.title = param.key;
    keyBtn.onclick = function () {
      copy(param.key, '已复制键名');
    };

    const valueBtn = createEl('button', STYLES.value, { type: 'button', className: 'pv-val', textContent: param.value });
    valueBtn.setAttribute('aria-label', '复制值 ' + param.value);
    valueBtn.title = param.value;
    valueBtn.onclick = function () {
      copy(param.value, '已复制值');
    };

    const pencil = createEl('button', STYLES.pencil, { type: 'button', className: 'pv-pencil' });
    pencil.setAttribute('aria-label', '编辑 ' + param.key);
    pencil.title = '编辑值';
    pencil.appendChild(createIcon('pencil', 14, 1.7));

    row.appendChild(keyBtn);
    row.appendChild(valueBtn);
    row.appendChild(pencil);

    const binding = {
      param: param,
      row: row,
      keyBtn: keyBtn,
      valueBtn: valueBtn,
      pencil: pencil,
      input: null,
      checkBtn: null,
      cancelBtn: null,
      original: param.value,
    };
    session.bindings.push(binding);
    pencil.onclick = function () {
      beginEdit(binding);
    };
    container.appendChild(row);

    if (param.hashSegments && param.hashSegments.length > 0) {
      container.appendChild(createChainHint('值里还有一段地址'));
      container.appendChild(createChainCard(param.hashSegments, level + 1));
    }

    return binding;
  }

  function renderEmpty(body) {
    const wrap = createEl('div', STYLES.empty, { className: 'pv-empty' });
    const tile = createEl('div', STYLES.emptyTile, { className: 'pv-empty-tile' });
    tile.setAttribute('aria-hidden', 'true');
    tile.appendChild(createIcon('unlink', 21, 1.7));
    wrap.appendChild(tile);
    wrap.appendChild(text('这个地址没有查询参数', Object.assign({}, STYLES.emptyTitle, { className: 'pv-empty-title' })));

    const desc = createEl('div', STYLES.emptyDesc, { className: 'pv-empty-desc' });
    desc.appendChild(text('没有可查看或编辑的键值。'));
    wrap.appendChild(desc);

    const actions = createEl('div', STYLES.emptyActions, { className: 'pv-empty-actions' });
    const closeBtn = createEl('button', STYLES.emptyBtn, { type: 'button', className: 'pv-empty-btn', textContent: '关闭' });
    closeBtn.onclick = function () {
      closeViewer();
    };
    const copyBtn = createEl('button', STYLES.emptyPrimary, { type: 'button', className: 'pv-empty-primary' });
    copyBtn.setAttribute('aria-label', '复制地址');
    copyBtn.appendChild(createIcon('copy', 12, 1.8));
    copyBtn.appendChild(text('复制地址'));
    copyBtn.onclick = copyUrl;
    actions.appendChild(closeBtn);
    actions.appendChild(copyBtn);
    wrap.appendChild(actions);

    body.appendChild(wrap);
  }

  function renderBody(body) {
    if (isEmptyState()) {
      renderEmpty(body);
      return;
    }

    if (session.segments.length === 1) {
      const rows = createEl('div', STYLES.rows, { className: 'pv-rows' });
      rows.style.marginTop = '14px';
      body.appendChild(rows);
      for (const param of session.segments[0].params) createRow(rows, param, 0);
      return;
    }

    body.appendChild(createSectionLabel('路由与参数'));
    const rootWrap = createEl('div', { paddingLeft: '10px' }, { className: 'pv-root-seg' });
    body.appendChild(rootWrap);
    renderSegmentContent(rootWrap, session.segments[0], 0);
    body.appendChild(createChainHint('另一段地址在 # 后'));
    body.appendChild(createChainCard(session.segments.slice(1), 1));
  }

  function buildHintFooter() {
    const footer = createEl('footer', Object.assign({}, STYLES.footer, { justifyContent: 'space-between' }), { className: 'pv-footer' });
    const left = createEl('span', STYLES.hint, { className: 'pv-hint' });
    const right = createEl('span', STYLES.hint, { className: 'pv-hint' });

    if (isEmptyState()) {
      left.appendChild(kbd('Ctrl'));
      left.appendChild(sep('+'));
      left.appendChild(kbd('U'));
      left.appendChild(text('开关'));
    } else if (session.segments.length > 1) {
      left.appendChild(text('单击复制'));
    } else {
      left.appendChild(text('单击复制'));
      left.appendChild(sep('·'));
      left.appendChild(kbd('E'));
      left.appendChild(text('编辑'));
    }

    right.appendChild(kbd('Esc'));
    right.appendChild(text('关闭'));
    footer.appendChild(left);
    footer.appendChild(right);
    return footer;
  }

  function buildDirtyFooter(count) {
    const footer = createEl('footer', STYLES.footerDirty, { className: 'pv-footer pv-footer-dirty' });
    const chip = createEl('span', STYLES.dirtyChip, { className: 'pv-dirty-chip' });
    chip.appendChild(createEl('span', STYLES.dot));
    chip.appendChild(text(count + ' 处修改'));
    footer.appendChild(chip);
    footer.appendChild(createEl('span', { flex: '1' }));

    const revert = createEl('button', STYLES.ghostBtn, { type: 'button', className: 'pv-btn-ghost' });
    revert.setAttribute('aria-label', '还原');
    revert.title = '还原';
    revert.appendChild(createIcon('undo', 13, 1.8));
    revert.appendChild(text('还原'));
    revert.onclick = revertAll;

    const apply = createEl('button', STYLES.primaryBtn, { type: 'button', className: 'pv-btn-primary' });
    apply.setAttribute('aria-label', '应用并跳转');
    apply.title = '应用并跳转';
    apply.appendChild(text('应用并跳转'));
    apply.appendChild(createIcon('arrow', 13, 1.8));
    apply.onclick = applyChanges;

    footer.appendChild(revert);
    footer.appendChild(apply);
    return footer;
  }

  function buildFooterElement() {
    const count = dirtyCount();
    return count > 0 ? buildDirtyFooter(count) : buildHintFooter();
  }

  function updateFooter() {
    if (!session || !session.footer) return;
    const old = session.footer;
    const next = buildFooterElement();
    if (old.parentElement) old.replaceWith(next);
    else if (activePopup) activePopup.appendChild(next);
    session.footer = next;
  }

  function revertAll() {
    if (!session) return;
    if (session.editing) cancelEdit();
    for (const binding of session.bindings) {
      binding.param.value = binding.original;
      updateRow(binding);
    }
    updateUrl();
    updateFooter();
  }

  function applyChanges() {
    if (!session) return;
    if (session.editing) commitEdit();
    const nextUrl = buildUrl(session.baseUrl, session.segments);
    const reloadAfter = shouldReloadAfterNavigate(window.location.href, nextUrl);
    window.location.href = nextUrl;
    if (reloadAfter) window.location.reload();
  }

  function createHeader() {
    const header = createEl('header', STYLES.header, { className: 'pv-header' });
    const top = createEl('div', STYLES.headTop);

    const tile = createEl('span', STYLES.titleIcon, { className: 'pv-title-icon' });
    tile.appendChild(createIcon('link', 14, 1.8));
    top.appendChild(tile);
    top.appendChild(createEl('h2', STYLES.title, { className: 'pv-title', textContent: '网址参数' }));

    const copyTextBtn = createEl('button', STYLES.copyBtn, { type: 'button', className: 'pv-copy-btn' });
    copyTextBtn.setAttribute('aria-label', '复制地址');
    copyTextBtn.title = '复制完整地址';
    copyTextBtn.appendChild(createIcon('copy', 12, 1.8));
    copyTextBtn.appendChild(text('复制地址'));
    copyTextBtn.onclick = copyUrl;
    top.appendChild(copyTextBtn);

    const closeBtn = createEl('button', STYLES.iconBtn, { type: 'button', className: 'pv-icon-btn' });
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.title = '关闭';
    closeBtn.appendChild(createIcon('close', 16, 1.9));
    closeBtn.onclick = function () {
      closeViewer();
    };
    top.appendChild(closeBtn);

    const urlRow = createEl('div', STYLES.urlRow, { className: 'pv-url-row' });
    const toggle = createEl('button', STYLES.urlToggle, { type: 'button' });
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', '展开完整地址');
    toggle.title = '展开完整地址';

    const urlText = createEl('span', null, { className: 'pv-url-text', textContent: displayUrl() });
    const chevron = createEl('span', null, { className: 'pv-chevron' });
    chevron.appendChild(createIcon('chevron', 14, 1.8));
    toggle.appendChild(urlText);
    toggle.appendChild(chevron);
    toggle.onclick = toggleUrl;

    urlRow.appendChild(toggle);
    header.appendChild(top);
    header.appendChild(urlRow);

    session.urlTextEl = urlText;
    session.chevronEl = chevron;
    session.urlToggle = toggle;
    session.closeBtn = closeBtn;
    if (isEmptyState()) header.style.borderBottom = '1px solid var(--pv-hairline)';
    return header;
  }

  function createPopup() {
    const popup = createEl('section', STYLES.popup, {
      id: '11ze-url-reader-popup',
      className: 'popup url-reader-popup pv-popup pv-root',
    });
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-label', '网址参数');

    popup.appendChild(createHeader());
    const body = createEl('div', STYLES.body, { className: 'pv-body' });
    popup.appendChild(body);
    renderBody(body);

    const footer = buildFooterElement();
    session.footer = footer;
    popup.appendChild(footer);
    return popup;
  }

  // ==================== 导航决策 ====================
  /**
   * location.href 赋值是异步导航：跨文档跳转后紧跟 reload() 会取消跳转，回到旧地址。
   * 只有 same-document 导航（除 hash 外全同）不会触发页面加载，需要补一次 reload。
   */
  function shouldReloadAfterNavigate(currentHref, nextHref) {
    const current = new URL(currentHref);
    const next = new URL(nextHref);
    return current.origin === next.origin
      && current.pathname === next.pathname
      && current.search === next.search;
  }

  // ==================== 开关收口 ====================
  function closeViewer(shouldRestoreFocus = true) {
    if (session && session.toastTimer) clearTimeout(session.toastTimer);
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
    if (session && session.scrim) {
      session.scrim.remove();
    }
    session = null;
    if (outsideClickHandler) {
      document.removeEventListener('click', outsideClickHandler);
      outsideClickHandler = null;
    }
    const restoreTarget = previousFocus;
    previousFocus = null;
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
    ensureUiResources();
    closeViewer();
    previousFocus = document.activeElement;

    const rawHref = window.location.href;
    const segments = parseUrl(rawHref);

    session = {
      baseUrl: rawHref,
      segments: segments,
      bindings: [],
      editing: null,
      expanded: false,
      toastTimer: null,
      toastEl: null,
      footer: null,
      scrim: null,
      urlTextEl: null,
      chevronEl: null,
      urlToggle: null,
      closeBtn: null,
    };

    const scrim = createEl('div', STYLES.scrim, { className: 'pv-scrim' });
    scrim.setAttribute('aria-hidden', 'true');
    document.body.appendChild(scrim);
    session.scrim = scrim;

    const popup = createPopup();
    popup.setAttribute('aria-modal', 'true');
    document.body.appendChild(popup);
    activePopup = popup;

    outsideClickHandler = function (event) {
      if (event.target && event.target.isConnected === false) return;
      if (!popup.contains(event.target)) closeViewer(false);
    };
    document.addEventListener('click', outsideClickHandler);
    popup.addEventListener('keydown', handlePopupKeydown);

    session.closeBtn.focus();
  }

  // 测试钩子：浏览器中 __URL_VIEWER_TEST__ 不存在，此分支永不执行
  if (window.__URL_VIEWER_TEST__) {
    window.__URL_VIEWER_TEST__.hooks = {
      parseUrl: parseUrl,
      buildUrl: buildUrl,
      shouldReloadAfterNavigate: shouldReloadAfterNavigate,
      splitHostPath: splitHostPath,
    };
  }

  GM_registerMenuCommand('查看 (Ctrl + U)', openViewer);

  document.addEventListener('keydown', function (e) {
    if (!activePopup) {
      if (e.ctrlKey && e.key === 'u') {
        e.preventDefault();
        openViewer();
      }
      return;
    }
    if (e.key === 'Tab' && !activePopup.contains(document.activeElement)) {
      trapTab(e);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeViewer();
      return;
    }
    if (e.ctrlKey && e.key === 'u') {
      e.preventDefault();
      closeViewer();
    }
  });
})();
