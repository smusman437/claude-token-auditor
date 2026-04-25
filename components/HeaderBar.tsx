import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { CONST, COLORS } from '../lib/constants';
import { metrics, pendingCache } from '../lib/state';
import { formatSeconds } from '../lib/format';

function getProgressChrome() {
	const root = document.documentElement;
	const modeDark = root.dataset?.mode === 'dark';
	const modeLight = root.dataset?.mode === 'light';
	const isDark = modeDark && !modeLight;

	return {
		strokeColor: isDark ? COLORS.PROGRESS_OUTLINE_DARK : COLORS.PROGRESS_OUTLINE_LIGHT,
		fillColor: isDark ? COLORS.PROGRESS_FILL_DARK : COLORS.PROGRESS_FILL_LIGHT,
		markerColor: isDark ? COLORS.PROGRESS_MARKER_DARK : COLORS.PROGRESS_MARKER_LIGHT,
		boldColor: isDark ? COLORS.BOLD_DARK : COLORS.BOLD_LIGHT,
	};
}

/** Inline header next to Claude chat menu — uses Claude’s utility classes where possible. */
export function HeaderBar() {
	const tick = useSignal(0);

	useEffect(() => {
		const id = setInterval(() => {
			tick.value += 1;
		}, 1000);
		return () => clearInterval(id);
	}, []);

	void tick.value;

	const data = metrics.value;
	const chrome = getProgressChrome();

	if (!data || typeof data.totalTokens !== 'number') {
		return null;
	}

	const { totalTokens, cachedUntil, turns } = data;
	if (totalTokens <= 0) return null;
	const pct = Math.max(0, Math.min(100, (totalTokens / CONST.CONTEXT_LIMIT_TOKENS) * 100));
	const isFull = pct >= 99.5;

	const now = Date.now();
	let secondsLeft = 0;
	let showCache = false;
	if (typeof cachedUntil === 'number' && cachedUntil > now) {
		showCache = true;
		secondsLeft = Math.max(0, Math.ceil((cachedUntil - now) / 1000));
	}

	const gap = !isFull ? '\u00A0\u00A0' : '\u00A0';

	return (
		<div class="text-text-500 text-xs !px-1 cc-header flex items-center flex-wrap gap-x-1">
			<span class="cc-headerItem whitespace-nowrap inline-flex items-center gap-2">
				<span style={{ opacity: isFull ? 0.5 : undefined }}>~{totalTokens.toLocaleString()} tokens</span>
				<span class="opacity-70">{turns.length} turns</span>
				{!isFull ? (
					<span class="inline-flex items-center">
						<div
							class="cc-bar cc-bar--mini"
							style={
								{
									'--cc-stroke': chrome.strokeColor,
									'--cc-fill': chrome.fillColor,
									'--cc-marker': chrome.markerColor,
								} as Record<string, string>
							}
						>
							<div class="cc-bar__fill" style={{ width: `${pct}%` }} />
						</div>
					</span>
				) : null}
			</span>
			{showCache ? (
				<>
					<span aria-hidden="true">{gap}</span>
					<span class="text-text-500 text-xs cc-headerItem whitespace-nowrap">
						cached for{' '}
						<span
							class="cc-cacheTime"
							style={{ color: pendingCache.value ? undefined : chrome.boldColor }}
						>
							{formatSeconds(secondsLeft)}
						</span>
					</span>
				</>
			) : null}
		</div>
	);
}
