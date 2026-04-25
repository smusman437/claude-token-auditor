import { browser } from 'wxt/browser';
import { costInputPerM, costOutputPerM, sessionTokenTally } from './state';

const TALLY_KEY = 'auditor:sessionTokenTally';
const COST_IN_KEY = 'auditor:costInputPerM';
const COST_OUT_KEY = 'auditor:costOutputPerM';

export async function loadPersistedSettings(): Promise<void> {
	const tally = await browser.storage.local.get(TALLY_KEY);
	if (typeof tally[TALLY_KEY] === 'number' && Number.isFinite(tally[TALLY_KEY])) {
		sessionTokenTally.value = tally[TALLY_KEY] as number;
	}

	const costs = await browser.storage.local.get([COST_IN_KEY, COST_OUT_KEY]);
	if (typeof costs[COST_IN_KEY] === 'number') costInputPerM.value = costs[COST_IN_KEY] as number;
	if (typeof costs[COST_OUT_KEY] === 'number') costOutputPerM.value = costs[COST_OUT_KEY] as number;
}

export async function persistSessionTally(value: number): Promise<void> {
	await browser.storage.local.set({ [TALLY_KEY]: value });
}

export async function persistCosts(inputPerM: number, outputPerM: number): Promise<void> {
	await browser.storage.local.set({
		[COST_IN_KEY]: inputPerM,
		[COST_OUT_KEY]: outputPerM,
	});
}
