package com.clinic.dao;

import com.clinic.model.Appointment;
import com.clinic.model.AppointmentStatus;

import java.sql.Connection;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class AppointmentDao extends BaseDao<Appointment> {

    private static final String BASE_SELECT =
            "SELECT a.*, p.full_name AS patient_name, u.full_name AS doctor_name "
            + "FROM appointments a "
            + "JOIN patients p ON a.patient_id = p.id "
            + "JOIN users u ON a.doctor_id = u.id ";

    private static final String QUEUE_ORDER =
            "ORDER BY CASE WHEN a.status = 'IN_PROGRESS' THEN 0 ELSE 1 END, "
            + "CASE a.priority WHEN 'EMERGENCY' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END, "
            + "a.checked_in_at, a.id";

    @Override
    public Appointment findById(int id) throws SQLException {
        return queryOne(BASE_SELECT + "WHERE a.id = ?", id);
    }

    @Override
    public List<Appointment> findAll() throws SQLException {
        return queryList(BASE_SELECT + "ORDER BY a.appointment_time DESC");
    }

    public List<Appointment> findByDate(LocalDate date) throws SQLException {
        return queryList(BASE_SELECT + "WHERE DATE(a.appointment_time) = ? ORDER BY a.appointment_time", date);
    }

    public List<Appointment> findWaitingQueue() throws SQLException {
        return queryList(BASE_SELECT + "WHERE a.status IN ('WAITING', 'IN_PROGRESS') "
                + "AND DATE(a.checked_in_at) = CURRENT_DATE " + QUEUE_ORDER);
    }

    public List<Appointment> findWaitingQueueByDoctor(int doctorId) throws SQLException {
        return queryList(BASE_SELECT + "WHERE a.doctor_id = ? AND a.status IN ('WAITING', 'IN_PROGRESS') "
                + "AND DATE(a.checked_in_at) = CURRENT_DATE " + QUEUE_ORDER, doctorId);
    }

    public int countWaitingToday() throws SQLException {
        return queryInt("SELECT COUNT(*) FROM appointments WHERE status IN ('WAITING', 'IN_PROGRESS') "
                + "AND DATE(checked_in_at) = CURRENT_DATE");
    }

    public int countUrgentWaitingToday() throws SQLException {
        return queryInt("SELECT COUNT(*) FROM appointments WHERE status IN ('WAITING', 'IN_PROGRESS') "
                + "AND DATE(checked_in_at) = CURRENT_DATE AND priority IN ('URGENT', 'EMERGENCY')");
    }

    public int countByMonth(LocalDate start, LocalDate end) throws SQLException {
        return queryInt("SELECT COUNT(*) FROM appointments WHERE appointment_time >= ? AND appointment_time < ?",
                start.atStartOfDay(), end.atStartOfDay());
    }

    public int countCompletedByMonth(LocalDate start, LocalDate end) throws SQLException {
        return queryInt("SELECT COUNT(*) FROM appointments WHERE status = 'COMPLETED' AND appointment_time >= ? AND appointment_time < ?",
                start.atStartOfDay(), end.atStartOfDay());
    }

    public Map<LocalDate, Integer> countByDayRange(LocalDate start, LocalDate end) throws SQLException {
        String sql = "SELECT DATE(appointment_time) AS d, COUNT(*) AS c FROM appointments "
                + "WHERE appointment_time >= ? AND appointment_time < ? GROUP BY d ORDER BY d";
        Map<LocalDate, Integer> result = new LinkedHashMap<>();
        try (PreparedStatement ps = conn().prepareStatement(sql)) {
            ps.setTimestamp(1, java.sql.Timestamp.valueOf(start.atStartOfDay()));
            ps.setTimestamp(2, java.sql.Timestamp.valueOf(end.atStartOfDay()));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Date d = rs.getDate("d");
                    if (d != null) result.put(d.toLocalDate(), rs.getInt("c"));
                }
            }
        }
        return result;
    }

    public List<Map<String, Object>> doctorStats(LocalDate start, LocalDate end) throws SQLException {
        String sql = "SELECT u.full_name, u.specialty, u.consultation_fee, "
                + "COUNT(a.id) AS total_appts, "
                + "COUNT(a.id) FILTER (WHERE a.status = 'COMPLETED') AS completed_appts "
                + "FROM users u LEFT JOIN appointments a ON a.doctor_id = u.id "
                + "AND a.appointment_time >= ? AND a.appointment_time < ? "
                + "WHERE u.role = 'DOCTOR' GROUP BY u.id ORDER BY completed_appts DESC, u.full_name";
        List<Map<String, Object>> rows = new ArrayList<>();
        try (PreparedStatement ps = conn().prepareStatement(sql)) {
            ps.setTimestamp(1, java.sql.Timestamp.valueOf(start.atStartOfDay()));
            ps.setTimestamp(2, java.sql.Timestamp.valueOf(end.atStartOfDay()));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("name", rs.getString("full_name"));
                    m.put("specialty", rs.getString("specialty"));
                    m.put("fee", rs.getBigDecimal("consultation_fee"));
                    m.put("total", rs.getInt("total_appts"));
                    m.put("completed", rs.getInt("completed_appts"));
                    rows.add(m);
                }
            }
        }
        return rows;
    }

    public Appointment callNext() throws SQLException {
        Connection c = conn();
        boolean previousAutoCommit = c.getAutoCommit();
        Integer appointmentId = null;
        try {
            c.setAutoCommit(false);
            String select = "SELECT id FROM appointments WHERE status = 'WAITING' "
                    + "AND DATE(checked_in_at) = CURRENT_DATE "
                    + "ORDER BY CASE priority WHEN 'EMERGENCY' THEN 0 WHEN 'URGENT' THEN 1 ELSE 2 END, "
                    + "checked_in_at, id LIMIT 1 FOR UPDATE SKIP LOCKED";
            try (PreparedStatement ps = c.prepareStatement(select); ResultSet rs = ps.executeQuery()) {
                if (rs.next()) appointmentId = rs.getInt(1);
            }
            if (appointmentId == null) {
                c.commit();
                return null;
            }
            try (PreparedStatement ps = c.prepareStatement(
                    "UPDATE appointments SET status = 'IN_PROGRESS' WHERE id = ? AND status = 'WAITING'")) {
                ps.setInt(1, appointmentId);
                if (ps.executeUpdate() != 1) throw new SQLException("تعذر استدعاء الموعد التالي.");
            }
            c.commit();
        } catch (SQLException ex) {
            try { c.rollback(); } catch (SQLException ignored) { }
            throw ex;
        } finally {
            try { c.setAutoCommit(previousAutoCommit); } catch (SQLException ignored) { }
        }
        return findById(appointmentId);
    }

    public List<Appointment> findByDoctorAndDate(int doctorId, LocalDate date) throws SQLException {
        return queryList(BASE_SELECT + "WHERE a.doctor_id = ? AND DATE(a.appointment_time) = ? "
                + "ORDER BY a.appointment_time", doctorId, date);
    }

    public List<Appointment> findByPatient(int patientId) throws SQLException {
        return queryList(BASE_SELECT + "WHERE a.patient_id = ? ORDER BY a.appointment_time DESC", patientId);
    }

    public int countByDate(LocalDate date) throws SQLException {
        return queryInt("SELECT COUNT(*) FROM appointments WHERE DATE(appointment_time) = ?", date);
    }

    @Override
    public void insert(Appointment a) throws SQLException {
        String sql = "INSERT INTO appointments (patient_id, doctor_id, appointment_time, status, checked_in_at, priority, reason, diagnosis, treatment_notes, created_by) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        a.setId(executeInsert(sql,
                a.getPatientId(), a.getDoctorId(), a.getAppointmentTime(), a.getStatus().name(),
                a.getCheckedInAt(), a.getPriority() != null ? a.getPriority() : "NORMAL",
                a.getReason(), a.getDiagnosis(), a.getTreatmentNotes(), a.getCreatedBy()));
    }

    @Override
    public void update(Appointment a) throws SQLException {
        String sql = "UPDATE appointments SET patient_id = ?, doctor_id = ?, appointment_time = ?, "
                + "status = ?, priority = ?, reason = ?, diagnosis = ?, treatment_notes = ? WHERE id = ?";
        executeUpdate(sql,
                a.getPatientId(), a.getDoctorId(), a.getAppointmentTime(), a.getStatus().name(),
                a.getPriority() != null ? a.getPriority() : "NORMAL",
                a.getReason(), a.getDiagnosis(), a.getTreatmentNotes(), a.getId());
    }

    @Override
    public void delete(int id) throws SQLException {
        executeUpdate("DELETE FROM appointments WHERE id = ?", id);
    }

    @Override
    protected Appointment map(ResultSet rs) throws SQLException {
        Appointment a = new Appointment();
        a.setId(rs.getInt("id"));
        a.setPatientId(rs.getInt("patient_id"));
        a.setPatientName(rs.getString("patient_name"));
        a.setDoctorId(rs.getInt("doctor_id"));
        a.setDoctorName(rs.getString("doctor_name"));
        a.setAppointmentTime(getLocalDateTime(rs, "appointment_time"));
        a.setStatus(AppointmentStatus.valueOf(rs.getString("status")));
        String priority = rs.getString("priority");
        a.setPriority(priority != null ? priority : "NORMAL");
        a.setCheckedInAt(getLocalDateTime(rs, "checked_in_at"));
        a.setReason(rs.getString("reason"));
        a.setDiagnosis(rs.getString("diagnosis"));
        a.setTreatmentNotes(rs.getString("treatment_notes"));
        a.setCreatedBy(getNullableInt(rs, "created_by"));
        a.setCreatedAt(getLocalDateTime(rs, "created_at"));
        return a;
    }
}
