import { CC_MARKER, type BridgeRequestKind } from './protocol';

function makeRequestId(): string {
	return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

type Listener = (payload: unknown) => void;

export class BridgeClient {
	private readonly _pending = new Map<
		string,
		{ resolve: (v: unknown) => void; reject: (e: Error) => void; timeoutId: ReturnType<typeof setTimeout> }
	>();
	private readonly _listeners = new Map<string, Set<Listener>>();

	constructor() {
		window.addEventListener('message', (event: MessageEvent) => {
			if (event.source !== window) return;
			const data = event.data as {
				cc?: string;
				type?: string;
				requestId?: string;
				ok?: boolean;
				payload?: unknown;
				error?: string;
			};
			if (!data || data.cc !== CC_MARKER) return;

			if (data.type === 'cc:response') {
				const { requestId, ok, payload, error } = data;
				if (!requestId) return;
				const pending = this._pending.get(requestId);
				if (!pending) return;
				this._pending.delete(requestId);
				clearTimeout(pending.timeoutId);
				if (ok) pending.resolve(payload);
				else pending.reject(new Error(error || 'Bridge request failed'));
				return;
			}

			this._emit(data.type!, data.payload);
		});
	}

	private _emit(type: string, payload: unknown) {
		const listeners = this._listeners.get(type);
		if (!listeners) return;
		for (const fn of listeners) fn(payload);
	}

	on(type: string, fn: Listener): () => void {
		if (!this._listeners.has(type)) this._listeners.set(type, new Set());
		this._listeners.get(type)!.add(fn);
		return () => this._listeners.get(type)?.delete(fn);
	}

	request(kind: BridgeRequestKind, payload: Record<string, unknown>, { timeoutMs = 10_000 } = {}): Promise<unknown> {
		const requestId = makeRequestId();
		return new Promise((resolve, reject) => {
			const timeoutId = setTimeout(() => {
				this._pending.delete(requestId);
				reject(new Error(`Bridge request timed out (${kind})`));
			}, timeoutMs);

			this._pending.set(requestId, { resolve, reject, timeoutId });
			window.postMessage(
				{
					cc: CC_MARKER,
					type: 'cc:request',
					requestId,
					kind,
					payload,
				},
				'*'
			);
		});
	}

	async requestUsage(orgId: string): Promise<unknown> {
		return this.request('usage', { orgId }, { timeoutMs: 15_000 });
	}

	async requestConversation(orgId: string, conversationId: string): Promise<unknown> {
		return this.request('conversation', { orgId, conversationId }, { timeoutMs: 20_000 });
	}

	async requestHash(text: string): Promise<{ hash?: string } | null> {
		try {
			const res = (await this.request('hash', { text }, { timeoutMs: 5000 })) as { hash?: string };
			return res;
		} catch {
			return null;
		}
	}
}
