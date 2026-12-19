# Compatibility roadmap

The goal is to let people change clients and communicate across them without losing their identity or conversation history. Standard Reticulum and LXMF remain the common transport and messaging protocols. NomadPL and retdns remain separate services.

## Agreed 1.0 scope

The release focuses on messaging, browsing and reliable connections on Windows and Android.

| Area | In the current client | Still to check or finish |
| --- | --- | --- |
| Conversations | Replies, reactions, unread counts, pinned chats and forwarding | Conversation folders and exchanges with other clients |
| Audio | Ogg/Opus recording and playback, Codec2 playback | Microphone tests on phones and voice exchanges with other clients |
| Connections | Interface settings, route details and transfer progress | User-initiated ping |
| Radio | Nearby stations, directory updates over Reticulum, USB on desktop and Bluetooth on Android | Field tests with nearby peers |
| Appearance | Day, night and device themes | Check contrast on different screens |
| Groups | RRC hub discovery, rooms and message history | Live exchanges with MeshChatX |
| Reliability | Background receiver, notifications, backups and updates | Overnight reception, battery use, upgrades and profile restores on devices |

## Current work order

1. Verify upgrades and restores with existing profiles.
2. Check conversation folders and ping against the agreed release scope.
3. Test messaging, groups and audio with independent clients.
4. Test password-protected backups and recovery on a second device.

## 1. Identity and history portability — in progress

Implemented:
- Full per-identity backup/restore with optional shared preferences and rollback on failure.
- Read-only Sideband and original MeshChat database converters with synthetic schema fixtures and real LXMF wire-message tests. Live migration checks remain.
- Raw 64-byte Reticulum identity import/export. A regression check opens the exported key with Reticulum itself and checks that its LXMF destination stays unchanged.
- MeshChatX `meshchatx/messages/v2` importer tested against an upstream-generated synthetic bundle; unsupported per-message fields survive archive round-trips. A live migration check remains.
- Versioned ciXnet conversation archives: text, timestamps, files, images, contact names and blocked contacts.
- Restore into the matching identity, merge duplicates without overwriting existing messages, and never queue imported history for transmission.

Next:
- Check the Sideband, MeshChat and MeshChatX adapters against live application exports; add NomadNet history conversion and fixtures.
- Test adapters against fixtures with text, Unicode, images, files, received/sent messages and duplicates. Keep unsupported fields in the interchange format where possible.
- Test complete profile restores on real devices, including cross-platform interface adjustments.
- Add password-encrypted archives and streaming archives for histories larger than the current 16 MB limit.

Acceptance: migrate a test identity and supported history into ciXnet, retain its messaging address, and exchange messages with another client. Do not advertise another app's archive support until its actual export has passed this test.

## 2. LXMF content compatibility

- Establish a client/version matrix for Sideband, NomadNet, Columba, MeshChat and MeshChatX. Keep discontinued clients as migration and interoperability targets.
- Test text, titles, Unicode, appearance, files, images, stamps, delivery proofs and duplicate delivery in both directions.
- Ogg/Opus playback and 60-second voice recording are implemented in the working source. Test exchanges with independent clients and physical Android microphones next; Playback for all nine LXMF Codec2 modes is implemented; independent-client audio checks remain.
- Show unsupported content clearly and preserve it for export. Do not silently discard unknown fields.
- Quoted replies use standard LXMF reply fields. Reactions use LXMF reaction fields. Check both against independent clients.

Acceptance: fixtures plus real independent-client exchanges; no ciXnet extension is required to receive an ordinary message.

## 3. Disconnected delivery

- Test multiple independent propagation mailboxes, delayed pickup, reconnects and recipient receipts with other clients.
- Check incoming relay announces and stamp-cost changes against current LXMF.
- Keep server storage acknowledgement distinct from recipient receipt and human read status.

## 4. Browsing and links

- Expand Micron fixtures from real pages: forms, links, images, styling and identity requests.
- Test LXMF links from pages, relative paths, file downloads and persisted per-node identification.
- Keep the standard NomadNet browser usable without NomadPL or retdns.
- Document supported URL schemes and provide clear errors for unsupported ones.

## Station directory updates

- Publish the same compiled directory through ciXnet HTTPS and a Reticulum file destination. Clients never fetch the upstream source directory.
- Provide a configured ciXnet Reticulum update address so users do not need to find and paste one.
- Keep radio updates explicit, show progress, allow cancellation and retain the saved directory after failed or invalid transfers.
- Preserve locally learned station records when replacing the compiled directory.
- Check refresh with Internet access disabled, including interruption and restart.

Current state: the existing ciXnet website publishes the station file and its native NomadNet address is preconfigured. A live download through the client matched the 31,835-byte source and imported 145 records. Transfer progress, explicit cancellation, cancellation on dialog close and identity changes are implemented. The shared publication filter remains first heard more than one month ago and last heard within 24 hours of compilation.

## 5. Platform reliability and distribution

- Test locked-screen Android reception overnight, reconnects and battery use on real devices.
- Check that the Android receiver starts after a reboot and receives messages with the screen locked.
- Package and test Linux; continue testing Windows and Android upgrades with saved identities/history.
- USB and Android Bluetooth LoRa tuning are implemented; test reception with nearby peers and add Android USB support.
- Publish the compatibility matrix, migration instructions and known limits with each release.

Later: live calls and push-to-talk, onion connectivity and further service integrations. The calling protocol and implementation remain undecided; live calls are outside the current 1.0 requirements.

## RRC groups — initial client

Implemented: RRC v1 numeric CBOR envelopes, authenticated hub links, hub discovery, join/part, text/notice/action display, ping replies, public room listings, startup reconnection with backoff, per-identity saved hubs/rooms and bounded history. A real exchange against the independent rrcd reference hub passed.

Next: live MeshChatX-to-ciXnet exchanges, unread notifications, moderation/keyed-room UI, resource notices, and group data in profile backups. RRC rooms use live hub connections; they do not provide LXMF offline delivery.

## Deferred

Android biometric unlocking can wait until we have a suitable test device. It is outside the 1.0 release scope.
