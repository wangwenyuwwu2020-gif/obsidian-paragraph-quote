# 第三方许可说明

本项目采用 MIT License（见 [LICENSE](LICENSE)）。以下第三方代码同样采用 MIT 许可，其版权与许可声明在此保留。

## cjk-emphasis-fix

- **项目**：cjk-emphasis-fix（`JiayuREN1127/cjk-emphasis-fix`）
- **仓库**：https://github.com/JiayuREN1127/cjk-emphasis-fix
- **版权**：Copyright (c) 2026 Jiayu Ren
- **许可**：MIT License
- **使用位置**：`src/cjk.ts`、`src/cjk-scanner.ts`、`src/cjk-extension.ts`
- **改动说明**：仅保留「实时预览中文强调（加粗、斜体、删除线、高亮）渲染修复」，去掉了会改写笔记源码的逻辑，并在其基础上增强了「解析器多染范围回退为普通文字」的处理。

```text
MIT License

Copyright (c) 2026 Jiayu Ren

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 运行与开发依赖

插件运行于 Obsidian 提供的插件 API 与 CodeMirror 6 之上，这些平台与依赖遵循其各自许可；`package.json` 中的开发依赖（esbuild、TypeScript、obsidian 类型定义等）亦遵循各自的开源许可。
