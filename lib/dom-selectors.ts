/**
 * Claude’s DOM changes over time — try several selectors (newest first where known).
 */

export const CHAT_MENU_TRIGGER_SELECTORS = [
	'[data-testid="chat-menu-trigger"]',
	'[data-testid="conversation-menu-trigger"]',
	'button[aria-label="Open conversation menu"]',
	'button[aria-label*="conversation menu"]',
] as const;

export const MODEL_SELECTOR_SELECTORS = [
	'[data-testid="model-selector-dropdown"]',
	'[data-testid="model-selector"]',
	'[data-testid="model-select"]',
	'button[data-testid="model-selector-button"]',
] as const;

export const CHAT_PROJECT_WRAPPER = '.chat-project-wrapper';

export function queryFirst(selectors: readonly string[]): Element | null {
	for (const sel of selectors) {
		try {
			const el = document.querySelector(sel);
			if (el) return el;
		} catch {
			/* invalid selector in older engines */
		}
	}
	return null;
}
