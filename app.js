const navItems = document.querySelectorAll('.nav-item');
const breadcrumb = document.querySelector('#breadcrumb-current');

// ── Hydrate logged-in user name ────────────────────────────────────
fetch('/api/auth/me')
  .then((r) => r.ok ? r.json() : null)
  .then((user) => {
    if (!user) return (window.location.href = '/login');
    const firstName = user.full_name.trim().split(' ')[0];
    const initials  = user.full_name.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

    const greetingEl = document.querySelector('#greeting-name');
    const userNameEl = document.querySelector('#user-name');
    const userAvatar = document.querySelector('#user-avatar');
    const headingEl  = greetingEl?.closest('h1');

    if (greetingEl) greetingEl.textContent = firstName;
    if (userNameEl) userNameEl.textContent = user.full_name;
    if (userAvatar) userAvatar.textContent = initials;

    // update "Good morning" to match time of day
    if (headingEl) {
      headingEl.childNodes[0].textContent = `${greeting}, `;
    }
  })
  .catch(() => {});
// ──────────────────────────────────────────────────────────────────

// ── Logout ────────────────────────────────────────────────────────
document.querySelector('#logout-button')?.addEventListener('click', () => {
  fetch('/api/auth/logout', { method: 'POST' })
    .finally(() => { window.location.href = '/login'; });
});
const toast = document.querySelector('#toast');
const checkinStat = document.querySelector('#checkin-stat');
const activityList = document.querySelector('#activity-list');
const pageContent = document.querySelector('#page-content');
const overviewMarkup = pageContent.innerHTML;
let toastTimer;

async function requestApi(endpoint, options) {
  const response = await fetch(endpoint, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

function setView(viewName, sourceButton) {
  navItems.forEach((item) => item.classList.toggle('is-active', item.dataset.view === viewName));
  breadcrumb.textContent = viewName[0].toUpperCase() + viewName.slice(1);
  if (viewName === 'overview') {
    pageContent.innerHTML = overviewMarkup;
    bindOverviewInteractions();
    loadDashboard();
    return;
  }
  renderModule(viewName);
}

navItems.forEach((item) => item.addEventListener('click', () => setView(item.dataset.view, item)));

function loadDashboard() {
requestApi('/api/dashboard').then((dashboard) => {
  checkinStat.textContent = dashboard.stats.todayCheckIns;
  dashboard.activity.slice(0, 4).forEach((item, index) => {
    const activityItem = activityList.children[index];
    if (!activityItem || !item.full_name) return;
    activityItem.querySelector('.avatar').textContent = item.initials;
    activityItem.querySelector('strong').innerHTML = `${item.full_name} <span>${item.label}</span>`;
    activityItem.querySelector('small').textContent = `${new Date(item.created_at).toLocaleString()} · ${item.details}`;
  });
}).catch(() => showToast('Database is offline; showing sample dashboard data'));
}

function bindOverviewInteractions() {
  const currentModal = document.querySelector('#member-modal');
  const currentForm = document.querySelector('#member-form');
  const currentInput = document.querySelector('#member-name');
  document.querySelector('#new-member-button')?.addEventListener('click', () => {
    currentModal.hidden = false;
    currentModal.style.display = 'grid';
    currentInput.focus();
  });
  document.querySelector('#close-member-modal')?.addEventListener('click', () => { currentModal.hidden = true; currentModal.style.display = 'none'; });
  document.querySelector('#cancel-member')?.addEventListener('click', () => { currentModal.hidden = true; currentModal.style.display = 'none'; });
  currentForm?.addEventListener('submit', (event) => submitMember(event, currentForm, currentInput, currentModal));
  document.querySelector('.attendance-panel')?.addEventListener('click', (event) => {
    const bar = event.target.closest('.bar-col');
    if (bar) showToast(`${bar.querySelector('span').textContent}: ${bar.querySelector('.bar-value').textContent} check-ins`);
  });
  document.querySelector('.goal-panel .outline-button')?.addEventListener('click', () => setView('members'));
  document.querySelector('[data-view="schedule"].text-button')?.addEventListener('click', () => setView('schedule'));
}

function submitMember(event, form, input, modal) {
  event.preventDefault();
  const fullName = input.value.trim();
  if (!fullName) return;
  requestApi('/api/members', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName }) })
    .then((member) => {
      const item = document.createElement('div');
      item.className = 'activity-item';
      item.innerHTML = '<div class="avatar avatar-mint"></div><div><strong></strong><small>Just now · New membership</small></div>';
      item.querySelector('.avatar').textContent = member.initials;
      item.querySelector('strong').append(document.createTextNode(`${member.fullName} `));
      const label = document.createElement('span');
      label.textContent = member.label;
      item.querySelector('strong').append(label);
      document.querySelector('#activity-list')?.prepend(item);
      form.reset();
      modal.hidden = true;
      modal.style.display = 'none';
      showToast(`${member.fullName} was added as a new member`);
    }).catch((error) => showToast(error.message));
}

