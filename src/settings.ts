import { App, Notice, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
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

interface Row {
	name: string;
	desc?: string;
	render: (setting: Setting) => void;
}

interface Section {
	heading: string;
	hint: string;
	rows: Row[];
}

export class QuickTraySettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: QuickTrayPlugin) {
		super(app, plugin);
	}

	// The search index and both renderers share all labels and controls.
	private sections(): Section[] {
		const t = (key: TranslationKey) => this.plugin.t(key);
		const toggle = (key: "closeToTray" | "openCreatedNote") => (setting: Setting) => {
			setting.settingEl.addClass("quick-tray-toggle");
			setting.addToggle(control => control.setValue(this.plugin.settings[key]).onChange(async value => {
				this.plugin.settings[key] = value;
				if (key === "closeToTray") this.plugin.refreshCloseBehavior();
				await this.plugin.saveSettings();
			}));
		};
		return [
			{ heading: t("settingsTitle"), hint: t("trayHint"), rows: [
				{ name: t("closeToTrayName"), desc: t("closeToTrayDesc"), render: toggle("closeToTray") },
				{ name: t("trayIconName"), desc: t("trayIconDesc"), render: setting => {
					setting.addText(text => {
						text.setPlaceholder("C:\\Path\\To\\icon.ico").setValue(this.plugin.settings.customTrayIconPath);
						text.inputEl.addEventListener("change", () => {
							this.plugin.settings.customTrayIconPath = text.inputEl.value;
							this.plugin.refreshIcon();
							void this.plugin.saveSettings().catch(error => this.reportError(error));
						});
					});
				} },
				{ name: t("trayClickActionName"), desc: t("trayClickActionDesc"), render: setting => {
					setting.addDropdown(dropdown => dropdown
						.addOption("toggle-obsidian", t("openHideObsidian"))
						.addOption("quick-note", t("quickNote"))
						.addOption("quick-search", t("quickSearch"))
						.setValue(this.plugin.settings.trayClickAction)
						.onChange(async value => {
							this.plugin.settings.trayClickAction = value as TrayClickAction;
							await this.plugin.saveSettings();
						}));
				} },
				{ name: t("quickSearchModeName"), desc: t("quickSearchModeDesc"), render: setting => {
					setting.addDropdown(dropdown => dropdown
						.addOption("search", t("search"))
						.addOption("quick-switcher", t("quickSwitcher"))
						.setValue(this.plugin.settings.quickSearchMode)
						.onChange(async value => {
							this.plugin.settings.quickSearchMode = value as QuickSearchMode;
							await this.plugin.saveSettings();
						}));
				} }
			] },
			{ heading: t("noteSection"), hint: t("noteHint"), rows: [
				{ name: t("quickNoteFolderName"), desc: t("quickNoteFolderDesc"),
					render: setting => this.addPathSetting(setting, "quickNoteFolder") },
				{ name: t("quickNotePatternName"), desc: t("quickNotePatternDesc"),
					render: setting => this.addPathSetting(setting, "quickNoteNamePattern") },
				{ name: t("preview"), render: preview => {
					preview.settingEl.addClass("quick-tray-preview");
					this.updatePreview = () => {
						try {
							preview.setDesc(this.plugin.buildNotePath(t("sample")));
						} catch {
							preview.setDesc(t("invalidPath"));
						}
					};
					this.updatePreview();
				} },
				{ name: t("openCreatedNoteName"), desc: t("openCreatedNoteDesc"), render: toggle("openCreatedNote") }
			] },
			{ heading: t("globalHotkeys"), hint: t("globalHotkeysHint"), rows: [
				{ name: t("quickNote"), render: setting => this.addHotkeySetting(setting, t("quickNote"), "quickNoteHotkey") },
				{ name: t("quickSearch"), render: setting => this.addHotkeySetting(setting, t("quickSearch"), "quickSearchHotkey") },
				{ name: t("openHideObsidian"), render: setting => this.addHotkeySetting(setting, t("openHideObsidian"), "toggleObsidianHotkey") }
			] }
		];
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return this.sections().map(({ heading, hint, rows }) => ({
			type: "group",
			heading,
			cls: "quick-tray-section",
			items: [
				{
					name: hint,
					searchable: false,
					render(setting) {
						setting.settingEl.parentElement?.addClass("quick-tray-card");
						setting.settingEl.addClass("quick-tray-intro");
					}
				},
				...rows
			]
		}));
	}

	// Obsidian 1.8.7–1.12 renders settings through display().
	display(): void {
		this.hide();
		this.plugin.refreshLanguage();
		this.containerEl.empty();
		for (const { heading, hint, rows } of this.sections()) {
			const section = this.containerEl.createDiv({ cls: "quick-tray-section" });
			new Setting(section).setName(heading).setHeading();
			const card = section.createDiv({ cls: "quick-tray-card" });
			card.createDiv({ cls: "quick-tray-intro", text: hint });
			for (const row of rows) {
				const setting = new Setting(card).setName(row.name);
				if (row.desc) setting.setDesc(row.desc);
				row.render(setting);
			}
		}
	}

	private reportError(error: unknown): void {
		console.error("Quick Tray: failed to save settings.", error);
		new Notice(this.plugin.t("settingsSaveFailed"));
	}

	private updatePreview?: () => void;

	private addPathSetting(setting: Setting, key: "quickNoteFolder" | "quickNoteNamePattern"): void {
		const folder = key === "quickNoteFolder";
		setting.settingEl.addClass("quick-tray-path");
		setting.addText(text => {
			text.setPlaceholder(DEFAULT_SETTINGS[key]).setValue(this.plugin.settings[key])
				.onChange(async value => {
					this.plugin.settings[key] = value;
					if (folder) this.plugin.refreshDestination();
					this.updatePreview?.();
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

	private addHotkeySetting(setting: Setting, name: string, key: HotkeyKey): void {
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
		remove.onclick = () => {
			this.hide();
			void this.plugin.changeHotkey(key, "").then(render).catch(error => this.reportError(error));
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
			const capture = (event: KeyboardEvent) => {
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
				void this.plugin.changeHotkey(key, shortcut).then(render).catch(error => this.reportError(error));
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
