# QR Machine: Big Update Tickets

Branch: `claude/big-update-1`. Tickets are based on a read of `index.html`, `script.js` and `styles.css`. Estimates: S is under 2h, M is half a day, L is a day or more.

Priority: **P0** is a bug or risk, **P1** is core value, **P2** is a nice-to-have.

---

## P0: Fixes

### QR-01: Empty-state red cross is invisible (S)
`drawRedCross()` in `script.js` uses `stroke="#ff000000"`. That is red with alpha 0, so the cross is transparent.
- **Acceptance:** the empty-state cross is visible in the light and dark themes. A solid red such as `#ff0000` or `#ff3b30` makes it visible.
- **Open question:** if it was hidden on purpose, delete the function. Dead code is worse than a visible cross.

### QR-02: Scannability guard, contrast check and warning (M)
Any pattern and background colors are allowed, and shapes can be hearts or stars. The result may not scan.
- **Acceptance:**
  - Compute the WCAG contrast ratio between pattern and background colors. Show an inline warning below about 3:1.
  - Warn if the pattern is lighter than the background (inverted QR). Many scanners fail on it.
  - Block or warn on a transparent or invalid hex.
- **Test:** scan the outputs of all 5 pattern forms with a real phone.

### QR-03: Error correction level is hardcoded to `M` (S)
`buildQR` uses `qrcode(0, 'M')`.
- **Acceptance:** pick the level automatically from the length of the text. Use `Q` or `H` for short text, because stylized shapes lose more modules. Fall back to `M` or `L` for long text. Show a clear message when the text is too long for the QR format (not a silent failure).

### QR-04: Handle `generateQR` failures (S)
There is no try/catch around `qr.make()`. Very long input throws and leaves the UI in a `disabled` state with no message.
- **Acceptance:** show an error state ("Text is too long") and keep the previous valid preview.

### QR-05: Pin and self-host the QR library (S)
`qrcode-generator` loads from cdnjs with no SRI hash. A CDN outage kills the whole app, and a compromised CDN could inject code.
- **Acceptance:** vendor the lib into the repo (or add an `integrity` attribute plus `crossorigin`), and show a fallback message if the lib fails to load. The `typeof window.qrcode !== 'function'` branch currently returns silently.

---

## P1: Core features

### QR-06: Content types beyond URLs (L)
Input is a free text field with the placeholder `https://`.
- **Acceptance:** a type selector for URL, plain text, Wi-Fi (`WIFI:T:WPA;S:..;P:..;;`), email, phone, SMS and vCard. Each type has its own small form and builds the correct payload string.
- **Note:** Wi-Fi and vCard are what people actually search for. Start with URL, Text and Wi-Fi, and ship the rest later.

### QR-07: Logo in the center (M)
- **Acceptance:** upload a PNG, SVG or JPG that sits in the center with a safe-zone knockout. Force error correction to `H` when a logo is present. Warn if the logo covers more than about 20% of the area. Works in SVG, PNG and JPG export.
- **Depends on:** QR-03.

### QR-08: Export upgrades (M)
- **Acceptance:**
  - "Copy to clipboard" as PNG next to Download.
  - Transparent background option for SVG and PNG.
  - File name derived from the content (for example `qr-example-com.svg`) instead of always `qr-code.<ext>`.
  - Quiet zone size option (the margin is hardcoded to 4 modules in `renderCanvas`).
  - PDF export (optional, can be dropped).

### QR-09: Persist settings and history (M)
- **Acceptance:** save the last-used pattern, colors, format and dimension in `localStorage`. Add a "Recent" list of the last 10 generated codes, with a clear-all button. Everything stays on the device, with no accounts or tracking, which matches the "no login" promise.

### QR-10: Shareable state via URL hash (S)
- **Acceptance:** `#d=<text>&s=hearts&c=000000&b=ffffff` restores the full state on load. A "Copy link" button creates it.
- **Careful:** never put anything sensitive (Wi-Fi passwords) in a shareable link. Exclude those types or warn.

### QR-11: Paste button fallback (S)
`navigator.clipboard.readText()` fails on Firefox and in some Safari contexts, and the only handling is `console.error`.
- **Acceptance:** on failure, focus the input and show a hint ("Press Ctrl/Cmd+V"). Hide the button if the API does not exist.

---

## P1: Quality and accessibility

### QR-12: Accessibility pass (M)
Found in the markup:
- `<h2 class="section-title" for="data">`: `for` is not valid on `<h2>`. Use a real `<label for>`.
- Format and dimension groups use `role="tablist"` / `role="tab"` for what are really radio groups. Switch to `role="radiogroup"` / `role="radio"` with `aria-checked`, or native radios.
- Pattern buttons have no accessible names (icons only). Add `aria-label`.
- The QR preview needs a text alternative, and the disabled sections need `aria-disabled`.
- Respect `prefers-reduced-motion` for the eyes and tongue animations. This is a large continuous animation driven by `requestAnimationFrame`.
- **Acceptance:** keyboard-only use works end to end, with a visible focus ring. Lighthouse accessibility is 95 or higher.

### QR-13: Pause animation when idle (S)
`animate()` in `script.js` runs a `requestAnimationFrame` loop all the time.
- **Acceptance:** stop the loop when the pupils reach their target, and when the tab is hidden (`visibilitychange`). Resume on `mousemove`. Add touch support (`touchmove` or `pointermove`), since the eyes never follow a finger on mobile.

### QR-14: Performance for large rasters (S)
4096 px canvas export runs on the main thread inside a 300 ms debounce, and raster output is regenerated on every keystroke.
- **Acceptance:** generate the raster only on Download click (or after a longer idle), show progress feedback, and keep the SVG preview instant. Verify memory on mobile Safari at 4096.

### QR-15: Code structure and tests (M)
`script.js` is one 650-line IIFE with the QR logic, drawing code, UI wiring and eye animation mixed together. There are no tests.
- **Acceptance:** split into modules (`qr.js` for payload and matrix, `render.js` for SVG and canvas, `ui.js`, `eyes.js`) with ES modules. Unit tests for the payload builders (QR-06), the contrast check (QR-02) and the hex parsing. A round-trip test that decodes a generated PNG with a decoder lib, to catch scan regressions.
- **Note:** comments are partly in Russian, so pick one language for the repo.

### QR-16: Basic project hygiene (S)
- **Acceptance:** `README.md` (what it is, how to run, how to deploy), a license, a `<meta property="og:*">` set for sharing, and a favicon set (`apple-touch-icon`). A deploy target (GitHub Pages or similar) with a CI check that the page loads.

---

## P2: Ideas

### QR-17: More pattern forms (M)
More shapes beyond squares, dots, rhombus, hearts and stars. Add separate styling for the three finder eyes (rounded or custom color).

### QR-18: Gradient and image fills (M)
Gradient pattern color, and an optional background image. Requires the contrast check (QR-02) to sample more than two colors.

### QR-19: PWA and offline (S)
Manifest and a service worker so it installs and works offline. Depends on QR-05 (self-hosted library).

### QR-20: Localization (M)
Strings are hardcoded in English. Extract them so RU and other languages can be added.

---

## Suggested order

1. QR-01, 04, 05, 11: quick fixes (about 1 day).
2. QR-02, 03, 12: correctness and accessibility (about 1.5 days).
3. QR-15: restructure before adding features, so the features land in clean modules.
4. QR-06, 07, 08, 09: the user-visible update.
5. QR-10, 13, 14, 16, then the P2 items.
