export interface UsageWindow {
	utilization: number;
	resets_at: string | null;
	window_hours: number;
}

export interface NormalizedUsage {
	five_hour: UsageWindow | null;
	seven_day: UsageWindow | null;
}

export function parseUsageFromUsageEndpoint(raw: unknown): NormalizedUsage | null {
	if (!raw || typeof raw !== 'object') return null;

	const normalizeWindow = (w: unknown, hours: number): UsageWindow | null => {
		if (!w || typeof w !== 'object') return null;
		const o = w as Record<string, unknown>;
		if (typeof o.utilization !== 'number' || !Number.isFinite(o.utilization)) return null;
		const utilization = Math.max(0, Math.min(100, o.utilization));
		const resets_at = typeof o.resets_at === 'string' ? o.resets_at : null;
		return { utilization, resets_at, window_hours: hours };
	};

	const r = raw as Record<string, unknown>;
	const fiveHour = normalizeWindow(r.five_hour, 5);
	const sevenDay = normalizeWindow(r.seven_day, 24 * 7);

	if (!fiveHour && !sevenDay) return null;
	return { five_hour: fiveHour, seven_day: sevenDay };
}

export function parseUsageFromMessageLimit(raw: unknown): NormalizedUsage | null {
	const root = raw as { windows?: Record<string, unknown> } | null;
	if (!root?.windows || typeof root.windows !== 'object') return null;

	const normalizeWindow = (w: unknown, hours: number): UsageWindow | null => {
		if (!w || typeof w !== 'object') return null;
		const o = w as Record<string, unknown>;
		if (typeof o.utilization !== 'number' || !Number.isFinite(o.utilization)) return null;
		const utilization = Math.max(0, Math.min(100, o.utilization * 100));
		const resets_at =
			typeof o.resets_at === 'number' && Number.isFinite(o.resets_at)
				? new Date(o.resets_at * 1000).toISOString()
				: null;
		return { utilization, resets_at, window_hours: hours };
	};

	const fiveHour = normalizeWindow(root.windows['5h'], 5);
	const sevenDay = normalizeWindow(root.windows['7d'], 24 * 7);

	if (!fiveHour && !sevenDay) return null;
	return { five_hour: fiveHour, seven_day: sevenDay };
}
