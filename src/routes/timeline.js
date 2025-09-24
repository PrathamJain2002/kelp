const express = require('express');
const TimelineController = require('../controllers/TimelineController');

const router = express.Router();
const controller = new TimelineController();

// Routes

// GET /api/timeline/roots - Get all root events (must be before /:rootEventId)
router.get('/roots', controller.getRootEvents.bind(controller));

// GET /api/timeline/:rootEventId - Get hierarchical timeline for a root event
router.get('/:rootEventId', controller.getTimelineHierarchy.bind(controller));

// GET /api/timeline/:eventId/with-parents - Get timeline including parents
router.get('/:eventId/with-parents', controller.getTimelineWithParents.bind(controller));

// GET /api/timeline/:rootEventId/stats - Get timeline statistics
router.get('/:rootEventId/stats', controller.getTimelineStats.bind(controller));

// GET /api/timeline/:rootEventId/gaps - Get timeline gaps
router.get('/:rootEventId/gaps', controller.getTimelineGaps.bind(controller));

module.exports = router;
