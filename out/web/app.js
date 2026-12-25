(() => {
  const TITLES = {
    dashboard: 'الرئيسية', reception: 'الاستقبال', doctor: 'الطبيب', finance: 'المالية',
    patients: 'المرضى', rfid: 'قارئ RFID', reports: 'التقارير', settings: 'الإعدادات',
  };
  const ROLE_LABELS = { ADMIN: 'مدير النظام', RECEPTIONIST: 'موظف استقبال', DOCTOR: 'طبيب' };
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

  const state = {
    token: null, user: null, page: 'dashboard',
    pollTimer: null, pollMs: 1200, polling: false, rfidSeq: 0, hrSeq: 0, lastBpm: null, lastDevKey: '',
    hrActive: false, hrLastDoneId: 0,
    doctors: [], patientsCache: [], recPatient: null,
    docAppts: [], docSelectedAppt: null, rfidPatient: null, usersCache: [], lastReport: null,
  };

  const $ = (id) => document.getElementById(id);
  const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  const rawVal = (v) => (v === null || v === undefined ? '' : String(v));
  const esc = (v) => (v === null || v === undefined || v === '' ? '—' : String(v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'));
  const numFmt = new Intl.NumberFormat('ar-EG');
  const fmtNum = (n) => (Number.isFinite(Number(n || 0)) ? numFmt.format(Math.round(Number(n || 0))) : '0');
  const fmtGender = (g) => (g === 'Male' ? 'ذكر' : g === 'Female' ? 'أنثى' : (g || ''));
  const initialChar = (name) => ((name || 'م').trim().charAt(0) || 'م');
  const fmtTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? esc(iso) : d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  };
  const fmtDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? esc(iso) : d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  };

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
    const res = await fetch(path, { method, headers, body: body !== null ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!res.ok) {
      if (res.status === 401 && state.token) signOut('انتهت الجلسة. سجل الدخول مجدداً.', false);
      const msg = (data && data.error) || `فشل الطلب (${res.status})`;
      if (!silent) toast(msg, true);
      throw new Error(msg);
    }
    return data;
  }

  function openModal(title, html, onReady) {
    setText('modal-title', title);
    $('modal-body').innerHTML = html;
    $('modal-backdrop').classList.remove('hidden');
    if (onReady) onReady();
  }
  function closeModal() {
    $('modal-backdrop').classList.add('hidden');
    $('modal-body').innerHTML = '';
  }
  $('modal-close').addEventListener('click', closeModal);
  $('modal-backdrop').addEventListener('click', (e) => { if (e.target === $('modal-backdrop')) closeModal(); });

  const hasRole = (...roles) => Boolean(state.user && roles.includes(state.user.role));
  const allowedPages = () => (state.user && ROLE_PAGES[state.user.role]) || ['dashboard', 'settings'];

  const PAGE_LOADERS = {
    dashboard: loadDashboard, reception: loadReception, doctor: loadDoctor, finance: loadFinance,
    patients: loadPatients, rfid: loadRfidPage, reports: loadReports, settings: loadSettings,
  };

  function applyRoleVisibility() {
    const allowed = new Set(allowedPages());
    document.querySelectorAll('#nav button[data-page]').forEach((b) => b.classList.toggle('hidden', !allowed.has(b.dataset.page)));
    document.querySelectorAll('#dash-quick button[data-go]').forEach((b) => b.classList.toggle('hidden', !allowed.has(b.dataset.go)));
    const canNewPat = hasRole('ADMIN', 'RECEPTIONIST');
    $('rec-new-patient-btn').classList.toggle('hidden', !canNewPat);
    $('pat-new-btn').classList.toggle('hidden', !canNewPat);
    $('set-users-card').classList.toggle('hidden', !hasRole('ADMIN'));
  }

  function showPage(id) {
    const allowed = allowedPages();
    state.page = allowed.includes(id) ? id : (allowed[0] || 'dashboard');
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('show', p.id === state.page));
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('active', b.dataset.page === state.page));
    setText('crumb', TITLES[state.page] || state.page);
    if (PAGE_LOADERS[state.page]) PAGE_LOADERS[state.page]();
  }

  $('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-page]'); if (b) showPage(b.dataset.page); });
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => showPage(b.dataset.go)));
  $('refresh-btn').addEventListener('click', () => { if (PAGE_LOADERS[state.page]) PAGE_LOADERS[state.page](); toast('تم تحديث البيانات'); });

  // Login / Logout
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('login-error'), btn = $('login-submit');
    errBox.classList.add('hidden');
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

  function signOut(message = '', callApi = true) {
    const tok = state.token;
    stopDevicePolling();
    state.token = null;
    state.user = null;
    if (callApi && tok) fetch('/api/logout', { method: 'POST', headers: { Authorization: `Bearer ${tok}` } }).catch(() => {});
    $('app-view').classList.add('hidden');
    $('login-view').classList.remove('hidden');
    if (message) { setText('login-error', message); $('login-error').classList.remove('hidden'); }
  }
  $('logout-btn').addEventListener('click', () => signOut());
  $('settings-logout-btn').addEventListener('click', () => signOut());

  function enterApp() {
    $('login-view').classList.add('hidden');
    $('app-view').classList.remove('hidden');
    const name = state.user.fullName || state.user.username;
    setText('user-fullname', name);
    setText('user-role-label', ROLE_LABELS[state.user.role] || state.user.role);
    setText('user-avatar', initialChar(name));
    setText('dash-greeting', `${new Date().getHours() < 12 ? 'صباح الخير' : 'مساء الخير'}، ${name.split(' ')[0]}`);
    setText('dash-date-btn', new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }));
    applyRoleVisibility();
    showPage('dashboard');
    startDevicePolling();
  }

  // ESP32 / RFID Polling
  function setPollingRate(ms) {
    if (state.pollTimer && state.pollMs === ms) return;
    if (state.pollTimer) clearInterval(state.pollTimer);
    state.pollMs = ms;
    state.pollTimer = setInterval(pollDeviceState, ms);
  }
  function startDevicePolling() {
    stopDevicePolling();
    pollDeviceState();
    setPollingRate(1200);
  }
  function stopDevicePolling() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    state.polling = false;
    state.hrActive = false;
  }

  async function pollDeviceState() {
    if (!state.token || state.polling || document.hidden) return;
    state.polling = true;
    try {
      const s = await api('GET', '/api/device/state', null, { silent: true });
      updateDeviceIndicators(s || { connected: false, status: 'DISCONNECTED' });
      if (s && (s.rfidSeq || 0) > state.rfidSeq) {
        state.rfidSeq = s.rfidSeq;
        if (s.lastRfid) onLiveCardScanned(s.lastRfid);
      }
      if (s && s.hrSession) {
        updateHeartRateSession(s.hrSession);
      }
      if (s && (s.heartRateSeq || 0) > state.hrSeq) {
        state.hrSeq = s.heartRateSeq;
        const sess = s.hrSession;
        if (s.lastHeartRate != null && (!sess || (!sess.active && !sess.finished))) {
          state.lastBpm = s.lastHeartRate;
          setText('rfid-hr-value', `${fmtNum(state.lastBpm)} BPM`);
        }
      }
    } catch { /* silent poll */ } finally { state.polling = false; }
  }

  function updateHeartRateSession(hr) {
    const active = Boolean(hr && hr.active);
    state.hrActive = active;
    if (state.token) setPollingRate(active ? 500 : 1200);
    const badge = $('rfid-hr-badge'), prog = $('rfid-hr-progress'), bar = $('rfid-hr-bar');
    const startBtn = $('rfid-start-hr-btn'), saveBtn = $('rfid-save-hr-btn');
    const pct = hr.durationSec ? Math.min(100, Math.round((hr.elapsedMs / (hr.durationSec * 1000)) * 100)) : 0;

    if (hr.phase === 'WARMUP') {
      const warmLeft = Math.max(1, (hr.warmupSec || 3) - Math.floor((hr.elapsedMs || 0) / 1000));
      badge.className = 'pill p-amber'; badge.textContent = `استقرار (${fmtNum(warmLeft)} ث)`;
      setText('rfid-hr-value', '... BPM');
      setText('rfid-hr-meta', `ثبّت إصبعك بدون حركة — التجميع يبدأ خلال ${fmtNum(warmLeft)} ث (متبقي ${fmtNum(hr.remainingSec)} ث)`);
      prog.classList.remove('hidden'); bar.className = 'hr-bar is-warmup'; bar.style.width = `${pct}%`;
      startBtn.className = 'danger btn-sm'; startBtn.textContent = 'إلغاء القياس';
      saveBtn.disabled = true;
    } else if (hr.phase === 'MEASURING') {
      badge.className = 'pill p-blue'; badge.textContent = `متبقي ${fmtNum(hr.remainingSec)} ث`;
      setText('rfid-hr-value', hr.averageBpm != null ? `${fmtNum(hr.averageBpm)} BPM` : '... BPM');
      setText('rfid-hr-meta', `جارٍ تصفية وحساب المتوسط • ${fmtNum(hr.sampleCount)} قراءة صالحة`);
      prog.classList.remove('hidden'); bar.className = 'hr-bar'; bar.style.width = `${pct}%`;
      startBtn.className = 'danger btn-sm'; startBtn.textContent = 'إلغاء القياس';
      saveBtn.disabled = true;
    } else if (hr.phase === 'DONE') {
      prog.classList.remove('hidden'); bar.style.width = '100%';
      startBtn.className = 'primary btn-sm'; startBtn.textContent = 'إعادة القياس (15 ثانية)';
      if (hr.averageBpm != null) {
        state.lastBpm = hr.averageBpm;
        badge.className = 'pill p-green'; badge.textContent = 'اكتمل القياس';
        bar.className = 'hr-bar is-done';
        setText('rfid-hr-value', `${fmtNum(hr.averageBpm)} BPM`);
        setText('rfid-hr-meta', `المتوسط المُصفّى من ${fmtNum(hr.sampleCount)} قراءة صالحة (بعد استبعاد الشواذ)`);
        saveBtn.disabled = false;
        if (hr.id && hr.id !== state.hrLastDoneId) {
          state.hrLastDoneId = hr.id;
          toast(`اكتمل القياس: متوسط النبض ${fmtNum(hr.averageBpm)} BPM`);
        }
      } else {
        badge.className = 'pill p-red'; badge.textContent = 'قراءات غير كافية';
        bar.className = 'hr-bar is-warmup';
        setText('rfid-hr-value', '— BPM');
        setText('rfid-hr-meta', `القراءات الصالحة (${fmtNum(hr.sampleCount)}/${fmtNum(hr.minSamples || 3)}) غير كافية — ثبّت الإصبع وأعد القياس`);
        saveBtn.disabled = true;
        if (hr.id && hr.id !== state.hrLastDoneId) {
          state.hrLastDoneId = hr.id;
          toast('لم تُلتقط قراءات مستقرة كافية. ثبّت الإصبع وأعد القياس.', true);
        }
      }
    } else {
      badge.className = 'pill p-blue'; badge.textContent = 'جاهز';
      setText('rfid-hr-value', state.lastBpm != null ? `${fmtNum(state.lastBpm)} BPM` : '— BPM');
      setText('rfid-hr-meta', 'ضع الإصبع 15 ثانية (3 ث استقرار + 12 ث قياس)');
      prog.classList.add('hidden'); bar.className = 'hr-bar'; bar.style.width = '0%';
      startBtn.className = 'primary btn-sm'; startBtn.textContent = 'بدء قياس (15 ثانية)';
      saveBtn.disabled = false;
    }
  }

  function updateDeviceIndicators(dev) {
    const ok = Boolean(dev && dev.connected);
    const portLabel = ok ? (dev.port || 'ESP32') : 'غير متصل';
    const key = `${ok}|${portLabel}|${(dev && dev.status) || ''}`;
    if (key === state.lastDevKey) return;
    state.lastDevKey = key;
    setText('dash-rfid-port', ok ? portLabel : 'الجهاز');
    setText('dash-rfid-title', ok ? 'متصل' : 'غير متصل');
    setText('dash-rfid-sub', ok ? 'جاهز لقراءة البطاقة' : 'افتح صفحة قارئ RFID للاتصال');
    $('dash-rfid-badge').className = `connected ${ok ? '' : 'is-off'}`;
    $('dash-rfid-dot').className = `dot ${ok ? '' : 'offline'}`;
    setText('dash-rfid-badge-text', ok ? 'يعمل بصورة طبيعية' : 'بانتظار الاتصال');

    setText('rfid-card-title', ok ? 'القارئ جاهز' : 'القارئ غير متصل');
    setText('rfid-card-sub', ok ? 'قرّب البطاقة لعرض بيانات المريض' : 'اختر المنفذ واضغط اتصال ثم قرّب البطاقة');
    $('rfid-status-pill').className = `connected ${ok ? '' : 'is-off'}`;
    $('rfid-status-dot').className = `dot ${ok ? '' : 'offline'}`;
    setText('rfid-status-text', ok ? `متصل (${portLabel})` : 'غير متصل');
  }

  async function onLiveCardScanned(uid) {
    $('rfid-manual-input').value = uid;
    const modalRfid = $('pf-rfid');
    if (modalRfid && !$('modal-backdrop').classList.contains('hidden')) {
      modalRfid.value = uid;
      toast(`تم تعبئة رمز البطاقة ${uid}`);
      return;
    }
    if (state.page === 'reception') {
      $('rec-lookup-input').value = uid;
      await receptionLookup(uid, true);
    } else {
      await rfidLookup(uid, true);
      if (state.page !== 'rfid') toast(`تم مسح البطاقة ${uid}`);
    }
  }

  // 1. Dashboard
  async function loadDashboard() {
    try {
      const [d, q] = await Promise.all([api('GET', '/api/dashboard'), api('GET', '/api/queue/today')]);
      setText('stat-patients', fmtNum(d.patients));
      setText('stat-doctors', fmtNum(d.doctorsCount));
      setText('stat-waiting', fmtNum(d.waitingCount));
      setText('stat-waiting-sub', `${fmtNum(d.urgentWaitingCount)} حالات أولوية`);
      const hasRev = d.revenueToday !== undefined;
      setText('stat-fourth-label', hasRev ? 'إيرادات اليوم' : 'مواعيد اليوم');
      setText('stat-revenue', fmtNum(hasRev ? d.revenueToday : d.appointmentsToday));
      setText('stat-fourth-sub', hasRev ? 'دينار عراقي' : 'زيارة مسجلة اليوم');
      $('dash-view-all-btn').dataset.go = hasRole('DOCTOR') ? 'doctor' : 'reception';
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
    } catch { /* handled */ }
  }

  // 2. Reception
  async function loadReception() {
    try {
      const [doctors, patients, queue] = await Promise.all([
        api('GET', '/api/doctors'), api('GET', '/api/patients'), api('GET', '/api/queue/today'),
      ]);
      state.doctors = doctors;
      state.patientsCache = patients;
      const prevDoc = $('rec-doctor-select').value;
      $('rec-doctor-select').innerHTML = doctors.length
        ? doctors.map((d) => `<option value="${d.id}">${esc(d.name)}${d.specialty ? ' — ' + esc(d.specialty) : ''}</option>`).join('')
        : '<option value="">لا يوجد أطباء</option>';
      if (prevDoc && doctors.some((d) => String(d.id) === prevDoc)) $('rec-doctor-select').value = prevDoc;
      $('rec-patient-select').innerHTML = '<option value="">— اختر مريضاً —</option>' +
        patients.map((p) => `<option value="${p.id}">${esc(p.fullName)} (#${p.id})${p.rfidUid ? ' • ' + esc(p.rfidUid) : ''}</option>`).join('');
      if (state.recPatient) $('rec-patient-select').value = String(state.recPatient.id);
      updateReceptionVisitCard();
      renderReceptionQueue(queue);
    } catch { /* handled */ }
  }

  function setReceptionPatient(p) {
    state.recPatient = p;
    setText('rec-p-name', p ? p.fullName : '—');
    setText('rec-p-id', p ? `#${p.id}` : '—');
    setText('rec-p-phone', (p && p.phone) || '—');
    const ageText = p && p.age != null ? `${p.age} سنة` : '';
    setText('rec-p-age', [ageText, p ? fmtGender(p.gender) : ''].filter(Boolean).join(' / ') || '—');
    $('rec-v-status').innerHTML = '<span class="pill p-blue">بانتظار التسجيل</span>';
    if (p) {
      $('rec-patient-select').value = String(p.id);
      setText('rec-scan-title', p.fullName);
      setText('rec-scan-sub', `ملف #${p.id}${p.rfidUid ? ' • RFID: ' + p.rfidUid : ''}`);
    } else {
      setText('rec-scan-title', 'امسح بطاقة RFID');
      setText('rec-scan-sub', 'ضع البطاقة قرب القارئ أو أدخل رمز البطاقة / رقم الملف');
    }
    updateReceptionVisitCard();
  }

  function updateReceptionVisitCard() {
    const doc = state.doctors.find((d) => d.id === Number($('rec-doctor-select').value));
    setText('rec-v-time', new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
    setText('rec-v-doctor', doc ? doc.name : '—');
    setText('rec-v-spec', (doc && doc.specialty) || 'العيادة العامة');
  }

  async function receptionLookup(raw, silent = false) {
    const q = (raw || $('rec-lookup-input').value).trim();
    if (!q) return;
    try { setReceptionPatient(await api('GET', `/api/rfid/${encodeURIComponent(q)}`, null, { silent: true })); return; } catch {}
    if (/^\d+$/.test(q)) {
      try { setReceptionPatient(await api('GET', `/api/patients/${q}`, null, { silent: true })); return; } catch {}
    }
    try {
      const list = await api('GET', `/api/patients?q=${encodeURIComponent(q)}`, null, { silent });
      setReceptionPatient(list && list.length ? list[0] : null);
      if ((!list || !list.length) && !silent) toast('لم يتم العثور على مريض مطابق.', true);
    } catch { /* handled */ }
  }

  function renderReceptionQueue(queue) {
    setText('rec-queue-count', `${fmtNum(queue.length)} مراجعين`);
    $('rec-queue-body').innerHTML = queue.length
      ? queue.map((a) => {
          const pr = PRIORITY_META[a.priority] || PRIORITY_META.NORMAL;
          const st = APPT_STATUS[a.status] || APPT_STATUS.WAITING;
          return `<tr>
            <td><div class="patient"><span class="initial">${esc(initialChar(a.patientName))}</span><div>${esc(a.patientName)}<div class="sub-line">${esc(a.doctorName)}</div></div></div></td>
            <td><span class="pill ${pr.cls}">${esc(pr.label)}</span></td>
            <td><span class="pill ${st.cls}">${esc(st.label)}</span></td>
            <td><button type="button" class="danger btn-sm" data-cancel-appt="${a.id}">إلغاء</button></td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="4" class="empty-note">الطابور فارغ حالياً.</td></tr>';
  }

  $('rec-lookup-btn').addEventListener('click', () => receptionLookup());
  $('rec-lookup-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); receptionLookup(); } });
  $('rec-patient-select').addEventListener('change', () => setReceptionPatient(state.patientsCache.find((x) => x.id === Number($('rec-patient-select').value)) || null));
  $('rec-doctor-select').addEventListener('change', updateReceptionVisitCard);

  $('rec-checkin-btn').addEventListener('click', async () => {
    if (!state.recPatient) { toast('حدد المريض أولاً (امسح البطاقة أو اختره من القائمة).', true); return; }
    const doctorId = Number($('rec-doctor-select').value);
    if (!doctorId) { toast('اختر الطبيب المحوّل إليه.', true); return; }
    try {
      const created = await api('POST', '/api/appointments', {
        patientId: state.recPatient.id, doctorId,
        priority: $('rec-priority-select').value,
        reason: $('rec-notes-input').value.trim(), checkIn: true,
      });
      $('rec-notes-input').value = '';
      $('rec-v-status').innerHTML = '<span class="pill p-green">مسجل في الطابور</span>';
      toast(`تم تسجيل وصول ${created.patientName}`);
      renderReceptionQueue(await api('GET', '/api/queue/today'));
    } catch { /* handled */ }
  });

  $('rec-call-next-btn').addEventListener('click', async () => {
    try {
      const next = await api('POST', '/api/queue/next');
      toast(next ? `استدعاء المراجع: ${next.patientName} • ${next.doctorName}` : 'لا يوجد مراجعون بانتظار الدخول.');
      renderReceptionQueue(await api('GET', '/api/queue/today'));
    } catch { /* handled */ }
  });

  $('rec-queue-body').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-cancel-appt]');
    if (!btn) return;
    try {
      await api('POST', `/api/appointments/${btn.dataset.cancelAppt}/cancel`);
      toast('تم إلغاء الموعد');
      renderReceptionQueue(await api('GET', '/api/queue/today'));
    } catch { /* handled */ }
  });

  $('rec-new-patient-btn').addEventListener('click', () => openPatientModal(null, (created) => {
    setReceptionPatient(created);
    loadReception();
  }));

  // 3. Doctor
  async function loadDoctor() {
    try {
      const [queue, todayAppts] = await Promise.all([api('GET', '/api/queue/today'), api('GET', '/api/appointments?date=today')]);
      const seen = new Set();
      state.docAppts = [...queue, ...todayAppts].filter((a) => a.status !== 'CANCELLED' && !seen.has(a.id) && seen.add(a.id));
      renderDoctorQueue();
      const target = (state.docSelectedAppt && state.docAppts.find((x) => x.id === state.docSelectedAppt.id)) || state.docAppts[0] || null;
      selectDoctorAppointment(target);
    } catch { /* handled */ }
  }

  function renderDoctorQueue() {
    setText('doc-queue-count', `${fmtNum(state.docAppts.length)} مراجعين`);
    $('doc-queue-body').innerHTML = state.docAppts.length
      ? state.docAppts.map((a) => {
          const pr = PRIORITY_META[a.priority] || PRIORITY_META.NORMAL;
          const st = APPT_STATUS[a.status] || APPT_STATUS.SCHEDULED;
          const sel = state.docSelectedAppt && state.docSelectedAppt.id === a.id ? 'selected' : '';
          const docSub = hasRole('ADMIN') && a.doctorName ? ` • ${esc(a.doctorName)}` : '';
          return `<tr class="clickable ${sel}" data-doc-appt="${a.id}">
            <td><div class="patient"><span class="initial">${esc(initialChar(a.patientName))}</span><div>${esc(a.patientName)}<div class="sub-line">${esc(st.label)}${docSub}</div></div></div></td>
            <td><span class="pill ${pr.cls}">${esc(pr.label)}</span></td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="2" class="empty-note">لا توجد مواعيد لليوم.</td></tr>';
  }

  async function selectDoctorAppointment(appt) {
    state.docSelectedAppt = appt;
    renderDoctorQueue();
    const done = Boolean(appt && appt.status === 'COMPLETED');
    $('doc-diagnosis').disabled = !appt || done;
    $('doc-rx-notes').disabled = !appt || done;
    $('doc-complete-btn').disabled = !appt || done;
    $('doc-complete-btn').textContent = done ? 'تم إكمال هذه المعاينة' : 'حفظ المعاينة وإكمالها';
    if (!appt) {
      ['doc-appt-badge', 'doc-p-name', 'doc-p-age', 'doc-p-phone', 'doc-p-blood'].forEach((id) => setText(id, '—'));
      $('doc-diagnosis').value = '';
      $('doc-rx-notes').value = '';
      return;
    }
    setText('doc-appt-badge', `موعد #${appt.id}`);
    setText('doc-p-name', appt.patientName || '—');
    $('doc-diagnosis').value = appt.diagnosis || '';
    $('doc-rx-notes').value = appt.treatmentNotes || '';
    try {
      const p = await api('GET', `/api/patients/${appt.patientId}`, null, { silent: true });
      setText('doc-p-age', p.age != null ? `${p.age} سنة` : '—');
      setText('doc-p-phone', p.phone || '—');
      setText('doc-p-blood', p.bloodType || '—');
    } catch {
      ['doc-p-age', 'doc-p-phone', 'doc-p-blood'].forEach((id) => setText(id, '—'));
    }
  }

  $('doc-refresh-btn').addEventListener('click', loadDoctor);
  $('doc-queue-body').addEventListener('click', (e) => {
    const tr = e.target.closest('[data-doc-appt]');
    const appt = tr && state.docAppts.find((x) => x.id === Number(tr.dataset.docAppt));
    if (appt) selectDoctorAppointment(appt);
  });
  $('doc-complete-btn').addEventListener('click', async () => {
    if (!state.docSelectedAppt) { toast('اختر مراجعاً من الطابور أولاً.', true); return; }
    const diagnosis = $('doc-diagnosis').value.trim();
    if (!diagnosis) { toast('اكتب التشخيص الطبي أولاً.', true); return; }
    try {
      await api('POST', `/api/appointments/${state.docSelectedAppt.id}/complete`, {
        diagnosis, treatmentNotes: $('doc-rx-notes').value.trim(),
      });
      toast('تم حفظ المعاينة وإصدار فاتورة الاستشارة.');
      loadDoctor();
    } catch { /* handled */ }
  });

  // 4. Finance
  async function loadFinance() {
    try {
      const invPath = $('fin-filter-select').value === 'unpaid' ? '/api/invoices?status=unpaid' : '/api/invoices';
      const [summary, invoices] = await Promise.all([api('GET', '/api/reports/summary'), api('GET', invPath)]);
      setText('fin-rev-today', fmtNum(summary.revenueToday));
      setText('fin-unpaid', fmtNum(summary.unpaidInvoices));
      setText('fin-paid', fmtNum(summary.paidInvoices));
      renderBarChart('fin-weekly-chart', summary.weeklyRevenue || [], 'amount');
      renderFinancePie(summary.paidInvoices, summary.unpaidInvoices);
      setText('fin-inv-count', fmtNum(invoices.length));
      $('fin-inv-body').innerHTML = invoices.length
        ? invoices.map((inv) => {
            const paid = inv.status === 'PAID';
            return `<tr>
              <td>#${inv.id}</td>
              <td>${esc(inv.patientName)}</td>
              <td>${fmtNum(inv.amount)} د.ع</td>
              <td><span class="pill ${paid ? 'p-green' : 'p-amber'}">${paid ? 'مدفوعة' : 'غير مدفوعة'}</span></td>
              <td>${esc(inv.description)}</td>
              <td>${fmtDate(inv.createdAt)}</td>
              <td>${paid ? '—' : `<button type="button" class="primary btn-sm" data-pay-inv="${inv.id}">تسجيل الدفع</button>`}</td>
            </tr>`;
          }).join('')
        : '<tr><td colspan="7" class="empty-note">لا توجد فواتير مسجلة.</td></tr>';
    } catch { /* handled */ }
  }

  function renderBarChart(containerId, rows, valueKey) {
    const maxVal = Math.max(1, ...rows.map((r) => Number(r[valueKey] || 0)));
    $(containerId).innerHTML = rows.map((r) => {
      const val = Number(r[valueKey] || 0);
      const pct = val > 0 ? Math.max(8, Math.round((val / maxVal) * 100)) : 4;
      let label = r.label || r.date || '';
      if (!r.label && r.date) {
        const d = new Date(`${r.date}T00:00:00`);
        if (!Number.isNaN(d.getTime())) label = d.toLocaleDateString('ar-EG', { weekday: 'short' });
      }
      return `<div class="bar" style="height:${pct}%"><em>${val > 0 ? fmtNum(val) : ''}</em><span>${esc(label)}</span></div>`;
    }).join('');
  }

  function renderFinancePie(paidAmount, unpaidAmount) {
    const paid = Number(paidAmount || 0), unpaid = Number(unpaidAmount || 0), total = paid + unpaid;
    setText('fin-pie-total', fmtNum(total));
    const pPaid = total > 0 ? Math.round((paid / total) * 100) : 0;
    const pUnpaid = total > 0 ? Math.max(0, 100 - pPaid) : 0;
    $('fin-pie').style.background = total > 0 ? `conic-gradient(#168393 0 ${pPaid}%, #e7a747 ${pPaid}% 100%)` : '#e8eff3';
    $('fin-legend').innerHTML = `
      <div class="legend-item"><span class="legend-label"><i class="legend-dot" style="background:#168393"></i>المدفوعة</span><div class="legend-meta"><b>${fmtNum(pPaid)}٪</b><small>${fmtNum(paid)} د.ع</small></div></div>
      <div class="legend-item"><span class="legend-label"><i class="legend-dot" style="background:#e7a747"></i>غير المدفوعة</span><div class="legend-meta"><b>${fmtNum(pUnpaid)}٪</b><small>${fmtNum(unpaid)} د.ع</small></div></div>
    `;
  }

  $('fin-filter-select').addEventListener('change', loadFinance);
  $('fin-inv-body').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-pay-inv]');
    if (!btn) return;
    try { await api('POST', `/api/invoices/${btn.dataset.payInv}/paid`); toast('تم تسجيل دفع الفاتورة'); loadFinance(); } catch {}
  });
  $('fin-new-invoice-btn').addEventListener('click', async () => {
    try {
      const patients = state.patientsCache.length ? state.patientsCache : await api('GET', '/api/patients');
      state.patientsCache = patients;
      openModal('إنشاء فاتورة جديدة', `
        <form id="inv-form">
          <div class="field"><label>المريض</label><select id="if-patient">${patients.map((p) => `<option value="${p.id}">${esc(p.fullName)} (#${p.id})</option>`).join('')}</select></div>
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
              amount: $('if-amount').value.trim(),
              description: $('if-desc').value.trim(),
            });
            closeModal(); toast('تم إنشاء الفاتورة'); loadFinance();
          } catch {}
        });
      });
    } catch {}
  });

  // 5. Patients
  async function loadPatients() {
    try {
      const list = await api('GET', `/api/patients?q=${encodeURIComponent($('pat-search-input').value.trim())}`);
      state.patientsCache = list;
      setText('pat-count', fmtNum(list.length));
      $('pat-body').innerHTML = list.length
        ? list.map((p) => `<tr>
            <td>#${p.id}</td>
            <td><div class="patient"><span class="initial">${esc(initialChar(p.fullName))}</span>${esc(p.fullName)}</div></td>
            <td>${p.age != null ? fmtNum(p.age) : '—'}</td>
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
    } catch {}
  }

  async function openPatientModal(p, onSaved) {
    const isEdit = Boolean(p && p.id);
    if (!isEdit) {
      try { state.doctors = await api('GET', '/api/doctors', null, { silent: true }); } catch {}
    }
    const doctorSection = isEdit ? '' : `
      <div class="details">
        <div class="field"><label>تحويل مباشر إلى طبيب (اختياري)</label><select id="pf-doctor"><option value="">— تسجيل الملف فقط دون تحويل —</option>${state.doctors.map((d) => `<option value="${d.id}">${esc(d.name)}${d.specialty ? ' — ' + esc(d.specialty) : ''}</option>`).join('')}</select></div>
        <div class="field"><label>مستوى الأولوية</label><select id="pf-priority"><option value="NORMAL">اعتيادي</option><option value="URGENT">مستعجل</option><option value="EMERGENCY">طارئ</option></select></div>
      </div>`;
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
        <div class="modal-actions"><button type="button" class="soft" id="pf-cancel">إلغاء</button><button type="submit" class="primary">حفظ</button></div>
      </form>
    `, () => {
      if (p && p.gender) $('pf-gender').value = p.gender;
      if (p && p.bloodType) $('pf-blood').value = p.bloodType;
      $('pf-cancel').addEventListener('click', closeModal);
      $('pat-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          fullName: $('pf-name').value.trim(), nationalId: $('pf-nid').value.trim(),
          gender: $('pf-gender').value, birthDate: $('pf-dob').value || null,
          phone: $('pf-phone').value.trim(), address: $('pf-addr').value.trim(),
          bloodType: $('pf-blood').value, rfidUid: $('pf-rfid').value.trim(), notes: $('pf-notes').value.trim(),
        };
        const chosenDocId = !isEdit && $('pf-doctor') ? Number($('pf-doctor').value) : 0;
        try {
          const saved = isEdit ? await api('PUT', `/api/patients/${p.id}`, payload) : await api('POST', '/api/patients', payload);
          if (chosenDocId) {
            await api('POST', '/api/appointments', {
              patientId: saved.id, doctorId: chosenDocId, priority: $('pf-priority').value, reason: payload.notes, checkIn: true,
            });
          }
          closeModal();
          toast(isEdit ? 'تم تحديث ملف المريض' : (chosenDocId ? 'تم تسجيل المريض وتحويله إلى طابور الطبيب' : 'تم تسجيل المريض بنجاح'));
          if (onSaved) onSaved(saved); else loadPatients();
        } catch {}
      });
    });
  }

  async function openPatientProfileModal(id) {
    try {
      const { patient: p, vitals = [], appointments: appts = [], invoices } = await api('GET', `/api/patients/${id}/history`);
      const vitalsHtml = vitals.length ? vitals.slice(0, 5).map((v) => `<div>${fmtNum(v.heartRate)} BPM — ${fmtDate(v.measuredAt)} ${fmtTime(v.measuredAt)}</div>`).join('') : 'لا توجد قياسات نبض مسجلة.';
      const apptsHtml = appts.length ? appts.slice(0, 6).map((a) => {
        const st = APPT_STATUS[a.status] || { label: a.status, cls: 'p-blue' };
        return `<div class="row-sep"><span>${fmtDate(a.appointmentTime)} — ${esc(a.doctorName)}</span> <span class="pill ${st.cls}">${esc(st.label)}</span>${a.diagnosis ? ` <span>• التشخيص: ${esc(a.diagnosis)}</span>` : ''}${a.treatmentNotes ? `<div class="sub-line">العلاج: ${esc(a.treatmentNotes)}</div>` : ''}</div>`;
      }).join('') : 'لا توجد زيارات مسجلة.';
      const invSection = Array.isArray(invoices) ? `<div class="detail mt-12"><small>سجل الفواتير (${fmtNum(invoices.length)})</small><b>${
        invoices.length ? invoices.slice(0, 6).map((i) => `<div class="row-sep">#${i.id} — ${fmtNum(i.amount)} د.ع <span class="pill ${i.status === 'PAID' ? 'p-green' : 'p-amber'}">${i.status === 'PAID' ? 'مدفوعة' : 'غير مدفوعة'}</span></div>`).join('') : 'لا توجد فواتير مسجلة.'
      }</b></div>` : '';
      openModal(`ملف المريض: ${p.fullName}`, `
        <div class="details">
          <div class="detail"><small>رقم الملف</small><b>#${p.id}</b></div>
          <div class="detail"><small>العمر / الجنس</small><b>${p.age != null ? fmtNum(p.age) + ' سنة' : '—'} / ${esc(fmtGender(p.gender) || '—')}</b></div>
          <div class="detail"><small>الهاتف</small><b>${esc(p.phone)}</b></div>
          <div class="detail"><small>فصيلة الدم</small><b>${esc(p.bloodType)}</b></div>
          <div class="detail"><small>رقم الهوية</small><b>${esc(p.nationalId)}</b></div>
          <div class="detail"><small>بطاقة RFID</small><b>${esc(p.rfidUid)}</b></div>
        </div>
        <div class="detail mt-12"><small>العنوان</small><b>${esc(p.address)}</b></div>
        <div class="detail mt-12"><small>ملاحظات</small><b>${esc(p.notes)}</b></div>
        <div class="detail mt-12"><small>سجل الزيارات والتشخيص والعلاج (${fmtNum(appts.length)})</small><b>${apptsHtml}</b></div>
        ${invSection}
        <div class="detail mt-12"><small>آخر قياسات النبض</small><b>${vitalsHtml}</b></div>
      `);
    } catch {}
  }

  $('pat-search-btn').addEventListener('click', loadPatients);
  $('pat-search-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); loadPatients(); } });
  $('pat-new-btn').addEventListener('click', () => openPatientModal(null));
  $('pat-body').addEventListener('click', async (e) => {
    const viewBtn = e.target.closest('[data-view-pat]');
    if (viewBtn) return openPatientProfileModal(Number(viewBtn.dataset.viewPat));
    const editBtn = e.target.closest('[data-edit-pat]');
    if (editBtn) { const p = state.patientsCache.find((x) => x.id === Number(editBtn.dataset.editPat)); if (p) openPatientModal(p); return; }
    const delBtn = e.target.closest('[data-del-pat]');
    if (!delBtn) return;
    const p = state.patientsCache.find((x) => x.id === Number(delBtn.dataset.delPat));
    if (!window.confirm(`هل تريد حذف ملف المريض "${(p && p.fullName) || '#' + delBtn.dataset.delPat}" نهائياً مع كافة مواعيده وفواتيره؟`)) return;
    try { await api('DELETE', `/api/patients/${delBtn.dataset.delPat}`); toast('تم حذف ملف المريض'); loadPatients(); } catch {}
  });

  // 6. RFID Page
  async function loadRfidPage() { await refreshSerialPorts(); await pollDeviceState(); }
  async function refreshSerialPorts() {
    try {
      const d = await api('GET', '/api/device/ports');
      const list = [...(d.ports || [])];
      if (d.defaultPort && !list.includes(d.defaultPort)) list.push(d.defaultPort);
      const sel = $('rfid-port-select');
      sel.innerHTML = list.length ? list.map((p) => `<option value="${esc(p)}">${esc(p)}${d.connected && d.port === p ? ' — متصل' : ''}</option>`).join('') : '<option value="COM3">COM3</option>';
      sel.value = d.port || d.defaultPort || sel.value;
      updateDeviceIndicators(d);
    } catch {}
  }

  async function rfidLookup(raw, silent = false) {
    const uid = (raw || $('rfid-manual-input').value).trim();
    if (!uid) return;
    try {
      const p = await api('GET', `/api/rfid/${encodeURIComponent(uid)}`, null, { silent: true });
      state.rfidPatient = p;
      $('rfid-open-profile-btn').classList.remove('hidden');
      $('rfid-patient-result').innerHTML = `
        <div class="details">
          <div class="detail"><small>الاسم</small><b>${esc(p.fullName)}</b></div>
          <div class="detail"><small>رقم الملف</small><b>#${p.id}</b></div>
          <div class="detail"><small>الهاتف</small><b>${esc(p.phone)}</b></div>
          <div class="detail"><small>فصيلة الدم / العمر</small><b>${esc(p.bloodType)} • ${p.age != null ? fmtNum(p.age) + ' سنة' : '—'}</b></div>
        </div>`;
    } catch {
      state.rfidPatient = null;
      $('rfid-open-profile-btn').classList.add('hidden');
      const canManage = hasRole('ADMIN', 'RECEPTIONIST');
      $('rfid-patient-result').innerHTML = `<span style="color:#c65e61">لم يتم العثور على مريض مرتبط بالبطاقة <b>${esc(uid)}</b>.</span>${canManage ? `
        <div class="inline-row mt-12" style="flex-wrap:wrap">
          <button type="button" class="primary" id="rfid-register-new-btn">＋ تسجيل مريض جديد بهذه البطاقة</button>
          <button type="button" class="soft" id="rfid-link-existing-btn">ربط البطاقة بمريض حالي</button>
        </div>` : ''}`;
      if (canManage) {
        $('rfid-register-new-btn').addEventListener('click', () => openPatientModal({ rfidUid: uid }, (s) => rfidLookup(s.rfidUid || uid, true)));
        $('rfid-link-existing-btn').addEventListener('click', () => openLinkRfidModal(uid));
      }
      if (!silent) toast('البطاقة غير مسجلة لأي مريض.', true);
    }
  }

  async function openLinkRfidModal(uid) {
    try {
      const patients = await api('GET', '/api/patients');
      state.patientsCache = patients;
      if (!patients.length) { toast('لا يوجد مرضى مسجلون حالياً.', true); return; }
      openModal(`ربط البطاقة ${uid} بمريض`, `
        <form id="link-rfid-form">
          <div class="field"><label for="lr-patient">اختر المريض</label><select id="lr-patient" required>${patients.map((p) => `<option value="${p.id}">${esc(p.fullName)} (#${p.id})${p.rfidUid ? ' — لديه بطاقة: ' + esc(p.rfidUid) : ''}</option>`).join('')}</select></div>
          <div class="modal-actions"><button type="button" class="soft" id="lr-cancel">إلغاء</button><button type="submit" class="primary">ربط البطاقة</button></div>
        </form>
      `, () => {
        $('lr-cancel').addEventListener('click', closeModal);
        $('link-rfid-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const p = state.patientsCache.find((x) => x.id === Number($('lr-patient').value));
          if (!p) return;
          try {
            await api('PUT', `/api/patients/${p.id}`, { ...p, rfidUid: uid });
            closeModal(); toast(`تم ربط البطاقة ${uid} بالمريض ${p.fullName}`); rfidLookup(uid, true);
          } catch {}
        });
      });
    } catch {}
  }

  $('rfid-refresh-ports-btn').addEventListener('click', refreshSerialPorts);
  $('rfid-connect-btn').addEventListener('click', async () => {
    const port = $('rfid-port-select').value;
    try { const d = await api('POST', '/api/device/connect', port ? { port } : {}); updateDeviceIndicators(d); toast(`تم الاتصال بالمنفذ ${d.port || port}`); } catch {}
  });
  $('rfid-disconnect-btn').addEventListener('click', async () => {
    try { updateDeviceIndicators(await api('POST', '/api/device/disconnect', {})); toast('تم قطع الاتصال بالجهاز'); } catch {}
  });
  $('rfid-lookup-btn').addEventListener('click', () => rfidLookup());
  $('rfid-manual-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); rfidLookup(); } });
  $('rfid-open-profile-btn').addEventListener('click', () => { if (state.rfidPatient) openPatientProfileModal(state.rfidPatient.id); });
  $('rfid-start-hr-btn').addEventListener('click', async () => {
    try {
      if (state.hrActive) {
        updateHeartRateSession(await api('POST', '/api/device/hr/stop', {}));
        toast('تم إلغاء قياس نبض القلب');
      } else {
        updateHeartRateSession(await api('POST', '/api/device/hr/start', {}));
        toast('ثبّت إصبع المريض على الحساس لمدة 15 ثانية...');
      }
    } catch {}
  });
  $('rfid-save-hr-btn').addEventListener('click', async () => {
    if (state.hrActive) { toast('انتظر حتى ينتهي القياس أولاً.', true); return; }
    if (!state.rfidPatient) { toast('امسح بطاقة مريض أولاً.', true); return; }
    if (state.lastBpm == null) { toast('ابدأ قياس النبض (15 ثانية) أولاً.', true); return; }
    try {
      const v = await api('POST', '/api/vitals', { patientId: state.rfidPatient.id, heartRate: Number(state.lastBpm) });
      toast(`تم حفظ نبض القلب (${v.heartRate} BPM) للمريض ${state.rfidPatient.fullName}`);
    } catch {}
  });

  // 7. Monthly Reports (Printable & CSV Export)
  function currentMonthStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  function fmtMonthLabel(ym) {
    const d = new Date(`${ym}-01T00:00:00`);
    return Number.isNaN(d.getTime()) ? ym : d.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  }

  async function loadReports() {
    const input = $('rep-month-input');
    if (!input.value) input.value = currentMonthStr();
    const month = input.value;
    try {
      const s = await api('GET', `/api/reports/summary?month=${encodeURIComponent(month)}`);
      state.lastReport = s;
      const monthLabel = fmtMonthLabel(s.month || month);
      const now = new Date().toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
      setText('rep-print-title', `عيادتي — التقرير الشهري (${monthLabel})`);
      setText('rep-month-badge', monthLabel);
      setText('rep-meta', `تاريخ الإصدار: ${now} • أُعدّ بواسطة: ${(state.user && state.user.fullName) || '—'}`);
      setText('rep-patients', fmtNum(s.patients));
      setText('rep-appts', fmtNum(s.monthlyAppointments));
      setText('rep-completed-sub', `${fmtNum(s.monthlyCompleted)} مكتملة خلال الشهر`);
      setText('rep-paid', fmtNum(s.monthlyPaid));
      setText('rep-unpaid', fmtNum(s.monthlyUnpaid));
      const weeks = s.monthlyWeeks || [];
      renderBarChart('rep-weekly-chart', weeks, 'count');
      $('rep-daily-body').innerHTML = weeks.length
        ? weeks.map((w) => `<tr>
            <td>${esc(w.label)}</td>
            <td>${esc(w.range)}</td>
            <td>${fmtNum(w.count)}</td>
            <td>${fmtNum(w.amount)} د.ع</td>
          </tr>`).join('')
        : '<tr><td colspan="4" class="empty-note">لا توجد بيانات لهذا الشهر.</td></tr>';
      const docs = s.doctorStats || [];
      setText('rep-doc-count', `${fmtNum(docs.length)} أطباء`);
      $('rep-doctors-body').innerHTML = docs.length
        ? docs.map((d) => `<tr>
            <td>${esc(d.name)}</td>
            <td>${esc(d.specialty || 'العيادة العامة')}</td>
            <td>${fmtNum(d.fee)} د.ع</td>
            <td><span class="pill p-green">${fmtNum(d.completed)}</span></td>
            <td>${fmtNum(d.total)}</td>
          </tr>`).join('')
        : '<tr><td colspan="5" class="empty-note">لا يوجد أطباء مسجلون.</td></tr>';
    } catch {}
  }

  function exportReportCsv() {
    const s = state.lastReport;
    if (!s) { toast('حمّل التقرير أولاً.', true); return; }
    const ym = s.month || currentMonthStr();
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['التقرير الشهري — عيادتي', fmtMonthLabel(ym)],
      [],
      ['المؤشر', 'القيمة'],
      ['إجمالي المرضى المسجلين', s.patients ?? 0],
      ['مواعيد الشهر', s.monthlyAppointments ?? 0],
      ['المعاينات المكتملة خلال الشهر', s.monthlyCompleted ?? 0],
      ['إيرادات الشهر المدفوعة (د.ع)', s.monthlyPaid ?? 0],
      ['فواتير الشهر غير المدفوعة (د.ع)', s.monthlyUnpaid ?? 0],
      [],
      ['الأسبوع', 'الأيام', 'عدد المواعيد', 'الإيرادات (د.ع)'],
      ...(s.monthlyWeeks || []).map((w) => [w.label, w.range, w.count || 0, w.amount || 0]),
      [],
      ['الطبيب', 'التخصص', 'أجرة الكشف', 'المكتملة', 'إجمالي الشهر'],
      ...(s.doctorStats || []).map((d) => [d.name, d.specialty || 'العيادة العامة', d.fee || 0, d.completed || 0, d.total || 0]),
    ];
    const csv = '\uFEFF' + lines.map((r) => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `clinic-report-${ym}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(`تم تصدير تقرير ${fmtMonthLabel(ym)} بصيغة CSV`);
  }

  $('rep-month-input').addEventListener('change', loadReports);
  $('rep-refresh-btn').addEventListener('click', loadReports);
  $('rep-print-btn').addEventListener('click', () => window.print());
  $('rep-csv-btn').addEventListener('click', exportReportCsv);

  // 8. Settings & Users
  async function loadSettings() {
    setText('set-username', state.user.username);
    setText('set-fullname', state.user.fullName);
    setText('set-role', ROLE_LABELS[state.user.role] || state.user.role);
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
    } catch {}
  }

  function openUserModal(u) {
    const isEdit = Boolean(u);
    const isDoc = (role) => role === 'DOCTOR';
    openModal(isEdit ? 'تعديل مستخدم' : 'إضافة مستخدم جديد', `
      <form id="user-form">
        <div class="field"><label>اسم المستخدم</label><input id="uf-username" value="${esc(rawVal(u && u.username))}" required></div>
        <div class="field"><label>الاسم الكامل</label><input id="uf-fullname" value="${esc(rawVal(u && u.fullName))}" required></div>
        ${isEdit ? '' : '<div class="field"><label>الدور</label><select id="uf-role"><option value="RECEPTIONIST">استقبال</option><option value="DOCTOR">طبيب</option><option value="ADMIN">مدير</option></select></div>'}
        <div class="field"><label>${isEdit ? 'كلمة مرور جديدة (اتركها فارغة للإبقاء)' : 'كلمة المرور'}</label><input id="uf-password" type="password" ${isEdit ? '' : 'required'}></div>
        <div class="details" id="uf-doc-fields">
          <div class="field"><label>التخصص (للطبيب)</label><input id="uf-spec" value="${esc(rawVal(u && u.specialty))}"></div>
          <div class="field"><label>أجرة الاستشارة</label><input id="uf-fee" type="number" min="0" value="${u && u.consultationFee !== undefined ? u.consultationFee : 0}"></div>
        </div>
        <div class="modal-actions"><button type="button" class="soft" id="uf-cancel">إلغاء</button><button type="submit" class="primary">حفظ</button></div>
      </form>
    `, () => {
      const syncDocFields = () => $('uf-doc-fields').classList.toggle('hidden', !isDoc(isEdit ? u.role : $('uf-role').value));
      syncDocFields();
      if (!isEdit) $('uf-role').addEventListener('change', syncDocFields);
      $('uf-cancel').addEventListener('click', closeModal);
      $('user-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          username: $('uf-username').value.trim(), fullName: $('uf-fullname').value.trim(),
          specialty: $('uf-spec').value.trim(), consultationFee: $('uf-fee').value.trim() || '0',
        };
        if ($('uf-password').value) payload.password = $('uf-password').value;
        try {
          if (isEdit) { payload.active = u.active; await api('PUT', `/api/users/${u.id}`, payload); }
          else { payload.role = $('uf-role').value; await api('POST', '/api/users', payload); }
          closeModal(); toast(isEdit ? 'تم تحديث بيانات المستخدم' : 'تم إنشاء المستخدم'); loadSettings();
        } catch {}
      });
    });
  }

  $('set-add-user-btn').addEventListener('click', () => openUserModal(null));
  $('set-users-body').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-user]');
    if (editBtn) { const u = state.usersCache.find((x) => x.id === Number(editBtn.dataset.editUser)); if (u) openUserModal(u); return; }
    const toggleBtn = e.target.closest('[data-toggle-user]');
    if (!toggleBtn) return;
    try { await api('POST', `/api/users/${toggleBtn.dataset.toggleUser}/toggle-active`); toast('تم تحديث حالة الحساب'); loadSettings(); } catch {}
  });
})();
