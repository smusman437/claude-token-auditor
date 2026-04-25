import '../assets/vendor/o200k_base.js';
import '../styles/host-bars.css';
import auditorPanelCss from '../components/auditor-panel.css?inline';

import { effect } from '@preact/signals';
import { render } from 'preact';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { injectScript } from 'wxt/utils/inject-script';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { browser } from 'wxt/browser';

import { AuditorPanel } from '../components/AuditorPanel';
import { HeaderBar } from '../components/HeaderBar';
import { UsageRow } from '../components/UsageRow';
import { BridgeClient } from '../lib/bridge-client';
import { CONST } from '../lib/constants';
import {
	CHAT_MENU_TRIGGER_SELECTORS,
	CHAT_PROJECT_WRAPPER,
	MODEL_SELECTOR_SELECTORS,
	queryFirst,
} from '../lib/dom-selectors';
import { observeUrlChanges, waitForAnySelector } from '../lib/dom-utils';
import { loadPersistedSettings, persistSessionTally } from '../lib/storage-settings';
import * as state from '../lib/state';
import { computeFullConversationMetrics } from '../lib/tokens';
import type { ConversationPayload } from '../lib/types';
import { parseUsageFromMessageLimit, parseUsageFromUsageEndpoint, type NormalizedUsage } from '../lib/usage-parse';

function getDomRoot(): Element {
	return (document.body ?? document.documentElement) as Element;
}

