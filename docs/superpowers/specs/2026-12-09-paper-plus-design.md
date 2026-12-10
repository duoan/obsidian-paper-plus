# Paper Plus：Obsidian 论文阅读插件 设计与实施计划

## Context

用户在 Obsidian 里读 ML/LLM 论文。现在 vault `~/Documents/Obsidian/Personal` 的 `Papers/` 里只有 3 篇手写的主题笔记，没有 PDF。用户想要：
1. GoodNotes 式的标注：高亮、下划线、钢笔、荧光笔、激光笔、批注和笔记。
2. PDF 跟随系统主题变暗。
3. 点论文里的引用时，用浏览器打开被引论文，而不是跳到文末。
4. 借助 Obsidian 的双链和 graph view 建一个论文知识库：自动笔记、关键词、引用关系图。

调研结论（2026-12）：
- 没有现成插件把这几件事放在一起做。
  - Annotator 0.3 最接近，但没在真 iPad 上测过，没有激光笔，没有「引用用浏览器打开」，也没有知识库。
  - PDF++ 自 2025-08 后没发新版，依赖 Obsidian 内部接口，被 1.12 版弄坏过。
- 项目目录 `/Users/duoan/Projects/obsidian-paper-plus` 是空的，从零开始。用户的 Obsidian 是 1.15.1，Obsidian Sync 没开，用 iCloud。

## 已和用户确认的决定

| 问题 | 决定 |
|---|---|
| 设备 | Mac 和 iPad（Apple Pencil）都用，标注要两端同步 |
| 同步 | **iCloud**（不合并修改，只会整文件覆盖或生成冲突副本） |
| PDF 来源 | 全放 vault，不接 Zotero；插件负责从 arXiv/DOI 导入 |
| 范围 | 完整自己做，分阶段交付，每个阶段都能单独用 |
| 自动笔记 | 元数据 + AI 总结（用户自己的 API key，可关闭） |
| AI 输出语言 | **全部英文**（总结和关键词/概念名都用英文） |
| 未导入的参考文献 | 写成空链接 `[[论文标题]]`，不建文件，导入后自动接上 |
| 渲染方案 | **B：自带 PDF.js，自建论文阅读视图**，不 patch Obsidian 内部 PDF 阅读器 |

## 目标 / 非目标 / 反目标

**目标**
- 标注
  - 文字高亮、下划线、批注、页面便签。
  - 钢笔（带压感）、荧光笔、激光笔（不保存）、整笔橡皮。
  - Mac 和 iPad 都好用。
- 暗色：PDF 跟随 Obsidian 明暗主题，背景用主题色，位图不反色；每篇论文可一键切回原样。
- 引用
  - 点 `[12]` 时用浏览器打开被引论文（arXiv > DOI > Semantic Scholar > Google Scholar 搜索）。
  - 悬停或长按可预览。
  - ⌘/Ctrl-点击保留原来的跳转，并提供返回按钮。
- 知识库
  - arXiv/DOI 一键导入；每篇论文一篇笔记，包括元数据、英文 AI 总结、标注汇总和参考文献。
  - 关键词写成 `[[Concept]]` 链接，参考文献写成双链或空链接，在 graph view 里形成论文网络。

**非目标（v1）**
- Zotero 集成。
- 扫描版 PDF 的 OCR。
- 没有内部链接的 PDF 的引用识别。
- 针对论文的 AI 追问。
- 多人协作。
- 上架社区插件市场：先自用，但代码按可上架的标准写。

**反目标（即使能跑也算失败）**
- 标注被锁在私有格式里：标注数据必须是普通 markdown，插件卸载后仍可读、可搜索。
- iPad 上卡顿、误触，手写延迟明显。
- 两台设备在同步之前都改过之后，标注丢失（iCloud 下这是最现实的风险）。
- 往 vault 里塞大量占位文件。
- Obsidian 一升级插件就坏。

## 约束

