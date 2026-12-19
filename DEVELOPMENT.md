# Development guide

The client shares its Python receiver and web interface across the browser preview, Windows package and Android app. Linux packaging uses the same desktop launcher.

## Run from source

Use Python 3.12 and Git. Create a virtual environment in this folder:

```text
python -m venv .venv
```

Activate it on Windows:

```powershell
.venv\Scripts\Activate.ps1
```

Or on Linux:

```sh
. .venv/bin/activate
```

Install the dependencies and start the browser preview:

```text
python -m pip install -r requirements.txt
python server.py
```

Open **http://127.0.0.1:8765/**. The JavaScript bundle is included, so Node.js is needed only when changing the frontend. Companion libraries are pinned to Git revisions in requirements.txt.

The preview stores its data under `%LOCALAPPDATA%/cixnet-preview` on Windows and `~/.local/share/cixnet-preview` on Linux. Use `--data PATH` for a separate directory. The packaged desktop uses its own `ciXnet` data folder; it does not automatically import development data.

For a source checkout of a dependency, use `--reticulum-source`, `--lxmf-path`, `--retdns-source` or `--nomadpl-source`.

Keep the local API on loopback. Use phone pairing for remote access.

Custom DNS authorities must support retdns 0.3 signed-announce replies. The default `.cix` authority already supports them.

## Where to look

| File | Responsibility |
| --- | --- |
| `server.py` | Arguments, dependency locations, main-thread startup |
| `http_api.py` | Local HTTP boundary, request validation, explicit API routing |
| `profiles.py` | Profile metadata, atomic JSON saves, key import/export, preferences |
| `web_services.py` | Explicit per-identity DNS suffix choices, library resolver/cache, isolated HTML gateways |
| `nomad_browser.py` | Bounded native requests, link lifecycle, isolated bookmarks/downloads |
| `ui/browser-ui.js` | Browser navigation, request polling, node discovery and forms |
| `ui/micron.js` | Micron parsing and safe DOM rendering |
| `auto_lora.py` | Nearby USB radio profiles, main-thread tuning, reception checks and restoration |
| `network.py` | Reticulum lifecycle, interface statistics, bounded announces |
| `messaging.py` | LXMF routers, callbacks, per-identity SQLite history |
| `appearance.py` | Validate and encode the LXMF icon-name/RGB wire format |
| `ui/app.js` | Startup, navigation, identity selection, single polling loop |
| `ui/core.js` | Shared UI state, request and text-escaping helpers |
| `ui/identity-ui.js` | Identity selector, editor, explicit private-key download |
| `ui/messaging-ui.js` | Conversations, composition, message/status rendering |
| `ui/network-ui.js` | Live connection status and announce views |
| `ui/settings.js` | Connection drafts and media settings |
| `ui/icons.js` | Local icon catalog, safe SVG rendering, icon picker |
| `ui/shell.js` | Welcome and announce views |
| `ui/about.html` | Project information, upstream links, credits, licenses |

## Build and formatting

Use Node.js and install the pinned development dependencies with `npm ci`. Run `npm run build` after editing JavaScript. It produces a non-minified `ui/dist/client.js` with a source map. Edit the source modules, not the generated bundle. The committed bundle allows the preview to run without requiring Node.js at launch.

The single browser asset also avoids ES-module fetching problems in the desktop preview browser. Source modules still use ordinary imports and explicit initialization; features do not wrap or replace one another's functions.

`npm run format` formats first-party HTML/CSS/JavaScript; `npm run format:check` checks it. Vendor assets, licenses, and generated output are excluded. Use Ruff for Python: `ruff format .` and `ruff check .`. The tools are development dependencies, not requirements for running the client.

## Tests

Install the test dependencies with `python -m pip install -r requirements-dev.txt` and `npm ci`. Then run these commands from the project directory.

```text
python -m unittest discover -s tests -v
npm test
```

Install requirements-dev.txt before testing. Dependencies are normally imported from the active environment. RETICULUM_SOURCE, LXMF_SOURCE, RETDNS_SOURCE and NOMADPL_SOURCE optionally add source-checkout paths. No machine-specific paths are required.

