package com.clinic.hardware;

import com.fazecast.jSerialComm.SerialPort;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

/**
 * Singleton managing serial communication with the ESP32 (RC522 + MAX30102).
 * Uses the Observer pattern to broadcast device events independently of the UI
 * toolkit.
 */
public final class Esp32SerialManager {
    private static final Esp32SerialManager INSTANCE = new Esp32SerialManager();
    private static volatile boolean nativeLibraryPrepared;

    private final CopyOnWriteArrayList<DeviceListener> listeners = new CopyOnWriteArrayList<>();
    private volatile SerialPort activePort;
    private Thread readerThread;
    private volatile boolean running;

    private Esp32SerialManager() {
    }

    public static Esp32SerialManager getInstance() {
        return INSTANCE;
    }

    private static synchronized void ensureNativeLibraryPrepared() {
        if (nativeLibraryPrepared) {
            return;
        }
        nativeLibraryPrepared = true;
        String configured = System.getProperty("jSerialComm.library.path");
        if (configured != null && !configured.isBlank()) {
            return;
        }
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        if (!os.contains("win")) {
            return;
        }
        String rawArch = System.getProperty("os.arch", "").toLowerCase(Locale.ROOT);
        String arch;
        if (rawArch.equals("amd64") || rawArch.equals("x86_64")) {
            arch = "x86_64";
        } else if (rawArch.equals("aarch64") || rawArch.equals("arm64")) {
            arch = "aarch64";
        } else if (rawArch.equals("x86") || rawArch.equals("i386") || rawArch.equals("i686")) {
            arch = "x86";
        } else {
            return;
        }
        try (InputStream in = Esp32SerialManager.class.getResourceAsStream("/Windows/" + arch + "/jSerialComm.dll")) {
            if (in == null) {
                return;
            }
            Path baseDir = Path.of(System.getProperty("java.io.tmpdir"), "clinic-jserialcomm-2.11.0-" + arch);
            Path dllPath = baseDir.resolve("Windows").resolve(arch).resolve("jSerialComm.dll");
            Files.createDirectories(dllPath.getParent());
            byte[] dllBytes = in.readAllBytes();
            if (!Files.exists(dllPath) || Files.size(dllPath) != dllBytes.length) {
                if (Files.exists(dllPath)) {
                    dllPath.toFile().setWritable(true);
                }
                Path tmpFile = dllPath.resolveSibling("jSerialComm.dll.tmp");
                Files.write(tmpFile, dllBytes);
                Files.move(tmpFile, dllPath, StandardCopyOption.REPLACE_EXISTING);
            }
            System.setProperty("jSerialComm.library.path", baseDir.toAbsolutePath().toString());
        } catch (Exception ignored) {
        }
    }

    public List<String> listPorts() {
        ensureNativeLibraryPrepared();
        List<String> names = new ArrayList<>();
        try {
            SerialPort[] ports = SerialPort.getCommPorts();
            for (SerialPort p : ports) {
                names.add(p.getSystemPortName());
            }
        } catch (Throwable t) {
            System.err.println("Warning: jSerialComm unavailable (" + t.getMessage() + ")");
        }
        return names;
    }

    public synchronized void connect(String portName, int baudRate) throws IOException {
        ensureNativeLibraryPrepared();
        disconnect();
        SerialPort port;
        try {
            port = SerialPort.getCommPort(portName);
            port.setBaudRate(baudRate);
            port.setNumDataBits(8);
            port.setNumStopBits(SerialPort.ONE_STOP_BIT);
            port.setParity(SerialPort.NO_PARITY);
            port.setComPortTimeouts(SerialPort.TIMEOUT_READ_SEMI_BLOCKING, 1000, 0);

            if (!port.openPort()) {
                throw new IOException("Could not open serial port: " + portName);
            }
        } catch (IOException e) {
            throw e;
        } catch (Throwable t) {
            throw new IOException("Serial driver error: " + t.getMessage(), t);
        }

        activePort = port;
        running = true;
        readerThread = new Thread(() -> readLoop(port), "esp32-serial-reader");
        readerThread.setDaemon(true);
        readerThread.start();
        dispatchLine("STATUS:CONNECTED:" + portName);
    }

    public synchronized void disconnect() {
        running = false;
        if (activePort != null) {
            try {
                activePort.closePort();
            } catch (Exception ignored) {
            }
            activePort = null;
            dispatchLine("STATUS:DISCONNECTED");
        }
        if (readerThread != null) {
            readerThread.interrupt();
            readerThread = null;
        }
    }

    public synchronized boolean isConnected() {
        return activePort != null && activePort.isOpen() && running;
    }

    public synchronized boolean sendLine(String line) {
        if (line == null || activePort == null || !activePort.isOpen() || !running) {
            return false;
        }
        try {
            byte[] data = (line.trim() + "\n").getBytes(StandardCharsets.UTF_8);
            int written = activePort.writeBytes(data, data.length);
            return written == data.length;
        } catch (Exception ignored) {
            return false;
        }
    }

    public void addListener(DeviceListener listener) {
        if (listener != null) {
            listeners.addIfAbsent(listener);
        }
    }

    public void removeListener(DeviceListener listener) {
        listeners.remove(listener);
    }

    private void readLoop(SerialPort port) {
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(port.getInputStream(), StandardCharsets.UTF_8))) {
            while (running && port.isOpen()) {
                try {
                    String line = reader.readLine();
                    if (line == null) {
                        break;
                    }
                    dispatchLine(line);
                } catch (IOException ex) {
                    if (running && !port.isOpen()) {
                        dispatchLine("STATUS:READ_ERROR:" + ex.getMessage());
                        break;
                    }
                }
            }
        } catch (Exception ex) {
            if (running) {
                dispatchLine("STATUS:STREAM_CLOSED:" + ex.getMessage());
            }
        } finally {
            handleUnexpectedDisconnect(port);
        }
    }

    private synchronized void handleUnexpectedDisconnect(SerialPort port) {
        if (running && activePort == port) {
            running = false;
            try {
                port.closePort();
            } catch (Exception ignored) {
            }
            activePort = null;
            readerThread = null;
            dispatchLine("STATUS:DISCONNECTED");
        }
    }

    public void dispatchLine(String rawLine) {
        if (rawLine == null) {
            return;
        }
        String line = rawLine.trim();
        if (line.isEmpty()) {
            return;
        }

        if (line.startsWith("RFID:")) {
            String uid = line.substring(5).trim().toUpperCase();
            if (!uid.isEmpty()) {
                notifyListeners(listener -> listener.onCardScanned(uid));
            }
        } else if (line.startsWith("HR:")) {
            String val = line.substring(3).trim();
            try {
                int bpm = Integer.parseInt(val);
                notifyListeners(listener -> listener.onHeartRate(bpm));
            } catch (NumberFormatException ignored) {
            }
        } else if (line.startsWith("STATUS:")) {
            String status = line.substring(7).trim();
            notifyListeners(listener -> listener.onStatus(status));
        } else {
            notifyListeners(listener -> listener.onStatus(line));
        }
    }

    private void notifyListeners(Consumer<DeviceListener> callback) {
        for (DeviceListener listener : listeners) {
            try {
                callback.accept(listener);
            } catch (RuntimeException ex) {
                System.err.println("Device listener failed: " + ex.getMessage());
            }
        }
    }
}
