// ==UserScript==
// @name         查看网址
// @namespace    https://github.com/11ze
// @version      0.6.1
// @description  2026-12-03 修复 Trusted Types 页面 innerHTML 被拦导致弹窗打不开（图标改 SVG 命名空间节点构建）；2026-12-02 弹窗重设计：顶部居中面板、逐行编辑与未保存状态、多段嵌套树、深色模式、复制完整地址与新图标；2026-11-20 弹窗补 role=dialog、Esc 关闭、焦点入钮与归还；2026-11-11 按 URL 编码层级解析与重建参数，保留嵌套路由编辑，避免编码分隔符与加号改变原义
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

  // 图标按 [标签, 属性] 描述，createIcon 用 createElementNS 逐节点构建：
  // 脚本 match 所有站点，部分宿主页启用 require-trusted-types-for 'script'，
  // 拼字符串写 innerHTML 会被拦截，整个弹窗都建不出来
  const ICONS = {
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

  // ==================== 样式 ====================
  const FOOTER_BTN_STYLE = {
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
    height: '32px',
    padding: '0 12px',
    borderRadius: '8px',
    fontSize: '11.5px',
    fontWeight: '600',
    cursor: 'pointer',
  };

  const STYLES = {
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
      border: '1px solid var(--pv-border)',
      borderRadius: '16px',
      boxShadow: 'var(--pv-shadow)',
      color: 'var(--pv-ink)',
      fontFamily: FONT_SANS,
      fontSize: '13px',
      lineHeight: '1.45',
      textAlign: 'left',
    },
    header: { flex: 'none', padding: '14px 14px 10px' },
    headTop: { display: 'flex', alignItems: 'center', gap: '9px' },
    titleIcon: {
      flex: 'none',
      width: '26px',
      height: '26px',
      borderRadius: '8px',
      background: 'var(--pv-tile-bg)',
      border: '1px solid var(--pv-tile-border)',
      boxShadow: 'inset 0 1px 0 var(--pv-tile-highlight)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--pv-tile-ink)',
    },
    title: { flex: '1', margin: '0', fontSize: '13px', fontWeight: '650', letterSpacing: '0.01em' },
    iconBtn: {
      flex: 'none',
      width: '30px',
      height: '30px',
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
      width: '28px',
      height: '28px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: 0,
      borderRadius: '6px',
      cursor: 'pointer',
      padding: '0',
    },
    urlRow: { display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px' },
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
    sectionLabel: { padding: '2px 14px 0', display: 'flex', alignItems: 'center', gap: '8px' },
    sectionText: { fontSize: '10.5px', fontWeight: '650', letterSpacing: '0.08em', color: 'var(--pv-muted)' },
    hairline: {
      flex: '1',
      height: '1px',
      background: 'linear-gradient(90deg, var(--pv-hairline), transparent)',
    },
    rows: { display: 'flex', flexDirection: 'column', gap: '1px', padding: '4px 8px 6px' },
    cardRows: { display: 'flex', flexDirection: 'column', gap: '1px', padding: '0 8px 2px 5px' },
    row: { display: 'flex', alignItems: 'center', borderRadius: '8px', padding: '1px 2px' },
    gutter: { flex: 'none', width: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    dot: { width: '5px', height: '5px', borderRadius: '50%', background: 'var(--pv-dirty-dot)' },
    key: {
      padding: '8px',
      border: 0,
      borderRadius: '6px',
      background: 'none',
      color: 'var(--pv-key)',
      fontSize: '12.5px',
      fontWeight: '600',
      lineHeight: '1.45',
      textAlign: 'left',
      cursor: 'pointer',
      overflowWrap: 'anywhere',
    },
    value: {
      flex: '1 1 auto',
      minWidth: '0',
      padding: '8px',
      border: 0,
      borderRadius: '6px',
      background: 'none',
      color: 'var(--pv-value)',
      fontFamily: FONT_MONO,
      fontSize: '12.5px',
      lineHeight: '1.5',
      textAlign: 'left',
      cursor: 'pointer',
      overflowWrap: 'anywhere',
    },
    pencil: {
      flex: 'none',
      width: '30px',
      height: '30px',
      marginLeft: '2px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: 0,
      borderRadius: '7px',
      cursor: 'pointer',
      padding: '0',
    },
    input: {
      flex: '1 1 auto',
      minWidth: '0',
      height: '30px',
      boxSizing: 'border-box',
      border: '1px solid var(--pv-input-border)',
      borderRadius: '6px',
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
      width: '28px',
      height: '28px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      border: 0,
      borderRadius: '6px',
      cursor: 'pointer',
      padding: '0',
    },
    segHead: { display: 'flex', alignItems: 'baseline', gap: '7px', padding: '8px 8px 3px 0' },
    segDot: { flex: 'none', width: '6px', height: '6px', borderRadius: '50%', alignSelf: 'center' },
    host: { fontSize: '12px', fontWeight: '650', color: 'var(--pv-ink)', overflowWrap: 'anywhere' },
    path: { fontSize: '11.5px', color: 'var(--pv-muted)', overflowWrap: 'anywhere' },
    chip: {
      marginLeft: 'auto',
      flex: 'none',
      padding: '2px 7px',
      borderRadius: '999px',
      background: 'var(--pv-chip-bg)',
      border: '1px solid var(--pv-chip-border)',
      fontSize: '10px',
      lineHeight: '1.4',
      color: 'var(--pv-muted)',
    },
    card: {
      position: 'relative',
      marginLeft: '10px',
      padding: '2px 8px 4px 12px',
    },
    cardNode: {
      position: 'absolute',
      left: '-8px',
      top: '9px',
      width: '14px',
      height: '14px',
      boxSizing: 'border-box',
      borderRadius: '50%',
      background: 'var(--pv-node-bg)',
      border: '1px solid var(--pv-rail-1)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: FONT_MONO,
      fontSize: '9px',
      lineHeight: '1',
    },
    footer: {
      flex: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '10px 14px 11px',
      borderTop: '1px solid var(--pv-hairline)',
    },
    footerDirty: {
      flex: 'none',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '9px 10px 10px 14px',
      borderTop: '1px solid var(--pv-hairline)',
      background: 'var(--pv-footer-dirty-bg)',
    },
    hint: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--pv-muted)' },
    sep: { color: 'var(--pv-sep)' },
    kbd: {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: '18px',
      height: '18px',
      boxSizing: 'border-box',
      padding: '0 4px',
      border: '1px solid var(--pv-kbd-border)',
      borderBottomWidth: '2px',
      borderRadius: '4px',
      background: 'var(--pv-kbd-bg)',
      fontFamily: FONT_MONO,
      fontSize: '9.5px',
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
      fontWeight: '600',
      color: 'var(--pv-dirty-ink)',
    },
    ghostBtn: Object.assign({}, FOOTER_BTN_STYLE),
    primaryBtn: Object.assign({}, FOOTER_BTN_STYLE),
    empty: { padding: '24px 20px 26px', textAlign: 'center' },
    emptyTile: {
      width: '44px',
      height: '44px',
      margin: '0 auto 12px',
      borderRadius: '12px',
      background: 'var(--pv-empty-tile)',
      border: '1px solid var(--pv-empty-border)',
      boxShadow: 'var(--pv-empty-shadow)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: 'var(--pv-muted)',
    },
    emptyTitle: { fontSize: '13px', fontWeight: '650', color: 'var(--pv-ink)' },
    emptyDesc: { marginTop: '5px', fontSize: '11.5px', lineHeight: '1.6', color: 'var(--pv-muted)' },
    toast: {
      position: 'absolute',
      left: '50%',
      bottom: '52px',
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

  GM_addStyle(`
    .pv-root {
      --pv-surface: linear-gradient(180deg, #ffffff 0%, #fbfbfc 100%);
      --pv-ink: #18181b;
      --pv-secondary: #3f3f46;
      --pv-muted: #71717a;
      --pv-key: #52525b;
      --pv-value: #27272a;
      --pv-pencil: #8e8e96;
      --pv-url: #52525b;
      --pv-border: rgba(9, 9, 11, 0.09);
      --pv-hairline: rgba(9, 9, 11, 0.07);
      --pv-soft: #f1f1f4;
      --pv-row-hover: #f7f7f9;
      --pv-card-row-hover: #ffffff;
      --pv-accent: #4f46e5;
      --pv-focus: #4f46e5;
      --pv-tile-bg: linear-gradient(180deg, #f2f3ff 0%, #eaecff 100%);
      --pv-tile-border: rgba(79, 70, 229, 0.16);
      --pv-tile-ink: #4f46e5;
      --pv-tile-highlight: #ffffff;
      --pv-card-1: #f7f7fb;
      --pv-card-2: #efeff6;
      --pv-rail-1: #d8dcf2;
      --pv-rail-2: #c6cbea;
      --pv-rail-3: #b8bee4;
      --pv-node-bg: #ffffff;
      --pv-node-ink-2: #3730a3;
      --pv-node-ink-3: #312e81;
      --pv-chip-bg: #ffffff;
      --pv-chip-border: rgba(9, 9, 11, 0.07);
      --pv-dirty-bg: rgba(180, 83, 9, 0.06);
      --pv-dirty-bg-hover: rgba(180, 83, 9, 0.1);
      --pv-dirty-ink: #92400e;
      --pv-dirty-dot: #b45309;
      --pv-amber-border: rgba(180, 83, 9, 0.16);
      --pv-footer-dirty-bg: rgba(251, 251, 252, 0.92);
      --pv-btn-bg: #ffffff;
      --pv-btn-border: rgba(9, 9, 11, 0.12);
      --pv-primary-bg: #18181b;
      --pv-primary-fg: #ffffff;
      --pv-primary-hover: #000000;
      --pv-toast-bg: #18181b;
      --pv-toast-fg: #ffffff;
      --pv-toast-border: rgba(255, 255, 255, 0.12);
      --pv-error: #dc2626;
      --pv-kbd-bg: #ffffff;
      --pv-kbd-border: rgba(9, 9, 11, 0.12);
      --pv-kbd-ink: #52525b;
      --pv-sep: #d4d4d8;
      --pv-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 2px 4px rgba(9, 9, 11, 0.04), 0 18px 44px -10px rgba(9, 9, 11, 0.22);
      --pv-dot-root: #18181b;
      --pv-dot-1: #4f46e5;
      --pv-dot-2: #4338ca;
      --pv-dot-3: #3730a3;
      --pv-halo: #f1f1f4;
      --pv-halo-acc: rgba(79, 70, 229, 0.14);
      --pv-input-bg: #ffffff;
      --pv-input-border: #4f46e5;
      --pv-ring: rgba(79, 70, 229, 0.14);
      --pv-empty-tile: linear-gradient(180deg, #f7f7f9 0%, #f1f1f4 100%);
      --pv-empty-border: rgba(9, 9, 11, 0.07);
      --pv-empty-shadow: 0 6px 14px -6px rgba(9, 9, 11, 0.18), inset 0 1px 0 #ffffff;
      color-scheme: light;
    }

    @media (prefers-color-scheme: dark) {
      .pv-root {
        --pv-surface: linear-gradient(180deg, #1c1c20 0%, #17171a 100%);
        --pv-ink: #fafafa;
        --pv-secondary: #d4d4d8;
        --pv-muted: #a1a1aa;
        --pv-key: #a1a1aa;
        --pv-value: #e4e4e7;
        --pv-pencil: #8e8e96;
        --pv-url: #a1a1aa;
        --pv-border: rgba(255, 255, 255, 0.1);
        --pv-hairline: rgba(255, 255, 255, 0.08);
        --pv-soft: rgba(255, 255, 255, 0.08);
        --pv-row-hover: rgba(255, 255, 255, 0.05);
        --pv-card-row-hover: rgba(255, 255, 255, 0.06);
        --pv-accent: #818cf8;
        --pv-focus: #818cf8;
        --pv-tile-bg: linear-gradient(180deg, rgba(129, 140, 248, 0.18) 0%, rgba(129, 140, 248, 0.1) 100%);
        --pv-tile-border: rgba(129, 140, 248, 0.24);
        --pv-tile-ink: #a5b4fc;
        --pv-tile-highlight: rgba(255, 255, 255, 0.08);
        --pv-card-1: #1f1f24;
        --pv-card-2: #24242a;
        --pv-rail-1: #3a3f5c;
        --pv-rail-2: #4b5178;
        --pv-rail-3: #5b6290;
        --pv-node-bg: #1c1c20;
        --pv-node-ink-2: #c7d2fe;
        --pv-node-ink-3: #e0e7ff;
        --pv-chip-bg: #26262c;
        --pv-chip-border: rgba(255, 255, 255, 0.08);
        --pv-dirty-bg: rgba(251, 191, 36, 0.1);
        --pv-dirty-bg-hover: rgba(251, 191, 36, 0.14);
        --pv-dirty-ink: #fbbf24;
        --pv-dirty-dot: #fbbf24;
        --pv-amber-border: rgba(251, 191, 36, 0.22);
        --pv-footer-dirty-bg: rgba(23, 23, 26, 0.92);
        --pv-btn-bg: #222227;
        --pv-btn-border: rgba(255, 255, 255, 0.12);
        --pv-primary-bg: #fafafa;
        --pv-primary-fg: #18181b;
        --pv-primary-hover: #ffffff;
        --pv-toast-bg: #fafafa;
        --pv-toast-fg: #18181b;
        --pv-toast-border: rgba(0, 0, 0, 0.1);
        --pv-kbd-bg: #1f1f23;
        --pv-kbd-border: rgba(255, 255, 255, 0.12);
        --pv-kbd-ink: #d4d4d8;
        --pv-sep: #3f3f46;
        --pv-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 2px 6px rgba(0, 0, 0, 0.5), 0 24px 60px -12px rgba(0, 0, 0, 0.7);
        --pv-dot-root: #fafafa;
        --pv-dot-1: #818cf8;
        --pv-dot-2: #a5b4fc;
        --pv-dot-3: #c7d2fe;
        --pv-halo: rgba(255, 255, 255, 0.08);
        --pv-halo-acc: rgba(129, 140, 248, 0.18);
        --pv-input-bg: #1f1f23;
        --pv-input-border: #818cf8;
        --pv-ring: rgba(129, 140, 248, 0.18);
        --pv-empty-tile: #232329;
        --pv-empty-border: rgba(255, 255, 255, 0.08);
        --pv-empty-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.06);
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

    .pv-popup {
      animation: pv-in 0.18s cubic-bezier(0.2, 0, 0, 1);
    }

    @keyframes pv-in {
      from { opacity: 0; transform: translateY(-6px) scale(0.995); }
      to { opacity: 1; transform: none; }
    }

    .pv-url-text {
      display: block;
      flex: 1 1 auto;
      min-width: 0;
      font-family: ${FONT_MONO};
      font-size: 11.5px;
      line-height: 1.65;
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

    .pv-pencil {
      color: var(--pv-pencil);
      background: none;
    }

    .pv-pencil:hover {
      background: var(--pv-soft);
      color: var(--pv-accent);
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

    .pv-row {
      transition: background-color 0.12s ease, box-shadow 0.12s ease;
    }

    .pv-row:not(.editing):hover {
      background: var(--pv-row-hover);
      box-shadow: inset 2px 0 0 var(--pv-accent);
    }

    .pv-card .pv-row:not(.editing):hover {
      background: var(--pv-card-row-hover);
    }

    .pv-row.dirty:not(.editing) {
      background: var(--pv-dirty-bg);
    }

    .pv-row.dirty:not(.editing):hover {
      background: var(--pv-dirty-bg-hover);
      box-shadow: inset 2px 0 0 var(--pv-dirty-dot);
    }

    .pv-row .pv-dirty-dot {
      display: none;
    }

    .pv-row.dirty .pv-dirty-dot {
      display: block;
    }

    .pv-key {
      flex: 0 0 130px;
    }

    .pv-card .pv-key {
      flex-basis: 108px;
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
      .pv-toast {
        animation: none;
      }
    }
  `);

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

  function mono(value) {
    return createEl('span', { fontFamily: FONT_MONO, color: 'var(--pv-key)' }, { textContent: value });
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

  function handlePopupKeydown(event) {
    if (!session || !activePopup) return;
    const target = event.target;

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

  function createSegmentHeader(segment, level) {
    const head = createEl('div', STYLES.segHead, { className: 'pv-seg-head' });
    const dot = createEl('span', STYLES.segDot, { className: 'pv-seg-dot' });
    dot.style.background = level === 0 ? 'var(--pv-dot-root)' : 'var(--pv-dot-' + Math.min(level, 3) + ')';
    dot.style.boxShadow = '0 0 0 3px ' + (level === 0 ? 'var(--pv-halo)' : 'var(--pv-halo-acc)');
    head.appendChild(dot);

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
      borderLeft: '2px solid var(--pv-rail-' + depth + ')',
      borderRadius: depth === 1 ? '10px' : depth === 2 ? '9px' : '8px',
      background: depth === 3 ? 'var(--pv-card-2)' : 'var(--pv-card-' + depth + ')',
    }), { className: 'pv-card pv-depth-' + depth });

    const node = createEl('span', STYLES.cardNode, { className: 'pv-card-node', textContent: '#' });
    node.setAttribute('aria-hidden', 'true');
    node.style.borderColor = 'var(--pv-rail-' + depth + ')';
    node.style.color = depth === 1 ? 'var(--pv-accent)' : 'var(--pv-node-ink-' + depth + ')';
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
    keyBtn.title = '复制键名';
    keyBtn.onclick = function () {
      copy(param.key, '已复制键名');
    };

    const valueBtn = createEl('button', STYLES.value, { type: 'button', className: 'pv-val', textContent: param.value });
    valueBtn.setAttribute('aria-label', '复制值 ' + param.value);
    valueBtn.title = '复制值';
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
      container.appendChild(createChainCard(param.hashSegments, level + 1));
    }

    return binding;
  }

  function renderEmpty(body) {
    const wrap = createEl('div', STYLES.empty, { className: 'pv-empty' });
    const tile = createEl('div', STYLES.emptyTile, { className: 'pv-empty-tile' });
    tile.setAttribute('aria-hidden', 'true');
    tile.appendChild(createIcon('unlink', 20, 1.7));
    wrap.appendChild(tile);
    wrap.appendChild(text('这个地址没有查询参数', Object.assign({}, STYLES.emptyTitle, { className: 'pv-empty-title' })));

    const desc = createEl('div', STYLES.emptyDesc, { className: 'pv-empty-desc' });
    desc.appendChild(text('地址中不含 '));
    desc.appendChild(mono('?'));
    desc.appendChild(text(' 参数或 '));
    desc.appendChild(mono('#'));
    desc.appendChild(text(' 路由段'));
    wrap.appendChild(desc);
    body.appendChild(wrap);
  }

  function renderBody(body) {
    if (isEmptyState()) {
      renderEmpty(body);
      return;
    }

    if (session.segments.length === 1) {
      body.appendChild(createSectionLabel('查询参数'));
      const rows = createEl('div', STYLES.rows, { className: 'pv-rows' });
      body.appendChild(rows);
      for (const param of session.segments[0].params) createRow(rows, param, 0);
      return;
    }

    body.appendChild(createSectionLabel('路由与参数'));
    const rootWrap = createEl('div', { paddingLeft: '10px' }, { className: 'pv-root-seg' });
    body.appendChild(rootWrap);
    renderSegmentContent(rootWrap, session.segments[0], 0);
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
      left.appendChild(text('按 # 逐级缩进'));
      left.appendChild(sep('·'));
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

    const copyBtn = createEl('button', STYLES.copyBtn, { type: 'button', className: 'pv-icon-btn' });
    copyBtn.setAttribute('aria-label', '复制完整地址');
    copyBtn.title = '复制完整地址';
    copyBtn.appendChild(createIcon('copy', 15, 1.8));
    copyBtn.onclick = copyUrl;

    urlRow.appendChild(toggle);
    urlRow.appendChild(copyBtn);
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
      urlTextEl: null,
      chevronEl: null,
      urlToggle: null,
      closeBtn: null,
    };

    const popup = createPopup();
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
    if (e.key === 'Escape' && activePopup) {
      e.preventDefault();
      closeViewer();
      return;
    }
    if (e.ctrlKey && e.key === 'u') {
      e.preventDefault();
      if (activePopup) {
        closeViewer();
      } else {
        openViewer();
      }
    }
  });
})();
