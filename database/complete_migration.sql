-- Complete migration: Add authentication to existing database
-- Run: mysql -u root -p voiceiq_db < database/complete_migration.sql

USE voiceiq_db;

-- Step 1: Create users table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email)
);

-- Step 2: Check if calls table has user_id column
-- If not, add it (nullable first to handle existing data)
SET @col_exists = 0;
SELECT COUNT(*) INTO @col_exists 
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_SCHEMA = 'voiceiq_db' 
AND TABLE_NAME = 'calls' 
AND COLUMN_NAME = 'user_id';

-- Add user_id column if it doesn't exist
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE calls ADD COLUMN user_id INT NULL AFTER id',
  'SELECT "Column user_id already exists" AS message');

SET @sql = IF(@col_exists = 0,
  CONCAT('ALTER TABLE calls ADD COLUMN user_id INT NULL AFTER id'),
  'SELECT "user_id column already exists"');

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Step 3: Delete existing calls (since they don't have user_id and new system requires it)
-- This is needed because user_id will be NOT NULL in new system
DELETE FROM calls;

-- Step 4: Modify user_id to NOT NULL (now that table is empty or we want to enforce it)
ALTER TABLE calls MODIFY COLUMN user_id INT NOT NULL;

-- Step 5: Add foreign key constraint
SET @fk_exists = 0;
SELECT COUNT(*) INTO @fk_exists 
FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE 
WHERE TABLE_SCHEMA = 'voiceiq_db' 
AND TABLE_NAME = 'calls' 
AND CONSTRAINT_NAME = 'calls_ibfk_1';

SET @sql2 = IF(@fk_exists = 0,
  'ALTER TABLE calls ADD CONSTRAINT calls_ibfk_1 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE',
  'SELECT "Foreign key already exists"');

PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

-- Step 6: Add index on user_id
CREATE INDEX IF NOT EXISTS idx_user ON calls(user_id);

SELECT 'Migration complete! Users table created and calls table updated.' AS message;
