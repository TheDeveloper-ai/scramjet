import { css, createState, type Component } from "dreamland/core";
import {
	CatchEscapedLinksPlugin,
	UrlWatcherPlugin,
} from "@mercuryworkshop/scramjet-utils";
import type { Frame } from "@mercuryworkshop/scramjet-controller";
import { cachePlugin, controller } from "..";
import { resolveNavigationInput } from "../store";

export type BrowserTab = {
	id: string;
	title: string;
	url: string;
	isHome: boolean;
};

const QUICK_LIBRARIES: ReadonlyArray<{
	title: string;
	subtitle: string;
	url: string;
	icon: string;
}> = [
	{
		title: "Open Library",
		subtitle: "openlibrary.org",
		url: "https://openlibrary.org",
		icon: "local_library",
	},
	{
		title: "Project Gutenberg",
		subtitle: "gutenberg.org",
		url: "https://www.gutenberg.org",
		icon: "auto_stories",
	},
	{
		title: "Internet Archive",
		subtitle: "archive.org/details/texts",
		url: "https://archive.org/details/texts",
		icon: "menu_book",
	},
	{
		title: "Wikipedia",
		subtitle: "en.wikipedia.org",
		url: "https://en.wikipedia.org",
		icon: "public",
	},
];

let nextTabId = 2;

export const browserState = createState({
	url: "",
	homeQuery: "",
	frame: null! as Frame,
	tabs: [
		{
			id: "tab-1",
			title: "New Tab",
			url: "",
			isHome: true,
		},
	] as BrowserTab[],
	activeTabId: "tab-1",
});

type TabRuntime = {
	iframe: HTMLIFrameElement;
	frame: Frame;
};

const tabRuntimes = new Map<string, TabRuntime>();
let framesHostEl: HTMLDivElement | null = null;
let isControllerReady = false;

function formatTabTitleFromUrl(url: string): string {
	try {
		const parsed = new URL(url);
		return parsed.hostname.replace(/^www\./, "") || url;
	} catch {
		return url || "New Tab";
	}
}

function updateTabRecord(
	tabId: string,
	updater: (tab: BrowserTab) => BrowserTab
) {
	let changed = false;
	const nextTabs = browserState.tabs.map((tab) => {
		if (tab.id !== tabId) return tab;
		changed = true;
		return updater(tab);
	});
	if (changed) {
		browserState.tabs = nextTabs;
	}
}

function syncIframeVisibility() {
	for (const [id, runtime] of tabRuntimes.entries()) {
		const isActive = id === browserState.activeTabId;
		runtime.iframe.classList.toggle("active", isActive);
	}
}

function ensureTabFrame(tabId: string): Frame | null {
	const existing = tabRuntimes.get(tabId);
	if (existing) {
		if (browserState.activeTabId === tabId) {
			browserState.frame = existing.frame;
		}
		return existing.frame;
	}

	if (!framesHostEl || !isControllerReady) {
		return null;
	}

	const iframe = document.createElement("iframe");
	iframe.className = `browser-tab-iframe ${
		browserState.activeTabId === tabId ? "active" : ""
	}`;
	framesHostEl.appendChild(iframe);

	const urlWatcher = new UrlWatcherPlugin((url) => {
		let docTitle = "";
		try {
			docTitle = iframe.contentDocument?.title?.trim() ?? "";
		} catch {
			// Ignore cross-origin title read fallback
		}
		const tab = browserState.tabs.find((t) => t.id === tabId);
		if (tab && !tab.isHome) {
			updateTabRecord(tabId, (current) => ({
				...current,
				url,
				title: docTitle || formatTabTitleFromUrl(url),
			}));
			if (browserState.activeTabId === tabId) {
				browserState.url = url;
			}
		}
	});

	const catchEscapedLinks = new CatchEscapedLinksPlugin(
		(url) => new URL(`/?goto=${encodeURIComponent(url.href)}`, location.origin)
	);

	const frame = controller.createFrame(iframe, {
		plugins: [cachePlugin, urlWatcher, catchEscapedLinks],
	});

	iframe.addEventListener("load", () => {
		const tab = browserState.tabs.find((t) => t.id === tabId);
		if (!tab || tab.isHome) return;
		try {
			const docTitle = iframe.contentDocument?.title?.trim();
			if (docTitle) {
				updateTabRecord(tabId, (current) => ({
					...current,
					title: docTitle,
				}));
			}
		} catch {
			// Ignore if unavailable
		}
	});

	tabRuntimes.set(tabId, { iframe, frame });
	if (browserState.activeTabId === tabId) {
		browserState.frame = frame;
	}
	syncIframeVisibility();
	return frame;
}

