import Imap from 'imap';
import { simpleParser } from 'mailparser';
import { EventEmitter } from 'events';
import { ImapAccount, EmailDocument, EmailAttachment } from '../types';
import logger from '../utils/logger';

export class ImapService extends EventEmitter {
  private connections: Map<string, Imap> = new Map();
  private accounts: ImapAccount[];
  private isRunning: boolean = false;
  private idleTimeouts: Map<string, NodeJS.Timeout> = new Map();

  constructor(accounts: ImapAccount[]) {
    super();
    this.accounts = accounts;
  }

  /**
   * Start IMAP IDLE monitoring for all configured accounts
   */
  public async start(): Promise<void> {
    if (this.isRunning) {
      logger.warn('IMAP service is already running');
      return;
    }

    this.isRunning = true;
    logger.info(`Starting IMAP service for ${this.accounts.length} accounts`);

    for (const account of this.accounts) {
      try {
        await this.connectAccount(account);
      } catch (error) {
        logger.error(`Failed to connect to account ${account.id}:`, error);
      }
    }
  }

  /**
   * Stop all IMAP connections
   */
  public async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;
    logger.info('Stopping IMAP service');

    // Clear all idle timeouts
    for (const timeout of this.idleTimeouts.values()) {
      clearTimeout(timeout);
    }
    this.idleTimeouts.clear();

    // Close all connections
    for (const [accountId, connection] of this.connections) {
      try {
        connection.end();
        logger.info(`Closed connection for account ${accountId}`);
      } catch (error) {
        logger.error(`Error closing connection for account ${accountId}:`, error);
      }
    }

