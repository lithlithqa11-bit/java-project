package com.clinic.model;

/**
 * Factory pattern for creating concrete User subclass instances by Role.
 */
public final class UserFactory {
    private UserFactory() {
    }

    public static User create(Role role) {
        if (role == null) {
            throw new IllegalArgumentException("Role cannot be null");
        }
        return switch (role) {
            case ADMIN -> new Admin();
            case RECEPTIONIST -> new Receptionist();
            case DOCTOR -> new Doctor();
        };
    }
}
