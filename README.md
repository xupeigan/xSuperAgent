# xSuperAgent

[English](README.en.md) · [下载 Windows x64 免安装版](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/xSuperAgent-0.7.0-windows-x64.zip) · [版本与校验值](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.7.0) · [使用指南](docs/USAGE.md) · [从源码构建](BUILD.md)

**把一份工作清单交给 AI，同时继续自己的会话。** xSuperAgent 是 Windows 上的个人 AI 工作台。左侧保留 DeepSeek Harness 的会话，右侧用 Super Agent 管理批量委派、补充信息、复核和桌面操作。

比如手上有 24 个缺陷，可以一次导入，先让模型逐条整理证据，再挑出两项交给不同角色交叉检查。中途收到补充材料时，直接指定编号继续。每项进度会保存在本机。

| ① 核对任务与授权 | ② 安排多席讨论 | ③ 汇总并追溯原项 |
|:---:|:---:|:---:|
| <img src="docs/screens/batch.png" alt="预览 24 项模拟任务和编号映射" width="285"> | <img src="docs/screens/discussion.png" alt="安排三席角色和讨论轮次" width="266"> | <img src="docs/screens/summary.png" alt="检查批次小结，打开第 5 和第 9 项" width="285"> |

上图来自合成样例。模型标签和回答用于演示，实际效果取决于你接入的服务。

## 两分钟试用

1. 从 [Releases](https://github.com/xupeigan/xSuperAgent/releases) 下载 **`xSuperAgent-0.7.0-windows-x64.zip`**。核对 SHA-256，完整解压，双击 `SuperAgent.exe`。首次启动需要释放本机运行文件。程序未签名。
2. 读完上游欢迎说明后，按 `Ctrl + Shift + J` 打开面板。点击 **离线演示**，先体验暂停、恢复和查看进度。演示使用固定内容，无需密钥。
3. 拖入 [examples/sample.xlsx](examples/sample.xlsx)，选择第一张表，预览 24 项缺陷。在筛选框输入“支付”，点 **仅选匹配项**，应选中 5 项。只预览和保存草稿也无需模型。
4. 要实际执行，请到 **模型与设置** 添加获准使用的接口。支持 OpenAI Chat Completions 和 Anthropic Messages 兼容网关。先测试连接和工具调用。模型请求可能产生费用。

> Windows x64 · .NET Framework 4.8 · Microsoft Edge WebView2 Runtime · Windows PowerShell。无需另装 Node.js 或 Python。界面主要使用中文。使用前请核对软件来源和设备准入要求。导入业务资料前先阅读 [数据边界](SECURITY.md)。

## 一次交办，按编号继续

以下是可以放在完成标准、批次追问或调整栏里的示例。确认批次前，检查每项的材料、允许读取或修改的范围和是否允许执行测试。

```text
逐条整理复现条件、已知证据和缺少的材料。按问题类型汇总，保留原编号。只分析，先不改代码。
优先处理 #5 和 #9
暂停 #12
```

| 需求 | 工作方式 |
|---|---|
| 并行处理 | 多个原版会话和后台任务可同时进行。后台默认并发 2，系统内存紧张时减少新任务。 |
| 批量委派 | 支持 Excel、CSV、粘贴、草稿与计划预览。批次记录保存在 SQLite，并生成 Markdown 进度。 |
| 多模型讨论 | 2～6 席，1～3 轮，可分角色回应、独立作答、点名追问和导出。三席两轮加一次汇总，每项预计 7 次模型调用。 |
| 会话阅读 | 长记录先显示近期内容，按需展开。选中回复可以批注，预览后加入草稿，由你决定何时发送。 |
| 额度切换 | 默认关闭。逐模型指定备用服务，仅在首个输出前明确收到额度耗尽错误时自动切换一次。图片不会转发至备用模型。 |
| 故障定位 | `Ctrl + Shift + M` 标记时间，约两分钟后查看并导出附近片段。解压后可打开 `docs/diagnostics.html` 或 `docs/compare.html` 离线查看。 |

## 桌面助手

<img src="docs/screens/dock.png" alt="可选桌面悬浮条，包含听写、查看与接管" width="520">

从面板打开 **桌面助手**，输入“在第二行输入测试通过”，打开本地练习表。点 **改口**，把指令改成“在第三行输入测试通过”，重新打开练习表，核对标记，选择 **预览填写 → 确认这一步**。第二行保持空白，第三行显示“测试通过”。整个练习可以离线进行。

- 听写由本机 SenseVoiceSmall 完成，点按才启动录音。启用悬浮条后，`Ctrl + Alt + 空格` 听写，`Ctrl + Alt + J` 查看，`Ctrl + Alt + X` 接管。
- 看图需要支持图像的模型。图片发送前确认范围和目标服务。桌面任务只允许单个目标，动作逐步确认。支持一次点击、单次滚动，以及部分标准空白输入框的填写和读回。
- 浏览器、Excel 和自绘控件的可用性取决于目标应用。不要用于敏感提交或不可撤销操作。接管无法撤销已经发出的动作。

## 更新与开发

退出主窗口和托盘，备份旧 EXE 以及整个 `%LOCALAPPDATA%\PersonalHarness`，再替换程序。将 EXE 复制到其他电脑不会带走个人资料。回退请配合旧版和对应备份。

- [详细使用说明](docs/USAGE.md) · 解压后的完整图文指南在 `docs/index.html`
- [模块与适配路径](docs/architecture.md) · [构建、测试和打包](BUILD.md) · [已知限制](CHANGELOG.md)
- [参与开发](CONTRIBUTING.md) · [报告安全问题](SECURITY.md) · [第三方许可与源码](THIRD_PARTY_NOTICES.md)

xSuperAgent 是独立项目。自研部分使用 [Apache-2.0](LICENSE)。感谢 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[MiniSkydive](https://github.com/MiG-NJU/MiniSkydive) 与 [SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall)。上游项目、模型和其他依赖分别保留自己的许可。
