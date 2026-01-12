const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../config/database');
const authMiddleware = require('../middleware/auth');
const { transcribe } = require('../services/transcription-assemblyai');
const { scoreCall } = require('../services/scoring');
const { generateSummary } = require('../services/summary');

const uploadDir = './uploads';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1E9) + path.extname(file.originalname);
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedExtensions = /mp3|wav|m4a|mp4|webm|ogg/;
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedExtensions.test(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Only audio/video files are allowed (mp3, wav, m4a, mp4, webm, ogg)'));
  }
};

const upload = multer({
  storage: storage,
  limits: { 
    fileSize: 100 * 1024 * 1024
  },
  fileFilter: fileFilter
});

router.post('/call', authMiddleware, upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ 
        error: 'No file uploaded',
        message: 'Please select an audio or video file to upload'
      });
    }

    console.log(`📤 File uploaded: ${req.file.originalname} (${req.file.size} bytes)`);

    const result = await db.query(
      `INSERT INTO calls (user_id, filename, original_filename, file_path, file_size, status) 
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        req.userId,
        req.file.filename,
        req.file.originalname,
        req.file.path,
        req.file.size,
        'uploaded'
      ]
    );

    const callId = result.rows[0].id;
    console.log(`✅ Call saved to database with ID: ${callId}`);

    processCall(callId, req.file.path).catch(err => {
      console.error(`❌ Error processing call ${callId}:`, err);
    });

    res.json({
      success: true,
      callId: callId,
      message: 'Call uploaded successfully. Processing in background.',
      filename: req.file.originalname
    });

  } catch (error) {
    console.error('❌ Upload error:', error);
    res.status(500).json({ 
      error: 'Upload failed',
      message: error.message 
    });
  }
});

async function processCall(callId, filePath) {
  try {
    console.log(`🔄 Starting processing for call ${callId}...`);

    await db.query('UPDATE calls SET status = $1 WHERE id = $2', ['transcribing', callId]);

    console.log('  → Transcribing...');
    const transcriptData = await transcribe(filePath);
    
    // Store transcript as JSON with segments and plain text
    const transcriptJson = JSON.stringify({
      text: transcriptData.text,
      segments: transcriptData.segments || [],
      speakerMap: transcriptData.speakerMap || {},
      language: transcriptData.language
    });
    
    await db.query(
      'UPDATE calls SET transcript = $1, status = $2 WHERE id = $3',
      [transcriptJson, 'transcribed', callId]
    );
    console.log('  ✅ Transcription saved with speaker diarization');

    console.log('  → Generating summary...');
    await db.query('UPDATE calls SET status = $1 WHERE id = $2', ['processing', callId]);
    
    const summary = await generateSummary(transcriptData.text);
    
    await db.query(
      'UPDATE calls SET summary = $1 WHERE id = $2',
      [JSON.stringify(summary), callId]
    );
    console.log('  ✅ Summary saved');

    console.log('  → Scoring call...');
    const questions = await db.query('SELECT * FROM questions WHERE is_active = TRUE');
    
    if (questions.rows.length > 0) {
      const scores = await scoreCall(transcriptData.text, questions.rows);
      
      for (const score of scores) {
        await db.query(
          `INSERT INTO scores (call_id, question_id, score_value, reason) 
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (call_id, question_id) 
           DO UPDATE SET score_value = $5, reason = $6`,
          [
            callId,
            score.question_id,
            score.score,
            score.reason,
            score.score,
            score.reason
          ]
        );
      }
      console.log(`  ✅ Saved ${scores.length} scores`);
    } else {
      console.log('  ⚠️ No questions found, skipping scoring');
    }

    await db.query('UPDATE calls SET status = $1 WHERE id = $2', ['completed', callId]);
    console.log(`✅ Processing completed for call ${callId}`);

  } catch (error) {
    console.error(`❌ Error processing call ${callId}:`, error);
    await db.query('UPDATE calls SET status = $1 WHERE id = $2', ['failed', callId]);
  }
}

module.exports = router;
