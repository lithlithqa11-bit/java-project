# السلسلة التفصيلية سطراً بسطر (النسخة النهائية المحدّثة) — المجلد 2: الهاردوير، طبقة الـ DAO، والإعدادات

> [!NOTE]
> هذا هو **المجلد 2 من 4** بالترتيب **التنازلي (Top-Down)**، يغطي **الملفات 5–16 من أصل 38** (بإجمالي **1,207 أسطر**): طبقة الهاردوير (`com.clinic.hardware` — ملفان)، طبقة الوصول للبيانات (`com.clinic.dao` — 7 ملفات بعد التنظيف وإضافة دوال التقارير الشهرية)، وطبقة الإعدادات والاتصال (`com.clinic.config` — 3 ملفات).

---

## القسم أ: طبقة الهاردوير (`com.clinic.hardware` — ملفان، 262 سطراً)

### الملف 5: [DeviceListener.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/DeviceListener.java) (15 سطراً)
- **المكتبات**: لا يحتاج أي `import` (يستخدم `String` و`int` القياسية فقط).
- **الشرح سطراً بسطر (`L6–L15`)**:
  - `public interface DeviceListener` (`L6`) — يمثّل **المراقب (Observer)** في نمط **Observer Pattern**.
  - `L7–L8`: `default void onCardScanned(String uid) {}` — تُستدعى عند مسح بطاقة RFID.
  - `L10–L11`: `default void onHeartRate(int bpm) {}` — تُستدعى عند قراءة نبض القلب.
  - `L13–L14`: `default void onStatus(String status) {}` — تُستدعى عند تغيّر حالة الاتصال.
- **شمعنى `default` ومو دوال مجردة عادية؟** الكلمة `default` (من Java 8+) تمنح الدالة جسماً فارغاً، فلو أراد مستمع مراقبة RFID فقط دون النبض لا يُجبر على كتابة دوال فارغة، ولو أضفنا مستقبلاً حساس حرارة لا تنكسر المستمعات القديمة!
- **أين يرتبط؟** يُخزَّن في `Esp32SerialManager.listeners` ويُطبَّق في `ClinicApiServer.DEVICE_LISTENER`.

---

### الملف 6: [Esp32SerialManager.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/Esp32SerialManager.java) (247 سطراً)

#### المكتبات والـ `imports` (`L3–L17`) — ليش هاي المكتبات ومو غيرها؟
- `L3: com.fazecast.jSerialComm.SerialPort` — من `lib/jSerialComm-2.11.0.jar`. **ليش `jSerialComm` ومو `RXTX`؟** لأن `RXTX` قديمة وتحتاج تثبيت DLL يدوي في `System32`، بينما `jSerialComm` حديثة وتدعم Windows/Linux/Mac وJava 17–27 وتضم DLLs داخل نفس الـ JAR!
- `L5–L15`: `BufferedReader`, `IOException`, `InputStream`, `InputStreamReader`, `StandardCharsets`, `Files`, `Path`, `StandardCopyOption`, `ArrayList`, `List`, `Locale` — لقراءة الأسطر من ESP32 بترميز UTF-8، بناء قائمة المنافذ، واستخراج الـ DLL بأمان.
- `L16`: **`CopyOnWriteArrayList<DeviceListener>`** — قائمة آمنة لتعدد الخيوط! **ليش مو `ArrayList`؟** لأن خيط الهاردوير يمر عليها باستمرار في `notifyListeners` بينما خيط آخر قد يضيف أو يحذف مستمعاً؛ `CopyOnWriteArrayList` تمنع `ConcurrentModificationException` وتمنح قراءة خالية من الأقفال.
- `L17`: `java.util.function.Consumer` — **Functional Interface** تأخذ مدخلاً وتعيد `void`؛ تُستخدم في `notifyListeners` لمنع تكرار حلقة `for` + `try/catch` أربع مرات!

