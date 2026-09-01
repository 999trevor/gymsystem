# 🐛 Debug: Invoices Not Showing in Member Portal

## Quick Diagnosis Steps

### Step 1: Verify Invoice Was Created

Open MySQL and check:

```sql
-- Check if invoice exists
SELECT * FROM invoices ORDER BY created_at DESC LIMIT 5;

-- Check invoice with member details
SELECT i.*, m.full_name, m.email 
FROM invoices i 
JOIN members m ON m.id = i.member_id 
ORDER BY i.created_at DESC 
LIMIT 5;
```

**What to check:**
- ✅ Invoice has `member_id` matching your test member
- ✅ Invoice `status` is 'due', 'overdue', or 'paid'
- ✅ `created_at` timestamp is recent

---

### Step 2: Check Member ID

```sql
-- Find your test member ID
SELECT id, full_name, email FROM members ORDER BY joined_at DESC LIMIT 5;

-- Check which member the invoice belongs to
SELECT i.id AS invoice_id, i.amount, i.description, 
       m.id AS member_id, m.full_name, m.email
FROM invoices i
JOIN members m ON m.id = i.member_id
ORDER BY i.created_at DESC LIMIT 5;
```

---

### Step 3: Test API Directly

```bash
# Get member session (login first, then check cookies)
# Replace YOUR_MEMBER_SESSION with actual session ID from browser cookies

curl http://localhost:3000/api/member/invoices \
  -H "Cookie: pulse_member_session=YOUR_MEMBER_SESSION"
```

Expected response:
```json
[
  {
    "id": 1,
    "amount": 29.99,
    "description": "Monthly membership",
    "status": "due",
    "stripe_payment_intent_id": null,
    "due_date": "2026-02-01",
    "paid_at": null,
    "created_at": "2026-09-01T..."
  }
]
```

---

### Step 4: Check Browser Console

1. Login as member
2. Click Billing
3. Open Developer Tools (F12)
4. Go to Console tab
5. Look for errors

Common errors:
- `401 Unauthorized` → Member not logged in
- `500 Server Error` → Check server logs
- Empty array `[]` → No invoices for this member

---

### Step 5: Check Server Logs

When you click Billing, server logs should show:
```
GET /api/member/invoices - 200
```

If you see:
- `401` → Authentication issue
- `500` → Database error (check terminal)
- Nothing → Route not being called

---

## 🔧 Common Issues & Fixes

### Issue 1: Wrong Member Logged In

**Problem:** Invoice created for Member A, but logged in as Member B

**Solution:**
```sql
-- Check which member is which
SELECT id, full_name, email FROM members;

-- Check invoice member_id
SELECT id, member_id, description FROM invoices;
```

Make sure you're logged in as the same member the invoice was created for!

---

### Issue 2: Invoice Status is NULL

**Problem:** Invoice `status` column is NULL instead of 'due'

**Solution:**
```sql
-- Fix existing invoices
UPDATE invoices SET status = 'due' WHERE status IS NULL;

-- Check the schema has default
SHOW CREATE TABLE invoices;
```

The schema should have: `status VARCHAR(20) DEFAULT 'due'`

---

### Issue 3: Member Not in Database

**Problem:** Creating invoice with non-existent member_id

**Solution:**
```sql
-- List all members
SELECT id, full_name FROM members;

-- Check invoice has valid member_id
SELECT i.id, i.member_id, m.full_name 
FROM invoices i 
LEFT JOIN members m ON m.id = i.member_id;
```

If `m.full_name` is NULL, the member doesn't exist!

---

### Issue 4: Member Auth Not Working

**Problem:** Member session expired or invalid

**Solution:**
1. Logout from member portal
2. Login again
3. Check browser cookies (F12 → Application → Cookies)
4. Should see `pulse_member_session` cookie

---

## 📝 Step-by-Step Test

### Complete Test Flow:

```bash
# 1. Check database
mysql -u root pulse_gym -e "SELECT id, full_name, email FROM members LIMIT 5;"

# 2. Note a member ID (e.g., id=1)

# 3. Create invoice via SQL (to be sure it works)
mysql -u root pulse_gym -e "
INSERT INTO invoices (member_id, amount, description, due_date, status) 
VALUES (1, 29.99, 'Test invoice', '2026-10-01', 'due');
"

# 4. Verify invoice created
mysql -u root pulse_gym -e "SELECT * FROM invoices ORDER BY created_at DESC LIMIT 1;"

# 5. Login as that member (id=1)
# Go to member portal → Billing

# 6. Should see the invoice!
```

---

## 🧪 Quick SQL Test Script

Run this to create a complete test scenario:

```sql
-- 1. Create a test member (if not exists)
INSERT IGNORE INTO members (full_name, email, membership_plan, status)
VALUES ('Test Member', 'test@gym.com', 'Monthly plan', 'active');

-- 2. Get the member ID
SET @member_id = (SELECT id FROM members WHERE email = 'test@gym.com');

-- 3. Create invoice for this member
INSERT INTO invoices (member_id, amount, description, due_date, status)
VALUES (@member_id, 29.99, 'Test Monthly Fee', '2026-10-01', 'due');

-- 4. Create auth credentials (password: test1234)
-- Note: You need to do this via signup page, not SQL

-- 5. Verify everything
SELECT 
    m.id as member_id,
    m.full_name,
    m.email,
    i.id as invoice_id,
    i.amount,
    i.status,
    i.due_date
FROM members m
JOIN invoices i ON i.member_id = m.id
WHERE m.email = 'test@gym.com';
```

---

## 🎯 Checklist

Before reporting a bug, verify:

- [ ] Invoice exists in database (`SELECT * FROM invoices`)
- [ ] Invoice has correct `member_id`
- [ ] Invoice `status` is not NULL
- [ ] Member exists (`SELECT * FROM members WHERE id = ?`)
- [ ] Member is logged in (check cookies)
- [ ] API route returns data (test with curl)
- [ ] Browser console shows no errors
- [ ] Server logs show no errors

---

## 💡 Quick Fix

If nothing works, try this:

```sql
-- 1. Find your member
SELECT id, full_name, email FROM members LIMIT 5;

-- 2. Delete old invoices
DELETE FROM invoices;

-- 3. Create new invoice (replace 1 with your member_id)
INSERT INTO invoices (member_id, amount, description, due_date, status)
VALUES (1, 29.99, 'Monthly Membership', '2026-10-01', 'due');

-- 4. Verify
SELECT * FROM invoices;

-- 5. Logout and login again in member portal
-- 6. Go to Billing view
```

---

Need more help? Share:
1. Output of: `SELECT * FROM invoices;`
2. Output of: `SELECT * FROM members;`
3. Browser console errors
4. Server terminal logs
