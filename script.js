/*
WA — Private Offline Habit Tracker
All data stays in localStorage. No server, no database, no tracking.
Note: Browser storage belongs to the device/browser and may be lost
if the user clears browser/site data.
Passwords: WA
*/

const PASSWORD = 'WA';

let currentDate = new Date();
let data = loadData();
let editMode = false;
let autoLockTimer = null;

// --- Storage ---
function loadData() {
  try {
    const raw = localStorage.getItem('wa_data');
    if (!raw) return { version: 1, entries: {}, settings: { autoLock: 0, theme: 'dark', goal: 30 }, backupVersion: 1 };
    const d = JSON.parse(raw);
    d.entries = d.entries || {};
    d.settings = d.settings || { autoLock: 0, theme: 'dark', goal: 30 };
    return d;
  } catch (e) {
    return { version: 1, entries: {}, settings: { autoLock: 0, theme: 'dark', goal: 30 }, backupVersion: 1 };
  }
}
function saveData() {
  localStorage.setItem('wa_data', JSON.stringify(data));
}

// --- Password ---
function verifyPassword() {
  const input = document.getElementById('password-input');
  const ok = input.value === PASSWORD;
  document.getElementById('password-error').classList.toggle('show', !ok);
  return ok;
}
function unlockApp() {
  if (verifyPassword()) {
    document.getElementById('lock-screen').classList.remove('active');
    document.getElementById('app').classList.remove('hidden');
    document.getElementById('password-input').value = '';
    initApp();
  }
}
function toggleShow() {
  const input = document.getElementById('password-input');
  input.type = input.type === 'password' ? 'text' : 'password';
}

// --- Lock / Auto Lock ---
function resetAutoLock() {
  if (data.settings.autoLock > 0) {
    clearTimeout(autoLockTimer);
    autoLockTimer = setTimeout(lockApp, data.settings.autoLock * 1000);
  }
}
function lockApp() {
  document.getElementById('app').classList.add('hidden');
  document.getElementById('lock-screen').classList.add('active');
  editMode = false;
  document.getElementById('edit-banner').classList.add('hidden');
  document.getElementById('password-input').value = '';
}

// --- Views ---
function showView(name) {
  document.querySelectorAll('.view').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(el => el.classList.remove('active'));
  document.getElementById('view-' + name).classList.add('active');
  const btn = Array.from(document.querySelectorAll('.nav-btn')).find(b => b.getAttribute('onclick').includes(name));
  if (btn) btn.classList.add('active');
  resetAutoLock();
  if (name === 'stats') renderStats();
  if (name === 'calendar') renderCalendar();
  if (name === 'achievements') renderAchievements();
}

