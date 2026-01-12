-- Quick fix: Create users table and update calls table
-- Run: mysql -u root -p voiceiq_db < database/fix_auth.sql

USE voiceiq_db;

-- Create users table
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
ALTER TABLE calls ADD COLUMN user_id INT NULL AFTER id;

-- Delete existing calls (they don't have user_id and won't work with new auth system)
DELETE FROM calls;

-- Make user_id NOT NULL
ALTER TABLE calls MODIFY COLUMN user_id INT NOT NULL;

-- Add foreign key
ALTER TABLE calls ADD CONSTRAINT calls_ibfk_1 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- Add index
CREATE INDEX idx_user ON calls(user_id);

SELECT 'Fixed! Users table created and calls table updated.' AS message;
