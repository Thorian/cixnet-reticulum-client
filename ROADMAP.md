# Compatibility roadmap

The goal is to let people change clients and communicate across them without losing their identity or conversation history. Standard Reticulum and LXMF remain the common transport and messaging protocols. NomadPL and retdns remain separate services.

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
- Ogg/Opus playback and 60-second voice recording are implemented in the working source. Test exchanges with independent clients and physical Android microphones next; Codec2 playback remains open.
- Show unsupported content clearly and preserve it for export. Do not silently discard unknown fields.
- Add quoted replies and reactions only after checking field conventions used by other clients.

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

## 5. Platform reliability and distribution

- Test locked-screen Android reception overnight, reconnects and battery use on real devices.
- Add Android biometric unlocking and test reboot reception behaviour before enabling it.
- Package and test Linux; continue testing Windows and Android upgrades with saved identities/history.
- Test USB/Bluetooth radio connections and station-profile selection before automatic tuning.
- Publish the compatibility matrix, migration instructions and known limits with each release.

Later: LXST calls, RRC group chat, optional onion connectivity and further service integrations.
