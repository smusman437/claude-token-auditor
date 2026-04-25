import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { COLORS } from '../lib/constants';
import { usage } from '../lib/state';
import { formatResetCountdown } from '../lib/format';

type Props = {
	onUsageRefresh: () => Promise<void>;
};

export function UsageRow({ onUsageRefresh }: Props) {
	const refreshing = useSignal(false);
	const tick = useSignal(0);

	useEffect(() => {
		const id = setInterval(() => {
			tick.value += 1;
		}, 1000);
		return () => clearInterval(id);
	}, []);

	void tick.value;

	const u = usage.value;
	const session = u?.five_hour;
	const weekly = u?.seven_day;
	const hasAny =
		!!(session && typeof session.utilization === 'number') ||
		!!(weekly && typeof weekly.utilization === 'number');

	const sessionResetMs = session?.resets_at ? Date.parse(session.resets_at) : null;
	const weeklyResetMs = weekly?.resets_at ? Date.parse(weekly.resets_at) : null;
	const sessionWindowStartMs = sessionResetMs ? sessionResetMs - 5 * 60 * 60 * 1000 : null;
	const weeklyWindowStartMs = weeklyResetMs ? weeklyResetMs - 7 * 24 * 60 * 60 * 1000 : null;

	const now = Date.now();

	let sessionMarkerPct = 0;
	if (sessionWindowStartMs && sessionResetMs) {
		const total = sessionResetMs - sessionWindowStartMs;
		const elapsed = Math.max(0, Math.min(total, now - sessionWindowStartMs));
		sessionMarkerPct = total > 0 ? (elapsed / total) * 100 : 0;
	}

	let weeklyMarkerPct = 0;
	if (weeklyWindowStartMs && weeklyResetMs) {
		const total = weeklyResetMs - weeklyWindowStartMs;
		const elapsed = Math.max(0, Math.min(total, now - weeklyWindowStartMs));
		weeklyMarkerPct = total > 0 ? (elapsed / total) * 100 : 0;
	}

	const chrome = (() => {
		const root = document.documentElement;
		const modeDark = root.dataset?.mode === 'dark';
		const modeLight = root.dataset?.mode === 'light';
		const isDark = modeDark && !modeLight;
		return {
			strokeColor: isDark ? COLORS.PROGRESS_OUTLINE_DARK : COLORS.PROGRESS_OUTLINE_LIGHT,
			fillColor: isDark ? COLORS.PROGRESS_FILL_DARK : COLORS.PROGRESS_FILL_LIGHT,
			markerColor: isDark ? COLORS.PROGRESS_MARKER_DARK : COLORS.PROGRESS_MARKER_LIGHT,
		};
	})();

	const barVars = {
		'--cc-stroke': chrome.strokeColor,
		'--cc-fill': chrome.fillColor,
		'--cc-fill-warn': COLORS.RED_WARNING,
		'--cc-marker': chrome.markerColor,
	} as Record<string, string>;

	const onClick = async () => {
		if (refreshing.value) return;
		refreshing.value = true;
		try {
			await onUsageRefresh();
		} finally {
			refreshing.value = false;
		}
	};

	if (!hasAny) {
		return null;
	}

	const hasWeekly = weekly && typeof weekly.utilization === 'number';

	let sessionText = '';
	let sessionWidth = 0;
	if (session && typeof session.utilization === 'number') {
		const rawPct = session.utilization;
		const pct = Math.round(rawPct * 10) / 10;
		const resetText = sessionResetMs ? ` · resets in ${formatResetCountdown(sessionResetMs)}` : '';
		sessionText = `Session: ${pct}%${resetText}`;
		sessionWidth = Math.max(0, Math.min(100, rawPct));
	}

	let weeklyText = '';
	let weeklyWidth = 0;
	if (hasWeekly) {
		const rawPct = weekly!.utilization;
		const pct = Math.round(rawPct * 10) / 10;
		const resetText = weeklyResetMs ? ` · resets in ${formatResetCountdown(weeklyResetMs)}` : '';
		weeklyText = `Weekly: ${pct}%${resetText}`;
		weeklyWidth = Math.max(0, Math.min(100, rawPct));
	}

	return (
		<div
			class={`text-text-400 text-[11px] cc-usageRow flex flex-row items-center gap-3 w-full relative z-50 cursor-pointer select-none transition-opacity ${refreshing.value ? 'opacity-60' : ''}`}
			onClick={() => void onClick()}
			role="button"
			tabIndex={0}
			onKeyDown={(e) => {
				if (e.key === 'Enter' || e.key === ' ') {
					e.preventDefault();
					void onClick();
				}
			}}
		>
			<div class={`cc-usageGroup flex items-center gap-2 flex-1 min-w-0 ${!hasWeekly ? 'w-full' : ''}`}>
				<span class="cc-usageText whitespace-nowrap">{sessionText}</span>
				<div class="cc-bar cc-bar--usage flex-1 relative" style={barVars}>
					<div
						class={`cc-bar__fill transition-all ${sessionWidth >= 90 ? 'cc-warn' : ''} ${sessionWidth >= 99.5 ? 'cc-full' : ''}`}
						style={{ width: `${sessionWidth}%` }}
					/>
					{sessionWindowStartMs && sessionResetMs ? (
						<div class="cc-bar__marker" style={{ left: `${sessionMarkerPct}%` }} />
					) : null}
				</div>
			</div>
			{hasWeekly ? (
				<div class="cc-usageGroup cc-usageGroup--weekly flex items-center gap-2 flex-1 min-w-0 justify-end">
					<div class="cc-bar cc-bar--usage flex-1 relative" style={barVars}>
						<div
							class={`cc-bar__fill transition-all ${weeklyWidth >= 90 ? 'cc-warn' : ''} ${weeklyWidth >= 99.5 ? 'cc-full' : ''}`}
							style={{ width: `${weeklyWidth}%` }}
						/>
						{weeklyWindowStartMs && weeklyResetMs ? (
							<div class="cc-bar__marker" style={{ left: `${weeklyMarkerPct}%` }} />
						) : null}
					</div>
					<span class="cc-usageText whitespace-nowrap">{weeklyText}</span>
				</div>
			) : null}
		</div>
	);
}
