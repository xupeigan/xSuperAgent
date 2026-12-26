# 安全问题与数据边界

**请通过 [GitHub 私密报告](https://github.com/xupeigan/xSuperAgent/security/advisories/new) 提交安全问题。** 公开 Issue 适合一般缺陷。请使用合成的最小复现，说明版本、操作系统、影响、复现步骤和预期结果。请勿提交真实漏洞利用目标、企业域名、密钥、日志原件、聊天内容、用户目录或业务截图。

## 使用前

- 本项目适合单人在 Windows x64 上使用。便携版没有代码签名。通过项目 Releases 获取归档，核对 SHA-256 和来源，遵循所在组织的软件准入要求。摘要仅用于核对内容一致性。
- 模型由使用者配置。聊天、材料、相关上下文、工具结果及经确认的截图可能发给所选模型。供应商决定自身的日志与保留策略。先用模拟材料测试，使用允许处理相应数据的服务。
- 每批任务分别核对项目路径、允许的更改、程序和完成标准。外部命令与项目测试以当前用户权限执行。应用内的范围检查无法约束被执行的任意脚本。只对可信项目开启测试，重要变更应当另行复核。
- 桌面助手每次只控制一个目标。确认前检查窗口、选区、文字和模型地址。不要用于密码、付款、删除、生产发布、签名或其他后果严重的操作。接管可以阻止后续动作，已发出的动作无法撤销。回执不明时先核对目标应用。
- 诊断导出前查看预览。`docs/diagnostics.html` 和 `docs/compare.html` 可在本机生成便于复核的摘要。只在获准后分享脱敏后的必要信息。

## Reporting a vulnerability

Use the [private reporting form](https://github.com/xupeigan/xSuperAgent/security/advisories/new). Include version, platform, expected and observed behavior, impact and a small synthetic reproduction. Omit credentials, work materials, private URLs, raw logs and identifiable screenshots. Report issues against the latest available build where possible. There is no guaranteed response time.
