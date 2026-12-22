package com.clinic.service;

import com.clinic.dao.InvoiceDao;
import com.clinic.dao.UserDao;
import com.clinic.model.Appointment;
import com.clinic.model.Doctor;
import com.clinic.model.Invoice;
import com.clinic.model.InvoiceStatus;
import com.clinic.model.InvoiceType;
import com.clinic.model.User;

import java.math.BigDecimal;
import java.sql.SQLException;

public class BillingService {
    private final InvoiceDao invoiceDao = new InvoiceDao();
    private final UserDao userDao = new UserDao();

    public Invoice createConsultationInvoice(Appointment appt, User current) throws SQLException {
        User u = userDao.findById(appt.getDoctorId());
        BigDecimal fee = BigDecimal.ZERO;
        if (u instanceof Doctor doc) {
            fee = doc.getConsultationFee();
        }
        Invoice inv = new Invoice();
        inv.setPatientId(appt.getPatientId());
        inv.setType(InvoiceType.CONSULTATION);
        inv.setReferenceId(appt.getId());
        inv.setAmount(fee);
        inv.setStatus(InvoiceStatus.UNPAID);
        inv.setDescription("Consultation with " + appt.getDoctorName());
        if (current != null) {
            inv.setCreatedBy(current.getId());
        }
        invoiceDao.insert(inv);
        return inv;
    }
}
