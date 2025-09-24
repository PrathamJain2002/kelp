const jobQueue = require('../services/JobQueue');
const IngestionService = require('../services/IngestionService');
const logger = require('../utils/logger');

class IngestionController {
    constructor() {
        this.ingestionService = new IngestionService();
    }

    // Start asynchronous ingestion
    async startIngestion(req, res) {
        try {
            const { filePath } = req.body;

            if (!filePath) {
                return res.status(400).json({
                    success: false,
                    error: 'filePath is required'
                });
            }

            // Create ingestion job
            const jobId = jobQueue.createJob('ingest', { filePath });

            // Start processing in background
            setImmediate(async () => {
                try {
                    await jobQueue.startJob(jobId, (job) => 
                        this.ingestionService.processIngestionJob(job)
                    );
                } catch (error) {
                    logger.error(`Background job ${jobId} failed:`, error);
                }
            });

            res.status(202).json({
                status: 'Ingestion initiated',
                jobId,
                message: `Check /api/events/ingestion-status/${jobId} for updates.`
            });

        } catch (error) {
            logger.error('Error starting ingestion:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get ingestion job status
    async getIngestionStatus(req, res) {
        try {
            const { jobId } = req.params;
            const job = jobQueue.getJob(jobId);

            if (!job) {
                return res.status(404).json({
                    success: false,
                    error: 'Job not found'
                });
            }

            // Base response structure
            const response = {
                jobId: job.id,
                status: job.status,
                processedLines: job.processedLines || 0,
                errorLines: job.errorLines || 0,
                totalLines: job.totalLines || 0,
                errors: job.errors || []
            };

            // Add status-specific fields
            if (job.status === 'PROCESSING') {
                // Processing status - no additional fields needed
            } else if (job.status === 'COMPLETED') {
                response.startTime = job.startedAt ? job.startedAt.toISOString() : null;
                response.endTime = job.completedAt ? job.completedAt.toISOString() : null;
            } else if (job.status === 'FAILED') {
                response.startTime = job.startedAt ? job.startedAt.toISOString() : null;
                response.endTime = job.completedAt ? job.completedAt.toISOString() : null;
                response.error = job.error;
            }

            res.json(response);

        } catch (error) {
            logger.error('Error getting ingestion status:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get all ingestion jobs (for debugging)
    async getAllJobs(req, res) {
        try {
            const jobs = jobQueue.getAllJobs();
            res.json({
                success: true,
                data: jobs
            });
        } catch (error) {
            logger.error('Error getting all jobs:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Get ingestion statistics
    async getIngestionStats(req, res) {
        try {
            const stats = await this.ingestionService.getIngestionStats();
            res.json({
                success: true,
                data: stats
            });
        } catch (error) {
            logger.error('Error getting ingestion stats:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    // Upload file and start ingestion
    async uploadAndIngest(req, res) {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'No file uploaded'
                });
            }

            const filePath = req.file.path;
            
            // Create ingestion job
            const jobId = jobQueue.createJob('ingest', { filePath });

            // Start processing in background
            setImmediate(async () => {
                try {
                    await jobQueue.startJob(jobId, (job) => 
                        this.ingestionService.processIngestionJob(job)
                    );
                } catch (error) {
                    logger.error(`Background job ${jobId} failed:`, error);
                }
            });

            res.status(202).json({
                status: 'File uploaded and ingestion initiated',
                jobId,
                message: `Check /api/events/ingestion-status/${jobId} for updates.`
            });

        } catch (error) {
            logger.error('Error uploading and ingesting file:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

module.exports = IngestionController;