#### الشرح سطراً بسطر + المنطق
- **`L23–L37` (Singleton & الحقول)**:
  - `L24`: `private static final Esp32SerialManager INSTANCE = new Esp32SerialManager();` (**Eager Singleton** — لأن منفذ COM مورد مادي وحيد لا يجوز فتحه من كائنين متنافسين!).
  - `L25, L28, L30`: `nativeLibraryPrepared`, `activePort`, `running` كلها **`volatile`** للرؤية الفورية بين الخيوط، و`L27`: `listeners` (`CopyOnWriteArrayList<>`).
- **`L39–L82` (`ensureNativeLibraryPrepared` — حل مشكلة Windows/OneDrive/JDK 27)**:
  - `synchronized` لمنع خيطين من استخراج الـ DLL معاً.
  - `L40–L62`: تتوقف مبكراً إذا كانت `nativeLibraryPrepared` أو `jSerialComm.library.path` مضبوطة مسبقاً، وتعمل على Windows فقط مع مطابقة المعمارية (`amd64/x86_64`, `aarch64/arm64`, `x86/i386/i686`).
  - `L63–L81`: تستخرج `/Windows/<arch>/jSerialComm.dll` إلى `%TEMP%\clinic-jserialcomm-2.11.0-<arch>\...` عند غيابه أو اختلاف حجمه عبر ملف `.tmp` ثم نقل ذري `Files.move(..., REPLACE_EXISTING)` (مع `setWritable(true)`) وتضبط `jSerialComm.library.path`.
- **`L84–L96` (`listPorts`)**: تستدعي `SerialPort.getCommPorts()` وتلتقط `Throwable` (`L92`) — **ليش `Throwable` ومو `Exception`؟** لأن فشل تحميل DLL يرمي `UnsatisfiedLinkError` وهو `Error` وليس `Exception`!
- **`L98–L125` (`connect` — `synchronized`)**: تقطع أي اتصال قديم (`L100`)، تضبط معيار **`8N1`** (`L103–L107`) ومهلة `TIMEOUT_READ_SEMI_BLOCKING` بـ `1000ms` (`L108`: تمنع حرق 100% CPU وتمنع تجمّد `disconnect()` للأبد)، تفتح المنفذ، تطلق خيط قراءة `Daemon` باسم `"esp32-serial-reader"` (`L121–L123`)، وتبث `"STATUS:CONNECTED:" + portName` (`L124`).
- **`L127–L145` (`disconnect` و`isConnected`)**: توقف `running = false`، تغلق `activePort` وتبث `"STATUS:DISCONNECTED"` (`L135`)، وتقاطع `readerThread`.
- **`L147–L158` (`sendLine(String line)` — قناة الإرسال العكسي إلى ESP32!)**:
  - `synchronized` وتتحقق من سلامة المنفذ (`L148–L150`)، ثم ترمّز `(line.trim() + "\n")` بـ `UTF_8` وتكتبه عبر `activePort.writeBytes(data, data.length)` (`L153`) وتعيد `written == data.length`. هذه الدالة هي التي يستدعيها `ClinicApiServer` لإرسال **`CARD:OK`** أو **`CARD:DENY`** إلى جهاز ESP32 فور مسح البطاقة!
- **`L160–L168`**: `addListener` (`addIfAbsent` لمنع التكرار) و`removeListener`.
- **`L170–L207` (`readLoop` و`handleUnexpectedDisconnect`)**: تقرأ سطراً بسطر عبر `BufferedReader` وترسله لـ `dispatchLine`؛ عند انقطاع الكابل فجأة ينظّف `finally` المنفذ ويبث `"STATUS:DISCONNECTED"` (`L205`).
- **`L209–L236` (`dispatchLine` — `public` لتسهيل المحاكاة والاختبار)**:
  - `L218–L222`: `RFID:` ← `substring(5).trim().toUpperCase()` ← `onCardScanned(uid)`.
  - `L223–L229`: `HR:` ← `Integer.parseInt` (يتجاهل الضوضاء النصية) ← `onHeartRate(bpm)`.
  - `L230–L235`: `STATUS:` ← `substring(7).trim()` ← `onStatus(status)`، وأي سطر غير معروف يمر لـ `onStatus(line)`.
