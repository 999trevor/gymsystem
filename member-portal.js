// ── Helpers ────────────────────────────────────────────────────────
async function api(endpoint, options) {
  const response = await fetch(endpoint, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function initials(fullName) {
  return fullName.trim().split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

function fmtDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function fmtTime(dateStr) {
  return new Date(dateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function fmtDateTime(dateStr) {
  return new Date(dateStr).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days  = Math.floor(diff / 86400000);
  if (mins < 2)   return 'Just now';
  if (mins < 60)  return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

let toastTimer;
function showToast(message, type = '') {
  const toast = document.querySelector('#portal-toast');
  toast.textContent = message;
  toast.className = `portal-toast show${type ? ' ' + type : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}

// ── Handle Stripe redirect ─────────────────────────────────────────
(function handleStripeRedirect() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('booking_success') === 'true') {
    showToast('Class booked successfully! Payment confirmed.', 'success');
    // Clean URL
    window.history.replaceState({}, document.title, window.location.pathname);
  } else if (params.get('booking_cancelled') === 'true') {
    showToast('Booking cancelled. No payment was made.', '');
    window.history.replaceState({}, document.title, window.location.pathname);
  }
})();

// ── Navigation ─────────────────────────────────────────────────────
const views   = { home: 'view-home', classes: 'view-classes', history: 'view-history', feed: 'view-feed', billing: 'view-billing', membership: 'view-membership' };
const labels  = { home: 'Home', classes: 'Classes', history: 'My Check-ins', feed: 'Feed', billing: 'Billing', membership: 'Membership' };
let currentView = 'home';

function setView(viewName) {
  console.log('🔍 setView called with:', viewName);
  if (!views[viewName]) {
    console.error('❌ View not found:', viewName);
    return;
  }
  currentView = viewName;

  // toggle nav active state
  document.querySelectorAll('.pnav-item').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.view === viewName);
  });

  // show / hide view panels
  Object.values(views).forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.hidden = (id !== views[viewName]);
      if (id === views[viewName]) {
        console.log('✅ Showing view:', id);
      }
    }
  });

  document.getElementById('view-label').textContent = labels[viewName];

  // lazy-load data for the view
  if (viewName === 'classes')    loadClasses();
  if (viewName === 'history')    loadFullHistory();
  if (viewName === 'billing')    loadBilling();
  if (viewName === 'membership') loadMembership();
  if (viewName === 'feed')       loadFeed();
}

// wire nav buttons
document.querySelectorAll('.pnav-item').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

// wire "Browse all →" / "View all →" link buttons
document.querySelectorAll('.plink-btn[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

// ── Logout ─────────────────────────────────────────────────────────
document.getElementById('logout-btn').addEventListener('click', () => {
  api('/api/member/logout', { method: 'POST' })
    .finally(() => { window.location.href = '/member-login'; });
});

// ── Home dashboard ─────────────────────────────────────────────────
async function loadDashboard() {
  try {
    const data = await api('/api/member/dashboard');
    const { member, stats, weekActivity, upcomingBookings, recentCheckIns } = data;

    // sidebar profile
    const userInitials = initials(member.full_name);
    document.getElementById('member-avatar').textContent   = userInitials;
    document.getElementById('member-name').textContent     = member.full_name;
    document.getElementById('member-plan').textContent     = member.membership_plan;

    // status badge
    const badge = document.getElementById('member-status-badge');
    badge.textContent = member.status;
    badge.className   = `portal-status ${member.status}`;

    // hero
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    const firstName = member.full_name.trim().split(' ')[0];
    document.getElementById('home-date').textContent =
      new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    document.getElementById('home-greeting-name').textContent = firstName;
    const headingEl = document.getElementById('home-heading');
    if (headingEl) headingEl.firstChild.textContent = `${greeting}, `;

    // hero stats
    document.getElementById('hero-checkins').textContent  = stats.totalCheckIns;
    document.getElementById('hero-upcoming').textContent  = upcomingBookings.length;

    // stat cards
    document.getElementById('stat-checkins').textContent  = stats.totalCheckIns;
    document.getElementById('stat-last-visit').textContent =
      stats.lastVisit ? timeAgo(stats.lastVisit) : 'None yet';
    document.getElementById('stat-upcoming').textContent  = upcomingBookings.length;
    document.getElementById('stat-plan').textContent      = member.membership_plan.replace(' plan','').replace(' Plan','');
    document.getElementById('stat-member-status').textContent =
      member.status.charAt(0).toUpperCase() + member.status.slice(1);

    // week chart
    renderWeekChart(weekActivity);

    // upcoming bookings preview
    renderClassList(
      document.getElementById('upcoming-list'),
      upcomingBookings.slice(0, 4),
      { showCancel: true }
    );

    // recent check-ins
    renderCheckInList(document.getElementById('recent-checkins'), recentCheckIns);

  } catch (error) {
    showToast(error.message, 'error');
  }
}

// ── Week chart ─────────────────────────────────────────────────────
function renderWeekChart(weekActivity) {
  const container = document.getElementById('week-chart');
  if (!container) return;

  // build a map of date → count
  const map = {};
  weekActivity.forEach((row) => { map[row.day?.slice(0, 10)] = Number(row.count); });

  const maxCount = Math.max(1, ...Object.values(map));
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // generate last 7 days
  const cols = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key   = d.toISOString().slice(0, 10);
    const count = map[key] || 0;
    const pct   = Math.round((count / maxCount) * 100);
    const label = days[d.getDay()];
    return { key, count, pct, label };
  });

  container.innerHTML = cols.map(({ count, pct, label }) => `
    <div class="week-col">
      <span class="week-count">${count > 0 ? count : ''}</span>
      <div class="week-bar-wrap">
        <div class="week-bar ${count > 0 ? 'has-checkin' : ''}" style="height:${Math.max(4, pct)}%"></div>
      </div>
      <span class="week-label">${label}</span>
    </div>
  `).join('');
}

// ── Render class list rows ─────────────────────────────────────────
function renderClassList(container, classes, { showCancel = false, showBook = false } = {}) {
  if (!container) return;
  if (!classes.length) {
    container.innerHTML = '<p class="empty-state">No classes to show.</p>';
    return;
  }

  container.innerHTML = classes.map((cls) => {
    const isFull   = showBook && Number(cls.booked_count) >= Number(cls.capacity);
    const isBooked = Number(cls.is_booked) === 1;
    const spotsLeft = Number(cls.capacity) - Number(cls.booked_count || 0);

    let actionBtn = '';
    if (showCancel) {
      actionBtn = `<button class="cancel-booking-btn" data-booking-id="${cls.booking_id}">Cancel</button>`;
    } else if (showBook) {
      if (isBooked) {
        actionBtn = `<button class="book-btn booked" disabled>Booked ✓</button>`;
      } else if (isFull) {
        actionBtn = `<button class="book-btn full" disabled>Full</button>`;
      } else {
        actionBtn = `<button class="book-btn" data-class-id="${cls.id || cls.class_id}">Book</button>`;
      }
    }

    return `
      <div class="class-row">
        <div class="class-time">
          ${fmtDate(cls.starts_at)}<br>
          <span style="font-size:10px">${fmtTime(cls.starts_at)}</span>
        </div>
        <div class="class-info">
          <strong>${cls.class_name}</strong>
          <small>${cls.category} · ${cls.studio}</small>
        </div>
        ${showBook ? `<span class="class-capacity ${isFull ? 'full' : ''}">${spotsLeft} left</span>` : ''}
        ${actionBtn}
      </div>
    `;
  }).join('');

  // wire book buttons
  container.querySelectorAll('.book-btn[data-class-id]').forEach((btn) => {
    btn.addEventListener('click', () => bookClass(btn.dataset.classId, btn));
  });

  // wire cancel buttons
  container.querySelectorAll('.cancel-booking-btn[data-booking-id]').forEach((btn) => {
    btn.addEventListener('click', () => cancelBooking(btn.dataset.bookingId, btn));
  });
}

// ── Render check-in list rows ──────────────────────────────────────
function renderCheckInList(container, checkIns) {
  if (!container) return;
  if (!checkIns.length) {
    container.innerHTML = '<p class="empty-state">No check-ins recorded yet.</p>';
    return;
  }

  container.innerHTML = checkIns.map((ci) => `
    <div class="checkin-row">
      <span class="checkin-icon">✓</span>
      <div class="checkin-info">
        <strong>${ci.location}</strong>
        <small>${fmtDateTime(ci.checked_in_at)}</small>
      </div>
      <span class="checkin-time">${timeAgo(ci.checked_in_at)}</span>
    </div>
  `).join('');
}

// ── Classes view ───────────────────────────────────────────────────
let classesViewMode = 'cards'; // 'cards' or 'table'

async function loadClasses() {
  const cardContainer = document.getElementById('all-classes-list');
  const tableContainer = document.getElementById('all-classes-table');
  
  // Show loading in active view
  if (classesViewMode === 'cards') {
    cardContainer.innerHTML = '<p class="empty-state">Loading…</p>';
  } else {
    tableContainer.innerHTML = '<p class="empty-state">Loading…</p>';
  }
  
  try {
    const classes = await api('/api/member/classes');
    if (!classes.length) {
      const emptyMsg = '<p class="empty-state">No upcoming classes scheduled.</p>';
      cardContainer.innerHTML = emptyMsg;
      tableContainer.innerHTML = emptyMsg;
      return;
    }
    
    // Render card view
    renderClassCards(classes, cardContainer);
    
    // Render table view
    renderClassTable(classes, tableContainer);
    
  } catch (error) {
    const errorMsg = `<p class="empty-state">${error.message}</p>`;
    cardContainer.innerHTML = errorMsg;
    tableContainer.innerHTML = errorMsg;
  }
}

function renderClassCards(classes, container) {
  container.innerHTML = classes.map((cls) => {
    const isFull   = Number(cls.booked_count) >= Number(cls.capacity);
    const isBooked = Number(cls.is_booked) === 1;
    const spotsLeft = Number(cls.capacity) - Number(cls.booked_count || 0);
    const fillPct   = Math.round((Number(cls.booked_count || 0) / Number(cls.capacity)) * 100);
    const chipClass = categoryChip(cls.category);

    let actionBtn = '';
    if (isBooked) {
      actionBtn = `<button class="book-btn booked" disabled>Booked ✓</button>`;
    } else if (isFull) {
      actionBtn = `<button class="book-btn full" disabled>Full</button>`;
    } else {
      actionBtn = `<button class="book-btn" data-class-id="${cls.id}">Book spot</button>`;
    }

    return `
      <div class="class-card">
        <div class="class-card-top">
          <span class="class-cat-chip ${chipClass}">${cls.category}</span>
          <div class="class-card-title">${cls.class_name}</div>
          <div class="class-card-meta">
            <span>${cls.studio}</span>
            <span>${spotsLeft} spot${spotsLeft !== 1 ? 's' : ''} left</span>
            ${cls.price ? `<span style="font-weight: 600; color: #00d084;">$${Number(cls.price).toFixed(2)}</span>` : ''}
          </div>
        </div>
        <div class="class-card-bottom">
          <div class="class-card-time">
            <strong>${fmtTime(cls.starts_at)}</strong>
            ${fmtDate(cls.starts_at)}
          </div>
          <div class="capacity-bar">
            <div class="capacity-fill ${fillPct >= 100 ? 'full' : fillPct >= 80 ? 'near-full' : ''}"
                 style="width:${fillPct}%"></div>
          </div>
          ${actionBtn}
        </div>
      </div>
    `;
  }).join('');

  // wire book buttons
  container.querySelectorAll('.book-btn[data-class-id]').forEach((btn) => {
    btn.addEventListener('click', () => bookClass(btn.dataset.classId, btn));
  });
}

function renderClassTable(classes, container) {
  const tableHTML = `
    <table class="classes-table">
      <thead>
        <tr>
          <th>Class Name</th>
          <th>Category</th>
          <th>Studio</th>
          <th>Date & Time</th>
          <th>Price</th>
          <th>Availability</th>
          <th>Action</th>
        </tr>
      </thead>
      <tbody>
        ${classes.map((cls) => {
          const isFull   = Number(cls.booked_count) >= Number(cls.capacity);
          const isBooked = Number(cls.is_booked) === 1;
          const spotsLeft = Number(cls.capacity) - Number(cls.booked_count || 0);
          const fillPct   = Math.round((Number(cls.booked_count || 0) / Number(cls.capacity)) * 100);
          const chipClass = categoryChip(cls.category);

          let actionBtn = '';
          if (isBooked) {
            actionBtn = `<button class="book-btn booked" disabled>Booked ✓</button>`;
          } else if (isFull) {
            actionBtn = `<button class="book-btn full" disabled>Full</button>`;
          } else {
            actionBtn = `<button class="book-btn" data-class-id="${cls.id}">Book</button>`;
          }

          return `
            <tr>
              <td><div class="table-class-name">${cls.class_name}</div></td>
              <td><span class="table-category ${chipClass}">${cls.category}</span></td>
              <td>${cls.studio}</td>
              <td>
                <div class="table-datetime">
                  <div class="table-time">${fmtTime(cls.starts_at)}</div>
                  <div class="table-date">${fmtDate(cls.starts_at)}</div>
                </div>
              </td>
              <td><div class="table-price">$${Number(cls.price || 0).toFixed(2)}</div></td>
              <td>
                <div class="table-capacity">
                  <div class="table-capacity-bar">
                    <div class="table-capacity-fill ${fillPct >= 100 ? 'full' : fillPct >= 80 ? 'near-full' : ''}"
                         style="width:${fillPct}%"></div>
                  </div>
                  <span class="table-spots-text">${spotsLeft}/${cls.capacity}</span>
                </div>
              </td>
              <td>${actionBtn}</td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
  
  container.innerHTML = tableHTML;
  
  // wire book buttons
  container.querySelectorAll('.book-btn[data-class-id]').forEach((btn) => {
    btn.addEventListener('click', () => bookClass(btn.dataset.classId, btn));
  });
}

// Setup view toggle buttons
document.getElementById('view-cards-btn')?.addEventListener('click', () => {
  classesViewMode = 'cards';
  document.getElementById('all-classes-list').hidden = false;
  document.getElementById('all-classes-table').hidden = true;
  document.getElementById('view-cards-btn').classList.add('active');
  document.getElementById('view-table-btn').classList.remove('active');
});

document.getElementById('view-table-btn')?.addEventListener('click', () => {
  classesViewMode = 'table';
  document.getElementById('all-classes-list').hidden = true;
  document.getElementById('all-classes-table').hidden = false;
  document.getElementById('view-cards-btn').classList.remove('active');
  document.getElementById('view-table-btn').classList.add('active');
});

function categoryChip(category) {
  const map = {
    yoga: 'chip-yoga', hiit: 'chip-hiit', strength: 'chip-strength',
    boxing: 'chip-boxing', cardio: 'chip-cardio',
  };
  return map[(category || '').toLowerCase()] || 'chip-default';
}

// ── Book a class ───────────────────────────────────────────────────
async function bookClass(classId, btn) {
  btn.disabled = true;
  const originalText = btn.textContent;
  btn.textContent = 'Processing…';
  try {
    const result = await api('/api/member/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ classId: Number(classId) }),
    });
    
    // Redirect to Stripe checkout
    if (result.checkoutUrl) {
      window.location.href = result.checkoutUrl;
    } else {
      throw new Error('Payment checkout URL not received. Please contact support.');
    }
  } catch (error) {
    console.error('Booking error:', error);
    showToast(error.message || 'Failed to process booking');
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

// ── Cancel a booking ───────────────────────────────────────────────
async function cancelBooking(bookingId, btn) {
  btn.disabled = true;
  btn.textContent = 'Cancelling…';
  try {
    await api(`/api/member/bookings/${bookingId}/cancel`, { method: 'PATCH' });
    showToast('Booking cancelled', 'success');
    // remove the row
    btn.closest('.class-row')?.remove();
    // update upcoming stat
    const statEl = document.getElementById('stat-upcoming');
    if (statEl) statEl.textContent = Math.max(0, Number(statEl.textContent) - 1);
  } catch (error) {
    showToast(error.message);
    btn.disabled = false;
    btn.textContent = 'Cancel';
  }
}

// ── Full check-in history ──────────────────────────────────────────
async function loadFullHistory() {
  const container = document.getElementById('full-checkin-list');
  container.innerHTML = '<p class="empty-state">Loading…</p>';
  try {
    const data = await api('/api/member/dashboard');
    // re-use dashboard but pull all check-ins via a fresh query
    // server returns 5 — fetch separately for a longer list
    const checkIns = data.recentCheckIns;
    if (!checkIns.length) {
      container.innerHTML = '<p class="empty-state">No check-ins recorded yet.</p>';
      return;
    }
    renderCheckInList(container, checkIns);
  } catch (error) {
    container.innerHTML = `<p class="empty-state">${error.message}</p>`;
  }
}

// ── Membership view ────────────────────────────────────────────────
async function loadMembership() {
  try {
    const data = await api('/api/member/dashboard');
    const { member, stats, upcomingBookings } = data;

    const userInitials = initials(member.full_name);
    document.getElementById('membership-initials').textContent  = userInitials;
    document.getElementById('membership-name').textContent      = member.full_name;
    document.getElementById('membership-email').textContent     = member.email || 'No email on file';
    document.getElementById('membership-since').textContent     = fmtDate(member.joined_at);
    document.getElementById('membership-checkins').textContent  = stats.totalCheckIns;
    document.getElementById('membership-plan-detail').textContent = member.membership_plan;

    const planPill   = document.getElementById('membership-plan-pill');
    const statusPill = document.getElementById('membership-status-pill');
    const statusDot  = document.getElementById('membership-status-dot');
    planPill.textContent   = member.membership_plan;
    statusPill.textContent = member.status;
    statusPill.className   = `mpill ${member.status}`;
    if (statusDot) statusDot.className = `membership-status-dot status-dot-${member.status}`;

    renderClassList(
      document.getElementById('membership-bookings'),
      upcomingBookings,
      { showCancel: true }
    );
  } catch (error) {
    showToast(error.message, 'error');
  }
}

// ── Boot ───────────────────────────────────────────────────────────
// redirect if not signed in
fetch('/api/member/me').then((r) => {
  if (!r.ok) window.location.href = '/member-login';
}).catch(() => { window.location.href = '/member-login'; });

// load home dashboard on mount
loadDashboard();

// ── Feed ───────────────────────────────────────────────────────────
let feedPollTimer = null;
let feedKnownIds  = new Set();

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function feedTypeLabel(type) {
  return { announcement: '📢 Announcement', class: '🏋️ Class update', promotion: '🎉 Promotion', reminder: '⏰ Reminder' }[type] || type;
}
function feedTypeClass(type) {
  return { announcement: 'fchip-announcement', class: 'fchip-class', promotion: 'fchip-promotion', reminder: 'fchip-reminder' }[type] || '';
}

async function loadFeed() {
  console.log('🔍 loadFeed() called');
  clearInterval(feedPollTimer);
  feedKnownIds.clear();

  const container = document.getElementById('member-feed');
  if (!container) {
    console.error('❌ Feed container not found!');
    return;
  }
  
  console.log('✅ Feed container found');
  container.innerHTML = '<p class="empty-state">Loading…</p>';

  try {
    await fetchFeedPosts(container, true);
  } catch (error) {
    console.error('❌ loadFeed error:', error);
    container.innerHTML = `<p class="empty-state">Error loading feed: ${error.message}</p>`;
  }

  // clear unread badge when Feed opens
  const badge = document.getElementById('feed-badge');
  if (badge) { badge.hidden = true; badge.textContent = '0'; }

  // poll every 20 seconds for new posts
  feedPollTimer = setInterval(() => pollFeed(container), 20000);
}

async function fetchFeedPosts(container, initial = false) {
  console.log('🔍 fetchFeedPosts() called');
  try {
    console.log('📡 Fetching from /api/member/feed...');
    const posts = await api('/api/member/feed');
    console.log('✅ Got response:', posts);
    console.log('📊 Number of posts:', posts.length);
    
    if (!posts.length) {
      console.log('⚠️ No posts returned');
      container.innerHTML = '<p class="empty-state">No posts yet. Check back soon!</p>';
      return;
    }

    console.log('✅ Rendering', posts.length, 'posts');
    container.innerHTML = posts.map((post) => feedCard(post)).join('');
    posts.forEach((p) => feedKnownIds.add(p.id));

    // mark all as read silently
    posts.filter((p) => !p.read_by_me).forEach((p) => {
      api(`/api/member/feed/${p.id}/read`, { method: 'POST' }).catch(() => {});
    });

    bindFeedEvents(container);
    console.log('✅ Feed rendered successfully');
  } catch (err) {
    console.error('❌ fetchFeedPosts error:', err);
    container.innerHTML = `<p class="empty-state">Error: ${err.message}</p>`;
  }
}

async function pollFeed(container) {
  // only poll if Feed view is visible
  if (document.getElementById('view-feed')?.hidden) {
    // update badge count instead
    try {
      const { count } = await api('/api/member/feed/unread-count');
      const badge = document.getElementById('feed-badge');
      if (badge && count > 0) {
        badge.textContent = count;
        badge.hidden = false;
      }
    } catch {}
    return;
  }
  try {
    const posts = await api('/api/member/feed');
    const newPosts = posts.filter((p) => !feedKnownIds.has(p.id));
    if (!newPosts.length) return;

    newPosts.forEach((p) => {
      feedKnownIds.add(p.id);
      const el = document.createElement('div');
      el.innerHTML = feedCard(p);
      const card = el.firstElementChild;
      card.classList.add('feed-card-new');
      container.prepend(card);
      api(`/api/member/feed/${p.id}/read`, { method: 'POST' }).catch(() => {});
    });
    bindFeedEvents(container);
    showToast(`${newPosts.length} new post${newPosts.length > 1 ? 's' : ''}`, 'success');
  } catch {}
}

function feedCard(post) {
  const ago       = timeAgo(post.created_at);
  const isLiked   = Number(post.liked_by_me) === 1;
  const classInfo = post.class_name
    ? `<div class="feed-class-info"><span class="feed-class-icon">🏋️</span><div><strong>${escHtml(post.class_name)}</strong>${post.class_starts_at ? `<small>${fmtDateTime(post.class_starts_at)} · ${escHtml(post.studio || '')}</small>` : ''}</div></div>`
    : '';

  return `
  <article class="feed-card ${post.pinned ? 'feed-pinned' : ''}" data-post-id="${post.id}">
    ${post.pinned ? '<div class="feed-pin-bar">📌 Pinned by gym</div>' : ''}
    <div class="feed-card-head">
      <span class="feed-author-avatar">${post.author.split(' ').map((p) => p[0]).slice(0,2).join('').toUpperCase()}</span>
      <div class="feed-author-info">
        <strong>${escHtml(post.author)}</strong>
        <span>${ago}</span>
      </div>
      <span class="feed-type-chip ${feedTypeClass(post.type)}">${feedTypeLabel(post.type)}</span>
    </div>

    <div class="feed-card-body">
      <h3>${escHtml(post.title)}</h3>
      <p>${escHtml(post.body)}</p>
      ${classInfo}
    </div>

    <div class="feed-card-footer">
      <div class="feed-reactions">
        <button class="feed-like-btn ${isLiked ? 'liked' : ''}" data-id="${post.id}">
          ${isLiked ? '♥' : '♡'} <span class="like-count">${post.like_count}</span>
        </button>
        <button class="feed-comment-toggle" data-id="${post.id}">
          💬 <span>${post.comment_count}</span>
        </button>
      </div>
      ${!post.read_by_me ? '<span class="feed-unread-dot"></span>' : ''}
    </div>

    <!-- comments section -->
    <div class="feed-comments" id="feed-comments-${post.id}" hidden>
      <div class="feed-comments-list" id="feed-comments-list-${post.id}">
        <p class="feed-comments-loading">Loading…</p>
      </div>
      <form class="feed-comment-form" data-id="${post.id}">
        <input type="text" placeholder="Write a comment…" maxlength="500" required />
        <button type="submit">Post</button>
      </form>
    </div>
  </article>`;
}

function bindFeedEvents(container) {
  // like buttons
  container.querySelectorAll('.feed-like-btn').forEach((btn) => {
    btn.onclick = null;
    btn.addEventListener('click', () => toggleFeedLike(btn));
  });

  // comment toggles
  container.querySelectorAll('.feed-comment-toggle').forEach((btn) => {
    btn.onclick = null;
    btn.addEventListener('click', () => toggleFeedComments(btn.dataset.id));
  });

  // comment forms
  container.querySelectorAll('.feed-comment-form').forEach((form) => {
    form.onsubmit = null;
    form.addEventListener('submit', (e) => submitFeedComment(e, form));
  });
}

async function toggleFeedLike(btn) {
  const id = btn.dataset.id;
  const countEl = btn.querySelector('.like-count');
  const wasLiked = btn.classList.contains('liked');

  // optimistic update
  btn.classList.toggle('liked', !wasLiked);
  btn.firstChild.textContent = wasLiked ? '♡ ' : '♥ ';
  countEl.textContent = Number(countEl.textContent) + (wasLiked ? -1 : 1);

  try {
    await api(`/api/member/feed/${id}/like`, { method: 'POST' });
  } catch (err) {
    // revert on failure
    btn.classList.toggle('liked', wasLiked);
    btn.firstChild.textContent = wasLiked ? '♥ ' : '♡ ';
    countEl.textContent = Number(countEl.textContent) + (wasLiked ? 1 : -1);
    showToast(err.message, 'error');
  }
}

async function toggleFeedComments(postId) {
  const section = document.getElementById(`feed-comments-${postId}`);
  const listEl  = document.getElementById(`feed-comments-list-${postId}`);
  if (!section.hidden) { section.hidden = true; return; }
  section.hidden = false;
  try {
    const comments = await api(`/api/member/feed/${postId}/comments`);
    renderFeedComments(listEl, comments);
  } catch (err) {
    listEl.innerHTML = `<p class="feed-comments-loading">${err.message}</p>`;
  }
}

function renderFeedComments(listEl, comments) {
  if (!comments.length) {
    listEl.innerHTML = '<p class="feed-comments-loading">No comments yet. Be first!</p>';
    return;
  }
  listEl.innerHTML = comments.map((c) => `
    <div class="feed-comment">
      <div class="feed-comment-avatar">${c.member_name.split(' ').map((p) => p[0]).slice(0,2).join('').toUpperCase()}</div>
      <div class="feed-comment-content">
        <strong>${escHtml(c.member_name)}</strong>
        <p>${escHtml(c.body)}</p>
        <small>${timeAgo(c.created_at)}</small>
      </div>
    </div>`).join('');
}

async function submitFeedComment(e, form) {
  e.preventDefault();
  const input  = form.querySelector('input');
  const postId = form.dataset.id;
  const body   = input.value.trim();
  if (!body) return;

  const submitBtn = form.querySelector('button');
  submitBtn.disabled = true;
  try {
    const comment = await api(`/api/member/feed/${postId}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body }),
    });

    // append new comment to list
    const listEl = document.getElementById(`feed-comments-list-${postId}`);
    const existing = listEl.querySelector('.feed-comments-loading');
    if (existing) existing.remove();

    const div = document.createElement('div');
    div.className = 'feed-comment';
    div.innerHTML = `
      <div class="feed-comment-avatar">${comment.member_name.split(' ').map((p) => p[0]).slice(0,2).join('').toUpperCase()}</div>
      <div class="feed-comment-content">
        <strong>${escHtml(comment.member_name)}</strong>
        <p>${escHtml(comment.body)}</p>
        <small>Just now</small>
      </div>`;
    listEl.appendChild(div);

    // update comment count on button
    const toggleBtn = document.querySelector(`.feed-comment-toggle[data-id="${postId}"] span`);
    if (toggleBtn) toggleBtn.textContent = Number(toggleBtn.textContent) + 1;

    input.value = '';
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

// poll unread count even when on other views
setInterval(async () => {
  if (!document.getElementById('view-feed')?.hidden) return;
  try {
    const { count } = await api('/api/member/feed/unread-count');
    const badge = document.getElementById('feed-badge');
    if (!badge) return;
    if (count > 0) { badge.textContent = count; badge.hidden = false; }
    else badge.hidden = true;
  } catch {}
}, 30000);

// ── Billing ────────────────────────────────────────────────────────
async function loadBilling() {
  const container = document.getElementById('billing-invoices');
  container.innerHTML = '<p class="empty-state">Loading invoices…</p>';

  try {
    const invoices = await api('/api/member/invoices');
    if (!invoices.length) {
      container.innerHTML = '<p class="empty-state">No invoices yet.</p>';
      return;
    }

    container.innerHTML = `
      <div class="billing-table-wrap">
        <table class="billing-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Description</th>
              <th>Amount</th>
              <th>Due date</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${invoices.map((inv) => renderInvoiceRow(inv)).join('')}
          </tbody>
        </table>
      </div>
    `;

    // bind pay buttons
    container.querySelectorAll('.pay-invoice-btn').forEach((btn) => {
      btn.addEventListener('click', () => handlePayInvoice(btn.dataset.id));
    });
  } catch (error) {
    container.innerHTML = `<p class="empty-state error">${error.message}</p>`;
    showToast(error.message, 'error');
  }
}

function renderInvoiceRow(inv) {
  const statusClass = { paid: 'status-paid', due: 'status-due', overdue: 'status-overdue' }[inv.status] || '';
  const isPaid = inv.status === 'paid';
  const dueDate = new Date(inv.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return `
    <tr>
      <td><strong>#${inv.id}</strong></td>
      <td>${escHtml(inv.description)}</td>
      <td class="billing-amount">$${Number(inv.amount).toFixed(2)}</td>
      <td>${dueDate}</td>
      <td><span class="billing-status ${statusClass}">${inv.status}</span></td>
      <td>
        ${isPaid
          ? '<span class="billing-paid-badge">✓ Paid</span>'
          : `<button class="pay-invoice-btn" data-id="${inv.id}">Pay Now</button>`
        }
      </td>
    </tr>
  `;
}

async function handlePayInvoice(invoiceId) {
  const btn = document.querySelector(`.pay-invoice-btn[data-id="${invoiceId}"]`);
  if (!btn) return;

  btn.disabled = true;
  btn.textContent = 'Processing…';

  try {
    const { url } = await api(`/api/member/invoices/${invoiceId}/checkout-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });

    // redirect to Stripe checkout
    window.location.href = url;
  } catch (error) {
    btn.disabled = false;
    btn.textContent = 'Pay Now';
    showToast(error.message, 'error');
  }
}

// handle payment success/cancel from URL params
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('payment') === 'success') {
  showToast('Payment successful! Invoice marked as paid.', 'success');
  window.history.replaceState({}, '', '/member-portal');
} else if (urlParams.get('payment') === 'cancelled') {
  showToast('Payment cancelled. Try again anytime.', 'error');
  window.history.replaceState({}, '', '/member-portal');
}
