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

## 2. 对照检查结果（2026-12-10，1.2.2 时更新）

| 要求 | 结果 |
|---|---|
| id `paper-plus` 和名字没被占用 | ✓（2026-12-10 的目录里没有重名） |
| 显示名改成 `Paper+` | ✓（2026-12-10 按你的决定改）：manifest 的 `name`、界面文字和 README 都改了，id 仍是 `paper-plus`（上架后 id 不能改）。名字合规（不含 Obsidian、不含 Plugin），11,493 个已上架插件里没有叫 Paper+ 的。随 1.0.1 发布。目录条目原来叫 Paper Plus，预览扫描因此报过名字不一致的 Warning；2026-12-11 你删掉旧草稿、新建了名为 Paper+ 的条目，之后对 1.0.1 的预览扫描没有任何 Warning |
| id、名字、描述的格式 | ✓：manifest 的描述 167 字符，以动词开头，以句号结尾，没有 emoji。目录页上的描述是在 Edit listing 里单独填的，2026-12-19 还是旧的（含 AI summaries），见第 13 节 |
| `LICENSE` | ✓：GitHub 的 license API 识别为 MIT |
| 遵守打包进来的代码的许可证 | ✓：`THIRD_PARTY_NOTICES.md` 列出所有包，许可证全文附在 `main.js` 末尾 |
| 没有 `fundingUrl` | ✓（不接受赞助就不要写这个字段） |
| 官方 ESLint 插件 | ✓：已经用的是最新版 0.6.0（2026-11-14 发布），没有错误，也没有警告。目录扫描用的规则比本地 0.6.0 严：1.0.0 审核报了 1 个 Error（`click.ts` 直接写 `element.style`，连清空也不行，改用 `setCssStyles`）和 8 个 Warning（`require()`，改成 import 和 `import()`）。2026-12-11 对标签 1.0.1 的预览扫描：Completed，只有一项 Dependencies Pass，没有 Error、Warning。1.2.0 起 manifest 不再只限桌面，lint 会多开几条移动端规则（比如不许用正则后行断言，iOS 16.4 以前不支持），所以 lint 要在改过 manifest 的发版提交上跑（见第 5 节） |
| 行为（Behavior）扫描 | 待看（1.2.0 起没看过，见第 13 节）：只在发版审核里跑，预览扫描不跑。1.0.0 到 1.1.0 有 2 个 Warning：用 `fs` 直接访问文件系统、用 `child_process` 执行命令，都来自 agent 路线（用本机的 Claude Code、Codex、agy 写总结）。1.2.0 去掉了全部 AI 功能，源码不再用 Node 模块（`tests/nodeFree.test.ts` 检查），这 2 个 Warning 应该消失。另有 2 个 Recommendation：枚举 vault 文件（论文索引）、读写剪贴板（复制标注），1.2.0 里仍然有。都不影响上架 |
| **1.0.1 发版审核**（2026-12-11） | ✓ Completed：Releases（main.js、styles.css 的 artifact attestation 都验证通过）、Dependencies、Build verification（main.js 逐字节复现）都是 Pass；Manifest 和 Source code 没有任何问题；只剩上面那 2 个 Behavior Warning |
| **目录条目公开** | ✓（2026-12-11 你点了 Publish）：https://community.obsidian.md/plugins/paper-plus 。README 的安装说明改成从 Obsidian 的社区插件里装 |
| 不用 `innerHTML`、不打调试日志、不用全局 `app`、没有默认快捷键、命令 id 不带插件 id | ✓ |
| **构建可复现（Build verification）** | ✓：本机连续构建两次，加上从干净 clone 执行 `npm ci && npm run build`，三次得到的 `main.js` 完全相同 |
| `npm run build` 就是生产构建 | ✓：类型检查，然后 esbuild production，然后生成 CSS |
| 发版流程 | ✓：`npm version`，然后 GitHub Actions 自动建草稿 release（见第 5 节） |
| README 说明联网 | ✓：Privacy 节 |
| README 说明需要账号或付费 | ✓（1.2.0 改）：没有 AI 以后，所有功能都不需要账号，也不用付费。Semantic Scholar 的 API key 是可选的 |
| README 说明读写 vault 以外的文件 | ✓（1.2.0 改）：1.1.0 的 agent 路线会在系统临时文件夹里放一份论文副本，还会查找 agent 程序。去掉以后，插件不再读写 vault 以外的文件，也不运行任何程序，README 的 Privacy 节这样写 |
| 用了 Node/Electron API 就必须 `isDesktopOnly: true` | ✓（1.2.0 改）：1.0.0 到 1.1.0 因为 agent 路线加载 `fs`、`os`、`path`、`child_process`，只能是 `true`。1.2.0 去掉了它们，`tests/nodeFree.test.ts` 检查打包结果不含 Node 模块，manifest 改成 `false`，iPad 和手机也能装 |
| 设置页接入声明式设置 API（`getSettingDefinitions()`，Obsidian 1.13+） | ✓（2026-12-10 接入）：所有设置项都是声明式的，在 1.15.1 的设置搜索里搜 "Semantic Scholar"、"highlight colors" 都能找到。1.2.0 在 iPad 上测出两处排版问题（第一个颜色被说明文字挤开；引用设置的下拉框太宽），已修，并有测试限制下拉选项的长度 |
| `minAppVersion` 合适 | ✓（2026-12-10 改）：提到 1.15.1，也就是实际测过的版本，也是当前 Obsidian 正式版。声明式设置 API 需要 1.13 以上，原来写的 1.11.4 已经不够了。1.2.0 起 iPad 也要 1.15.1 以上 |
| 平台 | ⚠（1.2.0 起）：在 macOS 和 iPad 上测过，iPad 是你按 `docs/ipad-checklist.md` 的必过项真机测的（1.2.1、1.2.2 也在你的 iPad 上测过）。Windows、Linux、iPhone 和安卓应该能用，但没测过，README 里写明了 |
| 三个 agent 的总结都真实可用 | 不再适用：1.2.0 去掉了全部 AI 功能（总结、导入时总结、概念笔记），agent 路线和 Claude API key 都没有了 |
| README 有演示 | ⚠：`docs/demo.gif`（40 秒，0.9 MB）是 2026-12-10 录的，还是 1.1.0 的工具栏，要重录 |
| 仓库公开，或者走"私有源码" | ✓（2026-12-10 公开）：见第 3 节决定 1 |
| 目录截图 | ⚠（1.2.0）：`docs/screenshots/` 里现在是 3 张 1200×800 的 PNG（暗色阅读和引用预览、从链接导入、高亮和手写），都是 2026-12-10 截的。原来的第 4 张（论文笔记里的 AI 总结和 graph view）在 1.2.0 删掉了；第 3 张的工具栏末尾还有已删掉的 AI 按钮，要重截。还没有手机截图 |

