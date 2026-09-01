-- FIX INVOICE MISMATCH
-- Run these commands to diagnose and fix

-- 1. Show all members with their IDs
SELECT 'MEMBERS:' as info;
SELECT id, full_name, email FROM members ORDER BY id;

-- 2. Show members who can login
SELECT 'MEMBERS WITH LOGIN:' as info;
SELECT m.id, m.full_name, m.email
FROM members m
JOIN member_auth ma ON ma.member_id = m.id
ORDER BY m.id;

-- 3. Show all invoices
SELECT 'INVOICES:' as info;
SELECT i.id as invoice_id, i.member_id, i.amount, i.description, 
       m.full_name as member_name, m.email
FROM invoices i
JOIN members m ON m.id = i.member_id
ORDER BY i.created_at DESC;

-- 4. Find the mismatch
SELECT 'PROBLEM:' as info;
SELECT 
    'Invoice created for member_id=' || i.member_id as issue,
    'But you are logged in as different member!' as problem
FROM invoices i
WHERE NOT EXISTS (
    SELECT 1 FROM member_auth ma 
    WHERE ma.member_id = i.member_id
);

