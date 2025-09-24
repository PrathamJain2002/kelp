# Chronologicon Engine - Temporal Gap Finder and Event Influence Spreader

A robust Node.js backend service for processing, storing, and querying historical event data to reconstruct and analyze complete timelines. Built for ArchaeoData Inc. to help unearth and reconstruct historical timelines from disparate data sources.

## Overview

The Chronologicon Engine is designed to handle fragmented historical data from various sources, parse it into structured events, and provide powerful querying capabilities for timeline reconstruction and analysis. It features three core components:

1. **Temporal Gap Finder**: Identifies missing periods in historical timelines
2. **Event Influence Spreader**: Calculates shortest temporal paths between events
3. **Timeline Reconstruction**: Builds hierarchical event relationships

## Features

- **Robust Data Ingestion**: Parse large text files containing historical event fragments
- **PostgreSQL Database**: Optimized schema with proper indexing and relationships
- **RESTful API**: Complete API for data management and querying
- **Timeline Reconstruction**: Build hierarchical event relationships
- **Temporal Gap Analysis**: Identify gaps in historical timelines
- **Event Influence Analysis**: Find shortest temporal paths between events
- **Asynchronous Processing**: Job-based file ingestion with progress tracking
- **Error Handling**: Comprehensive error handling and logging
- **File Upload**: Support for bulk data ingestion via file uploads

## Database Schema

The system uses PostgreSQL with the following key features:

- **historical_events** table with UUID primary keys
- **Parent-child relationships** for hierarchical event structures
- **Generated columns** for duration calculations
- **JSONB metadata** for flexible additional data storage
- **Comprehensive indexing** for optimal query performance
- **Temporal gap analysis** functions
- **Timeline reconstruction** views

See `src/database/schema.sql` for the complete DDL script.

## API Endpoints

### Core Events Management
- `GET /api/events` - List all events with pagination
- `GET /api/events/:eventId` - Get specific event by ID
- `POST /api/events` - Create a new event
- `GET /api/events/search` - Advanced search with filtering and pagination

### Data Ingestion
- `POST /api/events/ingest` - Ingest historical data file (async)
- `POST /api/events/ingest/upload` - Upload and ingest file (async)
- `GET /api/events/ingestion-status/:jobId` - Get ingestion job status

### Timeline Analysis
- `GET /api/timeline/:rootEventId` - Get hierarchical timeline for root event
- `GET /api/timeline/roots` - Get all root events (events without parents)
- `GET /api/timeline/:rootEventId/stats` - Get timeline statistics
- `GET /api/timeline/:rootEventId/gaps` - Find gaps in specific timeline

### Insights & Analytics
- `GET /api/insights/overlapping-events` - Find overlapping event pairs
- `GET /api/insights/temporal-gaps` - Find largest temporal gaps
- `GET /api/insights/event-influence` - Calculate shortest temporal path between events

## Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd chronologicon-engine
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment variables**
   ```bash
   cp env.example .env
   # Edit .env with your database configuration
   ```

4. **Set up PostgreSQL database**
   ```bash
   # Create database
   createdb chronologicon
   
   # Run migrations
   npm run migrate
   ```

5. **Seed sample data (optional)**
   ```bash
   npm run seed
   ```

6. **Start the server**
   ```bash
   # Development
   npm run dev
   
   # Production
   npm start
   ```

## Data Format

Historical data files should follow this format:
```
EVENT_ID|EVENT_NAME|START_DATE_ISO|END_DATE_ISO|PARENT_ID_OR_NULL|DESCRIPTION
```

Example:
```
a1b2c3d4-e5f6-7890-1234-567890abcdef|Founding of ArchaeoData|2023-01-01T10:00:00Z|2023-01-01T11:30:00Z|NULL|Initial establishment of the company.
```

## Comprehensive API Documentation

### 1. Core Events Management

#### GET /api/events
List all events with pagination.

**Query Parameters:**
- `page` (optional): Page number (default: 1)
- `limit` (optional): Results per page (default: 10)

**Example:**
```bash
curl "http://localhost:3000/api/events?page=1&limit=5"
```

**Response:**
```json
{
  "events": [...],
  "pagination": {
    "page": 1,
    "limit": 5,
    "total": 25,
    "pages": 5
  }
}
```

#### GET /api/events/search
Advanced search with filtering and pagination.

