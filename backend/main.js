import express from 'express';
import cors from 'cors';
import pool from './config/db.js';

import authRoutes from './routes/auth.routes.js';
import hackathonRoutes from './routes/hackathon.routes.js';
import teamRoutes from './routes/team.routes.js';
import adminRoutes from './routes/admin.routes.js';
import evaluationRoutes from './routes/evaluation.routes.js';
import llmRoutes from './routes/llm.routes.js';

const APP = express();

// CORS — allow local dev servers and deployed frontend URL(s)
const allowedOrigins = [
    'http://localhost:5173',
    'http://localhost:4173',
    ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map(s => s.trim()) : [])
];
APP.use(cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept'],
    optionsSuccessStatus: 204
}));

APP.use(express.json({ limit: '2mb' }));

// Health check
APP.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT NOW()');
        res.json({
            success: true,
            message: 'HackGuard AI backend is running',
            database: 'Connected',
            time: result.rows[0].now
        });
    } catch (error) {
        console.error('Database health check failed:', error);
        res.status(500).json({ success: false, message: 'Database connection failed', reason: error.code || error.message });
    }
});

// Routes
APP.use('/api/auth', authRoutes);
APP.use('/api/hackathons', hackathonRoutes);
APP.use('/api/teams', teamRoutes);
APP.use('/api/admin', adminRoutes);
APP.use('/api/submissions', evaluationRoutes);
APP.use('/api/llm', llmRoutes);

// 404
APP.use((req, res) => {
    res.status(404).json({ message: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
APP.listen(PORT, '0.0.0.0', () => {
    console.log(`HackGuard AI server running at http://localhost:${PORT}`);
});