export function selectBrowserTab(tabId: string) {
	const target = browserState.tabs.find((t) => t.id === tabId);
	if (!target) return;

	browserState.activeTabId = tabId;
	browserState.url = target.isHome ? "" : target.url;
	if (target.isHome) {
		browserState.homeQuery = "";
	}
	syncIframeVisibility();
	const frame = ensureTabFrame(tabId);
	if (frame) {
		browserState.frame = frame;
	}
}

export function createBrowserTab(initialInput?: string) {
	const id = `tab-${nextTabId++}`;
	const newTab: BrowserTab = {
		id,
		title: "New Tab",
		url: "",
		isHome: true,
	};
	browserState.tabs = [...browserState.tabs, newTab];
	selectBrowserTab(id);
	if (initialInput) {
		navigateActiveTab(initialInput);
	}
}

export function closeBrowserTab(tabId: string) {
	const idx = browserState.tabs.findIndex((t) => t.id === tabId);
	if (idx === -1) return;

	if (browserState.tabs.length === 1) {
		goHomeInActiveTab();
		return;
	}

	const runtime = tabRuntimes.get(tabId);
	if (runtime) {
		runtime.iframe.remove();
		tabRuntimes.delete(tabId);
	}

	const nextTabs = browserState.tabs.filter((t) => t.id !== tabId);
	browserState.tabs = nextTabs;

	if (browserState.activeTabId === tabId) {
		const fallback = nextTabs[Math.min(idx, nextTabs.length - 1)];
		if (fallback) {
			selectBrowserTab(fallback.id);
		}
	} else {
		syncIframeVisibility();
	}
}

export function goHomeInActiveTab() {
	const activeId = browserState.activeTabId;
	updateTabRecord(activeId, (current) => ({
		...current,
		isHome: true,
		url: "",
		title: "New Tab",
	}));
	browserState.url = "";
	browserState.homeQuery = "";
}

export function navigateActiveTab(rawInput: string) {
	const resolved = resolveNavigationInput(rawInput);
	if (!resolved) return;

	const activeId = browserState.activeTabId;
	updateTabRecord(activeId, (current) => ({
		...current,
		isHome: false,
		url: resolved,
		title: formatTabTitleFromUrl(resolved),
	}));
	browserState.url = resolved;
	browserState.homeQuery = "";

	const frame = ensureTabFrame(activeId);
	syncIframeVisibility();
	frame?.go(resolved);
}

export const Omnibox: Component = function () {
	const onSubmit = (e: SubmitEvent) => {
		e.preventDefault();
		navigateActiveTab(browserState.url);
	};

	const activeIsHome = use(browserState.tabs, browserState.activeTabId).map(
		([tabs, activeId]) => tabs.find((t) => t.id === activeId)?.isHome ?? true
	);

	return (
		<div class="browser-toolbar">
			<div class="toolbar-nav">
				<button
					type="button"
					class="toolbar-btn"
					title="Back"
					aria-label="Back"
					on:click={() => browserState.frame?.back()}
				>
					<span class="material-symbols-outlined">arrow_back</span>
				</button>
				<button
					type="button"
					class="toolbar-btn"
					title="Forward"
					aria-label="Forward"
					on:click={() => browserState.frame?.forward()}
				>
					<span class="material-symbols-outlined">arrow_forward</span>
				</button>
				<button
					type="button"
					class="toolbar-btn"
					title="Reload"
					aria-label="Reload"
					on:click={() => {
						const active = browserState.tabs.find(
							(t) => t.id === browserState.activeTabId
						);
						if (active && !active.isHome) {
							browserState.frame?.reload();
						}
					}}
				>
					<span class="material-symbols-outlined">refresh</span>
				</button>
				<button
					type="button"
					class="toolbar-btn"
					title="EDULibrary Home"
					aria-label="Home"
					on:click={() => goHomeInActiveTab()}
				>
					<span class="material-symbols-outlined">home</span>
				</button>
			</div>

			<form class="omnibox-form" on:submit={onSubmit}>
				<div class="omnibox-shell">
					<span class="material-symbols-outlined omnibox-leading-icon">
						{activeIsHome.map((isHome) => (isHome ? "search" : "lock"))}
					</span>
					<input
						id="search"
						class="omnibox-input"
						type="text"
						value={use(browserState.url)}
						spellcheck="false"
						autocomplete="off"
						placeholder={activeIsHome.map((isHome) =>
							isHome
								? "Explore and search books to read!"
								: "Search or enter web address"
						)}
						on:input={(e: InputEvent) => {
							browserState.url = (e.target as HTMLInputElement).value;
						}}
					/>
					{use(browserState.url)
						.map((v) => v.length > 0)
						.andThen(
							<button
								type="button"
								class="omnibox-clear-btn"
								title="Clear"
								aria-label="Clear search bar"
								on:click={() => {
									browserState.url = "";
								}}
							>
								<span class="material-symbols-outlined">close</span>
							</button>
						)}
					<button
						type="submit"
						class="omnibox-go-btn"
						title="Search or Go"
						aria-label="Search or Go"
					>
						<span class="material-symbols-outlined">arrow_forward</span>
					</button>
				</div>
			</form>
		</div>
	);
};