- 必须在 iOS/iPadOS 移动端运行：`isDesktopOnly: false`，不用 Node/Electron API。网络请求用 `requestUrl` 或 fetch。
- 只用 Obsidian 公开 API，不 monkey-patch 内部 PDF 视图。
- **iCloud 同步**
  - 整文件同步，不合并。两台设备在同步前改了同一个文件，会一个覆盖另一个，或者生成「X 2.md」冲突副本。
  - iOS 上的 Obsidian 往往只在前台时才同步。
  - 因此：**插件写入的数据文件一律「每台设备只写自己的文件」**，读取时合并（见 §4）。
  - 插件尽量不重写用户会编辑的笔记，只在用户明确操作时写入（导入、生成总结、刷新参考文献）。
- iOS 上 iCloud 里的文件可能还没下载到本地，读文件失败要优雅提示。
- 开发和测试只在专门的测试 vault 里进行。不碰用户的 Personal vault，除非用户明确说可以。

## 方案对比（已选 B）

- **A：在 Obsidian 自带的 PDF 阅读器上加层**（PDF++、Annotator 的做法）
  - 工作量小，原生功能都保留。
  - 但依赖内部接口，升级易坏；暗色只能用 Obsidian 自带的 PDF.js 5.3 能做到的程度；和别的 PDF 插件抢同一个视图。
- **B：自带 pdfjs-dist，自建 `PaperView`**（选中）
  - 用 pdfjs-dist 官方的 `PDFViewer`、`EventBus`、`PDFLinkService`、`PDFFindController` 组件，滚动、缩放、搜索、选字、目录都现成。
  - 渲染完全可控，只用公开 API，抗升级。
  - 代价：插件体积多 2–3 MB；`[[x.pdf#page=3]]` 这类深链要由我们的视图自己处理。
- 放弃了「fork Annotator」：要继承它的数据格式和设计，后面改起来受限。

## 设计

### 1. 架构与目录
```
src/
  main.ts                 插件入口、命令、设置、打开方式重定向
  settings.ts
  device.ts               本机设备 ID
  reader/   PaperView (FileView) + toolbar + 每页图层（高亮层 / 手写 SVG 层 / 实时绘制层）
  theme/    暗色渲染
  store/    按设备拆分的记录日志：读取、合并（LWW）、写入、压缩（标注和手写共用）
  annotations/  标注模型、markdown 编解码、笔记里的汇总视图
  ink/      指针输入、perfect-freehand 渲染、墨迹编解码
  citations/    内部链接 → 参考文献条目抽取、解析成 URL、悬停预览
  library/  导入、元数据客户端（arXiv / Semantic Scholar / OpenAlex / Crossref）、论文笔记写入、回链
  ai/       Claude 总结
tests/      vitest 单测（只测纯逻辑模块）
```
- 构建：沿用 Obsidian sample plugin 的写法（TypeScript + esbuild）。pdfjs-dist 的 worker 以字符串形式打进 main.js，运行时用 Blob URL 启动。需要验证 iOS WebView 上 module worker 能不能跑；不能的话退回经典 worker 或主线程。
- **用 PaperView 打开 PDF**：`.pdf` 扩展名归 Obsidian 核心所有，`registerExtensions(['pdf'])` 预计会冲突。做法是：
  - 监听 `active-leaf-change` / `file-open`。当核心 PDF 视图打开的是一篇论文，且设置里开了「默认用 Paper Plus 打开」时，执行 `leaf.setViewState({type: 'paper-plus-view', state: {file}})`，并保留 eState 里的 subpath。
  - 文件右键菜单提供「用 Paper Plus 打开」和「用默认阅读器打开」。
- **深链**：`[[x.pdf#page=3&ann=<id>]]` 打开后，由 PaperView 的 `setEphemeralState` 处理，跳到对应页或对应标注并闪烁提示。需要验证 Obsidian 会不会把自定义参数原样传进 subpath。
- **设备 ID**：首次运行时生成，例如 `mac-3f9a` 或 `ipad-7c21`（平台名加随机后缀）。存在本机的 `app.saveLocalStorage` 里，没有这个接口就用 `localStorage`。**不能存进插件的 data.json**，因为它会经 iCloud 同步到另一台设备。

