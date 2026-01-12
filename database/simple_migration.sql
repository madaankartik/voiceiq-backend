-- Simple migration: Add authentication
-- Run: mysql -u root -p < database/simple_migration.sql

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

-- For existing calls table, we need to handle it carefully
-- Option 1: If you don't have important data, drop and recreate
-- Option 2: Add user_id column (will need to delete existing calls or assign to a user)

-- Add user_id column to calls (if calls table exists)
ALTER TABLE calls ADD COLUMN user_id INT NULL AFTER id;

-- Add foreign key (this might fail if there are existing calls - delete them first if needed)
-- ALTER TABLE calls ADD CONSTRAINT calls_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;

-- Add index
CREATE INDEX idx_user ON calls(user_id);

-- Note: Existing calls will have user_id = NULL
-- New calls will require user_id (enforced by application code)
-- You may want to delete existing calls: DELETE FROM calls;
