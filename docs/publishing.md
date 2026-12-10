# Paper Plus 发布计划

把 Paper Plus 放进 Obsidian 社区插件目录（community.obsidian.md），让别人能在 Obsidian 里搜索安装。依据是 2026-12 时 Obsidian 官方文档里的这几页：Submit your plugin、Developer policies、Submission requirements for plugins、Manifest、Plugin guidelines。

## 1. 现在已经满足的

| 要求 | 状态 |
|---|---|
| 插件 id `paper-plus` 和名字 "Paper Plus" 没被占用 | 已查（2026-12-10 的目录里有 11,467 个插件，没有重名） |
| id 只含小写字母和连字符，不以 `plugin` 结尾，不含 `obsidian` | ✓ |
| 名字不含 "Obsidian"、"Plugin"，只用基本拉丁字符 | ✓ |
| 描述不超过 250 字符，以句号结尾，没有 emoji，PDF/AI 大写 | ✓（185 字符） |
| 仓库根目录有 `README.md`、`LICENSE`、`manifest.json` | ✓（MIT） |
| 遵守打包进来的代码的许可证 | ✓：`THIRD_PARTY_NOTICES.md` 列出 15 个包（pdf.js 和 Anthropic SDK 是 Apache-2.0）；生产构建把这些许可证全文附在 `main.js` 末尾（用户只装 `main.js`、`manifest.json`、`styles.css` 三个文件，所以许可证必须跟着 `main.js` 走）；README 的 License 节也写了 |
| README 说明联网：用了哪些服务、为什么 | ✓：README 的 Privacy 节（Semantic Scholar、Crossref、arXiv、OpenAlex、Anthropic） |
| 不收集数据，不自动更新，没有广告，不读写 vault 外的文件 | ✓ |
| 不用 Node/Electron API（`isDesktopOnly: false`） | ✓：网络走 `requestUrl`，文件走 Vault API |
| 没有默认快捷键；命令 id 不带插件 id；没有示例代码 | ✓ |
| 设置页：第一组不加标题，用 `setHeading()`，标题里不写 "settings" | ✓ |
| 不用 `innerHTML`；颜色用 Obsidian 的 CSS 变量 | ✓（eslint-plugin-obsidianmd 检查） |
| `versions.json` | ✓（`npm version` 会自动更新它） |

## 2. 提交前还要做的

按顺序：

1. **iPad 适配（P6）并在真机上按清单验证。** manifest 写的是 `isDesktopOnly: false`，也就是对外承诺手机和 iPad 能用。如果想先发桌面版，就临时把它改成 `true`，iPad 适配完再改回来。
2. **真实调用一次 Claude 总结。** 2026-12-10 已经在测试 vault 里用 Codex（1706.03762，16 秒）和 Antigravity（2401.04088，37 秒）各生成了一次真实总结，结果正确，关键词也写进了笔记。Claude 这条路（Claude Code 或 API key）还没拿到过真实结果：本机 Claude Code 登录的 Console 账户余额不足（"Credit balance is too low"）。给账户充值，或者让 Claude Code 换个账户登录之后，再跑一次（按 API 计费时大约 $0.2–0.4 一篇）。
3. **设置页接入 Obsidian 1.13 的声明式设置 API（`getSettingDefinitions()`）。** 不接的话，Obsidian 1.13 及以后的设置搜索里搜不到 Paper Plus 的设置项。lint 里剩下的那条警告就是这个，目录的自动审核很可能也会提示。
4. **确定 `minAppVersion`。** 现在是 1.11.4，因为 API key 用的 secret storage（`secretStorage.getSecret`）是 1.11.4 才有的。但插件只在 1.15.1 上测过。二选一：在 1.11.4 上测一遍；或者把它提到你实际测过的最低版本。官方的建议是：拿不准就填最新的稳定版。
5. **README 加截图或 GIF。** 目录页面会展示 README 的开头部分。截图放在仓库里（例如 `images/reader-dark.png`），用相对路径引用，目录会自动改写链接。建议放这几张：暗色阅读、高亮加批注、手写、引用悬停卡片、论文笔记和 graph view。
6. **仓库公开。** 目录从公开的 GitHub 仓库读 `manifest.json` 和 release。公开之前先看一下 `docs/superpowers/` 下的设计和计划文档：里面有本机路径（`~/Documents/Obsidian/Personal`、测试 vault 的名字），会暴露你的 macOS 用户名（和 GitHub 用户名相同）以及 vault 的组织方式。敏感程度低。如果不想公开，就在公开前删掉这个目录，并且用一个全新的历史发布（因为旧提交里仍然有这些文件）。
7. **定版本号。** 建议先发 `0.x` 给自己和少数人试用（见第 4 节），进目录时用 `1.0.0`。

