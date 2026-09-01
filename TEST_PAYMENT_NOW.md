# 🎉 Ready to Test Payments!

## ✅ Stripe Keys Configured

Your `.env` file now has:
- ✅ Secret key: `sk_test_51UAlF7...`
- ✅ Publishable key: `pk_test_51UAlF7...`
- ✅ System is ready!

---

## 🚀 Quick Test (5 minutes)

### Step 1: Start the Server

```bash
cd /home/amazon-bernice/Desktop/gymsystem
npm start
```

**Expected output:**
```
Pulse Gym System running at http://localhost:3000
```

### Step 2: Create an Invoice (As Admin)

1. Open browser: http://localhost:3000/login
2. Login with your admin account
3. Click **Billing** in the sidebar
4. Click **+ Create invoice** button
5. Fill in:
   - Select a member
   - Amount: `29.99`
   - Due date: Pick tomorrow
6. Click **Create invoice**

✅ Invoice should appear in the list with status "due"

### Step 3: Pay the Invoice (As Member)

1. Open **new incognito/private window**
2. Go to: http://localhost:3000/member-login
3. Login with the member account (the one you created invoice for)
4. Click **Billing** in the sidebar (💳 icon)
5. You should see the invoice with **Pay Now** button
6. Click **Pay Now**

### Step 4: Complete Payment on Stripe

You'll be redirected to Stripe Checkout page.

**Use this test card:**
```
Card number:  4242 4242 4242 4242
Expiry:       12/28 (any future date)
CVC:          123 (any 3 digits)
ZIP:          12345 (any 5 digits)
Name:         Test User (any name)
```

Click **Pay** button

### Step 5: Verify Success

After payment:
1. You'll be redirected back to member portal
2. Green toast message: "Payment successful! Invoice marked as paid."
3. Invoice status changes to **"✓ Paid"**
4. Check admin dashboard - invoice should show as paid

---

## 🧪 More Test Cards

| Card Number | Result |
|------------|---------|
| `4242 4242 4242 4242` | ✅ Payment succeeds |
| `4000 0000 0000 0002` | ❌ Card declined |
| `4000 0000 0000 9995` | ❌ Insufficient funds |
| `4000 0025 0000 3155` | 🔐 Requires 3D Secure |

---

## 📱 Test on Mobile

After payments work:

1. Open Chrome DevTools: **F12**
2. Toggle device toolbar: **Ctrl+Shift+M**
3. Select **iPhone SE** or **iPhone 14 Pro**
4. Navigate through:
   - Landing page
   - Login (admin)
   - Admin dashboard (test hamburger menu)
   - Member portal
   - Billing view

**Check for:**
- ✅ No horizontal scroll
- ✅ All buttons are tappable
- ✅ Tables scroll horizontally
- ✅ Payment flow works on mobile

---

## 🔍 Verify in Stripe Dashboard

1. Go to: https://dashboard.stripe.com/test/payments
2. You should see your test payment
3. Click on it to see details:
   - Amount: $29.99
   - Status: Succeeded
   - Customer information
   - Invoice metadata

---

## 🐛 Troubleshooting

### Issue: "Stripe is not defined"
**Solution:** Restart the server
```bash
# Stop server (Ctrl+C)
npm start
```

### Issue: Payment succeeds but invoice stays "due"
**Solution:** Check server logs for webhook processing
```bash
# Look for this in terminal:
Invoice X marked as paid (payment_intent: pi_...)
```

### Issue: Can't see Billing view
**Solution:** Hard refresh browser
```bash
Ctrl + Shift + R
```

### Issue: Member portal shows error
**Solution:** Make sure member is logged in (check incognito window)

---

## ✅ Success Checklist

Complete this checklist:

- [ ] Server starts without errors
- [ ] Admin can create invoice
- [ ] Member sees invoice in Billing view
- [ ] Pay Now button works
- [ ] Stripe checkout page opens
- [ ] Test card payment succeeds
- [ ] Redirected back to portal
- [ ] Success toast appears
- [ ] Invoice status shows "✓ Paid"
- [ ] Admin sees updated status
- [ ] Payment appears in Stripe dashboard

---

## 🎊 Next Steps

Once testing is complete:

1. **Test mobile responsiveness**
   - Use Chrome DevTools device mode
   - Test on real phone if available

2. **Test all pages**
   - Landing page
   - Auth pages
   - Admin dashboard
   - Member portal
   - All views

3. **Production deployment**
   - Get live Stripe keys
   - Set up webhook endpoint
   - Deploy to server
   - Test with small real payment

---

## 💡 Quick Commands

```bash
# Start server
npm start

# Check if server is running
curl http://localhost:3000/api/health

# View Stripe keys (verify they're set)
cat .env | grep STRIPE

# Check server logs
# Look in terminal where server is running
```

---

## 🎯 Expected Flow

```
Admin creates invoice
       ↓
Member sees invoice
       ↓
Member clicks Pay Now
       ↓
Redirects to Stripe Checkout
       ↓
Member enters card 4242...
       ↓
Payment processes
       ↓
Stripe sends webhook to server
       ↓
Server updates invoice status
       ↓
Member redirected back
       ↓
Success! Invoice marked paid
```

---

**Ready?** Open terminal and run `npm start`! 🚀
