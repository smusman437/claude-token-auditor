/** postMessage envelope shared by injected bridge and content script */
export const CC_MARKER = 'ClaudeAuditor' as const;

export type BridgeRequestKind = 'usage' | 'conversation' | 'hash';

export interface BridgeEnvelope {
	cc: typeof CC_MARKER;
	type: string;
	requestId?: string;
	kind?: BridgeRequestKind;
	payload?: Record<string, unknown>;
	ok?: boolean;
	error?: string | null;
}
