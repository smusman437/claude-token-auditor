import { defineBackground } from 'wxt/utils/define-background';
import { browser } from 'wxt/browser';

export default defineBackground(() => {
	const toggleAuditorOnTab = async (tabId: number | undefined) => {
		if (!tabId) return;
		try {
			await browser.tabs.sendMessage(tabId, { type: 'TOGGLE_AUDITOR' });
		} catch {
			/* tab may not have content script yet */
		}
	};

	browser.commands.onCommand.addListener(async (command) => {
		if (command !== 'toggle-auditor') return;
		const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
		if (!tab?.url?.includes('claude.ai')) return;
		await toggleAuditorOnTab(tab.id);
	});

	browser.action.onClicked.addListener((tab) => {
		if (!tab.url?.includes('claude.ai')) return;
		void toggleAuditorOnTab(tab.id);
	});
});
