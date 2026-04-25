# Claude Token Auditor

Claude Token Auditor is a browser extension for [claude.ai](https://claude.ai) that shows token usage directly inside chat: top-level context tokens, cache window timer, session/weekly usage bars, and per-turn prompt/reply breakdown.

Built with **TypeScript + WXT + Preact**.

---

## Screenshots

Current UI:

![Claude Token Auditor current UI](./Screenshot1.png)

Auditor panel detail:

![Auditor panel detail](./Screenshot2.png)

---

## What you get

| Capability | Description |
|------------|-------------|
| **Context meter** | Approximate tokens on the **active branch** of the chat, with a small bar vs a 200k reference scale. |
| **Cache window** | Countdown after the latest assistant message (same 5-minute heuristic as typical Claude caching UX). |
| **Plan usage** | Session (5h) and weekly (7d) utilization from Claude’s APIs + SSE `message_limit` when available. |
| **Per-turn audit** | For each **user prompt → assistant reply** pair on the active branch: separate **~token** counts and a **combined** total (plus optional indicative $). |
| **Session tally** | Running sum of **increases** in per-chat totals (stored locally) — useful for rough “how much did I type today” tracking. |
| **Export** | **Copy audit JSON**, **Copy turns CSV**, and **Copy summary** from the auditor panel. |
| **Context warning** | High-context warning appears in auditor panel near ~75%+ of the 200k reference context. |
| **Turn analytics** | Average + largest turn, input/output token mix, and context planner estimate. |
| **Shortcuts** | **Alt+Shift+A** (command) or **toolbar icon** toggles the auditor panel. |

---

## Quick start (developers)

```bash
npm install
npm run dev          # HMR while developing
npm run build        # Production bundle → .output/chrome-mv3/
```

**Load in Chrome**

1. `chrome://extensions` → enable **Developer mode**
2. **Load unpacked** → select the **inner** build folder that contains `manifest.json` (not the repo root `claude-token-auditor`):
   - After **`npm run dev`:** `.output/chrome-mv3-dev/`
   - After **`npm run build`:** `.output/chrome-mv3/`

**Why you might not see `.output` in the picker:** On macOS, folders whose names start with a **dot** (`.output`) are **hidden** in Finder and many file dialogs.

- In **Finder**, open your project folder, then press **`Cmd+Shift+.`** (period) to **show hidden files** — you should see `.output` and can open `chrome-mv3-dev` or `chrome-mv3`.
- Or in the **Load unpacked** dialog, press **`Cmd+Shift+G`** (**Go to Folder**) and paste your full path, ending with:  
  `.../claude-token-auditor/.output/chrome-mv3-dev` (after `npm run dev`) or `.../.output/chrome-mv3` (after `npm run build`).
- You must select the folder that **directly** contains `manifest.json` (that’s the last folder in the path above).

**Firefox:** load the same folder via `about:debugging` → This Firefox → Load Temporary Add-on → pick `manifest.json` inside the build output.

## Quick start (testers from zip)

Use this when someone receives a packaged build and wants to run it as an unpacked extension.

1. Download the provided zip (generated from `.output/chrome-mv3`).
2. Unzip it to any local folder.
3. Open `chrome://extensions`.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the unzipped folder that directly contains `manifest.json`.
7. Open `https://claude.ai/` and verify the token header/usage UI appears.
8. Open the auditor with **Alt+Shift+A** (or toolbar icon).

If a new zip is shared later:

- Replace the old unzipped folder with the new one.
- Click **Reload** on the extension card in `chrome://extensions`.
- Hard refresh the Claude tab (`Cmd+Shift+R` / `Ctrl+Shift+R`).

### If nothing appears on claude.ai

1. **Reload the extension** after every `npm run build` / `npm run dev` rebuild (`chrome://extensions` → **Reload** on the card).
2. Hard-refresh the Claude tab (**⌘⇧R** / **Ctrl+Shift+R**).
3. Open **`chrome://extensions` → your extension → Errors** and clear old errors after updating; the build must declare **`web_accessible_resources`** for the injected tokenizer + bridge scripts (this repo includes that).
4. Prefer **`npm run build`** and load **`.output/chrome-mv3/`** for the most reliable test; dev (`chrome-mv3-dev`) also registers the content script via the manifest when using `registration: 'manifest'`.

---

## Architecture (quick view)

### 1. Build (`wxt build`)

WXT compiles:

| Output | Role |
|--------|------|
| `content-scripts/content.js` (+ `.css`) | **Isolated-world** content script: UI, storage, messaging. |
| `injected-bridge.js` | **Unlisted** script URL; injected into the tab so it executes in the **page** JavaScript realm. |
| tokenizer bundle | `o200k_base` tokenizer is bundled into the content script build for reliable counting. |
| `background.js` | Handles **commands** and **toolbar clicks**, sends `TOGGLE_AUDITOR` to the active Claude tab. |

### 2. Startup on `https://claude.ai/*`

1. **Bridge** — `injectScript('/injected-bridge.js')` wraps `window.fetch` and `history.pushState` / `replaceState` in the **page** context:
   - Clones conversation JSON from `GET .../chat_conversations/{id}?tree=...` and broadcasts it via `window.postMessage`.
   - Reads SSE streams for `message_limit` (usage windows).
   - Detects completion POSTs for a “generation started” hint (cache UI).
   - Serves RPCs from the content script: `usage`, `conversation`, `hash` (SHA-256 prefix for token caching).
2. **Content script** — constructs `BridgeClient` (`lib/bridge-client.ts`) to talk to the bridge over `postMessage` with the shared marker `ClaudeAuditor` (`lib/protocol.ts`) and performs token calculations using the bundled tokenizer.

### 3. Token math (`lib/tokens.ts`)

- Builds the **trunk** from `current_leaf_message_uuid` upward (active branch only).
- Stringifies countable message parts (text, tools, attachment extracts) similarly to the prior vanilla implementation.
- **Turns:** walks the trunk in order, pairing each **non-assistant** message with the **next assistant** message; incomplete pairs show “(awaiting reply)”.
- Counts are **not** Anthropic’s internal billing numbers — they use the generic **o200k** surface.

### 4. UI (Preact)

- **Header** / **usage row** — mounted into Claude’s DOM next to existing controls (same anchor strategy as the legacy project) so host utility classes still apply.
- **Auditor panel** — `createShadowRootUi` (WXT) → **Shadow DOM** so panel CSS never leaks into Claude’s layout.
- **State** — `@preact/signals` in `lib/state.ts`; the content entry rerenders host mounts on an interval and after fetches.

### 5. Persistence

- `chrome.storage.local` stores optional **$/1M** rates and the **session token tally** (`lib/storage-settings.ts`).

---

## Privacy

- **No third-party servers.** Logic stays in your browser; network use is the same origins Claude already uses.
- Reads your org context (cookie/storage) in-browser to call `/usage` and conversation APIs.

---

## Credits

- Tokenizer data / approach uses **[gpt-tokenizer](https://github.com/niieani/gpt-tokenizer)** (MIT) — see `THIRD_PARTY_NOTICES.md`.

---

## License

MIT — see [`LICENSE`](./LICENSE).

## Shipping roadmap

If you want to publish this for other users worldwide, follow [`docs/EXTENSION_PUBLISH_ROADMAP.md`](./docs/EXTENSION_PUBLISH_ROADMAP.md).

## Production-ready test package

You can generate a distributable zip for testers:

```bash
npm run build
npm run zip
```

Then share the generated zip from `.output/` with testers.

## Pre-push release checklist

Before pushing to GitHub or creating a release, verify:

- `npm run check` passes
- `npm run build` passes
- README instructions match the current build/output paths
- Unpacked install works from the generated zip after unzip
- Extension reload + refresh flow works after rebuilding
