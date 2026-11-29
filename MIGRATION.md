# Moving identities and conversations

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

Raw identity files are supported now. Conversation archive version 1 is a ciXnet interchange format; it is not a Sideband, NomadNet, Columba, MeshChat or MeshChatX backup. Their history formats need separate adapters and tests. Keep the original application's data when moving between clients.

The implementation plan and acceptance checks are in [ROADMAP.md](ROADMAP.md).

## Archive schema

The root contains `format: "cixnet-history"`, `version: 1`, the owning Reticulum identity hash, `messages`, `names` and `blocked`. Each message contains its original message hash, peer LXMF destination, `in`/`out` direction, content, Unix timestamp, recorded status and attachments. Attachment records hold a name, base64 data and an image flag. Status in the file is historical information; restore uses `imported` locally.

These records are local history, not signed LXMF wire messages. Importing them does not establish signature validity or prove delivery. Unknown archive versions are rejected. A malformed archive is rejected before any rows are inserted.
