# QR & Barcode Generator

Free QR code and barcode generator. No ads, no login, no server: everything runs in the browser.

- Patterns: squares, dots, dots joined into horizontal lines, dots joined into vertical lines
- corner markers (the three big corner squares) as square, rounded or circle
- Barcode mode (switch in the title): Code 128 (any text), EAN-13, UPC-A, with or without the digits under the bars
- Colors, transparent background, margin (quiet zone), optional logo in the center
- Export: PNG and JPG (512 to 4096 px), SVG, EPS and PDF (vector), copy as image, shareable link
- Settings and the last 10 codes are kept in your browser's `localStorage` only

## Run locally

It is a static site. Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Structure

| Path | What |
| --- | --- |
| `index.html` | Markup |
| `styles.css` | Styles |
| `script.js` | App logic: QR build, SVG, canvas, EPS and PDF renderers, UI |
| `vendor/jsbarcode.min.js` | [JsBarcode](https://github.com/lindell/JsBarcode) 3.12.3 (MIT), used only to encode bars |
| `fonts/` | Inter variable font (latin, cyrillic), SIL OFL 1.1 |
| `vendor/qrcode.js` | [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 (MIT), vendored so the app works offline |
| `TICKETS.md` | Backlog for the current update |

## Share links

`Copy link` encodes the text and settings into the URL hash, for example
`#d=hello&s=dots-h&c=000000&b=FFFFFF&f=svg&r=1024&m=4&e=circle&t=0`; a barcode adds `a=bar&g=ean13&q=10&n=1` (mode, format, quiet zone, digits shown). The hash never leaves the browser, but anyone who gets the link can read the text, so do not share links for private content.

## Deploy

Any static host works (GitHub Pages, Netlify, Cloudflare Pages). There is no build step.
