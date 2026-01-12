-- VoiceIQ Database Schema
-- Run this SQL in your MySQL database

-- Create database (if not exists)
CREATE DATABASE IF NOT EXISTS voiceiq_db;
USE voiceiq_db;

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email)
);

-- Main calls table
CREATE TABLE IF NOT EXISTS calls (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  filename VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255),
  file_path VARCHAR(500),
  file_size BIGINT,
  transcript TEXT,
  summary JSON,
  status ENUM('uploaded', 'transcribing', 'transcribed', 'processing', 'completed', 'failed') DEFAULT 'uploaded',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_status (status),
  INDEX idx_created (created_at),
  INDEX idx_user (user_id)
);

-- Questions/Templates table
CREATE TABLE IF NOT EXISTS questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_text TEXT NOT NULL,
  category VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Scores table (one row per question per call)
CREATE TABLE IF NOT EXISTS scores (
  id INT AUTO_INCREMENT PRIMARY KEY,
  call_id INT NOT NULL,
  question_id INT NOT NULL,
  score_value VARCHAR(50),
  reason TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (call_id) REFERENCES calls(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  UNIQUE KEY unique_call_question (call_id, question_id),
  INDEX idx_call (call_id)
);

-- Insert sample questions
INSERT INTO questions (question_text, category, is_active) VALUES
('Did the agent greet the customer properly?', 'Greeting', TRUE),
('Was the agent professional throughout the call?', 'Professionalism', TRUE),
('Did the agent address the customer\'s main concern?', 'Problem Solving', TRUE),
('Was the agent empathetic and understanding?', 'Empathy', TRUE),
('Did the agent provide clear next steps?', 'Follow-up', TRUE);

-- Verify tables were created
SELECT 'Database setup complete!' as message;
SELECT COUNT(*) as question_count FROM questions;
