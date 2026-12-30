# 段落引用（Paragraph Quote）

> **English in brief** — Paragraph Quote is an Obsidian plugin for quoting paragraphs across notes. Press `Ctrl/Cmd+Shift+Q`, pick a note, select text in a bounded scrollable preview, and insert a styled `> [!para-quote]` callout linked to the exact source paragraph. Click the quote to jump back and briefly highlight the original paragraph. It also turns `Ctrl/Cmd+K` on selected text into an explicitly aliased wikilink (`[[text|text]]`) and fixes Chinese-punctuation emphasis rendering in Live Preview.

一个 Obsidian 跨笔记段落引用插件：用快捷键呼出文章选择，在限定的可滚动预览里划线选段，插入带来源的引用块，点击即可跳回原文所在段落并高亮。

- 插件 ID：`paragraph-quote`
- 当前版本：`1.0.5`
- 最低 Obsidian 版本：`1.5.0`
- 平台声明：`isDesktopOnly: false`（桌面端实测通过；移动端布局已适配但真机未测）
- 许可：MIT

## 界面预览

**1. 选择要引用的文章**：按标题搜索，`↑` `↓` 选择、`Enter` 确认、`Esc` 取消；最近打开的笔记带「最近」标记并排在前面，当前笔记自动排除。

![选择要引用的文章](docs/assets/01-picker.png)

**2. 在限定滚动预览里选段**：文章渲染在弹窗内部的可滚动区域，拖动鼠标（移动端长按并拖动手柄）选中文字，底部实时显示已选字数。

![在预览中选中要引用的段落](docs/assets/02-preview.png)

**3. 插入引用块**：引用以 `para-quote` 类型的 Callout 插到光标处，带来源标签和正文，前后自动空行。

![插入后的段落引用块](docs/assets/03-quote-block.png)

**4. 点击引用跳回原段落**：引用正文和右上角跳转按钮都可以点击，跳转后目标段落短暂高亮。

![点击引用后跳回源段落并高亮](docs/assets/04-jump-highlight.png)

**5. `Ctrl+K` 快速建链**：在编辑器中选中文字后按 `Ctrl+K`，直接生成 `[[零散的阅读|零散的阅读]]`，光标停在 `]]` 后。

![选中文字后按 Ctrl+K 生成显式别名链接](docs/assets/05-ctrl-k-link.png)

**6. 链接渲染与打开**：光标移出后渲染为普通内链，点击打开笔记，标题就是选中的文字。

![Ctrl+K 链接渲染效果](docs/assets/06-ctrl-k-rendered.png)

![点击链接打开同名笔记](docs/assets/07-ctrl-k-opened.png)

## 功能亮点

- **跨笔记选段引用**：`Ctrl+Shift+Q` 呼出选文章弹窗，在限定滚动预览里自由选择一段或多段文字，一键插入引用。
- **引用一眼可辨**：`> [!para-quote]` 行内引用块，安静的左侧竖线 + 引号图标 + 来源标签，不抢正文；悬停和点击有反馈。
- **点击跳回原段落**：点击引用块正文或右上角跳转按钮，打开源笔记并定位到被引用的段落，目标短暂高亮。块 ID 丢失时还会按引用文字回退定位。
- **自动补块锚点**：源段落还没有块 ID 时，插入引用时会自动在源笔记对应段落补一个 `^pq-xxxxxx`，已有块 ID 则直接复用。
- **`Ctrl+K` 标题链接**：选中文字按 `Ctrl+K` 生成「目标 = 显示文字 = 选中文字」的显式别名链接 `[[文字|文字]]`，内外标题互不影响，也不会再出现 `[文字]()` 空地址链接。
- **中文排版修复**：实时预览下，中文标点旁的 `**加粗**`、`*斜体*`、`==高亮==`、`~~删除线~~` 不再错位或露出 `**`（仅修复显示，不改笔记源码）。
- **干净的编辑界面**：实时预览隐藏 `^pq-` 块 ID 和部分编辑符号，来源标签不弹带块 ID 的悬浮气泡；源码模式仍显示原始 Markdown。
- **零配置**：没有设置面板，不生成 `data.json`，装上即用；需要微调外观时可用 CSS 片段覆盖样式变量。

## 安装

### 方式一：手动安装

