const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const IngestionController = require('../controllers/IngestionController');

const router = express.Router();
const controller = new IngestionController();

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

// POST /api/events/ingest - Start asynchronous ingestion from server file path
router.post('/ingest', controller.startIngestion.bind(controller));

// POST /api/events/ingest/upload - Upload file and start asynchronous ingestion
router.post('/ingest/upload', upload.single('file'), controller.uploadAndIngest.bind(controller));

// GET /api/events/ingestion-status/:jobId - Get ingestion job status
router.get('/ingestion-status/:jobId', controller.getIngestionStatus.bind(controller));

// GET /api/events/ingestion/jobs - Get all ingestion jobs (for debugging)
router.get('/ingestion/jobs', controller.getAllJobs.bind(controller));

// GET /api/events/ingestion/stats - Get ingestion statistics
router.get('/ingestion/stats', controller.getIngestionStats.bind(controller));

module.exports = router;
