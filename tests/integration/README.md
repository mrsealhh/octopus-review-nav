# 真实宿主验证

`ReviewNavIntegrationTests.cs` 用 Octopus 自带的 `Octopus.Plugins.Jaunt.Tests/Harness` 做端到端验证：真实 `PluginManifestReader` 校验 manifest、真实 `PluginInstaller` 暂存 `.octoplugin`、真实 Jaunt 引擎激活 `main.js`，并检查三个命令已注册且可执行。它不是 Node mock。

## 运行方式

把该文件临时复制到 Octopus 仓库的 `tests/Octopus.Plugins.Jaunt.Tests/`，然后：

```bash
cd /home/octo/workspace/git/Octopus
dotnet test tests/Octopus.Plugins.Jaunt.Tests \
  --filter 'FullyQualifiedName~ReviewNavIntegrationTests' \
  -m:1 -nr:false -p:BuildInParallel=false -p:UseSharedCompilation=false
```

文件里的 `repo` 常量指向本地插件目录；换机器时改成实际路径。

验证结果（2026-12-15）：1 passed，0 failed。证明此插件可被 Octopus 真实宿主安装、激活并注册命令。搜索/面板/跳转的完整逻辑另由 `tests/plugin.test.mjs`（mock SDK）覆盖；真实 GUI 中的权限授予与点击交互仍需本地手动确认。
