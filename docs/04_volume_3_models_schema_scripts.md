# السلسلة التفصيلية سطراً بسطر (النسخة النهائية المحدّثة) — المجلد 3: النماذج الـ 13، قاعدة البيانات، وملفات التشغيل

> [!NOTE]
> هذا هو **المجلد 3 من 4** بالترتيب **التنازلي (Top-Down)**، يغطي **الملفات 17–35 من أصل 38**: جميع الملفات الـ **13** في `com.clinic.model` (بعد حذف `InvoiceType.java` نهائياً وتبسيط `Invoice.java` إلى 97 سطراً)، مخطط قاعدة البيانات `schema.sql` (69 سطراً شاملاً ترحيل حذف `type` وتفعيل `ROW LEVEL SECURITY`)، سكربتات البناء والتشغيل والإعدادات، ومكتبات `lib/` الثلاث.

---

## القسم أ: طبقة النماذج (`com.clinic.model` — 13 ملفاً، 648 سطراً)

### الملف 17: [UserFactory.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/UserFactory.java) (20 سطراً)
- `L6–L8`: `public final class UserFactory` بمُنشئ `private` (Factory Utility لا يُورث ولا يُنشأ منه كائن).
- `L10–L19` (`create(Role role)`):
  - `L11–L13`: فحص دفاعي `if (role == null) throw new IllegalArgumentException("Role cannot be null")`.
  - `L14–L18`: **Switch Expression** (Java 14+، بصياغة `case X -> ...` دون الحاجة لـ `break` — والميزة الذهبية مع `enum` أن المترجم يفرض تغطية كل القيم!).
  - **شمعنى Factory Pattern؟** تعزل قرار الإنشاء (`new Admin()` / `new Receptionist()` / `new Doctor()`) في مكان واحد؛ لو أضفنا مستقبلاً دوراً رابعاً نعدّل هنا فقط فيستفيد كل من `UserDao` و`ClinicApiServer` تلقائياً.

### الملف 18: [User.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/User.java) (87 سطراً)
- **المكتبات (`L3–L4`)**: `LocalDateTime` و`Set` (**ليش `Set<Permission>` ومو `List`؟** لأن الصلاحيات مجموعة فريدة بلا تكرار والبحث `contains()` زمنه `O(1)` في `EnumSet`!).
- **الحقول (`L11–L17`)**: 7 حقول `private` (`id`, `username`, `passwordHash`, `salt`, `fullName`, `active = true`, `createdAt`) — **Encapsulation**.
- **الدوال المجردة والتعددية (`L19–L25`)**: `abstract getRole()` (`L19`)، `abstract getPermissions()` (`L21`)، و`hasPermission(Permission p)` (`L23–L25`: تعيد `getPermissions().contains(p)` — تطبيق مباشر للـ **Polymorphism**!).
- `L27–L81`: Getters وSetters (لاحظ `isActive()` في `L67` للـ `boolean` وفق معيار JavaBeans).
- `L83–L86`: `@Override toString()` يعيد `fullName + " (" + getRole() + ")"` أو `username`.

### الملف 19: [Admin.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Admin.java) (18 سطراً)
- `L3–L4`: `EnumSet` و`Set`.
- **شمعنى `EnumSet.allOf(Permission.class)` (`L7`) ومو `HashSet`؟** `EnumSet` يخزّن القيم كـ **Bit Vector** داخل رقم `long` واحد (أسرع وأخف `Set` في Java)، ومع `allOf` يأخذ المدير تلقائياً كل صلاحية جديدة تُضاف للنظام.
- `L9–L17`: يعيد `Role.ADMIN` و`PERMISSIONS`.

