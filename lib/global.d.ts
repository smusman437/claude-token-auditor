export {};

declare global {
	/** Vendored gpt-tokenizer / o200k_base IIFE */
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	var GPTTokenizer_o200k_base: { countTokens?: (text: string) => number } | undefined;
}