- **`L238–L246` (`notifyListeners`)**: تعزل أخطاء كل مستمع بـ `try/catch (RuntimeException)` حتى لا يوقف مستمع معطل بقية المستمعين.

---

## القسم ب: طبقة الوصول لقاعدة البيانات (`com.clinic.dao` — 7 ملفات، 700 سطر)

### الملف 7: [GenericDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/GenericDao.java) (19 سطراً)
- **المكتبات (`L3–L4`)**: `java.sql.SQLException` و`java.util.List`.
- **الشرح (`L9–L19`)**: `public interface GenericDao<T>` تعرّف العقد الموحد لعمليات CRUD الخمس: `findById` (`L10`)، `findAll` (`L12`)، `insert` (`L14`)، `update` (`L16`)، `delete` (`L18`).
- **ليش `GenericDao<T>` + `BaseDao<T>` معاً؟** الواجهة تعرّف **العقد المجرد (Contract)** بدون تنفيذ، والأب المجرد `BaseDao<T>` يوفّر **التنفيذ المشترك** الذي يمنع تكرار كود JDBC في الكلاسات الخمسة.

---

### الملف 8: [BaseDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/BaseDao.java) (108 أسطر) — نمط Template Method و`<T>`
- **المكتبات (`L3–L16`)**: `DatabaseConnection`, `BigDecimal`, `java.sql.*`, `LocalDate`, `LocalDateTime`, `ArrayList`, `List`.
- **الشرح سطراً بسطر**:
  - `L21`: `public abstract class BaseDao<T> implements GenericDao<T>`.
  - `L23–L25` (`conn`): تجلب اتصال الخيط الحالي من `DatabaseConnection.getInstance().getConnection()`.
  - `L27`: `protected abstract T map(ResultSet rs) throws SQLException;` — **خطاف Template Method** الذي ينفذه كل DAO ابن.
  - `L29–L36` (`queryOne`) و`L38–L49` (`queryList`): تستعملان **Varargs (`Object... params`)** و**`try-with-resources`** لإغلاق `PreparedStatement` و`ResultSet` تلقائياً ومنع تسريب الموارد.
  - `L51–L67` (`queryInt` و`queryDecimal`): للاستعلامات التجميعية (`COUNT`, `SUM`)، تعيدان `0` و`BigDecimal.ZERO` عند عدم وجود صفوف.
  - `L69–L84` (`executeUpdate` و`executeInsert`): `executeInsert` تمرّر `Statement.RETURN_GENERATED_KEYS` (`L77`) لاسترجاع الـ `SERIAL id` المولّد من PostgreSQL عبر `ps.getGeneratedKeys()` (`L80`).
  - `L86–L89` (`getNullableInt`): تفحص `rs.wasNull() ? null : val` لأن `rs.getInt` يعيد `0` حتى عند `NULL`!
  - `L91–L94` (`getLocalDateTime`): تحمي من `NullPointerException` على أعمدة `TIMESTAMP` الفارغة (`paid_at`, `checked_in_at`).
  - `L96–L107` (`bind`): تستخدم **Java 16 Pattern Matching** (`p instanceof LocalDate d` في `L99` و`p instanceof LocalDateTime dt` في `L101`) مع ترقيم JDBC من `1` (`i + 1`) و`PreparedStatement` مما **يمنع SQL Injection بنسبة 100%**.

---

