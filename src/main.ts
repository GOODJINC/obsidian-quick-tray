import {
	App,
	Modal,
	Notice,
	Plugin,
	PluginSettingTab,
	Setting,
	TFile,
	getLanguage,
	normalizePath
} from "obsidian";

interface QuickTraySettings {
	closeToTray: boolean;
	quickNoteFolder: string;
	quickNoteNamePattern: string;
	openCreatedNote: boolean;
	customTrayIconPath: string;
	quickSearchMode: QuickSearchMode;
	trayClickAction: TrayClickAction;
	quickNoteHotkey: string;
	quickSearchHotkey: string;
	toggleObsidianHotkey: string;
}

type HotkeyKey = "quickNoteHotkey" | "quickSearchHotkey" | "toggleObsidianHotkey";

type QuickSearchMode = "search" | "quick-switcher";
type TrayClickAction = "toggle-obsidian" | "quick-note" | "quick-search";
type SupportedLanguage = "en" | "ko";

const DEFAULT_SETTINGS: QuickTraySettings = {
	closeToTray: true,
	quickNoteFolder: "Quick Notes",
	quickNoteNamePattern: "{{date}} {{time}} - {{title}}",
	openCreatedNote: true,
	customTrayIconPath: "",
	quickSearchMode: "search",
	trayClickAction: "toggle-obsidian",
	quickNoteHotkey: "Ctrl+Shift+Q",
	quickSearchHotkey: "Ctrl+Shift+K",
	toggleObsidianHotkey: "Ctrl+Shift+O"
};

