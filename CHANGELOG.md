# Changelog

## 0.2.13 — 25 December 2026

- Add a little Santa hat to the ciXnet title for Christmas.
- Show the Contacts unread badge while using Browse, Groups or Announces.
- Add native incoming-message notifications on Windows and Linux. Muted chats and duplicate deliveries stay silent.

## 0.2.12 — Field test

- Fixed a chat search bug where pressing Enter twice loaded two results at once.
- Paired devices now show resend advice only for interrupted sends and forwards.
- Windows updates preserve older backup folders and allow failed downloads to be retried.
- Fixed cleanup after a failed identity save and during gateway shutdown.
- Active file transfers between paired devices no longer time out while data is moving.

## 0.2.11 — 16 December 2026

- Close a failed NomadNet browser connection so the next page request establishes a fresh link instead of reusing a connection left stale by a remote restart.
- Preserve the connection when another page or browser tab still has an active request on it.

## 0.2.10 — 13 December 2026

- Pause site and station announcement processing after 20 minutes without interaction; resume when the client is used again.
- Open a ten-minute discovery window on Wi-Fi arrival, RNode reconnection or radio profile changes, with a 30-minute cooldown. Message reception and relay checks remain active.
- Give incoming Android messages their own sound, vibration and notification channel, separate from the background receiver status.
- Save text drafts per identity, contact and group room across restarts, and include them in profile backups.
- Add date separators and search within an individual conversation, with highlighted matches and navigation through older history.
- Avoid unnecessary discovery-table cleanup on each announcement, bound loaded search history, and add on-demand receiver thread diagnostics.

## 0.2.9 — 9 December 2026

- Respect Reticulum’s route-dependent link establishment and stamp timeouts for NomadNet, groups and fallback probes.
- Keep shared browser connections alive when another tab cancels a request, and evict idle connections before busy ones.
- Include the automatic gateway in TCP peer counts.
- Allow Scan now from a paired desktop.

## 0.2.8 — 9 December 2026

- Enable Reticulum network stamps for route requests and connections to stamp-enforcing peers.
- Let Android sleep without a continuous receiver CPU wake lock.
- Pause hidden WebView timers and native UI checks; reuse the existing client window.
- Schedule Android Wi-Fi discovery with adjustable scan and retry times, Always on and Scan now. Keep discovery active while local peers are present.
- Exclude cellular interfaces from LAN discovery and wait for Bluetooth input instead of polling every 80 milliseconds.
- Return from a conversation to Contacts with Android Back. Back from Contacts backgrounds the app and preserves its screen.
- Remember the selected identity, tab and conversation when Android recreates the interface.

## 0.2.7 — 7 December 2026

- Refresh discovery using bounded change sets instead of resending the whole directory.
- Show cache sizes, browser connections and receiver memory in Chat info.
- Expire client discovery entries after 48 hours without a fresh announce.

- Release discarded chat media and Micron artwork observers; cap saved HTML source at 2 MiB per site connection.

- Speed up Browse sorting on large discovery lists and reuse sorted snapshots between polls.

- Show activity feedback on external NomadNet and NomadPL browser pages during navigation and requests.

## 0.2.6 — 5 December 2026

- Play received Codec2 voice messages in all nine LXMF modes using a bundled offline decoder.

- Fix RRC handshake ordering, report the installed client version and support `/me` and `/notice`.
- Show reported room members and hub capabilities; apply advertised hub limits.
- Display structured RRC payloads as data and handle handshake refusals immediately.
- Refresh location every minute in Automatic LoRa mode and retune after active transfers finish.
- Keep Android location refresh in the receiver while the screen is locked.
- Reannounce identities on LoRa after selecting a transmitting profile or reconnecting the radio, with a one-minute cooldown.

## 0.2.5 — 5 December 2026

- Add chat and message info, including the current route, hop count and interface.
- Mute a contact for 1, 6 or 24 hours, until 8 am, or indefinitely. Muted chats keep receiving messages.
- Choose from twelve saved chat colors, with matching highlights in Contacts.
- Delete individual messages or whole conversations, including their local attachments and pending sends.
- Show unread counts and a jump-down button, with read positions saved across restarts.
- Send with Enter and insert a new line with Shift+Enter.
- Tighten contact rows, headers and the composer; use useful dates for older conversations.
- Keep action menus inside the message pane and add a back arrow from contact details to the chat.
- Preserve session drafts, loaded media, playback and scrolling during refreshes.
- Exclude automatic group notices from unread counts and room activity.
- Update the manual and About page.

## 0.2.4 — 5 December 2026

