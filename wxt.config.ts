import { defineConfig } from 'wxt';
import preact from '@preact/preset-vite';

// See https://wxt.dev/api/config.html
export default defineConfig({
	modules: [],
	srcDir: '.',
	entrypointsDir: 'entrypoints',
	manifest: {
		name: 'Claude Token Auditor',
		description:
			'Independent audit-style overlay: ~tokens, cache window, plan usage bars, and per-turn token breakdown on claude.ai.',
		version: '1.0.1',
		permissions: ['storage'],
		host_permissions: ['https://claude.ai/*'],
		commands: {
			'toggle-auditor': {
				suggested_key: {
					default: 'Alt+Shift+A',
					mac: 'Alt+Shift+A',
				},
				description: 'Toggle Token Auditor panel',
			},
		},
		browser_specific_settings: {
			gecko: {
				id: 'claude-token-auditor@local.productbox',
				strict_min_version: '115.0',
				data_collection_permissions: { required: ['none'] },
			},
		},
		action: {
			default_title: 'Claude Token Auditor',
			default_icon: {
				16: 'icons/icon16.png',
				32: 'icons/icon32.png',
				48: 'icons/icon48.png',
				96: 'icons/icon96.png',
				128: 'icons/icon128.png',
				256: 'icons/icon256.png',
			},
		},
		icons: {
			16: 'icons/icon16.png',
			32: 'icons/icon32.png',
			48: 'icons/icon48.png',
			96: 'icons/icon96.png',
			128: 'icons/icon128.png',
			256: 'icons/icon256.png',
		},
		/** Required for MV3: scripts injected into the page via `<script src="chrome-extension://...">` */
		web_accessible_resources: [
			{
				resources: ['injected-bridge.js', 'o200k_base.js'],
				matches: ['https://claude.ai/*'],
			},
		],
	},
	vite: () => ({
		plugins: [preact()],
	}),
});
