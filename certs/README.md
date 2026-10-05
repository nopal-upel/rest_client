# SSL Certificates Directory

Place your SSL certificates here for Nginx HTTPS termination.

## Required Files
- `plix.crt` - Full chain certificate (from Let's Encrypt: `fullchain.pem`)
- `plix.key` - Private key (from Let's Encrypt: `privkey.pem`)

## Quick Setup with Let's Encrypt (on production server)

```bash
# Install certbot
sudo apt update && sudo apt install -y certbot

# Get certificates (standalone mode - stop nginx first)
sudo certbot certonly --standalone -d yourdomain.com -d www.yourdomain.com

# Copy to this directory
sudo cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem ./certs/plix.crt
sudo cp /etc/letsencrypt/live/yourdomain.com/privkey.pem ./certs/plix.key
sudo chown $USER:$USER ./certs/*

# Auto-renewal (add to crontab)
# 0 3 * * * certbot renew --quiet && docker-compose restart nginx
```

## Alternative: Self-Signed (Development Only)

```bash
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout certs/plix.key -out certs/plix.crt \
  -subj "/CN=localhost"
```

## Nginx Config
The `nginx.conf` expects certificates at:
- `/etc/nginx/certs/plix.crt`
- `/etc/nginx/certs/plix.key`

These are mounted from `./certs` in docker-compose.yml.