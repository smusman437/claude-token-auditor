import { CONST } from './constants';
import type { BridgeClient } from './bridge-client';
import type { ChatMessage, ContentItem, ConversationPayload, FullConversationMetrics, TurnTokenRow } from './types';

const ROOT_MESSAGE_ID = '00000000-0000-4000-8000-000000000000';

function stableStringify(value: unknown): string {
	const seen = new WeakSet<object>();

	const normalize = (v: unknown): unknown => {
		if (v === null || typeof v !== 'object') return v;
		if (typeof v !== 'object') return v;
		const obj = v as object;
		if (seen.has(obj)) return '[Circular]';
		seen.add(obj);

		if (Array.isArray(v)) return v.map(normalize);

		const out: Record<string, unknown> = {};
		for (const key of Object.keys(v as Record<string, unknown>).sort()) {
			out[key] = normalize((v as Record<string, unknown>)[key]);
		}
		return out;
	};

	try {
		return JSON.stringify(normalize(value));
	} catch {
		return '';
	}
}

function getTokenizer(): { countTokens?: (text: string) => number } | null {
	return globalThis.GPTTokenizer_o200k_base || null;
}

export function countTokens(text: string): number {
	if (!text) return 0;
	const tokenizer = getTokenizer();
	if (!tokenizer?.countTokens) return 0;
	try {
		return tokenizer.countTokens(text);
	} catch {
		return 0;
	}
}

function buildTrunk(conversation: ConversationPayload): ChatMessage[] {
	const messages = Array.isArray(conversation?.chat_messages) ? conversation.chat_messages! : [];
	const byId = new Map<string, ChatMessage>();
	for (const msg of messages) {
		if (msg?.uuid) byId.set(msg.uuid, msg);
	}

	const leaf = conversation?.current_leaf_message_uuid;
	if (!leaf) return [];

	const trunk: ChatMessage[] = [];
	let currentId: string | null | undefined = leaf;
	while (currentId && currentId !== ROOT_MESSAGE_ID) {
		const msg = byId.get(currentId);
		if (!msg) break;
		trunk.push(msg);
		currentId = msg.parent_message_uuid as string | null | undefined;
	}

	trunk.reverse();
	return trunk;
}

function isCountableContentItem(item: ContentItem | null | undefined): boolean {
	if (!item || typeof item !== 'object') return false;
	if (typeof item.type !== 'string') return false;
	if (item.type === 'thinking' || item.type === 'redacted_thinking') return false;
	if (item.type === 'image' || item.type === 'document') return false;
	return true;
}

function stringifyCountableContentItem(item: ContentItem): string {
	if (!isCountableContentItem(item)) return '';

	if (item.type === 'text' && typeof item.text === 'string') return item.text;

	if (item.type === 'tool_use') {
		const minimal = { id: item.id, name: item.name, input: item.input };
		return stableStringify(minimal);
	}

	if (item.type === 'tool_result') {
		const minimal = { tool_use_id: item.tool_use_id, is_error: item.is_error, content: item.content };
		return stableStringify(minimal);
	}

	const minimal: Record<string, unknown> = {};
	if (typeof item.text === 'string') minimal.text = item.text;
	if (typeof item.title === 'string') minimal.title = item.title;
	if (typeof item.url === 'string') minimal.url = item.url;
	if (typeof item.content === 'string') minimal.content = item.content;
	if (Array.isArray(item.content)) minimal.content = item.content;
	if (Object.keys(minimal).length === 0) return '';
	return stableStringify(minimal);
}

function stringifyMessageCountables(message: ChatMessage): string {
	const parts: string[] = [];

	const content = Array.isArray(message?.content) ? message.content! : [];
	for (const item of content) {
		const s = stringifyCountableContentItem(item as ContentItem);
		if (s) parts.push(s);
	}

	const attachments = Array.isArray(message?.attachments) ? message.attachments! : [];
	for (const a of attachments) {
		if (typeof a?.extracted_content === 'string' && a.extracted_content) {
			parts.push(a.extracted_content);
		}
	}

	return parts.join('\n');
}

function previewText(text: string, max = 80): string {
	const t = text.replace(/\s+/g, ' ').trim();
	if (t.length <= max) return t;
	return `${t.slice(0, max)}…`;
}

async function fingerprint(bridge: BridgeClient, text: string): Promise<string | null> {
	if (!text) return null;
	const res = await bridge.requestHash(text);
	if (!res?.hash) return null;
	return `${text.length}:${res.hash}`;
}

class TokenCache {
	private readonly _byMessageId = new Map<string, { fp: string; tokens: number }>();

