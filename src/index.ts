import express from 'express';
import cors from 'cors';
import { config, validateConfig } from './config';
import logger from './utils/logger';
import { ImapService } from './services/imapService';
import { ElasticsearchService } from './services/elasticsearchService';
import { AICategorizationService } from './services/aiCategorizationService';
import { RAGService } from './services/ragService';
import { WebhookService } from './services/webhookService';
import { EmailController } from './controllers/emailController';
import { EmailDocument } from './types';

class ReachInboxApp {
  private app: express.Application;
  private imapService!: ImapService;
  private elasticsearchService!: ElasticsearchService;
  private aiCategorizationService!: AICategorizationService;
  private ragService!: RAGService;
  private webhookService!: WebhookService;
  private emailController!: EmailController;

  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.initializeServices();
    this.setupRoutes();
    this.setupEmailProcessing();
  }

  /**
   * Setup Express middleware
   */
  private setupMiddleware(): void {
    this.app.use(cors());
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true }));

    // Request logging middleware
    this.app.use((req, res, next) => {
      logger.info(`${req.method} ${req.path}`, {
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });
      next();
    });
  }

  /**
   * Initialize all services
   */
  private initializeServices(): void {
    // Validate configuration
    const configValidation = validateConfig();
    if (!configValidation.isValid) {
      logger.error('Configuration validation failed:', configValidation.errors);
      throw new Error(`Configuration errors: ${configValidation.errors.join(', ')}`);
    }

    // Initialize services
    this.imapService = new ImapService(config.imap);
    this.elasticsearchService = new ElasticsearchService();
    this.aiCategorizationService = new AICategorizationService();
    this.ragService = new RAGService();
    this.webhookService = new WebhookService();

    // Initialize controller
    this.emailController = new EmailController(
      this.elasticsearchService,
      this.aiCategorizationService,
      this.ragService,
      this.webhookService,
      this.imapService
    );

    logger.info('All services initialized successfully');
  }

  /**
   * Setup API routes
   */
  private setupRoutes(): void {
    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'reachinbox-onebox'
      });
    });

    // API routes
    this.app.get('/api/accounts', this.emailController.getAccounts.bind(this.emailController));
    this.app.get('/api/emails', this.emailController.getAllEmails.bind(this.emailController));
    this.app.get('/api/emails/search', this.emailController.searchEmails.bind(this.emailController));
    this.app.get('/api/emails/stats', this.emailController.getEmailStats.bind(this.emailController));
    this.app.get('/api/emails/:id', this.emailController.getEmailById.bind(this.emailController));
    this.app.get('/api/emails/account/:accountId', this.emailController.getEmailsByAccount.bind(this.emailController));
    this.app.get('/api/emails/category/:category', this.emailController.getEmailsByCategory.bind(this.emailController));
    this.app.post('/api/emails/:id/suggest-reply', this.emailController.generateSuggestedReply.bind(this.emailController));

    // Test endpoints
    this.app.post('/api/test/categorization', this.emailController.testCategorization.bind(this.emailController));
    this.app.post('/api/test/rag', this.emailController.testRAGService.bind(this.emailController));
    this.app.post('/api/test/webhooks', this.emailController.testWebhooks.bind(this.emailController));
    this.app.get('/api/test/health', this.emailController.getHealthStatus.bind(this.emailController));

    // Serve static files for frontend
    this.app.use(express.static('public'));

    // Catch-all route for SPA
    this.app.get('*', (req, res) => {
      res.sendFile('index.html', { root: 'public' });
    });

    logger.info('API routes configured');
  }

  /**
   * Setup email processing pipeline
   */
  private setupEmailProcessing(): void {
    // Listen for new emails from IMAP service
    this.imapService.on('newEmail', async (email: EmailDocument) => {
      try {
        logger.info(`Processing new email: ${email.id}`);

        // Step 1: Index email in Elasticsearch
        await this.elasticsearchService.indexEmail(email);
        logger.info(`Indexed email: ${email.id}`);

        // Step 2: Categorize email using AI
        const categorization = await this.aiCategorizationService.categorizeEmail(email);
        email.aiCategory = categorization.category;

        // Step 3: Update email with AI category
        await this.elasticsearchService.updateEmailCategory(email.id, categorization.category);
        logger.info(`Categorized email ${email.id} as: ${categorization.category}`);

        // Step 4: Trigger webhooks based on category
        if (categorization.category === 'Interested') {
          await this.webhookService.triggerInterestedEmailWebhooks(email);
          logger.info(`Triggered interested email webhooks for: ${email.id}`);
        } else if (categorization.category === 'Meeting Booked') {
          await this.webhookService.triggerMeetingBookedWebhooks(email);
          logger.info(`Triggered meeting booked webhooks for: ${email.id}`);
        } else if (categorization.category === 'Spam') {
          await this.webhookService.triggerSpamDetectedWebhooks(email);
          logger.info(`Triggered spam detected webhooks for: ${email.id}`);
        }

        logger.info(`Completed processing email: ${email.id}`);
      } catch (error) {
        logger.error(`Error processing email ${email.id}:`, error);
      }
    });

    logger.info('Email processing pipeline configured');
  }

  /**
   * Start the application
   */
  public async start(): Promise<void> {
    try {
      // Initialize Elasticsearch index
      await this.elasticsearchService.initializeIndex();
      logger.info('Elasticsearch index initialized');

      // Start IMAP service
      await this.imapService.start();
      logger.info('IMAP service started');

      // Start Express server
      this.app.listen(config.port, () => {
        logger.info(`ReachInbox Onebox server running on port ${config.port}`);
        logger.info(`Health check: http://localhost:${config.port}/health`);
        logger.info(`API documentation: http://localhost:${config.port}/api`);
      });

    } catch (error) {
      logger.error('Failed to start application:', error);
      process.exit(1);
    }
  }

  /**
   * Graceful shutdown
   */
  public async shutdown(): Promise<void> {
    logger.info('Shutting down ReachInbox Onebox...');

    try {
      await this.imapService.stop();
      logger.info('IMAP service stopped');
    } catch (error) {
      logger.error('Error stopping IMAP service:', error);
    }

    logger.info('ReachInbox Onebox shutdown complete');
  }
}

// Create and start the application
const app = new ReachInboxApp();

// Handle graceful shutdown
process.on('SIGINT', async () => {
  await app.shutdown();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await app.shutdown();
  process.exit(0);
});

// Start the application
app.start().catch((error) => {
  logger.error('Failed to start application:', error);
  process.exit(1);
});

export default app;
