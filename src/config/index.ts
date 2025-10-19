import dotenv from 'dotenv';
import { ImapAccount } from '../types';

// Load environment variables
dotenv.config();

export const config = {
  // Server Configuration
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Elasticsearch Configuration
  elasticsearch: {
    url: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
    index: process.env.ELASTICSEARCH_INDEX || 'emails',
  },
  
  // Qdrant Configuration
  qdrant: {
    url: process.env.QDRANT_URL || 'http://localhost:6333',
    collection: process.env.QDRANT_COLLECTION || 'product_data',
  },
  
  // Google Gemini API Configuration
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
  },
  
  // Slack Integration
  slack: {
    webhookUrl: process.env.SLACK_WEBHOOK_URL || '',
  },
  
  // Generic Webhook
  webhook: {
    siteUrl: process.env.WEBHOOK_SITE_URL || '',
  },
  
  // Logging Configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
  
  // IMAP Configuration - Parse multiple accounts
  imap: getImapAccounts(),
};

// Helper function to parse IMAP accounts from environment variables
function getImapAccounts(): ImapAccount[] {
  const accounts: ImapAccount[] = [];
  
  // Parse up to 5 IMAP accounts
  for (let i = 1; i <= 5; i++) {
    const host = process.env[`IMAP_HOST_${i}`];
    const port = process.env[`IMAP_PORT_${i}`];
    const user = process.env[`IMAP_USER_${i}`];
    const password = process.env[`IMAP_PASSWORD_${i}`];
    
    if (host && port && user && password) {
      accounts.push({
        id: `account_${i}`,
        host,
        port: parseInt(port, 10),
        user,
        password,
        tls: true,
        folders: ['INBOX', 'Sent', 'Drafts', 'Trash'],
      });
    }
  }
  
  return accounts;
}

// Validation function to check required configuration
export function validateConfig(): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!config.gemini.apiKey) {
    errors.push('GEMINI_API_KEY is required');
  }
  
  if (config.imap.length === 0) {
    errors.push('At least one IMAP account configuration is required');
  }
  
  if (!config.slack.webhookUrl) {
    errors.push('SLACK_WEBHOOK_URL is required for notifications');
  }
  
  if (!config.webhook.siteUrl) {
    errors.push('WEBHOOK_SITE_URL is required for automation triggers');
  }
  
  return {
    isValid: errors.length === 0,
    errors,
  };
}

export default config;
