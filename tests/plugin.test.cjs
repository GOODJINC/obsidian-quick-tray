const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { EventEmitter } = require("node:events");
const tick = () => new Promise(resolve => setImmediate(resolve));
const bundle = readFileSync("main.js", "utf8");

// Exercise the production bundle without touching an Obsidian vault or OS shortcuts.
async function setup(settings = {}, electron = {}, vaultName = "", ui = {}) {
	const messages = [], files = new Map(), folders = new Set(), errors = [];
	const keyboard = new EventTarget();
	const obsidian = {
		Platform: { isWin: ui.windows ?? true },
		Setting: class {
			constructor(container) {
				container.settings.push(this);
				this.buttons = [];
				this.controlEl = { addClass() {}, createEl: () => {
					const button = Object.assign(new EventTarget(), {
						ownerDocument: { defaultView: keyboard }, focus() {}, setAttribute() {},
						classList: { add() {}, remove() {} }
					});
					this.buttons.push(button);
					return button;
				} };
				this.settingEl = { parentElement: container, addClass() {}, createDiv: container.createDiv };
			}
			setName(name) { this.name = name; return this; }
			setDesc(desc) { this.desc = desc; return this; }
			setHeading() { this.heading = true; return this; }
			addToggle() { return this; }
			addDropdown() { return this; }
			addText(init) {
				const input = this.input = new EventTarget();
				input.focus = () => {};
				input.setRangeText = (text, start, end) => {
					input.value = input.value.slice(0, start) + text + input.value.slice(end);
				};
				init({
					inputEl: input,
					setPlaceholder() { return this; },
					setValue(value) { input.value = value; return this; },
					onChange(fn) { input.addEventListener("input", () => fn(input.value)); }
				});
				return this;
			}
		},
		Plugin: class {
			async loadData() { return settings; }
			async saveData(value) { this.saved = { ...value }; }
			addCommand() {}
			addSettingTab(tab) { this.tab = tab; }
		},
		PluginSettingTab: class {},
		Modal: class { open() { this.visible = true; } },
		Notice: class { constructor(text) { messages.push(text); } },
		getLanguage: () => ui.language ?? "ko",
		normalizePath: path => path.replace(/^\/+|\/+$/g, "")
	};
	const host = Object.assign(new EventTarget(), { setTimeout, clearTimeout, require: () => ({ remote: electron }) });
	const mod = { exports: {} };
	new Function("module", "require", "window", "console", "activeDocument", bundle)(
		mod, () => obsidian, host, { error: (...args) => errors.push(args) }, ui.document);
	const plugin = new mod.exports.default();
	plugin.app = {
		vault: {
			getName: () => vaultName, getAbstractFileByPath: path => files.has(path) || folders.has(path),
			createFolder: async path => folders.add(path),
			create: async (path, content) => {
				if (path.includes("/")) assert.ok(folders.has(path.slice(0, path.lastIndexOf("/"))));
				assert.ok(!files.has(path));
				files.set(path, content);
				return { path };
			}
		},
		workspace: { getLeaf: () => ({ openFile: async () => {} }) }
	};
	await plugin.onload();
	return { plugin, messages, files, folders, errors, keyboard, host, Setting: obsidian.Setting };
}

test("defaults and existing settings survive loading", async () => {
	const { plugin } = await setup({ quickSearchMode: "quick-switcher", closeToTray: false });
	assert.equal(plugin.settings.quickSearchMode, "quick-switcher");
	assert.equal(plugin.settings.closeToTray, false);
	assert.equal(plugin.settings.quickNoteHotkey, "Ctrl+Shift+Q");
	assert.equal(plugin.buildNotePath("회의/메모", new Date(2026, 0, 1, 5, 7)), "Quick Notes/2026-01-01 05-07 - 회의 메모.md");
});

