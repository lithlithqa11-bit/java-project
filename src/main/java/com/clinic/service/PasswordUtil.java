package com.clinic.service;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;

/** Password hashing and verification using PBKDF2WithHmacSHA256. */
public final class PasswordUtil {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final int ITERATIONS = 310_000;
    private static final int KEY_BITS = 256;

    private PasswordUtil() { }

    public static String generateSalt() {
        byte[] bytes = new byte[16];
        RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    public static String hash(String password, String saltHex) {
        if (password == null || saltHex == null) throw new IllegalArgumentException("Password and salt are required.");
        byte[] salt = HexFormat.of().parseHex(saltHex);
        PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, ITERATIONS, KEY_BITS);
        try {
            byte[] derived = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return "pbkdf2$" + ITERATIONS + "$" + HexFormat.of().formatHex(derived);
        } catch (Exception e) {
            throw new IllegalStateException("PBKDF2 password hashing is unavailable", e);
        } finally {
            spec.clearPassword();
        }
    }

    public static boolean verify(String password, String saltHex, String expectedHash) {
        if (password == null || saltHex == null || expectedHash == null || !expectedHash.startsWith("pbkdf2$")) {
            return false;
        }
        try {
            String[] parts = expectedHash.split("\\$", 3);
            if (parts.length != 3) return false;
            int iterations = Integer.parseInt(parts[1]);
            if (iterations < 100_000 || iterations > 2_000_000) return false;
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), HexFormat.of().parseHex(saltHex), iterations, KEY_BITS);
            try {
                byte[] actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
                return MessageDigest.isEqual(actual, HexFormat.of().parseHex(parts[2]));
            } finally {
                spec.clearPassword();
            }
        } catch (Exception e) {
            return false;
        }
    }
}
