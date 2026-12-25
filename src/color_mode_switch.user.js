// ==UserScript==
// @name         亮暗色切换
// @namespace    https://github.com/11ze
// @version      0.2.1
// @description  2026-12-25 暗向改用感知伽马曲线提亮正文与链接、亮页已深色块保暗防反白、识别单色 SVG/透明位图 img 图标、暗向取消灰度抗锯齿防笔画发细；2026-12-02 按页面基底分向调色：暗向 contrast(.9)+saturate(.92)、亮向 brightness(1.04)，媒体补偿按链求逆、DOM 就绪后纠偏，补选区与字重平滑；2026-11-20 切换按钮补 aria-label、空 alt 与键盘焦点环
// @author       11ze
// @match        *://*/*
// @run-at       document-start
// @noframes
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0Ij48cGF0aCBmaWxsPSJjdXJyZW50Q29sb3IiIGQ9Ik0xMiAyMmM1LjUyMyAwIDEwLTQuNDc3IDEwLTEwYzAtLjQ2My0uNjk0LS41NC0uOTMzLS4xNDNhNi41IDYuNSAwIDEgMS04LjkyNC04LjkyNEMxMi41NCAyLjY5MyAxMi40NjMgMiAxMiAyQzYuNDc3IDIgMiA2LjQ3NyAyIDEyczQuNDc3IDEwIDEwIDEwIi8+PC9zdmc+
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = '11ze_color_mode_switch_reverse_color_mode';
  const TOGGLE_CONTAINER_ID = '11ze-reverse-color-mode-toggle-container';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const FILTER_SVG_ID = 'reverse-color-mode-filters';
  const DARK_TONE_FILTER_ID = 'reverse-color-mode-dark-tone';
  const DARK_TONE_INV_FILTER_ID = 'reverse-color-mode-dark-tone-inv';
  // sRGB invert 会把中灰正文与抗锯齿边缘压暗，用 y = 0.9·x^0.68 + 0.05 保持 #0d/#f2 端点并抬亮中灰
  const DARK_TONE_GAMMA = { amplitude: 0.9, exponent: 0.68, offset: 0.05 };
  // 一页只走一条链：亮页反相成暗色，暗页反相成亮色。
  // invert + contrast 族的输出恒以 0.5 为中心，暗底反相的上限只有 1−L——
  // 单链既压不白底（#fff 只到 #0d0d0d），也抬不起暗底（#121212 最亮只到 #ededed）。
  const PAGE_CHAINS = {
    dark: `invert(1) hue-rotate(180deg) url(#${DARK_TONE_FILTER_ID}) saturate(0.95)`,
    light: 'invert(1) hue-rotate(180deg) brightness(1.04)',
  };

  /**
   * 媒体补偿 = 页面链的逆：顺序反转，每层取倒数（contrast→1/C，saturate→1/S，url(#id)→url(#id-inv)）。
   * 逆链不手抄，改页面链时补偿跟着变。
   */
  function invertFilterChain(chain) {
    const tokens = [...chain.matchAll(/([\w-]+)\(([^)]*)\)/g)].map(([, name, body]) => ({ name, body }));
    return tokens.reverse().map(({ name, body }) => {
      if (name === 'url') return `url(${body}-inv)`;
      const amount = Number.parseFloat(body);
      if (name === 'invert') return `invert(${amount})`;
      if (name === 'hue-rotate') return `hue-rotate(${amount}deg)`;
      if (name === 'contrast') return `contrast(${1 / amount})`;
      if (name === 'saturate') return `saturate(${1 / amount})`;
      if (name === 'brightness') return `brightness(${1 / amount})`;
      return `${name}(${body})`;
    }).join(' ');
  }

  const TUNING = {
    dark: {
      page: PAGE_CHAINS.dark,
      media: invertFilterChain(PAGE_CHAINS.dark),
      // 选区源色按伽马链预反算：#b8d8fe → 反相后 #305578，黑字 → #f2
      selection: '#b8d8fe',
      selectionInk: '#000',
    },
    light: {
      page: PAGE_CHAINS.light,
      media: invertFilterChain(PAGE_CHAINS.light),
      // #162944 → 反相后 #cfe3ff，#dbeafa → #0b1a2b
      selection: '#162944',
      selectionInk: '#dbeafa',
      // 暗底浅字光栅化后再反相会被边缘加粗，仅亮向用灰度抗锯齿抑制偏粗
      fontSmoothing: 'antialiased',
    },
  };
  const MEDIA_SELECTOR = 'img, video, iframe, canvas, svg';
  const ORIGINAL_FILTER_PROPERTY = '--11ze-original-filter';
  const MONOCHROME_ATTR = 'data-11ze-monochrome';
  const PRESERVE_SURFACE_ATTR = 'data-11ze-preserve-surface';
  const SKIP_SURFACE_TAGS = new Set([
    'SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE',
    'BR', 'HR', 'WBR', 'OPTION', 'OPTGROUP', 'SOURCE', 'TRACK', 'PARAM', 'COL', 'COLGROUP',
  ]);
  const NEUTRAL_COLOR_KEYWORDS = new Set([
    'none', 'transparent', 'currentcolor', 'inherit',
    'black', 'white', 'gray', 'grey', 'silver',
    'dimgray', 'dimgrey', 'darkgray', 'darkgrey',
    'lightgray', 'lightgrey', 'gainsboro', 'whitesmoke', 'snow',
  ]);

  /**
   * 状态存取：storage 由调用方注入，异常（隐私模式/配额）时读出关闭、写返回 false
   */
  function readState(storage) {
    try {
      return storage.getItem(STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  function writeState(storage, reverseColorMode) {
    try {
      storage.setItem(STORAGE_KEY, reverseColorMode.toString());
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 采集冻结样式表：媒体自带 transition:filter（如 weekly.tw93.fun 的 .card-cover）时，
   * 采集周期的恢复/重挂会让过渡反复重定向，飞行中的 getComputedStyle 返回插值中间值
   * （实测 contrast(1.0314) hue-rotate(107.384deg) invert(0.596579) ≈ 59.6% 插值点），
   * 被采为站点原值后补偿基准永久污染。采集窗口内整表禁过渡，恢复、读取、重挂全程读目标值。
   * :not(#id) 抬特异性，压过 Tailwind .!transition 这类 class 级 !important 过渡。
   */
  function buildCaptureFreezeCss() {
    return `
      :is(img, video, iframe, canvas, svg, [${PRESERVE_SURFACE_ATTR}], :fullscreen):not(#nonexistent-11ze-capture-freeze) {
        transition: none !important;
      }
    `;
  }

  function srgbToLinear(channel) {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }

  function relativeLuminance(red, green, blue) {
    return 0.2126 * srgbToLinear(red) + 0.7152 * srgbToLinear(green) + 0.0722 * srgbToLinear(blue);
  }

  function lightnessLuminance(lightness) {
    return lightness <= 0 ? 0 : lightness ** 3;
  }

  /**
   * 计算后颜色 → { luminance, alpha }；无法解析返回 null。
   * 要认 oklch()/oklab()/lab()/lch()/color(srgb …)：Tailwind v4 的 bg-white 就是 oklch(1 0 0)，
   * getComputedStyle 会原样吐回来，只解析 rgb() 会漏判。
   */
  function parseColor(value) {
    if (!value) return null;
    const text = String(value).trim();
    if (text === 'transparent') return { luminance: 0, alpha: 0 };

    const fromChannels = (body, scale = 1) => {
      const parts = body.split(/[,\s/]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || !parts.slice(0, 3).every(Number.isFinite)) return null;
      const alpha = parts.length > 3 ? parts[3] : 1;
      if (!Number.isFinite(alpha)) return null;
      const [red, green, blue] = parts.slice(0, 3).map((channel) => channel * scale);
      return { luminance: relativeLuminance(red, green, blue), alpha: Math.min(1, Math.max(0, alpha)) };
    };

    let match = text.match(/^rgba?\(([^)]+)\)$/i);
    if (match) return fromChannels(match[1]);

    match = text.match(/^color\(\s*srgb\s+([^)]+)\)$/i);
    if (match) return fromChannels(match[1], 255);

    // 感知亮度 L 立方近似相对亮度，够判断「这是亮页还是暗页」；oklab 的 L 是 0～1，lab 是 0～100
    match = text.match(/^(?:oklab|oklch)\(\s*([\d.]+)(%?)/i);
    if (match) return { luminance: lightnessLuminance(Number(match[1]) / (match[2] ? 100 : 1)), alpha: 1 };
    match = text.match(/^(?:lab|lch)\(\s*([\d.]+)(%?)/i);
    if (match) return { luminance: lightnessLuminance(Number(match[1]) / 100), alpha: 1 };
    return null;
  }

  /**
   * 判向：html 先铺在画布白底上，body 再叠上去，半透明也不漏判。
   * document-start 时 body 还不存在，只能按亮页兜底；DOM 就绪后由 refreshTuning() 纠偏。
   */
  function pickTuning() {
    let luminance = 1; // 画布默认白
    for (const element of [document.documentElement, document.body]) {
      if (!element) continue;
      let color;
      try {
        color = parseColor(getComputedStyle(element).backgroundColor);
      } catch {
        color = null;
      }
      if (color) luminance = color.luminance * color.alpha + luminance * (1 - color.alpha);
    }
    return luminance > 0.5 ? TUNING.dark : TUNING.light;
  }
  /**
   * 反转样式表：整页反转、媒体与自挂按钮二次反转抵消、
   * 逃生舱元素仅清除自身 filter（CSS filter 下子树无法脱离整页反转）
   */
  function buildReverseColorCss(tuning = TUNING.dark) {
    const fontSmoothing = tuning.fontSmoothing ? `\n        -webkit-font-smoothing: ${tuning.fontSmoothing};` : '';
    return `
      html {
        filter: ${tuning.page} !important;${fontSmoothing}
      }

      img, video, iframe, canvas, svg,
      [${PRESERVE_SURFACE_ATTR}],
      [id='${TOGGLE_CONTAINER_ID}'] {
        filter: var(--11ze-original-filter, ) ${tuning.media} !important;
      }

      /* 容器已带二次反转，容器内 img 再被上面的媒体规则命中会叠成三层（奇数）反转，白色图标变黑底黑字 */
      [id='${TOGGLE_CONTAINER_ID}'] img {
        filter: var(--11ze-original-filter, none) !important;
      }

      /* 保暗块已带二次反转，内部媒体须豁免以免三重反转 */
      [${PRESERVE_SURFACE_ATTR}] :is(img, video, iframe, canvas, svg) {
        filter: var(--11ze-original-filter, none) !important;
      }

      /* 单色 SVG 与单色 img 随文字变色；用计算后的颜色识别固定黑白和 currentColor */
      svg[data-11ze-monochrome],
      img[data-11ze-monochrome] {
        filter: var(--11ze-original-filter, none) !important;
      }

      /* 嵌套 SVG 共享最外层的处理，不能逐层叠加滤镜 */
      svg svg {
        filter: var(--11ze-original-filter, none) !important;
      }

      /* 滤镜定义节点本身不参与反转 */
      #${FILTER_SVG_ID} {
        filter: none !important;
      }

      /* 逃生舱仅此类名：data-theme 之类的属性选择器特异性高于 html，会反杀整页反转；
         且 filter:none 无法让子树脱离反转，本就只对媒体二次反转有效 */
      .reverse-color-mode-ignore {
        filter: var(--11ze-original-filter, none) !important;
      }

      /* 全屏内容进入顶层后不再受 html 滤镜影响，只保留站点原有滤镜 */
      :fullscreen,
      :fullscreen :is(img, video, iframe, canvas, svg),
      :fullscreen [${PRESERVE_SURFACE_ATTR}],
      :fullscreen [id='${TOGGLE_CONTAINER_ID}'] {
        filter: var(--11ze-original-filter, none) !important;
      }

      /* 选区：源色按链预反算，反相后才是屏幕上的颜色；不覆盖则浅蓝选区反相成深色块 */
      ::selection {
        background: ${tuning.selection} !important;
        color: ${tuning.selectionInk} !important;
      }

      /* 按钮只在反转开启时显示：白线 + 黑带双环，亮暗页都看得见；
         box-shadow 用 !important 压过按钮内联的常态阴影，失焦后自动恢复 */
      [id='11ze-reverse-color-mode-toggle-button']:focus-visible {
        outline: 2px solid #fff;
        outline-offset: 2px;
        box-shadow: 0 0 0 5px rgba(0, 0, 0, 0.85) !important;
      }
    `;
  }

  // 与 @icon 分家：按钮底 #000 需白月（img 独立文档 currentColor 回落黑，黑底不可见）；
  // @icon 底是油猴浅色面板需 currentColor（回落黑）。两份 base64 人肉同步，
  // 形状一致性（剥 fill 后逐字节一致）由测试锁定，改月亮路径须两处同改
  const ICON_SUN_DATA_URI =
    'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0Ij48cGF0aCBmaWxsPSIjZmZmIiBkPSJNMTIgMjJjNS41MjMgMCAxMC00LjQ3NyAxMC0xMGMwLS40NjMtLjY5NC0uNTQtLjkzMy0uMTQzYTYuNSA2LjUgMCAxIDEtOC45MjQtOC45MjRDMTIuNTQgMi42OTMgMTIuNDYzIDIgMTIgMkM2LjQ3NyAyIDIgNi40NzcgMiAxMnM0LjQ3NyAxMCAxMCAxMCIvPjwvc3ZnPg==';

  // 定稿「墨盘」（展示页 site/color-mode-switch/ 方向 A，2026-10-31）：
  // 黑底发丝描边补暗页隐身（黑底唯一隐身场景是反转后暗页——亮站转暗，罕用），
  // hover 三联动（上浮/描边亮/浮字），常态全不透明（0.7 会把描边压没）
  const STYLES = {
    container: {
      position: 'fixed',
      top: '20px',
      right: '20px',
      zIndex: '9999',
    },
    button: {
      width: '40px',
      height: '40px',
      borderRadius: '50%',
      border: '1px solid rgba(255, 255, 255, 0.22)',
      // 按钮只在反转开启时显示，主场景暗转亮——反转后的亮页上黑底白月对比度最高
      backgroundColor: '#000',
      // 描边只保暗页下限，阴影保反转后亮页上不悬空；描边 hover 变亮是主反馈
      boxShadow: '0 2px 10px rgba(0, 0, 0, 0.28)',
      cursor: 'pointer',
      // tooltip 的定位锚点（挂 button 内：display:none 级联隐藏、随按钮位移）
      position: 'relative',
      // 站点全局 button/overflow 样式会裁掉探出按钮左侧的 tooltip
      overflow: 'visible',
      fontSize: '20px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease',
    },
    buttonHover: {
      transform: 'translateY(-2px)',
      borderColor: 'rgba(255, 255, 255, 0.55)',
      boxShadow: '0 6px 18px rgba(0, 0, 0, 0.32)',
    },
    buttonNormal: {
      transform: 'none',
      borderColor: 'rgba(255, 255, 255, 0.22)',
      boxShadow: '0 2px 10px rgba(0, 0, 0, 0.28)',
    },
    icon: {
      width: '24px',
      height: '24px',
      // 站点全局 img 样式会命中此图标打出方框，四项内联重置挡住
      border: 'none',
      outline: 'none',
      padding: '0',
      background: 'none',
    },
    tooltip: {
      // 挂 button 内：关闭态 display:none 级联隐藏，无需单独同步显隐
      position: 'absolute',
      top: '50%',
      right: 'calc(100% + 10px)',
      transform: 'translateY(-50%) translateX(4px)',
      // 暗页上黑底气泡无描边则边界不可见，与按钮描边同理
      background: 'rgba(20, 20, 20, 0.92)',
      border: '1px solid rgba(255, 255, 255, 0.25)',
      color: '#fff',
      fontSize: '12px',
      lineHeight: '1',
      padding: '7px 9px',
      borderRadius: '6px',
      whiteSpace: 'nowrap',
      opacity: '0',
      // 不参与 hover：鼠标扫过 tooltip 不算离开容器，防连击抖动
      pointerEvents: 'none',
      transition: 'opacity 0.16s ease, transform 0.16s ease',
    },
    tooltipHover: {
      opacity: '1',
      transform: 'translateY(-50%) translateX(0)',
    },
    tooltipNormal: {
      opacity: '0',
      transform: 'translateY(-50%) translateX(4px)',
    },
  };

  function setStyles(el, styles) {
    Object.assign(el.style, styles);
  }

  function setHover(el, applyHover) {
    // mouseenter/mouseleave 不冒泡；mouseover/mouseout 会在容器与子按钮间连击导致样式抖动
    el.addEventListener('mouseenter', function () {
      applyHover(true);
    });
    el.addEventListener('mouseleave', function () {
      applyHover(false);
    });
  }

  function createEl(tag, styles = {}, props = {}) {
    const el = document.createElement(tag);
    setStyles(el, styles);
    Object.assign(el, props);
    return el;
  }

  let isReverseColorMode = readState(localStorage);
  let activeTuning = TUNING.dark;
  let reverseColorModeStyle = null;
  let captureFreezeStyle = null;
  let filterSvgElement = null;
  let toggleButtonElement = null;
  let mediaObserver = null;
  let mediaUpdateFrame = null;
  let pendingScanSurfaces = false;
  let monochromeCanvas = null;
  const mediaStyles = new Map();
  const preservedSurfaces = new Set();
  const monochromeImgCache = new Map();

  function isNeutralCssColor(value) {
    if (!value) return true;
    const text = String(value).trim().toLowerCase().replace(/\s*!important\s*$/, '');
    if (NEUTRAL_COLOR_KEYWORDS.has(text)) return true;

    let match = text.match(/^#([0-9a-f]{3,8})$/);
    if (match) {
      const hex = match[1];
      if (hex.length === 3 || hex.length === 4) {
        if (hex.length === 4 && hex[3] === '0') return true;
        return hex[0] === hex[1] && hex[1] === hex[2];
      }
      if (hex.length === 6 || hex.length === 8) {
        if (hex.length === 8 && hex.slice(6, 8) === '00') return true;
        return hex.slice(0, 2) === hex.slice(2, 4) && hex.slice(2, 4) === hex.slice(4, 6);
      }
      return false;
    }

    match = text.match(/^rgba?\(([^)]+)\)$/);
    if (match) {
      const parts = match[1].split(/[,\s/]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || !parts.slice(0, 3).every(Number.isFinite)) return false;
      if (parts.length > 3 && parts[3] === 0) return true;
      return parts[0] === parts[1] && parts[1] === parts[2];
    }

    match = text.match(/^hsla?\(([^)]+)\)$/);
    if (match) {
      const parts = match[1].split(/[,\s/]+/).filter(Boolean);
      if (parts.length < 3) return false;
      if (parts.length > 3 && Number.parseFloat(parts[3]) === 0) return true;
      return Number.parseFloat(parts[1]) === 0;
    }

    return false;
  }

  function isMonochromeSvgDataUri(src) {
    if (!src) return false;
    const match = String(src).match(/^data:image\/svg\+xml\b([^,]*),(.*)$/is);
    if (!match) return false;
    const isBase64 = /;base64\b/i.test(match[1]);
    let svgText;
    try {
      svgText = isBase64 ? atob(match[2].trim()) : decodeURIComponent(match[2]);
    } catch {
      return false;
    }
    if (/<(?:image|foreignObject|linearGradient|radialGradient|pattern)\b|url\(#/i.test(svgText)) {
      return false;
    }
    for (const attrMatch of svgText.matchAll(/\b(?:fill|stroke|color|stop-color)\s*=\s*(['"])([^'"]*)\1/gi)) {
      if (!isNeutralCssColor(attrMatch[2])) return false;
    }
    for (const styleMatch of svgText.matchAll(/\b(?:fill|stroke|color|stop-color)\s*:\s*([^;}"']+)/gi)) {
      if (!isNeutralCssColor(styleMatch[1])) return false;
    }
    return true;
  }

  function isMonochromeRasterImg(img) {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (!img.complete || !(width > 0) || !(height > 0) || width > 64 || height > 64) return false;
    if (!monochromeCanvas) monochromeCanvas = document.createElement('canvas');
    monochromeCanvas.width = width;
    monochromeCanvas.height = height;
    const ctx = monochromeCanvas.getContext?.('2d', { willReadFrequently: true });
    if (!ctx) return false;
    let data;
    try {
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      data = ctx.getImageData(0, 0, width, height).data;
    } catch {
      return false;
    }
    let transparent = 0;
    let visible = 0;
    let colorful = 0;
    let opaqueMinLum = 1;
    let opaqueMaxLum = 0;
    let hasOpaque = false;
    let visibleMinLum = 1;
    let visibleMaxLum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const red = data[i];
      const green = data[i + 1];
      const blue = data[i + 2];
      const alpha = data[i + 3];
      if (alpha < 20) {
        transparent++;
        continue;
      }
      visible++;
      if (Math.max(red, green, blue) - Math.min(red, green, blue) > 20) colorful++;
      const lum = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
      if (lum < visibleMinLum) visibleMinLum = lum;
      if (lum > visibleMaxLum) visibleMaxLum = lum;
      if (alpha >= 200) {
        hasOpaque = true;
        if (lum < opaqueMinLum) opaqueMinLum = lum;
        if (lum > opaqueMaxLum) opaqueMaxLum = lum;
      }
    }
    const minLum = hasOpaque ? opaqueMinLum : visibleMinLum;
    const maxLum = hasOpaque ? opaqueMaxLum : visibleMaxLum;
    return transparent > 0 && visible > 0 && colorful / visible <= 0.01 && (maxLum - minLum) <= 0.25;
  }

  function isMonochromeImg(img) {
    const src = img.getAttribute?.('src') || img.src || '';
    if (!src) return false;
    if (/^data:image\/svg\+xml\b/i.test(src)) return isMonochromeSvgDataUri(src);
    if (!img.complete || !(img.naturalWidth > 0)) return false;
    if (monochromeImgCache.has(src)) return monochromeImgCache.get(src);
    const result = isMonochromeRasterImg(img);
    if (monochromeImgCache.size >= 500) monochromeImgCache.clear();
    monochromeImgCache.set(src, result);
    return result;
  }

  function isMonochromeSvg(svg) {
    // 图片、外部符号和渐变不能从当前绘制色判断，保留媒体处理。
    if (svg.querySelector('image, foreignObject, use')) return false;
    const shapes = [svg, ...svg.querySelectorAll('path, rect, circle, ellipse, line, polyline, polygon, text')];
    return shapes.every(function (shape) {
      const style = getComputedStyle(shape);
      return [style.fill, style.stroke].every(function (paint) {
        if (paint === 'none' || paint === 'transparent') return true;
        const match = paint.match(/^rgba?\(([^)]+)\)$/);
        if (!match) return false;
        const channels = match[1].split(/[,\s/]+/).map(Number);
        return channels[3] === 0 || (channels[0] === channels[1] && channels[1] === channels[2]);
      });
    });
  }

  // 补偿链签名：末端重复出现的就是自己的补偿（两条链各一种形状）。
  // 形状从 TUNING 的逆链直接生成，改链不会让剥离静默失效。
  // computed 会把常量舍入、过渡插值近终点还会漂移，所以要容差；
  // 站点暗色常用的 invert(1) hue-rotate(180deg) 顺序不同，不会被误剥。
  function createSvgElement(tag, attrs = {}) {
    const element = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) {
      element.setAttribute(name, String(value));
    }
    return element;
  }

  function createTransferNode(attrs) {
    const transfer = createSvgElement('feComponentTransfer');
    for (const channel of ['feFuncR', 'feFuncG', 'feFuncB']) {
      transfer.appendChild(createSvgElement(channel, attrs));
    }
    return transfer;
  }

  function createFilterSvg() {
    const { amplitude, exponent, offset } = DARK_TONE_GAMMA;
    const svg = createSvgElement('svg', { id: FILTER_SVG_ID, 'aria-hidden': 'true' });
    setStyles(svg, {
      position: 'fixed',
      width: '0',
      height: '0',
      pointerEvents: 'none',
      overflow: 'hidden',
    });

    const forward = createSvgElement('filter', {
      id: DARK_TONE_FILTER_ID,
      'color-interpolation-filters': 'sRGB',
    });
    forward.appendChild(createTransferNode({
      type: 'gamma',
      amplitude,
      exponent,
      offset,
    }));

    const inverse = createSvgElement('filter', {
      id: DARK_TONE_INV_FILTER_ID,
      'color-interpolation-filters': 'sRGB',
    });
    inverse.appendChild(createTransferNode({
      type: 'linear',
      slope: 1 / amplitude,
      intercept: -offset / amplitude,
    }));
    inverse.appendChild(createTransferNode({
      type: 'gamma',
      amplitude: 1,
      exponent: 1 / exponent,
      offset: 0,
    }));

    svg.appendChild(forward);
    svg.appendChild(inverse);
    return svg;
  }

  function buildCompensationMatcher(media) {
    const tokens = [...media.matchAll(/([\w-]+)\(([^)]*)\)/g)].map(([, name, body]) => ({
      name,
      body,
      isUrl: name === 'url',
      amount: Number.parseFloat(body),
      hasDegrees: body.includes('deg'),
    }));
    const body = tokens.map(({ name, body: rawBody, isUrl, hasDegrees }) => {
      if (isUrl) {
        const fragment = rawBody.replace(/^['"]|['"]$/g, '').split('#').pop();
        const escaped = fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return `url\\([^)]*#${escaped}[^)]*\\)`;
      }
      return `${name}\\(${hasDegrees ? '(\\d+(?:\\.\\d+)?)deg' : '(\\d+(?:\\.\\d+)?)'}\\)`;
    }).join(' ');
    const numericTokens = tokens.filter(({ isUrl }) => !isUrl);
    return {
      pattern: new RegExp(`(?:^| )${body}$`),
      expected: numericTokens.map(({ amount }) => amount),
      // 容差覆盖舍入与漂移；色相角度放宽到 1deg
      tolerance: numericTokens.map(({ name }) => (name === 'hue-rotate' ? 1 : 0.002)),
    };
  }

  const COMPENSATION_MATCHERS = Object.values(TUNING).map(({ media }) => buildCompensationMatcher(media));

  function stripCompensationChains(filterValue) {
    // var() 引用（模板字面量）不是 computed 展开链，原样返回
    if (!filterValue || filterValue.includes('var(')) return filterValue;
    let value = filterValue;
    let stripped = true;
    while (stripped) {
      stripped = false;
      for (const { pattern, expected, tolerance } of COMPENSATION_MATCHERS) {
        const match = value.match(pattern);
        if (!match) continue;
        const numbers = match.slice(1).map(Number);
        if (!numbers.every((number, index) => Math.abs(number - expected[index]) <= tolerance[index])) continue;
        value = value.slice(0, match.index).trimEnd();
        stripped = true;
      }
    }
    return value;
  }

  function hasAncestor(element, predicate) {
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (predicate(node)) return true;
    }
    return false;
  }

  function isInsideToggleContainer(element) {
    return element.id === TOGGLE_CONTAINER_ID || hasAncestor(element, (node) => node.id === TOGGLE_CONTAINER_ID);
  }

  function isFilterSvgNode(node) {
    return node?.id === FILTER_SVG_ID || Boolean(node && hasAncestor(node, (ancestor) => ancestor.id === FILTER_SVG_ID));
  }

  function isDarkSurfaceColor(bgColor) {
    const parsed = parseColor(bgColor);
    return parsed !== null && parsed.alpha >= 0.85 && parsed.luminance <= 0.12;
  }

  function collectDarkSurfaces() {
    const preserved = new Set();
    if (activeTuning !== TUNING.dark || !document.body) return preserved;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const allElements = document.body.querySelectorAll('*');
    const fixedAncestors = new Set();
    const candidates = [];

    for (const element of allElements) {
      if (element.namespaceURI && element.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
      if (SKIP_SURFACE_TAGS.has(element.tagName?.toUpperCase())) continue;
      if (element.matches(MEDIA_SELECTOR)) continue;
      if (isInsideToggleContainer(element) || isFilterSvgNode(element)) continue;
      if (element === document.fullscreenElement || hasAncestor(element, (node) => node === document.fullscreenElement)) continue;
      if (element.matches('.reverse-color-mode-ignore, :fullscreen *')) continue;

      const style = getComputedStyle(element);
      if (style.position === 'fixed') {
        for (let node = element.parentElement; node; node = node.parentElement) fixedAncestors.add(node);
      }
      if (!isDarkSurfaceColor(style.backgroundColor)) continue;
      if (typeof element.getBoundingClientRect === 'function') {
        const rect = element.getBoundingClientRect();
        if (rect.width < 12 || rect.height < 12) continue;
        if (viewportW > 0 && viewportH > 0 && rect.width >= viewportW * 0.7 && rect.height >= viewportH * 0.7) continue;
      }
      candidates.push(element);
    }

    for (const element of candidates) {
      if (fixedAncestors.has(element)) continue;
      if (hasAncestor(element, (node) => preserved.has(node))) continue;
      preserved.add(element);
    }
    return preserved;
  }

  function updateMediaStyles(root, { scanSurfaces = true } = {}) {
    const elements = new Set(root.querySelectorAll(MEDIA_SELECTOR));
    if (root === document && document.fullscreenElement) elements.add(document.fullscreenElement);
    if (root.nodeType === 1 && (root.matches(MEDIA_SELECTOR) || root === document.fullscreenElement)) {
      elements.add(root);
    }
    for (let svg = root.closest?.('svg'); svg; svg = svg.parentElement?.closest('svg')) elements.add(svg);

    // 同步读取期间停用脚本样式，避免把自己的补偿重新采集为站点滤镜；
    // 同时冻结过渡，防止站点 transition:filter 让读取落在插值中间值上。
    const disabled = reverseColorModeStyle.disabled;
    const frozen = captureFreezeStyle.disabled;
    reverseColorModeStyle.disabled = true;
    captureFreezeStyle.disabled = false;
    try {
      const removedSurfaces = [];
      let nextSurfaces = preservedSurfaces;
      if (scanSurfaces) {
        nextSurfaces = collectDarkSurfaces();
        for (const element of preservedSurfaces) {
          if (!nextSurfaces.has(element)) {
            removedSurfaces.push(element);
            preservedSurfaces.delete(element);
          }
        }
        for (const element of nextSurfaces) {
          preservedSurfaces.add(element);
          elements.add(element);
        }
      }

      if (!elements.size && !removedSurfaces.length) return;

      for (const element of removedSurfaces) {
        restoreElementFilter(element);
      }
      for (const element of removedSurfaces) getComputedStyle(element).filter;
      for (const element of removedSurfaces) {
        element.removeAttribute(PRESERVE_SURFACE_ATTR);
        mediaStyles.delete(element);
      }

      const originals = [];
      for (const element of elements) {
        if (!element.isConnected || isFilterSvgNode(element)) continue;
        const previous = mediaStyles.get(element);
        let inlineFilter = element.style.getPropertyValue('filter');
        let priority = element.style.getPropertyPriority('filter');
        if (previous?.appliedFilter && inlineFilter === previous.appliedFilter && priority === 'important') {
          inlineFilter = previous.inlineFilter;
          priority = previous.priority;
          element.style.setProperty('filter', inlineFilter, priority);
        } else {
          // 若内联 filter 被写回 computed 展开链（写入方不限），尾部会带脚本补偿；
          // 剥离后再当站点原值，否则每轮重算链叠一层，关闭时也残留。
          const stripped = stripCompensationChains(inlineFilter);
          if (stripped !== inlineFilter) {
            inlineFilter = stripped;
            element.style.setProperty('filter', inlineFilter, priority);
          }
        }
        originals.push({ element, inlineFilter, priority });
      }
      // 先读取整批原值，防止 filter:inherit 读到父媒体刚挂上的补偿。
      const captured = originals.map(function (original) {
        const { element } = original;
        // computed 尾部同样可能带补偿链（内联写回或 inherit 读到父级污染），剥离后才是站点原值。
        const filter = stripCompensationChains(getComputedStyle(element).filter);
        const isSurface = preservedSurfaces.has(element);
        const isToggleImg = element.matches('img') && isInsideToggleContainer(element);
        const monochrome = !isSurface && (
          (element.matches('svg') && isMonochromeSvg(element)) ||
          (element.matches('img') && !isToggleImg && isMonochromeImg(element))
        );
        return { ...original, filter, monochrome, isToggleImg, isSurface };
      });
      for (const { element, inlineFilter, priority, filter, monochrome, isToggleImg, isSurface } of captured) {
        // initial 阻止私有属性从外层媒体继承，none 又不能与滤镜函数拼接；纯补偿链剥空时同理。
        element.style.setProperty(ORIGINAL_FILTER_PROPERTY,
          filter === 'none' || filter === '' ? 'initial' : filter);
        if (isSurface) {
          element.setAttribute(PRESERVE_SURFACE_ATTR, '');
        }
        if (element.matches('svg, img')) {
          if (monochrome) element.setAttribute(MONOCHROME_ATTR, '');
          else element.removeAttribute(MONOCHROME_ATTR);
        }
        const insidePreserved = hasAncestor(element, (node) => preservedSurfaces.has(node));
        // 内联 important 同时覆盖站点样式表中的 important，原值留待关闭时恢复。
        const compensate = (isSurface || (element.matches(MEDIA_SELECTOR) && !monochrome && !insidePreserved)) &&
          element !== document.fullscreenElement &&
          !element.matches('svg svg, .reverse-color-mode-ignore, :fullscreen *') &&
          !isToggleImg;
        const appliedFilter = compensate ? `var(--11ze-original-filter, ) ${activeTuning.media}` : 'var(--11ze-original-filter, none)';
        element.style.setProperty('filter', appliedFilter, 'important');
        mediaStyles.set(element, { lastStyle: element.getAttribute('style'), inlineFilter, priority, appliedFilter });
      }
      // 采集末尾、解冻前逐元素回读一次：读原值时（反转表停用）引擎把 none 记为
      // 前置样式，解冻时 none ≠ 补偿链会创建 0.12s 过渡——首屏负片渐变回补偿（闪），
      // 无后续重算则停在负片。冻结区内落定终值后，解冻前后一致，不创建过渡。
      // 根元素单次读取不会重算全部脏元素，必须逐元素回读。
      for (const { element } of captured) getComputedStyle(element).filter;
    } finally {
      captureFreezeStyle.disabled = frozen;
      reverseColorModeStyle.disabled = disabled;
    }
  }

  function restoreElementFilter(element) {
    const previous = mediaStyles.get(element);
    if (previous?.appliedFilter && element.style.getPropertyValue('filter') === previous.appliedFilter &&
        element.style.getPropertyPriority('filter') === 'important') {
      element.style.setProperty('filter', previous.inlineFilter, previous.priority);
    }
    element.style.removeProperty(ORIGINAL_FILTER_PROPERTY);
  }

  function clearMediaStyle(element) {
    restoreElementFilter(element);
    element.removeAttribute(MONOCHROME_ATTR);
    element.removeAttribute(PRESERVE_SURFACE_ATTR);
    preservedSurfaces.delete(element);
    mediaStyles.delete(element);
  }

  function scheduleMediaUpdate(scanSurfaces = false) {
    if (scanSurfaces) pendingScanSurfaces = true;
    if (mediaUpdateFrame !== null) return;
    mediaUpdateFrame = requestAnimationFrame(function () {
      mediaUpdateFrame = null;
      const shouldScanSurfaces = pendingScanSurfaces;
      pendingScanSurfaces = false;
      for (const element of mediaStyles.keys()) {
        if (!element.isConnected) clearMediaStyle(element);
      }
      // 样式表删除、兄弟选择器和 :has() 都可能影响目标子树外的媒体。
      updateMediaStyles(document, { scanSurfaces: shouldScanSurfaces });
    });
  }

  function observeMedia() {
    mediaObserver = new MutationObserver(function (records) {
      let changed = false;
      let scanSurfaces = false;
      for (const record of records) {
        if (isFilterSvgNode(record.target)) continue;
        if (record.type === 'attributes' && record.attributeName === 'style' &&
            mediaStyles.get(record.target)?.lastStyle === record.target.getAttribute('style')) continue;
        changed = true;
        if (record.type === 'childList') scanSurfaces = true;
        else if (record.type === 'attributes' && (record.attributeName === 'style' || record.attributeName === 'class')) {
          scanSurfaces = true;
        } else if (record.type === 'characterData' && record.target?.parentElement?.tagName?.toUpperCase() === 'STYLE') {
          scanSurfaces = true;
        }
      }
      if (!changed) return;
      scheduleMediaUpdate(scanSurfaces);
    });
    mediaObserver.observe(document, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'fill', 'stroke', 'color', 'src'],
    });
    updateMediaStyles(document, { scanSurfaces: true });
  }

  /**
   * document-start 即执行：早注反转样式防加载期闪白，此时 body 未就绪不碰按钮
   */
  function init() {
    GM_registerMenuCommand('切换', toggleReverseColorMode);
    document.addEventListener('fullscreenchange', function () {
      if (!reverseColorModeStyle) return;
      for (const element of mediaStyles.keys()) {
        if (!element.matches(MEDIA_SELECTOR) && !preservedSurfaces.has(element) && element !== document.fullscreenElement) {
          clearMediaStyle(element);
        }
      }
      updateMediaStyles(document.fullscreenElement || document, { scanSurfaces: true });
    });
    // document-start 时外部样式表可能尚未加载，加载后重读站点滤镜；位图图标加载完成后重新识别单色。
    document.addEventListener('load', function (event) {
      if (!reverseColorModeStyle) return;
      const tag = event.target?.tagName?.toUpperCase();
      if (tag === 'LINK') updateMediaStyles(document, { scanSurfaces: true });
      else if (tag === 'IMG') scheduleMediaUpdate(false);
    }, true);

    if (isReverseColorMode) {
      applyReverseColorMode();
    }
  }

  function mountToggleButton() {
    createToggleButton();
    updateToggleButton();
  }

  /**
   * 加载期纠偏：document-start 时 body 还不存在，判向只能按亮页兜底；
   * DOM 就绪后再按真实基底判一次，暗站点在这里切到亮向链。
   * 只在判向确实变了时换链（亮页主场景不触发，不会多一次落定）。
   */
  function refreshTuning() {
    if (!reverseColorModeStyle) return false;
    const tuning = pickTuning();
    if (tuning === activeTuning) return false;
    activeTuning = tuning;
    reverseColorModeStyle.textContent = buildReverseColorCss(activeTuning);
    updateMediaStyles(document, { scanSurfaces: true });
    return true;
  }

  function createToggleButton() {
    const buttonContainer = createEl('div', STYLES.container, {
      id: TOGGLE_CONTAINER_ID,
    });

    const icon = createEl('img', STYLES.icon, {
      src: ICON_SUN_DATA_URI,
      alt: '',
    });
    icon.setAttribute('aria-hidden', 'true');

    const tooltip = createEl('span', STYLES.tooltip, {
      textContent: '还原配色',
    });

    const toggleButton = createEl('button', STYLES.button, {
      id: '11ze-reverse-color-mode-toggle-button',
      type: 'button',
    });
    toggleButton.setAttribute('aria-label', '还原配色');
    toggleButton.appendChild(icon);
    toggleButton.appendChild(tooltip);

    // hover 三联动作用于 button 与 tooltip，容器本身无样式变化
    setHover(buttonContainer, function (hovered) {
      setStyles(toggleButton, hovered ? STYLES.buttonHover : STYLES.buttonNormal);
      setStyles(tooltip, hovered ? STYLES.tooltipHover : STYLES.tooltipNormal);
    });
    toggleButton.addEventListener('click', toggleReverseColorMode);

    buttonContainer.appendChild(toggleButton);
    document.body.appendChild(buttonContainer);

    toggleButtonElement = toggleButton;
  }

  function updateToggleButton() {
    if (!toggleButtonElement) {
      return;
    }

    toggleButtonElement.style.display = isReverseColorMode ? 'flex' : 'none';
  }

  function toggleReverseColorMode() {
    const nextMode = !isReverseColorMode;

    // 写入失败（配额/禁用）时短路，内存态、存储态、视觉态保持一致
    if (!writeState(localStorage, nextMode)) return;

    isReverseColorMode = nextMode;

    updateToggleButton();

    if (isReverseColorMode) {
      applyReverseColorMode();
    } else {
      removeReverseColorMode();
    }
  }

  function applyReverseColorMode() {
    if (reverseColorModeStyle) return;

    // 开启时按基底选链；document-start 读不到 body 时按亮页兜底，DOM 就绪后 refreshTuning() 纠偏
    activeTuning = pickTuning();
    if (!filterSvgElement) {
      filterSvgElement = createFilterSvg();
      const mountRoot = document.documentElement || document.body;
      mountRoot?.appendChild(filterSvgElement);
    }
    reverseColorModeStyle = GM_addStyle(buildReverseColorCss(activeTuning));
    captureFreezeStyle = GM_addStyle(buildCaptureFreezeCss());
    captureFreezeStyle.disabled = true;
    observeMedia();
  }

  function removeReverseColorMode() {
    if (reverseColorModeStyle) {
      mediaObserver.disconnect();
      mediaObserver = null;
      if (mediaUpdateFrame !== null) cancelAnimationFrame(mediaUpdateFrame);
      mediaUpdateFrame = null;
      pendingScanSurfaces = false;
      reverseColorModeStyle.remove();
      reverseColorModeStyle = null;
      if (filterSvgElement) {
        filterSvgElement.remove();
        filterSvgElement = null;
      }
      // 关闭与开启同一防闪边界：撤冻结前清内联补偿并逐元素落定（站点原值成为
      // 最后记录的计算值），否则补偿链→none 的 0.12s 过渡照样创建（关闭闪烁）。
      // 属性移除须在落定之后，否则冻结表选择器不再命中保暗块。
      const elements = [...mediaStyles.keys()];
      captureFreezeStyle.disabled = false;
      try {
        for (const element of elements) restoreElementFilter(element);
        for (const element of elements) getComputedStyle(element).filter;
        for (const element of elements) {
          element.removeAttribute(MONOCHROME_ATTR);
          element.removeAttribute(PRESERVE_SURFACE_ATTR);
        }
        preservedSurfaces.clear();
        mediaStyles.clear();
      } finally {
        captureFreezeStyle.disabled = true;
      }
      captureFreezeStyle.remove();
      captureFreezeStyle = null;
    }
  }

  // 测试钩子：浏览器中 __COLOR_MODE_SWITCH_TEST__ 不存在，此分支永不执行
  if (window.__COLOR_MODE_SWITCH_TEST__) {
    window.__COLOR_MODE_SWITCH_TEST__.hooks = {
      readState,
      writeState,
      buildReverseColorCss,
      buildCaptureFreezeCss,
      ICON_SUN_DATA_URI,
      STORAGE_KEY,
      TUNING,
      pickTuning,
      parseColor,
      invertFilterChain,
    };
  }

  init();

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      mountToggleButton();
      if (!refreshTuning() && reverseColorModeStyle) {
        updateMediaStyles(document, { scanSurfaces: true });
      }
    });
  } else {
    mountToggleButton();
  }
})();
