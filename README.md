# OpenChamber Personal

English · [简体中文](README.zh-CN.md) · [Windows x64 releases](https://github.com/an-shi/openchamber/releases/latest)

This fork of [OpenChamber](https://github.com/openchamber/openchamber) puts the active project’s files beside your sessions and gives the editor the full workspace. Its Git panel lets you commit part of a file, amend the last commit and trace a change across branches.

[Files](#file-workspace) · [Staging](#selective-commits) · [Amend](#amend-the-last-commit) · [History](#commit-history) · [Run project](#run-project) · [CLI actions](#cli-actions)

## File workspace

Click a file in **Files** in the left sidebar. The editor fills the main area in one step, with your open files in the window header. You can also open **Files** from the right toolbar.

![The relay-desk project tree beside a full-height editor, with client.ts, retry.test.ts and retry.ts in the window header](docs/references/personal/files-en.png)

In the example, `client.ts` and `retry.test.ts` stay open while you preview `retry.ts`.

| Action | Result |
| --- | --- |
| Single-click a file | Its name appears in italics. The next preview replaces this tab. |
| Double-click a file | The tab stays open as you preview other files. |
| Click a file tab | Open that file directly from chat or another file. The tree highlights its row. |
| Click the chat title or back arrow | Return to the conversation. The file tabs stay beside the title, with unsaved edits intact. |

<img src="docs/references/personal/chat-strip-en.png" width="538" alt="Back in chat, the three file tabs stay beside the selected conversation">

### Put the file tree where you want it

Open **Customize sections** at the top of the sidebar. In **Sidebar sections**, drag **Files** to change its position. The example places it between **In work** and **Projects**.

<img src="docs/references/personal/sections-en.png" width="716" alt="Sidebar sections with Files enabled between In work and Projects">

The tree follows the selected session’s project or worktree. Switch sessions to browse a different root. Use **Search files** to find a file under the current root.

Turn **Files** off in **Sidebar sections** to move the tree beside the editor. You can still open the workspace from the right toolbar and resize the tree by dragging its divider.

<details>
<summary>See the tree beside the editor</summary>

![The same three tabs stay open with the file tree on the right and sessions on the left](docs/references/personal/beside-en.png)

The tree is on the right in this example. Use its pane button in the top right to hide the tree while reading a long line. Click it again to bring the tree back.

</details>

## Selective commits

Open **Git** and expand the panel. Click a file name to inspect its diff. Use the checkbox beside it to stage or unstage changes. To match the screenshot, choose **Tree view** under **Git preferences → Changes view**.

![Two staged files and four working changes. The selected retry.ts diff shows the new delay cap and a checked hunk.](docs/references/personal/staging-en.png)

Here, `retry.ts` appears twice. The delay cap is under **Staged**. A separate edit to handle HTTP 429 is still under **Changes**. You can commit the cap and its test together and leave the 429 change for later.

1. Check a folder to stage its changes, a file to stage that file, or a checkbox in the diff to stage just one hunk.
2. Review **Staged**. Uncheck an item there to move it out of the commit while keeping the edit on disk.
3. Enter a message. Choose **Commit** or press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> (on macOS, <kbd>⌘</kbd> + <kbd>Enter</kbd>) to commit locally. Choose **Commit and push** to push after committing. If the push fails, the local commit is still there.

### Compare changes at the available width

With **Diff layout** set to **Dynamic**, the Git panel shows the old and new code side by side when wide and in a single column when narrow. The file toolbar lets you override the layout for one file.

Use the arrows beside **1 / 2** to move between differences. The other controls hide whitespace changes, highlight changed words and wrap long lines.

## Amend the last commit

If you missed a test or need to fix a commit message, open the commit form and turn on **Amend**. It loads the last commit’s message and keeps your regular draft separate.

- To change **only the message**, unstage every change, edit the message and click **Commit**.
- To **include a missed change**, stage the missing file or hunk, check the message and click **Commit**.

<img src="docs/references/personal/amend-en.png" width="480" alt="Amend confirmation naming the main branch and the short commit ID">

Check the branch and short ID before confirming. Amending replaces the previous commit and changes its ID. Coordinate with collaborators if you’ve already pushed it. If the branch or its tip has changed since you opened the form, the amendment is blocked. Reopen **Amend** to review the new target. Turn it off to return to your earlier draft.

## Commit history

In **Git**, open the change mode menu and choose **Commit log**. Expand the panel to see branches, commits and the selected commit’s files together.

![The wide commit log with All branches selected, filters above the list and four changed files on the right](docs/references/personal/history-en.png)

Suppose you want to know who changed the maximum number of attempts for an inbox request.

1. Select **All branches** or a specific branch on the left. This changes the history you see and leaves your working branch in place.
2. Enter `retry` or a short commit ID in **Text or hash**. Expand **Author · Since · File path** to narrow the result to `Riley Chen` and `src/api/client.ts`. The filters apply to history before it is split into pages.
3. Select **Set retry defaults for the inbox**. Click `client.ts` on the right to see its diff. **Back to commits** returns to your filtered list.

In this example, Riley Chen changed `attempts` from 4 to 3, including the initial request. The diff also shows that the delay before the first retry went from 250 ms to 200 ms.

![The selected client.ts diff shows the attempt limit and the initial delay changing on lines 15 and 16](docs/references/personal/change-en.png)

In a narrow panel, the branch picker sits above the list. Select a commit and then a file to view the same diff.

### Follow a branch and return to your filters

Switch to **Graph** to see how branches diverge and merge. Select a commit to inspect its files on the right. In the example, the `feat/labels` commit added `Label.tsx` and `labels.ts`.

![The graph highlights a commit on feat/labels and shows both files it added](docs/references/personal/graph-en.png)

Graph search highlights matches among the loaded commits. Use <kbd>Enter</kbd> and <kbd>Shift</kbd> + <kbd>Enter</kbd> to move between matches. Switch back to **List** to restore your branch and filters.

These screenshots show the `personal` branch. The [2.10.2 Windows release](https://github.com/an-shi/openchamber/releases/tag/personal-2.10.2-561958d52) predates the **List** and **Graph** switch.

## Run project

Open **Run project** from the right toolbar and select **Analyze**. AI uses file and script names to find commands for starting, testing, building and packaging the project. If AI is unavailable, the panel lists commands it finds locally.

<img src="docs/references/personal/run-en.png" width="680" alt="Run project lists 4 locally detected commands for a React project. The dev task is running.">

Review a command before running it. Select the terminal icon next to a running task to see its output. You can restart or stop the task from either the panel or the terminal.

<img src="docs/references/personal/run-output.png" width="640" alt="The npm run dev terminal shows Relay Desk watching for changes in src, with restart and stop controls in the toolbar.">

If a command fails, select **Repair command** to diagnose the failure. Review any updated command before running it again.

## CLI actions

![CLI output listing model actions and the input fields for models.search](docs/references/personal/cli-actions.png)

Use `control list` offline to find actions by name prefix. With OpenChamber running, use `control call` to pass JSON arguments. These commands list the model search action and request up to 5 models available in the current directory.

```sh
openchamber control list models.search --json
openchamber control call models.search --input '{"limit":5}' --json
```

Use `--input-stdin` to read JSON from a script. See the [PowerShell example for creating a session](packages/web/README.md#delegate-work-from-another-local-coding-agent).
