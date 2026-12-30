import {
	App,
	Modal,
	Notice,
	Plugin,
	TFile
} from "obsidian";
import { DEFAULT_SETTINGS, QuickTraySettingTab, type HotkeyKey, type QuickTraySettings } from "./settings";
import { detectLanguage, TRANSLATIONS, type SupportedLanguage, type TranslationKey } from "./i18n";
import { noteFolder, buildNotePath, buildNoteContent, ensureFolder } from "./paths";
import { FALLBACK_TRAY_ICON, trayMenu } from "./tray";
import { buildQuickNoteWindowUrl, WAIT_FOR_NOTE, isQuickNotePayload, readThemeColor } from "./editor";

type EventSource = {
	on?: (name: string, listener: () => void) => void;
	removeListener?: (name: string, listener: () => void) => void;
};

type ElectronApi = {
	autoUpdater?: EventSource;
	Tray?: new (image: unknown) => TrayLike;
	Menu?: MenuLike;
	nativeImage?: NativeImageLike;
	app?: ElectronAppLike;
	BrowserWindow?: BrowserWindowLike;
	globalShortcut?: GlobalShortcutLike;
	getCurrentWindow?: () => BrowserWindowInstanceLike;
};

type TrayLike = {
	setToolTip?: (tooltip: string) => void;
	setImage?: (image: unknown) => void;
	popUpContextMenu?: (menu: unknown) => void;
	setContextMenu?: (menu: unknown) => void;
	on?: (event: string, callback: () => void) => void;
	destroy?: () => void;
};

type MenuLike = {
	buildFromTemplate: (template: Array<Record<string, unknown>>) => unknown;
};

type NativeImageLike = {
	createFromPath: (path: string) => unknown;
	createFromDataURL: (dataUrl: string) => unknown;
};

type ElectronAppLike = EventSource & {
	relaunch?: () => void;
	exit?: (code?: number) => void;
	quit?: () => void;
	getPath?: (name: string) => string;
	getFileIcon?: (path: string, options?: Record<string, unknown>) => Promise<unknown>;
};

type BrowserWindowLike = {
	new (options: BrowserWindowOptionsLike): BrowserWindowInstanceLike;
	getFocusedWindow?: () => BrowserWindowInstanceLike | null;
	getAllWindows?: () => BrowserWindowInstanceLike[];
};

type BrowserWindowOptionsLike = {
	width?: number;
	height?: number;
	minWidth?: number;
	minHeight?: number;
	title?: string;
	titleBarStyle?: "hidden";
	titleBarOverlay?: { color: string; symbolColor: string; height: number };
	show?: boolean;
	resizable?: boolean;
	minimizable?: boolean;
	maximizable?: boolean;
	fullscreenable?: boolean;
	autoHideMenuBar?: boolean;
	backgroundColor?: string;
	webPreferences?: Record<string, unknown>;
};

type BrowserWindowInstanceLike = {
	show?: () => void;
	hide?: () => void;
	focus?: () => void;
	close?: () => void;
	isVisible?: () => boolean;
	isMinimized?: () => boolean;
	isDestroyed?: () => boolean;
	restore?: () => void;
	loadURL?: (url: string) => Promise<void>;
	setTitle?: (title: string) => void;
	setMenu?: (menu: unknown) => void;
	on?: (event: string, callback: (...args: unknown[]) => void) => void;
	removeListener?: (event: string, callback: (...args: unknown[]) => void) => void;
	webContents?: WebContentsLike;
};

type WebContentsLike = {
	executeJavaScript: (source: string) => Promise<unknown>;
	setWindowOpenHandler: (handler: () => { action: "deny" }) => void;
	on?: (event: string, callback: (...args: unknown[]) => void) => void;
};

type GlobalShortcutLike = {
	isRegistered?: (accelerator: string) => boolean;
	register: (accelerator: string, callback: () => void) => boolean;
	unregister: (accelerator: string) => void;
};

