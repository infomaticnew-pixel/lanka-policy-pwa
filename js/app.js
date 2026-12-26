const STORAGE_KEY = 'lankacover_clients_v1';
const SEEDED_FLAG_KEY = 'lankacover_seeded_v1';
const LANG_KEY = 'lankacover_msg_lang_v1';

const TAB_TITLES = {
  home: 'Today’s Action',
  clients: 'Clients & Policies',
  calculator: 'Maturity Calculator',
  settings: 'Settings & Backup'
};

const CSV_HEADERS = [
  'id',
  'fullName',
  'whatsapp',
  'birthday',
  'policyType',
  'policyNumber',
  'premium',
  'frequency',
  'renewalDate',
  'sumAssured',
  'notes'
];

let dueSoonOnly = false;
let calcMode = 'savings_vs_protection';
let maturityChart = null;
let latestQuoteSummary = '';

function formatLKR(amount) {
  const numeric = Number(amount) || 0;
  return 'Rs. ' + Math.round(numeric).toLocaleString('en-US');
}

function escapeHTML(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getMessageLanguage() {
  return localStorage.getItem(LANG_KEY) || 'en';
}

function setMessageLanguage(lang) {
  localStorage.setItem(LANG_KEY, lang);
  syncLanguageUI();
  renderDashboard();
}

function syncLanguageUI() {
  const lang = getMessageLanguage();
  const labels = { en: 'EN', si: 'සිංහල', ta: 'தமிழ்' };
  const pill = document.getElementById('header-lang-pill');
  if (pill) {
    pill.innerHTML = `<span class="h-2 w-2 rounded-full bg-wa"></span>${labels[lang] || 'EN'} • Ready`;
  }
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    const active = btn.dataset.langBtn === lang;
    btn.classList.toggle('bg-navy', active);
    btn.classList.toggle('text-white', active);
    btn.classList.toggle('border-navy', active);
    btn.classList.toggle('bg-white', !active);
    btn.classList.toggle('text-slate-700', !active);
    btn.classList.toggle('border-slate-300', !active);
  });
}

function formatWhatsAppNumber(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = '94' + digits.slice(1);
  } else if (digits.length === 9 && digits.startsWith('7')) {
    digits = '94' + digits;
  }
  return digits;
}

