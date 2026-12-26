# xSuperAgent

[简体中文](README.md) · [Windows x64 portable ZIP](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/xSuperAgent-0.7.0-windows-x64.zip) · [Release notes and checksums](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.7.0) · [Build from source](BUILD.md)

xSuperAgent is a Windows desktop workspace that keeps the original DeepSeek Harness conversation view alongside a task panel. Import a spreadsheet once, delegate selected rows, revisit individual findings, and continue other conversations while work runs in the background. The interface is primarily in Chinese.

| Review a batch | Compare model perspectives | Confirm a desktop action |
|:---:|:---:|:---:|
| <img src="docs/screens/batch.png" alt="A preview of 24 synthetic tasks" width="280"> | <img src="docs/screens/discussion.png" alt="Three roles in a two-round discussion" width="255"> | <img src="docs/screens/confirm.png" alt="Approve filling the third field of a local practice form" width="248"> |

## Try it without credentials

1. Download the Windows ZIP from [Releases](https://github.com/xupeigan/xSuperAgent/releases), verify the SHA-256 digest and extract the folder. Run `SuperAgent.exe` on Windows x64 with .NET Framework 4.8, the Edge WebView2 Runtime and Windows PowerShell. The EXE is unsigned.
2. Toggle the panel with `Ctrl + Shift + J` and choose **离线演示** for a local demo with fixed responses. Preview [sample.xlsx](examples/sample.xlsx) for 24 fictional bugs and four requirements. Use **桌面助手** for the local practice form.
3. To use a real model, configure your own OpenAI Chat Completions or Anthropic Messages compatible endpoint under **模型与设置**. Verify tool support, cost and data handling before authorizing a batch. No chat model or credentials ship with the application.

## What it does

- Runs foreground chats and background work in parallel. Batches have a scoped authorization, local SQLite state and Markdown progress.
- Supports two to six discussion roles, up to three rounds, individual follow-ups and export.
- Offers explicit, opt-in model fallback for clear quota failures before output begins. There is no image fallback.
- Integrates selected MiniSkydive components and push-to-dictate SenseVoiceSmall. Images require a separate confirmation. Desktop automation is single-target and step-by-step. Standard empty Windows text fields have limited support. Sensitive actions must stay under your control.
- Offers local diagnostics. Mark an incident with `Ctrl + Shift + M` and review the exported snippet offline. Never post raw logs to a public issue.

Before updating, exit the window and tray and back up the previous executable and `%LOCALAPPDATA%\PersonalHarness`. Use the matching backup to roll back. The runtime cache is stored separately.

[Architecture](docs/architecture.md) · [Known limitations](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

Original project code is licensed under [Apache-2.0](LICENSE). This independent project integrates [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), [MiniSkydive](https://github.com/MiG-NJU/MiniSkydive) and [SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall). Their respective licenses continue to apply.