export default class QuickTrayPlugin extends Plugin {
	settings!: QuickTraySettings;
	language: SupportedLanguage = "en";
	private electron: ElectronApi | null = null;
	private tray: TrayLike | null = null;
	private closeHandler: ((event: unknown) => void) | null = null;
	// Remote close callbacks can arrive too late for preventDefault in the main process.
	private closeUntil = 0;
	private readonly guardWindowClose = (event: BeforeUnloadEvent) => {
		if (this.isQuitting || Date.now() >= this.closeUntil) return;
		this.closeUntil = 0;
		event.preventDefault();
		event.stopImmediatePropagation();
	};
	private ownerWindow: BrowserWindowInstanceLike | null = null;
	private quitSources: Array<[EventSource, string]> = [];
	private readonly markQuitting = () => { this.isQuitting = true; };
	private registeredGlobalHotkeys: string[] = [];
	private failedGlobalHotkeys = new Set<string>();
	private titleTimer?: ReturnType<typeof setTimeout>;
	private quickNoteModal: QuickNoteModal | null = null;
	private quickNoteWindow: BrowserWindowInstanceLike | null = null;
	private isQuitting = false;
	private recording = false;
	private disposed = false;

	// A language restart can replace the renderer without an Obsidian plugin unload.
	// pagehide runs only once navigation commits, unlike a cancellable beforeunload.
	private readonly onPageHide = () => this.releaseDesktopResources();

	async onload(): Promise<void> {
		this.disposed = false;
		window.addEventListener("pagehide", this.onPageHide, true);
		const loadedSettings = (await this.loadData()) as Partial<QuickTraySettings> | null;
		if (this.disposed) return;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedSettings);
		this.language = detectLanguage();
		this.electron = getElectronApi();
		this.ownerWindow = this.electron?.getCurrentWindow?.() ?? null;

		this.addCommand({
			id: "create-quick-note",
			name: this.t("commandCreateQuickNote"),
			callback: () => this.openQuickNoteModal()
		});

		this.addCommand({
			id: "open-quick-search",
			name: this.t("commandOpenQuickSearch"),
			callback: () => this.openQuickSearch()
		});

		this.addCommand({
			id: "toggle-obsidian-window",
			name: this.t("commandToggleObsidian"),
			callback: () => this.toggleObsidianWindow()
		});

		this.addSettingTab(new QuickTraySettingTab(this.app, this));
		this.createTray();
		if (this.tray) this.installCloseToTrayHandler();
		this.registerGlobalHotkeys();

