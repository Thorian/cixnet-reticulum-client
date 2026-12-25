# ciXnet desktop

On Windows, extract the ZIP and open **ciXnet.exe**. Keep the whole folder together. You’ll need Microsoft Edge WebView2. The Windows package is unsigned.

On Linux, run **ciXnet** with GTK and WebKitGTK 4.1 installed.

ciXnet checks GitHub for updates once a day. Open **Settings** to check now or turn off automatic checks.

If you see **LAN unavailable**, another copy of Reticulum may be using the discovery port. Close it and restart ciXnet. You can still use TCP connections in the meantime.

Minimise the window to keep receiving messages. Closing ciXnet stops the receiver.

Incoming messages show a native desktop notification, including while minimized.
Muted conversations and duplicate deliveries remain silent. Message text stays
inside the client. On Linux, install `libnotify-bin` for desktop notifications.
Windows notification settings and Do Not Disturb control whether banners and sounds appear.

## Where your data lives

- Windows — `%LOCALAPPDATA%/ciXnet`
- Linux — `$XDG_DATA_HOME/cixnet`, usually `~/.local/share/cixnet`

Use **Back up profile** to move your identity and conversations to another computer. **Export identity** saves just the key.

To use a different data folder, launch ciXnet with `--data PATH`. Only one copy can use a folder at a time.

## Lock your identity

On Windows, enable Windows Hello in **Settings**. Choose **Lock identity** or switch identities to lock the current one. Protected identities start locked each time you open ciXnet. You’ll still receive messages while locked.

Make a profile backup before enabling Windows Hello in case you lose access to your credential. Keys and messages are stored unencrypted on disk.

## Troubleshooting

Look for `receiver.log` in your data folder. ciXnet keeps two older logs and starts a new one at 2 MiB. Browser preferences live in the `webview` folder. If another app takes the local port, ciXnet picks a new one. Your chats and bookmarks stay in the same folder.

## Build from source

Use Python 3.12 in an isolated environment. Install desktop-requirements.txt; it includes the pinned companion dependencies. On Linux also install python3-gi, python3-gi-cairo, gir1.2-gtk-3.0 and gir1.2-webkit2-4.1, and make the system GI bindings available to the environment. Build on each target operating system:

    python build_desktop.py --dist /path/to/output --work /path/to/build-cache

Run `python desktop.py` during development. Use `python desktop.py --smoke-test --data PATH --no-local` to start and stop the receiver with a separate data folder.

licenses/ retains discovered dependency license files, and dependency-versions.json records the build environment. SHA256SUMS.json lists built-file hashes. The ciXnet MIT license covers original code only; dependency licenses remain separate. See THIRD_PARTY_NOTICES.md and the application's About page.
