# السلسلة التفصيلية سطراً بسطر (النسخة النهائية المحدّثة) — المجلد 4: الواجهة الأمامية الكاملة (`HTML5 + CSS3 + Vanilla JS`)

> [!NOTE]
> هذا هو **المجلد 4 من 4**، يغطي **الملفات 36–38 من أصل 38** داخل `src/main/resources/web/` سطراً بسطر (إجمالي **1,609 أسطر** بحجم ~**95 KB** فقط!): **[index.html](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/index.html)** (472 سطراً)، **[app.css](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.css)** (217 سطراً)، و**[app.js](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.js)** (920 سطراً) — محدثاً بالكامل بعد الدائرة المالية الحلقية، التقارير الشهرية القابلة للطباعة A4 وتصدير Excel، وتقليص الكود!

---

## لماذا واجهة Web محلية (`Vanilla HTML/CSS/JS`) بدل Java Swing أو React؟
1. **بدل Java Swing / JavaFX:** المتصفح (Edge/Chrome بوضع `--app=`) يمنحنا دعماً فائقاً للعربية RTL، وتصميماً طبياً متجاوباً، وطباعة رسمية مثالية بـ `@media print` على ورق A4 بدون تعقيد مكتبات PDF العربية في Java.
2. **بدل React / Angular / Bootstrap:** لا نحتاج `Node.js` أو `npm` أو `node_modules` بمئات الميغابايت ولا خطوة Build؛ كل الواجهة الكاملة بـ 30 أيقونة SVG مدمجة تعمل **100% أوفلاين** بحجم **~95 KB** وسرعة فتح لحظية!

---

## الملف 36: [index.html](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/index.html) (472 سطراً)

- **`L1–L8` (الترويسة)**: `<!doctype html>`، `<html lang="ar" dir="rtl">` (تضبط اتجاه كل الجداول والنماذج تلقائياً من اليمين لليسار)، `charset="utf-8"`، `viewport`، وربط `/app.css`.
- **شمعنى SPA (صفحة واحدة بـ 8 `<section class="panel">`) ومو 8 ملفات HTML منفصلة؟** لأن التنقل يصبح فورياً بدون إعادة تحميل، والأهم أن **جلسة الدخول (`state.token`) والاتصال الحي بقارئ RFID (`pollTimer`) لا ينقطعان** عند التنقل بين الشاشات!
- **`L11–L33` (`#login-view`)**: نموذج `#login-form` (`#login-username` و`#login-password` مع `autocomplete` و`required`)، ومربع الخطأ `#login-error.hidden` (`L22`).
- **`L35–L86` (`#app-view` و`<aside class="sidebar">`)**:
  - `L44–L77` (`#nav`): 8 أزرار تنقل بسمة **`data-page="..."`** مع أيقونات **Inline SVG** (`stroke="currentColor"` لتعمل 100% أوفلاين).
  - `L78–L85` (`.user`): بطاقة المستخدم الحالي (`#user-avatar`, `#user-fullname`, `#user-role-label`, `#logout-btn`).
