package com.clinic.api;

import com.clinic.config.AppConfig;
import com.clinic.dao.AppointmentDao;
import com.clinic.dao.InvoiceDao;
import com.clinic.dao.PatientDao;
import com.clinic.dao.UserDao;
import com.clinic.dao.VitalSignDao;
import com.clinic.hardware.DeviceListener;
import com.clinic.hardware.Esp32SerialManager;
import com.clinic.model.Appointment;
import com.clinic.model.AppointmentStatus;
import com.clinic.model.Doctor;
import com.clinic.model.Invoice;
import com.clinic.model.InvoiceStatus;
import com.clinic.model.Patient;
import com.clinic.model.Permission;
import com.clinic.model.Role;
import com.clinic.model.User;
import com.clinic.model.UserFactory;
import com.clinic.model.VitalSign;
import com.clinic.service.BillingService;
import com.clinic.service.PasswordUtil;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonParseException;
import com.google.gson.JsonPrimitive;
import com.google.gson.JsonSerializer;
import com.google.gson.ToNumberPolicy;
import com.google.gson.reflect.TypeToken;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Type;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

/** Loopback-only HTTP server hosting the built-in web UI and Clinic REST API. */
public final class ClinicApiServer {
    private static final Type JSON_MAP_TYPE = new TypeToken<Map<String, Object>>() { }.getType();
    private static final Gson GSON = new GsonBuilder()
            .serializeNulls()
            .setObjectToNumberStrategy(ToNumberPolicy.LONG_OR_DOUBLE)
            .registerTypeAdapter(LocalDate.class, (JsonSerializer<LocalDate>) (src, t, c) -> new JsonPrimitive(src.toString()))
            .registerTypeAdapter(LocalDateTime.class, (JsonSerializer<LocalDateTime>) (src, t, c) -> new JsonPrimitive(src.toString()))
            .create();
    private static final Map<String, User> SESSIONS = new ConcurrentHashMap<>();
    private static final UserDao USERS = new UserDao();
    private static final PatientDao PATIENTS = new PatientDao();
    private static final AppointmentDao APPOINTMENTS = new AppointmentDao();
    private static final InvoiceDao INVOICES = new InvoiceDao();
    private static final VitalSignDao VITALS = new VitalSignDao();
    private static final int HR_MIN_VALID = 40;
    private static final int HR_MAX_VALID = 190;
    private static final long HR_WARMUP_MS = 3_000L;
    private static final long HR_DURATION_MS = 15_000L;
    private static final int HR_MIN_SAMPLES = 3;
    private static final Object HR_LOCK = new Object();
    private static boolean hrSessionActive;
    private static boolean hrSessionFinished;
    private static long hrSessionId;
    private static long hrSessionStartedAt;
    private static final List<Integer> HR_SESSION_SAMPLES = new ArrayList<>();
    private static Integer hrSessionResult;
    private static int hrSessionSampleCount;
    private static final AtomicLong DEVICE_SEQ = new AtomicLong(0);
    private static volatile String lastRfidUid;
    private static volatile long lastRfidSeq;
    private static volatile Integer lastHeartRate;
    private static volatile long lastHeartRateSeq;
    private static volatile String lastDeviceStatus = "DISCONNECTED";
    private static volatile String connectedPort;
    private static final DeviceListener DEVICE_LISTENER = new DeviceListener() {
        @Override
        public void onCardScanned(String uid) {
            lastRfidUid = uid;
            lastRfidSeq = DEVICE_SEQ.incrementAndGet();
            try {
                boolean accepted = PATIENTS.findByRfid(uid) != null;
                Esp32SerialManager.getInstance().sendLine(accepted ? "CARD:OK" : "CARD:DENY");
            } catch (SQLException ex) {
                Esp32SerialManager.getInstance().sendLine("CARD:DENY");
            }
        }

        @Override
        public void onHeartRate(int bpm) {
            if (bpm < HR_MIN_VALID || bpm > HR_MAX_VALID) {
                return;
            }
            lastHeartRate = bpm;
            lastHeartRateSeq = DEVICE_SEQ.incrementAndGet();
            recordHeartRateSample(bpm);
        }

        @Override
        public void onStatus(String status) {
            lastDeviceStatus = status;
            if (status != null && status.startsWith("CONNECTED:")) {
                connectedPort = status.substring(10);
            } else if ("DISCONNECTED".equals(status)) {
                connectedPort = null;
                cancelHrSession();
            }
        }
    };
    private static HttpServer server;

    private ClinicApiServer() { }

    public static void start() throws IOException {
        int port = Integer.parseInt(System.getProperty("clinic.api.port", "8765"));
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/api/", ClinicApiServer::handle);
        server.createContext("/", ClinicApiServer::handleStatic);
        server.setExecutor(Executors.newFixedThreadPool(8, r -> {
            Thread thread = new Thread(r, "clinic-api"); thread.setDaemon(true); return thread;
        }));
        server.start();
        Esp32SerialManager mgr = Esp32SerialManager.getInstance();
        mgr.addListener(DEVICE_LISTENER);
        AppConfig cfg = AppConfig.getInstance();
        try {
            if (mgr.listPorts().contains(cfg.getSerialPort())) {
                mgr.connect(cfg.getSerialPort(), cfg.getSerialBaud());
            }
        } catch (Exception ignored) { }
        System.out.println("Clinic API ready at http://127.0.0.1:" + port);
    }

