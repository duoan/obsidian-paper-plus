# Paper+ 发布计划

目标：把 Paper+ 放进 Obsidian 社区插件目录（community.obsidian.md），让别人能在 Obsidian 里直接搜索安装。

依据是 2026-12-10 时 Obsidian 官方文档的这几页：

- [Submit your plugin](https://docs.obsidian.md/plugins/releasing/submit-plugin)
- [Set up and claim](https://docs.obsidian.md/community-directory/set-up-and-claim)
- [Manage your plugin or theme](https://docs.obsidian.md/community-directory/manage-entry)
- [Developer policies](https://docs.obsidian.md/community-directory/developer-policies)
- [Submission requirements for plugins](https://docs.obsidian.md/community-directory/submission-requirements-for-plugins)
- [Plugin guidelines](https://docs.obsidian.md/plugins/releasing/guidelines)
- [FAQ](https://docs.obsidian.md/community-directory/faq)

## 1. 现在的官方流程

以前的做法是给 `obsidianmd/obsidian-releases` 仓库开 PR、等人工审核，现在不这样了。现在走社区目录网站：

1. **登录和关联**
   - 用 Obsidian 账号登录 community.obsidian.md。
   - 在个人资料里关联 GitHub。目录只拿到读取你公开资料的只读权限，用来确认仓库是你的。
2. **New plugin**：填仓库地址和 Owner（自己或组织），同意开发者政策，并承诺会持续维护（或者在不维护时下架、转让），然后提交。
3. **目录从哪里取文件**
   - 读取默认分支最新提交里的 `manifest.json`。
   - 从标签与 manifest 版本号相同的那个 GitHub release 里下载 `main.js`、`manifest.json`、`styles.css`。
   - 所以要先发 release，再提交。
4. **自动审核**：每次发新 release 都会重新扫描，分 4 个部分：
   - Manifest
   - Releases
   - Source code
   - Build verification：用你的源码重新构建，核对是否和 release 里的文件一致。

   每一项的结果分 Error、Warning、Recommendation、Pass 四种：
   - 有 Error 时，用户在 Obsidian 里装不了。
   - Warning 不影响上架。
5. **扫描时用哪个构建命令**
   - 按 `build`、`build:plugin`、`compile` 的顺序，用找到的第一个。
   - 这些不扫：`tests`、`scripts`、`docs`、`node_modules`、`esbuild.config.mjs`、`*.mjs`、`*.test.*` 等。
6. **预检**：条目建好后，可以在管理页用 **Review branch** 对任意分支、标签或提交跑一次预览扫描，不用发版。本地用官方的 ESLint 插件（`eslint-plugin-obsidianmd`）就能跑同样的检查。
7. **以后发版**：只有第一次需要提交。之后发新 release，目录会定期检测；也可以在管理页点 **Check for new releases** 立即检测。
8. **页面资料**（在 Edit listing 里填）：
   - 图标、短描述和长描述、分类、付费类型。
   - 截图：桌面最多 5 张（1200×800），手机最多 5 张（900×1600），JPEG/PNG/WebP 格式，每张不超过 5 MB。
9. **源码可以不公开**
   - 公开仓库里只放构建好的 release，源码放在私有仓库。
   - 给私有仓库装上目录的 GitHub App（只读）。目录会核对公开 release 和私有源码的构建结果是否一致。
10. **通知**：建议打开 **Action required** 邮件通知。插件检查失败、需要处理时会收到邮件。

## 2. 对照检查结果（2026-12-10）

| 要求 | 结果 |
|---|---|
| id `paper-plus` 和名字没被占用 | ✓（2026-12-10 的目录里没有重名） |
| 显示名改成 `Paper+` | ✓（2026-12-10 按你的决定改）：manifest 的 `name`、界面文字和 README 都改了，id 仍是 `paper-plus`（上架后 id 不能改）。名字合规（不含 Obsidian、不含 Plugin），11,493 个已上架插件里没有叫 Paper+ 的。随 1.0.1 发布。目录条目原来叫 Paper Plus，预览扫描因此报过名字不一致的 Warning；2026-12-11 你删掉旧草稿、新建了名为 Paper+ 的条目，之后对 1.0.1 的预览扫描没有任何 Warning |
| id、名字、描述的格式 | ✓：描述 185 字符，以动词开头，以句号结尾，没有 emoji |
| `LICENSE` | ✓：GitHub 的 license API 识别为 MIT |
| 遵守打包进来的代码的许可证 | ✓：`THIRD_PARTY_NOTICES.md` 列出所有包，许可证全文附在 `main.js` 末尾 |
| 没有 `fundingUrl` | ✓（不接受赞助就不要写这个字段） |
| 官方 ESLint 插件 | ✓：已经用的是最新版 0.6.0（2026-11-14 发布），没有错误，也没有警告。目录扫描用的规则比本地 0.6.0 严：1.0.0 审核报了 1 个 Error（`click.ts` 直接写 `element.style`，连清空也不行，改用 `setCssStyles`）和 8 个 Warning（`require()`，改成 import 和 `import()`）。2026-12-11 对标签 1.0.1 的预览扫描：Completed，只有一项 Dependencies Pass，没有 Error、Warning |
| 行为（Behavior）扫描 | ⚠（保留，2026-12-11 决定）：只在发版审核里跑，预览扫描不跑。1.0.1 的发版审核和 1.0.0 一样，有 2 个 Warning：用 `fs` 直接访问文件系统、用 `child_process` 执行命令。两个都来自 agent 路线（用本机的 Claude Code、Codex、agy 写总结），README 的 Privacy 节都写明了；去掉它们就得去掉这个功能，你选择保留。另有 2 个 Recommendation：枚举 vault 文件（论文索引）、读写剪贴板（复制标注）。都不影响上架 |
| **1.0.1 发版审核**（2026-12-11） | ✓ Completed：Releases（main.js、styles.css 的 artifact attestation 都验证通过）、Dependencies、Build verification（main.js 逐字节复现）都是 Pass；Manifest 和 Source code 没有任何问题；只剩上面那 2 个 Behavior Warning |
| **目录条目公开** | ✓（2026-12-11 你点了 Publish）：https://community.obsidian.md/plugins/paper-plus 。README 的安装说明改成从 Obsidian 的社区插件里装 |
| 不用 `innerHTML`、不打调试日志、不用全局 `app`、没有默认快捷键、命令 id 不带插件 id | ✓ |
| **构建可复现（Build verification）** | ✓：本机连续构建两次，加上从干净 clone 执行 `npm ci && npm run build`，三次得到的 `main.js` 完全相同 |
| `npm run build` 就是生产构建 | ✓：类型检查，然后 esbuild production，然后生成 CSS |
| 发版流程 | ✓：`npm version`，然后 GitHub Actions 自动建草稿 release（见第 5 节） |
| README 说明联网 | ✓：Privacy 节 |
| README 说明需要账号或付费 | ✓（2026-12-10 补上）：只有 AI 总结需要 Anthropic、OpenAI 或 Google 的账号；其他功能都不需要账号，也不用付费 |
| README 说明读写 vault 以外的文件 | ✓（2026-12-10 改正）：原先写着"不读写 vault 以外的文件"，但 agent 路线会在系统临时文件夹里放一份论文副本，还会到常见安装位置查找 agent 程序。现在这两点都写明了 |
| 用了 Node/Electron API 就必须 `isDesktopOnly: true` | ✓（2026-12-10 改）：agent 路线会加载 `fs`、`os`、`path`、`child_process`。决定只做桌面版以后，manifest 改成了 `true` |
| 设置页接入声明式设置 API（`getSettingDefinitions()`，Obsidian 1.13+） | ✓（2026-12-10 接入）：所有设置项都改成声明式。在 1.15.1 的设置搜索里搜 "Semantic Scholar"、"codex"、"highlight colors" 都能找到；当前没显示的设置项（比如没选 Codex 时的 Codex 模型）不会出现在搜索结果里 |
| `minAppVersion` 合适 | ✓（2026-12-10 改）：提到 1.15.1，也就是实际测过的版本，也是当前 Obsidian 正式版。声明式设置 API 需要 1.13 以上，原来写的 1.11.4 已经不够了 |
| 平台 | ⚠：只在 macOS 上测过。Windows 和 Linux 应该能用（agent 路线对 Windows 的路径做了处理），但没测过，README 里写明了 |
| 三个 agent 的总结都真实可用 | ✓：Codex、Antigravity 和 Claude Code 都在测试 vault 里真实跑通过。Claude Code 那次（2026-12-10）用的是 Max 订阅，22 秒写好《Attention Is All You Need》的总结和 8 个关键词，临时文件夹删干净了，也没有留下会话记录。只有直接用 Claude API key 这条路还没真实跑过（要按次付费） |
| README 有演示 | ✓：`docs/demo.gif`（40 秒，0.9 MB） |
| 仓库公开，或者走"私有源码" | ✓（2026-12-10 公开）：见第 3 节决定 1 |
| 目录截图 | ✓（2026-12-10）：`docs/screenshots/` 里 4 张 1200×800 的 PNG，每张不到 0.4 MB：暗色阅读和引用预览、从链接导入、高亮和手写、论文笔记和 graph view。都只截了 Obsidian 窗口，内容来自测试 vault |

## 3. 需要你决定的

### 已定：只做桌面版（2026-12-10）

你决定不做 iPad。于是：

- manifest 改成 `isDesktopOnly: true`，符合"用了 Node API 就必须只支持桌面"的规则。
- 本地 agent 路线（Claude Code、Codex、Antigravity）保留；没装 agent，或者在设置里选了 API key 时，用 Claude API key。
- iPad 专用的文字和 iOS 专用的 CSS 删掉了，iPad 验证清单也删了。触摸、手写笔和双指缩放的代码保留，桌面的触摸屏和数位板也用得上。

### 决定 1：源码公开还是私有（已定：公开，2026-12-10）

你选了公开这个仓库，历史保持原样。公开前查过：所有提交的作者和提交者邮箱都是 GitHub 的 noreply 地址；仓库里唯一像密钥的字符串是测试用的假 key；决策日志里的本机绝对路径改成了仓库内的相对路径。设计文档里还留着原来的 vault 路径，作为历史记录保留。

当时的两个方案：

| 方案 | 做法 |
|---|---|
| **公开这个仓库**（推荐，最简单） | 公开前先看看 `docs/superpowers/`：里面有本机路径（`~/Documents/Obsidian/Personal`、测试 vault 名），会暴露你的 macOS 用户名和 vault 的组织方式，敏感程度低。不想公开这些的话，公开前删掉这个目录，并用一份全新的历史发布（因为旧提交里还有这些文件） |
| 源码保持私有 | 另建一个公开仓库，只放 release。给私有仓库装上目录的 GitHub App，目录用它核对构建结果。`release.yml` 要改成把文件发到那个公开仓库。另外，MIT 许可证配私有源码有点别扭（开发者政策说闭源"逐个处理"），不过目录明确支持这种做法 |

### 决定 2：其他

- **付费类型选 Optional payment**：FAQ 说，依赖付费的第三方服务就选这个。AI 总结必须用付费 API 或订阅，其他功能免费。
- **首个提交版本用 `1.0.0`**。在那之前，可以先发 `0.x` 给自己和少数人用 BRAT 试用（见第 6 节）。

## 4. 提交前的清单

按顺序：

1. ✓ 确定 `minAppVersion`（1.15.1）。
2. ✓ 设置页接入 `getSettingDefinitions()`，lint 没有警告了。
3. ✓ 按决定 1 处理仓库（已公开）。
4. ✓ 准备桌面截图，1200×800：见 `docs/screenshots/`。只做桌面版，不需要手机截图。
5. 发 `1.0.0`（见第 5 节），然后到 community.obsidian.md 提交。
6. 看自动审核的结果，有 Error 就修，然后发 `1.0.1`。
7. 在 Edit listing 里填好图标、描述、分类、付费类型和截图，然后 Publish。

## 5. 每次发版的流程

仓库里已经配好：

- `npm version <x.y.z>`
  - 更新 `package.json`、`manifest.json`、`versions.json`，并自动提交。
  - 打一个不带 `v` 前缀的标签（`.npmrc` 里设了 `tag-version-prefix=""`）。
  - Obsidian 要求标签和 manifest 的版本号完全一致，并且只接受 `x.y.z` 格式。
- `.github/workflows/release.yml`：推送这样的标签后，GitHub Actions 依次做这些事：
  1. 检查标签和 manifest 版本号一致。
  2. 跑类型检查、lint 和测试。
  3. 构建。
  4. 给这三个文件生成签名的构建来源证明（GitHub artifact attestation，2026-12-10 加上，目录审核建议的）。任何人都能用 `gh attestation verify main.js --repo duoan/obsidian-paper-plus` 核对文件确实是这个仓库构建的。
  5. 建一个**草稿** release，附上 `main.js`、`manifest.json`、`styles.css`。
- `.github/workflows/ci.yml`：每次推送 main 或开 PR 时跑同样的检查。

步骤：

```bash
npm version 1.0.0
git push origin main --follow-tags
```

然后到 GitHub 的 Releases 页面，检查草稿里的三个文件，补上更新说明，点 Publish。只有发布后的 release 用户才看得到。

另外两点：

- 依赖有更新时，`npm run build` 会重新生成 `THIRD_PARTY_NOTICES.md`，记得一起提交。
- Build verification 用的是 `npm run build` 的产物，所以 release 里的文件必须由打标签那个提交构建出来。上面的 Actions 流程正是这样做的，不要手动上传自己本机构建的文件。

## 6. 进目录之前先小范围试用（可选）

- **手动安装**：从 release 下载三个文件，放进 `<vault>/.obsidian/plugins/paper-plus/`。
- **[BRAT](https://github.com/TfTHacker/obsidian42-brat)**：在 BRAT 里添加仓库地址，就能自动收到新版本。BRAT 从 GitHub release 下载，所以 release 所在的仓库要公开。

## 7. 上架以后要守的规则

- **不能做的**：客户端数据收集、插件自己下载或更新代码、从网络加载广告、混淆代码。
- **要先写进 README 再发版的**：以后新增的联网功能、需要账号或付费的功能、读写 vault 以外的文件。
- **改名**：名字可以通过改 `manifest.json` 来更新，但新名字不合规的话插件会被下架。插件 id 上架后不能改。
- **维护**：长期不维护或严重损坏的插件可能被移出目录。要处理 issue，Obsidian 升级后要检查兼容性。
- **宣传**：上架以后可以在 Obsidian 论坛的 Share & showcase 版块发帖，也可以在 Discord 的 `#updates` 频道发（需要 developer 角色）。

## 8. 风险

- **体积**：`main.js` 约 3.5 MB，主要是 pdf.js。在桌面上加载很快，但下载和更新比一般插件大。
- **Windows 和 Linux 没在 Obsidian 里测过**：单元测试从 2026-12-11 起在 CI 里跑 Linux、Windows、macOS 三个平台，但真实的界面只在 macOS 上试过。有人报问题时，需要在那两个平台上复现。
- **Claude 模型**：默认模型 id 写在设置里。Anthropic 下线这个模型后，用户要手动改，或者等插件更新默认值。
- **本地 agent 路线**：
  - **订阅额度**：用户的 agent 如果登录的是订阅（Claude Pro/Max、ChatGPT、Google），这个插件就是让第三方工具使用订阅额度。Anthropic 对第三方产品使用 claude.ai 登录有限制：Agent SDK 文档写过，未经批准，第三方开发者不能在自己的产品里提供 claude.ai 登录或它的额度。OpenAI 和 Google 的条款也要各查一遍，确认是否适用于"运行用户自己装的 agent"。
  - **命令行参数会变**：Codex 的 `--disable <功能名>`、agy 的 stream-json 输入格式（文档没写，是从程序里查出来的），都可能在新版本里改掉。改了以后，总结会显示 agent 自己的报错，不会写坏笔记；但插件需要跟着更新。
- **外部 API**：
  - Semantic Scholar 不带 key 时限流比较严。
  - arXiv 要求每 3 秒最多 1 个请求，导入时已经遵守。
  - 这些服务改接口时，引用解析和导入会受影响。失败时插件会提示，不会写坏笔记。
  - 从链接导入靠的是网页里的 `citation_*` 元数据和 PDF 链接。网站改版，或者加上人机验证（OpenReview 现在就是这样，所以插件对它单独提示），导入就会失败。

## 9. 1.1.0（2026-12-11 发布）

1.0.1 之后的改动，2026-12-11 按你的决定发成 `1.1.0`：

- **修复**：快速切换论文时，控制台不再出现 pdf.js 的报错（`Unable to initialize viewer`、`Transport destroyed`）。
- **新功能**：没有内部链接的 PDF（如 Segment Anything、部分出版社或打印出来的 PDF），也能点引用了。插件从页面文字里读出参考文献列表，把 `[12]` 和 `(Gehring et al., 2016)` 这类引用变成链接，点击、⌘ 点击、悬停预览都和普通引用一样。有内部链接的 PDF 不受影响。
- **CI**：单元测试也在 Windows 和 macOS 上跑。

发布检查：Release 工作流每一步都通过（含构建来源证明）；草稿里的 `main.js`、`manifest.json`、`styles.css` 和本地构建逐字节相同，三个文件的 `gh attestation verify` 都通过；发布后 latest 是 `1.1.0`，公开下载的文件也和本地构建相同。目录会自动对新版本跑发版审核，结果出来后记在这里。