const TRANSLATIONS = {
	en: {
		commandCreateQuickNote: "Create quick note",
		commandOpenQuickSearch: "Open quick search",
		commandToggleObsidian: "Open or hide Obsidian",
		electronUnavailable: "Quick Tray: Electron APIs are unavailable. Commands are registered, but tray/global shortcuts are disabled.",
		coreCommandMissing: "Quick Tray: {mode} command was not found. Check that the core plugin is enabled.",
		obsidianWindowNotFound: "Quick Tray: Obsidian window was not found.",
		restartUnavailable: "Quick Tray: restart is unavailable in this Obsidian build.",
		trayIconFailed: "Quick Tray: failed to create tray icon. Check the custom icon path.",
		hotkeyRegisterFailed: "Quick Tray: could not register global shortcut {hotkey}.",
		invalidQuickNoteData: "Quick Tray: invalid quick note data.",
		openFailed: "Saved {path}, but could not open it.",
		saving: "Saving…",
		preview: "Save path preview",
		sample: "Sample title",
		invalidPath: "Enter a relative path without . or .. segments.",
		retry: "Save failed. Try again.",
		quickNoteCreated: "Quick Tray: created {path}",
		quickNoteCreateFailed: "Quick Tray: failed to create quick note.",
		quickNote: "Quick note",
		quickSearch: "Quick search",
		openHideObsidian: "Open/hide Obsidian",
		restartObsidian: "Restart Obsidian",
		quitObsidian: "Quit Obsidian",
		search: "Search",
		quickSwitcher: "Quick switcher",
		quickNoteTitle: "Quick note",
		title: "Title",
		body: "Body",
		untitled: "Untitled",
		bodyPlaceholder: "Write your note here.",
		create: "Create",
		cancel: "Cancel",
		settingsTitle: "Tray and search",
		trayHint: "Choose how Obsidian behaves in the system tray and which search tool opens.",
		noteSection: "Quick notes",
		noteHint: "Choose where notes are saved. Click a token below a field to insert it at the cursor.",
		titlePlaceholder: "Note title",
		year: "Year", month: "Month", day: "Day", date: "Date", time: "Time", timestamp: "Timestamp",
		closeToTrayName: "Hide to tray on close",
		closeToTrayDesc: "Hide the Obsidian window instead of quitting when it is closed.",
		quickNoteFolderName: "Quick note location",
		quickNoteFolderDesc: "Folder path relative to the vault.",
		quickNotePatternName: "Quick note filename pattern",
		quickNotePatternDesc: "Use / for subfolders. The .md extension is optional.",
		openCreatedNoteName: "Open created note",
		openCreatedNoteDesc: "Bring Obsidian to the front and open the saved note, even when hidden in the tray.",
		trayIconName: "Tray icon image",
		trayIconDesc: "Leave blank to use the current Obsidian app icon. Enter an absolute ICO or PNG path.",
		trayClickActionName: "Tray icon click action",
		trayClickActionDesc: "Choose what happens when the tray icon is left-clicked.",
		quickSearchModeName: "Quick search action",
		quickSearchModeDesc: "Choose which Obsidian core feature the quick search menu and shortcut run.",
		globalHotkeys: "Global hotkeys",
		saveHint: "Press Ctrl + Enter to save",
		record: "Press keys…",
		clearKey: "Remove shortcut",
		recordHint: "Use Ctrl, Alt, Shift or Win with a key, or press a function key.",
		globalHotkeysHint: "These shortcuts work across Windows while Obsidian is running. Click a shortcut and press the new keys. Press Esc to cancel."
	},
	ko: {
		commandCreateQuickNote: "빠른 노트 작성",
		commandOpenQuickSearch: "빠른 검색 열기",
		commandToggleObsidian: "옵시디언 열기/숨기기",
		electronUnavailable: "Quick Tray: Electron API를 사용할 수 없습니다. 명령은 등록됐지만 트레이/전역 단축키는 비활성화됩니다.",
		coreCommandMissing: "Quick Tray: {mode} 명령을 찾을 수 없습니다. 해당 코어 플러그인이 켜져 있는지 확인하세요.",
		obsidianWindowNotFound: "Quick Tray: Obsidian 창을 찾을 수 없습니다.",
		restartUnavailable: "Quick Tray: 이 Obsidian 빌드에서는 재시작을 사용할 수 없습니다.",
		trayIconFailed: "Quick Tray: 트레이 아이콘을 불러오지 못했습니다. 아이콘 경로를 확인하세요.",
		hotkeyRegisterFailed: "Quick Tray: 전역 단축키 {hotkey} 등록에 실패했습니다.",
		invalidQuickNoteData: "Quick Tray: 빠른 노트 데이터가 올바르지 않습니다.",
		openFailed: "{path}에 저장했지만 노트를 열 수 없습니다.",
		saving: "저장 중…",
		preview: "저장 경로 미리보기",
		sample: "예시 제목",
		invalidPath: "보관함 안의 경로를 입력하세요. . 또는 .. 폴더는 사용할 수 없습니다.",
		retry: "저장하지 못했습니다. 다시 시도하세요.",
		quickNoteCreated: "Quick Tray: {path} 생성됨",
		quickNoteCreateFailed: "Quick Tray: 빠른 노트 생성에 실패했습니다.",
		quickNote: "빠른 노트 작성",
		quickSearch: "빠른 검색",
		openHideObsidian: "옵시디언 열기/숨기기",
		restartObsidian: "옵시디언 재실행",
		quitObsidian: "옵시디언 종료",
		search: "검색",
		quickSwitcher: "빠른 전환기",
		quickNoteTitle: "빠른 노트 작성",
		title: "제목",
		body: "내용",
		untitled: "Untitled",
		bodyPlaceholder: "메모 내용을 입력하세요.",
		create: "생성",
		cancel: "취소",
		settingsTitle: "트레이 및 검색",
		trayHint: "창을 닫을 때의 동작과 트레이 아이콘, 빠른 검색 방식을 설정합니다.",
		noteSection: "빠른 노트",
		noteHint: "저장 위치와 이름을 정하세요. 아래 버튼을 누르면 커서 위치에 날짜나 제목이 들어갑니다.",
		titlePlaceholder: "노트 제목",
		year: "연도", month: "월", day: "일", date: "날짜", time: "시각", timestamp: "타임스탬프",
		closeToTrayName: "닫을 때 트레이로 숨기기",
		closeToTrayDesc: "옵시디언 창을 닫으면 종료하지 않고 숨깁니다.",
		quickNoteFolderName: "빠른 노트 위치",
		quickNoteFolderDesc: "보관함 기준 경로입니다.",
		quickNotePatternName: "빠른 노트 이름 규칙",
		quickNotePatternDesc: "하위 폴더는 /로 구분합니다. .md는 생략할 수 있습니다.",
		openCreatedNoteName: "생성한 노트 열기",
		openCreatedNoteDesc: "저장 후 옵시디언을 앞으로 가져와 새 노트를 엽니다. 트레이에 숨겨져 있어도 창이 열립니다.",
		trayIconName: "트레이 아이콘 이미지",
		trayIconDesc: "비워두면 현재 Obsidian 앱 아이콘을 사용합니다. ICO 또는 PNG 절대 경로를 입력하세요.",
		trayClickActionName: "트레이 아이콘 클릭 동작",
		trayClickActionDesc: "아이콘을 왼쪽 클릭할 때 실행할 동작입니다.",
		quickSearchModeName: "빠른 검색 동작",
		quickSearchModeDesc: "검색 메뉴와 단축키로 열 기능을 선택합니다.",
		globalHotkeys: "전역 단축키",
		saveHint: "Ctrl + Enter를 눌러 저장",
		record: "키를 눌러주세요…",
		clearKey: "단축키 해제",
		recordHint: "Ctrl, Alt, Shift, Win 중 하나와 다른 키를 함께 누르거나 기능 키(F1~F24)를 누르세요.",
		globalHotkeysHint: "옵시디언이 실행 중이면 Windows 어디서나 사용할 수 있습니다. 단축키를 클릭한 뒤 새 키 조합을 누르세요. Esc로 취소할 수 있습니다."
	}
} as const;

type TranslationKey = keyof typeof TRANSLATIONS.en;