test("date tokens use local time at year boundaries and on leap day", async () => {
	const { plugin } = await setup({ quickNoteFolder: "Q/{{year}}/{{month}}", quickNoteNamePattern: "{{day}}/{{date}} {{timestamp}}.md" });
	assert.equal(plugin.buildNotePath("", new Date(2024, 1, 29, 0, 1, 2)), "Q/2024/02/29/2024-02-29 20240229000102.md");
	assert.equal(plugin.buildNotePath("", new Date(2027, 0, 1)), "Q/2027/01/01/2027-01-01 20270101000000.md");
});

test("issue #1 creates nested folders and numbers duplicates", async () => {
	const { plugin, files, folders } = await setup({ quickNoteFolder: "quicknotes directory", quickNoteNamePattern: "{{year}}/{{month}}/{{day}}.md" });
	const { path } = await plugin.createQuickNote("메모", "본문");
	assert.match(path, /^quicknotes directory\/\d{4}\/\d{2}\/\d{2}\.md$/);
	assert.equal(folders.size, 3);
	assert.equal(files.get(path), "# 메모\n\n본문\n");
	assert.equal((await plugin.createQuickNote("다음", "")).path, path.replace(".md", " 2.md"));
});

test("root folder, literal title and safe path handling", async () => {
	const { plugin } = await setup({ quickNoteFolder: "", quickNoteNamePattern: "{{title}}.MD" });
	assert.equal(plugin.buildNotePath("$&/a"), "$& a.md");
	plugin.settings.quickNoteFolder = "../outside";
	await assert.rejects(plugin.createQuickNote("test", ""));
});

test("a failed open still reports successful storage once", async () => {
	const { plugin, messages, files } = await setup();
	plugin.app.workspace.getLeaf = () => ({ openFile: async () => { throw Error("open"); } });
	await plugin.createQuickNote("메모", "");
	assert.equal(files.size, 1);
	assert.equal(messages.length, 1);
	assert.match(messages[0], /저장했지만/);
});

test("tray failure leaves close handling untouched", async () => {
	const win = new EventEmitter();
	await setup({}, { getCurrentWindow: () => win, Menu: {}, nativeImage: { createFromDataURL() {} },
		Tray: class { constructor() { throw Error("tray"); } } });
	assert.equal(win.listenerCount("close"), 0);
});

test("working tray intercepts close and unload removes the handler", async () => {
	const win = new EventEmitter();
	let hidden = false;
	win.hide = () => { hidden = true; };
	const { plugin } = await setup({}, { getCurrentWindow: () => win, Menu: { buildFromTemplate: items => items },
		nativeImage: { createFromDataURL() {} }, Tray: class {} });
	win.emit("close", { preventDefault() {} });
	assert.ok(hidden);
	plugin.onunload();
	assert.equal(win.listenerCount("close"), 0);
});

class NoteWindow extends EventEmitter {
	constructor(options) {
		super();
		this.options = options;
		this.requests = [];
		this.webContents = Object.assign(new EventEmitter(), {
			setWindowOpenHandler: handler => { this.openHandler = handler; },
			executeJavaScript: source => new Promise(resolve => this.requests.push({ source, resolve }))
		});
	}
	loadURL(url) { this.url = url; return Promise.resolve(); }
	close() { this.emit("closed"); }
}

test("failed window load opens the internal editor", async () => {
	const { plugin } = await setup({}, { BrowserWindow: class extends NoteWindow {
		loadURL() { return Promise.reject(Error("load")); }
	} });
	plugin.openQuickNoteModal();
	await tick();
	assert.equal(plugin.quickNoteWindow, null);
	assert.ok(plugin.quickNoteModal.visible);
});

test("double submission is ignored and a failed save can be retried", async () => {
	const { plugin, files } = await setup({}, { BrowserWindow: NoteWindow });
	plugin.openQuickNoteModal();
	const win = plugin.quickNoteWindow;
	await tick();
	const submit = () => win.requests.at(-1).resolve({ title: "A", body: "B" });
	const create = plugin.app.vault.create;

	plugin.app.vault.create = async () => { throw Error("write"); };
	submit();
	await tick();
	assert.equal(win.requests.length, 2);
	assert.equal(plugin.quickNoteWindow, win);
	plugin.app.vault.create = create;
	submit();
	submit();
	await tick();
	assert.equal(files.size, 1);
	assert.equal(plugin.quickNoteWindow, null);
});

