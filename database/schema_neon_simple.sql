-- VoiceIQ Database Schema for Neon PostgreSQL
-- Run each section separately if needed

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_email ON users(email);

-- Calls status type
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'call_status') THEN
    CREATE TYPE call_status AS ENUM ('uploaded', 'transcribing', 'transcribed', 'processing', 'completed', 'failed');
  END IF;
END $$;

-- Main calls table
CREATE TABLE IF NOT EXISTS calls (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  user_id INTEGER NOT NULL,
  filename VARCHAR(255) NOT NULL,
  original_filename VARCHAR(255),
  file_path VARCHAR(500),
  file_size BIGINT,
  transcript TEXT,
  summary JSONB,
  status call_status DEFAULT 'uploaded',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_status ON calls(status);
CREATE INDEX IF NOT EXISTS idx_created ON calls(created_at);
CREATE INDEX IF NOT EXISTS idx_user ON calls(user_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for users table
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Trigger for calls table
DROP TRIGGER IF EXISTS update_calls_updated_at ON calls;
CREATE TRIGGER update_calls_updated_at BEFORE UPDATE ON calls
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Questions/Templates table
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  question_text TEXT NOT NULL,
  category VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Scores table (one row per question per call)
CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  call_id INTEGER NOT NULL,
  question_id INTEGER NOT NULL,
  score_value VARCHAR(50),
  reason TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (call_id) REFERENCES calls(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  UNIQUE (call_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_call ON scores(call_id);

-- Insert sample questions (only if they don't exist)
INSERT INTO questions (question_text, category, is_active)
SELECT * FROM (VALUES
  ('Did the agent greet the customer properly?', 'Greeting', TRUE),
  ('Was the agent professional throughout the call?', 'Professionalism', TRUE),
  ('Did the agent address the customer''s main concern?', 'Problem Solving', TRUE),
  ('Was the agent empathetic and understanding?', 'Empathy', TRUE),
  ('Did the agent provide clear next steps?', 'Follow-up', TRUE)
) AS v(question_text, category, is_active)
WHERE NOT EXISTS (SELECT 1 FROM questions);

-- Verify tables were created
SELECT 'Database setup complete!' as message;
SELECT COUNT(*) as question_count FROM questions;
