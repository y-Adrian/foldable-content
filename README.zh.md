# Foldable Content

[English](README.md) · 简体中文

作者：Adrian Tobar

GitHub 仓库：[y-Adrian/foldable-content](https://github.com/y-Adrian/foldable-content) · [问题反馈](https://github.com/y-Adrian/foldable-content/issues/new?template=bug_report.yml) · [Issues](https://github.com/y-Adrian/foldable-content/issues)

**Foldable Content** 是一个 Obsidian 插件，让教程正文只保留主线，把长日志、完整命令输出和补充说明留给想深挖的读者。正文与代码块内折叠使用**同一套 `<details>` / `<summary>` 标签**：

![折叠前后对比：冗长的命令输出收进一个折叠单元，正文更紧凑、主线更清楚](docs/before-after.zh.png)

- **正文折叠**：在笔记正文里写 `<details>`、`<summary>标题</summary>` 和 `</details>`。不需要在每行前面加 `>`，也不占用代码围栏语法；里面可以正常写列表、表格、公式、图片和普通代码块。
- **代码块内局部折叠**：在普通围栏代码块中写同一组标签，只包住需要隐藏的代码行；代码块其它部分仍然一直显示，不会把整个代码块变成一个折叠单元。阅读视图和 Live Preview 都支持。
- **自动补全折叠框架**：在源码模式或 Live Preview 中，一行只写到 `<details>` 或 `<details open>` 时，插件会补上 `<summary></summary>`、正文空行和 `</details>`，并把光标放进 `<summary>`。命令默认快捷键：macOS 为 ⌘H，Windows/Linux 为 Ctrl+H。
- **块引用、Callout 和列表中的折叠**：这些容器里也可以放正文折叠，并跟随原容器的格式。Live Preview 会按原始源码整块渲染容器，保留引用前缀、Callout 样式、列表标记和缩进；悬停时右上角出现的铅笔可显示源码。

![只折叠代码块中间长输出的效果](docs/demo-code-fold.png)

> **从 v0.4 升级：** v0.5 将折叠语法统一回 `<details>` / `<summary>` 标签。v0.4 的 `<!-- fold: ... -->` / `<!-- /fold -->` 注释写法不再触发折叠。迁移时把开始注释改成 `<details>`（要默认展开就写 `<details open>`），在下一行补上 `<summary>标题</summary>`，并把结束注释改成 `</details>`。

> **v0.5.4 修复：** 在 Live Preview 中展开代码块内的折叠时，去掉折叠标题上下的多余空行；折叠后的第一行正文继续保持代码块的字体、背景、缩进和行号对齐。展开后的折叠栏与代码区无缝连续，不再显示右侧的语言/行数、复制按钮或分隔线；折叠状态下仍保留这些信息。

> **v0.5.5 改动：** Live Preview 中折叠状态的折叠栏复制按钮现在只复制被折叠的代码行，不再复制整段代码；按钮的提示文字为“复制折叠内容”。展开后的折叠栏会匹配相邻代码行的宽度，兼容通过主题或 CSS 片段缩窄代码行的显示效果。

> **v0.5.6 改动：** 插件与仓库更名为 **Foldable Content**（插件 ID 为 `foldable-content`）；桌面插件，`isDesktopOnly` 已设为 `true`。

> **v0.5.7 改动：** 处理社区目录的审核警告：manifest 描述使用英文并以句号结尾；移除 `!important` 和 `text-indent` 用法；新增英文版 [README.md](README.md)。

> **v0.5.8 改动：** 修复源码审核问题：改用 Obsidian 的 DOM 创建方法、`getLanguage()` 和声明式设置定义；使用 Prism token 安全构建高亮 DOM，不再写入 `innerHTML`；把 CodeMirror 包声明为运行时依赖。

> **v0.5.9 修复：** 将最低 Obsidian 版本调整为 1.8.7，以匹配 `getLanguage()` API 的要求。

> **v0.5.10 改动：** 为阅读视图和 Live Preview 中展开后的代码块折叠区域添加淡色背景与细边框，方便与周围代码区分。

> **v0.5.11 修复：** Live Preview 中展开或折叠时，标题文字和箭头的位置不再移动，只改变箭头方向；继续保留展开区域的边框。

> **v0.5.12 修复：** 展开后的折叠区域改用强调色边框和浅色背景，更易与周围代码区分；同时兼容会额外增加代码行左侧内边距的行号插件（如 Code Block Numbers），展开后标题不再错位。

> **v0.5.13 修复：** Live Preview 中展开的折叠区域改为用一层独立覆盖绘制完整边框，避免左边框被行号插件遮住；鼠标悬浮在展开区域或标题上时，标题栏右侧会出现一个折叠按钮，点击即可折叠（点击标题栏本身仍然有效）。

> **v0.5.14 修复：** 长折叠滚动到较深处、标题栏已经离开视野时，编辑器右上角会固定显示 **折叠** 按钮；边框改在每一行正文上连续绘制，长折叠与虚拟化时不再断边。标题栏回到视野后，右上角按钮自动隐藏。

> **v0.5.15 调整：** 长折叠的浮动折叠按钮改为固定在页面显示内容的顶部、紧贴折叠区域的右边框，不再停留在编辑器最外侧。

> **v0.5.16 改进：** 插件界面文本会跟随 Obsidian 的界面语言在中文和英文之间切换，包括设置项、语法示例、按钮提示、复制反馈以及折叠和复制操作的无障碍标签。

> **v0.5.17 调整：** 没有 `<summary>` 时，中文界面默认显示 **详情**，英文界面默认显示 **details**；显式写出的标题保持不变。

> **v0.5.18 改进：** 阅读视图的展开折叠区域现在也会在鼠标悬浮或键盘聚焦时显示右上角的向上箭头折叠按钮；超过一屏的长折叠会显示固定在可见区域顶部的浮动 **折叠** 按钮。

> **v0.5.19 改进：** Live Preview 中代码块折叠的标题栏新增铅笔 **编辑折叠源码** 按钮（折叠或展开状态都可以使用）。点击后会显示原始标签并选中 `<summary>` 标题，可直接修改标题或 `<details>` 属性；把光标移出折叠区域后按修改结果重新渲染。

> **v0.5.20 改进：** 在源码模式和 Live Preview 中，一行只写 `<details>` 或 `<details open>` 时会自动补全 `<summary></summary>`、正文空行和 `</details>`，光标直接定位在 `<summary>` 内。补全会保留缩进和属性，在围栏代码块内同样有效，也可以在设置里关闭。

> **v0.5.24 改进：** Live Preview 现在会把包含正文折叠的块引用、Callout 和列表整块渲染，保留列表标记和缩进，折叠可正常展开/收起；新增整块容器的编辑源码按钮、容器扫描测试、Live Preview 截图与更新后的支持范围。

> **v0.5.23 修复：** 修复 HTML 注释和四个空格缩进的正文代码行里的 `<details>` 被误判为正文折叠的问题，并修复在阅读视图切换笔记时旧折叠状态串入新笔记的问题。文档新增了当前支持范围，明确块引用、提示框、列表和嵌套折叠的支持程度。

> **v0.5.22 改进：** 为“补全折叠框架”增加默认快捷键 ⌘H（Windows/Linux 为 Ctrl+H），为“将选中内容包进折叠块”增加默认快捷键 ⇧⌘H（Windows/Linux 为 Ctrl+Shift+H），并在设置页和中英文文档中说明如何解决快捷键冲突。新增中英文折叠前后对比图、GitHub Bug 反馈表单与功能建议表单，设置页也加入了“帮助与反馈”入口。

> **v0.5.21 改进：** 新增 **补全折叠框架** 命令，可在命令面板执行，也可在 Obsidian 自带的 **设置 → 快捷键** 中分配快捷键；关闭自动补全后命令仍然可用。中英文文档补充了快捷键设置方式和命令行为。

## 安装

### 先试用演示仓库

1. 下载并解压 [演示仓库压缩包](release/foldable-content-demo-vault-0.5.24.zip)。
2. 在 Obsidian 中选择 **打开文件夹作为仓库 / Open folder as vault**，选中解压得到的 `foldable-content-demo-vault` 文件夹。
3. 第一次打开时，Obsidian 会询问是否信任该仓库的插件，选择 **Trust author and enable plugins**；如果选择受限模式，插件不会运行。
4. 打开笔记 `折叠示例.md`，点击折叠标题即可展开或折叠。

演示仓库已包含已构建的插件、示例笔记和推荐设置，默认使用阅读视图。第一次启动仍可能看到信任提示，这是 Obsidian 对新仓库的正常防护。

### 安装到现有仓库

1. 关闭 Obsidian（或确认已经备份原有同名插件）。
2. 下载并解压 [插件压缩包](release/foldable-content-0.5.24.zip)，把其中的 `foldable-content` 文件夹放到：

   ```text
   <你的仓库>/.obsidian/plugins/foldable-content/
   ```

   该文件夹内应直接看到 `main.js`、`manifest.json`、`styles.css`。

3. 重新启动 Obsidian，打开 **设置 → 第三方插件 / Community plugins**，关闭受限模式并启用 **Foldable Content**。

Foldable Content 已在 [Obsidian 社区目录](https://community.obsidian.md/plugins/foldable-content) 上架。可以在 Obsidian 的 **设置 → 第三方插件 → 浏览** 中搜索 **Foldable Content** 安装，或打开目录页点击 **Install**。

要求 Obsidian **1.8.7 或更高版本**。v0.5.24 已在 macOS 桌面版 **1.16.2** 上实际验证（包括 Live Preview 的行号显示和 Code Block Numbers 插件）；本版本仅支持桌面端。

## 用法

### 正文折叠：`<details>` + `<summary>`

正文不需要 `>`，也不需要先用代码围栏包起来。直接用单独一行 `<details>` 开始，下一行写标题，正文结束后用 `</details>` 关闭：

````markdown
<details>
<summary>查看完整输出</summary>

先在服务器上确认几个字段：

- 检查项一
- 检查项二

```bash
systemctl cat demo-api
```

**结论：** 这里仍然是普通 Markdown。
</details>
````

- `<details>` 默认折叠；写成 `<details open>` 则初始展开。`<summary>` 与正文之间留一个空行，`<details>`、`<summary>` 和 `</details>` 各自独占一行。
- 也可以写成 `<details open><summary>标题</summary>`；没有 `<summary>` 时，英文界面使用 `details`，中文界面使用 `详情` 作为默认标题。
- 标签之间的内容按普通 Markdown 渲染：支持列表、表格、公式、图片、提示框和普通围栏代码块。代码块里即使出现 `<details>` 文本也不会被误认为正文折叠。
- 折叠区域里的另一组 `<details>` 不会被识别成嵌套折叠；需要收起一长段内容时，写一层就够了。未闭合的标签不会生成折叠区域。
- 在 Live Preview 中，插件会把正文折叠渲染成可点击的折叠单元；要修改正文时请切到**源码模式**（命令面板里的 Toggle source mode），或者把光标定位进该块行范围内，此时会暂时显示原始源码。移开光标后恢复渲染。

**自动补全折叠框架：** 在源码模式或 Live Preview 中，当光标位于一行末尾，且这一行只包含 `<details>` 或 `<details open>` 时，输入结尾的 `>` 后会自动展开成完整框架，并把光标放进空的 `<summary>`，可以立刻输入标题：

```markdown
<details>
<summary></summary>

</details>
```

补全会保留当前行的缩进和 `open` 等属性，在围栏代码块内同样有效；行内普通文字里的 `<details>` 或已经闭合的标签不会触发。可在 **设置 → Foldable Content → 自动补全折叠框架** 中关闭；这只会关闭自动触发，不会禁用补全命令。

### 快捷键

两个编辑器命令带有默认快捷键：

| 操作 | macOS | Windows / Linux |
| --- | --- | --- |
| Foldable Content: 补全折叠框架 | ⌘H | Ctrl+H |
| Foldable Content: 将选中内容包进折叠块 | ⇧⌘H | Ctrl+Shift+H |

想改成别的组合键或清除默认值，打开 **设置 → 快捷键**，搜索 **Foldable Content**，点击命令右侧的 `+` 后按下新的组合键即可。绑定由 Obsidian 保存在本机；你为这两个命令自定义的快捷键会优先于插件默认值。

默认值可能与系统快捷键或其他插件冲突：macOS 的 ⌘H 通常会隐藏应用，很多编辑器里 Ctrl+H 是查找和替换。如果快捷键没有按预期触发，请仍在同一个“快捷键”页面重新绑定。关闭自动补全后，仍可执行 **补全折叠框架** 命令：光标位于独立的 `<details>` / `<details open>` 行时原地补全；有选区时用空框架替换选区；没有选区时在光标处插入空框架（空行会保留当前缩进）。

展开后的样子（演示仓库里的“完整的检查记录”）：

![展开的 Markdown 折叠块，里面包含普通代码块](docs/demo-markdown-fold.png)

### 代码块内局部折叠：同一组标签写在代码块里

在一个**普通的围栏代码块**中，用同一组 `<details>`、`<summary>` 和 `</details>` 包住要隐藏的代码行。标签之外的内容仍然是普通可见代码：

````markdown
```bash
$ npm run build
<details>
<summary>完整编译输出</summary>
> demo-api@0.4.2 build
> tsc --noEmit && node scripts/bundle.mjs

✓ TypeScript 类型检查通过
Build finished successfully.
</details>
$ echo $?
0
```
````

渲染后，`$ npm run build` 和 `$ echo $?` / `0` 一直可见；中间折叠栏可以单独展开。**这是代码块中一段内容的折叠，不是整个代码块折叠。** 同一个代码块里可以写多个独立区域；区域不能嵌套，嵌套的开头标签会当作普通内容隐藏，未配对的标签会原样显示在代码中。

代码块本身的围栏语言（如 `bash`、`json`）决定高亮语言。标签之外的代码会继续高亮，折叠区域展开后也使用同一语言。语言未知或没有写语言时按纯文本显示。

代码块内的折叠区域展开后，会用强调色边框和浅色背景框出，方便和标签之外的代码区分。点击展开或折叠时标题文字与箭头位置保持不变，仅箭头旋转；对会额外增加代码行左侧内边距的行号插件（如 Code Block Numbers）也做了兼容。

在 **阅读视图和 Live Preview** 中，把鼠标悬浮在展开的折叠区域（或其中的任意一行）上，标题栏右侧会出现一个 **向上的箭头按钮**；点击它即可折叠内容。点击标题栏本身也仍然可以切换展开/折叠；用键盘把焦点移入展开的折叠区域时也会显示该按钮。

在 Live Preview 中，代码块折叠的标题栏右侧还有一个铅笔按钮 **编辑折叠源码**，折叠或展开状态都可以使用。点击后会临时显示这个折叠块的 `<details>` / `<summary>` 原始源码，并选中 `<summary>` 中的标题文字：直接输入即可替换标题，也可以点击标签修改 `<details>` 的属性。把光标移出折叠区域后，会按修改后的内容重新渲染。

![代码块折叠标题栏中的“编辑折叠源码”铅笔按钮](docs/edit-fold-source.png)

![鼠标悬浮在展开区域上时，标题栏右侧显示折叠按钮](docs/hover-collapse.png)

![阅读视图中悬浮在展开区域上时，标题栏右侧也会显示折叠按钮](docs/reading-hover-collapse.png)

对于超过一屏的长折叠，当标题栏已经滚出视野、而展开的正文仍在屏幕内时，阅读视图和 Live Preview 都会在页面显示内容的顶部固定显示一个 **折叠** 按钮（英文界面为 **Collapse**），并紧贴折叠区域的右边框。Live Preview 的边框会在每一行正文上连续绘制，滚动到长折叠的任意位置都不会中断；阅读视图使用 `<details>` 自带的边框。标题栏重新进入视野后，浮动按钮会自动隐藏。

![长折叠滚动到较深处时，Collapse 按钮固定在可见内容顶部并紧贴右边框](docs/long-fold-collapse.png)

![阅读视图中长折叠滚动到较深处时，浮动折叠按钮固定在可见内容顶部](docs/reading-long-fold-collapse.png)

| 写法 | 作用 |
| --- | --- |
| `<details>` | 开始一个折叠区域，默认折叠（受设置影响） |
| `<details open>` | 开始一个折叠区域并默认展开 |
| `<summary>标题</summary>` | 折叠栏标题；建议单独一行，也可以紧跟在 `<details>` 后面；没有时正文和代码块在英文界面显示 `details`，中文界面显示 `详情` |
| `</details>` | 结束当前折叠区域，必须独占一行 |

正文和代码块使用完全相同的标签。例如，下面只包住 JSON 的 `checks` 字段：

````markdown
```json
{
  "service": "demo-api",
  "status": "ready",
  <details open>
  <summary>健康检查明细</summary>
  "checks": { "database": "ok", "cache": "ok", "disk": "ok" },
  </details>
  "release": "0.4.2"
}
```
````

**初始状态优先级：** 正文和代码块内折叠都以源码里的 `<details open>` 为优先；没有 `open` 属性时使用设置里的“默认展开折叠内容”。代码块内还可用“记住本次会话中的代码内折叠状态”保留手动切换；正文折叠的手动切换不跨视图保存。

### 设置

在 **设置 → Foldable Content** 中：

| 设置 | 默认 | 说明 |
| --- | --- | --- |
| 默认展开折叠内容 / Expand folds by default | 关 | 没有 `open` 属性的正文与代码块内折叠使用它；也决定“将选中内容包进折叠块”命令插入 `<details open>` 还是 `<details>`。源码里的 `open` 属性优先 |
| 在本次会话中记住代码内折叠状态 / Remember code-fold state for this session | 开 | 视图重绘、切换阅读视图与 Live Preview 时保留代码区域内折叠的手动切换；重启 Obsidian 后重置为源码/设置状态 |
| 显示语言与行数 / Show language and line count | 开 | 在折叠状态的代码折叠栏右侧显示 `bash · 11 lines`、`JSON · 9 lines` 等；展开后隐藏，让代码区保持连续 |
| 显示复制代码按钮 / Show code copy button | 开 | 阅读视图的代码块复制按钮复制完整代码（包括隐藏部分）；Live Preview 折叠状态的折叠栏复制按钮只复制折叠内容，展开后隐藏 |
| 自动补全折叠框架 / Auto-complete the fold skeleton | 开 | 在源码模式或 Live Preview 中，当一行只包含 `<details>` 或 `<details open>` 时，自动补全为带 `<summary></summary>`、正文空行和 `</details>` 的完整框架，并把光标放进 `<summary>`；保留缩进和属性，代码块内同样有效。关闭只禁用自动触发，补全命令仍可用 |

![Foldable Content 设置页](docs/settings.png)

### 复制与命令

- 在阅读视图中，代码块右上角的复制按钮复制的是**移除 `<details>`、`<summary>`、`</details>` 标签后的完整代码**，不是当前可见的片段。
- 在 Live Preview 中，折叠状态的折叠栏右侧复制按钮只复制**被折叠的代码行**（不含标签或 `<summary>` 行）；展开后这个按钮隐藏，让代码区保持连续。折叠和复制都不会改动笔记源码。
- 命令面板里有 **Foldable Content: 将选中内容包进折叠块**（默认快捷键：macOS ⇧⌘H，Windows/Linux Ctrl+Shift+H）。选中一段 Markdown 再执行，它会保留选区原有的 Markdown，并用 `<details>` / `<summary>` / `</details>` 包起来；**不会给每一行添加 `>`，也不会把正文放进代码围栏**。没有选区时会插入带占位文字的折叠块；默认是折叠还是展开，由上面的“默认展开折叠内容”设置决定。
- 命令面板里还有 **Foldable Content: 补全折叠框架**（默认快捷键：macOS ⌘H，Windows/Linux Ctrl+H）。光标位于独立的 `<details>` / `<details open>` 行时原地补全；有选区时用空框架替换选区；没有选区时在光标处插入空框架。关闭自动补全后仍然可用。
- 正文折叠的手动展开状态不会写入源码；切换视图或重新渲染后会回到源码中的 `open` 属性或“默认展开折叠内容”设置决定的状态。只有代码块内的折叠状态会在本次会话中记住。
- 可在 **设置 → 快捷键** 搜索 **Foldable Content** 重新绑定或清除默认快捷键；命令名称会跟随 Obsidian 界面语言；冲突说明见上面的[快捷键](#快捷键)一节。

## 演示仓库

[`examples/demo-vault`](examples/demo-vault) 可以直接作为 Obsidian 仓库打开。`折叠示例.md` 演示了：

- 默认折叠的正文折叠（`<details>`）：内部有列表、多个 bash 代码块、粗体结论和普通 Markdown；
- 一个 bash 代码块中只折叠中间的长构建日志，首行命令和末尾退出码仍然可见；
- 一个 JSON 代码块中只折叠 `checks` 字段，并用 `<details open>` 初始展开；
- 默认展开的正文折叠（`<details open>`）写作建议，展示 Markdown 排版。

`npm run package` 会把最新的插件构建复制进演示仓库，并重新生成 `release/` 下的两个压缩包。

## 反馈与问题

- 发新问题前，先搜索 [已有 Issues](https://github.com/y-Adrian/foldable-content/issues)。
- 遇到可复现的 Bug，请使用 [问题反馈表单](https://github.com/y-Adrian/foldable-content/issues/new?template=bug_report.yml)。表单会询问插件版本、Obsidian 版本、操作系统、复现步骤、最小笔记片段和视图模式。
- 有新功能或写作流程上的建议，请使用 [功能建议表单](https://github.com/y-Adrian/foldable-content/issues/new?template=feature_request.yml)。
- 如果是渲染问题，请尽量附上截图、主题和行号类插件信息，以及开发者工具（**查看 → 切换开发者工具 / View → Toggle Developer Tools**）里相关的红色报错。请勿粘贴私人笔记、凭据或访问令牌。

插件设置页的 **帮助与反馈** 也提供了相同的问题反馈、功能建议和 Issues 链接。

## 当前支持范围

下表记录 **v0.5.24 在 Obsidian 1.16.2 上实际检查过**的组合。“支持”指该视图里能展开和收起。容器内正文折叠使用 Obsidian 原生 `<details>` 控件；顶层折叠还会显示插件的强调边框、复制/折叠按钮和折叠状态。

![Live Preview 中块引用、Callout 和列表内的正文折叠，列表标记与缩进保持完整](docs/container-folds-lp.jpg)

| 放置位置 | 阅读视图 | Live Preview |
| --- | --- | --- |
| 顶层正文 `<details>` | 支持 | 支持 |
| 正文折叠内的普通 Markdown（标题、段落、强调、链接、高亮、公式、列表、任务、表格、引用、Callout、图片、围栏代码块） | 支持 | 支持 |
| 顶层围栏代码块中的代码块折叠标记 | 支持 | 支持 |
| 顶层正文折叠内的围栏代码块中的折叠标记 | 支持 | 支持 |
| 块引用或 Callout 中的正文 `<details>` | 支持（Obsidian 原生 `<details>` 控件） | 支持（整块容器渲染；原生 `<details>` 控件） |
| 列表项中的正文 `<details>` | 支持（Obsidian 原生 `<details>` 控件；保留列表标记和缩进） | 支持（整块列表渲染；保留列表标记和缩进；原生 `<details>` 控件） |
| 块引用或 Callout 中的代码块折叠 | 支持 | 块引用：不支持；Callout：支持 |
| 列表项中的代码块折叠 | 支持 | 支持 |
| 折叠里再嵌套 `<details>` | 不支持 | 不支持 |

说明：

- **Obsidian 原生 `<details>`** 表示仍可点击展开/收起，但不会应用插件的强调边框、复制/折叠按钮和折叠状态管理。块引用、Callout 和列表中的正文折叠在两个视图里都使用这种原生控件。
- Live Preview 中，包含正文折叠的块引用、Callout 或列表会作为一个整块容器渲染。点击容器右上角的悬浮铅笔，或把光标放进这个容器，即可显示原始源码。列表标记、编号和缩进都会保留。
- HTML 注释中的折叠标签，以及用四个空格缩进的正文代码行里的标签会被忽略。需要折叠代码时请使用围栏代码块，这样两个视图的行为才一致。
- `<summary>` 按纯文本显示，不解析其中的 HTML 标签。
- 顶层正文折叠仍是功能最完整的写法：会应用插件的强调边框、复制/折叠按钮和折叠状态。写在块引用、Callout 或列表项里的正文折叠通过整块容器渲染支持；控件是原生的，说明见上。

## 已知限制与说明

- **折叠区域不嵌套。** 正文与代码块都只识别成对的最外层标签；折叠区域里的另一对标签会被当作普通内容，未配对的标签保留原样。
- **容器内折叠使用原生控件，且不能再嵌套。** 详见上方的[当前支持范围](#当前支持范围)：Live Preview 对块引用、Callout 和列表中的正文折叠会整块渲染对应容器并保留原格式，但只提供 Obsidian 原生 `<details>` 控件，没有顶层折叠的强调边框、复制按钮或折叠状态记录。块引用中的代码块折叠在 Live Preview 里仍不支持；请改用顶层代码块或 Callout。
- **Live Preview 中的正文折叠由插件按源码行范围渲染。** 插件把 Markdown 正文渲染进可折叠的 DOM；在 Live Preview 中它是可点击的渲染单元，因此要编辑正文内容请使用源码模式。把光标定位进该块行范围时，Live Preview 会暂时显示原始源码。
- 阅读视图和 Live Preview 的代码块内折叠分别由 Markdown 后处理器和 CodeMirror 扩展处理；代码块内嵌在正文折叠区域中时也能局部折叠。若使用会自定义编辑器或渲染流程的第三方插件，兼容性不保证。
- 代码块内的手动展开/折叠状态只保留在本次 Obsidian 会话中，不写入笔记源码或设置文件；重启后回到源码标记与默认设置决定的状态。正文折叠的手动状态不会被插件保存，重新渲染后回到渲染时的初始状态。
- 代码块内折叠状态按文件、代码块起始行（嵌入预览使用内容摘要）和该块内第几个折叠区域区分。编辑代码时不会因为改变文本摘要而把正在编辑的区域突然折叠；但如果增删折叠区域、移动顶层代码块，之前的会话状态可能不再对应。
- 正文折叠依赖插件的后处理器与 Live Preview 扩展；在普通 Markdown 渲染器、导出 PDF 后或 Obsidian Publish 中不保证还能交互折叠，也不保证正文折叠区域内的 Markdown 按 Obsidian 的方式渲染。
- 当前没有“展开全部 / 折叠全部”命令，也不会跨重启保存每篇笔记的打开状态。

## 开发

需要 Node.js 22+ 和 npm。

```bash
npm install
npm test             # 54 项单元测试
npm run check        # TypeScript 类型检查
npm run build        # 生成根目录 main.js
npm run dev          # 监听并增量构建（Obsidian 中重新加载插件后生效）
npm run package      # 构建 + 更新演示仓库 + 写入 release/ 压缩包
```

项目结构：

```text
src/
  core.ts            解析正文/代码块内共用的 <details> 标签、扫描围栏、格式化元信息、
                     构建选区折叠块、生成代码折叠的稳定状态键
  i18n.ts            中文/英文界面文本
  settings.ts        设置数据与设置页
  main.ts            阅读视图后处理器、代码块折叠视图、展开状态、复制和执行命令
  livePreview.ts     Live Preview 的 CodeMirror 扩展：正文与代码块内折叠、状态同步
styles.css           折叠样式（阅读视图、Live Preview）
tests/core.test.ts   单元测试
examples/demo-vault  可直接打开的示例仓库
scripts/package.mjs  无第三方依赖的 zip 打包脚本
scripts/make-comparison.mjs  生成中英文折叠前后对比图的 SVG 源文件
docs/                README 截图
RELEASING.md         发布到 GitHub 与 Obsidian 社区目录的清单
```

### 本地化约定

所有用户可见的插件文本都通过 `src/i18n.ts` 获取：静态文本使用 `t("中文", "English")`，
随语言变化的动态标签使用 `dynamicText()`。不要在设置页、通知、按钮标签或无障碍文本中
硬编码单一语言。新增或修改界面文本时，请同时在 `tests/core.test.ts` 中覆盖中英文两种情况。

## 许可

[MIT](LICENSE)
