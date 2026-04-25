import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';

/** Protocol marker — must match `lib/protocol.ts` */
const CC_MARKER = 'ClaudeAuditor';

export default defineUnlistedScript(() => {
	const originalFetch = window.fetch.bind(window);

	const originalPushState = history.pushState.bind(history);
	const originalReplaceState = history.replaceState.bind(history);

	history.pushState = function (...args: Parameters<History['pushState']>) {
		const result = originalPushState(...args);
		window.dispatchEvent(new CustomEvent('cc:urlchange'));
		return result;
	};

	history.replaceState = function (...args: Parameters<History['replaceState']>) {
		const result = originalReplaceState(...args);
		window.dispatchEvent(new CustomEvent('cc:urlchange'));
		return result;
	};

	function toAbsoluteUrl(input: RequestInfo | URL): string {
		if (typeof input === 'string') {
			if (input.startsWith('/')) return `https://claude.ai${input}`;
			return input;
		}
		if (input instanceof URL) return input.href;
		if (input instanceof Request) return input.url;
		return '';
	}

	function post(type: string, payload: unknown) {
		window.postMessage({ cc: CC_MARKER, type, payload }, '*');
	}

	function postResponse(requestId: string, ok: boolean, payload: unknown, error: string | null) {
		window.postMessage({ cc: CC_MARKER, type: 'cc:response', requestId, ok, payload, error }, '*');
	}

	function getConversationMeta(url: string): { orgId: string; conversationId: string } | null {
		const match = url.match(
			/^https:\/\/claude\.ai\/api\/organizations\/([^/]+)\/chat_conversations\/([^/?]+)/
		);
		return match ? { orgId: match[1], conversationId: match[2] } : null;
	}

	async function handleConversationResponse(
		meta: { orgId: string; conversationId: string },
		response: Response
	) {
		try {
			const cloned = response.clone();
			const data = await cloned.json();
			post('cc:conversation', { orgId: meta.orgId, conversationId: meta.conversationId, data });
		} catch {
			/* ignore */
		}
	}

	async function handleEventStream(response: Response) {
		try {
			const cloned = response.clone();
			const reader = cloned.body?.getReader?.();
			if (!reader) return;
			const decoder = new TextDecoder();
			let buffer = '';

			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split(/\r\n|\r|\n/);
				buffer = lines.pop() || '';
				for (const line of lines) {
					if (!line.startsWith('data:')) continue;
					const raw = line.slice(5).trim();
					if (!raw) continue;
					try {
						const json = JSON.parse(raw) as { type?: string; message_limit?: unknown };
						if (json?.type === 'message_limit' && json.message_limit) {
							post('cc:message_limit', json.message_limit);
						}
					} catch {
						/* ignore */
					}
				}
			}
		} catch {
			/* best-effort */
		}
	}

	window.fetch = async (...args: Parameters<typeof fetch>) => {
		const url = toAbsoluteUrl(args[0]);
		const opts = (args[1] || {}) as RequestInit;

		if (
			url &&
			opts.method === 'POST' &&
			(url.includes('/completion') || url.includes('/retry_completion'))
		) {
			post('cc:generation_start', {});
		}

		const response = await originalFetch(...args);

		const contentType = response.headers.get('content-type') || '';
		if (contentType.includes('event-stream')) {
			void handleEventStream(response);
		}

		if (url && url.includes('/chat_conversations/') && url.includes('tree=')) {
			const meta = getConversationMeta(url);
			if (meta) void handleConversationResponse(meta, response);
		}

		return response;
	};

	window.addEventListener('message', async (event: MessageEvent) => {
		if (event.source !== window) return;
		const data = event.data as {
			cc?: string;
			type?: string;
			requestId?: string;
			kind?: string;
			payload?: Record<string, unknown>;
		};
		if (!data || data.cc !== CC_MARKER) return;
		if (data.type !== 'cc:request') return;

		const requestId = data.requestId!;
		const kind = data.kind!;
		const payload = data.payload;

		try {
			if (kind === 'hash') {
				const text = typeof payload?.text === 'string' ? payload.text : '';
				if (!text || !crypto?.subtle?.digest) {
					postResponse(requestId, false, null, 'Hash unavailable');
					return;
				}
				const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
				const bytes = new Uint8Array(buffer);
				const hash = Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
				postResponse(requestId, true, { hash }, null);
				return;
			}

			if (kind === 'usage') {
				const orgId = payload?.orgId as string | undefined;
				if (!orgId) throw new Error('Missing orgId');
				const res = await originalFetch(`https://claude.ai/api/organizations/${orgId}/usage`, {
					method: 'GET',
					credentials: 'include',
				});
				const json = await res.json();
				postResponse(requestId, true, json, null);
				return;
			}

			if (kind === 'conversation') {
				const orgId = payload?.orgId as string | undefined;
				const conversationId = payload?.conversationId as string | undefined;
				if (!orgId || !conversationId) throw new Error('Missing orgId/conversationId');

				const convUrl = `https://claude.ai/api/organizations/${orgId}/chat_conversations/${conversationId}?tree=true&rendering_mode=messages&render_all_tools=true`;
				const res = await originalFetch(convUrl, {
					method: 'GET',
					credentials: 'include',
				});
				const json = await res.json();
				post('cc:conversation', { orgId, conversationId, data: json });
				postResponse(requestId, true, json, null);
				return;
			}

			throw new Error(`Unknown request kind: ${kind}`);
		} catch (e) {
			postResponse(requestId, false, null, e instanceof Error ? e.message : String(e));
		}
	});
});
