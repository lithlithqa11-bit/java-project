# الدليل الهندسي والبحثي الكامل لمشروع «عيادتي» (Smart Clinic Management System)

> [!NOTE]
> هذا الدليل المحدّث يشرح المشروع بالكامل **ملفاً بملف ومجلداً بمجلد وبأرقام الأسطر الدقيقة** بناءً على فحص مباشر لآخر نسخة من الكود (**38 ملفاً نصياً بـ 4,421 سطراً + 3 مكتبات JAR = 41 ملفاً**). لا يكتفي الدليل بوصف *«كيف يعمل الكود؟»* فحسب، بل يجيب في كل طبقة عن السؤال الجوهري للمناقشة الهندسية: **«ليش اختارينا هذا؟ وما البدائل والمقايضات (Trade-offs)؟»**.

---

## 0. النظرة الهرمية الشاملة وترابط المجلدات (Architecture & Folder Hierarchy)

يعتمد المشروع على معمارية متعددة الطبقات (**Layered Architecture**) محلية بالكامل، تعمل دون الحاجة إلى إنترنت أو خادم سحابي أو إطار عمل ثقيل:

- **طبقة العرض (Presentation Layer)**: واجهة ويب عربية RTL أحادية الصفحة (**SPA** بـ `HTML5 + CSS3 + Vanilla ES2020+ JS` بدون React أو Node.js) يقدّمها خادم Java محلي على `http://127.0.0.1:8765/`.
- **طبقة الـ API والخادم (API / Controller Layer)**: `com.clinic.api` (`ClinicApiServer`) تستقبل طلبات HTTP بصيغة JSON عبر **Google Gson 2.11.0**، تتحقق من الجلسة (Bearer Token) والصلاحيات (RBAC) والمدخلات، وتستدعي الخدمات والـ DAOs.
- **طبقة الخدمات والأمان (Service Layer)**: `com.clinic.service` تعزل منطق التشفير (`PasswordUtil` — PBKDF2-HMAC-SHA256) ومنطق الفوترة التلقائية (`BillingService`).
- **طبقة الوصول للبيانات (Data Access Layer)**: `com.clinic.dao` تتعامل مع PostgreSQL عبر `JDBC` وواجهة `GenericDao<T>` والأب المجرد `BaseDao<T>` (نمط Template Method).
- **طبقة النماذج والـ OOP (Domain / Model Layer)**: `com.clinic.model` تحتوي على الكيانات الأربعة (`Patient`, `Appointment`, `Invoice`, `VitalSign`)، هرم المستخدمين (`User` ← `Admin`, `Doctor`, `Receptionist`)، المصنع (`UserFactory`)، والتعدادات الأربعة (`Enums`).
- **طبقة الإعدادات والاتصال (Configuration Layer)**: `com.clinic.config` تقرأ `config.properties` (مع أولوية متغير البيئة لكلمة المرور)، تدير اتصالات قاعدة البيانات لكل Thread (`ThreadLocal`)، وتنشئ القاعدة والجداول والبيانات الأولية تلقائياً.
- **طبقة الهاردوير (Hardware / IoT Layer)**: `com.clinic.hardware` تدير الاتصال التسلسلي ثنائي الاتجاه مع **ESP32** (`RC522 RFID` + `MAX30102 Heart Rate`) عبر `jSerialComm 2.11.0` ونمط Observer.

```mermaid
flowchart TD
    UI["الواجهة الأمامية (Vanilla RTL SPA)\nsrc/main/resources/web/\nindex.html (472) | app.css (217) | app.js (920)"]
    MAIN["نقطة التشغيل\ncom.clinic.Main (74)"]
    API["طبقة الـ API والخادم\ncom.clinic.api.ClinicApiServer (605)\n+ Gson 2.11.0"]
    SVC["طبقة الخدمات والأمان\nBillingService (36) | PasswordUtil (57)"]
    HW["طبقة الهاردوير (IoT)\nEsp32SerialManager (247) | DeviceListener (15)"]
    DAO["طبقة البيانات (DAO)\nGenericDao | BaseDao | 5 DAOs (700)"]
    MODEL["طبقة النماذج والـ OOP\nUser Hierarchy | UserFactory | 4 Entities | 4 Enums (648)"]
    CFG["طبقة الإعدادات والاتصال\nAppConfig | DatabaseConnection | DatabaseInitializer (245)"]
    DB[("PostgreSQL\nschema.sql (69)\n5 Tables + RLS")]
    ESP["جهاز ESP32\nRC522 RFID + MAX30102 HR"]

    MAIN --> CFG
    MAIN --> API
    UI <-->|"HTTP / JSON\n127.0.0.1:8765"| API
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
    HW <-->|"USB Serial 115200\njSerialComm 2.11.0"| ESP
    HW -.->|"Observer Callback\n+ CARD:OK / CARD:DENY"| API
```

### شجرة المشروع الدقيقة بالأرقام (41 ملفاً = 38 ملفاً نصياً + 3 مكتبات JAR)

| المسار / الطبقة | عدد الملفات | عدد الأسطر | الحجم التقريبي | الوظيفة وعلاقته ببقية المشروع |
| --- | :---: | :---: | :---: | --- |
| الجذر (`build.bat`, `run.bat`, `config.properties`, `README.md`) + `.vscode/settings.json` | 5 | 116 | 4.0 KB | البناء، التشغيل، إعدادات القاعدة والمنفذ، إعدادات المحرر، والتوثيق. |
| `lib/` (`postgresql-42.7.4.jar`, `gson-2.11.0.jar`, `jSerialComm-2.11.0.jar`) | 3 JAR | — | 2,216.8 KB | مشغّل JDBC لـ PostgreSQL، محلل JSON (Gson)، ومكتبة السيريال COM. |
| `src/main/resources/schema.sql` | 1 | 69 | 2.3 KB | تعريف الجداول الخمسة والقيود والترحيل وأمان الصفوف RLS؛ يقرؤه `DatabaseInitializer`. |
| `src/main/java/com/clinic/model/` | 13 | 648 | 21.6 KB | هرم المستخدمين، الصلاحيات، المصنع، الكيانات الأربعة، والتعدادات الأربعة. |
| `src/main/java/com/clinic/config/` | 3 | 245 | 8.5 KB | قراءة الإعدادات، إدارة اتصال DB لكل خيط، وتهيئة القاعدة والجداول تلقائياً. |
| `src/main/java/com/clinic/dao/` | 7 | 700 | 28.4 KB | واجهة `GenericDao<T>`، الأب المجرد `BaseDao<T>`، و5 كلاسات DAO للـ 5 جداول. |
| `src/main/java/com/clinic/service/` | 2 | 93 | 3.5 KB | التشفير `PasswordUtil` وتوليد فواتير الاستشارة `BillingService`. |
| `src/main/java/com/clinic/hardware/` | 2 | 262 | 9.0 KB | واجهة المراقب `DeviceListener` ومدير الاتصال التسلسلي `Esp32SerialManager`. |
| `src/main/java/com/clinic/api/` | 1 | 605 | 29.0 KB | خادم HTTP المدمج + 30 مسار REST API (`ClinicApiServer`). |
| `src/main/java/com/clinic/Main.java` | 1 | 74 | 2.7 KB | نقطة الدخول `main` التي تربط التهيئة والخادم وتفتح نافذة التطبيق. |
| `src/main/resources/web/` (`index.html`, `app.css`, `app.js`) | 3 | 1,609 | 95.0 KB | الواجهة الرسومية العربية الكاملة المستضافة محلياً عبر `ClinicApiServer`. |
| **إجمالي الكود المصدري (`src/` فقط)** | **33** | **4,305** | **197.6 KB** | **29 ملف Java (2,627 سطراً) + 3 ملفات Web (1,609 سطراً) + 1 ملف SQL (69 سطراً).** |
| **إجمالي المشروع كاملاً (مع الجذر و`lib/`)** | **41** | **4,421** | **2.42 MB** | مشروع متكامل خفيف الوزن يعمل دون إنترنت. |

> [!TIP]
> **ليش اختارينا معمارية «Java محلي بدون Spring + واجهة Web محلية بدون React»؟**
> 1. **مقابل Spring Boot + React/Angular:** تجنّبنا مئات الـ JARs ومجلد `node_modules` الضخم وزمن إقلاع بطيء؛ هنا التطبيق يقلع في أقل من ثانية بـ **3 مكتبات JAR فقط**، ويُظهر مبادئ OOP وJDBC وHTTP بوضوح تام دون «سحر» الإطارات المخفي.
> 2. **مقابل JavaFX / Swing:** متصفح Chromium/Edge الموجود أصلاً في ويندوز يقدّم دعماً متفوقاً للغة العربية واتجاه RTL، وتخطيطاً مرناً بـ CSS Grid/Flexbox، وطباعة رسمية مثالية بـ `@media print` — وكل ذلك في نافذة تطبيق مستقلة (`--app=`) بدون حجم Electron الضخم (~150 MB).
> 3. **المقايضة (Trade-off):** التوجيه في `ClinicApiServer` يُكتب يدوياً بـ `if/startsWith` وإدارة DOM في `app.js` يدوية؛ وهو مناسب جداً لحجم نظام عيادة (8 شاشات و30 مساراً) دون تعقيد إضافي.

---

## 1. ملفات الجذر، البناء، الإعدادات، وقاعدة البيانات

### 1.1 ملف [config.properties](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/config.properties) (7 أسطر)
- **المفاتيح السبعة:**
  - `db.host=localhost` (L1)، `db.port=5432` (L2)، `db.name=clinic_db` (L3)، `db.user=postgres` (L4)، `db.password=KHkh0770` (L5).
  - `serial.port=COM3` (L6)، `serial.baud=115200` (L7).
