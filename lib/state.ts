import { signal } from '@preact/signals';
import type { FullConversationMetrics } from './types';
import type { NormalizedUsage } from './usage-parse';

export const conversationId = signal<string | null>(null);
export const orgId = signal<string | null>(null);

export const metrics = signal<FullConversationMetrics | null>(null);
export const usage = signal<NormalizedUsage | null>(null);
export const pendingCache = signal(false);

export const auditorOpen = signal(false);

/** Approximate tokens accumulated across conversations this browser profile (local estimate). */
export const sessionTokenTally = signal(0);

/** $ per 1M tokens — 0 means hide cost line */
export const costInputPerM = signal(0);
export const costOutputPerM = signal(0);

export function getOrgIdFromCookie(): string | null {
	try {
		const cookie = document.cookie.split('; ');
		const keys = ['lastActiveOrg=', 'last_active_org='];
		for (const key of keys) {
			const val = cookie.find((row) => row.startsWith(key))?.split('=')[1];
			if (val) return val;
		}
		return null;
	} catch {
		return null;
	}
}

export function getOrgIdFromStorage(): string | null {
	try {
		const candidates = [
			localStorage.getItem('lastActiveOrg'),
			localStorage.getItem('last_active_org'),
			sessionStorage.getItem('lastActiveOrg'),
			sessionStorage.getItem('last_active_org'),
		];
		for (const c of candidates) {
			if (c && c !== 'null' && c !== 'undefined') return c;
		}
		return null;
	} catch {
		return null;
	}
}

export function getOrgIdBestEffort(): string | null {
	return getOrgIdFromCookie() || getOrgIdFromStorage();
}

export function getConversationIdFromPath(): string | null {
	const match = window.location.pathname.match(/\/chat\/([^/?]+)/);
	return match ? match[1] : null;
}
