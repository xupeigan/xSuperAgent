<div align="center">

# xSuperAgent

**简体中文**　|　[English](README.en.md#xsuperagent)

**直接说目标，在同一条会话里查资料、委派和跟进。**

[使用指南](docs/USAGE.md) · [从源码构建](BUILD.md) · [下载 Windows x64 免安装版](https://github.com/xupeigan/xSuperAgent/releases/download/v0.8.0/xSuperAgent-0.8.0-windows-x64.zip) · [版本与校验值](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.8.0)

</div>

xSuperAgent 是运行在 Windows 上的个人 AI 助手。它在 DeepSeek Harness 原版会话里增加了 Super Agent 主会话、可展开的执行记录和按需唤起的桌面助手。可以先聊一个问题，查证后再决定是否委派。后台工作进行时，其他会话可以继续使用。

**0.8.0** 将委派入口移到左侧。升级后，点 **Super Agent** 旁的 **＋** 开始主会话。

![主会话、批次进度和未发送的草稿](docs/screens/batch.png)

## 从一句话开始

点左侧 **Super Agent → ＋**，直接用熟悉的输入框交流。

> 对照发布说明、需求文档和测试记录，列出这次上线最需要关注的风险。引用证据，先和我讨论。

可以用 `@` 引用工作区里的文件。主会话能查找文件、搜索文本、读取代码和日志，也能读取本地 XLSX、DOCX、PPTX 的正文。需要他人视角时，选中回答片段发起 **多 AI 讨论**。

> 把最重要的两项分开复核。第一项检查实际代码，第二项核对文档依据。暂时不修改项目。最后告诉我还缺什么材料。

核对本次委派的目标、路径和操作范围，确认后由后台执行。点主会话名称只打开对话，点左侧箭头才展开执行记录。子会话只读。点 **带 #9 回主会话** 把编号追加到现有草稿，核对后自行发送。

| 只打开需要的记录 | 查看证据，回到主会话 |
|:--:|:--:|
| [![展开会话](docs/screens/columns.png)](docs/screens/columns.png) | [![第九项执行记录](docs/screens/result.png)](docs/screens/result.png) |

## 第一次试用

1. 在 Windows x64 上完整解压，双击 `SuperAgent.exe`。需要 .NET Framework 4.8、WebView2 和 Windows PowerShell。程序未签名，请核对来源和 SHA-256，并遵守设备管理要求。
2. 在 **更多 → 设置 → 模型** 接入获准使用的模型，支持 OpenAI Chat Completions 和 Anthropic Messages。可先通过 **设置 → 会话与性能 → 运行离线演示** 查看模拟流程。
3. 工作目标可以直接来自对话。只有想把每行当成独立任务时，才需要 **委派工作 → 导入清单** 或粘贴。可用 [示例工作簿](examples/sample.xlsx) 试一批缺陷或需求。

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

点击左侧 **桌面助手**，或在其他应用中按 `Ctrl + Alt + J`。在悬浮条中输入指令，或点麦克风说一句。蓝点支持单击换位和拖动。

![桌面助手悬浮条](docs/screens/dock.png)

- 悬浮条开启时，`Ctrl + Alt + 空格` 本机听写，`Ctrl + Alt + X` 停止并接管。试试“帮我找第 9 项”，再改口“换到第 5 项”。
- 需要看屏幕时先选窗口、框选区域和确认接收模型。每次发图、点击和填写都需单独确认。带回草稿或转交时只带文字。
- 本机填写支持部分标准空输入框。Excel、浏览器等可能需要手动粘贴。请核对实际效果，避免付款、删除、提交和密码操作。

## 更新与开发

退出窗口和托盘，备份旧 EXE 以及整个 `%LOCALAPPDATA%\PersonalHarness`，再替换程序。只复制 EXE 到另一台电脑不会带走个人资料。回退请使用旧程序和配套备份。

旧版长会话压测曾出现一次聊天区域空白。若遇到这种情况，先保存可见草稿，待重要操作结束后重启，核对最近回复和任务状态再决定是否重试。详见[已知限制](CHANGELOG.md)。

- [使用指南](docs/USAGE.md) · 解压后的本地图文教程在 `docs/index.html`
- [模块与升级路径](docs/architecture.md) · [构建、测试和打包](BUILD.md) · [参与开发](CONTRIBUTING.md)
- [报告安全问题](SECURITY.md) · [第三方许可与源码](THIRD_PARTY_NOTICES.md)

xSuperAgent 是独立项目，自研部分采用 [Apache-2.0](LICENSE)。感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[MiniSkydive](https://github.com/MiG-NJU/MiniSkydive) 与 [SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall)。上游项目、模型和其他依赖保留各自的许可。

---

<div align="center">

**简体中文**　|　[English](README.en.md#xsuperagent)

</div>
