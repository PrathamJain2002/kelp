const express = require('express');
const InsightsController = require('../controllers/InsightsController');

const router = express.Router();
const controller = new InsightsController();

// GET /api/insights/overlapping-events
router.get('/overlapping-events', controller.getOverlappingEvents.bind(controller));

// GET /api/insights/temporal-gaps
router.get('/temporal-gaps', controller.getTemporalGaps.bind(controller));

// GET /api/insights/event-influence
router.get('/event-influence', controller.getEventInfluence.bind(controller));

module.exports = router;