function renderModule(viewName) {
  const modules = { members: renderMembers, schedule: renderSchedule, billing: renderBilling, reports: renderReports, settings: renderSettings, announcements: renderAnnouncements };
  pageContent.innerHTML = modules[viewName] ? modules[viewName]() : renderOverview();
  if (viewName === 'members') loadMembers();
  if (viewName === 'schedule') loadClasses();
  if (viewName === 'billing') loadBilling();
  if (viewName === 'reports') loadReports();
  if (viewName === 'announcements') loadAnnouncements();
  pageContent.querySelectorAll('[data-action="module-toast"]').forEach((button) => button.addEventListener('click', () => showToast(button.dataset.message || 'Action completed')));
  pageContent.querySelector('[data-action="open-member"]')?.addEventListener('click', () => openModuleMemberForm());
  pageContent.querySelector('[data-action="open-class"]')?.addEventListener('click', () => openModuleClassForm());
  pageContent.querySelector('[data-action="open-invoice"]')?.addEventListener('click', () => openInvoiceForm());
  pageContent.querySelector('#module-member-form')?.addEventListener('submit', (event) => submitModuleMember(event));
  pageContent.querySelector('#module-class-form')?.addEventListener('submit', (event) => submitModuleClass(event));
  pageContent.querySelector('#invoice-form')?.addEventListener('submit', (event) => submitInvoice(event));
  pageContent.querySelector('#report-range')?.addEventListener('change', () => loadReports());
  pageContent.querySelector('[data-action="export-report"]')?.addEventListener('click', () => exportReport());
}

