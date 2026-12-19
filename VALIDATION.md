# Validation

## Unreleased — 18 December 2026

- The full suite passed 272 Python tests and 138 JavaScript tests on Windows.
- One paired attachment download failed on the first run. The full rerun and all 15 separate pairing checks passed, including a new check for interruption messages. The cause of the disconnect is still unknown.
- Tested Android smoke script cleanup with simulated processes. The Windows build account could read the JAR but could not resolve its parent path through Documents. Mapping the workspace to a temporary drive let Gradle use the standard compiler. All 46 tasks passed on a clean build. Phone testing is pending.

## 0.2.11 — 16 December 2026

- All 12 browser regression tests passed, including failed-request cleanup and preserving a connection used by another active page.
- Read the solar relay's diagnostics over a real LoRa link: 1.7–2.1 seconds per section from PiWorker. The Windows test client's power page completed in 2.2 seconds through its three-hop gateway route; a subsequent visible browser check took 3.0 seconds.
- The fix closes an unused connection after a failed request. It does not automatically replay form submissions.
- The packaged Windows receiver startup check passed. Android package identity, version 0.2.11/code 41, and signing verification passed.

## Persistent browser origins — 4 December 2026

- Live identified NomadPL DNS page reloaded at the exact same hostname and port after restarting the receiver, retaining its Reticulum identity.
- A previously saved native Search URL opened directly after receiver restart and rendered its page without opening Browse first.
- Twenty-four focused checks passed for saved origins, locks, origin/host validation, fixed-port conflicts, native session isolation, large downloads and bounded link caching. Forty saved origins share one listener; unused links are released while their mappings remain saved.

## 0.2.2 — 4 December 2026

- Stamp work is tracked during recipient and propagation stamp generation, including failure cleanup. History reports it separately from the delivery state and clears it after delivery. Twelve backend checks and 43 frontend checks passed.
- Visually checked mixed Braille and ASCII artwork with fixed-width Braille cells.

## 0.2.1 browser bridge — 3 December 2026

- Opened the live Search NomadPL site at its standalone hash.localhost bridge origin, followed About Search and returned home, then submitted a search and received results.
- All three external-browser regression tests passed: hostname/origin boundaries, per-identity ports, revocation, saved port reuse, invalid host rejection and a 17 MB binary download. Those automated tests use a mocked remote service; the browser walkthrough used the real Search service.
- Extended the bridge to native Micron pages and visually checked the live character-art page in a standalone browser tab. Four backend bridge tests and 46 affected frontend checks passed. Android browser launch was not retested.

## Micron compatibility — 3 December 2026

- All 84 frontend tests passed after the initial renderer changes. After fixing refreshes requested during an active partial transfer, all 45 affected renderer, browser-link and frontend checks passed, including ten new compatibility tests.
- Rebuilt the browser bundle. Tests cover partial cancellation and serialization, form fields, targeted refreshes, nested anchors, grayscale colours, table delimiters, image properties, heading styles and divider semantics.
- Android packaging and phone layout checks have not been run for these changes.

## 0.1.14 — 2 December 2026

- Settings uses a fixed frame and vertical navigation. Browser measurements confirmed identical bounds before and after switching General/LoRa. Frontend checks and UI formatting passed.
- On Xperia, Bluetooth LE configured and reconnected the real Heltec RNode. Six actual page transfers completed with all non-radio Reticulum links disabled: three NomadNet pages and three NomadPL requests, including a repeat. One route lookup initially timed out and passed on retry.
- Fetched NomadPL HTML through the phone’s browser bridge. The receiver stayed up and Bluetooth remained connected. Restored and verified the phone’s connection settings.

## Drum Head station directory — 2 December 2026

- Refreshed upstream candidates and merged the planned Drum Head profile: 149 total entries, 32,695 bytes, SHA256 `038022614a6411cb482d3461cd7e2e8f2ebda43521db20f453898ba2dce27a40`.
- Gateway HTTPS, native NomadNet and NomadPL downloads matched the published file byte-for-byte. The local client imported all 149 entries.
- Five station tests and nine related frontend tests passed, including local-overlay deduplication and validation. The planned profile has zero sighting timestamps; no reception is claimed.

## Automatic LoRa — 2 December 2026

- All 155 backend tests and 71 frontend tests passed. Python lint and formatting, and formatting of the changed frontend modules, passed.

