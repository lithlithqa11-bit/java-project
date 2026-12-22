package com.clinic.model;

import java.time.LocalDateTime;

public class VitalSign {
    private int id;
    private Integer patientId;
    private String patientName;
    private int heartRate;
    private Integer measuredBy;
    private String measuredByName;
    private LocalDateTime measuredAt;

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
    }

    public Integer getPatientId() {
        return patientId;
    }

    public void setPatientId(Integer patientId) {
        this.patientId = patientId;
    }

    public String getPatientName() {
        return patientName;
    }

    public void setPatientName(String patientName) {
        this.patientName = patientName;
    }

    public int getHeartRate() {
        return heartRate;
    }

    public void setHeartRate(int heartRate) {
        this.heartRate = heartRate;
    }

    public Integer getMeasuredBy() {
        return measuredBy;
    }

    public void setMeasuredBy(Integer measuredBy) {
        this.measuredBy = measuredBy;
    }

    public String getMeasuredByName() {
        return measuredByName;
    }

    public void setMeasuredByName(String measuredByName) {
        this.measuredByName = measuredByName;
    }

    public LocalDateTime getMeasuredAt() {
        return measuredAt;
    }

    public void setMeasuredAt(LocalDateTime measuredAt) {
        this.measuredAt = measuredAt;
    }
}
