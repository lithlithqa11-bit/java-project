package com.clinic.model;

import java.math.BigDecimal;
import java.util.EnumSet;
import java.util.Set;

public class Doctor extends User {
    private static final Set<Permission> PERMISSIONS = EnumSet.of(
            Permission.VIEW_OWN_APPOINTMENTS,
            Permission.RFID_LOOKUP,
            Permission.MEASURE_HEART_RATE
    );

    private String specialty;
    private BigDecimal consultationFee = BigDecimal.ZERO;

    @Override
    public Role getRole() {
        return Role.DOCTOR;
    }

    @Override
    public Set<Permission> getPermissions() {
        return PERMISSIONS;
    }

    public String getSpecialty() {
        return specialty;
    }

    public void setSpecialty(String specialty) {
        this.specialty = specialty;
    }

    public BigDecimal getConsultationFee() {
        return consultationFee;
    }

    public void setConsultationFee(BigDecimal consultationFee) {
        this.consultationFee = consultationFee != null ? consultationFee : BigDecimal.ZERO;
    }

    @Override
    public String toString() {
        String spec = (specialty != null && !specialty.isBlank()) ? " - " + specialty : "";
        return (getFullName() != null ? getFullName() : getUsername()) + spec;
    }
}
