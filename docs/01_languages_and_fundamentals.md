# الدليل التعليمي والتقني الشامل لمشروع «عيادتي» — من أساسيات اللغات حتى آخر دالة

> [!NOTE]
> هذا الدليل مبنيّ على **فحص فعلي مباشر لآخر نسخة من الكود (33 ملفاً مصدرياً، 4,305 أسطر)** بعد كل التعديلات الأخيرة (التقارير الشهرية القابلة للطباعة والتصدير، حذف `InvoiceType`، الدائرة المالية، وتنظيف المسارات غير المستعملة). يبدأ من **أساسيات كل لغة مستخدمة** ثم يشرح **كل ملف وكلاس واستعلام ودالة وحدث** سطراً بسطر بأرقام الأسطر الدقيقة.

---

## البنية العامة للمشروع (نظرة معمارية)

```mermaid
flowchart TD
    UI["الواجهة الأمامية (HTML5 + CSS3 + JS)\nindex.html (472) | app.css (217) | app.js (920)"]
    MAIN["نقطة التشغيل\ncom.clinic.Main (74)"]
    API["خادم HTTP و REST API\nClinicApiServer (605)"]
    SVC["طبقة الخدمات والأمان\nBillingService (36) | PasswordUtil (57)"]
    HW["طبقة الهاردوير (ESP32)\nEsp32SerialManager (247) | DeviceListener (15)"]
    DAO["طبقة الوصول للبيانات (DAO)\nGenericDao | BaseDao | 5 DAOs"]
    MODEL["طبقة النماذج والـ OOP\nUser Hierarchy | UserFactory | 4 Entities | 4 Enums"]
    CFG["طبقة الإعدادات والاتصال\nAppConfig | DatabaseConnection | DatabaseInitializer"]
    DB[("PostgreSQL\nschema.sql (5 Tables)")]
    ESP["جهاز ESP32\nRC522 RFID + MAX30102 HR"]

    MAIN --> CFG
    MAIN --> API
    UI <-->|"HTTP / JSON (127.0.0.1:8765)"| API
    API --> SVC
    API --> DAO
    API --> HW
    API --> MODEL
    SVC --> DAO
    DAO --> CFG
    DAO <-->|"JDBC SQL"| DB
    CFG --> DB
    HW <-->|"USB Serial (jSerialComm)"| ESP
    HW -.->|"Observer Callback"| API
```

---

# الجزء الأول: شرح اللغات والمفاهيم البرمجية من الأساس

قبل الغوص في سطور المشروع، إليك أساس كل لغة وتقنية مستخدمة فيه، مربوطةً مباشرةً بمثال حقيقي من كود «عيادتي».

---

## 1. لغة HTML5 (هيكل الواجهة)

**ما هي HTML؟** لغة توصيف (HyperText Markup Language) تبني **هيكل الصفحة** على شكل عناصر متداخلة (Tags). المتصفح يقرأها ويحوّلها إلى شجرة في الذاكرة تُسمّى **DOM (Document Object Model)** يمكن لـ JavaScript تعديلها.

### المفاهيم الأساسية المستخدمة في المشروع:
1. **ترويسة المستند واتجاه اللغة (`RTL`):**
   - `<!doctype html>`: يخبر المتصفح أن الملف HTML5 حديث.
   - `<html lang="ar" dir="rtl">`: يضبط اللغة على العربية والاتجاه من اليمين إلى اليسار تلقائياً في الجداول والنماذج والنصوص.
   - `<meta charset="utf-8">`: يضمن عرض الحروف العربية بدون رموز مشوهة.
   - `<meta name="viewport" content="width=device-width, initial-scale=1">`: يجعل الصفحة متجاوبة على الشاشات الصغيرة.
2. **الوسوم الدلالية (Semantic Tags):**
   - `<aside>` للقائمة الجانبية، `<main>` للمحتوى الرئيسي، `<nav>` لأزرار التنقل، `<section>` لكل صفحة/لوحة (`panel`)، `<header>` لترويسة الصفحة، `<form>` للنماذج، و`<table> / <thead> / <tbody> / <tr> / <th> / <td>` للجداول.
3. **المعرّفات والفئات (`id` و`class`):**
   - `id`: اسم فريد لعنصر واحد فقط (مثل `id="login-form"`) تستخدمه JS للوصول السريع عبر `document.getElementById`.
   - `class`: اسم تصميمي يمكن تكراره على عدة عناصر (مثل `class="card stat"`).
4. **أنواع حقول الإدخال (HTML5 Inputs):**
   - `<input type="password">` لإخفاء كلمة المرور، `type="number"` للأرقام والمبالغ (`min="1" step="any"`), `type="date"` لتاريخ الميلاد، `type="month"` لاختيار الشهر في التقارير (`YYYY-MM`)، `<select>` للقوائم المنسدلة، و`<textarea>` للنصوص الطويلة (الملاحظات والوصفة الطبية).
   - السمة `required` تمنع إرسال النموذج إذا كان الحقل فارغاً، و`autocomplete="username"` تساعد المتصفح.
5. **الرسوم المتجهة المدمجة (`<svg>`):**
   - المشروع لا يعتمد على أي مكتبة أيقونات خارجية؛ كل الأيقونات الـ 30 مرسومة مباشرة بـ `<svg viewBox="0 0 24 24" stroke="currentColor">` فتأخذ لون النص تلقائياً وتبقى حادة بأي تكبير.
6. **السمات المخصصة (`data-* Attributes`):**
   - تسمح بتخزين بيانات صغيرة داخل العنصر نفسه (مثل `data-page="finance"` أو `data-pay-inv="12"`) وتقرؤها JavaScript عبر `element.dataset.page` أو `element.dataset.payInv`.

---

## 2. لغة CSS3 (التصميم والتنسيق والطباعة)

**ما هي CSS؟** لغة أوراق الأنماط المتتالية (Cascading Style Sheets) التي تتحكم بالألوان، الخطوط، الأبعاد، الترتيب، الحركات، التجاوب مع الشاشات، وحتى شكل الصفحة عند **الطباعة على الورق**.

### المفاهيم الأساسية المستخدمة في المشروع:
1. **المتغيرات (`:root` CSS Custom Properties):**
   - نعرّف لوحة ألوان المشروع مرة واحدة داخل `:root` (مثل `--navy: #102b40` و`--teal: #168393`) ونستدعيها بـ `var(--teal)` في كل مكان. تغيير اللون هنا يغيّر التطبيق كله.
2. **نموذج الصندوق (`box-sizing: border-box`):**
   - يجعل الـ `padding` والـ `border` يُحسبان **داخل** العرض والارتفاع المحددَين فلا يتمدد العنصر ويكسر التخطيط.
3. **التخطيط بـ Flexbox (`display: flex`):**
   - لترتيب العناصر في صف أو عمود واحد مع توزيع المسافات (`justify-content: space-between`, `align-items: center`, `gap`, `flex-wrap: wrap`). استُخدم في الشريط العلوي، أزرار الرأس، بطاقات الإحصاء، ومخطط الأعمدة `.chart`.
4. **التخطيط بالشبكة CSS Grid (`display: grid`):**
   - لترتيب العناصر في صفوف وأعمدة ثنائية الأبعاد (`grid-template-columns: 235px 1fr` للشاشة الرئيسية، و`repeat(4, minmax(0, 1fr))` للبطاقات الأربع، و`place-items: center` لتوسيط شاشة الدخول والنافذة المنبثقة).
