-- Yoru Stories database schema (MySQL 8 / MariaDB 10.5+).
-- `npm run migrate` applies this automatically.

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username      VARCHAR(32)  NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TIMESTAMP    NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per save slot per user. Slot "system" holds read lines, endings and unlocked chapters.
CREATE TABLE IF NOT EXISTS saves (
  user_id    INT UNSIGNED NOT NULL,
  slot       VARCHAR(32)  NOT NULL,
  updated_at BIGINT       NOT NULL,           -- client timestamp (ms) used for "newest wins"
  data       MEDIUMTEXT   NOT NULL,           -- JSON
  stored_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, slot),
  CONSTRAINT fk_saves_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