## 3. 需要你决定的

### 已改：支持 iPad，去掉 AI（1.2.0）

2026-12-10 你先决定只做桌面版：manifest 是 `isDesktopOnly: true`，保留本地 agent 路线写总结。后来改了：

- 2026-12-13 重新做 iPad：先把 agent 拆到一个单独的桌面插件里，让 Paper+ 本身不再用 Node API。
- 2026-12-15 你决定去掉全部 AI 功能，Mac 和 iPad 都去掉，那个单独的插件也不要了。
- 1.2.0 的发版提交把 manifest 改成 `isDesktopOnly: false`。iPad 验证清单是 `docs/ipad-checklist.md`。

### 决定 1：源码公开还是私有（已定：公开，2026-12-10）

你选了公开这个仓库，历史保持原样。公开前查过：所有提交的作者和提交者邮箱都是 GitHub 的 noreply 地址；仓库里唯一像密钥的字符串是测试用的假 key；决策日志里的本机绝对路径改成了仓库内的相对路径。设计文档里还留着原来的 vault 路径，作为历史记录保留。

当时的两个方案：

| 方案 | 做法 |
|---|---|
| **公开这个仓库**（推荐，最简单） | 公开前先看看 `docs/superpowers/`：里面有本机路径（`~/Documents/Obsidian/Personal`、测试 vault 名），会暴露你的 macOS 用户名和 vault 的组织方式，敏感程度低。不想公开这些的话，公开前删掉这个目录，并用一份全新的历史发布（因为旧提交里还有这些文件） |
| 源码保持私有 | 另建一个公开仓库，只放 release。给私有仓库装上目录的 GitHub App，目录用它核对构建结果。`release.yml` 要改成把文件发到那个公开仓库。另外，MIT 许可证配私有源码有点别扭（开发者政策说闭源"逐个处理"），不过目录明确支持这种做法 |

### 决定 2：其他

