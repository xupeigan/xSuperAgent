# 在 Windows 上构建 xSuperAgent

**简体中文**　|　[English](https://github.com/xupeigan/xSuperAgent/blob/main/DEVELOPMENT.en.md)

从[项目源码](https://github.com/xupeigan/xSuperAgent)即可构建完整的免安装 EXE，无需旧版程序、个人试用包、模型密钥或 Microsoft Office。以下步骤适用于 Windows 10/11 x64，程序界面以中文为主。

## 准备开发环境

- 使用 Windows x64、PowerShell 7、Git、64 位 Python 3.11 或更高版本。开发验证使用 3.13.18。需要 .NET Framework 4.8 自带的 Framework64 C# 编译器，运行和验收窗口需要 Microsoft Edge WebView2 Runtime 与 Windows PowerShell。网页联调另用标准位置的 64 位 Chrome。
- 选一个短的工作目录，工程、依赖缓存、每次新建的构建目录彼此分开。需要数 GB 空间，完整回归还会保留多个临时用户目录。
- 在可信电脑获取依赖。先检查 [下载清单](tools/inputs.lock.json) 和 [Node 依赖锁](pnpm-lock.yaml)。首次下载访问 GitHub、Node.js、Astral、NuGet、PyPI 文件服务以及 npm。脚本使用固定摘要，并通过 pnpm 锁文件安装依赖，禁用依赖安装脚本。支持本地缓存。
- 建议在源码外准备依赖。不要直接把 `node_modules` 放在仓库根目录，它会影响测试时的模块解析。避免对依赖做换行转换。

## 从源码生成程序

在 PowerShell 里进入克隆后的仓库。以下示例以 `D:\xsa` 为工作区，按实际可写路径调整。默认构建主分支。要复现本次发布，请克隆 `v0.8.0` 标签。构建目录应当尚不存在。`activate.ps1` 只设置本次 PowerShell 会话的变量。不要在系统禁止运行脚本时绕过执行策略。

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

首次准备包含 28 个锁定输入、Node.js 24.22.3、pnpm 10.33.2、WebView2 SDK 1.0.4443.33、Playwright Core、CPython 3.12.16、19 个 wheel 和带语音模型的 MiniSkydive 发行归档。打包只接收清单里的 1,545 个桌面资源，分别复核原始文件和两份压缩资源。构建机的 zlib 不同时会使用已校验的 CPython 进行压缩。加 `--pinned-compressor` 可强制测试这条路径。

在受信任的已联网机器准备过后，可以复制完整缓存，再用新目录验证离线准备。缓存包含 pnpm 的 store。该命令禁止下载缺失输入。

```powershell
python -I -B tools/prepare.py --home 'D:\xsa\offline-080' --cache $cacheDir --offline
```

遇到输入摘要不一致时，请核查原始下载和版本。断线时可复用已完成的缓存文件，选择新的构建目录重试。校验不匹配的缓存文件需另行审核，或使用新的缓存目录。不要通过修改摘要来让失败的构建继续。

## 测试

运行 `tools/activate.ps1` 后再执行。测试使用本地模拟模型、临时用户目录与合成材料，测试结果放在 `$env:WB_DEV_HOME` 下。原生窗口测试可能需要交互式桌面。完整套件包括本地回环端口、临时 Git 项目、真实 WebView2 窗口、表格导入、长会话、桌面练习、恢复和权限检查。

```powershell
# 10 quick local checks
& $env:WB_NODE tools/smoke.mjs

# Base tests after building the native components
python -B test/suite.py

# Full desktop and browser checks
python -B test/suite.py --web --project --history 96 --sample .\examples\sample.xlsx --portable (Join-Path $stage 'SuperAgent.exe')
& $env:WB_NODE test/guides.mjs .\docs
```

语音识别样本单独准备。默认测试不读取真实麦克风。没有合成音频时依赖音频的子步骤会跳过。若 Windows 已装中文 SAPI 的 Huihui 语音，可在 PowerShell 7 运行 `.\tools\synthetic-speech.ps1 -OutputDirectory D:\xsa\speech`，再在开发终端设置 `$env:WB_PCM = 'D:\xsa\speech'`。合成音频仅用于本机测试，勿提交音频和日志。`examples/支付样例项目` 故意保留练习缺陷，其中的测试独立于产品回归。

新增的 `documents` 和 `session-tree` 覆盖资料读取与会话迁移。`unified-ui` 覆盖原版主会话查阅材料、委派、草稿和设置。`sky-ui` 检查悬浮条的授权与改口。`portable` 使用单独的合成测试目录运行实际 EXE。

## 升级依赖

1. 保留原始仓库和个人库。用独立目录安装候选版本的依赖。三项直接引入的 `@deepseek-ai` 包版本应一致。
2. `& $env:WB_NODE test/upstream.mjs D:\xsa\candidate --compare` 只静态核对接口。先审查候选依赖，再用 `python -B test/upgrade.py --help` 查看运行测试及打包参数。`test/transfer.py` 在合成会话上验证跨版本接续。
3. 只升级桌面模块时，在测试目录重新生成下载清单和资源索引。复核源码、授权、每个二进制来源和许可，分别更新打包、验收与运行时的摘要。参阅 [模块说明](docs/architecture.md)。
4. 重新运行上述测试。发布必须使用新目录，不要把测试生成的用户配置打入程序。`release.json` 记录该次 EXE 的摘要。构建时间、编译器及归档元数据会变化，独立构建的 EXE 不要求摘要相同。

## 制作发布包

未发布的本地版本使用 `python -I -B tools/bundle.py $stage D:\xsa\trial-output --local`。输出目录应是尚未占用的新路径。此选项让离线架构页显示源码文件名，避免指向尚未发布的版本。

在完整 Git 克隆中，从已验证的 `$stage` 创建 ZIP。先检查 `git status`，已跟踪的指南、示例和许可会进入 ZIP。不要更改已有版本的发布附件。需要补充分发源码时，按 [源码归档清单](tools/source-archives.json) 从原始链接下载并按 `file` 命名，作为 `--sources` 参数指向的目录。脚本会核对长度和 SHA-256。有关其他依赖的源码和再分发条件见 [第三方说明](THIRD_PARTY_NOTICES.md)。

```powershell
python -I -B tools/bundle.py $stage D:\xsa\release-080 --sources D:\xsa\third-party
```

只在本机试用时可省略 `--sources`。不要将私有配置、系统日志、密钥、真实项目材料或开发依赖目录发布到仓库。