- Show voice-message loading and playback errors; pause the previous voice message when another starts.
- Reject failed or empty microphone recordings before attaching them.
- Allow local audio previews through the client security policy.

- Remove the extra border above Micron character separators.
- Keep late forwarding and reaction responses from changing a newer dialog.
- Discard malformed message fields and unrelated content in reaction events.
- Remove idle bridge bookkeeping and unused interface styles.
- Check imported conversation pins within the database transaction.

## 0.2.3 — 4 December 2026

- Keep external-browser bookmarks working across restarts with one saved bridge port.
- Use stable `address.identity.localhost` origins for identified pages and restore saved sites on receiver startup.
- Show an unlock page for locked identities and allow independent native browser requests.

- Forward saved text and attachments from the message menu.
- Pin conversations per identity; pins survive restarts and backups.
- Send and receive standard LXMF reactions beneath their original message.
- Keep message actions together in a compact ⋯ menu.
- Reply to individual messages with a saved quote using standard LXMF fields.
- Add a Show rooms button to group conversations on narrow screens. Selecting a room returns to the conversation; opening the list preserves unread messages.

## 0.2.2 — 4 December 2026

- Show stamp generation and transfer progress on outgoing messages.
- Keep Braille artwork aligned with surrounding character-art borders.

## 0.2.1 — 3 December 2026

- Open NomadNet pages in an external browser using the same Micron renderer as the client.
- Support Micron partial pages and targeted refresh, table layout, grayscale colours, custom fold indicators and image sizing.
- Fix heading style leakage, nested anchors, next-heading links and divider colours.
- Preserve character-art spacing and coloured ASCII backgrounds.

## 0.2.0 — 3 December 2026

- Disable or remove a Bluetooth RNode even when the radio is disconnected. Removed radios no longer reconnect after a pending retry delay.
- Use lightweight connection updates and refresh full discovery data less often. Load message history only where it is visible.
- Stop hidden UI timers and slow unused interface statistics. Schedule update checks without waking every minute.
- Sort joined group rooms by latest chat activity; reading a room clears its badge without moving it down the list.
- Split API routing, page transfers, archive validation and pairing handshakes into focused functions.
- Update radio, migration, Android and contributor documentation.

## 0.1.14 — 2 December 2026

- Redesign Settings with a left sidebar, clear sections and a dedicated LoRa page.
- Keep the Settings window steady when switching sections and remember each section’s scroll position.
- Group everyday controls together and keep technical network and relay configuration behind expandable controls.
- Update the manual and the Drum Head station profile with its working transport identity.

## 0.1.13 — 2 December 2026

- Add Bluetooth LE and Classic RNode connections on Android, with device scanning and runtime permissions.
- Let Automatic LoRa mode tune saved Bluetooth radios on Android.
- Stop reconnecting a Bluetooth radio after its interface is removed.
- Run affected feature tests once per pull request; keep the full suite available for major rebuilds.

## 0.1.12 — 2 December 2026

- Wait for the current Android receiver and its authenticated HTTP API before opening the interface after an update.
- Return to the waiting screen and retry if the local server becomes unavailable while the interface opens.

## 0.1.11 — 2 December 2026

- Fix NomadNet deep links and cross-node NomadPL search forms.
- Preserve operator-maintained radio profiles during station-directory refreshes and show unobserved profiles as “Not heard”.
- Add Automatic LoRa mode for configured USB RNodes: try nearby station profiles, show confirmed radio reception, and restore the previous settings when stopped.
- Keep failed state writes and locked temporary downloads from leaving the updater stuck.
- Protect group drafts when a send finishes after switching rooms or identities.
- Separate group control setup from polling and remove redundant comments.
- Correct the Windows backup instructions.

## 0.1.10 — 1 December 2026

- Fix Android receiver startup when the update checker reads bundled version metadata.

- Scale NomadNet character artwork to fit the page without wrapping or stretching it.

- Put joined group channels together, with compact labels and smaller hub names.
- Add persistent unread counts for channels and the Groups tab.
- Keep the channel directory behind List channels and close it on tab changes.
- Stop fetching public room lists automatically when saved hubs reconnect.

## 0.1.9 — 30 November 2026

- Add editable TCP listeners, backbone, UDP and serial/KISS links in Settings, with live interface changes and saved configuration.
- Enable a local TCP listener and LAN discovery on fresh installations.
- Retry queued messages to a recipient when another message to that recipient is confirmed delivered.
- Check GitHub daily for stable releases, with an opt-out switch and a manual check.
- Add verified update downloads, an Android installer handoff, and portable Windows replacement with rollback.

Android installation confirmation still needs testing on a phone.

## 0.1.8 — 30 November 2026

