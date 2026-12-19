package net.cixnet.client;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.*;
import android.util.Log;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.concurrent.atomic.AtomicBoolean;

/** Owns reception independently of the WebView and its activity lifecycle. */
public final class ReceiverService extends Service {
  // A new channel also fixes installed previews: Android retains the original
  // channel's badge setting when an existing channel is registered again.
  private static final String RECEIVER = "receiver-status-v2";
  private static final String MESSAGES = "incoming-messages-v2";
  private static final String STOP = "net.cixnet.client.STOP";
  private final AtomicBoolean running = new AtomicBoolean();
  private final Handler main = new Handler(Looper.getMainLooper());
  private WifiManager.MulticastLock multicastLock;
  private FallbackInternet fallbackInternet;
  private BluetoothRadio bluetoothRadio;
  private RadioLocation radioLocation;

  @Override
  public void onCreate() {
    super.onCreate();
    fallbackInternet = new FallbackInternet(this);
    bluetoothRadio = new BluetoothRadio(this);
    radioLocation = new RadioLocation(this);
    new File(getFilesDir(), "receiver-ready.json").delete();
    new File(getFilesDir(), "receiver-error.txt").delete();
    NotificationManager manager = getSystemService(NotificationManager.class);
    NotificationChannel receiverChannel =
        new NotificationChannel(
            RECEIVER, "Background receiver", NotificationManager.IMPORTANCE_LOW);
    // Foreground-service status must not create an unread-message launcher dot.
    receiverChannel.setShowBadge(false);
    manager.createNotificationChannel(receiverChannel);
    NotificationChannel messagesChannel =
        new NotificationChannel(MESSAGES, "Incoming messages", NotificationManager.IMPORTANCE_HIGH);
    NotificationChannel previousMessages = manager.getNotificationChannel("messages");
    if (previousMessages != null
        && previousMessages.getImportance() == NotificationManager.IMPORTANCE_NONE) {
      messagesChannel.setImportance(NotificationManager.IMPORTANCE_NONE);
    }
    messagesChannel.setDescription("Alerts for newly received messages");
    messagesChannel.setSound(
        RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
        new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_COMMUNICATION_INSTANT)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build());
    messagesChannel.enableVibration(true);
    messagesChannel.setVibrationPattern(new long[] {0, 200, 120, 200});
    messagesChannel.setShowBadge(true);
    manager.createNotificationChannel(messagesChannel);
    locationForeground(false);
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    if (intent != null && STOP.equals(intent.getAction())) {
      stopSelf();
      return START_NOT_STICKY;
    }
    radioLocation.resume();
    if (running.compareAndSet(false, true)) {
      // Keep reception in the foreground service, but allow CPU sleep when idle.
      WifiManager wifi = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
      multicastLock = wifi.createMulticastLock("ciXnet:discovery");
      // Local discovery enables multicast only during scans or active peering.
      new Thread(this::runReceiver, "ciXnet receiver").start();
    }
    return START_STICKY;
  }

  /** Identify Wi-Fi changes without starting scans or requesting another network. */
  public String wifiNetwork() {
    android.net.ConnectivityManager manager =
        getSystemService(android.net.ConnectivityManager.class);
    for (android.net.Network network : manager.getAllNetworks()) {
      android.net.NetworkCapabilities caps = manager.getNetworkCapabilities(network);
      if (caps != null && caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI))
        return network.toString();
    }
    return "";
  }

  public synchronized void discoveryMulticast(boolean enabled) {
    if (multicastLock == null) return;
    if (enabled && !multicastLock.isHeld()) multicastLock.acquire();
    else if (!enabled && multicastLock.isHeld()) multicastLock.release();
  }

  private void runReceiver() {
    try {
      File ui = new File(getFilesDir(), "ui");
      copyAssets("ui", ui);
      if (!Python.isStarted()) Python.start(new AndroidPlatform(this));
      Python.getInstance()
          .getModule("android_receiver")
          .callAttr(
              "run",
              this,
              new File(getFilesDir(), "cixnet").getAbsolutePath(),
              ui.getAbsolutePath());
    } catch (Exception error) {
      Log.e("ciXnet", "Receiver stopped", error);
      new File(getFilesDir(), "receiver-ready.json").delete();
      try {
        Files.write(
            new File(getFilesDir(), "receiver-error.txt").toPath(),
            ("Receiver could not start.\n\n" + error.toString()).getBytes(StandardCharsets.UTF_8));
      } catch (IOException ignored) {
        /* The notification still reports failure. */
      }
      getSystemService(NotificationManager.class)
          .notify(1, receiverNotification("Receiver stopped · reopen ciXnet"));
      main.post(this::stopSelf);
    }
  }

  /** Called only after the Python listener and all persisted identities are ready. */
  public void receiverReady(int port, String accessKey) throws IOException {
    File temporary = new File(getFilesDir(), "receiver-ready.tmp");
    Files.write(
        temporary.toPath(),
        ("{\"port\":"
                + port
                + ",\"accessKey\":\""
                + accessKey
                + "\",\"versionCode\":"
                + BuildConfig.VERSION_CODE
                + "}")
            .getBytes(StandardCharsets.UTF_8));
    Files.move(
        temporary.toPath(),
        new File(getFilesDir(), "receiver-ready.json").toPath(),
        StandardCopyOption.REPLACE_EXISTING);
    getSystemService(NotificationManager.class)
        .notify(1, receiverNotification("Background connection active"));
  }

  /** No message body or attachment names are exposed on the lock screen. */
  public void messageReceived(String owner, String peer, String message) {
    if (Build.VERSION.SDK_INT >= 33
        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED) return;
    Intent intent =
        new Intent(this, MainActivity.class)
            .putExtra("owner", owner)
            .putExtra("peer", peer)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent open =
        PendingIntent.getActivity(
            this,
            (owner + peer).hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification notification =
        new Notification.Builder(this, MESSAGES)
            .setSmallIcon(R.drawable.ic_cixnet)
            .setContentTitle("New ciXnet message")
            .setContentText("Tap to open conversation")
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(open)
            .setAutoCancel(true)
            .setOnlyAlertOnce(false)
            .setCategory(Notification.CATEGORY_MESSAGE)
            .build();
    getSystemService(NotificationManager.class).notify(owner + ":" + peer, 2, notification);
  }

  /** The authenticated local API supplies only a generated loopback bridge URL. */
  public boolean openBrowser(String value) {
    Uri uri = Uri.parse(value);
    String host = uri.getHost();
    if (!"http".equals(uri.getScheme())
        || host == null
        || !host.endsWith(".localhost")
        || uri.getUserInfo() != null) return false;
    try {
      startActivity(
          new Intent(Intent.ACTION_VIEW, uri)
              .addCategory(Intent.CATEGORY_BROWSABLE)
              .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
      return true;
    } catch (ActivityNotFoundException unavailable) {
      return false;
    }
  }

  /** Only the foreground activity opens the installer after a user request. */
  public void installUpdate(String path) throws IOException {
    File expected = new File(getFilesDir(), "cixnet/updates/ciXnet-debug.apk");
    if (!expected.getCanonicalPath().equals(new File(path).getCanonicalPath())
        || !expected.isFile()) throw new IOException("Invalid update package");
    File request = new File(getFilesDir(), "update-install-request");
    Files.write(request.toPath(), new byte[] {1});
  }

  private Notification receiverNotification(String text) {
    PendingIntent open =
        PendingIntent.getActivity(
            this,
            0,
            new Intent(this, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    PendingIntent stop =
        PendingIntent.getService(
            this,
            1,
            new Intent(this, ReceiverService.class).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    return new Notification.Builder(this, RECEIVER)
        .setSmallIcon(R.drawable.ic_cixnet)
        .setContentTitle("ciXnet receiver")
        .setContentText(text)
        .setContentIntent(open)
        // Updating service status must never sound like an incoming message.
        .setOnlyAlertOnce(true)
        .setCategory(Notification.CATEGORY_SERVICE)
        .setBadgeIconType(Notification.BADGE_ICON_NONE)
        .setOngoing(true)
        .addAction(new Notification.Action.Builder(null, "Stop receiver", stop).build())
        .build();
  }

  private void copyAssets(String source, File target) throws IOException {
    String[] children = getAssets().list(source);
    if (children != null && children.length > 0) {
      if (!target.isDirectory() && !target.mkdirs())
        throw new IOException("Cannot create UI directory");
      for (String child : children) copyAssets(source + "/" + child, new File(target, child));
    } else {
      try (InputStream input = getAssets().open(source);
          OutputStream output = new FileOutputStream(target)) {
        byte[] buffer = new byte[65536];
        int count;
        while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
      }
    }
  }

  public RadioLocation radioLocation() {
    return radioLocation;
  }

  /** Start reception without requiring location permission; add it only for roaming. */
  public void locationForeground(boolean location) {
    Notification status = receiverNotification("Background connection active");
    if (Build.VERSION.SDK_INT >= 29) {
      int types =
          Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING : 0;
      if (location) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
      startForeground(1, status, types);
    } else startForeground(1, status);
  }

  public BluetoothRadio bluetoothRadio() {
    return bluetoothRadio;
  }

  public void requestBluetoothAccess() throws IOException {
    Files.write(new File(getFilesDir(), "bluetooth-access-request").toPath(), new byte[] {1});
  }

  public FallbackInternet fallbackInternet() {
    return fallbackInternet;
  }

  @Override
  public void onDestroy() {
    if (radioLocation != null) radioLocation.close();
    if (fallbackInternet != null) fallbackInternet.release();
    if (bluetoothRadio != null) bluetoothRadio.close();
    new File(getFilesDir(), "receiver-ready.json").delete();
    if (Python.isStarted()) Python.getInstance().getModule("android_receiver").callAttr("stop");
    if (multicastLock != null && multicastLock.isHeld()) multicastLock.release();
    // Only the private receiver process exits; the activity belongs to another process.
    main.postDelayed(() -> android.os.Process.killProcess(android.os.Process.myPid()), 1500);
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }
}
