# Foldable Content

[English](README.md) · 简体中文

作者：Adrian Tobar

GitHub 仓库：[y-Adrian/foldable-content](https://github.com/y-Adrian/foldable-content) · [问题反馈](https://github.com/y-Adrian/foldable-content/issues/new?template=bug_report.yml) · [Issues](https://github.com/y-Adrian/foldable-content/issues)

**Foldable Content** 是一个 Obsidian 插件，让教程正文只保留主线，把长日志、完整命令输出和补充说明留给想深挖的读者。正文与代码块内折叠使用**同一套 `<details>` / `<summary>` 标签**：

![折叠前后对比：冗长的命令输出收进一个折叠单元，正文更紧凑、主线更清楚](docs/before-after.zh.png)

- **正文折叠**：在笔记正文里写 `<details>`、`<summary>标题</summary>` 和 `</details>`。不需要在每行前面加 `>`，也不占用代码围栏语法；里面可以正常写列表、表格、公式、图片和普通代码块。
- **代码块内局部折叠**：在普通围栏代码块中写同一组标签，只包住需要隐藏的代码行；代码块其它部分仍然一直显示，不会把整个代码块变成一个折叠单元。阅读视图和 Live Preview 都支持。
- **一步新建可编辑折叠：** 在有光标或选区时按 ⌘H（macOS）/ Ctrl+H（Windows/Linux），插件会创建一个正文折叠，并立刻打开折叠内的标题与 Markdown 正文编辑器；光标在某段已渲染正文折叠内时，同一个命令会编辑该折叠。只输入 `<details>` 或 `<details open>` 时自动补全框架的行为仍然保留，方便手动编写源码。
- **原位编辑已渲染的正文折叠：** 阅读视图和 Live Preview 中，每个顶层已渲染的正文折叠标题栏都有一个带铅笔图标和 **编辑** 文字的按钮。点击它，或使用 **Foldable Content: 编辑光标处的折叠**（⌥⌘E / Ctrl+Alt+E），即可在折叠单元内部直接编辑标题和 Markdown 正文，不会打开独立对话框。**保存** 或 ⌘/Ctrl+Enter 只更新当前折叠，**取消** 或 Esc 放弃草稿。
- **粘贴长内容后一键折叠：** 一次粘贴达到 8 行或 500 个字符时，会短暂显示 **折叠这段** 提示；点击后只把刚粘贴的文字包成折叠块，前后内容保持不动。在围栏代码块里粘贴时会自动生成紧凑的代码块内折叠。也可以直接在命令面板执行 **将剪贴板内容粘贴为折叠块**。
- **块引用、Callout 和列表中的折叠**：这些容器里也可以放正文折叠，并跟随原容器的格式。Live Preview 会按原始源码整块渲染容器，保留引用前缀、Callout 样式、列表标记和缩进；悬停时右上角出现的铅笔可显示源码。
- **一键展开 / 折叠全部：** 在命令面板运行 **Foldable Content: 展开全部折叠区域** 或 **折叠全部折叠区域**。开启 **重启后恢复折叠状态** 后，插件管理的折叠选择还会跨 Obsidian 会话保存。
- **复制按钮含义明确：** 阅读视图的代码块按钮名为**复制完整代码**，包含折叠的行；Live Preview 折叠状态的折叠栏按钮名为**复制折叠内容**，只复制被隐藏的行，展开后隐藏。

![只折叠代码块中间长输出的效果](docs/demo-code-fold.zh.png)

完整版本历史见 [CHANGELOG.zh.md](CHANGELOG.zh.md)。

## 安装

### 先试用演示仓库

1. 下载并解压 [演示仓库压缩包](release/foldable-content-demo-vault-0.6.5.zip)。
2. 在 Obsidian 中选择 **打开文件夹作为仓库 / Open folder as vault**，选中解压得到的 `foldable-content-demo-vault` 文件夹。
3. 第一次打开时，Obsidian 会询问是否信任该仓库的插件，选择 **Trust author and enable plugins**；如果选择受限模式，插件不会运行。
4. 打开笔记 `折叠示例.md`，点击折叠标题即可展开或折叠。

演示仓库已包含已构建的插件、示例笔记和推荐设置，默认使用阅读视图。第一次启动仍可能看到信任提示，这是 Obsidian 对新仓库的正常防护。

### 安装到现有仓库

1. 关闭 Obsidian（或确认已经备份原有同名插件）。
2. 下载并解压 [插件压缩包](release/foldable-content-0.6.5.zip)，把其中的 `foldable-content` 文件夹放到：

   ```text
   <你的仓库>/.obsidian/plugins/foldable-content/
   ```

   该文件夹内应直接看到 `main.js`、`manifest.json`、`styles.css`。

3. 重新启动 Obsidian，打开 **设置 → 第三方插件 / Community plugins**，关闭受限模式并启用 **Foldable Content**。

Foldable Content 已在 [Obsidian 社区目录](https://community.obsidian.md/plugins/foldable-content) 上架。可以在 Obsidian 的 **设置 → 第三方插件 → 浏览** 中搜索 **Foldable Content** 安装，或打开目录页点击 **Install**。

要求 Obsidian **1.8.7 或更高版本**。v0.6.5 已在 macOS 桌面版的最低支持版本 **1.8.7** 和 **1.16.2** 上实际验证；1.16.2 的检查还包括 Live Preview 的行号显示和 Code Block Numbers 插件。31 项桌面冒烟检查在两个版本上均通过。manifest 已允许桌面端和移动端加载；触屏下控制按钮无需悬停即可显示，点击目标为 32 px。窄屏移动端布局已用触控模拟检查，但仍建议在真实 iOS/Android 设备上再验证一遍。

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
- 支持嵌套的正文折叠：阅读视图会重建内层与外层折叠，Live Preview 会把外层折叠作为可交互单元，而内层折叠仍可在渲染出的正文中点击。内层 `</details>` 要写在外层之前；未闭合的标签不会生成折叠区域。
- 在 Live Preview 中，顶层正文折叠会渲染成可点击的折叠单元。点击标题栏里带文字的 **编辑** 按钮（铅笔图标 + 文字），或使用 **Foldable Content: 编辑光标处的折叠**，即可原位编辑标题和 Markdown 正文（见下文）。把光标定位进折叠的行范围内时，会暂时显示原始源码；移开光标后恢复渲染。

**自动补全折叠框架：** 在源码模式或 Live Preview 中，当光标位于一行末尾，且这一行只包含 `<details>` 或 `<details open>` 时，输入结尾的 `>` 后会自动展开成完整框架，并把光标放进空的 `<summary>`，可以立刻输入标题：

```markdown
<details>
<summary></summary>

</details>
```

补全会保留当前行的缩进和 `open` 等属性，在围栏代码块内同样有效；行内普通文字里的 `<details>` 或已经闭合的标签不会触发。可在 **设置 → Foldable Content → 自动补全折叠框架** 中关闭；这只会关闭自动触发，不会禁用 **新建可编辑折叠** 命令。

### 原位编辑已渲染的正文折叠

在**阅读视图**和 **Live Preview** 中，已渲染的正文折叠标题栏里都有一个带铅笔图标和 **编辑** 文字的按钮。点击按钮，或在光标位于正文折叠内时执行 **Foldable Content: 编辑光标处的折叠**，该折叠会变为原位编辑器：标题栏变成 **标题** 输入框，正文变成 **内容（Markdown）** 文本框，笔记的其余部分仍在周围显示。

- **保存** 或 ⌘/Ctrl+Enter 会把新标题和正文写回原来的 `<details>` 块，然后关闭编辑器并把光标移到折叠范围之外，使它重新渲染。这里只会替换标题和正文，源码里显式的 `open` 属性以及周围的空行和代码围栏都会保留。
- **取消** 或 Esc 关闭编辑器且不改动笔记。在标题输入框中按普通 Enter 只会把焦点移到正文，不会保存。
- 正文可以写普通 Markdown。保存后会直接在折叠中渲染：标题、粗体、列表和链接都会显示为 Markdown，而不是原始源码。
- **编辑**按钮只添加到顶层正文折叠。嵌套在另一个折叠中，或位于引用、提示框、列表中的折叠仍可正常渲染，但没有原位编辑器；这类折叠需要切到源码模式修改。
- **代码块内折叠**仍使用下方介绍的标题栏铅笔按钮 **编辑折叠源码**：它会选中原始 `<details>` / `<summary>` 源码，而不会打开表单。

`<details>` 块仍是唯一数据源：原位编辑器只替换目标折叠的标记，不会重写笔记的其他部分。

### 粘贴长内容到折叠块

一次粘贴至少 **8 行或 500 个字符** 时，右上角会显示约 12 秒的提示，里面有 **折叠这段** 按钮。点击后，只有刚粘贴的文字会被包进 `<details>` / `<summary>` / `</details>`，它前后的内容保持不变。默认标题是 `粘贴内容`（英文界面为 `Pasted content`）。如果提示出现后你又修改了笔记，按钮会提示内容已变化并放弃猜测插入位置。

同一个操作也可以直接通过命令面板的 **Foldable Content: 将剪贴板内容粘贴为折叠块** 执行：命令运行时才读取剪贴板，有选区时替换选区，否则在光标处插入。插入点在围栏代码块内时，它会生成代码块内折叠，并省略 `<summary>` 后多余的空行，保证代码块语法不被破坏。该命令没有默认快捷键。

可在 **设置 → Foldable Content → 粘贴长内容后提示折叠** 中关闭这个提示；关闭后命令仍然可用。在点击 **折叠这段** 之前，提示不会修改笔记。

### 快捷键

三个编辑器命令带有默认快捷键：

| 操作 | macOS | Windows / Linux |
| --- | --- | --- |
| Foldable Content: 新建可编辑折叠 | ⌘H | Ctrl+H |
| Foldable Content: 将选中内容包进折叠块 | ⇧⌘H | Ctrl+Shift+H |
| Foldable Content: 编辑光标处的折叠 | ⌥⌘E | Ctrl+Alt+E |

想改成别的组合键或清除默认值，打开 **设置 → 快捷键**，搜索 **Foldable Content**，点击命令右侧的 `+` 后按下新的组合键即可。绑定由 Obsidian 保存在本机；你为这些命令自定义的快捷键会优先于插件默认值。

默认值可能与系统快捷键或其他插件冲突：macOS 的 ⌘H 通常会隐藏应用，很多编辑器里 Ctrl+H 是查找和替换。如果快捷键没有按预期触发，请仍在同一个“快捷键”页面重新绑定。关闭自动补全后，仍可执行 **新建可编辑折叠** 命令：光标在已经渲染的正文折叠内时打开原位编辑器；有选区、或在普通位置没有选区时，创建正文折叠并打开编辑器（空行会保留当前缩进）；光标位于独立的 `<details>` / `<details open>` 行时，会补完这一行并打开编辑器。在源码模式执行时，会先切到 Live Preview，以便显示编辑器。

展开后的样子（演示仓库里的“完整的检查记录”）：

![展开的 Markdown 折叠块，里面包含普通代码块](docs/demo-markdown-fold.zh.png)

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

![代码块折叠标题栏中的“编辑折叠源码”铅笔按钮](docs/edit-fold-source.zh.png)

![鼠标悬浮在展开区域上时，标题栏右侧显示折叠按钮](docs/hover-collapse.zh.png)

![阅读视图中悬浮在展开区域上时，标题栏右侧也会显示折叠按钮](docs/reading-hover-collapse.zh.png)

对于超过一屏的长折叠，当标题栏已经滚出视野、而展开的正文仍在屏幕内时，阅读视图和 Live Preview 都会在页面显示内容的顶部固定显示一个 **折叠** 按钮（英文界面为 **Collapse**），并紧贴折叠区域的右边框。Live Preview 的边框会在每一行正文上连续绘制，滚动到长折叠的任意位置都不会中断；阅读视图使用 `<details>` 自带的边框。标题栏重新进入视野后，浮动按钮会自动隐藏。

![长折叠滚动到较深处时，折叠按钮固定在可见内容顶部并紧贴右边框](docs/long-fold-collapse.zh.png)

![阅读视图中长折叠滚动到较深处时，浮动折叠按钮固定在可见内容顶部](docs/reading-long-fold-collapse.zh.png)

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

**初始状态优先级：** 正文和代码块内折叠都以源码里的 `<details open>` 为优先；没有 `open` 属性时使用设置里的“默认展开折叠内容”。开启“在本次会话中记住折叠状态”后，插件管理的正文和代码块内折叠都会保留手动切换；再开启“重启后恢复折叠状态”，这些选择会写入插件数据并在重启后恢复。初始状态仍以源码里的 `open` 属性为最高优先级。

### 设置

在 **设置 → Foldable Content** 中：

| 设置 | 默认 | 说明 |
| --- | --- | --- |
| 默认展开折叠内容 / Expand folds by default | 关 | 没有 `open` 属性的正文与代码块内折叠使用它；也决定“将选中内容包进折叠块”命令插入 `<details open>` 还是 `<details>`。源码里的 `open` 属性优先 |
| 在本次会话中记住折叠状态 / Remember fold state for this session | 开 | 视图重绘、切换阅读视图与 Live Preview 时保留正文和代码块内折叠的手动切换；未开启下一项时，重启 Obsidian 后重置为源码/设置状态 |
| 重启后恢复折叠状态 / Restore fold state after restart | 关 | 需要开启上一项。把当前会话记录的折叠选择保存到插件数据，重启 Obsidian 后恢复；关闭后不会向磁盘写入折叠状态 |
| 显示语言与行数 / Show language and line count | 开 | 在折叠状态的代码折叠栏右侧显示 `bash · 11 lines`、`JSON · 9 lines` 等；展开后隐藏，让代码区保持连续 |
| 显示复制代码按钮 / Show code copy button | 开 | 阅读视图的代码块复制按钮复制完整代码（包括隐藏部分）；Live Preview 折叠状态的折叠栏复制按钮只复制折叠内容，展开后隐藏 |
| 自动补全折叠框架 / Auto-complete the fold skeleton | 开 | 在源码模式或 Live Preview 中，当一行只包含 `<details>` 或 `<details open>` 时，自动补全为带 `<summary></summary>`、正文空行和 `</details>` 的完整框架，并把光标放进 `<summary>`；保留缩进和属性，代码块内同样有效。关闭只禁用自动触发，**新建可编辑折叠** 命令仍可用 |
| 粘贴长内容后提示折叠 / Suggest a fold after pasting long content | 开 | 一次粘贴达到 8 行或 500 个字符后，显示带 **折叠这段** 按钮的提示；点击后只把新粘贴的文本包成折叠块。在围栏代码块内会生成紧凑的代码块内折叠。关闭只隐藏提示，命令仍可用 |

![Foldable Content 设置页](docs/settings.zh.png)

### 复制与命令

- 在阅读视图中，代码块右上角的复制按钮复制的是**移除 `<details>`、`<summary>`、`</details>` 标签后的完整代码**，不是当前可见的片段。
- 在 Live Preview 中，折叠状态的折叠栏右侧复制按钮只复制**被折叠的代码行**（不含标签或 `<summary>` 行）；展开后这个按钮隐藏，让代码区保持连续。折叠和复制都不会改动笔记源码。
- 命令面板里有 **Foldable Content: 将选中内容包进折叠块**（默认快捷键：macOS ⇧⌘H，Windows/Linux Ctrl+Shift+H）。选中一段 Markdown 再执行，它会保留选区原有的 Markdown，并用 `<details>` / `<summary>` / `</details>` 包起来；**不会给每一行添加 `>`，也不会把正文放进代码围栏**。没有选区时会插入带占位文字的折叠块；默认是折叠还是展开，由上面的“默认展开折叠内容”设置决定。
- 命令面板里还有 **Foldable Content: 新建可编辑折叠**（默认快捷键：macOS ⌘H，Windows/Linux Ctrl+H）。光标在已经渲染的正文折叠内时，直接打开该折叠的原位编辑器；有选区时用选区新建正文折叠并打开编辑器；在普通位置没有选区时，在光标处新建正文折叠并打开编辑器；光标位于独立的 `<details>` / `<details open>` 行时，会补完这一行并打开编辑器。这是从快捷键直接进入编辑视图的命令，不会留下原始的框架代码。关闭自动补全后它仍然可用。
- **Foldable Content: 编辑光标处的折叠**（默认快捷键：macOS ⌥⌘E，Windows/Linux Ctrl+Alt+E）会打开光标所在顶层正文折叠的原位编辑器。在阅读视图或 Live Preview 中，也可以点击折叠标题栏里带文字的 **编辑** 按钮（参见[原位编辑已渲染的正文折叠](#原位编辑已渲染的正文折叠)）。
- 命令面板里的 **Foldable Content: 将剪贴板内容粘贴为折叠块** 会在执行时读取剪贴板，把当前选区（没有选区时则是光标处）替换为一个包含剪贴板内容的折叠块；光标在围栏代码块内时会使用代码块内折叠语法。它没有默认快捷键。
- 手动折叠状态不会写入笔记源码。开启“在本次会话中记住折叠状态”（默认）后，插件管理的正文与代码块折叠会在重新渲染时保留；再开启“重启后恢复折叠状态”即可把选择保存到插件数据。
- **Foldable Content: 展开全部折叠区域** 与 **Foldable Content: 折叠全部折叠区域** 会影响当前笔记已经加载的折叠，两个视图都可用；阅读视图里如果折叠尚未加载，请先滚动到相应位置。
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

下表记录 0.6.x 改进在 **Obsidian 1.16.2** 上实际检查过的组合。“支持”指该视图里能展开和收起。容器内折叠与嵌套折叠现在也会应用插件的折叠卡片样式和悬停“折叠”按钮；记住和持久化的状态目前仅覆盖顶层正文折叠与代码块折叠。

![Live Preview 中块引用、Callout 和列表内的正文折叠，列表标记与缩进保持完整](docs/container-folds-lp.zh.jpg)

| 放置位置 | 阅读视图 | Live Preview |
| --- | --- | --- |
| 顶层正文 `<details>` | 支持 | 支持 |
| 正文折叠内的普通 Markdown（标题、段落、强调、链接、高亮、公式、列表、任务、表格、引用、Callout、图片、围栏代码块） | 支持 | 支持 |
| 顶层围栏代码块中的代码块折叠标记 | 支持 | 支持 |
| 顶层正文折叠内的围栏代码块中的折叠标记 | 支持 | 支持 |
| 块引用或 Callout 中的正文 `<details>` | 支持；折叠卡片样式与悬停“折叠”按钮 | 支持（整块容器渲染）；折叠卡片样式与悬停“折叠”按钮 |
| 列表项中的正文 `<details>` | 支持；保留列表标记和缩进；折叠卡片样式与悬停“折叠”按钮 | 支持（整块列表渲染）；保留列表标记和缩进；折叠卡片样式与悬停“折叠”按钮 |
| 块引用或 Callout 中的代码块折叠 | 支持 | 支持（块引用会整段渲染块引用） |
| 列表项中的代码块折叠 | 支持 | 支持 |
| 正文折叠里再嵌套正文 `<details>` | 支持 | 支持；外层折叠是插件单元，内层折叠可在正文中切换 |

说明：

- 嵌套折叠与容器内折叠的内层仍使用 Obsidian 原生的标题切换；它们没有独立的折叠记忆与持久化状态，而是按源码中的 `open` 属性和“默认展开折叠内容”设置决定。
- Live Preview 中，包含正文折叠的块引用、Callout 或列表会作为一个整块容器渲染。点击容器右上角的悬浮铅笔，或把光标放进这个容器，即可显示原始源码。列表标记、编号和缩进都会保留。
- HTML 注释中的折叠标签，以及用四个空格缩进的正文代码行里的标签会被忽略。需要折叠代码时请使用围栏代码块，这样两个视图的行为才一致。
- `<summary>` 按纯文本显示，不解析其中的 HTML 标签。
- 在阅读视图中，列表项里的 `<details>` 正文可能被 Obsidian 当作 HTML 块处理，导致其中的行内 Markdown 原样显示。需要完整正文格式时，请使用 Live Preview 或顶层折叠。

## 已知限制与说明

- **只有正文折叠支持嵌套。** Live Preview 中仅外层正文折叠是 CodeMirror 单元，内层折叠在它的正文中渲染；代码块折叠仍然只识别成对的最外层标签。未配对的标签保留原样。
- **容器内与嵌套折叠的状态能力有限。** Live Preview 会把包含正文折叠的块引用、Callout 和列表整块渲染，也会把含代码块折叠的块引用整段渲染；阅读视图则先使用 Obsidian 原生的 `<details>` 渲染，再由插件增强。它们按源码里的 `open` 属性决定状态，没有独立的会话记忆或持久化记录。
- **嵌套折叠和容器内折叠没有原位编辑器。** 要修改它们，请使用源码模式，或者把光标定位进容器以暂时显示原始源码。顶层正文折叠可以在阅读视图或 Live Preview 中原位编辑。
- 阅读视图和 Live Preview 的代码块内折叠分别由 Markdown 后处理器和 CodeMirror 扩展处理；代码块内嵌在正文折叠区域中时也能局部折叠。若使用会自定义编辑器或渲染流程的第三方插件，兼容性不保证。
- 顶层正文与代码块折叠的手动状态会保留在本次 Obsidian 会话中，永不写入笔记源码。开启 **重启后恢复折叠状态** 后，这些选择还会保存在插件数据（绝不会是笔记文本）中；关闭该项后不再向磁盘写入折叠状态。未开启时，重启后按源码标记与默认设置决定状态。
- 代码块内折叠状态按文件、代码块起始行（嵌入预览使用内容摘要）和该块内第几个折叠区域区分。编辑代码时不会因为改变文本摘要而把正在编辑的区域突然折叠；但如果增删折叠区域、移动顶层代码块，之前的会话状态可能不再对应。
- 正文折叠依赖插件的后处理器与 Live Preview 扩展；在普通 Markdown 渲染器、导出 PDF 后或 Obsidian Publish 中不保证还能交互折叠，也不保证正文折叠区域内的 Markdown 按 Obsidian 的方式渲染。
- “展开全部 / 折叠全部”只影响当前视图中已经加载的折叠。阅读视图里如果还没有加载后面的内容，请先滚动到相应位置。

## 开发

需要 Node.js 22+ 和 npm。

```bash
npm install
npm test             # 105 项单元与 DOM 测试
npm run check        # TypeScript 类型检查
npm run benchmark    # 解析器耗时、增量复用诊断与宽松的回归预算
npm run build        # 生成根目录 main.js
npm run dev          # 监听并增量构建（Obsidian 中重新加载插件后生效）
npm run smoke:obsidian -- --port 9222  # 真实桌面界面检查，见下文
npm run package      # 构建 + 更新演示仓库 + 写入 release/ 压缩包
```

项目结构：

```text
src/
  core.ts            解析正文/代码块内共用的 <details> 标签、扫描围栏、格式化元信息、
                     构建选区折叠块、生成代码折叠的稳定状态键
  foldDom.ts         共用的折叠按钮与嵌套/原生折叠增强
  i18n.ts            中文/英文界面文本
  settings.ts        设置数据与设置页
  main.ts            阅读视图后处理器、代码块折叠视图、展开状态、复制和执行命令
  livePreview.ts     Live Preview 的 CodeMirror 扩展：正文与代码块内折叠、状态同步
styles.css           折叠样式（阅读视图、Live Preview）
tests/core.test.ts   解析器、国际化与命令辅助函数测试
tests/settings.test.ts   设置数据读取测试
tests/live-preview.test.ts   选区索引与多光标测试
tests/fold-editor.test.ts   原位编辑器目标解析与新建折叠快捷键规划测试
tests/fold-dom.test.ts   DOM 测试（happy-dom）
tests/obsidian-stub.ts   Vitest 使用的最小 Obsidian 模块桩
tests/fixtures/obsidian-smoke/   桌面冒烟检查使用的 Markdown 样例
examples/demo-vault  可直接打开的示例仓库
scripts/package.mjs  无第三方依赖的 zip 打包脚本
scripts/benchmark.mjs 可复现的解析器基准（CI 也会运行）
scripts/obsidian-smoke.mjs   通过 DevTools 协议驱动真实桌面阅读界面的冒烟检查
scripts/make-comparison.mjs  生成中英文折叠前后对比图的 SVG 源文件
docs/                README 截图
RELEASING.md         发布到 GitHub 与 Obsidian 社区目录的清单
CHANGELOG.md         英文版本历史
CHANGELOG.zh.md      中文版本历史
.github/workflows/ci.yml   持续集成：类型检查、测试、基准测试、构建与打包
```

### 测试

`npm test` 现在有 105 项 Vitest 测试：解析器和辅助函数、设置数据读取、Live Preview 选区索引、
折叠编辑器的目标解析、新建折叠快捷键规划、行偏移辅助函数，以及使用 happy-dom 的折叠 DOM 共享辅助函数测试。CI 在每次推送和拉取请求时运行类型检查、
单元测试、解析器基准、构建与打包检查。

如果要在真实 Obsidian 界面中验证，`npm run smoke:obsidian` 会通过 Chrome DevTools 协议
驱动正在运行的桌面版 Obsidian。它共执行 31 项检查，覆盖阅读视图、Live Preview、嵌套折叠、
容器内折叠、块引用中的代码块折叠、批量命令以及设置页。脚本会在当前仓库临时创建 `Foldable Smoke/`
文件夹，完成后删除，因此**请只在一次性测试仓库中使用**。

1. 先执行 `npm run build`，再把 `main.js`、`manifest.json` 和 `styles.css` 复制到测试仓库的
   `.obsidian/plugins/foldable-content/`。
2. 在测试仓库中启用 Foldable Content 社区插件，然后带调试端口启动 Obsidian。macOS 示例：

   ```bash
   /Applications/Obsidian.app/Contents/MacOS/Obsidian \
     --remote-debugging-port=9222 --user-data-dir=/tmp/foldable-smoke-profile
   ```

3. 让 Obsidian 窗口保持可见并位于前台（阅读视图会按需渲染），再执行
   `npm run smoke:obsidian -- --port 9222`。也可以设置环境变量 `OBSIDIAN_DEBUG_PORT`。

脚本会逐条打印通过的检查，并在第一个失败处返回非零退出码。目前已在 macOS 桌面版的
Obsidian 1.8.7 和 1.16.2 上验证过；更完整的功能组合仍以下方“当前支持范围”的说明为准。

### 性能

`npm run benchmark` 用 esbuild 打包纯解析代码，对一份确定性的合成教程计时：1,000 个正文折叠（120 KB）、400 个围栏代码块（239 KB）、100 个块引用折叠容器、100 个列表折叠容器，以及一份由 `scanDocument` 单遍扫描的 378 KB 混合文档。维护者 macOS 机器上的典型合计中位数约为 **16 ms**（外层正文约 1.3 ms、嵌套正文约 1.2 ms、代码围栏约 3.8 ms、块引用容器约 0.4 ms、列表容器约 0.3 ms、混合单遍扫描约 8.6 ms）。脚本会在合计中位数超过 250 ms 时失败，可用 `FOLD_BENCH_BUDGET_MS` 调整 CI 机器上的预算。它还会输出两个不计入预算的诊断：378 KB 文档上的同一行**复用守卫**每次编辑约 5 µs；完整扫描 1.1 MB 文档约 30 ms。这些只覆盖 Obsidian 布局组件之前的解析工作，不含完整的浏览器渲染耗时。

### 本地化约定

所有用户可见的插件文本都通过 `src/i18n.ts` 获取：静态文本使用 `t("中文", "English")`，
随语言变化的动态标签使用 `dynamicText()`。不要在设置页、通知、按钮标签或无障碍文本中
硬编码单一语言。新增或修改界面文本时，请同时在 `tests/core.test.ts` 中覆盖中英文两种情况。

## 许可

[MIT](LICENSE)