- A CP210x USB RNode on COM3 confirmed both 915 MHz / 500 kHz / SF10 / CR 4/5 and 914.875 MHz / 125 kHz / SF8 / CR 4/5. Tests used public station coordinates as fixtures, not the user's GPS position. The original disabled, receive-only configuration was restored afterward.
- Eight controller tests cover profile selection, band filtering, restoration, repeated starts, busy links, stale/TCP announce rejection, tuning failures and restart persistence. Two frontend tests distinguish suggested profiles, validated reception and an offline radio.
- The five process integration tests passed outside the restricted execution environment after an initial NomadNet fixture timeout. No over-the-air reception from a second radio has been verified.

## Unreleased cleanup

- A follow-up check covered locked download cleanup. All 10 updater tests passed, including the simulated cleanup failure.

- All 146 backend tests and 66 frontend tests passed. Python lint, Python formatting and frontend formatting checks passed.
- An isolated browser check confirmed that a normal group send clears its draft and that a delayed send does not clear a draft after changing rooms. No public hubs were contacted.
- The updater regression test simulates a failed state-file write and confirms that a later check can succeed.

## 0.1.10

- All 145 backend tests and 66 frontend tests passed. Python lint passed. The packaged Windows receiver started with a fresh profile and reported version 0.1.10.

- Reproduced the 0.1.9 receiver startup failure on Android 15 and the Xperia. The update checker tried to open version metadata as an extracted file.
- Read version metadata through the Python resource loader instead. The repaired APK started successfully on both devices; the Xperia receiver reported ready and ran as a foreground service.
- Added a regression test that reads the version from an import archive without an extracted metadata file.
- Checked compact joined channels, unread badges and the hidden channel directory in the browser client.
- Checked NomadNet character-art scaling on a live page and at a narrow width.

## 0.1.6 — profile backup

- New-device restoration preserves the key, messaging address, history, attachments, profile appearance, bookmarks, identification choices and optional shared DNS/settings.
- Repeated restoration skips existing messages; no restored message enters the outgoing queue.
- Invalid keys and a simulated late disk failure leave no partial identity, history or bookmarks.
- The restore dialog was checked in the local client. Windows and Android packages include the feature; real-device restore feedback remains part of tester validation.

## 0.1.6 — migration adapters

- The MeshChatX migration change passed 103 Python tests and 45 frontend tests.
- Four additional database migration tests passed, including command-line conversion and refusal to overwrite an output file.
- Sideband fixtures use real packed LXMF messages and its paper-message wrapper. Tests check preserved bytes, names, identity ownership and an unchanged source database hash.
- Original MeshChat schema fixtures cover databases with and without custom destination names. Views and active WAL files are rejected.
- Fixtures are synthetic; live installation migration checks remain. The conversion tools ship with the source release.

## 0.1.5 — 29 November 2026

- All 99 Python tests and 45 frontend tests passed. Python lint and UI formatting checks passed.
- Identity export opens through Reticulum's native file loader and preserves the LXMF destination on import.
- Conversation archives preserve attachment bytes and timestamps, reject wrong owners and malformed records, skip duplicates without overwriting data, and do not populate the outgoing queue.
- The running test client exported 39 messages through Manage identity. That file restored all 39 messages into a temporary empty database.
- Android and Windows release builds use the new archive controls. Android retains the existing signing key and uses version code 19.

## 0.1.4 release checks

- All 94 Python tests and 44 frontend tests passed; UI formatting and Python lint checks passed.
- Windows: portable build completed and passed fresh-profile startup.
- Android: version code 18, with the existing application ID and signing key.
- The download implementation passed Android 13 emulator checks for public Downloads/ciXnet storage, exact file contents, completed-file publication and native HTTP downloads. These checks ran on version code 17 before the release version bump.
- A 17 MB response passed through the NomadPL download bridge. Frontend tests cover download progress, chunk acknowledgements and failed-write cancellation.

## 0.1.3 release checks

- Discovery retains 10,000 destinations, updates existing entries, and evicts the least recently heard entry at capacity.
- The automatic Internet gateway accepts normal public-network announce traffic while retaining burst control. Tests cover ordinary traffic and flood limiting. Live discovery recovered both NomadNet and NomadPL sites after this change.
- Native browsing accepts `nomadnet://` addresses with an optional page path, while rejecting credentials, query strings and unsupported paths.
- Android uses the existing signing certificate and application ID, with version code 16. The download filename remains `ciXnet-debug.apk`.
- A fresh Android emulator run was unavailable because the configured system image is missing. Previous Android device checks are listed below; they do not establish testing of this APK.

## 0.1.2 release checks

