const fs = require('fs');
const readline = require('readline');
const path = require('path');
const HistoricalEvent = require('../models/HistoricalEvent');
const logger = require('../utils/logger');

class FileParser {
    constructor() {
        this.stats = {
            totalLines: 0,
            validEvents: 0,
            invalidLines: 0,
            errors: []
        };
    }

    // Parse a single file
    async parseFile(filePath) {
        logger.info(`Starting to parse file: ${filePath}`);
        
        if (!fs.existsSync(filePath)) {
            throw new Error(`File not found: ${filePath}`);
        }

        const fileStream = fs.createReadStream(filePath);
        const rl = readline.createInterface({
            input: fileStream,
            crlfDelay: Infinity
        });

        const events = [];
        let lineNumber = 0;

        for await (const line of rl) {
            lineNumber++;
            this.stats.totalLines++;

            // Skip empty lines
            if (!line.trim()) {
                continue;
            }

            try {
                const event = HistoricalEvent.fromFileLine(line, lineNumber, path.basename(filePath));
                event.validate();
                events.push(event);
                this.stats.validEvents++;
            } catch (error) {
                this.stats.invalidLines++;
                this.stats.errors.push({
                    line: lineNumber,
                    content: line.substring(0, 100) + (line.length > 100 ? '...' : ''),
                    error: error.message
                });
                logger.warn(`Invalid line ${lineNumber}: ${error.message}`);
            }
        }

        logger.info(`File parsing completed`, {
            file: filePath,
            stats: this.stats
        });

        return {
            events,
            stats: this.stats
        };
    }

    // Parse multiple files
    async parseFiles(filePaths) {
        const allEvents = [];
        const allStats = {
            totalFiles: filePaths.length,
            totalLines: 0,
            validEvents: 0,
            invalidLines: 0,
            errors: []
        };

        for (const filePath of filePaths) {
            try {
                this.stats = {
                    totalLines: 0,
                    validEvents: 0,
                    invalidLines: 0,
                    errors: []
                };

                const result = await this.parseFile(filePath);
                allEvents.push(...result.events);
                
                allStats.totalLines += result.stats.totalLines;
                allStats.validEvents += result.stats.validEvents;
                allStats.invalidLines += result.stats.invalidLines;
                allStats.errors.push(...result.stats.errors);
            } catch (error) {
                logger.error(`Error parsing file ${filePath}:`, error);
                allStats.errors.push({
                    file: filePath,
                    error: error.message
                });
            }
        }

        return {
            events: allEvents,
            stats: allStats
        };
    }

    // Get parsing statistics
    getStats() {
        return this.stats;
    }

    // Reset statistics
    resetStats() {
        this.stats = {
            totalLines: 0,
            validEvents: 0,
            invalidLines: 0,
            errors: []
        };
    }
}

module.exports = FileParser;