- **ليش اختارينا ملف `config.properties` خارجي مع أولوية متغير البيئة `CLINIC_DB_PASSWORD`؟**
  - حتى يتمكن فني العيادة من تغيير منفذ `COM` أو عنوان قاعدة البيانات بدون إعادة ترجمة الكود، بينما تتيح بيئات الإنتاج حقن كلمة المرور عبر متغير بيئة (`AppConfig.java` L49–L52) دون حفظها نصياً في الملف.

### 1.2 ملف [build.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/build.bat) (35 سطراً) و[run.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/run.bat) (38 سطراً)
- **آلية `build.bat`:**
  1. يبحث عن `javac.exe` في `%JAVA_HOME%\bin` ثم في `PATH` (L4–L16).
  2. يمسح مجلد `out` ويعيد إنشاءه لمنع بقاء ملفات `.class` قديمة من كلاسات محذوفة مثل `InvoiceType` (L18–L19).
  3. يجمع كل `*.java` تحت `src\main\java` في ملف مؤقت `sources.txt` مع تحويل `\` إلى `/` (L20–L24).
  4. يترجم بالأمر (L26): `"%JAVAC_CMD%" --release 17 -encoding UTF-8 -cp "lib/*" -d out @sources.txt`.
  5. يحذف `sources.txt` وينسخ `src\main\resources\*` (`schema.sql` و`web/`) إلى `out\` (L31–L35).
- **آلية `run.bat`:**
  1. يثبّت مجلد العمل على مجلد السكربت (`cd /d "%~dp0"`, L3) ثم يستدعي `call build.bat` (L5–L6).
  2. يكتشف JDK 17+ تلقائياً (يتخطى `jdk1.8*` إن كان Java 8 ما يزال مثبتاً في الجهاز، L14–L23).
  3. يشغّل البرنامج (L33): `"%JAVA_CMD%" --enable-native-access=ALL-UNNAMED -cp "out;lib/*" com.clinic.Main %*`.
  4. عند الخطأ يتوقف بـ `pause` فقط إذا لم تُمرّر وسائط CLI (`if "%~1"=="" pause`, L36) حتى لا يعلّق عند التشغيل الآلي مثل `run.bat --check`.
- **ليش اختارينا `javac --release 17` + 3 JARs محلية + `--enable-native-access=ALL-UNNAMED` بدل Maven/Gradle؟**
  - **مقابل Maven/Gradle:** يعمل في أي مختبر أو عيادة **بدون إنترنت نهائياً** (Zero Bootstrap Failure)، ولا يحتاج تحميل مستودعات خارجية؛ وعلم `--release 17` يضمن توافق الـ Bytecode مع JDK 17 حتى لو تُرجم المشروع على JDK 27 (كما في `.vscode/settings.json`).
  - **ليش `-encoding UTF-8`؟** لأن Windows قد يستخدم ترميز `Cp1256`/`Cp1252` افتراضياً مما يشوّه الرسائل العربية داخل كود Java لو لم نُجبر UTF-8.
  - **ليش `--enable-native-access=ALL-UNNAMED`؟** لأن JDK 24+ تقيّد تحميل المكتبات الأصلية JNI (`jSerialComm.dll`) بدون هذا العلم.

### 1.3 ملف [.vscode/settings.json](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/.vscode/settings.json) (12 سطراً) و[README.md](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/README.md) (24 سطراً)
- `.vscode/settings.json`: يضبط `sourcePaths` (`src/main/java`, `src/main/resources`)، `outputPath` (`out`)، `referencedLibraries` (`lib/**/*.jar`)، `files.encoding: "utf8"`، ومسار `jdk-27` المحلي.
- `README.md`: دليل تشغيل سريع يسرد المتطلبات والحسابات الافتراضية الثلاثة وشاشات النظام الثمانية.

### 1.4 مخطط قاعدة البيانات [schema.sql](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/schema.sql) (69 سطراً)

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
        VARCHAR status "CHECK 5 states"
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

#### تفاصيل الجداول الخمسة والقيود والترحيل والأمان:
1. **`users` (L1–L12):** `id` (`SERIAL PK`), `username` (`VARCHAR(50) UNIQUE NOT NULL`), `password_hash` (`VARCHAR(128) NOT NULL`), `salt` (`VARCHAR(64) NOT NULL`), `full_name` (`VARCHAR(120) NOT NULL`), `role` (`CHECK IN ('ADMIN','RECEPTIONIST','DOCTOR')`), `specialty`, `consultation_fee NUMERIC(10,2) DEFAULT 0`, `active BOOLEAN DEFAULT TRUE`, `created_at TIMESTAMP DEFAULT now()`.
2. **`patients` (L14–L26):** `id` (`PK`), `full_name NOT NULL`, `national_id UNIQUE`, `gender`, `birth_date DATE`, `phone`, `address`, `blood_type`, `rfid_uid VARCHAR(32) UNIQUE`, `notes TEXT`, `created_at`.
3. **`appointments` (L28–L41):** `id` (`PK`), `patient_id NOT NULL REFERENCES patients(id) ON DELETE CASCADE`, `doctor_id NOT NULL REFERENCES users(id)` (**بدون CASCADE**)، `appointment_time NOT NULL`, `status CHECK IN ('SCHEDULED','WAITING','IN_PROGRESS','COMPLETED','CANCELLED')`, `checked_in_at`, `priority DEFAULT 'NORMAL' CHECK IN ('NORMAL','URGENT','EMERGENCY')`, `reason`, `diagnosis`, `treatment_notes`, `created_by REFERENCES users(id)`, `created_at`.
4. **`invoices` (L43–L53) + الترحيل (L55):** `id` (`PK`), `patient_id NOT NULL REFERENCES patients(id) ON DELETE CASCADE`, `reference_id INT` (رقم الموعد المرتبط)، `amount NUMERIC(10,2) NOT NULL`, `status CHECK IN ('UNPAID','PAID')`, `description TEXT`, `created_by REFERENCES users(id)`, `created_at`, `paid_at TIMESTAMP`.
   - **L55:** `ALTER TABLE invoices DROP COLUMN IF EXISTS type;` — ترحيل آمن متكرر التشغيل (Idempotent) لإزالة العمود القديم `type` من قواعد البيانات الموجودة مسبقاً.
5. **`vital_signs` (L57–L63):** `id` (`PK`), `patient_id REFERENCES patients(id) ON DELETE CASCADE` (يقبل `NULL` لقياس سريع غير مرتبط بمريض)، `heart_rate INT NOT NULL`, `measured_by REFERENCES users(id)`, `measured_at DEFAULT now()`.
6. **تفعيل أمان مستوى الصف RLS (L65–L69):** `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` على الجداول الخمسة جميعاً.

> [!TIP]
> **ليش اختارينا هذه التصميمات في قاعدة البيانات؟**
> 1. **ليش PostgreSQL بدل SQLite أو MySQL؟** لأن PostgreSQL يدعم قفل الصفوف التزامني `FOR UPDATE SKIP LOCKED` لطابور المرضى، و`COUNT(...) FILTER (WHERE ...)` للتقارير، و`ILIKE` للبحث، و`ROW LEVEL SECURITY`، وقيود `CHECK` الحقيقية بصرامة عالية.
> 2. **ليش `NUMERIC(10, 2)` + `BigDecimal` بدل `DOUBLE`؟** لأن الأرقام العشرية الثنائية (`double`) تسبب أخطاء تقريب مثل `0.1 + 0.2 = 0.30000000000000004` مما يفسد مجاميع الإيرادات المالية، بينما `NUMERIC` و`BigDecimal` يحفظان الدقة العشرية المطلقة.
> 3. **ليش `ON DELETE CASCADE` على `patients(id)` ولكن بدون `CASCADE` على `users(id)`؟** لأن المريض يملك مواعيده وفواتيره وقياسات نبضه، فحذف ملف مريض مكرر يجب ألا يترك سجلات يتيمة؛ أما حذف طبيب أو موظف بـ `CASCADE` فسيُدمّر التاريخ الطبي والمالي لمئات المرضى الآخرين! لذلك نستخدم تعطيل الحساب (`active = FALSE`) للموظفين ولا يوجد مسار `DELETE /api/users/{id}` أصلاً.
> 4. **ليش حذفنا عمود `type` وكلاس `InvoiceType`؟** لأن النظام لا يضم صيدلية؛ وبعد حذف النوعين غير المرتبطين (`TREATMENT` و`OTHER`) بقيت قيمة وحيدة هي `CONSULTATION` (صفر معلومات جديدة)، بينما `reference_id` يميّز فواتير المعاينات التلقائية و`description` يغطي أي تفاصيل إضافية بمرونة.
> 5. **ليش `ENABLE ROW LEVEL SECURITY`؟** كطبقة حماية إضافية (Defense-in-Depth) تمنع أي وصول غير مصرح به لو استُضيفت القاعدة على مزود مُدار (مثل Supabase)، بينما يعمل مالك الجداول (`postgres`) بشكل طبيعي عبر JDBC.

---

## 2. طبقة النماذج والـ OOP (`src/main/java/com/clinic/model/` — 13 ملفاً، 648 سطراً)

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
        -Integer referenceId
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
    Invoice --> InvoiceStatus
```

