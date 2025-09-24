const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const HistoricalEventController = require('../controllers/HistoricalEventController');

const router = express.Router();
const controller = new HistoricalEventController();

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = 'uploads';
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `historical-data-${uniqueSuffix}.txt`);
    }
});

const upload = multer({ 
    storage: storage,
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'text/plain' || path.extname(file.originalname) === '.txt') {
            cb(null, true);
        } else {
            cb(new Error('Only .txt files are allowed'), false);
        }
    },
    limits: {
        fileSize: 50 * 1024 * 1024 // 50MB limit
    }
});

// Routes

// GET /api/events - Get all events with pagination
router.get('/', controller.getEvents.bind(controller));

// GET /api/events/search - Search events
router.get('/search', controller.searchEvents.bind(controller));

// GET /api/events/timeline - Get timeline view
router.get('/timeline', controller.getTimelineView.bind(controller));

// GET /api/events/gaps - Find temporal gaps
router.get('/gaps', controller.findTemporalGaps.bind(controller));

// GET /api/events/stats - Get statistics
router.get('/stats', controller.getStatistics.bind(controller));

// GET /api/events/:eventId - Get event by ID
router.get('/:eventId', controller.getEventById.bind(controller));

// GET /api/events/:eventId/hierarchy - Get event hierarchy
router.get('/:eventId/hierarchy', controller.getEventHierarchy.bind(controller));

// POST /api/events - Create a new event
router.post('/', controller.createEvent.bind(controller));

// POST /api/events/upload - Upload and parse file
router.post('/upload', upload.single('file'), controller.uploadFile.bind(controller));

// POST /api/events/parse - Parse file from path
router.post('/parse', controller.parseFileFromPath.bind(controller));

module.exports = router;