Omnibox.style = css`
	:scope {
		width: 100%;
		background: #17191f;
		border-bottom: 1px solid #262933;
		box-sizing: border-box;
	}
	.browser-toolbar {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		min-height: 44px;
		box-sizing: border-box;
	}
	.toolbar-nav {
		display: flex;
		align-items: center;
		gap: 2px;
		flex-shrink: 0;
	}
	.toolbar-btn {
		width: 30px;
		height: 30px;
		border: 0;
		border-radius: 9999px;
		background: transparent;
		color: #a1a7b3;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}
	.toolbar-btn:hover {
		background: rgba(255, 255, 255, 0.08);
		color: #f4f4f5;
	}
	.toolbar-btn .material-symbols-outlined {
		font-size: 18px;
	}
	.omnibox-form {
		flex: 1;
		min-width: 0;
		display: flex;
	}
	.omnibox-shell {
		flex: 1;
		min-width: 0;
		height: 34px;
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 0 6px 0 12px;
		border-radius: 9999px;
		background: #0b0c10;
		border: 1px solid rgba(255, 255, 255, 0.1);
		transition:
			border-color 160ms ease,
			background-color 160ms ease,
			box-shadow 160ms ease;
	}
	.omnibox-shell:focus-within {
		background: #050608;
		border-color: rgba(96, 165, 250, 0.72);
		box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.16);
	}
	.omnibox-leading-icon {
		font-size: 16px;
		color: #8b93a5;
		flex-shrink: 0;
	}
	.omnibox-input {
		flex: 1;
		min-width: 0;
		border: 0;
		background: transparent;
		color: #f4f4f5;
		font-family: "Plus Jakarta Sans", system-ui, sans-serif;
		font-size: 13.5px;
		outline: none;
	}
	.omnibox-input::placeholder {
		color: #7c8496;
	}
	.omnibox-clear-btn,
	.omnibox-go-btn {
		width: 24px;
		height: 24px;
		border: 0;
		border-radius: 9999px;
		background: transparent;
		color: #9ca3af;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		flex-shrink: 0;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}
	.omnibox-clear-btn:hover {
		background: rgba(255, 255, 255, 0.08);
		color: #ffffff;
	}
	.omnibox-go-btn {
		background: rgba(59, 130, 246, 0.16);
		color: #93c5fd;
	}
	.omnibox-go-btn:hover {
		background: #2563eb;
		color: #ffffff;
	}
	.omnibox-clear-btn .material-symbols-outlined,
	.omnibox-go-btn .material-symbols-outlined {
		font-size: 15px;
	}
`;

const BrowserView: Component<
	{
		active: boolean;
	},
	{},
	{
		framesHost: HTMLDivElement;
	}
