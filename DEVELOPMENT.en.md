# Build xSuperAgent on Windows

[简体中文](BUILD.md)　|　**English**

[Prerequisites](#prerequisites) · [Build](#build-the-portable-executable) · [Tests](#run-the-tests) · [Architecture](#architecture-and-upgrades) · [Packaging](#package-a-release)

A fresh source checkout can produce the portable EXE. You do not need a previous release, a private development bundle, a model credential or Microsoft Office. The application UI is primarily in Chinese. For a walkthrough with translated control names, see the [English user guide](docs/USAGE.en.md).

## Prerequisites

- Windows 10/11 x64, Git, PowerShell 7 and 64-bit Python 3.11 or newer. The public build was tested with Python 3.13.18.
- The Framework64 C# compiler included with .NET Framework 4.8. The desktop host requires the Microsoft Edge WebView2 Runtime and Windows PowerShell. Browser tests also use 64-bit Chrome in its standard install location.
- Short, separate paths for your checkout, dependency cache and build directory. Reserve several GB, plus space for temporary user profiles during the full suite.
- On an approved machine, review the [download manifest](tools/inputs.lock.json) and [pnpm lockfile](pnpm-lock.yaml). Preparation fetches pinned inputs from the upstream services, checks their digests and installs the locked Node dependencies with dependency install scripts disabled.

Keep the build directory and dependency cache outside the checkout. A local `node_modules` directory in the checkout can interfere with module resolution during tests. Preserve exact file bytes for the pinned inputs.

## Build the portable executable

Run the following in PowerShell 7. Adjust the sample paths to a writable location and choose a build directory that does not exist yet. The activation script sets variables in the current PowerShell session. Follow your organization's script execution policy.

```powershell
git clone https://github.com/xupeigan/xSuperAgent.git
Set-Location xSuperAgent
$buildDir = 'D:\xsa\build-080'
$cacheDir = 'D:\xsa\cache'
python -I -B tools/prepare.py --home $buildDir --cache $cacheDir
if ($LASTEXITCODE) { throw 'Dependency preparation failed' }
. .\tools\activate.ps1 -BuildDir $buildDir
& $env:WB_NODE tools/smoke.mjs
if ($LASTEXITCODE) { throw 'Smoke tests failed' }
python -I -B build.py
if ($LASTEXITCODE) { throw 'Build failed' }
$stage = (Get-Content -LiteralPath (Join-Path $buildDir 'stage-0.8.0.txt') -Raw -Encoding utf8).Trim()
python -I -B test/release.py $stage
if ($LASTEXITCODE) { throw 'Verification failed' }
Get-Item -LiteralPath (Join-Path $stage 'SuperAgent.exe')
```

To build this exact release, clone the `v0.8.0` tag before preparing dependencies. This release uses 28 locked inputs, including Node.js 24.22.3, pnpm 10.33.2, WebView2 SDK 1.0.4443.33, Playwright Core, CPython 3.12.16, 19 wheels and the MiniSkydive Windows archive. The desktop resource index covers 1,545 entries and two compressed packs. The preparation tool can use the verified CPython compressor when the local zlib differs. Use `--pinned-compressor` to exercise that path explicitly.

### Offline preparation

After a successful online run, copy the complete cache, including the pnpm store. Use a fresh build directory. The following command refuses to fetch missing inputs.

```powershell
python -I -B tools/prepare.py --home 'D:\xsa\offline-080' --cache $cacheDir --offline
```

A failed download can leave completed inputs in the cache. Retry with a new build directory. If a digest differs, inspect the upstream file and pinned version or use a separately verified cache. Keep the expected digests intact.

## Run the tests

Activate the build environment first. The full suite uses a loopback model, synthetic fixtures, a temporary Git project, Chrome, WebView2 and the packaged executable. Some tests need an interactive Windows desktop. Outputs stay under `$env:WB_DEV_HOME`.

```powershell
# Ten quick local checks
& $env:WB_NODE tools/smoke.mjs

# Base suite after compiling the native components
python -B test/suite.py

# Browser and desktop coverage, including a long conversation and restart
python -B test/suite.py --web --project --history 96 --sample .\examples\sample.xlsx --portable (Join-Path $stage 'SuperAgent.exe')
& $env:WB_NODE test/guides.mjs .\docs
```

Voice checks use synthetic audio. The default suite does not read a live microphone. Audio-dependent steps can be skipped if no fixture is supplied. With the Windows Chinese SAPI Huihui voice installed, generate local samples in PowerShell 7 and set the variable before running the suite.

```powershell
.\tools\synthetic-speech.ps1 -OutputDirectory D:\xsa\speech
$env:WB_PCM = 'D:\xsa\speech'
```

Do not commit recordings, profiles or logs. The payment exercise in `examples/支付样例项目` contains intentional defects for practice. Its tests are separate from the product suite.

## Architecture and upgrades

[简体中文](docs/architecture.md)　|　**English**

DeepSeek Harness provides the original chat, history and extensions. xSuperAgent contributes a supervisor chat, an expandable evidence tree, approval dialogs, progress files, diagnostics and the floating desktop assistant. Windows retains the previous profile directory. The supervisor preset uses the upstream read and search tools plus a local, read-only Office reader. A batch receives only the project grants confirmed for it.

```mermaid
flowchart LR
    subgraph Windows["Windows · WebView2"]
        Chat["Original chat"]
        Panel["Authorization and settings"]
        Dock["Optional toolbar"]
    end
    Chat <--> DSH["adapters/deepseek"]
    DSH <--> Engine["DeepSeek Harness"]
    DSH <--> Workspace["core/workspace.mjs"]
    Panel <--> Workspace
    Workspace <--> Tree["Session links"]
    DSH --> Materials["Workspace documents"]
    Runner --> Materials
    Workspace <--> Runner["Scheduling, reviews, permissions and recovery"]
    Runner <--> Store["SQLite and Markdown progress"]
    Engine <--> Relay["Local model routing"]
    Runner <--> Relay
    Relay <--> Provider["Approved model endpoint"]
    Dock <--> Desk["core/desktop.mjs"]
    Panel <--> Desk
    Desk --> Mini["adapters/miniskydive"]
    Mini --> Speech["Local dictation"]
    Mini --> Window["Selected window"]
    Desk -->|"After image approval"| Vision["Selected vision endpoint"]
```

| Change | Start here | Relevant checks |
|---|---|---|
| Import, column mapping and filtering | [imports](core/imports.mjs), [intake](web/intake.js) | `guardrails`, `sample-ui` |
| Scheduling, review, pause and recovery | [runner](core/runner.mjs), [store](core/store.mjs) | `fair`, `crash`, `checkpoints` |
| Discussion and follow-ups | [discussion](core/discussion.mjs), [follow-ups](core/followups.mjs) | `adapter`, `room-ui` |
| File and test permissions | [tools](core/tools.mjs), [authorization](web/authorize.js) | `guardrails`, `project-ui` |
| Chat handoff, quotes and rendering | [DeepSeek adapter](adapters/deepseek) | `upstream`, `dsh-ui`, `perf`, `reopen` |
| Quota fallback and diagnostics | [quota](core/quota.mjs), [health](core/health.mjs) | `quota`, `health`, `protocol-ui` |
| Dictation, previews and actions | [desktop](core/desktop.mjs), [MiniSkydive adapter](adapters/miniskydive) | `mini-worker`, `mini-hub`, `mini-practice`, `mini-ui` |
| Startup, resources and the process tree | [native host](native) | [release checks](test/release.py), [portable tests](test/portable.mjs) |

### Contracts to preserve

- **Routing.** Chat, batches and discussion share the configured routing rules. Explicitly authorized quota fallback is limited to one switch before the first output. Images never follow this route.
- **Desktop control.** Chat tools can prepare a draft or query their session. A separate capability grants the floating bar access to the current desktop task. Each round allows up to five individually confirmed steps. Corrections, timeouts, locking, takeover and scene changes invalidate prior approvals. Verify effects in the target application.
- **Concurrent work.** Under pressure, reduce new background starts while allowing running calls to finish. Long conversations can skip off-screen layout and collapse persisted older ranges after a period of inactivity at the latest message. Keep the range while users type, select text or read earlier messages and while a reply is in progress.
- **Storage.** Personal data lives in `%LOCALAPPDATA%\PersonalHarness`. The program cache lives in `%LOCALAPPDATA%\SuperAgentRuntime`. Use temporary profiles for upgrade trials. Back up the entire personal directory before a real update. Automatic backups only cover part of it.

### Test an upstream update

1. Review [the contract](core/contract.mjs) and [runtime assembly](core/runtime.mjs). The [adapter test](test/adapter.mjs) blocks direct DeepSeek runtime imports in the domain layer and exercises a substitute engine. The adapter itself still depends on upstream UI, plugin and session interfaces.
2. Prepare the candidate in a separate directory. Keep the three direct `@deepseek-ai` package versions aligned. Run `& $env:WB_NODE test/upstream.mjs D:\xsa\candidate --compare` for a static comparison. Review the candidate before executing its code.
3. Inspect `python -B test/upgrade.py --help` for runtime and packaging options. [Transfer tests](test/transfer.py) use synthetic sessions to check continuity across versions.
4. Upgrade the chat engine and desktop components independently. When changing desktop resources, regenerate the download manifest and pack index in a test environment. Verify sources, redistribution terms and digests for packaging and runtime checks.
5. Rerun the relevant UI, recovery and packaged tests. Use a fresh build directory for a release.

## Package a release

In a full Git checkout, check `git status` and verify the staged executable. Tracked guides, examples and licenses enter the distribution. Obtain the exact [source archives](tools/source-archives.json) from the listed upstream URLs and place them in a separate directory using the listed filenames. The bundler checks sizes and SHA-256 digests.

```powershell
python -I -B tools/bundle.py $stage D:\xsa\release-080 --sources D:\xsa\third-party
```

For a local trial you can omit `--sources`. For redistribution review the [third-party notices and source obligations](THIRD_PARTY_NOTICES.md). Never package private configurations, credentials, customer data or test profiles. Use a new tag for subsequent releases. `release.json` records the hash of a particular build. Compiler, timestamp and archive metadata can change between independent builds.

[English overview](README.en.md#xsuperagent) · [Contributing](CONTRIBUTING.md#english) · [Report a security issue](SECURITY.md#reporting-a-vulnerability)