function renderOverview() { return overviewMarkup; }
function renderMembers() {
  return `<section class="module-page"><div class="module-heading"><div><p class="eyebrow">Directory</p><h1>Members</h1><p>Manage active memberships and check-ins.</p></div><button class="new-button" data-action="open-member"><span>＋</span> New member</button></div><div class="module-toolbar"><input id="member-search" type="search" placeholder="Search members" /><button class="select-button" data-action="module-toast" data-message="Member filters are ready">All members <span>⌄</span></button></div><div class="module-table-wrap"><table class="module-table"><thead><tr><th>Member</th><th>Plan</th><th>Status</th><th>Joined</th><th>Action</th></tr></thead><tbody id="members-table"><tr><td colspan="5">Loading members...</td></tr></tbody></table></div><form class="inline-form" id="module-member-form" hidden><strong>Add member</strong><input name="fullName" required placeholder="Full name" /><input name="email" type="email" placeholder="Email (optional)" /><button class="new-button" type="submit">Save member</button></form></section>`;
}
function renderSchedule() { return `<section class="module-page"><div class="module-heading"><div><p class="eyebrow">Class management</p><h1>Schedule</h1><p>Plan classes, capacity, and studio usage.</p></div><button class="new-button" data-action="open-class">＋ Add class</button></div><form class="inline-form" id="module-class-form" hidden><strong>New class</strong><input name="className" required placeholder="Class name" /><input name="category" required placeholder="Category" /><input name="studio" required placeholder="Studio" /><input name="startsAt" required type="datetime-local" /><input name="capacity" required type="number" min="1" value="20" /><button class="new-button" type="submit">Save class</button></form><div class="schedule-module-grid"><div class="module-card"><h2>Upcoming classes</h2><div id="classes-list"><p>Loading classes...</p></div></div><div class="module-card focus-card"><span class="stat-icon mint">◷</span><h2>Studio utilization</h2><strong id="utilization-value">--</strong><p>Calculated from scheduled classes</p><button class="outline-button" data-action="module-toast" data-message="Calendar export prepared">Export calendar <span>→</span></button></div></div></section>`; }
function renderBilling() { return `<section class="module-page"><div class="module-heading"><div><p class="eyebrow">Finance</p><h1>Billing</h1><p>Track membership revenue and payment status.</p></div><button class="new-button" data-action="open-invoice">＋ Create invoice</button></div><form class="inline-form" id="invoice-form" hidden><strong>New invoice</strong><select name="memberId" id="invoice-member" required><option value="">Select member</option></select><input name="amount" required type="number" min="1" step="0.01" placeholder="Amount" /><input name="dueDate" required type="date" /><button class="new-button" type="submit">Create invoice</button></form><div class="billing-cards"><div class="module-card"><span>Collected this month</span><strong id="collected-total">Loading...</strong><small class="positive">From paid invoices</small></div><div class="module-card"><span>Outstanding</span><strong id="outstanding-total">Loading...</strong><small>Invoices needing attention</small></div><div class="module-card"><span>Invoice count</span><strong id="invoice-count">--</strong><small>Current records</small></div></div><div class="module-card"><div class="section-title"><h2>Recent invoices</h2></div><div id="invoice-list"><p>Loading invoices...</p></div></div></section>`; }
function renderReports() { return `<section class="module-page"><div class="module-heading"><div><p class="eyebrow">Insights</p><h1>Reports</h1><p>Turn gym activity into decisions for your team.</p></div><div class="module-toolbar"><select id="report-range"><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select><button class="new-button" data-action="export-report">↓ Download report</button></div></div><div class="report-grid"><div class="module-card report-highlight"><span>Check-ins</span><strong id="report-attendance">--</strong><p>Recorded in selected period</p><div class="trend-line"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div></div><div class="module-card"><span>Active members</span><strong id="report-members">--</strong><p>Current active memberships</p><div class="meter"><i style="width:78%"></i></div></div><div class="module-card"><span>Top class</span><strong id="report-top-class">--</strong><p>Highest scheduled capacity</p><div class="meter"><i style="width:91%"></i></div></div></div></section>`; }
function renderSettings() { return `<section class="module-page"><div class="module-heading"><div><p class="eyebrow">Workspace</p><h1>Settings</h1><p>Configure how Pulse works for your gym.</p></div><button class="new-button" data-action="module-toast" data-message="Settings saved">Save changes</button></div><div class="settings-layout"><div class="module-card settings-nav"><button class="setting-tab active">General</button><button class="setting-tab" data-action="module-toast" data-message="Notifications settings opened">Notifications</button><button class="setting-tab" data-action="module-toast" data-message="Team settings opened">Team access</button></div><form class="module-card settings-form" onsubmit="return false"><label>Gym name<input value="Pulse Fitness Club" /></label><label>Timezone<select><option>America/New_York (GMT-4)</option><option>UTC</option></select></label><label>Check-in location<input value="Main entrance" /></label><label class="toggle-label"><span>Allow online bookings</span><input type="checkbox" checked /><i></i></label></form></div></section>`; }

