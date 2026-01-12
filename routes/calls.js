const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const authMiddleware = require('../middleware/auth');

router.get('/', authMiddleware, async (req, res) => {
  try {
    const calls = await db.query(`
      SELECT 
        c.id,
        c.original_filename,
        c.filename,
        c.file_size,
        c.status,
        c.transcript,
        c.summary,
        c.created_at,
        c.updated_at,
        COUNT(s.id) as score_count
      FROM calls c
      LEFT JOIN scores s ON c.id = s.call_id
      WHERE c.user_id = $1
      GROUP BY c.id
      ORDER BY c.created_at DESC
      LIMIT 50
    `, [req.userId]);
    
    res.json({ 
      success: true,
      calls: calls.rows
    });
    
  } catch (error) {
    console.error('❌ Error fetching calls:', error);
    res.status(500).json({ 
      error: 'Failed to fetch calls',
      message: error.message 
    });
  }
});

router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const callId = req.params.id;
    
    const calls = await db.query(
      'SELECT * FROM calls WHERE id = $1 AND user_id = $2',
      [callId, req.userId]
    );
    
    if (calls.rows.length === 0) {
      return res.status(404).json({ 
        error: 'Call not found',
        message: `No call found with ID ${callId}`
      });
    }

    const call = calls.rows[0];

    if (call.summary) {
      try {
        // PostgreSQL JSONB is already parsed, but if it's a string, parse it
        if (typeof call.summary === 'string') {
          call.summary = JSON.parse(call.summary);
        }
      } catch (e) {
        console.warn('Failed to parse summary JSON:', e);
      }
    }

    // Parse transcript JSON if it exists
    if (call.transcript) {
      try {
        if (typeof call.transcript === 'string') {
          const parsed = JSON.parse(call.transcript);
          call.transcript = parsed; // Store parsed object
        }
      } catch (e) {
        // If parsing fails, it's plain text - keep as is
        console.warn('Transcript is not JSON, treating as plain text');
      }
    }

    const scores = await db.query(`
      SELECT 
        s.id,
        s.question_id,
        s.score_value,
        s.reason,
        q.question_text,
        q.category
      FROM scores s
      JOIN questions q ON s.question_id = q.id
      WHERE s.call_id = $1
      ORDER BY q.id
    `, [callId]);

    res.json({
      success: true,
      call: call,
      scores: scores.rows
    });
    
  } catch (error) {
    console.error('❌ Error fetching call:', error);
    res.status(500).json({ 
      error: 'Failed to fetch call',
      message: error.message 
    });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const callId = req.params.id;
    
    const calls = await db.query(
      'SELECT * FROM calls WHERE id = $1 AND user_id = $2',
      [callId, req.userId]
    );
    
    if (calls.rows.length === 0) {
      return res.status(404).json({ 
        error: 'Call not found',
        message: `No call found with ID ${callId}`
      });
    }

    const call = calls.rows[0];

    if (call.file_path) {
      const filePath = path.join(__dirname, '..', call.file_path);
      try {
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
          console.log(`✅ Deleted file: ${filePath}`);
        }
      } catch (fileError) {
        console.warn('⚠️ Failed to delete file:', fileError.message);
      }
    }

    await db.query('DELETE FROM calls WHERE id = $1 AND user_id = $2', [callId, req.userId]);

    console.log(`✅ Deleted call ${callId}`);
    res.json({
      success: true,
      message: 'Call deleted successfully'
    });
    
  } catch (error) {
    console.error('❌ Error deleting call:', error);
    res.status(500).json({ 
      error: 'Failed to delete call',
      message: error.message 
    });
  }
});

module.exports = router;
