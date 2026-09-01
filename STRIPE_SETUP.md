# Stripe Payment Integration - Setup Guide

## ✅ What's Been Implemented

### Backend (server.js)
- ✅ Stripe SDK initialized with `STRIPE_SECRET_KEY`
- ✅ `GET /api/member/invoices` - Fetch member's invoices
- ✅ `POST /api/member/invoices/:id/checkout-session` - Create Stripe checkout session
- ✅ `POST /api/webhooks/stripe` - Webhook handler for payment completion
- ✅ Automatic Stripe customer creation and storage
- ✅ Invoice status update on successful payment

### Frontend (member-portal)
- ✅ Billing navigation item added to sidebar (between Feed and Membership)
- ✅ Billing view with invoice table
- ✅ "Pay Now" buttons for unpaid invoices
- ✅ Payment success/cancel URL handling
- ✅ Mobile-responsive billing table

### Database
- ✅ `members.stripe_customer_id` column added
- ✅ `invoices.stripe_payment_intent_id` column added

---

## 🔧 Setup Instructions

### Step 1: Get Stripe API Keys

1. Go to https://dashboard.stripe.com/register (create account if needed)
2. Switch to **Test Mode** (toggle in top-right corner)
3. Go to **Developers → API Keys**
4. Copy your keys:
   - **Publishable key** (starts with `pk_test_...`)
   - **Secret key** (starts with `sk_test_...`)

### Step 2: Update Environment Variables

Edit `/home/amazon-bernice/Desktop/gymsystem/.env`:

```bash
# Replace these with your actual Stripe test keys
STRIPE_SECRET_KEY=sk_test_YOUR_SECRET_KEY_HERE
STRIPE_PUBLISHABLE_KEY=pk_test_YOUR_PUBLISHABLE_KEY_HERE
STRIPE_WEBHOOK_SECRET=whsec_YOUR_WEBHOOK_SECRET_HERE
```

**Note:** For local testing, you can leave `STRIPE_WEBHOOK_SECRET` empty. The webhook will work in "test mode" without signature verification.

### Step 3: Restart the Server

```bash
# Stop the current server (Ctrl+C if running)
npm start
```

---

## 🧪 Testing the Payment Flow

### Test Scenario 1: Create and Pay an Invoice

#### As Admin:
1. Navigate to http://localhost:3000/login
2. Login with your admin account
3. Click **Billing** in the sidebar
4. Click **+ New invoice**
5. Fill in:
   - Select a member
   - Amount: `29.99`
   - Description: `Monthly membership - January 2026`
   - Due date: Pick any future date
6. Click **Create invoice**

#### As Member:
1. Open a new private/incognito window
2. Navigate to http://localhost:3000/member-login
3. Login with the member account you created the invoice for
4. Click **Billing** in the sidebar (💳 icon)
5. You should see the invoice with status "due" or "overdue"
6. Click **Pay Now** button
7. You'll be redirected to Stripe Checkout page

#### On Stripe Checkout:
1. Use test card: `4242 4242 4242 4242`
2. Expiry: Any future date (e.g., `12/28`)
3. CVC: Any 3 digits (e.g., `123`)
4. ZIP: Any 5 digits (e.g., `12345`)
5. Click **Pay**

#### After Payment:
1. You'll be redirected back to member portal
2. Green success toast: "Payment successful! Invoice marked as paid."
3. Invoice status should now show "✓ Paid" badge
4. Admin can verify in Billing module that invoice status is "paid"

---

## 🧪 Test Cards

Stripe provides test cards for different scenarios:

| Card Number | Scenario |
|-------------|----------|
| `4242 4242 4242 4242` | Success |
| `4000 0000 0000 0002` | Card declined |
| `4000 0000 0000 9995` | Insufficient funds |
| `4000 0025 0000 3155` | Requires authentication (3D Secure) |

All test cards:
- Use any future expiry date
- Use any 3-digit CVC
- Use any ZIP code

---

## 🔍 Verification Checklist

### Backend Verification
```bash
# Check server logs for:
# ✅ "Pulse Gym System running at http://localhost:3000"
# ✅ No Stripe initialization errors
# ✅ On payment: "Invoice X marked as paid (payment_intent: pi_...)"
```

### Database Verification
```sql
-- Check if customer ID was stored
SELECT id, full_name, stripe_customer_id FROM members WHERE stripe_customer_id IS NOT NULL;

-- Check if invoice was marked paid
SELECT id, description, status, stripe_payment_intent_id, paid_at 
FROM invoices WHERE status = 'paid';
```