> = function (cx) {
	cx.mount = async () => {
		framesHostEl = this.framesHost;
		await controller.wait();
		isControllerReady = true;

		ensureTabFrame(browserState.activeTabId);

		const goto = new URL(location.href).searchParams.get("goto");
		if (goto) {
			navigateActiveTab(goto);
			history.replaceState(null, "", location.href.split("?")[0]);
		}
	};

	const activeIsHome = use(browserState.tabs, browserState.activeTabId).map(
		([tabs, activeId]) => tabs.find((t) => t.id === activeId)?.isHome ?? true
	);

	return (
		<div
			class={use(this.active).map(
				(active) => `tab-panel browser-view ${active ? "active" : ""}`
			)}
		>
			<div class="frames-host" this={use(this.framesHost)}></div>

			{activeIsHome.andThen(
				<section class="edu-home" aria-label="EDULibrary Search Home">
					<div class="edu-bg-layer" aria-hidden="true">
						<div class="edu-bg-grid"></div>
						<div class="edu-bg-stars"></div>
						<div class="edu-aurora edu-aurora-one"></div>
						<div class="edu-aurora edu-aurora-two"></div>
						<div class="edu-aurora edu-aurora-three"></div>
					</div>

					<div class="edu-home-content">
						<div class="edu-brand">
							<h1 class="edu-wordmark">EDULibrary</h1>
							<p class="edu-subtitle">
								Read open books, classic literature, and academic archives.
							</p>
						</div>

						<form
							class="edu-search-form"
							on:submit={(e: SubmitEvent) => {
								e.preventDefault();
								navigateActiveTab(browserState.homeQuery);
							}}
						>
							<div class="edu-search-box">
								<span class="material-symbols-outlined edu-search-icon">
									search
								</span>
								<input
									type="text"
									class="edu-search-input"
									value={use(browserState.homeQuery)}
									placeholder="Explore and search books to read!"
									spellcheck="false"
									autocomplete="off"
									on:input={(e: InputEvent) => {
										browserState.homeQuery = (
											e.target as HTMLInputElement
										).value;
									}}
								/>
								{use(browserState.homeQuery)
									.map((v) => v.length > 0)
									.andThen(
										<button
											type="button"
											class="edu-clear-btn"
											aria-label="Clear query"
											on:click={() => {
												browserState.homeQuery = "";
											}}
										>
											<span class="material-symbols-outlined">close</span>
										</button>
									)}
								<button type="submit" class="edu-submit-btn">
									<span>Search</span>
									<span class="material-symbols-outlined">arrow_forward</span>
								</button>
							</div>
						</form>

						<div class="edu-shortcuts" aria-label="Featured Digital Libraries">
							{QUICK_LIBRARIES.map((item) => (
								<button
									type="button"
									class="edu-shortcut-card"
									on:click={() => navigateActiveTab(item.url)}
								>
									<span class="edu-shortcut-icon-wrap">
										<span class="material-symbols-outlined">{item.icon}</span>
									</span>
									<span class="edu-shortcut-meta">
										<span class="edu-shortcut-title">{item.title}</span>
										<span class="edu-shortcut-host">{item.subtitle}</span>
									</span>
								</button>
							))}
						</div>
					</div>
				</section>
			)}
		</div>
	);
};

