package com.clinic.hardware;

/**
 * Observer interface for ESP32 serial events (RC522 RFID and MAX30102 heart
 * rate).
 */
public interface DeviceListener {
    default void onCardScanned(String uid) {
    }

    default void onHeartRate(int bpm) {
    }

    default void onStatus(String status) {
    }
}
