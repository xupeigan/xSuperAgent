# 模块与升级路径

**简体中文**　|　[English](https://github.com/xupeigan/xSuperAgent/blob/main/DEVELOPMENT.en.md#architecture-and-upgrades)

一个 xSuperAgent 窗口包含两个界面。左侧的聊天、原版历史和上游扩展由 DeepSeek Harness 提供。右侧的委派、复核、进度、诊断和桌面确认由本项目维护。程序仍使用 Super Agent 名称和既有个人目录，便于从先前个人版升级。

```mermaid
flowchart LR
    subgraph Windows["Windows 窗口 · WebView2"]
        Chat["原版会话"]
        Panel["Super Agent 面板"]
        Dock["可选悬浮条"]
    end
    Chat <--> DSH["adapters/deepseek"]
    DSH <--> Engine["DeepSeek Harness"]
    DSH <--> Workspace["core/workspace.mjs"]
    Panel <--> Workspace
    Workspace <--> Runner["批次、讨论、授权和恢复"]
    Runner <--> Store["SQLite 与 Markdown 进度"]
    Engine <--> Relay["本机模型路由"]
    Runner <--> Relay
    Relay <--> Provider["获准的模型服务"]
    Dock <--> Desk["core/desktop.mjs"]
    Panel <--> Desk
    Desk --> Mini["adapters/miniskydive"]
    Mini --> Speech["本地听写"]
    Mini --> Window["选定的窗口"]
    Desk -->|"仅确认后发图"| Vision["明确选择的视觉接口"]
```

## 文件导航

| 想修改的行为 | 建议先读 | 推荐验证 |
|---|---|---|
| 导入、列映射和筛选 | [core/imports.mjs](../core/imports.mjs) 与 [web/intake.js](../web/intake.js) | `guardrails`、`sample-ui` |
| 任务调度、复核、暂停与恢复 | [core/runner.mjs](../core/runner.mjs)、[core/store.mjs](../core/store.mjs) | `fair`、`crash`、`checkpoints` |
| 多席讨论与后续追问 | [core/discussion.mjs](../core/discussion.mjs)、[core/followups.mjs](../core/followups.mjs) | `adapter`、`room-ui` |
| 项目读写和测试权限 | [core/tools.mjs](../core/tools.mjs)、[web/authorize.js](../web/authorize.js) | `guardrails`、`project-ui` |
| 会话互通、引用与屏外渲染 | [adapters/deepseek](../adapters/deepseek) | `upstream`、`dsh-ui`、`perf`、`reopen` |
| 额度切换、模型目标和诊断 | [core/quota.mjs](../core/quota.mjs)、[core/health.mjs](../core/health.mjs) | `quota`、`health`、`protocol-ui` |
| 语音、视图和窗口动作 | [core/desktop.mjs](../core/desktop.mjs)、[adapters/miniskydive](../adapters/miniskydive) | `mini-worker`、`mini-hub`、`mini-practice`、`mini-ui` |
| 本机启动、资源和进程树 | [native](../native) | `test/release.py`、`test/portable.mjs` |

## 三条边界

**模型调用。** 普通对话、批量任务和多席讨论使用已配置的路由。用户可以显式同意额度耗尽切换。只有尚未开始输出且明确收到额度拒绝时才允许自动切换一次，图像请求不跟随这条规则。

**桌面操作。** 聊天工具只能发起草稿、查询本会话的状态。悬浮条和侧栏共享同一份桌面任务。每轮最多五步，逐步确认。改口、锁定、超时、接管或视图变化会让旧的授权失效。窗口成功接收一条消息不代表业务系统已经保存。结果未知时先人工核对。

**并行与回收。** 调度器优先保留在途请求。压力上升时只收紧新后台任务。长会话按最近内容打开，屏外条目可跳过布局和绘制。回到最新位置并保持空闲时才考虑收起已持久化的早期记录。停在中途、编辑中、有选择内容或正在生成时保留阅读范围。这项策略不能保证降低全程峰值。

## 更换上游

- `core/contract.mjs` 和 `core/runtime.mjs` 定义接口与装配位置。`test/adapter.mjs` 会禁止业务层直接引入 DeepSeek 运行时，再用替代引擎测试。适配器内部仍然依赖上游的插件、会话和界面接口，不能假设任意版本直接兼容。
- 独立更新聊天引擎或桌面组件。先静态查看依赖，再用合成记录运行接口、桌面及恢复检查。详见 [BUILD.md](../BUILD.md)。
- 用户数据位于 `%LOCALAPPDATA%\PersonalHarness`，程序缓存位于 `%LOCALAPPDATA%\SuperAgentRuntime`。新版本演练使用独立临时目录。用户更新应先退出托盘并备份完整个人目录，自动备份只覆盖部分数据。
