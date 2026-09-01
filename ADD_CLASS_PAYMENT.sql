-- Add payment to class booking system

-- 1. Add price column to classes table
ALTER TABLE classes ADD COLUMN price DECIMAL(10,2) DEFAULT 15.00 AFTER capacity;

-- 2. Set prices for existing classes
UPDATE classes SET price = 15.00 WHERE price IS NULL;

-- 3. Add payment_status to bookings
ALTER TABLE bookings ADD COLUMN payment_status VARCHAR(20) DEFAULT 'pending' AFTER status;
ALTER TABLE bookings ADD COLUMN stripe_payment_intent_id VARCHAR(255) AFTER payment_status;
ALTER TABLE bookings ADD COLUMN amount_paid DECIMAL(10,2) AFTER stripe_payment_intent_id;

-- 4. Verify changes
DESCRIBE classes;
DESCRIBE bookings;

-- 5. Sample: Update class prices
UPDATE classes SET price = 20.00 WHERE category = 'HIIT';
UPDATE classes SET price = 15.00 WHERE category = 'Yoga';
UPDATE classes SET price = 25.00 WHERE category = 'Boxing';

SELECT id, class_name, category, price FROM classes;

