# 💳 Class Payment Integration Guide

## ✅ What Was Done

### 1. Database Changes
Added payment support to classes and bookings tables:

```sql
-- Classes now have prices
ALTER TABLE classes ADD COLUMN price DECIMAL(10,2) DEFAULT 15.00;

-- Bookings track payment status
ALTER TABLE bookings ADD COLUMN payment_status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE bookings ADD COLUMN stripe_payment_intent_id VARCHAR(255);
ALTER TABLE bookings ADD COLUMN amount_paid DECIMAL(10,2);
```

### 2. Server Changes (`server.js`)

**Modified Booking Endpoint** (`POST /api/member/bookings`)
- **Before:** Created booking immediately
- **After:** Creates Stripe checkout session and returns URL
- Payment required before booking is confirmed

**Updated Stripe Webhook** (`POST /api/webhooks/stripe`)
- Now handles both invoice payments AND class booking payments
- Uses `metadata.type` to distinguish:
  - `type: 'invoice'` → Updates invoice status
  - `type: 'class_booking'` → Creates booking after payment

**Updated Classes API** (`GET /api/member/classes`)
- Now includes `price` field in response

### 3. Frontend Changes (`member-portal.js`)

**Updated `bookClass()` function**
- Now redirects to Stripe checkout instead of booking directly
- Button text: "Processing…" → Redirects to Stripe

**Added Stripe redirect handler**
- Shows success toast when returning from payment
- Shows cancel toast if payment was cancelled

**Updated class card UI**
- Displays class price in green: `$15.00`

---

## 🚀 Setup Instructions

### Step 1: Run the SQL
Open your MySQL client and run:

```bash
mysql -u root pulse_gym
```

Then paste this SQL:

```sql
-- 1. Add price column to classes
ALTER TABLE classes ADD COLUMN price DECIMAL(10,2) DEFAULT 15.00 AFTER capacity;

-- 2. Set default prices
UPDATE classes SET price = 15.00 WHERE price IS NULL;

-- 3. Add payment fields to bookings
ALTER TABLE bookings ADD COLUMN payment_status VARCHAR(20) DEFAULT 'pending' AFTER status;
ALTER TABLE bookings ADD COLUMN stripe_payment_intent_id VARCHAR(255) AFTER payment_status;
ALTER TABLE bookings ADD COLUMN amount_paid DECIMAL(10,2) AFTER stripe_payment_intent_id;

-- 4. Set custom prices by category (optional)
UPDATE classes SET price = 20.00 WHERE category = 'HIIT';
UPDATE classes SET price = 15.00 WHERE category = 'Yoga';
UPDATE classes SET price = 25.00 WHERE category = 'Boxing';

-- 5. Verify
SELECT id, class_name, category, price FROM classes;
DESCRIBE bookings;
```

### Step 2: Restart Your Server
```bash
# Stop the current server (Ctrl+C)
# Then restart:
node server.js
```

### Step 3: Test the Flow

1. **Login as a member**
   - Go to: `http://localhost:3000/member-auth.html`

2. **Navigate to Classes**
   - Click "Classes" in the sidebar
   - You should see classes with prices (e.g., "$15.00")

3. **Book a class**
   - Click "Book" on any available class
   - You'll be redirected to Stripe checkout
   - Use test card: `4242 4242 4242 4242`
   - Any future expiry date (e.g., 12/28)
   - Any CVC (e.g., 123)

4. **Complete payment**
   - Click "Pay"
   - You'll be redirected back to member portal
   - See success message: "Class booked successfully! Payment confirmed."
   - Class now shows "Booked ✓"

---

## 🎯 How It Works

### Payment Flow

```
Member clicks "Book"
         ↓
Server creates Stripe checkout session
         ↓
Member redirected to Stripe
         ↓
Member enters card details & pays
         ↓
Stripe sends webhook to server
         ↓
Server creates booking with payment_status='paid'
         ↓
Member redirected back with success message
         ↓
Member sees "Booked ✓" status
```

### Key Points

1. **No booking until payment**
   - Booking is NOT created until payment succeeds
   - Prevents unpaid bookings

2. **Webhook confirms booking**
   - Stripe webhook (`/api/webhooks/stripe`) creates the booking
   - Happens automatically after payment

