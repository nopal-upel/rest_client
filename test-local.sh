#!/bin/bash
# test-local.sh - Test production build locally with Docker Compose
# Usage: ./test-local.sh

set -e

echo "🧪 Testing production build locally..."

# 1. Check .env.production exists
if [ ! -f ".env.production" ]; then
    echo "❌ .env.production not found!"
    exit 1
fi

# 2. Create self-signed certs for local testing
if [ ! -f "certs/plix.crt" ] || [ ! -f "certs/plix.key" ]; then
    echo "🔐 Generating self-signed certificates for local testing..."
    mkdir -p certs
    openssl req -x509 -nodes -days 1 -newkey rsa:2048 \
        -keyout certs/plix.key -out certs/plix.crt \
        -subj "/CN=localhost"
fi

# 3. Update nginx.conf for localhost
sed -i "s/yourdomain.com/localhost/g" nginx.conf

# 4. Copy env
cp .env.production .env

# 5. Build and start
echo "🐳 Building containers..."
docker-compose down --remove-orphans
docker-compose build --no-cache
docker-compose up -d

# 6. Wait for health
echo "⏳ Waiting for services..."
sleep 10

for i in {1..30}; do
    if curl -sf "http://localhost/health" > /dev/null 2>&1; then
        echo "✅ Health check passed!"
        break
    fi
    echo "   Waiting... ($i/30)"
    sleep 2
done

# 7. Test endpoints
echo ""
echo "🔍 Testing endpoints..."

echo "  Health: $(curl -s http://localhost/health | jq -r '.status // "FAIL"')"
echo "  Home: $(curl -s -o /dev/null -w "%{http_code}" http://localhost/)"
echo "  Age Gate: $(curl -s -o /dev/null -w "%{http_code}" http://localhost/age-gate)"
echo "  Privacy: $(curl -s -o /dev/null -w "%{http_code}" http://localhost/privacy)"
echo "  Terms: $(curl -s -o /dev/null -w "%{http_code}" http://localhost/terms)"

# 8. Test API
echo ""
echo "📡 Testing API..."
echo "  TMDB Search: $(curl -s -o /dev/null -w "%{http_code}" "http://localhost/api/tm/search/multi?query=test")"
echo "  Stream Source: $(curl -s -o /dev/null -w "%{http_code}" "http://localhost/api/stream-source?type=movie&id=550")"

echo ""
echo "✅ Local test complete!"
echo "   Open https://localhost (accept self-signed cert warning)"
echo "   Logs: docker-compose logs -f"
echo "   Stop: docker-compose down"