5. **مخطط الدائرة الحلقية بـ CSS نقي (`conic-gradient`):**
   - بدلاً من مكتبة رسوم ثقيلة، تُرسم الدائرة المالية بخاصية `conic-gradient(#168393 0 70%, #e7a747 70% 100%)` على دائرة `148px` وبداخلها دائرة بيضاء `.pie-center` بحجم `96px` فتظهر كـ **Donut Chart** تعرض إجمالي الفواتير في المنتصف.
6. **الفئات الزائفة والانتقالات (`Pseudo-classes & Transitions`):**
   - `:hover` عند تمرير الفأرة، `:focus` عند التركيز على حقل، `:disabled` للزر المعطّل، `:nth-child(2n)` لتلوين الأعمدة بالتناوب في المخطط، مع `transition` لحركة ناعمة.
7. **الاستجابة والطباعة (`@media`):**
   - `@media (max-width: 1000px)` للتابلت و`@media (max-width: 700px)` للموبايل (تحويل القائمة الجانبية لشريط علوي قابل للتمرير).
   - `@media print` مع `@page { size: A4; margin: 14mm; }` و`break-inside: avoid` يخفي القائمة والأزرار ويطبع التقرير الشهري بتنسيق رسمي على ورقة A4.

---

## 3. لغة JavaScript (ES2020+) — منطق الواجهة والتفاعل

**ما هي JavaScript؟** لغة البرمجة التي تعمل داخل المتصفح لجعل الصفحة حية: تلتقط نقرات المستخدم، تتواصل مع خادم Java عبر `HTTP/JSON`، تحدّث الـ DOM، وتدير حالة التطبيق بدون إعادة تحميل الصفحة (**Single-Page Application — SPA**).

### المفاهيم الأساسية المستخدمة في المشروع:
1. **العزل بـ IIFE (`(() => { ... })();`):**
   - دالة سهمية تُستدعى فوراً وتُغلق نطاق كل المتغيرات والدوال بداخلها حتى لا تتلوث البيئة العالمية (`window`).
2. **المتغيرات (`const` و`let`) والدوال السهمية (`Arrow Functions`):**
   - `const` للقيم التي لا يُعاد إسنادها (الثوابت والكائنات)، `let` للقيم المتغيرة (مثل `toastTimer`)، و`(id) => document.getElementById(id)` كصياغة مختصرة للدوال.
3. **إدارة الحالة المركزية (`state`):**
   - كائن واحد يخزن `token`, `user`, `page`, `doctors`, `patientsCache`, `lastReport`... لتوحيد مصدر الحقيقة في الواجهة.
4. **البرمجة غير المتزامنة (`async` / `await` / `fetch` / `Promise.all`):**
   - `fetch(path, options)` يرسل طلب HTTP للخادم ويعيد `Promise`.
   - `async/await` تجعل انتظار الرد يبدو ككود تسلسلي نظيف داخل `try/catch`.
   - `Promise.all([...])` يرسل عدة طلبات API **بالتوازي** (مثلاً جلب الأطباء والمرضى والطابور معاً في صفحة الاستقبال) لتسريع التحميل.
5. **تفويض الأحداث (Event Delegation عبر `.closest()`):**
   - بدلاً من ربط مستمع `click` على كل زر داخل جدول متغير (قد يحتوي 100 صف)، نربط مستمعاً واحداً فقط على `<tbody>` ونستخدم `e.target.closest('[data-pay-inv]')` لمعرفة الزر المضغوط بدقة وبأقل استهلاك للذاكرة.
6. **الحماية من هجمات XSS (`esc()`):**
   - عند حقن نصوص قادمة من المستخدم داخل `innerHTML`، تقوم `esc()` بتحويل `& < > " '` إلى كيانات HTML آمنة حتى لا يستطيع أحد حقن `<script>` خبيث في اسم مريض أو ملاحظة.
7. **التحديث الدوري الذكي (`setInterval` + `document.hidden`):**
   - تستعلم الواجهة عن حالة قارئ RFID وحساس النبض كل `1200ms`، لكنها تتوقف مؤقتاً إذا كان التبويب مخفياً (`document.hidden`) أو إذا كان الطلب السابق لم ينتهِ بعد (`state.polling`) لمنع تكدس الطلبات.
8. **التدويل وتصدير الملفات (`Intl`, `Blob`, `URL.createObjectURL`, `window.print`):**
   - `Intl.NumberFormat('ar-EG')` و`toLocaleDateString('ar-EG')` لتنسيق الأرقام والتواريخ بالعربية.
   - `new Blob(['\uFEFF' + csv])` مع `URL.createObjectURL` ينشئ ملف Excel/CSV داخل المتصفح ويحمّله مباشرةً، وإضافة **`\uFEFF` (UTF-8 BOM)** تجعل Excel يقرأ الحروف العربية بشكل صحيح دون رموز مشوهة.
9. **مزايا ES6+ الحديثة:**
   - **Destructuring**: `const { patient: p, vitals = [] } = await api(...)`.
   - **Spread (`...`)**: `{ ...p, rfidUid: uid }` لنسخ كائن وتعديل حقل واحد.
   - **Nullish Coalescing (`??`)**: `s.patients ?? 0` لإعطاء قيمة افتراضية عند `null`/`undefined` فقط (دون كسر الصفر `0`).
   - **`Set`**: للبحث السريع بـ `O(1)` في صلاحيات الصفحات وإزالة تكرار المواعيد.

---

## 4. لغة SQL وقاعدة البيانات PostgreSQL

**ما هي SQL؟** لغة الاستعلام الهيكلية (Structured Query Language) لإدارة قواعد البيانات العلائقية (جداول مرتبطة بمفاتيح). يستخدم المشروع **PostgreSQL**.

### المفاهيم الأساسية المستخدمة في المشروع:
1. **DDL (لغة تعريف البنية):** `CREATE TABLE IF NOT EXISTS` و`ALTER TABLE ... DROP COLUMN IF EXISTS` لبناء وتحديث الجداول بأمان (Idempotent — يمكن تشغيلها عند كل إقلاع دون حذف البيانات).
2. **أنواع البيانات في PostgreSQL:**
   - `SERIAL`: عدد صحيح يتزايد تلقائياً (`1, 2, 3...`).
   - `VARCHAR(n)` لنصوص محدودة الطول، `TEXT` لنصوص طويلة، `INT` للأعداد الصحيحة، `BOOLEAN` للقيم المنطقية، `DATE` للتاريخ، `TIMESTAMP` للتاريخ والوقت.
   - `NUMERIC(10, 2)`: رقم عشري دقيق جداً للمبالغ المالية (يتطابق مع `BigDecimal` في Java لتجنب أخطاء الفاصلة العائمة في `double`).
3. **القيود (Constraints):**
   - `PRIMARY KEY`: المفتاح الأساسي الفريد لكل صف.
   - `UNIQUE`: يمنع التكرار (مثل `username`, `national_id`, `rfid_uid`).
   - `NOT NULL`: يمنع ترك العمود فارغاً.
   - `CHECK (...)`: يفرض قيماً مسموحة على مستوى القاعدة نفسها (مثل أدوار المستخدمين وحالات المواعيد).
   - `REFERENCES table(id) ON DELETE CASCADE`: مفتاح أجنبي (Foreign Key) يربط الجدولين، و`ON DELETE CASCADE` يحذف مواعيد وفواتير وقياسات المريض تلقائياً عند حذف ملفه.