    public static void stop() {
        Esp32SerialManager mgr = Esp32SerialManager.getInstance();
        mgr.removeListener(DEVICE_LISTENER);
        mgr.disconnect();
        if (server != null) server.stop(1);
        SESSIONS.clear();
    }

    private static void handleStatic(HttpExchange x) throws IOException {
        try {
            if (!"GET".equals(x.getRequestMethod())) {
                sendText(x, 405, "Method Not Allowed");
                return;
            }
            String path = x.getRequestURI().getPath();
            String resource;
            String contentType;
            if ("/".equals(path) || "/index.html".equals(path)) {
                resource = "/web/index.html";
                contentType = "text/html; charset=utf-8";
            } else if ("/app.css".equals(path)) {
                resource = "/web/app.css";
                contentType = "text/css; charset=utf-8";
            } else if ("/app.js".equals(path)) {
                resource = "/web/app.js";
                contentType = "application/javascript; charset=utf-8";
            } else {
                sendText(x, 404, "Not Found");
                return;
            }
            try (InputStream in = ClinicApiServer.class.getResourceAsStream(resource)) {
                if (in == null) {
                    sendText(x, 404, "Not Found");
                    return;
                }
                byte[] data = in.readAllBytes();
                x.getResponseHeaders().set("Content-Type", contentType);
                x.getResponseHeaders().set("Cache-Control", "no-store");
                x.sendResponseHeaders(200, data.length);
                x.getResponseBody().write(data);
            }
        } finally {
            x.close();
        }
    }

    private static void handle(HttpExchange x) throws IOException {
        try {
            String method = x.getRequestMethod();
            String path = x.getRequestURI().getPath();
            if (path.equals("/api/login") && method.equals("POST")) { login(x); return; }
            User user = authenticated(x);
            if (path.equals("/api/logout") && method.equals("POST")) { logout(x); return; }
            route(x, user, method, path);
        } catch (ApiError ex) {
            send(x, ex.status, map("error", ex.getMessage()));
        } catch (IllegalArgumentException ex) {
            send(x, 400, map("error", ex.getMessage() == null ? "Invalid request." : ex.getMessage()));
        } catch (IllegalStateException ex) {
            send(x, 409, map("error", ex.getMessage() == null ? "لا يمكن تنفيذ العملية في الحالة الحالية." : ex.getMessage()));
        } catch (SQLException ex) {
            send(x, 409, map("error", ex.getMessage() == null ? "Database request failed." : ex.getMessage()));
        } catch (Exception ex) {
            ex.printStackTrace(System.err);
            send(x, 500, map("error", "تعذر إكمال العملية."));
        } finally {
            x.close();
        }
    }

    private static void login(HttpExchange x) throws Exception {
        Map<String, Object> body = body(x);
        User user = USERS.findByUsername(str(body, "username"));
        String password = str(body, "password");
        if (user == null || !user.isActive() || !PasswordUtil.verify(password, user.getSalt(), user.getPasswordHash())) {
            throw new ApiError(401, "اسم المستخدم أو كلمة المرور غير صحيحة، أو الحساب غير فعال.");
        }
        String token = UUID.randomUUID().toString().replace("-", "") + UUID.randomUUID().toString().replace("-", "");
        SESSIONS.put(token, user);
        send(x, 200, map("access_token", token, "user", userDto(user)));
    }

    private static void logout(HttpExchange x) throws IOException {
        String header = x.getRequestHeaders().getFirst("Authorization");
        if (header != null && header.startsWith("Bearer ")) SESSIONS.remove(header.substring(7));
        send(x, 200, map("ok", true));
    }

    private static User authenticated(HttpExchange x) {
        String header = x.getRequestHeaders().getFirst("Authorization");
        if (header == null || !header.startsWith("Bearer ")) throw new ApiError(401, "يلزم تسجيل الدخول.");
        User user = SESSIONS.get(header.substring(7));
        if (user == null) throw new ApiError(401, "انتهت جلسة الدخول. سجل الدخول مجدداً.");
        return user;
    }

