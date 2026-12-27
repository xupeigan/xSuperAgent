# xSuperAgent 0.8.0 user guide

[简体中文](USAGE.md)　|　**English**

The Windows app uses Chinese labels. The names in bold match the buttons you will see. You can try a six-task demo, preview an Excel file and use the desktop practice form without contacting a model.

[Try a batch](#try-a-batch) · [Connect a model](#connect-a-model) · [Delegate work](#delegate-work) · [Compare answers](#compare-answers) · [Use the desktop assistant](#use-the-desktop-assistant) · [Troubleshoot](#troubleshoot) · [Data and updates](#data-and-updates)

## Start with a goal

Click **＋** beside Super Agent. With a tool-capable model connected, type your goal in the ordinary chat composer.

> Compare the release notes with the requirements in this workspace. Identify risks to acceptance and cite evidence. Let’s discuss the findings before creating any tasks.

Ask for a separate review if needed. A delegation can cover a single goal or several tasks. A worklist is optional.

- Use **@** to reference workspace files. The parent can locate files, search text and read source code, Markdown and logs. Selected content may be sent to the configured provider.
- The local workspace reader extracts stored **XLSX** values by sheet and row, **DOCX** body paragraphs and **PPTX** slide text in presentation order. It accepts unencrypted files up to 12 MiB within workbook parsing limits. It does not execute macros, recalculate formulas or interpret embedded images. Reading a spreadsheet does not create jobs for its rows.
- For delegated work, review the project or materials folder and allowed relative paths in the preview. Child tasks receive their own grants. File references in chat do not extend those grants. Confirm write and test permissions separately.

## Try a batch

1. Extract the entire Windows x64 archive and open `SuperAgent.exe`. This build is unsigned. Check its origin, SHA-256 and your device policy first.
2. The first launch verifies and extracts about 504 MiB of runtime files. Desktop and dictation resources can use about 350 MiB more. Allow space for future updates and your data. The first launch can take over a minute. Subsequent launches reuse the cache.
3. Read the welcome notice in the original DeepSeek Harness window. Find **桌面助手** (Desktop assistant) and **Super Agent** below **自动化任务** (Automations). Use **新会话** (New chat) for independent conversations.
4. Click **＋** next to Super Agent, then **委派工作** (Delegate work). With no provider configured, try **离线演示** (Offline demo) for six fixed examples. You can also find it in **设置 → 会话与性能**. The demo does not contact a model or touch a project.
5. For one task per row, use **导入清单** or drop [sample.xlsx](../examples/sample.xlsx) in the worklist dialog. Preview the 24 bugs in the first sheet or the four requirements in the second. The heading row is excluded.
6. Search for `支付` (payment). Choose **仅选匹配项** (Select matches only). You should see five selected items. Enter completion criteria, then click **存草稿** (Save draft). The draft stores your selection and task details locally. Keep the original spreadsheet for its formatting and other sheets.

Windows 10/11 x64, .NET Framework 4.8, the Microsoft Edge WebView2 Runtime, Windows PowerShell and a writable user directory are required. Node.js, Python, the desktop components and a local speech recognition model are bundled. Live chat requires your own endpoint. The illustrated guide, model comparison exercise and diagnostic viewers inside the ZIP are in Chinese.

### Talk to the supervisor

- Discuss a goal in the usual composer before deciding what to delegate. Create separate Super Agent chats for independent goals. The progress line above the composer flags items that need a decision.
- Click the name or progress to open the parent chat. Only the small arrow to its left opens or closes the list. Switching chats preserves each list’s expanded state. Opening a prior batch links it to a parent without starting it again.
- A child opens a read-only record with evidence, steps and results. **带 #9 回主会话** (Bring #9 back) appends the number to your existing draft. Add context and send it yourself. When several batches share a chat, check the selected batch first.
- Choose **进度与导出** for results, **调整与授权** for scheduling and permissions, or **更多 → 个人数据** for drafts and past work. `Ctrl + Shift + J` still opens the quick view.

![A reference in the existing chat draft](screens/batch.png)

## Connect a model

Open **更多 → 设置 → 模型** (More → Settings → Models). For GLM, DeepSeek or another model, choose the protocol exposed by your gateway. A model name alone does not tell you which protocol to use.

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

Click **委派工作** in the main chat. You can enter a goal directly and click **预览** (Preview) for a single task. **拆分** (Split) asks the current model for a plan. Before starting, remove, merge or reorder steps and select prerequisites. A dependent item waits for its prerequisites to finish.

A tool-capable chat model can also create a task preview. Ask it to prepare a batch and review **核对要求** (Review requirements) above the composer. Follow up in the same conversation by task number. If the model only replies in text, use **委派工作** directly. Other conversations do not automatically inherit that batch.

### Review 24 bugs

Select all items on the first sample sheet. For a first pass, leave the project field empty and use this goal.

> For each issue, list the reproduction steps, available evidence and missing material. Group the results by issue type. Keep the original IDs. Mark any unsupported conclusion as uncertain. Do not change files.

1. Confirm the title, ID, description and priority columns. The preview's `#` numbers can change after selection or sorting. Check the titles in the final preview.
2. To get a second opinion, enable **指定条目交给另一轮独立复核** (Review selected items independently), choose a second model and enter `5,9`. Select **全批完成后自动汇总一次** to request one summary when the whole batch finishes.
3. For a real project, choose trusted paths such as `src` and `tests`. A dot means the entire project. You can require evidence that each task read a file. Grant write permission and named test commands only for the intended paths and items. Scripts run with your user privileges. Read them first.
4. Check the authorization and click **确认并开始** (Confirm and start). Chat can continue while tasks run. Review the model response, actual edits and recorded test outcomes separately.
5. To change the order, use `优先处理 #5 和 #9` (prioritize #5 and #9) or `暂停 #12` (pause #12). Click **调整** (Adjust), check the proposed matches and confirm. Pausing cannot roll back an edit.

The supervisor enforces the selected permissions for delegated work. Natural language instructions alone cannot constrain arbitrary scripts or other chat tools.

### Compare requirements or contract terms

Switch to **需求复核** on the second sheet. Switching sheets clears previous permissions. You can review this example without giving access to a project.

> Compare the two clauses in each row. Mark them consistent, conflicting or inconclusive. Preserve the exact amounts, deadlines and starting events. Ask only the questions needed to resolve ambiguity.

Select an item and use **交叉复核** (Cross-check) to review it again. Trim the material before sharing it with the chosen model.

## Compare answers

Select a passage from a reply or open **更多** (More). Choose **多 AI 讨论** (Multi-model discussion), enter a topic and specify what participants may see. Review the plan before starting.

- **双人复核** gives you two independent first opinions. **多席讨论** lets you assign 2–6 roles, 1–3 rounds and a model to each role. A live discussion can respond to earlier speakers. In independent mode, participants see earlier rounds but do not respond to each other during the current round.
- A three-role review might include an analyst, an evidence reviewer and a verifier. Two rounds plus one summary by the first model cost an estimated seven requests per item. Follow-ups, retries, fallback and batch summaries add requests. Different roles backed by the same model can reach similar conclusions.
- Each completed response is saved. You can pause and resume, ask a particular participant a follow-up, or invite everyone to discuss another round. Follow-ups use the item and recent discussion summaries. Long answers may be excerpted.
- Discussion does not read project files or run commands. Authorize those separately in a task. **导出报告** (Export report) creates Markdown with the responses and summary. Check it for sensitive content before sharing.


## Use the desktop assistant

Choose **桌面助手** or press `Ctrl + Alt + J` while xSuperAgent is running, even from another app. A small floating bar opens. Click the blue orb to reposition it or drag it freely. If another app holds the shortcut, use the sidebar or tray. Closing the bar leaves your chats and jobs running.

![Floating bar](screens/dock.png)

1. Type and press Enter, or click the microphone. With the bar open, `Ctrl + Alt + Space` starts a short utterance. SenseVoiceSmall runs locally, on demand, with the Windows default microphone.
2. In a parent with at least nine tasks, try `帮我找第 9 项` (find item 9), then `改看第 5 项` (switch to item 5). **带回草稿** adds a reference to the draft. Try `听写，周五核对发票金额` to dictate a note. **转交** lets you edit text before preparing a delegation or discussion.
3. Ask about an error or where to find an action. Choose the target window. Inspect the local preview and drag to crop it. Review the destination and image before **发图提问** (Ask with image) or **发图指示位置** (Point to a location). A pointer does not click. **设置 → 桌面助手** offers a vision test with a generated image of random digits. Image requests never switch to a backup model.
4. For assistance with a click, scroll or text entry, ask for the action and choose **发图获取操作建议** (Request a suggestion). Verify the proposed target, red marker and text before allowing that single step. Approve each image and each action separately. A round permits up to five actions.
5. To fill a local field without sending an image, select an empty input in the preview and use **预览填写** (Preview entry) followed by **确认填写** (Confirm). Only some empty, readable standard Win32 fields are supported. Password, occupied and unreadable fields are rejected. Excel, websites and custom controls may require manual paste.
6. Revise your request before execution. Press `Ctrl + Alt + X` to take over with the bar open, or `Esc` while focused on it. A sent window message cannot be recalled. Check the target app when a result is uncertain. Avoid passwords, payments, submissions, deletion and other consequential actions. Minimized, remote or protected windows may be unavailable.

Desktop progress keeps the latest 100 events under `progress\desktop\进度.md`. It omits audio, screenshots, window titles, instructions and the text entered. Manually copied text goes to the clipboard. Text sent to chat or a batch follows the destination's storage and permission rules.

## Keep conversations moving

- Select a passage in a reply, choose **批注** (Annotate), write your note and preview it before choosing **加入草稿** (Add to draft). Check the draft yourself before sending.
- **设置 → 会话与性能 → 长会话显示** (Long conversations) controls rendering near the reading position and collapsing idle history. When you are back at the latest message, saved older content can collapse after an idle period. Scroll up to expand it again. Active output, typing, text selection and reading older messages keep the current range open.
- Background concurrency starts at two and can be set from one to six. Memory pressure and rate limits slow new starts. Requests already running continue. Minimize to the tray if you want to keep working. Windows notifications are optional and off by default.

| To do this | Use this control |
|---|---|
| Resolve outstanding questions | Review the parent chat alert, then bring the item number back to the chat. For the same answer across several items, select them and use **统一补充**. |
| Ask about existing results | **询问** (Ask) or **只问所选** (Ask about selection). Review the records that will go to the model. |
| Change the scope | **改要求** changes the requested result. **授权** changes permissions. |
| Verify current files | **核对文件依据** compares recorded evidence with files, then lets you filter items that need another review. |
| Continue in a chat | **转到原版续聊** prepares a draft in a new original chat. Edit the material and confirm the workspace before sending. |
| Repeat a workflow | **沿用要求开新批次** reuses the instructions. Review fresh materials and permissions. |
| Recover from a disconnection | Reload the original service in settings. Check progress and actual results before continuing. Review items marked **待核实** individually. |

## Troubleshoot

1. Press `Ctrl + Shift + M` or click **更多 → 标记问题** to mark an incident.
2. After about two minutes, open **设置 → 数据与诊断 → 查看诊断 → 只看附近 → 刷新** (Settings → Diagnostics → Nearby events → Refresh). An immediate export only contains events already collected.
3. Review the preview, then use **导出片段** (Export snippet). The [local viewer](diagnostics.html) and [comparison tool](compare.html) in the extracted ZIP can open these files offline. For a memory comparison, choose two complete process-tree samples.
4. Diagnostics do not upload themselves. Share only approved, reviewed excerpts. A separate `window-errors.log` may be available if the window fails to open. Keep raw logs, credentials, private URLs, chat content and work screenshots out of public issues.

One earlier long conversation test showed a blank chat area on turn 91. The saved conversation reopened successfully, but the cause remains unresolved. Save visible drafts, check running tasks, let important work finish and exit the window and tray. Restart and inspect recent replies and actual effects before resubmitting anything.

## Data and updates

**更多 → 个人数据** (Personal data) gives access to `%LOCALAPPDATA%\PersonalHarness`. Each batch updates `progress\<batch-id>\进度.md` automatically. Save your own notes separately. Markdown and CSV reports in `exports` can include internal data and test output.

Your configured model service receives material you send, including relevant history and possible tool results. The original chat tools, plugins and project tests may access files or the network. Model gateways and system utilities have their own retention policies.

Before updating, exit the window and tray. Back up the old EXE and the entire personal directory. Replace the program, restart and check recent chats, models and progress. Automatic backups do not cover all chat history. To roll back, restore the matching executable and full backup together. Copying the EXE alone does not move personal data.

If runtime components are damaged, `.\SuperAgent.exe --repair` in PowerShell creates a new runtime cache and retains the old cache and personal data. It cannot repair a damaged personal database.

[简体中文](USAGE.md)　|　**English**
