# ciXnet for Android

Open **ciXnet-debug.apk** on a phone running Android 8 or later. If prompted, allow installation from the app you used to open the file. The APK supports ARM64 and x86-64 devices.

To update, install the new APK over your existing copy. Back up your profile before uninstalling. Removing the app can erase your keys and messages.

## Receiving messages

Look for **Receiver running** in your notifications. You can close the window and still receive messages. Tap **Stop** in the notification to stop the receiver. Reopen ciXnet after a restart or force-stop.

On Android 13 and later, allow notifications for message alerts. If you turn them off, messages still arrive. Alerts hide the message text and attachment names.

## Saving files and photos

Downloads are saved in **Downloads/ciXnet**, visible in Android's Files app.
Long-press a displayed photo and choose **Save photo** to keep a copy there.
Saving does not change the original message or image. Android 8 and 9 ask for
storage permission the first time; allow it and retry the save.

When you download a file from a NomadPL site, the progress bar starts moving as soon as the site begins sending it.

## Bluetooth RNodes

Open **Settings → LoRa → Add RNode**. Select **Bluetooth LE** for the Heltec LoRa32 v3
or **Bluetooth Classic** for a radio with an SPP serial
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
Close any other app using the radio before you connect.

### Automatic LoRa while travelling

Automatic LoRa refreshes the phone location once a minute while enabled, including
with the screen locked. Allow location access and start the mode with ciXnet open.
The receiver uses short location requests and stops them when automatic mode stops.
If location is unavailable, it keeps the current radio settings. After Android
restarts the receiver, opening ciXnet resumes location tracking.

A different nearby radio profile starts a new scan once active transfers finish.
After selecting a transmitting profile, or reconnecting the RNode, the client
reannounces its identities on that radio. Rapid reconnects share a one-minute
cooldown.

## Local discovery

Site and station announcement processing pauses after 20 minutes without client
interaction. Opening or using the client resumes it. Saved Browse entries remain
available. Reticulum routing, message reception and mailbox checks continue.
Joining Wi-Fi or connecting an RNode opens a ten-minute announcement window.
Radio profile changes also open a window. Connection-triggered windows have a
30-minute cooldown, so repeated reconnects do not keep discovery awake.

Settings → Connections offers Automatic discovery, Always on and Scan now. Automatic scans Wi-Fi for five minutes after joining a network, then waits an hour before trying again if no local peers are found. Active peers keep multicast enabled; losing the last peer starts another scan window. Scan duration and retry interval are saved with the other settings. Wired discovery remains active.

## Phone checks

- Exchange messages in both directions; verify notifications with the screen off.
- Close the interface, reopen it, and confirm history and receiving persist.
- Disconnect/reconnect Wi-Fi; verify queued messages eventually arrive.
- Deny/grant notification permission and check reception continues either way.
- Try taking, reviewing, reducing, attaching and sending a photo.
- Open a NomadPL page in Chrome through the external-browser arrow.
- Test long idle periods with your phone's actual battery settings.

If messages arrive late while the screen is off, check the phone’s battery restrictions. See [the test notes](VALIDATION.md) for device results.

## Building and testing

Use Python 3.12, JDK 17, Android SDK 35 and Gradle 8.9. Install requirements.txt first, then supply your tool paths:

```text
python build_android.py --sdk /path/to/android-sdk --jdk /path/to/jdk-17 --gradle /path/to/gradle-8.9/bin/gradle
```

On Windows, use gradle.bat. To use a cached copy of pyserial, pass `--pyserial-wheel PATH` with the path to `pyserial-3.5-py2.py3-none-any.whl`.

Android Gradle Plugin 8.7.3 and Chaquopy 17.2.0 are pinned. The builder stages installed dependencies and their licenses, then writes ciXnet-debug.apk under cixnet-android/ beside this source folder. Use --stage-only to check inputs without compiling. Checkout overrides --reticulum, --lxmf, --retdns and --nomadpl each take a directory containing the Python package.

Keep the generated debug signing key privately when updating installed previews. Generated dependencies, build caches and keystores are excluded from the source repository.

tests/android_smoke.py uses an explicitly selected emulator and disposable data. A successful build is separate from the phone checks above.

## Receiver and permissions

The receiver runs in a separate process. During Wi-Fi discovery it holds a multicast lock. The CPU can sleep between requests. Bluetooth reads wake once a second to check the radio.

The app uses separate notification channels for receiver status and incoming messages. To change vibration, long-press a message notification and open the channel settings.

**Use my location** requests a single fix for sorting stations. Automatic LoRa uses recurring fixes while enabled. Only the local client can request location through the WebView.

Reticulum 1.6.1 generates network stamps by default. The embedded Python runtime uses Reticulum’s portable single-process stamp worker because Chaquopy cannot fork workers. Stamps are cached by Reticulum; first use of a new identity can consume more CPU than later starts.

X25519 public-key multiplication uses OpenSSL already bundled with Python. The Android adapter checks an RFC 7748 vector at startup; private-key generation, key exchange and stamp verification remain in Reticulum.

To run the packaged crypto regression, build `assembleDebugAndroidTest` with `-PtestRunner=net.cixnet.client.CryptoInstrumentation` and the same `-PbuildPython` used for the app. Install both test and app APKs, then run:

```text
adb shell am instrument -w net.cixnet.client.test/net.cixnet.client.CryptoInstrumentation
```

The test compares public keys with Reticulum's original implementation and generates and verifies a production-cost link stamp. Timing results appear in the Python logcat output.
