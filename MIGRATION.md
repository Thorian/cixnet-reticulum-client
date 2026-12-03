# Moving identities and conversations

## Full profile backup and restore

In **Manage identity → Back up profile**, save one JSON file containing the private identity key, profile appearance, conversations and attachments, contact names and blocking, bookmarks, saved identification choices, DNS authorities and connection settings.

On another installation, choose **Restore backup** on the identity screen, select the file and restore it. There is no need to import the key separately. Restoring the same identity again merges history and bookmarks without overwriting existing entries or sending old messages. Profile names and avatar choices are restored from the backup.

**Also restore shared DNS and connection settings** is optional and off by default. Those settings affect the whole installation. When selected, they replace the saved device preferences; restart ciXnet afterward to apply the connection changes. Local interface device paths may need adjusting on another machine.

A backup covers one identity. Repeat for other identities. It is an unencrypted file containing a private key. The 16 MB/10,000-message archive limits apply; export fails instead of truncating data. Device unlock credentials, paired-device access, caches, current transfers and queued delivery jobs are not restored. Set up device unlocking and pairing again on the destination. Restored history is marked imported and is not proof of a new delivery.

All contents are validated before the live merge. A failed restore rolls back changes across the profile and message/browser/DNS databases. Keep the backup until the restored profile has been checked.

## Identity files

Open **Manage identity → Export identity** to save the standard raw 64-byte Reticulum private identity file. On the destination installation, choose **Import identity** and select that file. Local nicknames can differ; the cryptographic identity and LXMF address stay the same.

This is Reticulum's key-file format, not a ciXnet-specific wrapper. Another app must offer an import option for raw Reticulum identity files. Do not select a public address, contact QR code or an app's complete backup as the identity file. Keep the exported private key safe.

## Conversation archives

Open **Manage identity → Export conversations**. The JSON archive includes all saved sent/received messages for that identity, their timestamps, attachments, contact names used in those conversations and blocked contacts. It does not use the main screen's 1,000-message display limit.

To restore:

1. Import or select the matching identity.
2. Open **Manage identity → Import conversations** and choose the archive.
3. The result reports imported and already-present messages.

Existing messages and attachments are kept. Restored messages have `imported` status and are not sent again. Import does not generate notifications or mark a message as newly delivered. Keys, profile settings, bookmarks, DNS settings, appearance and pending delivery jobs are not in this archive. The receiver can continue running during export or restore.

Archives are unencrypted JSON. Version 1 supports up to 10,000 messages and a 16 MB archive, including base64-encoded attachments. An oversized export fails explicitly instead of silently leaving messages out. Export/import is currently a local-client operation; paired remote sessions do not expose these new endpoints.

## Other clients

Raw identity files are supported now. **Import conversations** also recognises MeshChatX's `meshchatx/messages/v2` JSON export. First import/select the same raw Reticulum identity, then choose the messages export from MeshChatX's maintenance settings. Every message must name that identity's LXMF destination as sender or recipient; mixed-identity exports are rejected.

The importer restores text, timestamps, files, images, explicit LXMF contact names and announce-derived display names. Original per-message records are retained in archive metadata, including titles, audio, reactions and other fields that ciXnet does not display yet. They survive a subsequent ciXnet export/restore. Imported Ogg/Opus voice notes can be played in the client; other audio modes are retained for export. Folders, read markers, contact icons and unrelated contact settings are not restored. The original export should be kept.

Compatibility was checked with synthetic messages passed through the upstream export bundle builder at revision `11e751af721fd989e540d7b8ab3e571dd5ff92a8`. This establishes compatibility with that versioned schema; it is not a completed live migration test from a user's MeshChatX installation. Fixture provenance is in `tests/fixtures/meshchatx-messages-v2-provenance.json`.

Older unversioned MeshChat/MeshChatX JSON lists, complete ZIP/database backups and other apps' history formats are not accepted yet. ciXnet exports its own format; it does not write MeshChatX exports.

The implementation plan and acceptance checks are in [ROADMAP.md](ROADMAP.md).

## Sideband and original MeshChat databases

The source checkout includes a read-only conversion tool. Run it in the same Python environment used to run ciXnet from source. The converter does not start Reticulum or send messages.

1. Close the source app cleanly and make a complete copy of its database. Do not copy only the main database while the app is writing to a `-wal` file. The converter refuses a nonempty adjacent WAL; it cannot detect a WAL that was left behind during an incomplete copy.
2. Export/import the source identity using the raw identity-file workflow above. Note its 32-character **identity hash**, rather than its LXMF messaging address.
3. Convert the copied database with one of these commands, replacing the paths and identity hash:

```text
python migrate_history.py --format sideband --database "sideband.db" --owner IDENTITY_HASH --output "sideband-history.json"
python migrate_history.py --format meshchat --database "database.db" --owner IDENTITY_HASH --output "meshchat-history.json"
```

4. In ciXnet, select that identity and choose **Manage identity → Import conversations**, then select the generated JSON file.

Sideband commonly stores `sideband.db` and `primary_identity` under its `app_storage` directory. Original MeshChat stores `database.db` under `storage/identities/IDENTITY_HASH/`. Android app data may require an app-provided backup/export or access through the operating system; ciXnet does not bypass Android's app storage isolation.

For Sideband, the converter reads the `lxm` table and decodes packed LXMF messages, including its paired paper-message storage form. Text, timestamps, files, images and conversation names are restored. Original packed records and extras are retained in metadata so titles, audio, telemetry and other wire fields are not lost from future ciXnet archives. They are not all displayed in the client yet. Local trust, read/unread state, settings and telemetry tables are not migrated.

For original MeshChat, the converter reads `lxmf_messages` and optional custom destination names. It preserves original message rows in metadata and uses the same attachment validation as the MeshChatX importer. Missing attachment bytes or malformed records cause an error instead of a partial conversion.

Both converters require matching sender/recipient addresses, reject mixed-identity history, never overwrite the source or an existing output file, and apply the current 10,000-message/16 MB archive limits. Source databases may be up to 256 MB; message reads are bounded. The tool supports the inspected schemas, not arbitrary database backups or ZIP files.

Schema references: [Sideband core](https://github.com/markqvist/Sideband/blob/1d7670cbd16c6beb9b8f7c157eed565bf5ac6302/sbapp/sideband/core.py) and [original MeshChat database](https://github.com/liamcottle/reticulum-meshchat/blob/a6c56ae39cc835a8c5409d8fbb58fb6b5800285f/database.py). Tests use synthetic databases and real LXMF packing/unpacking, not a user's live app data. A live migration check remains for each application.

## Archive schema

The root contains `format: "cixnet-history"`, `version: 1`, the owning Reticulum identity hash, `messages`, `names` and `blocked`. Each message contains its original message hash, peer LXMF destination, `in`/`out` direction, content, Unix timestamp, recorded status and attachments. Attachment records hold a name, base64 data and an image flag. Status in the file is historical information; restore uses `imported` locally. Optional per-message `metadata` dictionaries preserve imported source records without executing or rendering their contents.

These records are local history, not signed LXMF wire messages. Importing them does not establish signature validity or prove delivery. Unknown archive versions are rejected. A malformed archive is rejected before any rows are inserted.
