const HistoricalEventService = require('../services/HistoricalEventService');
const FileParser = require('../services/FileParser');
const logger = require('../utils/logger');

class HistoricalEventController {
    constructor() {
        this.eventService = new HistoricalEventService();
        this.fileParser = new FileParser();
    }

    // Create a single event
    async createEvent(req, res) {
        try {
            const event = await this.eventService.createEvent(req.body);
            res.status(201).json({
                success: true,
                data: event,
                message: 'Event created successfully'
            });
        } catch (error) {
            logger.error('Error creating event:', error);
            res.status(400).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get event by ID
    async getEventById(req, res) {
        try {
            const { eventId } = req.params;
            const event = await this.eventService.getEventById(eventId);

            if (!event) {
                return res.status(404).json({
                    success: false,
                    error: 'Event not found'
                });
            }

            res.json({
                success: true,
                data: event
            });
        } catch (error) {
            logger.error('Error getting event by ID:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get all events with pagination
    async getEvents(req, res) {
        try {
            const { page = 1, limit = 100, orderBy = 'start_date', order = 'ASC' } = req.query;
            const result = await this.eventService.getEvents(
                parseInt(page),
                parseInt(limit),
                orderBy,
                order
            );

            res.json({
                success: true,
                data: result.events,
                pagination: result.pagination
            });
        } catch (error) {
            logger.error('Error getting events:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Search events with comprehensive filtering, pagination, and sorting
    async searchEvents(req, res) {
        try {
            const {
                name,
                start_date_after,
                end_date_before,
                sortBy = 'start_date',
                sortOrder = 'asc',
                page = 1,
                limit = 10
            } = req.query;

            // Validate pagination parameters
            const pageNum = Math.max(1, parseInt(page));
            const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
            const offset = (pageNum - 1) * limitNum;

            // Validate sort parameters
            const allowedSortFields = ['event_id', 'event_name', 'start_date', 'end_date', 'duration_minutes', 'created_at'];
            const sortField = allowedSortFields.includes(sortBy) ? sortBy : 'start_date';
            const sortDirection = sortOrder.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

            // Build search query
            let whereConditions = [];
            let queryParams = [];
            let paramCount = 0;

            // Name filter (case-insensitive partial match)
            if (name) {
                paramCount++;
                whereConditions.push(`event_name ILIKE $${paramCount}`);
                queryParams.push(`%${name}%`);
            }

            // Start date filter
            if (start_date_after) {
                paramCount++;
                whereConditions.push(`start_date >= $${paramCount}`);
                queryParams.push(start_date_after);
            }

            // End date filter
            if (end_date_before) {
                paramCount++;
                whereConditions.push(`end_date <= $${paramCount}`);
                queryParams.push(end_date_before);
            }

            // Build the main query
            let baseQuery = 'SELECT event_id, event_name, description, start_date, end_date, duration_minutes, parent_event_id, created_at FROM historical_events';
            
            if (whereConditions.length > 0) {
                baseQuery += ` WHERE ${whereConditions.join(' AND ')}`;
            }

            // Add sorting
            baseQuery += ` ORDER BY ${sortField} ${sortDirection}`;

            // Add pagination
            paramCount++;
            baseQuery += ` LIMIT $${paramCount}`;
            queryParams.push(limitNum);

            paramCount++;
            baseQuery += ` OFFSET $${paramCount}`;
            queryParams.push(offset);

            // Execute the search query
            const { query } = require('../database/connection');
            const searchResult = await query(baseQuery, queryParams);

            // Get total count for pagination
            let countQuery = 'SELECT COUNT(*) as total FROM historical_events';
            let countParams = [];
            let countParamCount = 0;

            if (whereConditions.length > 0) {
                // Rebuild where conditions for count query
                const countWhereConditions = [];
                
                if (name) {
                    countParamCount++;
                    countWhereConditions.push(`event_name ILIKE $${countParamCount}`);
                    countParams.push(`%${name}%`);
                }

                if (start_date_after) {
                    countParamCount++;
                    countWhereConditions.push(`start_date >= $${countParamCount}`);
                    countParams.push(start_date_after);
                }

                if (end_date_before) {
                    countParamCount++;
                    countWhereConditions.push(`end_date <= $${countParamCount}`);
                    countParams.push(end_date_before);
                }

                countQuery += ` WHERE ${countWhereConditions.join(' AND ')}`;
            }

            const countResult = await query(countQuery, countParams);
            const totalEvents = parseInt(countResult.rows[0].total);

            // Calculate pagination info
            const totalPages = Math.ceil(totalEvents / limitNum);
            const hasNextPage = pageNum < totalPages;
            const hasPrevPage = pageNum > 1;

            res.json({
                totalEvents,
                page: pageNum,
                limit: limitNum,
                totalPages,
                hasNextPage,
                hasPrevPage,
                events: searchResult.rows
            });

        } catch (error) {
            logger.error('Error searching events:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get timeline view
    async getTimelineView(req, res) {
        try {
            const { startDate, endDate, page = 1, limit = 100 } = req.query;
            const result = await this.eventService.getTimelineView(
                startDate,
                endDate,
                parseInt(page),
                parseInt(limit)
            );

            res.json({
                success: true,
                data: result.events,
                pagination: result.pagination
            });
        } catch (error) {
            logger.error('Error getting timeline view:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Find temporal gaps
    async findTemporalGaps(req, res) {
        try {
            const { startRange, endRange } = req.query;

            if (!startRange || !endRange) {
                return res.status(400).json({
                    success: false,
                    error: 'Both startRange and endRange are required'
                });
            }

            const gaps = await this.eventService.findTemporalGaps(startRange, endRange);

            res.json({
                success: true,
                data: gaps
            });
        } catch (error) {
            logger.error('Error finding temporal gaps:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get event hierarchy
    async getEventHierarchy(req, res) {
        try {
            const { eventId } = req.params;
            const hierarchy = await this.eventService.getEventHierarchy(eventId);

            res.json({
                success: true,
                data: hierarchy
            });
        } catch (error) {
            logger.error('Error getting event hierarchy:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get statistics
    async getStatistics(req, res) {
        try {
            const stats = await this.eventService.getStatistics();

            res.json({
                success: true,
                data: stats
            });
        } catch (error) {
            logger.error('Error getting statistics:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Upload and parse file
    async uploadFile(req, res) {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'No file uploaded'
                });
            }

            const filePath = req.file.path;
            const result = await this.fileParser.parseFile(filePath);

            if (result.events.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'No valid events found in file',
                    stats: result.stats
                });
            }

            // Bulk insert events
            const insertResult = await this.eventService.bulkInsertEvents(result.events);

            res.json({
                success: true,
                message: 'File processed successfully',
                data: {
                    eventsInserted: insertResult.inserted,
                    insertErrors: insertResult.errors,
                    parsingStats: result.stats
                }
            });
        } catch (error) {
            logger.error('Error uploading file:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Parse file from path
    async parseFileFromPath(req, res) {
        try {
            const { filePath } = req.body;

            if (!filePath) {
                return res.status(400).json({
                    success: false,
                    error: 'File path is required'
                });
            }

            const result = await this.fileParser.parseFile(filePath);

            if (result.events.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'No valid events found in file',
                    stats: result.stats
                });
            }

            // Bulk insert events
            const insertResult = await this.eventService.bulkInsertEvents(result.events);

            res.json({
                success: true,
                message: 'File processed successfully',
                data: {
                    eventsInserted: insertResult.inserted,
                    insertErrors: insertResult.errors,
                    parsingStats: result.stats
                }
            });
        } catch (error) {
            logger.error('Error parsing file from path:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

module.exports = HistoricalEventController;