- List public RRC rooms, search their names and descriptions, and keep a local cache across restarts.
- Fetch room lists from known hubs one at a time, with progress and cancellation.
- Put saved hubs and joined rooms first; show unjoined rooms in collapsible lists beneath their hubs.
- Reconnect saved hubs on startup and after dropped links. Add a button to remove a saved hub without deleting its history.
- Display server notices and actions separately from chat; keep only the newest identical notice from each sender in a room.
- Match outgoing messages to hub echoes even when the hub replaces message IDs or trims outer whitespace. Repair earlier pending/echo duplicates.
- Group TCP clients beneath their listener and tighten connection status wording and spacing.
- Add USB RNode configuration, radio readback and receive-only mode on Windows/Linux. Station-table profiles can fill the radio settings.

## 0.1.7 — 29 November 2026

- Add RRC Groups: discover hubs, join and leave rooms, exchange text and retain per-identity history.
- Keep outgoing group messages unconfirmed until the hub echoes them.
- Replace radio-station cards with a table of distances, radio settings and navigation links.
- Retain discovered services across restarts and show announce age in five background levels.
- Close popups on outside taps, with Save, Discard and Keep editing for edited identity/settings forms.

- Preconfigure station updates from the existing ciXnet NomadNet website, with progress and cancellation.

- Add day and night appearance, with an option to follow the device theme.

- Receive and play standard LXMF Ogg/Opus voice messages.
- Record, review and attach voice notes up to 60 seconds.
- Preserve audio modes and bytes in profile backups and message imports.

## 0.1.6 — 29 November 2026

- Add full profile backup and restore, including optional shared DNS and connection preferences.

- Import MeshChatX v2 message exports with text, files, images and contact names.
- Preserve unsupported per-message source fields through ciXnet archive export/restore.
- Add read-only Sideband and original MeshChat database conversion tools.

## 0.1.5 — 29 November 2026

- Export and restore conversation archives with attachments, contact names and blocked contacts.
- Add a compatibility roadmap and identity/history migration instructions.
- Accept local Micron links missing their opening backtick, as used by some RSS pages.

## 0.1.4 — 28 November 2026

- Save Android downloads in Downloads/ciXnet, with progress reporting and long-press photo saving.
- Complete larger NomadPL downloads and support download links created by pages.
- Keep Browse pages and unfinished forms open when switching tabs.
- Fix bookmarks and page navigation under restrictive script policies.
- Remove unknown announces after five minutes, paginate discovery lists and limit image caches to reduce memory use.

## 0.1.3 — 25 November 2026

- Retain up to 10,000 discovered destinations instead of 500; repeated announces refresh an existing entry.
- Tune announce burst control for the automatic Internet gateway so normal public-network traffic can discover new pages. Radio settings and signature checks are unchanged.
- Accept `nomadnet://` links with a node hash and optional page path.

## 0.1.2 — 20 November 2026

- Update retdns to 0.3.0 and require signed destination announces in DNS replies.
- Restore verified destination keys and metadata from network lookups and saved DNS cache entries.
- Upgrade existing DNS caches in place, retaining configured authorities and suffixes.
- Speed up Android link-request stamps with native OpenSSL X25519 public-key generation, retaining Reticulum's standard difficulty and verification.

Custom DNS servers must support signed-announce replies. Older address-only authorities need upgrading. The default ciXnet authority has been upgraded.

## 0.1.1 — 19 November 2026

- Fix fallback socket startup after the Reticulum upgrade, preventing corrupted or stalled page transfers.
- Retry NomadPL route discovery if a page opens before the gateway connects.
- Update Reticulum to 1.6.1 and LXMF to 1.3.1.
- Retain messages from unknown senders until their public keys arrive and signatures can be checked.
- Remember identity disclosure across pages on the same node.
- Use a 45-minute client announce interval by default; preserve saved settings.
- Probe Windows Hello availability in the background so state polling stays responsive.

## 0.1.0-preview — 19 November 2026

Initial client preview for Windows and Android:

- Persistent LXMF conversations, search, contact blocking and identity management.
- File/image transfer, image reduction and photo capture.
- Multiple propagation mailboxes with durable retries and recipient receipts.
- Micron and NomadPL browsing, name resolution, bookmarks and browser bridge.
- Encrypted desktop-to-phone pairing with existing phone history.
- Configurable automatic gateway fallback.
- Offline radio-station learning, compiled directory imports and one-shot station location.

The public gateway, LXMF propagation mailbox and retdns service are deployed. Station-directory distribution is still pending.

Recent changes include alphabetical Browse lists with saved service filters, transport announce labels, LXMF link handling, DNS setup from announces and progress feedback for long requests.
