# ReachInbox Onebox - Real-Time AI Email Management

A comprehensive email management system that provides real-time email synchronization, AI-powered categorization, and intelligent reply suggestions using RAG (Retrieval-Augmented Generation).

## 🚀 Features

### Core Functionality
- **Real-Time Email Sync**: IMAP IDLE implementation for instant email notifications (no polling)
- **AI Email Categorization**: Automatic classification using Google Gemini API
- **Full-Text Search**: Elasticsearch-powered search with advanced filtering
- **RAG-Powered Replies**: Context-aware reply suggestions using vector similarity
- **Webhook Integration**: Slack notifications and external automation triggers
- **Modern Web Interface**: Responsive UI with real-time updates

### Email Categories
- **Interested**: Genuine interest in products/services
- **Meeting Booked**: Confirmed appointments or calls
- **Not Interested**: Explicit declines or disinterest
- **Spam**: Unsolicited promotional content
- **Out of Office**: Automated vacation replies

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   IMAP IDLE     │    │   Elasticsearch │    │   Qdrant Vector │
│   Real-Time     │───▶│   Full-Text     │    │   RAG Context   │
│   Email Sync    │    │   Search        │    │   Storage       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Node.js/TypeScript API                     │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐│
│  │   IMAP      │ │   AI        │ │   Webhook   │ │   RAG      ││
│  │   Service   │ │   Service   │ │   Service   │ │   Service  ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘│
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Express.js Web Server                        │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐│
│  │   REST      │ │   Static    │ │   Health    │ │   Test      ││
│  │   API       │ │   Frontend  │ │   Checks    │ │   Endpoints ││
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘│
└─────────────────────────────────────────────────────────────────┘
```

## 📋 Prerequisites

- **Node.js** 18+ and npm
- **Docker** and Docker Compose
- **Google Gemini API Key**
- **IMAP Email Accounts** (Gmail, Outlook, etc.)
- **Slack Webhook URL** (optional)
- **Webhook.site URL** (optional)

## 🛠️ Installation & Setup

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd reachinbox-onebox
npm install
```

### 2. Environment Configuration

Copy the example environment file and configure your settings:

```bash
cp env.example .env
```

Edit `.env` with your configuration:

```env
# Server Configuration
PORT=3000
NODE_ENV=development

# IMAP Configuration (Add your email accounts)
IMAP_HOST_1=imap.gmail.com
IMAP_PORT_1=993
IMAP_USER_1=your-email@gmail.com
IMAP_PASSWORD_1=your-app-password

IMAP_HOST_2=outlook.office365.com
IMAP_PORT_2=993
IMAP_USER_2=your-email@outlook.com
IMAP_PASSWORD_2=your-password

# Elasticsearch Configuration
ELASTICSEARCH_URL=http://localhost:9200
ELASTICSEARCH_INDEX=emails

# Qdrant Configuration
QDRANT_URL=http://localhost:6333
QDRANT_COLLECTION=product_data

# Google Gemini API Configuration
GEMINI_API_KEY=your-gemini-api-key-here

# Slack Integration
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK

# Generic Webhook for Automation
WEBHOOK_SITE_URL=https://webhook.site/your-unique-url

# Logging Configuration
LOG_LEVEL=info
```

### 3. Start Infrastructure Services

```bash
# Start Elasticsearch and Qdrant
docker-compose up -d

# Verify services are running
docker-compose ps
```

### 4. Build and Start the Application

```bash
# Build TypeScript
npm run build

# Start the application
npm start

# Or run in development mode
npm run dev
```

## 🔧 Configuration Guide

### IMAP Account Setup

#### Gmail Configuration
1. Enable 2-Factor Authentication
2. Generate an App Password
3. Use these settings:
   ```
   IMAP_HOST_1=imap.gmail.com
   IMAP_PORT_1=993
   IMAP_USER_1=your-email@gmail.com
   IMAP_PASSWORD_1=your-16-char-app-password
   ```

#### Outlook Configuration
1. Enable IMAP in Outlook settings
2. Use these settings:
   ```
   IMAP_HOST_2=outlook.office365.com
   IMAP_PORT_2=993
   IMAP_USER_2=your-email@outlook.com
   IMAP_PASSWORD_2=your-password
   ```

