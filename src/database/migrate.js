const fs = require('fs');
const path = require('path');
const { query, testConnection } = require('./connection');
const logger = require('../utils/logger');

const migrate = async () => {
    try {
        logger.info('Starting database migration...');

        // Test connection first
        const connected = await testConnection();
        if (!connected) {
            throw new Error('Database connection failed');
        }

        // Read schema file
        const schemaPath = path.join(__dirname, 'schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');

        // Execute schema
        await query(schema);
        
        logger.info('Database migration completed successfully');
    } catch (error) {
        logger.error('Migration failed:', error);
        process.exit(1);
    }
};

// Run migration if called directly
if (require.main === module) {
    migrate();
}

module.exports = migrate;
