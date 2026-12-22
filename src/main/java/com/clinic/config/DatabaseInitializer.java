package com.clinic.config;

import com.clinic.service.PasswordUtil;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.stream.Collectors;

public final class DatabaseInitializer {
    private DatabaseInitializer() {
    }

    public static int init() throws SQLException {
        ensureDatabaseExists();
        Connection conn = DatabaseConnection.getInstance().getConnection();
        runSchema(conn);
        return seedInitialData(conn);
    }

    private static void ensureDatabaseExists() throws SQLException {
        AppConfig cfg = AppConfig.getInstance();
        String dbName = cfg.getDbName();
        if (!dbName.matches("[a-zA-Z0-9_]+")) {
            throw new SQLException("Invalid database name in config.properties: " + dbName);
        }

        try (Connection adminConn = DriverManager.getConnection(
                cfg.getJdbcUrl("postgres"), cfg.getDbUser(), cfg.getDbPassword())) {
            boolean exists;
            try (PreparedStatement ps = adminConn.prepareStatement(
                    "SELECT 1 FROM pg_database WHERE datname = ?")) {
                ps.setString(1, dbName);
                try (ResultSet rs = ps.executeQuery()) {
                    exists = rs.next();
                }
            }
            if (!exists) {
                try (Statement st = adminConn.createStatement()) {
                    st.executeUpdate("CREATE DATABASE \"" + dbName + "\"");
                }
            }
        }
    }

    private static void runSchema(Connection conn) throws SQLException {
        String sql = loadSchemaResource();
        String[] statements = sql.split(";");
        try (Statement st = conn.createStatement()) {
            for (String raw : statements) {
                String stmt = raw.trim();
                if (!stmt.isEmpty()) {
                    st.execute(stmt);
                }
            }
        }
    }

    private static String loadSchemaResource() throws SQLException {
        try (InputStream in = DatabaseInitializer.class.getResourceAsStream("/schema.sql")) {
            if (in == null) {
                throw new SQLException("schema.sql not found on classpath");
            }
            try (BufferedReader br = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                return br.lines().collect(Collectors.joining("\n"));
            }
        } catch (IOException e) {
            throw new SQLException("Failed to read schema.sql", e);
        }
    }

    private static int seedInitialData(Connection conn) throws SQLException {
        int userCount;
        try (Statement st = conn.createStatement();
             ResultSet rs = st.executeQuery("SELECT COUNT(*) FROM users")) {
            rs.next();
            userCount = rs.getInt(1);
        }

        if (userCount == 0) {
            insertUser(conn, "admin", "admin123", "System Administrator", "ADMIN", null, BigDecimal.ZERO);
            insertUser(conn, "reception", "rec123", "Reception Desk", "RECEPTIONIST", null, BigDecimal.ZERO);
            insertUser(conn, "doctor", "doc123", "Dr. Ahmed Ali", "DOCTOR", "General", new BigDecimal("25000"));
            userCount = 3;
        }

        return userCount;
    }

    private static void insertUser(Connection conn, String username, String password, String fullName,
                                   String role, String specialty, BigDecimal fee) throws SQLException {
        String salt = PasswordUtil.generateSalt();
        String hash = PasswordUtil.hash(password, salt);
        String sql = "INSERT INTO users (username, password_hash, salt, full_name, role, specialty, consultation_fee, active) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, TRUE)";
        try (PreparedStatement ps = conn.prepareStatement(sql)) {
            ps.setString(1, username);
            ps.setString(2, hash);
            ps.setString(3, salt);
            ps.setString(4, fullName);
            ps.setString(5, role);
            ps.setString(6, specialty);
            ps.setBigDecimal(7, fee);
            ps.executeUpdate();
        }
    }
}