### Stripe Dashboard Verification
1. Go to https://dashboard.stripe.com/test/payments
2. You should see the test payment
3. Click on it to see details (customer, amount, metadata)

---

## 🎨 Mobile Testing

The billing view is fully responsive:

### Desktop (> 680px)
- Full table with all columns visible
- Wide Pay Now buttons

### Mobile (< 680px)
- Horizontal scroll for table
- Compact layout
- Touch-friendly buttons

**Test on mobile:**
```bash
# Open Chrome DevTools (F12)
# Click "Toggle device toolbar" (Ctrl+Shift+M)
# Select iPhone or Android device
# Navigate to Billing view
```

---

## 🐛 Troubleshooting

### Issue: "Stripe is not defined" error
**Solution:** Make sure you restart the server after adding `STRIPE_SECRET_KEY` to `.env`

### Issue: Payment succeeds but invoice stays "due"
**Solution:** 
1. Check server logs for webhook errors
2. For production: Set up webhook endpoint in Stripe Dashboard
3. For local dev: Webhook works without signature verification

### Issue: "Invalid API key" error
**Solution:**
1. Verify `STRIPE_SECRET_KEY` starts with `sk_test_`
2. Make sure no extra spaces in `.env` file
3. Restart server after updating `.env`

### Issue: Can't find Billing view
**Solution:** Clear browser cache and refresh member portal

---

## 🚀 Production Deployment

### Additional Steps for Production:

1. **Use live Stripe keys**
   - Switch to Live mode in Stripe Dashboard
   - Replace test keys with live keys (start with `sk_live_` and `pk_live_`)

2. **Set up webhook endpoint**
   ```bash
   # In Stripe Dashboard:
   # Developers → Webhooks → Add endpoint
   # URL: https://yourdomain.com/api/webhooks/stripe
   # Events: checkout.session.completed
   # Copy the signing secret (whsec_...)
   # Add to .env as STRIPE_WEBHOOK_SECRET
   ```

3. **Test webhook locally with Stripe CLI** (optional)
   ```bash
   # Install Stripe CLI: https://stripe.com/docs/stripe-cli
   stripe login
   stripe listen --forward-to localhost:3000/api/webhooks/stripe
   # Copy the webhook secret and add to .env
   ```

4. **Update success/cancel URLs**
   - Currently uses `req.protocol` and `req.get('host')`
   - Verify these resolve correctly in production
   - Or hardcode: `https://yourdomain.com/member-portal?payment=success`

---

## 📋 Quick Test Script

```bash
# 1. Create test invoice as admin
curl -X POST http://localhost:3000/api/invoices \
  -H "Cookie: pulse_session=YOUR_ADMIN_SESSION" \
  -H "Content-Type: application/json" \
  -d '{"memberId":1,"amount":29.99,"description":"Test invoice","dueDate":"2026-02-01"}'

# 2. Get member invoices
curl http://localhost:3000/api/member/invoices \
  -H "Cookie: pulse_member_session=YOUR_MEMBER_SESSION"

# 3. Create checkout session
curl -X POST http://localhost:3000/api/member/invoices/1/checkout-session \
  -H "Cookie: pulse_member_session=YOUR_MEMBER_SESSION" \
  -H "Content-Type: application/json"
```

---

## ✨ Features Summary

### For Members:
- ✅ View all invoices (paid/due/overdue)
- ✅ One-click payment with Stripe Checkout
- ✅ Secure card processing (PCI compliant)
- ✅ Payment confirmation and redirect
- ✅ Mobile-friendly interface

### For Admins:
- ✅ Create invoices with custom amounts
- ✅ Track payment status in real-time
- ✅ Automatic payment reconciliation
- ✅ Stripe customer ID storage for repeat payments

### Technical:
- ✅ Webhook-based status updates (reliable)
- ✅ Payment intent tracking
- ✅ Error handling and validation
- ✅ No sensitive card data touches your server
- ✅ Test mode for safe development

---

## 🎯 Next Steps (Optional Enhancements)

1. **Email notifications** - Send receipt emails after payment
2. **Payment history** - Show past payments with download receipts
3. **Auto-invoicing** - Generate monthly recurring invoices
4. **Payment methods** - Save cards for future payments
5. **Refunds** - Allow admins to issue refunds from dashboard
6. **Payment plans** - Split large invoices into installments

---

Need help? Check the server logs or Stripe Dashboard for detailed error messages.
