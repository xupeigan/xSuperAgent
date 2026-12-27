<div align="center">

# xSuperAgent

[简体中文](README.md#xsuperagent)　|　**English**

**Describe a goal. Review evidence and delegate from the same conversation.**

[User guide](docs/USAGE.en.md) · [Build guide](DEVELOPMENT.en.md) · [Download for Windows x64 (portable)](https://github.com/xupeigan/xSuperAgent/releases/download/v0.8.0/xSuperAgent-0.8.0-windows-x64.zip) · [Release notes and checksums](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.8.0)

</div>

xSuperAgent is a personal AI assistant for Windows. It adds a supervisor, expandable execution records and an on-demand desktop assistant to the original DeepSeek Harness chat. Ask a question, review the evidence and decide what to delegate. Continue other conversations while tasks run.

**0.8.0** moves delegation to the left sidebar. After upgrading, click **＋** next to **Super Agent** to start a parent conversation.

![Parent chat, progress and a reference in an unsent draft](docs/screens/batch.png)

## Start with a goal

Click **＋** beside Super Agent in the left sidebar. Use the regular chat composer.

> Compare the release notes, requirements and test results. Cite evidence for the most important risks to this release. Let’s discuss them first.

Use `@` to reference workspace files. The supervisor can locate and search files, read code and logs, and extract text from local XLSX, DOCX and PPTX files. Select part of a reply and choose **多 AI 讨论** to ask other roles to review it.

> Review the top two risks separately. Check the code for the first, and verify the documentation for the second. Leave the project unchanged. Summarize missing evidence.

Check the goal, paths and authorized actions before starting. Clicking a name opens its chat. Only the arrow toggles the children. Child records are read-only. **带 #9 回主会话** adds a reference to your draft and leaves sending to you.

| Expand a conversation | Check the evidence |
|:--:|:--:|
| [![Expanded chat](docs/screens/columns.png)](docs/screens/columns.png) | [![Read-only child record](docs/screens/result.png)](docs/screens/result.png) |

## First run

1. Extract the ZIP and open `SuperAgent.exe` on Windows x64 with .NET Framework 4.8, WebView2 and Windows PowerShell. Verify the unsigned build against its SHA-256 and follow your organization’s device policy.
2. Configure an approved OpenAI Chat Completions or Anthropic Messages provider under **更多 → 设置 → 模型**. Try the offline simulation under **设置 → 会话与性能 → 运行离线演示**.
3. You can delegate a single goal. If each row should become a task, use **委派工作 → 导入清单** or paste a list. Try the [example workbook](examples/sample.xlsx).

## Permissions and progress

Review read and write paths separately. Allow named tests only in trusted projects. Scripts run with your Windows user privileges. You can preview changes such as prioritizing #5 and #9 or pausing #12 before they take effect.

| Goal | How it works |
|---|---|
| Run several chats at once | Foreground chats can run alongside background work. Two background tasks can run at once by default. When memory is tight, fewer new tasks start. |
| Track a batch | Preview plans, save drafts, set prerequisites or request a second review. SQLite stores batch state and a Markdown file tracks progress. |
| Compare perspectives | Choose 2–6 roles and 1–3 rounds. Collect independent answers or let roles respond to each other. Follow up with one role and export the discussion. Three roles, two rounds and one summary use an estimated seven calls per item. |
| Read long conversations | Recent messages load first. Expand earlier history as needed. Select a passage, annotate it, preview the quote and add it to a draft before sending. |
| Switch when quota runs out | Fallback is off by default. Set a backup for each model. A request may switch once on an explicit quota error before any output. Images never go to a backup. |
| Investigate a problem | Press `Ctrl + Shift + M` to mark the time. After about two minutes, preview and export the surrounding events. Open `docs/diagnostics.html` or `docs/compare.html` locally to review them. |

## Desktop assistant

Choose **桌面助手** or press `Ctrl + Alt + J` from another application. Type in the bar or click the microphone to speak. Click the orb to reposition it or drag it freely.

![Desktop assistant](docs/screens/dock.png)

- While the bar is open, `Ctrl + Alt + Space` starts local dictation and `Ctrl + Alt + X` stops the current action. Try locating item 9, then switch to item 5.
- Select a window, inspect the crop and review the destination before sharing an image. Approve each image and action separately. Only text goes back to a draft or discussion.
- Local entry supports some standard empty input fields. Excel and browsers may need manual paste. Verify results. Avoid payments, deletion, submissions and passwords.

## Updates and development

Exit the window and tray. Back up the old EXE and the entire `%LOCALAPPDATA%\PersonalHarness` directory before replacing the program. Copying the EXE alone leaves personal data behind. To roll back, restore the matching program and backup together.

One earlier long conversation test showed a blank chat pane. If this happens, save visible drafts, let important actions finish, restart and check saved replies and task status before retrying. See [known limitations](CHANGELOG.md#english-notes).

- [User guide](docs/USAGE.en.md) · The illustrated guide in the ZIP supports Chinese and English at `docs/index.html`.
- [Architecture and upgrades](DEVELOPMENT.en.md#architecture-and-upgrades) · [Build, test and package](DEVELOPMENT.en.md) · [Contributing](CONTRIBUTING.md#english)
- [Report a security issue](SECURITY.md#reporting-a-vulnerability) · [Third-party notices and sources](THIRD_PARTY_NOTICES.md)

xSuperAgent is an independent project. Original code is licensed under [Apache-2.0](LICENSE). Thanks to [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), [MiniSkydive](https://github.com/MiG-NJU/MiniSkydive) and [SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall). Upstream projects, models and other dependencies retain their own licenses.

---

<div align="center">

[简体中文](README.md#xsuperagent)　|　**English**

</div>