		if (!this.electron) {
			new Notice(this.t("electronUnavailable"));
		}
	}

	t(key: TranslationKey, replacements: Record<string, string> = {}): string {
		this.language = detectLanguage();
		let value: string = TRANSLATIONS[this.language][key] ?? TRANSLATIONS.en[key];
		for (const [name, replacement] of Object.entries(replacements)) {
			value = value.replaceAll(`{${name}}`, () => replacement);
		}
		return value;
	}

	onunload(): void {
		this.releaseDesktopResources();
	}

	private releaseDesktopResources(): void {
		if (this.disposed) return;
		this.disposed = true;
		window.removeEventListener("pagehide", this.onPageHide, true);
		clearTimeout(this.titleTimer);
		this.recording = false;
		// One stale Electron object must not prevent cleanup of the others.
		for (const release of [
			() => this.unregisterGlobalHotkeys(),
			() => this.destroyTray(),
			() => this.removeCloseToTrayHandler(),
			() => this.quickNoteWindow?.close?.(),
			() => this.quickNoteModal?.close()
		]) {
			try {
				release();
			} catch (error) {
				console.error("Quick Tray: desktop cleanup failed.", error);
			}
		}
		this.quickNoteWindow = null;
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	refreshCloseBehavior(): void {
		if (!this.settings.closeToTray) this.removeCloseToTrayHandler();
		else if (this.tray) this.installCloseToTrayHandler();
	}

	openQuickNoteModal(): void {
		if (this.disposed) return;
		if (this.quickNoteModal) {
			this.showWindow();
			return;
		}
		if (this.openDetachedQuickNoteWindow()) {
			return;
		}

		this.openInternalNote();
	}

	private openInternalNote(): void {
		this.showWindow();
		if (this.quickNoteModal) {
			return;
		}

		this.quickNoteModal = new QuickNoteModal(this.app, this, () => {
			this.quickNoteModal = null;
			clearTimeout(this.titleTimer);
		});
		this.quickNoteModal.open();
		this.refreshNoteTitle();
	}

	buildNotePath(title: string, now = new Date()): string {
		return buildNotePath(this.settings, title, now, this.t("untitled"), this.t("invalidPath"));
	}

	async createQuickNote(title: string, body: string): Promise<TFile> {
		const path = this.buildNotePath(title);
		const slash = path.lastIndexOf("/");
		if (slash > 0) await ensureFolder(this.app, path.slice(0, slash));

		const uniquePath = await this.createUniquePath(path);
		const file = await this.app.vault.create(uniquePath, buildNoteContent(title, body));
		if (this.settings.openCreatedNote) {
			try {
				await this.app.workspace.getLeaf(false).openFile(file);
				this.showWindow();
			} catch (error) {
				console.error("Quick Tray: failed to open saved note.", error);
				new Notice(this.t("openFailed", { path: file.path }));
				return file;
			}
		}
		new Notice(this.t("quickNoteCreated", { path: file.path }));
		return file;
	}

	openQuickSearch(): void {
		this.showWindow();
		const commands = getCommandApi(this.app);
		const commandId = this.settings.quickSearchMode === "quick-switcher"
			? "switcher:open"
			: "global-search:open";

		if (commands.executeCommandById(commandId)) {
			return;
		}

		const modeName = this.settings.quickSearchMode === "quick-switcher" ? this.t("quickSwitcher") : this.t("search");
		new Notice(this.t("coreCommandMissing", { mode: modeName }));
	}

	toggleObsidianWindow(): void {
		const win = this.getWindow();
		if (!win) {
			new Notice(this.t("obsidianWindowNotFound"));
			return;
		}

		if (win.isVisible?.()) {
			win.hide?.();
		} else {
			this.showWindow();
		}
	}

	showWindow(): void {
		this.closeUntil = 0;
		const win = this.getWindow();
		win?.show?.();
		if (win?.isMinimized?.()) {
			win.restore?.();
		}
		win?.focus?.();
	}

	hideWindow(): void {
		this.getWindow()?.hide?.();
	}

	restartObsidian(): void {
		const app = this.electron?.app;
		if (!app?.relaunch || (!app.quit && !app.exit)) {
			new Notice(this.t("restartUnavailable"));
			return;
		}
		app.relaunch();
		this.quitObsidian();
	}

	quitObsidian(): void {
		const app = this.electron?.app;
		if (!app?.quit && !app?.exit) return;
		this.isQuitting = true;
		if (app?.quit) {
			app.quit();
			return;
		}
		if (app?.exit) {
			app.exit(0);
		}
	}

	private installCloseToTrayHandler(): void {
		if (!this.settings.closeToTray || this.closeHandler) {
			return;
		}

		const win = this.getWindow();
		if (!win?.on) {
			return;
		}

		this.closeHandler = (event) => {
			if (this.isQuitting) {
				return;
			}
			this.closeUntil = Date.now() + 1000;
			const closeEvent = event as { preventDefault?: () => void };
			closeEvent.preventDefault?.();
			win.hide?.();
		};

		this.ownerWindow = win;
		win.on("close", this.closeHandler);
		window.addEventListener("beforeunload", this.guardWindowClose, true);
		this.watchQuit(this.electron?.app, "before-quit");
		this.watchQuit(this.electron?.autoUpdater, "before-quit-for-update");
		this.watchQuit(win, "query-session-end");
		this.watchQuit(win, "session-end");
	}

	private watchQuit(source: EventSource | undefined, event: string): void {
		if (!source?.on || !source.removeListener) return;
		source.on(event, this.markQuitting);
		this.quitSources.push([source, event]);
	}

	private removeCloseToTrayHandler(): void {
		this.closeUntil = 0;
		window.removeEventListener("beforeunload", this.guardWindowClose, true);
		if (this.closeHandler && !this.ownerWindow?.isDestroyed?.()) {
			this.ownerWindow?.removeListener?.("close", this.closeHandler);
		}
		this.closeHandler = null;
		for (const [source, event] of this.quitSources) {
			source.removeListener?.(event, this.markQuitting);
		}
		this.quitSources = [];
	}

	destination(now = new Date()): string {
		const folder = noteFolder(this.settings, now).split("/").filter(Boolean).join("/");
		return folder || this.app.vault.getName?.() || "/";
	}

	noteTitle(): string {
		return this.t("quickNoteTitle") + " — " + this.destination();
	}

	refreshDestination(): void {
		this.updateTrayMenu();
		this.refreshNoteTitle();
	}

	private refreshNoteTitle(): void {
		clearTimeout(this.titleTimer);
		const win = this.quickNoteWindow;
		if (!win && !this.quickNoteModal) return;
		const title = this.noteTitle();
		this.quickNoteModal?.titleEl?.setText(title);
		if (win && !win.isDestroyed?.()) {
			win.setTitle?.(title);
			// Only update text, never rebuild the editor or touch the draft.
			void win.webContents?.executeJavaScript(
				'if (document.querySelector("header")) document.querySelector("header").textContent = ' + JSON.stringify(title) + '; void 0'
			).catch(() => {});
		}
		const pattern = this.settings.quickNoteFolder;
		if (!/{{(year|month|day|date|hour|minute|second|time|timestamp)}}/.test(pattern)) return;
		const interval = /{{(second|timestamp)}}/.test(pattern) ? 1000 : 60000;
		this.titleTimer = setTimeout(() => this.refreshNoteTitle(), interval - Date.now() % interval + 10);
	}

	private vaultLabel(text: string): string {
		const name = this.app.vault.getName?.();
		return name ? text + " — " + name : text;
	}

	private createTray(): void {
		if (this.disposed) return;
		const electron = this.electron;
		if (!electron?.Tray || !electron.Menu || !electron.nativeImage || this.tray) {
			return;
		}

		try {
			const image = this.createTrayImage(electron.nativeImage);
			this.tray = new electron.Tray(image);
			this.tray.setToolTip?.(this.vaultLabel("Obsidian Quick Tray"));
			this.tray.on?.("click", () => this.runTrayClickAction());
			if (this.tray.popUpContextMenu && this.tray.on) {
				this.tray.on("right-click", () => {
					const menu = this.electron?.Menu;
					if (menu && this.tray) this.tray.popUpContextMenu?.(menu.buildFromTemplate(trayMenu(this)));
				});
			}
			this.updateTrayMenu();
			void this.applyAppTrayIcon();
		} catch (error) {
			console.error("Quick Tray: failed to create tray icon.", error);
			this.destroyTray();
			new Notice(this.t("trayIconFailed"));
		}
	}

	private destroyTray(): void {
		this.tray?.destroy?.();
		this.tray = null;
	}

	private updateTrayMenu(): void {
		if (!this.tray || !this.electron?.Menu || (this.tray.popUpContextMenu && this.tray.on)) {
			return;
		}

		this.tray.setContextMenu?.(this.electron.Menu.buildFromTemplate(trayMenu(this)));
	}

	refreshLanguage(): void {
		const nextLanguage = detectLanguage();
		if (nextLanguage === this.language) {
			return;
		}
		this.language = nextLanguage;
		this.updateTrayMenu();
	}

	private runTrayClickAction(): void {
		switch (this.settings.trayClickAction) {
			case "quick-note":
				this.openQuickNoteModal();
				return;
			case "quick-search":
				this.openQuickSearch();
				return;
			case "toggle-obsidian":
				this.toggleObsidianWindow();
				return;
		}
	}

	private createTrayImage(nativeImage: NativeImageLike): unknown {
		const iconPath = this.settings.customTrayIconPath.trim();
		if (iconPath) {
			const customIcon = nativeImage.createFromPath(iconPath);
			if (customIcon && !(customIcon as { isEmpty?: () => boolean }).isEmpty?.()) {
				return customIcon;
			}
			new Notice(this.t("trayIconFailed"));
		}
		return nativeImage.createFromDataURL(FALLBACK_TRAY_ICON);
	}

	refreshIcon(): void {
		if (!this.tray) {
			this.createTray();
			this.refreshCloseBehavior();
			return;
		}
		const images = this.electron?.nativeImage;
		if (!images) return;
		try {
			this.tray.setImage?.(this.createTrayImage(images));
			void this.applyAppTrayIcon();
		} catch {
			new Notice(this.t("trayIconFailed"));
		}
	}

	private async applyAppTrayIcon(): Promise<void> {
		if (this.settings.customTrayIconPath.trim()) {
			return;
		}

		const app = this.electron?.app;
		const execPath = getProcessExecPath();
		if (!this.tray?.setImage || !app?.getFileIcon || !execPath) {
			return;
		}

		try {
			const image = await app.getFileIcon(execPath, { size: "small" });
			if (this.tray && !this.settings.customTrayIconPath.trim()) {
				this.tray.setImage(image);
			}
		} catch (error) {
			console.error("Quick Tray: failed to load Obsidian app icon.", error);
		}
	}

	beginRecording(): void {
		this.recording = true;
		this.unregisterGlobalHotkeys();
	}

	endRecording(): void {
		if (!this.recording) return;
		this.recording = false;
		this.registerGlobalHotkeys();
	}

	async changeHotkey(key: HotkeyKey, value: string): Promise<void> {
		const previous = this.settings[key];
		const next = value.trim();
		if (next === previous) {
			this.endRecording();
			return;
		}
		this.recording = false;
		this.settings[key] = next;
		this.unregisterGlobalHotkeys();
		this.failedGlobalHotkeys.clear();
		this.registerGlobalHotkeys();
		if (next && this.failedGlobalHotkeys.has(next)) {
			this.settings[key] = previous;
			this.unregisterGlobalHotkeys();
			this.registerGlobalHotkeys();
			return;
		}
		await this.saveSettings();
	}

	private registerGlobalHotkeys(showNotices = true): void {
		if (this.disposed) return;
		const globalShortcut = this.electron?.globalShortcut;
		if (!globalShortcut) {
			return;
		}

		this.registerGlobalHotkey(this.settings.quickNoteHotkey, () => this.openQuickNoteModal(), showNotices);
		this.registerGlobalHotkey(this.settings.quickSearchHotkey, () => this.openQuickSearch(), showNotices);
		this.registerGlobalHotkey(this.settings.toggleObsidianHotkey, () => this.toggleObsidianWindow(), showNotices);
	}

	private registerGlobalHotkey(accelerator: string, callback: () => void, showNotices: boolean): void {
		const normalized = accelerator.trim();
		const globalShortcut = this.electron?.globalShortcut;
		if (!normalized || !globalShortcut) {
			return;
		}

		try {
			const inUse = this.registeredGlobalHotkeys.includes(normalized) || globalShortcut.isRegistered?.(normalized);
			if (!inUse && globalShortcut.register(normalized, callback)) {
				this.registeredGlobalHotkeys.push(normalized);
				this.failedGlobalHotkeys.delete(normalized);
			} else {
				this.notifyHotkeyFailure(normalized, showNotices);
			}
		} catch (error) {
			console.error(`Quick Tray: failed to register global shortcut ${normalized}.`, error);
			this.notifyHotkeyFailure(normalized, showNotices);
		}
	}

	private notifyHotkeyFailure(accelerator: string, showNotice: boolean): void {
		if (!showNotice || this.failedGlobalHotkeys.has(accelerator)) {
			return;
		}
		this.failedGlobalHotkeys.add(accelerator);
		new Notice(this.vaultLabel(this.t("hotkeyRegisterFailed", { hotkey: accelerator })));
	}

	private unregisterGlobalHotkeys(): void {
		const globalShortcut = this.electron?.globalShortcut;
		if (!globalShortcut) {
			this.registeredGlobalHotkeys = [];
			return;
		}

		for (const hotkey of this.registeredGlobalHotkeys) {
			try {
				globalShortcut.unregister(hotkey);
			} catch (error) {
				console.error(`Quick Tray: failed to unregister global shortcut ${hotkey}.`, error);
			}
		}
		this.registeredGlobalHotkeys = [];
	}

	private getWindow(): BrowserWindowInstanceLike | null {
		const electron = this.electron;
		if (!electron) {
			return null;
		}

		if (this.ownerWindow) return this.ownerWindow.isDestroyed?.() ? null : this.ownerWindow;
		const current = electron.getCurrentWindow?.();
		if (current && current !== this.quickNoteWindow) return current;
		// Focus can belong to a different vault. Only use an unambiguous fallback.
		const candidates = electron.BrowserWindow?.getAllWindows?.()
			.filter(win => win !== this.quickNoteWindow && !win.isDestroyed?.());
		return candidates?.length === 1 ? candidates[0]! : null;
	}

	private openDetachedQuickNoteWindow(): boolean {
		const BrowserWindow = this.electron?.BrowserWindow;
		if (!BrowserWindow) {
			return false;
		}

		if (this.quickNoteWindow && !this.quickNoteWindow.isDestroyed?.()) {
			this.refreshNoteTitle();
			this.quickNoteWindow.show?.();
			this.quickNoteWindow.focus?.();
			return true;
		}

		try {
			const dark = typeof document !== "undefined" && document.body.classList.contains("theme-dark");
			const darkHeader = dark && typeof navigator !== "undefined" && navigator.platform.startsWith("Win");
			const win = new BrowserWindow({
				...(darkHeader ? {
					titleBarStyle: "hidden" as const,
					titleBarOverlay: { color: "#202124", symbolColor: "#ececf0", height: 32 }
				} : {}),
				width: 640,
				height: 430,
				minWidth: 480,
				minHeight: 360,
				title: this.noteTitle(),
				show: false,
				resizable: true,
				minimizable: false,
				maximizable: false,
				fullscreenable: false,
				autoHideMenuBar: true,
				backgroundColor: dark ? "#202124" : "#ffffff",
				webPreferences: {
					nodeIntegration: false,
					contextIsolation: true,
					sandbox: true,
					webSecurity: true,
					webviewTag: false,
					navigateOnDragDrop: false
				}
			});

			this.quickNoteWindow = win;
			const contents = win.webContents;
			if (!contents?.on || !contents.executeJavaScript || !contents.setWindowOpenHandler) {
				throw new Error("Cannot isolate the note window");
			}
			contents.setWindowOpenHandler(() => ({ action: "deny" }));
			for (const event of ["will-navigate", "will-redirect", "will-attach-webview"]) {
				contents.on(event, e => (e as { preventDefault(): void }).preventDefault());
			}
			win.setMenu?.(null);
			win.on?.("closed", () => {
				if (this.quickNoteWindow === win) {
					this.quickNoteWindow = null;
					clearTimeout(this.titleTimer);
				}
			});

			const loadPromise = win.loadURL?.(buildQuickNoteWindowUrl({
				quickNoteTitle: this.noteTitle(),
				title: this.t("titlePlaceholder"),
				body: this.t("body"),
				dark,
				darkHeader,
				accent: readThemeColor("--interactive-accent"),
				onAccent: readThemeColor("--text-on-accent"),
				bodyPlaceholder: this.t("bodyPlaceholder"),
				create: this.t("create"),
				saveHint: this.t("saveHint"),
				saving: this.t("saving"),
				retry: this.t("retry"),
				cancel: this.t("cancel")
			}));
			if (!loadPromise) {
				win.close?.();
				this.quickNoteWindow = null;
				return false;
			}

			void loadPromise.then(() => {
				if (this.quickNoteWindow !== win || win.isDestroyed?.()) return;
				const result = contents.executeJavaScript(WAIT_FOR_NOTE);
				if (this.settings.quickNoteFolder.includes("{{")) this.refreshNoteTitle();
				win.show?.();
				win.focus?.();
				return this.handleNoteResult(win, contents, result);
			}).catch(error => {
				if (this.quickNoteWindow !== win || win.isDestroyed?.()) return;
				console.error("Quick Tray: failed to load note window.", error);
				this.quickNoteWindow = null;
				win.close?.();
				this.openInternalNote();
			});

			return true;
		} catch (error) {
			console.error("Quick Tray: failed to open detached quick note window.", error);
			this.quickNoteWindow?.close?.();
			this.quickNoteWindow = null;
			return false;
		}
	}

	private async handleNoteResult(win: BrowserWindowInstanceLike, contents: WebContentsLike, result: Promise<unknown>): Promise<void> {
		while (true) {
			const payload = await result;
			if (this.quickNoteWindow !== win || win.isDestroyed?.()) return;
			if (payload === null) {
				win.close?.();
				return;
			}
			if (!isQuickNotePayload(payload)) throw new Error(this.t("invalidQuickNoteData"));
			try {
				await this.createQuickNote(payload.title.trim() || this.t("untitled"), payload.body.trim());
			} catch (error) {
				console.error("Quick Tray: failed to create quick note.", error);
				if (this.quickNoteWindow !== win || win.isDestroyed?.()) return;
				new Notice(this.t("quickNoteCreateFailed"));
				result = contents.executeJavaScript(WAIT_FOR_NOTE);
				continue;
			}
			if (this.quickNoteWindow === win) win.close?.();
			return;
		}
	}

	private async createUniquePath(path: string): Promise<string> {
		const extIndex = path.lastIndexOf(".");
		const base = extIndex === -1 ? path : path.slice(0, extIndex);
		const extension = extIndex === -1 ? "" : path.slice(extIndex);

		let candidate = path;
		let suffix = 2;
		while (this.app.vault.getAbstractFileByPath(candidate)) {
			candidate = `${base} ${suffix}${extension}`;
			suffix += 1;
		}
		return candidate;
	}
}

