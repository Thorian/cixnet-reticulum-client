package net.cixnet.client;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import org.json.JSONObject;

/** Trusted local UI only; remote sites never receive a JavaScript/native bridge. */
public final class MainActivity extends Activity {
  private final Handler handler = new Handler(Looper.getMainLooper());
  private WebView browser;
  private DownloadStore downloads;
  private FrameLayout content;
  private String origin;
  private String accessKey;
  private String messageOwner;
  private String messagePeer;
  private ValueCallback<Uri[]> files;
  private PermissionRequest mediaRequest;
  private GeolocationPermissions.Callback locationRequest;
  private String locationOrigin;
  private boolean destroyed;
  private boolean foreground;
  private TextView pendingReceiverView;
  private final Runnable receiverMonitor = this::monitorReceiver;

  @Override
  protected void onResume() {
    super.onResume();
    foreground = true;
    startService(new Intent(this, ReceiverService.class));
    if (browser != null) {
      browser.onResume();
      browser.resumeTimers();
      handler.removeCallbacks(receiverMonitor);
      handler.post(receiverMonitor);
    } else if (pendingReceiverView != null) {
      awaitReceiver(pendingReceiverView);
    }
  }

  @Override
  protected void onPause() {
    foreground = false;
    // UI polling and page timers stop; the separate receiver service keeps running.
    handler.removeCallbacksAndMessages(null);
    if (browser != null) {
      browser.onPause();
      browser.pauseTimers();
    }
    super.onPause();
  }

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    configureContentInsets();
    if (Build.VERSION.SDK_INT >= 33) {
      getOnBackInvokedDispatcher()
          .registerOnBackInvokedCallback(
              OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
    }
    readMessageIntent(getIntent());
    startForegroundService(new Intent(this, ReceiverService.class));
    TextView waiting = new TextView(this);
    waiting.setText("ciXnet · Starting receiver…");
    waiting.setPadding(32, 64, 32, 32);
    showContent(waiting);
    if (Build.VERSION.SDK_INT >= 33
        && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 10);
    awaitReceiver(waiting);
  }

  /** Keep both system bars, display cutouts and the keyboard outside the WebView. */
  private void configureContentInsets() {
    content = new FrameLayout(this);
    content.setBackgroundColor(Color.rgb(12, 19, 16));
    getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
    if (Build.VERSION.SDK_INT >= 30) {
      // Android 15 enforces edge-to-edge; reserve the safe area explicitly.
      getWindow().setDecorFitsSystemWindows(false);
      content.setOnApplyWindowInsetsListener(
          (view, windowInsets) -> {
            android.graphics.Insets safe =
                windowInsets.getInsets(
                    WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime());
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return WindowInsets.CONSUMED;
          });
    } else {
      content.setFitsSystemWindows(true);
    }
    setContentView(content);
    // The window controller exists only after its decor view has been installed.
    if (Build.VERSION.SDK_INT >= 30) {
      content.post(
          () -> {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null)
              controller.setSystemBarsAppearance(
                  0,
                  WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                      | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
          });
    }
    content.requestApplyInsets();
  }

