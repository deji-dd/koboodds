#!/usr/bin/env bash
# Copy the production env file to dejis-cloud, following kobosol/sentinel.
set -euo pipefail

TARGET_HOST="${1:-dejis-cloud}"
TARGET_USER="${2:-root}"
TARGET_DIR="/opt/koboodds"

if [[ ! -s .env.production ]]; then
	echo "error: .env.production not found or empty" >&2
	exit 1
fi

ssh "${TARGET_USER}@${TARGET_HOST}" "mkdir -p '${TARGET_DIR}'"
rsync -avzP --chmod=F600 .env.production "${TARGET_USER}@${TARGET_HOST}:${TARGET_DIR}/.env.production"
ssh "${TARGET_USER}@${TARGET_HOST}" "chmod 600 '${TARGET_DIR}/.env.production'"
echo "synced .env.production -> ${TARGET_USER}@${TARGET_HOST}:${TARGET_DIR}/.env.production"