- Updated retdns to 0.3.0. The client explicitly requires signed destination announces from configured DNS authorities.
- All 41 retdns tests passed, including the real-network test. Client regression coverage rejects address-only replies without caching them.
- The gateway retains its DNS identity and records. Both registered destinations have signed announces. Existing retdns 0.2.1 clients still resolve against the upgraded server.
- A fresh client resolved relay.cix, verified and cached its signed announce, restored keys from cache without a network lookup, and opened a real link to the resolved propagation destination. The DNS self-record also returned its signed announce.
- Windows and Android builds completed. The Windows package passed fresh-profile startup, and the APK retains its existing signing certificate and application ID.
- All 87 Python tests and 39 frontend tests passed. The local DNS fixture registers genuine signed site announces for the co-hosted sites.
- The Android emulator resolved relay.cix through the public DNS server, then resolved it again after restarting without a network connection. The saved destination announce passed signature verification.
- Android X25519 public-key generation uses the bundled OpenSSL 3.5.9 and checks the RFC 7748 public-key vector at receiver startup. A production-strength DNS link succeeded where pure-Python stamp generation had timed out.
- Packaged Android crypto checks matched eight random public keys against Reticulum's original implementation. In this emulator, 1,000 public-key derivations took 0.087 seconds and a valid production-cost stamp took 0.233 seconds.

## 0.1.1 release checks

- Client runtime pins and native build checks now use Reticulum 1.6.1 and LXMF 1.3.1.
- All 86 Python tests and 39 frontend tests pass. The isolated network fixtures use valid lower-cost stamps to avoid repeating production-strength stamp work for every throwaway identity; production retains the upstream stamp costs.
- Node identity choices persist across page paths, query strings, restarts and DNS aliases, while other nodes and local identities remain separate. Legacy page choices are retained on upgrade.
- Client announces default to 45 minutes; saved custom intervals and server intervals are preserved.
- Windows startup passed with a fresh data folder. The Android package uses Reticulum’s portable stamp worker in Chaquopy.
- Gateway, propagation and DNS services are upgraded and retain their identities. Live DNS resolution and offline message upload/retrieval passed. Linux image/chat services restarted on the new versions; 36 tests and both local health probes passed.
- The fallback TCP interface now starts one reader on its supplied socket. A real fallback delivery test and live identified NomadPL page load passed.
- NomadPL 0.3.1 retries route discovery within the request deadline when the gateway connects after a page is opened.
- Windows packaging and a fresh-profile packaged startup check passed. Android uses the existing signing certificate, application ID and APK filename.
- The Android 15 emulator received messages and posted notifications without message bodies, kept receiving after the interface process closed, recovered its receiver and saved history after process termination, and delivered a queued message after reconnecting.
- 0.1.1 is published as a regular GitHub release. The 0.1.0 preview remains unchanged.

The notes below describe the original preview checks.


## Automated checks

- 80 Python tests passed, including independent receiver processes over loopback TCP, restart persistence, attachments, offline propagation, browser requests, DNS resolution, phone pairing and access revocation.
- 39 frontend tests passed, including rendering, hostile text, camera cleanup, location, service filters, LXMF links, duplicate-action handling and preservation of a new draft after a late send response.
- Ruff lint and formatting passed for 72 Python files. First-party frontend formatting and bundle compilation passed.
- The Android APK built successfully with the existing signing key. Windows packaging completed with RNS 1.6.0, LXMF 1.3.0, retdns 0.2.1 and NomadPL 0.3.0. Native builds now reject stale dependency versions. The Windows package passed a fresh-profile startup check, and the APK signature matches the existing debug certificate.
- An OSV query of the 23 packages installed in the Windows build environment returned no known advisories after updating its pip build tool. This check covers package versions, not bundled operating-system runtimes or every upstream code path.

## Live service checks

The public gateway at `gw.cixnet.org:4242` accepts clients and has five working public uplinks. HTTPS setup instructions are available at https://gw.cixnet.org/.

The propagation node stored a message while its recipient was offline and delivered it on retrieval with a valid signature. Destination: `49ec09143c134d6bb5d8b522c4cefa37`.

The retdns service announced as **ciXnet DNS** at `48a1ab73497b08453287f12630883de6`. Forward and reverse lookups passed through the gateway. A fresh client resolved `relay.cix` using its default authority. The browser preview also added `.cix` directly from the received DNS announce.

Browse filters were checked in the preview and retained their state after refresh. An LXMF URI switched Browse to the matching conversation. NomadPL page navigation displayed and cleared its loading indicator.

## Field testing still needed

Independent users running other LXMF clients should test direct and propagated messages, attachments, stamp requirements and receipt behaviour. The automated two-client tests do not establish interoperability with every release of Sideband or NomadNet.

