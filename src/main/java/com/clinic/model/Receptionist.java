package com.clinic.model;

import java.util.EnumSet;
import java.util.Set;

public class Receptionist extends User {
    private static final Set<Permission> PERMISSIONS = EnumSet.of(
            Permission.MANAGE_PATIENTS,
            Permission.MANAGE_APPOINTMENTS,
            Permission.MANAGE_BILLING,
            Permission.RFID_LOOKUP,
            Permission.MEASURE_HEART_RATE
    );

    @Override
    public Role getRole() {
        return Role.RECEPTIONIST;
    }

    @Override
    public Set<Permission> getPermissions() {
        return PERMISSIONS;
    }
}