### 2. 暗色
- 三种模式：跟随主题（读 `body.theme-dark`）/ 总是亮 / 总是暗。工具栏上可以给单篇论文切回原样。
- 渲染方式：每页渲染成 canvas 后做像素重映射。保持色相、反转亮度：白色映射到 `--background-primary`，黑色映射到 `--text-normal`。位图区域跳过不处理。
  - 位图区域优先用 pdfjs-dist 的 `recordImages` / `imageCoordinates` 拿到。需要确认是哪个版本引入的。
  - 如果用不了，就遍历 operator list 里的 `paintImageXObject` 和它的变换矩阵，算出边界框。
- 矢量图也会被重映射，这一点可以接受，单篇切回原样就能解决。
- 暗色下高亮的混合模式从 multiply 改为 screen 或 soft-light。
- 性能要求：iPad 上翻页不卡。像素处理是否放进 worker，由实现时测量后决定。

### 3. 引用
- 点击带内部目标的链接注解时：
  1. 解析目标，得到（页码, x, y）。
  2. 判断它是不是引用：目标名以 `cite.` 开头，或者落在参考文献章节里。图、章节、公式这类链接照常跳转。
  3. 抽出参考文献条目的原文。思路参考 PDF++ 的 `src/bib.ts`，动手前先确认它的许可证，借用的地方要注明出处。
- 把条目解析成 URL，按顺序尝试：
  1. 条目原文里直接有的 arXiv ID、DOI 或 URL。
  2. 和本论文 Semantic Scholar 参考文献列表做标题模糊匹配。`/paper/{id}/references` 每篇只请求一次，结果缓存。
  3. Crossref `query.bibliographic`，配一个分数阈值。
  4. 都不行就用 Google Scholar 搜索条目原文。
- 用 `window.open(url)` 打开外部浏览器，需要验证 iPad 上的行为。PDF 里本来就是外部 URL 的链接，同样用浏览器打开。
- 悬停（Mac）或长按（iPad）弹出卡片：条目原文，解析出的标题、作者、年份和摘要片段，以及三个按钮：[浏览器打开] [导入到 vault] [跳到参考文献]。
- ⌘/Ctrl-点击走原来的跳转，工具栏提供后退和前进。

### 4. 存储：按设备拆分的记录日志（为 iCloud 设计）
- 每篇论文有一个稳定的 `paperKey`：arXiv ID，没有就用 DOI 的 slug，再没有就用文件名的 slug。论文笔记的 frontmatter 里写 `pp-key`。
- 数据文件夹：`Papers/_data/<paperKey>/`。
  - 里面每台设备两个文件：`annotations.<deviceId>.md` 和 `ink.<deviceId>.md`。
  - **每个文件只由它对应的那台设备写入**，所以永远不会产生写冲突。
- 每条记录的结构是 `{id, ts, deleted?, ...data}`。合并规则：**同一个 id 取 `ts` 最大的那条**（last-writer-wins）。
  - 修改或删除另一台设备创建的标注时，在本机自己的文件里写一条更新的记录（删除则写 `deleted: true` 的墓碑记录）。
  - 每台设备可以随时压缩（重写）自己的文件。
- 读取时合并该目录下**所有**匹配的文件，包括 iCloud 生成的「… 2.md」冲突副本，所以冲突副本也不会丢数据。
- 监听 `vault.on('create'|'modify'|'delete')`：另一台设备的文件同步过来时，PDF 上的标注实时刷新。
- 数据文件本身就是可读的 markdown，卸载插件后仍能看，也能被 Obsidian 搜索到。README 里说明如何在 graph view 里用 `-path:Papers/_data` 把它们过滤掉。

### 5. 文字标注（高亮 / 下划线 / 批注 / 便签）
- `annotations.<deviceId>.md` 里每条标注是一个 callout 块，位置信息和元数据放在 Obsidian 注释里（阅读视图里看不到）：
  ```
  > [!pp-highlight|yellow] [[1706.03762.pdf#page=3&ann=k3j2|p.3]]
  > The dominant sequence transduction models are based on ...
  >
  > my comment
  > %%pp {"id":"k3j2","ts":1765300000000,"p":3,"t":[12,0,14,5],"r":[[x,y,w,h]]}%%
  ```
  - `t` 是文本层的区间（item 下标和偏移），`r` 是 PDF 坐标里的矩形。文本层对不上时用 `r` 兜底。便签只有 `r`，没有 `t`。