### 2.1 التعدادات الأربعة (`Enums` — Type Safety)
1. **[Role.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Role.java) (7 أسطر):** `ADMIN`, `RECEPTIONIST`, `DOCTOR`.
2. **[Permission.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Permission.java) (12 سطراً):** `MANAGE_USERS`, `MANAGE_PATIENTS`, `MANAGE_APPOINTMENTS`, `VIEW_OWN_APPOINTMENTS`, `MANAGE_BILLING`, `VIEW_REPORTS`, `RFID_LOOKUP`, `MEASURE_HEART_RATE`.
3. **[AppointmentStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/AppointmentStatus.java) (9 أسطر):** `SCHEDULED`, `WAITING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.
4. **[InvoiceStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/InvoiceStatus.java) (6 أسطر):** `UNPAID`, `PAID`.

### 2.2 هرم المستخدمين والمصنع (`Inheritance + Abstraction + Polymorphism + Factory`)
- **[User.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/User.java) (87 سطراً):** `public abstract class User` (L10). 7 حقول `private` (L11–L17)، دالتان مجردتان `getRole()` (L19) و`getPermissions()` (L21)، ودالة تعدد الأشكال `hasPermission(Permission)` (L23) التي تستدعي `getPermissions().contains(permission)` حسب نوع الابن وقت التشغيل، و`toString()` (L84).
- **[Admin.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Admin.java) (18 سطراً):** `extends User`؛ `PERMISSIONS = EnumSet.allOf(Permission.class)` (L7 — كل الصلاحيات الثمانية).
- **[Receptionist.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Receptionist.java) (24 سطراً):** `extends User`؛ `PERMISSIONS = EnumSet.of(MANAGE_PATIENTS, MANAGE_APPOINTMENTS, MANAGE_BILLING, RFID_LOOKUP, MEASURE_HEART_RATE)` (L7–L13 — 5 صلاحيات؛ بدون إدارة المستخدمين وبدون تبويب التقارير المستقل).
- **[Doctor.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Doctor.java) (48 سطراً):** `extends User`؛ `PERMISSIONS = EnumSet.of(VIEW_OWN_APPOINTMENTS, RFID_LOOKUP, MEASURE_HEART_RATE)` (L8–L12). يضيف `specialty` (L14) و`consultationFee = BigDecimal.ZERO` (L15) مع حماية `null` في `setConsultationFee` (L39–L41) وتخصيص `toString()` (L44–L47).
- **[UserFactory.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/UserFactory.java) (20 سطراً):** `public final class` بمُنشئ خاص؛ `create(Role)` (L10–L19) ترفض `null` بـ `IllegalArgumentException` وتستخدم **Java 17 Exhaustive Switch Expression** (L14–L18) لإرجاع `Admin` أو `Receptionist` أو `Doctor`.

> [!TIP]
> **ليش اختارينا هرم `abstract User` + `UserFactory` + `EnumSet` بدل كلاس `User` مسطّح أو جداول صلاحيات في القاعدة؟**
> 1. **تغليف حالة الطبيب:** `specialty` و`consultationFee` تخص الطبيب فقط؛ فصلها في `Doctor` يمنع تشتت الحقول.
> 2. **كفاءة `EnumSet`:** يُخزَّن داخلياً كـ Bit-Vector (متجه بتات)، ففحص `hasPermission()` يتم بعملية بتّية واحدة بزمن `O(1)` وذاكرة شبه معدومة.
> 3. **أمان الترجمة (Compile-Time Exhaustiveness):** لو أضفنا دوراً رابعاً في `Role` مستقبلاً، سيجبرنا المترجم في `UserFactory` (`switch`) على معالجته فوراً.
> 4. **المقايضة:** الصلاحيات ثابتة لكل دور وقت الترجمة (لا يمكن للمدير منح صلاحية فردية مخصصة لموظف واحد بدون تعديل الكود)، وهو الأنسب والأبسط لعيادة بـ 3 أدوار واضحة.

### 2.3 الكيانات الأربعة (Domain Entities)
- **[Patient.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Patient.java) (119 سطراً):** 11 حقلاً `private` (L8–L18).
  - `getAge()` (L60–L65): **خاصية مشتقة (Derived Property)** تحسب العمر حياً بـ `Period.between(birthDate, LocalDate.now()).getYears()` — **ليش؟** لأن تخزين العمر كرقم ثابت في القاعدة يصبح خاطئاً بعد كل عيد ميلاد!
  - `setRfidUid(String)` (L95–L97): تطبيع تلقائي (`trim().toUpperCase()` أو `null` للفارغ) لحماية قيد `UNIQUE`.
  - `toString()` (L115–L118): يعيد `fullName` متبوعاً بـ `[nationalId]` إن وُجد.
- **[Appointment.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Appointment.java) (132 سطراً):** 14 حقلاً `private` (L6–L19) مع تطبيع `setPriority` (L81–L83: يحوّل الفارغ إلى `"NORMAL"` وإلا `trim().toUpperCase()`).
- **[Invoice.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Invoice.java) (97 سطراً):** 10 حقول `private` (L7–L16)، و`setAmount` (L54–L56) تحمي من `null` بتحويله إلى `BigDecimal.ZERO`.
- **[VitalSign.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/VitalSign.java) (69 سطراً):** 7 حقول `private` (L6–L12)؛ استخدام `Integer` (وليس `int`) لـ `patientId` و`measuredBy` لأنها تقبل `NULL` في القاعدة.

---

## 3. طبقة الإعدادات والاتصال (`src/main/java/com/clinic/config/` — 3 ملفات، 245 سطراً)

1. **[AppConfig.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/AppConfig.java) (73 سطراً — Eager Singleton + Overloading):**
   - يحمّل `config.properties` مرة واحدة عند بدء البرنامج مع قيم افتراضية آمنة (`localhost`, `5432`, `clinic_db`, `postgres`, `COM3`, `115200`) وحماية ضد `NumberFormatException` (L33–L39, L58–L64).
   - `getJdbcUrl()` (L70) و`getJdbcUrl(String databaseName)` (L66): **Method Overloading** يسمح بالاتصال بقاعدة `postgres` الإدارية عند التهيئة وبقاعدة `clinic_db` عند التشغيل.
2. **[DatabaseConnection.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseConnection.java) (56 سطراً — Lazy Thread-Safe Singleton + `ThreadLocal`):**
   - الحقول (L13–L16): `instance`، `connections (ThreadLocal<Connection>)`، `lastValidatedAt (ThreadLocal<Long>)`، و`openConnections (ConcurrentHashMap.newKeySet())`.
   - `getConnection()` (L28–L43): يفحص `needsValidation = (lastCheck == null || (now - lastCheck) > 15_000L)` ويعيد فتح الاتصال تلقائياً فقط إذا كان `null` أو مغلقاً أو فشل `isValid(1)` عند مرور 15 ثانية.
   - `closeAll()` (L45–L55): يغلق كل الاتصالات المسجلة في `openConnections` عند الإغلاق.
   > [!TIP]
   > **ليش `ThreadLocal<Connection>` مع فحص كل 15 ثانية بدل اتصال وحيد مشترك أو HikariCP؟**
   > - **مقابل اتصال واحد مشترك:** الخادم يعمل بـ 8 خيوط HTTP + خيط قارئ ESP32؛ مشاركة اتصال JDBC واحد بين خيطين تؤدي لتداخل الـ `ResultSet` وفساد المعاملات عند استدعاء `setAutoCommit(false)` في `callNext()`.
   > - **مقابل HikariCP:** تجنّبنا إضافة JAR إضافي ومكتبة SLF4J لتطبيق محلي عدد خيوطه محصور أصلاً بحد أقصى 9 خيوط (أقل بكثير من حد PostgreSQL الافتراضي 100 اتصال).
   > - **ليش فحص كل 15 ثانية؟** استدعاء `isValid(1)` في كل استعلام يضاعف عدد رحلات الشبكة (تقرير واحد ينفّذ ~9 استعلامات)؛ الفحص كل 15 ثانية يعطي سرعة فورية مع تعافٍ تلقائي لو أُعيد تشغيل PostgreSQL أو استيقظ الحاسوب من السكون.
3. **[DatabaseInitializer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseInitializer.java) (116 سطراً):**
   - `init()` (L23–L28) ← `ensureDatabaseExists()` (L30–L53: يتحقق من اسم القاعدة بالـ Regex `[a-zA-Z0-9_]+` لمنع حقن SQL في `CREATE DATABASE` لأن أسماء القواعد لا تقبل `?` في JDBC) ← `runSchema()` (L55–L66) + `loadSchemaResource()` (L68–L79) ← `seedInitialData()` (L81–L96) + `insertUser()` (L98–L115: يزرع `admin/admin123`, `reception/rec123`, `doctor/doc123` فقط عندما يكون عدد المستخدمين `0`).
   - **ليش التهيئة التلقائية بدل تشغيل `psql` يدوياً أو Flyway؟** لتجربة تشغيل بنقرة واحدة (`run.bat`) على أي جهاز PostgreSQL جديد؛ مع مقايضة أن التقسيم على `;` لا يدعم كتل PL/pgSQL المعقدة (`DO $$...$$`).

---

## 4. طبقة الوصول لقاعدة البيانات (`src/main/java/com/clinic/dao/` — 7 ملفات، 700 سطر)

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

### 4.1 [GenericDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/GenericDao.java) (19 سطراً) و[BaseDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/BaseDao.java) (108 أسطر)
- **`GenericDao<T>`:** يوحّد عقد الـ CRUD (`findById`, `findAll`, `insert`, `update`, `delete`) بسلامة أنواع عبر Generics.
- **`BaseDao<T>` (Template Method Pattern):**
  - تدير `queryOne` (L29), `queryList` (L38), `queryInt` (L51), `queryDecimal` (L60), `executeUpdate` (L69), و`executeInsert` (L76 مع `Statement.RETURN_GENERATED_KEYS`) دورة حياة `PreparedStatement` و`ResultSet` كاملة بـ `try-with-resources`، وتستدعي `abstract T map(ResultSet rs)` (L27) التي ينفذها كل ابن.
  - `getNullableInt` (L86): تفحص `rs.wasNull()` لأن `rs.getInt()` يعيد `0` عند `NULL`!
  - `bind` (L96–L106): تحوّل `LocalDate` و`LocalDateTime` تلقائياً بـ Pattern Matching (`p instanceof LocalDate d`) وتمنع **SQL Injection** بالكامل.
- **ليش `BaseDao<T>` مع JDBC مباشر بدل Hibernate/JPA؟** لأن JPA يضيف عشرات الـ JARs ومشاكل `LazyInitializationException` واستعلامات N+1 الخفية، بينما JDBC المباشر يمنحنا تحكماً كاملاً في ميزات PostgreSQL المتقدمة (`FOR UPDATE SKIP LOCKED`, `FILTER`, `ILIKE`, `COALESCE`) مع كود شفاف وسهل الشرح.

### 4.2 الكلاسات الخمسة الوارثة من `BaseDao<T>`
1. **[UserDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/UserDao.java) (78 سطراً):** `findById` (L16), `findByUsername` (L20), `findAll` (L25), `findDoctors()` (L29: الأطباء الفعّالون فقط مرتبون بالاسم مع `.toList()`), `insert` (L35), `update` (L46), `delete` (L57), `map` (L62: ينشئ الكائن عبر `UserFactory.create(role)` ويملأ حقول الطبيب بـ `user instanceof Doctor doc`).
2. **[PatientDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/PatientDao.java) (91 سطراً):** `findById` (L13), `findByRfid` (L17: `UPPER(rfid_uid) = UPPER(?)`), `search` (L24: بحث `ILIKE` غير حساس لحالة الأحرف عبر 4 أعمدة: الاسم، الهوية، الهاتف، RFID), `findAll` (L35), `countAll` (L39), `insert` (L44), `update` (L54), `emptyToNull` (L63), `delete` (L68), `map` (L73).
   - **ليش `emptyToNull`؟** لأن PostgreSQL يسمح بعدة قيم `NULL` في عمود `UNIQUE` (`national_id` و`rfid_uid`)، أما السلسلة الفارغة `""` فتسبب خطأ تكرار `UNIQUE` عند ثاني مريض بدون بطاقة RFID!
3. **[AppointmentDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/AppointmentDao.java) (207 أسطر):**
   - `BASE_SELECT` (L19–L23): `JOIN` مع `patients` و`users` لجلب أسماء المريض والطبيب في استعلام واحد.
   - `QUEUE_ORDER` (L25–L28): ترتيب ثلاثي: `IN_PROGRESS` أولاً ← `EMERGENCY (0)` ثم `URGENT (1)` ثم `NORMAL (2)` ← الأسبق وصولاً (`checked_in_at, a.id`).
   - دوال اليوم والطابور: `findByDate` (L40), `findWaitingQueue` (L44), `findWaitingQueueByDoctor` (L49), `countWaitingToday` (L54), `countUrgentWaitingToday` (L59), `findByDoctorAndDate` (L149), `findByPatient` (L154), `countByDate` (L158).
   - **دوال التقارير الشهرية (النطاق نصف المفتوح `[start, end)`):** `countByMonth` (L64), `countCompletedByMonth` (L69), `countByDayRange` (L74), و**`doctorStats(start, end)`** (L91–L115):
     ```sql
     SELECT u.full_name, u.specialty, u.consultation_fee,
            COUNT(a.id) AS total_appts,
            COUNT(a.id) FILTER (WHERE a.status = 'COMPLETED') AS completed_appts
     FROM users u
     LEFT JOIN appointments a ON a.doctor_id = u.id
       AND a.appointment_time >= ? AND a.appointment_time < ?
     WHERE u.role = 'DOCTOR'
     GROUP BY u.id ORDER BY completed_appts DESC, u.full_name
     ```
     - **ليش شرط التاريخ داخل `LEFT JOIN ... ON` وليس في `WHERE`؟** لأن وضعه في `WHERE` يحوّل `LEFT JOIN` إلى `INNER JOIN` ويُخفي الأطباء الذين لم يستقبلوا مراجعين في ذلك الشهر!
     - **ليش النطاق نصف المفتوح `>= start AND < end` بدل `BETWEEN` أو `EXTRACT(MONTH)`؟** لأن `TIMESTAMP` يحمل ميكروثانية؛ `BETWEEN '2026-12-01' AND '2026-12-31 23:59:59'` يُسقط آخر ثانية من الشهر، كما أن `EXTRACT()` يعطّل فهارس B-tree، بينما `[start, end)` دقيق 100% مع كل الأشهر (28/29/30/31 يوماً والسنوات الكبيسة) وصديق للفهارس.
   - **`callNext()` (L117–L147):** تفتح **Transaction** (`setAutoCommit(false)`) وتنفّذ `SELECT id ... LIMIT 1 FOR UPDATE SKIP LOCKED` ثم `UPDATE ... SET status = 'IN_PROGRESS' WHERE id = ? AND status = 'WAITING'` ثم `commit()` (أو `rollback()` عند الخطأ).
     - **ليش `FOR UPDATE SKIP LOCKED` بدل `SELECT` عادي أو `synchronized`؟** يمنع استدعاء نفس المريض مرتين لو ضغط موظفان في نفس اللحظة، وبدل تعطيل الموظف الثاني يتخطى الصف المقفول ويمنحه المريض التالي مباشرة، ويعمل حتى لو اتصلت أكثر من نسخة تطبيق بنفس القاعدة!
4. **[InvoiceDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/InvoiceDao.java) (133 سطراً):**
   - `findById` (L23), `findAll` (L28), `findUnpaid` (L32), `findByPatient` (L36), `markPaid(id)` (L40: يضبط `status = 'PAID', paid_at = now()`).
   - التجميعات المالية: `sumByStatus` (L44), `sumByStatusInRange` (L48: يستخدم `COALESCE(paid_at, created_at)` للمدفوعة و`created_at` لغير المدفوعة)، `sumPaidToday` (L54), `sumPaidByDay(days)` (L59: آخر 7 أيام للمالية)، `sumPaidByDayRange(start, end)` (L78: للتقرير الشهري).
   - `COALESCE(SUM(amount), 0)` تضمن إرجاع `0` بدل `NULL` إذا كانت الجداول فارغة.
5. **[VitalSignDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/VitalSignDao.java) (64 سطراً):** `BASE_SELECT` يستخدم `LEFT JOIN` مع `patients` و`users`؛ `findAll()` تستدعي `findRecent(100)` (L23–L29)، و`findByPatient` (L31) لملف المريض.

---

## 5. طبقة الخدمات والأمان والمنطق المالي والشهري (`src/main/java/com/clinic/service/` — ملفان، 93 سطراً)

### 5.1 [PasswordUtil.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/PasswordUtil.java) (57 سطراً)
- الثوابت (L11–L13): `RANDOM = new SecureRandom()`، `ITERATIONS = 310_000`، `KEY_BITS = 256`.
- `generateSalt()` (L17–L21): 16 بايت عشوائي (128-بت) → 32 حرفاً سداسياً عشرياً (`HexFormat`).
- `hash(password, saltHex)` (L23–L35): اشتقاق عبر `PBKDF2WithHmacSHA256` بصيغة موصّفة ذاتياً `"pbkdf2$310000$<hex>"`، مع مسح مصفوفة الأحرف في `finally { spec.clearPassword(); }` (L33).
- `verify(password, saltHex, expectedHash)` (L37–L56): يتحقق من البادئة `"pbkdf2$"`، ومن حدود الدورات الآمنة `100_000 <= iterations <= 2_000_000` (L45)، ثم يقارن البايتات بزمن ثابت عبر **`MessageDigest.isEqual`** (L49).

> [!TIP]
> **ليش `PBKDF2WithHmacSHA256` (310,000 دورة) + `MessageDigest.isEqual` بدل `SHA-256` العادي أو `Argon2`؟**
> - **مقابل `SHA-256` / `MD5`:** خوارزميات التجزئة السريعة تسمح بتجربة مليارات التخمينات في الثانية على بطاقات GPU؛ أما 310,000 دورة PBKDF2 فتطابق توصية **OWASP** وتبطّئ المهاجم بشكل هائل (~150ms لكل محاولة دون إزعاج المستخدم).
> - **مقابل `Argon2` / `BCrypt`:** `PBKDF2WithHmacSHA256` مدمجة أصلاً في مكتبة Java القياسية (`javax.crypto`) بلا أي JAR خارجي إضافي، وتخزين عدد الدورات داخل الصيغة `pbkdf2$<iter>$<hex>` يسمح برفع عدد الدورات مستقبلاً دون كسر الحسابات القديمة، والحد `100k..2M` يمنع هجمات التخفيض (Downgrade) وإرهاق المعالج (DoS).
> - **ليش `MessageDigest.isEqual` بدل `String.equals`؟** لأن `equals` تتوقف عند أول حرف مختلف مما يسرّب معلومات عبر قياس الزمن (**Timing Attack**)، بينما `isEqual` تستغرق زمناً ثابتاً دائماً.

### 5.2 [BillingService.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/BillingService.java) (36 سطراً)
- **Composition:** يحتوي `private final InvoiceDao` و`private final UserDao` (L15–L16).
- **`createConsultationInvoice(Appointment appt, User current)` (L18–L35):** يجلب الطبيب، يقرأ `doc.getConsultationFee()` بـ `u instanceof Doctor doc` (L21)، وينسخ القيمة كـ **لقطة سعرية (Price Snapshot)** في فاتورة جديدة `UNPAID` مربوطة بـ `referenceId = appt.getId()` ووصف عربي `"استشارة — " + appt.getDoctorName()` (L29).
- **ليش ننسخ `consultationFee` في `invoices.amount` بدل قراءتها حياً من جدول `users`؟** حتى إذا رفع الطبيب أجرته لاحقاً (مثلاً من 25,000 إلى 35,000)، لا تتغير فواتير الشهور السابقة وتبقى السجلات المالية دقيقة تاريخياً.

### 5.3 المنطق المالي (يومي/أسبوعي) مقابل التقارير (شهرية)
- **صفحة «المالية» (`#finance` — للمدير والاستقبال):** تركّز على التدفق النقدي اليومي/الأسبوعي: `revenueToday`، إجمالي `paidInvoices` مقابل `unpaidInvoices` (مخطط الدائرة الحلقية)، `weeklyRevenue` (آخر 7 أيام مع ملء الأيام الفارغة بصفر في `ClinicApiServer.java` L333–L337)، وإجراءات إنشاء فاتورة وتسجيل الدفع.
- **صفحة «التقارير» (`#reports` — للمدير فقط):** تركّز على التقييم الإداري الشهري لأي شهر `YYYY-MM` (`YearMonth`): `monthlyAppointments`, `monthlyCompleted`, `monthlyPaid`, `monthlyUnpaid`, تقسيم أيام الشهر إلى **4–5 أسابيع تقويمية** (`1-7`, `8-14`, `15-21`, `22-28`, `29-آخر الشهر` في L341–L353)، وجدول أداء الأطباء لنفس الشهر، مع **الطباعة الرسمية A4** و**تصدير Excel (CSV)**.
- **ليش فصلناهما بهذه الطريقة؟** لأن موظف الاستقبال يحتاج شاشة تحصيل فورية لليوم والأسبوع، بينما المدير يحتاج تقريراً شهرياً مغلقاً لمراجعة إنتاجية كل طبيب وإيرادات الشهر وطباعته أو أرشفته دون أي تكرار بين الصفحتين.