3. **Price from database**
   - Each class has its own price
   - Set in admin or via SQL

4. **Duplicate prevention**
   - Webhook checks if booking already exists
   - Prevents double-booking from duplicate webhooks

---

## 💰 Setting Class Prices

### Via SQL
```sql
-- Set price for specific class
UPDATE classes SET price = 25.00 WHERE id = 1;

-- Set price by category
UPDATE classes SET price = 20.00 WHERE category = 'HIIT';

-- Set price for all classes
UPDATE classes SET price = 15.00;
```

### Via Admin Panel (future)
You could add a price field to your admin class creation form.

---

## 🧪 Testing

### Test Cards (Stripe)
- **Success:** `4242 4242 4242 4242`
- **Decline:** `4000 0000 0000 0002`
- **Auth required:** `4000 0025 0000 3155`

All test cards:
- Expiry: Any future date
- CVC: Any 3 digits
- ZIP: Any 5 digits

### Test Webhooks Locally

If testing webhooks locally, you need Stripe CLI:

```bash
# Install Stripe CLI
# Then forward webhooks to local server:
stripe listen --forward-to localhost:3000/api/webhooks/stripe

# This will output a webhook signing secret
# Add it to your .env:
STRIPE_WEBHOOK_SECRET=whsec_xxxxx
```

---

## 🔍 Troubleshooting

### Class doesn't show price
- Check SQL: `SELECT price FROM classes WHERE id = 1;`
- Make sure you ran the ALTER TABLE command
- Restart server after SQL changes

### Booking not created after payment
- Check server console for webhook logs
- Verify webhook endpoint is accessible
- Check that metadata is correct in checkout session
- Look for: `Class booking created for member X`

### Payment succeeds but no success message
- Check browser console for JavaScript errors
- Verify success_url includes `?booking_success=true`
- Check that URL query params are being read

### Member redirected but booking doesn't appear
- Webhook might not have fired yet (async)
- Refresh the page to see updated bookings
- Check server logs for webhook processing

---

## 📊 Database Queries

### Check bookings with payment info
```sql
SELECT 
  b.id,
  m.full_name as member,
  c.class_name,
  b.status,
  b.payment_status,
  b.amount_paid,
  b.created_at
FROM bookings b
JOIN members m ON m.id = b.member_id
JOIN classes c ON c.id = b.class_id
ORDER BY b.created_at DESC
LIMIT 10;
```

### Total revenue from class bookings
```sql
SELECT 
  SUM(amount_paid) as total_revenue,
  COUNT(*) as paid_bookings
FROM bookings
WHERE payment_status = 'paid';
```

### Revenue by class
```sql
SELECT 
  c.class_name,
  c.category,
  COUNT(b.id) as bookings,
  SUM(b.amount_paid) as revenue
FROM classes c
LEFT JOIN bookings b ON b.class_id = c.id AND b.payment_status = 'paid'
GROUP BY c.id
ORDER BY revenue DESC;
```

---

## 🎉 Success Checklist

- [ ] SQL executed successfully
- [ ] Server restarted
- [ ] Classes show prices in UI
- [ ] Clicking "Book" redirects to Stripe
- [ ] Test payment completes successfully
- [ ] Redirected back with success message
- [ ] Class shows "Booked ✓" status
- [ ] Booking appears in database with payment info

---

## 🚨 Important Notes

1. **Stripe Test Mode**
   - You're using test keys (pk_test_, sk_test_)
   - Only test cards work
   - No real money is charged

2. **Production Checklist**
   - Replace with live Stripe keys
   - Set up webhook endpoint in Stripe dashboard
   - Add webhook signing secret to production .env
   - Test with real (low-value) transactions first

3. **Webhook Security**
   - Webhook secret prevents unauthorized requests
   - Without it, anyone could fake bookings
   - Always verify webhook signatures in production

---

## 📞 Need Help?

Common issues and solutions:

**"Class price not set" error**
→ Run: `UPDATE classes SET price = 15.00 WHERE price IS NULL;`

**Webhook not firing**
→ Use Stripe CLI to forward webhooks locally

**Payment succeeds but no booking**
→ Check server logs for webhook processing errors

**Price not showing in UI**
→ Hard refresh browser (Ctrl+Shift+R) to clear cache