- **论文笔记里的标注汇总**：论文笔记里放一个 ` ```paper-plus annotations``` ` 代码块，由 `registerMarkdownCodeBlockProcessor` 渲染合并后的全部标注（按页排序，每条可点回 PDF）。
  - 这样标注时完全不用改论文笔记，避免和用户在笔记里的编辑发生 iCloud 冲突。
  - 另提供命令「Copy annotations as markdown」，用户想把标注固化进笔记时可以手动粘贴。
- 批注在 PDF 视图里点开标注编辑，写入本机文件。
- 颜色：5 色调色板可配置，可选给颜色起名字（如 黄=重点、红=疑问）。
- 这篇 PDF 还没有论文笔记时，第一次标注会先建一个最简笔记，阶段 4 再补全。

### 6. 手写（钢笔 / 荧光笔 / 激光笔 / 橡皮）
- 输入用 Pointer Events。
  - iPad：`pointerType === 'pen'` 画线，手指照常滚动和缩放（用 `touch-action` 控制）。
  - Mac：只有选了笔类工具时鼠标才画线，否则正常选字。
  - 支持的话用 `getCoalescedEvents` 让线条更顺。
- 笔画存成 PDF 坐标（页内）：`{id, ts, page, tool, color, width, opacity, points: [[x,y,pressure],...]}`。
- 渲染
  - perfect-freehand 生成轮廓，画成每页一个 SVG 图层（viewBox = 页面框），缩放时不用重画。正在画的那一笔画在 canvas 叠加层上。
  - 荧光笔：宽度恒定、半透明、multiply 混合（暗色下用 screen）。
  - 激光笔：用 rAF 让轨迹随时间淡出，不保存。
  - 橡皮：整笔命中测试，擦掉别的设备画的笔画时写墓碑记录。
- 撤销和重做覆盖手写和文字标注，只在当前会话内有效。
- 存储：`ink.<deviceId>.md`，正文是一个代码块，每笔一行 JSON。保存做防抖。
- 卸载插件后，手写本身看不到。需要时用「导出带标注的 PDF」（§9）保留。
- 如果 iPad 的「随手写」（Scribble）抢输入，就在设置页和 README 里说明怎么关掉。

### 7. 导入与论文笔记
- 命令 **Import paper**：输入 arXiv URL 或 ID、DOI、Semantic Scholar URL。
  1. 取元数据：arXiv API（Atom XML，经 `requestUrl`，每 3 秒最多 1 次请求）；Semantic Scholar 取 DOI、venue、references；OpenAlex 兜底。
  2. 下载 PDF：arXiv 直接下载；DOI 用 Semantic Scholar 的 `openAccessPdf`，没有就提示用户自己放 PDF。
  3. 保存为 `Papers/pdf/<paperKey>.pdf`，并新建 `Papers/<标题>.md`。
- 命令 **Create note for this PDF**（处理 vault 里已有的 PDF）：从前几页文字和 PDF 元数据里识别 arXiv ID 或 DOI；识别不出就用 Semantic Scholar `/paper/search/match` 按标题匹配。
- 笔记 frontmatter：`pp-key, title, authors, year, venue, arxiv, doi, url, pdf: "[[...]]", keywords: ["[[Concept]]", ...], status: to-read|reading|done, added, tags: [paper], aliases: [arXiv-id, 短标题]`。
- 正文依次是：Abstract → AI Summary（受管区块）→ ` ```paper-plus annotations``` ` → References（受管区块）。
  - 受管区块用 `%% pp:begin x %%` / `%% pp:end %%` 标出边界，插件只在用户明确操作时重写这些区块。
  - 用户自己的笔记写在受管区块之外，插件不会动。
