# xSuperAgent 0.7.0 user guide

[简体中文](USAGE.md)　|　**English**

The Windows app uses Chinese labels. The names in bold match the buttons you will see. You can try a six-task demo, preview an Excel file and use the desktop practice form without contacting a model.

[Try a batch](#try-a-batch) · [Connect a model](#connect-a-model) · [Delegate work](#delegate-work) · [Compare answers](#compare-answers) · [Use the desktop assistant](#use-the-desktop-assistant) · [Troubleshoot](#troubleshoot) · [Data and updates](#data-and-updates)

## Try a batch

1. Get the Windows x64 ZIP from the [release page](https://github.com/xupeigan/xSuperAgent/releases/tag/v0.7.0). The build is unsigned. Check the source, your device policy and the published SHA-256 before running it. Extract the whole folder and open `SuperAgent.exe`.
2. The first launch verifies and extracts about 504 MiB of runtime files. Desktop and dictation resources can use about 350 MiB more. Allow space for future updates and your data. The first launch can take over a minute. Subsequent launches reuse the cache.
3. Read and close the welcome message. The original DeepSeek Harness chat is on the left. Press `Ctrl + Shift + J` to toggle the Super Agent panel. On narrow screens, close the panel to see your chat again.
4. Choose **离线演示** (Offline demo). If you have already configured a model, look under **模型与设置** (Models and settings) for **运行离线演示** (Run offline demo). The six examples use fixed responses. Try pausing, resuming and opening a progress file. The demo does not call a chat model or change your project.
5. Return to the task panel. Click **导入** (Import) or drop [sample.xlsx](../examples/sample.xlsx) onto it. Click **预览** (Preview). The first sheet has 25 rows including the header, giving 24 bugs. The second sheet has four requirements.
6. Search for `支付` (payment). Choose **仅选匹配项** (Select matches only). You should see five selected items. Enter completion criteria, then click **存草稿** (Save draft). The draft stores your selection and task details locally. Keep the original spreadsheet for its formatting and other sheets.

Windows 10/11 x64, .NET Framework 4.8, the Microsoft Edge WebView2 Runtime, Windows PowerShell and a writable user directory are required. Node.js, Python, the desktop components and a local speech recognition model are bundled. Live chat requires your own endpoint. The illustrated guide, model comparison exercise and diagnostic viewers inside the ZIP are in Chinese.

## Connect a model

Open **模型与设置**. For GLM, DeepSeek or another model, choose the protocol exposed by your gateway. A model name alone does not tell you which protocol to use.

| Protocol | Usual path | Credential header |
|---|---|---|
| OpenAI Chat Completions | `/v1/chat/completions` | `Authorization` with a bearer token |
| Anthropic Messages | `/v1/messages` | `x-api-key` |

Enter the display name, model ID, approved endpoint and credential. You can supply a base ending in `/v1` or an appropriate full path. Check the effective request URL. Keep credentials out of URLs and chats. Gateways that only support the Responses API, browser single sign-on or mandatory custom signing need a compatible intermediary.

1. Click **测试连接** (Test connection) to send a short prompt. Before applying settings, let important chats finish and save any unsent drafts. **保存并应用** (Save and apply) reloads the original chat view.
2. Reopen the saved model. Click **测试工具调用** (Test tool calls). This uses two requests and a simulated tool result. It does not run a test against your project. A working text response alone does not demonstrate tool support.
3. Check streaming, model ID and certificate configuration if delegation fails. Initial settings are a 65,536-token context, a 4,096-token output limit and a 180-second timeout. Adjust these to the deployment. Keep certificate verification enabled.

### Optional quota fallback

Fallback starts disabled. Open **额度用尽后自动切换 → 设置备用** (Switch when quota runs out → Set backup). Choose a backup per primary model, inspect the endpoint and explicitly consent. Both providers must be approved for the same data. The advertised context and output limits must be at least as high as the primary model's. Match reasoning support when required.

- The rule applies to ordinary chats and background work. The backup may receive conversation history, tools and project material needed for the request. Each service uses its own credential.
- Only an explicit quota or balance error before the first output can trigger a switch. A request may switch once. New calls prefer the backup for five minutes, then retry the primary.
- Rate limits, authentication failures, timeouts, interrupted output, images and connection or tool probes do not trigger automatic fallback. Unrecognized gateway error formats may also prevent a switch.
- Use **不自动切换** (Do not switch) to turn it off. Review the mapping again after changing a model or gateway. Switching models does not expand project permissions.

## Delegate work

You can enter a goal directly and click **预览** (Preview) for a single task. **拆分** (Split) asks the current model for a plan. Before starting, remove, merge or reorder steps and select prerequisites. A dependent item waits for its prerequisites to finish.

A tool-capable chat model can also create a task preview. Ask it to prepare a batch and review **核对要求** (Review requirements) in the panel. Follow up in the same conversation by task number. If the model only replies in text, use the panel directly. Other conversations do not automatically inherit that batch.

### Review 24 bugs

Select all items on the first sample sheet. For a first pass, leave the project field empty and use this goal.

> For each issue, list the reproduction steps, available evidence and missing material. Group the results by issue type. Keep the original IDs. Mark any unsupported conclusion as uncertain. Do not change files.

1. Confirm the title, ID, description and priority columns. The panel's `#` numbers can change after selection or sorting. Check the titles in the final preview.
2. To get a second opinion, enable **指定条目交给另一轮独立复核** (Review selected items independently), choose a second model and enter `5,9`. Select **全批完成后自动汇总一次** to request one summary when the whole batch finishes.
3. For a real project, choose trusted paths such as `src` and `tests`. A dot means the entire project. You can require evidence that each task read a file. Grant write permission and named test commands only for the intended paths and items. Scripts run with your user privileges. Read them first.
4. Check the authorization and click **确认并开始** (Confirm and start). Chat can continue while tasks run. Review the model response, actual edits and recorded test outcomes separately.
5. To change the order, use `优先处理 #5 和 #9` (prioritize #5 and #9) or `暂停 #12` (pause #12). Click **调整** (Adjust), check the proposed matches and confirm. Pausing cannot roll back an edit.

The panel enforces the selected permissions for delegated work. Natural language instructions alone cannot constrain arbitrary scripts or other chat tools.

### Compare requirements or contract terms

Switch to **需求复核** on the second sheet. Switching sheets clears previous permissions. You can review this example without giving access to a project.

> Compare the two clauses in each row. Mark them consistent, conflicting or inconclusive. Preserve the exact amounts, deadlines and starting events. Ask only the questions needed to resolve ambiguity.

Select an item and use **交叉复核** (Cross-check) to review it again. Trim the material before sharing it with the chosen model.

## Compare answers

Choose **多 AI 讨论** (Multi-model discussion), enter a topic and specify what participants may see. Review the plan before starting.

- **双人复核** gives you two independent first opinions. **多席讨论** lets you assign 2–6 roles, 1–3 rounds and a model to each role. A live discussion can respond to earlier speakers. In independent mode, participants see earlier rounds but do not respond to each other during the current round.
- A three-role review might include an analyst, an evidence reviewer and a verifier. Two rounds plus one summary by the first model cost an estimated seven requests per item. Follow-ups, retries, fallback and batch summaries add requests. Different roles backed by the same model can reach similar conclusions.
- Each completed response is saved. You can pause and resume, ask a particular participant a follow-up, or invite everyone to discuss another round. Follow-ups use the item and recent discussion summaries. Long answers may be excerpted.
- Discussion does not read project files or run commands. Authorize those separately in a task. **导出报告** (Export report) creates Markdown with the responses and summary. Check it for sensitive content before sharing.

## Use the desktop assistant

### Practise a correction offline

| Step | Action | What to check |
|---|---|---|
| 1 | Open **桌面助手** (Desktop assistant). Enter `在第二行输入测试通过` and choose **打开本地练习表** (Open practice form). | The marker points to row 2. Leave it unconfirmed. |
| 2 | Choose **改口** (Revise). Replace the sentence with `在第三行输入测试通过` and reopen the practice form. | The marker moves to row 3. The text stays `测试通过` (“test passed”). |
| 3 | Select **预览填写** (Preview entry), then **确认这一步** (Confirm this step). | Inspect both the form and the read-back. Row 2 is empty and row 3 contains the text. |
| 4 | Try **我来接管** (Take over). | Old approvals and late answers cannot be reused. Taking over cannot undo input already sent. |

The practice form discards its contents on exit. It does not need a chat model.

### Work with a selected window

Chat can prepare a desktop draft. You choose the target, inspect the preview and approve each action in the panel. Only one desktop task controls a window at a time. Other chats and batches can keep running.

- **听写** (Dictate) starts recording on demand with the Windows default microphone for up to about 25 seconds. SenseVoiceSmall transcribes locally. With **显示桌面悬浮条** (Show floating toolbar) enabled, use `Ctrl + Alt + Space` to dictate, `Ctrl + Alt + J` to review and `Ctrl + Alt + X` to take over, if those keys are available.
- **测试模型能否看图** (Test vision) sends one generated image of random digits. It uses one model request. Before sending a real image, verify the window, selected region and exact destination. Image requests stop on failure and never switch to another model.
- **只读问答** (Read-only Q&A) lets you ask about a selected region. **逐步操作** (Step by step) allows up to five proposed steps in one round. Confirm each step and each image separately.
- **本地填写** (Local entry) can fill some standard, readable, empty Win32 fields. It rejects password, occupied and unreadable fields. Some browsers, Excel and custom controls require manual entry. Minimized windows, remote desktops or permission differences may prevent capture.
- A sent action only means a window message was sent. Inspect the result in the target application. Avoid payments, submissions, deletion, passwords and other sensitive or irreversible tasks.

Desktop progress keeps the latest 100 events under `progress\desktop\进度.md`. It omits audio, screenshots, window titles, instructions and the text entered. Manually copied text goes to the clipboard. Text sent to chat or a batch follows the destination's storage and permission rules.

## Keep conversations moving

- Select a passage in a reply, choose **批注** (Annotate), write your note and preview it before choosing **加入草稿** (Add to draft). Check the draft yourself before sending.
- **长会话显示** (Long conversations) controls rendering near the reading position and collapsing idle history. When you are back at the latest message, saved older content can collapse after an idle period. Scroll up to expand it again. Active output, typing, text selection and reading older messages keep the current range open.
- Background concurrency starts at two and can be set from one to six. Memory pressure and rate limits slow new starts. Requests already running continue. Minimize to the tray if you want to keep working. Windows notifications are optional and off by default.

| To do this | Use this control |
|---|---|
| Resolve outstanding questions | **待处理** (Pending), then **补充并下一项** (Answer and continue). For the same answer across several items, select them and use **统一补充**. |
| Ask about existing results | **询问** (Ask) or **只问所选** (Ask about selection). Review the records that will go to the model. |
| Change the scope | **改要求** changes the requested result. **授权** changes permissions. |
| Verify current files | **核对文件依据** compares recorded evidence with files, then lets you filter items that need another review. |
| Continue in a chat | **转到原版续聊** prepares a draft in a new original chat. Edit the material and confirm the workspace before sending. |
| Repeat a workflow | **沿用要求开新批次** reuses the instructions. Review fresh materials and permissions. |
| Recover from a disconnection | Reload the original service in settings. Check progress and actual results before continuing. Review items marked **待核实** individually. |

## Troubleshoot

1. Press `Ctrl + Shift + M` or click **标记问题** to mark an incident.
2. After about two minutes, open **模型设置 → 查看诊断 → 只看附近 → 刷新** (Settings → Diagnostics → Nearby events → Refresh). An immediate export only contains events already collected.
3. Review the preview, then use **导出片段** (Export snippet). The [local viewer](diagnostics.html) and [comparison tool](compare.html) in the extracted ZIP can open these files offline. For a memory comparison, choose two complete process-tree samples.
4. Diagnostics do not upload themselves. Share only approved, reviewed excerpts. A separate `window-errors.log` may be available if the window fails to open. Keep raw logs, credentials, private URLs, chat content and work screenshots out of public issues.

One long conversation test showed a blank chat area on turn 91. The saved conversation reopened successfully, but the cause remains unresolved. Save visible drafts, check running tasks, let important work finish and exit the window and tray. Restart and inspect recent replies and actual effects before resubmitting anything.

## Data and updates

**个人数据** (Personal data) opens `%LOCALAPPDATA%\PersonalHarness`. Each batch updates `progress\<batch-id>\进度.md` automatically. Save your own notes separately. Markdown and CSV reports in `exports` can include internal data and test output.

Your configured model service receives material you send, including relevant history and possible tool results. The original chat tools, plugins and project tests may access files or the network. Model gateways and system utilities have their own retention policies.

Before updating, exit the window and tray. Back up the old EXE and the entire personal directory. Replace the program, restart and check recent chats, models and progress. Automatic backups do not cover all chat history. To roll back, restore the matching executable and full backup together. Copying the EXE alone does not move personal data.

If runtime components are damaged, `.\SuperAgent.exe --repair` in PowerShell creates a new runtime cache and retains the old cache and personal data. It cannot repair a damaged personal database.

[简体中文](USAGE.md)　|　**English**
