# Android

Install `ciXnet-debug.apk` from the release files on Android 8 or later. This debug build
contains arm64-v8a and x86_64 code. Allow installation from the app used to open
the APK. Updates use the existing signing key. Keep the app installed when updating
to retain its data; make a profile backup before uninstalling.

The native foreground receiver runs in a separate process from Android System
WebView. It receives through standard Reticulum/LXMF. Its persistent notification
includes Stop; reopening ciXnet starts it again. Android 13+ asks permission for
message alerts. Denying alerts must not disable receiving or saving messages.
Message notifications contain no message body or attachment names.

The local API requires a random app-private key on Android. There is no VPN or
cloud push dependency. The external browser bridge uses loopback `.localhost`
addresses. The app uses Chaquopy 17.2 and Python 3.12; licenses are in About.

## Saving files and photos

Downloads are saved in **Downloads/ciXnet**, visible in Android's Files app.
Long-press a displayed photo and choose **Save photo** to keep a copy there.
Saving does not change the original message or image. Android 8 and 9 ask for
storage permission the first time; allow it and retry the save.

NomadPL downloads show an indeterminate bar while the remote response is being
prepared, then byte progress while transferring and saving. The client accepts
NomadPL responses up to 64 MB and waits up to ten minutes for a response.
Incomplete saves are not published as completed downloads.

## Phone checks

- Exchange messages in both directions; verify notifications with the screen off.
- Close the interface, reopen it, and confirm history and receiving persist.
- Disconnect/reconnect Wi-Fi; verify queued messages eventually arrive.
- Deny/grant notification permission and check reception continues either way.
- Try taking, reviewing, reducing, attaching and sending a photo.
- Open a NomadPL page in Chrome through the external-browser arrow.
- Test long idle periods with your phone's actual battery settings.

The receiver uses wake and multicast locks; this costs battery. Manufacturer
battery restrictions and Doze can delay networking. Force-stop stops reception
until the app is opened again. This version does not automatically start at boot.
Android fingerprint unlocking is not implemented yet. Identity/message storage
is not encrypted by ciXnet. Downloads, photos and notifications should be checked
on each supported phone; see VALIDATION.md for recorded device tests.

## Building and testing

Use Python 3.12, JDK 17, Android SDK 35 and Gradle 8.9. Install requirements.txt first, then supply your tool paths:

```text
python build_android.py --sdk /path/to/android-sdk --jdk /path/to/jdk-17 --gradle /path/to/gradle-8.9/bin/gradle
```

On Windows, use gradle.bat. Android Gradle Plugin 8.7.3 and Chaquopy 17.2.0 are pinned. The builder stages installed dependencies and their licenses, then writes ciXnet-debug.apk under cixnet-android/ beside this source folder. Use --stage-only to check inputs without compiling. Checkout overrides --reticulum, --lxmf, --retdns and --nomadpl each take a directory containing the Python package.

Keep the generated debug signing key privately when updating installed previews. Generated dependencies, build caches and keystores are excluded from the source repository.

tests/android_smoke.py uses an explicitly selected emulator and disposable data. A successful build is separate from the phone checks above.

The background receiver uses a separate, low-priority service notification with launcher badges disabled. Its status says “Receiver running · waiting for messages”. Incoming message alerts use their own channel and may show a launcher badge.

Incoming messages now request the system-default vibration with the VIBRATE permission. Android retains settings for channels already created: on an existing installation, long-press a real message notification and open Incoming messages settings to enable vibration if desired. Silent mode, Do Not Disturb and user channel settings still apply. The new receiver-status-v2 channel disables badges for service status on upgraded installations too.

Station location: Use my location requests foreground coarse/fine location only on demand through the trusted local WebView origin. Remote NomadPL origins are refused. A one-fix location watch stops on completion, dialog close or hiding the app; no background location permission is requested. Manual coordinate entry remains available.

Reticulum 1.6.1 generates network stamps by default. The embedded Python runtime uses Reticulum’s portable single-process stamp worker because Chaquopy cannot fork workers. Stamps are cached by Reticulum; first use of a new identity can consume more CPU than later starts.

X25519 public-key multiplication uses OpenSSL already bundled with Python. The Android adapter checks an RFC 7748 vector at startup; private-key generation, key exchange and stamp verification remain in Reticulum.

To run the packaged crypto regression, build `assembleDebugAndroidTest` with `-PtestRunner=net.cixnet.client.CryptoInstrumentation` and the same `-PbuildPython` used for the app. Install both test and app APKs, then run:

```text
adb shell am instrument -w net.cixnet.client.test/net.cixnet.client.CryptoInstrumentation
```

The test compares public keys with Reticulum's original implementation and generates and verifies a production-cost link stamp. Timing results appear in the Python logcat output.


## Bluetooth RNodes

Open **Settings → Add RNode**. Select **Bluetooth LE** for the Heltec LoRa32 v3
used in our test setup, or **Bluetooth Classic** for a radio with an SPP serial
service. Tap **Scan for RNodes**, allow Bluetooth access and turn Bluetooth on
when asked. On Android 8–11, scanning needs foreground location permission.
Choose an address from the suggestions, or enter the radio's MAC address.

Select the hardware band and radio profile, save the radio draft, then save
Settings. If the radio asks for a pairing PIN, confirm it on the phone using the
PIN shown by the radio. Pairing can also be done in Android's Bluetooth settings.
The connection dialog shows the radio online only after Reticulum configures it.
Connections retry after a radio disconnect and survive closing the interface.
Disabling or removing the saved interface closes its Bluetooth connection.

**Radio stations → Automatic LoRa mode** can tune a saved Bluetooth RNode using
the current position. It keeps the configured power and receive-only choice.
USB on Android remains unsupported. Stop any other app using the same radio.

### Automatic LoRa while travelling

Automatic LoRa refreshes the phone location once a minute while enabled, including
with the screen locked. Allow location access and start the mode with ciXnet open.
The receiver uses short location requests and stops them when automatic mode stops.
If location is unavailable, it keeps the current radio settings. After Android
restarts the receiver, opening ciXnet resumes location tracking.

A different nearby radio profile starts a new scan once active transfers finish.
After selecting a transmitting profile, or reconnecting the RNode, the client
reannounces its identities on that radio. Rapid reconnects share a one-minute
cooldown. A different user heard on the same channel does not trigger retuning.
Desktop/browser location refresh runs while the client page is visible.


## Local discovery

Site and station announcement processing pauses after 20 minutes without client
interaction. Opening or using the client resumes it. Saved Browse entries remain
available. Reticulum routing, message reception and mailbox checks continue.
Joining Wi-Fi or connecting an RNode opens a ten-minute announcement window.
Radio profile changes also open a window. Connection-triggered windows have a
30-minute cooldown, so repeated reconnects do not keep discovery awake.

Settings → Connections offers Automatic discovery, Always on and Scan now. Automatic scans Wi-Fi for five minutes after joining a network, then waits an hour before trying again if no local peers are found. Active peers keep multicast enabled; losing the last peer starts another scan window. Scan duration and retry interval are saved with the other settings. Wired discovery remains active.

Bluetooth reception waits for incoming bytes, with a one-second radio-health timeout. Closing the connection wakes the reader immediately. The receiver no longer holds a continuous CPU wake lock. The foreground service remains running; background delivery and reconnection are being measured with the phone unplugged.
