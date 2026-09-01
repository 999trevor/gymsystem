-- Debug Script: Check why invoices aren't showing

-- 1. Check all members
SELECT 'ALL MEMBERS:' as info;
SELECT id, full_name, email, joined_at FROM members ORDER BY id;

-- 2. Check which members have login credentials
SELECT 'MEMBERS WITH LOGIN:' as info;
SELECT m.id, m.full_name, m.email, ma.email as auth_email
FROM members m
LEFT JOIN member_auth ma ON ma.member_id = m.id
ORDER BY m.id;

-- 3. Check all invoices
SELECT 'ALL INVOICES:' as info;
SELECT i.id, i.member_id, i.amount, i.description, i.status, i.due_date,
       m.full_name, m.email
FROM invoices i
JOIN members m ON m.id = i.member_id
ORDER BY i.created_at DESC;

-- 4. Check member_auth table
SELECT 'MEMBER AUTH TABLE:' as info;
SELECT member_id, email FROM member_auth ORDER BY member_id;

-- 5. Find mismatches
SELECT 'POTENTIAL ISSUES:' as info;
SELECT 
    m.id as member_id,
    m.full_name,
    m.email as member_email,
    ma.email as auth_email,
    CASE 
        WHEN ma.member_id IS NULL THEN 'NO LOGIN CREDENTIALS'
        WHEN m.email != ma.email THEN 'EMAIL MISMATCH'
        ELSE 'OK'
    END as status
FROM members m
LEFT JOIN member_auth ma ON ma.member_id = m.id
ORDER BY m.id;