Long idle reception, notification behaviour and battery endurance need more physical Android testing. Linux instructions are available, but its packaged GUI has not been verified. This preview is intended for public testing through GitHub.

## Voice notes — working source after 0.1.6

- 107 backend checks and all five independent-process integration checks passed. All 48 frontend tests passed; Python lint, UI formatting and frontend compilation passed. The first combined integration run timed out during interface restart; an isolated rerun passed.

- Chromium synthetic-audio recording, Ogg/Opus conversion and browser decode passed, with duration and non-silent output checked. No physical microphone was used for this test.
- Ogg page checks cover checksums, sequence numbers, end-of-stream flags and granule positions. Closing during a pending microphone permission request releases a late stream.
- Standard LXMF audio fields and history/archive audio preservation pass automated checks. MeshChatX audio is now extracted as an attachment as well as retained in source metadata.
- Android Java compilation passed with microphone access restricted to the client origin. Physical-device recording and independent-client audio exchanges remain to be checked.
- These changes are not included in the published 0.1.6 downloads.

## Day mode — working source

- All 51 frontend checks pass, including saved appearance, system changes, other-tab changes and disabled browser storage. Frontend compilation and UI formatting pass.
- Day mode was checked in the running client with existing conversations. Appearance changes do not submit settings or restart network interfaces.
- The white, charcoal and forest-green palette follows ciXnet Search. Day-specific service colours preserve protocol distinctions.

## 0.1.7-dev — station-update and audio test APK

- All 55 frontend checks pass, including cancellation during job creation, identity changes and failed station downloads. Python station tests pass.
- A native NomadNet transfer through the running client matched the 31,835-byte public file and imported 145 records. The UI reported success and retained locally learned entries.
- Android version code 21 built successfully with day mode, Ogg/Opus voice notes and the station controls. The existing APK signing certificate was verified. No Android test device was attached; physical microphone and cross-client audio checks remain.
- The published 0.1.6 release is unchanged. The updated local APK is a development build.

## Station table, discovery and RRC groups

- The full backend run passed 117 tests. The additional outgoing-confirmation test also passes; all six dedicated Groups checks pass. All 57 frontend checks pass.
- An isolated real TCP exchange against kc1awv/rrcd passed path discovery, identified HELLO/WELCOME, JOIN/JOINED, Unicode chat echo and PART/PARTED. This checks the RRC protocol; a live exchange involving the MeshChatX application remains on the roadmap.
- Browser checks covered station distances, map/geo links, Groups hub discovery, unchanged dialog dismissal, Keep editing and Discard. The station screenshot uses a manually entered Halifax sample position.
- Android packaging passed with the pure-Python cbor2 fallback staged. Physical-device navigation, group reception and popup/back behavior remain to be checked.
- Restart check retained all 1,135 saved services with their original last-heard timestamps. APK signature matches the existing debug certificate.

## USB RNode — working source

- Live Heltec LoRa32 v3/SX1262 firmware 1.86 on COM3 came online through the app.
- Three USB control round trips verified frequency, bandwidth, SF and coding rate.
- The station-table workflow changed the live interface to 914.875 MHz / 125 kHz / SF8 / 4/5 and back to 915 MHz / 500 kHz / SF10 / 4/5.
- After restarting the client, the saved COM3 interface returned online with the correct radio readback.
- Hardware tests used receive-only mode and sent no RF payloads. An over-the-air peer exchange remains to be checked.
- Validation rejects duplicate serial-port use, out-of-band profiles, unsupported bandwidths, invalid numeric values and unsafe port names. Android USB requests are rejected before starting an unsupported driver.

### Group directory and reconnection checks (29 November 2026)

- Eight group protocol/storage tests pass, including rejecting a peer-authored room list and preserving a manual disconnect across maintenance passes.
- All 57 frontend checks pass.
- The independent rrcd exchange passes HELLO/WELCOME, join, Unicode message echo and part.
- Public room directories displayed from existing connected hubs. A joined testing room returned beneath its hub after restarting the client, and hub-confirmed membership enabled sending again.
- The backend run covered 123 tests. Two loopback integration timeouts passed when the five network integration tests were rerun with local networking available (135 seconds).

### Persistent public room fetching

- Eleven group tests pass, covering cache reopen and identity isolation, sequential fetches, temporary-link cleanup, cancellation, failed-hub skipping and preserving existing links.
- All 60 frontend tests pass.
- An independent rrcd hub returned its directory over a temporary session without a saved hub or room membership; the normal join/message/part exchange still passed afterward.
- The running client displayed cached rooms after restart before hub reconnection. The fetch warning, progress and cancellation were checked in the browser.