---

## 6. طبقة الهاردوير (`src/main/java/com/clinic/hardware/` — ملفان، 262 سطراً)

### 6.1 [DeviceListener.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/DeviceListener.java) (15 سطراً)
- واجهة **Observer** تحوي 3 دوال `default` فارغة: `onCardScanned(String uid)` (L7)، `onHeartRate(int bpm)` (L10)، `onStatus(String status)` (L13). استخدام `default` يسمح لأي مستمع بتجاوز الأحداث التي تهمه فقط.

### 6.2 [Esp32SerialManager.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/Esp32SerialManager.java) (247 سطراً)
- **الأنماط والتزامن:** **Eager Singleton** (`INSTANCE`, L24) + **Observer Subject** (`CopyOnWriteArrayList<DeviceListener>`, L27) + `volatile` لـ `activePort`/`running`/`nativeLibraryPrepared` + `synchronized` على عمليات فتح/إغلاق/كتابة المنفذ + خيط قراءة خلفي `Daemon Thread` باسم `"esp32-serial-reader"` (L121–L123).
- **الدوال الرئيسية:**
  1. `ensureNativeLibraryPrepared()` (L39–L82): تستخرج `/Windows/<arch>/jSerialComm.dll` إلى `%TEMP%\clinic-jserialcomm-2.11.0-<arch>\...` عبر ملف مؤقت ونقل ذري (`REPLACE_EXISTING`) وتضبط `jSerialComm.library.path`.
     - **ليش؟** لأن مسارات OneDrive أو المسارات التي تحتوي مسافات/حروفاً عربية أو ملفات مؤقتة مقفلة على Windows غالباً تفشل مع الاستخراج الافتراضي لـ `jSerialComm`.
  2. `listPorts()` (L84–L96)، `connect(portName, baudRate)` (L98–L125: `8N1` مع `TIMEOUT_READ_SEMI_BLOCKING` بمهلة `1000ms`)، `disconnect()` (L127–L141)، `isConnected()` (L143–L145).
     - **ليش `TIMEOUT_READ_SEMI_BLOCKING` (ثانية واحدة)؟** لتفادي استهلاك 100% من المعالج (بخلاف non-blocking) وفي الوقت نفسه عدم تعليق `disconnect()` للأبد داخل استدعاء `ReadFile` الأصلي (بخلاف الحجب الكامل).
  3. `sendLine(String line)` (L147–L158): ترسل أمراً نصياً بـ UTF-8 منتهياً بـ `\n` إلى الـ ESP32 (تُستخدم لإرسال `CARD:OK` و`CARD:DENY`).
  4. `readLoop(port)` (L170–L194) و`handleUnexpectedDisconnect(port)` (L196–L207): تقرأ الأسطر المتتالية وتتعافى فوراً عند فصل كابل USB فجأة.
  5. `dispatchLine(rawLine)` (L209–L236) و`notifyListeners(Consumer<DeviceListener>)` (L238–L246): بروتوكول نصي بسيط وسهل الفحص في Arduino Serial Monitor:
     - `RFID:<uid>` ← ينظّف ويحوّل لأحرف كبيرة ← `onCardScanned(uid)`.
     - `HR:<bpm>` ← يحوّل لـ `int` ← `onHeartRate(bpm)`.
     - `STATUS:<msg>` (أو أي سطر آخر) ← `onStatus(...)`.
     - يعزل أخطاء كل مستمع بـ `try/catch (RuntimeException)` حتى لا يوقف مستمع واحد بقية المستمعين.
