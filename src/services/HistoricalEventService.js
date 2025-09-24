const { query, getClient } = require('../database/connection');
const HistoricalEvent = require('../models/HistoricalEvent');
const logger = require('../utils/logger');

class HistoricalEventService {
    // Create a single event
    async createEvent(eventData) {
        try {
            const event = new HistoricalEvent(eventData);
            event.validate();

            const insertQuery = `
                INSERT INTO historical_events 
                (event_id, event_name, description, start_date, end_date, parent_event_id, metadata)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                RETURNING *
            `;

            const values = [
                event.event_id,
                event.event_name,
                event.description,
                event.start_date,
                event.end_date,
                event.parent_event_id,
                JSON.stringify(event.metadata)
            ];

            const result = await query(insertQuery, values);
            return HistoricalEvent.fromDatabaseRow(result.rows[0]);
        } catch (error) {
            logger.error('Error creating event:', error);
            throw error;
        }
    }

    // Bulk insert events
    async bulkInsertEvents(events) {
        if (!events || events.length === 0) {
            return { inserted: 0, errors: [] };
        }

        const client = await getClient();
        const errors = [];
        let inserted = 0;

        try {
            await client.query('BEGIN');

            for (const event of events) {
                try {
                    const insertQuery = `
                        INSERT INTO historical_events 
                        (event_id, event_name, description, start_date, end_date, parent_event_id, metadata)
                        VALUES ($1, $2, $3, $4, $5, $6, $7)
                        ON CONFLICT (event_id) DO NOTHING
                    `;

                    const values = [
                        event.event_id,
                        event.event_name,
                        event.description,
                        event.start_date,
                        event.end_date,
                        event.parent_event_id,
                        JSON.stringify(event.metadata)
                    ];

                    await client.query(insertQuery, values);
                    inserted++;
                } catch (error) {
                    errors.push({
                        event_id: event.event_id,
                        error: error.message
                    });
                    logger.warn(`Error inserting event ${event.event_id}:`, error.message);
                }
            }

            await client.query('COMMIT');
            logger.info(`Bulk insert completed: ${inserted} events inserted, ${errors.length} errors`);
        } catch (error) {
            await client.query('ROLLBACK');
            logger.error('Bulk insert failed:', error);
            throw error;
        } finally {
            client.release();
        }

        return { inserted, errors };
    }

    // Get event by ID
    async getEventById(eventId) {
        try {
            const result = await query(
                'SELECT * FROM historical_events WHERE event_id = $1',
                [eventId]
            );

            if (result.rows.length === 0) {
                return null;
            }

            return HistoricalEvent.fromDatabaseRow(result.rows[0]);
        } catch (error) {
            logger.error('Error getting event by ID:', error);
            throw error;
        }
    }

