#!/bin/bash

# ReachInbox Onebox Startup Script

echo "🚀 Starting ReachInbox Onebox..."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker and try again."
    exit 1
fi

# Check if .env file exists
if [ ! -f .env ]; then
    echo "⚠️  .env file not found. Copying from env.example..."
    cp env.example .env
    echo "📝 Please edit .env file with your configuration before running again."
    exit 1
fi

# Start infrastructure services
echo "🐳 Starting Elasticsearch and Qdrant..."
docker-compose up -d

# Wait for services to be ready
echo "⏳ Waiting for services to be ready..."
sleep 10

# Check if Elasticsearch is ready
echo "🔍 Checking Elasticsearch health..."
for i in {1..30}; do
    if curl -s http://localhost:9200/_cluster/health > /dev/null 2>&1; then
        echo "✅ Elasticsearch is ready!"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ Elasticsearch failed to start. Check docker-compose logs."
        exit 1
    fi
    sleep 2
done

# Check if Qdrant is ready
echo "🔍 Checking Qdrant health..."
for i in {1..30}; do
    if curl -s http://localhost:6333/health > /dev/null 2>&1; then
        echo "✅ Qdrant is ready!"
        break
    fi
    if [ $i -eq 30 ]; then
        echo "❌ Qdrant failed to start. Check docker-compose logs."
        exit 1
    fi
    sleep 2
done

# Build the application
echo "🔨 Building TypeScript application..."
npm run build

if [ $? -ne 0 ]; then
    echo "❌ Build failed. Please check the errors above."
    exit 1
fi

echo "✅ Build successful!"

# Start the application
echo "🎯 Starting ReachInbox Onebox server..."
npm start
