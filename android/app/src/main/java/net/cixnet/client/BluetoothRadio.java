package net.cixnet.client;

import android.Manifest;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

/** Native Bluetooth byte streams; Reticulum retains ownership of the radio protocol. */
public final class BluetoothRadio {
  private static final UUID UART = UUID.fromString("6e400001-b5a3-f393-e0a9-e50e24dcca9e");
  private static final UUID WRITE = UUID.fromString("6e400002-b5a3-f393-e0a9-e50e24dcca9e");
  private static final UUID NOTIFY = UUID.fromString("6e400003-b5a3-f393-e0a9-e50e24dcca9e");
  private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
  private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb");
  private final Context context;
  private final BluetoothAdapter adapter;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Map<String, JSONObject> devices = new ConcurrentHashMap<>();
  private final Set<Connection> connections = ConcurrentHashMap.newKeySet();
  private volatile boolean scanning;
  private final Runnable scanStop = this::stopScan;
  private volatile String error = "";

  BluetoothRadio(Context context) {
    this.context = context;
    BluetoothManager manager = context.getSystemService(BluetoothManager.class);
    adapter = manager == null ? null : manager.getAdapter();
  }

  public boolean permitted() {
    if (Build.VERSION.SDK_INT >= 31)
      return context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT)
              == PackageManager.PERMISSION_GRANTED
          && context.checkSelfPermission(Manifest.permission.BLUETOOTH_SCAN)
              == PackageManager.PERMISSION_GRANTED;
    return context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
        == PackageManager.PERMISSION_GRANTED;
  }

  private final ScanCallback scan =
      new ScanCallback() {
        @Override
        public void onScanResult(int callbackType, ScanResult result) {
          ScanRecord record = result.getScanRecord();
          String name = record == null ? null : record.getDeviceName();
          boolean uart =
              record != null
                  && record.getServiceUuids() != null
                  && record.getServiceUuids().contains(new ParcelUuid(UART));
          if (uart || (name != null && name.toLowerCase(Locale.ROOT).contains("rnode")))
            remember(result.getDevice(), name, "ble");
        }

        @Override
        public void onScanFailed(int code) {
          error = "Bluetooth scan failed (" + code + ")";
          scanning = false;
        }
      };

  private final BroadcastReceiver found =
      new BroadcastReceiver() {
        @Override
        public void onReceive(Context unused, Intent intent) {
          BluetoothDevice device = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
          if (device == null) return;
          try {
            String name = device.getName();
            if (name != null && name.toLowerCase(Locale.ROOT).contains("rnode"))
              remember(
                  device,
                  name,
                  device.getType() == BluetoothDevice.DEVICE_TYPE_LE ? "ble" : "classic");
          } catch (SecurityException revoked) {
            stopScan();
          }
        }
      };

  private void remember(BluetoothDevice device, String name, String mode) {
    try {
      if (devices.size() >= 64 && !devices.containsKey(device.getAddress())) return;
      devices.put(
          device.getAddress(),
          new JSONObject()
              .put("address", device.getAddress())
              .put("name", name == null ? "Bluetooth radio" : name)
              .put("transport", mode));
    } catch (JSONException invalid) {
      error = "Cannot read Bluetooth device";
    }
  }

  public synchronized String devices(boolean refresh) {
    try {
      boolean allowed = permitted();
      boolean enabled = allowed && adapter != null && adapter.isEnabled();
      if (enabled) {
        for (BluetoothDevice device : adapter.getBondedDevices())
          remember(
              device,
              device.getName(),
              device.getType() == BluetoothDevice.DEVICE_TYPE_LE ? "ble" : "classic");
        if (refresh && !scanning) {
          error = "";
          IntentFilter filter = new IntentFilter(BluetoothDevice.ACTION_FOUND);
          if (Build.VERSION.SDK_INT >= 33)
            context.registerReceiver(found, filter, Context.RECEIVER_EXPORTED);
          else context.registerReceiver(found, filter);
          scanning = true;
          adapter.startDiscovery();
          BluetoothLeScanner scanner = adapter.getBluetoothLeScanner();
          if (scanner != null) scanner.startScan(scan);
          main.postDelayed(scanStop, 15000);
        }
      }
      return new JSONObject()
          .put("supported", adapter != null)
          .put("permitted", allowed)
          .put("enabled", enabled)
          .put("scanning", scanning)
          .put("error", error)
          .put("devices", new JSONArray(devices.values()))
          .toString();
    } catch (Exception failure) {
      stopScan();
      error = failure.getMessage();
      return "{\"supported\":true,\"permitted\":false,\"enabled\":false,\"devices\":[]}";
    }
  }

  private synchronized void stopScan() {
    if (!scanning) return;
    scanning = false;
    try {
      if (adapter != null) {
        adapter.cancelDiscovery();
        BluetoothLeScanner scanner = adapter.getBluetoothLeScanner();
        if (scanner != null) scanner.stopScan(scan);
      }
    } catch (SecurityException revoked) {
      error = "Bluetooth permission was revoked";
    }
    try {
      context.unregisterReceiver(found);
    } catch (IllegalArgumentException ignored) {
    }
    main.removeCallbacks(scanStop);
  }

  public Connection open(String address, String mode) throws IOException {
    if (!permitted() || adapter == null || !adapter.isEnabled())
      throw new IOException("Allow Bluetooth access and turn Bluetooth on in Settings");
    if (!BluetoothAdapter.checkBluetoothAddress(address)
        || !(mode.equals("ble") || mode.equals("classic")))
      throw new IOException("Invalid Bluetooth radio address or connection type");
    stopScan();
    Connection connection = new Connection();
    connections.add(connection);
    try {
      connection.connect(adapter.getRemoteDevice(address), mode);
      return connection;
    } catch (Exception failure) {
      connection.close();
      throw new IOException("Bluetooth radio connection failed: " + failure.getMessage(), failure);
    }
  }

  void close() {
    stopScan();
    for (Connection connection : connections) connection.close();
  }

  public final class Connection {
    private final ArrayBlockingQueue<Byte> incoming = new ArrayBlockingQueue<>(65536);
    private final CountDownLatch ready = new CountDownLatch(1);
    private final Object writes = new Object();
    private volatile boolean open;
    private volatile boolean closed;
    private volatile boolean writeOK;
    private volatile CountDownLatch written;
    private BluetoothSocket socket;
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic tx;
    private int chunk = 20;
    private boolean subscribing;

    private void connect(BluetoothDevice device, String mode) throws Exception {
      if (mode.equals("classic")) {
        socket = device.createRfcommSocketToServiceRecord(SPP);
        Runnable timeout =
            () -> {
              if (!open) close();
            };
        main.postDelayed(timeout, 12000);
        try {
          socket.connect();
          if (closed) throw new IOException("Connection timed out");
          open = true;
        } finally {
          main.removeCallbacks(timeout);
        }
        Thread reader =
            new Thread(
                () -> {
                  try {
                    byte[] buffer = new byte[4096];
                    int count;
                    InputStream input = socket.getInputStream();
                    while (!closed && (count = input.read(buffer)) != -1)
                      receive(Arrays.copyOf(buffer, count));
                  } catch (IOException disconnected) {
                  } finally {
                    close();
                  }
                },
                "ciXnet Bluetooth reader");
        reader.setDaemon(true);
        reader.start();
      } else {
        gatt = device.connectGatt(context, false, callbacks, BluetoothDevice.TRANSPORT_LE);
        if (!ready.await(15, TimeUnit.SECONDS) || !open)
          throw new IOException("BLE UART discovery or pairing failed");
      }
    }

    private final BluetoothGattCallback callbacks =
        new BluetoothGattCallback() {
          @Override
          public void onConnectionStateChange(BluetoothGatt client, int status, int state) {
            if (closed) {
              client.close();
              return;
            }
            if (status == BluetoothGatt.GATT_SUCCESS && state == BluetoothProfile.STATE_CONNECTED)
              client.discoverServices();
            else if (state == BluetoothProfile.STATE_DISCONNECTED
                || status != BluetoothGatt.GATT_SUCCESS) close();
          }

          @Override
          public void onServicesDiscovered(BluetoothGatt client, int status) {
            BluetoothGattService service = client.getService(UART);
            if (status != BluetoothGatt.GATT_SUCCESS || service == null) {
              close();
              return;
            }
            tx = service.getCharacteristic(WRITE);
            if (tx == null || service.getCharacteristic(NOTIFY) == null) {
              close();
              return;
            }
            if (!client.requestMtu(247)) subscribe(client);
            else main.postDelayed(() -> subscribe(client), 2000);
          }

          @Override
          public void onMtuChanged(BluetoothGatt client, int mtu, int status) {
            if (status == BluetoothGatt.GATT_SUCCESS) chunk = Math.max(20, Math.min(244, mtu - 3));
            subscribe(client);
          }

          @Override
          public void onDescriptorWrite(
              BluetoothGatt client, BluetoothGattDescriptor descriptor, int status) {
            if (CCCD.equals(descriptor.getUuid())
                && status == BluetoothGatt.GATT_SUCCESS
                && !closed) {
              open = true;
              ready.countDown();
            } else close();
          }

          @Override
          public void onCharacteristicChanged(
              BluetoothGatt client, BluetoothGattCharacteristic characteristic) {
            if (NOTIFY.equals(characteristic.getUuid())) receive(characteristic.getValue());
          }

          @Override
          public void onCharacteristicChanged(
              BluetoothGatt client, BluetoothGattCharacteristic characteristic, byte[] value) {
            if (NOTIFY.equals(characteristic.getUuid())) receive(value);
          }

          @Override
          public void onCharacteristicWrite(
              BluetoothGatt client, BluetoothGattCharacteristic characteristic, int status) {
            writeOK = status == BluetoothGatt.GATT_SUCCESS;
            CountDownLatch latch = written;
            if (latch != null) latch.countDown();
          }
        };

    private synchronized void subscribe(BluetoothGatt client) {
      if (closed || subscribing) return;
      subscribing = true;
      BluetoothGattCharacteristic characteristic =
          client.getService(UART).getCharacteristic(NOTIFY);
      BluetoothGattDescriptor descriptor = characteristic.getDescriptor(CCCD);
      if (descriptor == null || !client.setCharacteristicNotification(characteristic, true)) {
        close();
        return;
      }
      if (Build.VERSION.SDK_INT >= 33) {
        if (client.writeDescriptor(descriptor, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
            != BluetoothStatusCodes.SUCCESS) close();
      } else {
        descriptor.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
        if (!client.writeDescriptor(descriptor)) close();
      }
    }

    private void receive(byte[] bytes) {
      if (closed || bytes == null) return;
      synchronized (incoming) {
        for (byte value : bytes)
          if (!incoming.offer(value)) {
            close();
            return;
          }
        incoming.notifyAll();
      }
    }

    public boolean isOpen() {
      return open && !closed;
    }

    /** Wait for input; the timeout lets Reticulum check radio health once a second. */
    public byte[] awaitRead(int limit) {
      synchronized (incoming) {
        if (incoming.isEmpty() && !closed) {
          try {
            incoming.wait(1000);
          } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return new byte[0];
          }
        }
        return read(limit);
      }
    }

    public byte[] read(int limit) {
      byte[] bytes = new byte[Math.min(Math.max(limit, 0), incoming.size())];
      int count = 0;
      Byte value;
      while (count < bytes.length && (value = incoming.poll()) != null) bytes[count++] = value;
      return count == bytes.length ? bytes : Arrays.copyOf(bytes, count);
    }

    public int write(byte[] bytes) throws IOException {
      synchronized (writes) {
        if (!isOpen()) throw new IOException("Bluetooth radio disconnected");
        if (socket != null) {
          socket.getOutputStream().write(bytes);
          return bytes.length;
        }
        try {
          for (int offset = 0; offset < bytes.length; offset += chunk) {
            byte[] part = Arrays.copyOfRange(bytes, offset, Math.min(bytes.length, offset + chunk));
            written = new CountDownLatch(1);
            writeOK = false;
            int mode =
                (tx.getProperties() & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0
                    ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                    : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE;
            if (Build.VERSION.SDK_INT >= 33) {
              if (gatt.writeCharacteristic(tx, part, mode) != BluetoothStatusCodes.SUCCESS)
                throw new IOException("BLE write refused");
            } else {
              tx.setWriteType(mode);
              tx.setValue(part);
              if (!gatt.writeCharacteristic(tx)) throw new IOException("BLE write refused");
            }
            if (!written.await(4, TimeUnit.SECONDS) || !writeOK || closed)
              throw new IOException("BLE write timed out or disconnected");
          }
          return bytes.length;
        } catch (InterruptedException interrupted) {
          Thread.currentThread().interrupt();
          close();
          throw new IOException("BLE write interrupted", interrupted);
        } catch (IOException failure) {
          close();
          throw failure;
        }
      }
    }

    public void close() {
      if (closed) return;
      closed = true;
      synchronized (incoming) {
        incoming.notifyAll();
      }
      open = false;
      ready.countDown();
      CountDownLatch latch = written;
      if (latch != null) latch.countDown();
      try {
        if (socket != null) socket.close();
      } catch (IOException ignored) {
      }
      try {
        if (gatt != null) {
          gatt.disconnect();
          gatt.close();
        }
      } catch (SecurityException ignored) {
      }
      connections.remove(this);
    }
  }
}