class QuickNoteModal extends Modal {
	private submitButton!: HTMLButtonElement;
	private titleInput!: HTMLInputElement;
	private bodyInput!: HTMLTextAreaElement;

	constructor(app: App, private plugin: QuickTrayPlugin, private onClosed: () => void) {
		super(app);
	}

	onOpen(): void {
		this.titleEl.setText(this.plugin.noteTitle());
		this.modalEl.addClass("quick-tray-note-modal-container");
		this.contentEl.addClass("quick-tray-note-modal");

		this.titleInput = this.contentEl.createEl("input", {
			attr: { type: "text", placeholder: this.plugin.t("titlePlaceholder"), "aria-label": this.plugin.t("title") }
		});
		this.bodyInput = this.contentEl.createEl("textarea", {
			attr: { placeholder: this.plugin.t("bodyPlaceholder"), "aria-label": this.plugin.t("body") }
		});
		const actions = this.contentEl.createDiv({ cls: "quick-tray-actions" });
		actions.createEl("kbd", { text: this.plugin.t("saveHint") });
		actions.createEl("button", { text: this.plugin.t("cancel") }).onclick = () => this.close();
		this.submitButton = actions.createEl("button", { cls: "mod-cta", text: this.plugin.t("create") });
		this.submitButton.onclick = () => void this.submit();
		this.contentEl.onkeydown = event => {
			if (!event.isComposing && (event.ctrlKey || event.metaKey) && event.key === "Enter") {
				event.preventDefault();
				void this.submit();
			}
		};
		this.titleInput.focus();
	}