- **已有笔记**：插件只改带 `pp-key` 的笔记。按 arXiv ID 或 DOI 认论文；文件名冲突时加后缀，绝不覆盖。用户 `Papers/` 里现有的主题笔记不受影响。
- **文件名规范化**：笔记文件名和参考文献链接用同一个 `sanitizeTitle()`（以 Semantic Scholar 或 arXiv 的规范标题为准）。这样空链接 `[[Title]]` 在论文导入后会自动生效。
  - 导入新论文时，如果旧笔记里有同一个 arXiv ID 或 DOI 但链接文字不一致的空链接，插件会顺手改正。这一步发生在导入这个明确操作里。
- References 区块每条一行：已在 vault 的写成 `[[笔记名]]`；没导入的写成 `[[Canonical Title]]`（空链接），后面跟年份和 arXiv/DOI 外链。
- 关键词：写成 `[[Concept]]`（英文），同时放进 frontmatter 和正文。需要验证 graph 会不会把 frontmatter 里的链接算作边。不自动建概念笔记，另提供命令「Create concept notes」（放在 `Concepts/`）。

### 8. AI 总结（Claude，英文输出）
- 依赖 `@anthropic-ai/sdk`（TypeScript）。用户在设置里填自己的 API key。
  - 优先存进 Obsidian 的 SecretStorage API（每台设备的钥匙串，不随 iCloud 同步），需要确认 1.15 有没有这个接口。
  - 没有的话存在本机 localStorage，**不存 data.json**，因为它会经 iCloud 同步。
  - 每台设备各填一次 key。
- 默认模型 `claude-opus-5-5`（$4 / $20 每百万 token；一篇约 20 页的论文大约 0.2 美元），设置里可以改模型 ID。显式设置 `output_config.effort: "medium"`。
- 输入是整篇 PDF，作为 base64 的 `document` 块发送（上限 32 MB / 600 页）。
- 输出用结构化格式：`client.messages.parse` + `zodOutputFormat`，schema 为 `{one_line, summary, problem, method, results, limitations, keywords[]}`，全部英文。
  - prompt 里附上 vault 里已有的概念名和关键词，让模型优先复用，避免「MoE」和「Mixture of Experts」变成两个节点。
- 读取内容前先检查 `stop_reason`（处理 `refusal`）。如果和 parse 兼容，打开服务端 fallback：`betas: ["server-side-fallback-2026-07-01"]`，`fallbacks: "default"`。
- 运行环境是 WebView：SDK 用 `dangerouslyAllowBrowser: true`（选项名以 SDK 仓库为准）。如果 iOS 上 fetch 或 CORS 不通，就给 SDK 传一个基于 `requestUrl` 的自定义 fetch（不用流式）。
- 触发方式：设置项「导入时自动生成」默认关，另有命令或按钮 **Generate summary**。重新生成只替换 AI Summary 区块。

### 9. 导出
- 命令 **Export annotated PDF**：生成 `<名>.annotated.pdf` 副本，原文件不动。用 `@cantoo/pdf-lib` 写入 Highlight、Underline、Text 和 Ink 注解；Ink 带 /AP 外观流，保证其他阅读器看到的笔画粗细一致。

### 设置项
默认打开方式、暗色模式、调色板和颜色名、论文文件夹（`Papers/`）、PDF 子文件夹、数据文件夹、Semantic Scholar API key（可选，存本机）、Claude API key（存本机）和模型、导入时自动总结、引用点击行为（浏览器 / 跳转）。

## 分阶段交付（每个阶段都能单独用）

| 阶段 | 内容 | 完成标准 |
|---|---|---|
| P0 脚手架 | git init、TS + esbuild、打包 pdfjs-dist 和 worker、vitest、eslint、测试 vault、部署脚本 | `npm run build` 后插件出现在 iCloud 测试 vault 里，Mac 和 iPad 上都能启用 |
| P1 舒服地读 | PaperView（滚动、缩放、搜索、目录、选字）、打开重定向、深链、暗色、引用（点击用浏览器打开、悬停预览、⌘ 点击跳转、后退） | Mac 和 iPad 上打开样例论文：暗色下图片不反色；点 `[n]` 在浏览器打开正确的论文 |
| P2 文字标注 | 按设备拆分的日志存储（store/）、高亮、下划线、批注、便签、笔记里的标注汇总代码块、双向跳转 | Mac 和 iPad 离线时各自标注，联网同步后两边都看到全部标注，一条不丢 |
| P3 手写 | 钢笔、荧光笔、激光笔、橡皮、撤销；墨迹日志 | iPad 上 Pencil 画线流畅，手指滚动；同步到 Mac 后笔迹一致；跨设备擦除生效 |
| P4 知识库 | 导入、元数据、论文笔记、References 双链和空链接、回链、英文 AI 总结、关键词 | 导入 3 篇互相引用的论文，graph 里出现论文与概念的网络，空链接导入后自动接上 |
| P5 导出与打磨 | 导出带标注的 PDF、设置页完善、README | 导出的 PDF 在 Preview 里能看到全部标注 |

