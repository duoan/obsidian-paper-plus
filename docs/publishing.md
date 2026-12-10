# Paper Plus 发布计划

目标：把 Paper Plus 放进 Obsidian 社区插件目录（community.obsidian.md），让别人能在 Obsidian 里直接搜索安装。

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
| id、名字、描述的格式 | ✓：描述 185 字符，以动词开头，以句号结尾，没有 emoji |
| `LICENSE` | ✓：GitHub 的 license API 识别为 MIT |
| 遵守打包进来的代码的许可证 | ✓：`THIRD_PARTY_NOTICES.md` 列出所有包，许可证全文附在 `main.js` 末尾 |
| 没有 `fundingUrl` | ✓（不接受赞助就不要写这个字段） |
| 官方 ESLint 插件 | ✓：已经用的是最新版 0.6.0（2026-11-14 发布），没有错误，只剩 1 条警告（见下） |
| 不用 `innerHTML`、不打调试日志、不用全局 `app`、没有默认快捷键、命令 id 不带插件 id | ✓ |
| 不用正则的后行断言（iOS 16.4 以下不支持） | ✓：代码里没有 |
| **构建可复现（Build verification）** | ✓：本机连续构建两次，加上从干净 clone 执行 `npm ci && npm run build`，三次得到的 `main.js` 完全相同 |
| `npm run build` 就是生产构建 | ✓：类型检查，然后 esbuild production，然后生成 CSS |
| 发版流程 | ✓：`npm version`，然后 GitHub Actions 自动建草稿 release（见第 5 节） |
| README 说明联网 | ✓：Privacy 节 |
| README 说明需要账号或付费 | ✓（2026-12-10 补上）：只有 AI 总结需要 Anthropic、OpenAI 或 Google 的账号；其他功能都不需要账号，也不用付费 |
| README 说明读写 vault 以外的文件 | ✓（2026-12-10 改正）：原先写着"不读写 vault 以外的文件"，但 agent 路线会在系统临时文件夹里放一份论文副本，还会到常见安装位置查找 agent 程序。现在这两点都写明了 |
| **用了 Node/Electron API 就必须 `isDesktopOnly: true`** | ✗：manifest 是 `false`，但 `src/main.ts` 的 agent 路线会加载 `fs`、`os`、`path`、`child_process`（只在桌面版、只在生成总结时）。规则的原文是 "must"。见第 3 节决定 1 |
| 设置页接入声明式设置 API（`getSettingDefinitions()`，Obsidian 1.13+） | ⚠：没接，ESLint 的那条警告就是这个。不影响上架，但 1.13 及以后的设置搜索里搜不到 Paper Plus 的设置项 |
| `minAppVersion` 合适 | ⚠：写的是 1.11.4（secret storage 从这个版本开始有），但只在 1.15.1 上测过。要么在 1.11.4 上测一遍，要么提到实际测过的最低版本 |
| `isDesktopOnly: false` 等于承诺 iPad 能用 | ⚠：iPad 的代码已经完成，但 [iPad 验证清单](ipad-checklist.md) 的 32 项还没有在真机上做过 |
| Claude 总结真实可用 | ⚠：Codex 和 Antigravity 已经各真实跑通过一次；Claude 这条路还没有拿到过真实结果（本机 Claude Code 的账户余额不足） |
| README 有演示 | ✓：`docs/demo.gif`（40 秒，0.9 MB） |
| 仓库公开，或者走"私有源码" | ✗：现在是私有仓库。见第 3 节决定 2 |

## 3. 需要你决定的

### 决定 1：agent 路线和 iPad 怎么取舍

规则写的是："用了 Node.js 或 Electron API 就必须把 `isDesktopOnly` 设为 `true`。"Paper Plus 的 Node 代码只在桌面版运行，而且是在检查平台之后才加载的，iPad 上不会执行。但规则没有给这种情况留例外。

