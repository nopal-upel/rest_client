# Non-Docker Production Setup Guide (PM2 + Nginx + Systemd)

## Architecture
```
Internet → Nginx (443/80) → PM2 Cluster (port 3000) → MongoDB + Redis
```

## Quick Start (Manual Steps)

### 1. Server Requirements
- Ubuntu 22.04/24.04 LTS
- 2+ vCPU, 4GB+ RAM, 50GB+ SSD
- Domain pointing to server IP

### 2. Install Dependencies
```bash
# Node.js 20 LTS (Vite 7 requires Node 18+)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash -
sudo apt update && sudo apt install -y nodejs nginx certbot python3-certbot-nginx redis-server logrotate

# MongoDB 7 (official repo)
curl -fsSL https://pgp.mongodb.com/server-7.0.asc | gpg --dearmor | sudo tee /usr/share/keyrings/mongodb.gpg >/dev/null
echo "deb [ arch=amd64,arm64 signed-by=/usr/share/keyrings/mongodb.gpg ] https://repo.mongodb.org/apt/ubuntu jammy/mongodb-org/7.0 multiverse" | sudo tee /etc/apt/sources.list.d/mongodb-org-7.0.list
sudo apt update && sudo apt install -y mongodb-org

# PM2 via npm (latest)
sudo npm install -g pm2
```

### 3. Create App User
```bash
sudo useradd -r -s /bin/bash -d /opt/plix plix
sudo mkdir -p /opt/plix /var/log/plix
sudo chown -R plix:plix /opt/plix /var/log/plix
```

### 4. Deploy Code
```bash
cd /opt/plix
# Copy your project files here (git clone, scp, rsync, etc.)
sudo chown -R plix:plix /opt/plix
```

### 5. Environment Setup
```bash
sudo -u plix cp .env.production .env
# EDIT .env with your real TMDB_API_KEY!
sudo -u plix nano .env
```

### 6. Build Frontend
```bash
cd /opt/plix
sudo -u plix npm ci
sudo -u plix npm run build
```

### 7. Database Setup
```bash
# MongoDB
sudo systemctl enable --now mongod

# Wait for MongoDB to be ready
echo "Waiting for MongoDB..."
for i in {1..30}; do
    if mongosh --eval "db.adminCommand('ping')" >/dev/null 2>&1; then
        echo "MongoDB ready"
        break
    fi
    sleep 1
done

mongosh admin --eval "
db.createUser({
  user: 'admin',
  pwd: 'A9L6G23VL5950GOLHL7qTHX4LDxcw/PpNvL5zaTIG5E=',
  roles: [{ role: 'root', db: 'admin' }]
})" 2>/dev/null || echo "User may already exist"

# Redis
# Handle both commented and uncommented requirepass
if grep -q "^requirepass" /etc/redis/redis.conf; then
    sudo sed -i "s/^requirepass .*/requirepass EsrBPZXvvBjIO7LinQRZoxfcAjs22\/Y8V4q1ZtOT+4g=/" /etc/redis/redis.conf
else
    sudo sed -i "s/^# requirepass .*/requirepass EsrBPZXvvBjIO7LinQRZoxfcAjs22\/Y8V4q1ZtOT+4g=/" /etc/redis/redis.conf
fi
sudo sed -i "s/^bind .*/bind 127.0.0.1/" /etc/redis/redis.conf
sudo systemctl enable --now redis-server

# Test Redis
sleep 2
redis-cli -a "EsrBPZXvvBjIO7LinQRZoxfcAjs22/Y8V4q1ZtOT+4g=" ping
```

### 8. Nginx Config
```bash
sudo cp nginx-non-docker.conf /etc/nginx/sites-available/plix
sudo sed -i "s/yourdomain.com/yourdomain.com/g" /etc/nginx/sites-available/plix
sudo ln -sf /etc/nginx/sites-available/plix /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

### 8b. Firewall (UFW)
```bash
sudo ufw allow 22/tcp comment 'SSH'
sudo ufw allow 80/tcp comment 'HTTP'
sudo ufw allow 443/tcp comment 'HTTPS'
sudo ufw --force enable
```

### 9. SSL Certificate
```bash
# Set email (optional, defaults to admin@yourdomain.com)
export CERTBOT_EMAIL="your-email@domain.com"
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com --non-interactive --agree-tos -m "\$CERTBOT_EMAIL" --redirect
# Auto-renewal is automatic with certbot's systemd timer
```

### 10. Start with PM2
```bash
cd /opt/plix
sudo -u plix pm2 start ecosystem.config.js --env production
sudo -u plix pm2 save
sudo pm2 startup systemd -u plix --hp /opt/plix
```

### 11. Verify
```bash
# Health check (HTTP first, then HTTPS)
curl http://localhost/health
curl https://yourdomain.com/health

# PM2 status
sudo -u plix pm2 status
sudo -u plix pm2 logs plix-api

# Nginx logs
sudo tail -f /var/log/nginx/plix_access.log

# Test key features
# - Login: https://yourdomain.com/age-gate
# - Streaming: play a movie/series
# - Search autocomplete: type in search box
# - Player shortcuts: Space (play/pause), F (fullscreen), M (mute), arrows (seek/volume)
# - Swipe gestures: on mobile movie rows
# - Error boundaries: disconnect network and refresh
```

---

## Alternative: Systemd Service (No PM2)

If you prefer systemd over PM2:

```bash
sudo cp plix-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now plix-api
sudo journalctl -u plix-api -f
```

---

## File Locations Summary

| File | Destination |
|------|-------------|
| `ecosystem.config.js` | `/opt/plix/ecosystem.config.js` |
| `plix-api.service` | `/etc/systemd/system/plix-api.service` |
| `nginx-non-docker.conf` | `/etc/nginx/sites-available/plix` |
| `.env.production` | `/opt/plix/.env` (edit first!) |
| `deploy-non-docker.sh` | Run from project root as root |

---

## Maintenance Commands

```bash
# Restart API
sudo -u plix pm2 restart plix-api
# or: sudo systemctl restart plix-api

# View logs
sudo -u plix pm2 logs plix-api --lines 100
# or: sudo journalctl -u plix-api -f

# Update & rebuild
cd /opt/plix
git pull
sudo -u plix npm ci
sudo -u plix npm run build
sudo -u plix pm2 restart plix-api

# Backup MongoDB
/opt/plix/scripts/backup-mongo.sh

# Check disk space
df -h /opt/plix

# Monitor resources
htop
sudo -u plix pm2 monit
```

---

## Security Checklist

- [ ] Firewall: `sudo ufw allow 22,80,443/tcp && sudo ufw enable`
- [ ] Fail2ban: `sudo apt install fail2ban && sudo systemctl enable --now fail2ban`
- [ ] SSH keys only (disable password auth)
- [ ] Regular updates: `sudo apt update && sudo apt upgrade -y`
- [ ] Monitor logs for suspicious activity