test("shortcut conflict restores the previous binding and reports failure", async () => {
	const keys = new Set();
	const { plugin, messages } = await setup({}, { globalShortcut: {
		register: key => key !== "Ctrl+X" && !!keys.add(key), unregister: key => keys.delete(key)
	} });
	await plugin.changeHotkey("quickNoteHotkey", "Ctrl+X");
	assert.ok(keys.has("Ctrl+Shift+Q"));
	assert.match(messages.at(-1), /Ctrl\+X/);
	await plugin.changeHotkey("quickNoteHotkey", "Ctrl+Shift+K");
	assert.equal(plugin.settings.quickNoteHotkey, "Ctrl+Shift+Q");
	await plugin.changeHotkey("quickNoteHotkey", "Ctrl+Z");
	assert.equal(plugin.saved.quickNoteHotkey, "Ctrl+Z");
	assert.ok(keys.has("Ctrl+Z"));
});

test("token buttons update the saved folder and preview without creating files", async () => {
	const { plugin, files } = await setup({ quickNoteFolder: "Inbox/", quickNoteNamePattern: "{{day}}" });
	const rows = [], sections = [], settings = [];
	function createDiv({ cls, text }) {
		if (cls === "quick-tray-tokens") {
			const buttons = {};
			rows.push(buttons);
			return { createEl: (_, { attr }) => buttons[attr.title] = new EventTarget() };
		}
		if (cls === "quick-tray-intro") sections.push(text);
		return { createDiv, createEl() {}, settings };
	}
	plugin.tab.containerEl = { settings, empty() {}, createDiv };
	plugin.tab.display();
	assert.equal(sections.length, 3);
	assert.equal(rows[0]["{{title}}"], undefined);
	assert.ok(rows[1]["{{title}}"]);
	for (const row of rows) for (const key of ["hour", "minute", "second"]) assert.ok(row["{{" + key + "}}"]);
	rows[0]["{{year}}"].dispatchEvent(new Event("click"));
	assert.equal(plugin.saved.quickNoteFolder, "Inbox/{{year}}");
	const preview = plugin.tab.containerEl.settings.find(item => item.name === "저장 경로 미리보기");
	assert.match(preview.desc, /^Inbox\/\d{4}\/\d{2}\.md$/);
	assert.equal(files.size, 0);
});

test("detached editor locks on submit and re-enables with the draft after failure", async () => {
	const { plugin } = await setup({}, { BrowserWindow: NoteWindow });
	plugin.openQuickNoteModal();
	await tick();
	const source = plugin.quickNoteWindow.requests[0].source;
	const controls = {};
	const doc = new EventTarget();
	doc.getElementById = id => controls[id] ??= Object.assign(new EventTarget(), { value: id, dataset: {}, focus() {} });
	const listen = new Function("document", "return " + source);
	const result = listen(doc);
	controls.submit.onclick();
	assert.equal(controls.submit.onclick, null);
	assert.deepEqual(await result, { title: "title", body: "body" });
	assert.ok(controls.body.readOnly);
	const retry = listen(doc);
	controls.cancel.onclick();
	assert.equal(await retry, null);
	assert.equal(controls.submit.disabled, false);
	assert.equal(controls.body.value, "body");
	assert.equal(controls.body.readOnly, false);
});

test("internal editor rejects double clicks and retains text after failure", async () => {
	const { plugin } = await setup();
	plugin.openQuickNoteModal();
	const modal = plugin.quickNoteModal;
	Object.assign(modal, { titleInput: { value: "A" }, bodyInput: { value: "B" }, submitButton: {} });
	let attempts = 0;
	plugin.app.vault.create = async () => { attempts++; throw Error("write"); };
	await Promise.all([modal.submit(), modal.submit()]);
	assert.equal(attempts, 1);
	assert.equal(modal.submitButton.disabled, false);
	assert.equal(modal.bodyInput.value, "B");
});