**Query Parameters:**
- `name` (optional): Partial match for event name (case-insensitive)
- `start_date_after` (optional): Events starting after this ISO 8601 date
- `end_date_before` (optional): Events ending before this ISO 8601 date
- `sortBy` (optional): Field to sort by (start_date, event_name, duration_minutes)
- `sortOrder` (optional): asc or desc (default: asc)
- `page` (optional): Page number (default: 1)
- `limit` (optional): Results per page (default: 10)

**Examples:**
```bash
# Search by name
curl "http://localhost:3000/api/events/search?name=phase&sortBy=start_date&sortOrder=asc&page=1&limit=5"

# Filter by date range
curl "http://localhost:3000/api/events/search?start_date_after=2023-01-05T00:00:00Z&end_date_before=2023-01-10T23:59:59Z"

# Sort by event name descending
curl "http://localhost:3000/api/events/search?sortBy=event_name&sortOrder=desc&page=1&limit=3"
```

### 2. Data Ingestion

#### POST /api/events/ingest
Ingest historical data file from server path (asynchronous).

**Request Body:**
```json
{
  "filePath": "sample_data/historical_data_1.txt"
}
```

**Example:**
```bash
curl -X POST http://localhost:3000/api/events/ingest \
  -H "Content-Type: application/json" \
  -d '{"filePath": "sample_data/historical_data_1.txt"}'
```

**Response:**
```json
{
  "success": true,
  "jobId": "ingest-12345-abcde",
  "message": "Ingestion job started"
}
```

#### POST /api/events/ingest/upload
Upload and ingest file (asynchronous).

**Request:**
```bash
curl -X POST http://localhost:3000/api/events/ingest/upload \
  -F "file=@sample_data/historical_data_1.txt"
```

#### GET /api/events/ingestion-status/:jobId
Get ingestion job status and progress.

**Example:**
```bash
curl "http://localhost:3000/api/events/ingestion-status/ingest-12345-abcde"
```

**Response (Processing):**
```json
{
  "jobId": "ingest-12345-abcde",
  "status": "PROCESSING",
  "processedLines": 10,
  "errorLines": 2,
  "totalLines": 15,
  "errors": [
    "Line 11: Malformed entry: 'malformed-id-1|Broken Event|2023-01-02T09:00:00Z|2023-01-02T10:00:00Z|NULL|Missing one field.'"
  ]
}
```

**Response (Completed):**
```json
{
  "jobId": "ingest-12345-abcde",
  "status": "COMPLETED",
  "processedLines": 10,
  "errorLines": 2,
  "totalLines": 12,
  "errors": [...],
  "startTime": "2023-06-25T10:00:00Z",
  "endTime": "2023-06-25T10:00:05Z"
}
```

### 3. Timeline Analysis

#### GET /api/timeline/:rootEventId
Get hierarchical timeline for a root event.

**Example:**
```bash
curl "http://localhost:3000/api/timeline/a1b2c3d4-e5f6-7890-1234-567890abcdef"
```

**Response:**
```json
{
  "event_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
  "event_name": "Founding of ArchaeoData",
  "description": "Initial establishment of the company",
  "start_date": "2023-01-01T10:00:00.000Z",
  "end_date": "2023-01-01T11:30:00.000Z",
  "duration_minutes": 90,
  "parent_event_id": null,
  "children": [
    {
      "event_id": "f7e6d5c4-b3a2-1098-7654-3210fedcba98",
      "event_name": "Phase 1 Research",
      "description": "Early research on data fragmentation techniques",
      "start_date": "2023-01-01T10:30:00.000Z",
      "end_date": "2023-01-01T11:00:00.000Z",
      "duration_minutes": 30,
      "parent_event_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
      "children": [...]
    }
  ]
}
```

#### GET /api/timeline/roots
Get all root events (events without parents).

**Example:**
```bash
curl "http://localhost:3000/api/timeline/roots"
```

### 4. Insights & Analytics

#### GET /api/insights/overlapping-events
Find overlapping event pairs within a date range.

**Query Parameters:**
- `startDate` (required): Start of analysis period (ISO 8601)
- `endDate` (required): End of analysis period (ISO 8601)

**Example:**
```bash
curl "http://localhost:3000/api/insights/overlapping-events?startDate=2023-01-01T00:00:00Z&endDate=2023-01-31T23:59:59Z"
```

