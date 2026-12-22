# الدليل الهندسي الكامل لمشروع «عيادتي» (Clinic Management System)

> [!NOTE]
> هذا الدليل يشرح المشروع بالكامل **ملفاً بملف ومجلداً بمجلد** بتسلسل هرمي مترابط: من البنية العامة وتشغيل النظام، مروراً بقاعدة البيانات وطبقات الـ Java (Models → Config → DAO → Service → Hardware → API → Main)، ثم المنطق المالي والتقارير، وصولاً إلى الواجهة الأمامية الكاملة (`index.html`, `app.css`, `app.js`)، مع توضيح **كل مبدأ OOP وأنماط التصميم (Design Patterns)** وأين ولماذا استُخدمت.

---

## 0. النظرة الهرمية الشاملة وترابط المجلدات (Architecture & Folder Hierarchy)

يعتمد المشروع على معمارية متعددة الطبقات (**Layered Architecture**) محلية بالكامل:
- **طبقة العرض (Presentation Layer)**: واجهة ويب عربية RTL (`HTML + CSS + JS`) يقدّمها خادم Java محلي على `http://127.0.0.1:8765/`.
- **طبقة الـ API والخادم (API / Controller Layer)**: `com.clinic.api` تستقبل طلبات HTTP بصيغة JSON، تتحقق من الجلسة والصلاحيات والمدخلات، وتستدعي الخدمات والـ DAOs.
- **طبقة الخدمات (Service Layer)**: `com.clinic.service` تعزل منطق الأمان (`PasswordUtil`) ومنطق الفوترة التلقائية (`BillingService`).
- **طبقة الوصول للبيانات (Data Access Layer)**: `com.clinic.dao` تتعامل مع PostgreSQL عبر `JDBC` ووراثة `BaseDao<T>` وواجهة `GenericDao<T>`.
- **طبقة النماذج (Domain / Model Layer)**: `com.clinic.model` تحتوي على الكيانات (`Patient`, `Appointment`, `Invoice`, `VitalSign`)، هرم المستخدمين (`User` ← `Admin`, `Doctor`, `Receptionist`)، المصنع (`UserFactory`)، والتعدادات (`Enums`).
- **طبقة الإعدادات والاتصال (Configuration Layer)**: `com.clinic.config` تقرأ `config.properties`، تدير اتصالات قاعدة البيانات، وتنشئ الجداول والبيانات الأولية تلقائياً.
- **طبقة الهاردوير (Hardware Layer)**: `com.clinic.hardware` تدير الاتصال التسلسلي مع ESP32 (`RC522 RFID` + `MAX30102 Heart Rate`) باستخدام `jSerialComm` ونمط Observer.

```mermaid
flowchart TD
    UI["الواجهة الأمامية\nsrc/main/resources/web/\n(index.html, app.css, app.js)"]
    MAIN["نقطة التشغيل\ncom.clinic.Main"]
    API["طبقة الـ API والخادم\ncom.clinic.api/\n(ClinicApiServer, Json)"]
    SVC["طبقة الخدمات\ncom.clinic.service/\n(BillingService, PasswordUtil)"]
    HW["طبقة الهاردوير\ncom.clinic.hardware/\n(Esp32SerialManager, DeviceListener)"]
    DAO["طبقة البيانات\ncom.clinic.dao/\n(GenericDao, BaseDao, 5 DAOs)"]
    MODEL["طبقة النماذج والـ OOP\ncom.clinic.model/\n(User Hierarchy, UserFactory, 4 Entities, 5 Enums)"]
    CFG["طبقة الإعدادات\ncom.clinic.config/\n(AppConfig, DatabaseConnection, DatabaseInitializer)"]
    DB[("PostgreSQL\nschema.sql\n5 Tables")]
    ESP["جهاز ESP32\n(RFID + Heart Rate)"]

    MAIN --> CFG
    MAIN --> API
    UI <-->|"HTTP / JSON\n(127.0.0.1:8765)"| API
    API --> SVC
    API --> DAO
    API --> HW
    API --> MODEL
    SVC --> DAO
    SVC --> MODEL
    DAO --> CFG
    DAO --> MODEL
    CFG --> DB
    DAO <-->|"JDBC SQL"| DB
    HW <-->|"Serial COM\n(jSerialComm)"| ESP
    HW -.->|"Observer Callback"| API
```

### شجرة المشروع الكاملة (40 ملفاً نصياً/مصدرياً + مكتبتا JAR = 42 ملفاً)

| المسار | عدد الملفات | الوظيفة وعلاقته بالبقية |
| --- | :---: | --- |
| الجذر (`build.bat`, `run.bat`, `config.properties`, `README.md`, `.vscode/settings.json`) | 5 | البناء، التشغيل، إعدادات القاعدة والمنفذ، إعدادات المحرر، والتوثيق. |
| `lib/` (`postgresql-42.7.4.jar`, `jSerialComm-2.11.0.jar`) | 2 JAR | مشغّل JDBC لـ PostgreSQL ومكتبة الاتصال التسلسلي COM. |
| `src/main/resources/schema.sql` | 1 | تعريف الجداول والقيود لـ PostgreSQL؛ يقرؤه `DatabaseInitializer`. |
| `src/main/java/com/clinic/model/` | 14 | الكيانات، هرم المستخدمين، الصلاحيات، المصنع، والتعدادات (القلب المشترك لكل الطبقات). |
| `src/main/java/com/clinic/config/` | 3 | قراءة الإعدادات، إدارة اتصال DB لكل Thread، وتهيئة الجداول. |
| `src/main/java/com/clinic/dao/` | 7 | واجهة `GenericDao<T>`، الأب المجرد `BaseDao<T>`، و5 كلاسات DAO للـ 5 جداول. |
| `src/main/java/com/clinic/service/` | 2 | التشفير `PasswordUtil` وتوليد فواتير الاستشارة `BillingService`. |
| `src/main/java/com/clinic/hardware/` | 2 | واجهة المراقب `DeviceListener` ومدير الاتصال التسلسلي `Esp32SerialManager`. |
| `src/main/java/com/clinic/api/` | 2 | محلل JSON الخاص `Json` وخادم HTTP + REST API `ClinicApiServer`. |
| `src/main/java/com/clinic/Main.java` | 1 | نقطة الدخول `main` التي تربط `DatabaseInitializer` و`ClinicApiServer` وتفتح المتصفح. |
| `src/main/resources/web/` | 3 | الواجهة الرسومية (`index.html`, `app.css`, `app.js`) المستضافة عبر `ClinicApiServer`. |

---

## 1. ملفات الجذر، البناء، الإعدادات، وقاعدة البيانات

### 1.1 ملف [config.properties](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/config.properties)
- **المتغيرات (7 مفاتيح)**:
  - `db.host=localhost`، `db.port=5432`، `db.name=clinic_db`، `db.user=postgres`، `db.password=KHkh0770`: بيانات الاتصال بـ PostgreSQL.
  - `serial.port=COM3`، `serial.baud=115200`: المنفذ الافتراضي وسرعة الاتصال التسلسلي مع ESP32.
- **العلاقة**: يقرؤه [AppConfig.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/AppConfig.java) مرة واحدة عند بدء التشغيل، وتُستخدم قيمه في `DatabaseConnection` و`DatabaseInitializer` و`ClinicApiServer`.