    private static void route(HttpExchange x, User user, String method, String path) throws Exception {
        if (path.equals("/api/dashboard") && method.equals("GET")) { dashboard(x, user); return; }
        if (path.equals("/api/reports/summary") && method.equals("GET")) { reportsSummary(x, user); return; }
        if (path.equals("/api/users")) { users(x, user, method); return; }
        if (path.startsWith("/api/users/")) { userAction(x, user, method, path.substring(11)); return; }
        if (path.equals("/api/patients")) { patients(x, user, method); return; }
        if (path.startsWith("/api/patients/")) { patient(x, user, method, path.substring(14)); return; }
        if (path.equals("/api/appointments")) { appointments(x, user, method); return; }
        if (path.startsWith("/api/appointments/")) { appointmentAction(x, user, method, path.substring(18)); return; }
        if (path.equals("/api/queue/today") && method.equals("GET")) {
            List<Appointment> queue;
            if (user.hasPermission(Permission.MANAGE_APPOINTMENTS)) {
                queue = APPOINTMENTS.findWaitingQueue();
            } else if (user.hasPermission(Permission.VIEW_OWN_APPOINTMENTS)) {
                queue = APPOINTMENTS.findWaitingQueueByDoctor(user.getId());
            } else {
                throw new ApiError(403, "ليس لديك صلاحية لهذه العملية.");
            }
            send(x, 200, queue.stream().map(ClinicApiServer::appointmentDto).toList()); return;
        }
        if (path.equals("/api/queue/next") && method.equals("POST")) {
            require(user, Permission.MANAGE_APPOINTMENTS);
            Appointment next = APPOINTMENTS.callNext(); send(x, 200, next == null ? null : appointmentDto(next)); return;
        }
        if (path.equals("/api/doctors") && method.equals("GET")) {
            List<Map<String, Object>> doctors = new ArrayList<>();
            for (Doctor d : USERS.findDoctors()) doctors.add(map("id", d.getId(), "name", d.getFullName(),
                    "specialty", d.getSpecialty(), "consultationFee", d.getConsultationFee()));
            send(x, 200, doctors); return;
        }
        if (path.equals("/api/invoices")) { invoices(x, user, method); return; }
        if (path.startsWith("/api/invoices/") && path.endsWith("/paid") && method.equals("POST")) {
            require(user, Permission.MANAGE_BILLING);
            int id = intPart(path.substring(14, path.length() - 5));
            INVOICES.markPaid(id); send(x, 200, map("ok", true)); return;
        }
        if (path.startsWith("/api/rfid/") && method.equals("GET")) {
            require(user, Permission.RFID_LOOKUP);
            Patient patient = PATIENTS.findByRfid(URLDecoder.decode(path.substring(10), StandardCharsets.UTF_8));
            send(x, patient == null ? 404 : 200, patient == null ? map("error", "لم يتم العثور على مريض لهذه البطاقة.") : patientDto(patient)); return;
        }
        if (path.equals("/api/device/ports") && method.equals("GET")) {
            require(user, Permission.RFID_LOOKUP);
            Esp32SerialManager mgr = Esp32SerialManager.getInstance();
            AppConfig cfg = AppConfig.getInstance();
            send(x, 200, map("ports", mgr.listPorts(), "defaultPort", cfg.getSerialPort(),
                    "defaultBaud", cfg.getSerialBaud(), "connected", mgr.isConnected(),
                    "port", connectedPort, "status", lastDeviceStatus));
            return;
        }
        if (path.equals("/api/device/connect") && method.equals("POST")) {
            require(user, Permission.RFID_LOOKUP);
            Map<String, Object> b = optionalBody(x);
            AppConfig cfg = AppConfig.getInstance();
            String port = optionalStr(b, "port") != null ? optionalStr(b, "port") : cfg.getSerialPort();
            int baud = b.get("baud") != null ? integer(b, "baud") : cfg.getSerialBaud();
            Esp32SerialManager mgr = Esp32SerialManager.getInstance();
            try {
                mgr.connect(port, baud);
            } catch (IOException ex) {
                throw new ApiError(409, "تعذر الاتصال بالمنفذ " + port + ": " + ex.getMessage());
            }
            send(x, 200, map("connected", mgr.isConnected(), "port", connectedPort, "status", lastDeviceStatus));
            return;
        }
        if (path.equals("/api/device/disconnect") && method.equals("POST")) {
            require(user, Permission.RFID_LOOKUP);
            Esp32SerialManager.getInstance().disconnect();
            cancelHrSession();
            send(x, 200, map("connected", false, "status", lastDeviceStatus));
            return;
        }
        if (path.equals("/api/device/hr/start") && method.equals("POST")) {
            require(user, Permission.MEASURE_HEART_RATE);
            if (!Esp32SerialManager.getInstance().isConnected()) {
                throw new ApiError(409, "الجهاز غير متصل. اتصل بقارئ ESP32 أولاً.");
            }
            send(x, 200, startHrSession());
            return;
        }
        if (path.equals("/api/device/hr/stop") && method.equals("POST")) {
            require(user, Permission.MEASURE_HEART_RATE);
            cancelHrSession();
            send(x, 200, hrSessionDto());
            return;
        }
        if (path.equals("/api/device/state") && method.equals("GET")) {
            require(user, Permission.RFID_LOOKUP);
            Esp32SerialManager mgr = Esp32SerialManager.getInstance();
            send(x, 200, map("connected", mgr.isConnected(), "port", connectedPort, "status", lastDeviceStatus,
                    "lastRfid", lastRfidUid, "rfidSeq", lastRfidSeq,
                    "lastHeartRate", lastHeartRate, "heartRateSeq", lastHeartRateSeq,
                    "hrSession", hrSessionDto()));
            return;
        }
        if (path.equals("/api/vitals")) { vitals(x, user, method); return; }
        throw new ApiError(404, "الصفحة المطلوبة غير موجودة.");
    }

