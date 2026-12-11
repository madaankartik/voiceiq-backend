const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const uploadDir = path.join(__dirname, 'uploads');
app.use('/api/uploads', express.static(uploadDir));

const uploadRoutes = require('./routes/upload');
const callsRoutes = require('./routes/calls');
const authRoutes = require('./routes/auth');

app.use('/api/auth', authRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/calls', callsRoutes);

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'VoiceIQ Backend is running!',
    timestamp: new Date().toISOString() 
  });
});

// DB keep-alive check (used by UptimeRobot so Neon never archives)
const db = require('./config/database');
app.get('/api/health/db', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', db: 'up', timestamp: new Date().toISOString() });
  } catch (err) {
    console.error('DB health error:', err.message);
    res.status(503).json({ status: 'error', db: 'down' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📝 Health check: http://localhost:${PORT}/api/health`);
});
