# ciXnet Reticulum Client

Use ciXnet to send messages, photos, files and voice notes over Reticulum. You can connect over Wi-Fi, the internet or a LoRa radio. The app is free for Windows and Android.

## Download 0.2.12 (field test)

- **[Download for Android — APK](https://github.com/Thorian/cixnet-reticulum-client/releases/download/v0.2.12/ciXnet-debug.apk)**
- **[Download for Windows — ZIP](https://github.com/Thorian/cixnet-reticulum-client/releases/download/v0.2.12/ciXnet-windows.zip)**
- [Release notes and checksums](https://github.com/Thorian/cixnet-reticulum-client/releases/tag/v0.2.12)

**Android 8 or later** — Open the APK and allow installation from your browser if prompted. To update, install it over your existing copy.

**Windows** — Extract the whole ZIP and run `ciXnet.exe`. You need Microsoft Edge WebView2.

**Linux** — Follow the source instructions below.

[Send your first message](manual/MANUAL.md#your-first-conversation)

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

Read standard NomadNet pages or NomadPL HTML sites. Save bookmarks, assign a suffix to a DNS authority, and open either kind of page in your regular browser through the local bridge. ciXnet carries the requests over Reticulum while it is running. External-browser bookmarks keep the same address across receiver restarts.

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

You can use several mailboxes across different networks and exchange messages with people using other LXMF apps.

## What you can do

| Everyday use | Connections and continuity |
| --- | --- |
| Direct messages, replies, forwarding, search, files, photos, Opus voice notes and Codec2 playback | Multiple propagation mailboxes and persistent sending retries |
| RRC group rooms with saved hubs, room lists and local history | USB and Android Bluetooth RNodes, nearby station profiles and automatic tuning |
| NomadNet and NomadPL browsing, bookmarks and DNS suffixes | Encrypted desktop-to-phone pairing |
| Multiple identities, editable names and symbols, contact blocking | Profile backups, identity export and conversation archives |
| Chat colors, timed mute, unread counts, day and night appearance | History migration tools for MeshChatX, Sideband and original MeshChat |

Messaging uses standard Reticulum and LXMF protocols. NomadPL and retdns are separate services.

## Try it and tell us what happened

1. Install the client and create or import an identity. Fresh installs include a gateway connection; you can change or remove it.
2. Exchange a message, browse a page, or connect your RNode.
3. [Report a problem](https://github.com/Thorian/cixnet-reticulum-client/issues) with your app version, device and the steps that caused it. Remove private messages and keys from attachments.

We especially welcome reports from people using different Android phones or exchanging messages with other LXMF apps.

[User guide](manual/MANUAL.md) · [Identity and history migration](MIGRATION.md) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md)

## Platforms

| Platform | Current state |
| --- | --- |
| Windows | Extract the ZIP and run **ciXnet.exe**. You can lock the app with Windows Hello. |
| Android 8+ | Install the APK on an ARM64 or x86-64 device. |
| Linux | [Run from source](DEVELOPMENT.md#run-from-source) or [build the desktop app](DESKTOP.md). |

Minimise ciXnet on Windows to keep receiving messages. On Android, look for the **Receiver running** notification. Reopen the app after restarting your device.

## Guides

- [Windows and Linux packaging](DESKTOP.md)
- [Android build and phone checks](ANDROID.md)
- [Development guide](DEVELOPMENT.md)
- [Phone pairing](PHONE_PAIRING.md)
- [Identity and conversation migration](MIGRATION.md)
- [Compatibility roadmap](ROADMAP.md)
- [Radio station directory](STATIONS.md)
- [Contributing](CONTRIBUTING.md)

## Connection defaults

The public gateway is available at `gw.cixnet.org:4242`. Fresh installs include its propagation mailbox and the ciXnet DNS authority under `.cix`. You can change or remove these defaults. The compiled station list is available through HTTPS and the existing ciXnet NomadNet site.

## Backups

An exported `.identity` file contains your private key. To save your conversations as well, choose **Manage identity → Back up profile**. Keep these files private. ciXnet stores messages and keys unencrypted on your device.

## Licenses and credits

Original ciXnet code and artwork use the [MIT license](LICENSE). Reticulum and LXMF use the Reticulum License; dependencies and bundled assets keep their own terms. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the in-app About page.
