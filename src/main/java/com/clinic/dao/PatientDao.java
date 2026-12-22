package com.clinic.dao;

import com.clinic.model.Patient;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;

public class PatientDao extends BaseDao<Patient> {

    @Override
    public Patient findById(int id) throws SQLException {
        return queryOne("SELECT * FROM patients WHERE id = ?", id);
    }

    public Patient findByRfid(String uid) throws SQLException {
        if (uid == null || uid.isBlank()) {
            return null;
        }
        return queryOne("SELECT * FROM patients WHERE UPPER(rfid_uid) = UPPER(?)", uid.trim());
    }

    public List<Patient> search(String text) throws SQLException {
        if (text == null || text.isBlank()) {
            return findAll();
        }
        String like = "%" + text.trim() + "%";
        String sql = "SELECT * FROM patients WHERE full_name ILIKE ? OR national_id ILIKE ? "
                + "OR phone ILIKE ? OR rfid_uid ILIKE ? ORDER BY id DESC";
        return queryList(sql, like, like, like, like);
    }

    @Override
    public List<Patient> findAll() throws SQLException {
        return queryList("SELECT * FROM patients ORDER BY id DESC");
    }

    public int countAll() throws SQLException {
        return queryInt("SELECT COUNT(*) FROM patients");
    }

    @Override
    public void insert(Patient p) throws SQLException {
        String sql = "INSERT INTO patients (full_name, national_id, gender, birth_date, phone, address, blood_type, rfid_uid, notes) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        p.setId(executeInsert(sql,
                p.getFullName(), emptyToNull(p.getNationalId()), emptyToNull(p.getGender()), p.getBirthDate(),
                emptyToNull(p.getPhone()), emptyToNull(p.getAddress()), emptyToNull(p.getBloodType()),
                emptyToNull(p.getRfidUid()), emptyToNull(p.getNotes())));
    }

    @Override
    public void update(Patient p) throws SQLException {
        String sql = "UPDATE patients SET full_name = ?, national_id = ?, gender = ?, birth_date = ?, "
                + "phone = ?, address = ?, blood_type = ?, rfid_uid = ?, notes = ? WHERE id = ?";
        executeUpdate(sql,
                p.getFullName(), emptyToNull(p.getNationalId()), emptyToNull(p.getGender()), p.getBirthDate(),
                emptyToNull(p.getPhone()), emptyToNull(p.getAddress()), emptyToNull(p.getBloodType()),
                emptyToNull(p.getRfidUid()), emptyToNull(p.getNotes()), p.getId());
    }

    private String emptyToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }

    @Override
    public void delete(int id) throws SQLException {
        executeUpdate("DELETE FROM patients WHERE id = ?", id);
    }

    @Override
    protected Patient map(ResultSet rs) throws SQLException {
        Patient p = new Patient();
        p.setId(rs.getInt("id"));
        p.setFullName(rs.getString("full_name"));
        p.setNationalId(rs.getString("national_id"));
        p.setGender(rs.getString("gender"));
        Date dob = rs.getDate("birth_date");
        if (dob != null) {
            p.setBirthDate(dob.toLocalDate());
        }
        p.setPhone(rs.getString("phone"));
        p.setAddress(rs.getString("address"));
        p.setBloodType(rs.getString("blood_type"));
        p.setRfidUid(rs.getString("rfid_uid"));
        p.setNotes(rs.getString("notes"));
        p.setCreatedAt(getLocalDateTime(rs, "created_at"));
        return p;
    }
}
