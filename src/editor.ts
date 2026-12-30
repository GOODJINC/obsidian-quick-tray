export function isQuickNotePayload(value: unknown): value is { title: string; body: string } {
	if (!value || typeof value !== "object") {
		return false;
	}

	const payload = value as Record<string, unknown>;
	return typeof payload.title === "string" && typeof payload.body === "string";
}

export function readThemeColor(variable: string): string {
	if (typeof activeDocument === "undefined") return "";
	const probe = activeDocument.body.createSpan();
	probe.style.color = "var(" + variable + ", transparent)";
	const color = probe.ownerDocument.defaultView?.getComputedStyle(probe).color ?? "";
	probe.remove();
	// Only pass opaque, browser-normalized RGB values into the detached document.
	return /^rgb\(\d+, \d+, \d+\)$/.test(color) ? color : "";
}

// Only this fixed script runs in the sandbox. Note text is returned as data, never as code.
export const WAIT_FOR_NOTE = `new Promise(resolve => {
	const title = document.getElementById("title");
	const body = document.getElementById("body");
	const button = document.getElementById("submit");
	const cancel = document.getElementById("cancel");
	const error = document.getElementById("error");
	if (button.disabled) {
		button.disabled = title.readOnly = body.readOnly = false;
		button.textContent = button.dataset.create;
		error.textContent = error.dataset.retry;
		document.getElementById("hint").hidden = true;
	}
	const finish = value => {
		document.removeEventListener("keydown", keydown);
		button.onclick = cancel.onclick = null;
		resolve(value);
	};
	const submit = () => {
		button.disabled = title.readOnly = body.readOnly = true;
		button.dataset.create = button.textContent;
		button.textContent = button.dataset.saving;
		error.textContent = "";
		document.getElementById("hint").hidden = false;
		finish({ title: title.value, body: body.value });
	};
	const keydown = event => {
		if (event.isComposing || event.repeat) return;
		if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
			event.preventDefault();
			submit();
		} else if (event.key === "Escape") finish(null);
	};
	button.onclick = submit;
	cancel.onclick = () => finish(null);
	document.addEventListener("keydown", keydown);
	title.focus();
})`;

export function buildQuickNoteWindowUrl(labels: {
	accent: string;
	onAccent: string;
	quickNoteTitle: string;
	title: string;
	body: string;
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
	<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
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
		header { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; height: 32px; padding: 0 140px 0 16px; font-size: 12px; line-height: 32px; -webkit-app-region: drag; }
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
			<kbd id="hint">${escapeHtml(labels.saveHint)}</kbd>
			<span id="error" role="alert" data-retry="${escapeHtml(labels.retry)}"></span>
			<button id="cancel">${escapeHtml(labels.cancel)}</button>
			<button id="submit" class="primary" data-saving="${escapeHtml(labels.saving)}">${escapeHtml(labels.create)}</button>
		</div>
	</main>
</body>
</html>`;

	return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function escapeHtml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll("\"", "&quot;");
}