1. 在 [Releases](https://github.com/wangwenyuwwu2020-gif/obsidian-paragraph-quote/releases/latest) 下载 `paragraph-quote-1.0.5.zip`，解压到你的库的 `.obsidian/plugins/` 目录，得到 `.obsidian/plugins/paragraph-quote/` 文件夹。
2. 或者手动新建 `<你的库>/.obsidian/plugins/paragraph-quote/`，把以下三个文件放进去：
   - `manifest.json`
   - `main.js`
   - `styles.css`
3. 打开 Obsidian → 设置 → 第三方插件（社区插件），关闭安全模式（如果尚未关闭），启用 **段落引用**。
4. 如果列表里没有立即出现，重启 Obsidian 或重新加载插件。

### 方式二：BRAT 安装

1. 先安装并启用 [BRAT](https://github.com/TfTHacker/obsidian42-brat)（Beta Reviewers Auto-update Tester）。
2. 在命令面板运行 BRAT 的 `Add a beta plugin` 命令。
3. 输入仓库路径：`wangwenyuwwu2020-gif/obsidian-paragraph-quote`，按提示确认添加。
4. 等待 BRAT 从本仓库 Release 下载 `manifest.json`、`main.js`、`styles.css`，然后在第三方插件里启用 **段落引用**。

### 方式三：从源码构建

见下文「[从源码构建](#从源码构建)」。

### 更新与卸载

- **更新**：用新版本的 `manifest.json`、`main.js`、`styles.css` 覆盖 `.obsidian/plugins/paragraph-quote/` 里的同名文件，然后重载 Obsidian。
- **卸载**：在第三方插件设置里停用并卸载，或直接删除 `.obsidian/plugins/paragraph-quote/` 文件夹。已有的引用块是普通 Markdown 文本，卸载后仍保留，只是失去跳转高亮等增强行为；`Ctrl+K` 也会恢复为 Obsidian 原生行为。

## 使用方法

### 1. 插入段落引用

1. 打开要写入引用的笔记，进入编辑视图（实时预览或源码模式），把光标放在想插入的位置。
2. 用以下任一方式打开文章选择弹窗：
   - 快捷键 `Ctrl+Shift+Q`（macOS 为 `Cmd+Shift+Q`）；
   - 命令面板执行「段落引用：插入段落引用」；
   - 点击左侧边栏的引用图标（需要当前笔记处于编辑模式）。
3. 在「选择要引用的文章」弹窗里搜索并选中来源笔记。
4. 在「选择要引用的段落」弹窗里，从限定滚动的预览中拖选要引用的文字（可跨多个块选择），底部显示字数后点击 **引用所选**。
5. 引用块插入到光标处（若编辑器有选区则替换选区），前后自动保留空行，光标停在引用下方的新空行，方便继续写作。

### 2. 引用块的语法

插入后的 Markdown 形如：

```markdown
> [!para-quote] 引自 [[阅读摘录/专注的节奏#^pq-no1yzf|专注的节奏]]
> 真正的专注不是拒绝一切干扰，而是能够在喧闹中守住自己的节奏，并把最重要的事情做完。
```

- 标题行的来源是一个标准 Obsidian 内链，指向源笔记里的块 ID。
- 正文是选中的文字；保留段落与换行，每行以 `> ` 开头。
- 源段落已有块 ID 时直接复用；没有时插件会在源笔记对应块写入 `^pq-` 加 6 位小写字母数字的块 ID（段落、标题、列表项追加在行尾；代码块、公式块、表格、HTML 块在块后单独加一行；引用块追加 `> ^id` 一行）。正文内容不会被改动。
- 如果源笔记无法写入（例如只读），引用仍会插入，但只链接到源笔记，不带精准定位。
- 一次性选中多个块时，引用正文包含所有选中文字，跳转锚点取第一个块。

### 3. 跳转回原文

- **点击引用块正文**，或点击右上角的**跳转按钮**：打开源笔记并定位到对应段落，目标段落短暂高亮约 2.8 秒。
- **点击标题行里的来源标签**：走 Obsidian 原生内链跳转，打开源笔记。
- **块 ID 失效时**：如果源笔记里的 `^pq-xxxxxx` 被删除或改写，插件会按引用文字回退匹配并定位到最相近的段落，同时给出提示。
- **完全找不到时**：如果块 ID 和引用文字都已变化，插件会打开源笔记并提示「未找到原段落」。

### 4. `Ctrl+K` 标题链接（1.0.5）

在编辑器中选中一段文字后按 `Ctrl+K`（macOS `Cmd+K`）：

- **正常情况**：选区非空、单行，且不含 `[` `]` `|` `#` `^` 时，插入 `[[选中文字|选中文字]]`，光标停在 `]]` 之后。
- **为什么用显式别名**：目标笔记和显示文字彼此独立——之后修改目标笔记的内部标题，Obsidian 会自动更新链接目标并保留别名；只改外面的显示文字也不会新建笔记。选中文字后按 `Ctrl+K` 也不会再得到 `[选中文字]()` 这种空地址链接。
- **回退原生行为**：没有选区、跨行选区，或选中文字含 `[` `]` `|` `#` `^` 时，保持 Obsidian 原生「插入链接」行为。
- **实现方式**：插件加载时包装内部命令 `editor:insert-link` 的 `editorCallback`，卸载时还原；不会修改你的快捷键配置。该命令默认由 Obsidian 的 `Ctrl+K` 触发。

### 5. 实时预览的显示增强

- 实时预览下隐藏 `^pq-` 块 ID 节点（`.cm-blockid`）以及加粗、斜体等编辑符号（`.cm-formatting`）；列表圆点和标签的 `#` 保留显示。
- **源码模式**仍显示原始 Markdown（包括 `^pq-` 块 ID），需要编辑原文时切过去即可。
- 来源标签已去掉 Obsidian 自动添加的 `aria-label`，悬停或点击不会再弹出带块 ID 的气泡。
- 这些显示规则写在 `styles.css` 末尾，对库内所有笔记生效；如果不希望隐藏编辑符号，可以自行修改或删除 `styles.css` 末尾对应规则。

## 设置项

**没有设置面板，也不写入 `data.json`。** 插件装上即按默认行为工作。

如果只想微调引用块外观，可以添加一个 CSS 片段，覆盖 `.callout[data-callout="para-quote"]` 上的变量或样式，例如：

```css
.callout[data-callout="para-quote"] {
  --pq-line: color-mix(in srgb, var(--text-muted) 40%, transparent);
  --pq-bg: color-mix(in srgb, var(--background-primary) 70%, transparent);
}
```

可用变量：`--pq-line`、`--pq-line-hover`、`--pq-bg`、`--pq-bg-hover`、`--pq-mark`、`--pq-chip`、`--pq-chip-hover`、`--pq-chip-border`。跳转时的目标高亮类名为 `.pq-jump-target`。

## 兼容性与已知限制

- **实测环境**：Windows 桌面版 Obsidian 1.15.1 与 1.16.2（实时预览、阅读视图；另在 390×780 窄屏视口做过模拟测试）。`manifest.json` 声明 `minAppVersion: 1.5.0`。
- **移动端**：`isDesktopOnly` 为 `false`，弹窗与样式做了窄屏和触屏适配，但**手机 / 平板真机尚未实测**；多设备同步场景也未实测。
- **`Ctrl+K` 接管依赖内部 API**：包装的是 `app.commands.commands['editor:insert-link'].editorCallback`，不属于 Obsidian 公开文档 API，只在 1.16.2 实测过。未来 Obsidian 若调整内部命令表结构，插件会跳过接管并保留原生命令行为，届时可能需要适配。
- **`Ctrl+K` 回退条件**：空选区、跨行选区，或选中文字含 `[` `]` `|` `#` `^` 时走 Obsidian 原生「插入链接」逻辑。
- **精准定位依赖块 ID**：跳转的精准定位依赖源笔记里的 `^pq-xxxxxx`。如果块 ID 被删除且原文也被改写，只能按引用文字回退匹配；当源笔记里有重复或高度相似的段落时，回退可能定位到最相近的块，不保证是你最初引用的那一段。完全匹配不到时只打开源笔记并提示。
- **无法锚定的块**：分隔线（`---`）不参与块 ID 锚定；YAML frontmatter 不会出现在可选预览里。源笔记写入失败时引用不带精准锚点。
- **全局显示规则**：`styles.css` 会在实时预览隐藏所有笔记的块 ID 与部分编辑符号，这是有意设计；如果不喜欢可自行修改样式。
- **定位边界**：本插件是引用排版与跳转工具，不提供引用关系索引、去重或引用管理界面；引用块本身是普通 Markdown Callout，源链接是标准 `[[笔记#^块|别名]]` 内链。

## 从源码构建

环境要求：Node.js 与 npm。

```bash
npm ci
npm run typecheck
npm test
npm run build
```

- `npm run build`：用 esbuild 打包 `src/main.ts` → `main.js`，并把 `src/styles.css` 复制为 `styles.css`。根目录的 `manifest.json`、`main.js`、`styles.css` 三个文件就是可安装的插件本体。
- `npm run dev`：开发构建，内联 sourcemap。
- `npm test`：运行 `tests/run-tests.mjs`（20 项单元测试，覆盖块解析、块 ID 写入与复用、引用生成、文字回退定位、CJK 强调扫描、标题链接生成等）。

源码结构：

```text
src/main.ts         插件入口、文章选择弹窗、预览选段弹窗、跳转与 Ctrl+K 包装
src/locator.ts      块解析、块 ID 锚点、引用块生成、文字回退定位
src/title-link.ts   选中文字 → [[文字|文字]]
src/cjk*.ts         实时预览中文强调修复（改编自 cjk-emphasis-fix）
src/styles.css      样式源文件（构建时复制为 styles.css）
tests/run-tests.mjs 单元测试
```

## 第三方许可与致谢

- **cjk-emphasis-fix**（[JiayuREN1127/cjk-emphasis-fix](https://github.com/JiayuREN1127/cjk-emphasis-fix)，MIT License，Copyright (c) 2026 Jiayu Ren）：`src/cjk.ts`、`src/cjk-scanner.ts`、`src/cjk-extension.ts` 改编自该项目，只保留实时预览渲染修复并去掉了改写源码的逻辑。完整许可见 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
- **Obsidian**、**CodeMirror 6** 及 `package.json` 中的开发依赖遵循其各自的开源许可。
- 感谢 Jiayu Ren 的 cjk-emphasis-fix 项目。

## License

[MIT](LICENSE) © 2026 wangwenyuwwu2020-gif