### الملف 20: [Doctor.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Doctor.java) (48 سطراً)
- `L3–L5`: `BigDecimal`, `EnumSet`, `Set`.
- `L8–L12`: `EnumSet.of(VIEW_OWN_APPOINTMENTS, RFID_LOOKUP, MEASURE_HEART_RATE)` — 3 صلاحيات فقط.
- `L14–L15`: حقول خاصة بالطبيب فقط: `specialty` و`consultationFee = BigDecimal.ZERO`. **ليش حطيناها في `Doctor` ومو في `User`؟** لأن المدير وموظف الاستقبال ليس لهما تخصص طبي أو أجرة كشفية؛ التخصيص في الابن يحفظ نظافة الكلاس الأب.
- `L39–L41` (`setConsultationFee`): يحمي من `null` بتحويله إلى `BigDecimal.ZERO`.
- `L43–L47` (`@Override toString`): يلحق `" - " + specialty` إن كان التخصص غير فارغ.

### الملف 21: [Receptionist.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Receptionist.java) (24 سطراً)
- `L7–L13`: `EnumSet.of(MANAGE_PATIENTS, MANAGE_APPOINTMENTS, MANAGE_BILLING, RFID_LOOKUP, MEASURE_HEART_RATE)` — 5 من أصل 8 صلاحيات (لا يملك `MANAGE_USERS` ولا `VIEW_OWN_APPOINTMENTS` ولا `VIEW_REPORTS`).
- `L15–L23`: يعيد `Role.RECEPTIONIST` و`PERMISSIONS`.

### الملف 22: [Patient.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Patient.java) (119 سطراً)
- `L3–L5`: `LocalDate`, `LocalDateTime`, `Period`.
- `L8–L18`: 11 حقلاً `private` (`id`, `fullName`, `nationalId`, `gender`, `birthDate`, `phone`, `address`, `bloodType`, `rfidUid`, `notes`, `createdAt`).
- **`L60–L65` (`getAge()`)**:
  ```java
  public Integer getAge() {
      if (birthDate == null) return null;
      return Period.between(birthDate, LocalDate.now()).getYears();
  }
  ```
  - **شمعنى حسبنا العمر ديناميكياً وما خزّنا عمود `age`؟** لأن العمر يتغير كل سنة؛ حسابه من `birthDate` عبر `Period.between` يبقى دقيقاً للأبد!
- **`L95–L97` (`setRfidUid`)**: تطبيع تلقائي (`trim().toUpperCase()` أو `null` للفارغ) لتفادي تعارض قيد `UNIQUE`.
- **`L115–L118` (`toString`)**: `fullName + (nationalId != null && !nationalId.isBlank() ? " [" + nationalId + "]" : "")`.

### الملف 23: [Appointment.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Appointment.java) (132 سطراً)
- `L3`: `LocalDateTime`.
- `L6–L19`: 14 حقلاً `private` (`id`, `patientId`, `patientName`, `doctorId`, `doctorName`, `appointmentTime`, `status = SCHEDULED`, `priority = "NORMAL"`, `checkedInAt`, `reason`, `diagnosis`, `treatmentNotes`, `createdBy (Integer)`, `createdAt`).
- `L81–L83` (`setPriority`): يطبّع القيمة إلى `"NORMAL"` عند الفراغ وإلا `trim().toUpperCase()`.

### الملف 24: [Invoice.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Invoice.java) (97 سطراً)
- `L3–L4`: `BigDecimal`, `LocalDateTime`.
- `L7–L16`: **10 حقول `private`** (`id`, `patientId`, `patientName`, `referenceId (Integer)`, `amount = BigDecimal.ZERO`, `status = InvoiceStatus.UNPAID`, `description`, `createdBy (Integer)`, `createdAt`, `paidAt`) — **بعد إزالة حقل `type` و`InvoiceType` بالكامل!**
- `L54–L56` (`setAmount`): يحمي `amount` من `null` بتحويله إلى `BigDecimal.ZERO`.

