#!/bin/bash
# deploy-non-docker.sh - Production deployment without Docker
# Usage: ./deploy-non-docker.sh yourdomain.com

set -e

DOMAIN=${1:-yourdomain.com}
PROJECT_DIR="/opt/plix"
USER="plix"

echo "🚀 Deploying Plix/UpelFilm (Non-Docker) to $DOMAIN"

# 1. Check running as root
if [ "$EUID" -ne 0 ]; then
    echo "❌ Please run as root (sudo ./deploy-non-docker.sh yourdomain.com)"
    exit 1
fi

# 2. Create user if not exists
if ! id "$USER" &>/dev/null; then
    echo "👤 Creating user: $USER"
    useradd -r -s /bin/bash -d $PROJECT_DIR $USER
fi

# 3. Install dependencies
echo "📦 Installing system dependencies..."
apt update

# Install Node.js 20 LTS (Vite 7 requires Node 18+)
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs nginx certbot python3-certbot-nginx redis-server

# Install MongoDB 7 (official repo)
curl -fsSL https://pgp.mongodb.com/server-7.0.asc | gpg --dearmor -o /usr/share/keyrings/mongodb.gpg
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | tee /etc/apt/sources.list.d/mongodb-org-7.0.list
apt update
apt install -y mongodb-org

# Install PM2 globally via npm (latest version)
npm install -g pm2

# 4. Setup project directory
echo "📁 Setting up project directory..."
mkdir -p $PROJECT_DIR
mkdir -p /var/log/plix
chown -R $USER:$USER $PROJECT_DIR /var/log/plix

# 5. Copy project files (assuming you're running from repo root)
echo "📋 Copying project files..."
cp -r . $PROJECT_DIR/
chown -R $USER:$USER $PROJECT_DIR

# 6. Setup environment
echo "🔧 Setting up environment..."
cd $PROJECT_DIR
if [ ! -f ".env" ]; then
    cp .env.production .env
    echo "⚠️  Edit $PROJECT_DIR/.env with your actual TMDB_API_KEY!"
fi

# Validate TMDB_API_KEY is set
if grep -q "YOUR_TMDB_API_KEY" .env; then
    echo "❌ TMDB_API_KEY not set in .env!"
    echo "   Edit $PROJECT_DIR/.env and replace YOUR_TMDB_API_KEY with your actual key"
    exit 1
fi

