-- Chronologicon Engine Database Schema
-- Historical Events Table

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE IF NOT EXISTS historical_events (
    event_id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    event_name VARCHAR(255) NOT NULL,
    description TEXT,
    start_date TIMESTAMP WITH TIME ZONE NOT NULL,
    end_date TIMESTAMP WITH TIME ZONE NOT NULL,
    duration_minutes INTEGER GENERATED ALWAYS AS (
        EXTRACT(EPOCH FROM (end_date - start_date)) / 60
    ) STORED,
    parent_event_id UUID REFERENCES historical_events(event_id) ON DELETE SET NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_historical_events_start_date ON historical_events(start_date);
CREATE INDEX IF NOT EXISTS idx_historical_events_end_date ON historical_events(end_date);
CREATE INDEX IF NOT EXISTS idx_historical_events_parent_id ON historical_events(parent_event_id);
CREATE INDEX IF NOT EXISTS idx_historical_events_duration ON historical_events(duration_minutes);
CREATE INDEX IF NOT EXISTS idx_historical_events_metadata ON historical_events USING GIN(metadata);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger to automatically update updated_at
CREATE TRIGGER update_historical_events_updated_at 
    BEFORE UPDATE ON historical_events 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- View for timeline reconstruction
CREATE OR REPLACE VIEW timeline_view AS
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
ORDER BY he.start_date ASC;

-- Function to find temporal gaps
CREATE OR REPLACE FUNCTION find_temporal_gaps(
    start_range TIMESTAMP WITH TIME ZONE,
    end_range TIMESTAMP WITH TIME ZONE
)
RETURNS TABLE (
    gap_start TIMESTAMP WITH TIME ZONE,
    gap_end TIMESTAMP WITH TIME ZONE,
    gap_duration_minutes INTEGER
) AS $$
BEGIN
    RETURN QUERY
    WITH ordered_events AS (
        SELECT 
            start_date,
            end_date,
            LAG(end_date) OVER (ORDER BY start_date) as prev_end_date
        FROM historical_events
        WHERE start_date <= end_range AND end_date >= start_range
        ORDER BY start_date
    )
    SELECT 
        prev_end_date as gap_start,
        start_date as gap_end,
        EXTRACT(EPOCH FROM (start_date - prev_end_date)) / 60 as gap_duration_minutes
    FROM ordered_events
    WHERE prev_end_date IS NOT NULL 
        AND start_date > prev_end_date
        AND prev_end_date >= start_range
        AND start_date <= end_range;
END;
$$ LANGUAGE plpgsql;