test("open after saving restores a minimized tray window and focuses it", async () => {
	const calls = [];
	const win = { show: () => calls.push("show"), isMinimized: () => true,
		restore: () => calls.push("restore"), focus: () => calls.push("focus") };
	const { plugin } = await setup({ closeToTray: false }, { getCurrentWindow: () => win });
	plugin.app.workspace.getLeaf = () => ({ openFile: async () => calls.push("open") });
	await plugin.createQuickNote("open", "");
	assert.deepEqual(calls, ["open", "show", "restore", "focus"]);
	plugin.settings.openCreatedNote = false;
	await plugin.createQuickNote("hidden", "");
	assert.equal(calls.length, 4);
});

test("when editor has focus, open the vault window, not the detached editor", async () => {
	let focused = false;
	const main = { focus() { focused = true; } };
	class Editor extends NoteWindow {
		static getFocusedWindow() { return plugin.quickNoteWindow; }
		static getAllWindows() { return [plugin.quickNoteWindow, main]; }
	}
	const { plugin } = await setup({ closeToTray: false }, { BrowserWindow: Editor });
	plugin.openQuickNoteModal();
	assert.match(decodeURIComponent(plugin.quickNoteWindow.url), /Ctrl \+ Enter를 눌러 저장/);
	await plugin.createQuickNote("open", "");
	assert.ok(focused);
});

test("record hotkeys, reject duplicates, cancel with Esc, blur, clear and reassign", async () => {
	const keys = new Set();
	const { plugin, keyboard } = await setup({}, { globalShortcut: {
		register: key => !!keys.add(key), unregister: key => keys.delete(key)
	} });
	const settings = [];
	function createDiv() { return { createDiv, createEl: () => new EventTarget(), settings }; }
	plugin.tab.containerEl = { settings, empty() {}, createDiv };
	plugin.tab.display();
	const [edit, clear] = settings.at(-3).buttons;
	const press = (code, options = {}) => keyboard.dispatchEvent(Object.assign(new Event("keydown"), { code, key: code, ...options }));
	edit.onclick();
	assert.equal(keys.size, 0);
	press("Escape");
	assert.equal(keys.size, 3);
	edit.onclick();
	edit.dispatchEvent(new Event("blur"));
	assert.equal(keys.size, 3);
	edit.onclick();
	press("KeyK", { ctrlKey: true, shiftKey: true });
	await tick();
	assert.ok(keys.has("Ctrl+Shift+Q"));
	edit.onclick();
	press("ControlLeft", { ctrlKey: true });
	press("KeyP", { ctrlKey: true, altKey: true, key: "ㅔ" });
	await tick();
	assert.ok(keys.has("Ctrl+Alt+P"));
	assert.equal(plugin.saved.quickNoteHotkey, "Ctrl+Alt+P");
	await clear.onclick();
	assert.equal(keys.size, 2);
	edit.onclick();
	press("F9");
	await tick();
	assert.ok(keys.has("F9"));
	edit.onclick();
	plugin.tab.hide();
	assert.equal(keys.size, 3);
});

