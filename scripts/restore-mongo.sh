#!/bin/bash
# MongoDB Restore Script for Plix/UpelFilm
# Usage: ./scripts/restore-mongo.sh <backup_file>

set -euo pipefail

BACKUP_FILE="${1:-}"
MONGO_URI="${MONGODB_URI:-mongodb://localhost:27017/plix}"

if [ -z "${BACKUP_FILE}" ]; then
    echo "Usage: $0 <backup_file>"
    echo "Available backups:"
    ls -la ./backups/mongo/plix_*.archive.gz 2>/dev/null || echo "  No backups found"
    exit 1
fi

if [ ! -f "${BACKUP_FILE}" ]; then
    echo "❌ Backup file not found: ${BACKUP_FILE}"
    exit 1
fi

echo "🔄 Starting MongoDB restore..."
echo "   URI: ${MONGO_URI}"
echo "   Input: ${BACKUP_FILE}"

read -p "⚠️  This will REPLACE all data in the database. Continue? (y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Aborted."
    exit 1
fi

mongorestore --uri="${MONGO_URI}" --archive="${BACKUP_FILE}" --gzip --drop

if [ $? -eq 0 ]; then
    echo "✅ Restore completed successfully"
else
    echo "❌ Restore failed!"
    exit 1
fi