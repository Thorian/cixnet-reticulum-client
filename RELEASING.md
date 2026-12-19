# Preparing a release

1. Run the checks in DEVELOPMENT.md from a fresh environment.
2. Update the changelog, preview version and platform test notes.
3. Build Windows on Windows. Build Android with the documented SDK/JDK/Gradle versions. Check upgrades with the existing signing key and app identifier.
4. Test message delivery in both directions, restart persistence, phone notifications and reconnecting after a network change.
5. Review the user guide, screenshots and dependency notices against the actual packages.
6. Publish source through Git. Attach packaged binaries and checksums to a GitHub release, not the source tree. Keep the Android download filename ciXnet-debug.apk during the preview.

Signing keys, profiles, runtime databases, logs, generated Android sources, build caches and development configuration do not belong in the repository. Preserve the existing Android signing key privately; regenerating it prevents normal updates to installed previews.

## Before tagging 1.0

- [ ] Resolve the 1.0 items in [the roadmap](ROADMAP.md), including conversation folders and ping.
- [ ] Run `python tests/run_checks.py --full` and check the committed UI bundle against a fresh build.
- [ ] Match the version in `package.json` and `android/app/build.gradle`. Increase the Android version code.
- [ ] Confirm the signing certificate matches the installed Android version. Test an upgrade on a phone with an existing profile.
- [ ] Test the packaged Windows update with an existing backup folder. Verify the old backup and current data survive, then test rollback.
- [ ] Check the package names against `Updates.asset_name` and Android’s update provider. Installed previews look for `ciXnet-debug.apk` and `ciXnet-windows.zip`.
- [ ] Restore a profile on another device. Compare the identity address, messages, attachments and bookmarks.
- [ ] Check overnight reception, screen-off notifications, network handover and a Bluetooth radio reconnect on a phone.
- [ ] Record device models, OS versions, interoperability results and package checksums in the release notes.

Keep earlier releases unchanged.