const FALLBACK_TRAY_ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAsTAAALEwEAmpwYAAAFvmlUWHRYTUw6Y29tLmFkb2JlLnhtcAAAAAAAPD94cGFja2V0IGJlZ2luPSLvu78iIGlkPSJXNU0wTXBDZWhpSHpyZVN6TlRjemtjOWQiPz4gPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyIgeDp4bXB0az0iQWRvYmUgWE1QIENvcmUgMTAuMC1jMDAwIDI1LkcuZDIwZTQ2NiwgMjAyNS8xMi8wOC0yMDo1MDoyMSAgICAgICAgIj4gPHJkZjpSREYgeG1sbnM6cmRmPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5LzAyLzIyLXJkZi1zeW50YXgtbnMjIj4gPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9IiIgeG1sbnM6eG1wPSJodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvIiB4bWxuczpkYz0iaHR0cDovL3B1cmwub3JnL2RjL2VsZW1lbnRzLzEuMS8iIHhtbG5zOnBob3Rvc2hvcD0iaHR0cDovL25zLmFkb2JlLmNvbS9waG90b3Nob3AvMS4wLyIgeG1sbnM6eG1wTU09Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC9tbS8iIHhtbG5zOnN0RXZ0PSJodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvc1R5cGUvUmVzb3VyY2VFdmVudCMiIHhtcDpDcmVhdG9yVG9vbD0iQWRvYmUgUGhvdG9zaG9wIDI3LjggKFdpbmRvd3MpIiB4bXA6Q3JlYXRlRGF0ZT0iMjAyNi0wNy0wOFQxNDo1MjowNiswOTowMCIgeG1wOk1vZGlmeURhdGU9IjIwMjYtMDctMDhUMTQ6NTI6NTcrMDk6MDAiIHhtcDpNZXRhZGF0YURhdGU9IjIwMjYtMDctMDhUMTQ6NTI6NTcrMDk6MDAiIGRjOmZvcm1hdD0iaW1hZ2UvcG5nIiBwaG90b3Nob3A6Q29sb3JNb2RlPSIzIiB4bXBNTTpJbnN0YW5jZUlEPSJ4bXAuaWlkOjA5MTUwMTBjLWZjOTEtYzc0MC1iYWUwLTdhYjhkNThkOWFhZSIgeG1wTU06RG9jdW1lbnRJRD0ieG1wLmRpZDozZmFkMjVhNS0xNzFhLTMyNDAtYjcxOC0xMmYyODYxY2MzMTkiIHhtcE1NOk9yaWdpbmFsRG9jdW1lbnRJRD0ieG1wLmRpZDozZmFkMjVhNS0xNzFhLTMyNDAtYjcxOC0xMmYyODYxY2MzMTkiPiA8eG1wTU06SGlzdG9yeT4gPHJkZjpTZXE+IDxyZGY6bGkgc3RFdnQ6YWN0aW9uPSJjcmVhdGVkIiBzdEV2dDppbnN0YW5jZUlEPSJ4bXAuaWlkOjNmYWQyNWE1LTE3MWEtMzI0MC1iNzE4LTEyZjI4NjFjYzMxOSIgc3RFdnQ6d2hlbj0iMjAyNi0wNy0wOFQxNDo1MjowNiswOTowMCIgc3RFdnQ6c29mdHdhcmVBZ2VudD0iQWRvYmUgUGhvdG9zaG9wIDI3LjggKFdpbmRvd3MpIi8+IDxyZGY6bGkgc3RFdnQ6YWN0aW9uPSJzYXZlZCIgc3RFdnQ6aW5zdGFuY2VJRD0ieG1wLmlpZDowOTE1MDEwYy1mYzkxLWM3NDAtYmFlMC03YWI4ZDU4ZDlhYWUiIHN0RXZ0OndoZW49IjIwMjYtMDctMDhUMTQ6NTI6NTcrMDk6MDAiIHN0RXZ0OnNvZnR3YXJlQWdlbnQ9IkFkb2JlIFBob3Rvc2hvcCAyNy44IChXaW5kb3dzKSIgc3RFdnQ6Y2hhbmdlZD0iLyIvPiA8L3JkZjpTZXE+IDwveG1wTU06SGlzdG9yeT4gPC9yZGY6RGVzY3JpcHRpb24+IDwvcmRmOlJERj4gPC94OnhtcG1ldGE+IDw/eHBhY2tldCBlbmQ9InIiPz7pxcxYAAACiklEQVQ4jaWTTUjTcRzGn9//df+X/ede3cSmuS2taWCIRQQZhJ2CokhQOhYUdOkWRZfqEN0kIaGuBUHQoZuRJyHQJILMNNpkTjedb3Nv//dA2HTt6HN6Lt8Pz/P7/r7Etm0cRkzV3Lk+iiqs7+QFVCo6TI1EQt7Iow9fXtyybRg0xdUG3008rgcclKqq4FmhrTkU/imJCh+Th7iZxNsRpyDhf1H7QxWoWgXFYgGiIJ2ORmNJSWH5irGNgDM+fDw8cE+nNsAKFhiHWQMwVdMePgbbtkAIJUVjka+EskBzFlZmLZTNHHo6Lo6a9M5UQc3NMgeqMFUT6w7CMHW4ZO8pyclBM0sghCCfM6F4CWiHiq62syO53cQsQ/ONFbKpPJYTGyju6j3BowScg4AQgKIJBCcNXrRhs8VA2cpCQ64xwef3SzBNC9Oa+4aL20LfoBuriTIkFwWGI3vd3XTTuewODZvSGxMQVocoSnFZls+PPfgOtayhs1dAR9yFQMgFhwQE/M3toiAPZzYWGxOInLdboH0PRRegmwxeP/kBImxhLVWBz+/D4JVemLqKE5EzbzxKyxEAz+sALj48xLH8NUbQ0dblwty3JBb+zMPnd2POSGN7M4/b9y9hJZOezG7/nQTi9QnS5amnfiq63Onrf2WzefhaBFh0KzweD3gHj+xSHhMf582cOXN1bT2jApfrATqTVlfVzLi3LDP9nQMvk8kE3E1eKIoCjmPhiwfxa+73s5JVUHku2PgGgZAMzSghVZ4Y866IRrlg3PX4FSJLUpdTUViW5rGlUZ8ozQmK2r+AmuMdLBxwo2JvYjE1M27YreOqXkDJsNuckG6C0b3rOwvTNMXufbDa9g57zv8AX8jz1zu+4ZcAAAAASUVORK5CYII=";

