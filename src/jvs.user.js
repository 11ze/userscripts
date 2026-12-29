// ==UserScript==
// @name        改善 JVS 开发体验
// @namespace   https://github.com/11ze
// @match       *://*/*
// @noframes
// @icon        data:image/png;base64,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
// @grant       GM_addStyle
// @license     MIT
// @author      11ze
// @version     0.8.33
// @description 2026-12-01 日志按钮可拖到视口任意位置，弹窗随之避让不出屏
// ==/UserScript==

(function () {
  'use strict';

  // ==================== 常量配置区 ====================

  /**
   * @typedef {'逻辑设计' | '列表设计' | '表单设计' | '流程设计'} DesignType
   * @typedef {'打开' | '保存'} LogAction
   */

  const CONFIG = {
    TIMER_INTERVAL: 200,
    LOG_SAVE_DAYS: 365,
    LOG_BAR: { top: 14, right: 310, popupGap: 6 },
    ENV_LIST: [
      { ip: 'dev.', env: '开发站' },
      { ip: 'test.', env: '测试站' },
      { ip: 'gdae.', env: '正式站' },
    ],
  };

  const COLORS = {
    component: {
      data: '#FFD6E7', // 数据相关
      logic: '#D6E4FF', // 逻辑相关
      loop: '#D9F7D9', // 循环相关
      warning: '#FEF0C7', // 警告
      variable: '#EFDBFF', // 变量
    },
    design: {
      逻辑设计: 'blue',
      列表设计: 'orange',
      表单设计: 'green',
      流程设计: 'purple',
    },
  };

  /**
   * 组件类型上色配置：数组顺序即匹配优先级
   */
  const COMPONENT_TYPE_COLORS = [
    {
      types: [
        '数据模型',
        '跳过数据权限',
        '删除数据',
        '新增数据',
        '查询单条',
        '查询所有',
        '更新模型',
        '统计条数',
      ],
      color: COLORS.component.data,
    },
    {
      types: ['逻辑引擎', '逻辑应用'],
      color: COLORS.component.logic,
    },
    {
      types: ['循环容器', '对数组对象进行遍历'],
      color: COLORS.component.loop,
    },
    {
      types: ['中止程序', '提示消息'],
      color: COLORS.component.warning,
    },
    {
      types: [
        '对象变量',
        '数组变量',
        '对象数组变量',
        '固定变量',
        '对象结构',
        '公式值',
        '等变量',
        '结构示例',
      ],
      color: COLORS.component.variable,
    },
  ];

  const STORAGE_KEYS = {
    LOGS: '__11ze_JVS_LOG_LOGS_',
    APP_MODE_MAP: '__11ze_JVS_APP_MODE_MAP__',
    APP_NAME_MAP: '__11ze_JVS_APP_NAME_MAP__',
    HIGHLIGHT_APPS: '__11ze_HIGHLIGHT_APPS__',
    STARRED_FILTER: '__11ze_JVS_STARRED_FILTER__',
    APPCENTER_SIDEBAR: '__11ze_JVS_APPCENTER_SIDEBAR_COLLAPSED__',
  };

  // ==================== 状态管理 ====================

  /**
   * 全局状态对象（替代所有 window.xxx 状态变量）
   */
  const STATE = {
    skipCopyComponentButton: false, // 替代 window.currentPageNotAddCopyComponentNameButton
    componentLibraryExpanded: false, // 替代 window.autoExpandComponentLibraryCategory11ze
  };

  let notifySiteAction = () => {};
  let scheduleDeferredTick = () => {};

  /** 模式色板单一事实源：text 投影日志表格行色，buttonPlain 投影按钮整钮换色 CSS */
  const MODE_COLORS = {
    开发模式: { text: 'black' },
    测试模式: {
      text: 'green',
      buttonPlain: { color: '#67C23A', borderColor: '#B3E19D', hoverBackgroundColor: '#F0F9EB', hoverBorderColor: '#67C23A' },
    },
    正式模式: {
      text: 'red',
      buttonPlain: { color: '#F56C6C', borderColor: '#FAB6B6', hoverBackgroundColor: '#FEF0F0', hoverBorderColor: '#F56C6C' },
    },
  };

  /**
   * 应用名称的 DOM 选择器表，条目字段：
   * - collectOnly：仅 collectAppName 采集用，getNewTabTitle 跳过（侧栏收起形态的左上角名）
   * - crossAnchor：页头 HTML 多一层 center 样式锚点要跨过（headerTextFromHtml 第二参）
   * 差异随条目走：插项、调序不影响各消费者的解析
   */
  const APP_NAME_SELECTORS = [
    // 应用左上角（hide 形态）
    {
      selector:
        '#app > div > div > div.jvs-layout > div.jvs-left > div > div.el-menu-scrollbar.el-scrollbar > div.el-scrollbar__wrap > div > div.app-item-info.app-item-info-hide > div > span',
      collectOnly: true,
    },
    // 应用左上角
    {
      selector:
        '#app > div > div > div.jvs-layout > div.jvs-left > div > div.el-menu-scrollbar.el-scrollbar > div.el-scrollbar__wrap > div > div.app-item-info > div > span',
    },
    // 逻辑设计、列表设计、表单设计
    { selector: '#app > div > div > div.design-header-box > div.header-left' },
    // 新版 JVS 列表设计、表单设计
    { selector: 'div.design-header-box > div.header-left', crossAnchor: true },
  ];

  /**
   * favicon 图标映射（Base64 编码的 PNG 图片）
   * 键为设计类型简称：列、表、逻、流
   */
  const ICONS = {
    列表设计:
      'data:image/png;base64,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',
    表单设计:
      'data:image/png;base64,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',
    逻辑设计:
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQAAAAD0CAYAAAB0BvjdAAAAAXNSR0IArs4c6QAAEq5JREFUeF7tncuxW7kRhskbgLTzynYOengtVUlKQUGMA3BNBFMOQApCKdhTZa9FXuUgaTU7OwDSBY3PzBHvIfFqdDeATxstLoAD/Oj+0N3nwf2OfyiAAtMqsJ925SwcBVBgBwAwAhSYWAEAMPHms3QUAADYAApMrAAAmHjzWToKAABsAAUmVgAATLz5LB0FAAA2gAITKwAAJt58lo4CxQB49uzZD19eH95ZS/infz7/6/F4fG89D66PAj0qUAyAsNjnz5//6/Orjy+sF/7L3/dV66idf9Chdgz6o0CJAufz+UPNAVjtOB4g8Oef//Lvw+HwskRAiT5/+Nv5LDEOY6BArgK1EXA1ALxEArVC5Aq/bg8AatSjb40CtXYvAoCwgKdPn/7n65vjo5rF1PT94z+e/ff+/v5xzRilfQFAqXL0q1XADQBmhgAAqDVj+pcq4AoAHu4M1ApSshEAoEQ1+kgoUGvvYinAshgPENC+KwAAJEyZMUoUcAcAD0VB7XoAACgxXfpIKOASAB4gUCtMzuYAgBy1aCupQK2di6cA68VZ3hnQjAIAgKRJM1aOAq4BYH1nQOsBIQCQY7K0lVTAPQAsi4JaUQAAkDRpxspRwD0AwmIsIaARBQCAHJOlraQCXQDAuijY+rYgAJA0acbKUaAbAFjWA1pHAQAgx2RpK6lAVwCwhECtULc2DQBImjRj5ShQa9dNbwNuLcSqHtAyCgAAOSZLW0kFugOAZVGwVqxrG6cNgACz8CGIEkPa7/dvtT/iEnTPnev5fP5J8+3ScMdov9//mDvPdXsrbU0/CFIqmMWHRFrdFrQAQOkHUCx0LynCaj9EJmEbFtFt7aGmngKsgaG9yeHatYJtAQ8A3D4GAEDpMRnvV2vPpgAIy9N2HgnSX26L9hpq6hlEANtOJWEXRABxYD1o0aNoACBvo4kA8vTKad19BBAWq30qSdB+vUlEAKQAVsXtIQAQxNOuB9QKBwDSzykigHStclvW2rF5DcCqKFiTR5MC5JkpAMjTK6f1UADQrgfUirdsFCkAKQApQA62brTVrAdIRQEAAAAAACEAaBcFJaIAAAAAAIAgADSLghJRAAAAAABAGACa9YDaKAAAAAAAIAwAzVSgNgoAAAAAADQAgGYqUHKrirsAaZteoq32cyESD4dpRq2L8rXRq6vnAK6Zk4Yx1EQBRABEAEQAaYdBUSsNstacAAAAAACAItdO76TxfEBpFAAAAAAASPfl4patU4HSKAAAAAAAUOzWeR1bO1tJUaX1nC4VKo1UNO+srOdMETDPxnNal9jrevwuioDrCbeuB5REAQCACIAIIAdblW1b1wNyqQoAAAAAqHTq3O4t6wG5ITYAAAAAINeDK9u3TgVy8lYAAAAAQKVDl3RvmQrkRAEAAAAAgBIPFujTKhXIKQYCAAAAAAScuWSIlqlAahQAAAAAACjxXqE+rVKB1CgAAAAAACDkzKXDtEoFUm4JAgAAAABKPVewXwtHTIkCWlz3liypqcnWGK2ipVvzzbmjsozTCujX5pmyzzFTbZmOXrt2ygF1a97dPQl4azGtjDsmMgAgAggKtLI/abiuxxsKAGFhLU6O2IkLAAAAAIjFR0p/D2FY+G156cvd398/vjYmAAAArQ6fmB2XpFdDRwAxwVr8HQAAAADQwrM6GRMAAACLAqBE4XK4GoAFMwAAAGhRe4rZcqw2Fesf/g4AUlSKtAEAcwPAovofFAcAAs4rMQQAmBMAS8H565vjIwk7yh0jdns6ZTwigBSViACqVCqpVGuH1Cn5dHD4b2Hzfv82/P/51ccXVcJUdi7R9fKSAKByE0J37QhAYMoM0bkCKcBKWSIASFHJWQQgMGWG6FwBifCfIqCQERABCAnJMMkKSIT/ACBZ7tsNAYCQkAyTpIBU+A8AkuSONwIAcY1oIaeA1OkPAIT2BAAICckwUQUk7v2vL0IRMCp5vAEAiGtECxkFpIp/y2wAgMC+AAABERkiqoD06U8KEJU8rQEASNOJVuUKtHB+AFC+H9/1BABCQjLMpgKtnB8ACBkcABASkmEeKCB5y29LXmoAAkYHAAREZIgHCrQ8+SkCChocABAUk6G+KSBd7b8mKxGAgMEBAAERGWIXwv27u7tPh8PhpZYcAEBAaQAgIOLkQ2iE+9QAGhkZAGgk7MDDLqf9+Xz+cDwe31stNTkCCB9DWD6EYDVZzevmbEz4eIXm3LhWPwqEkH492xy70lhlMgCsvnumIcLWNaxCMqv1ct05FQAAV/YdAMzpELOtGgAAgNlsnvWuFAAAAACHmFgBADAYAEKt5nQ6PdG06Vu/m6g5D66VrwAAGAwA2rckWz+rnm/S9MhRAAAMBACL36fTemQ1x6hpm64AABgIANo/phGkAwDpzuaxJQAYCACE/x5dzPecAMAgALAI/8n/fTt3yuwAwCAAsHhSk/A/xcV8twEAgwBAO/wPskl+n963m4w7OwAwAAAI/8d10NYrAwADAMAi/OddidauqTM+ABgAABbhP/m/joO2vgoA6BwAFqc/1f/Wbqk3fjIArD8I8vnVxxd6sux2vYS4Fg//9KKNpr30eq1kAFgvUDvM7cHILYp/wQ6CNuHLNtY2MdP1W302DAB0nAJYhP8zOZ2XtbY8jABAxwDQjoq8OMRs8wAAu91O29hbii5hwJz+Eir2MUZLWyQC6DQCsCj+9eEu480SABABfGfVVsW/8VyrjxUBAADwnaVy+vfhuFKzBAAA4DdbIveXcqt+xgEAAOA3a+X078dxpWYKAADAN1vi9Jdyqb7GAQAA4JvFcvr35bhSswUAAIDTX8qbOhwHAAAA9QehOvSTYacMACYHALn/sL6dtDAAMDkAtB+DTrJKGqkpAAAmBgCFPzU/c3shADApAAj93fqk6sQAwKQAsAj9w+e+VK27g4t9fXN8ZDlNADAhAKxCf771/72re4jCWn6AldeBr6C9JXVjp4nV234tDS22Zo9/9+D8re0QADgEgEXo39rQPDr4rTlZQXg9J42vLwMAZwCwCP01DK03AFjsw6VGGhEZAHAEAKuQU8PQegKAB+fXisgAgBMAWIWcOL+/op9mRAYAHADAyvm1TpmeTn+L+otF6L9cEwA4AIBFyKl5yvQCAIt9uNRGG8oAwBgAFkaH8z/cdKv6y+VMtJ/DAACGALAyOvJ+f3l/mJHFvgAAIwDg/D4SA6v6i3XoTw0gYn8tczEr52/1o56tfriyNSK8OL9lSkYEoBwBeDE6SeeyNOCadXio+If5a+f9a80AgCIArE7+GidJ7dsbBCyKr1taWuT9ACDBqqVTgBFP/ksZe4GAF+eXtrEEs37QhAhAIQIY+eT3UsxKNX4vzu8FlgCgMQCsnD+cLqfT6YnFxyw8nGxb22q1F1tzscz7SQESjgsJI7Y6bdZz9zCHBLmbN/Hk/NZ5PwBIMLcaAIR8/3w+/2Rx+m4ZlxUEvBi6J+evsasEs81uQgognAJYFvuuOZzlnKxDXU/O7yXvJwJI4GQJqa2MLcWwrCCQMreE7ShqYrXmrcla6nBLPCIAoQjAKszOMSwrh8iZY5Gnb3SygvG1+VtHQtfmBQAqAWDlVGHaJVGK1XxL5loKA2/O76UWsqUnAKgAgNWpX+r8y1KtIKDhCJZ7smVKGmsuBWXoBwAKAGDlQMtUJU5TizW0TgW8Ob/EPtU4d0pfAJAJAEsjCw603+9/lHr7ziJUbuUUlvuyZUKt1pni1DltAEAGACxOTclTf2upFhCQDou9OX/rSCfHwWNtAYBzAEif+h4gIOkgOH/MxW//HQA4BoBmGKkdCdSuzTIau+ZSkmCrc+v03gDAKQCkw+QUk9A+TUvXqA2rFO16dH7uAtzY2a0TSuPUsTYkTQiUrBXnT8FRehsiAEcRQOmJmL7d8ZYakFvPIicV0IRTXKlfW5RALHVsjXYAwAEAcpxAwyg0IZDiQJZvV8b09gDt2Bxv/R0AGALAm+OvpdAMtW/poDmPXEfq3fmpARjVAJbPc0s90JNruKntNZ1v62UZzeunarK0G8H5AYAyADTu6ecacqy9Vt59GQVoXTe2/q2/j+L8AEAJAD06/iKNZj0gOFa47pfXh3cljqnRZyTnBwCNARAc/+7u7tPhcHipYZytrqEFgaCXxWfUUnTrGeIUAVN2+KJNzXMAIxqL53y8YHuzuqTcqcga0FFj7gJc2YxcACyn/fl8/uC9uFdqf15+Sqt0/iX9PN+pKVnPZR8AUAmAUcL8FGPSSgVS5qLRZnTnpwZQUQPo5VaetKPMkgrM4PwAoAAA+/3+be9FvVooeL5FV7u20H+0Sj9FwAKrmOUEKJBmN2oUMGLxNra/1AAyagAxMWf6+2hRwMiVfiKAAs8kArgtWigIxmQN6dLnVx9fxNpZ/33mvSYCIAJo4n89pAkzhvzcBkw095lPhUSJNpv14Phh4rOG/AAg0boBQKJQ/2/m+Z39y5Wwt78rQgpACpDn6Retg+P3kusT8j/cagAAAIoB0Eu4HxbIqb+9zQAAAGQDoKdwPyxupgd7cjcTAACAZJvpzfEp9MW3FgAAgLiV7Ha7nh78IddP2tJvjQAAALhpLT3l+eT66Y6/tAQAAOCBAj1V9pfJc+rnOz8RwA3NZqwa9+j4nPpljk8EENFtJgDg+HVO1HNvUoCJU4DeqvqE+/KoAQATAqBXxyfcnxQAFt+iGzEFCBX90+n0xOunt2+Z94j7Ie/O+SN2EQEAgPyNXffA8ev0G7k3ALiyu70/RdZzmL+E+iN/Yt0LVLoAgMXDKD0CoNdq/toZZv3ashUQAEDnEcDi9L3m9lT2rVz/1+sCgBv6b/1kte12/X71nvP6tYY8wWdrUV0AwOonqbwBYIQQnxPf1uEvr+4eABZ3ABaRPLxHPpLTU9zz5fxdpAAWBUBLAIyS01+aOsU9f87fBQAs30PXiABGdfhgXDP9cKpP947Pyn0KYJX/LwZ8f3//OC5jeouRHZ78Pt0OvLR0DQDL/F8aAJaRjJaxEeZrKS13HdcA8OA0UmmAZSQjZy4PRyLMb6lu+7HdAsD69F+kl3oJZTQAcNq3d06NK7gFgIfTXzINGAEAnPYaLql7DZcA8HL6L1sh8UBQrwDA6XUdUvtqLgHg5fSXfB6gJwAsTs/beNruqH89dwDwdvpLpQHeAYDT6zufhyu6A4C301+qGOgVABTzPLih3RxcAcCr80tEAV4AwElv52wer+wGAB5D/8sNq7klaAkATnmPrudjTi4A0IPz194R0AQAp7wP5+phFi4A4Dn0v9zE0k+FtQYAp3wP7uZvjuYA6Mn5l+0rgYA0ADjl/TlTjzMyBYDlu/61m5ULgVoAhBM+zJl787U7R/+1AmYA6PHkr0kHcgDA6Y6TailgAgBN5w/O1PKXcFIflb0GgNA/bPbd3d0nTncts+c6iwLqANB0/vAqb1jol9eHd623PPZ12wUA69M9zOl4PL5vPTfGR4FrCqgCQNP51zm6Zq3hGgjCrU6cHUf0poAKACx+puryQx45ObjEJpHHS6jIGK0VaA4AzdN3EWvriT3rh424T9/alBm/RIGmANAM+deLv/YZL6v5bN09CEW/5bYetYAS06WPhAJNAGAR8t86/ddCWUQkqRu1viOw1SfcJUgdi3bzKpBTaxIHgKWDpb6s4yUSmNdEWXlLBXI+ZCsGAOscO/fJPCDQ0gQZ21KBnE/YVQPAMtxfi5yz6KUfELA0U67dQoHcg7AYAF4cP4iYE/Jcig4EWpghY1opkJoGL/PLBoC336XPXfDWxljWLawMheuOqUDuYZgMAOscf2u7chd7a8uBwJgOMdOqcsP/oE0yALw5iKTzL0biKa2ZyXBZq4wCJdFwdwCIvXQjIaU32EmsiTHGV6DkUOwKACUhTum2Ew2UKkc/KwVK7oR1A4CS8EZiI4gGJFRkjNYKlPqHewBohPyxzQnRwH6/f/v51ccXsbb8HQUsFBgSAKWLarUBgKCVsoxbq0BJ+O/2LoCHUz+2IaQGMYX4u5YCNbUxdylASSVTS+it6yxRwel0etLy24OWa+TavhWoiZRdACD1w5q+t2G3Awbed2jM+ZWG/+YpQA+hfo3JLEAIYxAh1ChJ32sK1IT/ZgAY3fFvmWuAwvrv4e4C5o0CpQrUfkpeNQXgu3il20w/FGijQHMAzHzat9kyRkUBOQWaAIBPYsttECOhQEsFRACAw7fcIsZGgXYKFAFgcfgwrdoiRLulMTIKoEBMgWQAxAbi7yiAAv0pAAD62zNmjAJiCgAAMSkZCAX6UwAA9LdnzBgFxBQAAGJSMhAK9KcAAOhvz5gxCogpAADEpGQgFOhPAQDQ354xYxQQUwAAiEnJQCjQnwIAoL89Y8YoIKbA/wDdFy8DYSet8AAAAABJRU5ErkJggg==',
    流程设计:
      'data:image/png;base64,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',
  };

  // ==================== 环境检测 ====================

  /**
   * 检查是否包含 jvs-ui / edf-ui 的 link 标签
   * @returns {boolean}
   */
  function isJVS() {
    const links = document.getElementsByTagName('link');
    for (const link of links) {
      const matchList = ['jvs-ui', 'edf-ui'];

      if (link.href && matchList.some((match) => link.href.includes(match))) {
        console.log('%c「改善 JVS 开发体验」已检测到 JVS 环境', 'color: #0099ff;');
        return true;
      }
    }
    return false;
  }

  if (!isJVS()) {
    return;
  }

  // ==================== 本地存储工具 ====================

  const storageRawCache = new Map();

  const jvsStorage = {
    get: (key, defaultValue = null) => {
      try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : defaultValue;
      } catch (error) {
        console.error(`读取本地存储失败 [${key}]:`, error);
        jvsStorage.remove(key);
        return defaultValue;
      }
    },
    getCached: (key, defaultValue) => {
      try {
        const raw = localStorage.getItem(key);
        const cached = storageRawCache.get(key);
        if (cached && cached.raw === raw) {
          return cached.parsed;
        }
        const parsed = raw ? JSON.parse(raw) : defaultValue;
        storageRawCache.set(key, { raw, parsed });
        return parsed;
      } catch (error) {
        console.error(`读取本地存储失败 [${key}]:`, error);
        jvsStorage.remove(key);
        return defaultValue;
      }
    },
    set: (key, value) => {
      try {
        const serialized = JSON.stringify(value);
        localStorage.setItem(key, serialized);
        storageRawCache.delete(key);
        return true;
      } catch (error) {
        console.error(`写入本地存储失败 [${key}]:`, error);
        return false;
      }
    },
    remove: (key) => {
      try {
        localStorage.removeItem(key);
        storageRawCache.delete(key);
      } catch (error) {
        console.error(`删除本地存储失败 [${key}]:`, error);
      }
    },
  };

  // 清理废弃的存储键（切换应用功能已移除）
  jvsStorage.remove('__11ze_JVS_APP_ID_LIST_URL_MAP__');

  // ==================== 工具函数区 ====================

  /**
   * 工具函数集合
   */
  const Utils = {
    /**
     * 批量设置元素样式
     * @param {HTMLElement | null} el - 目标元素
     * @param {Partial<CSSStyleDeclaration>} styles - 样式对象
     */
    setStyles(el, styles) {
      if (!el || !styles) return;
      Object.assign(el.style, styles);
    },

    /**
     * 检查元素是否已标记
     * @param {HTMLElement} element - 目标元素
     * @param {string} attrName - 属性名
     * @param {string | null} [value=null] - 期望的属性值
     * @returns {boolean}
     */
    isMarked(element, attrName, value = null) {
      if (!element) return false;
      if (value === null) return element.hasAttribute(attrName);
      return element.getAttribute(attrName) === value;
    },

    /**
     * 标记元素
     * @param {HTMLElement} element - 目标元素
     * @param {string} attrName - 属性名
     * @param {string} [value='true'] - 属性值
     */
    mark(element, attrName, value = 'true') {
      element?.setAttribute(attrName, value);
    },

    /**
     * 复制文本到剪贴板
     * @param {string} text - 要复制的文本
     * @param {HTMLButtonElement | null} [button] - 触发按钮
     * @param {string} [successMessage='已复制'] - 成功提示
     * @returns {Promise<void>}
     */
    copyToClipboard(text, button, successMessage = '已复制') {
      const doCopy = () => {
        if (navigator.clipboard?.writeText) {
          return navigator.clipboard.writeText(text);
        }
        // 回退方法
        const textArea = document.createElement('textarea');
        textArea.value = text;
        textArea.style.position = 'fixed';
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        return Promise.resolve();
      };

      return doCopy()
        .then(() => {
          if (button) {
            const originalText = button.textContent;
            button.textContent = successMessage;
            button.disabled = true;
            setTimeout(() => {
              button.textContent = originalText;
              button.disabled = false;
            }, 500);
          }
        })
        .catch((err) => {
          console.error('复制失败:', err);
        });
    },
  };

  /**
   * @typedef {Object} ButtonOptions
   * @property {string} [text=''] - 按钮文本
   * @property {string} [className=''] - 额外的类名
   * @property {string} [id=''] - 元素 ID
   * @property {Record<string, string>} [dataset={}] - data 属性
   * @property {(event: MouseEvent) => void} [onClick] - 点击回调
   * @property {'primary' | 'default' | 'success' | 'warning' | 'danger'} [type='primary'] - 按钮类型
   * @property {'mini' | 'small' | 'medium'} [size='mini'] - 按钮尺寸
   */

  /** 固定定位参照的布局视口尺寸：clientWidth/Height 不含经典滚动条（innerWidth 含），
   *  贴右缘元素的 rect.right 等于前者——按 innerWidth 算起点会偏一个滚动条宽 */
  function getViewportSize() {
    const { clientWidth, clientHeight } = document.documentElement;
    return { clientWidth, clientHeight };
  }

  /**
   * 把盒子夹进布局视口：顶距 ∈ [0, 视口高 − 高]，右距 ∈ [0, 视口宽 − 宽]（盒子整体留在视口内，可贴边）。
   * 拖动边界与窗口缩放拉回共用——各写一份时改了一处漏另一处，拖得到的位缩放后就会被挪走
   * @param {number} top - 盒子顶距（待夹取）
   * @param {number} right - 盒子右距（待夹取）
   * @param {number} height - 盒子高
   * @param {number} width - 盒子宽
   * @param {{ clientWidth: number, clientHeight: number }} viewport - 布局视口尺寸
   * @returns {{ top: number, right: number }}
   */
  function clampToViewport(top, right, height, width, { clientWidth, clientHeight }) {
    return {
      top: Math.min(Math.max(top, 0), clientHeight - height),
      right: Math.min(Math.max(right, 0), clientWidth - width),
    };
  }

  /**
   * 使容器可通过把手拖拽移动：范围是整个视口，容器整体留在视口内（可贴边）
   * @param {HTMLElement} handle - 拖拽把手元素
   * @param {HTMLElement} container - 被拖拽的容器元素
   * @param {{ onMove?: () => void }} [options] - 拖拽配置
   */
  function makeDraggable(handle, container, { onMove } = {}) {
    handle.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      // 起点读实际位置：贴边时内联值为 0，`parseInt(...) || 默认值` 会把它当缺失而跳回默认位
      const rect = container.getBoundingClientRect();
      // 视口尺寸按下时读一次：拖动中不读布局，免得每个 mousemove 强制重排
      const viewport = getViewportSize();
      const startTop = rect.top;
      const startRight = viewport.clientWidth - rect.right;
      const containerHeight = rect.height;
      const containerWidth = rect.width;
      const originalTransition = container.style.transition;

      handle.style.cursor = 'move';
      container.style.transition = 'none';

      // 拖拽时禁用 iframe 防止 mouseup 事件丢失
      const iframes = document.querySelectorAll('iframe');
      iframes.forEach((iframe) => { iframe.style.pointerEvents = 'none'; });

      let moved = false;

      function onMouseMove(e) {
        e.preventDefault();
        moved = true;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        const { top, right } = clampToViewport(startTop + dy, startRight - dx, containerHeight, containerWidth, viewport);
        container.style.top = top + 'px';
        container.style.right = right + 'px';
        onMove?.();
      }

      function onMouseUp() {
        document.removeEventListener('mousemove', onMouseMove, true);
        document.removeEventListener('mouseup', onMouseUp, true);
        iframes.forEach((iframe) => { iframe.style.pointerEvents = ''; });
        handle.style.cursor = '';
        container.style.transition = originalTransition;

        if (moved) {
          const preventClick = (e) => {
            e.stopPropagation();
            e.stopImmediatePropagation();
            document.removeEventListener('click', preventClick, true);
          };
          document.addEventListener('click', preventClick, true);
        }
      }

      document.addEventListener('mousemove', onMouseMove, true);
      document.addEventListener('mouseup', onMouseUp, true);
    });
  }

  /**
   * 创建按钮元素
   * @param {ButtonOptions} options - 按钮配置
   * @returns {HTMLButtonElement}
   */
  function createButton(options = {}) {
    const {
      text = '',
      className = '',
      id = '',
      dataset = {},
      onClick = null,
      type = 'primary',
      size = 'mini',
    } = options;

    const button = document.createElement('button');
    button.textContent = text;
    button.className =
      `modern-button el-button el-button--${type} el-button--${size} button-11ze ${className}`.trim();

    if (id) button.id = id;
    Object.entries(dataset).forEach(([key, value]) => button.setAttribute(key, value));
    if (onClick) button.addEventListener('click', onClick);

    return button;
  }

  /**
   * 幂等注入：在 host 内按 find 定位已注入元素，身份键相同则跳过，
   * 键异则移除重建；省略 keyAttr 为恒等键（存在即命中）
   * @param {Object} spec
   * @param {Element | Document | null} spec.host - 宿主（find 在其内查找）
   * @param {string} spec.find - 已注入元素的 selector（复用现有类名/id）
   * @param {string} [spec.keyAttr] - 身份属性名（挂在已注入元素上）
   * @param {string} [spec.key] - 期望身份值
   * @param {() => (Element | null)} spec.mount - 造并挂载新元素；返回 null 拒绝注入
   *   （键异时旧元素已移除，保持「移除后可不建」语义）
   * @returns {Element | null} 当前元素（host 缺失或 mount 拒绝时为 null）
   */
  function ensureInjected({ host, find, keyAttr, key, mount }) {
    if (!host) {
      return null;
    }
    const existing = host.querySelector(find);
    if (existing) {
      if (!keyAttr || existing.getAttribute(keyAttr) === key) {
        return existing;
      }
      existing.remove();
    }
    return mount() || null;
  }

  function getQueryParamMapping(url) {
    if (typeof url !== 'string' || !url) {
      return {};
    }

    // 先根据 # 分割，再平铺成基于 ? 分割的一维数组
    const urlParts = url.split('#');
    const urlQuery = urlParts.map((part) => part.split('?')[1]).join('&');

    if (!urlQuery) {
      return {};
    }

    const params = urlQuery.split('&');

    const mapping = {};

    for (let i = 0; i < params.length; i++) {
      const param = params[i];
      const id = param.split('=')[0];
      const value = param.split('=')[1];
      mapping[id] = value;
    }

    return mapping;
  }

  function getJvsAppId() {
    return getQueryParamMapping(location.href)['jvsAppId'];
  }

  /**
   * 获取当前设计器类型
   *
   * 旧版 JVS 的非设计页面上 #tab-design 页签会残留（文本「逻辑设计」），
   * 必须同时确认设计器头部存在、且文本是已知设计类型，否则视为非设计页面
   * @returns {DesignType | ''}
   */
  function getTabType() {
    if (!document.querySelector('.design-header-box')) {
      return '';
    }

    const typeDom = document.querySelector('#tab-design > span');
    if (!typeDom) {
      return '';
    }

    const tabType = typeDom.textContent.trim();
    return DESIGN_CONFIG[tabType] ? tabType : '';
  }

  // ==================== 主逻辑 ====================

  /**
   * 创建轮询调度器，统一处理 operations 混合数组
   * 普通函数每 tick 执行；{ name, probe, apply } 对象由 probe 返回的键控制：
   * probe 返回 null/undefined 表示本 tick 不适用；键不变时跳过 apply。
   * probe 也可返回 { key, payload } 对象——键对比走 key，payload 直达
   * apply(payload)（probe 采集，apply 消费采到的数据，不二次读取）。
   * apply 返回 false 时保留待处理键；抛错时键同样不记录。
   * 失败（抛错或返回 false）前两次下一 tick 立即重试，第 3 次起按 2/4/8…（最多 20 tick）指数退避，
   * 成功后退避计数清零——瞬时故障自愈，持续故障不再每 tick 写盘与刷屏。
   * 返回的 tick 附带 `hasPendingFailures()` 查询是否存在待重试失败项。
   * @param {Array<Function | {name: string, probe: Function, apply: Function}>} operations
   * @param {(name: string, error: unknown) => void} onError - 单个操作出错时的回调
   * @returns {Function & { hasPendingFailures: () => boolean }} tick 函数
   */
  function createOperationRunner(operations, onError) {
    const lastKeys = new Map();
    const failures = new Map();
    let tickCount = 0;

    // 退避记录带上键：换了目标就该立刻试，不能被上一个目标的失败拖住
    function recordFailure(operation, key) {
      const previous = failures.get(operation);
      const count = previous && previous.key === key ? previous.count + 1 : 1;
      const delay = count < 3 ? 1 : Math.min(2 ** (count - 2), 20);
      failures.set(operation, { count, nextTick: tickCount + delay, key });
    }

    function tick() {
      tickCount += 1;
      for (const operation of operations) {
        const failure = failures.get(operation);
        if (typeof operation === 'function') {
          if (failure && tickCount < failure.nextTick) continue;
          try {
            operation();
            failures.delete(operation);
          } catch (error) {
            recordFailure(operation, undefined);
            onError(operation.name, error);
          }
          continue;
        }

        // 探针自身失败没有键可比，退避期内不再重跑探针
        if (failure && failure.key === undefined && tickCount < failure.nextTick) continue;

        let key;
        try {
          const result = operation.probe();
          if (result === null || result === undefined) {
            failures.delete(operation);
            continue;
          }
          key = result.key ?? result;
          // 键不变才受退避约束；键变了说明换目标，立即执行
          if (failure && failure.key === key && tickCount < failure.nextTick) continue;
          if (lastKeys.get(operation) === key) {
            failures.delete(operation);
            continue;
          }
          if (operation.apply(result.payload) !== false) {
            lastKeys.set(operation, key);
            failures.delete(operation);
          } else {
            recordFailure(operation, key);
          }
        } catch (error) {
          recordFailure(operation, key);
          onError(operation.name, error);
        }
      }
    }

    tick.hasPendingFailures = () => failures.size > 0;
    tick.getNextRetryTicks = () => {
      if (failures.size === 0) return 0;
      let minWait = Infinity;
      for (const failure of failures.values()) {
        const wait = Math.max(1, failure.nextTick - tickCount);
        if (wait < minWait) minWait = wait;
      }
      return minWait;
    };
    tick.advanceTicks = (delta) => {
      if (delta > 0) tickCount += delta;
    };
    return tick;
  }

  /**
   * @typedef {Object} DesignConfig
   * @property {string} shortname - 设计类型简称
   * @property {string} color - 设计类型颜色
   */

  /**
   * @type {Record<DesignType, DesignConfig>}
   */
  const DESIGN_CONFIG = {
    逻辑设计: { shortname: '逻辑', color: COLORS.design.逻辑设计 },
    列表设计: { shortname: '列表', color: COLORS.design.列表设计 },
    表单设计: { shortname: '表单', color: COLORS.design.表单设计 },
    流程设计: { shortname: '流程', color: COLORS.design.流程设计 },
  };

  // ==================== 日志模块 ====================

  /**
   * 创建日志条目
   * @returns {LogEntry | null} 日志对象，如果数据不完整则返回 null
   */
  function createLogEntry() {
    const url = location.href;
    const urlParams = getQueryParamMapping(url);
    const id = urlParams['id'];
    const jvsAppId = urlParams['jvsAppId'];
    const tabType = getTabType();
    const designName = getNewTabTitle();
    const appName = collectAppName(jvsAppId);

    if (!designName || !appName || !id || !jvsAppId || !tabType) {
      return null;
    }

    return { tabType, url, time: Date.now(), designName, appName, id, jvsAppId };
  }

  /**
   * 采集应用名称（用于日志记录）：DOM 抓取，命中干净的单行名时
   * 顺手落库 saveAppIdName（写一次语义，应用改名不回写）
   * @param {string} jvsAppId - 调用方已解析的应用 id（免重复解析 URL）
   * @returns {string} 应用名称
   */
  function collectAppName(jvsAppId) {
    for (const { selector } of APP_NAME_SELECTORS) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const text = el.textContent;
        if (text) {
          const textArray = text
            .trim()
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean);
          if (textArray.length === 1) {
            const appName = textArray[0].split(' ')[0].trim();
            saveAppIdName(jvsAppId, appName);
            return appName;
          }
          if (document.querySelector('.list-item')) {
            return textArray[textArray.length - 3] || textArray[0];
          }
          return textArray[0];
        }
      }
    }
    return '';
  }

  function getAppNameMap() {
    return jvsStorage.get(STORAGE_KEYS.APP_NAME_MAP, {});
  }

  function getAppNameMapCached() {
    return jvsStorage.getCached(STORAGE_KEYS.APP_NAME_MAP, {});
  }

  function getAppIdName(jvsAppId) {
    const appNameMap = getAppNameMapCached();
    return appNameMap[jvsAppId] ?? '';
  }

  // 本会话已确认落库的应用 id：命中直接返回，省去每 tick 全量读回 APP_NAME_MAP
  // （副作用：存储被手动清空后不再自动重建，刷新页面才重新落库）
  const savedAppIds = new Set();

  function saveAppIdName(jvsAppId, appName) {
    if (appName === '复制' || !jvsAppId || !appName) {
      return;
    }

    if (savedAppIds.has(jvsAppId)) {
      return;
    }

    const appNameMap = getAppNameMap();

    if (appNameMap[jvsAppId]) {
      savedAppIds.add(jvsAppId);
      return;
    }

    appNameMap[jvsAppId] = appName;
    appNameMap[appName] = jvsAppId;
    if (jvsStorage.set(STORAGE_KEYS.APP_NAME_MAP, appNameMap)) {
      savedAppIds.add(jvsAppId);
    }
  }

  /**
   * 剪切过期日志
   */
  function cutOverdueLogs(logs, currentTime) {
    for (let i = logs.length - 1; i >= 0; i--) {
      const log = logs[i];
      if (!log.time) {
        logs.splice(i, 1);
        continue;
      }
      if (Math.abs(currentTime - log.time) > CONFIG.LOG_SAVE_DAYS * 24 * 60 * 60 * 1000) {
        logs.splice(i, 1);
      }
    }
    return uniqueLogs(logs);
  }

  /**
   * 获取日志列表（纯读：剪切过期与重复条目，不改动 appName）
   */
  function getLogs() {
    return cutOverdueLogs(jvsStorage.get(STORAGE_KEYS.LOGS, []), Date.now());
  }

  /**
   * 用应用目录补全日志的 appName（仅用于展示，不回写存储）
   */
  function enrichLogsWithAppName(logs) {
    const appNameMap = getAppNameMap();
    logs.forEach((log) => {
      const appName = appNameMap[log.jvsAppId];
      if (appName) log.appName = appName;
    });
    return logs;
  }

  /**
   * 保存日志
   */
  function saveLog(logObj, type) {
    if (!logObj) return;
    logObj.type = type;
    const logList = getLogs();
    logList.push(logObj);
    return jvsStorage.set(STORAGE_KEYS.LOGS, logList);
  }

  /**
   * 日志去重
   */
  function uniqueLogs(logs) {
    const seen = new Set();
    const result = [];
    for (let i = logs.length - 1; i >= 0; i--) {
      const log = logs[i];
      const key = getQueryParamMapping(log.url)['id'] + log.type;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(log);
      }
    }
    return result.reverse();
  }

  /**
   * 格式化时间
   */
  function formatTime(time) {
    const date = new Date(time);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${month}-${day} ${hours}:${minutes}:${seconds}`;
  }

  function getAppModelMap() {
    return jvsStorage.get(STORAGE_KEYS.APP_MODE_MAP, {});
  }

  function getAppModelMapCached() {
    return jvsStorage.getCached(STORAGE_KEYS.APP_MODE_MAP, {});
  }

  /**
   * 采集当前模式：读 DOM 模式项，值变才写入目录（显式的写入口）
   * @returns {string} 模式名，无 .system-list 时空串
   */
  function collectAppMode() {
    const systemList = document.querySelector('.system-list');
    if (!systemList) {
      return '';
    }

    const systemListItems = systemList.querySelectorAll('li');
    for (const systemListItem of systemListItems) {
      const text = systemListItem.innerText;
      if (text.includes('模式')) {
        const mode = text.trim();

        const jvsAppId = getJvsAppId();
        if (jvsAppId) {
          const appModeMap = getAppModelMap();
          if (appModeMap[jvsAppId] !== mode) {
            appModeMap[jvsAppId] = mode;
            jvsStorage.set(STORAGE_KEYS.APP_MODE_MAP, appModeMap);
          }
        }

        return mode;
      }
    }

    return '';
  }

  function getModeFromHistory() {
    const jvsAppId = getJvsAppId();
    if (!jvsAppId) {
      return '';
    }

    return getAppModelMapCached()[jvsAppId];
  }

  /** 当前模式唯一入口：历史目录优先，未命中走 DOM 采集 */
  function currentMode() {
    return getModeFromHistory() || collectAppMode();
  }

  function getModeColor(mode) {
    return MODE_COLORS[mode]?.text ?? 'black';
  }

  /** 按钮整钮随 data-mode 换色的规则，色值全部取自 MODE_COLORS.buttonPlain */
  function buildModeColorCss() {
    return Object.entries(MODE_COLORS)
      .filter(([, palette]) => palette.buttonPlain)
      .map(([mode, { buttonPlain }]) => `
  .button-11ze[data-mode="${mode}"] {
    color: ${buttonPlain.color} !important;
    border-color: ${buttonPlain.borderColor} !important;
  }

  .button-11ze[data-mode="${mode}"]:hover {
    background-color: ${buttonPlain.hoverBackgroundColor} !important;
    border-color: ${buttonPlain.hoverBorderColor} !important;
  }
`)
      .join('');
  }

  /**
   * 倒序取首条命中 matcher 的日志（同 id 可能因 type 不同多条并存，倒序即最新优先）
   * @param {(log: object) => boolean} matcher
   * @param {LogEntry[]} [logs] - 复用调用方已解析的日志（同一 tick 内多次查询只解析一次存储）
   * @returns {object | null}
   */
  function latestLogWhere(matcher, logs = getLogs()) {
    for (let i = logs.length - 1; i >= 0; i--) {
      if (matcher(logs[i])) {
        return logs[i];
      }
    }
    return null;
  }

  /**
   * 从日志或 url 生成跳转链接
   * @param {string} id - 设计 id
   * @param {boolean} isFromUrl - 是否是从 url 中获取
   * @param {LogEntry[]} [logs] - 复用调用方已解析的日志
   * @returns {string | null}
   */
  function getUrlFromLogs(id, isFromUrl, logs) {
    if (!id) {
      return null;
    }

    const log = latestLogWhere((item) => item.id === id, logs);
    if (log) {
      return log.url;
    }

    if (!isFromUrl) {
      return null;
    }

    // http://xxx?id=xxx&xxx
    const url = location.href;
    return url.replace(/id=([^&]*)/, `id=${id}`);
  }

  /**
   * 从日志和 url 生成跳转链接
   * @param {string} logicName - 设计名称
   * @param {string} jvsAppId - 应用 id
   * @returns {string | null}
   */
  function getUrlFromLogsAndUrl(logicName, jvsAppId) {
    if (!logicName) {
      return null;
    }

    const log = latestLogWhere(
      (item) => item.jvsAppId === jvsAppId && item.designName === logicName
    );
    return log ? log.url : null;
  }

  /**
   * 按设计 id 反查设计名（查看逻辑按钮的展示与复制名用）
   * @param {string} id - 设计 id
   * @param {LogEntry[]} [logs] - 复用调用方已解析的日志
   * @returns {string | null}
   */
  function findDesignNameById(id, logs) {
    const log = latestLogWhere((item) => item.id === id, logs);
    return log ? log.designName : null;
  }

  /**
   * 日志表格：文字按原文显示，行内闭包保留打开目标；
   * 模式列按目录条件输出，行倒序、跳过保存类日志
   * @param {LogEntry[]} logs
   * @param {Object<string, string>} appModeMap 应用 id → 模式名
   * @returns {HTMLTableElement}
   */
  function createLogTable(logs, appModeMap) {
    const hasMode = Object.keys(appModeMap).length > 0;
    const table = document.createElement('table');
    table.className = 'table-11ze';

    function addCell(row, tag, text, color) {
      const cell = document.createElement(tag);
      cell.textContent = ' ' + text + ' \u00a0 ';
      if (color) cell.style.color = color;
      row.appendChild(cell);
      return cell;
    }

    const head = document.createElement('thead');
    const header = document.createElement('tr');
    header.className = 'log-11ze-table-tr';
    header.style.backgroundColor = '#eef5fe';
    for (const title of ['时间', ...(hasMode ? ['模式'] : []), '应用', '类型', '名称']) {
      const cell = addCell(header, 'th', title);
      if (title === '类型') cell.style.textAlign = 'center';
    }
    head.appendChild(header);
    table.appendChild(head);

    const body = document.createElement('tbody');

    for (let i = logs.length - 1; i >= 0; i--) {
      const oneLog = logs[i];
      if (oneLog.type === '保存') {
        continue;
      }
      const datetime = formatTime(oneLog.time);
      const currentType = DESIGN_CONFIG[oneLog.tabType] ?? { color: 'red', shortname: '未知' };

      let appName = oneLog.appName;
      if (appName.length > 16) appName = appName.substring(0, 16) + '…';

      const mode = appModeMap[oneLog.jvsAppId] ?? '';
      const modeColor = getModeColor(mode);

      const row = document.createElement('tr');
      row.className = 'log-11ze-table-tr';
      addCell(row, 'td', datetime);
      if (hasMode) addCell(row, 'td', mode.replace('模式', ''), modeColor);
      addCell(row, 'td', appName);
      addCell(row, 'td', currentType.shortname, currentType.color);
      const nameCell = addCell(row, 'td', oneLog.designName, '#1f6fff');
      nameCell.className = 'log-design-name-11ze';
      const openDesign = () => window.open(oneLog.url, '_blank');
      nameCell.addEventListener('click', openDesign);
      nameCell.addEventListener('auxclick', (event) => {
        if (event.button === 1) openDesign();
      });
      body.appendChild(row);
    }

    table.appendChild(body);
    return table;
  }

  // 外点关闭监听器挂在 document 上，注册/摘除必须成对
  let logPopupOutsideClick = null;

  function removeLogPopupOutsideClick() {
    if (logPopupOutsideClick) {
      document.removeEventListener('click', logPopupOutsideClick);
      logPopupOutsideClick = null;
    }
  }

  /** 弹窗定位：跟随日志栏，下方放不下就翻到上方，左右不出视口（打开与拖拽跟随时共用） */
  function positionLogPopup(popup) {
    const container = document.getElementById('ze-jvs-log-container');
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const { clientWidth, clientHeight } = getViewportSize();
    const gap = CONFIG.LOG_BAR.popupGap;

    const roomBelow = clientHeight - rect.bottom - gap;
    const roomAbove = rect.top - gap;
    // 先清内联上限再量：上次收高会压低 offsetHeight，拿被压过的高度比剩余空间会误判「放得下」
    popup.style.maxHeight = '';
    // 下方放得下就向下；放不下挑更宽裕的一侧（平手向下）
    const below = roomBelow >= popup.offsetHeight || roomBelow >= roomAbove;
    const room = below ? roomBelow : roomAbove;
    if (popup.offsetHeight > room) {
      // 所在一侧放不下：按剩余空间收高，表格在弹窗内滚动
      popup.style.maxHeight = room + 'px';
    }
    popup.style.top = below ? rect.bottom + gap + 'px' : '';
    popup.style.bottom = below ? '' : clientHeight - rect.top + gap + 'px';
    popup.style.right = Math.min(Math.max(clientWidth - rect.right, 0), clientWidth - popup.offsetWidth) + 'px';
  }

  /**
   * 显示日志弹窗
   */
  function showLogPopup() {
    const popupId = '11ze-jvs-log-popup';
    const oldPopup = document.getElementById(popupId);
    if (oldPopup) {
      oldPopup.remove();
      removeLogPopupOutsideClick();
      return;
    }

    const logs = enrichLogsWithAppName(getLogs());
    const appModeMap = getAppModelMap();

    const popup = document.createElement('div');
    popup.className = 'popup-11ze';
    popup.id = popupId;
    popup.appendChild(createLogTable(logs, appModeMap));
    // 入 DOM 后才量得到弹窗尺寸，定位必须在挂载之后
    document.body.appendChild(popup);
    positionLogPopup(popup);

    logPopupOutsideClick = function closePopupOnOutsideClick(event) {
      if (!popup.contains(event.target) && !event.target.closest('#ze-jvs-log-container')) {
        popup.remove();
        removeLogPopupOutsideClick();
      }
    };
    document.addEventListener('click', logPopupOutsideClick);
  }

  // 拖拽把手十字箭头，stroke 走 currentColor 跟随按钮字色
  const MOVE_SVG =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>';

  // 容器带 data-mode 身份键走 ensureInjected：同键复用、键变原位重建；
  // 按钮自身的 data-mode 是换色 CSS 钩子（.button-11ze[data-mode]），两者各司其职
  function updateLogButton(mode) {
    ensureInjected({
      host: document.body,
      find: '#ze-jvs-log-container',
      keyAttr: 'data-mode',
      key: mode || '',
      mount() {
        const button = createButton({
          text: '日志',
          id: 'ze-jvs-log-button',
          dataset: { 'data-mode': mode || '' },
        });

        if (mode) {
          const prefix = document.createElement('span');
          prefix.textContent = mode;
          prefix.style.marginRight = '6px';
          button.prepend(prefix);
        }

        Utils.setStyles(button, {
          fontSize: '14px',
        });

        button.addEventListener('click', (event) => {
          event.stopPropagation();
          showLogPopup();
        });

        const handle = document.createElement('div');
        handle.className = 'drag-handle-11ze';
        handle.innerHTML = MOVE_SVG;

        const container = document.createElement('div');
        container.id = 'ze-jvs-log-container';
        container.setAttribute('data-mode', mode || '');
        Utils.setStyles(container, {
          position: 'fixed',
          top: CONFIG.LOG_BAR.top + 'px',
          right: CONFIG.LOG_BAR.right + 'px',
          zIndex: '9998',
          display: 'flex',
          alignItems: 'stretch',
          transition: 'transform 0.2s ease',
          // 在视口外时可用宽度为负，不禁止换行「日志」会折成两行、拉回后恢复不了
          whiteSpace: 'nowrap',
        });
        container.appendChild(button);
        container.appendChild(handle);

        makeDraggable(handle, container, {
          onMove() {
            const popup = document.getElementById('11ze-jvs-log-popup');
            if (popup) {
              positionLogPopup(popup);
            }
          },
        });
        document.body.appendChild(container);
        return container;
      },
    });
  }

  /** 窗口缩放（开合开发者工具、改窗口、调缩放）后把越界的日志栏拉回视口；界内不动，弹窗开着则跟着归位 */
  function keepLogButtonInView() {
    const container = document.getElementById('ze-jvs-log-container');
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const viewport = getViewportSize();
    const currentRight = viewport.clientWidth - rect.right;
    const { top, right } = clampToViewport(rect.top, currentRight, rect.height, rect.width, viewport);
    if (top !== rect.top) container.style.top = top + 'px';
    if (right !== currentRight) container.style.right = right + 'px';
    const popup = document.getElementById('11ze-jvs-log-popup');
    if (popup) positionLogPopup(popup);
  }

  /**
   * 绑定保存按钮点击事件
   */
  function bindSaveButton() {
    const attrName = 'log-save-bound-11ze';
    const saveButton = document.querySelector(
      '#app > div > div > div.design-header-box > div.header-right > button',
    );
    if (!saveButton || Utils.isMarked(saveButton, attrName)) return;

    Utils.mark(saveButton, attrName);
    saveButton.addEventListener('click', () => {
      const newLog = createLogEntry();
      if (newLog) saveLog(newLog, '保存');
    });
  }

  /**
   * 构建待保存的日志条目，appName 过长或与设计名相同时回退为存储中的应用名
   * @returns {LogEntry | null} 数据不完整时返回 null
   */
  function buildLogForSave() {
    const newLog = createLogEntry();
    if (!newLog) {
      return null;
    }
    if (newLog.appName.length > 100 || newLog.appName === newLog.designName) {
      newLog.appName = getAppIdName(newLog.jvsAppId);
    }
    return newLog;
  }

  /**
   * 保存当前页面日志（页面身份或名称变化时落库，由调度器的键对比控制）
   * payload 携带 probe 构建好的日志条目，apply 直存不再二次构建
   */
  const saveCurrentLogOperation = {
    name: 'saveCurrentLog',
    probe() {
      const newLog = buildLogForSave();
      // 名称相同也可能是不同设计；身份变化与改名都须触发记录
      return newLog
        ? {
            key: [newLog.jvsAppId, newLog.id, newLog.tabType, newLog.designName, newLog.appName].join('\u0000'),
            payload: newLog,
          }
        : null;
    },
    apply(newLog) {
      if (newLog) {
        return saveLog(newLog, '打开');
      }
    },
  };

  /**
   * 更新日志按钮（键 = 容器在否 + 当前模式；容器在而模式未变时由
   * ensureInjected 的身份键比对吸收，不必在 probe 里重复细判）
   * payload 携带 probe 读到的模式，apply 不再重取
   */
  const updateLogButtonOperation = {
    name: 'updateLogButton',
    probe() {
      const mode = currentMode();
      const existContainer = document.getElementById('ze-jvs-log-container');
      return { key: existContainer ? mode : 'missing', payload: mode };
    },
    apply: updateLogButton,
  };

  const TAB_DESIGN_RETRY_MS = CONFIG.TIMER_INTERVAL;
  const TAB_DESIGN_CONFIRM_MS = CONFIG.TIMER_INTERVAL * 2;
  const TAB_DESIGN_MAX_ATTEMPTS = 6;
  const tabDesignStates = new WeakMap();
  const tabDesignNavBound = new WeakSet();

  function isTabDesignActive(element) {
    return Boolean(
      element.classList?.contains?.('is-active') ||
        element.getAttribute?.('aria-selected') === 'true',
    );
  }

  /**
   * 在设计页面自动点击 tab，如【表单设计】
   * 元素级状态按 200ms 节奏重试、稳定激活 400ms 后结束；
   * 避免事件驱动下相邻 rAF 瞬间耗尽点击次数或被异步初始化重置回首个 tab
   */
  function enterTabDesign() {
    const element = document.querySelector('#tab-design');
    if (!element) {
      return;
    }

    let state = tabDesignStates.get(element);
    if (!state) {
      state = { attempts: 0, lastClickAt: 0, activeSince: 0, done: false };
      tabDesignStates.set(element, state);
    }
    if (state.done) {
      return;
    }

    const nav = element.closest?.('.el-tabs__nav') || element.parentElement;
    if (nav && !tabDesignNavBound.has(nav)) {
      tabDesignNavBound.add(nav);
      nav.addEventListener?.(
        'click',
        (event) => {
          const current = tabDesignStates.get(element);
          if (
            current &&
            event?.isTrusted &&
            event.target !== element &&
            !element.contains?.(event.target)
          ) {
            current.done = true;
          }
        },
        true,
      );
    }

    const now = Date.now();
    if (isTabDesignActive(element)) {
      if (state.activeSince === 0) {
        state.activeSince = now;
      }
      const stableMs = now - state.activeSince;
      if (stableMs >= TAB_DESIGN_CONFIRM_MS) {
        state.done = true;
        return;
      }
      scheduleDeferredTick(TAB_DESIGN_CONFIRM_MS - stableMs);
      return;
    }

    state.activeSince = 0;
    if (state.attempts >= TAB_DESIGN_MAX_ATTEMPTS) {
      state.done = true;
      return;
    }
    const elapsed = now - state.lastClickAt;
    if (state.attempts > 0 && elapsed < TAB_DESIGN_RETRY_MS) {
      scheduleDeferredTick(TAB_DESIGN_RETRY_MS - elapsed);
      return;
    }

    element.click();
    notifySiteAction();
    state.attempts += 1;
    state.lastClickAt = now;
    scheduleDeferredTick(TAB_DESIGN_RETRY_MS);
  }

  /**
   * 调整界面、组件样式
   */
  function adjustInterfaceAndComponentStyle() {
    // 旧版 JVS，逻辑设计，所有在用可拖拽组件，改颜色
    paintComponents('div.jvs-rule-node.ef-node-container.jtk-droppable', 'innerText');

    // 新版 JVS，逻辑设计，所有在用可拖拽组件，改颜色（类型名取自节点组件数据）
    paintComponents('.jvs-rule-node.ef-node-container', 'textContent', newNodeTypeText);

    // 设置侧边栏可选组件的颜色
    paintComponents('.getItem', 'innerText');

    // 表单设计，组件的名称全部显示出来
    showFormDesignComponentNames();
  }

  /**
   * 表单设计组件名常显：给画布组件挂常显类（CSS 见 JVS_STYLES）
   * 新版（edf-ui）draggable 在 .formitem2 父级，站点仅 hover 藏 .type-name；
   * 旧版（jvs-ui）draggable 在 .formitem2 本体，站点默认藏整条 .handle-btn。
   * 两版各挂各的类：旧版不挂 active-formitem2——其 display:block 会把旧版
   * 部分 inline 的 type-name 强改变排版
   */
  function showFormDesignComponentNames() {
    const formComponents = document.querySelectorAll('.formitem2');
    for (const component of formComponents) {
      if (component.parentElement?.getAttribute('draggable')) {
        if (!component.classList.contains('active-formitem2')) {
          component.classList.add('active-formitem2');
        }
      } else if (component.getAttribute('draggable')) {
        if (!component.classList.contains('active-formitem2-handle')) {
          component.classList.add('active-formitem2-handle');
        }
      }
    }
  }

  /**
   * 给选择器命中的组件按类型上色（背景 + 边框）
   * @param {string} selector - 组件选择器
   * @param {'innerText' | 'textContent'} textProperty - 参与匹配的文本属性
   * @param {(component: HTMLElement) => string} [typeText] - 接在 DOM 文本后的类型文本（如取自宿主数据）
   */
  function paintComponents(selector, textProperty, typeText) {
    const components = document.querySelectorAll(selector);
    for (const component of components) {
      const text = (component[textProperty] + ' ' + (typeText ? typeText(component) : '')).trim();
      for (const typeToColor of COMPONENT_TYPE_COLORS) {
        if (typeToColor.types.some((t) => text.includes(t))) {
          // 颜色没变就不写 style：每 tick 轮询下省掉重复的样式重算
          if (component.dataset.paintColor !== typeToColor.color) {
            component.dataset.paintColor = typeToColor.color;
            component.style.backgroundColor = typeToColor.color;
            component.style.borderColor = typeToColor.color;
          }
          break;
        }
      }
    }
  }

  /**
   * 新版逻辑设计节点的类型文本，接在 DOM 文本后参与匹配
   * 节点自身文字只有可改的实例名，组件类型名不在 DOM 里——hover 一次才有颜色的根因；
   * 类型名与说明从节点组件的数据里现读（说明文字 hover 后会出现在弹层里，
   * 一并纳入，hover 前后判色一致），结构对不上返回空串（退回只按 DOM 文本匹配）。
   * 带 jtk-droppable 的是旧版节点（类名同样命中新版选择器），不给——旧版只按 DOM 文本匹配
   * @param {HTMLElement} component
   * @returns {string}
   */
  function newNodeTypeText(component) {
    if (component.classList.contains('jtk-droppable')) {
      return '';
    }
    const data = component.__vue__?.$props?.itemData?.node?.data;
    return [data?.functionName, data?.explain].filter((text) => typeof text === 'string').join(' ');
  }

  /**
   * 从页头 HTML 提取名称文本：先剥掉 svg 图标，需要时再跨过 center 样式锚点，
   * 最后截掉尾部标签；解析不出（无 </svg> 或锚点）返回 null，由调用方试下一个元素
   * @param {string} html
   * @param {boolean} hasCenterAnchor
   * @returns {string | null}
   */
  function headerTextFromHtml(html, hasCenterAnchor) {
    let text = html.split('</svg>')[1];
    if (!text) {
      return null;
    }
    if (hasCenterAnchor) {
      text = text.split('center;">')[1];
      if (!text) {
        return null;
      }
    }
    return text.split('<')[0].trim();
  }

  /**
   * 获取应用名称或设计名称，用于设置浏览器标签页 title
   * @returns {string}
   */
  function getNewTabTitle() {
    // 逻辑设计的设计名称 selector，取值函数覆盖不到，单独查询
    const title = document.querySelector(
      '#app > div > div > div.design-header-box > div.header-left > span:nth-child(3)',
    );

    if (title) {
      return title.textContent.trim();
    }

    for (const { selector, collectOnly, crossAnchor } of APP_NAME_SELECTORS) {
      if (collectOnly) {
        continue;
      }
      for (const el of document.querySelectorAll(selector)) {
        const html = el.innerHTML;
        if (!html.includes('<')) {
          return html.trim();
        }

        // crossAnchor 条目（新版列表/表单设计页头）多一层 center 样式锚点要跨过
        const text = headerTextFromHtml(html, crossAnchor);
        if (text !== null) {
          return text;
        }
      }
    }

    if (location.href.includes('doc.html')) {
      return '接口文档';
    }

    return '';
  }

  /**
   * 修改浏览器标签页标题
   */
  function changeTitle() {
    function getEnvironment() {
      const url = location.href;

      for (let i = 0; i < CONFIG.ENV_LIST.length; i++) {
        if (url.includes(CONFIG.ENV_LIST[i].ip)) {
          return CONFIG.ENV_LIST[i].env;
        }
      }
      return '';
    }

    const newTabTitle = getNewTabTitle();
    const tabType = getTabType();

    function changeFavicon(iconURL) {
      const links = document.querySelectorAll("link[rel*='icon']");

      links.forEach(function (link) {
        if (link.href !== iconURL) link.href = iconURL;
      });
    }

    // collectAppMode 有写副作用（模式目录值变即写），非设计页须每 tick 调，不能上提
    let title;
    if (tabType) {
      title = newTabTitle;
    } else {
      const prefix = collectAppMode() || getEnvironment();
      title = prefix + '｜' + (newTabTitle || '未打开应用');
    }

    if (document.title !== title) document.title = title;
    if (tabType) {
      changeFavicon(ICONS[tabType]);
    }
  }

  /**
   * 逻辑设计，在组件右边显示执行时间
   */
  function showNodeExecTime() {
    const nodes = document.querySelectorAll(
      '.el-icon-circle-check.el-node-state-success.el-popover__reference',
    );

    // 在 aria-describedby 属性有 id
    for (const node of nodes) {
      const id = node.getAttribute('aria-describedby');
      if (!id) {
        continue;
      }

      const timeDomId = id + '-time-11ze';

      const resultPopover = document.getElementById(id);
      const resultText = resultPopover?.querySelector('div > h4 > span > span');
      const resultTextContent = resultText?.textContent.trim();
      if (!resultPopover || !resultText || !resultTextContent) {
        document.getElementById(timeDomId)?.remove();
        continue;
      }

      // 键=结果文本：耗时变化时移除旧标注重建
      ensureInjected({
        host: node.parentNode,
        find: '#' + timeDomId,
        keyAttr: 'exec-time-11ze',
        key: resultTextContent,
        mount() {
          const span = document.createElement('span');
          span.id = timeDomId;
          span.setAttribute('exec-time-11ze', resultTextContent);
          span.textContent = resultTextContent;
          span.style.position = 'absolute';
          span.style.right = '-40px';
          span.style.color = 'red';
          span.style.pointerEvents = 'none';
          node.parentNode.appendChild(span);
          return span;
        },
      });
    }
  }

  /** 取文本含 textPart 的表单 label 列表（逻辑按钮群的宿主） */
  function findLogicLabels(textPart) {
    return [...document.querySelectorAll('.el-form-item__label')].filter((label) =>
      label.innerText.includes(textPart),
    );
  }

  /**
   * 逻辑设计，检查到【逻辑调用】组件时，自动添加一个按钮用于查看对应的逻辑设计
   */
  function addButtonToOpenNewLogicDesign() {
    const labels = findLogicLabels('逻辑引擎远程调用');
    if (!labels.length) {
      return;
    }

    // 每 tick 只解析一次日志，循环内各查询共用
    const logs = getLogs();
    for (const label of labels) {
      const logicKey = label.nextElementSibling.querySelector('.el-input__inner').title;
      const newUrl = getUrlFromLogs(logicKey, true, logs);
      if (!newUrl) {
        _clearLogicButtons(label);
        continue;
      }

      // 按日志反查逻辑名（展示与复制名用），键用逻辑 id
      const logicName = findDesignNameById(logicKey, logs) ?? '';

      _createOpenLogicButton(label, logicKey, logicName, () => window.open(newUrl, '_blank'));
    }
  }

  // 获取选中的逻辑名称
  function _getSelectedLogicName() {
    const logicNameElements = document.querySelectorAll(
      '.el-scrollbar__view.el-select-dropdown__list > .el-select-dropdown__item.selected > span',
    );
    let logicName = null;
    for (const nameElement of logicNameElements) {
      const text = nameElement.innerText.trim();
      if (['string', '公式'].includes(text)) {
        continue;
      }
      if (!logicName || text.length > logicName.length) {
        logicName = text;
      }
    }
    return logicName;
  }

  /**
   * 创建查看按钮（工厂函数）
   * @param {Element} target - 宿主 label
   * @param {string} key - 按钮身份键（target-key，可为逻辑 id 或逻辑名）
   * @param {string} name - 展示与复制名跟随的逻辑名
   * @param {Function} onClick
   */
  function _createOpenLogicButton(target, key, name, onClick) {
    _createLogicNameDisplay(target, name);

    const button = ensureInjected({
      host: target,
      find: '.ze-look-logic-button',
      keyAttr: 'target-key',
      key,
      mount() {
        const newButton = createButton({
          text: '查看',
          className: 'ze-look-logic-button',
          dataset: { 'target-key': key },
          onClick,
        });
        target.appendChild(newButton);
        return newButton;
      },
    });

    _createCopyNameButton(target, name);
    return button;
  }

  // 移除查看逻辑按钮
  function _removeLookLogicButton(target) {
    const buttonClass = 'ze-look-logic-button';
    const existedButton = target.querySelector('.' + buttonClass);
    if (existedButton) {
      existedButton.remove();
    }
    _createLogicNameDisplay(target, null);
  }

  // 逻辑按钮组的清理对：移除查看按钮，复制按钮置空（名字未知时不建）
  function _clearLogicButtons(label) {
    _removeLookLogicButton(label);
    _createCopyNameButton(label, null);
  }

  // 检查 logicName 是否变化，如变化则移除旧按钮并返回是否需要继续处理
  function _updateButtonsIfNeeded(label) {
    const existedButton = label.querySelector('.ze-look-logic-button');
    const existedLogicName = existedButton?.getAttribute('target-key') || null;
    const logicName = _getSelectedLogicName();

    // 如果 logicName 没变化，跳过处理
    if (logicName === existedLogicName) {
      return null;
    }

    // 没有逻辑名称或发生变化时，移除旧按钮
    _clearLogicButtons(label);
    return logicName;
  }

  // 创建逻辑名称展示（只读，工厂函数）
  function _createLogicNameDisplay(target, logicName) {
    const displayClass = 'ze-logic-name-display';
    return ensureInjected({
      host: target,
      find: '.' + displayClass,
      keyAttr: 'logic-name-11ze',
      key: logicName,
      mount() {
        if (!logicName) return null;
        const span = document.createElement('span');
        span.className = displayClass;
        span.textContent = logicName;
        span.setAttribute('logic-name-11ze', logicName);
        target.appendChild(span);
        return span;
      },
    });
  }

  /**
   * 「复制」按钮注入内核：身份键 = 待复制文本，键异重建；文本空或 allow=false
   * 时只清不建（键异路径旧按钮已移除，保持「移除后可不建」语义）
   * @param {Object} spec
   * @param {Element | Document | null} spec.host - ensureInjected 的宿主
   * @param {string} spec.find - 已注入按钮 selector
   * @param {string} spec.keyAttr - 身份属性名，同时写进按钮 dataset
   * @param {string} spec.name - 待复制文本（身份键）
   * @param {Object} [spec.buttonOptions] - createButton 差异项（className/id/type）
   * @param {boolean} [spec.allow=true] - false 时拒绝注入
   * @param {(button: HTMLButtonElement) => void} spec.place - 挂载到 DOM
   */
  function _injectCopyButton({ host, find, keyAttr, name, buttonOptions = {}, allow = true, place }) {
    return ensureInjected({
      host,
      find,
      keyAttr,
      key: name,
      mount() {
        if (!name || !allow) return null;
        const copyButton = createButton({
          text: '复制',
          ...buttonOptions,
          dataset: { [keyAttr]: name },
          onClick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            Utils.copyToClipboard(name, copyButton);
          },
        });
        place(copyButton);
        return copyButton;
      },
    });
  }

  // 创建复制按钮（工厂函数）
  function _createCopyNameButton(target, logicName) {
    return _injectCopyButton({
      host: target,
      find: '.ze-copy-logic-name-button',
      keyAttr: 'target-logic-name',
      name: logicName,
      buttonOptions: { className: 'ze-copy-logic-name-button', type: 'default' },
      place: (copyButton) => target.appendChild(copyButton),
    });
  }

  /**
   * 新版逻辑嵌套组件，检查到【选择逻辑引擎】时，自动添加一个按钮用于查看对应的逻辑设计
   * 回退梯子：先从日志反查链接，查不到再点开左上角逻辑列表按名匹配
   */
  function addButtonToOpenNewLogicDesignForNestedLogic() {
    const labels = findLogicLabels('选择逻辑引擎');

    for (const label of labels) {
      const logicName = _updateButtonsIfNeeded(label);
      if (!logicName) {
        continue;
      }

      const newUrl = getUrlFromLogsAndUrl(logicName, getJvsAppId());
      if (newUrl) {
        _createOpenLogicButton(label, logicName, logicName, () => window.open(newUrl, '_blank'));
        return;
      }

      _openLogicDesignFromRuleList(labels);
      return;
    }
  }

  /**
   * 回退梯子第二级：点开左上角逻辑列表，按名匹配跳转。
   * 点击的是「设计」按钮——点「引用」会引用设计覆盖当前逻辑设计，自动保存，不可逆
   */
  function _openLogicDesignFromRuleList(labels) {
    const otherRuleListIcon = document.querySelector('.rule-list-icon');
    if (!otherRuleListIcon) {
      return;
    }
    if (!Utils.isMarked(otherRuleListIcon, 'check-logic-design-rule-list-icon-11ze')) {
      // 点击后才有逻辑列表
      otherRuleListIcon.click();
      otherRuleListIcon.click();
      notifySiteAction();
    }
    Utils.mark(otherRuleListIcon, 'check-logic-design-rule-list-icon-11ze');

    const otherRuleList = document.querySelectorAll('.other-rule-list > .list-box > .list-item');

    for (const label of labels) {
      const logicName = _updateButtonsIfNeeded(label);
      if (!logicName) {
        continue;
      }

      for (const otherRule of otherRuleList) {
        const otherRuleText = otherRule?.textContent?.trim();
        if (!otherRuleText) {
          continue;
        }

        if (otherRuleText === logicName) {
          _createOpenLogicButton(label, logicName, logicName, () => {
            const desginButtons = otherRule
              .querySelector('.list-item-tool')
              .querySelectorAll('div.el-tooltip');
            if (desginButtons.length === 2) {
              desginButtons[0].click();
            }
          });
          return;
        }
      }
    }
  }

  // 新版 JVS，在逻辑设计名称旁边添加复制按钮
  function addButtonToCopyDesignName() {
    // 逻辑设计
    let designName = document.querySelector(
      '#app > div > div > div.design-header-box > div.header-left > span',
    );
    if (!designName) {
      // 表单设计
      designName = document.querySelector(
        '#app > div > div > div:nth-child(1) > div.design-header-box > div.header-left > span',
      );
    }

    if (designName) {
      const designNameText = designName.innerText.trim();

      _injectCopyButton({
        host: document,
        find: '#copy-design-name-button-11ze',
        keyAttr: 'design-name-11ze',
        name: designNameText,
        // 名称旁无 use 图标（编辑态图标）时不注入；键异时旧按钮已移除
        allow: !!designName.querySelector('use'),
        buttonOptions: { id: 'copy-design-name-button-11ze' },
        place: (copyButton) =>
          designName.parentNode.insertBefore(copyButton, designName.nextSibling),
      });
    }
  }

  /**
   * 新版 JVS，添加按钮复制组件名称
   */
  function addButtonToCopyComponentName() {
    const componentName = document.querySelector('#node_detailpannel > h4 > div > span');
    if (!componentName) {
      return;
    }

    // 不在旧版加按钮，如果父级有子元素 el-icon-document-copy，则 return
    if (componentName.parentNode.querySelector('.el-icon-document-copy')) {
      STATE.skipCopyComponentButton = true;
      return;
    }

    // 单向闩锁有意不复位：旧版站点图标消失后也不再注入（会话内判定一次即定）
    if (STATE.skipCopyComponentButton) {
      return;
    }

    const componentNameText = componentName.innerText.trim();

    _injectCopyButton({
      host: document,
      find: '#copy-component-name-button-11ze',
      keyAttr: 'component-name-11ze',
      name: componentNameText,
      buttonOptions: {
        id: 'copy-component-name-button-11ze',
        className: 'ze-copy-component-name-button',
      },
      place: (copyButton) =>
        componentName.parentNode.insertBefore(copyButton, componentName.nextSibling),
    });
  }

  /**
   * 逻辑设计，添加按钮一键清空所有字段
   */
  function addButtonToClearAllFields() {
    const boxes = document.querySelectorAll('.data-model-box');

    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      ensureInjected({
        host: box,
        find: '#clear-all-fields-button-11ze' + i,
        mount() {
          const button = createButton({
            text: '清空',
            id: 'clear-all-fields-button-11ze' + i,
            onClick: () => {
              const ps = box.querySelectorAll('p');
              for (let i = ps.length - 1; i >= 0; i--) {
                const el = ps[i];
                if (el.querySelector('.delete-icon-button')) {
                  el.querySelector('.delete-icon-button > span').click();
                }

                if (el.querySelector('.el-icon-delete')) {
                  el.querySelector('.el-icon-delete').click();
                }
              }
            },
          });
          box.insertBefore(button, box.firstChild);
          return button;
        },
      });
    }
  }

  /**
   * 在列表表单列表的 id 旁边添加查看按钮
   */
  function addButtonToOpenNewFormOrListDesign() {
    // 列表设计页面也有元素，得排除
    const tabType = getTabType();
    if (tabType === '列表设计') {
      return;
    }

    const selector =
      'div.table-body-box > div > div.el-table__body-wrapper.is-scrolling-none > table > tbody > tr > td:nth-child(2) > div > span > span > div';
    const elements = document.querySelectorAll(selector);
    let logsCache;

    for (const element of elements) {
      const designId = element.innerText.trim();
      if (!designId) {
        continue;
      }

      // 行级标记是性能闩锁：未标记的行才扫日志，避免每 tick 全表重查
      if (Utils.isMarked(element, 'form-added-button-11ze')) {
        continue;
      }

      element.style.whiteSpace = 'normal';

      // 一个 tick 只解析一次日志，行循环复用；全部行都已标记时不解析
      logsCache ??= getLogs();
      const targetUrl = getUrlFromLogs(designId, false, logsCache);
      if (!targetUrl) {
        continue;
      }

      const targetElement =
        element.parentElement.parentElement.parentElement.parentElement.parentElement.querySelector(
          'td:nth-child(5) > div > div',
        );
      const mounted = ensureInjected({
        host: targetElement,
        find: '#open-new-form-or-list-design-button-11ze',
        mount() {
          const copyButton = createButton({
            text: '查看',
            id: 'open-new-form-or-list-design-button-11ze',
            onClick: () => window.open(targetUrl, '_blank'),
          });
          targetElement.appendChild(copyButton);
          return copyButton;
        },
      });
      if (mounted) {
        Utils.mark(element, 'form-added-button-11ze');
      }
    }
  }

  /**
   * 自动展开表单设计所有组件设置
   */
  function expandFormDesignAllComponentSettings() {
    // 表单设计
    const tabType = getTabType();
    if (tabType !== '表单设计') {
      return;
    }

    // 文字标题元素跟展开内容元素同级
    const wraps = document.querySelectorAll('.el-collapse-item > .el-collapse-item__wrap');
    for (const wrap of wraps) {
      if (Utils.isMarked(wrap, 'bottom-body-checked-11ze')) {
        continue;
      }

      const text = wrap.parentElement.innerText.trim();
      if (['设置', '扩展', '功能', '校验'].some((t) => text.includes(t))) {
        wrap.style.display = 'block';
      }

      Utils.mark(wrap, 'bottom-body-checked-11ze');
    }
  }

  /** 平台首页路由：enterAppCenter 靠它判定首页，syncAppCenterUrl 靠它回写地址栏 */
  const HOME_ROUTE = '#/wel/index';

  /**
   * 首次进入平台首页时自动进入应用中心
   */
  function enterAppCenter() {
    const selector =
      '#app > div > div > div.jvs-tags > div > div > div.top-nav > ul > li:nth-child(2) > span';
    const element = document.querySelector(selector);
    if (
      element &&
      element.innerText === '应用中心' &&
      location.href.includes(HOME_ROUTE) &&
      !Utils.isMarked(element, 'app-center-clicked-11ze')
    ) {
      element.click();
      notifySiteAction();
      Utils.mark(element, 'app-center-clicked-11ze');
    }
  }

  /**
   * 新版应用中心不写 hash，地址栏停留在进站前路由；
   * 显示应用中心时统一替换成首页路由，刷新后 enterAppCenter 自动点击才能衔接上。
   * replaceState 不触发 hashchange，页面不动；旧版容器不同，天然不处理
   */
  function syncAppCenterUrl() {
    if (!location.hash.includes(HOME_ROUTE) && document.querySelector('.app-page')) {
      history.replaceState(null, '', HOME_ROUTE);
    }
  }

  /**
   * 高亮应用中心的应用
   */
  // 卡片名缓存：同一卡片节点只读一次 innerText（强制布局读），跨 tick 存活；
  // 卡片随列表重建自动失效（键是节点本身）；应用改名而节点复用时读到旧名——
  // 名单里存的也是旧名，星标语义不变
  const cardTextCache = new WeakMap();
  let lastMarkedAppsList = null;
  let lastMarkedAppsSet = new Set();

  function highlightApps() {
    const starClass = 'ze-star-btn';
    const markedClass = 'ze-marked';

    const STAR_SVG =
      '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>';

    // 每次现读存储：点击闭包不持有列表快照，多标签页同开不会互相覆盖
    function getMarkedApps() {
      return jvsStorage.get(STORAGE_KEYS.HIGHLIGHT_APPS, []);
    }

    function getMarkedAppsSet() {
      const list = jvsStorage.getCached(STORAGE_KEYS.HIGHLIGHT_APPS, []);
      if (list !== lastMarkedAppsList) {
        lastMarkedAppsList = list;
        lastMarkedAppsSet = new Set(Array.isArray(list) ? list : []);
      }
      return lastMarkedAppsSet;
    }

    function handle(nodes) {
      const markedSet = getMarkedAppsSet();
      // 如果在标记列表中，就点亮星标
      nodes.forEach((n) => {
        const star = n.querySelector(`.${starClass}`);
        if (!star) {
          return;
        }

        const marked = markedSet.has(getNodeText(n));
        if (star.classList.contains(markedClass) !== marked) {
          star.classList.toggle(markedClass, marked);
        }
        const nextPressed = String(marked);
        if (star.getAttribute('aria-pressed') !== nextPressed) {
          star.setAttribute('aria-pressed', nextPressed);
        }
      });
    }

    function getNodeText(node) {
      let text = cardTextCache.get(node);
      if (text === undefined) {
        text = node.querySelector('div > div > div > p').innerText.trim();
        cardTextCache.set(node, text);
      }
      return text;
    }

    function handleClickNode(node) {
      const text = getNodeText(node);
      const markedApps = getMarkedApps();

      if (markedApps.includes(text)) {
        markedApps.splice(markedApps.indexOf(text), 1);
      } else {
        markedApps.push(text);
      }
      jvsStorage.set(STORAGE_KEYS.HIGHLIGHT_APPS, markedApps);
    }

    function main() {
      const containerSelector = '.application';

      // 找到相关数据项，不存在就结束
      const nodes = [...document.querySelectorAll(containerSelector)];
      if (!nodes.length) return;

      // 注入星标按钮：平时隐藏，悬停卡片浮现，点击切换标记
      nodes.forEach((n) => {
        ensureInjected({
          host: n,
          find: '.' + starClass,
          mount() {
            const star = document.createElement('button');
            star.type = 'button';
            star.className = starClass;
            star.title = '星标应用';
            star.setAttribute('aria-label', '星标应用');
            star.innerHTML = STAR_SVG;
            star.addEventListener('click', (event) => {
              event.stopPropagation();
              handleClickNode(n);
              // 立即刷新当前卡片，不等自动轮询
              handle([n]);
            });
            n.appendChild(star);
            return star;
          },
        });
      });

      // 渲染
      handle(nodes);
    }

    main();
  }

  /**
   * 应用中心「只看星标」过滤开关
   * JS 只产出 body class 这一个事实，卡片/空组隐藏与空态提示全由 CSS :has() 驱动；
   * 状态现读存储（多标签页同开自动一致），离开应用中心时清理 body class。
   * 新版应用中心容器是 .app-page，旧版是 .jvs-layout-tempOpen 下的 .template-content-box，
   * 按钮排进顶部不滚动的搜索行（旧版筛选行 flex 内、新版 .search-input 所在列），
   * 挂进行内元素随 SPA 路由切换销毁
   */
  function filterStarredApps() {
    const btnClass = 'ze-star-filter-btn';
    const bodyClass = 'ze-star-filter-on';

    function isFilterOn() {
      return jvsStorage.getCached(STORAGE_KEYS.STARRED_FILTER, false);
    }

    function syncFilterState(btn = document.querySelector('.' + btnClass)) {
      const on = isFilterOn();
      if (document.body.classList.contains(bodyClass) !== on) {
        document.body.classList.toggle(bodyClass, on);
      }
      if (btn && btn.getAttribute('aria-pressed') !== String(on)) {
        btn.setAttribute('aria-pressed', on);
      }
    }

    const appPage =
      document.querySelector('.app-page') ??
      document.querySelector('.jvs-layout-tempOpen > .template-content-box');
    if (!appPage) {
      // 开关按钮是页面容器子节点，随 SPA 路由切换销毁；body class 要手动清
      document.body.classList.remove(bodyClass);
      return;
    }

    // 旧版筛选行（全部分类 + 搜索框）是静态标记、挂载即渲染；新版搜索框在顶部搜索行
    // （.search-input 所在列），与卡片滚动区分离、滚动不消失。卡片列表由异步数据 v-for、
    // 晚于筛选行出现。提示只在第一张卡出现后插进其父级（卡片流开头），卡片没出来就等
    // 下一个 tick（host 缺失守卫）——往容器 prepend 会把提示顶到筛选行上方
    const filterBar = appPage.querySelector('.filter-bar');
    const firstCard = appPage.querySelector('.application');
    const tipHost = filterBar ? firstCard?.parentElement : appPage;
    ensureInjected({
      host: tipHost,
      find: '.ze-star-empty-tip',
      mount() {
        const tip = document.createElement('div');
        tip.className = 'ze-star-empty-tip';
        tip.innerText = '暂无星标应用（悬停应用卡片点亮 ★）';
        tipHost.prepend(tip);
        return tip;
      },
    });
    // 按钮与提示同理走 host 缺失守卫：新版搜索行晚渲染就等下一个 tick
    const btnHost = filterBar ?? document.querySelector('.search-input')?.parentElement;
    const btn = ensureInjected({
      host: btnHost,
      find: '.' + btnClass,
      mount() {
        const created = document.createElement('button');
        created.className = btnClass;
        created.type = 'button';
        created.innerText = '★ 只看星标';
        created.addEventListener('click', () => {
          jvsStorage.set(STORAGE_KEYS.STARRED_FILTER, !isFilterOn());
          syncFilterState();
        });
        btnHost.append(created);
        return created;
      },
    });

    syncFilterState(btn);
  }

  /**
   * 应用中心侧边栏展开/收起开关
   * 与 filterStarredApps 同一范式：JS 只产出 body class，侧边栏隐藏与卡片列
   * 拉满全由 CSS 驱动；状态现读存储（刷新保持、多标签页同开自动一致）。
   * 按钮挂在 .sidebar-col 父级容器内，SPA 路由切换随容器销毁；
   * 侧边栏收起后 rect 归零不可读，按钮 left 直接按状态取值
   */
  let sidebarResizeObserver = null;
  let observedSidebar = null;

  function disconnectSidebarResizeObserver() {
    if (sidebarResizeObserver) {
      sidebarResizeObserver.disconnect();
      sidebarResizeObserver = null;
    }
    observedSidebar = null;
  }

  function toggleAppCenterSidebar() {
    const btnClass = 'ze-side-toggle-btn';
    const bodyClass = 'ze-appcenter-side-collapsed';

    function isCollapsed() {
      return jvsStorage.getCached(STORAGE_KEYS.APPCENTER_SIDEBAR, false);
    }

    function sync() {
      const collapsed = isCollapsed();
      if (document.body.classList.contains(bodyClass) !== collapsed) {
        document.body.classList.toggle(bodyClass, collapsed);
      }
      const nextText = collapsed ? '»' : '«';
      if (btn.innerText !== nextText) {
        btn.innerText = nextText;
      }
      if (btn.getAttribute('aria-pressed') !== String(collapsed)) {
        btn.setAttribute('aria-pressed', collapsed);
      }
      const nextLeft = (collapsed ? 6 : sidebar.getBoundingClientRect().right - 16) + 'px';
      if (btn.style.left !== nextLeft) {
        btn.style.left = nextLeft;
      }
    }

    const sidebar = document.querySelector('.sidebar-col');
    if (!sidebar) {
      disconnectSidebarResizeObserver();
      // 开关按钮随宿主容器销毁；body class 要手动清
      document.body.classList.remove(bodyClass);
      return;
    }

    if (typeof ResizeObserver === 'function' && observedSidebar !== sidebar) {
      disconnectSidebarResizeObserver();
      sidebarResizeObserver = new ResizeObserver(keepSidebarToggleInView);
      sidebarResizeObserver.observe(sidebar);
      if (sidebar.parentElement) {
        sidebarResizeObserver.observe(sidebar.parentElement);
      }
      observedSidebar = sidebar;
    }

    const btn = ensureInjected({
      host: sidebar.parentElement,
      find: '.' + btnClass,
      mount() {
        const created = document.createElement('button');
        created.className = btnClass;
        created.type = 'button';
        created.title = '展开/收起侧边栏';
        created.addEventListener('click', () => {
          jvsStorage.set(STORAGE_KEYS.APPCENTER_SIDEBAR, !isCollapsed());
          sync();
        });
        sidebar.parentElement.appendChild(created);
        return created;
      },
    });

    sync();
  }

  function keepSidebarToggleInView() {
    const sidebar = document.querySelector('.sidebar-col');
    const btn = document.querySelector('.ze-side-toggle-btn');
    if (!sidebar || !btn) return;
    if (jvsStorage.getCached(STORAGE_KEYS.APPCENTER_SIDEBAR, false)) return;
    const nextLeft = sidebar.getBoundingClientRect().right - 16 + 'px';
    if (btn.style.left !== nextLeft) {
      btn.style.left = nextLeft;
    }
  }

  /**
   * 逻辑设计，自动展开组件库里指定的分类
   */
  function autoExpandComponentLibraryCategory() {
    const ruleCategories = document.querySelectorAll('.left-tool-list-box > .rule-assembly-list');

    if (ruleCategories.length === 0) {
      return;
    }

    let dispatched = false;
    for (const ruleCategory of ruleCategories) {
      if (ruleCategory.classList.contains('open')) {
        continue;
      }

      if (Utils.isMarked(ruleCategory, 'auto-expand-component-library-category-11ze')) {
        continue;
      }

      const textDom = ruleCategory.querySelector('div > div > .label');
      if (!textDom) {
        continue;
      }

      const text = textDom.innerText.trim();
      if (['模型插件', '服务插件', '自定义代码插件'].includes(text)) {
        const left = ruleCategory.querySelector('.t-left');
        if (left) {
          left.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          dispatched = true;
        }
      }

      Utils.mark(ruleCategory, 'auto-expand-component-library-category-11ze');
    }

    function simulateMouseClick(element) {
      const mouseClickEvents = ['mousedown', 'click', 'mouseup'];

      mouseClickEvents.forEach((mouseEventType) => {
        const mouseEvent = new MouseEvent(mouseEventType, {
          bubbles: true, // 允许事件冒泡
          cancelable: true, // 允许事件被取消
          clientX: element.clientWidth, // 设置点击位置
          clientY: element.clientHeight, // 设置点击位置
        });
        element.dispatchEvent(mouseEvent);
      });
    }

    // 鼠标左键点击一次，收起组件库（等 .butterfly-wrapper 就绪后才锁死）
    if (!STATE.componentLibraryExpanded) {
      const container = document.querySelector('.butterfly-wrapper');
      if (container) {
        simulateMouseClick(container);
        dispatched = true;
        STATE.componentLibraryExpanded = true;
      }
    }

    if (dispatched) {
      notifySiteAction();
    }
  }

  function applicationSetClick() {
    const applicationElements = document.querySelectorAll('div.application');

    if (applicationElements.length === 0) {
      return;
    }

    // 使用命名函数以便后续可以移除事件监听器
    function handleApplicationClick(event) {
      const clickedElement = event.currentTarget;

      const idElement = clickedElement.querySelector('label.el-checkbox span.el-checkbox__label');
      const nameElement = clickedElement.querySelector('p');

      let applicationId = null;
      let applicationName = null;

      if (idElement) {
        applicationId = idElement.textContent.trim();
      } else {
        console.warn('11ze 未找到 ID 元素:', clickedElement);
      }

      if (nameElement) {
        applicationName = nameElement.textContent.trim();
      } else {
        console.warn('11ze 未找到名称元素:', clickedElement);
      }

      if (applicationId !== null && applicationName !== null) {
        saveAppIdName(applicationId, applicationName);
      } else {
        console.warn('11ze 应用中心点击应用未能完整获取点击的应用信息:', clickedElement);
      }
    }

    applicationElements.forEach(function (appElement) {
      if (Utils.isMarked(appElement, 'set-click-11ze')) {
        return;
      }

      appElement.addEventListener('click', handleApplicationClick);
      Utils.mark(appElement, 'set-click-11ze');
    });
  }

  /** 画布滚轮平移的探测状态：上次见到的画布实例 / 画布身份 / 销毁前最后已知平移（连线等操作会让应用整体重建画布，平移归零）/ 重建代数 */
  const canvasScrollState = {
    seen: null,
    identity: null,
    offset: null,
    rebuildCount: 0,
  };

  /** 读当前画布身份：主/循环画布切换器的高亮项（主画布/循环容器），取不到给空串 */
  function getCanvasIdentity() {
    return document.querySelector('.canvas-tool-item.active')?.textContent?.trim() || '';
  }

  /** 取画布（container 就绪且 canvas 带 move/getOffset 能力），否则 null */
  function getButterflyCanvas() {
    const container = document.querySelector('.butterfly-vue-container');
    const canvas = container?.parentElement?.__vue__?.canvas;
    if (!canvas || typeof canvas.move !== 'function' || typeof canvas.getOffset !== 'function') {
      return null;
    }
    return { container, canvas };
  }

  /** 实例已更换且记录了非零平移时返回待恢复的平移，否则 null */
  function canvasScrollRestoreOf(canvas) {
    if (canvas === canvasScrollState.seen) {
      return null;
    }
    const [offsetX, offsetY] = canvasScrollState.offset || [0, 0];
    return offsetX === 0 && offsetY === 0 ? null : canvasScrollState.offset;
  }

  /**
   * 把平移量同步进宿主组件链上的 offsetXY 字段
   * 应用拖入新组件的落点换算只认该字段（画布原生左键拖拽结束时它才被应用自己同步），
   * wheel/恢复平移走 canvas.move 不经过那条路径，不同步则落点按旧平移量错位
   */
  function syncHostOffsetXY(vueComp, offset) {
    let comp = vueComp?.$parent;
    for (let i = 0; comp && i < 3; i++) {
      if (Array.isArray(comp.offsetXY)) {
        comp.offsetXY = [...offset];
        return;
      }
      comp = comp.$parent;
    }
  }

  let canvasPointerListenersBound = false;

  function captureActiveCanvasOffset() {
    if (!canvasScrollState.seen) return;
    const current = getButterflyCanvas();
    if (!current || current.canvas !== canvasScrollState.seen) return;
    canvasScrollState.identity = getCanvasIdentity();
    canvasScrollState.offset = current.canvas.getOffset();
  }

  function ensureCanvasPointerListeners() {
    if (canvasPointerListenersBound) return;
    canvasPointerListenersBound = true;
    window.addEventListener('mouseup', captureActiveCanvasOffset, { passive: true, capture: true });
    window.addEventListener('pointerup', captureActiveCanvasOffset, { passive: true, capture: true });
  }

  /**
   * 给逻辑设计的画布挂滚轮平移（wheel → Butterfly canvas.move）
   * 全走画布 API：坐标系服务同步（不与左键拖拽冲突），小地图视口框由站点原生联动；
   * 主/循环画布切换时容器整体重建，闩锁随 DOM 销毁，由轮询调度自动重挂；
   * 同一画布内重建（连线等）把销毁前的平移带回来，切换画布时平移记录直接作废
   */
  function setCanvasScroll() {
    const { container, canvas } = getButterflyCanvas();
    const vueComp = container.parentElement.__vue__;
    const restore = canvasScrollRestoreOf(canvas);
    if (restore) {
      canvas.move(restore);
      syncHostOffsetXY(vueComp, restore);
    }
    canvasScrollState.seen = canvas;
    ensureCanvasPointerListeners();
    if (Utils.isMarked(container, 'data-11ze-canvas-scroll')) {
      return;
    }
    container.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const offset = canvas.getOffset();
        const deltaX = e.deltaX || (e.shiftKey ? e.deltaY : 0);
        const deltaY = deltaX ? 0 : e.deltaY;
        const next = [offset[0] - deltaX, offset[1] - deltaY];
        canvas.move(next);
        syncHostOffsetXY(vueComp, next);
        canvasScrollState.identity = getCanvasIdentity();
        canvasScrollState.offset = next;
      },
      { passive: false }
    );
    Utils.mark(container, 'data-11ze-canvas-scroll');
  }

  /**
   * 滚轮平移挂载（画布容器就绪且未挂时挂载，由调度器的键对比控制）
   * 键：mount（需挂）/ restore（同一画布重建且销毁前有非零平移，挂载并带回平移）/
   * mounted（已挂）——主/循环画布切换、连线等操作会整体重建容器与画布实例，
   * 闩锁随 DOM 销毁，键回 mount/restore 触发重挂；切换画布身份变了，不重放旧画布平移
   */
  const CANVAS_MAX_PENDING_RETRIES = 8;
  const canvasPendingRetries = new WeakMap();

  const canvasScrollOperation = {
    name: 'canvasScroll',
    probe() {
      const stage = getButterflyCanvas();
      if (!stage) {
        const container = document.querySelector('.butterfly-vue-container');
        if (container) {
          const attempts = canvasPendingRetries.get(container) ?? 0;
          if (attempts < CANVAS_MAX_PENDING_RETRIES) {
            canvasPendingRetries.set(container, attempts + 1);
            scheduleDeferredTick(CONFIG.TIMER_INTERVAL);
          }
        }
        return null;
      }
      const identity = getCanvasIdentity();
      if (stage.canvas !== canvasScrollState.seen) {
        if (canvasScrollState.identity !== identity) {
          // 切换画布：旧画布的平移记录作废
          canvasScrollState.offset = null;
        }
        const pending = canvasScrollRestoreOf(stage.canvas) ? 'restore' : 'mount';
        // 待挂键带递增代数：两次重建之间没有 tick 时（快速连续切换），
        // 相同的裸 'mount' 会让调度器误判状态没变而永远跳过挂载（监听丢失死锁）
        return pending + '@' + (++canvasScrollState.rebuildCount);
      }
      canvasScrollState.identity = identity;
      canvasScrollState.offset = stage.canvas.getOffset();
      return Utils.isMarked(stage.container, 'data-11ze-canvas-scroll') ? 'mounted' : 'mount';
    },
    apply: setCanvasScroll,
  };

/**
 * CSS 样式字符串
 * 包含所有需要注入页面的样式规则
 */
const JVS_STYLES = `
  /* 修改模型信息的弹窗宽度 */
  body > div > div.el-dialog[aria-label="修改模型"],
  body > div > div.el-dialog[aria-label="数据集详情"],
  body > div > div.el-dialog[aria-label="数据模型配置"] {
    width: 75% !important;
  }

  /* 列表设计的按钮设置弹窗宽度 */
  body > div > div.el-dialog[aria-label="导出"],
  body > div > div.el-dialog[aria-label="下载模板"] {
    width: 75% !important;
  }

  /* 逻辑设计，调整画布侧边栏宽度 */
  .canvas-tool {
    width: 260px !important;
  }

  /* 逻辑设计，画布列表的图标 */
  .canvas-tool-item > svg {
    display: none;
  }

  /* 调整画布右边的按钮位置 */
  .itempannel-box {
    left: 280px !important;
  }

  /* 新版 JVS，逻辑设计，把浮动操作栏的宽度减小到 45% */
  .tool-bar {
    width: 45% !important;
  }

  /* 新版 JVS，逻辑设计，组件详情底部的按钮，设置高度，原本 32px，改成 72px */
  #node_detailpannel > div.block-container > div > form > div.el-row > div.form-item-btn.el-col.el-col-24 > div > div {
    .el-button,
    span {
      height: 72px !important;
      width: 90px !important;
    }
  }

  /* 逻辑设计，展开组件库的组件名称（换行） */
  .left-tool-list {
    li.getItem > span {
      white-space: normal !important;
    }
  }

  /* 表单设计，展开按钮设置 */
  .item-body {
    display: block !important;
  }

  /* 表单设计，悬停时组件名不消失：站点 hover 规则 .formitem:not(.clicked):hover
     会把 .type-name 藏掉（只留复制/删除图标），常显功能须盖回 */
  .active-formitem2 .handle-btn .type-name {
    display: block !important;
  }

  /* 旧版 JVS，表单设计，组件名常显：站点规则 .formitem2 .handle-btn
     { display: none } 整条藏掉（hover 才出现），只盖子级救不了 display:none
     的父级，须盖 handle-btn 本体 */
  .active-formitem2-handle .handle-btn {
    display: block !important;
  }

  /* 逻辑设计，展开变量组件设置里的按钮 */
  .bottom-body {
    display: block !important;
  }

  /* 展开 JVS 应用名称和侧边栏功能名称 */
  /* 首页 */
  #app > div > div > div.jvs-layout > div.jvs-main > div.el-scrollbar > div.el-scrollbar__wrap > div > div > div.top-outer-container > div.el-row-bottom-container.el-row > div > div > div > div > p,
  /* 旧应用中心 */
  #template > div.template-manage-content > div.template-manage-box > div.my-template-list > div > div > div.content > div.content-header > h5,
  /* 新首页 > 常用应用 */
  #app > div > div > div.jvs-layout > div.jvs-main > div.el-scrollbar > div.el-scrollbar__wrap > div > div > div.top-outer-container > div > div:nth-child(2) > div > div:nth-child(4) > div > div.card-body.el-col.el-col-24 > div > div > p,
  /* 新首页 > 应用中心 */
  #app > div > div > div.jvs-layout.jvs-layout-tempOpen > div.template-content-box > div.container.el-row > div:nth-child(2) > div > div > div > div:nth-child(1) > p,
  /* 应用左上角 */
  #app > div > div > div.jvs-layout > div.jvs-left > div > div.el-menu-scrollbar.el-scrollbar > div.el-scrollbar__wrap > div > div.app-item-info.app-item-info-hide > div > span,
  #app > div > div > div.jvs-layout > div.jvs-left > div > div.el-menu-scrollbar.el-scrollbar > div.el-scrollbar__wrap > div > div.app-item-info > div > span,
  /* 逻辑设计、列表设计、表单设计 */
  #app > div > div > div.design-header-box > div.header-left {
    white-space: normal !important;
  }

  /* 放大公式 icon，原本 16px */
  .add-formula-svg {
    width: 22px !important;
    height: 22px !important;
  }

  /* 移除新版逻辑设计右下角遮挡按钮的透明条 */
  .cont-box-right > .tool-bar {
    display: none !important;
  }

  /* 逻辑设计，展开组件名称（.ef-node-text 折行后的善后规则见下方旧版节点块） */
  .ef-node-text,
  .canvas-tool-item {
    white-space: normal !important;
    width: 100% !important;
    color: #363b4c !important;
  }

  /* 旧版 JVS，逻辑设计，展开组件名称折行后在原文字框内显示两行（行高 20px、框内居中），节点框与连线锚点不动 */
  .jvs-rule-node.ef-node-container.jtk-droppable {
    .ef-node-text {
      line-height: 20px !important;
      min-height: 48px !important;
      display: flex !important;
      flex-direction: column !important;
      justify-content: center !important;
    }
  }

  /* 新版 JVS，逻辑设计，只把静止灰线的虚线改实线（粗细、颜色都保持原生）、端点显形为
     白底圆点（原生透明不可见）；:not 排除的是应用状态类词表快照（success 绿虚线是日志
     回放动画，error/async/abnormal/active 同为状态线）——应用加新状态类须回来补，
     否则新状态线会被压平成实线；不写 stroke/stroke-width——线色线宽都由应用控制；
     Butterfly 特有类名，旧版 jsPlumber 天然不冲突 */
  .butterfly-svg path.butterflies-link:not(.active, .success, .error, .abnormal, .async) {
    stroke-dasharray: none !important;
  }

  .butterfly-wrapper .butterflie-circle-endpoint {
    border-radius: 50% !important;
    background: #fff !important;
    border: 1px solid #909399 !important;
    box-sizing: border-box !important;
  }

  /* 新版 JVS，逻辑设计，入边箭头加大加深后微缩（原生 8宽×8高浅灰实心小三角
     不起眼）；left 补偿值 = 左右 border 的一半，保持水平居中；尖角钉在节点
     顶边（尖角 = 盒顶 + 三角高，top 取负的三角高；原生扎进节点 4px 的位置
     被用户否决）；:not(.jtk-droppable) 隔离旧版（旧版节点同带这些类） */
  .jvs-rule-node.ef-node-container:not(.jtk-droppable) .top-endpoint {
    top: -10px !important;
    left: calc(50% - 6px) !important;
    border-width: 10px 6px 4px !important;
    border-top-color: #909399 !important;
  }

  /* 逻辑设计，调整页面设置和已使用逻辑的宽度 */
  .content-box:has(.page-setting),
  .content-box:has(.used-logic),
  .content-box:has(.permission-page) {
    width: 80% !important;
    margin-left: 10% !important;
  }

  .content-box > .page-setting,
  .content-box > .used-logic,
  .content-box > .permission-box,
  .content-box > .permission-page {
    width: 99% !important;
  }

  /* 逻辑设计，设计名称输入框 */
  #app > div > div > div.design-header-box > div.header-left > div.el-input.el-input--mini > input.el-input__inner {
    width: 300px !important;
  }

  /* 逻辑设计，设计名称编辑 icon */
  #app > div > div > div.design-header-box > div.header-left > span > svg {
    width: 22px !important;
    height: 22px !important;
  }

  /* 逻辑设计，设置栏「结构定义」按钮与「测试」拉开间距（应用 inline 写死 10px，挨得太近，
     须 !important 才能盖过 inline）；「测试」按钮外包两层 span 且在自己盒内 margin-left 10px、
     溢出 span 盒子右侧，会吃掉本规则的间距——实测需 22px 才比左缝（10px）宽 */
  .el-form-item.form-btn-bar .el-form-item__content > button.el-button:last-of-type {
    margin-left: 22px !important;
  }

  /* 自己加的组件 */

  /* 日志弹窗：无标题栏，名称整格可点 */
  .popup-11ze {
    border: 1px solid #DCE3EB !important;
    border-radius: 10px !important;
    box-shadow: 0 12px 40px #263B5026, 0 2px 8px #263B500D !important;
    background-color: #fff !important;
    position: fixed;
    /* 定位唯一归 JS：positionLogPopup 按日志栏 rect 现算，CSS 不给 top/right */
    z-index: 9999;
    /* JS 按剩余空间给 max-height：须含边框，content-box 会另加 2px 溢出视口 */
    box-sizing: border-box;
    max-width: calc(100vw - 32px);
    max-height: min(800px, calc(100vh - 100px));
    overflow: auto;
  }

  .table-11ze {
    width: 100% !important;
    min-width: 600px !important;
    border-collapse: collapse !important;
    font-size: 13px !important;
    white-space: nowrap !important;
    text-align: left !important;
  }

  .log-11ze-table-tr > th,
  .log-11ze-table-tr > td {
    padding: 13px 14px !important;
    border-bottom: 1px solid #F0F2F5 !important;
    border-right: none !important;
  }

  .log-11ze-table-tr > th {
    padding: 11px 14px !important;
    background-color: #F8FAFC !important;
    color: #909399 !important;
    font-size: 12px !important;
    font-weight: normal !important;
    border-right: none !important;
    position: sticky !important;
    top: 0;
    z-index: 1 !important;
  }

  .log-11ze-table-tr > td:first-child {
    color: #909399;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .log-11ze-table-tr:last-child > td {
    border-bottom: none !important;
  }

  .log-11ze-table-tr:hover > td {
    background-color: #F5F9FF !important;
  }

  .log-design-name-11ze {
    cursor: pointer;
  }

  /* 日志栏共享皮肤：仿应用内 Element plain 蓝；字色分列，拖拽把手不跟模式换色 */
  .button-11ze,
  .drag-handle-11ze {
    background-color: white !important;
    border: 1px solid #B3D8FF !important;
    border-radius: 8px !important;
    padding: 6px 10px !important;
    margin: 2px 4px !important;
    font-size: 13px !important;
    transition: background-color 0.2s cubic-bezier(0.4, 0, 0.2, 1),
      border-color 0.2s cubic-bezier(0.4, 0, 0.2, 1) !important;
  }

  .button-11ze:hover,
  .drag-handle-11ze:hover {
    background-color: #ECF5FF !important;
    border-color: #409EFF !important;
  }

  /* 日志按钮平时 plain 蓝；模式色规则由 buildModeColorCss 追加，特异性更高 */
  .button-11ze {
    color: #409EFF !important;
  }

  /* 日志按钮整钮随模式换色：规则由 buildModeColorCss 从 MODE_COLORS 生成（文件末尾拼接注入） */

  .button-11ze:hover {
    cursor: pointer;
  }

  /* 日志按钮紧贴拖拽把手，去除中间间距 */
  #ze-jvs-log-button {
    margin-right: 0 !important;
    border-radius: 7px 0 0 7px !important;
  }

  .drag-handle-11ze {
    margin: 2px 0 !important;
    border-radius: 0 7px 7px 0 !important;
    border-left: none !important;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: move;
    user-select: none;
  }

  /* 拖拽把手图标常黑：不跟随日志按钮的模式色（测试绿/正式红），容器限定压过共享蓝字 */
  #ze-jvs-log-container > .drag-handle-11ze {
    color: black !important;
  }

  .ze-logic-name-display {
    display: block;
    width: 100%;
    margin: 4px 0 2px 0;
    padding: 2px 0;
    font-size: 13px;
    color: #606266;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 逻辑按钮群的查看/复制按钮与设计名、组件名旁的复制按钮：统一左距 10px
     （写在 .button-11ze 的 margin 之后，靠源顺序盖过其 margin 简写） */
  .ze-look-logic-button,
  .ze-copy-logic-name-button,
  .ze-copy-component-name-button,
  #copy-design-name-button-11ze {
    margin-left: 10px !important;
  }

  /* 逻辑设计左上角的逻辑列表弹窗宽度 */
  .other-rule-list {
    width: 500px !important;
  }

  /* 应用中心， 移除每个分类末尾的透明方块（影响点击） */
  #app > div > div > div.jvs-layout.jvs-layout-tempOpen > div.template-content-box > div > div > div > div > div > div > img {
    display: none !important;
  }

  /* 应用中心星标：平时隐藏，悬停卡片浮现，已标记实心金星常驻；
     边框与定位由 :has() 驱动，只有注入了星标的卡片命中 */
  .application:has(.ze-star-btn) {
    position: relative !important;
    border: 2px solid transparent !important;
  }

  /* 星标卡片保持统一边框宽度，切换状态不改变布局；无竖线和文字徽标 */
  .application:has(.ze-star-btn.ze-marked) {
    border-color: #F5D995 !important;
    background: #FFFDF8 !important;
  }

  .ze-star-btn {
    position: absolute;
    top: 2px;
    right: 2px;
    width: 28px;
    height: 28px;
    padding: 0;
    border: none;
    background: transparent;
    line-height: 0;
    cursor: pointer;
    opacity: 0;
    color: #909399;
    transition: opacity 0.2s cubic-bezier(0.4, 0, 0.2, 1), color 0.15s cubic-bezier(0.4, 0, 0.2, 1), transform 0.15s cubic-bezier(0.4, 0, 0.2, 1);
  }

  /* 覆盖 SVG 的 width/height 属性，按钮加大的同时星形同步加大 */
  .ze-star-btn svg {
    width: 18px;
    height: 18px;
  }

  .application:hover .ze-star-btn {
    opacity: 1;
  }

  /* 悬停星标本体：变金放大给出可点反馈；:active 同特异性靠后，按下回缩胜出 */
  /* 键盘 Tab 到未星标卡片时星标仍然隐形：焦点态必须先把 opacity 拉回 1 */
  .ze-star-btn:focus-visible {
    opacity: 1;
    outline: 2px solid #409EFF;
    outline-offset: 2px;
  }

  .ze-star-btn:hover {
    color: #FAAD14;
    transform: scale(1.2);
  }

  .ze-star-btn:active {
    transform: scale(0.85);
  }

  .ze-star-btn.ze-marked {
    opacity: 1;
    color: #E7BD62;
  }

  /* fill 覆盖 svg 属性 fill="none" 实心化；fill 与 stroke 都走 currentColor 跟随 color */
  .ze-star-btn.ze-marked svg {
    width: 22px;
    height: 22px;
    fill: currentColor;
  }

  /* 只看星标过滤：开关状态挂在 body 上，隐藏非星标卡片与无星标部门组，
     同样由 :has() 驱动，JS 只产出 body class 这一个事实 */
  body.ze-star-filter-on :is(.application, .wrapper-content):not(:has(.ze-star-btn.ze-marked)) {
    display: none !important;
  }

  /* 开了过滤但一个星标都没有：提示行可见，其余规则把卡片全藏了。
     新版应用中心容器是 .app-page，旧版是 .template-content-box */
  body.ze-star-filter-on :is(.app-page, .template-content-box):not(:has(.ze-star-btn.ze-marked)) .ze-star-empty-tip {
    display: block;
  }

  /* 只看星标开关 pill：随顶部搜索行排在搜索框右侧（滚动不消失），等高等字号同行
     搜索框（新版 mini 28px/12px、旧版 medium 36px/14px）、圆角随全局注入按钮，
     未激活灰描边、激活金色 */
  .ze-star-filter-btn {
    margin-left: 10px;
    height: 28px;
    padding: 0 12px;
    border: 1px solid #C0C4CC;
    border-radius: 8px;
    box-sizing: border-box;
    background: transparent;
    color: #909399;
    font-size: 12px;
    line-height: 26px;
    cursor: pointer;
    transition: color 0.2s cubic-bezier(0.4, 0, 0.2, 1), border-color 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  }

  body.ze-star-filter-on .ze-star-filter-btn {
    border-color: #FAAD14;
    color: #FAAD14;
  }

  /* 旧版筛选行内（搜索框右侧）：等高等字号旧版 medium 搜索框（字号挂载点继承不到
     故显式写），对齐与水平间距交给 flex 的 align-items/gap，清掉 margin */
  .filter-bar .ze-star-filter-btn {
    height: 36px;
    line-height: 34px;
    font-size: 14px;
    margin: 0;
  }

  /* 空态提示行：默认隐藏，仅空态规则放行 */
  .ze-star-empty-tip {
    display: none;
    margin: 24px 0;
    color: #909399;
    font-size: 14px;
    text-align: center;
  }

  /* 应用中心侧边栏收起：分类列与其右侧空白间隔列一起隐藏，卡片区拉满整行
     （el-col 为 float 布局、宽度全靠 class，覆盖需 !important） */
  body.ze-appcenter-side-collapsed :is(.sidebar-col, .sidebar-col + .el-col) {
    display: none !important;
  }

  body.ze-appcenter-side-collapsed .sidebar-col + .el-col + .el-col {
    width: 100% !important;
  }

  /* .app-page 自带 margin-left: -128px 的跨列偏移，侧边栏没了会推出屏幕外，一并归位 */
  body.ze-appcenter-side-collapsed .app-page {
    margin-left: 0 !important;
    width: 100% !important;
  }

  /* 侧边栏收起开关：仿应用内样式，白色圆角方块骑在侧边栏右缘，left 由 JS 校准 */
  .ze-side-toggle-btn {
    position: fixed;
    bottom: 48px;
    z-index: 999;
    width: 32px;
    height: 36px;
    padding: 0;
    border: none;
    border-radius: 10px;
    background: #fff;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    color: #606266;
    font-size: 16px;
    line-height: 36px;
    cursor: pointer;
    user-select: none;
  }

  `;

  GM_addStyle(JVS_STYLES + buildModeColorCss());
  window.addEventListener('resize', () => {
    keepLogButtonInView();
    keepSidebarToggleInView();
  });
  window.addEventListener('transitionend', keepSidebarToggleInView, { passive: true });

  // ==================== 调度启动 ====================
  const operations = [
    // 设计器模块
    changeTitle,
    enterTabDesign,
    adjustInterfaceAndComponentStyle,
    addButtonToOpenNewLogicDesign,
    addButtonToOpenNewLogicDesignForNestedLogic,
    addButtonToCopyDesignName,
    addButtonToCopyComponentName,
    addButtonToClearAllFields,
    addButtonToOpenNewFormOrListDesign,
    expandFormDesignAllComponentSettings,
    autoExpandComponentLibraryCategory,
    showNodeExecTime,
    // 应用中心模块
    enterAppCenter,
    syncAppCenterUrl,
    highlightApps,
    filterStarredApps,
    toggleAppCenterSidebar,
    applicationSetClick,
    // 画布滚轮平移
    canvasScrollOperation,
    // 日志模块
    updateLogButtonOperation,
    saveCurrentLogOperation,
    bindSaveButton,
  ];

  function reportOperationError(name, error) {
    console.error('「改善 JVS 开发体验」' + name + ' 运行错误：');
    console.error(error);
  }

  const runOperations = createOperationRunner(operations, reportOperationError);
  const observeRoot = document.body || document.documentElement;

  if (typeof MutationObserver === 'function' && observeRoot) {
    const MAX_IDLE_RETRIES = 8;
    let tickScheduled = false;
    let pendingWhileHidden = false;
    let siteActionTriggeredInTick = false;
    let retryTimer = null;
    let retryDueAt = Infinity;
    let retryCount = 0;
    let deferredTimer = null;
    let deferredDueAt = Infinity;
    const observer = new MutationObserver(onExternalEvent);
    const headObserver =
      document.head && document.head !== observeRoot
        ? new MutationObserver(onExternalEvent)
        : null;

    notifySiteAction = () => {
      siteActionTriggeredInTick = true;
    };

    scheduleDeferredTick = (delayMs) => {
      if (document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      const delay = Math.max(16, delayMs);
      const dueAt = Date.now() + delay;
      if (deferredTimer !== null && deferredDueAt <= dueAt) {
        return;
      }
      if (deferredTimer !== null) {
        clearTimeout(deferredTimer);
      }
      deferredDueAt = dueAt;
      deferredTimer = setTimeout(() => {
        deferredTimer = null;
        deferredDueAt = Infinity;
        scheduleTick();
      }, delay);
    };

    function flushTick(fromRetry) {
      tickScheduled = false;
      if (document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      siteActionTriggeredInTick = false;
      try {
        runOperations();
      } finally {
        observer.takeRecords?.();
        headObserver?.takeRecords?.();
      }
      if (siteActionTriggeredInTick) {
        siteActionTriggeredInTick = false;
        scheduleTick();
      }
      if (!runOperations.hasPendingFailures()) {
        if (retryTimer !== null) {
          clearTimeout(retryTimer);
          retryTimer = null;
          retryDueAt = Infinity;
        }
        retryCount = 0;
        return;
      }
      if (fromRetry) {
        retryCount += 1;
      }
      const waitTicks = runOperations.getNextRetryTicks();
      if (waitTicks > 0 && retryCount < MAX_IDLE_RETRIES) {
        const delay = CONFIG.TIMER_INTERVAL * waitTicks;
        const dueAt = Date.now() + delay;
        if (retryTimer === null || dueAt < retryDueAt) {
          if (retryTimer !== null) {
            clearTimeout(retryTimer);
          }
          retryDueAt = dueAt;
          retryTimer = setTimeout(() => {
            retryTimer = null;
            retryDueAt = Infinity;
            runOperations.advanceTicks(waitTicks - 1);
            flushTick(true);
          }, delay);
        }
      }
    }

    function scheduleTick() {
      if (document.hidden) {
        pendingWhileHidden = true;
        return;
      }
      if (tickScheduled) return;
      tickScheduled = true;
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => flushTick(false));
      } else {
        setTimeout(() => flushTick(false), 16);
      }
    }

    function onExternalEvent() {
      retryCount = 0;
      scheduleTick();
    }

    const handleVisibilityChange = () => {
      if (!document.hidden && pendingWhileHidden) {
        pendingWhileHidden = false;
        onExternalEvent();
      }
    };

    const handleStorage = (event) => {
      if (!event?.key) {
        storageRawCache.clear();
      } else {
        storageRawCache.delete(event.key);
      }
      onExternalEvent();
    };

    if (document.hidden) {
      pendingWhileHidden = true;
    } else {
      flushTick(false);
    }

    // 刻意排除 style 属性，避免画布 60fps 拖拽平移触发风暴
    observer.observe(observeRoot, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'aria-describedby', 'title', 'draggable'],
    });
    headObserver?.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['href'],
    });
    window.addEventListener('hashchange', onExternalEvent);
    window.addEventListener('popstate', onExternalEvent);
    window.navigation?.addEventListener?.('currententrychange', onExternalEvent);
    window.addEventListener('storage', handleStorage);
    document.addEventListener?.('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', () => {
      observer.disconnect();
      headObserver?.disconnect();
      disconnectSidebarResizeObserver();
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
        retryDueAt = Infinity;
      }
      if (deferredTimer !== null) {
        clearTimeout(deferredTimer);
        deferredTimer = null;
        deferredDueAt = Infinity;
      }
    });
  } else {
    setInterval(runOperations, CONFIG.TIMER_INTERVAL);
  }

  // 测试钩子：浏览器中 __JVS_TEST__ 不存在，此分支永不执行
  if (window.__JVS_TEST__) {
    window.__JVS_TEST__.hooks = {
      createOperationRunner: createOperationRunner,
      adjustInterfaceAndComponentStyle: adjustInterfaceAndComponentStyle,
      paintComponents: paintComponents,
      showFormDesignComponentNames: showFormDesignComponentNames,
      createLogEntry: createLogEntry,
      cutOverdueLogs: cutOverdueLogs,
      uniqueLogs: uniqueLogs,
      enrichLogsWithAppName: enrichLogsWithAppName,
      saveAppIdName: saveAppIdName,
      getAppIdName: getAppIdName,
      saveLog: saveLog,
      getLogs: getLogs,
      latestLogWhere: latestLogWhere,
      getUrlFromLogs: getUrlFromLogs,
      getUrlFromLogsAndUrl: getUrlFromLogsAndUrl,
      findDesignNameById: findDesignNameById,
      getTabType: getTabType,
      getNewTabTitle: getNewTabTitle,
      collectAppName: collectAppName,
      getModeColor: getModeColor,
      collectAppMode: collectAppMode,
      getModeFromHistory: getModeFromHistory,
      currentMode: currentMode,
      buildModeColorCss: buildModeColorCss,
      MODE_COLORS: MODE_COLORS,
      highlightApps: highlightApps,
      filterStarredApps: filterStarredApps,
      toggleAppCenterSidebar: toggleAppCenterSidebar,
      syncAppCenterUrl: syncAppCenterUrl,
      updateLogButton: updateLogButton,
      showLogPopup: showLogPopup,
      ensureInjected: ensureInjected,
      addButtonToCopyDesignName: addButtonToCopyDesignName,
      addButtonToCopyComponentName: addButtonToCopyComponentName,
      addButtonToClearAllFields: addButtonToClearAllFields,
      addButtonToOpenNewLogicDesign: addButtonToOpenNewLogicDesign,
      addButtonToOpenNewFormOrListDesign: addButtonToOpenNewFormOrListDesign,
      showNodeExecTime: showNodeExecTime,
      _createCopyNameButton: _createCopyNameButton,
      _createLogicNameDisplay: _createLogicNameDisplay,
      _createOpenLogicButton: _createOpenLogicButton,
      setCanvasScroll: setCanvasScroll,
      canvasScrollOperation: canvasScrollOperation,
      updateLogButtonOperation: updateLogButtonOperation,
      saveCurrentLogOperation: saveCurrentLogOperation,
      changeTitle: changeTitle,
      enterTabDesign: enterTabDesign,
      autoExpandComponentLibraryCategory: autoExpandComponentLibraryCategory,
      addButtonToOpenNewLogicDesignForNestedLogic:
        addButtonToOpenNewLogicDesignForNestedLogic,
      _openLogicDesignFromRuleList: _openLogicDesignFromRuleList,
      _getSelectedLogicName: _getSelectedLogicName,
      operations: operations,
      getStyles() {
        return JVS_STYLES + buildModeColorCss();
      },
    };
  }
})();