- **`L89–L97` (`.topline` داخل `<main class="main">`)**: مسار التصفح `#crumb`، شارة «النظام متصل»، وزر التحديث `#refresh-btn` (`L93–L95`) بأيقونة أسهم التحديث الدائرية (`L94`).
- **اللوحات الثمانية (`section.panel`)**:
  1. **`#dashboard` (`L99–L156` — تحمل `.show` افتراضياً)**: التحية `#dash-greeting` والتاريخ، 4 بطاقات KPI (`.grid.stats`), جدول طابور الانتظار `#dash-queue-body` + بطاقة قارئ RFID الحية، و5 أزرار وصول سريع `#dash-quick` (`data-go`).
  2. **`#reception` (`L158–L230`)**: أزرار `#rec-call-next-btn` و`#rec-new-patient-btn`، وعمودان `.formgrid`: نموذج التسجيل (`.scanbox`، البحث، قوائم المريض والطبيب والأولوية، ملاحظات) مقابل بطاقات المريض والزيارة وجدول طابور اليوم `#rec-queue-body`.
  3. **`#doctor` (`L232–L265`)**: طابور اليوم `#doc-queue-body` + بطاقة المعاينة (`#doc-appt-badge`, بيانات المريض، `#doc-diagnosis`, `#doc-rx-notes`, و`#doc-complete-btn`).
  4. **`#finance` (`L267–L320`)**: 3 بطاقات مالية (`#fin-rev-today`, `#fin-unpaid`, `#fin-paid`)، مخطط الإيرادات الأسبوعية `#fin-weekly-chart`، و**مخطط الدائرة الحلقية الجديد «حالة الفواتير» (`L293–L304`)** (`#fin-pie` وبداخله `.pie-center` يعرض `#fin-pie-total` + «إجمالي الفواتير» + `#fin-legend`)، وجدول سجل الفواتير بـ **7 أعمدة** (`L316`: بعد حذف عمود `النوع` المتكرر) مع فلتر `#fin-filter-select`.
  5. **`#patients` (`L322–L339`)**: بحث `#pat-search-input`، زر تسجيل مريض، وجدول `#pat-body` بـ 7 أعمدة.
  6. **`#rfid` (`L341–L385`)**: حالة القارئ، اختيار منفذ COM وتحديث/اتصال/قطع، بحث يدوي، صندوق نبض القلب `.hr-box` (`#rfid-hr-value` + `#rfid-save-hr-btn`)، ونتيجة القراءة (`#rfid-open-profile-btn.hidden` المخفي حتى تُمسح بطاقة صالحة).
  7. **`#reports` (`L387–L428` — التقارير الشهرية القابلة للطباعة والتصدير!)**:
     - `L391–L396` (`.head-actions.no-print` — تختفي عند الطباعة!): حقل اختيار الشهر **`<input type="month" id="rep-month-input">`** (`L392`)، أزرار التحديث (`#rep-refresh-btn`)، تصدير Excel (`#rep-csv-btn`)، وطباعة التقرير (`#rep-print-btn`).
     - `L398–L401` (`.print-head` — تظهر عند الطباعة فقط!): عنوان الشهر `#rep-print-title` وبيانات الإصدار `#rep-meta`.
     - `L402–L407`: 4 بطاقات شهرية (`#rep-patients`, `#rep-appts` + `#rep-completed-sub`, `#rep-paid`, `#rep-unpaid`).
     - `L408–L420`: مخطط حركة المواعيد خلال الشهر (`#rep-month-badge`, `#rep-weekly-chart`) + جدول الملخص الأسبوعي للشهر (`#rep-daily-body`: الأسبوع، الأيام، المواعيد، الإيرادات).
     - `L421–L427`: جدول أداء الأطباء خلال الشهر (`#rep-doc-count`, `#rep-doctors-body`).
  8. **`#settings` (`L430–L452`)**: زر تسجيل الخروج، بيانات الجلسة في **3 أعمدة متناسقة `.details.details-3`** (`L438–L442`: اسم المستخدم، الاسم الكامل، الدور — بعد حذف بطاقة «اتجاه الواجهة» غير المهمة)، وبطاقة إدارة المستخدمين `#set-users-card.hidden` للمدير فقط.
- **`L458–L472`**: النافذة المنبثقة الموحّدة `#modal-backdrop` (`L458–L466`), الإشعار `#toast` (`L468`), وتحميل `<script src="/app.js"></script>` في النهاية (`L470`) لضمان جاهزية الـ DOM.

---

## الملف 37: [app.css](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.css) (217 سطراً — مضغوط ونظيف مع ورقة طباعة A4!)