- **付费类型**：1.0.0 到 1.1.0 选的是 Optional payment（FAQ 说，依赖付费的第三方服务就选这个），因为 AI 总结要用付费 API 或订阅。1.2.0 没有 AI 了，所有功能免费，要在 Edit listing 里改成 **Free**。
- **首个提交版本用 `1.0.0`**。在那之前，可以先发 `0.x` 给自己和少数人用 BRAT 试用（见第 6 节）。

## 4. 提交前的清单

按顺序：

1. ✓ 确定 `minAppVersion`（1.15.1）。
2. ✓ 设置页接入 `getSettingDefinitions()`，lint 没有警告了。
3. ✓ 按决定 1 处理仓库（已公开）。
4. ✓ 准备桌面截图，1200×800：见 `docs/screenshots/`。1.2.0 起手机上也能装，手机截图（900×1600）是可选的，还没做。
5. ✓ 发 `1.0.0`（见第 5 节），然后到 community.obsidian.md 提交（2026-12-10）。
6. ✓ 看自动审核的结果：1.0.0 有 1 个 Error、8 个 Warning，修好后发 `1.0.1`（2026-12-11），预览扫描和发版审核都通过（见第 2 节）。
7. ✓ 在 Edit listing 里填好图标、描述、分类、付费类型和截图，然后 Publish（2026-12-11）。1.2.0 去掉 AI 以后，描述、付费类型和截图要再改一次，见第 13 节。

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

步骤（1.2.2 是这样发的）：

1. **发版前评审**：两个 QA，一个读代码，一个在 Personal 里实际操作测试（测试文件放在单独的文件夹，测完清掉）。报出的严重和重要问题先修：每个修复先写一个会失败的测试，单独提交，并在 Obsidian 里验证。然后产品经理给出 go/no-go，写好更新说明草稿和你要做的最后检查。产品经理的结论只是建议。
2. **合并到 main**：修复在分支上做（比如 `fix-1.2.2`），用 `git merge --ff-only` 快进到 main，在 main 上再跑一遍全部检查。
3. **发版提交和标签**（只在本地）：
   - `npm version x.y.z -m "chore: release %s"`。要同时改 manifest 的其他字段时（1.2.0 改了 `isDesktopOnly`），先改好再加 `--force`，让改动进同一个发版提交。
   - `npm version` 给了几个 `-m` 时只留最后一个，所以提交说明里的 `Co-Authored-By` 行要另外补：`git commit --amend -m "chore: release x.y.z" -m "Co-Authored-By: …"`，再用 `git tag -f -a x.y.z -m … -m …` 重打带注释的标签，确认标签指向新的发版提交。
   - 发版提交只应该改 `manifest.json`、`versions.json`、`package.json` 和 `package-lock.json`。
4. **在发版提交上**把 Release 工作流的步骤都跑一遍：`npm ci`、`npm run typecheck`、`npm run lint`、`npm test`、`npm run build`。lint 有几条规则看 manifest 的 `isDesktopOnly`，在改 manifest 之前跑会漏掉。`main.js` 里没有版本号，所以只改版本号的发版提交，构建出的 `main.js` 应该和测过的版本逐字节相同（1.2.2 核对过）；不同的话先查清楚。
5. **装进自己的 vault，你做最后检查**：`PP_VAULT="<vault 文件夹>" npm run deploy`，再按产品经理列的清单在 Mac 和 iPad 上检查。不通过的话 `git tag -d x.y.z && git reset --hard origin/main`，只动本地，GitHub 上什么都没变。
6. 先只推标签：`git push origin x.y.z`。Release 工作流会建好草稿。
7. 用 `gh release download` 下载草稿里的三个文件，和本地构建核对哈希，再对每个文件跑 `gh attestation verify <文件> --repo duoan/obsidian-paper-plus --source-ref refs/tags/x.y.z`。
8. 补上更新说明，点 Publish，标为 Latest：`gh release edit x.y.z --notes-file <说明文件> --draft=false --latest`。只有发布后的 release 用户才看得到。
9. 再推 main：`git push origin main`，看 CI 在三个平台上都通过。目录读的是默认分支的 manifest，先发布再推 main，就不会出现 main 已经是新版本、release 却还没发布的空档。
10. 在目录的管理页点 **Check for new releases**，看发版审核的结果，记在这份文档里。

**哪些步骤要你点头**：每一次推送（包括只推 main）、打标签和推标签、发布 release、目录里的操作、对外发帖（发之前给你看原文），都要你明确同意；本地合并到 main 也先问。产品经理和 QA 的结论不算同意。1.2.1 和 1.2.2 都是你说一句 "Passed, release it"（1.2.2 是 "Release it now"），覆盖了第 6 到第 9 步。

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

