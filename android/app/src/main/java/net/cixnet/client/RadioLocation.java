package net.cixnet.client;

import android.Manifest;
import android.content.pm.PackageManager;
import android.location.*;
import android.os.*;
import org.json.JSONObject;

/** Short location windows while Automatic LoRa is enabled; no position is stored. */
public final class RadioLocation implements LocationListener {
  private final ReceiverService service;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final LocationManager manager;
  private volatile boolean requested;
  private boolean active;
  private boolean closed;
  private volatile Location latest;
  private volatile String error = "Waiting for location";
  private final Runnable finish = this::finishFix;
  private final Runnable refresh = this::requestFix;

  RadioLocation(ReceiverService service) {
    this.service = service;
    manager = service.getSystemService(LocationManager.class);
  }

  public void start() {
    requested = true;
    main.post(this::resume);
  }

  public void resume() {
    if (closed || !requested || active) return;
    try {
      if (service.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
              != PackageManager.PERMISSION_GRANTED
          && service.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
              != PackageManager.PERMISSION_GRANTED)
        throw new SecurityException("Allow location access to refresh Automatic LoRa");
      service.locationForeground(true);
      active = true;
      requestFix();
    } catch (RuntimeException failure) {
      error = "Open ciXnet to resume location: " + failure.getMessage();
    }
  }

  private void requestFix() {
    if (!requested || !active) return;
    finishFix();
    int providers = 0;
    for (String provider :
        new String[] {LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
      try {
        if (!manager.isProviderEnabled(provider)) continue;
        manager.requestLocationUpdates(provider, 0, 0, this, Looper.getMainLooper());
        providers++;
      } catch (RuntimeException failure) {
        error = failure.getMessage();
      }
    }
    if (providers == 0) error = "Enable location services to refresh Automatic LoRa";
    main.postDelayed(finish, 20000);
    main.postDelayed(refresh, 60000);
  }

  @Override
  public void onLocationChanged(Location location) {
    if (!requested || !active) return;
    latest = new Location(location);
    error = "";
    if (location.hasAccuracy() && location.getAccuracy() <= 100) finishFix();
  }

  private void finishFix() {
    main.removeCallbacks(finish);
    manager.removeUpdates(this);
  }

  public String sample() throws Exception {
    Location fix = latest;
    if (fix == null
        || SystemClock.elapsedRealtimeNanos() - fix.getElapsedRealtimeNanos() > 90000000000L)
      throw new IllegalStateException(error.isEmpty() ? "Waiting for a fresh location" : error);
    return new JSONObject()
        .put("latitude", fix.getLatitude())
        .put("longitude", fix.getLongitude())
        .toString();
  }

  public void stop() {
    requested = false;
    main.post(
        () -> {
          if (closed || requested) return;
          clearLocation();
          service.locationForeground(false);
        });
  }

  // Called on the service thread. A queued stop must not restart foreground mode.
  void close() {
    closed = true;
    requested = false;
    clearLocation();
  }

  private void clearLocation() {
    main.removeCallbacks(refresh);
    active = false;
    latest = null;
    finishFix();
  }

  @Override
  public void onProviderEnabled(String provider) {}

  @Override
  public void onProviderDisabled(String provider) {}

  @Override
  public void onStatusChanged(String provider, int status, Bundle extras) {}
}