	async getMessageTokens(
		bridge: BridgeClient,
		messageId: string,
		messageText: string
	): Promise<number> {
		const fp = await fingerprint(bridge, messageText);
		if (!fp) return countTokens(messageText);
		const cached = this._byMessageId.get(messageId);
		if (cached && cached.fp === fp) return cached.tokens;

		const tokens = countTokens(messageText);
		this._byMessageId.set(messageId, { fp, tokens });
		return tokens;
	}

	pruneToMessageIds(keepIds: Set<string>) {
		for (const id of this._byMessageId.keys()) {
			if (!keepIds.has(id)) this._byMessageId.delete(id);
		}
	}
}

const tokenCache = new TokenCache();

function isAssistant(m: ChatMessage): boolean {
	return m?.sender === 'assistant';
}

/**
 * Pair each non-assistant message with the following assistant message on the active trunk.
 */
function buildTurnsFromTrunk(
	rows: { msg: ChatMessage; tokens: number; text: string }[]
): TurnTokenRow[] {
	const turns: TurnTokenRow[] = [];
	let turnIndex = 0;
	let pendingUser: { msg: ChatMessage; tokens: number; text: string } | null = null;

	for (const row of rows) {
		if (isAssistant(row.msg)) {
			if (pendingUser) {
				turns.push({
					turnIndex: ++turnIndex,
					userUuid: pendingUser.msg.uuid ?? null,
					assistantUuid: row.msg.uuid ?? null,
					userTokens: pendingUser.tokens,
					assistantTokens: row.tokens,
					combinedTokens: pendingUser.tokens + row.tokens,
					userPreview: previewText(pendingUser.text),
					assistantPreview: previewText(row.text),
				});
				pendingUser = null;
			} else {
				turns.push({
					turnIndex: ++turnIndex,
					userUuid: null,
					assistantUuid: row.msg.uuid ?? null,
					userTokens: 0,
					assistantTokens: row.tokens,
					combinedTokens: row.tokens,
					userPreview: '—',
					assistantPreview: previewText(row.text),
				});
			}
		} else {
			if (pendingUser) {
				turns.push({
					turnIndex: ++turnIndex,
					userUuid: pendingUser.msg.uuid ?? null,
					assistantUuid: null,
					userTokens: pendingUser.tokens,
					assistantTokens: 0,
					combinedTokens: pendingUser.tokens,
					userPreview: previewText(pendingUser.text),
					assistantPreview: '(awaiting reply)',
				});
			}
			pendingUser = row;
		}
	}

	if (pendingUser) {
		turns.push({
			turnIndex: ++turnIndex,
			userUuid: pendingUser.msg.uuid ?? null,
			assistantUuid: null,
			userTokens: pendingUser.tokens,
			assistantTokens: 0,
			combinedTokens: pendingUser.tokens,
			userPreview: previewText(pendingUser.text),
			assistantPreview: '(awaiting reply)',
		});
	}

	return turns;
}

export async function computeFullConversationMetrics(
	bridge: BridgeClient,
	conversation: ConversationPayload
): Promise<FullConversationMetrics> {
	const trunk = buildTrunk(conversation);
	const trunkIds = new Set(trunk.map((m) => m.uuid).filter(Boolean) as string[]);
	tokenCache.pruneToMessageIds(trunkIds);

	let totalTokens = 0;
	let lastAssistantMs: number | null = null;

	const rows: { msg: ChatMessage; tokens: number; text: string }[] = [];
	const messages: FullConversationMetrics['messages'] = [];

	for (const msg of trunk) {
		if (msg?.sender === 'assistant' && msg?.created_at) {
			const msgMs = Date.parse(msg.created_at);
			if (!lastAssistantMs || msgMs > lastAssistantMs) {
				lastAssistantMs = msgMs;
			}
		}

		const msgText = stringifyMessageCountables(msg);
		const msgTokens = msg?.uuid
			? await tokenCache.getMessageTokens(bridge, msg.uuid, msgText)
			: countTokens(msgText);
		totalTokens += msgTokens;
		rows.push({ msg, tokens: msgTokens, text: msgText });
		messages.push({
			uuid: msg.uuid || '',
			sender: msg.sender || 'unknown',
			tokens: msgTokens,
			preview: previewText(msgText, 120),
		});
	}

	const cachedUntil = lastAssistantMs ? lastAssistantMs + CONST.CACHE_WINDOW_MS : null;
	const turns = buildTurnsFromTrunk(rows);

	return {
		trunkMessageCount: trunk.length,
		totalTokens,
		lastAssistantMs,
		cachedUntil,
		messages,
		turns,
	};
}