| 方案 | 结果 |
|---|---|
| **A. 目录版去掉 agent 路线，只保留 Claude API key**（推荐） | 符合规则，iPad 照常能用。还顺带避开两个问题：订阅条款的灰色地带（见第 8 节），以及读写 vault 以外的文件。代价是所有人的 AI 总结都要用 API key 付费，你自己也一样：现在的 Console 账户没有余额。agent 路线可以留在一个分支上，自己手动装来用 |
| B. 保留 agent 路线，`isDesktopOnly: true` | 符合规则，但 iPad 用户装不了。这和"Mac + iPad"的初衷冲突 |
| C. 保持现状，先用 Review branch 预检 | 预检时如果只报 Warning，可以先上架；但规则原文是 "must"，以后仍可能因为违反政策被下架 |

### 决定 2：源码公开还是私有

| 方案 | 做法 |
|---|---|
| **公开这个仓库**（推荐，最简单） | 公开前先看看 `docs/superpowers/`：里面有本机路径（`~/Documents/Obsidian/Personal`、测试 vault 名），会暴露你的 macOS 用户名和 vault 的组织方式，敏感程度低。不想公开这些的话，公开前删掉这个目录，并用一份全新的历史发布（因为旧提交里还有这些文件） |
| 源码保持私有 | 另建一个公开仓库，只放 release。给私有仓库装上目录的 GitHub App，目录用它核对构建结果。`release.yml` 要改成把文件发到那个公开仓库。另外，MIT 许可证配私有源码有点别扭（开发者政策说闭源"逐个处理"），不过目录明确支持这种做法 |

### 决定 3：其他

- **付费类型选 Optional payment**：FAQ 说，依赖付费的第三方服务就选这个。AI 总结必须用付费 API 或订阅，其他功能免费。
- **首个提交版本用 `1.0.0`**。在那之前，可以先发 `0.x` 给自己和少数人用 BRAT 试用（见第 6 节）。

## 4. 提交前的清单

按顺序：

1. 按决定 1 改代码（如果选 A：删掉 agent 路线，同时更新设置页、README 和测试）。
2. 在 iPad 真机上把 [iPad 验证清单](ipad-checklist.md) 跑一遍。
3. 确定 `minAppVersion`。
4. （建议）设置页接入 `getSettingDefinitions()`，消掉最后一条 lint 警告。
5. 按决定 2 处理仓库。
6. 准备截图：桌面 1200×800（暗色阅读、悬停预览、高亮和手写、论文笔记和 graph view），iPad 900×1600。
7. 发 `1.0.0`（见第 5 节），然后到 community.obsidian.md 提交。
8. 看自动审核的结果，有 Error 就修，然后发 `1.0.1`。
9. 在 Edit listing 里填好图标、描述、分类、付费类型和截图，然后 Publish。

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
  4. 建一个**草稿** release，附上 `main.js`、`manifest.json`、`styles.css`。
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

- **体积**：`main.js` 约 3.5 MB，主要是 pdf.js。iPad 上第一次加载会慢一点。
- **Claude 模型**：默认模型 id 写在设置里。Anthropic 下线这个模型后，用户要手动改，或者等插件更新默认值。
- **本地 agent 路线**（如果决定 1 选了 B 或 C）：
  - **订阅额度**：用户的 agent 如果登录的是订阅（Claude Pro/Max、ChatGPT、Google），这个插件就是让第三方工具使用订阅额度。Anthropic 对第三方产品使用 claude.ai 登录有限制：Agent SDK 文档写过，未经批准，第三方开发者不能在自己的产品里提供 claude.ai 登录或它的额度。OpenAI 和 Google 的条款也要各查一遍，确认是否适用于"运行用户自己装的 agent"。
  - **命令行参数会变**：Codex 的 `--disable <功能名>`、agy 的 stream-json 输入格式（文档没写，是从程序里查出来的），都可能在新版本里改掉。改了以后，总结会显示 agent 自己的报错，不会写坏笔记；但插件需要跟着更新。
- **外部 API**：
  - Semantic Scholar 不带 key 时限流比较严。
  - arXiv 要求每 3 秒最多 1 个请求，导入时已经遵守。
  - 这些服务改接口时，引用解析和导入会受影响。失败时插件会提示，不会写坏笔记。
