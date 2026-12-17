import { css, type Component } from "dreamland/core";
import FlagEditor from "./components/FlagEditor";
import BrowserView, {
	Omnibox,
	browserState,
	closeBrowserTab,
	createBrowserTab,
	selectBrowserTab,
} from "./pages/BrowserView";
import RequestViewer, { requestsState } from "./pages/RequestViewer";
import PlaygroundView from "./pages/Playground";
import SettingsView from "./pages/SettingsPage";

const App: Component<
	{},
	{},
	{
		activeTab: "browser" | "requests" | "playground" | "settings";
	}
> = function () {
	this.activeTab ??= "browser";

	return (
		<div class="chrome-shell">
			<header class="chrome-header">
				<div class="tab-strip">
					<div class="browser-tabs" role="tablist" aria-label="Browser tabs">
						{use(
							browserState.tabs,
							browserState.activeTabId,
							this.activeTab
						).map(([tabs, activeTabId, activePanel]) =>
							tabs.map((tab) => {
								const isSelected =
									activePanel === "browser" && tab.id === activeTabId;
								return (
									<div
										role="tab"
										tabindex="0"
										aria-selected={isSelected ? "true" : "false"}
										class={`chrome-tab ${isSelected ? "active" : ""}`}
										title={tab.url || tab.title}
										on:click={() => {
											this.activeTab = "browser";
											selectBrowserTab(tab.id);
										}}
										on:keydown={(e: KeyboardEvent) => {
											if (e.key === "Enter" || e.key === " ") {
												e.preventDefault();
												this.activeTab = "browser";
												selectBrowserTab(tab.id);
											}
										}}
									>
										<span class="material-symbols-outlined chrome-tab-icon">
											{tab.isHome ? "menu_book" : "public"}
										</span>
										<span class="chrome-tab-title">{tab.title}</span>
										<button
											type="button"
											class="chrome-tab-close"
											title="Close tab"
											aria-label={`Close ${tab.title}`}
											on:click={(e: MouseEvent) => {
												e.stopPropagation();
												closeBrowserTab(tab.id);
											}}
										>
											<span class="material-symbols-outlined">close</span>
										</button>
									</div>
								);
							})
						)}
						<button
							type="button"
							class="new-tab-btn"
							title="New Tab"
							aria-label="Open new browser tab"
							on:click={() => {
								this.activeTab = "browser";
								createBrowserTab();
							}}
						>
							<span class="material-symbols-outlined">add</span>
						</button>
					</div>

					<div class="utility-actions">
						<button
							type="button"
							class={use(this.activeTab).map(
								(tab) => `utility-btn ${tab === "requests" ? "active" : ""}`
							)}
							on:click={() => {
								this.activeTab = "requests";
							}}
						>
							<span class="material-symbols-outlined">swap_vert</span>
							<span>
								Requests
								{use(requestsState.requests).map((requests) =>
									requests.length ? ` (${requests.length})` : ""
								)}
							</span>
						</button>
						<button
							type="button"
							class={use(this.activeTab).map(
								(tab) => `utility-btn ${tab === "playground" ? "active" : ""}`
							)}
							on:click={() => {
								this.activeTab = "playground";
							}}
						>
							<span class="material-symbols-outlined">code</span>
							<span>Playground</span>
						</button>
						<button
							type="button"
							class={use(this.activeTab).map(
								(tab) => `utility-btn ${tab === "settings" ? "active" : ""}`
							)}
							on:click={() => {
								this.activeTab = "settings";
							}}
						>
							<span class="material-symbols-outlined">tune</span>
							<span>Settings</span>
						</button>
						<FlagEditor inline={true} />
					</div>
				</div>

				{use(this.activeTab)
					.map((tab) => tab === "browser")
					.andThen(<Omnibox />)}
			</header>

			<div
				class={use(this.activeTab).map(
					(tab) => `tab-panel browser-panel ${tab === "browser" ? "active" : ""}`
				)}
			>
				<BrowserView
					active={use(this.activeTab).map((tab) => tab === "browser")}
				/>
			</div>
			<div
				class={use(this.activeTab).map(
					(tab) =>
						`tab-panel requests-panel ${tab === "requests" ? "active" : ""}`
				)}
			>
				<RequestViewer
					active={use(this.activeTab).map((tab) => tab === "requests")}
				/>
			</div>
			<div
				class={use(this.activeTab).map(
					(tab) =>
						`tab-panel playground-panel ${tab === "playground" ? "active" : ""}`
				)}
			>
				<PlaygroundView
					active={use(this.activeTab).map((tab) => tab === "playground")}
				/>
			</div>
			<div
				class={use(this.activeTab).map(
					(tab) =>
						`tab-panel settings-tab ${tab === "settings" ? "active" : ""}`
				)}
			>
				<SettingsView />
			</div>
		</div>
	);
};