## 0.1.12 — Android startup

- The readiness probe was tested against a real loopback server: bound but not serving, authenticated success, a stale key, redirects and a stopped listener.
- Ready files include the Android version code, so a previous installation's file cannot open the new interface prematurely. API probes run off the UI thread and retry with a bounded timeout.
- A main-frame connection failure returns to the waiting screen; image and remote-frame errors do not restart the client.


## 0.1.13 — Bluetooth RNodes

- Android native Bluetooth code compiles. Focused tests cover USB/Bluetooth profile validation, permission handoff, binary byte conversion, idle read pacing, the staged upstream driver hook, and automatic tuning/restoration on Android.
- BLE uses the RNode Nordic UART service; Classic uses the SPP service. RX buffers and scan duration are bounded. GATT writes are serialized and acknowledged before advancing.
- No Xperia was connected over USB during development. Real-phone pairing, radio reception and reconnect behavior remain to be checked on the supplied RNode.

## Offline radio and status polling — 3 December 2026

- Xperia before the fix: network status was 2,056,822 bytes for 8,193 announces, fetched every two seconds; the diagnostic request took 578 ms.
- After the fix: lightweight status was 1,237 bytes, fetched in 15 ms. The full retained discovery list remains available with slower refreshes.
- Disabled the real offline Bluetooth RNode through Settings API in 16 ms, without reconnecting it. The profile stayed disabled, the live interface disappeared and the receiver stayed running. The radio was left disabled as requested.
- Targeted checks passed: Bluetooth staging/cleanup (3), interface state (7), private API authorization (1), and discovery polling timing/preservation (1). These measurements do not establish long-term battery life or prove every source of UI latency is resolved.


## 3 December source cleanup

Split API routing into feature handlers without moving the central pairing and identity-lock checks. Cleaned obsolete About-page notes.

Passed: Python lint; formatting of the edited Python and HTML; private API (2), identity protection (4), profile backup (3), HTTP boundary/assets (1), and real identity/message exchange (1). The broader network integration run was stopped in favour of these affected checks; it is not counted as a pass. No Android rebuild was made for this review.


## 3 December transfer and import refactor

Passed: browser unit checks (8), history archives (5), database migration (4), profile backup (3), pairing (7), and native NomadNet page/form/file integration (1). A regression check verifies link teardown after connection setup fails. Python lint and formatting pass for edited modules. No APK or desktop package was rebuilt.


## 3 December idle timers

Paused UI polling, announce-age updates, activity drawing and pairing refreshes while hidden. Statistics use a 30-second idle interval with a status-request wake event. The daily update watcher uses an interruptible deadline and wakes after settings changes. Message retrieval, delivery and native Android locks were not changed.

Passed: frontend checks (30), polling checks (2), update checks (10), interface checks (7), private API checks (2), and Python lint. Built the frontend bundle; no APK rebuild.


## 5 December voice-message cleanup

Passed: seven audio checks covering Ogg framing, recorder cancellation, failed and empty recordings, duplicate loading, playback cleanup and retry; two private API checks including the local-media security policy. Rebuilt the interface bundle. Live calls are deferred; no LXST code or dependency was added.


## 5 December interface stability

Retained loaded message media across delivery/reaction updates, skipped unchanged group history, preserved list scrolling and kept separate text drafts for conversations and rooms. Identity locking clears the in-memory draft store.

Passed: 60 focused interface checks, including delivery/dialog races, draft ownership, retained audio controls, preview cleanup, group history, conversation lists and hidden polling. Rebuilt the interface bundle; native packages remain at 0.2.4.


## 5 December wording and group notices

Removed stale feature claims and repeated preview/disclaimer copy from About, the connection dialog and setup guides. Split group refresh, list rendering and room rendering into separate functions.

Group history retains original packet kinds. Recognised RMAP news, welcome-bot and automatic-away posts are presented as notices and excluded from unread counts and room activity, including existing saved events. Ordinary messages and actions still count.

Passed: 19 group-service tests and 44 interface tests. The regression check covers old packet kinds, ordinary chat/actions and restart persistence. Python lint passes; the interface bundle was rebuilt.

### Chat controls (5 December 2026)

Focused checks cover mute expiry without lost delivery, identity boundaries, persistent preferences and read positions, duplicate arrivals, old-history migration, deletion followed by new arrivals, current-route info, mute choices, color contrast, and jump-down behavior. Existing message rendering, forwarding and notification tests remain passing.
