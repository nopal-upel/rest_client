#!/bin/bash
# MongoDB Backup Script for Plix/UpelFilm
# Usage: ./scripts/backup-mongo.sh [backup_dir]

set -euo pipefail

BACKUP_DIR="${1:-./backups/mongo}"
DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="plix_${DATE}.archive.gz"
MONGO_URI="${MONGODB_URI:-mongodb://localhost:27017/plix}"

echo "🗄️  Starting MongoDB backup..."
echo "   URI: ${MONGO_URI}"
echo "   Output: ${BACKUP_DIR}/${BACKUP_FILE}"

# Create backup directory
mkdir -p "${BACKUP_DIR}"

# Run mongodump
mongodump --uri="${MONGO_URI}" --archive="${BACKUP_DIR}/${BACKUP_FILE}" --gzip

if [ $? -eq 0 ]; then
    SIZE=$(du -h "${BACKUP_DIR}/${BACKUP_FILE}" | cut -f1)
    echo "✅ Backup completed: ${BACKUP_FILE} (${SIZE})"
    
    # Keep only last 7 days of backups
    find "${BACKUP_DIR}" -name "plix_*.archive.gz" -mtime +7 -delete
    echo "🧹 Old backups cleaned up (kept last 7 days)"
else
    echo "❌ Backup failed!"
    exit 1
fi