**Response:**
```json
[
  {
    "overlappingEventPairs": [
      {
        "event_id": "a1b2c3d4-e5f6-7890-1234-567890abcdef",
        "event_name": "Founding of ArchaeoData",
        "start_date": "2023-01-01T10:00:00.000Z",
        "end_date": "2023-01-01T11:30:00.000Z"
      },
      {
        "event_id": "f7e6d5c4-b3a2-1098-7654-3210fedcba98",
        "event_name": "Phase 1 Research",
        "start_date": "2023-01-01T10:30:00.000Z",
        "end_date": "2023-01-01T11:00:00.000Z"
      }
    ],
    "overlap_duration_minutes": 30
  }
]
```

#### GET /api/insights/temporal-gaps
Find the largest temporal gap within a date range.

**Query Parameters:**
- `startDate` (required): Start of analysis period (ISO 8601)
- `endDate` (required): End of analysis period (ISO 8601)

**Example:**
```bash
curl "http://localhost:3000/api/insights/temporal-gaps?startDate=2023-01-01T00:00:00Z&endDate=2023-01-20T00:00:00Z"
```

**Response (Gap Found):**
```json
{
  "largestGap": {
    "startOfGap": "2023-01-10T16:00:00.000Z",
    "endOfGap": "2023-01-15T09:00:00.000Z",
    "durationMinutes": 6780,
    "precedingEvent": {
      "event_id": "9b8a7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
      "event_name": "Marketing Campaign Launch",
      "end_date": "2023-01-10T16:00:00.000Z"
    },
    "succeedingEvent": {
      "event_id": "0d9e8f7a-6b5c-4d3e-2f1a-0b9c8d7e6f5a",
      "event_name": "Customer Onboarding Phase",
      "start_date": "2023-01-15T09:00:00.000Z"
    }
  },
  "message": "Largest temporal gap identified."
}
```

**Response (No Gap):**
```json
{
  "largestGap": null,
  "message": "No significant temporal gaps found within the specified range, or too few events."
}
```

#### GET /api/insights/event-influence
Calculate shortest temporal path between two events.

**Query Parameters:**
- `sourceEventId` (required): UUID of the starting event
- `targetEventId` (required): UUID of the destination event

**Example:**
```bash
curl "http://localhost:3000/api/insights/event-influence?sourceEventId=d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a&targetEventId=c6d7e8f9-a0b1-c2d3-e4f5-a6b7c8d9e0f1"
```

**Response (Path Found):**
```json
{
  "sourceEventId": "d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a",
  "targetEventId": "c6d7e8f9-a0b1-c2d3-e4f5-a6b7c8d9e0f1",
  "shortestPath": [
    {
      "event_id": "d1e2f3a4-b5c6-7d8e-9f0a-1b2c3d4e5f6a",
      "event_name": "Project Gaia Initiation",
      "duration_minutes": 60
    },
    {
      "event_id": "a4b5c6d7-e8f9-a0b1-c2d3-e4f5a6b7c8d9",
      "event_name": "Algorithm Development",
      "duration_minutes": 480
    },
    {
      "event_id": "b5c6d7e8-f9a0-b1c2-d3e4-f5a6b7c8d9e0",
      "event_name": "Model Training",
      "duration_minutes": 960
    },
    {
      "event_id": "c6d7e8f9-a0b1-c2d3-e4f5-a6b7c8d9e0f1",
      "event_name": "Deployment Planning",
      "duration_minutes": 180
    }
  ],
  "totalDurationMinutes": 1680,
  "message": "Shortest temporal path found from source to target event."
}
```

**Response (No Path):**
```json
{
  "sourceEventId": "9b8a7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
  "targetEventId": "c8d7e6f5-a4b3-2109-8765-4321fedcba98",
  "shortestPath": [],
  "totalDurationMinutes": 0,
  "message": "No temporal path found from source to target event."
}
```

## Key Design Choices and Implementation

### 1. Database Design
- **PostgreSQL**: Chosen for robust ACID compliance and advanced features
- **UUID Primary Keys**: Ensures global uniqueness and prevents ID conflicts
- **Generated Columns**: `duration_minutes` automatically calculated from timestamps
- **JSONB Metadata**: Flexible storage for additional event properties
- **Comprehensive Indexing**: Optimized for common query patterns (date ranges, parent-child relationships)
- **Foreign Key Constraints**: Maintains referential integrity with `ON DELETE SET NULL`

