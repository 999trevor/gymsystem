-- Fix Announcements Not Showing

-- 1. Ensure support tables exist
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

-- 2. Check if announcements exist
SELECT 'Checking announcements...' as status;
SELECT COUNT(*) as announcement_count FROM announcements;

-- 3. Check if user_id is valid
SELECT 'Checking user_id validity...' as status;
SELECT a.id, a.title, a.user_id, u.full_name as author
FROM announcements a
LEFT JOIN users u ON u.id = a.user_id
ORDER BY a.created_at DESC
LIMIT 5;

-- 4. If no admin found, update to first admin user
UPDATE announcements 
SET user_id = (SELECT id FROM users LIMIT 1)
WHERE user_id IS NULL OR user_id NOT IN (SELECT id FROM users);

-- 5. Create a test announcement if none exist
SET @admin_id = (SELECT id FROM users LIMIT 1);
SET @count = (SELECT COUNT(*) FROM announcements);

INSERT INTO announcements (user_id, type, title, body, pinned)
SELECT @admin_id, 'announcement', 'Welcome to Pulse Gym!', 'Check this feed regularly for gym updates, class changes, and special events.', 1
WHERE @count = 0;

-- 6. Verify
SELECT 'Verification:' as status;
SELECT 
    a.id, 
    a.type,
    a.title, 
    LEFT(a.body, 50) as body_preview,
    a.pinned,
    u.full_name as author,
    a.created_at
FROM announcements a
JOIN users u ON u.id = a.user_id
ORDER BY a.created_at DESC
LIMIT 5;

SELECT 'Done! Check member portal Feed tab now.' as message;
