# 🔍 Debugging Announcements Not Showing

## Quick Diagnostic

Run these SQL queries to check:

```sql
-- 1. Check if announcement was created
SELECT * FROM announcements ORDER BY created_at DESC LIMIT 5;

-- 2. Check if user_id exists in users table
SELECT a.id, a.title, a.user_id, u.full_name 
FROM announcements a
LEFT JOIN users u ON u.id = a.user_id
ORDER BY a.created_at DESC
LIMIT 5;

-- 3. Check the tables exist
SHOW TABLES LIKE '%announcement%';

-- 4. Check announcement_reads table
DESCRIBE announcement_reads;

-- 5. Check announcement_likes table  
DESCRIBE announcement_likes;

-- 6. Check announcement_comments table
DESCRIBE announcement_comments;
```

## Common Issues

### Issue 1: Missing Support Tables
If you see errors about missing tables, run this:

```sql
CREATE TABLE IF NOT EXISTS announcement_likes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  announcement_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_like (announcement_id, member_id),
  FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS announcement_comments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  announcement_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS announcement_reads (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  announcement_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_read (announcement_id, member_id),
  FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
);
```

### Issue 2: user_id Doesn't Match
Check if the admin user exists:

```sql
SELECT id, full_name, email FROM users LIMIT 5;
```

If you created announcement with wrong user_id, fix it:

```sql
-- Get first admin user
SELECT id FROM users LIMIT 1;

-- Update announcements to use that admin
UPDATE announcements SET user_id = (SELECT id FROM users LIMIT 1);
```

### Issue 3: Browser/API Not Loading
Check browser console:
1. Open member portal
2. Press F12
3. Go to Console tab
4. Look for errors
5. Go to Network tab
6. Refresh page
7. Look for `/api/member/feed` request
8. Check if it returns data

## Test Announcement

Create a test announcement via SQL:

```sql
-- Get admin user ID
SET @admin_id = (SELECT id FROM users LIMIT 1);

-- Create test announcement
INSERT INTO announcements (user_id, type, title, body, pinned)
VALUES (@admin_id, 'announcement', 'Test Announcement', 'This is a test to check if announcements work', 1);

-- Verify
SELECT * FROM announcements ORDER BY created_at DESC LIMIT 1;
```

Then refresh member portal Feed tab.

## Expected Behavior

When member goes to Feed tab:
1. Frontend calls: `GET /api/member/feed`
2. Server returns JSON array of announcements
3. Frontend renders them in the feed

If nothing shows:
- Check if array is empty: `[]`
- Check for errors in response
- Check browser console for JS errors