4. **DML والاستعلامات المتقدمة المستخدمة فعلياً في الـ DAOs:**
   - `JOIN` (ربط داخلي) و`LEFT JOIN` (ربط يساري يحافظ على الصف حتى لو لم توجد صفوف مطابقة — مثل إظهار كل الأطباء في التقرير الشهري حتى من لديه `0` مواعيد).
   - `ILIKE`: بحث نصي غير حساس لحالة الأحرف (خاص بـ PostgreSQL).
   - `COALESCE(a, b)`: يرجع أول قيمة غير فارغة (`NULL`) — مثلاً `COALESCE(SUM(amount), 0)` ليرجع `0` بدلاً من `NULL`.
   - `CASE WHEN ... THEN ... ELSE ... END`: للترتيب المخصص حسب الأولوية في الطابور (`EMERGENCY` ثم `URGENT` ثم `NORMAL`).
   - `COUNT(a.id) FILTER (WHERE a.status = 'COMPLETED')`: تجميع شرطي أنيق في PostgreSQL لحساب المعاينات المكتملة في نفس الاستعلام.
   - **المعاملات وقفل الصفوف (`Transaction` + `FOR UPDATE SKIP LOCKED`):** في `callNext()` نغلق `autoCommit` ونقفل الصف المختار مع تخطي الصفوف المقفولة لمنع استدعاء نفس المريض مرتين لو ضغط موظفان في نفس اللحظة.
   - **أمان مستوى الصف (`ENABLE ROW LEVEL SECURITY`):** مفعّل على الجداول الخمسة في `schema.sql`.

---

## 5. لغة Java 17 والبرمجة كائنية التوجه (OOP) وأنماط التصميم

**ما هي Java؟** لغة قوية الأنواع (Strongly Typed) ومترجمة إلى Bytecode يعمل على JVM. المشروع يترجم بإصدار `--release 17` بدون Spring أو أي إطار ثقيل (فقط 3 مكتبات JAR: مشغّل PostgreSQL، وGson للـ JSON، وjSerialComm للمنفذ التسلسلي).

### أركان الـ OOP الأربعة وأين توجد فعلياً في المشروع:
| الركن | المفهوم الأساسي | أين طُبّق في «عيادتي»؟ |
|---|---|---|
| **1. التغليف (Encapsulation)** | إخفاء البيانات داخل `private` والتحكم بتعديلها عبر getters/setters مع تحقق وتنظيف. | كل حقول النماذج `private`؛ وتنظيف تلقائي في `Patient.setRfidUid` (يحذف المسافات ويحوّل لـ UPPERCASE)، و`Appointment.setPriority` (يعطي `NORMAL` افتراضياً)، و`Doctor.setConsultationFee` / `Invoice.setAmount` (تحويل `null` إلى `BigDecimal.ZERO`)، والخاصية المشتقة `Patient.getAge()`. |
| **2. الوراثة (Inheritance)** | كلاس ابن يرث خصائص ودوال كلاس أب بـ `extends` لتفادي التكرار. | هرم المستخدمين: `Admin`, `Receptionist`, `Doctor` كلها `extends User` (و`Doctor` يضيف `specialty` و`consultationFee`). وهرم البيانات: الـ 5 DAOs كلها `extends BaseDao<T>`. |
| **3. التجريد (Abstraction)** | إخفاء تفاصيل التنفيذ خلف عقد واضح (`interface` أو `abstract class`). | `abstract class User` (تفرض `getRole()` و`getPermissions()`), وواجهة `GenericDao<T>` (عقد CRUD)، والأب المجرد `BaseDao<T>` (يخفي تفاصيل JDBC ويترك `map(ResultSet)` للأبناء). |
| **4. تعدد الأشكال (Polymorphism)** | التعامل مع كائنات مختلفة عبر نوعها الأب، فتُنفّذ نسخة كل ابن وقت التشغيل. | `User.hasPermission(p)` تستدعي `getPermissions()` الخاصة بالابن الحقيقي (`Admin` أو `Doctor` أو `Receptionist`)؛ و`BaseDao.queryList` تستدعي `map(rs)` الخاصة بكل DAO؛ و`Doctor.toString()` تعيد تعريف `User.toString()`. |

### أنماط التصميم (Design Patterns) ومزايا Java 17 المستخدمة:
1. **Singleton (النسخة الوحيدة):** في `AppConfig` (تهيئة فورية `static final`)، `DatabaseConnection` (تهيئة كسولة `synchronized`)، و`Esp32SerialManager` (لضمان عدم فتح نفس منفذ COM مرتين).
2. **Factory Pattern (المصنع):** `UserFactory.create(Role)` تنشئ الكائن المناسب (`Admin` / `Doctor` / `Receptionist`) باستخدام **Switch Expression** (Java 14+).
3. **Template Method (دالة القالب):** `BaseDao<T>` تحدد خطوات تنفيذ SQL (فتح اتصال → تحضير `PreparedStatement` → ربط المعاملات → تنفيذ → إغلاق تلقائي بـ `try-with-resources`) وتترك خطوة تحويل الصف (`map(ResultSet)`) لكل ابن.
4. **DAO + Generic Interface (`GenericDao<T>`):** عزل SQL تماماً عن منطق الأعمال والـ API.
5. **Composition (التركيب):** `BillingService` يحتوي داخله `InvoiceDao` و`UserDao` بدلاً من الوراثة منهما.
6. **Observer Pattern (المراقب):** `Esp32SerialManager` يبث أحداث البطاقة والنبض لكل مستمع مسجّل (`DeviceListener`) عبر `CopyOnWriteArrayList` دون أن يعرف شيئاً عن الـ API أو الواجهة.
7. **Pattern Matching لـ `instanceof` (Java 16+):** مثل `if (u instanceof Doctor doc)` في `UserDao`, `BillingService`, `ClinicApiServer`, `BaseDao.bind`.
8. **`EnumSet`:** مجموعة مضغوطة عالية السرعة (Bit-Vector) لتخزين صلاحيات كل دور.

---

## 6. بروتوكولات الربط والأمان (HTTP/REST، JSON، JDBC، التشفير، Serial)

