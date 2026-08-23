/* ============================================================
   WA — Personal Progress
   Fully offline, client-side only. No network, no backend, no
   database, no analytics, no external libraries.

   STORAGE NOTE:
   All data lives in this browser's localStorage, which belongs to
   the browser/profile on this particular device. If the user clears
   browsing/site data, uses a private window, uninstalls the browser
   or resets the device, the data can be lost permanently.
   Use Export Backup regularly.

   SECURITY NOTE:
   The access password is a light privacy layer meant to stop casual
   access only. It is NOT cryptographic security: someone with
   technical access to the device, source code or browser storage
   could inspect the data.
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- Constants ---------------- */
  var STORAGE_KEY = 'wa.data.v1';
  var DATA_VERSION = 1;
  var ACCESS_PASSWORD = 'WA'; // single password for every protected action
  var STATUS = { SUCCESS: 'success', FAIL: 'unsuccessful' };

  var MILESTONES = [
    { len: 3, bonus: 50 },
    { len: 7, bonus: 150 },
    { len: 14, bonus: 300 },
    { len: 30, bonus: 1000 }
  ];

  var ACHIEVEMENTS = [
    { id: 'first', icon: '🏆', name: 'FIRST STEP', desc: 'Record your first successful day.', need: 1, type: 'count' },
    { id: 's3', icon: '🔥', name: '3 DAY STREAK', desc: 'Reach 3 consecutive successful days.', need: 3, type: 'streak' },
    { id: 's7', icon: '🔥', name: '7 DAY STREAK', desc: 'Reach 7 consecutive successful days.', need: 7, type: 'streak' },
    { id: 's14', icon: '⚡', name: '14 DAY STREAK', desc: 'Reach 14 consecutive successful days.', need: 14, type: 'streak' },
    { id: 's30', icon: '💎', name: '30 DAY STREAK', desc: 'Reach 30 consecutive successful days.', need: 30, type: 'streak' },
    { id: 's60', icon: '🌟', name: '60 DAY STREAK', desc: 'Reach 60 consecutive successful days.', need: 60, type: 'streak' },
    { id: 's90', icon: '👑', name: '90 DAY STREAK', desc: 'Reach 90 consecutive successful days.', need: 90, type: 'streak' },
    { id: 's100', icon: '🚀', name: '100 DAY STREAK', desc: 'Reach 100 consecutive successful days.', need: 100, type: 'streak' }
  ];

  var MESSAGES = [
    'One day at a time.',
    'Small decisions create big changes.',
    'Keep moving forward.',
    'Protect your progress.',
    'Consistency beats perfection.',
    'Steady effort compounds.',
    'Today is a fresh page.'
  ];

  var AUTOLOCK_OPTIONS = [
    { label: 'Off', value: 0 },
    { label: '1 minute', value: 60000 },
    { label: '5 minutes', value: 300000 },
    { label: '10 minutes', value: 600000 },
    { label: '30 minutes', value: 1800000 }
  ];

  var GOAL_OPTIONS = [7, 14, 30, 60, 90];

  var DOW_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var DOW_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  /* ---------------- Application state ---------------- */
  var state = {
    data: null,
    view: 'dashboard',
    calYear: 0,
    calMonth: 0,
    editMode: false,
    ringPeriod: 'all',
    storageOK: true,
    autoLockTimer: null
  };

  var $ = function (id) { return document.getElementById(id); };
  var qsa = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  /* ============================================================
     DATE HELPERS — always local dates, format YYYY-MM-DD.
     Never use toISOString() (it shifts by timezone).
     ============================================================ */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function toISO(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function fromISO(iso) {
    var p = String(iso).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 0, 0, 0, 0);
  }

  function isValidISO(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    var d = fromISO(iso);
    return !isNaN(d.getTime()) && toISO(d) === iso;
  }

  function today() {
    var n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), n.getDate());
  }

  function todayISO() { return toISO(today()); }

  function addDays(d, n) {
    var c = new Date(d.getTime());
    c.setDate(c.getDate() + n);
    return c;
  }

  function formatLong(iso) {
    var d = fromISO(iso);
    return MONTHS[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
  }

  /* Monday-first weekday index (0 = Monday ... 6 = Sunday) */
  function dowIndex(d) { return (d.getDay() + 6) % 7; }

  function startOfWeek(d) { return addDays(d, -dowIndex(d)); }

  function isFutureISO(iso) { return fromISO(iso).getTime() > today().getTime(); }

  /* ============================================================
     DATA LAYER
     ============================================================ */
  function defaultData() {
    return {
      version: DATA_VERSION,
      entries: {},
      settings: { autoLock: 0, theme: 'dark', goal: 30 },
      meta: { onboarded: false, achievements: [], bestSeen: 0, created: todayISO() }
    };
  }

  function loadData() {
    var raw = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      // Storage blocked (private mode / disabled cookies) — run in memory.
      state.storageOK = false;
      return defaultData();
    }
    if (!raw) return defaultData();
    try {
      var parsed = JSON.parse(raw);
      return sanitize(parsed);
    } catch (e) {
      // Corrupted storage — fall back to a clean structure rather than crashing.
      return defaultData();
    }
  }

  /* Defensive normalisation of anything read from storage or a backup file */
  function sanitize(obj) {
    var out = defaultData();
    if (!obj || typeof obj !== 'object') return out;

    if (obj.entries && typeof obj.entries === 'object') {
      Object.keys(obj.entries).forEach(function (k) {
        var v = obj.entries[k];
        if (isValidISO(k) && (v === STATUS.SUCCESS || v === STATUS.FAIL)) out.entries[k] = v;
      });
    }
    if (obj.settings && typeof obj.settings === 'object') {
      var al = Number(obj.settings.autoLock);
      out.settings.autoLock = AUTOLOCK_OPTIONS.some(function (o) { return o.value === al; }) ? al : 0;
      out.settings.theme = ['dark', 'light', 'system'].indexOf(obj.settings.theme) >= 0 ? obj.settings.theme : 'dark';
      var g = parseInt(obj.settings.goal, 10);
      out.settings.goal = (isFinite(g) && g > 0 && g <= 3650) ? g : 30;
    }
    if (obj.meta && typeof obj.meta === 'object') {
      out.meta.onboarded = !!obj.meta.onboarded;
      out.meta.bestSeen = Math.max(0, parseInt(obj.meta.bestSeen, 10) || 0);
      out.meta.created = isValidISO(obj.meta.created) ? obj.meta.created : todayISO();
      if (Array.isArray(obj.meta.achievements)) {
        out.meta.achievements = obj.meta.achievements.filter(function (id) {
          return ACHIEVEMENTS.some(function (a) { return a.id === id; });
        });
      }
    }
    return out;
  }

  function saveData() {
    if (!state.storageOK) return false;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
      return true;
    } catch (e) {
      state.storageOK = false;
      toast('Storage unavailable — changes may not persist.');
      return false;
    }
  }

  function resetData() {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    state.data = defaultData();
    state.editMode = false;
  }

  /* ============================================================
     CALCULATIONS
     ============================================================ */
  function entriesOf(status) {
    var e = state.data.entries, out = [];
    Object.keys(e).forEach(function (k) { if (e[k] === status) out.push(k); });
    return out.sort();
  }

  function calculateCurrentStreak() {
    var e = state.data.entries;
    var d = today();
    var t = toISO(d);
    if (e[t] !== STATUS.SUCCESS) {
      if (e[t] === STATUS.FAIL) return 0;   // today explicitly unsuccessful
      d = addDays(d, -1);                   // today not recorded yet -> look back
    }
    var streak = 0;
    while (e[toISO(d)] === STATUS.SUCCESS) {
      streak++;
      d = addDays(d, -1);
    }
    return streak;
  }

  /* All consecutive success runs, as lengths */
  function successRuns() {
    var days = entriesOf(STATUS.SUCCESS);
    var runs = [], run = 0, prev = null;
    for (var i = 0; i < days.length; i++) {
      var cur = fromISO(days[i]);
      if (prev && (cur.getTime() - prev.getTime()) === 86400000) {
        run++;
      } else {
        if (run) runs.push(run);
        run = 1;
      }
      prev = cur;
    }
    if (run) runs.push(run);
    return runs;
  }

  function calculateBestStreak() {
    var runs = successRuns();
    return runs.length ? Math.max.apply(null, runs) : 0;
  }

  /* Score is always derived from stored entries — never stored raw */
  function calculateScore() {
    var success = entriesOf(STATUS.SUCCESS).length;
    var score = success * 100;
    successRuns().forEach(function (len) {
      MILESTONES.forEach(function (m) {
        // Each milestone is granted once per streak run, never repeatedly.
        if (len >= m.len) score += m.bonus;
      });
    });
    return score;
  }

  function periodEntries(period) {
    var e = state.data.entries;
    if (period === 'all') {
      return Object.keys(e).sort().map(function (k) { return { date: k, status: e[k] }; });
    }
    var n = parseInt(period, 10);
    var out = [];
    for (var i = n - 1; i >= 0; i--) {
      var iso = toISO(addDays(today(), -i));
      if (e[iso]) out.push({ date: iso, status: e[iso] });
    }
    return out;
  }

  function calculateProgress(period) {
    var list = periodEntries(period || 'all');
    var ok = list.filter(function (x) { return x.status === STATUS.SUCCESS; }).length;
    return {
      total: list.length,
      success: ok,
      fail: list.length - ok,
      pct: list.length ? Math.round((ok / list.length) * 100) : 0
    };
  }

  function monthStats(year, month) {
    var e = state.data.entries, ok = 0, bad = 0;
    Object.keys(e).forEach(function (k) {
      var d = fromISO(k);
      if (d.getFullYear() === year && d.getMonth() === month) {
        if (e[k] === STATUS.SUCCESS) ok++; else bad++;
      }
    });
    var total = ok + bad;
    return { ok: ok, bad: bad, total: total, pct: total ? Math.round((ok / total) * 100) : 0 };
  }

  /* ============================================================
     UI HELPERS: toast, modal, password prompt
     ============================================================ */
  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2600);
  }

  var modalCloseHandler = null;

  function openModal(cfg) {
    var root = $('modalRoot');
    $('modalTitle').textContent = cfg.title || '';
    $('modalSub').textContent = cfg.subtitle || '';
    $('modalSub').classList.toggle('hidden', !cfg.subtitle);
    $('modalBody').innerHTML = cfg.body || '';

    var actions = $('modalActions');
    actions.innerHTML = '';
    (cfg.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (a.cls || 'btn-ghost');
      b.textContent = a.label;
      b.addEventListener('click', function () {
        if (a.onClick) a.onClick();
        else closeModal();
      });
      actions.appendChild(b);
    });

    root.classList.remove('hidden');
    modalCloseHandler = cfg.onClose || null;
    if (cfg.onOpen) cfg.onOpen();
    var focusEl = root.querySelector('input, .btn');
    if (focusEl) setTimeout(function () { focusEl.focus(); }, 40);
  }

  function closeModal() {
    $('modalRoot').classList.add('hidden');
    $('modalBody').innerHTML = '';
    $('modalActions').innerHTML = '';
    if (modalCloseHandler) { var h = modalCloseHandler; modalCloseHandler = null; h(); }
  }

  function verifyPassword(value) {
    return String(value) === ACCESS_PASSWORD;
  }

  /* Reusable password gate — used by every protected action */
  function promptPassword(opts) {
    openModal({
      title: opts.title || 'Password required',
      subtitle: opts.subtitle || '',
      body:
        '<label class="field-label" for="mPass">Enter password</label>' +
        '<div class="pass-wrap"><input class="input" id="mPass" type="password" placeholder="••••••••" autocomplete="off" aria-describedby="mPassErr">' +
        '<button class="pass-toggle" type="button" data-toggle="mPass" aria-label="Show password">👁</button></div>' +
        '<p class="err" id="mPassErr" role="alert" aria-live="assertive"></p>',
      actions: [
        {
          label: opts.confirmLabel || 'Confirm',
          cls: opts.confirmCls || 'btn-primary',
          onClick: function () {
            var v = $('mPass').value;
            if (verifyPassword(v)) {
              closeModal();
              opts.onSuccess();
            } else {
              $('mPassErr').textContent = 'Incorrect password';
              $('mPass').value = '';
              $('mPass').focus();
            }
          }
        },
        { label: 'Cancel', cls: 'btn-ghost' }
      ],
      onOpen: function () {
        bindPassToggles();
        var input = $('mPass');
        input.addEventListener('keydown', function (ev) {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            $('modalActions').querySelector('.btn').click();
          }
        });
      }
    });
  }

  function bindPassToggles() {
    qsa('[data-toggle]').forEach(function (btn) {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', function () {
        var input = $(btn.getAttribute('data-toggle'));
        if (!input) return;
        var show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.textContent = show ? '🙈' : '👁';
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        input.focus();
      });
    });
  }

  /* ============================================================
     LOCK / UNLOCK / PRIVACY
     ============================================================ */
  function lockApplication() {
    $('app').classList.add('hidden');
    $('privacyScreen').classList.add('hidden');
    $('welcomeScreen').classList.add('hidden');
    $('modalRoot').classList.add('hidden');
    $('lockScreen').classList.remove('hidden');
    $('lockPass').value = '';
    $('lockErr').textContent = '';
    state.editMode = false;
    updateEditBanner();
    clearTimeout(state.autoLockTimer);
    setTimeout(function () { $('lockPass').focus(); }, 60);
  }

  function unlockApplication() {
    $('lockScreen').classList.add('hidden');
    $('welcomeScreen').classList.add('hidden');
    $('app').classList.remove('hidden');
    var t = today();
    state.calYear = t.getFullYear();
    state.calMonth = t.getMonth();
    renderAll();
    resetAutoLock();
  }

  function showPrivacy() {
    $('privacyScreen').classList.remove('hidden');
    $('modalRoot').classList.add('hidden');
  }

  function hidePrivacy() { $('privacyScreen').classList.add('hidden'); }

  function resetAutoLock() {
    clearTimeout(state.autoLockTimer);
    var ms = state.data.settings.autoLock;
    if (!ms) return;
    state.autoLockTimer = setTimeout(function () {
      if (!$('app').classList.contains('hidden')) lockApplication();
    }, ms);
  }

  /* ============================================================
     RECORDING / EDITING DAYS
     ============================================================ */
  function recordDay(iso, status) {
    if (!isValidISO(iso)) { toast('Invalid date.'); return false; }
    if (isFutureISO(iso)) { toast('Future dates cannot be recorded.'); return false; }
    if (state.data.entries[iso] && !state.editMode) { toast('This entry is locked.'); return false; }
    state.data.entries[iso] = status;
    saveData();
    afterDataChange();
    return true;
  }

  function editDay(iso, status) {
    if (!state.editMode) { toast('Edit Mode is not active.'); return false; }
    return recordDay(iso, status);
  }

  /* Runs after every data mutation: re-render everything and check awards */
  function afterDataChange() {
    checkAchievements();
    checkPersonalBest();
    renderAll();
  }

  function openDayModal(iso) {
    if (!isValidISO(iso)) { toast('Invalid date.'); return; }

    if (isFutureISO(iso)) {
      openModal({
        title: 'Not available',
        subtitle: formatLong(iso),
        body: '<p>Future dates cannot be recorded.</p>',
        actions: [{ label: 'Close', cls: 'btn-ghost' }]
      });
      return;
    }

    var existing = state.data.entries[iso];

    // Locked: recorded and not in Edit Mode
    if (existing && !state.editMode) {
      openModal({
        title: 'Entry locked',
        subtitle: formatLong(iso),
        body:
          '<p>Status already recorded.</p>' +
          '<p class="muted small">This entry is locked. Editing requires Edit Mode in Settings.</p>',
        actions: [{ label: 'Close', cls: 'btn-ghost' }]
      });
      return;
    }

    var isEdit = !!existing;
    var currentLabel = existing
      ? (existing === STATUS.SUCCESS ? '✓ Option A' : '✕ Option B')
      : 'Not recorded';

    openModal({
      title: isEdit ? 'Edit entry' : 'Daily check',
      subtitle: formatLong(iso),
      body:
        '<p class="muted small">Current status</p>' +
        '<p><strong>' + currentLabel + '</strong></p>' +
        '<p class="muted small">Choose your status</p>',
      actions: [
        {
          label: '✓ Option A', cls: 'btn-success',
          onClick: function () { closeModal(); applyChoice(iso, STATUS.SUCCESS, isEdit); }
        },
        {
          label: '✕ Option B', cls: 'btn-danger',
          onClick: function () { closeModal(); applyChoice(iso, STATUS.FAIL, isEdit); }
        },
        { label: 'Cancel', cls: 'btn-ghost' }
      ]
    });
  }

  function applyChoice(iso, status, isEdit) {
    var ok = isEdit ? editDay(iso, status) : recordDay(iso, status);
    if (!ok) return;

    if (status === STATUS.FAIL) {
      // Neutral, supportive wording — never guilt-inducing.
      openModal({
        title: 'Recorded',
        subtitle: formatLong(iso),
        body:
          '<p>Your long-term progress is still here.</p>' +
          '<p class="muted small">Historical points remain. Focus on the next day.</p>',
        actions: [{ label: 'Continue', cls: 'btn-primary' }]
      });
    } else {
      toast(isEdit ? 'Entry updated.' : 'Day recorded ✓');
    }
  }

  /* ============================================================
     ACHIEVEMENTS / PERSONAL BEST
     ============================================================ */
  function unlockedIds() {
    var best = calculateBestStreak();
    var successCount = entriesOf(STATUS.SUCCESS).length;
    return ACHIEVEMENTS.filter(function (a) {
      return a.type === 'count' ? successCount >= a.need : best >= a.need;
    }).map(function (a) { return a.id; });
  }

  function checkAchievements() {
    var now = unlockedIds();
    var known = state.data.meta.achievements || [];
    var fresh = now.filter(function (id) { return known.indexOf(id) === -1; });
    if (fresh.length) {
      state.data.meta.achievements = now;
      saveData();
      var a = ACHIEVEMENTS.filter(function (x) { return x.id === fresh[0]; })[0];
      showAchievementPop(a.name);
    } else if (known.length !== now.length) {
      // Data was edited downward — keep the stored list in sync.
      state.data.meta.achievements = now;
      saveData();
    }
  }

  var achTimer = null;
  function showAchievementPop(name) {
    $('achPopName').textContent = name;
    $('achPop').classList.remove('hidden');
    clearTimeout(achTimer);
    achTimer = setTimeout(function () { $('achPop').classList.add('hidden'); }, 3200);
  }

  function checkPersonalBest() {
    var best = calculateBestStreak();
    if (best > (state.data.meta.bestSeen || 0)) {
      var isNew = state.data.meta.bestSeen > 0;
      state.data.meta.bestSeen = best;
      saveData();
      if (isNew) toast('🎉 New personal best — ' + best + ' days');
    }
  }

  /* ============================================================
     RENDERING
     ============================================================ */
  function renderAll() {
    renderDashboard();
    renderCalendar();
    renderStatistics();
    renderAchievements();
    renderSettings();
  }

  function renderDashboard() {
    var cur = calculateCurrentStreak();
    var best = calculateBestStreak();
    var score = calculateScore();

    $('dashCurrent').textContent = cur;
    $('dashBest').textContent = best;
    $('dashScore').textContent = score.toLocaleString('en-US');

    // Progress ring
    var p = calculateProgress(state.ringPeriod);
    var r = 86, circ = 2 * Math.PI * r;
    var fg = $('ringFg');
    fg.style.strokeDasharray = circ.toFixed(2);
    fg.style.strokeDashoffset = (circ - (circ * p.pct / 100)).toFixed(2);
    fg.style.stroke = p.pct >= 70 ? 'var(--success)' : (p.pct >= 40 ? 'var(--primary)' : 'var(--danger)');
    $('ringPct').textContent = p.pct + '%';
    $('ringDetail').textContent = p.total
      ? p.success + ' successful of ' + p.total + ' recorded ' + (p.total === 1 ? 'day' : 'days')
      : 'No entries recorded in this period yet.';

    // Today card
    var t = todayISO();
    $('todayDate').textContent = formatLong(t);
    var st = state.data.entries[t];
    var badge = $('todayStatus');
    var btn = $('btnRecordToday');
    if (!st) {
      badge.textContent = 'Not recorded';
      badge.className = 'pill pill-neutral';
      btn.textContent = 'Record Today';
      btn.disabled = false;
      btn.className = 'btn btn-primary full';
      $('todayNote').textContent = 'One entry per day. Entries lock after recording.';
    } else {
      var good = st === STATUS.SUCCESS;
      badge.textContent = good ? 'Recorded ✓ (A)' : 'Recorded ✓ (B)';
      badge.className = 'pill ' + (good ? 'pill-success' : 'pill-fail');
      btn.textContent = state.editMode ? 'Edit Today' : 'Recorded ✓';
      btn.disabled = !state.editMode;
      btn.className = 'btn ' + (state.editMode ? 'btn-primary' : 'btn-ghost') + ' full';
      $('todayNote').textContent = state.editMode
        ? 'Edit Mode is active — today can be changed.'
        : 'Today is locked. Editing requires Edit Mode.';
    }

    // Goal card
    var goal = state.data.settings.goal;
    var done = Math.min(cur, goal);
    var pct = goal ? Math.round((done / goal) * 100) : 0;
    $('goalTarget').textContent = goal;
    $('goalCount').textContent = cur + ' / ' + goal;
    $('goalBar').style.width = Math.min(100, pct) + '%';
    $('goalBarWrap').setAttribute('aria-valuenow', String(Math.min(100, pct)));
    var remain = Math.max(0, goal - cur);
    $('goalRemain').textContent = remain === 0
      ? 'Goal reached — well done.'
      : remain + (remain === 1 ? ' day remaining' : ' days remaining');
  }

  function renderCalendar() {
    var y = state.calYear, m = state.calMonth;
    $('calMonth').textContent = MONTHS[m] + ' ' + y;

    var grid = $('calGrid');
    grid.innerHTML = '';

    var first = new Date(y, m, 1);
    var lead = dowIndex(first);
    var daysInMonth = new Date(y, m + 1, 0).getDate(); // handles leap years automatically
    var t = todayISO();

    for (var i = 0; i < lead; i++) {
      var blank = document.createElement('div');
      blank.className = 'cal-cell blank';
      blank.setAttribute('aria-hidden', 'true');
      grid.appendChild(blank);
    }

    for (var day = 1; day <= daysInMonth; day++) {
      var iso = y + '-' + pad(m + 1) + '-' + pad(day);
      var status = state.data.entries[iso];
      var future = isFutureISO(iso);

      var cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cal-cell';
      cell.dataset.date = iso;

      if (status === STATUS.SUCCESS) cell.classList.add('success');
      else if (status === STATUS.FAIL) cell.classList.add('fail');
      if (iso === t) cell.classList.add('today');
      if (future) { cell.classList.add('future'); cell.setAttribute('aria-disabled', 'true'); }
      if (status && state.editMode) cell.classList.add('editable');

      var num = document.createElement('span');
      num.textContent = day;
      cell.appendChild(num);

      var mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = status === STATUS.SUCCESS ? '✓' : (status === STATUS.FAIL ? '✕' : '');
      cell.appendChild(mark);

      var label = formatLong(iso) + ' — ' +
        (status === STATUS.SUCCESS ? 'successful' : status === STATUS.FAIL ? 'unsuccessful' : (future ? 'future date' : 'no entry'));
      cell.setAttribute('aria-label', label);
      cell.title = label;

      grid.appendChild(cell);
    }

    var ms = monthStats(y, m);
    $('calMonthOk').textContent = ms.ok;
    $('calMonthBad').textContent = ms.bad;
    $('calMonthTotal').textContent = ms.total;
    $('calMonthPct').textContent = ms.pct + '%';
  }

  function renderStatistics() {
    var cur = calculateCurrentStreak();
    var best = calculateBestStreak();
    var ok = entriesOf(STATUS.SUCCESS).length;
    var bad = entriesOf(STATUS.FAIL).length;
    var total = ok + bad;
    var consistency = total ? Math.round((ok / total) * 100) : 0;

    var rows = [
      ['Current Streak', cur + (cur === 1 ? ' day' : ' days')],
      ['Best Streak', best + (best === 1 ? ' day' : ' days')],
      ['WA Score', calculateScore().toLocaleString('en-US')],
      ['Successful Days', ok],
      ['Unsuccessful Days', bad],
      ['Recorded Days', total],
      ['Consistency', consistency + '%']
    ];
    $('statsList').innerHTML = rows.map(function (r) {
      return '<li><span class="k">' + r[0] + '</span><span class="v">' + r[1] + '</span></li>';
    }).join('');

    // This week (Mon–Sun of the current week)
    var wkStart = startOfWeek(today());
    var html = '';
    for (var i = 0; i < 7; i++) {
      var d = addDays(wkStart, i);
      var iso = toISO(d);
      var st = state.data.entries[iso];
      var cls = st === STATUS.SUCCESS ? 'dot-success' : st === STATUS.FAIL ? 'dot-fail' : 'dot-empty';
      var text = st === STATUS.SUCCESS ? 'Successful' : st === STATUS.FAIL ? 'Unsuccessful'
        : (isFutureISO(iso) ? 'Upcoming' : 'No entry');
      var mark = st === STATUS.SUCCESS ? '✓' : st === STATUS.FAIL ? '✕' : '–';
      html += '<li><span class="week-day">' + DOW_LONG[i] + '</span>' +
        '<span class="week-state"><span>' + mark + ' ' + text + '</span>' +
        '<span class="dot ' + cls + '" aria-hidden="true"></span></span></li>';
    }
    $('weekList').innerHTML = html;

    // This month
    var t = today();
    var ms = monthStats(t.getFullYear(), t.getMonth());
    $('mOk').textContent = ms.ok;
    $('mBad').textContent = ms.bad;
    $('mTotal').textContent = ms.total;
    $('mPct').textContent = ms.pct + '%';

    renderWeekChart();
    renderMonthStrip();
    renderSixMonthChart();
  }

  /* Weekday distribution of successful days (CSS bars, no libraries) */
  function renderWeekChart() {
    var counts = [0, 0, 0, 0, 0, 0, 0];
    entriesOf(STATUS.SUCCESS).forEach(function (iso) {
      counts[dowIndex(fromISO(iso))]++;
    });
    var max = Math.max.apply(null, counts.concat([1]));
    $('weekChart').innerHTML = counts.map(function (c, i) {
      var h = Math.round((c / max) * 100);
      return '<div class="chart-col"><span class="chart-val">' + c + '</span>' +
        '<div class="chart-bar" style="height:' + Math.max(3, h) + '%"></div>' +
        '<span class="chart-lab">' + DOW_SHORT[i] + '</span></div>';
    }).join('');
  }

  /* Day-by-day strip for the month shown in the Calendar view */
  function renderMonthStrip() {
    var y = state.calYear, m = state.calMonth;
    $('monthChartLabel').textContent = MONTHS[m] + ' ' + y;
    var days = new Date(y, m + 1, 0).getDate();
    var out = '';
    for (var d = 1; d <= days; d++) {
      var iso = y + '-' + pad(m + 1) + '-' + pad(d);
      var st = state.data.entries[iso];
      var cls = st === STATUS.SUCCESS ? 'success' : st === STATUS.FAIL ? 'fail' : '';
      out += '<div class="strip-cell ' + cls + '" title="' + formatLong(iso) + '"></div>';
    }
    $('monthStrip').innerHTML = out;
  }

  /* Successful days per month for the last 6 months */
  function renderSixMonthChart() {
    var base = today();
    var cols = [];
    for (var i = 5; i >= 0; i--) {
      var d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      cols.push({ y: d.getFullYear(), m: d.getMonth(), c: monthStats(d.getFullYear(), d.getMonth()).ok });
    }
    var max = Math.max.apply(null, cols.map(function (c) { return c.c; }).concat([1]));
    $('sixChart').innerHTML = cols.map(function (c) {
      var h = Math.round((c.c / max) * 100);
      return '<div class="chart-col"><span class="chart-val">' + c.c + '</span>' +
        '<div class="chart-bar" style="height:' + Math.max(3, h) + '%"></div>' +
        '<span class="chart-lab">' + MONTHS[c.m].slice(0, 3) + '</span></div>';
    }).join('');
  }

  function renderAchievements() {
    $('pbValue').textContent = calculateBestStreak();
    var unlocked = unlockedIds();
    $('achList').innerHTML = ACHIEVEMENTS.map(function (a) {
      var on = unlocked.indexOf(a.id) >= 0;
      return '<article class="ach ' + (on ? 'unlocked' : 'locked') + '">' +
        '<span class="ach-icon" aria-hidden="true">' + (on ? a.icon : '🔒') + '</span>' +
        '<div><p class="ach-name">' + a.name + '</p><p class="ach-desc">' + a.desc + '</p></div>' +
        '<span class="ach-state">' + (on ? 'UNLOCKED' : 'LOCKED') + '</span></article>';
    }).join('');
  }

  function renderSettings() {
    // Auto lock radios
    var list = $('autoLockList');
    if (!list.dataset.built) {
      list.innerHTML = AUTOLOCK_OPTIONS.map(function (o, i) {
        return '<label class="radio-row"><input type="radio" name="autolock" value="' + o.value +
          '" id="al' + i + '"><span>' + o.label + '</span></label>';
      }).join('');
      list.dataset.built = '1';
      list.addEventListener('change', function (ev) {
        if (ev.target && ev.target.name === 'autolock') {
          state.data.settings.autoLock = Number(ev.target.value);
          saveData();
          resetAutoLock();
          toast('Auto lock updated.');
        }
      });
    }
    qsa('input[name="autolock"]').forEach(function (r) {
      r.checked = Number(r.value) === state.data.settings.autoLock;
    });

    // Goal chips
    var chips = $('goalChips');
    var goal = state.data.settings.goal;
    var html = GOAL_OPTIONS.map(function (g) {
      return '<button class="chip' + (g === goal ? ' active' : '') + '" data-goal="' + g + '" type="button">' + g + ' Days</button>';
    }).join('');
    var isCustom = GOAL_OPTIONS.indexOf(goal) === -1;
    html += '<button class="chip' + (isCustom ? ' active' : '') + '" data-goal="custom" type="button">Custom' +
      (isCustom ? ' (' + goal + ')' : '') + '</button>';
    chips.innerHTML = html;

    // Theme chips
    qsa('#themeChips .chip').forEach(function (c) {
      c.classList.toggle('active', c.getAttribute('data-theme-opt') === state.data.settings.theme);
    });

    $('aboutVersion').textContent = state.data.version;
    $('btnEditMode').textContent = state.editMode ? 'Exit Edit Mode' : 'Edit Mode';
  }

  function updateEditBanner() {
    $('editBanner').classList.toggle('hidden', !state.editMode);
  }

  /* ============================================================
     EDIT MODE
     ============================================================ */
  function enterEditMode() {
    promptPassword({
      title: 'Edit history',
      subtitle: 'Unlock editing',
      confirmLabel: 'Unlock Editing',
      onSuccess: function () {
        state.editMode = true;
        updateEditBanner();
        renderAll();
        openModal({
          title: 'Edit mode active',
          subtitle: 'Entries are unlocked',
          body: '<p>You can now modify recorded entries from the Calendar.</p>' +
            '<p class="muted small">Statistics, streaks, score and achievements recalculate automatically.</p>',
          actions: [{
            label: 'Continue', cls: 'btn-primary',
            onClick: function () { closeModal(); switchView('calendar'); }
          }]
        });
      }
    });
  }

  function exitEditMode() {
    state.editMode = false;
    updateEditBanner();
    renderAll();
    toast('Edit Mode closed — entries locked.');
  }

  /* ============================================================
     EXPORT / IMPORT / CLEAR
     ============================================================ */
  function exportData() {
    try {
      var payload = {
        app: 'WA',
        backupVersion: DATA_VERSION,
        exportedAt: todayISO(),
        version: state.data.version,
        entries: state.data.entries,
        settings: state.data.settings,
        meta: {
          achievements: state.data.meta.achievements,
          bestSeen: state.data.meta.bestSeen,
          onboarded: state.data.meta.onboarded,
          created: state.data.meta.created
        }
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'WA-backup-' + todayISO() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('Backup file created.');
    } catch (e) {
      toast('Export failed on this browser.');
    }
  }

  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onerror = function () { toast('Could not read the file.'); };
    reader.onload = function () {
      var parsed;
      try {
        parsed = JSON.parse(String(reader.result));
      } catch (e) {
        invalidBackup();
        return;
      }
      if (!parsed || typeof parsed !== 'object' || !parsed.entries || typeof parsed.entries !== 'object') {
        invalidBackup();
        return;
      }
      var clean = sanitize(parsed);
      var count = Object.keys(clean.entries).length;
      openModal({
        title: 'Backup found',
        subtitle: count + (count === 1 ? ' entry' : ' entries') + ' detected',
        body: '<p>Do you want to restore this data?</p>' +
          '<p class="muted small">Restoring replaces the data currently stored in this browser.</p>',
        actions: [
          {
            label: 'Restore', cls: 'btn-primary',
            onClick: function () {
              closeModal();
              promptPassword({
                title: 'Confirm restore',
                subtitle: 'Password required',
                confirmLabel: 'Confirm',
                onSuccess: function () { importData(clean); }
              });
            }
          },
          { label: 'Cancel', cls: 'btn-ghost' }
        ]
      });
    };
    reader.readAsText(file);
  }

  function invalidBackup() {
    openModal({
      title: 'Import failed',
      subtitle: 'Invalid WA backup file.',
      body: '<p class="muted small">Choose a JSON file created with Export Backup.</p>',
      actions: [{ label: 'Close', cls: 'btn-ghost' }]
    });
  }

  function importData(clean) {
    clean.meta.onboarded = true;
    state.data = clean;
    saveData();
    applyTheme();
    afterDataChange();
    resetAutoLock();
    toast('Backup restored.');
    switchView('dashboard');
  }

  function confirmClearAll() {
    openModal({
      title: 'Warning',
      subtitle: 'Clear all data',
      body: '<p>This will permanently delete all WA data stored in this browser.</p>' +
        '<p class="muted small">This action cannot be undone unless you have a backup.</p>',
      actions: [
        {
          label: 'Continue', cls: 'btn-danger',
          onClick: function () {
            closeModal();
            promptPassword({
              title: 'Confirm deletion',
              subtitle: 'Password required',
              confirmLabel: 'Delete Everything',
              confirmCls: 'btn-danger',
              onSuccess: function () {
                resetData();
                applyTheme();
                renderAll();
                lockApplication();
                toast('All data removed.');
              }
            });
          }
        },
        { label: 'Cancel', cls: 'btn-ghost' }
      ]
    });
  }

  /* ============================================================
     GOAL / THEME
     ============================================================ */
  function setGoal(value) {
    var g = parseInt(value, 10);
    if (!isFinite(g) || g < 1 || g > 3650) { toast('Enter a number between 1 and 3650.'); return; }
    state.data.settings.goal = g;   // history is never touched by a goal change
    saveData();
    renderDashboard();
    renderSettings();
    toast('Goal set to ' + g + ' days.');
  }

  function openGoalPicker() {
    var opts = GOAL_OPTIONS.map(function (g) {
      return '<button class="chip" data-pick="' + g + '" type="button">' + g + ' Days</button>';
    }).join('');
    openModal({
      title: 'Current goal',
      subtitle: 'Choose a target streak',
      body: '<div class="chip-row" id="goalPick">' + opts + '</div>' +
        '<p class="field-label" style="margin-top:.8rem">Custom (days)</p>' +
        '<input class="input" id="goalCustom" type="number" min="1" max="3650" inputmode="numeric" placeholder="e.g. 45">',
      actions: [
        {
          label: 'Save custom', cls: 'btn-primary',
          onClick: function () {
            var v = $('goalCustom').value;
            if (!v) { toast('Enter a number first.'); return; }
            setGoal(v);
            closeModal();
          }
        },
        { label: 'Cancel', cls: 'btn-ghost' }
      ],
      onOpen: function () {
        $('goalPick').addEventListener('click', function (ev) {
          var b = ev.target.closest('[data-pick]');
          if (!b) return;
          setGoal(b.getAttribute('data-pick'));
          closeModal();
        });
      }
    });
  }

  function applyTheme() {
    var pref = state.data.settings.theme;
    var theme = pref;
    if (pref === 'system') {
      theme = (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
    }
    document.documentElement.setAttribute('data-theme', theme);
  }

  /* ============================================================
     NAVIGATION
     ============================================================ */
  function switchView(name) {
    state.view = name;
    ['dashboard', 'calendar', 'stats', 'awards', 'settings'].forEach(function (v) {
      var el = $('view-' + v);
      if (el) el.classList.toggle('hidden', v !== name);
    });
    qsa('.nav-btn, .side-link').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-view') === name);
    });
    if ($('mainArea')) $('mainArea').scrollTop = 0;
    window.scrollTo(0, 0);
  }

  /* ============================================================
     EVENT BINDING
     ============================================================ */
  function bindEvents() {
    bindPassToggles();

    // Lock screen
    $('lockForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (verifyPassword($('lockPass').value)) {
        $('lockErr').textContent = '';
        $('lockPass').value = '';
        unlockApplication();
      } else {
        $('lockErr').textContent = 'Incorrect password';
        $('lockPass').value = '';
        $('lockPass').focus();
      }
    });

    // Welcome / first use
    $('welcomeContinue').addEventListener('click', function () {
      $('welcomeStep1').classList.add('hidden');
      $('welcomeStep2').classList.remove('hidden');
      $('welcomePass').focus();
    });
    $('welcomeStep2').addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (verifyPassword($('welcomePass').value)) {
        state.data.meta.onboarded = true;
        saveData();
        $('welcomeErr').textContent = '';
        $('welcomePass').value = '';
        unlockApplication();
      } else {
        $('welcomeErr').textContent = 'Incorrect password';
        $('welcomePass').value = '';
        $('welcomePass').focus();
      }
    });

    // Navigation
    qsa('.nav-btn, .side-link').forEach(function (b) {
      b.addEventListener('click', function () { switchView(b.getAttribute('data-view')); });
    });

    // Topbar
    $('btnHide').addEventListener('click', showPrivacy);
    $('btnQuickHide').addEventListener('click', showPrivacy);
    $('privShow').addEventListener('click', hidePrivacy);
    $('btnLock').addEventListener('click', lockApplication);
    $('btnExitEdit').addEventListener('click', exitEditMode);

    // Dashboard
    $('btnRecordToday').addEventListener('click', function () { openDayModal(todayISO()); });
    qsa('.seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        qsa('.seg-btn').forEach(function (x) { x.classList.remove('active'); });
        b.classList.add('active');
        state.ringPeriod = b.getAttribute('data-period');
        renderDashboard();
      });
    });
    $('btnGoalQuick').addEventListener('click', openGoalPicker);

    // Calendar
    $('calPrev').addEventListener('click', function () { shiftMonth(-1); });
    $('calNext').addEventListener('click', function () { shiftMonth(1); });
    $('calToday').addEventListener('click', function () {
      var t = today();
      state.calYear = t.getFullYear();
      state.calMonth = t.getMonth();
      renderCalendar();
      renderMonthStrip();
    });
    $('calGrid').addEventListener('click', function (ev) {
      var cell = ev.target.closest('.cal-cell');
      if (!cell || cell.classList.contains('blank')) return;
      openDayModal(cell.dataset.date);
    });

    // Settings
    $('btnEditMode').addEventListener('click', function () {
      if (state.editMode) exitEditMode(); else enterEditMode();
    });
    $('goalChips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-goal]');
      if (!b) return;
      var g = b.getAttribute('data-goal');
      if (g === 'custom') openGoalPicker(); else setGoal(g);
    });
    $('themeChips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-theme-opt]');
      if (!b) return;
      state.data.settings.theme = b.getAttribute('data-theme-opt');
      saveData();
      applyTheme();
      renderSettings();
    });
    $('btnExport').addEventListener('click', exportData);
    $('btnImport').addEventListener('click', function () { $('importFile').click(); });
    $('importFile').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0];
      handleImportFile(f);
      ev.target.value = '';
    });
    $('btnClear').addEventListener('click', confirmClearAll);

    // Modal
    $('modalBackdrop').addEventListener('click', closeModal);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !$('modalRoot').classList.contains('hidden')) closeModal();
    });

    // Auto lock activity tracking
    ['click', 'keydown', 'touchstart', 'pointerdown', 'scroll'].forEach(function (evt) {
      document.addEventListener(evt, function () {
        if (!$('app').classList.contains('hidden')) resetAutoLock();
      }, { passive: true });
    });

    // Keep the "today" reference fresh when returning to the tab
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !$('app').classList.contains('hidden')) renderAll();
    });

    // Follow the OS theme while "System Default" is selected
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: light)');
      var onChange = function () { if (state.data.settings.theme === 'system') applyTheme(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  function shiftMonth(delta) {
    var d = new Date(state.calYear, state.calMonth + delta, 1);
    state.calYear = d.getFullYear();
    state.calMonth = d.getMonth();
    renderCalendar();
    renderMonthStrip();
  }

  /* ============================================================
     INIT
     ============================================================ */
  function init() {
    state.data = loadData();
    applyTheme();

    var t = today();
    state.calYear = t.getFullYear();
    state.calMonth = t.getMonth();

    $('motivation').textContent = MESSAGES[Math.floor(Math.random() * MESSAGES.length)];

    bindEvents();
    renderAll();
    updateEditBanner();

    if (!state.data.meta.onboarded) {
      $('lockScreen').classList.add('hidden');
      $('welcomeScreen').classList.remove('hidden');
    } else {
      lockApplication();
    }

    if (!state.storageOK) {
      toast('Browser storage unavailable — data will not persist.');
    }
  }

  // closest() fallback for very old engines (defensive, no dependencies)
  if (!Element.prototype.closest) {
    Element.prototype.closest = function (s) {
      var el = this;
      while (el && el.nodeType === 1) {
        if (el.matches(s)) return el;
        el = el.parentElement;
      }
      return null;
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
