package com.clinic.dao;

import com.clinic.model.VitalSign;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;

public class VitalSignDao extends BaseDao<VitalSign> {

    private static final String BASE_SELECT =
            "SELECT v.*, p.full_name AS patient_name, u.full_name AS measured_by_name "
            + "FROM vital_signs v "
            + "LEFT JOIN patients p ON v.patient_id = p.id "
            + "LEFT JOIN users u ON v.measured_by = u.id ";

    @Override
    public VitalSign findById(int id) throws SQLException {
        return queryOne(BASE_SELECT + "WHERE v.id = ?", id);
    }

    @Override
    public List<VitalSign> findAll() throws SQLException {
        return findRecent(100);
    }

    public List<VitalSign> findRecent(int limit) throws SQLException {
        return queryList(BASE_SELECT + "ORDER BY v.measured_at DESC LIMIT ?", limit);
    }

    public List<VitalSign> findByPatient(int patientId) throws SQLException {
        return queryList(BASE_SELECT + "WHERE v.patient_id = ? ORDER BY v.measured_at DESC", patientId);
    }

    @Override
    public void insert(VitalSign v) throws SQLException {
        String sql = "INSERT INTO vital_signs (patient_id, heart_rate, measured_by) VALUES (?, ?, ?)";
        v.setId(executeInsert(sql, v.getPatientId(), v.getHeartRate(), v.getMeasuredBy()));
    }

    @Override
    public void update(VitalSign v) throws SQLException {
        String sql = "UPDATE vital_signs SET patient_id = ?, heart_rate = ?, measured_by = ? WHERE id = ?";
        executeUpdate(sql, v.getPatientId(), v.getHeartRate(), v.getMeasuredBy(), v.getId());
    }

    @Override
    public void delete(int id) throws SQLException {
        executeUpdate("DELETE FROM vital_signs WHERE id = ?", id);
    }

    @Override
    protected VitalSign map(ResultSet rs) throws SQLException {
        VitalSign v = new VitalSign();
        v.setId(rs.getInt("id"));
        v.setPatientId(getNullableInt(rs, "patient_id"));
        v.setPatientName(rs.getString("patient_name"));
        v.setHeartRate(rs.getInt("heart_rate"));
        v.setMeasuredBy(getNullableInt(rs, "measured_by"));
        v.setMeasuredByName(rs.getString("measured_by_name"));
        v.setMeasuredAt(getLocalDateTime(rs, "measured_at"));
        return v;
    }
}