- **`L1–L5` (`:root`)**: 11 متغير تصميم لهوية «عيادتي» (`--navy`, `--teal`, `--paper`, `--white`, `--ink`, `--muted`, `--line`, `--green`, `--amber`, `--red`, `--shadow`) — تغيير متغير واحد يغيّر النظام بالكامل.
- **`L6–L13`**: `* { box-sizing: border-box; }`، خط النظام العربي `'Cairo', 'Segoe UI', Tahoma, sans-serif`، وفئات مساعدة `.hidden`, `.mt-12`, `.sub-line`, `.row-sep`.
- **`L15–L58` (شاشة الدخول وهيكل التطبيق)**:
  - `.login-wrap` بتوسيط `display: grid; place-items: center` وتدرج `radial-gradient` (`L16`).
  - **حيلة RTL مع Grid (`L25–L46`)**: `.app` يضبط `grid-template-columns: 235px 1fr; direction: ltr;` بينما `.sidebar` (`L26`) و`.main` (`L46`) لهما `direction: rtl;` لتثبيت الشريط الجانبي بدقة وبقاء المحتوى عربياً بالكامل.
- **`L60–L136`**: الأزرار (`.primary`, `.soft`, `.danger`, `.btn-sm`) + `.month-input` (`L69–L70`), شبكات البطاقات (`.stats`، `.finance-stats`، `.columns`، `.doctor-grid`، `.formgrid`)، الجداول `.queue`، الشارات `.pill`، `.reader`، `.quick` (5 أعمدة)، `.panel/.panel.show`، `.scanbox`، و`.details/.details-3`.
- **`L138–L157` (المخططات والدائرة الحلقية بـ CSS نقي بدون Chart.js!)**:
  - `L139–L144`: `.chart` و`.bar` بأعمدة Flexbox مع تلوين متناوب `:nth-child(2n)` (`L141`) وانتقال ناعم `transition: height .25s ease`.
  - **`L146–L157` (الدائرة الحلقية `.pie` + `.pie-center` + `.legend-item`)**: دائرة `148px` تتلوّن ديناميكياً بـ `conic-gradient` وبداخلها قرص أبيض `.pie-center` (`96px`) يعرض إجمالي الفواتير، وبجانبها بطاقات `.legend-item` مرتبة للنسبة والمبلغ!
- **`L159–L171`**: `.hr-box`, `.print-head { display: none; }` (`L163`), `.modal-backdrop` (`z-index: 20`), `#toast` (`z-index: 30`).
- **`L173–L202` (التجاوب `@media`)**:
  - `<= 1000px` (`L174–L181`): الشريط الجانبي `190px`، `.stats` عمودين، `.quick` 3 أعمدة، `.doctor-grid` عمود واحد نظيف (بعد إصلاح قاعدة البقايا القديمة!).
  - `<= 700px` (`L182–L202`): الشريط الجانبي يصبح شريطاً علوياً مثبتاً (`position: sticky`) بتمرير أفقي، وتختفي العناصر الثانوية وتتحول الشبكات لعمود واحد.
- **`L204–L217` (ورقة الطباعة الرسمية `@media print` — ليش CSS print بدل iText PDF؟)**:
  - `L206`: `@page { size: A4; margin: 14mm; }`.
  - `L207`: `-webkit-print-color-adjust: exact; print-color-adjust: exact;` (للحفاظ على ألوان المخططات والشارات عند الطباعة!).
  - `L208`: إخفاء `.sidebar, .topline, .footer-note, .no-print, .page-head, .modal-backdrop, #toast`.
  - `L211–L216`: إظهار `.print-head`، وإضافة `break-inside: avoid` على `.card` (`L214`) لمنع انقسام البطاقات بين صفحتين، وضبط `.stats` (4 أعمدة) و`.columns` (عمودين).

---

## الملف 38: [app.js](file:///c:/Users/krar9/OneDrive/Desktop/java%20project/src/main/resources/web/app.js) (920 سطراً — النسخة المختصرة والحديثة)

### البنية العامة والثوابت والحالة (`L1–L30`)
- **`L1` و`L920`**: `(() => { ... })();` — **IIFE** تعزل كل المتغيرات والدوال عن النطاق العام `window` (تعادل `private` في Java).
- **`L2–L23`**: 5 خرائط ثوابت (`TITLES`, `ROLE_LABELS`, `ROLE_PAGES`, `PRIORITY_META`, `APPT_STATUS` — بعد حذف `INV_TYPE`!).
- **`L25–L30` (`state` — 17 خاصية)**: `token`, `user`, `page`, `pollTimer`, `polling`, `rfidSeq`, `hrSeq`, `lastBpm`, `lastDevKey`, `doctors`, `patientsCache`, `recPatient`, `docAppts`, `docSelectedAppt`, `rfidPatient`, `usersCache`, و**`lastReport`** (المصدر لتصدير CSV).

