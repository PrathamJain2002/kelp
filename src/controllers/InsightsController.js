const InsightsService = require('../services/InsightsService');
const logger = require('../utils/logger');

class InsightsController {
	constructor() {
		this.insightsService = new InsightsService();
	}

	// GET /api/insights/overlapping-events?startDate=...&endDate=...
	async getOverlappingEvents(req, res) {
		try {
			const { startDate, endDate } = req.query;

			if (!startDate || !endDate) {
				return res.status(400).json({
					success: false,
					error: 'Both startDate and endDate query parameters are required'
				});
			}

			const overlaps = await this.insightsService.findOverlappingEvents(startDate, endDate);
			return res.json(overlaps);
		} catch (error) {
			logger.error('Error in getOverlappingEvents:', error);
			return res.status(500).json({ success: false, error: error.message });
		}
	}

	// GET /api/insights/temporal-gaps?startDate=...&endDate=...
	async getTemporalGaps(req, res) {
		try {
			const { startDate, endDate } = req.query;
			if (!startDate || !endDate) {
				return res.status(400).json({ success: false, error: 'Both startDate and endDate query parameters are required' });
			}

			const result = await this.insightsService.findLargestTemporalGap(startDate, endDate);
			return res.json(result);
		} catch (error) {
			logger.error('Error in getTemporalGaps:', error);
			return res.status(500).json({ success: false, error: error.message });
		}
	}

	// GET /api/insights/event-influence?sourceEventId=...&targetEventId=...
	async getEventInfluence(req, res) {
		try {
			const { sourceEventId, targetEventId } = req.query;

			if (!sourceEventId || !targetEventId) {
				return res.status(400).json({
					success: false,
					error: 'Both sourceEventId and targetEventId query parameters are required'
				});
			}

			const result = await this.insightsService.findEventInfluencePath(sourceEventId, targetEventId);
			return res.json(result);
		} catch (error) {
			logger.error('Error in getEventInfluence:', error);
			return res.status(500).json({ success: false, error: error.message });
		}
	}
}

module.exports = InsightsController;
