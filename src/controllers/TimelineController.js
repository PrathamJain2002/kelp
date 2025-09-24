const TimelineService = require('../services/TimelineService');
const logger = require('../utils/logger');

class TimelineController {
    constructor() {
        this.timelineService = new TimelineService();
    }

    // Get hierarchical timeline for a root event
    async getTimelineHierarchy(req, res) {
        try {
            const { rootEventId } = req.params;

            if (!rootEventId) {
                return res.status(400).json({
                    success: false,
                    error: 'rootEventId is required'
                });
            }

            const timeline = await this.timelineService.getTimelineHierarchy(rootEventId);

            res.json(timeline);

        } catch (error) {
            logger.error('Error getting timeline hierarchy:', error);
            
            if (error.message.includes('not found')) {
                return res.status(404).json({
                    success: false,
                    error: error.message
                });
            }

            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get timeline with parents (if the event has parents)
    async getTimelineWithParents(req, res) {
        try {
            const { eventId } = req.params;

            if (!eventId) {
                return res.status(400).json({
                    success: false,
                    error: 'eventId is required'
                });
            }

            const timeline = await this.timelineService.getTimelineWithParents(eventId);

            res.json(timeline);

        } catch (error) {
            logger.error('Error getting timeline with parents:', error);
            
            if (error.message.includes('not found')) {
                return res.status(404).json({
                    success: false,
                    error: error.message
                });
            }

            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get timeline statistics
    async getTimelineStats(req, res) {
        try {
            const { rootEventId } = req.params;

            if (!rootEventId) {
                return res.status(400).json({
                    success: false,
                    error: 'rootEventId is required'
                });
            }

            const stats = await this.timelineService.getTimelineStats(rootEventId);

            res.json({
                success: true,
                data: stats
            });

        } catch (error) {
            logger.error('Error getting timeline stats:', error);
            
            if (error.message.includes('not found')) {
                return res.status(404).json({
                    success: false,
                    error: error.message
                });
            }

            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get timeline gaps
    async getTimelineGaps(req, res) {
        try {
            const { rootEventId } = req.params;

            if (!rootEventId) {
                return res.status(400).json({
                    success: false,
                    error: 'rootEventId is required'
                });
            }

            const gaps = await this.timelineService.getTimelineGaps(rootEventId);

            res.json({
                success: true,
                data: gaps
            });

        } catch (error) {
            logger.error('Error getting timeline gaps:', error);
            
            if (error.message.includes('not found')) {
                return res.status(404).json({
                    success: false,
                    error: error.message
                });
            }

            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get all root events (events without parents)
    async getRootEvents(req, res) {
        try {
            const { query, limit = 100, offset = 0 } = req.query;

            let sql = `
                SELECT * FROM historical_events 
                WHERE parent_event_id IS NULL
            `;
            const params = [];
            let paramCount = 0;

            if (query) {
                paramCount++;
                sql += ` AND (event_name ILIKE $${paramCount} OR description ILIKE $${paramCount})`;
                params.push(`%${query}%`);
            }

            sql += ` ORDER BY start_date ASC LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
            params.push(parseInt(limit), parseInt(offset));

            const { query: dbQuery } = require('../database/connection');
            const result = await dbQuery(sql, params);

            // Get total count
            let countSql = 'SELECT COUNT(*) FROM historical_events WHERE parent_event_id IS NULL';
            const countParams = [];
            
            if (query) {
                countSql += ' AND (event_name ILIKE $1 OR description ILIKE $1)';
                countParams.push(`%${query}%`);
            }

            const countResult = await dbQuery(countSql, countParams);
            const total = parseInt(countResult.rows[0].count);

            res.json({
                success: true,
                data: result.rows,
                pagination: {
                    limit: parseInt(limit),
                    offset: parseInt(offset),
                    total,
                    pages: Math.ceil(total / parseInt(limit))
                }
            });

        } catch (error) {
            logger.error('Error getting root events:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

module.exports = TimelineController;
