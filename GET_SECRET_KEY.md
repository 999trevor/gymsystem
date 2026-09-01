# 🔑 How to Get Your Stripe Secret Key

## You've provided:
✅ **Publishable key** (pk_test_...) - Got it!  
❌ **Secret key** (sk_test_...) - Still needed!

---

## 📍 Where to Find Your Secret Key

### Step-by-Step:

1. **Go to Stripe Dashboard**
   ```
   https://dashboard.stripe.com/test/apikeys
   ```

2. **Make sure you're in TEST mode**
   - Look at the top-right corner
   - Toggle should be on "Test mode"

3. **Find the "Standard keys" section**
   You'll see two keys:

   ```
   Publishable key    pk_test_51UAlF...    [Already copied ✅]
   
   Secret key         sk_test_•••••••••    [Click "Reveal test key"]
                                            👆 CLICK THIS!
   ```

4. **Click "Reveal test key"**
   - It will show a key starting with `sk_test_`
   - This is about 107 characters long
   - Copy the ENTIRE key

5. **The key should look like:**
   ```
   sk_test_51UAlF7GbdCeHEW9x....(many more characters)
   ```
   ⚠️ **NOT** `rk_test_...` (that's restricted key)
   ⚠️ **NOT** `pk_test_...` (that's publishable key)

---

## 🎯 What You Need to Send Me

Copy and paste the **Secret key** that starts with:
```
sk_test_
```

It should be the full key (about 107 characters).

---

## 🔒 Security Note

The secret key is sensitive, but since this is a **test key** (not live), it's safe to share for development purposes. 

For production, you'll get live keys starting with `sk_live_` and `pk_live_` which should NEVER be shared publicly.

---

## ❓ Why Do We Need Both Keys?

- **Publishable key (pk_test_)** - Used in frontend (member portal)
- **Secret key (sk_test_)** - Used in backend (server.js) to process payments

Both are required for the payment integration to work!
