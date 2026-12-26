<div align="center">

# xSuperAgent

[简体中文](README.md#xsuperagent)　|　**English**

**Hand off a task list to AI and keep working in your other chats.**

[**Windows x64 ZIP**](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/xSuperAgent-0.7.0-windows-x64.zip) · [Release notes](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.7.0) · [SHA-256](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/SHA256SUMS.txt) · [User guide](docs/USAGE.en.md) · [Build guide](DEVELOPMENT.en.md)

</div>

xSuperAgent is a personal AI workspace for Windows. The original DeepSeek Harness chat stays on the left. On the right, the Super Agent panel lets you break down a goal, run tasks in batches and review the results. Describe a goal, paste a list or import an Excel or CSV file.

For example, import **24 bug reports** and ask AI to collect the reproduction steps and evidence for each one. Send only #5 and #9 to a second model for review. When new evidence arrives, add it by task number. You can keep chatting while the batch runs. Progress is saved locally.

| [1. Set permissions](docs/screens/batch.png) | [2. Compare views](docs/screens/discussion.png) | [3. Trace findings](docs/screens/summary.png) |
|:---:|:---:|:---:|
| <a href="docs/screens/batch.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/batch.png" alt="Preview 24 sample issues before starting the batch" width="270"></a> | <a href="docs/screens/discussion.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/discussion.png" alt="Choose the analyst, evidence reviewer and verifier for two rounds" width="241"></a> | <a href="docs/screens/summary.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/summary.png" alt="Follow the summary back to tasks #5 and #9" width="270"></a> |

Open a heading or screenshot for the original image. These examples use synthetic data and illustrative model responses.

## Try it without an API key

1. Download the [portable Windows ZIP](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/xSuperAgent-0.7.0-windows-x64.zip), verify its [SHA-256 checksum](https://github.com/xupeigan/xSuperAgent/releases/download/v0.7.0/SHA256SUMS.txt), extract the entire folder and open `SuperAgent.exe`. The first launch prepares the local runtime.
2. Read the welcome screen, then press `Ctrl + Shift + J` to open the panel. Choose **离线演示** (Offline demo). Try pausing, resuming and viewing progress. The demo uses fixed responses.
3. Drop [examples/sample.xlsx](examples/sample.xlsx) onto the panel and preview the first sheet. It contains 24 sample bugs. Search for `支付` (payment) and click **仅选匹配项** (Select matches only). Five tasks should be selected. Previewing and saving a draft work offline.
4. For live tasks, open **模型与设置** (Models and settings) and add an approved endpoint compatible with OpenAI Chat Completions or Anthropic Messages. Test the connection and tool calls. Model requests may incur charges.

> **Windows 10/11 x64** · .NET Framework 4.8 · Microsoft Edge WebView2 Runtime · Windows PowerShell. Node.js and Python are bundled. The desktop interface is primarily in Chinese. This public preview is unsigned. Follow your device policy and review [how data is handled](docs/USAGE.en.md#data-and-updates) before importing work material.

## Set permissions per batch and follow up by number

Try the following completion criteria. Before starting, review which paths the batch can read or change and which tasks may run tests. Local scripts run with your user privileges. Allow tests only for trusted projects.

> For each issue, list reproduction steps, evidence and missing information. Group the results by issue type and keep the original IDs. Analyze only. Leave the code unchanged.

The batch adjustment field accepts Chinese commands. Try `优先处理 #5 和 #9` (prioritize tasks 5 and 9) or `暂停 #12` (pause task 12). Check the matched items before confirming.

| Goal | How it works |
|---|---|
| Run several chats at once | Foreground chats can run alongside background work. Two background tasks can run at once by default. When memory is tight, fewer new tasks start. |
| Track a batch | Preview plans, save drafts, set prerequisites or request a second review. SQLite stores batch state and a Markdown file tracks progress. |
| Compare perspectives | Choose 2–6 roles and 1–3 rounds. Collect independent answers or let roles respond to each other. Follow up with one role and export the discussion. Three roles, two rounds and one summary use an estimated seven calls per item. |
| Read long conversations | Recent messages load first. Expand earlier history as needed. Select a passage, annotate it, preview the quote and add it to a draft before sending. |
| Switch when quota runs out | Fallback is off by default. Set a backup for each model. A request may switch once on an explicit quota error before any output. Images never go to a backup. |
| Investigate a problem | Press `Ctrl + Shift + M` to mark the time. After about two minutes, preview and export the surrounding events. Open `docs/diagnostics.html` or `docs/compare.html` locally to review them. |

## Desktop assistant

<a href="docs/screens/dock.png"><img src="https://cdn.jsdelivr.net/gh/xupeigan/xSuperAgent@58d6c0badccd8f4d8b9c134de546e27c2b6e1a3e/docs/screens/dock.png" alt="Floating toolbar with controls for dictation, preview and taking over" width="500"></a>

Open **桌面助手** (Desktop assistant). Enter `在第二行输入测试通过` (type “test passed” in row 2), then open the local practice form. Click **改口** (Revise) and replace the instruction with `在第三行输入测试通过` (use row 3). Reopen the form, check the marker and choose **预览填写 → 确认这一步** (Preview entry → Confirm this step). Row 2 should stay empty and row 3 should contain `测试通过`. The exercise works offline.

- SenseVoiceSmall transcribes speech locally. Recording starts on demand. With the floating toolbar enabled, use `Ctrl + Alt + Space` to dictate, `Ctrl + Alt + J` to review and `Ctrl + Alt + X` to take over.
- To ask about an image, choose a vision model and confirm the region and destination. Desktop actions target one window and require confirmation for each click, scroll or entry. Some standard empty text fields support entry and read-back.
- Support varies across browsers, Excel and custom controls. Avoid sensitive submissions and irreversible actions. Taking over cannot undo an action already sent.

## Updates and development

Exit the window and tray. Back up the old EXE and the entire `%LOCALAPPDATA%\PersonalHarness` directory before replacing the program. Copying the EXE alone leaves personal data behind. To roll back, restore the matching program and backup together.

One long conversation test showed a blank chat pane. If this happens, save visible drafts, let important actions finish, restart and check saved replies and task status before retrying. See [known limitations](CHANGELOG.md#english-notes).

- [User guide](docs/USAGE.en.md) · The illustrated guide in the ZIP is in Chinese at `docs/index.html`.
- [Architecture and upgrades](DEVELOPMENT.en.md#architecture-and-upgrades) · [Build, test and package](DEVELOPMENT.en.md) · [Contributing](CONTRIBUTING.md#english)
- [Report a security issue](SECURITY.md#reporting-a-vulnerability) · [Third-party notices and sources](THIRD_PARTY_NOTICES.md)

xSuperAgent is an independent project. Original code is licensed under [Apache-2.0](LICENSE). Thanks to [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), [MiniSkydive](https://github.com/MiG-NJU/MiniSkydive) and [SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall). Upstream projects, models and other dependencies retain their own licenses.

---

<div align="center">

[简体中文](README.md#xsuperagent)　|　**English**

</div>
