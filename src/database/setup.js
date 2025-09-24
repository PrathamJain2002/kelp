const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');

const setup = async () => {
    try {
        logger.info('Starting database setup...');

        // First connect to postgres database to create chronologicon database
        const postgresConfig = {
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 5432,
            database: 'postgres', // Connect to default postgres database first
            user: process.env.DB_USER || 'postgres',
            password: process.env.DB_PASSWORD || 'postgres',
        };

        const postgresPool = new Pool(postgresConfig);

        // Test connection to postgres database
        const client = await postgresPool.connect();
        logger.info('Connected to postgres database');

        // Create chronologicon database if it doesn't exist
        try {
            await client.query('CREATE DATABASE chronologicon');
            logger.info('Created chronologicon database');
        } catch (error) {
            if (error.code === '42P04') {
                logger.info('chronologicon database already exists');
            } else {
                throw error;
            }
        }

        client.release();
        await postgresPool.end();

        // Now connect to chronologicon database
        const chronologiconConfig = {
            host: process.env.DB_HOST || 'localhost',
            port: process.env.DB_PORT || 5432,
            database: process.env.DB_NAME || 'chronologicon',
            user: process.env.DB_USER || 'postgres',
            password: process.env.DB_PASSWORD || 'postgres',
        };

        const chronologiconPool = new Pool(chronologiconConfig);
        const chronologiconClient = await chronologiconPool.connect();
        logger.info('Connected to chronologicon database');

        // Read and execute schema
        const schemaPath = path.join(__dirname, 'schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        
        await chronologiconClient.query(schema);
        logger.info('Database schema created successfully');

        chronologiconClient.release();
        await chronologiconPool.end();

        logger.info('Database setup completed successfully');
    } catch (error) {
        logger.error('Setup failed:', error);
        process.exit(1);
    }
};

// Run setup if called directly
if (require.main === module) {
    setup();
}

module.exports = setup;