### الملف 25: [VitalSign.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/VitalSign.java) (69 سطراً)
- `L6–L12`: 7 حقول `private` (`id (int)`, `patientId (Integer)`, `patientName`, `heartRate (int)`, `measuredBy (Integer)`, `measuredByName`, `measuredAt`).
- **شمعنى `Integer` لـ `patientId` و`measuredBy` و`int` لـ `id` و`heartRate`؟** لأن `id` و`heartRate` إجباريان (`NOT NULL`)، أما `patientId` و`measuredBy` فيقبلان `NULL` في قاعدة البيانات (و`int` البدائي لا يقبل `null`).

### الملفات 26–29: التعدادات الأربعة (`Enums` — بعد حذف `InvoiceType`)
- **ليش `enum` ومو `String` أو أرقام `1, 2, 3`؟** لأن `enum` يفحص الأخطاء **وقت الترجمة (Compile-Time)** ويمنع الأخطاء الإملائية ويجعل الكود واضح القراءة:
  - [Role.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Role.java) (`L3–L7`): `ADMIN`, `RECEPTIONIST`, `DOCTOR`.
  - [Permission.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Permission.java) (`L3–L12`): 8 صلاحيات (`MANAGE_USERS`, `MANAGE_PATIENTS`, `MANAGE_APPOINTMENTS`, `VIEW_OWN_APPOINTMENTS`, `MANAGE_BILLING`, `VIEW_REPORTS`, `RFID_LOOKUP`, `MEASURE_HEART_RATE`).
  - [AppointmentStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/AppointmentStatus.java) (`L3–L9`): `SCHEDULED`, `WAITING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.
  - [InvoiceStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/InvoiceStatus.java) (`L3–L6`): `UNPAID`, `PAID`.

---

## القسم ب: الملف 30 — قاعدة البيانات [schema.sql](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/schema.sql) (69 سطراً)

- **`L1–L12` (`users` — 10 أعمدة)**: `id SERIAL PK`, `username UNIQUE NOT NULL`, `password_hash VARCHAR(128)` (يكفي لـ `pbkdf2$310000$<64 hex>` بطول 78 محرفاً), `salt VARCHAR(64)`, `full_name`, `role CHECK ('ADMIN','RECEPTIONIST','DOCTOR')`, `specialty`, `consultation_fee NUMERIC(10, 2) DEFAULT 0`, `active BOOLEAN DEFAULT TRUE`, `created_at DEFAULT now()`.
- **`L14–L26` (`patients` — 11 عموداً)**: `national_id UNIQUE` و`rfid_uid VARCHAR(32) UNIQUE` (لا يمكن ربط بطاقة واحدة بمريضين)، `birth_date DATE`.
- **`L28–L41` (`appointments` — 12 عموداً)**:
  - `L30`: `patient_id ... REFERENCES patients(id) ON DELETE CASCADE` (حذف المريض ينظّف مواعيده دون ترك صفوف يتيمة).
  - `L31, L39`: `doctor_id` و`created_by` مرتبطان بـ `users(id)` **بدون `CASCADE`** لحماية التاريخ الطبي للمرضى (لذلك نوقف حساب الموظف بـ `active = FALSE` بدل حذفه!).
  - `L33, L35`: قيود `CHECK` على الحالات الـ 5 والأولويات الـ 3 (`NORMAL`, `URGENT`, `EMERGENCY`).
- **`L43–L53` (`invoices` — 9 أعمدة) + جملة الترحيل (`L55`)**:
  - `patient_id ... ON DELETE CASCADE`, `reference_id INT`, `amount NUMERIC(10, 2) NOT NULL`, `status CHECK ('UNPAID','PAID')`, `description TEXT`, `created_by`, `created_at`, `paid_at`.
  - **`L55`: `ALTER TABLE invoices DROP COLUMN IF EXISTS type;`** — جملة ترحيل آمنة متكررة التشغيل (Idempotent) تُزيل عمود `type` القديم تلقائياً من قواعد البيانات الموجودة مسبقاً.
- **`L57–L63` (`vital_signs` — 5 أعمدة)**: `patient_id REFERENCES patients(id) ON DELETE CASCADE` (يقبل `NULL`), `heart_rate INT NOT NULL`, `measured_by`, `measured_at DEFAULT now()`.
- **`L65–L69` (تفعيل أمان مستوى الصف — `ROW LEVEL SECURITY`)**:
  - `ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;` على الجداول الخمسة جميعاً (`users`, `patients`, `appointments`, `invoices`, `vital_signs`) كطبقة دفاع إضافية تمنع الوصول غير المصرح به عبر واجهات Postgres المُدارة بينما يعمل مالك الجداول (`postgres`) طبيعياً.

---

## القسم ج: الملفات 31–35 — التشغيل، البناء، الإعدادات، ومكتبات `lib/`

- **الملف 31 — [run.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/run.bat) (`L1–L38`)**:
  - `L1–L3`: `@echo off`, `setlocal enabledelayedexpansion`, `cd /d "%~dp0"`.
  - `L5–L6`: `call build.bat` ثم فحص `errorlevel 1`.
  - `L8–L30`: البحث المتدرج عن JDK 17+: `JAVA_HOME` ← مسح `C:\Program Files\Java\jdk*` مع **استثناء `jdk1.8`** (`L17–L18`) ← `PATH`.
  - `L33–L38`: تشغيل `com.clinic.Main %*` بعلم `--enable-native-access=ALL-UNNAMED` (مطلوب في JDK 24+ لـ `jSerialComm.dll`)، مع `if "%~1"=="" pause` (`L36`) للتوقف عند الخطأ التفاعلي فقط.
- **الملف 32 — [build.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/build.bat) (`L1–L35`)**:
  - `L4–L16`: يبحث عن `javac.exe` في `JAVA_HOME` ثم `PATH`.
  - `L18–L24`: يمسح `out` ويعيد بناءه نظيفاً (يمنع بقاء `.class` قديم لكلاس محذوف مثل `InvoiceType`!)، ويجمع `*.java` في `sources.txt` مع استبدال `\` بـ `/` (`!SRC_LINE:\=/!` لأن `@argfile` يعامل `\` كحرف تهريب).
  - `L26–L35`: يترجم بـ `--release 17 -encoding UTF-8 -cp "lib/*" -d out @sources.txt`، يحذف `sources.txt`، وينسخ `src\main\resources\*` إلى `out\`.
- **الملف 33 — [config.properties](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/config.properties) (`L1–L7`)**: 5 مفاتيح لقاعدة البيانات (`L1–L5`) ومفتاحان للـ ESP32 (`L6–L7`) لتعديل الإعدادات دون إعادة ترجمة Java.
- **الملف 34 — [.vscode/settings.json](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/.vscode/settings.json) (`L1–L12`)**: مسارات `src/main/java` و`src/main/resources` (`L2–L5`)، الإخراج `out` (`L6`)، المكتبات `lib/**/*.jar` (`L7–L9`)، `jdk-27` (`L10`)، و`utf8` (`L11`).
- **الملف 35 — [README.md](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/README.md) (`L1–L24`)**: ملخص التشغيل (`L5–L11`) ومكونات المشروع (`L13–L16`) وجدول الحسابات الافتراضية (`L18–L24`).
- **مجلد `lib/` (المكتبات الخارجية الثلاث — إجمالي `2,270,044` بايت ≈ `2.16 MB`)**:
  1. `postgresql-42.7.4.jar` (**1,086,687 بايت / 1.04 MiB**): مشغّل JDBC الرسمي لـ PostgreSQL.
  2. `jSerialComm-2.11.0.jar` (**884,922 بايت / 864.2 KiB**): مكتبة الاتصال التسلسلي COM مع ESP32.
  3. `gson-2.11.0.jar` (**298,435 بايت / 291.4 KiB**): مكتبة Google الرسمية لتحليل وكتابة JSON.
