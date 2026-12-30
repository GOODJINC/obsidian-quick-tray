# Quick Tray

English | [한국어](https://github.com/GOODJINC/obsidian-quick-tray/blob/main/README.ko.md)

Quick Tray keeps Obsidian available from the system tray and adds quick note/search actions.

Community plugin: https://community.obsidian.md/plugins/quick-tray

![Quick Tray overview showing the tray menu and quick note editor](assets/screenshot.png)

## Features

- Hide Obsidian to the tray instead of quitting.
- Open, hide, restart, or quit Obsidian from the tray menu.
- Create a quick note from the tray or a global shortcut.
- Open Obsidian Search or Quick Switcher from the tray or a global shortcut.
- Choose what tray icon left-click does.
- Configure quick note folder, filename pattern, shortcuts, and tray icon.
- English by default, Korean when Obsidian language is Korean.

## Default Shortcuts

- Quick note: `Ctrl+Shift+Q`
- Quick search: `Ctrl+Shift+K`
- Open/hide Obsidian: `Ctrl+Shift+O`

Global shortcuts work across Windows while Obsidian is running. Click a shortcut in settings and press the new combination. Press Esc to cancel or click × to clear.

Press Ctrl + Enter to save a quick note. With **Open created note** enabled, saving brings Obsidian to the front even from the tray. Turn it off to keep the vault hidden when saving from the detached window.

## Quick note folders and filenames

Set the folder to `Quick Notes/{{year}}/{{month}}` and the filename to `{{day}}`. On March 5, 2026 the first note is saved as `Quick Notes/2026/03/05.md`. The next becomes `05 2.md`, preserving the original.

Click a token below either field to insert it at the cursor. The preview uses a sample title and the current local time. Duplicate numbers are assigned on save.

| Token | Format | Example |
| --- | --- | --- |
| `{{year}}` | YYYY | 2026 |
| `{{month}}` | MM | 03 |
| `{{day}}` | DD | 05 |
| `{{hour}}` | HH (24-hour) | 14 |
| `{{minute}}` | mm | 35 |
| `{{second}}` | ss | 09 |
| `{{date}}` | YYYY-MM-DD | 2026-03-05 |
| `{{time}}` | HH-mm | 14-35 |
| `{{timestamp}}` | YYYYMMDDHHmmss | 20260305143509 |
| `{{title}}` | Note title (filename pattern only) | Meeting |

Use / for subfolders relative to the vault. A filename pattern such as `{{year}}/{{month}}/{{date}}.md` also creates missing folders. The .md extension is optional. Defaults are unchanged. Check the preview if your settings previously used a date token as literal text. Existing notes stay in place.

## Installation

Install Quick Tray from Obsidian's community plugin browser:

1. Open `Settings`.
2. Go to `Community plugins`.
3. Search for `Quick Tray`.
4. Install and enable the plugin.

You can also open the plugin listing directly:

https://community.obsidian.md/plugins/quick-tray

## Manual Install

1. Run `npm install`.
2. Run `npm run build`.
3. Copy `main.js`, `manifest.json`, and `styles.css` to:

```text
VaultFolder/.obsidian/plugins/quick-tray/
```

4. Enable `Quick Tray` in Obsidian community plugins.

## Using multiple vaults

Hover over the tray icon to see the vault name. The menu and note window show the configured folder. For example, `Quick Notes{{time}}` becomes `Quick Notes10-19` at 10:19. The actual folder is calculated when you save. Assign different global shortcuts to each vault. If two vaults request the same shortcut, the first registration keeps it. A notice identifies the vault that could not register it.

## Known limitations

- Quick Tray is designed for Windows desktop environments.
- Global shortcuts may fail to register when a shortcut is already in use or restricted by Electron or Windows.
- Quick Tray works only while Obsidian is running. It cannot start or control Obsidian after the application has been fully quit.

## Notes

By default, Quick Tray uses the current Obsidian app icon for the tray icon. The Obsidian logo remains the property of the Obsidian project.
