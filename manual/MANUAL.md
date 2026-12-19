---
title: "ciXnet — User Guide"
subtitle: "Messages, local networks and independent services"
lang: en
date: "18 December 2026"
---

# ciXnet

## User guide

**Messages, local networks and independent services**

ciXnet is a messaging and browsing client for Reticulum. Connect over a local network, a radio link or an Internet gateway. For delayed delivery, choose propagation servers that can hold messages until the recipient collects them.

To get started, create an identity, check your connection and send a test message. Then add mailboxes if you need delayed delivery.

## Contents

1. [Install and get started](#install-and-get-started)
2. [Windows desktop guide](#windows-desktop-guide)
3. [Day and night appearance](#day-and-night-appearance)
4. [Your identity](#your-identity)
5. [Moving to another device](#moving-to-another-device)
6. [Find a connection](#find-a-connection)
7. [USB RNode settings](#usb-rnode-settings)
8. [Contacts and conversations](#contacts-and-conversations)
9. [Files, images and photos](#files-images-and-photos)
10. [Messages when connections disappear](#messages-when-connections-disappear)
11. [Groups](#groups)
12. [Browse the network](#browse-the-network)
13. [Names, DNS and bookmarks](#names-dns-and-bookmarks)
14. [Use your phone from a computer](#use-your-phone-from-a-computer)
15. [Android background reception](#android-background-reception)
16. [Settings](#settings)
17. [Troubleshooting](#troubleshooting)
18. [Protect your messages and backups](#protect-your-messages-and-backups)
19. [Project and credits](#project-and-credits)

## Install and get started

### Android

Download **ciXnet-debug.apk** and open it on your phone. If Android asks, allow installation from the browser or file manager you used. You’ll need Android 8 or later on an ARM64 or x86-64 device.

This build uses a development signing key. Back up your profile before updating. Install the update over your existing copy. Uninstalling ciXnet can erase your messages and keys.

On Android 13 or later, allow notifications for message alerts. You can still receive messages with alerts turned off.

### Windows and Linux

On Windows, extract the entire ZIP and open **ciXnet.exe**.

On Linux, follow the [desktop setup instructions](../DESKTOP.md).

### Your first conversation

1. Create an identity, or import an identity file you already own.
2. Select that identity to enter the client.
3. Open the connection indicator and check the available interfaces.
4. Find a messaging contact in **Announces**, or obtain their LXMF messaging address directly.
5. Open the contact’s conversation and send a short test message.
6. Ask them to reply. On Android, lock your screen and ask them to send another message to check your notifications.

If you’re trying ciXnet at home, connect both devices to the same Wi-Fi network. Some guest networks keep devices apart. If you’re using a radio, start close together and check that the radio settings match.

![Contacts lists conversations by recent activity.](images/01-conversations.png)

*Figure 1. Contacts and conversations share one tab. The most recent activity appears first.*

## Windows desktop guide

The Windows app runs from its extracted folder. Use it with its own identities, or pair it with your phone to access the phone’s conversations.

### Open the portable application

1. Download the Windows package and extract the whole folder.
2. Keep all the extracted files together in the same folder.
3. Open **ciXnet.exe**.
4. Windows needs the [Microsoft Edge WebView2 runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). If the window cannot initialise, check that runtime before changing your network settings.
5. Create or import an identity, or choose **Pair with phone** to use the phone's client instead.

ciXnet checks GitHub for updates once a day. You can turn this off or check manually in Settings. The Windows package is unsigned; Windows may show an unknown-publisher prompt.

### Keep receiving on your computer

**Minimise ciXnet to keep receiving messages.** Closing the window stops the receiver.

Messages still arrive while your identity is locked. If your computer goes to sleep, ciXnet checks your mailboxes when it reconnects.

### Connect on a local network

Open the connection indicator and **Settings** to inspect or configure LAN and TCP interfaces. A second ciXnet/Reticulum instance can occupy Windows' local discovery port. If that happens, ciXnet starts with local discovery disabled for that session and shows a warning. TCP connections still work. Your saved discovery setting does not change.

Close the conflicting instance and restart ciXnet to restore discovery. For phone pairing, use the offered LAN firewall allowance rather than disabling the firewall.

### Protect the identity interface with Windows Hello

On a supported Windows installation, identity protection uses [Windows Hello](https://learn.microsoft.com/en-us/windows/security/identity-protection/hello-for-business/) through [Yubico python-fido2](https://github.com/Yubico/python-fido2). The prompt can use fingerprint, face or PIN according to your device and Windows configuration.

1. Back up the identity key before enabling protection.
2. Select the identity and open its protection controls in **Settings**.
3. Choose **Enable Windows Hello** and follow the Windows prompt.
4. Use **Lock identity**, or switch identities, to lock the interface.
5. Unlock through Windows Hello when you next need access. Protected identities also start locked after a restart.

Keep a backup of your profile in case you lose access to Windows Hello. The app lock protects the window. Files on disk remain unencrypted.

### Send a webcam photo

Open the paperclip menu in a conversation and choose **Take photo**. If a webcam is available, capture a photo, then choose **Retake** or **Use photo**. Using the photo adds it to your draft; review it, optionally reduce its size, and send when ready. Closing capture releases the camera. File/image selection remains available if webcam capture is unavailable.

### Find your saved data

By default, Windows stores the client data in:

```text
%LOCALAPPDATA%\ciXnet
```

Paste that path into File Explorer's address bar to locate the folder. Your messages and keys are stored here, separate from the application files. The development browser preview uses its own selected data folder and is not automatically imported into the desktop package.

Only one desktop instance can use a particular data folder at a time. If you launch with `--data PATH`, ciXnet uses that folder’s identities and history.

For troubleshooting, **receiver.log** lives in the data folder, with rotation at 2 MiB and two backups. Logs may contain identifying information: review and redact them before sharing. Embedded-browser state lives in the **webview** subfolder. Never post the whole private data folder as a bug report.

### Update and back up

1. Export important identity keys to a private backup location.
2. Quit ciXnet before replacing application files or copying its private data folder.
3. Extract the complete new package; keep its supporting files together.
4. Start the updated application and confirm the expected identities and history are present.

An identity export backs up the key only. Use **Manage identity → Back up profile** to include LXMF conversations, attachments, bookmarks and preferences. Group history is not included in that archive. To preserve all local data, copy the complete data folder while ciXnet is closed. Keep these backups private.

## Day and night appearance

Open **Settings → Appearance** and choose **Day**, **Night** or **Follow device**. The change applies immediately, without saving or restarting the network. Day uses the white backgrounds, charcoal text and forest green of ciXnet Search. The choice is remembered in this browser or app on this device.

## Your identity

Your identity contains the keys that identify you on the network. Its nickname, public name and symbol make it easier to recognise.

### Nickname, display name and symbol

Use identity management to change your local nickname, public display name and symbol. A local nickname helps you distinguish identities on this device. The public display name is shared in messaging announces. Changing those details preserves the identity’s keys and messaging address.

You can keep multiple identities. Select the intended identity before messaging or browsing: conversation history and bookmarks belong to that identity. DNS authority assignments are shared by identities on the same client.

### Export and import

Export saves a raw **.identity** file. Treat that file as a private key: someone who obtains it can impersonate that identity. Keep it somewhere private and backed up.

Importing an identity restores your key. To move conversations, bookmarks and settings as well, choose **Manage identity → Back up profile**.

Keep identity files private. Identity and message storage is unencrypted; protect the device and exported backups.

## Moving to another device

To move just your identity and chats, open **Manage identity** and export your key and conversation archive. Keep both files private. On the new device, import the key, select that identity and choose **Import conversations**. ciXnet merges the chats, attachments and blocked contacts with your existing history.

You can also import a MeshChatX v2 JSON export after importing the matching identity.

### Converting another client's database

Close Sideband or MeshChat on your computer and follow the [conversion instructions](../MIGRATION.md). Import the resulting JSON file under **Manage identity**. Keep the original data until you’ve checked your chats.

### Full profile backup

Choose **Manage identity → Back up profile** to save the key, conversations, bookmarks and preferences together. On the new installation, choose **Restore backup** on the first screen. Shared DNS and connection settings are restored only if selected; restart the app afterward if restoring those settings. The file is unencrypted. See [the migration guide](../MIGRATION.md) for contents and limits.

## Find a connection

Open the connection indicator to see your interfaces and gateway status. A connected peer may only give you a route to that device.

| Connection | What it gives you |
| --- | --- |
| Nearby peer | A connection to another Reticulum participant; it may only reach that participant. |
| Relay or transport server | A route that may connect you to other participants and services. |
| Internet fallback gateway | A Reticulum TCP connection over available Internet access. |
| LXMF propagation server | A mailbox for later message collection; configure these separately. |

### Local discovery

Reticulum’s AutoInterface uses IPv6 for local discovery. Devices need a compatible local network and working multicast. Guest Wi-Fi, device isolation, firewall rules and disabled IPv6 can prevent discovery even when ordinary web browsing works.

If discovery fails, a configured TCP interface can provide an explicit connection. In **Settings**, enter the reachable server’s address and TCP port and save. Both devices still need a network path to that server.

### Automatic Internet fallback

The default target is **gw.cixnet.org**, TCP port **4242**. In **Settings**, the fallback can be disabled or its target changed.

![The fallback settings show its switch, hostname and TCP port.](images/04-automatic-gateway-settings.png)

*Figure 2. Change the gateway address in Settings.*

ciXnet first looks for a relay or transport server nearby. If it can’t reach one, it tries the gateway. Each failed attempt increases the wait before the next try.

If your Wi-Fi network is local only, ciXnet can use mobile data for the gateway while staying connected to nearby devices. Your usual data charges apply.

**Public gateway:** `gw.cixnet.org:4242` is available. Fresh installs include the propagation node and `.cix` DNS authority. These settings can be changed or removed.

### Announces

Announces let you discover contacts and services. Open a messaging announce to start a conversation, or a DNS announce to assign its server a suffix.

Identities announce at receiver startup and every **45 minutes** by default. The interval is configurable. Recent announce ages use seconds for the first five minutes. A device may have disconnected since its last announce.

## USB RNode settings

Settings → **Add USB RNode** connects a serial RNode on Windows or Linux. Save the radio draft, then save Settings. The connection dialog shows its online state and reported frequency/spreading factor. Enable **Receive only** to listen without sending.

The **Use** button in the station table copies the selected radio profile into the RNode editor. Port, hardware band and TX power remain your choices. The app remembers the configuration across restarts; it does not write the device’s permanent configuration. On Android, choose Bluetooth LE or Classic in the same editor, scan for the radio and grant Bluetooth access. Android USB is not included yet.

### Automatic LoRa mode

With a configured USB or Android Bluetooth RNode connected, open **Settings → Saved stations and radio
profiles → Automatic LoRa mode**. The client uses the entered position, or asks
for a location fix if both fields are empty, then tries nearby compatible radio
profiles without another settings save. Use **Use my location** after travelling.

The status shows the station profile being tried and its frequency, bandwidth,
spreading factor and coding rate. **Traffic heard** appears only after a validated
announce arrives through that radio. Scanning listens for a minute per profile;
after an unsuccessful scan it keeps the closest profile and retries in five
minutes. Active links delay tuning. **Stop automatic mode** restores the original
settings. The mode survives restarts. See [Radio station details](../STATIONS.md#automatic-lora-mode)
for selection limits and recovery after a USB error.

## Contacts and conversations

**Contacts** combines your contacts and message threads, ordered by recent activity. Open a conversation to see its saved history and compose a reply.

![A conversation with incoming and outgoing messages.](images/02-conversation.png)

*Figure 3. The composer contains the attachment menu and send arrow. Demonstration messages illustrate the layout.*

Identity disclosure in Browse is remembered for the whole destination node, separately for each local identity. Pages and form submissions on that node use the saved choice; other nodes remain separate.

### Search old messages

Open a conversation's three-dot menu and choose **Search** to find text in that
conversation. Matching text is highlighted; use the arrows to move between
messages. Enter moves to an older match, Shift+Enter to a newer match, and Escape
closes search. Unsent text is saved separately for each identity, contact and group
room and is restored after restarting ciXnet. Text drafts are included in profile
backups.

Use the conversation search to look for a contact or words from saved messages. Search includes stored history beyond the messages currently loaded on screen. Open a result to navigate to the matching message.

### Understand delivery

The symbol beside an outgoing message shows its delivery state. On Windows, hover over it for its label.

| Symbol | Meaning |
| --- | --- |
| ◷ | Queued: saved locally, waiting for a route or retry. |
| ↑ | Sending: a transfer is in progress. |
| ✓ | Stored on relays: a mailbox accepted a copy; the recipient may not have it yet. |
| ✓✓ | Received by the recipient’s client. |
| ⊘ | Retries stopped. |
| ! | Delivery failed or an older interrupted send needs attention; check its label. |

A delivery receipt tells you the message reached the other device.

### Block a contact

Click or tap the contact’s name or symbol in the conversation header to open its identity/announce details. Choose **Block** there. The same place offers **Unblock**.

Blocking someone stops alerts and cancels pending retries for that contact. Your chat history stays on this device. The block applies to the identity you’re using.

### Reply to a message

Open ⋯ beside a message and select **Reply**, then write your response. The quote appears above the composer; use × to cancel it. Received replies show their quote above the message. Quotes are included in conversation exports and profile backups.

### Forward, pin and react

- **Forward:** open ⋯ beside a message and choose **Forward**. Select a saved contact or enter an LXMF messaging address, then confirm. Text and attachments are sent as a new message.
- **Pin:** use ☆ in the conversation header. Pinned conversations stay above the recent list; use ★ to unpin. Pins are saved per identity and included in backups.
- **React:** open ⋯ and choose **React**, then select an emoji. Choose another emoji to replace your reaction, or **Remove reaction** to clear it. Reactions appear beneath the original message.

### Deleting messages and chats

Open the conversation’s ⋯ menu and choose **Delete chat**. For one message, use its ⋯ menu and choose **Delete**. Confirm to remove the local history and attachments and stop pending sends. Other people keep their copies. The message menu also offers **Copy**, **Reply**, **Forward**, and **React**.

### Chat menu and notifications

The ⋯ menu in the chat header contains **Info**, **Mute**, **Chat color**, and **Delete chat**. Mute lasts 1, 6 or 24 hours, until the next 8 am in your local time, or indefinitely. Choose **Notifications on** to unmute early. Muted chats still receive messages and show unread counts.

Choose one of twelve soft chat colors to highlight the conversation in Contacts and tint its message background. **Default** removes the tint. These choices are saved separately for each identity.

![Chat color choices](images/chat-colors.png)

When you scroll up, the **↓** button returns to the newest unread message, or the latest message if everything is read. Its number shows how many incoming messages remain unread. Reaching the bottom of the visible chat marks received messages read locally. This does not send a read receipt to the other person.

The message ⋯ menu includes **Info**, **Copy**, **Reply**, **Forward**, **Delete**, and **React**. Info shows the message ID, status, time and attachment count. Route details show the path currently known to Reticulum: hop count, interface and next hop. They describe the current route, which can change after a message was sent.

## Files, images and photos

Use the **paperclip** inside the composer to choose a file, an image or **Take photo**. Review the draft before sending; taking a photo does not send it automatically.

### Reduce an image before sending

You can keep the original or reduce its longest edge to **640**, **1280** or **1920 pixels**. The preview reports the resulting size. Reduction creates a separate attachment and leaves your original untouched. Images are not enlarged, and the original is retained if conversion would make it larger.

Choose a smaller image for a slow link. A radio path can be much slower than the local Wi-Fi or Internet connection you normally use. Animated images become a still image when reduced.

### Attachment limits

You can attach up to **eight files totalling 8 MiB** per message. ciXnet saves them with your chat and shows previews for PNG, JPEG, GIF and WebP images.

Turn off image previews to hide pictures in chats. They’ll still be saved with the message.

Text drafts stay with their conversation or group room while ciXnet is open. Locking or switching identities clears these drafts.

### Voice messages

Tap the paperclip and choose **Voice message**. Tap **Record** and allow microphone access. Tap **Stop** when you’re done. Recording stops after 60 seconds or when you switch apps. Listen to the recording, choose **Attach recording**, then tap the send arrow.

Tap **Load voice message** when you’re ready to download and play a recording. On a slow radio link, this can take a while. Playing another recording pauses the first one.

Voice notes use the standard LXMF audio field, with one recording per message. They are included in message archives and full profile backups. Browser recording requires microphone access and an Opus-capable browser; Chromium uses its audio encoder to convert recordings into Ogg/Opus.

## Messages when connections disappear

Propagation servers act like mailboxes. A sender leaves a copy, and the recipient collects it later. A mailbox can be useful even if it is isolated and people only encounter it while passing through an area.

### Choose your mailboxes

In **Settings → Messages**, open **Manage relay mailboxes**. Choose up to **eight** servers from the list or paste their addresses, one per line.

The default delivery mode attempts direct delivery and a copy to every reachable configured mailbox. Direct-only and relays-only modes are also available.

### Why send more than one copy?

Different mailboxes may serve disconnected networks. The recipient might reach only one of them. Acceptance by one mailbox therefore does not cancel the remaining copies.

ciXnet keeps trying until every mailbox has a copy or the recipient’s device confirms delivery. Copies already stored on other servers stay there until collected or removed.

### Collect incoming messages

Mailbox checks run every **five minutes** by default, with a configurable interval of **1–60 minutes** and a manual check action. An announce from a configured mailbox can trigger an earlier check if it has not been checked in the last minute. Repeated announces do not each start another check.

The receiver must remain running. An unreachable mailbox cannot be checked until a route becomes available.

### Queues and retries

Outgoing messages are saved before sending and survive receiver restarts. Retries back off from 15 seconds to 15 minutes. The queue is limited to **100 messages / 64 MiB**. Use **Stop retries** to cancel local pending work; already transmitted copies remain outside your control.

Queued messages stay on your device until sent or cancelled. Each mailbox sets its own time limit for keeping copies.

## Groups

![Joined channels and unread counts](images/groups-compact.png)

Open **Groups** to see your channels. The hub name appears below each channel. Bold names mark unread conversations. Open a channel to clear its count.

Choose **List channels** and select a hub. Choose **Join** beside a public room or **Join room** to enter a name. Once the hub confirms you’ve joined, you can send messages. Use **Refresh rooms** to update the list.

**Hub settings** contains Connect, Disconnect, Leave room and Remove from saved hubs. You can also paste a hub destination there. Connecting identifies your selected Reticulum identity to that hub.

ciXnet remembers your rooms and chat history. It reconnects to saved hubs at startup and retries dropped connections. Choose **Disconnect** to stop retries until you select **Connect** again.

Group chat needs a live connection. Group history stays on this device and is excluded from profile backups.

Use `/me waves` for an action or `/notice Maintenance at 8 pm` for a notice. **Reported members** shows the latest list from the hub. Check **Hub settings** for message limits.

### Finding public group rooms

**Fetch all rooms** contacts known hubs one at a time. Confirm the warning to start, watch the progress above the hub list, or press **Cancel fetch** to stop. A slow or unreachable hub can take up to 90 seconds before the client moves on. Recently checked hubs have a five-minute cooldown.

Completed room lists are stored on this device and survive restarts. Open **List channels** to search cached room names and descriptions, including while offline. Joined channels stay at the top. Select a hub to see its public rooms and their Join buttons. The hub view shows when its cached list was checked.

Each hub sees your identity when you fetch its room list. You choose which rooms to join.

To stop using a hub, select it through **List channels**, open **Hub settings** and press **Remove from saved hubs**. This closes its connection and stops automatic reconnection. Cached public rooms and chat history remain on the device.

## Browse the network

**Browse** opens network pages, discovered destinations and your saved bookmarks. The address bar includes navigation controls, a bookmark star and a person icon for optional identification to a site. The sidebar can be resized or collapsed.

### Saved radio stations

Open **Settings → Saved stations and radio profiles** to see radio stations the
client has learned or imported. Entries are kept across restarts. Enter latitude
and longitude, then choose **Sort by distance**, or tap **Use my location**. On Android, allow approximate or precise location when prompted. The button takes one location fix and shows its accuracy; it does not track you in the background. If permission is declined or location is unavailable, enter coordinates manually. Your
position is used by your client and is not sent to the directory website.

Each entry shows its frequency, bandwidth, spreading factor, coding rate, source
and last-heard time. Open **Radio profile** to see the configuration values.
A station can reach you through the Internet or another node, even when it’s out of radio range.

Choose **Update over Reticulum** to fetch the compiled directory from the existing ciXnet website. Its file address is already filled in. Progress and a Cancel button appear during transfer; closing the dialog also cancels it. Failed or cancelled transfers keep the saved directory and locally learned stations. You can also import a compiled JSON file. The directory is also available through HTTPS.

Our weekly directory compiler includes stations first heard more than a calendar
month ago and last heard less than 24 hours before compilation. Locally learned
stations can appear immediately. New directory imports preserve those local
records. In the LoRa settings, **Automatic LoRa mode** tries nearby profiles on
your configured radio. While enabled, it refreshes location every minute and
tries a new profile when the nearest settings change. Active transfers finish
before retuning. Android continues location refresh with the screen locked;
the browser client refreshes while its page is visible. If a fix is unavailable,
the current settings stay in use. Stop automatic mode to stop location refresh.

The client reannounces on the LoRa interface after selecting a transmitting
profile or reconnecting the radio. Repeated reconnects are limited to one
reannounce per minute. Manual radio settings remain available.

### Station table and discovery age

![Station distances and navigation links](images/station-table.png)

Settings → **Saved stations and radio profiles** shows station names, distance, frequency, bandwidth, spreading factor, coding rate and last-heard date. Use your location or enter coordinates to sort by distance. **Map** opens Google Maps; **Navigate** asks the phone’s navigation app to open the coordinates. Directory updates are under **Update station directory**.

Browse remembers discovered services across restarts, bounded to 10,000 destinations. The background fades in five stages: under 15 minutes, under one hour, under six hours, under 24 hours and older. The protocol colour remains the same. Last-heard time is retained; a saved service is not proof that it is currently reachable.

Tap outside a popup to close it. Edited identity/settings forms offer **Save**, **Discard** or **Keep editing**. Invalid or failed saves leave the editor open.

### Standard NomadNet pages

Select a discovered NomadNet node or enter its destination address and path, for example:

```text
node_destination_hash:/page/index.mu
```

Replace the placeholder with the node’s address. NomadNet pages use Micron for text, links and forms.

### NomadPL pages

NomadPL provides the separate HTML experience, including CSS, images, forms and JavaScript. For a configured DNS name, use an explicit address such as:

```text
nomadpl://home.cix/
```

NomadPL pages run separately from the client interface. Images, scripts and other resources hosted on the public web still need Internet access. JavaScript and AJAX are currently enabled.

### View source and open externally

**View source** shows the copy saved when you opened the page. If it has expired, reload the page first.

Select the arrow beside the address bar to open a NomadNet or NomadPL page in your usual browser. Bookmark it there and keep ciXnet running. You can minimise the ciXnet window.

If a bookmark asks you to unlock an identity, unlock it in ciXnet and reload the page. See [browser bookmarks](../BROWSER_BRIDGE.md) for troubleshooting.

## Names, DNS and bookmarks

DNS lets you open a site by name. The part after the last dot tells ciXnet which server to ask for its address.

### Assign a suffix

1. Open **Browse → DNS**, or the assignment action on an appropriate DNS announce.
2. Select the intended authority, or paste its destination address.
3. Assign a suffix such as **.cix** and save it explicitly.
4. Open a name that authority actually serves, such as **home.cix**.

Here, `home.cix` asks the authority assigned to `.cix` for `home`. A different device can assign the same suffix to a different authority. When sharing a name, also share which DNS server to use.

All identities on this device share the same DNS settings. ciXnet remembers answers until they expire.

### Save a bookmark

Open the desired page and use the **star inside the address bar**. Bookmarks keep the name you used, such as `nomadpl://home.cix/`. Opening one looks up the name again unless a saved DNS answer is still valid.

Bookmarks persist for the selected identity. If the star is unavailable, check whether the client can verify the current page location. Some pages prevent the address bar from tracking navigation. When that happens, bookmarking and source view are disabled.

## Use your phone from a computer

Pairing lets the desktop use your phone’s full client, including existing conversations, older messages and attachments.

![The phone pairing screen lets you scan a desktop invitation and choose identities.](images/03-phone-pairing.png)

*Figure 4. Review the requesting computer and selected identities before approving access. No live invitation is shown here.*

### Pair the devices

1. On the computer, choose **Pair with phone** from the identity screen or **Settings → Phone pairing**.
2. Select the computer’s reachable local IPv4 address and create an invitation.
3. If needed, use the offered LAN firewall allowance. Windows may request administrator approval.
4. On the phone, open **Phone pairing**, select **On the phone**, and scan the computer’s QR code.
5. Review the requesting computer. Select the unlocked identities you want to share and approve access.
6. On the computer, choose **Open phone client**.

The invitation expires after **five minutes** and can be used only once. Pairing uses encrypted, authenticated Reticulum Links. Devices need a working route between them; sharing a Wi-Fi name does not guarantee that guest-network isolation permits the connection.

### What stays on the phone?

The phone keeps receiving messages and stores the history. Its messaging private keys stay on the phone. Browsing, bookmarks, DNS and ordinary settings are available through the paired interface.

Create/import/export identities and change identity protection on the phone. Unlocking a protected identity also belongs on the phone. The desktop shows **Using phone** while connected.

Choose **Disconnect** to return to the computer’s local client. Revoke the computer on the phone to remove persistent access. Revocation stops further access; it cannot retract content someone already saw or captured.

## Android background reception

The receiver runs separately from the interface. Its persistent notification says **Receiver running · waiting for messages**. This service status should not create a launcher dot. Actual message alerts use a separate notification channel. Its notification includes a **Stop** action; opening ciXnet starts it again.

Message notifications omit message bodies and attachment names. Android’s notification and lock-screen settings determine whether and where an alert is shown. For vibration, open Android’s app notification settings for ciXnet, then **Incoming messages**, and enable vibration. Existing installations retain their previous channel settings after an update. Silent mode and Do Not Disturb still apply.

### Check your own phone

1. Exchange a message in each direction while both clients are open.
2. Lock the phone and ask the other client to send another message.
3. Confirm the alert appears and the message is present after unlocking.
4. Close and reopen the interface, then check that history remains.
5. Disconnect and reconnect Wi-Fi; confirm pending work resumes when a route returns.
6. Leave the phone idle for a longer period and review battery use.

If messages arrive late while the screen is off, check your phone’s battery settings for ciXnet.

After restarting your phone or force-stopping ciXnet, open the app to start receiving messages again.

## Settings

- **General:** appearance, identity management, phone pairing, graphics and updates.
- **Connections:** local discovery, automatic gateway and saved network connections. Expand Advanced network settings for manual links, transport forwarding and Reticulum fields.
- **LoRa:** USB and Bluetooth RNodes, nearby stations and automatic local radio settings.
- **Messages:** delivery preferences and announce timing. Expand Manage relay mailboxes to add or change relay addresses.
- **Privacy:** identity locking and device authentication.

Switch between sections to edit several settings at once. **Save settings** applies all your changes. Appearance changes take effect immediately.

### Memory and cache information

Open a conversation’s **… → Info**, then expand **Memory and caches**. This shows
retained discovery entries, site connections, active bridge requests, native links,
browser jobs, saved source and image bytes, and receiver resident memory where
available. Figures are sampled when you expand this section. Receiver memory excludes
the separate Android interface and WebView processes.

Client discovery entries expire after 48 hours without a fresh announce. Unknown
announces expire after five minutes. Saved bookmarks remain available.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No local announces | Check both receivers are running, local IPv6/multicast, firewall rules and Wi-Fi device isolation. Try a known reachable TCP interface. |
| Peers appear, but a service cannot be reached | A peer is not necessarily a transport server. Inspect the route and the service’s actual destination. |
| Default gateway fails | Check Internet access, the hostname `gw.cixnet.org`, TCP port `4242`, and the gateway’s availability. |
| Message remains queued | Check the recipient address, known identity and available route. For delayed delivery, configure reachable propagation mailboxes. |
| Message says stored on relays | A mailbox has a copy. The recipient may still need to collect it. |
| No locked-screen alert | Check Android notification permission and lock-screen settings, receiver notification and manufacturer battery controls. |
| Messages seem missing | Check which identity you’re using. If you imported just the key, restore your conversation archive as well. |
| A `.cix` name fails | Check the assigned DNS authority and suffix, its reachability and whether it serves that record. |
| Bookmark seems missing | Check the selected identity. DNS assignments are shared; bookmarks are identity-specific. |
| External browser page stops working | Keep the ciXnet receiver running, then reload the bookmark. If it asks for an unlock, unlock that identity in ciXnet. |
| Pairing fails | Create a fresh invitation, check its expiry, the selected LAN address, firewall and device isolation; approve on the phone. |
| Source is unavailable | Its captured response may have expired or navigation may be unsynchronised. Source view intentionally avoids refetching. |

For a useful bug report, include your platform, app build, the action taken, expected result and actual result. Use demonstration data where possible. Remove private keys, pairing codes, API credentials and private message content before sharing diagnostics.

## Protect your messages and backups

Lock your device and keep your backups somewhere private. Anyone with a copy of your identity key can use your identity.

ciXnet stores messages and keys unencrypted on your device. Windows Hello locks the app. Use disk encryption to protect the files themselves.

Pair only with a computer you trust. The browser may keep a copy of messages you view there.

## Project and credits

Original ciXnet code and artwork are provided under the [MIT license](../LICENSE). Dependencies retain their own licenses. See [Third-party notices](../THIRD_PARTY_NOTICES.md) and the in-app **About** page for attribution and full bundled license texts.
