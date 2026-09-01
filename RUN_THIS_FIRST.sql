-- ========================================
-- RUN THIS FIRST! 
-- Copy and paste into MySQL
-- ========================================

USE pulse_gym;

-- 1. Add price column to classes table
ALTER TABLE classes ADD COLUMN IF NOT EXISTS price DECIMAL(10,2) DEFAULT 15.00 AFTER capacity;

-- 2. Add payment tracking to bookings table  
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT 'pending' AFTER status;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS stripe_payment_intent_id VARCHAR(255) AFTER payment_status;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS amount_paid DECIMAL(10,2) AFTER stripe_payment_intent_id;

-- 3. Set default prices for all classes
UPDATE classes SET price = 15.00 WHERE price IS NULL OR price = 0;

-- 4. Set custom prices by category (optional)
UPDATE classes SET price = 20.00 WHERE category = 'HIIT';
UPDATE classes SET price = 15.00 WHERE category = 'Yoga';
UPDATE classes SET price = 25.00 WHERE category = 'Boxing';

-- 5. Verify the changes
SELECT '=== CLASSES WITH PRICES ===' as info;
SELECT id, class_name, category, price, capacity FROM classes;

SELECT '=== BOOKINGS TABLE STRUCTURE ===' as info;
DESCRIBE bookings;

SELECT 'SUCCESS! Now restart your server with: node server.js' as message;