    // Get all events with pagination
    async getEvents(page = 1, limit = 100, orderBy = 'start_date', order = 'ASC') {
        try {
            const offset = (page - 1) * limit;
            const validOrderBy = ['start_date', 'end_date', 'event_name', 'created_at'];
            const validOrder = ['ASC', 'DESC'];

            if (!validOrderBy.includes(orderBy)) {
                throw new Error(`Invalid orderBy field: ${orderBy}`);
            }

            if (!validOrder.includes(order.toUpperCase())) {
                throw new Error(`Invalid order: ${order}`);
            }

            const result = await query(`
                SELECT * FROM historical_events 
                ORDER BY ${orderBy} ${order.toUpperCase()}
                LIMIT $1 OFFSET $2
            `, [limit, offset]);

            const events = result.rows.map(row => HistoricalEvent.fromDatabaseRow(row));

            // Get total count
            const countResult = await query('SELECT COUNT(*) FROM historical_events');
            const total = parseInt(countResult.rows[0].count);

            return {
                events,
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit)
                }
            };
        } catch (error) {
            logger.error('Error getting events:', error);
            throw error;
        }
    }

    // Search events by name or description
    async searchEvents(searchTerm, page = 1, limit = 100) {
        try {
            const offset = (page - 1) * limit;
            const searchPattern = `%${searchTerm}%`;

            const result = await query(`
                SELECT * FROM historical_events 
                WHERE event_name ILIKE $1 OR description ILIKE $1
                ORDER BY start_date ASC
                LIMIT $2 OFFSET $3
            `, [searchPattern, limit, offset]);

            const events = result.rows.map(row => HistoricalEvent.fromDatabaseRow(row));

            // Get total count
            const countResult = await query(`
                SELECT COUNT(*) FROM historical_events 
                WHERE event_name ILIKE $1 OR description ILIKE $1
            `, [searchPattern]);
            const total = parseInt(countResult.rows[0].count);

            return {
                events,
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit)
                }
            };
        } catch (error) {
            logger.error('Error searching events:', error);
            throw error;
        }
    }

    // Get timeline view
    async getTimelineView(startDate = null, endDate = null, page = 1, limit = 100) {
        try {
            const offset = (page - 1) * limit;
            let whereClause = '';
            let params = [];

            if (startDate && endDate) {
                whereClause = 'WHERE he.start_date >= $1 AND he.end_date <= $2';
                params = [startDate, endDate, limit, offset];
            } else {
                params = [limit, offset];
            }

            const result = await query(`
                SELECT 
                    he.event_id,
                    he.event_name,
                    he.description,
                    he.start_date,
                    he.end_date,
                    he.duration_minutes,
                    he.parent_event_id,
                    parent.event_name as parent_event_name,
                    he.metadata,
                    he.created_at,
                    he.updated_at
                FROM historical_events he
                LEFT JOIN historical_events parent ON he.parent_event_id = parent.event_id
                ${whereClause}
                ORDER BY he.start_date ASC
                LIMIT $${params.length - 1} OFFSET $${params.length}
            `, params);

            const events = result.rows;

            // Get total count
            const countQuery = startDate && endDate 
                ? 'SELECT COUNT(*) FROM historical_events WHERE start_date >= $1 AND end_date <= $2'
                : 'SELECT COUNT(*) FROM historical_events';
            
            const countParams = startDate && endDate ? [startDate, endDate] : [];
            const countResult = await query(countQuery, countParams);
            const total = parseInt(countResult.rows[0].count);

            return {
                events,
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit)
                }
            };
        } catch (error) {
            logger.error('Error getting timeline view:', error);
            throw error;
        }
    }

    // Find temporal gaps
    async findTemporalGaps(startRange, endRange) {
        try {
            const result = await query(`
                SELECT * FROM find_temporal_gaps($1, $2)
                ORDER BY gap_start ASC
            `, [startRange, endRange]);

            return result.rows;
        } catch (error) {
            logger.error('Error finding temporal gaps:', error);
            throw error;
        }
    }

    // Get event hierarchy
    async getEventHierarchy(eventId) {
        try {
            const result = await query(`
                WITH RECURSIVE event_hierarchy AS (
                    SELECT event_id, event_name, description, start_date, end_date, 
                           parent_event_id, 0 as level
                    FROM historical_events 
                    WHERE event_id = $1
                    
                    UNION ALL
                    
                    SELECT he.event_id, he.event_name, he.description, he.start_date, 
                           he.end_date, he.parent_event_id, eh.level + 1
                    FROM historical_events he
                    INNER JOIN event_hierarchy eh ON he.parent_event_id = eh.event_id
                )
                SELECT * FROM event_hierarchy
                ORDER BY level, start_date
            `, [eventId]);

            return result.rows;
        } catch (error) {
            logger.error('Error getting event hierarchy:', error);
            throw error;
        }
    }

    // Get statistics
    async getStatistics() {
        try {
            const stats = await query(`
                SELECT 
                    COUNT(*) as total_events,
                    MIN(start_date) as earliest_event,
                    MAX(end_date) as latest_event,
                    AVG(duration_minutes) as avg_duration_minutes,
                    COUNT(CASE WHEN parent_event_id IS NOT NULL THEN 1 END) as child_events,
                    COUNT(CASE WHEN parent_event_id IS NULL THEN 1 END) as root_events
                FROM historical_events
            `);

            return stats.rows[0];
        } catch (error) {
            logger.error('Error getting statistics:', error);
            throw error;
        }
    }
}

module.exports = HistoricalEventService;
