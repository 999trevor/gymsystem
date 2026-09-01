require('dotenv').config();
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const mysql = require('mysql2/promise');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const app = express();
const port = Number(process.env.PORT || 3000);
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || 'pulse_gym',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

app.use(express.json());
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'landing.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'auth.html')));
app.get('/index.html', async (req, res, next) => {
  try {
    if (!(await currentUser(req))) return res.redirect('/login');
    res.sendFile(path.join(__dirname, 'index.html'));
  } catch (error) { next(error); }
});
app.use(express.static(path.join(__dirname)));

function initials(fullName) {
  return fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
}

function activityLabel(type) {
  return { joined: 'joined Pulse', checked_in: 'checked in', booked_class: 'booked a class' }[type] || type;
}

function parseCookies(request) {
  return Object.fromEntries((request.headers.cookie || '').split(';').filter(Boolean).map((cookie) => cookie.trim().split('=')));
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

async function currentUser(request) {
  const sessionId = parseCookies(request).pulse_session;
  if (!sessionId) return null;
  const [[user]] = await pool.query('SELECT u.id, u.full_name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > NOW()', [sessionId]);
  return user || null;
}

async function requireAuth(req, res, next) {
  try {
    req.user = await currentUser(req);
    if (!req.user) return res.status(401).json({ error: 'Please sign in to continue.' });
    next();
  } catch (error) { next(error); }
}

app.post('/api/auth/signup', async (req, res, next) => {
  const { fullName, email, password } = req.body;
  if (!fullName?.trim() || !email?.trim() || !password || password.length < 8) return res.status(400).json({ error: 'Name, email, and a password of at least 8 characters are required.' });
  try {
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const [result] = await pool.execute('INSERT INTO users (full_name, email, password_hash, password_salt) VALUES (?, ?, ?, ?)', [fullName.trim(), email.trim().toLowerCase(), passwordHash, salt]);
    const sessionId = crypto.randomBytes(32).toString('hex');
    await pool.execute('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))', [sessionId, result.insertId]);
    res.setHeader('Set-Cookie', `pulse_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
    res.status(201).json({ fullName: fullName.trim(), email: email.trim().toLowerCase() });
  } catch (error) { if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with that email already exists.' }); next(error); }
});

app.post('/api/auth/login', async (req, res, next) => {
  const { email, password } = req.body;
  try {
    const [[user]] = await pool.query('SELECT id, full_name, email, password_hash, password_salt FROM users WHERE email = ?', [email?.trim().toLowerCase()]);
    if (!user || !crypto.timingSafeEqual(Buffer.from(user.password_hash, 'hex'), Buffer.from(hashPassword(password || '', user.password_salt), 'hex'))) return res.status(401).json({ error: 'Email or password is incorrect.' });
    const sessionId = crypto.randomBytes(32).toString('hex');
    await pool.execute('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))', [sessionId, user.id]);
    res.setHeader('Set-Cookie', `pulse_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
    res.json({ fullName: user.full_name, email: user.email });
  } catch (error) { next(error); }
});

app.post('/api/auth/logout', async (req, res, next) => { try { const sessionId = parseCookies(req).pulse_session; if (sessionId) await pool.execute('DELETE FROM sessions WHERE id = ?', [sessionId]); res.setHeader('Set-Cookie', 'pulse_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); res.json({ ok: true }); } catch (error) { next(error); } });
app.get('/api/auth/me', async (req, res, next) => { try { const user = await currentUser(req); if (!user) return res.status(401).json({ error: 'Not signed in.' }); res.json(user); } catch (error) { next(error); } });

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    res.status(503).json({ ok: false, database: 'unavailable' });
  }
});

app.get('/api/dashboard', requireAuth, async (req, res, next) => {
  try {
    const [[memberCount]] = await pool.query("SELECT COUNT(*) AS count FROM members WHERE status = 'active'");
    const [[todayCheckIns]] = await pool.query('SELECT COUNT(*) AS count FROM check_ins WHERE DATE(checked_in_at) = CURDATE()');
    const [activity] = await pool.query(`
      SELECT a.id, a.activity_type, a.details, a.created_at, m.full_name
      FROM activity a LEFT JOIN members m ON m.id = a.member_id
      ORDER BY a.created_at DESC LIMIT 8
    `);
    const [attendance] = await pool.query(`
      SELECT DAYNAME(checked_in_at) AS day, COUNT(*) AS count
      FROM check_ins WHERE checked_in_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
      GROUP BY DAYOFWEEK(checked_in_at), DAYNAME(checked_in_at)
      ORDER BY DAYOFWEEK(checked_in_at)
    `);
    res.json({
      stats: { activeMembers: memberCount.count, todayCheckIns: todayCheckIns.count },
      activity: activity.map((item) => ({ ...item, initials: item.full_name ? initials(item.full_name) : '--', label: activityLabel(item.activity_type) })),
      attendance
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/members', requireAuth, async (req, res, next) => {
  try {
    const [members] = await pool.query('SELECT id, full_name, email, membership_plan, status, joined_at FROM members ORDER BY joined_at DESC');
    res.json(members);
  } catch (error) {
    next(error);
  }
});

app.get('/api/classes', requireAuth, async (req, res, next) => {
  try {
    const [classes] = await pool.query('SELECT id, class_name, category, studio, starts_at, capacity FROM classes ORDER BY starts_at');
    res.json(classes);
  } catch (error) {
    next(error);
  }
});

app.post('/api/classes', requireAuth, async (req, res, next) => {
  const { className, category, studio, startsAt, capacity = 20 } = req.body;
  if (!className || !category || !studio || !startsAt) return res.status(400).json({ error: 'Class name, category, studio, and start time are required.' });
  try {
    const [result] = await pool.execute('INSERT INTO classes (class_name, category, studio, starts_at, capacity) VALUES (?, ?, ?, ?, ?)', [className.trim(), category.trim(), studio.trim(), startsAt, Number(capacity)]);
    res.status(201).json({ id: result.insertId, className: className.trim() });
  } catch (error) { next(error); }
});

app.get('/api/invoices', requireAuth, async (req, res, next) => {
  try {
    const [invoices] = await pool.query(`SELECT i.id, i.amount, i.description, i.status, i.due_date, m.full_name FROM invoices i JOIN members m ON m.id = i.member_id ORDER BY i.created_at DESC LIMIT 20`);
    res.json(invoices);
  } catch (error) { next(error); }
});

app.post('/api/invoices', requireAuth, async (req, res, next) => {
  const { memberId, amount, description = 'Membership invoice', dueDate } = req.body;
  if (!memberId || !amount || !dueDate) return res.status(400).json({ error: 'Member, amount, and due date are required.' });
  try {
    const [result] = await pool.execute('INSERT INTO invoices (member_id, amount, description, due_date) VALUES (?, ?, ?, ?)', [memberId, Number(amount), description.trim(), dueDate]);
    res.status(201).json({ id: result.insertId });
  } catch (error) { next(error); }
});

app.patch('/api/invoices/:id/status', requireAuth, async (req, res, next) => {
  const { status } = req.body;
  if (!['paid', 'due', 'overdue'].includes(status)) return res.status(400).json({ error: 'Invalid invoice status.' });
  try {
    await pool.execute('UPDATE invoices SET status = ?, paid_at = IF(? = \'paid\', NOW(), NULL) WHERE id = ?', [status, status, req.params.id]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/api/reports', requireAuth, async (req, res, next) => {
  try {
    const days = Math.min(365, Math.max(1, Number.parseInt(req.query.days, 10) || 30));
    const [[attendance]] = await pool.query(`SELECT COUNT(*) AS total FROM check_ins WHERE checked_in_at >= DATE_SUB(CURDATE(), INTERVAL ${days} DAY)`);
    const [[members]] = await pool.query("SELECT COUNT(*) AS total FROM members WHERE status = 'active'");
    const [[topClass]] = await pool.query('SELECT class_name, capacity FROM classes ORDER BY capacity DESC LIMIT 1');
    const [[paid]] = await pool.query("SELECT COALESCE(SUM(amount), 0) AS total FROM invoices WHERE status = 'paid' AND MONTH(created_at) = MONTH(CURDATE())");
    res.json({ attendanceDays: attendance.total, days, activeMembers: members.total, topClass: topClass || null, collectedThisMonth: paid.total });
  } catch (error) { next(error); }
});

app.post('/api/members', requireAuth, async (req, res, next) => {
  const { fullName, email = null, membershipPlan = 'Monthly plan' } = req.body;
  if (!fullName || fullName.trim().length < 2) return res.status(400).json({ error: 'A full name is required.' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [memberResult] = await connection.execute(
      'INSERT INTO members (full_name, email, membership_plan) VALUES (?, ?, ?)',
      [fullName.trim(), email?.trim() || null, membershipPlan]
    );
    await connection.execute(
      "INSERT INTO activity (member_id, activity_type, details) VALUES (?, 'joined', ?)",
      [memberResult.insertId, `${membershipPlan} membership`]
    );
    await connection.commit();
    res.status(201).json({ id: memberResult.insertId, fullName: fullName.trim(), initials: initials(fullName), label: 'joined Pulse' });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

app.post('/api/check-ins', requireAuth, async (req, res, next) => {
  const { memberId, location = 'Main entrance' } = req.body;
  if (!memberId) return res.status(400).json({ error: 'memberId is required.' });
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute('INSERT INTO check_ins (member_id, location) VALUES (?, ?)', [memberId, location]);
    await connection.execute("INSERT INTO activity (member_id, activity_type, details) VALUES (?, 'checked_in', ?)", [memberId, location]);
    await connection.commit();
    res.status(201).json({ ok: true });
  } catch (error) {
    await connection.rollback();
    next(error);
  } finally {
    connection.release();
  }
});

// ── Member portal helpers ──────────────────────────────────────────
async function currentMember(request) {
  const sessionId = parseCookies(request).pulse_member_session;
  if (!sessionId) return null;
  const [[member]] = await pool.query(
    `SELECT m.id, m.full_name, m.email, m.membership_plan, m.status, m.joined_at
     FROM member_sessions ms
     JOIN members m ON m.id = ms.member_id
     WHERE ms.id = ? AND ms.expires_at > NOW()`,
    [sessionId]
  );
  return member || null;
}

async function requireMemberAuth(req, res, next) {
  try {
    req.member = await currentMember(req);
    if (!req.member) return res.status(401).json({ error: 'Please sign in to continue.' });
    next();
  } catch (error) { next(error); }
}

// serve member portal page (auth-guarded)
app.get('/member-portal', async (req, res, next) => {
  try {
    if (!(await currentMember(req))) return res.redirect('/member-login');
    res.sendFile(path.join(__dirname, 'member-portal.html'));
  } catch (error) { next(error); }
});

app.get('/member-login', (req, res) => res.sendFile(path.join(__dirname, 'member-auth.html')));

// ── Member auth routes ─────────────────────────────────────────────
app.post('/api/member/signup', async (req, res, next) => {
  const { fullName, email, password } = req.body;
  if (!fullName?.trim() || !email?.trim() || !password || password.length < 8) {
    return res.status(400).json({ error: 'Name, email, and a password of at least 8 characters are required.' });
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // create the member record first
    const [memberResult] = await connection.execute(
      "INSERT INTO members (full_name, email, membership_plan) VALUES (?, ?, 'Monthly plan')",
      [fullName.trim(), email.trim().toLowerCase()]
    );

    // create auth credentials
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    await connection.execute(
      'INSERT INTO member_auth (member_id, email, password_hash, password_salt) VALUES (?, ?, ?, ?)',
      [memberResult.insertId, email.trim().toLowerCase(), passwordHash, salt]
    );

    // log activity
    await connection.execute(
      "INSERT INTO activity (member_id, activity_type, details) VALUES (?, 'joined', 'Monthly plan membership')",
      [memberResult.insertId]
    );

    await connection.commit();

    // create session
    const sessionId = crypto.randomBytes(32).toString('hex');
    await pool.execute(
      'INSERT INTO member_sessions (id, member_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))',
      [sessionId, memberResult.insertId]
    );
    res.setHeader('Set-Cookie', `pulse_member_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
    res.status(201).json({ fullName: fullName.trim(), email: email.trim().toLowerCase() });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'An account with that email already exists.' });
    next(error);
  } finally {
    connection.release();
  }
});

app.post('/api/member/login', async (req, res, next) => {
  const { email, password } = req.body;
  try {
    const [[auth]] = await pool.query(
      'SELECT ma.member_id, ma.password_hash, ma.password_salt, m.full_name, m.email FROM member_auth ma JOIN members m ON m.id = ma.member_id WHERE ma.email = ?',
      [email?.trim().toLowerCase()]
    );
    if (!auth || !crypto.timingSafeEqual(
      Buffer.from(auth.password_hash, 'hex'),
      Buffer.from(hashPassword(password || '', auth.password_salt), 'hex')
    )) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    const sessionId = crypto.randomBytes(32).toString('hex');
    await pool.execute(
      'INSERT INTO member_sessions (id, member_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))',
      [sessionId, auth.member_id]
    );
    res.setHeader('Set-Cookie', `pulse_member_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
    res.json({ fullName: auth.full_name, email: auth.email });
  } catch (error) { next(error); }
});

app.post('/api/member/logout', async (req, res, next) => {
  try {
    const sessionId = parseCookies(req).pulse_member_session;
    if (sessionId) await pool.execute('DELETE FROM member_sessions WHERE id = ?', [sessionId]);
    res.setHeader('Set-Cookie', 'pulse_member_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.get('/api/member/me', async (req, res, next) => {
  try {
    const member = await currentMember(req);
    if (!member) return res.status(401).json({ error: 'Not signed in.' });
    res.json(member);
  } catch (error) { next(error); }
});

// membership info + stats
app.get('/api/member/dashboard', requireMemberAuth, async (req, res, next) => {
  try {
    const memberId = req.member.id;

    // total check-ins and most recent
    const [[checkInStats]] = await pool.query(
      'SELECT COUNT(*) AS total, MAX(checked_in_at) AS last_visit FROM check_ins WHERE member_id = ?',
      [memberId]
    );

    // check-ins last 7 days for the mini chart
    const [weekActivity] = await pool.query(
      `SELECT DATE(checked_in_at) AS day, COUNT(*) AS count
       FROM check_ins WHERE member_id = ? AND checked_in_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
       GROUP BY DATE(checked_in_at) ORDER BY day`,
      [memberId]
    );

    // upcoming confirmed bookings
    const [upcomingBookings] = await pool.query(
      `SELECT b.id AS booking_id, c.id AS class_id, c.class_name, c.category, c.studio, c.starts_at, c.capacity
       FROM bookings b JOIN classes c ON c.id = b.class_id
       WHERE b.member_id = ? AND b.status = 'confirmed' AND c.starts_at >= NOW()
       ORDER BY c.starts_at LIMIT 5`,
      [memberId]
    );

    // recent check-in history (last 5)
    const [recentCheckIns] = await pool.query(
      'SELECT checked_in_at, location FROM check_ins WHERE member_id = ? ORDER BY checked_in_at DESC LIMIT 5',
      [memberId]
    );

    res.json({
      member: req.member,
      stats: {
        totalCheckIns: checkInStats.total,
        lastVisit: checkInStats.last_visit || null,
      },
      weekActivity,
      upcomingBookings,
      recentCheckIns,
    });
  } catch (error) { next(error); }
});

// all upcoming classes (for browse + book)
app.get('/api/member/classes', requireMemberAuth, async (req, res, next) => {
  try {
    const memberId = req.member.id;
    const [classes] = await pool.query(
      `SELECT c.id, c.class_name, c.category, c.studio, c.starts_at, c.capacity, c.price,
              COUNT(CASE WHEN b.status = 'confirmed' THEN 1 END) AS booked_count,
              MAX(CASE WHEN b.member_id = ? AND b.status = 'confirmed' THEN 1 ELSE 0 END) AS is_booked
       FROM classes c
       LEFT JOIN bookings b ON b.class_id = c.id
       WHERE c.starts_at >= NOW()
       GROUP BY c.id
       ORDER BY c.starts_at
       LIMIT 20`,
      [memberId]
    );
    res.json(classes);
  } catch (error) { next(error); }
});

// book a class - now redirects to Stripe payment
app.post('/api/member/bookings', requireMemberAuth, async (req, res, next) => {
  const { classId } = req.body;
  if (!classId) return res.status(400).json({ error: 'classId is required.' });
  
  try {
    // check class exists, has capacity, and get price
    const [[cls]] = await pool.query(
      `SELECT c.id, c.class_name, c.capacity, c.price,
              COUNT(CASE WHEN b.status = 'confirmed' THEN 1 END) AS booked_count
       FROM classes c LEFT JOIN bookings b ON b.class_id = c.id
       WHERE c.id = ? AND c.starts_at >= NOW()
       GROUP BY c.id`,
      [classId]
    );
    
    if (!cls) {
      console.log('Class not found or already started. classId:', classId);
      return res.status(404).json({ error: 'Class not found or already started.' });
    }
    
    if (cls.booked_count >= cls.capacity) {
      return res.status(409).json({ error: 'This class is fully booked.' });
    }
    
    // Use default price if not set
    const classPrice = cls.price || 15.00;
    console.log('Class price:', classPrice, 'for class:', cls.class_name);
    
    if (classPrice <= 0) {
      return res.status(400).json({ error: 'Class price not set.' });
    }

    // check if already booked
    const [[existing]] = await pool.query(
      'SELECT id FROM bookings WHERE member_id = ? AND class_id = ? AND status = "confirmed"',
      [req.member.id, classId]
    );
    if (existing) {
      return res.status(409).json({ error: 'You have already booked this class.' });
    }

    // get or create Stripe customer
    const [[member]] = await pool.query(
      'SELECT id, email, full_name, stripe_customer_id FROM members WHERE id = ?',
      [req.member.id]
    );

    console.log('Member:', member.email, 'booking class:', cls.class_name);

    let customerId = member.stripe_customer_id;
    if (!customerId) {
      console.log('Creating new Stripe customer for:', member.email);
      const customer = await stripe.customers.create({
        email: member.email,
        name: member.full_name,
        metadata: { member_id: member.id }
      });
      customerId = customer.id;
      await pool.execute(
        'UPDATE members SET stripe_customer_id = ? WHERE id = ?',
        [customerId, member.id]
      );
      console.log('Stripe customer created:', customerId);
    }

    // create Stripe checkout session for the class
    console.log('Creating Stripe checkout session...');
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card', 'cashapp', 'link'],
      line_items: [{
        price_data: {
          currency: 'usd',
          unit_amount: Math.round(classPrice * 100), // convert to cents
          product_data: {
            name: cls.class_name,
            description: `Class booking: ${cls.class_name}`
          }
        },
        quantity: 1
      }],
      mode: 'payment',
      success_url: `${req.protocol}://${req.get('host')}/member-portal.html?booking_success=true`,
      cancel_url: `${req.protocol}://${req.get('host')}/member-portal.html?booking_cancelled=true`,
      metadata: {
        member_id: member.id,
        class_id: classId,
        class_name: cls.class_name,
        type: 'class_booking'
      }
    });

    console.log('Stripe session created:', session.id, 'URL:', session.url);
    res.json({ checkoutUrl: session.url });
  } catch (error) {
    console.error('❌ Booking error:', error.message);
    console.error('Full error:', error);
    next(error);
  }
});

// cancel a booking
app.patch('/api/member/bookings/:id/cancel', requireMemberAuth, async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      "UPDATE bookings SET status = 'cancelled' WHERE id = ? AND member_id = ? AND status = 'confirmed'",
      [req.params.id, req.member.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Booking not found.' });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

// ══════════════════════════════════════════════════════════════════
// ANNOUNCEMENTS — ADMIN ROUTES (requireAuth = staff/owner session)
// ══════════════════════════════════════════════════════════════════

// list all announcements for admin (with counts)
app.get('/api/announcements', requireAuth, async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        a.id, a.type, a.title, a.body, a.pinned, a.created_at,
        u.full_name AS author,
        c.class_name,
        COUNT(DISTINCT al.id)   AS like_count,
        COUNT(DISTINCT ac.id)   AS comment_count,
        COUNT(DISTINCT ar.member_id) AS read_count
      FROM announcements a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN classes c ON c.id = a.class_id
      LEFT JOIN announcement_likes al ON al.announcement_id = a.id
      LEFT JOIN announcement_comments ac ON ac.announcement_id = a.id
      LEFT JOIN announcement_reads ar ON ar.announcement_id = a.id
      GROUP BY a.id
      ORDER BY a.pinned DESC, a.created_at DESC
      LIMIT 50
    `);
    res.json(rows);
  } catch (error) { next(error); }
});

// create announcement
app.post('/api/announcements', requireAuth, async (req, res, next) => {
  const { type = 'announcement', title, body, classId = null, pinned = 0 } = req.body;
  if (!title?.trim() || !body?.trim()) {
    return res.status(400).json({ error: 'Title and body are required.' });
  }
  try {
    const [result] = await pool.execute(
      'INSERT INTO announcements (user_id, type, title, body, class_id, pinned) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, type, title.trim(), body.trim(), classId || null, pinned ? 1 : 0]
    );
    res.status(201).json({ id: result.insertId, title: title.trim() });
  } catch (error) { next(error); }
});

// pin / unpin
app.patch('/api/announcements/:id/pin', requireAuth, async (req, res, next) => {
  try {
    const { pinned } = req.body;
    await pool.execute('UPDATE announcements SET pinned = ? WHERE id = ?', [pinned ? 1 : 0, req.params.id]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

// delete announcement
app.delete('/api/announcements/:id', requireAuth, async (req, res, next) => {
  try {
    const [result] = await pool.execute('DELETE FROM announcements WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Not found.' });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

// admin: get comments on an announcement
app.get('/api/announcements/:id/comments', requireAuth, async (req, res, next) => {
  try {
    const [comments] = await pool.query(`
      SELECT ac.id, ac.body, ac.created_at, m.full_name AS member_name
      FROM announcement_comments ac
      JOIN members m ON m.id = ac.member_id
      WHERE ac.announcement_id = ?
      ORDER BY ac.created_at ASC
    `, [req.params.id]);
    res.json(comments);
  } catch (error) { next(error); }
});

// ══════════════════════════════════════════════════════════════════
// ANNOUNCEMENTS — MEMBER ROUTES (requireMemberAuth)
// ══════════════════════════════════════════════════════════════════

// list announcements for member (with like/comment/read status)
app.get('/api/member/feed', requireMemberAuth, async (req, res, next) => {
  try {
    const memberId = req.member.id;
    const since = req.query.since || null;

    const [rows] = await pool.query(`
      SELECT
        a.id, a.type, a.title, a.body, a.pinned, a.created_at,
        u.full_name AS author,
        c.class_name, c.starts_at AS class_starts_at, c.studio, c.category,
        COUNT(DISTINCT al.id)  AS like_count,
        COUNT(DISTINCT ac.id)  AS comment_count,
        MAX(CASE WHEN al.member_id = ? THEN 1 ELSE 0 END) AS liked_by_me,
        MAX(CASE WHEN ar.member_id = ? THEN 1 ELSE 0 END) AS read_by_me
      FROM announcements a
      JOIN users u ON u.id = a.user_id
      LEFT JOIN classes c ON c.id = a.class_id
      LEFT JOIN announcement_likes al ON al.announcement_id = a.id
      LEFT JOIN announcement_comments ac ON ac.announcement_id = a.id
      LEFT JOIN announcement_reads ar ON ar.announcement_id = a.id AND ar.member_id = ?
      WHERE (? IS NULL OR a.created_at > ?)
      GROUP BY a.id
      ORDER BY a.pinned DESC, a.created_at DESC
      LIMIT 30
    `, [memberId, memberId, memberId, since, since]);

    res.json(rows);
  } catch (error) { next(error); }
});

// mark as read
app.post('/api/member/feed/:id/read', requireMemberAuth, async (req, res, next) => {
  try {
    await pool.execute(
      'INSERT IGNORE INTO announcement_reads (announcement_id, member_id) VALUES (?, ?)',
      [req.params.id, req.member.id]
    );
    res.json({ ok: true });
  } catch (error) { next(error); }
});

// toggle like
app.post('/api/member/feed/:id/like', requireMemberAuth, async (req, res, next) => {
  try {
    const [[existing]] = await pool.query(
      'SELECT id FROM announcement_likes WHERE announcement_id = ? AND member_id = ?',
      [req.params.id, req.member.id]
    );
    if (existing) {
      await pool.execute('DELETE FROM announcement_likes WHERE id = ?', [existing.id]);
      res.json({ liked: false });
    } else {
      await pool.execute(
        'INSERT INTO announcement_likes (announcement_id, member_id) VALUES (?, ?)',
        [req.params.id, req.member.id]
      );
      res.json({ liked: true });
    }
  } catch (error) { next(error); }
});

// add comment
app.post('/api/member/feed/:id/comments', requireMemberAuth, async (req, res, next) => {
  const { body } = req.body;
  if (!body?.trim() || body.trim().length > 500) {
    return res.status(400).json({ error: 'Comment must be 1–500 characters.' });
  }
  try {
    const [result] = await pool.execute(
      'INSERT INTO announcement_comments (announcement_id, member_id, body) VALUES (?, ?, ?)',
      [req.params.id, req.member.id, body.trim()]
    );
    res.status(201).json({
      id: result.insertId,
      body: body.trim(),
      member_name: req.member.full_name,
      created_at: new Date(),
    });
  } catch (error) { next(error); }
});

// get comments on a post
app.get('/api/member/feed/:id/comments', requireMemberAuth, async (req, res, next) => {
  try {
    const [comments] = await pool.query(`
      SELECT ac.id, ac.body, ac.created_at, m.full_name AS member_name
      FROM announcement_comments ac
      JOIN members m ON m.id = ac.member_id
      WHERE ac.announcement_id = ?
      ORDER BY ac.created_at ASC
    `, [req.params.id]);
    res.json(comments);
  } catch (error) { next(error); }
});

// unread count for badge
app.get('/api/member/feed/unread-count', requireMemberAuth, async (req, res, next) => {
  try {
    const [[row]] = await pool.query(`
      SELECT COUNT(*) AS count FROM announcements a
      WHERE NOT EXISTS (
        SELECT 1 FROM announcement_reads ar
        WHERE ar.announcement_id = a.id AND ar.member_id = ?
      )
    `, [req.member.id]);
    res.json({ count: row.count });
  } catch (error) { next(error); }
});

// ══════════════════════════════════════════════════════════════════
// STRIPE PAYMENT INTEGRATION
// ══════════════════════════════════════════════════════════════════

// get member's invoices
app.get('/api/member/invoices', requireMemberAuth, async (req, res, next) => {
  try {
    const [invoices] = await pool.query(
      `SELECT id, amount, description, status, stripe_payment_intent_id, due_date, paid_at, created_at
       FROM invoices WHERE member_id = ? ORDER BY created_at DESC`,
      [req.member.id]
    );
    res.json(invoices);
  } catch (error) { next(error); }
});

// create Stripe checkout session for an invoice
app.post('/api/member/invoices/:id/checkout-session', requireMemberAuth, async (req, res, next) => {
  try {
    const invoiceId = req.params.id;
    const [[invoice]] = await pool.query(
      'SELECT id, member_id, amount, description, status FROM invoices WHERE id = ? AND member_id = ?',
      [invoiceId, req.member.id]
    );

    if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });
    if (invoice.status === 'paid') return res.status(400).json({ error: 'Invoice already paid.' });

    // create or retrieve Stripe customer
    let customerId = null;
    const [[member]] = await pool.query('SELECT stripe_customer_id FROM members WHERE id = ?', [req.member.id]);
    
    if (member.stripe_customer_id) {
      customerId = member.stripe_customer_id;
    } else {
      const customer = await stripe.customers.create({
        email: req.member.email,
        name: req.member.full_name,
        metadata: { member_id: req.member.id }
      });
      customerId = customer.id;
      await pool.execute('UPDATE members SET stripe_customer_id = ? WHERE id = ?', [customerId, req.member.id]);
    }

    // create checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card', 'cashapp', 'link'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: invoice.description,
            description: `Invoice #${invoice.id} - ${req.member.full_name}`
          },
          unit_amount: Math.round(invoice.amount * 100), // convert to cents
        },
        quantity: 1,
      }],
      mode: 'payment',
      success_url: `${req.protocol}://${req.get('host')}/member-portal?payment=success`,
      cancel_url: `${req.protocol}://${req.get('host')}/member-portal?payment=cancelled`,
      metadata: {
        type: 'invoice',
        invoice_id: invoice.id,
        member_id: req.member.id
      }
    });

    res.json({ sessionId: session.id, url: session.url });
  } catch (error) {
    console.error('Stripe checkout error:', error);
    next(error);
  }
});

// Stripe webhook handler
app.post('/api/webhooks/stripe', express.raw({ type: 'application/json' }), async (req, res) => {
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    if (webhookSecret) {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } else {
      // for development without webhook secret
      event = JSON.parse(req.body.toString());
    }
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // handle the event
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const paymentIntentId = session.payment_intent;
    const metadata = session.metadata;

    try {
      // Handle invoice payment
      if (metadata.type === 'invoice' && metadata.invoice_id) {
        await pool.execute(
          "UPDATE invoices SET status = 'paid', stripe_payment_intent_id = ?, paid_at = NOW() WHERE id = ?",
          [paymentIntentId, metadata.invoice_id]
        );
        console.log(`Invoice ${metadata.invoice_id} marked as paid (payment_intent: ${paymentIntentId})`);
      }
      
      // Handle class booking payment
      else if (metadata.type === 'class_booking' && metadata.member_id && metadata.class_id) {
        const connection = await pool.getConnection();
        try {
          await connection.beginTransaction();

          // check if booking already exists
          const [[existing]] = await connection.query(
            'SELECT id FROM bookings WHERE member_id = ? AND class_id = ? AND status = "confirmed"',
            [metadata.member_id, metadata.class_id]
          );

          if (!existing) {
            // create the booking with payment info
            await connection.execute(
              `INSERT INTO bookings (member_id, class_id, status, payment_status, stripe_payment_intent_id, amount_paid)
               VALUES (?, ?, 'confirmed', 'paid', ?, ?)`,
              [metadata.member_id, metadata.class_id, paymentIntentId, session.amount_total / 100]
            );

            // log activity
            await connection.execute(
              "INSERT INTO activity (member_id, activity_type, details) VALUES (?, 'booked_class', ?)",
              [metadata.member_id, metadata.class_name || 'Class']
            );

            console.log(`Class booking created for member ${metadata.member_id}, class ${metadata.class_id} (payment_intent: ${paymentIntentId})`);
          } else {
            console.log(`Booking already exists for member ${metadata.member_id}, class ${metadata.class_id}`);
          }

          await connection.commit();
        } catch (error) {
          await connection.rollback();
          throw error;
        } finally {
          connection.release();
        }
      }
      
      // Legacy support: invoice_id without type metadata
      else if (metadata.invoice_id) {
        await pool.execute(
          "UPDATE invoices SET status = 'paid', stripe_payment_intent_id = ?, paid_at = NOW() WHERE id = ?",
          [paymentIntentId, metadata.invoice_id]
        );
        console.log(`Invoice ${metadata.invoice_id} marked as paid (payment_intent: ${paymentIntentId})`);
      }
    } catch (error) {
      console.error('Failed to process webhook:', error);
      return res.status(500).json({ error: 'Database update failed' });
    }
  }

  res.json({ received: true });
});

// ── Error handler ──────────────────────────────────────────────────
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: 'The server could not complete that request.' });
});

app.listen(port, () => console.log(`Pulse Gym System running at http://localhost:${port}`));
