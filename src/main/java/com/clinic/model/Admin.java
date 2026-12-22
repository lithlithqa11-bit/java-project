package com.clinic.model;

import java.util.EnumSet;
import java.util.Set;

public class Admin extends User {
    private static final Set<Permission> PERMISSIONS = EnumSet.allOf(Permission.class);

    @Override
    public Role getRole() {
        return Role.ADMIN;
    }

    @Override
    public Set<Permission> getPermissions() {
        return PERMISSIONS;
    }
}