### 1.2 ملف [build.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/build.bat)
- **آلية العمل خطوة بخطوة**:
  1. يبحث عن `javac.exe` أولاً داخل `%JAVA_HOME%\bin`، وإذا لم يُضبط يبحث في `PATH`.
  2. يمسح مجلد `out` بالكامل ويعيد إنشاءه لمنع بقاء ملفات `.class` قديمة.
  3. يجمع مسارات كل ملفات `*.java` داخل `src\main\java` في ملف مؤقت `sources.txt` مع تحويل `\` إلى `/`.
  4. يشغّل `javac --release 17 -encoding UTF-8 -cp "lib/*" -d out @sources.txt` لضمان التوافق مع Java 17+ ودعم النصوص العربية UTF-8.
  5. يحذف `sources.txt` ثم ينسخ كل محتويات `src\main\resources\*` (`schema.sql` ومجلد `web/`) إلى `out\` حتى تصبح على الـ Classpath.

### 1.3 ملف [run.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/run.bat)
- **آلية العمل**:
  1. يثبّت مجلد العمل على مجلد المشروع عبر `cd /d "%~dp0"` لضمان قراءة `config.properties` و`out` و`lib` حتى عند التشغيل من خارج المجلد.
  2. ينفّذ `call build.bat` أولاً لضمان أن النسخة المترجمة محدثة دائماً؛ إذا فشل البناء يتوقف (`if errorlevel 1 exit /b 1`).
  3. يكتشف تلقائياً `java.exe` بإصدار **JDK 17+** (يفحص `JAVA_HOME` ثم `C:\Program Files\Java\jdk*` مع تخطي `jdk1.8*`، وإذا لم يجدهما يرجع للبحث عن `java.exe` في `PATH`).
  4. يشغّل: `"%JAVA_CMD%" --enable-native-access=ALL-UNNAMED -cp "out;lib/*" com.clinic.Main %*`.
     - لماذا `--enable-native-access=ALL-UNNAMED`؟ لأن Java 24+ تقيّد تحميل المكتبات الأصلية (`jSerialComm.dll`) بدون هذا العلم.
     - `%*` يمرر أي وسيط مثل `--check` أو `--api` مباشرة إلى `Main.main(args)`.
  5. عند خروج البرنامج بخطأ (`errorlevel 1`) وفي الوضع التفاعلي بدون وسائط (`if "%~1"=="" pause`) يوقف النافذة ليقرأ المستخدم رسالة الخطأ.

### 1.4 ملف [.vscode/settings.json](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/.vscode/settings.json) و[README.md](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/README.md)
- `.vscode/settings.json`: يضبط مسارات المصدر (`src/main/java`, `src/main/resources`)، مسار الإخراج (`out`)، المكتبات (`lib/**/*.jar`)، `JDK 27`، وترميز `utf8` لبيئة VS Code.
- `README.md`: توثيق سريع لمتطلبات التشغيل والحسابات الافتراضية ومكونات المشروع.

### 1.5 مخطط قاعدة البيانات [schema.sql](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/schema.sql)

```mermaid
erDiagram
    users ||--o{ appointments : "doctor_id / created_by"
    users ||--o{ invoices : "created_by"
    users ||--o{ vital_signs : "measured_by"
    patients ||--o{ appointments : "patient_id (CASCADE)"
    patients ||--o{ invoices : "patient_id (CASCADE)"
    patients |o--o{ vital_signs : "patient_id (nullable, CASCADE)"

    users {
        SERIAL id PK
        VARCHAR username UK
        VARCHAR password_hash
        VARCHAR salt
        VARCHAR full_name
        VARCHAR role "CHECK ADMIN/RECEPTIONIST/DOCTOR"
        VARCHAR specialty
        NUMERIC consultation_fee "NUMERIC(10,2)"
        BOOLEAN active
        TIMESTAMP created_at
    }
    patients {
        SERIAL id PK
        VARCHAR full_name
        VARCHAR national_id UK
        VARCHAR gender
        DATE birth_date
        VARCHAR phone
        VARCHAR address
        VARCHAR blood_type
        VARCHAR rfid_uid UK
        TEXT notes
        TIMESTAMP created_at
    }
    appointments {
        SERIAL id PK
        INT patient_id FK
        INT doctor_id FK
        TIMESTAMP appointment_time
        VARCHAR status "SCHEDULED/WAITING/IN_PROGRESS/COMPLETED/CANCELLED"
        TIMESTAMP checked_in_at
        VARCHAR priority "NORMAL/URGENT/EMERGENCY"
        TEXT reason
        TEXT diagnosis
        TEXT treatment_notes
        INT created_by FK
        TIMESTAMP created_at
    }
    invoices {
        SERIAL id PK
        INT patient_id FK
        VARCHAR type "CONSULTATION/TREATMENT/OTHER"
        INT reference_id
        NUMERIC amount "NUMERIC(10,2)"
        VARCHAR status "UNPAID/PAID"
        TEXT description
        INT created_by FK
        TIMESTAMP created_at
        TIMESTAMP paid_at
    }
    vital_signs {
        SERIAL id PK
        INT patient_id FK
        INT heart_rate
        INT measured_by FK
        TIMESTAMP measured_at
    }
```

- **أهم الشروط والقيود في `schema.sql`**:
  - `CREATE TABLE IF NOT EXISTS` وجمل التحديث الآمنة (`ALTER TABLE`) تجعل السكربت **Idempotent** (آمن للتشغيل عند كل إقلاع بدون حذف البيانات)، وتشمل تحديداً تحديث القيود والأعمدة: `users_role_check`، وإضافة `appointments.checked_in_at` و`appointments.priority (DEFAULT 'NORMAL')` و`appointments.treatment_notes`، وتحديث `appointments_status_check` و`appointments_priority_check` و`invoices_type_check`.
  - `ON DELETE CASCADE` على `patient_id` في `appointments` و`invoices` و`vital_signs`: عند حذف مريض تُحذف مواعيده وفواتيره وقياسات نبضه تلقائياً دون تعارض Foreign Key (مع ملاحظة أن `vital_signs.patient_id` يقبل `NULL` بخلاف `appointments.patient_id` و`invoices.patient_id` الـ `NOT NULL`، بينما مفاتيح `users(id)` لا تستخدم `CASCADE` لحفظ سجل الموظفين والأطباء).
  - `NUMERIC(10, 2)` لـ `consultation_fee` و`invoices.amount`: يضمن دقة مالية عشرية مطلقة (تطابق `BigDecimal` في Java).
  - `CHECK` constraints تحمي البيانات على مستوى قاعدة البيانات نفسها حتى لو جاءت من خارج التطبيق.

---

## 2. طبقة النماذج والـ OOP (`src/main/java/com/clinic/model/`)

هذا المجلد هو **قلب الـ OOP في المشروع**؛ كل الطبقات الأخرى (`dao`, `service`, `api`) تعتمد على كائناته.

```mermaid
classDiagram
    class User {
        <<abstract>>
        -int id
        -String username
        -String passwordHash
        -String salt
        -String fullName
        -boolean active
        -LocalDateTime createdAt
        +getRole()* Role
        +getPermissions()* Set~Permission~
        +hasPermission(Permission) boolean
        +toString() String
    }
    class Admin {
        -Set~Permission~ PERMISSIONS$
        +getRole() Role
        +getPermissions() Set~Permission~
    }
    class Doctor {
        -Set~Permission~ PERMISSIONS$
        -String specialty
        -BigDecimal consultationFee
        +getRole() Role
        +getPermissions() Set~Permission~
        +toString() String
    }
    class Receptionist {
        -Set~Permission~ PERMISSIONS$
        +getRole() Role
        +getPermissions() Set~Permission~
    }
    class UserFactory {
        <<final>>
        -UserFactory()
        +create(Role)$ User
    }
    class Patient {
        -int id
        -String fullName
        -LocalDate birthDate
        -String rfidUid
        +getAge() Integer
        +setRfidUid(String) void
    }
    class Appointment {
        -int id
        -int patientId
        -int doctorId
        -AppointmentStatus status
        -String priority
        -String diagnosis
        -String treatmentNotes
    }
    class Invoice {
        -int id
        -int patientId
        -InvoiceType type
        -BigDecimal amount
        -InvoiceStatus status
    }
    class VitalSign {
        -int id
        -Integer patientId
        -int heartRate
        -Integer measuredBy
    }

    User <|-- Admin
    User <|-- Doctor
    User <|-- Receptionist
    UserFactory ..> User : creates
    User --> Role
    User --> Permission
    Appointment --> AppointmentStatus
    Invoice --> InvoiceType
    Invoice --> InvoiceStatus
```

### 2.1 التعدادات الخمسة (Enums — Type Safety)
1. **[Role.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Role.java)**: القيم `ADMIN`, `RECEPTIONIST`, `DOCTOR`. يمنع استخدام نصوص عشوائية للأدوار، ويُستخدم في `User`, `UserFactory`, `UserDao`, `ClinicApiServer`.
2. **[Permission.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Permission.java)**: القيم الثمانية: `MANAGE_USERS`, `MANAGE_PATIENTS`, `MANAGE_APPOINTMENTS`, `VIEW_OWN_APPOINTMENTS`, `MANAGE_BILLING`, `VIEW_REPORTS`, `RFID_LOOKUP`, `MEASURE_HEART_RATE`. يمثل نظام الصلاحيات الدقيق (RBAC).
3. **[AppointmentStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/AppointmentStatus.java)**: دورة حياة الموعد: `SCHEDULED` (مجدول) → `WAITING` (في الطابور) → `IN_PROGRESS` (عند الطبيب) → `COMPLETED` (مكتمل) أو `CANCELLED` (ملغى).
4. **[InvoiceStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/InvoiceStatus.java)**: حالتا الفاتورة `UNPAID` و`PAID`.
5. **[InvoiceType.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/InvoiceType.java)**: أنواع الفواتير `CONSULTATION` (استشارة)، `TREATMENT` (وصفة الطبيب)، `OTHER` (أخرى).

### 2.2 هرم المستخدمين والمصنع (Inheritance + Abstraction + Polymorphism + Factory)

#### [User.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/User.java)
- **النوع ومبادئ OOP**: `public abstract class User` — يطبق **Abstraction** (لا يمكن إنشاء `new User()` مباشرة)، **Encapsulation** (كل الحقول الـ 7 `private` مع Getters/Setters)، و**Polymorphism** (الدالة `hasPermission(Permission)` تستدعي الدالة المجردة `getPermissions()` التي تُنفَّذ حسب نوع الابن الفعلي وقت التشغيل).
- **المتغيرات**: `id (int)`, `username (String)`, `passwordHash (String)`, `salt (String)`, `fullName (String)`, `active (boolean = true)`, `createdAt (LocalDateTime)`.
- **الدوال والشروط**:
  - `public abstract Role getRole()` و`public abstract Set<Permission> getPermissions()`: تجبر كل كلاس ابن على تعريف دوره وصلاحياته.
  - `hasPermission(Permission)`: تعيد `getPermissions().contains(permission)`.
  - `toString()` (`@Override`): إذا كان `fullName != null` تعيد `fullName + " (" + getRole() + ")"` وإلا تعيد `username`.

#### [Admin.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Admin.java)
- **النوع وOOP**: `public class Admin extends User` — **Inheritance + Polymorphism**.
- **المتغير**: `private static final Set<Permission> PERMISSIONS = EnumSet.allOf(Permission.class)` — يمنح المدير **جميع** الصلاحيات الثمانية بكفاءة عالية (ثابت مشترك `static final` على مستوى الكلاس).
- **الدوال**: `@Override getRole()` يعيد `Role.ADMIN`، و`@Override getPermissions()` يعيد `PERMISSIONS`.

#### [Doctor.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Doctor.java)
- **النوع وOOP**: `public class Doctor extends User` — **Inheritance + Polymorphism + Encapsulation** (يضيف خصائص خاصة بالطبيب فقط لا يحتاجها المدير أو الاستقبال).
- **المتغيرات**:
  - `PERMISSIONS`: `VIEW_OWN_APPOINTMENTS`, `RFID_LOOKUP`, `MEASURE_HEART_RATE`.
  - `specialty (String)`: التخصص الطبي.
  - `consultationFee (BigDecimal = BigDecimal.ZERO)`: أجرة الاستشارة.
- **الدوال والشروط**:
  - `setConsultationFee(BigDecimal)`: شرط حماية `consultationFee != null ? consultationFee : BigDecimal.ZERO` يمنع `NullPointerException` في الفوترة.
  - `toString()` (`@Override`): يخصّص النص للطبيب بإلحاق `" - " + specialty` إذا كان التخصص غير فارغ.

#### [Receptionist.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Receptionist.java)
- **النوع وOOP**: `public class Receptionist extends User` — **Inheritance + Polymorphism**.
- **الصلاحيات (`PERMISSIONS`)**: `MANAGE_PATIENTS`, `MANAGE_APPOINTMENTS`, `MANAGE_BILLING`, `RFID_LOOKUP`, `MEASURE_HEART_RATE` (5 من أصل 8 صلاحيات؛ لا يملك `MANAGE_USERS` ولا `VIEW_OWN_APPOINTMENTS` ولا `VIEW_REPORTS`، علماً أنه يستطيع استدعاء `/api/reports/summary` لتشغيل رسوم صفحة المالية بفضل `requireAny(MANAGE_BILLING, VIEW_REPORTS)` بينما تبويب «التقارير» المستقل مخفي عنه في `ROLE_PAGES`).

#### [UserFactory.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/UserFactory.java)
- **النوع وOOP**: `public final class UserFactory` بـ constructor خاص (`private UserFactory()`) — يطبق **Factory Pattern**.
- **الدالة والشرط**: `public static User create(Role role)`:
  - شرط: إذا `role == null` يرمي `IllegalArgumentException`.
  - `switch (role)` يعيد `new Admin()` أو `new Receptionist()` أو `new Doctor()` بنوع مرجعي `User` (**Upcasting / Polymorphism**).
- **لماذا؟** حتى لا يتكرر `if/switch` إنشاء المستخدمين في `UserDao.map` و`ClinicApiServer.users`، وعند إضافة دور جديد نعدّل مكاناً واحداً فقط.

### 2.3 كيانات العمل الأربعة (Domain Entities — Encapsulation & Composition)

#### [Patient.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Patient.java)
- **المتغيرات (11 حقلاً `private`)**: `id`, `fullName`, `nationalId`, `gender`, `birthDate (LocalDate)`, `phone`, `address`, `bloodType`, `rfidUid`, `notes`, `createdAt (LocalDateTime)`.
- **المنطق والشروط داخل الكلاس**:
  - `getAge()`: خاصية محسوبة (**Derived Property**) — إذا `birthDate == null` تعيد `null`، وإلا تحسب `Period.between(birthDate, LocalDate.now()).getYears()`.
  - `setRfidUid(String)`: **Data Normalization** — إذا كانت القيمة غير فارغة تقوم بـ `trim().toUpperCase()`، وإلا تخزّن `null` (حتى لا يتكرر فراغ `""` مع قيد `UNIQUE` في PostgreSQL).
  - `toString()`: إذا `id == 0` تعيد `fullName` أو `"Walk-in (anonymous)"`، وإلا تضيف `[nationalId]` إن وُجد.

#### [Appointment.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Appointment.java)
- **المتغيرات (14 حقلاً `private`)**: `id`, `patientId`, `patientName` (من `JOIN`), `doctorId`, `doctorName` (من `JOIN`), `appointmentTime`, `status (AppointmentStatus = SCHEDULED)`, `priority (String = "NORMAL")`, `checkedInAt`, `reason`, `diagnosis`, `treatmentNotes` (وصفة الطبيب النصية), `createdBy (Integer)`, `createdAt`.
- **الشرط المهم**: `setPriority(String)` يحوّل أي قيمة `null` أو فارغة إلى `"NORMAL"`، وإلا يطبّق `trim().toUpperCase()`.
- **مبدأ OOP**: **Encapsulation + Composition** (يرتبط بـ `AppointmentStatus` ويمثل العلاقة بين `Patient` و`Doctor`).

#### [Invoice.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Invoice.java)
- **المتغيرات (11 حقلاً `private`)**: `id`, `patientId`, `patientName`, `type (InvoiceType = OTHER)`, `referenceId (Integer — رقم الموعد المرتبط)`, `amount (BigDecimal = ZERO)`, `status (InvoiceStatus = UNPAID)`, `description`, `createdBy (Integer)`, `createdAt`, `paidAt`.
- **الشرط المهم**: `setAmount(BigDecimal)` يمنع القيم `null` بتحويلها إلى `BigDecimal.ZERO`.

#### [VitalSign.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/VitalSign.java)
- **المتغيرات (7 حقول `private`)**: `id (int)`, `patientId (Integer — يقبل null لقياس سريع بدون مريض)`, `patientName`, `heartRate (int)`, `measuredBy (Integer)`, `measuredByName`, `measuredAt (LocalDateTime)`.
- **لماذا `Integer` بدل `int` لـ `patientId` و`measuredBy`؟** لأنها أعمدة تقبل `NULL` في قاعدة البيانات.

---

## 3. طبقة الإعدادات والاتصال (`src/main/java/com/clinic/config/`)

### 3.1 [AppConfig.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/AppConfig.java)
- **مبدأ OOP / Pattern**: **Eager Singleton Pattern** (`private static final AppConfig INSTANCE = new AppConfig()`, `private AppConfig()`, `public static AppConfig getInstance()`) + **Method Overloading** (`getJdbcUrl()` و`getJdbcUrl(String databaseName)`).
- **المتغيرات**: `INSTANCE`, `props (Properties)`.
- **الدوال والشروط**:
  - المُنشئ: يفحص `Files.exists(Path.of("config.properties"))` ويحمّل المفاتيح في `props`، وإن فشل يطبع تحذيراً ولا يسقط التطبيق (يعتمد على القيم الافتراضية).
  - `getDbHost()` (`"localhost"`), `getDbPort()` (`5432` مع `try/catch NumberFormatException`), `getDbName()` (`"clinic_db"`), `getDbUser()` (`"postgres"`).
  - `getDbPassword()`: يتحقق أولاً من متغير البيئة `System.getenv("CLINIC_DB_PASSWORD")`؛ إن وُجد يُفضَّل على `config.properties` (ممارسة أمان أفضل).
  - `getSerialPort()` (`"COM3"`), `getSerialBaud()` (`115200` مع معالجة خطأ التحويل).
  - `getJdbcUrl(String)` و`getJdbcUrl()`: يبنيان رابط `jdbc:postgresql://host:port/db`.

### 3.2 [DatabaseConnection.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseConnection.java)
- **مبدأ OOP / Pattern**: **Lazy Thread-Safe Singleton** (`private static DatabaseConnection instance` + `public static synchronized DatabaseConnection getInstance()` + `final class`).
- **المتغيرات**:
  - `connections (ThreadLocal<Connection>)`: يمنح كل خيط (Thread) في الـ HTTP Server اتصاله الخاص لمنع تصادم الـ Transactions بين الطلبات المتزامنة!
  - `lastValidatedAt (ThreadLocal<Long>)`: يحفظ آخر وقت تم فيه فحص صلاحية الاتصال (تحسين أداء كبير).
  - `openConnections (Set<Connection> = ConcurrentHashMap.newKeySet())`: يسجل جميع الاتصالات المفتوحة ليغلقها `closeAll()` عند إيقاف التطبيق.
- **الدوال والشروط**:
  - `getConnection()`: يفحص `needsValidation = (lastCheck == null || (now - lastCheck) > 15_000L)`. يعيد فتح اتصال جديد فقط إذا كان `connection == null` أو `isClosed()` أو (مرّ أكثر من 15 ثانية و`!connection.isValid(1)`). هذا يوفّر رحلة شبكة إلى PostgreSQL في كل استعلام ويجعل الواجهة سريعة جداً.
  - `closeAll()`: يُستدعى من `ShutdownHook` في `Main.java` ليغلق جميع الاتصالات وينظف الـ `ThreadLocal`.

### 3.3 [DatabaseInitializer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseInitializer.java)
- **النوع**: `public final class` (Utility Class بمُنشئ `private`).
- **الدوال وتسلسل التهيئة**:
  1. `init()`: النقطة الرئيسية التي يستدعيها `Main` ← تنفّذ `ensureDatabaseExists()` ← تجلب اتصال `DatabaseConnection` ← تشغّل `runSchema(conn)` ← تشغّل `seedInitialData(conn)` وتعيد عدد المستخدمين.
  2. `ensureDatabaseExists()`:
     - شرط أمان: `if (!dbName.matches("[a-zA-Z0-9_]+"))` يرمي `SQLException` لمنع حقن SQL في `CREATE DATABASE`.
     - يتصل بقاعدة النظام الافتراضية `"postgres"`، يفحص `pg_database` عبر `PreparedStatement`، وإذا لم تكن `clinic_db` موجودة ينشئها تلقائياً.
  3. `runSchema(conn)` + `loadSchemaResource()`: يقرأ `/schema.sql` من الـ Classpath بترميز UTF-8، يقسمه عند `;`، وينفذ كل جملة غير فارغة.
  4. `seedInitialData(conn)` + `insertUser(...)`: يعدّ صفوف `users`؛ **فقط إذا كان العدد `0`** يزرع الحسابات الافتراضية الثلاثة (`admin`/`admin123`, `reception`/`rec123`, `doctor`/`doc123` بأجرة `25000`) مشفّرة عبر `PasswordUtil`.

---

## 4. طبقة الوصول لقاعدة البيانات (`src/main/java/com/clinic/dao/`)

هذه الطبقة مثال عملي متكامل على **Abstraction + Generics + Inheritance + Template Method Pattern + DRY**.

```mermaid
classDiagram
    class GenericDao~T~ {
        <<interface>>
        +findById(int) T
        +findAll() List~T~
        +insert(T) void
        +update(T) void
        +delete(int) void
    }
    class BaseDao~T~ {
        <<abstract>>
        #conn() Connection
        #map(ResultSet)* T
        #queryOne(String, Object...) T
        #queryList(String, Object...) List~T~
        #queryInt(String, Object...) int
        #queryDecimal(String, Object...) BigDecimal
        #executeUpdate(String, Object...) int
        #executeInsert(String, Object...) int
        #getNullableInt(ResultSet, String) Integer
        #getLocalDateTime(ResultSet, String) LocalDateTime
        -bind(PreparedStatement, Object...) void
    }
    GenericDao <|.. BaseDao
    BaseDao <|-- UserDao
    BaseDao <|-- PatientDao
    BaseDao <|-- AppointmentDao
    BaseDao <|-- InvoiceDao
    BaseDao <|-- VitalSignDao
```

### 4.1 [GenericDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/GenericDao.java)
- **مبدأ OOP**: **Interface + Generics (`<T>`)** — يعرّف عقد CRUD الموحّد (`findById`, `findAll`, `insert`, `update`, `delete`) لأي كيان في النظام.

### 4.2 [BaseDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/BaseDao.java)
- **مبدأ OOP**: **Abstract Class + Generics + Template Method Pattern**.
- **كيف يعمل Template Method هنا؟** الدوال `queryOne` و`queryList` في الأب تدير كامل خطوات JDBC (فتح `PreparedStatement`، ربط المعاملات عبر `bind`، تنفيذ الاستعلام، إغلاق الموارد بـ `try-with-resources`) ثم تستدعي الدالة المجردة `map(rs)` التي ينفذها كل كلاس ابن بطريقته الخاصة لتحويل الصف إلى كائن (`Patient`, `User`, `Appointment`, `Invoice`, `VitalSign`).
- **شرح الدوال**:
  - `conn()`: تجلب اتصال الـ Thread الحالي من `DatabaseConnection.getInstance()`.
  - `queryOne(sql, params...)` / `queryList(sql, params...)`: ترجع كائناً واحداً (أو `null`) أو قائمة كائنات.
  - `queryInt(sql, params...)` / `queryDecimal(sql, params...)`: للاستعلامات التجميعية (`COUNT(*)`, `SUM(amount)`).
  - `executeUpdate(sql, params...)`: تنفذ `UPDATE`/`DELETE` وتعيد عدد الصفوف المتأثرة.
  - `executeInsert(sql, params...)`: تنفذ `INSERT` مع `Statement.RETURN_GENERATED_KEYS` وتعيد الـ `id` المولّد تلقائياً.
  - `getNullableInt(rs, col)`: تحل مشكلة JDBC حيث `rs.getInt` يعيد `0` عند `NULL` عبر فحص `rs.wasNull()`.
  - `getLocalDateTime(rs, col)`: تحوّل `Timestamp` بأمان إلى `LocalDateTime` أو `null`.
  - `bind(ps, params...)`: تربط المعاملات تلقائياً (تحوّل `LocalDate` إلى `java.sql.Date` و`LocalDateTime` إلى `Timestamp` والباقي عبر `ps.setObject`) لمنع SQL Injection بالكامل.

### 4.3 الكلاسات الخمسة الوارثة من `BaseDao<T>`

1. **[UserDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/UserDao.java)** (`extends BaseDao<User>`):
   - `findById`, `findByUsername`, `findAll`, `delete`: استعلامات مباشرة بسطر واحد عبر `BaseDao`.
   - `updatePasswordCredentials(userId, hash, salt)`: تُستخدم عند الترقية التلقائية لكلمات المرور من SHA-256 إلى PBKDF2.
   - `findDoctors()`: تستعلم عن `role = 'DOCTOR' AND active = TRUE` وتحوّل النتيجة إلى `List<Doctor>` (تُستخدم في قوائم اختيار الطبيب).
   - `insert(User)` و`update(User)`: تستخدمان **Pattern Matching (`user instanceof Doctor doc`)** لاستخراج `specialty` و`consultationFee` للطبيب فقط، وإعطاء `null` و`BigDecimal.ZERO` لبقية الأدوار.
   - `map(ResultSet)`: تستدعي **`UserFactory.create(role)`** لإنتاج الكائن الحقيقي (`Admin` أو `Receptionist` أو `Doctor`) وتعبئة حقول `Doctor` إذا كان `user instanceof Doctor`.

2. **[PatientDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/PatientDao.java)** (`extends BaseDao<Patient>`):
   - `findByRfid(uid)`: شرط `uid == null || uid.isBlank()` يعيد `null`، وإلا يبحث بـ `UPPER(rfid_uid) = UPPER(?)` لعدم حساسية حالة الأحرف.
   - `search(text)`: إذا النص فارغ تستدعي `findAll()`؛ وإلا تبحث بـ `ILIKE` (غير حساس لحالة الأحرف في PostgreSQL) عبر 4 أعمدة: `full_name`, `national_id`, `phone`, `rfid_uid`.
   - `countAll()`: لبطاقة إحصاء المرضى في Dashboard.
   - `emptyToNull(String)`: تحول السلاسل الفارغة إلى `null` قبل الحفظ لحماية أعمدة `UNIQUE` (`national_id`, `rfid_uid`).

3. **[AppointmentDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/AppointmentDao.java)** (`extends BaseDao<Appointment>`):
   - `BASE_SELECT`: استعلام `JOIN` مع `patients` و`users` لجلب `patient_name` و`doctor_name` مع بيانات الموعد في استعلام واحد.
   - `QUEUE_ORDER`: يرتّب الطابور ذكياً بـ 3 مستويات: (1) المراجع الذي حالته `IN_PROGRESS` أولاً، (2) ثم حسب الأولوية `EMERGENCY (0) → URGENT (1) → NORMAL (2)`، (3) ثم حسب وقت الوصول `checked_in_at` و`id`.
   - `findWaitingQueue()` و`findWaitingQueueByDoctor(doctorId)`: تجلبان طابور اليوم (`WAITING` و`IN_PROGRESS` بتاريخ `CURRENT_DATE`).
   - `countWaitingToday()`, `countUrgentWaitingToday()`, `countByDate(date)`: لإحصائيات لوحة التحكم والتقارير.
   - `findByDate(LocalDate)`: تجلب مواعيد يوم محدد مرتبة زمنياً (`GET /api/appointments?date=...`).
   - `countByDay(days)`: تجمع عدد المواعيد لكل يوم خلال آخر `days` يوم باستخدام `Math.max(0, days - 1)` حتى يشمل `days = 7` الفترة من `CURRENT_DATE - 6` إلى `CURRENT_DATE` (7 أيام شاملة).
   - `checkIn(appointmentId)`: تحدّث الحالة إلى `WAITING` و`checked_in_at = now()` **بشرط ثلاثي صارم**: نفس الـ `id` + حالته `SCHEDULED` + تاريخه `CURRENT_DATE`؛ إذا لم يتأثر صف واحد (`!= 1`) ترمي `SQLException`.
   - `callNext()`: **أهم دالة تزامنية في الـ DAO**:
     - تعطل `autoCommit` وتفتح **Transaction**.
     - تنفذ `SELECT id ... WHERE status = 'WAITING' ... ORDER BY priority, checked_in_at, id LIMIT 1 FOR UPDATE SKIP LOCKED` — هذا القفل يمنع استدعاء نفس المريض مرتين إذا ضغط موظفان على «استدعاء التالي» بنفس اللحظة!
     - تحدّث الحالة إلى `IN_PROGRESS` وتنفذ `commit()`، وفي حالة أي خطأ تنفذ `rollback()` وتعيد `autoCommit` لحالته السابقة في `finally`.
   - `findByDoctor`, `findByDoctorAndDate`, `findByPatient`: لصفحة الطبيب وملف المريض.

4. **[InvoiceDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/InvoiceDao.java)** (`extends BaseDao<Invoice>`):
   - `BASE_SELECT`: `JOIN` مع `patients` لجلب `patient_name`.
   - `findAll()`, `findUnpaid()`, `findByPatient(patientId)`: جلب الفواتير مرتبة من الأحدث.
   - `markPaid(invoiceId)`: تغيّر الحالة إلى `PAID` وتسجل لحظة الدفع `paid_at = now()`.
   - **الدوال المالية التجميعية**:
     - `sumByStatus(InvoiceStatus)`: مجموع الفواتير المدفوعة أو غير المدفوعة (`COALESCE(SUM(amount), 0)`).
     - `sumByType(InvoiceType)`: مجموع الفواتير **المدفوعة فقط** (`status = 'PAID'`) لكل نوع (`CONSULTATION`, `TREATMENT`, `OTHER`) لمخطط الدائرة.
     - `sumPaidToday()`: مجموع إيرادات اليوم المدفوعة (`DATE(COALESCE(paid_at, created_at)) = CURRENT_DATE`).
     - `sumPaidByDay(days)`: خريطة `Map<LocalDate, BigDecimal>` لإيرادات كل يوم خلال آخر `days` يوم باستخدام `Math.max(0, days - 1)` (من `CURRENT_DATE - 6` إلى اليوم) لمخطط الأعمدة الأسبوعي.

5. **[VitalSignDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/VitalSignDao.java)** (`extends BaseDao<VitalSign>`):
   - يستخدم `LEFT JOIN` (وليس `INNER JOIN`) مع `patients` و`users` لأن `patient_id` و`measured_by` قد يكونان `NULL`.
   - `findAll()` تستدعي `findRecent(100)`، و`findByPatient(patientId)` تُستخدم في سجل المريض.

---

## 5. طبقة الخدمات والأمان والمنطق المالي والتقارير (`src/main/java/com/clinic/service/`)

### 5.1 [PasswordUtil.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/PasswordUtil.java)
- **النوع وOOP**: `public final class` (Utility Class بمُنشئ خاص) تعزل كل منطق التشفير في مكان واحد (**Single Responsibility Principle**).
- **الثوابت**:
  - `RANDOM (SecureRandom)`: مولّد عشوائي مشفّر (آمن أمنياً بخلاف `java.util.Random`).
  - `ITERATIONS = 310_000`: عدد تكرارات PBKDF2 الموصى به أمنياً (OWASP) لإبطاء هجمات التخمين.
  - `KEY_BITS = 256`: طول المفتاح المشتق (32 بايت).
- **الدوال والشروط**:
  1. `generateSalt()`: يولّد 16 بايت عشوائي ويحوّلها إلى Hex (32 حرفاً).
  2. `hash(password, saltHex)`: يتحقق أن المدخلات غير `null`، يشتق المفتاح بـ `PBKDF2WithHmacSHA256`، ويعيد الصيغة `"pbkdf2$310000$<hex>"`. في كتلة `finally` يستدعي `spec.clearPassword()` لمسح كلمة المرور من الذاكرة فوراً.
  3. `verify(password, saltHex, expectedHash)`:
     - إذا بدأ الـ hash المخزّن بـ `"pbkdf2$"`، يقسمه إلى 3 أجزاء، يتحقق من شرط الأمان `iterations >= 100_000 && iterations <= 2_000_000` (يمنع هجوم خفض التكرارات أو إجهاد المعالج)، يعيد الاشتقاق ويقارن عبر **`MessageDigest.isEqual(...)`** (مقارنة ثابتة الزمن تمنع Timing Attacks).
     - وإلا (توافق مع حسابات قديمة مشفرة بـ `SHA-256 + salt`)، يتحقق منها بـ `SHA-256` مع `MessageDigest.isEqual`.
  4. `needsRehash(storedHash)`: يعيد `true` إذا لم يكن الـ hash يبدأ بـ `"pbkdf2$"`، ليقوم `ClinicApiServer.login` بترقيته تلقائياً إلى PBKDF2 بعد نجاح الدخول.

### 5.2 [BillingService.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/BillingService.java)
- **النوع وOOP**: كلاس خدمة يستخدم **Composition** (يمتلك `InvoiceDao` و`UserDao`) و**Polymorphism / Pattern Matching** (`u instanceof Doctor doc`).
- **دالة `createConsultationInvoice(Appointment appt, User current)`**:
  1. تجلب بيانات الطبيب من قاعدة البيانات عبر `userDao.findById(appt.getDoctorId())`.
  2. تتحقق `if (u instanceof Doctor doc)` وتقرأ `doc.getConsultationFee()` (وإلا تكون الأجرة `BigDecimal.ZERO`).
  3. تبني كائن `Invoice`: تربطه بالمريض `appt.getPatientId()`، نوعه `InvoiceType.CONSULTATION`، مرجعه `referenceId = appt.getId()`، قيمته `fee`، حالته `InvoiceStatus.UNPAID`، وصفه `"Consultation with " + appt.getDoctorName()`، ومُنشئه `current.getId()` إذا `current != null`.
  4. تحفظه في قاعدة البيانات عبر `invoiceDao.insert(inv)` وتعيد الفاتورة.

### 5.3 تعمّق شامل: المنطق المالي والتقارير (Financial & Reports Logic End-to-End)

كيف يعمل النظام المالي والتقارير بشكل مترابط من قاعدة البيانات حتى الرسوم البيانية؟

1. **مصدران لإنشاء الفاتورة**:
   - **تلقائي (من الطبيب)**: عند استدعاء `POST /api/appointments/{id}/complete`، يحفظ `ClinicApiServer` التشخيص والوصفة ويجعل الحالة `COMPLETED`، ثم يستدعي `new BillingService().createConsultationInvoice(a, user)` فتُنشأ فاتورة `CONSULTATION` بحالة `UNPAID` وبمبلغ يساوي `consultation_fee` الخاص بالطبيب.
   - **يدوي (من الإدارة/الاستقبال)**: عبر `POST /api/invoices` (صلاحية `MANAGE_BILLING`) مع تحقق صارم: `amount.compareTo(BigDecimal.ZERO) <= 0` يُرفض بخطأ `400`، ونوع الفاتورة يكون `CONSULTATION` أو `TREATMENT` («وصفة الطبيب») أو `OTHER`، وتُحفظ دائماً بحالة `UNPAID`.
2. **تحصيل الفاتورة (الدفع)**:
   - عند الضغط على «تسجيل الدفع» يُرسل `POST /api/invoices/{id}/paid` (صلاحية `MANAGE_BILLING`) ← يستدعي `InvoiceDao.markPaid(id)` ← يحدّث `status = 'PAID'` و`paid_at = now()`.
   - **ملاحظة مالية دقيقة**: يُسجَّل الإيراد بتاريخ الدفع الفعلي `COALESCE(paid_at, created_at)`؛ بمعنى أن فاتورة أُنشئت أمس ودُفعت اليوم تُحتسب ضمن **إيرادات اليوم** (`sumPaidToday`).
3. **حساب ملخص التقارير والمالية (`GET /api/reports/summary` في `ClinicApiServer.reportsSummary`)**:
   - **الصلاحية**: `requireAny(user, Permission.MANAGE_BILLING, Permission.VIEW_REPORTS)` (متاح للمدير والاستقبال، وممنوع للطبيب → `403`).
   - **المؤشرات الثلاثة الكبرى**:
     - `revenueToday` ← `INVOICES.sumPaidToday()` (مجموع المدفوع اليوم).
     - `paidInvoices` ← `INVOICES.sumByStatus(InvoiceStatus.PAID)` (إجمالي المدفوع تاريخياً).
     - `unpaidInvoices` ← `INVOICES.sumByStatus(InvoiceStatus.UNPAID)` (الذمم غير المدفوعة).
   - **توزيع المدفوعات حسب النوع (`byType`) لمخطط الدائرة (Pie Chart)**:
     - يستدعي `INVOICES.sumByType(...)` للأنواع الثلاثة `CONSULTATION`، `TREATMENT`، `OTHER` (**للـ `PAID` فقط** حتى يعكس الإيراد الحقيقي المحصّل).
     - في `app.js` تحسب دالة `renderFinancePie` المجموع `total = c + p + o`؛ إذا `total <= 0` تعرض دائرة رمادية و0%، وإلا تحسب النسب المئوية `pC`, `pP`, `pO = Math.max(0, 100 - pC - pP)` (تضمن أن المجموع يساوي 100% دائماً) وترسم الدائرة بـ CSS `conic-gradient`.
   - **السلاسل الزمنية لآخر 7 أيام (`weeklyRevenue` و`weeklyAppointments`)**:
     - الاستعلام في SQL (`sumPaidByDay(7)` و`countByDay(7)`) يُرجع الأيام التي فيها بيانات فقط (`GROUP BY d`).
     - في `ClinicApiServer.reportsSummary` يوجد حلقة `for (int i = 6; i >= 0; i--)` تمر على آخر 7 أيام بالترتيب الزمني وتستخدم `getOrDefault(d, BigDecimal.ZERO)` و`getOrDefault(d, 0)` **لملء الأيام الفارغة بصفر**، حتى يظهر مخطط الأعمدة في الواجهة دائماً بـ 7 أعمدة منتظمة متتالية!
4. **لماذا `BigDecimal` في Java و`NUMERIC(10, 2)` في PostgreSQL؟**
   - لأن `double` و`float` يسببان أخطاء تقريب ثنائية في المبالغ المالية، بينما `BigDecimal` يحافظ على الدقة العشرية التامة.

---

## 6. طبقة الهاردوير (`src/main/java/com/clinic/hardware/`)

### 6.1 [DeviceListener.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/DeviceListener.java)
- **مبدأ OOP / Pattern**: **Observer Pattern (Interface)** + **Default Methods** (من Java 8+).
- **الدوال**: `default void onCardScanned(String uid)`، `default void onHeartRate(int bpm)`، `default void onStatus(String status)`.
- **لماذا `default`؟** حتى لا يُجبر المستمع على تنفيذ دوال لا يحتاجها، ويبقى الكود مستقلاً عن نوع الواجهة (Decoupling).

### 6.2 [Esp32SerialManager.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/Esp32SerialManager.java)
- **مبدأ OOP / Pattern**: **Eager Singleton** (`INSTANCE`) + **Observer Subject** (`listeners` من نوع `CopyOnWriteArrayList<DeviceListener>` الآمنة للتعدد الخيطي) + **Functional Interface** (`Consumer<DeviceListener>`).
- **المتغيرات**:
  - `INSTANCE`, `nativeLibraryPrepared (volatile boolean)`.
  - `listeners (CopyOnWriteArrayList<DeviceListener>)`.
  - `activePort (volatile SerialPort)`, `readerThread (Thread)`, `running (volatile boolean)`.
- **الدوال والشروط التفصيلية**:
  1. `ensureNativeLibraryPrepared()` (`synchronized`):
     - تحل مشكلة `jSerialComm 2.11.0` على Windows مع JDK الحديث: تتوقف فوراً إذا كانت خاصية `jSerialComm.library.path` مضبوطة مسبقاً أو النظام غير Windows أو المعمارية غير معروفة؛ وإلا تفحص `os.arch` (`x86_64`/`aarch64`/`x86`) وتستخرج `/Windows/<arch>/jSerialComm.dll` من الـ JAR إلى `%TEMP%\clinic-jserialcomm-2.11.0-<arch>\...` فقط عند غيابه أو اختلاف حجمه (مع `setWritable(true)` وكتابة ذرية عبر `.tmp`) ثم تضبط `jSerialComm.library.path`.
  2. `listPorts()`: تستدعي `SerialPort.getCommPorts()` وتعيد قائمة أسماء المنافذ (مثل `COM7`, `COM8`) مع `catch (Throwable)` حتى لا يتعطل البرنامج لو لم تتوفر المكتبة.
  3. `connect(portName, baudRate)` (`synchronized`):
     - تقطع أي اتصال سابق (`disconnect()`).
     - تضبط إعدادات المنفذ (`8N1`: 8 بت بيانات، 1 بت توقف، بدون Parity، مهلة قراءة شبه حاصرة `1000ms`).
     - إذا فشل `port.openPort()` ترمي `IOException`.
     - تشغّل خيط قراءة خلفي `Daemon Thread` باسم `"esp32-serial-reader"` ينفذ `readLoop(port)` وتبث `"STATUS:CONNECTED:" + portName`.
  4. `disconnect()` (`synchronized`): توقف `running = false`، تغلق المنفذ وتصفّره، تبث `"STATUS:DISCONNECTED"`، وتقاطع `readerThread`.
  5. `isConnected()` (`synchronized`): يعيد `activePort != null && activePort.isOpen() && running`.
  6. `addListener` / `removeListener`: إضافة (بدون تكرار عبر `addIfAbsent`) وإزالة المستمعين.
  7. `readLoop(port)` + `handleUnexpectedDisconnect(port)`: تقرأ سطراً بسطر بترميز UTF-8 وتمرر كل سطر إلى `dispatchLine`؛ عند حدوث `IOException` مع انغلاق المنفذ تبث `STATUS:READ_ERROR:<msg>`، وعند انقطاع التدفق الخارجي تبث `STATUS:STREAM_CLOSED:<msg>`، وفي `finally` تنظف المنفذ إذا فُصل كابل USB فجأة وتبث `"STATUS:DISCONNECTED"`.
  8. `dispatchLine(rawLine)` (`public`): تتجاهل `null` والأسطر الفارغة، وتطبّق بروتوكولاً نصياً واضحاً:
     - يبدأ بـ `RFID:` ← ينظّف الـ UID بـ `trim().toUpperCase()` ويتجاهله إذا كان فارغاً (`!uid.isEmpty()`), وإلا ينادي `onCardScanned(uid)`.
     - يبدأ بـ `HR:` ← يحوّله لـ `int` وينادي `onHeartRate(bpm)` (يتجاهل القيم غير الرقمية).
     - يبدأ بـ `STATUS:` ← يقتطع النص بعد `STATUS:` وينادي `onStatus(status)`.
     - أي سطر آخر ← يمرره كـ `onStatus(line)`.
  9. `notifyListeners(Consumer<DeviceListener>)`: يمر على كل المستمعين ويعزل أخطاء كل مستمع بـ `try/catch (RuntimeException)` حتى لا يوقف مستمع واحد بقية المستمعين.

---

## 7. طبقة الـ API والخادم ونقطة التشغيل (`com.clinic.api` و`Main.java`)

### 7.1 [Json.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/api/Json.java)
- **لماذا كُتب هذا الكلاس؟** لتجنب إضافة مكتبات خارجية ضخمة مثل Jackson/Gson وإبقاء المشروع خفيفاً بـ Java القياسية فقط (`package-private final class`).
- **الوظائف**:
  - `parse(String)` و`object(String)`: تحلّلان نص JSON إلى `Map<String, Object>` و`List<Object>` و`String` و`Long`/`Double` و`Boolean` و`null` باستخدام الكلاس الساكن الداخلي **`private static final class Parser`** (Recursive Descent Parser) بدواله العشر: `end`, `space`, `value`, `literal`, `objectValue`, `arrayValue`, `stringValue`, `numberValue`, `take`, `require`. يدعم التهريب (`\"`, `\\`, `\/`, `\b`, `\f`, `\n`, `\r`, `\t`, `\uXXXX`) والأرقام السالبة والعشرية والعلمية (`e`/`E`) ويرفض أي نص غير صالح بـ `IllegalArgumentException`.
  - `stringify(Object)` + `write(...)` + `quote(...)`: تحوّل أي كائن إلى JSON صالح — الأرقام (بما فيها `BigDecimal` لأنها `instanceof Number`) تُكتب كأرقام JSON بدون اقتباس، و`Boolean`/`null` كقيم أولية، و`Map`/`Iterable`/المصفوفات ككائنات ومصفوفات JSON، بينما `LocalDate`/`LocalDateTime` وغيرها تُحوَّل لنص مقتبس مع تهريب المحارف الخاصة ومحارف التحكم `< 0x20` بصيغة `\u%04x`.

### 7.2 [ClinicApiServer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/api/ClinicApiServer.java)
هذا هو **المنسّق المركزي (Controller + Embedded Web Server)** الذي يربط الواجهة بجميع طبقات Java.

#### المتغيرات والحالة الداخلية
- `SESSIONS (ConcurrentHashMap<String, User>)`: مخزن الجلسات النشطة بالذاكرة؛ المفتاح هو `Bearer Token` (64 محرفاً عشوائياً من دمج UUIDين)، والقيمة هي كائن `User` (Polymorphic: `Admin` أو `Doctor` أو `Receptionist`).
- نسخ الـ DAOs الثابتة: `USERS`, `PATIENTS`, `APPOINTMENTS`, `INVOICES`, `VITALS`.
- حالة الهاردوير المتزامنة: `DEVICE_SEQ (AtomicLong)` لترقيم كل حدث جديد من الـ ESP32 (حتى يعرف `app.js` أن البطاقة أو النبض جديد ولم يُعالج سابقاً)، و`lastRfidUid`, `lastRfidSeq`, `lastHeartRate`, `lastHeartRateSeq`, `lastDeviceStatus`, `connectedPort` (كلها `volatile` لضمان الرؤية الفورية بين خيط القارئ وخيوط HTTP).
- `DEVICE_LISTENER`: كائن **Anonymous Inner Class** يطبق `DeviceListener` ليحدّث هذه المتغيرات تلقائياً فور وصول إشارة من `Esp32SerialManager` (وفي `onStatus`: إذا بدأ النص بـ `CONNECTED:` يستخرج اسم المنفذ عبر `substring(10)` ويخزّنه في `connectedPort`، وإذا كان `DISCONNECTED` يصفره إلى `null`).
- `server (HttpServer)`: خادم HTTP المدمج في JDK (`com.sun.net.httpserver.HttpServer`).

#### تشغيل وإيقاف الخادم (`start` و`stop`)
- `start()`: يربط الخادم على `127.0.0.1` فقط (Loopback للأمان، المنفذ الافتراضي `8765` أو خاصية النظام `clinic.api.port`)، ينشئ سياقين `/api/` و`/`، يضبط `FixedThreadPool(8)` بخيوط Daemon، يسجل `DEVICE_LISTENER` في `Esp32SerialManager`، ويحاول الاتصال التلقائي بالمنفذ الموجود في `config.properties` إن كان متصلاً فعلاً.
- `stop()`: يزيل المستمع، يقطع الـ ESP32، يوقف `HttpServer`، ويمسح `SESSIONS`.

#### استضافة الواجهة الثابتة (`handleStatic`)
- يسمح فقط بـ `GET` (وإلا `405 Method Not Allowed`).
- **قائمة بيضاء صارمة (Allowlist)**: يخدم فقط `/` و`/index.html` و`/app.css` و`/app.js` من `/web/...` (يمنع Path Traversal وأي مسار آخر يعيد `404 Not Found`)، مع ترويسة `Cache-Control: no-store`.

#### معالجة الطلبات والأخطاء المركزية (`handle`)
- يمرّر `/api/health` و`/api/login` بدون مصادقة.
- يتحقق من الجلسة في `authenticated(x)` لكل طلب آخر (`Authorization: Bearer <token>`؛ إن لم يوجد أو انتهى ← `401`).
- **ترجمة الاستثناءات إلى رموز HTTP قياسية**:
  - `ApiError` ← رمز الحالة المحدد (`401`, `403`, `404`, `405`, `409`).
  - `IllegalArgumentException` ← `400 Bad Request` (مدخلات ناقصة أو غير صالحة).
  - `IllegalStateException` ← `409 Conflict` (تعارض حالة).
  - `SQLException` ← `409 Conflict` (مثل تكرار اسم مستخدم أو رقم هوية أو RFID).
  - `Exception` ← `500 Internal Server Error` مع طباعة الـ stack trace في السجل فقط (دون تسريب تفاصيل حساسة للمستخدم).

#### جدول كامل بجميع نقاط النهاية (All 34 API Endpoints)

| الطريقة والمسار | الصلاحية / الدور | الوظيفة والشروط |
| --- | --- | --- |
| `GET /api/health` | عام | فحص جاهزية الخادم (`{"status":"ok"}`). |
| `POST /api/login` | عام | يتحقق من وجود المستخدم + `isActive()` + `PasswordUtil.verify`؛ يرقّي كلمة المرور إن كان `needsRehash`؛ ينشئ Token ويحفظه في `SESSIONS`. |
| `POST /api/logout` | مسجّل دخول | يحذف الـ Token من `SESSIONS`. |
| `GET /api/me` | مسجّل دخول | يعيد بيانات المستخدم الحالي وصلاحياته (`userDto`). |
| `GET /api/dashboard` | مسجّل دخول | يعيد أعداد المرضى، مواعيد اليوم، المنتظرين، حالات الأولوية، والأطباء؛ ويضيف الأرقام المالية **فقط** لمن يملك `MANAGE_BILLING` أو `VIEW_REPORTS`. |
| `GET /api/reports/summary` | `MANAGE_BILLING` أو `VIEW_REPORTS` | يعيد ملخص الإيرادات اليومية والإجمالية، توزيع `byType`، وسلسلتي آخر 7 أيام (`weeklyRevenue`, `weeklyAppointments`). |
| `GET /api/users` | `MANAGE_USERS` | قائمة جميع المستخدمين. |
| `POST /api/users` | `MANAGE_USERS` | ينشئ مستخدماً عبر `UserFactory.create(role)` + `applyPassword` + `applyDoctorFields` (يرفض أجرة سالبة). |
| `PUT /api/users/{id}` | `MANAGE_USERS` | تعديل بيانات مستخدم (`username`, `fullName`, `active`) دون تغيير `role`، مع تحديث كلمة المرور اختيارياً وحقول الطبيب. |
| `POST /api/users/{id}/toggle-active` | `MANAGE_USERS` | تفعيل/إيقاف حساب، **مع شرط حماية `409`**: لا يمكن للمدير إيقاف حسابه الحالي! |
| `GET /api/doctors` | مسجّل دخول | قائمة الأطباء الفعّالين (id، الاسم، التخصص، الأجرة). |
| `GET /api/patients?q=...` | `MANAGE_PATIENTS` | بحث في المرضى أو جلب الكل. |
| `POST /api/patients` | `MANAGE_PATIENTS` | تسجيل مريض جديد مع التحقق من وجود `fullName`. |
| `GET /api/patients/{id}` | `MANAGE_PATIENTS` أو `VIEW_OWN_APPOINTMENTS` أو `RFID_LOOKUP` | عرض بطاقة مريض واحد. |
| `GET /api/patients/{id}/history` | نفس صلاحيات عرض المريض | يعيد ملف المريض + مواعيده + قياسات نبضه، ويضيف فواتيره **فقط** لمن يملك `MANAGE_BILLING` أو `VIEW_REPORTS`. |
| `PUT /api/patients/{id}` | `MANAGE_PATIENTS` | تحديث بيانات مريض. |
| `DELETE /api/patients/{id}` | `MANAGE_PATIENTS` | حذف مريض (ومعه سجلاته عبر `ON DELETE CASCADE`). |
| `GET /api/appointments?date=...` | `DOCTOR` (مواعيده فقط) أو `MANAGE_APPOINTMENTS` | يدعم `date=today`، تاريخ محدد، أو `date=all`. |
| `POST /api/appointments` | `MANAGE_APPOINTMENTS` | إنشاء موعد مجدول (`SCHEDULED` — وهنا `appointmentTime` إجباري) أو تسجيل وصول مباشر للطابور (`checkIn=true` → `WAITING` + `checkedInAt=now` ويكون `appointmentTime` اختيارياً افتراضياً `now()`) مع التحقق من `priority` (`NORMAL`/`URGENT`/`EMERGENCY`). |
| `POST /api/appointments/{id}/check-in` | `MANAGE_APPOINTMENTS` | تحويل موعد اليوم المجدول إلى `WAITING`. |
| `POST /api/appointments/{id}/cancel` | `MANAGE_APPOINTMENTS` | إلغاء موعد بشرط أن حالته `SCHEDULED` أو `WAITING` (وإلا `409`). |
| `POST /api/appointments/{id}/complete` | `DOCTOR` (لموعده فقط) أو `ADMIN` | يعيد `404` إذا حاول طبيب إكمال موعد يخص طبيباً آخر (`a.getDoctorId() != user.getId()`)، يمنع إكمال موعد `COMPLETED`/`CANCELLED` (`409`)، يتطلب `diagnosis` غير فارغ، يحفظ التشخيص و`treatmentNotes`، ويشغّل `BillingService.createConsultationInvoice`. |
| `GET /api/queue/today` | `MANAGE_APPOINTMENTS` (الكل) أو `VIEW_OWN_APPOINTMENTS` (طابور الطبيب) | قائمة الانتظار المرتبة بالأولوية. |
| `POST /api/queue/next` | `MANAGE_APPOINTMENTS` | يستدعي `APPOINTMENTS.callNext()` لتحويل التالي إلى `IN_PROGRESS`. |
| `GET /api/invoices?status=...` | `MANAGE_BILLING` | جلب كل الفواتير أو `status=unpaid` فقط. |
| `POST /api/invoices` | `MANAGE_BILLING` | إنشاء فاتورة يدوية بمبلغ `> 0` (`400` إن كان `<= 0`). |
| `POST /api/invoices/{id}/paid` | `MANAGE_BILLING` | تسجيل دفع الفاتورة (`PAID` + `paid_at`). |
| `GET /api/rfid/{uid}` | `RFID_LOOKUP` | بحث عن المريض برمز بطاقته (`404` إن لم توجد). |
| `GET /api/device/ports` | `RFID_LOOKUP` | قائمة منافذ COM وحالة الاتصال الحالية. |
| `POST /api/device/connect` | `RFID_LOOKUP` | يقرأ الجسم اختيارياً (`optionalBody`) ويرجع لقيم `AppConfig` الافتراضية (`port`, `baud`) إن لم تُرسل، ثم يفتح الاتصال التسلسلي (`409` عند الفشل). |
| `POST /api/device/disconnect` | `RFID_LOOKUP` | قطع الاتصال مع الـ ESP32. |
| `GET /api/device/state` | `RFID_LOOKUP` | قراءة حالة الجهاز وآخر `lastRfid` / `rfidSeq` و`lastHeartRate` / `heartRateSeq`. |
| `GET /api/vitals?patientId=...` | `RFID_LOOKUP` أو `MEASURE_HEART_RATE` | جلب قياسات نبض مريض أو آخر 20 قياساً. |
| `POST /api/vitals` | `MEASURE_HEART_RATE` | حفظ قياس نبض قلب مع شرط نطاق منطقي `20 <= hr <= 250` (`400` خارجه). |

#### الدوال المساعدة الداخلية في `ClinicApiServer`
- **التحويل لـ DTOs**: `userDto`, `patientDto`, `appointmentDto`, `invoiceDto`, `vitalDto` — تحوّل كائنات Java إلى خرائط JSON آمنة (**لا تسرّب أبداً `passwordHash` أو `salt`**!).
- **التحقق والاستخراج**: `patientFrom`, `validatePatient`, `dateQuery`, `parseDateTime` (يدعم `LocalDateTime` و`OffsetDateTime`), `query`, `body`, `optionalBody`, `str`, `nonBlank`, `optionalStr`, `integer`, `intPart`.
- **مساعدات DRY**: `applyPassword`, `applyDoctorFields`, `require`, `requireAny`, `sendText`, `map`, `send`، والكلاس الساكن الداخلي `private static final class ApiError extends RuntimeException` (`serialVersionUID = 1L`, `final int status`).

### 7.3 [Main.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/Main.java)
- **نقطة الانطلاق (`public final class Main`)**:
  1. يسجل `Runtime.getRuntime().addShutdownHook(...)` بخيط اسمه `"application-cleanup"` لضمان استدعاء `ClinicApiServer.stop()` و`DatabaseConnection.getInstance().closeAll()` عند إغلاق البرنامج.
  2. يقرأ الوضع `mode` من `args[0]` (الافتراضي `"--ui"`):
     - `--check`: يختبر `DatabaseInitializer.init()` ويطبع عدد المستخدمين ثم يخرج.
     - `--api`: يشغّل قاعدة البيانات و`ClinicApiServer.start()` بدون فتح المتصفح (مفيد للاختبارات).
     - أي وضع غير `--api` (الافتراضي `--ui`): يشغّل القاعدة والخادم ثم يستدعي `openAppWindow("http://127.0.0.1:" + port + "/")`.
  3. `openAppWindow(url)`: يبحث عن Microsoft Edge أو Google Chrome ويفتحه بوضع نافذة تطبيق مستقلة (`--app=url`) بدون شريط تبويبات؛ وإذا لم يجدهما يفتح المتصفح الافتراضي عبر `Desktop.getDesktop().browse(...)`، وكخيار أخير يطبع `"Open in browser: " + url`.
  4. `new CountDownLatch(1).await()`: يُبقي العملية حية في الخلفية ليبقى خادم HTTP شغالاً حتى إغلاق المستخدم.

---

## 8. الواجهة الأمامية الكاملة (`src/main/resources/web/`)

### 8.1 هيكل الصفحة [index.html](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/index.html) (443 سطراً)
- وثيقة HTML5 عربية كاملة (`<html lang="ar" dir="rtl">`) تربط `/app.css` في الرأس و`/app.js` في نهاية الـ `body`.
- **شاشة تسجيل الدخول (`#login-view`)**: بطاقة `.login-card` بداخلها نموذج `#login-form` (`#login-username`, `#login-password`, `#login-error`, `#login-submit`). تكون ظاهرة افتراضياً بينما `#app-view` يحمل الصنف `.hidden`.
- **هيكل التطبيق الرئيسي (`#app-view`)**:
  - **الشريط الجانبي (`<aside class="sidebar">`)**:
    - الشعار `.brand` («عيادتي» + أيقونة SVG).
    - قائمة التنقل `#nav`: 8 أزرار تحمل `data-page="..."` (`dashboard`, `reception`, `doctor`, `finance`, `patients`, `rfid`, `reports`, `settings`).
    - بطاقة المستخدم أسفل الشريط (`.user`): الحرف الأول `#user-avatar`، الاسم `#user-fullname`، الدور `#user-role-label`، وزر الخروج `#logout-btn`.
  - **المنطقة الرئيسية (`<main class="main">`)**:
    - **الشريط العلوي `.topline`**: مسار الصفحة `#crumb`، شارة «النظام متصل»، وزر التحديث `#refresh-btn`.
    - **اللوحات الثمانية (`<section class="panel" id="...">`)** (لوحة واحدة فقط تملك الصنف `.show` في كل وقت):
      1. `#dashboard`: التحية `#dash-greeting` وزر التاريخ `#dash-date-btn`، 4 بطاقات إحصائيات (`.stats`)، جدول طابور الانتظار `#dash-queue-body` مع زر «عرض الكل» `#dash-view-all-btn`، بطاقة حالة قارئ RFID الحية، و5 أزرار وصول سريع `#dash-quick`.
      2. `#reception`: أزرار «استدعاء التالي» و«مريض جديد»، عمود أيمن لتسجيل الوصول (صندوق مسح RFID `.scanbox`، بحث يدوي، اختيار المريض، اختيار الطبيب، الأولوية `NORMAL`/`URGENT`/`EMERGENCY`، ملاحظات)، وعمود أيسر يعرض بطاقة المريض وبطاقة الزيارة وجدول طابور اليوم `#rec-queue-body`.
      3. `#doctor`: زر تحديث الطابور `#doc-refresh-btn`، عمود لطابور اليوم `#doc-queue-body`، وعمود لبيانات المعاينة (معلومات المريض، حقل التشخيص `#doc-diagnosis`، حقل العلاج/الوصفة `#doc-rx-notes`، وزر `#doc-complete-btn`).
      4. `#finance`: زر «فاتورة جديدة»، 3 بطاقات مالية (إيرادات اليوم، غير المدفوعة، إجمالي المدفوع)، مخطط أعمدة الإيرادات الأسبوعي `#fin-weekly-chart`، مخطط الدائرة `#fin-pie` + `#fin-legend`، وجدول سجل الفواتير مع فلتر `#fin-filter-select` (`all`/`unpaid`).
      5. `#patients`: زر «تسجيل مريض»، شريط البحث `#pat-search-input`، وجدول المرضى `#pat-body` بأزرار (عرض / تعديل / حذف).
      6. `#rfid`: بطاقة حالة القارئ، اختيار منفذ COM وتحديث المنافذ وأزرار اتصال/قطع الاتصال، البحث اليدوي بالبطاقة، صندوق نبض القلب `#rfid-hr-value` مع زر «حفظ النبض للمريض»، وبطاقة نتيجة القراءة مع زر «فتح الملف الكامل».
      7. `#reports`: زر تحديث التقارير `#rep-refresh-btn`، 4 بطاقات ملخص، ومخطط حركة المواعيد لآخر 7 أيام `#rep-weekly-chart`.
      8. `#settings`: زر تسجيل الخروج `#settings-logout-btn` (ضروري أيضاً على الشاشات الصغيرة حيث تختفي بطاقة المستخدم في الشريط الجانبي)، بطاقة معلومات الجلسة الحالية، وبطاقة «إدارة المستخدمين» `#set-users-card` (مخفية إلا للمدير) بجدول `#set-users-body`.
    - أسفل `<main>`: تذييل `.footer-note` («عيادتي • متصل بخدمات Java المحلية وقاعدة بيانات PostgreSQL»).
- **المكوّنان العامان**:
  - `#modal-backdrop`: نافذة منبثقة موحّدة تُعاد تعبئتها ديناميكياً من `app.js` (لإضافة/تعديل مريض، عرض الملف الكامل، إنشاء فاتورة، إضافة/تعديل مستخدم).
  - `#toast`: شريط إشعارات مؤقت أسفل الشاشة.

### 8.2 التصميم والتنسيق [app.css](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.css) (558 سطراً)
- **المتغيرات اللونية (`:root` — 11 متغيراً)**: `--navy` (#102b40 للشريط الجانبي والعناوين)، `--teal` (#168393 للأزرار الرئيسية والأيقونات)، `--paper` (#f3f7fa خلفية الصفحة)، `--white`, `--ink`, `--muted`, `--line`, `--green`, `--amber`, `--red`, `--shadow`.
- **حيلة ذكية لاتجاه RTL مع Grid**:
  - `.app` يستخدم `grid-template-columns: 235px 1fr; direction: ltr;` بينما `.sidebar` و`.main` بداخلهما `direction: rtl;` — مما يثبّت الشريط الجانبي في موقعه المطلوب بدقة مع بقاء النصوص والجداول عربية بالكامل.
- **نظام البطاقات والجداول والشارات**:
  - `.stats` (4 أعمدة)، `.finance-stats` (3 أعمدة)، `.columns` (`1.75fr` مقابل `.85fr`)، `.formgrid` (عمودان)، `.doctor-grid` (`.9fr` مقابل `1.35fr`)، `.quick` (5 أعمدة).
  - `.pill` مع `.p-red` (طارئ/ملغى/موقوف)، `.p-amber` (مستعجل/بانتظار/غير مدفوعة)، `.p-green` (اعتيادي/مكتمل/مدفوعة/فعال)، `.p-blue` (مجدول).
- **الرسوم البيانية بـ CSS نقي (بدون مكتبات خارجية!)**:
  - `.chart` + `.bar`: أعمدة Flexbox تتمدد بارتفاع نسبي (`height: X%`) مع انتقال ناعم `transition: height .25s ease` وأرقام علوية (`em`) وأسماء أيام سفلية (`span`).
  - `.pie`: دائرة `border-radius: 50%` تتلوّن بـ `conic-gradient` الذي تحسبه `app.js`.
- **التجاوب مع الشاشات (Responsive Design)**:
  - `@media (max-width: 1000px)`: يقلّص الشريط الجانبي إلى `190px`، يحوّل `.stats` لعمودين، `.quick` لـ 3 أعمدة، و`.doctor-grid` إلى `1fr 1fr` مع تمديد آخر بطاقة على العرض الكامل (`grid-column: 1 / -1`).
  - `@media (max-width: 700px)`: يحوّل الشريط الجانبي إلى شريط علوي ثابت (`position: sticky`) بقائمة أفقية قابلة للتمرير، يخفي `.brand small` و`.user` و`.nav-label` و`.top-actions .online` و`.hide-mobile`، يحوّل `.columns` و`.formgrid` و`.doctor-grid` إلى عمود واحد (`1fr`)، ويجعل `.finance-stats` عمودين (`1fr 1fr`) بينما تبقى `.stats` بعمودين و`.quick` بـ 3 أعمدة.

### 8.3 المنطق التفاعلي للواجهة [app.js](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.js) (1,164 سطراً)
مغلّف بالكامل داخل **IIFE** (`(() => { ... })()`) لمنع تلويث النطاق العام (`window`) وحماية المتغيرات (**Encapsulation في JS**).

#### الثوابت وحالة التطبيق
- **الثوابت**: `TITLES` (عناوين الصفحات)، `ROLE_LABELS` (ترجمة الأدوار)، `ROLE_PAGES` (خريطة الصفحات المسموحة لكل دور: المدير 8، الاستقبال 6، الطبيب 4)، `PRIORITY_META`، `APPT_STATUS`، `INV_TYPE` (`TREATMENT: 'وصفة الطبيب'`).
- **كائن `state` (17 خاصية)**: `token`, `user`, `page`, `pollTimer`, `polling`, `rfidSeq`, `hrSeq`, `lastBpm`, `lastDevKey`, `device`, `doctors`, `patientsCache`, `recPatient`, `docAppts`, `docSelectedAppt`, `rfidPatient`, `usersCache`.

#### الدوال الأساسية والبنية التحتية
- `$(id)`: اختصار `document.getElementById(id)`.
- `esc(val)`: **حماية من XSS** — تحوّل `& < > " '` إلى كيانات HTML آمنة قبل أي إدراج داخل `innerHTML`، وتعرض `—` للقيم الفارغة.
- `rawVal`, `fmtNum` (تنسيق أرقام عربية `Intl.NumberFormat('ar-EG')`), `fmtTime`, `fmtDate`, `initialChar`, `toast(msg, isError)` (إشعار يختفي بعد 2.8 ثانية).
- **`api(method, path, body, { silent })`**:
  - تضيف `Authorization: Bearer ${state.token}` تلقائياً.
  - إذا أعاد الخادم `401` مع وجود `state.token` تستدعي `forceSignOut(...)` لإرجاع المستخدم لشاشة الدخول.
  - تعرض رسالة الخطأ القادمة من Java (`data.error`) في `toast` ما لم يكن `silent: true`.
- `openModal` / `closeModal`: تديران النافذة المنبثقة وتغلقانها عند الضغط على «إغلاق» أو خارج الصندوق.
- **الصلاحيات والتنقل**: `hasRole(...roles)`, `allowedPages()`, `applyRoleVisibility()` (تخفي الأزرار والصفحات غير المصرح بها في `#nav` و`#dash-quick`، وتضبط ظهور `#rec-new-patient-btn` و`#pat-new-btn` و`#set-users-card` و`#rfid-open-profile-btn` و`#rfid-save-hr-btn`)، و`showPage(id)` (تمنع الدخول لصفحة غير مصرح بها وتحدّث `#crumb` ثم تستدعي `refreshCurrentPage()`).
- **الدخول والخروج**: حدث `#login-form` ← `enterApp()` (يعرض التحية الصباحية/المسائية، التاريخ، يطبق الصلاحيات، يفتح `dashboard`، ويبدأ `startDevicePolling()`). و`signOut()` / `forceSignOut()` توقفان الـ polling وتصفّران الحالة.

#### الاستطلاع الخلفي للهاردوير (ESP32 Polling)
- `startDevicePolling()` / `stopDevicePolling()`: تستعلم من `GET /api/device/state` كل `1200ms`.
- `pollDeviceState()`: تتوقف تلقائياً إذا كانت الصفحة مخفية (`document.hidden`) أو كان هناك طلب جارٍ (`state.polling`) لمنع تكدس الطلبات. تقارن `s.rfidSeq > state.rfidSeq` و`s.heartRateSeq > state.hrSeq` لتتفاعل فقط مع القراءات الجديدة!
- `updateDeviceIndicators(dev)`: تحسب مفتاحاً نصياً `lastDevKey = "${ok}|${portLabel}|${statusText}"` ولا تعدّل الـ DOM إلا إذا تغيّرت الحالة فعلاً (تحسين أداء يمنع البطء).
- `onLiveCardScanned(uid)`: إذا كان المستخدم في صفحة **الاستقبال** تبحث فوراً في الاستقبال (`receptionLookup`) وتجهّز المريض للتسجيل؛ وإلا تبحث في صفحة RFID وتعرض إشعاراً فورياً.

#### دوال الشاشات الثمانية بالتفصيل
1. **الرئيسية (`loadDashboard`)**: تجلب `/api/dashboard` و`/api/queue/today`؛ تكيّف البطاقة الرابعة حسب الصلاحية (إيرادات اليوم للمدير والاستقبال، ومواعيد اليوم للطبيب)، وتوجّه زر «عرض الكل» (`#dash-view-all-btn`) ديناميكياً إلى `doctor` للطبيب و`reception` لغيره، وتعرض أول 6 مراجعين في الطابور.
2. **الاستقبال (`loadReception`, `setReceptionPatient`, `updateReceptionVisitCard`, `receptionLookup`, `renderReceptionQueue`)**:
   - تحمل الأطباء والمرضى والطابور بالتوازي عبر `Promise.all`.
   - `receptionLookup(raw)` تنفذ **بحثاً ذكياً بـ 3 مستويات**: (1) تجرب `/api/rfid/...`، فإن فشل (2) وإذا كان النص أرقاماً فقط (`/^\d+$/`) تجرب `/api/patients/{id}`، وإلا (3) تبحث نصياً عبر `/api/patients?q=...` (وتدعم مفتاح `Enter` في `#rec-lookup-input`).
   - أحداث الأزرار: تسجيل الوصول الفوري (`POST /api/appointments` مع `checkIn: true`)، استدعاء التالي (`POST /api/queue/next`)، إلغاء موعد (`data-cancel-appt` بـ Event Delegation)، وفتح نافذة مريض جديد.
3. **الطبيب (`loadDoctor`, `renderDoctorQueue`, `selectDoctorAppointment`, `doc-complete-btn`)**:
   - تدمج `/api/queue/today` و`/api/appointments?date=today` مع إزالة التكرار عبر `Set` واستبعاد الملغى `CANCELLED`؛ وتعرض اسم الطبيب بجانب المريض (`• <doctorName>`) فقط عندما يكون المستخدم `ADMIN`.
   - عند اختيار مريض تجلب تفاصيله الكاملة (`/api/patients/{id}`) لعرض العمر والهاتف وفصيلة الدم، وتملأ حقلي التشخيص والوصفة.
   - عند الحفظ تتحقق من اختيار مراجع وكتابة التشخيص وترسل `POST /api/appointments/{id}/complete`.
4. **المالية (`loadFinance`, `renderBarChart`, `renderFinancePie`, `#fin-new-invoice-btn`)**:
   - تجلب `/api/reports/summary` والفواتير (الكل أو `status=unpaid`) عبر `Promise.all`.
   - ترسم مخطط الأعمدة (`renderBarChart` بارتفاع أدنى `4%` للصفر و`Math.max(8, pct)` للقيم الموجبة لضمان وضوح الأعمدة) ومخطط الدائرة والجدول، وتدعم زر «تسجيل الدفع» (`data-pay-inv`) ونافذة إنشاء فاتورة جديدة.
5. **المرضى (`loadPatients`, `openPatientModal`, `openPatientProfileModal`)**:
   - بحث (يدعم مفتاح `Enter` في `#pat-search-input`)، إضافة، تعديل، حذف، وعرض السجل الطبي الكامل (`/api/patients/{id}/history`: بيانات المريض + آخر 6 زيارات بالتشخيص والعلاج + آخر 6 فواتير لمن يملك الصلاحية + آخر 5 قياسات نبض).
   - **ميزة التحويل المباشر في `openPatientModal`**: عند تسجيل مريض جديد فقط (`!isEdit`) يظهر خيار اختيار الطبيب والأولوية؛ وإذا اختار المستخدم طبيباً ينفذ طلبين متتاليين: `POST /api/patients` ثم `POST /api/appointments` (`checkIn: true`).
6. **قارئ RFID (`loadRfidPage`, `refreshSerialPorts`, `rfidLookup`, `#rfid-connect-btn`, `#rfid-save-hr-btn`)**:
   - تحديث قائمة منافذ COM، الاتصال والقطع، البحث اليدوي (مع دعم `Enter` في `#rfid-manual-input`) أو الحي بالبطاقة، فتح الملف الكامل، وحفظ آخر قراءة نبض `state.lastBpm` في `/api/vitals` مرتبطة بالمريض الممسوح.
7. **التقارير (`loadReports`)**: تجلب `/api/dashboard` و`/api/reports/summary` بالتوازي وتعرض 4 مؤشرات ومخطط حركة المواعيد لآخر 7 أيام عبر إعادة استخدام `renderBarChart`.
8. **الإعدادات والمستخدمين (`loadSettings`, `openUserModal`)**: تعرض بيانات الجلسة الحالية، وللمدير فقط (`hasRole('ADMIN')`) تعرض جدول المستخدمين مع نافذة إضافة/تعديل مستخدم وتفعيل/إيقاف الحساب (`toggle-active`).

---

## 9. خريطة مبادئ الـ OOP وأنماط التصميم + رحلة عملية متكاملة

### 9.1 جدول جاهز للمناقشة: أين ولماذا طُبّق كل مبدأ OOP / Design Pattern؟

| المبدأ / النمط | أين طُبّق في المشروع؟ | لماذا استُخدم (الفائدة الفعلية)؟ |
| --- | --- | --- |
| **Encapsulation (التغليف)** | كل كلاسات `com.clinic.model` (`Patient`, `Appointment`, `Invoice`, `VitalSign`, `User`, `Doctor`) + IIFE في `app.js`. | حماية البيانات بحقول `private` وتطبيق قواعد تنظيف/تحقق داخل الـ Setters (مثل `setRfidUid` و`setConsultationFee` و`setPriority` و`setAmount`). |
| **Abstraction (التجريد)** | `abstract class User`, `interface GenericDao<T>`, `abstract class BaseDao<T>`, `interface DeviceListener`. | فصل «ماذا يفعل المكوّن» عن «كيف ينفذه»؛ إخفاء تفاصيل JDBC والهاردوير عن باقي الطبقات. |
| **Inheritance (الوراثة)** | `Admin`, `Doctor`, `Receptionist` يرثون من `User`؛ والـ 5 DAOs (`UserDao`, `PatientDao`, `AppointmentDao`, `InvoiceDao`, `VitalSignDao`) ترث من `BaseDao<T>`. | منع تكرار الحقول والدوال المشتركة (DRY) وإضافة خصائص خاصة للابن (`Doctor` يضيف `specialty` و`consultationFee`). |
| **Polymorphism (تعدد الأشكال)** | `User.hasPermission()` يستدعي `getPermissions()`؛ `UserFactory.create()` يعيد `User`؛ `BaseDao.queryList()` يستدعي `map(rs)`؛ و`toString()` في `Doctor`. | تعامل `ClinicApiServer` و`UserDao` مع كل المستخدمين كـ `User` واحد مع اختلاف الصلاحيات والسلوك وقت التشغيل. |
| **Generics (التعميم)** | `GenericDao<T>` و`BaseDao<T>`. | كتابة كود قاعدة البيانات مرة واحدة مع ضمان سلامة الأنواع (Type Safety) وقت الترجمة. |
| **Factory Pattern** | `UserFactory.create(Role)`. | مركزية إنشاء الكائنات الفرعية (`Admin`/`Doctor`/`Receptionist`) حسب الـ `Role`. |
| **Singleton Pattern** | `AppConfig`, `DatabaseConnection`, `Esp32SerialManager`. | ضمان نسخة وحيدة مشتركة للإعدادات وإدارة الاتصالات ومنفذ الـ COM لتفادي تعارض الموارد. |
| **Template Method Pattern** | `BaseDao.queryOne()` و`BaseDao.queryList()` مع `abstract map(ResultSet)`. | تثبيت خطوات تنفيذ JDBC وإغلاق الموارد في الأب، وترك تحويل الصف لكائن لكل DAO ابن. |
| **Observer Pattern** | `DeviceListener` + `Esp32SerialManager` + `ClinicApiServer.DEVICE_LISTENER`. | بث أحداث بطاقة RFID ونبض القلب فورياً دون ربط طبقة الهاردوير بـ HTTP أو الواجهة. |
| **Composition (التركيب)** | `BillingService` يحتوي `InvoiceDao` و`UserDao`؛ `Appointment` يرتبط بـ `AppointmentStatus`؛ `Invoice` يرتبط بـ `InvoiceType` و`InvoiceStatus`. | بناء وظائف مركبة من مكونات صغيرة مستقلة قابلة لإعادة الاستخدام. |
| **Method Overloading** | `AppConfig.getJdbcUrl()` و`AppConfig.getJdbcUrl(String databaseName)`. | توفير نفس العملية بواجهتين مرنتين حسب الحاجة (قاعدة المشروع الافتراضية أو قاعدة `postgres` للإنشاء). |
| **Pattern Matching (`instanceof`)** | `UserDao`, `BillingService`, `BaseDao.bind`, `Json.write`, `ClinicApiServer` (`userDto`, `integer`, `applyDoctorFields`). | فحص النوع والتحويل الآمن بسطر واحد واضح (ميزة Java 16+). |
| **Inner & Anonymous Classes** | `ClinicApiServer.DEVICE_LISTENER` (Anonymous Inner Class)، `Json.Parser` و`ClinicApiServer.ApiError` (Static Nested Classes). | حصر الكلاسات المساعدة داخل الكلاس المالك ومنع تسربها للخارج. |
| **Interface `default` Methods** | `DeviceListener` (`onCardScanned`, `onHeartRate`, `onStatus`). | السماح للمستمع بتجاوز الأحداث التي تهمه فقط دون إجباره على تنفيذ الفارغة. |
| **`final` Utility Classes & `EnumSet`** | `UserFactory`, `DatabaseInitializer`, `PasswordUtil`, `Json`, `ClinicApiServer`, `Main` + ثوابت `EnumSet` في `Admin`/`Doctor`/`Receptionist`. | منع الوراثة والإنشاء غير المقصود، وتمثيل الصلاحيات بأعلى كفاءة في الذاكرة. |
| **Lambdas & Method References** | `Consumer<DeviceListener>` في `Esp32SerialManager`، و`ClinicApiServer::handle` و`ClinicApiServer::patientDto` و`Enum::name`. | كتابة دوال تحويل وبث أحداث مختصرة وواضحة. |
| **Concurrency & Thread-Safety** | `ThreadLocal` + `ConcurrentHashMap` (`DatabaseConnection`, `ClinicApiServer`)، `AtomicLong` + `volatile` + `FixedThreadPool(8)`، `CopyOnWriteArrayList` + `synchronized` (`Esp32SerialManager`)، وقفل SQL `FOR UPDATE SKIP LOCKED` (`AppointmentDao.callNext`). | ضمان سلامة التزامن بين طلبات HTTP المتعددة وخيط قارئ ESP32 ومنع تعارض استدعاء الطابور. |

### 9.2 مخطط تسلسل عملي: من مسح بطاقة RFID حتى الفاتورة والتقرير

```mermaid
sequenceDiagram
    participant ESP as ESP32 (RFID)
    participant SER as Esp32SerialManager
    participant API as ClinicApiServer
    participant UI as Web UI (app.js)
    participant ADAO as AppointmentDao / BaseDao
    participant BSVC as BillingService
    participant IDAO as InvoiceDao / BaseDao
    participant DB as PostgreSQL

    ESP->>SER: "RFID:A1B2C3D4"
    SER->>API: onCardScanned("A1B2C3D4") [Observer]
    UI->>API: GET /api/device/state (poll 1.2s)
    API-->>UI: { lastRfid: "A1B2C3D4", rfidSeq: 1 }
    UI->>API: GET /api/rfid/A1B2C3D4
    API-->>UI: Patient DTO
    UI->>API: POST /api/appointments { checkIn: true, priority: "URGENT" }
    API->>ADAO: insert(Appointment)
    ADAO->>DB: INSERT INTO appointments (status='WAITING')
    UI->>API: POST /api/appointments/{id}/complete { diagnosis, treatmentNotes }
    API->>ADAO: update(status='COMPLETED')
    API->>BSVC: createConsultationInvoice(appt, doctor)
    BSVC->>IDAO: insert(Invoice: CONSULTATION, UNPAID)
    IDAO->>DB: INSERT INTO invoices
    UI->>API: POST /api/invoices/{id}/paid
    API->>IDAO: markPaid(id)
    IDAO->>DB: UPDATE invoices SET status='PAID', paid_at=now()
    UI->>API: GET /api/reports/summary
    API->>IDAO: sumPaidToday / sumByStatus / sumByType / sumPaidByDay(7)
    API->>ADAO: countByDay(7)
    API-->>UI: Financial & Weekly Charts JSON
```