### الأدوات المساعدة والأمان والشبكة (`L32–L121`)
- **`L32–L50`**: `$`, `setText` (تحديث نصي آمن ضد null), `rawVal`, **`esc(v)` (`L35–L36` — خط الدفاع الأول ضد ثغرة XSS** بتحويل `& < > " '` قبل أي حقن في `innerHTML`), `numFmt` (`Intl.NumberFormat('ar-EG')`), `fmtNum`, `fmtGender`, `initialChar`, `fmtTime`, `fmtDate`.
- **`L52–L60` (`toast`)**: يعرض `#toast` لمدة `2800ms` مع `clearTimeout` لمنع تعارض الإشعارات المتتالية.
- **`L62–L77` (`async function api`)**: يضيف `Authorization: Bearer ${state.token}`، يقرأ الرد بـ `res.text()` ثم `JSON.parse` بأمان، وعند `401` ينادي `signOut(..., false)` تلقائياً.
- **`L79–L90`**: `openModal`, `closeModal`, وإغلاق عند النقر خارج النافذة.
- **`L92–L121`**: `hasRole(...roles)`, `allowedPages()`, `PAGE_LOADERS` (خريطة توجيه نظيفة بدل سلسلة `else if`), `applyRoleVisibility()` (باستخدام `new Set` لزمن `O(1)`), `showPage(id)`، و**Event Delegation** على `#nav` (`L119`) عبر `e.target.closest('[data-page]')`.

### الدخول والخروج والاستطلاع الحي للـ ESP32 (`L123–L239`)
- **`L124–L171`**: `#login-form` (تعطيل الزر أثناء الطلب لمنع النقر المزدوج)، `signOut(message, callApi)` (دالة موحّدة نظيفة بدل دالتين مكررتين!)، و`enterApp()` (تحية صباحية/مسائية، تاريخ عربي، تطبيق الصلاحيات، فتح الداشبورد، وبدء `startDevicePolling()`).
- **`L174–L222`**: `startDevicePolling()` (`setInterval` كل `1200ms`)، `pollDeviceState()` (بـ 3 حمايات ذكية: `!state.token || state.polling || document.hidden` ومقارنة `rfidSeq`/`heartRateSeq`)، و`updateDeviceIndicators(dev)` (تحديث DOM فقط عند تغيّر `lastDevKey`).
- **`L224–L239` (`onLiveCardScanned(uid)` — التوجيه السياقي الذكي!)**:
  1. يملأ `#rfid-manual-input`.
  2. **إذا كانت نافذة مريض مفتوحة وبها `#pf-rfid` (`L226–L231`)**: يعبّئ حقل بطاقة RFID تلقائياً مع `toast` ويعود!
  3. إذا كان المستخدم في شاشة الاستقبال (`L232–L234`): يبحث عن المريض فوراً لتسجيل وصوله.
  4. غير ذلك (`L235–L238`): يبحث في شاشة RFID ويعرض إشعاراً.