The integration suite starts two independent temporary Reticulum/LXMF processes on available loopback ports. It verifies real delivery, appearance transfer, identity backup, persistence across restart, and API request boundaries. It never uses existing user profiles. Pure frontend tests cover text escaping and safe avatar rendering; browser smoke checks still matter for actual controls, layout, and downloads.

## Important design decisions

- Reticulum and LXMF install signal handlers: construct them on the main thread. The local HTTP server deliberately uses `HTTPServer`, not a threaded request server. Network deliveries and SQLite callbacks are threaded separately.
- SQLite is protected by a lock because delivery callbacks run off the request thread. Every query is scoped to its owning identity. Repeated delivery does not duplicate a message row.
- A nickname, display name, or avatar edit never regenerates keys. UI profile metadata contains no private keys. Raw keys reach the browser only through explicit import/export operations.
- Polling schedules the next request after the current cycle finishes. Identity switches discard stale responses. Unchanged conversation rows stay mounted to preserve focus and click targets.
- Incoming messages render as text. Icon names resolve against the bundled catalog; received colors must be fixed-size RGB values. Do not render arbitrary peer HTML or CSS.
- Outgoing payloads and attachments commit atomically before delivery. The durable outbox resumes after restart and tracks each relay separately. Only recipient proof completes delivery; relay acceptance completes that copy. Legacy messages without saved payloads remain labelled `interrupted`.
- User keys and history remain outside the source directory under the selected `--data` directory. Windows Hello protects interface access on supported Windows devices. The client stores keys and history unencrypted on disk.

## Commenting convention

Use names that explain what code does. Comments should explain why a constraint exists, a protocol boundary, a security decision, or a non-obvious lifecycle choice. Avoid comments that merely repeat the next line. Keep upstream code and notices distinct from original ciXnet code.

## Attachment modules

attachments.py validates bounded payloads, sanitizes display names, detects raster types, and translates standard LXMF fields. Messaging stores attachment BLOBs and message rows in one SQLite transaction; history includes descriptors without file bytes. The authenticated attachment endpoint uses exact owner/message/position keys and never resolves a filename as a path.

ui/attachments-ui.js handles file reads, image reduction, blob downloads, and optional raster previews. ui/camera-ui.js owns the camera dialog and stream cleanup. Original photos stay untouched; camera output and reduced files enter the same attachment draft/send flow.

NomadNet source was consulted for existing attachment field layouts, with no application implementation copied. Browser canvas and camera APIs require no new bundled library.

Restart recovery: the page renews its per-process request token after an explicitly rejected request and retries that request once. It never replays accepted requests or retries arbitrary network failures. Binary attachment downloads and identity exports use the same recovery helper. Known public contact names persist in SQLite. Identity selection shows saved message counts; histories remain separate for each cryptographic identity.

Interface definitions and validation live in interface_config.py. Network.apply_interfaces reconciles managed interfaces through the upstream attach/detach API. Unchanged interfaces are retained; failed changes restore the previous configuration. USB RNodes work on Windows/Linux; Android uses Bluetooth LE or Classic.

The native browser integration fixture uses the supplied server PageSite class and its actual main/community page files. It additionally tests relative requests, identified forms, native binary downloads, cancellation, bookmark restart persistence, and owner isolation.

The HTML frame has a separate per-identity/destination loopback hostname and a sandbox. Never serve remote HTML from the main client origin or expose private-key APIs to remote page scripts. retdns and NomadPL remain separately installable dependencies.

## Repository checks

GitHub Actions runs the Python suite and frontend checks on Windows and Linux using Python 3.12 and Node.js 22. Local fixture pages are included under tests/fixtures. Device tests and packaging are separate; CI does not publish releases.

## Interface settings

Settings manages TCP listeners and connections, backbone connections, LAN discovery, UDP, serial/KISS links, and USB RNodes. Add or edit a draft, then save Settings to attach or detach links without restarting. A failed change restores the previous interface configuration. Links and their enabled states are saved across restarts.

