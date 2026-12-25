# السلسلة التفصيلية سطراً بسطر (النسخة النهائية المحدّثة) — المجلد 1: رمز `<>`، نقطة التشغيل، الخادم، الخدمات ومنطق الفوترة والتقارير الشهرية

> [!NOTE]
> هذا هو **المجلد 1 من 4** بالترتيب **التنازلي (Top-Down)** والمحدّث بالكامل على آخر نسخة من الكود (بعد استبدال `Json.java` بـ **Google Gson 2.11.0**، حذف `InvoiceType` وعمود `type`، تحويل التقارير إلى **تقارير شهرية** قابلة للطباعة A4 وتصدير Excel، وإضافة رد الهاردوير الفوري `CARD:OK`/`CARD:DENY`). يغطي **الملفات 1–4 من أصل 38 ملفاً نصياً مصدرياً/إعدادياً (+ 3 مكتبات JAR = 41 ملفاً)**.

---

## قبل أن نبدأ: ما هو الرمز `<>` الموجود في بعض الكلاسات والدوال؟ (`Generics & Diamond Operator`)

أقواس الزاوية **`< ... >`** في Java تُسمّى **Generics (الأنواع العامة / التعميم)**، وتظهر في مشروعك بـ **4 أشكال أساسية** إذا فهمتها لن يربكك أي سطر في Java أبداً:

| الشكل | مثال حقيقي من مشروعك (بأرقام الأسطر) | معناه ببساطة ولماذا استُخدم؟ |
| --- | --- | --- |
| **1. تعريف نوع عام `<T>`** على كلاس أو واجهة | `interface GenericDao<T>` (`GenericDao.java:L9`) و`abstract class BaseDao<T>` (`BaseDao.java:L21`) | حرف `T` (اختصار `Type`) يعني **«مكان محجوز لنوع بيانات سيُحدَّد لاحقاً»**. بدل ما نكتب `queryList` 5 مرات (للمريض، للطبيب، للموعد، للفاتورة، للنبض)، نكتبها مرة واحدة بـ `<T>`، وعندما نكتب `PatientDao extends BaseDao<Patient>` يعوّض المترجم كل `T` بـ `Patient` تلقائياً! |
| **2. تحديد نوع المحتوى داخل حاوية (Parameterized Type)** | `List<String>` (`Main.java:L52`)، `Map<String, User>` (`ClinicApiServer.java:L63`)، `List<Appointment>` (`L235`)، `Map<LocalDate, BigDecimal>` (`L332`)، `Set<Permission>` (`User.java:L21`) | يخبر المترجم: «هذه القائمة لا تقبل إلا كائنات `Appointment` فقط»، أو «هذه الخريطة مفتاحها `String` وقيمتها `User`». **الفائدة**: **Type Safety (أمان النوع)** — لو حاولت بالخطأ إضافة `Invoice` داخل `List<Patient>` يمنعك المترجم فوراً قبل تشغيل البرنامج، وتختفي الحاجة للتحويل اليدوي `(Patient) list.get(0)`. |
| **3. عامل الماسة الفارغ `<>` (Diamond Operator)** | `new ConcurrentHashMap<>()` (`L63`)، `new ArrayList<>()` (`L250, L333, L341`)، `new LinkedHashMap<>()` (`L554, L560, L601`) | أُضيف في Java 7 لاختصار التكرار: بما أننا كتبنا النوع على اليسار `Map<String, User> SESSIONS = ...`، نكتب على اليمين `new ConcurrentHashMap<>()` فارغة ليملأها المترجم تلقائياً بـ `<String, User>`! |
| **4. حفظ النوع العام وقت التشغيل (`TypeToken<...>`)** | `new TypeToken<Map<String, Object>>() { }.getType()` في [ClinicApiServer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/api/ClinicApiServer.java#L56) | في Java يتم مسح أنواع الـ Generics وقت التشغيل (**Type Erasure**)، فـ `Map.class` لوحدها لا تخبر **Gson** أن المفاتيح `String` والقيم `Object`. بإنشاء كلاس ابن مجهول عبر `{ }` من `TypeToken<Map<String, Object>>` يحتفظ Java بالنوع داخل تعريف الكلاس فيقرؤه Gson بدقة عند `GSON.fromJson(raw, JSON_MAP_TYPE)` (`L564`)! |

*(ملاحظة إضافية: ترى أيضاً `(JsonSerializer<LocalDate>)` في `L60` و`(JsonSerializer<LocalDateTime>)` في `L61` — هذا تحديد نوع الـ Serializer الذي يحوّل التواريخ إلى JSON).*

---

## الملف 1: [Main.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/Main.java) (74 سطراً) — بوابة تشغيل المشروع

### المكتبات والـ `imports` (`L1–L12`) — ليش هاي المكتبات ومو غيرها؟
- `L1: package com.clinic;` — يضع الكلاس في الجذر الأعلى للحزمة ليكون سهل الاستدعاء من `run.bat` عبر `com.clinic.Main`.
- `L3–L5`: يستورد `ClinicApiServer`, `DatabaseConnection`, `DatabaseInitializer` — لاحظ أنه **لا يستورد أي DAO أو Model**! ليش؟ لأن `Main` وظيفته فقط **التشغيل والإغلاق (Bootstrapping)** وفق مبدأ **Separation of Concerns**.
- `L7–L8: java.awt.Desktop` و`java.net.URI`: من مكتبة JDK القياسية لفتح المتصفح الافتراضي كخطة بديلة (Fallback) لو لم يجد Edge أو Chrome.
- `L9–L10: java.nio.file.Files` و`Path`: الـ API الحديث للملفات في Java (`NIO.2`) — أسرع وأنظف من `java.io.File` القديم لفحص وجود `msedge.exe` أو `chrome.exe`.
- `L11: java.util.List`: لاستخدام `List.of(...)` (قائمة غير قابلة للتعديل من Java 9+) بدل إنشاء `ArrayList` وإضافة العناصر بـ 4 سطور `add`.
- `L12: java.util.concurrent.CountDownLatch`: أداة تزامن قياسية لإبقاء الخيط الرئيسي `main` نائماً بدون استهلاك `0% CPU`! **ليش `CountDownLatch` ومو `while (true) {}`؟** لأن `while (true)` تحرق 100% من نواة المعالج (Busy-Wait)، بينما `CountDownLatch.await()` ينام على مستوى نظام التشغيل ولا يستهلك شيئاً.

### الشرح سطراً بسطر + الساينتكس
- **`L15–L16`**: `public final class Main` مع `private Main() { }` — كلاس `final` لا يُورَث ومُنشئه `private` فلا يُنشأ منه كائن (`new Main()`).
- **`L18`**: `public static void main(String[] args)` — نقطة دخول JVM القياسية.
- **`L19–L22`**:
  ```java
  Runtime.getRuntime().addShutdownHook(new Thread(() -> {
      ClinicApiServer.stop();
      DatabaseConnection.getInstance().closeAll();
  }, "application-cleanup"));
  ```
  - **الساينتكس**: `() -> { ... }` هي **Lambda Expression** تطبق `Runnable` بدل كتابة `new Runnable() { public void run() { ... } }`.
  - **ليش `ShutdownHook`؟** لو أغلق المستخدم البرنامج أو ضغط `Ctrl+C`، يضمن Java تنفيذ هذا الخيط تلقائياً لقطع اتصال الـ `ESP32` وإيقاف السيرفر وإغلاق اتصالات `PostgreSQL` حتى لا يبقى منفذ COM أو جلسة DB معلّقة.
- **`L24`**: `String mode = args != null && args.length > 0 ? args[0] : "--ui";` — عامل ثلاثي (**Ternary Operator** `شرط ? صحيح : خطأ`) يختار الوضع الافتراضي `"--ui"` إذا لم يُمرر وسيط.
- **`L25–L35`**: إذا `mode` هو `"--check"` (لاحظ كتابة الثابت أولاً `"--check".equals(mode)` — خدعة Java لتفادي `NullPointerException` لو `mode` كان `null`!) ← يشغّل `DatabaseInitializer.init()` فقط ويطبع `DB OK: N users` ويخرج بـ `return;` (`L29`)، وإذا فشل يطبع للـ `System.err` ويخرج بـ `System.exit(1)` (`L32`) ليعرف `run.bat` بوجود خطأ.
- **`L37–L48`**:
  - `L38–L39`: تهيئة قاعدة البيانات أولاً (`DatabaseInitializer.init()`), ثم تشغيل السيرفر (`ClinicApiServer.start()`). **الترتيب حرج**: لو شغلنا السيرفر قبل القاعدة قد يستقبل طلبات قبل إنشاء الجداول!
  - `L40–L43`: `if (!"--api".equals(mode))` يقرأ المنفذ من `System.getProperty("clinic.api.port", "8765")` (يسمح بتغيير المنفذ أثناء الاختبار عبر `-Dclinic.api.port=8766` بدون تعديل الكود!) ثم يفتح `http://127.0.0.1:<port>/`.
  - `L44`: `new CountDownLatch(1).await();` — لأن خيوط `HttpServer` هي `Daemon Threads`؛ بدون هذا السطر ينتهي `main` ويُغلق JVM السيرفر فوراً!
- **`L51–L73` (`openAppWindow`)**:
  - `L52–L65`: يجرب 4 مسارات لـ Edge وChrome باستخدام `ProcessBuilder(exe, "--app=" + url).start()`.
  - **شمعنى `--app=` ومو `Desktop.browse` مباشرة؟** لأن `--app=` يفتح الواجهة **كأنها برنامج سطح مكتب مستقل** بدون شريط تبويبات المتصفح أو شريط العنوان، وبنفس الوقت نستفيد من قوة Edge/Chrome في عرض العربية RTL والـ CSS والطباعة A4 بدون تعقيد Java Swing أو ضخامة Electron (~150 MB)! وإذا لم يتوفر Edge/Chrome يرجع لـ `Desktop.browse` (`L66–L71`)، ثم يطبع الرابط في الطرفية (`L72`).

---

## الملف 2: [ClinicApiServer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/api/ClinicApiServer.java) (605 أسطر) — الخادم والـ REST API مع Google Gson

### المكتبات والـ `imports` (`L1–L52`) — ليش هاي المكتبات؟
- `L3–L23`: ربط كل الطبقات (`AppConfig`, الـ 5 DAOs, `DeviceListener`, `Esp32SerialManager`, 11 ملفاً من `model` — عدا `Admin` و`Receptionist` لأنها تُنشأ عبر `UserFactory` دون حاجة لاستيرادها مباشرة، وبعد حذف `InvoiceType` نهائياً!, `BillingService`, `PasswordUtil`).
- **`L25–L31` (مكتبة Google Gson — `lib/gson-2.11.0.jar`)**:
  - `Gson`, `GsonBuilder`, `JsonParseException`, `JsonPrimitive`, `JsonSerializer`, `ToNumberPolicy`, `TypeToken` + `L36: java.lang.reflect.Type`.
  - **ليش `Gson` ومو محلّل يدوي أو Jackson؟** محلّل JSON اليدوي كان 132 سطراً معقداً، وJackson يحتاج 3 JARs (~2 MB). أما **Gson** فـ JAR واحد صغير (**298 KB**) من Google، ناضج وموثوق ويختصر قراءة وكتابة JSON لسطرين فقط (`GSON.fromJson` و`GSON.toJson`)!
- `L32–L35` و`L41`: `com.sun.net.httpserver.HttpExchange` و`HttpServer` (خادم HTTP مدمج داخل JDK بدون Spring Boot!)، و`IOException`, `InputStream`, `SQLException`.
- `L37–L40`: `BigDecimal` (دقة مالية)، `InetSocketAddress` (`127.0.0.1`), `URLDecoder`, `StandardCharsets` (`UTF_8`).
- `L42–L44`: `LocalDate`, `LocalDateTime`, و**`YearMonth`** (مكتبة `java.time` الحديثة — `YearMonth` أُضيفت لإدارة **التقارير الشهرية** `YYYY-MM` بدقة مع الأشهر 28/29/30/31 يوماً والسنوات الكبيسة!).
- `L45–L52`: `ArrayList`, `LinkedHashMap` (يحافظ على ترتيب مفاتيح JSON بعكس `HashMap`), `List`, `Map`, `UUID`, `ConcurrentHashMap` (آمن لتعدد الخيوط لـ `SESSIONS`), `Executors` (`FixedThreadPool(8)`), و`AtomicLong` (عدّاد ذري لترقيم أحداث ESP32).

### إعداد `Gson` والمتغيرات الساكنة و`DEVICE_LISTENER` (`L55–L107`)
- **`L56–L62` (إعداد `GSON` المخصص — ليش كل سطر مهم هنا؟)**:
  ```java
  private static final Type JSON_MAP_TYPE = new TypeToken<Map<String, Object>>() { }.getType();
  private static final Gson GSON = new GsonBuilder()
          .serializeNulls()
          .setObjectToNumberStrategy(ToNumberPolicy.LONG_OR_DOUBLE)
          .registerTypeAdapter(LocalDate.class, (JsonSerializer<LocalDate>) (src, t, c) -> new JsonPrimitive(src.toString()))
          .registerTypeAdapter(LocalDateTime.class, (JsonSerializer<LocalDateTime>) (src, t, c) -> new JsonPrimitive(src.toString()))
          .create();
  ```
  1. `JSON_MAP_TYPE`: يخبر Gson عبر `TypeToken<Map<String, Object>>` أن يحوّل جسم الطلب إلى `Map<String, Object>`.
  2. `.serializeNulls()`: يبقي الحقول التي قيمتها `null` ظاهرة في JSON (مثل `"rfidUid":null`, `"port":null`) لتوحيد شكل الكائنات مع `app.js`.
  3. `.setObjectToNumberStrategy(ToNumberPolicy.LONG_OR_DOUBLE)`: يمنع Gson من تحويل كل رقم صحيح داخل `Map` إلى `Double` (`5` → `5.0`)؛ فيحفظه كـ `Long`.
  4. `.registerTypeAdapter(LocalDate / LocalDateTime)`: ضروري في **Java 17+** لأن نظام الوحدات يمنع Gson من فحص حقول `java.time` الخاصة بالانعكاس (يرمي `InaccessibleObjectException`)؛ هذان السطران يحوّلانها بأمان إلى نص ISO مثل `"2026-12-22"`.
- `L63–L68`: `SESSIONS = new ConcurrentHashMap<>()` (مثال عملي للـ **Polymorphism**: القيمة `User` لكنها فعلياً `Admin` أو `Doctor` أو `Receptionist`) + نسخ ثابتة واحدة من الـ 5 DAOs (`USERS`, `PATIENTS`, `APPOINTMENTS`, `INVOICES`, `VITALS`).
- `L69–L75`: حالة الهاردوير: `DEVICE_SEQ (AtomicLong)` + 6 حقول **`volatile`** (`lastRfidUid`, `lastRfidSeq`, `lastHeartRate`, `lastHeartRateSeq`, `lastDeviceStatus`, `connectedPort`) للرؤية الفورية بين خيط القارئ وخيوط HTTP.
- **`L76–L104` (`DEVICE_LISTENER` — Anonymous Inner Class + رد فوري للـ ESP32!)**:
  - `L77–L87` (`onCardScanned`): يحدّث `lastRfidUid` ويرفع `DEVICE_SEQ.incrementAndGet()`، ثم يفحص فوراً `boolean accepted = PATIENTS.findByRfid(uid) != null;` ويرسل مباشرة إلى الـ ESP32 عبر `Esp32SerialManager.getInstance().sendLine(accepted ? "CARD:OK" : "CARD:DENY")` (وعند `SQLException` يرسل `"CARD:DENY"` في `L85`) — **ليش؟** لإعطاء استجابة LED/Buzzer فورية بأقل من 50ms على الجهاز المادي حتى لو المتصفح مغلق!
  - `L89–L93` (`onHeartRate`): يحدّث `lastHeartRate` و`lastHeartRateSeq`.
  - `L95–L103` (`onStatus`): يحدّث `lastDeviceStatus` ويستخرج اسم المنفذ بعد `"CONNECTED:"` (`substring(10)`) أو يصفّره عند `"DISCONNECTED"`.
- `L105–L107`: `private static HttpServer server;` و`private ClinicApiServer() { }`.

### التشغيل والإيقاف (`L109–L135`)
- `L109–L127` (`start`): يربط `HttpServer` على **`127.0.0.1` فقط** (Loopback للأمان لأن HTTP محلي بلا TLS)، يسجّل `/api/` و`/` عبر **Method References** (`ClinicApiServer::handle`, `::handleStatic`), ينشئ `FixedThreadPool(8)` بخيوط `Daemon` باسم `"clinic-api"` (`L114–L116`)، يسجّل `DEVICE_LISTENER`، ويحاول الاتصال التلقائي بالمنفذ الموجود في `config.properties` (`L121–L125`).
- `L129–L135` (`stop`): يفك المستمع، يقطع الـ ESP32، يوقف `server.stop(1)`، ويمسح `SESSIONS`.

### الملفات الثابتة والمعالج المركزي والمصادقة (`L137–L223`)
- `L137–L173` (`handleStatic`): يرفض غير `GET` بـ `405`، ويطبق **Allowlist صارمة** (`/`, `/index.html`, `/app.css`, `/app.js`) لمنع Path Traversal، ويقرأ من الـ Classpath بـ `try-with-resources` مع `Cache-Control: no-store`.
- `L175–L197` (`handle`): يمرّر `POST /api/login` (`L179`) بدون مصادقة، ثم يفرض `authenticated(x)` (`L180`)، يخدم `POST /api/logout` (`L181`)، ثم `route(...)` (`L182`). *(ملاحظة التنظيف: حُذف `/api/health` و`/api/me` غير المستعملَين!).*
  - `L183–L193`: خريطة الاستثناءات المركزية: `ApiError` → `ex.status`، `IllegalArgumentException` → `400`، `IllegalStateException` و`SQLException` → `409`، و`Exception` → `500`.
- `L199–L209` (`login`): يتحقق `user == null || !user.isActive() || !PasswordUtil.verify(...)` بنفس رسالة الخطأ (منع Username Enumeration)، يولّد توكن 64 حرفاً من `UUID`ين، ويحفظه في `SESSIONS`.
- `L211–L223` (`logout` و`authenticated`): يقرآن ترويسة `Authorization: Bearer <token>` عبر `substring(7)`.

### الموجّه `route` (`L225–L306`) والـ Handlers الـ 30 (`L308–L537`)
- `L226–L233`: يوجّه إلى `dashboard`, `reportsSummary`, `users`, `userAction` (`substring(11)`), `patients`, `patient` (`substring(14)`), `appointments`, `appointmentAction` (`substring(18)`).
- `L234–L244` (`GET /api/queue/today`): الاستقبال/المدير (`MANAGE_APPOINTMENTS`) يرى كل الطابور، والطبيب (`VIEW_OWN_APPOINTMENTS`) يرى طابوره فقط.
- `L245–L248` (`POST /api/queue/next`): يستدعي `APPOINTMENTS.callNext()`.
- `L249–L254` (`GET /api/doctors`): قائمة الأطباء الفعّالين وأجورهم.
- `L255–L260` (`/api/invoices` و`POST /api/invoices/{id}/paid`): يقتطع المعرّف بـ `substring(14, path.length() - 5)` وينفّذ `INVOICES.markPaid(id)`.
- `L261–L303` (`GET /api/rfid/{uid}` و`/api/device/ports|connect|disconnect|state`): البحث بالبطاقة وإدارة اتصال ESP32 واستطلاع القراءات.
- `L304–L305`: `/api/vitals` → `vitals`، وأي مسار آخر → `ApiError(404)`.
- `L308–L322` (`dashboard`): 5 مؤشرات للجميع + الأرقام المالية الـ 3 **فقط** لمن يملك `MANAGE_BILLING` أو `VIEW_REPORTS`.
- **`L324–L369` (`reportsSummary` — قلب المالية الأسبوعية + التقارير الشهرية!)**:
  - `L325`: `requireAny(user, Permission.MANAGE_BILLING, Permission.VIEW_REPORTS)`.
  - `L327–L330`: يقرأ `?month=YYYY-MM` بـ `YearMonth.parse(...)` (والافتراضي `YearMonth.now()`) ويبني **النطاق نصف المفتوح `[mStart, mEnd)`**: `mStart = ym.atDay(1)` و`mEnd = ym.plusMonths(1).atDay(1)`.
  - `L332–L337`: يحسب `weeklyRevenue` (آخر 7 أيام لصفحة المالية) بحلقة `for (int i = 6; i >= 0; i--)` لملء الأيام الفارغة بصفر.
  - `L339–L353`: يجلب `monthApptsByDay` و`monthPaidByDay` للشهر المختار، ثم يقسّم الشهر إلى **4–5 أسابيع تقويمية** (`1 - 7`, `8 - 14`, `15 - 21`, `22 - 28`, `29 - آخر الشهر`) ويجمع لكل أسبوع عدد المواعيد وإجمالي المدفوعات في `monthlyWeeks`.
  - `L355–L368`: يرسل 12 حقلاً تشمل `month`, `patients`, `revenueToday`, `paidInvoices`, `unpaidInvoices`, `weeklyRevenue`, `monthlyAppointments`, `monthlyCompleted`, `monthlyPaid`, `monthlyUnpaid`, `monthlyWeeks`, و`doctorStats(mStart, mEnd)`.
- `L371–L411` (`patients` و`patient`): CRUD كامل + `GET /api/patients/{id}/history` (يُدرج `invoices` فقط لمن يملك `MANAGE_BILLING || VIEW_REPORTS` في `L399–L401`).
- `L413–L446` (`appointments`): `GET` لمواعيد اليوم/تاريخ محدد (والطبيب يرى مواعيده فقط بـ `findByDoctorAndDate`)، و`POST` لتسجيل الوصول الفوري مباشرة بحالة `WAITING` و`checkedInAt = now` مع التحقق الصارم من `priority` (`NORMAL`/`URGENT`/`EMERGENCY`). *(تم تنظيف وحذف `date=all` و`parseDateTime` وفرع الحجز المستقبلي غير المستعمل!).*
- `L448–L472` (`appointmentAction`): `/{id}/cancel` (`L451–L455`: يمنع إلغاء غير `SCHEDULED`/`WAITING` بـ `409`) و`/{id}/complete` (`L456–L470`: للطبيب لموعده فقط أو المدير، يمنع إعادة إكمال `COMPLETED`/`CANCELLED` بـ `409`، يتطلب `diagnosis` غير فارغ، يحفظ `treatmentNotes`، ويستدعي `new BillingService().createConsultationInvoice(a, user)` في `L469`). *(تم حذف `check-in` غير المستعمل).*
- `L474–L505` (`users` و`userAction`): إدارة المستخدمين للمدير فقط مع منع إيقاف حسابه الحالي (`409` في `L493`).
- `L507–L523` (`invoices`): `GET` (الكل أو `?status=unpaid`) و`POST` (يتحقق `amount > 0` دون حقل `type` بعد حذفه).
- `L525–L537` (`vitals`): `POST` فقط (`L526`: غير `POST` → `405` بعد حذف `GET /api/vitals` غير المستعمل)، يتحقق من النطاق المنطقي `20 <= hr <= 250` (`L530`).

### الدوال المساعدة (`L539–L604`)
- `L539–L546`: `patientFrom` و`validatePatient`.
- `L547–L551`: محوّلات الـ DTO الآمنة (`userDto`, `patientDto`, `appointmentDto`, `invoiceDto` [بدون `type`!], `vitalDto`) — لا تسرّب `passwordHash` أو `salt` أبداً.
- `L553–L570`: `dateQuery`, `query`, `body`, `optionalBody`, و`parseJsonObject` (`GSON.fromJson(raw, JSON_MAP_TYPE)` في `L564` مع تحويل `JsonParseException` إلى `IllegalArgumentException` ← `400`).
- `L571–L602`: `str`, `nonBlank`, `optionalStr`, `integer` (بـ Pattern Matching `v instanceof Number n`), `intPart`, `applyPassword`, `applyDoctorFields` (`L582–L589`: يرفض أجرة سالبة), `require`, `requireAny` (`Permission...`), `sendText`, `map(Object... pairs)`, `send` (`GSON.toJson(value)` في `L602`).
- `L604`: `private static final class ApiError extends RuntimeException`.

---

## الملف 3: [BillingService.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/BillingService.java) (36 سطراً) + دراسة معمّقة لمنطق الفوترة والمالية والتقارير الشهرية

### الشرح سطراً بسطر لملف `BillingService.java`
- `L1–L12`: يستورد `InvoiceDao`, `UserDao`, والنماذج (`Appointment`, `Doctor`, `Invoice`, `InvoiceStatus`, `User` — **بدون `InvoiceType`**!), و`BigDecimal`, `SQLException`.
- `L14–L16`: `public class BillingService` — يحتوي حقلين `private final` (`invoiceDao`, `userDao`) بتطبيق **Composition**.
- `L18–L35` (`createConsultationInvoice(Appointment appt, User current)`):
  - `L19`: يجلب المستخدم صاحب `appt.getDoctorId()` من قاعدة البيانات.
  - `L20–L23`: `BigDecimal fee = BigDecimal.ZERO;` ثم **Pattern Matching `if (u instanceof Doctor doc)`** يقرأ `doc.getConsultationFee()`.
  - `L24–L32`: يبني كائن `Invoice`: `patientId = appt.getPatientId()`، `referenceId = appt.getId()`، `amount = fee` (لقطة سعرية **Price Snapshot**!)، `status = InvoiceStatus.UNPAID`، **`description = "استشارة — " + appt.getDoctorName()`** (`L29` — وصف عربي متناسق مع الواجهة!)، و`createdBy = current.getId()` بشرط `current != null`.
  - `L33–L34`: يحفظ الفاتورة عبر `invoiceDao.insert(inv)` ويعيدها.

### دراسة معمّقة: منطق الفوترة والمالية والتقارير الشهرية — «ليش سويناه كذا ومو بغير طريقة؟»
1. **ليش الفاتورة تتولّد لحظة `complete` ومو لحظة الحجز؟** لأن الموعد قد يُلغى (`CANCELLED`)؛ توليدها عند `complete` يضمن أن الكشف تم فعلاً، ومنع إكمال موعد `COMPLETED`/`CANCELLED` (`409` في `L460–L462`) يمنع توليد فاتورتين لنفس الزيارة.
2. **ليش ننسخ `consultationFee` في `invoices.amount` بدل قراءتها حياً من `users`؟** حتى لو رفع الطبيب أجرته الشهر القادم، تبقى الفواتير السابقة محتفظة بسعرها التاريخي الدقيق!
3. **ليش حذفنا `InvoiceType` (`TREATMENT` / `OTHER`)؟** لأن العيادة لا تملك صيدلية فكانت خانة «وصفة الطبيب» 0% دائماً بلا ربط تلقائي، ومع حذف «أخرى» بقيت قيمة واحدة فقط بلا معنى؛ واستبدلنا الدائرة بـ **المدفوعة مقابل غير المدفوعة** (مؤشر مالي حيوي!) مع بقاء `reference_id` و`description` كافيين لكل فاتورة.
4. **ليش فصلنا «المالية» (يومية/أسبوعية) عن «التقارير» (شهرية)؟** موظف الاستقبال والمدير يحتاجون في **المالية** لمتابعة صندوق اليوم وآخر 7 أيام وتحصيل الفواتير المعلّقة فوراً؛ أما المدير فيحتاج في **التقارير** لمراجعة شهر مغلق (`YYYY-MM`) بأسابيعه وأداء كل طبيب فيه وطباعته على ورق A4 أو تصديره لـ Excel بدون أي تكرار بين الشاشتين.
5. **ليش `BigDecimal` + `NUMERIC(10, 2)` ومو `double`؟** لأن `double` يسبب أخطاء تقريب ثنائية (`0.1 + 0.2 != 0.3`)، بينما `BigDecimal` يحفظ الدقة العشرية المطلقة ونقارنه بـ `compareTo`.
6. **ليش `COALESCE(paid_at, created_at)` والنطاق نصف المفتوح `[mStart, mEnd)`؟** المحاسبة النقدية تحسب الإيراد يوم الدفع الفعلي (`paid_at`)؛ والنطاق `>= start AND < end` لا يُسقط آخر ميكروثانية من الشهر مثل `BETWEEN` ولا يعطّل فهارس PostgreSQL مثل `EXTRACT(MONTH)`.

---

## الملف 4: [PasswordUtil.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/PasswordUtil.java) (57 سطراً) — التشفير الصافي بـ `PBKDF2`

### المكتبات والـ `imports` (`L3–L7`) — ليش هاي المكتبات؟
- `L3–L4`: `SecretKeyFactory` و`PBEKeySpec` من `javax.crypto` (مبنية داخل JDK لتنفيذ **`PBKDF2WithHmacSHA256`** بدون مكتبات خارجية).
- `L5`: `MessageDigest` — لاستخدام **`MessageDigest.isEqual(...)`** (مقارنة ثابتة الزمن ضد Timing Attacks).
- `L6`: `SecureRandom` — مولّد عشوائي مشفّر من نظام التشغيل (**ليش مو `Random`؟** لأن `Random` قابل للتنبؤ!).
- `L7`: `HexFormat` (Java 17+) — يحوّل `byte[]` إلى Hex والعكس بسطر واحد نظيف.

### الشرح سطراً بسطر (`L10–L57`)
- `L10–L15`: `public final class PasswordUtil`، `ITERATIONS = 310_000` (`L12` — معيار OWASP لإبطاء هجمات التخمين)، `KEY_BITS = 256` (`L13`), ومُنشئ خاص (`L15`).
- `L17–L21` (`generateSalt`): يولّد `byte[16]` عشوائياً فريداً لكل مستخدم ويحوّله إلى 32 حرف Hex (يمنع Rainbow Tables).
- `L23–L35` (`hash`):
  - `L24`: حارس `if (password == null || saltHex == null) throw new IllegalArgumentException(...)`.
  - `L26`: يحوّل `password` إلى `char[]` داخل `PBEKeySpec` ويمسحها فوراً في **`L33: finally { spec.clearPassword(); }`** حتى لا تبقى في الذاكرة!
  - `L29`: يعيد الصيغة الموصّفة ذاتياً `"pbkdf2$" + ITERATIONS + "$" + hex` (تسمح بزيادة عدد الدورات مستقبلاً دون كسر كلمات المرور القديمة).
- `L37–L56` (`verify`):
  - `L38–L40`: يتحقق أن كل المدخلات غير `null` وأن الـ Hash يبدأ بـ `"pbkdf2$"` (نسخة نظيفة تماماً بلا بقايا `SHA-256`).
  - `L42–L45`: يقسم على `"\\$"` (بحد 3) ويتحقق **`100_000 <= iterations <= 2_000_000`** (`L45`: حماية مزدوجة من هجوم التخفيض وهجوم إرهاق المعالج DoS).
  - `L48–L51`: يعيد اشتقاق المفتاح ويقارن عبر **`MessageDigest.isEqual(...)`** (`L49`) بزمن ثابت يمنع Timing Attacks، ثم يمسح `spec.clearPassword()` في `L51`.
