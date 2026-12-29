// ==UserScript==
// @name         亮暗色切换
// @namespace    https://github.com/11ze
// @version      0.3.7
// @description  2026-12-29 优化亮暗色显示效果：修复 APCA 极性判定保护中亮强调色白字、单色图标按有效背景反色并支持 <use>/横向 Wordmark/外链 SVG img、低透明底色双向翻转与暗色语义浅底保色度/柔和投影增强、渐变文字与 modern CSS（none 通道/light-dark/@scope/逻辑边框/accent-color），以及 DOM 兜底切类自愈；保留 CSSOM 镜像、CSS 变量三角色分身、子 iframe 协同与右上角纯平四分之一圆贴边角标
// @author       11ze
// @match        *://*/*
// @run-at       document-start
// @icon         data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0Ij48cGF0aCBmaWxsPSJjdXJyZW50Q29sb3IiIGQ9Ik0xMiAyMmM1LjUyMyAwIDEwLTQuNDc3IDEwLTEwYzAtLjQ2My0uNjk0LS41NC0uOTMzLS4xNDNhNi41IDYuNSAwIDEgMS04LjkyNC04LjkyNEMxMi41NCAyLjY5MyAxMi40NjMgMiAxMiAyQzYuNDc3IDIgMiA2LjQ3NyAyIDEyczQuNDc3IDEwIDEwIDEwIi8+PC9zdmc+
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @license      MIT
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = '11ze_color_mode_switch_reverse_color_mode';
  const LAST_TARGET_KEY = '11ze_color_mode_switch_last_target';
  const FRAME_MSG_SOURCE = '11ze-color-mode-switch';
  const FRAME_MSG_SYNC = 'sync';
  const FRAME_MSG_QUERY = 'query';
  const TOGGLE_CONTAINER_ID = '11ze-reverse-color-mode-toggle-container';
  const TOGGLE_BUTTON_ID = '11ze-reverse-color-mode-toggle-button';
  const MIRROR_ATTR = 'data-11ze-mirror';
  const FREEZE_ATTR = 'data-11ze-freeze';
  const MONO_INVERT_ATTR = 'data-11ze-monochrome-invert';
  const BACKDROP_DIM_ATTR = 'data-11ze-backdrop-dim';
  const FALLBACK_BG_ATTR = 'data-11ze-fallback-bg';
  const FALLBACK_FG_ATTR = 'data-11ze-fallback-fg';
  const FALLBACK_BD_ATTR = 'data-11ze-fallback-bd';
  const SHADOW_BASE_KEY = '__11ze_shadow_base__';
  const SHADOW_BASE_CSS = '[data-11ze-monochrome-invert] { filter: invert(1) brightness(0.92) !important; }';
  const TRANSITION_FREEZE_CSS = '*, *::before, *::after { transition: none !important; }';
  const VIDEO_OVERLAY_SELECTOR = '.web-player-danmaku, .danmaku-item-container, .bpx-player-dm-wrap, .bpx-player-dm-root, .bilibili-player-video-danmaku, .dplayer-danmaku, .art-danmuku';
  const VIDEO_OVERLAY_HINT_RE = /danmak|dm-|danmuk/i;
  const VIDEO_OVERLAY_RULE_RE = /\.(?:bili-danmaku-x-[a-z0-9_-]*|web-player-danmaku|danmaku-item-container|bpx-player-dm-[a-z0-9_-]*|bilibili-player-video-danmaku|dplayer-danmaku|art-danmuku)(?=$|[\s:.[>+~])/i;
  const INLINE_COLOR_STYLE_RE = /(?:^|[;\s])(?:background|color|fill|stroke|border|outline|box-shadow|text-shadow|caret-color|text-decoration-color|text-emphasis-color|accent-color|-webkit-text-fill-color|-webkit-text-stroke-color|stop-color|flood-color|column-rule|scrollbar-color|--)/i;
  const BORDER_SIDES = [['top', 'Top'], ['right', 'Right'], ['bottom', 'Bottom'], ['left', 'Left']];
  const DOM_CHUNK_SIZE = 256;
  const DOM_FRAME_BUDGET_MS = 12;
  const LAZY_EAGER_BUDGET = DOM_CHUNK_SIZE;
  const LAZY_MAX_TARGETS = 512;
  const LAZY_ROOT_MARGIN = '600px 0px';
  const PRUNE_THROTTLE_MS = 1500;
  const PRUNE_REMOVAL_THRESHOLD = 64;
  const CH_TAB = 9;
  const CH_SPACE = 32;
  const CH_HASH = 35;
  const CH_PERCENT = 37;
  const CH_LPAREN = 40;
  const CH_RPAREN = 41;
  const CH_COMMA = 44;
  const CH_DASH = 45;
  const CH_DOT = 46;
  const CH_SLASH = 47;
  const CH_0 = 48;
  const CH_9 = 57;
  const CH_UPPER_A = 65;
  const CH_UPPER_F = 70;
  const CH_UPPER_Z = 90;
  const CH_UNDERSCORE = 95;
  const CH_LOWER_A = 97;
  const CH_LOWER_F = 102;
  const CH_LOWER_Z = 122;
  const CSS_RULE_STYLE = 1;
  const CSS_RULE_IMPORT = 3;
  const CSS_RULE_MEDIA = 4;
  const CSS_RULE_SUPPORTS = 12;
  const CSS_RULE_LAYER = 16;
  const CSS_RULE_CONTAINER = 17;
  const TARGET_PROFILES = {
    light: {
      pageBg: '#ffffff',
      pageFg: '#14171a',
      selectionBg: '#b6d4fe',
      selectionFg: '#0b1a2b',
      wrongBgL: 0.45,
      monoInvertL: 0.55,
      wrongScrollThumbL: 0.58,
      wrongScrollTrackL: 0.45,
    },
    dark: {
      pageBg: '#101010',
      pageFg: '#eef1f4',
      selectionBg: '#2f5580',
      selectionFg: '#f4f6f8',
      wrongBgL: 0.72,
      monoInvertL: 0.45,
      wrongScrollThumbL: 0.38,
      wrongScrollTrackL: 0.72,
    },
  };
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'TEMPLATE',
    'BR', 'HR', 'WBR', 'OPTION', 'OPTGROUP', 'SOURCE', 'TRACK', 'PARAM', 'COL', 'COLGROUP',
  ]);
  const NEUTRAL_COLOR_KEYWORDS = new Set([
    'none', 'transparent', 'currentcolor', 'inherit',
    'black', 'white', 'gray', 'grey', 'silver',
    'dimgray', 'dimgrey', 'darkgray', 'darkgrey',
    'lightgray', 'lightgrey', 'gainsboro', 'whitesmoke', 'snow',
  ]);

  const NAMED_COLORS = {
    black: [0, 0, 0, 1],
    white: [255, 255, 255, 1],
    transparent: [0, 0, 0, 0],
    red: [255, 0, 0, 1],
    green: [0, 128, 0, 1],
    blue: [0, 0, 255, 1],
    yellow: [255, 255, 0, 1],
    cyan: [0, 255, 255, 1],
    aqua: [0, 255, 255, 1],
    magenta: [255, 0, 255, 1],
    fuchsia: [255, 0, 255, 1],
    orange: [255, 165, 0, 1],
    purple: [128, 0, 128, 1],
    pink: [255, 192, 203, 1],
    brown: [165, 42, 42, 1],
    navy: [0, 0, 128, 1],
    teal: [0, 128, 128, 1],
    olive: [128, 128, 0, 1],
    maroon: [128, 0, 0, 1],
    lime: [0, 255, 0, 1],
    gold: [255, 215, 0, 1],
    coral: [255, 127, 80, 1],
    salmon: [250, 128, 114, 1],
    indigo: [75, 0, 130, 1],
    violet: [238, 130, 238, 1],
    crimson: [220, 20, 60, 1],
    tomato: [255, 99, 71, 1],
    skyblue: [135, 206, 235, 1],
    royalblue: [65, 105, 225, 1],
    dodgerblue: [30, 144, 255, 1],
    steelblue: [70, 130, 180, 1],
    slateblue: [106, 90, 205, 1],
    rebeccapurple: [102, 51, 153, 1],
    gray: [128, 128, 128, 1],
    grey: [128, 128, 128, 1],
    silver: [192, 192, 192, 1],
    dimgray: [105, 105, 105, 1],
    dimgrey: [105, 105, 105, 1],
    darkgray: [169, 169, 169, 1],
    darkgrey: [169, 169, 169, 1],
    lightgray: [211, 211, 211, 1],
    lightgrey: [211, 211, 211, 1],
    gainsboro: [220, 220, 220, 1],
    whitesmoke: [245, 245, 245, 1],
    snow: [255, 250, 250, 1],
    ivory: [255, 255, 240, 1],
    beige: [245, 245, 220, 1],
    aliceblue: [240, 248, 255, 1],
    ghostwhite: [248, 248, 255, 1],
    linen: [250, 240, 230, 1],
    mintcream: [245, 255, 250, 1],
    azure: [240, 255, 255, 1],
    seashell: [255, 245, 238, 1],
    wheat: [245, 222, 179, 1],
    tan: [210, 180, 140, 1],
    chocolate: [210, 105, 30, 1],
    firebrick: [178, 34, 34, 1],
    darkred: [139, 0, 0, 1],
    darkgreen: [0, 100, 0, 1],
    darkblue: [0, 0, 139, 1],
    darkorange: [255, 140, 0, 1],
    darkcyan: [0, 139, 139, 1],
    darkmagenta: [139, 0, 139, 1],
    darkviolet: [148, 0, 211, 1],
    forestgreen: [34, 139, 34, 1],
    seagreen: [46, 139, 87, 1],
    limegreen: [50, 205, 50, 1],
    orangered: [255, 69, 0, 1],
    turquoise: [64, 224, 208, 1],
    khaki: [240, 230, 140, 1],
    plum: [221, 160, 221, 1],
    orchid: [218, 112, 214, 1],
    lavender: [230, 230, 250, 1],
    slategray: [112, 128, 144, 1],
    slategrey: [112, 128, 144, 1],
    lightslategray: [119, 136, 153, 1],
    lightslategrey: [119, 136, 153, 1],
    darkslategray: [47, 79, 79, 1],
    darkslategrey: [47, 79, 79, 1],
    midnightblue: [25, 25, 112, 1],
    lightblue: [173, 216, 230, 1],
    lightgreen: [144, 238, 144, 1],
    lightcoral: [240, 128, 128, 1],
    lightyellow: [255, 255, 224, 1],
    lightpink: [255, 182, 193, 1],
  };

  function clamp01(value) {
    return Math.max(0, Math.min(1, value));
  }

  function lerp(start, end, t) {
    return start + (end - start) * clamp01(t);
  }

  let colorLutsReady = false;
  let srgbToLinearLut = null;
  let apcaLut = null;
  const LINEAR_TO_SRGB_STEPS = 4096;
  let linearToSrgbLut = null;

  function ensureColorLuts() {
    if (colorLutsReady) return;
    srgbToLinearLut = new Float64Array(256);
    apcaLut = new Float64Array(256);
    for (let i = 0; i < 256; i++) {
      const v = i / 255;
      srgbToLinearLut[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      apcaLut[i] = v ** 2.4;
    }
    linearToSrgbLut = new Float32Array(LINEAR_TO_SRGB_STEPS + 1);
    for (let i = 0; i <= LINEAR_TO_SRGB_STEPS; i++) {
      const v = i / LINEAR_TO_SRGB_STEPS;
      linearToSrgbLut[i] = 1.055 * (v ** (1 / 2.4)) - 0.055;
    }
    colorLutsReady = true;
  }

  function createRingCache(limit) {
    let curr = null;
    let prev = null;
    return {
      get(key) {
        if (!curr) return undefined;
        const hit = curr.get(key);
        if (hit !== undefined) return hit;
        if (!prev) return undefined;
        const oldHit = prev.get(key);
        if (oldHit !== undefined) {
          curr.set(key, oldHit);
          return oldHit;
        }
        return undefined;
      },
      set(key, value) {
        if (!curr) {
          curr = new Map();
        } else if (curr.size >= limit) {
          prev = curr;
          curr = new Map();
        }
        curr.set(key, value);
        return value;
      },
    };
  }

  const PARSED_COLOR_CACHE = createRingCache(2048);
  const OKLCH_CACHE = createRingCache(4096);
  const TRANSFORM_STR_CACHE = createRingCache(4096);
  const TRANSFORM_RGB_CACHE = createRingCache(4096);
  const REWRITE_VAL_CACHE = createRingCache(4096);
  const REWRITE_SHADOW_CACHE = createRingCache(2048);
  const APCA_CACHE = createRingCache(4096);
  const ENSURE_APCA_CACHE = createRingCache(2048);
  const BG_FALLBACK_CACHE = createRingCache(1024);
  const FG_FALLBACK_CACHE = createRingCache(2048);
  const BD_FALLBACK_CACHE = createRingCache(1024);
  const EMPTY_ARRAY = Object.freeze([]);
  const WHITE_RGB = Object.freeze([255, 255, 255]);
  const BLACK_RGB = Object.freeze([0, 0, 0]);
  const RGB_INT_KEY_STRIDE = 16777216;

  function cacheSet(map, key, value, limit) {
    if (map.size >= limit) map.clear();
    map.set(key, value);
    return value;
  }

  function isByteInt(value) {
    const idx = value | 0;
    return idx === value && idx >= 0 && idx <= 255;
  }

  function rgbPairKey(fgRgb, bgRgb) {
    if (
      !isByteInt(fgRgb[0]) || !isByteInt(fgRgb[1]) || !isByteInt(fgRgb[2]) ||
      !isByteInt(bgRgb[0]) || !isByteInt(bgRgb[1]) || !isByteInt(bgRgb[2])
    ) {
      return -1;
    }
    const fgKey = (fgRgb[0] << 16) | (fgRgb[1] << 8) | fgRgb[2];
    const bgKey = (bgRgb[0] << 16) | (bgRgb[1] << 8) | bgRgb[2];
    return fgKey * RGB_INT_KEY_STRIDE + bgKey;
  }

  function srgbToLinear(channel) {
    if (!colorLutsReady) ensureColorLuts();
    if (isByteInt(channel)) return srgbToLinearLut[channel];
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }

  function linearToSrgb(value) {
    if (!colorLutsReady) ensureColorLuts();
    const clamped = clamp01(value);
    if (clamped <= 0.0031308) return Math.round(12.92 * clamped * 255);
    const scaled = clamped * LINEAR_TO_SRGB_STEPS;
    const idx = scaled | 0;
    const srgb = idx >= LINEAR_TO_SRGB_STEPS
      ? linearToSrgbLut[LINEAR_TO_SRGB_STEPS]
      : linearToSrgbLut[idx] + (linearToSrgbLut[idx + 1] - linearToSrgbLut[idx]) * (scaled - idx);
    return Math.round(clamp01(srgb) * 255);
  }

  function relativeLuminance(red, green, blue) {
    return 0.2126 * srgbToLinear(red) + 0.7152 * srgbToLinear(green) + 0.0722 * srgbToLinear(blue);
  }

  function apcaY(red, green, blue) {
    if (!colorLutsReady) ensureColorLuts();
    const lr = isByteInt(red) ? apcaLut[red] : (clamp01(red / 255) ** 2.4);
    const lg = isByteInt(green) ? apcaLut[green] : (clamp01(green / 255) ** 2.4);
    const lb = isByteInt(blue) ? apcaLut[blue] : (clamp01(blue / 255) ** 2.4);
    const y = 0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb;
    return y > 0.022 ? y : y + (0.022 - y) ** 1.414;
  }

  function apcaContrast(fgRgb, bgRgb) {
    const pairKey = rgbPairKey(fgRgb, bgRgb);
    if (pairKey >= 0) {
      const hit = APCA_CACHE.get(pairKey);
      if (hit !== undefined) return hit;
    }
    const yTxt = apcaY(fgRgb[0], fgRgb[1], fgRgb[2]);
    const yBg = apcaY(bgRgb[0], bgRgb[1], bgRgb[2]);
    let result;
    if (Math.abs(yBg - yTxt) < 0.0005) {
      result = 0;
    } else if (yBg > yTxt) {
      const sapc = ((yBg ** 0.56) - (yTxt ** 0.57)) * 1.14;
      result = sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
    } else {
      const sapc = ((yBg ** 0.65) - (yTxt ** 0.62)) * 1.14;
      result = sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
    }
    if (pairKey >= 0) APCA_CACHE.set(pairKey, result);
    return result;
  }

  function preferLightTextOnBg(bgRgb) {
    return Math.abs(apcaContrast(WHITE_RGB, bgRgb)) > Math.abs(apcaContrast(BLACK_RGB, bgRgb));
  }

  function ensureApcaContrast(fgRgb, bgRgb, minLc) {
    const pairKey = rgbPairKey(fgRgb, bgRgb);
    const cacheKey = pairKey >= 0 ? (minLc === 65 ? pairKey : `${pairKey}|${minLc}`) : null;
    if (cacheKey !== null) {
      const hit = ENSURE_APCA_CACHE.get(cacheKey);
      if (hit !== undefined) return [hit[0], hit[1], hit[2]];
    }
    const current = apcaContrast(fgRgb, bgRgb);
    if (Math.abs(current) >= minLc) {
      if (cacheKey !== null) ENSURE_APCA_CACHE.set(cacheKey, Object.freeze([fgRgb[0], fgRgb[1], fgRgb[2]]));
      return [fgRgb[0], fgRgb[1], fgRgb[2]];
    }
    const wantLighter = preferLightTextOnBg(bgRgb);
    const { L, C, H } = rgbToOklchCached(fgRgb[0], fgRgb[1], fgRgb[2]);
    const chromaSteps = [C, C * 0.4, 0];
    let result = wantLighter ? [255, 255, 255] : [0, 0, 0];
    for (let s = 0; s < chromaSteps.length; s++) {
      const testC = chromaSteps[s];
      const extremeRgb = oklchToRgb(wantLighter ? 1 : 0, testC, H);
      const extremeLc = apcaContrast(extremeRgb, bgRgb);
      if (!(wantLighter ? extremeLc <= -minLc : extremeLc >= minLc)) continue;
      let lo = wantLighter ? L : 0;
      let hi = wantLighter ? 1 : L;
      let best = extremeRgb;
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) * 0.5;
        const midRgb = oklchToRgb(mid, testC, H);
        const lc = apcaContrast(midRgb, bgRgb);
        if (wantLighter ? lc <= -minLc : lc >= minLc) {
          best = midRgb;
          if (wantLighter) hi = mid;
          else lo = mid;
        } else if (wantLighter) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      result = best;
      break;
    }
    if (cacheKey !== null) ENSURE_APCA_CACHE.set(cacheKey, Object.freeze([result[0], result[1], result[2]]));
    return result;
  }

  function rgbToOklch(red, green, blue) {
    const lr = srgbToLinear(red);
    const lg = srgbToLinear(green);
    const lb = srgbToLinear(blue);
    const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    const b = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    const C = Math.hypot(a, b);
    const H = C < 1e-6 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
    return { L, C, H };
  }

  function rgbToOklchCached(red, green, blue) {
    if (isByteInt(red) && isByteInt(green) && isByteInt(blue)) {
      const key = (red << 16) | (green << 8) | blue;
      const hit = OKLCH_CACHE.get(key);
      if (hit !== undefined) return hit;
      return OKLCH_CACHE.set(key, rgbToOklch(red, green, blue));
    }
    return rgbToOklch(red, green, blue);
  }

  const OKLCH_LINEAR_BUF = new Float64Array(3);

  function writeOklchLinear(L, C, cosH, sinH, out) {
    const a = C * cosH;
    const b = C * sinH;
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;
    out[0] = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    out[1] = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    out[2] = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  }

  function isLinearInGamut(buf) {
    return buf[0] >= -0.001 && buf[0] <= 1.001 &&
      buf[1] >= -0.001 && buf[1] <= 1.001 &&
      buf[2] >= -0.001 && buf[2] <= 1.001;
  }

  function oklchToRgb(L, C, H) {
    const rad = (H * Math.PI) / 180;
    const cosH = Math.cos(rad);
    const sinH = Math.sin(rad);
    const buf = OKLCH_LINEAR_BUF;
    writeOklchLinear(L, C, cosH, sinH, buf);
    let lr = buf[0];
    let lg = buf[1];
    let lb = buf[2];

    if (C > 0 && !isLinearInGamut(buf)) {
      let lo = 0;
      let hi = C;
      let hasBest = false;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) * 0.5;
        writeOklchLinear(L, mid, cosH, sinH, buf);
        if (isLinearInGamut(buf)) {
          lo = mid;
          lr = buf[0];
          lg = buf[1];
          lb = buf[2];
          hasBest = true;
        } else {
          hi = mid;
        }
      }
      if (!hasBest) {
        writeOklchLinear(L, 0, cosH, sinH, buf);
        lr = buf[0];
        lg = buf[1];
        lb = buf[2];
      }
    }
    return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
  }

  function oklabToRgb(L, a, b) {
    const C = Math.hypot(a, b);
    const H = C < 1e-6 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
    return oklchToRgb(L, C, H);
  }

  function hslToRgb(hue, sat, light) {
    const h = ((hue % 360) + 360) % 360;
    const s = clamp01(sat);
    const l = clamp01(light);
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0;
    let g = 0;
    let b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function parseAlphaToken(token) {
    if (!token) return 1;
    const text = token.trim();
    if (text.toLowerCase() === 'none') return 0;
    if (text.endsWith('%')) {
      const value = Number.parseFloat(text);
      return Number.isFinite(value) ? clamp01(value / 100) : NaN;
    }
    const value = Number.parseFloat(text);
    return Number.isFinite(value) ? clamp01(value) : NaN;
  }

  function parseHueToken(token) {
    const text = token.trim().toLowerCase();
    if (text === 'none') return 0;
    const num = Number.parseFloat(text);
    if (!Number.isFinite(num)) return NaN;
    if (text.endsWith('turn')) return num * 360;
    if (text.endsWith('rad')) return (num * 180) / Math.PI;
    if (text.endsWith('grad')) return num * 0.9;
    return num;
  }

  function parseChannelNum(token) {
    return token === 'none' ? 0 : Number.parseFloat(token);
  }

  function splitColorArgs(body) {
    const [colorPart, alphaPart] = body.split('/');
    const parts = colorPart.trim().split(/[,\s]+/).filter(Boolean);
    if (alphaPart !== undefined) return { parts, alphaToken: alphaPart.trim() };
    if (parts.length > 3) return { parts: parts.slice(0, 3), alphaToken: parts[3] };
    return { parts, alphaToken: null };
  }

  function hexNibble(code) {
    if (code >= CH_0 && code <= CH_9) return code - CH_0;
    if (code >= CH_LOWER_A && code <= CH_LOWER_F) return code - 87;
    if (code >= CH_UPPER_A && code <= CH_UPPER_F) return code - 55;
    return -1;
  }

  function fastParseHex(text) {
    const len = text.length;
    if (len === 4 || len === 5) {
      const r = hexNibble(text.charCodeAt(1));
      const g = hexNibble(text.charCodeAt(2));
      const b = hexNibble(text.charCodeAt(3));
      const a = len === 5 ? hexNibble(text.charCodeAt(4)) : 15;
      if ((r | g | b | a) < 0) return null;
      return [(r << 4) | r, (g << 4) | g, (b << 4) | b, len === 5 ? ((a << 4) | a) / 255 : 1];
    }
    if (len === 7 || len === 9) {
      const r1 = hexNibble(text.charCodeAt(1));
      const r2 = hexNibble(text.charCodeAt(2));
      const g1 = hexNibble(text.charCodeAt(3));
      const g2 = hexNibble(text.charCodeAt(4));
      const b1 = hexNibble(text.charCodeAt(5));
      const b2 = hexNibble(text.charCodeAt(6));
      const a1 = len === 9 ? hexNibble(text.charCodeAt(7)) : 15;
      const a2 = len === 9 ? hexNibble(text.charCodeAt(8)) : 15;
      if ((r1 | r2 | g1 | g2 | b1 | b2 | a1 | a2) < 0) return null;
      return [(r1 << 4) | r2, (g1 << 4) | g2, (b1 << 4) | b2, len === 9 ? ((a1 << 4) | a2) / 255 : 1];
    }
    return null;
  }

  function fastParseRgb(text) {
    const len = text.length;
    if (text.charCodeAt(len - 1) !== CH_RPAREN) return null;
    const isRgba = text.charCodeAt(3) === CH_LOWER_A && text.charCodeAt(4) === CH_LPAREN;
    const start = isRgba ? 5 : (text.charCodeAt(3) === CH_LPAREN ? 4 : -1);
    if (start === -1) return null;
    let i = start;
    const end = len - 1;
    const nums = [0, 0, 0, 1];
    let count = 0;
    while (i < end && count < 4) {
      while (i < end && (text.charCodeAt(i) === CH_SPACE || text.charCodeAt(i) === CH_COMMA || text.charCodeAt(i) === CH_TAB)) i++;
      if (i >= end) break;
      const c0 = text.charCodeAt(i);
      if (c0 === CH_SLASH || c0 === CH_PERCENT) return null;
      let val = 0;
      let hasDigit = false;
      while (i < end) {
        const ch = text.charCodeAt(i);
        if (ch >= CH_0 && ch <= CH_9) {
          val = val * 10 + (ch - CH_0);
          hasDigit = true;
          i++;
        } else {
          break;
        }
      }
      if (i < end && text.charCodeAt(i) === CH_DOT) {
        i++;
        let frac = 0;
        let div = 1;
        while (i < end) {
          const ch = text.charCodeAt(i);
          if (ch >= CH_0 && ch <= CH_9) {
            frac = frac * 10 + (ch - CH_0);
            div *= 10;
            hasDigit = true;
            i++;
          } else {
            break;
          }
        }
        val += frac / div;
      }
      if (!hasDigit) return null;
      if (i < end) {
        const next = text.charCodeAt(i);
        if (next !== CH_SPACE && next !== CH_COMMA && next !== CH_TAB) return null;
      }
      nums[count++] = val;
    }
    while (i < end && (text.charCodeAt(i) === CH_SPACE || text.charCodeAt(i) === CH_TAB)) i++;
    if (i !== end || (count !== 3 && count !== 4)) return null;
    return [
      Math.max(0, Math.min(255, Math.round(nums[0]))),
      Math.max(0, Math.min(255, Math.round(nums[1]))),
      Math.max(0, Math.min(255, Math.round(nums[2]))),
      count === 4 ? clamp01(nums[3]) : 1,
    ];
  }

  function parseFuncColorArgs(body) {
    const { parts, alphaToken } = splitColorArgs(body);
    if (parts.length !== 3) return null;
    const alpha = parseAlphaToken(alphaToken);
    if (!Number.isFinite(alpha)) return null;
    return { parts, alpha };
  }

  function parseColorSlow(text) {
    if (Object.prototype.hasOwnProperty.call(NAMED_COLORS, text)) return NAMED_COLORS[text];
    if (text.charCodeAt(0) === CH_HASH) return fastParseHex(text);
    if (text.charCodeAt(0) === 114 && text.charCodeAt(1) === 103 && text.charCodeAt(2) === 98) {
      const fast = fastParseRgb(text);
      if (fast) return fast;
    }

    const match = text.match(/^(color)\(\s*srgb\s+([^)]+)\)$/) || text.match(/^([a-z]+)\(([^)]+)\)$/);
    if (!match) return null;
    const fn = match[1];
    const parsed = parseFuncColorArgs(match[2]);
    if (!parsed) return null;
    const { parts, alpha } = parsed;

    if (fn === 'rgb' || fn === 'rgba') {
      const r0 = parseChannelNum(parts[0]);
      const g0 = parseChannelNum(parts[1]);
      const b0 = parseChannelNum(parts[2]);
      const r = parts[0].endsWith('%') ? clamp01(r0 / 100) * 255 : Math.max(0, Math.min(255, Math.round(r0)));
      const g = parts[1].endsWith('%') ? clamp01(g0 / 100) * 255 : Math.max(0, Math.min(255, Math.round(g0)));
      const b = parts[2].endsWith('%') ? clamp01(b0 / 100) * 255 : Math.max(0, Math.min(255, Math.round(b0)));
      return Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b) ? [r, g, b, alpha] : null;
    }
    if (fn === 'hsl' || fn === 'hsla') {
      const h = parseHueToken(parts[0]);
      const s = parseChannelNum(parts[1]) / 100;
      const l = parseChannelNum(parts[2]) / 100;
      if (!Number.isFinite(h) || !Number.isFinite(s) || !Number.isFinite(l)) return null;
      const [r, g, b] = hslToRgb(h, s, l);
      return [r, g, b, alpha];
    }
    if (fn === 'color') {
      const c0 = parseChannelNum(parts[0]);
      const c1 = parseChannelNum(parts[1]);
      const c2 = parseChannelNum(parts[2]);
      if (!Number.isFinite(c0) || !Number.isFinite(c1) || !Number.isFinite(c2)) return null;
      return [
        Math.round(clamp01(parts[0].endsWith('%') ? c0 / 100 : c0) * 255),
        Math.round(clamp01(parts[1].endsWith('%') ? c1 / 100 : c1) * 255),
        Math.round(clamp01(parts[2].endsWith('%') ? c2 / 100 : c2) * 255),
        alpha,
      ];
    }
    if (fn === 'oklch') {
      const L = parseChannelNum(parts[0]) / (parts[0].endsWith('%') ? 100 : 1);
      const C = parts[1].endsWith('%') ? (parseChannelNum(parts[1]) / 100) * 0.4 : parseChannelNum(parts[1]);
      const H = parseHueToken(parts[2]);
      if (!Number.isFinite(L) || !Number.isFinite(C) || !Number.isFinite(H)) return null;
      const [r, g, b] = oklchToRgb(L, C, H);
      return [r, g, b, alpha];
    }
    if (fn === 'oklab') {
      const L = parseChannelNum(parts[0]) / (parts[0].endsWith('%') ? 100 : 1);
      const a = parts[1].endsWith('%') ? (parseChannelNum(parts[1]) / 100) * 0.4 : parseChannelNum(parts[1]);
      const b = parts[2].endsWith('%') ? (parseChannelNum(parts[2]) / 100) * 0.4 : parseChannelNum(parts[2]);
      if (!Number.isFinite(L) || !Number.isFinite(a) || !Number.isFinite(b)) return null;
      const [r, g, bVal] = oklabToRgb(L, a, b);
      return [r, g, bVal, alpha];
    }
    if (fn === 'lch') {
      const L = parseChannelNum(parts[0]) / 100;
      const C = parts[1].endsWith('%') ? (parseChannelNum(parts[1]) / 100) * 0.3 : (parseChannelNum(parts[1]) / 150) * 0.4;
      const H = parseHueToken(parts[2]);
      if (!Number.isFinite(L) || !Number.isFinite(C) || !Number.isFinite(H)) return null;
      const [r, g, b] = oklchToRgb(clamp01(L), Math.max(0, C), H);
      return [r, g, b, alpha];
    }
    if (fn === 'lab') {
      const L = parseChannelNum(parts[0]) / 100;
      const a = (parseChannelNum(parts[1]) / 125) * 0.4;
      const b = (parseChannelNum(parts[2]) / 125) * 0.4;
      if (!Number.isFinite(L) || !Number.isFinite(a) || !Number.isFinite(b)) return null;
      const [r, g, bVal] = oklabToRgb(clamp01(L), a, b);
      return [r, g, bVal, alpha];
    }
    return null;
  }

  function parseColorCached(value) {
    if (!value) return null;
    const raw = String(value);
    const len = raw.length;
    let start = 0;
    while (start < len) {
      const ch = raw.charCodeAt(start);
      if (ch !== CH_SPACE && ch !== CH_TAB && ch !== 10 && ch !== 13) break;
      start++;
    }
    if (start >= len) return null;
    const first = raw.charCodeAt(start);
    if (first !== CH_HASH && !isAsciiAlpha(first)) return null;
    if (first !== CH_HASH && raw.indexOf('(') === -1) {
      let end = len;
      while (end > start) {
        const ch = raw.charCodeAt(end - 1);
        if (ch !== CH_SPACE && ch !== CH_TAB && ch !== 10 && ch !== 13) break;
        end--;
      }
      const trimmedLen = end - start;
      if (trimmedLen < 3 || trimmedLen > 20) return null;
    }
    const cached = PARSED_COLOR_CACHE.get(raw);
    if (cached !== undefined) return cached;
    const text = raw.trim().toLowerCase();
    const hitLower = text !== raw ? PARSED_COLOR_CACHE.get(text) : undefined;
    if (hitLower !== undefined) return PARSED_COLOR_CACHE.set(raw, hitLower);
    const parsed = parseColorSlow(text);
    const result = parsed ? Object.freeze([parsed[0], parsed[1], parsed[2], parsed[3]]) : null;
    if (text !== raw) PARSED_COLOR_CACHE.set(text, result);
    return PARSED_COLOR_CACHE.set(raw, result);
  }

  function parseColorToRgba(value) {
    const parsed = parseColorCached(value);
    return parsed ? [parsed[0], parsed[1], parsed[2], parsed[3]] : null;
  }

  function isVividAccent(oklch) {
    return oklch.C >= 0.09 && oklch.L >= 0.32 && oklch.L <= 0.72;
  }

  function formatRgba(rgba) {
    const r = Math.round(Math.max(0, Math.min(255, rgba[0])));
    const g = Math.round(Math.max(0, Math.min(255, rgba[1])));
    const b = Math.round(Math.max(0, Math.min(255, rgba[2])));
    const a = rgba[3];
    if (a >= 0.999) return `rgb(${r}, ${g}, ${b})`;
    const alphaText = Number(a.toFixed(3)).toString();
    return `rgba(${r}, ${g}, ${b}, ${alphaText})`;
  }

  function transformColor(rgb, alpha, role, target) {
    if (alpha <= 0.001) return [rgb[0], rgb[1], rgb[2], alpha];
    let rgbKey = -1;
    if (role !== 'shadow' && isByteInt(rgb[0]) && isByteInt(rgb[1]) && isByteInt(rgb[2])) {
      const roleCode = role === 'bg' ? 0 : (role === 'fg' ? 1 : (role === 'bd' ? 2 : -1));
      if (roleCode !== -1) {
        const lowAlpha = ((role === 'bd' && alpha < 0.5) || (role === 'bg' && alpha <= 0.25)) ? 1 : 0;
        rgbKey = ((target === 'dark' ? 1 : 0) << 27) | (roleCode << 25) | (lowAlpha << 24) | (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
        const hit = TRANSFORM_RGB_CACHE.get(rgbKey);
        if (hit !== undefined) return [hit[0], hit[1], hit[2], alpha];
      }
    }
    const result = computeTransformedColor(rgb, alpha, role, target);
    if (rgbKey >= 0) {
      TRANSFORM_RGB_CACHE.set(rgbKey, Object.freeze([result[0], result[1], result[2]]));
    }
    return result;
  }

  function computeTransformedColor(rgb, alpha, role, target) {
    const oklch = rgbToOklchCached(rgb[0], rgb[1], rgb[2]);
    const { L, C, H } = oklch;

    if (target === 'light') {
      if (role === 'bg') {
        if (alpha <= 0.25 && L >= 0.75 && C < 0.04) return [0, 0, 0, alpha];
        if (L >= 0.78 || isVividAccent(oklch)) return [rgb[0], rgb[1], rgb[2], alpha];
        let newL;
        if (L <= 0.19) newL = lerp(1.0, 0.992, L / 0.19);
        else if (L <= 0.36) newL = lerp(0.992, 0.925, (L - 0.19) / 0.17);
        else newL = lerp(0.925, 0.80, (L - 0.36) / 0.42);
        return [...oklchToRgb(newL, C * 0.35, H), alpha];
      }
      if (role === 'fg') {
        if (L <= 0.44) return [rgb[0], rgb[1], rgb[2], alpha];
        if (C < 0.055) {
          const newL = L >= 0.65 ? lerp(0.44, 0.16, (L - 0.65) / 0.35) : lerp(0.41, 0.44, (L - 0.44) / 0.21);
          return [...oklchToRgb(newL, C * 0.7, H), alpha];
        }
        const newL = lerp(0.41, 0.49, Math.min(1, (1 - L) / 0.45));
        return [...oklchToRgb(newL, Math.max(C, 0.14), H), alpha];
      }
      if (role === 'bd') {
        if (L > 0.7 && alpha < 0.5) return [0, 0, 0, alpha];
        if (L >= 0.76) return [rgb[0], rgb[1], rgb[2], alpha];
        const newL = lerp(0.86, 0.73, Math.min(1, L / 0.6));
        return [...oklchToRgb(newL, C * 0.5, H), alpha];
      }
      if (role === 'shadow') {
        if (L > 0.6) return [0, 0, 0, Math.min(0.22, alpha * 0.6)];
        return [rgb[0], rgb[1], rgb[2], Math.min(0.32, alpha)];
      }
    } else {
      if (role === 'bg') {
        if (alpha <= 0.25 && L <= 0.35 && C < 0.04) return [255, 255, 255, alpha];
        if (L <= 0.42 || isVividAccent(oklch)) return [rgb[0], rgb[1], rgb[2], alpha];
        let newL;
        if (L >= 0.90) newL = lerp(0.245, 0.175, (L - 0.90) / 0.10);
        else newL = lerp(0.36, 0.245, (L - 0.42) / 0.48);
        if (C > 0.010) {
          const nextC = Math.min(0.065, Math.max(C * 0.65, lerp(0.010, 0.042, (C - 0.010) / 0.03)));
          const nextL = Math.max(newL, 0.215);
          return [...oklchToRgb(nextL, nextC, H), alpha];
        }
        return [...oklchToRgb(newL, C * 0.45, H), alpha];
      }
      if (role === 'fg') {
        if (L >= 0.74) return [rgb[0], rgb[1], rgb[2], alpha];
        if (C < 0.055) {
          const newL = L <= 0.38 ? lerp(0.968, 0.92, L / 0.38) : lerp(0.92, 0.75, (L - 0.38) / 0.36);
          return [...oklchToRgb(newL, C * 0.7, H), alpha];
        }
        const newL = lerp(0.79, 0.85, Math.min(1, L / 0.74));
        return [...oklchToRgb(newL, Math.max(C, 0.14), H), alpha];
      }
      if (role === 'bd') {
        if (L < 0.3 && alpha < 0.5) return [255, 255, 255, alpha];
        if (L <= 0.40) return [rgb[0], rgb[1], rgb[2], alpha];
        const newL = lerp(0.35, 0.45, Math.min(1, (1 - L) / 0.5));
        return [...oklchToRgb(newL, C * 0.5, H), alpha];
      }
      if (role === 'shadow') {
        if (L > 0.6) return [0, 0, 0, Math.min(0.45, alpha)];
        if (alpha > 0.02 && alpha < 0.4) {
          return [rgb[0], rgb[1], rgb[2], Math.min(0.55, Number((alpha * 2).toFixed(3)))];
        }
        return [rgb[0], rgb[1], rgb[2], alpha];
      }
    }
    return [rgb[0], rgb[1], rgb[2], alpha];
  }

  function transformColorString(colorText, role, target) {
    const cacheKey = `${target}|${role}|${colorText}`;
    const cached = TRANSFORM_STR_CACHE.get(cacheKey);
    if (cached !== undefined) return cached;
    const parsed = parseColorCached(colorText);
    const out = parsed ? formatRgba(transformColor(parsed, parsed[3], role, target)) : colorText;
    return TRANSFORM_STR_CACHE.set(cacheKey, out);
  }

  const BG_PROPS = new Set(['background', 'background-color', 'background-image']);
  const FG_PROPS = new Set([
    'color', 'fill', 'stroke', 'caret-color', 'text-decoration-color',
    'text-emphasis-color', 'accent-color', '-webkit-text-fill-color', '-webkit-text-stroke-color',
    'stop-color', 'flood-color',
  ]);
  const BD_PROPS = new Set([
    'border', 'border-color', 'border-top', 'border-right', 'border-bottom', 'border-left',
    'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
    'border-block', 'border-block-color', 'border-inline', 'border-inline-color',
    'border-block-start', 'border-block-end', 'border-inline-start', 'border-inline-end',
    'border-block-start-color', 'border-block-end-color', 'border-inline-start-color', 'border-inline-end-color',
    'outline', 'outline-color', 'column-rule', 'column-rule-color',
  ]);
  const SHADOW_PROPS = new Set(['box-shadow', 'text-shadow']);
  const RELEVANT_PROPS = new Set([...BG_PROPS, ...FG_PROPS, ...BD_PROPS, ...SHADOW_PROPS, 'scrollbar-color', 'color-scheme']);
  const COLOR_SCHEME_LIGHT_RE = /\blight\b/i;
  const COLOR_SCHEME_DARK_RE = /\bdark\b/i;
  const PENDING_SHORTHAND_MAP = new Map([
    ['background-color', ['background']],
    ['background-image', ['background']],
    ['border-top-color', ['border', 'border-color', 'border-top']],
    ['border-right-color', ['border', 'border-color', 'border-right']],
    ['border-bottom-color', ['border', 'border-color', 'border-bottom']],
    ['border-left-color', ['border', 'border-color', 'border-left']],
    ['border-block-start-color', ['border', 'border-color', 'border-block', 'border-block-color', 'border-block-start']],
    ['border-block-end-color', ['border', 'border-color', 'border-block', 'border-block-color', 'border-block-end']],
    ['border-inline-start-color', ['border', 'border-color', 'border-inline', 'border-inline-color', 'border-inline-start']],
    ['border-inline-end-color', ['border', 'border-color', 'border-inline', 'border-inline-color', 'border-inline-end']],
    ['outline-color', ['outline']],
    ['column-rule-color', ['column-rule']],
  ]);
  const NOOP_COLOR_VALUES = new Set([
    'none', 'transparent', 'inherit', 'initial', 'unset',
    'revert', 'revert-layer', 'currentcolor', 'auto', '0', '0px',
  ]);
  const HEX_STICKY_RE = /#[0-9a-fA-F]{3,8}\b/y;
  const IDENT_STICKY_RE = /[a-zA-Z][a-zA-Z0-9-]*/y;
  const COLOR_FN_NAMES = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'oklch', 'oklab', 'lab', 'lch', 'color']);
  const RECURSE_FN_NAMES = new Set([
    'linear-gradient', 'radial-gradient', 'conic-gradient',
    'repeating-linear-gradient', 'repeating-radial-gradient', 'repeating-conic-gradient',
    'color-mix',
  ]);
  const VAR_PREFIX = { bg: '--11ze-bg', fg: '--11ze-fg', bd: '--11ze-bd', shadow: '--11ze-bd' };

  function getPropertyRole(prop) {
    if (BG_PROPS.has(prop)) return 'bg';
    if (FG_PROPS.has(prop)) return 'fg';
    if (BD_PROPS.has(prop)) return 'bd';
    if (SHADOW_PROPS.has(prop)) return 'shadow';
    return null;
  }

  function contrastRatioRgb(c1, c2) {
    const l1 = relativeLuminance(c1[0], c1[1], c1[2]);
    const l2 = relativeLuminance(c2[0], c2[1], c2[2]);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function findMatchingParen(text, openIndex) {
    let depth = 0;
    for (let i = openIndex; i < text.length; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function findTopLevelChar(text, targetChar) {
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === targetChar && depth === 0) return i;
    }
    return -1;
  }

  function splitTopLevelCommas(text) {
    const parts = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === ',' && depth === 0) {
        parts.push(text.slice(start, i).trim());
        start = i + 1;
      }
    }
    parts.push(text.slice(start).trim());
    return parts;
  }

  function splitTopLevelFirstComma(text) {
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
      else if (text[i] === ',' && depth === 0) {
        return [text.slice(0, i).trim(), text.slice(i + 1).trim()];
      }
    }
    return [text.trim(), null];
  }

  function formatWrappedVarAlpha(varExpr, alphaToken) {
    const alpha = parseAlphaToken(alphaToken);
    if (!Number.isFinite(alpha) || alpha >= 0.999) return varExpr;
    const pct = Number((alpha * 100).toFixed(2));
    return `color-mix(in srgb, ${varExpr} ${pct}%, transparent)`;
  }

  function isVideoOverlaySelectorText(selectorText) {
    if (!selectorText || !VIDEO_OVERLAY_HINT_RE.test(selectorText)) return false;
    const parts = String(selectorText).split(',').map((s) => s.trim()).filter(Boolean);
    return parts.length > 0 && parts.every((part) => VIDEO_OVERLAY_RULE_RE.test(part));
  }

  function rewriteVarFunction(inner, role, target) {
    const [varName, fallback] = splitTopLevelFirstComma(inner);
    if (!varName.startsWith('--') || varName.startsWith('--11ze-')) {
      return `var(${inner})`;
    }
    const mapped = `${VAR_PREFIX[role]}${varName}`;
    if (fallback === null) return `var(${mapped}, var(${varName}))`;
    const rewrittenFallback = rewriteValueColors(fallback, role, target);
    return `var(${mapped}, var(${varName}, ${rewrittenFallback}))`;
  }

  function splitTopLevelWhitespace(text) {
    const tokens = [];
    let depth = 0;
    let start = -1;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (depth === 0 && /\s/.test(ch)) {
        if (start !== -1) {
          tokens.push(text.slice(start, i));
          start = -1;
        }
      } else if (start === -1) {
        start = i;
      }
    }
    if (start !== -1) tokens.push(text.slice(start));
    return tokens;
  }

  function rewriteScrollbarColorValue(value, target) {
    const tokens = splitTopLevelWhitespace(value.trim());
    if (tokens.length < 2) return value;
    const roles = ['fg', 'bg'];
    return tokens.map((token, idx) => {
      const role = roles[idx];
      if (!role) return token;
      const lower = token.toLowerCase();
      if (lower === 'transparent' || lower === 'auto') return token;
      return rewriteValueColors(token, role, target);
    }).join(' ');
  }

  const SCROLLBAR_THUMB_SELECTOR = /::-webkit-scrollbar-thumb\b|(?:^|[\s>+~])\.slider(?=$|[\s:.[>+~])/i;

  function tryRewriteWrappedVarColor(fnName, inner, role, target) {
    const trimmed = inner.trim();
    if (!trimmed.startsWith('var(')) return null;
    const closeIdx = findMatchingParen(trimmed, 3);
    if (closeIdx === -1) return null;
    const varInner = trimmed.slice(4, closeIdx);
    const rest = trimmed.slice(closeIdx + 1).trim();
    const alphaMatch = rest === '' ? null : rest.match(/^[/,]\s*([^,]+)$/);
    const hasValidAlpha = alphaMatch && Number.isFinite(parseAlphaToken(alphaMatch[1]));
    if (rest !== '' && !hasValidAlpha) return null;

    const [varName, fallback] = splitTopLevelFirstComma(varInner);
    if (!varName.startsWith('--') || varName.startsWith('--11ze-')) return `${fnName}(${inner})`;
    let fallbackExpr = '';
    if (fallback !== null) {
      const baseFn = fnName.replace(/a$/, '');
      const parsedFallback = parseColorCached(`${baseFn}(${fallback})`) || parseColorCached(fallback);
      fallbackExpr = parsedFallback
        ? formatRgba(transformColor(parsedFallback, parsedFallback[3], role, target))
        : rewriteValueColors(fallback, role, target);
    }
    const mapped = `var(${VAR_PREFIX[role]}${varName}${fallbackExpr ? `, ${fallbackExpr}` : ''})`;
    return hasValidAlpha ? formatWrappedVarAlpha(mapped, alphaMatch[1]) : mapped;
  }

  function tryRewriteStaticChannelsVarAlpha(fnName, inner, role, target) {
    const slashIdx = findTopLevelChar(inner, '/');
    if (slashIdx !== -1) {
      const colorPart = inner.slice(0, slashIdx).trim();
      const alphaPart = inner.slice(slashIdx + 1).trim();
      if (!colorPart || !alphaPart || colorPart.includes('var(')) return null;
      const parsed = parseColorCached(`${fnName}(${colorPart})`);
      if (!parsed) return null;
      const [r, g, b] = transformColor(parsed, 1, role, target);
      return `rgb(${r} ${g} ${b} / ${alphaPart})`;
    }
    if (fnName !== 'rgb' && fnName !== 'rgba' && fnName !== 'hsl' && fnName !== 'hsla') return null;
    const parts = splitTopLevelCommas(inner);
    if (parts.length !== 4 || !parts[3].includes('var(')) return null;
    if (parts[0].includes('var(') || parts[1].includes('var(') || parts[2].includes('var(')) return null;
    const baseFn = fnName.replace(/a$/, '');
    const parsed = parseColorCached(`${baseFn}(${parts[0]}, ${parts[1]}, ${parts[2]})`);
    if (!parsed) return null;
    const [r, g, b] = transformColor(parsed, 1, role, target);
    return `rgb(${r} ${g} ${b} / ${parts[3]})`;
  }

  function rewriteColorFunction(fnName, inner, role, target) {
    const wrapped = tryRewriteWrappedVarColor(fnName, inner, role, target);
    if (wrapped !== null) return wrapped;
    const staticAlpha = tryRewriteStaticChannelsVarAlpha(fnName, inner, role, target);
    if (staticAlpha !== null) return staticAlpha;
    if (inner.includes('var(')) return `${fnName}(${rewriteValueColors(inner, role, target)})`;
    return transformColorString(`${fnName}(${inner})`, role, target);
  }

  function isIdentCharCode(code) {
    return (code >= CH_LOWER_A && code <= CH_LOWER_Z) ||
      (code >= CH_UPPER_A && code <= CH_UPPER_Z) ||
      (code >= CH_0 && code <= CH_9) ||
      code === CH_UNDERSCORE || code === CH_DASH;
  }

  function isAsciiAlpha(code) {
    return (code >= CH_UPPER_A && code <= CH_UPPER_Z) || (code >= CH_LOWER_A && code <= CH_LOWER_Z);
  }

  function rewriteLightDarkFunction(inner, target) {
    const [lightArg, darkArg] = splitTopLevelFirstComma(inner);
    if (!lightArg || !darkArg) return null;
    return target === 'dark' ? darkArg : lightArg;
  }

  function rewriteFunctionCall(word, lower, inner, role, target) {
    if (lower === 'var') return rewriteVarFunction(inner, role, target);
    if (lower === 'light-dark') return rewriteLightDarkFunction(inner, target);
    if (COLOR_FN_NAMES.has(lower)) return rewriteColorFunction(lower, inner, role, target);
    if (!RECURSE_FN_NAMES.has(lower)) return null;
    const nextInner = rewriteValueColors(inner, role, target);
    return nextInner !== inner ? `${word}(${nextInner})` : null;
  }

  function rewriteValueColors(value, role, target) {
    if (!value) return value;
    const len = value.length;
    if (len <= 12 && NOOP_COLOR_VALUES.has(value.trim().toLowerCase())) return value;
    const first = value.charCodeAt(0);
    if (first === CH_HASH && (len === 4 || len === 5 || len === 7 || len === 9) && fastParseHex(value) !== null) {
      return transformColorString(value, role, target);
    }
    if ((first === 114 || first === 82) && len >= 10 && value.charCodeAt(len - 1) === CH_RPAREN && value.indexOf('(', 5) === -1 && value.indexOf(')', 5) === len - 1) {
      const lowerPrefix = value.slice(0, 5).toLowerCase();
      if (lowerPrefix === 'rgba(' || lowerPrefix.startsWith('rgb(')) {
        return transformColorString(value, role, target);
      }
    }
    if ((first === 118 || first === 86) && len >= 7 && value.charCodeAt(len - 1) === CH_RPAREN && value.slice(0, 4).toLowerCase() === 'var(' && findMatchingParen(value, 3) === len - 1) {
      return rewriteVarFunction(value.slice(4, len - 1), role, target);
    }
    const useCache = len <= 160;
    const cacheKey = useCache ? `${target}|${role}|${value}` : '';
    if (useCache) {
      const cached = REWRITE_VAL_CACHE.get(cacheKey);
      if (cached !== undefined) return cached;
    }

    let out = '';
    let lastCopied = 0;
    let i = 0;
    while (i < len) {
      const code = value.charCodeAt(i);
      const prevIsIdent = i > 0 && isIdentCharCode(value.charCodeAt(i - 1));
      if (code === CH_HASH && !prevIsIdent) {
        HEX_STICKY_RE.lastIndex = i;
        const match = HEX_STICKY_RE.exec(value);
        if (match) {
          const token = match[0];
          const replaced = transformColorString(token, role, target);
          if (replaced !== token) {
            out += value.slice(lastCopied, i) + replaced;
            lastCopied = i + token.length;
          }
          i += token.length;
          continue;
        }
      }
      if (!isAsciiAlpha(code) || prevIsIdent) {
        i++;
        continue;
      }
      IDENT_STICKY_RE.lastIndex = i;
      const match = IDENT_STICKY_RE.exec(value);
      if (!match) {
        i++;
        continue;
      }
      const word = match[0];
      const lower = word.toLowerCase();
      const afterIndex = i + word.length;
      if (afterIndex < len && value.charCodeAt(afterIndex) === CH_LPAREN) {
        const closeIndex = findMatchingParen(value, afterIndex);
        if (closeIndex !== -1) {
          if (lower !== 'url') {
            const replaced = rewriteFunctionCall(word, lower, value.slice(afterIndex + 1, closeIndex), role, target);
            if (replaced !== null && replaced !== value.slice(i, closeIndex + 1)) {
              out += value.slice(lastCopied, i) + replaced;
              lastCopied = closeIndex + 1;
            }
          }
          i = closeIndex + 1;
          continue;
        }
      } else if (
        lower !== 'transparent' &&
        Object.prototype.hasOwnProperty.call(NAMED_COLORS, lower) &&
        (i === 0 || value.charCodeAt(i - 1) !== CH_DOT)
      ) {
        const replaced = transformColorString(lower, role, target);
        if (replaced !== word) {
          out += value.slice(lastCopied, i) + replaced;
          lastCopied = afterIndex;
        }
      }
      i = afterIndex;
    }
    const result = lastCopied === 0 ? value : out + value.slice(lastCopied);
    return useCache ? REWRITE_VAL_CACHE.set(cacheKey, result) : result;
  }

  const NON_COLOR_VAR_FN_RE = /^(?:calc|clamp|min|max|translate(?:[xyz]|3d)?|rotate(?:[xyz]|3d)?|scale(?:[xyz]|3d)?|skew[xy]?|matrix(?:3d)?|perspective|cubic-bezier|steps|url|counter|counters|attr|env)\(/i;
  const COLOR_LITERAL_HINT_RE = /#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(/i;
  const NON_COLOR_UNIT_RE = /(?:px|rem|em|vh|vw|vmin|vmax|ms|fr)\b/i;

  function isPureNonColorFunctionValue(trimmed) {
    let i = 0;
    const len = trimmed.length;
    let sawFn = false;
    while (i < len) {
      while (i < len && (trimmed.charCodeAt(i) === CH_SPACE || trimmed.charCodeAt(i) === CH_TAB || trimmed.charCodeAt(i) === 10 || trimmed.charCodeAt(i) === 13)) i++;
      if (i >= len) break;
      const slice = trimmed.slice(i);
      const match = slice.match(NON_COLOR_VAR_FN_RE);
      if (!match) return false;
      const openIdx = i + match[0].length - 1;
      const closeIdx = findMatchingParen(trimmed, openIdx);
      if (closeIdx === -1) return false;
      sawFn = true;
      i = closeIdx + 1;
    }
    return sawFn;
  }

  function parseBareColorTriple(raw) {
    const trimmed = raw.trim();
    const hslMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)(?:deg|rad|grad|turn)?[\s,]+(\d+(?:\.\d+)?)%[\s,]+(\d+(?:\.\d+)?)%$/i);
    if (hslMatch) return parseColorCached(`hsl(${trimmed})`);
    const rgbMatch = trimmed.match(/^(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)$/);
    if (rgbMatch) {
      const nums = rgbMatch.slice(1).map(Number);
      if (nums.every((n) => n >= 0 && n <= 255)) return [nums[0], nums[1], nums[2], 1];
    }
    return null;
  }

  function tryParseCustomColor(trimmed) {
    const len = trimmed.length;
    if (len === 0) return null;
    const first = trimmed.charCodeAt(0);
    if (first === CH_HASH || isAsciiAlpha(first)) {
      const parsed = parseColorCached(trimmed);
      if (parsed) return parsed;
    }
    if (((first >= CH_0 && first <= CH_9) || first === CH_DASH) && !NON_COLOR_UNIT_RE.test(trimmed)) {
      if (trimmed.indexOf(' ') !== -1 || trimmed.indexOf(',') !== -1) {
        return parseBareColorTriple(trimmed);
      }
    }
    return null;
  }

  function rewriteCustomProperty(name, rawValue, priority, target) {
    if (!name.startsWith('--') || name.startsWith('--11ze-')) return EMPTY_ARRAY;
    const trimmed = rawValue.trim();
    if (!trimmed) return EMPTY_ARRAY;
    const parsedDirect = tryParseCustomColor(trimmed);
    if (parsedDirect) {
      const suffix = priority ? ` !${priority}` : '';
      return [
        `--11ze-bg${name}: ${formatRgba(transformColor(parsedDirect, parsedDirect[3], 'bg', target))}${suffix}`,
        `--11ze-fg${name}: ${formatRgba(transformColor(parsedDirect, parsedDirect[3], 'fg', target))}${suffix}`,
        `--11ze-bd${name}: ${formatRgba(transformColor(parsedDirect, parsedDirect[3], 'bd', target))}${suffix}`,
      ];
    }
    const hasVar = trimmed.includes('var(');
    if (!hasVar && trimmed.indexOf('#') === -1 && trimmed.indexOf('(') === -1) return EMPTY_ARRAY;
    if (isPureNonColorFunctionValue(trimmed) && !COLOR_LITERAL_HINT_RE.test(trimmed)) return EMPTY_ARRAY;
    const suffix = priority ? ` !${priority}` : '';
    const results = [];
    for (const role of ['bg', 'fg', 'bd']) {
      const mapped = rewriteValueColors(trimmed, role, target);
      if (mapped !== trimmed) results.push(`${VAR_PREFIX[role]}${name}: ${mapped}${suffix}`);
    }
    return results.length > 0 ? results : EMPTY_ARRAY;
  }

  function extractStaticBgFromValue(bgColor, bg) {
    if (bgColor && !bgColor.includes('var(')) {
      const parsed = parseColorCached(bgColor);
      if (parsed && parsed[3] >= 0.75) return parsed;
    }
    if (bg && !bg.includes('var(') && !bg.includes('gradient(') && !bg.includes('url(')) {
      for (const token of bg.trim().split(/\s+/)) {
        const parsed = parseColorCached(token);
        if (parsed && parsed[3] >= 0.75) return parsed;
      }
    }
    return null;
  }

  function resolveKeptStaticBg(bgColorVal, bgVal, target) {
    if (!bgColorVal && !bgVal) return null;
    const staticBg = extractStaticBgFromValue(bgColorVal, bgVal);
    if (!staticBg) return null;
    const transformedBg = transformColor(staticBg, staticBg[3], 'bg', target);
    const unchanged = transformedBg[0] === staticBg[0] && transformedBg[1] === staticBg[1] && transformedBg[2] === staticBg[2];
    return unchanged ? staticBg : null;
  }

  const SHADOW_LENGTH_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:px|em|rem|ex|ch|vw|vh|vmin|vmax|cm|mm|in|pt|pc|%)?$|^0$/i;

  function classifySharpShadowColorRole(parsed, target) {
    if (!parsed || parsed[3] < 0.95) return 'bd';
    const { L } = rgbToOklchCached(parsed[0], parsed[1], parsed[2]);
    if (target === 'dark' ? L >= 0.94 : L <= 0.22) return 'bg';
    return 'bd';
  }

  function rewriteBoxShadowLayer(layer, target) {
    const tokens = splitTopLevelWhitespace(layer);
    let lengthCount = 0;
    let blurToken = '';
    const isLength = new Array(tokens.length);
    for (let i = 0; i < tokens.length; i++) {
      const lenTok = SHADOW_LENGTH_RE.test(tokens[i]);
      isLength[i] = lenTok;
      if (lenTok) {
        if (lengthCount === 2) blurToken = tokens[i];
        lengthCount++;
      }
    }
    const sharp = lengthCount === 2 || (lengthCount > 2 && Math.abs(Number.parseFloat(blurToken)) <= 0.5);
    if (!sharp) return rewriteValueColors(layer, 'shadow', target);

    let changed = false;
    for (let i = 0; i < tokens.length; i++) {
      if (isLength[i]) continue;
      const token = tokens[i];
      if (token.toLowerCase() === 'inset') continue;
      const parsed = parseColorCached(token);
      if (parsed) {
        const role = classifySharpShadowColorRole(parsed, target);
        const replaced = formatRgba(transformColor(parsed, parsed[3], role, target));
        if (replaced !== token) {
          tokens[i] = replaced;
          changed = true;
        }
        continue;
      }
      const rewritten = rewriteValueColors(token, 'bd', target);
      if (rewritten !== token) {
        tokens[i] = rewritten;
        changed = true;
      }
    }
    return changed ? tokens.join(' ') : layer;
  }

  function rewriteBoxShadowValue(value, target) {
    if (!value || value.trim().toLowerCase() === 'none') return value;
    const useCache = value.length <= 240;
    const cacheKey = useCache ? `${target}|${value}` : '';
    if (useCache) {
      const hit = REWRITE_SHADOW_CACHE.get(cacheKey);
      if (hit !== undefined) return hit;
    }
    const layers = splitTopLevelCommas(value);
    let changed = false;
    for (let i = 0; i < layers.length; i++) {
      const rewritten = rewriteBoxShadowLayer(layers[i], target);
      if (rewritten !== layers[i]) {
        layers[i] = rewritten;
        changed = true;
      }
    }
    const result = changed ? layers.join(', ') : value;
    return useCache ? REWRITE_SHADOW_CACHE.set(cacheKey, result) : result;
  }

  function extractStaticColorToken(rawValue) {
    if (!rawValue || rawValue.includes('var(')) return null;
    const direct = parseColorCached(rawValue);
    if (direct) return direct;
    const tokens = splitTopLevelWhitespace(rawValue.trim());
    for (let i = 0; i < tokens.length; i++) {
      const parsed = parseColorCached(tokens[i]);
      if (parsed) return parsed;
    }
    return null;
  }

  function hasReadableBorderOnKeptBg(rawValue, keptStaticBg) {
    const parsedBd = extractStaticColorToken(rawValue);
    return Boolean(parsedBd && parsedBd[3] >= 0.5 && Math.abs(apcaContrast(parsedBd, keptStaticBg)) >= 25);
  }

  function hasReadableContrastOnKeptBg(rawValue, keptStaticBg) {
    const parsedFg = parseColorCached(rawValue);
    return Boolean(parsedFg && parsedFg[3] >= 0.5 && Math.abs(apcaContrast(parsedFg, keptStaticBg)) >= 55);
  }

  function hasEntryProp(entries, prop) {
    if (!entries) return false;
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].prop === prop) return true;
    }
    return false;
  }

  function rewriteColorSchemeValue(rawValue, target) {
    const re = target === 'dark' ? COLOR_SCHEME_LIGHT_RE : COLOR_SCHEME_DARK_RE;
    return re.test(rawValue) ? target : rawValue;
  }

  function isBackgroundClipText(style, rawBgValue) {
    const clip = style.getPropertyValue('background-clip') || style.getPropertyValue('-webkit-background-clip');
    if (clip && /\btext\b/i.test(clip)) return true;
    return Boolean(rawBgValue && /(?:^|[\s/])text(?=$|[\s,])/i.test(rawBgValue));
  }

  function resolveEffectivePropRole(prop, hasClipTextBg, isThumbSelector) {
    const role = getPropertyRole(prop);
    if (!role) return null;
    if (hasClipTextBg && (prop === 'background' || prop === 'background-image')) return 'fg';
    if (isThumbSelector && (prop === 'background' || prop === 'background-color')) return 'fg';
    return role;
  }

  function rewriteStyleDeclarations(style, target, selectorText) {
    const length = style.length ?? 0;
    if (length === 0) return EMPTY_ARRAY;
    if (length === 1) {
      const prop = style[0];
      if (!prop) return EMPTY_ARRAY;
      const isCustom = prop.charCodeAt(0) === CH_DASH && prop.charCodeAt(1) === CH_DASH;
      if (!isCustom && !RELEVANT_PROPS.has(prop)) return EMPTY_ARRAY;
      if (!isCustom && prop === 'color-scheme') {
        const rawValue = style.getPropertyValue(prop);
        if (!rawValue) return EMPTY_ARRAY;
        const rewritten = rewriteColorSchemeValue(rawValue, target);
        if (rewritten === rawValue) return EMPTY_ARRAY;
        const priority = style.getPropertyPriority(prop);
        return [`${prop}: ${rewritten}${priority ? ` !${priority}` : ''}`];
      }
      if (!isCustom && prop !== 'scrollbar-color' && prop !== 'background' && prop !== 'background-color') {
        const rawValue = style.getPropertyValue(prop);
        if (rawValue) {
          const role = getPropertyRole(prop);
          if (!role) return EMPTY_ARRAY;
          const rewritten = prop === 'box-shadow'
            ? rewriteBoxShadowValue(rawValue, target)
            : rewriteValueColors(rawValue, role, target);
          if (rewritten === rawValue) return EMPTY_ARRAY;
          const priority = style.getPropertyPriority(prop);
          return [`${prop}: ${rewritten}${priority ? ` !${priority}` : ''}`];
        }
      }
    }
    let entries = null;
    let pendingShorthands = null;
    let bgColorVal = '';
    let bgVal = '';
    let bgImageVal = '';

    for (let i = 0; i < length; i++) {
      const prop = style[i];
      if (!prop) continue;
      const isCustom = prop.charCodeAt(0) === CH_DASH && prop.charCodeAt(1) === CH_DASH;
      if (!isCustom && !RELEVANT_PROPS.has(prop)) continue;
      const rawValue = style.getPropertyValue(prop);
      if (!rawValue) {
        const shorthands = PENDING_SHORTHAND_MAP.get(prop);
        if (shorthands) {
          if (!pendingShorthands) pendingShorthands = new Set();
          for (const sh of shorthands) pendingShorthands.add(sh);
        }
        continue;
      }
      if (prop === 'background-color') bgColorVal = rawValue;
      else if (prop === 'background') bgVal = rawValue;
      else if (prop === 'background-image') bgImageVal = rawValue;
      if (!entries) entries = [];
      entries.push({ prop, rawValue, isCustom });
    }

    if (!entries && !pendingShorthands) return EMPTY_ARRAY;

    const output = [];
    const hasBgEntry = bgColorVal !== '' || bgVal !== '';
    const hasClipTextBg = (bgVal !== '' || bgImageVal !== '') ? isBackgroundClipText(style, bgVal) : false;
    const isThumbSelector = hasBgEntry && !hasClipTextBg ? SCROLLBAR_THUMB_SELECTOR.test(selectorText) : false;
    const keptStaticBg = hasBgEntry && !isThumbSelector && !hasClipTextBg ? resolveKeptStaticBg(bgColorVal, bgVal, target) : null;

    if (entries) {
      for (let i = 0; i < entries.length; i++) {
        const { prop, rawValue, isCustom } = entries[i];
        if (isCustom) {
          if (!prop.startsWith('--11ze-')) {
            const customOut = rewriteCustomProperty(prop, rawValue, style.getPropertyPriority(prop), target);
            for (let j = 0; j < customOut.length; j++) output.push(customOut[j]);
          }
          continue;
        }
        if (prop === 'color-scheme') {
          const rewritten = rewriteColorSchemeValue(rawValue, target);
          if (rewritten !== rawValue) {
            const priority = style.getPropertyPriority(prop);
            output.push(`${prop}: ${rewritten}${priority ? ` !${priority}` : ''}`);
          }
          continue;
        }
        if (prop === 'scrollbar-color') {
          const rewritten = rewriteScrollbarColorValue(rawValue, target);
          if (rewritten !== rawValue) {
            const priority = style.getPropertyPriority(prop);
            output.push(`${prop}: ${rewritten}${priority ? ` !${priority}` : ''}`);
          }
          continue;
        }
        const role = resolveEffectivePropRole(prop, hasClipTextBg, isThumbSelector);
        if (!role) continue;

        if (keptStaticBg && role === 'fg' && hasReadableContrastOnKeptBg(rawValue, keptStaticBg)) {
          const priority = style.getPropertyPriority(prop);
          output.push(`${prop}: ${rawValue}${priority ? ` !${priority}` : ''}`);
          continue;
        }
        if (keptStaticBg && role === 'bd' && hasReadableBorderOnKeptBg(rawValue, keptStaticBg)) {
          const priority = style.getPropertyPriority(prop);
          output.push(`${prop}: ${rawValue}${priority ? ` !${priority}` : ''}`);
          continue;
        }
        const rewritten = prop === 'box-shadow'
          ? rewriteBoxShadowValue(rawValue, target)
          : rewriteValueColors(rawValue, role, target);
        if (rewritten !== rawValue || (keptStaticBg && (prop === 'background' || prop === 'background-color'))) {
          const priority = style.getPropertyPriority(prop);
          output.push(`${prop}: ${rewritten}${priority ? ` !${priority}` : ''}`);
        }
      }
    }

    if (pendingShorthands) {
      for (const shorthand of pendingShorthands) {
        if (hasEntryProp(entries, shorthand)) continue;
        const rawValue = style.getPropertyValue(shorthand);
        if (!rawValue || !rawValue.includes('var(')) continue;
        const clipText = shorthand === 'background' && (hasClipTextBg || isBackgroundClipText(style, rawValue));
        const isThumb = shorthand === 'background' && !clipText && SCROLLBAR_THUMB_SELECTOR.test(selectorText);
        const role = resolveEffectivePropRole(shorthand, clipText, isThumb);
        if (!role) continue;
        const rewritten = rewriteValueColors(rawValue, role, target);
        if (rewritten !== rawValue) {
          const priority = style.getPropertyPriority(shorthand);
          output.push(`${shorthand}: ${rewritten}${priority ? ` !${priority}` : ''}`);
        }
      }
    }
    return output.length > 0 ? output : EMPTY_ARRAY;
  }

  function hasRelevantDeclaration(style) {
    const length = style.length ?? 0;
    for (let i = 0; i < length; i++) {
      const prop = style[i];
      if (!prop) continue;
      if ((prop.charCodeAt(0) === CH_DASH && prop.charCodeAt(1) === CH_DASH) || RELEVANT_PROPS.has(prop)) {
        return true;
      }
    }
    return false;
  }

  function formatStyleRule(rule, target, onCorsImport) {
    const style = rule.style;
    if (!style) return '';
    const hasNested = Boolean(rule.cssRules?.length);
    if (!hasNested && !hasRelevantDeclaration(style)) return '';
    const selectorText = rule.selectorText;
    if (!selectorText || isVideoOverlaySelectorText(selectorText)) return '';
    const decls = rewriteStyleDeclarations(style, target, selectorText);
    const nested = hasNested ? rewriteStyleSheetRules(rule.cssRules, target, onCorsImport) : '';
    if (!decls.length && !nested) return '';
    let body = '';
    for (let i = 0; i < decls.length; i++) {
      body += (i === 0 ? '  ' : '\n  ') + decls[i] + ';';
    }
    if (nested) body += (body ? '\n' : '') + nested;
    return `${selectorText} {\n${body}\n}`;
  }

  function rewriteStyleSheetRules(cssRules, target, onCorsImport) {
    const chunks = [];
    if (!cssRules) return '';
    for (let i = 0; i < cssRules.length; i++) {
      const rule = cssRules[i];
      if (!rule) continue;
      const type = rule.type;
      if (type === CSS_RULE_STYLE) {
        const formatted = formatStyleRule(rule, target, onCorsImport);
        if (formatted) chunks.push(formatted);
        continue;
      }
      if (type === CSS_RULE_IMPORT || rule.constructor?.name === 'CSSImportRule') {
        let importedRules = null;
        try {
          importedRules = rule.styleSheet?.cssRules ?? null;
        } catch {
          const href = rule.styleSheet?.href || rule.href;
          if (href && onCorsImport) onCorsImport(href);
          continue;
        }
        const inner = rewriteStyleSheetRules(importedRules, target, onCorsImport);
        if (!inner) continue;
        const mediaText = rule.media?.mediaText?.trim();
        chunks.push(mediaText && mediaText !== 'all' ? `@media ${mediaText} {\n${inner}\n}` : inner);
        continue;
      }
      if (type === CSS_RULE_MEDIA || rule.constructor?.name === 'CSSMediaRule') {
        const cond = rule.conditionText || rule.media?.mediaText;
        const inner = rewriteStyleSheetRules(rule.cssRules, target, onCorsImport);
        if (cond && inner) chunks.push(`@media ${cond} {\n${inner}\n}`);
        continue;
      }
      if (type === CSS_RULE_SUPPORTS || rule.constructor?.name === 'CSSSupportsRule') {
        const inner = rewriteStyleSheetRules(rule.cssRules, target, onCorsImport);
        if (rule.conditionText && inner) chunks.push(`@supports ${rule.conditionText} {\n${inner}\n}`);
        continue;
      }
      if (type === CSS_RULE_LAYER || (rule.name !== undefined && !rule.selectorText && rule.cssRules)) {
        const inner = rewriteStyleSheetRules(rule.cssRules, target, onCorsImport);
        if (inner) chunks.push(`@layer ${rule.name ? `${rule.name} ` : ''}{\n${inner}\n}`);
        continue;
      }
      if (type === CSS_RULE_CONTAINER || rule.constructor?.name === 'CSSContainerRule') {
        const header = `${rule.containerName ? `${rule.containerName} ` : ''}${rule.containerQuery || rule.conditionText || ''}`.trim();
        const inner = rewriteStyleSheetRules(rule.cssRules, target, onCorsImport);
        if (header && inner) chunks.push(`@container ${header} {\n${inner}\n}`);
        continue;
      }
      if (rule.constructor?.name === 'CSSScopeRule' || (rule.start !== undefined && !rule.selectorText && rule.cssRules)) {
        const inner = rewriteStyleSheetRules(rule.cssRules, target, onCorsImport);
        if (inner) {
          const startPart = rule.start ? ` (${rule.start})` : '';
          const endPart = rule.end ? ` to (${rule.end})` : '';
          chunks.push(`@scope${startPart}${endPart} {\n${inner}\n}`);
        }
        continue;
      }
      const formatted = formatStyleRule(rule, target, onCorsImport);
      if (formatted) chunks.push(formatted);
    }
    return chunks.join('\n');
  }

  function buildBaseCss(target, isSubframe) {
    const profile = TARGET_PROFILES[target] ?? TARGET_PROFILES.dark;
    const backdropDecl = target === 'dark'
      ? 'filter: brightness(0.13) !important;'
      : 'opacity: 0.08 !important;';
    const bgRule = isSubframe ? '' : `\n        background-color: ${profile.pageBg};`;
    const focusRule = isSubframe ? '' : `

      [id='${TOGGLE_BUTTON_ID}']:focus-visible {
        outline: 2px solid ${target === 'dark' ? '#e4e4e7' : '#18181b'};
        outline-offset: -2px;
      }`;
    return `
      html {
        color-scheme: ${target} !important;${bgRule}
        color: ${profile.pageFg};
      }

      ::selection {
        background-color: ${profile.selectionBg} !important;
        color: ${profile.selectionFg} !important;
      }

      [data-11ze-monochrome-invert] {
        filter: invert(1) brightness(0.92) !important;
      }

      [${BACKDROP_DIM_ATTR}] {
        ${backdropDecl}
      }${focusRule}
    `;
  }

  function readStorage(storage, key) {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(storage, key, value) {
    try {
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function readState(storage) {
    return readStorage(storage, STORAGE_KEY) === 'true';
  }

  function writeState(storage, enabled) {
    return writeStorage(storage, STORAGE_KEY, enabled.toString());
  }

  function compositeLuminance(elements) {
    let luminance = 1;
    let hasOpaque = false;
    for (const element of elements) {
      if (!element) continue;
      let parsed;
      try {
        parsed = parseColorCached(getComputedStyle(element).backgroundColor);
      } catch {
        parsed = null;
      }
      if (!parsed || parsed[3] <= 0.01) continue;
      const lum = relativeLuminance(parsed[0], parsed[1], parsed[2]);
      luminance = lum * parsed[3] + luminance * (1 - parsed[3]);
      if (parsed[3] >= 0.8) hasOpaque = true;
    }
    return { luminance, hasOpaque };
  }

  function detectTargetInfo() {
    const base = compositeLuminance([document.documentElement, document.body]);
    if (base.hasOpaque) return { target: base.luminance > 0.45 ? 'dark' : 'light', hasOpaque: true };
    if (document.body) {
      const container = document.body.querySelector('main, #app, #root');
      if (container) {
        const inner = compositeLuminance([container]);
        if (inner.hasOpaque) return { target: inner.luminance > 0.45 ? 'dark' : 'light', hasOpaque: true };
      }
    }
    return { target: 'dark', hasOpaque: false };
  }

  function detectTargetMode() {
    return detectTargetInfo().target;
  }

  const ICON_MOON_PATH =
    'M12 22c5.523 0 10-4.477 10-10c0-.463-.694-.54-.933-.143a6.5 6.5 0 1 1-8.924-8.924C12.54 2.693 12.463 2 12 2C6.477 2 2 6.477 2 12s4.477 10 10 10';

  const BADGE_THEMES = {
    light: {
      normal: { backgroundColor: '#f3f4f6', borderColor: '#d8dce3', color: '#27272a' },
      active: { backgroundColor: '#18181b', borderColor: '#18181b', color: '#ffffff' },
    },
    dark: {
      normal: { backgroundColor: '#1e2026', borderColor: '#323640', color: '#d4d4d8' },
      active: { backgroundColor: '#e4e4e7', borderColor: '#e4e4e7', color: '#18181b' },
    },
  };

  const STYLES = {
    container: {
      position: 'fixed',
      top: '0',
      right: '0',
      width: '32px',
      height: '32px',
      zIndex: '2147483647',
      pointerEvents: 'none',
      margin: '0',
      padding: '0',
      boxSizing: 'border-box',
    },
    button: {
      position: 'absolute',
      top: '0',
      right: '0',
      zIndex: '2',
      display: 'block',
      width: '32px',
      height: '32px',
      minWidth: '0',
      minHeight: '0',
      padding: '0',
      margin: '0',
      borderStyle: 'solid',
      borderTopWidth: '0',
      borderRightWidth: '0',
      borderBottomWidth: '1px',
      borderLeftWidth: '1px',
      borderRadius: '0 0 0 100%',
      outline: 'none',
      appearance: 'none',
      boxSizing: 'border-box',
      boxShadow: 'none',
      backgroundImage: 'none',
      cursor: 'pointer',
      opacity: '0',
      visibility: 'hidden',
      pointerEvents: 'none',
      transition: 'opacity 0.14s ease',
    },
    hotspot: {
      position: 'absolute',
      top: '0',
      right: '0',
      zIndex: '1',
      width: '32px',
      height: '32px',
      margin: '0',
      padding: '0',
      border: 'none',
      borderRadius: '0 0 0 100%',
      background: 'transparent',
      pointerEvents: 'auto',
      cursor: 'pointer',
    },
    icon: {
      position: 'absolute',
      top: '5px',
      right: '5px',
      width: '13px',
      height: '13px',
      display: 'block',
      border: 'none',
      outline: 'none',
      padding: '0',
      margin: '0',
      background: 'none',
      transition: 'none',
      pointerEvents: 'none',
    },
  };

  function setStyles(el, styles) {
    Object.assign(el.style, styles);
  }

  function setHover(el, applyHover) {
    el.addEventListener('mouseenter', function () {
      applyHover(true);
    });
    el.addEventListener('mouseleave', function () {
      applyHover(false);
    });
  }

  function createEl(tag, styles, props) {
    const el = document.createElement(tag);
    setStyles(el, styles);
    Object.assign(el, props);
    return el;
  }

  function isSubframeWindow() {
    if (window.__COLOR_MODE_SWITCH_STANDALONE__) return false;
    try {
      const topWin = window.top;
      return Boolean(topWin && topWin !== window);
    } catch {
      return true;
    }
  }

  const IS_SUBFRAME = isSubframeWindow();

  const state = {
    enabled: IS_SUBFRAME ? false : readState(localStorage),
    target: 'dark',
    frameSynced: false,
    sessionId: 0,
    styleEpoch: 0,
    suppressObserver: false,
    transitionFreezeDepth: 0,
    transitionFreezeNodes: [],
    baseStyle: null,
    toggleContainer: null,
    toggleButton: null,
    toggleHotspot: null,
    toggleRevealed: false,
    toggleHovered: false,
    docObserver: null,
    updateFrameId: null,
    loadRecheckBound: false,
    pending: {
      sheets: false,
      fullDom: false,
      prune: false,
      domRoots: new Set(),
      shallowNodes: new Set(),
    },
    chunkQueue: null,
    lazy: { observer: null, deferred: new Set() },
    canvas: { el: null, ctx: null },
    prune: { lastTime: 0, removedCount: 0 },
    sheets: {
      mirrors: new Map(),
      processed: new WeakMap(),
      rewrittenCache: new WeakMap(),
      adoptedCached: new Set(),
      observedStyles: new WeakSet(),
      shadows: new Map(),
    },
    cors: {
      cssCache: new Map(),
      rewrittenCache: new Map(),
      failedUrls: new Set(),
      inFlight: new Map(),
    },
    dom: {
      inlineBackups: new Map(),
      lastInlineColorSig: new WeakMap(),
      svgCache: new WeakMap(),
      monoImgCache: new Map(),
      svgUrlCache: new Map(),
      svgUrlPending: new Map(),
      bgRasterPending: new Map(),
      patchedMono: new Set(),
      patchedBackdrop: new Set(),
      patchedFallback: new Set(),
      videoOverlayCache: new WeakMap(),
    },
  };

  const DOC_ROOT_CTX = { root: document, mirrorMap: state.sheets.mirrors };

  function discardObserverRecords() {
    state.docObserver?.takeRecords?.();
    for (const shadowState of state.sheets.shadows.values()) {
      shadowState.observer?.takeRecords?.();
    }
  }

  function withObserverSuppressed(fn) {
    state.suppressObserver = true;
    try {
      return fn();
    } finally {
      discardObserverRecords();
      state.suppressObserver = false;
    }
  }

  function mountTransitionFreeze(root) {
    const host = root === document ? (document.head || document.documentElement) : root;
    if (!host) return;
    const styleEl = document.createElement('style');
    styleEl.setAttribute(FREEZE_ATTR, '');
    styleEl.textContent = TRANSITION_FREEZE_CSS;
    withObserverSuppressed(() => {
      host.appendChild(styleEl);
    });
    state.transitionFreezeNodes.push({ root, styleEl });
  }

  function withTransitionsFrozen(fn) {
    if (state.transitionFreezeDepth === 0) {
      mountTransitionFreeze(document);
      for (const shadowRoot of state.sheets.shadows.keys()) {
        mountTransitionFreeze(shadowRoot);
      }
    }
    state.transitionFreezeDepth++;
    try {
      return fn();
    } finally {
      state.transitionFreezeDepth--;
      if (state.transitionFreezeDepth === 0) {
        const nodes = state.transitionFreezeNodes;
        state.transitionFreezeNodes = [];
        for (let i = 0; i < nodes.length; i++) {
          const probe = nodes[i].root === document ? document.documentElement : nodes[i].root.host;
          if (probe) void getComputedStyle(probe).color;
        }
        withObserverSuppressed(() => {
          for (let i = 0; i < nodes.length; i++) {
            nodes[i].styleEl.remove();
          }
        });
      }
    }
  }

  function hasAncestor(element, predicate) {
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (predicate(node)) return true;
    }
    return false;
  }

  function findOutermostSvg(node, invalidateCache) {
    let outermost = null;
    for (let cur = node; cur; cur = cur.parentElement) {
      if (cur.tagName?.toUpperCase() === 'SVG') {
        if (invalidateCache) state.dom.svgCache.delete(cur);
        outermost = cur;
      }
    }
    return outermost;
  }

  function isInsideToggleContainer(element) {
    return element?.id === TOGGLE_CONTAINER_ID || Boolean(element && hasAncestor(element, (node) => node.id === TOGGLE_CONTAINER_ID));
  }

  function getDomParent(node) {
    return node.parentElement || node.parentNode?.host || null;
  }

  function isVideoOverlayNode(element) {
    if (!element) return false;
    if (typeof element.className !== 'string' || !element.className) return false;
    const cls = element.className;
    if (state.dom.videoOverlayCache.get(element) === cls) return true;
    if (!VIDEO_OVERLAY_HINT_RE.test(cls)) return false;
    const hit = Boolean(element.matches?.(VIDEO_OVERLAY_SELECTOR));
    if (hit) state.dom.videoOverlayCache.set(element, cls);
    return hit;
  }

  function isInsideVideoOverlay(element) {
    for (let node = element; node; node = node.parentElement) {
      if (isVideoOverlayNode(node)) return true;
    }
    return false;
  }

  function classifyAncestry(node, invalidateSvgCache) {
    let outerSvg = null;
    let deferred = false;
    const hasDeferred = state.lazy.deferred.size > 0;
    for (let cur = node; cur; cur = getDomParent(cur)) {
      if (cur.id === TOGGLE_CONTAINER_ID || isVideoOverlayNode(cur)) {
        return { ignored: true, deferred: false, outerSvg: null };
      }
      if (hasDeferred && state.lazy.deferred.has(cur)) deferred = true;
      if (cur.tagName?.toUpperCase() === 'SVG') {
        if (invalidateSvgCache) state.dom.svgCache.delete(cur);
        outerSvg = cur;
      }
    }
    return { ignored: false, deferred, outerSvg };
  }

  const NON_VISUAL_SKIP_TAGS = new Set([...SKIP_TAGS, 'VIDEO', 'IFRAME', 'CANVAS']);

  function isOwnStyleNode(node) {
    return node === state.baseStyle || Boolean(node?.hasAttribute?.(MIRROR_ATTR) || node?.hasAttribute?.(FREEZE_ATTR));
  }

  function isStylesheetLink(node) {
    if (!node || node.tagName?.toUpperCase() !== 'LINK') return false;
    const rel = String(node.rel || node.getAttribute?.('rel') || '').trim().toLowerCase();
    return rel === '' || rel.split(/\s+/).includes('stylesheet');
  }

  function isNeutralColorValue(value) {
    if (!value) return { neutral: true, lum: null };
    const text = String(value).trim().toLowerCase().replace(/\s*!important\s*$/, '');
    if (text === 'none' || text === 'transparent' || text === 'inherit') return { neutral: true, lum: null };
    if (text === 'currentcolor') return { neutral: true, lum: 0 };
    const parsed = parseColorCached(text);
    if (!parsed) return { neutral: NEUTRAL_COLOR_KEYWORDS.has(text), lum: null };
    if (parsed[3] <= 0.01) return { neutral: true, lum: null };
    const maxC = Math.max(parsed[0], parsed[1], parsed[2]);
    const minC = Math.min(parsed[0], parsed[1], parsed[2]);
    if (maxC - minC > 12) return { neutral: false, lum: null };
    return { neutral: true, lum: relativeLuminance(parsed[0], parsed[1], parsed[2]) };
  }

  const SVG_SHAPE_TAGS = new Set(['PATH', 'RECT', 'CIRCLE', 'ELLIPSE', 'LINE', 'POLYLINE', 'POLYGON', 'TEXT']);
  const SVG_DISQUALIFY_TAGS = new Set(['IMAGE', 'FOREIGNOBJECT']);

  function resolveUseTarget(useEl) {
    const rawHref = useEl.getAttribute?.('href') || useEl.getAttribute?.('xlink:href') || '';
    const href = String(rawHref).trim();
    if (!href.startsWith('#') || href.length <= 1) return null;
    const id = href.slice(1);
    const root = useEl.getRootNode?.();
    return root?.getElementById?.(id) ?? document.getElementById?.(id) ?? null;
  }

  function getExplicitSvgPaint(shape, prop, stopAt) {
    for (let cur = shape; cur; cur = cur === stopAt ? null : cur.parentElement) {
      const inlineVal = cur.style?.getPropertyValue?.(prop);
      if (inlineVal) return inlineVal;
      const attrVal = cur.getAttribute?.(prop);
      if (attrVal) return attrVal;
    }
    return '';
  }

  function resolveSvgShapePaint(shape, prop, inheritFrom, stopAt, svg) {
    if (!inheritFrom) return getComputedStyle(shape)[prop];
    const explicit = getExplicitSvgPaint(shape, prop, stopAt);
    const lower = explicit.trim().toLowerCase();
    if (lower === 'currentcolor') {
      const useExplicitColor = getExplicitSvgPaint(inheritFrom, 'color', svg);
      if (useExplicitColor) return getComputedStyle(inheritFrom).color || useExplicitColor;
      return getComputedStyle(svg).color || getComputedStyle(inheritFrom).color;
    }
    if (explicit && lower !== 'inherit') return explicit;
    const useExplicit = getExplicitSvgPaint(inheritFrom, prop, svg);
    if (useExplicit) return useExplicit;
    const svgExplicit = getExplicitSvgPaint(svg, prop, svg);
    if (svgExplicit) return svgExplicit;
    return getComputedStyle(shape)[prop];
  }

  function analyzeSvgMonochrome(svg) {
    const cached = state.dom.svgCache.get(svg);
    if (cached !== undefined) return cached;
    const cacheResult = (monochrome, avgLum) => {
      const res = { monochrome, avgLum };
      state.dom.svgCache.set(svg, res);
      return res;
    };
    const targets = [];
    const visitedRefs = new Set();
    const stack = svg.children ? [...svg.children].map((node) => ({ node, inheritFrom: null, stopAt: null })) : [];
    for (let i = 0; i < stack.length; i++) {
      const { node, inheritFrom, stopAt } = stack[i];
      if (!node) continue;
      const upper = node.tagName?.toUpperCase();
      if (SVG_DISQUALIFY_TAGS.has(upper)) return cacheResult(false, 0);
      if (upper === 'USE') {
        const refTarget = resolveUseTarget(node);
        if (!refTarget) return cacheResult(false, 0);
        if (visitedRefs.has(refTarget)) continue;
        visitedRefs.add(refTarget);
        stack.push({ node: refTarget, inheritFrom: inheritFrom || node, stopAt: stopAt || refTarget });
        continue;
      }
      if (SVG_SHAPE_TAGS.has(upper)) targets.push({ node, inheritFrom, stopAt });
      if (!node.children?.length) continue;
      for (let j = 0; j < node.children.length; j++) {
        stack.push({ node: node.children[j], inheritFrom, stopAt });
      }
    }
    if (targets.length === 0) targets.push({ node: svg, inheritFrom: null, stopAt: null });

    let lumSum = 0;
    let lumCount = 0;
    let minLum = 1;
    let maxLum = 0;
    const accumulate = (raw) => {
      const res = isNeutralColorValue(raw);
      if (!res.neutral) return false;
      if (res.lum === null) return true;
      lumSum += res.lum;
      lumCount++;
      if (res.lum < minLum) minLum = res.lum;
      if (res.lum > maxLum) maxLum = res.lum;
      return true;
    };
    for (let i = 0; i < targets.length; i++) {
      const { node, inheritFrom, stopAt } = targets[i];
      if (!accumulate(resolveSvgShapePaint(node, 'fill', inheritFrom, stopAt, svg))) return cacheResult(false, 0);
      if (!accumulate(resolveSvgShapePaint(node, 'stroke', inheritFrom, stopAt, svg))) return cacheResult(false, 0);
    }
    if (lumCount > 0 && (maxLum - minLum) > 0.35) return cacheResult(false, 0);
    return cacheResult(true, lumCount ? lumSum / lumCount : 0);
  }

  function analyzeSvgTextMonochrome(svgText) {
    if (/<(?:image|foreignObject|linearGradient|radialGradient|pattern)\b|url\(#/i.test(svgText)) {
      return { monochrome: false, avgLum: 0 };
    }
    let lumSum = 0;
    let lumCount = 0;
    let minLum = 1;
    let maxLum = 0;
    const accumulate = (raw) => {
      const res = isNeutralColorValue(raw);
      if (!res.neutral) return false;
      if (res.lum !== null) {
        lumSum += res.lum;
        lumCount++;
        if (res.lum < minLum) minLum = res.lum;
        if (res.lum > maxLum) maxLum = res.lum;
      }
      return true;
    };
    for (const attrMatch of svgText.matchAll(/\b(?:fill|stroke|color|stop-color)\s*=\s*(['"])([^'"]*)\1/gi)) {
      if (!accumulate(attrMatch[2])) return { monochrome: false, avgLum: 0 };
    }
    for (const styleMatch of svgText.matchAll(/\b(?:fill|stroke|color|stop-color)\s*:\s*([^;}"']+)/gi)) {
      if (!accumulate(styleMatch[1])) return { monochrome: false, avgLum: 0 };
    }
    if (lumCount > 0 && (maxLum - minLum) > 0.35) {
      return { monochrome: false, avgLum: 0 };
    }
    return { monochrome: true, avgLum: lumCount ? lumSum / lumCount : 0 };
  }

  function analyzeSvgDataUriMonochrome(src) {
    const match = String(src).match(/^data:image\/svg\+xml\b([^,]*),(.*)$/is);
    if (!match) return { monochrome: false, avgLum: 0 };
    const isBase64 = /;base64\b/i.test(match[1]);
    let svgText;
    try {
      svgText = isBase64 ? atob(match[2].trim()) : decodeURIComponent(match[2]);
    } catch {
      return { monochrome: false, avgLum: 0 };
    }
    return analyzeSvgTextMonochrome(svgText);
  }

  function isRemoteSvgUrl(url) {
    return /^https?:\/\//i.test(url) && /\.svg(?:[?#]|$)/i.test(url);
  }

  function extractSingleBgImage(bgImage) {
    if (!bgImage || bgImage === 'none') return null;
    const trimmed = String(bgImage).trim();
    const match = trimmed.match(/^url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)$/i);
    if (!match) return null;
    const url = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!url) return null;
    if (/^data:image\/svg\+xml\b/i.test(url)) return { url, kind: 'svg-data' };
    if (/^data:image\/(?:png|webp|gif|avif|x-icon|vnd\.microsoft\.icon|bmp)\b/i.test(url)) {
      return { url, kind: 'raster-data' };
    }
    if (!/^https?:\/\//i.test(url)) return null;
    if (isRemoteSvgUrl(url)) return { url, kind: 'svg-url' };
    if (/\.(?:png|webp|gif|avif|ico|bmp)(?:[@?#]|$)/i.test(url)) return { url, kind: 'raster-url' };
    return null;
  }

  function parseExplicitPx(value) {
    const trimmed = String(value || '').trim();
    return /^\d+(?:\.\d+)?px$/.test(trimmed) ? Number.parseFloat(trimmed) : 0;
  }

  function resolveBgIconBox(element, cs) {
    const rect = element.getBoundingClientRect?.();
    if (rect && rect.width > 0 && rect.height > 0) {
      return { width: rect.width, height: rect.height };
    }
    const width = parseExplicitPx(cs.width);
    const height = parseExplicitPx(cs.height);
    if (width > 0 && height > 0) return { width, height };
    return null;
  }

  function planMonoRemovalIfPatched(element, attrWrites) {
    if (state.dom.patchedMono.has(element)) {
      attrWrites.push({ element, attr: MONO_INVERT_ATTR, value: null, kind: 'mono-remove' });
    }
  }

  function planMonochromeFlag(element, analysis, target, attrWrites, effectiveBg) {
    const iconTarget = effectiveBg ? (preferLightTextOnBg(effectiveBg) ? 'dark' : 'light') : target;
    const threshold = TARGET_PROFILES[iconTarget].monoInvertL;
    const shouldInvert = analysis.monochrome && (iconTarget === 'light' ? analysis.avgLum >= threshold : analysis.avgLum <= threshold);
    if (shouldInvert) {
      if (!state.dom.patchedMono.has(element)) {
        attrWrites.push({ element, attr: MONO_INVERT_ATTR, value: '', kind: 'mono-add' });
      }
      return;
    }
    planMonoRemovalIfPatched(element, attrWrites);
  }

  function planSvgUrlMonochrome(element, url, target, plan, effectiveBg) {
    if (state.dom.svgUrlCache.has(url)) {
      planMonochromeFlag(element, state.dom.svgUrlCache.get(url), target, plan.attrWrites, effectiveBg);
      return;
    }
    plan.svgUrlFetches.push({ url, element });
  }

  function planBgImageMonochrome(element, cs, bgImg, target, plan, effectiveBg) {
    if ((element.childElementCount ?? 0) !== 0) {
      planMonoRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    const bgInfo = extractSingleBgImage(bgImg);
    if (!bgInfo) {
      planMonoRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    // 已打标元素的 computed filter 来自脚本自身反色规则，重扫时不能据此撤回
    if (!state.dom.patchedMono.has(element) && cs.filter && cs.filter !== 'none') {
      return;
    }
    const hasText = (element.textContent || '').trim() !== '';
    const textHidden = Number.parseFloat(cs.textIndent) < -100;
    if (hasText && !textHidden) {
      planMonoRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    const isSvg = bgInfo.kind === 'svg-data' || bgInfo.kind === 'svg-url';
    const maxW = isSvg ? 180 : 64;
    const box = resolveBgIconBox(element, cs);
    if (!box || box.width > maxW || box.height > 64) {
      planMonoRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    const { url, kind } = bgInfo;
    if (kind === 'svg-data') {
      let analysis = state.dom.monoImgCache.get(url);
      if (analysis === undefined) {
        analysis = analyzeSvgDataUriMonochrome(url);
        cacheSet(state.dom.monoImgCache, url, analysis, 500);
      }
      planMonochromeFlag(element, analysis, target, plan.attrWrites, effectiveBg);
      return;
    }
    if (kind === 'svg-url') {
      planSvgUrlMonochrome(element, url, target, plan, effectiveBg);
      return;
    }
    if (state.dom.monoImgCache.has(url)) {
      planMonochromeFlag(element, state.dom.monoImgCache.get(url), target, plan.attrWrites, effectiveBg);
      return;
    }
    plan.bgRasterLoads.push({ url, element, isDataUri: kind === 'raster-data' });
  }

  function startSvgUrlFetch(url, element) {
    const existing = state.dom.svgUrlPending.get(url);
    if (existing) {
      if (existing.sessionId !== state.sessionId) {
        existing.sessionId = state.sessionId;
        existing.elements = new Set([element]);
      } else {
        existing.elements.add(element);
      }
      return;
    }
    if (typeof fetch !== 'function') return;
    const pending = { sessionId: state.sessionId, elements: new Set([element]) };
    state.dom.svgUrlPending.set(url, pending);
    const finish = (result) => {
      cacheSet(state.dom.svgUrlCache, url, result, 500);
      state.dom.svgUrlPending.delete(url);
      if (state.enabled && pending.sessionId === state.sessionId) {
        scheduleUpdate({ scanSheets: false, scanDom: true, domRoots: null, shallowNodes: pending.elements, prune: false });
      }
    };
    fetch(url, { mode: 'cors', credentials: 'omit' })
      .then((response) => (response && response.ok ? response.text() : ''))
      .then((svgText) => finish(svgText ? analyzeSvgTextMonochrome(svgText) : { monochrome: false, avgLum: 0 }))
      .catch(() => finish({ monochrome: false, avgLum: 0 }));
  }

  function startBgRasterLoad(url, element, isDataUri) {
    const existing = state.dom.bgRasterPending.get(url);
    if (existing) {
      if (existing.sessionId !== state.sessionId) {
        existing.sessionId = state.sessionId;
        existing.elements = new Set([element]);
      } else {
        existing.elements.add(element);
      }
      return;
    }
    const img = typeof Image === 'function' ? new Image() : document.createElement?.('img');
    if (!img) return;
    const pending = { sessionId: state.sessionId, elements: new Set([element]) };
    state.dom.bgRasterPending.set(url, pending);
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      const result = ok ? analyzeRasterImgMonochrome(img) : { monochrome: false, avgLum: 0 };
      cacheSet(state.dom.monoImgCache, url, result, 500);
      state.dom.bgRasterPending.delete(url);
      if (state.enabled && pending.sessionId === state.sessionId) {
        scheduleUpdate({ scanSheets: false, scanDom: true, domRoots: null, shallowNodes: pending.elements, prune: false });
      }
    };
    img.addEventListener?.('load', () => finish(true));
    img.addEventListener?.('error', () => finish(false));
    if (!isDataUri) img.crossOrigin = 'anonymous';
    img.src = url;
    if (!settled && img.complete && img.naturalWidth > 0) finish(true);
  }

  function analyzeRasterImgMonochrome(img) {
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (!img.complete || !(width > 0) || !(height > 0) || Math.min(width, height) > 96 || Math.max(width, height) > 320) {
      return { monochrome: false, avgLum: 0 };
    }
    const maxDim = Math.max(width, height);
    const scale = maxDim > 64 ? 64 / maxDim : 1;
    const sampleW = Math.max(1, Math.round(width * scale));
    const sampleH = Math.max(1, Math.round(height * scale));
    if (!state.canvas.el) {
      state.canvas.el = document.createElement('canvas');
      state.canvas.ctx = state.canvas.el.getContext?.('2d', { willReadFrequently: true }) ?? null;
    }
    state.canvas.el.width = sampleW;
    state.canvas.el.height = sampleH;
    const ctx = state.canvas.ctx;
    if (!ctx) return { monochrome: false, avgLum: 0 };
    let data;
    try {
      ctx.clearRect(0, 0, sampleW, sampleH);
      ctx.drawImage(img, 0, 0, sampleW, sampleH);
      data = ctx.getImageData(0, 0, sampleW, sampleH).data;
    } catch {
      state.canvas.el = null;
      state.canvas.ctx = null;
      return { monochrome: false, avgLum: 0 };
    }
    let transparent = 0;
    let visible = 0;
    let colorful = 0;
    let lumSum = 0;
    let minLum = 1;
    let maxLum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 20) {
        transparent++;
        continue;
      }
      visible++;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 20) colorful++;
      const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      lumSum += lum;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
    const ok = transparent > 0 && visible > 0 && colorful / visible <= 0.01 && (maxLum - minLum) <= 0.25;
    return { monochrome: ok, avgLum: visible ? lumSum / visible : 0 };
  }

  function analyzeImgMonochrome(img) {
    const src = img.getAttribute?.('src') || img.src || '';
    if (!src) return { monochrome: false, avgLum: 0 };
    if (/^data:image\/svg\+xml\b/i.test(src)) {
      const cached = state.dom.monoImgCache.get(src);
      if (cached !== undefined) return cached;
      return cacheSet(state.dom.monoImgCache, src, analyzeSvgDataUriMonochrome(src), 500);
    }
    if (!img.complete || !(img.naturalWidth > 0)) return { monochrome: false, avgLum: 0 };
    const cached = state.dom.monoImgCache.get(src);
    if (cached !== undefined) return cached;
    return cacheSet(state.dom.monoImgCache, src, analyzeRasterImgMonochrome(img), 500);
  }

  function applyBackupAndSetInlineProp(element, prop, value, priority, isFallback) {
    let record = state.dom.inlineBackups.get(element);
    if (!record) {
      record = new Map();
      state.dom.inlineBackups.set(element, record);
    }
    if (!record.has(prop)) {
      record.set(prop, {
        origValue: element.style.getPropertyValue(prop),
        origPriority: element.style.getPropertyPriority(prop),
        appliedValue: '',
        appliedPriority: '',
        isFallback: Boolean(isFallback),
      });
    }
    const entry = record.get(prop);
    element.style.setProperty(prop, value, priority);
    entry.appliedValue = element.style.getPropertyValue(prop);
    entry.appliedPriority = element.style.getPropertyPriority(prop);
  }

  function computeInlineColorSig(element, skipNonColorFast) {
    const style = element.style;
    const len = style?.length ?? 0;
    if (len === 0) return { sig: '', hasVar: false, hasColorProp: false };
    let sig = '';
    let hasVar = false;
    let hasColorProp = false;
    let pendingShorthands = null;
    let seenProps = null;
    for (let i = 0; i < len; i++) {
      const prop = style[i];
      if (!prop) continue;
      const isCustom = prop.charCodeAt(0) === CH_DASH && prop.charCodeAt(1) === CH_DASH;
      if (!isCustom && !RELEVANT_PROPS.has(prop)) continue;
      if (isCustom && prop.startsWith('--11ze-')) continue;
      hasColorProp = true;
      if (pendingShorthands) {
        if (!seenProps) seenProps = new Set();
        seenProps.add(prop);
      }
      const val = style.getPropertyValue(prop);
      if (!val) {
        const shorthands = PENDING_SHORTHAND_MAP.get(prop);
        if (shorthands) {
          if (!pendingShorthands) {
            pendingShorthands = new Set();
            seenProps = new Set();
            for (let k = 0; k < i; k++) {
              const prevProp = style[k];
              if (prevProp) seenProps.add(prevProp);
            }
          }
          seenProps.add(prop);
          for (const sh of shorthands) pendingShorthands.add(sh);
        }
        continue;
      }
      if (isCustom || val.includes('var(')) hasVar = true;
      sig += `${prop}:${val}!${style.getPropertyPriority(prop)};`;
    }
    if (!hasColorProp && skipNonColorFast) {
      return { sig: '', hasVar: false, hasColorProp: false };
    }
    if (pendingShorthands) {
      for (const sh of pendingShorthands) {
        if (seenProps && seenProps.has(sh)) continue;
        const val = style.getPropertyValue(sh);
        if (!val) continue;
        if (val.includes('var(')) hasVar = true;
        sig += `${sh}:${val}!${style.getPropertyPriority(sh)};`;
      }
    }
    return { sig, hasVar, hasColorProp };
  }

  function finalizeInlineColorSig(element, sig, hasVar) {
    const prev = state.dom.lastInlineColorSig.get(element);
    state.dom.lastInlineColorSig.set(element, sig);
    if (prev === undefined) return { changed: sig !== '', hasVar: sig !== '' && hasVar };
    if (prev === sig) return { changed: false, hasVar: false };
    return { changed: true, hasVar };
  }

  function hasColorInlineChange(element) {
    const style = element.style;
    const len = style?.length ?? 0;
    const hasBackup = state.dom.inlineBackups.has(element);
    if (len === 0 && !hasBackup) {
      return finalizeInlineColorSig(element, '', false);
    }
    if (len > 24 && !hasBackup) {
      const styleAttr = element.getAttribute?.('style');
      if (styleAttr && !INLINE_COLOR_STYLE_RE.test(styleAttr)) {
        return finalizeInlineColorSig(element, '', false);
      }
    }
    const { sig, hasVar, hasColorProp } = computeInlineColorSig(element, !hasBackup);
    if (!hasColorProp && !hasBackup) {
      return finalizeInlineColorSig(element, '', false);
    }
    return finalizeInlineColorSig(element, sig, hasVar);
  }

  function restoreInlinePropIfUnchanged(element, prop, entry) {
    const currentVal = element.style.getPropertyValue(prop);
    const currentPrio = element.style.getPropertyPriority(prop);
    if (currentVal !== entry.appliedValue || currentPrio !== entry.appliedPriority) return false;
    if (entry.origValue) element.style.setProperty(prop, entry.origValue, entry.origPriority);
    else element.style.removeProperty(prop);
    return true;
  }

  function refreshInlineColorSigs(elements) {
    if (!elements) return;
    for (const el of elements) {
      state.dom.lastInlineColorSig.set(el, computeInlineColorSig(el).sig);
    }
  }

  function restoreInlineBackups() {
    withObserverSuppressed(() => {
      for (const [element, record] of state.dom.inlineBackups) {
        for (const [prop, entry] of record) {
          restoreInlinePropIfUnchanged(element, prop, entry);
        }
      }
      state.dom.inlineBackups.clear();
    });
  }

  function appendMirrorStyle(key, cssText, anchorNode, targetCtx) {
    const { root, mirrorMap } = targetCtx;
    if (!cssText) {
      const existing = mirrorMap.get(key);
      if (existing) {
        existing.remove();
        mirrorMap.delete(key);
        return true;
      }
      return false;
    }
    let changed = false;
    let styleEl = mirrorMap.get(key);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.setAttribute(MIRROR_ATTR, '');
      const host = root === document ? (document.head || document.documentElement) : root;
      if (anchorNode?.parentNode && typeof anchorNode.after === 'function') {
        anchorNode.after(styleEl);
      } else {
        host?.appendChild(styleEl);
      }
      mirrorMap.set(key, styleEl);
      changed = true;
    }
    if (styleEl.textContent !== cssText) {
      styleEl.textContent = cssText;
      changed = true;
    }
    return changed;
  }

  function recheckPatchedAfterStyleChange() {
    state.dom.svgCache = new WeakMap();
    const total = state.dom.patchedMono.size + state.dom.patchedFallback.size;
    if (total === 0) return;
    const nodes = new Set();
    for (const el of state.dom.patchedMono) nodes.add(el);
    for (const el of state.dom.patchedFallback) nodes.add(el);
    scheduleUpdate({
      scanSheets: false,
      scanDom: true,
      domRoots: null,
      shallowNodes: nodes,
      prune: false,
    });
  }

  function clearMirrorMap(mirrorMap) {
    for (const styleEl of mirrorMap.values()) styleEl.remove();
    mirrorMap.clear();
  }

  function detachShadowRoot(shadowRoot, shadowState) {
    shadowState.observer?.disconnect();
    clearMirrorMap(shadowState.mirrors);
    state.sheets.shadows.delete(shadowRoot);
  }

  function clearMirrors() {
    clearMirrorMap(state.sheets.mirrors);
    for (const shadowState of state.sheets.shadows.values()) {
      clearMirrorMap(shadowState.mirrors);
    }
    for (const sheet of state.sheets.adoptedCached) {
      state.sheets.rewrittenCache.delete(sheet);
    }
    state.sheets.adoptedCached.clear();
    state.sheets.processed = new WeakMap();
  }

  function collectCachedCorsImportKeys(href, target, outSet) {
    const cached = state.cors.rewrittenCache.get(`${target}|${href}`);
    if (!cached) return;
    for (let i = 0; i < cached.importKeys.length; i++) {
      const imp = cached.importKeys[i];
      if (outSet.has(imp)) continue;
      outSet.add(imp);
      collectCachedCorsImportKeys(imp, target, outSet);
    }
  }

  function applyCorsCssText(href, cssText, sessionId, anchorNode, targetCtx) {
    if (!state.enabled || sessionId !== state.sessionId) return false;
    const cacheKey = `${state.target}|${href}`;
    const cachedRewritten = state.cors.rewrittenCache.get(cacheKey);
    if (cachedRewritten !== undefined) {
      for (let i = 0; i < cachedRewritten.importKeys.length; i++) {
        fetchCorsStyleSheet(cachedRewritten.importKeys[i], sessionId, null, targetCtx);
      }
      return appendMirrorStyle(href, cachedRewritten.css, anchorNode, targetCtx);
    }
    if (typeof CSSStyleSheet !== 'function') return false;
    let rules;
    try {
      const virtualSheet = new CSSStyleSheet();
      virtualSheet.replaceSync(cssText);
      rules = virtualSheet.cssRules;
    } catch {
      return false;
    }
    const importKeys = [];
    const rewritten = rewriteStyleSheetRules(rules, state.target, (importHref) => {
      importKeys.push(importHref);
      fetchCorsStyleSheet(importHref, sessionId, null, targetCtx);
    });
    cacheSet(state.cors.rewrittenCache, cacheKey, { css: rewritten, importKeys }, 200);
    return appendMirrorStyle(href, rewritten, anchorNode, targetCtx);
  }

  function fetchCorsStyleSheet(href, sessionId, anchorNode, targetCtx) {
    if (!/^https?:\/\//i.test(href)) return;
    if (state.cors.cssCache.has(href)) {
      applyCorsCssText(href, state.cors.cssCache.get(href), sessionId, anchorNode, targetCtx);
      return;
    }
    if (state.cors.failedUrls.has(href) || typeof fetch !== 'function') return;
    const existingWaiters = state.cors.inFlight.get(href);
    if (existingWaiters) {
      existingWaiters.push({ sessionId, anchorNode, targetCtx });
      return;
    }
    const waiters = [{ sessionId, anchorNode, targetCtx }];
    state.cors.inFlight.set(href, waiters);
    fetch(href, { mode: 'cors', credentials: 'omit' })
      .then((response) => {
        if (!response || !response.ok) throw new Error('HTTP error');
        return response.text();
      })
      .then((cssText) => {
        state.cors.inFlight.delete(href);
        if (!cssText) {
          state.cors.failedUrls.add(href);
          return;
        }
        state.cors.cssCache.set(href, cssText);
        let mirrorChanged = false;
        withTransitionsFrozen(() => {
          for (let i = 0; i < waiters.length; i++) {
            const w = waiters[i];
            if (state.enabled && w.sessionId === state.sessionId) {
              if (applyCorsCssText(href, cssText, w.sessionId, w.anchorNode, w.targetCtx)) {
                mirrorChanged = true;
              }
            }
          }
        });
        if (mirrorChanged && state.enabled) recheckPatchedAfterStyleChange();
      })
      .catch(() => {
        state.cors.inFlight.delete(href);
        state.cors.failedUrls.add(href);
        if (state.enabled && waiters.some((w) => w.sessionId === state.sessionId)) {
          scheduleUpdate({ scanSheets: false, scanDom: true, domRoots: null, shallowNodes: null, prune: false });
        }
      });
  }

  function getSheetOwnerText(sheet) {
    const owner = sheet?.ownerNode;
    return owner?.tagName?.toUpperCase() === 'STYLE' ? (owner.textContent ?? '') : null;
  }

  function invalidateSheetCache(sheet) {
    if (!sheet) return;
    state.sheets.processed.delete(sheet);
    state.sheets.rewrittenCache.delete(sheet);
    state.sheets.adoptedCached.delete(sheet);
  }

  function hasStyleSheetChangesForRoot(targetCtx) {
    const { root, mirrorMap } = targetCtx;
    const sheets = [];
    if (root.styleSheets) sheets.push(...root.styleSheets);
    if (root.adoptedStyleSheets) sheets.push(...root.adoptedStyleSheets);
    const activeKeys = new Set();
    if (root !== document) activeKeys.add(SHADOW_BASE_KEY);

    for (let i = 0; i < sheets.length; i++) {
      const sheet = sheets[i];
      if (!sheet || isOwnStyleNode(sheet.ownerNode)) continue;
      let rules = null;
      let blocked = false;
      try {
        rules = sheet.cssRules;
      } catch {
        blocked = true;
      }
      if (blocked) {
        if (sheet.href) {
          activeKeys.add(sheet.href);
          collectCachedCorsImportKeys(sheet.href, state.target, activeKeys);
          if (!mirrorMap.has(sheet.href) && !state.cors.failedUrls.has(sheet.href)) return true;
        }
        continue;
      }
      if (!rules) continue;
      activeKeys.add(sheet);
      const cached = state.sheets.rewrittenCache.get(sheet)?.[state.target];
      if (!cached || cached.ruleCount !== rules.length || cached.ownerText !== getSheetOwnerText(sheet)) return true;
      if (!cached.empty && !mirrorMap.has(sheet)) return true;
      for (let j = 0; j < cached.importKeys.length; j++) {
        const imp = cached.importKeys[j];
        activeKeys.add(imp);
        collectCachedCorsImportKeys(imp, state.target, activeKeys);
        if (!mirrorMap.has(imp) && !state.cors.failedUrls.has(imp)) return true;
      }
    }
    for (const key of mirrorMap.keys()) {
      if (!activeKeys.has(key)) return true;
    }
    return false;
  }

  function hasAnyStyleSheetChanges() {
    if (hasStyleSheetChangesForRoot(DOC_ROOT_CTX)) return true;
    for (const [shadowRoot, shadowState] of state.sheets.shadows) {
      if (shadowRoot.host?.isConnected === false) return true;
      if (hasStyleSheetChangesForRoot(shadowState.targetCtx)) return true;
    }
    return false;
  }

  function syncStyleSheetsForRoot(targetCtx, observer) {
    const { root, mirrorMap } = targetCtx;
    const sheets = [];
    if (root.styleSheets) sheets.push(...root.styleSheets);
    if (root.adoptedStyleSheets) sheets.push(...root.adoptedStyleSheets);
    const activeKeys = new Set();
    let changed = false;

    if (root !== document) {
      activeKeys.add(SHADOW_BASE_KEY);
      if (appendMirrorStyle(SHADOW_BASE_KEY, SHADOW_BASE_CSS, null, targetCtx)) changed = true;
    }

    for (let i = 0; i < sheets.length; i++) {
      const sheet = sheets[i];
      if (!sheet || isOwnStyleNode(sheet.ownerNode)) continue;
      if (sheet.ownerNode?.tagName?.toUpperCase() === 'STYLE') {
        observeStyleNode(sheet.ownerNode, observer);
      }
      let rules = null;
      let blocked = false;
      try {
        rules = sheet.cssRules;
      } catch {
        blocked = true;
      }
      if (blocked) {
        if (sheet.href) {
          activeKeys.add(sheet.href);
          collectCachedCorsImportKeys(sheet.href, state.target, activeKeys);
          fetchCorsStyleSheet(sheet.href, state.sessionId, sheet.ownerNode ?? null, targetCtx);
        }
        continue;
      }
      if (!rules) continue;
      activeKeys.add(sheet);

      const ownerText = getSheetOwnerText(sheet);
      const perTarget = state.sheets.rewrittenCache.get(sheet);
      const cached = perTarget?.[state.target];
      if (cached && cached.ruleCount === rules.length && cached.ownerText === ownerText) {
        const mounted = mirrorMap.has(sheet) || cached.empty;
        if (!mounted && appendMirrorStyle(sheet, cached.css, sheet.ownerNode ?? null, targetCtx)) changed = true;
        for (let j = 0; j < cached.importKeys.length; j++) {
          const imp = cached.importKeys[j];
          activeKeys.add(imp);
          collectCachedCorsImportKeys(imp, state.target, activeKeys);
          if (!mirrorMap.has(imp)) {
            fetchCorsStyleSheet(imp, state.sessionId, sheet.ownerNode ?? null, targetCtx);
          }
        }
        continue;
      }

      const importKeys = [];
      const rewritten = rewriteStyleSheetRules(rules, state.target, (importHref) => {
        importKeys.push(importHref);
        activeKeys.add(importHref);
        collectCachedCorsImportKeys(importHref, state.target, activeKeys);
        fetchCorsStyleSheet(importHref, state.sessionId, sheet.ownerNode ?? null, targetCtx);
      });
      if (appendMirrorStyle(sheet, rewritten, sheet.ownerNode ?? null, targetCtx)) changed = true;
      const entry = {
        ruleCount: rules.length,
        ownerText,
        css: rewritten,
        importKeys,
        empty: !rewritten,
      };
      if (perTarget) perTarget[state.target] = entry;
      else state.sheets.rewrittenCache.set(sheet, { [state.target]: entry });
      if (!sheet.ownerNode) state.sheets.adoptedCached.add(sheet);
      state.sheets.processed.set(sheet, {
        target: state.target,
        ruleCount: rules.length,
        importKeys,
        empty: !rewritten,
      });
    }

    for (const [key, styleEl] of mirrorMap) {
      if (!activeKeys.has(key)) {
        styleEl.remove();
        mirrorMap.delete(key);
        changed = true;
      }
    }
    return changed;
  }

  function syncStyleSheets() {
    let changed = syncStyleSheetsForRoot(DOC_ROOT_CTX, state.docObserver);
    for (const [shadowRoot, shadowState] of state.sheets.shadows) {
      if (shadowRoot.host?.isConnected === false) {
        detachShadowRoot(shadowRoot, shadowState);
        changed = true;
        continue;
      }
      if (syncStyleSheetsForRoot(shadowState.targetCtx, shadowState.observer)) changed = true;
    }
    if (changed) state.styleEpoch++;
    return changed;
  }

  const DOC_OBSERVER_OPTIONS = {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['style', 'class', 'src', 'fill', 'stroke', 'color'],
  };

  const STYLE_OBSERVER_OPTIONS = {
    childList: true,
    characterData: true,
    subtree: true,
  };

  function resolveObserverForNode(node) {
    const rootNode = node?.getRootNode?.();
    if (rootNode && state.sheets.shadows.has(rootNode)) {
      return state.sheets.shadows.get(rootNode).observer;
    }
    return state.docObserver;
  }

  function observeStyleNode(styleEl, observer) {
    if (!observer || !styleEl || isOwnStyleNode(styleEl)) return;
    if (styleEl.tagName?.toUpperCase() !== 'STYLE') return;
    if (state.sheets.observedStyles.has(styleEl)) return;
    state.sheets.observedStyles.add(styleEl);
    observer.observe(styleEl, STYLE_OBSERVER_OPTIONS);
  }

  function observeStyleElementsIn(root, observer) {
    if (!observer || !root) return;
    if (root.styleSheets) {
      for (let i = 0; i < root.styleSheets.length; i++) {
        const owner = root.styleSheets[i]?.ownerNode;
        if (owner) observeStyleNode(owner, observer);
      }
    }
    const styles = root.querySelectorAll?.('style');
    if (styles) {
      for (let i = 0; i < styles.length; i++) observeStyleNode(styles[i], observer);
    }
  }

  function attachShadowRoot(shadowRoot) {
    if (!shadowRoot || state.sheets.shadows.has(shadowRoot)) return;
    const mirrors = new Map();
    const shadowState = {
      observer: null,
      mirrors,
      targetCtx: { root: shadowRoot, mirrorMap: mirrors },
    };
    state.sheets.shadows.set(shadowRoot, shadowState);
    if (state.transitionFreezeDepth > 0) mountTransitionFreeze(shadowRoot);
    if (state.docObserver) {
      shadowState.observer = new MutationObserver(handleMutations);
      shadowState.observer.observe(shadowRoot, DOC_OBSERVER_OPTIONS);
      observeStyleElementsIn(shadowRoot, shadowState.observer);
    }
    syncStyleSheetsForRoot(shadowState.targetCtx, shadowState.observer);
  }

  function planInlineStyleForElement(element, styleWrites, target) {
    const style = element.style;
    if (!style || !(style.length > 0)) return false;
    const backup = state.dom.inlineBackups.get(element);
    let patchedBg = false;
    let bgColorVal = '';
    let bgVal = '';
    let bgImageVal = '';
    const colorProps = [];
    const seenProps = new Set();
    let pendingShorthands = null;

    for (let i = 0; i < style.length; i++) {
      const prop = style[i];
      if (!prop || prop.startsWith('--11ze-')) continue;
      const isCustom = prop.charCodeAt(0) === CH_DASH && prop.charCodeAt(1) === CH_DASH;
      if (isCustom || !RELEVANT_PROPS.has(prop)) continue;
      seenProps.add(prop);
      const rawValue = style.getPropertyValue(prop);
      if (!rawValue) {
        const shorthands = PENDING_SHORTHAND_MAP.get(prop);
        if (shorthands) {
          if (!pendingShorthands) pendingShorthands = new Set();
          for (const sh of shorthands) pendingShorthands.add(sh);
        }
        continue;
      }
      if (prop === 'background-color') bgColorVal = rawValue;
      else if (prop === 'background') bgVal = rawValue;
      else if (prop === 'background-image') bgImageVal = rawValue;
      colorProps.push({ prop, rawValue });
    }
    if (pendingShorthands) {
      for (const sh of pendingShorthands) {
        if (seenProps.has(sh)) continue;
        const rawValue = style.getPropertyValue(sh);
        if (!rawValue || !rawValue.includes('var(')) continue;
        if (sh === 'background') bgVal = rawValue;
        colorProps.push({ prop: sh, rawValue });
      }
    }
    if (colorProps.length === 0) return false;

    const hasClipTextBg = (bgVal !== '' || bgImageVal !== '') ? isBackgroundClipText(style, bgVal) : false;
    const keptStaticBg = hasClipTextBg ? null : resolveKeptStaticBg(bgColorVal, bgVal, target);
    for (let i = 0; i < colorProps.length; i++) {
      const { prop, rawValue } = colorProps[i];
      const existing = backup?.get(prop);
      const priority = style.getPropertyPriority(prop);
      if (existing && existing.appliedValue === rawValue && existing.appliedPriority === priority) {
        if (prop === 'background' || prop === 'background-color') patchedBg = true;
        continue;
      }
      const role = resolveEffectivePropRole(prop, hasClipTextBg, false);
      if (!role) continue;
      if (keptStaticBg && role === 'fg' && hasReadableContrastOnKeptBg(rawValue, keptStaticBg)) continue;
      if (keptStaticBg && role === 'bd' && hasReadableBorderOnKeptBg(rawValue, keptStaticBg)) continue;
      const rewritten = prop === 'box-shadow'
        ? rewriteBoxShadowValue(rawValue, target)
        : rewriteValueColors(rawValue, role, target);
      if (rewritten !== rawValue) {
        styleWrites.push({ element, prop, value: rewritten, priority });
        if (prop === 'background' || prop === 'background-color') patchedBg = true;
      }
    }
    return patchedBg;
  }

  function isWrongBorderPolarity(parsed, target) {
    const { L, C } = rgbToOklchCached(parsed[0], parsed[1], parsed[2]);
    const alpha = parsed[3];
    if (target === 'light') return (L > 0.7 && alpha < 0.5) || L < 0.32 || (L < 0.55 && C < 0.055);
    return (L < 0.3 && alpha < 0.5) || L > 0.75 || (L > 0.50 && C < 0.055);
  }

  function unobserveDeferredNode(el) {
    if (!state.lazy.deferred.has(el)) return;
    state.lazy.observer?.unobserve(el);
    state.lazy.deferred.delete(el);
  }

  function clearLazyObserver() {
    state.lazy.observer?.disconnect();
    state.lazy.observer = null;
    state.lazy.deferred.clear();
  }

  function handleLazyIntersections(entries) {
    if (!state.enabled || !state.baseStyle) return;
    const revealed = new Set();
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry?.isIntersecting) continue;
      const el = entry.target;
      unobserveDeferredNode(el);
      if (el && el.isConnected !== false) revealed.add(el);
    }
    if (revealed.size > 0) {
      scheduleUpdate({ scanSheets: false, scanDom: true, domRoots: revealed, shallowNodes: null, prune: false });
    }
  }

  function ensureLazyObserver() {
    if (state.lazy.observer) return state.lazy.observer;
    if (typeof IntersectionObserver !== 'function') return null;
    state.lazy.observer = new IntersectionObserver(handleLazyIntersections, {
      rootMargin: LAZY_ROOT_MARGIN,
    });
    return state.lazy.observer;
  }

  function deferNodeForViewport(node) {
    if (state.lazy.deferred.has(node)) return true;
    const obs = ensureLazyObserver();
    if (!obs) return false;
    state.lazy.deferred.add(node);
    obs.observe(node);
    return true;
  }

  function untrackSingleElement(el) {
    state.dom.inlineBackups.delete(el);
    state.dom.patchedMono.delete(el);
    state.dom.patchedBackdrop.delete(el);
    state.dom.patchedFallback.delete(el);
    unobserveDeferredNode(el);
    if (el.shadowRoot) {
      const shadowState = state.sheets.shadows.get(el.shadowRoot);
      if (shadowState) detachShadowRoot(el.shadowRoot, shadowState);
    }
  }

  function shouldSchedulePrune() {
    const total = state.dom.inlineBackups.size + state.dom.patchedMono.size + state.dom.patchedBackdrop.size + state.dom.patchedFallback.size + state.sheets.shadows.size + state.lazy.deferred.size;
    if (total === 0) {
      state.prune.removedCount = 0;
      return false;
    }
    if (state.prune.removedCount >= PRUNE_REMOVAL_THRESHOLD) return true;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return (now - state.prune.lastTime) >= PRUNE_THROTTLE_MS;
  }

  function pruneDisconnectedEntries() {
    const total = state.dom.inlineBackups.size + state.dom.patchedMono.size + state.dom.patchedBackdrop.size + state.dom.patchedFallback.size + state.sheets.shadows.size + state.lazy.deferred.size;
    if (total === 0) {
      state.prune.removedCount = 0;
      return;
    }
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (total > 32 && state.prune.removedCount < PRUNE_REMOVAL_THRESHOLD && (now - state.prune.lastTime) < PRUNE_THROTTLE_MS) {
      return;
    }
    state.prune.lastTime = now;
    state.prune.removedCount = 0;
    for (const el of state.dom.inlineBackups.keys()) {
      if (el.isConnected === false) state.dom.inlineBackups.delete(el);
    }
    for (const el of state.dom.patchedMono) {
      if (el.isConnected === false) state.dom.patchedMono.delete(el);
    }
    for (const el of state.dom.patchedBackdrop) {
      if (el.isConnected === false) state.dom.patchedBackdrop.delete(el);
    }
    for (const el of state.dom.patchedFallback) {
      if (el.isConnected === false) state.dom.patchedFallback.delete(el);
    }
    for (const el of state.lazy.deferred) {
      if (el.isConnected === false) unobserveDeferredNode(el);
    }
    for (const [shadowRoot, shadowState] of state.sheets.shadows) {
      if (shadowRoot.host?.isConnected === false) detachShadowRoot(shadowRoot, shadowState);
    }
  }

  function collectElementsFromRoots(roots, allowLazy) {
    const startNodes = roots === null
      ? (document.body ? [document.body] : [])
      : [...roots].filter((node) => node && node.isConnected !== false);
    if (startNodes.length === 0) return { eager: EMPTY_ARRAY, deferred: EMPTY_ARRAY, pendingShadows: EMPTY_ARRAY };
    const rootSet = new Set(startNodes);
    const filteredStarts = [];
    for (let i = 0; i < startNodes.length; i++) {
      const node = startNodes[i];
      if (!node || node.nodeType !== 1) continue;
      if (hasAncestor(node, (anc) => rootSet.has(anc))) continue;
      if (isInsideToggleContainer(node) || isInsideVideoOverlay(node)) continue;
      const outerSvg = node.parentElement ? findOutermostSvg(node.parentElement, true) : null;
      filteredStarts.push(outerSvg || node);
    }
    const useLazy = Boolean(allowLazy && typeof IntersectionObserver === 'function');
    const seen = new Set();
    const collected = [];
    const deferred = [];
    const pendingShadows = [];
    const stack = [];
    for (let i = filteredStarts.length - 1; i >= 0; i--) stack.push(filteredStarts[i]);
    let wrapperDrillDepth = 0;

    while (stack.length > 0) {
      const node = stack.pop();
      if (!node || node.nodeType !== 1 || seen.has(node)) continue;
      const upper = node.tagName?.toUpperCase();
      if (SKIP_TAGS.has(upper) || node.id === TOGGLE_CONTAINER_ID) continue;
      if (upper === 'VIDEO' || upper === 'IFRAME' || upper === 'CANVAS') continue;
      if (isVideoOverlayNode(node)) continue;

      if (
        useLazy &&
        collected.length >= LAZY_EAGER_BUDGET &&
        upper !== 'SVG' &&
        !node.shadowRoot &&
        (node.childElementCount ?? 0) > 0 &&
        deferred.length < LAZY_MAX_TARGETS
      ) {
        // 先保留单子壳层自身再有限下钻，避免丢弃容器或把整页外壳当唯一观察目标
        if (node.childElementCount === 1 && wrapperDrillDepth < 4 && collected.length < LAZY_EAGER_BUDGET + 64) {
          seen.add(node);
          collected.push(node);
          wrapperDrillDepth++;
          stack.push(node.children[0]);
          continue;
        }
        wrapperDrillDepth = 0;
        seen.add(node);
        deferred.push(node);
        continue;
      }

      seen.add(node);
      collected.push(node);
      if (upper === 'SVG') continue;
      if (node.shadowRoot) {
        if (!state.sheets.shadows.has(node.shadowRoot)) pendingShadows.push(node.shadowRoot);
        const srChildren = node.shadowRoot.children;
        if (srChildren?.length) {
          for (let i = srChildren.length - 1; i >= 0; i--) stack.push(srChildren[i]);
        }
      }
      const children = node.children;
      if (children?.length) {
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
      }
    }
    return { eager: collected, deferred, pendingShadows };
  }

  function collectShallowNodes(nodes) {
    const collected = [];
    const pendingShadows = [];
    const seen = new Set();
    for (const node of nodes) {
      if (!node || node.nodeType !== 1 || node.isConnected === false || seen.has(node)) continue;
      const upper = node.tagName?.toUpperCase();
      if (SKIP_TAGS.has(upper) || upper === 'VIDEO' || upper === 'IFRAME' || upper === 'CANVAS') continue;
      if (isInsideToggleContainer(node) || isInsideVideoOverlay(node)) continue;
      if (node.parentElement && findOutermostSvg(node.parentElement, false)) continue;
      if (node.shadowRoot && !state.sheets.shadows.has(node.shadowRoot)) pendingShadows.push(node.shadowRoot);
      seen.add(node);
      collected.push(node);
    }
    return { nodes: collected, pendingShadows };
  }

  function createPatchPlan() {
    return {
      inlineStyleWrites: [],
      attrWrites: [],
      styleWrites: [],
      svgUrlFetches: [],
      bgRasterLoads: [],
    };
  }

  function applyWriteList(writes, touchedInlineEls, isFallback) {
    for (let i = 0; i < writes.length; i++) {
      const w = writes[i];
      applyBackupAndSetInlineProp(w.element, w.prop, w.value, w.priority, isFallback);
      touchedInlineEls.add(w.element);
    }
  }

  function hasPatchedFallbackInRange(elements, startIdx, endIdx) {
    if (state.dom.patchedFallback.size === 0) return false;
    for (let i = startIdx; i < endIdx; i++) {
      const el = elements[i];
      if (el && state.dom.patchedFallback.has(el)) return true;
    }
    return false;
  }

  function clearElementFallbacks(el, touchedInlineEls) {
    const record = state.dom.inlineBackups.get(el);
    if (record) {
      for (const [prop, entry] of [...record]) {
        if (!entry.isFallback) continue;
        if (restoreInlinePropIfUnchanged(el, prop, entry)) touchedInlineEls.add(el);
        record.delete(prop);
      }
      if (record.size === 0) state.dom.inlineBackups.delete(el);
    }
    el.removeAttribute(FALLBACK_BG_ATTR);
    el.removeAttribute(FALLBACK_FG_ATTR);
    el.removeAttribute(FALLBACK_BD_ATTR);
    state.dom.patchedFallback.delete(el);
  }

  function clearStaleFallbacksInRange(elements, startIdx, endIdx) {
    if (state.dom.patchedFallback.size === 0) return;
    const touchedInlineEls = new Set();
    withObserverSuppressed(() => {
      for (let i = startIdx; i < endIdx; i++) {
        const el = elements[i];
        if (!el || !state.dom.patchedFallback.has(el)) continue;
        clearElementFallbacks(el, touchedInlineEls);
      }
    });
    if (touchedInlineEls.size > 0) refreshInlineColorSigs(touchedInlineEls);
  }

  function flushPatchPlan(plan) {
    const hasDomWrites = plan.inlineStyleWrites.length > 0 || plan.attrWrites.length > 0 || plan.styleWrites.length > 0;
    if (hasDomWrites) {
      const touchedInlineEls = plan.inlineStyleWrites.length > 0 || plan.styleWrites.length > 0 ? new Set() : null;
      withObserverSuppressed(() => {
        if (touchedInlineEls) applyWriteList(plan.inlineStyleWrites, touchedInlineEls, false);
        for (let i = 0; i < plan.attrWrites.length; i++) {
          const w = plan.attrWrites[i];
          if (w.value === null) w.element.removeAttribute(w.attr);
          else w.element.setAttribute(w.attr, w.value);
          if (w.kind === 'mono-add') state.dom.patchedMono.add(w.element);
          else if (w.kind === 'mono-remove') state.dom.patchedMono.delete(w.element);
          else if (w.kind === 'backdrop-add') state.dom.patchedBackdrop.add(w.element);
          else if (w.kind === 'backdrop-remove') state.dom.patchedBackdrop.delete(w.element);
          else if (w.kind === 'fallback') state.dom.patchedFallback.add(w.element);
        }
        if (touchedInlineEls) applyWriteList(plan.styleWrites, touchedInlineEls, true);
      });
      refreshInlineColorSigs(touchedInlineEls);
    }
    for (let i = 0; i < plan.svgUrlFetches.length; i++) {
      startSvgUrlFetch(plan.svgUrlFetches[i].url, plan.svgUrlFetches[i].element);
    }
    for (let i = 0; i < plan.bgRasterLoads.length; i++) {
      const item = plan.bgRasterLoads[i];
      startBgRasterLoad(item.url, item.element, item.isDataUri);
    }
  }

  function planBgFallback(element, bgRaw, bg, patchedInlineBg, target, plan) {
    if (patchedInlineBg || !bgRaw || !bg || bg[3] < 0.7) return null;
    const cacheKey = `${target}|${bgRaw}`;
    let decision = BG_FALLBACK_CACHE.get(cacheKey);
    if (decision === undefined) {
      const bgOklch = rgbToOklchCached(bg[0], bg[1], bg[2]);
      const threshold = TARGET_PROFILES[target].wrongBgL;
      const wrongBg = target === 'light'
        ? bgOklch.L < threshold && !isVividAccent(bgOklch)
        : bgOklch.L > threshold && !isVividAccent(bgOklch);
      if (!wrongBg) {
        decision = false;
      } else {
        const nextRgba = transformColor(bg, bg[3], 'bg', target);
        decision = { nextRgba: Object.freeze(nextRgba), nextCss: formatRgba(nextRgba) };
      }
      BG_FALLBACK_CACHE.set(cacheKey, decision);
    }
    if (!decision) return null;
    plan.attrWrites.push({ element, attr: FALLBACK_BG_ATTR, value: '', kind: 'fallback' });
    plan.styleWrites.push({ element, prop: 'background-color', value: decision.nextCss, priority: 'important' });
    return decision.nextRgba;
  }

  function compositeRgbaOver(fgRgba, bgRgb) {
    const a = clamp01(fgRgba[3]);
    const inv = 1 - a;
    return [
      Math.round(fgRgba[0] * a + bgRgb[0] * inv),
      Math.round(fgRgba[1] * a + bgRgb[1] * inv),
      Math.round(fgRgba[2] * a + bgRgb[2] * inv),
      1,
    ];
  }

  function resolveEffectiveBg(element, ownBg, pendingBgRgba, target, effectiveBgMap) {
    const hasFallbackAttr = state.dom.patchedFallback.has(element);
    const ownCandidate = pendingBgRgba
      || (hasFallbackAttr && element.hasAttribute?.(FALLBACK_BG_ATTR) ? parseColorCached(element.style.getPropertyValue('background-color')) : ownBg);
    if (ownCandidate && ownCandidate[3] >= 0.99) {
      effectiveBgMap.set(element, ownCandidate);
      return ownCandidate;
    }
    const layers = ownCandidate && ownCandidate[3] > 0.01 ? [ownCandidate] : [];
    let baseRgb = null;
    for (let cur = getDomParent(element); cur; cur = getDomParent(cur)) {
      const cached = effectiveBgMap.get(cur);
      if (cached) {
        baseRgb = cached;
        break;
      }
      const curFallback = state.dom.patchedFallback.has(cur) && cur.hasAttribute?.(FALLBACK_BG_ATTR)
        ? parseColorCached(cur.style.getPropertyValue('background-color'))
        : null;
      const curRaw = curFallback ? null : getComputedStyle(cur).backgroundColor;
      const curBg = curFallback || ((!curRaw || curRaw === 'rgba(0, 0, 0, 0)' || curRaw === 'transparent') ? null : parseColorCached(curRaw));
      if (!curBg || curBg[3] <= 0.01) continue;
      if (curBg[3] >= 0.99) {
        baseRgb = curBg;
        effectiveBgMap.set(cur, curBg);
        break;
      }
      layers.push(curBg);
    }
    let resolved = baseRgb || parseColorCached(TARGET_PROFILES[target].pageBg) || [16, 16, 16, 1];
    for (let i = layers.length - 1; i >= 0; i--) {
      resolved = compositeRgbaOver(layers[i], resolved);
    }
    effectiveBgMap.set(element, resolved);
    return resolved;
  }

  function planFgFallback(element, fgRaw, effectiveBg, backupRecord, plan) {
    if (!fgRaw) return;
    if (state.dom.patchedFallback.has(element) && element.hasAttribute?.(FALLBACK_FG_ATTR)) return;
    if (backupRecord?.has('color')) return;
    const useCache = isByteInt(effectiveBg[0]) && isByteInt(effectiveBg[1]) && isByteInt(effectiveBg[2]);
    const cacheKey = useCache ? `${fgRaw}|${(effectiveBg[0] << 16) | (effectiveBg[1] << 8) | effectiveBg[2]}` : '';
    if (useCache) {
      const hit = FG_FALLBACK_CACHE.get(cacheKey);
      if (hit !== undefined) {
        if (!hit) return;
        plan.attrWrites.push({ element, attr: FALLBACK_FG_ATTR, value: '', kind: 'fallback' });
        plan.styleWrites.push({ element, prop: 'color', value: hit, priority: 'important' });
        return;
      }
    }
    const fg = parseColorCached(fgRaw);
    if (!fg || fg[3] < 0.5) return;
    const currentLc = apcaContrast(fg, effectiveBg);
    if (Math.abs(currentLc) >= 60) {
      if (useCache) FG_FALLBACK_CACHE.set(cacheKey, false);
      return;
    }
    const wantLighter = preferLightTextOnBg(effectiveBg);
    const effTarget = wantLighter ? 'dark' : 'light';
    const mapped = transformColor(fg, fg[3], 'fg', effTarget);
    const ensured = ensureApcaContrast(mapped, effectiveBg, 65);
    const nextFg = formatRgba([ensured[0], ensured[1], ensured[2], fg[3]]);
    if (useCache) FG_FALLBACK_CACHE.set(cacheKey, nextFg);
    plan.attrWrites.push({ element, attr: FALLBACK_FG_ATTR, value: '', kind: 'fallback' });
    plan.styleWrites.push({ element, prop: 'color', value: nextFg, priority: 'important' });
  }

  function resolveBorderFallbackCss(colorRaw, target) {
    if (!colorRaw) return null;
    const cacheKey = `${target}|${colorRaw}`;
    const hit = BD_FALLBACK_CACHE.get(cacheKey);
    if (hit !== undefined) return hit || null;
    const parsed = parseColorCached(colorRaw);
    if (!parsed || parsed[3] <= 0.01 || !isWrongBorderPolarity(parsed, target)) {
      BD_FALLBACK_CACHE.set(cacheKey, false);
      return null;
    }
    const nextCss = formatRgba(transformColor(parsed, parsed[3], 'bd', target));
    BD_FALLBACK_CACHE.set(cacheKey, nextCss);
    return nextCss;
  }

  function planBorderSide(element, cs, prop, styleKey, widthKey, colorKey, backupRecord, target, plan) {
    const bStyle = cs[styleKey];
    if (!bStyle || bStyle === 'none' || bStyle === 'hidden') return false;
    const bWidth = cs[widthKey];
    if (!bWidth || bWidth === '0px') return false;
    if (backupRecord?.has(prop)) return false;
    const nextCss = resolveBorderFallbackCss(cs[colorKey], target);
    if (!nextCss) return false;
    plan.styleWrites.push({ element, prop, value: nextCss, priority: 'important' });
    return true;
  }

  function planBorderAndOutlineFallback(element, cs, backupRecord, target, plan) {
    let patchedBd = false;
    const borderStyleShort = cs.borderStyle;
    if (borderStyleShort !== 'none' && borderStyleShort !== 'hidden') {
      if (planBorderSide(element, cs, 'border-top-color', 'borderTopStyle', 'borderTopWidth', 'borderTopColor', backupRecord, target, plan)) patchedBd = true;
      if (planBorderSide(element, cs, 'border-right-color', 'borderRightStyle', 'borderRightWidth', 'borderRightColor', backupRecord, target, plan)) patchedBd = true;
      if (planBorderSide(element, cs, 'border-bottom-color', 'borderBottomStyle', 'borderBottomWidth', 'borderBottomColor', backupRecord, target, plan)) patchedBd = true;
      if (planBorderSide(element, cs, 'border-left-color', 'borderLeftStyle', 'borderLeftWidth', 'borderLeftColor', backupRecord, target, plan)) patchedBd = true;
    }
    const outlineStyle = cs.outlineStyle;
    if (outlineStyle && outlineStyle !== 'none' && outlineStyle !== 'hidden' && cs.outlineWidth && cs.outlineWidth !== '0px' && !backupRecord?.has('outline-color')) {
      const nextOut = resolveBorderFallbackCss(cs.outlineColor, target);
      if (nextOut) {
        plan.styleWrites.push({ element, prop: 'outline-color', value: nextOut, priority: 'important' });
        patchedBd = true;
      }
    }
    if (patchedBd) {
      plan.attrWrites.push({ element, attr: FALLBACK_BD_ATTR, value: '', kind: 'fallback' });
    }
  }

  function planScrollbarFallback(element, scrollColor, backupRecord, target, plan) {
    if (!scrollColor || scrollColor === 'auto' || backupRecord?.has('scrollbar-color')) return;
    const tokens = splitTopLevelWhitespace(scrollColor.trim());
    if (tokens.length < 2) return;
    const profile = TARGET_PROFILES[target];
    const thumb = parseColorCached(tokens[0]);
    const track = parseColorCached(tokens[1]);
    const thumbWrong = thumb && thumb[3] > 0.01 && (
      target === 'light'
        ? rgbToOklchCached(thumb[0], thumb[1], thumb[2]).L > profile.wrongScrollThumbL
        : rgbToOklchCached(thumb[0], thumb[1], thumb[2]).L < profile.wrongScrollThumbL
    );
    const trackWrong = track && track[3] >= 0.5 && (
      target === 'light'
        ? rgbToOklchCached(track[0], track[1], track[2]).L < profile.wrongScrollTrackL
        : rgbToOklchCached(track[0], track[1], track[2]).L > profile.wrongScrollTrackL
    );
    if (!thumbWrong && !trackWrong) return;
    const nextScroll = rewriteScrollbarColorValue(scrollColor, target);
    if (nextScroll === scrollColor) return;
    plan.styleWrites.push({ element, prop: 'scrollbar-color', value: nextScroll, priority: 'important' });
    plan.attrWrites.push({ element, attr: FALLBACK_BD_ATTR, value: '', kind: 'fallback' });
  }

  function planBackdropRemovalIfPatched(element, attrWrites) {
    if (state.dom.patchedBackdrop.has(element)) {
      attrWrites.push({ element, attr: BACKDROP_DIM_ATTR, value: null, kind: 'backdrop-remove' });
    }
  }

  function planDecorativeBackdropDim(element, cs, bgImg, plan) {
    if ((element.childElementCount ?? 0) !== 0) {
      planBackdropRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    if (cs.position !== 'fixed' || cs.pointerEvents !== 'none') {
      planBackdropRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    if (cs.zIndex && cs.zIndex !== 'auto' && Number.parseInt(cs.zIndex, 10) > 0) {
      planBackdropRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    if (!bgImg || bgImg === 'none' || !/\burl\(/i.test(bgImg)) {
      planBackdropRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    if ((element.textContent || '').trim() !== '') {
      planBackdropRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    // 已打标元素的 computed filter 来自脚本自身压暗规则，重扫时不能据此撤回
    if (!state.dom.patchedBackdrop.has(element) && cs.filter && cs.filter !== 'none') {
      return;
    }
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    const box = resolveBgIconBox(element, cs);
    if (!box || vw <= 0 || vh <= 0 || box.width < vw * 0.8 || box.height < Math.min(vh * 0.35, 240)) {
      planBackdropRemovalIfPatched(element, plan.attrWrites);
      return;
    }
    if (!state.dom.patchedBackdrop.has(element)) {
      plan.attrWrites.push({ element, attr: BACKDROP_DIM_ATTR, value: '', kind: 'backdrop-add' });
    }
  }

  function planElementComputedFallbacks(element, patchedInlineBg, target, plan, effectiveBgMap) {
    const cs = getComputedStyle(element);
    const bgRaw = cs.backgroundColor;
    const hasBg = Boolean(bgRaw && bgRaw !== 'rgba(0, 0, 0, 0)' && bgRaw !== 'transparent');
    const bg = hasBg ? parseColorCached(bgRaw) : null;
    const pendingBgRgba = hasBg ? planBgFallback(element, bgRaw, bg, patchedInlineBg, target, plan) : null;
    const fgRaw = cs.color;
    const bgImg = cs.backgroundImage;
    if (bgImg && bgImg !== 'none') {
      planDecorativeBackdropDim(element, cs, bgImg, plan);
    } else {
      planBackdropRemovalIfPatched(element, plan.attrWrites);
    }
    const effectiveBg = resolveEffectiveBg(element, bg, pendingBgRgba, target, effectiveBgMap);
    if (!patchedInlineBg && !pendingBgRgba && bgImg && bgImg !== 'none') {
      planBgImageMonochrome(element, cs, bgImg, target, plan, effectiveBg);
    } else {
      planMonoRemovalIfPatched(element, plan.attrWrites);
    }
    const backupRecord = state.dom.inlineBackups.get(element);
    planFgFallback(element, fgRaw, effectiveBg, backupRecord, plan);
    planBorderAndOutlineFallback(element, cs, backupRecord, target, plan);
    planScrollbarFallback(element, cs.scrollbarColor, backupRecord, target, plan);
  }

  function collectInlineStyleWrites(elements, startIdx, endIdx, target, patchedInlineBgSet) {
    const inlinePlan = createPatchPlan();
    for (let i = startIdx; i < endIdx; i++) {
      const element = elements[i];
      if (!element || element.isConnected === false) continue;
      const upper = element.tagName?.toUpperCase();
      if (upper === 'SVG' || upper === 'IMG') continue;
      if (element.style?.length > 0 && planInlineStyleForElement(element, inlinePlan.inlineStyleWrites, target)) {
        patchedInlineBgSet.add(element);
      }
    }
    if (inlinePlan.inlineStyleWrites.length > 0) flushPatchPlan(inlinePlan);
  }

  function findAffectedSvgs(batchSvgs, styleWrites) {
    if (styleWrites.length === 0) return EMPTY_ARRAY;
    let colorWrittenEls = null;
    for (let i = 0; i < styleWrites.length; i++) {
      const prop = styleWrites[i].prop;
      if (prop === 'color' || prop === 'fill' || prop === 'stroke') {
        if (!colorWrittenEls) colorWrittenEls = new Set();
        colorWrittenEls.add(styleWrites[i].element);
      }
    }
    if (!colorWrittenEls) return EMPTY_ARRAY;
    const affected = [];
    for (let i = 0; i < batchSvgs.length; i++) {
      const svg = batchSvgs[i];
      for (let cur = svg; cur; cur = getDomParent(cur)) {
        if (colorWrittenEls.has(cur)) {
          affected.push(svg);
          break;
        }
      }
    }
    return affected.length > 0 ? affected : EMPTY_ARRAY;
  }

  function resolveElementEffectiveBg(element, target, effectiveBgMap) {
    const raw = getComputedStyle(element).backgroundColor;
    const ownBg = (!raw || raw === 'rgba(0, 0, 0, 0)' || raw === 'transparent') ? null : parseColorCached(raw);
    return resolveEffectiveBg(element, ownBg, null, target, effectiveBgMap);
  }

  function planImgMonochrome(element, target, plan, effectiveBgMap) {
    const imgSrc = element.currentSrc || element.src || element.getAttribute?.('src') || '';
    if (isRemoteSvgUrl(imgSrc)) {
      const imgBg = state.dom.svgUrlCache.has(imgSrc) ? resolveElementEffectiveBg(element, target, effectiveBgMap) : null;
      planSvgUrlMonochrome(element, imgSrc, target, plan, imgBg);
      return;
    }
    const imgAnalysis = analyzeImgMonochrome(element);
    if (!imgAnalysis.monochrome && !state.dom.patchedMono.has(element)) return;
    const imgBg = resolveElementEffectiveBg(element, target, effectiveBgMap);
    planMonochromeFlag(element, imgAnalysis, target, plan.attrWrites, imgBg);
  }

  function patchElementsBatch(elements, startIdx, endIdx, target, effectiveBgMap) {
    const hasFallbacks = hasPatchedFallbackInRange(elements, startIdx, endIdx);
    const runBatch = () => {
      if (hasFallbacks) clearStaleFallbacksInRange(elements, startIdx, endIdx);
      const patchedInlineBgSet = new Set();
      // 先集中写入内联颜色覆写，避免后续 getComputedStyle 与写入交错触发重算
      collectInlineStyleWrites(elements, startIdx, endIdx, target, patchedInlineBgSet);

      const readPlan = createPatchPlan();
      const batchSvgs = [];
      for (let i = startIdx; i < endIdx; i++) {
        const element = elements[i];
        if (!element || element.isConnected === false) continue;
        const upper = element.tagName?.toUpperCase();
        if (upper === 'SVG') {
          batchSvgs.push(element);
          continue;
        }
        if (upper === 'IMG') {
          planImgMonochrome(element, target, readPlan, effectiveBgMap);
          continue;
        }
        planElementComputedFallbacks(element, patchedInlineBgSet.has(element), target, readPlan, effectiveBgMap);
      }
      if (batchSvgs.length === 0) {
        flushPatchPlan(readPlan);
        return;
      }
      const affectedSvgs = findAffectedSvgs(batchSvgs, readPlan.styleWrites);
      const runSvgPhase = () => {
        flushPatchPlan(readPlan);
        const svgPlan = createPatchPlan();
        for (let i = 0; i < affectedSvgs.length; i++) {
          state.dom.svgCache.delete(affectedSvgs[i]);
        }
        for (let i = 0; i < batchSvgs.length; i++) {
          const svg = batchSvgs[i];
          const svgAnalysis = analyzeSvgMonochrome(svg);
          const svgBg = svgAnalysis.monochrome || state.dom.patchedMono.has(svg)
            ? resolveElementEffectiveBg(svg, target, effectiveBgMap)
            : null;
          planMonochromeFlag(svg, svgAnalysis, target, svgPlan.attrWrites, svgBg);
        }
        flushPatchPlan(svgPlan);
      };
      if (affectedSvgs.length > 0 && state.transitionFreezeDepth === 0) withTransitionsFrozen(runSvgPhase);
      else runSvgPhase();
    };
    if (hasFallbacks && state.transitionFreezeDepth === 0) withTransitionsFrozen(runBatch);
    else runBatch();
  }

  function processChunkedQueue() {
    if (!state.chunkQueue || !state.enabled || !state.baseStyle || state.chunkQueue.sessionId !== state.sessionId) {
      state.chunkQueue = null;
      return;
    }
    if (state.chunkQueue.bgMapEpoch !== state.styleEpoch) {
      state.chunkQueue.effectiveBgMap = new Map();
      state.chunkQueue.bgMapEpoch = state.styleEpoch;
    }
    const { elements, target, effectiveBgMap } = state.chunkQueue;
    const start = typeof performance !== 'undefined' ? performance.now() : 0;
    while (state.chunkQueue.index < elements.length) {
      const startIdx = state.chunkQueue.index;
      const endIdx = Math.min(elements.length, startIdx + DOM_CHUNK_SIZE);
      patchElementsBatch(elements, startIdx, endIdx, target, effectiveBgMap);
      state.chunkQueue.index = endIdx;
      if (state.chunkQueue.index < elements.length && typeof performance !== 'undefined' && (performance.now() - start) >= DOM_FRAME_BUDGET_MS) {
        if (!document.hidden && state.updateFrameId === null) scheduleRafFlush();
        return;
      }
    }
    state.chunkQueue = null;
  }

  function syncDomPatcher(roots, shallowNodes) {
    if (!document.body) return;
    let elements;
    let pendingShadows = EMPTY_ARRAY;
    if (roots === null && shallowNodes && shallowNodes.length > 0) {
      const shallowRes = collectShallowNodes(shallowNodes);
      elements = shallowRes.nodes;
      pendingShadows = shallowRes.pendingShadows;
    } else if (roots !== null && shallowNodes && shallowNodes.length > 0) {
      const { eager: treeEls, deferred, pendingShadows: treeShadows } = collectElementsFromRoots(roots, true);
      for (let i = 0; i < deferred.length; i++) deferNodeForViewport(deferred[i]);
      const shallowRes = collectShallowNodes(shallowNodes);
      const seen = new Set(treeEls);
      elements = treeEls === EMPTY_ARRAY ? [] : treeEls;
      for (let i = 0; i < shallowRes.nodes.length; i++) {
        if (!seen.has(shallowRes.nodes[i])) elements.push(shallowRes.nodes[i]);
      }
      pendingShadows = treeShadows.length > 0
        ? (shallowRes.pendingShadows.length > 0 ? [...treeShadows, ...shallowRes.pendingShadows] : treeShadows)
        : shallowRes.pendingShadows;
    } else {
      const { eager, deferred, pendingShadows: treeShadows } = collectElementsFromRoots(roots, true);
      for (let i = 0; i < deferred.length; i++) deferNodeForViewport(deferred[i]);
      elements = eager;
      pendingShadows = treeShadows;
    }
    if (elements.length === 0 && pendingShadows.length === 0) return;

    const runSync = () => {
      for (let i = 0; i < pendingShadows.length; i++) attachShadowRoot(pendingShadows[i]);
      if (elements.length === 0) return;
      const effectiveBgMap = new Map();
      if (elements.length <= DOM_CHUNK_SIZE) {
        patchElementsBatch(elements, 0, elements.length, state.target, effectiveBgMap);
        return;
      }
      state.chunkQueue = {
        elements,
        index: 0,
        target: state.target,
        sessionId: state.sessionId,
        effectiveBgMap,
        bgMapEpoch: state.styleEpoch,
      };
      processChunkedQueue();
    };
    if (pendingShadows.length > 0 && state.transitionFreezeDepth === 0) {
      withTransitionsFrozen(runSync);
    } else {
      runSync();
    }
  }

  function clearDomPatches() {
    clearLazyObserver();
    state.styleEpoch++;
    restoreInlineBackups();
    withObserverSuppressed(() => {
      for (const el of state.dom.patchedMono) el.removeAttribute(MONO_INVERT_ATTR);
      state.dom.patchedMono.clear();
      for (const el of state.dom.patchedBackdrop) el.removeAttribute(BACKDROP_DIM_ATTR);
      state.dom.patchedBackdrop.clear();
      for (const el of state.dom.patchedFallback) {
        el.removeAttribute(FALLBACK_BG_ATTR);
        el.removeAttribute(FALLBACK_FG_ATTR);
        el.removeAttribute(FALLBACK_BD_ATTR);
      }
      state.dom.patchedFallback.clear();
    });
    state.dom.svgCache = new WeakMap();
    state.chunkQueue = null;
  }

  function runPass(pass) {
    if (!state.enabled || !state.baseStyle) return;
    const execute = () => {
      if (pass.prune) pruneDisconnectedEntries();
      const sheetsChanged = pass.scanSheets ? syncStyleSheets() : false;
      if (sheetsChanged) {
        if (!pass.scanDom) recheckPatchedAfterStyleChange();
        else state.dom.svgCache = new WeakMap();
      }
      if (pass.scanDom) syncDomPatcher(pass.domRoots, pass.shallowNodes);
    };
    if (pass.scanSheets) withTransitionsFrozen(execute);
    else execute();
  }

  function hasPendingWork() {
    const p = state.pending;
    return p.sheets || p.fullDom || p.prune || p.domRoots.size > 0 || p.shallowNodes.size > 0 || state.chunkQueue !== null;
  }

  function scheduleRafFlush() {
    if (state.updateFrameId !== null) return;
    state.updateFrameId = requestAnimationFrame(function () {
      state.updateFrameId = null;
      if (!state.enabled || !state.baseStyle || document.hidden) return;
      if (state.chunkQueue) {
        processChunkedQueue();
        if (state.chunkQueue) return;
      }
      const p = state.pending;
      const roots = p.fullDom ? null : (p.domRoots.size ? [...p.domRoots] : null);
      const shallows = p.fullDom ? null : (p.shallowNodes.size ? [...p.shallowNodes] : null);
      const pass = {
        scanSheets: p.sheets,
        scanDom: p.fullDom || Boolean(roots) || Boolean(shallows),
        domRoots: roots,
        shallowNodes: shallows,
        prune: p.prune,
      };
      p.sheets = false;
      p.fullDom = false;
      p.prune = false;
      p.domRoots.clear();
      p.shallowNodes.clear();
      if (pass.scanSheets || pass.scanDom || pass.prune) runPass(pass);
    });
  }

  function scheduleUpdate(patch) {
    const p = state.pending;
    if (patch.scanSheets) p.sheets = true;
    if (patch.prune) p.prune = true;
    if (patch.scanDom) {
      if (!patch.domRoots && !patch.shallowNodes) {
        p.fullDom = true;
        p.domRoots.clear();
        p.shallowNodes.clear();
      } else if (!p.fullDom) {
        if (patch.domRoots) {
          for (const root of patch.domRoots) {
            if (!root) continue;
            if (root === document.body || root === document.documentElement) {
              p.fullDom = true;
              p.domRoots.clear();
              p.shallowNodes.clear();
              break;
            }
            p.domRoots.add(root);
          }
        }
        if (!p.fullDom && patch.shallowNodes) {
          for (const node of patch.shallowNodes) {
            if (node) p.shallowNodes.add(node);
          }
        }
      }
    }
    if (!hasPendingWork() || document.hidden) return;
    scheduleRafFlush();
  }

  function scanSubtreeForStyles(node, isAdded, batch) {
    if (typeof node.getElementsByTagName === 'function') {
      const styles = node.getElementsByTagName('style');
      for (let i = 0; i < styles.length; i++) {
        const el = styles[i];
        if (!isOwnStyleNode(el)) {
          if (isAdded) observeStyleNode(el, resolveObserverForNode(el));
          batch.needSheets = true;
        }
      }
      const links = node.getElementsByTagName('link');
      for (let i = 0; i < links.length; i++) {
        if (isStylesheetLink(links[i])) batch.needSheets = true;
      }
      return;
    }
    if (!node.querySelectorAll) return;
    const found = node.querySelectorAll('style, link');
    if (!found?.length) return;
    for (let i = 0; i < found.length; i++) {
      const el = found[i];
      const upper = el.tagName?.toUpperCase();
      if (upper === 'STYLE' && !isOwnStyleNode(el)) {
        if (isAdded) observeStyleNode(el, resolveObserverForNode(el));
        batch.needSheets = true;
      } else if (isStylesheetLink(el)) {
        batch.needSheets = true;
      }
    }
  }

  function processChildListMutation(record, target, targetEl, outerSvg, isDeferred, batch) {
    if (target?.tagName?.toUpperCase() === 'STYLE' && !isOwnStyleNode(target)) {
      invalidateSheetCache(target.sheet);
      batch.needSheets = true;
    }
    if (outerSvg && !isDeferred) batch.shallowNodes.add(outerSvg);

    const removed = record.removedNodes;
    if (removed?.length) {
      for (let j = 0; j < removed.length; j++) {
        const node = removed[j];
        if (!node?.tagName) continue;
        // 通过 appendChild/insertBefore 移动节点时会同时产生 removed 与 added，仅清理已脱离文档的节点
        if (node.isConnected === false) {
          untrackSingleElement(node);
          if ((node.childElementCount ?? 0) > 0) {
            state.prune.removedCount++;
            if (shouldSchedulePrune()) batch.needPrune = true;
          }
        }
        const upper = node.tagName.toUpperCase();
        if (upper === 'STYLE' || isStylesheetLink(node)) {
          batch.needSheets = true;
        } else if ((node.childElementCount ?? 0) > 0) {
          scanSubtreeForStyles(node, false, batch);
        }
      }
    }
    const added = record.addedNodes;
    if (!added?.length) return;
    for (let j = 0; j < added.length; j++) {
      const node = added[j];
      if (!node?.tagName) continue;
      const upper = node.tagName.toUpperCase();
      if (upper === 'STYLE') {
        if (!isOwnStyleNode(node)) {
          observeStyleNode(node, resolveObserverForNode(node));
          batch.needSheets = true;
        }
        continue;
      }
      if (upper === 'LINK') {
        if (isStylesheetLink(node)) batch.needSheets = true;
        continue;
      }
      if (outerSvg || NON_VISUAL_SKIP_TAGS.has(upper)) continue;
      if (isOwnStyleNode(node) || node.id === TOGGLE_CONTAINER_ID || isVideoOverlayNode(node)) continue;
      if ((node.childElementCount ?? 0) > 0) scanSubtreeForStyles(node, true, batch);
      if (!isDeferred) batch.mutatedRoots.add(node);
    }
  }

  function processAttributeMutation(record, targetEl, outerSvg, batch) {
    if (!targetEl || isOwnStyleNode(targetEl)) return;
    const attr = record.attributeName;
    const upper = targetEl.tagName?.toUpperCase();
    if (attr === 'src') {
      if (upper === 'IMG') batch.shallowNodes.add(targetEl);
      return;
    }
    if (NON_VISUAL_SKIP_TAGS.has(upper)) return;
    if (attr === 'style') {
      if (batch.seenStyleTargets.has(targetEl)) return;
      batch.seenStyleTargets.add(targetEl);
      const change = hasColorInlineChange(targetEl);
      if (!change.changed) return;
      if (outerSvg) {
        state.dom.svgCache.delete(outerSvg);
        batch.shallowNodes.add(outerSvg);
        return;
      }
      if (change.hasVar) batch.mutatedRoots.add(targetEl);
      else batch.shallowNodes.add(targetEl);
      return;
    }
    if (attr === 'fill' || attr === 'stroke') {
      if (outerSvg) batch.shallowNodes.add(outerSvg);
      return;
    }
    if (attr === 'color' || attr === 'class') {
      if (outerSvg) {
        batch.shallowNodes.add(outerSvg);
        return;
      }
      if (!batch.seenShallowTargets.has(targetEl)) {
        batch.seenShallowTargets.add(targetEl);
        batch.shallowNodes.add(targetEl);
      }
      return;
    }
    if (!batch.seenShallowTargets.has(targetEl)) {
      batch.seenShallowTargets.add(targetEl);
      batch.shallowNodes.add(targetEl);
    }
  }

  function handleMutations(records) {
    if (state.suppressObserver) return;
    if (!IS_SUBFRAME && state.enabled && document.body && !state.toggleButton?.isConnected) {
      mountToggleButton();
    }
    const batch = {
      needSheets: false,
      needPrune: false,
      mutatedRoots: new Set(),
      shallowNodes: new Set(),
      seenStyleTargets: new Set(),
      seenShallowTargets: new Set(),
    };
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const target = record.target;
      const targetEl = target?.nodeType === 1 ? target : target?.parentElement;
      if (isOwnStyleNode(target)) continue;
      if (record.type === 'characterData') {
        const parent = target?.parentElement;
        if (parent?.tagName?.toUpperCase() === 'STYLE' && !isOwnStyleNode(parent)) {
          invalidateSheetCache(parent.sheet);
          batch.needSheets = true;
        }
        continue;
      }
      const invalidateSvg = record.type === 'childList' || record.attributeName === 'fill' || record.attributeName === 'stroke' || record.attributeName === 'color' || record.attributeName === 'class';
      const ancestry = targetEl ? classifyAncestry(targetEl, invalidateSvg) : { ignored: false, deferred: false, outerSvg: null };
      if (ancestry.ignored) continue;
      if (record.type === 'childList') {
        processChildListMutation(record, target, targetEl, ancestry.outerSvg, ancestry.deferred, batch);
      } else if (record.type === 'attributes') {
        if (ancestry.deferred) continue;
        processAttributeMutation(record, targetEl, ancestry.outerSvg, batch);
      }
    }
    if (batch.needSheets || batch.mutatedRoots.size > 0 || batch.shallowNodes.size > 0 || batch.needPrune) {
      state.styleEpoch++;
      scheduleUpdate({
        scanSheets: batch.needSheets,
        scanDom: batch.mutatedRoots.size > 0 || batch.shallowNodes.size > 0,
        domRoots: batch.mutatedRoots.size ? batch.mutatedRoots : null,
        shallowNodes: batch.shallowNodes.size ? batch.shallowNodes : null,
        prune: batch.needPrune,
      });
    }
  }

  function startObserving() {
    if (state.docObserver) return;
    state.prune.lastTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    state.prune.removedCount = 0;
    state.docObserver = new MutationObserver(handleMutations);
    state.docObserver.observe(document, DOC_OBSERVER_OPTIONS);
    observeStyleElementsIn(document, state.docObserver);
    for (const [shadowRoot, shadowState] of state.sheets.shadows) {
      if (shadowState.observer) continue;
      shadowState.observer = new MutationObserver(handleMutations);
      shadowState.observer.observe(shadowRoot, DOC_OBSERVER_OPTIONS);
      observeStyleElementsIn(shadowRoot, shadowState.observer);
    }
  }

  function stopObserving() {
    clearLazyObserver();
    if (state.docObserver) {
      state.docObserver.disconnect();
      state.docObserver = null;
    }
    for (const shadowState of state.sheets.shadows.values()) {
      shadowState.observer?.disconnect();
      shadowState.observer = null;
    }
    state.sheets.observedStyles = new WeakSet();
    if (state.updateFrameId !== null) {
      cancelAnimationFrame(state.updateFrameId);
      state.updateFrameId = null;
    }
    state.pending.sheets = false;
    state.pending.fullDom = false;
    state.pending.prune = false;
    state.pending.domRoots.clear();
    state.pending.shallowNodes.clear();
    state.chunkQueue = null;
  }

  function measureOriginalTargetInfo() {
    const ownStyles = [state.baseStyle, ...state.sheets.mirrors.values()];
    for (const shadowState of state.sheets.shadows.values()) {
      ownStyles.push(...shadowState.mirrors.values());
    }
    const savedStyles = ownStyles.filter(Boolean).map((el) => ({
      el,
      elDisabled: el.disabled,
      sheetDisabled: el.sheet ? el.sheet.disabled : undefined,
    }));
    const savedInline = [];
    const probeEls = [
      document.documentElement,
      document.body,
      document.body?.querySelector?.('main, #app, #root'),
    ];
    return withObserverSuppressed(() => {
      try {
        for (const item of savedStyles) {
          item.el.disabled = true;
          if (item.el.sheet) item.el.sheet.disabled = true;
        }
        if (state.dom.inlineBackups.size > 0) {
          for (const el of probeEls) {
            const record = el ? state.dom.inlineBackups.get(el) : null;
            if (!record) continue;
            for (const prop of ['background', 'background-color']) {
              const entry = record.get(prop);
              if (!entry) continue;
              const currentVal = el.style.getPropertyValue(prop);
              const currentPrio = el.style.getPropertyPriority(prop);
              if (currentVal !== entry.appliedValue || currentPrio !== entry.appliedPriority) continue;
              savedInline.push({ el, prop, currentVal, currentPrio });
              if (entry.origValue) el.style.setProperty(prop, entry.origValue, entry.origPriority);
              else el.style.removeProperty(prop);
            }
          }
        }
        return detectTargetInfo();
      } finally {
        for (const item of savedInline) {
          item.el.style.setProperty(item.prop, item.currentVal, item.currentPrio);
        }
        for (const item of savedStyles) {
          item.el.disabled = item.elDisabled;
          if (item.el.sheet && item.sheetDisabled !== undefined) item.el.sheet.disabled = item.sheetDisabled;
        }
      }
    });
  }

  function scheduleLoadTargetRecheck() {
    if (state.loadRecheckBound || typeof window.addEventListener !== 'function') return;
    state.loadRecheckBound = true;
    window.addEventListener('load', function () {
      state.loadRecheckBound = false;
      if (state.enabled && state.baseStyle) refreshTargetAfterLoad(true);
    }, { once: true });
  }

  function applyMode(useCache) {
    if (state.baseStyle) return;
    state.sessionId++;
    const deferUntilReady = useCache && document.readyState === 'loading';
    const cached = useCache ? readStorage(localStorage, LAST_TARGET_KEY) : null;
    const detectedInfo = cached === 'light' || cached === 'dark' ? null : detectTargetInfo();
    state.target = detectedInfo ? detectedInfo.target : cached;
    if (!deferUntilReady) writeStorage(localStorage, LAST_TARGET_KEY, state.target);
    if (deferUntilReady) {
      state.baseStyle = GM_addStyle(buildBaseCss(state.target, IS_SUBFRAME));
      broadcastFrameState();
      return;
    }
    withTransitionsFrozen(() => {
      state.baseStyle = GM_addStyle(buildBaseCss(state.target, IS_SUBFRAME));
      startObserving();
      runPass({ scanSheets: true, scanDom: true, domRoots: null, shallowNodes: null, prune: false });
    });
    broadcastFrameState();
    if (detectedInfo && !detectedInfo.hasOpaque && document.readyState !== 'complete') {
      scheduleLoadTargetRecheck();
    }
  }

  function refreshTargetAfterLoad(fromWindowLoad) {
    if (!state.enabled || !state.baseStyle) return;
    const { target: detected, hasOpaque } = measureOriginalTargetInfo();
    writeStorage(localStorage, LAST_TARGET_KEY, detected);
    if (fromWindowLoad && detected === state.target) {
      if (!hasAnyStyleSheetChanges()) return;
      withTransitionsFrozen(() => {
        runPass({ scanSheets: true, scanDom: true, domRoots: null, shallowNodes: null, prune: false });
      });
      return;
    }
    const targetChanged = detected !== state.target;
    withTransitionsFrozen(() => {
      if (targetChanged) {
        state.sessionId++;
        state.target = detected;
        state.baseStyle.textContent = buildBaseCss(state.target, IS_SUBFRAME);
        clearMirrors();
        clearDomPatches();
        updateToggleButton();
      }
      startObserving();
      runPass({ scanSheets: true, scanDom: true, domRoots: null, shallowNodes: null, prune: false });
    });
    if (targetChanged) broadcastFrameState();
    if (!hasOpaque && !fromWindowLoad && document.readyState !== 'complete') {
      scheduleLoadTargetRecheck();
    }
  }

  function removeMode() {
    state.enabled = false;
    state.sessionId++;
    stopObserving();
    withTransitionsFrozen(() => {
      clearMirrors();
      clearDomPatches();
      state.sheets.shadows.clear();
      if (state.baseStyle) {
        state.baseStyle.remove();
        state.baseStyle = null;
      }
    });
    broadcastFrameState();
  }

  function getEffectivePageTone() {
    if (state.enabled) return state.target === 'light' ? 'light' : 'dark';
    return detectTargetMode() === 'dark' ? 'light' : 'dark';
  }

  function createMoonIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    setStyles(svg, STYLES.icon);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '13');
    svg.setAttribute('height', '13');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', ICON_MOON_PATH);
    svg.appendChild(path);
    return svg;
  }

  function mountToggleButton() {
    if (IS_SUBFRAME || state.toggleButton?.isConnected || !document.body) return;
    const container = createEl('div', STYLES.container, { id: TOGGLE_CONTAINER_ID });
    const icon = createMoonIcon();
    const button = createEl('button', STYLES.button, { id: TOGGLE_BUTTON_ID, type: 'button' });
    const hotspot = createEl('div', STYLES.hotspot, {});
    hotspot.setAttribute('aria-hidden', 'true');
    button.appendChild(icon);

    hotspot.addEventListener('mouseenter', function () {
      if (state.enabled) return;
      state.toggleRevealed = true;
      state.toggleHovered = true;
      updateToggleButton();
    });
    hotspot.addEventListener('mouseleave', function (event) {
      if (state.enabled) return;
      const next = event?.relatedTarget;
      if (next === button || button.contains?.(next)) return;
      state.toggleRevealed = false;
      state.toggleHovered = false;
      updateToggleButton();
    });

    button.addEventListener('mouseenter', function () {
      state.toggleHovered = true;
      updateToggleButton();
    });
    button.addEventListener('mouseleave', function (event) {
      if (!state.enabled && event?.relatedTarget === hotspot) return;
      if (!state.enabled) state.toggleRevealed = false;
      state.toggleHovered = false;
      updateToggleButton();
    });
    button.addEventListener('click', function () {
      state.toggleRevealed = false;
      state.toggleHovered = false;
      button.blur?.();
      toggleMode();
    });

    container.appendChild(button);
    container.appendChild(hotspot);
    document.body.appendChild(container);
    state.toggleContainer = container;
    state.toggleButton = button;
    state.toggleHotspot = hotspot;
    updateToggleButton();
  }

  function updateToggleButton() {
    if (IS_SUBFRAME) return;
    if (state.enabled && !state.toggleButton?.isConnected && document.body) {
      mountToggleButton();
      return;
    }
    const visible = state.enabled || state.toggleRevealed;
    if (state.toggleButton) {
      state.toggleButton.style.opacity = visible ? '1' : '0';
      state.toggleButton.style.visibility = visible ? 'visible' : 'hidden';
      state.toggleButton.style.pointerEvents = visible ? 'auto' : 'none';
      state.toggleButton.tabIndex = visible ? 0 : -1;
      state.toggleButton.setAttribute('aria-label', state.enabled ? '还原配色' : '切换配色');
      if (visible) {
        const theme = BADGE_THEMES[getEffectivePageTone()];
        setStyles(state.toggleButton, state.toggleHovered || !state.enabled ? theme.active : theme.normal);
      }
    }
    if (state.toggleHotspot) {
      state.toggleHotspot.style.pointerEvents = state.enabled ? 'none' : 'auto';
    }
  }

  function toggleMode() {
    if (IS_SUBFRAME) return;
    const next = !state.enabled;
    if (!writeState(localStorage, next)) return;
    state.enabled = next;
    if (state.enabled) applyMode(false);
    else removeMode();
    updateToggleButton();
  }

  if (window.__COLOR_MODE_SWITCH_TEST__) {
    window.__COLOR_MODE_SWITCH_TEST__.hooks = {
      STORAGE_KEY,
      LAST_TARGET_KEY,
      ICON_MOON_PATH,
      readState,
      writeState,
      parseColorToRgba,
      rgbToOklch,
      oklchToRgb,
      transformColor,
      transformColorString,
      apcaContrast,
      ensureApcaContrast,
      detectTargetMode,
      rewriteStyleSheetRules,
      buildBaseCss,
    };
  }

  function buildFrameSyncMessage() {
    return {
      source: FRAME_MSG_SOURCE,
      type: FRAME_MSG_SYNC,
      enabled: state.enabled,
      target: state.target,
    };
  }

  function postToChildFrame(frameWin, payload) {
    if (!frameWin || frameWin === window) return;
    try {
      frameWin.postMessage(payload, '*');
    } catch {}
  }

  function broadcastFrameState() {
    const childFrames = window.frames;
    const len = childFrames?.length ?? 0;
    if (len === 0) return;
    const payload = buildFrameSyncMessage();
    for (let i = 0; i < len; i++) {
      postToChildFrame(childFrames[i], payload);
    }
  }

  function isDirectChildWindow(source) {
    if (!source || source === window) return false;
    const childFrames = window.frames;
    const len = childFrames?.length ?? 0;
    for (let i = 0; i < len; i++) {
      if (childFrames[i] === source) return true;
    }
    return false;
  }

  function requestParentFrameState() {
    if (!IS_SUBFRAME) return;
    try {
      window.parent?.postMessage({ source: FRAME_MSG_SOURCE, type: FRAME_MSG_QUERY }, '*');
    } catch {}
  }

  function isPureVideoSubframe() {
    if (!IS_SUBFRAME) return false;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!(vw > 0 && vh > 0)) return false;
    const docHeight = document.documentElement?.scrollHeight ?? 0;
    if (docHeight > vh * 1.15) return false;
    const videos = document.querySelectorAll?.('video');
    if (!videos || videos.length === 0) return false;
    for (let i = 0; i < videos.length; i++) {
      const rect = videos[i].getBoundingClientRect?.();
      if (rect && rect.width >= vw * 0.8 && rect.height >= vh * 0.8) return true;
    }
    return false;
  }

  function runSubframeReadyPass() {
    if (!state.enabled || !state.baseStyle) return;
    if (isPureVideoSubframe()) {
      removeMode();
      return;
    }
    withTransitionsFrozen(() => {
      startObserving();
      runPass({ scanSheets: true, scanDom: true, domRoots: null, shallowNodes: null, prune: false });
    });
  }

  function applySubframeState(enabled, target) {
    if (typeof enabled !== 'boolean' || (target !== 'light' && target !== 'dark')) return;
    state.frameSynced = true;
    if (!enabled) {
      const hadActive = state.enabled || Boolean(state.baseStyle);
      state.target = target;
      if (hadActive) removeMode();
      else broadcastFrameState();
      return;
    }
    const isLoading = document.readyState === 'loading';
    if (!isLoading && isPureVideoSubframe()) {
      state.target = target;
      if (state.enabled || state.baseStyle) removeMode();
      else broadcastFrameState();
      return;
    }
    if (state.enabled && state.baseStyle && state.target === target) {
      broadcastFrameState();
      return;
    }
    state.enabled = true;
    state.target = target;
    state.sessionId++;
    if (!state.baseStyle) {
      if (isLoading) {
        state.baseStyle = GM_addStyle(buildBaseCss(target, true));
      } else {
        withTransitionsFrozen(() => {
          state.baseStyle = GM_addStyle(buildBaseCss(target, true));
          startObserving();
          runPass({ scanSheets: true, scanDom: true, domRoots: null, shallowNodes: null, prune: false });
        });
      }
      broadcastFrameState();
      return;
    }
    withTransitionsFrozen(() => {
      state.baseStyle.textContent = buildBaseCss(target, true);
      clearMirrors();
      clearDomPatches();
      if (!isLoading) {
        startObserving();
        runPass({ scanSheets: true, scanDom: true, domRoots: null, shallowNodes: null, prune: false });
      }
    });
    broadcastFrameState();
  }

  function handleFrameMessage(event) {
    const data = event?.data;
    if (!data || data.source !== FRAME_MSG_SOURCE) return;
    if (data.type === FRAME_MSG_SYNC) {
      if (!IS_SUBFRAME || event.source !== window.parent) return;
      applySubframeState(data.enabled, data.target);
      return;
    }
    if (data.type === FRAME_MSG_QUERY) {
      if (!isDirectChildWindow(event.source)) return;
      if (IS_SUBFRAME && !state.frameSynced) return;
      postToChildFrame(event.source, buildFrameSyncMessage());
    }
  }

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('message', handleFrameMessage);
  }
  if (!IS_SUBFRAME) {
    GM_registerMenuCommand('切换', toggleMode);
  }
  document.addEventListener('load', function (event) {
    if (!state.enabled || !state.baseStyle) return;
    const tag = event.target?.tagName?.toUpperCase();
    if (tag === 'IFRAME') {
      postToChildFrame(event.target?.contentWindow, buildFrameSyncMessage());
      return;
    }
    if (tag === 'LINK') {
      if (isStylesheetLink(event.target)) {
        scheduleUpdate({ scanSheets: true, scanDom: false, domRoots: null, shallowNodes: null, prune: false });
      }
    } else if (tag === 'IMG') {
      scheduleUpdate({ scanSheets: false, scanDom: true, domRoots: null, shallowNodes: [event.target], prune: false });
    }
  }, true);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !state.enabled || !state.baseStyle) return;
    if (hasPendingWork()) scheduleRafFlush();
  });

  if (IS_SUBFRAME) {
    requestParentFrameState();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        if (!state.frameSynced) {
          requestParentFrameState();
          return;
        }
        runSubframeReadyPass();
      });
    }
  } else {
    if (state.enabled) {
      applyMode(document.readyState === 'loading');
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        mountToggleButton();
        refreshTargetAfterLoad(false);
        if (state.enabled) broadcastFrameState();
      });
    } else {
      mountToggleButton();
    }
  }
})();
