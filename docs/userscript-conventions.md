# 用户脚本通用规范

适用于所有 `src/*.user.js`。脚本头部字段看任一 `src/*.user.js` 开头即知，不在此复述。

## 事件处理

- **工具函数必须使用 `addEventListener`**：避免覆盖已有事件处理器
- **一次性处理器可用事件属性**：`.onclick`、`.onmouseover` 等（创建元素时设置；脚本自建元素上重赋值同样安全——本规则保护的是站点既有处理器）

## 线上验证（browser use）

- **in-app browser 无油猴，脚本须手动注入**：先垫 `window.GM_addStyle`，再 `eval` 本地 `src/*.user.js` 全文（大段源码在 Node 侧拼成内联表达式传入）
- **注入是临时的**：页面刷新即失效；实际浏览器由 Tampermonkey 注入——两端效果不一致时先确认版本是否同步（实际浏览器可能粘的是旧快照，或还没更新到已发版的新版）

## 编码规范

- **样式常量（COLORS / STYLES）**：统一管理颜色、动画配置，避免硬编码
- **工具函数**：提取 `setStyles`、`setHover`、`createEl` 最小工具集（各脚本自带一份，自最相近的脚本复制）
- **hover 优先 CSS**：能用 `:hover`、`:focus-visible` 或状态类表达的样式写进 `GM_addStyle`；`setHover` 只留给需要 JS 计算的场景（url_viewer v0.6.0 起不再使用）
- **不用 innerHTML 写 HTML**：脚本注入的站点可能启用 Trusted Types（`require-trusted-types-for 'script'`），`innerHTML` 赋值会被拦并抛错；组件用 `createEl` 构建，SVG 用 `document.createElementNS` 逐节点建（url_viewer v0.6.1 图标事故）
- **优先使用 CSS**：`white-space`、`display` 等 CSS 替代频繁 DOM 操作，CSS 动画替代 JS 动画
- **复用现有 CSS 类**：添加新组件时先搜索现有类名（如 `.log-11ze-*`）
- **z-index**：Toast/弹窗用高 z-index 避开站点 UI；多个弹窗互相遮挡时用递增 z-index 保证后弹在上
