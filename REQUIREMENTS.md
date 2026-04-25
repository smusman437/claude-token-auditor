# Claude Token Auditor — product requirements (authoritative)

This document is the **refined specification** (“perfected prompt”) for the extension before implementation details. It defines goals, constraints, and acceptance criteria.

## 1. Purpose

Ship a **Manifest V3** browser extension for `https://claude.ai/*` that gives the user **transparent, local-only estimates** of how much text (in tokens) their conversation uses, how **cache windows** behave, how **plan usage** windows look, and an **auditor-style breakdown** of each user → assistant turn.

This distribution is maintained as an **independent audit-oriented fork** (not affiliated with Anthropic).

## 2. Technical stack (non-negotiable)

| Layer | Choice |
|--------|--------|
| Language | **TypeScript** (strict) |
| Extension tooling | **WXT** (build, manifest, dev server) |
| UI | **Preact** (+ optional `@preact/signals` for lightweight state) |
| Runtime | Browser extension APIs only; **no remote telemetry** |

## 3. Privacy & security

- **No third-party servers.** All logic runs in the extension and the page.
- Network calls only to **claude.ai** (same as the logged-in tab), reusing the user’s session cookies via `credentials: 'include'` from an injected page-world script.
- Document that counts are **approximate** (tokenizer ≠ Anthropic’s internal billing).

## 4. Functional requirements

### 4.1 Page-world bridge (injected script)

- Wrap `window.fetch` **early** to:
  - Detect completion POSTs (`/completion`, `/retry_completion`) → signal “generation started” for UI (cache pending state).
  - Clone **SSE** responses and parse `data:` lines for `message_limit` → drive session / weekly usage bars.
  - Clone **JSON** responses for `GET .../chat_conversations/{id}?tree=...` → emit full conversation payloads.
- Wrap `history.pushState` / `replaceState` to emit SPA navigation events (URL / chat id changes).
- Respond to `postMessage` RPCs from the content script: `usage`, `conversation`, `hash` (SHA-256 prefix for token caching).

### 4.2 Content script (isolated world)

- Inject the compiled **unlisted** bridge script via WXT’s `injectScript()`.
- Relay `postMessage` events to Preact state / controller.
- **Mount UI** in two places (match current Claude DOM anchors where possible):
  - **Header strip**: approximate total tokens on the active branch, mini context bar (200k scale), cache countdown when applicable.
  - **Composer row**: session (5h) + weekly (7d) usage bars with reset countdowns and time markers; click to refresh usage.
- **Auditor panel** (new): floating / dockable UI (Shadow DOM) listing **each turn**: prompt (user) tokens + assistant reply tokens + **combined**; show message counts, last updated time, export JSON.

### 4.3 Token accounting

- Use vendored **`o200k_base`** tokenizer (same family as the prior project).
- Walk the API **trunk** from `current_leaf_message_uuid` (active branch only).
- Exclude or minimize non-countable blocks (thinking, images, etc.) per prior rules.
- **Per-turn metrics**: sequential scan of trunk — pair each **non-assistant** message with the **next assistant** message; count tokens separately and as a sum. Handle leading assistant-only or trailing user-only (in-flight) rows gracefully.

### 4.4 Extra “senior” features (ship in v1)

| Feature | Description |
|---------|-------------|
| **Keyboard shortcut** | Toggle auditor panel (e.g. **Alt+Shift+A** via `commands` in manifest + listener in content script). |
| **Export** | Copy **JSON snapshot** of the current audit (conversation id, totals, turns, timestamps). |
| **Running session tally** | Persist approximate **tokens seen this browser session** (storage) when a conversation updates — clearly labeled as estimate. |
| **Indicative cost** | Optional display: `$/1M` input & output rates from storage defaults **0** (off); never imply official pricing. |

## 5. Non-goals

- Replacing Claude’s billing or quota systems.
- Supporting non-`claude.ai` origins in v1.
- Python in the browser runtime.

## 6. Acceptance criteria

1. `pnpm/npm run build` produces a loadable MV3 folder under `.output/`.
2. On a chat URL, header shows **~tokens** and cache timer when data exists.
3. Usage row shows **Session** / **Weekly** when API + SSE provide data.
4. Auditor lists **one row per user→assistant turn** with three token columns + export works.
5. README explains **architecture step-by-step**, build instructions, and **audit / provenance** stance.

## 7. License

Remain **MIT**; retain third-party notices for vendored tokenizer; update copyright line for this distribution as documented in `README.md`.