    this.connections.clear();
  }

  /**
   * Connect to a specific IMAP account and start IDLE monitoring
   */
  private async connectAccount(account: ImapAccount): Promise<void> {
    return new Promise((resolve, reject) => {
      const imap = new Imap({
        user: account.user,
        password: account.password,
        host: account.host,
        port: account.port,
        tls: account.tls,
        tlsOptions: { rejectUnauthorized: false },
        connTimeout: 60000,
        authTimeout: 30000,
        keepalive: {
          interval: 10000,
          idleInterval: 300000, // 5 minutes
          forceNoop: true,
        },
      });

      imap.once('ready', () => {
        logger.info(`Connected to IMAP account: ${account.id}`);
        this.connections.set(account.id, imap);
        
        // Start IDLE monitoring
        this.startIdleMonitoring(account.id, imap);
        resolve();
      });

      imap.once('error', (err: Error) => {
        logger.error(`IMAP connection error for account ${account.id}:`, err);
        reject(err);
      });

      imap.once('end', () => {
        logger.info(`IMAP connection ended for account ${account.id}`);
        this.connections.delete(account.id);
        this.idleTimeouts.delete(account.id);
      });

      imap.connect();
    });
  }

  /**
   * Start IDLE monitoring for a specific connection
   */
  private startIdleMonitoring(accountId: string, imap: Imap): void {
    const startIdle = () => {
      if (!this.isRunning || !this.connections.has(accountId)) {
        return;
      }

      (imap as any).idle((err: Error) => {
        if (err) {
          logger.error(`IDLE error for account ${accountId}:`, err);
          // Attempt to reconnect after a delay
          setTimeout(() => {
            if (this.isRunning) {
              this.reconnectAccount(accountId);
            }
          }, 5000);
          return;
        }

        logger.debug(`Started IDLE monitoring for account ${accountId}`);
        
        // Set up a timeout to refresh IDLE every 29 minutes
        const timeout = setTimeout(() => {
          if (this.isRunning && this.connections.has(accountId)) {
            logger.debug(`Refreshing IDLE for account ${accountId}`);
            (imap as any).idle.stop();
            startIdle();
          }
        }, 29 * 60 * 1000); // 29 minutes

        this.idleTimeouts.set(accountId, timeout);
      });
    };

    // Listen for new mail events
    imap.on('mail', async (numNewMsgs: number) => {
      logger.info(`New mail detected for account ${accountId}: ${numNewMsgs} messages`);
      
      try {
        await this.fetchNewEmails(accountId, imap, numNewMsgs);
      } catch (error) {
        logger.error(`Error fetching new emails for account ${accountId}:`, error);
      }
    });

    // Start IDLE monitoring
    startIdle();
  }

  /**
   * Fetch new emails from a specific account
   */
  private async fetchNewEmails(accountId: string, imap: Imap, numNewMsgs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      // Open INBOX folder
      imap.openBox('INBOX', false, (err, box) => {
        if (err) {
          logger.error(`Error opening INBOX for account ${accountId}:`, err);
          reject(err);
          return;
        }

        // Calculate the range of new messages
        const start = box.messages.total - numNewMsgs + 1;
        const end = box.messages.total;

        logger.info(`Fetching messages ${start}-${end} for account ${accountId}`);

        // Fetch the new messages
        const fetch = imap.seq.fetch(`${start}:${end}`, {
          bodies: '',
          struct: true,
        });

        const emails: EmailDocument[] = [];

        fetch.on('message', (msg, seqno) => {
          let buffer = '';

          msg.on('body', (stream) => {
            stream.on('data', (chunk) => {
              buffer += chunk.toString('utf8');
            });

            stream.once('end', async () => {
              try {
                const parsed = await simpleParser(buffer);
                const emailDoc = this.parseEmailToDocument(parsed, accountId, 'INBOX');
                emails.push(emailDoc);
              } catch (error) {
                logger.error(`Error parsing email for account ${accountId}:`, error);
              }
            });
          });

          msg.once('attributes', (attrs) => {
            // Store message attributes for later use
            (msg as any).attributes = attrs;
          });
        });

        fetch.once('error', (err) => {
          logger.error(`Fetch error for account ${accountId}:`, err);
          reject(err);
        });

        fetch.once('end', () => {
          logger.info(`Finished fetching ${emails.length} emails for account ${accountId}`);
          
          // Emit each email for processing
          for (const email of emails) {
            this.emit('newEmail', email);
          }
          
          resolve();
        });
      });
    });
  }

  /**
   * Parse email data to EmailDocument format
   */
  private parseEmailToDocument(parsed: any, accountId: string, folder: string): EmailDocument {
    const attachments: EmailAttachment[] = [];
    
    if (parsed.attachments) {
      for (const attachment of parsed.attachments) {
        attachments.push({
          filename: attachment.filename || 'unknown',
          contentType: attachment.contentType || 'application/octet-stream',
          size: attachment.size || 0,
          contentId: attachment.contentId,
        });
      }
    }

    return {
      id: parsed.messageId || `msg_${Date.now()}_${Math.random()}`,
      accountId,
      folder,
      subject: parsed.subject || '(No Subject)',
      body: parsed.text || parsed.html || '',
      from: parsed.from?.text || parsed.from?.value?.[0]?.address || 'unknown',
      to: parsed.to?.value?.map((addr: any) => addr.address) || [],
      cc: parsed.cc?.value?.map((addr: any) => addr.address) || [],
      bcc: parsed.bcc?.value?.map((addr: any) => addr.address) || [],
      date: parsed.date || new Date(),
      aiCategory: 'Uncategorized',
      indexedAt: new Date(),
      attachments,
      messageId: parsed.messageId,
      inReplyTo: parsed.inReplyTo,
      references: parsed.references,
    };
  }

  /**
   * Reconnect to a specific account
   */
  private async reconnectAccount(accountId: string): Promise<void> {
    logger.info(`Attempting to reconnect account ${accountId}`);
    
    const account = this.accounts.find(acc => acc.id === accountId);
    if (!account) {
      logger.error(`Account ${accountId} not found for reconnection`);
      return;
    }

    try {
      // Remove old connection
      const oldConnection = this.connections.get(accountId);
      if (oldConnection) {
        oldConnection.end();
        this.connections.delete(accountId);
      }

      // Clear timeout
      const timeout = this.idleTimeouts.get(accountId);
      if (timeout) {
        clearTimeout(timeout);
        this.idleTimeouts.delete(accountId);
      }

      // Reconnect
      await this.connectAccount(account);
      logger.info(`Successfully reconnected account ${accountId}`);
    } catch (error) {
      logger.error(`Failed to reconnect account ${accountId}:`, error);
      
      // Schedule another reconnection attempt
      setTimeout(() => {
        if (this.isRunning) {
          this.reconnectAccount(accountId);
        }
      }, 30000); // Retry in 30 seconds
    }
  }

  /**
   * Get connection status for all accounts
   */
  public getConnectionStatus(): Record<string, boolean> {
    const status: Record<string, boolean> = {};
    for (const account of this.accounts) {
      status[account.id] = this.connections.has(account.id);
    }
    return status;
  }
}
