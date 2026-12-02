# AGEDM 设计参考（不发布）

这里只放设计阶段用的本地参考，不上站点：

- `site-reference.html`：agedm.io 一周更新页的 HTML 快照，配 `assets/` 里的海报、原站 Bootstrap、Bootstrap Icons 与 main.css（`https://cdn.xmfxgjzx.com/age/statics/css/main.css?v=2026082402`）。只作参考，不发布。
- `verify-alignment.py`：像素中心回归检查，读取真实截图，依赖本机 Pillow；用法见 `site/agedm/README.md`。
- `search-preview.png`：搜索按钮场景的定稿截图。

展示页在 `site/agedm/`：`index.html` 用 `skeleton.html` 占位骨架（不含原站内容与样式），`search.html` 是搜索按钮场景。
