const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const logger = require('./utils/logger');

// Import routes
const historicalEventsRoutes = require('./routes/historicalEvents');
const ingestionRoutes = require('./routes/ingestion');
const timelineRoutes = require('./routes/timeline');
const insightsRoutes = require('./routes/insights');

const app = express();

// Security middleware
app.use(helmet());

// CORS configuration
app.use(cors({
    origin: process.env.NODE_ENV === 'production' 
        ? ['https://yourdomain.com'] 
        : ['http://localhost:3000', 'http://localhost:3001'],
    credentials: true
}));

// Logging middleware
app.use(morgan('combined', {
    stream: {
        write: (message) => logger.info(message.trim())
    }
}));

// Body parsing middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'Chronologicon Engine',
        version: '1.0.0'
    });
});

// API routes
app.use('/api/events', historicalEventsRoutes);
app.use('/api/events', ingestionRoutes);
app.use('/api/timeline', timelineRoutes);
app.use('/api/insights', insightsRoutes);

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to Chronologicon Engine - Temporal Gap Finder and Event Influence Spreader',
        version: '1.0.0',
        endpoints: {
            health: '/health',
            events: '/api/events',
            ingestion: '/api/events/ingest',
            jobStatus: '/api/events/ingestion-status/:jobId',
            timeline: '/api/timeline/:rootEventId',
            insightsOverlaps: '/api/insights/overlapping-events',
            temporalGaps: '/api/insights/temporal-gaps',
            eventInfluence: '/api/insights/event-influence',
            documentation: '/api/docs'
        }
    });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        error: 'Endpoint not found',
        path: req.originalUrl
    });
});

// Global error handler
app.use((error, req, res, next) => {
    logger.error('Unhandled error:', error);
    
    res.status(error.status || 500).json({
        success: false,
        error: process.env.NODE_ENV === 'production' 
            ? 'Internal server error' 
            : error.message,
        ...(process.env.NODE_ENV !== 'production' && { stack: error.stack })
    });
});

module.exports = app;
