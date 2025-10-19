import { Request, Response } from 'express';
import { EmailSearchQuery, ServiceHealth } from '../types';
import { ElasticsearchService } from '../services/elasticsearchService';
import { AICategorizationService } from '../services/aiCategorizationService';
import { RAGService } from '../services/ragService';
import { WebhookService } from '../services/webhookService';
import { ImapService } from '../services/imapService';
import logger from '../utils/logger';

export class EmailController {
  constructor(
    private elasticsearchService: ElasticsearchService,
    private aiCategorizationService: AICategorizationService,
    private ragService: RAGService,
    private webhookService: WebhookService,
    private imapService: ImapService
  ) {}

  /**
   * Search emails with filters and pagination
   */
  public async searchEmails(req: Request, res: Response): Promise<void> {
    try {
      const query: EmailSearchQuery = {
        q: req.query.q as string,
        account: req.query.account as string,
        folder: req.query.folder as string,
        category: req.query.category as any,
        from: req.query.from as string,
        to: req.query.to as string,
        dateFrom: req.query.dateFrom as string,
        dateTo: req.query.dateTo as string,
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 20,
      };

      const results = await this.elasticsearchService.searchEmails(query);
      
      res.json({
        success: true,
        data: results
      });
    } catch (error) {
      logger.error('Error searching emails:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to search emails',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get all emails with pagination
   */
  public async getAllEmails(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const results = await this.elasticsearchService.getAllEmails(page, limit);
      
      res.json({
        success: true,
        data: results
      });
    } catch (error) {
      logger.error('Error getting all emails:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get emails',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get email by ID
   */
  public async getEmailById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const email = await this.elasticsearchService.getEmailById(id);

      if (!email) {
        res.status(404).json({
          success: false,
          error: 'Email not found'
        });
        return;
      }

      res.json({
        success: true,
        data: email
      });
    } catch (error) {
      logger.error(`Error getting email ${req.params.id}:`, error);
      res.status(500).json({
        success: false,
        error: 'Failed to get email',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get emails by account
   */
  public async getEmailsByAccount(req: Request, res: Response): Promise<void> {
    try {
      const { accountId } = req.params;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const results = await this.elasticsearchService.getEmailsByAccount(accountId, page, limit);
      
      res.json({
        success: true,
        data: results
      });
    } catch (error) {
      logger.error(`Error getting emails for account ${req.params.accountId}:`, error);
      res.status(500).json({
        success: false,
        error: 'Failed to get emails by account',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get emails by category
   */
  public async getEmailsByCategory(req: Request, res: Response): Promise<void> {
    try {
      const { category } = req.params;
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const results = await this.elasticsearchService.getEmailsByCategory(category, page, limit);
      
      res.json({
        success: true,
        data: results
      });
    } catch (error) {
      logger.error(`Error getting emails for category ${req.params.category}:`, error);
      res.status(500).json({
        success: false,
        error: 'Failed to get emails by category',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get email statistics
   */
  public async getEmailStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await this.elasticsearchService.getEmailStats();
      
      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      logger.error('Error getting email stats:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get email statistics',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Generate suggested reply using RAG
   */
  public async generateSuggestedReply(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      
      // Get the email first
      const email = await this.elasticsearchService.getEmailById(id);
      if (!email) {
        res.status(404).json({
          success: false,
          error: 'Email not found'
        });
        return;
      }

      // Generate suggested reply using RAG
      const ragContext = await this.ragService.generateSuggestedReply(email);
      
      res.json({
        success: true,
        data: ragContext
      });
    } catch (error) {
      logger.error(`Error generating suggested reply for email ${req.params.id}:`, error);
      res.status(500).json({
        success: false,
        error: 'Failed to generate suggested reply',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Test AI categorization
   */
  public async testCategorization(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.aiCategorizationService.testCategorization();
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      logger.error('Error testing categorization:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to test categorization',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Test RAG service
   */
  public async testRAGService(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.ragService.testRAGService();
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      logger.error('Error testing RAG service:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to test RAG service',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Test webhooks
   */
  public async testWebhooks(req: Request, res: Response): Promise<void> {
    try {
      const results = await this.webhookService.testWebhooks();
      
      res.json({
        success: true,
        data: results
      });
    } catch (error) {
      logger.error('Error testing webhooks:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to test webhooks',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get service health status
   */
  public async getHealthStatus(req: Request, res: Response): Promise<void> {
    try {
      const health: ServiceHealth = {
        elasticsearch: await this.elasticsearchService.isHealthy(),
        qdrant: true, // Qdrant health check would be implemented here
        imap: Object.values(this.imapService.getConnectionStatus()).some(status => status),
        gemini: true, // Gemini health check would be implemented here
        lastChecked: new Date()
      };

      const isHealthy = Object.values(health).every(status => 
        typeof status === 'boolean' ? status : true
      );

      res.status(isHealthy ? 200 : 503).json({
        success: true,
        data: health
      });
    } catch (error) {
      logger.error('Error getting health status:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get health status',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get configured accounts
   */
  public async getAccounts(req: Request, res: Response): Promise<void> {
    try {
      const connectionStatus = this.imapService.getConnectionStatus();
      const accounts = Object.keys(connectionStatus).map(accountId => ({
        id: accountId,
        connected: connectionStatus[accountId]
      }));

      res.json({
        success: true,
        data: accounts
      });
    } catch (error) {
      logger.error('Error getting accounts:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get accounts',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}
