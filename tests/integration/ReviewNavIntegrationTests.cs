using Octopus.Core.Plugins;
using Octopus.Plugins.Manifests;
using Octopus.Plugins.Packages;
using Octopus.Plugins.Runtime;
using Xunit;

namespace Octopus.Plugins.Jaunt.Tests;

/// <summary>Temporary end-to-end verification of the standalone review-nav plugin against the real host.</summary>
public sealed class ReviewNavIntegrationTests
{
    private sealed class FakeUi : IPluginApiModule
    {
        public void Register(PluginApiRouter router)
        {
            router.Request("panels.open", (_, _) => Task.FromResult(PluginReply.Empty));
            router.Request("fs.searchText", (_, _) => Task.FromResult(PluginReply.Empty));
            router.Notify("textEditor.decorationType.create", _ => { });
            router.Notify("textEditor.decorations.set", _ => { });
            router.Notify("notifications.show", _ => { });
            router.Sync("textEditor.active", _ => "null");
            router.Sync("projects.current", _ => "null");
        }
    }

    [Fact]
    public async Task ReviewNav_manifest_stages_and_activates_with_all_commands()
    {
        const string id = "mrsealhh.review-nav";
        const string repo = "/home/octo/workspace/git/octopus-review-nav";
        var ct = TestContext.Current.CancellationToken;

        await using var h = new Harness();
        h.ExtraModules.Add(new FakeUi());

        var read = PluginManifestReader.ReadPackage(repo, PluginSource.File, requireDirectoryName: false);
        Assert.True(read.IsValid, string.Join("\n", read.Issues));

        var hostInfo = PluginHostInfo.Current(new SemanticVersion(1, 0, 0));
        Assert.Null(PluginCompatibility.Check(read.Manifest!, hostInfo));

        var package = Path.Combine(repo, "mrsealhh.review-nav-1.0.0.octoplugin");
        var staged = new PluginInstaller(h.Paths, hostInfo).Stage(package);
        Assert.True(staged.CanInstall, staged.IncompatibilityReason ?? string.Join("\n", staged.Result.Issues));

        var builtin = Path.Combine(h.BuiltinRoot, id);
        Directory.CreateDirectory(builtin);
        foreach (var name in new[] { "plugin.json", "main.js", "README.md" })
        {
            var source = Path.Combine(staged.Root, name);
            if (File.Exists(source)) File.Copy(source, Path.Combine(builtin, name), overwrite: true);
        }

        var manager = await h.StartAsync();
        await Harness.WaitUntil(
            () => manager.Find(id)?.State == PluginHostState.Running,
            describe: () => manager.Find(id)?.LastError ?? "not running");

        var plugin = manager.Find(id)!;
        Assert.Contains($"{id}.findReferences", plugin.Commands);
        Assert.Contains($"{id}.quickJump", plugin.Commands);
        Assert.Contains($"{id}.clear", plugin.Commands);

        await manager.ExecuteCommandAsync($"{id}.clear", cancellationToken: ct);
        Assert.Equal(PluginHostState.Running, plugin.State);
    }
}