function buildWhatsAppUrl(phone, message) {
  const number = formatWhatsAppNumber(phone);
  const base = number ? `https://wa.me/${number}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

function buildRenewalMessage(client) {
  const lang = getMessageLanguage();
  const amt = formatLKR(client.premium);
  if (lang === 'si') {
    return `ආයුබෝවන් ${client.fullName}, ඔබගේ ${client.policyType} රක්ෂණ ඔප්පුව (${client.policyNumber}) සඳහා ${amt} වාරිකය ${client.renewalDate} දිනට ගෙවීමට නියමිත බව කාරුණිකව සිහිපත් කරමි. ස්තූතියි!`;
  }
  if (lang === 'ta') {
    return `வணக்கம் ${client.fullName}, உங்கள் ${client.policyType} காப்பீட்டுக் கொள்கை (${client.policyNumber})க்கான ${amt} தவணை ${client.renewalDate} அன்று செலுத்த வேண்டியது என்பதை அன்புடன் நினைவூட்டுகிறேன். நன்றி!`;
  }
  return `Hello ${client.fullName}, this is a polite reminder that your ${client.policyType} policy (${client.policyNumber}) premium of ${amt} is due on ${client.renewalDate}. Please let me know if you need any assistance. Thank you!`;
}

function buildBirthdayMessage(client) {
  const lang = getMessageLanguage();
  if (lang === 'si') {
    return `සුභ උපන්දිනයක් වේවා ${client.fullName}! ඔබට නිරෝගී සම්පත්, සතුට සහ සෞභාග්‍යය පිරි සුභම සුභ වසරක් වේවා! 🎉`;
  }
  if (lang === 'ta') {
    return `இனிய பிறந்தநாள் வாழ்த்துக்கள் ${client.fullName}! உங்களுக்கு நல்ல ஆரோக்கியம், மகிழ்ச்சி மற்றும் வளம் நிறைந்த ஆண்டாக அமைய வாழ்த்துகிறேன்! 🎉`;
  }
  return `Happy Birthday ${client.fullName}! Wishing you good health, happiness, and a prosperous year ahead. 🎉`;
}

function showClientNotice(message, isError = false) {
  const listEl = document.getElementById('client-list');
  if (!listEl) return;
  const existing = document.getElementById('client-notice');
  if (existing) existing.remove();

  const notice = document.createElement('div');
  notice.id = 'client-notice';
  notice.className = isError
    ? 'rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 text-xs font-medium'
    : 'rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-2.5 text-xs font-medium';
  notice.textContent = message;
  listEl.prepend(notice);
  setTimeout(() => notice.remove(), 3500);
}

function loadClients() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to load clients:', err);
    return [];
  }
}

function saveClients(clients) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clients));
    syncCounts();
    renderDashboard();
    return true;
  } catch (err) {
    console.error('localStorage save failed:', err);
    showClientNotice('Browser storage is blocked. Use a local server or normal window.', true);
    return false;
  }
}

function buildSampleClients() {
  const fmt = (offsetDays) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  };

  return [
    {
      id: 'cli_sample_1',
      fullName: 'Kasun Jayawardena',
      whatsapp: '0772345678',
      birthday: '1989-' + fmt(2).slice(5),
      policyType: 'Life',
      policyNumber: 'LIC-90412',
      premium: 25000,
      frequency: 'Monthly',
      renewalDate: fmt(5),
      sumAssured: 10000000,
      notes: 'Prefers WhatsApp reminders in the morning.'
    },
    {
      id: 'cli_sample_2',
      fullName: 'Dilani Fernando',
      whatsapp: '0719876543',
      birthday: '1993-' + fmt(0).slice(5),
      policyType: 'Education',
      policyNumber: 'EDU-44120',
      premium: 60000,
      frequency: 'Quarterly',
      renewalDate: fmt(22),
      sumAssured: 6500000,
      notes: 'Daughter Grade 4 savings plan.'
    },
    {
      id: 'cli_sample_3',
      fullName: 'Roshan Silva',
      whatsapp: '0765551122',
      birthday: '1984-09-02',
      policyType: 'Motor',
      policyNumber: 'MOT-77819',
      premium: 145000,
      frequency: 'Annual',
      renewalDate: fmt(75),
      sumAssured: 7500000,
      notes: 'Comprehensive cover for hybrid SUV.'
    }
  ];
}

function seedInitialClientsIfNeeded() {
  try {
    const seedState = localStorage.getItem(SEEDED_FLAG_KEY);
    const existing = loadClients();
    if (!seedState && existing.length === 0) {
      if (saveClients(buildSampleClients())) {
        localStorage.setItem(SEEDED_FLAG_KEY, 'seeded');
      }
    }
  } catch (err) {
    console.error('Seed check failed:', err);
  }
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  target.setHours(0, 0, 0, 0);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function daysUntilNextBirthday(dateStr) {
  if (!dateStr || !dateStr.includes('-')) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [, m, d] = dateStr.split('-').map(Number);
  let next = new Date(today.getFullYear(), m - 1, d);
  next.setHours(0, 0, 0, 0);
  if (next < today) {
    next = new Date(today.getFullYear() + 1, m - 1, d);
    next.setHours(0, 0, 0, 0);
  }
  return Math.round((next - today) / (1000 * 60 * 60 * 24));
}

function syncCounts() {
  const clients = loadClients();
  const due7 = clients.filter((c) => {
    const diff = daysUntil(c.renewalDate);
    return diff !== null && diff <= 7;
  }).length;
  const due30 = clients.filter((c) => {
    const diff = daysUntil(c.renewalDate);
    return diff !== null && diff <= 30;
  }).length;
  const bdays = clients.filter((c) => {
    const diff = daysUntilNextBirthday(c.birthday);
    return diff !== null && diff >= 0 && diff <= 7;
  }).length;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };

  setText('home-active-count', clients.length);
  setText('home-due-7', due7);
  setText('home-due-30', due30);
  setText('home-bday-count', bdays);
  setText('settings-client-count', clients.length);
}

function renderDashboard() {
  const renewalsEl = document.getElementById('home-renewals-list');
  const bdaysEl = document.getElementById('home-birthdays-list');
  if (!renewalsEl || !bdaysEl) return;

  const clients = loadClients();
  const renewals = clients
    .map((c) => ({ ...c, diff: daysUntil(c.renewalDate) }))
    .filter((c) => c.diff !== null && c.diff <= 30)
    .sort((a, b) => a.diff - b.diff);

  if (renewals.length === 0) {
    renewalsEl.innerHTML = `<div class="bg-white rounded-2xl p-4 border border-dashed border-slate-300 text-xs text-slate-500 text-center">No renewals due in the next 30 days.</div>`;
  } else {
    renewalsEl.innerHTML = renewals
      .map((c) => {
        const waUrl = buildWhatsAppUrl(c.whatsapp, buildRenewalMessage(c));
        const label = c.diff < 0 ? `Overdue ${Math.abs(c.diff)}d` : c.diff === 0 ? 'Due Today' : `In ${c.diff}d`;
        const badgeCls = c.diff < 0 ? 'due-pill-overdue' : c.diff <= 7 ? 'due-pill-soon' : 'due-pill-ok';
        return `
          <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <p class="font-bold text-navy text-sm truncate">${escapeHTML(c.fullName)}</p>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${badgeCls}">${label}</span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">${escapeHTML(c.policyType)} • ${formatLKR(c.premium)}</p>
            </div>
            <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="shrink-0 rounded-xl bg-wa text-white text-xs font-semibold px-3 py-2.5 active:scale-95 transition">
              WhatsApp
            </a>
          </div>
        `;
      })
      .join('');
  }

  const birthdays = clients
    .map((c) => ({ ...c, bDiff: daysUntilNextBirthday(c.birthday) }))
    .filter((c) => c.bDiff !== null && c.bDiff >= 0 && c.bDiff <= 7)
    .sort((a, b) => a.bDiff - b.bDiff);

  if (birthdays.length === 0) {
    bdaysEl.innerHTML = `<div class="bg-white rounded-2xl p-4 border border-dashed border-slate-300 text-xs text-slate-500 text-center">No client birthdays in the next 7 days.</div>`;
  } else {
    bdaysEl.innerHTML = birthdays
      .map((c) => {
        const waUrl = buildWhatsAppUrl(c.whatsapp, buildBirthdayMessage(c));
        const label = c.bDiff === 0 ? 'Today 🎉' : `In ${c.bDiff}d`;
        return `
          <div class="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <p class="font-bold text-navy text-sm truncate">${escapeHTML(c.fullName)}</p>
                <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 bg-tealbrand/10 text-tealbrand">${label}</span>
              </div>
              <p class="text-xs text-slate-500 mt-0.5">${escapeHTML(c.policyType)} Client • ${escapeHTML(c.whatsapp)}</p>
            </div>
            <a href="${waUrl}" target="_blank" rel="noopener noreferrer" class="shrink-0 rounded-xl bg-wa text-white text-xs font-semibold px-3 py-2.5 active:scale-95 transition">
              Wish on WA
            </a>
          </div>
        `;
      })
      .join('');
  }
}

function switchTab(tabName) {
  const validTab = Object.prototype.hasOwnProperty.call(TAB_TITLES, tabName) ? tabName : 'home';

  document.querySelectorAll('[data-view]').forEach((section) => {
    section.classList.toggle('hidden', section.dataset.view !== validTab);
  });

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.nav === validTab);
  });

  const titleEl = document.getElementById('header-title');
  if (titleEl) titleEl.textContent = TAB_TITLES[validTab];

  if (validTab === 'clients') renderClients();
  if (validTab === 'home') renderDashboard();
  if (validTab === 'calculator') updateCalculator();
  syncCounts();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleDueSoonFilter() {
  dueSoonOnly = !dueSoonOnly;
  const btn = document.getElementById('filter-due-btn');
  if (btn) {
    btn.classList.toggle('bg-amber-100', dueSoonOnly);
    btn.classList.toggle('border-amber-400', dueSoonOnly);
    btn.classList.toggle('text-amber-900', dueSoonOnly);
  }
  renderClients();
}

function openClientModal(clientId = null) {
  const modal = document.getElementById('client-modal');
  const form = document.getElementById('client-form');
  const title = document.getElementById('modal-title');
  form.reset();
  document.getElementById('client-id').value = '';

  if (clientId) {
    const client = loadClients().find((c) => c.id === clientId);
    if (!client) return;
    title.textContent = 'Edit Client Policy';
    document.getElementById('client-id').value = client.id;
    document.getElementById('full-name').value = client.fullName;
    document.getElementById('whatsapp').value = client.whatsapp;
    document.getElementById('birthday').value = client.birthday;
    document.getElementById('policy-type').value = client.policyType;
    document.getElementById('policy-number').value = client.policyNumber;
    document.getElementById('premium').value = client.premium;
    document.getElementById('frequency').value = client.frequency;
    document.getElementById('renewal-date').value = client.renewalDate;
    document.getElementById('sum-assured').value = client.sumAssured;
    document.getElementById('notes').value = client.notes || '';
  } else {
    title.textContent = 'Add Client Policy';
    const nextMonth = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    document.getElementById('renewal-date').value = nextMonth;
  }

  modal.classList.remove('hidden');
}

function closeClientModal() {
  document.getElementById('client-modal').classList.add('hidden');
}

function handleClientSubmit(event) {
  event.preventDefault();
  const idInput = document.getElementById('client-id').value;
  const clients = loadClients();

  const record = {
    id: idInput || 'cli_' + Date.now(),
    fullName: document.getElementById('full-name').value.trim(),
    whatsapp: document.getElementById('whatsapp').value.trim(),
    birthday: document.getElementById('birthday').value,
    policyType: document.getElementById('policy-type').value,
    policyNumber: document.getElementById('policy-number').value.trim(),
    premium: Number(document.getElementById('premium').value) || 0,
    frequency: document.getElementById('frequency').value,
    renewalDate: document.getElementById('renewal-date').value,
    sumAssured: Number(document.getElementById('sum-assured').value) || 0,
    notes: document.getElementById('notes').value.trim()
  };

  const existingIndex = clients.findIndex((c) => c.id === record.id);
  if (existingIndex >= 0) {
    clients[existingIndex] = record;
  } else {
    clients.unshift(record);
  }

  if (saveClients(clients)) {
    closeClientModal();
    renderClients();
    showClientNotice('Client policy saved.');
  }
}

function deleteClient(clientId) {
  const clients = loadClients().filter((c) => c.id !== clientId);
  if (saveClients(clients)) {
    renderClients();
    showClientNotice('Client policy deleted.');
  }
}

function renderClients() {
  const listEl = document.getElementById('client-list');
  if (!listEl) return;

  const query = (document.getElementById('search-input')?.value || '').trim().toLowerCase();
  const policyFilter = document.getElementById('filter-type')?.value || 'ALL';

  const filtered = loadClients().filter((c) => {
    const matchesText =
      !query ||
      c.fullName.toLowerCase().includes(query) ||
      c.policyNumber.toLowerCase().includes(query);
    const matchesType = policyFilter === 'ALL' || c.policyType === policyFilter;
    const diff = daysUntil(c.renewalDate);
    const matchesDue = !dueSoonOnly || (diff !== null && diff <= 30);
    return matchesText && matchesType && matchesDue;
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="bg-white rounded-2xl p-6 border border-dashed border-slate-300 text-center space-y-1">
        <p class="font-semibold text-navy text-sm">No matching policies</p>
        <p class="text-xs text-slate-500">Tap "+ Add Client Policy" or "Sample Data" to get started.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered
    .map((c) => {
      const diff = daysUntil(c.renewalDate);
      let badgeClass = 'due-pill-ok';
      let badgeText = diff !== null ? `Due in ${diff}d` : 'No date';
      if (diff !== null && diff < 0) {
        badgeClass = 'due-pill-overdue';
        badgeText = `Overdue ${Math.abs(diff)}d`;
      } else if (diff !== null && diff <= 30) {
        badgeClass = 'due-pill-soon';
        badgeText = diff === 0 ? 'Due Today' : `Due in ${diff}d`;
      }

      return `
        <article class="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="font-bold text-navy text-base leading-tight">${escapeHTML(c.fullName)}</h3>
              <p class="text-xs text-slate-500">${escapeHTML(c.policyType)} • ${escapeHTML(c.policyNumber)}</p>
            </div>
            <span class="text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${badgeClass}">${badgeText}</span>
          </div>

          <div class="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5">
            <div>
              <span class="text-slate-400 block">Premium (${escapeHTML(c.frequency)})</span>
              <span class="font-bold text-navy">${formatLKR(c.premium)}</span>
            </div>
            <div>
              <span class="text-slate-400 block">Sum Assured</span>
              <span class="font-bold text-tealbrand">${formatLKR(c.sumAssured)}</span>
            </div>
          </div>

          <div class="flex items-center justify-between text-xs text-slate-500">
            <span>WA: ${escapeHTML(c.whatsapp)}</span>
            <span>B-day: ${escapeHTML(c.birthday || '-')}</span>
          </div>

          ${c.notes ? `<p class="text-xs text-slate-600 italic border-l-2 border-tealbrand/40 pl-2">${escapeHTML(c.notes)}</p>` : ''}

          <div class="flex gap-2 pt-1">
            <button type="button" onclick="openClientModal('${c.id}')" class="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-navy">
              Edit
            </button>
            <button type="button" onclick="deleteClient('${c.id}')" class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              Delete
            </button>
          </div>
        </article>
      `;
    })
    .join('');
}

function loadSampleClients() {
  const existing = loadClients();
  const samples = buildSampleClients();
  const byId = new Map(existing.map((c) => [c.id, c]));
  samples.forEach((s) => byId.set(s.id, s));

  const merged = Array.from(byId.values());
  if (saveClients(merged)) {
    try {
      localStorage.setItem(SEEDED_FLAG_KEY, 'seeded');
    } catch (err) {
      console.error('Seed flag update failed:', err);
    }
    renderClients();
    showClientNotice('3 Sri Lankan sample policies loaded & saved.');
  }
}

function clearAllClients() {
  if (!confirm('Delete all saved client policies from this browser?')) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.setItem(SEEDED_FLAG_KEY, 'cleared');
  } catch (err) {
    console.error('Clear failed:', err);
    showClientNotice('Could not clear browser storage.', true);
    setBackupStatus('Could not clear browser storage.', true);
    return;
  }
  syncCounts();
  renderClients();
  renderDashboard();
  showClientNotice('All saved client policies cleared.');
  setBackupStatus('Cleared all clients. Sample data will stay off until you tap Sample Data.');
}

/* ---------------- PHASE 4: MATURITY CALCULATOR ---------------- */

function setCalcMode(mode) {
  calcMode = mode;
  const savingsBtn = document.getElementById('mode-savings-btn');
  const plansBtn = document.getElementById('mode-plans-btn');
  const rateBBox = document.getElementById('compare-rate-box');
  const rateATitle = document.getElementById('rate-a-title');

  const isPlans = mode === 'plan_a_vs_b';
  if (savingsBtn) {
    savingsBtn.className = isPlans
      ? 'rounded-xl py-2.5 px-2 text-xs font-semibold border bg-white text-slate-700 border-slate-300 transition'
      : 'rounded-xl py-2.5 px-2 text-xs font-semibold border bg-navy text-white border-navy transition';
  }
  if (plansBtn) {
    plansBtn.className = isPlans
      ? 'rounded-xl py-2.5 px-2 text-xs font-semibold border bg-navy text-white border-navy transition'
      : 'rounded-xl py-2.5 px-2 text-xs font-semibold border bg-white text-slate-700 border-slate-300 transition';
  }
  if (rateBBox) rateBBox.classList.toggle('hidden', !isPlans);
  if (rateATitle) rateATitle.textContent = isPlans ? 'Plan A Return %' : 'Plan Return %';

  updateCalculator();
}

function syncCalcFromRange(field) {
  const map = {
    age: ['calc-age', 'calc-age-num'],
    term: ['calc-term', 'calc-term-num'],
    premium: ['calc-premium', 'calc-premium-num'],
    rate: ['calc-rate', 'calc-rate-num'],
    rateB: ['calc-rate-b', 'calc-rate-b-num']
  };
  const [rId, nId] = map[field];
  document.getElementById(nId).value = document.getElementById(rId).value;
  updateCalculator();
}

function syncCalcFromNum(field) {
  const map = {
    age: ['calc-age', 'calc-age-num'],
    term: ['calc-term', 'calc-term-num'],
    premium: ['calc-premium', 'calc-premium-num'],
    rate: ['calc-rate', 'calc-rate-num'],
    rateB: ['calc-rate-b', 'calc-rate-b-num']
  };
  const [rId, nId] = map[field];
  document.getElementById(rId).value = document.getElementById(nId).value;
  updateCalculator();
}

function projectSeries(annualContribution, years, annualRatePct) {
  const r = Math.max(0, annualRatePct) / 100;
  const labels = [];
  const paidSeries = [];
  const valueSeries = [];

  let balance = 0;
  let paid = 0;

  for (let yr = 1; yr <= years; yr++) {
    paid += annualContribution;
    balance = (balance + annualContribution) * (1 + r);
    labels.push(`Y${yr}`);
    paidSeries.push(Math.round(paid));
    valueSeries.push(Math.round(balance));
  }
  return { labels, paidSeries, valueSeries, totalPaid: paid, finalValue: balance };
}

function updateCalculator() {
  const age = Math.max(18, Number(document.getElementById('calc-age-num')?.value) || 30);
  const term = Math.min(40, Math.max(1, Number(document.getElementById('calc-term-num')?.value) || 20));
  const freq = document.getElementById('calc-freq')?.value || 'monthly';
  const premium = Math.max(0, Number(document.getElementById('calc-premium-num')?.value) || 0);
  const rateA = Math.max(0, Number(document.getElementById('calc-rate-num')?.value) || 0);
  const rateB = Math.max(0, Number(document.getElementById('calc-rate-b-num')?.value) || 0);

  document.getElementById('calc-age-label').textContent = `${age} yrs`;
  document.getElementById('calc-term-label').textContent = `${term} yrs`;
  document.getElementById('calc-rate-label').textContent = `${rateA}%`;
  document.getElementById('calc-rate-b-label').textContent = `${rateB}%`;

  const annualContribution = freq === 'monthly' ? premium * 12 : premium;
  const planA = projectSeries(annualContribution, term, rateA);
  const compareRate = calcMode === 'plan_a_vs_b' ? rateB : 4.5;
  const planB = projectSeries(annualContribution, term, compareRate);

  const netGain = planA.finalValue - planA.totalPaid;
  document.getElementById('calc-total-paid').textContent = formatLKR(planA.totalPaid);
  document.getElementById('calc-projected').textContent = formatLKR(planA.finalValue);
  document.getElementById('calc-net-gain').textContent = formatLKR(netGain);

  const compareLabel =
    calcMode === 'plan_a_vs_b'
      ? `Plan B Projection (${rateB}%)`
      : `Basic Savings Bank (4.5%)`;
  document.getElementById('calc-compare-label').textContent = compareLabel;
  document.getElementById('calc-compare-val').textContent = formatLKR(planB.finalValue);

  const modeTitle = calcMode === 'plan_a_vs_b' ? `Plan A (${rateA}%)` : `Protection + Maturity (${rateA}%)`;
  latestQuoteSummary = [
    `LankaCover Policy Quote (Age ${age}, ${term} yrs)`,
    `Contribution: ${formatLKR(premium)} / ${freq}`,
    `Total Paid: ${formatLKR(planA.totalPaid)}`,
    `${modeTitle}: ${formatLKR(planA.finalValue)}`,
    `Net Gain: ${formatLKR(netGain)}`,
    `${compareLabel}: ${formatLKR(planB.finalValue)}`,
    `Note: Illustrative projection only.`
  ].join('\n');

  renderMaturityChart(planA, planB, modeTitle, compareLabel);
}

function renderMaturityChart(planA, planB, labelA, labelB) {
  const canvas = document.getElementById('maturity-chart');
  if (!canvas || typeof Chart === 'undefined') return;

  if (maturityChart) {
    maturityChart.destroy();
  }

  maturityChart = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: {
      labels: planA.labels,
      datasets: [
        {
          label: labelA,
          data: planA.valueSeries,
          borderColor: '#16A34A',
          backgroundColor: 'rgba(22, 163, 74, 0.12)',
          borderWidth: 2.5,
          tension: 0.25,
          fill: true,
          pointRadius: 0
        },
        {
          label: labelB,
          data: planB.valueSeries,
          borderColor: '#0F2942',
          borderDash: [5, 4],
          borderWidth: 2,
          tension: 0.25,
          fill: false,
          pointRadius: 0
        },
        {
          label: 'Total Paid',
          data: planA.paidSeries,
          borderColor: '#0D9488',
          borderWidth: 1.5,
          tension: 0.15,
          fill: false,
          pointRadius: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } }
      },
      scales: {
        x: { ticks: { font: { size: 9 }, maxTicksLimit: 7 } },
        y: {
          ticks: {
            font: { size: 9 },
            callback: (val) => (val >= 1000000 ? `${(val / 1000000).toFixed(1)}M` : `${Math.round(val / 1000)}k`)
          }
        }
      }
    }
  });
}

async function shareQuoteViaWhatsApp() {
  if (!latestQuoteSummary) updateCalculator();
  const statusEl = document.getElementById('quote-copy-status');

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(latestQuoteSummary);
      if (statusEl) statusEl.textContent = 'Quote copied! Opening WhatsApp...';
    }
  } catch (_) {
    if (statusEl) statusEl.textContent = 'Opening WhatsApp with quote...';
  }

  const url = buildWhatsAppUrl('', latestQuoteSummary);
  window.open(url, '_blank', 'noopener,noreferrer');
}

/* ---------------- PHASE 5: BACKUP, RESTORE & PWA ---------------- */

function setBackupStatus(msg, isError = false) {
  const el = document.getElementById('backup-status');
  if (!el) return;
  el.textContent = msg;
  el.className = isError
    ? 'text-xs text-rose-700 font-medium min-h-[16px]'
    : 'text-xs text-emerald-700 font-medium min-h-[16px]';
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportClientsJSON() {
  const clients = loadClients();
  const payload = JSON.stringify(
    { app: 'LankaCover', version: 1, exportedAt: new Date().toISOString(), clients },
    null,
    2
  );
  downloadFile(`lankacover-backup-${new Date().toISOString().slice(0, 10)}.json`, payload, 'application/json');
  setBackupStatus(`Exported ${clients.length} client(s) to JSON.`);
}

function csvSafeCell(val) {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function exportClientsCSV() {
  const clients = loadClients();
  const rows = [CSV_HEADERS.join(',')];
  clients.forEach((c) => {
    rows.push(CSV_HEADERS.map((key) => csvSafeCell(c[key])).join(','));
  });
  downloadFile(
    `lankacover-clients-${new Date().toISOString().slice(0, 10)}.csv`,
    rows.join('\n'),
    'text/csv;charset=utf-8;'
  );
  setBackupStatus(`Exported ${clients.length} client(s) to CSV.`);
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function normalizeImportedClients(records) {
  return records
    .filter((r) => r && (r.fullName || r.policyNumber))
    .map((r, idx) => ({
      id: String(r.id || `cli_imp_${Date.now()}_${idx}`),
      fullName: String(r.fullName || '').trim(),
      whatsapp: String(r.whatsapp || '').trim(),
      birthday: String(r.birthday || '').trim(),
      policyType: String(r.policyType || 'Life').trim(),
      policyNumber: String(r.policyNumber || '').trim(),
      premium: Number(r.premium) || 0,
      frequency: String(r.frequency || 'Monthly').trim(),
      renewalDate: String(r.renewalDate || '').trim(),
      sumAssured: Number(r.sumAssured) || 0,
      notes: String(r.notes || '').trim()
    }));
}

function handleBackupImport(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result || '');
      let imported = [];

      if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[')) {
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : parsed.clients;
        if (!Array.isArray(list)) throw new Error('Invalid JSON structure');
        imported = normalizeImportedClients(list);
      } else {
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) throw new Error('CSV is empty');
        const headers = parseCSVLine(lines[0]).map((h) => h.trim());
        imported = normalizeImportedClients(
          lines.slice(1).map((line) => {
            const vals = parseCSVLine(line);
            const obj = {};
            headers.forEach((h, i) => {
              obj[h] = vals[i] ?? '';
            });
            return obj;
          })
        );
      }

      if (imported.length === 0) throw new Error('No valid client rows found');

      const existing = loadClients();
      const byId = new Map(existing.map((c) => [c.id, c]));
      imported.forEach((c) => byId.set(c.id, c));
      const merged = Array.from(byId.values());

      if (saveClients(merged)) {
        try {
          localStorage.setItem(SEEDED_FLAG_KEY, 'seeded');
        } catch (err) {
          console.error('Seed flag update failed:', err);
        }
        renderClients();
        renderDashboard();
        setBackupStatus(`Imported ${imported.length} client(s). Total saved: ${merged.length}.`);
      }
    } catch (err) {
      console.error(err);
      setBackupStatus('Import failed. Please select a valid LankaCover JSON or CSV file.', true);
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsText(file);
}

function registerServiceWorker() {
  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW registration skipped:', err));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  seedInitialClientsIfNeeded();
  syncLanguageUI();
  syncCounts();
  renderDashboard();
  renderClients();
  setCalcMode('savings_vs_protection');
  registerServiceWorker();
  switchTab('home');
});
