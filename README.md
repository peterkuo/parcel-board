# ParcelBoard

[Open ParcelBoard](https://peterkuo.github.io/parcel-board/) · [Browse all web apps](https://peterkuo.github.io/webApps/)

**ParcelBoard** (`v001 · Beta`) is a 100% local, zero-upload parcel check-in and pickup board built for community building front desks on iPhone, iPad, Android phones and tablets, and desktop browsers.

1. **Snap & irreversibly redact**: Scan a shipping barcode with the camera (or import a photo / try **Demo Parcel** without a camera). Drag across recipient names and phone numbers or tap **One-Tap Redact Label** to permanently overwrite those pixels before saving.
2. **Unit & shelf check-in**: Pick a floor/door unit and shelf zone (A/B/C/Fridge/Freezer), then confirm. At pickup, search the unit or barcode tail and tap **Mark Picked Up** — the thumbnail is purged immediately.
3. **Zero-PII reminder board**: Generate a clean PNG card or text notice for LINE/group chat showing **only** floor/unit, shelf zone, parcel count, age, and signal lamps — structurally excluding names, phone numbers, tracking numbers, notes, and photos.

## Highlights

- **100% local & offline**: IndexedDB storage (`parcel-board:v1`) with automatic `localStorage` fallback. Zero cloud uploads, zero paid APIs, zero external runtime CDNs.
- **30-day auto-purge**: Thumbnails are destroyed immediately upon pickup and automatically purged after 30 days to save tablet storage.
- **Encrypted shift handoff**: Export and import pending parcel data as password-protected JSON using Web Crypto **PBKDF2-SHA256 + AES-GCM-256**.
- **Built-in Demo Mode**: Test the entire scan, mosaic, shelf, pickup, and zero-PII board workflow without a camera.
- **Privacy safeguard**: Warns against typing phone-like digits into appearance notes.

## Browser Limits

- Live `BarcodeDetector` scanning depends on browser support (available on Chrome/Edge Android & desktop; currently unavailable in **iOS Safari**). Always use **Photo / File**, manual barcode entry, or **Demo Parcel** as instant fallbacks.
- Live camera access (`getUserMedia`) requires **HTTPS** (or `localhost`).

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/parcel-board/`. The request uses a fixed title and a random cache buster. It excludes URL parameters, fragments, user input, parcels, and actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

- **Browser tabs** check for a new release on open or reload.
- **Installed apps** keep a separate copy and update only via **? → Check for updates and install**.
- **Offline HTML**: Press `Ctrl+S`, `⌘S`, or **? → Download offline HTML** to save a standalone single-file copy that never auto-updates.
- **iPhone / iPad**: Safari → Share → Add to Home Screen.
- **Android**: Chrome → ⋮ → Install or Add to Home screen.

## Version history

Open **? → Version history** while online to inspect or download older releases. Each archived copy runs with isolated storage.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root.

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