	onClose(): void {
		this.modalEl.removeClass("quick-tray-note-modal-container");
		this.contentEl.onkeydown = null;
		this.contentEl.empty();
		this.onClosed();
	}

	private async submit(): Promise<void> {
		if (this.submitButton.disabled) return;
		this.submitButton.disabled = this.titleInput.readOnly = this.bodyInput.readOnly = true;
		this.submitButton.textContent = this.plugin.t("saving");
		const title = this.titleInput.value.trim() || this.plugin.t("untitled");
		const body = this.bodyInput.value.trim();

		try {
			await this.plugin.createQuickNote(title, body);
			this.close();
		} catch (error) {
			console.error("Quick Tray: failed to create quick note.", error);
			this.submitButton.disabled = this.titleInput.readOnly = this.bodyInput.readOnly = false;
			this.submitButton.textContent = this.plugin.t("create");
			new Notice(this.plugin.t("quickNoteCreateFailed"));
		}
	}
}

function getElectronApi(): ElectronApi | null {
	const req = getRequire();
	if (!req) {
		return null;
	}

	try {
		const electron = req("electron") as Record<string, unknown>;
		const remote = toRecord(electron.remote) ?? tryRequireRecord(req, "@electron/remote");
		const source = remote ?? electron;

		return {
			Tray: source.Tray as ElectronApi["Tray"],
			Menu: source.Menu as MenuLike | undefined,
			nativeImage: source.nativeImage as NativeImageLike | undefined,
			app: source.app as ElectronAppLike | undefined,
			autoUpdater: source.autoUpdater as EventSource | undefined,
			BrowserWindow: source.BrowserWindow as BrowserWindowLike | undefined,
			globalShortcut: source.globalShortcut as GlobalShortcutLike | undefined,
			getCurrentWindow: typeof source.getCurrentWindow === "function"
				? source.getCurrentWindow as () => BrowserWindowInstanceLike
				: undefined
		};
	} catch (error) {
		console.error("Quick Tray: Electron API lookup failed.", error);
		return null;
	}
}

function getRequire(): ((id: string) => unknown) | null {
	const candidate = (window as Window & { require?: (id: string) => unknown }).require;
	return typeof candidate === "function" ? candidate : null;
}

function getProcessExecPath(): string | null {
	const processLike = (window as Window & { process?: { execPath?: string } }).process;
	return typeof processLike?.execPath === "string" ? processLike.execPath : null;
}

function tryRequireRecord(req: (id: string) => unknown, id: string): Record<string, unknown> | null {
	try {
		return toRecord(req(id));
	} catch {
		return null;
	}
}

function toRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" ? value as Record<string, unknown> : null;
}

function getCommandApi(app: App): { executeCommandById: (id: string) => boolean } {
	const commands = (app as App & {
		commands?: {
			executeCommandById?: (id: string) => boolean;
		};
	}).commands;

	return {
		executeCommandById: (id: string) => Boolean(commands?.executeCommandById?.(id))
	};
}
