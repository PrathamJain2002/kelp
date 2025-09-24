const { v4: uuidv4 } = require('uuid');
const Joi = require('joi');
const moment = require('moment');

// Validation schema for historical event
const historicalEventSchema = Joi.object({
    event_id: Joi.string().uuid().optional(),
    event_name: Joi.string().min(1).max(255).required(),
    description: Joi.string().allow('').optional(),
    start_date: Joi.date().iso().required(),
    end_date: Joi.date().iso().min(Joi.ref('start_date')).required(),
    parent_event_id: Joi.string().uuid().allow(null).optional(),
    metadata: Joi.object().default({})
});

class HistoricalEvent {
    constructor(data) {
        this.event_id = data.event_id || uuidv4();
        this.event_name = data.event_name;
        this.description = data.description || null;
        this.start_date = data.start_date;
        this.end_date = data.end_date;
        this.parent_event_id = data.parent_event_id || null;
        this.metadata = data.metadata || {};
    }

    // Validate the event data
    validate() {
        const { error, value } = historicalEventSchema.validate(this);
        if (error) {
            throw new Error(`Validation error: ${error.details[0].message}`);
        }
        return value;
    }

    // Calculate duration in minutes
    getDurationMinutes() {
        const start = moment(this.start_date);
        const end = moment(this.end_date);
        return end.diff(start, 'minutes');
    }

    // Convert to database format
    toDatabaseFormat() {
        return {
            event_id: this.event_id,
            event_name: this.event_name,
            description: this.description,
            start_date: this.start_date,
            end_date: this.end_date,
            parent_event_id: this.parent_event_id,
            metadata: this.metadata
        };
    }

    // Create from database row
    static fromDatabaseRow(row) {
        return new HistoricalEvent({
            event_id: row.event_id,
            event_name: row.event_name,
            description: row.description,
            start_date: row.start_date,
            end_date: row.end_date,
            parent_event_id: row.parent_event_id,
            metadata: row.metadata
        });
    }

    // Parse from file line
    static fromFileLine(line, lineNumber, sourceFile) {
        const parts = line.split('|');
        
        if (parts.length !== 6) {
            throw new Error(`Invalid line format at line ${lineNumber}: expected 6 fields, got ${parts.length}`);
        }

        const [event_id, event_name, start_date, end_date, parent_id, description] = parts;

        // Validate UUID format
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!uuidRegex.test(event_id)) {
            throw new Error(`Invalid UUID format at line ${lineNumber}: ${event_id}`);
        }

        // Validate parent_id if not NULL
        if (parent_id !== 'NULL' && !uuidRegex.test(parent_id)) {
            throw new Error(`Invalid parent UUID format at line ${lineNumber}: ${parent_id}`);
        }

        // Validate dates
        const startMoment = moment(start_date);
        const endMoment = moment(end_date);
        
        if (!startMoment.isValid()) {
            throw new Error(`Invalid start date format at line ${lineNumber}: ${start_date}`);
        }
        
        if (!endMoment.isValid()) {
            throw new Error(`Invalid end date format at line ${lineNumber}: ${end_date}`);
        }

        if (endMoment.isBefore(startMoment)) {
            throw new Error(`End date cannot be before start date at line ${lineNumber}`);
        }

        return new HistoricalEvent({
            event_id,
            event_name,
            description: description || null,
            start_date: startMoment.toISOString(),
            end_date: endMoment.toISOString(),
            parent_event_id: parent_id === 'NULL' ? null : parent_id,
            metadata: {
                source_file: sourceFile,
                line_number: lineNumber,
                parsed_at: new Date().toISOString()
            }
        });
    }
}

module.exports = HistoricalEvent;
