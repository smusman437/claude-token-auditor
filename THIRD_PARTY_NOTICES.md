# Third‑Party Notices

This project bundles third‑party code/data used for approximate token counting.

## `gpt-tokenizer` (MIT) — `o200k_base`

- **Used for:** bundled BPE tokenizer (`o200k_base`) exposed as `globalThis.GPTTokenizer_o200k_base`.
- **Shipped path:** `public/o200k_base.js` (copied into the extension root at build time as `o200k_base.js`).
- **License:** MIT (see prior notice text in git history or upstream [gpt-tokenizer](https://github.com/niieani/gpt-tokenizer)).

This repository’s UI and extension wiring are original to the **Claude Token Auditor** distribution; tokenizer data remains subject to its upstream license.