- **ليش `CopyOnWriteArrayList`؟** لأن القراءة (بث أحداث النبض والبطاقة) متكررة جداً بينما الإضافة/الحذف نادرة (عند التشغيل والإيقاف فقط)، فتمنحنا قراءة خالية من الأقفال وآمنة ضد `ConcurrentModificationException`.

---

## 7. طبقة الـ API والخادم ونقطة التشغيل (`com.clinic.api` و`Main.java`)

### 7.1 [ClinicApiServer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/api/ClinicApiServer.java) (605 أسطر)
- **إعداد Gson 2.11.0 (L56–L62):**
  ```java
  private static final Gson GSON = new GsonBuilder()
          .serializeNulls()
          .setObjectToNumberStrategy(ToNumberPolicy.LONG_OR_DOUBLE)
          .registerTypeAdapter(LocalDate.class, (JsonSerializer<LocalDate>) (src, t, c) -> new JsonPrimitive(src.toString()))
          .registerTypeAdapter(LocalDateTime.class, (JsonSerializer<LocalDateTime>) (src, t, c) -> new JsonPrimitive(src.toString()))
          .create();
  ```
  - **ليش Gson بهذا الإعداد المخصص وليس `new Gson()` الافتراضي ولا محلل JSON يدوي؟**
    1. **بدل محلل يدوي:** Gson مكتبة ناضجة وخفيفة (~298 KB) تعالج كل حواف UTF-8 والأرقام والتهريب بأمان وموثوقية عالية.
    2. **ليش محوّلات `LocalDate`/`LocalDateTime`؟** في Java 17+ يفشل `new Gson()` بـ `InaccessibleObjectException` عند محاولة الوصول لحقول `java.time` الخاصة بالانعكاس (Reflection)؛ المحولات تحوّلها مباشرة لصيغة ISO-8601.
    3. **ليش `ToNumberPolicy.LONG_OR_DOUBLE`؟** لأن Gson الافتراضي يحوّل كل رقم داخل `Map<String, Object>` إلى `Double` (فيصبح `patientId: 5` هو `5.0`)؛ هذه السياسة تحفظ الأعداد الصحيحة كـ `Long`.
    4. **ليش `serializeNulls()`؟** لتوحيد شكل كائنات JSON في الواجهة فتبقى المفاتيح الفارغة واضحة (`null`) بدلاً من اختفائها.
- **الجلسات والهاردوير والتشغيل (L63–L135):**
  - `SESSIONS` (`ConcurrentHashMap<String, User>`, L63): توكنات عشوائية 64 حرفاً (UUID×2) قابلة للإلغاء الفوري عند `/api/logout` أو إيقاف الخادم (بعكس JWT عديم الحالة الذي يبقى صالحاً حتى انتهاء مدته).
  - `DEVICE_SEQ` (`AtomicLong`, L69) + متغيرات `volatile` (L70–L75) + `DEVICE_LISTENER` (L76–L104): عند مسح بطاقة يتحقق السيرفر فوراً من `PATIENTS.findByRfid(uid)` ويرد على ESP32 بـ `CARD:OK` أو `CARD:DENY` (استجابة فورية للـ LED/Buzzer بأقل من 50ms حتى لو المتصفح مغلق!).
  - `start()` (L109–L127): يربط `HttpServer` على **`127.0.0.1` فقط** (Loopback — حماية من التنصت على الشبكة المحلية لأن HTTP بدون TLS) مع `FixedThreadPool(8)` بخيوط Daemon.
- **الملفات الثابتة (`handleStatic`, L137–L173):** قائمة بيضاء صارمة (Allowlist) لـ 4 مسارات `GET` فقط (`/`, `/index.html`, `/app.css`, `/app.js`) مع `Cache-Control: no-store` — مما يجعل ثغرة `Path Traversal (../)` مستحيلة بنيوياً.
- **معالجة الأخطاء المركزية (`handle`, L175–L197):** تترجم `ApiError` → حالته المحددة، `IllegalArgumentException` → `400`، `IllegalStateException`/`SQLException` → `409`، و`Exception` → `500` دون تسريب تفاصيل حساسة.