export default defineContentScript({
	matches: ['https://claude.ai/*'],
	/** Inject bar styles into the page so header/usage mounts (outside Shadow) are styled. */
	cssInjectionMode: 'manifest',
	/** Use manifest registration so dev builds (`chrome-mv3-dev`) include `content_scripts` — reliable load. */
	registration: 'manifest',
	async main(ctx) {
		await loadPersistedSettings();

		/* Inject bridge in page-world; tokenizer stays bundled in isolated-world for real counting. */
		try {
			await injectScript('/injected-bridge.js', { keepInDom: false });
		} catch (e) {
			console.error('[Claude Token Auditor] Failed to inject page scripts (check web_accessible_resources):', e);
			throw e;
		}

		const bridge = new BridgeClient();

		const headerHost = document.createElement('div');
		headerHost.id = 'claude-token-auditor-header';
		const usageHost = document.createElement('div');
		usageHost.id = 'claude-token-auditor-usage';

		const renderHeader = () => render(<HeaderBar />, headerHost);
		const renderUsage = () => render(<UsageRow onUsageRefresh={() => refreshUsage()} />, usageHost);

		let usageState: NormalizedUsage | null = null;
		let usageResetMs = { five_hour: null as number | null, seven_day: null as number | null };
		let lastUsageSseMs = 0;
		let lastUsageUpdateMs = 0;
		let usageFetchInFlight = false;
		const rolloverHandledForResetMs = { five_hour: null as number | null, seven_day: null as number | null };

		const lastTotalsByConversation = new Map<string, number>();

		function bumpSessionTally(convId: string, total: number) {
			const prev = lastTotalsByConversation.get(convId) ?? 0;
			if (total > prev) {
				state.sessionTokenTally.value += total - prev;
				lastTotalsByConversation.set(convId, total);
				void persistSessionTally(state.sessionTokenTally.value);
			}
		}

		function applyUsageUpdate(normalized: NormalizedUsage | null, source: 'sse' | 'usage') {
			if (!normalized) return;
			const now = Date.now();
			usageState = normalized;
			state.usage.value = normalized;
			lastUsageUpdateMs = now;
			if (source === 'sse') lastUsageSseMs = now;
			usageResetMs.five_hour = normalized.five_hour?.resets_at ? Date.parse(normalized.five_hour.resets_at) : null;
			usageResetMs.seven_day = normalized.seven_day?.resets_at ? Date.parse(normalized.seven_day.resets_at) : null;
			renderUsage();
		}

		async function refreshUsage() {
			const org = state.orgId.value || state.getOrgIdBestEffort();
			if (!org) return;
			state.orgId.value = org;
			if (usageFetchInFlight) return;
			usageFetchInFlight = true;
			try {
				const raw = await bridge.requestUsage(org);
				const parsed = parseUsageFromUsageEndpoint(raw);
				applyUsageUpdate(parsed, 'usage');
			} catch {
				/* ignore */
			} finally {
				usageFetchInFlight = false;
			}
		}

		async function refreshConversation() {
			const cid = state.conversationId.value;
			if (!cid) {
				state.metrics.value = null;
				return;
			}
			const org = state.orgId.value || state.getOrgIdBestEffort();
			if (!org) return;
			state.orgId.value = org;
			try {
				const data = (await bridge.requestConversation(org, cid)) as ConversationPayload;
				const full = await computeFullConversationMetrics(bridge, data);
				state.metrics.value = full;
				bumpSessionTally(cid, full.totalTokens);
				renderHeader();
				renderUsage();
			} catch {
				/* ignore */
			}
		}

		function attachHeader() {
			const chatMenu = queryFirst(CHAT_MENU_TRIGGER_SELECTORS);
			if (!chatMenu) return;
			const anchor = chatMenu.closest(CHAT_PROJECT_WRAPPER) || chatMenu.parentElement;
			if (!anchor) return;
			if (anchor.nextElementSibling !== headerHost) {
				anchor.after(headerHost);
			}
			renderHeader();
		}

		function attachUsageLine() {
			const modelSelector = queryFirst(MODEL_SELECTOR_SELECTORS);
			if (!modelSelector) return;
			const gridContainer = modelSelector.closest('[data-testid="chat-input-grid-container"]');
			const gridArea = modelSelector.closest('[data-testid="chat-input-grid-area"]');
			const findToolbarRow = (el: Element, stopAt: Element | null) => {
				let cur: Element | null = el;
				while (cur && cur !== document.body) {
					if (stopAt && cur === stopAt) break;
					if (cur !== el && cur.nodeType === 1) {
						const style = window.getComputedStyle(cur);
						if (style.display === 'flex' && style.flexDirection === 'row') {
							const buttons = cur.querySelectorAll('button').length;
							if (buttons > 1) return cur;
						}
					}
					cur = cur.parentElement;
				}
				return null;
			};

			const toolbarRow =
				(gridContainer ? findToolbarRow(modelSelector, gridArea || gridContainer) : null) ||
				findToolbarRow(modelSelector, null) ||
				modelSelector.parentElement?.parentElement?.parentElement;
			if (!toolbarRow) return;
			if (toolbarRow.nextElementSibling !== usageHost) {
				toolbarRow.after(usageHost);
			}
			renderUsage();
		}

		async function handleUrlChange() {
			state.conversationId.value = state.getConversationIdFromPath();

			void waitForAnySelector(MODEL_SELECTOR_SELECTORS, 60_000).then((el) => {
				if (el) attachUsageLine();
			});
			void waitForAnySelector(CHAT_MENU_TRIGGER_SELECTORS, 60_000).then((el) => {
				if (el) attachHeader();
			});

			if (!state.conversationId.value) {
				state.metrics.value = null;
				renderHeader();
				renderUsage();
				return;
			}

			const cookieOrg = state.getOrgIdBestEffort();
			if (cookieOrg) state.orgId.value = cookieOrg;

			await refreshConversation();

			if (!usageState) await refreshUsage();
		}

		bridge.on('cc:generation_start', () => {
			if (state.conversationId.value) {
				state.pendingCache.value = true;
				renderHeader();
			}
		});

		bridge.on('cc:conversation', (payload) => {
			const p = payload as { orgId?: string; conversationId?: string; data?: ConversationPayload };
			if (!p.conversationId || p.conversationId !== state.conversationId.value) return;
			if (p.orgId) state.orgId.value = p.orgId;
			const convo = p.data;
			if (!convo) return;
			void (async () => {
				const full = await computeFullConversationMetrics(bridge, convo);
				state.metrics.value = full;
				if (p.conversationId) bumpSessionTally(p.conversationId, full.totalTokens);
				state.pendingCache.value = false;
				renderHeader();
				renderUsage();
			})();
		});

		bridge.on('cc:message_limit', (raw) => {
			const parsed = parseUsageFromMessageLimit(raw);
			applyUsageUpdate(parsed, 'sse');
		});

		browser.runtime.onMessage.addListener((msg: { type?: string }) => {
			if (msg?.type === 'TOGGLE_AUDITOR') {
				state.auditorOpen.value = !state.auditorOpen.value;
			}
		});

		const ui = await createShadowRootUi(ctx, {
			name: 'claude-token-auditor-panel',
			position: 'overlay',
			alignment: 'bottom-right',
			zIndex: 2147483645,
			css: auditorPanelCss,
			anchor: () => document.body,
			append: 'last',
			onMount: (container) => {
				const rerenderAuditor = () => render(<AuditorPanel />, container);
				rerenderAuditor();
				const disposeFx = effect(() => {
					void state.auditorOpen.value;
					void state.metrics.value;
					void state.sessionTokenTally.value;
					void state.costInputPerM.value;
					void state.costOutputPerM.value;
					rerenderAuditor();
				});
				return { disposeFx };
			},
			onRemove: (mounted) => {
				mounted?.disposeFx?.();
			},
		});
		await ui.mount();

		const unobserveUrl = observeUrlChanges(handleUrlChange);
		window.addEventListener('beforeunload', unobserveUrl);

		let branchObserver: MutationObserver | null = null;
		document.addEventListener(
			'click',
			(e) => {
				if (!state.conversationId.value) return;
				const btn = (e.target as HTMLElement).closest(
					'button[aria-label="Previous"], button[aria-label="Next"]'
				);
				if (!btn) return;

				const container = btn.closest('.inline-flex');
				const spans = container?.querySelectorAll('span') || [];
				const indicator = Array.from(spans).find((s) => /^\d+\s*\/\s*\d+$/.test(s.textContent?.trim() || ''));
				if (!indicator) return;

				const originalText = indicator.textContent || '';

				if (branchObserver) branchObserver.disconnect();

				branchObserver = new MutationObserver(() => {
					if (indicator.textContent !== originalText) {
						branchObserver?.disconnect();
						branchObserver = null;
						void refreshConversation();
					}
				});

				branchObserver.observe(indicator, { childList: true, characterData: true, subtree: true });

				setTimeout(() => {
					if (branchObserver) {
						branchObserver.disconnect();
						branchObserver = null;
					}
				}, 60_000);
			},
			true
		);

		let domObserver: MutationObserver | null = new MutationObserver(() => {
			const usageMissing = usageHost && !document.contains(usageHost);
			const headerMissing = !document.contains(headerHost);

			if (usageMissing) {
				void waitForAnySelector(MODEL_SELECTOR_SELECTORS, 60_000).then((el) => {
					if (el) attachUsageLine();
				});
			}
			if (headerMissing) {
				void waitForAnySelector(CHAT_MENU_TRIGGER_SELECTORS, 60_000).then((el) => {
					if (el) attachHeader();
				});
			}
		});
		domObserver.observe(getDomRoot(), { childList: true, subtree: true });

		function tick() {
			renderHeader();
			renderUsage();

			const now = Date.now();

			if (
				usageResetMs.five_hour &&
				now >= usageResetMs.five_hour &&
				rolloverHandledForResetMs.five_hour !== usageResetMs.five_hour
			) {
				rolloverHandledForResetMs.five_hour = usageResetMs.five_hour;
				void refreshUsage();
			}
			if (
				usageResetMs.seven_day &&
				now >= usageResetMs.seven_day &&
				rolloverHandledForResetMs.seven_day !== usageResetMs.seven_day
			) {
				rolloverHandledForResetMs.seven_day = usageResetMs.seven_day;
				void refreshUsage();
			}

			const ONE_HOUR_MS = 60 * 60 * 1000;
			const sseAge = now - lastUsageSseMs;
			const anyAge = now - lastUsageUpdateMs;
			if (!document.hidden && sseAge > ONE_HOUR_MS && anyAge > ONE_HOUR_MS) {
				void refreshUsage();
			}
		}

		setInterval(tick, 1000);

		const themeObserver = new MutationObserver(() => {
			renderHeader();
			renderUsage();
		});
		themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });

		await handleUrlChange();
	},
});
