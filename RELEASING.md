# 发布清单

本文记录把 **Foldable Content** 发布到 GitHub 和 Obsidian 社区目录的步骤。以 v0.5.23 为当前发布版本，仓库地址为 [y-Adrian/foldable-content](https://github.com/y-Adrian/foldable-content)。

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
gh release create 0.5.23 \
  main.js manifest.json styles.css \
  release/foldable-content-0.5.23.zip \
  release/foldable-content-demo-vault-0.5.23.zip \
  --title "0.5.23" \
  --notes "Fix fold detection in HTML comments and four-space-indented prose, prevent stale Reading-view fold state when switching notes, and document the tested support scope."
```

检查 Release 页面，确认 tag 是 `0.5.23`，并且资产列表中能看到三个独立文件和两个 ZIP。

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