    private static Map<String, Object> startHrSession() {
        synchronized (HR_LOCK) {
            hrSessionActive = true;
            hrSessionFinished = false;
            hrSessionId = DEVICE_SEQ.incrementAndGet();
            hrSessionStartedAt = System.currentTimeMillis();
            HR_SESSION_SAMPLES.clear();
            hrSessionResult = null;
            hrSessionSampleCount = 0;
            return hrSessionDtoLocked();
        }
    }

    private static void cancelHrSession() {
        synchronized (HR_LOCK) {
            hrSessionActive = false;
            hrSessionFinished = false;
            HR_SESSION_SAMPLES.clear();
            hrSessionResult = null;
            hrSessionSampleCount = 0;
        }
    }

    private static void recordHeartRateSample(int bpm) {
        synchronized (HR_LOCK) {
            if (!hrSessionActive) return;
            long elapsed = System.currentTimeMillis() - hrSessionStartedAt;
            if (elapsed >= HR_DURATION_MS) {
                finalizeHrSessionLocked();
            } else if (elapsed >= HR_WARMUP_MS) {
                HR_SESSION_SAMPLES.add(bpm);
                hrSessionSampleCount = HR_SESSION_SAMPLES.size();
            }
        }
    }

    private static void finalizeHrSessionLocked() {
        hrSessionActive = false;
        hrSessionFinished = true;
        hrSessionSampleCount = HR_SESSION_SAMPLES.size();
        hrSessionResult = hrSessionSampleCount >= HR_MIN_SAMPLES ? computeTrimmedMean(HR_SESSION_SAMPLES) : null;
        if (hrSessionResult != null) {
            lastHeartRate = hrSessionResult;
            lastHeartRateSeq = DEVICE_SEQ.incrementAndGet();
        }
    }

    private static int computeTrimmedMean(List<Integer> samples) {
        List<Integer> sorted = new ArrayList<>(samples);
        Collections.sort(sorted);
        int n = sorted.size();
        int trim = n >= 3 ? Math.max(1, (int) Math.floor(n * 0.20)) : 0;
        if (trim * 2 >= n) trim = 0;
        int sum = 0;
        int count = n - (trim * 2);
        for (int i = trim; i < n - trim; i++) {
            sum += sorted.get(i);
        }
        return (int) Math.round(sum / (double) count);
    }

    private static Map<String, Object> hrSessionDto() {
        synchronized (HR_LOCK) {
            return hrSessionDtoLocked();
        }
    }

    private static Map<String, Object> hrSessionDtoLocked() {
        long now = System.currentTimeMillis();
        if (hrSessionActive && (now - hrSessionStartedAt) >= HR_DURATION_MS) {
            finalizeHrSessionLocked();
        }
        String phase = "IDLE";
        long elapsedMs = 0;
        int remainingSec = 0;
        Integer averageBpm = null;
        if (hrSessionActive) {
            elapsedMs = Math.max(0, Math.min(HR_DURATION_MS, now - hrSessionStartedAt));
            remainingSec = (int) Math.ceil((HR_DURATION_MS - elapsedMs) / 1000.0);
            phase = elapsedMs < HR_WARMUP_MS ? "WARMUP" : "MEASURING";
            if (!HR_SESSION_SAMPLES.isEmpty()) {
                averageBpm = computeTrimmedMean(HR_SESSION_SAMPLES);
            }
        } else if (hrSessionFinished) {
            phase = "DONE";
            elapsedMs = HR_DURATION_MS;
            averageBpm = hrSessionResult;
        }
        return map(
                "id", hrSessionId,
                "active", hrSessionActive,
                "finished", hrSessionFinished,
                "phase", phase,
                "elapsedMs", elapsedMs,
                "remainingSec", remainingSec,
                "durationSec", (int) (HR_DURATION_MS / 1000L),
                "warmupSec", (int) (HR_WARMUP_MS / 1000L),
                "minSamples", HR_MIN_SAMPLES,
                "sampleCount", hrSessionSampleCount,
                "averageBpm", averageBpm
        );
    }

    private static void dashboard(HttpExchange x, User user) throws Exception {
        Map<String, Object> data = map(
                "patients", PATIENTS.countAll(),
                "appointmentsToday", APPOINTMENTS.countByDate(LocalDate.now()),
                "waitingCount", APPOINTMENTS.countWaitingToday(),
                "urgentWaitingCount", APPOINTMENTS.countUrgentWaitingToday(),
                "doctorsCount", USERS.findDoctors().size()
        );
        if (user.hasPermission(Permission.MANAGE_BILLING) || user.hasPermission(Permission.VIEW_REPORTS)) {
            data.put("revenueToday", INVOICES.sumPaidToday());
            data.put("paidInvoices", INVOICES.sumByStatus(InvoiceStatus.PAID));
            data.put("unpaidInvoices", INVOICES.sumByStatus(InvoiceStatus.UNPAID));
        }
        send(x, 200, data);
    }

