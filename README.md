# QR & Barcode Projector

Free QR code and barcode generator. No ads, no login, no server: everything runs in the browser.

- Patterns: squares, dots, dots joined into horizontal lines, dots joined into vertical lines
- corner markers (the three big corner squares) as square, rounded or circle
- Barcode mode (switch in the title): Code 128, GS1-128, Code 39, ITF-14, EAN-13, EAN-8, UPC-A, UPC-E; proportions from 1:1 to 4:1, with or without the text under the bars. The field takes only the characters and the length of the format, zeros and the check digit are added, and the line under the field shows what is in the code
- Colors for the pattern and the background, an empty field makes one transparent (a transparent pattern is cut out of the background; JPG and EPS use white or black for it, whichever gives more contrast), margin (quiet zone), optional logo in the center
- Export: PNG and JPG (512 to 4096 px), SVG, EPS and PDF (vector), copy as image
- Share a code by copying the address of the page: it holds the text and the settings
- Settings and the texts are kept in your browser's `localStorage` only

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
| `other/` | Icons, the preview for social networks (`preview.jpg`, its full address is in `index.html`) and the projector scene: the wall and the things on it |
| `vendor/jsbarcode.min.js` | [JsBarcode](https://github.com/lindell/JsBarcode) 3.12.3 (MIT), used only to encode bars |
| `fonts/` | Inter variable font (latin, cyrillic), SIL OFL 1.1 |
| `vendor/qrcode.js` | [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 (MIT), vendored so the app works offline |

## Share links

The page keeps its address up to date: the URL hash holds the text and only the settings that differ from the default ones, for the current mode and format. For example `#d=hello&s=dots-h&e=circle` is a QR code, `#d=HELLO&a=bar&h=4:1` is a barcode. A logo does not go into the link.

| Key | What | Default |
| --- | --- | --- |
| `d` | text | empty |
| `a` | mode: `bar` for a barcode | QR |
| `c`, `b` | pattern and background color, `RRGGBB`, or `RRGGBB00` for a transparent one | `000000`, `FFFFFF` |
| `f` | file: `png`, `jpg`, `svg`, `eps`, `pdf` | `png` |
| `r` | width of PNG and JPG: 512, 1024, 2048, 4096 | 512 |
| `s` | QR pattern: `squares`, `dots`, `dots-h`, `dots-v` | `squares` |
| `e` | QR corner markers: `square`, `rounded`, `circle` | `square` |
| `m` | QR margin: 0 to 4 | 2 |
| `g` | barcode format: `code128`, `gs1`, `code39`, `itf14`, `ean13`, `ean8`, `upca`, `upce` | `code128` |
| `h` | barcode proportions, `1:1` to `4:1` | `3:2` |
| `n` | barcode caption: `no`, `s`, `m`, `l` | `m` |
| `q` | barcode margin: 0, 5, 10, 20 | 10 |

The hash is not sent to the server, but it stays in the browser history, and anyone who gets the link can read the text, so do not share links for private content.

## Deploy

Any static host works (GitHub Pages, Netlify, Cloudflare Pages). There is no build step.