function loadMembers() {
  requestApi('/api/members').then((members) => {
    const table = document.querySelector('#members-table');
    table.innerHTML = members.map((member) => `<tr><td><strong>${member.full_name}</strong><small>${member.email || 'No email added'}</small></td><td>${member.membership_plan}</td><td><span class="status-pill ${member.status}">${member.status}</span></td><td>${new Date(member.joined_at).toLocaleDateString()}</td><td><button class="row-action check-in-btn" data-member-id="${member.id}" data-member-name="${member.full_name}">Check in</button></td></tr>`).join('') || '<tr><td colspan="5">No members found.</td></tr>';
    
    // Wire up check-in buttons
    table.querySelectorAll('.check-in-btn').forEach((button) => {
      button.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const memberId = btn.dataset.memberId;
        const memberName = btn.dataset.memberName;
        btn.disabled = true;
        btn.textContent = 'Checking in...';
        
        try {
          await requestApi('/api/check-ins', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ memberId, location: 'Main entrance' })
          });
          showToast(`${memberName} checked in successfully`);
          btn.textContent = '✓ Checked in';
          setTimeout(() => {
            btn.disabled = false;
            btn.textContent = 'Check in';
          }, 2000);
          loadDashboard(); // Refresh stats
        } catch (error) {
          showToast('Check-in failed: ' + error.message);
          btn.disabled = false;
          btn.textContent = 'Check in';
        }
      });
    });
    
    document.querySelector('#member-search')?.addEventListener('input', (event) => table.querySelectorAll('tr').forEach((row) => row.hidden = !row.textContent.toLowerCase().includes(event.target.value.toLowerCase())));
  }).catch(() => showToast('Connect MySQL to load members'));
}
function loadClasses() { requestApi('/api/classes').then((classes) => { document.querySelector('#classes-list').innerHTML = classes.map((item) => `<div class="class-row"><time>${new Date(item.starts_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time><div><strong>${item.class_name}</strong><small>${item.category} · ${item.studio}</small></div><b>${item.capacity} spots</b></div>`).join('') || '<p>No classes scheduled.</p>'; document.querySelector('#utilization-value').textContent = classes.length ? `${Math.min(100, classes.length * 8)}%` : '0%'; }).catch(() => showToast('Connect MySQL to load classes')); }
function loadBilling() { Promise.all([requestApi('/api/invoices'), requestApi('/api/members')]).then(([invoices, members]) => { const totalPaid = invoices.filter((item) => item.status === 'paid').reduce((sum, item) => sum + Number(item.amount), 0); const outstanding = invoices.filter((item) => item.status !== 'paid').reduce((sum, item) => sum + Number(item.amount), 0); document.querySelector('#collected-total').textContent = `$${totalPaid.toLocaleString()}`; document.querySelector('#outstanding-total').textContent = `$${outstanding.toLocaleString()}`; document.querySelector('#invoice-count').textContent = invoices.length; document.querySelector('#invoice-member').innerHTML += members.map((member) => `<option value="${member.id}">${member.full_name}</option>`).join(''); document.querySelector('#invoice-list').innerHTML = invoices.map((invoice) => `<div class="invoice-row"><span>${invoice.full_name}</span><b>${invoice.description}</b><strong class="${invoice.status === 'paid' ? 'paid' : 'due'}">${invoice.status} · $${invoice.amount}</strong>${invoice.status !== 'paid' ? `<button class="row-action" data-invoice-id="${invoice.id}">Mark paid</button>` : ''}</div>`).join('') || '<p>No invoices yet.</p>'; document.querySelectorAll('[data-invoice-id]').forEach((button) => button.addEventListener('click', () => updateInvoice(button.dataset.invoiceId))); }).catch(() => showToast('Connect MySQL to load billing')); }
function loadReports() { const days = document.querySelector('#report-range')?.value || 30; requestApi(`/api/reports?days=${days}`).then((report) => { document.querySelector('#report-attendance').textContent = report.attendanceDays; document.querySelector('#report-members').textContent = report.activeMembers; document.querySelector('#report-top-class').textContent = report.topClass?.class_name || 'No data'; }).catch(() => showToast('Connect MySQL to load reports')); }
function openModuleClassForm() { const form = document.querySelector('#module-class-form'); form.hidden = !form.hidden; if (!form.hidden) form.querySelector('input').focus(); }
function submitModuleClass(event) { event.preventDefault(); const data = new FormData(event.currentTarget); requestApi('/api/classes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(data)) }).then(() => { showToast('Class added successfully'); setView('schedule'); }).catch((error) => showToast(error.message)); }
function openInvoiceForm() { const form = document.querySelector('#invoice-form'); form.hidden = !form.hidden; if (!form.hidden) form.querySelector('select').focus(); }
function submitInvoice(event) { event.preventDefault(); const data = new FormData(event.currentTarget); requestApi('/api/invoices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(data)) }).then(() => { showToast('Invoice created successfully'); setView('billing'); }).catch((error) => showToast(error.message)); }
function exportReport() { requestApi('/api/reports').then((report) => { const content = `Pulse Gym Report\nCheck-ins: ${report.attendanceDays}\nActive members: ${report.activeMembers}\nTop class: ${report.topClass?.class_name || 'No data'}`; const link = document.createElement('a'); link.href = `data:text/plain;charset=utf-8,${encodeURIComponent(content)}`; link.download = 'pulse-gym-report.txt'; link.click(); showToast('Report downloaded'); }).catch((error) => showToast(error.message)); }
function updateInvoice(id) { requestApi(`/api/invoices/${id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'paid' }) }).then(() => { showToast('Invoice marked paid'); loadBilling(); }).catch((error) => showToast(error.message)); }
function openModuleMemberForm() { const form = document.querySelector('#module-member-form'); form.hidden = !form.hidden; form.querySelector('input').focus(); }
function submitModuleMember(event) { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); requestApi('/api/members', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullName: data.get('fullName'), email: data.get('email') }) }).then(() => { showToast('Member added successfully'); setView('members'); }).catch((error) => showToast(error.message)); }

bindOverviewInteractions();
loadDashboard();

document.querySelector('.attendance-panel')?.addEventListener('click', (event) => {
  const bar = event.target.closest('.bar-col');
  if (!bar) return;
  const day = bar.querySelector('span').textContent;
  const count = bar.querySelector('.bar-value').textContent;
  showToast(`${day}: ${count} check-ins`);
});

document.querySelector('.goal-panel .outline-button')?.addEventListener('click', () => setView('members'));
document.querySelectorAll('.row-menu, .more-button, .icon-button, .date-button, .select-button, .activity-link').forEach((button) => {
  button.addEventListener('click', () => showToast('This control is ready for your next workflow'));
});

// ── Announcements module ───────────────────────────────────────────
function renderAnnouncements() {
  return `
  <section class="module-page">
    <div class="module-heading">
      <div>
        <p class="eyebrow">Communication</p>
        <h1>Announcements</h1>
        <p>Post updates, class news, and promotions to all members.</p>
      </div>
      <button class="new-button" id="open-ann-form">＋ New post</button>
    </div>

    <!-- compose form -->
    <form class="ann-compose" id="ann-form" hidden>
      <div class="ann-compose-header">
        <strong>New announcement</strong>
        <button type="button" class="ann-close-btn" id="close-ann-form">✕</button>
      </div>
      <div class="ann-compose-body">
        <div class="ann-field-row">
          <label>Type
            <select name="type" id="ann-type">
              <option value="announcement">📢 Announcement</option>
              <option value="class">🏋️ Class update</option>
              <option value="promotion">🎉 Promotion</option>
              <option value="reminder">⏰ Reminder</option>
            </select>
          </label>
          <label class="ann-pin-label">
            <input type="checkbox" name="pinned" id="ann-pinned" />
            <span>Pin to top</span>
          </label>
        </div>
        <label>Title
          <input type="text" name="title" id="ann-title" placeholder="e.g. New HIIT class added!" required maxlength="160" />
        </label>
        <label>Message
          <textarea name="body" id="ann-body" placeholder="Write your message to members…" required rows="4" maxlength="1000"></textarea>
        </label>
        <p class="ann-char-count" id="ann-char-count">0 / 1000</p>
      </div>
      <div class="ann-compose-footer">
        <p class="form-error" id="ann-error"></p>
        <button type="submit" class="new-button" id="ann-submit">Publish post</button>
      </div>
    </form>

    <!-- posts feed -->
    <div id="ann-feed">
      <p style="color:#9da7a2;font-size:11px;padding:20px 0">Loading posts…</p>
    </div>
  </section>`;
}

function loadAnnouncements() {
  // wire compose form toggle
  document.getElementById('open-ann-form').addEventListener('click', () => {
    const form = document.getElementById('ann-form');
    form.hidden = !form.hidden;
    if (!form.hidden) document.getElementById('ann-title').focus();
  });
  document.getElementById('close-ann-form').addEventListener('click', () => {
    document.getElementById('ann-form').hidden = true;
  });

  // char counter
  document.getElementById('ann-body').addEventListener('input', (e) => {
    document.getElementById('ann-char-count').textContent = `${e.target.value.length} / 1000`;
  });

  // submit
  document.getElementById('ann-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl  = document.getElementById('ann-error');
    const submit = document.getElementById('ann-submit');
    errEl.textContent = '';
    submit.disabled = true;
    submit.textContent = 'Publishing…';
    try {
      await requestApi('/api/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type:   document.getElementById('ann-type').value,
          title:  document.getElementById('ann-title').value,
          body:   document.getElementById('ann-body').value,
          pinned: document.getElementById('ann-pinned').checked,
        }),
      });
      document.getElementById('ann-form').reset();
      document.getElementById('ann-form').hidden = true;
      document.getElementById('ann-char-count').textContent = '0 / 1000';
      showToast('Post published to all members');
      fetchAndRenderFeed();
    } catch (err) {
      errEl.textContent = err.message;
    } finally {
      submit.disabled = false;
      submit.textContent = 'Publish post';
    }
  });

  fetchAndRenderFeed();
}

async function fetchAndRenderFeed() {
  const feed = document.getElementById('ann-feed');
  if (!feed) return;
  try {
    const posts = await requestApi('/api/announcements');
    if (!posts.length) {
      feed.innerHTML = '<p class="ann-empty">No posts yet. Publish your first announcement above.</p>';
      return;
    }
    feed.innerHTML = posts.map((post) => annAdminCard(post)).join('');

    // wire delete + pin buttons
    feed.querySelectorAll('[data-action="delete-ann"]').forEach((btn) => {
      btn.addEventListener('click', () => deleteAnnouncement(btn.dataset.id));
    });
    feed.querySelectorAll('[data-action="pin-ann"]').forEach((btn) => {
      btn.addEventListener('click', () => togglePin(btn.dataset.id, btn.dataset.pinned === '1'));
    });
    feed.querySelectorAll('[data-action="view-comments"]').forEach((btn) => {
      btn.addEventListener('click', () => viewComments(btn.dataset.id, btn));
    });
  } catch (err) {
    feed.innerHTML = `<p class="ann-empty">${err.message}</p>`;
  }
}

function annTypeLabel(type) {
  return { announcement: '📢 Announcement', class: '🏋️ Class update', promotion: '🎉 Promotion', reminder: '⏰ Reminder' }[type] || type;
}

function annAdminCard(post) {
  const ago = timeAgoAdmin(post.created_at);
  return `
  <div class="ann-card ${post.pinned ? 'ann-pinned' : ''}" data-ann-id="${post.id}">
    <div class="ann-card-head">
      <span class="ann-type-chip ann-type-${post.type}">${annTypeLabel(post.type)}</span>
      ${post.pinned ? '<span class="ann-pin-badge">📌 Pinned</span>' : ''}
      <span class="ann-meta">${post.author} · ${ago}</span>
    </div>
    <h3 class="ann-card-title">${escHtml(post.title)}</h3>
    <p class="ann-card-body">${escHtml(post.body)}</p>
    <div class="ann-card-stats">
      <span>👁 ${post.read_count} read</span>
      <span>♥ ${post.like_count} likes</span>
      <span>💬 ${post.comment_count} comments</span>
    </div>
    <div class="ann-card-actions">
      <button class="ann-action-btn" data-action="view-comments" data-id="${post.id}">View comments</button>
      <button class="ann-action-btn" data-action="pin-ann" data-id="${post.id}" data-pinned="${post.pinned}">
        ${post.pinned ? 'Unpin' : 'Pin'}
      </button>
      <button class="ann-action-btn danger" data-action="delete-ann" data-id="${post.id}">Delete</button>
    </div>
    <div class="ann-comments-panel" id="comments-panel-${post.id}" hidden></div>
  </div>`;
}

async function deleteAnnouncement(id) {
  if (!confirm('Delete this post? Members will no longer see it.')) return;
  try {
    await requestApi(`/api/announcements/${id}`, { method: 'DELETE' });
    showToast('Post deleted');
    fetchAndRenderFeed();
  } catch (err) { showToast(err.message); }
}

async function togglePin(id, currentlyPinned) {
  try {
    await requestApi(`/api/announcements/${id}/pin`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: !currentlyPinned }),
    });
    showToast(currentlyPinned ? 'Post unpinned' : 'Post pinned to top');
    fetchAndRenderFeed();
  } catch (err) { showToast(err.message); }
}

async function viewComments(id, btn) {
  const panel = document.getElementById(`comments-panel-${id}`);
  if (!panel.hidden) { panel.hidden = true; return; }
  panel.hidden = false;
  panel.innerHTML = '<p class="ann-loading">Loading comments…</p>';
  try {
    const comments = await requestApi(`/api/announcements/${id}/comments`);
    if (!comments.length) {
      panel.innerHTML = '<p class="ann-no-comments">No comments yet.</p>';
      return;
    }
    panel.innerHTML = comments.map((c) => `
      <div class="ann-comment">
        <div class="ann-comment-avatar">${c.member_name.split(' ').map((p) => p[0]).slice(0,2).join('').toUpperCase()}</div>
        <div class="ann-comment-body">
          <strong>${escHtml(c.member_name)}</strong>
          <p>${escHtml(c.body)}</p>
          <small>${timeAgoAdmin(c.created_at)}</small>
        </div>
      </div>`).join('');
  } catch (err) {
    panel.innerHTML = `<p class="ann-no-comments">${err.message}</p>`;
  }
}

function timeAgoAdmin(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

function escHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}


// ── Mobile Menu Toggle ────────────────────────────────────────────
const mobileMenuToggle = document.getElementById('mobile-menu-toggle');
const sidebar = document.querySelector('.sidebar');
const mainContent = document.querySelector('.main-content');

if (mobileMenuToggle && sidebar) {
  mobileMenuToggle.addEventListener('click', function(e) {
    e.stopPropagation();
    sidebar.classList.toggle('mobile-open');
  });

  // Close sidebar when clicking outside
  if (mainContent) {
    mainContent.addEventListener('click', function() {
      if (sidebar.classList.contains('mobile-open')) {
        sidebar.classList.remove('mobile-open');
      }
    });
  }

  // Close sidebar when clicking a nav item
  document.querySelectorAll('.nav-item').forEach(function(item) {
    item.addEventListener('click', function() {
      if (window.innerWidth <= 760) {
        sidebar.classList.remove('mobile-open');
      }
    });
  });
}