### الشاشات الثمانية سطراً بسطر (`L241–L920`)
1. **الرئيسية (`L242–L266` — `loadDashboard`)**: تجلب `/api/dashboard` و`/api/queue/today` بالتوازي بـ `Promise.all`، وتكيّف البطاقة الرابعة وزر «عرض الكل» حسب الدور، وتعرض أول 6 مراجعين.
2. **الاستقبال (`L269–L388`)**: `loadReception` (`Promise.all` لـ 3 مسارات)، `setReceptionPatient` (يعيد شارة الحالة إلى `بانتظار التسجيل` عند تغيير المريض)، `receptionLookup` (بحث متدرج 3 مستويات: RFID ← رقم ملف `/^\d+$/` ← نص `?q=` مع `encodeURIComponent`), `renderReceptionQueue`، وأحداث تسجيل الوصول (`checkIn: true`) واستدعاء التالي وإلغاء الموعد (`[data-cancel-appt]`).
3. **الطبيب (`L391–L463`)**: `loadDoctor` (يدمج الطابور ومواعيد اليوم دون تكرار عبر `Set` ويستبعد `CANCELLED`)، `renderDoctorQueue`، و**`selectDoctorAppointment` (`L418–L444`) الذي يقفل حقول الإدخال وزر الحفظ تلقائياً عند اختيار موعد `COMPLETED`** (`L421–L425`)، وحدث `#doc-complete-btn` (`L452–L463`).
4. **المالية (`L466–L551`)**: `loadFinance` (جدول 7 أعمدة بدون «النوع»)، **`renderBarChart` (`L493–L505`)** (مشتركة بين المالية والتقارير وتدعم `r.label` لأسابيع الشهر و`r.date` لأيام الأسبوع مع `Math.max(1, ...)` لمنع القسمة على صفر)، و**`renderFinancePie` (`L507–L517`)** (دائرة `conic-gradient` للمدفوعة `#168393` مقابل غير المدفوعة `#e7a747` وإجمالي الفواتير في `#fin-pie-total`)، والدفع ونافذة فاتورة جديدة (`L525–L551`).
5. **المرضى (`L554–L675`)**: `loadPatients`، `openPatientModal` (مع تحويل مباشر اختياري لطبيب عند الإنشاء)، `openPatientProfileModal` (السجل الشامل بـ Destructuring)، وأحداث الجدول بـ Event Delegation مع **تأكيد `window.confirm(...)` قبل الحذف النهائي (`L673`)** لحماية بيانات المريض!
6. **قارئ RFID (`L678–L765`)**: `loadRfidPage`, `refreshSerialPorts`, `rfidLookup` (وعند عدم وجود مريض للبطاقة يعرض للمدير والاستقبال زري «تسجيل مريض جديد بهذه البطاقة» و«ربط البطاقة بمريض حالي»)، **`openLinkRfidModal` (`L722–L745`)** (يستخدم Spread **`{ ...p, rfidUid: uid }`** في `L739` لربط البطاقة بأقل كود!)، والاتصال/القطع وحفظ نبض القلب (`POST /api/vitals`).
7. **التقارير الشهرية (`L768–L851`)**:
   - `currentMonthStr()` (`L768–L771`: ينتج `YYYY-MM` بـ `padStart(2, '0')`) و`fmtMonthLabel(ym)` (`L772–L775`: اسم الشهر والسنة بالعربية).
   - `loadReports()` (`L777–L816`): يجلب `/api/reports/summary?month=...`، يحفظه في `state.lastReport`، يحدّث ترويسة الطباعة والبطاقات الأربع ومخطط وجدول أسابيع الشهر وجدول أداء الأطباء.
   - **`exportReportCsv()` (`L818–L846`)**: يبني ملف CSV باقتباس RFC 4180 واستخدام Nullish Coalescing `??`، ويسبقه بـ **`'\uFEFF'` (UTF-8 BOM, `L839`)** حتى يقرأ Excel العربي الأسماء والعناوين سليمة 100% دون رموز مشوهة، ويحمّله عبر `Blob` + `URL.createObjectURL` ثم يحرّر الذاكرة بـ `URL.revokeObjectURL` (`L844`).
   - `L848–L851`: ربط تغيير الشهر `#rep-month-input`، التحديث، **`window.print()`** (`L850`)، وتصدير CSV (`L851`).
8. **الإعدادات والمستخدمون (`L854–L920`)**: `loadSettings`، و**`openUserModal` (`L876–L910`)** مع دالة **`syncDocFields` (`L892–L894`)** التي تخفي حقلي التخصص والأجرة لغير الأطباء تلقائياً، وأحداث التعديل والتفعيل/الإيقاف — حتى إغلاق الـ IIFE `})();` في `L920`.