### الملف 9: [AppointmentDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/AppointmentDao.java) (207 أسطر)
- **المكتبات (`L3–L15`)**: `Appointment`, `AppointmentStatus`, `Connection`, `Date`, `PreparedStatement`, `ResultSet`, `SQLException`, `LocalDate`, `ArrayList`, `LinkedHashMap`, `List`, `Map`.
- `L19–L23` (`BASE_SELECT`): ربط `JOIN patients` و`JOIN users` لجلب `patient_name` و`doctor_name` في استعلام واحد (يمنع مشكلة `N+1 Queries`).
- `L25–L28` (`QUEUE_ORDER`): ترتيب ثلاثي: `IN_PROGRESS` أولاً ← الأولوية `EMERGENCY (0) -> URGENT (1) -> NORMAL (2)` ← الأسبقية `checked_in_at, a.id`.
- `L30–L62`: `findById`, `findAll`, `findByDate`, `findWaitingQueue`, `findWaitingQueueByDoctor`, `countWaitingToday`, `countUrgentWaitingToday` — كل منها سطر أو سطران بفضل `BaseDao`.
- **`L64–L89` (الدوال الشهرية الجديدة بالنطاق نصف المفتوح `[start, end)`)**:
  - `countByMonth(start, end)` (`L64–L67`) و`countCompletedByMonth(start, end)` (`L69–L72`): `appointment_time >= ? AND appointment_time < ?` مع `start.atStartOfDay()` و`end.atStartOfDay()`. **ليش `>= AND <` ومو `BETWEEN`؟** لأن `TIMESTAMP` يحمل ميكروثانية فـ `BETWEEN` يُسقط آخر ثانية من الشهر أو يكرّر منتصف الليل، كما أن النطاق المباشر يدعم فهارس B-tree!
  - `countByDayRange(start, end)` (`L74–L89`): تجمّع عدد المواعيد لكل يوم في الشهر داخل `LinkedHashMap<LocalDate, Integer>`.
- **`L91–L115` (`doctorStats(start, end)` — جدول أداء الأطباء الشهري!)**:
  ```sql
  SELECT u.full_name, u.specialty, u.consultation_fee,
         COUNT(a.id) AS total_appts,
         COUNT(a.id) FILTER (WHERE a.status = 'COMPLETED') AS completed_appts
  FROM users u LEFT JOIN appointments a ON a.doctor_id = u.id
    AND a.appointment_time >= ? AND a.appointment_time < ?
  WHERE u.role = 'DOCTOR' GROUP BY u.id ORDER BY completed_appts DESC, u.full_name
  ```
  - **ملاحظتان هندسيتان دقيقتان:** (1) شرط التاريخ موضوع داخل **`LEFT JOIN ... ON`** وليس `WHERE` حتى يظهر حتى الطبيب الذي لديه `0` مواعيد في ذلك الشهر! (2) **`COUNT(...) FILTER (WHERE ...)`** ميزة قياسية قوية في PostgreSQL تحسب الإجمالي والمكتمل في مسح واحد للجدول.
- **`L117–L147` (`callNext` — التزامن بالمعاملة وقفل الصفوف)**:
  - `c.setAutoCommit(false)` (`L122`)، ثم `SELECT id ... LIMIT 1 FOR UPDATE SKIP LOCKED` (`L123–L126`) لمنع استدعاء نفس المريض مرتين عند ضغط موظفَين معاً وتخطي الصف المقفول بدون تعطيل، ثم `UPDATE ... SET status = 'IN_PROGRESS' WHERE id = ? AND status = 'WAITING'` (`L135`)، ثم `c.commit()` (`L139`) أو `c.rollback()` (`L141`) واستعادة `previousAutoCommit` في `finally` (`L144`).
- `L149–L206`: `findByDoctorAndDate`, `findByPatient`, `countByDate`, `insert`, `update`, `delete`, و`map(ResultSet)` (حُذفت `checkIn` و`countByDay` و`findByDoctor` غير المستعملة!).

---

