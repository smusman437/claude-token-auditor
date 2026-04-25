/**
 * Wait for an element to appear using MutationObserver (same strategy as the legacy extension).
 */
function getDomRoot(): Element {
	return (document.body ?? document.documentElement) as Element;
}

export function waitForElement(selector: string, timeoutMs?: number): Promise<Element | null> {
	return new Promise((resolve) => {
		const existing = document.querySelector(selector);
		if (existing) {
			resolve(existing);
			return;
		}

		let timeoutId: ReturnType<typeof setTimeout> | undefined;
		const observer = new MutationObserver(() => {
			const el = document.querySelector(selector);
			if (el) {
				if (timeoutId) clearTimeout(timeoutId);
				observer.disconnect();
				resolve(el);
			}
		});

		observer.observe(getDomRoot(), { childList: true, subtree: true });

		if (timeoutMs) {
			timeoutId = setTimeout(() => {
				observer.disconnect();
				resolve(null);
			}, timeoutMs);
		}
	});
}

/** Wait until any of the selectors matches (for resilient hooks when Claude renames test ids). */
export function waitForAnySelector(selectors: readonly string[], timeoutMs?: number): Promise<Element | null> {
	return new Promise((resolve) => {
		const tryMatch = (): Element | null => {
			for (const sel of selectors) {
				try {
					const el = document.querySelector(sel);
					if (el) return el;
				} catch {
					/* skip */
				}
			}
			return null;
		};

		const existing = tryMatch();
		if (existing) {
			resolve(existing);
			return;
		}

		let timeoutId: ReturnType<typeof setTimeout> | undefined;
		const observer = new MutationObserver(() => {
			const el = tryMatch();
			if (el) {
				if (timeoutId) clearTimeout(timeoutId);
				observer.disconnect();
				resolve(el);
			}
		});

		observer.observe(getDomRoot(), { childList: true, subtree: true });

		if (timeoutMs) {
			timeoutId = setTimeout(() => {
				observer.disconnect();
				resolve(null);
			}, timeoutMs);
		}
	});
}

export function observeUrlChanges(callback: () => void): () => void {
	let lastPath = window.location.pathname;

	const fireIfChanged = () => {
		const current = window.location.pathname;
		if (current !== lastPath) {
			lastPath = current;
			callback();
		}
	};

	window.addEventListener('cc:urlchange', fireIfChanged as EventListener);
	window.addEventListener('popstate', fireIfChanged);

	return () => {
		window.removeEventListener('cc:urlchange', fireIfChanged as EventListener);
		window.removeEventListener('popstate', fireIfChanged);
	};
}
