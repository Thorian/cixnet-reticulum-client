package net.cixnet.client;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;

/** Probe the authenticated API before handing its address to the WebView. */
final class ReceiverProbe {
  static boolean ready(String origin, String accessKey) {
    HttpURLConnection connection = null;
    try {
      connection = (HttpURLConnection) new URL(origin + "/api/state").openConnection();
      connection.setConnectTimeout(1000);
      connection.setReadTimeout(1000);
      connection.setInstanceFollowRedirects(false);
      connection.setRequestProperty("Authorization", "Bearer " + accessKey);
      return connection.getResponseCode() == 200;
    } catch (IOException unavailable) {
      return false;
    } finally {
      if (connection != null) connection.disconnect();
    }
  }

  private ReceiverProbe() {}
}