### الملف 10: [InvoiceDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/InvoiceDao.java) (133 سطراً)
- **المكتبات (`L3–L14`)**: `Invoice`, `InvoiceStatus`, `BigDecimal`, `Date`, `PreparedStatement`, `ResultSet`, `SQLException`, `LocalDate`, `LinkedHashMap`, `List`, `Map` (**بدون `InvoiceType`**!).
- `L18–L38`: `BASE_SELECT` (`JOIN patients`), `findById`, `findAll`, `findUnpaid`, `findByPatient`.
- `L40–L46`: `markPaid(id)` (`UPDATE invoices SET status = 'PAID', paid_at = now() WHERE id = ?`) و`sumByStatus` (`COALESCE(SUM(amount), 0)` لأن `SUM()` على جدول فارغ تعيد `NULL`!).
- **`L48–L52` (`sumByStatusInRange(status, start, end)` — التقرير الشهري)**:
  - `L49`: `String col = status == InvoiceStatus.PAID ? "COALESCE(paid_at, created_at)" : "created_at";` — يحسب المدفوعة حسب تاريخ دخول المال للصندوق (`paid_at`) وغير المدفوعة حسب تاريخ الإصدار (`created_at`) ضمن `[start, end)`.
- `L54–L94`: `sumPaidToday` (`L54–L57`)، `sumPaidByDay(days)` (`L59–L76` لآخر 7 أيام في صفحة المالية)، و**`sumPaidByDayRange(start, end)`** (`L78–L94` لتجميع أسابيع الشهر في صفحة التقارير).
- `L96–L132`: `insert` (6 أعمدة بدون `type`), `update` (5 أعمدة بدون `type`), `delete`, و`map(ResultSet)` (10 حقول، بدون `sumByType` أو `type`).

---

### الملف 11: [PatientDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/PatientDao.java) (91 سطراً)
- **المكتبات (`L3–L8`)**: `Patient`, `java.sql.Date`, `ResultSet`, `SQLException`, `List`.
- `L12–L22`: `findById` و`findByRfid` (`UPPER(rfid_uid) = UPPER(?)` لعدم حساسية حالة الأحرف).
- `L24–L32` (`search`): عند الفراغ تعيد `findAll()`؛ وإلا تبحث بـ **`ILIKE`** (خاص بـ PostgreSQL، غير حساس لحالة الأحرف) عبر 4 أعمدة (`full_name`, `national_id`, `phone`, `rfid_uid`).
- `L34–L70`: `findAll`, `countAll`, `insert`, `update`, `delete`, و**`emptyToNull(String s)`** (`L63–L65`: تحوّل السلسلة الفارغة `""` إلى `NULL` لأن PostgreSQL يسمح بتكرار `NULL` في أعمدة `UNIQUE` مثل `national_id` و`rfid_uid` لكنه يرفض تكرار `""`!).
- `L72–L90` (`map`): تحوّل `java.sql.Date` إلى `LocalDate` بحماية `if (dob != null)`.

---

### الملف 12: [UserDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/UserDao.java) (78 سطراً)
- **المكتبات (`L3–L11`)**: `Doctor`, `Role`, `User`, `UserFactory`, `BigDecimal`, `ResultSet`, `SQLException`, `List`.
- `L15–L32`: `findById`, `findByUsername`, `findAll`, و`findDoctors()` (`WHERE role = 'DOCTOR' AND active = TRUE ORDER BY full_name` مع `.stream().map(u -> (Doctor) u).toList()`).
- `L34–L59`: `insert` و`update` (بـ Pattern Matching `user instanceof Doctor doc` في `L38–L39` و`L49–L50`) و`delete`.
- `L61–L77` (`map`): تستدعي **`UserFactory.create(role)`** (`L64` — Single-Table Inheritance) وتعبّئ حقول `Doctor` فقط عند `if (user instanceof Doctor doc)` (`L72–L75`).

---

### الملف 13: [VitalSignDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/VitalSignDao.java) (64 سطراً)
- **المكتبات (`L3–L7`)**: `VitalSign`, `ResultSet`, `SQLException`, `List`.
- `L11–L15` (`BASE_SELECT`): تستخدم **`LEFT JOIN`** (وليس `INNER JOIN`) مع `patients` و`users` حتى لا تختفي القياسات التي `patient_id` أو `measured_by` فيها `NULL`.
- `L17–L63`: `findById`, `findAll` (تفوّض إلى `findRecent(100)` لحماية الذاكرة), `findRecent`, `findByPatient`, `insert`, `update`, `delete`, و`map(ResultSet)` بـ `getNullableInt`.

