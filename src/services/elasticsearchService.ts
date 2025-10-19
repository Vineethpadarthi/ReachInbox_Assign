import { Client } from '@elastic/elasticsearch';
import { EmailDocument, EmailSearchQuery, EmailSearchResponse } from '../types';
import { config } from '../config';
import logger from '../utils/logger';

export class ElasticsearchService {
  private client: Client;
  private indexName: string;

  constructor() {
    this.client = new Client({
      node: config.elasticsearch.url,
    });
    this.indexName = config.elasticsearch.index;
  }

  /**
   * Initialize Elasticsearch index with proper mapping
   */
  public async initializeIndex(): Promise<void> {
    try {
      // Check if index exists
      const exists = await this.client.indices.exists({
        index: this.indexName,
      });

      if (!exists) {
        // Create index with mapping
        await this.client.indices.create({
          index: this.indexName,
          body: {
            mappings: {
              properties: {
                id: { type: 'keyword' },
                accountId: { type: 'keyword' },
                folder: { type: 'keyword' },
                subject: { 
                  type: 'text',
                  analyzer: 'standard',
                  fields: {
                    keyword: { type: 'keyword' }
                  }
                },
                body: { 
                  type: 'text',
                  analyzer: 'standard'
                },
                from: { 
                  type: 'text',
                  fields: {
                    keyword: { type: 'keyword' }
                  }
                },
                to: { type: 'keyword' },
                cc: { type: 'keyword' },
                bcc: { type: 'keyword' },
                date: { type: 'date' },
                aiCategory: { type: 'keyword' },
                indexedAt: { type: 'date' },
                attachments: {
                  type: 'nested',
                  properties: {
                    filename: { type: 'keyword' },
                    contentType: { type: 'keyword' },
                    size: { type: 'long' },
                    contentId: { type: 'keyword' }
                  }
                },
                messageId: { type: 'keyword' },
                inReplyTo: { type: 'keyword' },
                references: { type: 'keyword' }
              }
            },
            settings: {
              number_of_shards: 1,
              number_of_replicas: 0,
              analysis: {
                analyzer: {
                  email_analyzer: {
                    type: 'custom',
                    tokenizer: 'standard',
                    filter: ['lowercase', 'stop', 'snowball']
                  }
                }
              }
            }
          }
        });

        logger.info(`Created Elasticsearch index: ${this.indexName}`);
      } else {
        logger.info(`Elasticsearch index already exists: ${this.indexName}`);
      }
    } catch (error) {
      logger.error('Error initializing Elasticsearch index:', error);
      throw error;
    }
  }

  /**
   * Index a single email document
   */
  public async indexEmail(email: EmailDocument): Promise<void> {
    try {
      await this.client.index({
        index: this.indexName,
        id: email.id,
        body: {
          ...email,
          // Ensure dates are properly formatted
          date: email.date.toISOString(),
          indexedAt: email.indexedAt.toISOString(),
        }
      });

      logger.debug(`Indexed email: ${email.id}`);
    } catch (error) {
      logger.error(`Error indexing email ${email.id}:`, error);
      throw error;
    }
  }

  /**
   * Update email AI category
   */
  public async updateEmailCategory(emailId: string, category: string): Promise<void> {
    try {
      await this.client.update({
        index: this.indexName,
        id: emailId,
        body: {
          doc: {
            aiCategory: category,
            indexedAt: new Date().toISOString(),
          }
        }
      });

      logger.debug(`Updated email category: ${emailId} -> ${category}`);
    } catch (error) {
      logger.error(`Error updating email category ${emailId}:`, error);
      throw error;
    }
  }