- **HTTP / REST API:** خادم Java المدمج `com.sun.net.httpserver.HttpServer` يستمع محلياً فقط على `127.0.0.1:8765` (لا يُكشف للشبكة الخارجية) بخدمة Thread Pool من 8 خيوط (`Executors.newFixedThreadPool(8)`). يستخدم أفعال HTTP القياسية (`GET` قراءة، `POST` إنشاء/أمر، `PUT` تعديل، `DELETE` حذف) ورموز الحالة (`200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `405 Method Not Allowed`, `409 Conflict`, `500 Internal Error`).
- **المصادقة والصلاحيات (Bearer Token + RBAC):** عند الدخول يُولَّد توكن عشوائي من 64 حرفاً (`UUID` × 2) يُخزّن في `ConcurrentHashMap` ويُرسل مع كل طلب في ترويسة `Authorization: Bearer <token>`. كل مسار يتحقق من الصلاحية (`Permission`) قبل التنفيذ.
- **التشفير (`PBKDF2WithHmacSHA256`):** كلمات المرور لا تُخزّن نصياً أبداً؛ تُخلط بملح عشوائي 128-بت (`SecureRandom`) وتُشتق بـ **310,000 دورة** (معيار OWASP) وتُقارَن بزمن ثابت (`MessageDigest.isEqual`) لمنع هجمات التوقيت (Timing Attacks).
- **JDBC و`PreparedStatement`:** كل المدخلات تُمرّر كمعاملات `?` عبر `PreparedStatement` لمنع هجمات **SQL Injection** تماماً.
- **الاتصال التسلسلي (ESP32 Serial):** عبر `jSerialComm` بسرعة `115200 baud` وبروتوكول نصي سطري: الجهاز يرسل `RFID:<uid>` و`HR:<bpm>` و`STATUS:<msg>`، والسيرفر يرد بـ `CARD:OK` أو `CARD:DENY`.

---

# الجزء الثاني: شرح مخطط قاعدة البيانات (`schema.sql`) سطراً بسطر

الملف: [schema.sql](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/schema.sql) (**69 سطراً**)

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
        VARCHAR role
        VARCHAR specialty
        NUMERIC consultation_fee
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
        VARCHAR status
        TIMESTAMP checked_in_at
        VARCHAR priority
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
        NUMERIC amount
        VARCHAR status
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

### تفاصيل كل جدول وسطره:
1. **جدول `users` (L1–L12):**
   - `id SERIAL PRIMARY KEY` (L2): معرّف فريد متزايد.
   - `username VARCHAR(50) UNIQUE NOT NULL` (L3): اسم دخول فريد.
   - `password_hash VARCHAR(128) NOT NULL` (L4) و`salt VARCHAR(64) NOT NULL` (L5): بصمة كلمة المرور والملح العشوائي.
   - `full_name VARCHAR(120) NOT NULL` (L6): الاسم الظاهر.
   - `role VARCHAR(20) NOT NULL CHECK (role IN ('ADMIN', 'RECEPTIONIST', 'DOCTOR'))` (L7): الدور الوظيفي المقيد بـ 3 قيم فقط.
   - `specialty VARCHAR(100)` (L8) و`consultation_fee NUMERIC(10, 2) DEFAULT 0` (L9): حقول خاصة بالطبيب.
   - `active BOOLEAN DEFAULT TRUE` (L10): لإيقاف الحساب دون حذفه (لحفظ السجلات التاريخية المرتبطة به).
   - `created_at TIMESTAMP DEFAULT now()` (L11): تاريخ الإنشاء.
2. **جدول `patients` (L14–L26):**
   - `id` (L15)، `full_name NOT NULL` (L16)، `national_id UNIQUE` (L17)، `gender` (L18)، `birth_date DATE` (L19 — يُحسب منه العمر ديناميكياً)، `phone` (L20)، `address` (L21)، `blood_type` (L22)، `rfid_uid VARCHAR(32) UNIQUE` (L23 — ربط بطاقة RFID فريدة لكل مريض)، `notes TEXT` (L24)، `created_at` (L25).
3. **جدول `appointments` (L28–L41):**
   - `patient_id INT NOT NULL REFERENCES patients(id) ON DELETE CASCADE` (L30): عند حذف مريض تُحذف مواعيده.
   - `doctor_id INT NOT NULL REFERENCES users(id)` (L31): الطبيب المعالج (بدون CASCADE لحماية التاريخ).
   - `appointment_time TIMESTAMP NOT NULL` (L32)، `status CHECK IN ('SCHEDULED','WAITING','IN_PROGRESS','COMPLETED','CANCELLED')` (L33)، `checked_in_at` (L34)، `priority DEFAULT 'NORMAL' CHECK IN ('NORMAL','URGENT','EMERGENCY')` (L35)، `reason` (L36)، `diagnosis` (L37)، `treatment_notes` (L38 — الوصفة والعلاج)، `created_by` (L39)، `created_at` (L40).
4. **جدول `invoices` (L43–L53) + الترحيل (L55):**
   - `id` (L44)، `patient_id REFERENCES patients(id) ON DELETE CASCADE` (L45)، `reference_id INT` (L46 — رقم الموعد المرتبط)، `amount NUMERIC(10, 2) NOT NULL` (L47)، `status CHECK IN ('UNPAID','PAID')` (L48)، `description TEXT` (L49)، `created_by` (L50)، `created_at` (L51)، `paid_at TIMESTAMP` (L52 — يُسجَّل لحظة الدفع).
   - **L55:** `ALTER TABLE invoices DROP COLUMN IF EXISTS type;` — جملة ترحيل آمنة أزالت العمود القديم `type` تلقائياً.
5. **جدول `vital_signs` (L57–L63):**
   - `id` (L58)، `patient_id REFERENCES patients(id) ON DELETE CASCADE` (L59 — يقبل `NULL`)، `heart_rate INT NOT NULL` (L60)، `measured_by REFERENCES users(id)` (L61)، `measured_at DEFAULT now()` (L62).
6. **أمان الصفوف RLS (L65–L69):**
   - تفعيل `ENABLE ROW LEVEL SECURITY` على الجداول الخمسة جميعاً.

---

# الجزء الثالث: الإعدادات، سكربتات البناء والتشغيل، ونقطة البداية

### 1. ملفات الإعداد والبناء
- **[config.properties](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/config.properties) (7 أسطر):** يحتوي 7 مفاتيح: `db.host`, `db.port`, `db.name`, `db.user`, `db.password`, `serial.port=COM3`, `serial.baud=115200`.
- **[build.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/build.bat) (35 سطراً):**
  - (L4–L16) يبحث عن `javac.exe` في `JAVA_HOME` ثم `PATH`.
  - (L18–L24) يمسح مجلد `out` ويعيد بناءه، ويجمع كل ملفات `*.java` في `sources.txt`.
  - (L26) يترجم بأمر: `javac --release 17 -encoding UTF-8 -cp "lib/*" -d out @sources.txt`.
  - (L34–L35) ينسخ `src\main\resources\*` (`schema.sql` ومجلد `web/`) إلى `out\`.
- **[run.bat](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/run.bat) (38 سطراً):**
  - (L3–L6) يثبّت مجلد العمل ويستدعي `build.bat`.
  - (L8–L30) يكتشف JDK 17+ (يتجاوز `jdk1.8*` إن وُجد).
  - (L33) يشغّل: `java --enable-native-access=ALL-UNNAMED -cp "out;lib/*" com.clinic.Main %*` — العلم `--enable-native-access=ALL-UNNAMED` يسمح لمكتبة `jSerialComm.dll` بالعمل بسلاسة على Java 24+.

### 2. حزمة الإعداد والاتصال (`com.clinic.config`)
- **[AppConfig.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/AppConfig.java) (73 سطراً — Eager Singleton):**
  - يحمّل `config.properties` مرة واحدة في المنشئ الخاص (L14–L23).
  - دواله: `getInstance()` (L25)، `getDbHost()` (L29)، `getDbPort()` (L33)، `getDbName()` (L41)، `getDbUser()` (L45)، `getDbPassword()` (L49 — يفضّل متغير البيئة `CLINIC_DB_PASSWORD` إن وُجد)، `getSerialPort()` (L54)، `getSerialBaud()` (L58)، `getJdbcUrl(String)` (L66)، `getJdbcUrl()` (L70).
- **[DatabaseConnection.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseConnection.java) (56 سطراً — Lazy Singleton + ThreadLocal):**
  - `connections` (`ThreadLocal<Connection>`, L14) يمنح كل خيط في الـ Thread Pool اتصاله الخاص لمنع التضارب.
  - `lastValidatedAt` (L15) يفحص صلاحية الاتصال بـ `isValid(1)` كل **15 ثانية** فقط لتقليل الكلفة، ويعيد الاتصال تلقائياً إن انقطع (`getConnection()`, L28–L43).
  - `openConnections` (`ConcurrentHashMap.newKeySet()`, L16) يحفظ كل الاتصالات المفتوحة ليغلقها `closeAll()` (L45–L55) عند إغلاق البرنامج.
- **[DatabaseInitializer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/config/DatabaseInitializer.java) (116 سطراً):**
  - `init()` (L23–L28): ينسّق 3 مراحل:
    1. `ensureDatabaseExists()` (L30–L53): يتحقق من اسم القاعدة بالـ Regex `[a-zA-Z0-9_]+` (حماية من الحقن)، يتصل بقاعدة `postgres` الإدارية وينشئ `clinic_db` تلقائياً إن لم تكن موجودة.
    2. `runSchema(conn)` (L55–L66) و`loadSchemaResource()` (L68–L79): يقرأ `/schema.sql` من الـ Classpath، يقسّمه على `;` وينفّذ كل جملة.
    3. `seedInitialData(conn)` (L81–L96) و`insertUser(...)` (L98–L115): إن كان جدول `users` فارغاً يزرع 3 حسابات افتراضية (`admin/admin123`, `reception/rec123`, `doctor/doc123` بأجرة `25000`) بكلمات مرور مشفّرة.

### 3. نقطة البداية [Main.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/Main.java) (74 سطراً)
- `main(String[] args)` (L18–L49):
  - (L19–L22) يسجّل **Shutdown Hook** يوقف `ClinicApiServer` ويغلق اتصالات `DatabaseConnection` بأمان عند خروج البرنامج.
  - يدعم 3 أوضاع: `--check` (L25–L35: فحص القاعدة والخروج)، `--api` (L40: تشغيل الخادم بدون فتح متصفح)، والوضع الافتراضي `--ui` (تشغيل الخادم وفتح الواجهة).
  - (L44) `new CountDownLatch(1).await();` يُبقي الخيط الرئيسي حياً طالما الخادم يعمل.
- `openAppWindow(String url)` (L51–L73): يبحث عن Edge أو Chrome ويفتحه بوضع التطبيق المستقل `--app=<url>` عبر `ProcessBuilder`، وإن لم يجدهما يرجع إلى `Desktop.getDesktop().browse(...)` ثم يطبع الرابط في الطرفية.

---

# الجزء الرابع: طبقة النماذج والـ OOP (`com.clinic.model` — 13 ملفاً)

### 1. التعدادات (`Enums`)
- **[Role.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Role.java) (7 أسطر):** `ADMIN`, `RECEPTIONIST`, `DOCTOR`.
- **[Permission.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Permission.java) (12 سطراً):** `MANAGE_USERS`, `MANAGE_PATIENTS`, `MANAGE_APPOINTMENTS`, `VIEW_OWN_APPOINTMENTS`, `MANAGE_BILLING`, `VIEW_REPORTS`, `RFID_LOOKUP`, `MEASURE_HEART_RATE`.
- **[AppointmentStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/AppointmentStatus.java) (9 أسطر):** `SCHEDULED`, `WAITING`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.
- **[InvoiceStatus.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/InvoiceStatus.java) (6 أسطر):** `UNPAID`, `PAID`.

### 2. هرم المستخدمين والمصنع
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
        +getRole()* Role
        +getPermissions()* Set~Permission~
        +hasPermission(Permission) boolean
    }
    class Admin {
        -Set~Permission~ PERMISSIONS$
        +getRole() Role
        +getPermissions() Set~Permission~
    }
    class Receptionist {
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
    }
    class UserFactory {
        <<final>>
        +create(Role)$ User
    }
    User <|-- Admin
    User <|-- Receptionist
    User <|-- Doctor
    UserFactory ..> User : creates
```
- **[User.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/User.java) (87 سطراً):** كلاس مجرد يحوي 7 حقول خاصة، ودالتين مجردتين `getRole()` (L19) و`getPermissions()` (L21)، ودالة تعدد الأشكال `hasPermission(Permission)` (L23)، وgetters/setters و`toString()` (L84).
- **[Admin.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Admin.java) (18 سطراً):** يملك كل الصلاحيات عبر `EnumSet.allOf(Permission.class)` (L7).
- **[Receptionist.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Receptionist.java) (24 سطراً):** يملك 5 صلاحيات (المرضى، المواعيد، المالية، RFID، قياس النبض — بدون إدارة المستخدمين وبدون التقارير).
- **[Doctor.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Doctor.java) (48 سطراً):** يملك 3 صلاحيات (`VIEW_OWN_APPOINTMENTS`, `RFID_LOOKUP`, `MEASURE_HEART_RATE`)، ويضيف `specialty` و`consultationFee` (L14–L15، وتُحوّل `null` إلى `BigDecimal.ZERO` في L39).
- **[UserFactory.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/UserFactory.java) (20 سطراً):** دالة المصنع `create(Role)` (L10–L19) تنشئ الكائن المناسب بـ Switch Expression.

### 3. الكيانات الأساسية (Entities)
- **[Patient.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Patient.java) (119 سطراً):** 11 حقلاً خاصاً؛ يبرز فيه `getAge()` (L60–L65: يحسب العمر عبر `Period.between(birthDate, LocalDate.now()).getYears()`) و`setRfidUid` (L95–L97: ينظف ويحوّل الرمز لأحرف كبيرة).
- **[Appointment.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Appointment.java) (132 سطراً):** 14 حقلاً خاصاً تشمل `patientName`/`doctorName` (تأتي من `JOIN`)، `diagnosis`, `treatmentNotes`، وتطبيع `setPriority` (L81–L83).
- **[Invoice.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/Invoice.java) (97 سطراً):** 10 حقول خاصة بدون حقل `type` القديم؛ `amount` من نوع `BigDecimal` و`status` يبدأ بـ `UNPAID`.
- **[VitalSign.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/model/VitalSign.java) (69 سطراً):** 7 حقول خاصة لتسجيل قراءات نبض القلب (`heartRate`) ومَن قاسها وتوقيتها.

---

# الجزء الخامس: طبقة الوصول للبيانات (`com.clinic.dao` — 7 ملفات)

1. **[GenericDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/GenericDao.java) (19 سطراً):** واجهة معمّمة تفرض 5 دوال CRUD: `findById`, `findAll`, `insert`, `update`, `delete`.
2. **[BaseDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/BaseDao.java) (108 أسطر — Template Method):**
   - `conn()` (L23) يجلب اتصال الخيط الحالي.
   - `map(ResultSet)` (L27) دالة مجردة يكتبها كل DAO لتحويل صف SQL إلى كائن Java.
   - `queryOne` (L29), `queryList` (L38), `queryInt` (L51), `queryDecimal` (L60), `executeUpdate` (L69), `executeInsert` (L76 — يستخدم `Statement.RETURN_GENERATED_KEYS` لاسترجاع الـ `id` الجديد).
   - `getNullableInt` (L86), `getLocalDateTime` (L91), و`bind` (L96–L106 — يحوّل `LocalDate` و`LocalDateTime` تلقائياً إلى أنواع JDBC).
3. **[UserDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/UserDao.java) (78 سطراً):** `findById`, `findByUsername`, `findAll`, `findDoctors()` (الأطباء الفعّالون فقط مرتبون بالاسم)، `insert`, `update`, `delete`، و`map` الذي يستخدم `UserFactory.create(role)` و`instanceof Doctor doc`.
4. **[PatientDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/PatientDao.java) (91 سطراً):** `findById`, `findByRfid` (`UPPER(rfid_uid) = UPPER(?)`), `search` (`ILIKE` على الاسم والهوية والهاتف وRFID)، `findAll`, `countAll`, `insert`, `update`, `emptyToNull` (تحويل النصوص الفارغة إلى `NULL` لتجنب تعارض `UNIQUE`)، `delete`, `map`.
5. **[AppointmentDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/AppointmentDao.java) (207 أسطر):**
   - `BASE_SELECT` (L19–L23): ربط `appointments` مع `patients` و`users`.
   - `QUEUE_ORDER` (L25–L28): ترتيب `IN_PROGRESS` أولاً، ثم `EMERGENCY -> URGENT -> NORMAL`، ثم الأقدم وصولاً.
   - دوال اليوم والطابور: `findByDate` (L40), `findWaitingQueue` (L44), `findWaitingQueueByDoctor` (L49), `countWaitingToday` (L54), `countUrgentWaitingToday` (L59), `findByDoctorAndDate` (L149), `findByPatient` (L154), `countByDate` (L158).
   - دوال التقرير الشهري: `countByMonth` (L64), `countCompletedByMonth` (L69), `countByDayRange` (L74 — نطاق نصف مفتوح `[start, end)`), و`doctorStats(start, end)` (L91–L115 — `LEFT JOIN` مع `COUNT(...) FILTER (WHERE a.status = 'COMPLETED')`).
   - `callNext()` (L117–L147): معاملة SQL صريحة (`autoCommit=false`) تقفل الموعد الأعلى أولوية بـ `LIMIT 1 FOR UPDATE SKIP LOCKED` وتحدّثه إلى `IN_PROGRESS` مع `commit`/`rollback` آمن.
6. **[InvoiceDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/InvoiceDao.java) (133 سطراً):**
   - `findById`, `findAll`, `findUnpaid` (L32), `findByPatient` (L36), `markPaid(id)` (L40: يضبط `status='PAID'` و`paid_at=now()`).
   - تجميعات مالية: `sumByStatus` (L44), `sumByStatusInRange` (L48 — يحسب المدفوعة حسب `COALESCE(paid_at, created_at)` وغير المدفوعة حسب `created_at`)، `sumPaidToday` (L54), `sumPaidByDay(days)` (L59 — للمالية الأسبوعية)، `sumPaidByDayRange(start, end)` (L78 — للتقرير الشهري).
7. **[VitalSignDao.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/dao/VitalSignDao.java) (64 سطراً):** `findById`, `findAll` (تستدعي `findRecent(100)`), `findRecent(limit)` (L27), `findByPatient` (L31), `insert`, `update`, `delete`, `map` (باستخدام `LEFT JOIN`).

---

# الجزء السادس: طبقة الخدمات والأمان (`com.clinic.service` — ملفان)

1. **[PasswordUtil.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/PasswordUtil.java) (57 سطراً):**
   - `generateSalt()` (L17–L21): يولّد 16 بايت عشوائي (`SecureRandom`) ويحوّلها إلى 32 حرفاً سداسياً عشرياً (`HexFormat`).
   - `hash(password, saltHex)` (L23–L35): يشتق مفتاحاً بطول 256-بت باستخدام `PBKDF2WithHmacSHA256` و`310_000` دورة، بصيغة `pbkdf2$310000$<hex>`، ويمسح مصفوفة كلمة المرور من الذاكرة في `finally` بـ `spec.clearPassword()`.
   - `verify(password, saltHex, expectedHash)` (L37–L56): يتحقق من البادئة وحدود الدورات (`100_000..2_000_000` لمنع هجمات التباطؤ أو التخفيض)، ثم يقارن البايتات بزمن ثابت عبر `MessageDigest.isEqual` (L49).
2. **[BillingService.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/service/BillingService.java) (36 سطراً):**
   - `createConsultationInvoice(Appointment, User)` (L18–L35): يجلب الطبيب من `UserDao`، يقرأ `consultationFee` عبر `u instanceof Doctor doc`، وينشئ فاتورة غير مدفوعة بالوصف العربي `"استشارة — " + appt.getDoctorName()` ويحفظها عبر `InvoiceDao`.

---

# الجزء السابع: خادم الـ REST API والهاردوير (`com.clinic.api` و`com.clinic.hardware`)

### 1. خادم [ClinicApiServer.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/api/ClinicApiServer.java) (605 أسطر)
- **البنية الأساسية (L55–L135):**
  - `GSON` (L57–L62): مضبوط بـ `serializeNulls()` و`ToNumberPolicy.LONG_OR_DOUBLE` ومحولات مخصصة لـ `LocalDate` و`LocalDateTime`.
  - `SESSIONS` (`ConcurrentHashMap<String, User>`, L63): مخزن جلسات التوكنات.
  - `DEVICE_SEQ` (`AtomicLong`, L69) و`DEVICE_LISTENER` (L76–L104): يستقبل بطاقات RFID (ويفحص وجود المريض فيرد على ESP32 بـ `CARD:OK` أو `CARD:DENY`) وقراءات النبض وتحديثات الحالة، ويرفع العداد التسلسلي حتى يكتشف المتصفح كل قراءة جديدة فوراً.
  - `start()` (L109–L127): يشغّل `HttpServer` على `127.0.0.1:8765` مع 8 خيوط، ويسجّل المستمع ويتصل تلقائياً بـ ESP32 إن كان المنفذ موجوداً.
  - `stop()` (L129–L135): يفك المستمع ويقطع المنفذ ويوقف الخادم ويمسح الجلسات.
- **تقديم الملفات الثابتة (`handleStatic`, L137–L173):** يقدّم `/`, `/index.html`, `/app.css`, `/app.js` من المجلد `/web/` مع ترويسة `Cache-Control: no-store`.
- **معالجة الأخطاء المركزية (`handle`, L175–L197):** تلتقط `ApiError` (بالكود المحدد)، `IllegalArgumentException` (`400`)، `IllegalStateException` و`SQLException` (`409`)، وأي خطأ غير متوقع (`500`).

#### جدول جميع مسارات الـ REST API (30 مساراً):
| # | الطريقة والمسار | الصلاحية المطلوبة | الوظيفة والرد | الأسطر |
|---|---|---|---|---|
| 1 | `POST /api/login` | عام (بدون توكن) | التحقق من الدخول وإصدار `access_token` + `user` | L199–L209 |
| 2 | `POST /api/logout` | مسجّل دخول | حذف التوكن من `SESSIONS` | L211–L215 |
| 3 | `GET /api/dashboard` | مسجّل دخول (+ مالية حسب الصلاحية) | إحصائيات اليوم للداشبورد | L308–L322 |
| 4 | `GET /api/reports/summary?month=` | `MANAGE_BILLING` أو `VIEW_REPORTS` | إيرادات 7 أيام (للمالية) + إحصائيات الشهر وأسابيعه وأداء الأطباء (للتقارير) | L324–L369 |
| 5–8 | `GET/POST /api/users`، `PUT /api/users/{id}`، `POST /api/users/{id}/toggle-active` | `MANAGE_USERS` (المدير فقط) | إدارة حسابات الموظفين والأطباء (مع منع إيقاف الحساب الحالي) | L474–L505 |
| 9–14 | `GET/POST /api/patients`، `GET/PUT/DELETE /api/patients/{id}`، `GET /api/patients/{id}/history` | `MANAGE_PATIENTS` (والعرض/السجل متاح للطبيب وRFID أيضاً) | بحث، تسجيل، تعديل، حذف، وسجل طبي ومالي كامل للمريض | L371–L410 |
| 15–18 | `GET/POST /api/appointments`، `POST /api/appointments/{id}/cancel`، `POST /api/appointments/{id}/complete` | `MANAGE_APPOINTMENTS` (والإكمال للطبيب/المدير فقط) | عرض مواعيد اليوم، تسجيل الوصول، الإلغاء، وإكمال المعاينة مع التشخيص والوصفة وإصدار فاتورة الاستشارة تلقائياً | L413–L472 |
| 19–20 | `GET /api/queue/today`، `POST /api/queue/next` | الاستقبال/المدير (والطبيب لطابوره فقط) | عرض طابور الأولويات واستدعاء المراجع التالي | L234–L248 |
| 21 | `GET /api/doctors` | مسجّل دخول | قائمة الأطباء الفعّالين وتخصصاتهم وأجورهم | L249–L254 |
| 22–24 | `GET/POST /api/invoices`، `POST /api/invoices/{id}/paid` | `MANAGE_BILLING` | عرض الفواتير (الكل/غير المدفوعة)، إنشاء فاتورة، وتسجيل الدفع | L255–L260, L507–L523 |
| 25–29 | `GET /api/rfid/{uid}`، `GET /api/device/ports`، `POST /api/device/connect`، `POST /api/device/disconnect`، `GET /api/device/state` | `RFID_LOOKUP` | البحث بالبطاقة وإدارة اتصال ESP32 واستطلاع القراءات | L261–L303 |
| 30 | `POST /api/vitals` | `MEASURE_HEART_RATE` | حفظ قراءة نبض القلب (بمدى `20..250 BPM`) | L525–L537 |

- **الدوال المساعدة (L539–L604):** محوّلات DTO (`userDto`, `patientDto`, `appointmentDto`, `invoiceDto`, `vitalDto`), دوال التحقق (`str`, `nonBlank`, `optionalStr`, `integer`, `intPart`, `validatePatient`, `applyPassword`, `applyDoctorFields`), وقارئ الـ JSON (`body`, `optionalBody`, `parseJsonObject`, `query`, `dateQuery`), وأدوات الصلاحية والإرسال (`require`, `requireAny`, `send`, `sendText`, `map`, `ApiError`).

### 2. طبقة الهاردوير (`com.clinic.hardware`)
- **[DeviceListener.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/DeviceListener.java) (15 سطراً):** واجهة Observer تحوي 3 دوال `default`: `onCardScanned(uid)`، `onHeartRate(bpm)`، `onStatus(status)`.
- **[Esp32SerialManager.java](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/java/com/clinic/hardware/Esp32SerialManager.java) (247 سطراً — Singleton + Observer + Thread):**
  - `ensureNativeLibraryPrepared()` (L39–L82): يستخرج ملف `jSerialComm.dll` المناسب لمعمارية ويندوز إلى المجلد المؤقت مرة واحدة لضمان عمل السيريال بلا أخطاء.
  - `listPorts()` (L84–L96): يسرد منافذ COM المتاحة.
  - `connect(portName, baudRate)` (L98–L125): يضبط المنفذ (`8N1`, `TIMEOUT_READ_SEMI_BLOCKING 1000ms`) ويطلق خيطاً خلفياً (`esp32-serial-reader` — Daemon Thread).
  - `disconnect()` (L127–L141)، `isConnected()` (L143–L145)، `sendLine(line)` (L147–L158: يرسل نصاً بـ UTF-8 منتهياً بـ `\n`).
  - `addListener` / `removeListener` (L160–L168) باستخدام `CopyOnWriteArrayList`.
  - `readLoop(port)` (L170–L194) و`handleUnexpectedDisconnect(port)` (L196–L207): يقرأ السطور المتتالية من ESP32 ويتعامل بأمان مع فصل الكابل المفاجئ.
  - `dispatchLine(rawLine)` (L209–L236) و`notifyListeners(...)` (L238–L246): يفسّر البروتوكول (`RFID:`, `HR:`, `STATUS:`) ويبلّغ جميع المستمعين مع عزل أخطاء كل مستمع.

---

# الجزء الثامن: شرح الواجهة الأمامية الكاملة سطراً بسطر

## 1. ملف [index.html](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/index.html) (472 سطراً)
- **الترويسة (L1–L8):** HTML5، `lang="ar" dir="rtl"`، UTF-8، viewport، ربط `/app.css`.
- **شاشة الدخول `#login-view` (L11–L33):** نموذج `#login-form` بحقلي اسم المستخدم وكلمة المرور وصندوق الخطأ `#login-error`.
- **غلاف التطبيق `#app-view` (L35–L456):**
  - **القائمة الجانبية `.sidebar` (L36–L88):** شعار «عيادتي»، 8 أزرار تنقل بـ `data-page` (`dashboard`, `reception`, `doctor`, `finance`, `patients`, `rfid`, `reports`, `settings`)، وبطاقة المستخدم وزر الخروج.
  - **الشريط العلوي `.topline` (L91–L100):** مسار التنقل `#crumb`، شارة الاتصال، وزر التحديث `#refresh-btn`.
  - **اللوحات الثمانية (`.panel`):**
    1. `#dashboard` (L102–L155): 4 بطاقات KPI، جدول الطابور المختصر، بطاقة حالة قارئ RFID، و5 أزرار وصول سريع.
    2. `#reception` (L158–L227): صندوق مسح RFID والبحث، نموذج تسجيل الوصول والأولوية، بطاقات معلومات المريض والزيارة، وجدول طابور اليوم مع زر «استدعاء التالي».
    3. `#doctor` (L229–L266): طابور الطبيب على اليمين، ونموذج المعاينة (التشخيص + العلاج/الوصفة الطبية) على اليسار.
    4. `#finance` (L268–L323): 3 بطاقات مالية، مخطط الإيرادات الأسبوعية، مخطط الدائرة الحلقية `#fin-pie` (المدفوعة مقابل غير المدفوعة)، وجدول سجل الفواتير مع الفلتر.
    5. `#patients` (L325–L343): شريط البحث، زر تسجيل مريض، وجدول المرضى بـ 7 أعمدة.
    6. `#rfid` (L345–L387): حالة القارئ، اختيار المنفذ والاتصال/القطع، البحث اليدوي، صندوق نبض القلب `MAX30102`، وبطاقة نتيجة القراءة.
    7. `#reports` (L389–L431): حقل اختيار الشهر `#rep-month-input`، أزرار التحديث وتصدير CSV والطباعة (مخفية عند الطباعة بـ `.no-print`)، ترويسة الطباعة `.print-head`، 4 بطاقات إحصاء شهرية، مخطط وجدول أسابيع الشهر، وجدول أداء الأطباء للشهر.
    8. `#settings` (L433–L452): بيانات الجلسة الحالية (3 بطاقات)، وبطاقة إدارة المستخدمين (للمدير فقط).
- **النافذة المنبثقة `#modal-backdrop` (L458–L466)، الإشعار `#toast` (L468)، وتحميل `/app.js` (L470).**

## 2. ملف [app.css](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.css) (217 سطراً)
- **المتغيرات والأساسيات (L1–L13):** ألوان الهوية والظل و`.hidden`, `.mt-12`, `.sub-line`, `.row-sep`.
- **تسجيل الدخول (L15–L22):** توسيط Grid وخلفية متدرجة `radial-gradient`.
- **الهيكل الرئيسي والأزرار والبطاقات والجداول (L24–L138):** شبكة `.app` (`235px 1fr`)، شريط جانبي داكن `--navy`، بطاقات `.card`، أزرار `.primary/.soft/.danger`، جداول `.queue`، شارات `.pill`، وصندوق `.scanbox`.
- **المخططات والدائرة الحلقية (L140–L161):** `.chart`/`.bar` بالأعمدة المرنة، و`.pie`/`.pie-center`/`.legend-item` للدائرة المالية الحلقية.
- **النوافذ المنبثقة والإشعارات (L163–L176):** `.modal-backdrop`, `.modal`, `#toast`.
- **الاستجابة (`@media`, L178–L203):** كسرتا `1000px` و`700px`.
- **تنسيق الطباعة الرسمية (`@media print`, L205–L217):** إعداد ورقة `A4`، الحفاظ على الألوان بـ `print-color-adjust: exact`، إخفاء القائمة والأزرار، إظهار `.print-head`، ومنع انقسام البطاقات بـ `break-inside: avoid`.

## 3. ملف [app.js](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.js) (920 سطراً — من السطر 1 حتى السطر 920)

| القسم / الدالة | الأسطر | الشرح الدقيق لما تفعله |
|---|---|---|
| **الثوابت والحالة** (`TITLES`, `ROLE_LABELS`, `ROLE_PAGES`, `PRIORITY_META`, `APPT_STATUS`, `state`) | L1–L30 | تغليف IIFE، تعريف خرائط التسميات والصلاحيات والأولويات وحالة التطبيق المركزية. |
| **أدوات المساعدة والتنسيق** (`$`, `setText`, `rawVal`, `esc`, `fmtNum`, `fmtGender`, `initialChar`, `fmtTime`, `fmtDate`, `toast`) | L32–L60 | اختصار DOM، حماية XSS (`esc`), تنسيق الأرقام والتواريخ بالعربية (`Intl.NumberFormat('ar-EG')`)، وإظهار إشعارات Toast لمدة `2.8` ثانية. |
| **عميل الشبكة `api()` والنافذة `openModal/closeModal`** | L62–L91 | إرسال طلبات `fetch` مع توكن Bearer، معالجة `401` بتسجيل خروج تلقائي، وإدارة النافذة المنبثقة. |
| **الصلاحيات والتنقل** (`hasRole`, `allowedPages`, `PAGE_LOADERS`, `applyRoleVisibility`, `showPage`) | L92–L121 | إخفاء الصفحات والأزرار غير المصرح بها لكل دور، وتبديل اللوحات وتشغيل محمّل الصفحة المناسب. |
| **الدخول والخروج** (`#login-form`, `signOut`, `enterApp`) | L124–L170 | مصادقة المستخدم، حفظ التوكن، عرض التحية الصباحية/المسائية وتاريخ اليوم، وبدء استطلاع الهاردوير. |
| **استطلاع ESP32 المباشر** (`startDevicePolling`, `stopDevicePolling`, `pollDeviceState`, `updateDeviceIndicators`, `onLiveCardScanned`) | L173–L240 | استعلام `/api/device/state` كل `1.2s` (يتوقف عند إخفاء التبويب)، تحديث الشارات عند التغيير فقط (`lastDevKey`)، وتعبئة البطاقة الممسوحة تلقائياً في النافذة المفتوحة أو الاستقبال أو صفحة RFID. |
| **1. الرئيسية** (`loadDashboard`) | L243–L269 | جلب `/api/dashboard` و`/api/queue/today` بالتوازي وعرض البطاقات وأول 6 مراجعين. |
| **2. الاستقبال** (`loadReception`, `setReceptionPatient`, `updateReceptionVisitCard`, `receptionLookup`, `renderReceptionQueue` + أحداث التسجيل والاستدعاء والإلغاء) | L272–L389 | تحميل الأطباء والمرضى والطابور بالتوازي، بحث متسلسل (RFID ← رقم ملف ← اسم)، تسجيل الوصول، استدعاء التالي، وإلغاء الموعد. |
| **3. الطبيب** (`loadDoctor`, `renderDoctorQueue`, `selectDoctorAppointment` + إكمال المعاينة) | L395–L463 | دمج الطابور ومواعيد اليوم بدون تكرار (`Set`)، تعطيل الحقول للمواعيد المكتملة، وإرسال التشخيص والوصفة لإكمال المعاينة وإصدار الفاتورة. |
| **4. المالية** (`loadFinance`, `renderBarChart`, `renderFinancePie` + الدفع وفاتورة جديدة) | L466–L554 | عرض بطاقات المالية، رسم الأعمدة الأسبوعية والدائرة الحلقية `conic-gradient`، تسجيل الدفع، ونافذة إنشاء فاتورة جديدة. |
| **5. المرضى** (`loadPatients`, `openPatientModal`, `openPatientProfileModal` + البحث والحذف المؤكَّد) | L557–L675 | البحث، إضافة/تعديل مريض (مع تحويل اختياري مباشر لطبيب)، عرض الملف الطبي والمالي الكامل، وتأكيد `window.confirm` قبل الحذف. |
| **6. قارئ RFID** (`loadRfidPage`, `refreshSerialPorts`, `rfidLookup`, `openLinkRfidModal` + اتصال/قطع/حفظ النبض) | L678–L763 | تحديث منافذ COM، الاتصال والقطع، عرض المريض المرتبط أو خيار تسجيل/ربط البطاقة (`{ ...p, rfidUid }`)، وحفظ نبض القلب (`POST /api/vitals`). |
| **7. التقارير الشهرية** (`currentMonthStr`, `fmtMonthLabel`, `loadReports`, `exportReportCsv` + أحداث الشهر والطباعة والتصدير) | L766–L851 | جلب `/api/reports/summary?month=`، عرض بطاقات الشهر ومخطط وجدول أسابيع الشهر وجدول أداء الأطباء، الطباعة عبر `window.print()`، وتصدير CSV بترميز `UTF-8 BOM (\uFEFF)`. |
| **8. الإعدادات والمستخدمون** (`loadSettings`, `openUserModal` + تعديل وتفعيل/إيقاف) | L853–L920 | عرض بيانات الجلسة، وللمدير إدارة المستخدمين مع إظهار حقلي التخصص والأجرة للطبيب فقط (`syncDocFields`) وتبديل تفعيل/إيقاف الحساب — حتى السطر الأخير `})();` (L920). |