---

## القسم ج: طبقة الإعدادات والاتصال (`com.clinic.config` — 3 ملفات، 245 سطراً)

### الملف 14: [DatabaseInitializer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseInitializer.java) (116 سطراً)
- **المكتبات (`L3–L17`)**: `PasswordUtil`, `java.io.*`, `BigDecimal`, `StandardCharsets`, `java.sql.*`, `Collectors`.
- `L23–L28` (`init`): ينسّق 3 مراحل بالترتيب: `ensureDatabaseExists()` ← `runSchema(conn)` ← `seedInitialData(conn)`.
- `L30–L53` (`ensureDatabaseExists`): يتحقق من اسم القاعدة بالـ Regex **`[a-zA-Z0-9_]+`** (`L33`: لأن `CREATE DATABASE` لا يقبل `?` في JDBC فـ Regex يحمي من SQL Injection)، يتصل بقاعدة `"postgres"` وينشئ `clinic_db` تلقائياً إن لم توجد.
- `L55–L79` (`runSchema` + `loadSchemaResource`): يقرأ `/schema.sql` من الـ Classpath بـ UTF-8، يقسّمه عند `;`، وينفّذ كل جملة غير فارغة.
- `L81–L115` (`seedInitialData` + `insertUser`): يعدّ `users`؛ **فقط إذا `userCount == 0`** (`L89`) يزرع الحسابات الثلاثة (`admin/admin123`, `reception/rec123`, `doctor/doc123` بأجرة `25000`) مشفّرة بـ `PasswordUtil`.

---

### الملف 15: [DatabaseConnection.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseConnection.java) (56 سطراً)
- **المكتبات (`L3–L7`)**: `Connection`, `DriverManager`, `SQLException`, `Set`, `ConcurrentHashMap`.
- `L12–L26`: **Lazy Thread-Safe Singleton** (`synchronized getInstance()`).
- `L14–L16`:
  - `ThreadLocal<Connection> connections`: اتصال مستقل لكل خيط لمنع تصادم الـ Transactions بين الـ 8 خيوط وخيط الهاردوير.
  - `ThreadLocal<Long> lastValidatedAt`: يحفظ آخر وقت فحص صلاحية الاتصال.
  - `Set<Connection> openConnections = ConcurrentHashMap.newKeySet()`: سجل مركزي يتيح لـ `closeAll()` إغلاق اتصالات كل الخيوط عند الإغلاق.
- `L28–L43` (`getConnection`): فحص **`isValid(1)` كل 15 ثانية فقط (`15_000L`, `L32`)** — يوفّر رحلة شبكة في كل استعلام ويعيد الاتصال تلقائياً عند انقطاع PostgreSQL.
- `L45–L55` (`closeAll`): يغلق كل الاتصالات وينظّف `openConnections` و`ThreadLocal`.

---

### الملف 16: [AppConfig.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/AppConfig.java) (73 سطراً)
- **المكتبات (`L3–L8`)**: `FileInputStream`, `IOException`, `InputStream`, `Files`, `Path`, `Properties`.
- `L10–L27`: **Eager Singleton** يقرأ `config.properties` مرة واحدة مع قيم افتراضية آمنة.
- `L29–L47`: `getDbHost`, `getDbPort` (يعود لـ `5432` عند خطأ التحويل), `getDbName`, `getDbUser` مع `.trim()`.
- `L49–L52` (`getDbPassword`): يفحص متغير البيئة **`CLINIC_DB_PASSWORD`** أولاً قبل قراءة `db.password` من الملف (ممارسة أمان أفضل).
- `L54–L64`: `getSerialPort` (`COM3`) و`getSerialBaud` (`115200`).
- `L66–L72`: **Method Overloading** — `getJdbcUrl(String databaseName)` (للـ `"postgres"`) و`getJdbcUrl()` (لـ `clinic_db`).
