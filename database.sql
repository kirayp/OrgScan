-- OrgScan schema and repeatable sample data.
-- Importing this file more than once does not remove existing records.

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(60) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  student_no VARCHAR(30) DEFAULT NULL,
  role ENUM('officer', 'student', 'adviser') NOT NULL,
  qr_token VARCHAR(64) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_qr_token (qr_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS events (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_name VARCHAR(150) NOT NULL,
  description TEXT DEFAULT NULL,
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  venue VARCHAR(150) NOT NULL,
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_events_created_by (created_by),
  CONSTRAINT fk_events_created_by FOREIGN KEY (created_by) REFERENCES users (id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  event_id INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  check_in_time DATETIME DEFAULT NULL,
  status ENUM('present', 'late', 'absent') NOT NULL DEFAULT 'present',
  PRIMARY KEY (id),
  UNIQUE KEY uq_attendance_event_student (event_id, student_id),
  KEY idx_attendance_student (student_id),
  CONSTRAINT fk_attendance_event FOREIGN KEY (event_id) REFERENCES events (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_attendance_student FOREIGN KEY (student_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fines (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id INT UNSIGNED NOT NULL,
  event_id INT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  reason VARCHAR(255) NOT NULL,
  payment_status ENUM('unpaid', 'paid', 'waived') NOT NULL DEFAULT 'unpaid',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_fines_absence (event_id, student_id, reason),
  KEY idx_fines_student (student_id),
  KEY idx_fines_event (event_id),
  CONSTRAINT fk_fines_student FOREIGN KEY (student_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_fines_event FOREIGN KEY (event_id) REFERENCES events (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Demo accounts (the displayed passwords are for local class demonstrations only).
INSERT IGNORE INTO users (id, username, password_hash, full_name, student_no, role, qr_token) VALUES
(1, 'officer1', '$2y$10$H99STjrmoekEfN1CTvRk/.IUzRkwTSQNfGSOPrR0RknkducRhou7W', 'Maria Santos', NULL, 'officer', NULL),
(2, 'adviser1', '$2y$10$UwFBOQJuJtWFf4mCtG5MJuBQHNtn7JdyJ2UZOZWMFR44LfgMgdjNC', 'Prof. Roberto Cruz', NULL, 'adviser', NULL),
(3, '2026-0001', '$2y$10$kfCQG498gSlwlTPzQNMHjurskWN0/uibvgki8i4wj1YmUSR5F7/wG', 'Rhyshane Payla', '2026-0001', 'student', NULL),
(4, '2026-0002', '$2y$10$kfCQG498gSlwlTPzQNMHjurskWN0/uibvgki8i4wj1YmUSR5F7/wG', 'Juan Dela Cruz', '2026-0002', 'student', NULL),
(5, '2026-0003', '$2y$10$kfCQG498gSlwlTPzQNMHjurskWN0/uibvgki8i4wj1YmUSR5F7/wG', 'Alyssa Reyes', '2026-0003', 'student', NULL);

INSERT IGNORE INTO events (id, event_name, description, event_date, start_time, end_time, venue, created_by) VALUES
(1, 'General Org Assembly', 'Annual student organization general assembly and orientation.', '2026-11-20', '08:00:00', '11:00:00', 'Main Auditorium', 1),
(2, 'Leadership & Ethics Seminar', 'Workshop on student leadership and accountability.', '2026-11-29', '08:00:00', '17:00:00', 'Covered Court', 1);

INSERT IGNORE INTO attendance (id, event_id, student_id, check_in_time, status) VALUES
(1, 1, 3, '2026-11-20 08:15:00', 'present'),
(2, 1, 4, '2026-11-20 08:25:00', 'present'),
(3, 1, 5, NULL, 'absent');

INSERT IGNORE INTO fines (id, student_id, event_id, amount, reason, payment_status) VALUES
(1, 5, 1, 50.00, 'Absent from General Org Assembly', 'unpaid'),
(2, 4, 1, 20.00, 'Late check-in penalty test record', 'paid');