    private static void reportsSummary(HttpExchange x, User user) throws Exception {
        requireAny(user, Permission.MANAGE_BILLING, Permission.VIEW_REPORTS);
        LocalDate today = LocalDate.now();
        String monthRaw = query(x).get("month");
        YearMonth ym = (monthRaw != null && !monthRaw.isBlank()) ? YearMonth.parse(monthRaw.trim()) : YearMonth.now();
        LocalDate mStart = ym.atDay(1);
        LocalDate mEnd = ym.plusMonths(1).atDay(1);

        Map<LocalDate, BigDecimal> paidByDay = INVOICES.sumPaidByDay(7);
        List<Map<String, Object>> weeklyRevenue = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            weeklyRevenue.add(map("date", d, "amount", paidByDay.getOrDefault(d, BigDecimal.ZERO)));
        }

        Map<LocalDate, Integer> monthApptsByDay = APPOINTMENTS.countByDayRange(mStart, mEnd);
        Map<LocalDate, BigDecimal> monthPaidByDay = INVOICES.sumPaidByDayRange(mStart, mEnd);
        List<Map<String, Object>> monthlyWeeks = new ArrayList<>();
        int lastDay = ym.lengthOfMonth();
        for (int w = 0, dStart = 1; dStart <= lastDay; w++, dStart += 7) {
            int dEnd = Math.min(dStart + 6, lastDay);
            int count = 0;
            BigDecimal amount = BigDecimal.ZERO;
            for (int day = dStart; day <= dEnd; day++) {
                LocalDate cur = ym.atDay(day);
                count += monthApptsByDay.getOrDefault(cur, 0);
                amount = amount.add(monthPaidByDay.getOrDefault(cur, BigDecimal.ZERO));
            }
            monthlyWeeks.add(map("label", "الأسبوع " + (w + 1), "range", dStart + " - " + dEnd, "count", count, "amount", amount));
        }