- **体积**：`main.js` 约 2.9 MB（1.2.0），主要是 pdf.js。在 Mac 和 iPad 上都能正常加载，但下载和更新比一般插件大。
- **Windows 和 Linux 没在 Obsidian 里测过**：单元测试从 2026-12-11 起在 CI 里跑 Linux、Windows、macOS 三个平台，但真实的界面只在 macOS 上试过。有人报问题时，需要在那两个平台上复现。iPhone 和安卓也没测过。
- **旧版 iOS**：iOS 16.4 以前的 WebKit 不支持正则后行断言，插件代码里一个都不能有（lint 和 `tests/iosRegex.test.ts` 检查）。pdf.js 在 PDF 内搜索、且搜索词以空格开头时还会用到一个，旧版 iOS 上这种搜索会出错。
- **设置在多台设备间共享**：`data.json` 随 vault 同步。还在用 1.1.0 的设备保存设置时，会把 1.2.0 的新选项（页面颜色、工具颜色、新增的三种颜色）重置掉，1.2.0 的发版说明提醒了所有设备都要更新。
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

发布检查：Release 工作流每一步都通过（含构建来源证明）；草稿里的 `main.js`、`manifest.json`、`styles.css` 和本地构建逐字节相同，三个文件的 `gh attestation verify` 都通过；发布后 latest 是 `1.1.0`，公开下载的文件也和本地构建相同。目录会自动对新版本跑发版审核，结果出来后记在这里。（这次的审核结果后来没有记下来。）

## 10. 1.2.0（2026-12-16 发布）

1.1.0 之后的改动，2026-12-16 按你的决定发成 `1.2.0`：

- **iPad**：触摸滚动和双指缩放，Apple Pencil 高亮和手写（有压感，防手掌误触），长按引用或链接预览，工具栏上的撤销和重做按钮。manifest 改成 `isDesktopOnly: false`。
- **Zotero 式标注工具**：高亮文字、下划线、便签、文本框、框选区域（存成图片）、手写。每个工具记住自己的颜色；调色板是 Zotero 的八种颜色。
- **标注列表**：侧栏按阅读顺序列出所有标注，可以搜索、按颜色和种类筛选，拖进任意笔记。
- **移动和撤销**：便签和区域可以拖动，区域可以调大小；所有标注和笔迹的改动都能撤销、重做。
- **页面颜色**：白、豆沙、绿、暗，或者跟随主题。
- **去掉全部 AI 功能**：总结、导入时总结、概念笔记和相关设置。

发布前的检查：

- 两个 QA：一个读代码审查，一个在 Personal 里实际操作测试。报的问题都修了，每个修复单独提交，并在 Obsidian 里验证过。
- 产品经理的结论：可以发给所有人，前提是你先在自己的 iPad 上用发版版本跑一遍必过清单。
- 你在 iPad 上测出两处设置页的排版问题（第一个颜色被说明文字挤开；引用设置的下拉框太宽，把说明挤到左边），都修了，你复查通过。
- 重做发版提交时发现：manifest 改成不只桌面以后，lint 会报正则后行断言。之前那两次发版提交推上去都会构建失败。另有两处后行断言写在字符串里，插件加载时就会执行，旧版 iOS 上会让插件加载失败。四处都改写了，并加了测试。

发布检查：Release 工作流每一步都通过（含构建来源证明）。草稿里的 `main.js`、`manifest.json`、`styles.css` 和本地构建逐字节相同，三个文件的 `gh attestation verify` 都通过，确认由标签 `1.2.0`、提交 `10f56a7` 构建。发布后 latest 是 `1.2.0`。推送 main 后，CI 在 Linux、Windows、macOS 上都通过。

还要做的：见第 13 节。

## 11. 1.2.1（2026-12-17 发布）

1.2.0 之后的修复，2026-12-17 按你的决定发成 `1.2.1`：

- **不再误报"保存失败"**：切换 PDF、关掉标签页、离开 Obsidian、在第二个窗格打开同一篇论文时，插件说保存失败，其实没有。
- **修了三种会丢最近标注的情况**：
  - 论文还在保存时又被打开（或在另一个窗格、在它的笔记里显示），两份标注互相覆盖；
  - iCloud 把某台设备上的标注文件移出本机（比如 iPad），论文打开时又下载回来，下一次保存没读它就覆盖了；
  - 保存一直失败时关掉或更新 Paper+，旧的那份还在重试，之后可能用旧标注盖掉新的。
