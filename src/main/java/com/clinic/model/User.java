package com.clinic.model;

import java.time.LocalDateTime;
import java.util.Set;

/**
 * Abstract base class representing a system user.
 * Demonstrates inheritance, encapsulation, and polymorphism via role-specific permissions.
 */
public abstract class User {
    private int id;
    private String username;
    private String passwordHash;
    private String salt;
    private String fullName;
    private boolean active = true;
    private LocalDateTime createdAt;

    public abstract Role getRole();

    public abstract Set<Permission> getPermissions();

    public boolean hasPermission(Permission permission) {
        return getPermissions().contains(permission);
    }

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public void setPasswordHash(String passwordHash) {
        this.passwordHash = passwordHash;
    }

    public String getSalt() {
        return salt;
    }

    public void setSalt(String salt) {
        this.salt = salt;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    @Override
    public String toString() {
        return fullName != null ? fullName + " (" + getRole() + ")" : username;
    }
}