        send(x, 200, map(
                "month", ym.toString(),
                "patients", PATIENTS.countAll(),
                "revenueToday", INVOICES.sumPaidToday(),
                "paidInvoices", INVOICES.sumByStatus(InvoiceStatus.PAID),
                "unpaidInvoices", INVOICES.sumByStatus(InvoiceStatus.UNPAID),
                "weeklyRevenue", weeklyRevenue,
                "monthlyAppointments", APPOINTMENTS.countByMonth(mStart, mEnd),
                "monthlyCompleted", APPOINTMENTS.countCompletedByMonth(mStart, mEnd),
                "monthlyPaid", INVOICES.sumByStatusInRange(InvoiceStatus.PAID, mStart, mEnd),
                "monthlyUnpaid", INVOICES.sumByStatusInRange(InvoiceStatus.UNPAID, mStart, mEnd),
                "monthlyWeeks", monthlyWeeks,
                "doctorStats", APPOINTMENTS.doctorStats(mStart, mEnd)
        ));
    }

    private static void patients(HttpExchange x, User user, String method) throws Exception {
        require(user, Permission.MANAGE_PATIENTS);
        if (method.equals("GET")) {
            String query = query(x).getOrDefault("q", "");
            send(x, 200, PATIENTS.search(query).stream().map(ClinicApiServer::patientDto).toList()); return;
        }
        if (method.equals("POST")) {
            Patient p = patientFrom(body(x)); validatePatient(p); PATIENTS.insert(p);
            send(x, 201, patientDto(p)); return;
        }
        throw new ApiError(405, "طريقة الطلب غير مدعومة.");
    }

    private static void patient(HttpExchange x, User user, String method, String suffix) throws Exception {
        String[] parts = suffix.split("/"); int id = intPart(parts[0]);
        Patient p = PATIENTS.findById(id);
        if (p == null) throw new ApiError(404, "المريض غير موجود.");
        if (parts.length == 1 && method.equals("GET")) {
            requireAny(user, Permission.MANAGE_PATIENTS, Permission.VIEW_OWN_APPOINTMENTS, Permission.RFID_LOOKUP);
            send(x, 200, patientDto(p)); return;
        }
        if (parts.length == 2 && parts[1].equals("history") && method.equals("GET")) {
            requireAny(user, Permission.MANAGE_PATIENTS, Permission.VIEW_OWN_APPOINTMENTS, Permission.RFID_LOOKUP);
            Map<String, Object> history = map(
                    "patient", patientDto(p),
                    "appointments", APPOINTMENTS.findByPatient(id).stream().map(ClinicApiServer::appointmentDto).toList(),
                    "vitals", VITALS.findByPatient(id).stream().map(ClinicApiServer::vitalDto).toList()
            );
            if (user.hasPermission(Permission.MANAGE_BILLING) || user.hasPermission(Permission.VIEW_REPORTS)) {
                history.put("invoices", INVOICES.findByPatient(id).stream().map(ClinicApiServer::invoiceDto).toList());
            }
            send(x, 200, history); return;
        }
        require(user, Permission.MANAGE_PATIENTS);
        if (parts.length == 1 && method.equals("PUT")) {
            Patient updated = patientFrom(body(x)); updated.setId(id); validatePatient(updated); PATIENTS.update(updated);
            send(x, 200, patientDto(updated)); return;
        }
        if (parts.length == 1 && method.equals("DELETE")) { PATIENTS.delete(id); send(x, 200, map("ok", true)); return; }
        throw new ApiError(404, "الصفحة المطلوبة غير موجودة.");
    }

    private static void appointments(HttpExchange x, User user, String method) throws Exception {
        if (method.equals("GET")) {
            List<Appointment> list;
            if (user.getRole() == Role.DOCTOR) {
                list = APPOINTMENTS.findByDoctorAndDate(user.getId(), dateQuery(x));
            } else {
                require(user, Permission.MANAGE_APPOINTMENTS);
                list = APPOINTMENTS.findByDate(dateQuery(x));
            }
            send(x, 200, list.stream().map(ClinicApiServer::appointmentDto).toList()); return;
        }
        if (method.equals("POST")) {
            require(user, Permission.MANAGE_APPOINTMENTS); Map<String, Object> b = body(x);
            Appointment a = new Appointment(); a.setPatientId(integer(b, "patientId")); a.setDoctorId(integer(b, "doctorId"));
            LocalDateTime now = LocalDateTime.now();
            a.setAppointmentTime(now);
            String priority = optionalStr(b, "priority");
            if (priority != null) {
                String pUpper = priority.trim().toUpperCase();
                if (!pUpper.equals("NORMAL") && !pUpper.equals("URGENT") && !pUpper.equals("EMERGENCY")) {
                    throw new IllegalArgumentException("مستوى الأولوية غير صالح.");
                }
                a.setPriority(pUpper);
            } else {
                a.setPriority("NORMAL");
            }
            a.setReason(optionalStr(b, "reason"));
            a.setStatus(AppointmentStatus.WAITING);
            a.setCheckedInAt(now);
            a.setCreatedBy(user.getId()); APPOINTMENTS.insert(a);
            send(x, 201, appointmentDto(APPOINTMENTS.findById(a.getId()))); return;
        }
        throw new ApiError(405, "طريقة الطلب غير مدعومة.");
    }

    private static void appointmentAction(HttpExchange x, User user, String method, String suffix) throws Exception {
        if (!method.equals("POST")) throw new ApiError(405, "طريقة الطلب غير مدعومة.");
        String[] parts = suffix.split("/"); int id = intPart(parts[0]);
        if (parts.length == 2 && parts[1].equals("cancel")) {
            require(user, Permission.MANAGE_APPOINTMENTS);
            Appointment a = APPOINTMENTS.findById(id); if (a == null) throw new ApiError(404, "الموعد غير موجود.");
            if (a.getStatus() != AppointmentStatus.SCHEDULED && a.getStatus() != AppointmentStatus.WAITING) throw new ApiError(409, "لا يمكن إلغاء الموعد بهذه الحالة.");
            a.setStatus(AppointmentStatus.CANCELLED); APPOINTMENTS.update(a);
        } else if (parts.length == 2 && parts[1].equals("complete")) {
            if (user.getRole() != Role.DOCTOR && user.getRole() != Role.ADMIN) throw new ApiError(403, "هذه العملية للطبيب أو المدير فقط.");
            Appointment a = APPOINTMENTS.findById(id);
            if (a == null || (user.getRole() == Role.DOCTOR && a.getDoctorId() != user.getId())) throw new ApiError(404, "الموعد غير موجود.");
            if (a.getStatus() == AppointmentStatus.COMPLETED || a.getStatus() == AppointmentStatus.CANCELLED) {
                throw new ApiError(409, "لا يمكن إكمال موعد مكتمل أو ملغى.");
            }
            Map<String, Object> b = body(x);
            String diagnosis = nonBlank(b, "diagnosis");
            a.setDiagnosis(diagnosis);
            a.setTreatmentNotes(optionalStr(b, "treatmentNotes"));
            a.setStatus(AppointmentStatus.COMPLETED);
            APPOINTMENTS.update(a);
            new BillingService().createConsultationInvoice(a, user);
        } else throw new ApiError(404, "العملية المطلوبة غير موجودة.");
        send(x, 200, map("ok", true));
    }

    private static void users(HttpExchange x, User actor, String method) throws Exception {
        require(actor, Permission.MANAGE_USERS);
        if (method.equals("GET")) { send(x, 200, USERS.findAll().stream().map(ClinicApiServer::userDto).toList()); return; }
        if (method.equals("POST")) {
            Map<String, Object> b = body(x); Role role = Role.valueOf(nonBlank(b, "role"));
            User target = UserFactory.create(role); target.setUsername(nonBlank(b, "username"));
            target.setFullName(nonBlank(b, "fullName")); target.setActive(true);
            applyPassword(target, nonBlank(b, "password"));
            applyDoctorFields(target, b);
            USERS.insert(target); send(x, 201, userDto(target)); return;
        }
        throw new ApiError(405, "طريقة الطلب غير مدعومة.");
    }

    private static void userAction(HttpExchange x, User actor, String method, String suffix) throws Exception {
        require(actor, Permission.MANAGE_USERS);
        String[] parts = suffix.split("/"); int id = intPart(parts[0]);
        User target = USERS.findById(id); if (target == null) throw new ApiError(404, "المستخدم غير موجود.");
        if (parts.length == 2 && parts[1].equals("toggle-active") && method.equals("POST")) {
            if (target.getId() == actor.getId()) throw new ApiError(409, "لا يمكن إيقاف حسابك الحالي.");
            target.setActive(!target.isActive()); USERS.update(target); send(x, 200, userDto(target)); return;
        }
        if (parts.length == 1 && method.equals("PUT")) {
            Map<String, Object> b = body(x); target.setUsername(nonBlank(b, "username")); target.setFullName(nonBlank(b, "fullName"));
            target.setActive(Boolean.TRUE.equals(b.get("active")));
            String password = optionalStr(b, "password");
            if (password != null) applyPassword(target, password);
            applyDoctorFields(target, b);
            USERS.update(target); send(x, 200, userDto(target)); return;
        }
        throw new ApiError(404, "العملية المطلوبة غير موجودة.");
    }

    private static void invoices(HttpExchange x, User user, String method) throws Exception {
        require(user, Permission.MANAGE_BILLING);
        if (method.equals("GET")) {
            String status = query(x).get("status");
            List<Invoice> list = "unpaid".equalsIgnoreCase(status) ? INVOICES.findUnpaid() : INVOICES.findAll();
            send(x, 200, list.stream().map(ClinicApiServer::invoiceDto).toList()); return;
        }
        if (method.equals("POST")) {
            Map<String, Object> b = body(x); Invoice inv = new Invoice(); inv.setPatientId(integer(b, "patientId"));
            BigDecimal amount = new BigDecimal(nonBlank(b, "amount"));
            if (amount.compareTo(BigDecimal.ZERO) <= 0) throw new IllegalArgumentException("مبلغ الفاتورة يجب أن يكون أكبر من صفر.");
            inv.setAmount(amount); inv.setDescription(optionalStr(b, "description"));
            inv.setStatus(InvoiceStatus.UNPAID); inv.setCreatedBy(user.getId()); INVOICES.insert(inv);
            send(x, 201, invoiceDto(INVOICES.findById(inv.getId()))); return;
        }
        throw new ApiError(405, "طريقة الطلب غير مدعومة.");
    }

    private static void vitals(HttpExchange x, User user, String method) throws Exception {
        if (!method.equals("POST")) throw new ApiError(405, "طريقة الطلب غير مدعومة.");
        require(user, Permission.MEASURE_HEART_RATE);
        Map<String, Object> b = body(x);
        int hr = integer(b, "heartRate");
        if (hr < 20 || hr > 250) throw new IllegalArgumentException("قيمة نبض القلب غير صالحة (20-250).");
        VitalSign v = new VitalSign();
        if (b.get("patientId") != null) v.setPatientId(integer(b, "patientId"));
        v.setHeartRate(hr);
        v.setMeasuredBy(user.getId());
        VITALS.insert(v);
        send(x, 201, vitalDto(VITALS.findById(v.getId())));
    }

    private static Patient patientFrom(Map<String, Object> b) {
        Patient p = new Patient(); p.setFullName(str(b, "fullName")); p.setNationalId(optionalStr(b, "nationalId"));
        p.setGender(optionalStr(b, "gender")); String date = optionalStr(b, "birthDate");
        p.setBirthDate(date == null ? null : LocalDate.parse(date)); p.setPhone(optionalStr(b, "phone"));
        p.setAddress(optionalStr(b, "address")); p.setBloodType(optionalStr(b, "bloodType"));
        p.setRfidUid(optionalStr(b, "rfidUid")); p.setNotes(optionalStr(b, "notes")); return p;
    }
    private static void validatePatient(Patient p) { if (p.getFullName() == null || p.getFullName().isBlank()) throw new IllegalArgumentException("اسم المريض مطلوب."); }
    private static Map<String, Object> userDto(User u) { Map<String, Object> dto = map("id", u.getId(), "username", u.getUsername(), "fullName", u.getFullName(), "role", u.getRole().name(), "active", u.isActive(), "permissions", u.getPermissions().stream().map(Enum::name).toList()); if (u instanceof Doctor d) { dto.put("specialty", d.getSpecialty()); dto.put("consultationFee", d.getConsultationFee()); } return dto; }
    private static Map<String, Object> patientDto(Patient p) { return map("id", p.getId(), "fullName", p.getFullName(), "nationalId", p.getNationalId(), "gender", p.getGender(), "birthDate", p.getBirthDate(), "age", p.getAge(), "phone", p.getPhone(), "address", p.getAddress(), "bloodType", p.getBloodType(), "rfidUid", p.getRfidUid(), "notes", p.getNotes()); }
    private static Map<String, Object> appointmentDto(Appointment a) { return map("id", a.getId(), "patientId", a.getPatientId(), "patientName", a.getPatientName(), "doctorId", a.getDoctorId(), "doctorName", a.getDoctorName(), "appointmentTime", a.getAppointmentTime(), "checkedInAt", a.getCheckedInAt(), "priority", a.getPriority(), "status", a.getStatus().name(), "reason", a.getReason(), "diagnosis", a.getDiagnosis(), "treatmentNotes", a.getTreatmentNotes()); }
    private static Map<String, Object> invoiceDto(Invoice i) { return map("id", i.getId(), "patientId", i.getPatientId(), "patientName", i.getPatientName(), "amount", i.getAmount(), "status", i.getStatus().name(), "description", i.getDescription(), "createdAt", i.getCreatedAt(), "paidAt", i.getPaidAt()); }
    private static Map<String, Object> vitalDto(VitalSign v) { return map("id", v.getId(), "patientId", v.getPatientId(), "patientName", v.getPatientName(), "heartRate", v.getHeartRate(), "measuredBy", v.getMeasuredBy(), "measuredByName", v.getMeasuredByName(), "measuredAt", v.getMeasuredAt()); }

    private static LocalDate dateQuery(HttpExchange x) { String date = query(x).get("date"); return date == null || date.equals("today") ? LocalDate.now() : LocalDate.parse(date); }
    private static Map<String, String> query(HttpExchange x) { Map<String, String> result = new LinkedHashMap<>(); String q = x.getRequestURI().getRawQuery(); if (q != null) for (String p : q.split("&")) { String[] pair = p.split("=", 2); result.put(URLDecoder.decode(pair[0], StandardCharsets.UTF_8), pair.length > 1 ? URLDecoder.decode(pair[1], StandardCharsets.UTF_8) : ""); } return result; }
    private static Map<String, Object> body(HttpExchange x) throws IOException {
        return parseJsonObject(new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
    }
    private static Map<String, Object> optionalBody(HttpExchange x) throws IOException {
        String raw = new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8).trim();
        return raw.isEmpty() ? new LinkedHashMap<>() : parseJsonObject(raw);
    }
    private static Map<String, Object> parseJsonObject(String raw) {
        try {
            Map<String, Object> obj = GSON.fromJson(raw, JSON_MAP_TYPE);
            if (obj == null) throw new IllegalArgumentException("A JSON object is required.");
            return obj;
        } catch (JsonParseException ex) {
            throw new IllegalArgumentException("Invalid JSON body.", ex);
        }
    }
    private static String str(Map<String, Object> m, String k) { Object v = m.get(k); if (v == null) throw new IllegalArgumentException("الحقل مطلوب: " + k); return String.valueOf(v); }
    private static String nonBlank(Map<String, Object> m, String k) { String v = str(m, k).trim(); if (v.isEmpty()) throw new IllegalArgumentException("الحقل مطلوب: " + k); return v; }
    private static String optionalStr(Map<String, Object> m, String k) { Object v = m.get(k); return v == null || String.valueOf(v).isBlank() ? null : String.valueOf(v); }
    private static int integer(Map<String, Object> m, String k) { Object v = m.get(k); if (v instanceof Number n) return n.intValue(); return Integer.parseInt(String.valueOf(v)); }
    private static int intPart(String s) { return Integer.parseInt(s); }
    private static void applyPassword(User target, String password) {
        String salt = PasswordUtil.generateSalt();
        target.setSalt(salt);
        target.setPasswordHash(PasswordUtil.hash(password, salt));
    }

    private static void applyDoctorFields(User target, Map<String, Object> b) {
        if (target instanceof Doctor doctor) {
            doctor.setSpecialty(optionalStr(b, "specialty"));
            BigDecimal fee = new BigDecimal(optionalStr(b, "consultationFee") == null ? "0" : nonBlank(b, "consultationFee"));
            if (fee.compareTo(BigDecimal.ZERO) < 0) throw new IllegalArgumentException("أجرة الاستشارة لا يمكن أن تكون سالبة.");
            doctor.setConsultationFee(fee);
        }
    }

    private static void require(User user, Permission permission) { if (!user.hasPermission(permission)) throw new ApiError(403, "ليس لديك صلاحية لهذه العملية."); }
    private static void requireAny(User user, Permission... permissions) {
        for (Permission p : permissions) if (user.hasPermission(p)) return;
        throw new ApiError(403, "ليس لديك صلاحية لهذه العملية.");
    }
    private static void sendText(HttpExchange x, int status, String message) throws IOException {
        byte[] err = message.getBytes(StandardCharsets.UTF_8);
        x.sendResponseHeaders(status, err.length);
        x.getResponseBody().write(err);
    }
    private static Map<String, Object> map(Object... pairs) { LinkedHashMap<String, Object> out = new LinkedHashMap<>(); for (int i = 0; i < pairs.length; i += 2) out.put(String.valueOf(pairs[i]), pairs[i + 1]); return out; }
    private static void send(HttpExchange x, int status, Object value) throws IOException { byte[] data = GSON.toJson(value).getBytes(StandardCharsets.UTF_8); x.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8"); x.getResponseHeaders().set("Cache-Control", "no-store"); x.sendResponseHeaders(status, data.length); x.getResponseBody().write(data); }

    private static final class ApiError extends RuntimeException { private static final long serialVersionUID = 1L; final int status; ApiError(int status, String message) { super(message); this.status = status; } }
}
