package com.clinic.config;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Singleton managing the PostgreSQL JDBC connection.
 */
public final class DatabaseConnection {
    private static DatabaseConnection instance;
    private final ThreadLocal<Connection> connections = new ThreadLocal<>();
    private final ThreadLocal<Long> lastValidatedAt = new ThreadLocal<>();
    private final Set<Connection> openConnections = ConcurrentHashMap.newKeySet();

    private DatabaseConnection() {
    }

    public static synchronized DatabaseConnection getInstance() {
        if (instance == null) {
            instance = new DatabaseConnection();
        }
        return instance;
    }

    public Connection getConnection() throws SQLException {
        Connection connection = connections.get();
        long now = System.currentTimeMillis();
        Long lastCheck = lastValidatedAt.get();
        boolean needsValidation = (lastCheck == null || (now - lastCheck) > 15_000L);
        if (connection == null || connection.isClosed() || (needsValidation && !connection.isValid(1))) {
            AppConfig cfg = AppConfig.getInstance();
            connection = DriverManager.getConnection(cfg.getJdbcUrl(), cfg.getDbUser(), cfg.getDbPassword());
            connections.set(connection);
            openConnections.add(connection);
            lastValidatedAt.set(now);
        } else if (needsValidation) {
            lastValidatedAt.set(now);
        }
        return connection;
    }

    public void closeAll() {
        for (Connection connection : openConnections) {
            try {
                connection.close();
            } catch (SQLException ignored) {
            }
        }
        openConnections.clear();
        connections.remove();
        lastValidatedAt.remove();
    }
}