test("tray click actions toggle visibility, search, switch files and reuse the note window", async () => {
	const commands = [];
	let visible = true, tray;
	const win = { isVisible: () => visible, show() { visible = true; }, hide() { visible = false; } };
	const { plugin, messages } = await setup({}, {
		Tray: class extends EventEmitter { constructor() { super(); tray = this; } },
		Menu: { buildFromTemplate: items => items }, nativeImage: { createFromDataURL() {} },
		getCurrentWindow: () => win, BrowserWindow: NoteWindow
	});
	plugin.app.commands = { executeCommandById(id) { commands.push(id); return true; } };
	tray.emit("click");
	assert.equal(visible, false);
	plugin.settings.trayClickAction = "quick-search";
	tray.emit("click");
	assert.equal(visible, true);
	plugin.settings.quickSearchMode = "quick-switcher";
	tray.emit("click");
	assert.deepEqual(commands, ["global-search:open", "switcher:open"]);
	plugin.app.commands = {};
	tray.emit("click");
	assert.equal(messages.length, 1);
	plugin.settings.trayClickAction = "quick-note";
	tray.emit("click");
	const first = plugin.quickNoteWindow;
	assert.ok(first);
	tray.emit("click");
	assert.equal(plugin.quickNoteWindow, first);
});

test("tray menu quit and restart allow actual window closure", async () => {
	for (const restart of [false, true]) {
		const calls = [], win = new EventEmitter();
		let menu;
		await setup({}, {
			getCurrentWindow: () => win,
			app: { quit: () => calls.push("quit"), relaunch: () => calls.push("restart"), exit: code => calls.push(code) },
			Tray: class { setContextMenu(items) { menu = items; } },
			Menu: { buildFromTemplate: items => items }, nativeImage: { createFromDataURL() {} }
		});
		menu.find(item => item.label === (restart ? "옵시디언 재실행" : "옵시디언 종료")).click();
		win.emit("close", { preventDefault: () => calls.push("blocked") });
		assert.deepEqual(calls, restart ? ["restart", "quit"] : ["quit"]);
	}
});

test("unload releases only this plugin's shortcuts and destroys tray and note window", async () => {
	let destroyed = false, closed = false;
	const keys = new Set(["Ctrl+F1"]);
	const { plugin } = await setup({}, {
		Tray: class { destroy() { destroyed = true; } },
		Menu: { buildFromTemplate: items => items }, nativeImage: { createFromDataURL() {} },
		BrowserWindow: NoteWindow,
		globalShortcut: { register: key => !!keys.add(key), unregister: key => keys.delete(key) }
	});
	assert.equal(keys.size, 4);
	plugin.openQuickNoteModal();
	plugin.quickNoteWindow.on("closed", () => { closed = true; });
	plugin.onunload();
	assert.ok(closed && destroyed);
	assert.deepEqual([...keys], ["Ctrl+F1"]);
});

test("release version and minimum Obsidian version agree across metadata", () => {
	const manifest = require("../manifest.json");
	assert.equal(manifest.version, require("../package.json").version);
	assert.equal(manifest.version, require("../package-lock.json").version);
	assert.equal(require("../versions.json")[manifest.version], manifest.minAppVersion);
});

function desktop(win) {
	return {
		getCurrentWindow: () => win, app: new EventEmitter(), autoUpdater: new EventEmitter(),
		Menu: { buildFromTemplate: items => items }, nativeImage: { createFromDataURL() {} },
		Tray: class {
			setToolTip(text) { this.tip = text; }
			setContextMenu(items) { this.items = items; }
			setImage() { this.updated = true; }
		}
	};
}

