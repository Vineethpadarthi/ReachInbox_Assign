import { GoogleGenerativeAI } from '@google/generative-ai';
import { EmailDocument, EmailCategory, AICategorizationResponse } from '../types';
import { config } from '../config';
import logger from '../utils/logger';

export class AICategorizationService {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor() {
    if (!config.gemini.apiKey) {
      throw new Error('GEMINI_API_KEY is required for AI categorization');
    }

    this.genAI = new GoogleGenerativeAI(config.gemini.apiKey);
    this.model = this.genAI.getGenerativeModel({ 
      model: 'gemini-1.5-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              enum: ['Interested', 'Meeting Booked', 'Not Interested', 'Spam', 'Out of Office']
            },
            confidence: {
              type: 'number',
              minimum: 0,
              maximum: 1
            },
            reasoning: {
              type: 'string'
            }
          },
          required: ['category', 'confidence', 'reasoning']
        } as any
      }
    });
  }

  /**
   * Categorize an email using AI
   */
  public async categorizeEmail(email: EmailDocument): Promise<AICategorizationResponse> {
    try {
      const systemInstruction = this.getSystemInstruction();
      const emailContent = this.formatEmailForAnalysis(email);

      const result = await this.model.generateContent([
        systemInstruction,
        emailContent
      ]);

      const response = await result.response;
      const text = response.text();
      
      // Parse JSON response
      const categorization = JSON.parse(text) as AICategorizationResponse;
      
      logger.info(`Categorized email ${email.id} as: ${categorization.category} (confidence: ${categorization.confidence})`);
      
      return categorization;
    } catch (error) {
      logger.error(`Error categorizing email ${email.id}:`, error);
      
      // Return default categorization on error
      return {
        category: 'Uncategorized',
        confidence: 0,
        reasoning: 'Error occurred during categorization'
      };
    }
  }

  /**
   * Get system instruction for the AI model
   */
  private getSystemInstruction(): string {
    return `You are an expert email classifier for a business email management system. Your task is to analyze incoming emails and categorize them into one of the following categories:

1. **Interested** - The sender shows genuine interest in your product/service, asks questions, requests more information, or expresses intent to purchase/meet
2. **Meeting Booked** - The email confirms a meeting, appointment, or call has been scheduled
3. **Not Interested** - The sender explicitly declines, says no, or shows clear disinterest
4. **Spam** - Unsolicited promotional emails, phishing attempts, or irrelevant content
5. **Out of Office** - Automated out-of-office replies or vacation notifications

Analyze the email content carefully and consider:
- The tone and intent of the sender
- Specific keywords and phrases
- The context of the conversation
- Whether it's a response to outreach or an initial contact

Provide your response in JSON format with:
- category: one of the five categories above
- confidence: a number between 0 and 1 indicating your confidence in the categorization
- reasoning: a brief explanation of why you chose this category

Be precise and conservative in your categorization. When in doubt, choose "Not Interested" over "Interested".`;
  }

  /**
   * Format email data for AI analysis
   */
  private formatEmailForAnalysis(email: EmailDocument): string {
    return `Email Analysis Request:

Subject: ${email.subject}
From: ${email.from}
To: ${email.to.join(', ')}
Date: ${email.date.toISOString()}
Folder: ${email.folder}

Email Content:
${email.body}

Please categorize this email according to the instructions above.`;
  }

  /**
   * Batch categorize multiple emails
   */
  public async categorizeEmails(emails: EmailDocument[]): Promise<Map<string, AICategorizationResponse>> {
    const results = new Map<string, AICategorizationResponse>();
    
    // Process emails in batches to avoid rate limits
    const batchSize = 5;
    for (let i = 0; i < emails.length; i += batchSize) {
      const batch = emails.slice(i, i + batchSize);
      
      const batchPromises = batch.map(async (email) => {
        try {
          const result = await this.categorizeEmail(email);
          results.set(email.id, result);
        } catch (error) {
          logger.error(`Error in batch categorization for email ${email.id}:`, error);
          results.set(email.id, {
            category: 'Uncategorized',
            confidence: 0,
            reasoning: 'Error occurred during categorization'
          });
        }
      });

      await Promise.all(batchPromises);
      
      // Add delay between batches to respect rate limits
      if (i + batchSize < emails.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    return results;
  }

  /**
   * Get categorization statistics
   */
  public async getCategorizationStats(categorizations: Map<string, AICategorizationResponse>): Promise<{
    total: number;
    byCategory: Record<EmailCategory, number>;
    averageConfidence: number;
    lowConfidenceCount: number;
  }> {
    const stats = {
      total: categorizations.size,
      byCategory: {
        'Interested': 0,
        'Meeting Booked': 0,
        'Not Interested': 0,
        'Spam': 0,
        'Out of Office': 0,
        'Uncategorized': 0
      } as Record<EmailCategory, number>,
      averageConfidence: 0,
      lowConfidenceCount: 0
    };

    let totalConfidence = 0;
    let confidenceCount = 0;

    for (const [emailId, categorization] of categorizations) {
      stats.byCategory[categorization.category]++;
      
      if (categorization.confidence !== undefined) {
        totalConfidence += categorization.confidence;
        confidenceCount++;
        
        if (categorization.confidence < 0.7) {
          stats.lowConfidenceCount++;
        }
      }
    }

    stats.averageConfidence = confidenceCount > 0 ? totalConfidence / confidenceCount : 0;

    return stats;
  }

  /**
   * Test the AI service with a sample email
   */
  public async testCategorization(): Promise<AICategorizationResponse> {
    const testEmail: EmailDocument = {
      id: 'test-email',
      accountId: 'test-account',
      folder: 'INBOX',
      subject: 'Interested in your product',
      body: 'Hi, I saw your product demo and I\'m very interested in learning more about pricing and features. Could we schedule a call?',
      from: 'test@example.com',
      to: ['sales@company.com'],
      date: new Date(),
      aiCategory: 'Uncategorized',
      indexedAt: new Date(),
    };

    return this.categorizeEmail(testEmail);
  }
}