- 另一个 Paper+ 标签页正在关闭时、或刚导入一篇论文时打开 PDF，有时会 "Failed to open"，留下一个空标签页。已修。
- 保存提示写 PDF 的名字，不再写内部的 key；真的保存失败时，提示会说别退出 Obsidian，直到看到 "Paper+ saved the annotations"。

发布前的检查：

- 三轮 QA（读代码、实际操作），每个修复都有一个先失败的测试；产品经理的结论是 GO。
- 两个当时已知、更早就有的问题写进了更新说明，留给 1.2.2：打开 PDF 后马上做的标注可能丢；新论文连续标注会多出一篇 "… 2" 笔记。
- 你在 Mac 和 iPad 上用发版版本做了最后检查，然后说 "Passed, release it"。

发布检查：草稿里三个文件和本地构建逐字节相同（`main.js` 的 sha256 以 `b8c22f7e` 开头），`gh attestation verify` 都通过，确认由标签 `1.2.1` 构建。发布后 latest 是 `1.2.1`；main 推到 `c3e8e2e`，CI 在三个平台上都通过。目录的发版审核结果还没记（见第 13 节）。

## 12. 1.2.2（2026-12-19 发布）

1.2.1 之后的修复，2026-12-19 按你的决定发成 `1.2.2`：

- **打开 PDF 后马上做的标注不会丢了**：在论文的标注还没读完时做的高亮、笔迹、区域、便签和文本框，以前可能悄悄丢掉。现在会立刻显示、出现在标注列表里、可以撤销，读完以后马上存；中途关掉标签页或切到别的 PDF 也会存。iPad 和 iCloud 上读得慢，以前最容易遇到。
- **不会再多出 "… 2" 笔记**：新论文几秒内连续标注，或者正在做第一个标注时运行 **Create note for this PDF**，都只建一篇笔记。
- 笔迹和标注一起读，不再排在后面；标注读不出来时笔迹照样显示。
- 读不出来时的提示写清是标注、笔迹还是两者都读不出来，以及打开期间做的标注有几条没存上；正在写的评论或文本框会关掉，算进这个数里。
- 加载期间从侧栏点标注，会马上跳过去。

发布前的检查：

- 一轮 QA：读代码的 QA 没有找到严重或重要问题，报了 4 个小问题；实际操作的 QA 用放慢和失败的加载把上面每种情况都测过，结论通过，另报了 1 个小问题。小问题都留到 1.2.3，都不会丢标注。
- 产品经理的结论是 GO。两个 QA 都报了的"多弹一个 Created paper note 提示"也留到 1.2.3：修它要改代码，之前所有的测试就都得重做。
- 你在 iPad 上用测试版测过：打开论文后马上用 Pencil 画 10 笔，全部存上，只有一篇笔记。发版版本的 `main.js`（sha256 以 `07fe999b` 开头）和这个测试版逐字节相同；发版版本上的最后检查你决定不再做。
- 更新说明写了两个已知问题：PDF 还在打开时 Obsidian 被退出或被 iPadOS 关掉，那一刻做的标注会丢；打开中途关掉 PDF，标注会存，但新论文的笔记要等下一次标注才建，区域的图片要等同一台设备下次打开才补。

发布检查：Release 工作流通过；草稿里三个文件和本地构建逐字节相同，`gh attestation verify --source-ref refs/tags/1.2.2` 都通过。发布后 latest 是 `1.2.2`；main 从 `d9c369a` 推到 `11571b4`，CI 在 Linux、Windows、macOS 上都通过。

## 13. 还没做完的事（2026-12-19）

在目录里（要用你的 Obsidian 账号，你来做）：

- 管理页点 **Check for new releases**。2026-12-19 目录页显示的还是 1.2.1。
- 看 1.1.0 到 1.2.2 的发版审核结果，记在这里。预期 1.2.0 起 `fs`、`child_process` 的 Behavior Warning 消失。
- **Edit listing**：
  - 描述去掉 AI。2026-12-19 目录页上还是 "… and a linked paper library with AI summaries."，可以直接用 manifest 里的描述。
  - 付费类型改成 **Free**。
  - 删掉旧的第 4 张截图。

素材（要录屏和截图）：

- 第 3 张截图和 `docs/demo.gif` 还是 1.1.0 的工具栏，要按现在的工具栏重做。
- 手机截图（900×1600）可选，还没做。

平台：Windows、Linux、iPhone 和安卓都还没在 Obsidian 里测过（见第 2 节、第 8 节）。