Fresh installations enable LAN peer discovery and a Local TCP listener on all IPv4 addresses, port 4242. Existing installations keep their saved interface list. The TCP listener accepts Reticulum connections, not access to the client UI or message history. Transport forwarding is a separate switch and requires a client restart.

Advanced link options accept Reticulum configuration fields as a JSON object. Text, finite numbers, booleans, and lists of device names are supported; nested sections and interface-type overrides are rejected. LAN discovery has its own advanced options, including device selection and group ID. USB radio frequency, modulation, power, and port must use the radio controls. Hardware links require the corresponding platform driver; editing settings does not install one.

## Updates

The receiver checks the latest stable GitHub release once every 24 hours. The last attempt is saved in the data folder, including failed offline attempts. Settings has a switch to disable automatic checks and a Check now button. Closing a version prompt dismisses that version; a later release can prompt again. Checks never download an application package automatically.

After the user chooses Download update, ciXnet verifies the asset size and GitHub SHA-256 digest. Android opens the system installer and checks the app ID and signing certificate. The user may need to allow ciXnet to install updates. Portable Windows builds stage the new bundle, close the client, replace the application folder, and restart using the same data folder. The installer keeps the old folder beside the new one with a `.previous` suffix. If that name is taken, it adds a unique identifier. A failed folder swap restores the old application. Source installations use the release page and are updated manually.

Version information comes from package.json, which both native build paths include. Keep its version aligned with Android versionName and increase Android versionCode for each release.

## API and transfer flow

`Application.post` checks pairing and identity access before dispatching to feature handlers. Keep these checks ahead of handlers when adding a route.

The native browser worker resolves names, connects to a node, then requests a page or file. Response validation runs separately and completes the same transfer job. Cancellation, response-size limits and owner-scoped links apply throughout.

History imports validate every message and attachment before starting the database transaction. Invalid archives leave existing history unchanged. Sideband conversion separates attachment decoding from database traversal.

The UI polls compact connection status every two seconds while visible. Discovery refreshes every ten seconds in Browse/Announces and every thirty seconds elsewhere. Hidden UI polling stops until visibility returns; the native receiver keeps running. Announce ages, activity feedback and pairing refreshes also stop while hidden. Interface statistics sample every thirty seconds without recent status requests, and return to two-second sampling when used. Update scheduling sleeps until the next daily check and wakes when Settings changes. History refreshes only in Contacts or message settings.

## Micron compatibility audit — 3 December 2026

Compared `ui/micron.js` and browser navigation with upstream's [Micron guide](https://github.com/markqvist/NomadNet/blob/master/nomadnet/ui/textui/Guide.py) and [parser](https://github.com/markqvist/NomadNet/blob/master/nomadnet/ui/textui/MicronParser.py). Parser probes are separate from visual device tests.

Implemented the gaps found in this comparison:

- Embedded partial pages, refresh intervals, submitted fields and targeted `p:` updates. Images and partials share a sequential request queue. Partial work pauses when hidden and is cancelled when the page closes.
- Table width, table alignment, column alignment and two-dash separators.
- Next-heading links, request-variable anchors and opening nested folds around an anchor.
- Grayscale colours, custom fold indicators and temporary heading styles.
- Image dimensions in terminal cells, percentages or native size, with short and full-word alignment values.
- Custom divider characters and inherited divider colours.

Character-art blocks retain their spacing and scale to fit. These renderer changes are local changes after 0.2.0. Compatibility tests cover parsing, anchors and partial request scheduling; phone layout and real-network partial refresh still need device testing.

## Phone pairing

The phone opens an authenticated Reticulum link to the desktop listener. Each device remembers the other’s identity. The phone checks the desktop’s permissions before dispatching API calls. See `pairing.py` for the allowed operations.

Transfers use 48 KiB chunks and a 16 MiB limit. A transfer expires after two minutes without progress. The last chunk releases its download slot. Revoking a device clears its pending transfers.

The receiver records write requests by device and request ID. A retry with the same payload returns the saved result. If a write was interrupted before the result was saved, check the conversation before retrying.

## Development credits

We used OpenAI Codex to help write, debug and test ciXnet.
