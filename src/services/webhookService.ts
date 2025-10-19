import { WebhookPayload, SlackNotification, EmailDocument } from '../types';
import { config } from '../config';
import logger from '../utils/logger';

export class WebhookService {
  private slackWebhookUrl: string;
  private genericWebhookUrl: string;

  constructor() {
    this.slackWebhookUrl = config.slack.webhookUrl;
    this.genericWebhookUrl = config.webhook.siteUrl;
  }

  /**
   * Trigger webhooks for interested emails
   */
  public async triggerInterestedEmailWebhooks(email: EmailDocument): Promise<void> {
    try {
      // Create webhook payload
      const payload: WebhookPayload = {
        event: 'InterestedLead',
        email,
        timestamp: new Date(),
        metadata: {
          source: 'reachinbox-onebox',
          version: '1.0.0'
        }
      };

      // Trigger both webhooks in parallel
      await Promise.all([
        this.sendSlackNotification(email),
        this.sendGenericWebhook(payload)
      ]);

      logger.info(`Triggered webhooks for interested email: ${email.id}`);
    } catch (error) {
      logger.error(`Error triggering webhooks for email ${email.id}:`, error);
      throw error;
    }
  }

  /**
   * Send Slack notification
   */
  private async sendSlackNotification(email: EmailDocument): Promise<void> {
    if (!this.slackWebhookUrl) {
      logger.warn('Slack webhook URL not configured, skipping notification');
      return;
    }

    try {
      const notification: SlackNotification = {
        text: `🎯 New Interested Lead Detected!`,
        attachments: [
          {
            color: 'good',
            fields: [
              {
                title: 'Subject',
                value: email.subject,
                short: false
              },
              {
                title: 'From',
                value: email.from,
                short: true
              },
              {
                title: 'Account',
                value: email.accountId,
                short: true
              },
              {
                title: 'Date',
                value: email.date.toLocaleString(),
                short: true
              },
              {
                title: 'Folder',
                value: email.folder,
                short: true
              },
              {
                title: 'Email Preview',
                value: email.body.substring(0, 200) + (email.body.length > 200 ? '...' : ''),
                short: false
              }
            ]
          }
        ]
      };

      const response = await fetch(this.slackWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(notification)
      });

      if (!response.ok) {
        throw new Error(`Slack webhook failed: ${response.status} ${response.statusText}`);
      }

      logger.info(`Sent Slack notification for email: ${email.id}`);
    } catch (error) {
      logger.error(`Error sending Slack notification for email ${email.id}:`, error);
      throw error;
    }
  }

  /**
   * Send generic webhook for automation
   */
  private async sendGenericWebhook(payload: WebhookPayload): Promise<void> {
    if (!this.genericWebhookUrl) {
      logger.warn('Generic webhook URL not configured, skipping webhook');
      return;
    }

    try {
      const response = await fetch(this.genericWebhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(`Generic webhook failed: ${response.status} ${response.statusText}`);
      }

      logger.info(`Sent generic webhook for email: ${payload.email.id}`);
    } catch (error) {
      logger.error(`Error sending generic webhook for email ${payload.email.id}:`, error);
      throw error;
    }
  }

  /**
   * Trigger webhook for meeting booked emails
   */
  public async triggerMeetingBookedWebhooks(email: EmailDocument): Promise<void> {
    try {
      const payload: WebhookPayload = {
        event: 'MeetingBooked',
        email,
        timestamp: new Date(),
        metadata: {
          source: 'reachinbox-onebox',
          version: '1.0.0'
        }
      };

      await this.sendGenericWebhook(payload);
      logger.info(`Triggered meeting booked webhook for email: ${email.id}`);
    } catch (error) {
      logger.error(`Error triggering meeting booked webhook for email ${email.id}:`, error);
      throw error;
    }
  }

  /**
   * Trigger webhook for spam detection
   */
  public async triggerSpamDetectedWebhooks(email: EmailDocument): Promise<void> {
    try {
      const payload: WebhookPayload = {
        event: 'SpamDetected',
        email,
        timestamp: new Date(),
        metadata: {
          source: 'reachinbox-onebox',
          version: '1.0.0'
        }
      };

      await this.sendGenericWebhook(payload);
      logger.info(`Triggered spam detected webhook for email: ${email.id}`);
    } catch (error) {
      logger.error(`Error triggering spam detected webhook for email ${email.id}:`, error);
      throw error;
    }
  }

  /**
   * Test webhook connectivity
   */
  public async testWebhooks(): Promise<{
    slack: boolean;
    generic: boolean;
  }> {
    const results = {
      slack: false,
      generic: false
    };

    // Test Slack webhook
    if (this.slackWebhookUrl) {
      try {
        const testPayload = {
          text: '🧪 ReachInbox Onebox - Webhook Test',
          attachments: [
            {
              color: 'warning',
              fields: [
                {
                  title: 'Test Status',
                  value: 'This is a test message from ReachInbox Onebox',
                  short: false
                },
                {
                  title: 'Timestamp',
                  value: new Date().toISOString(),
                  short: true
                }
              ]
            }
          ]
        };

        const response = await fetch(this.slackWebhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(testPayload)
        });

        results.slack = response.ok;
      } catch (error) {
        logger.error('Slack webhook test failed:', error);
      }
    }

    // Test generic webhook
    if (this.genericWebhookUrl) {
      try {
        const testPayload = {
          event: 'TestEvent',
          email: {
            id: 'test-email',
            subject: 'Test Email',
            from: 'test@example.com',
            body: 'This is a test email for webhook testing'
          },
          timestamp: new Date(),
          metadata: {
            source: 'reachinbox-onebox',
            test: true
          }
        };

        const response = await fetch(this.genericWebhookUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(testPayload)
        });

        results.generic = response.ok;
      } catch (error) {
        logger.error('Generic webhook test failed:', error);
      }
    }

    return results;
  }

  /**
   * Get webhook configuration status
   */
  public getWebhookStatus(): {
    slackConfigured: boolean;
    genericConfigured: boolean;
  } {
    return {
      slackConfigured: !!this.slackWebhookUrl,
      genericConfigured: !!this.genericWebhookUrl
    };
  }
}
