# 模块与升级路径

**简体中文**　|　[English](https://github.com/xupeigan/xSuperAgent/blob/main/DEVELOPMENT.en.md#architecture-and-upgrades)

在原版 DeepSeek Harness 会话中加载可替换的客户端扩展。左侧导航树、主会话进度和只读记录由接入层提供。委派、设置和诊断通过独立的本地页面按需显示。切换主会话不需要重建运行中的任务或加载所有子会话。Windows 保留原来的用户数据目录。

```mermaid
flowchart LR
    subgraph Windows["Windows 窗口 · WebView2"]
        Chat["原版会话 · 主会话和执行记录"]
        Panel["授权对话框和设置内容"]
        Dock["按需唤起的桌面悬浮条"]
    end
    Chat <--> DSH["adapters/deepseek"]
    DSH <--> Engine["DeepSeek Harness"]
    DSH <--> Workspace["core/workspace.mjs"]
    Panel <--> Workspace
    Workspace <--> Tree["core/sessions.mjs · 主会话与批次关联"]
    DSH --> Materials["core/documents.mjs · 本机文件正文"]
    Runner --> Materials
    Workspace <--> Runner["批次、讨论、授权和恢复"]
    Runner <--> Store["SQLite 与 Markdown 进度"]
    Engine <--> Relay["本机模型路由"]
    Runner <--> Relay
    Relay <--> Provider["获准的模型服务"]
    Dock <--> Desk["core/desktop.mjs"]
    Workspace <--> Desk
    Desk --> Mini["adapters/miniskydive"]
    Mini --> Speech["本地听写"]
    Mini --> Window["选定的窗口"]
    Desk -->|"仅确认后发图"| Vision["明确选择的视觉接口"]
```

## 文件导航

| 想修改的行为 | 建议先读 | 推荐验证 |
|---|---|---|
| 主会话、任务关系与只读执行记录 | [core/sessions.mjs](../core/sessions.mjs)、[adapters/deepseek/client.js](../adapters/deepseek/client.js) | `session-tree`、`unified-ui` |
| 主会话工作区与材料读取 | [adapters/deepseek/host.mjs](../adapters/deepseek/host.mjs)、[adapters/deepseek/documents.mjs](../adapters/deepseek/documents.mjs)、[core/documents.mjs](../core/documents.mjs) | `documents`、`unified-ui`、`portable` |
| 原版设置与授权界面 | [native/Integration.cs](../native/Integration.cs)、[web/integration.js](../web/integration.js) | `unified-ui`、`portable` |
| 悬浮条、快捷键和接管 | [native/DesktopHost.cs](../native/DesktopHost.cs)、[native/DesktopDock.cs](../native/DesktopDock.cs)、[web/sky.js](../web/sky.js) | `sky-ui`、`mini-ui`、`portable` |
| 导入、列映射和筛选 | [core/imports.mjs](../core/imports.mjs) 与 [web/intake.js](../web/intake.js) | `guardrails`、`sample-ui` |
| 任务调度、复核、暂停与恢复 | [core/runner.mjs](../core/runner.mjs)、[core/store.mjs](../core/store.mjs) | `fair`、`crash`、`checkpoints` |
| 多席讨论与后续追问 | [core/discussion.mjs](../core/discussion.mjs)、[core/followups.mjs](../core/followups.mjs) | `adapter`、`room-ui` |
| 项目读写和测试权限 | [core/tools.mjs](../core/tools.mjs)、[web/authorize.js](../web/authorize.js) | `guardrails`、`project-ui` |
| 会话互通、引用与屏外渲染 | [adapters/deepseek](../adapters/deepseek) | `upstream`、`dsh-ui`、`perf`、`reopen` |
| 额度切换、模型目标和诊断 | [core/quota.mjs](../core/quota.mjs)、[core/health.mjs](../core/health.mjs) | `quota`、`health`、`protocol-ui` |
| 语音、视图和窗口动作 | [core/desktop.mjs](../core/desktop.mjs)、[adapters/miniskydive](../adapters/miniskydive) | `mini-worker`、`mini-hub`、`mini-practice`、`mini-ui` |
| 本机启动、资源和进程树 | [native](../native) | `test/release.py`、`test/portable.mjs` |

## 主会话与授权

原版的 `xsa` 预设保留查找文件、文本搜索、读取和上下文压缩。文档扩展读取本地工作区内的 Office 正文，限定目录、大小、提取范围和时间。文件解析在独立线程中进行。主会话不注册写文件、应用补丁或运行命令的工具。子任务的文件与命令权限由本次授权确定。查阅材料和建立任务是两种操作。

`super_sessions` 保存原版会话 ID，`super_links` 记录每批任务归属。旧版无归属的委派首次打开时绑定主会话，原执行记录继续使用。保存草稿和确认委派都会核对归属。子会话按需读取执行记录，不为每项启动一个聊天引擎。

## 三条边界

**模型调用。** 普通对话、批量任务和多席讨论使用已配置的路由。用户可以显式同意额度耗尽切换。只有尚未开始输出且明确收到额度拒绝时才允许自动切换一次，图像请求不跟随这条规则。

**桌面操作。** 聊天工具只能发起草稿、查询本会话的状态。桌面悬浮条使用单独的短期凭据，只能访问当前助手命令。原版聊天不持有设置凭据和桌面截图。每轮最多五步，逐步确认。改口、锁定、超时、接管或视图变化会让旧的授权失效。窗口成功接收一条消息不代表业务系统已经保存。结果未知时先人工核对。

**并行与回收。** 调度器优先保留在途请求。压力上升时只收紧新后台任务。长会话按最近内容打开，屏外条目可跳过布局和绘制。回到最新位置并保持空闲时才考虑收起已持久化的早期记录。停在中途、编辑中、有选择内容或正在生成时保留阅读范围。这项策略不能保证降低全程峰值。

## 更换上游

- `core/contract.mjs` 和 `core/runtime.mjs` 定义接口与装配位置。`test/adapter.mjs` 会禁止业务层直接引入 DeepSeek 运行时，再用替代引擎测试。适配器内部仍然依赖上游的插件、会话和界面接口，不能假设任意版本直接兼容。
- 独立更新聊天引擎或桌面组件。先静态查看依赖，再用合成记录运行接口、桌面及恢复检查。详见 [BUILD.md](../BUILD.md)。
- 用户数据位于 `%LOCALAPPDATA%\PersonalHarness`，程序缓存位于 `%LOCALAPPDATA%\SuperAgentRuntime`。新版本演练使用独立临时目录。用户更新应先退出托盘并备份完整个人目录，自动备份只覆盖部分数据。
