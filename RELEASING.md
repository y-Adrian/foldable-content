# 发布清单

本文记录把 **Foldable Content** 发布到 GitHub 和 Obsidian 社区目录的步骤。以 v0.6.5 为当前发布版本，仓库地址为 [y-Adrian/foldable-content](https://github.com/y-Adrian/foldable-content)。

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
gh release create 0.6.5 \
  main.js manifest.json styles.css \
  release/foldable-content-0.6.5.zip \
  release/foldable-content-demo-vault-0.6.5.zip \
  --title "0.6.5" \
  --notes "Feature release: edit rendered prose folds in place from the labeled Edit button in the summary, and create an editable fold in one step with ⌘H / Ctrl+H. Add Edit the fold at the cursor (⌥⌘E / Ctrl+Alt+E). 105 tests pass; verified on Obsidian 1.8.7 and 1.16.2."
```

检查 Release 页面，确认 tag 是 `0.6.5`，并且资产列表中能看到三个独立文件和两个 ZIP。

## 4. 提交到 Obsidian 社区目录

1. 登录 [community.obsidian.md](https://community.obsidian.md)，使用你的 Obsidian 账号。
2. 在账号设置中关联 GitHub 账号；目录需要验证你对仓库的所有权。
3. 在目录中选择添加插件，填写仓库地址并提交。
4. 等待自动审核和审核反馈。需要修改时，更新仓库并发布一个更高版本的 GitHub Release，再重新提交。

官方文档说明：目录会读取默认分支 HEAD 上的 `manifest.json`，安装时则从 tag 与版本匹配的 GitHub Release 下载文件。权威说明见 [Submit your plugin](https://docs.obsidian.md/Plugins/Releasing/Submit+your+plugin) 和 [Developer policies](https://docs.obsidian.md/Developer+policies)。

## 5. 后续版本

1. 修改 `manifest.json` 的 `version`（必要时同步 `package.json`、`package-lock.json`、`versions.json` 和 README）。
2. 运行 `npm test`、`npm run check`、`npm run package`。
3. 提交并推送源码，然后创建一个 tag 等于新版本号的 GitHub Release，上传新的 `main.js`、`manifest.json`、`styles.css`。
4. 已经上架的插件不需要重新提交；Obsidian 会从后续 Release 获取更新。

## 6. 每次发布后：生成社区更新摘要

**每次发布新版本后都必须生成**，用于回复已经发布过的中文社区和 Obsidian Forum 话题。两个语言版本都要写，不能只贴一个链接。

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
