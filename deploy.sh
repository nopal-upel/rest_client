#!/bin/bash
# deploy.sh - Production deployment script for Plix/UpelFilm
# Usage: ./deploy.sh [yourdomain.com]

set -e

DOMAIN=${1:-yourdomain.com}
PROJECT_DIR="/opt/plix"

echo "🚀 Deploying Plix/UpelFilm to $DOMAIN"

# 1. Check required files
echo "📋 Checking required files..."
if [ ! -f ".env.production" ]; then
    echo "❌ .env.production not found! Copy .env.production.example and fill in values."
    exit 1
fi

if [ ! -f "certs/plix.crt" ] || [ ! -f "certs/plix.key" ]; then
    echo "❌ SSL certificates not found in certs/!"
    echo "   Run: certbot certonly --standalone -d $DOMAIN -d www.$DOMAIN"
    echo "   Then copy to certs/plix.crt and certs/plix.key"
    exit 1
fi

# 2. Update nginx.conf with domain
echo "🔧 Updating nginx.conf with domain: $DOMAIN"
sed -i "s/yourdomain.com/$DOMAIN/g" nginx.conf

# 3. Copy .env.production to .env
echo "📝 Setting up environment..."
cp .env.production .env

# 4. Build and start containers
echo "🐳 Building and starting Docker containers..."
docker-compose down --remove-orphans
docker-compose build --no-cache
docker-compose up -d

# 5. Wait for health check
echo "⏳ Waiting for health check..."
for i in {1..30}; do
    if curl -sf "http://localhost/health" > /dev/null 2>&1; then
        echo "✅ Health check passed!"
        break
    fi
    sleep 2
done

# 6. Test HTTPS
echo "🔒 Testing HTTPS..."
if curl -sf "https://$DOMAIN/health" > /dev/null 2>&1; then
    echo "✅ HTTPS working!"
else
    echo "⚠️  HTTPS test failed - check DNS and firewall"
fi

echo ""
echo "🎉 Deployment complete!"
echo "   Site: https://$DOMAIN"
echo "   Health: https://$DOMAIN/health"
echo "   Logs: docker-compose logs -f"
echo ""
echo "📋 Post-deployment checklist:"
echo "   [ ] Test login at https://$DOMAIN/age-gate"
echo "   [ ] Test streaming a movie/series"
echo "   [ ] Test search autocomplete"
echo "   [ ] Test keyboard shortcuts in player (Space, F, M, arrows)"
echo "   [ ] Test swipe gestures on mobile"
echo "   [ ] Verify error boundaries work (disconnect network)"
echo "   [ ] Check Sentry for errors (if configured)"