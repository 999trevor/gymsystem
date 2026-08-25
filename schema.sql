CREATE DATABASE IF NOT EXISTS pulse_gym;
USE pulse_gym;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash CHAR(128) NOT NULL,
  password_salt CHAR(32) NOT NULL,
  role ENUM('owner', 'staff') NOT NULL DEFAULT 'owner',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(64) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sessions_expires_at (expires_at)
);

CREATE TABLE IF NOT EXISTS members (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NULL,
  membership_plan VARCHAR(80) NOT NULL DEFAULT 'Monthly plan',
  status ENUM('active', 'paused', 'cancelled') NOT NULL DEFAULT 'active',
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_members_status (status)
);

CREATE TABLE IF NOT EXISTS classes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  class_name VARCHAR(120) NOT NULL,
  category VARCHAR(80) NOT NULL,
  studio VARCHAR(120) NOT NULL,
  starts_at DATETIME NOT NULL,
  capacity SMALLINT UNSIGNED NOT NULL DEFAULT 20,
  PRIMARY KEY (id),
  INDEX idx_classes_starts_at (starts_at)
);

CREATE TABLE IF NOT EXISTS check_ins (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT UNSIGNED NOT NULL,
  checked_in_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  location VARCHAR(120) NOT NULL DEFAULT 'Main entrance',
  PRIMARY KEY (id),
  CONSTRAINT fk_check_ins_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_check_ins_checked_in_at (checked_in_at)
);

CREATE TABLE IF NOT EXISTS invoices (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  description VARCHAR(190) NOT NULL,
  status ENUM('paid', 'due', 'overdue') NOT NULL DEFAULT 'due',
  due_date DATE NOT NULL,
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_invoices_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_invoices_status (status),
  INDEX idx_invoices_created_at (created_at)
);

CREATE TABLE IF NOT EXISTS activity (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT UNSIGNED NULL,
  activity_type ENUM('joined', 'checked_in', 'booked_class') NOT NULL,
  details VARCHAR(190) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_activity_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE SET NULL,
  INDEX idx_activity_created_at (created_at)
);

INSERT INTO members (full_name, email, membership_plan)
SELECT 'Jordan Davis', 'jordan@example.com', 'Monthly plan'
WHERE NOT EXISTS (SELECT 1 FROM members WHERE full_name = 'Jordan Davis');

INSERT INTO members (full_name, email, membership_plan)
SELECT 'Leah Wong', 'leah@example.com', 'Annual plan'
WHERE NOT EXISTS (SELECT 1 FROM members WHERE full_name = 'Leah Wong');

INSERT INTO members (full_name, email, membership_plan)
SELECT 'Marcus King', 'marcus@example.com', 'Monthly plan'
WHERE NOT EXISTS (SELECT 1 FROM members WHERE full_name = 'Marcus King');

INSERT INTO members (full_name, email, membership_plan)
SELECT 'Sam Rivera', 'sam@example.com', 'Annual plan'
WHERE NOT EXISTS (SELECT 1 FROM members WHERE full_name = 'Sam Rivera');

INSERT INTO classes (class_name, category, studio, starts_at, capacity)
SELECT 'Morning Flow', 'Yoga', 'Studio A', CONCAT(CURDATE(), ' 06:30:00'), 20
WHERE NOT EXISTS (SELECT 1 FROM classes WHERE class_name = 'Morning Flow' AND DATE(starts_at) = CURDATE());

INSERT INTO classes (class_name, category, studio, starts_at, capacity)
SELECT 'HIIT Express', 'HIIT', 'Studio B', CONCAT(CURDATE(), ' 08:00:00'), 15
WHERE NOT EXISTS (SELECT 1 FROM classes WHERE class_name = 'HIIT Express' AND DATE(starts_at) = CURDATE());

INSERT INTO classes (class_name, category, studio, starts_at, capacity)
SELECT 'Strength Lab', 'Strength', 'Main floor', CONCAT(CURDATE(), ' 12:30:00'), 12
WHERE NOT EXISTS (SELECT 1 FROM classes WHERE class_name = 'Strength Lab' AND DATE(starts_at) = CURDATE());

INSERT INTO classes (class_name, category, studio, starts_at, capacity)
SELECT 'Box & Burn', 'Boxing', 'Studio B', CONCAT(CURDATE(), ' 17:30:00'), 18
WHERE NOT EXISTS (SELECT 1 FROM classes WHERE class_name = 'Box & Burn' AND DATE(starts_at) = CURDATE());

-- Member portal tables
CREATE TABLE IF NOT EXISTS member_auth (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT UNSIGNED NOT NULL UNIQUE,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash CHAR(128) NOT NULL,
  password_salt CHAR(32) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_member_auth_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS member_sessions (
  id CHAR(64) NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_member_sessions_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_member_sessions_expires (expires_at)
);

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_id INT UNSIGNED NOT NULL,
  class_id INT UNSIGNED NOT NULL,
  booked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('confirmed','cancelled') NOT NULL DEFAULT 'confirmed',
  PRIMARY KEY (id),
  UNIQUE KEY uq_booking (member_id, class_id),
  CONSTRAINT fk_bookings_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  CONSTRAINT fk_bookings_class  FOREIGN KEY (class_id)  REFERENCES classes(id)  ON DELETE CASCADE,
  INDEX idx_bookings_class (class_id)
);

-- Communication tables
CREATE TABLE IF NOT EXISTS announcements (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  type ENUM('announcement','class','promotion','reminder') NOT NULL DEFAULT 'announcement',
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  class_id INT UNSIGNED NULL,
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_ann_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ann_class FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE SET NULL,
  INDEX idx_ann_created (created_at)
);

CREATE TABLE IF NOT EXISTS announcement_likes (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  announcement_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_like (announcement_id, member_id),
  CONSTRAINT fk_like_ann FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  CONSTRAINT fk_like_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS announcement_comments (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  announcement_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  body VARCHAR(500) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT fk_comment_ann FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  CONSTRAINT fk_comment_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE,
  INDEX idx_comment_ann (announcement_id)
);

CREATE TABLE IF NOT EXISTS announcement_reads (
  announcement_id INT UNSIGNED NOT NULL,
  member_id INT UNSIGNED NOT NULL,
  read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (announcement_id, member_id),
  CONSTRAINT fk_read_ann FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
  CONSTRAINT fk_read_member FOREIGN KEY (member_id) REFERENCES members(id) ON DELETE CASCADE
);
