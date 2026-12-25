package com.clinic.dao;

import com.clinic.model.Invoice;
import com.clinic.model.InvoiceStatus;

import java.math.BigDecimal;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class InvoiceDao extends BaseDao<Invoice> {

    private static final String BASE_SELECT =
            "SELECT i.*, p.full_name AS patient_name "
            + "FROM invoices i JOIN patients p ON i.patient_id = p.id ";

    @Override
    public Invoice findById(int id) throws SQLException {
        return queryOne(BASE_SELECT + "WHERE i.id = ?", id);
    }

    @Override
    public List<Invoice> findAll() throws SQLException {
        return queryList(BASE_SELECT + "ORDER BY i.created_at DESC");
    }

    public List<Invoice> findUnpaid() throws SQLException {
        return queryList(BASE_SELECT + "WHERE i.status = 'UNPAID' ORDER BY i.created_at DESC");
    }

    public List<Invoice> findByPatient(int patientId) throws SQLException {
        return queryList(BASE_SELECT + "WHERE i.patient_id = ? ORDER BY i.created_at DESC", patientId);
    }

    public void markPaid(int invoiceId) throws SQLException {
        executeUpdate("UPDATE invoices SET status = 'PAID', paid_at = now() WHERE id = ?", invoiceId);
    }

    public BigDecimal sumByStatus(InvoiceStatus status) throws SQLException {
        return queryDecimal("SELECT COALESCE(SUM(amount), 0) FROM invoices WHERE status = ?", status.name());
    }

    public BigDecimal sumByStatusInRange(InvoiceStatus status, LocalDate start, LocalDate end) throws SQLException {
        String col = status == InvoiceStatus.PAID ? "COALESCE(paid_at, created_at)" : "created_at";
        return queryDecimal("SELECT COALESCE(SUM(amount), 0) FROM invoices WHERE status = ? AND "
                + col + " >= ? AND " + col + " < ?", status.name(), start.atStartOfDay(), end.atStartOfDay());
    }

    public BigDecimal sumPaidToday() throws SQLException {
        return queryDecimal("SELECT COALESCE(SUM(amount), 0) FROM invoices "
                + "WHERE status = 'PAID' AND DATE(COALESCE(paid_at, created_at)) = CURRENT_DATE");
    }

    public Map<LocalDate, BigDecimal> sumPaidByDay(int days) throws SQLException {
        String sql = "SELECT DATE(COALESCE(paid_at, created_at)) AS d, COALESCE(SUM(amount), 0) AS total "
                + "FROM invoices WHERE status = 'PAID' AND DATE(COALESCE(paid_at, created_at)) >= CURRENT_DATE - ? "
                + "GROUP BY d ORDER BY d";
        Map<LocalDate, BigDecimal> result = new LinkedHashMap<>();
        try (PreparedStatement ps = conn().prepareStatement(sql)) {
            ps.setInt(1, Math.max(0, days - 1));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Date d = rs.getDate("d");
                    if (d != null) {
                        result.put(d.toLocalDate(), rs.getBigDecimal("total"));
                    }
                }
            }
        }
        return result;
    }

    public Map<LocalDate, BigDecimal> sumPaidByDayRange(LocalDate start, LocalDate end) throws SQLException {
        String sql = "SELECT DATE(COALESCE(paid_at, created_at)) AS d, COALESCE(SUM(amount), 0) AS total "
                + "FROM invoices WHERE status = 'PAID' AND COALESCE(paid_at, created_at) >= ? AND COALESCE(paid_at, created_at) < ? "
                + "GROUP BY d ORDER BY d";
        Map<LocalDate, BigDecimal> result = new LinkedHashMap<>();
        try (PreparedStatement ps = conn().prepareStatement(sql)) {
            ps.setTimestamp(1, java.sql.Timestamp.valueOf(start.atStartOfDay()));
            ps.setTimestamp(2, java.sql.Timestamp.valueOf(end.atStartOfDay()));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    Date d = rs.getDate("d");
                    if (d != null) result.put(d.toLocalDate(), rs.getBigDecimal("total"));
                }
            }
        }
        return result;
    }

    @Override
    public void insert(Invoice inv) throws SQLException {
        String sql = "INSERT INTO invoices (patient_id, reference_id, amount, status, description, created_by) "
                + "VALUES (?, ?, ?, ?, ?, ?)";
        inv.setId(executeInsert(sql,
                inv.getPatientId(), inv.getReferenceId(),
                inv.getAmount(), inv.getStatus().name(), inv.getDescription(), inv.getCreatedBy()));
    }

    @Override
    public void update(Invoice inv) throws SQLException {
        String sql = "UPDATE invoices SET patient_id = ?, reference_id = ?, amount = ?, status = ?, description = ? WHERE id = ?";
        executeUpdate(sql,
                inv.getPatientId(), inv.getReferenceId(),
                inv.getAmount(), inv.getStatus().name(), inv.getDescription(), inv.getId());
    }

    @Override
    public void delete(int id) throws SQLException {
        executeUpdate("DELETE FROM invoices WHERE id = ?", id);
    }

    @Override
    protected Invoice map(ResultSet rs) throws SQLException {
        Invoice inv = new Invoice();
        inv.setId(rs.getInt("id"));
        inv.setPatientId(rs.getInt("patient_id"));
        inv.setPatientName(rs.getString("patient_name"));
        inv.setReferenceId(getNullableInt(rs, "reference_id"));
        inv.setAmount(rs.getBigDecimal("amount"));
        inv.setStatus(InvoiceStatus.valueOf(rs.getString("status")));
        inv.setDescription(rs.getString("description"));
        inv.setCreatedBy(getNullableInt(rs, "created_by"));
        inv.setCreatedAt(getLocalDateTime(rs, "created_at"));
        inv.setPaidAt(getLocalDateTime(rs, "paid_at"));
        return inv;
    }
}