// --- Date Helpers ---
function fmtDate(y, m, d) { return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`; }
function parseKey(key) { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); }

// --- Dashboard ---
function initApp() {
  setTheme(data.settings.theme);
  document.getElementById('auto-lock').value = String(data.settings.autoLock);
  renderDashboard();
  renderCalendar();
  resetAutoLock();
  window.addEventListener('mousedown', resetAutoLock);
  window.addEventListener('keydown', resetAutoLock);
}
function renderDashboard() {
  const today = new Date();
  const todayKey = fmtDate(today.getFullYear(), today.getMonth(), today.getDate());
  document.getElementById('today-date').textContent = today.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });

  const has = data.entries[todayKey];
  const statusLabel = document.getElementById('today-status');
  const btn = document.getElementById('record-today-btn');
  if (has) {
    statusLabel.textContent = has === 'success' ? 'Recorded ✓' : 'Recorded';
    btn.style.display = 'none';
  } else {
    statusLabel.textContent = 'Not recorded';
    btn.style.display = 'block';
  }

  const streak = calculateCurrentStreak();
  const best = calculateBestStreak();
  document.getElementById('current-streak').textContent = streak + ' DAYS';
  document.getElementById('best-streak').textContent = best + ' DAYS';
  document.getElementById('wa-score').textContent = calculateScore();

  const progress = calculateProgress();
  const ring = document.querySelector('.ring-fill');
  const circumference = 2 * Math.PI * 85;
  const offset = circumference - (progress / 100) * circumference;
  ring.setAttribute('stroke-dasharray', `${circumference - offset} ${offset}`);
  document.querySelector('.ring-percent').textContent = Math.round(progress) + '%';

  const quotes = [
    "One day at a time.",
    "Small decisions create big changes.",
    "Keep moving forward.",
    "Protect your progress.",
    "Consistency beats perfection."
  ];
  document.getElementById('motivation-text').textContent = quotes[Math.floor(Math.random() * quotes.length)];
}

function openTodayModal() {
  const today = new Date();
  document.getElementById('modal-title').textContent = 'DAILY CHECK';
  document.getElementById('modal-date').textContent = fmtDate(today.getFullYear(), today.getMonth(), today.getDate());
  document.getElementById('modal-body').innerHTML = '<p>Choose your status</p>';
  document.getElementById('modal-actions').innerHTML = `
    <button onclick="recordDay('success')" class="btn-success">OPTION A</button>
    <button onclick="recordDay('unsuccessful')" class="btn-red">OPTION B</button>
  `;
  document.getElementById('modal').classList.remove('hidden');
  resetAutoLock();
}

function recordDay(status) {
  const today = new Date();
  const key = fmtDate(today.getFullYear(), today.getMonth(), today.getDate());
  data.entries[key] = status;
  saveData();
  document.getElementById('modal').classList.add('hidden');
  renderDashboard();
  renderCalendar();
}

// --- Calendar ---
function renderCalendar() {
  const y = currentDate.getFullYear();
  const m = currentDate.getMonth();
  document.getElementById('month-label').textContent = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });

  const firstDayOfMonth = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const grid = document.getElementById('calendar-grid');
  grid.innerHTML = '';

  const daysOfWeek = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
  daysOfWeek.forEach(d => {
    const header = document.createElement('div');
    header.className = 'day header';
    header.textContent = d;
    grid.appendChild(header);
  });

  for (let i = 0; i < firstDayOfMonth; i++) {
    const empty = document.createElement('div');
    empty.className = 'day empty';
    grid.appendChild(empty);
  }

  const today = new Date();
  for (let d = 1; d <= daysInMonth; d++) {
    const key = fmtDate(y, m, d);
    const btn = document.createElement('button');
    btn.className = 'day';
    btn.textContent = d;

    const btnDate = new Date(y, m, d);
    const isFuture = btnDate > new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (isFuture) btn.classList.add('future');

    if (data.entries[key] === 'success') btn.classList.add('success');
    else if (data.entries[key] === 'unsuccessful') btn.classList.add('unsuccessful');

    btn.onclick = () => handleDayClick(key, isFuture, y, m, d);
    grid.appendChild(btn);
  }
}
function changeMonth(delta) {
  currentDate.setMonth(currentDate.getMonth() + delta);
  renderCalendar();
}

function handleDayClick(key, future, y, m, d) {
  resetAutoLock();
  if (future) {
    document.getElementById('modal-title').textContent = 'Future Date';
    document.getElementById('modal-date').textContent = key;
    document.getElementById('modal-body').innerHTML = '<p>Future dates cannot be recorded.</p>';
    document.getElementById('modal-actions').innerHTML = '<button onclick="closeModal()" class="btn-cancel">Close</button>';
    document.getElementById('modal').classList.remove('hidden');
    return;
  }
  if (data.entries[key]) {
    if (editMode) {
      showEditModal(key, y, m, d);
    } else {
      document.getElementById('modal-title').textContent = 'Status Already Recorded';
      document.getElementById('modal-date').textContent = key;
      document.getElementById('modal-body').innerHTML = '<p>This entry is locked.</p>';
      document.getElementById('modal-actions').innerHTML = '<button onclick="closeModal()" class="btn-cancel">Close</button>';
      document.getElementById('modal').classList.remove('hidden');
    }
  } else {
    document.getElementById('modal-title').textContent = 'DAILY CHECK';
    document.getElementById('modal-date').textContent = key;
    document.getElementById('modal-body').innerHTML = '<p>Choose your status</p>';
    document.getElementById('modal-actions').innerHTML = `
      <button onclick="recordDayKey('${key}','success')" class="btn-success">OPTION A</button>
      <button onclick="recordDayKey('${key}','unsuccessful')" class="btn-red">OPTION B</button>
    `;
    document.getElementById('modal').classList.remove('hidden');
  }
}
function recordDayKey(key, status) {
  data.entries[key] = status;
  saveData();
  document.getElementById('modal').classList.add('hidden');
  renderCalendar();
  renderDashboard();
}
function showEditModal(key, y, m, d) {
  document.getElementById('modal-title').textContent = 'EDIT ENTRY';
  document.getElementById('modal-date').textContent = key;
  document.getElementById('modal-body').innerHTML = `<p>Current status: <strong>${data.entries[key] === 'success' ? 'Recorded' : 'Unsuccessful'}</strong></p>`;
  document.getElementById('modal-actions').innerHTML = `
    <button onclick="updateEntry('${key}','success')" class="btn-success">OPTION A</button>
    <button onclick="updateEntry('${key}','unsuccessful')" class="btn-red">OPTION B</button>
    <button onclick="closeModal()" class="btn-cancel">Cancel</button>
  `;
  document.getElementById('modal').classList.remove('hidden');
}
function updateEntry(key, status) {
  data.entries[key] = status;
  saveData();
  closeModal();
  renderCalendar();
  renderDashboard();
  if (document.getElementById('view-stats').classList.contains('active')) renderStats();
  if (document.getElementById('view-achievements').classList.contains('active')) renderAchievements();
}
function closeModal() { document.getElementById('modal').classList.add('hidden'); }

// --- Statistics ---
function calculateCurrentStreak() {
  const keys = Object.keys(data.entries).filter(k => data.entries[k] === 'success').sort();
  if (keys.length === 0) return 0;
  const today = new Date();
  let count = 0;
  for (let i = 0; i < 1000; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const k = fmtDate(d.getFullYear(), d.getMonth(), d.getDate());
    if (data.entries[k] === 'success') count++;
    else break;
  }
  return count;
}
function calculateBestStreak() {
  const keys = Object.keys(data.entries).filter(k => data.entries[k] === 'success').sort();
  let best = 0; let cur = 0;
  for (let i = 0; i < keys.length; i++) {
    const d = parseKey(keys[i]);
    if (i === 0) { cur = 1; best = 1; continue; }
    const prev = parseKey(keys[i - 1]);
    const diff = (d - prev) / (1000 * 60 * 60 * 24);
    if (diff === 1) cur++;
    else cur = 1;
    if (cur > best) best = cur;
  }
  return best;
}
function calculateScore() {
  const entries = Object.entries(data.entries);
  let score = 0;
  entries.forEach(([k, v]) => {
    if (v === 'success') score += 100;
  });
  const best = calculateBestStreak();
  if (best >= 3) score += 50;
  if (best >= 7) score += 150;
  if (best >= 14) score += 300;
  if (best >= 30) score += 1000;
  return score;
}
function calculateProgress() {
  const total = Object.keys(data.entries).length;
  if (total === 0) return 0;
  const success = Object.values(data.entries).filter(v => v === 'success').length;
  return (success / total) * 100;
}
function renderStats() {
  const streak = calculateCurrentStreak();
  const best = calculateBestStreak();
  const score = calculateScore();
  const success = Object.values(data.entries).filter(v => v === 'success').length;
  const uns = Object.values(data.entries).filter(v => v === 'unsuccessful').length;
  const total = Object.keys(data.entries).length;
  document.getElementById('stats-streak').textContent = streak + ' days';
  document.getElementById('stats-best').textContent = best + ' days';
  document.getElementById('stats-score').textContent = score;
  document.getElementById('stats-success').textContent = success;
  document.getElementById('stats-unsuccess').textContent = uns;
  document.getElementById('stats-recorded').textContent = total;
  document.getElementById('stats-consistency').textContent = total > 0 ? Math.round((success / total) * 100) + '%' : '0%';

  // Weekly chart
  let weeklyHTML = '';
  const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  days.forEach((d, i) => {
    const date = new Date();
    const diff = i - ((date.getDay() + 6) % 7);
    const test = new Date(date.getFullYear(), date.getMonth(), date.getDate() + diff);
    const key = fmtDate(test.getFullYear(), test.getMonth(), test.getDate());
    const val = data.entries[key] === 'success' ? '████' : (data.entries[key] === 'unsuccessful' ? '██' : ' ');
    weeklyHTML += `<div class="stat-row" style="grid-template-columns: 50px 1fr;"><span>${d}</span><strong>${val}</strong></div>`;
  });
  document.getElementById('weekly-chart').innerHTML = `<h4>This week</h4>` + weeklyHTML;

  // Monthly chart
  document.getElementById('monthly-chart').innerHTML = `
    <h4>This month</h4>
    <div class="stats-grid">
      <div class="stat-row"><span>Successful</span><strong>${Object.values(data.entries).filter(v => v === 'success').length}</strong></div>
      <div class="stat-row"><span>Unsuccessful</span><strong>${Object.values(data.entries).filter(v => v === 'unsuccessful').length}</strong></div>
      <div class="stat-row"><span>Recorded</span><strong>${Object.keys(data.entries).length}</strong></div>
      <div class="stat-row"><span>Consistency</span><strong>${Object.keys(data.entries).length > 0 ? Math.round((Object.values(data.entries).filter(v => v === 'success').length / Object.keys(data.entries).length) * 100) : 0}%</strong></div>
    </div>
  `;
}

// --- Achievements ---
function renderAchievements() {
  const milestones = [
    { title: 'FIRST STEP', desc: 'Record your first successful day.', target: 1 },
    { title: '3 DAY STREAK', desc: 'Reach 3 consecutive successful days.', target: 3 },
    { title: '7 DAY STREAK', desc: 'Reach 7 consecutive successful days.', target: 7 },
    { title: '14 DAY STREAK', desc: 'Reach 14 consecutive successful days.', target: 14 },
    { title: '30 DAY STREAK', desc: 'Reach 30 consecutive successful days.', target: 30 },
    { title: '60 DAY STREAK', desc: 'Reach 60 consecutive successful days.', target: 60 },
    { title: '90 DAY STREAK', desc: 'Reach 90 consecutive successful days.', target: 90 },
    { title: '100 DAY STREAK', desc: 'Reach 100 consecutive successful days.', target: 100 },
  ];
  const best = calculateBestStreak();
  const grid = document.getElementById('achievements-grid');
  grid.innerHTML = '';
  milestones.forEach(m => {
    const unlocked = best >= m.target;
    const card = document.createElement('div');
    card.className = 'achievement' + (unlocked ? ' unlocked' : '');
    card.innerHTML = `<h4>${m.title}</h4><p>${m.desc}</p>`;
    grid.appendChild(card);
  });
}

// --- Edit Mode ---
function enterEditMode() {
  const pw = prompt('Enter password');
  if (pw === PASSWORD) {
    editMode = true;
    document.getElementById('edit-banner').classList.remove('hidden');
    alert('EDIT MODE ACTIVE\nYou can now modify recorded entries.');
  } else {
    alert('Incorrect password');
  }
}
function exitEditMode() {
  editMode = false;
  document.getElementById('edit-banner').classList.add('hidden');
}

// --- Quick Hide ---
function quickHide() {
  document.getElementById('hide-overlay').classList.remove('hidden');
  resetAutoLock();
}
function showDashboard() {
  document.getElementById('hide-overlay').classList.add('hidden');
  resetAutoLock();
}

// --- Export / Import / Clear ---
function exportBackup() {
  const blob = new Blob([JSON.stringify({ ...data, exportDate: new Date().toISOString(), backupVersion: data.backupVersion })], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `WA-backup-${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
function importBackup(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const d = JSON.parse(e.target.result);
      if (!d || !d.entries) throw new Error('Invalid');
      if (confirm('Backup found. Do you want to restore this data?')) {
        const pw = prompt('Enter password');
        if (pw === PASSWORD) {
          data = d;
          saveData();
          initApp();
          alert('Backup restored.');
        } else {
          alert('Incorrect password');
        }
      }
    } catch (err) {
      alert('Invalid WA backup file.');
    }
  };
  reader.readAsText(file);
  input.value = '';
}
function confirmClear() {
  if (confirm('WARNING\nThis will permanently delete all WA data stored in this browser.\nThis action cannot be undone unless you have a backup.')) {
    const pw = prompt('Enter password');
    if (pw === PASSWORD) {
      if (confirm('This will permanently delete all WA data stored in this browser.')) {
        localStorage.removeItem('wa_data');
        data = loadData();
        initApp();
        alert('All data cleared.');
      }
    } else {
      alert('Incorrect password');
    }
  }
}

// --- Theme ---
function setTheme(theme) {
  data.settings.theme = theme;
  saveData();
  document.documentElement.setAttribute('data-theme', theme === 'system' ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : theme);
}
function updateAutoLock(val) {
  data.settings.autoLock = parseInt(val);
  saveData();
  resetAutoLock();
}

// --- Goal (stored but not fully implemented as UI section per spec) ---
// The spec mentions a Goals section; include a basic reference in stats

// Initialization
window.onload = () => {
  if (!localStorage.getItem('wa_intro')) {
    alert('Welcome to WA\nYour private progress tracker.\nEverything stays on this device.');
    localStorage.setItem('wa_intro', '1');
  }
  // If user hasn't unlocked yet, show lock screen
  document.getElementById('lock-screen').classList.add('active');
};