### Google Gemini API Setup
1. Visit [Google AI Studio](https://makersuite.google.com/app/apikey)
2. Create a new API key
3. Add it to your `.env` file

### Slack Integration Setup
1. Create a Slack app in your workspace
2. Add an Incoming Webhook
3. Copy the webhook URL to your `.env` file

## 📡 API Endpoints

### Email Management
- `GET /api/emails` - Get all emails (paginated)
- `GET /api/emails/search` - Search emails with filters
- `GET /api/emails/:id` - Get specific email
- `GET /api/emails/stats` - Get email statistics
- `GET /api/emails/account/:accountId` - Get emails by account
- `GET /api/emails/category/:category` - Get emails by category

### AI Features
- `POST /api/emails/:id/suggest-reply` - Generate suggested reply using RAG

### System Management
- `GET /api/accounts` - Get configured email accounts
- `GET /health` - Health check endpoint
- `GET /api/test/health` - Detailed service health status

### Testing Endpoints
- `POST /api/test/categorization` - Test AI categorization
- `POST /api/test/rag` - Test RAG service
- `POST /api/test/webhooks` - Test webhook connectivity

## 🔍 Usage Examples

### Search Emails
```bash
# Search for emails containing "meeting"
curl "http://localhost:3000/api/emails/search?q=meeting"

# Filter by account and category
curl "http://localhost:3000/api/emails/search?account=account_1&category=Interested"

# Search with date range
curl "http://localhost:3000/api/emails/search?dateFrom=2024-01-01&dateTo=2024-12-31"
```

### Generate Suggested Reply
```bash
curl -X POST "http://localhost:3000/api/emails/email-id-123/suggest-reply"
```

### Get Email Statistics
```bash
curl "http://localhost:3000/api/emails/stats"
```

## 🎯 Key Features Deep Dive

### Real-Time Email Synchronization
- Uses IMAP IDLE command for instant notifications
- No polling - truly real-time email detection
- Automatic reconnection handling
- Support for multiple email accounts

### AI-Powered Categorization
- Uses Google Gemini API with structured JSON output
- Confidence scoring for categorization decisions
- Customizable system prompts for different use cases
- Batch processing capabilities

### RAG-Powered Reply Suggestions
- Vector similarity search using Qdrant
- Context-aware reply generation
- Product knowledge base integration
- Embedding-based content retrieval

### Advanced Search Capabilities
- Full-text search across subject and body
- Multi-field filtering (account, folder, category)
- Date range queries
- Fuzzy matching and relevance scoring

## 🚨 Error Handling & Monitoring

### Logging
- Structured logging with Winston
- Different log levels (error, warn, info, debug)
- Log rotation and file management
- Request/response logging

### Health Checks
- Service connectivity monitoring
- Elasticsearch cluster health
- IMAP connection status
- External API availability

### Error Recovery
- Automatic IMAP reconnection
- Exponential backoff for API calls
- Graceful degradation on service failures
- Comprehensive error reporting

## 🔒 Security Considerations

- Environment variable protection
- Secure IMAP connections (TLS)
- API rate limiting
- Input validation and sanitization
- No sensitive data in logs

## 📊 Performance Optimization

- Connection pooling for IMAP
- Elasticsearch index optimization
- Vector similarity caching
- Efficient pagination
- Background processing for heavy operations

## 🧪 Testing

### Manual Testing
```bash
# Test AI categorization
curl -X POST "http://localhost:3000/api/test/categorization"

# Test RAG service
curl -X POST "http://localhost:3000/api/test/rag"

# Test webhook connectivity
curl -X POST "http://localhost:3000/api/test/webhooks"
```

### Health Monitoring
```bash
# Check overall health
curl "http://localhost:3000/health"

# Detailed service status
curl "http://localhost:3000/api/test/health"
```

## 🐛 Troubleshooting

### Common Issues

#### IMAP Connection Failures
- Verify credentials and app passwords
- Check firewall settings
- Ensure IMAP is enabled on email accounts

#### Elasticsearch Connection Issues
- Verify Docker container is running
- Check port 9200 is accessible
- Review Elasticsearch logs

#### AI API Errors
- Verify Gemini API key is valid
- Check API quota and rate limits
- Review error logs for specific issues

### Debug Mode
```bash
# Run with debug logging
LOG_LEVEL=debug npm run dev
```

## 📈 Monitoring & Analytics

### Key Metrics
- Email processing rate
- AI categorization accuracy
- Search response times
- Webhook delivery success
- Service uptime

### Log Analysis
```bash
# View recent errors
tail -f logs/error.log

# Monitor all activity
tail -f logs/combined.log
```

## 🔄 Deployment

### Production Considerations
- Use PM2 for process management
- Set up reverse proxy (nginx)
- Configure SSL certificates
- Set up monitoring and alerting
- Regular backup of Elasticsearch data

### Docker Deployment
```bash
# Build production image
docker build -t reachinbox-onebox .

# Run with production config
docker run -d --env-file .env.production reachinbox-onebox
```

## 📝 License

This project is licensed under the ISC License.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📞 Support

For issues and questions:
- Check the troubleshooting section
- Review the logs for error details
- Create an issue in the repository

---

**ReachInbox Onebox** - Transforming email management with AI-powered intelligence and real-time processing.