#### جدول جميع مسارات الـ REST API الفعلية (30 مساراً بالضبط)

| # | الطريقة والمسار | الصلاحية / الدور | الوظيفة والشروط | الأسطر |
| --- | --- | --- | --- | --- |
| 1 | `POST /api/login` | عام (بدون توكن) | يتحقق من المستخدم + `active` + `PasswordUtil.verify` ويصدر `access_token` + `userDto`. | L199–L209 |
| 2 | `POST /api/logout` | مسجّل دخول | يحذف التوكن من `SESSIONS` فوراً. | L211–L215 |
| 3 | `GET /api/dashboard` | مسجّل دخول | إحصائيات اليوم؛ ويضيف الأرقام المالية **فقط** لمن يملك `MANAGE_BILLING` أو `VIEW_REPORTS`. | L308–L322 |
| 4 | `GET /api/reports/summary?month=` | `MANAGE_BILLING` أو `VIEW_REPORTS` | يعيد إيرادات 7 أيام للمالية + إحصائيات الشهر المختار (`YYYY-MM`) وأسابيعه وأداء الأطباء للتقارير. | L324–L369 |
| 5 | `GET /api/users` | `MANAGE_USERS` | قائمة جميع المستخدمين (بدون `passwordHash` أو `salt`). | L474–L476 |
| 6 | `POST /api/users` | `MANAGE_USERS` | إنشاء مستخدم عبر `UserFactory.create(role)` + `applyPassword` + `applyDoctorFields` (يرفض أجرة سالبة). | L477–L484 |
| 7 | `PUT /api/users/{id}` | `MANAGE_USERS` | تعديل بيانات مستخدم وتحديث كلمة المرور اختيارياً وحقول الطبيب. | L496–L505 |
| 8 | `POST /api/users/{id}/toggle-active` | `MANAGE_USERS` | تفعيل/إيقاف حساب (يرفض إيقاف المدير لحسابه الحالي بـ `409`). | L492–L495 |
| 9 | `GET /api/patients?q=` | `MANAGE_PATIENTS` | البحث عن المرضى أو جلب الكل. | L371–L376 |
| 10 | `POST /api/patients` | `MANAGE_PATIENTS` | تسجيل مريض جديد (`fullName` مطلوب). | L377–L380 |
| 11 | `GET /api/patients/{id}` | `MANAGE_PATIENTS` أو `VIEW_OWN_APPOINTMENTS` أو `RFID_LOOKUP` | عرض بطاقة مريض واحد. | L388–L391 |
| 12 | `GET /api/patients/{id}/history` | نفس صلاحيات عرض المريض | يعيد المريض + مواعيده + قياسات نبضه، ويضيف الفواتير فقط لذوي صلاحية المالية/التقارير. | L392–L403 |
| 13 | `PUT /api/patients/{id}` | `MANAGE_PATIENTS` | تعديل ملف مريض (ويُستخدم أيضاً لربط بطاقة RFID بمريض حالي). | L405–L408 |
| 14 | `DELETE /api/patients/{id}` | `MANAGE_PATIENTS` | حذف ملف مريض (ومعه مواعيده وفواتيره وقياسات نبضه عبر `CASCADE`). | L409–L410 |
| 15 | `GET /api/appointments?date=` | `DOCTOR` (مواعيده فقط) أو `MANAGE_APPOINTMENTS` | مواعيد اليوم (`today` افتراضياً) أو تاريخ محدد (`LocalDate.parse`). | L413–L423 |
| 16 | `POST /api/appointments` | `MANAGE_APPOINTMENTS` | تسجيل وصول مباشر في الطابور (`WAITING`, `checkedInAt=now`, أولوية `NORMAL/URGENT/EMERGENCY`). | L424–L444 |
| 17 | `POST /api/appointments/{id}/cancel` | `MANAGE_APPOINTMENTS` | إلغاء موعد بشرط أن حالته `SCHEDULED` أو `WAITING` (وإلا `409`). | L451–L455 |
| 18 | `POST /api/appointments/{id}/complete` | `DOCTOR` (لموعده فقط) أو `ADMIN` | يتطلب `diagnosis` غير فارغ، يمنع إعادة إكمال `COMPLETED`/`CANCELLED` (`409`)، ويستدعي `BillingService`. | L456–L472 |
| 19 | `GET /api/queue/today` | `MANAGE_APPOINTMENTS` (الكل) أو `VIEW_OWN_APPOINTMENTS` (طابور الطبيب) | قائمة انتظار اليوم المرتبة حسب `IN_PROGRESS` والأولوية والأسبقية. | L234–L244 |
| 20 | `POST /api/queue/next` | `MANAGE_APPOINTMENTS` | يستدعي `APPOINTMENTS.callNext()` لتحويل الأعلى أولوية إلى `IN_PROGRESS`. | L245–L248 |
| 21 | `GET /api/doctors` | مسجّل دخول | قائمة الأطباء الفعّالين (`id, name, specialty, consultationFee`). | L249–L254 |
| 22 | `GET /api/invoices?status=` | `MANAGE_BILLING` | كل الفواتير أو `status=unpaid` فقط. | L507–L513 |
| 23 | `POST /api/invoices` | `MANAGE_BILLING` | إنشاء فاتورة يدوية بمبلغ `BigDecimal > 0` (`400` إن كان `<= 0`). | L514–L521 |
| 24 | `POST /api/invoices/{id}/paid` | `MANAGE_BILLING` | تسجيل دفع الفاتورة (`PAID` + `paid_at=now()`). | L256–L260 |
| 25 | `GET /api/rfid/{uid}` | `RFID_LOOKUP` | البحث عن المريض برمز بطاقته (`404` إن لم توجد). | L261–L265 |
| 26 | `GET /api/device/ports` | `RFID_LOOKUP` | قائمة منافذ COM المتاحة وحالة الاتصال الحالية. | L266–L274 |
| 27 | `POST /api/device/connect` | `RFID_LOOKUP` | فتح الاتصال بالمنفذ المحدد أو الافتراضي من `AppConfig` (`409` عند الفشل). | L275–L289 |
| 28 | `POST /api/device/disconnect` | `RFID_LOOKUP` | قطع الاتصال التسلسلي مع ESP32. | L290–L295 |
| 29 | `GET /api/device/state` | `RFID_LOOKUP` | حالة الجهاز + `lastRfid`/`rfidSeq` + `lastHeartRate`/`heartRateSeq`. | L296–L303 |
| 30 | `POST /api/vitals` | `MEASURE_HEART_RATE` | حفظ قراءة نبض قلب مع تحقق نطاق منطقي `20 <= hr <= 250` (`400` خارجه). | L525–L537 |

- **الدوال المساعدة (L539–L604):** محوّلات DTO الآمنة (`userDto`, `patientDto`, `appointmentDto`, `invoiceDto`, `vitalDto` — تمنع بنيوياً تسريب `passwordHash` أو `salt`)، وأدوات التحقق (`patientFrom`, `validatePatient`, `str`, `nonBlank`, `optionalStr`, `integer`, `intPart`, `applyPassword`, `applyDoctorFields`), وقراءة الطلب (`body`, `optionalBody`, `parseJsonObject`, `query`, `dateQuery`), وأدوات الصلاحية والإرسال (`require`, `requireAny`, `send`, `sendText`, `map`, `ApiError`).

### 7.2 [Main.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/Main.java) (74 سطراً)
- يسجّل **Shutdown Hook** (`"application-cleanup"`, L19–L22) لإيقاف `ClinicApiServer` وإغلاق `DatabaseConnection`.
- يدعم 3 أوضاع تشغيل: `--check` (L25–L35: فحص القاعدة والخروج)، `--api` (L40: خادم بلا نافذة متصفح للاختبارات)، والوضع الافتراضي `--ui` (يفتح Edge/Chrome بوضع `--app=url` عبر `ProcessBuilder` في `openAppWindow` L51–L73، ثم `Desktop.browse` كاحتياط، ثم يثبّت الخيط الرئيسي بـ `new CountDownLatch(1).await()` في L44).

---

## 8. الواجهة الأمامية الكاملة (`src/main/resources/web/` — 3 ملفات، 1,609 سطراً)