  /**
   * Search emails with filters and pagination
   */
  public async searchEmails(query: EmailSearchQuery): Promise<EmailSearchResponse> {
    try {
      const page = query.page || 1;
      const limit = query.limit || 20;
      const from = (page - 1) * limit;

      // Build the search query
      const searchBody: any = {
        from,
        size: limit,
        sort: [
          { date: { order: 'desc' } }
        ]
      };

      // Build query conditions
      const mustConditions: any[] = [];
      const filterConditions: any[] = [];

      // Text search
      if (query.q) {
        mustConditions.push({
          multi_match: {
            query: query.q,
            fields: ['subject^2', 'body', 'from'],
            type: 'best_fields',
            fuzziness: 'AUTO'
          }
        });
      }

      // Account filter
      if (query.account) {
        filterConditions.push({
          term: { accountId: query.account }
        });
      }

      // Folder filter
      if (query.folder) {
        filterConditions.push({
          term: { folder: query.folder }
        });
      }

      // Category filter
      if (query.category) {
        filterConditions.push({
          term: { aiCategory: query.category }
        });
      }

      // Sender filter
      if (query.from) {
        filterConditions.push({
          wildcard: { 
            'from.keyword': `*${query.from}*` 
          }
        });
      }

      // Recipient filter
      if (query.to) {
        filterConditions.push({
          terms: { to: [query.to] }
        });
      }

      // Date range filter
      if (query.dateFrom || query.dateTo) {
        const dateRange: any = {};
        if (query.dateFrom) {
          dateRange.gte = query.dateFrom;
        }
        if (query.dateTo) {
          dateRange.lte = query.dateTo;
        }
        filterConditions.push({
          range: { date: dateRange }
        });
      }

      // Combine conditions
      if (mustConditions.length > 0 || filterConditions.length > 0) {
        searchBody.query = {
          bool: {}
        };

        if (mustConditions.length > 0) {
          searchBody.query.bool.must = mustConditions;
        }

        if (filterConditions.length > 0) {
          searchBody.query.bool.filter = filterConditions;
        }
      } else {
        // If no conditions, match all
        searchBody.query = { match_all: {} };
      }

      const response = await this.client.search({
        index: this.indexName,
        body: searchBody
      });

      // Transform response
      const emails: EmailDocument[] = (response as any).body.hits.hits.map((hit: any) => ({
        ...hit._source,
        date: new Date(hit._source.date),
        indexedAt: new Date(hit._source.indexedAt),
      }));

      const total = (response as any).body.hits.total.value || (response as any).body.hits.total;
      const totalPages = Math.ceil(total / limit);

      return {
        emails,
        total,
        page,
        limit,
        totalPages,
      };
    } catch (error) {
      logger.error('Error searching emails:', error);
      throw error;
    }
  }

  /**
   * Get email by ID
   */
  public async getEmailById(emailId: string): Promise<EmailDocument | null> {
    try {
      const response = await this.client.get({
        index: this.indexName,
        id: emailId
      });

      if ((response as any).body.found) {
        return {
          ...(response as any).body._source,
          date: new Date((response as any).body._source.date),
          indexedAt: new Date((response as any).body._source.indexedAt),
        };
      }

      return null;
    } catch (error) {
      if ((error as any).statusCode === 404) {
        return null;
      }
      logger.error(`Error getting email ${emailId}:`, error);
      throw error;
    }
  }

  /**
   * Get all emails with pagination
   */
  public async getAllEmails(page: number = 1, limit: number = 20): Promise<EmailSearchResponse> {
    return this.searchEmails({ page, limit });
  }

  /**
   * Get emails by account
   */
  public async getEmailsByAccount(accountId: string, page: number = 1, limit: number = 20): Promise<EmailSearchResponse> {
    return this.searchEmails({ account: accountId, page, limit });
  }

  /**
   * Get emails by category
   */
  public async getEmailsByCategory(category: string, page: number = 1, limit: number = 20): Promise<EmailSearchResponse> {
    return this.searchEmails({ category: category as any, page, limit });
  }

  /**
   * Get statistics about indexed emails
   */
  public async getEmailStats(): Promise<{
    total: number;
    byAccount: Record<string, number>;
    byCategory: Record<string, number>;
    byFolder: Record<string, number>;
  }> {
    try {
      const response = await this.client.search({
        index: this.indexName,
        body: {
          size: 0,
          aggs: {
            by_account: {
              terms: { field: 'accountId' }
            },
            by_category: {
              terms: { field: 'aiCategory' }
            },
            by_folder: {
              terms: { field: 'folder' }
            }
          }
        }
      });

      const total = (response as any).body.hits.total.value || (response as any).body.hits.total;
      const byAccount: Record<string, number> = {};
      const byCategory: Record<string, number> = {};
      const byFolder: Record<string, number> = {};

      // Process aggregations
      if ((response as any).body.aggregations) {
        if ((response as any).body.aggregations.by_account) {
          (response as any).body.aggregations.by_account.buckets.forEach((bucket: any) => {
            byAccount[bucket.key] = bucket.doc_count;
          });
        }

        if ((response as any).body.aggregations.by_category) {
          (response as any).body.aggregations.by_category.buckets.forEach((bucket: any) => {
            byCategory[bucket.key] = bucket.doc_count;
          });
        }

        if ((response as any).body.aggregations.by_folder) {
          (response as any).body.aggregations.by_folder.buckets.forEach((bucket: any) => {
            byFolder[bucket.key] = bucket.doc_count;
          });
        }
      }

      return {
        total,
        byAccount,
        byCategory,
        byFolder,
      };
    } catch (error) {
      logger.error('Error getting email stats:', error);
      throw error;
    }
  }

  /**
   * Check if Elasticsearch is healthy
   */
  public async isHealthy(): Promise<boolean> {
    try {
      const response = await this.client.cluster.health({
        index: this.indexName
      });
      return (response as any).body.status === 'green' || (response as any).body.status === 'yellow';
    } catch (error) {
      logger.error('Elasticsearch health check failed:', error);
      return false;
    }
  }
}
