import { GoogleGenerativeAI } from '@google/generative-ai';
import { EmailDocument, RAGContext, ProductDataChunk } from '../types';
import { config } from '../config';
import logger from '../utils/logger';

export class RAGService {
  private genAI: GoogleGenerativeAI;
  private model: any;
  private embeddingModel: any;
  private productData: ProductDataChunk[] = [];

  constructor() {
    if (!config.gemini.apiKey) {
      throw new Error('GEMINI_API_KEY is required for RAG service');
    }

    this.genAI = new GoogleGenerativeAI(config.gemini.apiKey);
    this.model = this.genAI.getGenerativeModel({ 
      model: 'gemini-1.5-flash',
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1000,
      }
    });
    
    this.embeddingModel = this.genAI.getGenerativeModel({ 
      model: 'text-embedding-004'
    });

    // Initialize with sample product data
    this.initializeProductData();
  }

  /**
   * Initialize product data for RAG
   */
  private initializeProductData(): void {
    this.productData = [
      {
        id: 'pricing-basic',
        content: 'Our Basic plan starts at $29/month and includes up to 5 email accounts, basic analytics, and standard support. Perfect for small teams getting started.',
        metadata: {
          type: 'pricing',
          title: 'Basic Plan Pricing',
          lastUpdated: new Date()
        }
      },
      {
        id: 'pricing-pro',
        content: 'Our Pro plan is $79/month and includes up to 25 email accounts, advanced analytics, priority support, and integration with CRM systems. Ideal for growing businesses.',
        metadata: {
          type: 'pricing',
          title: 'Pro Plan Pricing',
          lastUpdated: new Date()
        }
      },
      {
        id: 'pricing-enterprise',
        content: 'Our Enterprise plan is $199/month and includes unlimited email accounts, custom analytics, dedicated support, and white-label options. Perfect for large organizations.',
        metadata: {
          type: 'pricing',
          title: 'Enterprise Plan Pricing',
          lastUpdated: new Date()
        }
      },
      {
        id: 'features-analytics',
        content: 'Our advanced analytics provide real-time insights into email performance, engagement metrics, response times, and AI-powered categorization. You can track team productivity and identify opportunities for improvement.',
        metadata: {
          type: 'features',
          title: 'Analytics Features',
          lastUpdated: new Date()
        }
      },
      {
        id: 'features-integration',
        content: 'We integrate seamlessly with popular CRM systems like Salesforce, HubSpot, and Pipedrive. Our API allows custom integrations and webhook triggers for automated workflows.',
        metadata: {
          type: 'features',
          title: 'Integration Features',
          lastUpdated: new Date()
        }
      },
      {
        id: 'meeting-link',
        content: 'I\'d be happy to schedule a demo call with you. You can book a time that works for you at: https://calendly.com/reachinbox/demo. The demo typically takes 30 minutes and covers all our key features.',
        metadata: {
          type: 'meeting_link',
          title: 'Demo Meeting Link',
          lastUpdated: new Date()
        }
      },
      {
        id: 'faq-security',
        content: 'Security is our top priority. We use enterprise-grade encryption, SOC 2 compliance, and all data is stored in secure, encrypted databases. We never share your data with third parties.',
        metadata: {
          type: 'faq',
          title: 'Security & Privacy',
          lastUpdated: new Date()
        }
      },
      {
        id: 'faq-setup',
        content: 'Getting started is easy! Simply connect your email accounts through our secure IMAP integration. Our AI will automatically categorize your emails and you can start using the analytics dashboard immediately.',
        metadata: {
          type: 'faq',
          title: 'Getting Started',
          lastUpdated: new Date()
        }
      },
      {
        id: 'contact-support',
        content: 'Our support team is available Monday-Friday 9AM-6PM EST. You can reach us at support@reachinbox.com or through our in-app chat. Enterprise customers get dedicated support.',
        metadata: {
          type: 'contact',
          title: 'Support Contact',
          lastUpdated: new Date()
        }
      }
    ];

    logger.info(`Initialized RAG service with ${this.productData.length} product data chunks`);
  }

  /**
   * Generate suggested reply using RAG
   */
  public async generateSuggestedReply(email: EmailDocument): Promise<RAGContext> {
    try {
      // Step 1: Generate embedding for the incoming email
      const emailEmbedding = await this.generateEmbedding(email.body);
      
      // Step 2: Find most relevant product data chunks
      const relevantChunks = await this.findRelevantChunks(emailEmbedding, 3);
      
      // Step 3: Generate reply using retrieved context
      const suggestedReply = await this.generateReplyWithContext(email, relevantChunks);
      
      const ragContext: RAGContext = {
        emailId: email.id,
        originalEmail: email,
        retrievedContext: relevantChunks,
        suggestedReply
      };

      logger.info(`Generated suggested reply for email: ${email.id}`);
      return ragContext;
    } catch (error) {
      logger.error(`Error generating suggested reply for email ${email.id}:`, error);
      throw error;
    }
  }

  /**
   * Generate embedding for text
   */
  private async generateEmbedding(text: string): Promise<number[]> {
    try {
      const result = await this.embeddingModel.embedContent(text);
      return result.embedding.values;
    } catch (error) {
      logger.error('Error generating embedding:', error);
      throw error;
    }
  }

  /**
   * Find most relevant chunks using cosine similarity
   */
  private async findRelevantChunks(queryEmbedding: number[], topK: number = 3): Promise<ProductDataChunk[]> {
    try {
      // Generate embeddings for all product data chunks if not already done
      for (const chunk of this.productData) {
        if (!chunk.embedding) {
          chunk.embedding = await this.generateEmbedding(chunk.content);
        }
      }

      // Calculate cosine similarity
      const similarities = this.productData.map(chunk => ({
        chunk,
        similarity: this.cosineSimilarity(queryEmbedding, chunk.embedding!)
      }));

      // Sort by similarity and return top K
      similarities.sort((a, b) => b.similarity - a.similarity);
      
      return similarities.slice(0, topK).map(item => item.chunk);
    } catch (error) {
      logger.error('Error finding relevant chunks:', error);
      throw error;
    }
  }

  /**
   * Calculate cosine similarity between two vectors
   */
  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) {
      throw new Error('Vectors must have the same length');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  /**
   * Generate reply using retrieved context
   */
  private async generateReplyWithContext(email: EmailDocument, context: ProductDataChunk[]): Promise<string> {
    try {
      const systemInstruction = this.getReplySystemInstruction();
      const contextText = this.formatContextForPrompt(context);
      const emailContent = this.formatEmailForReply(email);

      const prompt = `${systemInstruction}

CONTEXT INFORMATION:
${contextText}

ORIGINAL EMAIL:
${emailContent}

Please generate a professional, helpful reply based on the context provided. Be concise but informative, and tailor your response to address the specific questions or needs mentioned in the original email.`;

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      const reply = response.text();

      return reply.trim();
    } catch (error) {
      logger.error('Error generating reply with context:', error);
      throw error;
    }
  }

  /**
   * Get system instruction for reply generation
   */
  private getReplySystemInstruction(): string {
    return `You are a helpful sales representative for ReachInbox, an AI-powered email management platform. Your task is to generate professional, helpful email replies based on the provided context information.

Guidelines:
- Be professional and friendly
- Address the specific questions or needs mentioned in the original email
- Use the context information to provide accurate, relevant details
- Keep responses concise but informative
- Include relevant pricing, features, or next steps when appropriate
- Always end with a clear call-to-action or next step
- Do not make up information that isn't in the context`;
  }

  /**
   * Format context chunks for the prompt
   */
  private formatContextForPrompt(context: ProductDataChunk[]): string {
    return context.map(chunk => 
      `[${chunk.metadata.type.toUpperCase()}] ${chunk.metadata.title}:
${chunk.content}`
    ).join('\n\n');
  }

  /**
   * Format email for reply generation
   */
  private formatEmailForReply(email: EmailDocument): string {
    return `From: ${email.from}
Subject: ${email.subject}
Date: ${email.date.toLocaleString()}

${email.body}`;
  }

  /**
   * Add new product data chunk
   */
  public async addProductDataChunk(chunk: Omit<ProductDataChunk, 'embedding'>): Promise<void> {
    try {
      const embedding = await this.generateEmbedding(chunk.content);
      const newChunk: ProductDataChunk = {
        ...chunk,
        embedding
      };
      
      this.productData.push(newChunk);
      logger.info(`Added new product data chunk: ${chunk.id}`);
    } catch (error) {
      logger.error(`Error adding product data chunk ${chunk.id}:`, error);
      throw error;
    }
  }

  /**
   * Update existing product data chunk
   */
  public async updateProductDataChunk(id: string, updates: Partial<ProductDataChunk>): Promise<void> {
    try {
      const index = this.productData.findIndex(chunk => chunk.id === id);
      if (index === -1) {
        throw new Error(`Product data chunk ${id} not found`);
      }

      const chunk = this.productData[index];
      const updatedChunk = { ...chunk, ...updates };
      
      // Regenerate embedding if content changed
      if (updates.content && updates.content !== chunk.content) {
        updatedChunk.embedding = await this.generateEmbedding(updates.content);
      }

      this.productData[index] = updatedChunk;
      logger.info(`Updated product data chunk: ${id}`);
    } catch (error) {
      logger.error(`Error updating product data chunk ${id}:`, error);
      throw error;
    }
  }

  /**
   * Get all product data chunks
   */
  public getProductDataChunks(): ProductDataChunk[] {
    return [...this.productData];
  }

  /**
   * Test RAG service with a sample email
   */
  public async testRAGService(): Promise<RAGContext> {
    const testEmail: EmailDocument = {
      id: 'test-email-rag',
      accountId: 'test-account',
      folder: 'INBOX',
      subject: 'Interested in your pricing',
      body: 'Hi, I\'m interested in your email management platform. Could you tell me about your pricing plans and features?',
      from: 'test@example.com',
      to: ['sales@company.com'],
      date: new Date(),
      aiCategory: 'Interested',
      indexedAt: new Date(),
    };

    return this.generateSuggestedReply(testEmail);
  }
}