## 我替你做的决定（请在审阅时检查）
- 插件名 **Paper Plus**，id `paper-plus`，跟项目目录名一致。
- AI 用 Claude，默认 Opus 5.5；导入时自动总结默认关；API key 存本机，每台设备各填一次。
- 标注和手写存在 `Papers/_data/<paperKey>/` 下，按设备分文件，读时合并。论文笔记里用一个代码块实时显示标注汇总，不往笔记正文里写标注。
- 插件只改带 `pp-key` 的笔记，你现有的 `Papers/` 笔记不受影响。
- 手写在卸载插件后靠导出 PDF 保留，不额外生成图片。
- 阶段顺序：阅读 → 文字标注 → 手写 → 知识库 → 导出。
- v1 界面只做英文，文案集中管理。
- 非 hyperref PDF 的引用识别、AI 追问、自动建概念笔记都往后放。
- 你的 Personal vault 现在在 `~/Documents` 里，iPad 上打不开。要在 iPad 上用，需要你自己把它搬到 iCloud Drive 的 `Obsidian` 文件夹。这不在插件开发范围内，我不会去动它。

## 留给实现时决定
具体 UI 布局和图标；暗色像素处理放主线程还是 worker；墨迹文件要不要按页拆分；模糊匹配的阈值；默认文件夹名；日志压缩的时机。

## 实施步骤（批准后）
1. 在项目目录 `git init`，把本设计存为 `docs/superpowers/specs/2026-12-09-paper-plus-design.md` 并提交。
2. 新建测试 vault：`~/Library/Mobile Documents/iCloud~md~obsidian/Documents/PaperPlusTest/`（iCloud 的 Obsidian 文件夹，iPad 上能直接打开）。
   - 写 `npm run deploy` 脚本，把 `main.js`、`manifest.json`、`styles.css` **复制**（不用 symlink，iCloud 不同步 symlink）到它的 `.obsidian/plugins/paper-plus/`。
   - 样例 PDF（如 arXiv 1706.03762、2401.04088）下载前先征得用户同意。
3. 调用 superpowers:writing-plans，为 P0+P1 写详细任务清单。纯逻辑模块按 TDD 来，包括：引用条目抽取、URL 解析、标注编解码、日志合并（LWW 和墓碑）、`sanitizeTitle`、元数据解析。
4. 按阶段实现。每个阶段结束都要跑验证、提交，并把 iPad 验证清单交给用户，然后再进入下一阶段。

## 验证
- 自动化：`npm run build`、`tsc --noEmit`、eslint、vitest。单测用固定样本：arXiv Atom、Semantic Scholar JSON、pdf.js text content 片段、标注和墨迹的 markdown 往返、多设备日志合并（含冲突副本和墓碑）。
- 桌面端到端：在测试 vault 里，我通过 computer-use 操作 Obsidian 截图，检查暗色、引用点击（看浏览器打开的 URL）、标注往返。如果 Obsidian CLI（vault 配置里已开启）支持重载插件或执行命令，就用它加速验证。
- iPad：iOS 模拟器装不了 Obsidian，只能由用户在真机上按清单验证（每个阶段一份）。测试 vault 通过 iCloud 自动到达 iPad。
- 多设备：P2 起，按清单做「两端离线各自标注 → 同步 → 核对」的测试。
- AI 总结：用用户的 key 真实调用一次，会花钱，调用前先问。
