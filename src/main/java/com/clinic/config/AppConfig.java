package com.clinic.config;

import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

public class AppConfig {
    private static final AppConfig INSTANCE = new AppConfig();
    private final Properties props = new Properties();

    private AppConfig() {
        Path path = Path.of("config.properties");
        if (Files.exists(path)) {
            try (InputStream in = new FileInputStream(path.toFile())) {
                props.load(in);
            } catch (IOException e) {
                System.err.println("Warning: could not read config.properties: " + e.getMessage());
            }
        }
    }

    public static AppConfig getInstance() {
        return INSTANCE;
    }

    public String getDbHost() {
        return props.getProperty("db.host", "localhost").trim();
    }

    public int getDbPort() {
        try {
            return Integer.parseInt(props.getProperty("db.port", "5432").trim());
        } catch (NumberFormatException e) {
            return 5432;
        }
    }

    public String getDbName() {
        return props.getProperty("db.name", "clinic_db").trim();
    }

    public String getDbUser() {
        return props.getProperty("db.user", "postgres").trim();
    }

    public String getDbPassword() {
        String envPassword = System.getenv("CLINIC_DB_PASSWORD");
        return envPassword != null ? envPassword : props.getProperty("db.password", "");
    }

    public String getSerialPort() {
        return props.getProperty("serial.port", "COM3").trim();
    }

    public int getSerialBaud() {
        try {
            return Integer.parseInt(props.getProperty("serial.baud", "115200").trim());
        } catch (NumberFormatException e) {
            return 115200;
        }
    }

    public String getJdbcUrl(String databaseName) {
        return String.format("jdbc:postgresql://%s:%d/%s", getDbHost(), getDbPort(), databaseName);
    }

    public String getJdbcUrl() {
        return getJdbcUrl(getDbName());
    }
}
