const { query } = require('../database/connection');
const logger = require('../utils/logger');

class TimelineService {
    // Get hierarchical timeline for a root event
    async getTimelineHierarchy(rootEventId) {
        try {
            logger.info(`Building timeline hierarchy for root event: ${rootEventId}`);

            // First, get the root event
            const rootEvent = await this.getEventById(rootEventId);
            if (!rootEvent) {
                throw new Error(`Event with ID ${rootEventId} not found`);
            }

            // Build the complete hierarchy
            const hierarchy = await this.buildEventHierarchy(rootEvent);
            
            logger.info(`Timeline hierarchy built successfully for ${rootEventId}`);
            return hierarchy;

        } catch (error) {
            logger.error('Error building timeline hierarchy:', error);
            throw error;
        }
    }

    // Get a single event by ID
    async getEventById(eventId) {
        try {
            const result = await query(
                'SELECT * FROM historical_events WHERE event_id = $1',
                [eventId]
            );

            if (result.rows.length === 0) {
                return null;
            }

            return result.rows[0];
        } catch (error) {
            logger.error('Error getting event by ID:', error);
            throw error;
        }
    }

    // Build complete event hierarchy recursively
    async buildEventHierarchy(event) {
        try {
            // Get all children of this event
            const children = await this.getChildrenEvents(event.event_id);
            
            // Build hierarchy for each child
            const childrenHierarchy = await Promise.all(
                children.map(child => this.buildEventHierarchy(child))
            );

            // Return the event with its children
            return {
                event_id: event.event_id,
                event_name: event.event_name,
                description: event.description,
                start_date: event.start_date,
                end_date: event.end_date,
                duration_minutes: event.duration_minutes,
                parent_event_id: event.parent_event_id,
                children: childrenHierarchy
            };

        } catch (error) {
            logger.error('Error building event hierarchy:', error);
            throw error;
        }
    }

    // Get all direct children of an event
    async getChildrenEvents(parentEventId) {
        try {
            const result = await query(
                'SELECT * FROM historical_events WHERE parent_event_id = $1 ORDER BY start_date ASC',
                [parentEventId]
            );

            return result.rows;
        } catch (error) {
            logger.error('Error getting children events:', error);
            throw error;
        }
    }

    // Get timeline with parent chain (for events that have parents)
    async getTimelineWithParents(eventId) {
        try {
            logger.info(`Building timeline with parents for event: ${eventId}`);

            // Get the event
            const event = await this.getEventById(eventId);
            if (!event) {
                throw new Error(`Event with ID ${eventId} not found`);
            }

            // If this event has a parent, get the root of the hierarchy
            let rootEventId = eventId;
            if (event.parent_event_id) {
                rootEventId = await this.findRootEvent(eventId);
            }

            // Build the complete hierarchy from the root
            return await this.getTimelineHierarchy(rootEventId);

        } catch (error) {
            logger.error('Error building timeline with parents:', error);
            throw error;
        }
    }

    // Find the root event of a hierarchy
    async findRootEvent(eventId) {
        try {
            let currentEventId = eventId;
            let visited = new Set(); // Prevent infinite loops

            while (currentEventId) {
                if (visited.has(currentEventId)) {
                    logger.warn(`Circular reference detected in event hierarchy: ${currentEventId}`);
                    break;
                }
                visited.add(currentEventId);

                const event = await this.getEventById(currentEventId);
                if (!event) {
                    break;
                }

                if (!event.parent_event_id) {
                    return currentEventId; // Found the root
                }

                currentEventId = event.parent_event_id;
            }

            // If we couldn't find a root, return the original event ID
            return eventId;

        } catch (error) {
            logger.error('Error finding root event:', error);
            throw error;
        }
    }

    // Get timeline statistics
    async getTimelineStats(rootEventId) {
        try {
            const hierarchy = await this.getTimelineHierarchy(rootEventId);
            
            const stats = {
                totalEvents: this.countEvents(hierarchy),
                maxDepth: this.getMaxDepth(hierarchy),
                totalDuration: this.getTotalDuration(hierarchy),
                dateRange: this.getDateRange(hierarchy)
            };

            return stats;
        } catch (error) {
            logger.error('Error getting timeline stats:', error);
            throw error;
        }
    }

    // Count total events in hierarchy
    countEvents(event) {
        let count = 1; // Count this event
        for (const child of event.children) {
            count += this.countEvents(child);
        }
        return count;
    }

    // Get maximum depth of hierarchy
    getMaxDepth(event) {
        if (event.children.length === 0) {
            return 1;
        }
        
        const childDepths = event.children.map(child => this.getMaxDepth(child));
        return 1 + Math.max(...childDepths);
    }

    // Get total duration of all events
    getTotalDuration(event) {
        let total = event.duration_minutes || 0;
        for (const child of event.children) {
            total += this.getTotalDuration(child);
        }
        return total;
    }

    // Get date range of all events
    getDateRange(event) {
        const dates = this.getAllDates(event);
        if (dates.length === 0) {
            return { start: null, end: null };
        }

        return {
            start: new Date(Math.min(...dates.map(d => new Date(d)))),
            end: new Date(Math.max(...dates.map(d => new Date(d))))
        };
    }

    // Get all dates from hierarchy
    getAllDates(event) {
        const dates = [event.start_date, event.end_date];
        for (const child of event.children) {
            dates.push(...this.getAllDates(child));
        }
        return dates;
    }

    // Get timeline gaps for a hierarchy
    async getTimelineGaps(rootEventId) {
        try {
            const hierarchy = await this.getTimelineHierarchy(rootEventId);
            const allEvents = this.flattenHierarchy(hierarchy);
            
            // Sort events by start date
            allEvents.sort((a, b) => new Date(a.start_date) - new Date(b.start_date));
            
            const gaps = [];
            
            for (let i = 0; i < allEvents.length - 1; i++) {
                const currentEvent = allEvents[i];
                const nextEvent = allEvents[i + 1];
                
                const currentEnd = new Date(currentEvent.end_date);
                const nextStart = new Date(nextEvent.start_date);
                
                if (nextStart > currentEnd) {
                    gaps.push({
                        gap_start: currentEnd.toISOString(),
                        gap_end: nextStart.toISOString(),
                        gap_duration_minutes: Math.floor((nextStart - currentEnd) / (1000 * 60)),
                        before_event: currentEvent.event_name,
                        after_event: nextEvent.event_name
                    });
                }
            }
            
            return gaps;
        } catch (error) {
            logger.error('Error getting timeline gaps:', error);
            throw error;
        }
    }

    // Flatten hierarchy to array
    flattenHierarchy(event) {
        const events = [event];
        for (const child of event.children) {
            events.push(...this.flattenHierarchy(child));
        }
        return events;
    }
}

module.exports = TimelineService;
