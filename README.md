# Quick Tray

**English** · [한국어](https://github.com/GOODJINC/obsidian-quick-tray/blob/main/README.ko.md)　|　Windows · Obsidian 1.8.7+

Keep Obsidian in the Windows tray and press **Ctrl + Shift + Q** to capture a note from any app.

[Install in Obsidian](https://community.obsidian.md/plugins/quick-tray) · [Latest release](https://github.com/GOODJINC/obsidian-quick-tray/releases/latest)

![Quick Tray menu and quick note editor](assets/screenshot.png)

## Save your first note

1. In Obsidian, go to **Settings → Community plugins**. Search for **Quick Tray**, then install and enable it.
2. Press **Ctrl + Shift + Q** and enter a title and a note.
3. Press **Ctrl + Enter**. Obsidian saves the note in your vault’s **Quick Notes** folder and opens it.

> To keep Obsidian hidden after saving, turn off **Settings → Quick Tray → Open created note**.

## Tray and shortcuts

By default, clicking **X** keeps Obsidian running in the tray. Look for its icon near the Windows clock. Click **∧** if the icon is hidden.

| Action | Default shortcut |
| --- | --- |
| Write a quick note | `Ctrl + Shift + Q` |
| Search your vault | `Ctrl + Shift + K` |
| Show or hide Obsidian | `Ctrl + Shift + O` |

**Left-click** the icon to show or hide Obsidian. **Right-click** to write a note, search, restart, or quit. Shortcuts stop working when you quit Obsidian.

## Customize Quick Tray

<details>
<summary><strong>How do I organize notes by year and month?</strong></summary>

In **Settings → Quick Tray**, try these two values.

| Setting | Example |
| --- | --- |
| Quick note location | `Quick Notes/{{year}}/{{month}}` |
| Quick note filename pattern | `{{date}} - {{title}}` |

**Example path**　`Quick Notes/2026/03/2026-03-05 - Meeting.md`

Click a button below either field to insert a token. Check **Save path preview** to see the result.

| Value | Tokens | Example |
| --- | --- | --- |
| Year, month, day | `{{year}}` · `{{month}}` · `{{day}}` | 2026 · 03 · 05 |
| Hour, minute, second | `{{hour}}` · `{{minute}}` · `{{second}}` | 14 · 35 · 09 |
| Date | `{{date}}` | 2026-03-05 |
| Time | `{{time}}` | 14-35 |
| Timestamp | `{{timestamp}}` | 20260305143509 |
| Title (filename only) | `{{title}}` | Meeting |

Quick Tray uses the local time when you save, creates missing folders, and adds a number to duplicate filenames to preserve the original.

</details>

<details>
<summary><strong>How do I change a shortcut or fix a conflict?</strong></summary>

Make sure Obsidian is running. In **Settings → Quick Tray → Global hotkeys**, click a shortcut and press the new keys. Press `Esc` to cancel or click `×` to clear it.

Choose a combination that no other app or vault uses. Hover over the tray icon to see the vault name. Right-click to see the destination folder.

</details>

<details>
<summary><strong>Can I open the Quick Switcher instead of Search?</strong></summary>

Go to **Settings → Quick Tray → Quick search action** and select **Quick switcher**. Press `Ctrl + Shift + K` to find and open a file by name.

</details>

<details>
<summary><strong>How do I install or update manually?</strong></summary>

1. Download `main.js`, `manifest.json`, and `styles.css` from **Assets** in the [latest release](https://github.com/GOODJINC/obsidian-quick-tray/releases/latest).
2. Quit Obsidian. Copy the three files into `.obsidian/plugins/quick-tray/` inside your vault. Create the folder if needed.
3. Reopen Obsidian and enable Quick Tray under **Community plugins**.

When updating, keep `data.json` to preserve your settings.

</details>