test("sandbox forbids Node integration, popups, external navigation and webviews", async () => {
	const { plugin } = await setup({}, { BrowserWindow: NoteWindow });
	plugin.openQuickNoteModal();
	const win = plugin.quickNoteWindow;
	const prefs = win.options.webPreferences;
	assert.equal(prefs.nodeIntegration, false);
	assert.ok(prefs.sandbox && prefs.contextIsolation && prefs.webSecurity);
	assert.equal(prefs.webviewTag, false);
	assert.equal(prefs.navigateOnDragDrop, false);
	assert.equal(win.openHandler().action, "deny");
	const html = decodeURIComponent(win.url);
	assert.ok(html.includes("default-src 'none'"));
	assert.doesNotMatch(html, /<script|ipcRenderer|require\(/);
	for (const event of ["will-navigate", "will-redirect", "will-attach-webview"]) {
		let blocked = false;
		win.webContents.emit(event, { preventDefault: () => { blocked = true; } });
		assert.ok(blocked);
	}
});

test("discard late results from a closed editor and ignore cancel", async () => {
	const { plugin, files } = await setup({}, { BrowserWindow: NoteWindow });
	plugin.openQuickNoteModal();
	await tick();
	const old = plugin.quickNoteWindow;
	old.close();
	plugin.openQuickNoteModal();
	await tick();
	old.requests[0].resolve({ title: "stale", body: "old" });
	plugin.quickNoteWindow.requests[0].resolve(null);
	await tick();
	assert.equal(files.size, 0);
	assert.equal(plugin.quickNoteWindow, null);
});

test("quit, update and Windows session signals bypass hiding and clean up subscriptions", async () => {
	for (const [source, event] of [["app", "before-quit"], ["autoUpdater", "before-quit-for-update"],
		["win", "query-session-end"], ["win", "session-end"]]) {
		const win = new EventEmitter();
		const api = desktop(win);
		const { plugin, host } = await setup({}, api);
		const emitter = source === "win" ? win : api[source];
		emitter.emit(event);
		win.emit("close", { preventDefault: () => assert.fail(event) });
		assert.ok(host.dispatchEvent(new Event("beforeunload", { cancelable: true })));
		plugin.onunload();
		assert.equal(emitter.listenerCount(event), 0);
	}
});

test("normal reload is allowed, only a close request guards unload, toggling keeps the same tray", async () => {
	const win = new EventEmitter();
	const { plugin, host } = await setup({}, desktop(win));
	const tray = plugin.tray;
	const unload = () => host.dispatchEvent(new Event("beforeunload", { cancelable: true }));
	assert.ok(unload());
	win.emit("close", {});
	assert.equal(unload(), false);
	assert.ok(unload());
	plugin.settings.closeToTray = false;
	plugin.refreshCloseBehavior();
	assert.equal(win.listenerCount("close"), 0);
	plugin.settings.closeToTray = true;
	plugin.refreshCloseBehavior();
	assert.equal(win.listenerCount("close"), 1);
	plugin.refreshIcon();
	assert.ok(tray.updated);
	assert.equal(plugin.tray, tray);
});

test("vault-specific windows, menus and shortcut ownership stay independent", async () => {
	const keys = new Map();
	const globalShortcut = {
		register(key, fn) { keys.set(key, fn); return true; },
		isRegistered: key => keys.has(key),
		unregister: key => keys.delete(key)
	};
	const first = new EventEmitter(), second = new EventEmitter();
	let current = first;
	const api = { ...desktop(first), globalShortcut, getCurrentWindow: () => current };
	const a = await setup({}, api, "Work");
	const binding = keys.get("Ctrl+Shift+Q");
	current = second;
	const b = await setup({}, api, "Home");
	assert.match(a.plugin.tray.tip, /Work/);
	assert.match(b.plugin.tray.tip, /Home/);
	assert.equal(b.plugin.tray.items[0].label, "Quick Notes");
	assert.match(b.messages[0], /Home/);
	assert.equal(keys.get("Ctrl+Shift+Q"), binding);
	let focused;
	first.focus = () => { focused = first; };
	second.focus = () => { focused = second; };
	a.plugin.showWindow();
	assert.equal(focused, first);
	b.plugin.onunload();
	assert.equal(keys.size, 3);
	a.plugin.onunload();
	assert.equal(keys.size, 0);
	assert.equal(first.listenerCount("close"), 0);
});

test("ambiguous window lists never select the focused vault by guesswork", async () => {
	const wrong = { show() { assert.fail("other vault"); } };
	const { plugin } = await setup({}, { BrowserWindow: { getAllWindows: () => [wrong, {}], getFocusedWindow: () => wrong } });
	plugin.showWindow();
	assert.equal(plugin.getWindow(), null);
});

test("folder and filename use the same local clock, including padded hour, minute and second", async () => {
	const { plugin } = await setup({ quickNoteFolder: "Quick Notes{{time}}", quickNoteNamePattern: "{{hour}}-{{minute}}-{{second}}" }, {}, "Notes");
	const now = new Date(2026, 11, 30, 10, 19, 4);
	assert.equal(plugin.destination(now), "Quick Notes10-19");
	assert.equal(plugin.buildNotePath("A", now), "Quick Notes10-19/10-19-04.md");
	plugin.settings.quickNoteFolder = "{{hour}}/{{minute}}/{{second}}";
	assert.equal(plugin.buildNotePath("A", new Date(2026, 11, 31, 0, 2, 3)), "00/02/03/00-02-03.md");
	plugin.settings.quickNoteFolder = "";
	assert.equal(plugin.destination(now), "Notes");
});

test("right-click resolves current location and refreshes an open editor without losing its contents", async () => {
	class Tray extends EventEmitter {
		popUpContextMenu(menu) { this.popup = menu; }
	}
	class Editor extends NoteWindow {
		setTitle(value) { this.title = value; }
	}
	const { plugin } = await setup({ quickNoteFolder: "Quick Notes{{time}}" },
		{ ...desktop(new EventEmitter()), Tray, BrowserWindow: Editor }, "Notes");
	plugin.tray.emit("right-click");
	assert.match(plugin.tray.popup[0].label, /^Quick Notes\d\d-\d\d$/);
	plugin.openQuickNoteModal();
	await tick();
	const editor = plugin.quickNoteWindow;
	assert.match(editor.title, /^빠른 노트 작성 — Quick Notes\d\d-\d\d$/);
	plugin.settings.quickNoteFolder = "Inbox/{{second}}";
	plugin.refreshDestination();
	plugin.tray.emit("right-click");
	assert.match(plugin.tray.popup[0].label, /^Inbox\/\d\d$/);
	assert.match(editor.title, /Inbox\/\d\d$/);
	assert.equal(plugin.quickNoteWindow, editor);
	plugin.onunload();
});

test("language reload releases the old tray and hotkeys even without plugin unload", async () => {
	const win = new EventEmitter();
	const keys = new Map();
	const trays = new Set();
	const api = {
		...desktop(win),
		Tray: class {
			constructor() { trays.add(this); }
			destroy() { assert.ok(trays.delete(this)); }
		},
		globalShortcut: {
			isRegistered: key => keys.has(key),
			register(key, callback) { keys.set(key, callback); return true; },
			unregister: key => keys.delete(key)
		}
	};
	let current = await setup({}, api, "Notes");
	for (let i = 0; i < 3; i++) {
		const previous = current;
		const oldCallback = keys.get("Ctrl+Shift+K");
		previous.host.dispatchEvent(new Event("pagehide"));
		assert.equal(trays.size, 0);
		assert.equal(keys.size, 0);
		assert.equal(win.listenerCount("close"), 0);
		assert.equal(api.app.listenerCount("before-quit"), 0);
		current = await setup({}, api, "Notes");
		previous.plugin.onunload();
		assert.equal(trays.size, 1);
		assert.equal(keys.size, 3);
		assert.equal(win.listenerCount("close"), 1);
		assert.notEqual(keys.get("Ctrl+Shift+K"), oldCallback);
		let command;
		current.plugin.app.commands = { executeCommandById(id) { command = id; return true; } };
		keys.get("Ctrl+Shift+K")();
		assert.equal(command, "global-search:open");
	}
	current.plugin.onunload();
	assert.equal(keys.size, 0);
	assert.equal(trays.size, 0);
});

test("canceled close keeps desktop actions and reloading one vault leaves other shortcuts alone", async () => {
	const win = new EventEmitter();
	const keys = new Map();
	const globalShortcut = {
		register(key, fn) { keys.set(key, fn); return true; },
		isRegistered: key => keys.has(key),
		unregister: key => keys.delete(key)
	};
	const a = await setup({}, { ...desktop(win), globalShortcut }, "Work");
	const b = await setup({ quickNoteHotkey: "Ctrl+Alt+P", quickSearchHotkey: "", toggleObsidianHotkey: "", closeToTray: false },
		{ ...desktop(new EventEmitter()), globalShortcut }, "Home");
	const other = keys.get("Ctrl+Alt+P");
	win.emit("close", {});
	assert.equal(a.host.dispatchEvent(new Event("beforeunload", { cancelable: true })), false);
	assert.ok(a.plugin.tray);
	assert.equal(keys.size, 4);
	a.host.dispatchEvent(new Event("pagehide"));
	assert.equal(keys.size, 1);
	assert.equal(keys.get("Ctrl+Alt+P"), other);
	assert.ok(b.plugin.tray);
	b.host.dispatchEvent(new Event("pagehide"));
	assert.equal(keys.size, 0);
});

test("searchable settings and legacy layout expose the same controls in Korean and English", async () => {
	for (const language of ["ko", "en"]) {
		const { plugin, Setting } = await setup({}, {}, "Vault", { language });
		const definitions = plugin.tab.getSettingDefinitions();
		assert.deepEqual(definitions.map(group => group.items.length), [5, 5, 4]);
		const settings = [];
		function createDiv() { return { createDiv, createEl: () => new EventTarget(), settings }; }
		plugin.tab.containerEl = { settings, empty() {}, createDiv };
		plugin.tab.display();
		assert.deepEqual(settings.filter(s => s.heading).map(s => s.name), definitions.map(g => g.heading));
		const searchable = definitions.flatMap(g => g.items.filter(item => item.searchable !== false));
		assert.deepEqual(searchable.map(item => item.name), settings.filter(s => !s.heading).map(s => s.name));
		assert.ok(searchable.some(item => item.name === (language === "ko" ? "빠른 노트 위치" : "Quick note location")));
		settings.length = 0;
		for (const group of definitions) {
			assert.equal(group.cls, "quick-tray-section");
			const listEl = { settings, createDiv, addClass(cls) { this.cls = cls; } };
			// The preview scanner rejects SettingGroup.listEl for the 1.8.7 minimum.
			for (const item of group.items) item.render(new Setting(listEl).setName(item.name), {});
			assert.equal(listEl.cls, "quick-tray-card");
		}
		assert.ok(settings.some(s => s.desc?.endsWith(".md")));
		assert.equal(settings.filter(s => s.buttons.length === 2).length, 3);
		assert.equal(plugin.saved, undefined);
	}
});

test("Windows dark title bar follows Platform and reads the active window theme", async () => {
	for (const windows of [false, true]) {
		let removed = 0;
		const document = { body: {
			classList: { contains: name => name === "theme-dark" },
			createSpan: () => ({
				style: {}, remove: () => removed++,
				ownerDocument: { defaultView: { getComputedStyle: () => ({ color: "rgb(90, 80, 230)" }) } }
			})
		} };
		const { plugin } = await setup({}, { BrowserWindow: NoteWindow }, "", { document, windows });
		plugin.openQuickNoteModal();
		const win = plugin.quickNoteWindow;
		assert.equal(win.options.titleBarStyle === "hidden", windows);
		assert.match(decodeURIComponent(win.url), /rgb\(90, 80, 230\)/);
		assert.equal(removed, 2);
		plugin.onunload();
	}
});

test("a failed icon setting write shows an error instead of an unhandled rejection", async () => {
	const { plugin, Setting, messages } = await setup();
	const item = plugin.tab.getSettingDefinitions()[0].items.find(row => row.name === "트레이 아이콘 이미지");
	const row = new Setting({ settings: [] });
	plugin.saveData = async () => { throw Error("write failed"); };
	item.render(row);
	row.input.dispatchEvent(new Event("change"));
	await tick();
	assert.match(messages.at(-1), /설정을 저장하지 못했습니다/);
});