### 8.1 هيكل الصفحة [index.html](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/index.html) (472 سطراً)
- HTML5 عربية كاملة (`<html lang="ar" dir="rtl">`, L2)، ترميز UTF-8، viewport متجاوب، و**30 أيقونة SVG مدمجة** (`stroke="currentColor"`) بدون أي CDN خارجي.
- **شاشة الدخول `#login-view` (L11–L33)** + **الغلاف `#app-view` (L35–L456):**
  - الشريط الجانبي `.sidebar` (L36–L88): شعار «عيادتي»، 8 أزرار `data-page`، وبطاقة المستخدم وزر الخروج.
  - الشريط العلوي `.topline` (L91–L100): مسار `#crumb`، شارة الاتصال، وزر التحديث `#refresh-btn` بأيقونة التحديث الدائرية.
  - **اللوحات الثمانية (`.panel`):**
    1. `#dashboard` (L102–L155): 4 بطاقات إحصائيات، جدول الطابور، بطاقة حالة RFID، و5 أزرار وصول سريع.
    2. `#reception` (L158–L227): صندوق `.scanbox`، بحث، اختيار مريض وطبيب وأولوية، بطاقات المريض والزيارة، وجدول طابور اليوم + زر «استدعاء التالي».
    3. `#doctor` (L229–L266): طابور اليوم + بطاقة المعاينة (`#doc-diagnosis`, `#doc-rx-notes`, `#doc-complete-btn`).
    4. `#finance` (L268–L323): 3 بطاقات مالية، مخطط الإيرادات الأسبوعية `#fin-weekly-chart`، مخطط الدائرة الحلقية `#fin-pie` مع المركز `#fin-pie-total` (`إجمالي الفواتير`)، وجدول سجل الفواتير بـ 7 أعمدة مع فلتر `#fin-filter-select`.
    5. `#patients` (L325–L343): شريط البحث وجدول المرضى بأزرار (عرض / تعديل / حذف).
    6. `#rfid` (L345–L387): حالة القارئ، منافذ COM، اتصال/قطع، بحث يدوي، نبض القلب `MAX30102` + زر الحفظ، ونتيجة القراءة مع زر «فتح الملف الكامل» المخفي حتى تُمسح بطاقة صالحة.
    7. `#reports` (L389–L431): حقل اختيار الشهر `<input type="month" id="rep-month-input">` + أزرار تحديث/تصدير CSV/طباعة (`.no-print`)، ترويسة الطباعة `.print-head`، 4 بطاقات شهرية، مخطط وجدول أسابيع الشهر، وجدول أداء الأطباء خلال الشهر.
    8. `#settings` (L433–L452): بيانات الجلسة الحالية في 3 بطاقات متناسقة (`.details-3`) + بطاقة «إدارة المستخدمين» للمدير فقط.
  - النافذة المنبثقة الموحّدة `#modal-backdrop` (L458–L466) والإشعار `#toast` (L468).

### 8.2 التصميم والتنسيق [app.css](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.css) (217 سطراً)
- **المتغيرات اللونية (`:root`, L1–L5):** 11 متغيراً لهوية «عيادتي» (`--navy`, `--teal`, `--paper`, `--green`, `--amber`, `--red`, `--shadow`...).
- **التخطيط المزدوج RTL/LTR (L25–L47):** `.app` يثبّت الشبكة `235px 1fr` مع `direction: rtl` داخل `.sidebar` و`.main`، وتُعرض الأرقام بـ `direction: ltr; text-align: right` لضمان قراءة سليمة للأرقام العربية.
- **مخططات بـ CSS نقي (L140–L161):**
  - `.chart`/`.bar`: أعمدة Flexbox تتمدد بانتقال ناعم `transition: height .25s ease` وتلوين متناوب `:nth-child(2n)`.
  - `.pie` (`148px`) + `.pie-center` (`96px`) + `.legend-item`: دائرة حلقية (Donut Chart) بـ `conic-gradient` تعرض إجمالي الفواتير في المنتصف.
- **التجاوب (`@media`, L178–L203):** كسرتان عند `1000px` و`700px` (قائمة علوية مثبتة أفقية على الموبايل).
- **ورقة الطباعة الرسمية (`@media print`, L205–L217):** `@page { size: A4; margin: 14mm; }`، `print-color-adjust: exact` للحفاظ على ألوان المخططات والشارات، إخفاء القوائم والأزرار، إظهار `.print-head`، ومنع انقسام البطاقات بـ `break-inside: avoid`.

> [!TIP]
> **ليش CSS نقي (`conic-gradient` + `@media print`) بدل Chart.js ومكتبات PDF في Java (iText/JasperReports)؟**
> 1. **مقابل Chart.js:** وفّرنا ~200 KB من JS وأنتجنا رسوماً حادة لا تتشوّه عند الطباعة أو التكبير بـ 25 سطراً فقط.
> 2. **مقابل iText / PDFBox:** مكتبات PDF في Java تعاني بشدة مع تشكيل وربط الحروف العربية RTL وتحتاج خطوطاً ومكتبات إضافية؛ بينما `window.print()` مع `@media print` يستفيد من محرك Edge/Chrome لإخراج طباعة عربية مثالية و«حفظ كـ PDF» بـ 13 سطر CSS وصفر JARs!

### 8.3 المنطق التفاعلي للواجهة [app.js](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.js) (920 سطراً)
مغلّف بالكامل في **IIFE** (`(() => { ... })();`, L1–L920)؛ ويحتوي `state` بـ **17 خاصية** (L25–L30) بدون أي متغيرات عامة.

- **البنية التحتية والأمان (L32–L170):**
  - `esc(v)` (L35–L36): **حماية XSS** بتحويل `& < > " '` قبل أي إدراج في `innerHTML`.
  - `fmtNum` (`Intl.NumberFormat('ar-EG')`, L37–L38), `fmtGender`, `fmtTime`, `fmtDate`, `toast` (L53–L60).
  - `api(method, path, body, { silent })` (L62–L80): يرفق `Authorization: Bearer`، يعالج `401` بالخروج التلقائي `signOut`, ويعرض أخطاء الخادم.
  - `PAGE_LOADERS` + `applyRoleVisibility()` (`new Set(allowedPages())`, L100–L108) + `showPage()` (L110–L117) + تفويض الأحداث (Event Delegation بـ `.closest()` في 9 مواضع).
- **الاستطلاع الحي للـ ESP32 (L173–L240):**
  - `pollDeviceState()` (L183–L202): يستعلم كل `1200ms`، يتوقف عند إخفاء التبويب (`document.hidden`) أو أثناء طلب جارٍ (`state.polling`)، ويقارن `rfidSeq`/`heartRateSeq` (العدّاد التسلسلي `AtomicLong` من السيرفر).
  - **ليش `AtomicLong` Polling بدل WebSockets أو مقارنة قيمة البطاقة؟** لأن `HttpServer` المدمج لا يدعم WebSockets، كما أن مقارنة العداد التسلسلي تضمن اكتشاف مسح **نفس البطاقة مرتين متتاليتين** دون ضياع أي حدث!
  - `onLiveCardScanned(uid)` (L225–L240): توجيه ذكي حسب السياق — إذا كانت نافذة مريض مفتوحة يعبّئ `#pf-rfid` فوراً، وإذا كان المستخدم في الاستقبال يبحث عن المريض لتحضير الزيارة، وإلا يفتح نتيجة RFID مع إشعار.
- **الشاشات الثمانية والنوافذ المنبثقة (L243–L920):**
  1. `loadDashboard` (L243–L269): `Promise.all` للداشبورد والطابور وتكييف البطاقة الرابعة حسب الصلاحية.
  2. الاستقبال (L272–L389): `loadReception` (`Promise.all` لـ 3 مسارات)، `receptionLookup` (بحث متدرج: RFID ← رقم ملف `/^\d+$/` ← بحث نصي)، تسجيل الوصول، استدعاء التالي، والإلغاء.
  3. الطبيب (L395–L463): دمج الطابور ومواعيد اليوم بـ `Set` دون تكرار، **قفل الحقول وزر الحفظ للمواعيد المكتملة (`COMPLETED`)** (L425–L428)، وإكمال المعاينة وإصدار الفاتورة تلقائياً.
  4. المالية (L466–L554): `renderBarChart`، `renderFinancePie` (دائرة المدفوعة مقابل غير المدفوعة بـ `conic-gradient`)، تسجيل الدفع، ونافذة إنشاء فاتورة جديدة.
  5. المرضى (L557–L675): بحث، `openPatientModal` (مع تحويل مباشر اختياري لطبيب)، `openPatientProfileModal` (السجل الطبي والمالي الكامل)، و**نافذة تأكيد `window.confirm` قبل الحذف النهائي** (L673).
  6. قارئ RFID (L678–L763): منافذ COM، اتصال/قطع، نتيجة القراءة، `openLinkRfidModal` (يربط بطاقة بمريض حالي بـ `{ ...p, rfidUid: uid }`)، وحفظ نبض القلب (`POST /api/vitals`).
  7. **التقارير الشهرية (L766–L851):** `currentMonthStr`, `fmtMonthLabel`, `loadReports` (`?month=YYYY-MM`), الطباعة عبر `window.print()`, وتصدير Excel في **`exportReportCsv()` (L818–L846)** الذي يسبق المحتوى بـ **`\uFEFF` (UTF-8 BOM)** واقتباس RFC 4180 و`\r\n` حتى يفتح Excel العربي الملف بدون تشويه للحروف وبلا حاجة لمكتبة Apache POI (~15 MB)!
  8. الإعدادات والمستخدمون (L853–L920): عرض الجلسة وإدارة المستخدمين للمدير، مع **إظهار حقلي التخصص والأجرة للطبيب فقط** (`syncDocFields`, L889–L891) وتبديل التفعيل/الإيقاف.

---

## 9. خريطة مبادئ الـ OOP وأنماط التصميم + رحلة عملية متكاملة

### 9.1 جدول جاهز للمناقشة: أين ولماذا طُبّق كل مبدأ OOP / Design Pattern؟

