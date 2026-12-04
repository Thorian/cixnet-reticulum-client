# ciXnet Reticulum Client

A free Reticulum client for Windows and Android, with messaging, network browsing and support for connections that come and go.

## Download 0.2.1

- **[Download for Android — APK](https://github.com/Thorian/cixnet-reticulum-client/releases/download/v0.2.1/ciXnet-debug.apk)**
- **[Download for Windows — ZIP](https://github.com/Thorian/cixnet-reticulum-client/releases/download/v0.2.1/ciXnet-windows.zip)**
- [Release notes and checksums](https://github.com/Thorian/cixnet-reticulum-client/releases/tag/v0.2.1)

Android: allow installation from your browser. Existing previews can update with this APK. Windows: extract the whole ZIP and run `ciXnet.exe`; Microsoft Edge WebView2 is required. Linux: follow the source instructions below.

## A look inside

<table>
<tr>
<td align="center"><img src="manual/images/02-conversation.png" width="260" alt="Android conversation with received messages and delivery marks"></td>
<td align="center"><img src="manual/images/03-phone-pairing.png" width="260" alt="Android phone pairing controls for approving desktop access"></td>
</tr>
<tr>
<td><strong>Messages, saved on your device.</strong><br>Send text, photos, files and voice notes. Search previous conversations and keep your history when you change connections.</td>
<td><strong>Your phone, from your computer.</strong><br>Pair a desktop with your phone to use its existing conversations over an encrypted connection.</td>
</tr>
</table>

Android screenshots use demonstration identities and messages. Layout may differ between versions.

### Use a radio when you need one

![LoRa settings in the desktop client, with a saved USB RNode and nearby-station controls](manual/images/05-lora-settings.png)

LoRa has its own Settings section. Add a USB RNode on Windows/Linux or a Bluetooth RNode on Android, then use nearby station profiles as a starting point. Automatic LoRa mode can try the candidate settings; a nearby listing alone does not confirm a working radio link.

### Browse the network

Read standard NomadNet pages or NomadPL HTML sites. Save bookmarks, assign a suffix to a DNS authority, and open either kind of page in your regular browser through the local bridge. ciXnet carries the requests over Reticulum while it is running.

[Browsing and downloads →](manual/MANUAL.md#view-source-and-open-externally)

## How messages travel

```mermaid
flowchart LR
    A[Your ciXnet client] -->|Recipient reachable| B[Recipient's LXMF client]
    A -->|Recipient unavailable| C[Propagation mailbox]
    C -->|Recipient collects later| B
    classDef client fill:#e6f2eb,stroke:#26704b,color:#173b2b
    classDef mailbox fill:#f3f5f3,stroke:#64756b,color:#263d30
    class A,B client
    class C mailbox
```

Reticulum can carry these connections over local Wi-Fi, the Internet, LoRa or other supported links. Both clients need a reachable path for a direct exchange; a mailbox holds a copy for later pickup. Delivery marks distinguish mailbox storage from receipt by the recipient's client.

You can configure several mailboxes for disconnected networks. Other people can use a different LXMF client—ordinary messages do not require ciXnet at both ends.

## What you can do

| Everyday use | Connections and continuity |
| --- | --- |
| Direct messages, message search, files, photos and Opus voice notes | Multiple propagation mailboxes and persistent sending retries |
| RRC group rooms with saved hubs, room lists and local history | USB and Android Bluetooth RNodes, nearby station profiles and automatic tuning |
| NomadNet and NomadPL browsing, bookmarks and DNS suffixes | Encrypted desktop-to-phone pairing |
| Multiple identities, editable names and symbols, contact blocking | Profile backups, identity export and conversation archives |
| Day, night and device-following appearance | History migration tools for MeshChatX, Sideband and original MeshChat |

Messaging uses standard Reticulum and LXMF protocols. NomadPL and retdns are separate services.

## Try it and tell us what happened

1. Install the client and create or import an identity. Fresh installs include a gateway connection; you can change or remove it.
2. Exchange a message, browse a page, or connect your RNode.
3. [Report a problem](https://github.com/Thorian/cixnet-reticulum-client/issues) with your app version, device and the steps that caused it. Remove private messages and keys from attachments.

Cross-client exchanges and reports from different Android devices are especially useful. You do not need a radio to try the app.

[User guide](manual/MANUAL.md) · [Identity and history migration](MIGRATION.md) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md)

## Platforms

| Platform | Current state |
| --- | --- |
| Windows | Portable desktop preview. Uses Edge WebView2 and a separate receiver process. Windows Hello can lock the identity interface. |
| Android 8+ | Testing APK for ARM64 and x86-64. Foreground receiver, message notifications, camera support and on-demand location for station sorting. |
| Linux | Source and desktop build instructions available. A packaged Linux release still needs testing. |

Minimise the Windows app to keep receiving; quitting stops its receiver. On Android, the receiver can continue after the interface closes. Force-stop stops reception until the app is reopened. Neither version starts automatically after reboot.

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

For a source checkout of a dependency, use `--reticulum-source`, `--lxmf-path`, `--retdns-source` or `--nomadpl-source`. The corresponding environment variables are documented in [DEVELOPMENT.md](DEVELOPMENT.md).

## Build and test

```text
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
npm ci
npm test
npm run build
```

Tests create temporary identities and loopback connections. They do not need your normal profile data or a public gateway. Native device checks are separate from the automated suite.

- [Windows and Linux packaging](DESKTOP.md)
- [Android build and phone checks](ANDROID.md)
- [Development guide](DEVELOPMENT.md)
- [Phone pairing](PHONE_PAIRING.md)
- [Identity and conversation migration](MIGRATION.md)
- [Compatibility roadmap](ROADMAP.md)
- [Radio station directory](STATIONS.md)
- [Contributing](CONTRIBUTING.md)

## Current limits

The client is a development preview. Android fingerprint unlocking, Android USB RNodes and automatic start after reboot are not implemented. Long idle periods and battery use still need more phone testing.

The public gateway is available at `gw.cixnet.org:4242`. Fresh installs include its propagation mailbox and the ciXnet DNS authority under `.cix`. You can change or remove these defaults. The compiled station list is available through HTTPS and the existing ciXnet NomadNet site. The client does not scrape RMAP; our server-side compiler is prepared for a weekly update, pending data redistribution agreement.

Custom DNS authorities must support retdns 0.3 signed-announce replies. The default `.cix` authority already supports them.

Identity keys and message storage are not encrypted by ciXnet. Windows Hello locks access through the interface, not the files. An exported `.identity` contains a private key and does not include conversation history. Keep the local client API on loopback; use phone pairing for approved remote access.

## Licenses and credits

Original ciXnet code and artwork use the [MIT license](LICENSE). Reticulum and LXMF use the Reticulum License; dependencies and bundled assets keep their own terms. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the in-app About page.

ciXnet uses OpenAI’s Codex AI assistance in development, debugging and testing. AI work doesn’t replace human oversight.
