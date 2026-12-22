package com.clinic.dao;

import com.clinic.model.Doctor;
import com.clinic.model.Role;
import com.clinic.model.User;
import com.clinic.model.UserFactory;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;

public class UserDao extends BaseDao<User> {

    @Override
    public User findById(int id) throws SQLException {
        return queryOne("SELECT * FROM users WHERE id = ?", id);
    }

    public User findByUsername(String username) throws SQLException {
        return queryOne("SELECT * FROM users WHERE username = ?", username);
    }

    @Override
    public List<User> findAll() throws SQLException {
        return queryList("SELECT * FROM users ORDER BY id");
    }

    public List<Doctor> findDoctors() throws SQLException {
        return queryList("SELECT * FROM users WHERE role = 'DOCTOR' AND active = TRUE ORDER BY full_name")
                .stream().map(u -> (Doctor) u).toList();
    }

    @Override
    public void insert(User user) throws SQLException {
        String sql = "INSERT INTO users (username, password_hash, salt, full_name, role, specialty, consultation_fee, active) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        String specialty = user instanceof Doctor doc ? doc.getSpecialty() : null;
        BigDecimal fee = user instanceof Doctor doc ? doc.getConsultationFee() : BigDecimal.ZERO;
        user.setId(executeInsert(sql,
                user.getUsername(), user.getPasswordHash(), user.getSalt(), user.getFullName(),
                user.getRole().name(), specialty, fee, user.isActive()));
    }

    @Override
    public void update(User user) throws SQLException {
        String sql = "UPDATE users SET username = ?, password_hash = ?, salt = ?, full_name = ?, "
                + "role = ?, specialty = ?, consultation_fee = ?, active = ? WHERE id = ?";
        String specialty = user instanceof Doctor doc ? doc.getSpecialty() : null;
        BigDecimal fee = user instanceof Doctor doc ? doc.getConsultationFee() : BigDecimal.ZERO;
        executeUpdate(sql,
                user.getUsername(), user.getPasswordHash(), user.getSalt(), user.getFullName(),
                user.getRole().name(), specialty, fee, user.isActive(), user.getId());
    }

    @Override
    public void delete(int id) throws SQLException {
        executeUpdate("DELETE FROM users WHERE id = ?", id);
    }

    @Override
    protected User map(ResultSet rs) throws SQLException {
        Role role = Role.valueOf(rs.getString("role"));
        User user = UserFactory.create(role);
        user.setId(rs.getInt("id"));
        user.setUsername(rs.getString("username"));
        user.setPasswordHash(rs.getString("password_hash"));
        user.setSalt(rs.getString("salt"));
        user.setFullName(rs.getString("full_name"));
        user.setActive(rs.getBoolean("active"));
        user.setCreatedAt(getLocalDateTime(rs, "created_at"));
        if (user instanceof Doctor doc) {
            doc.setSpecialty(rs.getString("specialty"));
            doc.setConsultationFee(rs.getBigDecimal("consultation_fee"));
        }
        return user;
    }
}