| المبدأ / النمط | أين طُبّق في المشروع؟ | لماذا استُخدم (الفائدة الفعلية)؟ |
| --- | --- | --- |
| **Encapsulation (التغليف)** | كل كلاسات `com.clinic.model` + IIFE في `app.js`. | حماية البيانات بـ `private` وتنظيف المدخلات في الـ Setters (`setRfidUid`, `setConsultationFee`, `setPriority`, `setAmount`). |
| **Abstraction (التجريد)** | `abstract class User`, `interface GenericDao<T>`, `abstract class BaseDao<T>`, `interface DeviceListener`. | فصل العقد عن التنفيذ؛ عزل JDBC والهاردوير عن باقي الطبقات. |
| **Inheritance (الوراثة)** | `Admin`, `Doctor`, `Receptionist` ← `User`؛ والـ 5 DAOs ← `BaseDao<T>`. | منع التكرار (DRY) وتخصيص خصائص `Doctor` (`specialty`, `consultationFee`). |
| **Polymorphism (تعدد الأشكال)** | `User.hasPermission()`, `UserFactory.create()`, `BaseDao.queryList()` → `map(rs)`, و`Doctor.toString()`. | معالجة كل المستخدمين كـ `User` واحد مع سلوك وصلاحيات مختلفة وقت التشغيل. |
| **Generics (التعميم)** | `GenericDao<T>` و`BaseDao<T>`. | كتابة كود JDBC مرة واحدة بسلامة أنواع كاملة وقت الترجمة. |
| **Factory Pattern** | `UserFactory.create(Role)` بـ Exhaustive Switch Expression. | مركزية إنشاء الكائنات الفرعية وإجبار المترجم على تغطية كل دور جديد. |
| **Singleton Pattern** | `AppConfig` (Eager), `DatabaseConnection` (Lazy `synchronized`), `Esp32SerialManager` (Eager). | نسخة وحيدة مشتركة للإعدادات والاتصالات ومنفذ COM لمنع تضارب الموارد. |
| **Template Method Pattern** | `BaseDao.queryOne()` / `queryList()` + `abstract map(ResultSet)`. | توحيد فتح/ربط/إغلاق JDBC في الأب وترك تحويل الصف لكل DAO ابن. |
| **Observer Pattern** | `DeviceListener` + `Esp32SerialManager` + `ClinicApiServer.DEVICE_LISTENER`. | فك الارتباط الكامل بين السيريال وطبقة HTTP مع عزل أخطاء المستمعين. |
| **Composition (التركيب)** | `BillingService` يحتوي `InvoiceDao` و`UserDao`؛ `Appointment` ← `AppointmentStatus`. | بناء خدمات مركبة دون وراثة مصطنعة. |
| **Method Overloading** | `AppConfig.getJdbcUrl()` و`getJdbcUrl(String databaseName)`. | واجهة مرنة للاتصال بقاعدة `postgres` الإدارية أو قاعدة العيادة. |
| **Pattern Matching (`instanceof`)** | `UserDao`, `BillingService`, `BaseDao.bind`, `ClinicApiServer` (`userDto`, `integer`, `applyDoctorFields`). | فحص النوع والتحويل الآمن بسطر واحد واضح (Java 16+). |
| **Concurrency & Thread-Safety** | `ThreadLocal` + `ConcurrentHashMap` + `AtomicLong` + `volatile` + `FixedThreadPool(8)` + `CopyOnWriteArrayList` + `FOR UPDATE SKIP LOCKED`. | سلامة التزامن بين 8 خيوط HTTP وخيط ESP32 ومنع تضارب استدعاء الطابور. |

### 9.2 مخطط التسلسل الكامل: من مسح بطاقة RFID حتى التقرير الشهري المطبوع

```mermaid
sequenceDiagram
    participant ESP as ESP32 (RFID + HR)
    participant SER as Esp32SerialManager
    participant API as ClinicApiServer
    participant UI as Web UI (app.js)
    participant ADAO as AppointmentDao
    participant BSVC as BillingService
    participant IDAO as InvoiceDao
    participant DB as PostgreSQL

    ESP->>SER: "RFID:A1B2C3D4"
    SER->>API: onCardScanned("A1B2C3D4") [Observer]
    API->>DB: SELECT * FROM patients WHERE UPPER(rfid_uid)=UPPER(?)
    API->>SER: sendLine("CARD:OK")
    SER->>ESP: "CARD:OK\n" (LED/Buzzer)
    UI->>API: GET /api/device/state (poll 1.2s)
    API-->>UI: { lastRfid: "A1B2C3D4", rfidSeq: 1 }
    UI->>API: POST /api/appointments { priority: "URGENT" }
    API->>ADAO: insert(Appointment: WAITING)
    ADAO->>DB: INSERT INTO appointments
    UI->>API: POST /api/queue/next
    API->>ADAO: callNext() [FOR UPDATE SKIP LOCKED]
    ADAO->>DB: UPDATE appointments SET status='IN_PROGRESS'
    UI->>API: POST /api/appointments/{id}/complete { diagnosis, treatmentNotes }
    API->>ADAO: update(status='COMPLETED')
    API->>BSVC: createConsultationInvoice(appt, doctor)
    BSVC->>IDAO: insert(Invoice: UNPAID, "استشارة — ...")
    UI->>API: POST /api/invoices/{id}/paid
    API->>IDAO: markPaid(id) [PAID + paid_at=now()]
    UI->>API: GET /api/reports/summary?month=2026-12
    API->>ADAO: countByMonth / countByDayRange / doctorStats [start, end)
    API->>IDAO: sumByStatusInRange / sumPaidByDayRange [start, end)
    API-->>UI: Monthly JSON -> Charts + A4 Print + UTF-8 BOM CSV
```

---

## 10. بنك القرارات الهندسية (ليش اختارينا هذا؟) — ملخص جاهز للمناقشة

| القرار التقني | ماذا اخترنا؟ | البديل الشائع | لماذا خيارنا أفضل هنا؟ | المقايضة الصريحة (Trade-off) |
| --- | --- | --- | --- | --- |
| **البنية العامة** | Java 17 + `HttpServer` مدمج + Vanilla SPA | Spring Boot + React / JavaFX | 3 JARs فقط، إقلاع <1 ثانية، صفر إنترنت، وRTL عربي متفوق | توجيه HTTP وتحديث DOM يدوي |
| **البناء** | `build.bat` / `run.bat` + `--release 17` | Maven / Gradle | يعمل Offline على أي مختبر مع تخطي Java 8 تلقائياً | تحديث JARs يدوياً |
| **قاعدة البيانات** | PostgreSQL + RLS + `CHECK` | SQLite / MySQL | دعم `FOR UPDATE SKIP LOCKED`، `FILTER`، `ILIKE`، وRLS | يتطلب خادم PostgreSQL محلي |
| **الدقة المالية** | `NUMERIC(10,2)` + `BigDecimal` | `DOUBLE` / `float` | يمنع أخطاء التقريب الثنائية في المجاميع المالية | كود مقارنة أطول قليلاً (`compareTo`) |
| **سياسة الحذف** | `CASCADE` للمريض؛ `active=FALSE` للموظف | `CASCADE` للجميع | حذف مريض لا يترك يتامى، ومنع حذف طبيب يحمي تاريخ المرضى | حذف مريض يغيّر مجاميع تاريخية |
| **إدارة الاتصالات** | `ThreadLocal<Connection>` + فحص كل `15s` | اتصال واحد أو HikariCP | آمن مع 8 خيوط بلا تعارض معاملات وبلا JAR إضافي | مرتبط بعدد الخيوط الثابت (8+1) |
| **الـ DAO** | `GenericDao<T>` + `BaseDao<T>` (JDBC) | Hibernate / JPA | تحكم كامل بـ SQL المتقدم وبلا تعقيد أو N+1 خفي | أخطاء SQL تُكتشف وقت التشغيل |
| **طابور الانتظار** | `FOR UPDATE SKIP LOCKED` داخل Transaction | `SELECT` ثم `UPDATE` | يمنع استدعاء نفس المريض مرتين بدون حجب الموظف الآخر | صياغة خاصة بـ PostgreSQL 9.5+ |
| **نطاق التقارير الشهرية** | نصف مفتوح `[start, end)` (`>= AND <`) | `BETWEEN` / `EXTRACT` | يشمل الميكروثانية والسنوات الكبيسة ويدعم الفهارس | يتطلب تمرير حدّين (`mStart`, `mEnd`) |
| **تحليل JSON** | `Gson 2.11.0` + `LONG_OR_DOUBLE` + محوّلات `java.time` | محلل يدوي / `new Gson()` | يتفادى `InaccessibleObjectException` في Java 17 وتحويل الأرقام لـ `Double` | `Map` غير مكتوب الأنواع للطلبات |
| **تشفير كلمات المرور** | `PBKDF2WithHmacSHA256` (310k) + `MessageDigest.isEqual` | `SHA-256` / `Argon2` | معيار OWASP، مدمج في JDK، ومحصّن ضد Timing Attacks | ليس Memory-Hard مثل Argon2 |
| **الجلسات والشبكة** | `127.0.0.1` + `ConcurrentHashMap` Bearer | `0.0.0.0` / JWT | منع التنصت على الشبكة وإلغاء فوري للجلسة عند الخروج | محلي فقط وتُمسح الجلسات عند إعادة التشغيل |
| **تواصل ESP32** | `Observer` + `AtomicLong` Polling (`1.2s`) + `CARD:OK/DENY` | WebSockets / SSE | لا يستنزف الـ Thread Pool، يلتقط تكرار نفس البطاقة، ورد فوري للـ LED | تأخير واجهة أقصاه `1.2` ثانية |
| **المخططات والطباعة وExcel** | CSS `conic-gradient` + `@media print` A4 + CSV بـ `\uFEFF` | Chart.js + iText + Apache POI | صفر مكتبات خارجية، تشكيل عربي مثالي بالطباعة، وفتح عربي سليم في Excel | بدون تلميحات تفاعلية أو معادلات `.xlsx` |
| **تبسيط الفواتير والتقارير** | حذف `InvoiceType`؛ مالية يومية/أسبوعية + تقارير شهرية | خلطهما / إبقاء نوع واحد | صفر تكرار، دائرة مالية مفيدة (مدفوع/غير مدفوع)، وتقرير شهري حقيقي | لا يوجد تصنيف فواتير متعدد حالياً |