BrowserView.style = css`
	:scope {
		position: relative;
		flex: 1;
		width: 100%;
		min-width: 0;
		min-height: 0;
		display: none;
		flex-direction: column;
		background: #000000;
	}
	:scope.active {
		display: flex;
	}

	.frames-host {
		position: relative;
		flex: 1;
		width: 100%;
		height: 100%;
		min-width: 0;
		min-height: 0;
	}

	.frames-host :global(iframe.browser-tab-iframe) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: none;
		background: #ffffff;
		display: none;
	}
	.frames-host :global(iframe.browser-tab-iframe.active) {
		display: block;
	}

	/* EDULibrary Black Animated New-Tab Experience */
	.edu-home {
		position: absolute;
		inset: 0;
		z-index: 5;
		background: #000000;
		overflow-y: auto;
		overflow-x: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 32px 24px;
		box-sizing: border-box;
	}

	.edu-bg-layer {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
		background: #000000;
	}

	.edu-bg-grid {
		position: absolute;
		inset: -64px;
		background-image:
			radial-gradient(rgba(255, 255, 255, 0.14) 1px, transparent 1px);
		background-size: 36px 36px;
		opacity: 0.28;
		will-change: transform;
		animation: eduGridDrift 32s linear infinite;
	}

	.edu-bg-stars {
		position: absolute;
		inset: -48px;
		background-image:
			radial-gradient(1.5px 1.5px at 18% 26%, rgba(147, 197, 253, 0.55), transparent),
			radial-gradient(1.5px 1.5px at 74% 18%, rgba(255, 255, 255, 0.5), transparent),
			radial-gradient(1.5px 1.5px at 42% 68%, rgba(196, 181, 253, 0.48), transparent),
			radial-gradient(1.5px 1.5px at 84% 72%, rgba(253, 230, 138, 0.42), transparent),
			radial-gradient(1.2px 1.2px at 12% 78%, rgba(255, 255, 255, 0.4), transparent),
			radial-gradient(1.2px 1.2px at 60% 42%, rgba(147, 197, 253, 0.35), transparent);
		background-size: 420px 420px;
		opacity: 0.8;
		will-change: transform, opacity;
		animation: eduStarsFloat 44s linear infinite;
	}

	.edu-aurora {
		position: absolute;
		border-radius: 9999px;
		filter: blur(96px);
		will-change: transform, opacity;
	}

	.edu-aurora-one {
		width: 560px;
		height: 560px;
		top: -160px;
		left: 10%;
		background: radial-gradient(
			circle,
			rgba(37, 99, 235, 0.24) 0%,
			rgba(37, 99, 235, 0) 70%
		);
		animation: eduOrbOne 18s ease-in-out infinite alternate;
	}

	.edu-aurora-two {
		width: 520px;
		height: 520px;
		bottom: -180px;
		right: 12%;
		background: radial-gradient(
			circle,
			rgba(124, 58, 237, 0.2) 0%,
			rgba(124, 58, 237, 0) 70%
		);
		animation: eduOrbTwo 22s ease-in-out infinite alternate;
	}

	.edu-aurora-three {
		width: 440px;
		height: 440px;
		top: 32%;
		left: 50%;
		margin-left: -220px;
		background: radial-gradient(
			circle,
			rgba(217, 119, 6, 0.11) 0%,
			rgba(217, 119, 6, 0) 70%
		);
		animation: eduOrbThree 26s ease-in-out infinite alternate;
	}

	@keyframes eduGridDrift {
		0% {
			transform: translate3d(0, 0, 0);
		}
		100% {
			transform: translate3d(36px, 36px, 0);
		}
	}

	@keyframes eduStarsFloat {
		0% {
			transform: translate3d(0, 0, 0);
			opacity: 0.72;
		}
		50% {
			opacity: 0.95;
		}
		100% {
			transform: translate3d(-120px, -160px, 0);
			opacity: 0.72;
		}
	}

	@keyframes eduOrbOne {
		0% {
			transform: translate3d(-4%, 0%, 0) scale(1);
			opacity: 0.65;
		}
		100% {
			transform: translate3d(14%, 10%, 0) scale(1.16);
			opacity: 0.95;
		}
	}

	@keyframes eduOrbTwo {
		0% {
			transform: translate3d(6%, 4%, 0) scale(1.05);
			opacity: 0.6;
		}
		100% {
			transform: translate3d(-14%, -10%, 0) scale(0.92);
			opacity: 0.9;
		}
	}

	@keyframes eduOrbThree {
		0% {
			transform: translate3d(-8%, 6%, 0) scale(0.94);
			opacity: 0.45;
		}
		100% {
			transform: translate3d(10%, -8%, 0) scale(1.12);
			opacity: 0.85;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.edu-bg-grid,
		.edu-bg-stars,
		.edu-aurora {
			animation: none;
		}
	}

	.edu-home-content {
		position: relative;
		z-index: 2;
		width: 100%;
		max-width: 720px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 28px;
	}

	.edu-brand {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 10px;
	}

	.edu-wordmark {
		margin: 0;
		font-family: "Outfit", "Plus Jakarta Sans", system-ui, sans-serif;
		font-size: clamp(3.35rem, 8vw, 5.75rem);
		font-weight: 800;
		line-height: 1;
		letter-spacing: -0.04em;
		background: linear-gradient(180deg, #ffffff 15%, #cbd5e1 100%);
		-webkit-background-clip: text;
		background-clip: text;
		color: transparent;
		text-shadow: 0 12px 42px rgba(59, 130, 246, 0.16);
		user-select: none;
	}

	.edu-subtitle {
		margin: 0;
		font-family: "Plus Jakarta Sans", system-ui, sans-serif;
		font-size: 15px;
		font-weight: 400;
		color: #9ca3af;
		letter-spacing: 0.01em;
	}

	.edu-search-form {
		width: 100%;
		max-width: 640px;
	}

	.edu-search-box {
		width: 100%;
		height: 56px;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 0 8px 0 20px;
		box-sizing: border-box;
		border-radius: 9999px;
		background: rgba(14, 16, 22, 0.92);
		border: 1px solid rgba(255, 255, 255, 0.16);
		box-shadow:
			0 16px 40px rgba(0, 0, 0, 0.65),
			0 0 0 1px rgba(255, 255, 255, 0.03) inset;
		transition:
			border-color 180ms ease,
			box-shadow 180ms ease,
			background-color 180ms ease;
	}

	.edu-search-box:focus-within {
		background: rgba(10, 12, 18, 0.98);
		border-color: rgba(96, 165, 250, 0.8);
		box-shadow:
			0 20px 52px rgba(0, 0, 0, 0.8),
			0 0 0 4px rgba(59, 130, 246, 0.18);
	}

	.edu-search-icon {
		font-size: 21px;
		color: #8b93a5;
		flex-shrink: 0;
	}

	.edu-search-input {
		flex: 1;
		min-width: 0;
		height: 100%;
		border: 0;
		background: transparent;
		color: #ffffff;
		font-family: "Plus Jakarta Sans", system-ui, sans-serif;
		font-size: 16px;
		outline: none;
	}

	.edu-search-input::placeholder {
		color: #8b93a5;
	}

	.edu-clear-btn {
		width: 32px;
		height: 32px;
		border: 0;
		border-radius: 9999px;
		background: transparent;
		color: #9ca3af;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		flex-shrink: 0;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}

	.edu-clear-btn:hover {
		background: rgba(255, 255, 255, 0.08);
		color: #ffffff;
	}

	.edu-clear-btn .material-symbols-outlined {
		font-size: 18px;
	}

	.edu-submit-btn {
		height: 40px;
		padding: 0 18px;
		border: 0;
		border-radius: 9999px;
		background: #2563eb;
		color: #ffffff;
		font-family: "Plus Jakarta Sans", system-ui, sans-serif;
		font-size: 14px;
		font-weight: 600;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		cursor: pointer;
		white-space: nowrap;
		flex-shrink: 0;
		transition:
			background-color 150ms ease,
			transform 120ms ease;
	}

	.edu-submit-btn:hover {
		background: #3b82f6;
	}

	.edu-submit-btn:active {
		transform: scale(0.98);
	}

	.edu-submit-btn .material-symbols-outlined {
		font-size: 17px;
	}

	.edu-shortcuts {
		width: 100%;
		max-width: 640px;
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 10px;
		margin-top: 6px;
	}

	.edu-shortcut-card {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px;
		border-radius: 12px;
		border: 1px solid rgba(255, 255, 255, 0.09);
		background: rgba(15, 17, 23, 0.72);
		color: #f4f4f5;
		text-align: left;
		cursor: pointer;
		transition:
			border-color 160ms ease,
			background-color 160ms ease,
			transform 160ms ease;
	}

	.edu-shortcut-card:hover {
		border-color: rgba(96, 165, 250, 0.45);
		background: rgba(24, 28, 38, 0.92);
		transform: translateY(-1px);
	}

	.edu-shortcut-icon-wrap {
		width: 34px;
		height: 34px;
		border-radius: 9px;
		background: rgba(59, 130, 246, 0.14);
		color: #93c5fd;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.edu-shortcut-icon-wrap .material-symbols-outlined {
		font-size: 18px;
	}

	.edu-shortcut-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
		gap: 2px;
	}

	.edu-shortcut-title {
		font-family: "Plus Jakarta Sans", system-ui, sans-serif;
		font-size: 12.5px;
		font-weight: 600;
		color: #f4f4f5;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.edu-shortcut-host {
		font-family: "JetBrains Mono", monospace;
		font-size: 10.5px;
		color: #8b93a5;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	@media (max-width: 700px) {
		.edu-shortcuts {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.edu-submit-btn span:first-child {
			display: none;
		}
		.edu-submit-btn {
			padding: 0 12px;
		}
	}
`;

export default BrowserView;
