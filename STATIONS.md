# Saved radio stations

Open Settings → Saved stations and radio profiles. The directory is client-wide,
persists in stations.sqlite, and remains usable without Internet access. Supply
latitude/longitude to sort by distance; leaving both blank sorts by last heard.
The position is not saved, uploaded to a directory operator or announced.
The API request stays within the local client (or the approved phone pairing).

The receiver registers Reticulum 1.6's InterfaceAnnounceHandler. Its upstream
signature and discovery-stamp validation runs before our learning callback.
Encrypted discovery is handled by upstream rules; we do not bypass encryption.
Only RNode entries with coordinates and complete radio settings are retained.
Public first/last heard times are stored with the profile. Local discoveries
appear immediately: the publication age filters do not apply to local learning.
The client never copies IFAC passwords, raw configurations or operator contacts
into this database. Discovery does not enable interfaces or transport mode.

Learned records and imported directory records are stored separately. Importing
a new directory replaces only that directory snapshot, preserving learned data
and all existing manual interface settings. Profiles are grouped by frequency,
bandwidth, spreading factor and coding rate. Different radio profiles on the
same transport identity remain separate. Limits: 10,000 records per source,
4 MiB compiled input, 200 rows displayed at once, rollback on invalid imports.

Records say “advertised”: hearing an announce through TCP or a radio does not
prove a direct radio neighbour. No direct reception or coverage claim is made.
The client can apply selected station profiles or try nearby profiles automatically on a configured USB RNode on Windows or Linux, or a Bluetooth RNode on Android. Choose the hardware band when adding the radio.
Use my location requests one device location fix on demand. Android asks for foreground location permission and accepts approximate or precise access. Remote web origins are denied access to this native permission flow. Location watching ends after a fix, denial/timeout, dialog close or hiding the app. Accuracy is displayed; manual entry remains available. No background-location permission or location announcement is added.

## Directory updates

- Import a version-1 JSON file using the chooser.
- “Update from ciXnet” asynchronously fetches only
  https://gw.cixnet.org/stations-v1.json. It never requests RMAP from the client.
  Redirects are refused; failed/invalid downloads leave the previous list intact.
- For Reticulum, the existing ciXnet website is preconfigured as
  `1bedd262220cb020d1f44ebaeb06524c:/file/stations-v1.json`. The address remains editable.
  Request a transfer with “Update over Reticulum”. Existing owner-scoped browser jobs carry the file and the
  validated JSON is imported after completion. Closing the dialog cancels a
  pending transfer. Review the chosen source: imports are not independently
  signed station truth. Their advertised metadata may be incorrect.

The station file is published under the existing ciXnet website at
`nomadpl://a8ceff4fb1e815d38eb37defcb962a14/downloads/stations-v1.json`.
The native NomadNet handler is active on the same website identity; a client download and import passed.
The gateway HTTPS copy is published. The HTTPS endpoint
requires TLS even if the separate information page stays plain HTTP. A failure
is visible in the dialog; there is no fallback to scraping RMAP. No automatic
client update loop or bundled third-party snapshot is enabled in this preview.

## Weekly compiler on ciXnet infrastructure

deployment/gateway/compile_stations.py accepts an operator-fetched nodes.php
snapshot and writes a compact static stations-v1.json. It parses the embedded
JSON without executing scripts. update_stations.py supplies the once-weekly
upstream fetch; the systemd service/timer are deployment templates, not enabled
jobs. Obtain redistribution agreement before publishing or scheduling them.

The compilation includes only stations with:

- First heard strictly before one calendar month prior to compilation (UTC).
- Last heard strictly less than 24 hours before compilation, never in the future.
- Valid coordinates and complete RNode frequency/bandwidth/SF/coding-rate values.

A calendar month is used, clamping the date for shorter months. Exact cutoff
times are excluded. Empty results, changed input format and failed fetches keep
the previous published file. The file carries its compilation timestamp.

For deployment, install the Python scripts with stations.py at the same relative
layout under /opt/cixnet-directory. Create the cixnet-directory service account,
serve the generated file read-only from /var/lib/cixnet-directory through the
chosen static HTTPS host, and expose a copy through the intended Reticulum
/file/ service. Do not serve private application databases. The HTML information
page and stylesheet-free design remain independent of this offline batch job.

The client shows a compact station table. Distances use the chosen local position; map and geo-navigation links open only when tapped. Update controls are collapsed by default.

## USB RNode

Open Settings → **Add USB RNode**. Choose a USB port, hardware band, frequency, bandwidth, spreading factor, coding rate and TX power. **Receive only** disables outbound radio traffic. Save the radio draft, then save Settings to connect. Existing radio interfaces can be edited, disabled or removed.

In the station table, **Use** copies that station’s four radio parameters into the first saved RNode draft, or starts a new draft. Review its USB port and hardware band before saving. Position sorting selects candidates; it does not prove reception.

Radio interfaces use Reticulum’s internal mode so unrelated Internet announcements are not rebroadcast onto the radio. These settings are stored in the client, not the RNode EEPROM. Android Bluetooth LE and Classic connections are configured in the same radio editor. Android USB remains follow-up work.

## Automatic LoRa mode

Open Settings → Radio stations → **Automatic LoRa mode**. Connect a USB RNode on Windows/Linux or a Bluetooth RNode on Android
that is already saved in Settings. The button uses the position entered in the
dialog, or requests one device location fix if the fields are empty. Use **Use my
location** to refresh that position after travelling.

The client tries up to 12 distinct compatible profiles within 250 km, nearest
first, listening for 60 seconds on each. It keeps the configured hardware band,
TX power and access settings. Scanning is receive-only. After a full scan without
reception, it uses the closest profile with the original receive-only setting
and tries again after five minutes. Active links and queued radio transmissions
delay a channel change.

The status shows the suggested station and current radio parameters. **Traffic
heard** means a validated announce arrived through that RNode on the selected
profile. It does not establish that the advertised station is a direct neighbour.

Automatic mode and its public station candidates survive a restart. The position
used to select them is not saved. **Stop automatic mode** restores the previous
radio configuration; saving manual interface settings also stops automatic mode.
A tuning error is shown in the dialog and restores the previous settings. Fix
the USB connection and press the button again to retry.

## Local profiles

`deployment/gateway/local-stations.json` holds ciXnet-maintained entries. Both
compiler commands merge these after filtering the upstream RMAP snapshot. Local
entries are deliberate operator additions and do not need a month of RMAP history.
Do not invent sightings: zero first/last-heard timestamps mean no observation.

The planned Drum Head profile uses 915 MHz, 500 kHz bandwidth, SF10, CR 4/5,
and approximate village coordinates (45.150, -61.603). Its temporary catalog ID
is not a Reticulum transport identity. Replace it with the PiWorker transport ID
and remove “planned” when the radio is installed and tested.

The published list is available at `https://gw.cixnet.org/stations-v1.json`,
through the existing website's NomadNet `/file/stations-v1.json`, and its NomadPL
`/downloads/stations-v1.json`. The same bytes are published at all three addresses.
