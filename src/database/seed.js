const HistoricalEventService = require('../services/HistoricalEventService');
const { query } = require('./connection');
const logger = require('../utils/logger');

const sampleEvents = [
    {
        event_name: "Founding of ArchaeoData",
        description: "Initial establishment of the company dedicated to historical data analysis",
        start_date: "2023-01-01T10:00:00Z",
        end_date: "2023-01-01T11:30:00Z",
        metadata: {
            source: "seed_data",
            category: "company_founding"
        }
    },
    {
        event_name: "First Historical Data Discovery",
        description: "Discovery of the first major historical data fragment",
        start_date: "2023-01-15T09:00:00Z",
        end_date: "2023-01-15T17:00:00Z",
        metadata: {
            source: "seed_data",
            category: "discovery"
        }
    },
    {
        event_name: "Chronologicon Engine Development",
        description: "Development of the core timeline reconstruction engine",
        start_date: "2023-02-01T08:00:00Z",
        end_date: "2023-03-15T18:00:00Z",
        metadata: {
            source: "seed_data",
            category: "development"
        }
    },
    {
        event_name: "Database Schema Design",
        description: "Design and implementation of the historical events database schema",
        start_date: "2023-02-01T08:00:00Z",
        end_date: "2023-02-05T17:00:00Z",
        parent_event_id: null, // Will be set after parent is created
        metadata: {
            source: "seed_data",
            category: "development",
            subcategory: "database"
        }
    },
    {
        event_name: "API Development",
        description: "Development of REST API endpoints for data ingestion and querying",
        start_date: "2023-02-06T08:00:00Z",
        end_date: "2023-02-20T17:00:00Z",
        parent_event_id: null, // Will be set after parent is created
        metadata: {
            source: "seed_data",
            category: "development",
            subcategory: "api"
        }
    },
    {
        event_name: "Testing and Validation",
        description: "Comprehensive testing of the Chronologicon Engine",
        start_date: "2023-03-01T08:00:00Z",
        end_date: "2023-03-15T17:00:00Z",
        parent_event_id: null, // Will be set after parent is created
        metadata: {
            source: "seed_data",
            category: "development",
            subcategory: "testing"
        }
    }
];

const seed = async () => {
    try {
        logger.info('Starting database seeding...');

        const eventService = new HistoricalEventService();

        // Create events
        const createdEvents = [];
        for (const eventData of sampleEvents) {
            try {
                const event = await eventService.createEvent(eventData);
                createdEvents.push(event);
                logger.info(`Created event: ${event.event_name}`);
            } catch (error) {
                logger.error(`Failed to create event ${eventData.event_name}:`, error);
            }
        }

        // Set parent-child relationships
        const chronologiconEvent = createdEvents.find(e => e.event_name === "Chronologicon Engine Development");
        if (chronologiconEvent) {
            const childEvents = createdEvents.filter(e => 
                e.event_name === "Database Schema Design" || 
                e.event_name === "API Development" || 
                e.event_name === "Testing and Validation"
            );

            for (const childEvent of childEvents) {
                try {
                    await query(
                        'UPDATE historical_events SET parent_event_id = $1 WHERE event_id = $2',
                        [chronologiconEvent.event_id, childEvent.event_id]
                    );
                    logger.info(`Set parent relationship for: ${childEvent.event_name}`);
                } catch (error) {
                    logger.error(`Failed to set parent relationship for ${childEvent.event_name}:`, error);
                }
            }
        }

        logger.info(`Database seeding completed. Created ${createdEvents.length} events.`);
    } catch (error) {
        logger.error('Seeding failed:', error);
        process.exit(1);
    }
};

// Run seeding if called directly
if (require.main === module) {
    seed();
}

module.exports = seed;
