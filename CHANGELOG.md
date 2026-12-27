# 版本记录

## 0.8.0 · 2026-12-27

[发布页](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.8.0) · [使用指南](docs/USAGE.md) · [第三方授权与源码](THIRD_PARTY_NOTICES.md)

- 主窗口沿用 DeepSeek Harness 会话，左栏增加桌面助手和 Super Agent。移除额外的顶部工作栏和常驻右栏。模型、性能和诊断并入原版设置。
- 点 ＋ 新建主会话，直接说目标，按需读取工作区材料和委派。只有箭头展开子会话。执行记录只读，带编号回主会话会追加到现有草稿。
- 主会话支持文件搜索和文本读取，工作区与授权任务可只读提取 XLSX、DOCX 和 PPTX 正文。表格也可选择逐行转成独立任务。
- 桌面助手使用按需悬浮条。支持本机语音、键盘输入、改口、位置指引、逐步确认和随时接管。旧练习窗口仅用于隔离测试。
- 旧委派与新主会话按需关联。更新前请退出程序并备份完整用户目录。文档解析只覆盖正文和存储值。真实网关、麦克风、快捷键冲突与目标应用兼容性需在实际环境验证。

## 0.7.0 · 2026-12-26 · 首个公开预览版

[发布页](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.7.0) · [图文教程入口](docs/USAGE.md) · [第三方授权与源码](THIRD_PARTY_NOTICES.md)

- Windows x64 独立窗口，原版 DeepSeek Harness 会话与 Super Agent 侧栏共存。
- 支持多会话、Excel / CSV / 粘贴导入、按批次授权、指定编号复核与 Markdown 进度。
- 支持多席讨论、点名追问、模型额度切换、引用批注、本机诊断和隐私检查。
- 接入 MiniSkydive 部分组件，新增本机听写、改口、选窗预览、框选、逐步确认、读回及接管。
- 公开构建从 28 个固定输入和 pnpm 锁文件准备依赖，可用完整缓存离线重建。Windows 包排除了其他平台的 PortAudio、ASIO、已关闭的上游 UI-CUA 原生程序以及未使用的 LibreOffice 引擎。
- Windows 发行包主程序仍名为 `SuperAgent.exe`，使用先前的个人目录。若从早期个人构建更新，即使版本号相同，替换前也应完整备份。

### 已知限制

1. 96 轮长会话压力测试有一次在第 91 轮出现上游界面 `SlotAssemblyError`，聊天区域空白，最新回复未显示。该次 91 轮已落盘，重启后 3 次打开及继续追问均成功。独立重测 96 轮通过，尚未确认根因。若出现空白，请先检查其他在途工作和任务状态，保存可见草稿，等重要操作结束后退出窗口和托盘再启动。先查看最近回复及实际操作结果，不要直接重复提交。可用 `Ctrl + Shift + M` 标记并在本机检查脱敏摘要。
2. 窗口填写限于部分标准空白输入框。识别位置可能出错，成功发送窗口消息无法证明业务系统已保存。当前没有无人值守的连续桌面操作。
3. 程序未签名，依赖 WebView2、Windows PowerShell 和可用的子进程权限。诊断结果与资源占用因机器而异。测试使用合成样本、本地模拟模型和 Windows 测试窗口，真实模型、麦克风、目标软件和终端策略需在实际环境中验证。
4. 讨论席位可以共用模型。此时观点并不独立。长会话按需展示并收起部分历史，深度阅读仍可能占用较多内存。

### English notes

Version 0.8.0 adds an integrated supervisor chat, read-only evidence views, scoped document reading, embedded settings and a floating desktop assistant. Version 0.7.0 used the earlier side panel.

In the first Windows x64 preview (0.7.0), one synthetic long-chat run showed a blank pane on turn 91. The saved conversation reopened three times and accepted a follow-up. A new 96-turn run passed. The cause is unresolved. Check saved replies and task state before resubmitting. This build is unsigned. The desktop helper is supervised and has limited text-field support.
