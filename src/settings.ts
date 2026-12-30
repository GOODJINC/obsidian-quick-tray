import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import type QuickTrayPlugin from "./main";
import type { TranslationKey } from "./i18n";

export interface QuickTraySettings {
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

export type HotkeyKey = "quickNoteHotkey" | "quickSearchHotkey" | "toggleObsidianHotkey";

type QuickSearchMode = "search" | "quick-switcher";
type TrayClickAction = "toggle-obsidian" | "quick-note" | "quick-search";
export const DEFAULT_SETTINGS: QuickTraySettings = {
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

export class QuickTraySettingTab extends PluginSettingTab {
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
						this.plugin.refreshCloseBehavior();
					});
			});

		new Setting(tray)
			.setName(this.plugin.t("trayIconName"))
			.setDesc(this.plugin.t("trayIconDesc"))
			.addText((text) => {
				text.setPlaceholder("C:\\Path\\To\\icon.ico").setValue(this.plugin.settings.customTrayIconPath);
				text.inputEl.addEventListener("change", async () => {
					this.plugin.settings.customTrayIconPath = text.inputEl.value;
					this.plugin.refreshIcon();
					await this.plugin.saveSettings();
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
					if (folder) this.plugin.refreshDestination();
					this.updatePreview();
					await this.plugin.saveSettings();
				});
			const input = text.inputEl;
			const row = setting.settingEl.createDiv({ cls: "quick-tray-tokens" });
			const tokens: TranslationKey[] = ["year", "month", "day", "hour", "minute", "second", "date", "time", "timestamp"];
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
