package net.cixnet.client;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;

/** Exercise real loopback startup, authentication, timeout and shutdown. */
public final class ReceiverProbeTest {
  public static void main(String[] args) throws Exception {
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    String origin = "http://127.0.0.1:" + server.getAddress().getPort();
    server.createContext(
        "/api/state",
        exchange -> {
          String auth = exchange.getRequestHeaders().getFirst("Authorization");
          int code = "Bearer correct".equals(auth) ? 200 : 401;
          if ("Bearer redirect".equals(auth)) {
            code = 302;
            exchange.getResponseHeaders().set("Location", "/another-service");
          }
          exchange.sendResponseHeaders(code, -1);
          exchange.close();
        });
    try {
      require(!ReceiverProbe.ready(origin, "correct"), "Bound socket is not a ready API");
      server.start();
      require(ReceiverProbe.ready(origin, "correct"), "Ready API should open");
      require(!ReceiverProbe.ready(origin, "stale"), "Stale access key must wait");
      require(!ReceiverProbe.ready(origin, "redirect"), "Redirect is not readiness");
    } finally {
      server.stop(0);
    }
    require(!ReceiverProbe.ready(origin, "correct"), "Stopped server must wait");
    System.out.println("PASS: receiver readiness waits for the authenticated API");
  }

  private static void require(boolean condition, String message) {
    if (!condition) throw new AssertionError(message);
  }
}
