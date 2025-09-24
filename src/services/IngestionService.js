const FileParser = require('./FileParser');
const HistoricalEventService = require('./HistoricalEventService');
const logger = require('../utils/logger');

class IngestionService {
    constructor() {
        this.fileParser = new FileParser();
        this.eventService = new HistoricalEventService();
    }

    // Process ingestion job with detailed progress tracking
    async processIngestionJob(job) {
        const { filePath } = job.data;
        
        try {
            logger.info(`Starting ingestion for file: ${filePath}`);
            
            // Read file to get total lines first
            const fs = require('fs');
            const readline = require('readline');
            
            const fileStream = fs.createReadStream(filePath);
            const rl = readline.createInterface({
                input: fileStream,
                crlfDelay: Infinity
            });

            let totalLines = 0;
            for await (const line of rl) {
                if (line.trim()) totalLines++;
            }
            fileStream.close();

            // Update job with total lines
            job.totalLines = totalLines;
            job.progress = 10;

            logger.info(`File has ${totalLines} non-empty lines`);
            
            // Parse the file with progress updates
            const result = await this.parseFileWithProgress(filePath, job);
            
            // Update job with parsing results
            job.processedLines = result.events.length;
            job.errorLines = result.stats.invalidLines;
            job.errors = result.stats.errors.map(err => `Line ${err.line}: ${err.error}`);
            job.progress = 50;
            
            if (result.events.length === 0) {
                throw new Error('No valid events found in file');
            }

            logger.info(`Parsed ${result.events.length} events from file`);
            
            // Bulk insert events
            const insertResult = await this.eventService.bulkInsertEvents(result.events);
            
            // Update progress
            job.progress = 90;
            
            const finalResult = {
                filePath,
                eventsParsed: result.events.length,
                eventsInserted: insertResult.inserted,
                insertErrors: insertResult.errors,
                parsingStats: result.stats,
                processingTime: Date.now() - job.startedAt.getTime()
            };

            // Update progress
            job.progress = 100;
            
            logger.info(`Ingestion completed: ${insertResult.inserted} events inserted`);
            return finalResult;
            
        } catch (error) {
            logger.error(`Ingestion failed for file ${filePath}:`, error);
            throw error;
        }
    }

    // Parse file with progress updates
    async parseFileWithProgress(filePath, job) {
        const fs = require('fs');
        const readline = require('readline');
        const HistoricalEvent = require('../models/HistoricalEvent');
        const path = require('path');

        const fileStream = fs.createReadStream(filePath);
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity
        });

        const events = [];
        const stats = {
            totalLines: 0,
            validEvents: 0,
            invalidLines: 0,
            errors: []
        };

        let lineNumber = 0;
        const progressInterval = Math.max(1, Math.floor(job.totalLines / 20)); // Update every 5%

        for await (const line of rl) {
            lineNumber++;
            stats.totalLines++;

            // Skip empty lines
            if (!line.trim()) {
                continue;
            }

            try {
                const event = HistoricalEvent.fromFileLine(line, lineNumber, path.basename(filePath));
                event.validate();
                events.push(event);
                stats.validEvents++;
            } catch (error) {
                stats.invalidLines++;
                stats.errors.push({
                    line: lineNumber,
                    content: line.substring(0, 100) + (line.length > 100 ? '...' : ''),
                    error: error.message
                });
                logger.warn(`Invalid line ${lineNumber}: ${error.message}`);
            }

            // Update progress periodically
            if (lineNumber % progressInterval === 0) {
                const progress = Math.min(40, Math.floor((lineNumber / job.totalLines) * 40) + 10);
                job.progress = progress;
            }
        }

        return { events, stats };
    }

    // Process multiple files
    async processMultipleFiles(filePaths) {
        const results = [];
        
        for (const filePath of filePaths) {
            try {
                const result = await this.fileParser.parseFile(filePath);
                const insertResult = await this.eventService.bulkInsertEvents(result.events);
                
                results.push({
                    filePath,
                    eventsParsed: result.events.length,
                    eventsInserted: insertResult.inserted,
                    insertErrors: insertResult.errors,
                    parsingStats: result.stats
                });
            } catch (error) {
                results.push({
                    filePath,
                    error: error.message
                });
            }
        }
        
        return results;
    }

    // Get ingestion statistics
    async getIngestionStats() {
        try {
            const stats = await this.eventService.getStatistics();
            return {
                totalEvents: stats.total_events,
                earliestEvent: stats.earliest_event,
                latestEvent: stats.latest_event,
                averageDuration: stats.avg_duration_minutes
            };
        } catch (error) {
            logger.error('Error getting ingestion stats:', error);
            throw error;
        }
    }
}

module.exports = IngestionService;
