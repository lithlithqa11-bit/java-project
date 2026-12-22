(() => {
  const TITLES = {
    dashboard: 'الرئيسية',
    reception: 'الاستقبال',
    doctor: 'الطبيب',
    finance: 'المالية',
    patients: 'المرضى',
    rfid: 'قارئ RFID',
    reports: 'التقارير',
    settings: 'الإعدادات',
  };

  const ROLE_LABELS = {
    ADMIN: 'مدير النظام',
    RECEPTIONIST: 'موظف استقبال',
    DOCTOR: 'طبيب',
  };

  const ROLE_PAGES = {
    ADMIN: ['dashboard', 'reception', 'doctor', 'finance', 'patients', 'rfid', 'reports', 'settings'],
    RECEPTIONIST: ['dashboard', 'reception', 'finance', 'patients', 'rfid', 'settings'],
    DOCTOR: ['dashboard', 'doctor', 'rfid', 'settings'],
  };

  const PRIORITY_META = {
    EMERGENCY: { label: 'طارئ', cls: 'p-red' },
    URGENT: { label: 'مستعجل', cls: 'p-amber' },
    NORMAL: { label: 'اعتيادي', cls: 'p-green' },
  };

  const APPT_STATUS = {
    SCHEDULED: { label: 'مجدول', cls: 'p-blue' },
    WAITING: { label: 'بانتظار الدخول', cls: 'p-amber' },
    IN_PROGRESS: { label: 'قيد المعاينة', cls: 'p-green' },
    COMPLETED: { label: 'مكتمل', cls: 'p-green' },
    CANCELLED: { label: 'ملغى', cls: 'p-red' },
  };

  const INV_TYPE = {
    CONSULTATION: 'استشارة',
    TREATMENT: 'وصفة الطبيب',
    OTHER: 'أخرى',
  };

  const state = {
    token: null,
    user: null,
    page: 'dashboard',
    pollTimer: null,
    polling: false,
    rfidSeq: 0,
    hrSeq: 0,
    lastBpm: null,
    lastDevKey: '',
    device: { connected: false, port: null, status: 'DISCONNECTED' },
    doctors: [],
    patientsCache: [],
    recPatient: null,
    docAppts: [],
    docSelectedAppt: null,
    rfidPatient: null,
    usersCache: [],
  };

  const $ = (id) => document.getElementById(id);

  function esc(val) {
    if (val === null || val === undefined || val === '') return '—';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function rawVal(val) {
    return val === null || val === undefined ? '' : String(val);
  }

  const numFmt = new Intl.NumberFormat('ar-EG');
  function fmtNum(n) {
    const num = Number(n || 0);
    return Number.isFinite(num) ? numFmt.format(Math.round(num)) : '0';
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return esc(iso);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return esc(iso);
    return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  }

  function initialChar(name) {
    const s = (name || 'م').trim();
    return s ? s.charAt(0) : 'م';
  }

  let toastTimer = null;
  function toast(msg, isError = false) {
    const el = $('toast');
    el.textContent = msg;
    el.className = isError ? 'err' : '';
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2800);
  }

  async function api(method, path, body = null, { silent = false } = {}) {
    const headers = { Accept: 'application/json' };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    if (body !== null) headers['Content-Type'] = 'application/json; charset=utf-8';
    const res = await fetch(path, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) {
      if (res.status === 401 && state.token) {
        forceSignOut('انتهت الجلسة. سجل الدخول مجدداً.');
      }
      const msg = (data && data.error) || `فشل الطلب (${res.status})`;
      if (!silent) toast(msg, true);
      throw new Error(msg);
    }
    return data;
  }

  function openModal(title, html, onReady) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = html;
    $('modal-backdrop').classList.remove('hidden');
    if (onReady) onReady();
  }

  function closeModal() {
    $('modal-backdrop').classList.add('hidden');
    $('modal-body').innerHTML = '';
  }

  $('modal-close').addEventListener('click', closeModal);
  $('modal-backdrop').addEventListener('click', (e) => {
    if (e.target === $('modal-backdrop')) closeModal();
  });

  function hasRole(...roles) {
    return state.user && roles.includes(state.user.role);
  }

  function allowedPages() {
    return (state.user && ROLE_PAGES[state.user.role]) || ['dashboard', 'settings'];
  }

  function applyRoleVisibility() {
    const allowed = new Set(allowedPages());
    document.querySelectorAll('#nav button[data-page]').forEach((btn) => {
      btn.classList.toggle('hidden', !allowed.has(btn.dataset.page));
    });
    document.querySelectorAll('#dash-quick button[data-go]').forEach((btn) => {
      btn.classList.toggle('hidden', !allowed.has(btn.dataset.go));
    });
    const canNewPat = hasRole('ADMIN', 'RECEPTIONIST');
    $('rec-new-patient-btn').classList.toggle('hidden', !canNewPat);
    $('pat-new-btn').classList.toggle('hidden', !canNewPat);
    $('set-users-card').classList.toggle('hidden', !hasRole('ADMIN'));
    $('rfid-open-profile-btn').classList.toggle('hidden', !hasRole('ADMIN', 'RECEPTIONIST', 'DOCTOR'));
    $('rfid-save-hr-btn').classList.toggle('hidden', !hasRole('ADMIN', 'RECEPTIONIST', 'DOCTOR'));
  }

  function showPage(id) {
    const allowed = allowedPages();
    if (!allowed.includes(id)) id = allowed[0] || 'dashboard';
    state.page = id;
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('show', p.id === id));
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.page === id));
    $('crumb').textContent = TITLES[id] || id;
    refreshCurrentPage();
  }

  function refreshCurrentPage() {
    const p = state.page;
    if (p === 'dashboard') loadDashboard();
    else if (p === 'reception') loadReception();
    else if (p === 'doctor') loadDoctor();
    else if (p === 'finance') loadFinance();
    else if (p === 'patients') loadPatients();
    else if (p === 'rfid') loadRfidPage();
    else if (p === 'reports') loadReports();
    else if (p === 'settings') loadSettings();
  }

  document.getElementById('nav').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]');
    if (btn) showPage(btn.dataset.page);
  });
  document.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => showPage(btn.dataset.go));
  });
  $('refresh-btn').addEventListener('click', () => {
    refreshCurrentPage();
    toast('تم تحديث البيانات');
  });

  // Login / Logout
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('login-error');
    errBox.classList.add('hidden');
    const btn = $('login-submit');
    btn.disabled = true;
    try {
      const data = await api('POST', '/api/login', {
        username: $('login-username').value.trim(),
        password: $('login-password').value,
      }, { silent: true });
      state.token = data.access_token;
      state.user = data.user;
      $('login-password').value = '';
      enterApp();
    } catch (err) {
      errBox.textContent = err.message || 'تعذر تسجيل الدخول.';
      errBox.classList.remove('hidden');
    } finally {
      btn.disabled = false;
    }
  });

  async function signOut() {
    const tok = state.token;
    stopDevicePolling();
    state.token = null;
    state.user = null;
    if (tok) {
      fetch('/api/logout', { method: 'POST', headers: { Authorization: `Bearer ${tok}` } }).catch(() => {});
    }
    $('app-view').classList.add('hidden');
    $('login-view').classList.remove('hidden');
  }

  function forceSignOut(message) {
    stopDevicePolling();
    state.token = null;
    state.user = null;
    $('app-view').classList.add('hidden');
    $('login-view').classList.remove('hidden');
    if (message) {
      $('login-error').textContent = message;
      $('login-error').classList.remove('hidden');
    }
  }

  $('logout-btn').addEventListener('click', signOut);
  $('settings-logout-btn').addEventListener('click', signOut);

  function enterApp() {
    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');
    const name = state.user.fullName || state.user.username;
    $('user-fullname').textContent = name;
    $('user-role-label').textContent = ROLE_LABELS[state.user.role] || state.user.role;
    $('user-avatar').textContent = initialChar(name);
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'صباح الخير' : 'مساء الخير';
    $('dash-greeting').textContent = `${greet}، ${name.split(' ')[0]}`;
    $('dash-date-btn').textContent = new Date().toLocaleDateString('ar-EG', {
      weekday: 'long', day: 'numeric', month: 'long',
    });
    applyRoleVisibility();
    showPage('dashboard');
    startDevicePolling();
  }

  // Device / ESP32 background polling
  function startDevicePolling() {
    stopDevicePolling();
    pollDeviceState();
    state.pollTimer = setInterval(pollDeviceState, 1200);
  }

  function stopDevicePolling() {
    if (state.pollTimer) {
      clearInterval(state.pollTimer);
      state.pollTimer = null;
    }
    state.polling = false;
  }

  async function pollDeviceState() {
    if (!state.token || state.polling || document.hidden) return;
    state.polling = true;
    try {
      const s = await api('GET', '/api/device/state', null, { silent: true });
      state.device = s || { connected: false, status: 'DISCONNECTED' };
      updateDeviceIndicators(state.device);
      if (s && (s.rfidSeq || 0) > state.rfidSeq) {
        state.rfidSeq = s.rfidSeq;
        if (s.lastRfid) onLiveCardScanned(s.lastRfid);
      }
      if (s && (s.heartRateSeq || 0) > state.hrSeq) {
        state.hrSeq = s.heartRateSeq;
        if (s.lastHeartRate !== null && s.lastHeartRate !== undefined) {
          state.lastBpm = s.lastHeartRate;
          $('rfid-hr-value').textContent = `${fmtNum(state.lastBpm)} BPM`;
        }
      }
    } catch {
      // Ignore silent poll errors
    } finally {
      state.polling = false;
    }
  }

  function updateDeviceIndicators(dev) {
    const ok = Boolean(dev && dev.connected);
    const portLabel = ok ? (dev.port || 'ESP32') : 'غير متصل';
    const statusText = (dev && dev.status) || '';
    const key = `${ok}|${portLabel}|${statusText}`;
    if (key === state.lastDevKey) return;
    state.lastDevKey = key;
    $('dash-rfid-port').textContent = ok ? portLabel : 'الجهاز';
    $('dash-rfid-title').textContent = ok ? 'متصل' : 'غير متصل';
    $('dash-rfid-sub').textContent = ok ? 'جاهز لقراءة البطاقة' : 'افتح صفحة قارئ RFID للاتصال';
    $('dash-rfid-badge').className = `connected ${ok ? '' : 'is-off'}`;
    $('dash-rfid-dot').className = `dot ${ok ? '' : 'offline'}`;
    $('dash-rfid-badge-text').textContent = ok ? 'يعمل بصورة طبيعية' : (dev.status || 'بانتظار الاتصال');

    $('rfid-card-title').textContent = ok ? 'القارئ جاهز' : 'القارئ غير متصل';
    $('rfid-card-sub').textContent = ok ? 'قرّب البطاقة لعرض بيانات المريض' : 'اختر المنفذ واضغط اتصال ثم قرّب البطاقة';
    $('rfid-status-pill').className = `connected ${ok ? '' : 'is-off'}`;
    $('rfid-status-dot').className = `dot ${ok ? '' : 'offline'}`;
    $('rfid-status-text').textContent = ok ? `متصل (${portLabel}) • ${dev.status || ''}` : 'غير متصل';
  }

  async function onLiveCardScanned(uid) {
    $('rfid-manual-input').value = uid;
    const modalRfidInput = $('pf-rfid');
    if (modalRfidInput && !$('modal-backdrop').classList.contains('hidden')) {
      modalRfidInput.value = uid;
      toast(`تم تعبئة رمز البطاقة ${uid}`);
      return;
    }
    if (state.page === 'reception') {
      $('rec-lookup-input').value = uid;
      await receptionLookup(uid, true);
    } else {
      await rfidLookup(uid, true);
      if (state.page !== 'rfid') {
        toast(`تم مسح البطاقة ${uid}`);
      }
    }
  }

  // 1. Dashboard
  async function loadDashboard() {
    try {
      const d = await api('GET', '/api/dashboard');
      $('stat-patients').textContent = fmtNum(d.patients);
      $('stat-doctors').textContent = fmtNum(d.doctorsCount);
      $('stat-second-label').textContent = 'المرضى المنتظرون';
      $('stat-waiting').textContent = fmtNum(d.waitingCount);
      $('stat-waiting-sub').textContent = `${fmtNum(d.urgentWaitingCount)} حالات أولوية`;
      if (d.revenueToday !== undefined) {
        $('stat-fourth-label').textContent = 'إيرادات اليوم';
        $('stat-revenue').textContent = fmtNum(d.revenueToday);
        $('stat-fourth-sub').textContent = 'دينار عراقي';
      } else {
        $('stat-fourth-label').textContent = 'مواعيد اليوم';
        $('stat-revenue').textContent = fmtNum(d.appointmentsToday);
        $('stat-fourth-sub').textContent = 'زيارة مسجلة اليوم';
      }
      $('dash-table-title').textContent = 'قائمة انتظار المرضى';
      $('dash-view-all-btn').dataset.go = hasRole('DOCTOR') ? 'doctor' : 'reception';
      $('dash-table-head').innerHTML = '<tr><th>المريض</th><th>الأولوية</th><th class="hide-mobile">رقم الملف</th><th>وقت الوصول</th></tr>';
      const q = await api('GET', '/api/queue/today');
      $('dash-queue-body').innerHTML = q.length
        ? q.slice(0, 6).map((a) => {
            const pr = PRIORITY_META[a.priority] || PRIORITY_META.NORMAL;
            return `<tr>
              <td><div class="patient"><span class="initial">${esc(initialChar(a.patientName))}</span>${esc(a.patientName)}</div></td>
              <td><span class="pill ${pr.cls}">${esc(pr.label)}</span></td>
              <td class="hide-mobile">${fmtNum(a.patientId)}</td>
              <td>${fmtTime(a.checkedInAt || a.appointmentTime)}</td>
            </tr>`;
          }).join('')
        : '<tr><td colspan="4" class="empty-note">لا يوجد مراجعون في طابور اليوم.</td></tr>';
    } catch {
      // handled in api()
    }
  }

  // 2. Reception
  async function loadReception() {
    try {
      const [doctors, patients, queue] = await Promise.all([
        api('GET', '/api/doctors'),
        api('GET', '/api/patients'),
        api('GET', '/api/queue/today'),
      ]);
      state.doctors = doctors;
      state.patientsCache = patients;
      const prevDoc = $('rec-doctor-select').value;
      $('rec-doctor-select').innerHTML = doctors.length
        ? doctors.map((d) => `<option value="${d.id}">${esc(d.name)}${d.specialty ? ' — ' + esc(d.specialty) : ''}</option>`).join('')
        : '<option value="">لا يوجد أطباء</option>';
      if (prevDoc && doctors.some((d) => String(d.id) === prevDoc)) {
        $('rec-doctor-select').value = prevDoc;
      }
      $('rec-patient-select').innerHTML = '<option value="">— اختر مريضاً —</option>' +
        patients.map((p) => `<option value="${p.id}">${esc(p.fullName)} (#${p.id})${p.rfidUid ? ' • ' + esc(p.rfidUid) : ''}</option>`).join('');
      if (state.recPatient) {
        $('rec-patient-select').value = String(state.recPatient.id);
      }
      updateReceptionVisitCard();
      renderReceptionQueue(queue);
    } catch {
      // handled
    }
  }

  function setReceptionPatient(p) {
    state.recPatient = p;
    $('rec-p-name').textContent = p ? p.fullName : '—';
    $('rec-p-id').textContent = p ? `#${p.id}` : '—';
    $('rec-p-phone').textContent = p && p.phone ? p.phone : '—';
    const g = p && p.gender ? (p.gender === 'Male' ? 'ذكر' : p.gender === 'Female' ? 'أنثى' : p.gender) : '';
    const ageText = p && p.age !== null && p.age !== undefined ? `${p.age} سنة` : '';
    $('rec-p-age').textContent = [ageText, g].filter(Boolean).join(' / ') || '—';
    if (p) {
      $('rec-patient-select').value = String(p.id);
      $('rec-scan-title').textContent = p.fullName;
      $('rec-scan-sub').textContent = `ملف #${p.id}${p.rfidUid ? ' • RFID: ' + p.rfidUid : ''}`;
    } else {
      $('rec-scan-title').textContent = 'امسح بطاقة RFID';
      $('rec-scan-sub').textContent = 'ضع البطاقة قرب القارئ أو أدخل رمز البطاقة / رقم الملف';
    }
    updateReceptionVisitCard();
  }

  function updateReceptionVisitCard() {
    const docId = Number($('rec-doctor-select').value);
    const doc = state.doctors.find((d) => d.id === docId);
    $('rec-v-time').textContent = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    $('rec-v-doctor').textContent = doc ? doc.name : '—';
    $('rec-v-spec').textContent = (doc && doc.specialty) || 'العيادة العامة';
  }

  async function receptionLookup(raw, silent = false) {
    const q = (raw || $('rec-lookup-input').value).trim();
    if (!q) return;
    try {
      const p = await api('GET', `/api/rfid/${encodeURIComponent(q)}`, null, { silent: true });
      setReceptionPatient(p);
      return;
    } catch {
      // fallback to ID or search query
    }
    if (/^\d+$/.test(q)) {
      try {
        const p = await api('GET', `/api/patients/${q}`, null, { silent: true });
        setReceptionPatient(p);
        return;
      } catch {
        // fallback to search
      }
    }
    try {
      const list = await api('GET', `/api/patients?q=${encodeURIComponent(q)}`, null, { silent });
      if (list && list.length) {
        setReceptionPatient(list[0]);
      } else {
        setReceptionPatient(null);
        if (!silent) toast('لم يتم العثور على مريض مطابق.', true);
      }
    } catch {
      // handled
    }
  }

  function renderReceptionQueue(queue) {
    $('rec-queue-count').textContent = `${fmtNum(queue.length)} مراجعين`;
    $('rec-queue-body').innerHTML = queue.length
      ? queue.map((a) => {
          const pr = PRIORITY_META[a.priority] || PRIORITY_META.NORMAL;
          const st = APPT_STATUS[a.status] || APPT_STATUS.WAITING;
          return `<tr>
            <td><div class="patient"><span class="initial">${esc(initialChar(a.patientName))}</span><div>${esc(a.patientName)}<div style="font-size:9px;color:var(--muted);font-weight:400">${esc(a.doctorName)}</div></div></div></td>
            <td><span class="pill ${pr.cls}">${esc(pr.label)}</span></td>
            <td><span class="pill ${st.cls}">${esc(st.label)}</span></td>
            <td><button type="button" class="danger btn-sm" data-cancel-appt="${a.id}">إلغاء</button></td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="4" class="empty-note">الطابور فارغ حالياً.</td></tr>';
  }

  $('rec-lookup-btn').addEventListener('click', () => receptionLookup());
  $('rec-lookup-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); receptionLookup(); }
  });
  $('rec-patient-select').addEventListener('change', () => {
    const id = Number($('rec-patient-select').value);
    const p = state.patientsCache.find((x) => x.id === id) || null;
    setReceptionPatient(p);
  });
  $('rec-doctor-select').addEventListener('change', updateReceptionVisitCard);

  $('rec-checkin-btn').addEventListener('click', async () => {
    if (!state.recPatient) { toast('حدد المريض أولاً (امسح البطاقة أو اختره من القائمة).', true); return; }
    const doctorId = Number($('rec-doctor-select').value);
    if (!doctorId) { toast('اختر الطبيب المحوّل إليه.', true); return; }
    try {
      const created = await api('POST', '/api/appointments', {
        patientId: state.recPatient.id,
        doctorId,
        priority: $('rec-priority-select').value,
        reason: $('rec-notes-input').value.trim(),
        checkIn: true,
      });
      $('rec-notes-input').value = '';
      $('rec-v-status').innerHTML = '<span class="pill p-green">مسجل في الطابور</span>';
      toast(`تم تسجيل وصول ${created.patientName}`);
      const queue = await api('GET', '/api/queue/today');
      renderReceptionQueue(queue);
    } catch {
      // handled
    }
  });

  $('rec-call-next-btn').addEventListener('click', async () => {
    try {
      const next = await api('POST', '/api/queue/next');
      if (next) toast(`استدعاء المراجع: ${next.patientName} • ${next.doctorName}`);
      else toast('لا يوجد مراجعون بانتظار الدخول.');
      const queue = await api('GET', '/api/queue/today');
      renderReceptionQueue(queue);
    } catch {
      // handled
    }
  });

  $('rec-queue-body').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-cancel-appt]');
    if (!btn) return;
    const id = btn.dataset.cancelAppt;
    try {
      await api('POST', `/api/appointments/${id}/cancel`);
      toast('تم إلغاء الموعد');
      renderReceptionQueue(await api('GET', '/api/queue/today'));
    } catch {
      // handled
    }
  });

  $('rec-new-patient-btn').addEventListener('click', () => openPatientModal(null, (created) => {
    setReceptionPatient(created);
    loadReception();
  }));

  // 3. Doctor
  async function loadDoctor() {
    try {
      const [queue, todayAppts] = await Promise.all([
        api('GET', '/api/queue/today'),
        api('GET', '/api/appointments?date=today'),
      ]);
      const seen = new Set();
      const merged = [];
      for (const a of [...queue, ...todayAppts]) {
        if (!seen.has(a.id) && a.status !== 'CANCELLED') {
          seen.add(a.id);
          merged.push(a);
        }
      }
      state.docAppts = merged;
      renderDoctorQueue();
      if (state.docSelectedAppt) {
        const updated = merged.find((x) => x.id === state.docSelectedAppt.id);
        selectDoctorAppointment(updated || merged[0] || null);
      } else if (merged.length) {
        selectDoctorAppointment(merged[0]);
      } else {
        selectDoctorAppointment(null);
      }
    } catch {
      // handled
    }
  }

  function renderDoctorQueue() {
    $('doc-queue-count').textContent = `${fmtNum(state.docAppts.length)} مراجعين`;
    $('doc-queue-body').innerHTML = state.docAppts.length
      ? state.docAppts.map((a) => {
          const pr = PRIORITY_META[a.priority] || PRIORITY_META.NORMAL;
          const st = APPT_STATUS[a.status] || APPT_STATUS.SCHEDULED;
          const sel = state.docSelectedAppt && state.docSelectedAppt.id === a.id ? 'selected' : '';
          const docSub = hasRole('ADMIN') && a.doctorName ? ` • ${esc(a.doctorName)}` : '';
          return `<tr class="clickable ${sel}" data-doc-appt="${a.id}">
            <td><div class="patient"><span class="initial">${esc(initialChar(a.patientName))}</span><div>${esc(a.patientName)}<div style="font-size:9px;color:var(--muted);font-weight:400">${esc(st.label)}${docSub}</div></div></div></td>
            <td><span class="pill ${pr.cls}">${esc(pr.label)}</span></td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="2" class="empty-note">لا توجد مواعيد لليوم.</td></tr>';
  }

  async function selectDoctorAppointment(appt) {
    state.docSelectedAppt = appt;
    renderDoctorQueue();
    if (!appt) {
      $('doc-appt-badge').textContent = '—';
      $('doc-p-name').textContent = '—';
      $('doc-p-age').textContent = '—';
      $('doc-p-phone').textContent = '—';
      $('doc-p-blood').textContent = '—';
      $('doc-diagnosis').value = '';
      $('doc-rx-notes').value = '';
      return;
    }
    $('doc-appt-badge').textContent = `موعد #${appt.id}`;
    $('doc-p-name').textContent = appt.patientName || '—';
    $('doc-diagnosis').value = appt.diagnosis || '';
    $('doc-rx-notes').value = appt.treatmentNotes || '';
    try {
      const p = await api('GET', `/api/patients/${appt.patientId}`, null, { silent: true });
      $('doc-p-age').textContent = p.age !== null && p.age !== undefined ? `${p.age} سنة` : '—';
      $('doc-p-phone').textContent = p.phone || '—';
      $('doc-p-blood').textContent = p.bloodType || '—';
    } catch {
      $('doc-p-age').textContent = '—';
      $('doc-p-phone').textContent = '—';
      $('doc-p-blood').textContent = '—';
    }
  }

  $('doc-refresh-btn').addEventListener('click', loadDoctor);
  $('doc-queue-body').addEventListener('click', (e) => {
    const tr = e.target.closest('[data-doc-appt]');
    if (!tr) return;
    const id = Number(tr.dataset.docAppt);
    const appt = state.docAppts.find((x) => x.id === id);
    if (appt) selectDoctorAppointment(appt);
  });

  $('doc-complete-btn').addEventListener('click', async () => {
    if (!state.docSelectedAppt) { toast('اختر مراجعاً من الطابور أولاً.', true); return; }
    const diagnosis = $('doc-diagnosis').value.trim();
    if (!diagnosis) { toast('اكتب التشخيص الطبي أولاً.', true); return; }
    try {
      await api('POST', `/api/appointments/${state.docSelectedAppt.id}/complete`, {
        diagnosis,
        treatmentNotes: $('doc-rx-notes').value.trim(),
      });
      toast('تم حفظ المعاينة وإصدار فاتورة الاستشارة.');
      loadDoctor();
    } catch {
      // handled
    }
  });

  // 4. Finance
  async function loadFinance() {
    try {
      const filter = $('fin-filter-select').value;
      const invPath = filter === 'unpaid' ? '/api/invoices?status=unpaid' : '/api/invoices';
      const [summary, invoices] = await Promise.all([
        api('GET', '/api/reports/summary'),
        api('GET', invPath),
      ]);
      $('fin-rev-today').textContent = fmtNum(summary.revenueToday);
      $('fin-unpaid').textContent = fmtNum(summary.unpaidInvoices);
      $('fin-paid').textContent = fmtNum(summary.paidInvoices);
      renderBarChart('fin-weekly-chart', summary.weeklyRevenue || [], 'amount');
      renderFinancePie(summary.byType || {});
      $('fin-inv-count').textContent = fmtNum(invoices.length);
      $('fin-inv-body').innerHTML = invoices.length
        ? invoices.map((inv) => {
            const paid = inv.status === 'PAID';
            return `<tr>
              <td>#${inv.id}</td>
              <td>${esc(inv.patientName)}</td>
              <td>${esc(INV_TYPE[inv.type] || inv.type)}</td>
              <td>${fmtNum(inv.amount)} د.ع</td>
              <td><span class="pill ${paid ? 'p-green' : 'p-amber'}">${paid ? 'مدفوعة' : 'غير مدفوعة'}</span></td>
              <td>${esc(inv.description)}</td>
              <td>${fmtDate(inv.createdAt)}</td>
              <td>${paid ? '—' : `<button type="button" class="primary btn-sm" data-pay-inv="${inv.id}">تسجيل الدفع</button>`}</td>
            </tr>`;
          }).join('')
        : '<tr><td colspan="8" class="empty-note">لا توجد فواتير مسجلة.</td></tr>';
    } catch {
      // handled
    }
  }

  function renderBarChart(containerId, rows, valueKey) {
    const el = $(containerId);
    const maxVal = Math.max(1, ...rows.map((r) => Number(r[valueKey] || 0)));
    el.innerHTML = rows.map((r) => {
      const val = Number(r[valueKey] || 0);
      const pct = val > 0 ? Math.max(8, Math.round((val / maxVal) * 100)) : 4;
      const d = new Date(`${r.date}T00:00:00`);
      const label = Number.isNaN(d.getTime()) ? r.date : d.toLocaleDateString('ar-EG', { weekday: 'short' });
      return `<div class="bar" style="height:${pct}%"><em>${val > 0 ? fmtNum(val) : ''}</em><span>${esc(label)}</span></div>`;
    }).join('');
  }

  function renderFinancePie(byType) {
    const c = Number(byType.CONSULTATION || 0);
    const p = Number(byType.TREATMENT || 0);
    const o = Number(byType.OTHER || 0);
    const total = c + p + o;
    const pie = $('fin-pie');
    const legend = $('fin-legend');
    if (total <= 0) {
      pie.style.background = '#e5ebef';
      legend.innerHTML = '<div><i style="background:#268d99"></i>استشارات　٠٪</div>'
        + '<div><i style="background:#81bec2"></i>وصفة الطبيب　٠٪</div>'
        + '<div><i style="background:#f0c36d"></i>أخرى　٠٪</div>';
      return;
    }
    const pC = Math.round((c / total) * 100);
    const pP = Math.round((p / total) * 100);
    const pO = Math.max(0, 100 - pC - pP);
    const stop1 = pC;
    const stop2 = pC + pP;
    pie.style.background = `conic-gradient(#268d99 0 ${stop1}%, #81bec2 ${stop1}% ${stop2}%, #f0c36d ${stop2}% 100%)`;
    legend.innerHTML = `
      <div><i style="background:#268d99"></i>استشارات　${fmtNum(pC)}٪</div>
      <div><i style="background:#81bec2"></i>وصفة الطبيب　${fmtNum(pP)}٪</div>
      <div><i style="background:#f0c36d"></i>أخرى　${fmtNum(pO)}٪</div>
    `;
  }

  $('fin-filter-select').addEventListener('change', loadFinance);

  $('fin-inv-body').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-pay-inv]');
    if (!btn) return;
    try {
      await api('POST', `/api/invoices/${btn.dataset.payInv}/paid`);
      toast('تم تسجيل دفع الفاتورة');
      loadFinance();
    } catch {
      // handled
    }
  });

  $('fin-new-invoice-btn').addEventListener('click', async () => {
    try {
      const patients = state.patientsCache.length ? state.patientsCache : await api('GET', '/api/patients');
      state.patientsCache = patients;
      openModal('إنشاء فاتورة جديدة', `
        <form id="inv-form">
          <div class="field"><label>المريض</label><select id="if-patient">${patients.map((p) => `<option value="${p.id}">${esc(p.fullName)} (#${p.id})</option>`).join('')}</select></div>
          <div class="field"><label>نوع الفاتورة</label><select id="if-type"><option value="OTHER">أخرى</option><option value="CONSULTATION">استشارة</option><option value="TREATMENT">وصفة الطبيب</option></select></div>
          <div class="field"><label>المبلغ (د.ع)</label><input id="if-amount" type="number" min="1" step="any" required></div>
          <div class="field"><label>الوصف</label><input id="if-desc" placeholder="تفاصيل الفاتورة"></div>
          <div class="modal-actions"><button type="button" class="soft" id="if-cancel">إلغاء</button><button type="submit" class="primary">إنشاء</button></div>
        </form>
      `, () => {
        $('if-cancel').addEventListener('click', closeModal);
        $('inv-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await api('POST', '/api/invoices', {
              patientId: Number($('if-patient').value),
              type: $('if-type').value,
              amount: $('if-amount').value.trim(),
              description: $('if-desc').value.trim(),
            });
            closeModal();
            toast('تم إنشاء الفاتورة');
            loadFinance();
          } catch {
            // handled
          }
        });
      });
    } catch {
      // handled
    }
  });

  // 6. Patients
  async function loadPatients() {
    const q = $('pat-search-input').value.trim();
    try {
      const list = await api('GET', `/api/patients?q=${encodeURIComponent(q)}`);
      state.patientsCache = list;
      $('pat-count').textContent = fmtNum(list.length);
      $('pat-body').innerHTML = list.length
        ? list.map((p) => `<tr>
            <td>#${p.id}</td>
            <td><div class="patient"><span class="initial">${esc(initialChar(p.fullName))}</span>${esc(p.fullName)}</div></td>
            <td>${p.age !== null && p.age !== undefined ? fmtNum(p.age) : '—'}</td>
            <td>${esc(p.phone)}</td>
            <td>${esc(p.bloodType)}</td>
            <td>${esc(p.rfidUid)}</td>
            <td>
              <button type="button" class="soft btn-sm" data-view-pat="${p.id}">عرض</button>
              <button type="button" class="soft btn-sm" data-edit-pat="${p.id}">تعديل</button>
              <button type="button" class="danger btn-sm" data-del-pat="${p.id}">حذف</button>
            </td>
          </tr>`).join('')
        : '<tr><td colspan="7" class="empty-note">لا توجد سجلات مرضى مطابقة.</td></tr>';
    } catch {
      // handled
    }
  }

  async function openPatientModal(p, onSaved) {
    const isEdit = Boolean(p && p.id);
    let doctors = state.doctors;
    if (!isEdit) {
      try {
        doctors = await api('GET', '/api/doctors', null, { silent: true });
        state.doctors = doctors;
      } catch {
        doctors = state.doctors || [];
      }
    }
    const doctorSection = isEdit ? '' : `
        <div class="details">
          <div class="field"><label>تحويل مباشر إلى طبيب (اختياري)</label><select id="pf-doctor"><option value="">— تسجيل الملف فقط دون تحويل —</option>${(doctors || []).map((d) => `<option value="${d.id}">${esc(d.name)}${d.specialty ? ' — ' + esc(d.specialty) : ''}</option>`).join('')}</select></div>
          <div class="field"><label>مستوى الأولوية</label><select id="pf-priority"><option value="NORMAL">اعتيادي</option><option value="URGENT">مستعجل</option><option value="EMERGENCY">طارئ</option></select></div>
        </div>
    `;
    openModal(isEdit ? 'تعديل بيانات المريض' : 'تسجيل مريض جديد', `
      <form id="pat-form">
        <div class="field"><label>الاسم الكامل</label><input id="pf-name" value="${esc(rawVal(p && p.fullName))}" required></div>
        <div class="details">
          <div class="field"><label>رقم الهوية</label><input id="pf-nid" value="${esc(rawVal(p && p.nationalId))}"></div>
          <div class="field"><label>الجنس</label><select id="pf-gender"><option value="Male">ذكر</option><option value="Female">أنثى</option></select></div>
          <div class="field"><label>تاريخ الميلاد</label><input id="pf-dob" type="date" value="${rawVal(p && p.birthDate)}"></div>
          <div class="field"><label>فصيلة الدم</label><select id="pf-blood"><option value="">—</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option><option>O+</option><option>O-</option></select></div>
        </div>
        <div class="details">
          <div class="field"><label>رقم الهاتف</label><input id="pf-phone" value="${esc(rawVal(p && p.phone))}"></div>
          <div class="field"><label>رمز RFID</label><input id="pf-rfid" value="${esc(rawVal(p && p.rfidUid))}"></div>
        </div>
        ${doctorSection}
        <div class="field"><label>العنوان</label><input id="pf-addr" value="${esc(rawVal(p && p.address))}"></div>
        <div class="field"><label>ملاحظات</label><textarea id="pf-notes">${esc(rawVal(p && p.notes))}</textarea></div>
        <div class="modal-actions">
          <button type="button" class="soft" id="pf-cancel">إلغاء</button>
          <button type="submit" class="primary">حفظ</button>
        </div>
      </form>
    `, () => {
      if (p && p.gender) $('pf-gender').value = p.gender;
      if (p && p.bloodType) $('pf-blood').value = p.bloodType;
      $('pf-cancel').addEventListener('click', closeModal);
      $('pat-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          fullName: $('pf-name').value.trim(),
          nationalId: $('pf-nid').value.trim(),
          gender: $('pf-gender').value,
          birthDate: $('pf-dob').value || null,
          phone: $('pf-phone').value.trim(),
          address: $('pf-addr').value.trim(),
          bloodType: $('pf-blood').value,
          rfidUid: $('pf-rfid').value.trim(),
          notes: $('pf-notes').value.trim(),
        };
        const chosenDocId = !isEdit && $('pf-doctor') ? Number($('pf-doctor').value) : 0;
        const chosenPriority = !isEdit && $('pf-priority') ? $('pf-priority').value : 'NORMAL';
        try {
          const saved = isEdit
            ? await api('PUT', `/api/patients/${p.id}`, payload)
            : await api('POST', '/api/patients', payload);
          if (chosenDocId) {
            await api('POST', '/api/appointments', {
              patientId: saved.id,
              doctorId: chosenDocId,
              priority: chosenPriority,
              reason: payload.notes,
              checkIn: true,
            });
          }
          closeModal();
          toast(isEdit ? 'تم تحديث ملف المريض' : (chosenDocId ? 'تم تسجيل المريض وتحويله إلى طابور الطبيب' : 'تم تسجيل المريض بنجاح'));
          if (onSaved) onSaved(saved);
          else loadPatients();
        } catch {
          // handled
        }
      });
    });
  }

  async function openPatientProfileModal(id) {
    try {
      const h = await api('GET', `/api/patients/${id}/history`);
      const p = h.patient;
      const vitals = h.vitals || [];
      const appts = h.appointments || [];
      const invoices = h.invoices;
      const g = p.gender === 'Male' ? 'ذكر' : p.gender === 'Female' ? 'أنثى' : (p.gender || '—');
      const vitalsHtml = vitals.length
        ? vitals.slice(0, 5).map((v) => `<div>${fmtNum(v.heartRate)} BPM — ${fmtDate(v.measuredAt)} ${fmtTime(v.measuredAt)}</div>`).join('')
        : 'لا توجد قياسات نبض مسجلة.';
      const apptsHtml = appts.length
        ? appts.slice(0, 6).map((a) => {
            const st = APPT_STATUS[a.status] || { label: a.status, cls: 'p-blue' };
            const diag = a.diagnosis ? ` • التشخيص: ${esc(a.diagnosis)}` : '';
            const tx = a.treatmentNotes ? `<div style="font-size:10px;color:var(--muted)">العلاج: ${esc(a.treatmentNotes)}</div>` : '';
            return `<div style="padding:6px 0;border-bottom:1px solid var(--line)">
              <span>${fmtDate(a.appointmentTime)} — ${esc(a.doctorName)}</span>
              <span class="pill ${st.cls}" style="margin-right:6px">${esc(st.label)}</span>
              <span style="font-size:11px">${diag}</span>${tx}
            </div>`;
          }).join('')
        : 'لا توجد زيارات مسجلة.';
      const invSection = Array.isArray(invoices) ? `
        <div class="detail" style="margin-top:12px"><small>سجل الفواتير (${fmtNum(invoices.length)})</small><b>${
          invoices.length
            ? invoices.slice(0, 6).map((i) => `<div style="padding:4px 0;border-bottom:1px solid var(--line)">#${i.id} — ${fmtNum(i.amount)} د.ع <span class="pill ${i.status === 'PAID' ? 'p-green' : 'p-amber'}">${i.status === 'PAID' ? 'مدفوعة' : 'غير مدفوعة'}</span></div>`).join('')
            : 'لا توجد فواتير مسجلة.'
        }</b></div>
      ` : '';
      openModal(`ملف المريض: ${p.fullName}`, `
        <div class="details">
          <div class="detail"><small>رقم الملف</small><b>#${p.id}</b></div>
          <div class="detail"><small>العمر / الجنس</small><b>${p.age !== null && p.age !== undefined ? fmtNum(p.age) + ' سنة' : '—'} / ${esc(g)}</b></div>
          <div class="detail"><small>الهاتف</small><b>${esc(p.phone)}</b></div>
          <div class="detail"><small>فصيلة الدم</small><b>${esc(p.bloodType)}</b></div>
          <div class="detail"><small>رقم الهوية</small><b>${esc(p.nationalId)}</b></div>
          <div class="detail"><small>بطاقة RFID</small><b>${esc(p.rfidUid)}</b></div>
        </div>
        <div class="detail" style="margin-top:12px"><small>العنوان</small><b>${esc(p.address)}</b></div>
        <div class="detail" style="margin-top:12px"><small>ملاحظات</small><b>${esc(p.notes)}</b></div>
        <div class="detail" style="margin-top:12px"><small>سجل الزيارات والتشخيص والعلاج (${fmtNum(appts.length)})</small><b>${apptsHtml}</b></div>
        ${invSection}
        <div class="detail" style="margin-top:12px"><small>آخر قياسات النبض</small><b>${vitalsHtml}</b></div>
      `);
    } catch {
      // handled
    }
  }

  $('pat-search-btn').addEventListener('click', loadPatients);
  $('pat-search-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); loadPatients(); }
  });
  $('pat-new-btn').addEventListener('click', () => openPatientModal(null));
  $('pat-body').addEventListener('click', async (e) => {
    const viewBtn = e.target.closest('[data-view-pat]');
    if (viewBtn) { openPatientProfileModal(Number(viewBtn.dataset.viewPat)); return; }
    const editBtn = e.target.closest('[data-edit-pat]');
    if (editBtn) {
      const p = state.patientsCache.find((x) => x.id === Number(editBtn.dataset.editPat));
      if (p) openPatientModal(p);
      return;
    }
    const delBtn = e.target.closest('[data-del-pat]');
    if (delBtn) {
      try {
        await api('DELETE', `/api/patients/${delBtn.dataset.delPat}`);
        toast('تم حذف ملف المريض');
        loadPatients();
      } catch {
        // handled
      }
    }
  });

  // 7. RFID Page
  async function loadRfidPage() {
    await refreshSerialPorts();
    await pollDeviceState();
  }

  async function refreshSerialPorts() {
    try {
      const d = await api('GET', '/api/device/ports');
      const sel = $('rfid-port-select');
      const ports = d.ports || [];
      const list = [...ports];
      if (d.defaultPort && !list.includes(d.defaultPort)) list.push(d.defaultPort);
      sel.innerHTML = list.length
        ? list.map((p) => `<option value="${esc(p)}">${esc(p)}${d.connected && d.port === p ? ' — متصل' : ''}</option>`).join('')
        : '<option value="COM3">COM3</option>';
      if (d.port) sel.value = d.port;
      else if (d.defaultPort) sel.value = d.defaultPort;
      updateDeviceIndicators(d);
    } catch {
      // handled
    }
  }

  async function rfidLookup(raw, silent = false) {
    const uid = (raw || $('rfid-manual-input').value).trim();
    if (!uid) return;
    try {
      const p = await api('GET', `/api/rfid/${encodeURIComponent(uid)}`, null, { silent: true });
      state.rfidPatient = p;
      $('rfid-open-profile-btn').disabled = false;
      $('rfid-patient-result').innerHTML = `
        <div class="details">
          <div class="detail"><small>الاسم</small><b>${esc(p.fullName)}</b></div>
          <div class="detail"><small>رقم الملف</small><b>#${p.id}</b></div>
          <div class="detail"><small>الهاتف</small><b>${esc(p.phone)}</b></div>
          <div class="detail"><small>فصيلة الدم / العمر</small><b>${esc(p.bloodType)} • ${p.age !== null && p.age !== undefined ? fmtNum(p.age) + ' سنة' : '—'}</b></div>
        </div>
      `;
    } catch {
      state.rfidPatient = null;
      $('rfid-open-profile-btn').disabled = true;
      const canManage = hasRole('ADMIN', 'RECEPTIONIST');
      const actionsHtml = canManage ? `
        <div class="inline-row" style="margin-top:12px;flex-wrap:wrap">
          <button type="button" class="primary" id="rfid-register-new-btn">＋ تسجيل مريض جديد بهذه البطاقة</button>
          <button type="button" class="soft" id="rfid-link-existing-btn">ربط البطاقة بمريض حالي</button>
        </div>
      ` : '';
      $('rfid-patient-result').innerHTML = `<span style="color:#c65e61">لم يتم العثور على مريض مرتبط بالبطاقة <b>${esc(uid)}</b>.</span>${actionsHtml}`;
      if (canManage) {
        $('rfid-register-new-btn').addEventListener('click', () => {
          openPatientModal({ rfidUid: uid }, (saved) => {
            rfidLookup(saved.rfidUid || uid, true);
          });
        });
        $('rfid-link-existing-btn').addEventListener('click', () => openLinkRfidModal(uid));
      }
      if (!silent) toast('البطاقة غير مسجلة لأي مريض.', true);
    }
  }

  async function openLinkRfidModal(uid) {
    try {
      const patients = await api('GET', '/api/patients');
      state.patientsCache = patients;
      if (!patients.length) {
        toast('لا يوجد مرضى مسجلون حالياً. سجّل مريضاً جديداً أولاً.', true);
        return;
      }
      openModal(`ربط البطاقة ${uid} بمريض`, `
        <form id="link-rfid-form">
          <div class="field">
            <label for="lr-patient">اختر المريض</label>
            <select id="lr-patient" required>
              ${patients.map((p) => `<option value="${p.id}">${esc(p.fullName)} (#${p.id})${p.rfidUid ? ' — لديه بطاقة: ' + esc(p.rfidUid) : ''}</option>`).join('')}
            </select>
          </div>
          <div class="modal-actions">
            <button type="button" class="soft" id="lr-cancel">إلغاء</button>
            <button type="submit" class="primary">ربط البطاقة</button>
          </div>
        </form>
      `, () => {
        $('lr-cancel').addEventListener('click', closeModal);
        $('link-rfid-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const pid = Number($('lr-patient').value);
          const p = state.patientsCache.find((x) => x.id === pid);
          if (!p) return;
          try {
            const payload = {
              fullName: p.fullName,
              nationalId: p.nationalId || '',
              gender: p.gender || '',
              birthDate: p.birthDate || null,
              phone: p.phone || '',
              address: p.address || '',
              bloodType: p.bloodType || '',
              rfidUid: uid,
              notes: p.notes || '',
            };
            await api('PUT', `/api/patients/${p.id}`, payload);
            closeModal();
            toast(`تم ربط البطاقة ${uid} بالمريض ${p.fullName}`);
            await rfidLookup(uid, true);
          } catch {
            // handled
          }
        });
      });
    } catch {
      // handled
    }
  }

  $('rfid-refresh-ports-btn').addEventListener('click', refreshSerialPorts);
  $('rfid-connect-btn').addEventListener('click', async () => {
    const port = $('rfid-port-select').value;
    try {
      const d = await api('POST', '/api/device/connect', port ? { port } : {});
      updateDeviceIndicators(d);
      toast(`تم الاتصال بالمنفذ ${d.port || port}`);
    } catch {
      // handled
    }
  });
  $('rfid-disconnect-btn').addEventListener('click', async () => {
    try {
      const d = await api('POST', '/api/device/disconnect', {});
      updateDeviceIndicators(d);
      toast('تم قطع الاتصال بالجهاز');
    } catch {
      // handled
    }
  });
  $('rfid-lookup-btn').addEventListener('click', () => rfidLookup());
  $('rfid-manual-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); rfidLookup(); }
  });
  $('rfid-open-profile-btn').addEventListener('click', () => {
    if (state.rfidPatient) openPatientProfileModal(state.rfidPatient.id);
  });
  $('rfid-save-hr-btn').addEventListener('click', async () => {
    if (!state.rfidPatient) { toast('امسح بطاقة مريض أولاً.', true); return; }
    if (state.lastBpm === null) { toast('لا توجد قراءة نبض من الحساس بعد.', true); return; }
    try {
      const v = await api('POST', '/api/vitals', {
        patientId: state.rfidPatient.id,
        heartRate: Number(state.lastBpm),
      });
      toast(`تم حفظ نبض القلب (${v.heartRate} BPM) للمريض ${state.rfidPatient.fullName}`);
    } catch {
      // handled
    }
  });

  // 8. Reports
  async function loadReports() {
    try {
      const [d, summary] = await Promise.all([
        api('GET', '/api/dashboard'),
        api('GET', '/api/reports/summary'),
      ]);
      $('rep-patients').textContent = fmtNum(d.patients);
      $('rep-appts').textContent = fmtNum(d.appointmentsToday);
      $('rep-waiting').textContent = fmtNum(d.waitingCount);
      $('rep-rev').textContent = fmtNum(summary.revenueToday);
      renderBarChart('rep-weekly-chart', summary.weeklyAppointments || [], 'count');
    } catch {
      // handled
    }
  }
  $('rep-refresh-btn').addEventListener('click', loadReports);

  // 9. Settings & Users
  async function loadSettings() {
    $('set-username').textContent = state.user.username;
    $('set-fullname').textContent = state.user.fullName;
    $('set-role').textContent = ROLE_LABELS[state.user.role] || state.user.role;
    if (!hasRole('ADMIN')) return;
    try {
      const users = await api('GET', '/api/users');
      state.usersCache = users;
      $('set-users-body').innerHTML = users.map((u) => `<tr>
        <td>#${u.id}</td>
        <td>${esc(u.fullName)}</td>
        <td>${esc(u.username)}</td>
        <td>${esc(ROLE_LABELS[u.role] || u.role)}</td>
        <td><span class="pill ${u.active ? 'p-green' : 'p-red'}">${u.active ? 'فعال' : 'موقوف'}</span></td>
        <td>
          <button type="button" class="soft btn-sm" data-edit-user="${u.id}">تعديل</button>
          <button type="button" class="soft btn-sm" data-toggle-user="${u.id}">${u.active ? 'إيقاف' : 'تفعيل'}</button>
        </td>
      </tr>`).join('');
    } catch {
      // handled
    }
  }

  function openUserModal(u) {
    const isEdit = Boolean(u);
    openModal(isEdit ? 'تعديل مستخدم' : 'إضافة مستخدم جديد', `
      <form id="user-form">
        <div class="field"><label>اسم المستخدم</label><input id="uf-username" value="${esc(rawVal(u && u.username))}" required></div>
        <div class="field"><label>الاسم الكامل</label><input id="uf-fullname" value="${esc(rawVal(u && u.fullName))}" required></div>
        ${isEdit ? '' : '<div class="field"><label>الدور</label><select id="uf-role"><option value="RECEPTIONIST">استقبال</option><option value="DOCTOR">طبيب</option><option value="ADMIN">مدير</option></select></div>'}
        <div class="field"><label>${isEdit ? 'كلمة مرور جديدة (اتركها فارغة للإبقاء)' : 'كلمة المرور'}</label><input id="uf-password" type="password" ${isEdit ? '' : 'required'}></div>
        <div class="details">
          <div class="field"><label>التخصص (للطبيب)</label><input id="uf-spec" value="${esc(rawVal(u && u.specialty))}"></div>
          <div class="field"><label>أجرة الاستشارة</label><input id="uf-fee" type="number" min="0" value="${u && u.consultationFee !== undefined ? u.consultationFee : 0}"></div>
        </div>
        <div class="modal-actions"><button type="button" class="soft" id="uf-cancel">إلغاء</button><button type="submit" class="primary">حفظ</button></div>
      </form>
    `, () => {
      $('uf-cancel').addEventListener('click', closeModal);
      $('user-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          username: $('uf-username').value.trim(),
          fullName: $('uf-fullname').value.trim(),
          specialty: $('uf-spec').value.trim(),
          consultationFee: $('uf-fee').value.trim() || '0',
        };
        const pwd = $('uf-password').value;
        if (pwd) payload.password = pwd;
        try {
          if (isEdit) {
            payload.active = u.active;
            await api('PUT', `/api/users/${u.id}`, payload);
          } else {
            payload.role = $('uf-role').value;
            await api('POST', '/api/users', payload);
          }
          closeModal();
          toast(isEdit ? 'تم تحديث بيانات المستخدم' : 'تم إنشاء المستخدم');
          loadSettings();
        } catch {
          // handled
        }
      });
    });
  }

  $('set-add-user-btn').addEventListener('click', () => openUserModal(null));
  $('set-users-body').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-user]');
    if (editBtn) {
      const u = state.usersCache.find((x) => x.id === Number(editBtn.dataset.editUser));
      if (u) openUserModal(u);
      return;
    }
    const toggleBtn = e.target.closest('[data-toggle-user]');
    if (toggleBtn) {
      try {
        await api('POST', `/api/users/${toggleBtn.dataset.toggleUser}/toggle-active`);
        toast('تم تحديث حالة الحساب');
        loadSettings();
      } catch {
        // handled
      }
    }
  });
})();
