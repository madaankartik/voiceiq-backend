-- Migration script to add authentication tables
-- Run this SQL in your MySQL database

USE voiceiq_db;

-- Create users table (if not exists)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email)
);

-- Add user_id to calls table (if column doesn't exist)
-- First, check if user_id column exists, if not add it
SET @col_exists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS 
  WHERE TABLE_SCHEMA = 'voiceiq_db' 
  AND TABLE_NAME = 'calls' 
  AND COLUMN_NAME = 'user_id');

SET @sql = IF(@col_exists = 0,
  'ALTER TABLE calls ADD COLUMN user_id INT NULL AFTER id',
  'SELECT "Column user_id already exists" AS message');

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Add foreign key constraint (only if user_id column exists and constraint doesn't exist)
SET @fk_exists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE 
  WHERE TABLE_SCHEMA = 'voiceiq_db' 
  AND TABLE_NAME = 'calls' 
  AND CONSTRAINT_NAME = 'calls_ibfk_1');

SET @sql2 = IF(@fk_exists = 0,
  'ALTER TABLE calls ADD CONSTRAINT calls_ibfk_1 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE',
  'SELECT "Foreign key constraint already exists" AS message');

PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

-- Add index on user_id (if doesn't exist)
SET @idx_exists = (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS 
  WHERE TABLE_SCHEMA = 'voiceiq_db' 
  AND TABLE_NAME = 'calls' 
  AND INDEX_NAME = 'idx_user');

SET @sql3 = IF(@idx_exists = 0,
  'CREATE INDEX idx_user ON calls(user_id)',
  'SELECT "Index idx_user already exists" AS message');

PREPARE stmt3 FROM @sql3;
EXECUTE stmt3;
DEALLOCATE PREPARE stmt3;

-- If there are existing calls without user_id, you might want to delete them
-- Or assign them to a default user. For MVP, we'll leave them as NULL for now.
-- Later calls will require user_id.

SELECT 'Migration complete! Users table created and user_id column added to calls table.' AS message;
