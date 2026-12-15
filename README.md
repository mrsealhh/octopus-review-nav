# Code Review Navigator（`mrsealhh.review-nav`）

一个**完全独立**的 Octopus 插件：在编辑器里选中符号，即可查找引用并跨文件跳转，不需要打开外部 IDE。

## 能力

- **查找引用**：把光标放在符号上，按 `Ctrl/Cmd+Shift+F12`（或编辑器标题栏按钮 / 命令面板运行 “Find References (Review)”）。在当前项目的文件里做文本搜索，结果在右侧「引用结果」面板列出，双击/回车跳转到对应文件的行、列。
- **快速跳转**：`Ctrl/Cmd+Alt+G`，直接打开第一个不在当前文件中的匹配。
- **行号标记**：当前文件里的匹配会在行号旁显示可点击标记，点击即跳转到该行；鼠标悬停显示位置。
- **清除标记**：命令面板运行 “Clear Reference Marks”。

## 安装 / 本地测试

1. 在项目目录运行打包：

   ```bash
   node tools/package.mjs
   # -> mrsealhh.review-nav-1.0.0.octoplugin
   ```

2. Octopus 桌面端：**设置 → 插件 → 从文件安装…**，选择生成的 `.octoplugin`，安装后启用并授予权限（`fs.project.read`、`projects.read`、`workspace.write`、`textEditor.read/decorate`、`notifications`）。

3. 开发模式（免安装，改代码后重开侧栏即可）：

   ```bash
   OCTOPUS_DEV_PLUGINS=/home/octo/workspace/git/octopus-review-nav dotnet run --project src/Octopus.App
   ```

4. 日志：设置 → 插件 → 日志，筛选 `mrsealhh.review-nav`。

## 实现说明与限制

- 这是**文本级**查找引用（`fs.searchText`），不是语义 LSP：同名局部变量、字符串、注释里的同名文本都会被算作命中；它不理解重载、别名或跨项目引用。
- 当前只在**当前项目**内搜索；远程/SSH 项目的本地路径不适用。
- 宿主 `PluginApi` 2.7.0 没有暴露 LSP 请求、go-to-definition 或 `editor/context` 菜单。语义版需要宿主先实现 [AIDotNet/Octopus#383](https://github.com/AIDotNet/Octopus/issues/383)，之后本插件只需把 `search()` 换成 `lsp.findReferences`，UI 与跳转逻辑不用改。
- 插件 UI 用声明式 `ui.*` 树；Octopus 的插件 Markdown 不打开链接，所以按钮/列表项都走 `onClick` / `onActivate`。
- 权限均为中低风险，不含网络、进程、文件写入或密钥访问。

## 文件

- `plugin.json`：manifest（命令、面板、菜单、快捷键、权限）。
- `main.js`：全部逻辑（取光标符号、搜索、结果面板、装饰、跳转）。
- `tools/package.mjs`：零依赖的 `.octoplugin` 打包脚本（纯 Node 实现 zip）。
