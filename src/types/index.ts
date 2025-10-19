// Core Email Document Interface
export interface EmailDocument {
  id: string; // Unique message ID
  accountId: string;
  folder: string; // INBOX, Sent, etc.
  subject: string;
  body: string; // Plain text content
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  date: Date;
  aiCategory: EmailCategory;
  indexedAt: Date;
  attachments?: EmailAttachment[];
  messageId?: string;
  inReplyTo?: string;
  references?: string[];
}

// Email Categories
export type EmailCategory = 
  | 'Interested' 
  | 'Meeting Booked' 
  | 'Not Interested' 
  | 'Spam' 
  | 'Out of Office' 
  | 'Uncategorized';

// Email Attachment
export interface EmailAttachment {
  filename: string;
  contentType: string;
  size: number;
  contentId?: string;
}

// IMAP Account Configuration
export interface ImapAccount {
  id: string;
  host: string;
  port: number;
  user: string;
  password: string;
  tls: boolean;
  folders: string[];
}

// Search Query Parameters
export interface EmailSearchQuery {
  q?: string; // Search term
  account?: string; // Account filter
  folder?: string; // Folder filter
  category?: EmailCategory; // AI category filter
  from?: string; // Sender filter
  to?: string; // Recipient filter
  dateFrom?: string; // Date range start
  dateTo?: string; // Date range end
  page?: number; // Pagination
  limit?: number; // Results per page
}

// Search Response
export interface EmailSearchResponse {
  emails: EmailDocument[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// AI Categorization Response
export interface AICategorizationResponse {
  category: EmailCategory;
  confidence?: number;
  reasoning?: string;
}

// RAG Context for Suggested Replies
export interface RAGContext {
  emailId: string;
  originalEmail: EmailDocument;
  retrievedContext: ProductDataChunk[];
  suggestedReply: string;
}

// Product Data Chunk for Vector Storage
export interface ProductDataChunk {
  id: string;
  content: string;
  metadata: {
    type: 'pricing' | 'features' | 'meeting_link' | 'faq' | 'contact';
    title: string;
    lastUpdated: Date;
  };
  embedding?: number[];
}

// Webhook Payload
export interface WebhookPayload {
  event: 'InterestedLead' | 'MeetingBooked' | 'SpamDetected';
  email: EmailDocument;
  timestamp: Date;
  metadata?: Record<string, any>;
}

// Slack Notification Payload
export interface SlackNotification {
  text: string;
  attachments?: Array<{
    color: string;
    fields: Array<{
      title: string;
      value: string;
      short: boolean;
    }>;
  }>;
}

// Service Health Status
export interface ServiceHealth {
  elasticsearch: boolean;
  qdrant: boolean;
  imap: boolean;
  gemini: boolean;
  lastChecked: Date;
}
