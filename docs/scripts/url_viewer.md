# url_viewer.user.js 架构

- **段模型驱动行绑定**：parseUrl 产出的段树活过整个编辑会话，DOM 只是视图——渲染时为每个参数建 `{ param, row, keyBtn, valueBtn, pencil, input, original }` 绑定，模型定位 DOM，无 dataset 约定（曾有 5 处 dataset 字符串约定耦合三个函数，v0.4.4 前科）。
- **基底地址快照**：buildUrl 的 baseUrl 取打开弹窗那一刻的原始 href，点「应用并跳转」时不读地址栏——弹窗开着期间页面地址被别处改动的场景以快照为准。
- **重建是归一化**：buildUrl 走 URLSearchParams 序列化（空格变 `+`、`?` 编码为 `%3F`），不是逐字节还原；往返性质 `parseUrl(buildUrl(...))` 等于原段列表，不是重建串等于原串。hash 段 host 部分含未编码字符（如空格）时 `url.hash` 赋值同样会百分号编码——提交改动后「应用」可能得到字节级不同的地址；后果仅此，不为它写防御。
- **无参数 hash 段必须保留**：v0.4.4 前按表格重建会把无参数段静默丢掉（如 `a.com#frag#b?x=1` 应用后丢 `#frag`），现按段列表全量重建，测试锁回归。
- **编码边界**：编辑模型解析原始 href，先按实际 `#` 分段，再由 URLSearchParams 解码当前层参数；整串 decodeURIComponent 只用于地址展示，遇裸 `%` 则显示原串。URL 形态（HTTP(S) 或 `/` 开头）的参数值若含 hash，将其路由保存为该参数的子段；子段可编辑，应用时先重建内部路由，再编码回父参数。普通文本中的 `%23` 不分段。禁止把展示用解码串传回模型，否则 `%26`、`%23`、`%2B` 会改变参数边界或含义。
- **编辑边界与会话**：UI 只能改参数值，不能增删行、不能改键——段树及嵌套归属在会话内稳定。一次只编辑一行：铅笔把值按钮换成输入框，Enter 提交、Esc 取消；点另一行铅笔会先提交当前草稿。脏值定义为 `param.value !== original`，行挂 `.dirty`、底部出现计数与「还原 / 应用并跳转」；应用前会提交当前草稿，还原清空全部改动。关闭（按钮 / Esc / Ctrl+U / 点外部）直接丢弃未应用修改，不弹确认——改计数与底部提示就是唯一警告，不做二次确认。
- **单段与多段是两种布局**：单段（最常见）不渲染 host 段头，只有「查询参数」区段和行；多段才渲染根段头 + `#` 链上的浅色卡片。卡片深度 1/2 用设计稿底色，≥3 复用深度 2 的底色并加深导轨，避免值列被继续压缩。参数值里的嵌套路由（`param.hashSegments`）渲染为该行下方的子卡片，不拍平成同级段。空态只在没有参数且没有 `#` 段（`segments.length <= 1`）时出现；`#frag` 这种无参数路由仍走多段树（各段显示无参数），空态文案才不会失真。
- **段头 host/path 拆分只用于展示**：绝对 URL 用 `URL` 取 `host` + `pathname`，根路径不显示；相对路由（如 `/myiframe/urlPath`）没有可拆的 host，整串当 host；拆分失败一律回退整串。地址行始终展示完整 URL，不受此影响。
- **地址头**：完整 URL 默认单行省略，展开后换行并可滚动，chevron 旋转；无改动时展示原始 href 的解码串，提交改动后展示 `buildUrl` 结果的解码串。复制完整地址：无改动复制原始 href（逐字节），有改动复制 `buildUrl` 结果；复制始终取已提交的值，若正开着编辑草稿，应用会先提交草稿再导航，该瞬间两者可能不同。
- **导航决策**：`location.href` 赋值是异步导航，跨文档跳转后紧跟 reload 会取消跳转（v0.4.3 教训）；只有 same-document 导航需补 reload。
- **开关收口**：openViewer/closeViewer 一对函数管 popup 生命周期——两个入口（菜单 / Ctrl+U）、四条关路径（关闭钮 / Esc / 点外部 / Ctrl+U）全走它；open 幂等（已开先关）、close 成对摘除 document click 监听器并清掉 toast 定时器。新增关路径不得绕开 closeViewer 裸 remove（v0.4.5 前三条路径只有点外部摘监听器，其余空转到下次任意点击）。点外部关闭时，若事件目标已被本帧内的 DOM 替换移出文档（`isConnected === false`），不算点外部——否则「还原」替换底栏会把弹窗一起关掉。
- **弹窗语义与焦点**：弹窗 `role="dialog"` + `aria-label="网址参数"`，打开即聚焦关闭钮；显式关闭（关闭钮 / Esc / Ctrl+U）把焦点还给打开前的元素（元素已从文档移除则不追）；点外部关闭不归还，焦点留在用户点击处。不加 `aria-modal`、不做焦点陷阱：弹窗允许点外部关闭，承诺 modal 语义会与行为矛盾。键盘：行内 ↑↓ 在值按钮间移动焦点，E 编辑当前行，Enter 触发当前按钮的复制；编辑输入框内 Enter 提交、Esc 取消并阻止冒泡，弹窗根的 Esc 只在编辑态取消编辑，非编辑态才关弹窗。
- **主题跟系统、不跟页面**：颜色收进弹窗作用域 CSS 变量，`GM_addStyle` 里用 `prefers-color-scheme: dark` 覆盖；深色下主按钮与 toast 反色（浅底深字），避免黑上黑。宿主页样式会透进弹窗（example.com 居中排版实测把参数行挤到居中），根上固定 `font-family` / `text-align: left` / `line-height`，并用根类作用域重置 `box-sizing`；不做按页面底色取主题。
- **状态样式全走 CSS**：行 hover 底色与 2px 指示条、脏行底色、脏点显隐、铅笔/小按钮/底栏按钮的 hover 都在 `GM_addStyle` 里；这些元素的颜色不写成内联（内联会压死 hover），编辑输入框的高亮边框与 ring 除外。深度卡片与段头圆点的颜色走变量，避免在 5 个渲染函数里硬编码。
- **图标**：面板头部是浅靛蓝 link 图标块；脚本 `@icon` 用同一 link 路径的反色版本（靛蓝圆角方块 + 显式白描边，不用 currentColor，16px 仍可辨）。
- **图标与 Trusted Types**：脚本 match 所有站点，部分宿主页启用 `require-trusted-types-for 'script'`，`innerHTML` 赋值会被拦（v0.6.1 前 `createIcon` 拼 SVG 串，整个弹窗建不出来）。图标改由 `document.createElementNS('http://www.w3.org/2000/svg', ...)` 逐节点构建，`ICONS` 用 `[标签, 属性]` 描述而非标记串；不要再引入 HTML 字符串拼接。
- **验证**：`node --test tests/url_viewer.url.test.mjs tests/url_viewer.popup.test.mjs`、`node --test tests/repo.test.mjs`。UI 定稿设计稿：`artifacts/查看网址-弹窗重设计`（画布 states 页 5 张）；可交互站点原型：`site/url-viewer/`（已按本轮重设计重建，场景与明暗可切）。

浏览器验证：打开 `https://example.com/?q=a%26b%3Dc&lang=C%2B%2B&tag=a%23b`，菜单打开，检查值为 `a&b=c`、`C++`、`a#b`；点铅笔改一个值、Enter，确认脏点与「1 处修改」，点应用并跳转，地址参数含义应保持。另用设计稿三段 URL 检查卡片深度与 `#` 节点；用 JVS 的编码 iframe 路由改内部一个参数，确认应用后的 `src` 仍是完整内部 URL；用无参数 URL 检查空态；切系统亮暗；用 20 个参数的地址确认头部/底部固定、列表滚动。在启用 Trusted Types 的站点（如 youtube.com）打开弹窗，确认控制台无 `TrustedHTML` 报错、图标显示完整。