type ElectronApi = {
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

type ElectronAppLike = {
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
	setMenu?: (menu: unknown) => void;
	on?: (event: string, callback: (...args: unknown[]) => void) => void;
	removeListener?: (event: string, callback: (...args: unknown[]) => void) => void;
	webContents?: WebContentsLike;
};

type WebContentsLike = {
	send: (channel: string) => void;
	on?: (event: string, callback: (...args: unknown[]) => void) => void;
};

type GlobalShortcutLike = {
	register: (accelerator: string, callback: () => void) => boolean;
	unregister: (accelerator: string) => void;
};

export default class QuickTrayPlugin extends Plugin {
	settings!: QuickTraySettings;
	language: SupportedLanguage = "en";
	private electron: ElectronApi | null = null;
	private tray: TrayLike | null = null;
	private closeHandler: ((event: unknown) => void) | null = null;
	private beforeUnloadHandler: ((event: BeforeUnloadEvent) => void) | null = null;
	private registeredGlobalHotkeys: string[] = [];
	private failedGlobalHotkeys = new Set<string>();
	private quickNoteModal: QuickNoteModal | null = null;
	private quickNoteWindow: BrowserWindowInstanceLike | null = null;
	private isQuitting = false;
	private recording = false;

	async onload(): Promise<void> {
		const loadedSettings = (await this.loadData()) as Partial<QuickTraySettings> | null;
		this.settings = Object.assign({}, DEFAULT_SETTINGS, loadedSettings);
		this.language = detectLanguage();
		this.electron = getElectronApi();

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
		this.recording = false;
		this.unregisterGlobalHotkeys();
		this.removeCloseToTrayHandler();
		this.destroyTray();
		this.quickNoteWindow?.close?.();
		this.quickNoteWindow = null;
		this.quickNoteModal?.close();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	refreshTray(): void {
		this.removeCloseToTrayHandler();
		this.destroyTray();
		this.createTray();
		if (this.tray) this.installCloseToTrayHandler();
	}

	openQuickNoteModal(): void {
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
		});
		this.quickNoteModal.open();
	}

	buildNotePath(title: string, now = new Date()): string {
		const tokens: Record<string, string> = {
			year: String(now.getFullYear()),
			month: pad(now.getMonth() + 1),
			day: pad(now.getDate()),
			date: formatDate(now),
			time: formatTime(now),
			timestamp: formatTimestamp(now)
		};
		const expand = (value: string) => value.replace(/{{(\w+)}}/g, (match, key) =>
			Object.prototype.hasOwnProperty.call(tokens, key) ? tokens[key]! : match);
		const folder = expand(this.settings.quickNoteFolder.trim()).replaceAll("\\", "/");
		const pattern = this.settings.quickNoteNamePattern.trim() || DEFAULT_SETTINGS.quickNoteNamePattern;
		tokens.title = sanitizeFileName(title.trim(), this.t("untitled"));
		const name = sanitizePathSegment(expand(pattern).replace(/\.md$/i, ""));
		if ([folder, name].some(part => /^(?:[A-Za-z]:|\/\/)/.test(part)
			|| part.split("/").some(segment => /^\.{1,2}$/.test(segment.trim()))) || name.endsWith("/")) {
			throw new Error(this.t("invalidPath"));
		}
		return normalizePath([folder, name + ".md"].filter(Boolean).join("/"));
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
		if (!app?.relaunch || !app.exit) {
			new Notice(this.t("restartUnavailable"));
			return;
		}
		this.isQuitting = true;
		app.relaunch();
		app.exit(0);
	}

	quitObsidian(): void {
		this.isQuitting = true;
		const app = this.electron?.app;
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
			const closeEvent = event as { preventDefault?: () => void };
			closeEvent.preventDefault?.();
			win.hide?.();
		};

		this.beforeUnloadHandler = (event) => {
			if (this.isQuitting) {
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			this.hideWindow();
		};

		win.on("close", this.closeHandler);
		window.addEventListener("beforeunload", this.beforeUnloadHandler, true);
	}

	private removeCloseToTrayHandler(): void {
		const win = this.getWindow();
		if (this.closeHandler && win?.removeListener) {
			win.removeListener("close", this.closeHandler);
		}
		if (this.beforeUnloadHandler) {
			window.removeEventListener("beforeunload", this.beforeUnloadHandler, true);
		}
		this.closeHandler = null;
		this.beforeUnloadHandler = null;
	}

	private createTray(): void {
		const electron = this.electron;
		if (!electron?.Tray || !electron.Menu || !electron.nativeImage || this.tray) {
			return;
		}

		try {
			const image = this.createTrayImage(electron.nativeImage);
			this.tray = new electron.Tray(image);
			this.tray.setToolTip?.("Obsidian Quick Tray");
			this.tray.on?.("click", () => this.runTrayClickAction());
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
		if (!this.tray || !this.electron?.Menu) {
			return;
		}

		const menu = this.electron.Menu.buildFromTemplate([
			{ label: this.t("quickNote"), click: () => this.openQuickNoteModal() },
			{ label: this.t("quickSearch"), click: () => this.openQuickSearch() },
			{ type: "separator" },
			{ label: this.t("openHideObsidian"), click: () => this.toggleObsidianWindow() },
			{ label: this.t("restartObsidian"), click: () => this.restartObsidian() },
			{ type: "separator" },
			{ label: this.t("quitObsidian"), click: () => this.quitObsidian() }
		]);

		this.tray.setContextMenu?.(menu);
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
			if (this.tray) {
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
			if (!this.registeredGlobalHotkeys.includes(normalized) && globalShortcut.register(normalized, callback)) {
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
		new Notice(this.t("hotkeyRegisterFailed", { hotkey: accelerator }));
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

		if (electron.getCurrentWindow) {
			return electron.getCurrentWindow();
		}

		const focused = electron.BrowserWindow?.getFocusedWindow?.();
		if (focused && focused !== this.quickNoteWindow) {
			return focused;
		}

		const windows = electron.BrowserWindow?.getAllWindows?.();
		return windows?.find(win => win !== this.quickNoteWindow) ?? null;
	}

	private openDetachedQuickNoteWindow(): boolean {
		const BrowserWindow = this.electron?.BrowserWindow;
		if (!BrowserWindow) {
			return false;
		}

		if (this.quickNoteWindow && !this.quickNoteWindow.isDestroyed?.()) {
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
				title: this.t("quickNoteTitle"),
				show: false,
				resizable: true,
				minimizable: false,
				maximizable: false,
				fullscreenable: false,
				autoHideMenuBar: true,
				backgroundColor: dark ? "#202124" : "#ffffff",
				webPreferences: {
					nodeIntegration: true,
					contextIsolation: false,
					sandbox: false
				}
			});

			this.quickNoteWindow = win;
			if (!win.webContents?.on) throw new Error("No note window messaging");
			let saving = false;
			win.setMenu?.(null);
			win.on?.("closed", () => {
				if (this.quickNoteWindow === win) this.quickNoteWindow = null;
			});
			win.webContents?.on?.("ipc-message", (_event, channel, payload) => {
				if (saving || this.quickNoteWindow !== win) return;
				if (channel === "quick-tray-submit") {
					saving = true;
					void this.submitDetachedQuickNote(payload, win).finally(() => {
						saving = false;
					});
				}
				if (channel === "quick-tray-cancel") {
					win.close?.();
				}
			});

			const loadPromise = win.loadURL?.(buildQuickNoteWindowUrl({
				quickNoteTitle: this.t("quickNoteTitle"),
				title: this.t("titlePlaceholder"),
				body: this.t("body"),
				untitled: this.t("untitled"),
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
				win.show?.();
				win.focus?.();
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

	private async submitDetachedQuickNote(payload: unknown, win: BrowserWindowInstanceLike): Promise<void> {
		if (!isQuickNotePayload(payload)) {
			new Notice(this.t("invalidQuickNoteData"));
			return;
		}

		try {
			await this.createQuickNote(payload.title, payload.body);
			win.close?.();
		} catch (error) {
			console.error("Quick Tray: failed to create quick note.", error);
			new Notice(this.t("quickNoteCreateFailed"));
			if (!win.isDestroyed?.()) win.webContents?.send("quick-tray-retry");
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
		this.titleEl.setText(this.plugin.t("quickNoteTitle"));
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

function isQuickNotePayload(value: unknown): value is { title: string; body: string } {
	if (!value || typeof value !== "object") {
		return false;
	}

	const payload = value as Record<string, unknown>;
	return typeof payload.title === "string" && typeof payload.body === "string";
}

function readThemeColor(variable: string): string {
	if (typeof document === "undefined") return "";
	const probe = document.createElement("span");
	probe.style.color = "var(" + variable + ", transparent)";
	document.body.appendChild(probe);
	const color = getComputedStyle(probe).color;
	probe.remove();
	// Only pass opaque, browser-normalized RGB values into the detached document.
	return /^rgb\(\d+, \d+, \d+\)$/.test(color) ? color : "";
}

function buildQuickNoteWindowUrl(labels: {
	accent: string;
	onAccent: string;
	quickNoteTitle: string;
	title: string;
	body: string;
	untitled: string;
	dark: boolean;
	darkHeader: boolean;
	bodyPlaceholder: string;
	create: string;
	saveHint: string;
	saving: string;
	retry: string;
	cancel: string;
}): string {
	const html = `<!doctype html>
<html class="${labels.dark ? "dark" : ""}">
<head>
	<meta charset="utf-8">
	<title>${escapeHtml(labels.quickNoteTitle)}</title>
	<style>
		:root {
			color-scheme: ${labels.dark ? "dark" : "light"};
			--surface: #fff; --ink: #24252a; --muted: #747681; --line: #e5e6ea; --accent: ${labels.accent || "#6951cd"};
			font: 14px "Segoe UI", "Malgun Gothic", sans-serif;
		}
		:root.dark {
			--surface: #202124; --ink: #ececf0; --muted: #a4a5ae; --line: #3b3c42; --accent: ${labels.accent || "#7257d9"};
		}
		* { box-sizing: border-box; }
		body { margin: 0; color: var(--ink); background: var(--surface); }
		header { height: 32px; padding: 0 140px 0 16px; font-size: 12px; line-height: 32px; -webkit-app-region: drag; }
		header + main { height: calc(100vh - 32px); }
		main { height: 100vh; display: grid; grid-template-rows: auto 1fr auto; padding: 0 24px; }
		input, textarea {
			width: 100%; min-height: 0; border: 0; background: transparent;
			font: inherit; color: inherit; outline: none;
		}
		input { padding: 19px 0 14px; font-size: 21px; font-weight: 600; border-bottom: 1px solid var(--line); }
		input:focus { border-color: var(--accent); }
		textarea { resize: none; padding: 16px 0; font-size: 15px; line-height: 1.7; }
		::placeholder { color: var(--muted); }
		.actions { display: flex; gap: 8px; align-items: center; border-top: 1px solid var(--line); padding: 14px 0; }
		kbd { color: var(--muted); font: 12px "Segoe UI", sans-serif; }
		#error { margin-right: auto; color: #e45656; font-size: 12px; }
		.actions:has(#error:not(:empty)) kbd { display: none; }
		button { font: inherit; font-weight: 500; border-radius: 7px; height: 33px; padding: 0 18px;
			background: transparent; color: inherit; border: 1px solid var(--line); cursor: pointer; }
		button:hover { background: #8882; }
		button.primary { background: var(--accent); border-color: transparent; color: ${labels.onAccent || "white"}; }
		button.primary:hover { filter: brightness(1.1); }
		button:disabled { opacity: .65; cursor: wait; }
	</style>
</head>
<body>
	${labels.darkHeader ? "<header>" + escapeHtml(labels.quickNoteTitle) + "</header>" : ""}
	<main>
		<input id="title" aria-label="${escapeHtml(labels.title)}" placeholder="${escapeHtml(labels.title)}" autocomplete="off">
		<textarea id="body" aria-label="${escapeHtml(labels.body)}" placeholder="${escapeHtml(labels.bodyPlaceholder)}"></textarea>
		<div class="actions">
			<kbd>${escapeHtml(labels.saveHint)}</kbd>
			<span id="error" role="alert"></span>
			<button id="cancel">${escapeHtml(labels.cancel)}</button>
			<button id="submit" class="primary">${escapeHtml(labels.create)}</button>
		</div>
	</main>
	<script>
		const { ipcRenderer } = require("electron");
		const title = document.getElementById("title");
		const body = document.getElementById("body");
		const button = document.getElementById("submit");
		const error = document.getElementById("error");
		ipcRenderer.on("quick-tray-retry", () => {
			button.disabled = title.readOnly = body.readOnly = false;
			button.textContent = ${JSON.stringify(labels.create)};
			error.textContent = ${JSON.stringify(labels.retry)};
		});
		const submit = () => {
			if (button.disabled) return;
			button.disabled = title.readOnly = body.readOnly = true;
			button.textContent = ${JSON.stringify(labels.saving)};
			error.textContent = "";
			ipcRenderer.send("quick-tray-submit", {
				title: title.value.trim() || ${JSON.stringify(labels.untitled)},
				body: body.value.trim()
			});
		};
		document.getElementById("submit").addEventListener("click", submit);
		document.getElementById("cancel").addEventListener("click", () => ipcRenderer.send("quick-tray-cancel"));
		document.addEventListener("keydown", (event) => {
			if (event.isComposing) return;
			if ((event.ctrlKey || event.metaKey) && event.key === "Enter") submit();
			if (event.key === "Escape") ipcRenderer.send("quick-tray-cancel");
		});
		title.focus();
	</script>
</body>
</html>`;

	return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

class QuickTraySettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: QuickTrayPlugin) {
		super(app, plugin);
	}

	display(): void {
		this.hide();
		this.plugin.refreshLanguage();
		this.containerEl.empty();

		const tray = this.group("settingsTitle", "trayHint");
		new Setting(tray)
			.setName(this.plugin.t("closeToTrayName"))
			.setDesc(this.plugin.t("closeToTrayDesc"))
			.addToggle((toggle) => {
				toggle
					.setValue(this.plugin.settings.closeToTray)
					.onChange(async (value) => {
						this.plugin.settings.closeToTray = value;
						await this.plugin.saveSettings();
						this.plugin.refreshTray();
					});
			});

		new Setting(tray)
			.setName(this.plugin.t("trayIconName"))
			.setDesc(this.plugin.t("trayIconDesc"))
			.addText((text) => {
				text
					.setPlaceholder("C:\\Path\\To\\icon.ico")
					.setValue(this.plugin.settings.customTrayIconPath)
					.onChange(async (value) => {
						this.plugin.settings.customTrayIconPath = value;
						await this.plugin.saveSettings();
						this.plugin.refreshTray();
					});
			});

		new Setting(tray)
			.setName(this.plugin.t("trayClickActionName"))
			.setDesc(this.plugin.t("trayClickActionDesc"))
			.addDropdown((dropdown) => {
				dropdown
					.addOption("toggle-obsidian", this.plugin.t("openHideObsidian"))
					.addOption("quick-note", this.plugin.t("quickNote"))
					.addOption("quick-search", this.plugin.t("quickSearch"))
					.setValue(this.plugin.settings.trayClickAction)
					.onChange(async (value) => {
						this.plugin.settings.trayClickAction = value as TrayClickAction;
						await this.plugin.saveSettings();
					});
			});

		new Setting(tray)
			.setName(this.plugin.t("quickSearchModeName"))
			.setDesc(this.plugin.t("quickSearchModeDesc"))
			.addDropdown((dropdown) => {
				dropdown
					.addOption("search", this.plugin.t("search"))
					.addOption("quick-switcher", this.plugin.t("quickSwitcher"))
					.setValue(this.plugin.settings.quickSearchMode)
					.onChange(async (value) => {
						this.plugin.settings.quickSearchMode = value as QuickSearchMode;
						await this.plugin.saveSettings();
					});
			});

		const notes = this.group("noteSection", "noteHint");
		this.addPathSetting(notes, "quickNoteFolder");
		this.addPathSetting(notes, "quickNoteNamePattern");
		const preview = new Setting(notes).setName(this.plugin.t("preview"));
		preview.settingEl.addClass("quick-tray-preview");
		this.updatePreview = () => {
			try {
				preview.setDesc(this.plugin.buildNotePath(this.plugin.t("sample")));
			} catch {
				preview.setDesc(this.plugin.t("invalidPath"));
			}
		};
		this.updatePreview();

		new Setting(notes)
			.setName(this.plugin.t("openCreatedNoteName"))
			.setDesc(this.plugin.t("openCreatedNoteDesc"))
			.addToggle((toggle) => {
				toggle
					.setValue(this.plugin.settings.openCreatedNote)
					.onChange(async (value) => {
						this.plugin.settings.openCreatedNote = value;
						await this.plugin.saveSettings();
					});
			});

		const hotkeys = this.group("globalHotkeys", "globalHotkeysHint");
		this.addHotkeySetting(hotkeys, this.plugin.t("quickNote"), "quickNoteHotkey");
		this.addHotkeySetting(hotkeys, this.plugin.t("quickSearch"), "quickSearchHotkey");
		this.addHotkeySetting(hotkeys, this.plugin.t("openHideObsidian"), "toggleObsidianHotkey");
	}

	private group(title: TranslationKey, hint: TranslationKey): HTMLElement {
		const section = this.containerEl.createDiv({ cls: "quick-tray-section" });
		section.createEl("h3", { text: this.plugin.t(title) });
		const card = section.createDiv({ cls: "quick-tray-card" });
		card.createDiv({ cls: "quick-tray-intro", text: this.plugin.t(hint) });
		return card;
	}

	private updatePreview!: () => void;

	private addPathSetting(card: HTMLElement, key: "quickNoteFolder" | "quickNoteNamePattern"): void {
		const folder = key === "quickNoteFolder";
		const setting = new Setting(card)
			.setName(this.plugin.t(folder ? "quickNoteFolderName" : "quickNotePatternName"))
			.setDesc(this.plugin.t(folder ? "quickNoteFolderDesc" : "quickNotePatternDesc"));
		setting.settingEl.addClass("quick-tray-path");
		setting.addText(text => {
			text.setPlaceholder(DEFAULT_SETTINGS[key]).setValue(this.plugin.settings[key])
				.onChange(async value => {
					this.plugin.settings[key] = value;
					this.updatePreview();
					await this.plugin.saveSettings();
				});
			const input = text.inputEl;
			const row = setting.settingEl.createDiv({ cls: "quick-tray-tokens" });
			const tokens: TranslationKey[] = ["year", "month", "day", "date", "time", "timestamp"];
			if (!folder) tokens.push("title");
			for (const token of tokens) {
				const label = "{{" + token + "}}";
				const button = row.createEl("button", { text: this.plugin.t(token), attr: { type: "button", title: label } });
				button.addEventListener("click", () => {
					input.setRangeText(label, input.selectionStart ?? input.value.length,
						input.selectionEnd ?? input.value.length, "end");
					input.dispatchEvent(new Event("input", { bubbles: true }));
					input.focus();
				});
			}
		});
	}

	private cancelRecording?: () => void;

	hide(): void {
		this.cancelRecording?.();
	}

	private addHotkeySetting(card: HTMLElement, name: string, key: HotkeyKey): void {
		const setting = new Setting(card).setName(name);
		const control = setting.controlEl;
		control.addClass("quick-tray-keys");
		const edit = control.createEl("button", { attr: { type: "button" } });
		const removeLabel = name + " · " + this.plugin.t("clearKey");
		const remove = control.createEl("button", {
			text: "×", attr: { type: "button", title: removeLabel, "aria-label": removeLabel }
		});
		const render = () => {
			const value = this.plugin.settings[key];
			edit.textContent = value ? value.replaceAll("+", " + ") : "+";
			edit.setAttribute("aria-label", name + " · " + edit.textContent);
			edit.classList.remove("mod-cta");
			remove.hidden = !value;
		};
		render();
		remove.onclick = async () => {
			this.hide();
			await this.plugin.changeHotkey(key, "");
			render();
		};
		edit.onclick = () => {
			this.hide();
			edit.focus();
			this.plugin.beginRecording();
			edit.textContent = this.plugin.t("record");
			edit.classList.add("mod-cta");
			const host = edit.ownerDocument.defaultView!;
			const stop = () => {
				host.removeEventListener("keydown", capture, true);
				host.removeEventListener("blur", cancel);
				edit.removeEventListener("blur", cancel);
				this.cancelRecording = undefined;
			};
			const cancel = () => {
				stop();
				this.plugin.endRecording();
				render();
			};
			const capture = async (event: KeyboardEvent) => {
				event.preventDefault();
				event.stopImmediatePropagation();
				if (event.repeat || event.isComposing) return;
				if (event.key === "Escape") return cancel();
				if (/^(Control|Alt|Shift|Meta|OS)(Left|Right)$/.test(event.code)) return;
				const shortcut = recordedShortcut(event);
				if (!shortcut) {
					new Notice(this.plugin.t("recordHint"));
					return;
				}
				stop();
				await this.plugin.changeHotkey(key, shortcut);
				render();
			};
			this.cancelRecording = cancel;
			host.addEventListener("keydown", capture, true);
			host.addEventListener("blur", cancel);
			edit.addEventListener("blur", cancel);
		};
	}
}

function recordedShortcut(event: KeyboardEvent): string | null {
	const modifiers = [];
	if (event.ctrlKey) modifiers.push("Ctrl");
	if (event.altKey) modifiers.push("Alt");
	if (event.shiftKey) modifiers.push("Shift");
	if (event.metaKey) modifiers.push("Super");
	const code = event.code;
	if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return [...modifiers, code].join("+");
	if (!modifiers.length) return null;
	const special: Record<string, string> = {
		Space: "Space", Enter: "Enter", Tab: "Tab", Backspace: "Backspace", Delete: "Delete",
		Insert: "Insert", Home: "Home", End: "End", PageUp: "PageUp", PageDown: "PageDown",
		ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right",
		Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", Minus: "-", Equal: "=",
		BracketLeft: "[", BracketRight: "]", Backslash: "\\", Backquote: "\x60"
	};
	const key = /^(Key[A-Z]|Digit[0-9])$/.test(code) ? code.slice(-1) :
		/^Numpad[0-9]$/.test(code) ? "num" + code.slice(-1) : special[code];
	return key ? [...modifiers, key].join("+") : null;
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

function detectLanguage(): SupportedLanguage {
	const language = getLanguage().toLowerCase();
	return language === "ko" || language.startsWith("ko-") ? "ko" : "en";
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

function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll("\"", "&quot;");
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

async function ensureFolder(app: App, folder: string): Promise<void> {
	const parts = normalizePath(folder).split("/").filter(Boolean);
	let current = "";

	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

function buildNoteContent(title: string, body: string): string {
	const lines = [`# ${title}`, ""];
	if (body.trim()) {
		lines.push(body.trim(), "");
	}
	return lines.join("\n");
}

function sanitizeFileName(value: string, fallback = "Untitled"): string {
	return value.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim() || fallback;
}

function sanitizePathSegment(value: string): string {
	return value.replace(/[\\:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim() || "Untitled";
}

function formatDate(date: Date): string {
	return [
		date.getFullYear(),
		pad(date.getMonth() + 1),
		pad(date.getDate())
	].join("-");
}

function formatTime(date: Date): string {
	return [pad(date.getHours()), pad(date.getMinutes())].join("-");
}

function formatTimestamp(date: Date): string {
	return [
		date.getFullYear(),
		pad(date.getMonth() + 1),
		pad(date.getDate()),
		pad(date.getHours()),
		pad(date.getMinutes()),
		pad(date.getSeconds())
	].join("");
}

function pad(value: number): string {
	return value.toString().padStart(2, "0");
}