### 2. Architecture Patterns
- **Layered Architecture**: Clear separation between controllers, services, and data access
- **Service Layer**: Business logic encapsulated in dedicated service classes
- **Repository Pattern**: Database operations abstracted through service layer
- **Dependency Injection**: Services injected into controllers for testability

### 3. Temporal Gap Finder Implementation
- **SQL Window Functions**: Uses `LAG()` to identify gaps between consecutive events
- **Efficient Querying**: Single query with CTE (Common Table Expression) for performance
- **Flexible Date Ranges**: Supports arbitrary time periods for gap analysis
- **Preceding/Succeeding Events**: Provides context around identified gaps

### 4. Event Influence Spreader Algorithm
- **Breadth-First Search (BFS)**: Finds shortest path in event hierarchy graph
- **Bidirectional Traversal**: Explores both parent-child and child-parent relationships
- **Duration-Based Cost**: Uses event duration as path cost for temporal analysis
- **Graph Construction**: Builds adjacency list from parent-child relationships
- **Path Reconstruction**: Tracks complete path from source to target event

### 5. Asynchronous Processing
- **Job Queue System**: In-memory job tracking for file ingestion
- **Progress Tracking**: Real-time updates on processing status
- **Error Handling**: Continues processing valid lines despite malformed entries
- **Bulk Operations**: Efficient database insertion for large datasets

### 6. API Design
- **RESTful Principles**: Consistent HTTP methods and status codes
- **Comprehensive Filtering**: Multiple query parameters for flexible searching
- **Pagination**: Efficient handling of large result sets
- **Structured Responses**: Consistent JSON response format with metadata
- **Error Handling**: Detailed error messages with appropriate HTTP status codes

### 7. Data Validation
- **UUID Validation**: Strict format checking for event IDs
- **Date Validation**: ISO 8601 timestamp validation with timezone support
- **File Format Validation**: Line-by-line parsing with error reporting
- **Input Sanitization**: Protection against malformed data

### 8. Performance Optimizations
- **Connection Pooling**: PostgreSQL connection pool for concurrent requests
- **Database Indexing**: Strategic indexes on frequently queried columns
- **Query Optimization**: Efficient SQL with proper joins and filtering
- **Memory Management**: Streaming file processing for large datasets

## Project Structure

```
src/
├── controllers/          # API controllers
│   ├── HistoricalEventController.js
│   ├── IngestionController.js
│   ├── InsightsController.js
│   └── TimelineController.js
├── database/            # Database connection and migrations
│   ├── connection.js    # PostgreSQL connection pool
│   ├── schema.sql       # DDL script for database setup
│   ├── migrate.js       # Database migration runner
│   └── seed.js          # Sample data seeding
├── models/              # Data models and validation
│   └── HistoricalEvent.js
├── routes/              # API route definitions
│   ├── historicalEvents.js
│   ├── ingestion.js
│   ├── insights.js
│   └── timeline.js
├── services/            # Business logic services
│   ├── FileParser.js
│   ├── HistoricalEventService.js
│   ├── IngestionService.js
│   ├── InsightsService.js
│   ├── JobQueue.js
│   └── TimelineService.js
├── utils/               # Utility functions and logging
│   └── logger.js
├── app.js               # Express app configuration
└── server.js            # Server entry point

sample_data/             # Sample historical data files
├── historical_data_1.txt
└── historical_data_2.txt

logs/                    # Application logs
├── combined.log
└── error.log
```

## Error Handling

The system includes comprehensive error handling:

- **File parsing errors**: Invalid lines are logged but don't stop processing
- **Database errors**: Proper transaction handling and rollback
- **API errors**: Structured error responses with appropriate HTTP status codes
- **Logging**: Winston-based logging with multiple levels and file rotation

## Performance Features

- **Database indexing**: Optimized indexes for common query patterns
- **Pagination**: Efficient pagination for large datasets
- **Connection pooling**: PostgreSQL connection pooling for better performance
- **Bulk operations**: Efficient bulk data insertion
- **Query optimization**: Optimized SQL queries with proper joins

## Development

### Running Tests
```bash
npm test
```

### Database Migration
```bash
npm run migrate
```

### Code Style
The project follows standard Node.js conventions and includes proper error handling and logging throughout.

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## Support

For support and questions, please contact the development team at ArchaeoData Inc.