  private void showContent(View view) {
    content.removeAllViews();
    content.addView(
        view,
        new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    content.requestApplyInsets();
  }

  private void awaitReceiver(TextView waiting) {
    pendingReceiverView = waiting;
    if (destroyed || !foreground) return;
    try {
      File error = new File(getFilesDir(), "receiver-error.txt");
      if (error.exists()) {
        waiting.setText(new String(Files.readAllBytes(error.toPath()), StandardCharsets.UTF_8));
        handler.postDelayed(() -> awaitReceiver(waiting), 2000);
        return;
      }
      JSONObject ready =
          new JSONObject(
              new String(
                  Files.readAllBytes(new File(getFilesDir(), "receiver-ready.json").toPath()),
                  StandardCharsets.UTF_8));
      int port = ready.getInt("port");
      String nextKey = ready.getString("accessKey");
      if (ready.optInt("versionCode", -1) != BuildConfig.VERSION_CODE)
        throw new IOException("Waiting for the updated receiver");
      if (!nextKey.matches("[A-Za-z0-9_-]{43}")) throw new IOException("Invalid access key");
      if (port < 1 || port > 65535) throw new IOException("Invalid receiver port");
      String nextOrigin = "http://127.0.0.1:" + port;
      // A ready file can survive an update or a killed receiver process.
      new Thread(
              () -> {
                boolean available = ReceiverProbe.ready(nextOrigin, nextKey);
                handler.post(
                    () -> {
                      if (destroyed || !foreground) return;
                      if (!available) {
                        handler.postDelayed(() -> awaitReceiver(waiting), 500);
                        return;
                      }
                      accessKey = nextKey;
                      origin = nextOrigin;
                      openClient();
                    });
              },
              "ciXnet startup check")
          .start();
    } catch (Exception notReady) {
      handler.postDelayed(() -> awaitReceiver(waiting), 500);
    }
  }

  private void openClient() {
    pendingReceiverView = null;
    if (downloads != null) downloads.close();
    downloads = new DownloadStore(this);
    browser = new WebView(this);
    WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
    browser.getSettings().setJavaScriptEnabled(true);
    browser.getSettings().setDomStorageEnabled(true);
    browser.getSettings().setGeolocationEnabled(true);
    browser.getSettings().setAllowFileAccess(false);
    browser.getSettings().setAllowContentAccess(true);
    browser.getSettings().setSupportMultipleWindows(true);
    browser.setDownloadListener(
        (url, agent, disposition, mime, size) ->
            downloads.download(url, URLUtil.guessFileName(url, disposition, mime), mime));
    browser.setWebViewClient(
        new WebViewClient() {
          @Override
          public void onPageFinished(WebView view, String url) {
            if (isOwnOrigin(Uri.parse(url))) downloads.attach(view, origin);
          }

          @Override
          public void onReceivedError(
              WebView view, WebResourceRequest request, WebResourceError error) {
            if (view == browser
                && request.isForMainFrame()
                && isOwnOrigin(request.getUrl())
                && (error.getErrorCode() == ERROR_CONNECT
                    || error.getErrorCode() == ERROR_TIMEOUT)) {
              TextView waiting = new TextView(MainActivity.this);
              waiting.setText("ciXnet · Waiting for receiver…");
              waiting.setPadding(32, 64, 32, 32);
              showContent(waiting);
              view.destroy();
              browser = null;
              awaitReceiver(waiting);
            }
          }

          @Override
          public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) return false;
            if (isOwnOrigin(request.getUrl())) return false;
            openExternal(request.getUrl());
            return true;
          }

          @Override
          public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // A crashed renderer is replaced without touching the receiver process.
            view.destroy();
            handler.post(MainActivity.this::openClient);
            return true;
          }
        });
    browser.setWebChromeClient(
        new WebChromeClient() {
          @Override
          public boolean onCreateWindow(
              WebView view, boolean dialog, boolean gesture, android.os.Message result) {
            if (!gesture) return false;
            WebView popup = new WebView(MainActivity.this);
            popup.setWebViewClient(
                new WebViewClient() {
                  @Override
                  public boolean shouldOverrideUrlLoading(
                      WebView unused, WebResourceRequest request) {
                    openExternal(request.getUrl());
                    popup.destroy();
                    return true;
                  }
                });
            ((WebView.WebViewTransport) result.obj).setWebView(popup);
            result.sendToTarget();
            return true;
          }

          @Override
          public boolean onShowFileChooser(
              WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (files != null) files.onReceiveValue(null);
            files = callback;
            try {
              startActivityForResult(params.createIntent(), 20);
            } catch (ActivityNotFoundException unavailable) {
              files.onReceiveValue(null);
              files = null;
            }
            return true;
          }

          @Override
          public void onGeolocationPermissionsShowPrompt(
              String requestedOrigin, GeolocationPermissions.Callback callback) {
            // Remote NomadPL frames must never inherit the client's location access.
            if (!isOwnOrigin(Uri.parse(requestedOrigin))) {
              callback.invoke(requestedOrigin, false, false);
              return;
            }
            finishLocationRequest(false);
            locationOrigin = requestedOrigin;
            locationRequest = callback;
            if (hasLocationPermission()) finishLocationRequest(true);
            else
              requestPermissions(
                  new String[] {
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                  },
                  12);
          }

          @Override
          public void onGeolocationPermissionsHidePrompt() {
            finishLocationRequest(false);
          }

          @Override
          public void onPermissionRequest(PermissionRequest request) {
            String[] resources = request.getResources();
            boolean video =
                resources.length == 1
                    && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0]);
            boolean audio =
                resources.length == 1
                    && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0]);
            if (!isOwnOrigin(request.getOrigin()) || (!video && !audio)) {
              request.deny();
              return;
            }
            String permission =
                video ? Manifest.permission.CAMERA : Manifest.permission.RECORD_AUDIO;
            if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED)
              request.grant(resources);
            else {
              // Keep the permission result tied to the request which opened it.
              if (mediaRequest != null) {
                request.deny();
                return;
              }
              mediaRequest = request;
              requestPermissions(new String[] {permission}, 11);
            }
          }

          @Override
          public void onPermissionRequestCanceled(PermissionRequest request) {
            if (mediaRequest == request) mediaRequest = null;
          }
        });
    showContent(browser);
    browser.loadUrl(clientUrl());
    handler.removeCallbacks(receiverMonitor);
    if (foreground) {
      browser.onResume();
      browser.resumeTimers();
      handler.postDelayed(receiverMonitor, 2000);
    } else {
      browser.onPause();
      browser.pauseTimers();
    }
  }

  private void monitorReceiver() {
    if (destroyed || !foreground) return;
    installPendingUpdate();
    requestBluetoothAccess();
    if (destroyed) return;
    try {
      JSONObject ready =
          new JSONObject(
              new String(
                  Files.readAllBytes(new File(getFilesDir(), "receiver-ready.json").toPath()),
                  StandardCharsets.UTF_8));
      int port = ready.getInt("port");
      String nextKey = ready.getString("accessKey");
      if (!nextKey.matches("[A-Za-z0-9_-]{43}")) throw new IOException("Invalid access key");
      String next = "http://127.0.0.1:" + port;
      if (browser != null
          && port > 0
          && port <= 65535
          && (!next.equals(origin) || !nextKey.equals(accessKey))) {
        browser.destroy();
        browser = null;
        TextView waiting = new TextView(this);
        waiting.setText("ciXnet · Waiting for receiver…");
        waiting.setPadding(32, 64, 32, 32);
        showContent(waiting);
        awaitReceiver(waiting);
      }
    } catch (Exception restarting) {
      /* The UI reports core unavailability until the receiver is ready again. */
    }
    handler.postDelayed(receiverMonitor, 2000);
  }

  @Override
  protected void onStart() {
    super.onStart();
    startForegroundService(new Intent(this, ReceiverService.class));
  }

  private void installPendingUpdate() {
    File request = new File(getFilesDir(), "update-install-request");
    if (!request.exists() || !request.delete()) return;
    try {
      File apk = new File(getFilesDir(), "cixnet/updates/ciXnet-debug.apk");
      int flags =
          Build.VERSION.SDK_INT >= 28
              ? PackageManager.GET_SIGNING_CERTIFICATES
              : PackageManager.GET_SIGNATURES;
      android.content.pm.PackageInfo candidate =
          getPackageManager().getPackageArchiveInfo(apk.getPath(), flags);
      android.content.pm.PackageInfo installed =
          getPackageManager().getPackageInfo(getPackageName(), flags);
      if (candidate == null || !getPackageName().equals(candidate.packageName))
        throw new IOException("Wrong update package");
      android.content.pm.Signature[] candidateKeys =
          Build.VERSION.SDK_INT >= 28
              ? candidate.signingInfo.getApkContentsSigners()
              : candidate.signatures;
      android.content.pm.Signature[] installedKeys =
          Build.VERSION.SDK_INT >= 28
              ? installed.signingInfo.getApkContentsSigners()
              : installed.signatures;
      if (!java.util.Arrays.equals(candidateKeys, installedKeys))
        throw new IOException("Update signing key does not match");
      long next =
          Build.VERSION.SDK_INT >= 28 ? candidate.getLongVersionCode() : candidate.versionCode;
      long current =
          Build.VERSION.SDK_INT >= 28 ? installed.getLongVersionCode() : installed.versionCode;
      if (next <= current) throw new IOException("This version is already installed");
      if (!getPackageManager().canRequestPackageInstalls()) {
        android.widget.Toast.makeText(
                this,
                "Allow ciXnet updates here, then tap Install update again",
                android.widget.Toast.LENGTH_LONG)
            .show();
        startActivity(
            new Intent(
                android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getPackageName())));
        return;
      }
      Uri uri = Uri.parse("content://net.cixnet.client.update/update.apk");
      startActivity(
          new Intent(Intent.ACTION_VIEW)
              .setDataAndType(uri, UpdateProvider.MIME)
              .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
    } catch (Exception error) {
      android.widget.Toast.makeText(
              this,
              "Cannot install update: " + error.getMessage(),
              android.widget.Toast.LENGTH_LONG)
          .show();
    }
  }

  private boolean isOwnOrigin(Uri uri) {
    if (origin == null) return false;
    Uri own = Uri.parse(origin);
    return "http".equals(uri.getScheme())
        && "127.0.0.1".equals(uri.getHost())
        && uri.getPort() == own.getPort();
  }

  private void openExternal(Uri uri) {
    if (!"http".equals(uri.getScheme())
        && !"https".equals(uri.getScheme())
        && !"geo".equals(uri.getScheme())) return;
    try {
      startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
    } catch (ActivityNotFoundException unavailable) {
      /* Keep the working client visible if no browser is installed. */
    }
  }

  private void readMessageIntent(Intent intent) {
    messageOwner = intent.getStringExtra("owner");
    messagePeer = intent.getStringExtra("peer");
  }

  private String clientUrl() {
    if (messageOwner != null
        && messagePeer != null
        && messageOwner.matches("[0-9a-f]{32}")
        && messagePeer.matches("[0-9a-f]{32}"))
      return origin + "/#client=" + accessKey + "&message=" + messageOwner + ":" + messagePeer;
    return origin + "/#client=" + accessKey;
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    readMessageIntent(intent);
    if (browser != null
        && messageOwner != null
        && messageOwner.matches("[0-9a-f]{32}")
        && messagePeer != null
        && messagePeer.matches("[0-9a-f]{32}")) browser.loadUrl(clientUrl());
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
    super.onRequestPermissionsResult(code, permissions, results);
    if (code == 11 && mediaRequest != null) {
      String permission =
          PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(mediaRequest.getResources()[0])
              ? Manifest.permission.CAMERA
              : Manifest.permission.RECORD_AUDIO;
      if (results.length > 0
          && results[0] == PackageManager.PERMISSION_GRANTED
          && checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED
          && isOwnOrigin(mediaRequest.getOrigin())) mediaRequest.grant(mediaRequest.getResources());
      else mediaRequest.deny();
      mediaRequest = null;
    }
    if (code == 12) finishLocationRequest(hasLocationPermission());
    if (code == 13 && bluetoothPermissionsGranted()) enableBluetooth();
  }

  private boolean bluetoothPermissionsGranted() {
    if (Build.VERSION.SDK_INT >= 31)
      return checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
              == PackageManager.PERMISSION_GRANTED
          && checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)
              == PackageManager.PERMISSION_GRANTED;
    return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
        == PackageManager.PERMISSION_GRANTED;
  }

  private void requestBluetoothAccess() {
    File request = new File(getFilesDir(), "bluetooth-access-request");
    if (!request.exists() || !request.delete()) return;
    if (bluetoothPermissionsGranted()) enableBluetooth();
    else if (Build.VERSION.SDK_INT >= 31)
      requestPermissions(
          new String[] {Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN},
          13);
    else requestPermissions(new String[] {Manifest.permission.ACCESS_FINE_LOCATION}, 13);
  }

  private void enableBluetooth() {
    android.bluetooth.BluetoothManager manager =
        getSystemService(android.bluetooth.BluetoothManager.class);
    android.bluetooth.BluetoothAdapter adapter = manager == null ? null : manager.getAdapter();
    if (adapter != null && !adapter.isEnabled())
      startActivityForResult(
          new Intent(android.bluetooth.BluetoothAdapter.ACTION_REQUEST_ENABLE), 21);
  }

  private boolean hasLocationPermission() {
    return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED
        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
  }

  private void finishLocationRequest(boolean allow) {
    GeolocationPermissions.Callback callback = locationRequest;
    String requestedOrigin = locationOrigin;
    locationRequest = null;
    locationOrigin = null;
    if (callback != null)
      callback.invoke(
          requestedOrigin, allow && !destroyed && isOwnOrigin(Uri.parse(requestedOrigin)), false);
  }

  @Override
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == 20 && files != null) {
      files.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
      files = null;
    }
  }

  /** Close the top popup before navigating or leaving the activity. */
  private void handleBack() {
    if (browser == null) {
      moveTaskToBack(true);
      return;
    }
    browser.evaluateJavascript(
        "(() => { const dialogs = [...document.querySelectorAll('dialog[open]')];const top ="
            + " dialogs[dialogs.length - 1];if (top) { if (top.dispatchEvent(new Event('cancel',"
            + " {cancelable:true}))) top.close(); return true; }const menu ="
            + " document.getElementById('attachment-menu');if (menu && !menu.hidden) { menu.hidden"
            + " = true;"
            + " document.getElementById('attach-open')?.setAttribute('aria-expanded','false');"
            + " return true; }return !document.dispatchEvent(new Event('cixnet-back',"
            + " {cancelable:true})); })()",
        handled -> {
          if (destroyed || "true".equals(handled)) return;
          if (browser.canGoBack()) browser.goBack();
          else moveTaskToBack(true);
        });
  }

  @Override
  public void onBackPressed() {
    handleBack();
  }

  @Override
  protected void onDestroy() {
    if (downloads != null) downloads.close();
    destroyed = true;
    finishLocationRequest(false);
    handler.removeCallbacksAndMessages(null);
    if (mediaRequest != null) mediaRequest.deny();
    if (files != null) files.onReceiveValue(null);
    if (browser != null) browser.destroy();
    super.onDestroy();
  }
}
