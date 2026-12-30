const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { EventEmitter } = require("node:events");
const tick = () => new Promise(resolve => setImmediate(resolve));
const bundle = readFileSync("main.js", "utf8");

// Exercise the production bundle without touching an Obsidian vault or OS shortcuts.
async function setup(settings = {}, electron = {}) {
	const messages = [], files = new Map(), folders = new Set(), errors = [];
	const keyboard = new EventTarget();
	const obsidian = {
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
				this.settingEl = { addClass() {}, createDiv: container.createDiv };
			}
			setName(name) { this.name = name; return this; }
			setDesc(desc) { this.desc = desc; return this; }
			setHeading() { return this; }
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
		getLanguage: () => "ko",
		normalizePath: path => path.replace(/^\/+|\/+$/g, "")
	};
	const host = { require: () => ({ remote: electron }), addEventListener() {}, removeEventListener() {} };
	const mod = { exports: {} };
	new Function("module", "require", "window", "console", bundle)(
		mod, () => obsidian, host, { error: (...args) => errors.push(args) });
	const plugin = new mod.exports.default();
	plugin.app = {
		vault: {
			getAbstractFileByPath: path => files.has(path) || folders.has(path),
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
	return { plugin, messages, files, folders, errors, keyboard };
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
	webContents = new EventEmitter();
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
	const submit = () => win.webContents.emit("ipc-message", {}, "quick-tray-submit", { title: "A", body: "B" });
	const create = plugin.app.vault.create;
	let retry;
	win.webContents.send = channel => { retry = channel; };
	plugin.app.vault.create = async () => { throw Error("write"); };
	submit();
	await tick();
	assert.equal(retry, "quick-tray-retry");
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
	rows[0]["{{year}}"].dispatchEvent(new Event("click"));
	assert.equal(plugin.saved.quickNoteFolder, "Inbox/{{year}}");
	const preview = plugin.tab.containerEl.settings.find(item => item.name === "저장 경로 미리보기");
	assert.match(preview.desc, /^Inbox\/\d{4}\/\d{2}\.md$/);
	assert.equal(files.size, 0);
});

test("detached editor locks on submit and re-enables with the draft after failure", async () => {
	const { plugin } = await setup({}, { BrowserWindow: NoteWindow });
	plugin.openQuickNoteModal();
	const html = decodeURIComponent(plugin.quickNoteWindow.url.split(",")[1]);
	const controls = {};
	const doc = new EventTarget();
	doc.getElementById = id => controls[id] ??= Object.assign(new EventTarget(), { value: id, focus() {} });
	const ipc = new EventEmitter();
	let sent = 0;
	ipc.send = () => sent++;
	new Function("document", "require", html.match(/<script>([\s\S]*?)<\/script>/)[1])(doc, () => ({ ipcRenderer: ipc }));
	controls.submit.dispatchEvent(new Event("click"));
	controls.submit.dispatchEvent(new Event("click"));
	assert.equal(sent, 1);
	assert.ok(controls.body.readOnly);
	ipc.emit("quick-tray-retry");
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
		menu[restart ? 4 : 6].click();
		win.emit("close", { preventDefault: () => calls.push("blocked") });
		assert.deepEqual(calls, restart ? ["restart", 0] : ["quit"]);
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
