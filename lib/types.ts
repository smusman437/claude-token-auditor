/** Minimal shapes from Claude web `chat_conversations?tree=` JSON */

export interface ContentItem {
	type?: string;
	text?: string;
	id?: string;
	name?: string;
	input?: unknown;
	tool_use_id?: string;
	is_error?: boolean;
	content?: unknown;
	title?: string;
	url?: string;
	[key: string]: unknown;
}

export interface ChatAttachment {
	extracted_content?: string;
	[key: string]: unknown;
}

export interface ChatMessage {
	uuid?: string;
	sender?: string;
	parent_message_uuid?: string | null;
	created_at?: string;
	content?: ContentItem[];
	attachments?: ChatAttachment[];
	[key: string]: unknown;
}

export interface ConversationPayload {
	current_leaf_message_uuid?: string | null;
	chat_messages?: ChatMessage[];
	[key: string]: unknown;
}

export interface MessageTokenRow {
	uuid: string;
	sender: string;
	tokens: number;
	preview: string;
}

export interface TurnTokenRow {
	turnIndex: number;
	userUuid: string | null;
	assistantUuid: string | null;
	userTokens: number;
	assistantTokens: number;
	combinedTokens: number;
	userPreview: string;
	assistantPreview: string;
}

export interface FullConversationMetrics {
	trunkMessageCount: number;
	totalTokens: number;
	lastAssistantMs: number | null;
	cachedUntil: number | null;
	messages: MessageTokenRow[];
	turns: TurnTokenRow[];
}