App.style = css`
	:scope {
		width: 100vw;
		height: 100vh;
		display: flex;
		flex-direction: column;
		margin: 0;
		overflow: hidden;
		position: absolute;
		top: 0;
		left: 0;
		padding: 0;
		background: #000000;
		color: #f4f4f5;
		font-family: "Plus Jakarta Sans", system-ui, sans-serif;
		box-sizing: border-box;
	}

	.material-symbols-outlined {
		font-family: "Material Symbols Outlined";
		font-weight: normal;
		font-style: normal;
		font-size: 16px;
		line-height: 1;
		letter-spacing: normal;
		text-transform: none;
		display: inline-block;
		white-space: nowrap;
		word-wrap: normal;
		direction: ltr;
		-webkit-font-smoothing: antialiased;
	}

	.chrome-header {
		display: flex;
		flex-direction: column;
		flex-shrink: 0;
		background: #090a0d;
		z-index: 20;
	}

	.tab-strip {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 10px;
		padding: 6px 10px 0 10px;
		min-height: 40px;
		background: #090a0d;
		border-bottom: 1px solid #1f222a;
		box-sizing: border-box;
	}

	.browser-tabs {
		display: flex;
		align-items: flex-end;
		gap: 4px;
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.browser-tabs::-webkit-scrollbar {
		display: none;
	}

	.chrome-tab {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 7px;
		height: 34px;
		min-width: 120px;
		max-width: 220px;
		padding: 0 8px 0 11px;
		border-radius: 10px 10px 0 0;
		background: transparent;
		color: #9ca3af;
		font-size: 12.5px;
		font-weight: 500;
		cursor: pointer;
		user-select: none;
		flex-shrink: 0;
		border: 1px solid transparent;
		border-bottom: 0;
		box-sizing: border-box;
		transition:
			background-color 140ms ease,
			color 140ms ease;
	}

	.chrome-tab:hover {
		background: #13151b;
		color: #e4e4e7;
	}

	.chrome-tab.active {
		background: #17191f;
		color: #ffffff;
		border-color: #262933;
		margin-bottom: -1px;
		padding-bottom: 1px;
	}

	.chrome-tab-icon {
		font-size: 15px;
		color: #60a5fa;
		flex-shrink: 0;
	}
	.chrome-tab:not(.active) .chrome-tab-icon {
		color: #7c8496;
	}

	.chrome-tab-title {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chrome-tab-close {
		width: 20px;
		height: 20px;
		border: 0;
		border-radius: 9999px;
		background: transparent;
		color: #8b93a5;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		padding: 0;
		flex-shrink: 0;
		transition:
			background-color 120ms ease,
			color 120ms ease;
	}
	.chrome-tab-close:hover {
		background: rgba(255, 255, 255, 0.12);
		color: #ffffff;
	}
	.chrome-tab-close .material-symbols-outlined {
		font-size: 14px;
	}

	.new-tab-btn {
		width: 28px;
		height: 28px;
		margin-bottom: 3px;
		margin-left: 2px;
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
	.new-tab-btn:hover {
		background: rgba(255, 255, 255, 0.08);
		color: #ffffff;
	}
	.new-tab-btn .material-symbols-outlined {
		font-size: 18px;
	}

	.utility-actions {
		display: flex;
		align-items: center;
		gap: 4px;
		padding-bottom: 5px;
		flex-shrink: 0;
	}

	.utility-btn {
		height: 28px;
		padding: 0 9px;
		border: 1px solid transparent;
		border-radius: 7px;
		background: transparent;
		color: #9ca3af;
		font-family: "Plus Jakarta Sans", system-ui, sans-serif;
		font-size: 12px;
		font-weight: 500;
		display: inline-flex;
		align-items: center;
		gap: 5px;
		cursor: pointer;
		white-space: nowrap;
		flex-shrink: 0;
		transition:
			background-color 140ms ease,
			color 140ms ease,
			border-color 140ms ease;
	}
	.utility-btn .material-symbols-outlined {
		font-size: 15px;
	}
	.utility-btn:hover {
		background: rgba(255, 255, 255, 0.07);
		color: #f4f4f5;
	}
	.utility-btn.active {
		background: #17191f;
		border-color: #2b303d;
		color: #ffffff;
	}

	.tab-panel {
		flex: 1;
		width: 100%;
		min-width: 0;
		min-height: 0;
		display: none;
	}
	.tab-panel.active {
		display: flex;
	}
	.requests-panel {
		flex-direction: column;
	}
	.playground-panel,
	.settings-tab {
		width: 100%;
		min-width: 0;
		min-height: 0;
	}

	@media (max-width: 780px) {
		.utility-btn span:not(.material-symbols-outlined) {
			display: none;
		}
		.utility-btn {
			padding: 0 7px;
		}
	}
`;
export default App;
