const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');

class JobQueue {
    constructor() {
        this.jobs = new Map();
        this.running = false;
    }

    // Create a new job
    createJob(type, data) {
        const jobId = `${type}-${uuidv4()}`;
        const job = {
            id: jobId,
            type,
            status: 'PENDING',
            createdAt: new Date(),
            startedAt: null,
            completedAt: null,
            data,
            result: null,
            error: null,
            progress: 0,
            processedLines: 0,
            errorLines: 0,
            totalLines: 0,
            errors: []
        };

        this.jobs.set(jobId, job);
        logger.info(`Created job: ${jobId}`);
        return jobId;
    }

    // Get job status
    getJob(jobId) {
        return this.jobs.get(jobId);
    }

    // Update job status
    updateJob(jobId, updates) {
        const job = this.jobs.get(jobId);
        if (job) {
            Object.assign(job, updates);
            logger.debug(`Updated job ${jobId}:`, updates);
        }
        return job;
    }

    // Start job processing
    async startJob(jobId, processor) {
        const job = this.jobs.get(jobId);
        if (!job) {
            throw new Error(`Job ${jobId} not found`);
        }

        try {
            this.updateJob(jobId, {
                status: 'PROCESSING',
                startedAt: new Date()
            });

            logger.info(`Starting job: ${jobId}`);
            const result = await processor(job);
            
            this.updateJob(jobId, {
                status: 'COMPLETED',
                completedAt: new Date(),
                result,
                progress: 100
            });

            logger.info(`Completed job: ${jobId}`);
            return result;
        } catch (error) {
            this.updateJob(jobId, {
                status: 'FAILED',
                completedAt: new Date(),
                error: error.message
            });

            logger.error(`Failed job ${jobId}:`, error);
            throw error;
        }
    }

    // Get all jobs (for debugging)
    getAllJobs() {
        return Array.from(this.jobs.values());
    }

    // Clean up old completed jobs
    cleanup(maxAge = 24 * 60 * 60 * 1000) { // 24 hours
        const cutoff = new Date(Date.now() - maxAge);
        let cleaned = 0;

        for (const [jobId, job] of this.jobs.entries()) {
            if (job.status === 'completed' || job.status === 'failed') {
                if (job.completedAt && job.completedAt < cutoff) {
                    this.jobs.delete(jobId);
                    cleaned++;
                }
            }
        }

        if (cleaned > 0) {
            logger.info(`Cleaned up ${cleaned} old jobs`);
        }
    }
}

// Create singleton instance
const jobQueue = new JobQueue();

// Clean up old jobs every hour
setInterval(() => {
    jobQueue.cleanup();
}, 60 * 60 * 1000);

module.exports = jobQueue;
