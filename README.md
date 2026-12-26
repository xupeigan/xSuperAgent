<div align="center">

# xSuperAgent

**简体中文**　|　[English](README.en.md#xsuperagent)

**把清单交给 AI 逐项处理，继续手头的会话。**

[**下载 Windows x64 免安装版**](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/xSuperAgent-0.7.0-windows-x64.zip) · [版本与校验值](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.7.0) · [使用指南](docs/USAGE.md) · [从源码构建](BUILD.md)

</div>

xSuperAgent 是一款 Windows 个人 AI 工作台。左侧保留 DeepSeek Harness 原版会话，右侧的 Super Agent 面板负责拆分任务、批量执行和复核。可以直接写下目标，也可以导入 Excel、CSV 或粘贴清单。

比如，一次导入 **24 个缺陷**，让 AI 逐项整理复现步骤和证据，只把第 5 项和第 9 项交给另一个模型复核。新材料到了，按编号补充即可。处理期间可以继续其他会话，进度自动保存在本机。

| [1. 核对任务与授权](docs/screens/batch.png) | [2. 安排多席讨论](docs/screens/discussion.png) | [3. 汇总并追溯原项](docs/screens/summary.png) |
|:---:|:---:|:---:|
| <a href="docs/screens/batch.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/batch.png" alt="预览 24 个模拟缺陷，核对批次权限" width="270"></a> | <a href="docs/screens/discussion.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/discussion.png" alt="设置主分析、证据核查和验证者，讨论两轮" width="241"></a> | <a href="docs/screens/summary.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/summary.png" alt="从小结回到第 5 项与第 9 项" width="270"></a> |

点击标题或图片可查看原图。截图使用模拟数据，模型名称和回答仅供演示。

## 第一次试用

1. 下载 [Windows 免安装包](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/xSuperAgent-0.7.0-windows-x64.zip)，核对 [SHA-256](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/SHA256SUMS.txt)，完整解压后双击 `SuperAgent.exe`。首次启动需要准备运行文件。
2. 读完欢迎说明，按 `Ctrl + Shift + J` 打开面板。点 **离线演示**，试着暂停、继续和查看进度。演示使用固定内容，无需密钥。
3. 拖入 [examples/sample.xlsx](examples/sample.xlsx)，选择第一张表，预览 24 项缺陷。在筛选框输入“支付”，点 **仅选匹配项**，应选中 5 项。预览和存草稿都无需模型。
4. 要执行自己的任务，在 **模型与设置** 添加获准使用的 OpenAI Chat Completions 或 Anthropic Messages 兼容接口。先测试连接和工具调用。模型请求可能产生费用。

> **Windows 10/11 x64** · .NET Framework 4.8 · Microsoft Edge WebView2 Runtime · Windows PowerShell。无需另装 Node.js 或 Python。界面以中文为主。当前为未签名的公开预览版。请遵守设备准入要求，导入业务资料前阅读[数据边界](SECURITY.md)。

## 按批授权，按编号跟进

可以把这段话填入完成标准，然后核对允许读取或修改的路径、哪些条目可以运行测试。本地测试脚本会以你的用户权限运行，只对可信项目开放。

> 逐项整理复现条件、已知证据和缺少的材料。按问题类型汇总，保留原编号。只分析，先不改代码。

在批次的调整栏里可以直接输入 `优先处理 #5 和 #9` 或 `暂停 #12`。先看系统选中了哪些任务，再确认调整。

| 想做的事 | 工作方式 |
|---|---|
| 同时推进多个会话 | 前台会话和后台任务可并行。后台默认同时处理 2 项，内存紧张时减少新启动的任务。 |
| 跟踪一批工作 | 预览计划、保存草稿，指定前置任务或单独复核。批次状态保存在 SQLite，进度自动写入 Markdown。 |
| 让多个角色讨论 | 可设 2～6 席、1～3 轮，选择独立判断或相互回应，点名追问并导出。三席两轮加一次汇总，每项预计 7 次模型调用。 |
| 阅读长会话 | 先显示近期记录，按需展开。选中回复可加批注，预览后加入草稿，自行决定何时发送。 |
| 额度耗尽后切换模型 | 默认关闭。逐模型指定备用服务。仅在首次输出前明确收到额度耗尽错误时自动切换一次。不会把图片转发给备用模型。 |
| 记录故障 | 按 `Ctrl + Shift + M` 标记时间，约两分钟后查看并导出附近片段。可用 `docs/diagnostics.html` 和 `docs/compare.html` 在本机检查。 |

## 桌面助手

<a href="docs/screens/dock.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/dock.png" alt="桌面悬浮条上的听写、查看与接管按钮" width="500"></a>

打开 **桌面助手**，输入“在第二行输入测试通过”，打开本地练习表。点 **改口**，把指令改成“在第三行输入测试通过”。重新打开练习表，核对标记，选择 **预览填写 → 确认这一步**。第二行应保持空白，第三行显示“测试通过”。整个练习可以离线进行。

- 听写由本机 SenseVoiceSmall 完成，点按才启动录音。启用悬浮条后，`Ctrl + Alt + 空格` 听写，`Ctrl + Alt + J` 查看，`Ctrl + Alt + X` 接管。
- 看图需要支持图像的模型。发送前确认画面范围和接收服务。每次控制一个窗口，逐步确认点击、滚动或填写。部分标准空白输入框支持填写和读回。
- 浏览器、Excel 和自绘控件的可用性取决于目标应用。不要用于敏感提交或不可撤销的操作。接管无法撤销已经发出的动作。

## 更新与开发

退出窗口和托盘，备份旧 EXE 以及整个 `%LOCALAPPDATA%\PersonalHarness`，再替换程序。只复制 EXE 到另一台电脑不会带走个人资料。回退请使用旧程序和配套备份。

长会话压测曾出现一次聊天区域空白。若遇到这种情况，先保存可见草稿，待重要操作结束后重启，核对最近回复和任务状态再决定是否重试。详见[已知限制](CHANGELOG.md)。

- [使用指南](docs/USAGE.md) · 解压后的本地图文教程在 `docs/index.html`
- [模块与升级路径](docs/architecture.md) · [构建、测试和打包](BUILD.md) · [参与开发](CONTRIBUTING.md)
- [报告安全问题](SECURITY.md) · [第三方许可与源码](THIRD_PARTY_NOTICES.md)

xSuperAgent 是独立项目，自研部分采用 [Apache-2.0](LICENSE)。感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[MiniSkydive](https://github.com/MiG-NJU/MiniSkydive) 与 [SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall)。上游项目、模型和其他依赖保留各自的许可。

---

<div align="center">

**简体中文**　|　[English](README.en.md#xsuperagent)

</div>