## 3. 每次发版的流程

仓库里已经配好：

- `npm version <x.y.z>`：更新 `package.json`、`manifest.json`、`versions.json`，提交，并打一个不带 `v` 前缀的标签（`.npmrc` 里设了 `tag-version-prefix=""`）。Obsidian 要求标签和 manifest 的版本号完全一致，并且只接受 `x.y.z` 格式。
- `.github/workflows/release.yml`：推送这样的标签后，GitHub Actions 会依次检查标签和 manifest 版本号一致、跑类型检查、lint 和测试、构建，然后建一个**草稿** release，附上 `main.js`、`manifest.json`、`styles.css`。
- `.github/workflows/ci.yml`：每次推送 main 或开 PR 时跑同样的检查。

步骤：

```bash
npm version 1.0.0
git push origin main --follow-tags
```

然后到 GitHub 的 Releases 页面，检查草稿里的三个文件，补上更新说明，点 Publish。只有发布后的 release 用户才看得到。

依赖有更新时，`npm run build` 会重新生成 `THIRD_PARTY_NOTICES.md`，记得把它一起提交。

## 4. 进目录之前先小范围试用（可选）

- 手动安装：从 release 下载三个文件，放进 `<vault>/.obsidian/plugins/paper-plus/`。
- [BRAT](https://github.com/TfTHacker/obsidian42-brat)：在 BRAT 里添加仓库地址，就能自动收到新版本。BRAT 从 GitHub release 下载，所以仓库要先公开。

## 5. 提交到社区目录

1. 用 Obsidian 账号登录 community.obsidian.md。
2. 关联 GitHub 账号，目录借此确认仓库是你的。
3. 添加插件。目录读取**默认分支最新提交**里的 `manifest.json`，并下载标签和 manifest 版本号一致的那个 release 里的文件。所以先发布 release，再提交。
4. 审核是自动的。有问题的话，目录会给出说明。改完以后发一个版本号更高的新 release。自动审核的错误全部解决之前，别人在 Obsidian 里装不了这个插件。

上架以后（可选）：在 Obsidian 论坛的 Share & showcase 版块发帖；在 Discord 的 `#updates` 频道发布（需要 developer 角色）。

## 6. 上架以后要守的规则

- 不加客户端数据收集；不让插件自己下载或更新代码。
- 以后新增联网功能、需要账号或付费的功能，要先在 README 里写清楚，再发版。
- 名字可以通过改 `manifest.json` 来更新，但新名字不合规的话插件会被下架。
- 长期不维护或严重损坏的插件可能被移出目录。要处理 issue，Obsidian 升级后要检查兼容性。

## 7. 风险

- **体积**：`main.js` 约 3.5 MB，主要是 pdf.js。iPad 上第一次加载会慢一点。
- **Claude 模型**：默认模型 id 写在设置里。Anthropic 下线这个模型后，用户要手动改，或者等插件更新默认值。
- **本地 agent 路线（Claude Code / Codex / Antigravity）**：在电脑上，插件会运行本机的 `claude`、`codex` 或 `agy`（用 Node 的 `child_process`，只在桌面版、只在生成总结时）。README 的隐私部分已经写明。上架前要确认：
  - Obsidian 的开发者政策对运行外部程序有没有额外要求，自动审核会看到 `child_process`。
  - 订阅额度：用户的 agent 如果登录的是订阅（Claude Pro/Max、ChatGPT、Google），这个插件就是让第三方工具使用订阅额度。Anthropic 对第三方产品使用 claude.ai 登录有限制（Agent SDK 文档里写过：未经批准，第三方开发者不能在自己的产品里提供 claude.ai 登录或其额度），OpenAI 和 Google 的条款也要各查一遍，确认是否适用于"运行用户自己装的 agent"。不确定的话，公开版本可以只保留 API key 路线，或者只在 agent 用 API key 登录时才走这条路。
  - 命令行参数会随 agent 版本变：Codex 的 `--disable <功能名>`、agy 的 stream-json 输入格式（文档没写，是从程序里查出来的）都可能在新版本里改。改了以后，总结会显示 agent 自己的报错，不会写坏笔记；但需要跟着更新插件。
- **外部 API**：Semantic Scholar 不带 key 时限流比较严。arXiv 要求每 3 秒最多 1 个请求（导入时已经遵守）。这些服务改接口时，引用解析和导入会受影响；失败时插件会提示，不会写坏笔记。
