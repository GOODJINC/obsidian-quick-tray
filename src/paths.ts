import { App, normalizePath } from "obsidian";
import { DEFAULT_SETTINGS, type QuickTraySettings } from "./settings";

function timeTokens(now: Date): Record<string, string> {
	return {
		year: String(now.getFullYear()),
		month: pad(now.getMonth() + 1),
		day: pad(now.getDate()),
		hour: pad(now.getHours()),
		minute: pad(now.getMinutes()),
		second: pad(now.getSeconds()),
		date: formatDate(now),
		time: formatTime(now),
		timestamp: formatTimestamp(now)
	};
}

function expand(value: string, tokens: Record<string, string>): string {
	return value.replace(/{{(\w+)}}/g, (match: string, key: string) =>
		Object.prototype.hasOwnProperty.call(tokens, key) ? tokens[key]! : match);
}

export function noteFolder(settings: QuickTraySettings, now: Date): string {
	return expand(settings.quickNoteFolder.trim(), timeTokens(now)).replaceAll("\\", "/");
}

export function buildNotePath(settings: QuickTraySettings, title: string, now: Date, untitled: string, invalidPath: string): string {
	const folder = noteFolder(settings, now);
	const tokens = timeTokens(now);
	const pattern = settings.quickNoteNamePattern.trim() || DEFAULT_SETTINGS.quickNoteNamePattern;
	tokens.title = sanitizeFileName(title.trim(), untitled);
	const name = sanitizePathSegment(expand(pattern, tokens).replace(/\.md$/i, ""));
	if ([folder, name].some(part => /^(?:[A-Za-z]:|\/\/)/.test(part)
		|| part.split("/").some(segment => /^\.{1,2}$/.test(segment.trim()))) || name.endsWith("/")) {
		throw new Error(invalidPath);
	}
	return normalizePath([folder, name + ".md"].filter(Boolean).join("/"));
}

export async function ensureFolder(app: App, folder: string): Promise<void> {
	const parts = normalizePath(folder).split("/").filter(Boolean);
	let current = "";

	for (const part of parts) {
		current = current ? `${current}/${part}` : part;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

export function buildNoteContent(title: string, body: string): string {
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
