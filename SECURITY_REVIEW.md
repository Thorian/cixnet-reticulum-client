# Client source review

## 18 December 2026

- Profile creation now removes a newly written key if saving the profile fails. A key that already exists stays untouched.
- The gateway closes pending sockets on shutdown and closes a new socket if setup fails.

## 3 December 2026

- Split API requests into handlers by feature. The order of pairing and identity checks stayed the same.
- Python lint passes. Private API, identity protection and profile-backup checks pass. Network integration results are recorded in VALIDATION.md.

## 1 December follow-up

- Moved update-state writes inside the existing error-handling path. A failed disk write now leaves a recoverable error instead of a permanent checking state.
- Bound group-send completion to the original identity, hub, room and input. An offline browser fixture confirmed that switching rooms preserves the draft after a delayed acknowledgement.
- Separated persistent group control setup from status rendering, expanded the HTML template and removed comments that merely repeated individual DOM operations.
- Corrected outdated Windows backup instructions. Profile archives include LXMF history; group history remains outside those archives.

SQL values in the reviewed paths are parameterized; the interpolated archive table names come from fixed internal tuples. Local API origin/token checks and pairing owner permissions remain in place.

## 19 November 2026

- A completed send could erase a new draft after leaving and reopening the same conversation. Send completion now checks the original composer as well as identity and recipient.
- Closing a NomadPL session revoked requests but left its underlying transport open. Closure now releases the transport once, without blocking identity locking while a request finishes.
- The Windows build environment contained retdns 0.2.0 and NomadPL 0.2.0. Updated it to the pinned retdns 0.2.1 and NomadPL 0.3.0. Native builds now reject stale runtime dependency versions before packaging.
- First launch logged an expected missing pairing key as an error, and a damaged saved key could be overwritten. A new key is now created only when absent; damaged saved keys are preserved and reported.
- Added ignore rules for SQLite3 databases, identity-lock metadata and Android receiver credentials.
- Removed redundant callback comments and corrected outdated deployment and security notes.

## Boundaries checked

SQL values use parameters. Identity and attachment access checks bind requests to an existing owner. Export resolves a saved profile before opening a key file. Attachment names are display metadata, not filesystem paths. Private runtime data is excluded from the source export.

The local API checks Host, Origin, request framing and a mutation token. Android also requires a private bearer credential. Static files are constrained to the UI directory; directory listings are disabled. Reticulum/LXMF data and remote names are rendered as text or escaped markup.

NomadPL pages use separate loopback origins and sandboxed frames. The Android camera and location permission handlers reject remote page origins. Pairing uses authenticated Reticulum Links, owner-scoped access, revocation and deduplication of mutations. Private identity export is excluded from paired operations.

## Interoperability

Messages, images, files and appearance data use the existing LXMF fields. ciXnet receipt requests use optional custom metadata. Other clients can exchange ordinary messages without implementing ciXnet receipts; propagation storage does not count as recipient delivery. Testing with independent Sideband/NomadNet users is still needed.

## Remaining work

- Windows Hello controls access to the interface. On both platforms, ciXnet stores keys and messages unencrypted on disk.
- Physical-device battery endurance, long idle reception and third-party client behaviour need field testing.
- Linux packaging needs native verification.

## 3 December transfer and import cleanup

Page requests now use separate name-resolution, connection and response-validation methods. Link cleanup still runs when connection setup fails. History import validates messages before the merge transaction; Sideband attachment and contact conversion have separate helpers. Pairing invitation checks remain under the existing lock.
