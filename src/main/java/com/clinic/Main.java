package com.clinic;

import com.clinic.api.ClinicApiServer;
import com.clinic.config.DatabaseConnection;
import com.clinic.config.DatabaseInitializer;

import java.awt.Desktop;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.CountDownLatch;

/** Entry point for the Clinic Management System (local Java server + Web UI). */
public final class Main {
    private Main() { }

    public static void main(String[] args) {
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            ClinicApiServer.stop();
            DatabaseConnection.getInstance().closeAll();
        }, "application-cleanup"));

        String mode = args != null && args.length > 0 ? args[0] : "--ui";
        if ("--check".equals(mode)) {
            try {
                int userCount = DatabaseInitializer.init();
                System.out.println("DB OK: " + userCount + " users");
                return;
            } catch (Exception ex) {
                System.err.println("DB CHECK FAILED: " + ex.getMessage());
                System.exit(1);
                return;
            }
        }

        try {
            DatabaseInitializer.init();
            ClinicApiServer.start();
            if (!"--api".equals(mode)) {
                int port = Integer.parseInt(System.getProperty("clinic.api.port", "8765"));
                openAppWindow("http://127.0.0.1:" + port + "/");
            }
            new CountDownLatch(1).await();
        } catch (Exception ex) {
            System.err.println("START FAILED: " + ex.getMessage());
            System.exit(1);
        }
    }

    private static void openAppWindow(String url) {
        List<String> browsers = List.of(
                "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
                "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
                "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
                "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"
        );
        for (String exe : browsers) {
            if (Files.exists(Path.of(exe))) {
                try {
                    new ProcessBuilder(exe, "--app=" + url).start();
                    return;
                } catch (Exception ignored) { }
            }
        }
        try {
            if (Desktop.isDesktopSupported() && Desktop.getDesktop().isSupported(Desktop.Action.BROWSE)) {
                Desktop.getDesktop().browse(URI.create(url));
                return;
            }
        } catch (Exception ignored) { }
        System.out.println("Open in browser: " + url);
    }
}