# 7. Install Node dependencies & build
echo "📦 Installing Node dependencies..."
# Verify Node version (Vite 7 requires Node 18+)
NODE_VERSION=$(sudo -u $USER node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version $NODE_VERSION < 18 required for Vite 7"
    exit 1
fi
echo "✅ Node.js version: $(sudo -u $USER node -v)"

sudo -u $USER npm ci --production=false
echo "🏗️  Building frontend..."
sudo -u $USER npm run build

# 8. Setup MongoDB
echo "🗄️  Setting up MongoDB..."
systemctl enable --now mongod

# Wait for MongoDB to be ready
echo "⏳ Waiting for MongoDB to start..."
for i in {1..30}; do
    if mongosh --eval "db.adminCommand('ping')" >/dev/null 2>&1; then
        echo "✅ MongoDB ready"
        break
    fi
    sleep 1
done

# Create admin user (run once)
mongosh admin --eval "
db.createUser({
  user: 'admin',
  pwd: 'A9L6G23VL5950GOLHL7qTHX4LDxcw/PpNvL5zaTIG5E=',
  roles: [{ role: 'root', db: 'admin' }]
})" 2>/dev/null || echo "User may already exist"

# 9. Setup Redis
echo "🔴 Setting up Redis..."
# Ensure requirepass is set (handle both commented and uncommented)
if grep -q "^requirepass" /etc/redis/redis.conf; then
    sed -i "s/^requirepass .*/requirepass EsrBPZXvvBjIO7LinQRZoxfcAjs22\/Y8V4q1ZtOT+4g=/" /etc/redis/redis.conf
else
    sed -i "s/^# requirepass .*/requirepass EsrBPZXvvBjIO7LinQRZoxfcAjs22\/Y8V4q1ZtOT+4g=/" /etc/redis/redis.conf
fi
# Ensure bind is set to localhost only
sed -i "s/^bind .*/bind 127.0.0.1/" /etc/redis/redis.conf
systemctl enable --now redis-server

# Test Redis connection
sleep 2
if redis-cli -a "EsrBPZXvvBjIO7LinQRZoxfcAjs22/Y8V4q1ZtOT+4g=" ping | grep -q PONG; then
    echo "✅ Redis ready"
else
    echo "❌ Redis connection failed"
    exit 1
fi

# 10. Setup Nginx
echo "🌐 Setting up Nginx..."
cp nginx-non-docker.conf /etc/nginx/sites-available/plix
sed -i "s/yourdomain.com/$DOMAIN/g" /etc/nginx/sites-available/plix
ln -sf /etc/nginx/sites-available/plix /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx

# 10b. Setup Firewall (UFW)
echo "🔥 Setting up firewall..."
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS'
ufw --force enable

# 11. Get SSL certificates
echo "🔐 Getting SSL certificates..."
CERTBOT_EMAIL=${CERTBOT_EMAIL:-"admin@$DOMAIN"}
certbot --nginx -d $DOMAIN -d www.$DOMAIN --non-interactive --agree-tos -m "$CERTBOT_EMAIL" --redirect

# 12. Setup PM2
echo "⚙️  Setting up PM2..."
sudo -u $USER pm2 start ecosystem.config.js --env production
sudo -u $USER pm2 save
pm2 startup systemd -u $USER --hp $PROJECT_DIR

# 13. Setup logrotate
echo "📝 Setting up logrotate..."
cat > /etc/logrotate.d/plix <<EOF
/var/log/plix/*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 $USER $USER
    sharedscripts
    postrotate
        sudo -u $USER pm2 reloadLogs
    endscript
}

/var/log/nginx/plix_*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 www-data adm
    sharedscripts
    postrotate
        systemctl reload nginx > /dev/null 2>&1 || true
    endscript
}
EOF

# 14. Setup backup cron
echo "⏰ Setting up backup cron..."
cat > /etc/cron.d/plix-backup <<EOF
# MongoDB backup daily at 3 AM
0 3 * * * $USER /opt/plix/scripts/backup-mongo.sh >> /var/log/plix/backup.log 2>&1

# PM2 log rotation daily at 4 AM
0 4 * * * $USER pm2 flush
EOF

# 15. Verify deployment
echo "🔍 Verifying deployment..."
sleep 5

# Test health endpoint
if curl -sf "http://localhost/health" > /dev/null 2>&1; then
    echo "✅ Health check passed (HTTP)"
else
    echo "❌ Health check failed (HTTP)"
    sudo -u $USER pm2 logs plix-api --lines 50
    exit 1
fi

# Test HTTPS
if curl -sf "https://$DOMAIN/health" > /dev/null 2>&1; then
    echo "✅ HTTPS health check passed"
else
    echo "⚠️  HTTPS health check failed - check DNS propagation"
fi

echo ""
echo "✅ Deployment complete!"
echo "   Site: https://$DOMAIN"
echo "   Health: https://$DOMAIN/health"
echo "   API: https://$DOMAIN/api/"
echo ""
echo "📋 Post-deployment:"
echo "   [ ] Test login at https://$DOMAIN/age-gate"
echo "   [ ] Test streaming a movie/series"
echo "   [ ] Test search autocomplete"
echo "   [ ] Test keyboard shortcuts in player (Space, F, M, arrows)"
echo "   [ ] Test swipe gestures on mobile"
echo "   [ ] Verify error boundaries work (disconnect network)"
echo "   [ ] Check logs: sudo -u $USER pm2 logs"
echo "   [ ] Check Nginx: sudo tail -f /var/log/nginx/plix_access.log"
echo ""
echo "🔧 Useful commands:"
echo "   sudo -u $USER pm2 status"
echo "   sudo -u $USER pm2 logs plix-api"
echo "   sudo -u $USER pm2 restart plix-api"
echo "   sudo systemctl status nginx mongod redis-server"
echo ""
echo "📊 Monitor resources:"
echo "   sudo -u $USER pm2 monit"
echo "   htop"