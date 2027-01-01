# 发布清单

本文记录把 **Foldable Content** 发布到 GitHub 和 Obsidian 社区目录的步骤。以 v0.6.7 为当前发布版本，仓库地址为 [y-Adrian/foldable-content](https://github.com/y-Adrian/foldable-content)。

## 发布节奏

以用户可感知的变化为单位发布，常规发布大约每周一次（约 7 天一个窗口），而不是每次对话、每个提交或每个小修复都立即发版。

- **常规发布**：约每周一次。把本周用户可感知的新功能、交互改进和修复先累积在 `CHANGELOG` 的 Unreleased 中；到发布窗口时，把这一批改动合成一个新版本。有值得公告的新功能或交互改进时升次版本（例如 `0.6.x → 0.7.0`），以修复和小改进为主时升补丁版本。如果这一周只有文档、测试或内部优化，就并入下一周，不为凑数发空版本。
- **补丁发布**：只用于回归、严重 bug、安全问题或阻断使用的问题，不受每周窗口限制。普通修复尽量并入下一次常规发布。
- **不单独发版**：纯文档、测试、重构、内部优化和小样式调整，随下一次常规发布一起出；除非现有说明会误导用户，才作为补丁处理。
- **预发布**：UI 或交互的大改动先在本地构建或 GitHub pre-release 中验证，再发布正式版。
- **版本号**：遵循语义化版本，补丁用于修复，次版本用于功能；尚未稳定前不必急着进入 `1.x`。版本号、`versions.json` 和 `CHANGELOG` 的版本段落只在对应的发布提交中更新，平常的改动先写进 `CHANGELOG` 的 Unreleased。
- **发布前**：至少满足下面的发布前检查、测试和桌面冒烟检查（最低支持版本与最新桌面版），并确认 `CHANGELOG` 里的变化是用户能感知的。只有文档或测试变更时不提高版本号。

## 1. 发布前检查

```bash
npm install
npm test
npm run check
npm run package
```

- `manifest.json` 的 `version` 必须是合法的 `x.y.z` 版本号，并与要创建的 GitHub Release tag 完全一致（不要写 `v` 前缀）。
- 确认 `manifest.json` 的 `author` 为 `Adrian Tobar`。
- `versions.json` 需要记录每个已发布版本所支持的 `minAppVersion`。
- `main.js`、`styles.css` 和 `manifest.json` 已更新；演示仓库中的插件文件已同步。
- README 中的图片和安装包链接可访问。本仓库提交了 `release/` 里的两个 ZIP，并在安装说明中链接它们。
- 推荐在至少最低支持版本和最新版桌面 Obsidian 上各运行一次真实界面冒烟检查：把本次构建复制到一次性测试仓库，按 README 的 **Tests / 测试** 小节启动调试端口后执行 `npm run smoke:obsidian -- --port 9222`。它需要可见的桌面窗口；详见该小节的说明。

## 2. GitHub 仓库

仓库已初始化为本地的 `main` 分支，并添加了 `origin` 远程：

```bash
git remote -v
git push -u origin main
```

后续修改提交后，用 `git push` 推送到 [y-Adrian/foldable-content](https://github.com/y-Adrian/foldable-content) 的 `main` 分支。

## 3. 创建 GitHub Release

Obsidian 在安装时只认 GitHub Release 里的独立文件附件，仅有一个 ZIP 不够。必须上传以下三个文件，并保留原文件名：

- `main.js`
- `manifest.json`
- `styles.css`

ZIP 安装包可以同时作为方便手动安装的附加资产。使用 GitHub CLI：

```bash
gh release create 0.6.7 \
  main.js manifest.json styles.css \
  release/foldable-content-0.6.7.zip \
  release/foldable-content-demo-vault-0.6.7.zip \
  --title "0.6.7" \
  --notes "Patch release: keep the Edit button beside the fold title, remove the extra hover-only Collapse control while keeping the floating Collapse for long folds, and let the disclosure chevron save and collapse inline edits. Saving an untouched new fold now restores its rendered view. 105 unit tests and 35 desktop smoke checks pass; verified on Obsidian 1.8.7 and 1.16.2."
```

检查 Release 页面，确认 tag 是 `0.6.7`，并且资产列表中能看到三个独立文件和两个 ZIP。

## 4. 提交到 Obsidian 社区目录

1. 登录 [community.obsidian.md](https://community.obsidian.md)，使用你的 Obsidian 账号。
2. 在账号设置中关联 GitHub 账号；目录需要验证你对仓库的所有权。
3. 在目录中选择添加插件，填写仓库地址并提交。
4. 等待自动审核和审核反馈。需要修改时，更新仓库并发布一个更高版本的 GitHub Release，再重新提交。

官方文档说明：目录会读取默认分支 HEAD 上的 `manifest.json`，安装时则从 tag 与版本匹配的 GitHub Release 下载文件。权威说明见 [Submit your plugin](https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin) 和 [Developer policies](https://docs.obsidian.md/Developer+policies)。

## 5. 后续版本

开始一个新版本前，先对照上面的「发布节奏」确认已经到达本周的发布窗口。日常改动只写进 `CHANGELOG` 的 Unreleased，不要逐个提交修改版本号。

1. 修改 `manifest.json` 的 `version`（必要时同步 `package.json`、`package-lock.json`、`versions.json` 和 README）。
2. 运行 `npm test`、`npm run check`、`npm run package`。
3. 提交并推送源码，然后创建一个 tag 等于新版本号的 GitHub Release，上传新的 `main.js`、`manifest.json`、`styles.css`。
4. 已经上架的插件不需要重新提交；Obsidian 会从后续 Release 获取更新。
5. 常规发布中若有新功能或交互改进，按下一节生成社区更新摘要；纯修复和紧急补丁只更新 GitHub Release Notes，不再重复发社区公告。

## 6. 常规发布后：生成社区更新摘要

**包含新功能或交互改进的常规发布后必须生成**，用于回复已经发布过的中文社区和 Obsidian Forum 话题。两个语言版本都要写，不能只贴一个链接。

**小补丁和紧急修复不需要生成社区摘要**：只写 GitHub Release Notes；需要时在内部交付说明里简短列出修复即可。不要把每一次补丁都重复发到中文社区和 Obsidian Forum。

格式固定如下：

1. 标题：
   - 中文：`**更新：Foldable Content <版本> 已发布**`
   - English: `**Update: Foldable Content <version> is out**`
2. 用一句话说明这一版是修补还是功能更新。
3. 用项目符号列出本次主要变化；优先写用户可感知的行为变化和修复。
4. 如果「当前支持范围 / Support scope」有变化，用项目符号摘要说明；没有变化可省略这一节。
5. 写一句测试状态，例如 `当前 54 项测试全部通过。` / `All 54 tests pass.`
6. 最后单独一行放 GitHub Release 链接。

可直接复制的骨架：

```markdown
**更新：Foldable Content <版本> 已发布**

<一句话说明这一版的性质。>

- <主要变化 1>
- <主要变化 2>
- <主要变化 3>

<若支持范围有变化，在这里列 1–3 条；没有则删除。>

当前 <测试数量> 项测试全部通过。更新说明与安装包：

https://github.com/y-Adrian/foldable-content/releases/tag/<版本>
```

```markdown
**Update: Foldable Content <version> is out**

<One sentence describing this release.>

- <Main change 1>
- <Main change 2>
- <Main change 3>

<If the support scope changed, summarize it here in 1–3 bullets; otherwise delete.>

All <test count> tests pass. Release notes and packages:

https://github.com/y-Adrian/foldable-content/releases/tag/<version>
```

发布时也把这两段摘要贴进本次给用户的交付说明：先中文版，再英文版，分别用「中文版」和「English version」小标题分开。
