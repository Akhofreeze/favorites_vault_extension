# Vault Favorites Tweaker

Star, prioritize, and neatly sort your Vault KV secret engines directly inside the official Vault Web UI.

## What It Does

On the Vault secrets engines list page (`/ui/vault/secrets`):

* Adds a clickable star (☆ / ⭐) after each KV secret engine name.
* Click to toggle a secret engine as a favorite (persists across browsers if you are signed into Chrome, via `chrome.storage.sync`).
* Automatically sorts: all favorites first (alphabetically), then all other engines (alphabetically), without actually re-parenting DOM nodes (uses CSS `order`).
* Works smoothly across Vault's single‑page (Ember) navigation: stars reappear when you navigate without a full page reload.
* Safe against duplicated rows: avoids destructive DOM moves.
* Lightweight: only the minimal `storage` permission is required.

## Key Features

| Feature | Details |
|---------|---------|
| Star favorites | One-click toggle, immediate visual feedback |
| Persistent | Stored in `chrome.storage.sync` as an array of engine names |
| Smart sorting | Favorites grouped at top, both groups individually alphabetical |
| Non-intrusive | Uses CSS flex ordering — no DOM cloning / duplication side effects |
| SPA resilient | Detects route changes (History API), mutations, late async renders, and retries until injected |
| Host safeguard | Only activates if hostname contains `vault` and path matches `/ui/vault/secrets` |
| Minimal permissions | Only `storage` permission; no network, no host permissions |

## Installation (Unpacked)

1. Clone or download this repository.
2. Open Chrome (or Chromium-based browser) and go to: `chrome://extensions`.
3. Enable Developer Mode (toggle in top-right).
4. Click "Load unpacked" and select the folder containing this repository (where `manifest.json` lives).
5. Navigate to your Vault UI secrets engines list page (`https://<your-host>/ui/vault/secrets`).
6. Stars should appear automatically; click to favorite.

No build step is required (pure content script + static assets).

## Usage

* Open the Vault UI secrets engines list.
* Click the hollow star (☆) to mark as favorite → becomes filled (⭐).
* Click again to un-favorite.
* Favorites jump (visually) to the top section instantly (alphabetical among themselves).
* Your selection syncs across Chrome profiles (if sync is enabled) because it uses `chrome.storage.sync`.

## Data Stored

`chrome.storage.sync` key: `favorites`

Structure:

```json
{
	"favorites": ["engine1/", "engine2/", "path/", ...]
}
```

Nothing else is stored. No analytics, no remote calls, no tracking.

## How It Works (Technical Overview)

* `content.js` loads at `document_idle` on any URL matching `https?://*/ui/vault/*`.
* Runtime guard filters to hosts whose `location.hostname` contains `vault` and the secrets engines page path.
* A polling routine + mutation observers + a lightweight watchdog ensure the engines list is detected even if rendered late.
* The script extracts engine names from links containing `/kv/` or fallback text.
* Sorting is applied via `element.style.order` inside a flex container (set on first run if needed) — zero layout thrash from DOM moves.
* Stars are regenerated on each refresh cycle to reflect current favorite state; race conditions are prevented with a processing flag.
* History API (`pushState` / `replaceState`) is patched so internal navigation triggers re‑initialization.

## Limitations

* Designed for the standard Vault UI markup; significant upstream DOM changes may break name extraction.
* Only pages with `/ui/vault/secrets` are handled (not per-engine nested lists yet).
* Currently assumes KV engine naming pattern with `/kv/` path segments for extraction; unusual engines may fallback to descriptive text.
* No UI yet on the dashboard to list favorites separately (future enhancement).


## Performance Notes

* Uses minimal DOM queries; expensive operations batched in refresh cycles guarded by `isProcessing`.
* Mutation observers filter for added nodes before triggering work.
* CSS ordering avoids detach/append operations that can trigger Ember re-renders or duplication.

## Privacy & Security

* No external network requests.
* No code execution outside the single content script.
* Only `storage` permission — no access to clipboard, cookies, or host permissions list.

## Browser Support

* Tested on Chromium-based browsers supporting Manifest V3 (Chrome, Brave, Edge). Firefox MV3 status may vary (adjust manifest if porting).

## Contributing

1. Fork the repository.
2. Create a feature branch: `git checkout -b feat/your-idea`.
3. Make changes; keep the code comment-free if maintaining current minimal style.
4. Test by reloading the unpacked extension.
5. Submit a pull request with a concise description.

## License

MIT (recommended). Add a `LICENSE` file with the MIT text if not already present.

## Disclaimer

This project is an independent helper tool and is not affiliated with HashiCorp. Use at your own risk; verify results before relying on ordering for administrative operations.

---

Enjoy faster navigation and organization in your Vault UI.
